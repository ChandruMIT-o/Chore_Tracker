import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  server: {
    host: true,
    port: 5173,
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      devOptions: {
        enabled: true,
      },
      workbox: {
        importScripts: ['sw-notification-click.js'],
      },
      includeAssets: ['logo.svg', 'pwa-icon.svg'],
      manifest: {
        name: 'FlatSync — Chore Tracker',
        short_name: 'FlatSync',
        description: 'Fair, gamified chore & effort tracker for Chandru, Somil & Mandar',
        theme_color: '#C7C6F8',
        background_color: '#F4F3F8',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        icons: [
          {
            src: '/pwa-icon.svg',
            sizes: '192x192 512x512',
            type: 'image/svg+xml',
            purpose: 'any maskable',
          },
        ],
      },
    }),
  ],
})
