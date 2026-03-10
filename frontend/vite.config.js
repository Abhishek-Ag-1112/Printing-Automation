import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
  ],

  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:5000',
        changeOrigin: true,
      },
    },
  },

  build: {
    // Raise inline limit so small SVGs/images go inline (fewer HTTP requests)
    assetsInlineLimit: 4096,

    // Warn when a chunk exceeds 400 kB
    chunkSizeWarningLimit: 400,

    rollupOptions: {
      output: {
        // Human-readable chunk names for caching clarity
        chunkFileNames: 'assets/[name]-[hash].js',
        entryFileNames: 'assets/[name]-[hash].js',
        assetFileNames: 'assets/[name]-[hash].[ext]',

        manualChunks(id) {
          // Firebase in its own chunk — it's huge and rarely changes
          if (id.includes('firebase')) return 'firebase';

          // Framer-motion in its own chunk
          if (id.includes('framer-motion')) return 'framer-motion';

          // react-icons in its own chunk
          if (id.includes('react-icons')) return 'react-icons';

          // All other node_modules → vendor chunk
          if (id.includes('node_modules')) return 'vendor';
        },
      },
    },

    // Minify with esbuild (default, fastest)
    minify: 'esbuild',

    // Generate source maps only in development
    sourcemap: false,
  },
})
