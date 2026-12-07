import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const apiProxy = {
  '/api': { target: 'http://127.0.0.1:4150', changeOrigin: true },
  '/files': { target: 'http://127.0.0.1:4150', changeOrigin: true },
  '/healthz': { target: 'http://127.0.0.1:4150', changeOrigin: true },
};

export default defineConfig({
  plugins: [react()],
  server: { port: 5173, proxy: apiProxy },
  preview: { proxy: apiProxy },
});
