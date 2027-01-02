import type { I18n } from '@/lang/i18n'

declare global {
  namespace LX {
    type AddMusicLocationType = 'top' | 'bottom'

    interface AppSetting {
      version: string
      /**
       * 是否跟随系统切换亮暗主题
       */
      'common.isAutoTheme': boolean

      /**
       * 语言id
       */
      'common.langId': I18n['locale'] | null

      /**
       * api id
       */
      'common.apiSource': string

      /**
       * 音源名称类型，原名、别名
       */
      'common.sourceNameType': 'alias' | 'real'

      /**
       * 歌曲分享方式
       */
      'common.shareType': 'system' | 'clipboard'

      /**
       * 是否同意软件协议
       */
      'common.isAgreePact': boolean

      /**
       * 启动轮播：冷启动推送主页后是否覆盖展示一次轮播图
       */
      'common.startupSlideshow': boolean


      /**
       * 是否在键盘弹出时隐藏播放栏
       */
      'common.autoHidePlayBar': boolean

      /**
       * 抽屉组件弹出方向
       */
      'common.drawerLayoutPosition': 'left' | 'right'

      /**
       * 启用首页滑动
       */
      'common.homePageScroll': boolean

      /**
       * 允许通过底栏进度条调整进度
       */
      'common.allowProgressBarSeek': boolean

      /**
       * 是否显示返回按钮
       */
      'common.showBackBtn': boolean

      /**
       * 是否显示退出按钮
       */
      'common.showExitBtn': boolean

      /**
       * 总是保留状态栏高度
       */
      'common.alwaysKeepStatusbarHeight': boolean

      /**
       * 图标主题
       */
      'common.iconTheme': 'default' | 'tabler' | 'iconoir'

      /**
       * 主题id
       */
      'theme.id': string

      /**
       * 亮色主题id
       */
      'theme.lightId': string

      /**
       * 暗色主题id
       */
      'theme.darkId': string

      /**
       * 隐藏黑色主题背景
       */
      'theme.hideBgDark': boolean

      /**
       * 动态背景
       */
      'theme.dynamicBg': boolean

      /**
       * 字体阴影
       */
      'theme.fontShadow': boolean

      /**
       * 启用毛玻璃背景
       */
      'theme.glassBg': boolean

      /**
       * 毛玻璃背景透明度
       */
      'theme.glassOpacity': number

      /**
       * 外观皮肤 id
       *
       * default 为洛雪原版外观；其他皮肤由 src/skin/registry.ts 注册
       */
      'theme.skinId': string

      /**
       * 启动时自动播放歌曲
       */
      'player.startupAutoPlay': boolean

      /**
       * 启动后打开歌曲详细界面
       */
      'player.startupPushPlayDetailScreen': boolean

      /**
       * 切歌模式
       */
      'player.togglePlayMethod': 'listLoop' | 'random' | 'list' | 'singleLoop' | 'none'

      /**
       * 优先播放的音质
       */
      'player.playQuality': LX.Quality

      /**
       * 启动软件时是否恢复上次播放进度
       */
      'player.isSavePlayTime': boolean

      /**
       * 音量大小
       */
      'player.volume': number

      /**
       * 播放速率
       */
      'player.playbackRate': number

      /**
       * 缓存大小设置 unit MB
       */
      'player.cacheSize': string

      /**
       * 定时暂停播放-倒计时时间
       */
      'player.timeoutExit': string

      /**
       * 定时暂停播放-是否等待歌曲播放完毕再暂停
       */
      'player.timeoutExitPlayed': boolean

      /**
       * 点击相同列表内的歌曲切歌时是否清空已播放列表（随机模式下列表内所有歌曲会重新参与随机）
       */
      'player.isAutoCleanPlayedList': boolean

      /**
       * 其他应用播放声音时是否自动暂停
       */
      'player.isHandleAudioFocus': boolean

      /**
       * 是否启用音频卸载功能（这可以节省耗电量，没有播放异常问题不建议关闭）
       */
      'player.isEnableAudioOffload': boolean

      /**
       * 是否显示歌词翻译
       */
      'player.isShowLyricTranslation': boolean

      /**
       * 是否显示歌词罗马音
       */
      'player.isShowLyricRoma': boolean

      /**
       * 是否在通知栏显示歌曲图片
       */
      'player.isShowNotificationImage': boolean

      /**
       * 是否将歌词从简体转换为繁体
       */
      'player.isS2t': boolean

      /**
       * 是否启用蓝牙歌词
       */
      'player.isShowBluetoothLyric': boolean

      /**
       * 播放失败自动换源
       */
      'player.autoSwitchSource': boolean

      /**
       * 在线歌曲超时未播放时自动切换到本地列表
       */
      'player.isAutoSwitchToLocal': boolean

      /**
       * 播放详情页-是否缩放当前播放的歌词行
       */
      // 'playDetail.isZoomActiveLrc': boolean

      /**
       * 播放详情页-是否允许通过歌词调整播放进度
       */
      // 'playDetail.isShowLyricProgressSetting': boolean

      /**
       * 播放详情页-歌词对齐方式
       */
      'playDetail.style.align': 'center' | 'left' | 'right'

      /**
       * 竖屏歌词字体大小
       */
      'playDetail.vertical.style.lrcFontSize': number

      /**
       * 横屏歌词字体大小
       */
      'playDetail.horizontal.style.lrcFontSize': number

      /**
       * 播放详情页-是否允许通过歌词调整播放进度
       */
      'playDetail.isShowLyricProgressSetting': boolean

      /**
       * 打开播放详情页后默认显示歌词页（关闭则默认显示封面）
       */
      'playDetail.defaultShowLyric': boolean

      /**
       * 是否启用桌面歌词
       */
      'desktopLyric.enable': boolean

      /**
       * 是否锁定桌面歌词
       */
      'desktopLyric.isLock': boolean

      /**
       * 桌面歌词窗口宽度
       */
      'desktopLyric.width': number

      /**
       * 桌面歌词最大行数
       */
      'desktopLyric.maxLineNum': number

      /**
       * 桌面歌词是否使用单行显示
       */
      'desktopLyric.isSingleLine': boolean

      /**
       * 桌面歌词是否启用歌词切换动画
       */
      'desktopLyric.showToggleAnima': boolean

      /**
       * 桌面歌词窗口x坐标
       */
      'desktopLyric.position.x': number

      /**
       * 桌面歌词窗口y坐标
       */
      'desktopLyric.position.y': number

      /**
       * 歌词水平对齐方式
       */
      'desktopLyric.textPosition.x': 'left' | 'center' | 'right'

      /**
       * 歌词垂直对齐方式
       */
      'desktopLyric.textPosition.y': 'top' | 'center' | 'bottom'

      /**
       * 桌面歌词字体大小
       */
      'desktopLyric.style.fontSize': number

      /**
       * 桌面歌词字体透明度
       */
      'desktopLyric.style.opacity': number

      /**
       * 桌面歌词未播放字体颜色
       */
      'desktopLyric.style.lyricUnplayColor': string

      /**
        * 桌面歌词已播放字体颜色
        */
      'desktopLyric.style.lyricPlayedColor': string

      /**
        * 桌面歌词字体阴影颜色
        */
      'desktopLyric.style.lyricShadowColor': string

      /**
       * 是否显示热门搜索
       */
      'search.isShowHotSearch': boolean

      /**
       * 是否显示搜索历史
       */
      'search.isShowHistorySearch': boolean

      /**
       * 是否启用双击列表里的歌曲时自动切换到当前列表播放（仅对歌单、排行榜有效）
       */
      'list.isClickPlayList': boolean

      /**
       * 是否显示歌曲来源（仅对我的列表有效）
       */
      'list.isShowSource': boolean

      /**
       * 是否显示歌曲专辑名
       */
      'list.isShowAlbumName': boolean

      /**
       * 是否显示歌曲时长
       */
      'list.isShowInterval': boolean

      /**
       * 是否自动恢复列表滚动位置（仅对我的列表有效）
       */
      'list.isSaveScrollLocation': boolean

      /**
       * 添加歌曲到我的列表时的方式
       */
      'list.addMusicLocationType': AddMusicLocationType

      /**
       * 文件命名方式
       */
      'download.fileName': '歌名 - 歌手' | '歌手 - 歌名' | '歌名'

      /**
       * 下载保存路径
       */
      'download.savePath': string

      /**
       * 最大同时下载数量
       */
      'download.maxDownloadNum': number

      /**
       * 自动换源下载
       */
      'download.autoSwitchSource': boolean

      /**
       * 嵌入封面
       */
      'download.embedCover': boolean

      /**
       * 嵌入歌词
       */
      'download.embedLyric': boolean

      /**
       * 嵌入翻译歌词
       */
      'download.embedLyricTranslation': boolean

      /**
       * 嵌入罗马音
       */
      'download.embedLyricRoma': boolean

      /**
       * 本地音乐播放模式
       * localOnly：只播放本地文件，解码失败不换源；autoFallback：允许在线换源兜底
       */
      'local.playbackMode': 'localOnly' | 'autoFallback'

      /**
       * 本地音乐解码内核偏好
       * auto：系统内核优先，ape、wma、dsf 等系统内核无法解码的格式自动切换到内置 FFmpeg 内核
       * system：只使用系统内核，内置 FFmpeg 内核不参与解码
       */
      'local.decodeKernel': 'auto' | 'system'

      /**
       * 本地音乐是否允许使用在线封面（关闭后只用文件内嵌封面）
       */
      'local.allowOnlinePic': boolean

      /**
       * 本地音乐是否允许使用在线歌词（关闭后只用文件内嵌歌词）
       */
      'local.allowOnlineLyric': boolean

      /**
       * 是否启用本地音乐列表过滤
       */
      'local.filter.enabled': boolean

      /**
       * 过滤：最短时长（秒），0 表示不限
       */
      'local.filter.minDuration': number

      /**
       * 过滤：最长时长（秒），0 表示不限
       */
      'local.filter.maxDuration': number

      /**
       * 过滤：只显示指定扩展名，逗号分隔，空字符串表示不限
       */
      'local.filter.exts': string

      /**
       * 过滤：只显示播放内核可解码的文件
       */
      'local.filter.onlyDecodable': boolean

      /**
       * 发现新版本后是否在应用内自动后台下载安装包（下载完成本次不提示，下次启动再提示安装）
       */
      'update.autoDownload': boolean

      /**
       * 更新包下载镜像候选列表，空字符串表示直连 GitHub；
       * 下载前会并发探测各镜像速度，按实测速度排序后优先使用最快的可用镜像
       */
      'update.mirrors': string[]

      /**
       * 是否启用音源自动更新：启动后延迟检查订阅清单，检测到更高版本时在应用内直接更新该音源
       */
      'source.autoUpdate': boolean

      /**
       * 音源更新订阅清单地址（JSON），固定不变，发版只改清单内容
       */
      'source.updateUrl': string
    }
  }
}

