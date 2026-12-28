import AsyncStorage from '@react-native-async-storage/async-storage'

import { checkUpdate } from '@/utils/update'
import { showUpdateModal } from '@/navigation'
import { toast } from '@/utils/tools'
import { createI18n } from '@/lang'
import settingState from '@/store/setting/state'
import { getPendingUpdate, startBackgroundUpdateDownload } from '@/core/appUpdate'

let isUpdateChecked = false

// 记录上次成功检查日期的持久化键，实现"每天最多检查一次"
const LAST_CHECK_DATE_KEY = 'update:lastCheckDate'

const getToday = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// 启动后延迟检查更新，避免影响首屏渲染：
// ① 优先处理上次已后台下载完成的更新包，弹出安装提示（本次不再联网检查）；
// ② 没有待安装包时按"每天最多一次"检查 GitHub 新版本：
//    - 开启自动下载（默认）：静默后台下载，本次不弹窗打扰，下次启动再提示安装；
//    - 关闭自动下载：沿用旧的弹窗 + 手动下载流程。
// 失败不记录日期，下次启动仍会重试。
export const initUpdateCheck = () => {
  if (isUpdateChecked) return
  isUpdateChecked = true
  setTimeout(async() => {
    try {
      const pending = await getPendingUpdate()
      if (pending) {
        console.log('[update] pending install found', pending.version)
        showUpdateModal({
          version: pending.version,
          build: pending.build,
          name: pending.name,
          notes: pending.notes,
          publishedAt: pending.publishedAt,
          downloadUrl: '',
          assetName: pending.assetName,
          assetSize: pending.assetSize,
        }, pending.filePath)
        return
      }

      const today = getToday()
      if ((await AsyncStorage.getItem(LAST_CHECK_DATE_KEY)) === today) {
        console.log('[update] already checked today, skip')
        return
      }
      const info = await checkUpdate()
      await AsyncStorage.setItem(LAST_CHECK_DATE_KEY, today)
      if (!info) {
        console.log('[update] no new version')
        return
      }
      if (settingState.setting['update.autoDownload']) {
        // 内置后台更新：本次不弹窗，下载完成后下次启动再提示安装
        console.log('[update] new version found, downloading in background', info.version)
        void startBackgroundUpdateDownload(info)
      } else {
        showUpdateModal(info)
      }
    } catch (error) {
      console.error('检查更新失败', error)
      toast(createI18n().t('update_check_failed'))
    }
  }, 2000)
}
