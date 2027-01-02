import { memo, useCallback, useEffect, useMemo, useState } from 'react'
import { StyleSheet, TouchableOpacity, View, type LayoutChangeEvent } from 'react-native'
import { Canvas, Circle, Rect, Group, LinearGradient, RadialGradient, vec } from '@shopify/react-native-skia'
import { Navigation } from 'react-native-navigation'
import { useDerivedValue, useFrameCallback, useSharedValue } from 'react-native-reanimated'

import Text from '@/components/common/Text'
import { Icon } from '@/components/common/Icon'
import { pop } from '@/navigation'
import { DEFAULT_SKIN_ID, useSkin } from '@/skin'
import { useIsDark } from '@/skin/useSkinMode'
import { useKit } from '@/skin/kit/env'
import { useIsPlay, usePlayerMusicInfo, useProgress } from '@/store/player/hook'
import { togglePlay, playNext, playPrev } from '@/core/player/player'
import { useLrcPlay, useLrcSet } from '@/plugins/lyric'
import { useWindowSize } from '@/utils/hooks'
import { setSpText } from '@/utils/pixelRatio'

/**
 * 沉浸式歌词页
 *
 * 视觉层由 Skia 绘制（渐变光斑 + 呼吸光带），歌词走卡拉 OK 式逐字填充。
 * 说明：
 * - 光斑运动只由时间驱动，不消费音频频谱。播放器内核没有对外暴露 FFT 数据，
 *   这里不做「看起来像频谱」的伪造，避免误导；
 * - 逐字进度用当前行与下一行的时间戳做线性插值，不依赖逐字 LRC（多数音源没有）；
 * - 页面不参与播放状态管理，只读进度并调用既有 togglePlay / playNext / playPrev。
 */

const clamp01 = (v: number) => v < 0 ? 0 : v > 1 ? 1 : v

