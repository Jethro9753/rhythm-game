/** 从 mp4 里取出 AAC 包，换上 ADTS 头。普通 mp4（m4a）和分片 mp4 都认。 */

export interface Aac {
  /** 2 = AAC-LC */
  objectType: number
  /** 采样率 */
  rate: number
  channels: number
  /** 一共多少个包，每包 1024 个采样 */
  count: number
  /** 每个包在 data 里的位置和字节数 */
  offsets: number[]
  sizes: number[]
  data: Uint8Array
}

const RATES = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350]

interface Box { type: string; at: number; body: number; end: number }

function* boxes(v: DataView, from: number, to: number): Generator<Box> {
  let at = from
  while (at + 8 <= to) {
    let size = v.getUint32(at), head = 8
    const type = String.fromCharCode(v.getUint8(at + 4), v.getUint8(at + 5), v.getUint8(at + 6), v.getUint8(at + 7))
    if (size === 1 && at + 16 <= to) { size = Number(v.getBigUint64(at + 8)); head = 16 }
    else if (size === 0) size = to - at
    if (size < head) return
    yield { type, at, body: at + head, end: Math.min(at + size, to) }
    at += size
  }
}

function find(v: DataView, box: Box, ...path: string[]): Box | null {
  let now: Box = box
  for (const type of path) {
    let next: Box | null = null
    for (const b of boxes(v, now.body, now.end)) if (b.type === type) { next = b; break }
    if (!next) return null
    now = next
  }
  return now
}

/** esds 里是一层套一层的「标签 + 长度 + 内容」，找到 5 号标签就是 AAC 的参数 */
function audioConfig(v: DataView, esds: Box): { objectType: number; rate: number; channels: number } | null {
  let p = esds.body + 4
  while (p < esds.end) {
    const tag = v.getUint8(p++)
    let len = 0, more = true
    while (more && p < esds.end) { const b = v.getUint8(p++); len = (len << 7) | (b & 127); more = b > 127 }
    if (tag === 3) { // 编号 2 字节 + 标志 1 字节，标志决定后面还有没有别的
      const flags = v.getUint8(p + 2)
      p += 3
      if (flags & 0x80) p += 2
      if (flags & 0x40) p += 1 + v.getUint8(p)
      if (flags & 0x20) p += 2
    } else if (tag === 4) p += 13
    else if (tag === 5) {
      const bits = v.getUint16(p), rate = RATES[(bits >> 7) & 15]
      return rate ? { objectType: bits >> 11, rate, channels: (bits >> 3) & 15 } : null
    } else p += len
  }
  return null
}

/** 不是 mp4，或者里面没有 AAC，返回 null */
export function readAac(buf: ArrayBuffer): Aac | null {
  try { return read(buf) } catch (e) {
    if (e instanceof RangeError) return null // 文件坏了，读过了头
    throw e
  }
}

function read(buf: ArrayBuffer): Aac | null {
  const v = new DataView(buf)
  const top = [...boxes(v, 0, buf.byteLength)]
  const moov = top.find((b) => b.type === 'moov')
  if (!moov) return null

  for (const trak of boxes(v, moov.body, moov.end)) {
    if (trak.type !== 'trak') continue
    const stbl = find(v, trak, 'mdia', 'minf', 'stbl'), tkhd = find(v, trak, 'tkhd'), stsd = stbl && find(v, stbl, 'stsd')
    if (!stbl || !tkhd || !stsd) continue
    const mp4a = [...boxes(v, stsd.body + 8, stsd.end)].find((b) => b.type === 'mp4a')
    if (!mp4a) continue
    const esds = [...boxes(v, mp4a.body + 28, mp4a.end)].find((b) => b.type === 'esds')
    const config = esds && audioConfig(v, esds)
    if (!config) continue

    const offsets: number[] = [], sizes: number[] = []
    // 下载不全的文件，末尾的包会指到外面去，不要
    const add = (at: number, size: number) => { if (at + size <= buf.byteLength) { offsets.push(at); sizes.push(size) } }
    plain(v, stbl, add)
    const id = v.getUint32(tkhd.body + (v.getUint8(tkhd.body) === 1 ? 20 : 12))
    const size = defaultSize(v, moov, id)
    for (const moof of top) if (moof.type === 'moof') fragment(v, moof, id, size, add)
    return { ...config, count: sizes.length, offsets, sizes, data: new Uint8Array(buf) }
  }
  return null
}

