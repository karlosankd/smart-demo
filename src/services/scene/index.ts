import type { EasyThreeApp } from 'easy-three';
import { SceneController } from './controller';

let sceneController: SceneController | null = null;

export const bindSceneController = (app: EasyThreeApp): SceneController => {
  sceneController = new SceneController(app);
  return sceneController;
};

export const useSceneController = (): SceneController => {
  if (!sceneController) {
    throw new Error('SceneController is not initialized. Call bindSceneController(app) first.');
  }
  return sceneController;
};

export const clearSceneController = (): void => {
  sceneController?.destroy();
  sceneController = null;
};

export * from './controller';
export * from './init';
