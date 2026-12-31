import { memo, useCallback } from 'react'
import { View } from 'react-native'

import { useSettingValue } from '@/store/setting/hook'
import settingAction from '@/store/setting/action'
import { useI18n } from '@/lang'
import { createStyle } from '@/utils/tools'
import SubTitle from '../../components/SubTitle'
import CheckBoxItem from '../../components/CheckBoxItem'

/**
 * 启动轮播开关（对应魔改包启动/首页轮播能力，纯 RN 实现，默认关闭）。
 */
export default memo(() => {
  const t = useI18n()
  const enable = useSettingValue('common.startupSlideshow')

  const handleChange = useCallback((check: boolean) => {
    settingAction.updateSetting({ 'common.startupSlideshow': check })
  }, [])

  return (
    <SubTitle title={t('setting_other_startup_slideshow')}>
      <View style={styles.checkBox}>
        <CheckBoxItem check={enable} label={t('setting_other_startup_slideshow_tip')} onChange={handleChange} />
      </View>
    </SubTitle>
  )
})

const styles = createStyle({
  checkBox: {
    paddingBottom: 15,
    marginLeft: -25,
  },
})
