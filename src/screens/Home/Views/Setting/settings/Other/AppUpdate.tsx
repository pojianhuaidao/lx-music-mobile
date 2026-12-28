import { memo, useCallback, useEffect, useState } from 'react'
import { TouchableOpacity, View } from 'react-native'

import SubTitle from '../../components/SubTitle'
import Button from '../../components/Button'
import CheckBoxItem from '../../components/CheckBoxItem'
import Text from '@/components/common/Text'
import Input from '@/components/common/Input'
import { Icon } from '@/components/common/Icon'
import { useTheme } from '@/store/theme/hook'
import { useSettingValue } from '@/store/setting/hook'
import { updateSetting } from '@/core/common'
import { useI18n } from '@/lang'
import { createStyle, toast } from '@/utils/tools'
import { sizeFormate } from '@/utils'
import { DEFAULT_UPDATE_MIRRORS } from '@/config/updateMirrors'
import { getLatestReleaseAssetUrl, getUpdateMirrorName, normalizeUpdateMirror, rankUpdateMirrors } from '@/utils/update'
import { clearPendingUpdate, getPendingUpdate, installPendingUpdate, type PendingUpdate } from '@/core/appUpdate'

const formatSpeed = (speed: number) => {
  if (speed <= 0) return ''
  if (speed >= 1024 * 1024) return `${(speed / 1024 / 1024).toFixed(1)} MB/s`
  return `${(speed / 1024).toFixed(1)} KB/s`
}

