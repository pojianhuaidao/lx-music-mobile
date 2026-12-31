import { memo, useCallback } from 'react'
import { View } from 'react-native'

import { useSettingValue } from '@/store/setting/hook'
import settingAction from '@/store/setting/action'
import { useI18n } from '@/lang'
import { createStyle } from '@/utils/tools'
import SubTitle from '../../components/SubTitle'
import CheckBoxItem from '../../components/CheckBoxItem'

/**
 * 内置音源注入开关。
 *
 * 移植自魔改车机版的 assets/sources/lx-fusion-v2.0.0.js（全平台融合音源，网易/QQ/酷狗/酷我/咪咕），
 * 脚本已放入 android/app/src/main/assets/lx-builtin-user-api/，开启后下次启动注入到用户音源列表。
 * 默认关闭，保持「APK 不内联音源脚本」的既有约束。
 */
export default memo(() => {
  const t = useI18n()
  const enable = useSettingValue('common.enableBuiltinUserApi')

  const handleChange = useCallback((check: boolean) => {
    settingAction.updateSetting({ 'common.enableBuiltinUserApi': check })
  }, [])

  return (
    <SubTitle title={t('setting_other_builtin_user_api')}>
      <View style={styles.checkBox}>
        <CheckBoxItem check={enable} label={t('setting_other_builtin_user_api_tip')} onChange={handleChange} />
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
