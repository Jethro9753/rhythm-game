import { offsetFrom } from '../core/calibrate'
import { makeChart } from '../core/chart'
import { beatAt, timeAt } from '../core/clock'
import { makeGame } from '../core/game'
import { dropKey } from '../core/key'
import { best, pouch, record } from '../core/records'
import { loadSettings, saveSettings } from '../core/settings'
import type { Dir, Game, GameEvent, Library, Player, Result, Song } from '../core/types'
import type { Keys } from '../hud/keys'
import type { Gl } from '../stage/gl'
import { col, ink } from '../stage/kit'
import type { Stage } from '../stage/stage'
import titles from './titles.json'
import { cheer, HEAT, ICON, JUDGES, LEVELS, mmss, RANK_SAY, wan } from './words'

type Mode = 'hello' | 'pick' | 'play' | 'pause' | 'result' | 'set' | 'tune'
const FONTS: Record<string, [string, number]> = { hei: ['GHei', 1], song: ['GSong', 0.9], brush: ['GBrush', 1.06], wild: ['GWild', 1.18], grass: ['GGrass', 1.28], cute: ['GCute', 1], fat: ['GFat', 1], wei: ['GWei', 1], lub: ['GLub', 1] }
const face = (s: Song) => FONTS[(titles as Record<string, { font: string }>)[s.n]?.font ?? 'hei']
const DIRS: Record<string, Dir> = { ArrowLeft: 0, ArrowDown: 1, ArrowUp: 2, ArrowRight: 3, KeyA: 0, KeyS: 1, KeyW: 2, KeyD: 3 }

const el = (html: string) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild as HTMLElement }
const replay = (e: Element, ...c: string[]) => { e.classList.remove('go', 'in', ...c); void (e as HTMLElement).offsetWidth; e.classList.add(...c) }

