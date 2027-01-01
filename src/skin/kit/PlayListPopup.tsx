import { forwardRef, memo, useImperativeHandle, useMemo, useRef, useState } from 'react'
import { ScrollView, TouchableOpacity, View } from 'react-native'
import Popup, { type PopupProps, type PopupType } from '@/components/common/Popup'
import Text from '@/components/common/Text'
import { Icon } from '@/components/common/Icon'
import { useActiveListId, useMusicList } from '@/store/list/hook'
import { usePlayMusicInfo } from '@/store/player/hook'
import { playListById } from '@/core/player/player'
import { useI18n } from '@/lang'
import { createStyle } from '@/utils/tools'
import type { KitEnv } from './env'

export interface KitPlayListPopupType {
  show: () => void
}

export interface KitPlayListPopupProps extends Omit<PopupProps, 'children'> {
  env: KitEnv
  closeOnSelect?: boolean
}

/**
 * 播放列表弹层
 *
 * 数据来自当前激活列表，点击切歌走 core/player.playListById，与原生行为一致，仅替换外观。
 * 行高跟随主题 density，紧凑主题行更密、舒展主题行更高。
 */
export default memo(forwardRef<KitPlayListPopupType, KitPlayListPopupProps>(({ env, closeOnSelect = true, ...props }, ref) => {
  const { colors } = env
  const styles = useMemo(() => createStyles(env), [env])
  const t = useI18n()
  const [visible, setVisible] = useState(false)
  const popupRef = useRef<PopupType>(null)
  const list = useMusicList()
  const activeListId = useActiveListId()
  const playMusicInfo = usePlayMusicInfo()

  const currentMusicId = playMusicInfo.musicInfo?.id

  useImperativeHandle(ref, () => ({
    show() {
      if (visible) popupRef.current?.setVisible(true)
      else {
        setVisible(true)
        requestAnimationFrame(() => {
          popupRef.current?.setVisible(true)
        })
      }
    },
  }), [visible])

  const handleSelect = (musicId: string) => {
    void playListById(activeListId, musicId)
    if (closeOnSelect) popupRef.current?.setVisible(false)
  }

  const listContent = useMemo(() => {
    if (!list.length) {
      return <Text size={13} color={colors.textSecondary} style={styles.empty}>{t('no_item')}</Text>
    }
    return list.map((music) => {
      const isActive = music.id === currentMusicId
      return (
        <TouchableOpacity
          key={`${music.source}_${music.id}`}
          activeOpacity={0.7}
          onPress={() => { handleSelect(music.id) }}
          style={styles.row}
        >
          <View style={styles.rowInfo}>
            <Text
              size={13}
              numberOfLines={1}
              color={isActive ? colors.brand : colors.textPrimary}
              style={isActive ? styles.activeName : undefined}
            >{music.name}</Text>
            <Text size={11} numberOfLines={1} color={colors.textSecondary}>{music.singer}</Text>
          </View>
          {isActive ? <Icon name={env.icons.play} size={14} color={colors.brand} /> : null}
        </TouchableOpacity>
      )
    })
  }, [list, currentMusicId, t, colors, env.icons.play, styles])

  return (
    visible
      ? (
        <Popup ref={popupRef} title={t('setting_backup_part_play_list')} onHide={() => { setVisible(false) }} {...props}>
          <ScrollView>
            <View onStartShouldSetResponder={() => true} style={styles.content}>{listContent}</View>
          </ScrollView>
        </Popup>
        )
      : null
  )
}), (prev, next) => prev.closeOnSelect === next.closeOnSelect)

const createStyles = (env: KitEnv) => {
  const rowPad = Math.round(9 * env.tokens.density)
  return createStyle({
    content: {
      paddingBottom: 8,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: rowPad,
      paddingHorizontal: 12,
      borderBottomWidth: 1,
      borderBottomColor: env.colors.divider,
    },
    rowInfo: {
      flex: 1,
      marginRight: 8,
    },
    activeName: {
      fontWeight: 'bold',
    },
    empty: {
      paddingVertical: 18,
      paddingHorizontal: 12,
    },
  })
}