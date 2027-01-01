import { memo, useMemo } from 'react'
import { ScrollView, TouchableOpacity, View } from 'react-native'
import Text from '@/components/common/Text'
import { Icon } from '@/components/common/Icon'
import { createStyle } from '@/utils/tools'
import { scaleSizeH, scaleSizeW, setSpText } from '@/utils/pixelRatio'
import { getNavTabMetrics, getNavTabWidth, getNavTabsContentWidth } from '@/skin/common/navTabs'
import type { NAV_ID_Type } from '@/config/constant'
import type { KitEnv } from './env'

export type KitNavId = NAV_ID_Type

interface NavItem {
  id: KitNavId
  label: string
  icon: string
}

interface NavHeaderProps {
  env: KitEnv
  /** 主题名，rail 形态左侧品牌块显示 */
  title: string
  activeId: KitNavId
  /** 竖屏使用更大字号与热区 */
  compact?: boolean
  onOpen: (id: KitNavId) => void
}

/**
 * 主题导航头
 *
 * 三种形态随主题切换，而不是只换颜色：
 * - capsule：胶囊高亮，选中项整块填充品牌色（轻快、通用）；
 * - underline：文字 + 底部短高亮条，无填充（克制、偏杂志感）；
 * - rail：左侧品牌色块 + 带图标的导航卡片，选中项左侧竖条强调（工业感）。
 * 三种形态都按「文字/图标实际宽度」显式算宽并整体横向可滚，窄横屏下不会压扁末项。
 */
export default memo(({ env, title, activeId, compact = false, onOpen }: NavHeaderProps) => {
  const { colors, layout } = env
  const variant = layout.nav
  const showIcon = variant === 'rail'
  const styles = useMemo(() => createStyles(env, compact, showIcon), [env, compact, showIcon])

  const navTabs = useMemo(() => getNavTabMetrics({
    padH: scaleSizeW(variant === 'underline' ? 10 : compact ? 15 : 12),
    gap: scaleSizeW(variant === 'rail' ? 10 : 8),
    font: compact ? 14 : 13,
  }), [compact, variant])

  const items = useMemo<NavItem[]>(() => ([
    { id: 'nav_songlist', label: '发现', icon: env.icons.navSonglist },
    { id: 'nav_top', label: '排行', icon: env.icons.navTop },
    { id: 'nav_love', label: '收藏', icon: env.icons.navLove },
    { id: 'nav_local', label: '本地', icon: env.icons.navLocal },
  ]), [env.icons])

  const iconSize = compact ? 18 : 16

  const tabLayout = useMemo(() => {
    const renderedFontSize = setSpText(navTabs.fontSize)
    const tabWidths = items.map(item => (
      getNavTabWidth(item.label, renderedFontSize, navTabs.padH) + (showIcon ? iconSize + scaleSizeW(14) : 0)
    ))
    return { tabWidths, contentWidth: getNavTabsContentWidth(tabWidths, navTabs.gap) }
  }, [items, navTabs, showIcon, iconSize])

  const brandBlock = variant === 'rail'
    ? (
      <View style={styles.brandBlock}>
        <Text size={compact ? 14 : 12} color="#FFFFFF" style={styles.brandBlockText}>{title.slice(0, 1)}</Text>
      </View>
      )
    : null

  return (
    <View style={styles.container}>
      {brandBlock}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={[styles.tabList, { width: tabLayout.contentWidth }]}
        style={styles.tabScroll}
      >
        {items.map((item, index) => {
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
              {showIcon
                ? (
                  <Icon
                    name={item.icon}
                    size={iconSize}
                    color={isActive ? colors.brand : colors.textSecondary}
                  />
                  )
                : null}
              <Text
                numberOfLines={1}
                size={navTabs.fontSize}
                color={isActive
                  ? (variant === 'capsule' ? '#FFFFFF' : colors.brand)
                  : colors.textSecondary}
                style={isActive ? styles.tabTextActive : styles.tabText}
              >
                {item.label}
              </Text>
              {variant === 'underline' && isActive
                ? <View style={styles.underline} />
                : null}
              {variant === 'rail' && isActive
                ? <View style={styles.railBar} />
                : null}
            </TouchableOpacity>
          )
        })}
      </ScrollView>
      <TouchableOpacity activeOpacity={0.7} onPress={() => { onOpen('nav_search') }} style={styles.searchBtn}>
        <Icon name={env.icons.search} size={compact ? 18 : 16} color={colors.textPrimary} />
      </TouchableOpacity>
      <TouchableOpacity activeOpacity={0.7} onPress={() => { onOpen('nav_setting') }} style={styles.settingBtn}>
        <Icon name={env.icons.setting} size={compact ? 18 : 15} color={variant === 'underline' ? colors.brand : '#FFFFFF'} />
      </TouchableOpacity>
    </View>
  )
})

