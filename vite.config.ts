import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  // 相对路径, 打包产物可以放在任意静态目录下
  base: './',
  plugins: [react(), tailwindcss()],
})
