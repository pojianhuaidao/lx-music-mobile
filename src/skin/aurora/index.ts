import type { SkinDefinition } from '../types'
import { auroraPalettes } from './palette'
import HomeHorizontal from './HomeHorizontal'
import HomeVertical from './HomeVertical'
import PlayDetailHorizontal from './playDetail/Horizontal'
import PlayDetailVertical from './playDetail/Vertical'

/**
 * 极光皮肤
 *
 * 已接管：横屏首页、竖屏首页、横屏播放页、竖屏播放页四套版式。
 * - 配色为蓝紫冷色调，与沉浸式歌词页的 Skia 渐变背景同源；
 * - 昼夜两套色板，跟随系统主题自动切换；
 * - 播放控制、歌词滚动、进度、列表弹层全部复用洛雪既有能力，不改播放器内核。
 */
const auroraSkin: SkinDefinition = {
  id: 'aurora',
  name: '极光',
  description: '横屏首页与播放页采用蓝紫极光版式，深色环境对比更强，支持昼夜自动切换',
  palettes: auroraPalettes,
  HomeHorizontal,
  HomeVertical,
  PlayDetailHorizontal,
  PlayDetailVertical,
}

export default auroraSkin
