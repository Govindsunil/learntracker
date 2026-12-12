import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  const { PORT = '3001' } = loadEnv(mode, '.', '');
  return {
    plugins: [react()],
    server: {
      proxy: {
        '/api': `http://localhost:${PORT}`,
      },
    },
    optimizeDeps: {
      exclude: ['lucide-react'],
    },
  };
});
