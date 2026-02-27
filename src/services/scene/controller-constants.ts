import {
  BackgroundType,
  LightType,
  type ThemeEnvironmentData,
} from "easy-three";

// 对外暴露的季节/昼夜模式枚举类型。
export type SeasonType = "spring" | "summer" | "autumn" | "winter";
export type DayNightMode = "day" | "night";

type DirectionalLightConfig = NonNullable<
  ThemeEnvironmentData["light"]["mainLight"]
>;

const createDirectionalLightConfig = (
  config: DirectionalLightConfig & { castShadow?: boolean },
): DirectionalLightConfig => config as DirectionalLightConfig;

// 固定季节顺序。用于遍历四季节点时保持逻辑稳定。
export const SEASON_LIST: SeasonType[] = ["spring", "summer", "autumn", "winter"];

// 季节节点别名：用于在 glTF 节点树里识别春夏秋冬对应的子节点。
// 兼容拼音、英文、中文命名。
export const SEASON_NODE_ALIASES: Record<SeasonType, string[]> = {
  spring: ["chun", "spring", "春"],
  summer: ["xia", "summer", "夏"],
  autumn: ["qiu", "autumn", "fall", "秋"],
  winter: ["dong", "winter", "snow", "冬"],
};

// 昼夜环境配置：直接传给 themeManager.setEnvironment。
// 包含背景、HDR、光照和后处理参数。
export const DAY_NIGHT_ENVIRONMENT: Record<DayNightMode, ThemeEnvironmentData> = {
  day: {
    environment: {
      background: {
        backgroundType: BackgroundType.map,
        $map: "/theme/theme_01/1/backgroundTexture/background_2.jpg",
      },
      fog: {
        useFog: false,
        color: "#1a1a1a",
        near: 50,
        far: 100,
      },
      "environment$map": "/theme/theme_01/1/hdr/day.hdr",
    },
    light: {
      ambientLight: {
        lightType: LightType.AmbientLight,
        color: "#ffffff",
        intensity: 0.0,
      },
      hemisphereLight: {
        lightType: LightType.HemisphereLight,
        skyColor: "#ffffff",
        groundColor: "#222222",
        intensity: 0.0,
        position: [0, 1, 0],
      },
      mainLight: createDirectionalLightConfig({
        lightType: LightType.DirectionalLight,
        color: "#ffffff",
        intensity: 3.0,
        position: [48.66, 71.35, 76.91],
        target: [-0.92, 14.11, -8.97],
        castShadow: true,
      }),
      secondaryLight: createDirectionalLightConfig({
        lightType: LightType.DirectionalLight,
        color: "#ffffff",
        intensity: 0,
        visible: false,
        position: [-0.92, 90.72, -94.06],
        target: [-0.91, 14.1, -8.97],
        castShadow: false,
      }),
      tertiaryLight: createDirectionalLightConfig({
        lightType: LightType.DirectionalLight,
        color: "#ffffff",
        intensity: 0,
        visible: false,
        position: [-0.91, 14.1, 105.53],
        target: [-0.92, 14.1, -8.97],
        castShadow: false,
      }),
    },
    postEffect: {
      fxxa: {
        enable: true,
      },
      colorCorrection: {
        enable: true,
        brightness: 0.0,
        contrast: 1.0,
        saturation: 1.1,
        exposure: 0.0,
        gamma: 1.5,
      },
      blur: {
        enable: true,
        blurRange: 0.15,
        blurRadius: 6,
      },
    },
  },
  night: {
    environment: {
      background: {
        backgroundType: BackgroundType.map,
        $map: "/theme/theme_01/1/backgroundTexture/background_2.jpg",
      },
      fog: {
        useFog: false,
        color: "#1a1a1a",
        near: 50,
        far: 100,
      },
      "environment$map": "/theme/theme_01/1/hdr/night.hdr",
    },
    light: {
      ambientLight: {
        lightType: LightType.AmbientLight,
        color: "#ffffff",
        intensity: 0.2,
      },
      hemisphereLight: {
        lightType: LightType.HemisphereLight,
        skyColor: "#ffffff",
        groundColor: "#222222",
        intensity: 0.1,
        position: [0, 1, 0],
      },
      mainLight: createDirectionalLightConfig({
        lightType: LightType.DirectionalLight,
        color: "#ffffff",
        intensity: 0.5,
        position: [-48.66, 71.35, -76.91],
        target: [-0.92, 14.11, -8.97],
        castShadow: true,
      }),
      secondaryLight: createDirectionalLightConfig({
        lightType: LightType.DirectionalLight,
        color: "#ffffff",
        intensity: 0,
        visible: false,
        position: [-0.92, 90.72, -94.06],
        target: [-0.91, 14.1, -8.97],
        castShadow: false,
      }),
      tertiaryLight: createDirectionalLightConfig({
        lightType: LightType.DirectionalLight,
        color: "#ffffff",
        intensity: 0,
        visible: false,
        position: [-0.91, 14.1, 105.53],
        target: [-0.92, 14.1, -8.97],
        castShadow: false,
      }),
    },
    postEffect: {
      fxxa: {
        enable: true,
      },
      colorCorrection: {
        enable: true,
        brightness: 0.0,
        contrast: 1.0,
        saturation: 1.1,
        exposure: 0.0,
        gamma: 1.5,
      },
      blur: {
        enable: true,
        blurRange: 0.15,
        blurRadius: 6,
      },
    },
  },
};

// 主题粒子索引到季节效果的映射。
// 注意：夏季主要效果由 RainCombine 实现，这里默认留空。
export const SEASON_PARTICLE_INDEXES: Record<SeasonType, number[]> = {
  // 文档示例：飘花
  spring: [0, 4, 5],
  // 夏季主效果改为 RainCombine（对齐 eco-easyThreeDemo），主题粒子雨仅作兜底
  summer: [],
  // 尝试使用索引2作为落叶；若主题未配置落叶可改为 []
  autumn: [2],
  // 文档示例：下雪
  winter: [3, 6],
};

// 当 RainCombine 不可用时，夏季回退显示的主题粒子索引。
export const SUMMER_FALLBACK_PARTICLE_INDEXES = [1];

// 以下 ID 集合用于“语义识别模型角色”：
// 主建筑 / 外围建筑 / 园区地面 / 路灯 / 树 / 电梯。
// 识别结果会影响交互开关、材质调优、夜景灯光等行为。
export const MAIN_BUILDING_MODEL_IDS = new Set([
  "1826875940533006336",
  "1826887353586511872",
  "1826877756385619968",
]);

export const OUTER_BUILDING_MODEL_IDS = new Set(["1827984588025982976"]);
export const CAMPUS_GROUND_MODEL_IDS = new Set(["1826872429514682368"]);
export const LAMP_MODEL_IDS = new Set([
  "1827903515573186560",
  "1830844663748980736",
  "d1b9f2d091244c6abae8c4644d612aa9",
]);
export const TREE_MODEL_IDS = new Set(["1827916504879689728"]);
export const ELEVATOR_MODEL_IDS = new Set(["1829331250745012224"]);
