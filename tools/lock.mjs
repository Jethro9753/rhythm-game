// 把 music/ 里的歌加密，写到指定的文件夹：只有带钥匙的链接能解开
// node tools/lock.mjs 输出文件夹。钥匙存在 music/key.txt，不进仓库；没有就新做一把
import { createCipheriv, randomBytes } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

const out = process.argv[2], at = 'music/key.txt'
if (!out) { console.error('用法：node tools/lock.mjs 输出文件夹'); process.exit(1) }
if (!fs.existsSync(at)) fs.writeFileSync(at, randomBytes(32).toString('base64url') + '\n', { mode: 0o600 })
const key = Buffer.from(fs.readFileSync(at, 'utf8').trim(), 'base64url')
fs.mkdirSync(out, { recursive: true })
let size = 0
const songs = JSON.parse(fs.readFileSync('src/data/songs.json', 'utf8'))
for (const s of songs) {
  const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', key, iv)
  const data = Buffer.concat([iv, c.update(fs.readFileSync(`music/${s.file}`)), c.final(), c.getAuthTag()])
  fs.writeFileSync(path.join(out, `${String(s.n).padStart(2, '0')}.bin`), data)
  size += data.length
}
console.log(`${songs.length} 首，${(size / 1e6).toFixed(1)} MB`)
