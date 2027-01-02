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
import { cloneDefaultSubscriptions, createSubscriptionId, type SourceSubscription } from '@/config/sourceUpdate'
import {
  applySourceUpdate,
  checkAllSubscriptions,
  importSourceFromSubscriptionFor,
  type SourceUpdateEntry,
} from '@/core/sourceUpdate'

const formatVersionName = (version?: string) => {
  if (!version) return ''
  return /^\d/.test(version) ? `v${version}` : version
}

const isHttpUrl = (url: string) => /^https?:\/\//i.test(url)

// 音源更新设置：自动检查开关、订阅源列表（可增删启停）、逐条检查与单独更新
export default memo(() => {
  const t = useI18n()
  const theme = useTheme()
  const autoUpdate = useSettingValue('source.autoUpdate')
  const subscriptions = useSettingValue('source.subscriptions')
  const [entries, setEntries] = useState<SourceUpdateEntry[] | null>(null)
  const [isBusy, setIsBusy] = useState(false)
  const [showManage, setShowManage] = useState(false)
  const [newName, setNewName] = useState('')
  const [newUrl, setNewUrl] = useState('')

  const subList: SourceSubscription[] = Array.isArray(subscriptions) && subscriptions.length
    ? subscriptions
    : cloneDefaultSubscriptions()

  // 订阅源增删或启停后，之前的结果已不对应当前启用列表；仅改名不影响结果有效性
  const subKey = subList.map(item => `${item.id}:${item.enabled ? 1 : 0}`).join('|')

  useEffect(() => {
    setEntries(null)
  }, [subKey])

  const saveSubscriptions = useCallback((list: SourceSubscription[]) => {
    updateSetting({ 'source.subscriptions': list })
  }, [])

  const handleAutoUpdateChange = useCallback((value: boolean) => {
    updateSetting({ 'source.autoUpdate': value })
  }, [])

  const handleToggleSub = useCallback((id: string, enabled: boolean) => {
    saveSubscriptions(subList.map(item => item.id === id ? { ...item, enabled } : item))
  }, [subList, saveSubscriptions])

  const handleRemoveSub = useCallback((id: string) => {
    saveSubscriptions(subList.filter(item => item.id !== id))
    toast(t('setting_other_source_update_sub_removed'))
  }, [subList, saveSubscriptions, t])

  const handleAddSub = useCallback(() => {
    const url = newUrl.trim()
    if (!isHttpUrl(url)) {
      toast(t('setting_other_source_update_sub_invalid'))
      return
    }
    if (subList.some(item => item.url.trim() === url)) {
      toast(t('setting_other_source_update_sub_exists'))
      return
    }
    saveSubscriptions([...subList, {
      id: createSubscriptionId(),
      name: newName.trim(),
      url,
      enabled: true,
    }])
    setNewName('')
    setNewUrl('')
    toast(t('setting_other_source_update_sub_added'))
  }, [newName, newUrl, subList, saveSubscriptions, t])

  const handleRestoreSubs = useCallback(() => {
    saveSubscriptions(cloneDefaultSubscriptions())
    toast(t('setting_other_source_update_sub_restored'))
  }, [saveSubscriptions, t])

  const handleCheck = useCallback(async() => {
    if (isBusy) return
    setIsBusy(true)
    try {
      const result = await checkAllSubscriptions()
      setEntries(result)
      if (!result.length) {
        toast(t('setting_other_source_update_none_enabled'))
      } else if (result.every(item => item.status === 'error')) {
        toast(t('setting_other_source_update_failed'))
      } else if (result.every(item => item.status === 'latest')) {
        toast(t('setting_other_source_update_all_latest'))
      }
    } catch (error) {
      console.error('check source update failed', error)
      toast(t('setting_other_source_update_failed'))
    } finally {
      setIsBusy(false)
    }
  }, [isBusy, t])

  const applyEntry = useCallback(async(entry: SourceUpdateEntry) => {
    if (!entry.manifest || !entry.apiId) return false
    const info = await applySourceUpdate(entry.manifest, entry.apiId)
    toast(t('setting_other_source_update_done', {
      name: info.name,
      version: formatVersionName(info.version),
    }))
    return true
  }, [t])

  const handleApply = useCallback(async(entry: SourceUpdateEntry) => {
    if (isBusy) return
    setIsBusy(true)
    try {
      await applyEntry(entry)
      setEntries(await checkAllSubscriptions())
    } catch (error) {
      console.error('apply source update failed', error)
      toast(t('setting_other_source_update_apply_failed'))
    } finally {
      setIsBusy(false)
    }
  }, [applyEntry, isBusy, t])

  const handleApplyAll = useCallback(async() => {
    if (isBusy) return
    setIsBusy(true)
    try {
      const pending = (entries ?? []).filter(item => item.status === 'update')
      let count = 0
      for (const entry of pending) {
        try {
          if (await applyEntry(entry)) count++
        } catch (error) {
          console.error('apply source update failed', error)
        }
      }
      if (count) toast(t('setting_other_source_update_updated_count', { count }))
      setEntries(await checkAllSubscriptions())
    } finally {
      setIsBusy(false)
    }
  }, [applyEntry, entries, isBusy, t])

  const handleImport = useCallback(async(entry: SourceUpdateEntry) => {
    if (isBusy) return
    const sub = subList.find(item => item.id === entry.subId)
    if (!sub) return
    setIsBusy(true)
    try {
      const { apiInfo } = await importSourceFromSubscriptionFor(sub)
      toast(t('setting_other_source_update_import_done', {
        name: apiInfo?.name ?? '',
        version: formatVersionName(apiInfo?.version),
      }))
      setEntries(await checkAllSubscriptions())
    } catch (error) {
      console.error('import source from subscription failed', error)
      toast(t('setting_other_source_update_failed'))
    } finally {
      setIsBusy(false)
    }
  }, [isBusy, subList, t])

  const entryText = useCallback((entry: SourceUpdateEntry) => {
    switch (entry.status) {
      case 'latest':
        return t('setting_other_source_update_latest', {
          name: entry.apiName ?? '',
          version: formatVersionName(entry.latestVersion),
        })
      case 'update':
        return t('setting_other_source_update_available', {
          name: entry.apiName ?? '',
          from: formatVersionName(entry.localVersion),
          to: formatVersionName(entry.latestVersion),
        })
      case 'no-target':
        return t('setting_other_source_update_no_target')
      default:
        return t('setting_other_source_update_item_error', { error: entry.error ?? '' })
    }
  }, [t])

  const enabledCount = subList.filter(item => item.enabled).length
  const pendingCount = (entries ?? []).filter(item => item.status === 'update').length

  return (
    <SubTitle title={t('setting_other_source_update')}>
      <CheckBoxItem check={autoUpdate} onChange={handleAutoUpdateChange} marginBottom={8}>
        <Text>{t('setting_other_source_update_auto')}</Text>
      </CheckBoxItem>
      <Text style={styles.desc} size={12} color={theme['c-500']}>{t('setting_other_source_update_auto_tip')}</Text>

      <View style={styles.sectionHead}>
        <Text style={styles.sectionTitle} size={13}>{t('setting_other_source_update_sub_list')}</Text>
        <Text style={styles.sectionSummary} size={12} color={theme['c-500']}>
          {t('setting_other_source_update_sub_summary', { total: subList.length, enabled: enabledCount })}
        </Text>
      </View>

      <View style={styles.btnRow}>
        <Button disabled={isBusy} onPress={() => { void handleCheck() }}>
          {isBusy ? t('setting_other_source_update_checking') : t('setting_other_source_update_check')}
        </Button>
        {pendingCount > 1 ? (
          <Button disabled={isBusy} onPress={() => { void handleApplyAll() }}>
            {t('setting_other_source_update_apply_all')}
          </Button>
        ) : null}
        <Button onPress={() => { setShowManage(!showManage) }}>
          {showManage ? t('setting_other_source_update_sub_manage_close') : t('setting_other_source_update_sub_manage')}
        </Button>
      </View>

      {
        entries && entries.length
          ? (
              <View style={styles.list}>
                {
                  entries.map(entry => (
                    <View key={entry.subId} style={styles.item}>
                      <View style={styles.itemInfo}>
                        <Text size={13} numberOfLines={1}>{entry.subName}</Text>
                        <Text style={styles.itemDesc} size={11} color={theme['c-500']} numberOfLines={2}>{entryText(entry)}</Text>
                        {entry.notes ? <Text style={styles.itemDesc} size={11} color={theme['c-500']} numberOfLines={2}>{entry.notes}</Text> : null}
                      </View>
                      <View style={styles.itemActions}>
                        {entry.status === 'update'
                          ? <Button disabled={isBusy} onPress={() => { void handleApply(entry) }}>{t('setting_other_source_update_item_update')}</Button>
                          : null}
                        {entry.status === 'no-target'
                          ? <Button disabled={isBusy} onPress={() => { void handleImport(entry) }}>{t('setting_other_source_update_item_import')}</Button>
                          : null}
                      </View>
                    </View>
                  ))
                }
              </View>
            )
          : null
      }

      {
        showManage
          ? (
              <View style={styles.manage}>
                <Text style={styles.sectionTitle} size={13}>{t('setting_other_source_update_sub_manage')}</Text>
                {
                  subList.length
                    ? subList.map(sub => (
                        <View key={sub.id} style={styles.item}>
                          <View style={styles.itemInfo}>
                            <Text size={13} numberOfLines={1}>{sub.name || sub.url}</Text>
                            <Text style={styles.itemDesc} size={11} color={theme['c-500']} numberOfLines={1}>{sub.url}</Text>
                          </View>
                          <View style={styles.itemActions}>
                            <Button onPress={() => { handleToggleSub(sub.id, !sub.enabled) }}>
                              {sub.enabled ? t('setting_other_source_update_sub_disable') : t('setting_other_source_update_sub_enable')}
                            </Button>
                            {sub.builtin ? null : <Button onPress={() => { handleRemoveSub(sub.id) }}>{t('setting_other_source_update_sub_delete')}</Button>}
                          </View>
                        </View>
                      ))
                    : <Text style={styles.desc} size={12} color={theme['c-500']}>{t('setting_other_source_update_sub_empty')}</Text>
                }
                <Input
                  value={newName}
                  onChangeText={setNewName}
                  placeholder={t('setting_other_source_update_sub_name_placeholder')}
                  style={{ ...styles.input, backgroundColor: theme['c-primary-input-background'] }}
                />
                <Input
                  value={newUrl}
                  onChangeText={setNewUrl}
                  placeholder={t('setting_other_source_update_sub_url_placeholder')}
                  style={{ ...styles.input, backgroundColor: theme['c-primary-input-background'] }}
                  onSubmitEditing={handleAddSub}
                />
                <View style={styles.btnRow}>
                  <Button onPress={handleAddSub}>{t('setting_other_source_update_sub_add')}</Button>
                  <Button onPress={handleRestoreSubs}>{t('setting_other_source_update_sub_restore')}</Button>
                </View>
              </View>
            )
          : null
      }
    </SubTitle>
  )
})

const styles = createStyle({
  desc: {
    marginTop: 2,
    marginBottom: 12,
  },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    marginTop: 6,
    marginBottom: 6,
  },
  sectionTitle: {
    marginRight: 8,
  },
  sectionSummary: {
    flexShrink: 1,
  },
  btnRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginBottom: 12,
  },
  list: {
    marginBottom: 12,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    marginBottom: 10,
  },
  itemInfo: {
    flexGrow: 1,
    flexShrink: 1,
    minWidth: 200,
    marginRight: 8,
  },
  itemDesc: {
    marginTop: 2,
  },
  itemActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  manage: {
    marginBottom: 12,
  },
  input: {
    flexGrow: 1,
    flexShrink: 1,
    borderRadius: 4,
    maxWidth: 420,
    marginBottom: 10,
  },
})