import { memo, useMemo } from 'react'
import { StyleSheet, TouchableOpacity, View } from 'react-native'
import Text from '@/components/common/Text'
import { Icon } from '@/components/common/Icon'
import type { KitEnv } from './env'
import type { KitNavId } from './NavHeader'

interface NavItem {
  id: KitNavId
  label: string
  icon: string
}

interface SideNavProps {
  env: KitEnv
  /** 主题名，侧栏顶部取首字做品牌块 */
  title: string
  activeId: KitNavId
  onOpen: (id: KitNavId) => void
}

/**
 * 左侧竖排导航（仅 nav = rail 的主题在横屏启用）
 *
 * 与顶部导航头不是同一套版式：宽度固定、图标在上文字在下、选中项左侧竖条 + 浅底，
 * 让「鎏金」这类主题在版式上也能和另外四套区分开，而不是只换配色。
 * 所有尺寸写死 dp，避免车机字号倍率把侧栏撑宽。
 */
const SIDE_WIDTH = 88
const BRAND_SIZE = 36
const ITEM_HEIGHT = 48
const ICON_SIZE = 18

export default memo(({ env, title, activeId, onOpen }: SideNavProps) => {
  const { colors } = env
  const styles = useMemo(() => createStyles(env), [env])
  const items = useMemo<NavItem[]>(() => ([
    { id: 'nav_songlist', label: '发现', icon: env.icons.navSonglist },
    { id: 'nav_top', label: '排行', icon: env.icons.navTop },
    { id: 'nav_love', label: '收藏', icon: env.icons.navLove },
    { id: 'nav_local', label: '本地', icon: env.icons.navLocal },
  ]), [env.icons])

  return (
    <View style={styles.container}>
      <View style={styles.brand}>
        <Text size={16} color="#FFFFFF" style={styles.brandText}>{title.slice(0, 1)}</Text>
      </View>
      <View style={styles.list}>
        {items.map(item => {
          const isActive = activeId === item.id
          return (
            <TouchableOpacity
              key={item.id}
              activeOpacity={0.75}
              onPress={() => { onOpen(item.id) }}
              style={[styles.item, isActive ? styles.itemActive : null]}
            >
              {isActive ? <View style={styles.activeBar} /> : null}
              <Icon name={item.icon} size={ICON_SIZE} color={isActive ? colors.brand : colors.textSecondary} />
              <Text size={10} numberOfLines={1} color={isActive ? colors.brand : colors.textSecondary} style={styles.itemText}>{item.label}</Text>
            </TouchableOpacity>
          )
        })}
      </View>
      <View style={styles.footer}>
        <TouchableOpacity activeOpacity={0.7} onPress={() => { onOpen('nav_search') }} style={styles.footerBtn}>
          <Icon name={env.icons.search} size={18} color={colors.textSecondary} />
        </TouchableOpacity>
        <TouchableOpacity activeOpacity={0.7} onPress={() => { onOpen('nav_setting') }} style={styles.footerBtn}>
          <Icon name={env.icons.setting} size={18} color={colors.textSecondary} />
        </TouchableOpacity>
      </View>
    </View>
  )
})

// 侧栏全部尺寸写死 dp：不能用 createStyle，它会把 height/width 再乘一次字号倍率
const createStyles = (env: KitEnv) => StyleSheet.create({
  container: {
    width: SIDE_WIDTH,
    paddingVertical: 8,
    alignItems: 'center',
    borderRightWidth: 1,
    borderRightColor: env.colors.divider,
  },
  brand: {
    width: BRAND_SIZE,
    height: BRAND_SIZE,
    borderRadius: BRAND_SIZE / 2,
    backgroundColor: env.colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  brandText: { fontWeight: '700' },
  list: {
    flex: 1,
    alignSelf: 'stretch',
    alignItems: 'center',
  },
  item: {
    width: SIDE_WIDTH - 12,
    height: ITEM_HEIGHT,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  itemActive: {
    backgroundColor: env.colors.soft,
  },
  activeBar: {
    position: 'absolute',
    left: 0,
    top: 10,
    bottom: 10,
    width: 3,
    borderRadius: 2,
    backgroundColor: env.colors.brand,
  },
  itemText: {
    marginTop: 4,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  footerBtn: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
})
