import { defineConfig } from 'vite'
import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import babel from '@rolldown/plugin-babel'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    tailwindcss(),
    react(),
    babel({ presets: [reactCompilerPreset()] })
  ],
  server: {
    // Proxy commented out — frontend connects directly to local backend (http://localhost:5001) with local PostgreSQL
    // proxy: {
    //   '/api/digital-twins': {
    //     target: 'http://localhost:5001',
    //     changeOrigin: true,
    //   },
    //   '/uploads/digital_twins': {
    //     target: 'http://localhost:5001',
    //     changeOrigin: true,
    //   },
    //   '/api': {
    //     target: 'https://tiltmeter-api.iotblitz.in',
    //     changeOrigin: true,
    //     secure: true,
    //     ws: true,
    //     headers: {
    //       Origin: 'https://inclinox.iotblitz.in',
    //     },
    //   },
    //   '/uploads': {
    //     target: 'https://tiltmeter-api.iotblitz.in',
    //     changeOrigin: true,
    //     secure: true,
    //   },
    // },
  },
})