const createStyles = (env: KitEnv, compact: boolean, showIcon: boolean) => {
  const { colors } = env
  return createStyle({
    container: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: scaleSizeW(compact ? 16 : env.gutter),
      height: scaleSizeH(compact ? 52 : env.layout.nav === 'underline' ? 44 : 48),
      borderBottomWidth: env.layout.nav === 'underline' ? 1 : 0,
      borderBottomColor: colors.divider,
    },
    brandBlock: {
      width: scaleSizeW(compact ? 30 : 26),
      height: scaleSizeW(compact ? 30 : 26),
      borderRadius: Math.min(env.radius, 8),
      backgroundColor: colors.brand,
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: scaleSizeW(10),
    },
    brandBlockText: {
      fontWeight: '700',
    },
    tabScroll: {
      flex: 1,
    },
    tabList: {
      flexDirection: 'row',
      alignItems: 'center',
      flexGrow: 0,
      flexShrink: 0,
      paddingRight: scaleSizeW(8),
    },
    tabItem: {
      flexGrow: 0,
      flexShrink: 0,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: showIcon ? scaleSizeW(8) : 0,
      paddingVertical: scaleSizeH(compact ? 7 : 6),
      borderRadius: env.layout.nav === 'underline'
        ? 0
        : env.layout.nav === 'rail' ? Math.min(env.radius, 10) : scaleSizeW(18),
      marginRight: scaleSizeW(8),
      backgroundColor: 'transparent',
    },
    tabItemActive: {
      backgroundColor: env.layout.nav === 'capsule'
        ? colors.brand
        : env.layout.nav === 'rail' ? colors.soft : 'transparent',
    },
    tabText: {
      fontWeight: showIcon ? '500' : '500',
      marginLeft: showIcon ? scaleSizeW(6) : 0,
    },
    tabTextActive: {
      fontWeight: '700',
    },
    underline: {
      position: 'absolute',
      bottom: 0,
      left: scaleSizeW(10),
      right: scaleSizeW(10),
      height: 3,
      borderRadius: 2,
      backgroundColor: colors.brand,
    },
    railBar: {
      position: 'absolute',
      left: 0,
      top: scaleSizeH(8),
      bottom: scaleSizeH(8),
      width: 3,
      borderRadius: 2,
      backgroundColor: colors.brand,
    },
    searchBtn: {
      width: scaleSizeW(compact ? 30 : 24),
      height: scaleSizeW(compact ? 30 : 24),
      borderRadius: env.layout.nav === 'underline' ? scaleSizeW(6) : scaleSizeW(14),
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: env.layout.nav === 'underline' ? 'transparent' : colors.soft,
    },
    settingBtn: {
      width: scaleSizeW(compact ? 30 : 24),
      height: scaleSizeW(compact ? 30 : 24),
      borderRadius: env.layout.nav === 'underline' ? scaleSizeW(6) : scaleSizeW(14),
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: env.layout.nav === 'underline' ? 'transparent' : colors.brand,
      borderWidth: env.layout.nav === 'underline' ? 1 : 0,
      borderColor: colors.brand,
      marginLeft: scaleSizeW(8),
    },
  })
}