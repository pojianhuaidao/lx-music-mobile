import '@/utils/errorHandle'
import { init as initLog } from '@/utils/log'
import { bootLog, getBootLog } from '@/utils/bootLog'
import '@/config/globalData'
import { getFontSize } from '@/utils/data'
import { exitApp } from './utils/nativeModules/utils'
import { windowSizeTools } from './utils/windowSizeTools'
import { listenLaunchEvent } from './navigation/regLaunchedEvent'
import { listenRefreshEvent } from './navigation/refreshOnForeground'
import { startOfflinePreload } from './core/preload'
import { tipDialog } from './utils/tools'

console.log('starting app...')
listenLaunchEvent()
listenRefreshEvent()

void Promise.all([getFontSize(), windowSizeTools.init()]).then(async([fontSize]) => {
  global.lx.fontSize = fontSize
  bootLog('Font size setting loaded.')

  let isInited = false
  let handlePushedHomeScreen: () => void | Promise<void>

  const tryGetBootLog = () => {
    try {
      return getBootLog()
    } catch (err) {
      return 'Get boot log failed.'
    }
  }

  // 冷启动优化：init chunk 与 navigation chunk 并行加载，减少首屏前串行模块加载等待
  const initModulePromise = import('@/core/init')

  const handleInit = async() => {
    if (isInited) return
    void initLog()
    try {
      const { default: init } = await initModulePromise
      handlePushedHomeScreen = await init()
    } catch (err: any) {
      void tipDialog({
        title: '初始化失败 (Init Failed)',
        message: `Boot Log:\n${tryGetBootLog()}\n\n${(err.stack ?? err.message) as string}`,
        btnText: 'Exit',
        bgClose: false,
      }).then(() => {
        exitApp()
      })
      return
    }
    isInited ||= true
  }
  const { init: initNavigation, navigations } = await import('@/navigation')

  initNavigation(async() => {
    await handleInit()
    // 初始化完成后启动离线缓存预加载（进入后台/熄火前预取，供下次开机网络空档期使用）
    if (isInited) startOfflinePreload()
    // 初始化失败时 handlePushedHomeScreen 未赋值，直接退出（错误提示已在 handleInit 内处理）
    if (!handlePushedHomeScreen) return

    await navigations.pushHomeScreen().then(() => {
      Promise.resolve(handlePushedHomeScreen()).catch((err: any) => {
        console.error('[handlePushedHomeScreen] failed', err)
      })
      // 启动轮播：设置开启时覆盖展示一次，纯 RN 实现，动态加载避免拖慢启动
      void import('@/components/StartupSlideshow').then(({ showStartupSlideshow }) => {
        showStartupSlideshow()
      })
    }).catch((err: any) => {
      void tipDialog({
        title: 'Error',
        message: err.message,
        btnText: 'Exit',
        bgClose: false,
      }).then(() => {
        exitApp()
      })
    })
  })
}).catch((err) => {
  void tipDialog({
    title: '初始化失败 (Init Failed)',
    message: `Boot Log:\n\n${(err.stack ?? err.message) as string}`,
    btnText: 'Exit',
    bgClose: false,
  }).then(() => {
    exitApp()
  })
})
