import * as THREE from 'three'
import type { Tick } from './conductor'
import { Drift, flame, flameOn, Spray, SUN, LIT_HEAD, type SprayOptions } from './fx'
import { box, clamp, col, damp, fract, hitEnv, lerp, Many, mat, NOISE, rng, smooth, TAU, type Hex } from './kit'
import { Bits, lathe } from './sets/parts'

/** 东北吃的：饺子、鸡架、锅包肉、烤串……都带自己的颜色，能摆、能撒、能跳。
 *  每样长约 1，底在 y=0，同一样只建一次 */
const made = new Map<string, THREE.BufferGeometry>()
const once = (k: string, f: () => THREE.BufferGeometry) => { let g = made.get(k); if (!g) { g = f(); g.userData.keep = true; made.set(k, g) } return g }
type Paint = (p: THREE.Vector3, n: THREE.Vector3) => THREE.Color

/** 按位置给每个点上色 */
function shade(g: THREE.BufferGeometry, f: Paint) {
  const p = g.attributes.position, n = g.attributes.normal, c = new Float32Array(p.count * 3), a = new THREE.Vector3(), b = new THREE.Vector3()
  for (let i = 0; i < p.count; i++) { const q = f(a.fromBufferAttribute(p, i), b.fromBufferAttribute(n, i)); c.set([q.r, q.g, q.b], i * 3) }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3))
  return g
}
/** 一圈一圈的点连成皮。ring(i) 给第 i 圈的点，首尾相接 */
function skin(rows: number, cols: number, at: (r: number, c: number, o: THREE.Vector3) => void) {
  const g = new THREE.BufferGeometry(), p: number[] = [], u: number[] = [], q: number[] = [], v = new THREE.Vector3()
  for (let r = 0; r <= rows; r++) for (let c = 0; c < cols; c++) { at(r / rows, c / cols, v); p.push(v.x, v.y, v.z); u.push(r / rows, c / cols) }
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const a = r * cols + c, b = r * cols + ((c + 1) % cols); q.push(a, b, a + cols, b, b + cols, a + cols) }
  // 朝里了就翻过来
  let vol = 0; const P = (i: number, k: number) => p[q[i] * 3 + k]
  for (let i = 0; i < q.length; i += 3) vol += P(i, 0) * (P(i + 1, 1) * P(i + 2, 2) - P(i + 1, 2) * P(i + 2, 1)) + P(i, 1) * (P(i + 1, 2) * P(i + 2, 0) - P(i + 1, 0) * P(i + 2, 2)) + P(i, 2) * (P(i + 1, 0) * P(i + 2, 1) - P(i + 1, 1) * P(i + 2, 0))
  if (vol < 0) for (let i = 0; i < q.length; i += 3) [q[i + 1], q[i + 2]] = [q[i + 2], q[i + 1]]
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(q); g.computeVertexNormals()
  return g
}
const noise = (x: number, y: number, z: number) => Math.sin(x * 23.1 + z * 11) * Math.sin(y * 31.7 + x * 7) * Math.sin(z * 27.3 + y * 5)

/** 半边断面，从肚子底下走到捏边顶上：[宽, 高]。高过 1 的那截是捏出来的边 */
const HALF: [number, number][] = [[0, 0], [0.6, 0], [0.93, 0.1], [1, 0.3], [0.88, 0.54], [0.56, 0.76], [0.24, 0.92], [0.1, 1.02], [0.085, 1.4], [0.07, 1.78], [0, 1.86]]
export type Skin = 'boiled' | 'fried' | 'gold' | 'pink'
/** 饺子：月牙形，肚子鼓，上面一道捏出来的花边 */
export const dumpling = (o: { skin?: Skin; fine?: boolean } = {}) => once(`dumpling${o.skin ?? 'boiled'}${o.fine ? 1 : 0}`, () => {
  const kind = o.skin ?? 'boiled', rows = o.fine ? 34 : 18, m = HALF.length, cols = m * 2 - 2
  const g = skin(rows, cols, (r, c, v) => {
    const s = (r * 2 - 1) * 0.999, a = Math.abs(s), i = Math.round(c * cols), back = i >= m, [w, h] = HALF[back ? cols - i : i]
    const W = 0.2 * (1 - a ** 2.5) ** 0.62, H = 0.27 * (1 - a ** 3) ** 0.55, R = 0.075 * (1 - a ** 8) ** 0.5, up = Math.max(0, h - 1)
    // 花边左右打褶，越往上摆得越开
    const fold = Math.sin(s * Math.PI * 6.2) * 0.036 * up * (1 - a ** 4), tuck = 1 - 0.11 * (0.5 + 0.5 * Math.cos(s * Math.PI * 12.4)) * smooth(0.45, 0.95, h), z = (h > 1 ? w * 0.2 : w * tuck * Math.max(W, 0.012)) * (back ? -1 : 1) + fold
    v.set(s * 0.5, Math.min(1, h) * H + up * R * (1 + 0.2 * Math.cos(s * Math.PI * 12.4)) + 0.05 * a ** 2.2, z + 0.15 * a * a)
  })
  const dough = col('#f1e2c6'), rim = col('#fffaf0'), fill = col('#c9d3a0'), pork = col('#eec19c'), brown = col('#a85f1c'), gold = col('#f2b534'), deep = col('#b96a0e'), dark = col('#b79a72')
  return shade(g, p => {
    const a = Math.abs(p.x) * 2, H = 0.27 * Math.max(0, 1 - a ** 3) ** 0.55 + 0.05 * a ** 2.2, q = p.y / Math.max(0.05, H)
    // q：0 底，1 捏边的根，再往上是花边
    const belly = smooth(0.7, 0.15, a) * smooth(0.95, 0.35, q), crease = smooth(0.72, 0.97, q) * smooth(1.13, 1.0, q), edge = smooth(1.02, 1.16, q), under = smooth(0.16, 0, q)
    if (kind === 'gold') return gold.clone().lerp(deep, 0.4 * belly + 0.75 * crease + 0.5 * under).lerp(rim, 0.4 * edge)
    const c = dough.clone().lerp(noise(p.x, p.y, p.z) > 0 ? fill : pork, 0.45 * belly).lerp(dark, 0.62 * crease + 0.45 * under).lerp(rim, edge)
    if (kind === 'pink') return c.lerp(col('#f08fa4'), 0.62 - 0.3 * edge)
    return kind === 'fried' ? c.lerp(brown, 0.95 * smooth(0.3, 0.06, q + 0.12 * noise(p.x * 2, 0, p.z * 2))) : c
  })
})
/** 饺子精：站着的饺子，长了和小克一样的两只竖眼睛、两条短腿 */
export const dumplingBuddy = (skinOf: Skin = 'boiled') => once('buddy' + skinOf, () => {
  const b = new Bits(), eye = new THREE.CapsuleGeometry(0.02, 0.05, 3, 8), foot = new THREE.CapsuleGeometry(0.035, 0.03, 3, 8)
  b.put(dumpling({ skin: skinOf, fine: true }), null, 0, 0.05, 0)
  for (const s of [-1, 1]) { b.put(eye, '#1d1614', s * 0.085, 0.215, 0.178, -0.32, s * 0.12); b.put(foot, skinOf === 'gold' ? '#c97a14' : '#ecd9b4', s * 0.1, 0.03, 0.04); b.put(new THREE.SphereGeometry(0.026, 8, 6), '#f3a58d', s * 0.15, 0.165, 0.178, 0, 0, 0, 1.2, 0.7, 0.4) }
  return b.geo()
})

