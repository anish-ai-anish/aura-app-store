/* =====================================================
   AURA — Liquid Glass WebGL Shader Background
   FBM-driven flowing neon liquid + mouse refraction
   ===================================================== */
(function () {
  const canvas = document.getElementById('liquid');
  const gl = canvas.getContext('webgl', { antialias: false, alpha: false });

  const VERT = `
    attribute vec2 aPos;
    void main(){ gl_Position = vec4(aPos, 0.0, 1.0); }
  `;

  const FRAG = `
    precision highp float;
    uniform vec2  uRes;
    uniform float uTime;
    uniform vec2  uMouse;
    uniform float uScroll;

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

      // mouse liquid refraction
      vec2 m = uMouse * vec2(uRes.x/uRes.y, 1.0);
      float md = length(p - m);
      float ripple = 0.10 * exp(-md*4.5) * sin(md*26.0 - uTime*3.2);
      f += ripple;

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

      // subtle scanline sheen
      col += 0.012 * sin(gl_FragCoord.y*0.9 + uTime*1.4);

      // dither
      col += (fract(sin(dot(uv*uRes, vec2(12.9898,78.233)))*43758.5453)-0.5)/255.0;

      gl_FragColor = vec4(col, 1.0);
    }
  `;

  function compile(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      console.error(gl.getShaderInfoLog(s));
      return null;
    }
    return s;
  }

  const vs = compile(gl.VERTEX_SHADER, VERT);
  const fs = compile(gl.FRAGMENT_SHADER, FRAG);
  if (!vs || !fs) { document.body.style.background = 'radial-gradient(circle at 50% 0%, #0a3a22, #03120a)'; return; }

  const prog = gl.createProgram();
  gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
  gl.useProgram(prog);

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 3,-1, -1,3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'aPos');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

  const uRes   = gl.getUniformLocation(prog, 'uRes');
  const uTime  = gl.getUniformLocation(prog, 'uTime');
  const uMouse = gl.getUniformLocation(prog, 'uMouse');

  let mouse = [0.5, 0.5], target = [0.5, 0.5];
  window.addEventListener('pointermove', e => {
    target = [e.clientX / innerWidth, 1.0 - e.clientY / innerHeight];
  });

  function resize() {
    const dpr = Math.min(devicePixelRatio || 1, 1.75);
    canvas.width  = innerWidth  * dpr;
    canvas.height = innerHeight * dpr;
    gl.viewport(0, 0, canvas.width, canvas.height);
  }
  window.addEventListener('resize', resize);
  resize();

  let start = performance.now();
  (function frame(now) {
    mouse[0] += (target[0] - mouse[0]) * 0.06;
    mouse[1] += (target[1] - mouse[1]) * 0.06;
    gl.uniform2f(uRes, canvas.width, canvas.height);
    gl.uniform1f(uTime, (now - start) / 1000);
    gl.uniform2f(uMouse, mouse[0], mouse[1]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    requestAnimationFrame(frame);
  })(start);

  /* Tilt-based liquid refraction on glass cards */
  document.addEventListener('pointermove', e => {
    const card = e.target.closest && e.target.closest('.glass');
    document.querySelectorAll('.glass[data-tilt]').forEach(c => {
      c.removeAttribute('data-tilt');
      c.style.transform = '';
    });
    if (!card) return;
    const r = card.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    card.setAttribute('data-tilt', '1');
    card.style.transform = `perspective(800px) rotateX(${-y*5}deg) rotateY(${x*5}deg) translateZ(0)`;
  }, { passive: true });
})();
