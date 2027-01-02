import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useState } from 'react'
import { Modal, Pressable, ScrollView, View } from 'react-native'

import Text from '@/components/common/Text'
import Input from '@/components/common/Input'
import Button from '../../components/Button'
import { useTheme } from '@/store/theme/hook'
import { useI18n } from '@/lang'
import { createStyle, toast } from '@/utils/tools'
import { cloneDefaultSubscriptions, createSubscriptionId, type SourceSubscription } from '@/config/sourceUpdate'
import {
  applySourceUpdate,
  checkAllSubscriptions,
  checkSubscriptionSource,
  importSourceFromSubscriptionFor,
  type SourceUpdateEntry,
} from '@/core/sourceUpdate'

const formatVersionName = (version?: string) => {
  if (!version) return ''
  return /^\d/.test(version) ? `v${version}` : version
}

const isHttpUrl = (url: string) => /^https?:\/\//i.test(url)

export interface SourceSubscriptionManagerProps {
  subList: SourceSubscription[]
  saveSubscriptions: (list: SourceSubscription[]) => void
}

export interface SourceSubscriptionManagerType {
  setVisible: (visible: boolean) => void
}

/**
 * 订阅源管理窗口。
 *
 * 每条订阅源都是独立卡片，各自带「检查 / 更新（或导入）/ 启停 / 删除」控件，
 * 音源脚本由软件按订阅清单自行下载替换，用户不需要手动粘贴脚本或替换地址。
 * 清单地址输入框只在「添加订阅源」时出现，不作为日常入口。
 */
