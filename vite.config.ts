import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

/**
 * Writes dist/sw.js from pwa/sw.template.js with the list of files to precache and a version
 * taken from their (hashed) names, so every deploy gets a new service worker.
 */
function serviceWorker(): Plugin {
  return {
    name: 'careall-service-worker',
    apply: 'build',
    generateBundle(_opts, bundle) {
      const built = Object.keys(bundle).filter((f) => !f.endsWith('.map') && f !== 'index.html' && f !== 'sw.js');
      const pub = readdirSync('public').filter((f) => /\.(png|svg|webmanifest|ico)$/.test(f));
      const assets = ['/index.html', ...pub.map((f) => `/${f}`), ...built.map((f) => `/${f}`)];
      const version = createHash('sha256').update(assets.sort().join('|')).digest('hex').slice(0, 12);
      const source = readFileSync('pwa/sw.template.js', 'utf8').replace('__VERSION__', version).replace('__ASSETS__', JSON.stringify(assets));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

// In development the API runs on :4000; the proxy keeps the refresh cookie same-origin.
export default defineConfig({
  plugins: [react(), tailwindcss(), serviceWorker()],
  server: {
    port: 5173,
    proxy: { '/api': { target: 'http://127.0.0.1:4000', changeOrigin: false } },
  },
  build: {
    sourcemap: false,
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks(id: string) {
          if (!id.includes('node_modules')) return undefined;
          if (/recharts|d3-|victory/.test(id)) return 'charts';
          if (id.includes('gsap')) return 'motion';
          if (/react|scheduler/.test(id)) return 'react';
          return 'vendor';
        },
      },
    },
  },
});