/** 鸡架：一副骨架子，脊梁、肋条、龙骨，上头挂着烤得焦红的肉，撒了芝麻和辣椒面 */
export const chickenRack = (o: { sticks?: boolean; fine?: boolean } = {}) => once(`rack${o.sticks ? 1 : 0}${o.fine ? 1 : 0}`, () => {
  const b = new Bits(), R = rng(12), fine = !!o.fine, V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
  const half = (x: number) => 0.235 * Math.max(0, 1 - ((x + 0.02) / 0.47) ** 2) ** 0.5, top = (x: number) => 0.44 + 0.05 * Math.cos(x * 3.4) + Math.max(0, x - 0.2) * 0.35, low = (x: number) => 0.075 + 0.55 * (x + 0.02) ** 2
  const roast = col('#8f3a13'), char = col('#3f1507'), gloss = col('#bb5a1d'), bone = col('#ecd2a0'), tone = (p: THREE.Vector3) => { const n = noise(p.x * 1.3, p.y * 1.7, p.z * 1.9); return roast.clone().lerp(n > 0 ? gloss : char, Math.min(1, Math.abs(n) * 1.5)) }
  // 肉：从脊梁往两边披下来，边上参差不齐，露出下面的肋条
  const meat = (side: number) => {
    const rows = fine ? 22 : 12, cols = fine ? 10 : 6, g = new THREE.BufferGeometry(), p: number[] = [], u: number[] = [], q: number[] = []
    for (let r = 0; r <= rows; r++) for (let c = 0; c <= cols; c++) {
      const x = lerp(-0.4, 0.4, r / rows), rag = 0.45 + 0.12 * Math.sin(x * 26 + side) + 0.05 * Math.sin(x * 61), a = (c / cols) * Math.PI * rag, y0 = top(x), y1 = low(x), h = (y0 - y1) / 2
      const puff = 1.09 + 0.05 * Math.sin(x * 40) * Math.sin(a * 3)
      p.push(x, y1 + h + Math.cos(a) * h * puff, side * Math.sin(a) * half(x) * puff); u.push(r / rows, c / cols)
      if (r < rows && c < cols) { const i = r * (cols + 1) + c, j = i + cols + 1; if (side > 0) q.push(i, i + 1, j, i + 1, j + 1, j); else q.push(i, j, i + 1, i + 1, j, j + 1) }
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(q); g.computeVertexNormals()
    const down = shade(g.clone(), p => tone(p).multiplyScalar(0.55)), k = down.index!.array; for (let i = 0; i < k.length; i += 3) [k[i + 1], k[i + 2]] = [k[i + 2], k[i + 1]]
    down.computeVertexNormals(); b.put(shade(g, tone), null); b.put(down, null, 0, -0.008, 0, 0, 0, 0, 0.985)
  }
  meat(1); meat(-1)
  // 肋条：上头焦，下头露着白骨
  const n = fine ? 6 : 5
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
    const x = lerp(-0.27, 0.27, i / (n - 1)), y0 = top(x), y1 = low(x), h = (y0 - y1) / 2, w = half(x) * 1.03, pts: THREE.Vector3[] = []
    for (let k = 0; k <= 8; k++) { const a = (k / 8) * Math.PI * 0.97 + 0.02; pts.push(V(x + 0.05 * Math.sin(a), y1 + h + Math.cos(a) * h, s * Math.sin(a) * w)) }
    b.put(shade(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), fine ? 14 : 8, 0.024, fine ? 7 : 5), p => bone.clone().lerp(roast, smooth(0.14, 0.3, p.y))), null)
  }
  // 脊梁一节一节，前头接脖子，后头是鸡尖
  for (let i = 0; i < 9; i++) { const x = lerp(-0.4, 0.42, i / 8); b.put(shade(new THREE.SphereGeometry(0.05, 9, 7), p => tone(p.multiplyScalar(4)).lerp(bone, 0.12)), null, x, top(x) - 0.01, 0, 0, 0, 0, 1.1, 0.9, 1) }
  for (let i = 0; i < 3; i++) { const g = new THREE.CylinderGeometry(0.072 - i * 0.006, 0.082 - i * 0.006, 0.06, fine ? 14 : 9, 1); b.put(shade(g, p => tone(p.multiplyScalar(3))), null, 0.385 + i * 0.047, 0.465 + i * 0.026, 0, 0, 0, -1.08) }
  b.put(new THREE.CylinderGeometry(0.052, 0.058, 0.02, 12), '#d98a55', 0.512, 0.533, 0, 0, 0, -1.08); b.put(new THREE.CylinderGeometry(0.024, 0.026, 0.05, 9), '#f8ecd0', 0.524, 0.54, 0, 0, 0, -1.08)
  const tip = new THREE.Shape(); tip.moveTo(0.02, -0.1); tip.quadraticCurveTo(-0.1, -0.09, -0.2, 0.02); tip.quadraticCurveTo(-0.12, 0.09, 0.02, 0.1)
  b.put(shade(new THREE.ExtrudeGeometry(tip, { depth: 0.05, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2, curveSegments: 8 }), p => tone(p.multiplyScalar(2))), null, -0.4, 0.435, 0, Math.PI / 2, 0.42, 0)
  // 龙骨：前胸那片软骨
  const keel = new THREE.Shape(); keel.moveTo(-0.24, 0.05); keel.quadraticCurveTo(0.02, -0.1, 0.33, 0.1); keel.quadraticCurveTo(0.1, 0.09, -0.24, 0.05)
  b.put(new THREE.ExtrudeGeometry(keel, { depth: 0.024, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 1, curveSegments: 8 }), '#f3dfb4', 0, 0.075, -0.012)
  // 肩膀上两个翅根
  for (const s of [-1, 1]) { b.put(shade(new THREE.SphereGeometry(0.085, 10, 8), p => tone(p.multiplyScalar(3))), null, 0.27, 0.4, s * 0.17, 0, s * 0.4, 0.4, 1.35, 0.9, 0.9); b.put(new THREE.CylinderGeometry(0.02, 0.024, 0.09, 7), '#f6e7c6', 0.37, 0.35, s * 0.235, s * 0.9, 0, -0.7) }
  // 芝麻和辣椒面
  const seed = new THREE.SphereGeometry(0.014, 5, 4), chili = new THREE.TetrahedronGeometry(0.017)
  for (let i = 0; i < (fine ? 74 : 20); i++) {
    const x = lerp(-0.36, 0.38, R()), a = R() * Math.PI * 0.4, s = R() < 0.5 ? -1 : 1, y1 = low(x), h = (top(x) - y1) / 2, hot = i % 5 < 2
    b.put(hot ? chili : seed, hot ? '#d62a14' : '#fbeec8', x, y1 + h + Math.cos(a) * h * 1.13, s * Math.sin(a) * half(x) * 1.13, R() * 3, R() * 3, R() * 3, hot ? 1 : 1.3, hot ? 1 : 0.7, hot ? 1 : 0.8)
  }
  if (o.sticks) for (const s of [-1, 1]) b.bar('#dcb878', [-0.82, 0.2 + s * 0.02, s * 0.05], [0.62, 0.3, s * 0.11], 0.016, 6)
  return b.geo()
})

