# Vue3 + Vite + Pinia + Axios + Vue Router Template

This is a starter template for a Vue 3 project using Vite, Pinia for state management, Axios for HTTP requests, and Vue Router for routing. Uses TypeScript and configures `@` alias.

## Setup

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Development server**:
   ```bash
   npm run dev
   ```
   The app will be available at `http://localhost:3000`.

3. **Build**:
   ```bash
   npm run build
   ```

4. **Preview production build**:
   ```bash
   npm run serve
   ```

## Project Structure

- `src/main.ts`: Entry point, sets up Vue, Pinia, Router, and Axios defaults.
- `src/App.vue`: Root component, uses `<router-view />`.
- `src/router/index.ts`: Router setup, '/' points to `views/index.vue`.
- `src/views/index.vue`: Home view.
- `src/components/HelloWorld.vue`: Example component demonstrating Pinia and Axios usage.
- `src/stores/counter.ts`: Example Pinia store.
- `src/services/api.ts`: Axios instance setup with interceptors.
- `tsconfig.json`: Configures TypeScript and `@` alias.
- `vite.config.ts`: Vite config with alias.
- `.gitignore`: Ignore `node_modules`, `dist`, `.env` etc.

## Usage

- 修改 `axios.defaults.baseURL` 或在 `src/services/api.ts` 中配置并导入使用。
- 新增 Pinia store、组件、视图，根据需要扩展路由。
- 使用 `@/` 别名引用 `src` 下路径。

祝开发顺利！