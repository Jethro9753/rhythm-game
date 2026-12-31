/** 两边共用的约定。core/ 只管听歌、计时、出谱、判定，不碰画面；stage/、hud/、ui/ 只管画面，不改规则。 */

/** 0 左 1 下 2 上 3 右 */
export type Dir = 0 | 1 | 2 | 3
export type Judge = 'perfect' | 'great' | 'good' | 'bad' | 'miss'
export type Level = 'easy' | 'normal' | 'hard' | 'crazy'
export type PartKind = 'intro' | 'verse' | 'build' | 'chorus' | 'break' | 'outro'

/** 歌的一段。at、len 以拍计，从小节线开始 */
export interface Part { at: number; len: number; kind: PartKind; /** 0..1，这一段有多热闹 */ energy: number }

export interface Song {
  id: string
  n: number
  title: string
  /** 单独切好的文件名，例如 09-爱情呦呦呦.m4a */
  file: string
  /** 在整段录音里占哪些 AAC 包：[起, 止)，每包 1024 个采样，48000 Hz。歌曲时间 0 = 起始包的第一个采样 */
  packets: [number, number]
  /** 秒 */
  length: number
  /** 给人看的速度 */
  bpm: number
  /** 主音：0=C 1=升C … 11=B。音效落在这个调上 */
  tonic: number
  minor: boolean
  /** 拍与秒的对照折线 [拍, 秒]，按拍递增。匀速的歌两个点，变速的歌很多个点。第 0 拍一定是小节的第一拍 */
  tempo: [number, number][]
  parts: Part[]
  /** 唱到哪里、画面出什么：[拍, 名字] */
  cues: [number, string][]
  /** 每四分之一拍一个字符（0-9a-z 共 36 级）的响度，画面跟着它动 */
  pulse: { low: string; mid: string; high: string }
}

/** 一个回合：先按完一串方向键，再在 hit 那一拍按空格 */
export interface Turn {
  i: number
  /** 方向键从第几拍开始出现、可以按（可以是半拍） */
  start: number
  /** 第几拍按空格 */
  hit: number
  keys: Dir[]
  /** 反键：这个键是红的，要按相反方向。与 keys 等长；keys 里存的是画出来的方向 */
  flip: boolean[]
  /** 最后一个大回合 */
  finale: boolean
}
export interface Chart { song: string; level: Level; turns: Turn[] }

export interface Result {
  song: string
  level: Level
  /** 满分 1000000 */
  score: number
  rank: 'SS' | 'S' | 'A' | 'B' | 'C' | 'D'
  counts: Record<Judge, number>
  maxCombo: number
  /** 最长连续 perfect */
  maxChain: number
  auto: boolean
}

export type Fever = 0 | 1 | 2 | 3 | 4

export type GameEvent =
  | { type: 'turn'; turn: Turn }
  /** done = 这一串方向键全部按完 */
  | { type: 'key'; ok: boolean; index: number; dir: Dir; done: boolean }
  /** delta：毫秒，负数是按早了；没按空格时为 null */
  | { type: 'hit'; judge: Judge; delta: number | null; turn: Turn; combo: number; chain: number; gain: number; score: number }
  | { type: 'fever'; level: Fever }
  | { type: 'end'; result: Result }

export interface GameOptions {
  /** 毫秒。正数 = 玩家听到的比程序以为的晚，判定时从按键时间里减掉 */
  offset?: number
  /** 自动演示 */
  auto?: boolean
}

export interface Game {
  readonly song: Song
  readonly chart: Chart
  /** 正在进行的回合；两回合之间为 null */
  readonly turn: Turn | null
  /** 这一回合已经按对几个 */
  readonly typed: number
  readonly score: number
  readonly combo: number
  readonly chain: number
  readonly fever: Fever
  readonly counts: Readonly<Record<Judge, number>>
  /** t：歌曲时间，秒，由 Player.time(event.timeStamp) 得到 */
  press(dir: Dir, t: number): void
  space(t: number): void
  /** 每帧调一次 */
  tick(t: number): void
  on(fn: (e: GameEvent) => void): () => void
}

export interface PlayOptions {
  /** 从歌曲的第几秒开始放 */
  from?: number
  /** 正式出声前先空走几秒，这段时间 time() 为 from 减去剩余秒数 */
  lead?: number
  /** 试听用：在这两个时间点之间循环 */
  loop?: [number, number]
  /** 淡入秒数 */
  fade?: number
}

export interface Fx {
  /** 一串 of 个方向键里第 i 个按对了：一个比一个高，落在歌的调上 */
  key(i: number, of: number): void
  wrong(): void
  hit(judge: Judge, combo: number): void
  count(n: 3 | 2 | 1 | 0): void
  ui(kind: 'move' | 'ok' | 'back'): void
  /** 一排按完了，离拍空格还有 secs 秒：一口气往上提 */
  rise(secs: number): void
  /** 热度升到第几级 */
  heat(level: number): void
  /** 饺子、鸡架落进兜里 */
  got(kind: 'dumpling' | 'rack'): void
  /** 喊一句。写的是什么就喊什么，标点不算；没录过这句就不出声 */
  say(words: string, lift?: number): void
  /** 人群齐喊一声「嘿」，再过 delay 秒出声 */
  chant(delay: number): void
}
/** 谁来喊：大哥、老妹儿、不喊 */
export type Caller = 'm' | 'f' | 'off'

export interface Player {
  /** 必须在用户点击或按键的回调里先调一次，浏览器才允许出声 */
  unlock(): Promise<void>
  play(song: Song, opts?: PlayOptions): Promise<void>
  pause(): void
  resume(lead?: number): void
  stop(fade?: number): void
  readonly playing: boolean
  /** 玩家耳朵此刻听到的歌曲时间（秒）。平滑、不倒退；倒数时为负或小于 from。给 perf 就换算那一刻的（event.timeStamp） */
  time(perf?: number): number
  /** 0 清楚，1 发闷。失误时闷一下 */
  muffle(amount: number): void
  /** 音乐让一让：先压下去 depth（0..1），再用 secs 秒回来，好让那一下听得清 */
  duck(depth: number, secs: number): void
  setVolume(v: { music?: number; fx?: number }): void
  setCaller(who: Caller): void
  readonly fx: Fx
}

export interface AddProgress { done: number; of: number; note: string }

export interface Library {
  /** 已经有音频的歌的 id */
  have(): Promise<Set<string>>
  /** 收下用户拖进来的文件：整段录音，或单独切好的歌。认不出的放进 unknown */
  add(files: Iterable<File>, on?: (p: AddProgress) => void): Promise<{ added: string[]; unknown: string[] }>
  /** 可以直接交给 decodeAudioData 的字节；没有这首歌返回 null。有钥匙而还没下过的，现下 */
  bytes(song: Song): Promise<ArrayBuffer | null>
  /** 有钥匙时，把网上那份加密的歌都下来、解开、存好，first 那首排最前。返回还差哪几首；没有钥匙返回空 */
  fetchOwn(on?: (p: AddProgress) => void, first?: Song): Promise<{ left: Song[]; badKey: boolean }>
  clear(): Promise<void>
}

export interface Settings {
  level: Level
  /** 毫秒，见 GameOptions.offset */
  offset: number
  /** 0..1 */
  music: number
  /** 0..1 */
  fx: number
  quality: 'auto' | 'high' | 'low'
  voice: Caller
  /** 少闪一点 */
  calm: boolean
}