// 应用更新设置：自动后台下载开关、待安装包管理、下载镜像列表（可增删、恢复默认、手动测速排序）
export default memo(() => {
  const t = useI18n()
  const theme = useTheme()
  const autoDownload = useSettingValue('update.autoDownload')
  const mirrors = useSettingValue('update.mirrors')
  const [inputValue, setInputValue] = useState('')
  const [pending, setPending] = useState<PendingUpdate | null>(null)
  const [speeds, setSpeeds] = useState<Record<string, number>>({})
  const [isTesting, setIsTesting] = useState(false)

  const refreshPending = useCallback(async() => {
    setPending(await getPendingUpdate())
  }, [])

  useEffect(() => {
    void refreshPending()
  }, [refreshPending])

  const saveMirrors = useCallback((list: string[]) => {
    updateSetting({ 'update.mirrors': list })
  }, [])

  const handleAutoDownloadChange = useCallback((value: boolean) => {
    updateSetting({ 'update.autoDownload': value })
  }, [])

  const handleAddMirror = useCallback(() => {
    const text = inputValue.trim()
    if (!text) {
      toast(t('setting_other_update_mirror_invalid'))
      return
    }
    if (!/^https?:\/\/[^\s/?]+\.[^\s/?]+/i.test(/^https?:\/\//i.test(text) ? text : `https://${text}`)) {
      toast(t('setting_other_update_mirror_invalid'))
      return
    }
    const prefix = normalizeUpdateMirror(text)
    if ((mirrors ?? []).some(item => normalizeUpdateMirror(item) === prefix)) {
      toast(t('setting_other_update_mirror_exists'))
      return
    }
    saveMirrors([...(mirrors ?? []), prefix])
    setInputValue('')
  }, [inputValue, mirrors, saveMirrors, t])

  const handleRemoveMirror = useCallback((index: number) => {
    const list = [...(mirrors ?? [])]
    list.splice(index, 1)
    saveMirrors(list)
  }, [mirrors, saveMirrors])

  const handleRestoreDefault = useCallback(() => {
    saveMirrors([...DEFAULT_UPDATE_MIRRORS])
    setSpeeds({})
  }, [saveMirrors])

  const handleTestSpeed = useCallback(async() => {
    if (isTesting) return
    setIsTesting(true)
    try {
      const url = await getLatestReleaseAssetUrl()
      if (!url) {
        toast(t('setting_other_update_mirror_test_failed'))
        return
      }
      const ranked = await rankUpdateMirrors(url, mirrors)
      const nextSpeeds: Record<string, number> = {}
      ranked.forEach(item => { nextSpeeds[item.prefix] = item.speed })
      setSpeeds(nextSpeeds)
      // 测速结果顺带落成新的优先级顺序：可用镜像按速度降序，不可用的排到末尾继续兜底重试
      saveMirrors(ranked.map(item => item.prefix))
      toast(t('setting_other_update_mirror_test_done'))
    } catch (error) {
      console.error('update mirror probe failed', error)
      toast(t('setting_other_update_mirror_test_failed'))
    } finally {
      setIsTesting(false)
    }
  }, [isTesting, mirrors, saveMirrors, t])

  const handleInstall = useCallback(async() => {
    if (!pending) return
    try {
      await installPendingUpdate(pending)
    } catch (error) {
      console.error('install pending update failed', error)
      toast(t('update_modal_install_failed'))
    }
  }, [pending, t])

  const handleDiscard = useCallback(async() => {
    await clearPendingUpdate()
    await refreshPending()
    toast(t('setting_other_update_discard_done'))
  }, [refreshPending, t])

  const mirrorList = mirrors ?? []

  return (
    <SubTitle title={t('setting_other_app_update')}>
      <CheckBoxItem check={autoDownload} onChange={handleAutoDownloadChange} marginBottom={8}>
        <Text>{t('setting_other_update_auto_download')}</Text>
      </CheckBoxItem>
      <Text style={styles.desc} size={12} color={theme['c-500']}>{t('setting_other_update_auto_download_tip')}</Text>

      <View style={styles.pendingRow}>
        <Text style={styles.pendingText} size={13} color={theme['c-500']}>
          {pending ? `${t('setting_other_update_pending', { version: pending.version })} · ${sizeFormate(pending.assetSize)}` : t('setting_other_update_pending_none')}
        </Text>
      </View>
      {
        pending
          ? (
              <View style={styles.btnRow}>
                <Button onPress={() => { void handleInstall() }}>{t('setting_other_update_install_now')}</Button>
                <Button onPress={() => { void handleDiscard() }}>{t('setting_other_update_discard')}</Button>
              </View>
            )
          : null
      }

      <Text style={styles.sectionTitle}>{t('setting_other_update_mirrors')}</Text>
      <Text style={styles.desc} size={12} color={theme['c-500']}>{t('setting_other_update_mirrors_desc')}</Text>
      <View style={styles.mirrorList}>
        {
          mirrorList.map((item, index) => {
            const prefix = normalizeUpdateMirror(item)
            const speed: number | undefined = speeds[prefix]
            return (
              <View key={`${prefix}-${index}`} style={styles.mirrorItem}>
                <Text style={styles.mirrorName} size={13} color={theme['c-font']}>
                  {prefix ? getUpdateMirrorName(prefix) : t('setting_other_update_mirror_direct')}
                </Text>
                {
                  speed != null
                    ? (
                        <Text style={styles.mirrorSpeed} size={12} color={theme['c-500']}>
                          {speed > 0 ? formatSpeed(speed) : t('setting_other_update_mirror_failed')}
                        </Text>
                      )
                    : null
                }
                <TouchableOpacity style={styles.removeBtn} onPress={() => { handleRemoveMirror(index) }}>
                  <Icon name="remove" size={14} color={theme['c-500']} />
                </TouchableOpacity>
              </View>
            )
          })
        }
      </View>

      <View style={styles.inputRow}>
        <Input
          value={inputValue}
          onChangeText={setInputValue}
          placeholder={t('setting_other_update_mirror_placeholder')}
          style={{ ...styles.input, backgroundColor: theme['c-primary-input-background'] }}
          onSubmitEditing={handleAddMirror}
        />
      </View>
      <View style={styles.btnRow}>
        <Button onPress={handleAddMirror}>{t('setting_other_update_mirror_add')}</Button>
        <Button disabled={isTesting} onPress={() => { void handleTestSpeed() }}>
          {isTesting ? t('setting_other_update_mirror_testing') : t('setting_other_update_mirror_test')}
        </Button>
        <Button onPress={handleRestoreDefault}>{t('setting_other_update_mirror_restore')}</Button>
      </View>
    </SubTitle>
  )
})

const styles = createStyle({
  desc: {
    marginTop: 2,
    marginBottom: 12,
  },
  sectionTitle: {
    marginTop: 6,
    marginBottom: 4,
  },
  pendingRow: {
    marginBottom: 8,
  },
  pendingText: {
    flexShrink: 1,
  },
  btnRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginBottom: 12,
  },
  mirrorList: {
    marginBottom: 8,
  },
  mirrorItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 3,
    paddingBottom: 3,
  },
  mirrorName: {
    flexShrink: 1,
  },
  mirrorSpeed: {
    marginLeft: 8,
  },
  removeBtn: {
    paddingLeft: 8,
    paddingRight: 4,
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
    maxWidth: 320,
  },
})
