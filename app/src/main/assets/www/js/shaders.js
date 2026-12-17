/* =====================================================
   AURA — Baked Liquid Background (v3)
   One static WebGL frame of high-contrast emerald liquid
   (dark valleys + luminous crests) so clear glass surfaces
   have real light/dark forms to show through.
   No animation loop, no pointer tracking: the GPU only
   pays for a single frame (and one more on resize).
   ===================================================== */
(function () {
  'use strict';

  const canvas = document.getElementById('liquid');
  if (!canvas) return;

  const gl = canvas.getContext('webgl', {
    antialias: false,
    alpha: false,
    depth: false,
    stencil: false,
    preserveDrawingBuffer: false,
    powerPreference: 'low-power'
  });

  if (!gl) {
    document.body.style.background =
      'radial-gradient(120% 100% at 20% 0%, #0a3a22 0%, #03120a 58%, #020a06 100%)';
    return;
  }

  const VERT = `
    attribute vec2 aPos;
    void main(){ gl_Position = vec4(aPos, 0.0, 1.0); }
  `;

  const FRAG = `
    precision highp float;
    uniform vec2  uRes;
    uniform float uTime;

    // ---------- noise ----------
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
      for(int i=0;i<5;i++){
        v += a*noise(p);
        p = rot*p*2.02 + vec2(3.7, 1.3);
        a *= 0.5;
      }
      return v;
    }

    void main(){
      vec2 uv = gl_FragCoord.xy / uRes.xy;
      float aspect = uRes.x / uRes.y;
      vec2 p = (uv - 0.5) * vec2(aspect, 1.0) * 2.2;
      float t = uTime * 0.07;

      // two-stage domain warped liquid field
      vec2 q = vec2(fbm(p*1.15 + vec2(0.0, t)),
                    fbm(p*1.15 + vec2(5.2, 1.3) - t));
      vec2 r = vec2(fbm(p*1.15 + 2.6*q + vec2(1.7, 9.2) + 0.30*t),
                    fbm(p*1.15 + 2.6*q + vec2(8.3, 2.8) - 0.25*t));
      float f = fbm(p*1.25 + 3.0*r);
      float fn = clamp(f*0.5 + 0.5, 0.0, 1.0);

      // broad liquid folds + sharp specular crests
      float body  = smoothstep(0.30, 0.72, fn);
      float crest = smoothstep(0.54, 0.80, fn);
      float ridge = exp(-pow((fn - 0.585)/0.040, 2.0));

      // secondary silk lines
      float g = fbm(p*2.2 - 1.8*r + vec2(4.0, 1.5));
      float gn = clamp(g*0.5 + 0.5, 0.0, 1.0);
      float silk = pow(clamp(1.0 - abs(gn - 0.35)*4.0, 0.0, 1.0), 3.0);

      vec3 c0 = vec3(0.004, 0.012, 0.009);
      vec3 c1 = vec3(0.010, 0.075, 0.050);
      vec3 c2 = vec3(0.040, 0.270, 0.185);
      vec3 c3 = vec3(0.380, 0.860, 0.640);
      vec3 c4 = vec3(0.880, 1.000, 0.930);

      vec3 col = mix(c0, c1, smoothstep(0.15, 0.60, fn));
      col = mix(col, c2, body * 0.85);
      col = mix(col, c3, crest * 0.78);
      col += c4 * ridge * 0.42;
      col += vec3(0.25, 0.60, 0.42) * silk * 0.10 * (0.30 + crest);

      // vignette + top glow
      vec2 v = uv - 0.5;
      float vig = smoothstep(0.80, 0.22, length(v));
      col *= mix(0.45, 1.0, vig);
      col += vec3(0.02, 0.09, 0.06) * exp(-uv.y*4.0);

      // soft diagonal sheen baked into the backdrop
      float sheen = smoothstep(0.75, 0.15, abs(uv.x*0.7 + uv.y*0.3 - 0.28));
      col += vec3(0.02, 0.05, 0.04) * sheen;

      // dither against banding
      col += (fract(sin(dot(uv*uRes, vec2(12.9898,78.233)))*43758.5453)-0.5)/255.0;

      gl_FragColor = vec4(col, 1.0);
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
  if (!vs || !fs) {
    document.body.style.background =
      'radial-gradient(120% 100% at 20% 0%, #0a3a22 0%, #03120a 58%, #020a06 100%)';
    return;
  }

  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    document.body.style.background =
      'radial-gradient(120% 100% at 20% 0%, #0a3a22 0%, #03120a 58%, #020a06 100%)';
    return;
  }
  gl.useProgram(prog);

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'aPos');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

  const uRes = gl.getUniformLocation(prog, 'uRes');
  const uTime = gl.getUniformLocation(prog, 'uTime');

  // Fixed point in the shader's evolution. Change this to re-compose the
  // baked backdrop; it is never animated at runtime.
  const BAKED_TIME = 9.0;

  function render() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const maxWidth = 640;
    const scale = Math.min(1, maxWidth / Math.max(1, window.innerWidth * dpr));
    const w = Math.max(1, Math.round(window.innerWidth * dpr * scale));
    const h = Math.max(1, Math.round(window.innerHeight * dpr * scale));

    if (canvas.width === w && canvas.height === h && canvas.dataset.baked === '1') {
      return;
    }

    canvas.width = w;
    canvas.height = h;
    gl.viewport(0, 0, w, h);
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.uniform2f(uRes, w, h);
    gl.uniform1f(uTime, BAKED_TIME);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.finish();
    canvas.dataset.baked = '1';
  }

  let resizeTimer = 0;
  window.addEventListener('resize', function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(render, 220);
  }, { passive: true });

  render();
})();