const formatTime = (sec: number) => {
  if (!Number.isFinite(sec) || sec < 0) sec = 0
  const total = Math.floor(sec)
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`
}

/** 三层光斑的色相集合（十六进制，alpha 与半径在渲染处给死） */
type BlobPalette = {
  /** 主光斑（左上，半径 0.46 屏宽） */
  primary: string
  /** 次光斑（右上，半径 0.40 屏宽） */
  secondary: string
  /** 点缀光斑（下方，半径 0.34 屏宽） */
  accent: string
}

/**
 * 改造前的原始蓝紫青
 *
 * 默认皮肤（洛雪原版）不接管任何版式，沉浸页必须与改造前逐像素一致，
 * 因此它不走下面那套主题取色，直接使用改造前的这三个原值。
 */
const FALLBACK_BLOBS: BlobPalette = {
  primary: '#5B8DEF', // rgba(91,141,239)
  secondary: '#7C5CFF', // rgba(124,92,255)
  accent: '#38D5C4', // rgba(56,213,196)
}

const HEX_RE = /^#([0-9a-fA-F]{6})$/

/** 解析 #RRGGBB，解析不了返回 null，由调用方决定回退 */
const parseHex = (hex: string): [number, number, number] | null => {
  const m = HEX_RE.exec(hex.trim())
  if (!m) return null
  const n = parseInt(m[1], 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** RGB 三元组转回 #RRGGBB */
const toHex = (rgb: [number, number, number]): string =>
  `#${rgb.map(c => c.toString(16).padStart(2, '0')).join('')}`

/**
 * 生成 Skia 可用的 rgba 串
 *
 * 色值非法时退回 fallback（默认皮肤的原始色），任何情况下都不会渲染出异常颜色或抛错。
 */
const toRgba = (hex: string, alpha: number, fallbackHex: string): string => {
  const rgb = parseHex(hex) ?? parseHex(fallbackHex) ?? [0, 0, 0]
  return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${alpha})`
}

/**
 * 生成径向渐变的两个色标
 *
 * 结构固定为「主色 alpha → 同色 alpha 0」，只换色相不动透明度，
 * 保证不同主题下的光斑层次完全一致，只有颜色不同。
 */
const blobStops = (hex: string, alpha: number, fallbackHex: string): string[] => [
  toRgba(hex, alpha, fallbackHex),
  toRgba(hex, 0, fallbackHex),
]

/** 两色各半混色，用于主题没有独立点缀色时保住第三层色相 */
const mixHex = (a: string, b: string): string => {
  const ca = parseHex(a)
  const cb = parseHex(b)
  if (!ca || !cb) return a
  return toHex(ca.map((v, i) => Math.round((v + cb[i]) / 2)) as [number, number, number])
}

/** 按比例把颜色向白色混合（不改色相，只提亮度） */
const withWhite = (rgb: [number, number, number], amount: number): [number, number, number] => [
  Math.round(rgb[0] + (255 - rgb[0]) * amount),
  Math.round(rgb[1] + (255 - rgb[1]) * amount),
  Math.round(rgb[2] + (255 - rgb[2]) * amount),
]

/** 相对亮度（0~1，按人眼权重） */
const lumaOf = (rgb: [number, number, number]): number =>
  (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255

/** 高亮色的基础提亮比例：保留色相的前提下先抬一档亮度 */
const ACCENT_LIGHTEN = 0.28
/** 高亮色的亮度下限：低于这个值在 #05070D 深底上就会糊进背景 */
const ACCENT_MIN_LUMA = 0.66

/**
 * 品牌色 -> 深底上可读的高亮色
 *
 * 与 skin/kit/PlayDetail 的 lighten + ensureLuma 是同一套思路：
 * 1. 先按固定比例向白色混合，保留色相的同时把亮度抬起来；
 * 2. 再施加亮度下限——绯夜的红、苔原的绿、以及浅色模式下的深色板本身就偏暗，
 *    提一档仍压不住近黑底，就继续向白色混合，直到达到 ACCENT_MIN_LUMA。
 * 浅色品牌色（鎏金的金、海盐的亮青）第一步就已达标，不会被过度漂白、色相得以保留。
 * 取不到合法色值时返回 fallback（默认皮肤的原始蓝），绝不渲染出异常颜色。
 */
const toReadableAccent = (hex: string, fallback: string): string => {
  const rgb = parseHex(hex)
  if (!rgb) return fallback
  let cur = withWhite(rgb, ACCENT_LIGHTEN)
  for (let k = 0.05; k <= 1 && lumaOf(cur) < ACCENT_MIN_LUMA; k += 0.05) {
    cur = withWhite(rgb, Math.min(ACCENT_LIGHTEN + k, 1))
  }
  return toHex(cur)
}

/** 改造前写死的蓝紫高亮（默认皮肤必须完全沿用这个原值及其 0.72 / 0.18 / 0.45 透明度） */
const FALLBACK_ACCENT = '#8FB6FF'

/**
 * 沉浸舞台配色
 *
 * 改造前沉浸页把「近黑舞台」写死在页面里，车机白天模式下依然是一片黑。
 * 这里把底色、文字、进度条、图标全部收进舞台配色，由昼夜模式选一套：
 * - 夜间沿用改造前的 #05070D 近黑底 + screen 混色，逐值与老版本一致；
 * - 白天换成雾白底 + multiply 混色（浅底上用 screen 会把光斑冲成一片白），
 *   光斑透明度整体压到 0.55，避免白底被染成大色块。
 * 色相来源仍然是当前皮肤，昼夜只决定舞台明暗，不改变皮肤归属。
 */
type Stage = {
  /** 背景线性渐变三色标 */
  bgStart: string
  bgMid: string
  bgEnd: string
  /** 主文字（歌名 / 控制图标） */
  textPrimary: string
  /** 次文字（歌手名） */
  textSecondary: string
  /** 非当前行歌词 */
  idle: string
  /** 非当前行歌词的译文 */
  idleSub: string
  /** 进度条底槽 */
  trackBg: string
  /** 时间文本 */
  timeText: string
  /** 光斑混色模式 */
  blend: 'screen' | 'multiply'
  /** 光斑透明度倍率 */
  blobScale: number
}

const STAGE_DARK: Stage = {
  bgStart: '#05070D',
  bgMid: '#0A1020',
  bgEnd: '#05070D',
  textPrimary: '#FFFFFF',
  textSecondary: 'rgba(255,255,255,0.62)',
  idle: 'rgba(255,255,255,0.5)',
  idleSub: 'rgba(255,255,255,0.42)',
  trackBg: 'rgba(255,255,255,0.18)',
  timeText: 'rgba(255,255,255,0.55)',
  blend: 'screen',
  blobScale: 1,
}

const STAGE_LIGHT: Stage = {
  bgStart: '#F4F7FC',
  bgMid: '#E7EEF9',
  bgEnd: '#F4F7FC',
  textPrimary: '#12161C',
  textSecondary: 'rgba(18,22,28,0.62)',
  idle: 'rgba(18,22,28,0.45)',
  idleSub: 'rgba(18,22,28,0.36)',
  trackBg: 'rgba(18,22,28,0.14)',
  timeText: 'rgba(18,22,28,0.55)',
  blend: 'multiply',
  blobScale: 0.55,
}

/** 页面内的高亮色集合：当前行歌词 / 副歌词 / 进度填充 / 播放键 */
type HighlightColors = {
  /** 卡拉OK 当前行亮字，同时用于底部进度填充 */
  active: string
  /** 当前行副歌词（同色相，保持原来的 0.72 透明度） */
  activeSub: string
  /** 播放键底色（同色相，保持原来的 0.18 透明度） */
  playFill: string
  /** 播放键描边（同色相，保持原来的 0.45 透明度） */
  playBorder: string
}

/**
 * 取当前皮肤的高亮色
 *
 * 沉浸页原本把高亮写死成蓝色 #8FB6FF，苔原/鎏金/绯夜下背景已经变绿变金，
 * 歌词与进度条却仍是蓝色，观感割裂。这里统一改为皮肤主色（brand），
 * 透明度、尺寸、遮罩与动画一律不动，只换色相来源：
 * - 默认皮肤直接用原始蓝 #8FB6FF，各处与改造前逐值一致；
 * - 其余皮肤走 toReadableAccent，保证深底对比度，同时尽量保留品牌色相。
 */
const useHighlightColors = (isDark: boolean): HighlightColors => {
  const skin = useSkin()
  const env = useKit(skin)
  const brand = env.colors.brand

  return useMemo(() => {
    // 深底上需要提亮才看得清；浅底上再提亮只会被白底吃掉，直接保留品牌色原值
    const active = skin.id === DEFAULT_SKIN_ID
      ? FALLBACK_ACCENT
      : (isDark
        ? toReadableAccent(brand, FALLBACK_ACCENT)
        : (parseHex(brand) ? brand.trim() : FALLBACK_ACCENT))
    return {
      active,
      activeSub: toRgba(active, 0.72, FALLBACK_ACCENT),
      playFill: toRgba(active, 0.18, FALLBACK_ACCENT),
      playBorder: toRgba(active, 0.45, FALLBACK_ACCENT),
    }
  }, [skin.id, brand, isDark])
}

/**
 * 取当前皮肤的光斑配色
 *
 * 沉浸页底色固定是近黑舞台（#05070D），所以这里只借皮肤的三个色相：
 * 品牌色 -> 主光斑、次强调色 -> 次光斑、点缀色 -> 点缀光斑，
 * 透明度、半径比例、blendMode 全部保持在渲染处，不随主题变化。
 *
 * 三条兜底：
 * - 默认皮肤直接用原始蓝紫青，避免被基线色板的洛雪绿染色（默认皮肤必须零视觉变化）；
 * - 鎏金 / 苔原 / 海盐 的 spot 与 brandAlt 同值，此时第三团取两色混色，
 *   否则两团光斑同色、三层色相层次就丢了；
 * - 任何一环取不到合法 #RRGGBB（含字段缺失），该层回退到原始色，绝不让取色引发崩溃。
 */
const useBlobPalette = (): BlobPalette => {
  const skin = useSkin()
  // useKit 负责把色板补成 KitEnv：spot 缺省时已经回落到 brandAlt，昼夜也由它统一处理
  const env = useKit(skin)
  const { brand, brandAlt, spot } = env.colors

  return useMemo(() => {
    if (skin.id === DEFAULT_SKIN_ID) return FALLBACK_BLOBS

    const primary = parseHex(brand) ? brand.trim() : FALLBACK_BLOBS.primary
    const secondary = parseHex(brandAlt) ? brandAlt.trim() : FALLBACK_BLOBS.secondary
    let accent = parseHex(spot) ? spot.trim() : FALLBACK_BLOBS.accent

    // 点缀色与主/次色相同时混出中间调，让第三团光斑仍然是一个独立色相
    const accentLower = accent.toLowerCase()
    if (accentLower === secondary.toLowerCase() || accentLower === primary.toLowerCase()) {
      accent = mixHex(primary, secondary)
    }

    return { primary, secondary, accent }
  }, [skin.id, brand, brandAlt, spot])
}

/** Skia 动态背景：三层渐变光斑 + 底部呼吸光带 */
const AuroraBackdrop = memo(({ width, height, blobs, stage }: { width: number, height: number, blobs: BlobPalette, stage: Stage }) => {
  const time = useSharedValue(0)
  const x1 = useSharedValue(width * 0.3)
  const y1 = useSharedValue(height * 0.25)
  const x2 = useSharedValue(width * 0.72)
  const y2 = useSharedValue(height * 0.42)
  const x3 = useSharedValue(width * 0.5)
  const y3 = useSharedValue(height * 0.78)
  const breath = useSharedValue(0.4)

  // 渐变中心必须与圆心同心：三个光斑的圆心由动画驱动，若 RadialGradient 的 c 写死成 vec(0,0)，
  // 圆内远离原点的部分会被 clamp 到末位颜色，圆半径处 alpha 没有归零，屏幕上就露出圆弧硬边。
  // 这里用派生值把 (cx, cy) 包成普通 { x, y } 对象交给 c，圆心动到哪渐变中心就跟到哪；
  // 必须是纯对象而不是 vec() 的 Skia 句柄，否则跨 JS/UI 线程传递不可序列化。
  const c1 = useDerivedValue(() => ({ x: x1.value, y: y1.value }))
  const c2 = useDerivedValue(() => ({ x: x2.value, y: y2.value }))
  const c3 = useDerivedValue(() => ({ x: x3.value, y: y3.value }))

  useFrameCallback((frame) => {
    'worklet'
    const dt = (frame.timeSincePreviousFrame ?? 16) / 1000
    const t = time.value + dt
    time.value = t
    x1.value = width * 0.5 + Math.sin(t * 0.31) * width * 0.30
    y1.value = height * 0.30 + Math.cos(t * 0.24) * height * 0.12
    x2.value = width * 0.5 + Math.cos(t * 0.19) * width * 0.38
    y2.value = height * 0.46 + Math.sin(t * 0.27) * height * 0.16
    x3.value = width * 0.5 + Math.sin(t * 0.13 + 1.7) * width * 0.34
    y3.value = height * 0.86 + Math.cos(t * 0.21) * height * 0.06
    breath.value = 0.34 + (Math.sin(t * 0.9) * 0.5 + 0.5) * 0.22
  }, true)

  return (
    <Canvas style={StyleSheet.absoluteFill}>
      <Rect x={0} y={0} width={width} height={height}>
        <LinearGradient start={vec(0, 0)} end={vec(width, height)} colors={[stage.bgStart, stage.bgMid, stage.bgEnd]} />
      </Rect>
      {/* 三层光斑的色相来自当前皮肤（品牌色 / 次强调色 / 点缀色），
          alpha 0.55 / 0.50 / 0.34 与半径比例保持改造前的原值，
          只替换颜色来源与昼夜混色模式（夜间 screen / 白天 multiply），
          所以层次与呼吸节奏和原来完全一致 */}
      <Group blendMode={stage.blend}>
        <Circle cx={x1} cy={y1} r={width * 0.46}>
          <RadialGradient c={c1} r={width * 0.46} colors={blobStops(blobs.primary, 0.55 * stage.blobScale, FALLBACK_BLOBS.primary)} />
        </Circle>
        <Circle cx={x2} cy={y2} r={width * 0.40}>
          <RadialGradient c={c2} r={width * 0.40} colors={blobStops(blobs.secondary, 0.50 * stage.blobScale, FALLBACK_BLOBS.secondary)} />
        </Circle>
        <Circle cx={x3} cy={y3} r={width * 0.34}>
          <RadialGradient c={c3} r={width * 0.34} colors={blobStops(blobs.accent, 0.34 * stage.blobScale, FALLBACK_BLOBS.accent)} />
        </Circle>
      </Group>
      {/* 底部呼吸光带原本与第二团光斑同色，跟着同一个色相走，
          否则主题换成暖色后底部仍残留紫调，整页又回到「蓝紫底」的观感；
          它的 alpha 与呼吸节奏不改，只随昼夜压暗 */}
      <Rect x={0} y={height * 0.62} width={width} height={height * 0.38} opacity={breath}>
        <LinearGradient
          start={vec(0, height * 0.62)}
          end={vec(0, height)}
          colors={[
            toRgba(blobs.secondary, 0, FALLBACK_BLOBS.secondary),
            toRgba(blobs.secondary, 0.22 * stage.blobScale, FALLBACK_BLOBS.secondary),
          ]}
        />
      </Rect>
    </Canvas>
  )
})

/** 卡拉 OK 式歌词行：底层暗字撑开宽度，上层亮字按进度裁剪 */
const KaraokeLine = memo(({
  text,
  ratio,
  subText,
  activeColor,
  activeSubColor,
  idleColor,
  idleSubColor,
}: {
  text: string
  ratio: number
  subText?: string
  /** 当前行亮字颜色，跟随皮肤主题色 */
  activeColor: string
  /** 当前行副歌词颜色，与亮字同色相、低一档透明度 */
  activeSubColor: string
  /** 当前行未唱到部分的暗字颜色，跟随昼夜舞台 */
  idleColor: string
  /** 当前行未唱到部分的副歌词颜色，跟随昼夜舞台 */
  idleSubColor: string
}) => {
  const [lineWidth, setLineWidth] = useState(0)
  const fillRatio = clamp01(ratio)
  const handleInnerLayout = (e: LayoutChangeEvent) => {
    const { width } = e.nativeEvent.layout
    // 只关心宽度变化，容差避免同一帧内反复 setState 触发多余重渲染
    setLineWidth(prev => (Math.abs(prev - width) < 0.5 ? prev : width))
  }
  return (
    <View style={styles.karaokeWrap}>
      <View style={styles.karaokeInner} onLayout={handleInnerLayout}>
        <Text style={[styles.karaokeIdle, { color: idleColor }]} numberOfLines={1}>{text}</Text>
        <Text style={[styles.karaokeIdleSub, { color: idleSubColor }]} numberOfLines={1}>{subText || ' '}</Text>
        {/* 遮罩挂在文本块内部：文本块宽度本身就是 lineWidth，left: 0 等价于
            「wrap 宽度与 lineWidth 差值的一半」，左缘恒定不动，只有右缘随进度增长；
            内层仍固定 width: lineWidth，亮字与暗字同宽同对齐，才能像素级重合。
            绝不能再让父级 alignItems 居中定位绝对子元素，否则宽度一变就整体漂移成双影。 */}
        <View pointerEvents="none" style={[styles.karaokeMask, { width: lineWidth * fillRatio }]}>
          <View style={{ width: lineWidth }}>
            <Text style={[styles.karaokeActive, { color: activeColor }]} numberOfLines={1}>{text}</Text>
            <Text style={[styles.karaokeActiveSub, { color: activeSubColor }]} numberOfLines={1}>{subText || ' '}</Text>
          </View>
        </View>
      </View>
    </View>
  )
})

const IdleLine = memo(({ text, color }: { text: string, color: string }) => {
  if (!text) return null
  return <Text style={[styles.idleLine, { color }]} numberOfLines={1}>{text}</Text>
})

export default memo(({ componentId }: { componentId: string }) => {
  const winSize = useWindowSize()
  // 昼夜舞台：夜间近黑底（改造前原值）、白天雾白底，随系统昼夜 / 跟随系统主题实时切换
  const isDark = useIsDark()
  const stage = isDark ? STAGE_DARK : STAGE_LIGHT
  const blobs = useBlobPalette()
  // 高亮色与光斑取自同一套 skin/useKit 入口，默认皮肤在其内部直接短路成原始蓝
  const highlight = useHighlightColors(isDark)

  // 昼夜切换时同步原生层配色：沉浸页背景是 Skia 自绘，导航栏与状态栏不会自己跟着变，
  // 不刷就会在白天模式下露出深色导航栏、并让状态栏图标一直停在浅色
  useEffect(() => {
    Navigation.mergeOptions(componentId, {
      statusBar: { style: isDark ? 'light' : 'dark' },
      navigationBar: { backgroundColor: stage.bgStart },
      layout: { componentBackgroundColor: stage.bgStart },
    })
  }, [componentId, isDark, stage.bgStart])
  const musicInfo = usePlayerMusicInfo()
  const isPlay = useIsPlay()
  const progress = useProgress()
  const lines = useLrcSet()
  const lrcInfo = useLrcPlay()

  const handleBack = useCallback(() => { pop(componentId) }, [componentId])

  const current = lines[lrcInfo.line]
  const prevLines = useMemo(() => {
    const out: string[] = []
    for (let i = lrcInfo.line - 2; i < lrcInfo.line; i++) {
      if (i >= 0) out.push(lines[i]?.text ?? '')
    }
    return out
  }, [lines, lrcInfo.line])
  const nextLines = useMemo(() => {
    const out: string[] = []
    for (let i = lrcInfo.line + 1; i <= lrcInfo.line + 2; i++) {
      if (i < lines.length) out.push(lines[i]?.text ?? '')
    }
    return out
  }, [lines, lrcInfo.line])

  const ratio = useMemo(() => {
    if (!current) return 0
    const start = current.time
    const next = lines[lrcInfo.line + 1]?.time
    const span = Math.max((next ?? start + 4000) - start, 600)
    // progress.nowPlayTime 单位为秒，LRC 时间戳为毫秒
    return clamp01((progress.nowPlayTime * 1000 - start) / span)
  }, [current, lines, lrcInfo.line, progress.nowPlayTime])

  const subText = (current?.extendedLyrics ?? []).find(t => !!t) ?? ''

  const progressRatio = progress.maxPlayTime > 0 ? clamp01(progress.nowPlayTime / progress.maxPlayTime) : 0

  return (
    <View style={[styles.container, { backgroundColor: stage.bgStart }]}>
      <AuroraBackdrop width={winSize.width} height={winSize.height} blobs={blobs} stage={stage} />

      <View style={styles.header}>
        <TouchableOpacity style={styles.headerBtn} onPress={handleBack} activeOpacity={0.6}>
          <Icon name="chevron-left" color={stage.textPrimary} size={22} />
        </TouchableOpacity>
        <View style={styles.headerInfo}>
          <Text style={[styles.songName, { color: stage.textPrimary }]} numberOfLines={1}>{musicInfo.name}</Text>
          <Text style={[styles.singerName, { color: stage.textSecondary }]} numberOfLines={1}>{musicInfo.singer}</Text>
        </View>
      </View>

      <View style={styles.lyricArea} pointerEvents="none">
        {prevLines.map((text, i) => <IdleLine key={`p${i}`} text={text} color={stage.idle} />)}
        {current
          ? (
            <KaraokeLine
              text={current.text}
              subText={subText}
              ratio={ratio}
              activeColor={highlight.active}
              activeSubColor={highlight.activeSub}
              idleColor={stage.idle}
              idleSubColor={stage.idleSub}
            />
          )
          : <Text style={[styles.emptyTip, { color: stage.idle }]}>暂无歌词</Text>
        }
        {nextLines.map((text, i) => <IdleLine key={`n${i}`} text={text} color={stage.idle} />)}
      </View>

      <View style={styles.footer}>
        <View style={[styles.progressTrack, { backgroundColor: stage.trackBg }]}>
          <View
            style={[styles.progressFill, { width: `${progressRatio * 100}%`, backgroundColor: highlight.active }]}
          />
        </View>
        <View style={styles.timeRow}>
          <Text style={[styles.timeText, { color: stage.timeText }]}>{formatTime(progress.nowPlayTime)}</Text>
          <Text style={[styles.timeText, { color: stage.timeText }]}>{formatTime(progress.maxPlayTime)}</Text>
        </View>
        <View style={styles.controlRow}>
          <TouchableOpacity style={styles.ctrlBtn} onPress={() => { void playPrev() }} activeOpacity={0.6}>
            <Icon name="prevMusic" color={stage.textPrimary} size={24} />
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.playBtn, { backgroundColor: highlight.playFill, borderColor: highlight.playBorder }]}
            onPress={togglePlay}
            activeOpacity={0.7}
          >
            <Icon name={isPlay ? 'pause' : 'play'} color={stage.textPrimary} size={30} />
          </TouchableOpacity>
          <TouchableOpacity style={styles.ctrlBtn} onPress={() => { void playNext() }} activeOpacity={0.6}>
            <Icon name="nextMusic" color={stage.textPrimary} size={24} />
          </TouchableOpacity>
        </View>
      </View>
    </View>
  )
})

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#05070D',
  },
  header: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingTop: 18,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerBtn: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerInfo: {
    flex: 1,
    // 返回按钮是 40dp 的触摸区，图标几乎贴着它的右缘；间距取 14dp 后，
    // 图标右缘到歌名首字之间留出约 10~14dp 空隙，标题不会被图标压住
    marginLeft: 14,
  },
  songName: {
    color: '#FFFFFF',
    fontSize: setSpText(16),
    fontWeight: '600',
  },
  singerName: {
    color: 'rgba(255,255,255,0.62)',
    fontSize: setSpText(12),
    marginTop: 2,
  },
  lyricArea: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 28,
    paddingTop: 60,
    paddingBottom: 150,
  },
  karaokeWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 10,
    width: '100%',
  },
  karaokeInner: {
    alignItems: 'center',
  },
  karaokeMask: {
    // 左缘贴住文本块左缘、宽度按进度增长；位置绝不能再交给父级 alignItems 居中，
    // 否则遮罩宽度每帧变化时左缘跟着漂移，亮字与暗字永远对不上，屏上就是两层叠字。
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    overflow: 'hidden',
  },
  karaokeIdle: {
    // 0.34 在 #05070D 深底上只有 ~3:1 的对比度，暗字几乎读不出来；
    // 提到 0.5 后对比度约 5:1，而亮字是满不透明、且经过亮度下限保障（luma ≥ 0.66）的主题高亮色，
    // 始终比这层白暗字更亮更醒目，逐字填充的进度仍然一眼可辨，不会因为提亮暗字而丢掉卡拉 OK 的层次
    color: 'rgba(255,255,255,0.5)',
    fontSize: setSpText(24),
    fontWeight: '600',
    textAlign: 'center',
  },
  karaokeActive: {
    // 颜色由 useHighlightColors 按当前皮肤主色注入（样式数组里的后一项覆盖此处），
    // 默认皮肤仍是 #8FB6FF；字号/字重/对齐保持原值
    fontSize: setSpText(24),
    fontWeight: '600',
    textAlign: 'center',
  },
  karaokeIdleSub: {
    // 副歌词字号只有 13dp，0.22 基本等于看不见；提到 0.42 后仍低于主歌词一档
    color: 'rgba(255,255,255,0.42)',
    fontSize: setSpText(13),
    marginTop: 4,
    textAlign: 'center',
  },
  karaokeActiveSub: {
    // 与亮字同色相，透明度沿用改造前的 0.72（默认皮肤即 rgba(143,182,255,0.72)）
    fontSize: setSpText(13),
    marginTop: 4,
    textAlign: 'center',
  },
  idleLine: {
    // 非当前行：0.28 压在 #05070D 上只有 ~2.6:1，读起来像残影；0.5 与当前行暗字同档，
    // 比满不透明的亮字明显弱，但上下文的歌词能正常看清
    color: 'rgba(255,255,255,0.5)',
    fontSize: setSpText(16),
    marginVertical: 6,
    textAlign: 'center',
  },
  emptyTip: {
    color: 'rgba(255,255,255,0.5)',
    fontSize: setSpText(16),
  },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 26,
    paddingBottom: 22,
  },
  progressTrack: {
    height: 3,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.18)',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    // 底色由 useHighlightColors 注入，与当前行亮字同色，默认皮肤仍是 #8FB6FF
  },
  timeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  timeText: {
    color: 'rgba(255,255,255,0.55)',
    fontSize: setSpText(11),
  },
  controlRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 12,
  },
  ctrlBtn: {
    width: 56,
    height: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  playBtn: {
    width: 64,
    height: 64,
    borderRadius: 32,
    marginHorizontal: 22,
    justifyContent: 'center',
    alignItems: 'center',
    // 底色/描边由 useHighlightColors 注入（透明度仍为 0.18 / 0.45），
    // 默认皮肤即原来的 rgba(143,182,255,0.18) 与 rgba(143,182,255,0.45)
    borderWidth: 1,
  },
})