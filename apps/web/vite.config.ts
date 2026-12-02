import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const SERVER = 'http://127.0.0.1:4000';

export default defineConfig({
  plugins: [react()],
  resolve: { conditions: ['dev-cockpit-source'] },
  server: {
    host: '127.0.0.1',
    port: 5173,
    // The server trusts exactly this origin in development; a fallback port would be refused (403).
    strictPort: true,
    proxy: {
      '/api': SERVER,
      '/hooks': SERVER,
      '/ws': { target: SERVER, ws: true },
    },
  },
});
