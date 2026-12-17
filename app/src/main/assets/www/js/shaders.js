/* =====================================================
   AURA — Baked Liquid Background
   One static WebGL frame, reused as the page backdrop.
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
                     dot(hash(i+vec2(1,0)), f-vec2(1,0)), u.x),
                 mix(dot(hash(i+vec2(0,1)), f-vec2(0,1)),
                     dot(hash(i+vec2(1,1)), f-vec2(1,1)), u.x), u.y);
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
      vec2 p  = uv * vec2(uRes.x/uRes.y, 1.0);
      float t = uTime*0.09;

      // liquid domain warp
      vec2 q = vec2(fbm(p*1.6 + t),
                    fbm(p*1.6 + vec2(5.2,1.3) - t));
      vec2 r = vec2(fbm(p*1.6 + 3.0*q + vec2(1.7,9.2) + 0.28*t),
                    fbm(p*1.6 + 3.0*q + vec2(8.3,2.8) - 0.22*t));
      float f = fbm(p*1.6 + 3.2*r);

      // deep glass base
      vec3 deep  = vec3(0.008, 0.045, 0.026);
      vec3 green = vec3(0.05, 0.55, 0.30);
      vec3 neon  = vec3(0.42, 1.00, 0.35);
      vec3 cyan  = vec3(0.00, 0.62, 0.78);

      vec3 col = mix(deep, green*0.55, smoothstep(0.15, 0.85, f));
      col = mix(col, neon*0.55, smoothstep(0.55, 0.95, length(q)) * 0.8);
      col = mix(col, cyan*0.45, smoothstep(0.5, 0.9, r.x) * 0.5);

      // glowing veins
      float veins = pow(clamp(1.0 - abs(f - 0.5)*4.0, 0.0, 1.0), 6.0);
      col += neon * veins * 0.35;

      // vignette + top glow
      float vig = smoothstep(1.25, 0.35, length(uv - 0.5));
      col *= mix(0.55, 1.0, vig);
      col += neon * 0.05 * exp(-uv.y*3.0);

      // static diagonal glass sheen
      float sheen = smoothstep(0.55, 1.0, uv.x*0.55 + (1.0 - uv.y)*0.45);
      col += vec3(0.02, 0.10, 0.07) * sheen * 0.35;

      // dither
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

  // A fixed point in the shader's evolution. Change this to re-compose the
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
