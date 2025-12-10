// 获取 Canvas 元素
const canvas = document.getElementById('glcanvas');
const gl = canvas.getContext('webgl');

// UI 控件元素
const scaleInput = document.getElementById('scale');
const densityInput = document.getElementById('density');
const wetnessInput = document.getElementById('wetness');
const speedInput = document.getElementById('speed');
const keliduInput = document.getElementById('kelidu');
const kelidu_amp = document.getElementById('kelidu_amp');
const randomOffset = Math.random() * 1800000;
let paletteTexture;

// 存储 Uniform 位置
let locations = {};
let updateColorsexistingToast = null;

function showToast(message) {
    if (updateColorsexistingToast) {
        updateColorsexistingToast.remove();
    }
    const toast = document.createElement('div');
    toast.textContent = message;

    toast.style.position = 'fixed';
    document.body.appendChild(toast);

    toast.style.right = '80px';
    toast.style.top = '720px';

    toast.style.padding = '8px 16px';
    toast.style.background = 'rgba(239, 239, 239, 0.6)';
    toast.style.color = 'black';
    toast.style.borderRadius = '8px';
    toast.style.border = '1px solid #ccc';
    toast.style.backdropFilter = 'blur(8px)';
    toast.style.boxShadow = '0 4px 6px rgba(0, 0, 0, 0.1)';
    toast.style.color = '#333';
    toast.style.justifyContent = 'space-between';
    toast.style.zIndex = '1000';
    toast.style.fontSize = '15px';
    toast.style.pointerEvents = 'none';
    toast.style.transition = 'opacity 200ms ease';
    toast.style.opacity = '0';

    updateColorsexistingToast = toast;

    document.activeElement.blur();

    setTimeout(() => {
        toast.style.opacity = '1';
    }, 50);

    setTimeout(() => {
        toast.style.transition = 'opacity 500ms ease';
        toast.style.opacity = '0';
        setTimeout(() => {
            if (toast.parentNode) {
                toast.parentNode.removeChild(toast);
            }
        }, 550);
    }, 3000);
}

let updateColorsfirst = 0;

// 计算颜色
function updateColors() {
    if (updateColorsfirst >= 2) { showToast(`limitless 印象派水彩设定: 设置成功`); } // 第一次init，第二次cookie，第三次才会是用户触发的
    updateColorsfirst += 1;
    const text = document.getElementById('colorInput').value;
    const lines = text.split('\n').map(l => {
        // Remove comments and trim
        let trimmedLine = l.split('//')[0].trim();
        // Ignore empty lines
        return trimmedLine.length > 0 ? trimmedLine : null;
    }).filter(l => l !== null);

    // 如果没有输入，给个默认黑白
    const colors = lines.length > 1 ? lines : ['#f1eccc', '#66808c',];

    // 1. 创建一个临时的 Canvas 用于生成渐变数据
    const width = 256; // 渐变条的分辨率
    const height = 1;
    const canvas2d = document.createElement('canvas');
    canvas2d.width = width;
    canvas2d.height = height;
    const ctx = canvas2d.getContext('2d');

    // 2. 创建线性渐变
    const gradient = ctx.createLinearGradient(0, 0, width, 0);

    // 3. 均匀分布颜色节点
    // 例如有3个颜色，位置分别是 0.0, 0.5, 1.0
    colors.forEach((color, index) => {
        // 简单的错误处理，防止非法颜色代码报错
        try {
            let pos = index / (colors.length - 1);
            if (colors.length === 1) pos = 0; // 防止除以0
            gradient.addColorStop(pos, color);
        } catch (e) {
            console.warn("Invalid color:", color);
        }
    });

    // 4. 填充 Canvas
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);

    // 5. 将 Canvas 内容上传到 WebGL 纹理
    gl.useProgram(gl.getParameter(gl.CURRENT_PROGRAM));

    // 激活纹理单元 0
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, paletteTexture);

    // 上传数据
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas2d);

    // 告诉 Shader 我们用的是第 0 号纹理单元
    gl.uniform1i(locations.ramp, 0);
}

// 初始化
async function init() {
    if (!gl) {
        console.error('无法初始化 WebGL，您的浏览器可能不支持。');
        return;
    }

    // 1. 异步加载 Shader 文件内容
    const [vsSource, fsSource] = await Promise.all([
        fetch('./shader.vert').then(r => r.text()),
        fetch('./shader.frag').then(r => r.text())
    ]);

    // 2. 编译和链接 Program
    const program = createProgram(gl, vsSource, fsSource);
    gl.useProgram(program);

    // 3. 创建全屏矩形 (两个三角形)
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
        -1.0, -1.0, 1.0, -1.0, -1.0, 1.0,
        -1.0, 1.0, 1.0, -1.0, 1.0, 1.0,
    ]), gl.STATIC_DRAW);

    const positionLocation = gl.getAttribLocation(program, "position");
    gl.enableVertexAttribArray(positionLocation);
    gl.vertexAttribPointer(positionLocation, 2, gl.FLOAT, false, 0, 0);

    // 4. 获取 Uniform 变量在 GPU 中的地址
    locations.resolution = gl.getUniformLocation(program, "u_resolution");
    locations.time = gl.getUniformLocation(program, "u_time");
    locations.scale = gl.getUniformLocation(program, "u_scale");
    locations.density = gl.getUniformLocation(program, "u_density");
    locations.wetness = gl.getUniformLocation(program, "u_wetness");
    locations.speed = gl.getUniformLocation(program, "u_speed");
    locations.randomOffset = gl.getUniformLocation(program, "randomOffset");
    locations.kelidu = gl.getUniformLocation(program, "kelidu");
    locations.kelidu_amp = gl.getUniformLocation(program, "kelidu_amp");


    // 在 init() 函数内部，获取 location 后添加：
    locations.ramp = gl.getUniformLocation(program, "u_ramp");

    // 创建一个纹理对象
    paletteTexture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, paletteTexture);
    // 设置纹理参数 (线性插值=平滑渐变，CLAMP_TO_EDGE=防止边缘怪异)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

    // 初始化颜色
    updateColors();

    // 5. 启动渲染循环
    requestAnimationFrame(render);
}

