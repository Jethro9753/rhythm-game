import { paint, rng, TAU } from './kit'

type G = CanvasRenderingContext2D
/** 一朵牡丹：外层花瓣大而深，往里越来越小越亮 */
export function peony(g: G, x: number, y: number, r: number, tones: string[], seed = 1, heart = '#f2c14e') {
  const R = rng(seed), n = tones.length
  g.save(); g.lineJoin = 'round'
  for (let q = 0; q < n; q++) {
    const rr = r * (1 - q / (n + 0.6)), petals = 8 - q
    for (let i = 0; i < petals; i++) {
      const a = (i / petals) * TAU + q * 0.5 + R() * 0.25, pr = rr * (0.5 + R() * 0.08), cx = x + Math.cos(a) * rr * 0.52, cy = y + Math.sin(a) * rr * 0.52
      const f = g.createRadialGradient(x + Math.cos(a) * rr * 0.15, y + Math.sin(a) * rr * 0.15, 0, cx, cy, pr * 1.15)
      f.addColorStop(0, tones[Math.min(n - 1, q + 1)]); f.addColorStop(0.75, tones[q]); f.addColorStop(1, tones[Math.max(0, q - 1)])
      g.fillStyle = f
      g.beginPath()
      const px = Math.cos(a), py = Math.sin(a), nx = -py, ny = px
      g.moveTo(x + px * rr * 0.05, y + py * rr * 0.05)
      g.bezierCurveTo(x + px * rr * 0.3 + nx * pr, y + py * rr * 0.3 + ny * pr, x + px * rr + nx * pr * 0.9, y + py * rr + ny * pr * 0.9, x + px * rr * 0.93, y + py * rr * 0.93)
      g.bezierCurveTo(x + px * rr - nx * pr * 0.9, y + py * rr - ny * pr * 0.9, x + px * rr * 0.3 - nx * pr, y + py * rr * 0.3 - ny * pr, x + px * rr * 0.05, y + py * rr * 0.05)
      // 每片花瓣压一点影、勾一道亮边，叠起来才有层次
      g.shadowColor = 'rgba(70,0,16,.5)'; g.shadowBlur = pr * 0.3; g.shadowOffsetX = -px * pr * 0.1; g.shadowOffsetY = -py * pr * 0.1; g.fill()
      g.shadowColor = 'transparent'; g.globalAlpha = 0.55; g.strokeStyle = tones[Math.min(n - 1, q + 2)]; g.lineWidth = Math.max(0.8, r * 0.012); g.stroke()
      g.globalAlpha = 0.22; g.strokeStyle = tones[Math.max(0, q - 1)]; g.lineWidth = Math.max(0.6, r * 0.008); g.beginPath(); for (const v of [-0.4, 0, 0.4]) { g.moveTo(x + px * rr * 0.25, y + py * rr * 0.25); g.lineTo(x + px * rr * 0.8 + nx * pr * v, y + py * rr * 0.8 + ny * pr * v) } g.stroke(); g.globalAlpha = 1
    }
  }
  g.restore()
  g.fillStyle = heart
  for (let i = 0; i < 12; i++) { const a = R() * TAU, d = R() * r * 0.12; g.beginPath(); g.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, r * 0.028, 0, TAU); g.fill() }
}
export function leaf(g: G, x: number, y: number, len: number, a: number, tones: [string, string]) {
  g.save(); g.translate(x, y); g.rotate(a)
  const f = g.createLinearGradient(0, 0, len, 0); f.addColorStop(0, tones[0]); f.addColorStop(1, tones[1])
  g.fillStyle = f; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(len * 0.25, -len * 0.38, len * 0.75, -len * 0.3, len, 0); g.bezierCurveTo(len * 0.75, len * 0.3, len * 0.25, len * 0.38, 0, 0); g.fill()
  g.strokeStyle = tones[0]; g.lineWidth = len * 0.022; g.beginPath(); g.moveTo(len * 0.05, 0); g.lineTo(len * 0.92, 0)
  for (let i = 1; i < 5; i++) { g.moveTo(len * i * 0.18, 0); g.lineTo(len * (i * 0.18 + 0.12), -len * 0.15); g.moveTo(len * i * 0.18, 0); g.lineTo(len * (i * 0.18 + 0.12), len * 0.15) }
  g.stroke(); g.restore()
}

export interface Fabric { bg: string; flower: string[]; flower2: string[]; leaf: [string, string]; dot?: string }
export const RED_CLOTH: Fabric = { bg: '#b5122f', flower: ['#d9436b', '#f07f9c', '#fbb7c3', '#ffe3e0'], flower2: ['#f3e4cf', '#fff3e2', '#ffd9d2', '#fff8ef'], leaf: ['#0f5a3c', '#2f8f5b'], dot: '#f2b84b' }
export const BLACK_CLOTH: Fabric = { bg: '#120b0e', flower: ['#8f1230', '#c92a4b', '#ef6f86', '#ffc4c4'], flower2: ['#b9742a', '#e6a94a', '#f6d08a', '#fff0cf'], leaf: ['#0b3f33', '#1f7a5c'], dot: '#c9973f' }

/** 东北大花布，四面能接上 */
export function floral(f: Fabric, size = 1024, repeat: [number, number] = [1, 1]) {
  return paint(size, size, (g, w) => {
    g.fillStyle = f.bg; g.fillRect(0, 0, w, w)
    const list: [number, number, number, number][] = [[0.27, 0.3, 0.2, 0], [0.76, 0.72, 0.21, 0], [0.78, 0.2, 0.125, 1], [0.22, 0.8, 0.13, 1], [0.5, 0.52, 0.085, 1]]
    const around = (fn: (dx: number, dy: number) => void) => { for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]) fn(dx * w, dy * w) }
    const R = rng(4)
    for (const [x, y, r] of list) for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU + R() * 0.7, l = r * w * (0.75 + R() * 0.35); around((dx, dy) => leaf(g, x * w + dx + Math.cos(a) * r * w * 0.6, y * w + dy + Math.sin(a) * r * w * 0.6, l, a, f.leaf)) }
    list.forEach(([x, y, r, k], i) => around((dx, dy) => peony(g, x * w + dx, y * w + dy, r * w, k ? f.flower2 : f.flower, i + 3)))
    if (f.dot) { g.fillStyle = f.dot; for (let i = 0; i < 46; i++) { const x = R() * w, y = R() * w; if (list.some(q => Math.hypot(q[0] * w - x, q[1] * w - y) < q[2] * w * 1.5)) continue; g.beginPath(); g.arc(x, y, w * 0.006, 0, TAU); g.fill() } }
  }, { repeat })
}
