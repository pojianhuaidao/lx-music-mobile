import AsyncStorage from '@react-native-async-storage/async-storage'

import { existsFile, mkdir, privateStorageDirectoryPath, stat, unlink } from '@/utils/fs'
import {
  compareVersion,
  downloadUpdateApk,
  getLocalBuildNumber,
  installUpdateApk,
  type UpdateInfo,
} from '@/utils/update'
import { bootLog } from '@/utils/bootLog'
import settingState from '@/store/setting/state'
import { version } from '../../package.json'

/**
 * 应用内更新（内置后台下载 + 下次启动安装）。
 *
 * 流程：检测到新版本 → 后台按镜像竞速下载 APK 到应用私有目录 → 记录待安装状态（本次不打扰）
 * → 下次启动检测到待安装更新 → 弹窗提示 → 用户确认后交给系统安装器安装。
 */

// 待安装更新记录的持久化键
const PENDING_UPDATE_KEY = 'update:pendingInstall'

/** 已下载更新包的存放目录：应用私有 files 目录，不会被系统缓存回收，也不会被「清理缓存」误删 */
export const updateApkSaveDir = `${privateStorageDirectoryPath}/update`

export interface PendingUpdate {
  version: string
  build: number
  name: string
  notes: string
  publishedAt: number
  assetName: string
  assetSize: number
  /** 已下载完成的 APK 绝对路径 */
  filePath: string
  downloadedAt: number
  /** 实际使用的下载镜像名，直连时为 github.com */
  mirrorName: string
}

const getApkFileName = (info: Pick<UpdateInfo, 'version' | 'build'>) => {
  const buildPart = info.build > 0 ? `-build${info.build}` : ''
  return `lx-music-mobile-v${info.version}${buildPart}-arm64-v8a.apk`
}

const readPendingUpdate = async(): Promise<PendingUpdate | null> => {
  try {
    const raw = await AsyncStorage.getItem(PENDING_UPDATE_KEY)
    if (!raw) return null
    const info = JSON.parse(raw) as PendingUpdate
    if (!info.version || !info.filePath) return null
    return info
  } catch (error) {
    console.log('[update] read pending failed', error)
    return null
  }
}

/**
 * 清理待安装记录（默认连带删除已下载的 APK）。
 * 用于：安装成功后版本已追平、安装包被删除、用户手动放弃更新。
 */
export const clearPendingUpdate = async(isDeleteFile = true) => {
  try {
    const info = await readPendingUpdate()
    if (isDeleteFile && info?.filePath && await existsFile(info.filePath)) {
      await unlink(info.filePath)
    }
  } catch (error) {
    console.log('[update] clear pending file failed', error)
  }
  try {
    await AsyncStorage.removeItem(PENDING_UPDATE_KEY)
  } catch (error) {
    console.log('[update] clear pending record failed', error)
  }
}

/**
 * 读取待安装的更新（启动时与设置页使用）。
 * 已安装（版本/build 已追平）或安装包已丢失时自动清理并返回 null。
 */
export const getPendingUpdate = async(): Promise<PendingUpdate | null> => {
  const info = await readPendingUpdate()
  if (!info) {
    // 记录存在但格式不可用，一并清掉
    await clearPendingUpdate(false)
    return null
  }
  if (!await existsFile(info.filePath)) {
    await clearPendingUpdate(false)
    return null
  }
  const verCompare = compareVersion(info.version, version)
  if (verCompare < 0) {
    // 当前版本已高于待安装包，说明用户已通过其它途径升级
    await clearPendingUpdate()
    return null
  }
  if (verCompare === 0 && info.build > 0) {
    const localBuild = await getLocalBuildNumber()
    if (localBuild > 0 && info.build <= localBuild) {
      await clearPendingUpdate()
      return null
    }
  }
  return info
}

const savePendingUpdate = async(info: UpdateInfo, filePath: string, mirrorName: string) => {
  const pending: PendingUpdate = {
    version: info.version,
    build: info.build,
    name: info.name,
    notes: info.notes,
    publishedAt: info.publishedAt,
    assetName: info.assetName,
    assetSize: info.assetSize,
    filePath,
    downloadedAt: Date.now(),
    mirrorName: mirrorName || 'github.com',
  }
  await AsyncStorage.setItem(PENDING_UPDATE_KEY, JSON.stringify(pending))
  return pending
}

// 同一时刻只允许一个后台下载任务（用对象持有避免 lint 的原子更新告警）
const downloadTask: { key: string | null } = { key: null }

/** 是否有后台下载任务进行中 */
export const isUpdateDownloading = () => downloadTask.key != null

/**
 * 后台静默下载更新包（镜像竞速 + 失败自动切换）。
 * 全程不弹窗；成功后登记待安装状态，供下次启动提示安装。
 */
export const startBackgroundUpdateDownload = async(info: UpdateInfo) => {
  if (downloadTask.key) {
    bootLog(`Update download skipped: ${downloadTask.key} is running.`)
    return
  }
  downloadTask.key = `${info.version}-${info.build}`
  const filePath = `${updateApkSaveDir}/${getApkFileName(info)}`
  try {
    try {
      await mkdir(updateApkSaveDir)
    } catch (error) {
      // 目录已存在时 mkdir 会报错，忽略
      console.log('[update] ensure dir', error)
    }
    // 同版本安装包已下载过且大小完整则直接登记；残缺包（上次中断/镜像返回错误页）删除后重下
    if (await existsFile(filePath)) {
      if (info.assetSize > 0 && (await stat(filePath)).size >= info.assetSize * 0.9) {
        await savePendingUpdate(info, filePath, '')
        bootLog(`Update v${info.version} already downloaded.`)
        return
      }
      try { await unlink(filePath) } catch {}
    }
    let mirrorName = ''
    await downloadUpdateApk(info.downloadUrl, filePath, undefined, {
      mirrors: settingState.setting['update.mirrors'],
      onMirror: mirror => { mirrorName = mirror.name },
    })
    // 大小校验：镜像异常时可能返回 HTML 错误页，避免把错误页当安装包保存下来
    if (info.assetSize > 0) {
      const fileSize = (await stat(filePath)).size
      if (fileSize < info.assetSize * 0.9) throw new Error(`安装包大小异常（${fileSize}/${info.assetSize}）`)
    }
    await savePendingUpdate(info, filePath, mirrorName)
    bootLog(`Update v${info.version} downloaded via ${mirrorName || 'github.com'}.`)
  } catch (error) {
    console.error('[update] background download failed', error)
    try {
      if (await existsFile(filePath)) await unlink(filePath)
    } catch {}
  } finally {
    downloadTask.key = null
  }
}

/**
 * 安装已下载的更新包：调用系统安装器（FileProvider content:// + 未知来源权限由系统弹窗引导）。
 * 安装成功后新版本启动时会由 getPendingUpdate 自动清理残留记录。
 */
export const installPendingUpdate = async(pending: PendingUpdate) => {
  await installUpdateApk(pending.filePath)
}
