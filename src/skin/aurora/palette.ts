import type { SkinPalette } from '../types'

export type { SkinPalette }

/**
 * 极光（Aurora）皮肤专属色板
 *
 * 在基础色板之上补充版式需要的功能色：
 * - highlight 蓝紫 #5B8DEF / #9A7BFF：进度与选中强调
 * - danger 玫红：喜欢/错误
 * - spot 青绿：品牌标记与角标（与蓝紫形成冷暖对比）
 * - beige 次级底色
 * - playBg 播放页整页底色（近黑蓝，承载白色歌词，与沉浸式页同源）
 */
export interface AuroraPalette extends SkinPalette {
  highlight: string
  danger: string
  spot: string
  beige: string
  playBg: string
}

export interface AuroraPalettes {
  light: AuroraPalette
  dark: AuroraPalette
}

/** 极光视觉基线（昼夜双色板） */
export const auroraPalettes: AuroraPalettes = {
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
    highlight: '#7C5CFF',
    danger: '#F0567A',
    spot: '#24D3C0',
    beige: '#EEF2FA',
    playBg: '#05070D',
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
    highlight: '#9A7BFF',
    danger: '#FF6B8A',
    spot: '#2BE3D0',
    beige: '#101624',
    playBg: '#05070D',
  },
}

/** 浅色色板（兼容既有引用） */
export const auroraPalette = auroraPalettes.light

/** 深底上的前景色（播放页、迷你播放条） */
export const auroraOnDark = {
  textPrimary: '#FFFFFF',
  textSecondary: 'rgba(255, 255, 255, 0.72)',
  track: 'rgba(255, 255, 255, 0.24)',
  divider: 'rgba(255, 255, 255, 0.16)',
} as const

export type AuroraOnColor = typeof auroraOnDark

export default auroraPalettes