let lastFrameTime = 0;
let fps = 0;
let lastSecondTime = performance.now();
let frameCount = 0;

// 渲染循环
function render(time) {
    const now = performance.now();
    frameCount++;
    if (now - lastSecondTime >= 1000) {
        fps = Math.round(frameCount);
        document.getElementById("bkframerate").textContent = String(fps).padStart(4, ' ');
        frameCount = 0;
        lastSecondTime = now;
    }

    time += randomOffset;
    time *= 0.001; // 毫秒转秒

    // 处理窗口大小
    resizeCanvas();

    // 更新 Uniforms (将 UI 控件的值传给 Shader)
    gl.uniform1f(locations.time, time);

    // [控制] 传递色块大小 (Slider Value)
    gl.uniform1f(locations.scale, parseFloat(scaleInput.value));

    // [控制] 传递颜色分布 (Slider Value)
    gl.uniform1f(locations.density, parseFloat(densityInput.value));

    // [控制] 传递湿润度
    gl.uniform1f(locations.wetness, parseFloat(wetnessInput.value));

    // [控制] 传递速度
    gl.uniform1f(locations.speed, parseFloat(speedInput.value));

    // 纸张粒度的随机
    gl.uniform1f(locations.randomOffset, parseFloat(randomOffset));

    // 纸张颗粒度大小
    gl.uniform1f(locations.kelidu, parseFloat(keliduInput.value));

    // 纸张颗粒度强度
    gl.uniform1f(locations.kelidu_amp, parseFloat(kelidu_amp.value));

    // 绘制
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    requestAnimationFrame(render);
}

// 辅助函数：调整 Canvas 大小
function resizeCanvas() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    const dpr = window.devicePixelRatio || 1;
    if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width * dpr;
        canvas.height = height * dpr;
        // canvas.style.width = width + "px";
        // canvas.style.height = height + "px";
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.uniform2f(locations.resolution, canvas.width, canvas.height);
    }
}

// 辅助函数：创建 Shader Program
function createProgram(gl, vsSource, fsSource) {
    const vs = compileShader(gl, gl.VERTEX_SHADER, vsSource);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSource);
    const program = gl.createProgram();
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        console.error('Program link error:', gl.getProgramInfoLog(program));
        return null;
    }
    return program;
}

// 辅助函数：编译 Shader
function compileShader(gl, type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        console.error('Shader compile error:', gl.getShaderInfoLog(shader));
        gl.deleteShader(shader);
        return null;
    }
    return shader;
}

// 按钮：更新颜色
document.getElementById('updateBtn').addEventListener('click', updateColors);

// 按钮：展示参数设定
document.getElementById('showParamsBtn').addEventListener('click', function () {
    const params = {
        色块密度: document.getElementById('scale').value,
        色彩平衡: document.getElementById('density').value,
        湿润程度: document.getElementById('wetness').value,
        流动速度: document.getElementById('speed').value,
        纸张颗粒度尺寸: document.getElementById('kelidu').value,
        纸张颗粒度强度: document.getElementById('kelidu_amp').value,
        配色方案: document.getElementById('colorInput').value
    };

    // 创建一个弹窗显示参数值
    const modal = document.createElement('div');
    modal.style.position = 'fixed';
    modal.style.top = '20%';
    modal.style.left = '50%';
    modal.style.transform = 'translateX(-50%)';
    modal.style.backgroundColor = 'white';
    modal.style.border = '2px solid #ccc';
    modal.style.padding = '20px';
    modal.style.boxShadow = '0 0 10px #999';
    modal.style.zIndex = '1200';
    modal.style.maxWidth = '600px';
    modal.style.overflowY = 'auto';

    const content = document.createElement('div');
    content.innerHTML = '<h3>当前参数设置</h3>';
    for (const [key, value] of Object.entries(params)) {
        const paramItem = document.createElement('div');
        paramItem.innerHTML = `<strong>${key}:</strong> ${value}`;
        content.appendChild(paramItem);
    }

    const closeBtn = document.createElement('button');
    closeBtn.innerText = '关闭';
    closeBtn.style.marginTop = '15px';
    closeBtn.addEventListener('click', () => {
        document.body.removeChild(modal);
    });

    modal.appendChild(content);
    modal.appendChild(closeBtn);
    document.body.appendChild(modal);
});

let showTimer;

// 何时显示设定菜单
document.addEventListener("mousemove", showControls);
document.addEventListener("touchstart", showControls);

// 菜单嗖的一下出来的处理函数
function showControls() {
    const controls = document.querySelector(".controls");
    controls.style.right = "20px"; // 显示控件
    clearTimeout(showTimer);
    showTimer = setTimeout(() => {
        controls.style.right = "-500px"; // 5秒后隐藏
    }, 5000);
}

// 让滑动条能被鼠标滚动
document.querySelectorAll('input[type="range"]').forEach(input => {
    input.addEventListener('wheel', (event) => {
        event.preventDefault();

        const step = parseFloat(input.step);
        const value = parseFloat(input.value);

        if (event.deltaY < 0) {
            input.value = Math.min(value + step, parseFloat(input.max));
        } else {
            input.value = Math.max(value - step, parseFloat(input.min));
        }
        input.dispatchEvent(new Event('change'));
    });
});


// 启动
init();