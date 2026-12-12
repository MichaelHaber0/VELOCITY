'use strict';
// ============================================================================
// CITY KIT: roads, sidewalks, curbs and lane markings + building shells/trim + gable roofs, all modelled in Blender
// (tools/blender_city.py) and loaded from assets.pack.js. Everything falls back to the old procedural city when missing.
//  - roads: Blender tiles are draped on the terrain and merged into 480 m chunks (3 materials each)
//  - buildings: "9-slice" kits. Each vertex stores anchor fractions (COLOR_0) so cornices/plinths/fins keep real size at any
//    footprint; the vertex shader places vertices as  pos + a*(size - SREF).  The facade shader still paints windows/materials.
// ============================================================================
Object.assign(City, {
  kitRef: [30, 30, 30], _gl: [],
  kitOK() { return !this._noKit && ['bk_plain', 'bk_house', 'bk_mid_stone', 'bk_mid_brick', 'bk_tower_glass', 'bk_tower_slab', 'bk_ind_hall'].every((n) => Assets.has(n)); },
  archetype(b) {
    if (b.collide === false || b.h < 4 || b.w < 6 || b.d < 6) return 'plain';
    const k = b.kind, st = b.style;
    if (st === 3) return b.h < 17 ? 'house' : 'mid_brick';
    if (st === 2) return 'ind_hall';
    if (k === 0) return b.h >= 40 ? 'tower_glass' : b.h >= 18 ? 'mid_stone' : 'mid_brick';
    if (k === 1) return b.h >= 70 ? 'tower_slab' : 'mid_stone';
    if (k === 2) return 'mid_brick';
    if (k === 3) return b.h >= 28 ? 'tower_slab' : 'mid_brick';
    return 'house';
  },
  kitGeo(name) {
    const src = Assets.defs['bk_' + name].parts[0].geo, g = new T.BufferGeometry(), c = src.getAttribute('color'), a = new Float32Array(c.count * 4);
    for (let i = 0; i < c.count; i++) { a[i * 4] = c.getX(i); a[i * 4 + 1] = c.getY(i); a[i * 4 + 2] = c.getZ(i); a[i * 4 + 3] = c.itemSize > 3 ? c.getW(i) : 0; }
    g.setAttribute('position', src.getAttribute('position')); g.setAttribute('normal', src.getAttribute('normal')); g.setAttribute('aA', new T.BufferAttribute(a, 4)); g.setIndex(src.index); return g;
  },
  kitDeform(sh, mapUv) {
    sh.uniforms.uSref = { value: new T.Vector3(...this.kitRef) };
    sh.vertexShader = 'attribute vec3 iSz; attribute vec4 aA; uniform vec3 uSref;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed=position+vec3(aA.x-0.5,aA.y,aA.z-0.5)*(iSz-uSref);' + (mapUv ? '\n vMapUv=vec2(transformed.z*0.85,abs(transformed.x)*1.1+transformed.y*0.85);' : ''));
  },
  kitDepth() { const dm = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking }); dm.onBeforeCompile = (sh) => this.kitDeform(sh, false); dm.customProgramCacheKey = () => 'kitdepth'; return dm; },
  kitBuildings(vis) {
    this.kitMat = this.makeBuildingMaterial(true); this.kitMat.customProgramCacheKey = () => 'kitbld'; this.kitMeshes = []; const dm = this.kitDepth();
    // one instanced mesh per (archetype, 400 m cell) so the GPU work for buildings behind the camera / outside the shadow frustum is skipped
    const CELL = 400, groups = new Map(); for (const b of vis) { const k = this.archetype(b) + '|' + Math.floor(b.x / CELL) + '|' + Math.floor(b.z / CELL); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(b); }
    const m = new T.Matrix4(), q = new Q4(), p = new V3(), s = new V3(1, 1, 1);
    for (const [key, arr] of groups) {
      const k = key.split('|')[0];
      const n = arr.length, geo = this.kitGeo(k), sz = new Float32Array(n * 3), info = new Float32Array(n * 4), mesh = new T.InstancedMesh(geo, this.kitMat, n), bx = new T.Box3();
      arr.forEach((b, i) => { m.compose(p.set(b.x, b.y, b.z), q, s); mesh.setMatrixAt(i, m); mesh.setColorAt(i, new C3(b.color)); sz.set([b.w, b.h, b.d], i * 3); info.set([b.style, b.seed, b.ruinF, b.kind || 0], i * 4); bx.expandByPoint(p.set(b.x - b.w / 2 - 3, b.y - 3, b.z - b.d / 2 - 3)); bx.expandByPoint(p.set(b.x + b.w / 2 + 3, b.y + b.h + 14, b.z + b.d / 2 + 3)); });
      geo.setAttribute('iSz', new T.InstancedBufferAttribute(sz, 3)); geo.setAttribute('iInfo', new T.InstancedBufferAttribute(info, 4)); const win = new T.InstancedBufferAttribute(new Float32Array(n), 1); win.setUsage(T.DynamicDrawUsage); geo.setAttribute('iWin', win);
      arr.forEach((b, i) => { b._km = mesh; b._ki = i; });
      mesh.boundingSphere = bx.getBoundingSphere(new T.Sphere());  // the vertex shader stretches the unit kit to each building's size, so the default sphere would be wrong
      mesh.customDepthMaterial = dm; mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = true; mesh.name = 'kit_' + k; this.group.add(mesh); this.kitMeshes.push(mesh);
    }
  },
  // distance culling of building cells (on top of frustum culling); range shrinks with quality / performance lighting, and the fog is thickened to hide the cut
  kitDistCull(cp) { const q = Settings.quality, far = Game.perfLight ? 650 : q === 'low' ? 1000 : q === 'medium' ? 1500 : q === 'high' ? 2300 : 4000; for (const m of this.kitMeshes) { const s = m.boundingSphere; m.visible = !s || Math.hypot(s.center.x - cp.x, s.center.z - cp.z) - s.radius < far; } if (this.gableMesh) this.gableMesh.visible = true; },
  kitFail() { // shader unusable: go back to the plain instanced boxes
    if (!this.kitMat) return; for (const m of this.kitMeshes) this.group.remove(m); this.kitMat = null; this.kitMeshes = []; if (this.bmesh) this.group.add(this.bmesh); this.thaw && this.thaw();
  },
  // ---- gable roofs (houses) ----
  gable(x, y, z, sx, sy, sz, ry, color) { if (this.kitOK() && Assets.has('roof_gable')) this._gl.push([x, y, z, sx, sy, sz, ry, color]); else this.roofP.add(x, y, z, sx, sy, sz, ry, color); },
  kitRoofs() {
    const L = this._gl; if (!L.length) return; const d = Assets.defs.roof_gable, src = d.parts[0].geo, g = new T.BufferGeometry(), c = src.getAttribute('color'), a = new Float32Array(c.count * 4);
    for (let i = 0; i < c.count; i++) { a[i * 4] = c.getX(i); a[i * 4 + 1] = c.getY(i); a[i * 4 + 2] = c.getZ(i); }
    g.setAttribute('position', src.getAttribute('position')); g.setAttribute('normal', src.getAttribute('normal')); g.setAttribute('uv', src.getAttribute('uv')); g.setAttribute('aA', new T.BufferAttribute(a, 4)); g.setIndex(src.index);
    const n = L.length, sz = new Float32Array(n * 3); g.setAttribute('iSz', new T.InstancedBufferAttribute(sz, 3));
    const mat = new T.MeshStandardMaterial({ map: d.parts[0].mat.map || null, color: 0xffffff, roughness: 0.92, metalness: 0.02 }); mat.onBeforeCompile = (sh) => this.kitDeform(sh, true); mat.customProgramCacheKey = () => 'kitroof';
    const mesh = new T.InstancedMesh(g, mat, n), m = new T.Matrix4(), q = new Q4(), e = new T.Euler(), p = new V3(), s = new V3(1, 1, 1), col = new C3();
    L.forEach((r, i) => { e.set(0, r[6], 0); q.setFromEuler(e); m.compose(p.set(r[0], r[1], r[2]), q, s); mesh.setMatrixAt(i, m); mesh.setColorAt(i, col.set(r[7]).multiplyScalar(1.45)); sz.set([r[3], r[4], r[5]], i * 3); });
    mesh.customDepthMaterial = this.kitDepth(); mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false; this.gableMesh = mesh; this.group.add(mesh); this._gl = [];
  },
  // ---- roads ----
  rawWater(x, z) { if (x > RIVER.x0 && x < RIVER.x1) return true; if (x > 960 && z > 360) return true; if (z > 1200 && x > -120) return true; const dx = (x - LAKE.x) / LAKE.rx, dz = (z - LAKE.z) / LAKE.rz; return dx * dx + dz * dz < 1.6; },
  buildRoads() {
    if (!Assets.has('road_straight') || !Assets.has('road_cross')) return;
    const PR = PARK_RECT, CH = 480, chunks = new Map(), MN = ['asphalt', 'paver', 'concrete'];
    const parts = (n) => { const o = {}; for (const p of Assets.defs[n].parts) o[p.mat.name || p.name] = p; return o; };
    const SP = parts('road_straight'), CP = parts('road_cross'); const mats = {};
    for (const k of MN) { const sm = (SP[k] || CP[k]).mat; mats[k] = this.roadMat(sm, k); }
    const chunk = (cx, cz) => { const key = cx + ',' + cz; let c = chunks.get(key); if (!c) { c = {}; for (const k of MN) c[k] = { p: [], u: [], c: [], i: [] }; chunks.set(key, c); } return c; };
    const put = (cx, cz, mn, part, tf) => { // tf: local(x,z)->world(x,z)
      const geo = part.geo, pos = geo.getAttribute('position'), uv = geo.getAttribute('uv'), col = geo.getAttribute('color'), idx = geo.index, C = chunk(cx, cz)[mn], base = C.p.length / 3;
      for (let i = 0; i < pos.count; i++) { const w = tf(pos.getX(i), pos.getZ(i)); C.p.push(w[0], groundHeight(w[0], w[1]) + pos.getY(i), w[1]); C.u.push(uv.getX(i), uv.getY(i)); C.c.push(col ? col.getX(i) : 1, col ? col.getY(i) : 1, col ? col.getZ(i) : 1); }
      for (let i = 0; i < idx.count; i++) C.i.push(base + idx.getX(i));
    };
    const bad = (x, z) => this.rawWater(x, z) || (x > PR.x0 && x < PR.x1 && z > PR.z0 && z < PR.z1) || Math.abs(x) > 1470 || Math.abs(z) > 1470;
    let tiles = 0;
    for (let a = -12; a <= 12; a++) {
      for (let b = -12; b <= 11; b++) {
        const along = b * 120 + 12;
        // X road on grid line z = a*120
        { const zl = a * 120; let skip = false; for (const t of [0, 12, 24, 48, 72, 84, 96]) if (bad(along + t, zl)) { skip = true; break; }
          if (!skip) { const cx = Math.floor((along + 48) / CH), cz = Math.floor(zl / CH); for (const k of MN) if (SP[k]) put(cx, cz, k, SP[k], (x, z) => [along + x, zl + z]); tiles++; } }
        // Z road on grid line x = a*120 (local u->z, local z-> -x)
        { const xl = a * 120; let skip = false; for (const t of [0, 12, 24, 48, 72, 84, 96]) if (bad(xl, along + t)) { skip = true; break; }
          if (!skip) { const cx = Math.floor(xl / CH), cz = Math.floor((along + 48) / CH); for (const k of MN) if (SP[k]) put(cx, cz, k, SP[k], (x, z) => [xl - z, along + x]); tiles++; } }
      }
    }
    for (let i = -12; i <= 12; i++) for (let j = -12; j <= 12; j++) { const x = i * 120, z = j * 120; if (bad(x, z) || bad(x + 13, z + 13) || bad(x - 13, z - 13)) continue; const cx = Math.floor(x / CH), cz = Math.floor(z / CH); for (const k of MN) if (CP[k]) put(cx, cz, k, CP[k], (lx, lz) => [x + lx, z + lz]); tiles++; }
    const grp = new T.Group(); grp.name = 'roads'; let tris = 0;
    for (const [key, c] of chunks) for (const k of MN) {
      const o = c[k]; if (!o.i.length) continue; const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(o.p, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(o.u, 2)); g.setAttribute('color', new T.Float32BufferAttribute(o.c, 3));
      g.setIndex(o.i.length > 65535 || o.p.length / 3 > 65535 ? new T.Uint32BufferAttribute(o.i, 1) : new T.Uint16BufferAttribute(o.i, 1)); g.computeVertexNormals(); g.computeBoundingSphere(); g.computeBoundingBox();
      const m = new T.Mesh(g, mats[k]); m.receiveShadow = true; m.castShadow = false; m.name = 'road_' + k; grp.add(m); tris += o.i.length / 3;
    }
    this.group.add(grp); this.roadGroup = grp; this.roadStats = { tiles, tris, chunks: chunks.size };
  },
  roadMat(src, kind) {
    const m = new T.MeshStandardMaterial({ map: src.map || null, normalMap: src.normalMap || null, roughnessMap: src.roughnessMap || null, color: 0xffffff, roughness: kind === 'asphalt' ? 0.66 : 0.85, metalness: 0, vertexColors: true }); if (m.normalMap) m.normalScale.set(0.9, 0.9);
    if (m.map) { m.map.wrapS = m.map.wrapT = T.RepeatWrapping; m.map.anisotropy = 8; m.map.needsUpdate = true; }
    m.polygonOffset = true; m.polygonOffsetFactor = kind === 'asphalt' ? -1 : -2; m.polygonOffsetUnits = kind === 'asphalt' ? -1 : -3;
    m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, { uWet: UNI.uWet, uTint: UNI.uTint });
      sh.fragmentShader = 'uniform float uWet; uniform vec3 uTint;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb*=uTint*mix(1.,0.7,uWet);').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor=mix(roughnessFactor,roughnessFactor*0.4,uWet);'); };
    m.customProgramCacheKey = () => 'kitroad'; return m;
  },
  // ---- real window geometry (Blender win_module) for buildings near the camera; far buildings keep the shader windows ----
  winInit() {
    if (this._wi !== undefined || !Assets.has('win_module') || !this.kitMat) return; const d = Assets.defs.win_module, CAP = 9000; this._wi = null;
    const part = (nm) => d.parts.find((p) => (p.mat.name || p.name) === nm) || d.parts[nm === 'wglass' ? 1 : 0], mk = (p, glass) => {
      const src = p.geo, g = new T.BufferGeometry(), c = src.getAttribute('color'), a = new Float32Array(c.count * 4);
      for (let i = 0; i < c.count; i++) { a[i * 4] = c.getX(i); a[i * 4 + 1] = c.getY(i); a[i * 4 + 2] = c.getZ(i); }
      g.setAttribute('position', src.getAttribute('position')); g.setAttribute('normal', src.getAttribute('normal')); g.setAttribute('aA', new T.BufferAttribute(a, 4)); g.setIndex(src.index);
      g.setAttribute('iSz', new T.InstancedBufferAttribute(new Float32Array(CAP * 3), 3)); if (glass) g.setAttribute('iRnd', new T.InstancedBufferAttribute(new Float32Array(CAP * 2), 2));
      const m = new T.MeshStandardMaterial(glass ? { color: 0xffffff, roughness: 0.07, metalness: 0.65 } : { color: 0xffffff, roughness: 0.6, metalness: 0.25 });
      m.onBeforeCompile = (sh) => { this.kitDeform(sh, false); if (!glass) return; sh.uniforms.uNight = UNI.uNight;
        sh.vertexShader = 'attribute vec2 iRnd; varying vec2 vRnd;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vRnd=iRnd;');
        sh.fragmentShader = 'uniform float uNight; varying vec2 vRnd;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n float wl=step(vRnd.x,mix(0.04,0.5,uNight)*vRnd.y); totalEmissiveRadiance+=mix(vec3(1.0,0.74,0.4),vec3(0.62,0.82,1.0),step(0.75,fract(vRnd.x*9.1)))*wl*(0.25+0.75*uNight)*1.1;'); };
      m.customProgramCacheKey = () => glass ? 'kitwinG' : 'kitwinF'; const im = new T.InstancedMesh(g, m, CAP); im.count = 0; im.frustumCulled = false; im.castShadow = false; im.receiveShadow = true; im.name = glass ? 'win_glass' : 'win_frame'; this.group.add(im); return im;
    };
    this._wi = { f: mk(part('wframe'), false), g: mk(part('wglass'), true), cap: CAP, last: [1e9, 1e9], t: 0, on: new Set() };
  },
  winList(b) { // window placements for one building matching the shader's bay grid: [face, along, y, w, h, h1]
    const k = b.kind, st = b.style, glassK = k === 0, ind = st === 2, brickK = k === 2, stoneK = k === 1;
    const cw = glassK ? 2.4 : ind ? 6.5 : brickK ? 3.0 : stoneK ? 3.2 : 3.4, ch = glassK ? 3.7 : ind ? 5.5 : brickK ? 3.5 : stoneK ? 4.1 : 3.9;
    let x0 = glassK ? 0.04 : 0.2, x1 = glassK ? 0.96 : 0.8, y0 = glassK ? 0.2 : 0.25, y1 = glassK ? 0.93 : 0.8; if (ind) { x0 = 0.35; x1 = 0.65; y0 = 0.58; y1 = 0.82; }
    const ww = (x1 - x0) * cw, wh = (y1 - y0) * ch, arch = this.archetype(b), out = [], bh = (a, c) => { const v = Math.sin(a * 127.1 + c * 311.7) * 43758.5453; return v - Math.floor(v); };
    const fins = { mid_brick: [[-.5, -.25, 0, .25, .5], .8], tower_glass: [[-.5, -.25, 0, .25, .5], .6], tower_slab: [[-.5, -.17, .17, .5], 1.2], ind_hall: [[-.5, -.333, -.167, 0, .167, .333, .5], .6] }[arch];
    const bands = { tower_glass: [[.33, .7], [.66, .7]], mid_stone: [[.5, .45]], tower_slab: [[.5, .6]] }[arch] || [], cm = arch === 'mid_stone' ? 1.9 : 0.9, off = b.seed * 13.7;
    for (let f = 0; f < 4; f++) {
      const L = f < 2 ? b.w : b.d, uo = off + b.w * 0.5, c0 = Math.floor((-L / 2 + uo) / cw) - 1, c1 = Math.ceil((L / 2 + uo) / cw) + 1;
      for (let cu = c0; cu <= c1; cu++) {
        const xl = (cu + (x0 + x1) / 2) * cw - uo; if (Math.abs(xl) + ww / 2 > L / 2 - cm) continue;
        if (fins) { let hit = false; for (const fr of fins[0]) if (Math.abs(xl - fr * L) < fins[1] / 2 + ww / 2 + 0.1) { hit = true; break; } if (hit) continue; }
        for (let cv = 0; ; cv++) {
          const yb = (cv + y0) * ch, yt = (cv + y1) * ch; if (yt > b.h - 1.9) break; if (yb < 3.6) continue;
          let hit = false; for (const [fr, bw] of bands) if (Math.abs((yb + yt) / 2 - fr * b.h) < bw / 2 + wh / 2 + 0.1) { hit = true; break; } if (hit) continue;
          if (arch === 'ind_hall' && f === 0 && yb < 5) continue;
          out.push(f, xl, b.y + yb, ww, wh, bh(cu + cv * 0.37 + f, cv + b.seed * 7.3));
        }
      }
    }
    return out;
  },
  winTick(dt, cx, cz) {
    if (!this.kitMat) return; if (this._wi === undefined) this.winInit(); const W = this._wi; if (!W) return; W.t -= dt; if (W.t > 0) return; W.t = 0.5;
    if (Math.hypot(cx - W.last[0], cz - W.last[1]) < 20 && !this._winForce) return; this._winForce = false; W.last = [cx, cz]; const R = Game.perfLight ? 80 : 95;
    const near = this.blds.filter((b) => b._km && b.collide !== false && b.h > 7 && Math.abs(b.x - cx) < R + b.w && Math.abs(b.z - cz) < R + b.d).map((b) => [Math.hypot(b.x - cx, b.z - cz) - Math.max(b.w, b.d) * 0.5, b]).filter((q) => q[0] < R).sort((a, b) => a[0] - b[0]);
    const m = new T.Matrix4(), q = new Q4(), e = new T.Euler(), p = new V3(), s = new V3(1, 1, 1), col = new C3(), fsz = W.f.geometry.getAttribute('iSz'), gsz = W.g.geometry.getAttribute('iSz'), rnd = W.g.geometry.getAttribute('iRnd'), RY = [0, Math.PI, Math.PI / 2, -Math.PI / 2];
    const GT = [[0.05, 0.09, 0.13], [0.04, 0.11, 0.1], [0.1, 0.085, 0.07], [0.03, 0.04, 0.06]]; let n = 0; const on = new Set();
    for (const [, b] of near) {
      const L = this.winList(b); if (n + L.length / 6 > W.cap) continue; on.add(b);
      const fac = 0.45 + 0.55 * ((b.seed * 3.17) % 1), gt = GT[Math.floor(((b.seed * 5.7) % 1) * 4)], fc = col.set(b.color).multiplyScalar(0.5).clone();
      for (let i = 0; i < L.length; i += 6) {
        const f = L[i], xl = L[i + 1]; let wx, wz; if (f === 0) { wx = xl; wz = b.d / 2; } else if (f === 1) { wx = -xl; wz = -b.d / 2; } else if (f === 2) { wx = b.w / 2; wz = -xl; } else { wx = -b.w / 2; wz = xl; }
        e.set(0, RY[f], 0); q.setFromEuler(e); m.compose(p.set(b.x + wx, L[i + 2], b.z + wz), q, s); W.f.setMatrixAt(n, m); W.g.setMatrixAt(n, m); W.f.setColorAt(n, fc);
        W.g.setColorAt(n, col.setRGB(gt[0], gt[1], gt[2]).multiplyScalar(1 + (L[i + 5] * 7 % 1) * 1.6)); fsz.setXYZ(n, L[i + 3], L[i + 4], 1); gsz.setXYZ(n, L[i + 3], L[i + 4], 1); rnd.setXY(n, L[i + 5], fac); n++;
      }
    }
    for (const b of this.blds) { if (!b._km) continue; const want = on.has(b) ? 1 : 0, a = b._km.geometry.getAttribute('iWin'); if (a.array[b._ki] !== want) { a.array[b._ki] = want; a.needsUpdate = true; } }
    W.f.count = W.g.count = n; for (const o of [W.f, W.g]) { o.instanceMatrix.needsUpdate = true; if (o.instanceColor) o.instanceColor.needsUpdate = true; } fsz.needsUpdate = gsz.needsUpdate = rnd.needsUpdate = true; this.winCount = n;
  },
  // ---- the player's base: Blender-modelled warehouse exterior (replaces the old theater block building) ----
  buildWarehouse() {
    if (!this.whPos || !Assets.has('warehouse_ext')) return; const g = Assets.make('warehouse_ext', { shadow: true }); const x = this.whPos.x, z = this.whPos.z; g.position.set(x, groundHeight(x, z), z); this.group.add(g); this.whMesh = g;
  },
});
