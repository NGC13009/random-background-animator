// coding = utf-8
// Arch   = manyArch
//
// @File name:       shader.frag
// @brief:           webGL计算的着色器，实现漂亮的视觉效果
// @attention:       None
// @Author:          wyb
// @History:         2025-12-09		Create

#ifdef GL_ES
precision highp float;
#endif

// --- 接收来自 CPU (JS) 的变量 ---
uniform vec2 u_resolution; // 画布尺寸
uniform float u_time;      // 时间

// 可配置
uniform float u_scale;      // 控制色块大小 (数值越小，色块越大)
uniform float u_density;    // 控制颜色分布面积 (数值越大，深色区域占比越多)
uniform float u_wetness;    // 控制湿润/模糊程度
uniform float u_speed;      // 控制流动速度
uniform float randomOffset; // 纸张粒度的随机种子
uniform sampler2D u_ramp;   // 颜色卡
uniform float kelidu;       // 纸张颗粒的大小
uniform float kelidu_amp;   // 纸张颗粒的大小

vec3 mod289(vec3 x) {
    return x - floor(x * (1.0 / 289.0)) * 289.0;
}
vec4 mod289(vec4 x) {
    return x - floor(x * (1.0 / 289.0)) * 289.0;
}
vec4 permute(vec4 x) {
    return mod289(((x * 34.0) + 1.0) * x);
}
vec4 taylorInvSqrt(vec4 r) {
    return 1.79284291400159 - 0.85373472095314 * r;
}

