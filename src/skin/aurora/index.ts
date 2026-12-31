import type { SkinDefinition } from '../types'
import { auroraPalettes } from './palette'

/**
 * 极光皮肤
 *
 * 本皮肤只提供昼夜双色板，不接管任何版式组件：
 * - 首页、播放页骨架仍走洛雪原生实现，行为与改造前完全一致；
 * - 改动面仅限配色与圆角，风险最低；
 * - 深色色板与沉浸式播放页的渐变背景保持同一套取色。
 */
const auroraSkin: SkinDefinition = {
  id: 'aurora',
  name: '极光',
  description: '蓝紫冷色调，深色环境对比更强，支持昼夜自动切换',
  palettes: auroraPalettes,
}

export default auroraSkin