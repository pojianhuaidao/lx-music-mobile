import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AppState, TouchableOpacity, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native'

import Image from '@/components/common/Image'
import Text from '@/components/common/Text'
import { Icon } from '@/components/common/Icon'
import PageContent from '@/components/PageContent'
import StatusBar from '@/components/common/StatusBar'
import HorizontalLyric from '@/screens/PlayDetail/Horizontal/Lyric'
import VerticalLyric, { type LyricColorOverride } from '@/screens/PlayDetail/Vertical/Lyric'
import SettingPopup, { type SettingPopupType } from '@/screens/PlayDetail/components/SettingPopup'

import { pop } from '@/navigation'
import { setComponentId } from '@/core/common'
import { COMPONENT_IDS, NAV_SHEAR_NATIVE_IDS } from '@/config/constant'
import { usePlayerMusicInfo, useProgress } from '@/store/player/hook'
import { useStatusbarHeight } from '@/store/common/hook'
import { screenkeepAwake, screenUnkeepAwake } from '@/utils/nativeModules/utils'
import commonState, { type InitState as CommonState } from '@/store/common/state'
import { createStyle } from '@/utils/tools'

import PlayControls from './PlayControls'
import PlayProgress from './PlayProgress'
import PlayListPopup, { type KitPlayListPopupType } from './PlayListPopup'
import { useKit, useWindowDp, type KitEnv } from './env'
import type { ThemeSeed } from '../themes/seeds'

/** 顶部信息栏高度：按 dp 固定，避免低矮横屏被 scale 放大挤占正文 */
const HEADER_HEIGHT = 54
/** 信息栏两侧操作按钮直径 */
const HEADER_BTN = 34
/** 封面与歌词之间的最小间距 */
const COVER_GAP = 24
/** 歌词区与底部 footer 之间的安全间距：任何版式下歌词末行都不被进度条/控件压线 */
const LYRIC_SAFE_GAP = 12
/**
 * footer 底部呼吸空间的净增幅（dp）
 *
 * footer 一旦长高，正文区实测高度就等量变小，而封面尺寸是由正文区高度推导出来的，
 * 所以这 10dp 必须从封面推导里补回来（见 coverSize 的 baseH），否则封面会跟着缩水。
 * 数值与 createStyles 里 footer paddingTop(+4)/paddingBottom(+4)/controlWrap marginTop(+2) 之和一致。
 */
const FOOTER_GROWTH = 10

type GlowProps = {
  color: string
  size: number
  opacity: number
  style?: StyleProp<ViewStyle>
}

/**
 * 背景光斑：多层同心圆模拟径向渐隐
 *
 * 单层纯色圆在车机深色底上会露出明显硬边，看着像一块脏色块；
 * 尺寸也不走 createStyle，避免被 scaleSizeW/H 按字号倍率再放大到半屏。
 */
const Glow = memo(function Glow({ color, size, opacity, style }: GlowProps) {
  const layers = [
    { ratio: 1, weight: 0.1 },
    { ratio: 0.84, weight: 0.2 },
    { ratio: 0.68, weight: 0.26 },
    { ratio: 0.52, weight: 0.34 },
    { ratio: 0.36, weight: 0.46 },
  ]
  return (
    <View pointerEvents="none" style={[{ position: 'absolute', width: size, height: size }, style]}>
      {layers.map(({ ratio, weight }) => {
        const d = Math.round(size * ratio)
        return (
          <View
            key={ratio}
            style={{
              position: 'absolute',
              left: (size - d) / 2,
              top: (size - d) / 2,
              width: d,
              height: d,
              borderRadius: d / 2,
              backgroundColor: color,
              opacity: opacity * weight,
            }}
          />
        )
      })}
    </View>
  )
})

/**
 * 把十六进制色向白色提亮
 *
 * 歌词行用卡拉OK双色填充，未播放段会把主色压到约一半亮度，
 * 车机深色底上当前行几乎读不出来，所以先按比例提亮再交给歌词组件。
 */
