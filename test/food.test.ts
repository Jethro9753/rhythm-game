import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import * as food from '../src/stage/food'

/** 三角形围出来的体积。面朝里就是负的，画出来是个空壳 */
function volume(g: THREE.BufferGeometry) {
  const p = g.attributes.position, n = g.index?.count ?? p.count, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3()
  let v = 0
  for (let i = 0; i < n; i += 3) { const [x, y, z] = [0, 1, 2].map(k => g.index?.getX(i + k) ?? i + k); a.fromBufferAttribute(p, x); b.fromBufferAttribute(p, y); c.fromBufferAttribute(p, z); v += a.dot(b.cross(c)) / 6 }
  return v
}
const all: Record<string, () => THREE.BufferGeometry> = {
  水饺: () => food.dumpling(), 细的水饺: () => food.dumpling({ fine: true }), 煎饺: () => food.dumpling({ skin: 'fried' }), 金饺子: () => food.dumpling({ skin: 'gold' }), 粉饺子: () => food.dumpling({ skin: 'pink' }), 有脸的饺子: () => food.dumplingBuddy(),
  鸡架: () => food.chickenRack(), 细的鸡架: () => food.chickenRack({ fine: true }), 锅包肉: food.porkSlice, 肉串: food.skewer, 糖葫芦: food.tanghulu, 红肠: food.sausage, 大葱: food.leek, 蒜: food.garlic, 冻梨: food.frozenPear, 粘豆包: food.stickyBun, 辣椒: food.chili, 苞米: food.corn, 盘子: food.plateGeo, 笼屉: food.tierGeo, 笼盖: food.lidGeo,
}

describe('吃的', () => {
  it.each(Object.entries(all))('%s：面朝外，有颜色，大小合适', (_, make) => {
    const g = make(), p = g.attributes.position.array as Float32Array
    expect(p.length).toBeGreaterThan(90)
    expect(p.every(Number.isFinite)).toBe(true)
    expect(g.attributes.color.count).toBe(g.attributes.position.count)
    expect(volume(g)).toBeGreaterThan(0)
    g.computeBoundingSphere(); expect(g.boundingSphere!.radius).toBeGreaterThan(0.1); expect(g.boundingSphere!.radius).toBeLessThan(3)
    // 每样只捏一次，后面都用同一份
    expect(make()).toBe(g)
  })
})
