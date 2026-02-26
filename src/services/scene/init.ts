import { EasyThreeApp, JsonUtil, LoadJsonUtil } from "easy-three";
import type { AppOptions, ITemplateUrl, SceneData } from "easy-three";
import { SRGBColorSpace, NoToneMapping } from "three";
import axios from "axios";
import { bindSceneController } from "./index";

interface SceneQuery {
  id: string;
  version: string;
  type: string;
}

export interface InitSceneOptions {
  appId?: string;
  configUrl?: string;
  threeElementId?: string;
  cesiumElementId?: string;
  themeId?: string;
  sceneQuery?: SceneQuery;
  onLoadComplete?: (app: EasyThreeApp) => void;
}

const DEFAULT_SCENE_QUERY: SceneQuery = {
  id: "2026197334138658817-sceneBuild-100",
  version: "100",
  type: "scene",
};

const createDefaultAppOptions = (
  templateUrl: ITemplateUrl,
  options: InitSceneOptions,
): AppOptions => {
  return {
    appId: options.appId ?? "app1",
    autoUpdateScene: true,
    threeElementId: options.threeElementId ?? "div3d",
    cesiumElementId: options.cesiumElementId ?? "earth3d",
    templateUrl,
    themeId: options.themeId,
    useCSS2DRenderer: true,
    pureColor: false,
    webGLRendererParam: {
      logarithmicDepthBuffer: true,
      outputColorSpace: SRGBColorSpace,
      toneMapping: NoToneMapping,
      toneMappingExposure: 1,
      shadow: true,
      shadowQuality: 2,
      antialias: false,
      checkShaderErrors: true,
    },
  };
};

const loadSceneData = async (sceneQuery: SceneQuery): Promise<SceneData> => {
  const response = await axios.get("/eco/eco-resource/editor/sceneDetail", {
    params: sceneQuery,
  });
  const rawSceneJson = response.data.returnObject.sceneJson as string;
  const sceneData = JsonUtil.deserialize<SceneData>(rawSceneJson);
  sceneData.map.isShowEarth = false;
  return sceneData;
};

export const initEasyThreeScene = (
  options: InitSceneOptions = {},
): Promise<EasyThreeApp> => {
  const configUrl = options.configUrl ?? "./config/config.json";
  const sceneQuery = options.sceneQuery ?? DEFAULT_SCENE_QUERY;

  return new Promise((resolve, reject) => {
    LoadJsonUtil.loadJson(configUrl, async (templateUrlJson): Promise<void> => {
      try {
        const templateUrl = JsonUtil.deserialize<ITemplateUrl>(templateUrlJson);
        const appOptions = createDefaultAppOptions(templateUrl, options);
        const app = new EasyThreeApp(appOptions);

        bindSceneController(app);
        app.onLoadCompleteSignal.addOnce(() => {
          options.onLoadComplete?.(app);
          resolve(app);
        });

        const sceneData = await loadSceneData(sceneQuery);
        app.loadScene({ sceneData });
      } catch (error) {
        reject(error);
      }
    });
  });
};