/** 锅包肉：炸得起泡的一片，挂着橙红的糖醋汁，搭两丝葱和胡萝卜 */
export const porkSlice = () => once('pork', () => {
  const b = new Bits(), g = skin(12, 26, (r, c, v) => { const a = c * TAU, k = Math.sin(r * Math.PI) ** 0.42, e = 0.44 + 0.05 * Math.sin(a * 3 + 1) + 0.03 * Math.sin(a * 7); v.set(Math.cos(a) * e * k, 0.09 + (0.5 - r) * 0.15 + 0.045 * Math.sin(a * 2 + 0.6) * k, Math.sin(a) * e * 0.72 * k) })
  b.put(shade(g, p => col('#d9661a').lerp(col('#f6a93b'), clamp(0.5 + noise(p.x * 1.6, 1, p.z * 1.6) * 1.4))), null)
  for (let i = 0; i < 5; i++) b.put(new THREE.CapsuleGeometry(0.014, 0.24 + (i % 3) * 0.06, 2, 5), ['#f4f6df', '#5aa043', '#f08a24'][i % 3], (i - 2) * 0.09, 0.185, (i % 2) * 0.08 - 0.04, 1.45, i * 0.9, 0.3)
  return b.geo()
})
/** 烤串：五块肉一根签 */
export const skewer = () => once('skewer', () => {
  const b = new Bits().bar('#dcb878', [-0.5, 0.06, 0], [0.5, 0.06, 0], 0.012, 5), R = rng(5)
  for (let i = 0; i < 5; i++) { const fat = i === 2; b.put(shade(new THREE.DodecahedronGeometry(0.075, 1), p => col(fat ? '#f0c98a' : '#8c3d18').lerp(col(fat ? '#d98b3a' : '#c4652a'), clamp(0.5 + noise(p.x * 6, p.y * 6, p.z * 6) * 1.5))), null, -0.12 + i * 0.125, 0.065, 0, R() * 3, R() * 3, 0, 0.95, 0.9 + R() * 0.2, 1.1); b.put(new THREE.TetrahedronGeometry(0.014), '#d62a14', -0.12 + i * 0.125, 0.14, 0.02, R() * 3) }
  return b.geo()
})
/** 冰糖葫芦：六个红果，外头一层亮糖 */
export const tanghulu = () => once('hulu', () => {
  const b = new Bits().bar('#dcb878', [-0.56, 0.08, 0], [0.5, 0.08, 0], 0.013, 5)
  for (let i = 0; i < 6; i++) { const x = -0.22 + i * 0.14; b.put(new THREE.SphereGeometry(0.082, 14, 10), i % 2 ? '#c5121c' : '#d81f24', x, 0.08, 0, 0, 0, 0, 0.95, 1, 1); b.put(new THREE.SphereGeometry(0.02, 6, 5), '#ffd9c8', x - 0.02, 0.146, 0.035, 0, 0, 0, 1.4, 0.5, 0.8) }
  return b.put(new THREE.ConeGeometry(0.03, 0.05, 8), '#f7d9a6', 0.52, 0.08, 0, 0, 0, -1.57).geo()
})
/** 哈尔滨红肠：弯弯一根，两头扎着绳 */
export const sausage = () => once('sausage', () => {
  const b = new Bits(), pts = [-0.42, -0.22, 0, 0.22, 0.42].map(x => new THREE.Vector3(x, 0.1 + 0.55 * x * x, 0)), g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, 0.088, 12)
  b.put(shade(g, (p, n) => col('#8e2a1a').lerp(col('#c4502f'), clamp(n.y * 0.5 + 0.35 + 0.3 * noise(p.x * 2, p.y, p.z)))), null)
  for (const s of [-1, 1]) { b.put(new THREE.SphereGeometry(0.088, 12, 8), '#8e2a1a', s * 0.42, 0.197, 0); b.put(new THREE.SphereGeometry(0.036, 8, 6), '#e9d9b8', s * 0.51, 0.24, 0) }
  return b.geo()
})
/** 大葱：白胡子、白秆、绿叶子 */
export const leek = () => once('leek', () => {
  const b = new Bits(), stem = new THREE.CylinderGeometry(0.045, 0.055, 0.62, 12, 6); stem.rotateZ(-Math.PI / 2)
  b.put(shade(stem, p => col('#fbfaf0').lerp(col('#a9cf79'), smooth(0.05, 0.31, p.x))), null, -0.18, 0.06, 0)
  for (let i = 0; i < 7; i++) b.bar('#e9e2c8', [-0.49, 0.06, 0], [-0.58 - (i % 3) * 0.02, 0.02 + (i % 4) * 0.025, (i - 3) * 0.022], 0.005, 4)
  for (let i = 0; i < 4; i++) { const t = new THREE.ConeGeometry(0.04, 0.46, 8, 3); t.rotateZ(-Math.PI / 2); b.put(shade(t, p => col('#8fc063').lerp(col('#2f7d3c'), smooth(-0.2, 0.15, p.x))), null, 0.31, 0.06 + (i - 1.5) * 0.045, (i % 2) * 0.05 - 0.025, 0, (i - 1.5) * 0.14, (i - 1.5) * 0.3, 1, 1, 0.55) }
  return b.geo()
})
/** 一头蒜 */
export const garlic = () => once('garlic', () => {
  const b = new Bits(), p: [number, number][] = [[0.02, 0], [0.26, 0.02], [0.36, 0.14], [0.33, 0.3], [0.18, 0.44], [0.07, 0.54], [0.05, 0.72], [0.03, 0.74]]
  const g = lathe(p, 30), a = g.attributes.position; for (let i = 0; i < a.count; i++) { const x = a.getX(i), z = a.getZ(i), q = 1 - 0.09 * Math.abs(Math.sin(Math.atan2(z, x) * 3)); a.setX(i, x * q); a.setZ(i, z * q) }
  g.computeVertexNormals()
  return b.put(shade(g, v => col('#fbf5ea').lerp(col('#c9a0b4'), 0.45 * Math.abs(Math.cos(Math.atan2(v.z, v.x) * 6)) * smooth(0.5, 0.1, v.y))), null).geo()
})
/** 冻梨：黑亮黑亮，挂一层霜 */
export const frozenPear = () => once('pear', () => {
  const b = new Bits(), g = lathe([[0.02, 0], [0.2, 0.01], [0.33, 0.13], [0.35, 0.28], [0.27, 0.46], [0.16, 0.6], [0.1, 0.68], [0.02, 0.7]], 26)
  b.put(shade(g, (p, n) => col('#2a1710').lerp(col('#dfeaf2'), clamp((n.y - 0.25) * 0.9 + 0.35 * noise(p.x * 3, p.y * 3, p.z * 3)))), null)
  return b.bar('#4a3322', [0, 0.68, 0], [0.05, 0.84, 0.01], 0.014, 6).geo()
})
/** 一片叶子上的粘豆包 */
export const stickyBun = () => once('bun', () => {
  const b = new Bits(), leaf = new THREE.Shape(); leaf.moveTo(-0.5, 0); leaf.quadraticCurveTo(0, 0.42, 0.5, 0); leaf.quadraticCurveTo(0, -0.42, -0.5, 0)
  b.put(new THREE.ExtrudeGeometry(leaf, { depth: 0.014, bevelEnabled: false, curveSegments: 10 }), '#4e7f3f', 0, 0.014, 0, Math.PI / 2)
  return b.put(shade(new THREE.SphereGeometry(0.29, 22, 14, 0, TAU, 0, Math.PI * 0.62), p => col('#e2ab3a').lerp(col('#f7d878'), smooth(0, 0.26, p.y))), null, 0, 0.06, 0, 0, 0, 0, 1, 0.86, 1).geo()
})
/** 红辣椒 */
export const chili = () => once('chili', () => {
  const b = new Bits(), pts = [-0.4, -0.15, 0.1, 0.3, 0.46], c = new THREE.CatmullRomCurve3(pts.map((x, i) => new THREE.Vector3(x, 0.08 + [0, 0.02, 0.05, 0.12, 0.22][i], 0))), g = new THREE.TubeGeometry(c, 16, 0.075, 9), a = g.attributes.position
  for (let i = 0; i <= 16; i++) { const o = c.getPointAt(i / 16), k = Math.sin(Math.PI * Math.min(1, 0.32 + (i / 16) * 0.68)) ** 0.7 * (1 - 0.35 * (i / 16)); for (let j = 0; j <= 9; j++) { const q = i * 10 + j; a.setXYZ(q, o.x + (a.getX(q) - o.x) * k, o.y + (a.getY(q) - o.y) * k, a.getZ(q) * k) } }
  g.computeVertexNormals()
  return b.put(g, '#cf1d14').put(new THREE.ConeGeometry(0.066, 0.07, 9), '#3f7d35', -0.4, 0.08, 0, 0, 0, 1.57).bar('#3f7d35', [-0.42, 0.08, 0], [-0.54, 0.12, 0], 0.013, 5).geo()
})
/** 苞米：一排一排的粒，剥开的叶子往后翻 */
export const corn = () => once('corn', () => {
  const b = new Bits(), g = new THREE.CapsuleGeometry(0.105, 0.34, 8, 24, 18), p = g.attributes.position, n = g.attributes.normal
  for (let i = 0; i < p.count; i++) { const y = p.getY(i), a = Math.atan2(p.getZ(i), p.getX(i)), k = 0.011 * Math.abs(Math.cos(a * 7)) * Math.abs(Math.cos(y * 62)); p.setXYZ(i, p.getX(i) + n.getX(i) * k, y, p.getZ(i) + n.getZ(i) * k) }
  g.computeVertexNormals()
  b.put(shade(g, v => { const a = Math.atan2(v.z, v.x), k = Math.abs(Math.cos(a * 7)) * Math.abs(Math.cos(v.y * 62)); return col('#c77d10').lerp(col('#ffd34a'), smooth(0.05, 0.55, k)) }), null, 0.06, 0.12, 0, 0, 0, Math.PI / 2)
  for (let i = 0; i < 5; i++) { const s = new THREE.Shape(); s.moveTo(0, -0.05); s.quadraticCurveTo(0.2, -0.1, 0.42, 0.02); s.quadraticCurveTo(0.2, 0.09, 0, 0.05); b.put(new THREE.ExtrudeGeometry(s, { depth: 0.008, bevelEnabled: false, curveSegments: 6 }), i % 2 ? '#c9c07a' : '#9fb35a', -0.2, 0.12 + 0.05 * Math.cos(i * 1.3), 0.06 * Math.sin(i * 1.3), i * 1.25, 0.2 * Math.sin(i), Math.PI + 0.5 * Math.cos(i * 1.3)) }
  return b.geo()
})
/** 白瓷盘，中间一圈蓝边 */
export const plateGeo = () => once('plate', () => new Bits().put(lathe([[0, 0.03], [0.24, 0.03], [0.26, 0], [0.3, 0.01], [0.48, 0.07], [0.5, 0.09], [0.47, 0.09], [0.29, 0.045], [0, 0.04]], 40), '#f6f1e4').put(new THREE.RingGeometry(0.4, 0.425, 48), '#2f5fa8', 0, 0.078, 0, -Math.PI / 2).geo())
/** 一碟醋，漂着蒜末和辣油 */
export const dip = () => once('dip', () => {
  const b = new Bits(), R = rng(3); b.put(lathe([[0, 0.02], [0.2, 0.02], [0.24, 0], [0.27, 0.02], [0.4, 0.12], [0.42, 0.15], [0.385, 0.15], [0.24, 0.055], [0, 0.05]], 34), '#f4efe2')
  b.put(new THREE.CircleGeometry(0.34, 30), '#3a1608', 0, 0.112, 0, -Math.PI / 2)
  for (let i = 0; i < 18; i++) { const a = R() * TAU, r = R() * 0.27; b.put(i % 3 ? new THREE.DodecahedronGeometry(0.017) : new THREE.CircleGeometry(0.03, 9), i % 3 ? '#f7eed6' : '#d8431a', Math.cos(a) * r, 0.117, Math.sin(a) * r, i % 3 ? R() * 3 : -Math.PI / 2) }
  return b.geo()
})
/** 一屉蒸笼，和它的盖 */
export const tierGeo = () => once('tier', () => {
  const b = new Bits(), wood = '#d8ad6a'
  b.put(lathe([[0.47, 0], [0.52, 0], [0.52, 0.2], [0.47, 0.2], [0.47, 0]], 44), wood).put(lathe([[0, 0.03], [0.47, 0.03]], 40), '#b98a4a')
  for (const y of [0.035, 0.165]) b.put(new THREE.TorusGeometry(0.523, 0.012, 6, 48), '#9c6c34', 0, y, 0, Math.PI / 2)
  for (let i = 0; i < 9; i++) b.put(new THREE.BoxGeometry(0.018, 0.012, 0.94 * Math.sqrt(1 - ((i - 4) / 4.7) ** 2)), '#e6c388', (i - 4) * 0.1, 0.04, 0)
  return b.geo()
})
export const lidGeo = () => once('lid', () => {
  const b = new Bits(), g = lathe([[0.5, -0.01], [0.53, -0.01], [0.53, 0.05], [0.47, 0.06], [0.34, 0.13], [0.16, 0.165], [0, 0.17]], 44)
  b.put(shade(g, p => { const a = Math.atan2(p.z, p.x), r = Math.hypot(p.x, p.z); return col('#cf9f58').lerp(col('#edcf96'), Math.sin(a * 22 + r * 50) * Math.sin(r * 60) > 0 ? 0.85 : 0.1) }), null)
  return b.put(new THREE.TorusGeometry(0.523, 0.016, 6, 48), '#9c6c34', 0, 0.02, 0, Math.PI / 2).put(new THREE.TorusGeometry(0.075, 0.014, 6, 20, Math.PI), '#8a5c2a', 0, 0.165, 0).geo()
})
/** 一摞蒸笼：盖子让热气顶得一跳一跳，按中就掀起来 */
export class Steamer extends THREE.Group {
  private lid: THREE.Mesh
  private tiers: THREE.Mesh[] = []
  private pop = 0
  readonly inside: Buddies
  constructor(n = 3, private size = 1) {
    super()
    for (let i = 0; i < n; i++) { const t = dish(tierGeo(), size, { rough: 0.75 }); t.position.y = i * 0.2 * size; this.tiers.push(t); this.add(t) }
    this.inside = new Buddies([[-0.2, 0.12], [0.2, 0.1], [0, -0.2]].map(([x, z]) => ({ x: x * size, y: ((n - 1) * 0.2 + 0.06) * size, z: z * size, s: 0.34 * size })))
    this.lid = dish(lidGeo(), size, { rough: 0.7 }); this.add(this.inside, this.lid)
  }
  cheer() { this.pop = 1; this.inside.cheer(1.1) }
  step(k: Tick) {
    this.pop = damp(this.pop, 0, 2.4, k.dt); this.inside.step(k)
    const n = this.tiers.length, up = Math.sin(Math.PI * Math.min(1, this.pop)) ** 0.8, hop = Math.abs(Math.sin(k.beat * Math.PI)) * 0.1 * k.energy + 0.05 * Math.abs(Math.sin(k.now * 17)) * (0.3 + 0.2 * k.fever)
    this.tiers.forEach((t, i) => { t.position.y = (i * 0.2 + 0.02 * i * hop * 6) * this.size; t.rotation.y = 0.05 * Math.sin(k.beat * Math.PI + i) * k.energy })
    this.lid.position.set(0.5 * up * this.size, (n * 0.2 + hop + 1.0 * up) * this.size, 0); this.lid.rotation.set(0.1 * Math.sin(k.now * 13) * k.energy, 0, -1.1 * up)
  }
}
/** 柴火灶上一口大铁锅，煮着饺子：平时咕嘟，热起来锅盖顶开，按中了饺子往外蹿 */
export class Wok extends THREE.Group {
  private bob: Many
  private bubble: Many
  private lid = new THREE.Group()
  private soup: THREE.ShaderMaterial
  private fire: THREE.Mesh[] = []
  private jump: { t: number; h: number; dir: number }[] = []
  private open = 0
  private stay = 0
  private boil = 0
  constructor(private n = 13, o: { skin?: Skin; brick?: Hex[]; soup?: Hex } = {}) {
    super()
    const b = new Bits(), R = rng(9), br = o.brick ?? ['#9a4a34', '#8a3f2c', '#a85740', '#7c3728']
    for (let r = 0; r < 4; r++) for (let i = 0; i < 18; i++) { const a = ((i + (r % 2) * 0.5) / 18) * TAU; if (r < 3 && Math.cos(a) > 0.86) continue; b.put(box(0.34, 0.125, 0.2, 0.02, 1), br[(R() * br.length) | 0], Math.sin(a) * 0.98, 0.07 + r * 0.138, Math.cos(a) * 0.98, 0, a, 0) }
    b.put(new THREE.CylinderGeometry(0.93, 0.93, 0.5, 40), '#241a16', 0, 0.26, 0).put(new THREE.TorusGeometry(1.0, 0.07, 8, 48), '#b9a893', 0, 0.56, 0, Math.PI / 2, 0, 0, 1, 1, 0.6)
    this.add(b.mesh({ rough: 0.95 }))
    const iron = new THREE.Mesh(lathe([[0.5, 0.42], [0.72, 0.5], [0.86, 0.62], [0.93, 0.7], [0.96, 0.7], [0.94, 0.66], [0.87, 0.58]], 56), mat('#26282b', { rough: 0.42, metal: 0.55, side: THREE.DoubleSide })); iron.castShadow = true; this.add(iron)
    this.soup = new THREE.ShaderMaterial({
      uniforms: { ...SUN, c: { value: col(o.soup ?? '#efe3c4') }, v: { value: 0 } }, vertexShader: 'varying vec2 p;varying vec3 w;void main(){p=position.xy;vec4 q=modelMatrix*vec4(position,1.);w=q.xyz;gl_Position=projectionMatrix*viewMatrix*q;}',
      fragmentShader: NOISE + LIT_HEAD + /* glsl */ `varying vec2 p;varying vec3 w;uniform vec3 c;uniform float v;void main(){vec2 q=p*5.+vec2(uTime*.5,-uTime*.35);float n=vn(q+vn(q*1.7+uTime)*1.4),m=vn(p*11.-uTime*1.3);vec3 N=normalize(vec3((n-.5)*(.5+v),1.,(m-.5)*(.5+v)));vec3 V=normalize(cameraPosition-w);float s=pow(max(dot(reflect(-V,N),uDir),0.),24.);float f=smoothstep(.60,.78,n)*(.35+.5*v);vec3 k=mix(c,vec3(1.,.98,.92),f);k*=1.-.35*smoothstep(.62,.84,length(p));gl_FragColor=vec4(lit(k,N)+uKey*s*.7,1.);}`,
    })
    const top = new THREE.Mesh(new THREE.CircleGeometry(0.85, 48), this.soup); top.rotation.x = -Math.PI / 2; top.position.y = 0.61; this.add(top)
    this.bob = new Many(dumpling({ skin: o.skin }), tasty(), n); this.add(this.bob); for (let i = 0; i < n; i++) this.jump.push({ t: 9, h: 1, dir: 0 })
    this.bubble = new Many(new THREE.SphereGeometry(1, 10, 6, 0, TAU, 0, Math.PI / 2), mat('#fff8e6', { rough: 0.12, opacity: 0.55 }), 26, false); this.add(this.bubble)
    const w = new Bits(); for (let i = 0; i < 7; i++) { const z = (i - 3) * 0.262, l = 2 * Math.sqrt(Math.max(0.02, 0.96 - z * z)); w.put(box(l, 0.07, 0.25, 0.012), ['#b07a45', '#a56e3a', '#bb874f'][i % 3], 0, 0, z) } for (const x of [-0.36, 0.36]) w.put(box(0.12, 0.07, 1.5, 0.02), '#8a5a2c', x, 0.065, 0); w.bar('#7a4c22', [-0.36, 0.17, 0], [0.36, 0.17, 0], 0.035, 8)
    this.lid.add(w.mesh({ rough: 0.85 })); this.add(this.lid)
    for (const [ww, h, z] of [[0.62, 0.55, 1.02], [0.42, 0.42, 1.06]]) { const f = flame(ww, h); f.position.set(0, 0.03, z); this.add(f); this.fire.push(f) }
  }
  /** 掀盖，饺子往外蹿。long：盖子掀开多少秒 */
  cheer(power = 1, long = 1.6) { this.stay = Math.max(this.stay, long); this.boil = 1; this.jump.forEach((j, i) => { if (Math.random() < 0.35 + 0.35 * power) { j.t = -i * 0.02; j.h = (0.9 + Math.random() * 0.9) * power; j.dir = (Math.random() - 0.5) * 0.7 } }) }
  step(k: Tick) {
    this.stay -= k.dt; this.boil = damp(this.boil, 0, 1.6, k.dt); const hot = this.stay > 0 || k.fever > 1.5, v = 0.35 + 0.16 * k.fever + 0.4 * k.kick * k.energy + this.boil
    this.open = damp(this.open, hot ? 1 : 0, hot ? 9 : 3, k.dt); this.soup.uniforms.v.value = v
    const rat = (1 - this.open) * (0.03 + 0.09 * Math.abs(Math.sin(k.beat * Math.PI)) * k.energy) + 0.015 * Math.abs(Math.sin(k.now * 23)); this.lid.position.set(-0.25 * this.open, 0.75 + rat + 0.42 * this.open + 0.5 * Math.sin(Math.PI * this.open), -0.98 * this.open); this.lid.rotation.set(-1.22 * this.open + 0.05 * Math.sin(k.now * 21) * (1 - this.open), 0, 0.12 * this.open + 0.05 * Math.sin(k.now * 17) * (1 - this.open))
    for (let i = 0; i < this.n; i++) {
      const j = this.jump[i], a = i * 2.4 + 0.12 * Math.sin(k.now * 0.7 + i), r = 0.62 * Math.sqrt((i + 0.4) / this.n), f = (j.t += k.dt) / 0.72, up = f > 0 && f < 1 ? 4 * f * (1 - f) * j.h : 0
      this.bob.put(i, Math.cos(a) * r + j.dir * up * 0.5, 0.56 + 0.045 * Math.sin(k.now * 4.1 + i * 1.9) * (0.6 + v) + 0.05 * k.kick * k.energy * (i % 2) + up, Math.sin(a) * r, (up ? f * TAU : 0) + 0.25 * Math.sin(k.now * 2 + i), a * 1.7 + k.now * 0.2, 0.3 * Math.sin(k.now * 2.6 + i * 2), 0.36)
    }
    for (let i = 0; i < 26; i++) { const t = fract(k.now * (0.8 + 0.5 * v) * (0.7 + ((i * 0.37) % 0.6)) + i * 0.37), a = i * 2.4 + Math.floor(k.now * (0.8 + 0.5 * v) * (0.7 + ((i * 0.37) % 0.6)) + i * 0.37) * 1.7, r = 0.76 * Math.sqrt((i + 0.5) / 26), s = i / 26 < 0.35 + 0.5 * v ? (0.03 + 0.05 * ((i * 0.61) % 1)) * Math.min(1, t * 1.6) * (t < 0.94 ? 1 : 0) : 0; this.bubble.put(i, Math.cos(a) * r, 0.605, Math.sin(a) * r, 0, 0, 0, Math.max(0.0001, s)) }
    this.bob.flush(); this.bubble.flush(); this.fire.forEach((f, i) => flameOn(f, 0.7 + 0.12 * k.fever + 0.35 * k.kick + 0.4 * this.boil - i * 0.1))
  }
}
/** 盖帘：高粱秆穿的圆帘子，包好的饺子都往上码 */
export const trayGeo = (r = 1) => once('tray' + r, () => {
  const b = new Bits(), n = 42, stalk = r / n
  for (const [y, turn] of [[stalk, 0], [stalk * 2.8, 1]] as const) for (let i = 0; i < n; i++) {
    const z = -r + stalk + i * stalk * 2, w = Math.sqrt(Math.max(0, r * r - z * z)), g = new THREE.CylinderGeometry(stalk, stalk, w * 2, 6); g.rotateZ(Math.PI / 2)
    b.put(g, ['#dcb26a', '#cfa057', '#e6c17d', '#c08f49'][(i * 7 + turn) % 4], 0, y, z)
    if (turn) continue
  }
  const g = b.geo(), up = g.attributes.position
  // 上面一层转九十度，横竖两层穿在一起
  for (let i = up.count / 2; i < up.count; i++) { const x = up.getX(i); up.setX(i, up.getZ(i)); up.setZ(i, -x); const q = g.attributes.normal, nx = q.getX(i); q.setX(i, q.getZ(i)); q.setZ(i, -nx) }
  return g
})
/** 盖帘上一圈一圈码饺子的位置：[x, z, 朝向] */
export function trayRings(r: number, size: number): [number, number, number][] {
  const o: [number, number, number][] = [[0, 0, 0]]
  for (let q = size * 0.62; q < r - size * 0.3; q += size * 0.62) { const n = Math.max(5, Math.floor((TAU * q) / (size * 1.06))); for (let i = 0; i < n; i++) { const a = (i / n) * TAU + q; o.push([Math.cos(a) * q, Math.sin(a) * q, -a - Math.PI / 2]) } }
  return o
}

