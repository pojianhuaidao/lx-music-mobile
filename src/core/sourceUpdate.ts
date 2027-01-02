import AsyncStorage from '@react-native-async-storage/async-storage'

import { httpFetch } from '@/utils/request'
import { toast } from '@/utils/tools'
import { createI18n } from '@/lang'
import settingState from '@/store/setting/state'
import { state as userApiState } from '@/store/userApi'
import { importUserApi, setUserApi, updateUserApiScript } from '@/core/userApi'
import { setApiSource } from '@/core/apiSource'
import {
  DEFAULT_SOURCE_UPDATE_URL,
  SOURCE_MANIFEST_TIMEOUT,
  SOURCE_SCRIPT_MAX_SIZE,
  SOURCE_SCRIPT_TIMEOUT,
  SOURCE_UPDATE_URL_MIRRORS,
} from '@/config/sourceUpdate'

/**
 * 音源订阅更新。
 *
 * 机制与「应用更新」一致：订阅清单（JSON）里带最新版本号与脚本下载地址，客户端只比较版本号，
 * 发现更高版本时下载脚本并在应用内就地替换对应音源（音源 id 不变），无需用户重新导入脚本。
 *
 * 与应用更新的区别：
 * - 应用更新只更新 APK 本体，音源更新只更新单个音源脚本，二者互不影响；
 * - 音源更新完成后如果该音源正在使用，会重新加载音源使其立即生效（不打断正在播放的歌曲，
 *   当前播放地址已经取到，只是后续取流/取歌词走新脚本）。
 */

/** 订阅清单结构（与源仓库发布的 merged-source.json 对齐，未知字段忽略） */
export interface SourceManifest {
  schema?: number
  name: string
  version: string
  updatedAt?: string
  /** 最新脚本地址，可用 | 分隔主备地址 */
  url: string
  /** 带版本号的脚本地址，优先用于下载（避免 CDN 缓存返回旧脚本） */
  versionedUrl?: string
  releaseUrl?: string
  size?: number
  sha256?: string
  notes?: string
}

export type SourceUpdateStatus = 'latest' | 'update' | 'no-target' | 'error'

export interface SourceUpdateResult {
  status: SourceUpdateStatus
  /** 订阅清单（成功拉取时存在） */
  manifest?: SourceManifest
  /** 匹配到的本地音源 id */
  apiId?: string
  /** 本地音源名称 */
  apiName?: string
  /** 本地音源版本 */
  localVersion?: string
  /** 清单里的最新版本 */
  latestVersion?: string
  /** 更新说明 */
  notes?: string
  /** 失败原因（status=error 时） */
  error?: string
}

// 上次检查日期，用于「每天最多检查一次」
const LAST_CHECK_DATE_KEY = 'sourceUpdate:lastCheckDate'
// 订阅与本地音源的绑定关系，避免每次按名字/仓库重新猜
const BINDING_KEY = 'sourceUpdate:binding'

let isAutoCheckStarted = false

const getToday = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const getSubscribeUrl = () => {
  const url = (settingState.setting['source.updateUrl'] ?? '').trim()
  return url || DEFAULT_SOURCE_UPDATE_URL
}

/**
 * 版本比较（支持 `1.8.0-lite` 这类带后缀的版本）：
 * 先逐段比数字，数字段相同则整体字符串比较决定先后。
 * @returns >0 表示 a 比 b 新，<0 表示旧，0 表示相同
 */
export const compareSourceVersion = (a: string, b: string) => {
  const clean = (v: string) => v.trim().replace(/^v/i, '')
  const left = clean(a ?? '')
  const right = clean(b ?? '')
  if (left === right) return 0
  const split = (v: string) => v.split(/[.\-_+]/)
  const la = split(left)
  const lb = split(right)
  const len = Math.max(la.length, lb.length)
  for (let i = 0; i < len; i++) {
    const pa = la[i]
    const pb = lb[i]
    if (pa == null) return -1
    if (pb == null) return 1
    const na = Number(pa)
    const nb = Number(pb)
    if (!Number.isNaN(na) && !Number.isNaN(nb)) {
      if (na !== nb) return na > nb ? 1 : -1
    } else if (pa !== pb) {
      return pa > pb ? 1 : -1
    }
  }
  return 0
}

