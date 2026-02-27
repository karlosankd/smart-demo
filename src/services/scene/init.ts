import { EasyThreeApp, JsonUtil, LoadJsonUtil } from "easy-three";
import type { AppOptions, ITemplateUrl, SceneData } from "easy-three";
import { SRGBColorSpace, NoToneMapping } from "three";
import axios from "axios";
import { bindSceneController } from "./index";

// 请求场景数据时使用的查询结构。
interface SceneQuery {
  id: string;
  version: string;
  type: string;
}

// 对外暴露的场景初始化参数。
// 绝大部分参数都有默认值，调用方只需按需覆盖。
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

// 统一生成 EasyThreeApp 的默认配置，便于后续在一个地方维护渲染参数。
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

// 从后端拉取场景 JSON 并反序列化为 easy-three 可识别的 SceneData。
// 这里额外关闭了地球显示，与当前项目的园区场景一致。
const loadSceneData = async (sceneQuery: SceneQuery): Promise<SceneData> => {
  const response = await axios.get("/eco/eco-resource/editor/sceneDetail", {
    params: sceneQuery,
  });
  const rawSceneJson = response.data.returnObject.sceneJson as string;
  const sceneData = JsonUtil.deserialize<SceneData>(rawSceneJson);
  sceneData.map.isShowEarth = false;
  return sceneData;
};

// 场景初始化总入口：
// 1) 读取模板配置
// 2) 创建 EasyThreeApp
// 3) 绑定 SceneController
// 4) 拉取并加载场景数据
// 5) 在 onLoadComplete 后将 app 返回给调用方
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
