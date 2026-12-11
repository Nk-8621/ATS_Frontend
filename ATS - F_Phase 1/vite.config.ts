import http from 'node:http';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// During development, calls to /api are forwarded to the .NET API.
// Default: http://127.0.0.1:5001 (the API's plain-HTTP port, no certificate needed).
// 127.0.0.1 rather than "localhost": on Windows, "localhost" can be tried as IPv6 first, which slows every call.
// Override with VITE_API_PROXY_TARGET in .env.local.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [react()],
    server: {
      port: 5173,
      // Prepare the app's files when the dev server starts, so the first page opens faster.
      warmup: { clientFiles: ['./src/main.tsx', './src/app/*.tsx', './src/pages/**/*.tsx'] },
      proxy: {
        '/api': {
          target: env.VITE_API_PROXY_TARGET || 'http://127.0.0.1:5001',
          changeOrigin: true,
          secure: false,
          // Re-use connections to the API instead of opening a new one for every call.
          agent: new http.Agent({ keepAlive: true }),
        },
      },
    },
  };
});
