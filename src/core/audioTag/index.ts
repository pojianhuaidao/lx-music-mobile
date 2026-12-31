import { Buffer } from '@craftzdog/react-native-buffer'
import { readFile, writeFile, stat, extname } from '@/utils/fs'
import { log } from '@/utils/log'
import { replaceId3v2Tag, type Id3v2Tag } from './id3v2'

export interface WriteLocalTagOptions {
  title?: string
  artist?: string
  album?: string
  /** 封面图片本地路径，写入为 APIC 帧 */
  coverPath?: string
  /** 允许写入的最大文件体积，超过则放弃，避免一次性把大文件读进内存 */
  maxFileSize?: number
}

const DEFAULT_MAX_FILE_SIZE = 80 * 1024 * 1024

const getMime = (path: string) => {
  switch (extname(path).toLowerCase()) {
    case 'png': return 'image/png'
    case 'webp': return 'image/webp'
    default: return 'image/jpeg'
  }
}

/**
 * 把标题/艺术家/专辑/封面写入本地 mp3 文件的 ID3v2.3 标签。
 *
 * 这是魔改包 Java 侧 jaudiotagger 能力的纯 JS 替代实现：不支持 flac/m4a/asf 等容器，
 * 也不改写音频帧，仅替换文件头部的 ID3v2 标签块。
 */
export const writeLocalMusicTag = async(filePath: string, options: WriteLocalTagOptions): Promise<{ ok: boolean, message: string }> => {
  if (extname(filePath).toLowerCase() !== 'mp3') {
    return { ok: false, message: 'only mp3 is supported' }
  }
  const fileStat = await stat(filePath)
  if (!fileStat.size) return { ok: false, message: 'empty file' }
  const maxFileSize = options.maxFileSize ?? DEFAULT_MAX_FILE_SIZE
  if (fileStat.size > maxFileSize) return { ok: false, message: 'file too large' }

  const tag: Id3v2Tag = {
    title: options.title,
    artist: options.artist,
    album: options.album,
  }
  if (options.coverPath) {
    try {
      const cover = Buffer.from(await readFile(options.coverPath, 'base64'), 'base64')
      tag.cover = new Uint8Array(cover)
      tag.coverMime = getMime(options.coverPath)
    } catch (err) {
      log.warn('read cover failed', err)
    }
  }

  const base64 = await readFile(filePath, 'base64')
  const origin = Buffer.from(base64, 'base64')
  const next = replaceId3v2Tag(new Uint8Array(origin), tag)
  await writeFile(filePath, Buffer.from(next).toString('base64'), 'base64')
  return { ok: true, message: 'ok' }
}

export { parseId3v2Size, buildId3v2Tag, replaceId3v2Tag } from './id3v2'
export type { Id3v2Tag } from './id3v2'
