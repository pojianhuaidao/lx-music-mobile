import { memo, useCallback, useEffect, useMemo, useState } from 'react'
import { TouchableOpacity, View } from 'react-native'
import { Icon } from '@/components/common/Icon'
import { MUSIC_TOGGLE_MODE, MUSIC_TOGGLE_MODE_LIST, LIST_IDS } from '@/config/constant'
import { useSettingValue } from '@/store/setting/hook'
import { useI18n } from '@/lang'
import { updateSetting } from '@/core/common'
import { toast } from '@/utils/tools'
import { usePlayerMusicInfo, useIsPlay } from '@/store/player/hook'
import { useMusicExistsList } from '@/store/list/hook'
import { collectMusic, playNext, playPrev, togglePlay, uncollectMusic } from '@/core/player/player'
import { createStyle } from '@/utils/tools'
import { useAuroraTheme } from '../../theme'

export interface AuroraControlRowProps {
  /** 播放列表入口 */
  onOpenPlayList: () => void
  /** 紧凑模式（竖屏小窗），整体缩小一档 */
  compact?: boolean
}

type ModeName = 'play_list_loop' | 'play_list_random' | 'play_list_order' | 'play_single_loop' | 'play_single'

/**
 * 深色播放页底（playBg #05070D）上的图标亮度下限
 *
 * 主播放键去掉实心色块后，图标直接压在近黑底上：
 * 品牌紫 #9A7BFF 原始亮度只有 0.58、浅色板的 #7C5CFF 只有 0.47，
 * 小尺寸字形在这种底上会发闷发糊；不足下限就按 5% 步进向白色混合，
 * 只提亮度、不改色相，保持极光的蓝紫调性。
 */
const ICON_MIN_LUMA = 0.72

