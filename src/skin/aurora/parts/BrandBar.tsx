import { memo, useMemo } from 'react'
import { ScrollView, TouchableOpacity, View } from 'react-native'
import Text from '@/components/common/Text'
import { Icon } from '@/components/common/Icon'
import { createStyle } from '@/utils/tools'
import { scaleSizeH, scaleSizeW, setSpText } from '@/utils/pixelRatio'
import { getNavTabMetrics, getNavTabWidth, getNavTabsContentWidth } from '@/skin/common/navTabs'
import type { NAV_ID_Type } from '@/config/constant'
import { useAuroraTheme } from '../theme'
import type { AuroraOnColor, AuroraPalette } from '../palette'

export type AuroraNavId = NAV_ID_Type

interface TabItem {
  id: AuroraNavId
  label: string
}

/** 极光顶部导航：发�?/ 排行 / 收藏 / 本地 */
export const AURORA_TABS: TabItem[] = [
  { id: 'nav_songlist', label: '发现' },
  { id: 'nav_top', label: '排行' },
  { id: 'nav_love', label: '收藏' },
  { id: 'nav_local', label: '本地' },
]

interface BrandBarProps {
  activeId: AuroraNavId
  /** 竖屏使用更大的品牌字号与更大的点击热�?*/
  compact?: boolean
  onOpen: (id: AuroraNavId) => void
}

/**
 * 极光音乐品牌�?+ 分类 tab
 *
 * 版式对齐 极光 车机版：左侧红色品牌标题 + 次级蓝标记，中部胶囊 tab，右侧搜索与设置入口�?
 */
export default memo(({ activeId, compact = false, onOpen }: BrandBarProps) => {
  const { palette: skinPalette, on: skinOn } = useAuroraTheme()
  const styles = useMemo(() => createStyles(skinPalette, skinOn, compact), [skinPalette, skinOn, compact])
  // 导航项按「文字长�?+ 实际渲染字号」显式算出固定宽度（含最小宽度兜底），并整条横向可滚�?
  // 窄横屏下任何一项都不会被压缩或裁切，也保证 ScrollView 有真实的横向滚动范围
  const navTabs = useMemo(() => getNavTabMetrics({
    padH: scaleSizeW(compact ? 15 : 12),
    gap: scaleSizeW(8),
    font: compact ? 14 : 13,
  }), [compact])
  const tabLayout = useMemo(() => {
    const renderedFontSize = setSpText(navTabs.fontSize)
    const tabWidths = AURORA_TABS.map(item => getNavTabWidth(item.label, renderedFontSize, navTabs.padH))
    return { tabWidths, contentWidth: getNavTabsContentWidth(tabWidths, navTabs.gap) }
  }, [navTabs])

  return (
    <View style={styles.container}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={[styles.tabList, { width: tabLayout.contentWidth }]}
        style={styles.tabScroll}
      >
        {AURORA_TABS.map((item, index) => {
          const isActive = activeId === item.id
          return (
            <TouchableOpacity
              key={item.id}
              activeOpacity={0.75}
              onPress={() => { onOpen(item.id) }}
              style={{
                ...styles.tabItem,
                ...(isActive ? styles.tabItemActive : null),
                width: tabLayout.tabWidths[index],
                marginRight: navTabs.gap,
              }}
            >
              <Text
                numberOfLines={1}
                size={navTabs.fontSize}
                color={isActive ? '#FFFFFF' : skinPalette.textSecondary}
                style={isActive ? styles.tabTextActive : styles.tabText}
              >
                {item.label}
              </Text>
            </TouchableOpacity>
          )
        })}
      </ScrollView>
      <TouchableOpacity activeOpacity={0.7} onPress={() => { onOpen('nav_search') }} style={styles.searchBtn}>
        <Icon name="search-2" size={compact ? 18 : 16} color={skinPalette.textPrimary} />
      </TouchableOpacity>
      <TouchableOpacity activeOpacity={0.7} onPress={() => { onOpen('nav_setting') }} style={styles.settingBtn}>
        <Icon name="setting" size={compact ? 18 : 16} color={skinPalette.textPrimary} />
      </TouchableOpacity>
    </View>
  )
})

const createStyles = (skinPalette: AuroraPalette, skinOn: AuroraOnColor, compact: boolean) => createStyle({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: scaleSizeW(compact ? 16 : 14),
    height: scaleSizeH(compact ? 52 : 46),
  },  // 导航条容器：占满左侧与右侧按钮之间的剩余宽度，内容超出即可横向滚�?
  // 不固定高度（按内容自适应），避免极端缩放下导航项在垂直方向被�?
  tabScroll: {
    flex: 1,
  },
  // 内容容器：显式横向排�?+ 固定总宽（由 tabLayout 注入），保证内容宽于视口时可横向滚动
  tabList: {
    flexDirection: 'row',
    alignItems: 'center',
    flexGrow: 0,
    flexShrink: 0,
    paddingRight: scaleSizeW(8),
  },
  tabItem: {
    // 关键：宽度由「文字宽�?+ 内边距」显式算出（�?tabLayout），不参与任何压�?分配
    flexGrow: 0,
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 0,
    paddingVertical: scaleSizeH(compact ? 7 : 6),
    borderRadius: scaleSizeW(18),
    marginRight: scaleSizeW(8),
    backgroundColor: 'transparent',
  },
  tabItemActive: {
    backgroundColor: skinPalette.brand,
  },
  tabText: {
    fontWeight: '500',
  },
  tabTextActive: {
    fontWeight: '700',
  },
  searchBtn: {
    width: scaleSizeW(compact ? 34 : 30),
    height: scaleSizeW(compact ? 34 : 30),
    borderRadius: scaleSizeW(17),
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: skinPalette.card,
  },
  settingBtn: {
    width: scaleSizeW(compact ? 34 : 30),
    height: scaleSizeW(compact ? 34 : 30),
    borderRadius: scaleSizeW(17),
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: skinPalette.brand,
    marginLeft: scaleSizeW(8),
  },
})
