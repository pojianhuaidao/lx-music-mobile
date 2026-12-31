/**
 * 音频标签读写核心（纯字节处理，不依赖 React Native）
 * 支持 MP3(ID3v2.3/2.4) 与 FLAC(Vorbis Comment)
 */

export interface TagValues {
  title?: string
  artist?: string
  album?: string
  albumArtist?: string
  track?: string
  year?: string
  genre?: string
  comment?: string
  lyric?: string
}

export type AudioFormat = 'mp3' | 'flac' | 'unknown'

export interface TagReadResult {
  format: AudioFormat
  tags: TagValues
}

const MP3_FRAME_MAP: Record<string, keyof TagValues> = {
  TIT2: 'title',
  TPE1: 'artist',
  TALB: 'album',
  TPE2: 'albumArtist',
  TRCK: 'track',
  TDRC: 'year',
  TYER: 'year',
  TCON: 'genre',
  COMM: 'comment',
  USLT: 'lyric',
}

const VORBIS_MAP: Record<string, keyof TagValues> = {
  TITLE: 'title',
  ARTIST: 'artist',
  ALBUM: 'album',
  ALBUMARTIST: 'albumArtist',
  TRACKNUMBER: 'track',
  DATE: 'year',
  YEAR: 'year',
  GENRE: 'genre',
  COMMENT: 'comment',
  DESCRIPTION: 'comment',
  LYRICS: 'lyric',
  UNSYNCEDLYRICS: 'lyric',
}

const KBID_MP3: Array<[keyof TagValues, string]> = [
  ['title', 'TIT2'],
  ['artist', 'TPE1'],
  ['album', 'TALB'],
  ['albumArtist', 'TPE2'],
  ['track', 'TRCK'],
  ['year', 'TDRC'],
  ['genre', 'TCON'],
  ['comment', 'COMM'],
  ['lyric', 'USLT'],
]

const KBID_VORBIS: Array<[keyof TagValues, string]> = [
  ['title', 'TITLE'],
  ['artist', 'ARTIST'],
  ['album', 'ALBUM'],
  ['albumArtist', 'ALBUMARTIST'],
  ['track', 'TRACKNUMBER'],
  ['year', 'DATE'],
  ['genre', 'GENRE'],
  ['comment', 'COMMENT'],
  ['lyric', 'LYRICS'],
]

const asciiDecoder = (buf: Uint8Array, start: number, len: number): string => {
  let s = ''
  for (let i = 0; i < len; i++) {
    const c = buf[start + i]
    s += String.fromCharCode(c)
  }
  return s
}

const readBE32 = (buf: Uint8Array, o: number): number => {
  return ((buf[o] << 24) >>> 0) + (buf[o + 1] << 16) + (buf[o + 2] << 8) + buf[o + 3]
}

const readLE32 = (buf: Uint8Array, o: number): number => {
  return (buf[o] >>> 0) + (buf[o + 1] << 8) + (buf[o + 2] << 16) + ((buf[o + 3] << 24) >>> 0)
}

const readSynchsafe = (buf: Uint8Array, o: number): number => {
  return ((buf[o] & 0x7f) << 21) | ((buf[o + 1] & 0x7f) << 14) | ((buf[o + 2] & 0x7f) << 7) | (buf[o + 3] & 0x7f)
}

const writeSynchsafe = (n: number): Uint8Array => {
  return new Uint8Array([(n >> 21) & 0x7f, (n >> 14) & 0x7f, (n >> 7) & 0x7f, n & 0x7f])
}

const writeBE32 = (n: number): Uint8Array => {
  return new Uint8Array([(n >> 24) & 0xff, (n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff])
}

const writeLE32 = (n: number): Uint8Array => {
  return new Uint8Array([n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff, (n >> 24) & 0xff])
}

const concat = (parts: Uint8Array[]): Uint8Array => {
  let total = 0
  for (const p of parts) total += p.length
  const out = new Uint8Array(total)
  let off = 0
  for (const p of parts) {
    out.set(p, off)
    off += p.length
  }
  return out
}

const encodeUtf16 = (text: string): Uint8Array => {
  const out = new Uint8Array(2 + text.length * 2)
  out[0] = 0xff
  out[1] = 0xfe
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i)
    out[2 + i * 2] = code & 0xff
    out[3 + i * 2] = (code >> 8) & 0xff
  }
  return out
}