export default forwardRef<SourceSubscriptionManagerType, SourceSubscriptionManagerProps>(({
  subList,
  saveSubscriptions,
}, ref) => {
  const t = useI18n()
  const theme = useTheme()
  const [visible, setVisible] = useState(false)
  const [entries, setEntries] = useState<Record<string, SourceUpdateEntry>>({})
  const [busyId, setBusyId] = useState('')
  const [checkingAll, setCheckingAll] = useState(false)
  const [showAdd, setShowAdd] = useState(false)
  const [newName, setNewName] = useState('')
  const [newUrl, setNewUrl] = useState('')

  const close = useCallback(() => {
    setVisible(false)
    setShowAdd(false)
  }, [])

  useImperativeHandle(ref, () => ({
    setVisible(_visible: boolean) {
      setVisible(_visible)
      if (!_visible) setShowAdd(false)
    },
  }), [])

  // 订阅源被删除或更换后，旧的检查结果不再有效
  useEffect(() => {
    setEntries(prev => {
      const ids = new Set(subList.map(item => item.id))
      const next: Record<string, SourceUpdateEntry> = {}
      let changed = false
      for (const key of Object.keys(prev)) {
        if (ids.has(key)) next[key] = prev[key]
        else changed = true
      }
      return changed ? next : prev
    })
  }, [subList])

  const setEntry = useCallback((entry: SourceUpdateEntry) => {
    setEntries(prev => ({ ...prev, [entry.subId]: entry }))
  }, [])

  const handleToggle = useCallback((sub: SourceSubscription) => {
    saveSubscriptions(subList.map(item => item.id === sub.id ? { ...item, enabled: !item.enabled } : item))
  }, [subList, saveSubscriptions])

  const handleRemove = useCallback((sub: SourceSubscription) => {
    saveSubscriptions(subList.filter(item => item.id !== sub.id))
    toast(t('setting_other_source_update_sub_removed'))
  }, [subList, saveSubscriptions, t])

  const handleRestore = useCallback(() => {
    saveSubscriptions(cloneDefaultSubscriptions())
    toast(t('setting_other_source_update_sub_restored'))
  }, [saveSubscriptions, t])

  const handleAdd = useCallback(() => {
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
    setShowAdd(false)
    toast(t('setting_other_source_update_sub_added'))
  }, [newName, newUrl, subList, saveSubscriptions, t])

  const handleCheckOne = useCallback(async(sub: SourceSubscription) => {
    if (busyId) return
    setBusyId(sub.id)
    try {
      setEntry(await checkSubscriptionSource(sub))
    } catch (error) {
      console.error('check subscription failed', error)
      toast(t('setting_other_source_update_failed'))
    } finally {
      setBusyId('')
    }
  }, [busyId, setEntry, t])

  const handleApplyOne = useCallback(async(sub: SourceSubscription) => {
    if (busyId) return
    setBusyId(sub.id)
    try {
      let entry = entries[sub.id]
      if (!entry) {
        entry = await checkSubscriptionSource(sub)
        setEntry(entry)
      }
      if (entry.status === 'update' && entry.manifest && entry.apiId) {
        const info = await applySourceUpdate(entry.manifest, entry.apiId)
        toast(t('setting_other_source_update_done', {
          name: info.name,
          version: formatVersionName(info.version),
        }))
      } else if (entry.status === 'no-target') {
        const { apiInfo } = await importSourceFromSubscriptionFor(sub)
        toast(t('setting_other_source_update_import_done', {
          name: apiInfo?.name ?? '',
          version: formatVersionName(apiInfo?.version),
        }))
      } else {
        return
      }
      setEntry(await checkSubscriptionSource(sub))
    } catch (error) {
      console.error('apply subscription source failed', error)
      toast(t('setting_other_source_update_apply_failed'))
    } finally {
      setBusyId('')
    }
  }, [busyId, entries, setEntry, t])

  const handleCheckAll = useCallback(async() => {
    if (checkingAll || busyId) return
    setCheckingAll(true)
    try {
      const list = await checkAllSubscriptions()
      const next: Record<string, SourceUpdateEntry> = {}
      for (const entry of list) next[entry.subId] = entry
      setEntries(next)
      if (!list.length) toast(t('setting_other_source_update_none_enabled'))
      else if (list.every(item => item.status === 'error')) toast(t('setting_other_source_update_failed'))
      else if (list.every(item => item.status === 'latest')) toast(t('setting_other_source_update_all_latest'))
    } catch (error) {
      console.error('check all subscriptions failed', error)
      toast(t('setting_other_source_update_failed'))
    } finally {
      setCheckingAll(false)
    }
  }, [busyId, checkingAll, t])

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

  const enabledCount = useMemo(() => subList.filter(item => item.enabled).length, [subList])

  const cardList = subList.map(sub => {
    const entry = entries[sub.id]
    const busy = busyId === sub.id
    const canApply = !!entry && (entry.status === 'update' || entry.status === 'no-target')
    return (
      <View key={sub.id} style={{ ...styles.card, backgroundColor: theme['c-primary-input-background'] }}>
        <View style={styles.cardHead}>
          <Text style={styles.cardName} size={14} numberOfLines={1}>{sub.name || sub.url}</Text>
          <Text
            style={styles.cardBadge}
            size={10}
            color={sub.enabled ? theme['c-primary-font'] : theme['c-500']}
          >{sub.enabled ? t('setting_other_source_update_sub_status_on') : t('setting_other_source_update_sub_status_off')}</Text>
          {sub.builtin ? <Text style={styles.cardBadge} size={10} color={theme['c-500']}>{t('setting_other_source_update_sub_builtin')}</Text> : null}
        </View>
        <Text style={styles.cardUrl} size={10} color={theme['c-500']} numberOfLines={1}>{sub.url}</Text>
        {
          entry
            ? <Text
                style={styles.cardResult}
                size={11}
                color={entry.status === 'error' ? theme['c-600'] : theme['c-500']}
                numberOfLines={2}
              >{entryText(entry)}</Text>
            : null
        }
        <View style={styles.cardActions}>
          <Button disabled={busy || checkingAll} onPress={() => { void handleCheckOne(sub) }}>
            {busy ? t('setting_other_source_update_checking') : t('setting_other_source_update_sub_check_one')}
          </Button>
          {
            canApply
              ? <Button disabled={busy} onPress={() => { void handleApplyOne(sub) }}>
                  {entry.status === 'update'
                    ? t('setting_other_source_update_item_update')
                    : t('setting_other_source_update_item_import')}
                </Button>
              : null
          }
          <Button onPress={() => { handleToggle(sub) }}>
            {sub.enabled ? t('setting_other_source_update_sub_disable') : t('setting_other_source_update_sub_enable')}
          </Button>
          {sub.builtin ? null : <Button onPress={() => { handleRemove(sub) }}>{t('setting_other_source_update_sub_delete')}</Button>}
        </View>
      </View>
    )
  })

  return (
    <Modal
      animationType="fade"
      transparent
      hardwareAccelerated
      statusBarTranslucent
      visible={visible}
      onRequestClose={close}
    >
      <View style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={close} />
        <View style={{ ...styles.box, backgroundColor: theme['c-content-background'] }}>
          <View style={{ ...styles.header, backgroundColor: theme['c-primary-light-100-alpha-100'] }}>
            <Text style={styles.headerTitle} size={13} color={theme['c-primary-light-1000']} numberOfLines={1}>
              {t('setting_other_source_update_manager_title')}
            </Text>
            <Pressable style={styles.closeBtn} onPress={close}>
              <Text size={16} color={theme['c-primary-light-1000']}>×</Text>
            </Pressable>
          </View>
          <View style={styles.body}>
        <View style={styles.toolbar}>
          <Text style={styles.toolbarText} size={12} color={theme['c-500']} numberOfLines={1}>
            {t('setting_other_source_update_sub_summary', { total: subList.length, enabled: enabledCount })}
          </Text>
          <Button disabled={checkingAll || !!busyId} onPress={() => { void handleCheckAll() }}>
            {checkingAll ? t('setting_other_source_update_checking') : t('setting_other_source_update_manager_check_all')}
          </Button>
          <Button onPress={() => { setShowAdd(!showAdd) }}>
            {showAdd ? t('setting_other_source_update_sub_add_cancel') : t('setting_other_source_update_sub_add')}
          </Button>
        </View>
        {
          showAdd
            ? (
                <View style={styles.addPanel}>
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
                    onSubmitEditing={handleAdd}
                  />
                  <View style={styles.cardActions}>
                    <Button onPress={handleAdd}>{t('setting_other_source_update_sub_add')}</Button>
                    <Button onPress={handleRestore}>{t('setting_other_source_update_sub_restore')}</Button>
                  </View>
                </View>
              )
            : null
        }
        <ScrollView
          style={styles.list}
          contentContainerStyle={styles.listContent}
          keyboardShouldPersistTaps={'always'}
        >
          {cardList.length ? cardList : <Text size={12} color={theme['c-500']}>{t('setting_other_source_update_sub_empty')}</Text>}
        </ScrollView>
          </View>
        </View>
      </View>
    </Modal>
  )
})

