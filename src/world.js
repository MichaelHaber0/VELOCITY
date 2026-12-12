'use strict';
// ============================================================================
// WORLD: grid, districts, terrain, collision, sky, water, lighting, weather
// ============================================================================
const BS = 120, RW = 24, NB = 24, HALFW = NB * BS / 2; // 2880 m city
const bc = (i) => (i - NB / 2 + 0.5) * BS;            // block centre coordinate for index
const bidx = (v) => Math.floor(v / BS + NB / 2);       // block index for a coordinate
const DISTRICTS = {
  downtown: { name: 'Downtown', col: '#5b6b86' }, old: { name: 'Old Meridian', col: '#8a6a4f' }, industrial: { name: 'Industrial District', col: '#6e6a58' },
  harbor: { name: 'Harbor District', col: '#4f7288' }, heights: { name: 'The Heights', col: '#4d7a4a' }, park: { name: 'Central Park', col: '#3f8a45' },
  horizon: { name: 'Horizon District', col: '#6fb5c8' }, water: { name: 'Meridian Bay', col: '#1c4a66' }, underground: { name: 'Underground Network', col: '#555' },
};
function districtOf(i, j) {
  if (i === 19) return 'water';
  if (i >= 20 && j >= 15) return 'water';
  if (i >= 11 && j >= 22) return 'water';
  if (i >= 8 && i <= 14 && j >= 2 && j <= 8) return 'park';
  if ((i >= 15 && j <= 2) || (i >= 20 && j <= 11)) return 'heights';
  if (i >= 15 && i <= 18 && j >= 3 && j <= 11) return 'horizon';
  if (i <= 10 && j >= 17) return 'industrial';
  if (i >= 11 && j >= 16) return 'harbor';
  if (i <= 8 && j >= 9) return 'old';
  if (i <= 7 && j <= 8) return 'old';
  if (i >= 20 && j >= 12 && j <= 14) return 'harbor';
  if (i >= 9 && i <= 18 && j >= 9 && j <= 15) return 'downtown';
  return i < 9 ? 'old' : 'downtown';
}
const PARK_RECT = { x0: (8 - 12) * BS + 12, z0: (2 - 12) * BS + 12, x1: (15 - 12) * BS - 12, z1: (9 - 12) * BS - 12 };
const LAKE = { x: -60, z: -780, rx: 130, rz: 85 };
const BRIDGE_Z = [-840, -360, 0, 360];
const RIVER = { x0: 852, x1: 948 };
const UNI = { uToy: { value: 1 }, uNight: { value: 0 }, uRuin: { value: 0 }, uTime: { value: 0 }, uGlitch: { value: 0 }, uTint: { value: new C3(1, 1, 1) }, uWet: { value: 0 }, uParkRect: { value: new T.Vector4(PARK_RECT.x0, PARK_RECT.z0, PARK_RECT.x1, PARK_RECT.z1) }, uBlockMap: { value: null }, uLake: { value: new T.Vector4(LAKE.x, LAKE.z, LAKE.rx, LAKE.rz) } };

function heightsMask(x, z) {
  const a = smooth(sat((x - 330) / 120)) * smooth(sat((-1040 - z) / 120));
  const b = smooth(sat((x - 880) / 120)) * smooth(sat((-z + 0) / 120));
  return Math.max(a, b);
}
function hillH(x, z) {
  const m = heightsMask(x, z); if (m <= 0) return 0;
  const e = 14 + 0.05 * Math.max(0, -z - 900) + 0.035 * Math.max(0, x - 900) + 8 * Math.sin(x * 0.011) * Math.cos(z * 0.013) + 5 * Math.sin(x * 0.027 + z * 0.021);
  return m * Math.max(0, e);
}
function groundHeight(x, z) { if (x > 4000 || x < -4000 || z > 4000) return 0; return hillH(x, z); }
function onBridge(x, z) { if (x < RIVER.x0 - 30 || x > RIVER.x1 + 30) return false; for (const bz of BRIDGE_Z) if (Math.abs(z - bz) < 13) return true; return false; }
function waterAt(x, z) {
  if (Math.abs(x) > 3000 || z > 3000) return false;
  if (x > RIVER.x0 && x < RIVER.x1 && !onBridge(x, z)) return true;
  if (x > 960 && z > 360 && !onBridge(x, z)) { // bay (docks are boxes in Col so players stand on them)
    return true;
  }
  if (z > 1200 && x > -120) return true;
  const dx = (x - LAKE.x) / LAKE.rx, dz = (z - LAKE.z) / LAKE.rz; if (dx * dx + dz * dz < 1) return true;
  return false;
}
function groundNormalH(x, z) { return groundHeight(x, z); }