const lighten = (hex: string, amount: number) => {
  const m = /^#([0-9a-fA-F]{6})$/.exec(hex)
  if (!m) return hex
  const n = parseInt(m[1], 16)
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(c => Math.round(c + (255 - c) * amount))
  return `#${ch.map(c => c.toString(16).padStart(2, '0')).join('')}`
}

/**
 * 按相对亮度兜底
 *
 * 品牌色本身偏暗的主题（苔原的苔绿、绯夜的冷红）提亮后仍然压不住深色底，
 * 卡拉OK未播放段还会再压一半亮度，实测最亮像素只有 60~90，等于读不出来。
 * 这里给歌词色加一道亮度下限，不够就继续向白色混合，保证任何主题都可读。
 */
const ensureLuma = (hex: string, minLuma: number) => {
  const m = /^#([0-9a-fA-F]{6})$/.exec(hex)
  if (!m) return hex
  const n = parseInt(m[1], 16)
  const src = [(n >> 16) & 255, (n >> 8) & 255, n & 255]
  const luma = (rgb: number[]) => (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255
  if (luma(src) >= minLuma) return hex
  let cur = src
  for (let k = 0.05; k <= 1 && luma(cur) < minLuma; k += 0.05) {
    cur = src.map(c => Math.round(c + (255 - c) * k))
  }
  return `#${cur.map(c => c.toString(16).padStart(2, '0')).join('')}`
}

interface DetailProps {
  seed: ThemeSeed
  componentId: string
  orientation: 'horizontal' | 'vertical'
}

/**
 * 主题播放详情页
 *
 * 版式由主题 layout.detail 决定（side 左右分栏 / centered 居中大封面），
 * 但所有主题共用同一套「信息栏 + 舞台 + 进度 + 控制」骨架：
 * - 封面尺寸来自正文区 onLayout 实测值，任何窗口比例下都不会溢出、不会盖住信息栏；
 * - 舞台背景有品牌色光斑，避免大片纯色显得像拼色板；
 * - 控制行按固定 dp 间距居中聚拢，超宽横屏也不会被拉散。
 * 歌词始终复用洛雪原生 Lyric，播放内核、常亮逻辑不做任何改动。
 */
const PlayDetailFrame = memo(({ seed, componentId, orientation }: DetailProps) => {
  const env = useKit(seed)
  const { colors, layout } = env
  const centered = layout.detail === 'centered'
  const isHorizontal = orientation === 'horizontal'
  const statusBarHeight = useStatusbarHeight()
  const winSize = useWindowDp()
  const musicInfo = usePlayerMusicInfo()
  const progress = useProgress()
  const settingPopupRef = useRef<SettingPopupType>(null)
  const playListPopupRef = useRef<KitPlayListPopupType>(null)

  const [bodySize, setBodySize] = useState({ width: 0, height: 0 })
  const handleBodyLayout = useCallback((e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout
    setBodySize(prev => (
      Math.abs(prev.width - width) < 1 && Math.abs(prev.height - height) < 1
        ? prev
        : { width, height }
    ))
  }, [])

  const styles = useMemo(
    () => createStyles(env, isHorizontal, centered),
    [env, isHorizontal, centered],
  )

  const lyricColors = useMemo<LyricColorOverride>(() => ({
    // 横屏字号更大、卡拉OK未完成段更明显，提亮幅度比竖屏再加一档；
    // 再过一道亮度下限，避免苔原/绯夜这类深品牌色的歌词压在深底上读不出来。
    // centered 版式歌词独占整块舞台、字号更大，卡拉OK未播放段会再压掉一半亮度，
    // 实测只到 85 左右（背景 16），因此这版式把主/副色再往白里多推一档。
    active: centered
      ? ensureLuma(lighten(colors.brand, isHorizontal ? 0.74 : 0.62), isHorizontal ? 0.94 : 0.86)
      : ensureLuma(lighten(colors.brand, isHorizontal ? 0.5 : 0.3), isHorizontal ? 0.76 : 0.68),
    activeSub: centered
      ? ensureLuma(lighten(colors.brandAlt, isHorizontal ? 0.8 : 0.68), isHorizontal ? 0.9 : 0.82)
      : ensureLuma(lighten(colors.brandAlt, isHorizontal ? 0.45 : 0.25), isHorizontal ? 0.68 : 0.6),
    inactive: colors.onPlay,
    // 非当前行：原版 0.6 的不透明度叠在深色舞台上偏暗，译文色自带 0.7 alpha 再乘 0.6
    // 只剩 0.42，实测几乎读不出来。这里把整体不透明度提到 0.66、译文色改用近实白，
    // 主/副行的有效不透明度变成约 0.66 / 0.51，在 #05070D 级别的深底上清晰可读，
    // 但仍明显低于当前行那条满不透明的高亮主色。
    inactiveSub: 'rgba(255,255,255,0.78)',
    inactiveOpacity: 0.66,
  }), [colors.brand, colors.brandAlt, colors.onPlay, isHorizontal, centered])

  useEffect(() => {
    setComponentId(COMPONENT_IDS.playDetail, componentId)
    screenkeepAwake()
    const appstateListener = AppState.addEventListener('change', (state) => {
      switch (state) {
        case 'active':
          if (!commonState.componentIds.comment) screenkeepAwake()
          break
        case 'background':
          screenUnkeepAwake()
          break
      }
    })

    const handleComponentIdsChange = (ids: CommonState['componentIds']) => {
      if (ids.comment) screenUnkeepAwake()
      else if (AppState.currentState == 'active') screenkeepAwake()
    }

    global.state_event.on('componentIdsUpdated', handleComponentIdsChange)

    return () => {
      global.state_event.off('componentIdsUpdated', handleComponentIdsChange)
      appstateListener.remove()
      screenUnkeepAwake()
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const back = () => {
    const id = commonState.componentIds.playDetail
    if (id) void pop(id)
  }

  // 光斑尺寸按视口短边限幅：车机横屏屏宽 1700dp 量级，跟着 scale 放大后一个圆能到半屏
  const glowSize = useMemo(() => {
    const base = Math.min(winSize.width || 360, winSize.height || 640)
    return {
      large: Math.round(Math.max(200, Math.min(base * 0.72, 360))),
      small: Math.round(Math.max(160, Math.min(base * 0.56, 300))),
    }
  }, [winSize.width, winSize.height])

  // 封面尺寸完全依据正文区实测尺寸推导：先保证不溢出，再决定大小
  const coverSize = useMemo(() => {
    const baseW = bodySize.width || winSize.width * 0.8
    // footer 增高的部分加回来：正文实测高度比改前小 FOOTER_GROWTH，
    // 补回后 baseH 与改前一致，封面尺寸不随 footer 变化而缩水
    const rawH = bodySize.height || Math.max(winSize.height - statusBarHeight - HEADER_HEIGHT - 110, 140)
    const baseH = rawH + FOOTER_GROWTH
    let size: number
    if (isHorizontal) {
      // 车机横屏画布极宽，旧值只取到 0.28 屏宽，封面缩在中间像个小图标；放大到 0.34 并吃掉更多正文高
      size = centered
        ? Math.min(baseH * 0.62, baseW * 0.32)
        : Math.min(baseH * 0.9, baseW * 0.33)
    } else {
      size = centered
        ? Math.min(baseH * 0.46, baseW * 0.6)
        : Math.min(baseH - 16, baseW * 0.4)
    }
    return Math.max(76, Math.floor(size))
  }, [bodySize.width, bodySize.height, isHorizontal, centered, winSize.width, winSize.height, statusBarHeight])

  const coverRadius = centered ? Math.round(coverSize / 2) : Math.min(env.radius + 4, 20)

  const header = (
    <View
      style={styles.header}
      nativeID={isHorizontal ? undefined : NAV_SHEAR_NATIVE_IDS.playDetail_header}
    >
      <TouchableOpacity activeOpacity={0.7} onPress={back} style={styles.headerBtn}>
        <Icon name={env.icons.back} size={19} color={colors.onPlay} />
      </TouchableOpacity>
      <View style={styles.headerInfo}>
        <Text size={15} numberOfLines={1} color={colors.onPlay} style={styles.headerName}>
          {musicInfo.name || '暂无播放'}
        </Text>
        <Text size={10} numberOfLines={1} color={colors.onPlaySub} style={styles.headerSinger}>
          {musicInfo.singer || seed.name}
        </Text>
      </View>
      <TouchableOpacity activeOpacity={0.7} onPress={() => { playListPopupRef.current?.show() }} style={styles.headerBtn}>
        <Icon name={env.icons.list} size={17} color={colors.onPlaySub} />
      </TouchableOpacity>
      <TouchableOpacity activeOpacity={0.7} onPress={() => { settingPopupRef.current?.show() }} style={styles.headerBtn}>
        <Icon name={env.icons.setting} size={17} color={colors.onPlaySub} />
      </TouchableOpacity>
    </View>
  )

  const cover = (
    <View
      style={[
        styles.coverWrap,
        centered ? styles.coverWrapCentered : null,
        { width: coverSize, height: coverSize, marginRight: centered || !isHorizontal ? 0 : COVER_GAP },
      ]}
    >
      <View
        style={[
          styles.coverGlow,
          {
            borderRadius: coverRadius + 10,
            backgroundColor: colors.brand,
          },
        ]}
      />
      <View
        style={[
          styles.coverCard,
          {
            width: coverSize,
            height: coverSize,
            borderRadius: coverRadius,
            borderColor: colors.divider,
          },
        ]}
      >
        <Image
          url={musicInfo.pic}
          nativeID={NAV_SHEAR_NATIVE_IDS.playDetail_pic}
          style={styles.cover}
        />
      </View>
    </View>
  )

  const footer = (
    <View
      style={styles.footer}
      nativeID={isHorizontal ? undefined : NAV_SHEAR_NATIVE_IDS.playDetail_player}
    >
      <PlayProgress
        env={env}
        progress={progress.progress}
        duration={progress.maxPlayTime}
        nowPlayTimeStr={progress.nowPlayTimeStr}
        maxPlayTimeStr={progress.maxPlayTimeStr}
        trackHeight={4}
        showTime
      />
      <View style={styles.controlWrap}>
        <PlayControls
          env={env}
          onOpenPlayList={() => { playListPopupRef.current?.show() }}
        />
      </View>
    </View>
  )

  const lyricBlock = (
    <View style={styles.lyricWrap}>
      {
        isHorizontal
          ? <HorizontalLyric lineColors={lyricColors} />
          : <VerticalLyric lineColors={lyricColors} />
      }
    </View>
  )

  return (
    <PageContent>
      <StatusBar />
      <View style={[styles.container, { paddingTop: statusBarHeight }]}>
        <View pointerEvents="none" style={styles.atmosphere}>
          <Glow
            color={colors.brand}
            size={glowSize.large}
            opacity={0.12}
            style={{ top: -Math.round(glowSize.large * 0.52), left: -Math.round(glowSize.large * 0.34) }}
          />
          <Glow
            color={colors.spot}
            size={glowSize.small}
            opacity={0.1}
            style={{ bottom: -Math.round(glowSize.small * 0.54), right: -Math.round(glowSize.small * 0.36) }}
          />
        </View>
        {header}
        <View
          style={[styles.body, centered ? styles.bodyCentered : styles.bodySide]}
          onLayout={handleBodyLayout}
        >
          {cover}
          {lyricBlock}
        </View>
        {footer}
      </View>
      <SettingPopup
        ref={settingPopupRef}
        position={isHorizontal ? 'right' : 'bottom'}
        direction={isHorizontal ? 'horizontal' : 'vertical'}
      />
      <PlayListPopup env={env} ref={playListPopupRef} position={isHorizontal ? 'right' : 'bottom'} />
    </PageContent>
  )
})

const createStyles = (env: KitEnv, isHorizontal: boolean, centered: boolean) => {
  const { colors } = env
  return createStyle({
    container: {
      flex: 1,
      backgroundColor: colors.playBg,
      paddingHorizontal: 20,
      paddingBottom: 10,
      overflow: 'hidden',
    },
    atmosphere: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      overflow: 'hidden',
    },
    header: {
      height: HEADER_HEIGHT,
      flexDirection: 'row',
      alignItems: 'center',
      // 信息栏必须压住正文：正文里溢出的封面不能盖住歌名与返回键
      zIndex: 5,
      backgroundColor: 'transparent',
    },
    headerBtn: {
      width: HEADER_BTN,
      height: HEADER_BTN,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: HEADER_BTN / 2,
      backgroundColor: 'rgba(255,255,255,0.08)',
      marginLeft: 8,
    },
    headerInfo: {
      flex: 1,
      justifyContent: 'center',
      paddingHorizontal: 12,
    },
    headerName: {
      fontWeight: '700',
    },
    headerSinger: {
      marginTop: 1,
    },
    body: {
      flex: 1,
      overflow: 'hidden',
    },
    bodySide: {
      flexDirection: isHorizontal ? 'row' : 'row',
      alignItems: 'center',
    },
    bodyCentered: {
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      // 居中版式封面容易顶到信息栏，正文整体往下让一点
      paddingTop: isHorizontal ? 10 : 0,
    },
    coverWrap: {
      alignItems: 'center',
      justifyContent: 'center',
    },
    coverWrapCentered: {
      marginBottom: 10,
    },
    coverGlow: {
      position: 'absolute',
      top: -6,
      left: -6,
      right: -6,
      bottom: -6,
      opacity: 0.22,
    },
    coverCard: {
      overflow: 'hidden',
      borderWidth: 1,
      backgroundColor: colors.card,
    },
    cover: {
      width: '100%',
      height: '100%',
    },
    lyricWrap: {
      flex: 1,
      alignSelf: 'stretch',
      paddingHorizontal: isHorizontal ? 16 : 0,
      paddingLeft: centered || !isHorizontal ? (isHorizontal ? 0 : 0) : 18,
      // 歌词列表在正文区底缘被裁切，间距为 0 时裁切线正好落在进度条上，
      // 末行就成了「被横线切断 + 下方露出半行」。这里所有版式统一留出安全间距
      //（centered 横屏原有 14dp 的量级，改由 LYRIC_SAFE_GAP 统一给足）。
      paddingBottom: LYRIC_SAFE_GAP,
    },
    footer: {
      // 播放栏原来被收得过窄，控件贴着底边；这里把上下呼吸空间放开一档
      //（paddingTop 6→10、paddingBottom 2→6、controlWrap marginTop 10→12，合计 +10dp），
      // 多出来的高度由 coverSize 里的 FOOTER_GROWTH 补偿，封面尺寸不受影响。
      paddingTop: 10,
      paddingBottom: 6,
    },
    controlWrap: {
      marginTop: 12,
      alignItems: 'center',
    },
  })
}

/** 横屏播放页 */
export const KitPlayDetailHorizontal = ({ seed, componentId }: { seed: ThemeSeed, componentId: string }) => (
  <PlayDetailFrame seed={seed} componentId={componentId} orientation="horizontal" />
)

/** 竖屏播放页 */
export const KitPlayDetailVertical = ({ seed, componentId }: { seed: ThemeSeed, componentId: string }) => (
  <PlayDetailFrame seed={seed} componentId={componentId} orientation="vertical" />
)

export default PlayDetailFrame