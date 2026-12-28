import { httpGet } from '@/utils/request'
import { downloadFile, existsFile, stopDownload, temporaryDirectoryPath, unlink } from '@/utils/fs'
import { getBuildNumber, getBuildTime, installApk } from '@/utils/nativeModules/utils'
import { DEFAULT_UPDATE_MIRRORS, DIRECT_UPDATE_MIRROR_NAME } from '@/config/updateMirrors'
import { version } from '../../package.json'

const REPO = 'pojianhuaidao/lx-music-mobile'
const RELEASE_API = `https://api.github.com/repos/${REPO}/releases/latest`

// 竞速探测参数：每个镜像最多采样 512KB 或 4 秒（先到者为准），避免测速本身拖慢下载
const PROBE_SAMPLE_BYTES = 512 * 1024
const PROBE_SAMPLE_TIME = 4000
const PROBE_TIMEOUT = 12000
// 并发探测上限，避免同时开太多连接把带宽/连接数占满
const PROBE_CONCURRENCY = 4

export interface UpdateMirror {
  /** 规范化后的镜像前缀，空字符串表示直连 GitHub */
  prefix: string
  /** 界面展示名 */
  name: string
  /** 实际可下载地址 */
  url: string
}

export interface UpdateMirrorProbeResult extends UpdateMirror {
  /** 实测下载速度（字节/秒），0 表示探测失败或超时 */
  speed: number
}

export interface UpdateInfo {
  version: string
  build: number
  name: string
  notes: string
  publishedAt: number
  downloadUrl: string
  assetName: string
  assetSize: number
}

interface GitHubAsset {
  name?: string
  browser_download_url?: string
  size?: number
}
interface GitHubRelease {
  tag_name?: string
  name?: string
  body?: string | null
  published_at?: string
  draft?: boolean
  assets?: GitHubAsset[]
}

// 解析 tag：v{version}-build{run_number}，如 v1.9.2-build123
const parseTag = (tag: string) => {
  const m = /^v?(\d+\.\d+\.\d+)(?:-build(\d+))?/i.exec(tag.trim())
  if (!m) return null
  return { version: m[1], build: m[2] ? parseInt(m[2], 10) : 0 }
}

export const compareVersion = (a: string, b: string) => {
  const pa = a.split('.').map(n => parseInt(n, 10) || 0)
  const pb = b.split('.').map(n => parseInt(n, 10) || 0)
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0)
    if (diff) return diff > 0 ? 1 : -1
  }
  return 0
}

const requestLatestRelease = async(url: string): Promise<GitHubRelease> => {
  const request = async() => new Promise<GitHubRelease>((resolve, reject) => {
    httpGet(url, { timeout: 15000 }, (err: any, resp: any, body: any) => {
      if (err || !resp || resp.statusCode !== 200) reject(err ?? new Error(`请求失败：${resp?.statusCode ?? 'unknown'}`))
      else resolve(body as GitHubRelease)
    })
  })
  let lastErr: Error | null = null
  for (let i = 0; i < 3; i++) {
    try {
      return await request()
    } catch (e) {
      lastErr = e instanceof Error ? e : new Error(String(e))
    }
  }
  throw lastErr ?? new Error('获取更新信息失败')
}

let buildTimePromise: Promise<number> | null = null
// 本地 APK 的构建时间（构建时注入的 BUILD_TIME，epoch 秒）；旧版本无注入时为 0
export const getLocalBuildTime = async() => {
  if (buildTimePromise) return buildTimePromise
  buildTimePromise = (async() => {
    try {
      return await getBuildTime()
    } catch {
      return 0
    }
  })()
  return buildTimePromise
}

let buildNumberPromise: Promise<number> | null = null
// 本地 APK 的 CI build number（构建时注入的 BUILD_NUMBER，本地构建为 0）；旧版本无注入时为 0
export const getLocalBuildNumber = async() => {
  if (buildNumberPromise) return buildNumberPromise
  buildNumberPromise = (async() => {
    try {
      return await getBuildNumber()
    } catch {
      return 0
    }
  })()
  return buildNumberPromise
}

/**
 * 检查 GitHub Releases 是否有新版本。
 * 对比规则：① 版本号优先；② 版本号相同且本地 build 号有效（>0，CI 发布版注入 BUILD_NUMBER）时，
 * 仅比较 build 号：remoteBuild > localBuild 才判定有新版本，相等即同版本（不提示）；
 * ③ 仅当本地 build 号缺失/为 0（旧版本或本地构建）时，才用发布时间兜底（远端 release 发布时间
 * vs 本地构建注入时间）。注意：build 号相等时严禁走发布时间兜底——构建开始时间必然早于
 * Release 发布时间，会稳定误判为新版本。
 */