// ---- collision --------------------------------------------------------------
const Col = {
  cell: 40, map: new Map(), all: [], stamp: 1,
  key(cx, cz) { return (cx + 1024) * 2048 + (cz + 1024); },
  add(b) {
    b.id = this.all.length; b.q = 0; if (b.dead === undefined) b.dead = false; this.all.push(b);
    const c = this.cell, x0 = Math.floor(b.x0 / c), x1 = Math.floor(b.x1 / c), z0 = Math.floor(b.z0 / c), z1 = Math.floor(b.z1 / c);
    for (let cx = x0; cx <= x1; cx++) for (let cz = z0; cz <= z1; cz++) { const k = this.key(cx, cz); let l = this.map.get(k); if (!l) { l = []; this.map.set(k, l); } l.push(b); }
    return b;
  },
  box(cx, cz, w, d, y0, y1, extra) { return this.add(Object.assign({ x0: cx - w / 2, x1: cx + w / 2, z0: cz - d / 2, z1: cz + d / 2, y0, y1 }, extra)); },
  near(x, z, r, out) {
    out.length = 0; this.stamp++; const c = this.cell, x0 = Math.floor((x - r) / c), x1 = Math.floor((x + r) / c), z0 = Math.floor((z - r) / c), z1 = Math.floor((z + r) / c);
    for (let cx = x0; cx <= x1; cx++) for (let cz = z0; cz <= z1; cz++) { const l = this.map.get(this.key(cx, cz)); if (!l) continue; for (let i = 0; i < l.length; i++) { const b = l[i]; if (b.q !== this.stamp && !b.dead) { b.q = this.stamp; out.push(b); } } }
    return out;
  },
  tmp: [],
  // highest standable surface below y+step at (x,z)
  groundAt(x, z, y, r = 0.3, step = 0.7) {
    let g = groundHeight(x, z); const l = this.near(x, z, r + 1, this.tmp);
    for (let i = 0; i < l.length; i++) { const b = l[i]; if (b.phase && b.phaseActive) continue; if (b.noStand) continue; if (x > b.x0 - r * 0.4 && x < b.x1 + r * 0.4 && z > b.z0 - r * 0.4 && z < b.z1 + r * 0.4 && b.y1 <= y + step && b.y1 > g) g = b.y1; }
    return g;
  },
  // ceiling above head
  ceilingAt(x, z, y, h, r = 0.3) {
    let c = 1e9; const l = this.near(x, z, r + 1, this.tmp);
    for (let i = 0; i < l.length; i++) { const b = l[i]; if (b.noStand || (b.phase && b.phaseActive)) continue; if (x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r && b.y0 > y + h * 0.5 && b.y0 < c && b.y0 > 0.5) c = b.y0; }
    return c;
  },
  // push circle (x,z,r) out of boxes overlapping vertical range [y, y+h]; returns {hit, nx, nz, box}
  resolve(p, r, h, step = 0.55, phase = false) {
    const res = { hit: false, nx: 0, nz: 0, box: null }; const l = this.near(p.x, p.z, r + 2, this.tmp);
    for (let i = 0; i < l.length; i++) {
      const b = l[i]; if (b.noBlock || (phase && !b.solid) || (b.phase && b.phaseActive)) continue;
      if (p.y + h < b.y0 + 0.05 || p.y > b.y1 - step) continue;
      const cx = clamp(p.x, b.x0, b.x1), cz = clamp(p.z, b.z0, b.z1); let dx = p.x - cx, dz = p.z - cz; const d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      if (d2 > 1e-8) { const d = Math.sqrt(d2); dx /= d; dz /= d; p.x = cx + dx * r; p.z = cz + dz * r; res.nx = dx; res.nz = dz; }
      else { const a = p.x - b.x0, bb = b.x1 - p.x, c = p.z - b.z0, dd = b.z1 - p.z, m = Math.min(a, bb, c, dd); if (m === a) { p.x = b.x0 - r; res.nx = -1; res.nz = 0; } else if (m === bb) { p.x = b.x1 + r; res.nx = 1; res.nz = 0; } else if (m === c) { p.z = b.z0 - r; res.nx = 0; res.nz = -1; } else { p.z = b.z1 + r; res.nx = 0; res.nz = 1; } }
      res.hit = true; res.box = b;
    }
    return res;
  },
  // segment raycast vs boxes (returns distance or -1)
  ray(ox, oy, oz, dx, dy, dz, maxT, ignoreFn) {
    let best = maxT + 1; const step = this.cell * 0.9, n = Math.ceil(maxT / step); this.stamp++; const stamp = this.stamp;
    for (let s = 0; s <= n; s++) {
      const t = Math.min(maxT, s * step), px = ox + dx * t, pz = oz + dz * t, cx = Math.floor(px / this.cell), cz = Math.floor(pz / this.cell);
      for (let ax = cx - 1; ax <= cx + 1; ax++) for (let az = cz - 1; az <= cz + 1; az++) {
        const l = this.map.get(this.key(ax, az)); if (!l) continue;
        for (let i = 0; i < l.length; i++) {
          const b = l[i]; if (b.q === stamp || b.dead || b.noBlock) continue; b.q = stamp; if (ignoreFn && ignoreFn(b)) continue;
          let t0 = 0, t1 = best;
          for (let a = 0; a < 3; a++) {
            const o = a === 0 ? ox : a === 1 ? oy : oz, d = a === 0 ? dx : a === 1 ? dy : dz, mn = a === 0 ? b.x0 : a === 1 ? b.y0 : b.z0, mx = a === 0 ? b.x1 : a === 1 ? b.y1 : b.z1;
            if (Math.abs(d) < 1e-9) { if (o < mn || o > mx) { t0 = 1e9; break; } } else { let a1 = (mn - o) / d, a2 = (mx - o) / d; if (a1 > a2) { const q = a1; a1 = a2; a2 = q; } t0 = Math.max(t0, a1); t1 = Math.min(t1, a2); if (t0 > t1) break; }
          }
          if (t0 <= t1 && t0 < best && t0 >= 0) best = t0;
        }
      }
    }
    return best <= maxT ? best : -1;
  },
};