export function startApp(o: { songs: Song[]; gl: Gl; stage: Stage; keys: Keys; library: Library; player: Player }) {
  const { songs, gl, stage, keys, library, player } = o
  const ui = document.querySelector<HTMLElement>('#ui')!
  const set = loadSettings()
  const save = () => saveSettings(set)
  let mode: Mode = 'hello', cur = 8, have = new Set<string>(), game: Game | null = null, auto = false, silent = false, ended = 0
  let building = false, virt = 0, stopped = 0, unlocked = false, shown = -1, counted = 9
  const song = () => songs[cur]

  // ---------- 界面骨架 ----------
  const veil = el('<div id="veil"><span>搭台子呢，马上</span></div>'); document.body.append(veil)
  const hello = el(`<div class="layer"><div class="shade"></div><div class="hero hi"><h1 style="font-family:GFat;font-size:10.5em" class="big">${[...ink('fat', '小克蹦迪')].map(c => `<b style="font-weight:400;display:inline-block">${c}</b>`).join('')}</h1><div class="meta">14 首歌，14 个场子</div><div class="meta" style="margin-top:2.2em;font-size:1.5em"><span>按 <kbd>空格</kbd> 开蹦</span></div></div></div>`)
  const pick = el(`<div class="layer"><div class="shade"></div><div class="logo"><b>小</b><b>克</b><b>蹦</b><b>迪</b></div><div class="wheel"></div>
    <div class="hero"><div class="no num"><span></span><i></i></div><h1></h1><div class="meta"></div><div class="levels on">${LEVELS.map(l => `<button data-l="${l.id}">${l.name}</button>`).join('')}</div><div class="say"></div></div>
    <div class="foot"><span><kbd>↑</kbd><kbd>↓</kbd> 换歌</span><span><kbd>←</kbd><kbd>→</kbd> 换难度</span><button class="on start"><kbd>空格</kbd> 开始</button><button class="on auto"><kbd>A</kbd> 看它自己跳</button></div>
    <div class="corner on"><span class="saved"></span><button class="full">全屏</button><button class="setb">设置</button></div>
    <button class="need on"></button></div>`)
  const hud = el(`<div class="layer"><div class="line"></div><div class="name"></div><div class="score"><div class="num">0</div><div class="lamps"><i></i><i></i><i></i><i></i></div><div class="bag"><span data-k="dumpling">${ICON.dumpling}<b class="num">0</b></span><span data-k="rack">${ICON.rack}<b class="num">0</b></span></div></div><div class="card"><h2></h2><p></p></div><div class="late"></div><div class="tip"></div></div>`)
  const pause = el(`<div class="layer on"><div class="mid"><h3>歇会儿</h3><div class="list"><button data-a="go">接着蹦</button><button data-a="again">从头来</button><button data-a="out">换一首</button></div></div></div>`)
  const end = el(`<div class="layer on"><div class="shade"></div><div class="end"><div class="rank num"></div><div class="say"></div><div class="pts num"></div><div class="loot"></div><div class="tally"></div><div class="act"><button class="main" data-a="again">再来一次 <kbd>空格</kbd></button><button data-a="out">换一首 <kbd>Esc</kbd></button></div></div></div>`)
  const sets = el(`<div class="layer on"><div class="mid" style="width:33em"><h3>设置</h3>
    <label class="row"><span>音乐</span><input type="range" min="0" max="100" data-s="music"><output></output></label>
    <label class="row"><span>音效</span><input type="range" min="0" max="100" data-s="fx"><output></output></label>
    <div class="row"><span>谁来喊</span><div class="seg" data-g="voice"><button data-v="m">大哥</button><button data-v="f">老妹儿</button><button data-v="off">不喊</button></div></div>
    <label class="row"><span>声音延迟</span><input type="range" min="-200" max="300" step="5" data-s="offset"><output></output></label>
    <div class="row"><span>画质</span><div class="seg" data-g="quality"><button data-v="auto">自动</button><button data-v="high">高</button><button data-v="low">省电</button></div></div>
    <div class="row"><span>闪光</span><div class="seg" data-g="calm"><button data-v="0">正常</button><button data-v="1">少闪一点</button></div></div>
    <div class="act"><button class="main" data-a="ok">好了</button><button data-a="tune">跟拍子对一下延迟</button><button data-a="clear">清掉存的音乐</button></div></div></div>`)
  const tune = el(`<div class="layer on"><div class="mid tune"><h3>对一下延迟</h3><p>听着点，每响一下按一次空格。<br>按满 16 下就好。</p><div class="dot num">0</div><p class="r">&nbsp;</p><div class="act" style="justify-content:center"><button class="main" data-a="ok">用这个</button><button data-a="redo">重来</button><button data-a="back">不改了</button></div></div></div>`)
  ui.append(hello, pick, hud, pause, end, sets, tune)
  const q = <T extends HTMLElement = HTMLElement>(r: HTMLElement, s: string) => r.querySelector<T>(s)!
  const layers: Partial<Record<Mode, HTMLElement>> = { hello, pick, pause, result: end, set: sets, tune }
  const go = (m: Mode) => { mode = m; for (const [k, l] of Object.entries(layers)) l.classList.toggle('show', k === m); hud.classList.toggle('show', m === 'play' || m === 'pause'); keys.visible = m === 'play' || m === 'pause' }

  // ---------- 选歌 ----------
  const wheel = q(pick, '.wheel'), hero = q(pick, '.hero')
  const items = songs.map((s, i) => { const b = el(`<button class="song on"><span class="n num">${String(s.n).padStart(2, '0')}</span><span class="t">${s.title}</span></button>`); b.onclick = () => choose(i); wheel.append(b); return b })
  let loadT = 0, playT = 0
  const chorus = (s: Song) => { const p = s.parts.find(p => p.kind === 'chorus') ?? s.parts[1]; return [timeAt(s, p.at), timeAt(s, p.at + Math.min(64, p.len))] as [number, number] }
  function paint() {
    const s = song(), n = songs.length, b = best(s.id, set.level), [f, k] = face(s)
    // 窗口矮的时候，会撞上标题和下面提示的那几行不显示
    const half = innerHeight / 2 / parseFloat(getComputedStyle(pick).fontSize)
    items.forEach((e, i) => { let d = ((i - cur + n * 1.5) % n) - n / 2; if (d < -n / 2) d += n; const y = d === 0 ? 0 : d < 0 ? -14.4 + (d + 1) * 2.6 : 11.4 + (d - 1) * 2.6; e.style.transform = `translateY(calc(${y}em - 50%))`; const off = d === 0 || d < -2 || d > 3 || y < 7 - half || y > half - 6.2; e.style.opacity = off ? '0' : String(0.92 - (Math.abs(d) - 1) * 0.3); e.style.pointerEvents = off ? 'none' : 'auto' })
    const h = q(hero, 'h1')
    h.textContent = s.title; h.style.fontFamily = f; h.style.fontSize = `${(s.title.length > 6 ? 5.5 : 6.7) * k}em`
    q(hero, '.no span').textContent = String(s.n).padStart(2, '0')
    q(hero, '.meta').innerHTML = `<span><span class="num2">${s.bpm}</span> 拍</span><span class="num2">${mmss(s.length)}</span><span>${b ? `最好 <span class="num2">${b.rank}　${wan(b.score)}</span>` : '还没玩过'}</span>`
    for (const e of pick.querySelectorAll<HTMLElement>('.levels button')) e.classList.toggle('me', e.dataset.l === set.level)
    q(hero, '.say').textContent = LEVELS.find(l => l.id === set.level)!.say
    const p = pouch(); q(pick, '.saved').innerHTML = p.dumpling ? `${ICON.dumpling}<b class="num2">${wan(p.dumpling)}</b>${p.rack ? `${ICON.rack}<b class="num2">${wan(p.rack)}</b>` : ''}` : ''
  }
  function choose(i: number) {
    cur = (i + songs.length) % songs.length
    player.fx.ui('move'); paint(); replay(hero, 'in')
    clearTimeout(loadT); clearTimeout(playT)
    player.stop(0.25)
    loadT = window.setTimeout(() => { void scene() }, 160)
  }
  /** 换布景：盖一下，搭好再掀开 */
  async function scene() {
    const i = cur
    if (i !== shown) {
      veil.classList.remove('off')
      await new Promise(r => setTimeout(r, 200))
      if (i !== cur) return
      building = true; stage.load(songs[i]); shown = i
      const c = stage.set.look.ring ?? stage.set.look.key[0]
      document.documentElement.style.setProperty('--a', `#${col(c).getHexString()}`); keys.theme(c, stage.set.look.keys)
      await stage.ready
      if (shown === i) building = false
      if (i !== cur) return
    }
    virt = chorus(songs[i])[0]
    requestAnimationFrame(() => requestAnimationFrame(() => veil.classList.add('off')))
    preview()
  }
  function preview() {
    clearTimeout(playT)
    const s = song(), [a, b] = chorus(s)
    if (!unlocked || !have.has(s.id)) return
    playT = window.setTimeout(() => { if (mode === 'pick' && song() === s) void player.play(s, { from: a, loop: [a, b], fade: 0.7 }).catch(() => {}) }, 120)
  }
  const need = q(pick, '.need'), file = el('<input type="file" multiple accept=".mp4,.m4a,.mp3,.aac,.wav,.flac,.ogg" style="display:none">') as HTMLInputElement
  document.body.append(file)
  let retry: (() => void) | null = null
  need.onclick = () => (retry ? retry() : file.click()); file.onchange = () => { if (file.files?.length) void take(file.files); file.value = '' }
  function needs() { const n = songs.length - have.size; need.style.display = n ? '' : 'none'; if (n) need.innerHTML = have.size ? `<strong>还差 ${n} 首的音乐</strong>把那段 43 分钟的录音拖到这里，或者点一下选文件。` : `<strong>先放音乐</strong>把那段 43 分钟的录音拖到这里，或者点一下选文件。只要一次，存在你自己电脑里，不会上传。` }
  async function take(files: Iterable<File>) {
    need.style.display = ''; need.innerHTML = '<strong>正在拆歌</strong><span>马上好</span><div class="bar"><i></i></div>'
    try {
      const r = await library.add(files, p => { q(need, 'span').textContent = p.note; q(need, 'i').style.width = `${(100 * p.done) / Math.max(1, p.of)}%` })
      have = await library.have(); needs()
      if (!r.added.length) { need.style.display = ''; need.innerHTML = '<strong>没认出来</strong>要那段 43 分 24 秒的整段录音，或者切好的单首歌。点一下重新选。' }
      preview()
    } catch (e) { need.innerHTML = `<strong>没读成</strong>${e instanceof Error ? e.message : ''} 点一下重新选。` }
  }
  /** 主人自己的链接：把加密的歌下来存好，边下边能玩 */
  async function own() {
    retry = null
    const r = await library.fetchOwn(p => { need.style.display = ''; need.innerHTML = `<strong>正在拿歌 ${p.done} / ${p.of}</strong>已经到的可以先玩。<div class="bar"><i style="width:${(100 * p.done) / p.of}%"></i></div>` }, song()).catch(() => null)
    if (!r || !r.left.length) { needs(); return }
    need.style.display = ''; retry = () => { if (r.badKey) { dropKey(); location.reload() } else void own() }
    need.innerHTML = r.badKey ? '<strong>钥匙不对</strong>换那条完整的链接再开一次。' : `<strong>还有 ${r.left.length} 首没下下来</strong>网不太顺，点一下接着下。`
  }
  addEventListener('dragover', e => { e.preventDefault(); pick.classList.add('drop') })
  addEventListener('dragleave', e => { if (!e.relatedTarget) pick.classList.remove('drop') })
  addEventListener('drop', e => { e.preventDefault(); pick.classList.remove('drop'); if (e.dataTransfer?.files.length) { if (mode === 'hello') wake(); void take(e.dataTransfer.files) } })

  // ---------- 开打 ----------
  const late = q(hud, '.late'), card = q(hud, '.card'), tip = q(hud, '.tip'), score = q(hud, '.score .num'), line = q(hud, '.line')
  let points = 0, lost = 0, heat = 0, chanted = 0, words = ''
  /** 兜里攒了几个：按出一个 PERFECT 给一个饺子，每连中十下给一个鸡架 */
  const bag = { dumpling: 0, rack: 0 }, pocket = q(hud, '.bag')
  keys.party.got = k => {
    if (mode !== 'play' && mode !== 'pause') return
    const e = q(pocket, `[data-k=${k}]`); q(e, 'b').textContent = String(++bag[k]); replay(e, 'go'); player.fx.got(k)
  }
  let starting = false
  async function start(watch = false) {
    if (starting) return
    starting = true
    try { await begin(watch) } finally { starting = false }
  }
  async function begin(watch: boolean) {
    clearTimeout(playT); player.stop(0.12)
    const s = song()
    if (shown !== cur) await scene()
    // 歌还没下完：等它一下
    let missing = !have.has(s.id)
    if (!missing) {
      const words = q(veil, 'span'), was = words.textContent, slow = setTimeout(() => { words.textContent = '歌还在路上'; veil.classList.remove('off') }, 300)
      missing = !(await library.bytes(s).catch(() => null))
      clearTimeout(slow); veil.classList.add('off'); setTimeout(() => { words.textContent = was }, 400)
      if (s !== song()) return
    }
    clearTimeout(playT)
    auto = watch; silent = missing; ended = 0; points = 0; counted = 4; lost = 0; heat = 0; chanted = 0; bag.dumpling = bag.rack = 0
    for (const b of pocket.querySelectorAll('b')) b.textContent = '0'
    game = makeGame(s, makeChart(s, set.level), { offset: set.offset, auto })
    game.on(react)
    keys.reset(); stage.play = 1; stage.side = 0; stage.calm = set.calm
    const [f] = face(s)
    q(card, 'h2').textContent = s.title; q(card, 'h2').style.fontFamily = f; q(card, 'h2').style.fontSize = `${s.title.length > 6 ? 5.8 : 7}em`; q(card, 'p').textContent = silent ? '还没放音乐，先空蹦' : auto ? '看它自己跳' : LEVELS.find(l => l.id === set.level)!.name
    q(hud, '.name').innerHTML = `${s.title}<small>${auto ? '看它自己跳' : LEVELS.find(l => l.id === set.level)!.name}</small>`
    tip.classList.remove('show'); late.className = 'late'
    for (const i of hud.querySelectorAll('.lamps i')) i.classList.remove('on_')
    go('play'); replay(card, 'go')
    if (silent) virt = -2.8
    else try { await player.play(s, { from: 0, lead: 2.8 }) } catch { silent = true; virt = -2.8 }
    player.muffle(0)
  }
  function react(e: GameEvent) {
    const s = game!.song
    stage.on(e); keys.on(e, s)
    if (e.type === 'key') { const t = game!.turn; if (e.ok) player.fx.key(e.index, t?.keys.length ?? e.index + 1); else player.fx.wrong(); if (e.done && t) player.fx.rise(timeAt(s, t.hit) - clock()) }
    if (e.type === 'turn' && !auto && !best(s.id, set.level)) { tip.classList.toggle('show', e.turn.i < 2); tip.innerHTML = e.turn.flip.some(Boolean) ? '红色的键要<b style="font-weight:400;color:#ff8b7a">反着按</b>' : e.turn.i === 0 ? '先照着按完这一排方向键' : '光走到亮格时，拍一下空格。拍得准给个饺子，连中十下给个鸡架' }
    if (e.type === 'hit') {
      player.fx.hit(e.judge, e.combo)
      if (e.judge === 'miss') player.muffle(1); else player.duck(0.5, 0.62)
      // 字写的是什么就喊什么。紧接着热度升级的话，改喊那一句
      words = cheer(e.judge, e.combo, lost); lost = e.combo; const lift = words === JUDGES.perfect ? Math.min(1, (e.chain - 1) / 9) : 0; queueMicrotask(() => { if (words) player.fx.say(words, lift); words = '' })
      replay(score, 'bump')
      late.className = 'late'
      if (e.delta !== null && (e.judge === 'good' || e.judge === 'bad' || e.judge === 'great')) { void late.offsetWidth; late.textContent = e.delta < 0 ? '早了一点' : '晚了一点'; late.classList.add('go') }
      tip.classList.toggle('show', false)
    }
    if (e.type === 'fever') { hud.querySelectorAll('.lamps i').forEach((i, n) => i.classList.toggle('on_', n < e.level)); if (e.level > heat) { words = HEAT[e.level]; player.fx.heat(e.level) } heat = e.level }
    if (e.type === 'end') ended = performance.now() + 1500, finish(e.result)
  }
  let last: Result | null = null, fresh = false
  /** 挣了几个鸡架。最后一个可能还在天上飞，没落进兜里 */
  const racks = (r: Result) => Math.max(bag.rack, Math.floor(r.maxCombo / 10))
  function finish(r: Result) { last = r; fresh = record(r); if (!r.auto) pouch({ dumpling: r.counts.perfect, rack: racks(r) }) }
  function results() {
    const r = last!
    q(end, '.rank').textContent = r.rank; q(end, '.say').textContent = r.auto ? '这是它自己跳的，换你来' : RANK_SAY[r.rank]
    q(end, '.pts').innerHTML = `${wan(r.score)}${fresh ? '<small>新纪录</small>' : ''}`
    q(end, '.loot').innerHTML = r.counts.perfect ? `${ICON.dumpling}<span>挣了 <b class="num2">${r.counts.perfect}</b> 个饺子</span>${racks(r) ? `${ICON.rack}<span><b class="num2">${racks(r)}</b> 个鸡架</span>` : ''}` : ''
    player.fx.say({ SS: '成精了', S: '嘎嘎带劲', A: '老带劲了', B: '贼带劲', C: '再来一锅', D: '再来一锅' }[r.rank])
    q(end, '.tally').innerHTML = (['perfect', 'great', 'good', 'bad', 'miss'] as const).map(j => `<b class="num">${r.counts[j]}</b><span>${JUDGES[j]}</span>`).join('') + `<b class="num">${r.maxCombo}</b><span>最长连击</span>`
    q(end, '.end').classList.add('show_'); stage.play = 0; stage.side = 1; go('result')
  }
  const leave = () => { player.stop(0.3); game = null; stage.play = 0; stage.side = 1; keys.reset(); paint(); go('pick'); void scene() }
  const hold = () => { if (mode !== 'play' || ended) return; if (!silent) player.pause(); stopped = clock(); q(pause, '.list').querySelectorAll('button').forEach((b, i) => b.classList.toggle('me', i === 0)); go('pause') }
  const carry = () => { go('play'); if (silent) virt = stopped - 1.2; else player.resume(1.2) }

  // ---------- 设置、校准 ----------
  let backTo: Mode = 'pick'
  const openSet = () => { backTo = mode; for (const i of sets.querySelectorAll<HTMLInputElement>('input')) { const k = i.dataset.s as 'music' | 'fx' | 'offset'; i.value = String(k === 'offset' ? set.offset : Math.round(set[k] * 100)); mark(i) } segs(); go('set') }
  const mark = (i: HTMLInputElement) => { i.style.setProperty('--v', `${((+i.value - +i.min) / (+i.max - +i.min)) * 100}%`); (i.nextElementSibling as HTMLElement).textContent = i.dataset.s === 'offset' ? `${i.value} 毫秒` : i.value }
  const segs = () => { for (const g of sets.querySelectorAll<HTMLElement>('.seg')) { const v = g.dataset.g === 'calm' ? (set.calm ? '1' : '0') : g.dataset.g === 'voice' ? set.voice : set.quality; for (const b of g.querySelectorAll<HTMLElement>('button')) b.classList.toggle('me', b.dataset.v === v) } }
  sets.addEventListener('input', e => { const i = e.target as HTMLInputElement, k = i.dataset.s as 'music' | 'fx' | 'offset'; if (!k) return; if (k === 'offset') set.offset = +i.value; else { set[k] = +i.value / 100; player.setVolume({ [k]: set[k] }) } mark(i); save() })
  sets.addEventListener('change', e => { if ((e.target as HTMLInputElement).dataset.s === 'fx') { player.fx.hit('perfect', 3); player.fx.say('PERFECT') } })
  sets.addEventListener('click', e => { const b = (e.target as HTMLElement).closest('button'); if (!b) return; const g = b.parentElement!.dataset.g; if (g === 'quality') { set.quality = b.dataset.v as typeof set.quality; fit() } if (g === 'calm') { set.calm = b.dataset.v === '1'; stage.calm = set.calm } if (g === 'voice') { set.voice = b.dataset.v as typeof set.voice; player.setCaller(set.voice); setTimeout(() => player.fx.say('贼带劲'), 250) } if (g) { segs(); save() } if (b.dataset.a === 'ok') go(backTo); if (b.dataset.a === 'tune') openTune(); if (b.dataset.a === 'clear') void library.clear().then(async () => { have = await library.have(); needs(); player.stop(0.2) }) })
  let taps: number[] = [], beeps: number[] = [], beepT = 0, found = 0
  function openTune() { player.stop(0.2); taps = []; beeps = []; found = set.offset; q(tune, '.dot').textContent = '0'; q(tune, '.r').innerHTML = '&nbsp;'; go('tune'); clearInterval(beepT); const t0 = performance.now() / 1000 + 0.6; let n = 0; beepT = window.setInterval(() => { const t = t0 + n * 0.5; if (performance.now() / 1000 >= t) { player.fx.count(n % 4 ? 1 : 0); beeps.push(performance.now() / 1000); n++ } }, 4) }
  function tapTune(t: number) { taps.push(t); q(tune, '.dot').textContent = String(Math.min(16, taps.length)); const d = q(tune, '.dot'); d.classList.add('down'); setTimeout(() => d.classList.remove('down'), 90); if (taps.length >= 8) { const r = offsetFrom(taps, beeps); found = Math.round(r.offset); q(tune, '.r').textContent = r.enough ? `你按的比声音晚 ${found} 毫秒` : '再按几下' } if (taps.length >= 16) clearInterval(beepT) }
  tune.addEventListener('click', e => { const a = (e.target as HTMLElement).closest('button')?.dataset.a; if (!a) return; if (a === 'redo') return openTune(); clearInterval(beepT); if (a === 'ok') { set.offset = found; save() } go('pick'); preview(); void a })

  // ---------- 按键 ----------
  function wake() { if (unlocked) return; unlocked = true; void player.unlock().then(() => { player.setVolume({ music: set.music, fx: set.fx }); player.setCaller(set.voice); player.fx.ui('ok'); preview() }); go('pick'); stage.side = 1; paint(); replay(hero, 'in') }
  const levelBy = (d: number) => { const i = LEVELS.findIndex(l => l.id === set.level); set.level = LEVELS[(i + d + LEVELS.length) % LEVELS.length].id; save(); player.fx.ui('move'); paint() }
  const full = () => { if (document.fullscreenElement) void document.exitFullscreen(); else void document.documentElement.requestFullscreen?.().catch(() => {}) }
  const menu = (box: HTMLElement, d: number) => { const l = [...box.querySelectorAll<HTMLElement>('.list button')], i = l.findIndex(b => b.classList.contains('me')); l.forEach(b => b.classList.remove('me')); l[(i + d + l.length) % l.length].classList.add('me'); player.fx.ui('move') }
  addEventListener('keydown', e => {
    const d = DIRS[e.code], sp = e.code === 'Space', ok = sp || e.code === 'Enter', esc = e.code === 'Escape'
    if (d !== undefined || sp) e.preventDefault()
    if (e.repeat && mode !== 'pick') return
    if (mode === 'hello') return wake()
    if (mode === 'play' && game) {
      if (esc) return hold()
      if (auto) return
      const t = silent ? clock() : player.time(e.timeStamp)
      if (d !== undefined) game.press(d, t); else if (sp) game.space(t)
      return
    }
    if (mode === 'pick') { if (e.code === 'KeyA') return void start(true); if (e.code === 'ArrowUp' || e.code === 'KeyW') choose(cur - 1); else if (e.code === 'ArrowDown' || e.code === 'KeyS') choose(cur + 1); else if (e.code === 'ArrowLeft') levelBy(-1); else if (e.code === 'ArrowRight') levelBy(1); else if (ok && !e.repeat) { player.fx.ui('ok'); void start() } else if (e.code === 'KeyF') full(); return }
    if (mode === 'pause') { if (esc) return carry(); if (d === 1 || d === 2) menu(pause, d === 1 ? 1 : -1); if (ok) q(pause, '.list button.me').click(); return }
    if (mode === 'result') { if (ok) return void start(auto && false); if (esc) leave(); return }
    if (mode === 'tune') { if (sp) tapTune(e.timeStamp / 1000); if (esc) q(tune, '[data-a=back]').click(); return }
    if (mode === 'set' && (esc || ok)) go(backTo)
  })
  addEventListener('pointerdown', () => { if (mode === 'hello') wake() })
  addEventListener('wheel', e => { if (mode === 'pick' && Math.abs(e.deltaY) > 8 && performance.now() - wheelAt > 130) { wheelAt = performance.now(); choose(cur + Math.sign(e.deltaY)) } }, { passive: true })
  let wheelAt = 0
  q(pick, '.levels').addEventListener('click', e => { const l = (e.target as HTMLElement).dataset.l; if (l) { set.level = l as typeof set.level; save(); player.fx.ui('move'); paint() } })
  q(pick, '.start').onclick = () => void start(); q(pick, '.auto').onclick = () => void start(true); q(pick, '.setb').onclick = openSet; q(pick, '.full').onclick = full
  pause.addEventListener('click', e => { const a = (e.target as HTMLElement).closest('button')?.dataset.a; if (a === 'go') carry(); if (a === 'again') { player.stop(0.1); void start(auto) } if (a === 'out') leave() })
  end.addEventListener('click', e => { const a = (e.target as HTMLElement).closest('button')?.dataset.a; if (a === 'again') void start(); if (a === 'out') leave() })
  addEventListener('blur', hold); document.addEventListener('visibilitychange', () => { if (document.hidden) hold() })

  // ---------- 画面大小 ----------
  function fit() {
    const w = innerWidth, h = innerHeight, cap = set.quality === 'high' ? 2 : set.quality === 'low' ? 1 : 1.5
    let r = Math.min(devicePixelRatio || 1, cap)
    r = Math.min(r, Math.sqrt((set.quality === 'high' ? 8.3e6 : 3.7e6) / (w * h)))
    if (set.quality === 'low') gl.scale = Math.min(gl.scale, 0.8)
    if (set.quality === 'high') gl.scale = 1
    gl.resize(w, h, r); stage.resize(w, h); keys.resize(w, h)
    // 飞过去的饺子落在图标上
    const b = pocket.getBoundingClientRect(); if (b.width) keys.party.bag.set(((b.left + b.width / 2) / w - 0.5) * keys.party.wide, (0.5 - (b.top + b.height / 2) / h) * 10)
  }
  addEventListener('resize', () => { fit(); paint() })
  // 卡就把画面分辨率降一点，不卡再慢慢加回来
  let sum = 0, cnt = 0, calm = 0
  function pace(ms: number) {
    if (set.quality !== 'auto' || ms > 250) return
    sum += ms; if (++cnt < 45) return
    const avg = sum / cnt; sum = cnt = 0
    if (avg > 20.5 && gl.scale > 0.5) { gl.scale = Math.max(0.5, gl.scale - 0.12); calm = 0; fit() } else if (avg < 17.2 && gl.scale < 1 && ++calm > 12 && mode === 'pick') { gl.scale = Math.min(1, gl.scale + 0.06); calm = 0; fit() }
  }

  // ---------- 每一帧 ----------
  const clock = () => (mode === 'pause' ? stopped : (mode === 'play' || mode === 'result') && !silent ? player.time() : virt)
  let prev = performance.now()
  const logo = [...hello.querySelectorAll<HTMLElement>('.big b')], logo2 = [...pick.querySelectorAll<HTMLElement>('.logo b')]
  function frame(now: number) {
    requestAnimationFrame(frame)
    const ms = now - prev, dt = Math.min(0.05, ms / 1000); prev = now
    if (shown < 0 || building) return
    pace(ms)
    const s = songs[shown]
    let t: number
    if (mode === 'play' || mode === 'pause' || mode === 'result') { if (silent && mode !== 'pause') virt += dt; t = clock() } else if (player.playing) t = player.time(); else { virt += dt; const [a, b] = chorus(s); if (virt > b) virt = a; t = virt }
    if (mode === 'play' && game) {
      const b = beatAt(s, t)
      for (const n of [3, 2, 1, 0]) if (counted > n && b >= -n) { counted = n; player.fx.count(n as 0 | 1 | 2 | 3); player.fx.say(['走你', '一', '二', '三'][n]) }
      // 场子滚烫的时候，每四小节的最后一小节大伙儿跟着喊「嘿」
      const nx = Math.floor(b) + 1, part = s.parts.findLast(p => nx >= p.at)
      if (nx > chanted && timeAt(s, nx) - t < 0.12) { chanted = nx; if (game.fever >= 3 && part && part.energy > 0.6 && (nx - part.at) % 16 >= 12) player.fx.chant(timeAt(s, nx) - t) }
      game.tick(t)
      points += (game.score - points) * (1 - Math.exp(-9 * dt)); score.textContent = wan(points)
      line.style.transform = `scaleX(${Math.min(1, Math.max(0, t / s.length))})`
      if (ended && now > ended) results()
    }
    const k = stage.tick(t, dt, mode === 'play' && game ? game : undefined)
    keys.tick(k.beat, dt, s, mode === 'play' || mode === 'pause' ? game : null)
    const L = mode === 'hello' ? logo : mode === 'pick' ? logo2 : null
    if (L) L.forEach((c, i) => { const p = k.beat - i * 0.12, f = p - Math.floor(p), up = Math.floor(p) % 4 === i ? Math.sin(Math.PI * Math.min(1, f * 1.5)) : 0; c.style.transform = `translateY(${-up * 0.16}em) rotate(${up * (i % 2 ? 7 : -7)}deg) scaleY(${1 - 0.05 * k.kick})` })
    stage.render(); gl.over(keys.scene, keys.cam)
  }
  void (async () => {
    fit(); paint(); needs(); stage.side = 1; go('hello')
    void gl.warm(keys.scene, keys.cam, true)
    have = await library.have().catch(() => new Set<string>()); needs(); void own()
    await scene(); requestAnimationFrame(frame)
  })()
  /** 截图检查用 */
  const peek = (r: Result) => { last = r; fresh = true; results() }
  return { choose, start, openSet, peek, get mode() { return mode }, get game() { return game }, player }
}
