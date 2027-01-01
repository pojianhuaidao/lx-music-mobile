import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AppState, TouchableOpacity, View, type LayoutChangeEvent } from 'react-native'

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
    active: colors.brand,
    activeSub: colors.brandAlt,
    inactive: colors.onPlay,
    inactiveSub: colors.onPlaySub,
  }), [colors.brand, colors.brandAlt, colors.onPlay, colors.onPlaySub])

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

  // 封面尺寸完全依据正文区实测尺寸推导：先保证不溢出，再决定大小
  const coverSize = useMemo(() => {
    const baseW = bodySize.width || winSize.width * 0.8
    const baseH = bodySize.height || Math.max(winSize.height - statusBarHeight - HEADER_HEIGHT - 110, 140)
    let size: number
    if (isHorizontal) {
      // 车机横屏画布极宽，旧值只取到 0.28 屏宽，封面缩在中间像个小图标；放大到 0.34 并吃掉更多正文高
      size = centered
        ? Math.min(baseH * 0.72, baseW * 0.34)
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
          <View style={[styles.glowLarge, { backgroundColor: colors.brand }]} />
          <View style={[styles.glowSmall, { backgroundColor: colors.spot }]} />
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
    glowLarge: {
      position: 'absolute',
      top: -180,
      left: -120,
      width: 420,
      height: 420,
      borderRadius: 210,
      opacity: 0.12,
    },
    glowSmall: {
      position: 'absolute',
      right: -90,
      bottom: -150,
      width: 320,
      height: 320,
      borderRadius: 160,
      opacity: 0.09,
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
    },
    footer: {
      paddingTop: 6,
      paddingBottom: 2,
    },
    controlWrap: {
      marginTop: 10,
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