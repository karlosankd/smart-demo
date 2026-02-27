<template>
  <div class="home">
    <div id="div3d"></div>
    <div class="season-panel">
      <button
        v-for="item in seasonButtons"
        :key="item.value"
        class="season-btn"
        :class="{ active: currentSeason === item.value }"
        @click="applySeason(item.value)"
      >
        {{ item.label }}
      </button>
    </div>
    <div class="day-night-panel">
      <button
        v-for="item in dayNightButtons"
        :key="item.value"
        class="day-night-btn"
        :class="{ active: currentDayNight === item.value }"
        @click="applyDayNight(item.value)"
      >
        {{ item.label }}
      </button>
    </div>
    <div class="elevator-panel">
      <button
        class="elevator-btn"
        :class="{ active: elevatorActive }"
        @click="toggleElevator"
      >
        电梯
      </button>
    </div>
    <div class="debug-panel">
      <button class="debug-btn" @click="test">路灯调试</button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from "vue";
import { ModelObject, type EasyThreeApp } from "easy-three";
import {
  clearSceneController,
  initEasyThreeScene,
  type DayNightMode,
  type SeasonType,
  useSceneController,
} from "@/services/scene";

let app: EasyThreeApp | null = null;
let unmounted = false;
const currentSeason = ref<SeasonType | null>(null);
const currentDayNight = ref<DayNightMode>("day");
const elevatorActive = ref(false);

const seasonButtons: Array<{ label: string; value: SeasonType }> = [
  { label: "春", value: "spring" },
  { label: "夏", value: "summer" },
  { label: "秋", value: "autumn" },
  { label: "冬", value: "winter" },
];
const dayNightButtons: Array<{ label: string; value: DayNightMode }> = [
  { label: "白天", value: "day" },
  { label: "黑天", value: "night" },
];

const applySeason = (season: SeasonType) => {
  if (!app) {
    return;
  }
  useSceneController().switchSeason(season);
  currentSeason.value = season;
};

const applyDayNight = (mode: DayNightMode) => {
  if (!app) {
    return;
  }
  useSceneController().switchDayNight(mode);
  currentDayNight.value = mode;
};

const onSceneLoadComplete = (createdApp: EasyThreeApp) => {
  app = createdApp;
  const sceneController = useSceneController();
  const seasonModelCount = sceneController.refreshSeasonModelGroups();
  console.log(`[Season] 已识别四季模型组数量: ${seasonModelCount}`);
  const treeSwayTargetCount = sceneController.enableTreeSway();
  console.log(`[TreeSway] 已启用摆动节点数量: ${treeSwayTargetCount}`);
  // 启用调试：点击模型后在控制台打印模型信息（含 $model）
  sceneController.enableModelClickDebugLog();
  sceneController.setElevatorEffectActive(false);
  elevatorActive.value = sceneController.isElevatorEffectActive();
  applyDayNight("day");
  applySeason("spring");
};

onMounted(() => {
  initEasyThreeScene({
    onLoadComplete: onSceneLoadComplete,
    // 使用 theme_01 原始主题（含配色、地面效果、粒子）
    themeId: "/theme/theme_01/1/index.json",
  })
    .then((createdApp) => {
      app = createdApp;
      if (unmounted) {
        app.unifyInterface.destroyApp();
        app = null;
      }
    })
    .catch((error) => {
      console.error("场景初始化失败：", error);
    });
});

onBeforeUnmount(() => {
  unmounted = true;
  if (app) {
    app.unifyInterface.destroyApp();
    app = null;
  }
  clearSceneController();
});

const toggleElevator = () => {
  if (!app) {
    return;
  }
  elevatorActive.value = useSceneController().toggleElevatorEffect();
};

const test = () => {
  if (!app) {
    return;
  }
  const lampModelIds = ["1827903515573186560"];
  const allEntity = app.queryManager.getAllEntity();
  const lampModels = allEntity.filter((item) => {
    if (!(item instanceof ModelObject)) {
      return false;
    }
    const json = item.toJson() as { param?: { $model?: string | number } };
    const modelId = `${json.param?.$model ?? ""}`;
    return lampModelIds.some((id) => modelId.includes(id));
  }) as ModelObject[];

  console.log(`[LampDebug] 命中路灯模型数量: ${lampModels.length}`);
  lampModels.forEach((model, index) => {
    console.log(`[LampDebug#${index + 1}]`, model);
    const halo = model.gltfModel.scene.getObjectByName("halo");
    if (halo) {
      console.log(`[LampDebug#${index + 1}] 找到 halo 子对象:`, halo);
      // 示例调试操作：切换 halo 可见性
      halo.visible = !halo.visible;
    } else {
      console.warn(`[LampDebug#${index + 1}] 未找到 halo 子对象`);
    }
  });
};
</script>

<style scoped>
.home {
  width: 100%;
  height: 100%;
  position: relative;
}

#div3d {
  width: 100%;
  height: 100%;
  position: relative;
}

.season-panel {
  position: absolute;
  top: 16px;
  right: 16px;
  display: flex;
  gap: 8px;
  z-index: 10;
}

.day-night-panel {
  position: absolute;
  top: 64px;
  right: 16px;
  display: flex;
  gap: 8px;
  z-index: 10;
}

.elevator-panel {
  position: absolute;
  top: 112px;
  right: 16px;
  z-index: 10;
}

.debug-panel {
  position: absolute;
  top: 160px;
  right: 16px;
  z-index: 10;
}

.season-btn {
  border: none;
  padding: 8px 12px;
  background: rgba(17, 25, 40, 0.75);
  color: #fff;
  border-radius: 6px;
  cursor: pointer;
}

.day-night-btn {
  border: none;
  padding: 8px 12px;
  background: rgba(17, 25, 40, 0.75);
  color: #fff;
  border-radius: 6px;
  cursor: pointer;
}

.elevator-btn {
  border: none;
  padding: 8px 12px;
  background: rgba(17, 25, 40, 0.75);
  color: #fff;
  border-radius: 6px;
  cursor: pointer;
}

.elevator-btn.active {
  background: #2b7bda;
}

.season-btn.active {
  background: #1f8f66;
}

.season-btn.reset {
  background: rgba(128, 128, 128, 0.9);
}

.day-night-btn.active {
  background: #2b7bda;
}

.debug-btn {
  border: 1px solid rgba(255, 180, 90, 0.55);
  padding: 8px 12px;
  background: rgba(52, 34, 12, 0.85);
  color: #ffd596;
  border-radius: 6px;
  cursor: pointer;
}

.debug-btn:hover {
  background: rgba(78, 50, 16, 0.9);
}
</style>
