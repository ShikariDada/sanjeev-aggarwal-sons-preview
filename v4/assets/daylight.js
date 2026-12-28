/* Live daylight for the house. The picture is ray-traced once in layers without shadows; the shadow is worked out
   here, on the graphics chip, from the real model and the exact position of the sun. Nothing fades between pictures,
   so the shadow glides. It draws only when the time changes and costs nothing while the page is still.
   Daylight(canvas, base, {size}) resolves to {draw(hour), n} or rejects, and then the page keeps its picture frames. */
window.Daylight = async (canvas, base, opt) => {
  'use strict'; opt = opt || {};
  const tag = opt.size === 'l' ? 'l' : 's';
  if (!window.DecompressionStream || !window.createImageBitmap || location.protocol === 'file:') throw new Error('no live light here');
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: !opt.soft });
  if (!gl) throw new Error('no WebGL2');
  let lost = false; canvas.addEventListener('webglcontextlost', () => { lost = true; if (opt.onlost) opt.onlost(); });

  const get = (f) => fetch(base + f).then((r) => { if (!r.ok) throw new Error(f); return r; });
  const pic = (f) => get(f).then((r) => r.blob()).then((b) => createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }));
  const M = await get('meta.json').then((r) => r.json()), N = M.sizes[tag], nr = M.rest.length, ns = M.sun.length;

  /* ---------- the day, the same sums as studio/v4/relight.py ---------- */
  const cl = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * cl(t), rad = Math.PI / 180;
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), lin = (v) => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; };
  const W0 = hex('#fff6e8'), W1 = hex('#ff9a4d');
  const day = (h) => {
    const d = cl((h - 6) / 12.6), up = Math.sin(Math.PI * d), night = cl((h - 18.1) / 1.3), el = (24 + 34 * up) * rad, az = (-160 + 140 * d) * rad, low = Math.max(0, 1 - up * 1.5), e = mix(2.2, 4.2, up * 1.3) * (1 - night);
    const dir = [Math.cos(az) * Math.cos(el), Math.sin(az) * Math.cos(el), Math.sin(el)], c = W0.map((v, i) => lin(mix(v, W1[i], low)));
    return { dir, sun: c.map((v) => v * e), lum: (c[0] * .2126 + c[1] * .7152 + c[2] * .0722) * e, sky: mix(mix(.62, .92, up * 1.4), .62, night) * mix(mix(.88, .74, low), .2, night) };
  };

  /* ---------- shaders ---------- */
  const program = (vs, fs) => {
    const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const o = gl.createShader(t); gl.shaderSource(o, '#version 300 es\n' + s); gl.compileShader(o); gl.attachShader(p, o); }
    gl.linkProgram(p); return p;
  };
  const done = async (p) => {             // let the driver compile on its own thread where it can
    const x = gl.getExtension('KHR_parallel_shader_compile'); if (x) while (!gl.getProgramParameter(p, x.COMPLETION_STATUS_KHR)) await new Promise((r) => setTimeout(r, 8));
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'shader');
    const u = {}; for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i--;) { const n = gl.getActiveUniform(p, i).name; u[n.replace('[0]', '')] = gl.getUniformLocation(p, n); } return u;
  };
  const low = tag === 's', disc = (n, e = .5) => Array.from({ length: n }, (_, i) => { const r = ((i + .5) / n) ** e, a = i * 2.399963; return `vec2(${(r * Math.cos(a)).toFixed(5)},${(r * Math.sin(a)).toFixed(5)})`; }).join(',');
  const TAPS = low ? 16 : 24, LOOK = low ? 14 : 18, MAP = low ? 2048 : 3072;
  const pCast = program(`in vec3 p; uniform mat4 m; void main(){ gl_Position = m*vec4(p,1.); }`, `precision mediump float; void main(){}`);
  const FULL = `void main(){ gl_Position = vec4(vec2((gl_VertexID<<1)&2, gl_VertexID&2)*2.-1., 0., 1.); }`;
  const EYE = `
    precision highp float; precision highp sampler2D; precision highp sampler2DArray; precision highp sampler2DShadow;
    uniform sampler2DArray layers; uniform sampler2D zmap, mask; uniform vec3 sun; uniform vec4 pick; uniform vec2 blend, zr; uniform vec3 lamp; uniform float side;
    float depth(ivec2 p){ vec2 t = texelFetch(zmap,clamp(p,ivec2(0),ivec2(${N - 1})),0).rg*255.; return mix(zr.x, zr.y, (t.x*256.+t.y)/65535.); }
    vec3 direct(vec2 uv){ return mix(texture(layers,vec3(uv,pick.z)).rgb, texture(layers,vec3(uv,pick.w)).rgb, blend.y)*lamp.y*sun; }`;
  /* first pass: how much of the sun each point sees. red = seen, green = whether the point counts, blue = shade on the ground around the plot */
  const pShade = program(FULL, EYE + `
    uniform sampler2D ground, raw; uniform sampler2DShadow cmp; uniform vec3 o, r, u, f, L; uniform mat4 m; uniform vec4 k; uniform float skyl; out vec4 col;
    const vec2 DISC[${TAPS}] = vec2[](${disc(TAPS)}); const vec2 SEEK[${LOOK}] = vec2[](${disc(LOOK, 1)});
    /* k: map width in metres, map depth in metres, half-angle of the sun, floor height */
    float open(vec3 P, vec3 n, float reach){
      P += n*.014; vec4 q = m*vec4(P,1.); vec3 c = q.xyz*.5+.5; if (min(min(c.x,c.y),min(1.-c.x,1.-c.y)) < .002) return 1.; float dz = min(c.z,.9995) - .010/k.y, tx = 1./float(${MAP});
      vec3 a = vec3(m[0][0],m[1][0],m[2][0])*k.x*.5, b = vec3(m[0][1],m[1][1],m[2][1])*k.x*.5;     /* the map's own axes, unit length */
      float nl = max(dot(n,L),.12); vec2 g = clamp(vec2(dot(n,a),dot(n,b))/nl, -3., 3.)*k.x/k.y;    /* how depth changes across the surface */
      float R = max(reach*k.z/k.x, 2.*tx), sum = 0., hit = 0.;
      for (int i=0;i<${LOOK};i++){ vec2 s = SEEK[i]*R; float z = texture(raw, c.xy+s).r, w = dz + min(dot(g,s),0.); if (z < w){ sum += z; hit += 1.; } }
      if (hit < .5) return 1.;             /* open sun */
      if (hit > ${LOOK - .5}) return 0.;   /* deep shade: only the soft edge needs the full count */
      float w = clamp((dz - sum/hit)*k.y*k.z/k.x, 1.4*tx, R), v = 0.;
      for (int i=0;i<${TAPS};i++){ vec2 s = DISC[i]*w; v += texture(cmp, vec3(c.xy+s, dz + clamp(dot(g,s), -.12/k.y, .02/k.y))); }
      return v/float(${TAPS});
    }
    vec3 at(ivec2 p, float z){ vec2 s = (vec2(p)+.5)/float(${N}); return o + r*(s.x-.5) + u*(.5-s.y) + f*z; }
    float sky(float x){ return 3.14159*skyl*x; }
    void main(){
      vec2 uv = vec2(gl_FragCoord.x, side-gl_FragCoord.y)/side; ivec2 p = ivec2(uv*float(${N}));
      float a = texture(mask,uv).r, seen = 0., counts = 0., dark = 0.;
      if (a > .004) { vec3 s = direct(uv); if (max(s.r,max(s.g,s.b)) > .003) {
        float z = depth(p); vec3 P = at(p,z); ivec2 e = ivec2(1,0); float l = depth(p-e), t = depth(p+e), d = depth(p+e.yx), h = depth(p-e.yx);
        vec2 gap = vec2(min(abs(l-z),abs(t-z)), min(abs(d-z),abs(h-z)));
        vec3 X = abs(l-z) < abs(t-z) ? P-at(p-e,l) : at(p+e,t)-P, Y = abs(d-z) < abs(h-z) ? P-at(p+e.yx,d) : at(p-e.yx,h)-P;
        vec3 n = max(gap.x,gap.y) > .09 ? L : normalize(cross(X,Y)); if (dot(n,f) > 0. && n != L) n = -n; if (dot(n,L) < 0.) n = normalize(n - 1.02*dot(n,L)*L);
        counts = max(gap.x,gap.y) > .09 ? .1 : 1.; seen = open(P, n, 7.);   /* a sliver one pixel wide has no surface to measure, so its neighbours decide */
      } }
      if (a < .996) {                      /* the ground around the plot is the page itself, so only its shadow is drawn */
        vec3 P = at(p,0.); P += f*((k.w-P.z)/f.z); float S = lamp.z*L.z, v = S > .002 ? open(P, vec3(0.,0.,1.), 14.) : 0.;
        dark = 1.-(S*v + sky(texture(ground,uv).r))/(S + sky(1.)); vec2 q = clamp(min(uv,1.-uv)/.06,0.,1.); q = q*q*(3.-2.*q); dark = clamp((dark-.05)/.95,0.,1.)*q.x*q.y*(1.-smoothstep(.33,.54,length((uv-vec2(.5,.52))*vec2(1.,1.08))));
      }
      col = vec4(seen*counts, counts, dark, 1.);
    }`);
  /* second pass: rest of the light + sun x shade. Where two things meet, the shade is averaged the way a camera would, so outlines stay clean */
  const pLight = program(FULL, EYE + `
    uniform sampler2D shade; out vec4 col;
    vec3 neutral(vec3 c){ float x = min(c.r,min(c.g,c.b)), y = x<.08 ? x-6.25*x*x : .04; c -= y; float p = max(c.r,max(c.g,c.b)); if (p<.76) return c;
      float d = .24, q = 1.-d*d/(p+d-.76); c *= q/p; float g = 1.-1./(.15*(p-q)+1.); return mix(c, vec3(q), g); }
    void main(){
      ivec2 g = ivec2(gl_FragCoord.xy); vec2 uv = vec2(gl_FragCoord.x, side-gl_FragCoord.y)/side; float a = texture(mask,uv).r; vec4 v = texelFetch(shade,g,0); vec3 c = vec3(0.);
      if (a > .004) {
        vec3 rest = mix(texture(layers,vec3(uv,pick.x)).rgb, texture(layers,vec3(uv,pick.y)).rgb, blend.x)*lamp.x, s = direct(uv);
        if (max(s.r,max(s.g,s.b)) > .003) {
          ivec2 p = ivec2(uv*float(${N})), e = ivec2(1,0); float z = depth(p), l = depth(p-e), t = depth(p+e), d = depth(p+e.yx), h = depth(p-e.yx);
          if (max(abs(l+t-2.*z), abs(d+h-2.*z)) > .006 || v.g < .9) { ivec2 E = ivec2(int(side)-1); vec2 q = v.rg*2.;
            for (int i=0;i<9;i++) if (i != 4) q += texelFetch(shade, clamp(g+ivec2(i%3-1,i/3-1),ivec2(0),E), 0).rg*(i%2==1 ? 1. : .6); v.r = q.x/max(q.y,1e-3); }
          s *= min(v.r,1.);
        }
        c = neutral(rest+s); c = mix(c*12.92, 1.055*pow(max(c,vec3(1e-5)),vec3(1./2.4))-.055, step(.0031308,c)); c = clamp(c,0.,1.);
      }
      col = vec4(c*a, a + v.b*(1.-a));
    }`);

  /* ---------- data: what the morning needs first, the evening after ---------- */
  const tex = (unit, target = gl.TEXTURE_2D, filter = gl.NEAREST) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(target, t); for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(target, a, b); return t; };
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  const layers = tex(0, gl.TEXTURE_2D_ARRAY, gl.LINEAR); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.SRGB8_ALPHA8, N, N, nr + ns);
  const have = new Array(nr + ns).fill(false), breathe = () => new Promise((r) => setTimeout(r, 0));
  let queue = Promise.resolve();           // one upload at a time, each in its own task, so scrolling never waits for them
  const layer = (i) => pic(i < nr ? `r${i}${tag}.webp` : `s${i - nr}${tag}.webp`).then((b) => (queue = queue.then(breathe).then(() => { if (lost) return; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, layers); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, N, N, 1, gl.RGBA, gl.UNSIGNED_BYTE, b); b.close(); have[i] = true; })));
  const flat = (f, unit, fmt, ext, filter) => pic(f).then((b) => { tex(unit, gl.TEXTURE_2D, filter); gl.texImage2D(gl.TEXTURE_2D, 0, fmt, ext, gl.UNSIGNED_BYTE, b); b.close(); });
  let vao;
  const mesh = get('mesh.txt').then((r) => r.text()).then((x) => { const s = atob(x), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); }).then((buf) => {
    const d = new Uint8Array(buf), n = M.verts, t = M.tris * 3, q = new Uint16Array(n * 4), ix = new Uint32Array(t); let p = 0;
    for (let a = 0; a < 3; a++) { let s = 0; for (let i = 0; i < n; i++) { const v = d[p + i] | d[p + n + i] << 8; s += (v >>> 1) ^ -(v & 1); q[i * 4 + a] = s; } p += 2 * n; }
    let top = -1; for (let i = 0; i < t; i++) { const v = top + 1 - (d[p + i] | d[p + t + i] << 8 | d[p + 2 * t + i] << 16); ix[i] = v; if (v > top) top = v; }
    vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, q, gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pCast, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 3, gl.UNSIGNED_SHORT, false, 8, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW); gl.bindVertexArray(null);
  });
  const first = opt.first || [6.2, 10.6], need = (keys, off) => keys.map((h, i) => [h, i + off]).filter(([h], i) => (keys[i + 1] ?? 99) > first[0] && (keys[i - 1] ?? 0) < first[1]).map((x) => x[1]);
  const early = [...need(M.rest, 0), ...need(M.sun, nr)], uC = done(pCast), uS = done(pShade), uL = done(pLight);
  await Promise.all([mesh, flat(`z${tag}.webp`, 1, gl.RGB8, gl.RGB), flat(`a${tag}.webp`, 2, gl.R8, gl.RED, gl.LINEAR), flat('ao.webp', 3, gl.R8, gl.RED, gl.LINEAR), uC, uS, uL, ...early.map(layer)]);
  const C = await uC, V = await uS, U = await uL;

  /* ---------- the sun's own view ---------- */
  const smap = tex(4); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT16, MAP, MAP);
  const fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, smap, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('no shadow map');
  gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, smap); const smp = gl.createSampler();
  for (const [a, b] of [[gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.samplerParameteri(smp, a, b); gl.bindSampler(5, smp);
  const B = M.box, half = Math.max(B[3] - B[0], B[4] - B[1]) / 2 * 1.03, cu = (B[0] + B[3]) / 2, cv = (B[1] + B[4]) / 2, near = B[5] + .05, deep = near - Math.min(B[2], -9), c = M.cam;
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const view = (d) => { const l = Math.hypot(d[0], d[1]), a = [-d[1] / l, d[0] / l, 0], b = cross(d, a); return [a[0] / half, b[0] / half, -2 * d[0] / deep, 0, a[1] / half, b[1] / half, -2 * d[1] / deep, 0, a[2] / half, b[2] / half, -2 * d[2] / deep, 0, -cu / half, -cv / half, 2 * near / deep - 1, 1]; };
  const S = M.hi.map((v, i) => (v - M.lo[i]) / 4095), scaled = (m) => { const o = m.slice(); for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) { o[i * 4 + j] = m[i * 4 + j] * S[i]; } for (let j = 0; j < 4; j++) o[12 + j] = m[12 + j] + M.lo[0] * m[j] + M.lo[1] * m[4 + j] + M.lo[2] * m[8 + j]; return o; };

  let drawn = NaN, px = 0, sheet = null; const pad = gl.createFramebuffer();
  const fit = (want) => {                  // never more pixels than the screen shows
    want = Math.max(320, Math.min(N, Math.round(want || N))); if (want === px) return; px = canvas.width = canvas.height = want; drawn = NaN; if (sheet) gl.deleteTexture(sheet);
    sheet = tex(6); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, px, px); gl.bindFramebuffer(gl.FRAMEBUFFER, pad); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, sheet, 0);
  };
  for (const [p, W] of [[pShade, V], [pLight, U]]) { gl.useProgram(p); for (const [n, v] of [['layers', 0], ['zmap', 1], ['mask', 2], ['ground', 3], ['raw', 4], ['cmp', 5], ['shade', 6]]) if (W[n]) gl.uniform1i(W[n], v); gl.uniform2fv(W.zr, M.z); }
  gl.useProgram(pShade); gl.uniform3fv(V.o, c.origin); gl.uniform3fv(V.r, c.right.map((v) => v * c.span)); gl.uniform3fv(V.u, c.up.map((v) => v * c.span)); gl.uniform3fv(V.f, c.fwd);
  gl.uniform4f(V.k, half * 2, deep, Math.tan(.8 * rad), c.floor); gl.disable(gl.DITHER);
  const blank = gl.createVertexArray();
  const between = (keys, off, h) => {      // the two nearest layers that have arrived, and how far between them we are
    let a = -1, b = -1; keys.forEach((k, i) => { if (!have[i + off]) return; if (k <= h) a = i; else if (b < 0) b = i; }); if (a < 0) a = b; if (b < 0) b = a;
    return [a + off, b + off, a === b ? 0 : cl((h - keys[a]) / (keys[b] - keys[a]))];
  };
  const draw = (h) => {
    if (lost || h === drawn) return; drawn = h;
    const D = day(h), m = view(D.dir), R = between(M.rest, 0, h), Q = between(M.sun, nr, Math.min(h, 18.6));
    if (D.lum > .002) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, MAP, MAP); gl.enable(gl.DEPTH_TEST); gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.useProgram(pCast); gl.uniformMatrix4fv(C.m, false, scaled(m)); gl.bindVertexArray(vao); gl.drawElements(gl.TRIANGLES, M.tris * 3, gl.UNSIGNED_INT, 0); gl.disable(gl.DEPTH_TEST);
    }
    gl.viewport(0, 0, px, px); gl.bindVertexArray(blank);
    for (const [p, W, to] of [[pShade, V, pad], [pLight, U, null]]) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, to); if (!to) { gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, sheet); }
      gl.useProgram(p); gl.uniform1f(W.side, px); gl.uniform3fv(W.sun, D.sun); gl.uniform4f(W.pick, R[0], R[1], Q[0], Q[1]); gl.uniform2f(W.blend, R[2], Q[2]); gl.uniform3f(W.lamp, M.mr, M.ms, D.lum);
      if (to) { gl.uniformMatrix4fv(W.m, false, m); gl.uniform3fv(W.L, D.dir); gl.uniform1f(W.skyl, D.sky); } gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
  };
  const rest = Promise.all(have.map((v, i) => (early.includes(i) ? 0 : layer(i)))).then(() => { drawn = NaN; if (opt.onmore) opt.onmore(); });
  rest.catch(() => {});
  let scale = 1, asked = opt.px; fit(asked);
  const it = { draw, size: N, all: rest, gl, small: false, fit(w) { asked = w; fit(w * scale); }, lower() { it.small = true; scale = .7; fit((asked || N) * scale); } };
  return it;
};