const styles = createStyle({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(50,50,50,.3)',
  },
  box: {
    maxWidth: '90%',
    minWidth: '60%',
    height: '74%',
    borderRadius: 4,
    overflow: 'hidden',
  },
  header: {
    flexGrow: 0,
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    height: 26,
  },
  headerTitle: {
    flexGrow: 1,
    flexShrink: 1,
    paddingLeft: 8,
  },
  closeBtn: {
    flexGrow: 0,
    flexShrink: 0,
    width: 34,
    height: 26,
    justifyContent: 'center',
    alignItems: 'center',
  },
  body: {
    flexGrow: 1,
    flexShrink: 1,
    flexDirection: 'column',
    paddingLeft: 10,
    paddingRight: 10,
    paddingTop: 8,
  },
  toolbar: {
    flexGrow: 0,
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
  },
  toolbarText: {
    flexGrow: 1,
    flexShrink: 1,
    minWidth: 160,
    marginRight: 10,
  },
  addPanel: {
    flexGrow: 0,
    flexShrink: 0,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    marginTop: 8,
  },
  input: {
    flexGrow: 1,
    flexShrink: 1,
    borderRadius: 4,
    minWidth: 220,
    maxWidth: 460,
    marginRight: 10,
    marginBottom: 6,
  },
  list: {
    flexGrow: 1,
    flexShrink: 1,
    marginTop: 6,
  },
  listContent: {
    paddingBottom: 12,
  },
  card: {
    borderRadius: 4,
    paddingLeft: 10,
    paddingRight: 10,
    paddingTop: 8,
    paddingBottom: 8,
    marginBottom: 8,
  },
  cardHead: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
  },
  cardName: {
    flexShrink: 1,
    marginRight: 8,
  },
  cardBadge: {
    marginRight: 8,
  },
  cardUrl: {
    marginTop: 2,
  },
  cardResult: {
    marginTop: 4,
  },
  cardActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    marginTop: 8,
  },
})