const decodeUtf16 = (buf: Uint8Array, start: number, end: number): string => {
  let s = ''
  for (let i = start; i + 1 < end; i += 2) {
    s += String.fromCharCode(buf[i] | (buf[i + 1] << 8))
  }
  return s
}

const decodeText = (data: Uint8Array): string => {
  if (data.length === 0) return ''
  const enc = data[0]
  const body = data.subarray(1)
  if (enc === 0) {
    let s = ''
    for (let i = 0; i < body.length; i++) {
      if (body[i] === 0) break
      s += String.fromCharCode(body[i])
    }
    return s
  }
  if (enc === 3) {
    let s = ''
    for (let i = 0; i < body.length; i++) s += String.fromCharCode(body[i])
    try {
      return decodeURIComponent(escape(s))
    } catch {
      return s
    }
  }
  if (enc === 1 && body.length >= 2) {
    if (body[0] === 0xff && body[1] === 0xfe) return decodeUtf16(body, 2, body.length)
    if (body[0] === 0xfe && body[1] === 0xff) {
      let s = ''
      for (let i = 2; i + 1 < body.length; i += 2) {
        s += String.fromCharCode((body[i] << 8) | body[i + 1])
      }
      return s
    }
    return decodeUtf16(body, 0, body.length)
  }
  let s = ''
  for (let i = 0; i < body.length; i++) s += String.fromCharCode(body[i])
  return s
}

const encodeTextFrame = (id: string, text: string): Uint8Array => {
  const body = encodeUtf16(text)
  if (id === 'COMM' || id === 'USLT') {
    // 语言(3) + 描述终止符(UTF-16 双零)
    const payload = concat([new Uint8Array([1]), new Uint8Array([0x65, 0x6e, 0x67]), new Uint8Array([0x00, 0x00]), body])
    return concat([new Uint8Array(asciiBytes(id)), writeBE32(payload.length), new Uint8Array([0, 0]), payload])
  }
  const payload = concat([new Uint8Array([1]), body])
  return concat([new Uint8Array(asciiBytes(id)), writeBE32(payload.length), new Uint8Array([0, 0]), payload])
}

const asciiBytes = (s: string): number[] => {
  const out: number[] = []
  for (let i = 0; i < s.length; i++) out.push(s.charCodeAt(i) & 0xff)
  return out
}

interface Mp3FrameBlock {
  id: string
  raw: Uint8Array
}

const parseMp3Tag = (buf: Uint8Array): { frames: Mp3FrameBlock[], audioStart: number, major: number } => {
  if (buf.length < 10 || buf[0] !== 0x49 || buf[1] !== 0x44 || buf[2] !== 0x33) {
    return { frames: [], audioStart: 0, major: 3 }
  }
  const major = buf[3]
  const tagSize = readSynchsafe(buf, 6)
  const end = 10 + tagSize
  const frames: Mp3FrameBlock[] = []
  let pos = 10
  const isV4 = major === 4
  while (pos + 10 <= end && pos + 10 <= buf.length) {
    const id = asciiDecoder(buf, pos, 4)
    if (id.charCodeAt(0) === 0) break
    if (!/^[A-Z0-9]{4}$/.test(id)) break
    const size = isV4 ? readSynchsafe(buf, pos + 4) : readBE32(buf, pos + 4)
    if (size <= 0 || pos + 10 + size > buf.length) break
    frames.push({ id, raw: buf.subarray(pos, pos + 10 + size) })
    pos += 10 + size
  }
  return { frames, audioStart: Math.min(end, buf.length), major }
}

const decodeFrameText = (id: string, payload: Uint8Array): string => {
  if (id !== 'COMM' && id !== 'USLT') return decodeText(payload)
  if (payload.length <= 4) return ''
  const enc = payload[0]
  const rest = payload.subarray(4)
  let cut = -1
  if (enc === 1 || enc === 2) {
    for (let i = 0; i + 1 < rest.length; i += 2) {
      if (rest[i] === 0 && rest[i + 1] === 0) {
        cut = i
        break
      }
    }
    if (cut < 0) cut = 0
    const txt = rest.subarray(cut + 2)
    return decodeText(concat([new Uint8Array([enc]), txt]))
  }
  for (let i = 0; i < rest.length; i++) {
    if (rest[i] === 0) {
      cut = i
      break
    }
  }
  if (cut < 0) cut = 0
  const txt = rest.subarray(cut + 1)
  return decodeText(concat([new Uint8Array([enc]), txt]))
}

