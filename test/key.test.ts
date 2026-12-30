import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { dropKey, takeKey, unlock } from '../src/core/key'
import { makeLibrary } from '../src/core/library'
import type { AddProgress, Song } from '../src/core/types'
import data from '../src/data/songs.json'

const songs = (data as unknown as Song[]).slice(0, 4)
const newKey = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const key = newKey()
/** 和 tools/lock.mjs 写出来的一样：12 个字节随机数，后面是密文 */
async function lock(text: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12)), raw = Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
  const k = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt'])
  const body = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, new TextEncoder().encode(text))
  return new Blob([iv, body]).arrayBuffer()
}
const text = (b: ArrayBuffer | null) => (b ? new TextDecoder().decode(b) : null)

const kept = new Map<string, string>()
beforeEach(() => {
  kept.clear()
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) })
})
afterEach(() => vi.unstubAllGlobals())

describe('钥匙', () => {
  it('从链接里取下来、记住、从地址栏抹掉，下次不带也行', () => {
    const replaceState = vi.fn()
    vi.stubGlobal('history', { replaceState })
    vi.stubGlobal('location', { hash: `#k=${key}`, pathname: '/rhythm-game/', search: '' })
    expect(takeKey()).toBe(key)
    expect(replaceState).toHaveBeenCalledWith(null, '', '/rhythm-game/')
    vi.stubGlobal('location', { hash: '', pathname: '/rhythm-game/', search: '' })
    expect(takeKey()).toBe(key)
    dropKey()
    expect(takeKey()).toBe('')
  })
  it('不成样子的不认', () => {
    for (const hash of ['', '#k=', '#k=abc', `#k=${key}x`, `#${key}`]) { vi.stubGlobal('location', { hash, pathname: '/', search: '' }); expect(takeKey()).toBe('') }
  })
  it('解得开，换把钥匙就解不开', async () => {
    expect(text(await unlock(key, await lock('一首歌')))).toBe('一首歌')
    await expect(unlock(newKey(), await lock('一首歌'))).rejects.toThrow()
  })
})

describe('拿网上那份加密的歌', () => {
  const file = (u: string) => Number(/songs\/(\d\d)\.bin$/.exec(u)?.[1])
  it('没有钥匙就一次都不请求', async () => {
    const fetch = vi.fn(); vi.stubGlobal('fetch', fetch)
    const lib = makeLibrary(songs)
    expect(await lib.fetchOwn()).toEqual({ left: [], badKey: false })
    expect([await lib.bytes(songs[0]), (await lib.have()).size, fetch.mock.calls.length]).toEqual([null, 0, 0])
  })
  it('先下正要听的那首，存好以后不再下', async () => {
    const asked: number[] = [], seen: AddProgress[] = []
    vi.stubGlobal('fetch', async (u: string) => { asked.push(file(u)); return new Response(await lock(`歌${file(u)}`)) })
    const lib = makeLibrary(songs, key)
    expect((await lib.have()).size).toBe(4)
    expect(await lib.fetchOwn((p) => seen.push(p), songs[2])).toEqual({ left: [], badKey: false })
    expect(asked).toEqual([3, 1, 2, 4])
    expect(seen.map((p) => p.done)).toEqual([0, 1, 2, 3, 4])
    expect(text(await lib.bytes(songs[2]))).toBe('歌3')
    expect(await lib.fetchOwn()).toEqual({ left: [], badKey: false })
    expect(asked.length).toBe(4)
  })
  it('没下过的现下；同一首不同时下两遍，两边都拿得到', async () => {
    let n = 0
    vi.stubGlobal('fetch', async () => { n++; return new Response(await lock('歌')) })
    const lib = makeLibrary(songs, key)
    expect((await Promise.all([lib.bytes(songs[0]), lib.bytes(songs[0])])).map(text)).toEqual(['歌', '歌'])
    expect(n).toBe(1)
  })
  it('网不好的先跳过，说出差哪几首，再试只下差的', async () => {
    let bad = true; const asked: number[] = []
    vi.stubGlobal('fetch', async (u: string) => { asked.push(file(u)); if (bad && file(u) === 2) throw new TypeError('断网'); return bad && file(u) === 4 ? new Response('', { status: 404 }) : new Response(await lock('歌')) })
    const lib = makeLibrary(songs, key), r = await lib.fetchOwn()
    expect([r.left.map((s) => s.n), r.badKey]).toEqual([[2, 4], false])
    bad = false; asked.length = 0
    expect((await lib.fetchOwn()).left).toEqual([])
    expect(asked).toEqual([2, 4])
  })
  it('钥匙不对，试一首就停', async () => {
    let n = 0
    vi.stubGlobal('fetch', async () => { n++; return new Response(await lock('歌')) })
    const r = await makeLibrary(songs, newKey()).fetchOwn()
    expect([r.left.length, r.badKey, n]).toEqual([4, true, 1])
  })
})
