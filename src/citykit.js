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
    const groups = new Map(); for (const b of vis) { const k = this.archetype(b); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(b); }
    const m = new T.Matrix4(), q = new Q4(), p = new V3(), s = new V3(1, 1, 1);
    for (const [k, arr] of groups) {
      const n = arr.length, geo = this.kitGeo(k), sz = new Float32Array(n * 3), info = new Float32Array(n * 4), mesh = new T.InstancedMesh(geo, this.kitMat, n);
      arr.forEach((b, i) => { m.compose(p.set(b.x, b.y, b.z), q, s); mesh.setMatrixAt(i, m); mesh.setColorAt(i, new C3(b.color)); sz.set([b.w, b.h, b.d], i * 3); info.set([b.style, b.seed, b.ruinF, b.kind || 0], i * 4); });
      geo.setAttribute('iSz', new T.InstancedBufferAttribute(sz, 3)); geo.setAttribute('iInfo', new T.InstancedBufferAttribute(info, 4));
      mesh.customDepthMaterial = dm; mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.name = 'kit_' + k; this.group.add(mesh); this.kitMeshes.push(mesh);
    }
  },
  kitFail() { // shader unusable: go back to the plain instanced boxes
    if (!this.kitMat) return; for (const m of this.kitMeshes) this.group.remove(m); this.kitMat = null; this.kitMeshes = []; if (this.bmesh) this.group.add(this.bmesh);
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
    const m = new T.MeshStandardMaterial({ map: src.map || null, color: 0xffffff, roughness: kind === 'asphalt' ? 0.66 : 0.85, metalness: 0, vertexColors: true });
    if (m.map) { m.map.wrapS = m.map.wrapT = T.RepeatWrapping; m.map.anisotropy = 8; m.map.needsUpdate = true; }
    m.polygonOffset = true; m.polygonOffsetFactor = kind === 'asphalt' ? -1 : -2; m.polygonOffsetUnits = kind === 'asphalt' ? -1 : -3;
    m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, { uWet: UNI.uWet, uTint: UNI.uTint });
      sh.fragmentShader = 'uniform float uWet; uniform vec3 uTint;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb*=uTint*mix(1.,0.7,uWet);').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor=mix(roughnessFactor,roughnessFactor*0.4,uWet);'); };
    m.customProgramCacheKey = () => 'kitroad'; return m;
  },
});
