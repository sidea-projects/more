import { cloudflare } from '@cloudflare/vite-plugin';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig(({ command }) => ({
  // import.meta.env.DEV는 빌드에서도 true가 될 수 있어서 쓰지 않는다
  define: { __LOCAL_DEV__: command === 'serve' },
  plugins: [react(), cloudflare()],
  resolve: { tsconfigPaths: true },
}));
