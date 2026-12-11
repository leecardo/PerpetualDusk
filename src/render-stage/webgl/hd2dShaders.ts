/**
 * PerpetualDusk HD-2D WebGL Post-Processing Shaders
 * - Radial Shockwave Chromatic Refraction
 * - 12-Tap Poisson Optical Tilt-Shift Bokeh Depth-of-Field
 * - Dynamic Emissive HDR Bloom + ACES Filmic Tone-Mapping
 * - Grim Cult Cold-Iron Desaturation & 35mm Film Grain
 */

export const HD2D_QUAD_VERT_GLSL = `
              attribute vec2 aPos;
              varying vec2 vUv;
              void main() {
                vUv = vec2(aPos.x * 0.5 + 0.5, 0.5 - aPos.y * 0.5);
                gl_Position = vec4(aPos, 0.0, 1.0);
              }
`;

export const HD2D_COMPOSITE_FRAG_GLSL = `
              precision highp float;
              varying vec2 vUv;
              uniform sampler2D uScene;
              uniform sampler2D uEmissive;
              uniform vec2 uTexel;
              uniform float uTime;
              uniform float uGrimMode;
              uniform vec2 uLightOrigin;
              uniform vec4 uShock;

              vec3 acesFilm(vec3 x) {
                float a = 2.51;
                float b = 0.03;
                float c = 2.43;
                float d = 0.59;
                float e = 0.14;
                return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
              }

              float hash12(vec2 p) {
                vec3 p3 = fract(vec3(p.xyx) * 0.1031);
                p3 += dot(p3, p3.yzx + 33.33);
                return fract((p3.x + p3.y) * p3.z);
              }

              void main() {
                vec2 uv = vUv;
                float aspect = uTexel.y / max(0.00001, uTexel.x);

                // 1. 屏幕空间冲击波径向折射与微色散 (Screen-Space Radial Shockwave Refraction)
                float chroma = 0.0;
                if (uShock.w > 0.001) {
                  vec2 dVec = uv - uShock.xy;
                  dVec.x *= aspect;
                  float dist = length(dVec);
                  float band = exp(-pow((dist - uShock.z) * 26.0, 2.0));
                  float wave = sin((dist - uShock.z) * 58.0) * band * uShock.w;
                  vec2 dir = normalize(dVec + vec2(0.0001));
                  uv += vec2(dir.x / aspect, dir.y) * wave * 0.022;
                  chroma = band * uShock.w * 0.0065;
                }
                uv = clamp(uv, vec2(0.001), vec2(0.999));

                // 2. 12-Tap 泊松圆盘光学移轴散景景深 (Octopath Tilt-Shift Optical Bokeh DoF)
                float farBlur = smoothstep(0.31, 0.02, uv.y);
                float nearBlur = smoothstep(0.87, 0.995, uv.y);
                float coc = max(farBlur * 3.2, nearBlur * 2.8);

                vec3 sceneCol = texture2D(uScene, uv).rgb;
                if (chroma > 0.0002) {
                  sceneCol.r = texture2D(uScene, clamp(uv + vec2(chroma, 0.0), 0.001, 0.999)).r;
                  sceneCol.b = texture2D(uScene, clamp(uv - vec2(chroma, 0.0), 0.001, 0.999)).b;
                }

                if (coc > 0.08) {
                  vec3 acc = sceneCol * 1.35;
                  float wSum = 1.35;
                  for (int i = 0; i < 12; i++) {
                    float fi = float(i);
                    float ang = fi * 2.3999632;
                    float rad = sqrt((fi + 0.5) / 12.0) * coc;
                    vec2 off = vec2(cos(ang), sin(ang)) * uTexel * rad;
                    vec3 s = texture2D(uScene, clamp(uv + off, 0.001, 0.999)).rgb;
                    float luma = dot(s, vec3(0.299, 0.587, 0.114));
                    float bw = 1.0 + smoothstep(0.55, 0.95, luma) * 1.45;
                    acc += s * bw;
                    wSum += bw;
                  }
                  sceneCol = acc / wSum;
                }

                // 转入线性光照空间做物理级 HDR 合成
                vec3 linScene = pow(max(sceneCol, vec3(0.0)), vec3(2.15));

                // 3. 多尺度线性空间 GPU HDR 辉光溢出 (高反差电浆/刀锋白炽锐利，柔和环境光晕绝不过曝糊脸)
                vec3 emCore = pow(max(texture2D(uEmissive, uv).rgb, vec3(0.0)), vec3(1.85));
                vec3 emTight = vec3(0.0);
                vec3 emWide = vec3(0.0);
                for (int i = 0; i < 10; i++) {
                  float fi = float(i);
                  float ang = fi * 2.3999632 + 0.35;
                  vec2 dir = vec2(cos(ang), sin(ang));
                  vec3 sT = pow(max(texture2D(uEmissive, clamp(uv + dir * uTexel * (2.5 + mod(fi, 2.0) * 1.6), 0.001, 0.999)).rgb, vec3(0.0)), vec3(1.75));
                  vec3 sW = pow(max(texture2D(uEmissive, clamp(uv + dir * uTexel * (8.0 + fi * 1.55), 0.001, 0.999)).rgb, vec3(0.0)), vec3(1.65));
                  emTight += sT;
                  emWide  += sW;
                }
                emTight *= 0.10;
                emWide  *= 0.10;

                // 4. 静态建筑穹顶微弱丁达尔冷光束（严格隔离 uEmissive，确保施法绝不引发全屏天空频闪！）
                vec2 rayDelta = (uLightOrigin - uv) * 0.055;
                vec2 rUv = uv;
                float shaft = 0.0;
                float decay = 1.0;
                for (int i = 0; i < 6; i++) {
                  rUv = clamp(rUv + rayDelta, 0.001, 0.999);
                  vec3 rs = texture2D(uScene, rUv).rgb;
                  float skyLum = smoothstep(0.42, 0.86, dot(rs, vec3(0.3, 0.5, 0.2))) * (1.0 - smoothstep(0.0, 0.36, rUv.y));
                  shaft += skyLum * decay;
                  decay *= 0.80;
                }
                vec3 godRayCol = mix(vec3(0.18, 0.15, 0.11), vec3(0.11, 0.14, 0.19), uGrimMode) * (shaft * 0.09);

                // 合成线性 HDR 总辐射度
                vec3 hdrLinear = linScene * 1.06 + godRayCol + emCore * 1.18 + emTight * 0.96 + emWide * 0.72;

                // 5. 冷峻邪典暗部冷铁洗色与 ACES Filmic 电影级高反差色调映射
                if (uGrimMode > 0.5) {
                  float lum = dot(hdrLinear, vec3(0.2126, 0.7152, 0.0722));
                  hdrLinear = mix(vec3(lum), hdrLinear, 0.82);
                  // 暗部注入冷青铁色，高光保留冷银与烈焰反差
                  vec3 shadowTint = vec3(0.84, 0.92, 1.08);
                  vec3 hiTint = vec3(1.03, 0.99, 0.94);
                  hdrLinear *= mix(shadowTint, hiTint, clamp(lum * 1.8, 0.0, 1.0));
                  hdrLinear *= 1.06;
                } else {
                  hdrLinear *= 1.12;
                }

                vec3 mapped = acesFilm(hdrLinear);
                vec3 outSrgb = pow(mapped, vec3(1.0 / 2.2));

                // 6. 光学暗角与细腻 35mm 银盐胶片颗粒（彻底消除页游数码塑料平滑感）
                vec2 vigUv = (vUv - vec2(0.5, 0.52)) * vec2(1.12, 1.32);
                float vig = clamp(1.0 - dot(vigUv, vigUv) * (uGrimMode > 0.5 ? 0.62 : 0.44), 0.24, 1.0);
                outSrgb *= vig;

                float grain = (hash12(gl_FragCoord.xy + fract(uTime) * 97.0) - 0.5) * (uGrimMode > 0.5 ? 0.032 : 0.018);
                outSrgb = clamp(outSrgb + grain, 0.0, 1.0);

                gl_FragColor = vec4(outSrgb, 1.0);
              }
`;
