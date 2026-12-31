import { TAU, back, clamp, fract, hitEnv, inOut, lerp, out } from './kit'

/** 身体姿势。角度都是弧度，长度以机器人身高 1 米算 */
export class Pose {
  x = 0; y = 0; z = 0
  yaw = 0; pitch = 0; roll = 0
  /** 绕身体中心翻：前后、左右 */
  fp = 0; fr = 0
  /** 压扁拉长 */
  sq = 1
  /** 腿伸长多少 */
  h = 0
  /** 左右臂：抬、往前摆、肘弯 */
  al = -0.3; ar = -0.3; sl = 0; sr = 0; el = 0; er = 0
  /** 左右腿：抬、踢、劈开 */
  ll = 0; lr = 0; kl = 0; kr = 0; wl = 0; wr = 0
}
type K = keyof Pose
const KEYS = Object.keys(new Pose()) as K[]
const TURN = new Set<K>(['yaw', 'fp', 'fr'])
const REST = new Pose()

export function rest(p: Pose) { for (const k of KEYS) p[k] = REST[k]; return p }
export function chase(p: Pose, to: Pose, rate: number, dt: number) {
  const f = 1 - Math.exp(-rate * dt)
  for (const k of KEYS) {
    let d = to[k] - p[k]
    if (TURN.has(k)) { d = ((d + Math.PI) % TAU + TAU) % TAU - Math.PI }
    p[k] += d * f
  }
}

/** t：从这个动作开始算的拍数；a：幅度 */
export type Move = (t: number, p: Pose, a: number) => void

const dn = (t: number, k = 6) => hitEnv(fract(t), k)
const up = (t: number) => Math.sin(Math.PI * fract(t))
/** 每拍换一次边，换得快、停得住 */
const alt = (t: number, speed = 2.6) => { const n = Math.floor(t), s = n % 2 ? -1 : 1; return lerp(-s, s, back(fract(t) * speed, 1.4)) }
const hop = (t: number, h: number) => h * 4 * fract(t) * (1 - fract(t))
const L = (v: number) => Math.max(0, v), R = (v: number) => Math.max(0, -v)