/** 普通 mp4：包的大小、每块几个包、每块在哪，分在三张表里 */
function plain(v: DataView, stbl: Box, add: (at: number, size: number) => void) {
  const stsz = find(v, stbl, 'stsz'), stsc = find(v, stbl, 'stsc')
  const stco = find(v, stbl, 'stco'), co64 = find(v, stbl, 'co64'), table = stco ?? co64
  if (!stsz || !stsc || !table) return
  const same = v.getUint32(stsz.body + 4), total = v.getUint32(stsz.body + 8)
  const runs = v.getUint32(stsc.body + 4), chunks = v.getUint32(table.body + 4)
  let n = 0, run = 0
  for (let c = 0; c < chunks && n < total; c++) {
    while (run + 1 < runs && c + 1 >= v.getUint32(stsc.body + 8 + (run + 1) * 12)) run++
    let at = stco ? v.getUint32(table.body + 8 + c * 4) : Number(v.getBigUint64(table.body + 8 + c * 8))
    for (let k = v.getUint32(stsc.body + 12 + run * 12); k > 0 && n < total; k--, n++) {
      const size = same || v.getUint32(stsz.body + 12 + n * 4)
      add(at, size)
      at += size
    }
  }
}

function defaultSize(v: DataView, moov: Box, id: number): number {
  const mvex = find(v, moov, 'mvex')
  if (mvex) for (const b of boxes(v, mvex.body, mvex.end)) {
    if (b.type === 'trex' && v.getUint32(b.body + 4) === id) return v.getUint32(b.body + 16)
  }
  return 0
}

/** 分片 mp4：每一片自带一张包大小的表 */
function fragment(v: DataView, moof: Box, id: number, trexSize: number, add: (at: number, size: number) => void) {
  for (const traf of boxes(v, moof.body, moof.end)) {
    const tfhd = traf.type === 'traf' && find(v, traf, 'tfhd')
    if (!tfhd || v.getUint32(tfhd.body + 4) !== id) continue
    const flags = v.getUint32(tfhd.body) & 0xffffff
    let p = tfhd.body + 8, base = moof.at, size = trexSize
    if (flags & 1) { base = Number(v.getBigUint64(p)); p += 8 }
    if (flags & 2) p += 4
    if (flags & 8) p += 4
    if (flags & 16) size = v.getUint32(p)

    let at = base
    for (const trun of boxes(v, traf.body, traf.end)) {
      if (trun.type !== 'trun') continue
      const f = v.getUint32(trun.body) & 0xffffff
      let q = trun.body + 8
      if (f & 1) { at = base + v.getInt32(q); q += 4 }
      if (f & 4) q += 4
      for (let n = v.getUint32(trun.body + 4); n > 0; n--) {
        if (f & 0x100) q += 4
        let s = size
        if (f & 0x200) { s = v.getUint32(q); q += 4 }
        if (f & 0x400) q += 4
        if (f & 0x800) q += 4
        add(at, s)
        at += s
      }
    }
  }
}

/** 取第 from 到 to（不含）个包，每个包前面加 7 个字节的 ADTS 头，拼成一份能直接解码的 .aac */
export function toAdts(aac: Aac, from = 0, to = aac.count): ArrayBuffer {
  let total = 0
  for (let i = from; i < to; i++) total += aac.sizes[i] + 7
  const out = new Uint8Array(total)
  const rate = RATES.indexOf(aac.rate)
  let p = 0
  for (let i = from; i < to; i++) {
    const size = aac.sizes[i], len = size + 7
    out[p] = 0xff
    out[p + 1] = 0xf1
    out[p + 2] = ((aac.objectType - 1) << 6) | (rate << 2) | (aac.channels >> 2)
    out[p + 3] = ((aac.channels & 3) << 6) | (len >> 11)
    out[p + 4] = (len >> 3) & 255
    out[p + 5] = ((len & 7) << 5) | 31
    out[p + 6] = 0xfc
    out.set(aac.data.subarray(aac.offsets[i], aac.offsets[i] + size), p + 7)
    p += len
  }
  return out.buffer
}