/** 吃的用这种材质：带颜色、有点油光 */
export const tasty = (o: { rough?: number; glow?: number } = {}) => { const m = mat('#ffffff', { rough: o.rough ?? 0.4 }); m.vertexColors = true; m.emissive = col('#6a4a2c'); m.emissiveIntensity = 0.26; if (o.glow) { m.emissive = col('#ffffff'); m.emissiveIntensity = o.glow } return m }
/** 摆一件不动的吃的 */
export function dish(g: THREE.BufferGeometry, size = 1, o: { rough?: number } = {}) { const m = new THREE.Mesh(g, tasty(o)); m.scale.setScalar(size); m.castShadow = m.receiveShadow = true; return m }

/** 按中时往外撒一把吃的。kinds：模型、多大、占几成 */
export class Toss extends THREE.Group {
  private list: { s: Spray; share: number; left: number }[]
  constructor(kinds: [THREE.BufferGeometry, number, number][], o: SprayOptions = {}) {
    super()
    this.list = kinds.map(([g, size, share]) => { const s = new Spray(g, '#ffffff', { n: 90, gravity: 9, drag: 0.25, spin: 7, glow: 0.12, shine: 0.25, ...o }); s.userData.size = size; this.add(s); return { s, share, left: Math.random() } })
  }
  /** 往四周撒 n 个 */
  burst(n: number, x: number, y: number, z: number, o: { speed?: number; up?: number; life?: number; spread?: number } = {}) {
    for (const q of this.list) { q.left += n * q.share; const k = Math.floor(q.left); q.left -= k; if (k > 0) q.s.burst(k, x, y, z, { speed: 2.6, up: 5.6, life: 1.7, spread: 1, ...o, size: q.s.userData.size as number }) }
  }
  /** 让风从左边刮过来 n 个 */
  blow(n: number, y = 0.4, h = 2.6) {
    for (const q of this.list) q.s.emit(Math.round(n * q.share), () => ({ x: -7 - Math.random() * 3, y: y + Math.random() * h, z: -2.2 + Math.random() * 2.8, vx: 5.5 + Math.random() * 4, vy: 1.5 + Math.random() * 2.4, vz: Math.random() - 0.5, life: 2.3 + Math.random() * 0.6, size: (q.s.userData.size as number) * (0.8 + Math.random() * 0.5) }))
  }
  /** 从天上往下掉 n 个 */
  rain(n: number, w = 8, y = 5.4, z = -1.4) {
    for (const q of this.list) { const k = Math.round(n * q.share); q.s.emit(k, () => ({ x: (Math.random() - 0.5) * w, y: y + Math.random() * 2.4, z: z + (Math.random() - 0.5) * 2.4, vx: 0, vy: -0.6, vz: 0.2, life: 1.8 + Math.random() * 0.7, size: (q.s.userData.size as number) * (0.8 + Math.random() * 0.5) })) }
  }
}
/** 一缕热气，摆在刚出锅的东西上头 */
export const steam = (x: number, y: number, z: number, w = 0.7, h = 1.3, n = 16, color: Hex = '#ffffff') => new Drift({ n, shape: 'dot', color, box: [w, h, w * 0.7], at: [x, y, z], vel: [0.04, 0.42, 0], size: w * 0.26, sway: 0.09, opacity: 0.055, glow: 0.3 })
/** 码在盘子里的一堆：下面一圈、上面几个 */
export function pile(g: THREE.BufferGeometry, n: number, size: number, r = 0.27, o: { y?: number; stand?: boolean } = {}) {
  const m = new Many(g, tasty(), n), R = rng(n + 3); let i = 0, y = o.y ?? 0.05
  for (let q = Math.ceil(n * 0.6), k = r; i < n; y += size * 0.27, k *= 0.52, q = Math.ceil((n - i) * 0.7)) for (let c = 0; c < q && i < n; c++, i++) { const a = (c / q) * TAU + y * 9; m.put(i, Math.cos(a) * k, y, Math.sin(a) * k, (R() - 0.5) * 0.3, -a + (R() - 0.5) * 0.6 + (o.stand ? 0 : 1.57), (R() - 0.5) * 0.3, size) }
  m.flush(); m.frustumCulled = false
  return m
}

