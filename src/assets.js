'use strict';
// ============================================================================
// ASSETS: real 3D models (CC0 Poly Haven, optimised with Blender) embedded in assets.pack.js.
// Everything falls back to the old procedural geometry when a model is missing.
// ============================================================================
const Assets = {
  defs: {}, fields: [], _cullT: 0,
  load() {
    const pack = window.ASSET_PACK; if (!pack || !PP.GLTFLoader) return Promise.resolve();
    const loader = new PP.GLTFLoader();
    const jobs = Object.keys(pack).map((name) => new Promise((res) => {
      try {
        const bin = atob(pack[name]), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
        loader.parse(u8.buffer, '', (gltf) => { try { this.defs[name] = this.prep(gltf.scene); } catch (e) { console.warn('asset', name, e); } res(); }, (e) => { console.warn('asset', name, e); res(); });
      } catch (e) { console.warn('asset', name, e); res(); }
    }));
    return Promise.all(jobs).then(() => { delete window.ASSET_PACK; });
  },
  // toy-plastic pass: glossier, less metallic, slightly more saturated (skips foliage, glass and lamps)
  plasticize(mat) {
    if (Settings.toy === false || !mat || !mat.isMeshStandardMaterial || mat._pl) return; mat._pl = 1;
    if (mat.alphaTest > 0 || mat.transparent || mat.side === T.DoubleSide || (mat.emissive && mat.emissive.getHex() > 0x111111)) return;
    mat.roughness = mat.roughnessMap ? Math.min(mat.roughness, 0.9) * 0.75 : Math.min(mat.roughness, 0.42); mat.metalness *= 0.45;
    if (!mat.map) { const o = {}; mat.color.getHSL(o); mat.color.setHSL(o.h, Math.min(1, o.s * 1.22 + (o.s > 0.08 ? 0.03 : 0)), Math.min(0.92, o.l * 1.04)); }
  },
  prep(scene) {
    scene.updateMatrixWorld(true); const parts = [], box = new T.Box3();
    scene.traverse((m) => {
      if (!m.isMesh) return; const geo = m.geometry.clone(); geo.applyMatrix4(m.matrixWorld); const mat = m.material;
      if (mat.alphaMap || (mat.map && mat.transparent)) { mat.transparent = false; mat.alphaTest = 0.45; mat.side = T.DoubleSide; mat.depthWrite = true; }
      mat.envMapIntensity = 0.8; Assets.plasticize(mat); geo.computeBoundingBox(); box.union(geo.boundingBox); parts.push({ geo, mat, name: m.name });
    });
    const size = new T.Vector3(); box.getSize(size); return { parts, size, box };
  },
  has(n) { return !!this.defs[n]; },
  tn(n) { return (Settings.toy !== false && this.has('toy_' + n)) ? 'toy_' + n : n; }, // brick-toy variant of a model when it exists and the style is on
  // one standalone copy (shared geometry/materials); h = target height in metres, s = uniform scale
  make(n, o = {}) {
    const d = this.defs[n]; if (!d) return null; const g = new T.Group(); const s = o.s || (o.h ? o.h / Math.max(d.size.y, 0.001) : 1);
    for (const p of d.parts) { const m = new T.Mesh(p.geo, p.mat); m.name = p.name; m.castShadow = o.shadow !== false; m.receiveShadow = true; g.add(m); }
    g.scale.setScalar(s); g.userData.size = d.size.clone().multiplyScalar(s); return g;
  },
  // many copies: instanced per 150 m cell so frustum + distance culling work
  field(n, o = {}) { const d = this.defs[n]; if (!d) return null; const f = { d, name: n, cells: new Map(), cell: o.cell || 150, shadow: !!o.shadow, built: null, range: o.range || 420, small: Math.max(d.size.x, d.size.y, d.size.z) < 2.6 }; f.add = (x, y, z, s = 1, ry = 0, tilt = 0) => { const k = Math.floor(x / f.cell) + ',' + Math.floor(z / f.cell); let c = f.cells.get(k); if (!c) f.cells.set(k, c = []); c.push(x, y, z, s, ry, tilt); }; return f; },
  build(f, parent) {
    const M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), P = new T.Vector3(), S = new T.Vector3(); f.built = [];
    const lodDef = this.defs[f.name + '_lod'] || null; // optional decimated copy (tools/blender_lod.py): instances beyond lodDist draw it instead of the full model
    for (const [k, arr] of f.cells) {
      const n = arr.length / 6, grp = new T.Group(); let cx = 0, cz = 0; const mats = lodDef ? new Float32Array(n * 16) : null, hi = [];
      for (const p of f.d.parts) {
        const im = new T.InstancedMesh(p.geo, p.mat, n); im.castShadow = f.shadow; im.receiveShadow = true;
        for (let i = 0; i < n; i++) { const o = i * 6; P.set(arr[o], arr[o + 1], arr[o + 2]); E.set(arr[o + 5], arr[o + 4], 0, 'YXZ'); Q.setFromEuler(E); S.setScalar(arr[o + 3]); M.compose(P, Q, S); im.setMatrixAt(i, M); if (mats && p === f.d.parts[0]) M.toArray(mats, i * 16); }
        im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); grp.add(im); hi.push(im);
      }
      if (lodDef) {
        const lo = []; for (const p of lodDef.parts) { const im = new T.InstancedMesh(p.geo, p.mat, n); im.castShadow = false; im.receiveShadow = true; im.count = 0; grp.add(im); lo.push(im); }
        grp.userData.lod = { arr, mats, hi, lo, n, cam: null };
      }
      for (let i = 0; i < n; i++) { cx += arr[i * 6]; cz += arr[i * 6 + 2]; } grp.userData.c = [cx / n, cz / n]; parent.add(grp); f.built.push(grp); this.fields.indexOf(f) < 0 && this.fields.push(f);
    }
  },
  // distance beyond which instances use the decimated model (metres from the camera)
  lodDist() { const q = Settings.quality; return (typeof Game !== 'undefined' && Game.perfLight) || q === 'low' ? 100 : q === 'medium' ? 135 : 165; },
  // split one cell's instances into near (full model) and far (LOD model) by distance to the camera; cheap (tens of instances), redone only after the camera moved a few metres
  lodSplit(g, cam, D) {
    const u = g.userData.lod, arr = u.arr, mats = u.mats, n = u.n, D2 = D * D; let nh = 0, nl = 0;
    for (let i = 0; i < n; i++) {
      const dx = arr[i * 6] - cam.x, dz = arr[i * 6 + 2] - cam.z, near = dx * dx + dz * dz < D2, m = mats.subarray(i * 16, i * 16 + 16);
      if (near) { for (const im of u.hi) im.instanceMatrix.array.set(m, nh * 16); nh++; } else { for (const im of u.lo) im.instanceMatrix.array.set(m, nl * 16); nl++; }
    }
    for (const im of u.hi) { im.count = nh; im.instanceMatrix.needsUpdate = true; im.boundingSphere = null; if (nh) im.computeBoundingSphere(); im.visible = nh > 0; }
    for (const im of u.lo) { im.count = nl; im.instanceMatrix.needsUpdate = true; im.boundingSphere = null; if (nl) im.computeBoundingSphere(); im.visible = nl > 0; }
    (u.cam || (u.cam = new T.Vector3())).copy(cam); u.D = D;
  },
  cull(cam, dt) {
    this._cullT -= dt; if (this._cullT > 0) return; this._cullT = 0.35; const rs = (typeof Game !== 'undefined' && Game.perfLight) || Settings.quality === 'low' ? 0.55 : Settings.quality === 'medium' ? 0.8 : 1;
    const LD = this.lodDist();
    for (const f of this.fields) for (const g of f.built) {
      const c = g.userData.c; g.visible = Math.hypot(c[0] - cam.x, c[1] - cam.z) < (rs < 1 && f.small ? Math.min(f.range * rs, 100) + f.cell * 0.5 : f.range * rs + f.cell);
      const u = g.userData.lod; if (u && g.visible && (!u.cam || u.D !== LD || Math.hypot(u.cam.x - cam.x, u.cam.z - cam.z) > 5)) this.lodSplit(g, cam, LD);
    }
  },
};
