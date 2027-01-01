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
const BAR_PAD_H = 18

/**
 * 放大策略（本轮需求）
 *
 * 播放条与控件整体放大到原版的 2 倍，条高同步抬高，控件全部由条高派生，
 * 保证「按钮外框 + 上下留白 ≤ 条高」，任何倍率下都不出现裁切。
 * - 下限 BAR_SCALE_MIN：绝不低于原版 58dp；
 * - 横屏目标 2.0 倍，竖屏允许到 2.2 倍；
 * - 实际倍率再受窗宽/窗高预算约束，空间不足时取可容纳的最大值，不做 2 倍强塞。
 */
/** 目标放大倍率（横屏） */
const BAR_SCALE_TARGET = 2
/** 目标放大倍率上限（竖屏） */
const BAR_SCALE_MAX_PORTRAIT = 2.2
/** 倍率下限：原版大小 */
const BAR_SCALE_MIN = 1
/** 条高最多占窗高比例，避免条高把内容区吃光 */
const BAR_MAX_HEIGHT_RATIO = 0.34
/** 歌名区最小可读宽度（窄窗底线，约 3 个中文字），参与窗宽预算 */
const BAR_MIN_TEXT_W = 56
/** 基准倍率 1 时，居中控制组的半宽（side + play/2 + gap）：左侧信息区必须给它让位 */
const BAR_CTRL_HALF_BASE = BAR_SIDE_BTN + BAR_MAIN_BTN / 2 + BAR_GAP
/** 基准倍率 1 时，半屏内「封面 + 两个间距 + 控制组半宽」的占位 */
const BAR_ROW_BASE_W = BAR_COVER + BAR_GAP * 2 + BAR_CTRL_HALF_BASE
/**
 * 窄窗（竖屏）不再渲染列表键
 *
 * 列表键的功能是进入播放页，而封面与歌名区本身已经绑定了同一个入口，属重复控件。
 * 竖屏窗口只有 600dp 上下，把这一段宽度整段还给歌名，才能在 2 倍放大下留住可读歌名。
 */
/** 基准倍率 1 时，窄窗整条内「封面 + 间距 + 控制组 + 信息区右间距」的占位（不含内衬与歌名） */
const BAR_ROW_BASE_W_PORTRAIT = BAR_COVER + BAR_GAP + (BAR_SIDE_BTN * 2 + BAR_MAIN_BTN + BAR_GAP * 2) + BAR_GAP * 2
/** 窄窗歌名区最小可读宽度（约 8 个中文字）：比宽窗更严，否则 2 倍放大后歌名会被压成省略号 */
const BAR_MIN_TEXT_W_PORTRAIT = 140

/**
 * 迷你播放条底色透明度
 *
 * 播放条常驻首页底部，不透明卡片底色等于把下面内容整条遮住；
 * 0.7 让底下背景透出来，同时保证歌名/歌手/图标与底色的对比度仍在可读区间。
 */
const BAR_BG_ALPHA = 0.7

/**
 * hex 转 rgba（仅本文件内部使用，不改公共模块）
 *
 * 主题色板只提供不透明 hex，这里就地换算成半透明底；
 * 主题允许自定义非 hex 色值（rgba/命名色），取不到时原样返回，避免渲染异常色。
 */
