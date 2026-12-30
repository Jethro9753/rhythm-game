// 用真录音在无头 Chrome 里过一遍：波形、存储、计时、音效。只在本机跑，不进 vitest。
// 用法：node test/real.mjs <整段录音.mp4> <music 目录> [timing]，加 timing 只查计时和音效
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createServer } from 'vite'

const [recording, music, only] = process.argv.slice(2)
const root = path.resolve(import.meta.dirname, '..')
const asked = [] // 网页来要过哪些 music/ 文件
const sendFile = (res, file) => {
  if (!fs.existsSync(file)) { res.statusCode = 404; return res.end() }
  res.setHeader('content-type', 'audio/mp4')
  fs.createReadStream(file).pipe(res)
}
const server = await createServer({
  root, configFile: false, logLevel: 'error', optimizeDeps: { noDiscovery: true },
  server: { host: '127.0.0.1', port: 0, allowedHosts: true, hmr: false, watch: null },
  plugins: [{ name: 'files', configureServer(s) {
    s.middlewares.use((req, res, next) => {
      const url = decodeURIComponent(req.url.split('?')[0])
      if (url === '/recording') return sendFile(res, recording)
      if (url.startsWith('/music/')) { asked.push(req.headers.host); return sendFile(res, path.join(music, path.basename(url))) }
      if (url === '/blank') { res.setHeader('content-type', 'text/html'); return res.end('<!doctype html><meta charset=utf-8>') }
      next()
    })
  } }],
})
await server.listen()
const port = server.httpServer.address().port

const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'rhythm-chrome-'))
const chrome = spawn('/usr/bin/google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--remote-debugging-port=0',
  `--user-data-dir=${profile}`, '--autoplay-policy=no-user-gesture-required', '--host-resolver-rules=MAP game.test 127.0.0.1', 'about:blank'], { stdio: 'ignore' })
