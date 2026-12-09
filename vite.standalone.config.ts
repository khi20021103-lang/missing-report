process.env.NODE_ENV = 'production';

import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig({
  mode: 'production',
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'inline-standalone-into-index',
      apply: 'build',
      closeBundle(error?: Error): void {
        if (error) {
          return;
        }
        const outDir = path.resolve(__dirname, 'standalone');
        const cssPath = path.join(outDir, 'app.css');
        const jsPath = path.join(outDir, 'app.js');
        const indexPath = path.resolve(__dirname, 'index.html');

        if (!fs.existsSync(jsPath) || !fs.existsSync(indexPath)) {
          return;
        }

        const css = fs.existsSync(cssPath)
          ? fs
              .readFileSync(cssPath, 'utf8')
              .replace(/<\/style/gi, '<\\/style')
              .replace(
                /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/g,
                '',
              )
          : '';
        const js = fs
          .readFileSync(jsPath, 'utf8')
          .replace(/<\/script/gi, '<\\/script')
          .replace(
            /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/g,
            (ch) => `\\u${ch.charCodeAt(0).toString(16).padStart(4, '0')}`,
          );

        const fallbackBlock = [
          '<!-- standalone-fallback -->',
          `<style>${css}</style>`,
          `<script>${js}</script>`,
          '<!-- /standalone-fallback -->',
        ].join('\n    ');

        const currentHtml = fs.readFileSync(indexPath, 'utf8');
        const updatedHtml = currentHtml.replace(
          /<!-- standalone-fallback -->[\s\S]*?<!-- \/standalone-fallback -->/,
          () => fallbackBlock,
        );
        fs.writeFileSync(indexPath, updatedHtml, 'utf8');
        fs.rmSync(outDir, {recursive: true, force: true});
      },
    },
  ],
  define: {
    'process.env.NODE_ENV': '"production"',
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
    },
    dedupe: ['react', 'react-dom'],
  },
  build: {
    outDir: 'standalone',
    emptyOutDir: true,
    cssCodeSplit: false,
    minify: true,
    lib: {
      entry: path.resolve(__dirname, 'src/main.tsx'),
      name: 'LostFoundApp',
      formats: ['iife'],
      fileName: () => 'app.js',
    },
    rollupOptions: {
      output: {
        assetFileNames: (assetInfo) => {
          if (assetInfo.name && assetInfo.name.endsWith('.css')) {
            return 'app.css';
          }
          return '[name][extname]';
        },
      },
    },
  },
});
