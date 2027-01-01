import { memo, useCallback, useMemo, useState } from 'react'
import { StyleSheet, TouchableOpacity, View } from 'react-native'
import { Canvas, Circle, Rect, Group, LinearGradient, RadialGradient, vec } from '@shopify/react-native-skia'
import { useFrameCallback, useSharedValue } from 'react-native-reanimated'

import Text from '@/components/common/Text'
import { Icon } from '@/components/common/Icon'
import { pop } from '@/navigation'
import { useIsPlay, usePlayerMusicInfo, useProgress } from '@/store/player/hook'
import { togglePlay, playNext, playPrev } from '@/core/player/player'
import { useLrcPlay, useLrcSet } from '@/plugins/lyric'
import { useWindowSize } from '@/utils/hooks'
import { setSpText } from '@/utils/pixelRatio'

/**
 * 沉浸式歌词页
 *
 * 视觉层由 Skia 绘制（渐变光斑 + 呼吸光带），歌词走卡拉 OK 式逐字填充。
 * 说明：
 * - 光斑运动只由时间驱动，不消费音频频谱。播放器内核没有对外暴露 FFT 数据，
 *   这里不做「看起来像频谱」的伪造，避免误导；
 * - 逐字进度用当前行与下一行的时间戳做线性插值，不依赖逐字 LRC（多数音源没有）；
 * - 页面不参与播放状态管理，只读进度并调用既有 togglePlay / playNext / playPrev。
 */

const clamp01 = (v: number) => v < 0 ? 0 : v > 1 ? 1 : v