export const MOVES = {
  /** 站着跟拍子 */
  groove(t, p, a) {
    const s = alt(t)
    p.x = 0.1 * s * a; p.y = 0.03 * up(t); p.sq = 1 - 0.12 * dn(t) * a + 0.04 * up(t); p.roll = -0.09 * s * a
    p.al = -0.35 + 0.5 * L(s); p.ar = -0.35 + 0.5 * R(s); p.el = 0.5; p.er = 0.5; p.ll = 0.5 * L(s) * up(t); p.lr = 0.5 * R(s) * up(t)
  },
  /** 左右踏步甩胳膊 */
  step(t, p, a) {
    const s = alt(t)
    p.x = 0.26 * s * a; p.y = hop(t, 0.07 * a); p.sq = 1 - 0.14 * dn(t); p.roll = 0.14 * s * a; p.yaw = 0.35 * s
    p.al = 0.2 + 0.9 * L(s) - 0.7 * R(s); p.ar = 0.2 + 0.9 * R(s) - 0.7 * L(s); p.el = 0.6 * L(s); p.er = 0.6 * R(s); p.wl = 0.25 * R(s); p.wr = 0.25 * L(s)
  },
  /** 举拳蹦 */
  pump(t, p, a) {
    const s = alt(t, 4)
    p.y = hop(t, 0.2 * a); p.sq = 1 - 0.2 * dn(t, 7) + 0.08 * up(t); p.al = 0.5 + 0.95 * L(s); p.ar = 0.5 + 0.95 * R(s); p.el = 0.5; p.er = 0.5
    p.roll = 0.08 * s; p.ll = 0.6 * up(t); p.lr = 0.6 * up(t)
  },
  /** 原地转一圈再落地 */
  spin(t, p, a) {
    const u = (t % 4) / 4, k = inOut(clamp(u * 2))
    p.yaw = TAU * k + (u > 0.5 ? 0.25 * alt(t) : 0); p.y = 0.34 * a * Math.sin(Math.PI * clamp(u * 2)); p.al = p.ar = u < 0.5 ? 0.15 + 0.5 * k : 0.9 * dn(t, 2)
    p.sq = 1 + 0.1 * Math.sin(Math.PI * clamp(u * 2)) - (u >= 0.5 ? 0.18 * dn(t) : 0); p.ll = p.lr = 0.5 * Math.sin(Math.PI * clamp(u * 2))
  },
  /** 手臂从左传到右的波浪 */
  wave(t, p, a) {
    const f = (d: number) => Math.sin(TAU * (t / 2) - d)
    p.al = 0.55 * f(0) * a; p.el = 0.8 * f(0.9); p.ar = 0.55 * f(3.1) * a; p.er = 0.8 * f(4); p.roll = 0.16 * f(1.6) * a; p.x = -0.12 * f(1.6); p.y = 0.03 * up(t); p.sq = 1 - 0.08 * dn(t)
  },
  /** 头顶拍手 */
  clap(t, p, a) {
    const b = fract(t / 2) * 2, c = b < 1 ? out(b * 1.6) : 1 - out((b - 1) * 1.3), e = b >= 1 ? hitEnv(b - 1, 5) : 0
    p.al = p.ar = lerp(-0.1, 1.42, c); p.el = p.er = 0.35 * c; p.y = hop(t, 0.12 * a); p.sq = 1 - 0.12 * dn(t) - 0.06 * e; p.wl = p.wr = 0.28 * (1 - c); p.pitch = -0.08 * c
  },
  /** 抖肩 */
  shake(t, p, a) {
    const s = Math.sin(TAU * t * 2)
    p.roll = 0.13 * s * a; p.x = 0.04 * s; p.al = 0.25 + 0.3 * s; p.ar = 0.25 - 0.3 * s; p.el = p.er = -0.5; p.pitch = 0.12 * (1 - dn(t, 3)); p.sq = 1 - 0.1 * dn(t); p.y = 0.02 * up(t)
  },
  /** 摇花手 */
  flower(t, p, a) {
    const w = TAU * t * 1.0, s = alt(t)
    p.al = 0.85 + 0.35 * Math.sin(w * 2); p.ar = 0.85 + 0.35 * Math.sin(w * 2 + 2.2); p.el = 0.9 * Math.sin(w * 2 + 1.3); p.er = 0.9 * Math.sin(w * 2 + 3.5); p.sl = 0.5 * Math.cos(w * 2); p.sr = 0.5 * Math.cos(w * 2 + 2.2)
    p.x = 0.16 * s * a; p.roll = -0.1 * s; p.y = hop(t, 0.06); p.sq = 1 - 0.1 * dn(t); p.ll = 0.7 * L(s) * up(t); p.lr = 0.7 * R(s) * up(t)
  },
  /** 一边拧一边往下蹲再起来 */
  twist(t, p, a) {
    const u = (t % 4) / 4, d = Math.sin(Math.PI * u)
    p.yaw = 0.7 * Math.sin(TAU * t) * a; p.sq = 1 - 0.26 * d - 0.05 * dn(t); p.wl = p.wr = 0.3 * d; p.al = 0.3 + 0.4 * Math.sin(TAU * t); p.ar = 0.3 - 0.4 * Math.sin(TAU * t); p.el = p.er = 0.7
  },
  /** 原地跑 */
  run(t, p, a) {
    const s = alt(t * 2, 2)
    p.y = 0.05 * up(t * 2); p.pitch = 0.16; p.ll = L(s) * a; p.lr = R(s) * a; p.kl = 0.7 * L(s) - 0.3 * R(s); p.kr = 0.7 * R(s) - 0.3 * L(s); p.sl = 0.9 * R(s) - 0.5 * L(s); p.sr = 0.9 * L(s) - 0.5 * R(s); p.al = p.ar = -0.35; p.el = p.er = 0.9; p.sq = 1 - 0.07 * dn(t)
  },
  /** 左右踢腿 */
  kick(t, p, a) {
    const s = alt(t, 3), e = 1 - Math.abs(fract(t) - 0.35) * 1.4
    p.kl = 1.35 * L(s) * e * a; p.kr = 1.35 * R(s) * e * a; p.pitch = -0.2 * e; p.roll = 0.1 * s; p.y = hop(t, 0.09); p.al = 0.3 + 0.5 * R(s); p.ar = 0.3 + 0.5 * L(s); p.sq = 1 - 0.1 * dn(t)
  },
  /** 背着地打转 */
  mill(t, p) {
    const u = (t % 4) / 4, k = u < 0.12 ? out(u / 0.12) : u > 0.86 ? 1 - out((u - 0.86) / 0.14) : 1
    p.fp = -1.5 * k; p.y = -0.2 * k; p.yaw = TAU * 2 * inOut(clamp((u - 0.05) / 0.85)); p.kl = 0.5 * Math.sin(TAU * t); p.kr = -0.5 * Math.sin(TAU * t); p.wl = p.wr = 0.5 * k; p.al = p.ar = 0.7 * k
  },
  /** 头顶地倒立蹬腿 */
  head(t, p, a) {
    const u = (t % 4) / 4, k = u < 0.14 ? out(u / 0.14) : u > 0.88 ? 1 - out((u - 0.88) / 0.12) : 1, s = alt(t, 3)
    p.fr = Math.PI * k; p.yaw = 0.5 * s * k; p.kl = 0.7 * L(s) * a; p.kr = 0.7 * R(s) * a; p.wl = 0.35 * k; p.wr = 0.35 * k; p.al = p.ar = lerp(0, 0.95, k); p.sq = 1 - 0.1 * dn(t); p.y = 0.02 * up(t)
  },
  /** 太空步滑过去滑回来 */
  slide(t, p, a) {
    const u = (t % 4) / 4, s = u < 0.5 ? inOut(u * 2) * 2 - 1 : 1 - inOut(u * 2 - 1) * 2, d = u < 0.5 ? 1 : -1
    p.x = 0.55 * s * a; p.yaw = -0.7 * d; p.pitch = -0.12; p.ll = 0.5 * L(alt(t)); p.lr = 0.5 * R(alt(t)); p.al = -0.2; p.ar = -0.2; p.sl = 0.4 * alt(t); p.sr = -0.4 * alt(t); p.sq = 1 - 0.06 * dn(t)
  },
  /** 机械舞：一格一格 */
  lock(t, p, a) {
    const n = Math.floor(t * 2), k = back(fract(t * 2) * 3, 1.2), q = (i: number) => [[0.9, -0.9, 0.3], [-0.9, 0.9, -0.3], [0.1, 0.1, 0], [1.3, 1.3, 0], [0, 1.4, 0.4], [1.4, 0, -0.4], [-0.6, -0.6, 0], [0.7, 0.7, 0]][((i % 8) + 8) % 8]
    const A = q(n - 1), B = q(n)
    p.al = lerp(A[0], B[0], k); p.ar = lerp(A[1], B[1], k); p.yaw = lerp(A[2], B[2], k) * a; p.el = lerp(A[1], B[1], k) * 0.6; p.er = lerp(A[0], B[0], k) * 0.6; p.sq = 1 - 0.09 * hitEnv(fract(t * 2), 7); p.roll = lerp(A[2], B[2], k) * -0.25
  },
  /** 秧歌：十字步，手绢绕花 */
  yangko(t, p, a) {
    const w = TAU * t / 4
    p.x = 0.26 * Math.sin(w * 2) * a; p.z = 0.16 * Math.sin(w * 4) * a; p.yaw = 0.35 * Math.cos(w * 2); p.roll = 0.13 * Math.sin(w * 4); p.y = hop(t, 0.06); p.sq = 1 - 0.1 * dn(t)
    p.al = 0.35 + 0.75 * Math.sin(w * 4); p.ar = 0.35 - 0.75 * Math.sin(w * 4); p.sl = 0.7 * Math.cos(w * 4); p.sr = -0.7 * Math.cos(w * 4); p.el = 0.7 * Math.sin(w * 4 + 1); p.er = -0.7 * Math.sin(w * 4 + 1); p.ll = 0.6 * L(alt(t)) * up(t); p.lr = 0.6 * R(alt(t)) * up(t)
  },
  /** 打拳：左、右、踢、收 */
  fist(t, p, a) {
    const n = Math.floor(t) % 4, b = fract(t), k = b < 0.16 ? out(b / 0.16) : 1 - 0.55 * out((b - 0.3) / 0.7)
    p.sq = 0.92 - 0.06 * dn(t); p.wl = p.wr = 0.32; p.sl = p.sr = 0.35; p.el = p.er = 0.7
    if (n === 0) { p.sl = 1.5 * k; p.el = 0.1; p.yaw = -0.5 * k; p.z = 0.14 * k * a }
    if (n === 1) { p.sr = 1.5 * k; p.er = 0.1; p.yaw = 0.5 * k; p.z = 0.14 * k * a }
    if (n === 2) { p.kr = 1.6 * k; p.pitch = -0.32 * k; p.y = 0.08 * k; p.wr = 0; p.al = 0.6 }
    if (n === 3) { p.al = 1.1 * k; p.ar = -0.5; p.yaw = -0.35; p.sq = 0.86; p.er = -0.6 }
  },
  /** 开合跳 */
  jack(t, p, a) {
    const k = Math.abs(Math.sin(Math.PI * t / 1)), o = Math.floor(t) % 2 ? 1 - out(fract(t) * 2.2) : out(fract(t) * 2.2)
    p.y = 0.16 * k * a; p.wl = p.wr = 0.5 * o; p.al = p.ar = lerp(-0.7, 1.25, o); p.sq = 1 - 0.13 * dn(t)
  },
  /** 胳膊伸平转成风车 */
  copter(t, p, a) {
    const u = (t % 4) / 4
    p.yaw = TAU * 3 * inOut(u); p.y = 0.42 * a * Math.sin(Math.PI * clamp(u * 1.15)); p.al = p.ar = 0.12; p.roll = 0.1 * Math.sin(TAU * t / 2); p.ll = p.lr = 0.6 * Math.sin(Math.PI * u); p.sq = 1 - 0.12 * dn(t) * (u > 0.8 ? 1 : 0)
  },
  /** 蹲墙根 */
  squat(t, p) {
    p.sq = 0.74 - 0.03 * dn(t); p.wl = p.wr = 0.35; p.al = p.ar = -0.55; p.sl = p.sr = 0.8; p.el = p.er = 0.5; p.roll = 0.05 * alt(t, 1.6); p.pitch = 0.08
  },
  /** 晃悠，像喝多了 */
  drunk(t, p, a) {
    p.roll = 0.24 * Math.sin(TAU * t / 4) * a; p.pitch = 0.12 * Math.sin(TAU * t / 4 + 1.1); p.x = -0.2 * Math.sin(TAU * t / 4) * a; p.yaw = 0.25 * Math.sin(TAU * t / 8); p.al = 0.1 + 0.5 * Math.sin(TAU * t / 4 + 2); p.ar = 0.6 + 0.35 * Math.sin(TAU * t / 4); p.er = 0.8; p.el = -0.3; p.sq = 1 - 0.07 * dn(t); p.ll = 0.35 * L(Math.sin(TAU * t / 4)); p.lr = 0.35 * R(Math.sin(TAU * t / 4))
  },
  /** 学猫：爪子一上一下 */
  paw(t, p, a) {
    const s = alt(t, 3)
    p.al = 0.35 + 0.35 * L(s); p.ar = 0.35 + 0.35 * R(s); p.el = 1.0 - 0.9 * L(s); p.er = 1.0 - 0.9 * R(s); p.sl = 0.75; p.sr = 0.75; p.roll = 0.12 * s * a; p.x = 0.1 * s; p.yaw = 0.2 * s; p.y = hop(t, 0.05); p.sq = 1 - 0.12 * dn(t)
  },
  /** 往前走正步 */
  march(t, p, a) {
    const s = alt(t, 3)
    p.ll = 0.9 * L(s) * a; p.lr = 0.9 * R(s) * a; p.kl = 0.5 * L(s); p.kr = 0.5 * R(s); p.sl = 0.9 * R(s); p.sr = 0.9 * L(s); p.al = p.ar = -0.4; p.el = p.er = 0.4; p.y = 0.05 * up(t); p.sq = 1 - 0.1 * dn(t)
  },
  /** 迪斯科：一手指天一手叉腰，四拍换一边 */
  disco(t, p, a) {
    const s = alt(t, 3.2), up1 = (s + 1) / 2, m = Math.floor(t / 4) % 2, arm = lerp(-0.95, 1.35, up1)
    p.x = 0.14 * s * a; p.roll = (m ? 0.16 : -0.16) * s; p.yaw = (m ? -0.3 : 0.3) * s; p.y = hop(t, 0.06); p.sq = 1 - 0.15 * dn(t) + 0.05 * up(t)
    if (m) { p.al = arm; p.sl = 0.45; p.el = 0.1; p.ar = -0.55; p.er = -0.8 } else { p.ar = arm; p.sr = 0.45; p.er = 0.1; p.al = -0.55; p.el = -0.8 }
    p.wl = 0.3 * L(s); p.wr = 0.3 * R(s)
  },
  /** 蹲着踢腿，抱着膀子 */
  cossack(t, p, a) {
    const s = alt(t, 3.4), e = 1 - Math.abs(fract(t) - 0.3) * 1.2
    p.sq = 0.76 - 0.05 * dn(t); p.y = 0.02 + hop(t, 0.13 * a); p.kl = 1.5 * L(s) * e; p.kr = 1.5 * R(s) * e; p.sl = p.sr = 1.15; p.al = p.ar = 0.16 + 0.1 * dn(t); p.el = p.er = 1.0; p.roll = 0.1 * s; p.pitch = -0.1; p.yaw = 0.18 * s
  },
  /** 弹鸡架：左手按着大葱，右手一拍扫两下，跟着甩头 */
  guitar(t, p, a) {
    const s = alt(t * 2, 3), h = alt(t / 2, 3)
    p.al = 0.42 + 0.12 * Math.sin(TAU * t / 2); p.sl = 0.35; p.el = -0.05; p.sr = 1.22; p.ar = -0.16 + 0.3 * s; p.er = 0.75 - 0.2 * s
    p.pitch = 0.3 * dn(t, 3.4) - 0.12; p.roll = 0.1 * h * a; p.yaw = 0.24 * h; p.wl = p.wr = 0.4; p.sq = 1 - 0.17 * dn(t) + 0.04 * up(t); p.y = hop(t, 0.07 * a); p.x = 0.12 * h
  },
  /** 双脚蹦，两手往上轰 */
  bounce(t, p, a) {
    const u = up(t), s = alt(t, 4)
    p.y = hop(t, 0.26 * a); p.sq = 1 - 0.24 * dn(t, 7) + 0.12 * u; p.al = p.ar = lerp(0.35, 1.35, u); p.el = p.er = 0.55 * u; p.wl = p.wr = 0.2 * u; p.ll = p.lr = 0.7 * u; p.roll = 0.07 * s; p.pitch = -0.08 * u
  },
  /** 作揖拜一拜 */
  bow(t, p) {
    const k = Math.sin(Math.PI * fract(t / 2)) ** 1.5
    p.pitch = 0.55 * k; p.sl = p.sr = 1.25; p.al = p.ar = 0.25; p.el = p.er = 0.5; p.sq = 1 - 0.05 * dn(t)
  },
} satisfies Record<string, Move>
export type MoveName = keyof typeof MOVES

