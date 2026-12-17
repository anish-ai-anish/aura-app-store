/* =====================================================
   AURA — Baked Liquid-Glass Optics
   Generates one chromatic caustic/refraction texture with a
   custom fragment shader, then hands it to CSS as a data URL.
   The texture is reused by every glass surface; nothing runs
   per frame afterwards.
   ===================================================== */
(function () {
  'use strict';

  const root = document.documentElement;
  const SIZE = 384;

  function fallback() {
    root.style.setProperty('--lg-caustics', 'none');
  }

  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;

  const gl = canvas.getContext('webgl', {
    antialias: false,
    alpha: true,
    premultipliedAlpha: true,
    preserveDrawingBuffer: true,
    depth: false,
    stencil: false,
    powerPreference: 'low-power'
  });

  if (!gl) { fallback(); return; }

  const VERT = `
    attribute vec2 aPos;
    void main(){ gl_Position = vec4(aPos, 0.0, 1.0); }
  `;

  const FRAG = `
    precision highp float;
    uniform vec2 uRes;

    vec2 hash(vec2 p){
      p = vec2(dot(p, vec2(127.1,311.7)), dot(p, vec2(269.5,183.3)));
      return -1.0 + 2.0*fract(sin(p)*43758.5453123);
    }
    float noise(vec2 p){
      vec2 i = floor(p), f = fract(p);
      vec2 u = f*f*(3.0-2.0*f);
      return mix(mix(dot(hash(i), f),
                     dot(hash(i+vec2(1.0,0.0)), f-vec2(1.0,0.0)), u.x),
                 mix(dot(hash(i+vec2(0.0,1.0)), f-vec2(0.0,1.0)),
                     dot(hash(i+vec2(1.0,1.0)), f-vec2(1.0,1.0)), u.x), u.y);
    }
    float fbm(vec2 p){
      float v = 0.0, a = 0.55;
      mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
      for(int i=0;i<4;i++){
        v += a*noise(p);
        p = rot*p*2.02 + vec2(3.7, 1.3);
        a *= 0.5;
      }
      return v;
    }
    float sdRoundBox(vec2 p, vec2 b, float r){
      vec2 q = abs(p) - b + r;
      return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
    }

    void main(){
      vec2 uv = gl_FragCoord.xy / uRes;
      vec2 p  = uv * 2.0 - 1.0;

      // Rounded-rect lens: caustics gather at the rim and fade inward.
      float d = sdRoundBox(p, vec2(0.94), 0.42);
      float inside = -d;
      float edge = 1.0 - smoothstep(0.0, 0.50, inside);

      // Flowing liquid field.
      vec2 q = vec2(fbm(p*1.8 + 4.1), fbm(p*1.8 + vec2(7.2,2.3)));
      float f  = fbm(p*2.6 + 2.2*q + vec2(1.7,9.2));
      float fr = fbm((p + vec2(0.012,0.0))*2.6 + 2.2*q + vec2(1.7,9.2));
      float fb = fbm((p - vec2(0.012,0.0))*2.6 + 2.2*q + vec2(1.7,9.2));

      // Thin caustic filaments.
      float vein  = pow(clamp(1.0 - abs(f  - 0.5)*3.2, 0.0, 1.0), 7.0);
      float veinR = pow(clamp(1.0 - abs(fr - 0.5)*3.2, 0.0, 1.0), 7.0);
      float veinB = pow(clamp(1.0 - abs(fb - 0.5)*3.2, 0.0, 1.0), 7.0);

      // Bright refracted rim.
      float rim = exp(-abs(inside - 0.035)*42.0) * 0.55;

      float a = (vein*(0.14 + 0.86*edge) + rim*0.32) * 0.38;

      // Chromatic split: red and blue filaments travel at slightly
      // different offsets, like dispersion through a thick lens.
      vec3 col = vec3(veinR*0.55, vein*1.0, veinB*0.80);
      col += vec3(0.0, 0.10, 0.09) * (0.10 + 0.45*edge);
      col += vec3(0.35, 0.90, 0.75) * rim * 0.35;

      a = clamp(a, 0.0, 1.0);
      // Premultiplied output so the PNG exported by toDataURL carries
      // the intended straight-alpha color.
      gl_FragColor = vec4(col * a, a);
    }
  `;

  function compile(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      console.error(gl.getShaderInfoLog(s));
      return null;
    }
    return s;
  }

  const vs = compile(gl.VERTEX_SHADER, VERT);
  const fs = compile(gl.FRAGMENT_SHADER, FRAG);
  if (!vs || !fs) { fallback(); return; }

  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    console.error(gl.getProgramInfoLog(prog));
    fallback();
    return;
  }
  gl.useProgram(prog);

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'aPos');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

  gl.viewport(0, 0, SIZE, SIZE);
  gl.uniform2f(gl.getUniformLocation(prog, 'uRes'), SIZE, SIZE);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.finish();

  let url = '';
  try {
    url = canvas.toDataURL('image/png');
  } catch (e) {
    url = '';
  }

  if (!url || url.length < 128) {
    fallback();
  } else {
    root.style.setProperty('--lg-caustics', 'url("' + url + '")');
    root.style.setProperty('--lg-caustics-ready', '1');
  }

  // Release the temporary GL context and pixel buffer.
  const lose = gl.getExtension('WEBGL_lose_context');
  if (lose) lose.loseContext();
  canvas.width = 0;
  canvas.height = 0;
})();
