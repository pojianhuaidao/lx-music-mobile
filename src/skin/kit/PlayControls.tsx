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
import { pickReadableOn } from './env'
import type { KitEnv } from './env'

export interface PlayControlsProps {
  env: KitEnv
  onOpenPlayList: () => void
  /** 紧凑模式（竖屏小窗），整体缩小一档 */
  compact?: boolean
}

type ModeName = 'play_list_loop' | 'play_list_random' | 'play_list_order' | 'play_single_loop' | 'play_single'

/** 侧键直径（dp） */
const SIDE_BTN = 44
/** 侧键间距（dp） */
const SIDE_GAP = 10
/** 主播放键直径（dp） */
const MAIN_BTN = 62

/**
 * 播放控制行
 *
 * 三组结构：左「播放模式 + 收藏」，中「上一首 / 播放 / 下一首」主控，右「播放列表」。
 * 全部按钮使用固定 dp 尺寸与固定间距居中聚拢，超宽横屏不会被拉散成散点；
 * 播放键取主题品牌色，并按品牌色亮度自动选择深/浅图标，避免浅色键配白图标糊成一片。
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

  const scale = compact ? 0.86 : 1
  const sideBtn = Math.round(SIDE_BTN * scale)
  const mainBtn = Math.round(MAIN_BTN * scale)
  const gap = Math.round(SIDE_GAP * scale)
  const iconSize = Math.round((compact ? 18 : 21) * 1)
  const subIconSize = Math.round((compact ? 16 : 18) * 1)
  const mainIconSize = Math.round(mainBtn * 0.44)
  const mainFg = pickReadableOn(colors.brand, colors.playBg)

  return (
    <View style={styles.container}>
      <View style={[styles.group, { marginRight: gap * 2 }]}>
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={toggleNextPlayMode}
          style={[styles.ghostBtn, { width: sideBtn, height: sideBtn, marginRight: gap }]}
        >
          <Icon name={playModeIcon} size={subIconSize} color={colors.onPlaySub} />
        </TouchableOpacity>
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={handleToggleLove}
          style={[styles.ghostBtn, { width: sideBtn, height: sideBtn }]}
        >
          <Icon
            name={env.icons.love}
            size={subIconSize}
            color={loved ? colors.danger : colors.onPlaySub}
          />
        </TouchableOpacity>
      </View>

      <View style={styles.group}>
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={() => { void playPrev() }}
          style={[styles.ghostBtn, { width: sideBtn, height: sideBtn, marginRight: gap }]}
        >
          <Icon name={env.icons.prev} size={iconSize} color={colors.onPlay} />
        </TouchableOpacity>
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={() => { void togglePlay() }}
          style={{
            ...styles.playBtn,
            width: mainBtn,
            height: mainBtn,
            borderRadius: centered ? mainBtn / 2 : Math.min(radius + 8, mainBtn / 3),
            backgroundColor: colors.brand,
          }}
        >
          <Icon
            name={isPlay ? env.icons.pause : env.icons.play}
            size={mainIconSize}
            color={mainFg}
          />
        </TouchableOpacity>
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={() => { void playNext() }}
          style={[styles.ghostBtn, { width: sideBtn, height: sideBtn, marginLeft: gap }]}
        >
          <Icon name={env.icons.next} size={iconSize} color={colors.onPlay} />
        </TouchableOpacity>
      </View>

      <View style={[styles.group, { marginLeft: gap * 2 }]}>
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={onOpenPlayList}
          style={[styles.ghostBtn, { width: sideBtn, height: sideBtn }]}
        >
          <Icon name={env.icons.list} size={subIconSize} color={colors.onPlaySub} />
        </TouchableOpacity>
      </View>
    </View>
  )
})

const createStyles = (env: KitEnv, compact: boolean, centered: boolean) => createStyle({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  group: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  ghostBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  playBtn: {
    alignItems: 'center',
    justifyContent: 'center',
  },
})