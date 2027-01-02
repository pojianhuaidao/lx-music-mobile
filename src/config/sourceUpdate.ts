/**
 * 音源订阅更新配置
 *
 * 音源更新走「订阅清单」机制：清单是一个 JSON，包含最新版本号、脚本下载地址（含版本化地址）、
 * 大小与更新说明。客户端只比较清单里的 version，发现更高版本时下载脚本并就地替换本地音源，
 * 因此订阅地址固定不变，发版只改清单内容。
 */

/**
 * 默认订阅清单地址（主）。
 *
 * 实测本机与车机模拟器环境：raw.githubusercontent.com 可直连且响应较快，
 * jsDelivr 在部分网络下 TLS 连接会被中断，因此主地址用 raw，jsDelivr 作为备用。
 */
export const DEFAULT_SOURCE_UPDATE_URL = 'https://raw.githubusercontent.com/pojianhuaidao/LX-yinyuan-jianyanqi/main/LXSourceForge/merged-source.json'

/**
 * 清单备用地址：主地址拉取失败时依次尝试（仅对默认订阅生效，用户自定义地址不套用）
 */
export const SOURCE_UPDATE_URL_MIRRORS: string[] = [
  'https://cdn.jsdelivr.net/gh/pojianhuaidao/LX-yinyuan-jianyanqi@main/LXSourceForge/merged-source.json',
]

/** 单次清单请求超时（毫秒） */
export const SOURCE_MANIFEST_TIMEOUT = 15000
/** 单个脚本地址下载超时（毫秒），脚本接近 1MB，超时放宽 */
export const SOURCE_SCRIPT_TIMEOUT = 60000
/** 脚本体积上限，超过视为异常（与在线导入的限制一致） */
export const SOURCE_SCRIPT_MAX_SIZE = 9000000

/**
 * 订阅源：一条订阅 = 一个清单地址。用户可以同时挂多条，各自独立检查与更新。
 */
export interface SourceSubscription {
  /** 稳定 id，用于区分绑定关系与列表项 */
  id: string
  /** 显示名称，添加时可留空，拉取清单后自动补成清单里的名字 */
  name: string
  /** 清单地址 */
  url: string
  /** 是否参与检查/自动更新 */
  enabled: boolean
  /** 内置订阅源不允许删除，只能停用 */
  builtin?: boolean
}

/** 默认订阅源：隔壁洛雪校验器产出的合并音源清单 */
export const DEFAULT_SOURCE_SUBSCRIPTIONS: SourceSubscription[] = [
  {
    id: 'lxsourceforge-merged',
    name: '聚合音源（LXSourceForge 合并版）',
    url: DEFAULT_SOURCE_UPDATE_URL,
    enabled: true,
    builtin: true,
  },
]

/** 生成订阅源 id */
export const createSubscriptionId = () => `sub_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`

/** 复制一份默认订阅源，避免多处引用同一对象 */
export const cloneDefaultSubscriptions = (): SourceSubscription[] => DEFAULT_SOURCE_SUBSCRIPTIONS.map(item => ({ ...item }))