const readMp3 = (buf: Uint8Array): TagValues => {
  const { frames } = parseMp3Tag(buf)
  const tags: TagValues = {}
  for (const f of frames) {
    const key = MP3_FRAME_MAP[f.id]
    if (!key) continue
    const dataLen = f.raw.length - 10
    if (dataLen <= 1) continue
    const payload = f.raw.subarray(10)
    const text = decodeFrameText(f.id, payload)
    if (text) tags[key] = text
  }
  return tags
}

const writeMp3 = (buf: Uint8Array, values: TagValues): Uint8Array => {
  const { frames, audioStart } = parseMp3Tag(buf)
  const audio = buf.subarray(audioStart)
  const keep = frames.filter(f => !MP3_FRAME_MAP[f.id])
  const oldTags = readMp3(buf)
  const merged: TagValues = {}
  for (const [key] of KBID_MP3) {
    const nv = values[key]
    if (nv !== undefined && nv !== null && nv !== '') merged[key] = nv
    else if (oldTags[key] !== undefined) merged[key] = oldTags[key]
  }
  const newFrames: Uint8Array[] = []
  for (const [key, id] of KBID_MP3) {
    const v = merged[key]
    if (v === undefined || v === null || v === '') continue
    newFrames.push(encodeTextFrame(id, String(v)))
  }
  const keptRaw = keep.map(f => f.raw)
  const bodyParts = [...newFrames, ...keptRaw]
  let bodyLen = 0
  for (const p of bodyParts) bodyLen += p.length
  const padding = 256
  const total = bodyLen + padding
  const header = new Uint8Array(10)
  header[0] = 0x49
  header[1] = 0x44
  header[2] = 0x33
  header[3] = 0x03
  header[4] = 0x00
  header[5] = 0x00
  header.set(writeSynchsafe(total), 6)
  const paddingBytes = new Uint8Array(padding)
  return concat([header, ...bodyParts, paddingBytes, audio])
}

interface FlacBlock {
  type: number
  data: Uint8Array
}

const parseFlac = (buf: Uint8Array): { blocks: FlacBlock[], audioStart: number } | null => {
  if (buf.length < 8) return null
  if (buf[0] !== 0x66 || buf[1] !== 0x4c || buf[2] !== 0x61 || buf[3] !== 0x43) return null
  const blocks: FlacBlock[] = []
  let pos = 4
  while (pos + 4 <= buf.length) {
    const header = buf[pos]
    const isLast = (header & 0x80) !== 0
    const type = header & 0x7f
    const len = (buf[pos + 1] << 16) | (buf[pos + 2] << 8) | buf[pos + 3]
    if (pos + 4 + len > buf.length) return null
    blocks.push({ type, data: buf.subarray(pos + 4, pos + 4 + len) })
    pos += 4 + len
    if (isLast) break
  }
  return { blocks, audioStart: pos }
}

const parseVorbisComment = (data: Uint8Array): Map<string, string> => {
  const map = new Map<string, string>()
  if (data.length < 8) return map
  let pos = 0
  const vendorLen = readLE32(data, pos)
  pos += 4 + vendorLen
  if (pos + 4 > data.length) return map
  const count = readLE32(data, pos)
  pos += 4
  for (let i = 0; i < count && pos + 4 <= data.length; i++) {
    const len = readLE32(data, pos)
    pos += 4
    if (pos + len > data.length) break
    let entry = ''
    for (let j = 0; j < len; j++) entry += String.fromCharCode(data[pos + j])
    pos += len
    const eq = entry.indexOf('=')
    if (eq > 0) {
      const k = entry.slice(0, eq).toUpperCase()
      const v = entry.slice(eq + 1)
      if (!map.has(k)) map.set(k, v)
    }
  }
  return map
}

