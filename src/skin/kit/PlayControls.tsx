import { memo, useCallback, useEffect, useMemo, useState } from 'react'
import { TouchableOpacity, View } from 'react-native'
import { Icon } from '@/components/common/Icon'
import { MUSIC_TOGGLE_MODE, MUSIC_TOGGLE_MODE_LIST, LIST_IDS } from '@/config/constant'
import { useSettingValue } from '@/store/setting/hook'
import { useI18n } from '@/lang'
import { updateSetting } from '@/core/common'
import { toast } from '@/utils/tools'
import { usePlayerMusicInfo, useIsPlay } from '@/store/player/hook'
import { useMusicExistsList } from '@/store/list/hook'
import { collectMusic, playNext, playPrev, togglePlay, uncollectMusic } from '@/core/player/player'
import { createStyle } from '@/utils/tools'
import { scaleSizeW } from '@/utils/pixelRatio'
import type { KitEnv } from './env'

export interface PlayControlsProps {
  env: KitEnv
  onOpenPlayList: () => void
  /** 紧凑模式（竖屏小窗），整体缩小一档 */
  compact?: boolean
}

type ModeName = 'play_list_loop' | 'play_list_random' | 'play_list_order' | 'play_single_loop' | 'play_single'

/**
 * 播放控制行
 *
 * 播放模式、上一首/播放/下一首、收藏、播放列表入口，全部复用 core/player。
 * 播放键形态随主题变化：分栏主题用「实心方块 + 品牌色」，居中主题用「圆形描边 + 品牌填充」，
 * 图标字形也来自主题自己的图标语汇，因此不同主题的控制区一眼能分辨。
 */
export default memo(({ env, onOpenPlayList, compact = false }: PlayControlsProps) => {
  const { colors, layout, radius } = env
  const centered = layout.detail === 'centered'
  const styles = useMemo(() => createStyles(env, compact, centered), [env, compact, centered])
  const isPlay = useIsPlay()
  const musicInfo = usePlayerMusicInfo()
  const togglePlayMethod = useSettingValue('player.togglePlayMethod')
  const t = useI18n()

  const loveList = useMemo(() => ({ id: LIST_IDS.LOVE, name: '我的收藏' }) as LX.List.MyListInfo, [])
  const isLoved = useMusicExistsList(loveList, musicInfo as unknown as LX.Music.MusicInfo)
  const [loved, setLoved] = useState(isLoved)
  useEffect(() => {
    setLoved(isLoved)
  }, [isLoved, musicInfo.id])

  const toggleNextPlayMode = useCallback(() => {
    let index = MUSIC_TOGGLE_MODE_LIST.indexOf(togglePlayMethod as typeof MUSIC_TOGGLE_MODE_LIST[number])
    if (++index >= MUSIC_TOGGLE_MODE_LIST.length) index = 0
    const mode = MUSIC_TOGGLE_MODE_LIST[index]
    updateSetting({ 'player.togglePlayMethod': mode })
    let modeName: ModeName
    switch (mode) {
      case MUSIC_TOGGLE_MODE.listLoop:
        modeName = 'play_list_loop'
        break
      case MUSIC_TOGGLE_MODE.random:
        modeName = 'play_list_random'
        break
      case MUSIC_TOGGLE_MODE.list:
        modeName = 'play_list_order'
        break
      case MUSIC_TOGGLE_MODE.singleLoop:
        modeName = 'play_single_loop'
        break
      default:
        modeName = 'play_single'
        break
    }
    toast(t(modeName))
  }, [togglePlayMethod, t])

  const playModeIcon = useMemo(() => {
    switch (togglePlayMethod) {
      case MUSIC_TOGGLE_MODE.listLoop:
        return 'list-loop'
      case MUSIC_TOGGLE_MODE.random:
        return 'list-random'
      case MUSIC_TOGGLE_MODE.list:
        return 'list-order'
      case MUSIC_TOGGLE_MODE.singleLoop:
        return 'single-loop'
      default:
        return 'single'
    }
  }, [togglePlayMethod])

  const handleToggleLove = useCallback(() => {
    if (!musicInfo.id) return
    if (loved) {
      uncollectMusic()
      setLoved(false)
    } else {
      collectMusic()
      setLoved(true)
    }
  }, [loved, musicInfo.id])

  const iconSize = compact ? 17 : 21
  const mainIconSize = compact ? 21 : 27
  const mainBtnSize = Math.round((compact ? 42 : 52) * (centered ? 1.08 : 1))

  return (
    <View style={styles.container}>
      <TouchableOpacity activeOpacity={0.7} onPress={toggleNextPlayMode} style={styles.sideBtn}>
        <Icon name={playModeIcon} size={compact ? 15 : 18} color={colors.onPlaySub} />
      </TouchableOpacity>
      <TouchableOpacity activeOpacity={0.7} onPress={() => { void playPrev() }} style={styles.sideBtn}>
        <Icon name={env.icons.prev} size={iconSize} color={colors.onPlay} />
      </TouchableOpacity>
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={() => { void togglePlay() }}
        style={{
          ...styles.playBtn,
          width: mainBtnSize,
          height: mainBtnSize,
          borderRadius: centered ? mainBtnSize / 2 : Math.min(radius, mainBtnSize / 3),
        }}
      >
        <Icon
          name={isPlay ? env.icons.pause : env.icons.play}
          size={mainIconSize}
          color={centered ? '#FFFFFF' : colors.playBg}
        />
      </TouchableOpacity>
      <TouchableOpacity activeOpacity={0.7} onPress={() => { void playNext() }} style={styles.sideBtn}>
        <Icon name={env.icons.next} size={iconSize} color={colors.onPlay} />
      </TouchableOpacity>
      <TouchableOpacity activeOpacity={0.7} onPress={handleToggleLove} style={styles.sideBtn}>
        <Icon name={env.icons.love} size={compact ? 15 : 18} color={loved ? colors.danger : colors.onPlaySub} />
      </TouchableOpacity>
      <TouchableOpacity activeOpacity={0.7} onPress={onOpenPlayList} style={styles.sideBtn}>
        <Icon name={env.icons.list} size={compact ? 15 : 18} color={colors.onPlaySub} />
      </TouchableOpacity>
    </View>
  )
})

const createStyles = (env: KitEnv, compact: boolean, centered: boolean) => createStyle({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: centered ? 'center' : 'space-between',
    width: centered ? undefined : '100%',
  },
  sideBtn: {
    width: scaleSizeW(compact ? 30 : 34) * (centered ? 1.15 : 1),
    height: scaleSizeW(compact ? 30 : 34),
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: centered ? scaleSizeW(6) : 0,
  },
  playBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: centered ? env.colors.brand : env.colors.brandAlt,
    marginHorizontal: centered ? scaleSizeW(8) : 0,
  },
})