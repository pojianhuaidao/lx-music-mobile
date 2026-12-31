import type { SkinPalettes } from '../types'

/**
 * 极光（Aurora）色板
 *
 * 冷色调深浅差拉开，用于车机深色环境与白天强光下的可读性；
 * 品牌色偏蓝紫，配合沉浸式播放页的渐变背景取色一致。
 */
export const auroraPalettes: SkinPalettes = {
  light: {
    background: '#F4F7FB',
    card: '#FFFFFF',
    brand: '#5B8DEF',
    brandAlt: '#7C5CFF',
    nowPlayingBg: '#101A33',
    selectedBg: '#DCE7FF',
    textPrimary: '#1B2233',
    textSecondary: '#7A8497',
    divider: '#E4E9F2',
    radius: 14,
  },
  dark: {
    background: '#070A12',
    card: '#101624',
    brand: '#6C9BFF',
    brandAlt: '#9A7BFF',
    nowPlayingBg: '#0B1224',
    selectedBg: '#1B2A4D',
    textPrimary: '#EEF2FB',
    textSecondary: '#8C97AC',
    divider: '#1E2433',
    radius: 14,
  },
}

export const auroraPalette = auroraPalettes.light