import type { AddProgress, Library, Song } from './types'
import { unlock } from './key'
import { readAac, toAdts, type Aac } from './mp4'

/** 用户手里那一整段录音：43 分 24 秒，这么多个 AAC 包 */
export const RECORDING_PACKETS = 122087
/** 包数差一秒以内都算同一份（重新封装时头尾可能少几个） */
const SLACK = 47
const AUDIO = /\.(m4a|mp4|aac|mp3|wav|flac|ogg|oga|opus|webm)$/i

const isLc48k = (a: Aac) => a.objectType === 2 && a.rate === 48000 && a.channels === 2

/** 去掉空格和标点，统一字形（苹果电脑上的文件名字形是拆开的） */
const letters = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
const stem = (file: string) => letters(file.replace(/\.[^.]+$/, ''))

function byName(songs: Song[], file: string): Song | undefined {
  const name = stem(file)
  return songs.find((s) => stem(s.file) === name) ?? songs.find((s) => name.includes(letters(s.title)))
}

/** 起止包写进钥匙里：以后切点改了，旧的自然不再认 */
const keyOf = (s: Song) => `${s.id}:${s.packets[0]}-${s.packets[1]}`

export function makeLibrary(songs: Song[], key = ''): Library {
  const store = openStore()
  let near: Promise<Set<string>> | undefined
  /** 本机开发时，music/ 里有哪些歌 */
  const nearby = () => (near ??= lookNearby(songs))

  /** 单独切好的一首：是同一份 AAC 就走「取包 → ADTS」，包数对不上说明不是同一个版本，拍子会错，不收 */
  const single = (song: Song, buf: ArrayBuffer): ArrayBuffer | null => {
    const aac = readAac(buf)
    if (!aac) return buf
    if (!isLc48k(aac) || Math.abs(aac.count - (song.packets[1] - song.packets[0])) > SLACK) return null
    return toAdts(aac)
  }

  /** 正在下的，同一首不下两遍 */
  const coming = new Map<string, Promise<boolean>>()
  const fetchOne = (song: Song): Promise<boolean> => {
    let p = coming.get(song.id)
    if (!p) {
      p = (async () => {
        const r = await fetch(`songs/${String(song.n).padStart(2, '0')}.bin`)
        if (!r.ok) throw new Error(`《${song.title}》没下下来`)
        const bytes = single(song, await unlock(key, await r.arrayBuffer()))
        if (bytes) await store.put(keyOf(song), bytes)
        return !!bytes
      })().finally(() => coming.delete(song.id))
      coming.set(song.id, p)
    }
    return p
  }

  return {
    async have() {
      if (key) return new Set(songs.map((s) => s.id))
      const keys = new Set(await store.keys()), local = await nearby()
      return new Set(songs.filter((s) => keys.has(keyOf(s)) || local.has(s.id) || tucked(s)).map((s) => s.id))
    },

    async add(files, on) {
      const list = [...files], added = new Set<string>(), unknown: string[] = []
      const p: AddProgress = { done: 0, of: list.length, note: '' }
      const say = (note: string, step = 0) => { p.done += step; p.note = note; on?.({ ...p }) }
      for (const file of list) {
        say(`正在读 ${file.name}`)
        const looksAudio = AUDIO.test(file.name) || /^(audio|video)\//.test(file.type)
        const buf = looksAudio ? await file.arrayBuffer().catch(() => null) : null
        const aac = buf && readAac(buf)
        if (aac && isLc48k(aac) && Math.abs(aac.count - RECORDING_PACKETS) <= SLACK) {
          p.of += songs.length - 1
          for (const song of songs) {
            await store.put(keyOf(song), toAdts(aac, song.packets[0], Math.min(song.packets[1], aac.count)))
            added.add(song.id)
            say(`收好了 ${song.title}`, 1)
          }
          continue
        }
        const song = buf ? byName(songs, file.name) : undefined
        const bytes = song && buf && single(song, buf)
        if (song && bytes) {
          await store.put(keyOf(song), bytes)
          added.add(song.id)
          say(`收好了 ${song.title}`, 1)
        } else {
          unknown.push(file.name)
          say(`认不出 ${file.name}`, 1)
        }
      }
      // 请浏览器别在空间紧张时把歌清掉；不答应也不影响玩
      if (added.size) void globalThis.navigator?.storage?.persist?.().catch(() => false)
      return { added: [...added], unknown }
    },

    async bytes(song) {
      const kept = await store.get(keyOf(song))
      if (kept) return kept
      const inside = tucked(song)?.textContent
      if (inside) return single(song, unpack(inside))
      if (key) return (await fetchOne(song)) ? store.get(keyOf(song)) : null
      if (!(await nearby()).has(song.id)) return null
      const r = await fetch(musicUrl(song)).catch(() => null)
      return r?.ok ? single(song, await r.arrayBuffer()) : null
    },

    async fetchOwn(on, first) {
      if (!key) return { left: [], badKey: false }
      const kept = new Set(await store.keys()), todo = songs.filter((s) => !kept.has(keyOf(s)) && !tucked(s)), left: Song[] = []
      let badKey = false
      todo.sort((a, b) => Number(b === first) - Number(a === first))
      const say = () => on?.({ done: songs.length - todo.length + i, of: songs.length, note: '' })
      let i = 0
      if (todo.length) say()
      for (const song of todo) {
        if (badKey) { left.push(song); continue }
        const ok = await fetchOne(song).catch((e: unknown) => { badKey = (e as Error)?.name === 'OperationError'; return false })
        if (ok) { i++; say() } else left.push(song)
      }
      if (i) void globalThis.navigator?.storage?.persist?.().catch(() => false)
      return { left, badKey }
    },

    clear: () => store.clear(),
  }
}

