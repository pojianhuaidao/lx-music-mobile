import { Dimensions } from 'react-native'
import { getWindowSize as getWindowSizeRaw } from './nativeModules/utils'
// import { log } from './log'

export type SizeHandler = (size: { width: number, height: number }) => void
export const getWindowSize = async() => {
  return getWindowSizeRaw().then((size) => {
    const scale = Dimensions.get('window').scale
    size.width = size.width / scale
    size.height = size.height / scale
    return size
  })
}

/**
 * 直接从 Dimensions 同步读取当前窗口尺寸（dp）。
 * 车机进出小窗时 ROM 会直接改 configuration（density 1.5 ↔ 1.0、可用区变化），
 * Dimensions.get('window') 每次读取都会反映当前 configuration，不依赖是否派发
 * 'change' 事件；其语义与根视图 layout 尺寸一致（不含状态栏），
 * 因此作为刷新基准，避免与 SizeView 的写入互相覆盖。
 */
export const getWindowSizeFromDimensions = () => {
  const window = Dimensions.get('window')
  return {
    width: Math.round(window.width),
    height: Math.round(window.height),
  }
}

/**
 * 尺寸稳定窗口（ms）：车机进出小窗 / 全屏启动阶段，ROM 分阶段收敛窗口尺寸并连续触发
 * onLayout 与 configuration 变化。若每来一个尺寸就广播一次，所有 useWindowSize 订阅者
 * 会在几百毫秒内连续重排多次，表现为启动后 1-2 秒的画面抖动。
 * 这里把广播合并到「最后一次变化后 350ms」，只把最终收敛值下发一次。
 */
const STABLE_WINDOW_MS = 350

/**
 * 原生尺寸校正容差（dp）：原生窗口尺寸与 Dimensions 结果相差 2dp 以内视为同一尺寸，
 * 不再二次广播，避免同一次刷新连推两个尺寸。
 */
const NATIVE_CORRECTION_TOLERANCE = 2

export const windowSizeTools = {
  size: {
    width: 0,
    height: 0,
  },
  listeners: [] as SizeHandler[],
  stableTimer: null as ReturnType<typeof setTimeout> | null,
  getSize() {
    return this.size
  },
  onSizeChanged(handler: SizeHandler) {
    this.listeners.push(handler)

    return () => {
      this.listeners.splice(this.listeners.indexOf(handler), 1)
    }
  },
  /** 立即向所有订阅者广播当前尺寸 */
  broadcast() {
    for (const handler of [...this.listeners]) {
      try {
        handler(this.size)
      } catch (err) {
        console.error('[windowSizeTools] size handler error', err)
      }
    }
  },
  /** 清除待广播的稳定窗口计时器 */
  clearStableTimer() {
    if (this.stableTimer) {
      clearTimeout(this.stableTimer)
      this.stableTimer = null
    }
  },
  /**
   * 稳定窗口内只保留最终收敛值：每次尺寸变化都重置计时器，
   * 350ms 内没有新变化才把当前尺寸（即最终值）广播出去一次。
   */
  scheduleBroadcast() {
    this.clearStableTimer()
    this.stableTimer = setTimeout(() => {
      this.stableTimer = null
      this.broadcast()
    }, STABLE_WINDOW_MS)
  },
  /**
   * 应用一次尺寸。尺寸未变化时默认不广播；
   * force 为 true 时即使尺寸完全相同也立即强制广播一次，用于
   * 全屏 → 系统虚拟 PiP 这类「尺寸数值恰好相同、但窗口 Surface 已换帧」的场景，
   * 否则订阅者（useWindowSize）收不到通知，界面会停留在旧布局。
   * 非强制场景下 this.size 立即更新（pixelRatio 等同步读取立即生效），
   * 但广播推迟到稳定窗口结束，避免过渡期逐次广播造成布局抖动。
   * @returns 是否发生了实际更新
   */
  applySize(size: { width: number, height: number }, force = false) {
    const width = Math.round(size.width)
    const height = Math.round(size.height)
    if (!width || !height) return false
    if (!force && this.size.width === width && this.size.height === height) return false
    this.size = { width, height }
    if (force) {
      this.clearStableTimer()
      this.broadcast()
    } else {
      this.scheduleBroadcast()
    }
    return true
  },
  /**
   * 重新读取窗口尺寸并广播。
   * 用于进出小窗 / 双小窗并存 / ROM recreate 后刷新布局基准。
   * 使用 Dimensions 同步取值：它直接反映当前 configuration，
   * 不存在异步桥延迟，也不会因 ROM 未派发 change 事件而取到旧值；
   * 随后再用原生窗口尺寸做一次校正，覆盖 ROM 只改 Surface 不改 configuration 的情况。
   * 校正仅在差值超过 2dp 时才应用，避免同一次刷新连推两个尺寸。
   * @param force 是否强制广播（尺寸未变化也广播）
   */
  async refresh(force = false) {
    const size = getWindowSizeFromDimensions()
    let changed = this.applySize(size, force)
    // 原生侧窗口尺寸可能已经变化而 Dimensions 尚未同步（PiP 过渡期间）
    try {
      const nativeSize = await getWindowSize()
      if (nativeSize.width && nativeSize.height) {
        const diffWidth = Math.abs(Math.round(nativeSize.width) - this.size.width)
        const diffHeight = Math.abs(Math.round(nativeSize.height) - this.size.height)
        if (diffWidth > NATIVE_CORRECTION_TOLERANCE || diffHeight > NATIVE_CORRECTION_TOLERANCE) {
          changed = this.applySize(nativeSize, force) || changed
        }
      }
    } catch {
      // 原生取值失败时以 Dimensions 结果为准
    }
    return { size: this.size, changed }
  },
  async init() {
    const size = await getWindowSize()
    // log.info('win size', size)
    if (size.width) {
      this.applySize(size)
    } else {
      this.applySize(getWindowSizeFromDimensions())
    }
    // 监听 configuration 变化（车机小窗切换会改变 density 与可用区），
    // 原来的监听被整段注释导致小窗下尺寸永远停留在全屏值
    let timer: ReturnType<typeof setTimeout> | null = null
    Dimensions.addEventListener('change', () => {
      // 合并短时间内的多次 change，避免布局抖动
      if (timer) clearTimeout(timer)
      timer = setTimeout(() => {
        timer = null
        void this.refresh()
      }, 100)
    })
    // console.log('init windowSizeTools')
    return size
  },
  setWindowSize(width: number, height: number) {
    this.applySize({ width, height })
  },
}
