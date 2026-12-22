import { playNext, setMusicUrl, handleAutoSwitchSource, resetAutoSwitchState, playList } from '@/core/player/player'
import { setStatusText } from '@/core/player/playStatus'
import { getPosition, isEmpty, setStop } from '@/plugins/player'
import { isActive } from '@/utils/tools'
import BackgroundTimer from 'react-native-background-timer'
import playerState from '@/store/player/state'
import settingState from '@/store/setting/state'
import { localState } from '@/store/local'
import { filterLocalMusics, getLocalFilterOptions } from '@/utils/localFilter'
import { removePendingOnlinePlayInfo, savePendingOnlinePlayInfo } from '@/utils/data'
import { setNowPlayTime } from '@/core/player/progress'


// 本地列表的固定 id
const LOCAL_LIST_ID = 'local'
// 在线歌曲等待播出的最长时间，超过则自动切换到本地列表
const AUTO_SWITCH_TO_LOCAL_DELAY = 20000


export default () => {
  let retryNum = 0
  let prevTimeoutId: string | null = null

  let loadingTimeout: number | null = null
  let delayNextTimeout: number | null = null
  let autoSwitchTimeout: number | null = null
  const startLoadingTimeout = () => {
    // console.log('start load timeout')
    clearLoadingTimeout()
    loadingTimeout = BackgroundTimer.setTimeout(() => {
      // if (global.lx.isPlayedStop) {
      //   prevTimeoutId = null
      //   setStatusText('')
      //   return
      // }

      // 如果加载超时，则尝试刷新URL
      if (prevTimeoutId == playerState.musicInfo.id) {
        prevTimeoutId = null
        void playNext(true).catch((err) => {
          console.log('[playerEvent] load timeout playNext failed', err)
        })
      } else {
        prevTimeoutId = playerState.musicInfo.id
        if (playerState.playMusicInfo.musicInfo) {
          setMusicUrl(playerState.playMusicInfo.musicInfo, true)
          startAutoSwitchTimeout()
        }
      }
    }, 25000)
  }
  const clearLoadingTimeout = () => {
    if (!loadingTimeout) return
    // console.log('clear load timeout')
    BackgroundTimer.clearTimeout(loadingTimeout)
    loadingTimeout = null
  }

  // 自动换源：两分钟未开始播放触发换源协议（由 playerPlaying / 切歌时清除或重启）
  const startAutoSwitchTimeout = () => {
    clearAutoSwitchTimeout()
    autoSwitchTimeout = BackgroundTimer.setTimeout(() => {
      autoSwitchTimeout = null
      if (global.lx.isPlayedStop) return
      void handleAutoSwitchSource()
    }, 120000)
  }
  const clearAutoSwitchTimeout = () => {
    if (!autoSwitchTimeout) return
    BackgroundTimer.clearTimeout(autoSwitchTimeout)
    autoSwitchTimeout = null
  }

  // 自动切换：在线歌曲 20 秒未能播放时，切到本地列表播放（由 playerPlaying / 切歌 / 清空 / 出错时清除）
  let autoSwitchToLocalTimeout: number | null = null
  // 本次运行期内已自动切换到本地列表，不再重复触发，重启后由待恢复快照恢复在线列表
  let isAutoSwitchedToLocal = false

  const clearAutoSwitchToLocalTimeout = () => {
    if (!autoSwitchToLocalTimeout) return
    BackgroundTimer.clearTimeout(autoSwitchToLocalTimeout)
    autoSwitchToLocalTimeout = null
  }

  const handleAutoSwitchToLocal = async() => {
    autoSwitchToLocalTimeout = null
    if (isAutoSwitchedToLocal) return
    // 这里不能用 playerState.isPlay 判断：缓冲时 service 先派发 pause 会把 isPlay 置 false
    // （src/plugins/player/service.ts TPState.Buffering → app_event.pause() → src/core/init/player/player.ts setIsPlay(false)），
    // 「是否已经出声」由 playerPlaying 清除本计时器来表达，这里只排除用户主动停止的情况
    if (global.lx.isPlayedStop) return
    // 开关未开启
    if (!settingState.setting['player.isAutoSwitchToLocal']) return
    // 当前已在本地列表播放
    const listId = playerState.playInfo.playerListId
    if (!listId || listId == LOCAL_LIST_ID) return
    const musicInfo = playerState.playMusicInfo.musicInfo
    if (!musicInfo) return
    // 当前歌曲来源已是本地音乐
    if (('progress' in musicInfo ? musicInfo.metadata.musicInfo : musicInfo).source == 'local') return
    // 未扫描本地音乐或本地列表为空时该开关不生效
    const localList = filterLocalMusics(localState.list, getLocalFilterOptions())
    if (!localList.length) return

    // 保存当前在线播放信息，供重启后恢复
    try {
      await savePendingOnlinePlayInfo({
        time: playerState.progress.nowPlayTime,
        maxTime: playerState.progress.maxPlayTime,
        listId,
        index: playerState.playInfo.playIndex,
      })
    } catch (err) {
      console.error('[playerEvent] save pending online play info failed', err)
    }

    isAutoSwitchedToLocal = true
    const index = Math.floor(Math.random() * localList.length)
    console.log('[playerEvent] auto switch to local', localList.length, index)
    try {
      await playList(LOCAL_LIST_ID, index)
    } catch (err) {
      isAutoSwitchedToLocal = false
      console.log('[playerEvent] auto switch to local failed', err)
    }
  }

  const startAutoSwitchToLocalTimeout = () => {
    // 已在计时中则不重复重置
    if (autoSwitchToLocalTimeout) return
    if (isAutoSwitchedToLocal) return
    // 同 handleAutoSwitchToLocal：缓冲过程中 isPlay 为 false，不能作为拦截条件
    if (global.lx.isPlayedStop) return
    if (!settingState.setting['player.isAutoSwitchToLocal']) return
    autoSwitchToLocalTimeout = BackgroundTimer.setTimeout(() => {
      void handleAutoSwitchToLocal().catch((err) => {
        console.log('[playerEvent] auto switch to local timeout failed', err)
      })
    }, AUTO_SWITCH_TO_LOCAL_DELAY)
  }

  const clearDelayNextTimeout = () => {
    // console.log(this.delayNextTimeout)
    if (!delayNextTimeout) return
    BackgroundTimer.clearTimeout(delayNextTimeout)
    delayNextTimeout = null
  }
  const addDelayNextTimeout = () => {
    clearDelayNextTimeout()
    delayNextTimeout = BackgroundTimer.setTimeout(() => {
      if (global.lx.isPlayedStop) {
        setStatusText('')
        return
      }
      void playNext(true).catch((err) => {
        console.log('[playerEvent] delay next playNext failed', err)
      })
    }, 5000)
  }

  const handleLoadstart = () => {
    console.log('handleLoadstart', playerState.isPlay)
    if (global.lx.isPlayedStop || !playerState.isPlay) return
    startLoadingTimeout()
    startAutoSwitchToLocalTimeout()
    setStatusText(global.i18n.t('player__loading'))
  }

  // const handleLoadeddata = () => {
  //   setStatusText(global.i18n.t('player__loading'))
  // }

  // const handleCanplay = () => {
  //   setStatusText('')
  // }

  const handlePlaying = () => {
    setStatusText('')
    clearLoadingTimeout()
    clearAutoSwitchTimeout()
    clearAutoSwitchToLocalTimeout()
  }

  const handleEmpied = () => {
    clearDelayNextTimeout()
    clearLoadingTimeout()
    clearAutoSwitchToLocalTimeout()
  }

  const handleWating = () => {
    startAutoSwitchToLocalTimeout()
    setStatusText(global.i18n.t('player__buffering'))
  }

  const handleError = () => {
    if (!playerState.musicInfo.id) return
    clearLoadingTimeout()
    clearAutoSwitchToLocalTimeout()
    if (global.lx.isPlayedStop) return
    if (playerState.playMusicInfo.musicInfo && retryNum < 2) { // 若音频URL无效则尝试刷新2次URL
      let musicInfo = playerState.playMusicInfo.musicInfo
      void getPosition().then((position) => {
        if (position) setNowPlayTime(position)
      }).finally(() => {
        // console.log(this.retryNum)
        if (playerState.playMusicInfo.musicInfo !== musicInfo) return
        retryNum++
        setMusicUrl(playerState.playMusicInfo.musicInfo, true)
        startAutoSwitchTimeout()
        setStatusText(global.i18n.t('player__refresh_url'))
      }).catch((err) => {
        // getPosition 在播放器初始化异常/无队列时可能 reject，兜底避免 unhandled rejection
        console.log('[playerEvent] getPosition failed', err)
      })
      return
    }
    if (!isEmpty()) void setStop().catch((err) => {
      console.log('[playerEvent] setStop failed', err)
    })

    if (isActive()) {
      setStatusText(global.i18n.t('player__error'))
      setTimeout(addDelayNextTimeout)
    } else {
      console.warn('error skip to next')
      void playNext(true).catch((err) => {
        console.log('[playerEvent] playNext failed', err)
      })
    }
  }

  const handleSetPlayInfo = () => {
    retryNum = 0
    prevTimeoutId = null
    clearDelayNextTimeout()
    clearLoadingTimeout()
    clearAutoSwitchToLocalTimeout()
    resetAutoSwitchState()
    startAutoSwitchTimeout()
    // 切歌/点播即开始计时：首次播放时 isPlay 仍为 false，handleLoadstart 会整体跳过，
    // 只靠 loadstart/waiting 会漏掉「点了在线歌曲后一直取不到 URL 或连不上」的场景
    startAutoSwitchToLocalTimeout()
    // 已自动切换过、用户又主动切回在线列表时，快照不再有意义：
    // 否则重启后会恢复到当初卡住的那首歌，而不是用户最后播放的在线歌曲
    if (isAutoSwitchedToLocal && playerState.playInfo.playerListId && playerState.playInfo.playerListId != LOCAL_LIST_ID) {
      void removePendingOnlinePlayInfo().catch((err) => {
        console.error('[playerEvent] remove pending online play info failed', err)
      })
    }
  }

  // const handlePlayedStop = () => {
  //   clearDelayNextTimeout()
  //   clearLoadingTimeout()
  // }


  global.app_event.on('playerLoadstart', handleLoadstart)
  // global.app_event.on('playerLoadeddata', handleLoadeddata)
  // global.app_event.on('playerCanplay', handleCanplay)
  global.app_event.on('playerPlaying', handlePlaying)
  global.app_event.on('playerWaiting', handleWating)
  global.app_event.on('playerEmptied', handleEmpied)
  // 用户主动暂停/停止（TPState.Paused/Stopped/Ready）时清除计时，
  // 避免暂停期间超时把在线歌曲误切到本地列表；缓存中（Buffering）不派发该事件，不影响计时
  global.app_event.on('playerPause', clearAutoSwitchToLocalTimeout)
  global.app_event.on('playerError', handleError)
  global.app_event.on('musicToggled', handleSetPlayInfo)
}
