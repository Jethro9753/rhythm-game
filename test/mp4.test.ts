import { describe, expect, it } from 'vitest'
import { readAac, toAdts } from '../src/core/mp4'
import { makeLibrary, RECORDING_PACKETS } from '../src/core/library'
import type { AddProgress } from '../src/core/types'
import { fakeSong } from './songs'

// —— 现场拼 mp4，不用真歌 ——
type Bytes = number[] | Uint8Array
const u16 = (n: number) => [n >> 8, n & 255]
const u32 = (n: number) => [n >>> 24, (n >> 16) & 255, (n >> 8) & 255, n & 255]
function join(...parts: Bytes[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0))
  let at = 0
  for (const p of parts) { out.set(p, at); at += p.length }
  return out
}
const box = (type: string, ...parts: Bytes[]) => { const b = join(...parts); return join(u32(b.length + 8), [...type].map((c) => c.charCodeAt(0)), b) }
const zeros = (n: number) => new Uint8Array(n)

// 参数 0x1190：AAC-LC、48000、立体声
const esds = box('esds', zeros(4), [3, 0x80, 0x80, 0x80, 25, 0, 1, 0, 4, 17, 0x40, 0x15], zeros(11), [5, 2, 0x11, 0x90, 6, 1, 2])
const stsd = box('stsd', u32(0), u32(1), box('mp4a', zeros(6), u16(1), zeros(8), u16(2), u16(16), zeros(4), u32(48000 * 65536), esds))
const trak = (tables: Bytes) => box('trak', box('tkhd', u32(0), zeros(8), u32(1), zeros(68)), box('mdia', box('minf', box('stbl', stsd, tables))))

/** 普通 mp4：每块 per 个包 */
function plainMp4(packets: Uint8Array[], per = 3): ArrayBuffer {
  const mdat = box('mdat', ...packets), at: number[] = []
  let p = 8
  packets.forEach((k, i) => { if (i % per === 0) at.push(p); p += k.length })
  const left = packets.length % per, runs = left && at.length > 1 ? [[1, per], [at.length, left]] : [[1, left || per]]
  const tables = join(
    box('stsz', u32(0), u32(0), u32(packets.length), join(...packets.map((k) => u32(k.length)))),
    box('stsc', u32(0), u32(runs.length), join(...runs.map(([a, n]) => [...u32(a), ...u32(n), ...u32(1)]))),
    box('stco', u32(0), u32(at.length), join(...at.map((a) => u32(a)))),
  )
  return join(mdat, box('moov', trak(tables))).buffer as ArrayBuffer
}

/** 分片 mp4：每片 per 个包 */
function fragMp4(packets: Uint8Array[], per = 4): ArrayBuffer {
  const parts: Uint8Array[] = [box('moov', trak([]), box('mvex', box('trex', u32(0), u32(1), u32(1), u32(1024), u32(0), u32(0))))]
  for (let i = 0; i < packets.length; i += per) {
    const some = packets.slice(i, i + per)
    const moof = (offset: number) => box('moof', box('mfhd', zeros(8)), box('traf',
      box('tfhd', u32(0x020038), u32(1), u32(1024), u32(some[0].length), u32(0)),
      box('trun', u32(0x201), u32(some.length), u32(offset), join(...some.map((k) => u32(k.length))))))
    parts.push(moof(moof(0).length + 8), box('mdat', ...some))
  }
  return join(...parts).buffer as ArrayBuffer
}

const packets = (n: number) => Array.from({ length: n }, (_, i) => Uint8Array.from({ length: 5 + (i % 7) }, (_, k) => (i * 31 + k) & 255))
const some = packets(23)
/** 按头里写的长度一个个拆回来 */
function split(adts: ArrayBuffer): number[][] {
  const b = new Uint8Array(adts), out: number[][] = []
  for (let p = 0; p < b.length;) {
    expect([b[p], b[p + 1]]).toEqual([0xff, 0xf1])
    const len = ((b[p + 3] & 3) << 11) | (b[p + 4] << 3) | (b[p + 5] >> 5)
    out.push([...b.subarray(p + 7, p + len)])
    p += len
  }
  return out
}
const file = (name: string, ...parts: BlobPart[]) => new File(parts, name)

