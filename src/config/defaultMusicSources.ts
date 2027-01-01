/**
 * 默认音乐源配置
 * 可以在此添加或修改预设的音乐源 URL
 *
 * 说明：APK 不再内置任何音源脚本（内置音源注入已移除），
 * 用户音源由用户自行导入外置脚本，故默认源列表保持为空。
 */

export interface DefaultMusicSource {
  name: string
  url: string
}

// 每次修改默认源列表时，递增此版本号，触发升级用户重新导入
// 注意：不要递增——递增会触发 defaultSources.ts 中「清除全部旧音源后重导」逻辑，
// 可能误删用户自建音源
export const DEFAULT_SOURCES_VERSION = 2

const defaultMusicSources: DefaultMusicSource[] = []

export default defaultMusicSources
