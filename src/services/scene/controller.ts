import {
  EntityStyleComponent,
  ModelObject,
  RainCombine,
  View3dMode,
  type EasyThreeApp,
  type Entity3D,
  type Mouse3DEvent,
  type View3dObject,
} from "easy-three";
import {
  AmbientLight,
  AdditiveBlending,
  Box3,
  BufferGeometry,
  CanvasTexture,
  Color,
  Group,
  GridHelper,
  LineBasicMaterial,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NormalBlending,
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

import {
  CAMPUS_GROUND_MODEL_IDS,
  DAY_NIGHT_ENVIRONMENT,
  ELEVATOR_MODEL_IDS,
  LAMP_MODEL_IDS,
  MAIN_BUILDING_MODEL_IDS,
  OUTER_BUILDING_MODEL_IDS,
  SEASON_LIST,
  SEASON_NODE_ALIASES,
  SEASON_PARTICLE_INDEXES,
  SUMMER_FALLBACK_PARTICLE_INDEXES,
  TREE_MODEL_IDS,
  type DayNightMode,
  type SeasonType,
} from "./controller-constants";
import {
  getModelResourceId,
  getObjectMaterial,
  getObjectMaterials,
  matchesModelId,
} from "./controller-utils";
import {
  SUMMER_RIPPLE_MAP_FRAGMENT,
  SUMMER_RIPPLE_SHADER_HEADER,
} from "./ripple-shader";

export type { DayNightMode, SeasonType } from "./controller-constants";

// 统一描述“有颜色属性”的材质，便于做色彩插值和恢复。
type ColorMaterial = Material & { color?: Color };
// 四季节点映射：每个季节对应一个 Object3D 子节点（可为空）。
type SeasonNodeMap = Partial<Record<SeasonType, Object3D>>;
// 记录节点初始 visible，用于 reset 时恢复。
type SeasonVisibleMap = Partial<Record<SeasonType, boolean>>;

// 一个“可做季节切换”的模型组：
// - model: 原始模型实体
// - nodes: 识别出的四季子节点
// - originalVisible: 初始可见性快照
// - springTintFallback: 春季是否要走补色兜底
interface SeasonModelGroup {
  model: ModelObject;
  nodes: SeasonNodeMap;
  originalVisible: SeasonVisibleMap;
  springTintFallback: boolean;
}

// 树木摆动 shader 注入后，需要记录原 onBeforeCompile，便于关闭时还原。
interface TreeSwayMaterialState {
  material: MeshStandardMaterial;
  originalOnBeforeCompile:
    | ((shader: unknown, renderer: unknown) => void)
    | undefined;
}

// 夏季水波 shader 注入状态。
interface SummerRippleMaterialState {
  material: Material;
  originalOnBeforeCompile:
    | ((shader: unknown, renderer: unknown) => void)
    | undefined;
}

// 夜景灯光状态缓存：
// 切换日夜时会在 originalMaterial 和 nightMaterial 之间切换。
interface NightLightState {
  mesh: Mesh;
  modelId: string | null;
  originalMaterial: Material | Material[];
  nightMaterial: MeshBasicMaterial;
  isHalo: boolean;
  isMainBuildingLight: boolean;
  useGlow: boolean;
  pointLight: PointLight | null;
  hideOnDay: boolean;
}

// 电梯动画运行时状态。
interface ElevatorMotionState {
  model: ModelObject;
  cabin: Object3D;
  bottomY: number;
  floorHeight: number;
  floorCount: number;
  route: number[];
  routeIndex: number;
  fromY: number;
  toY: number;
  duration: number;
  elapsed: number;
  waitTime: number;
  moving: boolean;
  topCard: View3dObject | null;
  topCardOffset: Vector3;
  effectColor: Color;
  wireframeMaterial: LineBasicMaterial;
}

interface ElevatorMaterialSnapshot {
  material: MeshStandardMaterial;
  color: Color;
  emissive: Color;
  opacity: number;
  transparent: boolean;
  wireframe: boolean;
  roughness: number;
  metalness: number;
  emissiveIntensity: number;
  blending: number;
  toneMapped: boolean;
  fog: boolean;
  depthWrite: boolean;
  depthTest: boolean;
}

type InteractiveEntity = Entity3D & {
  enterExitEventActive?: boolean;
  clickEventActive?: boolean;
};

interface ElevatorInteractionSnapshot {
  entity: InteractiveEntity;
  enterExitEventActive: boolean | undefined;
  clickEventActive: boolean | undefined;
}

interface ElevatorGroundSnapshot {
  material: MeshStandardMaterial;
  color: Color;
}

const ELEVATOR_FLOOR_COUNT = 8;
const ELEVATOR_FLOOR_ROUTE = [
  1, 8, 3, 7, 2, 6, 1, 3, 5, 4, 3, 8, 2, 6, 5, 1, 7, 4, 3, 5, 2,
];
const ELEVATOR_TOP_CARD_BASE_OFFSET = new Vector3(4.8, 2.2, 0);
const MAIN_BUILDING_WIREFRAME_MATERIAL = new LineBasicMaterial({
  transparent: true,
  opacity: 0.2,
  color: "#93d9ff",
});

// SceneController 是场景效果总控，负责：
// 1) 季节切换（模型节点可见性 + 粒子 + 夏季天气 + 春季补色）
// 2) 昼夜切换（环境配置 + 灯光材质 + 发光）
// 3) 样式/调试能力（参考风格、点击日志、树木摆动）
export class SceneController {
  private readonly app: EasyThreeApp;

  // ===== 参考风格状态 =====
  private styleRoot: Object3D | null = null;

  // ===== 季节模型状态 =====
  private readonly seasonModelGroups: SeasonModelGroup[] = [];
  private seasonModelGroupsReady = false;
  private hasWarnedThemeParticles = false;

  // ===== 调试与树木摆动状态 =====
  private clickLogger:
    | ((entity: Entity3D, event: Mouse3DEvent) => void)
    | null = null;
  private readonly springTintOriginalColors = new WeakMap<ColorMaterial, Color>();
  private springTintedMaterials: ColorMaterial[] = [];
  private readonly treeSwayMaterials: TreeSwayMaterialState[] = [];
  private treeSwayUpdate: ((deltaTime: number) => void) | null = null;
  private readonly treeSwayTimeUniform: { value: number } = { value: 0 };

  // ===== eco 复刻与夜景灯光状态 =====
  private ecoReplicaPrepared = false;
  private facilityLightsNightEnabled: boolean | null = null;
  private currentDayNightMode: DayNightMode = "day";
  private readonly nightLightStates: NightLightState[] = [];
  private haloGradientTexture: Texture | null = null;

  // ===== 电梯效果状态 =====
  private elevatorEffectActive = false;
  private elevatorResourcesReady = false;
  private readonly elevatorModels: ModelObject[] = [];
  private readonly elevatorMotionStates: ElevatorMotionState[] = [];
  private elevatorMotionUpdate: ((deltaTime: number) => void) | null = null;
  private readonly elevatorMaterialSnapshots: ElevatorMaterialSnapshot[] = [];
  private readonly elevatorInteractionSnapshots: ElevatorInteractionSnapshot[] = [];
  private readonly elevatorGroundSnapshots: ElevatorGroundSnapshot[] = [];
  private readonly elevatorWorldPosition = new Vector3();

  // ===== 夏季天气（水雨闪电水波）状态 =====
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

  // 季节切换主入口。
  // 调用后会同时更新：
  // - 四季模型节点可见性
  // - 主题粒子（或夏季雨）
  // - 夏季闪电/水波开关
  // - 春季树木补色兜底
  switchSeason(season: SeasonType): void {
    this.ensureSeasonModelGroups();
    if (this.seasonModelGroups.length > 0) {
      this.applySeasonModelVisibility(season);
    }
    this.applySeasonParticles(season);
    this.applySummerRainState(season);
    this.applySpringTreeBlossomFallback(season);
  }

  // 重新扫描并构建季节模型组。
  // 适用于模型动态变更后重新识别季节节点。
  refreshSeasonModelGroups(): number {
    this.restoreSpringTreeBlossomFallback();
    this.ensureEcoSceneTags();
    this.applyMainBuildingInteractionWhitelist();
    this.seasonModelGroupsReady = false;
    this.seasonModelGroups.length = 0;
    this.ensureSeasonModelGroups();
    return this.seasonModelGroups.length;
  }

  // 清空季节效果，尽量回到加载后的默认状态。
  resetSeason(): void {
    if (this.seasonModelGroupsReady && this.seasonModelGroups.length > 0) {
      this.restoreSeasonModelVisibility();
    }
    this.hideAllThemeParticles();
    this.applySummerRainState(null);
    this.restoreSpringTreeBlossomFallback();
  }

  // 昼夜切换主入口：
  // 1) 先确保 eco 视觉规则已初始化
  // 2) 切换主题环境配置
  // 3) 切换设施灯光表现
  switchDayNight(mode: DayNightMode): void {
    this.ensureEcoReplicaVisuals();
    this.currentDayNightMode = mode;
    this.app.themeManager.setEnvironment(DAY_NIGHT_ENVIRONMENT[mode]);
    this.setFacilityLights(mode === "night");
    this.syncFacilityLightsForElevatorMode();
    this.syncBlurForElevatorMode();
    if (this.elevatorEffectActive) {
      this.applyElevatorVisualEffects();
    }
  }

  // 设置电梯效果开关：
  // - 开启时显示电梯并启动电梯运动、主建筑线框高亮和场景灰化
  // - 关闭时恢复材质和交互，并隐藏电梯
  setElevatorEffectActive(active: boolean): void {
    if (this.elevatorEffectActive === active) {
      return;
    }
    this.elevatorEffectActive = active;

    if (active) {
      this.ensureEcoReplicaVisuals();
      this.ensureElevatorResources();
      this.applyElevatorModeStyle();
      this.applyElevatorVisualEffects();
      this.setElevatorModelsVisible(true);
      this.ensureElevatorMotionUpdate();
    } else {
      this.removeElevatorMotionUpdate();
      this.setElevatorModelsVisible(false);
      this.restoreElevatorVisualEffects();
      this.restoreElevatorModeStyle();
      this.applyMainBuildingInteractionWhitelist();
    }
    this.syncFacilityLightsForElevatorMode();
    this.syncBlurForElevatorMode();
  }

  // 切换电梯效果，返回切换后的状态。
  toggleElevatorEffect(forceState?: boolean): boolean {
    const nextState =
      typeof forceState === "boolean" ? forceState : !this.elevatorEffectActive;
    this.setElevatorEffectActive(nextState);
    return this.elevatorEffectActive;
  }

  // 读取当前电梯效果开关状态。
  isElevatorEffectActive(): boolean {
    return this.elevatorEffectActive;
  }

  // 参考风格渲染（偏展示效果）：
  // 会重设环境光照/相机，并叠加网格和星点。
  applyReferenceStyle(): void {
    this.clearReferenceStyle();

    const styleScope = this.getStyleBounds();
    const fixedCenter = new Vector3(0, 0, 0);
    const focusMaxSide = Math.max(Math.min(styleScope.maxSide, 220), 120);
    const baseY = styleScope.bounds.min.y - 0.05;

    this.applyNightEnvironment(styleScope.maxSide);
    this.applyNightLight(fixedCenter, styleScope.size, focusMaxSide);
    this.applyShowcaseCamera(focusMaxSide);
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

  // 开启模型点击日志，方便排查模型 ID、类型、点击坐标等信息。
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

  // 关闭模型点击日志。
  disableModelClickDebugLog(): void {
    if (!this.clickLogger) {
      return;
    }
    this.app.unifyInterface.onEntity3DClickSignal.removeListener(
      this.clickLogger,
    );
    this.clickLogger = null;
  }

  // 开启树木摆动特效。
  // 返回值是命中的材质数量，可用于确认效果是否生效。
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

  // 关闭树木摆动特效，并恢复材质原始 shader 回调。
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

  // 控制器销毁入口：释放监听、update 回调和临时渲染对象。
  destroy(): void {
    this.setElevatorEffectActive(false);
    this.disableModelClickDebugLog();
    this.disableTreeSway();
    this.disposeSummerRainEffect();
    this.clearReferenceStyle();
    this.restoreSpringTreeBlossomFallback();
  }

  private clearReferenceStyle(): void {
    // 参考风格创建的对象（网格、点云）都在 styleRoot 下，统一遍历释放显存资源。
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
    // 参考风格会使用 glow，清理时同步清空。
    this.app.glowManager.clear();
  }

  // 计算场景包围盒，供“参考风格”计算光照和相机参数。
  // 优先使用 campus root；取不到时回退整场景。
  // 如果场景为空，使用一个默认包围盒兜底。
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

  // 应用偏夜景的环境参数，让参考风格更有“赛博/展示”氛围。
  private applyNightEnvironment(maxSide: number): void {
    this.app.environmentManager.setBackgroundColor("#060b16");
    this.app.environmentManager.setFog({
      useFog: true,
      color: "#0f1c35",
      near: Math.max(120, maxSide * 0.22),
      far: Math.max(1200, maxSide * 2.4),
    });
  }

  // 调整三盏主光，使光照范围和场景尺寸联动。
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

  // 参考风格相机参数：
  // - 固定看向中心点
  // - 距离由场景大小推算
  // - 设置轨道控制器缩放范围，避免拉得过近/过远
  private applyShowcaseCamera(maxSide: number): void {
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

  // 配置 glow：优先给季节模型组加 glow；没有季节组则给整个校园根节点加 glow。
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

  // 生成半透明加色网格（地面氛围层）。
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

  // 构建星点粒子层：
  // 随机分布在场景上方，用于增强参考风格的空间层次。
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

  // 根据季节切换主题粒子。
  // 夏季优先 RainCombine，主题粒子仅作为兜底方案。
  private applySeasonParticles(season: SeasonType): void {
    if (season === "summer") {
      this.ensureSummerRainEffect();
      this.setThemeParticlesVisible(
        this.summerRain ? [] : SUMMER_FALLBACK_PARTICLE_INDEXES,
      );
      return;
    }
    this.setThemeParticlesVisible(SEASON_PARTICLE_INDEXES[season]);
  }

  // 统一隐藏主题粒子。
  private hideAllThemeParticles(): void {
    this.setThemeParticlesVisible([]);
  }

  // 确保夏季相关效果已创建（雨 + 闪电 + 水波）。
  // 这里使用懒加载，避免在非夏季提前创建不必要对象。
  private ensureSummerRainEffect(): void {
    if (!this.summerRain) {
      const rain = new RainCombine(this.app);
      rain.fromData({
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

  // 根据当前季节同步夏季效果启停状态。
  // season 为 null 时表示“强制关闭”。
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

  // 闪电逻辑：以“间隔数组”驱动脉冲式亮起，然后逐帧衰减。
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

  // 回收夏季效果：移除 update 回调、移除对象并恢复 shader 注入。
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

  // 给目标材质注入“水波 fragment shader”。
  // 注入对象优先来自标签查询，查不到再按模型 ID 兜底。
  private ensureSummerRippleEffect(): void {
    if (this.summerRippleMaterialStates.length > 0) {
      return;
    }

    const targetMaterials = new Set<Material>();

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

    if (targetMaterials.size === 0) {
      const allModels = this.getAllModelObjects();
      for (const model of allModels) {
        const modelId = getModelResourceId(model);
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
        // 先执行材质自身已有的编译逻辑，避免覆盖其他效果。
        originalOnBeforeCompile?.(shader, renderer);
        const mutableShader = shader as {
          uniforms: Record<string, unknown>;
          fragmentShader: string;
        };
        // 向 shader 注入运行时开关与时间参数，便于 updateManager 驱动动画。
        mutableShader.uniforms.enable = enableUniform;
        mutableShader.uniforms.time = timeUniform;
        mutableShader.uniforms.uTime = timeUniform;
        mutableShader.uniforms.dropPosition = dropPositionUniform;
        mutableShader.uniforms.dropRadius = dropRadiusUniform;

        if (!mutableShader.fragmentShader.includes("uniform float enable;")) {
          // 仅在未注入过时插入头部，防止重复拼接导致 shader 无效。
          mutableShader.fragmentShader = mutableShader.fragmentShader.replace(
            "void main() {",
            SUMMER_RIPPLE_SHADER_HEADER,
          );
        }

        // 用水波版纹理采样逻辑替换 three 内置 map_fragment。
        mutableShader.fragmentShader = mutableShader.fragmentShader.replace(
          "#include <map_fragment>",
          SUMMER_RIPPLE_MAP_FRAGMENT,
        );
      };
      material.needsUpdate = true;
      this.summerRippleMaterialStates.push({
        material,
        originalOnBeforeCompile,
      });
    }

    if (!this.summerRippleUpdate) {
      // 累加 shader 时间参数，让涟漪持续运动。
      this.summerRippleUpdate = (deltaTime: number) => {
        this.summerRippleTimeUniform.value += deltaTime;
      };
      this.app.updateManager.addUpdate(this.summerRippleUpdate);
    }
  }

  // 从任意目标收集可注入 shader 的材质：
  // - 直接从 target.materials 取
  // - 或遍历 target.root 下的 Mesh 材质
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
        const materials = getObjectMaterials(obj);
        for (const material of materials) {
          if (!material || typeof material.onBeforeCompile !== "function") {
            continue;
          }
          materialSet.add(material);
        }
      });
    }
  }

  // 按索引控制主题粒子显隐。
  // 只警告一次，避免控制台刷屏。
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

  // 扫描全场景模型，识别并缓存可做季节切换的模型组。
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

  // 为树木材质注入顶点位移动画，实现“风吹摆动”效果。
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
        const materials = getObjectMaterials(obj);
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
            // 保留原始编译逻辑，避免破坏材质原本特性。
            originalOnBeforeCompile?.(shader, renderer);

            const mutableShader = shader as {
              uniforms: Record<string, unknown>;
              vertexShader: string;
            };
            mutableShader.uniforms.time = swayUniform;
            // 注入时间 uniform，用于驱动顶点位移。
            mutableShader.vertexShader = mutableShader.vertexShader.replace(
              "void main() {",
              `
              uniform float time;
              void main() {
              `,
            );

            // 用自定义 project_vertex 替换内置逻辑，让 x/z 随时间和高度摆动。
            // 注意位移和 y 相关，能模拟“树冠比树根晃动更明显”的效果。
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
    // 只初始化一次，避免重复覆盖材质/灯光状态。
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

  // 交互白名单：只允许主建筑触发进入/点击事件。
  private applyMainBuildingInteractionWhitelist(): void {
    const allEntities = this.app.queryManager.getAllEntity();
    for (const entity of allEntities) {
      const interactiveEntity = entity as Entity3D & {
        enterExitEventActive?: boolean;
        clickEventActive?: boolean;
      };

      let shouldEnableInteract = false;
      if (entity instanceof ModelObject) {
        const modelId = getModelResourceId(entity);
        const tags = Array.isArray(entity.tags) ? entity.tags : [];
        shouldEnableInteract =
          tags.includes("主建筑") || this.isMainBuildingModelId(modelId);
      }

      interactiveEntity.enterExitEventActive = shouldEnableInteract;
      interactiveEntity.clickEventActive = shouldEnableInteract;
    }
  }

  // 按模型类别做材质调优，使整体观感更接近 eco 示例效果。
  private applyEcoMaterialTuning(): void {
    const allModels = this.getAllModelObjects();

    for (const entity of allModels) {
      const modelId = getModelResourceId(entity);
      const isMainBuilding = this.isMainBuildingModelId(modelId);
      const isOuterBuilding = this.isOuterBuildingModelId(modelId);
      const isCampusGround = this.isCampusGroundModelId(modelId);
      if (!isMainBuilding && !isOuterBuilding && !isCampusGround) {
        continue;
      }

      entity.root.traverse((obj) => {
        if (!(obj instanceof Mesh)) {
          return;
        }
        const materials = getObjectMaterials(obj);
        for (const material of materials) {
          if (!(material instanceof MeshStandardMaterial)) {
            continue;
          }

          if (isMainBuilding && obj.name !== "light") {
            material.color.set("#d3d3d3");
            material.needsUpdate = true;
          }

          if (isOuterBuilding) {
            if (material.emissiveMap) {
              material.emissive.set("#ffcc00");
              material.emissiveIntensity = 3;
            }
            material.color.set("#989898");
            material.roughness = 0.3;
            material.metalness = 0;
            material.needsUpdate = true;
          }

          if (isCampusGround) {
            material.roughness = 0.65;
            material.metalness = 0.1;
            material.color.set("#c6c8d2");
            material.needsUpdate = true;
          }
        }
      });
    }
  }

  // 根据模型 ID 补齐标签，便于 queryByTag 统一使用语义查询。
  private ensureEcoSceneTags(): void {
    const allModels = this.getAllModelObjects();
    for (const entity of allModels) {
      const modelId = getModelResourceId(entity);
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
      if (this.isElevatorModelId(modelId)) {
        this.appendTag(entity, "电梯");
      }
      if (TREE_MODEL_IDS.has(modelId)) {
        this.appendTag(entity, "树");
      }
    }
  }

  // 统一打开阴影接收/投射，并修正主题粒子的 depthTest。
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

  // 扫描并缓存夜景灯光相关网格。
  // 这里不直接切换，而是先收集状态，真正切换在 setFacilityLights 中完成。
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
      const modelId = getModelResourceId(entity);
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
        // 有 halo 的对象使用带渐变贴图的半透明材质；
        // 普通光源网格使用纯色材质。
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
          // 路灯额外挂一个 pointLight，增强夜间照明感。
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
        const originalMaterial = getObjectMaterial(obj);
        if (!originalMaterial) {
          return;
        }

        this.nightLightStates.push({
          mesh: obj,
          modelId,
          originalMaterial,
          nightMaterial,
          isHalo,
          isMainBuildingLight,
          useGlow: isRoadLamp,
          pointLight,
          hideOnDay: useHaloStyle && isRoadLamp,
        });
      });
    }
  }

  // 昼夜切换时应用/恢复灯光材质、发光和点光源状态。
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
        // 白天显隐显式覆盖，避免上一状态残留（例如电梯模式曾隐藏过）。
        state.mesh.visible = !state.hideOnDay;
      }
    }
    this.syncFacilityLightsForElevatorMode();
  }

  // 电梯模式下隐藏主建筑灯带，避免遮挡电梯与井道效果。
  // 在昼夜切换和电梯开关后都会调用，防止灯带“切换后又出现”。
  private syncFacilityLightsForElevatorMode(): void {
    if (this.nightLightStates.length === 0) {
      return;
    }
    for (const state of this.nightLightStates) {
      if (!state.isMainBuildingLight) {
        continue;
      }
      if (this.elevatorEffectActive) {
        if (state.useGlow) {
          this.app.glowManager.remove(state.mesh);
        }
        if (state.pointLight) {
          state.pointLight.visible = false;
        }
        state.mesh.visible = false;
        continue;
      }
      const useNightMaterial =
        this.facilityLightsNightEnabled === true ||
        (this.facilityLightsNightEnabled === null &&
          this.currentDayNightMode === "night");
      state.mesh.material = useNightMaterial
        ? state.nightMaterial
        : state.originalMaterial;
      state.mesh.visible = true;
    }
  }

  // 同步主题 blur 参数：始终按当前昼夜环境配置应用。
  // 不再在电梯模式中强制关闭 blur，避免影响整体后处理风格。
  private syncBlurForElevatorMode(): void {
    const rendererWebGL = this.app.rendererManager?.rendererWebGL as
      | {
          blurPass?: {
            enabled: boolean;
            blurRange: number;
            blurRadius: number;
          };
        }
      | undefined;
    const blurPass = rendererWebGL?.blurPass;
    console.log(blurPass);
    
    if (!blurPass) {
      return;
    }

    const blurParam = DAY_NIGHT_ENVIRONMENT[this.currentDayNightMode]?.postEffect?.blur;
    if (!blurParam) {
      return;
    }
    blurPass.enabled = Boolean(blurParam.enable);
    blurPass.blurRange = blurParam.blurRange;
    blurPass.blurRadius = blurParam.blurRadius;
  }

  // 收集电梯模型与运动节点（dianti/jing），并默认隐藏电梯。
  private ensureElevatorResources(): void {
    if (this.elevatorResourcesReady) {
      return;
    }

    this.elevatorModels.length = 0;
    this.elevatorMotionStates.length = 0;

    const allModels = this.getAllModelObjects();
    for (const model of allModels) {
      if (!this.isElevatorModel(model)) {
        continue;
      }
      const elevatorIndex = this.elevatorModels.length;
      this.elevatorModels.push(model);
      const state = this.createElevatorMotionState(model, elevatorIndex);
      if (state) {
        this.elevatorMotionStates.push(state);
      }
    }

    // 默认不展示电梯，和 eco-easyThreeDemo 交互保持一致。
    for (const model of this.elevatorModels) {
      model.visible = false;
    }
    for (const state of this.elevatorMotionStates) {
      if (state.topCard) {
        state.topCard.visible = false;
      }
    }

    this.elevatorResourcesReady = true;
  }

  // 根据电梯模型中的 "dianti"/"jing" 节点创建运动状态。
  private createElevatorMotionState(
    model: ModelObject,
    elevatorIndex: number,
  ): ElevatorMotionState | null {
    const scene = model.gltfModel?.scene;
    if (!scene) {
      return null;
    }
    const cabin = scene.getObjectByName("dianti");
    const shaft = scene.getObjectByName("jing");
    if (!cabin || !shaft) {
      return null;
    }

    const shaftBox = new Box3();
    shaftBox.setFromObject(shaft);
    const topPosition = shaftBox.max.clone();
    const bottomPosition = shaftBox.min.clone();
    cabin.worldToLocal(topPosition);
    cabin.worldToLocal(bottomPosition);

    const floorHeight =
      (topPosition.y - bottomPosition.y) / ELEVATOR_FLOOR_COUNT;
    if (!Number.isFinite(floorHeight) || floorHeight <= 0) {
      return null;
    }

    const textureName = this.resolveElevatorTextureName(model, elevatorIndex);
    const effectColor = this.resolveElevatorEffectColor(textureName);
    const wireframeMaterial = new LineBasicMaterial({
      transparent: false,
      opacity: 1,
      color: `#${effectColor.getHexString()}`,
    });
    wireframeMaterial.blending = NormalBlending;
    const topCard = this.createElevatorTopCard(model, elevatorIndex + 1, effectColor);
    const topCardOffset = ELEVATOR_TOP_CARD_BASE_OFFSET.clone();
    topCardOffset.z = (elevatorIndex % 2 === 0 ? 1 : -1) * 1.6;

    return {
      model,
      cabin,
      bottomY: bottomPosition.y,
      floorHeight,
      floorCount: ELEVATOR_FLOOR_COUNT,
      route: [...ELEVATOR_FLOOR_ROUTE],
      routeIndex: Math.floor(Math.random() * ELEVATOR_FLOOR_ROUTE.length),
      fromY: cabin.position.y,
      toY: cabin.position.y,
      duration: 0,
      elapsed: 0,
      waitTime: Math.random() * 1.2 + 0.3,
      moving: false,
      topCard,
      topCardOffset,
      effectColor,
      wireframeMaterial,
    };
  }

  private createElevatorTopCard(
    model: ModelObject,
    elevatorNumber: number,
    effectColor: Color,
  ): View3dObject {
    const texture = this.createElevatorCardTexture(elevatorNumber, effectColor);
    const topCard = model.addTopCard(
      {
        type: "View3dObject",
        texture,
        mode: View3dMode.Sprite,
        opacity: 1,
        sizeAttenuation: true,
      },
      [0, 0, 0],
    ) as View3dObject;
    topCard.scale = [14, 7.2, 1];
    topCard.material.depthWrite = false;
    topCard.material.depthTest = false;
    topCard.material.fog = false;
    topCard.material.toneMapped = false;
    topCard.material.transparent = true;
    topCard.textureObj.renderOrder = 1000;
    topCard.enterExitEventActive = false;
    topCard.clickEventActive = false;
    topCard.visible = false;
    return topCard;
  }

  private createElevatorCardTexture(
    elevatorNumber: number,
    effectColor: Color,
  ): Texture {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 256;

    const ctx = canvas.getContext("2d");
    if (ctx) {
      const mainColor = `#${effectColor.getHexString()}`;
      this.drawRoundedRect(ctx, 12, 16, 488, 224, 20);
      ctx.fillStyle = "rgba(9, 20, 42, 0.85)";
      ctx.fill();
      ctx.lineWidth = 6;
      ctx.strokeStyle = mainColor;
      ctx.stroke();

      ctx.fillStyle = mainColor;
      ctx.font = "bold 52px 'Microsoft YaHei', sans-serif";
      ctx.fillText(`电梯 ${elevatorNumber}`, 40, 108);

      ctx.fillStyle = "rgba(230, 241, 255, 0.9)";
      ctx.font = "bold 34px 'Microsoft YaHei', sans-serif";
      ctx.fillText("运行中", 40, 176);
    }

    const texture = new CanvasTexture(canvas);
    texture.needsUpdate = true;
    return texture;
  }

  private drawRoundedRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    width: number,
    height: number,
    radius: number,
  ): void {
    const r = Math.max(0, Math.min(radius, width / 2, height / 2));
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + width - r, y);
    ctx.arcTo(x + width, y, x + width, y + r, r);
    ctx.lineTo(x + width, y + height - r);
    ctx.arcTo(x + width, y + height, x + width - r, y + height, r);
    ctx.lineTo(x + r, y + height);
    ctx.arcTo(x, y + height, x, y + height - r, r);
    ctx.lineTo(x, y + r);
    ctx.arcTo(x, y, x + r, y, r);
    ctx.closePath();
  }

  private resolveElevatorTextureName(
    model: ModelObject,
    elevatorIndex: number,
  ): string {
    const entityId = `${model.id ?? ""}`;
    if (/^dianTi_\d+$/i.test(entityId)) {
      return entityId.replace(/^dianti_/i, "dianTi_");
    }
    if (/^dianti_\d+$/i.test(entityId)) {
      return entityId.replace(/^dianti_/i, "dianTi_");
    }
    const json = model.toJson() as { id?: string };
    const jsonId = `${json.id ?? ""}`;
    if (/^dianTi_\d+$/i.test(jsonId) || /^dianti_\d+$/i.test(jsonId)) {
      return jsonId.replace(/^dianti_/i, "dianTi_");
    }
    const fallbackIndex = (elevatorIndex % 4) + 1;
    return `dianTi_${fallbackIndex}`;
  }

  private resolveElevatorEffectColor(textureName: string): Color {
    return textureName === "dianTi_2" || textureName === "dianTi_3"
      ? new Color("#ff7474")
      : new Color("#77b6ff");
  }

  private setElevatorModelsVisible(visible: boolean): void {
    this.ensureElevatorResources();
    for (const model of this.elevatorModels) {
      model.visible = visible;
    }
    for (const state of this.elevatorMotionStates) {
      if (!state.topCard) {
        continue;
      }
      state.topCard.visible = visible;
      if (visible) {
        this.syncElevatorTopCard(state);
      }
    }
  }

  // 电梯高亮：发光、加色混合、线框，尽量贴近 eco-easyThreeDemo 视觉。
  private applyElevatorVisualEffects(): void {
    const visitedMaterials = new Set<MeshStandardMaterial>();
    for (const state of this.elevatorMotionStates) {
      const model = state.model;
      model.gltfModel.showWireframes(true, state.wireframeMaterial);
      model.scale = [2, 1, 2];
      this.app.glowManager.add(model.root);
      const style =
        model.getComponent(EntityStyleComponent) ??
        model.addComponent(EntityStyleComponent);
      style.color = `#${state.effectColor.getHexString()}`;

      model.root.traverse((obj) => {
        if (!(obj instanceof Mesh)) {
          return;
        }
        const materials = getObjectMaterials(obj);
        for (const material of materials) {
          if (!(material instanceof MeshStandardMaterial)) {
            continue;
          }
          if (visitedMaterials.has(material)) {
            continue;
          }
          visitedMaterials.add(material);
          this.captureElevatorMaterialSnapshot(material);
          material.color.copy(state.effectColor);
          material.emissive.copy(state.effectColor);
          material.emissiveIntensity = 1.8;
          material.blending = NormalBlending;
          // 保持颜色稳定，同时避免透明叠加在斜角造成“发虚”。
          material.roughness = 1;
          material.metalness = 0;
          material.toneMapped = false;
          material.fog = false;
          material.depthWrite = true;
          material.depthTest = true;
          material.transparent = false;
          material.opacity = 1;
          material.needsUpdate = true;
        }
      });
      this.syncElevatorTopCard(state);
    }
  }

  private restoreElevatorVisualEffects(): void {
    for (const model of this.elevatorModels) {
      model.gltfModel.showWireframes(false);
      this.app.glowManager.remove(model.root);
    }
    for (const state of this.elevatorMotionStates) {
      if (!state.topCard) {
        continue;
      }
      state.topCard.visible = false;
    }
  }

  private syncElevatorTopCard(state: ElevatorMotionState): void {
    if (!state.topCard || !state.model.visible) {
      if (state.topCard) {
        state.topCard.visible = false;
      }
      return;
    }
    const worldPosition = state.cabin.getWorldPosition(this.elevatorWorldPosition);
    state.topCard.position = [
      worldPosition.x + state.topCardOffset.x,
      worldPosition.y + state.topCardOffset.y,
      worldPosition.z + state.topCardOffset.z,
    ];
    state.topCard.visible = true;
  }

  private ensureElevatorMotionUpdate(): void {
    if (this.elevatorMotionUpdate) {
      return;
    }
    this.elevatorMotionUpdate = (deltaTime: number) => {
      this.updateElevatorMotion(deltaTime);
    };
    this.app.updateManager.addUpdate(this.elevatorMotionUpdate);
  }

  private removeElevatorMotionUpdate(): void {
    if (!this.elevatorMotionUpdate) {
      return;
    }
    this.app.updateManager.removeUpdate(this.elevatorMotionUpdate);
    this.elevatorMotionUpdate = null;
    for (const state of this.elevatorMotionStates) {
      state.moving = false;
      state.elapsed = 0;
      state.duration = 0;
      state.waitTime = 0.5;
    }
  }

  // 电梯运动：按固定楼层序列循环，轨迹和 eco-easyThreeDemo 保持一致。
  private updateElevatorMotion(deltaTime: number): void {
    if (!this.elevatorEffectActive) {
      return;
    }

    for (const state of this.elevatorMotionStates) {
      if (!state.model.visible) {
        if (state.topCard) {
          state.topCard.visible = false;
        }
        continue;
      }

      if (state.moving) {
        state.elapsed += deltaTime;
        const progress =
          state.duration <= 0 ? 1 : Math.min(1, state.elapsed / state.duration);
        state.cabin.position.y =
          state.fromY + (state.toY - state.fromY) * progress;
        state.cabin.updateWorldMatrix(true, true);
        if (progress >= 1) {
          state.moving = false;
          state.waitTime = 0.5;
        }
      } else {
        state.waitTime -= deltaTime;
        if (state.waitTime <= 0) {
          if (state.routeIndex >= state.route.length) {
            state.routeIndex = 0;
          }
          const floor = state.route[state.routeIndex] ?? 1;
          state.routeIndex += 1;
          this.startElevatorMove(state, floor);
        }
      }
      this.syncElevatorTopCard(state);
    }
  }

  private startElevatorMove(state: ElevatorMotionState, floor: number): void {
    const clampedFloor = Math.max(
      1,
      Math.min(state.floorCount, Number.isFinite(floor) ? Math.round(floor) : 1),
    );
    state.fromY = state.cabin.position.y;
    state.toY = state.bottomY + state.floorHeight * (clampedFloor - 1);
    state.duration = Math.max(Math.abs(state.fromY - state.toY) * 0.01, 0.05);
    state.elapsed = 0;
    state.moving = true;
  }

  // 电梯模式风格：主建筑线框+透明，其他非关键模型灰化，地面调灰。
  private applyElevatorModeStyle(): void {
    this.restoreElevatorModeStyle();
    const visitedMaterials = new Set<MeshStandardMaterial>();
    const visitedGroundMaterials = new Set<MeshStandardMaterial>();

    const allModels = this.getAllModelObjects();
    for (const model of allModels) {
      const modelId = getModelResourceId(model);
      const isMainBuilding = this.isMainBuildingModelId(modelId);
      const isOuterBuilding = this.isOuterBuildingModelId(modelId);
      const isGround = this.isCampusGroundModelId(modelId);
      const isElevator = this.isElevatorModel(model);

      if (isMainBuilding) {
        const interactiveEntity = model as InteractiveEntity;
        this.elevatorInteractionSnapshots.push({
          entity: interactiveEntity,
          enterExitEventActive: interactiveEntity.enterExitEventActive,
          clickEventActive: interactiveEntity.clickEventActive,
        });
        interactiveEntity.enterExitEventActive = false;
        interactiveEntity.clickEventActive = false;
        // 对齐 eco-easyThreeDemo：主建筑线框使用 gltfModel.showWireframes + 浅蓝线材质。
        model.gltfModel.showWireframes(true, MAIN_BUILDING_WIREFRAME_MATERIAL);

        model.root.traverse((obj) => {
          if (!(obj instanceof Mesh)) {
            return;
          }
          const materials = getObjectMaterials(obj);
          for (const material of materials) {
            if (!(material instanceof MeshStandardMaterial)) {
              continue;
            }
            if (!visitedMaterials.has(material)) {
              visitedMaterials.add(material);
              this.captureElevatorMaterialSnapshot(material);
            }
            material.transparent = true;
            material.opacity = 0.1;
            // 不用 mesh.wireframe，避免遮挡电梯发光；线框由 showWireframes 单独渲染。
            material.wireframe = false;
            material.color.set("#405062");
            material.emissive.set("#000000");
            material.emissiveIntensity = 0;
            material.needsUpdate = true;
          }
        });
        continue;
      }

      if (isGround) {
        model.root.traverse((obj) => {
          if (!(obj instanceof Mesh)) {
            return;
          }
          const materials = getObjectMaterials(obj);
          for (const material of materials) {
            if (!(material instanceof MeshStandardMaterial)) {
              continue;
            }
            if (visitedGroundMaterials.has(material)) {
              continue;
            }
            visitedGroundMaterials.add(material);
            this.elevatorGroundSnapshots.push({
              material,
              color: material.color.clone(),
            });
            material.color.set("#89898f");
            material.needsUpdate = true;
          }
        });
        continue;
      }

      if (isOuterBuilding || isElevator) {
        continue;
      }

      model.root.traverse((obj) => {
        if (!(obj instanceof Mesh)) {
          return;
        }
        const materials = getObjectMaterials(obj);
        for (const material of materials) {
          if (!(material instanceof MeshStandardMaterial)) {
            continue;
          }
          if (!visitedMaterials.has(material)) {
            visitedMaterials.add(material);
            this.captureElevatorMaterialSnapshot(material);
          }
          material.color.set("#5d5d5d");
          material.needsUpdate = true;
        }
      });
    }
  }

  private restoreElevatorModeStyle(): void {
    // 主建筑线框恢复：和 eco-easyThreeDemo 的 showWireframes(false) 行为一致。
    for (const model of this.getAllModelObjects()) {
      const modelId = getModelResourceId(model);
      if (this.isMainBuildingModelId(modelId)) {
        model.gltfModel.showWireframes(false);
      }
    }

    for (const snapshot of this.elevatorMaterialSnapshots) {
      const material = snapshot.material;
      material.color.copy(snapshot.color);
      material.emissive.copy(snapshot.emissive);
      material.opacity = snapshot.opacity;
      material.transparent = snapshot.transparent;
      material.wireframe = snapshot.wireframe;
      material.roughness = snapshot.roughness;
      material.metalness = snapshot.metalness;
      material.emissiveIntensity = snapshot.emissiveIntensity;
      material.blending = snapshot.blending;
      material.toneMapped = snapshot.toneMapped;
      material.fog = snapshot.fog;
      material.depthWrite = snapshot.depthWrite;
      material.depthTest = snapshot.depthTest;
      material.needsUpdate = true;
    }
    this.elevatorMaterialSnapshots.length = 0;

    for (const snapshot of this.elevatorGroundSnapshots) {
      snapshot.material.color.copy(snapshot.color);
      snapshot.material.needsUpdate = true;
    }
    this.elevatorGroundSnapshots.length = 0;

    for (const snapshot of this.elevatorInteractionSnapshots) {
      snapshot.entity.enterExitEventActive = snapshot.enterExitEventActive;
      snapshot.entity.clickEventActive = snapshot.clickEventActive;
    }
    this.elevatorInteractionSnapshots.length = 0;
  }

  private captureElevatorMaterialSnapshot(material: MeshStandardMaterial): void {
    const alreadySnapshotted = this.elevatorMaterialSnapshots.some(
      (item) => item.material === material,
    );
    if (alreadySnapshotted) {
      return;
    }
    this.elevatorMaterialSnapshots.push(this.snapshotMeshStandardMaterial(material));
  }

  private snapshotMeshStandardMaterial(
    material: MeshStandardMaterial,
  ): ElevatorMaterialSnapshot {
    return {
      material,
      color: material.color.clone(),
      emissive: material.emissive.clone(),
      opacity: material.opacity,
      transparent: material.transparent,
      wireframe: material.wireframe,
      roughness: material.roughness,
      metalness: material.metalness,
      emissiveIntensity: material.emissiveIntensity,
      blending: material.blending,
      toneMapped: material.toneMapped,
      fog: material.fog,
      depthWrite: material.depthWrite,
      depthTest: material.depthTest,
    };
  }

  // 调整阴影展示范围（依赖 easy-three 内部私有方法）。
  private updateShadowShowArea(): void {
    const lightManager = this.app.lightManager as unknown as {
      _updateShowArea?: (min: number[], max: number[]) => void;
    };
    if (typeof lightManager._updateShowArea !== "function") {
      return;
    }
    lightManager._updateShowArea([-100, -2, -100], [80, 50, 120]);
  }

  // 给模型追加标签（已存在则不重复添加）。
  private appendTag(entity: ModelObject, tag: string): void {
    if (!Array.isArray(entity.tags)) {
      return;
    }
    if (!entity.tags.includes(tag)) {
      entity.tags.push(tag);
    }
  }

  // 获取场景中所有 ModelObject。
  private getAllModelObjects(): ModelObject[] {
    return this.app.queryManager
      .getAllEntity()
      .filter((entity): entity is ModelObject => entity instanceof ModelObject);
  }

  // 懒加载路灯光晕贴图。
  private getHaloGradientTexture(): Texture {
    if (this.haloGradientTexture) {
      return this.haloGradientTexture;
    }
    this.haloGradientTexture = new TextureLoader().load(
      "/assets/dynamicTexture/jianBian.png",
    );
    return this.haloGradientTexture;
  }

  // 各类模型 ID 判断辅助方法。
  private isMainBuildingModelId(modelId: string | null): boolean {
    return matchesModelId(modelId, MAIN_BUILDING_MODEL_IDS);
  }

  private isOuterBuildingModelId(modelId: string | null): boolean {
    return matchesModelId(modelId, OUTER_BUILDING_MODEL_IDS);
  }

  private isCampusGroundModelId(modelId: string | null): boolean {
    return matchesModelId(modelId, CAMPUS_GROUND_MODEL_IDS);
  }

  private isLampModelId(modelId: string | null): boolean {
    return matchesModelId(modelId, LAMP_MODEL_IDS);
  }

  private isElevatorModelId(modelId: string | null): boolean {
    return matchesModelId(modelId, ELEVATOR_MODEL_IDS);
  }

  // 电梯识别规则：优先模型 ID，再使用实体 id/name/userData 兜底。
  private isElevatorModel(model: ModelObject): boolean {
    const modelId = getModelResourceId(model);
    if (this.isElevatorModelId(modelId)) {
      return true;
    }

    const json = model.toJson() as {
      id?: string;
      name?: string;
      userData?: {
        twinType?: unknown;
      };
    };
    const entityId = `${json.id ?? model.id ?? ""}`.toLowerCase();
    if (entityId.startsWith("dianti")) {
      return true;
    }

    const entityName = `${json.name ?? model.name ?? ""}`.toLowerCase();
    if (entityName.includes("电梯") || entityName.includes("elevator")) {
      return true;
    }

    const twinType = `${json.userData?.twinType ?? ""}`.toLowerCase();
    return twinType === "电梯" || twinType === "elevator";
  }

  // 优先使用“树”标签；若标签不存在则按名称做启发式识别。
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

  // 为单个模型选择季节节点：
  // - 先做精确匹配（命中一个也接受）
  // - 再做模糊匹配（至少命中两个才接受，避免误识别）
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
    if (Object.keys(fuzzySeasonNodes).length < 2) {
      return null;
    }
    return fuzzySeasonNodes;
  }

  // 精确匹配：节点名与别名完全一致。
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

    for (const alias of aliases) {
      const node = root.getObjectByName(alias);
      if (node) {
        return node;
      }
    }
    return null;
  }

  // 模糊匹配：按“是否精确命中 + 可渲染后代数量”综合选最优节点。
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

  // 统计节点下 Mesh 数量，用于评估候选季节节点“内容量”。
  private countRenderableDescendants(root: Object3D): number {
    let count = 0;
    root.traverse((obj) => {
      if (obj instanceof Mesh) {
        count += 1;
      }
    });
    return count;
  }

  // 切换季节节点可见性：目标季节显示，其他季节隐藏。
  private applySeasonModelVisibility(season: SeasonType): void {
    for (const group of this.seasonModelGroups) {
      const targetNode = group.nodes[season] ?? null;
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

  // 恢复季节节点初始可见性（用于 reset）。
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

  // 判断某模型是否需要“春季补色”：
  // 若春夏节点材质集合完全相同，说明模型可能没做独立春季花色，需要运行时补色。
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

  // 树模型启发式识别：优先看模型名，其次遍历节点名。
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

  // 收集节点下所有带 color 属性的材质。
  private collectNodeColorMaterials(root: Object3D): Set<ColorMaterial> {
    const materials = new Set<ColorMaterial>();
    root.traverse((obj) => {
      if (!(obj instanceof Mesh)) {
        return;
      }
      const itemMaterials = getObjectMaterials(obj);
      for (const item of itemMaterials) {
        if (!item || !("color" in item)) {
          continue;
        }
        materials.add(item as ColorMaterial);
      }
    });
    return materials;
  }

  // 春季补色：将目标材质向粉色插值，模拟“开花”效果。
  // 实际颜色基于原始材质插值而非直接覆盖，避免材质细节丢失。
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

  // 恢复春季补色前的原始颜色。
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

}
