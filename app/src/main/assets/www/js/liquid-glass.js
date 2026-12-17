/* =====================================================
   AURA — Baked Liquid-Glass Optics (v3)
   Generates one transparent prismatic edge texture with a
   custom fragment shader and hands it to CSS as a data URL.
   The centre stays fully transparent (so the liquid backdrop
   shows through clearly); only the rim carries chromatic
   dispersion — cyan/blue from the cool side, amber/red from
   the warm side — like light bending inside thick glass.
   Runs once. Nothing executes per frame afterwards.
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
    #ifdef GL_FRAGMENT_PRECISION_HIGH
      precision highp float;
    #else
      precision mediump float;
    #endif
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
      for(int i=0;i<3;i++){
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

      // Rounded-rect lens boundary. Large radius keeps the rim glow
      // hugging the edges on wide chrome bars and tall cards alike.
      float d = sdRoundBox(p, vec2(0.97), 0.10);
      float inside = max(-d, 0.0);
      float mask = step(0.0, -d);

      // Thin bright bevel at the rim + softer chromatic bleed inward.
      float bevel = exp(-inside * 46.0) * mask;
      float bleed = (1.0 - smoothstep(0.0, 0.30, inside)) * mask;
      bleed = bleed * bleed;

      // Cool refracted light gathers top-left, warm light bottom-right.
      float diag = (p.x + p.y) * 0.55;
      float cool = smoothstep(0.35, -0.85, diag);
      float warm = 1.0 - cool;

      // Liquid ripple shifts the dispersion bands along the rim.
      vec2 q = vec2(fbm(p*2.4 + 3.1), fbm(p*2.4 + vec2(7.7, 1.4)));
      float ripple = fbm(p*3.4 + 1.8*q);
      float lobe = 0.55 + 0.45*sin((p.x - p.y)*2.6 + ripple*5.0);

      vec3 cyan  = vec3(0.20, 0.74, 1.00);
      vec3 blue  = vec3(0.25, 0.42, 1.00);
      vec3 white = vec3(1.00, 1.00, 1.00);
      vec3 amber = vec3(1.00, 0.66, 0.26);
      vec3 red   = vec3(1.00, 0.30, 0.22);

      vec3 coolCol = mix(cyan, blue, clamp(0.35 + 0.35*ripple, 0.0, 1.0));
      vec3 warmCol = mix(amber, red, smoothstep(0.10, 0.70, ripple) * 0.75);

      vec3 col = coolCol * cool + warmCol * warm;
      col += white * bevel * 0.85;
      col += vec3(0.65, 0.85, 1.0) * cool * bevel * 0.25;

      float a = bevel * 0.85 + bleed * lobe * 0.42;
      a = clamp(a, 0.0, 1.0) * mask;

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