/** 带歌的版本（tools/pack.mjs 打的）把每首歌夹在网页末尾 */
const tucked = (song: Song) => globalThis.document?.querySelector(`script[data-song="${song.id}"]`) ?? null
function unpack(text: string): ArrayBuffer {
  const s = atob(text.trim()), out = new Uint8Array(s.length)
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i)
  return out.buffer
}

const musicUrl = (song: Song) => `music/${encodeURIComponent(song.file)}`

/** 只有本机开发才去看 music/，网上的版本不请求 */
async function lookNearby(songs: Song[]): Promise<Set<string>> {
  const found = new Set<string>()
  if (!['localhost', '127.0.0.1'].includes(globalThis.location?.hostname)) return found
  await Promise.all(songs.map(async (s) => {
    const r = await fetch(musicUrl(s), { method: 'HEAD' }).catch(() => null)
    // 开发服务器找不到文件时会回一个网页，也是 200
    if (r?.ok && !r.headers.get('content-type')?.includes('text/html')) found.add(s.id)
  }))
  return found
}

interface Store {
  keys(): Promise<string[]>
  get(key: string): Promise<ArrayBuffer | null>
  put(key: string, bytes: ArrayBuffer): Promise<void>
  clear(): Promise<void>
}

/** 存进 IndexedDB；打不开、存不下时放在内存里，关掉网页就没了，但这一次能玩 */
function openStore(): Store {
  const memory = new Map<string, ArrayBuffer>()
  let opening: Promise<IDBDatabase | null> | undefined
  const open = () => (opening ??= new Promise((ok) => {
    try {
      const req = indexedDB.open('rhythm-game', 1)
      req.onupgradeneeded = () => req.result.createObjectStore('songs')
      req.onsuccess = () => ok(req.result)
      req.onerror = req.onblocked = () => ok(null)
    } catch { ok(null) }
  }))
  /** 做一件事并等它真的写完；出任何错都返回 undefined */
  async function run<T>(mode: IDBTransactionMode, act: (s: IDBObjectStore) => IDBRequest<T>): Promise<{ value: T } | undefined> {
    const db = await open()
    if (!db) return undefined
    return new Promise((ok) => {
      try {
        const tx = db.transaction('songs', mode), req = act(tx.objectStore('songs'))
        tx.oncomplete = () => ok({ value: req.result })
        tx.onerror = tx.onabort = () => ok(undefined)
      } catch { ok(undefined) }
    })
  }
  return {
    async keys() {
      const kept = await run('readonly', (s) => s.getAllKeys())
      return [...memory.keys(), ...(kept?.value ?? []).map(String)]
    },
    async get(key) {
      const m = memory.get(key)
      // decodeAudioData 会把交给它的那份拿走，内存里的要给副本
      if (m) return m.slice(0)
      return (await run<ArrayBuffer | undefined>('readonly', (s) => s.get(key)))?.value ?? null
    },
    async put(key, bytes) {
      if (await run('readwrite', (s) => s.put(bytes, key))) memory.delete(key)
      else memory.set(key, bytes)
    },
    async clear() {
      memory.clear()
      await run('readwrite', (s) => s.clear())
    },
  }
}