const toRgba = (color: string, alpha: number) => {
  const m = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.exec(color)
  if (!m) return color
  let hex = m[1]
  if (hex.length === 3) hex = hex.split('').map(c => c + c).join('')
  const n = parseInt(hex, 16)
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`
}

/**
 * 全部取固定 dp，不再走 scaleSizeH/scaleSizeW。
 *
 * scaleSizeH 的结果会再乘一次 global.lx.fontSize（应用内字号倍率），车机上字号开到 1.2 以上时，
 * 播放条被放大到 200dp 上下（实测 289px），把中部内容区整块吃掉。
 * 播放条是容器而不是文本，尺寸应当恒定：这里锚定洛雪原版手机版比例（条高约为原版的 2/3）。
 */
/**
 * 条高与控件尺寸全部由「条高」派生。
 *
 * 先按窗宽、窗高算出本窗口能容纳的最大倍率，再一次性把条高与各控件按同倍率放大，
 * 控件之间比例保持原样（主键 38/58、侧键 34/58、封面 40/58、间距 10/58、图标 18/58），
 * 因此放大后视觉比例与原版一致，且按钮外框 + 上下留白 ≤ 条高。
 */
const getBarMetrics = () => {
  const win = Dimensions.get('window')
  const winW = win.width
  const winH = win.height
  const isPortrait = winH > winW
  const targetScale = isPortrait ? BAR_SCALE_MAX_PORTRAIT : BAR_SCALE_TARGET

  // 悬浮形态左右各留 12，按最窄口径扣除，保证任何形态下歌名都不会顶到控制组
  // 窄窗再额外留 8dp 余量：浮动卡片左右各 12 的 margin 加上各控件取整误差，
  // 实测会把预算吃穿几 dp，表现为歌名被压成省略号，这里按最保守口径扣。
  const barW = winW - (isPortrait ? 32 : 24)
  // 窗宽预算：
  // - 横屏宽窗：控制组居中，左侧只占半屏，需要「内衬 + 封面 + 间距 + 歌名 + 间距 + 控制组半宽」
  // - 竖屏窄窗：控制组靠右紧排，整条可用，需要「内衬 + 封面 + 间距 + 歌名 + 间距 + 控制组」
  const widthCap = isPortrait
    ? (barW - BAR_PAD_H * 2 - BAR_MIN_TEXT_W_PORTRAIT) / BAR_ROW_BASE_W_PORTRAIT
    : (barW / 2 - BAR_PAD_H - BAR_MIN_TEXT_W) / BAR_ROW_BASE_W
  // 窗高预算：条高不得吃掉过多内容区
  const heightCap = (winH * BAR_MAX_HEIGHT_RATIO) / BAR_HEIGHT

  const scale = Math.max(BAR_SCALE_MIN, Math.min(targetScale, widthCap, heightCap))
  const barH = Math.round(BAR_HEIGHT * scale)
  const ratio = barH / BAR_HEIGHT
  const scaled = (base: number) => Math.round(base * ratio)

  const cover = scaled(BAR_COVER)
  const gap = scaled(BAR_GAP)
  const ctrlW = scaled(BAR_SIDE_BTN) * 2 + scaled(BAR_MAIN_BTN) + gap * 2

  // 信息区右侧让位：窄窗控制组改为同行静态占位（不再绝对定位叠加），只留一个间距；
  // 宽窗仍按居中控制组左沿让出
  const mainMarginRight = isPortrait
    ? gap * 2
    : Math.max(
      barW - BAR_PAD_H - Math.max(barW / 2 - ctrlW / 2 - gap, BAR_PAD_H + cover + gap),
      cover + gap,
    )

  return {
    barH,
    winW,
    isPortrait,
    mainMarginRight,
    cover: scaled(BAR_COVER),
    side: scaled(BAR_SIDE_BTN),
    play: scaled(BAR_MAIN_BTN),
    gap: scaled(BAR_GAP),
    icon: scaled(18),
    playIcon: scaled(22),
    list: scaled(BAR_SIDE_BTN),
    nameSize: Math.min(17, Math.max(9, scaled(9))),
    singerSize: Math.min(13, Math.max(7, scaled(7))),
    progressH: Math.max(2, scaled(2)),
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

  // 车机字号倍率会把 createStyle 里的 height/width 再放大一遍，播放条实测被撑到 123dp，
  // 直接把首页内容顶掉一截；这里全部改成内联固定 dp，让条高与图标恢复到设计值
  const barBox = {
    height: metrics.barH,
    paddingHorizontal: BAR_PAD_H,
    marginHorizontal: isFloat ? 12 : 0,
    marginBottom: isFloat ? 6 : 0,
  }
  const mainBox = { marginRight: metrics.mainMarginRight }
  const coverBox = { width: metrics.cover, height: metrics.cover }
  const sideBox = { width: metrics.side, height: metrics.side }
  const playBox = { width: metrics.play, height: metrics.play, marginHorizontal: metrics.gap }
  // 列表键只在宽窗（横屏）渲染，贴右边内衬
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
          <Text size={metrics.nameSize} color={colors.textPrimary} numberOfLines={1} style={styles.name}>
            {musicInfo.name || '暂无播放'}
          </Text>
          <Text size={metrics.singerSize} color={colors.textSecondary} numberOfLines={1} style={styles.singer}>
            {musicInfo.singer || title}
          </Text>
        </View>
      </TouchableOpacity>
      <View style={metrics.isPortrait ? styles.controlsInline : styles.controls} pointerEvents="box-none">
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
      {metrics.isPortrait
        ? null
        : (
          <TouchableOpacity activeOpacity={0.6} onPress={handleOpenDetail} style={[styles.listBtn, listBox]}>
            <Icon name={env.icons.list} size={metrics.icon} color={colors.textSecondary} />
          </TouchableOpacity>
        )}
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
  const padH = BAR_PAD_H
  // 整条底由不透明卡片色改为半透明，透出下层背景，不再压住其它内容；
  // 浮动形态再叠一层极淡的浅色描边，避免半透明后边界糊掉、失去层次。
  const barBg = toRgba(colors.card, BAR_BG_ALPHA)
  const barEdge = isFloat ? toRgba(colors.textPrimary, 0.14) : colors.divider
  return createStyle({
    container: {
      flexDirection: 'row',
      alignItems: 'center',
      height: metrics.barH,
      paddingHorizontal: padH,
      backgroundColor: barBg,
      borderRadius: isFloat ? radius : 0,
      marginHorizontal: isFloat ? 12 : 0,
      marginBottom: isFloat ? 5 : 0,
      borderTopWidth: isFloat ? 0 : 1,
      borderWidth: isFloat ? 1 : 0,
      borderColor: barEdge,
      overflow: 'hidden',
    },
    main: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      marginRight: metrics.mainMarginRight,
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
    // 宽窗（横屏）控制组绝对定位居中，几何与旧版一致
    controls: {
      position: 'absolute',
      left: 0,
      right: 0,
      top: 0,
      bottom: 0,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      paddingLeft: padH,
      paddingRight: padH,
    },
    // 窄窗（竖屏）控制组改为同行静态排布，参与行宽计算，不再叠加到信息区上
    controlsInline: {
      flexDirection: 'row',
      alignItems: 'center',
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
    // 窄窗列表键已取消（入口与歌名区重复），样式一并移除
    progressTrack: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      height: metrics.progressH,
      backgroundColor: colors.divider,
    },
    progressBar: {
      height: metrics.progressH,
      backgroundColor: colors.highlight,
    },
  })
}
