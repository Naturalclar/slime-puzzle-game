/* 頂点・断片シェーダーをつないで { p: プログラム, u: uniform の場所, n: 名前 } を返す */
export function compile(gl, v, f, n) {
  const c = (t, s) => {
    const o = gl.createShader(t);
    gl.shaderSource(o, s);
    gl.compileShader(o);
    return o;
  };
  const p = gl.createProgram(),
    a = c(gl.VERTEX_SHADER, v),
    b = c(gl.FRAGMENT_SHADER, f);
  gl.attachShader(p, a);
  gl.attachShader(p, b);
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS))
    throw new Error(
      n + ': ' + (gl.getShaderInfoLog(a) || '') + (gl.getShaderInfoLog(b) || '') + gl.getProgramInfoLog(p),
    );
  const u = {};
  for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
    const q = gl.getActiveUniform(p, i);
    u[q.name.replace('[0]', '')] = gl.getUniformLocation(p, q.name);
  }
  return { p, u, n };
}
