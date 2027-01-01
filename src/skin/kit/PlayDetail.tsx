import { memo, useEffect, useMemo, useRef } from 'react'
import { AppState, TouchableOpacity, View } from 'react-native'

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
import { COMPONENT_IDS, HEADER_HEIGHT as RAW_HEADER_HEIGHT, NAV_SHEAR_NATIVE_IDS } from '@/config/constant'
import { usePlayerMusicInfo, useProgress } from '@/store/player/hook'
import { useStatusbarHeight } from '@/store/common/hook'
import { useWindowSize } from '@/utils/hooks'
import { screenkeepAwake, screenUnkeepAwake } from '@/utils/nativeModules/utils'
import commonState, { type InitState as CommonState } from '@/store/common/state'
import { scaleSizeH, scaleSizeW } from '@/utils/pixelRatio'
import { createStyle } from '@/utils/tools'
import { COMPACT_HEIGHT, COMPACT_WIDTH } from '@/utils/windowBreakpoints'

import PlayControls from './PlayControls'
import PlayProgress from './PlayProgress'
import PlayListPopup, { type KitPlayListPopupType } from './PlayListPopup'
import { useKit, type KitEnv } from './env'
import type { ThemeSeed } from '../themes/seeds'

const V_HEADER_HEIGHT = scaleSizeH(RAW_HEADER_HEIGHT)
const FOOTER_HEIGHT = scaleSizeH(92)
const H_HEADER_HEIGHT = 46

interface DetailProps {
  seed: ThemeSeed
  componentId: string
  orientation: 'horizontal' | 'vertical'
}

/**
 * 主题播放详情页
 *
 * 两种版式由主题的 layout.detail 决定，而不是只换颜色：
 * - side：左封面右歌词的左右分栏，控制区左对齐；
 * - centered：封面居中偏上、歌词铺满、控件与胶囊进度居中，播放键更大更圆。
 * 歌词始终复用洛雪原生 Lyric（自动跟随、手动浏览恢复逻辑不变），仅覆盖配色；
 * 播放器内核、播放状态、常亮逻辑完全复用，不做任何改动。
 */
