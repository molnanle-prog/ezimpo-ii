
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

import packageJson from './package.json';

export default defineConfig(({ command }) => ({
  define: {
    '__APP_VERSION__': JSON.stringify(packageJson.version),
  },
  plugins: [
    react(),
    {
      name: 'html-transform',
      transformIndexHtml(html) {
        let processedHtml = html.replace(/%VITE_APP_VERSION%/g, packageJson.version);
        if (command === 'build') {
          return processedHtml.replace(/<script type="importmap">[\s\S]*?<\/script>/, '');
        }
        return processedHtml;
      }
    }
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './')
    }
  },
  base: './',
  publicDir: 'public',
  // [CRITICAL] 백엔드 코드(Electron) 감지 차단
  server: {
    port: 5173,
    strictPort: true,
    host: true, // 모든 인터페이스에서 접속 허용 (어제 잘 됐던 환경으로 복귀)
    watch: {
      ignored: ['**/electron/**', '**/native-engine/**', '**/dist_installer/**']
    }
  },
  build: {
    target: 'esnext',
    outDir: 'dist',
    emptyOutDir: true,
    chunkSizeWarningLimit: 5000,
    minify: 'esbuild',
    sourcemap: false, // 메모리 절약
    rollupOptions: {
      // [FIX] 'fs', 'path', 'os', 'crypto' 등을 external 목록에서 제거
      // 이렇게 해야 Vite가 라이브러리(pdfjs-dist 등)의 browser 필드를 참조하여 올바르게 번들링함
      external: [
        'electron',
        /^electron\/.*/,
      ],
      output: {
        manualChunks: {
          vendor: ['react', 'react-dom', 'lucide-react'],
          pdf: ['pdfjs-dist', 'pdf-lib']
        }
      }
    }
  },
  optimizeDeps: {
    exclude: ['electron', 'electron-builder'],
    esbuildOptions: {
      target: 'esnext',
      supported: {
        'top-level-await': true
      },
    }
  }
}));
