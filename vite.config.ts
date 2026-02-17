import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa';
import path from 'node:path';


export default defineConfig(({ mode }) => ({
  plugins: [react(),
  VitePWA({
    registerType: 'autoUpdate', // Cambiar a autoUpdate para actualizaciones automáticas
    injectRegister: 'auto', // Habilitar registro automático
    disable: mode === 'development', // Habilitar PWA
    devOptions: {
      enabled: false, // Habilitar en desarrollo para pruebas
      suppressWarnings: true, // Suprimir warnings en desarrollo
      type: 'module'
    },
    manifest: {
      name: 'Aplicación PWA Contagramm',
      short_name: 'Contagramm',
      description: 'Una aplicación PWA increíble',
      icons: [
        {
          src: 'favicon192.png',
          sizes: '192x192',
          type: 'icon/png',
        },
        {
          src: 'favicon512.png',
          sizes: '512x512',
          type: 'icon/png',
        },

      ],
      start_url: "/usuarios/login",
      display: "standalone",
      background_color: "#ffffff",
      theme_color: "#000000"
    },
    workbox: {
      maximumFileSizeToCacheInBytes: 4 * 1024 * 1024, // 4 MiB
      globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
      skipWaiting: true, // Activar inmediatamente el nuevo service worker
      clientsClaim: true, // Tomar control inmediato de todas las páginas
      runtimeCaching: [
        {
          urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
          handler: 'CacheFirst',
          options: {
            cacheName: 'google-fonts-cache',
            expiration: {
              maxEntries: 10,
              maxAgeSeconds: 60 * 60 * 24 * 365 // 365 days
            }
          }
        },
        {
          urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
          handler: 'CacheFirst',
          options: {
            cacheName: 'google-fonts-static-cache',
            expiration: {
              maxEntries: 10,
              maxAgeSeconds: 60 * 60 * 24 * 365 // 365 days
            }
          }
        },
        {
          urlPattern: /^https:\/\/firestore\.googleapis\.com\/.*/i,
          handler: 'NetworkFirst',
          options: {
            cacheName: 'firestore-cache',
            networkTimeoutSeconds: 3,
            expiration: {
              maxEntries: 50,
              maxAgeSeconds: 60 * 5 // 5 minutes
            }
          }
        },
        {
          urlPattern: /^https:\/\/.*\.firebaseapp\.com\/.*/i,
          handler: 'NetworkFirst',
          options: {
            cacheName: 'firebase-cache',
            networkTimeoutSeconds: 3,
            expiration: {
              maxEntries: 20,
              maxAgeSeconds: 60 * 10 // 10 minutes
            }
          }
        }
      ]
    },
  }),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'), // '@' apunta a src/
    },
  },
}))
