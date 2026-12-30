// 把 music/ 里的歌也装进网页，打成一个双击就能玩的文件，只给自己留着玩：
// npm run build && node tools/pack.mjs 输出文件.html
import fs from 'node:fs'

const out = process.argv[2]
if (!out) { console.error('用法：node tools/pack.mjs 输出文件.html'); process.exit(1) }
const songs = JSON.parse(fs.readFileSync('src/data/songs.json', 'utf8')), page = fs.readFileSync('dist/index.html', 'utf8')
const tags = songs.map(s => `<script type="text/plain" data-song="${s.id}">${fs.readFileSync(`music/${s.file}`).toString('base64')}</script>`)
const at = page.lastIndexOf('</body>')
fs.writeFileSync(out, page.slice(0, at) + tags.join('\n') + '\n' + page.slice(at))
console.log(`${songs.length} 首，${(fs.statSync(out).size / 1e6).toFixed(1)} MB`)
