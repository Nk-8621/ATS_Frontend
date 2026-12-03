import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// During development, calls to /api are forwarded to the .NET API.
// Set VITE_API_PROXY_TARGET in .env.local (default https://localhost:7001).
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [react()],
    server: {
      port: 5173,
      proxy: {
        '/api': {
          target: env.VITE_API_PROXY_TARGET || 'https://localhost:7001',
          changeOrigin: true,
          secure: false,
        },
      },
    },
  };
});
