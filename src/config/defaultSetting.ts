import { DEFAULT_UPDATE_MIRRORS } from './updateMirrors'
import { DEFAULT_SOURCE_UPDATE_URL } from './sourceUpdate'

const defaultSetting: LX.AppSetting = {
  version: '2.2',
  'common.isAutoTheme': true,
  'common.langId': 'zh_cn',
  'common.apiSource': '',
  'common.sourceNameType': 'real',
  'common.shareType': 'system',
  'common.isAgreePact': true,
  // 启动轮播：冷启动进入主页后覆盖展示一次轮播图（纯 RN 实现）
  'common.startupSlideshow': false,
  'common.autoHidePlayBar': true,
  'common.drawerLayoutPosition': 'left',
  'common.homePageScroll': true,
  'common.allowProgressBarSeek': true,
  'common.showBackBtn': false,
  'common.showExitBtn': true,
  'common.alwaysKeepStatusbarHeight': false,
  'common.iconTheme': 'default',

  'player.startupAutoPlay': false,
  'player.startupPushPlayDetailScreen': false,
  'player.togglePlayMethod': 'listLoop',
  'player.playQuality': 'flac24bit',
  'player.isSavePlayTime': true,
  'player.volume': 1,
  'player.playbackRate': 1,
  'player.cacheSize': '1024',
  'player.timeoutExit': '',
  'player.timeoutExitPlayed': true,
  'player.isAutoCleanPlayedList': false,
  'player.isHandleAudioFocus': true,
  'player.isEnableAudioOffload': false,
  'player.isShowLyricTranslation': false,
  'player.isShowLyricRoma': false,
  'player.isShowNotificationImage': true,
  'player.isS2t': false,
  'player.isShowBluetoothLyric': false,
  'player.autoSwitchSource': true,
  'player.isAutoSwitchToLocal': false,

  // 'playDetail.isZoomActiveLrc': false,
  // 'playDetail.isShowLyricProgressSetting': false,
  'playDetail.style.align': 'left',
  'playDetail.vertical.style.lrcFontSize': 210,
  'playDetail.horizontal.style.lrcFontSize': 220,
  'playDetail.isShowLyricProgressSetting': true,
  'playDetail.defaultShowLyric': true,

  'desktopLyric.enable': false,
  'desktopLyric.isLock': false,
  'desktopLyric.width': 100,
  'desktopLyric.maxLineNum': 5,
  'desktopLyric.isSingleLine': false,
  'desktopLyric.showToggleAnima': true,
  'desktopLyric.position.x': 0,
  'desktopLyric.position.y': 0,
  'desktopLyric.textPosition.x': 'left',
  'desktopLyric.textPosition.y': 'top',
  'desktopLyric.style.fontSize': 180,
  'desktopLyric.style.opacity': 100,
  'desktopLyric.style.lyricUnplayColor': 'rgba(255, 255, 255, 1)',
  'desktopLyric.style.lyricPlayedColor': 'rgba(7, 197, 86, 1)',
  'desktopLyric.style.lyricShadowColor': 'rgba(0, 0, 0, 0.6)',

  'search.isShowHotSearch': false,
  'search.isShowHistorySearch': false,

  'list.isClickPlayList': true,
  'list.isShowSource': true,
  'list.isShowAlbumName': false,
  'list.isShowInterval': true,
  'list.isSaveScrollLocation': true,
  'list.addMusicLocationType': 'top',

  'download.fileName': '歌名 - 歌手',
  'download.savePath': '/storage/emulated/0/Music/LXMusic',
  'download.maxDownloadNum': 3,
  'download.autoSwitchSource': false,
  'download.embedCover': true,
  'download.embedLyric': true,
  'download.embedLyricTranslation': true,
  'download.embedLyricRoma': true,

  // 'theme.id': 'blue_plus',
  'theme.id': 'green',
  'theme.lightId': 'green',
  'theme.darkId': 'black',
  'theme.hideBgDark': false,
  'theme.dynamicBg': false,
  'theme.fontShadow': false,
  'theme.glassBg': false,
  'theme.glassOpacity': 0.55,
  // 外观皮肤 id，default = 洛雪原版外观，其他值由 src/skin/registry.ts 注册
  'theme.skinId': 'default',

  // 本地音乐：默认只播本地文件，解码失败不静默换成在线源
  'local.playbackMode': 'localOnly',
  // 本地音乐解码内核：auto = 系统内核优先、不足时切内置 FFmpeg 内核；system = 只用系统内核
  'local.decodeKernel': 'auto',
  'local.allowOnlinePic': true,
  'local.allowOnlineLyric': true,
  'local.filter.enabled': false,
  'local.filter.minDuration': 0,
  'local.filter.maxDuration': 0,
  'local.filter.exts': '',
  'local.filter.onlyDecodable': false,

  // 应用更新：检测到新版本后默认在应用内后台下载安装包（本次不打扰），下次启动再提示安装
  'update.autoDownload': true,
  // 更新包下载镜像候选（空字符串表示直连 GitHub），下载前会并发测速按速度排序
  'update.mirrors': [...DEFAULT_UPDATE_MIRRORS],

  // 音源订阅更新：与应用更新同一套节奏（启动后延迟检查、每天最多一次），
  // 检测到订阅清单版本更高时在应用内就地更新该音源脚本，不打断当前播放
  'source.autoUpdate': true,
  // 音源更新清单地址（JSON 清单，固定不变，发版只改清单内容）
  'source.updateUrl': DEFAULT_SOURCE_UPDATE_URL,
}


// 使用新年皮肤
if (new Date().getMonth() < 2) {
  defaultSetting['theme.id'] = 'happy_new_year'
  defaultSetting['desktopLyric.style.lyricPlayedColor'] = 'rgba(255, 18, 34, 1)'
}

export default defaultSetting
