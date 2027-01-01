import type {
  SkinIconOverrides,
  SkinIconSet,
  SkinLayout,
  SkinPalettes,
  SkinTokens,
} from '../types'

/**
 * 主题种子数据
 *
 * 这里只放「纯数据」：名称、昼夜色板、版式变体、尺度 token、图标语汇。
 * 具体版式组件全部由 src/skin/kit 提供，registry 负责把种子与组件组装成 SkinDefinition。
 *
 * 命名原则：不再使用任何播放软件的品牌名，改为按视觉气质命名。
 */
export interface ThemeSeed {
  id: string
  /** 设置页展示名称 */
  name: string
  /** 设置页展示描述 */
  description: string
  /** 控件图标字体集 */
  iconSet: SkinIconSet
  /** 主题内控件图标替换表 */
  icons: SkinIconOverrides
  /** 版式组合：导航 / 播放条 / 播放页各取一种形态 */
  layout: SkinLayout
  /** 尺度 token：圆角、页面留白、整体密度 */
  tokens: SkinTokens
  palettes: SkinPalettes
}

/**
 * 鎏金
 *
 * 香槟金 + 墨蓝，金属质感偏商务；导航用左侧竖栏（rail），播放条贴底通栏，
 * 直角小圆角（8）、留白收紧、密度略低，整体硬朗克制。
 */
const liujin: ThemeSeed = {
  id: 'liujin',
  name: '鎏金',
  description: '香槟金与墨蓝，竖栏导航 · 贴底播放条 · 硬朗小圆角',
  iconSet: 'default',
  icons: {
    play: 'play',
    list: 'dots-vertical',
    search: 'search-2',
    setting: 'setting',
    love: 'thumbs-up',
    more: 'dots-vertical',
    navSonglist: 'album',
    navTop: 'single',
    navLove: 'thumbs-up',
    navLocal: 'sd-card',
  },
  layout: { nav: 'rail', bar: 'bottom', detail: 'side' },
  tokens: { radius: 8, gutter: 16, density: 0.98 },
  palettes: {
    light: {
      background: '#FAF7F1',
      card: '#FFFFFF',
      brand: '#B8892F',
      brandAlt: '#3B4A5A',
      nowPlayingBg: '#2B2416',
      selectedBg: '#F0E3C6',
      textPrimary: '#211E18',
      textSecondary: '#8A8375',
      divider: '#EAE2D3',
      radius: 8,
      highlight: '#C79A2E',
      danger: '#C4553F',
      spot: '#3B4A5A',
      soft: '#F3EDE1',
      playBg: '#15120C',
    },
    dark: {
      background: '#0F0E0B',
      card: '#1B1914',
      brand: '#D8AC4E',
      brandAlt: '#8FB3C6',
      nowPlayingBg: '#201A10',
      selectedBg: '#332A16',
      textPrimary: '#F3EDE0',
      textSecondary: '#948C7C',
      divider: '#2A261E',
      radius: 8,
      highlight: '#E5BD63',
      danger: '#E0705A',
      spot: '#8FB3C6',
      soft: '#211E17',
      playBg: '#090806',
    },
  },
}

/**
 * 苔原
 *
 * 苔绿 + 浅松石，自然柔和；胶囊导航 + 贴底播放条 + 居中大封面播放页，
 * 中圆角（14）、留白舒展、密度偏松（1.06）。
 */
const tayuan: ThemeSeed = {
  id: 'tayuan',
  name: '苔原',
  description: '苔绿与浅松石，胶囊导航 · 居中封面播放页 · 舒展留白',
  iconSet: 'tabler',
  icons: {
    play: 'play-outline',
    list: 'menu',
    search: 'search-2',
    setting: 'setting',
    love: 'love',
    more: 'menu',
    navSonglist: 'home',
    navTop: 'list-order',
    navLove: 'love',
    navLocal: 'album',
  },
  layout: { nav: 'capsule', bar: 'bottom', detail: 'centered' },
  tokens: { radius: 14, gutter: 20, density: 1.06 },
  palettes: {
    light: {
      background: '#F5F7F4',
      card: '#FFFFFF',
      brand: '#3E7A5D',
      brandAlt: '#86B394',
      nowPlayingBg: '#22352C',
      selectedBg: '#E2EFE6',
      textPrimary: '#1D2A23',
      textSecondary: '#6C7C71',
      divider: '#DFE8E0',
      radius: 14,
      highlight: '#3E7A5D',
      danger: '#C75A50',
      spot: '#86B394',
      soft: '#EBF1EA',
      playBg: '#0F1B15',
    },
    dark: {
      background: '#0B100D',
      card: '#161F19',
      brand: '#6FB995',
      brandAlt: '#A3D3B2',
      nowPlayingBg: '#182A21',
      selectedBg: '#22352A',
      textPrimary: '#E9F1EB',
      textSecondary: '#8CA396',
      divider: '#25302A',
      radius: 14,
      highlight: '#7FC9A4',
      danger: '#E07A70',
      spot: '#A3D3B2',
      soft: '#131B16',
      playBg: '#070D09',
    },
  },
}

/**
 * 海盐
 *
 * 海蓝 + 薄荷青，轻盈通透；胶囊导航 + 悬浮圆角播放条 + 左右分栏播放页，
 * 大圆角（22）、宽留白（24）、密度最高（1.10），模块自带呼吸感。
 */
