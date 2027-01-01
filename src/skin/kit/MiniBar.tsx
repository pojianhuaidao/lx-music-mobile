import { memo, useCallback, useEffect, useMemo, useState } from 'react'
import { Dimensions, PixelRatio, TouchableOpacity, View } from 'react-native'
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

/** 播放条高度占屏高上限比例：车机横屏视口高度常不足 360dp，固定 58 会挤占两成屏高 */
const BAR_HEIGHT_RATIO = 0.13
const MIN_BAR_HEIGHT = 52
const MIN_BAR_HEIGHT_FLOOR = 40

const getMinBarHeight = (screenHeight: number) => (
  Math.round(Math.max(MIN_BAR_HEIGHT_FLOOR, Math.min(MIN_BAR_HEIGHT, screenHeight * BAR_HEIGHT_RATIO)))
)

const getBarMetrics = (winHeight: number, scale: number) => {
  const baseH = scaleSizeH(58) * scale
  const dims = Dimensions.get('window')
  const pixelRatio = PixelRatio.get() || 1
  const screenHeight = winHeight > 0
    ? (winHeight > dims.height * 1.2 ? winHeight / pixelRatio : winHeight)
    : dims.height
  const targetH = Math.round(screenHeight * BAR_HEIGHT_RATIO)
  const barH = Math.max(getMinBarHeight(screenHeight), Math.min(baseH, targetH))
  return { barH, ratio: Math.min(1, barH / Math.max(1, baseH)) }
}

/**
 * 主题迷你播放条
 *
 * 两种形态：
 * - float：悬浮圆角卡片，两侧留白，底部进度收进圆角内，轻量漂浮在内容之上；
 * - bottom：贴底通栏，顶部分隔线，进度条压在最上沿，视觉上像一条「播放底座」。
 * 高度统一按屏高 13% 夹取，矮视口不会把内容区挤没；控制能力全部复用 core/player。
 */
export default memo(({ env, title, onOpenPlayDetail }: MiniBarProps) => {
  const { colors, density } = env
  const isFloat = env.layout.bar === 'float'
  const [winHeight, setWinHeight] = useState(() => Dimensions.get('window').height)

  useEffect(() => {
    const handleChange = () => {
      setWinHeight(Dimensions.get('window').height)
    }
    const subscription = Dimensions.addEventListener('change', handleChange)
    return () => {
      subscription.remove()
    }
  }, [])

  const metrics = useMemo(
    () => getBarMetrics(winHeight, density),
    [winHeight, density],
  )
  const styles = useMemo(() => createStyles(env, metrics), [env, metrics])

  const fontSize = useMemo(() => ({
    name: Math.max(10, Math.round(13 * metrics.ratio)),
    singer: Math.max(9, Math.round(11 * metrics.ratio)),
    icon: Math.max(13, Math.round(16 * metrics.ratio)),
    playIcon: Math.max(14, Math.round(18 * metrics.ratio)),
  }), [metrics])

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
          <Text size={fontSize.name} color={colors.textPrimary} numberOfLines={1} style={styles.name}>
            {musicInfo.name || '暂无播放'}
          </Text>
          <Text size={fontSize.singer} color={colors.textSecondary} numberOfLines={1} style={styles.singer}>
            {musicInfo.singer || title}
          </Text>
        </View>
      </TouchableOpacity>
      <View style={styles.controls}>
        <TouchableOpacity activeOpacity={0.7} onPress={() => { void playPrev() }} style={styles.sideBtn}>
          <Icon name={env.icons.prev} size={fontSize.icon} color={colors.textPrimary} />
        </TouchableOpacity>
        <TouchableOpacity activeOpacity={0.85} onPress={() => { void togglePlay() }} style={styles.playBtn}>
          <Icon
            name={isPlay ? env.icons.pause : env.icons.play}
            size={fontSize.playIcon}
            color={isFloat ? colors.brandAlt : '#FFFFFF'}
          />
        </TouchableOpacity>
        <TouchableOpacity activeOpacity={0.7} onPress={() => { void playNext() }} style={styles.sideBtn}>
          <Icon name={env.icons.next} size={fontSize.icon} color={colors.textPrimary} />
        </TouchableOpacity>
        <TouchableOpacity activeOpacity={0.7} onPress={handleOpenDetail} style={styles.listBtn}>
          <Icon name={env.icons.list} size={fontSize.icon} color={colors.textSecondary} />
        </TouchableOpacity>
      </View>
      <View style={styles.progressTrack}>
        <View style={{ ...styles.progressBar, ...barProgressStyle }} />
      </View>
    </View>
  )
})

const createStyles = (env: KitEnv, metrics: { barH: number, ratio: number }) => {
  const { colors, radius } = env
  const { barH, ratio } = metrics
  const isFloat = env.layout.bar === 'float'
  const sz = (value: number) => Math.max(1, Math.round(value * ratio))
  const coverSize = Math.max(26, Math.min(sz(scaleSizeH(42)), barH - (isFloat ? 20 : 16)))
  const sideBtnSize = Math.max(26, sz(scaleSizeW(32)))
  const playBtnSize = Math.max(28, sz(scaleSizeW(isFloat ? 34 : 36)))
  return createStyle({
    container: {
      flexDirection: 'row',
      alignItems: 'center',
      height: barH,
      paddingHorizontal: sz(scaleSizeW(14)),
      backgroundColor: isFloat ? colors.soft : colors.card,
      borderRadius: isFloat ? radius : 0,
      marginHorizontal: isFloat ? scaleSizeW(env.gutter * 0.6) : 0,
      marginBottom: isFloat ? scaleSizeH(8) : 0,
      borderTopWidth: isFloat ? 0 : 1,
      borderWidth: isFloat ? 1 : 0,
      borderColor: colors.divider,
      overflow: 'hidden',
    },
    main: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
    },
    cover: {
      width: coverSize,
      height: coverSize,
      borderRadius: isFloat ? Math.min(radius, coverSize / 2) : sz(scaleSizeW(6)),
      backgroundColor: colors.divider,
    },
    info: {
      flex: 1,
      marginLeft: sz(scaleSizeW(10)),
      justifyContent: 'center',
    },
    name: {
      fontWeight: '600',
    },
    singer: {
      marginTop: sz(scaleSizeH(3)),
    },
    controls: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    sideBtn: {
      width: sideBtnSize,
      height: sideBtnSize,
      alignItems: 'center',
      justifyContent: 'center',
    },
    playBtn: {
      width: playBtnSize,
      height: playBtnSize,
      borderRadius: playBtnSize / 2,
      backgroundColor: isFloat ? colors.card : colors.brand,
      alignItems: 'center',
      justifyContent: 'center',
      marginHorizontal: sz(scaleSizeW(4)),
      borderWidth: isFloat ? 1 : 0,
      borderColor: colors.divider,
    },
    listBtn: {
      width: sideBtnSize,
      height: sideBtnSize,
      alignItems: 'center',
      justifyContent: 'center',
    },
    progressTrack: {
      position: 'absolute',
      left: isFloat ? radius * 0.6 : 0,
      right: isFloat ? radius * 0.6 : 0,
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