/** 从脚本头注释块里读 @version */
const readScriptVersion = (script: string) => {
  const head = /^\/\*[\S|\s]+?\*\//.exec(script)
  if (!head) return ''
  const m = /^\s?\*\s?@version\s(.+)$/m.exec(head[0])
  return m ? m[1].trim() : ''
}

/** 从仓库地址里提取 owner/repo（支持 github.com 与 jsDelivr gh 路径） */
const extractRepo = (url: string) => {
  if (!url) return ''
  let m = /github\.com[/:]([^/\s]+)\/([^/\s@#?]+)/i.exec(url)
  if (!m) m = /cdn\.jsdelivr\.net\/gh\/([^/\s@]+)\/([^/\s@]+)/i.exec(url)
  if (!m) return ''
  return `${m[1]}/${m[2]}`.toLowerCase().replace(/\.git$/, '')
}

const withCacheBuster = (url: string) => {
  const sep = url.includes('?') ? '&' : '?'
  return `${url}${sep}_t=${Date.now()}`
}

/** 统一取文本响应体（脚本下载用）：httpFetch 的 body 类型为 string | Blob，这里只接受字符串 */
const fetchText = async(url: string, timeout: number) => {
  const resp = await httpFetch(url, { method: 'get', timeout }).promise
  const body = resp?.body
  if (typeof body === 'string') return body
  throw new Error('unexpected response body')
}

/** 拉取清单正文：httpFetch 对 JSON 响应会预先 JSON.parse，这里保留原始 body 交给 parseManifest 处理 */
const fetchManifestBody = async(url: string, timeout: number) => {
  const resp = await httpFetch(url, { method: 'get', timeout }).promise
  return resp?.body as string | Record<string, any>
}

const parseManifest = (input: string | Record<string, any>): SourceManifest => {
  // 注意：httpFetch 对 JSON 响应会预先 JSON.parse，body 可能已经是对象
  const raw = (typeof input === 'string' ? JSON.parse(input) : input) as Partial<SourceManifest>
  if (!raw || typeof raw.version !== 'string' || !raw.version) throw new Error('invalid manifest version')
  const urls = [raw.url, raw.versionedUrl, raw.releaseUrl].filter(v => typeof v === 'string' && v) as string[]
  if (!urls.length) throw new Error('invalid manifest url')
  return {
    schema: raw.schema,
    name: raw.name ?? 'unknown',
    version: raw.version,
    updatedAt: raw.updatedAt,
    url: raw.url ?? urls[0],
    versionedUrl: raw.versionedUrl,
    releaseUrl: raw.releaseUrl,
    size: raw.size,
    sha256: raw.sha256,
    notes: raw.notes,
  }
}

/** 拉取订阅清单：自定义地址失败时，若仍是默认订阅则依次尝试备用地址 */
const fetchManifest = async(): Promise<SourceManifest> => {
  const primary = getSubscribeUrl()
  const candidates = [primary]
  if (primary === DEFAULT_SOURCE_UPDATE_URL) candidates.push(...SOURCE_UPDATE_URL_MIRRORS)

  let lastError: unknown
  for (const url of candidates) {
    try {
      const text = await fetchManifestBody(withCacheBuster(url), SOURCE_MANIFEST_TIMEOUT)
      const manifest = parseManifest(text)
      console.log('[sourceUpdate] manifest loaded', url, manifest.version)
      return manifest
    } catch (error) {
      lastError = error
      console.log('[sourceUpdate] manifest failed', url, error)
    }
  }
  throw lastError ?? new Error('manifest unavailable')
}

interface SourceBinding {
  repo: string
  apiId: string
}

const readBinding = async(): Promise<SourceBinding | null> => {
  try {
    const raw = await AsyncStorage.getItem(BINDING_KEY)
    if (!raw) return null
    const info = JSON.parse(raw) as SourceBinding
    if (!info?.apiId) return null
    return info
  } catch {
    return null
  }
}

const writeBinding = async(repo: string, apiId: string) => {
  try {
    await AsyncStorage.setItem(BINDING_KEY, JSON.stringify({ repo, apiId }))
  } catch (error) {
    console.log('[sourceUpdate] write binding failed', error)
  }
}

const clearBinding = async() => {
  try {
    await AsyncStorage.removeItem(BINDING_KEY)
  } catch {}
}

const pickHighestVersion = (list: LX.UserApi.UserApiInfo[]) => {
  return [...list].sort((a, b) => compareSourceVersion(b.version ?? '', a.version ?? ''))[0]
}

/**
 * 找到订阅对应的本地音源：
 * ① 之前绑定过的 id（仍存在时直接用）；
 * ② 音源脚本 @homepage 与清单脚本同仓库（owner/repo 相同）；
 * ③ 音源名称与清单名称一致。
 * 命中后写入绑定，后续更新不再依赖名字匹配。
 */
const findTargetApi = async(manifest: SourceManifest, list: LX.UserApi.UserApiInfo[]) => {
  const repo = extractRepo(manifest.url) || extractRepo(manifest.versionedUrl ?? '') || extractRepo(getSubscribeUrl())

  const binding = await readBinding()
  if (binding) {
    const bound = list.find(api => api.id === binding.apiId)
    if (bound && (!binding.repo || !repo || binding.repo === repo)) return bound
    if (!bound) await clearBinding()
  }

  if (repo) {
    const byRepo = list.filter(api => extractRepo(api.homepage ?? '') === repo)
    if (byRepo.length) {
      const target = pickHighestVersion(byRepo)
      await writeBinding(repo, target.id)
      return target
    }
  }

  const byName = list.filter(api => api.name === manifest.name)
  if (byName.length) {
    const target = pickHighestVersion(byName)
    await writeBinding(repo, target.id)
    return target
  }

  return null
}

/** 按优先级构造脚本下载候选地址 */
const buildScriptCandidates = (manifest: SourceManifest) => {
  const urls: string[] = []
  const push = (url?: string) => {
    const value = url?.trim()
    if (value && !urls.includes(value)) urls.push(value)
  }
  // 版本化地址优先：文件名带版本号，不会被 CDN 缓存成旧内容
  push(manifest.versionedUrl)
  manifest.url?.split('|').forEach(push)
  push(manifest.releaseUrl)
  return urls
}

/** 下载脚本，逐个候选尝试，并要求脚本 @version 与清单版本一致 */
export const downloadSourceScript = async(manifest: SourceManifest) => {
  const candidates = buildScriptCandidates(manifest)
  if (!candidates.length) throw new Error('no script url')
  let lastError: unknown
  for (const url of candidates) {
    try {
      const script = await fetchText(url, SOURCE_SCRIPT_TIMEOUT)
      if (!script) throw new Error('empty script')
      if (script.length > SOURCE_SCRIPT_MAX_SIZE) throw new Error('script too large')
      const version = readScriptVersion(script)
      if (!version) throw new Error('no version in script')
      if (compareSourceVersion(version, manifest.version) !== 0) throw new Error(`version mismatch: ${version}`)
      console.log('[sourceUpdate] script downloaded', url, script.length)
      return script
    } catch (error) {
      lastError = error
      console.log('[sourceUpdate] script failed', url, error)
    }
  }
  throw lastError ?? new Error('script unavailable')
}

/**
 * 检查音源更新（不下载脚本）
 */
export const checkSourceUpdate = async(): Promise<SourceUpdateResult> => {
  let manifest: SourceManifest
  try {
    manifest = await fetchManifest()
  } catch (error) {
    return { status: 'error', error: error instanceof Error ? error.message : String(error) }
  }

  const target = await findTargetApi(manifest, userApiState.list)
  if (!target) {
    return {
      status: 'no-target',
      manifest,
      latestVersion: manifest.version,
      notes: manifest.notes,
    }
  }

  return {
    status: compareSourceVersion(manifest.version, target.version ?? '') > 0 ? 'update' : 'latest',
    manifest,
    apiId: target.id,
    apiName: target.name,
    localVersion: target.version ?? '',
    latestVersion: manifest.version,
    notes: manifest.notes,
  }
}

/**
 * 下载并应用音源更新：就地替换指定音源脚本；若该音源正在使用则立即重新加载生效。
 * @returns 更新后的音源信息
 */
export const applySourceUpdate = async(manifest: SourceManifest, apiId: string) => {
  const script = await downloadSourceScript(manifest)
  const info = await updateUserApiScript(apiId, script)
  if (!info) throw new Error('api not found')
  if (settingState.setting['common.apiSource'] === apiId) {
    // 正在使用的音源需要重载才会用上新脚本；已取到的播放地址不受影响
    await setUserApi(apiId)
  }
  return info
}

/**
 * 从订阅清单导入音源（本地没有可更新的目标音源时使用）。
 * 导入后会写入绑定关系，后续即可自动更新。
 */
export const importSourceFromSubscription = async() => {
  const manifest = await fetchManifest()
  const script = await downloadSourceScript(manifest)
  await importUserApi(script)
  const repo = extractRepo(manifest.url) || extractRepo(getSubscribeUrl())
  const list = userApiState.list
  const created = list.find(api => extractRepo(api.homepage ?? '') === repo) ?? list[list.length - 1]
  if (created) {
    await writeBinding(repo, created.id)
    if (!settingState.setting['common.apiSource']) setApiSource(created.id)
  }
  return { manifest, apiInfo: created }
}

/**
 * 手动检查并（可选）立即更新，用于设置页「检查更新」按钮。
 * @returns 检查结果；status=update 且 autoApply=true 时返回更新后的结果
 */
export const runSourceUpdate = async(options: { autoApply?: boolean } = {}) => {
  const result = await checkSourceUpdate()
  if (result.status === 'update' && options.autoApply && result.manifest && result.apiId) {
    const info = await applySourceUpdate(result.manifest, result.apiId)
    return { ...result, localVersion: info.version ?? result.localVersion }
  }
  return result
}

/**
 * 启动后自动检查音源更新（与应用更新同一节奏）：
 * 延迟 3 秒执行，不阻塞首屏；每天最多一次；失败不记日期以便下次重试；
 * 检测到新版本时静默更新并 toast 告知，不弹窗打断。
 */
export const initSourceUpdateCheck = () => {
  if (isAutoCheckStarted) return
  isAutoCheckStarted = true
  setTimeout(async() => {
    if (!settingState.setting['source.autoUpdate']) return
    const today = getToday()
    try {
      if ((await AsyncStorage.getItem(LAST_CHECK_DATE_KEY)) === today) {
        console.log('[sourceUpdate] already checked today, skip')
        return
      }
      const result = await checkSourceUpdate()
      if (result.status === 'error') return
      await AsyncStorage.setItem(LAST_CHECK_DATE_KEY, today)
      if (result.status !== 'update' || !result.manifest || !result.apiId) return
      console.log('[sourceUpdate] update found', result.localVersion, '->', result.latestVersion)
      const info = await applySourceUpdate(result.manifest, result.apiId)
      toast(createI18n().t('setting_other_source_update_done', {
        name: info.name,
        version: info.version,
      }))
    } catch (error) {
      console.error('音源自动更新失败', error)
    }
  }, 3000)
}