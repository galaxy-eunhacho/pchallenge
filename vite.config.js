import { defineConfig } from 'vite';

// 'npm run dev' 화면 개발용. 'npm run dev:api'(wrangler)가 켜져 있으면 /api를 그쪽으로 넘긴다.
export default defineConfig({
  server: { host: true, proxy: { '/api': 'http://localhost:8787' } },
  build: { target: 'es2020' },
});
