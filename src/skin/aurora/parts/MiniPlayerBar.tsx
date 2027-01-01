import { memo, useCallback, useEffect, useMemo, useState } from 'react'
import { Dimensions, PixelRatio, TouchableOpacity, View } from 'react-native'
import Image from '@/components/common/Image'
import Text from '@/components/common/Text'
import { Icon } from '@/components/common/Icon'
import { createStyle } from '@/utils/tools'
import { scaleSizeH, scaleSizeW, getLayoutScale } from '@/utils/pixelRatio'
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
 * 条高下限就是它，任何窗口都不低于原版高度。
 */
const BAR_BASE_HEIGHT = 58
/**
 * 播放条高度占屏高的目标比例
 * 从 0.13 提到 0.26：条高翻倍后，按比例派生的主播放键/侧键/图标/封面随之翻到约两倍，
 * 车机上不再显得控件偏小。
 */
const BAR_HEIGHT_RATIO = 0.26
/** 条高压缩的硬下限：不再压缩，恒等于原版基准高度（BAR_MIN_SCALE = 1） */
const BAR_MIN_SCALE = 1
/** 条高上限：基准高度的 2 倍 */
const BAR_MAX_SCALE = 2
/** 竖屏（窗口宽 < 高）允许到 2.2 倍，给手机竖向留更多控制区高度 */
const BAR_MAX_SCALE_PORTRAIT = 2.2
/** 条内上下留白（占条高比例，58 × 0.09 ≈ 5） */
const BAR_PAD_V_RATIO = 0.09
/** 条左右内边距（设计稿 dp，与 scaleSizeW(14) 同口径） */
const BAR_PAD_H = 14
/** 文案区最少保留宽度（设计稿 dp）：窄屏竖屏时按钮让位给它，不让歌名被挤成 0 宽 */
const BAR_MIN_TEXT_W = 72
/**
 * 条高系数：一行里「封面 0.72 + 三个侧键 0.74×3 + 主键 0.84」全部按条高派生，
 * 合计 3.78 倍条高。用它把「整行是否放得进窗宽」反解成条高上限。
 */
const BAR_WIDTH_COEF = 0.72 + 0.74 * 3 + 0.84
/** 主播放键左右各 4、文案区左距 10（设计稿 dp），横向预算里先扣掉 */
const BAR_BTN_GAP = 4
const BAR_INFO_GAP = 10

/**
 * 计算播放条高度与内部控件尺寸
 *
 * 条高 = clamp(窗口高 × 26%, 基准高度, 基准高度 × 缩放上限)，再被窗宽能容纳的最大条高压一次；
 * 缩放上限横屏 2 倍、竖屏 2.2 倍。
 * 关键不变式：所有控件尺寸都由最终 barH 反推，且以 barH - 2×上下留白 为上限，
 * 即「按钮外框 + 上下留白 ≤ 条高」恒成立，任何窗口比例下按钮都不会溢出条外被裁。
 * 部分车机 ROM 的 windowSize 上报的是像素值而非 dp，这里先与 Dimensions 的 dp 值比对，
 * 明显偏大时按 density 折算，保证 26% 是真实屏高占比。
 */
const getBarMetrics = (winWidth: number, winHeight: number) => {
  const baseH = scaleSizeH(BAR_BASE_HEIGHT)
  const dims = Dimensions.get('window')
  const pixelRatio = PixelRatio.get() || 1
  const rawWidth = winWidth > 0 ? winWidth : dims.width
  const realWidth = rawWidth > dims.width * 1.2 ? rawWidth / pixelRatio : rawWidth
  const screenHeight = winHeight > 0
    ? (winHeight > dims.height * 1.2 ? winHeight / pixelRatio : winHeight)
    : dims.height
  const isPortrait = realWidth < (winHeight > 0 ? winHeight : dims.height)
  const maxScale = isPortrait ? BAR_MAX_SCALE_PORTRAIT : BAR_MAX_SCALE
  const targetH = Math.round(screenHeight * BAR_HEIGHT_RATIO)
  // 横向预算：条内一行要同时放下封面 + 文案 + 三个侧键 + 主键，
  // 窗宽不够时（手机竖屏）条高到这里封顶，宁可少放大也不让按钮被挤出屏幕。
  const layoutScale = Math.max(0.5, getLayoutScale())
  const usableW = Math.max(120, realWidth / layoutScale - BAR_PAD_H * 2)
  const widthCapH = Math.round(
    (usableW - BAR_BTN_GAP * 2 - BAR_INFO_GAP - BAR_MIN_TEXT_W) / BAR_WIDTH_COEF,
  )
  const barH = Math.max(
    Math.round(baseH * BAR_MIN_SCALE),
    Math.min(Math.round(baseH * maxScale), targetH, widthCapH),
  )
  // zoom 用于字号：条高翻倍时字号同比放大（paddings 仍用 ratio，避免横向撑开）
  const zoom = barH / Math.max(1, baseH)
  const padV = Math.max(4, Math.round(barH * BAR_PAD_V_RATIO))
  const btnCap = Math.max(24, barH - padV * 2)
  // 主播放键 0.84 条高、侧键 0.74 条高，再统一压在 btnCap 以内（放不下就取可用空间的最大值）
  const mainBtn = Math.min(btnCap, Math.max(28, Math.round(barH * 0.84)))
  const sideBtn = Math.min(btnCap, Math.max(26, Math.round(barH * 0.74)))
  const cover = Math.max(24, Math.min(Math.round(barH * 0.72), barH - padV * 2))
  return {
    barH,
    // ratio 仍钳在 1：只用来缩放内边距与圆角，条高翻倍时不把横向留白也撑开
    ratio: Math.min(1, zoom),
    zoom,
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
  // 窗口宽度也订阅：条高上限在竖屏（宽 < 高）时放宽到 2.2 倍
  const [winWidth, setWinWidth] = useState(() => Dimensions.get('window').width)
  const [winHeight, setWinHeight] = useState(() => Dimensions.get('window').height)
  useEffect(() => {
    const handleChange = () => {
      const win = Dimensions.get('window')
      setWinWidth(win.width)
      setWinHeight(win.height)
    }
    const subscription = Dimensions.addEventListener('change', handleChange)
    return () => {
      subscription.remove()
    }
  }, [])
  const metrics = useMemo(() => getBarMetrics(winWidth, winHeight), [winWidth, winHeight])
  const styles = useMemo(() => createStyles(skinPalette, skinOn, metrics), [skinPalette, skinOn, metrics])
  const fontSize = useMemo(() => ({
    // 字号随条高同比放大（zoom = barH / 基准），但各自不超过条高的 0.26 / 0.22，
    // 保证两行文案永远放得进条内，不会被撑出条外
    name: Math.min(Math.max(10, Math.round(13 * metrics.zoom)), Math.max(11, Math.floor(metrics.barH * 0.26))),
    singer: Math.min(Math.max(9, Math.round(11 * metrics.zoom)), Math.max(10, Math.floor(metrics.barH * 0.22))),
    // 图标尺寸跟着按钮框走（0.5 比例，对齐原版 46 框 / 24 图标）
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
