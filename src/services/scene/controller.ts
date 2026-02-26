import {
  BackgroundType,
  LightType,
  ModelObject,
  RainCombine,
  type ThemeEnvironmentData,
  type EasyThreeApp,
  type Entity3D,
  type Mouse3DEvent,
} from "easy-three";
import {
  AmbientLight,
  AdditiveBlending,
  Box3,
  BufferGeometry,
  Color,
  Group,
  GridHelper,
  LineBasicMaterial,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PointLight,
  Points,
  PointsMaterial,
  Texture,
  TextureLoader,
  Vector3,
  Float32BufferAttribute,
  type Material,
  type Object3D,
} from "three";

export type SeasonType = "spring" | "summer" | "autumn" | "winter";
export type DayNightMode = "day" | "night";
type DirectionalLightConfig = NonNullable<
  ThemeEnvironmentData["light"]["mainLight"]
>;
const createDirectionalLightConfig = (
  config: DirectionalLightConfig & { castShadow?: boolean },
): DirectionalLightConfig => config as DirectionalLightConfig;
const SEASON_LIST: SeasonType[] = ["spring", "summer", "autumn", "winter"];
const SEASON_NODE_ALIASES: Record<SeasonType, string[]> = {
  spring: ["chun", "spring", "春"],
  summer: ["xia", "summer", "夏"],
  autumn: ["qiu", "autumn", "fall", "秋"],
  winter: ["dong", "winter", "snow", "冬"],
};
const DAY_NIGHT_ENVIRONMENT: Record<DayNightMode, ThemeEnvironmentData> = {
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
const SEASON_PARTICLE_INDEXES: Record<SeasonType, number[]> = {
  // 文档示例：飘花
  spring: [0, 4, 5],
  // 夏季主效果改为 RainCombine（对齐 eco-easyThreeDemo），主题粒子雨仅作兜底
  summer: [],
  // 尝试使用索引2作为落叶；若主题未配置落叶可改为 []
  autumn: [2],
  // 文档示例：下雪
  winter: [3, 6],
};
const SUMMER_FALLBACK_PARTICLE_INDEXES = [1];

type ColorMaterial = Material & { color?: Color };
type SeasonNodeMap = Partial<Record<SeasonType, Object3D>>;
type SeasonVisibleMap = Partial<Record<SeasonType, boolean>>;

interface SeasonPreset {
  tint: string;
  intensity: number;
  background: string;
  fog?: string;
}

interface SeasonModelGroup {
  model: ModelObject;
  nodes: SeasonNodeMap;
  originalVisible: SeasonVisibleMap;
  springTintFallback: boolean;
}

interface TreeSwayMaterialState {
  material: MeshStandardMaterial;
  originalOnBeforeCompile:
    | ((shader: unknown, renderer: unknown) => void)
    | undefined;
}

interface SummerRippleMaterialState {
  material: Material;
  originalOnBeforeCompile:
    | ((shader: unknown, renderer: unknown) => void)
    | undefined;
}

interface NightLightState {
  mesh: Mesh;
  modelId: string | null;
  originalMaterial: Material | Material[];
  nightMaterial: MeshBasicMaterial;
  isHalo: boolean;
  useGlow: boolean;
  pointLight: PointLight | null;
  hideOnDay: boolean;
}

const MAIN_BUILDING_MODEL_IDS = new Set([
  "1826875940533006336",
  "1826887353586511872",
  "1826877756385619968",
]);
const OUTER_BUILDING_MODEL_IDS = new Set(["1827984588025982976"]);
const CAMPUS_GROUND_MODEL_IDS = new Set(["1826872429514682368"]);
const LAMP_MODEL_IDS = new Set([
  "1827903515573186560",
  "1830844663748980736",
  "d1b9f2d091244c6abae8c4644d612aa9",
]);
const TREE_MODEL_IDS = new Set(["1827916504879689728"]);

const SEASON_PRESETS: Record<SeasonType, SeasonPreset> = {
  spring: {
    tint: "#7fbf62",
    intensity: 0.2,
    background: "#d7f0d1",
    fog: "#d3eec9",
  },
  summer: {
    tint: "#6fb24f",
    intensity: 0.1,
    background: "#b9e5ff",
    fog: "#b7dcf0",
  },
  autumn: {
    tint: "#c07a2a",
    intensity: 0.3,
    background: "#f2d3a1",
    fog: "#e8c792",
  },
  winter: {
    tint: "#b7c5d8",
    intensity: 0.22,
    background: "#e8f1fb",
    fog: "#dbe6f2",
  },
};

export class SceneController {
  private readonly app: EasyThreeApp;
  private readonly originalMaterialColors = new WeakMap<ColorMaterial, Color>();
  private originalBackground: Color | null | undefined = undefined;
  private originalFogColor: Color | null | undefined = undefined;
  private styleRoot: Object3D | null = null;
  private readonly seasonModelGroups: SeasonModelGroup[] = [];
  private seasonModelGroupsReady = false;
  private hasWarnedThemeParticles = false;
  private clickLogger:
    | ((entity: Entity3D, event: Mouse3DEvent) => void)
    | null = null;
  private readonly springTintOriginalColors = new WeakMap<ColorMaterial, Color>();
  private springTintedMaterials: ColorMaterial[] = [];
  private readonly treeSwayMaterials: TreeSwayMaterialState[] = [];
  private treeSwayUpdate: ((deltaTime: number) => void) | null = null;
  private readonly treeSwayTimeUniform: { value: number } = { value: 0 };
  private ecoReplicaPrepared = false;
  private facilityLightsNightEnabled: boolean | null = null;
  private readonly nightLightStates: NightLightState[] = [];
  private haloGradientTexture: Texture | null = null;
  private summerRain: RainCombine | null = null;
  private summerRainUpdate: ((deltaTime: number) => void) | null = null;
  private summerLightning: AmbientLight | null = null;
  private summerLightningUpdateAdded = false;
  private summerLightningTimer = 0;
  private summerLightningIndex = 0;
  private readonly summerLightningTime = [0.5, 0.15, 2, 0.13, 2.5, 0.2];
  private readonly summerRippleEnableUniform: { value: number } = { value: 0 };
  private readonly summerRippleTimeUniform: { value: number } = { value: 0 };
  private readonly summerRippleDropPositionUniform: { value: [number, number] } =
    { value: [0.5, 0.5] };
  private readonly summerRippleDropRadiusUniform: { value: number } = {
    value: 0.05,
  };
  private readonly summerRippleMaterialStates: SummerRippleMaterialState[] = [];
  private summerRippleUpdate: ((deltaTime: number) => void) | null = null;

  constructor(app: EasyThreeApp) {
    this.app = app;
  }

  switchSeason(season: SeasonType): void {
    this.ensureSeasonModelGroups();
    if (this.seasonModelGroups.length > 0) {
      this.applySeasonModelVisibility(season);
    }
    this.applySeasonParticles(season);
    this.applySummerRainState(season);
    this.applySpringTreeBlossomFallback(season);
  }

  refreshSeasonModelGroups(): number {
    this.restoreSpringTreeBlossomFallback();
    this.ensureEcoSceneTags();
    this.applyMainBuildingInteractionWhitelist();
    this.seasonModelGroupsReady = false;
    this.seasonModelGroups.length = 0;
    this.ensureSeasonModelGroups();
    return this.seasonModelGroups.length;
  }

  resetSeason(): void {
    if (this.seasonModelGroupsReady && this.seasonModelGroups.length > 0) {
      this.restoreSeasonModelVisibility();
    }
    this.hideAllThemeParticles();
    this.applySummerRainState(null);
    this.restoreSpringTreeBlossomFallback();
  }

  switchDayNight(mode: DayNightMode): void {
    this.ensureEcoReplicaVisuals();
    this.app.themeManager.setEnvironment(DAY_NIGHT_ENVIRONMENT[mode]);
    this.setFacilityLights(mode === "night");
  }

  applyReferenceStyle(): void {
    this.clearReferenceStyle();

    const styleScope = this.getStyleBounds();
    const fixedCenter = new Vector3(0, 0, 0);
    const focusMaxSide = Math.max(Math.min(styleScope.maxSide, 220), 120);
    const baseY = styleScope.bounds.min.y - 0.05;

    this.applyNightEnvironment(styleScope.maxSide);
    this.applyNightLight(fixedCenter, styleScope.size, focusMaxSide);
    this.applyShowcaseCamera(fixedCenter, styleScope.size, focusMaxSide);
    this.applyGlowStyle();

    const styleRoot = new Group();
    styleRoot.name = "__styleRoot__";

    const coarseGrid = this.createGrid(
      styleScope.maxSide * 3,
      120,
      "#1b4f95",
      "#0f2f5f",
      0.32,
    );
    coarseGrid.position.set(styleScope.center.x, baseY, styleScope.center.z);

    const fineGrid = this.createGrid(
      styleScope.maxSide * 3,
      300,
      "#2d82d8",
      "#174171",
      0.12,
    );
    fineGrid.position.set(
      styleScope.center.x,
      baseY + 0.02,
      styleScope.center.z,
    );

    const sparkPoints = this.createSparkPoints(
      styleScope.center,
      styleScope.maxSide * 1.7,
      baseY + 4,
    );

    styleRoot.add(coarseGrid);
    styleRoot.add(fineGrid);
    styleRoot.add(sparkPoints);
    this.app.mainScene.add(styleRoot);
    this.styleRoot = styleRoot;
  }

  enableModelClickDebugLog(): void {
    if (this.clickLogger) {
      return;
    }

    this.clickLogger = (entity, event) => {
      const entityJson = entity.toJson() as unknown as Record<string, unknown>;
      const param =
        entityJson.param && typeof entityJson.param === "object"
          ? (entityJson.param as Record<string, unknown>)
          : undefined;
      const modelId = param?.$model;
      const modelType = param?.type;
      const className =
        entity.instanceClass?.className ??
        entity.instanceClass?.name ??
        "UnknownClass";

      console.log(
        "[3D Click]",
        {
          id: entity.id,
          uuid: entity.uuid,
          name: entity.name,
          entityType: entity.entityType,
          className,
          modelType,
          modelId,
          position: entityJson.position,
          pickedPosition: event.pickedPosition,
          mouse: event.coordinates,
          raw: entityJson,
        },
        entity,
      );
    };

    this.app.unifyInterface.onEntity3DClickSignal.addListener(this.clickLogger);
  }

  disableModelClickDebugLog(): void {
    if (!this.clickLogger) {
      return;
    }
    this.app.unifyInterface.onEntity3DClickSignal.removeListener(
      this.clickLogger,
    );
    this.clickLogger = null;
  }

  enableTreeSway(): number {
    if (this.treeSwayUpdate) {
      return this.treeSwayMaterials.length;
    }

    this.collectTreeSwayMaterials();
    if (this.treeSwayMaterials.length === 0) {
      return 0;
    }

    this.treeSwayTimeUniform.value = 0;
    this.treeSwayUpdate = (deltaTime) => {
      this.treeSwayTimeUniform.value += deltaTime;
    };
    this.app.updateManager.addUpdate(this.treeSwayUpdate);
    return this.treeSwayMaterials.length;
  }

  disableTreeSway(): void {
    if (this.treeSwayUpdate) {
      this.app.updateManager.removeUpdate(this.treeSwayUpdate);
      this.treeSwayUpdate = null;
    }
    for (const state of this.treeSwayMaterials) {
      state.material.onBeforeCompile =
        state.originalOnBeforeCompile ??
        (() => {
          /* empty */
        });
      state.material.needsUpdate = true;
    }
    this.treeSwayMaterials.length = 0;
  }

  destroy(): void {
    this.disableModelClickDebugLog();
    this.disableTreeSway();
    this.disposeSummerRainEffect();
    this.clearReferenceStyle();
    this.restoreSpringTreeBlossomFallback();
  }

  private clearReferenceStyle(): void {
    if (this.styleRoot) {
      this.styleRoot.traverse((obj) => {
        const disposable = obj as {
          geometry?: { dispose?: () => void };
          material?: { dispose?: () => void } | Array<{ dispose?: () => void }>;
        };
        disposable.geometry?.dispose?.();
        if (Array.isArray(disposable.material)) {
          disposable.material.forEach((item) => item.dispose?.());
        } else {
          disposable.material?.dispose?.();
        }
      });
      this.styleRoot.removeFromParent();
      this.styleRoot = null;
    }
    this.app.glowManager.clear();
  }

  private getStyleBounds(): {
    bounds: Box3;
    center: Vector3;
    size: Vector3;
    maxSide: number;
  } {
    const bounds = new Box3();
    const campusRoot = this.app.levelManager.campus?.root;
    if (campusRoot) {
      bounds.setFromObject(campusRoot);
    } else {
      bounds.setFromObject(this.app.mainScene);
    }
    if (bounds.isEmpty()) {
      bounds.setFromCenterAndSize(
        new Vector3(0, 0, 0),
        new Vector3(360, 120, 360),
      );
    }
    const center = bounds.getCenter(new Vector3());
    const size = bounds.getSize(new Vector3());
    const maxSide = Math.max(size.x, size.z, 220);
    return { bounds, center, size, maxSide };
  }

  private getFocusBounds(fallback: {
    bounds: Box3;
    center: Vector3;
    size: Vector3;
    maxSide: number;
  }): {
    bounds: Box3;
    center: Vector3;
    size: Vector3;
    maxSide: number;
  } {
    if (!this.seasonModelGroupsReady || this.seasonModelGroups.length === 0) {
      return fallback;
    }

    const bounds = new Box3();
    for (const group of this.seasonModelGroups) {
      bounds.expandByObject(group.model.root);
    }
    if (bounds.isEmpty()) {
      return fallback;
    }

    const center = bounds.getCenter(new Vector3());
    const size = bounds.getSize(new Vector3());
    const maxSide = Math.max(size.x, size.z, 60);
    return { bounds, center, size, maxSide };
  }

  private applyNightEnvironment(maxSide: number): void {
    this.app.environmentManager.setBackgroundColor("#060b16");
    this.app.environmentManager.setFog({
      useFog: true,
      color: "#0f1c35",
      near: Math.max(120, maxSide * 0.22),
      far: Math.max(1200, maxSide * 2.4),
    });
  }

  private applyNightLight(
    center: Vector3,
    size: Vector3,
    maxSide: number,
  ): void {
    const lightManager = this.app.lightManager;

    lightManager.ambientLight.color.set("#a8bdf4");
    lightManager.ambientLight.intensity = 0.46;

    lightManager.hemisphereLight.color.set("#9ab4ff");
    lightManager.hemisphereLight.groundColor.set("#101827");
    lightManager.hemisphereLight.intensity = 0.42;

    lightManager.mainLight.color.set("#dce7ff");
    lightManager.mainLight.intensity = 0.92;
    lightManager.mainLight.position.set(
      center.x + maxSide * 0.6,
      center.y + Math.max(size.y, 80) * 1.8,
      center.z + maxSide * 0.45,
    );
    lightManager.mainLight.target.position.set(center.x, center.y, center.z);
    lightManager.mainLight.target.updateMatrixWorld();

    lightManager.secondaryLight.intensity = 0.18;
    lightManager.secondaryLight.position.set(
      center.x - maxSide * 0.8,
      center.y + Math.max(size.y, 80) * 1.2,
      center.z - maxSide * 0.6,
    );

    lightManager.tertiaryLight.intensity = 0.08;
  }

  private applyShowcaseCamera(
    center: Vector3,
    size: Vector3,
    maxSide: number,
  ): void {
    const cameraManager = this.app.cameraManager;
    const focusY = 0;
    const distance = Math.min(Math.max(maxSide * 1.35, 230), 320);

    cameraManager.setCameraPosition(
      [0, distance * 0.56, distance * 1.12],
      [0, focusY, 0],
    );
    cameraManager.orbitCtr.setDamping(true, 0.08);
    cameraManager.orbitCtr.setTargetArray([0, focusY, 0]);
    cameraManager.orbitCtr.setMinDistance(Math.max(90, distance * 0.55));
    cameraManager.orbitCtr.setMaxDistance(
      Math.min(420, Math.max(260, distance * 1.45)),
    );

    if (this.app.mainCamera.isPerspectiveCamera) {
      this.app.mainCamera.fov = 36;
      this.app.mainCamera.updateProjectionMatrix();
    }
  }

  private applyGlowStyle(): void {
    this.app.glowManager.enabled = true;
    this.app.glowManager.radius = 0.28;
    this.app.glowManager.intensity = 0.5;
    this.app.glowManager.clear();

    if (this.seasonModelGroupsReady && this.seasonModelGroups.length > 0) {
      for (const group of this.seasonModelGroups) {
        this.app.glowManager.add(group.model.root);
      }
      return;
    }

    const campusRoot = this.app.levelManager.campus?.root;
    if (campusRoot) {
      this.app.glowManager.add(campusRoot);
    }
  }

  private createGrid(
    size: number,
    divisions: number,
    centerColor: string,
    gridColor: string,
    opacity: number,
  ): GridHelper {
    const grid = new GridHelper(size, divisions, centerColor, gridColor);
    const materials = Array.isArray(grid.material)
      ? grid.material
      : [grid.material];
    for (const mat of materials) {
      const lineMaterial = mat as LineBasicMaterial;
      lineMaterial.transparent = true;
      lineMaterial.opacity = opacity;
      lineMaterial.depthWrite = false;
      lineMaterial.blending = AdditiveBlending;
      lineMaterial.toneMapped = false;
    }
    grid.renderOrder = 1;
    return grid;
  }

  private createSparkPoints(
    center: Vector3,
    span: number,
    minHeight: number,
  ): Points {
    const count = 1400;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const c1 = new Color("#78a9ff");
    const c2 = new Color("#f2b4d2");

    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      positions[i3] = center.x + (Math.random() - 0.5) * span * 2;
      positions[i3 + 1] = minHeight + Math.random() * span * 0.22;
      positions[i3 + 2] = center.z + (Math.random() - 0.5) * span * 2;

      const mix = Math.random();
      colors[i3] = c1.r * (1 - mix) + c2.r * mix;
      colors[i3 + 1] = c1.g * (1 - mix) + c2.g * mix;
      colors[i3 + 2] = c1.b * (1 - mix) + c2.b * mix;
    }

    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
    geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));

    const material = new PointsMaterial({
      size: 1.7,
      sizeAttenuation: true,
      vertexColors: true,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
      blending: AdditiveBlending,
      toneMapped: false,
    });

    const points = new Points(geometry, material);
    points.renderOrder = 2;
    return points;
  }

  private applySeasonParticles(season: SeasonType): void {
    if (season === "summer") {
      this.ensureSummerRainEffect();
      // eco 中夏季雨由 RainCombine 驱动，主题粒子雨只作兜底
      this.setThemeParticlesVisible(
        this.summerRain ? [] : SUMMER_FALLBACK_PARTICLE_INDEXES,
      );
      return;
    }
    this.setThemeParticlesVisible(SEASON_PARTICLE_INDEXES[season]);
  }

  private hideAllThemeParticles(): void {
    this.setThemeParticlesVisible([]);
  }

  private ensureSummerRainEffect(): void {
    if (!this.summerRain) {
      const rain = new RainCombine(this.app);
      rain.fromData({
        // 对齐 eco-easyThreeDemo 的雨纹理与参数
        map: "/assets/dynamicTexture/rain.png",
        count: 5000,
        areaRadius: 250,
        flow: [0, -4],
        tiling: [1, 200],
        alpha: 0.5,
        height: 40,
        width: 0.01,
      });
      rain._mat.hlfWidth = 0.03;
      rain._mat.tiling = [1, 8];
      rain._mat.flow = [0, -2];
      rain._mat.height = 200;
      rain._mat.depthTest = true;
      rain._mat.slantOffset = [50, 50];
      rain.visible = false;
      this.app.mainScene.add(rain);

      this.summerRain = rain;
      this.summerRainUpdate = rain.update;
      this.app.updateManager.addUpdate(this.summerRainUpdate);
    }

    if (!this.summerLightning) {
      const lightning = new AmbientLight("#ffffff", 20);
      lightning.visible = false;
      this.app.mainScene.add(lightning);
      this.summerLightning = lightning;
    }

    if (!this.summerLightningUpdateAdded) {
      this.app.updateManager.addUpdate(this.updateSummerLightning);
      this.summerLightningUpdateAdded = true;
    }

    this.ensureSummerRippleEffect();
  }

  private applySummerRainState(season: SeasonType | null): void {
    const isSummer = season === "summer";
    if (isSummer) {
      this.ensureSummerRainEffect();
    }

    if (this.summerRain) {
      this.summerRain.visible = isSummer;
      this.summerRain._mat.slantOffset = [50, 50];
    }
    if (this.summerLightning) {
      this.summerLightning.visible = isSummer;
      if (!isSummer) {
        this.summerLightning.intensity = 0;
      }
    }
    if (!isSummer) {
      this.summerLightningTimer = 0;
      this.summerLightningIndex = 0;
    }
    this.summerRippleEnableUniform.value = isSummer ? 1 : 0;
  }

  private readonly updateSummerLightning = (deltaTime: number): void => {
    if (!this.summerLightning || !this.summerLightning.visible) {
      if (this.summerLightning) {
        this.summerLightning.intensity = 0;
      }
      return;
    }

    this.summerLightningTimer += deltaTime;
    const nextTime =
      this.summerLightningTime[this.summerLightningIndex] ??
      this.summerLightningTime[0];
    if (this.summerLightningTimer > nextTime) {
      this.summerLightningIndex += 1;
      if (this.summerLightningIndex > this.summerLightningTime.length - 1) {
        this.summerLightningIndex = 0;
      }
      this.summerLightningTimer = 0;
      this.summerLightning.intensity = 5 * Math.random() + 2;
    }

    this.summerLightning.intensity -= 0.7;
    if (this.summerLightning.intensity < 0) {
      this.summerLightning.intensity = 0;
    }
  };

  private disposeSummerRainEffect(): void {
    if (this.summerRainUpdate) {
      this.app.updateManager.removeUpdate(this.summerRainUpdate);
      this.summerRainUpdate = null;
    }
    if (this.summerLightningUpdateAdded) {
      this.app.updateManager.removeUpdate(this.updateSummerLightning);
      this.summerLightningUpdateAdded = false;
    }
    if (this.summerRain) {
      this.summerRain.removeFromParent();
      this.summerRain = null;
    }
    if (this.summerLightning) {
      this.summerLightning.removeFromParent();
      this.summerLightning = null;
    }

    if (this.summerRippleUpdate) {
      this.app.updateManager.removeUpdate(this.summerRippleUpdate);
      this.summerRippleUpdate = null;
    }
    for (const state of this.summerRippleMaterialStates) {
      state.material.onBeforeCompile =
        state.originalOnBeforeCompile ??
        (() => {
          /* empty */
        });
      state.material.needsUpdate = true;
    }
    this.summerRippleMaterialStates.length = 0;
  }

  private ensureSummerRippleEffect(): void {
    if (this.summerRippleMaterialStates.length > 0) {
      return;
    }

    const targetMaterials = new Set<Material>();

    // 按 eco-easyThreeDemo 同源逻辑：
    // 1) queryById("园区地面")
    // 2) queryByTag("主建筑")
    const queryManager = this.app.queryManager as unknown as {
      queryById?: (id: string) => unknown;
      queryByTag?: (tag: string) => unknown[];
    };
    const campusGround = queryManager.queryById?.("园区地面");
    this.collectSummerRippleMaterialsFromTarget(campusGround, targetMaterials);

    const mainBuildings = queryManager.queryByTag?.("主建筑") ?? [];
    for (const target of mainBuildings) {
      this.collectSummerRippleMaterialsFromTarget(target, targetMaterials);
    }

    // 兜底：如果场景里尚未挂好“园区地面/主建筑”标签，回退到当前规则筛选
    if (targetMaterials.size === 0) {
      const allModels = this.getAllModelObjects();
      for (const model of allModels) {
        const modelId = this.getModelResourceId(model);
        if (
          !modelId ||
          (!this.isCampusGroundModelId(modelId) &&
            !this.isMainBuildingModelId(modelId))
        ) {
          continue;
        }
        this.collectSummerRippleMaterialsFromTarget(model, targetMaterials);
      }
    }

    for (const material of targetMaterials) {
      const originalOnBeforeCompile = material.onBeforeCompile as
        | ((shader: unknown, renderer: unknown) => void)
        | undefined;
      const enableUniform = this.summerRippleEnableUniform;
      const timeUniform = this.summerRippleTimeUniform;
      const dropPositionUniform = this.summerRippleDropPositionUniform;
      const dropRadiusUniform = this.summerRippleDropRadiusUniform;

      material.onBeforeCompile = (shader, renderer) => {
        originalOnBeforeCompile?.(shader, renderer);
        const mutableShader = shader as {
          uniforms: Record<string, unknown>;
          fragmentShader: string;
        };
        mutableShader.uniforms.enable = enableUniform;
        mutableShader.uniforms.time = timeUniform;
        mutableShader.uniforms.uTime = timeUniform;
        mutableShader.uniforms.dropPosition = dropPositionUniform;
        mutableShader.uniforms.dropRadius = dropRadiusUniform;

        if (!mutableShader.fragmentShader.includes("uniform float enable;")) {
          mutableShader.fragmentShader = mutableShader.fragmentShader.replace(
            "void main() {",
            `
        #define MAX_RADIUS 1
        #define HASHSCALE3 vec3(0.0, 0.0, 0.0)
        uniform float enable;
        uniform float time;
        uniform float uTime;
        uniform vec2 dropPosition;
        uniform float dropRadius;

        vec2 hash22(vec2 p) {
            vec3 p3 = vec3(p.xyx);
            p3 += dot(p3, p3.yzx+0.19);
            return fract((p3.xx+p3.yz)*p3.zy);
        }

        float hash12(vec2 p) {
            vec3 p3  = fract(vec3(p.xyy) * 0.564133546);
            p3 += dot(p3, p3.yzx + 0.19);
            return fract((p3.x + p3.y) * p3.z);
        }

        vec2 getRipples(vec2 uv) {
            vec2 p0 = floor(uv);
            float localTime = uTime * 10.0;
            vec2 circles = vec2(0.0);
            for (int j = -2; j <= 2; ++j) {
                for (int i = -2; i <= 2; ++i) {
                    vec2 pi = p0 + vec2(i, j);
                    vec2 hsh = pi;
                    vec2 p = pi + hash22(hsh);
                    float t = fract(0.3 * localTime + hash12(hsh));
                    vec2 v = p - uv;
                    float d = length(v) - (float(MAX_RADIUS) + 1.0) * t;
                    float h = 1e-3;
                    float d1 = d - h;
                    float d2 = d + h;
                    float p1 = sin(31.0 * d1) * smoothstep(-0.6, -0.3, d1) * smoothstep(0.0, -0.3, d1);
                    float p2 = sin(31.0 * d2) * smoothstep(-0.6, -0.3, d2) * smoothstep(0.0, -0.3, d2);
                    circles += 0.5 * normalize(v) * ((p2 - p1) / (2.0 * h) * (1.0 - t) * (1.0 - t));
                }
            }
            circles /= 2000.0;
            return circles;
        }

        void main() {
            `,
          );
        }

        mutableShader.fragmentShader = mutableShader.fragmentShader.replace(
          "#include <map_fragment>",
          `
#ifdef USE_MAP
vec4 sampledDiffuseColor;
if(enable > 0.5) {
    sampledDiffuseColor = texture2D(map, getRipples(vMapUv * 50.0)) * 0.6 + texture2D(map, vMapUv) * 0.4;
} else {
    sampledDiffuseColor = texture2D(map, vMapUv);
}

  #ifdef DECODE_VIDEO_TEXTURE
    sampledDiffuseColor = vec4(
      mix(
        pow(sampledDiffuseColor.rgb * 0.9478672986 + vec3(0.0521327014), vec3(2.4)),
        sampledDiffuseColor.rgb * 0.0773993808,
        vec3(lessThanEqual(sampledDiffuseColor.rgb, vec3(0.04045)))
      ),
      sampledDiffuseColor.w
    );
  #endif

  diffuseColor *= sampledDiffuseColor;
#endif
          `,
        );
      };
      material.needsUpdate = true;
      this.summerRippleMaterialStates.push({
        material,
        originalOnBeforeCompile,
      });
    }

    if (!this.summerRippleUpdate) {
      this.summerRippleUpdate = (deltaTime: number) => {
        this.summerRippleTimeUniform.value += deltaTime;
      };
      this.app.updateManager.addUpdate(this.summerRippleUpdate);
    }
  }

  private collectSummerRippleMaterialsFromTarget(
    target: unknown,
    materialSet: Set<Material>,
  ): void {
    if (!target) {
      return;
    }

    const item = target as {
      materials?: Material[];
      root?: Object3D;
    };

    if (Array.isArray(item.materials)) {
      for (const material of item.materials) {
        if (!material || typeof material.onBeforeCompile !== "function") {
          continue;
        }
        materialSet.add(material);
      }
    }

    if (item.root) {
      item.root.traverse((obj) => {
        if (!(obj instanceof Mesh)) {
          return;
        }
        const materials = this.getObjectMaterials(obj);
        for (const material of materials) {
          if (!material || typeof material.onBeforeCompile !== "function") {
            continue;
          }
          materialSet.add(material);
        }
      });
    }
  }

  private setThemeParticlesVisible(visibleIndexes: number[]): void {
    const particles = this.app.themeManager?.particleCtrl?.particles as
      | Array<{ root?: Object3D }>
      | undefined;
    if (!particles || particles.length === 0) {
      if (!this.hasWarnedThemeParticles) {
        console.warn(
          "[Season] 未检测到主题粒子。请确认 appOptions.themeId 已正确配置。",
        );
        this.hasWarnedThemeParticles = true;
      }
      return;
    }

    const visibleSet = new Set(visibleIndexes);
    particles.forEach((item, index) => {
      if (!item?.root) {
        return;
      }
      item.root.visible = visibleSet.has(index);
    });
  }

  private ensureSeasonModelGroups(): void {
    if (this.seasonModelGroupsReady) {
      return;
    }
    const allEntity = this.app.queryManager.getAllEntity();
    for (const item of allEntity) {
      if (!(item instanceof ModelObject)) {
        continue;
      }
      const seasonNodes = this.pickSeasonNodes(item);
      if (!seasonNodes) {
        continue;
      }
      const originalVisible: SeasonVisibleMap = {};
      for (const seasonType of SEASON_LIST) {
        const node = seasonNodes[seasonType];
        if (node) {
          originalVisible[seasonType] = node.visible;
        }
      }
      this.seasonModelGroups.push({
        model: item,
        nodes: seasonNodes,
        originalVisible,
        springTintFallback: this.shouldApplySpringTintFallback(item, seasonNodes),
      });
    }
    this.seasonModelGroupsReady = true;
  }

  private collectTreeSwayMaterials(): void {
    this.treeSwayMaterials.length = 0;
    const treeModels = this.getTreeModelsForSway();
    const visitedMaterials = new Set<MeshStandardMaterial>();

    for (const treeModel of treeModels) {
      const scene = treeModel.gltfModel?.scene;
      if (!scene) {
        continue;
      }
      scene.traverse((obj) => {
        if (!(obj instanceof Mesh)) {
          return;
        }
        const materials = this.getObjectMaterials(obj);
        for (const item of materials) {
          if (!(item instanceof MeshStandardMaterial)) {
            continue;
          }
          if (visitedMaterials.has(item)) {
            continue;
          }
          visitedMaterials.add(item);

          const originalOnBeforeCompile = item.onBeforeCompile as
            | ((shader: unknown, renderer: unknown) => void)
            | undefined;
          const swayUniform = this.treeSwayTimeUniform;

          item.onBeforeCompile = (shader, renderer) => {
            originalOnBeforeCompile?.(shader, renderer);

            const mutableShader = shader as {
              uniforms: Record<string, unknown>;
              vertexShader: string;
            };
            mutableShader.uniforms.time = swayUniform;
            mutableShader.vertexShader = mutableShader.vertexShader.replace(
              "void main() {",
              `
              uniform float time;
              void main() {
              `,
            );

            mutableShader.vertexShader = mutableShader.vertexShader.replace(
              "#include <project_vertex>",
              `
              vec4 mvPosition = vec4( transformed, 1.0 );
              mvPosition.x += sin( time * 2.0 ) * cos( time * 1.0 ) * mvPosition.y * 0.02;
              mvPosition.z -= sin( time * 1.0 ) * cos( time * 2.0 ) * mvPosition.y * 0.02;
              #ifdef USE_INSTANCING
                mvPosition = instanceMatrix * mvPosition;
              #endif
              mvPosition = modelViewMatrix * mvPosition;
              gl_Position = projectionMatrix * mvPosition;
              `,
            );
          };
          item.needsUpdate = true;

          this.treeSwayMaterials.push({
            material: item,
            originalOnBeforeCompile,
          });
        }
      });
    }
  }

  private ensureEcoReplicaVisuals(): void {
    if (this.ecoReplicaPrepared) {
      return;
    }
    this.ensureEcoSceneTags();
    this.applyMainBuildingInteractionWhitelist();
    this.applyEcoMaterialTuning();
    this.applyEcoShadowAndParticleTuning();
    this.collectFacilityLights();
    this.updateShadowShowArea();
    this.ecoReplicaPrepared = true;
  }

  private applyMainBuildingInteractionWhitelist(): void {
    const allEntities = this.app.queryManager.getAllEntity();
    for (const entity of allEntities) {
      const interactiveEntity = entity as Entity3D & {
        enterExitEventActive?: boolean;
        clickEventActive?: boolean;
      };

      let shouldEnableInteract = false;
      if (entity instanceof ModelObject) {
        const modelId = this.getModelResourceId(entity);
        const tags = Array.isArray(entity.tags) ? entity.tags : [];
        shouldEnableInteract =
          tags.includes("主建筑") || this.isMainBuildingModelId(modelId);
      }

      interactiveEntity.enterExitEventActive = shouldEnableInteract;
      interactiveEntity.clickEventActive = shouldEnableInteract;
    }
  }

  private applyEcoMaterialTuning(): void {
    const allModels = this.getAllModelObjects();

    for (const entity of allModels) {
      const modelId = this.getModelResourceId(entity);
      if (!this.isMainBuildingModelId(modelId)) {
        continue;
      }
      entity.root.traverse((obj) => {
        if (!(obj instanceof Mesh)) {
          return;
        }
        if (obj.name === "light") {
          return;
        }
        const materials = this.getObjectMaterials(obj);
        for (const mat of materials) {
          if (!(mat instanceof MeshStandardMaterial)) {
            continue;
          }
          mat.color.set("#d3d3d3");
          mat.needsUpdate = true;
        }
      });
    }

    for (const entity of allModels) {
      const modelId = this.getModelResourceId(entity);
      if (!this.isOuterBuildingModelId(modelId)) {
        continue;
      }
      entity.root.traverse((obj) => {
        if (!(obj instanceof Mesh)) {
          return;
        }
        const materials = this.getObjectMaterials(obj);
        for (const mat of materials) {
          if (!(mat instanceof MeshStandardMaterial)) {
            continue;
          }
          if (mat.emissiveMap) {
            mat.emissive.set("#ffcc00");
            mat.emissiveIntensity = 3;
          }
          mat.color.set("#989898");
          mat.roughness = 0.3;
          mat.metalness = 0;
          mat.needsUpdate = true;
        }
      });
    }

    for (const entity of allModels) {
      const modelId = this.getModelResourceId(entity);
      if (!this.isCampusGroundModelId(modelId)) {
        continue;
      }
      entity.root.traverse((obj) => {
        if (!(obj instanceof Mesh)) {
          return;
        }
        const materials = this.getObjectMaterials(obj);
        for (const mat of materials) {
          if (!(mat instanceof MeshStandardMaterial)) {
            continue;
          }
          mat.roughness = 0.65;
          mat.metalness = 0.1;
          mat.color.set("#c6c8d2");
          mat.needsUpdate = true;
        }
      });
    }
  }

  private ensureEcoSceneTags(): void {
    const allModels = this.getAllModelObjects();
    for (const entity of allModels) {
      const modelId = this.getModelResourceId(entity);
      if (!modelId) {
        continue;
      }
      if (this.isMainBuildingModelId(modelId)) {
        this.appendTag(entity, "主建筑");
      }
      if (this.isOuterBuildingModelId(modelId)) {
        this.appendTag(entity, "外围建筑");
      }
      if (this.isCampusGroundModelId(modelId)) {
        this.appendTag(entity, "园区地面");
      }
      if (this.isLampModelId(modelId)) {
        this.appendTag(entity, "路灯");
      }
      if (TREE_MODEL_IDS.has(modelId)) {
        this.appendTag(entity, "树");
      }
    }
  }

  private applyEcoShadowAndParticleTuning(): void {
    const allModels = this.getAllModelObjects();
    for (const entity of allModels) {
      const target = entity as unknown as {
        setReceiveShadow?: (enabled: boolean, includeChildren?: boolean) => void;
        setCastShadow?: (enabled: boolean, includeChildren?: boolean) => void;
      };
      target.setReceiveShadow?.(true, true);
      target.setCastShadow?.(true, true);
    }

    const particles = this.app.themeManager?.particleCtrl?.particles as
      | Array<{ material?: { depthTest?: boolean } }>
      | undefined;
    particles?.forEach((item) => {
      if (item.material) {
        item.material.depthTest = true;
      }
    });
  }

  private collectFacilityLights(): void {
    for (const state of this.nightLightStates) {
      state.pointLight?.removeFromParent();
      state.nightMaterial.dispose();
    }
    this.nightLightStates.length = 0;
    const visited = new Set<Mesh>();
    const haloGradient = this.getHaloGradientTexture();
    const allModels = this.getAllModelObjects();
    for (const entity of allModels) {
      const modelId = this.getModelResourceId(entity);
      const tags = Array.isArray(entity.tags) ? entity.tags : [];
      const isRoadLamp = tags.includes("路灯") || this.isLampModelId(modelId);
      const isMainBuilding =
        tags.includes("主建筑") || this.isMainBuildingModelId(modelId);
      if (!isRoadLamp && !isMainBuilding) {
        continue;
      }
      const scene = entity.gltfModel?.scene;
      const modelHasHalo = Boolean(
        scene?.getObjectByName("halo") ?? entity.root.getObjectByName("halo"),
      );

      entity.root.traverse((obj) => {
        if (!(obj instanceof Mesh) || visited.has(obj)) {
          return;
        }
        const name = `${obj.name ?? ""}`.trim().toLowerCase();
        const userDataName = `${(obj.userData as { name?: string })?.name ?? ""}`
          .trim()
          .toLowerCase();
        const isHalo = name === "halo" || userDataName === "halo";
        const isLight = name === "light" || userDataName === "light";
        const isRoadLampLight = isRoadLamp && isLight;
        const isMainBuildingLight = isMainBuilding && isLight;
        if (!isHalo && !isRoadLampLight && !isMainBuildingLight) {
          return;
        }
        visited.add(obj);
        const treatLightAsHalo = isRoadLampLight && !modelHasHalo;
        const useHaloStyle = isHalo || treatLightAsHalo;
        const color = isMainBuilding ? "#ebefff" : "#f2f8ff";
        const nightMaterial = useHaloStyle
          ? new MeshBasicMaterial({
              color,
              transparent: true,
              opacity: 0.42,
              map: haloGradient,
              depthWrite: false,
            })
          : new MeshBasicMaterial({
              color,
            });

        let pointLight: PointLight | null = null;
        if (isRoadLamp && useHaloStyle) {
          const box = new Box3();
          const center = new Vector3();
          box.setFromObject(obj);
          box.getCenter(center);
          pointLight = new PointLight("#d9ecff", 15, 20, 0.5);
          pointLight.castShadow = false;
          pointLight.visible = false;
          pointLight.position.copy(center);
          obj.attach(pointLight);
        }
        const originalMaterial = this.getObjectMaterial(obj);
        if (!originalMaterial) {
          return;
        }

        this.nightLightStates.push({
          mesh: obj,
          modelId,
          originalMaterial,
          nightMaterial,
          isHalo,
          useGlow: isRoadLamp,
          pointLight,
          // 仅路灯光锥在白天隐藏，避免误隐藏主楼内部 light 网格
          hideOnDay: useHaloStyle && isRoadLamp,
        });
      });
    }
  }

  private setFacilityLights(isNight: boolean): void {
    if (this.nightLightStates.length === 0) {
      this.collectFacilityLights();
    }
    if (
      this.facilityLightsNightEnabled !== null &&
      this.facilityLightsNightEnabled === isNight
    ) {
      return;
    }
    this.facilityLightsNightEnabled = isNight;
    this.app.glowManager.enabled = true;
    if (!isNight) {
      this.app.glowManager.clear();
    }
    for (const state of this.nightLightStates) {
      state.mesh.receiveShadow = false;
      state.mesh.castShadow = false;
      if (isNight) {
        state.mesh.material = state.nightMaterial;
        state.mesh.visible = true;
        if (state.useGlow) {
          this.app.glowManager.add(state.mesh);
        }
        if (state.pointLight) {
          state.pointLight.visible = true;
        }
      } else {
        if (state.useGlow) {
          this.app.glowManager.remove(state.mesh);
        }
        state.mesh.material = state.originalMaterial;
        if (state.pointLight) {
          state.pointLight.visible = false;
        }
        // 白天与 eco 行为一致：锥形光效不显示
        if (state.hideOnDay) {
          state.mesh.visible = false;
        }
      }
    }
  }

  private updateShadowShowArea(): void {
    const lightManager = this.app.lightManager as unknown as {
      _updateShowArea?: (min: number[], max: number[]) => void;
    };
    if (typeof lightManager._updateShowArea !== "function") {
      return;
    }
    lightManager._updateShowArea([-100, -2, -100], [80, 50, 120]);
  }

  private appendTag(entity: ModelObject, tag: string): void {
    if (!Array.isArray(entity.tags)) {
      return;
    }
    if (!entity.tags.includes(tag)) {
      entity.tags.push(tag);
    }
  }

  private getAllModelObjects(): ModelObject[] {
    return this.app.queryManager
      .getAllEntity()
      .filter((entity): entity is ModelObject => entity instanceof ModelObject);
  }

  private getModelResourceId(entity: ModelObject): string | null {
    const json = entity.toJson() as {
      param?: {
        $model?: string | number;
      };
    };
    const modelId = json.param?.$model;
    if (modelId === undefined || modelId === null) {
      return null;
    }
    return `${modelId}`;
  }

  private getHaloGradientTexture(): Texture {
    if (this.haloGradientTexture) {
      return this.haloGradientTexture;
    }
    this.haloGradientTexture = new TextureLoader().load(
      "/assets/dynamicTexture/jianBian.png",
    );
    return this.haloGradientTexture;
  }

  private matchesModelId(modelId: string | null, targets: Set<string>): boolean {
    if (!modelId) {
      return false;
    }
    for (const target of targets) {
      if (modelId === target || modelId.includes(target)) {
        return true;
      }
    }
    return false;
  }

  private isMainBuildingModelId(modelId: string | null): boolean {
    return this.matchesModelId(modelId, MAIN_BUILDING_MODEL_IDS);
  }

  private isOuterBuildingModelId(modelId: string | null): boolean {
    return this.matchesModelId(modelId, OUTER_BUILDING_MODEL_IDS);
  }

  private isCampusGroundModelId(modelId: string | null): boolean {
    return this.matchesModelId(modelId, CAMPUS_GROUND_MODEL_IDS);
  }

  private isLampModelId(modelId: string | null): boolean {
    return this.matchesModelId(modelId, LAMP_MODEL_IDS);
  }

  private getTreeModelsForSway(): ModelObject[] {
    const modelsByTag = this.app.queryManager
      .queryByTag("树")
      .filter((item): item is ModelObject => item instanceof ModelObject);
    if (modelsByTag.length > 0) {
      return modelsByTag;
    }

    const models: ModelObject[] = [];
    const allEntity = this.app.queryManager.getAllEntity();
    for (const item of allEntity) {
      if (!(item instanceof ModelObject)) {
        continue;
      }
      if (!this.isLikelyTreeModel(item)) {
        continue;
      }
      models.push(item);
    }
    return models;
  }

  private pickSeasonNodes(item: ModelObject): SeasonNodeMap | null {
    const scene = item.gltfModel?.scene;
    if (!scene) {
      return null;
    }
    const exactSeasonNodes: SeasonNodeMap = {};
    for (const seasonType of SEASON_LIST) {
      const pickedNode = this.findExactSeasonNode(
        scene,
        SEASON_NODE_ALIASES[seasonType],
      );
      if (pickedNode) {
        exactSeasonNodes[seasonType] = pickedNode;
      }
    }
    // 明确命中 chun/xia/qiu/dong 时，即使只有一个季节节点也纳入控制，
    // 例如仅存在冬季雪层节点的模型，也可在非冬季时正确隐藏。
    if (Object.keys(exactSeasonNodes).length > 0) {
      return exactSeasonNodes;
    }

    const fuzzySeasonNodes: SeasonNodeMap = {};
    for (const seasonType of SEASON_LIST) {
      const pickedNode = this.findBestSeasonNode(
        scene,
        SEASON_NODE_ALIASES[seasonType],
      );
      if (pickedNode) {
        fuzzySeasonNodes[seasonType] = pickedNode;
      }
    }
    // 仅模糊匹配时继续保持较高门槛，避免误识别普通模型
    if (Object.keys(fuzzySeasonNodes).length < 2) {
      return null;
    }
    return fuzzySeasonNodes;
  }

  private findExactSeasonNode(root: Object3D, aliases: string[]): Object3D | null {
    const normalizedAliases = aliases.map((alias) => alias.trim().toLowerCase());
    let matchedNode: Object3D | null = null;
    root.traverse((obj) => {
      if (matchedNode) {
        return;
      }
      const loweredName = obj.name?.trim().toLowerCase();
      if (!loweredName) {
        return;
      }
      if (normalizedAliases.includes(loweredName)) {
        matchedNode = obj;
      }
    });
    if (matchedNode) {
      return matchedNode;
    }

    // 保留原有精确查找路径，兼容部分场景内部索引结构
    for (const alias of aliases) {
      const node = root.getObjectByName(alias);
      if (node) {
        return node;
      }
    }
    return null;
  }

  private findBestSeasonNode(root: Object3D, aliases: string[]): Object3D | null {
    const normalizedAliases = aliases.map((item) => item.toLowerCase());
    let bestNode: Object3D | null = null;
    let bestScore = -1;
    let bestExact = false;

    root.traverse((obj) => {
      const rawName = obj.name?.trim();
      if (!rawName) {
        return;
      }
      const loweredName = rawName.toLowerCase();
      const exactMatch = normalizedAliases.includes(loweredName);
      const partialMatch =
        !exactMatch &&
        normalizedAliases.some((alias) => loweredName.includes(alias));
      if (!exactMatch && !partialMatch) {
        return;
      }

      const renderableCount = this.countRenderableDescendants(obj);
      if (renderableCount <= 0 && !exactMatch) {
        return;
      }

      if (
        !bestNode ||
        (exactMatch && !bestExact) ||
        (exactMatch === bestExact && renderableCount > bestScore)
      ) {
        bestNode = obj;
        bestScore = renderableCount;
        bestExact = exactMatch;
      }
    });

    return bestNode;
  }

  private countRenderableDescendants(root: Object3D): number {
    let count = 0;
    root.traverse((obj) => {
      if (obj instanceof Mesh) {
        count += 1;
      }
    });
    return count;
  }

  private applySeasonModelVisibility(season: SeasonType): void {
    for (const group of this.seasonModelGroups) {
      const targetNode = this.getPreferredSeasonNode(group.nodes, season);
      for (const seasonType of SEASON_LIST) {
        const currentNode = group.nodes[seasonType];
        if (!currentNode) {
          continue;
        }
        currentNode.visible = currentNode === targetNode;
      }
      group.model.gltfModel.scene.visible = true;
    }
  }

  private getPreferredSeasonNode(
    seasonNodes: SeasonNodeMap,
    season: SeasonType,
  ): Object3D | null {
    return seasonNodes[season] ?? null;
  }

  private restoreSeasonModelVisibility(): void {
    for (const group of this.seasonModelGroups) {
      for (const seasonType of SEASON_LIST) {
        const node = group.nodes[seasonType];
        if (!node) {
          continue;
        }
        node.visible = group.originalVisible[seasonType] ?? true;
      }
    }
  }

  private shouldApplySpringTintFallback(
    model: ModelObject,
    seasonNodes: SeasonNodeMap,
  ): boolean {
    if (!this.isLikelyTreeModel(model)) {
      return false;
    }
    const springNode = seasonNodes.spring;
    const summerNode = seasonNodes.summer;
    if (!springNode || !summerNode) {
      return false;
    }
    const springMaterials = this.collectNodeColorMaterials(springNode);
    const summerMaterials = this.collectNodeColorMaterials(summerNode);
    if (springMaterials.size === 0 || springMaterials.size !== summerMaterials.size) {
      return false;
    }
    for (const material of springMaterials) {
      if (!summerMaterials.has(material)) {
        return false;
      }
    }
    return true;
  }

  private isLikelyTreeModel(model: ModelObject): boolean {
    const modelName = `${model.name ?? ""}`.toLowerCase();
    if (modelName.includes("tree") || modelName.includes("树")) {
      return true;
    }
    const scene = model.gltfModel?.scene;
    if (!scene) {
      return false;
    }
    let matched = false;
    scene.traverse((obj) => {
      if (matched) {
        return;
      }
      const loweredName = obj.name?.toLowerCase();
      if (!loweredName) {
        return;
      }
      if (
        loweredName === "shu" ||
        loweredName.includes("tree") ||
        loweredName.includes("树")
      ) {
        matched = true;
      }
    });
    return matched;
  }

  private collectNodeColorMaterials(root: Object3D): Set<ColorMaterial> {
    const materials = new Set<ColorMaterial>();
    root.traverse((obj) => {
      if (!(obj instanceof Mesh)) {
        return;
      }
      const itemMaterials = this.getObjectMaterials(obj);
      for (const item of itemMaterials) {
        if (!item || !("color" in item)) {
          continue;
        }
        materials.add(item as ColorMaterial);
      }
    });
    return materials;
  }

  private applySpringTreeBlossomFallback(season: SeasonType): void {
    this.restoreSpringTreeBlossomFallback();
    if (season !== "spring") {
      return;
    }
    const tint = new Color("#ffb5d3");
    const seenMaterials = new Set<ColorMaterial>();
    for (const group of this.seasonModelGroups) {
      if (!group.springTintFallback) {
        continue;
      }
      const springNode = group.nodes.spring;
      if (!springNode) {
        continue;
      }
      const materials = this.collectNodeColorMaterials(springNode);
      for (const material of materials) {
        if (seenMaterials.has(material) || !material.color) {
          continue;
        }
        seenMaterials.add(material);
        if (!this.springTintOriginalColors.has(material)) {
          this.springTintOriginalColors.set(material, material.color.clone());
        }
        const baseColor = this.springTintOriginalColors.get(material);
        if (!baseColor) {
          continue;
        }
        material.color.copy(baseColor).lerp(tint, 0.55);
        material.needsUpdate = true;
        this.springTintedMaterials.push(material);
      }
    }
  }

  private restoreSpringTreeBlossomFallback(): void {
    if (this.springTintedMaterials.length === 0) {
      return;
    }
    for (const material of this.springTintedMaterials) {
      const baseColor = this.springTintOriginalColors.get(material);
      if (!baseColor || !material.color) {
        continue;
      }
      material.color.copy(baseColor);
      material.needsUpdate = true;
    }
    this.springTintedMaterials.length = 0;
  }

  private applySeasonTone(season: SeasonType): void {
    const preset = SEASON_PRESETS[season];
    const tint = new Color(preset.tint);

    this.forEachColorMaterial((material) => {
      const currentColor = material.color;
      if (!currentColor) {
        return;
      }
      if (!this.originalMaterialColors.has(material)) {
        this.originalMaterialColors.set(material, currentColor.clone());
      }
      const baseColor = this.originalMaterialColors.get(material);
      if (!baseColor) {
        return;
      }
      currentColor.copy(baseColor).lerp(tint, preset.intensity);
      material.needsUpdate = true;
    });

    if (this.originalBackground === undefined) {
      const background = this.app.mainScene.background;
      this.originalBackground =
        background instanceof Color ? background.clone() : null;
    }
    this.app.mainScene.background = new Color(preset.background);

    const fog = this.app.mainScene.fog as { color?: Color } | null;
    if (fog?.color) {
      if (this.originalFogColor === undefined) {
        this.originalFogColor = fog.color.clone();
      }
      fog.color.set(preset.fog ?? preset.background);
    }
  }

  private restoreSeasonTone(): void {
    this.forEachColorMaterial((material) => {
      const originalColor = this.originalMaterialColors.get(material);
      if (!originalColor || !material.color) {
        return;
      }
      material.color.copy(originalColor);
      material.needsUpdate = true;
    });

    if (this.originalBackground !== undefined) {
      this.app.mainScene.background = this.originalBackground
        ? this.originalBackground.clone()
        : null;
    }

    const fog = this.app.mainScene.fog as { color?: Color } | null;
    if (fog?.color && this.originalFogColor) {
      fog.color.copy(this.originalFogColor);
    }
  }

  private getObjectMaterial(obj: Object3D): Material | Material[] | null {
    const item = obj as Object3D & { material?: Material | Material[] };
    return item.material ?? null;
  }

  private getObjectMaterials(obj: Object3D): Material[] {
    const material = this.getObjectMaterial(obj);
    if (!material) {
      return [];
    }
    return Array.isArray(material) ? material : [material];
  }

  private forEachColorMaterial(
    handler: (material: ColorMaterial) => void,
  ): void {
    this.app.mainScene.traverse((obj) => {
      if (!(obj instanceof Mesh)) {
        return;
      }
      const materials = this.getObjectMaterials(obj);
      for (const material of materials) {
        if (!material || !("color" in material)) {
          continue;
        }
        handler(material as ColorMaterial);
      }
    });
  }
}
