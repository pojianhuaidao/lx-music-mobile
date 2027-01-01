import { useMemo } from 'react'
import useIsDark from '../useSkinMode'
import { auroraOnDark, auroraPalettes } from './palette'
import type { AuroraOnColor, AuroraPalette } from './palette'

export interface AuroraTheme {
  /** 当前昼夜色板 */
  palette: AuroraPalette
  /** 深底上的前景色（播放页、迷你播放条） */
  on: AuroraOnColor
  /** 当前是否深色 */
  isDark: boolean
}

/**
 * 极光音乐皮肤取色入口
 *
 * 跟随全局主题昼夜状态：系统切换白天/黑夜后自动在 auroraPalettes.light / dark 间切换。
 */
export const useAuroraTheme = (): AuroraTheme => {
  const isDark = useIsDark()
  return useMemo(() => ({
    palette: isDark ? auroraPalettes.dark : auroraPalettes.light,
    on: auroraOnDark,
    isDark,
  }), [isDark])
}

export default useAuroraTheme