// ---- World object -----------------------------------------------------------
const World = {
  group: null, cityGroup: null, pois: {}, sunDir: new V3(0.4, 0.8, 0.3), hour: 19.5, timeRate: 0.02, weather: 0, weatherT: 0, lightningT: 8, flash: 0, targetWeather: 0,
  rainLines: null, skyMesh: null, sun: null, hemi: null, playerLight: null, water: [], envT: 99, envScene: null, dimension: 'city', stormLock: false, interiorGroup: null,
  init(renderer, scene, camera) {
    this.renderer = renderer; this.scene = scene; this.camera = camera;
    this.group = new T.Group(); scene.add(this.group); this.cityGroup = new T.Group(); scene.add(this.cityGroup);
    scene.fog = new T.FogExp2(0x8899aa, 0.0007);
    // lights
    this.hemi = new T.HemisphereLight(0x9fc3ff, 0x2a2a30, 0.9); scene.add(this.hemi);
    this.sun = new T.DirectionalLight(0xfff2dd, 3); this.sun.castShadow = Settings.shadows; scene.add(this.sun); scene.add(this.sun.target);
    const sc = this.sun.shadow.camera;
    sc.left = sc.bottom = -72; sc.right = sc.top = 72; sc.near = 5; sc.far = 530;
    sc.updateProjectionMatrix();
    this.sun.shadow.bias = -.000035; this.sun.shadow.normalBias = .026;
    this.playerLight = new T.PointLight(0x66ccff, 0, 18, 2); scene.add(this.playerLight);
    this.buildSky(); this.buildGround(); this.buildWater(); this.buildRain(); this.buildMountains();
    this.pmrem = new T.PMREMGenerator(renderer); this.lightSky(camera);
    this.setQuality(Settings.quality);
  },
  buildSky() {
    const m = new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false, fog: false,
      uniforms: {
        uTop: { value: new C3() }, uHor: { value: new C3() }, uSun: { value: new V3(0, 1, 0) },
        uSunCol: { value: new C3() }, uNight: UNI.uNight, uTime: UNI.uTime, uCloud: { value: 0 },
        uFlash: { value: 0 }, uRuin: UNI.uRuin, uTint: UNI.uTint, uField: { value: 0 }, uProbe: { value: false },
      },
      vertexShader: `varying vec3 vD;
        void main(){
          vD=position;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
          gl_Position.z=gl_Position.w*0.99999;
        }`,
      fragmentShader: `
      varying vec3 vD;
      uniform vec3 uTop,uHor,uSun,uSunCol,uTint;
      uniform float uNight,uTime,uCloud,uFlash,uRuin,uField;
      uniform bool uProbe;
      float h21(vec2 p){ vec3 q=fract(p.xyx*vec3(.1031,.103,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      float noise2D(vec2 p){
        vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+1.),f.x),f.y);
      }
      float clouds(vec2 p){
        float a=.52,s=0.;
        for(int i=0;i<4;i++){ s+=a*noise2D(p); p=mat2(1.64,1.22,-1.22,1.64)*p; a*=.5; }
        return s;
      }
      void main(){
        vec3 d=normalize(vD);
        float e=max(d.y,0.), sd=max(dot(d,uSun),0.), clear=1.-uCloud;
        vec3 col=mix(uTop,uHor,pow(1.-e,3.1));
        float sun=(1.-smoothstep(.45,1.,uNight))*(.08+.92*clear);
        col+=uSunCol*sun*(14.*smoothstep(.99952,.99986,sd)+1.9*pow(sd,340.)+.47*pow(sd,15.)+.16*pow(sd,3.));
        float mm=max(dot(d,-uSun),0.);
        col+=vec3(.62,.81,1.)*uNight*clear*(2.7*smoothstep(.99915,.9995,mm)+.22*pow(mm,68.));
        if(e>.01){
          if(uNight>.03 && !uProbe){
            vec2 sp=d.xz/(e+.35)*160.; float r=h21(floor(sp));
            float star=step(.985,r)*(1.-smoothstep(.04,.41,length(fract(sp)-.5)));
            col+=star*uNight*clear*(.52+.23*sin(uTime*1.6+r*50.))*(.75+uField*2.);
          }
          vec2 cp=d.xz/(e+.12)*1.65+uTime*vec2(.012,.004);
          float c=clouds(cp), cover=smoothstep(.5-.32*uCloud,.78-.23*uCloud,c);
          vec3 light=mix(vec3(1.03,1.08,1.18),vec3(.29,.36,.46),uCloud);
          light=mix(light*.58+uHor*.4,uHor*.46+uTop*.62,uNight);
          float edge=cover*(1.-cover);
          light+=(.52*pow(sd,6.)+.8*edge)*sun*uSunCol;
          col=mix(col,light*(1.19-.55*c),cover*smoothstep(.01,.19,e)*(.78+.2*uCloud));
        }
        if(uProbe){
          // A dark lower hemisphere and broken bright strips read as city reflections on curved plastic.
          float az=atan(d.z,d.x+.000001)*3.81972;
          float band=floor(az), seed=h21(vec2(band,4.));
          float wall=1.-smoothstep(.10+.3*seed,.135+.3*seed,d.y);
          float pane=smoothstep(.10,.15,fract(az))*(1.-smoothstep(.80,.86,fract(az)));
          float bar=pane*smoothstep(.018,.22,d.y)*(1.-smoothstep(.25,.43,d.y));
          vec3 bounce=mix(vec3(.125,.105,.097),vec3(.035,.053,.098),uNight);
          vec3 strip=mix(vec3(.63,.83,1.),vec3(1.,.59,.24),step(.53,seed));
          col=mix(col,bounce+bar*strip*(.10+1.05*step(.68,seed)),wall);
          col+=vec3(.72,.88,1.)*smoothstep(.74,.81,abs(d.x))*(1.-smoothstep(.13,.21,abs(d.z)))*smoothstep(.24,.32,d.y)*3.6;
        } else col+=vec3(.7,.8,1.)*uFlash;
        col=mix(col,vec3(dot(col,vec3(.333)))*vec3(1.1,.6,.5),uRuin*.75);
        gl_FragColor=vec4(col*uTint,1.);
      }`,
    });
    this.skyMesh = new T.Mesh(new T.SphereGeometry(1, 32, 16), m);
    // Draw behind finished opaque geometry so its depth rejects hidden cloud fragments.
    this.skyMesh.scale.setScalar(4000); this.skyMesh.renderOrder = 100; this.skyMesh.frustumCulled = false;
    this.scene.add(this.skyMesh); this.skyMat = m;
    this.envScene = new T.Scene();
    const sky = new T.Mesh(this.skyMesh.geometry, m); sky.scale.setScalar(50); this.envScene.add(sky);
  },
  buildGround() {
    // block map data texture (32x32)
    const data = new Uint8Array(32 * 32 * 4), cols = { downtown: [105, 108, 114], old: [96, 88, 80], industrial: [78, 78, 70], harbor: [96, 104, 112], heights: [40, 82, 38], park: [36, 88, 40], horizon: [128, 134, 140], water: [30, 70, 90] };
    for (let j = 0; j < 32; j++) for (let i = 0; i < 32; i++) { const d = districtOf(clamp(i, 0, 23), clamp(j, 0, 23)); const c = cols[d]; const k = (j * 32 + i) * 4; data[k] = c[0]; data[k + 1] = c[1]; data[k + 2] = c[2]; data[k + 3] = d === 'park' || d === 'heights' ? 255 : 0; }
    const tex = new T.DataTexture(data, 32, 32, T.RGBAFormat); tex.magFilter = T.NearestFilter; tex.minFilter = T.NearestFilter; tex.colorSpace = T.SRGBColorSpace; tex.needsUpdate = true; UNI.uBlockMap.value = tex;
    const segs = 150, size = 3600; const geo = new T.PlaneGeometry(size, size, segs, segs); geo.rotateX(-Math.PI / 2);
    const p = geo.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, groundHeight(p.getX(i), p.getZ(i))); geo.computeVertexNormals();
    const mat = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0.0 });
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uBlockMap: UNI.uBlockMap, uParkRect: UNI.uParkRect, uWet: UNI.uWet, uTint: UNI.uTint, uRuin: UNI.uRuin, uLake: UNI.uLake, uNight: UNI.uNight, uToy: UNI.uToy });
      sh.vertexShader = 'varying vec3 vWP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vWP=(modelMatrix*vec4(transformed,1.)).xyz;');
      sh.fragmentShader = `varying vec3 vWP; uniform sampler2D uBlockMap; uniform vec4 uParkRect; uniform vec4 uLake; uniform float uWet,uRuin,uNight,uToy; uniform vec3 uTint;
      float studSh(vec2 p,float P,float R){ vec2 c=fract(p/P)-0.5; float d=length(c)*P; float aa=1.-smoothstep(0.1,0.35,fwidth(p.x)/P); float disc=1.-smoothstep(R*0.88,R,d); float rim=smoothstep(R*0.55,R*0.95,d)*disc; float ld=dot(normalize(c+vec2(1e-4)),vec2(-0.7,0.7)); float ring=smoothstep(R,R+0.04,d)*(1.-smoothstep(R+0.04,R+0.14,d)); return aa*(disc*0.11+rim*0.42*ld-ring*0.24); }
      float gh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float gn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(gh(i),gh(i+vec2(1,0)),f.x),mix(gh(i+vec2(0,1)),gh(i+vec2(1,1)),f.x),f.y);}
      ` + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      float gRough=0.92; float gGlow=0.; float gPud=0.;
      {
        vec2 p=vWP.xz; vec2 cell=floor(p/120.); vec2 loc=p-cell*120.; float rx=min(loc.x,120.-loc.x), rz=min(loc.y,120.-loc.y);
        vec2 bi=cell+12.; vec4 bm=texture2D(uBlockMap,(bi+0.5)/32.); vec3 lot=bm.rgb;
        bool inPark = p.x>uParkRect.x && p.x<uParkRect.z && p.y>uParkRect.y && p.y<uParkRect.w;
        bool roadX=rx<12.; bool roadZ=rz<12.;
        float nz=gn(p*0.4)*0.5+gn(p*2.3)*0.3+gn(p*9.)*0.2;
        vec3 col;
        if(inPark || vWP.y>1.5 && false){ col=mix(vec3(0.05,0.15,0.045),vec3(0.085,0.2,0.06),nz)*(0.8+nz*0.4); float path=0.;
          float c1=abs(p.y-(-780.+170.*sin(p.x*0.012)))-2.4; float c2=abs(p.x-(-60.+190.*sin(p.y*0.011)))-2.4; float c3=abs(length(p-vec2(-60.,-780.))-165.)-2.2;
          path=1.-smoothstep(0.,0.9,min(min(c1,c2),c3)); col=mix(col,vec3(0.55,0.5,0.42)*(0.8+nz*0.3),path);
          vec2 lq=(p-uLake.xy)/uLake.zw; float lr=length(lq); col=mix(col,vec3(0.6,0.55,0.4),smoothstep(1.25,1.0,lr)*smoothstep(0.9,1.0,lr)); gRough=0.95; }
        else if(roadX||roadZ){
          col=vec3(0.07,0.072,0.08)*(0.8+nz*0.5); gRough=0.62;
          { float grain=gn(p*21.)*0.5+gn(p*53.)*0.5; col*=0.86+grain*0.3;
            float dcl=roadX&&!roadZ?rx:(roadZ&&!roadX?rz:99.);
            float wear=exp(-pow((dcl-3.)/1.7,2.))+exp(-pow((dcl-9.)/1.7,2.)); col*=1.-0.16*wear; gRough-=0.14*wear;
            float pch=smoothstep(0.7,0.74,gn(p*0.11+3.7)); col*=1.-0.05*pch; gRough+=0.06*pch;
            float crk=1.-smoothstep(0.0,0.012,abs(gn(p*0.55)-0.5)); crk*=smoothstep(0.45,0.75,gn(p*0.05)); col*=1.-0.22*crk;
            float oil=smoothstep(0.62,0.72,gn(p*0.32+11.)); col*=1.-0.07*oil*step(dcl,10.); gRough-=0.12*oil;
            float pud=smoothstep(0.5,0.62,gn(p*0.045)*0.55+gn(p*0.16)*0.45); gPud=pud; }
          float ax=rx, az=rz; // distances from centre lines
          if(roadX && !roadZ){ float dsh=step(fract(p.y/7.),0.55); if(ax<0.35||(ax>0.55&&ax<0.9)) col=vec3(0.56,0.43,0.07); if(ax>5.8&&ax<6.1) col=mix(col,vec3(0.45),dsh); if(ax>11.0&&ax<11.35) col=vec3(0.44); }
          else if(roadZ && !roadX){ float dsh=step(fract(p.x/7.),0.55); if(az<0.35||(az>0.55&&az<0.9)) col=vec3(0.56,0.43,0.07); if(az>5.8&&az<6.1) col=mix(col,vec3(0.45),dsh); if(az>11.0&&az<11.35) col=vec3(0.44); }
          else { // intersection: zebra crossings
            float zx=step(fract(p.x/1.4),0.55), zz=step(fract(p.y/1.4),0.55);
            if(rz>8.6 && rx<10.) col=mix(col,vec3(0.46),zx); if(rx>8.6 && rz<10.) col=mix(col,vec3(0.46),zz); gRough=0.7; }
          if(vWP.y>3.0) col*=0.9;
        } else {
          bool sw = rx<15.6||rz<15.6; col = bm.a>0.5? vec3(0.09,0.2,0.075)*(0.7+nz*0.6) : lot*0.55*(0.8+nz*0.4);
          if(!sw && bm.a<=0.5){ // lot surface variety, hashed per block
            float bh=gh(bi*1.37+4.1); vec2 q=p; float fine=gn(p*3.1)*0.5+gn(p*11.)*0.5;
            if(bh<0.38){ vec2 tc=floor(q/3.5); float tv=gh(tc+bi*7.); vec2 tf=fract(q/3.5); float seam=1.-step(0.035,min(min(tf.x,1.-tf.x),min(tf.y,1.-tf.y))*3.5/1.0); col=vec3(0.27,0.265,0.255)*(0.9+tv*0.16)*(0.92+fine*0.14); col*=1.-0.35*seam; gRough=0.85; }
            else if(bh<0.7){ col=vec3(0.085,0.088,0.095)*(0.85+fine*0.35); float st=step(fract(q.x/3.0),0.045)*step(fract(q.y/22.),0.45); col=mix(col,vec3(0.34),st*0.8); float oil=smoothstep(0.66,0.76,gn(p*0.2+bi)); col*=1.-0.25*oil; gRough=0.7; }
            else { col=mix(vec3(0.17,0.14,0.1),vec3(0.22,0.2,0.16),fine)*(0.85+nz*0.3); gRough=0.97; }
            col=mix(col,col*(lot/max(0.001,dot(lot,vec3(0.333)))),0.18);
          }
          if(sw){ col=vec3(0.42,0.42,0.43)*(0.85+nz*0.3); float jx=step(fract(p.x/3.),0.03)+step(fract(p.y/3.),0.03); col*=1.-0.15*jx; gRough=0.8; if(rx<12.5||rz<12.5) col*=0.75; }
        }
        if(uToy>0.5 && !(roadX||roadZ)){ float sp=(inPark||bm.a>0.5||rx<15.6||rz<15.6)?0.5:0.8; col*=1.+studSh(p,sp,sp*0.3); col=mix(vec3(dot(col,vec3(0.333))),col,1.25); gRough*=0.7; }
        // wet / ruin
        col*=mix(1.,0.78,uWet)*(1.-0.35*gPud*uWet); gRough=mix(gRough,min(gRough,0.2),uWet*(0.35+0.65*gn(p*0.08))); gRough=mix(gRough,0.03,gPud*uWet);
        col=mix(col,vec3(dot(col,vec3(0.33)))*vec3(0.8,0.55,0.5),uRuin*0.8)*uTint;
        diffuseColor.rgb=col;
      }`).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor=gRough;');
    };
    this.ground = new T.Mesh(geo, mat); this.ground.receiveShadow = true; this.group.add(this.ground);
  },
  interiorLit(on) { this.interiorGroup = on ? (G.interior || true) : null; },
  buildWater() {
    // Two scrolling bands from one tileable, deterministic slope texture. World-space
    // addressing keeps the ripple scale consistent from the fountain to the bay.
    const side = 256, data = new Uint8Array(side * side * 4), random = mulberry32(607);
    const height = new Float32Array(side * side);
    for (let i = 0; i < 18; ++i) {
      const a = random() * TAU, f = 2 + i * .83, phase = random() * TAU;
      const dx = Math.round(Math.cos(a) * f), dy = Math.round(Math.sin(a) * f);
      for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
        height[x + y * side] += Math.sin((x * dx + y * dy) * TAU / side + phase) / f;
      }
    }
    const at = (x, y) => height[((x + side) % side) + ((y + side) % side) * side];
    for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
      const i = (x + y * side) * 4;
      data[i] = clamp(128 + 530 * (at(x - 1, y) - at(x + 1, y)), 0, 255);
      data[i + 1] = clamp(128 + 530 * (at(x, y - 1) - at(x, y + 1)), 0, 255);
      data[i + 2] = clamp(128 + 95 * at(x, y), 0, 255); data[i + 3] = 255;
    }
    const tex = new T.DataTexture(data, side, side);
    tex.wrapS = tex.wrapT = T.RepeatWrapping; tex.generateMipmaps = true;
    tex.minFilter = T.LinearMipmapLinearFilter; tex.magFilter = T.LinearFilter; tex.needsUpdate = true;
    const sky = this.skyMat.uniforms;
    const mat = this.waterMat = new T.ShaderMaterial({
      uniforms: {
        uTime: UNI.uTime, uNight: UNI.uNight, uTint: UNI.uTint, uWet: UNI.uWet,
        uHor: sky.uHor, uTop: sky.uTop, uFlash: sky.uFlash, uCloud: sky.uCloud,
        uLight: { value: this.sunDir }, uColor: { value: this.sun.color },
        uHaze: { value: this.scene.fog.color }, uDensity: { value: 0 }, uMap: { value: tex }, uCheap: { value: false },
      },
      vertexShader: `
        varying vec3 vWorld; varying vec2 vDisc; varying float vRadius;
        void main(){
          vec4 p=modelMatrix*vec4(position,1.);
          vWorld=p.xyz; vRadius=length(modelMatrix[0].xyz); vDisc=uv*2.-1.;
          gl_Position=projectionMatrix*viewMatrix*p;
        }`,
      fragmentShader: `
        varying vec3 vWorld; varying vec2 vDisc; varying float vRadius;
        uniform float uTime,uWet,uNight,uCloud,uFlash,uDensity;
        uniform vec3 uLight,uColor,uHor,uTop,uTint,uHaze;
        uniform sampler2D uMap; uniform bool uCheap;
        void main(){
          vec3 toEye=cameraPosition-vWorld; float dist=length(toEye);
          vec3 view=toEye/max(.01,dist);
          bool basin=vWorld.y>1.;
          vec2 p=vWorld.xz*(basin ? .34 : .14);
          vec3 a=texture2D(uMap,p+uTime*vec2(.031,-.023)).xyz-.5;
          vec3 b=vec3(0.);
          if(!uCheap) b=texture2D(uMap,p.yx*1.84+uTime*vec2(-.049,.036)).yxz-.5;
          // For the polygonal bowls measure to a straight rim, not its circumscribed circle.
          float radial=length(vDisc)*vRadius;
          if(basin){
            float sector=6.283185/14.;
            radial*=cos(mod(atan(vDisc.y,vDisc.x+.000001)-1.570796,sector)-.5*sector)/cos(.5*sector);
          }
          vec2 slope=(a.xy+b.xy*.55)*(.40+.10*uWet);
          if(basin) slope+=.14*sin(radial*10.-5.4*uTime)*vDisc;
          vec3 n=normalize(vec3(slope.x,1.,slope.y));
          vec3 r=reflect(-view,n);
          float fresnel=.064+.71*pow(1.-clamp(dot(view,n),0.,1.),4.);
          vec3 sky=mix(uHor,uTop,smoothstep(.0,.76,max(0.,r.y)));
          // Darker reflections below the horizon break up the far shoreline.
          sky*=mix(vec3(.082,.235,.31),vec3(.56,.83,.96),smoothstep(-.035,.27,r.y));
          float glint=max(0.,dot(r,uLight));
          sky+=uColor*(pow(glint,72.)*.56+pow(glint,480.)*5.)*(1.-uCloud);
          float shore=vRadius>1. ? vRadius-radial : 20.;
          float shallow=1.-smoothstep(0.,basin?1.2:6.,shore);
          vec3 water=mix(vec3(.006,.115,.178),vec3(.018,.36,.37),shallow*.8+(basin ? .18 : 0.));
          water*= (1.+.7*a.z+.38*b.z)*(1.-.67*uNight)*(1.-.30*uCloud);
          vec3 col=mix(water,sky,fresnel);
          float foam=1.-smoothstep(.03,.13+.24*(1.+a.z+b.z),shore);
          if(!uCheap){
            float ring=sin(shore*14.+a.z*3.+uTime*2.);
            foam+=smoothstep(.64,.93,ring)*(1.-smoothstep(.02,.89,shore))*.42;
            if(basin && vRadius>8.) foam+=1.-smoothstep(.0,.52,abs(radial-6.1+a.z*.48));
          }
          foam=clamp(foam*(.91+a.z+b.z*.66),0.,1.);
          col=mix(col,vec3(.68,.94,1.)*(1.-.57*uNight),foam);
          col=(col+vec3(.42,.61,.87)*uFlash)*uTint;
          gl_FragColor=vec4(mix(uHaze,col,exp(-uDensity*uDensity*dist*dist)),1.);
        }`,
    });
    const sheet = (geo, x, y, z, rx = 1, rz = 1) => {
      const m = new T.Mesh(geo, mat); m.rotation.x = -Math.PI / 2;
      m.scale.set(rx, rz, 1); m.position.set(x, y, z); this.group.add(m); return m;
    };
    const plane = (x0, z0, x1, z1) => sheet(new T.PlaneGeometry(x1 - x0, z1 - z0), (x0 + x1) / 2, .06, (z0 + z1) / 2);
    plane(RIVER.x0, -1700, RIVER.x1, 1700); plane(948, 360, 1800, 1800);
    plane(-120, 1200, RIVER.x0, 1800); plane(RIVER.x0, 1700, 948, 1800);
    sheet(new T.CircleGeometry(1, 128), LAKE.x, .06, LAKE.z, LAKE.rx, LAKE.rz);
    // Match the existing fourteen-sided bowls in City.landmark without touching its instances.
    const bowl = new T.CircleGeometry(1, 14, Math.PI / 2);
    for (const [y, radius] of [[1.24, 8.3], [1.75, 3], [4.37, 1.7]]) {
      this.water.push(sheet(bowl, bc(12), y, bc(12), radius, radius));
    }
    this.spray = FX.fountainSpray(this.group, bc(12), bc(12));
  },
  buildMountains() {
    if (Assets.has('mountain_ring')) { const m = Assets.make('mountain_ring', { shadow: false }); m.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; o.frustumCulled = false; } }); this.mountains = m; this.group.add(m); return; }
    const g = new T.RingGeometry(1750, 3300, 96, 8, 0, TAU); g.rotateX(-Math.PI / 2); const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z), f = (r - 1750) / 1550; const a = Math.atan2(z, x); p.setY(i, (Math.sin(a * 7) * 90 + Math.sin(a * 17 + 1) * 50 + Math.sin(a * 3) * 120 + 160) * Math.sin(Math.min(1, f * 2.2) * Math.PI * 0.5) * (f < 0.1 ? f * 10 : 1) - 8); }
    g.computeVertexNormals(); const m = new T.Mesh(g, new T.MeshStandardMaterial({ color: 0x2c3a35, roughness: 1, flatShading: true })); this.mountains = m; this.group.add(m);
  },
  buildRain() {
    const rand = mulberry32(302), count = 2400;
    const pos = new Float32Array(count * 6), tip = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) {
      const x = rand() * 48, y = rand() * 23, z = rand() * 48;
      pos.set([x, y, z, x, y, z], i * 6); tip[i * 2 + 1] = 1;
    }
    // World-anchored wrapping avoids the old camera-locked streaks. Fade both the
    // near-camera drops and the box boundary. No random numbers or buffer uploads per tick.
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setAttribute('tip', new T.BufferAttribute(tip, 1));
    const uniforms = { uTime: UNI.uTime, uNight: UNI.uNight, uRain: { value: 0 }, uFlash: this.skyMat.uniforms.uFlash };
    this.rainLines = new T.LineSegments(geo, new T.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms,
      vertexShader: `
        attribute float tip; uniform float uTime,uRain; varying float vAlpha;
        void main(){
          float seed=fract(position.x*.455+position.y*.62);
          vec3 span=vec3(48.,23.,48.);
          vec3 wind=vec3(-.18,-1.,.036);
          vec3 fall=position+wind*(16.+7.*seed)*uTime;
          vec3 p=mod(fall-cameraPosition+span*.5,span)-span*.5;
          float d=length(p);
          vAlpha=(.23+.33*seed)*(.34+.66*tip)*uRain*smoothstep(1.7,5.,d)
            *(1.-smoothstep(16.,24.,d))*(1.-smoothstep(8.,11.5,abs(p.y)));
          p+=wind*(.36+.63*seed)*tip;
          gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+p,1.);
        }`,
      fragmentShader: `
        uniform float uFlash,uNight; varying float vAlpha;
        void main(){ gl_FragColor=vec4(vec3(.53,.78,1.)*(1.-.38*uNight+uFlash),vAlpha); }`,
    }));
    this.rainLines.frustumCulled = false; this.rainLines.visible = false;
    this.rainLines.renderOrder = 5; this.scene.add(this.rainLines);
    this.splashes = FX.rainSplashes(this.group, uniforms);
  },
  updateWater(cam, rain) {
    const cheap = Settings.quality === 'low' || Game.perfLight, reduced = Settings.reduceFx;
    const u = this.waterMat.uniforms;
    u.uCheap.value = cheap; u.uDensity.value = this.scene.fog.density;
    const pos = cam.position, d2 = pos.distanceToSquared(this.spray.position);
    this.spray.visible = !cheap && !reduced && d2 < 125 * 125;
    for (let i = 0; i < this.water.length; i++) this.water[i].visible = !cheap && d2 < 150 * 150;
    const lines = this.rainLines;
    lines.visible = rain > .03 && !this.interiorGroup;
    this.splashes.visible = lines.visible && !cheap && !reduced && pos.y > 0 && pos.y < 12;
    if (lines.visible) {
      lines.material.uniforms.uRain.value = Math.sqrt(rain);
      lines.geometry.setDrawRange(0, cheap || reduced ? 1500 : 4800);
    }
  },
  setQuality(q) {
    Settings.quality = q;
    const r = this.renderer, cap = q === 'ultra' ? 2 : q === 'high' ? 1.5 : q === 'medium' ? 1 : .75;
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, cap) * (Settings.scale || 1));
    const sq = Settings.shadowQ, shadow = this.sun.shadow;
    const auto = q === 'ultra' ? 4096 : q === 'high' ? 2048 : 1024;
    const sz = sq === 'high' ? 4096 : sq === 'medium' ? 2048 : sq === 'low' ? 1024 : auto;
    this.sun.castShadow = Settings.shadows && !Settings.perfLight && q !== 'low';
    if (shadow.map && (shadow.mapSize.x !== sz || !this.sun.castShadow)) {
      shadow.map.dispose(); shadow.map = null;
    }
    shadow.mapSize.set(sz, sz); r.shadowMap.enabled = this.sun.castShadow;
    this.drawScale = q === 'low' ? .6 : q === 'medium' ? .8 : 1;
    if (Game.composer) Game.resize();
  },
  // --- sky colours across the day ---
  KEYS: [
    { h: 0, top: [0.012, 0.02, 0.07], hor: [0.04, 0.06, 0.14], sun: 0.0, amb: 0.38, fog: [0.03, 0.05, 0.1] },
    { h: 4.8, top: [0.015, 0.03, 0.09], hor: [0.06, 0.08, 0.17], sun: 0.0, amb: 0.4, fog: [0.05, 0.07, 0.14] },
    { h: 6.1, top: [0.2, 0.28, 0.55], hor: [1.0, 0.5, 0.28], sun: 1.4, amb: 0.7, fog: [0.7, 0.5, 0.42] },
    { h: 8, top: [0.12, 0.35, 0.8], hor: [0.62, 0.78, 0.95], sun: 3.1, amb: 0.95, fog: [0.6, 0.72, 0.85] },
    { h: 13, top: [0.1, 0.32, 0.85], hor: [0.55, 0.75, 0.98], sun: 3.5, amb: 1.0, fog: [0.58, 0.72, 0.88] },
    { h: 17, top: [0.13, 0.3, 0.72], hor: [0.8, 0.72, 0.65], sun: 3.0, amb: 0.9, fog: [0.7, 0.66, 0.62] },
    { h: 18.4, top: [0.18, 0.18, 0.42], hor: [1.0, 0.38, 0.18], sun: 1.2, amb: 0.65, fog: [0.7, 0.42, 0.32] },
    { h: 19.8, top: [0.03, 0.05, 0.14], hor: [0.14, 0.12, 0.25], sun: 0.0, amb: 0.42, fog: [0.1, 0.1, 0.2] },
    { h: 24, top: [0.012, 0.02, 0.07], hor: [0.04, 0.06, 0.14], sun: 0.0, amb: 0.38, fog: [0.03, 0.05, 0.1] },
  ],
  // Reuse the interpolated colours. Values are scene-linear, including the horizon and haze.
  daylight: { top: new C3(), hor: new C3(), fog: new C3(), sun: 0, amb: 0 },
  sample(h) {
    const K = this.KEYS, s = this.daylight;
    let i = 1;
    while (i < K.length - 1 && h > K[i].h) i++;
    const a = K[i - 1], b = K[i], t = smooth(sat((h - a.h) / (b.h - a.h)));
    s.top.fromArray(a.top).lerp(this._key.fromArray(b.top), t);
    s.hor.fromArray(a.hor).lerp(this._key.fromArray(b.hor), t);
    s.fog.fromArray(a.fog).lerp(this._key.fromArray(b.fog), t);
    s.sun = lerp(a.sun, b.sun, t); s.amb = lerp(a.amb, b.amb, t);
    return s;
  },
  _key: new C3(),
  setTime(h) { this.hour = ((h % 24) + 24) % 24; this.envT = 99; },
  setWeather(w, instant) {
    this.targetWeather = w;
    if (instant) {
      if (w !== this.weather) this.envT = 99;
      this.weather = w; UNI.uWet.value = smooth(sat(w - 1));
    }
  },
  // In r170 PMREM.fromScene always uses 256px faces. A reusable cube makes reflection quality
  // affect the real work and keeps the output texture stable across sky refreshes.
  reflections: { low: { size: 64, every: 40 }, medium: { size: 128, every: 20 }, high: { size: 256, every: 12 } },
  reflCfg() {
    const q = Settings.quality, cfg = this.reflections;
    if (q === 'low' || Settings.perfLight) return cfg.low;
    return cfg[Settings.reflQ] || (q === 'medium' ? cfg.medium : cfg.high);
  },
  updateEnv(force) {
    const cf = this.reflCfg();
    if (!this.pmrem || (!force && this.envT < cf.every)) return;
    this.envT = 0;
    if (this.envSize !== cf.size) {
      if (this.envCube) { this.envCube.dispose(); this.envRT.dispose(); this.envRT = null; }
      this.envSize = cf.size;
      this.envCube = new T.WebGLCubeRenderTarget(cf.size, { type: T.HalfFloatType, depthBuffer: false });
      this.envCamera = new T.CubeCamera(0.1, 100, this.envCube);
    }
    const probe = this.skyMat.uniforms.uProbe;
    probe.value = true;
    try { this.envCamera.update(this.renderer, this.envScene); } finally { probe.value = false; }
    this.envRT = this.pmrem.fromCubemap(this.envCube.texture, this.envRT);
    this.scene.environment = this.envRT.texture;
  },
  setDimension(name) {
    this.dimension = name; const ruin = name === 'ruin', alt = name === 'alt', field = name === 'field';
    UNI.uRuin.value = ruin ? 1 : 0; UNI.uGlitch.value = alt ? 1 : 0; UNI.uTint.value.set(alt ? 0.8 : field ? 0.6 : 1, alt ? 0.55 : field ? 0.5 : 1, alt ? 1.25 : field ? 1.3 : 1);
    this.skyMat.uniforms.uField.value = field ? 1 : 0; City.setRuin(ruin); this.envT = 99; G.dimension = name;
    if (ruin) { this.setTime(17.8); this.setWeather(1, true); } if (alt) { this.setTime(22.5); this.setWeather(0, true); } if (field) { this.setTime(2); this.setWeather(0, true); }
  },
  _sunRight: new V3(), _sunUp: new V3(),
  followSun(p) {
    const dir = this.sunDir, target = this.sun.target.position.copy(p);
    if (this.sun.castShadow) {
      // Snap on the shadow camera's two axes, including on rooftops. The old 4m world
      // grid and 60cm normal offset made shoe-sized shadows swim and detach.
      const shadow = this.sun.shadow, step = 2 * shadow.camera.right / shadow.mapSize.x;
      const right = this._sunRight.set(dir.z, 0, -dir.x).normalize();
      const up = this._sunUp.crossVectors(dir, right);
      const x = p.dot(right), y = p.dot(up);
      target.addScaledVector(right, Math.round(x / step) * step - x);
      target.addScaledVector(up, Math.round(y / step) * step - y);
    }
    this.sun.position.copy(target).addScaledVector(dir, 280);
  },
  lightSky(cam) {
    const sm = this.sample(this.hour), u = this.skyMat.uniforms;
    const cloud = sat(this.weather * .52), storm = sat(this.weather - 2), rain = sat(this.weather - 1);
    const cheap = Game.perfLight || Settings.quality === 'low';
    const inside = !!this.interiorGroup;
    // Incline the solar path so the noon key still models vertical surfaces. Keep the sky's
    // actual sun below the horizon at night. The same shadow map lights the opposite moon.
    const a = (this.hour - 6.2) * Math.PI / 12, h = Math.sin(a), east = Math.cos(a);
    const night = 1 - smooth(sat((h + .34) / .52)), gold = 1 - smooth(sat(h / .75));
    UNI.uNight.value = night;
    u.uSun.value.set(.34 * east - .67 * h, .702 * h + .13 * east * east, -.94 * east - .242 * h).normalize();
    u.uSunCol.value.setRGB(1, .895 - .47 * gold, .716 - .56 * gold);
    u.uCloud.value = .08 + .75 * cloud + .17 * storm;
    const sky = u.uTop.value.copy(sm.top), horizon = u.uHor.value.copy(sm.hor);
    const fog = this.scene.fog.color.copy(sm.fog);
    sky.lerp(this._key.setRGB(.112, .212, .37).multiplyScalar(1 - .92 * night), cloud * .78);
    horizon.lerp(this._key.setRGB(.435, .585, .77).multiplyScalar(1 - .89 * night), cloud * .84);
    fog.lerp(this._key.setRGB(.35, .51, .67).multiplyScalar(1 - .88 * night), cloud * .82);
    sky.multiplyScalar(1 - .4 * storm); horizon.multiplyScalar(1 - .31 * storm);
    this.scene.fog.density = (.00120 + .00111 * cloud + .00134 * rain + .00048 * night)
      * (this.dimension === 'ruin' ? 2.2 : 1) * (inside ? .2 : 1) * (cheap ? 1.4 : 1);
    this.scene.background = null; this.skyMesh.position.copy(cam.position);

    // Let the warm key fade before the cooler key rises. The sun and moon share one light.
    const moon = smooth(sat((-h - .165) / .25));
    this.sunDir.copy(u.uSun.value).multiplyScalar(1 - 2 * moon);
    this.sunDir.y = Math.max(.19, this.sunDir.y);
    this.sunDir.z -= .3 * moon * (1 - moon); this.sunDir.normalize();
    this.sun.color.copy(u.uSunCol.value).lerp(this._key.setRGB(.84, .91, 1), cloud * .8)
      .lerp(this._key.setRGB(.39, .60, 1), moon);
    const key = sm.sun * (1.19 + .17 * gold) * smooth(sat((h + .238) / .165));
    this.sun.intensity = inside ? 0 : (key * (1 - cloud * .78) + 1.65 * moon * (1 - .57 * cloud))
      * (this.dimension === 'field' ? .5 : 1);
    this.sun.shadow.intensity = (1 - .27 * cloud) * (1 - .20 * moon);
    this.scene.environmentIntensity = inside ? .08 : (this.envInt ?? (.52 + .12 * cloud + .22 * night));

    // Diffuse fill is independent of sky brightness so streets remain legible in the rain.
    this.hemi.color.setRGB(.43, .64, 1).lerp(this._key.setRGB(.7, .82, 1), cloud * .75)
      .lerp(this._key.setRGB(.26, .48, .84), night);
    this.hemi.groundColor.setRGB(.44, .31, .245).lerp(this._key.setRGB(.23, .205, .26), night);
    this.hemi.intensity = lerp(sm.amb * (.8 + .84 * cloud), 1.34 + .22 * rain, night)
      * (inside ? .2 : 1) * (cheap ? 1.14 : 1);
    if (City.lampPool) {
      const power = inside ? 0 : night * (1 - .6 * UNI.uRuin.value);
      City.lampPool.material.opacity = power * .53;
      City.lampPool.visible = power > .015;
      if (City.lampHaze) City.lampHaze.visible = City.lampPool.visible && !cheap;
      if (City.lampF) City.lampMat.color.setRGB(1 + 4 * power, .8 + 2.05 * power, .5 + .59 * power);
    }
  },
  update(dt, cam, player) {
    Assets.cull(cam.position, G.rawDt || 0.016);
    if (City.kitMeshes && (this._kc = (this._kc || 0) + dt) > 0.25) { this._kc = 0; City.kitDistCull(cam.position); }
    if ((this._pc = (this._pc || 0) + dt) > 0.3 && City.props) { this._pc = 0; const lo = Game.perfLight || Settings.quality === 'low', far = lo ? 120 : Settings.quality === 'medium' ? 150 : 240, f2 = far * far, cx = cam.position.x, cz = cam.position.z;
      for (const p of City.props) { const m = p.mesh; if (!m) continue; const dx = p.x - cx, dz = p.z - cz; m.visible = p.alive !== false && dx * dx + dz * dz < f2; } }
    try { City.winTick(G.rawDt || 0.016, cam.position.x, cam.position.z); } catch (e) { City.kitMat && console.warn('win', e); City._wi = null; }
    UNI.uTime.value += dt;
    if (!this.freezeTime && G.state !== 'menu') this.hour = (this.hour + this.timeRate * dt) % 24; else if (G.state === 'menu') this.hour = (this.hour + this.timeRate * 0.5 * dt) % 24;
    this.envT += dt;
    // weather drift
    this.weatherT -= dt; if (this.weatherT <= 0 && !this.stormLock && G.state === 'play' && !G.interior) { this.weatherT = rnd(90, 240); this.targetWeather = pick([0, 0, 1, 2, 3, 0, 1]); }
    this.weather = damp(this.weather, this.targetWeather, 0.35, dt);
    const rain = sat((this.weather - 1.15) / 1.15), u = this.skyMat.uniforms;
    this.lightSky(cam);
    // lightning
    if (this.weather > 2.2 && !this.interiorGroup) { this.lightningT -= dt; if (this.lightningT <= 0) { this.lightningT = rnd(3, 11); this.strike(player); } }
    this.flash = Math.max(0, this.flash - dt * 3.2); u.uFlash.value = this.flash * 0.9; this.hemi.intensity += this.flash * 3;
    UNI.uWet.value = damp(UNI.uWet.value, smooth(sat(this.weather - 1)), rain > .05 ? .62 : .08, dt); UNI.uToy.value = Settings.toy === false ? 0 : 1;
    this.updateWater(cam, rain);
    this.rain = rain;
    // sun & shadow follow player
    const pp = player ? player.pos : cam.position;
    this.followSun(pp);
    if (this.playerLight && player) { this.playerLight.position.set(pp.x, pp.y + 1.5, pp.z); }
    this.updateEnv(false);
  },
  strike(player) {
    this.flash = 1; if (Settings.flashing === false) this.flash = 0.35; const p = (player ? player.pos : this.camera.position); const a = rnd(0, TAU), d = rnd(150, 900);
    const top = new V3(p.x + Math.cos(a) * d, 320, p.z + Math.sin(a) * d), bot = new V3(top.x + rnd(-30, 30), 0, top.z + rnd(-30, 30));
    FX.bolt(top, bot, 0xddeeff, 0.3, 14); FX.bolt(top, bot.clone().add(new V3(rnd(-40, 40), 0, rnd(-40, 40))), 0xaaccff, 0.22, 20); Timers.after(d / 340 * 0.6, () => Snd.sfx('thunder', clamp(1.2 - d / 1000, 0.3, 1)));
  },
};
