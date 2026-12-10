/**
 * Created by qianxin on 17/6/1.
 * 屏幕工具类
 * ui设计基准,iphone 6
 * width:375
 * height:667
 *
 * 注意：车机小窗态（display 13，density 1.0）与全屏态（density 1.5）之间
 * 窗口尺寸与 density 会同时变化，因此缩放基准不能在模块加载时一次性冻结，
 * 必须在每次调用时按当前窗口尺寸重新计算，否则小窗下字号/内边距偏大导致溢出。
 * 模块级常量（如各页面 HEADER_HEIGHT）仍为启动时的取值，属已知取舍；
 * 需要随窗口实时变化的尺寸请在组件内用 useWindowSize 计算。
 */
import { Dimensions, PixelRatio } from 'react-native'
import { windowSizeTools } from './windowSizeTools'

// 高保真的宽度和高度
const designWidth = 375.0
const designHeight = 667.0

// 获取屏幕的dp
const getSize = () => {
  const size = windowSizeTools.getSize()
  if (size.width && size.height) return size
  const window = Dimensions.get('window')
  return {
    width: window.width,
    height: window.height,
  }
}

let sizeKey = ''
let screenW = 375
let screenH = 667
let fontScale = 1
let layoutScale = 1

/** 容器与字号的统一缩放上限（与历史实现的 3.1 保持一致） */
const MAX_LAYOUT_SCALE = 3.1

const updateScale = () => {
  const size = getSize()
  const key = `${Math.round(size.width)}x${Math.round(size.height)}`
  if (key === sizeKey) return
  sizeKey = key
  screenW = size.width
  screenH = size.height
  if (screenW > screenH) {
    const temp = screenW
    screenW = screenH
    screenH = temp
  }
  fontScale = PixelRatio.getFontScale()
  // 统一口径：容器与字号都只使用「窗口 dp 相对 375x667 设计基准」的同一个倍率。
  // 旧实现里容器走「PixelRatio 换算出的像素 / 设计基准 / PixelRatio」、字号走
  // 「dp / 设计基准，且钳到 1.3」，两条链路只有在 PixelRatio.get() 与窗口真实
  // density 完全一致时才近似相等；车机 2400x896 上两者不同源，容器与字号比例
  // 被拉开，固定行高装不下按字号口径算出的双行文本，表现为压字/行间零间距。
  layoutScale = Math.min(screenW / designWidth, screenH / designHeight, MAX_LAYOUT_SCALE)
}
updateScale()

/** 当前窗口的容器/字号统一缩放倍率（设计基准 375x667 → 当前窗口 dp） */
export function getLayoutScale() {
  updateScale()
  return layoutScale
}

/**
 * 设置text
 * @param size  px
 * @returns dp
 */
export function getTextSize(size: number) {
  // 与 scaleSizeH/scaleSizeW 使用同一个倍率，保证文本与容器严格等比：
  // 行高（容器口径）永远不会小于按字号口径算出的文本块高度。
  // 除以 fontScale 是为了抵消 RN Text 默认 allowFontScaling 的放大，
  // 使最终渲染字号仍等于 size * layoutScale。
  size = Math.floor(size * getLayoutScale() / fontScale)
  return size
}
export function setSpText(size: number) {
  return getTextSize(size) * global.lx.fontSize
}

/** 单行文本块的实际占位高度（dp），用于给多行容器兜底最小高度 */
export function getTextLineHeight(size: number) {
  return Math.ceil(getTextSize(size) * global.lx.fontSize * 1.36)
}

/**
 * 计算列表行高：取「设计稿行高按统一倍率缩放后的值」与「行内文本实际占位高度 + 内边距」
 * 的较大者。双行（歌名 + 歌手）等固定行高的行永远不会被文本撑破，
 * 也不会因为窗口倍率变化而压字/裁切；单行行高在常规窗口下与旧值一致。
 * @param base 设计稿行高
 * @param lineSizes 行内各文本的字号（设计稿单位）
 * @param extraPadding 文本块之外的额外内边距（设计稿单位）
 */
export function getRowHeight(base: number, lineSizes: number[] = [], extraPadding = 0) {
  const baseHeight = scaleSizeH(base)
  if (!lineSizes.length) return baseHeight
  const contentHeight = lineSizes.reduce((total, size) => total + getTextLineHeight(size), 0) +
    (extraPadding > 0 ? scaleSizeH(extraPadding) : 0)
  return Math.max(baseHeight, contentHeight)
}

/**
 * 设置高度
 * @param size  px
 * @returns dp
 */
export function scaleSizeH(size: number) {
  size = Math.floor(size * getLayoutScale())
  return size * global.lx.fontSize
}

/**
 * 设置宽度
 * @param size  px
 * @returns dp
 */
export function scaleSizeW(size: number) {
  size = Math.floor(size * getLayoutScale())
  return size * global.lx.fontSize
}


export const scaleSizeWR = (size: number) => {
  return size * 2 - scaleSizeW(size)
}

export const scaleSizeAbsHR = (size: number) => {
  return size * 2 - Math.floor(size * getLayoutScale())
}