const PlayDetailFrame = memo(({ seed, componentId, orientation }: DetailProps) => {
  const env = useKit(seed)
  const { colors, layout } = env
  const centered = layout.detail === 'centered'
  const isHorizontal = orientation === 'horizontal'
  const statusBarHeight = useStatusbarHeight()
  const winSize = useWindowSize()
  const musicInfo = usePlayerMusicInfo()
  const progress = useProgress()
  const settingPopupRef = useRef<SettingPopupType>(null)
  const playListPopupRef = useRef<KitPlayListPopupType>(null)

  const isCompact = winSize.width < COMPACT_WIDTH || winSize.height < COMPACT_HEIGHT
  const styles = useMemo(
    () => createStyles(env, isHorizontal, centered, isCompact),
    [env, isHorizontal, centered, isCompact],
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

  // 封面尺寸随窗口实时重算：超宽横屏与矮竖窗下都不溢出、也不把歌词挤到不可读
  const coverSize = useMemo(() => {
    if (isHorizontal) {
      const availHeight = Math.max(winSize.height - statusBarHeight - H_HEADER_HEIGHT - 108, 120)
      const availWidth = winSize.width * (centered ? 0.26 : 0.34)
      return Math.max(Math.floor(Math.min(availWidth, availHeight * (centered ? 0.72 : 0.94))), 90)
    }
    const availHeight = Math.max(winSize.height - statusBarHeight - V_HEADER_HEIGHT - FOOTER_HEIGHT, 160)
    const availWidth = winSize.width * (centered ? 0.62 : 0.42)
    return Math.max(Math.floor(Math.min(availWidth, availHeight * (centered ? 0.5 : 0.38))), 96)
  }, [isHorizontal, centered, winSize.width, winSize.height, statusBarHeight])

  const header = (
    <View
      style={styles.header}
      nativeID={isHorizontal ? undefined : NAV_SHEAR_NATIVE_IDS.playDetail_header}
    >
      <TouchableOpacity activeOpacity={0.7} onPress={back} style={styles.headerBtn}>
        <Icon name={env.icons.back} size={20} color={colors.onPlay} />
      </TouchableOpacity>
      <View style={styles.headerInfo}>
        <Text size={16} numberOfLines={1} color={colors.onPlay} style={styles.headerName}>
          {musicInfo.name || '暂无播放'}
        </Text>
        <Text size={11} numberOfLines={1} color={colors.onPlaySub}>
          {musicInfo.singer || seed.name}
        </Text>
      </View>
      <TouchableOpacity activeOpacity={0.7} onPress={() => { playListPopupRef.current?.show() }} style={styles.headerBtn}>
        <Icon name={env.icons.list} size={18} color={colors.onPlaySub} />
      </TouchableOpacity>
      <TouchableOpacity activeOpacity={0.7} onPress={() => { settingPopupRef.current?.show() }} style={styles.headerBtn}>
        <Icon name={env.icons.setting} size={18} color={colors.onPlaySub} />
      </TouchableOpacity>
    </View>
  )

  const cover = (
    <View style={centered ? styles.coverWrapCentered : styles.coverWrap}>
      <View
        style={{
          ...styles.coverCard,
          width: coverSize,
          height: coverSize,
          borderRadius: centered ? Math.round(coverSize / 2) : env.radius,
        }}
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
      style={centered ? styles.footerCentered : styles.footer}
      nativeID={isHorizontal ? undefined : NAV_SHEAR_NATIVE_IDS.playDetail_player}
    >
      <PlayProgress
        env={env}
        progress={progress.progress}
        duration={progress.maxPlayTime}
        nowPlayTimeStr={progress.nowPlayTimeStr}
        maxPlayTimeStr={progress.maxPlayTimeStr}
        trackHeight={isCompact ? 3 : 4}
        showTime={!centered}
      />
      <View style={styles.controlWrap}>
        <PlayControls
          env={env}
          compact={isCompact}
          onOpenPlayList={() => { playListPopupRef.current?.show() }}
        />
      </View>
    </View>
  )

  const body = isHorizontal
    ? (
      <View style={centered ? styles.bodyCentered : styles.body}>
        {cover}
        <View style={styles.lyricWrap}>
          <HorizontalLyric lineColors={lyricColors} />
        </View>
      </View>
      )
    : centered
      ? (
        <>
          {cover}
          <View style={styles.lyricWrap}>
            <VerticalLyric lineColors={lyricColors} />
          </View>
        </>
        )
      : (
        <View style={styles.bodyInline}>
          {cover}
          <View style={styles.lyricInline}>
            <VerticalLyric lineColors={lyricColors} />
          </View>
        </View>
        )

  return (
    <PageContent>
      <StatusBar />
      <View
        style={{
          ...styles.container,
          paddingTop: statusBarHeight,
          paddingHorizontal: scaleSizeW(env.gutter),
        }}
      >
        {header}
        {body}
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

const createStyles = (
  env: KitEnv,
  isHorizontal: boolean,
  centered: boolean,
  isCompact: boolean,
) => {
  const { colors, radius } = env
  return createStyle({
    container: {
      flex: 1,
      backgroundColor: colors.playBg,
      paddingBottom: scaleSizeH(centered ? 12 : 10),
    },
    header: {
      height: isHorizontal ? H_HEADER_HEIGHT : V_HEADER_HEIGHT,
      flexDirection: 'row',
      alignItems: 'center',
    },
    headerBtn: {
      width: 34,
      height: 34,
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerInfo: {
      flex: 1,
      justifyContent: 'center',
      paddingHorizontal: 6,
    },
    headerName: {
      fontWeight: 'bold',
    },
    body: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
    },
    bodyCentered: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    bodyInline: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
    },
    coverWrap: {
      alignItems: 'center',
      justifyContent: 'center',
    },
    coverWrapCentered: {
      alignItems: 'center',
      justifyContent: 'center',
      paddingTop: scaleSizeH(6),
      paddingBottom: scaleSizeH(8),
    },
    coverCard: {
      backgroundColor: colors.card,
      overflow: 'hidden',
    },
    cover: {
      width: '100%',
      height: '100%',
    },
    lyricWrap: {
      flex: 1,
      alignSelf: 'stretch',
    },
    lyricInline: {
      flex: 1,
      alignSelf: 'stretch',
      marginLeft: scaleSizeW(12),
    },
    footer: {
      paddingHorizontal: scaleSizeW(4),
      paddingTop: isHorizontal ? 0 : scaleSizeH(4),
    },
    footerCentered: {
      paddingHorizontal: scaleSizeW(centered ? 28 : 4),
      alignItems: 'center',
      paddingTop: scaleSizeH(2),
    },
    controlWrap: {
      marginTop: scaleSizeH(isCompact ? 4 : 6),
      alignItems: 'center',
      alignSelf: 'stretch',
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