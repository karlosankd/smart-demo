import type { ModelObject } from "easy-three";
import type { Material, Object3D } from "three";

// 从 ModelObject 的序列化参数中提取模型资源 ID。
// 返回 string 便于后续做 includes 匹配。
export const getModelResourceId = (entity: ModelObject): string | null => {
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
};

// 判断模型 ID 是否命中目标集合。
// 兼容“完整相等”与“包含关系”（有些资源 ID 在运行时会被拼接前后缀）。
export const matchesModelId = (
  modelId: string | null,
  targets: Set<string>,
): boolean => {
  if (!modelId) {
    return false;
  }
  for (const target of targets) {
    if (modelId === target || modelId.includes(target)) {
      return true;
    }
  }
  return false;
};

// 读取 Object3D 上的 material 字段（可能是单材质或材质数组）。
export const getObjectMaterial = (
  obj: Object3D,
): Material | Material[] | null => {
  const item = obj as Object3D & { material?: Material | Material[] };
  return item.material ?? null;
};

// 将材质统一转换为数组，简化调用方遍历逻辑。
export const getObjectMaterials = (obj: Object3D): Material[] => {
  const material = getObjectMaterial(obj);
  if (!material) {
    return [];
  }
  return Array.isArray(material) ? material : [material];
};
