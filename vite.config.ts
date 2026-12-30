import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

// 打成一个 index.html：放到网页上能玩，下载后双击也能玩
export default defineConfig({
  base: './',
  plugins: [viteSingleFile()],
  build: { target: 'es2022', assetsInlineLimit: 100_000_000, chunkSizeWarningLimit: 4000 },
})