/** 定格亮相 */
export const FINISH: Record<string, Move> = {
  star(t, p) { const k = back(t * 2.2, 2); p.al = p.ar = lerp(-0.3, 1.0, k); p.wl = p.wr = 0.45 * k; p.y = 0.1 * Math.sin(Math.PI * clamp(t * 1.4)); p.sq = 1 + 0.06 * k - 0.16 * hitEnv(t - 0.75, 5) },
  point(t, p) { const k = back(t * 2.4, 2); p.ar = 1.15 * k; p.er = 0; p.al = -0.55; p.el = -0.5; p.yaw = -0.35 * k; p.roll = -0.14 * k; p.wl = 0.4 * k; p.sq = 1 - 0.14 * hitEnv(t, 4) },
  flip(t, p) { const k = clamp(t * 1.25); p.y = 1.0 * Math.sin(Math.PI * k); p.fp = -TAU * inOut(k); p.al = p.ar = k >= 1 ? 1.2 : 0.5; p.ll = p.lr = 0.6 * Math.sin(Math.PI * k); p.wl = p.wr = 0.4 * k; p.sq = 1 + 0.12 * Math.sin(Math.PI * k) - 0.34 * hitEnv(t - 0.8, 5) },
  burst(t, p) { const k = back(t * 2.6, 2.4), j = Math.sin(Math.PI * clamp(t * 1.3)); p.y = 0.62 * j; p.al = p.ar = lerp(-0.6, 1.3, k); p.wl = p.wr = 0.75 * j; p.sq = 1 + 0.16 * j - 0.28 * hitEnv(t - 0.78, 5) },
  land(t, p) { const k = clamp(t * 1.3); p.y = 0.9 * Math.sin(Math.PI * k); p.fr = TAU * inOut(k); p.al = p.ar = k >= 1 ? 0.95 : 0.2; p.wl = p.wr = 0.35 * k; p.sq = 1 - 0.3 * hitEnv(t - 0.77, 5) },
}

/** 失误：扑倒再爬起来，一共两拍 */
export const FALL: Move = (t, p) => {
  const k = t < 0.35 ? out(t / 0.35) : t < 1.2 ? 1 : 1 - back((t - 1.2) / 0.7, 1.2)
  p.fp = 1.45 * k; p.y = -0.16 * k + 0.12 * Math.sin(Math.PI * clamp(t / 0.35)); p.z = 0.25 * k; p.al = p.ar = 0.95 * k; p.kl = -0.4 * k; p.kr = -0.25 * k; p.sq = 1 - 0.12 * hitEnv(t - 0.33, 6)
}
/** 差一点：打个趔趄 */
export const TRIP: Move = (t, p) => {
  const k = Math.exp(-t * 1.6) * Math.sin(t * 9)
  p.roll = 0.35 * k; p.x = 0.2 * k; p.al = 0.6 + 0.7 * k; p.ar = 0.6 - 0.7 * k; p.ll = clamp(k) * 0.8; p.lr = clamp(-k) * 0.8
}
