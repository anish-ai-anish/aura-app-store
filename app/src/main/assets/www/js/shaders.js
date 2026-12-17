/* =====================================================
   AURA — Baked Liquid Backdrop + Lens Refraction (v4)
   - The liquid backdrop is rendered once into an offscreen
     texture (no continuous GPU work).
   - Every clear-glass surface in the DOM is re-sampled
     through a rounded-lens shader: the backdrop is bent
     inward near the rim, slightly magnified inside, and
     split into R/G/B offsets for chromatic dispersion —
     so the glass genuinely refracts what is behind it.
   - The lens pass only runs when the page scrolls, resizes
     or the DOM/layout changes. Idle = zero GPU work.
   ===================================================== */
(function () {
  'use strict';

  const canvas = document.getElementById('liquid');
  if (!canvas) return;

  const FALLBACK_BG =
    'radial-gradient(120% 100% at 20% 0%, #0a2a20 0%, #040c09 58%, #020606 100%)';
  const MAX_LENSES = 14;
  const BAKED_TIME = 9.0; // fixed point in the shader's evolution

  const gl = canvas.getContext('webgl', {
    antialias: false,
    alpha: false,
    depth: false,
    stencil: false,
    preserveDrawingBuffer: false,
    powerPreference: 'low-power'
  });
  if (!gl) { document.body.style.background = FALLBACK_BG; return; }

  const VERT = `
    attribute vec2 aPos;
    void main(){ gl_Position = vec4(aPos, 0.0, 1.0); }
  `;

  /* Sleek black + silver liquid ribbons (baked once). */
  const BACKDROP_FRAG = `
    #ifdef GL_FRAGMENT_PRECISION_HIGH
      precision highp float;
    #else
      precision mediump float;
    #endif
    uniform vec2  uRes;
    uniform float uTime;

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
      vec2 p = (uv - 0.5) * vec2(aspect, 1.0) * 2.0;
      float t = uTime * 0.07;

      // domain-warped liquid field
      vec2 q = vec2(fbm(p*1.15 + vec2(0.0, t)),
                    fbm(p*1.15 + vec2(5.2, 1.3) - t));
      vec2 r = vec2(fbm(p*1.15 + 2.6*q + vec2(1.7, 9.2) + 0.30*t),
                    fbm(p*1.15 + 2.6*q + vec2(8.3, 2.8) - 0.25*t));
      float f = fbm(p*1.25 + 3.0*r);
      // full-range remap of the measured field bounds
      float v = clamp((f + 0.27) / 0.52, 0.0, 1.0);

      // secondary silk field
      float g = fbm(p*2.0 - 1.6*r + vec2(4.0, 1.5));
      float gn = clamp(g*0.5 + 0.5, 0.0, 1.0);

      // liquid sheets, white crests and crisp specular contour lines
      float deep   = smoothstep(0.02, 0.34, v);
      float sheet  = smoothstep(0.42, 0.70, v);
      float crest  = smoothstep(0.66, 0.90, v);
      float ridge  = exp(-pow((v - 0.70)/0.045, 2.0));
      float ridge2 = exp(-pow((v - 0.50)/0.032, 2.0));
      float silk   = pow(clamp(1.0 - abs(gn - 0.38)*4.5, 0.0, 1.0), 3.0);

      vec3 c0 = vec3(0.004, 0.007, 0.007);
      vec3 c1 = vec3(0.018, 0.034, 0.032);
      vec3 c2 = vec3(0.440, 0.520, 0.500);
      vec3 c3 = vec3(0.880, 0.940, 0.920);
      vec3 c4 = vec3(1.000, 1.000, 1.000);

      vec3 col = mix(c0, c1, deep * 0.90);
      col = mix(col, c2, sheet * 0.82);
      col = mix(col, c3, crest * 0.80);
      col += c4 * ridge * 0.50;
      col += c2 * ridge2 * 0.30;
      col += vec3(0.72, 0.84, 0.80) * silk * 0.09 * (0.25 + crest);

      // soft vignette + diagonal gloss sheen
      vec2 vv = uv - 0.5;
      float vig = smoothstep(0.86, 0.22, length(vv));
      col *= mix(0.55, 1.0, vig);
      float sheen = smoothstep(0.80, 0.10, abs(uv.x*0.7 + uv.y*0.3 - 0.28));
      col += vec3(0.04, 0.055, 0.05) * sheen;

      // dither against banding
      col += (fract(sin(dot(uv*uRes, vec2(12.9898,78.233)))*43758.5453)-0.5)/255.0;

      gl_FragColor = vec4(col, 1.0);
    }
  `;

  /* Fullscreen refraction pass over the baked backdrop. */
  const LENS_FRAG = `
    #ifdef GL_FRAGMENT_PRECISION_HIGH
      precision highp float;
    #else
      precision mediump float;
    #endif
    uniform sampler2D uBackdrop;
    uniform vec2 uCanvas;
    uniform vec2 uView;
    uniform int  uCount;
    uniform vec4 uRect[${MAX_LENSES}];  // cx, cy, halfW, halfH (CSS px, top-left origin)
    uniform vec2 uMeta[${MAX_LENSES}];  // corner radius, warp strength
    uniform vec4 uClip[${MAX_LENSES}];  // visible clip box x0, y0, x1, y1 (CSS px)

    vec2 toUv(vec2 px){
      return clamp(vec2(px.x / uView.x, 1.0 - px.y / uView.y), vec2(0.002), vec2(0.998));
    }

    vec2 warpSample(vec2 px, vec2 c, vec2 hs, vec2 n, float edge, float strength, float k){
      vec2 pc = px - c;
      float zoom = 0.085 * strength;
      float bend = min(hs.x, hs.y) * 0.38 * strength;
      // convex-lens magnification + rim pinch; k splits R/G/B for dispersion
      float scale = 1.0 - zoom * k * 0.9 - edge * edge * 0.095 * strength * k;
      return c + pc * scale - n * edge * edge * bend * (0.6 + 0.7 * edge) * k;
    }

    void main(){
      vec2 fc = gl_FragCoord.xy / uCanvas;
      vec2 px = vec2(fc.x, 1.0 - fc.y) * uView;
      vec3 col = texture2D(uBackdrop, fc).rgb;

      bool hit = false;
      for (int i = 0; i < ${MAX_LENSES}; i++) {
        if (!hit && i < uCount) {
          vec4 K = uClip[i];
          if (px.x >= K.x && px.x <= K.z && px.y >= K.y && px.y <= K.w) {
            vec4 R = uRect[i];
            vec2 M = uMeta[i];
            vec2 c = R.xy, hs = R.zw;
            float radius = M.x, strength = M.y;
            float bw = clamp(min(hs.x, hs.y) * 0.62, 12.0, 60.0);
            vec2 pc = px - c;
            vec2 q = abs(pc) - hs + radius;
            float d = length(max(q, vec2(0.0))) + min(max(q.x, q.y), 0.0) - radius;
            if (d < 0.0) {
              float edge = 1.0 - smoothstep(0.0, bw, -d);
              vec2 n = normalize(sign(pc) * max(q, vec2(0.0)) + vec2(1e-4));
              vec2 sR = warpSample(px, c, hs, n, edge, strength, 1.09);
              vec2 sG = warpSample(px, c, hs, n, edge, strength, 1.00);
              vec2 sB = warpSample(px, c, hs, n, edge, strength, 0.91);
              col.r = texture2D(uBackdrop, toUv(sR)).r;
              col.g = texture2D(uBackdrop, toUv(sG)).g;
              col.b = texture2D(uBackdrop, toUv(sB)).b;
              hit = true;
            }
          }
        }
      }
      gl_FragColor = vec4(col, 1.0);
    }
  `;

  function compile(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      console.error('[Aura] shader compile failed:', gl.getShaderInfoLog(s));
      return null;
    }
    return s;
  }

  function makeProgram(fragSrc) {
    const v = compile(gl.VERTEX_SHADER, VERT);
    const f = compile(gl.FRAGMENT_SHADER, fragSrc);
    if (!v || !f) return null;
    const p = gl.createProgram();
    gl.attachShader(p, v);
    gl.attachShader(p, f);
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      console.error('[Aura] program link failed:', gl.getProgramInfoLog(p));
      return null;
    }
    return p;
  }

  const bgProg = makeProgram(BACKDROP_FRAG);
  if (!bgProg) { document.body.style.background = FALLBACK_BG; return; }
  const bgU = {
    res: gl.getUniformLocation(bgProg, 'uRes'),
    time: gl.getUniformLocation(bgProg, 'uTime')
  };

  const lensProg = makeProgram(LENS_FRAG);
  const lensU = lensProg ? {
    backdrop: gl.getUniformLocation(lensProg, 'uBackdrop'),
    canvas: gl.getUniformLocation(lensProg, 'uCanvas'),
    view: gl.getUniformLocation(lensProg, 'uView'),
    count: gl.getUniformLocation(lensProg, 'uCount'),
    rect: gl.getUniformLocation(lensProg, 'uRect[0]'),
    meta: gl.getUniformLocation(lensProg, 'uMeta[0]'),
    clip: gl.getUniformLocation(lensProg, 'uClip[0]')
  } : null;
  let useLens = !!(lensProg && lensU && lensU.rect && lensU.meta && lensU.clip);

  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

  function bindQuad(prog) {
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    const loc = gl.getAttribLocation(prog, 'aPos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  }

  // Offscreen target that stores the baked liquid backdrop.
  let fbo = null, fboTex = null, texW = 0, texH = 0;

  function ensureTarget(w, h) {
    if (!fbo) {
      fbo = gl.createFramebuffer();
      fboTex = gl.createTexture();
    }
    if (w !== texW || h !== texH) {
      texW = w; texH = h;
      gl.bindTexture(gl.TEXTURE_2D, fboTex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, fboTex, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
      console.warn('[Aura] lens framebuffer unavailable, using baked backdrop');
      useLens = false;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  function drawBackdrop(target, w, h) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    gl.viewport(0, 0, w, h);
    gl.useProgram(bgProg);
    bindQuad(bgProg);
    gl.uniform2f(bgU.res, w, h);
    gl.uniform1f(bgU.time, BAKED_TIME);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /* ---------- collect visible glass rects from the DOM ---------- */
  const radiusCache = new WeakMap();

  let vpEl = null;
  function collectLenses() {
    const vw = Math.max(1, window.innerWidth);
    const vh = Math.max(1, window.innerHeight);
    const rects = new Float32Array(MAX_LENSES * 4);
    const metas = new Float32Array(MAX_LENSES * 2);
    const clips = new Float32Array(MAX_LENSES * 4);
    let count = 0;
    const nodes = document.querySelectorAll('.glass, .glass-deep');
    const downloading = !!document.querySelector('.shell.downloading');
    if (!vpEl) vpEl = document.getElementById('viewport');
    const vpR = vpEl ? vpEl.getBoundingClientRect() : null;

    // Reverse DOM order = topmost glass wins where surfaces overlap.
    for (let i = nodes.length - 1; i >= 0 && count < MAX_LENSES; i--) {
      const el = nodes[i];
      if (downloading && (el.classList.contains('topbar') || el.classList.contains('bottomnav'))) {
        continue;
      }
      const r = el.getBoundingClientRect();
      if (r.width < 6 || r.height < 6) continue;

      // Clip to the scroll viewport for elements that scroll with the page,
      // otherwise to the screen, so scrolled-away cards don't refract over
      // the fixed top bar or below the shell.
      let cx0 = 0, cy0 = 0, cx1 = vw, cy1 = vh;
      if (vpR && vpEl && vpEl.contains(el)) {
        cx0 = Math.max(0, vpR.left);
        cy0 = Math.max(0, vpR.top);
        cx1 = Math.min(vw, vpR.right);
        cy1 = Math.min(vh, vpR.bottom);
      }
      const visW = Math.min(r.right, cx1) - Math.max(r.left, cx0);
      const visH = Math.min(r.bottom, cy1) - Math.max(r.top, cy0);
      if (visW < 6 || visH < 6) continue;

      let rad = radiusCache.get(el);
      if (rad === undefined) {
        const cs = window.getComputedStyle(el);
        rad = parseFloat(cs.borderTopLeftRadius) || 18;
        radiusCache.set(el, rad);
      }
      const hw = r.width / 2, hh = r.height / 2;
      const radius = Math.min(rad, hw, hh);
      const strength = Math.min(1.20, Math.max(0.55, Math.min(r.width, r.height) / 90));

      const o4 = count * 4, o2 = count * 2;
      rects[o4]     = r.left + hw;
      rects[o4 + 1] = r.top + hh;
      rects[o4 + 2] = hw;
      rects[o4 + 3] = hh;
      metas[o2]     = radius;
      metas[o2 + 1] = strength;
      clips[o4]     = cx0;
      clips[o4 + 1] = cy0;
      clips[o4 + 2] = cx1;
      clips[o4 + 3] = cy1;
      count++;
    }
    return { rects, metas, clips, count };
  }

  /* Refraction pass: runs only on scroll / layout / DOM changes. */
  function composite() {
    if (!useLens || !fboTex) return;
    const w = canvas.width, h = canvas.height;
    if (!w || !h) return;
    const L = collectLenses();

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, w, h);
    gl.useProgram(lensProg);
    bindQuad(lensProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, fboTex);
    gl.uniform1i(lensU.backdrop, 0);
    gl.uniform2f(lensU.canvas, w, h);
    gl.uniform2f(lensU.view, Math.max(1, window.innerWidth), Math.max(1, window.innerHeight));
    gl.uniform1i(lensU.count, L.count);
    gl.uniform4fv(lensU.rect, L.rects);
    gl.uniform2fv(lensU.meta, L.metas);
    gl.uniform4fv(lensU.clip, L.clips);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  let rafId = 0;
  function scheduleComposite() {
    if (!useLens || rafId) return;
    rafId = requestAnimationFrame(function () {
      rafId = 0;
      if (useLens && canvas.dataset.baked === '1') composite();
    });
  }

  function render() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
    const maxWidth = 560;
    const cssW = Math.max(1, window.innerWidth);
    const cssH = Math.max(1, window.innerHeight);
    const scale = Math.min(1, maxWidth / Math.max(1, cssW * dpr));
    const w = Math.max(1, Math.round(cssW * dpr * scale));
    const h = Math.max(1, Math.round(cssH * dpr * scale));

    if (canvas.width === w && canvas.height === h && canvas.dataset.baked === '1') {
      scheduleComposite();
      return;
    }

    canvas.width = w;
    canvas.height = h;
    if (useLens) ensureTarget(w, h);

    if (useLens && texW === w && texH === h) {
      drawBackdrop(fbo, w, h);
      canvas.dataset.baked = '1';
      composite();
    } else {
      drawBackdrop(null, w, h);
      canvas.dataset.baked = '1';
    }
  }

  let resizeTimer = 0;
  window.addEventListener('resize', function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(render, 120);
  }, { passive: true });

  // Scrolling and DOM/layout changes move glass over the baked backdrop.
  window.addEventListener('scroll', scheduleComposite, { passive: true, capture: true });
  const vp = document.getElementById('viewport');
  if (vp) vp.addEventListener('scroll', scheduleComposite, { passive: true });

  if (window.MutationObserver) {
    const mo = new MutationObserver(scheduleComposite);
    mo.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class', 'style', 'hidden']
    });
  }
  document.addEventListener('load', scheduleComposite, true);
  document.addEventListener('animationend', scheduleComposite, true);
  document.addEventListener('transitionend', scheduleComposite, true);
  window.addEventListener('load', scheduleComposite, { once: true });

  render();
})();
