import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const FREEPIK_PROXY_TARGET =
  process.env.VITE_FREEPIK_PROXY_TARGET || 'http://127.0.0.1:5001';

export default defineConfig({
  plugins: [react()],
  publicDir: 'public',
  server: {
    open: true,
    proxy: {
      '/api/freepik': {
        target: FREEPIK_PROXY_TARGET,
        changeOrigin: true,
        secure: true,
        rewrite: (path) => path.replace(/^\/api\/freepik/, '/v1/ai/text-to-image')
      }
    }
  }
});
