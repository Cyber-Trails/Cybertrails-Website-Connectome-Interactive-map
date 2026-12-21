// CIPHER Connectome map (OB13, Loy 2026-11-09): ONE three.js r170 WebGL scene built on her picture.
// Layers: (1) her picture, drawn raw into the frame (its centre core is never bloomed, tinted or covered; the health
// embers sit only in its deepest holes); (2) the light layers in front of it (depth glow, dust, hairlines, nodes,
// metal status rings), rendered with bloom and added on top, masked out of the core; (3) lens lenses over the bulbs and
// the info card that refract the live frame, flex and flare on hover. An off-axis camera keeps the picture plane fixed
// while the layers in front lean toward the cursor, so the core stays her exact pixels while everything around it moves.
// HTML is used only for crisp text sitting exactly on its 3D object.
// CW1 (website copy, Loy 2026-11-14): alive and movable. Every part stays lit in its own colour in every state; one
// gentle sway field moves her picture's branches and bulbs, the light layers and every node together (never the core);
// in the free graph every node AND the core can be dragged (the core is her exact drawn core, moved as a sprite cut from
// the picture; "Back to tree" glides it home); the info card is a floating milky pearl card.
(() => {
  'use strict';
  const { THREE, EffectComposer, RenderPass, UnrealBloomPass, RoomEnvironment } = window.C3;
  THREE.ColorManagement.enabled = false;                 // colours are her picture's own display values
  const $ = (id) => document.getElementById(id);
  const cv = $('map');
  const RM = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const LOW = (navigator.hardwareConcurrency || 8) <= 4 || Math.min(screen.width, screen.height) < 700;
  const ST = { s: 1, ox: 0, oy: 0, fit: 1, dpr: 1, W: 0, H: 0, open: new Map(), sel: null, hover: null, hoverT: 0,
    health: { level: 'normal', current: false, overall: 'UNKNOWN' }, t0: performance.now(), ready: false,
    mx: 0, my: 0, lx: 0, ly: 0, low: LOW, fps: [], pad: 0, view: 'tree', freeK: 0, freeT: 0, mvP: 1, mvTo: 1, mvLast: 0 };
  let D = null, N = {}, KIDS = {}, OWNER = {}, LINKS = {}, BULB = {}, POS = {}, XL = {};
  // OB13 F6: POS is the tree layout (home). SIM holds live positions while something moves (an elastic drag in the
  // tree, or the free graph); P(id) is where a node is drawn right now.
  let SIM = null, freeLines = null;
  let liveRT = null, liveScene = null, liveMat = null, livePts = null, liveQuad = null;   // CW1c / CW1d
  const TREE_KINDS = new Set(['dendrite', 'branch', 'domain']);
  // CW1h: THE TREE STAYS ON ITS STAND. In the tree view the trunk, the core and the platform never move; bulbs, their
  // dendrites / tendrils and opened items are dragged anywhere and STAY there (TL: the viewer's places, TB: bends of her
  // branches, TMB: bends of page fibres). An opened item follows its bulb. Reset (or Back to tree) returns everything.
  const TL = new Map(), TB = [], TMB = new Map();
  let FD = null;                                        // a fibre being held (tree or free graph)
  const bendStore = () => (ST.view === 'tree' ? TB : (SIM && SIM.bends) || []);   // her branches' bends in this view
  const mbStore = () => (ST.view === 'tree' ? TMB : SIM && SIM.mbend);            // page fibres' bends in this view
  // CW2 (Loy 2026-12-04): THE WHOLE TREE MOVES, THE FLOOR STAYS. TS is the whole tree's shift (picture px) in the tree
  // view: the viewer takes CIPHER (or empty space) and the whole tree follows, the bulbs on springs; let go, it stays.
  // TL keeps a dropped part's place relative to the tree, so a moved tree carries its dropped parts along.
  const TS = { x: 0, y: 0 };
  const tsOn = () => TS.x !== 0 || TS.y !== 0;
  const TS_W = 11, TS_Z = 0.85;                         // CW2b: the tree's follow spring (rad/s, damping): ~5 % overshoot, settles in ~0.6 s
  function homeOf(id) {                                 // tree view: where a node rests now (the viewer's place, else hers)
    const h = POS[id]; if (!h) return h;
    const t = TL.get(id); if (t) return { x: t.x + TS.x, y: t.y + TS.y, z: h.z, r: h.r, side: h.side, parent: h.parent, i: h.i };
    const o = h.parent; if (o == null || !POS[o]) return tsOn() ? { x: h.x + TS.x, y: h.y + TS.y, z: h.z, r: h.r, side: h.side, parent: h.parent, i: h.i } : h;
    const p = P(o); if (!p || (p.x === POS[o].x && p.y === POS[o].y)) return h;
    return { x: h.x + p.x - POS[o].x, y: h.y + p.y - POS[o].y, z: h.z, r: h.r, side: h.side, parent: o, i: h.i };
  }
  const P = (id) => (SIM && SIM.n.get(id)) || ((TL.size || tsOn()) && ST.view === 'tree' ? homeOf(id) : POS[id]);
  // CW1: the sway field (picture px). Zero on and around the core, growing outward; slow (periods of 11-23 s). The same
  // formula runs in the shaders (SWAY_GLSL), so the picture, the light and the nodes move as one. Reduced motion: none.
  const smooth = (e0, e1, x) => { const u = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return u * u * (3 - 2 * u); };
  // CW1f: HOLD-STILL SWITCH (the home-page dive lands on the map magnified up to 3.5x). The motion level (0..1) scales
  // the sway and the cursor lean together. still(false) eases it back in over 2.0 s, still(true) settles it over 1.0 s,
  // both on a smoothstep curve; a call mid-ease turns round from where it is, so nothing ever snaps.
  const MV_IN = 2.0, MV_OUT = 1.0;
  const mvLevel = () => smooth(0, 1, ST.mvP);
  function stepStill(now) {
    const dt = Math.min(0.1, Math.max(0, (now - (ST.mvLast || now)) / 1000)), p0 = ST.mvP; ST.mvLast = now;
    if (ST.mvTo > p0) ST.mvP = Math.min(ST.mvTo, p0 + dt / MV_IN); else if (ST.mvTo < p0) ST.mvP = Math.max(ST.mvTo, p0 - dt / MV_OUT);
    if (ST.mvP !== p0) ST.dyn = true;                     // redraw the nodes on every step, so the last one lands exactly at rest
  }
  function still(on) {
    if (typeof on !== 'boolean') return ST.mvTo === 0;  // no argument: report the current state
    ST.mvTo = on ? 0 : 1;
    if (!ST.ready) ST.mvP = ST.mvTo;                     // nothing drawn yet: start in that state
    return on;
  }
  const swayAmp = () => (RM ? 0 : (ST.low ? 5 : 7) * mvLevel());
  // CW1j: THE TREE STANDS ON ITS BASE. In the tree view the trunk under the core (with the Security First bulb on it) is
  // held like the core and the floor: it never sways and the living field never bends it, so the tree never slides on
  // its base. Branches and bulbs off the trunk keep their gentle life. dx, dy: picture px from the core's centre.
  const STAND = { half: 70, edge: 130, top: -10, topIn: 40 };
  const standLock = (dx, dy) => SW.uSwLk.value * (1 - smooth(STAND.half, STAND.edge, Math.abs(dx))) * smooth(D.core.r + STAND.top, D.core.r + STAND.topIn, dy);
  function swayAt(x, y, cx, cy, t) {
    const A = swayAmp(); if (!A) return [0, 0];
    const dx = x - cx, dy = y - cy, L = Math.hypot(dx, dy), R = D.core.r;
    const w = smooth(R + 30, R + 330, L) * (1 + Math.min(0.6, Math.max(0, (L - R - 330) / 900))) * (1 - smooth(640, 740, dy)) * (1 - standLock(dx, dy));   // the floor platform never sways (CW1j: nor the trunk)
    if (w <= 0) return [0, 0];
    const a = Math.atan2(dy, dx);
    return [A * w * (0.7 * Math.sin(t * 0.55 + a * 2 + L * 0.006) + 0.3 * Math.sin(t * 0.31 + a * 3 - L * 0.004)),
            A * w * (0.7 * Math.cos(t * 0.47 + a * 2 + L * 0.005) + 0.3 * Math.cos(t * 0.27 - a * 2 + L * 0.003))];
  }
  const SWAY_GLSL = `uniform float uSwA, uSwT, uSwLk; uniform vec3 uSwC;
    float standLk(vec2 d, float R){ return uSwLk * (1.0 - smoothstep(${STAND.half.toFixed(1)}, ${STAND.edge.toFixed(1)}, abs(d.x))) * smoothstep(R + (${STAND.top.toFixed(1)}), R + ${STAND.topIn.toFixed(1)}, d.y); }
    vec2 swayC(vec2 P, vec2 C){ if (uSwA <= 0.0) return vec2(0.0); vec2 d = P - C; float L = length(d), R = uSwC.z;
      float w = smoothstep(R + 30.0, R + 330.0, L) * (1.0 + clamp((L - R - 330.0) / 900.0, 0.0, 0.6)) * (1.0 - smoothstep(640.0, 740.0, d.y)) * (1.0 - standLk(d, R)); if (w <= 0.0) return vec2(0.0);
      float a = atan(d.y, d.x), t = uSwT;
      return uSwA * w * vec2(0.7 * sin(t * 0.55 + a * 2.0 + L * 0.006) + 0.3 * sin(t * 0.31 + a * 3.0 - L * 0.004),
                             0.7 * cos(t * 0.47 + a * 2.0 + L * 0.005) + 0.3 * cos(t * 0.27 - a * 2.0 + L * 0.003)); }
    vec2 sway(vec2 P){ return swayC(P, uSwC.xy); }`;
  const SW = { uSwA: { value: 0 }, uSwT: { value: 0 }, uSwC: { value: null }, uSwLk: { value: 1 } };   // CW1j: uSwLk = how much the stand is held (tree view 1)   // shared by every swaying material
  // CW1c: LIVING BRANCHES. In the free graph her branches are drawn by code, from her own painted pixels, and they live:
  // every point belongs (softly) to the branch running from the core to a bulb, follows that branch's frame when the
  // core or the bulb moves (stretching between them, turning with them beyond the bulb), bends with a spring lag while
  // things move, and sways. Near the core it moves with the core (the trunk stays attached); the floor never moves.
  // In the tree view nothing has moved, so the field is exactly the identity and her painting is shown untouched.
  const LVN = 16, LVBN = 12, V2 = () => new THREE.Vector2();
  const LV = { uLvK: { value: 0 }, uLvN: { value: 0 }, uLvR: { value: 100 }, uLvFloor: { value: V2() }, uLvRootMv: { value: 0 }, uLvAnchor: { value: V2() }, uLvOff: { value: V2() },
    uLvC0: { value: V2() }, uLvC1: { value: V2() }, uLvCL: { value: V2() },
    uLvB0: { value: Array.from({ length: LVN }, V2) }, uLvB1: { value: Array.from({ length: LVN }, V2) }, uLvBL: { value: Array.from({ length: LVN }, V2) },
    // CW1g: the viewer's bends (free graph): a point pulled on a branch / tendril stays where it is put. Per bend:
    // Bd = (grabbed point in her picture px, offset), Bs = (branch, reach sigma, bulb radius, 0)
    uLvBox: { value: new THREE.Vector4(0, 0, 1, 1) },
    uLvBR: { value: new Array(LVN).fill(0) },            // CW1g: each branch's bulb (disc + glow) radius: it moves whole    // CW1g: what the living canvas covers (x0, y0, w, h), around her picture
    uLvNB: { value: 0 }, uLvBd: { value: Array.from({ length: LVBN }, () => new THREE.Vector4()) }, uLvBs: { value: Array.from({ length: LVBN }, () => new THREE.Vector4()) } };
  const LV_SIG2 = 2 * 55 * 55;                           // how wide a branch's hold is (picture px)
  const LIV_GLSL = `uniform float uLvK, uLvR, uLvRootMv; float lvRoot = 0.0;
    float goldOf(vec3 c){ return smoothstep(0.004, 0.02, c.r - c.b); }   // CW2c: any gold (her roots and their glow; the floor is blue)
    float rootOf(vec3 c){ return smoothstep(0.02, 0.08, c.r - c.b) * smoothstep(0.03, 0.10, c.r); }   // CW2b: her gold roots (the floor is blue)
     uniform int uLvN; uniform vec2 uLvC0, uLvC1, uLvCL, uLvFloor, uLvAnchor, uLvOff;
    uniform vec2 uLvB0[${LVN}]; uniform vec2 uLvB1[${LVN}]; uniform vec2 uLvBL[${LVN}];
    uniform int uLvNB; uniform vec4 uLvBd[${LVBN}]; uniform vec4 uLvBs[${LVBN}]; uniform vec4 uLvBox; uniform float uLvBR[${LVN}];
    vec2 lvSeg(vec2 P, vec2 C0, vec2 B0, vec2 C1, vec2 B1, float rb, float sd){   // a branch runs from the core's RIM to its bulb
      vec2 A0 = C0 + normalize(B0 - C0) * uLvR, A1 = C1 + normalize(B1 - C1 + vec2(1e-4)) * uLvR;
      vec2 d0 = B0 - A0, d1 = B1 - A1; float L0 = max(length(d0), 1.0), L1 = max(length(d1), 1.0);
      vec2 u0 = d0 / L0, u1 = d1 / L1, n0 = vec2(-u0.y, u0.x), n1 = vec2(-u1.y, u1.x), q = P - A0;
      float s = dot(q, u0), n = dot(q, n0), K0 = max(L0 - rb, 1.0), K1 = max(L1 - rb, 1.0);
      if (s < 0.0) return A1 + u1 * s + n1 * n;
      if (s < K0) { float m = s * K1 / K0, bw = sd * min(0.12 * max(L1 - L0, 0.0), 0.2 * K1) * sin(3.14159265 * m / K1);   // CW1h: stretched, it bows a little
        return A1 + u1 * m + n1 * (n + bw); }   // CW1g: the branch stretches up to the bulb's near rim ...
      return A1 + u1 * (K1 + s - K0) + n1 * n; }              // ... and the bulb itself (and beyond) moves whole, never smeared
    vec2 live(vec2 P){
      if (uLvN == 0 || uLvK <= 0.0) return P;                 // tree view: exactly her painting's places
      float e = max(0.0, length(P - uLvC0) - uLvR * 1.05) / 45.0, wc = 3.0 * exp(-e * e) + 1e-4, ws = wc;
      vec2 acc = (P + uLvC1 - uLvC0) * wc; float wb[${LVN}]; for (int i = 0; i < ${LVN}; i++) wb[i] = 0.0;
      for (int i = 0; i < ${LVN}; i++) { if (i >= uLvN) break;
        vec2 B0 = uLvB0[i], d0 = B0 - uLvC0; float L0 = max(length(d0), 1.0); vec2 u0 = d0 / L0;
        float t = dot(P - uLvC0, u0) / L0; if (t < 0.0) continue;
        float n = abs(dot(P - uLvC0, vec2(-u0.y, u0.x))), dist = t <= 1.0 ? n : min(length(P - B0), n + (t - 1.0) * L0 * 0.5);
        float w = exp(-dist * dist / ${LV_SIG2.toFixed(1)}); if (w < 1e-5) continue; wb[i] = w;
        float sd = mod(float(i), 2.0) < 0.5 ? 1.0 : -1.0;   // CW1h: each branch bows to its own side, always the same
        vec2 now = lvSeg(P, uLvC0, B0, uLvC1, uLvB1[i], uLvBR[i], sd), lag = lvSeg(P, uLvC0, B0, uLvCL, uLvBL[i], uLvBR[i], sd);
        acc += mix(now, lag, 0.7 * sin(3.14159 * clamp(t, 0.0, 1.0))) * w; ws += w; }
      for (int k = 0; k < ${LVBN}; k++) { if (k >= uLvNB) break;     // CW1g: the viewer's bends, each on its own branch
        vec4 bd = uLvBd[k], bs = uLvBs[k]; int bi = int(bs.x + 0.5); float wk = wb[bi]; if (wk < 1e-5) continue;
        vec2 dq = P - bd.xy; float g = exp(-dot(dq, dq) / (2.0 * bs.y * bs.y)) * smoothstep(uLvR * 1.05, uLvR * 1.05 + 30.0, length(P - uLvC0))
          * smoothstep(bs.z, bs.z + 25.0, length(P - uLvB0[bi]));
        acc += bd.zw * g * min(ws, wk / max(bs.w, 1e-3)); }   // never more than the held point's own share: no overshoot
      vec2 r = mix(acc / ws, P + uLvC1 - uLvC0, max(smoothstep(uLvAnchor.x, uLvAnchor.y, P.y), standLk(P - uLvC0, uLvR)));
      return mix(r, P, smoothstep(uLvFloor.x, uLvFloor.y, P.y) * (1.0 - lvRoot)); }`;   // CW2b: her roots are not floor: they travel with the tree   // CW2: the floor platform never moves (it stays painted where it is)   // CW1j: and the trunk   // CW1d: the floor is part of the tree: it travels with the core
  const LVW = new Float32Array(LVN); let LVWS = 1;     // CW1g: the last liveJS point's branch weights and their sum
  function liveJS(x, y, floor) {                         // the same field on the CPU (for the light pulses); floor: a floor light (CW2b)
    const n = LV.uLvN.value; if (!n || LV.uLvK.value <= 0) return [x, y];
    const C0 = LV.uLvC0.value, C1 = LV.uLvC1.value, CL = LV.uLvCL.value, R = LV.uLvR.value, F = LV.uLvAnchor.value;
    const seg = (C, B1, B0, ux, uy, L0, t, nn, rb, sd) => {  // (t, nn, L0 measured from the core's rim, as in the shader)
      const cl = Math.max(Math.hypot(B1.x - C.x, B1.y - C.y), 1e-4), A1 = { x: C.x + (B1.x - C.x) / cl * R, y: C.y + (B1.y - C.y) / cl * R };
      const dx = B1.x - A1.x, dy = B1.y - A1.y, L1 = Math.max(Math.hypot(dx, dy), 1), vx = dx / L1, vy = dy / L1;
      const s = t * L0, K0 = Math.max(L0 - rb, 1), K1 = Math.max(L1 - rb, 1);
      if (s < 0) return [A1.x + vx * s - vy * nn, A1.y + vy * s + vx * nn];
      if (s < K0) { const m = s * K1 / K0, bw = sd * Math.min(0.12 * Math.max(L1 - L0, 0), 0.2 * K1) * Math.sin(Math.PI * m / K1), q = nn + bw;   // CW1h: the bow, as in the shader
        return [A1.x + vx * m - vy * q, A1.y + vy * m + vx * q]; }   // CW1g: as in the shader
      const m = K1 + s - K0; return [A1.x + vx * m - vy * nn, A1.y + vy * m + vx * nn];
    };
    const e = Math.max(0, Math.hypot(x - C0.x, y - C0.y) - R * 1.05) / 45, wc = 3 * Math.exp(-e * e) + 1e-4;
    let ax = (x + C1.x - C0.x) * wc, ay = (y + C1.y - C0.y) * wc, ws = wc; const wb = LVW; wb.fill(0);
    for (let i = 0; i < n; i++) {
      const B0 = LV.uLvB0.value[i], dx = B0.x - C0.x, dy = B0.y - C0.y, L0 = Math.max(Math.hypot(dx, dy), 1), ux = dx / L0, uy = dy / L0;
      const qx = x - C0.x, qy = y - C0.y, t = (qx * ux + qy * uy) / L0; if (t < 0) continue;
      const nn = qx * -uy + qy * ux, an = Math.abs(nn), dist = t <= 1 ? an : Math.min(Math.hypot(x - B0.x, y - B0.y), an + (t - 1) * L0 * 0.5);
      const w = Math.exp(-dist * dist / LV_SIG2); if (w < 1e-5) continue; wb[i] = w;
      const Lr = Math.max(L0 - R, 1), tr = (qx * ux + qy * uy - R) / Lr;   // from the rim
      const rb = LV.uLvBR.value[i], sd = i % 2 ? -1 : 1, a = seg(C1, LV.uLvB1.value[i], B0, ux, uy, Lr, tr, nn, rb, sd), b = seg(CL, LV.uLvBL.value[i], B0, ux, uy, Lr, tr, nn, rb, sd);
      const k = 0.7 * Math.sin(Math.PI * Math.max(0, Math.min(1, t)));
      ax += (a[0] + (b[0] - a[0]) * k) * w; ay += (a[1] + (b[1] - a[1]) * k) * w; ws += w;
    }
    for (let k = 0; k < LV.uLvNB.value; k++) {           // CW1g: the viewer's bends (as in the shader)
      const bd = LV.uLvBd.value[k], bs = LV.uLvBs.value[k], bi = Math.round(bs.x), wk = wb[bi]; if (!(wk >= 1e-5)) continue;
      const B0 = LV.uLvB0.value[bi], dx = x - bd.x, dy = y - bd.y;
      const g = Math.exp(-(dx * dx + dy * dy) / (2 * bs.y * bs.y)) * smooth(R * 1.05, R * 1.05 + 30, Math.hypot(x - C0.x, y - C0.y)) * smooth(bs.z, bs.z + 25, Math.hypot(x - B0.x, y - B0.y));
      const sh = Math.min(ws, wk / Math.max(bs.w, 1e-3)); ax += bd.z * g * sh; ay += bd.w * g * sh;
    }
    LVWS = ws;
    const fl = Math.max(smooth(F.x, F.y, y), standLock(x - C0.x, y - C0.y));   // CW1j: the trunk is held like the floor
    const rx = ax / ws + (x + C1.x - C0.x - ax / ws) * fl, ry = ay / ws + (y + C1.y - C0.y - ay / ws) * fl, FF = LV.uLvFloor.value, ff = smooth(FF.x, FF.y, y) * (floor ? 1 : 1 - LV.uLvRootMv.value);   // CW2b: only the floor's own lights stay; strands and pulses are roots
    return [rx + (x - rx) * ff, ry + (y - ry) * ff];                                // CW2: the floor platform never moves
  }
  const coreNow = () => P(D.core.node) || D.core;                                  // where the core is right now
  // V(id): where a node is DRAWN (its place plus the sway). The physics keeps using P(id); a node being dragged does not sway.
  let NOSW = false;                                     // CW1g test hook only: read a place without the sway
  function V(id) {
    const p = P(id); if (!p || NOSW || !swayAmp() || (SIM && SIM.pin && SIM.pin.id === id) || id === D.core.node) return p;
    const c = coreNow(), [dx, dy] = swayAt(p.x, p.y, c.x, c.y, ST.swT || 0);
    return { x: p.x + dx, y: p.y + dy, z: p.z, r: p.r, side: p.side, born: p.born };
  }
  let GAP = 300;                                         // OB13 F8: the gold-free distance around the core (picture px)
  let renderer, camera, baseScene, overScene, composer, finalQuad, finalScene, finalCam, baseRT, baseMat, emberGroup;
  let dendLines;                                         // OB13 F9: the long flowing dendrites (light layer, tree view)
  let crownLines, dust, depthGlow, ringGroup, nodePoints, hairGroup, synGroup, overGroup;
  const texL = new THREE.TextureLoader();

  // ------------------------------------------------------------------ data (status, structure, colours)
  function ringKind(n) {                       // OB3 meaning: full = verified live, half = built / held, dotted = planned
    const s = String(n.status || '').toLowerCase();
    if (!s) return 0;
    if (s.includes('verified') || s.includes('owner-accepted')) return 1;
    if (s.includes('in revision')) return 0;
    if (/^(built|deployed|partial|recorded as deployed|allowlist deployed)/.test(s) || s.includes('held')) return 2;
    if (/^(proposed|approved|not built|planned)/.test(s)) return 3;
    return 0;
  }
  function aggRing(id, depth) {
    const own = ringKind(N[id] || {});
    if (own || depth > 2) return own;
    const ks = (KIDS[id] || []).map((k) => aggRing(k, depth + 1)).filter(Boolean);
    if (!ks.length) return 0;
    if (ks.every((k) => k === 1)) return 1;
    if (ks.every((k) => k === 3)) return 3;
    return 2;
  }
  function build(data) {
    D = data; N = {}; KIDS = {}; LINKS = {}; OWNER = {}; BULB = {}; GAP = (D.map && D.map.free_gold_gap_px) || 300;
    D.nodes.forEach((n) => { N[n.id] = n; });
    const top = (id) => N[id] && ['core', 'part', 'domain'].includes(N[id].type);
    D.links.forEach((l) => {
      const a = l.source, b = l.target;
      if (!N[a] || !N[b]) return;
      (LINKS[a] = LINKS[a] || []).push([b, l.kind]);
      (LINKS[b] = LINKS[b] || []).push([a, l.kind]);
      if (['dendrite', 'branch', 'domain', 'governs'].includes(l.kind) && !top(b)) {
        if (l.kind === 'governs' && top(a)) return;
        KIDS[a] = KIDS[a] || [];
        if (!KIDS[a].includes(b)) KIDS[a].push(b);
      }
    });
    D.bulbs.forEach((b) => { if (N[b.node]) BULB[b.node] = b; });
    BULB[D.core.node] = { x: D.core.x, y: D.core.y, r: D.core.r, slot: 'core', node: D.core.node };
    const q = Object.keys(BULB);
    q.forEach((b) => { OWNER[b] = b; });
    for (let h = 0; h < q.length; h++) (KIDS[q[h]] || []).forEach((k) => { if (!OWNER[k]) { OWNER[k] = OWNER[q[h]]; q.push(k); } });
    Object.values(BULB).forEach((b) => { POS[b.node] = { x: b.x, y: b.y, z: 0, r: bulbR(b) }; });
    // OB13 F3: links between Parts are recorded on the items inside them (controls, chapters), not on the Part node:
    // count every non-tree link whose two ends live under different bulbs
    XL = {};
    D.links.forEach((l) => {
      if (TREE_KINDS.has(l.kind)) return;
      const a = OWNER[l.source], b = OWNER[l.target];
      if (!a || !b || a === b) return;
      [[a, b], [b, a]].forEach(([x, y]) => { const m = (XL[x] = XL[x] || {}); m[y] = (m[y] || 0) + 1; });
    });
    const C = D.colours;
    $('domKey').innerHTML = Object.entries(D.domain_words).map(([k, w]) => `<i class="sw" style="color:${C[k]}"></i>${w}`).join('') +
      `<i class="sw" style="color:${C.gold}"></i>Security First` +
      (D.mode === 'private' && C.secret ? `<i class="sw" style="color:${C.secret}"></i>private` : '');
    $('mode').textContent = D.mode === 'private' ? 'PRIVATE' : 'PUBLIC';
  }
  const bulbR = (b) => (b.slot === 'core' ? b.r : (b.keep_size || b.gold ? b.r : b.r * (D.small_scale || 0.6)));
  function colourOf(id) {
    const n = N[id] || {}, C = D.colours;
    if (D.mode === 'private' && n.secret && C.secret) return C.secret;
    const ob = BULB[id] || BULB[OWNER[id]];                // Security First: the gold base bulb, its roots and controls
    if ((ob && ob.gold) || ['control', 'requirement', 'bundle'].includes(n.type) || n.role === 'security') return C.gold;
    const d = n.domain || (N[OWNER[id]] || {}).domain;
    if (d && C[d]) return C[d];
    return C.hairline;
  }
  const col3 = (hex) => new THREE.Color(hex);
  const W3 = (x, y, z) => new THREE.Vector3(x - D.size[0] / 2, D.size[1] / 2 - y, z || 0);   // picture px -> scene
  function outward(x, y) { const dx = x - D.core.x, dy = y - D.core.y, L = Math.hypot(dx, dy) || 1; return [dx / L, dy / L]; }
  function prng(seed) { let x = 0; for (const c of seed) x = (x * 31 + c.charCodeAt(0)) >>> 0; return () => ((x = (x * 1664525 + 1013904223) >>> 0) / 4294967296); }

  // ------------------------------------------------------------------ opened items: tidy columns beside their bulb
  function placeKids(id) {
    const p = POS[id], kids = (KIDS[id] || []).slice(0, 36);
    if (!p || !kids.length) return [];
    const isCore = id === D.core.node, isBulb = !!BULB[id];
    let side = p.x >= D.core.x ? 1 : -1;
    if (!isBulb) side = p.x >= (POS[p.parent] || D.core).x ? 1 : -1;
    if (isCore) side = -1;
    const per = 18, gap = 14, dx0 = isCore ? D.core.r + 70 : (isBulb ? p.r + 80 : 70);
    const x0 = p.x + side * dx0;
    if (x0 > D.size[0] - 160 || x0 < 160) side = -side;
    const out = [];
    kids.forEach((k, i) => {
      const c = Math.floor(i / per), j = i % per, inCol = Math.min(per, kids.length - c * per), sd = c === 0 ? side : -side;
      let x = p.x + sd * dx0;
      if (x < 10 || x > D.size[0] - 10) x = p.x + side * (dx0 + 150);
      const topY = Math.max(14, Math.min(D.size[1] - 14 - (inCol - 1) * gap, p.y - (inCol - 1) / 2 * gap));
      const y = topY + j * gap;
      if (Math.hypot(x - D.core.x, y - D.core.y) < D.core.r + 14) x = D.core.x + sd * (D.core.r + 16);
      POS[k] = { x, y, z: 14 + (isBulb ? 0 : 6), r: 2.6, parent: id, i, side: x >= p.x ? 1 : -1 };
      out.push(k);
    });
    return out;
  }
  function openNode(id, now) {
    if (!N[id] || ST.open.has(id) || !POS[id]) return;
    ST.open.set(id, { t0: now ?? performance.now(), kids: placeKids(id) });
    if (SIM && SIM.mode === 'tree') SIM = treeSim(SIM);
    rebuildHair();
  }
  function closeNode(id) {
    const o = ST.open.get(id); if (!o) return;
    o.kids.forEach((k) => closeNode(k));
    ST.open.delete(id);
    if (SIM && SIM.mode === 'tree') SIM = treeSim(SIM);
    rebuildHair();
  }
  function revealed() { const v = new Set(Object.keys(BULB)); ST.open.forEach((o) => o.kids.forEach((k) => v.add(k))); return v; }
  const shown = () => (ST.view === 'tree' || !SIM ? revealed() : new Set(SIM.n.keys()));

  // ------------------------------------------------------------------ view: s / ox / oy as in a 2D map; camera derived
  const FOV = 30, TANH = Math.tan(FOV / 2 * Math.PI / 180);
  function resize() {
    ST.freeFitS = null;                                  // CW1i: a new screen size: the free graph's fitted scale is measured again
    ST.dpr = Math.min(window.devicePixelRatio || 1, ST.low ? 1.5 : 2);
    ST.W = window.innerWidth; ST.H = window.innerHeight;
    renderer.setPixelRatio(ST.dpr); renderer.setSize(ST.W, ST.H, false);
    baseRT.setSize(Math.round(ST.W * ST.dpr), Math.round(ST.H * ST.dpr)); composer.setSize(ST.W, ST.H);
    ST.pad = ST.H > D.size[1] ? 0 : 40;
    const fit = Math.min(ST.W / D.size[0], (ST.H - ST.pad) / D.size[1]);
    const first = !ST.ready, rel = ST.s / ST.fit;
    ST.fit = fit;
    if (first || rel <= 1.0001) home(); else ST.s = fit * rel;
    if (TIPUI.built && ST.view === 'tree' && !treeMoved()) { TIPUI.built = 0; TIPUI.want = 3; }   // CW2: the tendrils find room again round the names
  }
  // Loy 2026-12-14: on a phone the tree sits a little lower, clear of the title block at the top (only when there is spare height; never on a wide screen)
  const dropPx = () => (ST.W <= 860 && ST.H > ST.W && ST.H - D.size[1] * ST.fit > 120) ? Math.round(ST.H * 0.045) : Math.round(ST.H * 0.06);   // 2026-12-20 (Loy): on a computer the whole picture sits lower too: more room above the tree   // 2026-12-20 (Loy): on a computer too the whole tree sits lower, so no branch is cut off at the top (the floor simply runs a little past the bottom edge)
  function home() { ST.fly = null; ST.target = null; ST.s = ST.fit; ST.ox = Math.round((ST.W - D.size[0] * ST.s) / 2); ST.oy = Math.round((ST.H - D.size[1] * ST.s) / 2 + ST.pad / 2 + dropPx()); }
  function glideHome() {
    const s = ST.fit, ox = Math.round((ST.W - D.size[0] * s) / 2), oy = Math.round((ST.H - D.size[1] * s) / 2 + ST.pad / 2 + dropPx());
    ST.fly = { t0: performance.now(), from: [ST.s, ST.ox, ST.oy], to: [s, ox, oy] }; ST.target = null;
  }
  const toWorld = (x, y) => [(x - ST.ox) / ST.s, (y - ST.oy) / ST.s];
  function toScreen(x, y, z) {                           // picture px (+ depth) -> screen px, with the camera's lean
    if (!z) return [x * ST.s + ST.ox, y * ST.s + ST.oy];
    const v = W3(x, y, z).project(camera);
    return [(v.x + 1) / 2 * ST.W, (1 - v.y) / 2 * ST.H];
  }
  function zoomAt(f, sx, sy, now) {
    const T = ST.target || { s: ST.s, ox: ST.ox, oy: ST.oy };
    const ns = Math.max(ST.fit * 0.8, Math.min(ST.fit * 8, T.s * f));
    const wx = (sx - T.ox) / T.s, wy = (sy - T.oy) / T.s;
    ST.fly = null; ST.target = { s: ns, ox: sx - wx * ns, oy: sy - wy * ns };
    if (now) { ST.s = ns; ST.ox = ST.target.ox; ST.oy = ST.target.oy; ST.target = null; autoOpen(); }
  }
  function autoOpen() {
    if (ST.view !== 'tree') return;
    if (ST.s / ST.fit < (D.map.open_zoom || 2.2)) return;
    const [cx, cy] = toWorld(ST.W / 2, ST.H / 2);
    let best = null, bd = 1e9;
    Object.keys(BULB).forEach((id) => { const p = POS[id], d = Math.hypot(p.x - cx, p.y - cy); if (d < bd) { bd = d; best = id; } });
    if (best && bd * ST.s < 180) openNode(best);
  }
  function flyTo(id) {
    const o = ST.open.get(id); if (!o || !o.kids.length) return;
    const at = (k) => P(k) || POS[k];                    // CW1h: where they are now (the viewer may have moved them)
    const xs = [at(id).x, ...o.kids.map((k) => at(k).x)], ys = [at(id).y, ...o.kids.map((k) => at(k).y)];
    const L = o.kids.some((k) => POS[k].side < 0), R = o.kids.some((k) => POS[k].side > 0);
    const minx = Math.min(...xs) - (L ? 190 : 20), maxx = Math.max(...xs) + (R ? 190 : 20), miny = Math.min(...ys) - 30, maxy = Math.max(...ys) + 30;
    const s = Math.max(ST.s, Math.min(ST.fit * 3, Math.min(ST.W / (maxx - minx), ST.H / (maxy - miny))));
    const cx = (minx + maxx) / 2, cy = (miny + maxy) / 2;
    ST.fly = { t0: performance.now(), from: [ST.s, ST.ox, ST.oy], to: [s, ST.W / 2 - cx * s, ST.H / 2 - cy * s] };
  }
  const ln = (x) => Math.log2(x) * Math.LN2;
  const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 - Math.pow(1 - t, 3));
  function stepView(now) {
    const prev = [ST.s, ST.ox, ST.oy];
    if (ST.target) {
      const T = ST.target, want = ST.s + (T.s - ST.s) * 0.12;
      const ns = Math.max(ST.s / 1.02, Math.min(ST.s * 1.02, want)), k = Math.abs(T.s - ST.s) > 1e-9 ? (ns - ST.s) / (T.s - ST.s) : 1;
      ST.s = ns; ST.ox += (T.ox - ST.ox) * k; ST.oy += (T.oy - ST.oy) * k;
      if (Math.abs(T.s - ST.s) / T.s < 0.002) { ST.s = T.s; ST.ox = T.ox; ST.oy = T.oy; ST.target = null; autoOpen(); }
    }
    if (ST.fly) {
      const u = Math.min(1, (now - ST.fly.t0) / (RM ? 700 : 1400)), f = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
      const a = ST.fly.from, b = ST.fly.to;
      ST.s = a[0] + (b[0] - a[0]) * f; ST.ox = a[1] + (b[1] - a[1]) * f; ST.oy = a[2] + (b[2] - a[2]) * f;
      if (f >= 1) { ST.fly = null; ST.target = { s: b[0], ox: b[1], oy: b[2] }; }
    }
    // one limiter for every view motion (except fingers pinching): zoom at most 2 % per 1/60 s, speed builds up and
    // tapers off gradually, so nothing snaps or lurches
    const n60 = Math.max(0.06, Math.min(3.6, (now - (ST.lastNow || now - 16.7)) / 16.7)), dl = ln(ST.s / prev[0]);
    ST.lastNow = now;
    const dest = ST.fly ? ST.fly.to[0] : (ST.target ? ST.target.s : ST.s), rem = Math.abs(ln(dest / prev[0]));
    const brake = Math.max(0.0004, Math.sqrt(2 * 0.0035 * rem));
    const cap = Math.min(0.0195, Math.abs(ST.vz || 0) + 0.0035, brake) * n60;
    if (!ST.direct && Math.abs(dl) > cap) {
      const f = cap / Math.abs(dl);
      ST.s = prev[0] * Math.exp(dl * f); ST.ox = prev[1] + (ST.ox - prev[1]) * f; ST.oy = prev[2] + (ST.oy - prev[2]) * f;
    }
    ST.vz = ln(ST.s / prev[0]) / n60; ST.direct = false;
    // cursor lean (lerped), off-axis so the picture plane stays exactly where it is
    const k = RM ? 0 : 0.06;
    ST.lx += ((ST.cursor ? ST.mx : 0) - ST.lx) * k; ST.ly += ((ST.cursor ? ST.my : 0) - ST.ly) * k;
    if (!ST.cursor && Math.abs(ST.lx) < 1e-4) ST.lx = 0;
    if (!ST.cursor && Math.abs(ST.ly) < 1e-4) ST.ly = 0;
    placeCamera();
  }
  function placeCamera() {
    const visW = ST.W / ST.s, visH = ST.H / ST.s;
    const cx = (ST.W / 2 - ST.ox) / ST.s, cy = (ST.H / 2 - ST.oy) / ST.s;   // picture px at the screen centre
    const Dz = (visH / 2) / TANH, lean = 26 * mvLevel();   // CW1f: no lean while still                              // picture px of camera lean at the edge
    const lx = ST.lx * lean, ly = ST.ly * lean, c = W3(cx, cy, 0);
    camera.position.set(c.x + lx, c.y - ly, Dz);
    camera.rotation.set(0, 0, 0);
    const near = 1, far = Dz + 4000, kk = near / Dz;
    camera.near = near; camera.far = far;
    camera.projectionMatrix.makePerspective((-visW / 2 - lx) * kk, (visW / 2 - lx) * kk, (visH / 2 + ly) * kk, (-visH / 2 + ly) * kk, near, far);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    camera.updateMatrixWorld(true);
  }

  // ------------------------------------------------------------------ scene construction
  const RAW_VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }';
  // OB13 F9 (Loy 2026-11-10: "the dendrites are long yours are shirt stunted"): long, flowing, far-reaching strands like
  // her reference - fibre bundles sweeping from the core out to each bulb and BEYOND it into fine tapering tendrils,
  // thin branches between neighbouring strands, long trailing strands below (gold roots only past the base bulb).
  // Light only (bloomed, added on top, masked off the core); seeded, so it is the same every time.
  const PULSE_PATHS = [];                                 // CW1c
  // CW1f 7b (core -> main dendrite -> dendrite frills / tendrils). A link from a bulb to one of its pages is never a
  // line of its own: it EXTENDS one of that bulb's existing tendrils (the one pointing nearest the page; it leaves from the
  // tendril's tip, or branches off the tendril when the page sits closer than the tip), curving on to the page and
  // tapering. A page's own pages extend that page's fibre in the same way. Same in the tree view and the free graph.
  const TENDRILS = {}, TPICK = new Map(), MTAN = new Map(), MSIDE = new Map(), TTAG = [];   // CW1h: TTAG[tag] = { node, i }
  const shownAt = (x, y) => { if (NOSW) return liveJS(x, y); const [lx, ly] = liveJS(x, y), c = coreNow(), [sx, sy] = swayAt(lx, ly, c.x, c.y, ST.swT || 0); return [lx + sx, ly + sy]; };
  function pickTendril(par, kid) {                     // the tendril pointing nearest the page, as the page is now
    const was = TPICK.get(kid), tl = BULB[par] && TENDRILS[par], b = P(par);
    if (!tl || !tl.length || !b) { const r = { par, item: true }; TPICK.set(kid, r); return r; }
    let q = P(kid), est = false;
    if (!q) {                                            // not placed yet: spread its siblings over the fan
      const sib = KIDS[par] || [], j = Math.max(0, sib.indexOf(kid)), ao = Math.atan2(b.y - D.core.y, b.x - D.core.x);
      const a = ao + (sib.length > 1 ? (j / (sib.length - 1) - 0.5) * 1.3 : 0); q = { x: b.x + Math.cos(a) * 90, y: b.y + Math.sin(a) * 90 }; est = true;
    }
    const h = BULB[par], bx = b.x - h.x, by = b.y - h.y;   // tendrils are stored at the bulb's tree place; follow the bulb
    const ang = Math.atan2(q.y - b.y, q.x - b.x), dq = Math.hypot(q.x - b.x, q.y - b.y);
    const err = tl.map((td) => { const e = td.pts[td.pts.length - 1], d = Math.atan2(e[1] - h.y, e[0] - h.x) - ang; return Math.abs(Math.atan2(Math.sin(d), Math.cos(d))); });
    let t = err.indexOf(Math.min(...err));
    const held = SIM && SIM.pin && SIM.pin.id === kid;
    if (was && !was.item && was.par === par && (held || err[was.t] - err[t] < 0.3)) t = was.t;   // hysteresis: no flicker between two tendrils
    const pts = tl[t].pts, tip = pts[pts.length - 1]; let j = pts.length - 1;
    if (dq < Math.hypot(tip[0] - h.x, tip[1] - h.y)) { let m = 1e9; for (let i = 2; i < pts.length; i++) { const d = Math.hypot(pts[i][0] + bx - q.x, pts[i][1] + by - q.y); if (d < m) { m = d; j = i; } } }
    if (held && was && was.t === t) j = was.j;          // while dragged it bends from where it was, it does not slide
    const r = { par, t, tendril: tl[t].i, j, tip: j === pts.length - 1, est }; TPICK.set(kid, r); return r;
  }
  function microEnds(par, kid) {                         // [A (start, on the existing fibre), its direction, B (the page)]
    const q = V(kid); if (!q) return null;
    const pk = pickTendril(par, kid);
    if (!pk.item) {
      const pts = TENDRILS[par][pk.t].pts, A = shownAt(...pts[pk.j]), A0 = shownAt(...pts[Math.max(0, pk.j - 2)]);
      let tx = A[0] - A0[0], ty = A[1] - A0[1]; const L = Math.hypot(tx, ty) || 1; tx /= L; ty /= L;
      if (!pk.tip) {                                     // a branch leaves the tendril between its heading and its page's direction
        const qx = q.x - A[0], qy = q.y - A[1], ql = Math.hypot(qx, qy) || 1; tx += qx / ql; ty += qy / ql;
        const m = Math.hypot(tx, ty); if (m < 1e-3) { tx = qx / ql; ty = qy / ql; } else { tx /= m; ty /= m; }
      }
      return [A[0], A[1], tx, ty, q.x, q.y, q.z || 0];
    }
    const p = V(par); if (!p) return null;               // an item's pages: continue past the item along its own fibre
    let [tx, ty] = MTAN.get(par) || [q.x - p.x, q.y - p.y]; const L = Math.hypot(tx, ty) || 1; tx /= L; ty /= L;
    const r0 = par === D.core.node ? D.core.r + 2 : 4;
    return [p.x + tx * r0, p.y + ty * r0, tx, ty, q.x, q.y, q.z || 0];
  }
  const MN = 32, MT = 16;                                // points on a micro dendrite + on its trailing tip
  function microPts(e, kid, bend, tail, out) {          // picture px points of one micro dendrite; returns the count
    const [ax, ay, tx, ty, bx, by] = e, dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L;
    // arrive curving the same way it left: never a straight spoke. CW1g: the side is kept (hysteresis) and only changes when
    // the fibre clearly leaves the other way, so noise or sway never mirrors it from frame to frame
    const cr = tx * uy - ty * ux, was = kid != null ? MSIDE.get(kid) : 0;
    const side = was && Math.abs(cr) < 0.15 ? was : Math.abs(cr) > 1e-6 ? Math.sign(cr) : (was || (bend >= 0 ? 1 : -1)), a = 0.35 * side;
    if (kid != null) MSIDE.set(kid, side);
    const hl = L * 0.42 * (0.3 + 0.7 * Math.max(0, tx * ux + ty * uy));   // a page off to the side: a short handle, so it never hooks back
    const P1 = [ax + tx * hl, ay + ty * hl], r2 = [ux * Math.cos(a) - uy * Math.sin(a), ux * Math.sin(a) + uy * Math.cos(a)];
    const P2 = [bx - r2[0] * L * 0.38 + (-uy) * L * 0.06 * bend * 6, by - r2[1] * L * 0.38 + ux * L * 0.06 * bend * 6];
    let n = 0;
    for (let i = 0; i < MN; i++) {
      const t = i / (MN - 1), u = 1 - t;
      out[n++] = [u * u * u * ax + 3 * u * u * t * P1[0] + 3 * u * t * t * P2[0] + t * t * t * bx, u * u * u * ay + 3 * u * u * t * P1[1] + 3 * u * t * t * P2[1] + t * t * t * by];
    }
    const MB = mbStore(), mb = kid != null && MB && MB.get(kid), K = ST.view === 'tree' ? (ST.tbFade ?? 1) : ST.freeK;   // CW1h: the tree's too
    if (mb && K > 0) for (let i = 1; i < MN - 1; i++) {  // CW1g: pulled at t, it stays bent there (0 at both ends)
      const t = i / (MN - 1), b = Math.pow(Math.sin(Math.PI / 2 * (t < mb.t ? t / mb.t : (1 - t) / (1 - mb.t))), 2) * K;
      out[i] = [out[i][0] + mb.ox * b, out[i][1] + mb.oy * b];
    }
    let ex = bx - P2[0], ey = by - P2[1]; { const m = Math.hypot(ex, ey) || 1; ex /= m; ey /= m; }
    if (kid != null) MTAN.set(kid, [ex, ey]);
    let x = bx, y = by; const step = tail ? Math.min(8, Math.max(4, L * 0.06)) : 0, curl = a * 0.1;
    for (let i = 0; i < MT; i++) {                       // its fine tip carries on past the page, curling a little
      const c = Math.cos(curl), s = Math.sin(curl), nx = ex * c - ey * s; ey = ex * s + ey * c; ex = nx;
      x += ex * step; y += ey * step; out[n++] = [x, y];
    }
    return n;
  }
  const MPT = [], FHIT = [], FHP = [];
  function buildDendrites() {
    const pos = [], col = [], uu = [], dots = [], dcol = [], W = D.size[0], H = D.size[1], C0 = { x: D.core.x, y: D.core.y }, R = D.core.r;
    // CW1h: every piece knows which tendril it belongs to (0: a main fibre / a branch between strands, always shown), so
    // the free graph can show only the tendrils a page hangs on
    const tg = [], dtg = []; let TAG = 0, RTAG = 0; TTAG.length = 0; TTAG.push(null);   // RTAG: a root strand's tag past the base bulb
    const tagFor = (node, i) => { TTAG.push({ node, i }); return TTAG.length - 1; };
    const hw = W / 2, hh = H / 2, rnd = prng('dendrites'), gold = col3(D.colours.gold), cyan = new THREE.Color('#46C8FF');
    const base = Object.values(BULB).find((b) => b.slot === 'base');
    const inside = (x, y) => x > 6 && x < W - 6 && y > 6 && y < H - 6;
    const colAt = (c, y) => (base && y > base.y + 12 ? gold : c);
    FHIT.length = 0; let fh = 0;
    let DRY = false;                                              // CW2: a decorative strand is not drawn (its random draws still run, so every other strand keeps its shape)
    const seg = (ax, ay, bx, by, c, a0, a1, u0, u1) => {         // one piece; strong pieces are drawn twice (a little thicker)
      if (DRY) { rnd(); return; }
      if (a0 > 0.12 && (fh++ % 3) === 0) FHIT.push([ax, ay]);    // CW1g: where a fibre can be taken hold of
      const n = a0 > 0.45 ? 2 : 1, L = Math.hypot(bx - ax, by - ay) || 1, ox = -(by - ay) / L * 0.7, oy = (bx - ax) / L * 0.7;
      for (let k = 0; k < n; k++) {
        pos.push(ax + ox * k - hw, hh - ay - oy * k, 4, bx + ox * k - hw, hh - by - oy * k, 4);
        const tq = RTAG && by > base.y + 12 ? RTAG : TAG;
        col.push(c.r * a0, c.g * a0, c.b * a0, c.r * a1, c.g * a1, c.b * a1); uu.push(u0, u1); tg.push(tq, tq);
      }
      if (rnd() < 0.05 * Math.min(1, a0 * 1.6)) { dots.push(bx - hw, hh - by, 5); dcol.push(c.r * a0 + 0.3 * a0, c.g * a0 + 0.3 * a0, c.b * a0 + 0.3 * a0); dtg.push(RTAG && by > base.y + 12 ? RTAG : TAG); }
    };
    const cubic = (P, n, c, a0, a1, u0, u1) => {
      let px = P[0][0], py = P[0][1]; const out = [];
      for (let i = 1; i <= n; i++) {
        const s = i / n, q = 1 - s;
        const x = q * q * q * P[0][0] + 3 * q * q * s * P[1][0] + 3 * q * s * s * P[2][0] + s * s * s * P[3][0];
        const y = q * q * q * P[0][1] + 3 * q * q * s * P[1][1] + 3 * q * s * s * P[2][1] + s * s * s * P[3][1];
        if (!inside(x, y)) break;
        seg(px, py, x, y, colAt(c, y), a0 + (a1 - a0) * (i - 1) / n, a0 + (a1 - a0) * s, u0 + (u1 - u0) * (i - 1) / n, u0 + (u1 - u0) * s);
        out.push([x, y]); px = x; py = y;
      }
      return out;
    };
    // a tendril: a long, smoothly sweeping strand that tapers to nothing and parts into finer strands (like hair)
    const grow = (x, y, ang, len, depth, c, a, u, droop, rec) => {   // CW1f 7b: `rec` keeps the strand's own points
      let px = x, py = y; if (rec) rec.push([x, y]);
      const n = Math.max(6, Math.round(len / 5)), curl = (rnd() - 0.5) * 0.035, ph = rnd() * 6.28;
      for (let i = 1; i <= n; i++) {
        ang += curl + 0.018 * Math.sin(i * 0.45 + ph) + droop * Math.cos(ang) * 0.012;
        const x2 = px + Math.cos(ang) * len / n, y2 = py + Math.sin(ang) * len / n;
        if (!inside(x2, y2)) return;
        seg(px, py, x2, y2, colAt(c, y2), a * (1 - 0.7 * (i - 1) / n), a * (1 - 0.7 * i / n), u + (i - 1) / n * len / 400, u + i / n * len / 400);
        px = x2; py = y2; if (rec) rec.push([x2, y2]);
        if (depth > 0 && i === Math.round(n * 0.5) && rnd() < 0.55)
          grow(px, py, ang + (rnd() < 0.5 ? -1 : 1) * (0.16 + rnd() * 0.2), len * 0.55, depth - 1, c, a * 0.62, u + len / 800, droop);
      }
      if (depth > 0) for (let k = 0; k < 2; k++)
        grow(px, py, ang + (k ? 1 : -1) * (0.1 + rnd() * 0.16), len * (0.5 + rnd() * 0.15), depth - 1, c, a * 0.32, u + len / 400, droop);
    };
    const bulbs = Object.values(BULB).filter((b) => b.slot !== 'core' && b.slot !== 'base')
      .map((b) => ({ b, ang: Math.atan2(b.y - C0.y, b.x - C0.x) })).sort((p, q) => p.ang - q.ang);
    const mids = [];
    bulbs.forEach(({ b, ang }) => {
      // a domain bulb's tendrils carry its own colour, lightened (cyan added onto a red halo would read purple)
      const hex = colourOf(b.node), dom = ['cyber', 'empower', 'resil'].some((k) => D.colours[k] === hex);
      const c = dom ? col3(hex).lerp(new THREE.Color(1, 1, 1), 0.5) : cyan.clone().lerp(col3(hex), 0.3), d = Math.hypot(b.x - C0.x, b.y - C0.y);
      const nx = -Math.sin(ang), ny = Math.cos(ang);
      for (let f = 0; f < 3; f++) {                              // a bundle of fibres from the core rim to the bulb
        const o = (f - 1) * (6 + rnd() * 5), sway = (rnd() - 0.5) * 0.28 * d, a0 = ang + o / R * 0.6;
        const P = [[C0.x + Math.cos(a0) * (R + 3), C0.y + Math.sin(a0) * (R + 3)],
                   [C0.x + Math.cos(ang) * d * 0.38 + nx * (sway + o), C0.y + Math.sin(ang) * d * 0.38 + ny * (sway + o)],
                   [C0.x + Math.cos(ang) * d * 0.72 - nx * sway * 0.6, C0.y + Math.sin(ang) * d * 0.72 - ny * sway * 0.6],
                   [b.x - Math.cos(ang) * b.r * 1.15 + nx * o * 0.4, b.y - Math.sin(ang) * b.r * 1.15 + ny * o * 0.4]];   // meets the bulb at its rim: never light added onto a coloured bulb
        const pts = cubic(P, 30, cyan, 0.55, 0.7, 0, d / 400);
        if (pts.length > 8) PULSE_PATHS.push({ pts: [P[0], ...pts], node: b.node });   // CW1c: a road for the light pulses
        if (f === 1 && pts.length > 16) mids.push(pts[16]);
      }
      // BEYOND the bulb: long sweeping tendrils fanning outward and drooping a little (hers reach well past each bulb)
      const k = 5 + Math.floor(rnd() * 3), reach = R * (1.0 + rnd() * 0.5), tl = TENDRILS[b.node] = [];
      for (let i = 0; i < k; i++) {
        const sp = (i / (k - 1) - 0.5) * 1.3 + (rnd() - 0.5) * 0.15, rec = [];
        TAG = tagFor(b.node, i);                                   // CW1h: this tendril and its finer strands
        DRY = true;                                                // CW2 (Loy): no decorative hair past a bulb; its real items are its tendrils (TIPS)
        grow(b.x + Math.cos(ang + sp) * b.r * 1.2, b.y + Math.sin(ang + sp) * b.r * 1.2, ang + sp * 0.7,
             reach * (0.75 + rnd() * 0.5), 2, c, 1.35, d / 400, 1, rec);
        DRY = false; TAG = 0;
        if (rec.length > 3) tl.push({ i, pts: rec });            // CW1f 7b: this bulb's tendril number i
      }
    });
    for (let i = 0; i < mids.length; i++) {                      // thin branches between neighbouring strands
      const a = mids[i], b = mids[(i + 1) % mids.length];
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 260) continue;
      const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], ox = m[0] - C0.x, oy = m[1] - C0.y, L = Math.hypot(ox, oy) || 1;
      cubic([a, [m[0] + ox / L * 30, m[1] + oy / L * 30], [m[0] + ox / L * 26, m[1] + oy / L * 26], b], 18, cyan, 0.32, 0.32, 0.4, 0.6);
      TAG = tagFor(null, i); DRY = true; grow(m[0] + ox / L * 26, m[1] + oy / L * 26, Math.atan2(oy, ox), 40 + rnd() * 25, 1, cyan, 0.5, 0.6, 0.5); DRY = false; TAG = 0;   // CW1h: a sprout no page hangs on (CW2: not drawn)
    }
    // long trailing strands below: from the core's underside, flowing down past the base bulb into fine roots
    if (base) for (let i = 0; i < 16; i++) {
      const s = (i / 15 - 0.5), a0 = Math.PI / 2 + s * 1.2, x0 = C0.x + Math.cos(a0) * (R + 3), y0 = C0.y + Math.sin(a0) * (R + 3);
      const xe = base.x + s * (240 + rnd() * 140), ye = base.y + 40 + rnd() * 170, sw = (rnd() - 0.5) * 130;
      RTAG = tagFor(base.node, i);                              // CW1h: past the base bulb this strand is that root's (shown with its tip)
      const pts = cubic([[x0, y0], [x0 + s * 70 + sw, y0 + 230], [xe - sw * 0.7, ye - 260], [xe, ye]], 50, cyan, 0.7, 0.65, 0, 0.9);
      const e = pts[pts.length - 1];
      if (pts.length > 8) PULSE_PATHS.push({ pts: [[x0, y0], ...pts], node: null, root: true });   // CW1c
      const rec = []; TAG = RTAG; if (e) grow(e[0], e[1], Math.PI / 2 + s * 0.8 + (rnd() - 0.5) * 0.3, 60 + rnd() * 60, 2, cyan, 1.0, 0.9, 0, rec); TAG = 0; RTAG = 0;
      if (rec.length > 3) (TENDRILS[base.node] = TENDRILS[base.node] || []).push({ i, pts: rec });   // CW1f 7b: the base bulb's tendrils are its root tips
    }
    const grp = new THREE.Group();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('aU', new THREE.Float32BufferAttribute(uu, 1));
    g.setAttribute('aKeep', new THREE.Float32BufferAttribute(new Float32Array(tg.length).fill(1), 1));   // CW1h
    const swV = `${SWAY_GLSL} ${LIV_GLSL} uniform vec2 uHalf;   // CW1 sway + CW1c living branches
      vec3 swayed(vec3 p){ lvRoot = uLvRootMv; vec2 Q = live(vec2(p.x + uHalf.x, uHalf.y - p.y)), s = swayC(Q, uLvC1); return vec3(Q.x + s.x - uHalf.x, uHalf.y - Q.y - s.y, p.z); }`;
    const lm = new THREE.ShaderMaterial({ uniforms: Object.assign({ uT: { value: 0 }, uA: { value: 1 }, uM: { value: RM ? 0 : 1 }, uHalf: { value: new THREE.Vector2(hw, hh) }, uHide: { value: 0 } }, SW, LV),
      vertexColors: true, vertexShader: `attribute float aU, aKeep; uniform float uT, uM, uHide; varying vec3 vC; varying float vB; ${swV}
        void main(){ vC = color * mix(1.0, aKeep, uHide); vB = 0.82 + 0.18 * sin(uT * 0.7 - aU * 9.0) * uM; gl_Position = projectionMatrix * modelViewMatrix * vec4(swayed(position), 1.0); }`,
      fragmentShader: 'uniform float uA; varying vec3 vC; varying float vB; void main(){ gl_FragColor = vec4(vC * uA * vB, 1.0); }',
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    const lines = new THREE.LineSegments(g, lm); lines.frustumCulled = false; grp.add(lines);
    const dg = new THREE.BufferGeometry();
    dg.setAttribute('position', new THREE.Float32BufferAttribute(dots, 3)); dg.setAttribute('color', new THREE.Float32BufferAttribute(dcol, 3));
    dg.setAttribute('aKeep', new THREE.Float32BufferAttribute(new Float32Array(dtg.length).fill(1), 1));   // CW1h
    const pm = new THREE.ShaderMaterial({ uniforms: Object.assign({ uA: lm.uniforms.uA, uS: { value: 1 }, uHalf: lm.uniforms.uHalf, uHide: lm.uniforms.uHide }, SW, LV), vertexColors: true,
      vertexShader: `attribute float aKeep; uniform float uS, uHide; varying vec3 vC; ${swV} void main(){ vC = color * mix(1.0, aKeep, uHide); gl_Position = projectionMatrix * modelViewMatrix * vec4(swayed(position), 1.0); gl_PointSize = 2.6 * uS; }`,
      fragmentShader: 'uniform float uA; varying vec3 vC; void main(){ float f = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5)); gl_FragColor = vec4(vC * f * uA, 1.0); }',
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    const pts = new THREE.Points(dg, pm); pts.frustumCulled = false; grp.add(pts);
    grp.userData = { lm, pm, segments: pos.length / 6, beads: dots.length / 3, tags: Int32Array.from(tg), dtags: Int32Array.from(dtg), lines, pts };
    return grp;
  }

  function makeScene(baseTex) {
    renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: true });
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.toneMapping = THREE.NoToneMapping;
    renderer.setClearColor(0x000000, 1); renderer.autoClear = true;
    camera = new THREE.PerspectiveCamera(FOV, 1, 1, 10000);
    baseRT = new THREE.WebGLRenderTarget(4, 4, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });

    // (1) her picture, raw: mip level 0 whenever it is shown at one-to-one or larger, so its pixels are exact
    baseScene = new THREE.Scene();
    baseTex.colorSpace = THREE.NoColorSpace; baseTex.generateMipmaps = true;
    baseTex.minFilter = THREE.LinearMipmapLinearFilter; baseTex.magFilter = THREE.LinearFilter;
    // CW1: her branches and bulbs sway with the shared field; on and around the core the field is exactly zero, so the
    // sample there is the untouched one (her exact pixels)
    SW.uSwC.value = new THREE.Vector3(D.core.x, D.core.y, D.core.r);
    const SZ = { value: new THREE.Vector2(D.size[0], D.size[1]) };
    const WARP = `vec2 warpUv(vec2 uv){ vec2 P = vec2(uv.x, 1.0 - uv.y) * uSz; vec2 s = sway(P);
      if (s.x == 0.0 && s.y == 0.0) return uv; return vec2((P.x - s.x) / uSz.x, 1.0 - (P.y - s.y) / uSz.y); }
      vec2 warpUvC(vec2 uv, vec2 C){ vec2 P = vec2(uv.x, 1.0 - uv.y) * uSz; vec2 s = swayC(P, C); return vec2((P.x - s.x) / uSz.x, 1.0 - (P.y - s.y) / uSz.y); }`;
    // CW1c: the living branches are drawn into a picture-sized layer (one point per painted pixel, moved by the field),
    // filtered exactly like her painting; at the switch they sit on her pixels, so the cross-fade has no jump
    LV.uLvR.value = D.core.r; LV.uLvFloor.value.set(D.core.y + FLOOR_TOP[0], D.core.y + FLOOR_TOP[1]); /* CW2: where the fixed floor begins */ LV.uLvAnchor.value.set(D.core.y + 560, D.core.y + 767); LV.uLvC0.value.set(D.core.x, D.core.y);
    LV.uLvBox.value.set(0, 0, D.size[0], D.size[1]);
    liveRT = new THREE.WebGLRenderTarget(D.size[0], D.size[1], { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
    liveScene = new THREE.Scene();
    // CW1h: aHid / uLvHide - her frills past a bulb and the platform fade out in the free graph
    liveMat = new THREE.ShaderMaterial({ uniforms: Object.assign({ uSz: SZ, uPs: { value: 1 }, uLvHide: { value: 0 } }, SW, LV), vertexColors: true,
      vertexShader: `${SWAY_GLSL} ${LIV_GLSL} uniform vec2 uSz; uniform float uPs, uLvHide; attribute float aHid, aRoot, aRf; varying vec3 vC;
        void main(){ vC = color * (1.0 - uLvHide * aHid) * ((1.0 - aRf) + aRf * aRoot * uLvRootMv); lvRoot = aRoot * uLvRootMv; vec2 Q = (live(position.xy) - uLvOff - uLvBox.xy) / uLvBox.zw; gl_Position = vec4(Q.x * 2.0 - 1.0, 1.0 - Q.y * 2.0, 0.0, 1.0); gl_PointSize = uPs; }`,   // CW1d: the canvas travels with the core
      fragmentShader: 'varying vec3 vC; void main(){ gl_FragColor = vec4(vC, 1.0); }',
      // the brightest point wins (never a sum): where branches are squeezed together they never glare brighter than hers
      transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, depthTest: false, depthWrite: false });
    ST.livePic = baseTex.image;
    baseMat = new THREE.ShaderMaterial({ uniforms: Object.assign({ tMap: { value: baseTex }, tLive: { value: liveRT.texture }, uLod: { value: 0 }, uSz: SZ,
        uKeepCore: { value: 1 }, uFloorOnly: { value: 0 } }, SW, LV), vertexShader: RAW_VERT,
      fragmentShader: `uniform sampler2D tMap, tLive; uniform float uLod, uKeepCore, uFloorOnly; uniform vec2 uSz; varying vec2 vUv; ${SWAY_GLSL} ${LIV_GLSL} ${WARP}
        void main(){ vec3 paint = textureLod(tMap, warpUv(vUv), uLod).rgb;
          if (uFloorOnly > 0.0) {                                                // CW2c: the living tree: only her floor stays painted (its gold
            vec2 Pf = vec2(vUv.x, 1.0 - vUv.y) * uSz; float fl = smoothstep(uLvFloor.x, uLvFloor.y, Pf.y), rm = goldOf(paint) * fl;   // roots are drawn strands now)
            vec3 fp = paint; if (rm > 0.001) { vec3 f = vec3(0.0); float fw = 0.0;
              for (int i = 1; i <= 4; i++) { for (int sg = -1; sg <= 1; sg += 2) { vec3 c = textureLod(tMap, warpUv(vUv + vec2(float(sg * i) * 7.0 / uSz.x, 0.0)), uLod).rgb; float w = 1.0 - goldOf(c); f += c * w; fw += w; } }
              fp = mix(paint, fw > 0.01 ? f / fw : vec3(0.0), rm); }
            float band = 1.0 - smoothstep(uLvFloor.y, uLvFloor.y + 10.0, Pf.y); fp *= mix(1.0, smoothstep(0.0, 0.06, fp.b - fp.r), band);   // above her platform only its blue light stays (the roots' tips go with them)
            paint = mix(paint, fp * fl, uFloorOnly); }
          if (uLvK <= 0.0) { gl_FragColor = vec4(paint, 1.0); return; }          // tree view: her painting, untouched (never warped)
          vec2 P = vec2(vUv.x, 1.0 - vUv.y) * uSz;                                 // free graph: the floor stays painted (and
          float keep = max((1.0 - smoothstep(uLvR + 3.0, uLvR + 12.0, length(P - uLvC0))) * uKeepCore,   // CW1d: only the core (while home)
                           smoothstep(uLvFloor.x, uLvFloor.y, P.y) * (1.0 - rootOf(paint) * uLvRootMv));   // CW2: and the floor, always her painting in place (CW2b: her roots leave it with the tree)
          float rm = rootOf(paint) * uLvRootMv * smoothstep(uLvFloor.x, uLvFloor.y, P.y);   // CW2b: where a root left the floor,
          if (rm > 0.001) { vec3 f = vec3(0.0); float fw = 0.0;                    // the floor beside it shows through (never a dark hole)
            for (int i = 1; i <= 4; i++) { for (int sg = -1; sg <= 1; sg += 2) { vec2 u = warpUv(vUv + vec2(float(sg * i) * 7.0 / uSz.x, 0.0));
              vec3 c = textureLod(tMap, u, uLod).rgb; float w = 1.0 - rootOf(c); f += c * w; fw += w; } }
            paint = mix(paint, fw > 0.01 ? f / fw : vec3(0.0), rm); keep = max(keep, rm * smoothstep(uLvFloor.x, uLvFloor.y, P.y)); }
          gl_FragColor = vec4(paint * mix(1.0, keep, uLvK), 1.0); }`,   // CW1d: the living branches are drawn by liveQuad
      depthTest: false, depthWrite: false });
    baseScene.add(new THREE.Mesh(new THREE.PlaneGeometry(D.size[0], D.size[1]), baseMat));
    buildSprites(baseTex, SZ);                            // CW2c: her core and bulbs as whole discs
    // CW1d: the living branches on their own plane, carried with the core (so nothing is cut off at the painting's edge)
    liveQuad = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      uniforms: Object.assign({ tLive: { value: liveRT.texture }, uLod: baseMat.uniforms.uLod, uSz: SZ }, SW, LV), vertexShader: RAW_VERT,
      fragmentShader: `uniform sampler2D tLive; uniform float uLod; uniform vec2 uSz; varying vec2 vUv; ${SWAY_GLSL} ${LIV_GLSL} ${WARP}
        void main(){ vec2 P = uLvBox.xy + vec2(vUv.x, 1.0 - vUv.y) * uLvBox.zw, q = (P - swayC(P, uLvC0) - uLvBox.xy) / uLvBox.zw;   // CW1g: over the whole box
          gl_FragColor = vec4(textureLod(tLive, vec2(q.x, 1.0 - q.y), uLod).rgb * uLvK, 1.0); }`,
      transparent: true, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false }));
    liveQuad.renderOrder = 1; liveQuad.visible = false; liveQuad.scale.set(D.size[0], D.size[1], 1); baseScene.add(liveQuad);   // CW1g: a unit plane, scaled to the box
    const E = D.health_feed && D.health && D.health.embers;
    if (E && E.at && E.at.length) {                    // OB13 F7: health embers, tiny point lights in the core's deepest holes
      // Her holes are saturated blue: a straight blue -> orange blend (or orange light added on blue) turns pink / violet,
      // so each ember goes blue -> neutral at the same brightness (light only added) -> a warm point with its own soft
      // bloom. Outside each small disc nothing is drawn (discard), so the shell is never touched.
      emberGroup = new THREE.Group(); emberGroup.visible = false;
      const H = E.halo_px + 1;
      E.at.forEach(([ex, ey, w]) => {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(2 * H, 2 * H), new THREE.ShaderMaterial({
          uniforms: { tMap: { value: baseTex }, uLod: baseMat.uniforms.uLod, uCol: { value: new THREE.Color(D.colours.amber) }, uA: { value: 0 },
            uH: { value: H }, uCore: { value: E.core_px }, uHalo: { value: E.halo_px },
            uC: { value: new THREE.Vector2((D.core.x + ex + 0.5) / D.size[0], 1 - (D.core.y + ey + 0.5) / D.size[1]) }, uSz: { value: new THREE.Vector2(D.size[0], D.size[1]) } },
          vertexShader: RAW_VERT,
          fragmentShader: `uniform sampler2D tMap; uniform float uLod, uA, uH, uCore, uHalo; uniform vec3 uCol; uniform vec2 uC, uSz; varying vec2 vUv;
            void main(){ vec2 o = (vUv - 0.5) * 2.0 * uH; float d = length(o);
              float n = 1.0 - smoothstep(uHalo * 0.35, uHalo, d);             // blue -> neutral (same brightness)
              if (n < 0.004) discard;
              vec3 c = textureLod(tMap, uC + o / uSz, uLod).rgb; float m = max(c.r, max(c.g, c.b));
              vec3 col = mix(c, vec3(m), n);
              col += uCol * exp(-d * d / (uHalo * uHalo * 0.16)) * 0.55 * uA * n * n;   // its own soft bloom, only where neutral
              col = mix(col, uCol, (1.0 - smoothstep(uCore * 0.3, uCore, d)) * uA);   // the ember itself
              gl_FragColor = vec4(min(col, 1.0), 1.0); }`,
          depthTest: false, depthWrite: false }));
        m.position.copy(W3(D.core.x + ex + 0.5, D.core.y + ey + 0.5, 0)); m.userData.w = w;
        emberGroup.add(m);
      });
      baseScene.add(emberGroup);
    }

    // (2) light layers in front of the picture (bloomed, then added on top, never on the core)
    overScene = new THREE.Scene();
    overGroup = new THREE.Group(); overScene.add(overGroup);
    buildStrands();                                       // CW2c: the drawn dendrite strands
    const pm = new THREE.PMREMGenerator(renderer);
    overScene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    overScene.add(new THREE.AmbientLight(0xffffff, 0.45));            // neutral light: coloured metal keeps its own hue
    const key = new THREE.DirectionalLight(0xffffff, 2.0); key.position.set(-300, 400, 600); overScene.add(key);
    // depth glow: the bright light of her picture, lifted a little in front, so the dendrites have depth when it moves
    depthGlow = new THREE.Mesh(new THREE.PlaneGeometry(D.size[0], D.size[1]), new THREE.ShaderMaterial({
      uniforms: Object.assign({ tMap: { value: baseTex }, tLive: { value: liveRT.texture }, uA: { value: 0.16 }, uC: { value: new THREE.Vector2(D.core.x / D.size[0], 1 - D.core.y / D.size[1]) },
        uR: { value: (D.core.r + 30) / D.size[1] }, uAsp: { value: D.size[0] / D.size[1] }, uSz: SZ }, SW, LV),
      vertexShader: RAW_VERT,
      fragmentShader: `uniform sampler2D tMap, tLive; uniform float uA, uR, uAsp; uniform vec2 uC, uSz; varying vec2 vUv; ${SWAY_GLSL} ${LIV_GLSL} ${WARP}
        void main(){ vec3 c = textureLod(tMap, warpUv(vUv), 2.0).rgb;
          if (uLvK > 0.0) { vec2 w = warpUvC(vUv, uLvC0), q = (vec2(w.x, 1.0 - w.y) * uSz - uLvBox.xy) / uLvBox.zw;   // (carried with the core; CW1g: box)
            c = c * (1.0 - uLvK) + textureLod(tLive, vec2(q.x, 1.0 - q.y), 2.0).rgb * uLvK; }
          float l = max(c.r, max(c.g, c.b));
          vec2 d = (vUv - uC) * vec2(uAsp, 1.0); float away = smoothstep(uR, uR * 1.25, length(d));
          vec2 eg = min(vUv, 1.0 - vUv) * uSz; float edge = mix(1.0, smoothstep(0.0, 40.0, eg.x) * smoothstep(0.0, 40.0, eg.y), uLvK);   // CW1g: no straight cut
          gl_FragColor = vec4(c * smoothstep(0.45, 0.95, l) * uA * away * edge, 1.0); }`,
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    depthGlow.position.z = 18; overGroup.add(depthGlow);
    // dust: slow motes in two depths
    const n = 420, r = prng('dust'), pos = new Float32Array(n * 3), ph = new Float32Array(n);
    for (let i = 0; i < n; i++) { pos.set([(r() - 0.5) * D.size[0] * 1.1, (r() - 0.5) * D.size[1], -60 + r() * 160], i * 3); ph[i] = r() * 6.28; }
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); dg.setAttribute('aPh', new THREE.BufferAttribute(ph, 1));
    dust = new THREE.Points(dg, new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uS: { value: 1 }, uM: { value: RM ? 0 : 1 } },
      vertexShader: `attribute float aPh; uniform float uT, uS, uM; varying float vA;
        void main(){ vec3 p = position; p.y += uM * sin(uT * 0.13 + aPh) * 6.0; p.x += uM * cos(uT * 0.11 + aPh * 1.7) * 4.0;
          vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = (1.4 + fract(aPh) * 1.6) * uS;
          vA = 0.35 + 0.35 * sin(uT * 0.7 + aPh * 3.0); }`,
      fragmentShader: 'varying float vA; void main(){ vec2 d = gl_PointCoord - 0.5; float f = smoothstep(0.5, 0.0, length(d)); gl_FragColor = vec4(vec3(0.55,0.8,1.0) * f * vA, 1.0); }',
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    overGroup.add(dust);
    // crowns: very thin hairlines around each bulb, at rest
    const cp = [], cc = [], cph = [];
    Object.values(BULB).forEach((b) => {
      if (b.slot === 'core') return;
      const p = POS[b.node], col = col3(colourOf(b.node)), rn = prng(b.node), [ux, uy] = outward(p.x, p.y), base = Math.atan2(uy, ux);
      for (let i = 0; i < (D.map.crown_hairlines || 14); i++) {
        const a = base + (rn() - 0.5) * 3.4, L = 9 + rn() * 15, r0 = p.r * 0.85, bend = (rn() - 0.5) * 0.5, ph2 = rn() * 6.28;
        let px = p.x + Math.cos(a) * r0, py = p.y + Math.sin(a) * r0;
        for (let s = 1; s <= 6; s++) {
          const t = s / 6, rr = r0 + L * t, aa = a + bend * t * 0.4;
          const nx = p.x + Math.cos(aa) * rr, ny = p.y + Math.sin(aa) * rr;
          const A = W3(px, py, 4 + (t - 1 / 6) * 6), B = W3(nx, ny, 4 + t * 6);
          cp.push(A.x, A.y, A.z, B.x, B.y, B.z); cc.push(col.r, col.g, col.b, col.r, col.g, col.b); cph.push(ph2, ph2);
          px = nx; py = ny;
        }
      }
    });
    const cg = new THREE.BufferGeometry();
    cg.setAttribute('position', new THREE.Float32BufferAttribute(cp, 3)); cg.setAttribute('color', new THREE.Float32BufferAttribute(cc, 3));
    cg.setAttribute('aPh', new THREE.Float32BufferAttribute(cph, 1));
    crownLines = new THREE.LineSegments(cg, new THREE.ShaderMaterial({ uniforms: Object.assign({ uT: { value: 0 }, uA: { value: 0.4 }, uM: { value: RM ? 0 : 1 },
        uHalf: { value: new THREE.Vector2(D.size[0] / 2, D.size[1] / 2) } }, SW, LV),
      vertexColors: true, vertexShader: `attribute float aPh; uniform float uT, uM; varying vec3 vC; varying float vB; ${SWAY_GLSL} ${LIV_GLSL} uniform vec2 uHalf;
        void main(){ vC = color; vB = 0.75 + 0.25 * sin(uT * 0.8 + aPh) * uM; vec3 p = position;
          vec2 Q = live(vec2(p.x + uHalf.x, uHalf.y - p.y)), s = swayC(Q, uLvC1);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(Q.x + s.x - uHalf.x, uHalf.y - Q.y - s.y, p.z, 1.0); }`,
      fragmentShader: 'uniform float uA; varying vec3 vC; varying float vB; void main(){ gl_FragColor = vec4(vC * uA * vB, 1.0); }',
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    overGroup.add(crownLines);
    dendLines = buildDendrites(); overGroup.add(dendLines);
    ringGroup = new THREE.Group(); overGroup.add(ringGroup);
    hairGroup = new THREE.Group(); overGroup.add(hairGroup);
    synGroup = new THREE.Group(); overGroup.add(synGroup);
    nodePoints = new THREE.Points(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ uniforms: { uS: { value: 1 } },
      vertexColors: true, vertexShader: `attribute float aSize, aRing; uniform float uS; varying vec3 vC; varying float vR;
        void main(){ vC = color; vR = aRing; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = aSize * uS; }`,
      // aRing (free graph only): 1 full ring = verified live, 2 half = built / held, 3 dotted = planned
      fragmentShader: `varying vec3 vC; varying float vR; void main(){ vec2 d = gl_PointCoord - 0.5; float r = length(d);
        float s = vR > 0.5 ? 0.55 : 1.0; float core = smoothstep(0.10 * s, 0.0, r) * 0.8; float halo = smoothstep(0.5 * s, 0.0, r) * 0.5;
        vec3 c = vC * (halo + core * 0.6) + vec3(core * 0.4) * length(vC);
        if (vR > 0.5) { float ring = smoothstep(0.05, 0.0, abs(r - 0.40));
          if (vR > 1.5 && vR < 2.5) ring *= step(d.y, 0.02);
          if (vR > 2.5) ring *= step(0.5, fract(atan(d.y, d.x) * 2.546));
          c += vC * ring * 0.9; }
        gl_FragColor = vec4(c, 1.0); }`,
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    nodePoints.frustumCulled = false;
    overGroup.add(nodePoints);
    const cw = W3(D.core.x, D.core.y, 0);              // F8: a gold string never shows inside the gap around the core
    freeLines = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ uniforms: { uA: { value: 0 }, uCore: { value: new THREE.Vector2(cw.x, cw.y) }, uGap: { value: GAP } },
      vertexColors: true, vertexShader: 'attribute float aHi; attribute float aGold; varying vec3 vC; varying float vH, vG; varying vec2 vP; void main(){ vC = color; vH = aHi; vG = aGold; vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform float uA, uGap; uniform vec2 uCore; varying vec3 vC; varying float vH, vG; varying vec2 vP; void main(){ float k = mix(1.0, smoothstep(uGap + 15.0, uGap + 60.0, length(vP - uCore)), vG); gl_FragColor = vec4(vC * uA * vH * k, 1.0); }',
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    freeLines.frustumCulled = false; freeLines.visible = false; overGroup.add(freeLines);
    buildRings();

    composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }));
    composer.renderToScreen = false;
    const rp = new RenderPass(overScene, camera); rp.clearColor = new THREE.Color(0, 0, 0); rp.clearAlpha = 1; composer.addPass(rp);
    ST.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.85, 0.55, 0.12);
    composer.addPass(ST.bloom);

    // (3) final: her picture (exact on the core), light layers added, lens lenses that refract the live frame
    finalScene = new THREE.Scene(); finalCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const MAXL = 16;
    finalQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: { tBase: { value: baseRT.texture }, tOver: { value: null }, uRes: { value: new THREE.Vector2() }, uCore: { value: new THREE.Vector3() },
        uN: { value: 0 }, uL: { value: Array.from({ length: MAXL }, () => new THREE.Vector4()) }, uLC: { value: Array.from({ length: MAXL }, () => new THREE.Vector4()) },
        uCard: { value: new THREE.Vector4() }, uCardOn: { value: 0 }, uDim: { value: 0 }, uLight: { value: new THREE.Vector2(-0.5, 0.7) },
        uT: { value: 0 }, uSwell: { value: 1 }, uSoma: { value: 0 }, uHalo2: { value: 0 }, uFrost: { value: 1 }, uNoViolet: { value: D.mode === 'public' ? 1 : 0 }, uFree: { value: 0 },
        // CW1: the core sprite (her exact drawn core, cut from the picture and moved), and the pearl card
        tPic: { value: baseTex }, uLod: baseMat.uniforms.uLod, uMoved: { value: new THREE.Vector3() }, uAway: { value: 0 }, uSD: { value: 1 },
        uPicC: { value: new THREE.Vector2(D.core.x, D.core.y) }, uSz: { value: new THREE.Vector2(D.size[0], D.size[1]) },
        uCardR: { value: 22 }, uDpr: { value: 1 },
        uHome: { value: 0 }, uHomeLod: { value: Math.log2(Math.max(2, D.core.r * 0.6)) } },   // CW1b: the core's home spot, A or B
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `precision highp float;
        uniform sampler2D tBase, tOver, tPic; uniform vec2 uRes, uLight, uPicC, uSz; uniform vec3 uCore, uMoved; uniform float uSwell, uSoma, uHalo2; uniform int uN;
        uniform vec4 uL[${MAXL}]; uniform vec4 uLC[${MAXL}]; uniform vec4 uCard; uniform float uCardOn, uDim, uT, uFrost, uNoViolet, uFree;
        uniform float uLod, uAway, uSD, uCardR, uDpr, uHome, uHomeLod;
        varying vec2 vUv;
        vec3 B(vec2 px){ return texture2D(tBase, clamp(px / uRes, vec2(0.0005), vec2(0.9995))).rgb; }
        vec3 O(vec2 px){ return texture2D(tOver, clamp(px / uRes, vec2(0.0005), vec2(0.9995))).rgb; }
        float sdBox(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
        // public build: purple means secrets, so no mixed light may turn violet; it falls back to its dominant side
        vec3 noViolet(vec3 col){ col = min(col, vec3(1.0));
          if (uNoViolet > 0.5 && col.r > col.g && col.b > col.g) { float m = col.g; if (col.r >= col.b * 0.8) col.b = m + (col.b - m) * 0.3; else col.r = m + (col.r - m) * 0.3; }
          return col; }
        // CW1 pearl card (her portfolio's pearl cards): a milky see-through pearl in the middle rolling over into a domed
        // water rim that bends the living map behind it, a bright specular line where the dome turns to the light, a soft cyan
        // glow underneath and a faint cool sheen; a soft shadow below, because it floats
        vec3 card(vec3 scene, vec2 px, out float cov){
          cov = 0.0; if (uCardOn <= 0.0) return scene;
          vec2 c = uCard.xy, hb = uCard.zw * 0.5, p = px - c; float rr = uCardR, d = sdBox(p, hb, rr);
          float sh = (1.0 - smoothstep(-4.0 * uDpr, 34.0 * uDpr, sdBox(p + vec2(0.0, 14.0 * uDpr), hb, rr))) * step(0.0, d) * 0.5 * uCardOn;
          if (d >= 1.0) return scene * (1.0 - sh);
          cov = (1.0 - smoothstep(-1.0, 1.0, d)) * uCardOn;
          float W = 15.0 * uDpr, x = clamp(-d / W, 0.0, 1.0), edge = 1.0 - x, hgt = sqrt(max(1.0 - edge * edge, 0.0025));
          vec2 g = vec2(sdBox(p + vec2(1.0, 0.0), hb, rr) - sdBox(p - vec2(1.0, 0.0), hb, rr), sdBox(p + vec2(0.0, 1.0), hb, rr) - sdBox(p - vec2(0.0, 1.0), hb, rr)) * 0.5;
          vec3 n = normalize(vec3(g * (edge / hgt) * step(x, 0.999), 1.0));
          vec2 q = px - n.xy * edge * edge * 30.0 * uDpr;                 // the water rim bends the map behind it
          vec3 b = vec3(0.0); float taps = uFrost > 0.5 ? 12.0 : 4.0;
          for (int i = 0; i < 12; i++) { if (float(i) >= taps) break;
            float a = float(i) * 2.39996, r = sqrt((float(i) + 0.5) / taps) * (12.0 - 4.0 * x) * uDpr;
            vec2 qq = q + vec2(cos(a), sin(a)) * r; b += B(qq) * (1.0 - 0.86 * uFree) + O(qq); }
          b /= taps;
          vec2 uc = p / (hb * 2.0) + 0.5;                                  // 0..1 across the card, y up
          float lit = clamp(1.0 - length((uc - vec2(0.18, 1.08)) * vec2(0.85, 1.15)), 0.0, 1.0);   // light from the top-left
          float ir = sin((p.x * 0.9 + p.y * 1.3) / uDpr * 0.012 + uT * 0.25) * 0.5 + 0.5;
          vec3 pearl = mix(vec3(0.80, 0.875, 0.96), vec3(0.975, 0.99, 1.0), lit) + vec3(-0.01, 0.005, 0.012) * ir + b * 0.10;   // milky porcelain, cool, never violet
          vec3 water = b * 1.25 + vec3(0.30, 0.46, 0.62);                 // the rim: the map seen through water, lit
          vec3 col = mix(scene, mix(water, pearl, smoothstep(0.1, 0.95, x)), mix(0.86, 0.78 + 0.06 * lit, smoothstep(0.1, 0.95, x)));
          col += vec3(0.43, 0.75, 1.0) * exp(d / (11.0 * uDpr)) * 0.20;   // soft blue inner edge glow (depth)
          col += vec3(0.16, 0.63, 1.0) * smoothstep(0.35, 0.0, uc.y) * exp(d / (16.0 * uDpr)) * 0.22;   // cyan glow along the underside
          vec3 L = normalize(vec3(uLight * 0.8, 0.75)), V = vec3(0.0, 0.0, 1.0);
          col += vec3(1.0) * pow(max(dot(reflect(-L, n), V), 0.0), 18.0) * edge * 1.1;          // the bright line along the dome
          col += vec3(0.55, 0.88, 1.0) * pow(max(dot(reflect(-normalize(vec3(0.55, -0.6, 0.7)), n), V), 0.0), 12.0) * edge * 0.3;
          col += vec3(1.0) * smoothstep(2.2 * uDpr, 0.4, -d) * (0.35 + 0.45 * smoothstep(0.4, 1.0, uc.y));   // the bright meniscus, strongest on the top curve
          return mix(scene, noViolet(col), cov);
        }
        void main(){
          vec2 px = gl_FragCoord.xy;
          vec3 base = texelFetch(tBase, ivec2(px), 0).rgb;
          float dc = length(px - uCore.xy);
          float inHome = 1.0 - smoothstep(uCore.z * uSwell, uCore.z * uSwell + 1.5, dc);   // 2026-12-20 pulse: the core swells (1.00 to 1.04, never smaller)
          // her exact core: at home it is the picture's own pixels (swelled a touch from its centre); moved (free graph) it is the same disc of the picture,
          // cut out and drawn where the viewer put it, and its home spot is left empty
          vec3 exact = B(uCore.xy + (px - uCore.xy) / uSwell); float ex = uAway > 0.0 ? 0.0 : inHome;
          if (uAway > 0.0) { float ds = length(px - uMoved.xy); ex = 1.0 - smoothstep(uMoved.z * uSwell, uMoved.z * uSwell + 1.5, ds);
            if (ex > 0.0) { vec2 o = (px - uMoved.xy) / (uSD * uSwell); exact = textureLod(tPic, vec2((uPicC.x + o.x) / uSz.x, 1.0 - (uPicC.y - o.y) / uSz.y), uLod).rgb; } }
          vec3 cc = uAway > 0.0 ? uMoved.xyz : uCore.xyz;
          float cq = length(px - cc.xy) / cc.z;
          exact += vec3(0.45, 0.85, 1.0) * exp(-cq * cq * 9.0) * 0.30 * uSoma;   // the centre light
          if (ex >= 1.0 && (uCardOn <= 0.0 || sdBox(px - uCard.xy, uCard.zw * 0.5, uCardR) > 40.0 * uDpr)) { gl_FragColor = vec4(exact, 1.0); return; }   // untouched
          // CW1b: while the core is moved, its home spot never goes dark. A: her drawn core stays lit in its place (the
          // picture as drawn). B: the spot keeps a soft glow of the core's own light - a heavily blurred copy of it, so
          // no hole and no second sharp core
          if (uAway > 0.0 && uHome > 0.0) {
            vec2 oh = (px - uCore.xy) / uSD;
            vec3 g = textureLod(tPic, vec2((uPicC.x + oh.x) / uSz.x, 1.0 - (uPicC.y - oh.y) / uSz.y), uHomeLod).rgb;   // CW1c: same softness at any zoom
            float rq = clamp(dc / uCore.z, 0.0, 1.0);
            base = mix(base, g * mix(0.8, 1.45, pow(1.0 - rq, 2.0)), (1.0 - smoothstep(uCore.z * 0.95, uCore.z * 1.35, dc)) * min(1.0, uAway * 4.0) * uHome);   // CW1c: the whole home disc glows (no dark rim)
          }
          vec2 sp = px; float rim = 0.0; vec3 tint = vec3(0.0); float spec = 0.0; float inLens = 0.0; float mk = 0.0; vec3 mcol = vec3(0.0);
          for (int i = 0; i < ${MAXL}; i++) {
            if (i >= uN) break;
            vec4 L = uL[i]; vec4 C = uLC[i];
            vec2 d = px - L.xy; float r = L.z; float q = length(d) / r;
            if (q < 1.0) {
              float h = sqrt(1.0 - q * q); vec2 n = d / max(length(d), 1e-3);
              sp = px - n * (1.0 - h) * r * L.w;                       // light bent toward the rim (lensing)
              float fr = pow(1.0 - h, 3.0);
              float cw = C.w > 1.5 ? C.w - 2.0 : C.w;   // 2026-12-19: C.w above 1.5 marks a metallic lavender bulb (cw = its usual strength)
              rim += fr * (0.35 + 1.6 * cw); tint = C.rgb; inLens = 1.0;
              if (C.w > 1.5) { vec2 hs = d / r - vec2(-0.30, 0.34); float spot = smoothstep(0.26, 0.04, length(hs * vec2(1.0, 1.5))); float spot2 = smoothstep(0.10, 0.0, length(d / r - vec2(0.28, -0.30)));
                mcol = vec3(float(i) * 0.0); mk = smoothstep(1.0, 0.86, q); mcol = C.rgb * (0.30 + 0.35 * pow(h, 1.2)) + C.rgb * fr * 0.8 + vec3(1.0, 0.97, 1.0) * (spot * 0.85 + spot2 * 0.3); }   // 2026-12-20 (Loy): a small glassy lavender orb with a reflection, like a baby of CIPHER's orb
              spec += pow(max(dot(n, normalize(uLight)), 0.0), 18.0) * smoothstep(0.55, 0.95, q) * (0.25 + 0.9 * (C.w > 1.5 ? C.w - 2.0 : C.w));
            }
          }
          vec3 col = inLens > 0.0 ? B(sp) : base;
          col = mix(col, col * 0.58, uDim);
          col *= 1.0 - 0.86 * uFree;                                      // CW1j (as CW1): free graph: the picture steps back (the core stays exact)
          vec3 ov = O(px);
          float occ = clamp(max(ov.r, max(ov.g, ov.b)) * 0.9, 0.0, 0.85);
          float red = clamp((ov.r - max(ov.g, ov.b)) * 5.0, 0.0, 1.0);   // red light covers blue instead of mixing into violet
          occ = max(occ, red * 0.97);
          col = col * (1.0 - occ) + ov;                                   // light replaces what it covers (no hue mixing)
          float rk = clamp(rim * 0.55, 0.0, 0.9);
          col = col * (1.0 - rk) + tint * rk + vec3(spec);              // rim light replaces what is under it
          vec3 col0 = col;
          col = noViolet(col);                                            // judge the colour the screen will show (bright glow above 1 clips)
          col = col * (1.0 - mk) + (mcol + col0 * 0.8) * mk;                             // metallic lavender bulbs keep their lavender (the violet guard would turn it blue)
          col += mix(vec3(0.30, 0.86, 1.0), vec3(0.35, 0.62, 1.0), clamp(cq - 1.0, 0.0, 1.0)) * exp(-max(cq - 1.0, 0.0) * 4.0) * (0.10 + 0.16 * uHalo2) * step(0.0001, uHalo2);   // the halo
          col = mix(col, exact, ex);                                      // the core (home or moved) over everything but the card
          float ed = length(px - cc.xy) - cc.z * uSwell; float rimM = smoothstep(-0.8 * uDpr, 0.4 * uDpr, ed) * (1.0 - smoothstep(1.5 * uDpr, 4.5 * uDpr, ed));
          col = max(col, vec3(0.10, 0.42, 0.80) * 0.9 * rimM);                // 2026-12-20: a soft blue rim where the core meets the rays - no dark ring around the orb
          float cov; col = card(col, px, cov);
          gl_FragColor = vec4(col, 1.0);
        }`, depthTest: false, depthWrite: false }));
    finalScene.add(finalQuad);
  }

  function buildRings() {
    ringGroup.traverse((m) => { if (m.isMesh) { m.geometry.dispose(); m.material.dispose(); } });
    ringGroup.clear();
    const metal = (hex) => new THREE.MeshStandardMaterial({ color: col3(hex), metalness: 1.0, roughness: 0.28, emissive: col3(hex), emissiveIntensity: 0.35 });
    const add = (id, z, r, kind, hex) => {
      if (!kind) return;
      const th = Math.max(0.5, r * 0.06), g = new THREE.Group();
      g.userData = { id, z }; ringGroup.add(g);
      if (kind === 1 || kind === 2) {
        g.add(new THREE.Mesh(new THREE.TorusGeometry(r, th, 8, 64, kind === 1 ? Math.PI * 2 : Math.PI), metal(hex)));
        if (kind === 2) {
          const m2 = metal(hex); m2.transparent = true; m2.opacity = 0.3; m2.emissiveIntensity = 0.05;
          const back = new THREE.Mesh(new THREE.TorusGeometry(r, th * 0.5, 6, 48, Math.PI), m2); back.rotation.z = Math.PI; g.add(back);
        }
      } else {
        const m = metal(hex);
        for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; const b = new THREE.Mesh(new THREE.SphereGeometry(th * 1.2, 6, 6), m); b.position.set(Math.cos(a) * r, -Math.sin(a) * r, 0); g.add(b); }
      }
    };
    Object.values(BULB).forEach((b) => { if (b.slot !== 'core') add(b.node, 2, POS[b.node].r + 5, aggRing(b.node, 0), colourOf(b.node)); });
    if (ST.view === 'tree') ST.open.forEach((o) => o.kids.forEach((k) => add(k, POS[k].z, 4.2, aggRing(k, 1), colourOf(k))));
    updateRings();
  }
  function updateRings() {
    ringGroup.children.forEach((g) => { const p = V(g.userData.id); if (p) g.position.set(p.x - D.size[0] / 2, D.size[1] / 2 - p.y, g.userData.z); });
  }

  // F10: a gold string never shows within the gap around the core in the tree view either (it fades out there, like F8)
  const HAIR_FRAG = `uniform vec3 uC; uniform float uP, uA, uG, uGap; uniform vec2 uCore; varying float vT, vF; varying vec2 vP;
    void main(){ if (vT > uP) discard; float k = mix(1.0, smoothstep(uGap + 15.0, uGap + 60.0, length(vP - uCore)), uG); gl_FragColor = vec4(uC * uA * vF * k, 1.0); }`;
  const HAIR_VERT = 'attribute float aT, aF; varying float vT, vF; varying vec2 vP; void main(){ vT = aT; vF = aF; vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
  const HN = 32, HT = 16;                         // F9: points on the strand + points on its trailing tendril
  function setCurve(g, ax, ay, az, bx, by, bz, bend, tail) {
    // F9: an organic S-curve that leaves the parent outward and sweeps in (not a straight spoke); with `tail`, it trails
    // on past the item as a fine tapering tendril
    const dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, a = bend * (tail ? 6 : 1.6);
    const r1 = [ux * Math.cos(a) - uy * Math.sin(a), ux * Math.sin(a) + uy * Math.cos(a)];
    const r2 = [ux * Math.cos(-a) - uy * Math.sin(-a), ux * Math.sin(-a) + uy * Math.cos(-a)];
    const P1 = [ax + r1[0] * L * 0.45, ay + r1[1] * L * 0.45], P2 = [bx - r2[0] * L * 0.45, by - r2[1] * L * 0.45];
    const arr = g.attributes.position.array, hw = D.size[0] / 2, hh = D.size[1] / 2;
    for (let i = 0; i < HN; i++) {
      const t = i / (HN - 1), u = 1 - t;
      const x = u * u * u * ax + 3 * u * u * t * P1[0] + 3 * u * t * t * P2[0] + t * t * t * bx;
      const y = u * u * u * ay + 3 * u * u * t * P1[1] + 3 * u * t * t * P2[1] + t * t * t * by;
      arr[i * 3] = x - hw; arr[i * 3 + 1] = hh - y; arr[i * 3 + 2] = az + (bz - az) * t;
    }
    let x = bx, y = by, ex = r2[0], ey = r2[1];
    const step = tail ? Math.min(8, Math.max(4, L * 0.06)) : 0, curl = -a * 0.1;
    for (let i = 0; i < HT; i++) {                  // the tail curls a little and droops below the label line, like hers
      const c = Math.cos(curl), s = Math.sin(curl), nx = ex * c - ey * s; ey = ex * s + ey * c; ex = nx;
      ey += 0.16; const n = Math.hypot(ex, ey) || 1; ex /= n; ey /= n;
      x += ex * step; y += ey * step;
      const o = (HN + i) * 3; arr[o] = x - hw; arr[o + 1] = hh - y; arr[o + 2] = bz;
    }
    g.attributes.position.needsUpdate = true;
  }
  function hairLine(ax, ay, az, bx, by, bz, bend, hex, a, tail) {
    const ts = [], fs = [];
    for (let i = 0; i < HN; i++) { ts.push(i / (HN - 1)); fs.push(tail ? 1 - 0.25 * i / (HN - 1) : 1); }
    for (let i = 0; i < HT; i++) { ts.push(1); fs.push(tail ? 0.75 * (1 - (i + 1) / HT) : 0); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array((HN + HT) * 3), 3));
    g.setAttribute('aT', new THREE.Float32BufferAttribute(ts, 1)); g.setAttribute('aF', new THREE.Float32BufferAttribute(fs, 1));
    setCurve(g, ax, ay, az, bx, by, bz, bend, tail);
    const cw = W3(D.core.x, D.core.y, 0);
    const l = new THREE.Line(g, new THREE.ShaderMaterial({ uniforms: { uC: { value: col3(hex) }, uP: { value: 0 }, uA: { value: a },
      uG: { value: hex === D.colours.gold ? 1 : 0 }, uGap: { value: GAP }, uCore: { value: new THREE.Vector2(cw.x, cw.y) } }, vertexShader: HAIR_VERT, fragmentShader: HAIR_FRAG,
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    l.frustumCulled = false; return l;
  }
  function setMicro(g, par, k, bend) {            // CW1f 7b: write one micro dendrite into a hair line
    const e = microEnds(par, k); if (!e) return; const n = microPts(e, k, bend, true, MPT), arr = g.attributes.position.array, hw = D.size[0] / 2, hh = D.size[1] / 2;
    for (let i = 0; i < n; i++) { arr[i * 3] = MPT[i][0] - hw; arr[i * 3 + 1] = hh - MPT[i][1]; arr[i * 3 + 2] = e[6]; }
    g.attributes.position.needsUpdate = true;
  }
  function hairEnds(id, k) {                    // from the parent's rim to the item, wherever both are right now
    const p = V(id), q = V(k), ux = q.x - p.x, uy = q.y - p.y, L = Math.hypot(ux, uy) || 1, r0 = id === D.core.node ? D.core.r + 2 : p.r * 0.3;
    return [p.x + ux / L * r0, p.y + uy / L * r0, p.z || 0, q.x, q.y, q.z || 0];
  }
  function rebuildHair() {
    if (!hairGroup) return;
    hairGroup.children.forEach((c) => { c.geometry.dispose(); c.material.dispose(); }); hairGroup.clear();
    ST.open.forEach((o, id) => {
      o.kids.forEach((k, i) => {
        const bend = 0.11 * (1 + 0.25 * ((i % 3) - 1)), l = hairLine(...hairEnds(id, k), bend, colourOf(k), 0.6, true);   // F9: one sweep, no criss-cross
        l.userData = { t0: o.t0, i, k, parent: id, bend, micro: id !== D.core.node }; if (l.userData.micro) setMicro(l.geometry, id, k, bend); hairGroup.add(l);
      });
    });
    buildRings(); rebuildPoints(); rebuildSyn();
  }
  function rebuildPoints() {
    if (!nodePoints) return;
    const pos = [], col = [], size = [], ring = [], free = ST.view !== 'tree', K = ST.freeK, tree = free ? revealed() : null;
    shown().forEach((id) => {
      if (id === D.core.node || (BULB[id] && !free)) return;
      const q = V(id); if (!q) return;
      const c = col3(colourOf(id)), v = W3(q.x, q.y, q.z || 0), big = !!BULB[id];
      const fade = free ? (big ? K : (tree.has(id) ? 1 : K * (SIM && SIM.n.get(id) ? SIM.n.get(id).born : 1))) : 1;
      pos.push(v.x, v.y, v.z); col.push(c.r * fade, c.g * fade, c.b * fade);
      const rk = free ? (big || N[id].type === 'chapter' ? aggRing(id, big ? 0 : 1) : ringKind(N[id])) : 0;
      size.push((big ? 30 : (id === ST.sel ? 15 : (id === ST.hover ? 12 : 8)) + (rk ? 5 : 0)) * (id === ST.sel && big ? 1.25 : 1));
      ring.push(rk * (free ? 1 : 0));
    });
    const g = nodePoints.geometry;
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('aSize', new THREE.Float32BufferAttribute(size, 1)); g.setAttribute('aRing', new THREE.Float32BufferAttribute(ring, 1));
  }
  function rebuildSyn() {
    if (!synGroup) return;
    synGroup.children.forEach((c) => { c.geometry.dispose(); c.material.dispose(); }); synGroup.clear();
    const sel = ST.sel; if (!sel || !POS[sel]) return;
    const vis = revealed(), a = P(sel), seen = new Set();
    const add = (tgt, hex, alpha) => {
      if (!tgt || tgt === sel || !P(tgt) || seen.has(tgt)) return;
      seen.add(tgt);
      const i = seen.size, bend = 0.18 * (i % 2 ? 1 : -1), b = P(tgt), l = hairLine(a.x, a.y, (a.z || 0) + 2, b.x, b.y, (b.z || 0) + 2, bend, hex, alpha);
      l.userData = { t0: ST.selT, i, a: sel, b: tgt, bend }; synGroup.add(l);
    };
    if (BULB[sel]) {                                     // a Part: one string to each Part its items link to
      Object.entries(XL[sel] || {}).sort((x, y) => y[1] - x[1]).forEach(([o, c]) => add(o, colourOf(o), Math.min(1, 0.45 + 0.1 * Math.log2(1 + c))));
      return;
    }
    (LINKS[sel] || []).forEach(([o, kind]) => add(vis.has(o) ? o : OWNER[o], colourOf(o), kind === 'synapse' ? 1.0 : 0.75));
  }

  // ------------------------------------------------------------------ OB13 F6: elastic strings and the free graph
  // Tree view: bulbs, the core and Security First stay on her picture. Dragging an opened item stretches its strings
  // and pulls its neighbours along; on release, soft anchors ease everything back to the tree, then the motion sleeps
  // and the layout is exactly the tree again. Free graph: every node in one force graph (spread, long strings, gentle
  // centring); CIPHER stays the core at its place in her picture. Springs are damped, so nothing jitters.
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  // CW1h: the tree's bulbs move too (never the core or the base bulb on the stand); a node rests where the viewer put it
  const treeMovable = (id) => id !== D.core.node && !(BULB[id] && BULB[id].slot === 'base');
  function treeHome(id) {                               // while the tree moves: an item rests beside its bulb as the bulb is NOW
    const t = TL.get(id), h = POS[id]; if (t) return { x: t.x + TS.x, y: t.y + TS.y };   // CW2: TL is kept relative to the tree
    const o = h.parent; if (o != null && POS[o]) { const p = P(o); if (p) return { x: h.x + p.x - POS[o].x, y: h.y + p.y - POS[o].y }; }
    return { x: h.x + TS.x, y: h.y + TS.y };
  }
  function restOf(id) {                                 // CW1h: where a node rests (the viewer's place, else hers beside its bulb's rest)
    const t = TL.get(id), h = POS[id]; if (t) return { x: t.x + TS.x, y: t.y + TS.y };
    const o = h.parent; if (o != null && POS[o]) { const r = restOf(o); return { x: h.x + r.x - POS[o].x, y: h.y + r.y - POS[o].y }; }
    return { x: h.x + TS.x, y: h.y + TS.y };
  }
  function treeSim(prev) {
    const n = new Map(), springs = [];
    const add = (k) => { const h = POS[k], was = prev && prev.n.get(k), at = was || homeOf(k);
      n.set(k, { x: at.x, y: at.y, z: h.z, r: h.r, side: h.side, vx: was ? was.vx : 0, vy: was ? was.vy : 0, born: 1, big: !!BULB[k] }); };
    Object.values(BULB).forEach((b) => { if (treeMovable(b.node) && POS[b.node]) add(b.node); });
    ST.open.forEach((o) => o.kids.forEach(add));
    ST.open.forEach((o, id) => o.kids.forEach((k, i) => {
      springs.push([id, k, dist(POS[id], POS[k]), 0.05]);
      if (i) springs.push([o.kids[i - 1], k, dist(POS[o.kids[i - 1]], POS[k]), 0.09]);
    }));
    return { mode: 'tree', n, springs, pin: prev ? prev.pin : null };
  }
  function stepTree(steps) {
    const S = SIM, ka = S.pin ? 0.004 : 0.022;
    for (let s = 0; s < steps; s++) {
      S.springs.forEach(([ia, ib, , k]) => {
        // CW1h: a string is as long as its two ends' resting places are apart (so a page put down stays put), and it
        // pulls only on pages: a bulb is moved by the hand alone (one way, as in the free graph)
        const ra = restOf(ia), rb = restOf(ib), L = Math.hypot(rb.x - ra.x, rb.y - ra.y);
        const a = P(ia), b = P(ib), dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, f = (d - L) / d * k;
        const ma = S.n.has(ia) && !S.n.get(ia).big, mb = S.n.has(ib) && !S.n.get(ib).big, w = ma && mb ? 0.5 : 1;
        if (ma) { a.vx += dx * f * w; a.vy += dy * f * w; }
        if (mb) { b.vx -= dx * f * w; b.vy -= dy * f * w; }
      });
      S.n.forEach((q, id) => {
        if (S.pin && S.pin.id === id) { const nx = q.x + (S.pin.x - q.x) * 0.16, ny = q.y + (S.pin.y - q.y) * 0.16; q.vx = (nx - q.x) * 0.9; q.vy = (ny - q.y) * 0.9; q.x = nx; q.y = ny; return; }   // CW2b: eased after the hand
        const h = treeHome(id), kb = q.big ? 0.022 : ka; q.vx += (h.x - q.x) * kb; q.vy += (h.y - q.y) * kb;   // CW1h: home = where the viewer left it
        q.vx *= q.big ? 0.85 : 0.8; q.vy *= q.big ? 0.85 : 0.8;   // CW2b: a bulb swings in with a soft overshoot
        const v = Math.hypot(q.vx, q.vy); if (v > 30) { q.vx *= 30 / v; q.vy *= 30 / v; }
        q.x += q.vx; q.y += q.vy;
      });
    }
    if (!S.pin) {                                        // settled: sleep, exactly at rest (her tree, or where the viewer left things)
      let off = 0; S.n.forEach((q, id) => { const h = treeHome(id); off = Math.max(off, Math.abs(q.x - h.x) + Math.abs(q.y - h.y) + Math.abs(q.vx) + Math.abs(q.vy)); });
      if (off < 0.08) { SIM = null; ST.dyn = true; }
    }
  }
  // CW1j (OD 57): THE FREE GRAPH IS HER PICTURE AGAIN - the first CW1 free graph. Every node in one force graph: spread,
  // long STRAIGHT strings (allowed here only; the tree keeps his anatomy), starburst item clusters round their bulbs,
  // Security First gathered below CIPHER, her painting stepped back behind it. Every item, CIPHER included, can be taken
  // anywhere: while it moves its strings stretch and pull its neighbours along, and they swing round it; let go, it STAYS
  // exactly where it was left (held there, like a pinned node in an ordinary force-directed map) while the rest settles
  // round it. A string is always the straight line between its two items, so it lengthens as an item is pulled out and
  // shortens as it comes back (no slack, no snap). Back to tree and Free graph again (same visit) keeps every place.
  let FREEMEM = null;                                    // her free-graph places this visit: id -> [x, y, placed]
  function enterFree(now) {
    if (ST.view === 'free' || !D) return;
    now = now ?? performance.now();
    TS.x = TS.y = 0; ST.tsGlide = null; ST.tsDrag = null; ST.tsT = null; ST.tsV = null;   // CW2: the free graph opens on her picture
    // CW1j: the layout unfolds from ONE start, her picture's: her tree as painted with the System Architecture bulb's
    // items laid out (as when opened), whatever this visitor opened or moved in the tree. The layout is sensitive to its
    // start, so this is what makes every visit open on her picture.
    const n = new Map(), r = prng('free'), tree = new Set(Object.keys(BULB)), seed = Object.values(BULB).find((b) => b.slot === 'right_1');
    if (seed && POS[seed.node]) placeKids(seed.node).forEach((k) => tree.add(k));
    const cur = (id) => POS[id] || D.core;
    D.nodes.forEach((nd) => {
      const id = nd.id, onTree = tree.has(id) || id === D.core.node;
      const from = onTree ? cur(id) : (POS[OWNER[id]] || { x: D.core.x, y: D.core.y });
      const was = ST.view === 'snapping' && SIM && SIM.n.get(id);
      n.set(id, { x: was ? was.x : from.x + (onTree ? 0 : (r() - 0.5) * 10), y: was ? was.y : from.y + (onTree ? 0 : (r() - 0.5) * 10),
        z: BULB[id] ? 0 : 12, r: BULB[id] ? POS[id].r : 2.6, vx: 0, vy: 0, born: was ? was.born : (onTree ? 1 : 0), big: !!BULB[id],
        gold: colourOf(id) === D.colours.gold });
    });
    // the core holds the graph; it stays where it is put (CW1: the viewer can drag it anywhere, the graph follows)
    const core = n.get(D.core.node), wasC = ST.view === 'snapping' && SIM && SIM.n.get(D.core.node);
    if (core) { core.x = wasC ? wasC.x : D.core.x; core.y = wasC ? wasC.y : D.core.y; core.fixed = true; }
    const seen = new Set(), edges = [];
    D.links.forEach((l) => {
      const a = l.source, b = l.target, key = a < b ? a + '|' + b : b + '|' + a;
      if (!n.has(a) || !n.has(b) || a === b || seen.has(key)) return;
      seen.add(key);
      const tk = TREE_KINDS.has(l.kind), fromCore = a === D.core.node || b === D.core.node;
      const L = tk ? (fromCore ? 200 : (BULB[a] || BULB[b] ? 85 : 50)) : 150;
      edges.push([a, b, L, tk ? 0.25 : 0.012, l.kind]);
    });
    const deg = {}; edges.forEach(([a, b]) => { deg[a] = (deg[a] || 0) + 1; deg[b] = (deg[b] || 0) + 1; });
    SIM = { mode: 'free', n, list: [...n.entries()], edges, deg, pin: null, alpha: ST.view === 'snapping' ? 0.5 : 1, alphaTarget: 0, bends: [], mbend: new Map() };
    TB.length = 0; TMB.clear(); FD = null;               // the tree's own bends stay with the tree (as CW1i: a round trip resets them)
    if (FREEMEM) {                                       // back from the tree: every item glides to the place it had (no new layout)
      const from = new Map(), to = new Map(), M = FREEMEM;
      n.forEach((q, id) => { const m = M.n.get(id); if (!m) return; from.set(id, [q.x, q.y, q.born]); to.set(id, [m.x, m.y]); q.x = m.x; q.y = m.y; q.placed = m.placed && id !== D.core.node; });
      SIM.k = M.k; SIM.fitted = true; SIM.alpha = M.rest ? 0 : M.alpha;   // not yet at rest: it goes on unfolding
      if (M.rest) { setRest(SIM); n.forEach((q, id) => { const m = M.n.get(id); if (m && m.off && q.par != null) { q.off = m.off; q.L = Math.hypot(m.off[0], m.off[1]); } }); }
      from.forEach((a, id) => { const q = n.get(id); q.x = a[0]; q.y = a[1]; });
      SIM.glide = { t0: now, from, to }; SIM.idle = false;
    }
    ST.view = 'free'; ST.freeT = now - (ST.freeK * 900); ST.snap = null;
    // the strings of the free graph (one straight line per link), coloured like the item they reach
    const g = new THREE.BufferGeometry(), m = edges.length;
    const col = new Float32Array(m * 6), gd = new Float32Array(m * 2);
    edges.forEach(([a, b], i) => { const h = colourOf(BULB[b] && !BULB[a] ? a : b), c = col3(h); col.set([c.r, c.g, c.b, c.r, c.g, c.b], i * 6); gd[i * 2] = gd[i * 2 + 1] = h === D.colours.gold ? 1 : 0; });
    g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(m * 6), 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('aHi', new THREE.Float32BufferAttribute(new Float32Array(m * 2).fill(1), 1)); g.setAttribute('aGold', new THREE.Float32BufferAttribute(gd, 1));
    freeLines.geometry.dispose(); freeLines.geometry = g; freeLines.visible = true;
    if (SIM.glide) fitFree();
    else if (RM) { for (let i = 0; i < 320; i++) stepFree(1, true); ST.freeT = now - 900; SIM.fitted = true; fitFree(); }
    $('viewBtn').textContent = 'Back to tree'; $('viewBtn').setAttribute('aria-pressed', 'true');
    document.body.classList.add('free');
    buildRings(); freeHi(); ST.dyn = true;
  }
  // CW1j: her picture is the CW1 layout as it unfolds, after FREE_N steps of it. Then the layout RESTS in that shape:
  // every string's length there is its rest length and every item has a home beside the item it hangs from (CIPHER's
  // bulbs beside CIPHER). From then on a moved item pulls its strings: the items hanging from it follow with a springy
  // lag (they swing round it and settle in the same starburst), the item it hangs from feels a small tug, and nothing
  // else changes. An item let go STAYS where it was left (placed); CIPHER too. Reduced motion: no swing (heavy damping).
  let FREE_N = 275;                                      // CW1j: where CW1 itself came to rest (0.98^n < 0.004); measured vs her picture
  const FREE_KEEP = 0.6, REST = { ka: 0.05, keep: 0.86, keepRM: 0.4, tug: 0.004, vmax: 40, sleepV: 0.01 };
  function setRest(S) {                                  // her picture becomes the graph's rest shape
    const C = D.core.node, par = new Map([[C, null]]), order = [C], adj = new Map();
    S.edges.forEach(([a, b, , , kind]) => { if (!TREE_KINDS.has(kind)) return; (adj.get(a) || adj.set(a, []).get(a)).push(b); (adj.get(b) || adj.set(b, []).get(b)).push(a); });
    for (let i = 0; i < order.length; i++) (adj.get(order[i]) || []).forEach((k) => { if (!par.has(k)) { par.set(k, order[i]); order.push(k); } });
    S.n.forEach((q, id) => { if (!par.has(id)) { par.set(id, BULB[id] ? C : (OWNER[id] && S.n.has(OWNER[id]) ? OWNER[id] : C)); order.push(id); } });
    S.order = order.map((id) => [id, S.n.get(id)]);
    S.order.forEach(([id, q]) => { q.vx = q.vy = 0; q.par = par.get(id); if (q.par == null) return; const p = S.n.get(q.par); q.off = [q.x - p.x, q.y - p.y]; q.L = Math.hypot(q.off[0], q.off[1]); });
    S.rest = true; S.idle = !S.pin; ST.dyn = true;
  }
  function stepFree(steps, force) {
    const S = SIM, list = S.list, n = list.length;
    if (S.glide) {                                       // back to her places: a 1.4 s glide, then the rest shape again
      const G = S.glide, u = Math.min(1, (performance.now() - G.t0) / (RM ? 300 : 1400)), f = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
      G.from.forEach((a, id) => { const q = S.n.get(id), b = G.to.get(id); q.x = a[0] + (b[0] - a[0]) * f; q.y = a[1] + (b[1] - a[1]) * f; q.vx = q.vy = 0; q.born = a[2] + (1 - a[2]) * f; });
      if (u >= 1) { S.glide = null; S.idle = false; ST.dyn = true; }
      return;
    }
    if (S.rest) return stepRest(steps);
    for (let s = 0; s < steps; s++) {
      if ((S.k = (S.k || 0) + 1) > FREE_N) { if (!S.fitted) { S.fitted = true; fitFree(); } setRest(S); return stepRest(steps - s); }
      S.alpha += (S.alphaTarget - S.alpha) * 0.02;
      if (!S.fitted && !force && S.alpha < 0.08) { S.fitted = true; fitFree(); }
      S.idle = false;
      const al = S.alpha;
      for (let i = 0; i < n; i++) {                    // every node pushes the others away (bulbs more)
        const a = list[i][1];
        for (let j = i + 1; j < n; j++) {
          const b = list[j][1]; let dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy;
          if (d2 > 250000) continue;
          if (d2 < 1) { dx = 0.5 + i % 3 - 1; dy = 0.5 + j % 3 - 1; d2 = 1; }
          const f = -(a.big || b.big ? 700 : 90) * al / d2;
          a.vx += dx * f; a.vy += dy * f; b.vx -= dx * f; b.vy -= dy * f;
        }
      }
      S.edges.forEach(([ia, ib, L, k]) => {             // long, stretchy strings
        const a = S.n.get(ia), b = S.n.get(ib), dx = b.x + b.vx - a.x - a.vx, dy = b.y + b.vy - a.y - a.vy, d = Math.hypot(dx, dy) || 1;
        const f = (d - L) / d * al * k / Math.max(1, Math.min(S.deg[ia], S.deg[ib]) * 0.35);
        const ha = a.fixed || a.placed, hb = b.fixed || b.placed, wa = ha ? 0 : (hb ? 1 : 0.5), wb = ha && hb ? 0 : 1 - wa;
        a.vx += dx * f * wa; a.vy += dy * f * wa; b.vx -= dx * f * wb; b.vy -= dy * f * wb;
      });
      const C = S.n.get(D.core.node) || D.core;            // CW1: everything gathers round the core
      let fx = 0, fy = 0;                                // CW1: CIPHER held while it unfolds carries the graph along
      if (S.pin && S.pin.id === D.core.node) { fx = (S.pin.x - C.x) * 0.5; fy = (S.pin.y - C.y) * 0.5; }
      list.forEach(([id, q]) => {
        if (S.pin && S.pin.id === id) { q.x += (S.pin.x - q.x) * 0.5; q.y += (S.pin.y - q.y) * 0.5; q.vx = q.vy = 0; return; }
        if ((fx || fy) && !q.placed) { q.x += fx * 0.88; q.y += fy * 0.88; }
        if (q.fixed || q.placed) { q.vx = q.vy = 0; return; }
        if (q.gold) { q.vx += (C.x - q.x) * 0.01 * al; q.vy += (C.y + GAP + 170 - q.y) * 0.012 * al; }   // F8: Security First below CIPHER
        else { q.vx += (C.x - q.x) * 0.01 * al; q.vy += (C.y - q.y) * 0.01 * al; }
        q.vx *= FREE_KEEP; q.vy *= FREE_KEEP;
        const v = Math.hypot(q.vx, q.vy); if (v > 40) { q.vx *= 40 / v; q.vy *= 40 / v; }
        q.x += q.vx; q.y += q.vy;
        if (q.gold) {                                    // F8: no gold within the gap of the core (its glow and label too)
          const dx = q.x - C.x, dy = q.y - C.y, d = Math.hypot(dx, dy), R = GAP + 60 + (q.big ? q.r : 0);
          if (d < R) { const ux = d > 1 ? dx / d : 0, uy = d > 1 ? dy / d : 1; q.x = C.x + ux * R; q.y = C.y + uy * R; q.vx *= 0.3; q.vy *= 0.3; }
        }
        if (q.born < 1) q.born = Math.min(1, q.born + 0.02);
      });
    }
  }
  function stepRest(steps) {                             // CW1j: the rest shape, pulled by the hand (see setRest)
    const S = SIM, K = REST, keep = RM ? K.keepRM : K.keep;
    for (let s = 0; s < steps; s++) {
      if (S.idle && !S.pin) return;
      let vmax = 0;
      S.order.forEach(([id, q]) => {
        if (q.born < 1) q.born = Math.min(1, q.born + 0.02);
        if (S.pin && S.pin.id === id) { q.x = S.pin.x; q.y = S.pin.y; q.vx = q.vy = 0; return; }
        if (q.par == null || q.placed) { q.vx = q.vy = 0; return; }        // CIPHER and a placed item stay where they were left
        const p = S.n.get(q.par), hx = p.x + q.off[0], hy = p.y + q.off[1];
        q.vx = (q.vx + (hx - q.x) * K.ka) * keep; q.vy = (q.vy + (hy - q.y) * K.ka) * keep;
        const v = Math.hypot(q.vx, q.vy); if (v > K.vmax) { q.vx *= K.vmax / v; q.vy *= K.vmax / v; }
        q.x += q.vx; q.y += q.vy; vmax = Math.max(vmax, Math.abs(q.vx) + Math.abs(q.vy));
      });
      S.order.forEach(([id, q]) => {                     // a string pulled longer tugs a little on the item it hangs from
        if (q.par == null) return; const p = S.n.get(q.par); if (p.par == null || p.placed || (S.pin && S.pin.id === q.par)) return;
        const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || 1, f = (d - q.L) / d * K.tug;
        if (Math.abs(d - q.L) > 0.5) { p.vx += dx * f; p.vy += dy * f; }
      });
      S.still = !S.pin && vmax < K.sleepV ? (S.still || 0) + 1 : 0;      // still for a moment: asleep (a tug may hold a part a little off its home)
      if (S.still >= 20) { S.idle = true; ST.dyn = true; return; }
    }
  }
  function fitFree() {                                  // the camera glides so the whole free graph is on screen (only the camera moves)
    if (!SIM || SIM.mode !== 'free') return;
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    const at = SIM.glide ? [...SIM.glide.to.values()] : [...SIM.n.values()].map((q) => [q.x, q.y]);   // CW1j: back from the tree: her places
    at.forEach(([x, y]) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); });
    // CW1i: a phone gives the graph its width (names need the room) and keeps its top bulb clear of the header
    const bar = ST.W < 430 && $('bar') && $('bar').getBoundingClientRect(), padX = ST.W < 430 ? 56 : 120, padT = bar && bar.height ? Math.max(60, bar.bottom + 56) : 60, padB = 90, s = Math.max(ST.fit * 0.8, Math.min(ST.fit * 1.6, (ST.W - 2 * padX) / (x1 - x0 || 1), (ST.H - padT - padB) / (y1 - y0 || 1)));
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; ST.freeFitS = s;
    ST.fly = { t0: performance.now(), from: [ST.s, ST.ox, ST.oy], to: [s, ST.W / 2 - cx * s, (ST.H + padT - padB) / 2 - cy * s] }; ST.target = null;
  }
  function snapBack(now) {                               // the whole graph glides back into the tree
    if (ST.view !== 'free' || !SIM) return;
    now = now ?? performance.now();
    const G = SIM.glide;                                 // CW1j: remember her free graph for this visit (places + rest shape)
    FREEMEM = { rest: !!SIM.rest, k: SIM.k || 0, alpha: SIM.alpha, n: new Map() };
    SIM.n.forEach((q, id) => { const g = G && G.to.get(id); FREEMEM.n.set(id, { x: g ? g[0] : q.x, y: g ? g[1] : q.y, placed: !!q.placed, off: q.off && q.off.slice() }); });
    SIM.glide = null;
    const tree = revealed(), from = new Map(), to = new Map();
    SIM.n.forEach((q, id) => {
      from.set(id, [q.x, q.y, q.born]);
      const h = tree.has(id) ? POS[id] : (POS[OWNER[id]] || D.core);
      to.set(id, [h.x, h.y, tree.has(id) ? 1 : 0]);
    });
    SIM.pin = null; FD = null; TL.clear(); TB.length = 0; TMB.clear(); ST.view = 'snapping';   // CW1h: Back to tree returns everything
    glideHome(); ST.snap = { t0: now - (1 - ST.freeK) * (RM ? 300 : 1400), from, to };
    $('viewBtn').textContent = 'Interactive Graph'; $('viewBtn').setAttribute('aria-pressed', 'false');
    document.body.classList.remove('free');
  }
  function stepSnap(now) {
    const S = ST.snap, u = Math.min(1, (now - S.t0) / (RM ? 300 : 1400)), f = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
    SIM.n.forEach((q, id) => { const a = S.from.get(id), b = S.to.get(id); q.x = a[0] + (b[0] - a[0]) * f; q.y = a[1] + (b[1] - a[1]) * f; q.born = a[2] + (b[2] - a[2]) * f; });
    ST.freeK = 1 - f;
    if (u >= 1) { SIM = null; ST.view = 'tree'; ST.snap = null; ST.freeK = 0; freeLines.visible = false; buildRings(); rebuildHair(); ST.dyn = true; }
  }
  function freeHi() {                                    // the selected node's strings light up, the rest step back
    if (!SIM || SIM.mode !== 'free') return;
    const a = freeLines.geometry.attributes.aHi, sel = ST.sel;
    // CW1: the selected node's strings glow brighter, the rest stay lit
    SIM.edges.forEach(([x, y], i) => { const v = !sel ? 1 : (x === sel || y === sel ? 3.2 : 1); a.array[i * 2] = a.array[i * 2 + 1] = v; });
    a.needsUpdate = true;
  }
  // CW1h: ONLY THE TENDRILS THAT ARE NEEDED. In the free graph a tendril shows only while a page hangs on it (a page's
  // micro dendrite extends it); her painted frills past each bulb and the platform fade out there. In the tree view
  // everything is back, exactly as she painted it.
  const hideAmt = () => (ST.view === 'tree' ? 0 : ST.freeK);
  function usedTendrils() {
    const u = new Set(); if (!SIM || SIM.mode !== 'free' || !SIM.fib) return u;
    SIM.fib.forEach((f) => { if (f.kind !== 'micro' || !BULB[f.par]) return; const pk = TPICK.get(f.kid); if (pk && !pk.item && TENDRILS[f.par][pk.t]) u.add(f.par + '|' + TENDRILS[f.par][pk.t].i); });
    return u;
  }
  let KEEPSIG = '';
  function updateKeep() {
    const u = usedTendrils(), sig = [...u].sort().join(','); if (sig === KEEPSIG) return; KEEPSIG = sig;
    const ud = dendLines.userData, keepOf = (t) => (t === 0 ? 1 : TTAG[t] && TTAG[t].node != null && u.has(TTAG[t].node + '|' + TTAG[t].i) ? 1 : 0);
    [[ud.lines, ud.tags], [ud.pts, ud.dtags]].forEach(([o, tags]) => { const a = o.geometry.attributes.aKeep; for (let v = 0; v < tags.length; v++) a.array[v] = keepOf(tags[v]); a.needsUpdate = true; });
  }
  function updateDynamic() {
    hairGroup.children.forEach((l) => { const u = l.userData; if (u.micro) setMicro(l.geometry, u.parent, u.k, u.bend); else setCurve(l.geometry, ...hairEnds(u.parent, u.k), u.bend, true); });
    synGroup.children.forEach((l) => { const u = l.userData, a = V(u.a), b = V(u.b); if (a && b) setCurve(l.geometry, a.x, a.y, (a.z || 0) + 2, b.x, b.y, (b.z || 0) + 2, u.bend); });
    updateRings(); rebuildPoints();
    if (SIM && SIM.mode === 'free' && freeLines.visible) {
      const arr = freeLines.geometry.attributes.position.array, hw = D.size[0] / 2, hh = D.size[1] / 2;
      SIM.edges.forEach(([ia, ib], i) => {              // CW1j: one straight line per string, end to end (always taut)
        const a = V(ia), b = V(ib), o = i * 6, va = Math.min(SIM.n.get(ia).born, SIM.n.get(ib).born);
        arr[o] = a.x - hw; arr[o + 1] = hh - a.y; arr[o + 2] = 6; arr[o + 3] = va > 0.02 ? b.x - hw : a.x - hw; arr[o + 4] = va > 0.02 ? hh - b.y : hh - a.y; arr[o + 5] = 6;
      });
      freeLines.geometry.attributes.position.needsUpdate = true;
    }
  }
  // CW1g: TAKING HOLD OF A FIBRE (free graph). A press on a main dendrite / tendril (her painted branch, carried by the
  // living-branch field) or on a page's micro dendrite pulls that point; let go, the fibre stays bent there. A main bend
  // is a soft local offset on its own branch (fading out at the core's rim and at the bulb); a micro bend is a smooth
  // bump along the micro dendrite. Back to tree eases every bend out; a new free graph starts with none.
  function bendGain(b) {                                 // how far the held point moves per px of its bend's offset
    // measured with this bend alone in slot 0 of an otherwise unbent field; the slot and the count are put back exactly
    const n = LV.uLvNB.value, d = LV.uLvBd.value[0], q = LV.uLvBs.value[0], d0 = d.clone(), q0 = q.clone(), k0 = LV.uLvK.value;
    LV.uLvNB.value = 1; LV.uLvK.value = 1; d.set(b.x, b.y, 0, 0); q.set(b.bi, b.sig, b.rb, b.s0); const p0 = liveJS(b.x, b.y);
    d.set(b.x, b.y, 10, 0); const p1 = liveJS(b.x, b.y);
    d.copy(d0); q.copy(q0); LV.uLvNB.value = n; LV.uLvK.value = k0;
    return (p1[0] - p0[0]) / 10;
  }
  function mainBend(c) {                                 // which branch a held point belongs to, and its bend (new or re-used)
    if (!LV.uLvN.value || (ST.view !== 'tree' && !(LV.uLvK.value > 0))) return null;
    const k0 = LV.uLvK.value; LV.uLvK.value = 1;         // CW1h: in the tree the weights are read with the field on (it is the identity there)
    liveJS(c.x, c.y); LV.uLvK.value = k0; const w = Array.from(LVW.subarray(0, LV.uLvN.value)), ws = LVWS;   // how much each branch holds the point
    let bi = -1; w.forEach((v, i) => { if (bi < 0 || v > w[bi]) bi = i; });
    if (bi < 0 || w[bi] < 0.2) return null;
    if (ST.view === 'tree' && LVB[bi] && LVB[bi].slot === 'base') return null;   // CW1h: the trunk stays on its stand
    const C0 = LV.uLvC0.value, B0 = LV.uLvB0.value[bi], rb = LV.uLvBR.value[bi] || 20;   // the bulb's whole (rigid) disc + glow
    const dc = Math.hypot(c.x - C0.x, c.y - C0.y) - LV.uLvR.value * 1.05, db = Math.hypot(c.x - B0.x, c.y - B0.y) - rb;
    if (dc < 12 || db < 12) return null;                 // the core and the bulbs themselves are not fibres
    const B = bendStore(); let k = -1, kd = 1e9;
    B.forEach((b, i) => { const d = Math.hypot(b.x - c.x, b.y - c.y); if (b.bi === bi && d < kd && d < b.sig * 0.6) { k = i; kd = d; } });   // re-use a bend only right there
    if (k < 0 && B.length >= LVBN) return null;          // every bend in use: the press pans
    const b = k >= 0 ? B[k] : { bi, x: c.x, y: c.y, ox: 0, oy: 0, rb, s0: Math.max(1e-3, w[bi] / ws), sig: Math.max(16, Math.min(110, 0.35 * Math.min(dc, db))) };
    b.gain = bendGain(b);
    if (!(b.gain > 0.15)) return null;
    return Object.assign(c, { bi, k, b, x: b.x, y: b.y });
  }
  function microAt(c, out) {                             // the drawn point of a micro dendrite at c.t (picture px)
    const e = microEnds(c.par, c.kid); if (!e) return null; microPts(e, c.kid, c.bend, false, out); return out[Math.round(c.t * (MN - 1))];
  }
  function fibreHit(sx, sy) {
    const tree = ST.view === 'tree';                     // CW1h: in the tree too (her branches and the opened pages' fibres)
    if (!tree && (ST.view !== 'free' || !SIM || SIM.mode !== 'free' || !SIM.fib)) return null;
    let best = null, bd = 8, micro = null;               // a fibre is taken only right on it; elsewhere a press pans (free graph)
    const list = tree ? hairGroup.children.filter((l) => l.userData.micro).map((l) => ({ kind: 'micro', par: l.userData.parent, kid: l.userData.k, bend: l.userData.bend }))
      : SIM.fib.filter((f) => f.kind === 'micro' && Math.min(SIM.n.get(f.a).born, SIM.n.get(f.b).born) >= 0.5);
    list.forEach((f) => {
      const e = microEnds(f.par, f.kid); if (!e) return; microPts(e, f.kid, f.bend, false, FHP);
      for (let i = 3; i < MN - 3; i++) { const [x, y] = toScreen(FHP[i][0], FHP[i][1], 6), d = Math.hypot(x - sx, y - sy); if (d < bd) { bd = d; best = micro = { kind: 'micro', kid: f.kid, par: f.par, bend: f.bend, t: i / (MN - 1) }; } }
    });
    for (let j = 0; j < FHIT.length; j++) {
      const [lx, ly] = shownAt(FHIT[j][0], FHIT[j][1]), [x, y] = toScreen(lx, ly, 4), d = Math.hypot(x - sx, y - sy);
      if (d < bd) { bd = d; best = { kind: 'main', x: FHIT[j][0], y: FHIT[j][1] }; }
    }
    return best && best.kind === 'main' ? (mainBend(best) || micro) : best;
  }
  function fibreScreen(c) {                              // where the held fibre point is drawn now (screen px)
    if (c.kind === 'main') { const [x, y] = shownAt(c.b.x, c.b.y); return toScreen(x, y, 4); }
    const p = microAt(c, FHP); return p ? toScreen(p[0], p[1], 6) : null;
  }
  function fibreGrab(c, sx, sy) {                        // the held point keeps its offset from the pointer (no jump)
    if (c.kind === 'main') { const B = bendStore(); if (c.k < 0) { B.push(c.b); c.k = B.length - 1; } }
    else {
      const was = microAt(c, FHP); if (!was) return; const p = was.slice();
      const MB = mbStore(), mb = MB.get(c.kid);           // one bend per micro dendrite: re-anchored where it is held now
      if (mb && Math.abs(mb.t - c.t) > 1e-6) { mb.t = c.t; const q = microAt(c, FHP); mb.ox += p[0] - q[0]; mb.oy += p[1] - q[1]; }
      else if (!mb) MB.set(c.kid, { t: c.t, ox: 0, oy: 0 });
    }
    const p = fibreScreen(c); if (!p) return;
    FD = { c, dx: p[0] - sx, dy: p[1] - sy, sx, sy, view: ST.view }; ST.dyn = true;
  }
  function solveFibre() {                                // while held: the held point sits exactly under the pointer
    const F = FD && FD.view === ST.view && (ST.view === 'tree' || (SIM && SIM.mode === 'free')) && FD; if (!F) return;
    const c = F.c, p = fibreScreen(c); if (!p) return;
    const ex = (F.sx + F.dx - p[0]) / ST.s, ey = (F.sy + F.dy - p[1]) / ST.s;   // the error, in picture px
    if (c.kind === 'main') { c.b.ox += ex / c.b.gain; c.b.oy += ey / c.b.gain; }
    else { const MB = mbStore(), mb = MB && MB.get(c.kid); if (mb) { mb.ox += ex; mb.oy += ey; } }
    ST.dyn = true;
  }
  function grab(id, wx, wy) {
    if (ST.view === 'tree' && LIVE3) { if (!SIM || SIM.mode !== 'live') SIM = liveSim(); SIM.home = null; SIM.idle = false; SIM.still = 0; }   // CW2c
    else if (ST.view === 'tree') { if (!SIM) SIM = treeSim(null); }
    else if (SIM) {                                       // CW1j: the graph wakes and swings round the hand
      if (SIM.glide) { SIM.glide.to.forEach((b, i) => { const q = SIM.n.get(i); q.x = b[0]; q.y = b[1]; q.born = 1; }); SIM.glide = null; }   // mid-glide: her places first
      SIM.idle = false; SIM.still = 0; }
    SIM.pin = { id, x: wx, y: wy };
  }
  function release() {
    if (FD) { FD = null; ST.dyn = true; return; }        // CW1g: a pulled fibre stays bent where it is let go (CW1j: tree view only)
    if (!SIM) return;
    const pin = SIM.pin, was = pin && pin.id; SIM.pin = null; SIM.alphaTarget = 0;
    if (SIM.mode === 'tree' && was) {                    // CW1h: in the tree a dropped part STAYS where it is dropped
      const at = offCore(was, pin.x, pin.y, coreNow()); TL.set(was, { x: at.x - TS.x, y: at.y - TS.y }); /* CW2: relative to the tree; CW2b: it glides the last bit there with its own momentum (no snap) */ ST.dyn = true; }
    if (SIM.mode === 'live' && was) {                    // CW2c: as in the free graph: it STAYS where it was left; the rest settles round it
      const q = SIM.n.get(was); if (q) { q.x = pin.x; q.y = pin.y; q.vx = q.vy = 0; if (was !== D.core.node) q.placed = true; } SIM.idle = false; SIM.still = 0; }
    if (SIM.mode === 'free' && was) {                    // CW1j: let go, it STAYS exactly where it was left; the rest settles round it
      const q = SIM.n.get(was); if (q) { q.x = pin.x; q.y = pin.y; q.vx = q.vy = 0; if (was !== D.core.node) q.placed = true; }
      SIM.idle = false;
    }
  }
  function offCore(id, x, y, C) {                        // a bulb cannot sit inside the core: dropped there, it rests just outside its rim
    if (!BULB[id]) return { x, y };
    const i = LVB.findIndex((b) => b.node === id), m = D.core.r + (i >= 0 ? LV.uLvBR.value[i] : (POS[id] || {}).r || 20) + 8, dx = x - C.x, dy = y - C.y, d = Math.hypot(dx, dy);
    if (d >= m) return { x, y }; const ux = d > 1e-3 ? dx / d : 0, uy = d > 1e-3 ? dy / d : -1; return { x: C.x + ux * m, y: C.y + uy * m };
  }
  function setView(v) { if (v === 'free') enterFree(); else snapBack(); }
  // CW1h: the tree's own state. The living field is on only while a bulb or a branch is away from her painting (so an
  // untouched tree is her exact pixels); it eases in and out. Reset eases every bend out and sends every part home.
  function treeMoved() { return tsOn() || TL.size > 0 || TB.length > 0 || TMB.size > 0 || !!(SIM && SIM.mode === 'tree' && [...SIM.n.entries()].some(([id, q]) => Math.abs(q.x - POS[id].x) + Math.abs(q.y - POS[id].y) > 0.05)); }
  function treeField() {
    if (tsOn() || ST.tsDrag) return true;                 // CW2: the whole tree is away from its home
    if (TB.length || (FD && FD.view === 'tree' && FD.c.kind === 'main')) return true;
    for (const id of TL.keys()) if (BULB[id]) return true;
    if (SIM && SIM.mode === 'tree') for (const [id, q] of SIM.n) if (q.big && Math.abs(q.x - POS[id].x) + Math.abs(q.y - POS[id].y) > 0.05) return true;
    return !!(SIM && SIM.mode === 'tree' && SIM.pin && BULB[SIM.pin.id]);
  }
  function stepTreeState(now) {
    const dt = Math.min(0.1, Math.max(0, (now - (ST.tkT || now)) / 1000)); ST.tkT = now;
    if (ST.tbFade != null && ST.tbFade < 1) {            // Reset: the bends ease out, then they are gone
      ST.tbFade = Math.max(0, ST.tbFade - dt / (RM ? 0.05 : 0.6)); ST.dyn = true;
      if (ST.tbFade <= 0) { TB.length = 0; TMB.clear(); ST.tbFade = 1; }
    }
    const want = !LIVE3 && ST.view === 'tree' && treeField() ? 1 : 0, k0 = ST.treeK || 0;   // CW2c: her painting is never warped
    ST.treeK = RM || want === k0 ? want : want > k0 ? Math.min(1, k0 + dt / 0.25) : Math.max(0, k0 - dt / 0.25);
    if (ST.treeK !== k0) ST.dyn = true;
    if (ST.tsT) {                                        // CW2b (Loy: smooth, flexible): the whole tree follows its target on a soft
      const T = ST.tsT, V = ST.tsV = ST.tsV || { x: 0, y: 0 }, W0 = TS_W, Z = TS_Z;   // spring - eased in, a gentle follow-through
      if (RM) { TS.x = T.x; TS.y = T.y; V.x = V.y = 0; }                     // and a soft overshoot when let go; never a jump
      else for (let h = dt, k = 0; h > 1e-4 && k < 6; k++) { const d = Math.min(h, 1 / 120);
        V.x += ((T.x - TS.x) * W0 * W0 - V.x * 2 * Z * W0) * d; V.y += ((T.y - TS.y) * W0 * W0 - V.y * 2 * Z * W0) * d; TS.x += V.x * d; TS.y += V.y * d; h -= d; }
      ST.dyn = true;
      if (!ST.tsDrag && Math.hypot(T.x - TS.x, T.y - TS.y) < 0.02 && Math.hypot(V.x, V.y) < 0.05) { TS.x = T.x; TS.y = T.y; V.x = V.y = 0; ST.tsT = null; }
    }
    const camAway = Math.abs(ST.s - ST.fit) > 1e-3 || Math.abs(ST.ox - Math.round((ST.W - D.size[0] * ST.s) / 2)) > 1 || Math.abs(ST.oy - Math.round((ST.H - D.size[1] * ST.s) / 2 + ST.pad / 2 + dropPx())) > 1;
    const rb = document.getElementById('resetBtn'); if (rb) { const show = ST.view === 'tree' && (treeMoved() || liveMoved() || (camAway && !ST.fly)); if (rb.hidden === show) rb.hidden = !show; }
  }
  function resetTree() {                                 // CW1h: every part back to her tree (with a little swing), bends eased out
    if (ST.view !== 'tree') return;
    if (LIVE3) { liveReset(); glideHome(); FD = null; ST.dyn = true; return; }   // CW2c
    if (TL.size || tsOn()) { SIM = treeSim(SIM && SIM.mode === 'tree' ? SIM : null); TL.clear(); }
    if (tsOn() || ST.tsT) ST.tsT = { x: 0, y: 0 };      // CW2: the whole tree comes home too (CW2b: on the same soft spring)
    glideHome();                                          // CW2: and the view (zoom) is the home view again
    if (TB.length || TMB.size) ST.tbFade = 0.999;
    FD = null; ST.dyn = true;
  }

  // ------------------------------------------------------------------ frame
  // CW1b: what the core's home spot shows while the core is dragged away in the free graph (Loy picks):
  // 'B' (default, CW1c) a soft glow of the core, no hole, no second full core; 'A' her drawn core stays lit in place
  let HOME = null;
  function coreHome() {
    if (HOME) return HOME;
    let q = null; try { q = new URLSearchParams(location.search).get('home'); } catch (e) { /* no query */ }
    HOME = String(window.CONNECTOME_CORE_HOME || q || 'B').toUpperCase() === 'A' ? 'A' : 'B'; return HOME;
  }
  function lensList(now) {
    const L = [], C = [], linked = new Set();      // CW1: the parts linked to what is open keep a glowing bulb
    if (ST.sel) { if (BULB[ST.sel]) Object.keys(XL[ST.sel] || {}).forEach((o) => linked.add(o)); else (LINKS[ST.sel] || []).forEach(([o]) => { if (OWNER[o]) linked.add(OWNER[o]); }); }
    Object.values(BULB).forEach((b) => {
      if (b.slot === 'core' || L.length >= 16) return;
      // CW1c: with living branches the painted bulb travels with its node, so its lens does too
      const p = V(b.node), [sx, sy] = toScreen(p.x, p.y, 0);
      const hv = b.node === ST.hover ? ease((now - ST.hoverT) / 260) : 0, sl = Math.max(b.node === ST.sel ? 0.6 : linked.has(b.node) ? 0.32 : 0, 0.5 * glowOf(b.node, now));
      const flex = 1 + (RM ? 0 : 0.035 * hv * Math.sin((now - ST.hoverT) / 90) * Math.exp(-(now - ST.hoverT) / 700));
      const c = col3(colourOf(b.node));
      L.push(new THREE.Vector4(sx * ST.dpr, (ST.H - sy) * ST.dpr, (p.r + 3) * ST.s * flex * ST.dpr, 0.10 + 0.32 * Math.max(hv, sl)));
      C.push(new THREE.Vector4(c.r, c.g, c.b, Math.max(hv, sl * 0.6) + (colourOf(b.node) === D.colours.lav ? 2 : 0)));   // 2026-12-19 (Loy): the lavender bulbs are metallic lavender
    });
    return [L, C];
  }
  // CW1c: one point per painted pixel of her branches (the floor and the core are left to the painting and the core
  // sprite). Low power: one point per 2 x 2 block (its average colour), drawn 2 px wide: same picture, a quarter of the work.
  const LIVE_GEO = {};
  const FLOOR_TOP = [680, 730];                          // CW1h: where her platform begins below the core (picture px, soft edge)
  function ensureLiving() {
    const low = !!ST.low; if (livePts && livePts.userData.low === low) return;
    if (!LIVE_GEO[low]) {
      const img = ST.livePic, W = D.size[0], H = D.size[1], c2 = document.createElement('canvas'); c2.width = W; c2.height = H;
      const cx = c2.getContext('2d', { willReadFrequently: true }); cx.drawImage(img, 0, 0, W, H);
      const px = cx.getImageData(0, 0, W, H).data, st = low ? 2 : 1, cap = Math.ceil(W / st) * Math.ceil(H / st);
      const pos = new Float32Array(cap * 3), col = new Float32Array(cap * 3), hid = new Float32Array(cap), rt = new Float32Array(cap), rf = new Float32Array(cap), F = LV.uLvFloor.value, R = D.core.r;
      // CW1h: what each painted point is: the platform (below the roots) or a frill past its bulb (the branch nearest
      // it runs from the core to a bulb and the point lies beyond that bulb's disc) - both fade out in the free graph
      const BR = LVB.map((b, i) => { const p = POS[b.node] || b, dx = p.x - D.core.x, dy = p.y - D.core.y, L = Math.max(Math.hypot(dx, dy), 1); return { x: p.x, y: p.y, ux: dx / L, uy: dy / L, L, rb: LV.uLvBR.value[i] || 20 }; });
      const hidAt = (X, Y) => {
        const fl = smooth(D.core.y + FLOOR_TOP[0], D.core.y + FLOOR_TOP[1], Y);
        let best = null, bd = 1e9; const qx = X - D.core.x, qy = Y - D.core.y;
        BR.forEach((b) => { const t = (qx * b.ux + qy * b.uy) / b.L; if (t < 0) return; const n = Math.abs(qx * -b.uy + qy * b.ux), d = t <= 1 ? n : Math.min(Math.hypot(X - b.x, Y - b.y), n + (t - 1) * b.L * 0.5); if (d < bd) { bd = d; best = { b, t }; } });
        const fr = best && best.t > 1 ? smooth(best.b.rb, best.b.rb + 24, Math.hypot(X - best.b.x, Y - best.b.y)) : 0;
        return Math.max(fl, fr);
      };
      let n = 0;
      for (let y = 0; y < H; y += st) for (let x = 0; x < W; x += st) {
        let r = 0, g = 0, b = 0, k = 0;
        for (let dy = 0; dy < st && y + dy < H; dy++) for (let dx = 0; dx < st && x + dx < W; dx++) { const i = ((y + dy) * W + x + dx) * 4; r += px[i]; g += px[i + 1]; b += px[i + 2]; k++; }
        r /= k * 255; g /= k * 255; b /= k * 255;
        if (0.2126 * r + 0.7152 * g + 0.0722 * b < 2 / 255) continue;           // empty background
        const X = x + st / 2, Y = y + st / 2, w = smooth(R + 1, R + 4, Math.hypot(X - D.core.x, Y - D.core.y));   // CW1d: the floor is living too
        if (w <= 0.002) continue;
        const fy = smooth(F.x, F.y, Y), ro = fy > 0 ? smooth(0.02, 0.08, r - b) * smooth(0.03, 0.10, r) : 0;   // CW2b: a gold root on the floor band
        if (w * (1 - fy) <= 0.002 && ro <= 0.002) continue;   // CW2: the floor stays painted (not a living point); CW2b: her roots are living
        pos[n * 3] = X; pos[n * 3 + 1] = Y; col[n * 3] = r * w; col[n * 3 + 1] = g * w; col[n * 3 + 2] = b * w; hid[n] = hidAt(X, Y); rt[n] = ro; rf[n] = fy; n++;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos.subarray(0, n * 3), 3)); g.setAttribute('color', new THREE.BufferAttribute(col.subarray(0, n * 3), 3));
      g.setAttribute('aHid', new THREE.BufferAttribute(hid.subarray(0, n), 1));   // CW1h
      g.setAttribute('aRoot', new THREE.BufferAttribute(rt.subarray(0, n), 1)); g.setAttribute('aRf', new THREE.BufferAttribute(rf.subarray(0, n), 1));   // CW2b
      LIVE_GEO[low] = g;
    }
    if (!livePts) { livePts = new THREE.Points(LIVE_GEO[low], liveMat); livePts.frustumCulled = false; liveScene.add(livePts); }
    livePts.geometry = LIVE_GEO[low]; livePts.userData.low = low; liveMat.uniforms.uPs.value = low ? 2 : 1;
  }
  const LVB = [], LVS = [];                              // the bulbs that hold branches, and their spring-lagged copies
  // CW1g: THE LIVING CANVAS GROWS WITH WHAT THE VIEWER MOVES. It is her picture's size (carried with the core); a bulb
  // dropped beyond it, or a bend that reaches past it, would be cut off at its edge. So it covers a box: the picture plus
  // every bulb's place (and its reach) and every bend, at the same 1:1 density, growing in 128 px steps (to the GPU's
  // limit) and back to exactly the picture in the tree view. With the picture's box every mapping is the one before.
  const LV_REACH = 280, BOX_STEP = 512, BOX_MAX = () => Math.min(ST.low ? 2048 : 4096, (renderer && renderer.capabilities.maxTextureSize) || 4096);
  function liveBox(ox, oy) {
    const B = LV.uLvBox.value, W = D.size[0], H = D.size[1], M = BOX_MAX();
    let x0 = 0, y0 = 0, x1 = W, y1 = H;
    if ((ST.view !== 'tree' && SIM) || (ST.view === 'tree' && ST.treeK > 0)) {   // CW1h: the tree too, while its parts are moved
      LVB.forEach((b) => { const p = P(b.node); if (!p) return; const r = LV_REACH + ((POS[b.node] && POS[b.node].r) || 0);
        x0 = Math.min(x0, p.x - ox - r); y0 = Math.min(y0, p.y - oy - r); x1 = Math.max(x1, p.x - ox + r); y1 = Math.max(y1, p.y - oy + r); });
      bendStore().forEach((b) => { const [lx, ly] = liveJS(b.x, b.y), r = b.sig * 3;   // where the bend is drawn (canvas px)
        x0 = Math.min(x0, lx - ox - r); y0 = Math.min(y0, ly - oy - r); x1 = Math.max(x1, lx - ox + r); y1 = Math.max(y1, ly - oy + r); });
      x0 = Math.min(x0, B.x); y0 = Math.min(y0, B.y); x1 = Math.max(x1, B.x + B.z); y1 = Math.max(y1, B.y + B.w);   // grow only while free
    }
    const st = (v) => Math.ceil(Math.max(0, v) / BOX_STEP) * BOX_STEP;   // outward, in big steps (few reallocations)
    const fit = (lo, hi, S) => { const a = st(-lo), b = st(hi - S), room = M - S;   // her picture always whole; the far parts trimmed to the limit
      if (a + b <= room) return [-a, S + b]; const k = room / (a + b); return [-Math.floor(a * k), S + Math.floor(b * k)]; };
    [x0, x1] = fit(x0, x1, W); [y0, y1] = fit(y0, y1, H);
    if (x0 === B.x && y0 === B.y && x1 - x0 === B.z && y1 - y0 === B.w) return;
    const resize = x1 - x0 !== B.z || y1 - y0 !== B.w;
    B.set(x0, y0, x1 - x0, y1 - y0);
    if (resize) liveRT.setSize(B.z, B.w);                // reallocated only when its size changes
    if (liveQuad) liveQuad.scale.set(B.z, B.w, 1);
  }
  function updateLiving(now) {
    if (!LVB.length) { Object.values(BULB).forEach((b) => { if (b.slot !== 'core' && LVB.length < LVN) LVB.push(b); }); LV.uLvN.value = LVB.length;
      LVB.forEach((b, i) => { LV.uLvBR.value[i] = 1.5 * ((POS[b.node] && POS[b.node].r) || b.r || 20) + 6; }); }
    const dt = Math.min(0.05, Math.max(0, (now - (ST.lvT || now)) / 1000)); ST.lvT = now;
    LV.uLvK.value = ST.lvTest ? 1 : ST.view === 'tree' ? ST.treeK : 0;   // CW1h: tree only while moved; CW1j: never in the free graph (her painting stays on its base)
    const c = coreNow(); LV.uLvC1.value.set(c.x, c.y);
    LV.uLvRootMv.value = smooth(2, 10, Math.hypot(c.x - D.core.x, c.y - D.core.y));   // CW2b: the roots go with a moved tree
    const ox = LV.uLvK.value > 0 ? c.x - D.core.x : 0, oy = LV.uLvK.value > 0 ? c.y - D.core.y : 0;   // CW1d: the living canvas is carried with the core
    LV.uLvOff.value.set(ox, oy); liveBox(ox, oy);
    if (liveQuad) { const b = LV.uLvBox.value; liveQuad.visible = LV.uLvK.value > 0; liveQuad.position.set(ox + b.x + b.z / 2 - D.size[0] / 2, -(oy + b.y + b.w / 2 - D.size[1] / 2), 0); }
    if (depthGlow) depthGlow.position.set(ox, -oy, 18);
    const tg = [[c.x, c.y], ...LVB.map((b) => { const p = P(b.node) || b; return [p.x, p.y]; })];
    solveFibre();                                         // CW1g: the viewer's bends (eased out by Back to tree)
    const BK = ST.view === 'tree' ? ST.treeK * (ST.tbFade ?? 1) : ST.freeK, BB = bendStore();   // CW1h: the tree's bends too
    LV.uLvNB.value = BK > 0 ? BB.length : 0;
    BB.forEach((b, k) => { LV.uLvBd.value[k].set(b.x, b.y, b.ox * BK, b.oy * BK); LV.uLvBs.value[k].set(b.bi, b.sig, b.rb, b.s0); });
    tg.forEach((t, i) => {                                // a soft spring: the middle of a branch trails while its ends move
      let q = LVS[i]; if (!q) q = LVS[i] = { x: t[0], y: t[1], vx: 0, vy: 0 };
      if (RM || !dt) { q.x = t[0]; q.y = t[1]; q.vx = q.vy = 0; }
      else for (let h = dt, k = 0; h > 1e-4 && k < 4; k++) { const d = Math.min(h, 1 / 60);
        q.vx += ((t[0] - q.x) * 90 - q.vx * 11) * d; q.vy += ((t[1] - q.y) * 90 - q.vy * 11) * d; q.x += q.vx * d; q.y += q.vy * d; h -= d; }
      if (Math.hypot(t[0] - q.x, t[1] - q.y) < 0.01 && Math.hypot(q.vx, q.vy) < 0.01) { q.x = t[0]; q.y = t[1]; }
      if (i === 0) LV.uLvCL.value.set(q.x, q.y);
      else { LV.uLvB1.value[i - 1].set(t[0], t[1]); LV.uLvBL.value[i - 1].set(q.x, q.y); LV.uLvB0.value[i - 1].set(POS[LVB[i - 1].node] ? POS[LVB[i - 1].node].x : LVB[i - 1].x, POS[LVB[i - 1].node] ? POS[LVB[i - 1].node].y : LVB[i - 1].y); }
    });
    // core home spot while the core is away: A keeps her drawn core, B (default) gives it to the soft glow
    baseMat.uniforms.uKeepCore.value = coreHome() === 'A' ? 1 : 1 - smooth(0, 12, Math.hypot(c.x - D.core.x, c.y - D.core.y));
  }
  // ------------------------------------------------------------------ CW2: tendrils are real content
  // Loy 2026-12-04: a bulb's tendrils are its REAL items, handed in by the page as node.tips = [{ title, link, kids? }]
  // (only from the site's own data); an item with kids is a category whose branch forks into them. Every branch ends in a
  // TINY pulse node, the same size as the light pulses running round the tree (same sprite, same size, same scale); its
  // title shows on hover, and a tap pins it with its real link. A bulb with no items has no tendrils. CIPHER takes the
  // same list (core node .tips), empty until Loy chooses it. The tips hang from their bulb wherever it is (tree moved,
  // bulb pulled, free graph), on a soft spring; reduced motion: no lag and no glow pulse.
  const TIPS = [], TIPUI = { el: null, hover: -1, pinned: -1, built: 0, want: 3, act: null, pv: null, actT: 0 };   // 2026-12-19: act = the item Loy's list chose (red), pv = the item the list is pointing at
  const TIP_S = 15;                                      // == a light pulse's head (stepPulses: sz = 11)
  const TIP_SEG = 8;
  const TIP_LEN = 78;                                    // CW2b: a tendril's base length (her picture px; the old 34 was too short)
  let tipGroup = null;
  const tipOwner = (id) => (id === D.core.node ? coreNow() : V(id));
  function tipCol(id) {
    if (id === D.core.node) return new THREE.Color(0.72, 0.93, 1.0);
    const hex = colourOf(id), cy = new THREE.Color(0.72, 0.93, 1.0);
    if (hex === D.colours.gold) return new THREE.Color(1.0, 0.85, 0.45);   // as a gold pulse
    return ['cyber', 'empower', 'resil', 'lav', 'aqua'].some((k) => D.colours[k] === hex) ? col3(hex).lerp(new THREE.Color(1, 1, 1), hex === D.colours.resil ? 0.12 : 0.45) : cy;
  }
  function labelBoxes() {                                // the names on screen, in her picture's px at the tree's rest
    const out = [];
    document.querySelectorAll('#labels .lbl').forEach((el) => {
      if (+getComputedStyle(el).opacity < 0.05 || !el.offsetWidth) return;
      const q = el.getBoundingClientRect(), [x0, y0] = toWorld(q.left, q.top), [x1, y1] = toWorld(q.right, q.bottom);
      const k = el.dataset.k, p = k && P(k), h = k && POS[k], dx = p && h ? p.x - h.x : 0, dy = p && h ? p.y - h.y : 0;
      if (el.classList.contains('tipl')) return;          // CW2b: tip names are placed after the tips, never pushing them
      out.push([x0 - dx - 6, y0 - dy - 5, x1 - dx + 6, y1 - dy + 5, k]);
    });
    ['bar', 'key', 'resetBtn'].forEach((k) => { const el = $(k); if (!el || el.hidden || !el.offsetWidth) return;   // the page's own controls
      const q = el.getBoundingClientRect(), [x0, y0] = toWorld(q.left, q.top), [x1, y1] = toWorld(q.right, q.bottom); out.push([x0 - 8, y0 - 8, x1 + 8, y1 + 8]); });
    return out;
  }
  function buildTips() {
    TIPS.length = 0;
    const HP = (id) => { const h = POS[id], b = BULB[id]; return b && b.home && h ? { x: D.core.x + b.home.x, y: D.core.y + b.home.y, r: h.r } : h; };   // 2026-12-20: the tendrils fan from where the bulb RESTS (its neutral place), not from its old painted slot
    const W = D.size[0], LB = labelBoxes(), bot = D.core.y + FLOOR_TOP[0] - 20;
    const [sx0, top] = toWorld(14, 14), [sx1] = toWorld(ST.W - 14, 0), xl = Math.max(-200, sx0), xr = Math.min(W + 200, sx1);   // on screen at the home view
    const owners = Object.values(BULB).filter((b) => N[b.node] && Array.isArray(N[b.node].tips) && N[b.node].tips.some((t) => t && t.title));
    const dirs = Object.values(BULB).filter((b) => b.slot !== 'core').map((b) => { const q = HP(b.node) || b; return Math.atan2(q.y - D.core.y, q.x - D.core.x); }).sort((x, y) => x - y);
    owners.forEach((b) => {
      const id = b.node, core = b.slot === 'core', h = HP(id), r = core ? D.core.r : h.r;
      let ang = Math.atan2(h.y - D.core.y, h.x - D.core.x);
      if (core) { let bw = -1; dirs.forEach((x, i) => { const y = i + 1 < dirs.length ? dirs[i + 1] : dirs[0] + 2 * Math.PI; if (y - x > bw) { bw = y - x; ang = (x + y) / 2; } }); }   // its widest gap
      if (b.slot === 'base') ang = Math.PI / 2;
      if (typeof b.tip_dir === 'number') ang = b.tip_dir * Math.PI / 180;   // 2026-12-20 (Loy): Academic's branches go out toward the right wing
      const list = N[id].tips.filter((t) => t && t.title), n = list.length, spread = typeof b.tip_spread === 'number' ? b.tip_spread : b.slot === 'base' ? Math.PI * 1.2 : Math.min(core ? 1.1 : b.slot === 'top' ? 3.3 : 2.6, 0.3 * n + 0.2);
      const a0 = b.slot === 'base' ? -Math.PI / 2 : ang;   // the gold base bulb: its items fan up and to both sides, above the floor
      // CW2b (Loy): a bulb's own name keeps clear of its tendrils: the fan leaves a gap toward the name
      const lb = LB.find((q) => q[4] === id), aL = lb ? Math.atan2((lb[1] + lb[3]) / 2 - h.y, (lb[0] + lb[2]) / 2 - h.x) : null;
      const gap = lb ? Math.min(1.5, Math.max(...[[lb[0], lb[1]], [lb[2], lb[1]], [lb[0], lb[3]], [lb[2], lb[3]]].map(([x, y]) => { const a = Math.atan2(y - h.y, x - h.x); return Math.abs(Math.atan2(Math.sin(a - aL), Math.cos(a - aL))); })) + 0.14) : 0;   // the name's corners, as seen from its bulb
      const clearOf = (a) => { if (aL == null) return a; let d = Math.atan2(Math.sin(a - aL), Math.cos(a - aL)); if (Math.abs(d) >= gap) return a; return aL + (d < 0 ? -gap : gap) + d * 0.25; };
      list.forEach((t, i) => {
        const a = clearOf(b.slot === 'base' ? (i % 2 ? Math.PI : 0) + (i % 2 ? 1 : -1) * (Math.floor(i / 2) / Math.max(1, Math.ceil(n / 2) - 1) - 0.5) * 1.1 : a0 + (n > 1 ? (i / (n - 1) - 0.5) * spread : 0));
        const kids = Array.isArray(t.kids) ? t.kids.filter((k) => k && k.title) : [];
        const d = r + TIP_LEN * (kids.length ? 1.25 + (i % 2) * 0.3 : 1 + (i % 2) * 0.42 + (i % 3) * 0.18);   // CW2b: longer, as in her picture
        const fi = TIPS.length;
        TIPS.push({ id, title: t.title, link: t.link, colour: t.colour, fork: kids.length > 0, par: -1, ox: Math.cos(a) * d, oy: Math.sin(a) * d, side: i % 2 ? 1 : -1, gA: aL, gW: gap });
        kids.forEach((k, j) => {
          const m = kids.length, aa = a + (m > 1 ? (j / (m - 1) - 0.5) * Math.min(2.2, 0.36 * m + 0.2) : 0), dd = TIP_LEN * (0.62 + (j % 2) * 0.3 + (j % 3) * 0.12);
          TIPS.push({ id, title: k.title, link: k.link, fork: false, par: fi, ox: Math.cos(a) * d + Math.cos(aa) * dd, oy: Math.sin(a) * d + Math.sin(aa) * dd, side: j % 2 ? 1 : -1 });
        });
      });
    });
    // settle the layout once (her tree at rest): tips keep clear of each other, CIPHER, every bulb and every name, and
    // stay on her picture above the floor; each keeps near the place its fan gave it
    const Q = TIPS.map((t) => { const h = HP(t.id); return { x: h.x + t.ox, y: h.y + t.oy, x0: h.x + t.ox, y0: h.y + t.oy }; });
    const discs = Object.values(BULB).map((b) => { const h = HP(b.node); return [h.x, h.y, (b.slot === 'core' ? D.core.r : h.r) + 16]; });
    const MS = Math.max(22, 14 / ST.s);                  // at least ~10 screen px between tips (phones too)
    for (let it = 0; it < 240; it++) {
      for (let i = 0; i < Q.length; i++) for (let j = i + 1; j < Q.length; j++) {
        const a = Q[i], c = Q[j], dx = c.x - a.x, dy = c.y - a.y, d = Math.hypot(dx, dy) || 0.01, m = MS;
        if (d < m) { const f = (m - d) / d * 0.5; a.x -= dx * f; a.y -= dy * f; c.x += dx * f; c.y += dy * f; }
      }
      Q.forEach((q, i) => {
        const t = TIPS[i];
        q.x += (q.x0 - q.x) * 0.02; q.y += (q.y0 - q.y) * 0.02;
        if (t.par < 0 && t.gA != null) { const h = HP(t.id), a = Math.atan2(q.y - h.y, q.x - h.x), d = Math.atan2(Math.sin(a - t.gA), Math.cos(a - t.gA));   // CW2b: never into
          if (Math.abs(d) < t.gW) { const L = Math.hypot(q.x - h.x, q.y - h.y), b = t.gA + (d < 0 ? -t.gW : t.gW); q.x = h.x + Math.cos(b) * L; q.y = h.y + Math.sin(b) * L; } }   // its own bulb's name
        if (t.par >= 0) { const f = Q[t.par], dx = q.x - f.x, dy = q.y - f.y, d = Math.hypot(dx, dy) || 0.01, c = Math.max(TIP_LEN * 0.45, Math.min(TIP_LEN * 1.4, d)); q.x = f.x + dx / d * c; q.y = f.y + dy / d * c; }
        discs.forEach(([x, y, r]) => { const dx = q.x - x, dy = q.y - y, d = Math.hypot(dx, dy) || 0.01; if (d < r) { q.x = x + dx / d * r; q.y = y + dy / d * r; } });
        LB.forEach(([x0, y0, x1, y1]) => { if (q.x > x0 && q.x < x1 && q.y > y0 && q.y < y1) {   // out of a name by its nearest edge
          const e = [q.y - y0, y1 - q.y, (q.x - x0) * 1.6, (x1 - q.x) * 1.6], k = e.indexOf(Math.min(...e));
          if (k === 0) q.y = y0 - 0.5; else if (k === 1) q.y = y1 + 0.5; else if (k === 2) q.x = x0 - 0.5; else q.x = x1 + 0.5; } });
        q.x = Math.max(xl, Math.min(xr, q.x)); q.y = Math.max(top, Math.min(bot, q.y));
      });
    }
    TIPS.forEach((t, i) => { const h = HP(t.id); t.ox = Q[i].x - h.x; t.oy = Q[i].y - h.y; t.cur = null; t.c = (t.colour && D.colours[t.colour]) ? col3(D.colours[t.colour]).lerp(new THREE.Color(1, 1, 1), 0.45) : tipCol(t.id); });   // 2026-12-19: a branch may carry the colour of the page it opens
    if (tipGroup) { overGroup.remove(tipGroup); tipGroup.children.forEach((o) => o.geometry.dispose()); }
    tipGroup = new THREE.Group();
    const lg = new THREE.BufferGeometry(), nl = TIPS.length * TIP_SEG * 2;
    lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(nl * 3), 3)); lg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(nl * 3), 3));
    const lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false }));
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TIPS.length * 3), 3)); pg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(TIPS.length * 3), 3));
    pg.setAttribute('aS', new THREE.BufferAttribute(new Float32Array(TIPS.length).fill(TIP_S), 1));
    const pts = new THREE.Points(pg, new THREE.ShaderMaterial({ uniforms: { uS: { value: 1 } }, vertexColors: true,   // the light pulses' own sprite
      vertexShader: 'attribute float aS; uniform float uS; varying vec3 vC; void main(){ vC = color; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_PointSize = aS * uS; }',
      fragmentShader: 'varying vec3 vC; void main(){ float r = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vC * exp(-r * r * 18.0), 1.0); }',
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false }));
    lines.frustumCulled = pts.frustumCulled = false; tipGroup.add(lines); tipGroup.add(pts); tipGroup.userData = { lines, pts };
    overGroup.add(tipGroup);
    if (!TIPUI.el) {
      const el = TIPUI.el = document.createElement('div'); el.id = 'tipCard'; el.hidden = true; el.setAttribute('role', 'tooltip'); document.body.appendChild(el);
      const css = document.createElement('style');
      css.textContent = '#tipCard{position:fixed;z-index:30;max-width:min(280px,80vw);padding:6px 10px;border-radius:10px;font:12px/1.35 system-ui,-apple-system,sans-serif;color:#eaf6ff;background:rgba(8,20,34,.86);border:1px solid rgba(159,216,255,.35);box-shadow:0 4px 18px rgba(0,0,0,.45);pointer-events:none;-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}#tipCard.pin{pointer-events:auto}#tipCard .tt{display:block;font-weight:600}#tipCard a{display:inline-block;margin-top:4px;color:#7fdcff;text-decoration:none}#tipCard a:hover,#tipCard a:focus-visible{text-decoration:underline}#tipCard[hidden]{display:none}#labels .lbl.tipl{font-size:10.5px;font-weight:500;letter-spacing:.01em}#labels .lbl.tipl b{font-weight:650;letter-spacing:.02em}';
      document.head.appendChild(css);
    }
    TIPUI.built = 1; ST.dyn = true;
  }
  function tipHit(sx, sy) {
    let best = -1, bd = 1e9; const lim = matchMedia('(pointer: coarse)').matches ? 24 : 15;   // 2026-12-19: bigger nodes, bigger catch area
    TIPS.forEach((t, i) => { if (t.sx == null) return; const d = Math.hypot(t.sx - sx, t.sy - sy); if (d < lim && d < bd) { bd = d; best = i; } });
    return best;
  }
  function tipShow() {
    const el = TIPUI.el; if (!el) return;
    const i = TIPUI.pinned >= 0 ? TIPUI.pinned : TIPUI.hover;
    if (i < 0 || !TIPS[i]) { if (!el.hidden) el.hidden = true; return; }
    const t = TIPS[i], pin = TIPUI.pinned === i, key = i + (pin ? 'p' : 'h');
    if (el._k !== key) {
      el._k = key; el.className = pin ? 'pin' : ''; el.innerHTML = '';
      const s = document.createElement('span'); s.className = 'tt'; s.textContent = t.title; el.appendChild(s);
      if (pin && t.link) { const a = document.createElement('a'); a.href = t.link; a.textContent = 'Open ↗';
        if (/^https:/.test(t.link)) { a.target = '_blank'; a.rel = 'noopener noreferrer'; } el.appendChild(document.createElement('br')); el.appendChild(a); }
      el.hidden = false;
    }
    const w = el.offsetWidth, h = el.offsetHeight, x = Math.max(6, Math.min(ST.W - w - 6, t.sx + 12)), y = Math.max(6, Math.min(ST.H - h - 6, t.sy - h - 10 < 6 ? t.sy + 12 : t.sy - h - 10));
    el.style.left = Math.round(x) + 'px'; el.style.top = Math.round(y) + 'px';
  }
  function tipHover(i) { if (TIPUI.hover !== i) { TIPUI.hover = i; ST.dyn = true; } tipShow(); }
  function tipOpen(i) { TIPUI.pinned = i; TIPUI.pinT = performance.now(); if (i >= 0) TIPUI.hover = -1; tipShow(); }
  function homeView() {                                  // CW2: Reset / double-tap: everything home, nothing lost off screen
    tipOpen(-1);
    if (ST.view === 'tree') { resetTree(); return; }
    if (ST.view === 'free' && SIM && SIM.mode === 'free') {
      const c = SIM.n.get(D.core.node); if (!c) return; const dx = D.core.x - c.x, dy = D.core.y - c.y;
      if (Math.hypot(dx, dy) < 0.5) { fitFree(); return; }
      const from = new Map(), to = new Map(); SIM.n.forEach((q, id) => { from.set(id, [q.x, q.y, q.born]); to.set(id, [q.x + dx, q.y + dy]); });
      SIM.glide = { t0: performance.now(), from, to }; SIM.idle = false; ST.dyn = true;
    }
  }
  // CW2b (Loy): LABELS LIKE A MAP. Zoomed out only the bulbs are named. A bulb pulled out names its tendrils; zooming in
  // names more of them (a group's name first, then its items) and draws them larger, like a street map. A name never
  // overlaps another name, the page's controls or CIPHER: the lower-priority one is left out until there is room.
  const TIPL_FORK = 1.45, TIPL_LEAF = 2.1;               // zoom (x the home view) at which group names, then item names appear
  // ------------------------------------------------------------------ CW2c (round 3, Loy 2026-12-04): THE LIVING TREE
  // Loy: "the movement on free graph is perfect ... no matter how i wiggle swing the orb or bulbs ... they are stable".
  // So the tree view now runs the free graph's own rest-shape physics, unchanged (stepRest, REST): CIPHER and every
  // bulb (the gold Security First bulb too) can be taken anywhere; the held one sits exactly under the hand, the rest
  // swing after it on the same springs and settle; let go, a bulb STAYS where it was dropped. Her painting is NEVER
  // warped again: the living-branches warp is off (uLvK stays 0). Her painted floor stays as painted (her gold roots on
  // it are taken off it: they are drawn strands now and go with the tree); CIPHER's core and each bulb are her own
  // painted discs, each moved WHOLE as one sprite; every connection is DRAWN fresh each frame from where its two ends
  // are: a glowing dendrite strand, thick at its source and tapering, a slight organic curve, a few short side
  // branchlets, light pulses running along it, in her colours. Items hang from their bulb as thinner strands ending in
  // tiny pulse dots. Home = these strands in her picture's layout (her painting cannot hand over to drawn strands
  // without a visible change, so it is not used as the resting view).
  const LIVE3 = true;
  let spriteGroup = null, strandMesh = null, strandPulses = null;
  const SPR = new Map();                                 // id -> sprite mesh (her painted disc)
  const ROOTS = [];                                      // the gold roots under Security First (decor strands, no items)
  const SPUL = [];                                       // light pulses on the strands
  const liveOn = () => LIVE3 && ST.view === 'tree';
  function liveSim() {
    const n = new Map(), C = D.core.node;
    n.set(C, { x: D.core.x, y: D.core.y, z: 0, r: D.core.r, vx: 0, vy: 0, born: 1, big: true, par: null });
    Object.values(BULB).forEach((b) => { if (b.slot === 'core' || !POS[b.node]) return; const h0 = POS[b.node], hm = b.home, h = hm ? { x: D.core.x + hm.x, y: D.core.y + hm.y, z: h0.z, r: h0.r, side: h0.side } : h0;   // 2026-12-20 (Loy): the neutral layout (home) a visit starts from
      n.set(b.node, { x: h.x, y: h.y, z: h.z || 0, r: h.r, side: h.side, vx: 0, vy: 0, born: 1, big: true, gold: colourOf(b.node) === D.colours.gold,
        par: C, off: [h.x - D.core.x, h.y - D.core.y], L: Math.hypot(h.x - D.core.x, h.y - D.core.y) }); });
    const order = [...n.entries()];
    return { mode: 'live', n, list: order, order, edges: [], pin: null, rest: true, idle: true, still: 0 };
  }
  function stepLive(steps) {                             // the free graph's rest physics (stepRest), plus Reset's glide home
    const S = SIM;
    if (S.home) { const G = S.home, u = RM ? 1 : Math.min(1, (performance.now() - G.t0) / 650), f = 1 - Math.pow(1 - u, 3), c = S.n.get(D.core.node);
      c.x = G.x + (D.core.x - G.x) * f; c.y = G.y + (D.core.y - G.y) * f; S.idle = false; S.still = 0; ST.dyn = true; if (u >= 1) S.home = null; }
    stepRest(steps);
  }
  function liveReset() {                                 // Reset / double-tap: CIPHER glides home, every bulb is let go and swings home
    if (!SIM || SIM.mode !== 'live') { SIM = liveSim(); return; }
    const c = SIM.n.get(D.core.node); SIM.pin = null; SIM.n.forEach((q) => { q.placed = false; });
    SIM.home = { t0: performance.now(), x: c.x, y: c.y }; SIM.idle = false; SIM.still = 0; ST.dyn = true;
  }
  function liveMoved() {
    if (!SIM || SIM.mode !== 'live') return false; const c = SIM.n.get(D.core.node);
    if (Math.hypot(c.x - D.core.x, c.y - D.core.y) > 0.5) return true;
    for (const [id, q] of SIM.n) { if (q.par == null) continue; if (q.placed || Math.hypot(q.x - c.x - q.off[0], q.y - c.y - q.off[1]) > 0.5) return true; }
    return false;
  }
  function liveClamp(id, sx, sy) {                       // a held part never slides under the page's top-left controls, nor off screen
    const r = (id === D.core.node ? D.core.r : ((POS[id] && POS[id].r) || 10)) * ST.s + 8, m = Math.min(r, 40);
    sx = Math.max(m, Math.min(ST.W - m, sx)); sy = Math.max(m, Math.min(ST.H - m, sy));
    ['bar', 'resetBtn'].forEach((k) => { const el = $(k); if (!el || el.hidden || !el.offsetWidth) return; const b = el.getBoundingClientRect();
      if (sx > b.left - r && sx < b.right + r && sy > b.top - r && sy < b.bottom + r) sy = b.bottom + r; });
    return [sx, sy];
  }
  function liveBarDepth(ax, ay) {                        // how far the whole tree (moved by ax, ay) reaches under the top-left controls
    let d = 0; const els = ['bar', 'resetBtn'].map((k) => $(k)).filter((el) => el && !el.hidden && el.offsetWidth).map((el) => el.getBoundingClientRect());
    const c = SIM.n.get(D.core.node);                   // (the rest shape round CIPHER: where the bulbs will swing to)
    SIM.n.forEach((q, id) => { const hx = q.par == null || q.placed ? q.x : c.x + q.off[0], hy = q.par == null || q.placed ? q.y : c.y + q.off[1], [sx, sy] = toScreen(hx + ax, hy + ay, 0), r = (id === D.core.node ? D.core.r : (q.r || 10)) * ST.s + 22;
      els.forEach((b) => { if (sx - r < b.right + 12 && sx + r > b.left - 12 && sy - r < b.bottom + 12 && sy + r > b.top - 12) d = Math.max(d, b.bottom + 12 - (sy - r)); }); });
    return d;
  }
  function livePan(ax, ay) {                             // the whole tree's move, kept clear of the controls (it may always move away from them)
    const d0 = liveBarDepth(0, 0), ok = (x, y) => liveBarDepth(x, y) <= d0 + 0.01;
    if (ok(ax, ay)) return [ax, ay]; if (ok(ax, 0)) return [ax, 0]; if (ok(0, ay)) return [0, ay]; return [0, 0];
  }
  // her painted discs, moved whole (never stretched): CIPHER's core exactly, each bulb with its own glow
  function buildSprites(baseTex, SZ) {
    spriteGroup = new THREE.Group(); spriteGroup.renderOrder = 2; baseScene.add(spriteGroup);
    const mk = (id, cx, cy, R, hard, tint) => {
      const tc = tint ? col3(tint) : null;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(2 * R, 2 * R), new THREE.ShaderMaterial({
        uniforms: { tMap: { value: baseTex }, uLod: baseMat.uniforms.uLod, uSz: SZ, uC: { value: new THREE.Vector2(cx, cy) }, uR: { value: R }, uE: { value: hard ? 2.0 : R * 0.3 }, uA: { value: 1 }, uT: { value: tc ? new THREE.Vector3(tc.r, tc.g, tc.b) : new THREE.Vector3(1, 1, 1) }, uK: { value: tc ? 1 : 0 } },
        vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: 'uniform sampler2D tMap; uniform float uLod, uR, uE, uA, uK; uniform vec3 uT; uniform vec2 uSz, uC; varying vec2 vP; void main(){ vec2 P = uC + vec2(vP.x, -vP.y); float m = 1.0 - smoothstep(uR - uE, uR, length(vP)); vec3 c = textureLod(tMap, vec2(P.x / uSz.x, 1.0 - P.y / uSz.y), uLod).rgb; float l = dot(c, vec3(0.3, 0.45, 0.25)); c = mix(c, uT * l * 1.2, uK); gl_FragColor = vec4(c * m * uA, 1.0); }',
        transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, depthTest: false, depthWrite: false }));
      m.renderOrder = 2; m.frustumCulled = false; spriteGroup.add(m); SPR.set(id, m);
    };
    mk(D.core.node, D.core.x, D.core.y, D.core.r + 3, true);
    Object.values(BULB).forEach((b) => { if (b.slot === 'core' || !POS[b.node]) return; const h = POS[b.node];
      const sb = b.disc_from && Object.values(BULB).find((x) => x.slot === b.disc_from), sh = (sb && POS[sb.node]) || h;   // 2026-12-19: the 13th bulb (Portfolio) shows a copy of one of her painted discs
      mk(b.node, sh.x, sh.y, sh.r * 1.45 + 6, false, b.tint); });
  }
  // the strands: ribbons (2 vertices per step), drawn fresh every frame; a soft glow across, a bright thread in the middle
  const S_SEG = 14, S_MAX = 900;
  function buildStrands() {
    const nv = S_MAX * (S_SEG + 1) * 2, g = new THREE.BufferGeometry(), idx = new Uint32Array(S_MAX * S_SEG * 6);
    for (let r = 0, o = 0; r < S_MAX; r++) for (let k = 0; k < S_SEG; k++) { const a = r * (S_SEG + 1) * 2 + k * 2; idx.set([a, a + 1, a + 2, a + 1, a + 3, a + 2], o); o += 6; }
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(nv * 3), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(nv * 3), 3));
    g.setAttribute('aW', new THREE.BufferAttribute(new Float32Array(nv), 1));
    strandMesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uA: { value: 1 } }, vertexColors: true,
      vertexShader: 'attribute float aW; varying vec3 vC; varying float vW; void main(){ vC = color; vW = aW; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform float uA; varying vec3 vC; varying float vW; void main(){ float x = abs(vW); float c = exp(-x * x * 9.0) * 0.95 + exp(-x * x * 2.2) * 0.35; gl_FragColor = vec4(vC * c * uA, 1.0); }',
      transparent: true, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, side: THREE.DoubleSide }));
    strandMesh.frustumCulled = false; overGroup.add(strandMesh);
    const pg = new THREE.BufferGeometry(), NP = 16;
    pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NP * 3), 3)); pg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(NP * 3), 3));
    pg.setAttribute('aS', new THREE.BufferAttribute(new Float32Array(NP).fill(TIP_S), 1));
    strandPulses = new THREE.Points(pg, new THREE.ShaderMaterial({ uniforms: { uS: { value: 1 } }, vertexColors: true,   // the light pulses' own sprite (as the tips)
      vertexShader: 'attribute float aS; uniform float uS; varying vec3 vC; void main(){ vC = color; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_PointSize = aS * uS; }',
      fragmentShader: 'varying vec3 vC; void main(){ float r = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vC * exp(-r * r * 18.0), 1.0); }',
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false }));
    strandPulses.frustumCulled = false; overGroup.add(strandPulses);
    // the roots: fixed seeds, her roots' reach (they hang below the gold bulb, toward the floor)
    const rr = prng('roots'), base = Object.values(BULB).find((b) => b.slot === 'base');
    if (base && POS[base.node]) for (let i = 0; i < 16; i++) {
      const sx = (i / 15 - 0.5) * 2, ox = sx * (40 + rr() * 70), oy = 215 + rr() * 90 - Math.abs(sx) * 25;   // 2026-12-19: the gold roots reach down to touch the floor
      ROOTS.push({ ox, oy, bow: (rr() - 0.5) * 0.3, ph: rr() * 6.28, cur: null, w: 0.7 + rr() * 0.8 });
    }
  }
  const BLUE = [0.30, 0.68, 1.0], CYAN = [0.55, 0.88, 1.0];
  function hueOf(id) {
    const hex = colourOf(id); if (hex === D.colours.gold) return [1.0, 0.78, 0.28];
    if (['cyber', 'empower', 'resil'].some((k) => D.colours[k] === hex)) { const c = col3(hex); return [c.r, c.g, c.b]; }
    return CYAN;
  }
  function updateStrands(now) {
    if (!strandMesh) return;
    const on = LIVE3 && (ST.view === 'tree' || ST.view === 'snapping' || ST.view === 'free') && ST.freeK < 0.999, TK = 1 - ST.freeK;   // (they fade in and out with the free graph) strandMesh.visible = strandPulses.visible = on;
    if (!on) return;
    const t = (now - ST.t0) / 1000, wv = RM ? 0 : 1, g = strandMesh.geometry, P3 = g.attributes.position.array, C3 = g.attributes.color.array, AW = g.attributes.aW.array;
    const ws = Math.min(2.2, Math.max(1, Math.sqrt(ST.s / ST.fit))) / ST.s;   // screen px -> picture px (a little thicker when zoomed in)
    let nr = 0; const mains = [];
    const pt = (s, u) => {                               // a point on a strand: its curve (bow + a slow organic wave)
      const dx = s.bx - s.ax, dy = s.by - s.ay, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L, k = 4 * u * (1 - u);
      const o = L * s.bow * k + L * 0.03 * Math.sin(u * 9.4 + s.ph + t * 0.7 * wv) * k;
      return [s.ax + dx * u + nx * o, s.ay + dy * u + ny * o, dx / L, dy / L];
    };
    const put = (s) => {                                 // one ribbon
      if (nr >= S_MAX) return; const base = nr * (S_SEG + 1) * 2;
      for (let k = 0; k <= S_SEG; k++) {
        const u = k / S_SEG, [x, y] = pt(s, u), [x2, y2] = pt(s, Math.min(1, u + 0.02)), [x1, y1] = pt(s, Math.max(0, u - 0.02)), tx = x2 - x1, ty = y2 - y1, tl = Math.hypot(tx, ty) || 1;
        const w = (s.w0 + (s.w1 - s.w0) * u) * ws, nx = -ty / tl * w, ny = tx / tl * w, a = s.a * (s.fade ? 1 - u * u : 1) * (k === 0 && s.soft ? 0 : 1);
        const c0 = s.c0, c1 = s.c1, up = s.pw ? Math.pow(u, s.pw) : u, cr = (c0[0] + (c1[0] - c0[0]) * up) * a, cg = (c0[1] + (c1[1] - c0[1]) * up) * a, cb = (c0[2] + (c1[2] - c0[2]) * up) * a;
        for (let side = 0; side < 2; side++) { const v = W3(x + (side ? -nx : nx), y + (side ? -ny : ny), 6), o = (base + k * 2 + side);
          P3[o * 3] = v.x; P3[o * 3 + 1] = v.y; P3[o * 3 + 2] = v.z; C3[o * 3] = cr; C3[o * 3 + 1] = cg; C3[o * 3 + 2] = cb; AW[o] = side ? -1 : 1; }
      }
      nr++;
    };
    const twigs = (s, n, seed) => {                      // a few short side branchlets along a strand
      const L = Math.hypot(s.bx - s.ax, s.by - s.ay);
      for (let i = 0; i < n; i++) { const u = 0.22 + 0.6 * ((i + 0.5) / n) + 0.05 * Math.sin(seed * 7.1 + i * 3.3), [x, y, ux, uy] = pt(s, u), sd = (i + seed) % 2 ? 1 : -1, an = sd * (0.55 + 0.3 * Math.abs(Math.sin(seed + i * 1.9)));
        const ca = Math.cos(an), sa = Math.sin(an), dx = ux * ca - uy * sa, dy = ux * sa + uy * ca, len = Math.min(46, L * (0.1 + 0.07 * Math.abs(Math.sin(seed * 3 + i)))), w = s.w0 + (s.w1 - s.w0) * u;
        put({ ax: x, ay: y, bx: x + dx * len, by: y + dy * len, bow: 0.18 * sd, ph: seed + i, w0: w * 0.45, w1: 0.12, c0: s.c1, c1: s.c1, a: s.a * 0.7, fade: true }); }
    };
    const c = coreNow(), Rc = D.core.r;
    let si = 0;
    Object.values(BULB).forEach((b) => {
      if (b.slot === 'core') return; const q = V(b.node); if (!q) return; si++;
      const dx = q.x - c.x, dy = q.y - c.y, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, rb = (q.r || 20) * 0.8, hue = hueOf(b.node), gold = b.slot === 'base';
      const n = gold ? 6 : 3;
      for (let j = 0; j < n; j++) {
        const spread = gold ? (j / (n - 1) - 0.5) * 0.7 : (j - 1) * 0.22, a0 = Math.atan2(uy, ux) + spread, ax = c.x + Math.cos(a0) * Rc * 0.96, ay = c.y + Math.sin(a0) * Rc * 0.96;
        const main = j === (gold ? 2 : 1), s = { ax, ay, bx: q.x - ux * rb + (main ? 0 : -uy * (j - 1) * rb * 0.4), by: q.y - uy * rb + (main ? 0 : ux * (j - 1) * rb * 0.4),
          bow: (main ? 0.05 : 0.11) * (si % 2 ? 1 : -1) * (j % 2 ? -1 : 1), ph: si * 1.7 + j, w0: main ? (gold ? 6.4 : 4.2) : (gold ? 3.0 : 1.9), w1: main ? (gold ? 3.4 : 1.7) : (gold ? 1.5 : 0.7),
          c0: gold ? [0.10, 0.36, 1.0] : BLUE, c1: hue, a: main ? 1 : (gold ? 0.9 : 0.62), pw: gold ? 1.7 : 1 };   // 2026-12-19 (Loy): the strands down to Security First: sapphire blue blending to gold downwards, a little fatter
        put(s); if (main || gold) twigs(s, main ? 4 : 2, si * 5 + j); if (main) mains.push(s);
      }
      if (gold) {                                         // the roots: gold strands hanging from Security First, swaying, going wherever it goes
        ROOTS.forEach((r, i) => {
          const tx = q.x + r.ox, ty = q.y + r.oy;
          if (!r.cur || RM) r.cur = { x: tx, y: ty, vx: 0, vy: 0 };
          else { const k = r.cur, d = 1 / 60; k.vx += ((tx - k.x) * 80 - k.vx * 12) * d; k.vy += ((ty - k.y) * 80 - k.vy * 12) * d; k.x += k.vx * d; k.y += k.vy * d; }
          const sw = RM ? 0 : 6 * Math.sin(t * 0.5 + r.ph);
          const s = { ax: q.x + r.ox * 0.15, ay: q.y + rb * 0.6, bx: r.cur.x + sw, by: r.cur.y, bow: r.bow, ph: r.ph, w0: 2.4 * r.w, w1: 0.35, c0: [1.0, 0.82, 0.3], c1: [1.0, 0.72, 0.22], a: 0.9, fade: true };
          put(s); twigs(s, 2, i * 3 + 1); if (i % 4 === 1) mains.push(s);
        });
      }
    });
    // the items: thinner strands from the bulb's rim (or its group's fork) to each tiny pulse dot
    let tipS = null;
    TIPS.forEach((tp, i) => {
      if (!tp.cur) return; const o = tipOwner(tp.id); if (!o) return;
      let ax, ay; if (tp.par >= 0 && TIPS[tp.par].cur) { ax = TIPS[tp.par].cur.x; ay = TIPS[tp.par].cur.y; }
      else { const r = (tp.id === D.core.node ? D.core.r : (POS[tp.id] || {}).r || 10) * 0.9, dx = tp.cur.x - o.x, dy = tp.cur.y - o.y, L = Math.hypot(dx, dy) || 1; ax = o.x + dx / L * r; ay = o.y + dy / L * r; }
      const SS = tipS || (tipS = tipState(now)), TT = tipTint(tp, i, SS), hot = i === SS.act, col = [TT[0], TT[1], TT[2]],
        s = { ax, ay, bx: tp.cur.x, by: tp.cur.y, bow: 0.12 * tp.side, ph: i * 0.9, w0: (tp.fork ? 1.7 : 1.15) * (hot ? 3.4 : 1), w1: hot ? 1.5 : 0.45, c0: col, c1: col, a: hot ? 1 : 0.75 * TT[3] };
      put(s); if (tp.fork) twigs(s, 1, i);
    });
    g.setDrawRange(0, nr * S_SEG * 6); g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = g.attributes.aW.needsUpdate = true;
    strandMesh.material.uniforms.uA.value = TK;
    // pulses: calm (at most 4), about one every 0.6 s, along CIPHER's strands and the roots, out and sometimes back
    if (!RM && ST.pulsesOn !== false) {
      if (SPUL.length < 4 && now - (ST.spLast || 0) > 600 && mains.length) { ST.spLast = now; const k = Math.floor(Math.random() * mains.length); SPUL.push({ k, t0: now, dur: 1300 + Math.random() * 900, back: Math.random() < 0.25 }); }
    }
    const pp = strandPulses.geometry.attributes.position.array, pc = strandPulses.geometry.attributes.color.array; let np = 0;
    for (let i = SPUL.length - 1; i >= 0; i--) { const p = SPUL[i], u = (now - p.t0) / p.dur; if (u >= 1 || !mains[p.k] || RM) { SPUL.splice(i, 1); continue; }
      const s = mains[p.k], [x, y] = pt(s, p.back ? 1 - u : u), v = W3(x, y, 7), f = Math.sin(Math.PI * u), cc = s.c1;
      pp[np * 3] = v.x; pp[np * 3 + 1] = v.y; pp[np * 3 + 2] = v.z; pc[np * 3] = (0.6 + 0.4 * cc[0]) * f; pc[np * 3 + 1] = (0.6 + 0.4 * cc[1]) * f; pc[np * 3 + 2] = (0.6 + 0.4 * cc[2]) * f; np++; }
    strandPulses.geometry.setDrawRange(0, np); strandPulses.geometry.attributes.position.needsUpdate = strandPulses.geometry.attributes.color.needsUpdate = true;
    strandPulses.material.uniforms.uS.value = ST.dpr * Math.min(1.4, Math.max(0.8, Math.sqrt(ST.s / ST.fit)));
    ST.strandCount = nr;
  }
  function updateSprites() {
    if (!spriteGroup) return; const on = liveOn() || ST.view === 'snapping', TK = 1 - ST.freeK; spriteGroup.visible = on && TK > 0.001; if (!spriteGroup.visible) return;
    SPR.forEach((m, id) => { const q = id === D.core.node ? coreNow() : V(id); if (!q) return; const v = W3(q.x, q.y, 0.1); m.position.set(v.x, v.y, 0.1); m.material.uniforms.uA.value = TK; });
  }
  function tipPulled(id) {
    if (liveOn()) { const q = SIM && SIM.mode === 'live' && SIM.n.get(id), c = coreNow(); if (!q || q.par == null) return false;   // CW2c: pulled away from its place in the tree
      return !!(q.placed || (SIM.pin && SIM.pin.id === id) || Math.hypot(q.x - c.x - q.off[0], q.y - c.y - q.off[1]) > 24); }
    if (!id || id === D.core.node || !POS[id]) return false;
    if (SIM && SIM.pin && SIM.pin.id === id) return true;
    if (ST.view === 'tree') { if (TL.has(id)) return true; const p = P(id); return !!p && Math.hypot(p.x - POS[id].x - TS.x, p.y - POS[id].y - TS.y) > 24; }
    const q = SIM && SIM.n.get(id); return !!(q && q.placed);
  }
  function tipMeasure(html) {
    TIPUI.sz = TIPUI.sz || new Map(); let z = TIPUI.sz.get(html); if (z) return z;
    let m = TIPUI.meas; if (!m) { m = TIPUI.meas = document.createElement('div'); m.className = 'lbl tipl'; m.style.visibility = 'hidden'; m.dataset.k = ''; $('labels').appendChild(m); }
    m.innerHTML = html; z = [m.offsetWidth, m.offsetHeight]; TIPUI.sz.set(html, z); return z;
  }
  function tipLabels(taken, coreBox) {
    TIPUI.shown = 0; if (!TIPS.length || !TIPUI.built || !tipGroup || !tipGroup.visible) return;
    const zl = ST.s / ST.fit, want = [], pulledBy = new Map();
    const actI = TIPUI.act ? TIPS.findIndex((x) => x.id === TIPUI.act.id && x.title === TIPUI.act.title) : -1;   // 2026-12-19: the chosen item always shows its name, in red
    TIPS.forEach((t, i) => {
      if (i === actI) { if (t.sx != null && t.sx >= 4 && t.sy >= 4 && t.sx <= ST.W - 4 && t.sy <= ST.H - 4) want.push([-1, i]); return; }
      if (t.sx == null || i === TIPUI.pinned || i === TIPUI.hover) return;   // the card names it already
      if (!pulledBy.has(t.id)) pulledBy.set(t.id, tipPulled(t.id));
      const pl = pulledBy.get(t.id), fork = t.fork, show = pl || zl >= (fork ? TIPL_FORK : TIPL_LEAF);
      if (!show) return;
      if (t.sx < 4 || t.sy < 4 || t.sx > ST.W - 4 || t.sy > ST.H - 4) return;
      const pri = (pl ? 0 : 2) + (fork ? 0 : 1), dc = Math.hypot(t.sx - ST.W / 2, t.sy - ST.H / 2) / Math.max(ST.W, ST.H);
      want.push([pri + dc, i]);
    });
    want.sort((a, b) => a[0] - b[0]);
    const k0 = Math.min(1.45, 0.86 + 0.2 * Math.max(0, zl - 1)) * (ST.W < 520 ? 0.9 : 1) * 1.2, lim = zl >= 3 ? 46 : 26, placed = [], cap = 70;
    const clash = (r) => r[0] < 3 || r[1] < 3 || r[2] > ST.W - 3 || r[3] > ST.H - 3 ||
      (r[0] < coreBox[2] && coreBox[0] < r[2] && r[1] < coreBox[3] && coreBox[1] < r[3]) ||
      taken.some((b) => r[0] < b[2] + 4 && b[0] < r[2] + 4 && r[1] < b[3] + 2 && b[1] < r[3] + 2);
    for (const [, i] of want) {
      if (placed.length >= cap) break;
      const t = TIPS[i], o = tipOwner(t.id), [ox] = o ? toScreen(o.x, o.y, 0) : [ST.W / 2], hot = i === actI, k = hot ? k0 * 1.15 : k0;
      let s = String(t.title); if (s.length > (hot ? 60 : lim)) s = s.slice(0, (hot ? 60 : lim) - 2).trimEnd() + '…';
      const html = t.fork ? '<b>' + esc(s) + '</b>' : esc(s), z = tipMeasure(html), w = z[0] * k, hh = z[1] * k;
      const right = t.sx >= ox, tries = right ? [[t.sx + 7, 'left'], [t.sx - 7, 'right']] : [[t.sx - 7, 'right'], [t.sx + 7, 'left']];
      let got = null;
      for (const [x, al] of tries) { for (const dy of [0, -hh * 0.9, hh * 0.9]) { const y = t.sy + dy, l = al === 'right' ? x - w : x, r = [l, y - hh / 2, l + w, y + hh / 2];
        if (!clash(r)) { got = [x, y, al, r]; break; } } if (got) break; }
      if (!got) continue;
      const el = label('tip:' + i, 'tipl'), col = t.colour === 'gold' ? D.colours.gold : colourOf(t.id), c = col === D.colours.hairline || !col ? '#DCEBFA' : col;
      setHtml(el, html); el.style.color = c; el.style.opacity = hot ? '1' : '0.95'; el.style.fontWeight = hot ? '800' : ''; el.style.textShadow = hot ? '0 0 7px #000, 0 0 3px #000, 0 1px 2px #000' : ''; el.style.zIndex = hot ? '6' : '';
      el.style.transformOrigin = got[2] === 'right' ? '100% 50%' : '0 50%';
      el.style.transform = `translate(${Math.round(got[0])}px, ${Math.round(got[1])}px) translate(${got[2] === 'right' ? '-100%' : '0'}, -50%) scale(${k.toFixed(3)})`;
      taken.push(got[3]); placed.push(i);
    }
    TIPUI.shown = placed.length; TIPUI.shownIdx = placed;
  }
  // 2026-12-19 (Loy): a title picked in the list lights its own node and branch RED (two pulses, then steady) while the other items dim
  // a little; pointing at a title only brightens and enlarges its node, so nobody has to hunt for the tiny node
  const TIP_RED = [1.0, 0.16, 0.10];
  function tipState(now) {
    const ix = (k) => (k ? TIPS.findIndex((t) => t.id === k.id && t.title === k.title) : -1);
    let act = ix(TIPUI.act), pv = ix(TIPUI.pv), t0 = TIPUI.actT; let pulse = 0;
    if (act < 0 && TIPUI.pinned >= 0) { act = TIPUI.pinned; t0 = TIPUI.pinT || now; }   // 2026-12-19 (Loy): a node picked on the map itself turns red and pulses twice too
    if (pv < 0 && TIPUI.hover >= 0 && TIPUI.hover !== act) pv = TIPUI.hover;
    if (act >= 0) { const e = (now - t0) / 1000; if (e < 1.5) { pulse = e < 1.4 ? Math.abs(Math.sin(Math.PI * e / 0.7)) : 0; ST.dyn = true; } }
    return { act, pv, pulse };
  }
  function tipTint(tp, i, S) {                           // [r, g, b, brightness, size]
    if (i === S.act) { const k = 1.35; return [Math.pow(tp.c.r, k), Math.pow(tp.c.g, k), Math.pow(tp.c.b, k), 1.5 + 0.6 * S.pulse, 2.4 + 1.0 * S.pulse]; }   // 2026-12-20 (Loy): no red: its own colour, a deeper shade, brighter and bigger, pulsing
    if (i === S.pv) return [tp.c.r, tp.c.g, tp.c.b, 1.7, 1.7];
    return [tp.c.r, tp.c.g, tp.c.b, S.act >= 0 ? 0.45 : 1, 1];
  }
  function updateTips(now) {
    if (!TIPUI.built) { if (--TIPUI.want <= 0) buildTips(); return; }
    if (!tipGroup || !TIPS.length) { if (tipGroup) tipGroup.visible = false; tipShow(); return; }
    const dt = Math.min(0.05, Math.max(0, (now - (TIPUI.t || now)) / 1000)); TIPUI.t = now;
    const t = (now - ST.t0) / 1000, { lines, pts } = tipGroup.userData;
    const lp = lines.geometry.attributes.position.array, lc = lines.geometry.attributes.color.array, pp = pts.geometry.attributes.position.array, pc = pts.geometry.attributes.color.array;
    let ln = 0; const S = tipState(now), sa = pts.geometry.attributes.aS.array;
    TIPS.forEach((tp, i) => {
      const o = tipOwner(tp.id); if (!o) return;
      // CW2b: the tendrils sway and flow (one slow wave per branch; a group's items swing with their group)
      const ph = tp.par >= 0 ? tp.par : i, sw = RM ? 0 : swayAmp() > 0 ? 0.045 * Math.sin(t * 0.55 + ph * 1.37) + (tp.par >= 0 ? 0.02 * Math.sin(t * 0.8 + i * 2.1) : 0) : 0;
      const cs = Math.cos(sw), sn = Math.sin(sw), nx0 = o.x + tp.ox * cs - tp.oy * sn, ny0 = o.y + tp.ox * sn + tp.oy * cs;
      tp.nx = nx0; tp.ny = ny0;   // where it rests; Loy's pull (tp.ux, tp.uy) is added on top and stays
      let tx = nx0 + (tp.ux || 0), ty = ny0 + (tp.uy || 0);
      if (tp.par >= 0 && TIPS[tp.par].tx != null) { const P = TIPS[tp.par]; tx = P.tx + (tp.ox - P.ox) * cs - (tp.oy - P.oy) * sn + (tp.ux || 0); ty = P.ty + (tp.ox - P.ox) * sn + (tp.oy - P.oy) * cs + (tp.uy || 0); }   // 2026-12-20 (Loy): the small items travel with the branch they hang from, so they never separate from it
      tp.tx = tx; tp.ty = ty;
      if (!tp.cur || RM || !dt) tp.cur = { x: tx, y: ty, vx: 0, vy: 0 };
      else { const q = tp.cur; for (let h = dt, k = 0; h > 1e-4 && k < 4; k++) { const d = Math.min(h, 1 / 60);
        q.vx += ((tx - q.x) * 80 - q.vx * 12) * d; q.vy += ((ty - q.y) * 80 - q.vy * 12) * d; q.x += q.vx * d; q.y += q.vy * d; h -= d; } }
      const q = tp.cur, v = W3(q.x, q.y, 7);
      pp[i * 3] = v.x; pp[i * 3 + 1] = v.y; pp[i * 3 + 2] = v.z;
      const lit = i === TIPUI.hover || i === TIPUI.pinned ? 1.35 : 1, b = (RM ? 0.9 : 0.72 + 0.28 * Math.sin(t * 2.1 + i * 1.7)) * lit;
      const T = tipTint(tp, i, S); sa[i] = TIP_S * T[4];
      pc[i * 3] = T[0] * b * T[3]; pc[i * 3 + 1] = T[1] * b * T[3]; pc[i * 3 + 2] = T[2] * b * T[3];
      [tp.sx, tp.sy] = toScreen(q.x, q.y, 7);
      // its branch: from the owner's rim (or its category's fork) to the tip, bowing a little to one side
      let ax, ay; if (tp.par >= 0 && TIPS[tp.par].cur) { ax = TIPS[tp.par].cur.x; ay = TIPS[tp.par].cur.y; }
      else { const r = (tp.id === D.core.node ? D.core.r : (POS[tp.id] || {}).r || 10) + 1, dx = q.x - o.x, dy = q.y - o.y, L = Math.hypot(dx, dy) || 1; ax = o.x + dx / L * r; ay = o.y + dy / L * r; }
      const dx = q.x - ax, dy = q.y - ay, L = Math.hypot(dx, dy) || 1, bw = L * 0.14 * tp.side, cx = (ax + q.x) / 2 - dy / L * bw, cy = (ay + q.y) / 2 + dx / L * bw;
      let px = ax, py = ay;
      for (let s = 1; s <= TIP_SEG; s++) {
        const u = s / TIP_SEG, w = 1 - u, x = w * w * ax + 2 * w * u * cx + u * u * q.x, y = w * w * ay + 2 * w * u * cy + u * u * q.y;
        const a = W3(px, py, 6), c = W3(x, y, 6), k0 = 0.42 * (0.55 + 0.45 * (s - 1) / TIP_SEG), k1 = 0.42 * (0.55 + 0.45 * u), o3 = ln * 3;
        lp[o3] = a.x; lp[o3 + 1] = a.y; lp[o3 + 2] = a.z; lp[o3 + 3] = c.x; lp[o3 + 4] = c.y; lp[o3 + 5] = c.z;
        const m = i === S.act ? 1.8 : T[3] > 1 ? 1 : T[3];
        lc[o3] = T[0] * k0 * m; lc[o3 + 1] = T[1] * k0 * m; lc[o3 + 2] = T[2] * k0 * m; lc[o3 + 3] = T[0] * k1 * m; lc[o3 + 4] = T[1] * k1 * m; lc[o3 + 5] = T[2] * k1 * m;
        ln += 2; px = x; py = y;
      }
    });
    lines.geometry.setDrawRange(0, ln); lines.geometry.attributes.position.needsUpdate = lines.geometry.attributes.color.needsUpdate = true;
    pts.geometry.attributes.position.needsUpdate = pts.geometry.attributes.color.needsUpdate = pts.geometry.attributes.aS.needsUpdate = true;
    pts.material.uniforms.uS.value = ST.dpr * Math.min(1.4, Math.max(0.8, Math.sqrt(ST.s / ST.fit)));   // the pulses' scale
    tipGroup.visible = true; lines.visible = !liveOn(); tipShow();   // CW2c: in the living tree the strands draw the items' branches
  }
  // CW1c ADDENDUM: light pulses. Now and then a small pulse of light travels along a strand (core to bulb, sometimes back,
  // or down a root), with a short fading tail; the bulb it reaches glows softly for a moment. Calm: at most 3 at a time
  // (2 in low power), about one every two seconds, random places and timing. Reduced motion: none.
  const STEADY = [], PULSES = [], GLOW = new Map(), PST = { spawned: 0, arrived: 0, maxAt: 0, t0: 0, last: 0 };
  let pulsePts = null;
  const PT = 8;                                          // a head and 7 tail points
  function stepPulses(now) {
    if (!pulsePts) {
      const seen = new Set(); STEADY.length = 0; PULSE_PATHS.forEach((pa) => { if (pa.node && !pa.root && !seen.has(pa.node)) { seen.add(pa.node); STEADY.push(pa); } });
      const g = new THREE.BufferGeometry(), m = (4 + STEADY.length) * PT;
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(m * 3), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(m * 3), 3));
      g.setAttribute('aS', new THREE.BufferAttribute(new Float32Array(m), 1));
      pulsePts = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: { uS: { value: 1 } }, vertexColors: true,
        vertexShader: 'attribute float aS; uniform float uS; varying vec3 vC; void main(){ vC = color; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_PointSize = aS * uS; }',
        fragmentShader: 'varying vec3 vC; void main(){ float r = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vC * exp(-r * r * 18.0), 1.0); }',
        transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false }));
      pulsePts.frustumCulled = false; overGroup.add(pulsePts); PST.t0 = now;
      PULSE_PATHS.forEach((pa) => { let L = 0; pa.cum = [0]; for (let i = 1; i < pa.pts.length; i++) { L += Math.hypot(pa.pts[i][0] - pa.pts[i - 1][0], pa.pts[i][1] - pa.pts[i - 1][1]); pa.cum.push(L); } pa.len = L; });
    }
    const dt = Math.min(0.1, Math.max(0, (now - (ST.pT || now)) / 1000)); ST.pT = now;
    const on = ST.pulsesOn !== false && !RM && PULSE_PATHS.length, max = ST.low ? 2 : 3, rate = ST.low ? 0.3 : 0.55;
    if (!on) PULSES.length = 0;
    else if (PULSES.length < max && now - PST.last > 700 && Math.random() < rate * dt) {
      const pa = PULSE_PATHS[Math.floor(Math.random() * PULSE_PATHS.length)], out = pa.root || Math.random() < 0.75;
      PULSES.push({ pa, out, t0: now, dur: Math.min(4000, Math.max(1300, pa.len / (190 + Math.random() * 90) * 1000)) });
      PST.spawned++; PST.last = now;
    }
    PST.maxAt = Math.max(PST.maxAt, PULSES.length);
    const pos = pulsePts.geometry.attributes.position.array, col = pulsePts.geometry.attributes.color.array, sz = pulsePts.geometry.attributes.aS.array;
    sz.fill(0);
    const baseY = (Object.values(BULB).find((b) => b.slot === 'base') || { y: 1e9 }).y, c = coreNow();
    for (let k = PULSES.length - 1; k >= 0; k--) {
      const q = PULSES[k], u = (now - q.t0) / q.dur;
      if (u >= 1) { if (q.out && q.pa.node) GLOW.set(q.pa.node, now); PST.arrived++; PULSES.splice(k, 1); }
    }
    const stObj = [];                                      // 2026-12-20: one steady light out along every main branch, 6.25 s a trip, each 0.13 of a trip after the last
    if (!RM && mvLevel() > 0.01 && ST.pulsesOn !== false) STEADY.forEach((pa, i) => { if (ST.low && i % 2) return; const el = now - PST.t0 - i * 0.13 * 6250; if (el < 0) return;
      const cyc = Math.floor(el / 6250); if (pa.cyc !== cyc) { if (pa.cyc != null) GLOW.set(pa.node, now); pa.cyc = cyc; }
      stObj.push({ pa, out: true, t0: now - (el % 6250), dur: 6250 }); });
    const allP = PULSES.concat(stObj);
    allP.forEach((q, j) => {
      const u = (now - q.t0) / q.dur, fade = smooth(0, 0.12, u) * (1 - smooth(0.85, 1, u)), pa = q.pa;
      for (let i = 0; i < PT; i++) {
        let d = (q.out ? u : 1 - u) * pa.len - (q.out ? 1 : -1) * i * 7; d = Math.max(0, Math.min(pa.len, d));
        let a = 1; while (a < pa.cum.length - 1 && pa.cum[a] < d) a++;
        const f = (d - pa.cum[a - 1]) / Math.max(1e-3, pa.cum[a] - pa.cum[a - 1]), x = pa.pts[a - 1][0] + (pa.pts[a][0] - pa.pts[a - 1][0]) * f, y = pa.pts[a - 1][1] + (pa.pts[a][1] - pa.pts[a - 1][1]) * f;
        const [lx, ly] = liveJS(x, y), [sx, sy] = swayAt(lx, ly, c.x, c.y, ST.swT || 0), v = W3(lx + sx, ly + sy, 7), o = (j * PT + i) * 3;
        const tail = 1 - i / PT, gold = y > baseY + 12, br = fade * tail * (i ? 0.55 : 1);
        pos[o] = v.x; pos[o + 1] = v.y; pos[o + 2] = v.z;
        col[o] = (gold ? 1.0 : 0.72) * br; col[o + 1] = (gold ? 0.85 : 0.93) * br; col[o + 2] = (gold ? 0.45 : 1.0) * br;
        sz[j * PT + i] = i ? 7 * tail + 2 : 11;
      }
    });
    pulsePts.geometry.attributes.position.needsUpdate = pulsePts.geometry.attributes.color.needsUpdate = pulsePts.geometry.attributes.aS.needsUpdate = true;
    pulsePts.visible = allP.length > 0; pulsePts.geometry.setDrawRange(0, allP.length * PT);   // nothing drawn when no pulse is out
    pulsePts.material.uniforms.uS.value = ST.dpr * Math.min(1.4, Math.max(0.8, Math.sqrt(ST.s / ST.fit)));
  }
  // CW1e (Loy 2026-11-14): LIFE IN THE FLOOR. Light ADDED on top of the painted floor (the picture is never changed):
  // tiny impulses circling the centre ring, a few impulses running along the circuit lines and hopping to a connected
  // line at a junction, and a few fine white lines that fade in and out along the circuitry. Every road is traced from
  // her picture's own bright floor pixels (the rings are ellipses fitted to the drawn rings, 98 % / 90 % on the line;
  // the circuit is the skeleton of the bright floor lines); the colours are sampled from the floor (its line blue and its
  // own highlight white, so a light still shows where it crosses an already bright blue line). Calm: at most 3 ring,
  // 3 circuit and 2 white lines at once (low power 1 / 2 / 1). Both views; in the free graph they travel with the floor.
  // Reduced motion: none. Generator: trace_floor.py + encode_floor.py (kept with the CW1e evidence, not shipped).
  const FLOOR_TRACE = {"r":[[546,1314,536,1314,527,1314,517,1314,508,1313,499,1313,490,1312,481,1311,472,1310,464,1309,456,1308,448,1307,440,1306,432,1305,425,1303,418,1302,412,1300,406,1299,400,1297,395,1295,390,1293,385,1292,381,1290,378,1288,374,1286,372,1284,370,1282,368,1280,367,1278,366,1275,366,1273,366,1271,367,1269,368,1267,370,1265,372,1263,375,1261,378,1259,381,1257,386,1255,390,1253,395,1252,400,1250,406,1248,412,1247,419,1245,426,1244,433,1243,440,1241,448,1240,456,1239,464,1238,473,1237,481,1237,490,1236,499,1235,508,1235,518,1235,527,1234,536,1234,546,1234,555,1234,565,1235,574,1235,583,1235,592,1236,602,1237,610,1237,619,1238,628,1239,636,1240,644,1241,652,1242,659,1244,666,1245,673,1247,680,1248,686,1250,692,1252,697,1253,702,1255,706,1257,710,1259,714,1261,717,1263,720,1265,722,1267,724,1269,725,1271,726,1273,726,1275,725,1277,725,1279,723,1282,722,1284,720,1286,717,1288,714,1290,710,1291,706,1293,702,1295,696,1297,691,1298,686,1300,679,1302,673,1303,666,1305,659,1306,651,1307,644,1308,636,1309,627,1310,619,1311,610,1312,601,1313,592,1313,583,1314,574,1314,564,1314,555,1314],[547,1321,537,1321,527,1320,517,1320,507,1320,497,1319,487,1318,478,1318,468,1317,459,1316,450,1314,442,1313,434,1312,426,1310,418,1309,410,1307,404,1306,397,1304,391,1302,385,1300,380,1298,375,1296,371,1294,367,1292,363,1289,360,1287,358,1285,356,1282,355,1280,354,1278,354,1275,354,1273,355,1271,356,1268,358,1266,361,1264,363,1262,367,1259,371,1257,375,1255,380,1253,385,1251,391,1249,397,1247,404,1246,411,1244,418,1242,426,1241,434,1239,442,1238,451,1237,459,1236,469,1235,478,1234,487,1233,497,1232,507,1232,517,1231,527,1231,537,1231,547,1231,557,1231,567,1231,577,1231,587,1232,597,1232,607,1233,616,1234,626,1235,635,1236,644,1237,652,1238,660,1240,669,1241,676,1243,684,1244,690,1246,697,1248,703,1250,709,1252,714,1254,719,1256,723,1258,727,1260,731,1262,734,1264,736,1267,738,1269,739,1271,740,1274,740,1276,740,1278,739,1281,738,1283,736,1285,734,1288,731,1290,727,1292,723,1294,719,1296,714,1298,709,1300,703,1302,697,1304,690,1306,684,1308,676,1309,668,1311,660,1312,652,1314,644,1315,635,1316,626,1317,616,1318,607,1319,597,1319,587,1320,577,1320,567,1320,557,1321]],"e":[[627,1331,630,1331,633,1330,636,1330,639,1330,642,1330,645,1329,648,1329,651,1328,654,1328,657,1328,660,1327,663,1327,666,1326,669,1326,672,1325,675,1324,678,1324,681,1323,684,1323,687,1322,690,1321,693,1321,696,1320,699,1319,702,1319,705,1318,708,1317,711,1316,714,1315,717,1315,720,1314,723,1313,726,1312,729,1311,732,1310,735,1309,738,1308,741,1306,744,1305,747,1304,750,1303,753,1301,756,1300,759,1298,762,1296,765,1295,768,1292,771,1290,773,1287,775,1284,777,1281,777,1278,776,1275,775,1272,773,1269,770,1266,767,1264,764,1262,761,1260,758,1258,755,1257,752,1256,752,1256],[106,1318,105,1315,102,1313,99,1311,96,1310,93,1309,90,1308,87,1308,84,1307,81,1307,78,1307,75,1306,72,1306,69,1306,66,1306,63,1306,60,1306,57,1306,54,1306,51,1306,48,1306,45,1307,42,1307,39,1307,36,1308,33,1308,30,1308,27,1309,24,1310,21,1310,18,1311,15,1312,12,1314,9,1315,6,1317,4,1320,4,1323,6,1326,9,1327,12,1329,15,1330,18,1330,21,1331,24,1332,27,1333,30,1333,32,1333],[948,1381,951,1380,954,1378,957,1377,960,1375,963,1374,966,1373,969,1371,972,1370,975,1368,978,1367,981,1365,984,1364,987,1363,990,1361,993,1360,996,1358,999,1357,1002,1355,1005,1354,1008,1353,1011,1351,1014,1350,1017,1348,1020,1347,1023,1345,1026,1344,1029,1343,1032,1341,1035,1340,1038,1338,1041,1337,1044,1336,1047,1334,1050,1333,1053,1331,1056,1330,1059,1328,1062,1327,1065,1326,1068,1324,1071,1323,1074,1322,1077,1320,1080,1319,1081,1318],[805,1358,808,1358,811,1359,814,1360,817,1361,820,1361,823,1362,826,1363,829,1363,832,1364,835,1365,838,1366,841,1366,844,1367,847,1367,850,1368,853,1369,856,1369,859,1370,862,1371,865,1372,868,1372,871,1373,874,1374,877,1375,880,1375,883,1376,886,1376,889,1377,892,1378,895,1379,898,1380,901,1380,904,1381,907,1382,910,1383,913,1384,916,1384,919,1384,922,1385,924,1383],[4,1365,7,1366,10,1367,13,1369,16,1370,19,1371,22,1372,25,1374,28,1375,31,1376,34,1376,37,1376,40,1375,43,1374,46,1373,49,1372,52,1372,55,1371,58,1370,61,1369,64,1368,67,1367,70,1366,73,1365,76,1365,79,1364,82,1363,85,1362,88,1361,91,1361,94,1360,97,1359,100,1358,103,1357,106,1356,109,1356,112,1355,115,1354,118,1353,121,1353,121,1353],[947,1301,950,1301,953,1302,956,1303,959,1304,962,1304,965,1305,968,1305,971,1306,974,1306,977,1307,980,1308,983,1308,986,1309,989,1310,992,1310,995,1311,998,1311,1001,1312,1004,1313,1007,1313,1010,1314,1013,1314,1016,1315,1019,1316,1022,1316,1025,1317,1028,1318,1031,1318,1034,1319,1037,1320,1040,1320,1043,1321,1046,1321,1049,1322,1050,1323],[31,1262,34,1262,37,1261,40,1260,43,1260,46,1259,49,1259,52,1258,55,1258,58,1257,61,1257,64,1256,67,1256,70,1255,73,1254,76,1254,79,1253,82,1253,85,1252,88,1252,91,1251,94,1251,97,1250,100,1250,103,1249,106,1248,109,1248,112,1247,115,1247,118,1246,121,1246,124,1245,127,1245,127,1245],[695,1413,692,1412,689,1411,686,1410,683,1409,680,1409,677,1408,674,1407,671,1408,668,1408,665,1410,662,1411,659,1412,656,1413,653,1414,650,1415,647,1417,644,1418,641,1419,638,1420,635,1422,632,1423,629,1424,626,1425,623,1426,620,1427,617,1428,614,1430,611,1431,608,1432,605,1433,604,1433],[931,1301,934,1299,937,1298,940,1297,943,1295,946,1294,949,1293,952,1292,955,1291,958,1290,961,1289,964,1288,967,1287,970,1286,973,1284,976,1283,979,1282,982,1280,985,1279,988,1278,991,1276,994,1275,997,1274,1000,1273,1003,1272,1006,1270,1009,1269,1012,1268,1015,1267,1018,1266,1020,1265],[664,1403,667,1402,670,1400,673,1399,676,1398,679,1397,682,1396,685,1394,688,1393,691,1392,694,1391,697,1389,700,1388,703,1387,706,1386,709,1385,712,1384,715,1383,718,1381,721,1380,724,1378,727,1377,730,1376,733,1375,736,1374,739,1373,742,1371,745,1370,748,1369,751,1368,751,1368],[842,1433,845,1431,848,1429,851,1428,854,1426,857,1425,860,1423,863,1422,866,1421,869,1419,872,1418,875,1416,878,1415,881,1413,884,1412,887,1410,890,1409,893,1408,896,1406,899,1404,902,1403,905,1402,908,1400,911,1399,914,1397,917,1396,920,1394,923,1393,926,1392,928,1391],[794,1353,797,1351,800,1350,803,1349,806,1348,809,1347,812,1345,815,1344,818,1343,821,1342,824,1341,827,1340,830,1339,833,1338,836,1336,839,1335,842,1334,845,1333,848,1332,851,1330,854,1329,857,1328,860,1327,863,1326,866,1325,869,1323,872,1322,873,1321],[312,1273,311,1276,311,1279,312,1282,314,1285,317,1288,320,1291,323,1293,326,1295,329,1297,332,1298,335,1300,338,1301,341,1303,344,1304,347,1305,350,1306,353,1307,356,1308,359,1309,362,1310,365,1311,368,1312,371,1313,374,1314,377,1314,379,1315],[388,1318,391,1318,394,1319,397,1319,400,1320,403,1321,406,1321,409,1322,412,1323,415,1323,418,1324,421,1324,424,1325,427,1325,430,1326,433,1326,436,1327,439,1327,442,1328,445,1328,448,1329,451,1329,454,1329,457,1329,460,1330,463,1330,465,1330],[1029,1380,1026,1381,1023,1383,1020,1385,1017,1386,1014,1388,1011,1389,1008,1391,1005,1392,1002,1394,999,1396,996,1397,993,1399,990,1400,987,1402,984,1404,981,1405,978,1407,975,1408,972,1410,969,1411,966,1413,963,1414,962,1415],[4,1348,7,1350,10,1351,13,1352,16,1353,19,1354,22,1355,25,1356,28,1357,31,1359,34,1360,37,1361,40,1362,43,1363,46,1364,49,1365,52,1364,55,1362,58,1362,61,1361,64,1361,67,1360,70,1360,70,1360],[240,1325,237,1326,234,1327,231,1328,228,1329,225,1329,222,1330,219,1331,216,1332,213,1332,210,1333,207,1334,204,1335,201,1335,198,1336,195,1337,192,1338,189,1338,186,1339,183,1340,180,1340,177,1341,177,1341],[306,1306,309,1305,312,1307,315,1308,318,1309,321,1311,324,1312,327,1313,330,1314,333,1315,336,1316,339,1317,342,1318,345,1319,348,1320,351,1320,354,1321,357,1322,360,1323,363,1323,366,1323,366,1323],[354,1356,357,1355,360,1355,363,1354,366,1353,369,1353,372,1353,375,1354,378,1355,381,1356,384,1357,387,1358,390,1359,393,1360,396,1360,399,1361,402,1362,405,1362,408,1363,410,1365,410,1365],[1081,1278,1078,1277,1075,1277,1072,1276,1069,1275,1066,1275,1063,1274,1060,1273,1057,1273,1054,1272,1051,1271,1048,1271,1045,1270,1042,1269,1039,1269,1036,1268,1033,1268,1030,1267,1027,1266,1024,1266,1024,1266],[58,1325,55,1325,52,1325,49,1325,46,1325,43,1324,40,1324,37,1323,34,1322,31,1320,33,1317,36,1316,39,1315,42,1314,45,1314,48,1313,51,1313,54,1313,57,1313,60,1313,60,1313],[692,1325,695,1325,698,1326,701,1327,704,1327,707,1328,710,1329,713,1330,716,1330,719,1331,722,1332,725,1332,728,1333,731,1334,734,1335,737,1335,740,1336,743,1337,745,1337],[999,1344,1002,1344,1005,1344,1008,1343,1011,1342,1014,1341,1017,1339,1020,1338,1023,1337,1026,1336,1029,1334,1032,1333,1035,1331,1038,1330,1041,1329,1044,1327,1047,1326,1050,1323,1050,1323],[360,1246,357,1247,354,1248,351,1249,348,1250,345,1251,342,1252,339,1253,336,1255,333,1256,330,1258,327,1259,324,1261,321,1263,318,1265,315,1268,313,1271,313,1271],[314,1327,311,1326,308,1325,305,1324,302,1323,299,1322,296,1322,293,1321,290,1320,287,1319,284,1318,281,1317,278,1316,275,1315,272,1314,269,1313,267,1313],[116,1334,113,1335,110,1335,107,1336,104,1337,101,1337,98,1338,95,1338,92,1339,89,1339,86,1340,83,1341,80,1341,77,1342,74,1343,72,1343],[880,1359,877,1358,874,1358,871,1357,868,1357,865,1356,862,1355,859,1355,856,1354,853,1353,850,1353,847,1352,844,1351,841,1351,838,1350,837,1349],[920,1303,917,1305,914,1306,911,1307,908,1308,905,1309,902,1311,899,1312,896,1313,893,1314,890,1315,887,1316,884,1318,881,1319,880,1320],[870,1312,867,1313,864,1314,861,1315,858,1316,855,1317,852,1318,849,1318,846,1317,843,1317,840,1316,837,1316,834,1315,831,1314,831,1314],[88,1398,91,1399,94,1401,97,1402,100,1403,103,1404,106,1406,109,1407,112,1408,115,1409,118,1411,121,1412,124,1413,125,1413],[706,1311,703,1311,700,1312,697,1313,694,1313,691,1314,688,1315,685,1315,682,1316,679,1316,676,1317,673,1317,670,1318,669,1318],[911,1373,914,1374,917,1375,920,1375,923,1373,926,1372,929,1371,932,1370,935,1368,938,1367,941,1366,944,1364,947,1363,947,1363],[358,1375,361,1374,364,1374,367,1373,370,1372,373,1371,376,1371,379,1370,382,1369,385,1368,388,1368,391,1367,393,1367],[139,1257,142,1256,145,1255,148,1255,151,1254,154,1253,157,1253,160,1252,163,1252,166,1251,169,1251,172,1251,173,1251],[542,1335,539,1335,536,1334,533,1334,530,1334,527,1334,524,1334,521,1334,518,1334,515,1334,512,1334,509,1334,508,1334],[74,1392,71,1391,68,1390,65,1389,62,1388,59,1387,56,1386,53,1384,50,1383,47,1382,44,1381,41,1380,40,1380],[322,1265,319,1268,317,1271,316,1274,316,1277,316,1280,318,1283,320,1286,323,1289,326,1292,329,1294,332,1296,333,1296],[340,1209,337,1209,334,1210,331,1210,328,1211,325,1211,322,1212,319,1212,316,1212,313,1213,310,1213,307,1214,306,1214],[540,1342,537,1342,534,1342,531,1342,528,1342,525,1342,522,1342,519,1342,516,1341,513,1341,510,1341,508,1341],[925,1382,928,1381,931,1381,934,1380,937,1378,940,1377,943,1375,946,1374,949,1373,952,1371,955,1370,957,1369],[99,1307,96,1306,93,1306,90,1305,87,1304,84,1304,81,1304,78,1304,75,1303,72,1303,69,1303,67,1303],[771,1214,768,1214,765,1213,762,1213,759,1212,756,1212,753,1212,750,1211,747,1210,744,1210,741,1210,739,1209],[806,1235,809,1235,812,1235,815,1235,818,1234,821,1233,824,1233,827,1232,830,1231,833,1230,836,1231,837,1230],[967,1338,964,1336,961,1336,958,1335,955,1335,952,1334,949,1333,946,1333,943,1333,940,1334,937,1334,936,1334],[371,1305,374,1305,377,1306,380,1307,383,1308,386,1310,389,1310,392,1310,395,1311,398,1312,401,1312,402,1312],[973,1337,976,1335,979,1334,982,1333,985,1332,988,1331,991,1331,994,1332,997,1333,1000,1334,1003,1335,1003,1335],[871,1363,874,1363,877,1364,880,1365,883,1365,886,1366,889,1367,892,1367,895,1368,898,1367,901,1365,901,1365],[547,1409,548,1412,548,1415,549,1418,550,1421,550,1424,550,1427,551,1430,551,1433,551,1436,552,1438],[874,1394,871,1392,868,1391,865,1391,862,1390,859,1389,856,1388,853,1387,850,1387,847,1386,846,1386],[572,1334,569,1334,566,1334,563,1334,560,1334,557,1334,554,1334,551,1334,548,1335,545,1335,545,1335],[334,1389,337,1389,340,1388,343,1387,346,1385,349,1384,352,1383,355,1383,358,1382,360,1381],[78,1290,75,1291,72,1292,69,1292,66,1293,63,1293,60,1294,57,1294,54,1295,52,1296],[61,1313,64,1314,67,1315,70,1317,72,1319,70,1322,67,1323,64,1324,61,1325,60,1325],[844,1385,841,1384,838,1383,835,1382,832,1382,829,1381,826,1380,823,1380,820,1379,819,1379],[978,1316,981,1316,984,1317,987,1317,990,1318,993,1319,996,1320,999,1321,1002,1321,1003,1322],[61,1312,64,1311,67,1312,70,1312,73,1312,76,1313,79,1314,82,1315,85,1317,85,1317],[672,1431,669,1431,666,1430,663,1429,660,1428,657,1428,654,1427,651,1426,648,1426,648,1426],[571,1341,568,1342,565,1342,562,1342,559,1342,556,1342,553,1342,550,1342,547,1342,547,1342],[169,1337,172,1336,175,1335,178,1334,181,1334,184,1333,187,1332,190,1331,193,1331,193,1331],[1001,1283,1004,1282,1007,1282,1010,1283,1013,1283,1016,1284,1019,1285,1022,1285,1025,1286,1025,1286],[132,1287,135,1288,138,1288,141,1289,144,1290,147,1291,150,1292,153,1292,155,1291],[728,1248,731,1249,734,1249,737,1251,740,1251,743,1252,746,1253,749,1255,750,1255],[902,1364,905,1364,908,1363,911,1362,914,1360,917,1359,920,1358,923,1358,924,1358],[1045,1304,1048,1304,1051,1305,1054,1306,1057,1306,1060,1307,1063,1308,1066,1308,1067,1308],[1005,1252,1002,1252,999,1251,996,1251,993,1250,990,1250,987,1249,984,1249,984,1249],[822,1421,825,1420,828,1418,830,1416,833,1415,836,1414,839,1413,842,1411,842,1411],[537,1391,537,1388,537,1385,537,1382,538,1379,538,1376,538,1373,538,1370,538,1370],[142,1297,145,1298,148,1298,151,1299,154,1300,157,1301,160,1302,162,1302],[103,1321,100,1322,97,1322,94,1323,91,1324,88,1324,85,1326,83,1326],[701,1440,698,1440,695,1439,692,1438,689,1437,686,1436,683,1435,681,1435],[284,1376,287,1376,290,1374,293,1373,296,1373,299,1372,302,1371,304,1370],[544,1366,544,1363,544,1360,544,1357,544,1354,544,1351,544,1348,544,1346],[961,1312,958,1311,955,1311,952,1310,949,1309,946,1308,943,1308,941,1307],[836,1349,833,1350,830,1351,827,1351,824,1353,821,1354,818,1355,816,1355],[45,1349,48,1349,51,1348,54,1347,57,1347,60,1346,63,1346,64,1346],[309,1285,306,1285,303,1286,300,1286,297,1286,294,1286,291,1286,290,1287],[1044,1274,1041,1274,1038,1273,1035,1272,1032,1271,1029,1271,1026,1270,1025,1270],[575,1378,578,1378,581,1378,584,1378,587,1379,590,1380,593,1381,594,1381],[946,1381,943,1382,940,1383,937,1384,934,1386,931,1387,929,1390,929,1390],[947,1382,945,1384,942,1386,939,1387,936,1389,933,1390,930,1391,930,1391],[382,1329,385,1328,388,1329,391,1330,394,1330,397,1331,400,1331,400,1331],[839,1235,836,1235,833,1236,830,1237,827,1238,824,1238,821,1239,821,1239],[498,1333,495,1333,492,1332,489,1332,486,1332,483,1332,480,1331,480,1331],[63,1329,66,1329,69,1329,72,1328,75,1327,78,1326,81,1326,81,1326],[115,1322,117,1320,118,1317,117,1314,114,1312,111,1310,108,1308,108,1308],[591,1438,594,1438,597,1438,600,1440,603,1441,606,1441,609,1441,609,1441],[961,1300,964,1300,967,1301,970,1301,973,1302,976,1302,979,1302,979,1302],[776,1358,773,1359,770,1360,767,1361,764,1363,761,1364,758,1365,758,1365],[480,1338,483,1339,486,1339,489,1339,492,1340,495,1340,498,1340,498,1340],[873,1345,870,1346,867,1345,864,1344,861,1343,858,1343,855,1342,855,1342],[859,1277,856,1278,853,1279,850,1280,847,1281,844,1283,841,1283,841,1283],[925,1435,928,1433,931,1431,934,1430,937,1428,940,1427,943,1425,943,1425],[973,1338,976,1339,979,1340,982,1340,985,1340,988,1341,990,1341],[254,1261,257,1261,260,1260,263,1259,266,1258,269,1258,271,1257],[1042,1317,1045,1317,1048,1318,1051,1319,1054,1319,1057,1320,1059,1320],[1049,1293,1046,1294,1043,1295,1040,1297,1037,1298,1034,1299,1032,1300],[1020,1328,1017,1330,1014,1331,1011,1333,1008,1334,1005,1335,1003,1335]],"h":[[[],[123]],[[136],[]],[[156,158],[]],[[],[21,78,157]],[[],[]],[[145],[45]],[[],[]],[[],[]],[[],[39,153]],[[],[175]],[[],[7,157,159]],[[],[55]],[[47],[]],[[],[]],[[],[]],[[],[]],[[],[116]],[[],[]],[[],[]],[[],[17,153]],[[105,166],[104,110]],[[],[]],[[],[11]],[[],[24]],[[],[]],[[],[149]],[[],[146]],[[],[23]],[[],[]],[[],[]],[[],[]],[[],[]],[[101],[]],[[],[]],[[76,99,115],[77]],[[],[]],[[],[]],[[],[]],[[68,99,115,143],[69]],[[7,157],[]],[[],[]],[[],[]],[[],[162]],[[90,184],[]],[[],[]],[[86,184],[193]],[[],[124]],[[],[]],[[],[106]],[[114],[68,76,115]],[[],[64]],[[],[]],[[41,110],[40,166]],[[97],[]],[[],[]],[[41,104],[]],[[],[]],[[98],[68,76,99,143]],[[33],[]],[[],[]],[[],[]],[[],[1]],[[93],[]],[[],[]],[[],[]],[[],[]],[[],[142]],[[],[]],[[2],[167]],[[],[]],[[],[]],[[133],[76,115]],[[],[10]],[[53],[]],[[],[51]],[[],[]],[[],[17,39]],[[],[]],[[4,158],[7,21,78,159]],[[4,156],[21,157]],[[],[]],[[85],[]],[[177],[176]],[[40,105],[137]],[[],[]],[[],[]],[[],[]],[[],[19]],[[165],[164]],[[],[]],[[],[]],[[],[]],[[86,90],[]],[[],[]],[[],[]],[[],[]],[[],[91]]],"cb":[29.0,176.0,244.0],"cw":[238.0,253.0,254.0]};
  const FL = { on: true, ring: [], circ: [], white: [], st: null, pts: null, t: 0 };
  const FL_CAP = 3 * 8 + 3 * 8 + 2 * 64;
  function flStats0(now) { return { t0: now, ring: { spawned: 0, maxAt: 0 }, circuit: { spawned: 0, maxAt: 0, hops: 0 }, white: { spawned: 0, maxAt: 0 } }; }
  function flPrep() {
    const poly = (f, closed) => { const p = []; for (let i = 0; i < f.length; i += 2) p.push([f[i], f[i + 1]]); if (closed) p.push(p[0]);
      const cum = [0]; for (let i = 1; i < p.length; i++) cum.push(cum[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); return { p, cum, len: cum[cum.length - 1] }; };
    FL.rings = FLOOR_TRACE.r.map((f) => poly(f, true)); FL.edges = FLOOR_TRACE.e.map((f) => poly(f, false));
    const c = (a, k) => a.map((v) => v / 255 * k);
    FL.cB = c(FLOOR_TRACE.cb, 1); FL.cW = c(FLOOR_TRACE.cw, 1);
    FL.cR = FL.cB.map((v, i) => v + (FL.cW[i] - v) * 0.8);                             // ring: the floor's highlight white, a touch of its blue
    FL.hopEdges = FL.edges.map((e, i) => i).filter((i) => FLOOR_TRACE.h[i][0].length || FLOOR_TRACE.h[i][1].length);
  }
  function flAt(path, d, closed) {                       // a point at distance d along a traced road
    if (closed) d = ((d % path.len) + path.len) % path.len; else d = Math.max(0, Math.min(path.len, d));
    let a = 1; while (a < path.cum.length - 1 && path.cum[a] < d) a++;
    const f = (d - path.cum[a - 1]) / Math.max(1e-3, path.cum[a] - path.cum[a - 1]);
    return [path.p[a - 1][0] + (path.p[a][0] - path.p[a - 1][0]) * f, path.p[a - 1][1] + (path.p[a][1] - path.p[a - 1][1]) * f];
  }
  function stepFloor(now) {
    if (!FL.pts) {
      flPrep(); FL.st = flStats0(now);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(FL_CAP * 3), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(FL_CAP * 3), 3));
      g.setAttribute('aS', new THREE.BufferAttribute(new Float32Array(FL_CAP), 1));
      FL.pts = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: { uS: { value: 1 } }, vertexColors: true,
        vertexShader: 'attribute float aS; uniform float uS; varying vec3 vC; void main(){ vC = color; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_PointSize = aS * uS; }',
        fragmentShader: 'varying vec3 vC; void main(){ float r = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vC * exp(-r * r * 22.0), 1.0); }',
        transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false }));
      FL.pts.frustumCulled = false; overGroup.add(FL.pts);
    }
    const dt = Math.min(0.1, Math.max(0, (now - (FL.t || now)) / 1000)); FL.t = now;
    const on = FL.on && !RM, lo = !!ST.low, R = Math.random;
    if (!on) { FL.ring.length = FL.circ.length = FL.white.length = 0; }
    else {
      const spawn = (list, max, rate, gapMs, make) => { if (list.length < max && now - (list.last || 0) > gapMs && R() < rate * dt) { list.push(make()); list.last = now; return true; } return false; };
      if (spawn(FL.ring, lo ? 1 : 3, lo ? 0.2 : 0.4, 900, () => {                     // ring: a tiny impulse that runs part of a lap
        const ri = Math.floor(R() * FL.rings.length), rg = FL.rings[ri];
        return { rg, d0: R() * rg.len, v: (R() < 0.5 ? -1 : 1) * (55 + R() * 35), t0: now, dur: 2600 + R() * 2200 }; })) FL.st.ring.spawned++;
      if (spawn(FL.circ, lo ? 2 : 3, lo ? 0.2 : 0.35, 1000, () => {                    // circuit: along a line, hopping at junctions
        const ei = FL.hopEdges.length && R() < 0.8 ? FL.hopEdges[Math.floor(R() * FL.hopEdges.length)] : Math.floor(R() * FL.edges.length), fw = R() < 0.5;
        return { trail: [], e: ei, fw, d: 0, v: 60 + R() * 30, hops: 0, maxHops: 2 + Math.floor(R() * 3), t0: now, end: 0 }; })) FL.st.circuit.spawned++;
      if (spawn(FL.white, lo ? 1 : 2, lo ? 0.1 : 0.2, 1600, () => {                    // white: a fine line of light fades in and out
        const e = FL.edges[Math.floor(R() * FL.edges.length)], L = Math.min(e.len, 30 + R() * 50), s = R() * Math.max(0, e.len - L);
        return { e, s, L, t0: now, dur: 1600 + R() * 1200 }; })) FL.st.white.spawned++;
    }
    // advance the circuit impulses (they keep a short trail of where they were, so a hop shows as one bending line)
    for (let k = FL.circ.length - 1; k >= 0; k--) {
      const q = FL.circ[k], e = FL.edges[q.e];
      if (q.end) { if (now - q.end > 600) FL.circ.splice(k, 1); continue; }
      q.d += q.v * dt;
      q.trail.unshift(flAt(e, q.fw ? q.d : e.len - q.d, false)); if (q.trail.length > 40) q.trail.length = 40;
      if (q.d >= e.len) {
        const nb = FLOOR_TRACE.h[q.e][q.fw ? 1 : 0];
        if (nb.length && q.hops < q.maxHops) { const n = nb[Math.floor(R() * nb.length)]; q.e = n >> 1; q.fw = (n & 1) === 0; q.d = 0; q.hops++; FL.st.circuit.hops++; }
        else q.end = now;
      }
      if (now - q.t0 > 7000 && !q.end) q.end = now;
    }
    for (let k = FL.ring.length - 1; k >= 0; k--) if (now - FL.ring[k].t0 > FL.ring[k].dur) FL.ring.splice(k, 1);
    for (let k = FL.white.length - 1; k >= 0; k--) if (now - FL.white[k].t0 > FL.white[k].dur) FL.white.splice(k, 1);
    FL.st.ring.maxAt = Math.max(FL.st.ring.maxAt, FL.ring.length); FL.st.circuit.maxAt = Math.max(FL.st.circuit.maxAt, FL.circ.length); FL.st.white.maxAt = Math.max(FL.st.white.maxAt, FL.white.length);
    // draw: picture px -> the living field (identity in the tree view; the floor travels with the core in the free graph)
    const pos = FL.pts.geometry.attributes.position.array, col = FL.pts.geometry.attributes.color.array, sz = FL.pts.geometry.attributes.aS.array;
    let n = 0;
    const fv = 1 - hideAmt();                            // CW1h: the floor's light leaves with the floor in the free graph
    const put = (x, y, c, b, s) => { if (n >= FL_CAP || fv <= 0.002) return; b *= fv; const [lx, ly] = liveJS(x, y, true), v = W3(lx, ly, 0.5), o = n * 3;
      pos[o] = v.x; pos[o + 1] = v.y; pos[o + 2] = v.z; col[o] = c[0] * b; col[o + 1] = c[1] * b; col[o + 2] = c[2] * b; sz[n] = s; n++; };
    FL.ring.forEach((q) => { const u = (now - q.t0) / q.dur, f = smooth(0, 0.15, u) * (1 - smooth(0.8, 1, u)), d = q.d0 + q.v * (now - q.t0) / 1000;
      for (let i = 0; i < 7; i++) { const [x, y] = flAt(q.rg, d - Math.sign(q.v) * i * 4, true); put(x, y, i ? FL.cB : FL.cR, f * (i ? 0.6 * (1 - i / 7) : 0.95), i ? 3.6 : 5.6); } });
    FL.circ.forEach((q) => { const f = smooth(0, 300, now - q.t0) * (q.end ? 1 - smooth(0, 600, now - q.end) : 1);
      for (let i = 0; i < 7 && i * 5 < q.trail.length; i++) { const [x, y] = q.trail[i * 5]; put(x, y, i ? FL.cB : FL.cW, f * (i ? 0.6 * (1 - i / 7) : 0.9), i ? 3.6 : 5.8); } });
    FL.white.forEach((q) => { const u = (now - q.t0) / q.dur, f = Math.sin(Math.PI * Math.max(0, Math.min(1, u)));
      for (let s = 0; s <= q.L && n < FL_CAP; s += 1.5) { const [x, y] = flAt(q.e, q.s + s, false), tip = Math.sin(Math.PI * s / q.L); put(x, y, FL.cW, 0.55 * f * (0.35 + 0.65 * tip), 2.2); } });
    FL.pts.geometry.attributes.position.needsUpdate = FL.pts.geometry.attributes.color.needsUpdate = FL.pts.geometry.attributes.aS.needsUpdate = true;
    FL.pts.visible = n > 0; FL.pts.geometry.setDrawRange(0, n);                     // nothing drawn between impulses
    FL.pts.material.uniforms.uS.value = ST.dpr * Math.min(1.4, Math.max(0.8, Math.sqrt(ST.s / ST.fit)));
  }
  const BIDX = new Map();
  const bulbPulse = (id, now) => { if (RM) return 0; if (!BIDX.size) Object.values(BULB).filter((b) => b.slot !== 'core').forEach((b, i) => BIDX.set(b.node, i)); const i = BIDX.get(id); if (i == null) return 0;
    return 0.25 * (Math.sin(((now - ST.t0) / 1000) * (2.1 + i * 0.12) + i * 1.35) + 1) / 2 * mvLevel(); };   // 2026-12-20: each end bulb has its own gentle rhythm
  const glowOf = (id, now) => { const t = GLOW.get(id); let g = 0; if (t != null) { g = Math.exp(-(now - t) / 900); if (g < 0.01) { GLOW.delete(id); g = 0; } else g *= smooth(0, 150, now - t); } return g + bulbPulse(id, now); };
  function frame(now, once) {
    if (!D) return;
    const t = (now - ST.t0) / 1000;
    stepStill(now);                                       // CW1f
    ST.swT = RM ? 0 : t; SW.uSwA.value = swayAmp(); SW.uSwT.value = ST.swT;   // CW1: one sway clock for picture, light and nodes
    const steps = Math.max(1, Math.min(3, Math.round((now - (ST.lastSim || now - 16.7)) / 16.7))); ST.lastSim = now;
    stepView(now);
    if (ST.view === 'free') ST.freeK = RM ? Math.min(1, (now - ST.freeT) / 300) : ease((now - ST.freeT) / 900);
    if (LIVE3 && ST.view === 'tree' && !SIM && POS && Object.keys(POS).length) SIM = liveSim();   // CW2c
    if (ST.view === 'snapping') stepSnap(now);
    else if (SIM && SIM.mode === 'tree') stepTree(RM ? 0 : steps);
    else if (SIM && SIM.mode === 'free') stepFree(steps);
    else if (SIM && SIM.mode === 'live') stepLive(steps);   // CW2c: the free graph's own physics in the tree   // CW1: under reduced motion too, a drag pulls the graph along (no idle motion)
    if (SIM && SIM.mode === 'tree' && RM && SIM.pin) { const q = SIM.n.get(SIM.pin.id); if (q) { q.x = SIM.pin.x; q.y = SIM.pin.y; } }
    if (SIM && SIM.mode === 'tree' && RM && !SIM.pin) { SIM = null; ST.dyn = true; }
    if ((SIM && !SIM.idle) || ST.dyn || ST.view !== 'tree' || swayAmp() > 0) { updateDynamic(); ST.dyn = false; }
    const FK = ST.freeK, TK = 1 - FK;
    hairGroup.visible = synGroup.visible = TK > 0.001; crownLines.visible = TK > 0.001;   // CW1j: the free graph as in her picture (the tree's light steps back)
    SW.uSwLk.value = TK;                                            // CW1j: the stand is held in the tree view
    freeLines.material.uniforms.uA.value = 0.42 * FK;
    if (ST.testBare) { freeLines.visible = nodePoints.visible = ringGroup.visible = false; } else nodePoints.visible = ringGroup.visible = true;   // CW1b test hook: measure the picture alone
    ST.fps.push(now); while (ST.fps.length && now - ST.fps[0] > 2000) ST.fps.shift();
    if (!ST.low && !ST.noAuto && ST.fps.length > 20 && now - ST.t0 > 5000 && ST.fps.length / 2 < 40) setLow(true);   // low-power fallback
    baseMat.uniforms.uLod.value = ST.s * ST.dpr >= 0.999 ? 0 : Math.max(0, Math.log2(1 / (ST.s * ST.dpr)));
    if (emberGroup) {                                               // OB13 F7: slow, faint pulse; amber or reddish-orange
      const lvl = ST.health.level, on = lvl === 'minor' || lvl === 'severe', E = D.health.embers;
      emberGroup.visible = on;
      if (on) {
        const pulse = RM ? 0.9 : 0.8 + 0.2 * Math.sin(t * 2 * Math.PI / (E.pulse_s || 5.5)), col = D.colours[lvl === 'severe' ? 'severe' : 'amber'];
        emberGroup.children.forEach((m) => { const u = m.material.uniforms; u.uCol.value.set(col); u.uA.value = (E.strength || 1) * pulse * (0.75 + 0.25 * m.userData.w); });
      }
    }
    const breathe = RM ? 0 : Math.sin(t * 0.45);                    // the stage breathes
    dendLines.visible = TK > 0.001; dendLines.userData.lm.uniforms.uT.value = t; dendLines.userData.lm.uniforms.uHide.value = 0;   // CW1j: as CW1
    dendLines.userData.lm.uniforms.uA.value = (1 + 0.08 * breathe) * TK;   // CW1: never dimmed by a selection; CW1j: steps back in the free graph
    dendLines.userData.pm.uniforms.uS.value = ST.dpr * Math.min(1.6, Math.max(0.8, Math.sqrt(ST.s / ST.fit)));
    crownLines.material.uniforms.uT.value = t; crownLines.material.uniforms.uA.value = 0.4 * (1 + 0.12 * breathe) * TK;
    dust.material.uniforms.uT.value = t; dust.material.uniforms.uM.value = RM ? 0 : mvLevel(); dust.material.uniforms.uS.value = ST.dpr * Math.min(2, Math.sqrt(ST.s / ST.fit));
    depthGlow.material.uniforms.uA.value = 0.16 * (1 + 0.25 * breathe) * TK;
    const bm = breathe * mvLevel();                                 // CW1f: the breathing size change is movement: none while still
    overGroup.scale.setScalar(1 + 0.004 * bm); overGroup.position.set(-W3(D.core.x, D.core.y, 0).x * 0.004 * bm, -W3(D.core.x, D.core.y, 0).y * 0.004 * bm, 0);
    nodePoints.material.uniforms.uS.value = ST.dpr * Math.min(1.4, Math.max(0.8, Math.sqrt(ST.s / ST.fit)));
    hairGroup.children.forEach((l) => {
      const u = l.material.uniforms, ud = l.userData;
      u.uP.value = ease((now - ud.t0 - ud.i * 28) / 700) * 1.001;
      u.uA.value = 0.6 * TK;
    });
    synGroup.children.forEach((l) => { l.material.uniforms.uP.value = ease((now - l.userData.t0 - l.userData.i * 15) / 500) * 1.001; });
    // passes: her picture -> light layers with bloom -> final (core exact, lenses, card lens)
    stepTreeState(now); updateLiving(now); stepPulses(now); stepFloor(now); updateTips(now);   // CW2: real tendrils   // CW1e: life in the floor                              // CW1c
    if (pulsePts && TK < 0.5) pulsePts.visible = false; if (FL.pts && TK < 0.5) FL.pts.visible = false;
    if (LIVE3) { if (pulsePts) pulsePts.visible = false; dendLines.visible = crownLines.visible = hairGroup.visible = synGroup.visible = false; if (liveQuad) liveQuad.visible = false;   // CW2c: no painted-path light
      baseMat.uniforms.uFloorOnly.value = ST.view === 'free' ? 0 : TK; depthGlow.visible = ST.view === 'free'; }   // its glow is a copy of her painted tree
    updateSprites(); updateStrands(now);   // CW1j: the tree's life stays with the tree
    if (LV.uLvK.value > 0) { ensureLiving(); renderer.setRenderTarget(liveRT); renderer.clear(); renderer.render(liveScene, finalCam); }
    renderer.setRenderTarget(baseRT); renderer.render(baseScene, camera);
    composer.render();
    const u = finalQuad.material.uniforms;
    u.tOver.value = composer.readBuffer.texture;
    u.uRes.value.set(ST.W * ST.dpr, ST.H * ST.dpr);
    const [cx, cy] = toScreen(D.core.x, D.core.y, 0);
    u.uCore.value.set(cx * ST.dpr, (ST.H - cy) * ST.dpr, (D.core.r + 2) * ST.s * ST.dpr);
    const sm = coreNow(), [mx, my] = toScreen(sm.x, sm.y, 0), away = Math.hypot(mx - cx, my - cy) * ST.dpr;   // CW1: the core sprite
    const kx = Math.round((mx - cx) * ST.dpr), ky = Math.round((my - cy) * ST.dpr);       // whole device pixels: an exact copy of her drawn core
    u.uMoved.value.set(cx * ST.dpr + kx, (ST.H - cy) * ST.dpr - ky, (D.core.r + 2) * ST.s * ST.dpr); u.uSD.value = ST.s * ST.dpr; u.uDpr.value = ST.dpr;
    u.uAway.value = (kx === 0 && ky === 0) ? 0 : Math.max(0.002, Math.min(1, away / 24));
    const cw = W3(sm.x, sm.y, 0); freeLines.material.uniforms.uCore.value.set(cw.x, cw.y);                // F8 gap follows the core
    const [L, C] = lensList(now); u.uN.value = L.length; L.forEach((v, i) => u.uL.value[i].copy(v)); C.forEach((v, i) => u.uLC.value[i].copy(v));
    u.uDim.value = 0;                                               // CW1: the picture never greys out
    u.uFree.value = FK;
    // CW1i: the home glow only fills a hole. Once the living branches carry the whole tree with the core (free graph), the
    // home spot is empty sky, and a glow left there was a stray blob beside the parts: it fades out as the field comes on
    u.uHome.value = LIVE3 ? 0 : coreHome() === 'B' ? Math.max(0, 1 - LV.uLvK.value) : 0;   // CW2c: CIPHER moved leaves empty sky
    u.uLight.value.set(-0.5 + ST.lx * 0.6 * mvLevel(), 0.7 - ST.ly * 0.6 * mvLevel());
    u.uT.value = t;
    { const pk = RM ? 0 : mvLevel();                               // the core breathes slowly; its halo and centre light pulse gently (all still for reduced motion)
      u.uSwell.value = 1 + 0.04 * pk * (1 - Math.cos(t * 2 * Math.PI / 5.2)) / 2;
      u.uSoma.value = pk * (Math.sin(t * 3.0) + 1) / 2;
      u.uHalo2.value = pk * (0.02 + 0.98 * (Math.sin(t * 2 * Math.PI / 2.6) + 1) / 2); }
    // CW1: the pearl lens follows the card element - the engine's #card, or a page's own card named in
    // window.CONNECTOME_CARD_EL (for example '#pearl'); it fades with that element's opacity
    const card = (window.CONNECTOME_CARD_EL && document.querySelector(window.CONNECTOME_CARD_EL)) || $('card');
    const cr0 = !card.hidden && card.getBoundingClientRect(), vis = !!cr0 && cr0.width > 2 && cr0.height > 2;
    if (vis && !ST.cardVis) ST.cardT = now; ST.cardVis = vis;
    if (vis) {
      const r = cr0, op = parseFloat(getComputedStyle(card).opacity); u.uCardOn.value = (RM ? 1 : ease((now - ST.cardT) / 420)) * (isNaN(op) ? 1 : op);
      u.uCard.value.set((r.left + r.width / 2) * ST.dpr, (ST.H - r.top - r.height / 2) * ST.dpr, r.width * ST.dpr, r.height * ST.dpr);
      u.uCardR.value = (parseFloat(getComputedStyle(card).borderTopLeftRadius) || 22) * ST.dpr; }
    else u.uCardOn.value = 0;
    renderer.setRenderTarget(null); renderer.render(finalScene, finalCam);
    labels(now);
    if (ST.rec) ST.rec.push([now, ST.s, ST.ox, ST.oy, ST.W, ST.H]);
    if (!once) requestAnimationFrame(frame);
  }
  function setLow(on) {                                  // same look, lighter: softer bloom, no frost, fewer motes
    ST.low = on;
    if (ST.bloom) ST.bloom.strength = on ? 0.6 : 0.85;
    if (finalQuad) finalQuad.material.uniforms.uFrost.value = on ? 0 : 1;
    if (dust) dust.geometry.setDrawRange(0, on ? 140 : Infinity);
  }

  // ------------------------------------------------------------------ text labels (HTML, sitting on their objects)
  const LBL = new Map();
  // CW2b: a name's size is measured once and remembered; when the page's fonts finish loading every size is measured
  // again (a size taken before the font arrived is too small, and two names could then touch)
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { LBL.forEach((el) => { el._h = null; el._sz = null; }); if (TIPUI.sz) TIPUI.sz.clear(); ST.dyn = true; });
  function label(key, cls) {
    let el = LBL.get(key);
    if (!el) { el = document.createElement('div'); el.className = 'lbl ' + cls; $('labels').appendChild(el); LBL.set(key, el); }
    el.dataset.live = '1'; el.dataset.k = key; return el;
  }
  function shortTitle(n) { let s = String(n.title || n.id).replace(/^PART [IVX]+\.\s*/, '').replace(/^Chapter:\s*/, ''); if (s === 'APPENDICES') s = 'Appendices'; return s; }
  function partNo(n) { const m = /^PART ([IVX]+)\./.exec(n.title || ''); return m ? m[1] : ''; }
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function setHtml(el, html) { if (el._h !== html) { el.innerHTML = html; el._h = html; el._w = el.offsetWidth; el._hh = el.offsetHeight; } }
  // CW1h addendum B: on a phone-width screen the names are drawn a little smaller (anchored at the same point)
  // CW1i: in the free graph on a screen under 430 px wide, smaller still, and a long name takes two lines (before any name waits)
  const NARROW = () => ST.W < 430 && ST.view !== 'tree';
  const LBLK = () => (NARROW() ? 0.74 : ST.W < 520 ? 0.82 : 1);
  const twoLine = (t) => { if (!NARROW() || t.length < 13 || t.indexOf(' ') < 0) return esc(t);
    let best = -1; for (let i = 0; i < t.length; i++) if (t[i] === ' ' && (best < 0 || Math.abs(i - t.length / 2) < Math.abs(best - t.length / 2))) best = i;
    return esc(t.slice(0, best)) + '<br>' + esc(t.slice(best + 1)); };
  // CW1i: a label's size for a given text, measured once and remembered (so trying a second form costs no layout per frame)
  function sizeOf(el, html) { el._sz = el._sz || new Map(); if (!el._sz.has(html)) { const cur = el._h; setHtml(el, html); el._sz.set(html, [el._w || 0, el._hh || 0]); if (cur != null && cur !== html) setHtml(el, cur); } return el._sz.get(html); }
  function boxWH(z, x, y, align) { const k = LBLK(), w = z[0] * k, h = z[1] * k, l = align === 'right' ? x - w : align === 'center' ? x - w / 2 : x; return [l, y - h / 2, l + w, y + h / 2]; }
  function boxOf(el, x, y, align) { const k = LBLK(), w = (el._w || 0) * k, h = (el._hh || 0) * k, l = align === 'right' ? x - w : align === 'center' ? x - w / 2 : x; return [l, y - h / 2, l + w, y + h / 2]; }
  function placeLabel(el, x, y, align, html, colour, a) {
    setHtml(el, html);
    const zoomed = ST.s > ST.fit * 1.05, inHud = y < 44 || y > ST.H - 70;   // zoomed in: never under the header / key text
    el.style.color = colour; el.style.opacity = (zoomed && inHud ? 0 : a).toFixed(2);
    const tx = align === 'right' ? '-100%' : align === 'center' ? '-50%' : '0';
    const k = LBLK(); el.style.transformOrigin = align === 'right' ? '100% 50%' : align === 'center' ? '50% 50%' : '0 50%';
    el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px) translate(${tx}, -50%)` + (k !== 1 ? ` scale(${k})` : '');
  }
  function labels(now) {
    LBL.forEach((el) => { el.dataset.live = ''; });
    const sel = ST.sel, lit = new Set(); if (sel) { lit.add(sel); (LINKS[sel] || []).forEach(([o]) => lit.add(o)); }
    const sm = coreNow(), [cx, cy] = toScreen(sm.x, sm.y, 0), cr = D.core.r * ST.s;
    // CW1b: in the free graph the parts move, so their names can meet. The most important name keeps its place (touched,
    // hovered, CIPHER, parts with connections, the rest), the next is nudged (above, below, the other side), and a name
    // with no free place waits until it is touched. In the tree every name sits where it always does.
    const freeV = ST.view !== 'tree', taken = [], mains = [];
    // CW1i: in the free graph a name never sits on another part's bulb either (a part can be dropped right beside another)
    const discs = [];
    if (freeV) Object.values(BULB).forEach((b) => { if (b.slot === 'core') return; const v = V(b.node); if (!v) return; const [x, y] = toScreen(v.x, v.y, v.z || 0); discs.push([b.node, x, y, (v.r || 0) * ST.s + 4]); });
    const onDisc = (r, own) => discs.some(([id, x, y, rr]) => id !== own && Math.hypot(Math.max(r[0], Math.min(x, r[2])) - x, Math.max(r[1], Math.min(y, r[3])) - y) < rr);
    const hit = (r, own) => (freeV && (r[0] < 4 || r[1] < 2 || r[2] > ST.W - 4 || r[3] > ST.H - 2)) ||   // never cut off by the screen edge
      taken.some((b) => r[0] < b[2] + 10 && b[0] < r[2] + 10 && r[1] < b[3] + 5 && b[1] < r[3] + 5) || onDisc(r, own);   // CW1d: a clear gap, never crowded
    ['bar', 'key'].forEach((i) => {   // CW1h addendum B: in the tree too (a phone's header sits over the top bulb)
      const e = $(i); if (e && !e.hidden) { const r = e.getBoundingClientRect(); if (r.width) taken.push([r.left, r.top, r.right, r.bottom]); } });   // nor under the header / key
    if (freeV) taken.push([cx - cr, cy - cr, cx + cr, cy + cr]);   // nor over her core
    Object.values(BULB).forEach((b) => {
      const n = N[b.node]; if (!n) return;
      const el = label(b.node, 'main');   // CW1: every part stays lit, whatever is open
      const pri = b.node === ST.sel ? 0 : b.node === ST.hover ? 1 : b.slot === 'core' ? 2 : (KIDS[b.node] || []).length ? 3 : 4;
      if (b.slot === 'core') {
        if (D.mode === 'public') { el.style.display = 'none'; return; }   // 2026-12-19 (Loy): no name beside the main orb on the home page
        const la = D.core.label_at, [lx, ly] = la ? toScreen(sm.x + la[0], sm.y + la[1], 0) : [cx, cy + cr + 24];
        mains.push({ id: b.node, el, pri, colour: '#EAF6FF', html: '<b>CIPHER</b><small>' + esc(D.core.subtitle || 'Part I · Identity and mission') + '</small>',
          spots: [[lx, ly, la ? la[2] : 'center'], [cx, cy + cr + 24, 'center'], [cx, cy - cr - 24, 'center']] });
        return; }
      const bp = V(b.node), [sx, sy] = toScreen(bp.x, bp.y, 0), rr = bp.r * ST.s, pn = partNo(n), isDom = n.domain && b.keep_size;
      const nm = isDom ? (D.domain_words[n.domain] || shortTitle(n)) : shortTitle(n);
      const kind = n.kicker != null ? n.kicker : isDom ? (pn ? 'DOMAIN · PART ' + pn : 'DOMAIN') : (pn ? 'PART ' + pn : '');
      const colour = colourOf(b.node) === D.colours.hairline ? '#EAF6FF' : colourOf(b.node);
      const left = b.x < D.core.x - 40, side = left ? [sx - rr - 10, sy, 'right'] : [sx + rr + 10, sy, 'left'], other = left ? [sx + rr + 10, sy, 'left'] : [sx - rr - 10, sy, 'right'];
      let first = side;
      if (b.label_at) { const [lx, ly] = toScreen(bp.x + b.label_at[0], bp.y + b.label_at[1], 0); first = [lx, ly, b.label_at[2]]; }
      else if (b.slot === 'top') first = [sx, sy - rr - 24, 'center'];
      const spots = [first, [sx, sy - rr - 24, 'center'], [sx, sy + rr + 24, 'center'], side, other];
      if (freeV) { const d = rr * 0.72 + 6, u = rr * 0.72 + 16;   // CW1i: the free graph also tries the four corners round its bulb, then further out
        spots.push([sx - d, sy - u, 'right'], [sx + d, sy - u, 'left'], [sx - d, sy + u, 'right'], [sx + d, sy + u, 'left'], [sx, sy - rr - 48, 'center'], [sx, sy + rr + 48, 'center']); }
      const tc = n.titleColour ? ` style="color:${D.colours[n.titleColour] || n.titleColour}"` : '';   // 2026-12-19: e.g. CIPHER in sapphire
      mains.push({ id: b.node, el, pri, colour, html: `<b${tc}>${twoLine(nm)}</b><small>${kind}</small>`, alt: [...new Set([`<b${tc}>${twoLine(nm)}</b>`, `<b${tc}>${esc(nm)}</b>`])], spots });
    });
    // CW1h: in the tree a name keeps its place unless it would touch one already placed (a bulb the viewer moved, or two
    // close neighbours under the camera's lean): then it steps aside to its next spot, and comes back only once its own
    // place is clear by a few px (so it never flickers between the two)
    const hitT = (r, g) => taken.some((b) => r[0] < b[2] + g && b[0] < r[2] + g && r[1] < b[3] + g && b[1] < r[3] + g);
    mains.sort((x, y) => x.pri - y.pri).forEach((m) => {
      let s = m.spots[0]; if (!freeV) setHtml(m.el, m.html);
      // CW1i: the free graph places names from remembered sizes, and writes a label only when its text changes (no layout per frame)
      const box = (p) => (freeV ? boxWH(sizeOf(m.el, m.html), p[0], p[1], p[2]) : boxOf(m.el, Math.round(p[0]), Math.round(p[1]), p[2]));   // the tree: the box as drawn (whole px)
      if (freeV) {
        s = m.spots.find((p) => !hit(box(p), m.id));
        if (!s && NARROW()) {                           // CW1i: a phone tries harder before a name waits: the same spots moved
          const forms = [m.html].concat(m.alt || []);   // inward from the edge, then the name alone (no kicker line), then on one line
          for (const f of forms) {
            const z = sizeOf(m.el, f), bx = (p) => boxWH(z, p[0], p[1], p[2]);   // (sizes only: the label is written once, below)
            const inward = (p) => { const r = bx(p); const dx = r[0] < 4 ? 4 - r[0] : r[2] > ST.W - 4 ? ST.W - 4 - r[2] : 0, dy = r[1] < 2 ? 2 - r[1] : r[3] > ST.H - 2 ? ST.H - 2 - r[3] : 0; return [p[0] + dx, p[1] + dy, p[2]]; };
            s = m.spots.concat(m.spots.map(inward)).find((p) => !hit(bx(p), m.id));
            if (s) { m.html = f; break; }
          }
        }
        if (s) setHtml(m.el, m.html);
      }
      else {                                            // CW1h addendum B: never cut off by the screen edge either (phones):
        const inScr = (r) => r[0] >= 2 && r[1] >= 2 && r[2] <= ST.W - 2 && r[3] <= ST.H - 2;   // after her spots, the same spots moved inward
        const inward = (p) => { const r = box(p); const dx = r[0] < 2 ? 2 - r[0] : r[2] > ST.W - 2 ? ST.W - 2 - r[2] : 0, dy = r[1] < 2 ? 2 - r[1] : r[3] > ST.H - 2 ? ST.H - 2 - r[3] : 0; return [p[0] + dx, p[1] + dy, p[2]]; };
        const mv = LIVE3 && liveMoved(), q = mv ? (m.id === D.core.node ? coreNow() : V(m.id)) : null, qs = q ? toScreen(q.x, q.y, 0) : null;   // CW2c: a moved tree: names keep a clear gap,
        const gone = !!qs && (qs[0] < 0 || qs[1] < 0 || qs[0] > ST.W || qs[1] > ST.H);   // never sit on CIPHER, and a part moved off screen takes its name with it
        const onCore = (r) => m.id !== D.core.node && (mv || ST.s > ST.fit * 1.05) && Math.hypot(Math.max(r[0], Math.min(cx, r[2])) - cx, Math.max(r[1], Math.min(cy, r[3])) - cy) < cr + 2;   // CW2b: zoomed in, never over CIPHER
        const cand = m.spots.concat(m.spots.map(inward)), ok = (p) => !gone && inScr(box(p)) && !hitT(box(p), mv ? 3 : -1) && !onCore(box(p)), was = m.el._spot | 0;
        if (was > 0 && cand[was] && ok(cand[was]) && !(ok(cand[0]) && !hitT(box(cand[0]), 2))) s = cand[was];   // only a real overlap moves it:
        else { const i = cand.findIndex(ok); m.el._spot = Math.max(0, i); s = i >= 0 ? cand[i] : null; }   // names that just touch at home stay
      }
      if (!freeV && s) { const r = box(s);              // CW2b: two names that only just touch at home are eased a hair apart (never overlap)
        for (const b of taken) if (r[0] < b[2] && b[0] < r[2] && r[1] < b[3] && b[1] < r[3]) { const up = b[3] - r[1], dn = r[3] - b[1];
          if (Math.min(up, dn) <= 4) { s = [s[0], s[1] + (up < dn ? up + 2 : -(dn + 2)), s[2]]; } break; } }
      if (!s) { placeLabel(m.el, m.spots[0][0], m.spots[0][1], m.spots[0][2], m.html, m.colour, 0); return; }   // waits until touched
      placeLabel(m.el, s[0], s[1], s[2], m.html, m.colour, 0.97);
      taken.push(box(s));
    });
    tipLabels(taken, [cx - cr - 4, cy - cr - 4, cx + cr + 4, cy + cr + 4]);   // CW2b: the tendrils' names, like a map
    const itemLabel = (k, side, a) => {
      const q = V(k), [sx, sy] = toScreen(q.x, q.y, q.z || 0), n = N[k];
      let s = shortTitle(n); if (s.length > 34) s = s.slice(0, 32) + '…';
      const el = label(k, 'item'), x = sx + (side > 0 ? 8 : -8), al = side > 0 ? 'left' : 'right';
      placeLabel(el, x, sy, al, esc(s), colourOf(k) === D.colours.hairline ? '#DCEBFA' : colourOf(k), a);
      return boxOf(el, x, sy, al);
    };
    if (ST.view !== 'tree') {                            // free graph: name what is touched, linked or zoomed into
      const zoomed = ST.s / ST.fit >= 1.8, tree = revealed();
      const free = (r) => !hit(r);
      const want = [];
      SIM.n.forEach((q, k) => {
        if (BULB[k]) return;
        const pri = k === ST.sel ? 0 : k === ST.hover ? 1 : lit.has(k) ? 2 : (zoomed && q.born > 0.9) || (ST.view === 'snapping' && tree.has(k) && ST.freeK < 0.3) ? 3 : -1;
        if (pri >= 0) want.push([pri, k, q]);
      });
      want.sort((a, b) => a[0] - b[0]);
      let count = 0;
      for (const [, k, q] of want) {                     // names never pile up: a label that would overlap is left out
        if (count >= 70) break;
        const vq = V(k), [sx, sy] = toScreen(vq.x, vq.y, q.z || 0);
        if (sx < -40 || sy < -20 || sx > ST.W + 40 || sy > ST.H + 20) continue;
        const side = q.x >= D.core.x ? 1 : -1, w = Math.min(34, shortTitle(N[k]).length) * 5.6 + 4;
        const r = side > 0 ? [sx + 8, sy - 7, sx + 8 + w, sy + 7] : [sx - 8 - w, sy - 7, sx - 8, sy + 7];
        if (!free(r)) continue;
        const box = itemLabel(k, side, 0.92 * Math.min(1, q.born * 1.2));   // CW1b: checked again with its measured size
        if (hit(box)) { LBL.get(k).style.opacity = '0'; continue; }
        taken.push(box); count++;
      }
    }
    // while strings are being stretched, items can bunch up: the dragged one is named first, a name that would
    // overlap another is left out until they spread again (at rest the tree layout never overlaps)
    const moving = ST.view === 'tree' && SIM && SIM.mode === 'tree', held = [];
    const order = [];
    if (ST.view === 'tree') ST.open.forEach((o) => o.kids.forEach((k, i) => order.push([o, k, i])));
    if (moving && SIM.pin) order.sort((x, y) => (y[1] === SIM.pin.id) - (x[1] === SIM.pin.id));
    order.forEach(([o, k, i]) => {
      if ((now - o.t0 - i * 28) / 700 < 0.92) return;
      const q = V(k), [sx, sy] = toScreen(q.x, q.y, q.z), n = N[k];
      let s = shortTitle(n); if (s.length > 34) s = s.slice(0, 32) + '…';
      const right = (q.side || 1) > 0, a = 0.92;
      if (moving) {
        const w = s.length * 5.6 + 4, r = right ? [sx + 8, sy - 7, sx + 8 + w, sy + 7] : [sx - 8 - w, sy - 7, sx - 8, sy + 7];
        if (held.some((b) => r[0] < b[2] + 2 && b[0] < r[2] + 2 && r[1] < b[3] && b[1] < r[3])) return;
        held.push(r);
      }
      placeLabel(label(k, 'item'), sx + (right ? 8 : -8), sy, right ? 'left' : 'right', esc(s),
        colourOf(k) === D.colours.hairline ? '#DCEBFA' : colourOf(k), a);
    });
    LBL.forEach((el, k) => { if (!el.dataset.live) { el.remove(); LBL.delete(k); } });
  }

  // ------------------------------------------------------------------ selection, card, input
  const bulbWord = (o) => { const n = N[o] || {}; return o === D.core.node ? 'CIPHER' : (n.domain && BULB[o] && BULB[o].keep_size && D.domain_words[n.domain]) || shortTitle(n); };
  function select(id) {
    ST.sel = id; ST.selT = performance.now();
    rebuildPoints(); rebuildSyn(); freeHi();
    if (!id) { $('card').hidden = true; return; }
    const n = N[id], kinds = { core: 'CIPHER himself', part: 'Part', domain: 'Domain', chapter: 'Chapter', section: 'Section', page: 'Page' };
    $('cKind').textContent = (kinds[n.type] || n.type) + (n.domain ? ' · ' + (D.domain_words[n.domain] || '') : '');
    $('cTitle').textContent = n.type === 'part' ? n.title.replace(/^PART ([IVX]+)\.\s*/, 'Part $1 · ') : shortTitle(n);
    const rk = id in BULB || n.type === 'chapter' ? aggRing(id, 0) : ringKind(n);
    $('cStatus').textContent = (n.status ? n.status + ' · ' : '') + ['status not recorded', 'verified live', 'built / held', 'planned'][rk];
    $('cText').textContent = (D.mode === 'private' ? (n.summary || n.public) : n.public) || '';
    const kids = (KIDS[id] || []).length, xl = XL[id] || {};
    const links = id in BULB ? Object.values(xl).reduce((s, c) => s + c, 0)
      : (LINKS[id] || []).filter(([o, k]) => !TREE_KINDS.has(k) && OWNER[o] && OWNER[o] !== OWNER[id]).length;
    const top3 = id in BULB ? Object.entries(xl).sort((x, y) => y[1] - x[1]).slice(0, 3).map(([o, c]) => `${bulbWord(o)} ${c}`).join(', ') : '';
    $('cLinks').textContent = (kids ? kids + ' inside · ' : (id in BULB ? 'Nothing recorded inside yet in the Bible · ' : '')) +
      links + (links === 1 ? ' link' : ' links') + ' to other parts' + (top3 ? ` (${top3})` : '');
    if (n.link && /^(https:\/\/|\/(?!\/))/.test(n.link)) {           // a page of her site: open it
      const a = document.createElement('a'); a.href = n.link; a.textContent = 'Open page ↗'; a.className = 'open';
      if (/^https:/.test(n.link)) { a.target = '_blank'; a.rel = 'noopener noreferrer'; }
      $('cLinks').appendChild(document.createTextNode(' · ')); $('cLinks').appendChild(a);
    }
    $('card').hidden = false;
  }
  function hit(sx, sy) {
    let best = null, bd = 1e9;
    shown().forEach((id) => {
      const p = V(id); if (!p) return;
      if (ST.view !== 'tree' && SIM && SIM.n.get(id) && SIM.n.get(id).born < 0.5) return;
      const [x, y] = toScreen(p.x, p.y, p.z || 0), d = Math.hypot(x - sx, y - sy),
        lim = id === D.core.node ? Math.max(16, D.core.r * ST.s) : id in BULB ? Math.max(14, (ST.view === 'tree' ? p.r * ST.s : 12) + 4) : 11;
      if (d < lim && d < bd) { bd = d; best = id; }
    });
    return best;
  }
  function tap(sx, sy) {
    const id = hit(sx, sy);
    if (!id) { select(null); return; }
    if (ST.view !== 'tree') { select(id); return; }
    const opening = (KIDS[id] || []).length && !ST.open.has(id);
    if (ST.open.has(id) && ST.sel === id) closeNode(id); else if (opening) { openNode(id); flyTo(id); }
    select(id);
  }
  const ptrs = new Map(); let drag = null, moved = false, pinch = null, nodeDrag = null;
  // CW1h: tree: bulbs and opened items drag and stay, the core and the base bulb stay on the stand; free graph: everything,
  // the core too (CW1)
  const draggable = (id) => id && (ST.view === 'free' || (ST.view === 'tree' && (LIVE3 || treeMovable(id))));   // CW2c: every bulb and CIPHER
  cv.addEventListener('pointerdown', (e) => {
    cv.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, [e.clientX, e.clientY]); moved = false;
    if (SIM) SIM.refit = false; if (ST.fly && ST.fly.refit) { ST.fly = null; ST.target = null; }   // CW1i: a touch stops an automatic re-fit
    if (ptrs.size === 1) { drag = [e.clientX, e.clientY, ST.ox, ST.oy, ST.tsT ? ST.tsT.x : TS.x, ST.tsT ? ST.tsT.y : TS.y];   /* CW2b: from where the tree is heading */ const h = hit(e.clientX, e.clientY);
      nodeDrag = draggable(h) ? { id: h, on: false } : null;
      // CW2: in the tree CIPHER (or empty space, or a tendril tip) takes the WHOLE tree; in the free graph empty space
      // takes the whole graph. The camera never pans on a drag, so the floor never moves.
      ST.tipDown = !nodeDrag && h == null ? tipHit(e.clientX, e.clientY) : -1;
      if (!nodeDrag && ST.tipDown >= 0 && (ST.view === 'tree' || ST.view === 'free')) nodeDrag = { tip: ST.tipDown, on: false };   // 2026-12-19 (Loy): a tiny node can be taken and pulled anywhere; its branch stretches
      if (!nodeDrag && ST.view === 'tree' && LIVE3 && h == null && ST.tipDown < 0) nodeDrag = { pan: [0, 0], on: false };   // CW2c: empty space: the whole tree moves
      if (!nodeDrag && ST.view === 'tree' && !LIVE3 && (h == null || h === D.core.node)) nodeDrag = { whole: true, on: false };
      if (!nodeDrag && ST.view === 'free' && h == null && SIM && SIM.mode === 'free') nodeDrag = { pan: [0, 0], on: false }; }
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = [Math.hypot(a[0] - b[0], a[1] - b[1]), ST.s]; drag = null; if (nodeDrag && nodeDrag.on) release(); nodeDrag = null; }
  });
  cv.addEventListener('pointermove', (e) => {
    ST.cursor = true; ST.mx = (e.clientX / ST.W) * 2 - 1; ST.my = (e.clientY / ST.H) * 2 - 1;
    if (!ptrs.has(e.pointerId)) {
      const h = hit(e.clientX, e.clientY);
      if (h !== ST.hover) { ST.hover = h; ST.hoverT = performance.now(); rebuildPoints(); }
      const ti = h == null ? tipHit(e.clientX, e.clientY) : -1; tipHover(ti);   // CW2: a tendril tip shows its title
      cv.style.cursor = h || ti >= 0 ? 'pointer' : 'grab'; return;
    }
    ptrs.set(e.pointerId, [e.clientX, e.clientY]);
    if (pinch && ptrs.size === 2) {
      const [a, b] = [...ptrs.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      ST.direct = true; zoomAt(pinch[1] * d / pinch[0] / ST.s, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, true); moved = true; return;
    }
    if (nodeDrag && drag) {                             // a node: it follows the finger, its strings stretch
      const dx = e.clientX - drag[0], dy = e.clientY - drag[1];
      if (!nodeDrag.on && Math.abs(dx) + Math.abs(dy) > 4) { nodeDrag.on = true; moved = true; cv.classList.add('drag'); }
      if (nodeDrag.on && nodeDrag.tip != null) {         // a tiny node follows the hand, its branch stretches behind it
        const tp = TIPS[nodeDrag.tip]; if (tp && tp.nx != null) { const [wx, wy] = toWorld(e.clientX, e.clientY); tp.ux = wx - (tp.tx - (tp.ux || 0)); tp.uy = wy - (tp.ty - (tp.uy || 0)); ST.dyn = true; }
      } else if (nodeDrag.on && nodeDrag.whole) {               // CW2: the whole tree follows the hand (bulbs on springs); the floor stays
        if (!ST.tsDrag) { ST.tsDrag = true; if (!RM) SIM = treeSim(SIM && SIM.mode === 'tree' ? SIM : null); }
        let tx = drag[4] + dx / ST.s, ty = drag[5] + dy / ST.s;
        const [cx, cy] = toScreen(D.core.x + tx, D.core.y + ty, 0), m = 24;   // CIPHER never leaves the screen
        tx += (Math.max(m, Math.min(ST.W - m, cx)) - cx) / ST.s; ty += (Math.max(m, Math.min(ST.H - m, cy)) - cy) / ST.s;
        if (Math.hypot(tx, ty) * ST.s < 34) { tx = 0; ty = 0; }   // 2026-12-19: near home it sticks to home
        ST.tsT = { x: tx, y: ty }; if (RM) { TS.x = tx; TS.y = ty; } ST.dyn = true;   /* CW2b: the tree eases after the hand (stepTreeState) */
      } else if (nodeDrag.on && nodeDrag.pan) {          // CW2: free graph: the whole graph moves (never the camera)
        const wx = dx / ST.s - nodeDrag.pan[0], wy = dy / ST.s - nodeDrag.pan[1]; nodeDrag.pan = [dx / ST.s, dy / ST.s];
        if (SIM && SIM.mode === 'live') { const c = SIM.n.get(D.core.node), [csx, csy] = toScreen(c.x + wx, c.y + wy, 0), [kx, ky] = liveClamp(D.core.node, csx, csy), [ax, ay] = livePan(wx + (kx - csx) / ST.s, wy + (ky - csy) / ST.s);   // CW2c
          SIM.home = null; SIM.n.forEach((q) => { q.x += ax; q.y += ay; }); SIM.idle = false; SIM.still = 0; ST.dyn = true; }
        if (SIM && SIM.mode === 'free') { SIM.n.forEach((q) => { q.x += wx; q.y += wy; }); if (SIM.glide) SIM.glide.to.forEach((b) => { b[0] += wx; b[1] += wy; }); if (SIM.pin) { SIM.pin.x += wx; SIM.pin.y += wy; } ST.dyn = true; }
      } else if (nodeDrag.on && nodeDrag.fib) {                 // CW1g: pulling a point on a fibre
        if (ST.view === nodeDrag.view && (ST.view === 'tree' || (SIM && SIM.mode === 'free'))) { if (!FD) fibreGrab(nodeDrag.fib, drag[0], drag[1]); if (FD) { FD.sx = e.clientX; FD.sy = e.clientY; } }   // offset taken at the press
      } else if (nodeDrag.on) { let [wx, wy] = liveOn() ? toWorld(...liveClamp(nodeDrag.id, e.clientX, e.clientY)) : toWorld(e.clientX, e.clientY); if (liveOn() && nodeDrag.id === D.core.node && SIM && SIM.mode === 'live') { const c = SIM.n.get(D.core.node), [ax, ay] = livePan(wx - c.x, wy - c.y); wx = c.x + ax; wy = c.y + ay; }   // CW2c: CIPHER's tree stays clear of the controls
        if (!SIM || !SIM.pin) grab(nodeDrag.id, wx, wy); else { SIM.pin.x = wx; SIM.pin.y = wy; }
      }
      return;
    }
    if (drag) {
      const dx = e.clientX - drag[0], dy = e.clientY - drag[1];
      if (Math.abs(dx) + Math.abs(dy) > 4) { moved = true; cv.classList.add('drag'); }
      // CW2: a drag never pans the camera (the floor stays where it is); the tree or the graph itself moves instead
    }
  });
  cv.addEventListener('pointerleave', () => { ST.cursor = false; if (ST.hover) { ST.hover = null; rebuildPoints(); } });
  const up = (e) => {
    ptrs.delete(e.pointerId); cv.classList.remove('drag');
    if (ptrs.size < 2) pinch = null;
    if (!ptrs.size) {
      if (nodeDrag && nodeDrag.on && nodeDrag.tip != null) { ST.dyn = true; }   // let go: the node stays where it was put
      else if (nodeDrag && nodeDrag.on && nodeDrag.whole) { ST.tsDrag = null; ST.dyn = true; if (ST.tsT && Math.hypot(ST.tsT.x, ST.tsT.y) * ST.s < 130) ST.tsT = { x: 0, y: 0 }; }   // 2026-12-19 (Loy): let go anywhere near the middle and it glides home   // CW2: let go, the tree stays there
      else if (nodeDrag && nodeDrag.on && nodeDrag.pan) ST.dyn = true;
      else if (nodeDrag && nodeDrag.on) release();
      else if (!moved) {
        const now = performance.now(), ti = ST.tipDown != null && ST.tipDown >= 0 ? ST.tipDown : -1;
        if (ti >= 0) tipOpen(ti);                                   // CW2: a tendril tip: its title and its link
        else { const h = hit(e.clientX, e.clientY); tipOpen(-1);
          if (h == null && ST.lastTap && now - ST.lastTap[0] < 380 && Math.hypot(e.clientX - ST.lastTap[1], e.clientY - ST.lastTap[2]) < 40) { homeView(); ST.lastTap = null; }   // CW2: double-tap empty space: home
          else { if (h == null) ST.lastTap = [now, e.clientX, e.clientY]; tap(e.clientX, e.clientY); } }
      }
      nodeDrag = null; drag = null; ST.tipDown = -1; autoOpen(); }
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', (e) => { e.preventDefault(); if (SIM) SIM.refit = false; zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX, e.clientY); }, { passive: false });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && TIPUI.pinned >= 0) { tipOpen(-1); return; }
    if (e.key === 'Escape') { if (ST.sel) select(null); else if (ST.view === 'free') snapBack(); else { [...ST.open.keys()].forEach(closeNode); glideHome(); } }
    if (e.key === 'g' || e.key === 'G') setView(ST.view === 'free' ? 'tree' : 'free');
    if (e.key === '0' || e.key === 'Home') homeView();
    if ((e.key === 'r' || e.key === 'R') && !e.metaKey && !e.ctrlKey) resetTree();   // CW1h
  });
  $('cardClose').addEventListener('click', () => select(null));
  if ($('viewBtn')) $('viewBtn').addEventListener('click', () => setView(ST.view === 'free' ? 'tree' : 'free'));
  // CW1h: Reset (tree view): shown only while something is moved; the map makes it itself, so any page that already has
  // the view button gets it with no change of its own (its look copies the view button's)
  if ($('viewBtn') && !$('resetBtn')) {
    const b = document.createElement('button'); b.id = 'resetBtn'; b.type = 'button'; b.hidden = true; b.textContent = 'Reset';
    b.title = 'Bring the tree home: every part back in its place (R, or double-tap empty space)'; b.addEventListener('click', () => resetTree());
    $('viewBtn').insertAdjacentElement('afterend', b);
    const css = document.createElement('style');
    css.textContent = '#resetBtn{pointer-events:auto;margin-left:6px;padding:3px 10px;font:inherit;font-size:11px;letter-spacing:.06em;color:inherit;background:transparent;border:1px solid rgba(159,216,255,.35);border-radius:999px;cursor:pointer}#resetBtn:hover{border-color:rgba(159,216,255,.7)}#resetBtn:focus-visible{outline:2px solid #5FE1FF;outline-offset:2px}#resetBtn[hidden]{display:none}';
    document.head.appendChild(css);
  }
  window.addEventListener('resize', () => { if (D && renderer) resize(); });

  // ------------------------------------------------------------------ health (read-only)
  function setHealth(h) {
    ST.health = h;
    const el = $('health');
    if (!D || !D.health_feed) { el.hidden = true; return; }
    const words = { normal: 'normal', minor: 'minor warning', severe: 'severe warning' };
    el.textContent = h.current ? `Health: ${words[h.level] || 'normal'}` : 'Health: no current reading';
    el.hidden = false;
  }

  // ------------------------------------------------------------------ start
  const loadTex = (src) => new Promise((res) => texL.load(src, res, undefined, () => res(null)));
  async function start(data, opts) {
    opts = opts || {};
    build(data);
    const base = await loadTex(opts.base || 'assets/base.png');
    makeScene(base);
    if (ST.low) setLow(true);
    resize(); placeCamera();
    if (D.health_feed) setHealth(ST.health);
    if (LIVE3 && Object.values(BULB).some((b) => b.home)) { SIM = liveSim(); SIM.idle = false; SIM.still = 0; ST.dyn = true; }   // 2026-12-20 (Loy): a visit starts from her neutral layout
    ST.ready = true;
    requestAnimationFrame(frame);
  }
  window.ConnectomeMap = { tipFocus: (id, title, mode) => { const k = id && title ? { id, title } : null;   // the page's list points at / picks an item
      if (mode === 'active') { TIPUI.act = k; TIPUI.actT = performance.now(); TIPUI.pv = null; } else if (mode === 'hover') TIPUI.pv = k; else if (mode === 'leave') TIPUI.pv = null; else { TIPUI.act = null; TIPUI.pv = null; }
      ST.dyn = true; }, start, setHealth: (h) => setHealth(h), staleAfter: () => (D && D.health.stale_after_s) || 900, still };
  // CW1f: the page around the map may also send {mapStill: true|false}. Only a message from this page's own origin counts
  // (an opaque 'null' origin never does); anything else is ignored.
  window.addEventListener('message', (e) => {
    if (location.origin === 'null' || e.origin !== location.origin) return;
    const d = e.data; if (d && typeof d === 'object' && typeof d.mapStill === 'boolean') still(d.mapStill);
  });
  // test hooks (headless captures only; nothing here moves a real pointer)
  window.__ob13 = {
    // CW2 test hooks (read-only): the tendril tips as drawn, their sprite size vs a light pulse's, the whole tree's shift
    tips: () => TIPS.map((t, i) => ({ i, owner: t.id, title: t.title, link: t.link || null, fork: t.fork, par: t.par, sx: t.sx, sy: t.sy })),
    tipSprite: () => ({ tip: TIP_S * (tipGroup ? tipGroup.userData.pts.material.uniforms.uS.value : 0), pulse: 11 * (pulsePts ? pulsePts.material.uniforms.uS.value : 0),
      tipShader: tipGroup && tipGroup.userData.pts.material.fragmentShader, pulseShader: pulsePts && pulsePts.material.fragmentShader }),
    treeShift: () => ({ x: TS.x, y: TS.y }),
    placed: () => Object.values(BULB).map((b) => { const c = b.slot === 'core', v = c ? coreNow() : P(b.node); if (!v) return null; const [x, y] = toScreen(v.x, v.y, v.z || 0); return { id: b.node, x, y }; }).filter(Boolean),   // unswayed
    // her painting's own pass (before any light layer): the floor's pixels exactly as painted on screen (device px)
    floorPaint: (key, cmp, dbg) => { ST.fpDbg = dbg ? [] : null; const st = ST.floorSnap = ST.floorSnap || {}, d = ST.dpr, y0 = Math.ceil((ST.oy + (D.core.y + FLOOR_TOP[1] + 10) * ST.s) * d), y1 = Math.floor(Math.min(ST.H, ST.oy + D.size[1] * ST.s) * d) - 1;
      const x0 = Math.ceil((ST.ox + 2) * d), x1 = Math.floor(Math.min(ST.W, ST.ox + D.size[0] * ST.s - 2) * d); if (x1 <= x0 || y1 <= y0) return { area: 0 };
      const w = x1 - x0, h = y1 - y0, buf = new Uint8Array(w * h * 4);
      const lq = liveQuad && liveQuad.visible, sg = spriteGroup && spriteGroup.visible, fo = baseMat.uniforms.uFloorOnly.value; if (lq || sg || dbg === 'raw') { liveQuad.visible = false; if (sg) spriteGroup.visible = false; if (dbg === 'raw') baseMat.uniforms.uFloorOnly.value = 0; renderer.setRenderTarget(baseRT); renderer.render(baseScene, camera); }   // CW2c: the floor alone; 'raw' = her painting as painted   // CW2b: her painted floor alone (not the moved tree's own light over it)
      renderer.readRenderTargetPixels(baseRT, x0, Math.round(ST.H * d) - y1, w, h, buf); if (lq) liveQuad.visible = true; if (sg) spriteGroup.visible = true; baseMat.uniforms.uFloorOnly.value = fo; if (dbg === 'raw') ST.fpDbg = null;
      if (!cmp) { st[key] = buf; return { area: w * h }; } const a = st[key]; let n = 0, m = 0, rp = 0, rc = 0;
      for (let i = 0; i < buf.length; i += 4) { const root = LIVE3 ? Math.max(a[i] - a[i + 2], buf[i] - buf[i + 2]) >= 1 : a[i] - a[i + 2] >= 4 && a[i] >= 6;   /* goldOf() / rootOf() > 0 in the shader (with 8-bit rounding) */ let e = 0; for (let c = 0; c < 3; c++) e = Math.max(e, Math.abs(buf[i + c] - a[i + c]));   // CW2b: her gold roots leave the floor with the tree
        if (root) { rp++; if (e) rc++; } else if (e) { n++; if (e > m) m = e; if (ST.fpDbg && ST.fpDbg.length < 12) ST.fpDbg.push([...a.slice(i, i + 3), ...buf.slice(i, i + 3), (i / 4) % w, Math.floor(i / 4 / w)]); } }
      return { area: w * h, changed: n, max: m, rootPx: rp, rootChanged: rc, dbg: ST.fpDbg || undefined }; },
    rootInfo: () => { const g = livePts && livePts.geometry, a = g && g.attributes.aRoot; let n = 0, m = 0; if (a) for (let i = 0; i < a.count; i++) { if (a.array[i] > 0.5) n++; if (a.array[i] > m) m = a.array[i]; } return { mv: LV.uLvRootMv.value, k: LV.uLvK.value, rootPts: n, max: m, pts: a ? a.count : 0 }; },   // CW2b test hook
    live: () => ({ mode: SIM && SIM.mode, warpK: LV.uLvK.value, liveQuad: !!(liveQuad && liveQuad.visible), floorOnly: baseMat.uniforms.uFloorOnly.value, strands: ST.strandCount || 0, sprites: !!(spriteGroup && spriteGroup.visible), dendLines: dendLines.visible, idle: !!(SIM && SIM.idle), moved: liveMoved(), sprScale: Math.max(...[...SPR.values()].map((m) => Math.max(m.scale.x, m.scale.y))), sprMin: Math.min(...[...SPR.values()].map((m) => Math.min(m.scale.x, m.scale.y))), barDepth: SIM && SIM.mode === 'live' ? liveBarDepth(0, 0) : null, rest: SIM && SIM.mode === 'live' ? String(stepRest).length : null }),   // CW2c test hook
    pulsesOff: () => { ST.pulsesOn = false; SPUL.length = 0; },
    tipCard: () => { const el = TIPUI.el; return el && !el.hidden ? { text: el.textContent, href: (el.querySelector('a') || {}).href || null, pinned: TIPUI.pinned } : null; },
    open: (id, fly) => { if (!POS[id] && OWNER[id]) openNode(OWNER[id], performance.now() - 5000); openNode(id); if (fly !== false) flyTo(id); },
    close: closeNode, select, home: () => { home(); ST.cursor = false; ST.lx = ST.ly = 0; placeCamera(); }, glideHome: () => glideHome(),
    recordMotion: (on) => { const r = ST.rec; ST.rec = on ? [] : null; return r; },
    zoomTo: (id, f) => { const p = POS[id]; if (!p) return; ST.s = ST.fit * f; ST.ox = ST.W / 2 - p.x * ST.s; ST.oy = ST.H / 2 - p.y * ST.s; autoOpen(); },
    health: (level) => setHealth({ level, current: true, overall: { normal: 'HEALTHY', minor: 'DEGRADED', severe: 'FAULT' }[level] }),
    cursor: (x, y) => { ST.cursor = x != null; ST.mx = x || 0; ST.my = y || 0; },
    hover: (id) => { ST.hover = id; ST.hoverT = performance.now(); rebuildPoints(); },
    low: (on) => { ST.noAuto = true; setLow(!!on); },
    // render n frames now and return the mean milliseconds per frame (a hidden WebKit view runs no animation frames)
    bench: (n) => { const gl = renderer.getContext(), px = new Uint8Array(4); const t0 = performance.now(); for (let i = 0; i < n; i++) { frame(t0 + i * 16.7, true); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } return (performance.now() - t0) / n; },
    fitFree: () => fitFree(),
    // CW1i: every bulb and the core as drawn now (screen px: centre + disc radius), and the free graph's box on screen
    discs: () => Object.values(BULB).map((b) => { const c = b.slot === 'core', v = c ? coreNow() : V(b.node); if (!v) return null; const [x, y] = toScreen(v.x, v.y, v.z || 0);
      return { id: b.node, core: c, x, y, r: (c ? D.core.r : v.r || 0) * ST.s }; }).filter(Boolean),
    freeBox: () => { if (!SIM || ST.view !== 'free') return null; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      SIM.n.forEach((q, id) => { const v = V(id); if (!v || q.born < 0.5) return; const [x, y] = toScreen(v.x, v.y, v.z || 0); x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); });
      return { x0, y0, x1, y1, W: ST.W, H: ST.H, idle: !!SIM.idle }; },
    fps: () => { const f = ST.fps; return f.length > 1 ? (f.length - 1) / ((f[f.length - 1] - f[0]) / 1000) : 0; },
    state: () => ({ ready: ST.ready, s: ST.s, fit: ST.fit, ox: ST.ox, oy: ST.oy, open: [...ST.open.keys()], sel: ST.sel, health: ST.health,
      mode: D && D.mode, W: ST.W, H: ST.H, low: ST.low, lean: [ST.lx, ST.ly],
      boxes: [...document.querySelectorAll('#labels .lbl.main')].map((el) => { const r = el.getBoundingClientRect(); return { txt: el.textContent, x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), a: el.style.opacity, main: true }; }) }),
    pos: (id) => P(id) && toScreen(P(id).x, P(id).y, P(id).z || 0), kids: (id) => (KIDS[id] || []).slice(),
    drawn: (id) => V(id) && toScreen(V(id).x, V(id).y, V(id).z || 0), sway: () => swayAmp(),   // CW1
    still: () => ({ on: ST.mvTo === 0, level: mvLevel(), lean: 26 * mvLevel() }),   // CW1f
    bulbs: () => Object.values(BULB).map((b) => ({ id: b.node, slot: b.slot, label: (N[b.node] && (N[b.node].label || N[b.node].title || N[b.node].name)) || b.node, kids: (KIDS[b.node] || []).length, tendrils: (TENDRILS[b.node] || []).length })),
    // CW1f 7b: every page link as drawn now: which tendril it extends, how far its start is from that tendril, how straight it is
    micro: () => {
      const rows = [], seen = new Set(), add = (par, kid, how) => {
        if (seen.has(kid)) return; seen.add(kid); const e = microEnds(par, kid); if (!e) return;
        const n = microPts(e, null, 0.11, true, MPT), pk = pickTendril(par, kid), A = [e[0], e[1]], B = [e[4], e[5]], L = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1;
        let dev = 0; for (let i = 0; i < MN; i++) dev = Math.max(dev, Math.abs((MPT[i][0] - A[0]) * (B[1] - A[1]) - (MPT[i][1] - A[1]) * (B[0] - A[0])) / L);
        let onT = null; if (!pk.item) { const at = shownAt(...TENDRILS[par][pk.t].pts[pk.j]); onT = Math.hypot(at[0] - A[0], at[1] - A[1]); }
        rows.push({ par, kid, label: N[kid] && (N[kid].label || N[kid].title || N[kid].name), how, tendril: pk.item ? null : pk.tendril, from: pk.item ? 'parent fibre' : (pk.tip ? 'tip' : 'branch at point ' + pk.j), start_off_tendril_px: onT, chord_px: L, bow_px: dev, bow_ratio: dev / L, points: n });
      };
      if (ST.view === 'tree') ST.open.forEach((o, id) => { if (id !== D.core.node) o.kids.forEach((k) => add(id, k, 'tree')); });
      else if (SIM && SIM.fib) SIM.fib.forEach((f) => { if (f.kind === 'micro') add(f.par, f.kid, 'free'); });
      return rows; },
    fibKinds: () => SIM && SIM.fib ? SIM.fib.reduce((m, f) => (m[f.kind] = (m[f.kind] || 0) + 1, m), {}) : null,
    drag: (id, x, y) => { const p = P(id); if (!p) return; grab(id, x, y); },        // headless only: pin a node to picture px
    drop: () => release(),
    // CW1g: a fibre point a test can press on (screen px + the fibre's normal) and where a held fibre point is drawn now
    fibrePick: (kind) => {
      if (ST.view !== 'tree' && (!SIM || SIM.mode !== 'free')) return null;   // CW1h: the tree too
      const ok = (x, y) => x > 80 && x < ST.W - 80 && y > 100 && y < ST.H - 100 && [[0, 0], [24, 0], [-24, 0], [0, 24], [0, -24]].every(([a, b]) => !hit(x + a, y + b));
      const others = (kid) => { const o = []; SIM.fib.forEach((g) => { if (g.kind !== 'micro' || g.kid === kid) return; const e = microEnds(g.par, g.kid); if (!e) return;
        microPts(e, g.kid, g.bend, false, FHP); for (let i = 0; i < MN; i++) o.push(toScreen(FHP[i][0], FHP[i][1], 6)); }); return o; };
      if (kind === 'micro' && SIM && SIM.fib) for (const f of SIM.fib) for (const ti of [15, 19, 11]) {   // a point clear of every other fibre (>= 16 px)
        if (f.kind !== 'micro') continue; const c = { kind: 'micro', kid: f.kid, par: f.par, bend: f.bend, t: ti / (MN - 1) }, p = microAt(c, FHP); if (!p) continue;
        const [x, y] = toScreen(p[0], p[1], 6), h = fibreHit(x, y); if (!h || h.kind !== 'micro' || h.kid !== f.kid || !ok(x, y)) continue;
        if (others(f.kid).some(([u, v]) => Math.hypot(u - x, v - y) < 16)) continue;
        const e = microEnds(f.par, f.kid), dx = e[4] - e[0], dy = e[5] - e[1], L = Math.hypot(dx, dy) || 1;
        return { x, y, nx: -dy / L, ny: dx / L, h };
      }
      if (kind === 'main' || kind === 'mainShared') for (let j = 0; j < FHIT.length; j += 5) {   // mainShared: where another branch holds the point too
        const [lx, ly] = shownAt(FHIT[j][0], FHIT[j][1]), [x, y] = toScreen(lx, ly, 4); if (!ok(x, y)) continue;   // a node there would win the press
        const h = fibreHit(x, y); if (!h || h.kind !== 'main' || h.k >= 0 || h.b.gain < (kind === 'mainShared' ? 0.3 : 0.6) || h.b.sig < (kind === 'mainShared' ? 25 : 40) || (kind === 'mainShared') !== (h.b.s0 < 0.6)) continue;
        const B = LV.uLvB1.value[h.bi], C = LV.uLvC1.value, dx = B.x - C.x, dy = B.y - C.y, L = Math.hypot(dx, dy) || 1;
        return { x, y, nx: -dy / L, ny: dx / L, h: { kind: 'main', x: h.x, y: h.y } };
      }
      return null; },
    fibreAt: (h, noSway) => { if (!h) return null; NOSW = !!noSway;
      try { if (h.kind === 'main') { const [x, y] = shownAt(h.x, h.y); return toScreen(x, y, 4); }
        const p = SIM && microAt(h, FHP); return p ? toScreen(p[0], p[1], 6) : null; } finally { NOSW = false; } },
    microHandles: () => (SIM && SIM.fib ? SIM.fib.filter((f) => f.kind === 'micro').map((f) => ({ kind: 'micro', kid: f.kid, par: f.par, bend: f.bend, t: 15 / (MN - 1) })) : []),   // CW1g: every page link, for checks
    fibreHeld: () => { const F = FD, c = F && F.c; if (!c) return null;   // the held point (as a fibreAt handle) + its grab offset
      return Object.assign(c.kind === 'main' ? { kind: 'main', kid: null, bi: c.bi, x: c.b.x, y: c.b.y, gain: c.b.gain, sig: c.b.sig } : { kind: 'micro', kid: c.kid, par: c.par, bend: c.bend, t: c.t }, { gdx: F.dx, gdy: F.dy }); },
    bends: () => bendStore().length + (mbStore() ? mbStore().size : 0),
    livingBox: () => { const b = LV.uLvBox.value, o = LV.uLvOff.value;   // CW1g: what the living canvas covers + every bulb (canvas px)
      return { box: [b.x, b.y, b.z, b.w], rt: [liveRT.width, liveRT.height], coreR: D.core.r, s: ST.s, bulbR: LV.uLvBR.value.slice(0, LVB.length), bulbs: LVB.map((q) => { const p = P(q.node); return p ? { id: q.node, x: p.x - o.x, y: p.y - o.y, r: (POS[q.node] && POS[q.node].r) || 0 } : null; }).filter(Boolean) }; },
    view: (v) => setView(v), cross: (id) => Object.assign({}, XL[id] || {}),
    treeInfo: () => ({ moved: TL.size + TB.length + TMB.size, places: TL.size, bends: TB.length + TMB.size, k: ST.treeK || 0, field: treeField() }),   // CW1h
    reset: () => resetTree(),
    physics: () => ({ keep: FREE_KEEP }),                  // CW1j: the CW1 free graph
    // CW1j: the free graph's items, and every string as drawn now (screen px): its bend off the straight line and how far
    // its ends are from the two items (a taut straight string: both 0)
    freeSteps: (k) => { if (k != null) FREE_N = k; return FREE_N; },   // CW1j: measuring her picture's step count
    freeState: () => (SIM && SIM.mode === 'free' ? { k: SIM.k || 0, rest: !!SIM.rest, glide: !!SIM.glide, idle: !!SIM.idle } : null),   // CW1j
    freeIds: () => (SIM && SIM.mode === 'free' ? [...SIM.n.keys()] : []),
    freeNbrs: (id) => (SIM && SIM.mode === 'free' ? SIM.edges.filter((e) => e[0] === id || e[1] === id).map((e) => (e[0] === id ? e[1] : e[0])) : []),
    freeEdges: () => { if (!SIM || SIM.mode !== 'free' || !freeLines.visible) return null; const arr = freeLines.geometry.attributes.position.array, hw = D.size[0] / 2, hh = D.size[1] / 2;
      return SIM.edges.map(([ia, ib], i) => { const o = i * 6, a = V(ia), b = V(ib); if (Math.min(SIM.n.get(ia).born, SIM.n.get(ib).born) <= 0.02) return { dev: 0, end: 0, hidden: true };
        const p = toScreen(arr[o] + hw, hh - arr[o + 1], 0), q = toScreen(arr[o + 3] + hw, hh - arr[o + 4], 0), A = toScreen(a.x, a.y, 0), B = toScreen(b.x, b.y, 0);
        return { dev: 0, end: Math.max(Math.hypot(p[0] - A[0], p[1] - A[1]), Math.hypot(q[0] - B[0], q[1] - B[1])) }; }); },
    tendrilsShown: () => {                                // CW1h: tendrils drawn now, and how many have nothing attached
      const ud = dendLines.userData, h = hideAmt(), u = usedTendrils(), keep = ud.lines.geometry.attributes.aKeep.array, seen = new Map();
      for (let v = 0; v < ud.tags.length; v++) { const t = ud.tags[v]; if (t > 0) seen.set(t, Math.max(seen.get(t) || 0, 1 - h * (1 - keep[v]))); }
      let visible = 0, attached = 0, unattachedVisible = 0;
      seen.forEach((vis, t) => { const tt = TTAG[t], on = vis > 0.05, att = tt.node != null && u.has(tt.node + '|' + tt.i); if (on) visible++; if (on && att) attached++; if (on && !att) unattachedVisible++; });
      const pf = livePts ? livePts.geometry.attributes.aHid.array.reduce((m, v) => m + (v > 0.5 ? 1 : 0), 0) : 0, pshown = 1 - liveMat.uniforms.uLvHide.value;
      return { tendrils: seen.size, visible, attached, used: u.size, unattachedVisible: unattachedVisible + (pf && pshown > 0.05 && LV.uLvK.value > 0 && ST.view !== 'tree' ? 1 : 0), paintedFrillPoints: pf, paintedShown: +pshown.toFixed(3) };
    },
    floorShown: () => +(1 - hideAmt()).toFixed(3),
    branchBow: (id) => {                                  // CW1h: how far a bulb's branch (her painted axis) bows from its straight chord, as drawn now
      const i = LVB.findIndex((b) => b.node === id); if (i < 0 || !(LV.uLvK.value > 0)) return null;
      const C0 = LV.uLvC0.value, B0 = LV.uLvB0.value[i], R = LV.uLvR.value, dx = B0.x - C0.x, dy = B0.y - C0.y, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L, rb = LV.uLvBR.value[i];
      const pts = []; for (let k = 0; k <= 20; k++) { const d = R + 4 + (L - R - rb - 8) * k / 20; pts.push(liveJS(C0.x + ux * d, C0.y + uy * d)); }
      const a = pts[0], b = pts[pts.length - 1], cl = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      let bow = 0; pts.forEach((p) => { bow = Math.max(bow, Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) / cl); });
      return { ratio: +(bow / cl).toFixed(3), bow_px: +bow.toFixed(1), chord_px: +cl.toFixed(1) };
    },
    coreAnchor: () => { const q = SIM && SIM.n.get(D.core.node); return q ? { anchor: q.anchor, at: [q.x, q.y], D: [D.core.x, D.core.y], size: D.size } : null; },
    fastest: () => { if (!SIM) return null; let b = null; SIM.n.forEach((q, id) => { const v = Math.hypot(q.vx, q.vy); if (!b || v > b.v) b = { id, v, x: q.x, y: q.y, big: q.big, gold: q.gold, par: q.par, fly: q.fly }; }); return b; },
    node: (id) => { const q = SIM && SIM.n.get(id), p = P(id); return p ? { x: p.x, y: p.y, vx: q ? q.vx || 0 : 0, vy: q ? q.vy || 0 : 0 } : null; },
    sim: () => { let off = 0, moved = 0; if (SIM && ST.view === 'tree') SIM.n.forEach((q, id) => { const o = Math.hypot(q.x - POS[id].x, q.y - POS[id].y); off = Math.max(off, o); if (o > 2) moved++; });
      return { view: ST.view, freeK: ST.freeK, active: !!SIM, mode: SIM && SIM.mode, nodes: SIM ? SIM.n.size : 0, alpha: SIM && SIM.alpha, maxOff: off, moved,
        edges: SIM && SIM.edges ? SIM.edges.length : 0, idle: !!(SIM && SIM.idle), pin: SIM && SIM.pin ? SIM.pin.id : null }; },
    goldGap: () => { if (!SIM || SIM.mode !== 'free') return null; let min = 1e9, above = 0, n = 0;                // OB13 F8
      SIM.n.forEach((q) => { if (!q.gold) return; n++; min = Math.min(min, Math.hypot(q.x - D.core.x, q.y - D.core.y) - (q.big ? q.r : 0)); if (q.y < D.core.y) above++; });
      return { gold: n, minGap: min, above }; },

    freeBounds: () => { if (!SIM || SIM.mode !== 'free') return null; let b = [1e9, 1e9, -1e9, -1e9];
      SIM.n.forEach((q) => { const [x, y] = toScreen(q.x, q.y, q.z || 0); b = [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)]; }); return b; },
    // CW1b: where the free graph's nodes and strings are on screen (to measure the picture between them)
    freeGeom: () => { if (!SIM || SIM.mode !== 'free') return null; const at = (id) => { const q = V(id); return toScreen(q.x, q.y, q.z || 0); };
      return { nodes: [...SIM.n.keys()].map(at), edges: SIM.edges.map(([a, b]) => [...at(a), ...at(b)]), coreR: D.core.r * ST.s }; },
    coreHome: () => coreHome(),
    living: (on) => { ST.lvTest = !!on; },                // CW1c: show the living branches in the tree layout (the switch moment)
    pulses: (on) => { ST.pulsesOn = !!on; if (!on) { PULSES.length = 0; GLOW.clear(); } },
    pulseStats: () => ({ spawned: PST.spawned, arrived: PST.arrived, maxAt: PST.maxAt, now: PULSES.length, seconds: (performance.now() - PST.t0) / 1000 }),
    floor: (on) => { FL.on = !!on; if (!on) { FL.ring.length = FL.circ.length = FL.white.length = 0; } },   // CW1e
    floorStats: () => FL.st ? { seconds: (performance.now() - FL.st.t0) / 1000, ring: { ...FL.st.ring, now: FL.ring.length }, circuit: { ...FL.st.circuit, now: FL.circ.length }, white: { ...FL.st.white, now: FL.white.length },
      roads: { rings: FL.rings.length, lines: FL.edges.length, hop_lines: FL.hopEdges.length },
      heads: { circuit: FL.circ.map((q) => [q.e, q.d, q.trail.length, q.end ? 1 : 0, ...(q.trail[0] || [])]), ring: FL.ring.map((q) => flAt(q.rg, q.d0 + q.v * (performance.now() - q.t0) / 1000, true)) } } : null,
    floorReset: () => { if (FL.st) FL.st = flStats0(performance.now()); },
    pulseReset: () => { PST.spawned = PST.arrived = PST.maxAt = 0; PST.t0 = performance.now(); },
    rootStretch: () => { let worst = 0; PULSE_PATHS.filter((pa) => pa.root).forEach((pa) => {   // CW1d
      let L0 = 0, L1 = 0, prev = null; pa.pts.forEach((p, i) => { const q = liveJS(p[0], p[1]); if (i) { L0 += Math.hypot(p[0] - pa.pts[i - 1][0], p[1] - pa.pts[i - 1][1]); L1 += Math.hypot(q[0] - prev[0], q[1] - prev[1]); } prev = q; });
      worst = Math.max(worst, L1 / L0); }); return worst; },
    bulbOffsets: () => { const c = P(D.core.node) || D.core, hx = c.x - D.core.x, hy = c.y - D.core.y;   // CW1d: picture px from their tree place
      return Object.values(BULB).filter((b) => b.slot !== 'core').map((b) => { const p = P(b.node); return p ? Math.hypot(p.x - POS[b.node].x - hx, p.y - POS[b.node].y - hy) : 0; }); },
    livingInfo: () => ({ points: livePts ? livePts.geometry.attributes.position.count : 0, low: !!ST.low, k: LV.uLvK.value }),
    bare: (on) => { ST.testBare = !!on; if (!on && SIM && SIM.mode === 'free') freeLines.visible = true; },   // CW1b: hide the graph's own light for a measurement
  };
  if (window.CONNECTOME_DATA) start(window.CONNECTOME_DATA);
})();
