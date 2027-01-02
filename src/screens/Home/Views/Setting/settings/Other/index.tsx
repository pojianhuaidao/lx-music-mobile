import { memo } from 'react'

import Section from '../../components/Section'
import AppUpdate from './AppUpdate'
import SourceUpdate from './SourceUpdate'
import ResourceCache from './ResourceCache'
import MetaCache from './MetaCache'
import DislikeList from './DislikeList'
import Log from './Log'
import StartupSlideshow from './StartupSlideshow'
// import MaxCache from './MaxCache'
import { useI18n } from '@/lang'

export default memo(() => {
  const t = useI18n()

  return (
    <Section title={t('setting_other')}>
      <AppUpdate />
      <SourceUpdate />
      <ResourceCache />
      <MetaCache />
      <DislikeList />
      <StartupSlideshow />
      <Log />
      {/* <MaxCache /> */}
    </Section>
  )
})