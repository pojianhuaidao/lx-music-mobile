import { createElement } from 'react'
import type { SkinDefinition } from './types'
import defaultSkin, { defaultSkinPalettes, defaultSkinPalette } from './default'
import { themeSeeds, type ThemeSeed } from './themes/seeds'
import { KitHomeHorizontal, KitHomeVertical } from './kit/Home'
import { KitPlayDetailHorizontal, KitPlayDetailVertical } from './kit/PlayDetail'
import { normalizeSkinId } from './iconSets'

/** 缺省皮肤 id，与 defaultSetting['theme.skinId'] 保持一致 */
export const DEFAULT_SKIN_ID = 'default'

/**
 * 把主题种子组装为皮肤定义
 *
 * 五个主题共用 src/skin/kit 里的同一套骨架组件，差异全部由种子数据驱动：
 * 昼夜色板、版式组合（导航 / 播放条 / 播放页）、尺度 token、图标字体集与图标替换表。
 * 因此新增主题只要加一条种子，不再复制整套组件。
 */
const createSkin = (seed: ThemeSeed): SkinDefinition => ({
  id: seed.id,
  name: seed.name,
  description: seed.description,
  palettes: seed.palettes,
  iconSet: seed.iconSet,
  icons: seed.icons,
  layout: seed.layout,
  tokens: seed.tokens,
  HomeHorizontal: () => createElement(KitHomeHorizontal, { seed }),
  HomeVertical: () => createElement(KitHomeVertical, { seed }),
  PlayDetailHorizontal: ({ componentId }) => createElement(KitPlayDetailHorizontal, { seed, componentId }),
  PlayDetailVertical: ({ componentId }) => createElement(KitPlayDetailVertical, { seed, componentId }),
})

/**
 * 皮肤注册表
 *
 * 扩展新主题只需两步：
 * 1. 在 src/skin/themes/seeds.ts 追加一条 ThemeSeed；
 * 2. 追加到本文件的 skins 数组。
 * 不允许改动 screens / store / 接线文件，也不允许复制骨架组件。
 */
export const skins: SkinDefinition[] = [
  defaultSkin,
  ...themeSeeds.map(createSkin),
]

/** 按 id 查找皮肤，旧 id 自动归一化，未命中时回落到 default 皮肤 */
export const getSkin = (id?: string | null): SkinDefinition => {
  if (id) {
    const normalized = normalizeSkinId(id)
    const skin = skins.find(s => s.id === normalized)
    if (skin) return skin
  }
  return defaultSkin
}

export { defaultSkinPalettes, defaultSkinPalette }