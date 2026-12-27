import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      // Serve .fbx and .glb binary 3D files with explicit MIME types so proxies never sniff or reject empty Content-Type headers.
      {
        name: 'serve-3d-asset-mime',
        configureServer(server) {
          server.middlewares.use((req, res, next) => {
            const urlPath = (req.url || '').split('?')[0];
            const lower = urlPath.toLowerCase();
            const isFbx = lower.endsWith('.fbx');
            const isGlb = lower.endsWith('.glb');
            if (isFbx || isGlb) {
              const safeRel = path
                .normalize(decodeURIComponent(urlPath))
                .replace(/^(\.\.(\/|\\|$))+/, '')
                .replace(/^[/\\]+/, '');
              const publicDir = path.resolve(__dirname, 'public');
              const filePath = path.resolve(publicDir, safeRel);
              if (
                filePath.startsWith(publicDir + path.sep) &&
                fs.existsSync(filePath) &&
                fs.statSync(filePath).isFile()
              ) {
                const stat = fs.statSync(filePath);
                res.statusCode = 200;
                res.setHeader(
                  'Content-Type',
                  isGlb ? 'model/gltf-binary' : 'application/octet-stream',
                );
                res.setHeader('Content-Length', String(stat.size));
                res.setHeader('Cache-Control', 'no-cache');
                if (req.method === 'HEAD') {
                  res.end();
                } else {
                  fs.createReadStream(filePath).pipe(res);
                }
                return;
              }
            }
            next();
          });
        },
        configurePreviewServer(server) {
          server.middlewares.use((req, res, next) => {
            const urlPath = (req.url || '').split('?')[0].toLowerCase();
            if (urlPath.endsWith('.fbx')) {
              res.setHeader('Content-Type', 'application/octet-stream');
            } else if (urlPath.endsWith('.glb')) {
              res.setHeader('Content-Type', 'model/gltf-binary');
            }
            next();
          });
        },
      },
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    // Pre-bundle pre-installed React hook libraries at boot so lazy discovery
    // with HMR disabled cannot split React across mismatched .vite/deps hashes.
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    build: {
      target: 'es2022',
      chunkSizeWarningLimit: 1200,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return undefined;
            if (id.includes('@dimforge') || id.includes('@react-three/rapier')) {
              return 'rapier-physics';
            }
            if (
              id.includes('@react-three/fiber') ||
              id.includes('@react-three/drei') ||
              id.includes('@react-three/postprocessing') ||
              id.includes('postprocessing')
            ) {
              return 'r3f-ecosystem';
            }
            if (id.includes('/three/') || id.includes('three-stdlib')) {
              return 'three-core';
            }
            if (
              id.includes('/react/') ||
              id.includes('/react-dom/') ||
              id.includes('/zustand/')
            ) {
              return 'react-vendor';
            }
            return undefined;
          },
        },
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
