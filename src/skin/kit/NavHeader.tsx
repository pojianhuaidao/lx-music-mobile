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
  /** 涓婚鍚嶏紝rail 褰㈡€佸乏渚у搧鐗屽潡鏄剧ず */
  title: string
  activeId: KitNavId
  /** 绔栧睆浣跨敤鏇村ぇ瀛楀彿涓庣儹鍖?*/
  compact?: boolean
  onOpen: (id: KitNavId) => void
}

/**
 * 涓婚瀵艰埅澶? *
 * 涓夌褰㈡€侀殢涓婚鍒囨崲锛岃€屼笉鏄彧鎹㈤鑹诧細
 * - capsule锛氳兌鍥婇珮浜紝閫変腑椤规暣鍧楀～鍏呭搧鐗岃壊锛堣交蹇€侀€氱敤锛夛紱
 * - underline锛氭枃瀛?+ 搴曢儴鐭珮浜潯锛屾棤濉厖锛堝厠鍒躲€佸亸鏉傚織鎰燂級锛? * - rail锛氬乏渚у搧鐗岃壊鍧?+ 甯﹀浘鏍囩殑瀵艰埅鍗＄墖锛岄€変腑椤瑰乏渚х珫鏉″己璋冿紙宸ヤ笟鎰燂級銆? * 涓夌褰㈡€侀兘鎸夈€屾枃瀛?鍥炬爣瀹為檯瀹藉害銆嶆樉寮忕畻瀹藉苟鏁翠綋妯悜鍙粴锛岀獎妯睆涓嬩笉浼氬帇鎵佹湯椤广€? */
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
    { id: 'nav_songlist', label: '鍙戠幇', icon: env.icons.navSonglist },
    { id: 'nav_top', label: '鎺掕', icon: env.icons.navTop },
    { id: 'nav_love', label: '鏀惰棌', icon: env.icons.navLove },
    { id: 'nav_local', label: '鏈湴', icon: env.icons.navLocal },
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
                    color={isActive ? colors.brand : colors.textPrimary}
                  />
                  )
                : null}
              <Text
                numberOfLines={1}
                size={navTabs.fontSize}
                color={isActive
                  ? (variant === 'capsule' ? '#FFFFFF' : colors.brand)
                  : colors.textPrimary}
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
        <Icon name={env.icons.setting} size={compact ? 18 : 15} color={colors.brand} />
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
      borderRadius: scaleSizeW(14),
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.soft,
    },
    settingBtn: {
      width: scaleSizeW(compact ? 30 : 24),
      height: scaleSizeW(compact ? 30 : 24),
      borderRadius: scaleSizeW(14),
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.soft,
      marginLeft: scaleSizeW(8),
    },
  })
}