export const checkUpdate = async(): Promise<UpdateInfo | null> => {
  const release = await requestLatestRelease(RELEASE_API)
  if (!release || release.draft) return null
  const tagInfo = parseTag(release.tag_name ?? release.name ?? '')
  if (!tagInfo) return null
  const asset = (release.assets ?? []).find(a => /arm64-v8a\.apk$/i.test(a.name ?? ''))
  if (!asset?.browser_download_url) return null

  const remoteVersion = tagInfo.version
  const remoteBuild = tagInfo.build
  const publishedAt = release.published_at ? Math.floor(new Date(release.published_at).getTime() / 1000) : 0

  const makeInfo = (): UpdateInfo => ({
    version: remoteVersion,
    build: remoteBuild,
    name: release.name ?? remoteVersion,
    notes: release.body ?? '',
    publishedAt,
    downloadUrl: asset.browser_download_url!,
    assetName: asset.name ?? '',
    assetSize: asset.size ?? 0,
  })

  const verCmp = compareVersion(remoteVersion, version)
  if (verCmp > 0) return makeInfo()
  if (verCmp === 0) {
    const localBuild = await getLocalBuildNumber()
    if (localBuild > 0) {
      // 本地 build 号有效（CI 发布版）：仅比较 build 号，相等即同版本，绝不误报
      return remoteBuild > localBuild ? makeInfo() : null
    }
    // 本地 build 号缺失/为 0（旧版本或本地构建）：build 号不可比，退化为发布时间兜底
    const buildTime = await getLocalBuildTime()
    if (buildTime > 0 && publishedAt > buildTime) return makeInfo()
  }
  return null
}

/**
 * 取最新 release 的 arm64 安装包地址（不比较版本），供设置页手动测速使用。
 */
export const getLatestReleaseAssetUrl = async(): Promise<string | null> => {
  const release = await requestLatestRelease(RELEASE_API)
  const asset = (release.assets ?? []).find(a => /arm64-v8a\.apk$/i.test(a.name ?? ''))
  return asset?.browser_download_url ?? null
}

/** 规范化镜像前缀：补协议、补结尾斜杠；空值表示直连 GitHub */
export const normalizeUpdateMirror = (prefix: string): string => {
  const text = prefix.trim()
  if (!text) return ''
  const withProtocol = /^https?:\/\//i.test(text) ? text : `https://${text}`
  return withProtocol.endsWith('/') ? withProtocol : `${withProtocol}/`
}

