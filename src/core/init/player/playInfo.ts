import { getPlayInfo, getPendingOnlinePlayInfo, removePendingOnlinePlayInfo, savePlayInfo } from '@/utils/data'
import { getListMusics } from '@/core/list'
import { playList, play } from '@/core/player/player'


export default async(setting: LX.AppSetting) => {
  let info = await getPlayInfo()
  // 上次运行时因在线歌曲超时被自动切换到本地列表时，优先恢复切换前的在线播放信息
  const pendingInfo = await getPendingOnlinePlayInfo()
  if (pendingInfo) {
    try {
      await removePendingOnlinePlayInfo()
    } catch (err) {
      console.error('[playInfo] remove pending online play info failed', err)
    }
    if (pendingInfo.listId && pendingInfo.index >= 0) {
      // 仅在原在线列表仍可定位到该歌曲时才使用快照，否则回退到普通的上次播放信息
      const pendingList = await getListMusics(pendingInfo.listId)
      if (pendingList[pendingInfo.index]) {
        info = pendingInfo
        // 同步更新上次播放信息，避免下次启动再次恢复到本地列表
        void savePlayInfo(pendingInfo).catch((err) => {
          console.error('[playInfo] save play info failed', err)
        })
      }
    }
  }
  global.lx.restorePlayInfo = null
  if (!info?.listId || info.index < 0) return

  const list = await getListMusics(info.listId)
  if (!list[info.index]) return
  global.lx.restorePlayInfo = info

  await playList(info.listId, info.index)

  if (setting['player.startupAutoPlay']) setTimeout(play)


  // if (!info.list || !info.list[info.index]) {
  //   const info2 = { ...info }
  //   if (info2.list) {
  //     info2.music = info2.list[info2.index]?.name
  //     info2.list = info2.list.length
  //   }
  //   toast('恢复播放数据失败，请去错误日志查看', 'long')
  //   log.warn('Restore Play Info failed: ', JSON.stringify(info2, null, 2))

  //   return
  // }

  // let setting = store.getState().common.setting
  // global.restorePlayInfo = {
  //   info,
  //   startupAutoPlay: setting.startupAutoPlay,
  // }

  // store.dispatch(playerAction.setList({
  //   list: {
  //     list: info.list,
  //     id: info.listId,
  //   },
  //   index: info.index,
  // }))
}