const buildVorbisComment = (entries: Array<[string, string]>): Uint8Array => {
  const vendor = 'LX Music'
  const vendorBytes = new Uint8Array(vendor.length)
  for (let i = 0; i < vendor.length; i++) vendorBytes[i] = vendor.charCodeAt(i) & 0xff
  const parts: Uint8Array[] = [writeLE32(vendorBytes.length), vendorBytes, writeLE32(entries.length)]
  for (const [k, v] of entries) {
    const text = `${k}=${v}`
    const bytes = new Uint8Array(text.length)
    for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i) & 0xff
    parts.push(writeLE32(bytes.length), bytes)
  }
  return concat(parts)
}

const readFlac = (buf: Uint8Array): TagValues => {
  const parsed = parseFlac(buf)
  if (!parsed) return {}
  const vc = parsed.blocks.find(b => b.type === 4)
  if (!vc) return {}
  const map = parseVorbisComment(vc.data)
  const tags: TagValues = {}
  map.forEach((v, k) => {
    const key = VORBIS_MAP[k]
    if (key && !tags[key]) tags[key] = v
  })
  return tags
}

const writeFlac = (buf: Uint8Array, values: TagValues): Uint8Array => {
  const parsed = parseFlac(buf)
  if (!parsed) return buf
  const audio = buf.subarray(parsed.audioStart)
  const others = parsed.blocks.filter(b => b.type !== 4)
  const existingMap = (() => {
    const vc = parsed.blocks.find(b => b.type === 4)
    return vc ? parseVorbisComment(vc.data) : new Map<string, string>()
  })()

  const entries: Array<[string, string]> = []
  const written = new Set<string>()
  const rawValues = values as Record<string, string | undefined>
  for (const [key, vk] of KBID_VORBIS) {
    const v = rawValues[key]
    if (v === undefined || v === null || v === '') continue
    written.add(vk)
    entries.push([vk, String(v)])
  }
  existingMap.forEach((v, k) => {
    if (written.has(k)) return
    entries.push([k, v])
  })

  const vcBlock: FlacBlock = { type: 4, data: buildVorbisComment(entries) }
  const ordered: FlacBlock[] = []
  let inserted = false
  for (const b of others) {
    ordered.push(b)
    if (b.type === 0 && !inserted) {
      ordered.push(vcBlock)
      inserted = true
    }
  }
  if (!inserted) ordered.unshift(vcBlock)

  const parts: Uint8Array[] = [new Uint8Array([0x66, 0x4c, 0x61, 0x43])]
  for (let i = 0; i < ordered.length; i++) {
    const b = ordered[i]
    const isLast = i === ordered.length - 1
    const header = new Uint8Array(4)
    header[0] = (isLast ? 0x80 : 0x00) | b.type
    header[1] = (b.data.length >> 16) & 0xff
    header[2] = (b.data.length >> 8) & 0xff
    header[3] = b.data.length & 0xff
    parts.push(header, b.data)
  }
  parts.push(audio)
  return concat(parts)
}

export const detectFormat = (buf: Uint8Array): AudioFormat => {
  if (buf.length >= 3 && buf[0] === 0x49 && buf[1] === 0x44 && buf[2] === 0x33) return 'mp3'
  if (buf.length >= 8 && buf[0] === 0x66 && buf[1] === 0x4c && buf[2] === 0x61 && buf[3] === 0x43) return 'flac'
  if (buf.length >= 2 && buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0) return 'mp3'
  return 'unknown'
}

export const readTagValues = (buf: Uint8Array): TagReadResult => {
  const format = detectFormat(buf)
  if (format === 'mp3') return { format, tags: readMp3(buf) }
  if (format === 'flac') return { format, tags: readFlac(buf) }
  return { format, tags: {} }
}

export const writeTagValues = (buf: Uint8Array, values: TagValues): Uint8Array => {
  const format = detectFormat(buf)
  if (format === 'mp3') return writeMp3(buf, values)
  if (format === 'flac') return writeFlac(buf, values)
  throw new Error('UNSUPPORTED_FORMAT')
}

export const isTagEditable = (fileName: string): boolean => {
  const lower = fileName.toLowerCase()
  return lower.endsWith('.mp3') || lower.endsWith('.flac')
}