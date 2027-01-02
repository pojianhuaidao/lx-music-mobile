import { memo, useCallback, useEffect, useState } from 'react'
import { View } from 'react-native'

import SubTitle from '../../components/SubTitle'
import Button from '../../components/Button'
import CheckBoxItem from '../../components/CheckBoxItem'
import Text from '@/components/common/Text'
import Input from '@/components/common/Input'
import { useTheme } from '@/store/theme/hook'
import { useSettingValue } from '@/store/setting/hook'
import { updateSetting } from '@/core/common'
import { useI18n } from '@/lang'
import { createStyle, toast } from '@/utils/tools'
import { DEFAULT_SOURCE_UPDATE_URL } from '@/config/sourceUpdate'
import {
  applySourceUpdate,
  checkSourceUpdate,
  importSourceFromSubscription,
  runSourceUpdate,
  type SourceUpdateResult,
} from '@/core/sourceUpdate'

const formatVersionName = (version?: string) => {
  if (!version) return ''
  return /^\d/.test(version) ? `v${version}` : version
}

// 音源更新设置：自动检查开关、订阅地址、当前音源版本状态与手动检查/更新入口
export default memo(() => {
  const t = useI18n()
  const theme = useTheme()
  const autoUpdate = useSettingValue('source.autoUpdate')
  const subscribeUrl = useSettingValue('source.updateUrl')
  const [urlInput, setUrlInput] = useState(subscribeUrl ?? '')
  const [result, setResult] = useState<SourceUpdateResult | null>(null)
  const [isBusy, setIsBusy] = useState(false)

  useEffect(() => {
    setUrlInput(subscribeUrl ?? '')
  }, [subscribeUrl])

  const handleAutoUpdateChange = useCallback((value: boolean) => {
    updateSetting({ 'source.autoUpdate': value })
  }, [])

  const handleSaveUrl = useCallback(() => {
    const url = urlInput.trim()
    if (url && !/^https?:\/\//i.test(url)) {
      toast(t('setting_other_source_update_url_invalid'))
      return
    }
    updateSetting({ 'source.updateUrl': url || DEFAULT_SOURCE_UPDATE_URL })
    toast(t('setting_other_source_update_url_saved'))
  }, [urlInput, t])

  const handleRestoreUrl = useCallback(() => {
    updateSetting({ 'source.updateUrl': DEFAULT_SOURCE_UPDATE_URL })
    setUrlInput(DEFAULT_SOURCE_UPDATE_URL)
    toast(t('setting_other_source_update_url_saved'))
  }, [t])

  const handleCheck = useCallback(async() => {
    if (isBusy) return
    setIsBusy(true)
    try {
      const info = await runSourceUpdate()
      setResult(info)
      if (info.status === 'error') {
        toast(t('setting_other_source_update_failed'))
      } else if (info.status === 'latest') {
        toast(t('setting_other_source_update_latest_toast', { version: formatVersionName(info.latestVersion) }))
      } else if (info.status === 'no-target') {
        toast(t('setting_other_source_update_no_target'))
      }
    } catch (error) {
      console.error('check source update failed', error)
      toast(t('setting_other_source_update_failed'))
    } finally {
      setIsBusy(false)
    }
  }, [isBusy, t])

  const handleApply = useCallback(async() => {
    if (isBusy || !result?.manifest || !result.apiId) return
    setIsBusy(true)
    try {
      const info = await applySourceUpdate(result.manifest, result.apiId)
      toast(t('setting_other_source_update_done', {
        name: info.name,
        version: formatVersionName(info.version),
      }))
      setResult(await checkSourceUpdate())
    } catch (error) {
      console.error('apply source update failed', error)
      toast(t('setting_other_source_update_apply_failed'))
    } finally {
      setIsBusy(false)
    }
  }, [isBusy, result, t])

  const handleImport = useCallback(async() => {
    if (isBusy) return
    setIsBusy(true)
    try {
      const { apiInfo } = await importSourceFromSubscription()
      toast(t('setting_other_source_update_import_done', {
        name: apiInfo?.name ?? '',
        version: formatVersionName(apiInfo?.version),
      }))
      setResult(await checkSourceUpdate())
    } catch (error) {
      console.error('import source from subscription failed', error)
      toast(t('setting_other_source_update_failed'))
    } finally {
      setIsBusy(false)
    }
  }, [isBusy, t])

  const statusText = (() => {
    if (!result) return t('setting_other_source_update_not_checked')
    switch (result.status) {
      case 'latest':
        return t('setting_other_source_update_latest', {
          name: result.apiName ?? '',
          version: formatVersionName(result.localVersion),
        })
      case 'update':
        return t('setting_other_source_update_available', {
          name: result.apiName ?? '',
          from: formatVersionName(result.localVersion),
          to: formatVersionName(result.latestVersion),
        })
      case 'no-target':
        return t('setting_other_source_update_no_target')
      default:
        return t('setting_other_source_update_failed')
    }
  })()

  return (
    <SubTitle title={t('setting_other_source_update')}>
      <CheckBoxItem check={autoUpdate} onChange={handleAutoUpdateChange} marginBottom={8}>
        <Text>{t('setting_other_source_update_auto')}</Text>
      </CheckBoxItem>
      <Text style={styles.desc} size={12} color={theme['c-500']}>{t('setting_other_source_update_auto_tip')}</Text>

      <View style={styles.statusRow}>
        <Text style={styles.statusText} size={13} color={theme['c-500']}>
          {isBusy ? t('setting_other_source_update_checking') : statusText}
        </Text>
      </View>
      {
        result?.notes
          ? (
              <Text style={styles.desc} size={12} color={theme['c-500']}>{result.notes}</Text>
            )
          : null
      }

      <View style={styles.btnRow}>
        <Button disabled={isBusy} onPress={() => { void handleCheck() }}>
          {isBusy ? t('setting_other_source_update_checking') : t('setting_other_source_update_check')}
        </Button>
        {
          result?.status === 'update'
            ? (
                <Button disabled={isBusy} onPress={() => { void handleApply() }}>
                  {t('setting_other_source_update_apply')}
                </Button>
              )
            : null
        }
        {
          result?.status === 'no-target'
            ? (
                <Button disabled={isBusy} onPress={() => { void handleImport() }}>
                  {t('setting_other_source_update_import')}
                </Button>
              )
            : null
        }
      </View>

      <Text style={styles.sectionTitle}>{t('setting_other_source_update_url')}</Text>
      <View style={styles.inputRow}>
        <Input
          value={urlInput}
          onChangeText={setUrlInput}
          placeholder={t('setting_other_source_update_url_placeholder')}
          style={{ ...styles.input, backgroundColor: theme['c-primary-input-background'] }}
          onSubmitEditing={handleSaveUrl}
        />
      </View>
      <View style={styles.btnRow}>
        <Button onPress={handleSaveUrl}>{t('setting_other_source_update_url_save')}</Button>
        <Button onPress={handleRestoreUrl}>{t('setting_other_source_update_url_restore')}</Button>
      </View>
    </SubTitle>
  )
})

const styles = createStyle({
  desc: {
    marginTop: 2,
    marginBottom: 12,
  },
  statusRow: {
    marginBottom: 8,
  },
  statusText: {
    flexShrink: 1,
  },
  sectionTitle: {
    marginTop: 6,
    marginBottom: 4,
  },
  btnRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginBottom: 12,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  input: {
    flexGrow: 1,
    flexShrink: 1,
    borderRadius: 4,
    maxWidth: 420,
  },
})