const haiyan: ThemeSeed = {
  id: 'haiyan',
  name: '海盐',
  description: '海蓝与薄荷青，悬浮播放条 · 大圆角宽留白 · 通透明快',
  iconSet: 'iconoir',
  icons: {
    play: 'play',
    pause: 'pause',
    list: 'menu',
    search: 'search-2',
    setting: 'slider',
    love: 'love',
    more: 'dots-vertical',
    navSonglist: 'music_time',
    navTop: 'leaderboard',
    navLove: 'love',
    navLocal: 'sd-card',
  },
  layout: { nav: 'capsule', bar: 'float', detail: 'side' },
  tokens: { radius: 22, gutter: 24, density: 1.1 },
  palettes: {
    light: {
      background: '#F1F7FB',
      card: '#FFFFFF',
      brand: '#1E86D6',
      brandAlt: '#31BFCB',
      nowPlayingBg: '#0E2C42',
      selectedBg: '#DEF0FA',
      textPrimary: '#13202C',
      textSecondary: '#69808F',
      divider: '#DAE8F1',
      radius: 22,
      highlight: '#31BFCB',
      danger: '#E0574F',
      spot: '#31BFCB',
      soft: '#E7F2F9',
      playBg: '#05101A',
    },
    dark: {
      background: '#070E13',
      card: '#0F1B23',
      brand: '#54ACE8',
      brandAlt: '#4FD8E3',
      nowPlayingBg: '#0F2B3F',
      selectedBg: '#123245',
      textPrimary: '#E6F2F9',
      textSecondary: '#89A2B2',
      divider: '#1B2C37',
      radius: 22,
      highlight: '#5FE0EA',
      danger: '#EE7A72',
      spot: '#4FD8E3',
      soft: '#0D1820',
      playBg: '#030A0E',
    },
  },
}

/**
 * 绯夜
 *
 * 冷调红 + 暖橙，夜行感强；下划线导航 + 贴底播放条 + 居中播放页，
 * 近乎直角（4）、留白最紧（14）、密度最密（0.92），信息密度高、风格锋利。
 */
const feiye: ThemeSeed = {
  id: 'feiye',
  name: '绯夜',
  description: '冷调红与暖橙，下划线导航 · 直角紧凑布局 · 夜行锋利感',
  iconSet: 'default',
  icons: {
    play: 'play',
    pause: 'pause',
    list: 'menu',
    search: 'search-2',
    setting: 'setting',
    love: 'love',
    more: 'dots-vertical',
    navSonglist: 'play-outline',
    navTop: 'leaderboard',
    navLove: 'love',
    navLocal: 'album',
  },
  layout: { nav: 'underline', bar: 'bottom', detail: 'centered' },
  tokens: { radius: 4, gutter: 14, density: 0.92 },
  palettes: {
    light: {
      background: '#FBF5F5',
      card: '#FFFFFF',
      brand: '#D33B45',
      brandAlt: '#FF7A5E',
      nowPlayingBg: '#36161B',
      selectedBg: '#FBE4E4',
      textPrimary: '#241A1B',
      textSecondary: '#8B7475',
      divider: '#EFDADA',
      radius: 4,
      highlight: '#FF3E5F',
      danger: '#C0343D',
      spot: '#3AB6FF',
      soft: '#F7E9E9',
      playBg: '#100A0B',
    },
    dark: {
      background: '#0C0909',
      card: '#1A1314',
      brand: '#F0565F',
      brandAlt: '#FF9070',
      nowPlayingBg: '#2C1216',
      selectedBg: '#3A1A1D',
      textPrimary: '#F6EAEA',
      textSecondary: '#A08586',
      divider: '#2C1F20',
      radius: 4,
      highlight: '#FF5C77',
      danger: '#F07078',
      spot: '#5CC2FF',
      soft: '#1C1415',
      playBg: '#080506',
    },
  },
}

/**
 * 极光
 *
 * 蓝紫渐变 + 青色点缀，冷调通透；下划线导航 + 悬浮播放条 + 左右分栏播放页，
 * 中圆角（16）、均衡留白（20）、基准密度（1.00）。
 */
const aurora: ThemeSeed = {
  id: 'aurora',
  name: '极光',
  description: '蓝紫与青色流光，下划线导航 · 悬浮播放条 · 沉浸歌词页',
  iconSet: 'iconoir',
  icons: {
    play: 'play',
    pause: 'pause',
    list: 'menu',
    search: 'search-2',
    setting: 'slider',
    love: 'love',
    more: 'dots-vertical',
    navSonglist: 'home',
    navTop: 'leaderboard',
    navLove: 'love',
    navLocal: 'sd-card',
  },
  layout: { nav: 'underline', bar: 'float', detail: 'side' },
  tokens: { radius: 16, gutter: 20, density: 1 },
  palettes: {
    light: {
      background: '#F2F6FC',
      card: '#FFFFFF',
      brand: '#4C7DF0',
      brandAlt: '#7C5CFF',
      nowPlayingBg: '#101A33',
      selectedBg: '#DFE8FF',
      textPrimary: '#161C2B',
      textSecondary: '#727C90',
      divider: '#E1E8F3',
      radius: 16,
      highlight: '#6C5CFF',
      danger: '#EE5C7B',
      spot: '#24D3C0',
      soft: '#E9F0FA',
      playBg: '#05070D',
    },
    dark: {
      background: '#070A12',
      card: '#101623',
      brand: '#6C9BFF',
      brandAlt: '#9A7BFF',
      nowPlayingBg: '#0B1224',
      selectedBg: '#17223A',
      textPrimary: '#EDF2FB',
      textSecondary: '#8794AC',
      divider: '#1D2534',
      radius: 16,
      highlight: '#9A7BFF',
      danger: '#F27490',
      spot: '#3EE0CE',
      soft: '#0D1220',
      playBg: '#04050A',
    },
  },
}

export const themeSeeds: ThemeSeed[] = [aurora, liujin, tayuan, haiyan, feiye]

export { aurora, liujin, tayuan, haiyan, feiye }