const gone = new Promise((ok) => chrome.once('exit', ok))
let failed = 0
try {
  const portFile = path.join(profile, 'DevToolsActivePort')
  for (let i = 0; i < 100 && !fs.existsSync(portFile); i++) await new Promise((r) => setTimeout(r, 100))
  const debug = fs.readFileSync(portFile, 'utf8').split('\n')[0]
  const tab = (await (await fetch(`http://127.0.0.1:${debug}/json`)).json()).find((t) => t.type === 'page')
  const ws = new WebSocket(tab.webSocketDebuggerUrl), waiting = new Map()
  await new Promise((ok) => { ws.onopen = ok })
  let id = 0, loaded
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data)
    if (d.id) { waiting.get(d.id)(d); waiting.delete(d.id) }
    if (d.method === 'Page.loadEventFired') loaded?.()
  }
  const send = (method, params = {}) => new Promise((ok) => { waiting.set(++id, ok); ws.send(JSON.stringify({ id, method, params })) })
  const open = async (url) => { const p = new Promise((ok) => { loaded = ok }); await send('Page.navigate', { url }); await p }
  const run = async (fn, ...args) => {
    const r = await send('Runtime.evaluate', { expression: `(${fn})(...${JSON.stringify(args)})`, awaitPromise: true, returnByValue: true })
    if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description ?? 'error')
    return r.result.result.value
  }
  await send('Page.enable')
  const check = (ok, what, detail) => { if (!ok) failed++; console.log(ok ? '通过' : '不对', what, detail === undefined ? '' : JSON.stringify(detail)) }

  const files = fs.readdirSync(music).filter((f) => f.endsWith('.m4a')).sort()
  const dataFile = path.join(root, 'src/data/songs.json')
  const songs = fs.existsSync(dataFile) ? JSON.parse(fs.readFileSync(dataFile, 'utf8')) : null
  console.log(songs ? '用 songs.json 里的切点' : '还没有 songs.json，切点从音频内容里找')

  if (only !== 'timing') {
  // —— 正式网址：拖一次整段录音 ——
  await open(`http://game.test:${port}/blank`)
  const found = await run(async (files, songs) => {
    const { readAac } = await import('/src/core/mp4.ts')
    const { makeLibrary } = await import('/src/core/library.ts')
    const rec = await (await fetch('/recording')).arrayBuffer(), all = readAac(rec)
    const cuts = []
    const same = (a, i, b, j) => {
      if (a.sizes[i] !== b.sizes[j]) return false
      for (let k = 0; k < a.sizes[i]; k++) if (a.data[a.offsets[i] + k] !== b.data[b.offsets[j] + k]) return false
      return true
    }
    let after = 0
    for (const f of files) {
      const one = readAac(await (await fetch('/music/' + encodeURIComponent(f))).arrayBuffer())
      // 开头可能是静音，都长一个样，所以拿中间的一个包去找
      const mid = one.count >> 1
      let at = -1
      for (let i = after; i < all.count && at < 0; i++) if (same(all, i, one, mid) && same(all, i + 1, one, mid + 1)) at = i - mid
      let bad = 0
      for (let k = 0; k < one.count; k++) if (!same(all, at + k, one, k)) bad++
      cuts.push({ file: f, count: one.count, at, bad })
      after = at + one.count
    }
    window.songs = songs ?? cuts.map((c, i) => ({ id: 's' + (i + 1), n: i + 1, title: c.file.slice(3, -4), file: c.file, packets: [c.at, c.at + c.count], length: (c.count * 1024) / 48000 }))
    return { total: all.count, cuts, songs: window.songs, near: (await makeLibrary(window.songs).have()).size }
  }, files, songs)
  check(found.total === 122087, '整段录音的包数', found.total)
  check(found.cuts.every((c) => c.at >= 0 && c.bad === 0), '14 个单独的文件和整段里的包一字不差', found.cuts.map((c) => [c.at, c.count, c.bad]))
  check(found.songs.every((s, i) => s.packets[0] === found.cuts[i].at && s.packets[1] - s.packets[0] === found.cuts[i].count), '切点对得上')
  check(found.near === 0, '正式网址下没拖过就是没有')

  asked.length = 0
  const added = await run(async () => {
    const { makeLibrary } = await import('/src/core/library.ts')
    const lib = makeLibrary(window.songs), notes = [], t = performance.now()
    const got = await lib.add([new File([await (await fetch('/recording')).arrayBuffer()], 'x.bin.mp4')], (p) => notes.push(p.done + '/' + p.of))
    return { n: got.added.length, unknown: got.unknown, last: notes.at(-1), ms: Math.round(performance.now() - t) }
  })
  check(added.n === 14 && added.last === '14/14', '拖一次整段录音收下 14 首', added)
  await open(`http://game.test:${port}/blank?again`)
  const again = await run(async (songs) => {
    window.songs = songs
    const { makeLibrary } = await import('/src/core/library.ts')
    window.lib = makeLibrary(songs)
    return (await lib.have()).size
  }, found.songs)
  check(again === 14, '刷新后还在', again)
  check(!asked.length, '正式网址没有请求 music/', asked.length)

  // —— 波形 ——
  for (const n of [1, 9, 14]) {
    const r = await run(async (n) => {
      const { readAac, toAdts } = await import('/src/core/mp4.ts')
      const song = songs[n - 1], ctx = new OfflineAudioContext(2, 1, 48000)
      const raw = await (await fetch('/music/' + encodeURIComponent(song.file))).arrayBuffer()
      const mine = await lib.bytes(song), cut = toAdts(readAac(raw))
      const x = new Uint8Array(mine), y = new Uint8Array(cut)
      const sameBytes = x.length === y.length && x.every((v, i) => v === y[i])
      const A = await ctx.decodeAudioData(mine), B = await ctx.decodeAudioData(raw) // B：浏览器自己按 m4a 解
      const a = A.getChannelData(0), b = B.getChannelData(0), out = []
      for (const part of [0.1, 0.5, 0.9]) {
        const from = Math.floor(a.length * part), len = 9600
        let best = 0, most = -Infinity
        for (let d = -2400; d <= 2400; d++) {
          let s = 0
          for (let i = 0; i < len; i += 1) s += a[from + i] * b[from + i + d]
          if (s > most) { most = s; best = d }
        }
        let err = 0, all = 0
        for (let i = 0; i < len; i++) { err += (a[from + i] - b[from + i + best]) ** 2; all += a[from + i] ** 2 }
        out.push({ ms: +(best / 48).toFixed(3), err: +Math.sqrt(err / all).toExponential(1) })
      }
      return { sameBytes, frames: A.length - (song.packets[1] - song.packets[0]) * 1024, m4aFrames: B.length - A.length, out }
    }, n)
    check(r.sameBytes && r.out.every((o) => Math.abs(o.ms) <= 2 && o.err < 0.01), `第 ${n} 首波形`, r)
  }

  // —— 本机开发：直接从 music/ 取 ——
  await open(`http://127.0.0.1:${port}/blank`)
  const near = await run(async (songs) => {
    const { makeLibrary } = await import('/src/core/library.ts')
    const lib = makeLibrary(songs)
    return [(await lib.have()).size, (await lib.bytes(songs[8]))?.byteLength > 1e6]
  }, found.songs)
  check(near[0] === 14 && near[1], '本机开发不用拖', near)
  } else await open(`http://127.0.0.1:${port}/blank`)

  // —— 计时：放一首每半秒「哒」一下的假歌，录下真正送出去的声音，和 time() 对 ——
  const sync = await run(async () => {
    const rate = 48000, secs = 40, pcm = new Int16Array(rate * secs)
    for (let k = 0; k < secs * 2; k++) for (let i = 0; i < 40; i++) pcm[k * rate / 2 + i] = 20000 // 第 k 下在 k/2 秒
    const head = new DataView(new ArrayBuffer(44)), put = (at, s) => [...s].forEach((c, i) => head.setUint8(at + i, c.charCodeAt(0)))
    put(0, 'RIFF'); head.setUint32(4, 36 + pcm.byteLength, true); put(8, 'WAVEfmt '); head.setUint32(16, 16, true); head.setUint16(20, 1, true)
    head.setUint16(22, 1, true); head.setUint32(24, rate, true); head.setUint32(28, rate * 2, true); head.setUint16(32, 2, true); head.setUint16(34, 16, true)
    put(36, 'data'); head.setUint32(40, pcm.byteLength, true)
    const wav = await new Blob([head, pcm]).arrayBuffer()

    // 在送往喇叭的最后一步旁边接一个录音的
    const src = URL.createObjectURL(new Blob([`registerProcessor('rec', class extends AudioWorkletProcessor {
      process([i]) { const c = i[0]; if (c) for (let k = 0; k < c.length; k++) { if (c[k] > .1 && !this.on) { this.on = 1; this.port.postMessage((currentFrame + k) / sampleRate) } else if (c[k] < .01) this.on = 0 } return true } })`], { type: 'text/javascript' }))
    let ctx
    const clicks = [], connect = AudioNode.prototype.connect
    AudioNode.prototype.connect = function (to, ...r) {
      if (to === this.context.destination && !(this.context instanceof OfflineAudioContext) && !ctx) {
        ctx = this.context
        ctx.audioWorklet.addModule(src).then(() => { const n = new AudioWorkletNode(ctx, 'rec'); n.port.onmessage = (e) => clicks.push(e.data); connect.call(this, n) })
      }
      return connect.call(this, to, ...r)
    }
    const { makePlayer } = await import('/src/core/player.ts')
    const player = makePlayer({ bytes: async () => wav.slice(0) }), song = { id: 'click', title: '哒', tonic: 0, minor: false }
    const wait = (ms) => new Promise((r) => setTimeout(r, ms)), frame = () => new Promise(requestAnimationFrame)
    await player.unlock()
    await wait(300)
    const report = {}
    /** 最近一次「哒」真正响在声卡的哪一刻，反推此刻该听到歌的哪里，和 time() 比；取多次的中位数和最大 */
    async function error() {
      clicks.length = 0
      while (clicks.length < 3) await frame()
      const errs = []
      for (let i = 0; i < 90; i++) {
        await frame()
        const o = ctx.getOutputTimestamp(), c = clicks.at(-1), t = player.time(o.performanceTime)
        const real = o.contextTime - c, d = (((t - real) % 0.5) + 0.75) % 0.5 - 0.25
        errs.push(d * 1000)
      }
      return { mid: +errs.slice().sort((a, b) => a - b)[45].toFixed(2), max: +Math.max(...errs.map(Math.abs)).toFixed(2) }
    }
    await player.play(song, { lead: 1 })
    report.lead = +player.time().toFixed(2)
    let back = 0, last = -Infinity, rough = 0, lastP = 0
    for (let i = 0; i < 240; i++) {
      await frame()
      const p = performance.now(), t = player.time(p)
      if (t < last) back++
      if (i > 60) rough = Math.max(rough, Math.abs((t - last) * 1000 - (p - lastP)))
      last = t; lastP = p
    }
    report.back = back; report.rough = +rough.toFixed(2)
    report.playing = await error()
    player.pause()
    const p1 = player.time(); await wait(700); const p2 = player.time()
    report.pauseHeld = p1 === p2 && !player.playing
    player.resume(0.8)
    report.resumeFrom = +(player.time() - p1).toFixed(2)
    report.resumed = await error()
    const stop = performance.now() + 2500; while (performance.now() < stop); // 主线程卡死两秒半
    report.jamStep = +(player.time() - last).toFixed(1)
    report.jammed = await error()
    await ctx.suspend(); const s1 = player.time(); await wait(1000); report.suspendHeld = +((player.time() - s1) * 1000).toFixed(1)
    await ctx.resume(); report.awake = await error()
    await player.play(song, { from: 3, loop: [3, 5], fade: 0.2 })
    let lo = 99, hi = 0
    for (let i = 0; i < 330; i++) { await frame(); const t = player.time(); if (i > 30) { lo = Math.min(lo, t); hi = Math.max(hi, t) } }
    report.loop = [+lo.toFixed(2), +hi.toFixed(2)]
    // 在循环的后半截暂停、继续，等它绕回前半截再来一次：位置不跳，声音马上接上（下一声「哒」按时响）
    report.loopJump = 0
    report.loopSound = []
    for (const where of [4.5, 3.3]) {
      while (Math.abs(player.time() - where) > 0.05) await frame()
      player.pause()
      const was = player.time()
      clicks.length = 0
      player.resume()
      report.loopJump = Math.max(report.loopJump, Math.abs(player.time() - was))
      await wait(600)
      report.loopSound.push(clicks.length > 0)
    }
    player.muffle(1); await wait(100); player.muffle(0)
    for (const j of ['perfect', 'great', 'good', 'bad', 'miss']) player.fx.hit(j, 10)
    player.stop(0.1); report.stopped = !player.playing && player.time() === player.time()
    // 连着点两首：只放最后那首
    const a = player.play(song), b = player.play(song, { from: 10 }); await Promise.all([a, b]); await wait(300)
    report.lastWins = player.time() > 10 && player.time() < 11
    player.stop()
    return report
  })
  check(sync.back === 0 && sync.rough < 2, '时间平滑、不倒退', { back: sync.back, rough: sync.rough })
  check(['playing', 'resumed', 'jammed', 'awake'].every((k) => Math.abs(sync[k].mid) < 3), '听到的和算出的（毫秒）', sync)
  check(sync.pauseHeld && Math.abs(sync.suspendHeld) < 30 && sync.lastWins && sync.stopped, '暂停、停止、连点')
  check(sync.lead < -0.9 && sync.resumeFrom < -0.7 && sync.loop[0] >= 3 && sync.loop[1] <= 5 && sync.loopJump < 0.1 && sync.loopSound.every(Boolean), '倒数和循环', [sync.loopJump, sync.loopSound])

  // —— 音效：离线算出来，量音量和亮度 ——
  const fx = await run(async () => {
    const { makeFx } = await import('/src/core/fx.ts')
    const out = {}
    async function render(name, act) {
      const ctx = new OfflineAudioContext(1, 48000 * 1.5, 48000)
      act(makeFx(ctx, ctx.destination, () => ({ tonic: 10, minor: true })))
      const d = (await ctx.startRendering()).getChannelData(0)
      let peak = 0, end = 0, sum = 0, diff = 0
      d.forEach((v, i) => { peak = Math.max(peak, Math.abs(v)); if (Math.abs(v) > 0.01) end = i; sum += v * v; if (i) diff += (v - d[i - 1]) ** 2 })
      // 亮度：差分能量比总能量，换算成赫兹
      out[name] = { peak: +peak.toFixed(2), ms: Math.round(end / 48), bright: Math.round(Math.sqrt(diff / sum) * 48000 / 2 / Math.PI) }
    }
    for (let i = 0; i < 6; i++) await render('key' + i, (f) => f.key(i, 6))
    await render('wrong', (f) => f.wrong())
    for (const c of [1, 8, 16, 28]) await render('perfect' + c, (f) => f.hit('perfect', c))
    for (const j of ['great', 'good', 'bad', 'miss']) await render(j, (f) => f.hit(j, 0))
    for (const n of [3, 0]) await render('count' + n, (f) => f.count(n))
    for (const k of ['move', 'ok', 'back']) await render(k, (f) => f.ui(k))
    return out
  })
  console.table(fx)
  check(Object.values(fx).every((v) => v.peak > 0.03 && v.peak < 1.3), '音效都有声、不过头')
} catch (e) { failed++; console.error(e) } finally {
  chrome.kill()
  await gone
  await server.close()
  fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5 })
}
console.log(failed ? `${failed} 处不对` : '全部通过')
process.exit(failed ? 1 : 0)
