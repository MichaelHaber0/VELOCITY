'use strict';
// ============================================================================
// FX: particles, bolts, rings, debris, floating text, speed lines
// ============================================================================
// One alpha-blended draw for air and floor impacts. The atlas is painted once.
// Keeping an ink edge around the hot centre preserves the shape on bright paving.
const StrikeFX = {
  COUNT: 160, LOW: 40, cursor: 0, live: 0,
  SHARD: 0, FLASH: 1, RING: 2, DUST: 3, SCUFF: 4, WAKE: 5, WARN: 6, SONIC: 7,
  atlas() {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 512;
    const g = c.getContext('2d');
    const disc = (x,y,r,core,rim) => {
      const gr = g.createRadialGradient(x,y,0,x,y,r);
      gr.addColorStop(0,core); gr.addColorStop(1,rim);
      g.fillStyle = gr; g.fillRect(x-r,y-r,r*2,r*2);
    };
    const stroke = (color, w) => { g.lineWidth = w; g.strokeStyle = color; g.stroke(); };
    for (let cell=0;cell<8;cell++) {
      g.save(); g.translate(128+(cell%4)*256,128+256*(cell>>2));
      g.beginPath(); g.rect(-125,-125,250,250); g.clip();
      g.lineJoin = 'round';
      if (cell === this.SHARD || cell === this.WAKE) {
        const spark = cell === this.SHARD;
        g.beginPath(); g.moveTo(-121,0); g.lineTo(61,-40); g.lineTo(118,0); g.lineTo(62,40); g.closePath();
        stroke(spark ? '#a82e03' : '#0958a2',24); stroke(spark ? '#ffa414' : '#45deff',14);
        g.fillStyle = '#fff'; g.fill();
      } else if (cell === this.FLASH) {
        disc(0,0,124,'#ffe19b','#ffad1700');
        for (let j=0;j<2;j++) {
          g.beginPath();
          for (let i=0;i<24;i++) {
            const a = i*TAU/24, r = (i%2 ? 28 : 80+33*Math.cos(7*a))*(1-j*.37);
            g.lineTo(Math.cos(a)*r,Math.sin(a)*r);
          }
          g.closePath(); g.fillStyle = j ? '#fff' : '#ffc324'; g.fill();
        }
      } else if (cell === this.DUST) {
        for (let j=0;j<17;j++) {
          const a = j*2.4, r = 49*Math.sin(j*1.6);
          disc(r*Math.cos(a),r*Math.sin(a),53+19*Math.cos(j),j%2 ? '#ffecd191' : '#948d9280','#ccc3bb00');
        }
      } else if (cell === this.SCUFF) {
        disc(0,0,114,'#09101fbc','#14264100');
        for (let i=0;i<13;i++) {
          g.rotate(2.4); g.beginPath(); g.moveTo(4,-3);
          g.lineTo(40,4); g.lineTo(58,-5); g.lineTo(90+25*Math.cos(i*4),0);
          stroke('#d8ded875',5); stroke('#141625e8',3);
        }
      } else {
        const warm = cell !== this.SONIC;
        for (let j=0;j<2;j++) {
          const n = j ? 8 : 3;
          for (let i=0;i<n;i++) {
            const a=i*TAU/n;
            g.beginPath(); g.arc(0,0,j ? 114 : 96,a,a+(j ? .52 : .92)*TAU/n);
            stroke(warm ? '#782114' : '#153569',j ? 6 : 13);
            stroke(warm ? '#ffba30' : '#46dcff',j ? 4 : 10);
            if (!j) stroke('#fffbdc',4);
          }
        }
        if (cell === this.WARN) {
          // A transparent outer stop keeps the texture corners off the street.
          const glow = g.createRadialGradient(0,0,0,0,0,112);
          glow.addColorStop(0,'#ff330000'); glow.addColorStop(.78,'#ff502060'); glow.addColorStop(1,'#ff521000');
          g.fillStyle = glow; g.fillRect(-112,-112,224,224);
          for (let i=0;i<4;i++) {
            g.rotate(Math.PI/2); g.fillStyle = '#ff6531';
            g.beginPath(); g.moveTo(88,-18); g.lineTo(61,0); g.lineTo(88,18); g.fill(); stroke('#fff',3);
          }
        }
      }
      g.restore();
    }
    const map = new T.CanvasTexture(c); map.colorSpace = T.SRGBColorSpace; return map;
  },
  init(scene) {
    const geo = new T.PlaneGeometry(1,1);
    this.data = new T.InstancedBufferAttribute(new Float32Array(this.COUNT*3),3).setUsage(T.DynamicDrawUsage);
    geo.setAttribute('tile',this.data);
    const mat = new T.ShaderMaterial({
      uniforms: { atlas: { value: this.atlas() } }, transparent:true, depthWrite:false, side:T.DoubleSide, forceSinglePass:true,
      vertexShader:`attribute vec3 tile; varying vec2 vUv; varying vec2 vGain;
        void main(){
          vUv=(vec2(mod(tile.x,4.),1.-floor(tile.x/4.)) + uv*.97+.015)*vec2(.25,.5);
          vGain=tile.yz;
          gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
        }`,
      fragmentShader:`uniform sampler2D atlas; varying vec2 vUv; varying vec2 vGain;
        void main(){
          vec4 texel=texture2D(atlas,vUv);
          gl_FragColor=vec4(texel.rgb*vGain.y,texel.a*vGain.x);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    });
    this.mesh = new T.InstancedMesh(geo,mat,this.COUNT);
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage); this.mesh.frustumCulled = false;
    this.mesh.count = 0; this.mesh.renderOrder = 2; scene.add(this.mesh);
    this.d = new T.Object3D(); this.center = new V3(); this.air = new V3(0,0,1);
    this.pool = Array.from({ length:this.COUNT }, () => ({
      pos:new V3(), v:new V3(), t:0, life:0, angle:0, w:0, h:0, kind:0, strength:1, alpha:1
    }));
  },
  low() { return Game.perfLight || Settings.quality === 'low'; },
  put(kind, p, w, h, life, angle=0, strength=1, alpha=1) {
    const n = this.low() ? this.LOW : this.COUNT;
    const i = this.cursor % n, o = this.pool[i]; this.cursor = (i+1)%n;
    this.live = Math.max(this.live,i+1);
    o.t = o.life = life; o.kind = kind; o.w = w; o.h = h; o.angle = angle; o.strength = strength; o.alpha = alpha;
    o.pos.copy(p); o.v.set(0,0,0); return o;
  },
  surface(x,z,y) {
    const gy = Col.groundAt(x,z,y,.08,.13);
    // City kit asphalt and pavers sit 4 and 9 cm above the collision plane.
    // Respect actual colliders on roofs, in interiors and over the river.
    if (!City.roadGroup || G.interior || gy > groundHeight(x,z)+.01 ||
        (x>PARK_RECT.x0 && x<PARK_RECT.x1 && z>PARK_RECT.z0 && z<PARK_RECT.z1) || waterAt(x,z)) return gy;
    const axis = Math.min(Math.abs(x-Math.round(x/BS)*BS),Math.abs(z-Math.round(z/BS)*BS));
    return gy + (axis < 12 ? .04 : axis <= 15.6 ? .09 : 0);
  },
  floor(kind,p,size,dur,alpha) {
    const y = this.surface(p.x,p.z,p.y);
    if (p.y-y > 2.6 || waterAt(p.x,p.z)) return;
    const o = this.put(kind,p,size,size,dur,kind===this.WARN ? 0 : rnd(0,TAU),1,alpha);
    o.pos.y = y+.019;
  },
  impact(p, k, debris) {
    if (Settings.reduceFx || p.distanceToSquared(Player.pos)>85*85) return;
    const low = this.low(), n = low ? 4 : debris ? 13 : 10;
    this.floor(this.SCUFF,p,k*2.35,low ? .65 : 3.25,.93);
    if (debris) {
      for (let i=0;i<(low?2:7);i++) {
        const a = TAU*i/8, s = rnd(.76,1.47)*k;
        const cloud = this.put(this.DUST,p,s,s*.86,rnd(.43,.78),a,1,.65);
        cloud.pos.y -= .22*k; cloud.v.set(Math.cos(a)*1.65,rnd(.28,1.25),Math.sin(a)*1.65);
      }
    }
    const ring = this.put(this.RING,p,1.86*k,1.86*k,.33,rnd(0,TAU),1.5,.96);
    // Move the centre just in front of the contact instead of burying it in a torso.
    if (!debris) ring.pos.lerp(G.camera.position,Math.min(.2,.39/Math.max(.5,p.distanceTo(G.camera.position))));
    if (Settings.flashing) this.put(this.FLASH,ring.pos,1.05*k,1.05*k,.14,rnd(0,TAU),2.75);
    const start = rnd(0,TAU);
    for (let i=0;i<n;i++) {
      const a = start + TAU*i/n, v = rnd(3.4,8.8), w = rnd(.19,.57)*k;
      const o = this.put(this.SHARD,p,w,w*.24,rnd(.17,.36),a,2.6);
      o.v.set(Math.cos(a)*v,Math.sin(a)*v*.85,0).applyQuaternion(G.camera.quaternion);
      o.pos.addScaledVector(o.v,.03);
    }
  },
  combat(dt) {
    for (let i=0;i<G.enemies.length;i++) {
      const e = G.enemies[i], scale = e.def.scale || 1;
      const hit = e.flash > 0 && e.hp < (e._fxHp ?? e.maxHp);
      e._fxHp = e.hp;
      if (Settings.reduceFx || e.removed || e.pos.distanceToSquared(Player.pos) > 45*45) {
        e._wake = 0; continue;
      }
      if (hit) {
        this.center.copy(e.pos); this.center.y += 1.17*scale;
        this.impact(this.center,clamp(scale,.85,1.4),false);
        e._wake = .32; e._wakeNext = 0;
      }
      if (e.ko) continue;
      if (e.state === 'windup' && !(e.stun > 0)) {
        const k = clamp(e.t/(e.windT || .5),0,1);
        this.floor(this.WARN,e.pos,(2.45-.68*k)*scale,dt,.74+k*.26);
      }
      if (e._wake > 0) {
        e._wake -= dt; e._wakeNext -= dt;
        if (!this.low() && e._wakeNext <= 0 && e.vel.lengthSq() > 15) {
          e._wakeNext = .036;
          const cam = G.camera.matrixWorld.elements, v = e.vel;
          const angle = Math.atan2(cam[4]*v.x+cam[5]*v.y+cam[6]*v.z,cam[0]*v.x+cam[1]*v.y+cam[2]*v.z);
          for (let j=0;j<2;j++) {
            const o = this.put(this.WAKE,e.pos,.94,.115,.19,angle,1.8,.78);
            o.pos.addScaledVector(v,-.085); o.pos.y += (j ? .66 : 1.23)*scale;
          }
        }
      }
    }
  },
  update(dt) {
    if (G.state === 'play' || G.state === 'cutscene') this.combat(dt);
    if (Settings.reduceFx || G.state === 'menu') {
      for (let i=0;i<this.live;i++) this.pool[i].t = 0;
      this.live = this.cursor = this.mesh.count = 0;
    }
    if (!this.live) return;
    const d = this.d, limit = this.low() ? this.LOW : this.COUNT;
    if (this.live > limit) { for (let i=limit;i<this.live;i++) this.pool[i].t=0; this.live = limit; }
    let n = 0;
    for (let i=0;i<this.live;i++) {
      const o = this.pool[i], kind = o.kind;
      if (o.t <= 0) continue;
      if (kind === this.FLASH && !Settings.flashing) { o.t = 0; continue; }
      const f = 1-o.t/o.life; o.t -= dt;
      let a = 1-f, size = 1;
      if (kind === this.SHARD) { o.v.y -= dt*7; size = 1-f*f; a = Math.min(1,a*2); }
      if (kind === this.DUST) { size = .28+f*1.75; a *= Math.min(1,f*9); }
      if (kind === this.SCUFF) a = Math.min(1,a*2.5);
      if (kind === this.RING || kind === this.SONIC) size = .24+.76*(1-a*a*a);
      if (kind === this.FLASH) size = .64+.5*Math.sin(Math.PI*f);
      if (kind === this.WAKE) size = 1+f*.45;
      o.pos.addScaledVector(o.v,dt); d.position.copy(o.pos);
      if (kind === this.SCUFF || kind === this.WARN) d.rotation.set(-Math.PI/2,0,o.angle);
      else { d.quaternion.copy(G.camera.quaternion); d.rotateOnAxis(this.air,o.angle+f*(kind === this.RING ? .67 : 0)); }
      d.scale.set(o.w*size,o.h*size,1); d.updateMatrix(); this.mesh.setMatrixAt(n,d.matrix);
      this.data.setXYZ(n,kind,a*o.alpha,o.strength); n++;
    }
    this.mesh.count = n;
    if (n) { this.data.needsUpdate = true; this.mesh.instanceMatrix.needsUpdate = true; }
    else this.cursor = this.live = 0;
  },
};

// One continuous, distance-sampled wake instead of rebuilding overlapping
// lightning bolts every few milliseconds. Three strands share one draw.
const SpeedWake = {
  steps: 24, count: 0, echoes: [], source: null,
  init(scene) {
    this.scene = scene;
    this.points = new Float32Array(this.steps*3);
    const geo = new T.BufferGeometry(), indices = [], uv = [];
    this.position = new T.BufferAttribute(new Float32Array(this.steps*3*6),3).setUsage(T.DynamicDrawUsage);
    for (let band=0;band<3;band++) for (let i=0;i<this.steps;i++) {
      const k = (band*this.steps+i)*2;
      uv.push(i/(this.steps-1),-1,i/(this.steps-1),1);
      if (i) indices.push(k-2,k-1,k,k,k-1,k+1);
    }
    geo.setIndex(indices); geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2)); geo.setAttribute('position',this.position);
    const mat = new T.ShaderMaterial({
      uniforms:{ tint:{value:new C3()}, opacity:{value:1} },
      transparent:true, depthWrite:false, side:T.DoubleSide, forceSinglePass:true,
      vertexShader:`varying vec2 ribbon;
        void main(){ ribbon = uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader:`varying vec2 ribbon; uniform vec3 tint; uniform float opacity;
        void main(){
          float edge=abs(ribbon.y), core=1.-smoothstep(.055,.195,edge), glow=pow(1.-edge,2.);
          float alpha=opacity*(1.-smoothstep(.06,1.,ribbon.x))*smoothstep(0.,.046,ribbon.x);
          gl_FragColor=vec4(tint*(.23+glow*1.1)+core*.75,alpha*(.23+.7*glow+.2*core)*(1.-smoothstep(.56,1.,edge)));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    });
    this.mesh = new T.Mesh(geo,mat); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 1; scene.add(this.mesh);
  },
  clear() {
    this.count = 0; this.mesh.visible = false;
    for (let i=0;i<this.echoes.length;i++) this.echoes[i].visible = false;
  },
  // Snapshot two poses once per avatar. They share the figure's geometry and
  // own no shadows. Never redraw the character for every sample on the trail.
  resetEchoes() {
    for (const g of this.echoes) { this.scene.remove(g); Char.freeGhost(g); }
    this.source = null; this.echoes.length = 0;
  },
  update(P) {
    if (this.source && this.source !== P.hum) this.resetEchoes();
    const side = P.swoosh || 0, k = Math.max(side,clamp((P.speedN-.36)*1.3,0,1)*.72);
    if (!P.hero || !(G.state === 'play' || G.state === 'cutscene') || Settings.reduceFx || !Settings.motion ||
        P.downed || Cam.fp || P.swim || k < .045) { this.clear(); return; }
    const q = this.points, pos = P.pos, low = StrikeFX.low(), n = low ? 9 : this.steps;
    // Let the speed light trail the suit. A light inside the head bleaches
    // the figure and the wet street at the lens-facing end of a turn.
    if (!Cinema.active && P.castT <= 0 && World.playerLight) {
      const v = P.vel, behind = -1.55 / Math.max(18,Math.hypot(v.x,v.z));
      World.playerLight.position.set(pos.x+v.x*behind,pos.y+1.2,pos.z+v.z*behind);
    }
    const dist = Math.hypot(q[0]-pos.x,q[1]-pos.y,q[2]-pos.z);
    if (dist > 18) this.clear();
    if (!this.count || dist > .045) {
      q.copyWithin(3,0,q.length-3); this.count = Math.min(this.count+1,n);
    }
    q[0] = pos.x; q[1] = pos.y; q[2] = pos.z;
    if (this.count < 2) { this.mesh.visible = false; return; }
    const attr = this.position, opacity = clamp(k*1.32*Settings.motion,0,1), uniforms = this.mesh.material.uniforms;
    if (this.tint !== G.prog.app.lightning) {
      this.tint = G.prog.app.lightning; uniforms.tint.value.set(this.tint);
    }
    uniforms.opacity.value = opacity;
    const size = Math.min(this.count,n), bands = low ? 1 : 3;
    for (let i=0;i<this.steps;i++) {
      const u = i/(this.steps-1), s = u*(size-1), f = s-Math.floor(s);
      const a = Math.floor(s)*3, b = Math.min(a+3,3*(size-1));
      const x = lerp(q[a],q[b],f), y = lerp(q[a+1],q[b+1],f), z = lerp(q[a+2],q[b+2],f);
      const dx = q[b]-q[a], dz = q[b+2]-q[a+2], inv = 1/(Math.hypot(dx,dz)||1);
      for (let band=0;band<bands;band++) {
        const sign = band === 0 ? 0 : band === 1 ? 1 : -1;
        const h = y + 1 + sign*.41 + Math.sin(u*6.2+band*2)*(.05+side*.13)*u;
        const w = (band ? .13 : .35)*(.36+.64*k)*(1-.78*u);
        const offset = sign*(.2+u*.32)+Math.sin(u*10+band)*.06;
        const index = (band*this.steps+i)*2;
        attr.setXYZ(index,x+dz*inv*(offset-w*.5),h-w,z-dx*inv*(offset-w*.5));
        attr.setXYZ(index+1,x+dz*inv*(offset+w*.5),h+w,z-dx*inv*(offset+w*.5));
      }
    }
    this.mesh.geometry.setDrawRange(0,6*bands*(this.steps-1)); attr.needsUpdate = true; this.mesh.visible = true;
    const echo = !low && side > .36 && size > 6;
    if (echo && !this.source) {
      this.source = P.hum;
      for (let i=0;i<2;i++) {
        const g = Char.ghost(P.hum,uniforms.tint.value.getHex(),i ? .11 : .22);
        this.echoes.push(g); this.scene.add(g);
      }
    }
    for (let i=0;i<this.echoes.length;i++) {
      const g = this.echoes[i], offset = i ? 11 : 5;
      g.visible = echo && size > offset;
      if (g.visible) { g.position.fromArray(q,offset*3); g.rotation.y = P.yaw; }
    }
  }
};

const FX = {
  maxP: 6000, n: 0, pos: null, vel: null, col: null, life: null, size: null, grav: null, a0: null, pts: null, geo: null, tmpC: new C3(),
  rings: [], bolts: [], texts: [], fires: [], ghosts: [], shake: 0, flash: 0, speedLines: null,
  // Fixed pool of water beads, drawn as a single set of camera-facing quads. Phase, flight
  // time and landing radius live on the GPU, so no simulation slots or per-frame uploads.
  fountainSpray(group, x, z) {
    const geo = new T.InstancedBufferGeometry(), plane = new T.PlaneGeometry(2, 2);
    geo.setAttribute('position', plane.attributes.position); geo.setIndex(plane.index);
    const params = [], path = [], rand = mulberry32(616);
    // Each arc obeys g=9.81. Specify its apex above the nozzle and solve for flight time.
    const arc = (angle, r0, r1, y0, y1, rise, count, width) => {
      const duration = Math.sqrt(2 * rise / 9.81) + Math.sqrt(2 * (rise + y0 - y1) / 9.81);
      for (let i = 0; i < count; i++) {
        params.push(angle + (rand() - .5) * .024, i / count, duration, width * (.58 + .64 * rand()));
        path.push(r0, r1 + (rand() - .5) * .21, y0, y1);
      }
    };
    for (let i = 0; i < 8; i++) {
      const a = (i + .5) * TAU / 8;
      arc(a, .12, 6.1, 5.85, 1.24, 1.02, 76, .056);
      arc(a + .38, 1.65, 2.73, 4.36, 1.75, .032, 32, .063);
      arc(a, 2.95, 3.98, 1.73, 1.24, .06, 19, .055);
      for (let j = 0; j < 7; j++) arc(a + (rand() - .5) * .084, 6.1, 5.65 + rand(), 1.25, 1.24, .08 + .34 * rand(), 3, .036);
    }
    geo.setAttribute('jet', new T.InstancedBufferAttribute(new Float32Array(params), 4));
    geo.setAttribute('path', new T.InstancedBufferAttribute(new Float32Array(path), 4));
    geo.instanceCount = path.length / 4;
    geo.boundingSphere = new T.Sphere(new V3(0, 3.5, 0), 8.5);
    const mat = new T.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uTime: UNI.uTime, uNight: UNI.uNight },
      vertexShader: `
        attribute vec4 jet,path; uniform float uTime; varying vec2 vUv; varying float vShine;
        void main(){
          float t=fract(jet.y+uTime/jet.z);
          float rise=4.905*jet.z*jet.z;
          vec2 dir=vec2(cos(jet.x),sin(jet.x));
          vec3 p=vec3(dir.x,0.,dir.y)*mix(path.x,path.y,t);
          p.y=mix(path.z,path.w,t)+rise*t*(1.-t);
          vec4 mv=modelViewMatrix*vec4(p,1.);
          vec3 dv=vec3(dir.x,0.,dir.y)*(path.y-path.x);
          dv.y=path.w-path.z+rise*(1.-2.*t);
          vec2 axis=normalize((mat3(modelViewMatrix)*dv).xy+vec2(.0001));
          vec2 side=vec2(axis.y,-axis.x);
          vec2 uv=position.xy;
          mv.xy+=jet.w*(side*uv.x+axis*uv.y*(1.45+1.2*t));
          gl_Position=projectionMatrix*mv; vUv=uv;
          vShine=.5+.5*sin(jet.y*132.+t*17.+jet.x*9.);
        }`,
      fragmentShader: `
        uniform float uNight; varying vec2 vUv; varying float vShine;
        void main(){
          float a=1.-smoothstep(.36,1.,dot(vUv,vUv));
          vec3 col=mix(vec3(.07,.45,.62),vec3(.82,1.23,1.44),vShine);
          col+=1.3*smoothstep(.66,1.,vShine)*(1.-smoothstep(.0,.48,abs(vUv.x+.3)));
          gl_FragColor=vec4(col*(1.-.53*uNight),a*.78);
        }`,
    });
    const mesh = new T.Mesh(geo, mat);
    mesh.position.set(x, 0, z); mesh.renderOrder = 3; mesh.visible = false; group.add(mesh);
    return mesh;
  },
  rainSplashes(group, uniforms) {
    const geo = new T.InstancedBufferGeometry(), plane = new T.PlaneGeometry(2, 2);
    geo.setAttribute('position', plane.attributes.position); geo.setIndex(plane.index);
    const rand = mulberry32(898), seeds = new Float32Array(340 * 4);
    for (let i = 0; i < seeds.length; i++) seeds[i] = rand();
    geo.instanceCount = seeds.length / 4;
    geo.setAttribute('drop', new T.InstancedBufferAttribute(seeds, 4));
    const mat = new T.ShaderMaterial({
      transparent: true, blending: T.AdditiveBlending, depthWrite: false, uniforms,
      vertexShader: `
        attribute vec4 drop; uniform float uTime,uRain;
        varying vec2 vUv; varying float vAlpha,vAge;
        void main(){
          float t=drop.z+uTime*(1.15+drop.w*.73);
          vec2 p=mod(22.*drop.xy+floor(t)*vec2(11.1,7.97)-cameraPosition.xz+11.,22.)-11.;
          float age=fract(t);
          vAlpha=(1.-smoothstep(.055,.56,age))*uRain*(1.-smoothstep(8.,11.,length(p)));
          p+=cameraPosition.xz;
          vec2 cell=abs(mod(p+60.,120.)-60.);
          float curb=min(cell.x,cell.y);
          float y=curb<12. ? .056 : curb<15.6 ? .105 : .013;
          // Rotate the break in each ripple independently, keeping the quad facing up.
          float a=6.283*drop.x;
          vAge=age; vUv=mat2(cos(a),sin(a),-sin(a),cos(a))*position.xy;
          p+=vec2(position.x,-position.y)*(.036+age*(.27+.12*drop.w));
          y+=.016*max(0.,sin(age*6.283));
          gl_Position=projectionMatrix*viewMatrix*vec4(p.x,y,p.y,1.);
        }`,
      fragmentShader: `
        varying vec2 vUv; varying float vAlpha,vAge;
        void main(){
          float r=length(vUv);
          float aa=min(.22,.65*fwidth(r));
          float line=1.-smoothstep(.012,.055+aa,abs(r-.72));
          float arc=.19+.68*smoothstep(.05,.7,abs(vUv.x+.24*vUv.y));
          float crown=1.-smoothstep(.02,.13+aa,min(length(vUv-vec2(.25,.13)),length(vUv+vec2(.18,.32))));
          gl_FragColor=vec4(vec3(.105,.19,.26),vAlpha*(line*arc+crown*(1.-smoothstep(.06,.3,vAge))));
        }`,
    });
    const mesh = new T.Mesh(geo, mat);
    mesh.renderOrder = 4; mesh.visible = false; mesh.frustumCulled = false; group.add(mesh);
    return mesh;
  },
  init(scene) {
    StrikeFX.init(scene); SpeedWake.init(scene); this.wake = SpeedWake;
    const N = this.maxP;
    this.pos = new Float32Array(N * 3); this.vel = new Float32Array(N * 3); this.col = new Float32Array(N * 4); this.life = new Float32Array(N * 2); this.size = new Float32Array(N); this.grav = new Float32Array(N); this.a0 = new Float32Array(N);
    const g = this.geo = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(this.pos, 3)); g.setAttribute('color', new T.BufferAttribute(this.col, 4)); g.setAttribute('size', new T.BufferAttribute(this.size, 1));
    const m = new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      uniforms: { uScale: { value: 600 } },
      vertexShader: 'attribute float size; attribute vec4 color; varying vec4 vC; uniform float uScale; void main(){ vC=color; vec4 mv=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mv; gl_PointSize=size*(0.3+0.7*smoothstep(0.0,0.55,vC.a))*uScale/max(0.5,-mv.z); }',
      fragmentShader: 'varying vec4 vC; void main(){ vec2 d=gl_PointCoord-0.5; float r=length(d); if(r>0.5) discard; float a=smoothstep(0.5,0.0,r); gl_FragColor=vec4(vC.rgb*a*vC.a*1.6, a*vC.a); }',
    });
    this.mat = m; this.pts = new T.Points(g, m); this.pts.frustumCulled = false; scene.add(this.pts);
    // ring pool
    const rg = new T.PlaneGeometry(2, 2); rg.rotateX(-Math.PI / 2);
    const rc = document.createElement('canvas'); rc.width = rc.height = 256; { const g = rc.getContext('2d'), gr = g.createRadialGradient(128, 128, 0, 128, 128, 128); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.55, 'rgba(255,255,255,0.05)'); gr.addColorStop(0.78, 'rgba(255,255,255,0.22)'); gr.addColorStop(0.9, 'rgba(255,255,255,1)'); gr.addColorStop(0.945, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 256); }
    const rtex = new T.CanvasTexture(rc); rtex.colorSpace = T.SRGBColorSpace;
    for (let i = 0; i < 24; i++) { const mesh = new T.Mesh(rg, new T.MeshBasicMaterial({ map: rtex, color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide })); mesh.visible = false; scene.add(mesh); this.rings.push({ mesh, t: 0, dur: 1, r: 1, active: false }); }
    // bolt pool: camera-facing glow ribbons (soft glow layer + white core), re-jittered at ~30 Hz for a live crackle
    const BN = 28; this.BN = BN; const bmat = (w) => new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, uniforms: { uCol: { value: new C3(1, 1, 1) }, uOp: { value: 1 }, uBright: { value: w } },
      vertexShader: 'attribute float aE; varying float vE; void main(){ vE=aE; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying float vE; uniform vec3 uCol; uniform float uOp, uBright; void main(){ float a=1.-abs(vE); a=pow(max(a,0.),uBright); gl_FragColor=vec4(uCol*a*uOp*1.5,a*uOp); }' });
    const ribbon = (mat) => { const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(new Float32Array(BN * 2 * 3), 3)); const e = new Float32Array(BN * 2); for (let k = 0; k < BN; k++) { e[k * 2] = -1; e[k * 2 + 1] = 1; } geo.setAttribute('aE', new T.BufferAttribute(e, 1)); const idx = []; for (let k = 0; k < BN - 1; k++) { const a = k * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } geo.setIndex(idx); const m = new T.Mesh(geo, mat); m.visible = false; m.frustumCulled = false; scene.add(m); return m; };
    for (let i = 0; i < 40; i++) this.bolts.push({ glow: ribbon(bmat(1.6)), core: ribbon(bmat(3.2)), t: 0, dur: 0.2, active: false, a: new V3(), b: new V3(), base: new Float32Array(BN * 3), jag: 0.5, w: 0.1, jt: 0 });
    this.impacts = StrikeFX; this.scene = scene; this.layer = document.getElementById('fxtext');
    this.slCanvas = document.getElementById('speedlines'); this.slCtx = this.slCanvas.getContext('2d');
  },
  emit(x, y, z, vx, vy, vz, r, g, b, a, size, life, grav = 0) {
    if (this.n >= this.maxP) return; if (Settings.reduceFx && ((this._rf = (this._rf || 0) + 1) % 3)) return; /* Reduce effects: keep one particle in three */ const i = this.n++, i3 = i * 3, i4 = i * 4;
    this.pos[i3] = x; this.pos[i3 + 1] = y; this.pos[i3 + 2] = z; this.vel[i3] = vx; this.vel[i3 + 1] = vy; this.vel[i3 + 2] = vz;
    this.col[i4] = r; this.col[i4 + 1] = g; this.col[i4 + 2] = b; this.col[i4 + 3] = a; this.size[i] = size; this.life[i * 2] = life; this.life[i * 2 + 1] = life; this.grav[i] = grav; this.a0[i] = a;
  },
  spark(p, color = 0x66ccff, n = 12, spd = 6, size = 0.18, life = 0.5, grav = 8) {
    const c = this.tmpC.set(color);
    for (let i = 0; i < n; i++) { const a = rnd(0, TAU), b = rnd(-0.2, 1), s = rnd(0.3, 1) * spd; this.emit(p.x, p.y, p.z, Math.cos(a) * s, b * s, Math.sin(a) * s, c.r, c.g, c.b, 1, size * rnd(0.6, 1.4), life * rnd(0.6, 1.2), grav); }
  },
  burst(p, color, n, spd, size, life, up = 0) {
    const c = this.tmpC.set(color);
    for (let i = 0; i < n; i++) { const a = rnd(0, TAU), el = rnd(-1, 1), r = Math.sqrt(1 - el * el), s = rnd(0.4, 1) * spd; this.emit(p.x, p.y, p.z, Math.cos(a) * r * s, el * s + up, Math.sin(a) * r * s, c.r, c.g, c.b, 1, size, life * rnd(0.7, 1.2), 0); }
  },
  trail(p, vel, color, size = 0.25, life = 0.35) { if (Settings.reduceFx || !Settings.motion) return; const c = this.tmpC.set(color); this.emit(p.x + rnd(-0.2, 0.2), p.y + rnd(0, 1.6), p.z + rnd(-0.2, 0.2), vel.x * -0.05 + rnd(-0.4, 0.4), rnd(-0.2, 0.4), vel.z * -0.05 + rnd(-0.4, 0.4), c.r, c.g, c.b, 0.9, size, life, 0); },
  smoke(p, n = 6, size = 1.2, color = 0x555555, life = 1.5) { const c = this.tmpC.set(color); for (let i = 0; i < n; i++) this.emit(p.x + rnd(-1, 1), p.y, p.z + rnd(-1, 1), rnd(-1, 1), rnd(1, 3), rnd(-1, 1), c.r * 0.6, c.g * 0.6, c.b * 0.6, 0.35, size * rnd(0.7, 1.5), life * rnd(0.7, 1.3), -0.5); },
  fracture(p, size) {
    StrikeFX.impact(p,size,true);
    if (!Settings.reduceFx) this.addShake(.16*size,p);
  },
  debris(p, color = 0x888888, n = 14) {
    if (Bricks.on()) {
      // World.breakProp sends its centre after hiding the mesh and collider.
      // Recover its true bounds once per event, keeping this path independent
      // of respawn timers, collision, and city transforms.
      const props = City.props;
      for (let i = 0; props && i < props.length; i++) {
        const b = props[i];
        if (b.alive || b.x !== p.x || b.z !== p.z || !b.col || Math.abs(b.y+.6-p.y)>.01) continue;
        const box = b.col, w=box.x1-box.x0, d=box.z1-box.z0, h=box.y1-box.y0;
        const count = clamp(Math.round(12+21*Math.cbrt(w*h*d)),14,48);
        const tint = this.propTint[b.kind] ?? color;
        Bricks.shatter(StrikeFX.center.set(b.x,b.y,b.z),w,h,d,tint,count);
        return;
      }
      Bricks.burst(p,color,n);
    } else {
      const c = this.tmpC.set(color);
      for (let i=0;i<n;i++) {
        const a = rnd(0,TAU), s = rnd(2,9);
        this.emit(p.x,p.y+.3,p.z,Math.cos(a)*s,rnd(2,8),Math.sin(a)*s,c.r*1.5,c.g*1.5,c.b*1.5,.9,rnd(.15,.4),rnd(.8,1.6),14);
      }
    }
  },
  propTint: { mailbox:0x12528c, dumpster:0x27745d, planter:0x986552, vending:0xbd2533, phone:0xcd3426, busstop:0x487285 },
  explosion(p, big = 1) {
    this.burst(p, 0xffaa33, 50 * big, 14 * big, 0.5 * big, 0.8); this.burst(p, 0xff4411, 30 * big, 9 * big, 0.8 * big, 1.1); this.smoke(p, 12, 2.2 * big, 0x444444, 2.5);
    this.ring(p, 0xffbb55, 10 * big, 0.5); if (Bricks.on()) Bricks.burst(p, 0xf07a14, 22 * big, { spd: 1.5 * big, up: 1.5, size: 1.2 }); this.addShake(0.6 * big, p); this.flashScreen(0.25 * big); Snd.sfx('explosion');
  },
  ring(p, color, r, dur = 0.5, y = 0.2) {
    const o = this.rings.find((x) => !x.active) || this.rings[0]; o.active = true; o.t = 0; o.dur = dur; o.r = r; o.mesh.visible = true; o.mesh.position.set(p.x, p.y + y, p.z); o.mesh.material.color.set(color);
  },
  boltLayout(o) { // smooth fractal jag between o.a and o.b into o.base
    const N = this.BN, dir = new V3().subVectors(o.b, o.a), len = dir.length() || 1, d = dir.clone().divideScalar(len), up = Math.abs(d.y) > 0.95 ? new V3(1, 0, 0) : new V3(0, 1, 0), u = new V3().crossVectors(d, up).normalize(), v = new V3().crossVectors(d, u);
    const off = new Float32Array(N * 2); const sub = (l, r, amp) => { if (r - l < 2) return; const m = (l + r) >> 1; off[m * 2] = (off[l * 2] + off[r * 2]) / 2 + rnd(-amp, amp); off[m * 2 + 1] = (off[l * 2 + 1] + off[r * 2 + 1]) / 2 + rnd(-amp, amp); sub(l, m, amp * 0.55); sub(m, r, amp * 0.55); };
    const A = o.jag * Math.min(1, len / 18) * (0.6 + Math.min(len, 40) * 0.02); sub(0, N - 1, A);
    for (let i = 0; i < N; i++) { const f = i / (N - 1), env = Math.sin(Math.PI * f) ** 0.6; o.base[i * 3] = o.a.x + dir.x * f + (u.x * off[i * 2] + v.x * off[i * 2 + 1]) * env; o.base[i * 3 + 1] = o.a.y + dir.y * f + (u.y * off[i * 2] + v.y * off[i * 2 + 1]) * env; o.base[i * 3 + 2] = o.a.z + dir.z * f + (u.z * off[i * 2] + v.z * off[i * 2 + 1]) * env; }
  },
  boltMesh(o) { // camera-facing ribbon from o.base with tapered width
    const N = this.BN, cam = G.camera ? G.camera.position : new V3(), B = o.base, w = o.w;
    for (const [m, k] of [[o.glow, 3.2], [o.core, 1]]) {
      const P = m.geometry.attributes.position.array;
      for (let i = 0; i < N; i++) {
        const i3 = i * 3, ia = Math.max(0, i - 1) * 3, ib = Math.min(N - 1, i + 1) * 3; const tx = B[ib] - B[ia], ty = B[ib + 1] - B[ia + 1], tz = B[ib + 2] - B[ia + 2], vx = cam.x - B[i3], vy = cam.y - B[i3 + 1], vz = cam.z - B[i3 + 2];
        let sx = ty * vz - tz * vy, sy = tz * vx - tx * vz, sz = tx * vy - ty * vx; const sl = Math.hypot(sx, sy, sz) || 1; const f = i / (N - 1), taper = 0.25 + 0.75 * Math.sin(Math.PI * f) ** 0.5, hw = w * k * taper * 0.5 / sl;
        P[i * 6] = B[i3] - sx * hw; P[i * 6 + 1] = B[i3 + 1] - sy * hw; P[i * 6 + 2] = B[i3 + 2] - sz * hw; P[i * 6 + 3] = B[i3] + sx * hw; P[i * 6 + 4] = B[i3 + 1] + sy * hw; P[i * 6 + 5] = B[i3 + 2] + sz * hw;
      }
      m.geometry.attributes.position.needsUpdate = true;
    }
  },
  bolt(a, b, color = 0x66ccff, dur = 0.18, jag = 0.6) {
    const o = this.bolts.find((x) => !x.active); if (!o) return; o.active = true; o.t = 0; o.dur = Math.max(dur, 0.12); o.jt = 0; o.a.copy(a); o.b.copy(b); o.jag = jag * 0.55; const len = a.distanceTo(b); o.w = 0.16 + Math.min(len, 60) * 0.006;
    const c = this.tmpC.set(color); o.glow.material.uniforms.uCol.value.copy(c); o.core.material.uniforms.uCol.value.set(1, 1, 1).lerp(c, 0.25); o.glow.visible = o.core.visible = true; this.boltLayout(o); this.boltMesh(o);
  },
  text(p, str, color = '#fff', size = 22) {
    if (!this.layer) return; const el = document.createElement('div'); el.className = 'ftxt'; el.textContent = str; el.style.color = color; el.style.fontSize = size + 'px'; this.layer.appendChild(el);
    this.texts.push({ el, p: p.clone(), t: 0, vy: 1.4 }); if (this.texts.length > 24) { const o = this.texts.shift(); o.el.remove(); }
  },
  addShake(v, p) { let s = v * Settings.shake; if (p && G.player) { const d = p.distanceTo(G.player.pos); s *= clamp(1 - d / 80, 0, 1); } this.shake = Math.max(this.shake, s); },
  flashScreen(a) { if (Settings.flashing) this.flash = Math.max(this.flash, a); },
  fireAt(p, size = 1) { const f = { p: p.clone(), size, t: 0, on: true }; this.fires.push(f); return f; },
  extinguishNear(p, r) { let c = 0; for (const f of this.fires) if (f.on && f.p.distanceTo(p) < r) { f.on = false; c++; } return c; },
  ghost(src, color = 0x66ccff, life = 0.5) { /* afterimage handled by Player */ },
  update(dt) {
    if (Cinema.active) Cinema.stageActors();
    if (!Settings.flashing) G.hurtFlash = 0;
    StrikeFX.update(dt); SpeedWake.update(Player);
    // particles
    for (let i = 0; i < this.n;) {
      const i3 = i * 3, l = this.life; l[i * 2] -= dt;
      if (l[i * 2] <= 0) { // swap remove
        const last = --this.n; if (i !== last) { const L3 = last * 3, L4 = last * 4; for (let k = 0; k < 3; k++) { this.pos[i3 + k] = this.pos[L3 + k]; this.vel[i3 + k] = this.vel[L3 + k]; } for (let k = 0; k < 4; k++) this.col[i * 4 + k] = this.col[L4 + k]; this.size[i] = this.size[last]; this.life[i * 2] = this.life[last * 2]; this.life[i * 2 + 1] = this.life[last * 2 + 1]; this.grav[i] = this.grav[last]; this.a0[i] = this.a0[last]; }
        continue;
      }
      this.vel[i3 + 1] -= this.grav[i] * dt; this.pos[i3] += this.vel[i3] * dt; this.pos[i3 + 1] += this.vel[i3 + 1] * dt; this.pos[i3 + 2] += this.vel[i3 + 2] * dt;
      if (this.pos[i3 + 1] < 0.02 && this.grav[i] > 0) { this.pos[i3 + 1] = 0.02; this.vel[i3 + 1] *= -0.3; this.vel[i3] *= 0.7; this.vel[i3 + 2] *= 0.7; }
      { const k = Math.min(1, (this.life[i * 2] / this.life[i * 2 + 1]) * 1.6), e = k * k * (3 - 2 * k), born = Math.min(1, (this.life[i * 2 + 1] - this.life[i * 2]) * 40); this.col[i * 4 + 3] = this.a0[i] * e * born; }
      i++;
    }
    this.geo.setDrawRange(0, this.n);
    for (const k of ['position', 'color', 'size']) this.geo.attributes[k].needsUpdate = true;
    // rings
    for (const r of this.rings) if (r.active) { r.t += dt; const f = r.t / r.dur; if (f >= 1) { r.active = false; r.mesh.visible = false; continue; } const ef = 1 - Math.pow(1 - f, 3), s = r.r * (0.08 + ef * 0.92); r.mesh.scale.set(s, 1, s); const fa = f < 0.08 ? f / 0.08 : Math.pow(1 - f, 1.4); r.mesh.material.opacity = fa * 0.95; }
    for (const b of this.bolts) if (b.active) { b.t += dt; if (b.t >= b.dur) { b.active = false; b.glow.visible = b.core.visible = false; continue; } b.jt += dt; if (b.jt > 0.033) { b.jt = 0; this.boltLayout(b); } this.boltMesh(b); const f = b.t / b.dur, op = (f < 0.1 ? f / 0.1 : Math.pow(1 - f, 0.8)) * (0.82 + Math.random() * 0.18); b.glow.material.uniforms.uOp.value = op * 0.7; b.core.material.uniforms.uOp.value = op; }
    // fires
    for (const f of this.fires) { if (!f.on) continue; f.t += dt; if (Math.random() < dt * 40 * f.size) this.emit(f.p.x + rnd(-0.6, 0.6) * f.size, f.p.y, f.p.z + rnd(-0.6, 0.6) * f.size, rnd(-0.3, 0.3), rnd(2, 4.5), rnd(-0.3, 0.3), 1, rnd(0.35, 0.65), 0.1, 0.9, 0.7 * f.size, rnd(0.5, 0.9), -0.5); if (Math.random() < dt * 8 * f.size) this.smoke(f.p.clone().add(new V3(0, 2, 0)), 1, 1.8 * f.size, 0x222222, 2.4); }
    if (this.fires.length > 60) this.fires = this.fires.filter((f) => f.on);
    this.swooshLines(Player.swoosh || 0, Player.swooshSide || 1, G.time || 0);
    this.shake = Settings.shake ? Math.max(0, this.shake - dt*2.5) : 0; this.flash = Settings.flashing ? Math.max(0,this.flash-dt*1.8) : 0;
    // floating text
    for (let i = this.texts.length - 1; i >= 0; i--) { const o = this.texts[i]; o.t += dt; o.p.y += o.vy * dt; if (o.t > 1.1) { o.el.remove(); this.texts.splice(i, 1); continue; } const v = o.p.clone().project(G.camera); if (v.z > 1) { o.el.style.display = 'none'; continue; } o.el.style.display = 'block'; o.el.style.transform = `translate(${(v.x * 0.5 + 0.5) * innerWidth}px,${(-v.y * 0.5 + 0.5) * innerHeight}px) translate(-50%,-50%)`; o.el.style.opacity = String(1 - o.t / 1.1); }
  },
  sonicTurn(pos,color) {
    this.ring(pos,color,3.9,.38,.06);
    if (StrikeFX.low()) return;
    const c = StrikeFX.center.copy(pos); c.y += 1;
    StrikeFX.put(StrikeFX.SONIC,c,3.2,3.2,.31,.26,2,.79);
    this.burst(c,color,10,4,.15,.24);
  },
  swooshLines(k,side,time) {
    const c = this.slCanvas, g = this.slCtx;
    if (!c) return;
    if (Settings.reduceFx || !Settings.motion || k < .035 || G.state === 'menu' || StrikeFX.low()) {
      if (this._slOn) { g.clearRect(0,0,c.width,c.height); this._slOn=false; } return;
    }
    if (!this.dashTex) {
      const tex = this.dashTex = document.createElement('canvas'); tex.width = 256; tex.height = 8;
      const ctx = tex.getContext('2d'), grad = ctx.createLinearGradient(0,0,256,0);
      grad.addColorStop(0,'#30baff00'); grad.addColorStop(.74,'#70e5ffad'); grad.addColorStop(1,'#edffff');
      ctx.fillStyle = grad; ctx.beginPath(); ctx.moveTo(0,4); ctx.lineTo(238,0); ctx.lineTo(256,4); ctx.lineTo(238,8); ctx.fill();
    }
    // A half-resolution canvas is enough for the peripheral streaks.
    const w = Math.ceil(innerWidth/2), h = Math.ceil(innerHeight/2);
    if (c.width !== w || c.height !== h) { c.width=w; c.height=h; }
    this._slOn=true; g.clearRect(0,0,w,h); g.save();
    if (side>0) { g.translate(w,0); g.scale(-1,1); }
    for (let i=0;i<24;i++) {
      const y=(i%2 ? .76 : 0)*h+((i*.3719)%1)*h*.24, len=w*(.09+(i*.37)%1*.38);
      const x=((time*(1.5+i%5*.43)+i*.273)%1)*(w+len)-len;
      g.globalAlpha = clamp(k*Settings.motion*(.25+i%4*.12),0,1);
      g.drawImage(this.dashTex,x,y,len,1+i%4*.64);
    }
    g.restore();
  },
  drawSpeedLines(speedN, time) {
    const c = this.slCanvas, g = this.slCtx; const w = c.width = innerWidth, h = c.height = innerHeight; g.clearRect(0, 0, w, h);
    const k = (speedN - 0.35) / 0.65 * Settings.motion; if (k <= 0) return;
    const cx = w / 2, cy = h / 2, n = Math.floor(30 + k * 70); g.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      const a = (i * 2.399963 + time * 0.3 * (i % 3)) % TAU, r0 = (0.35 + ((i * 0.618 + time * (1 + (i % 5) * 0.4)) % 1) * 0.7), r1 = r0 + 0.05 + k * 0.22;
      const d = Math.max(w, h) * 0.55; g.strokeStyle = `rgba(190,235,255,${0.05 + k * 0.16 * (i % 4) / 3})`; g.lineWidth = 1 + (i % 3);
      g.beginPath(); g.moveTo(cx + Math.cos(a) * d * r0, cy + Math.sin(a) * d * r0); g.lineTo(cx + Math.cos(a) * d * r1, cy + Math.sin(a) * d * r1); g.stroke();
    }
  },
};
