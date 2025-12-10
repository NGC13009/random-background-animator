// coding = utf-8
// Arch   = manyArch
//
// @File name:       shader.vert
// @brief:           None
// @attention:       None
// @Author:          wyb
// @History:         2025-12-09		Create

attribute vec2 position;

void main() {
    gl_Position = vec4(position, 0.0, 1.0);
}