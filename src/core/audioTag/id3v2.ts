/**
 * 纯 JS 的 ID3v2.3 标签构建与解析。
 *
 * 用途：替代魔改包中 Java 侧的 jaudiotagger，为本地 mp3 文件写入标题、艺术家、专辑与封面，
 * 不引入任何原生依赖（jaudiotagger 需要新增 Java 依赖与原生构建改动）。
 *
 * 实现范围（与 jaudiotagger 的差异见交付说明）：
 * - 仅支持 mp3（ID3v2.3），不支持 flac/m4a/asf 等容器；
 * - 仅写入/替换整段 ID3v2 标签，不修改音频帧数据；
 * - 支持 TIT2/TPE1/TALB 文本帧与 APIC 封面帧。
 */

const ID3_HEADER_SIZE = 10

export interface Id3v2Tag {
  title?: string
  artist?: string
  album?: string
  /** 封面二进制数据 */
  cover?: Uint8Array
  /** 封面 MIME，默认 image/jpeg */
  coverMime?: string
  /** 封面描述 */
  coverDescription?: string
}

/** 计算文件开头 ID3v2 标签占用的总字节数，无标签返回 0 */
export const parseId3v2Size = (buf: Uint8Array): number => {
  if (buf.length < ID3_HEADER_SIZE) return 0
  if (buf[0] !== 0x49 || buf[1] !== 0x44 || buf[2] !== 0x33) return 0 // 'ID3'
  const major = buf[3]
  if (major < 2 || major > 4) return 0
  // 同步安全整数：每字节只用低 7 位
  const size = ((buf[6] & 0x7f) << 21) | ((buf[7] & 0x7f) << 14) | ((buf[8] & 0x7f) << 7) | (buf[9] & 0x7f)
  const hasFooter = major === 4 && (buf[5] & 0x10) !== 0
  return ID3_HEADER_SIZE + size + (hasFooter ? ID3_HEADER_SIZE : 0)
}

const encodeText = (text: string): Uint8Array => {
  // v2.3 文本帧使用 UTF-16 + BOM，兼容性最好（部分车机对 v2.4 的 UTF-8 支持不佳）
  const out = new Uint8Array(text.length * 2 + 2)
  out[0] = 0xff
  out[1] = 0xfe
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i)
    out[2 + i * 2] = code & 0xff
    out[3 + i * 2] = code >> 8
  }
  return out
}

const buildFrame = (id: string, payload: Uint8Array): Uint8Array => {
  const frame = new Uint8Array(10 + payload.length)
  for (let i = 0; i < 4; i++) frame[i] = id.charCodeAt(i)
  // v2.3 帧长度为大端普通整数（非同步安全）
  frame[4] = (payload.length >>> 24) & 0xff
  frame[5] = (payload.length >>> 16) & 0xff
  frame[6] = (payload.length >>> 8) & 0xff
  frame[7] = payload.length & 0xff
  frame[8] = 0
  frame[9] = 0
  frame.set(payload, 10)
  return frame
}

const buildTextFrame = (id: string, value: string): Uint8Array => {
  const body = encodeText(value)
  const payload = new Uint8Array(body.length + 1)
  payload[0] = 0x01 // UTF-16 with BOM
  payload.set(body, 1)
  return buildFrame(id, payload)
}

const buildApicFrame = (cover: Uint8Array, mime: string, description: string): Uint8Array => {
  const mimeBytes = new Uint8Array(mime.length)
  for (let i = 0; i < mime.length; i++) mimeBytes[i] = mime.charCodeAt(i) & 0x7f
  const descBytes = encodeText(description)
  // 编码字节 + mime + 0x00 + 图片类型(0x03 正面封面) + 描述 + 0x00 + 图片数据
  const payload = new Uint8Array(1 + mimeBytes.length + 1 + 1 + descBytes.length + 1 + cover.length)
  let offset = 0
  payload[offset++] = 0x00 // 描述与正文按 ISO-8859-1/UTF-16 混用，描述用 BOM 时会重复声明，这里统一 0x00
  payload.set(mimeBytes, offset)
  offset += mimeBytes.length
  payload[offset++] = 0x00
  payload[offset++] = 0x03
  payload.set(descBytes, offset)
  offset += descBytes.length
  payload[offset++] = 0x00
  payload.set(cover, offset)
  return buildFrame('APIC', payload)
}

/** 构建完整的 ID3v2.3 标签（含头部） */
export const buildId3v2Tag = (tag: Id3v2Tag): Uint8Array => {
  const frames: Uint8Array[] = []
  if (tag.title) frames.push(buildTextFrame('TIT2', tag.title))
  if (tag.artist) frames.push(buildTextFrame('TPE1', tag.artist))
  if (tag.album) frames.push(buildTextFrame('TALB', tag.album))
  if (tag.cover?.length) {
    frames.push(buildApicFrame(tag.cover, tag.coverMime ?? 'image/jpeg', tag.coverDescription ?? ''))
  }

  const bodySize = frames.reduce((sum, frame) => sum + frame.length, 0)
  const out = new Uint8Array(ID3_HEADER_SIZE + bodySize)
  out[0] = 0x49 // I
  out[1] = 0x44 // D
  out[2] = 0x33 // 3
  out[3] = 0x03 // v2.3
  out[4] = 0x00
  out[5] = 0x00 // flags
  out[6] = (bodySize >>> 21) & 0x7f
  out[7] = (bodySize >>> 14) & 0x7f
  out[8] = (bodySize >>> 7) & 0x7f
  out[9] = bodySize & 0x7f
  let offset = ID3_HEADER_SIZE
  for (const frame of frames) {
    out.set(frame, offset)
    offset += frame.length
  }
  return out
}

/** 用新标签替换文件开头原有的 ID3v2 标签，返回新的完整文件内容 */
export const replaceId3v2Tag = (file: Uint8Array, tag: Id3v2Tag): Uint8Array => {
  const oldSize = parseId3v2Size(file)
  const newTag = buildId3v2Tag(tag)
  const audio = file.subarray(oldSize)
  const out = new Uint8Array(newTag.length + audio.length)
  out.set(newTag, 0)
  out.set(audio, newTag.length)
  return out
}
