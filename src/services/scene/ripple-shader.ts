// 注入到 fragmentShader 中的“头部片段”：
// - 定义开关/时间等 uniform
// - 提供 hash 与 ripple 计算函数
// - 重写 void main() 入口前置逻辑
export const SUMMER_RIPPLE_SHADER_HEADER = `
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
            `;

// 替换 three 内置 #include <map_fragment> 的片段：
// 开启时把原始贴图与动态涟漪贴图采样混合，关闭时回退原始采样。
export const SUMMER_RIPPLE_MAP_FRAGMENT = `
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
          `;
