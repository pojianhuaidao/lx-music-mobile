import { useCallback, useEffect } from 'react'
// import { View, StyleSheet } from 'react-native'
import { StyleSheet, TouchableOpacity } from 'react-native'
import Text from '@/components/common/Text'
import { pushImmersiveLyricScreen } from '@/navigation/navigation'
import { useWindowSize } from '@/utils/hooks'
import { useStatusbarHeight } from '@/store/common/hook'
import { getPlayDetailLayout } from '@/utils/windowBreakpoints'

import Vertical from './Vertical'
import Horizontal from './Horizontal'
import PageContent from '@/components/PageContent'
import StatusBar from '@/components/common/StatusBar'
import { setComponentId } from '@/core/common'
import { COMPONENT_IDS } from '@/config/constant'

export default ({ componentId }: { componentId: string }) => {
  const winSize = useWindowSize()
  const statusBarHeight = useStatusbarHeight()

  // 车机小窗态宽度约 726dp、双小窗并存时更窄，左右分栏会把歌词区压到不可读，
  // 因此宽度不足时回退为上下布局（竖屏播放页）。
  // 2400x896 / 2270x896 / 2224x856 / 1475x856 / 726x856 这几种已适配分辨率
  // 由 windowBreakpoints 的分辨率画像直接给出布局，避免宽高比推断在边界值上漂移。
  const useHorizontalLayout = getPlayDetailLayout(winSize.width, winSize.height) === 'horizontal'

  useEffect(() => {
    setComponentId(COMPONENT_IDS.playDetail, componentId)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const handleOpenImmersive = useCallback(() => {
    pushImmersiveLyricScreen(componentId)
  }, [componentId])

  return (
    <PageContent>
      <StatusBar />
      {
        useHorizontalLayout
          ? <Horizontal componentId={componentId} />
          : <Vertical componentId={componentId} />
      }
      <TouchableOpacity
        style={[styles.immersiveBtn, { top: statusBarHeight + 102 }]}
        onPress={handleOpenImmersive}
        activeOpacity={0.7}
      >
        <Text size={12} color="#FFFFFF">沉浸</Text>
      </TouchableOpacity>
    </PageContent>
  )
}

const styles = StyleSheet.create({
  immersiveBtn: {
    position: 'absolute',
    right: 12,
    zIndex: 30,
    // 高度不再写死：车机字号倍率会把「沉浸」两字的行高撑过 26dp，固定 height 会截掉下半截。
    // 改用 minHeight 兜底 + 上下对称内衬，字号倍率为 1 时仍然是 26dp 的胶囊，
    // 字号放大时按钮自己长高，文字始终完整。
    minHeight: 26,
    paddingVertical: 4,
    paddingHorizontal: 10,
    // 999 在 26dp 高度下等价于原来的 13（= 高度一半），长高后仍保持胶囊形
    borderRadius: 999,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.30)',
  },
})
