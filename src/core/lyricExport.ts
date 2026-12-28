import { getLyricInfo } from '@/core/music/online'
import { buildLyrics } from '@/utils/lrcTools'
import { existsFile, mkdir, privateStorageDirectoryPath, writeFile } from '@/utils/fs'
import { log } from '@/utils/log'
import { toast } from '@/utils/tools'

// 歌词导出目录（应用私有目录，无需额外存储权限）
export const lyricExportDir = `${privateStorageDirectoryPath}/lyric`

const invalidFileNameRx = /[\\/:*?"<>|\r\n\t]+/g

export const getLyricFileName = (musicInfo: LX.Music.MusicInfoOnline) => {
  const name = (musicInfo.name || 'music').replace(invalidFileNameRx, ' ').trim()
  const singer = (musicInfo.singer || '').replace(invalidFileNameRx, ' ').trim()
  const base = singer ? `${name} - ${singer}` : name
  return `${base.slice(0, 80)}.lrc`
}

export interface LyricExportOptions {
  // 保留翻译歌词（按主歌词时间轴裁剪）
  translation?: boolean
  // 保留音译（罗马音）歌词（按主歌词时间轴裁剪）
  roma?: boolean
  // 在文件末尾打包逐字歌词（awlrc）
  wordByWord?: boolean
}

const ensureLyricDir = async() => {
  if (await existsFile(lyricExportDir)) return
  try {
    await mkdir(lyricExportDir)
  } catch (error: any) {
    // 目录可能已被其他任务创建
    log.warn(`[lyricExport] 创建目录失败: ${error?.message ?? error}`)
  }
}

/**
 * 导出歌曲歌词为 .lrc 文件
 * @returns 成功时返回文件绝对路径，失败返回 null
 */
export const exportLyric = async(musicInfo: LX.Music.MusicInfoOnline, options: LyricExportOptions = {}): Promise<string | null> => {
  const {
    translation = true,
    roma = true,
    wordByWord = true,
  } = options

  try {
    const lyricInfo = await getLyricInfo({ musicInfo, isRefresh: false })
    if (!lyricInfo?.lyric) {
      toast(global.i18n.t('export_lyric_empty'), 'long')
      return null
    }

    const content = buildLyrics(lyricInfo, wordByWord, translation, roma)
    await ensureLyricDir()
    const filePath = `${lyricExportDir}/${getLyricFileName(musicInfo)}`
    await writeFile(filePath, content, 'utf8')
    log.info(`[lyricExport] 歌词已导出: ${filePath}`)
    toast(`${global.i18n.t('export_lyric_success')}${filePath}`, 'long')
    return filePath
  } catch (error: any) {
    log.error(`[lyricExport] 导出歌词失败: ${error?.message ?? error}`)
    toast(global.i18n.t('export_lyric_failed'), 'long')
    return null
  }
}
