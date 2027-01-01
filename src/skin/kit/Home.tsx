import { memo, useCallback, useEffect, useMemo, useState } from 'react'
import { View } from 'react-native'
import StatusBar from '@/components/common/StatusBar'
import HorizontalMain from '@/screens/Home/Horizontal/Main'
import VerticalMain from '@/screens/Home/Vertical/Main'
import commonState from '@/store/common/state'
import { useNavActiveId, useStatusbarHeight } from '@/store/common/hook'
import { setNavActiveId } from '@/core/common'
import { navigations } from '@/navigation'
import useWindowSize from '@/utils/hooks/useWindowSize'
import { createStyle } from '@/utils/tools'
import { scaleSizeH } from '@/utils/pixelRatio'
import NavHeader, { type KitNavId } from './NavHeader'
import SideNav from './SideNav'
import MiniBar from './MiniBar'
import { useKit, type KitEnv } from './env'
import type { ThemeSeed } from '../themes/seeds'

interface HomeFrameProps {
  seed: ThemeSeed
  orientation: 'horizontal' | 'vertical'
}

/**
 * 主题首页骨架
 *
 * 横竖屏共用一套结构（导航头 + 原生内容区 + 迷你播放条），
 * 导航形态、播放条形态、圆角与留白全部由主题的 layout / tokens 决定，
 * 因此同一份代码在五个主题下呈现五种版式，而不是五份复制粘贴的骨架各自换色。
 * 中部内容区始终复用洛雪原生 Main，保留真实数据与交互。
 */
const HomeFrame = memo(({ seed, orientation }: HomeFrameProps) => {
  const env = useKit(seed)
  const navActiveId = useNavActiveId()
  const statusBarHeight = useStatusbarHeight()
  const [activeId, setActiveId] = useState<KitNavId>(navActiveId)
  const winSize = useWindowSize()
  const styles = useMemo(
    () => createStyles(env),
    [env, winSize.width, winSize.height],
  )

  useEffect(() => {
    const handleUpdate = () => {
      requestAnimationFrame(() => {
        setActiveId(navActiveId)
      })
    }
    global.state_event.on('navActiveIdUpdated', handleUpdate)
    return () => {
      global.state_event.off('navActiveIdUpdated', handleUpdate)
    }
  }, [navActiveId])

  const handleOpen = useCallback((id: KitNavId) => {
    setActiveId(id)
    setNavActiveId(id)
  }, [])

  const handleOpenPlayDetail = useCallback(() => {
    navigations.pushPlayDetailScreen(commonState.componentIds.home!)
  }, [])

  // nav = rail 的主题在横屏改用左侧竖排导航，真正换版式而不是换皮
  const useSideNav = orientation === 'horizontal' && env.layout.nav === 'rail'

  return (
    <>
      <StatusBar />
      <View style={{ ...styles.container, paddingTop: statusBarHeight + scaleSizeH(4) }}>
        {useSideNav
          ? (
            <View style={styles.railRow}>
              <SideNav env={env} title={seed.name} activeId={activeId} onOpen={handleOpen} />
              <View style={styles.railMain}>
                <View style={styles.body}>
                  {orientation === 'horizontal' ? <HorizontalMain /> : <VerticalMain />}
                </View>
                <MiniBar env={env} title={seed.name} onOpenPlayDetail={handleOpenPlayDetail} />
              </View>
            </View>
            )
          : (
            <>
              <NavHeader
                env={env}
                title={seed.name}
                activeId={activeId}
                compact={orientation === 'vertical'}
                onOpen={handleOpen}
              />
              <View style={styles.body}>
                {orientation === 'horizontal' ? <HorizontalMain /> : <VerticalMain />}
              </View>
              <MiniBar env={env} title={seed.name} onOpenPlayDetail={handleOpenPlayDetail} />
            </>
            )}
      </View>
    </>
  )
})

const createStyles = (env: KitEnv) => createStyle({
  container: {
    flex: 1,
    backgroundColor: env.colors.background,
  },
  body: {
    flex: 1,
    backgroundColor: env.colors.background,
    overflow: 'hidden',
  },
  railRow: {
    flex: 1,
    flexDirection: 'row',
  },
  railMain: {
    flex: 1,
  },
})

/** 横屏首页 */
export const KitHomeHorizontal = ({ seed }: { seed: ThemeSeed }) => <HomeFrame seed={seed} orientation="horizontal" />

/** 竖屏首页 */
export const KitHomeVertical = ({ seed }: { seed: ThemeSeed }) => <HomeFrame seed={seed} orientation="vertical" />

export default HomeFrame