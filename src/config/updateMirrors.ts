/**
 * 应用内更新下载镜像候选表。
 *
 * prefix 为空字符串表示直连 GitHub（github.com），其余为 GitHub 加速镜像前缀，
 * 实际下载地址 = prefix + 原始 GitHub 资源地址。
 *
 * 这里只维护「候选」，真正使用哪个镜像由下载前的并发测速（竞速）决定：
 * 探测成功的镜像按实测速度从快到慢排序，探测失败的保持本表顺序排在后面兜底重试。
 * 用户可在 设置 → 其他 → 应用更新 中查看、增删、恢复默认与手动测速排序。
 *
 * 备注中的速度为本机特定网络下的历史实测参考值，仅作排序初始参照，
 * 不代表其它网络环境（镜像可用性随网络/时段变化很大）。
 */
export const DEFAULT_UPDATE_MIRRORS: string[] = [
  // 直连 github.com
  '',
  // 本机实测可用：约 94 KB/s
  'https://gh-proxy.com/',
  // 本机实测可用：约 22 KB/s
  'https://ghproxy.net/',
  // 以下镜像本机当前网络不可达，仍作为候选参与竞速（换网络/换时段可能可用）
  'https://ghfast.top/',
  'https://gh.llkk.cc/',
  'https://github.moeyy.xyz/',
  'https://hub.gitmirror.com/',
  'https://ghproxy.cc/',
  'https://gh-proxy.net/',
]

/** 直连镜像在界面上的展示名 */
export const DIRECT_UPDATE_MIRROR_NAME = 'github.com'
