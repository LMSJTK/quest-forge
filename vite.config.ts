import path from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig(({ mode }) => {
  const isPlayOnly = process.env.VITE_BUILD_MODE === 'play' || mode === 'play';

  return {
    plugins: [react()],
    define: {
      'import.meta.env.VITE_BUILD_MODE': JSON.stringify(isPlayOnly ? 'play' : 'studio'),
    },
    resolve: {
      alias: {
        '@shared': path.resolve(import.meta.dirname, 'shared'),
        '@game': path.resolve(import.meta.dirname, 'src/game'),
        '@studio': path.resolve(import.meta.dirname, 'src/studio'),
      },
    },
    server: {
      port: 5173,
      host: true,
      allowedHosts: true,
      cors: true,
      proxy: {
        '/api': 'http://localhost:3001',
        '/raw-cache': 'http://localhost:3001',
        '/draft-previews': 'http://localhost:3001',
        '/draft-audio': 'http://localhost:3001',
      },
    },
    preview: {
      port: 4173,
      host: true,
      allowedHosts: true,
      cors: true,
    },
  };
});
