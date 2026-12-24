import { createReadStream, existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/** Fonts and decoders that pdf.js loads on demand, served from the app so that the PDF preview works offline. */
function pdfjsAssets(): Plugin {
  const root = path.resolve(import.meta.dirname, 'node_modules/pdfjs-dist');
  const folders = ['standard_fonts', 'cmaps', 'wasm'];
  return {
    name: 'pdfjs-assets',
    configureServer(server) {
      server.middlewares.use('/pdfjs', (req, res, next) => {
        const [folder, file] = decodeURIComponent((req.url || '').split('?')[0]).split('/').filter(Boolean);
        const full = path.join(root, folder || '', path.basename(file || ''));
        if (!folders.includes(folder) || !file || !existsSync(full)) return next();
        if (file.endsWith('.wasm')) res.setHeader('Content-Type', 'application/wasm');
        if (file.endsWith('.js')) res.setHeader('Content-Type', 'application/javascript');
        createReadStream(full).pipe(res);
      });
    },
    generateBundle() {
      for (const folder of folders) {
        for (const file of readdirSync(path.join(root, folder))) {
          this.emitFile({ type: 'asset', fileName: `pdfjs/${folder}/${file}`, source: readFileSync(path.join(root, folder, file)) });
        }
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), pdfjsAssets()],
  server: {
    port: 4172,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:4171',
        changeOrigin: true,
      },
    },
  },
});
