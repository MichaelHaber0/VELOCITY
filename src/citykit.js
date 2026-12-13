'use strict';
// ============================================================================
// CITY KIT: roads, sidewalks, curbs and lane markings + building shells/trim + gable roofs, all modelled in Blender
// (tools/blender_city.py) and loaded from assets.pack.js. Everything falls back to the old procedural city when missing.
//  - roads: Blender tiles are draped on the terrain and merged into 480 m chunks (3 materials each)
//  - buildings: "9-slice" kits. Each vertex stores anchor fractions (COLOR_0) so cornices/plinths/fins keep real size at any
//    footprint; the vertex shader places vertices as  pos + a*(size - SREF).  The facade shader still paints windows/materials.
// ============================================================================
// The kit covers most of the ground plane. Use the same world-space materials for its three
// meshes and for terrain left uncovered by water, slopes, missing assets or park boundaries.
const STREET_SURFACE = /* glsl */ `
  varying vec3 vStreet;
  uniform float uToy, uWet, uRuin;
  uniform vec3 uTint;
  #ifdef STREET_GROUND
    uniform vec4 uParkRect, uLake;
    uniform sampler2D uBlockMap;
  #endif
  float streetNoise(vec2 p) {
    vec2 i=floor(p), f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(cityHash(i),cityHash(i+vec2(1,0)),f.x),
               mix(cityHash(i+vec2(0,1)),cityHash(i+vec2(1)),f.x),f.y);
  }
  float streetBox(vec2 p, vec2 halfSize) {
    vec2 d=abs(p)-halfSize;
    return max(d.x,d.y);
  }
  // Road-local coordinates follow the existing 96 m kit, rotated 90 degrees on north/south streets.
  // Signed distances let the ground fallback and the raised paint strips share their chipped edges.
  void streetPaint(vec2 road, vec2 p, float aa, float detail, inout vec3 base, inout float rough) {
    float x=road.x, y=abs(road.y);
    float yellow=abs(y-.22)-.06;
    float dash=max(abs(y-6.)-.07,abs(mod(x-21.,7.)-1.5)-1.5);
    dash=max(dash,abs(x-59.5)-38.5);
    float zebra=max(abs(abs(x-60.)-46.)-1.5, max(y-10.5,abs(mod(road.y+10.5,1.4)-.35)-.35));
    float stopLine=min(streetBox(road-vec2(16.55,5.75),vec2(.25,5.25)),
                       streetBox(road-vec2(103.45,-5.75),vec2(.25,5.25)));
    float white=min(min(abs(y-11.3)-.075,dash),min(zebra,stopLine));
    float sd=min(yellow,white);
    if(sd>aa) return;
    float chip=0., mottling=0.;
    if(detail>0. && sd>-.085) {
      float fleck=streetNoise(p*27.);
      mottling=detail*(fleck-.5);
      chip=detail*smoothstep(-.085,-.04,sd)*smoothstep(.54,.84,.64*streetNoise(p*7.)+.36*fleck);
    }
    float paint=cityFill(sd+chip*.062+mottling*.014,aa)*(1.-.65*chip);
    float width=min(.35,max(.07,-sd));
    paint*=min(1.,width/aa);
    vec3 ink=yellow<white ? vec3(.74,.393,.028) : vec3(.54,.55,.535);
    base=mix(base,ink*(.96+mottling*.12),paint);
    rough=mix(rough,.54,paint);
  }
  void streetIron(vec2 road, float aa, float lod, inout vec3 base, inout vec2 slope, inout float rough) {
    vec2 lid=road-(road.x<56. ? vec2(48.,-4.75) : vec2(63.45,-2.35));
    vec2 grate=vec2(mod(road.x-30.,24.)-12.,abs(road.y)-11.68);
    if(max(abs(lid.x),abs(lid.y))<.76) {
      float r=length(lid);
      vec2 axis=lid/max(.001,r);
      float rim=cityLine(r-.551,.043,aa), seat=cityLine(r-.492,.016,aa);
      vec2 ribs=abs(fract(vec2(lid.x+lid.y,lid.y-lid.x)*8.)-.5);
      float hatch=cityLine(min(ribs.x,ribs.y)/11.31,.009,aa)*cityFill(r-.408,aa);
      vec2 bolt=abs(lid);
      float stud=cityFill(min(length(bolt-vec2(.39)),length(vec2(max(bolt.x,bolt.y)-.551,min(bolt.x,bolt.y))))-.027,aa);
      float key=cityFill(streetBox(bolt-vec2(.29,0.),vec2(.024,.064))-.003,aa);
      float face=cityFill(r-.484,aa);
      float value=.009+.058*face+.05*hatch+.135*rim+.17*stud+.055*cityLine(r-.433,.012,aa);
      value*=1.-.82*max(seat,key);
      vec3 iron=vec3(.85,.94,1.)*value;
      base=mix(base,iron,lod*cityFill(r-.625,aa));
      slope+=lod*axis*(.55*cityLine(r-.59,.015,aa)-.5*cityLine(r-.518,.013,aa)+.4*cityLine(r-.47,.013,aa));
      rough=mix(rough,.34,lod*max(rim,face));
    } else if(abs(grate.x)<.67 && abs(grate.y)<.37) {
      float d=streetBox(grate,vec2(.54,.225));
      float rail=cityLine(d+.035,.018,aa);
      float groove=abs(mod(grate.x+.48,.12)-.06)-.033;
      float slots=cityFill(max(groove,abs(grate.y)-.157),aa)*cityFill(abs(grate.x)-.478,aa);
      float bolt=cityFill(length(abs(grate)-vec2(.5,.184))-.018,aa);
      vec3 iron=vec3(.088,.107,.124)*(1.+.78*rail+1.3*bolt-.97*slots);
      base=mix(base,mix(vec3(.009),iron,cityFill(d,aa)),lod*cityFill(d-.03,aa));
      slope.x+=lod*.36*cityLine(groove,.013,aa)*sign(mod(grate.x+.48,.12)-.06)*(1.-slots)*cityFill(d+.06,aa);
      rough=mix(rough,.38,lod*cityFill(d,aa));
    }
  }
  void streetAsphalt(vec2 road, vec2 p, bool junction, float aa, float lod, float fine,
                     out vec3 base, out vec2 slope, out float rough) {
    float x=road.x, y=abs(road.y);
    base=vec3(.041,.044,.051);
    rough=mix(.74,.565,uToy);
    slope=vec2(0.);
    if(!junction) {
      float lane=abs(mod(y,6.)-3.);
      float tyre=(1.-smoothstep(.08,.65,abs(lane-.88)))*smoothstep(12.,19.,min(x,120.-x))*(1.-smoothstep(.24,.8,aa));
      base*=1.-.177*tyre-.24*smoothstep(11.42,12.,y);
      rough-=.078*tyre;
    }
    if(lod>0.) {
      if(uMaterialDetail>.5) {
        float aggregate=(cityHash(floor(p*64.))-.5)*(1.-smoothstep(.01,.024,aa));
        base*=1.+.108*aggregate*fine+.115*lod*(streetNoise(p*2.45)-.5);
        rough+=.065*aggregate*fine;
      }
      if(!junction) {
        // A sealed joint between pours and a sparse, branching fracture. No stain overlay.
        float wander=uMaterialDetail>.5 ? streetNoise(vec2(x*1.7,floor(y/6.)))-.5 : 0.;
        float tar=abs(y-5.53-.058*wander-.052*sin(.63*x));
        float transverse=abs(x-57.6-.09*wander-.17*sin(road.y*1.31));
        float seal=max(cityLine(tar,.022,aa),.68*cityLine(transverse,.018,aa));
        base+=vec3(.008)*lod*cityLine(transverse-.031,.014,aa);
        float across=x-49.2-.32*(road.y+4.);
        float crack=0.;
        if(uMaterialDetail>.5 && abs(across)<1.5) {
          across-=.57*(streetNoise(vec2(road.y*1.8,5.2))-.5);
          across+=.105*(streetNoise(vec2(road.y*15.,4.))-.5);
          float fork=abs(across+.62*(road.y+5.))+.034*abs(road.y+4.64);
          crack=cityLine(min(abs(across),fork),.014,aa)*(1.-smoothstep(1.3,2.4,abs(road.y+4.8)));
        }
        base*=1.-lod*max(.53*seal,.75*crack);
        rough-=lod*.135*seal;
        streetIron(road,aa,lod,base,slope,rough);
      }
    }
  }
  void streetPaver(vec2 road, vec2 across, float aa, float lod,
                   out vec3 base, out vec2 slope, out float rough, out float studs) {
    float ledge=min(across.x,across.y)-12.;
    float curb=cityFill(ledge-.20,aa);
    float border=cityFill(ledge-.6,aa);
    base=mix(vec3(.255,.26,.28),vec3(.15,.176,.20),border);
    base=mix(base,vec3(.425,.43,.414),curb);
    slope=vec2(0.);
    rough=mix(.8,.45,uToy);
    studs=1.-border;
    if(lod<=0.) return;
    vec2 q=vec2(road.x,ledge);
    vec2 size=ledge<.6?vec2(1.5,.2):vec2(1.5,1.);
    if(ledge<.6) { size.y=ledge<.2?.2:.4; q.y-=ledge<.2?0.:.2; }
    else { q.y-=.6; q.x+=.5*mod(floor(q.y),2.); }
    vec3 joint=cityJoint(q,size,.04,aa);
    float seam=cityLine(joint.z,.012,aa);
    float shade=cityHash(floor(q/size)+11.)-.5;
    base*=1.+lod*(.115*shade-.58*seam+.09*(joint.x-joint.y));
    vec2 n=joint.xy*.55;
    n.y-=1.1*(1.-smoothstep(0.,.052+aa,ledge));
    base+=vec3(.122)*cityLine(ledge-.031,.019,aa)*lod;
    n.y*=sign(road.y);
    slope=lod*(across.x<across.y ? vec2(-n.y,n.x) : n);
  }
`;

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
    for (const k of MN) mats[k] = this.roadMat(k);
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
  // Keep the kit's raised markings and kerbs. Their vertex colours distinguish the two.
  // Bypass the baked repair masks and grain in all three old map sets.
  roadMat(kind) {
    const m = new T.MeshStandardMaterial({ color: 0xffffff, vertexColors: kind === 'concrete' });
    m.polygonOffset = true;
    m.polygonOffsetFactor = kind === 'asphalt' ? -1 : -2;
    m.polygonOffsetUnits = kind === 'asphalt' ? -1 : -3;
    m.onBeforeCompile = sh => this.streetShader(sh, kind);
    m.customProgramCacheKey = () => 'street-' + kind;
    return m;
  },
  streetShader(sh, kind) {
    Object.assign(sh.uniforms, { uToy: UNI.uToy, uTint: UNI.uTint, uWet: UNI.uWet, uRuin: UNI.uRuin,
      uMaterialDetail: UNI.uMaterialDetail, uBlockMap: UNI.uBlockMap, uParkRect: UNI.uParkRect, uLake: UNI.uLake });
    sh.vertexShader = 'varying vec3 vStreet;\n' + sh.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n vStreet=(modelMatrix*vec4(transformed,1.)).xyz;');
    sh.fragmentShader = '#define STREET_' + kind.toUpperCase() + '\n' + CITY_SURFACE + STREET_SURFACE
      + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        vec2 streetSlope=vec2(0.);
        float streetRough=.6;
        {
          vec2 p=vStreet.xz, grid=mod(p,120.), centre=mod(p+60.,120.)-60.;
          vec2 across=abs(centre);
          bool north=across.x<across.y;
          vec2 road=north ? vec2(grid.y,-centre.x) : vec2(grid.x,centre.y);
          vec2 pixel=fwidth(p);
          float footprint=max(pixel.x,pixel.y);
          float aa=max(.001,.5*footprint);
          vec3 eye=cameraPosition-vStreet;
          float dist=length(eye);
          float range=mix(.52,1.,uMaterialDetail);
          float lod=(1.-smoothstep(34.*range,84.*range,dist))*(1.-smoothstep(.085,.26,footprint));
          float fine=uMaterialDetail*(1.-smoothstep(10.,28.,dist))*(1.-smoothstep(.008,.045,footprint));
          vec3 base=vec3(.041,.044,.051);
          float studs=0., pitch=.5, puddle=0.;
          vec2 studUV=p;
          bool junction=max(across.x,across.y)<12.;
          bool isRoad=min(across.x,across.y)<12.;
          bool sidewalk=false;
          #ifdef STREET_GROUND
            bool park=all(greaterThan(p,uParkRect.xy)) && all(lessThan(p,uParkRect.zw));
            isRoad=isRoad && !park;
            sidewalk=!park && !isRoad && min(across.x,across.y)<15.6;
            if(!isRoad && !sidewalk) {
              vec2 block=floor(p/120.)+12.;
              vec4 district=texture2D(uBlockMap,(block+.5)/32.);
              bool lawn=park || district.a>.5;
              bool plaza=all(equal(block,vec2(12.)));
              // Retain the original hash and thresholds so painted car parks stay on their blocks.
              float variant=fract(sin(dot(block*1.37+4.1,vec2(127.1,311.7)))*43758.5453);
              bool parking=!plaza && !lawn && variant>=.38 && variant<.7;
              pitch=(lawn || plaza) ? .5 : .8;
              studs=uToy;
              streetRough=mix(.82,.475,uToy);
              vec2 plate=vec2(4.);
              if(lawn) {
                base=vec3(.05,.184,.044);
                streetRough+=.065;
                if(park) {
                  vec2 path=abs(p.yx-vec2(-780.,-60.)-vec2(170.,190.)*sin(p*vec2(.012,.011)))-2.4;
                  float ring=abs(length(p-vec2(-60.,-780.))-165.)-2.2;
                  float d=min(min(path.x,path.y),ring);
                  float shore=length((p-uLake.xy)/uLake.zw);
                  float sand=(1.-smoothstep(1.0,1.25,shore))*smoothstep(.9,1.,shore);
                  base=mix(base,vec3(.48,.39,.25),sand);
                  base=mix(base,vec3(.51,.445,.33),cityFill(d,aa));
                  float edging=cityLine(d,.19,aa);
                  base=mix(base,vec3(.235,.155,.088),edging);
                  studs*=1.-max(edging,cityFill(d,aa));
                  if(d<0.) plate=vec2(1.5,.75);
                }
              } else if(parking) {
                base=vec3(.063,.073,.096);
                // Four studs per bay keep the paint in the gap between rows.
                plate=vec2(3.2,4.);
                float stripe=cityLine(mod(p.x+1.6,3.2)-1.6,.073,aa)*cityFill(abs(mod(p.y,22.)-5.)-5.,aa);
                base=mix(base,vec3(.46),stripe);
                studs*=1.-stripe;
              } else {
                base=plaza ? vec3(.26,.237,.206) : mix(vec3(.22,.205,.19),district.rgb,.48);
                if(!plaza && variant>=.7) { base*=vec3(1.1,.97,.83); plate=vec2(2.4,1.6); }
              }
              if(lod>0.) {
                vec2 q=p;
                if(plate.x<3.) q.x+=pitch*mod(floor(q.y/plate.y),2.);
                vec3 seam=cityJoint(q,plate,.04,aa);
                float tint=cityHash(floor(q/plate))-.5;
                float joint=cityLine(seam.z,.016,aa);
                base*=1.+lod*(tint*(lawn?.135:.085)-joint*.49+.085*(seam.x-seam.y));
                streetSlope=seam.xy*(.6*lod);
                if(lawn && uMaterialDetail>.5) base*=1.+lod*.15*(streetNoise(p*.49)-.5);
              }
            }
          #elif defined(STREET_PAVER)
            sidewalk=true;
          #endif
          #if defined(STREET_ASPHALT) || defined(STREET_GROUND)
            if(isRoad) {
              streetAsphalt(road,p,junction,aa,lod,fine,base,streetSlope,streetRough);
              #ifdef STREET_GROUND
                if(!junction) streetPaint(road,p,aa,fine,base,streetRough);
              #endif
              if(uWet>.01 && lod>0.) puddle=lod*smoothstep(.4,.75,streetNoise(p*.205));
            }
          #endif
          #ifdef STREET_CONCRETE
            if(vColor.r>.81) {
              base=vec3(.041,.044,.051);
              streetPaint(road,p,aa,fine,base,streetRough);
            } else {
              sidewalk=true;
            }
          #endif
          if(sidewalk) {
            streetPaver(road,across,aa,lod,base,streetSlope,streetRough,studs);
            studUV=north ? vec2(p.x+sign(road.y)*.6,p.y) : vec2(p.x,p.y-sign(road.y)*.6);
            #ifdef STREET_CONCRETE
              studs=0.;
              if(vColor.r<.75) { base*=.5; streetSlope=vec2(0.); }
            #endif
          }
          if(studs>0. && uToy>.5 && lod>0.)
            cityStud(studUV,eye,pitch,footprint,studs*lod,base,streetSlope,streetRough);
          base*=mix(1.,.77-.22*puddle,uWet);
          streetRough=mix(streetRough,mix(.225,.065,puddle),uWet);
          diffuseColor.rgb=mix(base,vec3(dot(base,vec3(.333)))*vec3(.8,.55,.5),uRuin*.8)*uTint;
        }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor=streetRough;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal=normalize(normal+mat3(viewMatrix)*vec3(streetSlope.x,0.,streetSlope.y));`);
  },
  // ---- real window geometry (Blender win_module) for buildings near the camera; far buildings keep the shader windows ----
  winInit() {
    if (this._wi !== undefined || !Assets.has('win_module') || !this.kitMat) return; const d = Assets.defs.win_module, CAP = 9000; this._wi = null;
    const part = (nm) => d.parts.find((p) => (p.mat.name || p.name) === nm) || d.parts[nm === 'wglass' ? 1 : 0], mk = (p, glass) => {
      const src = p.geo, g = new T.BufferGeometry(), c = src.getAttribute('color'), a = new Float32Array(c.count * 4);
      for (let i = 0; i < c.count; i++) { a[i * 4] = c.getX(i); a[i * 4 + 1] = c.getY(i); a[i * 4 + 2] = c.getZ(i); }
      g.setAttribute('position', src.getAttribute('position')); g.setAttribute('normal', src.getAttribute('normal')); g.setAttribute('aA', new T.BufferAttribute(a, 4)); g.setIndex(src.index);
      g.setAttribute('iSz', new T.InstancedBufferAttribute(new Float32Array(CAP * 3), 3)); if (glass) g.setAttribute('iRnd', new T.InstancedBufferAttribute(new Float32Array(CAP * 2), 2));
      const m = new T.MeshStandardMaterial({ color: 0xffffff, roughness: glass ? .128 : .34, metalness: glass ? .51 : .21 });
      m.onBeforeCompile = sh => {
        this.kitDeform(sh, false);
        sh.uniforms.uMaterialDetail = UNI.uMaterialDetail;
        sh.uniforms.uNight = UNI.uNight;
        sh.uniforms.uTint = UNI.uTint;
        sh.uniforms.uWet = UNI.uWet;
        const varyings = 'varying vec4 vPane; varying vec3 vSight;\n';
        sh.vertexShader = varyings + (glass ? 'attribute vec2 iRnd; flat varying vec2 vRnd;\n' : '')
          + sh.vertexShader.replace('#include <project_vertex>', `
            vPane=vec4(transformed.x+.5*iSz.x, transformed.y, iSz.xy);
            vec3 eye=cameraPosition-(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;
            vSight=vec3(dot(eye,instanceMatrix[0].xyz),eye.y,dot(eye,instanceMatrix[2].xyz));
            ${glass ? 'vRnd=iRnd;' : ''}
            #include <project_vertex>`);
        const pane = `
          float transmission;
          vec2 uv=vPane.xy/vPane.zw;
          diffuseColor.rgb=cityPane(diffuseColor.rgb,uv,vSight,vRnd.x,px/min(vPane.z,vPane.w),detail,transmission);
          float on=step(vRnd.x,mix(.04,.5,uNight)*vRnd.y);
          totalEmissiveRadiance+=cityLamp(vRnd.x)*on*transmission*(.25+.83*uNight);`;
        const frame = `
          vec2 edges=min(vPane.xy,vPane.zw-vPane.xy);
          float rim=min(edges.x,edges.y);
          vec2 centre=abs(vPane.xy-.5*vPane.zw);
          float bead=max(cityLine(rim-.016,.012,px*.5),cityLine(min(centre.x,centre.y)-.02,.008,px*.5));
          float sill=cityLine(vPane.y-.018,.015,px*.5);
          diffuseColor.rgb+=vec3(.11,.117,.12)*detail*max(bead,sill);
          diffuseColor.rgb*=1.-detail*.28*cityLine(rim-.076,.017,px*.5);`;
        sh.fragmentShader = CITY_SURFACE + varyings + 'uniform float uWet; uniform vec3 uTint;\n'
          + (glass ? CITY_GLASS + 'flat varying vec2 vRnd;\n' : '')
          + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
            vec2 pixel=fwidth(vPane.xy);
            float px=max(.001,max(pixel.x,pixel.y));
            float range=mix(.52,1.,uMaterialDetail);
            float detail=(1.-smoothstep(42.*range,108.*range,length(vViewPosition)))*(1.-smoothstep(.09,.31,px));
            ${glass ? pane : frame}
            diffuseColor.rgb*=uTint;`)
            .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor*=1.-.32*uWet;');
      };
      m.customProgramCacheKey = () => glass ? 'kitwinG' : 'kitwinF'; const im = new T.InstancedMesh(g, m, CAP); im.count = 0; im.frustumCulled = false; im.castShadow = false; im.receiveShadow = true; im.name = glass ? 'win_glass' : 'win_frame'; this.group.add(im); return im;
    };
    this._wi = { f: mk(part('wframe'), false), g: mk(part('wglass'), true), cap: CAP, last: [1e9, 1e9], t: 0, on: new Set() };
  },
  winList(b) { // window placements for one building matching the shader's bay grid: [face, along, y, w, h, h1]
    const k = b.kind, st = b.style, glassK = k === 0, ind = st === 2, brickK = k === 2, stoneK = k === 1;
    const cw = glassK ? 2.4 : ind ? 6.5 : brickK ? 3.0 : stoneK ? 3.2 : 3.4, ch = glassK ? 3.7 : ind ? 5.5 : brickK ? 3.5 : stoneK ? 4.1 : 3.9;
    let x0 = glassK ? 0.04 : 0.2, x1 = glassK ? 0.96 : 0.8, y0 = glassK ? 0.2 : 0.25, y1 = glassK ? 0.93 : 0.8; if (ind) { x0 = 0.35; x1 = 0.65; y0 = 0.58; y1 = 0.82; }
    const ww = (x1 - x0) * cw, wh = (y1 - y0) * ch, arch = this.archetype(b), out = [];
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
          // Match the integer room hash used by the facade at the window LOD boundary.
          const room = ((cu * 37 + cv * 113 + f * 41 + Math.floor(b.seed * 73)) % 257 + 257) % 257;
          out.push(f, xl, b.y + yb, ww, wh, (room * room * 13 + room * 17) % 257 / 257);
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
      const fac = 0.45 + 0.55 * ((b.seed * 3.17) % 1), gt = GT[Math.floor(((b.seed * 5.7) % 1) * 4)], fc = col.set(b.color).multiplyScalar(.17).addScalar(.026).clone();
      for (let i = 0; i < L.length; i += 6) {
        const f = L[i], xl = L[i + 1]; let wx, wz; if (f === 0) { wx = xl; wz = b.d / 2; } else if (f === 1) { wx = -xl; wz = -b.d / 2; } else if (f === 2) { wx = b.w / 2; wz = -xl; } else { wx = -b.w / 2; wz = xl; }
        e.set(0, RY[f], 0); q.setFromEuler(e); m.compose(p.set(b.x + wx, L[i + 2], b.z + wz), q, s); W.f.setMatrixAt(n, m); W.g.setMatrixAt(n, m); W.f.setColorAt(n, fc);
        W.g.setColorAt(n, col.setRGB(gt[0], gt[1], gt[2])); fsz.setXYZ(n, L[i + 3], L[i + 4], 1); gsz.setXYZ(n, L[i + 3], L[i + 4], 1); rnd.setXY(n, L[i + 5], fac); n++;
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

// District props share a small mould library and the same distance culling as
// Assets.field. All transforms and printed surfaces are baked before City.freeze.
class DistrictKit {
  constructor(parent, indoors = false) {
    this.parent = parent;
    this.indoors = indoors;
    this.tiles = new Map();
    this.at(0, 0, 0);
    if (!DistrictKit.parts) {
      const abs = new T.MeshStandardMaterial({ roughness: 0.32, metalness: 0.08 });
      const trim = new T.MeshStandardMaterial({ roughness: 0.29, metalness: 0.57 });
      const lit = new T.MeshBasicMaterial({ toneMapped: false });
      const shade = canvasTex(64, 64, (g) => {
        const grad = g.createRadialGradient(32, 32, 3, 32, 32, 32);
        grad.addColorStop(0, '#1813279e'); grad.addColorStop(0.6, '#18132760'); grad.addColorStop(1, '#18132700');
        g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
      });
      const block = new T.BoxGeometry(), plate = new T.PlaneGeometry(), mould = DistrictKit.mould();
      DistrictKit.parts = {
        block: [block, abs], brick: [mould, abs], metal: [mould, trim], glow: [block, lit],
        mark: [block, new T.MeshStandardMaterial({ roughness: 0.95 })],
        round: [new T.CylinderGeometry(1, 1, 1, 12), abs], disc: [new T.CylinderGeometry(1, 1, 1, 32), abs],
        tube: [new T.CylinderGeometry(1, 1, 1, 10), trim], lens: [new T.CylinderGeometry(1, 1, 1, 12), lit],
        shade: [plate, new T.MeshBasicMaterial({ map: shade, transparent: true, depthWrite: false })],
        hoop: [new T.TorusGeometry(1, 0.105, 6, 24), abs],
      };
    }
  }
  // Six inset faces, twelve bevels and eight cut corners. A flat face retains
  // a clean reflection, even when one axis is scaled down to plate thickness.
  static mould() {
    const v = [], face = (...pts) => {
      const a = new V3(...pts[0]), b = new V3(...pts[1]), c = new V3(...pts[2]);
      if (b.sub(a).cross(c.sub(a)).dot(a) < 0) pts.reverse();
      for (let i = 2; i < pts.length; i++) v.push(...pts[0], ...pts[i - 1], ...pts[i]);
    };
    const tip = (x, y, z, axis) => [x, y, z].map((n, i) => n * (i === axis ? 0.5 : 0.445));
    const signs = [-1, 1];
    for (let k = 0; k < 3; k++) for (const s of signs) {
      const u = (k + 1) % 3, w = (k + 2) % 3, p = (a, b, axis = k) => {
        const xyz = []; xyz[k] = s; xyz[u] = a; xyz[w] = b;
        return tip(...xyz, axis);
      };
      face(p(1, 1), p(1, -1), p(-1, -1), p(-1, 1));
      for (const t of signs) face(p(t, 1), p(t, -1), p(t, -1, u), p(t, 1, u));
    }
    for (const x of signs) for (const y of signs) for (const z of signs) face(...[0, 1, 2].map(k => tip(x, y, z, k)));
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(v, 3)); g.computeVertexNormals();
    return g;
  }
  at(x, y, z, angle = 0, far = false) {
    this.x = x; this.y = y; this.z = z; this.a = angle; this.c = Math.cos(angle); this.s = Math.sin(angle);
    this.far = far;
    const cell = far ? 240 : 96, cx = Math.floor((x + 20) / cell), cz = Math.floor((z + 20) / cell);
    const key = this.indoors ? 'room' : [cell, cx, cz].join('/');
    if (!this.tiles.has(key)) this.tiles.set(key, { cell, far, center: [(cx + 0.5) * cell - 20, (cz + 0.5) * cell - 20], types: new Map() });
    this.tile = this.tiles.get(key);
    return this;
  }
  pos(x, y, z) { return new V3(this.x + x * this.c + z * this.s, this.y + y, this.z - x * this.s + z * this.c); }
  piece(type, x, y, z, w, h, d, color, ry = 0, rx = 0, rz = 0) {
    const types = this.tile.types;
    if (!types.has(type)) types.set(type, []);
    const q = new Q4().setFromEuler(new T.Euler(rx, ry + this.a, rz, 'YXZ'));
    types.get(type).push(new T.Matrix4().compose(this.pos(x, y, z), q, new V3(w, h, d)), color);
  }
  // y is the bottom of a brick or a round plate. Angled pieces use their centre.
  box(x, y, z, w, h, d, color, type = 'block', ry = 0) { this.piece(type, x, y + h / 2, z, w, h, d, color, ry); }
  round(x, y, z, r, h, color, type = 'round') { this.piece(type, x, y + h / 2, z, r, h, r, color); }
  stud(x, y, z, r, color) { this.round(x, y, z, r, r * 0.56, color); }
  shadow(x, y, z, w, d) { this.piece('shade', x, y + 0.012, z, w, d, 1, 0xffffff, 0, -Math.PI / 2); }
  bar(x, y, z, X, Y, Z, r, color, type = 'tube') {
    const dx = X - x, dz = Z - z;
    this.piece(type, (x + X) / 2, (y + Y) / 2, (z + Z) / 2, r, Math.hypot(dx, Y - y, dz), r, color,
      Math.atan2(dx, dz), Math.atan2(Math.hypot(dx, dz), Y - y));
  }
  // A single print is reusable on several physical panels or signs.
  print(id, x, y, z, w, h, draw, ry = 0, rx = 0, size = [512, 128]) {
    const key = 'print/' + id;
    if (!DistrictKit.parts[key]) {
      const map = canvasTex(size[0], size[1], draw);
      DistrictKit.parts[key] = [new T.PlaneGeometry(), new T.MeshBasicMaterial({ map, toneMapped: false })];
    }
    this.piece(key, x, y, z, w, h, 1, 0xffffff, ry, rx);
  }
  sign(text, x, y, z, w, h, bg, fg = '#fff1c0', ry = 0) {
    this.print([text, bg, fg].join('/'), x, y, z, w, h, (g, W, H) => {
      g.fillStyle = bg; g.fillRect(0, 0, W, H); g.strokeStyle = fg; g.lineWidth = 3;
      g.strokeRect(8, 8, W - 16, H - 16); g.fillStyle = fg;
      g.font = '900 76px Arial,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(text, W / 2, H * 0.53, W * 0.87);
    }, ry);
  }
  solid(x, y, z, w, h, d, kind = 'furniture') {
    const p = this.pos(x, y, z), c = Math.abs(this.c), s = Math.abs(this.s);
    return Col.box(p.x, p.z, w * c + d * s, d * c + w * s, p.y, p.y + h, { kind });
  }
  finish() {
    const near = { cell: 96, range: 82, small: true, built: [] };
    const far = { cell: 240, range: 660, small: false, built: [] };
    const tint = new C3();
    for (const tile of this.tiles.values()) {
      const group = new T.Group(); group.name = 'District props'; group.userData.c = tile.center;
      for (const [type, data] of tile.types) {
        const [geo, mat] = DistrictKit.parts[type], n = data.length / 2;
        const m = new T.InstancedMesh(geo, mat, n);
        for (let i = 0; i < n; i++) { m.setMatrixAt(i, data[2 * i]); m.setColorAt(i, tint.set(data[2 * i + 1])); }
        m.name = type; m.receiveShadow = !!mat.isMeshStandardMaterial;
        m.computeBoundingSphere(); group.add(m);
      }
      this.parent.add(group);
      if (!this.indoors) (tile.far ? far : near).built.push(group);
    }
    if (!this.indoors) Assets.fields.push(near, far);
    this.tiles.clear();
  }
}

Object.assign(City, {
  // A pair of waiting passengers, customers or friends is part of the regular
  // pedestrian budget. Points are only occupied if there is room for a figure.
  gathering(k, x, z, angle = 0) {
    for (const s of [-1, 1]) {
      const p = k.pos(x + s * 0.83 * Math.cos(angle), 0, z - s * 0.83 * Math.sin(angle));
      if (!waterAt(p.x, p.z) && !this.blocked(p.x, p.z, 0.45)) {
        this.meetups.push({ pos: p, yaw: k.a + angle + s * 1.28, mode: s > 0 ? 'talk' : 'idle' });
      }
    }
  },
  flowerBox(k, x, z, w = 3, paint = 0xf1d59f) {
    k.shadow(x, 0, z, w * 1.6, 2.4);
    k.box(x, 0, z, w - 0.18, 0.56, 1.05, 0x233943, 'brick');
    k.box(x, 0.12, z, w, 0.36, 1.14, paint, 'brick');
    k.box(x, 0.53, z, w + 0.09, 0.13, 1.2, 0xeddec3, 'brick');
    k.box(x, 0.66, z, w - 0.21, 0.17, 0.92, 0x236048, 'brick');
    for (let i = 0; i < w * 2; i++) {
      const px = x + 0.27 + i * 0.49 - w / 2, pz = z + (i % 2 ? -0.22 : 0.19), y = 0.87 + (i % 3) * 0.07;
      k.round(px, 0.79, pz, 0.26, y - 0.75, i % 2 ? 0x639732 : 0x2a8553);
      k.round(px, y, pz, 0.18, 0.12, [0xffc331, 0xf74852, 0xffebe2, 0xe55288][i % 4]);
      k.stud(px, y + 0.12, pz, 0.078, 0xffcd35);
    }
    k.solid(x, 0, z, w, 0.73, 1.1);
  },
  streetBench(k, x, z) {
    k.shadow(x, 0, z, 3.8, 1.6);
    for (const s of [-1, 1]) {
      k.box(x + s * 0.91, 0, z, 0.16, 0.51, 0.67, 0x253a46, 'metal');
      k.box(x + s * 0.91, 0.4, z - 0.24, 0.14, 0.74, 0.15, 0x253a46, 'metal');
    }
    for (let i = -1; i <= 1; i++) {
      k.box(x, 0.49, z + i * 0.21, 2.45, 0.13, 0.19, 0xcf7832, 'brick');
      k.box(x, 0.85 + i * 0.18, z - 0.15, 2.45, 0.15, 0.105, 0xb85c24, 'brick');
    }
    k.solid(x, 0, z, 2.42, 0.58, 0.64);
  },
  lantern(k, x, z, color = 0x164951) {
    k.round(x, 0, z, 0.33, 0.28, color);
    k.round(x, 0.28, z, 0.2, 0.9, 0x263345);
    k.round(x, 1.18, z, 0.091, 3.4, color);
    for (const h of [1.1, 3.65, 4.42]) k.round(x, h, z, 0.17, 0.11, 0xe2a83d);
    for (const s of [-1, 1]) {
      k.bar(x, 3.8, z, x + s * 0.74, 4.42, z, 0.07, color);
      k.box(x + s * 0.72, 4.37, z, 0.62, 0.16, 0.62, color, 'brick');
      k.box(x + s * 0.72, 4.52, z, 0.47, 0.63, 0.47, 0xffe29a, 'glow');
      k.box(x + s * 0.72, 5.15, z, 0.68, 0.14, 0.68, color, 'brick');
      k.stud(x + s * 0.72, 5.29, z, 0.22, color);
    }
  },
  // Bake fixed trim into one vertex-coloured mesh per car type. Paint stays
  // separately tintable, so a whole row takes two draws per model.
  parked(k, variant, color, scale = 0.91) {
    const name = Assets.tn('car_' + variant);
    k.shadow(0, 0, 0, 3.5 * scale, 7 * scale);
    if (Assets.has(name)) {
      for (const paint of [true, false]) {
        const id = name + (paint ? '/paint' : '/trim');
        if (!DistrictKit.parts[id]) {
          const geos = [];
          for (const { geo, mat } of Assets.defs[name].parts) {
            if ((mat.name === 'paint') !== paint) continue;
            const g = geo.index ? geo.toNonIndexed() : geo.clone();
            for (const key of Object.keys(g.attributes)) if (key !== 'position' && key !== 'normal') g.deleteAttribute(key);
            const rgb = new Float32Array(g.attributes.position.count * 3);
            const c = paint ? new C3(0xffffff) : mat.color.clone().add(mat.emissive || new C3(0));
            for (let i = 0; i < rgb.length; i += 3) c.toArray(rgb, i);
            g.setAttribute('color', new T.BufferAttribute(rgb, 3)); geos.push(g);
          }
          if (!geos.length) continue;
          DistrictKit.parts[id] = [PP.mergeGeometries(geos), new T.MeshStandardMaterial({ vertexColors: true, roughness: paint ? 0.23 : 0.36, metalness: 0.17 })];
        }
        k.piece(id, 0, 0, 0, scale, scale, scale, paint ? color : 0xffffff);
      }
    } else {
      k.box(0, 0.28, 0, 1.82, 0.65, 3.9, color, 'brick');
      k.box(0, 0.93, -0.2, 1.58, 0.55, 2.3, 0x183248, 'brick');
      k.box(0, 1.48, -0.2, 1.65, 0.13, 2.35, color, 'brick');
      for (const x of [-0.88, 0.88]) for (const z of [-1.3, 1.3]) k.piece('round', x, 0.33, z, 0.33, 0.24, 0.33, 0x161d27, 0, 0, 1.57);
    }
    if (!k.indoors) k.solid(0, 0, 0, 1.96 * scale, 1.37 * scale, 4.2 * scale, 'parked');
  },
  curbLife(k) {
    const r = mulberry32(8014), colors = [0xd74936, 0x316aaa, 0xffb52d, 0xf1e5ce, 0x248782, 0x3e4967];
    // 12 m kerb, outer traffic at 8.5 m. Keep intersections and door
    // midpoints clear and don't put parked vehicles on the mountain slopes.
    for (let i = -11; i <= 11; i++) for (let j = -11; j <= 11; j++) for (const axis of [0, 1]) {
      const district = districtOf(i + 12, j + 12);
      if (district === 'water' || district === 'park' || district === 'heights' || !segValid(i, j, axis)) continue;
      if (i === 0 && !axis && (j === 0 || j === 1)) continue;
      const busy = district === 'downtown' || district === 'old';
      if (r() > (busy ? 0.89 : 0.52)) continue;
      const s = r() > 0.5 ? 1 : -1, t = r() < 0.5 ? 32 : 84;
      const place = (along, off, y, a) => k.at(i * 120 + (axis ? -off * s : along), y, j * 120 + (axis ? along : off * s), a);
      const angle = (axis ? 0 : Math.PI / 2) + (s > 0 ? 0 : Math.PI);
      for (let n = 0, count = busy && r() < 0.62 ? 2 : 1; n < count; n++) {
        place(t + 6.4 * n, 10.86, 0.04, angle);
        if (this.rawWater(k.x, k.z) || groundHeight(k.x, k.z) !== 0 || this.blocked(k.x, k.z, 2.1)) continue;
        this.parked(k, busy ? 'hatch' : 'sedan', colors[Math.floor(r() * colors.length)]);
      }
      place(t, 15.05, 0.09, angle - Math.PI / 2);
      if (this.rawWater(k.x, k.z) || groundHeight(k.x, k.z) !== 0 || this.blocked(k.x, k.z, 2)) continue;
      this.streetBench(k, 0, 0);
      k.round(2, 0, 0, 0.39, 0.94, 0x245256);
      k.round(2, 0.94, 0, 0.45, 0.15, 0x192b3b);
      k.round(2, 1.09, 0, 0.28, 0.04, 0x101825);
      if (busy) {
        this.gathering(k, -2.9, 0.33);
        k.round(3, 0, 0, 0.075, 3.3, 0x314a52);
        k.box(3, 2.77, 0, 1.92, 0.49, 0.16, 0x137871, 'brick');
        k.sign(district === 'old' ? 'OLD TOWN' : 'CENTRAL', 3, 3.01, 0.09, 1.85, 0.42, '#185556');
      }
    }
  },
  market(k, color, label) {
    k.shadow(0, 0, 0, 7, 4);
    k.box(0, 0, 0, 4.2, 1.04, 1.52, color, 'brick');
    k.box(0, 0.96, 0, 4.46, 0.16, 1.7, 0xf2d8ab, 'brick');
    k.sign(label, 0, 0.55, 0.77, 3.3, 0.66, '#172f36');
    for (const s of [-1, 1]) k.round(2 * s, 0.98, -0.49, 0.085, 2.13, 0x8e532a);
    for (let i = -4; i <= 4; i++) {
      const c = i % 2 ? 0xffe5b3 : color;
      k.piece('brick', i * 0.53, 2.97, 0, 0.53, 0.21, 2.64, c, 0, 0.21);
      k.box(i * 0.53, 2.46, 1.26, 0.53, 0.33, 0.19, c, 'brick');
      k.stud(i * 0.53, 3.21, -0.85, 0.145, c);
    }
    for (let i = -1; i <= 1; i++) {
      k.box(i * 1.23, 1.12, 0.19, 1.18, 0.19, 0.94, 0xb3773e, 'brick');
      for (const v of [-1, 0, 1]) for (const t of [-1, 1]) k.round(i * 1.23 + v * 0.34, 1.3, 0.22 + t * 0.21, 0.15, 0.19, [0xf85930, 0xffbe27, 0x8dcf38][i + 1]);
    }
    k.solid(0, 0, 0, 4.28, 1.13, 1.6);
    this.gathering(k, 0, 1.8);
    this.gathering(k, -2.3, 3.9, 0.45);
  },
  plazaLife(k) {
    const teal = 0x126060, gold = 0xe3aa42, cream = 0xf7e0af;
    for (const s of [-1, 1]) {
      this.market(k.at(60 + s * 9.8, 0, 46, Math.PI + 0.48 * s), s > 0 ? 0xce3934 : teal, s > 0 ? 'ORCHARD' : 'FRESH  •  07');
      k.at(60 + s * 6.3, 0, 42, -s * 0.15);
      this.flowerBox(k, 0, 0, 2.6, teal);
      this.lantern(k, s * 1.7, 0.24);
      this.gathering(k, -s * 0.55, 2.1, s * 0.2);
      for (const z of [54, 65, 76, 89]) {
        k.at(60 + s * (z === 89 ? 18 : 15.5), 0, z, -s * Math.PI / 2);
        this.streetBench(k, 0, 0); this.flowerBox(k, 3, 0, 2, 0xa54e2d);
        this.gathering(k, 0, 1.75);
        if (z !== 89) this.lantern(k, -3.25, 0);
      }
      k.at(60 + s * 9.3, 0, 103);
      this.flowerBox(k, 0, 0, 4, teal); this.lantern(k, -s * 2.6, 0);
      this.gathering(k, 0, 1.95);
      for (let i = 0; i < 4; i++) {
        const x = 60 + s * (6.5 + i * 7.5);
        this.parked(k.at(x, 0.04, 130.88, Math.PI / 2), i % 2 ? 'sedan' : 'hatch',
          [0xfab429, 0x277895, 0xe4e2d0, 0xbb2d29][s === 1 ? i : 3 - i]);
      }
      for (let i = 0; i < 5; i++) {
        k.at(60 + s * (3.6 + i * 3.1), 0.09, 133);
        k.round(0, 0, 0, 0.19, 0.86, 0x213341); k.round(0, 0.65, 0, 0.2, 0.11, gold);
        k.stud(0, 0.86, 0, 0.17, 0x19272f);
      }
      for (const x of [11, 24]) {
        k.at(60 + s * x, 0, 137);
        this.flowerBox(k, 0, 0, 3.8, 0xad6141); this.lantern(k, -s * 2.7, 0);
        this.gathering(k, 0, -1.5);
        const f = this.tf[x === 11 ? 0 : 1]; if (f) f.add(k.x, 0.45, k.z, 0.8, 0, 0);
      }
    }
    // Modular crossing tiles and raised kerb markers at the plaza entrance.
    k.at(60, 0, 120);
    for (let i = -7; i <= 7; i++) k.box(0, 0.058, i * 1.48, 5.4, 0.022, 0.76, 0x928f83, 'mark');
    for (const side of [-1, 1]) {
      for (let i = -4; i <= 4; i++) k.box(i * 0.6, 0.097, side * 12.56, 0.56, 0.022, 0.64, 0xe5a947);
    }
    // Station shelter with route plates, a litter bin and a cycle rack.
    k.at(66, 0, 136, Math.PI);
    this.streetBench(k, 0, 0); this.gathering(k, 0, 1.5); this.gathering(k, 3.75, 0);
    for (const x of [-2.48, 2.48]) k.box(x, 0, -0.6, 0.16, 3, 0.18, teal);
    k.box(0, 2.84, 0, 5.65, 0.26, 2.3, teal, 'brick');
    k.box(0, 2.72, 1.1, 5.55, 0.12, 0.1, gold, 'glow');
    k.sign('04   •   FOUNDERS', 0, 2.45, -0.56, 4.91, 0.64, '#134353');
    k.round(-3, 0, 0, 0.41, 1.1, teal); k.round(-3, 1.1, 0, 0.46, 0.1, 0x213341);
    for (const x of [9, 10, 11, 12]) {
      k.piece('hoop', x, 0.6, 0, 0.43, 0.62, 0.43, 0x808e94, 1.57);
      k.box(x, 0, 0, 0.24, 0.12, 1.22, 0x3b4b56, 'metal');
    }
    // Existing retail podium opposite the plaza. Insets are placed outside
    // the facade. The shopfronts are props and require no facade shader changes.
    const base = this.blds.find(b => b.x === 60 && b.z === 180 && b.y === 0);
    if (base) for (let i = -2; i <= 2; i++) {
      const c = [teal, 0xb14035, 0x163f52, 0xba5a28, 0x167b70][i + 2];
      k.at(60 + 11.6 * i, 0, base.z - base.d / 2 - 0.68, Math.PI);
      k.box(0, 0, 0, 11.24, 6.25, 0.69, 0x403331, 'brick');
      for (let u = -2; u <= 2; u++) {
        k.box(u * 2.08, 0.36, 0.38, 1.89, 3.47, 0.21, 0x204559, 'metal');
        k.box(u * 2.08, 2.83, 0.5, 1.83, 0.76, 0.06, 0xf6bd71, 'glow');
        k.box(u * 2.08, 0.5, 0.5, 1.85, 0.13, 0.08, gold);
        k.box(u * 2.08, 1.4, 0.51, 0.065, 1.45, 0.1, cream);
      }
      k.box(0, 4.52, 0.33, 11.5, 1.88, 0.58, c, 'brick');
      k.sign(['PAPER & INK', 'RED BEAN', 'CENTRAL MARKET', 'CITRUS', 'VINYL CLUB'][i + 2], 0, 5.48, 0.64, 9.7, 1.45, '#132d38');
      for (let t = -7; t <= 7; t++) {
        const a = t % 2 ? c : cream;
        k.piece('brick', t * 0.744, 4.02, 1.2, 0.744, 0.23, 2.35, a, 0, 0.34);
        k.box(t * 0.744, 3.27, 2.28, 0.744, 0.44, 0.16, a, 'brick');
      }
      this.gathering(k, 0, 3.3);
    }
    // Gilt stepped basin, a fluted centre and translucent-looking jet pieces.
    k.at(60, 0, 60);
    for (const [r, y, h, c] of [[9.58, 0.03, 0.26, 0x404f5e], [9.38, 0.31, 0.71, teal], [9.5, 1.02, 0.16, gold], [8.72, 1.18, 0.12, 0x26acbb], [3.68, 1.3, 0.35, cream], [1.07, 1.7, 2.3, 0x217579], [2.12, 4, 0.37, gold]]) k.round(0, y, 0, r, h, c, 'disc');
    for (let i = 0; i < 24; i++) {
      const a = i * Math.PI / 12, u = Math.cos(a), v = Math.sin(a);
      k.stud(u * 9.05, 1.18, v * 9.05, 0.25, cream);
      k.box(u * 11, 0.016, v * 11, 0.32, 0.023, 2.3, 0x98733f, 'block', -a);
      if (i % 3) continue;
      for (let j = 0; j < 7; j++) {
        const y = t => 4.4 + 0.85 * t - 0.185 * t * t;
        k.bar(u * (1.7 + j * 0.79), y(j), v * (1.7 + j * 0.79), u * (2.49 + j * 0.79), y(j + 1), v * (2.49 + j * 0.79), 0.085, 0x92e8ff, 'lens');
      }
    }
    k.piece('hoop', 0, 6.42, 0, 2.03, 2.03, 1.65, gold);
    k.piece('brick', 0, 6.39, 0, 1.27, 1.27, 1.27, 0x3fdddf, 0.72, 0.68, 0.7);
  },
});

Object.assign(City, {
  dressDistricts() {
    this.meetups = [];
    const k = new DistrictKit(this.group);
    this.curbLife(k);
    this.plazaLife(k);
    this.civicLandmarks(k);
    this.harbor(k);
    this.parkWalk(k);
    this.foundryRow(k);
    k.finish();
  },
  // Bias the first few ambient spawns toward actual places to wait. The
  // remaining population walks the normal grid. No extra persistent actors.
  nearbyMeetup() {
    if (!this.meetups || Player.pos.y > 4) return null;
    const limit = Game.perfLight || Settings.quality === 'low' ? 3 : 6;
    let local = 0;
    for (const n of G.npcs) if (!n.persistent && n.pos.distanceToSquared(Player.pos) < 33 * 33) local++;
    if (local >= limit) return null;
    let best = null, score = 33 * 33;
    for (const spot of this.meetups) {
      const d = spot.pos.distanceToSquared(Player.pos);
      if (d < 6 * 6 || d >= score) continue;
      let free = true;
      for (const n of G.npcs) if (n.pos.distanceToSquared(spot.pos) < 1.35) { free = false; break; }
      if (free) { best = spot; score = d; }
    }
    return best;
  },
  // Project onto a valid nearby road instead of independently rolling both
  // a distant node and 0..120 m of additional progress along a random edge.
  nearbyLane() {
    const p = Player.pos, node = nearestNode(p.x, p.z);
    let local = 0;
    for (const c of G.cars) if (c.pos.distanceToSquared(p) < 48 * 48) local++;
    if (local >= (Game.perfLight || Settings.quality === 'low' ? 2 : 4)) return null;
    for (let n = 0; n < 8; n++) {
      const dir = (n + G.cars.length) % 4, [u, v] = DIRS[dir];
      const lane = n < 4 ? 3.5 : 8.5;
      const t = p.x * u + p.z * v - rnd(18, 38);
      const from = Math.floor(t / BS), prog = t - from * BS;
      const kx = u ? from * u : node.kx, kz = v ? from * v : node.kz;
      const x = kx * BS + prog * u - v * lane, z = kz * BS + prog * v + u * lane;
      if (Math.hypot(x - p.x, z - p.z) > 46 || !segValid(kx, kz, dir) || waterAt(x, z)) continue;
      let clear = true;
      for (const car of G.cars) if (Math.hypot(x - car.pos.x, z - car.pos.z) < 8) { clear = false; break; }
      if (clear) return { kx, kz, dir, prog, lane };
    }
    return null;
  },
});

Object.assign(City, {
  civicLandmarks(k) {
    const gold = 0xd7973b, ivory = 0xf5e3c0, green = 0x16464c, ink = 0x1b2938;
    // Meridian Trust. Wrap the existing portico, keeping the approach open.
    k.at(60, 0, -40, 0, true);
    k.box(0, 13.9, 0, 65, 0.58, 5, gold, 'brick');
    k.box(0, 14.48, 0, 64.8, 3.7, 5, green, 'brick');
    k.box(0, 18.15, 0, 66, 0.62, 5.7, ivory, 'brick');
    k.box(0, 18.76, 0, 65, 0.37, 5.3, gold);
    k.box(0, 14.15, 2.64, 35, 4.91, 0.46, gold, 'brick');
    k.sign('MERIDIAN TRUST BANK', 0, 16.61, 2.91, 34.5, 4.45, '#113337', '#ffda8a');
    for (let i = -3; i <= 3; i++) {
      const x = i * 8.5;
      for (const [y, w, h, c] of [[0, 3.6, 0.65, green], [0.65, 3.1, 0.64, ivory], [1.29, 2.74, 0.21, gold],
        [12.1, 2.45, 0.26, gold], [12.36, 2.78, 0.56, ivory], [12.92, 3.3, 0.97, ivory]]) {
        k.box(x, y, 0, w, h, w, c, 'brick');
      }
      for (const t of [-0.71, 0, 0.71]) k.box(x + t, 1.48, 1.03, 0.2, 10.65, 0.18, ivory, 'brick');
      k.box(x, 4.2, 1.31, 0.65, 2.11, 0.53, green, 'brick');
      k.box(x, 4.42, 1.6, 0.46, 1.64, 0.14, 0xffce83, 'glow');
      if (Math.abs(i) >= 2) {
        k.box(x, 8.08, 1.31, 2.46, 5.12, 0.19, green, 'brick');
        k.box(x, 8.2, 1.46, 2.3, 0.21, 0.13, gold);
        k.piece('brick', x, 10.81, 1.47, 1.33, 1.33, 0.18, gold, 0, 0, Math.PI / 4);
        k.piece('brick', x, 10.81, 1.61, 0.79, 0.79, 0.18, green, 0, 0, Math.PI / 4);
      }
    }
    for (const s of [-1, 1]) {
      const x = 4.25 * s;
      k.box(x, 0, -1.25, 5.9, 6.9, 0.92, green);
      for (const t of [-1, 1]) {
        k.box(x + t * 1.25, 0.15, -0.72, 2.31, 5, 0.35, 0x365974, 'metal');
        k.box(x + t * 0.43, 1.6, -0.44, 0.15, 1.46, 0.21, gold);
      }
      k.box(x, 5.45, -0.69, 4.85, 0.8, 0.25, 0xffce89, 'glow');
      this.flowerBox(k.at(60, 0, -40), 18 * s, 8, 5, green);
      this.lantern(k, 11.7 * s, 7);
      this.gathering(k, 9 * s, 11);
      k.at(60, 0, -40, 0, true);
    }
    for (let i = 0; i < 5; i++) k.box(0, 19.13 + i * 0.77, 0, 28 - 4 * i, 0.77, 4.5, i % 2 ? green : ivory);
    k.piece('hoop', 0, 22, 2.55, 3.52, 3.52, 2, gold);
    k.piece('disc', 0, 22, 2.53, 3.31, 0.45, 3.31, green, 0, Math.PI / 2);
    for (let i = -1; i <= 1; i++) k.box(i * 1.31, 20.37, 2.83, 0.83, i ? 2.81 : 4.07, 0.23, gold, 'brick');
    // Four working-scale dials, hour markers and the stepped copper lantern.
    for (let side = 0; side < 4; side++) {
      k.at(-660, 0, -180, side * Math.PI / 2, true);
      k.box(0, 44, 14.5, 18, 18, 1.2, green, 'brick');
      k.piece('disc', 0, 53, 15.23, 7.82, 0.5, 7.82, ivory, 0, Math.PI / 2);
      k.piece('hoop', 0, 53, 15.49, 8.02, 8.02, 3, gold);
      for (let i = 0; i < 12; i++) {
        const a = Math.PI * i / 6;
        k.piece('block', Math.sin(a) * 6.23, 53 + Math.cos(a) * 6.23, 15.55, 0.43, 1.24, 0.18, ink, 0, 0, -a);
      }
      k.bar(0, 53, 15.8, -3.4, 55.3, 15.8, 0.43, ink, 'round');
      k.bar(0, 53, 15.8, 4.33, 56.2, 15.8, 0.28, ink, 'round');
      for (const s of [-1, 1]) k.box(s * 8, 63, 9, 1, 11, 0.5, gold, 'brick');
    }
    for (let j = 0; j < 6; j++) k.box(0, 76 + j * 2.2, 0, 21 - j * 3.4, 2.24, 21 - j * 3.4, j === 0 ? gold : green, 'brick');
    k.round(0, 89, 0, 0.62, 6, gold);
    // Campus gate, orbital crown, sub-lab lintel and fractured induction coil.
    const cyan = 0x69ebff;
    k.at(660, 0, -540, -Math.PI / 2, true);
    for (const s of [-1, 1]) {
      k.box(13 * s, 0, 43, 3, 19, 3, ink, 'brick');
      k.box(13 * s, 1, 44.52, 0.38, 16, 0.16, cyan, 'glow');
      k.box(17 * s, 172, 0, 2, 62, 36, 0x95c4d4, 'metal');
    }
    for (let j = 0; j < 3; j++) k.piece('hoop', 0, 225 + j * 5, 0, 31 - j * 2, 31 - j * 2, 12, j === 1 ? cyan : ivory, 0, 1.57);
    k.box(0, 9, 43.8, 25, 4.8, 3, ink);
    k.sign('H O R I Z O N', 0, 11.4, 45.4, 24, 4.5, '#123345', '#8cf6ff');
    k.at(660, 0, -259, 0, true);
    for (const s of [-1, 1]) {
      k.box(s * 5.6, 0, 0, 1.4, 8, 2.6, ink, 'brick');
      k.box(s * 5.6, 0.3, 1.32, 0.21, 7, 0.08, cyan, 'glow');
    }
    k.box(0, 5.6, 0, 13, 2.6, 2.6, ink, 'brick');
    k.sign('SUB-LAB    /    03', 0, 6.9, 1.32, 11, 2.3, '#102235', '#65f8ff');
    k.at(540, 0, -780, 0, true);
    for (let i = 0; i < 24; i++) {
      if (i === 2 || i === 3 || i === 15) continue;
      const a = i * TAU / 24, x = Math.sin(a) * 22, y = 20 + Math.cos(a) * 22;
      k.piece('brick', x, y, 0, 5.6, 4.2, 5, 0x392e51, 0, 0, -a);
      k.piece('glow', x, y, 2.52, 4.72, 0.53, 0.16, 0xc079ff, 0, 0, -a);
      k.piece('metal', x * 1.13, 20 + (y - 20) * 1.13, 0, 2.2, 3.1, 5.58, 0x5c6473, 0, 0, -a);
    }
  },
});

Object.assign(City, {
  gantry(k, existing) {
    const yellow = 0xf5a71c, steel = 0x26384a, red = 0xdf552a;
    const h = existing ? 40 : 24;
    for (const s of [-1, 1]) {
      const x = 5 * s;
      for (const z of [-4, 4]) {
        if (!existing) {
          k.box(x, 0, z, 1.25, h, 1.25, yellow, 'brick');
          k.solid(x, 0, z, 1.25, h, 1.25, 'crane');
        }
        k.box(x, 0, z, 2.4, 2.2, 2.6, steel, 'brick');
        for (let i = 0; i < 3; i++) k.box(x, 2.2 + i * 0.65, z, 1.39, 0.31, 1.39, red);
      }
      for (let i = 0; i < 3; i++) {
        const y = 3 + (h - 3) * i / 3, top = y + (h - 3) / 3;
        k.bar(x, y, -4, x, top, 4, 0.34, yellow, 'block');
        k.bar(x, y, 4, x, top, -4, 0.34, yellow, 'block');
        k.box(x, top, 0, 1, 0.55, 9.1, yellow);
      }
      k.box(x, h, 7, 1.57, 1.65, 55, yellow, 'brick');
      k.box(x, h + 4.3, 7, 0.6, 0.7, 55, yellow);
      for (let j = -4; j < 7; j++) k.bar(x, h + (j % 2 ? 1 : 4.4), j * 5, x, h + (j % 2 ? 4.4 : 1), j * 5 + 5, 0.44, yellow, 'block');
      k.bar(x, h, -8, x, h + 13, -1, 1.08, yellow, 'block');
      k.bar(x, h, 5, x, h + 13, -1, 1.08, yellow, 'block');
      for (const z of [-19, 20, 34]) k.bar(x, h + 13, -1, x, h + 4.5, z, 0.14, steel);
      k.box(x, h + 13, -1, 1.6, 0.61, 1.6, red, 'glow');
    }
    k.box(0, h + 1.5, -14, 8, 4, 9, red, 'brick');
    k.box(0, h + 1.4, 12, 8.5, 3.3, 5, 0xf4e7ca, 'brick');
    k.box(0, h + 2.5, 12, 8.8, 1.63, 5.3, 0x204a5f, 'metal');
    k.box(0, h + 12, -1, 11, 1.1, 1, yellow);
    k.box(0, h, 23, 11.7, 1.2, 3, steel);
    for (const x of [-2.8, 2.8]) for (const z of [22, 24]) k.round(x, h - 12, z, 0.085, 12, steel);
    k.box(0, h - 12.65, 23, 7.8, 0.75, 3.8, red, 'brick');
    for (let i = -3; i <= 3; i++) k.box(i, h - 12.6, 23, 0.48, 0.66, 3.89, yellow);
  },
  freight(k, paint, yard = false) {
    const ink = 0x26323c, light = 0xd3dde0;
    if (!yard) {
      k.box(0, 0, 0, 6, 2.78, 2.82, paint, 'brick');
      k.solid(0, 0, 0, 6, 2.78, 2.82, 'container');
    }
    for (const s of [-1, 1]) {
      const z = s * (yard ? 3.08 : 1.43);
      const w = yard ? 23.95 : 6;
      for (const y of [0.07, 2.43]) k.box(0, y, z, w, 0.14, 0.14, ink);
      for (let x = -w / 2 + 0.27; x < w / 2; x += yard ? 1.24 : 0.48) k.box(x, 0.21, z, 0.17, 2.22, 0.16, paint);
      if (!yard) {
        k.sign('M   /   288', -1.7, 1.77, z + s * 0.09, 1.94, 0.67, '#132f3d', '#f3d697', s === 1 ? 0 : Math.PI);
        for (const t of [-0.94, 0, 0.94]) k.box(3 * s, 0.14, t, 0.15, 2.47, 0.094, light);
        for (let i = -2; i <= 2; i++) k.stud(i, 2.78, s * 0.75, 0.195, paint);
      }
    }
  },
  harbor(k) {
    const dark = 0x203443, warm = 0xffac21, paint = [0xc24130, 0x267089, 0xe19721, 0x157764];
    // Keep the seeded collision boxes and wrap just the exposed containers.
    for (const b of Col.all) if (b.kind === 'container') {
      const x = (b.x0 + b.x1) / 2, z = (b.z0 + b.z1) / 2;
      this.freight(k.at(x, b.y1 - 2.6, z, Math.PI / 2), dark, true);
    }
    for (const z of [880, 920]) this.gantry(k.at(330, 0, z, 0, true), true);
    for (const x of [309, 392, 468]) this.gantry(k.at(x, 0.9, 1216, 0, true), false);
    // Build the quay on the seaward side of the existing road, joining the piers.
    for (let x = -60; x < 530; x += 10) {
      k.at(x + 5, 0, 1216);
      k.box(0, 0, 0, 9.99, 0.91, 8, 0x687682);
      k.solid(0, 0, 0, 10, 0.91, 8, 'pier');
      k.box(0, 0.91, 3.55, 9.95, 0.09, 0.86, dark);
      for (let i = 0; i < 7; i++) k.box(i * 1.42 - 4.2, 1, 3.55, 0.67, 0.039, 0.91, warm, 'block', 0.35);
      k.round(0, 0.91, 2.35, 0.51, 0.15, dark); k.round(0, 1.06, 2.35, 0.29, 0.68, warm);
      k.round(0, 1.74, 2.35, 0.46, 0.17, dark);
      k.piece('hoop', 0, 0.57, 4.15, 0.75, 0.75, 2, 0x1d2630);
    }
    for (const x of [-60, 50, 160, 270, 380, 490]) {
      k.at(x, 0.9, 1260);
      for (let i = -12; i <= 13; i++) {
        k.box(0, 0, i * 5, 8.98, 0.055, 4.93, i % 2 ? 0x997454 : 0xa68260);
        for (const s of [-1, 1]) {
          k.box(s * 4.34, -0.23, i * 5, 0.32, 0.44, 4.96, dark);
          k.round(s * 4.21, 0.17, i * 5, 0.19, 0.13, 0xbac2be);
        }
      }
    }
    // Pier hardware and rope coils run down the edge of the walkway.
    for (const x of [270, 380]) for (const z of [1227, 1240, 1253, 1266, 1279, 1292, 1305, 1318]) {
      k.at(x, 0.955, z);
      for (const s of [-1, 1]) {
        k.round(3.57 * s, 0, 0, 0.37, 1.25, dark);
        k.round(3.57 * s, 1.21, 0, 0.43, 0.21, warm);
        k.stud(3.57 * s, 1.42, 0, 0.25, dark);
        for (let j = 0; j < 3; j++) k.piece('hoop', 3.57 * s, 0.2 + j * 0.12, 0, 0.44, 0.44, 0.98, 0xd3a76b, 0, Math.PI / 2);
      }
      k.box(3.57, 1.3, 0, 0.16, 1.64, 0.16, dark);
      k.piece('hoop', 3.35, 2.16, 0, 0.72, 0.72, 1.42, 0xff572c, -Math.PI / 2);
      for (const s of [-1, 1]) {
        k.box(3.35, 2.05 + s * 0.72, 0, 0.29, 0.22, 0.27, 0xffedd0, 'brick');
        k.box(3.35, 2.02, 0.72 * s, 0.29, 0.28, 0.21, 0xffedd0, 'brick');
      }
    }
    for (const x of [281, 288, 295, 323, 330, 337, 351, 358, 397, 404, 411]) {
      for (let j = 0; j <= (x % 3); j++) this.freight(k.at(x, 0.91 + j * 2.83, 1214.2), paint[(x + j) % 4]);
    }
    for (const x of [279, 327]) {
      k.at(x, 0, 1181, 0, true);
      k.box(0, 6, 0, 20, 4, 1, dark, 'brick');
      k.sign('PORT   /   ' + (x === 279 ? '03' : '04'), 0, 8, 0.54, 18, 3.7, '#123446', '#ffc251');
      for (const a of [-7, 0, 7]) {
        k.box(a, 0, 0, 6, 5.7, 0.7, 0x304350);
        for (let i = 0; i < 9; i++) k.box(a, i * 0.55, 0.42, 5.68, 0.43, 0.23, 0x6a7c80);
        for (const s of [-1, 1]) k.box(a + s * 3.11, 0, 0, 0.55, 5.7, 1.4, warm);
      }
    }
    for (let i = 0; i < 5; i++) {
      k.at(288 + i * 7, 0, 930);
      this.freight(k, paint[i % 4]);
    }
    this.gathering(k.at(294, 0, 941), 0, 0);
    k.at(340, 0, 1340, 0, true);
    k.box(0, 1, 0, 22.3, 1.52, 120.2, 0xbc352b);
    k.box(0, 5.6, 0, 22.54, 0.45, 120.2, 0xf0d9ab);
    k.box(0, 16.5, 40, 14.3, 2.4, 18.3, 0x184455);
    k.box(0, 20, 40, 16, 1.5, 21, 0xf3ddba);
    k.round(0, 21.5, 40, 0.25, 10.8, dark);
    k.box(0, 29, 40, 6, 0.38, 0.68, dark);
    // Load cranes, windows and a painted sheer stripe break up the ship's long side.
    for (let i = -5; i <= 5; i++) k.round(i * 1.18, 18.85, 40, 0.065, 1.17, 0xf8db9e);
    for (const z of [-39, -9, 21]) {
      k.round(0, 6, z, 0.52, 16, warm);
      k.bar(0, 19, z, -12, 24, z + 2, 0.72, warm, 'block');
      k.bar(0, 22, z, -12, 24, z + 2, 0.08, dark);
    }
    for (let i = -8; i <= 8; i++) {
      k.box(-11.08, 3.23, i * 6.9, 0.21, 1.05, 2.8, 0x527487, 'brick');
      k.box(-11.12, 6, i * 6.9, 0.15, 0.96, 0.12, 0xf2d2a9);
    }
    k.box(-11.12, 6.96, 0, 0.16, 0.14, 111, 0xf2d2a9);
  },
});

Object.assign(City, {
  parkWalk(k) {
    const red = 0xc34932, green = 0x194f47, white = 0xffe2a4;
    // The span follows a chord of the lake. Small, standable plate steps keep
    // both approaches traversable and the deck above swimming height.
    k.at(31, 0, LAKE.z, 0, true);
    for (let i = -15; i <= 15; i++) {
      const z = i * 4.5, deck = 0.23 + 4.28 * Math.cos(i * Math.PI / 30);
      k.box(0, deck - 0.56, z, 5, 0.56, 4.51, 0x79422a);
      k.solid(0, deck - 0.56, z, 5, 0.56, 4.5, 'bridge');
      for (let j = -2; j <= 2; j++) k.box(0, deck, z + j * 0.9, 4.86, 0.06, 0.86, 0xb36b39);
      for (const s of [-1, 1]) {
        const x = 2.48 * s;
        k.box(x, deck - 0.47, z, 0.28, 0.57, 4.58, red);
        k.box(x, deck, z, 0.24, 1.28, 0.31, red, 'brick');
        k.box(x, deck + 1.21, z, 0.41, 0.16, 0.44, white);
        if (i < 15) {
          const next = 0.23 + 4.28 * Math.cos((i + 1) * Math.PI / 30);
          for (const h of [0.58, 1.14]) k.bar(x, deck + h, z, x, next + h, z + 4.5, 0.22, red, 'block');
        }
        if (i % 3 === 0) {
          k.round(x, -0.03, z, 0.48, deck + 0.16, green);
          k.round(x, deck + 1.36, z, 0.35, 0.61, white, 'lens');
          k.box(x, deck + 1.97, z, 0.92, 0.18, 0.92, green, 'brick');
          k.stud(x, deck + 2.15, z, 0.2, green);
        }
      }
    }
    // Diagonal truss braces give the long side of the bridge a distinct silhouette.
    for (let i = -12; i < 15; i += 3) for (const s of [-1, 1]) {
      const y = 0.23 + 4.28 * Math.cos(i * Math.PI / 30);
      for (const t of [-1, 1]) k.bar(s * 2.48, 0.16, i * 4.5, s * 2.48, y - 0.58, i * 4.5 + t * 4, 0.34, red, 'block');
    }
    // Shore gardens leave the existing park POI and the waterside path clear.
    for (const s of [-1, 1]) {
      k.at(72, 0, -761 + s * 6.2, 1.3);
      this.flowerBox(k, 0, 0, 3.7, red);
      this.lantern(k, -2.28 * s, 0);
      this.streetBench(k, -4.6 * s, 0);
      this.gathering(k, -4.6 * s, 1.46);
    }
    for (let i = 0; i < 38; i++) {
      const a = i * TAU / 38;
      const x = LAKE.x + Math.cos(a) * (LAKE.rx + 5), z = LAKE.z + Math.sin(a) * (LAKE.rz + 5);
      if (Math.abs(x - 31) < 6 || (x > 65 && Math.abs(z + 760) < 15)) continue;
      const f = this.tf[[3, 1, 0, 2][i % 4]];
      if (f) f.add(x, 0, z, i % 3 ? 0.85 : 1.14, a, 0);
      k.at(x, 0, z, Math.PI / 2 - a);
      this.flowerBox(k, 0, -2.7, 4, green);
      if (i % 3 === 0) this.streetBench(k, 4.2, 0.7);
      for (let j = 0; j < 6; j++) {
        const u = j * 1.15 - 3;
        k.box(u, 0, -4.95, 1.13, 0.32 + 0.16 * (j % 3), 1.07, j % 2 ? 0x807c75 : 0x9a9689, 'brick', j * 0.21);
        k.round(u, 0.07, -7.3 - j % 3, 0.48, 0.07, 0x4a8546);
        if (j % 2 === 0) k.stud(u, 0.14, -7.3 - j % 3, 0.21, 0xff91a9);
      }
    }
    // Small hire boats on the far side of the path.
    for (const [x, z, angle, paint] of [[51, -754, 0.6, 0xdc5830], [44, -782, -0.46, 0x126f91], [54, -792, 0.3, 0xf5ae31]]) {
      k.at(x, 0, z, angle);
      k.box(0, 0.08, 0, 1.88, 0.42, 4.4, paint, 'brick');
      k.box(0, 0.48, 0, 1.93, 0.14, 4.55, white, 'brick');
      k.box(0, 0.6, 0, 1.54, 0.07, 3.9, green);
      for (const s of [-1, 1]) {
        k.box(0, 0.67, 0.86 * s, 1.73, 0.19, 0.42, 0xb46d36, 'brick');
        k.bar(s * 0.55, 0.81, 0, s * 1.94, 0.09, 1.52, 0.066, 0xf5cc80);
      }
    }
  },
});

Object.assign(City, {
  foundryRow(k) {
    const rust = 0x9b3925, amber = 0xf19222, iron = 0x293446, hot = 0xff9c43;
    // Dress the paired warehouses already on this block. Survey their exact
    // roof and wall positions, so the pipe shoes never hang above the roof.
    const halls = this.blds.filter(b => b.y === 0 && Math.abs(b.x + 1020) < 28 && Math.abs(b.z - 900) < 8);
    for (const b of halls) {
      const front = b.z + b.d / 2;
      k.at(b.x, b.h, front - 11, 0, true);
      for (const i of [-1, 0, 1]) {
        const h = 23 + (i + 1) * 7;
        k.round(i * 10, 0, 0, 3.3, h, rust, 'disc');
        for (let j = 0; j < 5; j++) k.round(i * 10, h * j / 5, 0, 3.43, 0.7, iron, 'disc');
        for (const y of [h - 6, h - 3]) k.round(i * 10, y, 0, 3.4, 1.38, 0xe7d0ab, 'disc');
        k.round(i * 10, h, 0, 3.65, 0.78, iron, 'disc');
        k.round(i * 10, h + 0.78, 0, 3.25, 0.19, hot, 'lens');
        k.round(i * 10, h + 0.97, 0, 2.92, 0.16, 0x261927);
        k.box(i * 10 + 3, h + 0.89, 0, 0.33, 0.63, 0.31, 0xff3a16, 'glow');
      }
      k.at(b.x, 0, front + 0.76);
      const west = b.x < -1020;
      k.box(0, 0, 0, b.w - 0.75, 1.3, 0.5, iron);
      k.box(0, b.h - 4.81, 0.1, b.w, 4.52, 1.2, rust, 'brick');
      k.box(0, b.h - 0.4, 0.1, 26.5, 4.89, 1.2, iron, 'brick');
      k.sign(west ? 'FOUNDRY ROW' : 'MELT SHOP   /   04', 0, b.h + 2.01, 0.73, 24.5, 4.04, '#392321', '#ffc566');
      for (const s of [-1, 1]) {
        k.box(5.86 * s, 0, 0.84, 1.4, b.h - 4.6, 1.65, iron, 'brick');
        for (let j = 0; j < 5; j++) k.piece('block', 5.86 * s, 0.5 + j * 0.91, 1.7, 1.26, 0.43, 0.1, amber, 0, 0, 0.31);
        k.round(13 * s, 0, 2.8, 3.2, 8.4, 0x70838a, 'disc');
        k.solid(13 * s, 0, 2.8, 5.8, 8.4, 5.8, 'tank');
        for (const y of [0.25, 1.6, 6.6, 8.2]) k.round(13 * s, y, 2.8, 3.34, 0.37, iron, 'disc');
        k.round(13 * s, 8.54, 2.8, 2.71, 0.4, 0x96a2a2);
        k.round(13 * s, 8.94, 2.8, 0.57, 2.84, amber);
        k.bar(13 * s, 11.78, 2.8, 13 * s, 11.78, -4, 0.57, amber, 'round');
        k.box(13 * s, 3.36, 5.98, 2.7, 1.34, 0.11, rust, 'brick');
        k.box(13 * s, 3.77, 6.06, 2.1, 0.48, 0.06, hot, 'glow');
      }
      k.box(0, 0, 0.37, 10.6, 8, 1, iron);
      for (let i = 0; i < 12; i++) k.box(0, i * 0.62, 0.9, 10.5, 0.55, 0.19, i === 7 || i === 8 ? hot : 0x465461, i === 7 || i === 8 ? 'glow' : 'block');
      k.box(0, 7.8, 1.15, 13.3, 0.93, 3.85, rust, 'brick');
      k.box(0, 7.66, 2.61, 9.47, 0.15, 0.22, 0xffc577, 'glow');
      // Service lines in the original passage. All cross-members clear the hero.
      k.at(b.x + (west ? 1 : -1) * (b.w / 2 + 0.57), 0, b.z, (west ? 1 : -1) * Math.PI / 2);
      for (const y of [3.36, 4.28, 6.2]) {
        k.bar(-35, y, 0, 35, y, 0, 0.32, y < 4 ? rust : amber, 'round');
        for (let i = -5; i <= 5; i++) k.piece('tube', i * 6.65, y, 0, 0.44, 0.3, 0.44, iron, 0, 0, Math.PI / 2);
      }
    }
    k.at(-1020, 0, 948);
    for (const x of [-21, -7, 7, 21]) {
      k.box(x, 0, 0, 0.74, 10.35, 0.83, rust, 'metal');
      k.box(x, 0, 0, 1.2, 2, 1.2, iron);
      k.box(x, 2, 0, 0.92, 0.44, 1, amber);
      k.solid(x, 0, 0, 0.95, 10, 1, 'post');
    }
    for (const y of [8.48, 10.7]) k.box(0, y, 0, 43.5, 0.5, 1.67, iron);
    for (let i = -7; i < 7; i++) k.bar(i * 3, i % 2 ? 8.9 : 10.88, 0.7, i * 3 + 3, i % 2 ? 10.88 : 8.9, 0.7, 0.33, amber, 'block');
    for (const z of [-0.65, 0.62]) k.bar(-21.6, 11.57, z, 21.6, 11.57, z, 0.48, rust, 'round');
    for (const x of [-12, 12]) {
      k.box(x, 0.12, 2.1, 5.2, 1, 0.74, iron, 'brick');
      for (let i = -2; i <= 2; i++) k.piece('block', x + i, 0.62, 2.49, 0.45, 0.89, 0.08, amber, 0, 0, -0.5);
      k.solid(x, 0, 2.1, 5.2, 1.12, 0.74, 'barrier');
    }
    // Tie the motif into the rest of the district's original stacks and tanks.
    for (const b of Col.all) if (b.kind === 'stack' || b.kind === 'tower' || (b.kind === 'tank' && b.y1 >= 12)) {
      const x = (b.x0 + b.x1) / 2, z = (b.z0 + b.z1) / 2;
      if (x > -120 || z < 600) continue;
      const r = b.kind === 'tower' ? 14.3 : (b.x1 - b.x0) * 0.54;
      k.at(x, 0, z, 0, true);
      for (const y of [b.y1 * 0.19, b.y1 * 0.74, b.y1 - 0.39]) k.round(0, y, 0, r, 0.68, y > b.y1 / 2 ? rust : iron);
      k.round(0, b.y1 + 0.29, 0, r * 0.94, 0.2, iron);
    }
  },
});
