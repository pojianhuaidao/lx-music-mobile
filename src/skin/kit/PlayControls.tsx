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
import type { KitEnv } from './env'

export interface PlayControlsProps {
  env: KitEnv
  onOpenPlayList: () => void
  /** 紧凑模式（竖屏小窗），整体缩小一档 */
  compact?: boolean
}

type ModeName = 'play_list_loop' | 'play_list_random' | 'play_list_order' | 'play_single_loop' | 'play_single'

/** 侧键直径（dp） */
const SIDE_BTN = 48
/** 侧键间距（dp） */
const SIDE_GAP = 10
/** 主播放键直径（dp） */
const MAIN_BTN = 68
/**
 * 图标占按钮框的比例，与洛雪原版 ControlBtn 完全一致（rawSize = 框尺寸 × 0.7）。
 * 用 rawSize 而不是 size，是为了跳过 scaleSizeW 的字号倍率：
 * 车机把应用字号开到 1.2 以上时，size 会被再放大一遍，字形撑满按钮、观感发胖。
 */
const ICON_RATIO = 0.7

/** 品牌色在深色播放页底上的亮度下限：低于此值图标会糊进背景 */
const ACCENT_MIN_LUMA = 0.72

const parseHex = (hex: string): number[] | null => {
  const m = /^#([0-9a-fA-F]{6})$/.exec(hex)
  if (!m) return null
  const n = parseInt(m[1], 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
const lumaOf = (rgb: number[]) => (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255
const mixWhite = (rgb: number[], amount: number) => rgb.map(c => Math.round(c + (255 - c) * amount))
const toHex = (rgb: number[]) => `#${rgb.map(c => c.toString(16).padStart(2, '0')).join('')}`

/**
 * 主播放键图标色：取主题品牌色，并按亮度兜底
 *
 * 播放键去掉了实心底框后图标直接落在深色播放页背景上，
 * 苔原的苔绿、绯夜的冷红原样画出来亮度只有 0.4~0.5，实测几乎读不出来；
 * 这里沿用 kit/PlayDetail 的 lighten + ensureLuma 思路，不够亮就逐步向白色混合。
 */
const toReadableAccent = (brand: string) => {
  const rgb = parseHex(brand)
  // 主题允许自定义非 #rrggbb 色值，取不到就原样使用，绝不渲染异常色
  if (!rgb) return brand
  if (lumaOf(rgb) >= ACCENT_MIN_LUMA) return brand
  let cur = rgb
  for (let k = 0.1; k <= 1 && lumaOf(cur) < ACCENT_MIN_LUMA; k += 0.05) {
    cur = mixWhite(rgb, k)
  }
  return toHex(cur)
}

/**
 * 播放控制行
 *
 * 三组结构：左「播放模式 + 收藏」，中「上一首 / 播放 / 下一首」主控，右「播放列表」。
 * 全部按钮使用固定 dp 尺寸与固定间距居中聚拢，超宽横屏不会被拉散成散点；
 * 主播放键对齐洛雪原版：无底框、无圆角块，纯图标 + 品牌色，
 * 图标统一用 rawSize（框尺寸 × 0.7），字形比例与原版一致且天然居中。
 */
export default memo(({ env, onOpenPlayList, compact = false }: PlayControlsProps) => {
  const { colors } = env
  const styles = useMemo(() => createStyles(env), [env])
  const isPlay = useIsPlay()
  const musicInfo = usePlayerMusicInfo()
  const togglePlayMethod = useSettingValue('player.togglePlayMethod')
  const t = useI18n()

  const loveList = useMemo(() => ({ id: LIST_IDS.LOVE, name: '我的收藏' }) as LX.List.MyListInfo, [])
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

  const scale = compact ? 0.86 : 1
  const sideBtn = Math.round(SIDE_BTN * scale)
  const mainBtn = Math.round(MAIN_BTN * scale)
  const gap = Math.round(SIDE_GAP * scale)
  // 全部图标走 rawSize：主键 68×0.7≈48，侧键 48×0.7≈34（compact 按 0.86 等比缩）
  const mainIconSize = Math.round(mainBtn * ICON_RATIO)
  const sideIconSize = Math.round(sideBtn * ICON_RATIO)
  const mainFg = toReadableAccent(colors.brand)

  return (
    <View style={styles.container}>
      <View style={[styles.group, { marginRight: gap * 2 }]}>
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={toggleNextPlayMode}
          style={[styles.ghostBtn, { width: sideBtn, height: sideBtn, marginRight: gap }]}
        >
          <Icon name={playModeIcon} rawSize={sideIconSize} color={colors.onPlaySub} />
        </TouchableOpacity>
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={handleToggleLove}
          style={[styles.ghostBtn, { width: sideBtn, height: sideBtn }]}
        >
          <Icon
            name={env.icons.love}
            rawSize={sideIconSize}
            color={loved ? colors.danger : colors.onPlaySub}
          />
        </TouchableOpacity>
      </View>

      <View style={styles.group}>
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={() => { void playPrev() }}
          style={[styles.ghostBtn, { width: sideBtn, height: sideBtn, marginRight: gap }]}
        >
          <Icon name={env.icons.prev} rawSize={sideIconSize} color={colors.onPlay} />
        </TouchableOpacity>
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={() => { void togglePlay() }}
          style={[styles.playBtn, { width: mainBtn, height: mainBtn }]}
        >
          <Icon
            name={isPlay ? env.icons.pause : env.icons.play}
            rawSize={mainIconSize}
            color={mainFg}
          />
        </TouchableOpacity>
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={() => { void playNext() }}
          style={[styles.ghostBtn, { width: sideBtn, height: sideBtn, marginLeft: gap }]}
        >
          <Icon name={env.icons.next} rawSize={sideIconSize} color={colors.onPlay} />
        </TouchableOpacity>
      </View>

      <View style={[styles.group, { marginLeft: gap * 2 }]}>
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={onOpenPlayList}
          style={[styles.ghostBtn, { width: sideBtn, height: sideBtn }]}
        >
          <Icon name={env.icons.list} rawSize={sideIconSize} color={colors.onPlaySub} />
        </TouchableOpacity>
      </View>
    </View>
  )
})

const createStyles = (env: KitEnv) => createStyle({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  group: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  ghostBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
    backgroundColor: 'transparent',
  },
  playBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    // 与原版一致：不做实心底框，透明按钮里只放图标
    borderRadius: 999,
    backgroundColor: 'transparent',
  },
})