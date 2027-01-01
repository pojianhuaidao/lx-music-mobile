import { memo, useCallback, useEffect, useMemo, useState } from 'react'
import { Dimensions, PixelRatio, TouchableOpacity, View } from 'react-native'
import Image from '@/components/common/Image'
import Text from '@/components/common/Text'
import { Icon } from '@/components/common/Icon'
import { createStyle } from '@/utils/tools'
import { scaleSizeH, scaleSizeW } from '@/utils/pixelRatio'
import { useIsPlay, usePlayerMusicInfo, useProgress } from '@/store/player/hook'
import { playNext, playPrev, togglePlay } from '@/core/player/player'
import { NAV_SHEAR_NATIVE_IDS } from '@/config/constant'
import { useAuroraTheme } from '../theme'
import type { AuroraOnColor, AuroraPalette } from '../palette'

interface MiniPlayerBarProps {
  onOpenPlayDetail: () => void
}

/**
 * 播放条基准高度（设计稿 dp）
 * 对齐洛雪原版 PlayerBar：原版是 46 的按钮框 + 上下各约 6 的留白 ≈ 58，这里取同一基准。
 */
const BAR_BASE_HEIGHT = 58
/**
 * 播放条高度占屏高的目标比例
 * 车机横屏窗口高度普遍偏矮（如 2400x896 视口高度仅约 358dp），
 * 播放条若按设计稿 58 基准满额渲染会占到屏高 20% 以上，严重挤压列表与设置页
 */
const BAR_HEIGHT_RATIO = 0.13
/**
 * 条高压缩的硬下限（占基准高度的比例）
 * 旧实现的下限是固定的 52 / 40，低矮窗口下条高会被压到比内部按钮所需高度还矮，
 * 再叠加 container 的 overflow:hidden，上一首/播放/下一首图标的下沿就被垂直裁掉。
 * 现在下限跟随基准高度一起缩放（58 × 0.92 ≈ 53），且控件尺寸由 barH 反推并夹在
 * 「条高 - 上下留白」以内，不再有低于内部控件的可能。
 */
const BAR_MIN_RATIO = 0.92
/** 条内上下留白（占条高比例，58 × 0.09 ≈ 5） */
const BAR_PAD_V_RATIO = 0.09

/**
 * 计算播放条高度与内部控件尺寸
 *
 * 关键不变式：所有控件尺寸都由最终 barH 反推，且以 barH - 2×上下留白 为上限，
 * 即「按钮外框 + 上下留白 ≤ 条高」恒成立，任何窗口比例下按钮都不会溢出条外被裁。
 * 部分车机 ROM 的 windowSize 上报的是像素值而非 dp，这里先与 Dimensions 的 dp 值比对，
 * 明显偏大时按 density 折算，保证 13% 是真实屏高占比。
 */
const getBarMetrics = (winHeight: number) => {
  const baseH = scaleSizeH(BAR_BASE_HEIGHT)
  const dims = Dimensions.get('window')
  const pixelRatio = PixelRatio.get() || 1
  const screenHeight = winHeight > 0
    ? (winHeight > dims.height * 1.2 ? winHeight / pixelRatio : winHeight)
    : dims.height
  const targetH = Math.round(screenHeight * BAR_HEIGHT_RATIO)
  const barH = Math.max(Math.round(baseH * BAR_MIN_RATIO), Math.min(baseH, targetH))
  // barH 与 baseH 处于同一坐标系（createStyle 会对二者做同倍率处理），
  // 所以下面这组派生尺寸的比例关系在最终渲染后依然成立
  const padV = Math.max(4, Math.round(barH * BAR_PAD_V_RATIO))
  const btnCap = Math.max(24, barH - padV * 2)
  // 主播放键 0.84 条高、侧键 0.74 条高，再统一压在 btnCap 以内
  const mainBtn = Math.min(btnCap, Math.max(28, Math.round(barH * 0.84)))
  const sideBtn = Math.min(btnCap, Math.max(26, Math.round(barH * 0.74)))
  const cover = Math.max(24, Math.min(Math.round(barH * 0.72), barH - padV * 2))
  return {
    barH,
    ratio: Math.min(1, barH / Math.max(1, baseH)),
    padV,
    mainBtn,
    sideBtn,
    cover,
    // 图标按洛雪原版口径取按钮框的 0.5（原版 46 框配 24 图标），随按钮一起放大
    icon: Math.max(12, Math.round(sideBtn * 0.5)),
    playIcon: Math.max(14, Math.round(mainBtn * 0.5)),
  }
}

/**
 * 极光迷你播放条
 *
 * 版式：封面 + 歌名/歌手 + 上一首/播放/下一首，底部一条 2dp 进度。
 * 控制能力直接复用 core/player，不改动播放器内核。
 */
