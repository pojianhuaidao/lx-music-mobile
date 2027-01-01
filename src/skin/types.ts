import type { ComponentType } from 'react'

/**
 * 皮肤色板
 *
 * 独立于既有 Theme 体系（src/theme/themes），仅用于皮肤内部版式骨架取色，
 * 不参与 c-* 语义色映射，避免影响原版组件的表现。
 *
 * 每个皮肤都应提供 light / dark 两套色板，由 useSkin / useSkinMode 依据
 * 当前全局主题的昼夜状态（theme.isDark）自动选择，实现随系统昼夜自动切换。
 */
export interface SkinPalette {
  /** 页面底色 */
  background: string
  /** 卡片底色 */
  card: string
  /** 品牌强调色 */
  brand: string
  /** 次强调色 */
  brandAlt: string
  /** 正在播放区底色 */
  nowPlayingBg: string
  /** 选中态底色 */
  selectedBg: string
  /** 主要文字 */
  textPrimary: string
  /** 次要文字 */
  textSecondary: string
  /** 分割线 */
  divider: string
  /** 圆角（dp） */
  radius: number
  /** 进度与选中高亮色，缺省回落到 brandAlt */
  highlight?: string
  /** 危险 / 取消色，缺省回落到 brand */
  danger?: string
  /** 点缀色（角标、强调图标），缺省回落到 brandAlt */
  spot?: string
  /** 次级底色（分区背板），缺省回落到 card */
  soft?: string
  /** 播放页整页底色（承载浅色歌词），缺省回落到 nowPlayingBg */
  playBg?: string
}

/** 昼夜色板方案 */
export type SkinPaletteScheme = 'light' | 'dark'

/** 补全后的昼夜双色板 */
export interface SkinPalettes {
  light: SkinPalette
  dark: SkinPalette
}

/** 横屏首页皮肤组件，替换横屏首页整体骨架 */
export type SkinHomeHorizontal = ComponentType

/** 竖屏首页皮肤组件，替换竖屏首页整体骨架 */
export type SkinHomeVertical = ComponentType

/** 横屏播放详情页皮肤组件 */
export type SkinPlayDetailHorizontal = ComponentType<{ componentId: string }>

/** 竖屏播放详情页皮肤组件 */
export type SkinPlayDetailVertical = ComponentType<{ componentId: string }>

/**
 * 皮肤定义
 *
 * 所有版式组件均为可选：
 * - 未提供时该页面走洛雪原生实现，保证皮肤可以只接管部分页面；
 * - default 皮肤不提供任何版式组件，渲染路径与改造前完全一致。
 *
 * 取色优先级（低 → 高）：
 *   default 皮肤同昼夜色板兜底 -> palette（昼夜共用基色） -> palettes.light / palettes.dark
 * 因此老皮肤只写 palette 也仍然可用，只是昼夜不区分。
 */
export interface SkinDefinition {
  id: string
  /** 设置页展示名称 */
  name: string
  /** 设置页展示描述 */
  description: string
  /** 皮肤色板（昼夜共用），未提供的字段回落到 default 皮肤同昼夜色板 */
  palette?: Partial<SkinPalette>
  /** 昼夜专属色板，优先于 palette */
  palettes?: {
    light?: Partial<SkinPalette>
    dark?: Partial<SkinPalette>
  }
  HomeHorizontal?: SkinHomeHorizontal
  HomeVertical?: SkinHomeVertical
  PlayDetailHorizontal?: SkinPlayDetailHorizontal
  PlayDetailVertical?: SkinPlayDetailVertical
  /** 该主题使用的控件图标风格，缺省 default */
  iconSet?: SkinIconSet
  /** 主题内控件图标替换表：同一字体集内也可用不同字形，形成各主题独有的控件语汇 */
  icons?: SkinIconOverrides
  /** 版式变体：决定导航、播放条、播放页的形态，不同主题据此真正拉开差异 */
  layout?: SkinLayout
  /** 尺度 token：圆角、留白、密度，让不同主题的模块尺寸各不相同 */
  tokens?: Partial<SkinTokens>
}

/** 主题图标风格 */
export type SkinIconSet = 'default' | 'tabler' | 'iconoir'

/**
 * 主题可覆盖的控件图标位
 *
 * 三套图标字体的字形名完全一致（各 52 个），因此除了换字体集，
 * 还能在同一字体集内给不同主题指定不同字形，例如播放键用实心 play 或线框 play-outline、
 * 列表入口用 menu 或 dots-vertical，让每个主题的控件语汇真正不同。
 */
export interface SkinIconOverrides {
  play?: string
  pause?: string
  prev?: string
  next?: string
  list?: string
  search?: string
  setting?: string
  love?: string
  more?: string
  back?: string
  navSonglist?: string
  navTop?: string
  navLove?: string
  navLocal?: string
}

/** 首页导航形态 */
export type SkinNavVariant = 'capsule' | 'underline' | 'rail'

/** 播放条形态 */
export type SkinBarVariant = 'float' | 'bottom'

/** 播放页形态 */
export type SkinDetailVariant = 'centered' | 'side'

/** 版式变体组合 */
export interface SkinLayout {
  nav: SkinNavVariant
  bar: SkinBarVariant
  detail: SkinDetailVariant
}

/**
 * 尺度 token
 *
 * 三套主题共用同一套骨架组件，但模块大小必须能拉开：
 * radius 控制卡片/胶囊圆角，gutter 控制页面左右留白，
 * density 控制列表行高与模块垂直间距（1.0 为基准）。
 */
export interface SkinTokens {
  radius: number
  gutter: number
  density: number
}

/** 补全色板后的皮肤定义 */
export interface ResolvedSkinDefinition extends SkinDefinition {
  /** 当前昼夜下的色板 */
  palette: SkinPalette
  /** 昼夜双色板（已补全） */
  palettes: SkinPalettes
  /** 当前是否深色（跟随全局主题 theme.isDark） */
  isDark: boolean
}
