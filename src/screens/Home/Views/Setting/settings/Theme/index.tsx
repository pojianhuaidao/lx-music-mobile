import { memo } from 'react'

// import Section from '../../components/Section'
import Theme from './Theme'
import IsAutoTheme from './IsAutoTheme'
import IsHideBgDark from './IsHideBgDark'
import IsDynamicBg from './IsDynamicBg'
import IsFontShadow from './IsFontShadow'
import GlassBg from './GlassBg'
import Skin from './Skin'
// import { useI18n } from '@/lang/i18n'

export default memo(() => {
  return (
    <>
      <GlassBg />
      <Theme />
      <Skin />
      <IsAutoTheme />
      <IsHideBgDark />
      <IsDynamicBg />
      <IsFontShadow />
    </>
  )
})
