import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  server: {
    host: true,
    port: 5173,
  },
  build: {
    chunkSizeWarningLimit: 600,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'firebase-firestore',
              test: /node_modules[\\/]@?firebase[\\/]firestore/,
              priority: 30,
            },
            {
              name: 'firebase-core',
              test: /node_modules[\\/]@?firebase[\\/]/,
              priority: 20,
            },
            {
              name: 'motion',
              test: /node_modules[\\/](motion|framer-motion)/,
              priority: 15,
            },
            {
              name: 'react-vendor',
              test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/,
              priority: 15,
            },
            {
              name: 'icons',
              test: /node_modules[\\/]lucide-react[\\/]/,
              priority: 10,
            },
          ],
        },
      },
    },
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
