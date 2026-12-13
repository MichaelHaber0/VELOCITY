'use strict';
// ============================================================================
// CITY: procedural Meridian City — buildings, districts, landmarks, props, POIs
// ============================================================================
const PAL = {
  downtown: [0x8a97a8, 0x6f7f95, 0xa3adb8, 0x56677c, 0x9aa6b2, 0x7d8a99, 0xb7c1c9, 0x4d5f78],
  old: [0x8c4a3a, 0x9a6a4a, 0xb08a5a, 0x7a5040, 0xa07058, 0x6d6a62, 0x8a5c48],
  industrial: [0x6b6f72, 0x7b6a55, 0x5a5f66, 0x8a8f93, 0x74624c],
  harbor: [0x5b6e80, 0x8d6a4e, 0x6e7b87, 0x7e8a94],
  heights: [0xe6e0d4, 0xd8cfc0, 0xcdd5d8, 0xf0ece4, 0xd9c8b0],
  horizon: [0xdfe9ee, 0xb5d4dc, 0xc9d6dd, 0xe8f0f2],
};
const KIND_PAL = {
  0: [0x7f9bb0, 0x5f8a8a, 0x44566b, 0x93a8b5, 0x3a4658, 0x6b8f7e, 0x8aa0b4, 0x56707f],
  1: [0xdacdb2, 0xcbb99a, 0xb9ad98, 0xe6decc, 0xa99a80, 0xd2c2a4, 0xc2b8a4],
  2: [0x95503c, 0x7e4333, 0xa65f45, 0x6e3a2e, 0x8a4c3a, 0xb06a4c],
  3: [0x9c9b97, 0x86868a, 0xb4b1a8, 0x7a7d82, 0xa6a39a, 0x8e8b84],
  4: [0xd8c7a8, 0xb9c6cc, 0xc9a98c, 0xe2d7c4, 0x9fb0a0, 0xb8a090, 0xcfc3b0, 0x8fa0b2],
  remap: new Set(),
};
for (const k of Object.keys(PAL)) for (const c of PAL[k]) KIND_PAL.remap.add(c);
class Inst {
  constructor(geo, mat, max, shadow = true) { this.mesh = new T.InstancedMesh(geo, mat, max); this.mesh.count = 0; this.max = max; this.mesh.castShadow = shadow; this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.m = new T.Matrix4(); this.q = new Q4(); this.e = new T.Euler(); this.s = new V3(); this.p = new V3(); }
  add(x, y, z, sx, sy, sz, ry = 0, color = 0xffffff) { if (this.mesh.count >= this.max) return -1; const i = this.mesh.count++; this.e.set(0, ry, 0); this.q.setFromEuler(this.e); this.m.compose(this.p.set(x, y, z), this.q, this.s.set(sx, sy, sz)); this.mesh.setMatrixAt(i, this.m); this.mesh.setColorAt(i, new C3(color)); return i; }
  done() { this.mesh.instanceMatrix.needsUpdate = true; if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true; }
}
const City = {
  rng: null, blds: [], lampMat: null, doors: [], neonMats: [], bounds: [],
  r() { return this.rng(); }, rr(a, b) { return a + this.rng() * (b - a); }, rp(arr) { return arr[Math.floor(this.rng() * arr.length)]; },
  blocked(x, z, r) { const l = Col.near(x, z, r + 1, []); for (const b of l) { if (x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r && b.y0 < 6) return true; } return false; },
  add(o) {
    o.y = o.y ?? 0; o.style = o.style ?? 0; o.seed = o.seed ?? this.r() * 100; o.ruinF = o.ruinF ?? (o.h < 14 ? 0.7 + this.r() * 0.3 : 0.35 + this.r() * 0.5);
    if (o.kind === undefined) { // material kind from the seed (no extra rng draws -> layout unchanged): 0 glass 1 stone 2 brick 3 concrete 4 siding
      const q = (o.seed * 0.7391) % 1, st = o.style;
      o.kind = st === 3 ? 4 : st === 2 ? 3 : st === 1 ? (q < 0.46 ? 0 : q < 0.78 ? 1 : q < 0.9 ? 3 : 2) : (q < 0.5 ? 2 : q < 0.82 ? 1 : 3);
      if (o.collide === false) o.kind = st === 3 ? 3 : o.kind;
      if (o.collide !== false && KIND_PAL.remap.has(o.color)) { const pl = KIND_PAL[o.kind], z = (o.seed * 3.917) % 1; o.color = pl[Math.floor(z * pl.length)]; }
    }
    if (o.collide !== false) { o.col = Col.box(o.x, o.z, o.w, o.d, o.y, o.y + o.h, { kind: 'bld', solid: !!o.solid, phase: !!o.phase, hy1: o.y + o.h }); }
    this.blds.push(o); return o;
  },
  makeBuildingMaterial(kit) {
    const mat = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78, metalness: 0.08 });
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uNight: UNI.uNight, uRuin: UNI.uRuin, uTime: UNI.uTime, uGlitch: UNI.uGlitch, uTint: UNI.uTint, uWet: UNI.uWet, uToy: UNI.uToy, uSref: { value: new T.Vector3(...(this.kitRef || [30, 30, 30])) } });
      const KV = kit ? 'vec3 aa=vec3(aA.x-0.5,aA.y,aA.z-0.5); transformed=position+aa*(iSz-uSref); vOP=transformed/iSz; vSz=iSz; vTrim=aA.w;' : 'vOP=position; vSz=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz)); vTrim=0.;';
      sh.vertexShader = `attribute vec4 iInfo; attribute vec3 iSz; attribute vec4 aA; attribute float iWin; flat varying float vReal; uniform vec3 uSref; flat varying float vTrim; varying vec3 vOP; varying vec3 vON; flat varying vec3 vSz; flat varying vec4 vInfo; uniform float uGlitch; uniform float uTime;\n` + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        ${KV} vON=normal; vInfo=iInfo; vReal=iWin;
        transformed.x += uGlitch*0.02*sin(uTime*6.+transformed.y*2.5+iInfo.y)*step(0.8,fract(iInfo.y*0.37+uTime*0.05));`);
      sh.fragmentShader = `flat varying float vReal; flat varying float vTrim; varying vec3 vOP; varying vec3 vON; flat varying vec3 vSz; flat varying vec4 vInfo; uniform float uNight,uRuin,uTime,uWet,uToy; uniform vec3 uTint;
      float bh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}\n` + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        float winMask=0.; float shopMask=0.;
        {
          vec3 n=normalize(vON); vec3 sz=vSz; float style=vInfo.x; float seed=vInfo.y; float height=vOP.y*sz.y; vec3 spx=vOP*sz; float fwU=max(fwidth(spx.x),fwidth(spx.z)); float fwH=fwidth(spx.y);
          float topCut=sz.y*mix(1.,vInfo.z,uRuin);
          if(uRuin>0.5){ float ju=(abs(n.x)>0.5?vOP.z*sz.z:vOP.x*sz.x); topCut-=7.*bh(vec2(floor(ju/2.4),seed))*step(0.5,sz.y-12.); if(height>topCut) discard; }
          if(abs(n.y)<0.5){
            float u=(abs(n.x)>0.5?vOP.z*sz.z:vOP.x*sz.x)+seed*13.7+sz.x*0.5;
            float kind=vInfo.w; bool glassK=kind<0.5; bool stoneK=kind>0.5&&kind<1.5; bool brickK=kind>1.5&&kind<2.5; bool concK=kind>2.5&&kind<3.5; bool sideK=kind>3.5;
            bool ind=style>1.5&&style<2.5;
            float cw=glassK?2.4:(ind?6.5:(brickK?3.0:(stoneK?3.2:3.4))), ch=glassK?3.7:(ind?5.5:(brickK?3.5:(stoneK?4.1:3.9)));
            vec2 cell=vec2(floor(u/cw),floor(height/ch)); vec2 f=vec2(fract(u/cw),fract(height/ch));
            float fwA=max(fwU/cw,fwH/ch); float aaF=1.-smoothstep(0.18,0.5,fwA);
            // --- window opening (fractions of the bay)
            float x0=glassK?0.04:0.2, x1=glassK?0.96:0.8, y0=glassK?0.2:0.25, y1=glassK?0.93:0.8;
            if(ind){ x0=0.35; x1=0.65; y0=0.58; y1=0.82; }
            float wx=smoothstep(x0-0.015,x0+0.015,f.x)*(1.-smoothstep(x1-0.015,x1+0.015,f.x));
            float wy=smoothstep(y0-0.02,y0+0.02,f.y)*(1.-smoothstep(y1-0.02,y1+0.02,f.y));
            float inside=step(3.6,height)*step(height,sz.y-1.6);
            winMask=wx*wy*inside*(style>2.5?0.85:1.);
            float sf=step(0.7,height)*step(height,3.4); float swx=smoothstep(0.05,0.09,fract(u/5.))*(1.-smoothstep(0.88,0.93,fract(u/5.)));
            shopMask=sf*swx*step(style,2.5)*step(0.3,bh(vec2(floor(u/5.),seed)))*step(sz.y,200.)*(1.-step(1.5,style)*step(style,2.5));
            shopMask*=1.-max(step(fract(u/1.25),0.05),step(abs(height-2.5),0.07)); shopMask*=0.78+0.22*smoothstep(0.7,3.4,height);
            float h1=bh(cell+seed*7.3); float prob=mix(0.04,0.5,uNight)*(0.45+0.55*fract(seed*3.17)); float lit=step(h1,prob);
            winMask=mix(0.5*inside,winMask,aaF); lit=mix(prob,lit,aaF);
            if(uRuin>0.5){ if(winMask>0.5&&bh(cell*1.7+seed)<0.45) discard; lit*=0.1; }
            winMask*=(1.-vTrim)*(1.-vReal*(1.-step(0.5,uRuin))); shopMask*=1.-vTrim;
            // --- wall material
            vec3 wall=diffuseColor.rgb*(0.86+0.28*fract(seed*7.13));
            float nz=bh(floor(vec2(u*1.3,height*1.3))+seed);
            if(stoneK&&uToy<0.5){ vec2 bq=vec2(u/1.7,height/0.62); float row=floor(bq.y); vec2 bf=vec2(fract(bq.x+0.5*mod(row,2.)),fract(bq.y)); float seam=step(bf.x,0.035)+step(bf.y,0.07); float sh=0.93+0.14*bh(vec2(floor(bq.x+0.5*mod(row,2.)),row)+seed);
              wall*=mix(0.95,(1.-0.16*clamp(seam,0.,1.))*sh,aaF); }
            else if(brickK&&uToy<0.5){ vec2 bq=vec2(u/0.46,height/0.14); float row=floor(bq.y); vec2 bf=vec2(fract(bq.x+0.5*mod(row,2.)),fract(bq.y)); float mort=step(bf.x,0.06)+step(bf.y,0.14); float sh=0.82+0.3*bh(vec2(floor(bq.x+0.5*mod(row,2.)),row)+seed);
              float aaB=1.-smoothstep(0.1,0.3,max(fwU/0.46,fwH/0.14)); wall=mix(wall*0.92,mix(wall*sh,vec3(0.62,0.6,0.56)*dot(wall,vec3(0.33))*1.6,clamp(mort,0.,1.)*0.7),aaB); }
            else if(concK){ float pj=step(fract(u/4.),0.012)+step(fract(height/(ind?5.5:3.9)),0.014); wall*=(0.9+0.14*nz)*(1.-0.22*clamp(pj,0.,1.)*aaF); if(ind){ wall*=1.-0.12*step(fract(u/0.55),0.18)*aaF; } }
            else if(sideK){ float ln=step(fract(height/0.2),0.12); wall*=1.-0.1*ln*aaF; wall*=0.97+0.06*nz; }
            // toy-brick courses: chunky 2x4-style plastic bricks, running bond, bevelled edges, saturated colour
            if(uToy>0.5&&!glassK){
              vec2 tq=vec2(u/1.44,height/0.44); float tr=floor(tq.y); float sh2=0.5*mod(tr,2.); vec2 tf=vec2(fract(tq.x+sh2),fract(tq.y)); vec2 tid=vec2(floor(tq.x+sh2),tr);
              float aaT=1.-smoothstep(0.1,0.32,max(fwU/1.44,fwH/0.44)); float gv=bh(tid+seed*3.1);
              float dT=(1.-tf.y)*0.44, dB=tf.y*0.44, dL=tf.x*1.44, dR=(1.-tf.x)*1.44;
              float groove=1.-smoothstep(0.,0.03,min(min(dB,dR),min(dT,dL)));
              float hi=smoothstep(0.075,0.03,min(dT,dL))*(1.-groove); float lo=smoothstep(0.075,0.03,min(dB,dR))*(1.-groove);
              vec3 bc=wall*(0.93+0.14*gv)*(1.+0.2*hi-0.18*lo)*(1.-0.5*groove);
              wall=mix(wall,bc,aaT); float lum=dot(wall,vec3(0.333)); wall=mix(vec3(lum),wall,1.+0.3*aaT);
            }
            // frames, sills, lintels (only readable up close; fade at distance via aaF)
            float frame=0.; if(!glassK&&!ind){ float ex=min(f.x-x0,x1-f.x), ey=min(f.y-y0,y1-f.y); frame=(1.-smoothstep(0.,0.05,min(ex,ey)))*step(0.,min(ex,ey)); float sill=step(y0-0.075,f.y)*step(f.y,y0)*step(x0-0.05,f.x)*step(f.x,x1+0.05); float lint=step(y1,f.y)*step(f.y,y1+0.06)*step(x0-0.03,f.x)*step(f.x,x1+0.03); wall=mix(wall,wall*1.22,sill*aaF*(1.-winMask)); wall=mix(wall,wall*0.72,lint*aaF*(1.-winMask)); }
            if(glassK){ float spandrel=1.-smoothstep(0.,0.03,f.y-0.0)*0.; float band=step(f.y,y0)*step(0.5,inside+0.5); wall=mix(wall,vec3(dot(wall,vec3(0.33))),0.45)*0.6; float mull=step(f.x,0.045)+step(0.955,f.x); wall=mix(wall,wall*1.5,0.); }
            // piers on masonry
            if(stoneK||brickK){ float pier=step(mod(cell.x,3.),0.5)*(1.-smoothstep(0.0,0.2,f.x)); wall*=1.+0.08*pier*aaF; }
            // base plinth, cornice, ambient occlusion near the ground, weathering streaks
            float plinth=step(height,1.1); wall=mix(wall,wall*0.55,plinth); 
            float top=sz.y-height; float corn=step(top,1.3)*step(0.0,top); wall=mix(wall,wall*(glassK?0.55:1.18),corn); winMask*=1.-corn*0.95;
            wall*=mix(0.62,1.,smoothstep(0.,7.,height)); wall*=1.-0.16*smoothstep(0.4,1.,bh(vec2(floor(u/1.1),seed))*fract(1.-height/max(sz.y,1.)))*(1.-winMask);
            float dirt=0.5+0.5*bh(vec2(floor(u*0.9),floor(height*0.12))+seed); wall*=1.-0.12*dirt*(1.-smoothstep(0.,40.,height));
            { float ah=bh(vec2(floor(u/5.),seed)); float aw=(1.-vTrim)*step(3.4,height)*step(height,4.15)*swx*step(0.3,ah)*step(style,2.5)*step(sz.y,200.)*(1.-step(1.5,style)); vec3 awc=ah<0.5?vec3(0.55,0.12,0.1):(ah<0.7?vec3(0.1,0.3,0.45):(ah<0.85?vec3(0.15,0.38,0.22):vec3(0.75,0.6,0.25))); wall=mix(wall,awc*(0.8+0.3*step(0.5,fract(u*1.2))),aw); winMask*=1.-aw; }
            // glass: tint per building, blinds & reflections vary per window
            float gk=fract(seed*5.7); vec3 gT=gk<0.25?vec3(0.05,0.09,0.13):(gk<0.5?vec3(0.04,0.11,0.1):(gk<0.75?vec3(0.1,0.085,0.07):vec3(0.03,0.04,0.06)));
            vec3 glass=mix(gT,gT*2.4+vec3(0.035,0.05,0.065),clamp(f.y*0.7+0.15+0.2*fract(h1*3.3),0.,1.));
            float blind=step(0.84,bh(cell*3.1+seed*1.7))*(1.-uNight*0.8); glass=mix(glass,vec3(0.5,0.46,0.4)*0.5,blind*(glassK?0.5:0.8)*step(0.6,aaF));
            if(frame>0.&&!glassK) glass=mix(glass,wall*0.5,frame*0.0);
            diffuseColor.rgb=mix(wall,glass,clamp(winMask+shopMask*0.8,0.,1.)); diffuseColor.rgb*=1.+0.18*vTrim;
            vec3 warm=mix(vec3(1.0,0.74,0.4),vec3(0.62,0.82,1.0),step(0.72,fract(h1*9.1))); warm=mix(warm,vec3(0.9,0.5,1.0),step(0.94,fract(h1*5.3)));
            totalEmissiveRadiance+=warm*(lit*winMask*1.05+shopMask*(0.22+uNight*0.5)*step(0.25,bh(vec2(floor(u/5.),seed+3.))))*(0.25+0.75*uNight+0.35*step(h1,0.04));
          } else if(n.y>0.5 && vTrim<0.5){
            vec2 rp=vec2(vOP.x*sz.x,vOP.z*sz.z); float ed=min((0.5-abs(vOP.x))*sz.x,(0.5-abs(vOP.z))*sz.z);
            float g=0.5*bh(floor(rp*5.)+seed)+0.5*bh(floor(rp*0.9)+seed*2.); vec3 roof=vec3(0.2,0.2,0.21)*(0.9+0.2*g)*(0.85+0.3*fract(seed*3.3));
            roof=mix(roof,roof*vec3(1.25,1.05,0.9),step(0.65,bh(floor(rp/6.)+seed*1.3)));
            float cope=step(ed,0.5); float inner=step(ed,1.0)*(1.-cope);
            roof=mix(roof,vec3(0.58,0.57,0.55),cope); roof=mix(roof,roof*0.55,inner);
            if(uToy>0.5){ roof=mix(roof,diffuseColor.rgb*0.85+0.03,0.55); float P=1.6; vec2 sc=fract(rp/P)-0.5; float sd=length(sc)*P; float aaS=1.-smoothstep(0.08,0.3,fwidth(rp.x)/P); float disc=1.-smoothstep(0.46,0.52,sd); float rim=smoothstep(0.3,0.5,sd)*disc; float ld=dot(normalize(sc+vec2(1e-4)),vec2(-0.7,0.7)); roof*=1.+aaS*(disc*0.1+rim*0.3*ld-(1.-disc)*smoothstep(0.62,0.52,sd)*0.0)*step(1.0,ed); }
            diffuseColor.rgb=roof*mix(0.9,1.,vInfo.w>0.5?1.:0.);
          }
          diffuseColor.rgb*=uTint; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(0.33)))*vec3(0.85,0.7,0.65),uRuin*0.8);
        }`).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor=mix(roughnessFactor,roughnessFactor*0.55,uToy); roughnessFactor=mix(roughnessFactor,0.07,clamp(winMask+shopMask,0.,1.)); roughnessFactor=mix(roughnessFactor,roughnessFactor*0.6,uWet*0.5);')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor=mix(metalnessFactor,0.5,winMask);');
    };
    return mat;
  },
  generate() {
    this.rng = mulberry32(20240607); const g = new T.Group(); this.group = g; World.cityGroup.add(g);
    const box = new T.BoxGeometry(1, 1, 1); box.translate(0, 0.5, 0);
    const cyl = new T.CylinderGeometry(1, 1, 1, 14); cyl.translate(0, 0.5, 0);
    this.bmat = this.makeBuildingMaterial();
    this.pBox = new Inst(box, new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, metalness: 0.1 }), 9000);
    this.pCyl = new Inst(cyl, new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7, metalness: 0.3 }), 800);
    this.lampMat = new T.MeshBasicMaterial({ color: new C3(1.0, 0.8, 0.5) });
    this.pLamp = new Inst(box, this.lampMat, 3500, false);
    this.trunk = new Inst(cyl, new T.MeshStandardMaterial({ color: 0x5a3f2a, roughness: 1 }), 4500, true);
    const ic = new T.IcosahedronGeometry(1, 1); ic.translate(0, 0, 0);
    this.canopy = new Inst(ic, new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, flatShading: true }), 4500, true);
    this.emBox = new Inst(box, new T.MeshBasicMaterial({ color: 0xffffff }), 1500, false);
    this.initAssets();
    for (let j = 0; j < NB; j++) for (let i = 0; i < NB; i++) this.block(i, j);
    this.landmarks(); this.rail(); this.streetFurniture(); this.finalize(); this.makePOIs(); this.signs(); try { this.buildRoads(); } catch (e) { console.warn('roads', e); } try { this.buildWarehouse(); } catch (e) { console.warn('warehouse', e); }
    this.freeze();
  },
  // Static-subtree freeze. After generate() nothing under the city group moves (breakable props only toggle .visible; fields and kit meshes are instanced), so
  // recomputing ~6.6k local + world matrices every frame was ~45% of the main-thread JS time in a CPU profile. The group's updateMatrixWorld becomes a no-op until its
  // direct child list changes (lazy window instancing, kit fallback) or City.thaw() is called. Anything that moves a city descendant later MUST call City.thaw().
  freeze() {
    const g = this.group; if (!g || g._frozen) return; g._frozen = true; const full = T.Object3D.prototype.updateMatrixWorld; let n = -1;
    g.updateMatrixWorld = function (force) { if (this._thaw || this.children.length !== n || Settings.freezeCity === false) { this._thaw = false; n = this.children.length; return full.call(this, true); } };
  },
  thaw() { if (this.group) this.group._thaw = true; },
  finalize() {
    const slab = (b) => b.hidden || (b.style === 3 && b.collide === false && b.h <= 1.6); // flat roof caps on houses are replaced by pitched roofs
    const vis = this.blds.filter((b) => !slab(b)); const n = vis.length, geo = new T.BoxGeometry(1, 1, 1); geo.translate(0, 0.5, 0);
    const info = new Float32Array(n * 4); const mesh = new T.InstancedMesh(geo, this.bmat, n); const m = new T.Matrix4(), q = new Q4(), p = new V3(), s = new V3();
    this.pitched(); vis.forEach((b, i) => { m.compose(p.set(b.x, b.y, b.z), q, s.set(b.w, b.h, b.d)); mesh.setMatrixAt(i, m); mesh.setColorAt(i, new C3(b.color)); info.set([b.style, b.seed, b.ruinF, b.kind || 0], i * 4); });
    geo.setAttribute('iInfo', new T.InstancedBufferAttribute(info, 4)); mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false; this.bmesh = mesh;
    let kitOn = false; try { if (this.kitOK()) { this.kitBuildings(vis); kitOn = true; } } catch (e) { console.warn('kit', e); this.kitMat = null; }
    if (!kitOn) this.group.add(mesh);
    try { this.kitRoofs(); } catch (e) { console.warn('gable', e); }
    this.roofs(); for (const o of [this.roofBox, this.roofCyl, this.roofP]) { o.done(); this.group.add(o.mesh); }
    for (const o of [this.pBox, this.pCyl, this.pLamp, this.trunk, this.canopy, this.emBox]) { o.done(); this.group.add(o.mesh); }
    this.buildAssets();
  },
  pitched() { // gabled roofs + chimneys for houses (style 3), visual only
    const sh = new T.Shape(); sh.moveTo(-0.5, 0); sh.lineTo(0.5, 0); sh.lineTo(0, 1); sh.closePath(); const g = new T.ExtrudeGeometry(sh, { depth: 1, bevelEnabled: false }); g.translate(0, 0, -0.5);
    this.roofP = new Inst(g, new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0.02 }), 3000, true);
    const RC = [0x6a3b2e, 0x4a4a52, 0x7a4a3a, 0x3d3d40, 0x5c4a3c, 0x7b5a45];
    for (const b of this.blds) { if (b.style !== 3 || b.collide === false || b.h >= 16) continue; const r = mulberry32(Math.floor(b.seed * 1000) + 31), top = b.y + b.h, c = RC[Math.floor(r() * RC.length)], rh = Math.min(b.w, b.d) * 0.34 + 0.6;
      if (b.w >= b.d) this.gable(b.x, top, b.z, b.d + 1.2, rh, b.w + 1.2, Math.PI / 2, c); else this.gable(b.x, top, b.z, b.w + 1.2, rh, b.d + 1.2, 0, c);
      if (b.w < 24 && b.d < 24) { const lc = [0x3a5a2a, 0x40602c, 0x34532a, 0x466632][Math.floor(r() * 4)]; this.pBox.add(b.x, groundHeight(b.x, b.z) + 0.02, b.z, b.w + 9, 0.12, b.d + 9, 0, lc); }
      if (r() < 0.7) this.pBox.add(b.x + (r() * 2 - 1) * b.w * 0.25, top + rh * 0.35, b.z + (r() * 2 - 1) * b.d * 0.25, 1.1, rh * 0.8 + 1.2, 1.1, 0, 0x7a5040); }
  },
  // ---- rooftop clutter (visual only; own rng so the city layout is unchanged) ----
  roofs() {
    const box = new T.BoxGeometry(1, 1, 1); box.translate(0, 0.5, 0); const cyl = new T.CylinderGeometry(1, 1, 1, 12); cyl.translate(0, 0.5, 0);
    this.roofBox = new Inst(box, new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7, metalness: 0.35 }), 16000, false);
    this.roofCyl = new Inst(cyl, new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75, metalness: 0.2 }), 3000, false);
    const AC = [0xa7abb0, 0x8e9399, 0xb9bcbf, 0x7d8288], TANK = [0x6b4a34, 0x7a5a40, 0x5f4533];
    for (const b of this.blds) {
      if (b.hidden || b.collide === false || b.h < 6 || b.w < 9 || b.d < 9 || b.style === 3 && b.h < 9 || (Math.abs(b.x - 60) < 2 && Math.abs(b.z - 180) < 2)) continue;
      const r = mulberry32(Math.floor(b.seed * 1000) + 77), top = b.y + b.h, hw = b.w / 2 - 2.2, hd = b.d / 2 - 2.2; if (hw < 1 || hd < 1) continue;
      const big = b.w * b.d > 900, tall = b.h > 60;
      const px = () => b.x + (r() * 2 - 1) * hw, pz = () => b.z + (r() * 2 - 1) * hd;
      if (big || b.h > 18) { const bw = Math.min(5, hw), bd = Math.min(4.5, hd); this.roofBox.add(b.x + (r() < 0.5 ? -1 : 1) * hw * 0.55, top, b.z + (r() < 0.5 ? -1 : 1) * hd * 0.55, bw, 3.2, bd, 0, 0x9c9a94); }
      const nAC = Math.min(7, 1 + Math.floor(b.w * b.d / 380));
      for (let k = 0; k < nAC; k++) { const w = 1.6 + r() * 2.2, d = 1.4 + r() * 1.6, h = 0.9 + r() * 1.1; this.roofBox.add(px(), top, pz(), w, h, d, r() < 0.5 ? 0 : Math.PI / 2, AC[Math.floor(r() * AC.length)]); }
      if ((b.kind === 2 || b.kind === 1 || b.style === 2) && b.h > 10 && b.h < 80 && r() < 0.55) { const x = px(), z = pz(), tr = 1.5 + r() * 0.9; for (const [a, c] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) this.roofBox.add(x + a * tr * 0.7, top, z + c * tr * 0.7, 0.18, 2.2, 0.18, 0, 0x3a3a3c); this.roofCyl.add(x, top + 2.2, z, tr, 2.8, tr, 0, TANK[Math.floor(r() * 3)]); this.roofCyl.add(x, top + 5.0, z, tr * 1.04, 0.35, tr * 1.04, 0, 0x2f2a27); }
      if (tall && r() < 0.8) { const x = b.x + (r() * 2 - 1) * hw * 0.4, z = b.z + (r() * 2 - 1) * hd * 0.4; this.roofCyl.add(x, top, z, 0.16, 12 + r() * 16, 0.16, 0, 0xb4b6b8); }
    }
  },
  // ---- real models (Assets) with procedural fallback ----
  initAssets() {
    this.tf = []; this.tfw = []; const sp = [['tree_a', 0.9, 0.3], ['tree_b', 0.8, 0.25], ['tree_c', 1.0, 0.15], ['tree_jac', 0.9, 0.1], ['tree_pine', 0.75, 0.12], ['tree_pine2', 1.0, 0.08]];
    for (const [n0, sc, w] of sp) { const n = (Settings.toy !== false && Assets.has('toy_' + n0)) ? 'toy_' + n0 : n0; if (Assets.has(n)) { const f = Assets.field(n, { shadow: true, range: 380, cell: 160 }); f.sc = sc; this.tf.push(f); this.tfw.push(w); } }
    const TOYN = (n) => ((Settings.toy !== false && Assets.has('toy_' + n)) ? 'toy_' + n : n); this.lampF = Assets.has('street_lamp_01') ? Assets.field(TOYN('street_lamp_01'), { shadow: false, range: 330, cell: 160 }) : null;
  },
  buildAssets() { for (const f of this.tf) Assets.build(f, this.group); if (this.lampF) Assets.build(this.lampF, this.group); try { this.lampPools(); } catch (e) { console.warn('lamp pools', e); } },
  // warm light pools under street lamps (additive soft discs, faded in at night): grounds the lamps and lights the empty asphalt
  lampPools() {
    const P = this.lampPts; if (!P || !P.length) return; const n = P.length / 3;
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,214,150,0.85)'); gr.addColorStop(0.35, 'rgba(255,190,110,0.38)'); gr.addColorStop(0.7, 'rgba(255,170,90,0.1)'); gr.addColorStop(1, 'rgba(255,160,80,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; const geo = new T.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2);
    const mat = new T.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const m = new T.InstancedMesh(geo, mat, n), M = new T.Matrix4(), Q = new T.Quaternion(), S = new T.Vector3(15, 1, 15), Pp = new T.Vector3();
    for (let i = 0; i < n; i++) { Pp.set(P[i * 3], P[i * 3 + 1] + 0.11, P[i * 3 + 2]); M.compose(Pp, Q, S); m.setMatrixAt(i, M); }
    m.instanceMatrix.needsUpdate = true; m.frustumCulled = false; m.renderOrder = 2; this.lampPool = m; this.group.add(m);
    // A single instanced billboard draw shares the lamp placement. Throw distant
    // instances out before rasterization, and let actual geometry occlude the haze.
    const halo = new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      uniforms: { uNight: UNI.uNight, uWet: UNI.uWet, uRuin: UNI.uRuin, uBulb: { value: this.lampF ? 6.14 : 8.1 } },
      vertexShader: `
        varying vec2 vLamp; varying float vFade; uniform float uBulb;
        void main(){
          vec4 center=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);
          vFade=1.-smoothstep(48.,138.,-center.z);
          if(vFade<=0.){ gl_Position=vec4(2.,2.,2.,1.); return; }
          vLamp=vec2(position.x*8.,(uv.y-.5)*10.-2.);
          center.xyz+=mat3(modelViewMatrix)*vec3(0.,uBulb+vLamp.y,0.);
          center.x+=vLamp.x;
          gl_Position=projectionMatrix*center;
        }`,
      fragmentShader: `
        varying vec2 vLamp; varying float vFade;
        uniform float uNight,uWet,uRuin;
        void main(){
          float q=dot(vLamp,vLamp);
          float glow=exp(-q*.72)*.19+exp(-q*4.)*.45;
          float down=clamp(-vLamp.y/6.1,0.,1.);
          float cone=1.-smoothstep(.03,.58+down*3.2,abs(vLamp.x));
          cone*=smoothstep(.0,.11,down)*(1.-smoothstep(.16,1.,down));
          float a=(glow+.082*cone)*uNight*(.58+uWet*.72)*vFade*(1.-uRuin*.8);
          gl_FragColor=vec4(vec3(1.,.55,.19),a);
        }`,
    });
    this.lampHaze = new T.InstancedMesh(geo, halo, n);
    this.lampHaze.instanceMatrix = m.instanceMatrix; this.lampHaze.frustumCulled = false;
    this.lampHaze.renderOrder = 3; this.lampHaze.visible = false; this.group.add(this.lampHaze);
  },
  lamp(x, gy, z, head) {
    (this.lampPts = this.lampPts || []).push(x, gy, z);
    if (this.lampF) { this.lampF.add(x, gy, z, 1.8, this.r() * TAU); this.pLamp.add(x, gy + 5.9, z, 0.55, 0.7, 0.55, 0, 0xffe0a0); return; }
    this.pLamp.add(x, gy, z, 0.22, 8.2, 0.22, 0, 0x555a60); this.pLamp.add(head[0], gy + 8.1, head[1], head[2], 0.22, 0.45, 0, 0xffe0a0);
  },
  setRuin(on) { for (const b of this.blds) if (b.col) b.col.y1 = on ? b.y + b.h * b.ruinF : b.y + b.h; },
  tower(cx, cz, w, d, H, pal, style = 1, dy = 0) {
    const c = this.rp(pal), tiers = H > 120 ? 3 : H > 60 ? 2 : 1; let cw = w, cd = d, y = dy, hh = H;
    if (tiers === 1) { this.add({ x: cx, z: cz, w, d, h: H, y, color: c, style }); return; }
    const h1 = this.rr(8, 16); this.add({ x: cx, z: cz, w, d, h: h1, y, color: this.rp(pal), style: 0 }); y += h1; cw = w * this.rr(0.62, 0.8); cd = d * this.rr(0.62, 0.8);
    const h2 = tiers === 3 ? (H - h1) * this.rr(0.55, 0.7) : H - h1; this.add({ x: cx, z: cz, w: cw, d: cd, h: h2, y, color: c, style }); y += h2;
    if (tiers === 3) { cw *= 0.6; cd *= 0.6; const h3 = H - h1 - h2; this.add({ x: cx, z: cz, w: cw, d: cd, h: h3, y, color: this.rp(pal), style: 1 }); y += h3; }
    const qh = Math.abs(Math.sin(cx * 12.9898 + cz * 78.233) * 43758.5453) % 1, isHero = Math.abs(cx - 60) < 2 && Math.abs(cz - 180) < 2;
    if (H > 110 && !isHero) { // crown variety (hash-driven so the layout rng is untouched)
      if (qh < 0.55) { const c1 = 0.62 + qh * 0.2; this.add({ x: cx, z: cz, w: cw * c1, d: cd * c1, h: 6 + qh * 14, y, color: 0xd9cdb4, style: 0, kind: 1, seed: qh * 97 + 3, ruinF: 0.6 }); y += 6 + qh * 14; this.add({ x: cx, z: cz, w: cw * c1 * 0.55, d: cd * c1 * 0.55, h: 5 + qh * 6, y, color: 0xcbb99a, style: 0, kind: 1, seed: qh * 53 + 7, ruinF: 0.6 }); y += 5 + qh * 6; }
      else if (qh < 0.8) { this.add({ x: cx, z: cz, w: cw * 0.35, d: cd * 0.35, h: 14 + qh * 10, y, color: 0x6f7f95, style: 1, kind: 0, seed: qh * 71 + 5, ruinF: 0.6 }); y += 14 + qh * 10; }
      if (qh < 0.5) this.emBox.add(cx, y - 8, cz, cw * 0.62 + 0.4, 0.45, cd * 0.62 + 0.4, 0, 0xffe2a8);
    }
    if (H > 100) { this.pCyl.add(cx, y, cz, 0.5, this.rr(14, 34), 0.5, 0, 0x999999); this.blink(cx, y + 22, cz); }
  },
  blink(x, y, z) { this.emBox.add(x, y, z, 0.7, 0.7, 0.7, 0, 0xff2020); },
  block(i, j) {
    const d = districtOf(i, j); const cx = bc(i), cz = bc(j); const k = i + ',' + j; if (d === 'water' || d === 'park') { if (d === 'park') this.parkTrees(i, j); return; }
    if (this.special(i, j, d, cx, cz)) return;
    const R = this.rr.bind(this), P = PAL[d] || PAL.downtown; const S = 44; // buildable half-extent
    if (d === 'downtown') {
      const dc = Math.hypot(i - 12, j - 12), tall = clamp(1.25 - dc / 7, 0.1, 1); const pat = this.r();
      if (pat < 0.18) { // plaza block
        this.add({ x: cx + R(-14, 14), z: cz + R(-14, 14), w: R(26, 40), d: R(26, 40), h: R(14, 40) * (0.5 + tall), color: this.rp(P), style: 1 });
        for (let t = 0; t < 6; t++) { const tx = cx + R(-36, 36), tz = cz + R(-36, 36); if (!this.blocked(tx, tz, 3)) this.tree(tx, tz, 0.9); }
      } else if (pat < 0.45) { this.tower(cx, cz, R(60, 84), R(60, 84), R(60, 230) * (0.45 + tall), P, 1); }
      else if (pat < 0.75) { const sp = this.r() < 0.5; for (let a = 0; a < 2; a++) { const w = sp ? 40 : 84, dd = sp ? 84 : 40; this.tower(cx + (sp ? (a ? 22 : -22) : 0), cz + (sp ? 0 : (a ? 22 : -22)), w - 2, dd - 2, R(24, 170) * (0.4 + tall), P, this.r() < 0.7 ? 1 : 0); } }
      else { for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) this.tower(cx + (a ? 22 : -22), cz + (b ? 22 : -22), R(34, 41), R(34, 41), R(18, 120) * (0.4 + tall), P, this.r() < 0.6 ? 1 : 0); }
    } else if (d === 'old') {
      const suburb = i <= 7 && j <= 8;
      if (suburb) { // houses with yards
        for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) { const x = cx - 30 + a * 30 + R(-2, 2), z = cz - 30 + b * 30 + R(-2, 2); if (this.r() < 0.12) { this.tree(x, z, 1.2); continue; } const hh = R(6.5, 9.5); this.add({ x, z, w: R(13, 19), d: R(13, 19), h: hh, color: this.rp([0xd8c7a8, 0xb9c6cc, 0xc9a98c, 0xe2d7c4, 0x9fb0a0, 0xb8a090]), style: 3 }); this.add({ x, z, w: 11, d: 11, h: 1.5, y: hh, color: 0x4a3a35, style: 3, collide: false }); this.tree(x + R(-10, 10), z + R(-12, 12), 1); }
      } else {
        const n = 3; for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) { const x = cx - 29 + a * 29 + R(-1, 1), z = cz - 29 + b * 29 + R(-1, 1); const r = this.r(); if (r < 0.07) { continue; } const hh = R(12, 34) * (i > 5 ? 1.2 : 1); this.add({ x, z, w: R(22, 26), d: R(22, 26), h: hh, color: this.rp(P), style: 0 }); if (this.r() < 0.4) this.add({ x, z, w: 8, d: 8, h: 3, y: hh, color: 0x5a5550, style: 2, collide: false }); }
        if (this.r() < 0.5) this.tree(cx + R(-40, 40), cz + R(-40, 40), 1);
      }
    } else if (d === 'industrial') {
      const pat = this.r();
      if (pat < 0.5) { for (let a = 0; a < 2; a++) this.add({ x: cx + (a ? 22 : -22), z: cz + R(-6, 6), w: R(36, 42), d: R(70, 84), h: R(10, 18), color: this.rp(P), style: 2 }); for (let t = 0; t < 3; t++) this.crate(cx + R(-40, 40), cz + R(-40, 40)); }
      else if (pat < 0.8) { this.add({ x: cx, z: cz - 14, w: 84, d: 52, h: R(12, 20), color: this.rp(P), style: 2 }); this.tank(cx - 26, cz + 32, 8, 16); this.tank(cx + 2, cz + 32, 8, 14); this.tank(cx + 28, cz + 32, 8, 18); }
      else { this.add({ x: cx - 20, z: cz, w: 30, d: 60, h: 14, color: this.rp(P), style: 2 }); this.stack(cx + 22, cz - 20, 3.2, R(55, 80)); this.stack(cx + 22, cz + 20, 2.6, R(40, 60)); }
    } else if (d === 'harbor') {
      const pat = this.r();
      if (pat < 0.55) this.containerYard(cx, cz);
      else if (pat < 0.8) { this.add({ x: cx, z: cz - 12, w: 86, d: 56, h: R(10, 15), color: this.rp(P), style: 2 }); this.crate(cx + 20, cz + 38); this.crate(cx - 20, cz + 38); }
      else { this.add({ x: cx - 18, z: cz, w: 34, d: 80, h: R(14, 40), color: this.rp(P), style: 0 }); this.add({ x: cx + 24, z: cz, w: 30, d: 80, h: R(10, 26), color: this.rp(P), style: 0 }); }
    } else if (d === 'heights') {
      const base = groundHeight(cx, cz); const hh = R(7, 10);
      this.add({ x: cx, z: cz - 6, w: R(30, 40), d: R(20, 28), h: hh + 4, y: base - 4, color: this.rp(P), style: 3 }); this.add({ x: cx + 22, z: cz + 14, w: 18, d: 18, h: hh * 0.7 + 4, y: base - 4, color: this.rp(P), style: 3 });
      this.add({ x: cx, z: cz - 6, w: 34, d: 24, h: 1.2, y: base + hh, color: 0x3b3430, style: 3, collide: false });
      for (let t = 0; t < 18; t++) { const x = cx + R(-44, 44), z = cz + R(-44, 44); if (!this.blocked(x, z, 4)) this.tree(x, z, R(1.1, 1.8), groundHeight(x, z)); }
    } else if (d === 'horizon') {
      const pat = this.r(); for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) this.add({ x: cx + (a ? 22 : -22), z: cz + (b ? 22 : -22), w: R(32, 40), d: R(32, 40), h: R(14, 46), color: this.rp(P), style: 1 });
    }
  },
  tree(x, z, s = 1, y = 0) {
    if (this.tf && this.tf.length) { let w = this.r() * this.tfw.reduce((a, b) => a + b, 0), k = 0; while (k < this.tf.length - 1 && w > this.tfw[k]) { w -= this.tfw[k]; k++; } const f = this.tf[k]; f.add(x, y, z, f.sc * s * this.rr(0.78, 1.08), this.r() * TAU, 0); return; }
    const h = this.rr(3, 4.5) * s; this.trunk.add(x, y, z, 0.28 * s, h, 0.28 * s, 0, 0x5a3f2a);
    const g = this.rp([0x2f6b2f, 0x3a7a35, 0x2a5e30, 0x487a3a, 0x5a8a3a, 0x7a8a35]); const r = this.rr(2.2, 3.2) * s; this.canopy.add(x, y + h + r * 0.6, z, r, r * this.rr(0.9, 1.25), r, this.r() * 6, g);
  },
  parkTrees(i, j) { const cx = bc(i), cz = bc(j); for (let t = 0; t < 34; t++) { const x = cx + this.rr(-50, 50), z = cz + this.rr(-50, 50); const dx = (x - LAKE.x) / (LAKE.rx + 12), dz = (z - LAKE.z) / (LAKE.rz + 12); if (dx * dx + dz * dz < 1) continue; if (Math.abs(((x + 540) % 120 + 120) % 120 - 60) > 54 && false) continue; this.tree(x, z, this.rr(1, 1.7)); } },
  crate(x, z) { const s = this.rr(1.6, 2.6); const c = this.rp([0x7a5a3a, 0x4a6a7a, 0x8a4a3a, 0x5a6a4a]); this.pBox.add(x, 0, z, s, s, s, this.r() * 3, c); Col.box(x, z, s, s, 0, s, { kind: 'crate', noStand: false }); },
  tank(x, z, r, h) { this.pCyl.add(x, 0, z, r, h, r, 0, 0xb0b4b8); Col.box(x, z, r * 2, r * 2, 0, h, { kind: 'tank' }); this.pCyl.add(x, h, z, r * 0.9, 0.6, r * 0.9, 0, 0x888c90); },
  stack(x, z, r, h) { this.pCyl.add(x, 0, z, r, h, r, 0, 0x8b6a5a); this.pCyl.add(x, h - 4, z, r * 1.05, 1.2, r * 1.05, 0, 0xaa2222); Col.box(x, z, r * 2, r * 2, 0, h, { kind: 'stack' }); this.blink(x, h + 1, z); },
  containerYard(cx, cz) {
    const cols = [0xb23a2a, 0x2f5f8f, 0xd2a22a, 0x3a7a4a, 0x8a8a8a, 0x7a3a8a, 0xc26a2a];
    for (let a = 0; a < 3; a++) for (let b = 0; b < 4; b++) { if (this.r() < 0.12) continue; const x = cx - 28 + a * 28, z = cz - 36 + b * 24, st = rndiSeed(this, 1, 4); const c = this.rp(cols); for (let s = 0; s < st; s++) { this.pBox.add(x, s * 2.6, z, 6.1, 2.6, 24, 0, this.rp(cols)); } Col.box(x, z, 6.1, 24, 0, st * 2.6, { kind: 'container' }); this.pBox.add(x + 6.4, 0, z, 6.1, 2.6, 24, 0, c); Col.box(x + 6.4, z, 6.1, 24, 0, 2.6, { kind: 'container' }); }
  },
  special(i, j, d, cx, cz) {
    const R = this.rr.bind(this);
    if (i === 5 && j === 12) { this.add({ x: cx, z: cz, w: 44, d: 44, h: 38, color: 0x8c4a3a, style: 0, solid: false }); this.add({ x: cx, z: cz, w: 14, d: 14, h: 4, y: 38, color: 0x4a4a48, style: 2, collide: false }); this.add({ x: cx - 40, z: cz + 6, w: 12, d: 28, h: 15, color: 0xa07058, style: 0 }); this.add({ x: cx + 40, z: cz - 6, w: 12, d: 30, h: 22, color: 0x6d6a62, style: 0 }); return true; }
    if (i === 3 && j === 10) { this.add({ x: cx - 18, z: cz + 12, w: 26, d: 40, h: 9, color: 0x5a4a6a, style: 0 }); this.add({ x: cx + 22, z: cz + 12, w: 28, d: 40, h: 16, color: 0x8a6a4a, style: 0 }); const wb = this.add({ x: cx + 20, z: cz - 25, w: 40, d: 34, h: 11, color: 0x6a707a, style: 2, kind: 3 }); wb.hidden = true; this.whPos = { x: wb.x, z: wb.z }; return true; }
    if (i === 6 && j === 10) { this.add({ x: cx, z: cz, w: 22, d: 22, h: 62, color: 0xb09a7a, style: 0 }); this.add({ x: cx, z: cz, w: 28, d: 28, h: 6, y: 52, color: 0x806a50, style: 0, collide: false }); this.pCyl.add(cx, 50, cz - 11.5, 6, 0.8, 6, 0, 0xf0ecd8); this.emBox.add(cx, 56, cz - 11.6, 8, 8, 0.3, 0, 0xfff0c0); this.pBox.add(cx, 62, cz, 18, 14, 18, 0, 0x6a4a3a); for (const [x, z] of [[-30, -30], [30, 30], [-30, 30], [30, -30]]) this.add({ x: cx + x, z: cz + z, w: 24, d: 24, h: R(14, 24), color: this.rp(PAL.old), style: 0 }); return true; }
    if (i === 10 && j === 10) { this.add({ x: cx, z: cz, w: 76, d: 56, h: 38, color: 0xdfe6ea, style: 0, solid: false }); this.add({ x: cx + 22, z: cz - 10, w: 30, d: 30, h: 18, y: 38, color: 0xdfe6ea, style: 0 }); this.emBox.add(cx, 30, cz + 28.3, 10, 2.4, 0.3, 0, 0xff3030); this.emBox.add(cx, 30, cz + 28.3, 2.4, 10, 0.3, 0, 0xff3030); this.add({ x: cx - 16, z: cz, w: 26, d: 26, h: 0.5, y: 76, color: 0x333333, collide: false }); return true; }
    if (i === 12 && j === 11) { this.add({ x: cx, z: cz - 6, w: 64, d: 48, h: 24, color: 0xcfc6b0, style: 0, solid: false }); for (let c = -3; c <= 3; c++) { this.pBox.add(cx + c * 8.5, 0, cz + 20, 2, 14, 2, 0, 0xe8e0cc); } this.add({ x: cx, z: cz + 20, w: 64, d: 4, h: 3, y: 14, color: 0xcfc6b0, style: 0, collide: false }); this.emBox.add(cx, 18, cz + 22.2, 20, 2.2, 0.3, 0, 0xffd070); return true; }
    if (i === 12 && j === 12) { // central plaza w/ fountain + ferris wheel
      this.pCyl.add(cx, 0, cz, 9.2, 1.15, 9.2, 0, 0x8d8b84); this.pCyl.add(cx, 0.95, cz, 8.3, 0.28, 8.3, 0, 0x2e7f9c); this.pCyl.add(cx, 1.1, cz, 3.4, 0.55, 3.4, 0, 0x9a988f); this.pCyl.add(cx, 1.6, cz, 3.0, 0.14, 3.0, 0, 0x3a93b0); this.pCyl.add(cx, 1.1, cz, 0.95, 3.2, 0.95, 0, 0xaaa8a0); this.pCyl.add(cx, 4.0, cz, 2.0, 0.3, 2.0, 0, 0x9a988f); this.pCyl.add(cx, 4.28, cz, 1.7, 0.08, 1.7, 0, 0x3a93b0); this.pCyl.add(cx, 4.3, cz, 0.35, 1.6, 0.35, 0, 0xc8d8e0); Col.box(cx, cz, 18, 18, 0, 1.2, { kind: 'fountain' });
      for (let a = 0; a < 5; a++) { const an = a / 5 * TAU; const x = cx + Math.cos(an) * 34, z = cz + Math.sin(an) * 34; this.tree(x, z, 1.1); } this.add({ x: cx - 36, z: cz - 36, w: 16, d: 16, h: 10, color: 0xb7c1c9, style: 1 }); this.add({ x: cx + 36, z: cz + 36, w: 16, d: 16, h: 12, color: 0xa3adb8, style: 1 }); return true;
    }
    if (i === 17 && j === 7) { // Horizon Dynamics HQ
      this.add({ x: cx, z: cz, w: 84, d: 84, h: 20, color: 0xe8f0f2, style: 1, solid: false }); this.add({ x: cx, z: cz, w: 52, d: 52, h: 150, y: 20, color: 0xc9e6ee, style: 1 }); this.add({ x: cx, z: cz, w: 34, d: 34, h: 60, y: 170, color: 0xa8d4e0, style: 1 }); this.pCyl.add(cx, 230, cz, 0.7, 30, 0.7, 0, 0xcccccc); this.blink(cx, 260, cz);
      this.emBox.add(cx, 150, cz + 26.2, 24, 5, 0.4, 0, 0x55ddff); this.emBox.add(cx, 150, cz - 26.2, 24, 5, 0.4, 0, 0x55ddff); return true;
    }
    if (i === 16 && j === 5) { // destroyed Meridian Engine site
      const ring = 18; for (let a = 0; a < ring; a++) { const an = a / ring * TAU, rr = 26 + this.r() * 6; const x = cx + Math.cos(an) * rr, z = cz + Math.sin(an) * rr, h = R(5, 15); this.pBox.add(x, 0, z, R(4, 8), h, R(4, 8), an + this.r(), 0x3c3c40); Col.box(x, z, 6, 6, 0, h, { kind: 'debris' }); }
      this.emBox.add(cx, 0.2, cz, 22, 0.3, 22, 0, 0x8a3dff); this.pCyl.add(cx, 0, cz, 9, 12, 9, 0, 0x1a1020); Col.box(cx, cz, 18, 18, 0, 12, { kind: 'engine' }); this.engineCore = new V3(cx, 8, cz);
      this.add({ x: cx - 40, z: cz - 40, w: 14, d: 10, h: 9, color: 0x6a6a70, style: 2 }); this.add({ x: cx + 40, z: cz + 38, w: 14, d: 10, h: 12, color: 0x6a6a70, style: 2 }); return true;
    }
    if (i === 5 && j === 19) { // substation (Overload arena) — mostly open
      for (const [x, z] of [[-40, -40], [40, -40], [-40, 40], [40, 40]]) { this.pBox.add(cx + x, 0, cz + z, 8, 7, 8, 0, 0x5a6a5a); Col.box(cx + x, cz + z, 8, 8, 0, 7, { kind: 'xfmr' }); this.emBox.add(cx + x, 7, cz + z, 5, 0.4, 5, 0, 0x66ccff); }
      this.add({ x: cx, z: cz - 40, w: 30, d: 12, h: 10, color: 0x6b6f72, style: 2 }); for (let a = 0; a < 6; a++) { const x = cx - 30 + a * 12; this.pCyl.add(x, 0, cz + 6, 0.6, 14, 0.6, 0, 0x888888); this.pBox.add(x, 12, cz + 6, 5, 0.5, 0.5, 0, 0x888888); } this.substation = new V3(cx, 0, cz); return true;
    }
    if (i === 2 && j === 20) { // power station with cooling towers
      for (const [x, z] of [[-22, -20], [22, -20], [0, 26]]) { const g = new T.CylinderGeometry(1, 1.5, 1, 20, 1, true); this.pCyl.add(cx + x, 0, cz + z, 14, 46, 14, 0, 0xb8b8b0); Col.box(cx + x, cz + z, 26, 26, 0, 46, { kind: 'tower' }); this.smokeSrc = (this.smokeSrc || []); this.smokeSrc.push(new V3(cx + x, 48, cz + z)); } return true;
    }
    if (i === 14 && j === 19) { // docks warehouses + crane
      this.add({ x: cx - 20, z: cz - 14, w: 44, d: 52, h: 14, color: 0x6e7b87, style: 2 }); this.crane(cx + 30, cz + 20); this.crane(cx + 30, cz - 20); return true;
    }
    if (i === 22 && j === 1) { // scenic overlook
      const base = groundHeight(cx, cz); for (let a = 0; a < 3; a++) this.add({ x: cx + (a - 1) * 24, z: cz - 26 + a * 4, w: 18, d: 20, h: 8 + 4, y: base - 4, color: this.rp(PAL.heights), style: 3 }); Col.box(cx, cz + 32, 40, 8, base - 2, base + 1.2, { kind: 'overlook' }); this.pBox.add(cx, base - 2, cz + 32, 40, 3.2, 8, 0, 0x8a8a84); this.overlook = new V3(cx, base + 1.3, cz + 32); for (let t = 0; t < 14; t++) { const x = cx + R(-44, 44), z = cz + R(-44, 10); if (!this.blocked(x, z, 4)) this.tree(x, z, R(1.2, 1.8), groundHeight(x, z)); } return true;
    }
    if (d === 'harbor' && i === 17 && j === 21) { // pier extends
      return false;
    }
    return false;
  },
  crane(x, z) { const h = 40; for (const [a, b] of [[-5, -4], [5, -4], [-5, 4], [5, 4]]) this.pBox.add(x + a, 0, z + b, 1, h, 1, 0, 0xd2a22a); this.pBox.add(x, h, z, 14, 1.2, 60, 0, 0xd2a22a); Col.box(x, z, 12, 10, 0, h, { kind: 'crane' }); },
  landmarks() {
    // Harbor piers (standable) & cargo ships
    for (let a = 0; a < 6; a++) { const x = -60 + a * 110, z = 1260; this.pBox.add(x, 0, z, 9, 0.9, 140, 0, 0x6a5a48); Col.box(x, z, 9, 140, 0, 0.9, { kind: 'pier' }); }
    for (let a = 0; a < 3; a++) { const x = 1020 + a * 120, z = 960 + a * 60; this.ship(x, z, a * 0.2); }
    this.ship(340, 1340, 0); this.ship(700, 1300, Math.PI);
    // eastern bay docks
    this.pBox.add(980, 0, 780, 60, 0.9, 10, 0, 0x6a5a48); Col.box(980, 780, 60, 10, 0, 0.9, { kind: 'pier' });
    // Bridge towers (main bridge z=0)
    for (const sx of [RIVER.x0 - 40, RIVER.x1 + 40]) for (const sz of [-9, 9]) { this.pBox.add(sx, 0, sz, 5, 95, 5, 0, 0xc0392b); Col.box(sx, sz, 5, 5, 0, 95, { kind: 'btower' }); }
    for (const sx of [RIVER.x0 - 40, RIVER.x1 + 40]) { this.pBox.add(sx, 70, 0, 6, 3, 24, 0, 0xc0392b); this.pBox.add(sx, 40, 0, 6, 3, 24, 0, 0xc0392b); }
    // bridge decks (standable, slightly raised) + railings
    for (const bz of BRIDGE_Z) { this.pBox.add((RIVER.x0 + RIVER.x1) / 2, 0.02, bz, RIVER.x1 - RIVER.x0 + 60, 0.5, 24, 0, 0x2a2b30); Col.box((RIVER.x0 + RIVER.x1) / 2, bz, RIVER.x1 - RIVER.x0 + 60, 24, 0, 0.5, { kind: 'bridge', noBlock: true }); for (const s of [-12, 12]) { this.pBox.add((RIVER.x0 + RIVER.x1) / 2, 0.4, bz + s, RIVER.x1 - RIVER.x0 + 60, 1.1, 0.4, 0, 0x777b80); Col.box((RIVER.x0 + RIVER.x1) / 2, bz + s, RIVER.x1 - RIVER.x0 + 60, 0.6, 0, 1.3, { kind: 'rail' }); } }
    // suspension cables
    for (const sz of [-9, 9]) for (let a = 0; a < 18; a++) { const f = a / 17, x = lerp(RIVER.x0 - 40, RIVER.x1 + 40, f), y = 12 + Math.pow(Math.abs(f - 0.5) * 2, 2) * 80; this.pBox.add(x, y, sz, 7, 0.4, 0.4, 0, 0xc0392b); if (a % 3 === 0) this.pBox.add(x, 0.5, sz, 0.2, y, 0.2, 0, 0xaaaaaa); }
    // Heights mountain road ribbon (visual stripes) – winding road
    this.mountainRoad = []; for (let a = 0; a <= 40; a++) { const f = a / 40; const x = 990 + f * 380 + Math.sin(f * 18) * 40, z = -140 - f * 1150; this.mountainRoad.push(new V3(x, groundHeight(x, z) + 0.15, z)); }
    const mr = this.mountainRoad; for (let a = 0; a < mr.length - 1; a++) { const p = mr[a], q = mr[a + 1], len = p.distanceTo(q), ang = Math.atan2(q.x - p.x, q.z - p.z); const slope = Math.atan2(q.y - p.y, len); const idx = this.pBox.add((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2, 9, 0.3, len + 1, ang, 0x2a2b30); }
    // antenna towers with beacons on tall buildings handled in tower(); gas station etc skipped
    // Park pavilion
    for (const [x, z] of [[-6, -6], [6, -6], [-6, 6], [6, 6]]) { this.pBox.add(-60 + x * 1.2, 0, -760 + z * 1.2, 1, 5, 1, 0, 0xe8e0cc); } this.pBox.add(-60, 5, -760, 18, 0.6, 18, 0, 0x9a4a3a);
    // benches & lamps in park paths — skip
  },
  ship(x, z, ry) { const L = 120, W = 22; this.pBox.add(x, -2, z, W, 8, L, ry, 0x2a3a4a); Col.box(x, z, W, L, -2, 6, { kind: 'ship', ry }); this.pBox.add(x, 6, z + 40, 14, 14, 18, ry, 0xe8e8e8); const cols = [0xb23a2a, 0x2f5f8f, 0xd2a22a, 0x3a7a4a]; for (let a = 0; a < 5; a++) for (let s = 0; s < 3; s++) this.pBox.add(x + (s - 1) * 6.3, 6, z - 40 + a * 14 - 10, 6.1, 2.6 * (1 + (a + s) % 3), 12, ry, cols[(a + s) % 4]); },
  rail() {
    // elevated monorail loop around downtown: x∈[-600,600], z∈[-240,840]
    const X0 = -600, X1 = 600, Z0 = -240, Z1 = 840, y = 13; this.railPath = [new V3(X0, y + 1.5, Z0), new V3(X1, y + 1.5, Z0), new V3(X1, y + 1.5, Z1), new V3(X0, y + 1.5, Z1)];
    const seg = (x0, z0, x1, z1) => { const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = Math.abs(x1 - x0) + 6, d = Math.abs(z1 - z0) + 6; this.pBox.add(cx, y, cz, w, 1.2, d, 0, 0x55595e); Col.box(cx, cz, w, d, y, y + 1.2, { kind: 'rail', noBlock: false }); const len = Math.abs(x1 - x0) + Math.abs(z1 - z0); for (let s = 60; s < len; s += 60) { const f = s / len, px = lerp(x0, x1, f), pz = lerp(z0, z1, f); const mx = ((px % 120) + 120) % 120, mz = ((pz % 120) + 120) % 120; if ((mx < 14 || mx > 106) && (mz < 14 || mz > 106)) continue; this.pBox.add(px, 0, pz, 1.8, y, 1.8, 0, 0x6a6e72); Col.box(px, pz, 1.8, 1.8, 0, y, { kind: 'pillar' }); } };
    seg(X0, Z0, X1, Z0); seg(X1, Z0, X1, Z1); seg(X1, Z1, X0, Z1); seg(X0, Z1, X0, Z0);
    for (const [x, z] of [[X0, Z0], [X1, Z0], [X1, Z1], [X0, Z1]]) { this.pBox.add(x, y + 1.2, z, 16, 0.4, 16, 0, 0x888c90); this.emBox.add(x, y + 6, z, 4, 0.6, 0.4, 0, 0x55ddff); }
    this.railLen = [2 * (X1 - X0), 2 * (Z1 - Z0)];
  },
  railPos(s) { // s metres along loop (0..perimeter) -> {pos, dir}
    const P = this.railPath, lens = [P[1].x - P[0].x, P[2].z - P[1].z, P[2].x - P[3].x, P[3].z - P[0].z]; let t = ((s % (2 * (lens[0] + lens[1]))) + 2 * (lens[0] + lens[1])) % (2 * (lens[0] + lens[1]));
    if (t < lens[0]) return { pos: new V3(P[0].x + t, P[0].y, P[0].z), dir: new V3(1, 0, 0) }; t -= lens[0];
    if (t < lens[1]) return { pos: new V3(P[1].x, P[1].y, P[1].z + t), dir: new V3(0, 0, 1) }; t -= lens[1];
    if (t < lens[2]) return { pos: new V3(P[2].x - t, P[2].y, P[2].z), dir: new V3(-1, 0, 0) }; t -= lens[2];
    return { pos: new V3(P[3].x, P[3].y, P[3].z - t), dir: new V3(0, 0, -1) };
  },
  streetFurniture() {
    for (let kz = -12; kz <= 12; kz++) for (let kx = -12; kx <= 12; kx++) {
      const x = kx * BS, z = kz * BS; if (waterAt(x, z) || Math.abs(x) > 1430 || Math.abs(z) > 1430) continue; const i = kx + 12, j = kz + 12; if (x > PARK_RECT.x0 && x < PARK_RECT.x1 && z > PARK_RECT.z0 && z < PARK_RECT.z1) continue;
      const gy = groundHeight(x, z); if (this.r() < 0.45) continue;
      for (const [sx, sz] of [[1, 1], [-1, -1], [1, -1], [-1, 1]]) { if (this.r() < 0.5) continue; const lx = x + sx * 13.8, lz = z + sz * 13.8; if (this.blocked(lx, lz, 1)) continue; this.lamp(lx, gy, lz, [lx - sx * 0.7, lz, 1.5]); }
    }
    // random streetlights along road lines
    for (let a = 0; a < 700; a++) { const kx = rndiSeed(this, -11, 11), kz = rndiSeed(this, -11, 11); const axis = this.r() < 0.5; const t = this.rr(16, 104); const x = axis ? kx * BS + (this.r() < 0.5 ? -13.8 : 13.8) : kx * BS + t, z = axis ? kz * BS + t : kz * BS + (this.r() < 0.5 ? -13.8 : 13.8); if (waterAt(x, z) || (x > PARK_RECT.x0 && x < PARK_RECT.x1 && z > PARK_RECT.z0 && z < PARK_RECT.z1) || this.blocked(x, z, 1)) continue; const gy = groundHeight(x, z); this.lamp(x, gy, z, [x, z, 1.2]); }
    // street trees in old meridian & heights
    for (let a = 0; a < 600; a++) { const kx = rndiSeed(this, -12, 11), kz = rndiSeed(this, -12, 11); const axis = this.r() < 0.5; const t = this.rr(16, 104); const side = this.r() < 0.5 ? -14.2 : 14.2; const x = axis ? kx * BS + side : kx * BS + t, z = axis ? kz * BS + t : kz * BS + side; const d = districtOf(bidx(x), bidx(z)); if (d !== 'old' && d !== 'heights' && d !== 'downtown') continue; if (waterAt(x, z) || this.blocked(x, z, 2)) continue; this.tree(x, z, this.rr(0.8, 1.2), groundHeight(x, z)); }
    // hydrants, benches and breakable props
    this.props = []; const kinds = ['barrel', 'bench', 'bin', 'crate2', 'cone'].concat(Assets.has('fire_hydrant_a') ? ['hydrant', 'hydrant', 'hydrant', 'bollard', 'meter', 'news', 'bag'] : []).concat(Assets.has('mailbox') ? ['mailbox', 'dumpster', 'planter', 'planter', 'signpole', 'bikerack', 'vending', 'phone', 'busstop'] : []);
    for (let a = 0; a < 420; a++) { const kx = rndiSeed(this, -11, 11), kz = rndiSeed(this, -11, 11); const axis = this.r() < 0.5; const t = this.rr(16, 104); const side = this.r() < 0.5 ? -13.2 : 13.2; const x = axis ? kx * BS + side : kx * BS + t, z = axis ? kz * BS + t : kz * BS + side; if (waterAt(x, z) || this.blocked(x, z, 1.5) || Math.abs(x) > 1400 || Math.abs(z) > 1400) continue; const k = this.rp(kinds); this.props.push({ kind: k, x, z, y: groundHeight(x, z), alive: true }); }
    this.dressDistricts();
  },
  propMeshes() { // breakable props: real models when available, else the old primitives
    const geo = { barrel: new T.CylinderGeometry(0.45, 0.45, 1, 10), bench: new T.BoxGeometry(1.8, 0.8, 0.6), bin: new T.CylinderGeometry(0.4, 0.35, 0.9, 8), crate2: new T.BoxGeometry(1, 1, 1), cone: new T.ConeGeometry(0.3, 0.8, 8) };
    const colr = { barrel: 0x3a5f8a, bench: 0x6a4a2a, bin: 0x3a3a3e, crate2: 0x8a6a3a, cone: 0xff6a1a };
    const AM = { barrel: [['barrel_03', 1.0], ['Barrel_01', 1.0]], bench: [['painted_wooden_bench', 1.55]], bin: [['metal_trash_can_a', 0.95], ['metal_trash_can_b', 0.95]], crate2: [['wooden_military_crate', 1.0], ['wooden_crate_01', 1.3], ['plastic_crate_01', 1.8], ['cardboard_box_01', 1.8]],
      cone: [['traffic_cone', 1.0]], hydrant: [['fire_hydrant_a', 1.0], ['fire_hydrant_b', 1.0]], bollard: [['bollard', 1.0]], meter: [['parking_meter', 1.0]], news: [['news_box', 1.0]], bag: [['trashbag', 1.2]], mailbox: [['mailbox', 1]], dumpster: [['dumpster', 1]], planter: [['planter', 1]], signpole: [['sign_pole', 1]], bikerack: [['bike_rack', 1]], vending: [['vending', 1]], phone: [['phone_booth', 1]], busstop: [['bus_stop', 1]] };
    const keep = [];
    for (const p of this.props) {
      const am = AM[p.kind]; const toyN = (n) => ((Settings.toy !== false && Assets.has('toy_' + n)) ? 'toy_' + n : n); const pick = am && am.map((a) => [toyN(a[0]), a[1]]).filter((a) => Assets.has(a[0])); let m, w, d, hh;
      if (pick && pick.length) { const a = pick[Math.floor(this.r() * pick.length)]; m = Assets.make(a[0], { s: a[1] }); const sz = m.userData.size; w = sz.x; d = sz.z; hh = sz.y; m.position.set(p.x, p.y, p.z); }
      else if (geo[p.kind]) { m = new T.Mesh(geo[p.kind], new T.MeshStandardMaterial({ color: colr[p.kind], roughness: 0.8 })); const h = p.kind === 'cone' ? 0.4 : p.kind === 'bench' ? 0.4 : p.kind === 'barrel' ? 0.5 : p.kind === 'bin' ? 0.45 : 0.5; m.position.set(p.x, p.y + h, p.z); m.castShadow = true; w = p.kind === 'bench' ? 1.8 : 1; d = p.kind === 'bench' ? 0.7 : 1; hh = h * 2; }
      else continue;
      m.rotation.y = rnd(0, 3); this.group.add(m); p.mesh = m; p.col = Col.box(p.x, p.z, Math.max(w, 0.35), Math.max(d, 0.35), p.y, p.y + hh, { kind: 'prop', prop: p }); keep.push(p);
    }
    this.props = keep;
  },
  signs() {
    const words = ['HORIZON', 'MERIDIAN TRUST', 'NOODLE BAR', 'ARCADE', 'PIZZA', 'VOLT COLA', 'HOTEL', 'METRO NEWS', 'KARAOKE', 'RECORDS', 'DINER 24', 'ELECTRONICS', 'CINEMA', 'SUSHI', 'PHARMACY', 'BOOKS'];
    const colors = ['#ff3a7a', '#3affd0', '#ffd23a', '#3aa0ff', '#b03aff', '#ff7a3a'];
    for (let a = 0; a < 46; a++) { const o = this.blds[Math.floor(this.r() * this.blds.length)]; if (!o || o.h < 14 || o.style === 2) continue; const w = this.rr(5, 9), c = colors[a % colors.length], txt = words[a % words.length];
      const tex = canvasTex(256, 96, (g, W, H) => { g.fillStyle = '#05060a'; g.fillRect(0, 0, W, H); g.strokeStyle = c; g.lineWidth = 6; g.strokeRect(6, 6, W - 12, H - 12); g.fillStyle = c; g.font = 'bold 40px Impact, Arial Black, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.shadowColor = c; g.shadowBlur = 14; g.fillText(txt, W / 2, H / 2 + 2); });
      const m = new T.Mesh(new T.PlaneGeometry(w, w * 0.375), new T.MeshBasicMaterial({ map: tex, toneMapped: false })); m.material.color.setScalar(1.6); const face = Math.floor(this.r() * 4); const ox = face === 0 ? o.w / 2 + 0.1 : face === 1 ? -o.w / 2 - 0.1 : 0, oz = face === 2 ? o.d / 2 + 0.1 : face === 3 ? -o.d / 2 - 0.1 : 0; m.position.set(o.x + ox, o.y + Math.min(o.h * 0.5, this.rr(7, 22)), o.z + oz); m.rotation.y = face === 0 ? Math.PI / 2 : face === 1 ? -Math.PI / 2 : face === 2 ? 0 : Math.PI; this.group.add(m); }
  },
  doorPt(i, j, side, off = 0) { const cx = bc(i), cz = bc(j); const m = { S: [cx + off, cz + 46.5], N: [cx + off, cz - 46.5], E: [cx + 46.5, cz + off], W: [cx - 46.5, cz + off] }[side]; return new V3(m[0], groundHeight(m[0], m[1]), m[1]); },
  makePOIs() {
    const P = World.pois, add = (k, pos, label, icon, extra) => { P[k] = Object.assign({ key: k, pos, label, icon, district: DISTRICTS[districtOf(bidx(pos.x), bidx(pos.z))]?.name }, extra); };
    add('apartment', this.doorPt(5, 12, 'S'), 'Your Apartment', '🏠', { door: 'apartment' });
    add('nexus', this.doorPt(3, 10, 'N', 26), 'The Warehouse (HQ)', '⚡', { door: 'nexus' });
    add('hospital', this.doorPt(10, 10, 'S'), 'Meridian General Hospital', '✚', { door: 'hospital' });
    add('bank', this.doorPt(12, 11, 'S'), 'Meridian Trust Bank', '$', {});
    add('horizon', this.doorPt(17, 7, 'W'), 'Horizon Dynamics HQ', 'H', { door: 'lab' });
    add('engine', new V3(bc(16), 0, bc(5) + 52), 'Meridian Engine Site', '☢', {});
    add('horizonLab', this.doorPt(17, 9, 'S', 0), 'Horizon Sub-Lab Entrance', '▼', { door: 'ruinlab' });
    add('substation', new V3(bc(5), 0, bc(19) + 52), 'Meridian Power Substation', 'Ϟ', {});
    add('plaza', new V3(bc(12), 0, bc(12) + 52), 'Founders Plaza', '◉', {});
    add('clock', this.doorPt(6, 10, 'S'), 'Old Meridian Clock Tower', '◷', {});
    add('docks', new V3(bc(14), 0, bc(19) + 52), 'Harbor Docks', '⚓', {});
    add('bridge', new V3(RIVER.x0 - 30, 0.5, 0), 'Meridian Bridge', '≈', {});
    add('overlook', this.overlook ? this.overlook.clone().add(new V3(0, 0, 8)) : new V3(1200, 30, -1200), 'Heights Overlook', '▲', {});
    add('lake', new V3(LAKE.x + LAKE.rx + 20, 0, LAKE.z), 'Central Park Lake', '~', {});
    add('industrial', new V3(bc(3), 0, bc(19) + 52), 'Foundry Row', '⚙', {});
    for (const [k, i, j, l] of [['sub_old', 7, 12, 'Old Meridian Station'], ['sub_down', 11, 14, 'Founders Station'], ['sub_ind', 4, 18, 'Foundry Station'], ['sub_harbor', 15, 17, 'Harbor Station'], ['sub_park', 12, 1, 'Park Gate Station']]) add(k, this.doorPt(i, j, 'N', -20), l, 'M', { door: 'underground' });
    World.doors = [];
    for (const k in P) if (P[k].door) World.doors.push({ key: k, pos: P[k].pos, to: P[k].door, label: P[k].label });
    // marker beams for doors
  },
};
function rndiSeed(c, a, b) { return Math.floor(a + c.rng() * (b - a + 1)); }
City.generate_ = City.generate; City.generate = function () { this.generate_(); this.propMeshes(); };
