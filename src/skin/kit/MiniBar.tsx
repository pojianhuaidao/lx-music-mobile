import { memo, useCallback, useEffect, useMemo, useState } from 'react'
import { Dimensions, TouchableOpacity, View } from 'react-native'
import Image from '@/components/common/Image'
import Text from '@/components/common/Text'
import { Icon } from '@/components/common/Icon'
import { createStyle } from '@/utils/tools'
import { scaleSizeH, scaleSizeW } from '@/utils/pixelRatio'
import { useIsPlay, usePlayerMusicInfo, useProgress } from '@/store/player/hook'
import { playNext, playPrev, togglePlay } from '@/core/player/player'
import { NAV_SHEAR_NATIVE_IDS } from '@/config/constant'
import type { KitEnv } from './env'

interface MiniBarProps {
  env: KitEnv
  title: string
  onOpenPlayDetail: () => void
}

/**
 * 尺寸口径直接对齐洛雪原版 PlayerBar：原版条高 = 封面 scaleSizeH(46) + 上下 paddingVertical 5。
 *
 * 旧实现先取 scaleSizeH(58)（内部已乘 layoutScale），再乘主题 density，再与屏高 13% 比例取较大值，
 * 车机横屏 2400x896 上实测被放大到 300dp 上下，等于把中部内容区整条吃掉。
 * 这里只做一次换算，并以原版为上限，保证任何主题下的播放条高度都一样且不比原版高。
 */
const getBarMetrics = () => {
  const cover = Math.round(scaleSizeH(40))
  return {
    barH: cover + 12,
    cover,
    side: Math.round(scaleSizeH(26)),
    play: Math.round(scaleSizeH(30)),
    icon: Math.max(14, Math.round(scaleSizeH(15))),
    playIcon: Math.max(16, Math.round(scaleSizeH(18))),
    list: Math.round(scaleSizeH(26)),
  }
}

/**
 * 主题迷你播放条
 *
 * 两种形态共用一套骨架：
 * - float：悬浮圆角卡片，两侧留白；
 * - bottom：贴底通栏，顶部分隔线。
 * 控制组始终水平居中于整条播放条，播放键为纯图标（无圆底、无边框、无阴影），
 * 左侧信息区按控制组宽度预留空间，右侧列表键贴边，三者互不挤压。
 * 一切播放能力复用 core/player。
 */
export default memo(({ env, title, onOpenPlayDetail }: MiniBarProps) => {
  const { colors } = env
  const isFloat = env.layout.bar === 'float'
  const [tick, setTick] = useState(0)

  useEffect(() => {
    const handleChange = () => {
      setTick(t => t + 1)
    }
    const subscription = Dimensions.addEventListener('change', handleChange)
    return () => {
      subscription.remove()
    }
  }, [])

  const metrics = useMemo(() => getBarMetrics(), [tick])
  const styles = useMemo(() => createStyles(env, metrics), [env, metrics])

  const musicInfo = usePlayerMusicInfo()
  const isPlay = useIsPlay()
  const progress = useProgress()

  const barProgressStyle = useMemo(() => ({
    width: `${Math.min(Math.max(progress.progress, 0), 1) * 100}%`,
  } as const), [progress.progress])

  const handleOpenDetail = useCallback(() => {
    if (!musicInfo.id) return
    onOpenPlayDetail()
  }, [musicInfo.id, onOpenPlayDetail])

  return (
    <View style={styles.container}>
      <TouchableOpacity activeOpacity={0.85} onPress={handleOpenDetail} style={styles.main}>
        <Image
          url={musicInfo.pic}
          nativeID={NAV_SHEAR_NATIVE_IDS.playDetail_pic}
          style={styles.cover}
        />
        <View style={styles.info}>
          <Text size={13} color={colors.textPrimary} numberOfLines={1} style={styles.name}>
            {musicInfo.name || '暂无播放'}
          </Text>
          <Text size={11} color={colors.textSecondary} numberOfLines={1} style={styles.singer}>
            {musicInfo.singer || title}
          </Text>
        </View>
      </TouchableOpacity>
      <View style={styles.controls} pointerEvents="box-none">
        <TouchableOpacity activeOpacity={0.6} onPress={() => { void playPrev() }} style={styles.sideBtn}>
          <Icon name={env.icons.prev} size={metrics.icon} color={colors.textSecondary} />
        </TouchableOpacity>
        <TouchableOpacity activeOpacity={0.7} onPress={() => { void togglePlay() }} style={styles.playBtn}>
          <Icon
            name={isPlay ? env.icons.pause : env.icons.play}
            size={metrics.playIcon}
            color={colors.brand}
          />
        </TouchableOpacity>
        <TouchableOpacity activeOpacity={0.6} onPress={() => { void playNext() }} style={styles.sideBtn}>
          <Icon name={env.icons.next} size={metrics.icon} color={colors.textSecondary} />
        </TouchableOpacity>
      </View>
      <TouchableOpacity activeOpacity={0.6} onPress={handleOpenDetail} style={styles.listBtn}>
        <Icon name={env.icons.list} size={metrics.icon} color={colors.textSecondary} />
      </TouchableOpacity>
      <View style={styles.progressTrack}>
        <View style={{ ...styles.progressBar, ...barProgressStyle }} />
      </View>
    </View>
  )
})

const createStyles = (env: KitEnv, metrics: ReturnType<typeof getBarMetrics>) => {
  const { colors, radius } = env
  const isFloat = env.layout.bar === 'float'
  const gap = Math.round(scaleSizeW(10))
  const padH = Math.round(scaleSizeW(12))
  const ctrlWidth = metrics.side * 2 + metrics.play + gap * 2
  return createStyle({
    container: {
      flexDirection: 'row',
      alignItems: 'center',
      height: metrics.barH,
      paddingHorizontal: padH,
      backgroundColor: colors.card,
      borderRadius: isFloat ? radius : 0,
      marginHorizontal: isFloat ? Math.round(scaleSizeW(env.gutter * 0.5)) : 0,
      marginBottom: isFloat ? Math.round(scaleSizeH(6)) : 0,
      borderTopWidth: isFloat ? 0 : 1,
      borderWidth: isFloat ? 1 : 0,
      borderColor: colors.divider,
      overflow: 'hidden',
    },
    main: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      marginRight: ctrlWidth + metrics.list + gap,
    },
    cover: {
      width: metrics.cover,
      height: metrics.cover,
      borderRadius: isFloat ? Math.min(radius, metrics.cover / 2) : Math.round(scaleSizeW(5)),
      backgroundColor: colors.divider,
    },
    info: {
      flex: 1,
      marginLeft: gap,
      justifyContent: 'center',
    },
    name: {
      fontWeight: '600',
    },
    singer: {
      marginTop: 1,
    },
    controls: {
      position: 'absolute',
      left: 0,
      right: 0,
      top: 0,
      bottom: 0,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
    },
    sideBtn: {
      width: metrics.side,
      height: metrics.side,
      alignItems: 'center',
      justifyContent: 'center',
    },
    playBtn: {
      width: metrics.play,
      height: metrics.play,
      alignItems: 'center',
      justifyContent: 'center',
      marginHorizontal: gap,
      backgroundColor: 'transparent',
    },
    listBtn: {
      position: 'absolute',
      right: padH,
      width: metrics.list,
      height: metrics.list,
      alignItems: 'center',
      justifyContent: 'center',
    },
    progressTrack: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      height: 2,
      backgroundColor: colors.divider,
    },
    progressBar: {
      height: 2,
      backgroundColor: colors.highlight,
    },
  })
}
