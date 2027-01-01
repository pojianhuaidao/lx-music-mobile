import { memo, useCallback, useEffect, useMemo, useState } from 'react'
import { Dimensions, TouchableOpacity, View } from 'react-native'
import Image from '@/components/common/Image'
import Text from '@/components/common/Text'
import { Icon } from '@/components/common/Icon'
import { createStyle } from '@/utils/tools'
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
const BAR_HEIGHT = 58
const BAR_COVER = 40
const BAR_SIDE_BTN = 34
const BAR_MAIN_BTN = 38
const BAR_GAP = 10
/** 播放条左右内衬：固定 dp，不随字号倍率放大 */
const BAR_PAD_H = 14

/**
 * 全部取固定 dp，不再走 scaleSizeH/scaleSizeW。
 *
 * scaleSizeH 的结果会再乘一次 global.lx.fontSize（应用内字号倍率），车机上字号开到 1.2 以上时，
 * 播放条被放大到 200dp 上下（实测 289px），把中部内容区整块吃掉。
 * 播放条是容器而不是文本，尺寸应当恒定：这里锚定洛雪原版手机版比例（条高约为原版的 2/3）。
 */
const getBarMetrics = () => ({
  barH: BAR_HEIGHT,
  cover: BAR_COVER,
  side: BAR_SIDE_BTN,
  play: BAR_MAIN_BTN,
  gap: BAR_GAP,
  icon: 18,
  playIcon: 22,
  list: BAR_SIDE_BTN,
})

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

  // 车机字号倍率会把 createStyle 里的 height/width 再放大一遍，播放条实测被撑到 123dp，
  // 直接把首页内容顶掉一截；这里全部改成内联固定 dp，让条高与图标恢复到设计值
  const barBox = {
    height: metrics.barH,
    paddingHorizontal: BAR_PAD_H,
    marginHorizontal: isFloat ? 12 : 0,
    marginBottom: isFloat ? 6 : 0,
  }
  const ctrlWidth = metrics.side * 2 + metrics.play + metrics.gap * 2
  const mainBox = { marginRight: ctrlWidth + metrics.list + metrics.gap }
  const coverBox = { width: metrics.cover, height: metrics.cover }
  const sideBox = { width: metrics.side, height: metrics.side }
  const playBox = { width: metrics.play, height: metrics.play, marginHorizontal: metrics.gap }
  const listBox = { width: metrics.list, height: metrics.list, right: BAR_PAD_H }

  return (
    <View style={[styles.container, barBox]}>
      <TouchableOpacity activeOpacity={0.85} onPress={handleOpenDetail} style={[styles.main, mainBox]}>
        <Image
          url={musicInfo.pic}
          nativeID={NAV_SHEAR_NATIVE_IDS.playDetail_pic}
          style={[styles.cover, coverBox]}
        />
        <View style={styles.info}>
          <Text size={9} color={colors.textPrimary} numberOfLines={1} style={styles.name}>
            {musicInfo.name || '暂无播放'}
          </Text>
          <Text size={7} color={colors.textSecondary} numberOfLines={1} style={styles.singer}>
            {musicInfo.singer || title}
          </Text>
        </View>
      </TouchableOpacity>
      <View style={styles.controls} pointerEvents="box-none">
        <TouchableOpacity activeOpacity={0.6} onPress={() => { void playPrev() }} style={[styles.sideBtn, sideBox]}>
          <Icon name={env.icons.prev} size={metrics.icon} color={colors.textSecondary} />
        </TouchableOpacity>
        <TouchableOpacity activeOpacity={0.7} onPress={() => { void togglePlay() }} style={[styles.playBtn, playBox]}>
          <Icon
            name={isPlay ? env.icons.pause : env.icons.play}
            size={metrics.playIcon}
            color={colors.brand}
          />
        </TouchableOpacity>
        <TouchableOpacity activeOpacity={0.6} onPress={() => { void playNext() }} style={[styles.sideBtn, sideBox]}>
          <Icon name={env.icons.next} size={metrics.icon} color={colors.textSecondary} />
        </TouchableOpacity>
      </View>
      <TouchableOpacity activeOpacity={0.6} onPress={handleOpenDetail} style={[styles.listBtn, listBox]}>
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
  const gap = metrics.gap
  const padH = 14
  const ctrlWidth = metrics.side * 2 + metrics.play + gap * 2
  return createStyle({
    container: {
      flexDirection: 'row',
      alignItems: 'center',
      height: metrics.barH,
      paddingHorizontal: padH,
      backgroundColor: colors.card,
      borderRadius: isFloat ? radius : 0,
      marginHorizontal: isFloat ? 12 : 0,
      marginBottom: isFloat ? 5 : 0,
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
      borderRadius: isFloat ? Math.min(radius, metrics.cover / 2) : 5,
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
