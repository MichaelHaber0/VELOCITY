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
    const sc = this.sun.shadow.camera; sc.left = -90; sc.right = 90; sc.top = 90; sc.bottom = -90; sc.near = 10; sc.far = 600; this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.6;
    this.playerLight = new T.PointLight(0x66ccff, 0, 18, 2); scene.add(this.playerLight);
    this.buildSky(); this.buildGround(); this.buildWater(); this.buildRain(); this.buildMountains();
    this.pmrem = new T.PMREMGenerator(renderer); this.updateEnv(true);
    this.setQuality(Settings.quality);
  },
  buildSky() {
    const m = new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false, fog: false,
      uniforms: { uTop: { value: new C3(0.1, 0.3, 0.8) }, uHor: { value: new C3(0.6, 0.75, 0.95) }, uSun: { value: new V3(0, 1, 0) }, uNight: UNI.uNight, uTime: UNI.uTime, uCloud: { value: 0.3 }, uFlash: { value: 0 }, uSunCol: { value: new C3(1, 0.9, 0.7) }, uRuin: UNI.uRuin, uTint: UNI.uTint, uField: { value: 0 } },
      vertexShader: 'varying vec3 vD; void main(){ vD=normalize(position); vec4 p=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*p; gl_Position.z=gl_Position.w*0.99999; }',
      fragmentShader: `varying vec3 vD; uniform vec3 uTop,uHor,uSun,uSunCol,uTint; uniform float uNight,uTime,uCloud,uFlash,uRuin,uField;
      float h21(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
      float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n2(p);p*=2.03;a*=.5;}return s;}
      void main(){
        vec3 d=normalize(vD); float e=d.y; float t=pow(sat(1.-max(e,0.)),2.2);
        vec3 col=mix(uTop,uHor,t);
        float sd=max(dot(d,uSun),0.); col+=uSunCol*(pow(sd,900.)*6.+pow(sd,24.)*0.35+pow(sd,4.)*0.12)*(1.-uNight*0.8);
        // moon
        vec3 md=normalize(vec3(-uSun.x,abs(uSun.y)*0.6+0.35,-uSun.z)); float mm=max(dot(d,md),0.); col+=vec3(0.75,0.82,1.)*(smoothstep(0.9993,0.9997,mm)*1.5+pow(mm,60.)*0.1)*uNight;
        // stars
        if(e>0.){ vec2 sp=d.xz/(e+0.35)*140.; vec2 ip=floor(sp); float r=h21(ip); float s=step(0.985,r)*smoothstep(0.5,0.,length(fract(sp)-0.5)); col+=vec3(s)*uNight*(0.5+0.5*sin(uTime*2.+r*50.))*(0.8+uField*2.); }
        // clouds
        if(e>0.01){ vec2 cp=d.xz/(e+0.12)*1.3+vec2(uTime*0.01,uTime*0.004); float c=fbm(cp); c=smoothstep(0.55-uCloud*0.35,0.95-uCloud*0.2,c)*smoothstep(0.0,0.15,e);
          vec3 cc=mix(vec3(1.),vec3(0.28,0.3,0.36),uCloud*0.9); cc*=mix(vec3(1.),uHor*1.5+0.2,0.35); cc=mix(cc,cc*0.15+uHor*0.2,uNight); cc+=uSunCol*pow(sd,6.)*0.4*(1.-uNight);
          col=mix(col,cc,c*(0.5+uCloud*0.5)); }
        col+=vec3(0.7,0.8,1.)*uFlash;
        col=mix(col,vec3(dot(col,vec3(0.33)))*vec3(1.1,0.6,0.5),uRuin*0.75);
        col*=uTint;
        gl_FragColor=vec4(col,1.);
      }`.replace(/sat\(/g, 'clamp01('),
    });
    m.fragmentShader = 'float clamp01(float x){return clamp(x,0.,1.);}\n' + m.fragmentShader;
    this.skyMesh = new T.Mesh(new T.SphereGeometry(1, 32, 16), m); this.skyMesh.scale.setScalar(4000); this.skyMesh.renderOrder = -10; this.skyMesh.frustumCulled = false; this.scene.add(this.skyMesh);
    this.skyMat = m;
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
    const c = makeCanvas(256, 256, (g, w, h) => { const im = g.createImageData(w, h); const hf = new Float32Array(w * h); for (let o = 0; o < 4; o++) { const f = 2 << o, ph = Math.random() * 6; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) hf[y * w + x] += Math.sin((x / w) * TAU * f + ph + Math.sin((y / h) * TAU * f * 0.5) * 2) * Math.cos((y / h) * TAU * (f + 1) + ph) / (1 + o); } for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const l = hf[y * w + (x - 1 + w) % w], r = hf[y * w + (x + 1) % w], u = hf[((y - 1 + h) % h) * w + x], d = hf[((y + 1) % h) * w + x]; const k = (y * w + x) * 4; im.data[k] = 128 + (l - r) * 40; im.data[k + 1] = 128 + (u - d) * 40; im.data[k + 2] = 255; im.data[k + 3] = 255; } g.putImageData(im, 0, 0); });
    const nm = new T.CanvasTexture(c); nm.wrapS = nm.wrapT = T.RepeatWrapping; nm.repeat.set(60, 60); this.waterNormal = nm;
    const mat = new T.MeshStandardMaterial({ color: 0x1b5d77, roughness: 0.1, metalness: 0.05, normalMap: nm, normalScale: new T.Vector2(0.9, 0.9), transparent: true, opacity: 0.94, envMapIntensity: 1.6 });
    mat.onBeforeCompile = (sh) => { // second, finer normal layer scrolling the other way
      sh.uniforms.uTime = UNI.uTime;
      sh.fragmentShader = 'uniform float uTime;\n' + sh.fragmentShader.replace('#include <normal_fragment_maps>', `
        { vec3 m1 = texture2D(normalMap, vNormalMapUv).xyz * 2. - 1.; vec3 m2 = texture2D(normalMap, vNormalMapUv * 2.7 + vec2(uTime * 0.012, -uTime * 0.009)).xyz * 2. - 1.;
          vec3 mapN = normalize(vec3(m1.xy + m2.xy * 0.7, m1.z)); mapN.xy *= normalScale; normal = normalize(tbn * mapN); }`);
    };
    const mk = (x0, z0, x1, z1) => { const m = new T.Mesh(new T.PlaneGeometry(x1 - x0, z1 - z0), mat); m.rotation.x = -Math.PI / 2; m.position.set((x0 + x1) / 2, 0.06, (z0 + z1) / 2); this.group.add(m); return m; };
    mk(RIVER.x0, -1700, RIVER.x1, 1700); mk(948, 360, 1800, 1800); mk(-120, 1200, 1800, 1800);
    const lake = new T.Mesh(new T.CircleGeometry(1, 48), mat); lake.rotation.x = -Math.PI / 2; lake.scale.set(LAKE.rx, LAKE.rz, 1); lake.position.set(LAKE.x, 0.06, LAKE.z); this.group.add(lake);
    // lake circle is in XY before rotation, scale x/y -> after rotate X, y scale maps to z
    this.waterMat = mat;
  },
  buildMountains() {
    if (Assets.has('mountain_ring')) { const m = Assets.make('mountain_ring', { shadow: false }); m.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; o.frustumCulled = false; } }); this.mountains = m; this.group.add(m); return; }
    const g = new T.RingGeometry(1750, 3300, 96, 8, 0, TAU); g.rotateX(-Math.PI / 2); const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z), f = (r - 1750) / 1550; const a = Math.atan2(z, x); p.setY(i, (Math.sin(a * 7) * 90 + Math.sin(a * 17 + 1) * 50 + Math.sin(a * 3) * 120 + 160) * Math.sin(Math.min(1, f * 2.2) * Math.PI * 0.5) * (f < 0.1 ? f * 10 : 1) - 8); }
    g.computeVertexNormals(); const m = new T.Mesh(g, new T.MeshStandardMaterial({ color: 0x2c3a35, roughness: 1, flatShading: true })); this.mountains = m; this.group.add(m);
  },
  buildRain() {
    const N = 3500, pos = new Float32Array(N * 6); for (let i = 0; i < N; i++) { const x = rnd(-40, 40), y = rnd(0, 40), z = rnd(-40, 40); pos.set([x, y, z, x, y - 1.2, z], i * 6); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); this.rainLines = new T.LineSegments(g, new T.LineBasicMaterial({ color: 0xaac4dd, transparent: true, opacity: 0.35, depthWrite: false })); this.rainLines.frustumCulled = false; this.rainLines.visible = false; this.scene.add(this.rainLines);
  },
  setQuality(q) {
    Settings.quality = q; const r = this.renderer; const pr = Math.min(window.devicePixelRatio || 1, q === 'ultra' ? 2 : q === 'high' ? 1.5 : q === 'medium' ? 1 : 0.75) * (Settings.scale || 1);
    r.setPixelRatio(pr); const sq = Settings.shadowQ; const sz = sq === 'high' ? 4096 : sq === 'medium' ? 2048 : sq === 'low' ? 1024 : (q === 'ultra' ? 4096 : q === 'high' ? 2048 : 1024); this.sun.shadow.mapSize.set(sz, sz); if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; }
    this.sun.castShadow = Settings.shadows && q !== 'low'; r.shadowMap.enabled = this.sun.castShadow; this.drawScale = q === 'low' ? 0.6 : q === 'medium' ? 0.8 : 1;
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
  sample(h) {
    const K = this.KEYS; let a = K[0], b = K[1]; for (let i = 0; i < K.length - 1; i++) if (h >= K[i].h && h <= K[i + 1].h) { a = K[i]; b = K[i + 1]; break; }
    const t = (h - a.h) / Math.max(0.0001, b.h - a.h), l = (x, y) => x.map((v, i) => lerp(v, y[i], t));
    return { top: l(a.top, b.top), hor: l(a.hor, b.hor), sun: lerp(a.sun, b.sun, t), amb: lerp(a.amb, b.amb, t), fog: l(a.fog, b.fog) };
  },
  setTime(h) { this.hour = ((h % 24) + 24) % 24; this.envT = 99; },
  setWeather(w, instant) { this.targetWeather = w; if (instant) this.weather = w; },
  // Reflection quality = size and refresh rate of the sky environment map used for reflections / image-based light.
  reflCfg() { const t = Settings.reflQ, q = Settings.quality, k = t === 'low' || t === 'medium' || t === 'high' ? t : (q === 'low' ? 'low' : q === 'medium' ? 'medium' : 'high'); return k === 'low' ? { size: 64, every: 40 } : k === 'medium' ? { size: 128, every: 20 } : { size: 256, every: 12 }; },
  updateEnv(force) {
    const cf = this.reflCfg(); if (!force && this.envT < cf.every) return; this.envT = 0; if (!this.pmrem) return;
    const s = new T.Scene(); const sky = new T.Mesh(this.skyMesh.geometry, this.skyMat); sky.scale.setScalar(50); s.add(sky);
    const rt = this.pmrem.fromScene(s, 0.02, 0.1, 1000, { size: cf.size }); this.envSize = cf.size; if (this.envRT) this.envRT.dispose(); this.envRT = rt; this.scene.environment = rt.texture; this.scene.environmentIntensity = this.envInt || 0.8;
  },
  setDimension(name) {
    this.dimension = name; const ruin = name === 'ruin', alt = name === 'alt', field = name === 'field';
    UNI.uRuin.value = ruin ? 1 : 0; UNI.uGlitch.value = alt ? 1 : 0; UNI.uTint.value.set(alt ? 0.8 : field ? 0.6 : 1, alt ? 0.55 : field ? 0.5 : 1, alt ? 1.25 : field ? 1.3 : 1);
    this.skyMat.uniforms.uField.value = field ? 1 : 0; City.setRuin(ruin); this.envT = 99; G.dimension = name;
    if (ruin) { this.setTime(17.8); this.setWeather(1, true); } if (alt) { this.setTime(22.5); this.setWeather(0, true); } if (field) { this.setTime(2); this.setWeather(0, true); }
  },
  update(dt, cam, player) {
    Assets.cull(cam.position, G.rawDt || 0.016);
    if (City.kitMeshes && (this._kc = (this._kc || 0) + dt) > 0.25) { this._kc = 0; City.kitDistCull(cam.position); }
    if ((this._pc = (this._pc || 0) + dt) > 0.3 && City.props) { this._pc = 0; const lo = Game.perfLight || Settings.quality === 'low', far = lo ? 120 : Settings.quality === 'medium' ? 150 : 240, f2 = far * far, cx = cam.position.x, cz = cam.position.z;
      for (const p of City.props) { const m = p.mesh; if (!m) continue; const dx = p.x - cx, dz = p.z - cz; m.visible = p.alive !== false && dx * dx + dz * dz < f2; } }
    try { City.winTick(G.rawDt || 0.016, cam.position.x, cam.position.z); } catch (e) { City.kitMat && console.warn('win', e); City._wi = null; }
    UNI.uTime.value += dt; this.waterNormal.offset.x += dt * 0.004; this.waterNormal.offset.y += dt * 0.0025;
    if (!this.freezeTime && G.state !== 'menu') this.hour = (this.hour + this.timeRate * dt) % 24; else if (G.state === 'menu') this.hour = (this.hour + this.timeRate * 0.5 * dt) % 24;
    this.envT += dt;
    // weather drift
    this.weatherT -= dt; if (this.weatherT <= 0 && !this.stormLock && G.state === 'play' && !G.interior) { this.weatherT = rnd(90, 240); this.targetWeather = pick([0, 0, 1, 2, 3, 0, 1]); }
    this.weather = damp(this.weather, this.targetWeather, 0.35, dt);
    const sm = this.sample(this.hour), wc = sat(this.weather / 3) * 0.8 + (this.weather > 0.5 ? 0.15 : 0), cloud = clamp(this.weather / 2, 0, 1), rain = sat((this.weather - 1.2) / 1.2);
    const grey = (a, k) => { const m = (a[0] + a[1] + a[2]) / 3 * 0.8; return [lerp(a[0], m, k), lerp(a[1], m, k), lerp(a[2], m, k)]; };
    const top = grey(sm.top, wc).map((v) => v * (1 - wc * 0.3)), hor = grey(sm.hor, wc).map((v) => v * (1 - wc * 0.25)), fog = grey(sm.fog, wc).map((v) => v * (1 - wc * 0.25));
    const u = this.skyMat.uniforms; u.uTop.value.setRGB(...top); u.uHor.value.setRGB(...hor); u.uCloud.value = clamp(0.25 + cloud * 0.7, 0, 1);
    // sun direction
    const ang = ((this.hour - 6) / 12) * Math.PI, el = Math.sin(ang); const az = 0.6;
    const sx = Math.cos(ang) * Math.cos(az), sz = Math.cos(ang) * Math.sin(az); this.sunDir.set(sx, Math.max(el, -0.3), sz).normalize(); if (this.hour < 6 || this.hour > 18) this.sunDir.set(-sx * 0.5 + 0.3, 0.7, -sz * 0.5 + 0.2).normalize();
    u.uSun.value.copy(this.sunDir); const night = sat((-el + 0.05) * 6 + (this.hour < 6 || this.hour > 18 ? 1 : 0)); UNI.uNight.value = night; u.uNight.value = night; if (City.lampPool) { City.lampPool.material.opacity = night * 0.6; City.lampPool.visible = night > 0.02; }
    u.uSunCol.value.setRGB(1, lerp(0.55, 0.95, sat(el * 2)), lerp(0.3, 0.85, sat(el * 2.2)));
    const isNight = night > 0.5; this.sun.color.copy(isNight ? new C3(0.45, 0.55, 0.95) : new C3(1, lerp(0.62, 0.95, sat(el * 2)), lerp(0.4, 0.88, sat(el * 2))));
    this.sun.intensity = (isNight ? 6.5 : sm.sun) * (1 - wc * 0.65) * (this.dimension === 'field' ? 0.5 : 1);
    this.scene.environmentIntensity = this.interiorGroup ? 0.08 : (this.envInt || 0.8); if (this.interiorGroup) this.sun.intensity = 0;
    this.hemi.intensity = sm.amb * (1 + night * 1.6) * (this.interiorGroup ? 0.2 : 1) * (1 - wc * 0.1) * (Game.perfLight ? 1.5 : 1.1); { const dk = sat(el * 3) * (1 - night), sk = [top[0] * 1.7 + 0.12, top[1] * 1.7 + 0.12, top[2] * 1.7 + 0.14], mn = (sk[0] + sk[1] + sk[2]) / 3; this.hemi.color.setRGB(lerp(sk[0], mn, 0.32), lerp(sk[1], mn, 0.32), lerp(sk[2], mn, 0.32)); this.hemi.groundColor.setRGB(0.1 + 0.22 * dk, 0.095 + 0.18 * dk, 0.1 + 0.13 * dk); }
    const fogc = new C3(fog[0], fog[1], fog[2]); this.scene.fog.color.copy(fogc); this.scene.fog.density = (0.00055 + wc * 0.0016 + night * 0.0003) * (this.dimension === 'ruin' ? 2.2 : 1) * (this.interiorGroup ? 0.2 : 1) * (Game.perfLight || Settings.quality === 'low' ? 1.8 : 1);
    this.scene.background = null; this.skyMesh.position.copy(cam.position);
    // lightning
    if (this.weather > 2.2 && !this.interiorGroup) { this.lightningT -= dt; if (this.lightningT <= 0) { this.lightningT = rnd(3, 11); this.strike(player); } }
    this.flash = Math.max(0, this.flash - dt * 3.2); u.uFlash.value = this.flash * 0.9; this.hemi.intensity += this.flash * 3;
    UNI.uWet.value = damp(UNI.uWet.value, rain > 0.1 ? 1 : 0, 0.08, dt); UNI.uToy.value = Settings.toy === false ? 0 : 1;
    // rain
    this.rainLines.visible = rain > 0.05 && !this.interiorGroup; if (this.rainLines.visible) {
      this.rainLines.material.opacity = 0.15 + rain * 0.3; const p = this.rainLines.geometry.attributes.position.array, sp = (40 + rain * 20) * dt, wind = 6 * dt;
      for (let i = 0; i < p.length; i += 6) { p[i + 1] -= sp; p[i + 4] -= sp; p[i] -= wind; p[i + 3] -= wind; if (p[i + 1] < -2) { const x = rnd(-40, 40), z = rnd(-40, 40), y = 38 + rnd(0, 4); p[i] = x; p[i + 1] = y; p[i + 2] = z; p[i + 3] = x + 0.3; p[i + 4] = y - 1.4; p[i + 5] = z; } }
      this.rainLines.geometry.attributes.position.needsUpdate = true; this.rainLines.position.set(cam.position.x, cam.position.y - 10, cam.position.z);
    }
    this.rain = rain;
    // sun & shadow follow player
    const pp = player ? player.pos : cam.position; this.sun.target.position.set(Math.round(pp.x / 4) * 4, 0, Math.round(pp.z / 4) * 4);
    this.sun.position.copy(this.sun.target.position).addScaledVector(this.sunDir, 280);
    if (this.playerLight && player) { this.playerLight.position.set(pp.x, pp.y + 1.5, pp.z); }
    this.updateEnv(false);
  },
  strike(player) {
    this.flash = 1; if (Settings.flashing === false) this.flash = 0.35; const p = (player ? player.pos : this.camera.position); const a = rnd(0, TAU), d = rnd(150, 900);
    const top = new V3(p.x + Math.cos(a) * d, 320, p.z + Math.sin(a) * d), bot = new V3(top.x + rnd(-30, 30), 0, top.z + rnd(-30, 30));
    FX.bolt(top, bot, 0xddeeff, 0.3, 14); FX.bolt(top, bot.clone().add(new V3(rnd(-40, 40), 0, rnd(-40, 40))), 0xaaccff, 0.22, 20); Timers.after(d / 340 * 0.6, () => Snd.sfx('thunder', clamp(1.2 - d / 1000, 0.3, 1)));
  },
};