const formatTime = (sec: number) => {
  if (!Number.isFinite(sec) || sec < 0) sec = 0
  const total = Math.floor(sec)
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`
}

/** Skia 动态背景：三层渐变光斑 + 底部呼吸光带 */
const AuroraBackdrop = memo(({ width, height }: { width: number, height: number }) => {
  const time = useSharedValue(0)
  const x1 = useSharedValue(width * 0.3)
  const y1 = useSharedValue(height * 0.25)
  const x2 = useSharedValue(width * 0.72)
  const y2 = useSharedValue(height * 0.42)
  const x3 = useSharedValue(width * 0.5)
  const y3 = useSharedValue(height * 0.78)
  const breath = useSharedValue(0.4)

  useFrameCallback((frame) => {
    'worklet'
    const dt = (frame.timeSincePreviousFrame ?? 16) / 1000
    const t = time.value + dt
    time.value = t
    x1.value = width * 0.5 + Math.sin(t * 0.31) * width * 0.30
    y1.value = height * 0.30 + Math.cos(t * 0.24) * height * 0.12
    x2.value = width * 0.5 + Math.cos(t * 0.19) * width * 0.38
    y2.value = height * 0.46 + Math.sin(t * 0.27) * height * 0.16
    x3.value = width * 0.5 + Math.sin(t * 0.13 + 1.7) * width * 0.34
    y3.value = height * 0.86 + Math.cos(t * 0.21) * height * 0.06
    breath.value = 0.34 + (Math.sin(t * 0.9) * 0.5 + 0.5) * 0.22
  }, true)

  return (
    <Canvas style={StyleSheet.absoluteFill}>
      <Rect x={0} y={0} width={width} height={height}>
        <LinearGradient start={vec(0, 0)} end={vec(width, height)} colors={['#05070D', '#0A1020', '#05070D']} />
      </Rect>
      <Group blendMode="screen">
        <Circle cx={x1} cy={y1} r={width * 0.46}>
          <RadialGradient c={vec(width * 0.3, height * 0.25)} r={width * 0.46} colors={['rgba(91,141,239,0.55)', 'rgba(91,141,239,0)']} />
        </Circle>
        <Circle cx={x2} cy={y2} r={width * 0.40}>
          <RadialGradient c={vec(width * 0.72, height * 0.42)} r={width * 0.40} colors={['rgba(124,92,255,0.50)', 'rgba(124,92,255,0)']} />
        </Circle>
        <Circle cx={x3} cy={y3} r={width * 0.34}>
          <RadialGradient c={vec(width * 0.5, height * 0.78)} r={width * 0.34} colors={['rgba(56,213,196,0.34)', 'rgba(56,213,196,0)']} />
        </Circle>
      </Group>
      <Rect x={0} y={height * 0.62} width={width} height={height * 0.38} opacity={breath}>
        <LinearGradient start={vec(0, height * 0.62)} end={vec(0, height)} colors={['rgba(124,92,255,0.00)', 'rgba(124,92,255,0.22)']} />
      </Rect>
    </Canvas>
  )
})

/** 卡拉 OK 式歌词行：底层暗字撑开宽度，上层亮字按进度裁剪 */
const KaraokeLine = memo(({ text, ratio, subText }: { text: string, ratio: number, subText?: string }) => {
  const [lineWidth, setLineWidth] = useState(0)
  return (
    <View style={styles.karaokeWrap}>
      <View
        style={styles.karaokeInner}
        onLayout={(e) => { setLineWidth(e.nativeEvent.layout.width) }}
      >
        <Text style={styles.karaokeIdle} numberOfLines={1}>{text}</Text>
        <Text style={styles.karaokeIdleSub} numberOfLines={1}>{subText || ' '}</Text>
      </View>
      <View style={[styles.karaokeMask, { width: lineWidth * clamp01(ratio) }]}>
        <View style={{ width: lineWidth }}>
          <Text style={styles.karaokeActive} numberOfLines={1}>{text}</Text>
          <Text style={styles.karaokeActiveSub} numberOfLines={1}>{subText || ' '}</Text>
        </View>
      </View>
    </View>
  )
})

const IdleLine = memo(({ text }: { text: string }) => {
  if (!text) return null
  return <Text style={styles.idleLine} numberOfLines={1}>{text}</Text>
})

export default memo(({ componentId }: { componentId: string }) => {
  const winSize = useWindowSize()
  const musicInfo = usePlayerMusicInfo()
  const isPlay = useIsPlay()
  const progress = useProgress()
  const lines = useLrcSet()
  const lrcInfo = useLrcPlay()

  const handleBack = useCallback(() => { pop(componentId) }, [componentId])

  const current = lines[lrcInfo.line]
  const prevLines = useMemo(() => {
    const out: string[] = []
    for (let i = lrcInfo.line - 2; i < lrcInfo.line; i++) {
      if (i >= 0) out.push(lines[i]?.text ?? '')
    }
    return out
  }, [lines, lrcInfo.line])
  const nextLines = useMemo(() => {
    const out: string[] = []
    for (let i = lrcInfo.line + 1; i <= lrcInfo.line + 2; i++) {
      if (i < lines.length) out.push(lines[i]?.text ?? '')
    }
    return out
  }, [lines, lrcInfo.line])

  const ratio = useMemo(() => {
    if (!current) return 0
    const start = current.time
    const next = lines[lrcInfo.line + 1]?.time
    const span = Math.max((next ?? start + 4000) - start, 600)
    // progress.nowPlayTime 单位为秒，LRC 时间戳为毫秒
    return clamp01((progress.nowPlayTime * 1000 - start) / span)
  }, [current, lines, lrcInfo.line, progress.nowPlayTime])

  const subText = (current?.extendedLyrics ?? []).find(t => !!t) ?? ''

  const progressRatio = progress.maxPlayTime > 0 ? clamp01(progress.nowPlayTime / progress.maxPlayTime) : 0

  return (
    <View style={styles.container}>
      <AuroraBackdrop width={winSize.width} height={winSize.height} />

      <View style={styles.header}>
        <TouchableOpacity style={styles.headerBtn} onPress={handleBack} activeOpacity={0.6}>
          <Icon name="chevron-left" color="#FFFFFF" size={22} />
        </TouchableOpacity>
        <View style={styles.headerInfo}>
          <Text style={styles.songName} numberOfLines={1}>{musicInfo.name}</Text>
          <Text style={styles.singerName} numberOfLines={1}>{musicInfo.singer}</Text>
        </View>
      </View>

      <View style={styles.lyricArea} pointerEvents="none">
        {prevLines.map((text, i) => <IdleLine key={`p${i}`} text={text} />)}
        {current
          ? <KaraokeLine text={current.text} subText={subText} ratio={ratio} />
          : <Text style={styles.emptyTip}>暂无歌词</Text>
        }
        {nextLines.map((text, i) => <IdleLine key={`n${i}`} text={text} />)}
      </View>

      <View style={styles.footer}>
        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${progressRatio * 100}%` }]} />
        </View>
        <View style={styles.timeRow}>
          <Text style={styles.timeText}>{formatTime(progress.nowPlayTime)}</Text>
          <Text style={styles.timeText}>{formatTime(progress.maxPlayTime)}</Text>
        </View>
        <View style={styles.controlRow}>
          <TouchableOpacity style={styles.ctrlBtn} onPress={() => { void playPrev() }} activeOpacity={0.6}>
            <Icon name="prevMusic" color="#FFFFFF" size={24} />
          </TouchableOpacity>
          <TouchableOpacity style={styles.playBtn} onPress={togglePlay} activeOpacity={0.7}>
            <Icon name={isPlay ? 'pause' : 'play'} color="#FFFFFF" size={30} />
          </TouchableOpacity>
          <TouchableOpacity style={styles.ctrlBtn} onPress={() => { void playNext() }} activeOpacity={0.6}>
            <Icon name="nextMusic" color="#FFFFFF" size={24} />
          </TouchableOpacity>
        </View>
      </View>
    </View>
  )
})

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#05070D',
  },
  header: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingTop: 18,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerBtn: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerInfo: {
    flex: 1,
    marginLeft: 4,
  },
  songName: {
    color: '#FFFFFF',
    fontSize: setSpText(16),
    fontWeight: '600',
  },
  singerName: {
    color: 'rgba(255,255,255,0.62)',
    fontSize: setSpText(12),
    marginTop: 2,
  },
  lyricArea: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 28,
    paddingTop: 60,
    paddingBottom: 150,
  },
  karaokeWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 10,
    width: '100%',
  },
  karaokeInner: {
    alignItems: 'center',
  },
  karaokeMask: {
    // 不要再设 left/right：两者与动态 width 同时存在时 mask 从容器左缘起算，
    // 亮字整体比暗字左移一个大字身位，屏幕上表现为「两行重复大字」，这里交给父级 alignItems 居中。
    position: 'absolute',
    top: 0,
    bottom: 0,
    overflow: 'hidden',
    alignItems: 'flex-start',
  },
  karaokeIdle: {
    color: 'rgba(255,255,255,0.34)',
    fontSize: setSpText(24),
    fontWeight: '600',
    textAlign: 'center',
  },
  karaokeActive: {
    color: '#8FB6FF',
    fontSize: setSpText(24),
    fontWeight: '600',
    textAlign: 'center',
  },
  karaokeIdleSub: {
    color: 'rgba(255,255,255,0.22)',
    fontSize: setSpText(13),
    marginTop: 4,
    textAlign: 'center',
  },
  karaokeActiveSub: {
    color: 'rgba(143,182,255,0.72)',
    fontSize: setSpText(13),
    marginTop: 4,
    textAlign: 'center',
  },
  idleLine: {
    color: 'rgba(255,255,255,0.28)',
    fontSize: setSpText(16),
    marginVertical: 6,
    textAlign: 'center',
  },
  emptyTip: {
    color: 'rgba(255,255,255,0.5)',
    fontSize: setSpText(16),
  },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 26,
    paddingBottom: 22,
  },
  progressTrack: {
    height: 3,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.18)',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#8FB6FF',
  },
  timeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  timeText: {
    color: 'rgba(255,255,255,0.55)',
    fontSize: setSpText(11),
  },
  controlRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 12,
  },
  ctrlBtn: {
    width: 56,
    height: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  playBtn: {
    width: 64,
    height: 64,
    borderRadius: 32,
    marginHorizontal: 22,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(143,182,255,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(143,182,255,0.45)',
  },
})