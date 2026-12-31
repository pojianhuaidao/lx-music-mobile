import {
  extname,
  existsFile,
  moveFile,
  readFile,
  temporaryDirectoryPath,
  unlink,
  writeFile,
} from '@/utils/fs'
import { log } from '@/utils/log'
import {
  detectFormat,
  isTagEditable,
  readTagValues,
  writeTagValues,
  type AudioFormat,
  type TagValues,
} from '@/utils/audioTagCore'

export type { AudioFormat, TagValues }

export interface AudioTagSnapshot {
  // 是否可对该文件读写标签
  supported: boolean
  format: AudioFormat
  tags: TagValues
}

const emptySnapshot = (format: AudioFormat = 'unknown'): AudioTagSnapshot => ({
  supported: false,
  format,
  tags: {},
})

const readBase64 = async(path: string) => {
  const base64 = await readFile(path, 'base64')
  return typeof base64 == 'string' ? base64 : ''
}

// 读取音频文件内的标签字段。不支持的格式返回 supported: false，调用方不应提示错误
export const readAudioTagFile = async(filePath: string): Promise<AudioTagSnapshot> => {
  if (!isTagEditable(filePath)) return emptySnapshot()
  if (!(await existsFile(filePath))) return emptySnapshot()
  let base64: string
  try {
    base64 = await readBase64(filePath)
  } catch (err: any) {
    log.warn(`[audioTag] 读取文件失败: ${filePath}\n${err?.message ?? err}`)
    return emptySnapshot()
  }
  if (!base64) return emptySnapshot()
  const buf = Buffer.from(base64, 'base64')
  const format = detectFormat(buf)
  if (format == 'unknown') return emptySnapshot(format)
  try {
    return { supported: true, format, tags: readTagValues(buf).tags }
  } catch (err: any) {
    log.warn(`[audioTag] 解析标签失败: ${filePath}\n${err?.message ?? err}`)
    return emptySnapshot(format)
  }
}

// 将标签写回音频文件。采用"临时文件 + 回读校验 + 备份回滚"三段式，
// 任一步失败都不会让原文件处于半写状态
export const writeAudioTagFile = async(filePath: string, values: TagValues): Promise<boolean> => {
  if (!isTagEditable(filePath)) return false
  if (!(await existsFile(filePath))) return false
  const stamp = Date.now()
  const ext = extname(filePath)
  let base64 = ''
  try {
    base64 = await readBase64(filePath)
  } catch (err: any) {
    log.warn(`[audioTag] 读取文件失败: ${filePath}\n${err?.message ?? err}`)
    return false
  }
  if (!base64) return false

  const buf = Buffer.from(base64, 'base64')
  if (detectFormat(buf) == 'unknown') return false

  let next: Uint8Array
  try {
    next = writeTagValues(new Uint8Array(buf), values)
  } catch (err: any) {
    log.warn(`[audioTag] 生成标签失败: ${filePath}\n${err?.message ?? err}`)
    return false
  }

  const tmpPath = `${temporaryDirectoryPath}/audio-tag-${stamp}.${ext}`
  const backupPath = `${temporaryDirectoryPath}/audio-tag-bak-${stamp}.${ext}`
  try {
    await writeFile(tmpPath, Buffer.from(next).toString('base64'), 'base64')
    const verifyBase64 = await readBase64(tmpPath)
    if (Buffer.from(verifyBase64, 'base64').length != next.length) {
      log.warn(`[audioTag] 临时文件校验不一致: ${filePath}`)
      return false
    }
    await writeFile(backupPath, base64, 'base64')
    await unlink(filePath)
    await moveFile(tmpPath, filePath)
    log.info(`[audioTag] 标签已写入: ${filePath}`)
    return true
  } catch (err: any) {
    log.error(`[audioTag] 写入标签失败: ${filePath}\n${err?.message ?? err}`)
    // 原文件已被移除或替换失败时，尝试用备份恢复
    if (!(await existsFile(filePath))) {
      await moveFile(backupPath, filePath).catch(() => {})
    }
    return false
  } finally {
    await unlink(tmpPath).catch(() => {})
    await unlink(backupPath).catch(() => {})
  }
}