describe('读 mp4', () => {
  it.each([['普通', plainMp4(some)], ['分片', fragMp4(some)], ['只有一块', plainMp4(some, 100)]])('%s mp4 的包一个不少', (_, buf) => {
    const aac = readAac(buf)!
    expect(aac).toMatchObject({ objectType: 2, rate: 48000, channels: 2, count: 23 })
    expect(split(toAdts(aac))).toEqual(some.map((p) => [...p]))
    expect(split(toAdts(aac, 5, 9))).toEqual(some.slice(5, 9).map((p) => [...p]))
    expect([...new Uint8Array(toAdts(aac, 0, 1)).subarray(0, 7)]).toEqual([0xff, 0xf1, 0x4c, 0x80, 1, 0x9f, 0xfc]) // LC、48000、双声道、长 12
  })
  it('不是 mp4、坏掉的、没下完的都不出错', () => {
    expect(readAac(new ArrayBuffer(0))).toBeNull()
    expect(readAac(Uint8Array.from({ length: 500 }, (_, i) => i).buffer)).toBeNull()
    const buf = fragMp4(some)
    for (let n = 0; n < buf.byteLength; n += 13) expect(readAac(buf.slice(0, n))?.count ?? 0).toBeLessThan(23)
  })
})

describe('曲库（没有 IndexedDB，放内存）', () => {
  const a = fakeSong(128, { id: 'a', title: '甲歌', file: '01-甲歌.m4a', packets: [100, 123] })
  const b = fakeSong(128, { id: 'b', title: '乙歌', file: '02-乙歌.m4a', packets: [200, 1200] })

  it('整段录音看内容认，不看文件名，一次收下所有歌', async () => {
    const all = packets(RECORDING_PACKETS), lib = makeLibrary([a, b]), seen: AddProgress[] = []
    const got = await lib.add([file('随便什么名字.mp4', fragMp4(all, 235))], (p) => seen.push(p))
    expect(got).toEqual({ added: ['a', 'b'], unknown: [] })
    expect(seen.at(-1)).toMatchObject({ done: 2, of: 2 })
    expect(await lib.have()).toEqual(new Set(['a', 'b']))
    expect(split((await lib.bytes(a))!)).toEqual(all.slice(100, 123).map((p) => [...p]))
  })

  it('单独的歌按名字认；别的格式存原样；认不出的说出来', async () => {
    const lib = makeLibrary([a, b])
    const got = await lib.add([
      file('01-甲歌 (1).m4a', plainMp4(some)), file('乙歌.mp3', new Uint8Array([1, 2, 3])),
      file('02-乙歌.m4a', plainMp4(some)), file('甲歌.txt', 'x'), file('别的.mp3', 'x'),
    ])
    expect(got).toEqual({ added: ['a', 'b'], unknown: ['02-乙歌.m4a', '甲歌.txt', '别的.mp3'] }) // 第三个包数对不上
    expect(split((await lib.bytes(a))!).length).toBe(23)
    expect([...new Uint8Array((await lib.bytes(b))!)]).toEqual([1, 2, 3])
  })

  it('给出去的是副本；清空以后就没有了；切点改了旧的不认', async () => {
    const lib = makeLibrary([a])
    await lib.add([file(a.file, plainMp4(some))])
    new Uint8Array((await lib.bytes(a))!).fill(0)
    expect(split((await lib.bytes(a))!).length).toBe(23)
    expect(await lib.bytes({ ...a, packets: [101, 124] })).toBeNull()
    await lib.clear()
    expect(await lib.bytes(a)).toBeNull()
    expect((await lib.have()).size).toBe(0)
  })
})