float snoise(vec3 v) {
    const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
    const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
    vec3 i = floor(v + dot(v, C.yyy));
    vec3 x0 = v - i + dot(i, C.xxx);
    vec3 g = step(x0.yzx, x0.xyz);
    vec3 l = 1.0 - g;
    vec3 i1 = min(g.xyz, l.zxy);
    vec3 i2 = max(g.xyz, l.zxy);
    vec3 x1 = x0 - i1 + C.xxx;
    vec3 x2 = x0 - i2 + C.yyy;
    vec3 x3 = x0 - D.yyy;
    i = mod289(i);
    vec4 p = permute(permute(permute(i.z + vec4(0.0, i1.z, i2.z, 1.0)) + i.y + vec4(0.0, i1.y, i2.y, 1.0)) + i.x + vec4(0.0, i1.x, i2.x, 1.0));
    float n_ = 0.142857142857;
    vec3 ns = n_ * D.wyz - D.xzx;
    vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
    vec4 x_ = floor(j * ns.z);
    vec4 y_ = floor(j - 7.0 * x_);
    vec4 x = x_ * ns.x + ns.yyyy;
    vec4 y = y_ * ns.x + ns.yyyy;
    vec4 h = 1.0 - abs(x) - abs(y);
    vec4 b0 = vec4(x.xy, y.xy);
    vec4 b1 = vec4(x.zw, y.zw);
    vec4 s0 = floor(b0) * 2.0 + 1.0;
    vec4 s1 = floor(b1) * 2.0 + 1.0;
    vec4 sh = -step(h, vec4(0.0));
    vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
    vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
    vec3 p0 = vec3(a0.xy, h.x);
    vec3 p1 = vec3(a0.zw, h.y);
    vec3 p2 = vec3(a1.xy, h.z);
    vec3 p3 = vec3(a1.zw, h.w);
    vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
    p0 *= norm.x;
    p1 *= norm.y;
    p2 *= norm.z;
    p3 *= norm.w;
    vec4 m = max(0.5 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
    m = m * m;
    return 105.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
}

// --- FBM (分形布朗运动) ---
// 叠加多层噪声以产生细节
float fbm1(vec3 p) {
    float value = 0.0;
    float amplitude = 0.5;
    for(int i = 0; i < 4; i++) {
        value += amplitude * snoise(p);
        p *= 2.0;
        amplitude *= 0.5;
    }
    return value;
}

// 但是我选择不叠加
float fbm(vec3 p) {
    float value = 0.4 * snoise(p);
    return value;
}

// 多个山各家算计各家的
vec3 computeLayer(vec2 uv, float flowTime, vec2 offset, int layerIndex, out float outDensity) {

    // 1. 形状噪声
    vec3 p = vec3(uv * u_scale + offset, flowTime);
    vec2 q = vec2(fbm(p), fbm(p + vec3(5.2, 1.3, 0.0)));
    vec2 r = vec2(fbm(p + vec3(q, 0.0) + vec3(1.7, 9.2, 0.0)), fbm(p + vec3(q, 0.0) + vec3(8.3, 2.8, 0.0)));
    float f = fbm(p + vec3(r, 0.0)) + u_density;
    outDensity = f;

    // 2. 颜色选择 (保持不变)
    vec3 colorBase = texture2D(u_ramp, vec2(0.0, 0.5)).rgb;
    float colorPos = (float(layerIndex) + 1.0) / 5.0;
    vec3 colorPeak = texture2D(u_ramp, vec2(colorPos, 0.5)).rgb;

    // 3. 计算独立的湿润蒙版 (Local Wet Mask)
    // 使用 offset + 一个很大的数，保证湿润区域和山峰形状不完全重合，
    // 同时也保证每座山的湿润区域不同。
    vec3 maskPos = vec3(uv * 1.5 + offset + vec2(100.0, 50.0), flowTime * 0.5);
    float localWetMask = snoise(maskPos);
    localWetMask = localWetMask * 0.5 + 0.5;

    // 4. 计算强度 (Intensity)
    float intensitySoft = smoothstep(0.0, 1.5, f); // 第二个参数越大则越柔和模糊

    // 硬边缘模式 (Sharp/Hard)
    float intensityHard = smoothstep(0.3, 0.32, f) * 0.4 + smoothstep(0.5, 0.52, f) * 0.4 + f * 0.2;
    intensityHard = clamp(intensityHard, 0.0, 1.0);

    // 5. 混合软硬
    // 使用每层独立的 localWetMask
    float mixFactor = smoothstep(0.2, 1.8 - u_wetness, localWetMask);
    float finalIntensity = mix(intensityHard, intensitySoft, mixFactor);

    return mix(colorBase, colorPeak, finalIntensity);
}

// 纸张颗粒 TODO 我感觉现在的布朗噪声并不像真实素描纸的效果，不过这个地方相对独立，可以慢慢升级
float keligan_gen(vec2 uv) {
    return snoise(vec3(uv * kelidu, randomOffset)) * kelidu_amp;
}

// maxpooling
void main() {
    vec2 uv = gl_FragCoord.xy / u_resolution.xy;
    uv.x *= u_resolution.x / u_resolution.y;
    float flowTime = u_time * u_speed * 0.05;

    // 默认背景色取色卡的最左端 (0.0)
    vec3 finalColor = texture2D(u_ramp, vec2(0.0, 0.5)).rgb;
    float maxDensity = -100.0;
    float edgeSoftness = 2.0 / u_resolution.y; // 按像素处理平滑

    for(int i = 0; i < 5; i++) {
        vec2 offset = vec2(float(i) * 12.3, float(i) * 7.7);
        float h; 

        // 调用层计算
        vec3 col = computeLayer(uv, flowTime, offset, i, h);

        float diff = h - maxDensity;
        float blendFactor = smoothstep(-edgeSoftness, edgeSoftness, diff);
        finalColor = mix(finalColor, col, blendFactor);
        maxDensity = max(maxDensity, h);
    }

    float grain = keligan_gen(uv);
    finalColor += grain;
    finalColor = pow(finalColor, vec3(0.9));

    gl_FragColor = vec4(finalColor, 1.0);
}

// // avgpooling
// void main() {
//     vec2 uv = gl_FragCoord.xy / u_resolution.xy;
//     uv.x *= u_resolution.x / u_resolution.y;
//     float flowTime = u_time * u_speed * 0.05;

//     // 累加颜色
//     vec3 sumColor = vec3(0.0);

//     for(int i = 0; i < 5; i++) {
//         vec2 offset = vec2(float(i) * 12.3, float(i) * 7.7);
//         float h; 

//         // 调用层计算
//         vec3 col = computeLayer(uv, flowTime, offset, i, h);

//         sumColor += col;
//     }

//     vec3 finalColor = sumColor / 5.0;

//     float grain = keligan_gen(uv);
//     finalColor += grain;
//     finalColor = pow(finalColor, vec3(0.9));

//     gl_FragColor = vec4(finalColor, 1.0);
// }