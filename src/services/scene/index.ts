import type { EasyThreeApp } from 'easy-three';
import { SceneController } from './controller';

// 单例引用：整个页面生命周期只维护一个 SceneController。
// 这样在任意组件中都可以通过 useSceneController() 获取到同一份场景控制状态。
let sceneController: SceneController | null = null;

// 绑定控制器到 EasyThreeApp。通常在场景初始化成功后只调用一次。
export const bindSceneController = (app: EasyThreeApp): SceneController => {
  sceneController = new SceneController(app);
  return sceneController;
};

// 获取已绑定的控制器；如果未初始化则抛错，避免“空控制器”导致隐性问题。
export const useSceneController = (): SceneController => {
  if (!sceneController) {
    throw new Error('SceneController is not initialized. Call bindSceneController(app) first.');
  }
  return sceneController;
};

// 页面销毁时调用：执行控制器内部资源释放，并清空单例引用。
export const clearSceneController = (): void => {
  sceneController?.destroy();
  sceneController = null;
};

export * from './controller';
export * from './init';
