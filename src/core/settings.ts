import type { Settings } from './types'

const KEY = 'rhythm-game.settings'
const DEFAULTS: Settings = { level: 'normal', offset: 0, music: 0.8, fx: 0.8, quality: 'auto', voice: 'm', calm: false }

/** 一项一项地认，坏掉的那一项用默认值 */
export function loadSettings(): Settings {
  let raw: Partial<Record<keyof Settings, unknown>> = {}
  try { raw = Object(JSON.parse(localStorage.getItem(KEY) ?? '{}')) } catch { /* 用默认值 */ }
  const num = (v: unknown, lo: number, hi: number, other: number) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : other
  const one = <T>(v: unknown, of: readonly T[], other: T) => (of.includes(v as T) ? (v as T) : other)
  return {
    level: one(raw.level, ['easy', 'normal', 'hard', 'crazy'], DEFAULTS.level),
    offset: num(raw.offset, -500, 500, DEFAULTS.offset),
    music: num(raw.music, 0, 1, DEFAULTS.music),
    fx: num(raw.fx, 0, 1, DEFAULTS.fx),
    quality: one(raw.quality, ['auto', 'high', 'low'], DEFAULTS.quality),
    voice: one(raw.voice, ['m', 'f', 'off'], DEFAULTS.voice),
    calm: one(raw.calm, [true, false], DEFAULTS.calm),
  }
}

export function saveSettings(s: Settings): void {
  try { localStorage.setItem(KEY, JSON.stringify(s)) } catch { /* 存不了就只在这一次有效 */ }
}