export default memo(({ onOpenPlayDetail }: MiniPlayerBarProps) => {
  const { palette: skinPalette, on: skinOn } = useAuroraTheme()
  // 窗口高度直接取 Dimensions 的实时 dp 值：windowSizeTools 在部分车机 ROM 上
  // 报告的是像素值或旋转前的陈旧值，按屏高比例折算会把播放条顶回原基准高度
  const [winHeight, setWinHeight] = useState(() => Dimensions.get('window').height)
  useEffect(() => {
    const handleChange = () => {
      setWinHeight(Dimensions.get('window').height)
    }
    const subscription = Dimensions.addEventListener('change', handleChange)
    return () => {
      subscription.remove()
    }
  }, [])
  const metrics = useMemo(() => getBarMetrics(winHeight), [winHeight])
  const styles = useMemo(() => createStyles(skinPalette, skinOn, metrics), [skinPalette, skinOn, metrics])
  const fontSize = useMemo(() => ({
    // 两行文案同样以条高为上限，避免字号倍率很高时文案顶出条外
    name: Math.min(Math.max(10, Math.round(13 * metrics.ratio)), Math.max(11, Math.round(metrics.barH * 0.26))),
    singer: Math.min(Math.max(9, Math.round(11 * metrics.ratio)), Math.max(10, Math.round(metrics.barH * 0.22))),
    // 图标尺寸跟着按钮框走（0.5 比例，对齐原版 46 框 / 24 图标），不再由 ratio 单独推算
    icon: metrics.icon,
    playIcon: metrics.playIcon,
  }), [metrics])
  const musicInfo = usePlayerMusicInfo()
  const isPlay = useIsPlay()
  const progress = useProgress()

  const barProgressStyle = useMemo(() => ({
    width: `${Math.min(Math.max(progress.progress, 0), 1) * 100}%`,
  } as const), [progress.progress])

  const handleOpenDetail = useCallback(() => {
    if (!musicInfo.id) return
    onOpenPlayDetail()
  }, [musicInfo.id, onOpenPlayDetail])

  const handlePrev = useCallback(() => { void playPrev() }, [])
  const handleNext = useCallback(() => { void playNext() }, [])
  const handleTogglePlay = useCallback(() => { void togglePlay() }, [])

  return (
    <View style={styles.container}>
      <TouchableOpacity activeOpacity={0.85} onPress={handleOpenDetail} style={styles.main}>
        <Image
          url={musicInfo.pic}
          nativeID={NAV_SHEAR_NATIVE_IDS.playDetail_pic}
          style={styles.cover}
        />
        <View style={styles.info}>
          <Text size={fontSize.name} color={skinOn.textPrimary} numberOfLines={1} style={styles.name}>
            {musicInfo.name || '暂无播放'}
          </Text>
          <Text size={fontSize.singer} color={skinOn.textSecondary} numberOfLines={1} style={styles.singer}>
            {musicInfo.singer || '极光'}
          </Text>
        </View>
      </TouchableOpacity>
      <View style={styles.controls}>
        <TouchableOpacity activeOpacity={0.7} onPress={handlePrev} style={styles.sideBtn}>
          <Icon name="prevMusic" size={fontSize.icon} color={skinOn.textPrimary} />
        </TouchableOpacity>
        <TouchableOpacity activeOpacity={0.85} onPress={handleTogglePlay} style={styles.playBtn}>
          <Icon name={isPlay ? 'pause' : 'play'} size={fontSize.playIcon} color={skinPalette.brandAlt} />
        </TouchableOpacity>
        <TouchableOpacity activeOpacity={0.7} onPress={handleNext} style={styles.sideBtn}>
          <Icon name="nextMusic" size={fontSize.icon} color={skinOn.textPrimary} />
        </TouchableOpacity>
        <TouchableOpacity activeOpacity={0.7} onPress={handleOpenDetail} style={styles.listBtn}>
          <Icon name="menu" size={fontSize.icon} color={skinOn.textSecondary} />
        </TouchableOpacity>
      </View>
      <View style={styles.progressTrack}>
        <View style={{ ...styles.progressBar, width: barProgressStyle.width }} />
      </View>
    </View>
  )
})

const createStyles = (skinPalette: AuroraPalette, skinOn: AuroraOnColor, metrics: ReturnType<typeof getBarMetrics>) => {
  const { barH, ratio } = metrics
  const sz = (value: number) => Math.max(1, Math.round(value * ratio))
  // 三个尺寸全部来自 getBarMetrics：都已按 barH 反推并以 barH - 2×留白 为上限
  const coverSize = metrics.cover
  const sideBtnSize = metrics.sideBtn
  const playBtnSize = metrics.mainBtn
  return createStyle({
    container: {
      flexDirection: 'row',
      alignItems: 'center',
      height: barH,
      paddingHorizontal: sz(scaleSizeW(14)),
      // 迷你播放条改为透明悬浮：不再铺整片底色，只保留封面/文字/按钮/细进度条浮在页面背景上
      backgroundColor: 'transparent',
      // 条底已经透明，无需再用 overflow:hidden 兜底裁切；
      // 控件尺寸由 getBarMetrics 保证不超出条高，去掉裁切后即使极端字号也不会切掉图标下沿
    },
    main: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
    },
    cover: {
      width: coverSize,
      height: coverSize,
      borderRadius: sz(scaleSizeW(9)),
      backgroundColor: skinOn.track,
    },
    info: {
      flex: 1,
      marginLeft: sz(scaleSizeW(10)),
      justifyContent: 'center',
    },
    name: {
      fontWeight: '600',
    },
    singer: {
      marginTop: sz(scaleSizeH(3)),
    },
    controls: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    sideBtn: {
      width: sideBtnSize,
      height: sideBtnSize,
      alignItems: 'center',
      justifyContent: 'center',
    },
    playBtn: {
      width: playBtnSize,
      height: playBtnSize,
      borderRadius: Math.round(playBtnSize / 2),
      backgroundColor: '#FFFFFF',
      alignItems: 'center',
      justifyContent: 'center',
      marginHorizontal: sz(scaleSizeW(4)),
    },
    listBtn: {
      width: sideBtnSize,
      height: sideBtnSize,
      alignItems: 'center',
      justifyContent: 'center',
    },
    progressTrack: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      height: 2,
      backgroundColor: skinOn.track,
    },
    progressBar: {
      height: 2,
      backgroundColor: skinPalette.highlight,
    },
  })
}