const parseHex = (hex: string): number[] | null => {
  const m = /^#([0-9a-fA-F]{6})$/.exec(hex)
  if (!m) return null
  const n = parseInt(m[1], 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
const lumaOf = (rgb: number[]) => (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255
const mixWhite = (rgb: number[], amount: number) => rgb.map(c => Math.round(c + (255 - c) * amount))
const toHex = (rgb: number[]) => `#${rgb.map(c => c.toString(16).padStart(2, '0')).join('')}`

const toReadableIcon = (color: string) => {
  const rgb = parseHex(color)
  // 非 #rrggbb 的自定义色原样使用，绝不渲染异常色
  if (!rgb) return color
  if (lumaOf(rgb) >= ICON_MIN_LUMA) return color
  let cur = rgb
  for (let k = 0.1; k <= 1 && lumaOf(cur) < ICON_MIN_LUMA; k += 0.05) {
    cur = mixWhite(rgb, k)
  }
  return toHex(cur)
}

/**
 * 极光音乐风格播放控制行
 *
 * 播放模式、上一首/播放/下一首、收藏、播放列表入口。
 * 全部复用 core/player 既有能力，不改动播放器内核与播放状态。
 */
export default memo(({ onOpenPlayList, compact = false }: AuroraControlRowProps) => {
  const { palette: skinPalette, on: skinOn } = useAuroraTheme()
  // 控制行的尺寸全部来自调用处的内联 dp，样式表只剩对齐属性，无需随主题重建
  const styles = useMemo(() => createStyles(), [])
  const isPlay = useIsPlay()
  const musicInfo = usePlayerMusicInfo()
  const togglePlayMethod = useSettingValue('player.togglePlayMethod')
  const t = useI18n()

  const loveList = useMemo(() => ({ id: LIST_IDS.LOVE, name: '我的收藏' }) as LX.List.MyListInfo, [])
  // useMusicExistsList 只按 id 判断是否已收藏，这里仅做类型收窄，不改变运行时行为
  const isLoved = useMusicExistsList(loveList, musicInfo as unknown as LX.Music.MusicInfo)
  const [loved, setLoved] = useState(isLoved)
  useEffect(() => {
    setLoved(isLoved)
  }, [isLoved, musicInfo.id])

  const toggleNextPlayMode = useCallback(() => {
    let index = MUSIC_TOGGLE_MODE_LIST.indexOf(togglePlayMethod as typeof MUSIC_TOGGLE_MODE_LIST[number])
    if (++index >= MUSIC_TOGGLE_MODE_LIST.length) index = 0
    const mode = MUSIC_TOGGLE_MODE_LIST[index]
    updateSetting({ 'player.togglePlayMethod': mode })
    let modeName: ModeName
    switch (mode) {
      case MUSIC_TOGGLE_MODE.listLoop:
        modeName = 'play_list_loop'
        break
      case MUSIC_TOGGLE_MODE.random:
        modeName = 'play_list_random'
        break
      case MUSIC_TOGGLE_MODE.list:
        modeName = 'play_list_order'
        break
      case MUSIC_TOGGLE_MODE.singleLoop:
        modeName = 'play_single_loop'
        break
      default:
        modeName = 'play_single'
        break
    }
    toast(t(modeName))
  }, [togglePlayMethod, t])

  const playModeIcon = useMemo(() => {
    switch (togglePlayMethod) {
      case MUSIC_TOGGLE_MODE.listLoop:
        return 'list-loop'
      case MUSIC_TOGGLE_MODE.random:
        return 'list-random'
      case MUSIC_TOGGLE_MODE.list:
        return 'list-order'
      case MUSIC_TOGGLE_MODE.singleLoop:
        return 'single-loop'
      default:
        return 'single'
    }
  }, [togglePlayMethod])

  const handleToggleLove = useCallback(() => {
    if (!musicInfo.id) return
    if (loved) {
      uncollectMusic()
      setLoved(false)
    } else {
      collectMusic()
      setLoved(true)
    }
  }, [loved, musicInfo.id])

  // 尺寸对齐洛雪原版 ControlBtn：图标 rawSize = 按钮框 × 0.7（原版 46 框 / 32 图标），
  // 侧键与主键同步放大一档，控件不再显得偏小。
  // 主键去掉实心色块后按钮本身不可见，图标承担全部点击指向性，故给足 0.7 比例。
  const sideBtnSize = compact ? 38 : 44
  const mainBtnSize = compact ? 46 : 56
  const mainIconSize = Math.round(mainBtnSize * 0.7)   // 32 / 39
  // 上一首/下一首用 0.7，播放模式/收藏/播放列表是次级入口，收一档到 0.6，保持主次层次
  const sideIconSize = Math.round(sideBtnSize * 0.7)   // 27 / 31
  const subIconSize = Math.round(sideBtnSize * 0.6)    // 23 / 26
  const mainFg = useMemo(() => toReadableIcon(skinPalette.brandAlt), [skinPalette.brandAlt])

  return (
    <View style={styles.container}>
      <TouchableOpacity
        activeOpacity={0.7}
        onPress={toggleNextPlayMode}
        style={[styles.sideBtn, { width: sideBtnSize, height: sideBtnSize }]}
      >
        <Icon name={playModeIcon} rawSize={subIconSize} color={skinOn.textSecondary} />
      </TouchableOpacity>
      <TouchableOpacity
        activeOpacity={0.7}
        onPress={() => { void playPrev() }}
        style={[styles.sideBtn, { width: sideBtnSize, height: sideBtnSize }]}
      >
        <Icon name="prevMusic" rawSize={sideIconSize} color={skinOn.textPrimary} />
      </TouchableOpacity>
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={() => { void togglePlay() }}
        style={[styles.playBtn, { width: mainBtnSize, height: mainBtnSize }]}
      >
        <Icon name={isPlay ? 'pause' : 'play'} rawSize={mainIconSize} color={mainFg} />
      </TouchableOpacity>
      <TouchableOpacity
        activeOpacity={0.7}
        onPress={() => { void playNext() }}
        style={[styles.sideBtn, { width: sideBtnSize, height: sideBtnSize }]}
      >
        <Icon name="nextMusic" rawSize={sideIconSize} color={skinOn.textPrimary} />
      </TouchableOpacity>
      <TouchableOpacity
        activeOpacity={0.7}
        onPress={handleToggleLove}
        style={[styles.sideBtn, { width: sideBtnSize, height: sideBtnSize }]}
      >
        <Icon name="love" rawSize={subIconSize} color={loved ? skinPalette.brand : skinOn.textSecondary} />
      </TouchableOpacity>
      <TouchableOpacity
        activeOpacity={0.7}
        onPress={onOpenPlayList}
        style={[styles.sideBtn, { width: sideBtnSize, height: sideBtnSize }]}
      >
        <Icon name="menu" rawSize={subIconSize} color={skinOn.textSecondary} />
      </TouchableOpacity>
    </View>
  )
})

const createStyles = () => createStyle({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
  },
  sideBtn: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  playBtn: {
    // 与原版一致：去掉实心品牌色块，透明按钮里只留图标，不再有底色偏移感
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
})