/** 镜像展示名（直连显示 github.com，其余去掉协议与末尾斜杠） */
export const getUpdateMirrorName = (prefix: string): string => {
  if (!prefix) return DIRECT_UPDATE_MIRROR_NAME
  return prefix.replace(/^https?:\/\//i, '').replace(/\/+$/, '')
}

/**
 * 由 GitHub 原始地址与镜像前缀列表生成候选下载地址。
 * 列表为空时使用内置候选表；重复前缀自动去重。
 */
export const buildUpdateMirrors = (url: string, prefixes?: readonly string[]): UpdateMirror[] => {
  const source = prefixes?.length ? prefixes : DEFAULT_UPDATE_MIRRORS
  const mirrors: UpdateMirror[] = []
  const seen = new Set<string>()
  for (const item of source) {
    const prefix = normalizeUpdateMirror(item)
    if (seen.has(prefix)) continue
    seen.add(prefix)
    mirrors.push({
      prefix,
      name: getUpdateMirrorName(prefix),
      url: prefix ? `${prefix}${url}` : url,
    })
  }
  return mirrors
}

export const getApkDownloadUrls = (url: string, prefixes?: readonly string[]) => buildUpdateMirrors(url, prefixes).map(mirror => mirror.url)

/**
 * 单镜像测速：带 Range 取前 512KB，用「已接收字节 / 耗时」估算速度。
 * 采样到上限、超时、出错（含 HTTP 非 2xx）都会结束探测，失败返回 0。
 */
const probeUpdateMirror = async(mirror: UpdateMirror, index: number): Promise<number> => new Promise(resolve => {
  const probePath = `${temporaryDirectoryPath}/update-probe-${index}.bin`
  const startAt = Date.now()
  let isSettled = false
  let jobId: number | null = null
  let timer: ReturnType<typeof setTimeout> | null = null

  const finish = (speed: number) => {
    if (isSettled) return
    isSettled = true
    if (timer) clearTimeout(timer)
    if (jobId != null) {
      try {
        stopDownload(jobId)
      } catch {}
    }
    void unlink(probePath).catch(() => {})
    resolve(speed > 0 && Number.isFinite(speed) ? Math.round(speed) : 0)
  }
  const calcSpeed = (bytes: number) => bytes / Math.max(Date.now() - startAt, 1) * 1000

  try {
    const job = downloadFile(mirror.url, probePath, {
      headers: {
        Range: `bytes=0-${PROBE_SAMPLE_BYTES - 1}`,
        'User-Agent': 'Mozilla/5.0 (Linux; Android 10; Pixel 3) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/79.0.3945.79 Mobile Safari/537.36',
      },
      connectionTimeout: PROBE_TIMEOUT,
      readTimeout: PROBE_TIMEOUT,
      progressInterval: 150,
      progress: res => {
        if (res.bytesWritten >= PROBE_SAMPLE_BYTES || Date.now() - startAt >= PROBE_SAMPLE_TIME) {
          finish(calcSpeed(res.bytesWritten))
        }
      },
    })
    jobId = job.jobId
    void job.promise.then(res => {
      if (res.statusCode >= 200 && res.statusCode < 300) finish(calcSpeed(res.bytesWritten))
      else finish(0)
    }).catch(() => { finish(0) })
    timer = setTimeout(() => { finish(0) }, PROBE_TIMEOUT + 2000)
  } catch {
    finish(0)
  }
})

/**
 * 并发探测全部镜像并排序（镜像竞速）：
 * 探测成功的按实测速度从快到慢排前，失败的保持配置顺序排在后面作为兜底重试。
 */
export const rankUpdateMirrors = async(githubUrl: string, prefixes?: readonly string[], concurrency = PROBE_CONCURRENCY): Promise<UpdateMirrorProbeResult[]> => {
  const mirrors = buildUpdateMirrors(githubUrl, prefixes)
  const results: UpdateMirrorProbeResult[] = []
  const batchSize = Math.max(concurrency, 1)
  for (let i = 0; i < mirrors.length; i += batchSize) {
    const batch = mirrors.slice(i, i + batchSize)
    const speeds = await Promise.all(batch.map(async(mirror, offset) => probeUpdateMirror(mirror, i + offset)))
    batch.forEach((mirror, offset) => {
      results.push({ ...mirror, speed: speeds[offset] })
    })
  }
  const available = results.filter(item => item.speed > 0).sort((a, b) => b.speed - a.speed)
  const failed = results.filter(item => item.speed <= 0)
  return [...available, ...failed]
}

export interface DownloadUpdateApkOptions {
  /** 镜像前缀列表，默认使用内置候选表 */
  mirrors?: readonly string[]
  /** 跳过竞速，直接按镜像列表顺序尝试 */
  skipProbe?: boolean
  /** 确定使用的镜像后回调（用于日志与界面展示） */
  onMirror?: (mirror: UpdateMirrorProbeResult) => void
}

// 下载 APK：先并发测速排序，再从最快可用的镜像开始下载，失败自动切换下一个
export const downloadUpdateApk = async(url: string, filePath: string, onProgress?: (received: number, total: number) => void, options: DownloadUpdateApkOptions = {}) => {
  const candidates: UpdateMirrorProbeResult[] = options.skipProbe === true
    ? buildUpdateMirrors(url, options.mirrors).map(mirror => ({ ...mirror, speed: 0 }))
    : await rankUpdateMirrors(url, options.mirrors)
  let lastErr: Error | null = null
  for (const mirror of candidates) {
    if (await existsFile(filePath)) {
      try { await unlink(filePath) } catch {}
    }
    try {
      const ret = downloadFile(mirror.url, filePath, {
        connectionTimeout: 20000,
        readTimeout: 30000,
        progressDivider: 1,
        progress: onProgress
          ? res => { onProgress(res.bytesWritten, res.contentLength || 0) }
          : undefined,
      })
      const res = await ret.promise
      if (res.statusCode !== 200 && res.statusCode !== 206) throw new Error(`下载失败（${res.statusCode}）`)
      if (!(await existsFile(filePath))) throw new Error('下载文件不存在')
      options.onMirror?.(mirror)
      return filePath
    } catch (e) {
      lastErr = e instanceof Error ? e : new Error(String(e))
    }
  }
  throw lastErr ?? new Error('下载失败')
}

// 安装已下载的 APK（FileProvider authority 与 AndroidManifest 中 ${applicationId}.provider 一致）
export const installUpdateApk = async(filePath: string) => {
  await installApk(filePath, 'cn.toside.music.mobile.provider')
}
