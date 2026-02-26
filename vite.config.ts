import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import path from 'path';

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src')
    }
  },
  server: {
    proxy: {
      "/eco-resource-public": {
        target: "http://192.168.7.158:9212/",
        changeOrigin: true,
      },
      "/ecoSmartParkDemo": {
        target: "http://192.168.7.153:9604",
        changeOrigin: true,
      },
      "/assets-building_platform": {
        target: "http://192.168.7.158:9212/",
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/assets-building_platform/, '/eco-resource-public')
      },
      "/eco": {
        target: "http://192.168.7.158:9212/",
        changeOrigin: true,
      }

    },

    port: 3000
  }
});
