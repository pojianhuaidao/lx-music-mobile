import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { PanResponder, View } from 'react-native'
import { useDrag } from '@/utils/hooks'
import { createStyle } from '@/utils/tools'
import Text from '@/components/common/Text'
import type { KitEnv } from './env'

export interface PlayProgressProps {
  env: KitEnv
  /** 播放进度 0 ~ 1 */
  progress: number
  /** 歌曲总时长（秒） */
  duration: number
  nowPlayTimeStr: string
  maxPlayTimeStr: string
  trackHeight?: number
  showTime?: boolean
}

/**
 * 播放进度条
 *
 * 视觉随主题变化：分栏主题用细长平条（高亮色收在 brandAlt 一侧），
 * 居中主题用更粗的胶囊轨道并把滑块画成圆点，形状差异明显。
 * 交互复用既有 useDrag + PanResponder：拖动只更新本地进度，松手才 seek，
 * 与原生 Progress 行为一致，不改动播放器内核。
 */
export default memo(({
  env,
  progress,
  duration,
  nowPlayTimeStr,
  maxPlayTimeStr,
  trackHeight = 4,
  showTime = true,
}: PlayProgressProps) => {
  const { colors, layout } = env
  const centered = layout.detail === 'centered'
  const h = centered ? Math.max(trackHeight, 5) : trackHeight
  const styles = useMemo(() => createStyles(env, h, centered), [env, h, centered])
  const [draging, setDraging] = useState(false)
  const [dragProgress, setDragProgress] = useState(0)

  const durationRef = useRef(duration)
  useEffect(() => {
    durationRef.current = duration
  }, [duration])

  const onSetProgress = useCallback((value: number) => {
    if (!durationRef.current) return
    global.app_event.setProgress(value * durationRef.current)
  }, [])

  const {
    onLayout,
    onDragStart,
    onDragEnd,
    onDrag,
  } = useDrag(onSetProgress, setDraging, setDragProgress)

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponderCapture: () => true,
      onMoveShouldSetPanResponderCapture: () => true,
      onPanResponderMove: (evt, gestureState) => {
        onDrag(gestureState.dx)
      },
      onPanResponderGrant: (evt, gestureState) => {
        onDragStart(gestureState.dx, evt.nativeEvent.locationX)
      },
      onPanResponderRelease: () => {
        onDragEnd()
      },
    }),
  ).current

  const percent = Math.min(Math.max(draging ? dragProgress : progress, 0), 1) * 100
  const percentStyle = { width: `${percent}%` } as const

  return (
    <View style={styles.container}>
      <View style={styles.trackRow}>
        <View style={{ ...styles.track, height: h, borderRadius: h / 2 }}>
          <View style={{ ...styles.bar, ...percentStyle, borderRadius: h / 2 }} />
          {centered
            ? <View style={{ ...styles.knob, left: percentStyle.width }} />
            : null}
        </View>
        <View onLayout={onLayout} style={styles.pressArea} {...panResponder.panHandlers} />
      </View>
      {
        showTime
          ? (
            <View style={styles.timeRow}>
              <Text size={10} color={colors.onPlaySub}>{nowPlayTimeStr || '00:00'}</Text>
              <Text size={10} color={colors.onPlaySub}>{maxPlayTimeStr || '00:00'}</Text>
            </View>
            )
          : null
      }
    </View>
  )
})

const createStyles = (env: KitEnv, h: number, centered: boolean) => createStyle({
  container: {
    width: '100%',
  },
  trackRow: {
    width: '100%',
    justifyContent: 'center',
  },
  track: {
    width: '100%',
    backgroundColor: env.colors.trackOnPlay,
    overflow: centered ? 'visible' : 'hidden',
  },
  bar: {
    height: '100%',
    backgroundColor: centered ? env.colors.brand : env.colors.highlight,
  },
  knob: {
    position: 'absolute',
    top: (h - (h + 6)) / 2,
    width: h + 6,
    height: h + 6,
    borderRadius: (h + 6) / 2,
    backgroundColor: '#FFFFFF',
    marginLeft: -(h + 6) / 2,
  },
  pressArea: {
    position: 'absolute',
    left: 0,
    top: -8,
    width: '100%',
    height: 24,
  },
  timeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 4,
  },
})