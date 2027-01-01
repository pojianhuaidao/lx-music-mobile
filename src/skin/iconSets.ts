/**
 * 主题级图标集映射
 *
 * 设计目标：
 * - 取消过去「设置 → 基本设置 → 图标主题」里的全局三选一开关；
 * - 每个主题自带一套控件图标风格，切换主题时图标风格随之改变；
 * - 本文件只做纯数据映射，不依赖任何皮肤组件，
 *   因此可以被 Icon 组件安全引用，不会形成 skin ↔ component 的循环依赖。
 */

export type SkinIconSet = 'default' | 'tabler' | 'iconoir'

/** 主题 id → 图标字体集 */
const SKIN_ICON_SETS: Record<string, SkinIconSet> = {
  default: 'default',
  aurora: 'iconoir',
  liujin: 'default',
  tayuan: 'tabler',
  haiyan: 'iconoir',
  feiye: 'default',
}

/** 旧 id 兼容：改名前的主题 id 仍然可用 */
const LEGACY_ALIAS: Record<string, string> = {
  kuwo: 'liujin',
  qq: 'tayuan',
  kugou: 'haiyan',
  netease: 'feiye',
}

/** 把旧主题 id 归一化为当前主题 id */
export const normalizeSkinId = (id?: string | null): string => {
  if (!id) return 'default'
  return LEGACY_ALIAS[id] ?? id
}

/** 取主题对应的图标集，未登记时回落到内置图标集 */
export const getIconSetOfSkin = (id?: string | null): SkinIconSet => {
  return SKIN_ICON_SETS[normalizeSkinId(id)] ?? 'default'
}

export { SKIN_ICON_SETS, LEGACY_ALIAS }