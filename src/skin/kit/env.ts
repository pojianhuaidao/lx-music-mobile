import { useEffect, useMemo, useState } from 'react'
import { Dimensions } from 'react-native'
import useIsDark from '../useSkinMode'
import type {
  SkinIconOverrides,
  SkinLayout,
  SkinPalettes,
  SkinTokens,
} from '../types'

/** kit 组件需要的最小主题输入，与 SkinDefinition 结构兼容 */
export interface KitThemeInput {
  palettes: SkinPalettes
  layout?: SkinLayout
  tokens?: Partial<SkinTokens>
  icons?: SkinIconOverrides
}

/** 补齐后的图标语汇 */
export interface KitIcons {
  play: string
  pause: string
  prev: string
  next: string
  list: string
  search: string
  setting: string
  love: string
  more: string
  back: string
  navSonglist: string
  navTop: string
  navLove: string
  navLocal: string
}

/** 补齐后的取色与尺度 */
export interface KitEnv {
  isDark: boolean
  layout: SkinLayout
  tokens: SkinTokens
  icons: KitIcons
  colors: {
    background: string
    card: string
    brand: string
    brandAlt: string
    highlight: string
    danger: string
    spot: string
    soft: string
    textPrimary: string
    textSecondary: string
    divider: string
    playBg: string
    /** 播放页深底上的主文字 */
    onPlay: string
    /** 播放页深底上的次文字 */
    onPlaySub: string
    /** 播放页深底上的轨道色 */
    trackOnPlay: string
    /** 首页等浅底上的轨道色 */
    trackOnSurface: string
  }
  /** 圆角，已按 token 收敛到合理区间 */
  radius: number
  /** 页面左右留白 */
  gutter: number
  /** 密度：影响模块间距与行高 */
  density: number
}

const DEFAULT_LAYOUT: SkinLayout = { nav: 'capsule', bar: 'float', detail: 'side' }
const DEFAULT_TOKENS: SkinTokens = { radius: 12, gutter: 18, density: 1 }

const DEFAULT_ICONS: KitIcons = {
  play: 'play',
  pause: 'pause',
  prev: 'prevMusic',
  next: 'nextMusic',
  list: 'menu',
  search: 'search-2',
  setting: 'setting',
  love: 'love',
  more: 'dots-vertical',
  back: 'chevron-left',
  navSonglist: 'home',
  navTop: 'leaderboard',
  navLove: 'love',
  navLocal: 'sd-card',
}

/** 把种子数据补齐为组件可直接使用的环境对象 */
const resolveKit = (skin: KitThemeInput, isDark: boolean): KitEnv => {
  const palette = isDark ? skin.palettes.dark : skin.palettes.light
  const tokens: SkinTokens = {
    radius: Math.min(Math.max(skin.tokens?.radius ?? DEFAULT_TOKENS.radius, 0), 32),
    gutter: Math.min(Math.max(skin.tokens?.gutter ?? DEFAULT_TOKENS.gutter, 8), 40),
    density: Math.min(Math.max(skin.tokens?.density ?? DEFAULT_TOKENS.density, 0.8), 1.3),
  }
  return {
    isDark,
    layout: skin.layout ?? DEFAULT_LAYOUT,
    tokens,
    icons: { ...DEFAULT_ICONS, ...skin.icons },
    colors: {
      background: palette.background,
      card: palette.card,
      brand: palette.brand,
      brandAlt: palette.brandAlt,
      highlight: palette.highlight ?? palette.brandAlt,
      danger: palette.danger ?? palette.brand,
      spot: palette.spot ?? palette.brandAlt,
      soft: palette.soft ?? palette.card,
      textPrimary: palette.textPrimary,
      textSecondary: palette.textSecondary,
      divider: palette.divider,
      playBg: palette.playBg ?? palette.nowPlayingBg,
      onPlay: '#FFFFFF',
      onPlaySub: 'rgba(255,255,255,0.7)',
      trackOnPlay: 'rgba(255,255,255,0.22)',
      trackOnSurface: palette.divider,
    },
    radius: tokens.radius,
    gutter: tokens.gutter,
    density: tokens.density,
  }
}

/**
 * 读取 kit 环境
 *
 * 直接接收所属主题的种子数据 + 全局昼夜状态，不依赖 src/skin/registry，
 * 因此 kit 组件与注册表之间不存在循环引用。
 */
export const useKit = (skin: KitThemeInput): KitEnv => {
  const isDark = useIsDark()
  return useMemo(() => resolveKit(skin, isDark), [skin, isDark])
}

export { DEFAULT_ICONS }

/**
 * 按背景色亮度挑一个可读的前景色
 *
 * 品牌色深浅差异很大（香槟金很亮、海蓝偏深），播放键这类实心大色块
 * 如果固定用白色图标，浅品牌色下会糊成一片，因此按相对亮度在深/浅之间二选一。
 */
export const pickReadableOn = (background: string, darkCandidate: string): string => {
  const hex = background.replace('#', '')
  if (hex.length < 6) return '#FFFFFF'
  const r = parseInt(hex.slice(0, 2), 16)
  const g = parseInt(hex.slice(2, 4), 16)
  const b = parseInt(hex.slice(4, 6), 16)
  if ([r, g, b].some(n => Number.isNaN(n))) return '#FFFFFF'
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255
  return luminance > 0.62 ? darkCandidate : '#FFFFFF'
}

/**
 * 读取窗口尺寸（dp）
 *
 * 直接取 Dimensions.get('window')：部分车机 ROM 的 windowSize 上报的是物理像素，
 * 用它算封面等模块尺寸会把模块放大到数倍，直接把顶部信息栏挤出屏幕。
 * Dimensions 是 RN 以 dp 为准的权威值，窗口变化时实时刷新。
 */
export const useWindowDp = () => {
  const read = () => {
    const dims = Dimensions.get('window')
    return { width: dims.width, height: dims.height }
  }
  const [size, setSize] = useState(read)

  useEffect(() => {
    const handleChange = () => {
      setSize(read())
    }
    const subscription = Dimensions.addEventListener('change', handleChange)
    return () => {
      subscription.remove()
    }
  }, [])

  return size
}