export interface Spot { x: number; y?: number; z: number; s?: number; yaw?: number; /** 晚几拍跳 */ late?: number }
/** 一群会跟着拍子蹦的饺子精。按中了一起蹿高转一圈，失误了一起歪倒 */
export class Buddies extends Many {
  private rose = 9
  private fell = 9
  private a: { j: number; f: number }[]
  constructor(readonly spots: Spot[], o: { skin?: Skin; geo?: THREE.BufferGeometry; tint?: Hex[] } = {}) {
    super(o.geo ?? dumplingBuddy(o.skin), tasty(), spots.length)
    this.a = spots.map(() => ({ j: 0, f: 0 }))
    if (o.tint) spots.forEach((_, i) => this.tint(i, col(o.tint![i % o.tint!.length])))
  }
  /** 按中了：power 越大蹦得越高 */
  cheer(power = 1) { this.rose = 0; this.fell = 9; this.a.forEach(q => { q.j = power }) }
  flop() { this.fell = 0 }
  step(k: Tick, wild = k.fever) {
    this.rose += k.dt; this.fell += k.dt
    this.spots.forEach((q, i) => {
      const b = k.beat - (q.late ?? (i % 2) * 0.5), f = fract(b), s = (q.s ?? 0.4), odd = Math.floor(b) % 2 ? 1 : -1, power = 0.35 + 0.4 * k.energy + 0.18 * wild
      const t = this.rose - i * 0.018, leap = t > 0 && t < 0.62 ? Math.sin((t / 0.62) * Math.PI) : 0, hop = Math.sin(f * Math.PI) * (1 - 0.25 * f), sq = hitEnv(f, 6)
      this.a[i].f = damp(this.a[i].f, this.fell < 1.1 ? 1 : 0, 11, k.dt)
      const fall = this.a[i].f, h = (hop * 0.3 * power + leap * 0.85 * this.a[i].j) * (1 - fall), wide = 1 + (0.17 * sq * power - 0.1 * hop) * (1 - fall)
      this.put(i, q.x + 0.05 * s * odd * power, (q.y ?? 0) + h * s + 0.1 * s * fall, q.z, fall * 1.35 * (i % 2 ? 1 : 0.8), (q.yaw ?? 0) + leap * TAU * (t / 0.62) + 0.16 * odd * power, 0.13 * odd * hop * power * (1 - fall), s * wide, s * (1 + (0.2 * hop - 0.24 * sq) * power * (1 - fall)), s * wide)
    })
    this.flush()
  }
}
