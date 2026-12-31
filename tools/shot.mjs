// 截图：node tools/shot.mjs '<JSON>'，JSON = [{w,h,url,do:[{still:{song,at}}|{eval}|{wait}|{key}|{shot,clip}|{save,as}]}]
// 用无头 Chrome 打开 dist/index.html。没有显卡时会很慢，但画面是对的
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'

const dist = path.resolve(process.env.DIST || 'dist'), out = path.resolve(process.env.OUT || 'shots')
fs.mkdirSync(out, { recursive: true })
const types = { '.html': 'text/html', '.js': 'text/javascript', '.m4a': 'audio/mp4' }
const srv = http.createServer((q, r) => { const u = decodeURIComponent(new URL(q.url, 'http://x').pathname); let p = u.startsWith('/music/') ? path.resolve('.' + u) : path.join(dist, u); if (u.startsWith('/music/') && !fs.existsSync(p)) { r.statusCode = 404; r.end(); return } if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) p = path.join(dist, 'index.html'); r.setHeader('content-type', types[path.extname(p)] || 'application/octet-stream'); fs.createReadStream(p).pipe(r) })
await new Promise(r => srv.listen(0, '127.0.0.1', r))
const prof = fs.mkdtempSync('/tmp/rhythm-shot-')
const ch = spawn(process.env.CHROME || '/usr/bin/google-chrome', ['--headless=new', '--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required', '--remote-debugging-port=0', '--hide-scrollbars', '--no-first-run', '--disable-extensions', '--mute-audio', '--user-data-dir=' + prof, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] })
const ws = await new Promise((ok, no) => { let b = ''; const t = setTimeout(() => no(new Error('Chrome 没起来 ' + b.slice(-300))), 30000); ch.stderr.on('data', d => { b += d; const m = b.match(/ws:\/\/\S+/); if (m) { clearTimeout(t); ok(m[0]) } }) })
const c = new WebSocket(ws); await new Promise(r => (c.onopen = r))
let id = 0; const wait = new Map(), logs = []
c.onmessage = e => { const m = JSON.parse(e.data); if (m.id) { const p = wait.get(m.id); wait.delete(m.id); m.error ? p.no(new Error(JSON.stringify(m.error))) : p.ok(m.result) } else if (m.method === 'Runtime.exceptionThrown') logs.push('出错 ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text).slice(0, 700)); else if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type)) logs.push(m.params.type + ' ' + m.params.args.map(a => a.value ?? a.description).join(' ').slice(0, 900)) }
const send = (method, params = {}, sessionId) => new Promise((ok, no) => { const i = ++id; wait.set(i, { ok, no }); c.send(JSON.stringify({ id: i, method, params, sessionId })) })
const zz = ms => new Promise(r => setTimeout(r, ms)), T0 = Date.now(), at = () => ((Date.now() - T0) / 1000).toFixed(1) + 's'
const KEY = { Left: 37, Up: 38, Right: 39, Down: 40, Space: 32, Enter: 13, Escape: 27 }
try {
  for (const j of JSON.parse(process.argv[2])) {
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' }), { sessionId: S } = await send('Target.attachToTarget', { targetId, flatten: true })
    await send('Runtime.enable', {}, S); await send('Page.enable', {}, S)
    await send('Emulation.setDeviceMetricsOverride', { width: j.w || 960, height: j.h || 540, deviceScaleFactor: j.dpr || 1, mobile: false }, S)
    await send('Page.navigate', { url: `http://127.0.0.1:${srv.address().port}/${j.url ?? '?still'}` }, S)
    const ev = async s => { const r = await send('Runtime.evaluate', { expression: s, awaitPromise: true, returnByValue: true }, S); if (r.exceptionDetails) logs.push('执行出错 ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text).slice(0, 500)); return r.result?.value }
    for (let i = 0; i < 200 && !(await ev('!!(window.__still||window.__app)')); i++) await zz(100)
    for (const s of j.do) {
      if (s.still) { const v = await ev(`__still(${JSON.stringify(s.still)})`); console.log(at(), JSON.stringify(s.still), JSON.stringify(v)) }
      if (s.film) for (let i = 0; i < s.film.n; i++) { await ev(`__next(${s.film.dt})`); const r = await send('Page.captureScreenshot', { format: 'jpeg', quality: 80 }, S); fs.writeFileSync(path.join(out, `${s.film.name}-${String(i).padStart(2, '0')}.jpg`), Buffer.from(r.data, 'base64')) }
      if (s.wait) await zz(s.wait)
      if (s.eval) { const v = await ev(s.eval); if (s.print) console.log(s.print, JSON.stringify(v)) }
      if (s.key) for (const t of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type: t, key: s.key === 'Space' ? ' ' : KEY[s.key] > 36 && KEY[s.key] < 41 ? 'Arrow' + s.key : s.key, code: KEY[s.key] > 36 && KEY[s.key] < 41 ? 'Arrow' + s.key : s.key, windowsVirtualKeyCode: KEY[s.key] }, S)
      if (s.click) for (const t of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type: t, x: s.click[0], y: s.click[1], button: 'left', clickCount: 1 }, S)
      if (s.save) fs.writeFileSync(path.join(out, s.as), Buffer.from((await ev(s.save)).split(',')[1], 'base64')) // 算出一个 data URL，存成文件
      if (s.shot) { const r = await send('Page.captureScreenshot', { format: 'jpeg', quality: 90, ...(s.clip ? { clip: { x: s.clip[0], y: s.clip[1], width: s.clip[2], height: s.clip[3], scale: s.zoom || 1 } } : {}) }, S); fs.writeFileSync(path.join(out, s.shot + '.jpg'), Buffer.from(r.data, 'base64')) }
    }
    await send('Target.closeTarget', { targetId })
  }
} catch (e) { console.log('ERR', e.message) }
console.log([...new Set(logs)].slice(0, 10).join('\n') || '没有报错', at())
c.close(); ch.kill(); srv.close(); await zz(300); fs.rmSync(prof, { recursive: true, force: true, maxRetries: 8, retryDelay: 200 }); process.exit(0)
