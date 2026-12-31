import { memo, useCallback, useEffect, useState } from 'react'
import { Modal, View, Text, TouchableOpacity, StyleSheet } from 'react-native'

import settingState from '@/store/setting/state'
import Slideshow from '@/components/common/Slideshow'

/**
 * 启动轮播覆盖层。
 *
 * 对应魔改包的启动/首页轮播能力（APK 内为 assets/slideshow/index.html.lxenc + 8 张素材，
 * 由 WebView 渲染）；这里用 RN 原生视图实现同样效果，不引入 WebView 与 RN Skia。
 *
 * 默认关闭，可在「设置 → 其他 → 启动轮播」开启。仅在冷启动推送主页后覆盖展示一次，
 * 不进入导航栈，不修改四套皮肤与车机布局。
 */

const SLIDESHOW_IMAGES = [
  require('@/resources/images/slideshow/033F7996B538AE57CB08A30818E1EA83.jpg'),
  require('@/resources/images/slideshow/3272673D6E1636DBDEFE79ABF996465D.jpg'),
  require('@/resources/images/slideshow/8DB2F673A49C9EF4909F6DD63BDF382E.jpg'),
  require('@/resources/images/slideshow/953EF43FDD636F6CB5F9FCD95C0F64A3.jpg'),
  require('@/resources/images/slideshow/96E608432C65E95CA7495E7F73DC7221.jpg'),
  require('@/resources/images/slideshow/D8EEC17A7C89E56DEF062D5AD9213EBC.jpg'),
  require('@/resources/images/slideshow/11FE9EA12DB567F8F548270E8B596B71.jpg'),
  require('@/resources/images/slideshow/F56FB27A19271D118CA27C5FC19656B3.jpg'),
]

const AUTO_CLOSE_DELAY = 6000
const MOUNT_RETRY_COUNT = 12

const controller: { setVisible: ((visible: boolean) => void) | null } = { setVisible: null }

/**
 * 请求展示启动轮播。设置未开启、或组件尚未挂载时静默跳过，不阻塞启动流程。
 */
export const showStartupSlideshow = () => {
  if (process.env.NODE_ENV === 'test') return
  if (!settingState.setting['common.startupSlideshow']) return
  let retry = MOUNT_RETRY_COUNT
  const tryShow = () => {
    if (controller.setVisible) {
      controller.setVisible(true)
      return
    }
    if (--retry > 0) setTimeout(tryShow, 300)
  }
  tryShow()
}

export default memo(() => {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    controller.setVisible = setVisible
    return () => {
      controller.setVisible = null
    }
  }, [])

  const handleClose = useCallback(() => {
    setVisible(false)
  }, [])

  useEffect(() => {
    if (!visible) return
    const timer = setTimeout(handleClose, AUTO_CLOSE_DELAY)
    return () => {
      clearTimeout(timer)
    }
  }, [visible, handleClose])

  if (!visible) return null

  return (
    <Modal visible={visible} transparent={false} animationType="fade" onRequestClose={handleClose}>
      <View style={styles.container}>
        <Slideshow images={SLIDESHOW_IMAGES} interval={1800} />
        <TouchableOpacity style={styles.skip} onPress={handleClose} activeOpacity={0.7}>
          <Text style={styles.skipText}>跳过</Text>
        </TouchableOpacity>
      </View>
    </Modal>
  )
})

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
  },
  skip: {
    position: 'absolute',
    right: 20,
    top: 20,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 14,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  skipText: {
    color: '#fff',
    fontSize: 13,
  },
})
