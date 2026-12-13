'use strict';
// ============================================================================
// GAME: bootstrap, post-processing, main loop, state machine
// ============================================================================
const POST_SHADER = {
  uniforms: {
    uFocus: { value: 0 }, uUp: { value: new T.Vector4() }, uEye: { value: new V3() }, uReflection: { value: new V3() },
    uLake: UNI.uLake, uPark: UNI.uParkRect,
    tDiffuse: { value: null }, tDepth: { value: null }, uInvVP: { value: new T.Matrix4() }, uPrevVP: { value: new T.Matrix4() }, uMB: { value: 0 }, uAO: { value: 0 }, uTanH: { value: 0.7 }, uSpeed: { value: 0 }, uVision: { value: 0 }, uDamage: { value: 0 }, uFlash: { value: 0 }, uTime: { value: 0 }, uFx: { value: new T.Vector4(0, 0, 0, 0) }, uAsp: { value: 1 }, uGlitch: { value: 0 }, uSunS: { value: new T.Vector3(0.5, 0.5, 0) }, uTexel: { value: new T.Vector2(1 / 1920, 1 / 1080) }, uQ: { value: 1 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `
    uniform sampler2D tDiffuse, tDepth; uniform mat4 uInvVP, uPrevVP; uniform float uMB, uAO, uTanH; uniform float uSpeed,uVision,uDamage,uFlash,uTime,uAsp,uGlitch,uQ; uniform vec4 uFx; uniform vec3 uSunS; uniform vec2 uTexel; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
    // A projected reflection ray above the receiver plane. Once it crosses a depth sample,
    // solve again for that surface's distance, then soften along the direction of the ripple.
    // Only visible, wet, level streets and the lake use this path. No auxiliary scene render.
    uniform vec4 uUp; uniform float uFocus;
    uniform vec3 uEye, uReflection;
    uniform vec4 uLake, uPark;
    float luma(vec3 c){ return dot(c,vec3(.2126,.7152,.0722)); }
    float depthZ(float d){ return .1/(1.-d*.99998); }
    float lz(vec2 q){ return depthZ(texture2D(tDepth,q).r); }
    float hash2(vec2 p){
      vec3 q=fract(p.xyx*vec3(.1031,.103,.0973)); q+=dot(q,q.yzx+33.33);
      return fract((q.x+q.y)*q.z);
    }
    float ripple(vec2 p){
      vec2 q=floor(p), f=fract(p); f=f*f*(3.-2.*f);
      return mix(mix(hash2(q),hash2(q+vec2(1.,0.)),f.x),mix(hash2(q+vec2(0.,1.)),hash2(q+1.),f.x),f.y);
    }
    vec3 reflectCity(vec3 col,vec2 uv,float depth,float z){
      vec4 wp=uInvVP*vec4(uv*2.-1.,depth*2.-1.,1.);
      vec3 p=wp.xyz/wp.w;
      if(abs(p.y-.05)>.075+z*z*.000002 || uEye.y<.18) return col;
      bool lake=length((p.xz-uLake.xy)/uLake.zw)<1.;
      bool park=all(greaterThan(p.xz,uPark.xy))&&all(lessThan(p.xz,uPark.zw));
      float wet=lake ? .90 : uReflection.x;
      if(wet<.02 || (park&&!lake)) return col;
      float height=uEye.y-p.y;
      float graze=1.-clamp(height/length(p-uEye),0.,1.);
      float pool=ripple(p.xz*.51);
      float fresnel=.085+.59*graze*graze;
      float weight=wet*fresnel*(1.-smoothstep(42.,96.,z));
      if(!lake) weight*=mix(.28,1.,smoothstep(.16,.74,pool));
      if(weight<.018) return col;
      vec2 stepUV=(uUp.xy-(2.*uv-1.)*uUp.w)*height;
      float slope=2.*height*uUp.w;
      vec2 hit=uv; float confidence=0.;
      // The march is linear in projected distance, not world distance.
      for(int i=1;i<=7;i++){
        float f=float(i)*.136;
        vec2 tc=uv+stepUV*f/(z+slope*f);
        // March to the screen boundary as well as the regular sample positions.
        tc=clamp(tc,vec2(.001),vec2(.999));
        float scene=lz(tc), d=(z+slope*f)/(1.-f);
        if(scene<d && scene>z+.12){
          float k=(scene-z)/max(.1,scene+slope);
          hit=uv+stepUV*k/(z+slope*k);
          confidence=(1.-smoothstep(.14,.26,abs(k-f)))*(1.-smoothstep(.81,.96,k));
          break;
        }
      }
      if(confidence<=0.) return col;
      float wave=ripple(p.xz*vec2(4.,16.)+vec2(.17,.48)*uTime)-.5;
      float grain=hash2(floor(p.xz*54.))-.5;
      vec2 smear=vec2(.003,.019)*(lake?1.5:1.);
      hit+=smear*vec2(wave,2.*wave+grain);
      vec2 edge=min(hit,1.-hit);
      confidence*=smoothstep(0.,.065,min(edge.x,edge.y));
      vec3 refl=texture2D(tDiffuse,hit).rgb*.5+
        (texture2D(tDiffuse,hit+smear*.46).rgb+texture2D(tDiffuse,hit-smear*.46).rgb)*.25;
      refl=min(refl,vec3(1.85));
      if(lake) return mix(col,refl*vec3(.39,.67,.74),.83*weight*confidence);
      return col*(1.-.36*weight*confidence)+refl*weight*confidence*(.78+.55*uReflection.y);
    }
    void main(){
      vec2 uv=vUv; vec2 c=uv-0.5; float r=length(c*vec2(uAsp,1.));
      if(uGlitch>0.01){ float g=step(0.985,h(vec2(floor(uv.y*40.),floor(uTime*8.)))); uv.x+=g*0.03*uGlitch; }
      float ca=uSpeed*.003+uVision*.0015+uDamage*.002; vec3 col;
      // radial speed blur
      float bl=uSpeed*uSpeed*0.075; vec3 acc=vec3(0.); float tw=0.;
      if(ca<.00001) col=texture2D(tDiffuse,uv).rgb;
      else if(bl<0.002){ vec2 q0=uv-.5; col=vec3(texture2D(tDiffuse,0.5+q0*(1.+ca*2.)).r,texture2D(tDiffuse,0.5+q0).g,texture2D(tDiffuse,0.5+q0*(1.-ca*2.)).b); }
      else {
      for(int i=0;i<8;i++){ float f=float(i)/7.; float s=1.-bl*f*smoothstep(0.08,0.6,r); vec2 q=0.5+c*s; float w=1.-f*0.6;
        acc+=vec3(texture2D(tDiffuse,0.5+(q-0.5)*(1.+ca*2.)).r,texture2D(tDiffuse,q).g,texture2D(tDiffuse,0.5+(q-0.5)*(1.-ca*2.)).b)*w; tw+=w; }
      col=acc/tw; }
      float depth=texture2D(tDepth,uv).r, vmz=depthZ(depth);
      bool vm=vmz<1.1;
      if(uQ>.5 && bl<.002){
        // Never add an unbounded sharpen residual across a silhouette. Measure contrast
        // in compressed light so a single HDR window cannot wash out its neighbours.
        vec3 n=texture2D(tDiffuse,uv+vec2(0.,uTexel.y)).rgb, s=texture2D(tDiffuse,uv-vec2(0.,uTexel.y)).rgb;
        vec3 e=texture2D(tDiffuse,uv+vec2(uTexel.x,0.)).rgb, w=texture2D(tDiffuse,uv-vec2(uTexel.x,0.)).rgb;
        vec3 lo=min(min(n,s),min(e,w)), hi=max(max(n,s),max(e,w));
        float mn=luma(min(lo,col)), mx=luma(max(hi,col));
        float edge=smoothstep(.045,.28,(mx-mn)/(mx+.12));
        vec3 avg=.25*(n+s+e+w);
        vec3 sharp=clamp(col+.16*(col-avg),min(lo,col),max(hi,col));
        vec3 along=abs(luma(n-s))<abs(luma(e-w))?(n+s)*.5:(e+w)*.5;
        col=mix(sharp,mix(col,min(along,col*1.8+.026),.27),edge);
      }
      if(uReflection.z>.5 && vmz>1.1 && vmz<96.) col=reflectCity(col,uv,depth,vmz);
      if(uAO>.001 && !vm && vmz<110.){
        // Inverse depth is affine on planar faces. Extrapolate the quieter neighbour on
        // each axis to avoid reading a foreground silhouette as a giant occluder.
        vec2 dx=vec2(uTexel.x,0.),dy=vec2(0.,uTexel.y);
        float dl=depth-texture2D(tDepth,uv-dx).r, dr=texture2D(tDepth,uv+dx).r-depth;
        float dd=depth-texture2D(tDepth,uv-dy).r, du=texture2D(tDepth,uv+dy).r-depth;
        vec2 grad=vec2(abs(dr)<abs(dl)?dr:dl,abs(du)<abs(dd)?du:dd);
        float radius=clamp(.38/(vmz*uTanH*uTexel.y),3.,.068/uTexel.y);
        float angle=6.283185*fract(.75487766*gl_FragCoord.x+.56984029*gl_FragCoord.y);
        vec2 dir=vec2(cos(angle),sin(angle));
        float occ=0.;
        for(int i=0;i<12;i++){
          float f=(float(i)+.7)/12.;
          vec2 px=floor(dir*(1.+radius*f*f)+.5);
          float zs=lz(uv+px*uTexel);
          float expected=depthZ(min(.999999,depth+dot(grad,px)));
          float dz=expected-zs;
          float blocked=smoothstep(.009+.019*f,.046+.072*f,dz);
          occ+=blocked*(1.-smoothstep(.24,.96,abs(zs-vmz)))*(1.-.35*f);
          dir=mat2(-.737369,.67549,-.67549,-.737369)*dir;
        }
        col*=1.-min(.58,occ*.158)*uAO*(1.-smoothstep(36.,110.,vmz));
      }
      // Short focus for close third-person cameras, leaving the subject and HUD crisp.
      // Reject foreground neighbours before blurring distant scenery into the background.
      if(uFocus>0. && vmz>uFocus+1.){
        float coc=smoothstep(1.,7.,vmz-uFocus)*(1.-smoothstep(1.1,3.6,uFocus));
        vec2 radius=vec2(1./uAsp,1.)*.00245*coc;
        vec2 dir=vec2(1.,0.);
        vec3 sum=col*1.6; float weight=1.6;
        for(int i=0;i<6;i++){
          vec2 tap=uv+dir*radius;
          float valid=smoothstep(uFocus+.5,uFocus+2.,lz(tap));
          sum+=texture2D(tDiffuse,tap).rgb*valid; weight+=valid;
          dir=mat2(.5,.866025,-.866025,.5)*dir;
        }
        col=sum/weight;
      }
      if(uMB>0.001&&!vm){ // camera motion blur: reproject depth into last frame's view and smear along the screen-space velocity
        vec4 wp=uInvVP*vec4(uv*2.-1.,depth*2.-1.,1.); wp/=wp.w; vec4 pp=uPrevVP*wp; vec2 pu=pp.xy/pp.w*0.5+0.5; vec2 v=(vUv-pu)*0.5*uMB; float vl=length(v); if(vl>0.04) v*=0.04/vl; vl=min(vl,0.04);
        if(vl>0.0006){ vec3 ac=col; float wsum=1.; for(int i=1;i<=8;i++){ float f=float(i)/8.-0.5; ac+=texture2D(tDiffuse,vUv+v*f*2.).rgb; wsum+=1.; } col=mix(col,ac/wsum,clamp(vl*60.,0.,1.)*(1.-uSpeed*0.4)); }
      }
      if(uSunS.z>.01){
        vec2 d=(uSunS.xy-uv)/8., q=uv;
        float sh=0.;
        for(int i=0;i<8;i++){
          q+=d;
          float sky=step(.99997,texture2D(tDepth,q).r);
          sh+=sky*(1.-float(i)*.125);
        }
        col+=vec3(1.,.68,.34)*sh*.022*uSunS.z*(1.-smoothstep(.05,.85,length((uSunS.xy-uv)*vec2(uAsp,1.))));
      }
      // Keep the low end continuous down to zero before OutputPass applies ACES.
      float l=luma(col);
      float bright=smoothstep(.085,.88,l);
      col=max(mix(vec3(l),col,1.075),vec3(0.));
      col*=mix(vec3(.91,1.,1.095),vec3(1.085,1.014,.923),bright);
      col*=mix(vec3(1.),mix(vec3(.88,1.,1.08),vec3(1.09,.995,.87),bright),uReflection.y);
      col*=1.+.16*bright+.21*(1.-smoothstep(.015,.16,l));
      col=mix(col,vec3(l)*vec3(0.55,0.75,1.1),uVision*0.55); col*=1.-uVision*0.12;
      col+=vec3(0.9,0.05,0.02)*uDamage*smoothstep(0.25,0.8,r)*0.7; col+=vec3(uFlash)*0.7;
      col=mix(col,uFx.rgb,uFx.a*(0.35+0.4*r));
      float vig=smoothstep(.31,1.08,r); col*=1.-.23*vig;
      gl_FragColor=vec4(col,1.);
    }`,
};
const Game = {
  composer: null, _shN: 0, _shChk: 0, slowT: 0, slowS: 1, autosaveT: 0, preview: null, fpsAcc: 0, fpsN: 0, fps: 60, started: false, menuAng: 0,
  init() {
    Settings.load(); const canvas = $('#gl');
    const r = this.renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    // first launch: detect weak GPUs (e.g. GT 7xx/6xx, old Intel HD) and start in the lightest mode; the player can raise it in Settings
    if (!Settings.gpuChecked) { Settings.gpuChecked = true; try { const gl = r.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info'), name = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : ''; this.gpuName = name;
      if (/GeForce\s*(GT\s*)?[0-9]{3}\b(?!.*(GTX|RTX))|GT\s*[1-7][0-9]{2}\b|GeForce\s*(8|9)\d{3}|Intel.*(HD|UHD)\s*Graphics\s*[2-6]?\d{3}\b|Radeon\s*HD|Intel.*GMA/i.test(name) && !/GTX|RTX|Iris|Arc/i.test(name)) { Object.assign(Settings, { quality: 'low', perfLight: true, scale: 0.85, mblur: 0, ao: false, bloom: false, shadows: false }); }
      Settings.save(); } catch (e) { } }
    { const spr = r.setPixelRatio.bind(r), G2 = this; r.setPixelRatio = (v) => { r._prWant = v; spr(G2.capPR(v)); }; } // every pixel-ratio change (quality presets, dynamic resolution, render scale) goes through the render-height cap
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2) * Settings.scale); r.setSize(innerWidth, innerHeight, false); r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.0; r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap;
    const scene = this.scene = new T.Scene(); const cam = this.camera = new T.PerspectiveCamera(70, innerWidth / innerHeight, 0.1, 5000); scene.add(cam);
    G.scene = scene; G.camera = cam; G.renderer = r; G.settings = Settings; G.prog = Prog.blank(); G.stats = G.prog.stats;
    Input.init(canvas); Snd.init(); FX.init(scene); Gore.init(scene); Bricks.init(scene); World.init(r, scene, cam); City.generate(); Train.init(); Player.init(); Player.setHero(false, true);
    // post
    const w = innerWidth * r.getPixelRatio(), h = innerHeight * r.getPixelRatio();
    this._msaa = this.msaaFor(); const rt = new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, samples: this._msaa }); rt.depthTexture = new T.DepthTexture(w, h); const comp = this.composer = new PP.EffectComposer(r, rt);
    this.renderPass = new PP.RenderPass(scene, cam); comp.addPass(this.renderPass); this.bloom = new PP.UnrealBloomPass(new T.Vector2(innerWidth, innerHeight), 0.28, 0.32, 1.05); comp.addPass(this.bloom);
    this.post = new PP.ShaderPass(POST_SHADER); comp.addPass(this.post); comp.addPass(new PP.OutputPass());
    // preview scene (character creator)
    const ps = new T.Scene(); ps.background = new T.Color(0x07090f); const pc = new T.PerspectiveCamera(32, 1, 0.1, 50); pc.position.set(-1.0, 1.3, 4.1); pc.lookAt(-1.0, 1.0, 0);
    ps.add(new T.HemisphereLight(0x99bbff, 0x221a14, 0.9)); const k = new T.DirectionalLight(0xffffff, 2.6); k.position.set(2, 3, 3); ps.add(k); const rim = new T.DirectionalLight(0x66ccff, 2.4); rim.position.set(-3, 2, -2); ps.add(rim); const rim2 = new T.DirectionalLight(0xff6a3a, 1.2); rim2.position.set(3, 1, -3); ps.add(rim2);
    if (Assets.has('creator_stage')) ps.add(Assets.make('creator_stage', { shadow: false })); else { const floor = new T.Mesh(new T.CircleGeometry(1.6, 48), new T.MeshStandardMaterial({ color: 0x10141c, roughness: 0.4, metalness: 0.7 })); floor.rotation.x = -Math.PI / 2; ps.add(floor); const ring = new T.Mesh(new T.RingGeometry(1.5, 1.6, 64), new T.MeshBasicMaterial({ color: new C3(0.3, 0.8, 1).multiplyScalar(2.5), toneMapped: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.01; ps.add(ring); }
    this.preview = { scene: ps, cam: pc, h: null, yaw: 0.4, drag: false };
    addEventListener('resize', () => { this.resize(); Access.fit(); }); this.resize(); UI.init(); this.applyQuality();
    window.GAME = { Access, BlobShadow, Pickups, Proj, Bricks, PARK_RECT, waterAt, Cut, Cinema, Cn, G, Game, Player, World, City, Missions, Prog, UI, Foes, Bosses, NPCs, Cars, Interact, Races, NPC_APPS, Input, Settings, FX, Gore, Cam, Interiors, Assets, Rep, News, Snd, Char, Col, T, randomNPCApp, Perf, PadNav, Nav, groundHeight };
    // Adaptive Performance Engine (third_party/adaptive-performance-engine): opt-in only, see PROVENANCE.md there. Off = none of this runs.
    if (Settings.ape === true || new URLSearchParams(location.search).get('ape') === '1') {
      try {
        const resize = (scale) => {
          if (this.renderer.getContext().isContextLost()) return false;
          const previous = this._dyn;
          try {
            this._dyn = scale;
            this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2) * Settings.scale * scale);
            this.resize();
            return true;
          } catch {
            this._dyn = previous;
            this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2) * Settings.scale * (previous || 1));
            this.resize();
            return false;
          }
        };
        this._ape = VelocityApe.createVelocityAdapter({ gl: this.renderer.getContext(), resize, optIn: true });
        this.renderer.domElement.addEventListener('webglcontextlost', () => this._ape?.retire());
        window.velocityApeDiagnostics = () => this._ape?.getDiagnostics() ?? null;
      } catch (error) {
        console.warn('APE unavailable', error);
      }
    }
    this.menu(); requestAnimationFrame((t) => this.frame(t));
  },
  applyQuality() {
    const q = Settings.quality, r = this.renderer;
    this.perfLight = !!Settings.perfLight;
    this.bloom.enabled = Settings.bloom && q !== 'low' && !this.perfLight;
    World.setQuality(q);
    BlobShadow.sync(r, World.sun); this.setMSAA(this.msaaFor()); this.applyTexQuality();
    if (World.envSize !== World.reflCfg().size) World.updateEnv(true);
    this.resize();
    if (G.interior && Interiors.active) Interiors.applyLights(Interiors.active);
  },
  // Light mode: scene -> one half-float target (no MSAA/depth texture/bloom/AO) -> ONE cheap pass: edge anti-aliasing + tone mapping + soft vignette. Far cheaper than the full chain, much cleaner than raw output.
  liteRender() {
    const r = this.renderer, v = this._lv2 || (this._lv2 = new T.Vector2()); r.getDrawingBufferSize(v);
    if (!this._lite) {
      const rt = new T.WebGLRenderTarget(v.x, v.y, { type: T.HalfFloatType, depthBuffer: true, samples: 0 }); rt.texture.minFilter = rt.texture.magFilter = T.LinearFilter;
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
      const m = new T.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { tD: { value: rt.texture }, uPx: { value: new T.Vector2(1 / v.x, 1 / v.y) }, uVig: { value: 0.22 } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv=position.xy*0.5+0.5; gl_Position=vec4(position.xy,0.,1.); }',
        fragmentShader: `uniform sampler2D tD; uniform vec2 uPx; uniform float uVig; varying vec2 vUv;
          vec3 S(vec2 u){ return texture2D(tD,u).rgb; }
          float L(vec3 c){ c=c/(1.+c); return dot(c,vec3(.299,.587,.114)); }
          void main(){
            vec3 m=S(vUv), nw=S(vUv+vec2(-1.,-1.)*uPx), ne=S(vUv+vec2(1.,-1.)*uPx), sw=S(vUv+vec2(-1.,1.)*uPx), se=S(vUv+vec2(1.,1.)*uPx);
            float lm=L(m), lnw=L(nw), lne=L(ne), lsw=L(sw), lse=L(se), lmin=min(lm,min(min(lnw,lne),min(lsw,lse))), lmax=max(lm,max(max(lnw,lne),max(lsw,lse)));
            vec2 d=vec2(-((lnw+lne)-(lsw+lse)),((lnw+lsw)-(lne+lse))); float dr=max((lnw+lne+lsw+lse)*.03125,.0078125); d=clamp(d/(min(abs(d.x),abs(d.y))+dr),-8.,8.)*uPx;
            vec3 a=.5*(S(vUv+d*(1./3.-.5))+S(vUv+d*(2./3.-.5))), b=a*.5+.25*(S(vUv+d*-.5)+S(vUv+d*.5)); float lb=L(b);
            vec3 col=(lb<lmin||lb>lmax)?a:b;
            col*=1.-uVig*pow(length(vUv-.5)*1.25,2.2); col=mix(vec3(dot(col,vec3(.3,.59,.11))),col,1.08);
            gl_FragColor=vec4(col,1.);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }` });
      const mesh = new T.Mesh(g, m); mesh.frustumCulled = false; const sc = new T.Scene(); sc.add(mesh); this._lite = { rt, m, sc, cam: new T.OrthographicCamera(-1, 1, 1, -1, 0, 1) };
    }
    const L = this._lite; if (L.rt.width !== v.x || L.rt.height !== v.y) { L.rt.setSize(v.x, v.y); L.m.uniforms.uPx.value.set(1 / v.x, 1 / v.y); }
    r.setRenderTarget(L.rt); r.render(this.scene, this.camera); r.setRenderTarget(null); r.render(L.sc, L.cam);
  },
  // Texture quality = cap on anisotropic filtering (the main texture-bandwidth cost on weak GPUs); original per-texture value is remembered so the setting can be raised again.
  texCap() { const t = Settings.texQ, q = Settings.quality; return t === 'low' ? 1 : t === 'medium' ? 4 : t === 'high' ? 8 : (q === 'low' ? 1 : q === 'medium' ? 4 : 8); },
  applyTexQuality() {
    const mx = this.renderer.capabilities.getMaxAnisotropy ? this.renderer.capabilities.getMaxAnisotropy() : 8, cap = Math.min(this.texCap(), mx), seen = new Set(); let n = 0;
    const fix = (tx) => { if (!tx || !tx.isTexture || seen.has(tx)) return; seen.add(tx); const a0 = tx.userData.a0 === undefined ? (tx.userData.a0 = tx.anisotropy) : tx.userData.a0, want = Math.min(a0, cap); if (tx.anisotropy !== want) { tx.anisotropy = want; tx.needsUpdate = true; n++; } };
    G.scene.traverse((o) => { const m = o.material; if (!m) return; for (const mm of Array.isArray(m) ? m : [m]) { fix(mm.map); fix(mm.normalMap); fix(mm.roughnessMap); fix(mm.emissiveMap); fix(mm.aoMap); } });
    this._texCap = cap; return n;
  },
  msaaFor() { const a = Settings.aa; if (a === 'off') return 0; if (a === '2x') return 2; if (a === '4x') return 4; return Settings.perfLight || Settings.quality === 'low' || Settings.quality === 'medium' ? 2 : 4; },
  setMSAA(n) { if (!this.composer || n >= this._msaa) return; this._msaa = n; const r = this.renderer, sz = r.getDrawingBufferSize(new T.Vector2()); const rt = new T.WebGLRenderTarget(sz.x, sz.y, { type: T.HalfFloatType, samples: n }); rt.depthTexture = new T.DepthTexture(sz.x, sz.y); this.composer.reset(rt); },  // lowering only: raising MSAA live trips a WebGL feedback loop, so it applies on the next launch
  // Settings.resCap: 'auto' or a maximum render height in pixels (480..1440); the pixel ratio is lowered so the canvas never has more lines than that
  capPR(v) { const h = +Settings.resCap; return h > 0 && innerHeight > 0 ? Math.max(0.25, Math.min(v, h / innerHeight)) : v; },
  resize() { const r = this.renderer; if (!r) return; const w = innerWidth, h = innerHeight; if (r._prWant) r.setPixelRatio(r._prWant); r.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.composer.setPixelRatio(r.getPixelRatio()); this.composer.setSize(w, h); this.post.uniforms.uAsp.value = w / h; if (this.preview) { this.preview.cam.aspect = w / h; this.preview.cam.updateProjectionMatrix(); } },
  slowmo(scale, dur) { if (dur > this.slowT || scale < this.slowS) { this.slowS = scale; } this.slowT = Math.max(this.slowT, dur); },
  // ---- states ----
  menu() { if (!this._warm) { this._warm = 1; try { this.renderer.compile(this.scene, this.camera); } catch (e) { } } G.state = 'menu'; Player.setHero(false, true); Player.locked = true; Player.hum.group.visible = false; Player.teleport(new V3(0, 0.5, -40)); World.setTime(21.5); World.setWeather(3, true); World.stormLock = true; Snd.music('menu'); UI.showMenu(); Input.unlock(); },
  startCreator(kind, done) { G.state = 'creator'; UI.openCreator(kind, done); },
  newGame() { G.prog = Prog.blank(); G.stats = G.prog.stats; G.checkpoint = null; this.resetWorld(); this.startCreator('civilian', () => { G.prog.created = true; this.beginPlay(); Missions.start(0); }); },
  resetWorld() { Bricks.clear(); Foes.clear(); Proj.clear(); Tele.clear(); NPCs.clearAll(); Player.clones.length = 0; Interact.clear('step'); Interact.clear('crime'); Interact.clear('int'); Bosses.clear(); if (G.interior) { World.exitInterior(); } G.interior = null; World.setDimension('city'); World.stormLock = false; Player.hum && (Player.hum.group.visible = true); Player.locked = false; Player.downed = false; Player.rebuild(); Player.hp = Player.maxHp; Player.en = Player.maxEn; Missions.reset && Missions.reset(); },
  beginPlay() { G.state = 'play'; UI.hideMenu(); UI.showHud(true); Player.locked = false; World.stormLock = false; Player.hum.group.visible = !Cam.fp; Cam.override = null; Cam.lookOverride = null; if (!Input.locked && !Input.freelook) UI.clickToPlay(true); },
  loadGame(slot) {
    const d = Prog.read(slot); if (!d) { UI.toast('NO SAVE', 'That slot is empty.', 'bad'); return false; }
    G.prog = Object.assign(Prog.blank(), d.prog); G.stats = G.prog.stats; this.resetWorld(); Player.setHero(!!d.hero, true); Player.rebuild(); Prog.autoGrant && Prog.autoGrant(); Player.maxHp = 100 + (Player.sk('c6') ? 25 : 0) + G.prog.level * 3; Player.maxEn = 100 + G.prog.level * 2; Player.hp = Math.max(d.hp || Player.maxHp, 10); Player.en = d.en ?? Player.maxEn;
    World.setTime(d.hour); World.setWeather(d.weather || 0, true); World.setDimension(d.dimension || 'city'); G.checkpoint = d.checkpoint ? { pos: new V3().fromArray(d.checkpoint.pos), interior: d.checkpoint.interior, yaw: d.checkpoint.yaw } : null;
    if (d.interior) World.enterInterior(d.interior, new V3(d.pos[0], d.pos[1], d.pos[2])); Player.teleport(new V3(d.pos[0], d.pos[1] + 0.3, d.pos[2]), d.yaw); News.log = G.prog.newsLog || []; this.beginPlay(); Missions.resume(); UI.toast('GAME LOADED', G.prog.app.name + ' — Level ' + G.prog.level, 'good'); return true;
  },
  pause() { if (G.state !== 'play') return; G.state = 'paused'; Input.unlock(); UI.showPause(true); },
  resume() { if (G.state !== 'paused' && G.state !== 'map' && G.state !== 'skills' && G.state !== 'journal') return; UI.closePanels(); G.state = 'play'; UI.clickToPlay(!Input.locked && !Input.freelook); },
  quitToMenu() { Prog.save(0, true); UI.closePanels(); this.resetWorld(); this.menu(); },
  // ---- frame ----
  frame(ts) {
    requestAnimationFrame((t) => this.frame(t)); const now = ts / 1000; { const cap = +Settings.fpsCap || 0; if (cap > 0 && this.last && now - this.last < 1 / cap - 0.002) return; } { const td = now - (this.last || now); if (this.last && td > 0) Perf.push(td); } let raw = Math.min(0.05, now - (this.last || now)); this.last = now; if (raw <= 0) raw = 0.0001;
    this._ape?.begin(ts, Settings.adaptive !== false, VelocityApe.velocityPhase(G.state, !document.hidden, this._noAdapt || Cinema.active || !!Perf.B), Settings.fpsCap);
    this.fpsAcc += raw;  // true frame time for the fps counter; the simulation gets a de-jittered one below
    { const h = this._dth || (this._dth = []); h.push(raw); if (h.length > 6) h.shift(); const av = h.reduce((a, b) => a + b, 0) / h.length; if (h.length >= 4 && Math.abs(raw - av) < 0.4 * av) raw = av * 0.7 + raw * 0.3; }
     this.fpsN++; if (this.fpsAcc > 0.5) { this.fps = this.fpsN / this.fpsAcc; this.fpsAcc = 0; this.fpsN = 0; const live = (G.state === 'play' || G.state === 'cutscene') && !this._noAdapt;
      if (live && Settings.adaptive !== false && !this._ape?.active) { // dynamic resolution: few coarse steps, quick to drop, slow to rise, and it remembers a step that did not hold (each change rebuilds buffers = a hitch)
        const steps = this.perfLight ? [1, 0.85, 0.72, 0.6, 0.5] : [1, 0.9, 0.8, 0.7, 0.6]; this._di = Math.min(this._di || 0, steps.length - 1);
        this._loN = this.fps < 54 ? (this._loN || 0) + 1 : 0; this._hiN = this.fps > 58.5 ? (this._hiN || 0) + 1 : 0; let ch = false;
        if (this._loN >= 2 && this._di < steps.length - 1) { this._di++; ch = true; if (now - (this._lastUp || -99) < 30) this._blockUp = now + 120; }
        else if (this._hiN >= 12 && this._di > 0 && now > (this._blockUp || 0)) { this._di--; ch = true; this._lastUp = now; }
        if (ch) { this._loN = 0; this._hiN = 0; this._dyn = steps[this._di]; this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2) * Settings.scale * this._dyn); this.composer.setPixelRatio(this.renderer.getPixelRatio()); this.composer.setSize(innerWidth, innerHeight); } }
      // auto-enable performance lighting if the machine still can't hold ~50 fps with resolution already pulled down
      if (live && Settings.perfAuto !== false && !Settings.perfLight) { this._lowN = this.fps < 48 && (this._dyn || 1) < 0.8 ? (this._lowN || 0) + 1 : 0; if (this._lowN >= 6) { Settings.perfLight = true; Settings.save && Settings.save(); this.applyQuality(); UI.toast && UI.toast('PERFORMANCE LIGHTING ON', 'Settings > Performance lighting to turn it off', 'ok'); } } }
    try { Perf.step(raw); this.tick(raw); } catch (e) { if (!this.errShown) { this.errShown = 1; console.error(e); UI.fatal && UI.fatal(e); } else console.error(e); }
    this._ape?.beginRender();
    try {
      this.render(raw);
    } finally {
      this._ape?.end(ts, VelocityApe.velocityPhase(G.state, !document.hidden, this._noAdapt || Cinema.active || !!Perf.B), G.interior ? 'interior' : World.dimension === 'alt' ? 'field' : 'city');
    }
  },
  tick(raw) {
    G.rawDt = raw; G.frame++; Input.pollPad && Input.pollPad();
    // slow motion and vision combine
    let ts = G.timeScale; if (this.slowT > 0) { this.slowT -= raw; ts = Math.min(ts, this.slowS); if (this.slowT <= 0) this.slowS = 1; }
    if (this._tss === undefined) this._tss = 1; this._tss += (ts - this._tss) * Math.min(1, raw * 11); if (Math.abs(ts - this._tss) < 0.012) this._tss = ts; ts = this._tss;
    if (G.state === 'menu' || G.state === 'creator') ts = 1; if (G.state === 'paused' || G.state === 'map' || G.state === 'skills' || G.state === 'journal') { ts = 0; }
    const dt = raw * ts; G.dt = dt; if (ts > 0) G.time += dt;
    UI.hotkeys(); Snd.update(raw);
    const st = G.state;
    if (st === 'play' || st === 'cutscene') {
      Timers.update(dt, raw); if (!Cinema.active) G.prog.playtime += raw; Cinema.update(dt, raw); Player.update(raw); Cam.update(raw, Player); FPV.update(raw);
      Foes.update(dt); Proj.update(dt); Tele.update(dt); Tornadoes.update(dt); Pickups.update(dt); NPCs.update(dt); Cars.update(dt); Train.update(dt); Interact.update(dt); Interiors.update(dt); if (!Cinema.active) Missions.update(dt, raw); Police.update && Police.update(dt);
      World.update(dt, this.camera, Player); FX.update(raw); Gore.update(raw); if (this._ape?.active) {
        const started = performance.now();
        Bricks.update(raw);
        this._ape.recordBrickUpdate(performance.now() - started, Bricks.stats.active);
      } else Bricks.update(raw); this.autosaveT += raw; if (this.autosaveT > 120 && st === 'play' && !G.combatActive && !Player.downed && !G.boss) { this.autosaveT = 0; Prog.save(0, true); UI.feed('Autosaved'); }
      UI.update(raw);
    } else if (st === 'menu') {
      Timers.update(dt, raw); this.menuAng += raw * 0.045; const a = this.menuAng; const R = 360; const cam = this.camera; cam.position.set(Math.cos(a) * R, 175 + Math.sin(a * 0.7) * 18, Math.sin(a) * R - 40); cam.lookAt(0, 55, -40); cam.fov = 58; cam.updateProjectionMatrix();
      Player.pos.set(0, 0.5, -40); NPCs.update(dt); Cars.update(dt); Train.update(dt); World.update(dt, cam, Player); FX.update(raw); UI.update(raw);
    } else if (st === 'creator') { Timers.update(dt, raw); const pv = this.preview; { const tb = UI.cTabs && UI.cTabs[UI.cTab]; const hf = tb && (tb.name === 'FACE' || tb.name === 'HAIR' || tb.name === 'HEAD'); const ty = hf ? 1.655 : 1.0, tz = hf ? 1.15 : 4.1, tyy = hf ? 1.665 : 1.3; pv.hf = hf; pv.camY = damp(pv.camY === undefined ? 1.3 : pv.camY, tyy, 4, raw); pv.camZ = damp(pv.camZ === undefined ? 4.1 : pv.camZ, tz, 4, raw); pv.lookY = damp(pv.lookY === undefined ? 1.0 : pv.lookY, ty, 4, raw); pv.cam.position.set(-0.14 * pv.camZ, pv.camY, pv.camZ); pv.cam.lookAt(pv.cam.position.x, pv.lookY, 0); } if (pv.h) { if (!pv.drag) { if (pv.hf) { pv.t = (pv.t || 0) + raw; pv.yaw = damp(pv.yaw, 0.55 * Math.sin(pv.t * 0.6), 3, raw); } else pv.yaw += raw * 0.5; } pv.h.group.rotation.y = pv.yaw; pv.h.a.mode = pv.anim || 'idle'; Char.animate(pv.h, raw); } UI.update(raw); }
    else { World.update(0, this.camera, Player); UI.update(raw); }
    Input.endFrame && Input.endFrame();
  },
  render(raw) {
    if (FPV.g && FPV.g.visible && !Cam.fp) { FPV.g.visible = false; FPV.shadow.visible = false; }
    const u = this.post.uniforms; const P = Player; const st = G.state; const cr = st === 'creator';
    const sp = (st === 'play' || st === 'cutscene') && P.hero ? P.speedN : 0; u.uSpeed.value = damp(u.uSpeed.value, clamp((sp - 0.35) / 0.65, 0, 1) * (Settings.motion ? 1 : 0.3), 8, raw); u.uVision.value = damp(u.uVision.value, P.vision ? 1 : 0, 10, raw);
    G.hurtFlash = Math.max(0, (G.hurtFlash || 0) - raw * 1.6); u.uDamage.value = Math.max(G.hurtFlash || 0, P.hp < P.maxHp * 0.25 && st === 'play' ? 0.35 + Math.sin(G.time * 5) * 0.1 : 0);
    u.uFlash.value = Math.min(1, FX.flash + World.flash * .6);
    const high = Settings.quality === 'high' || Settings.quality === 'ultra';
    const cheap = Settings.quality === 'low' || this.perfLight;
    const outside = !cr && !G.interior;
    u.uQ.value = cheap ? 0 : 1;
    const rr = this.renderer.getDrawingBufferSize(this._v2 || (this._v2 = new T.Vector2()));
    u.uTexel.value.set(1 / rr.x, 1 / rr.y);
    const night = outside ? UNI.uNight.value : 0;
    this.bloom.threshold = high ? 1.04 - night * .51 : 1.05;
    this.bloom.strength = high ? .235 + night * .105 : .18;
    this.bloom.radius = .28 + night * .12;
    u.uTime.value = UNI.uTime.value; u.uGlitch.value = World.dimension === 'alt' ? 1 : 0;
    G.phaseTint = Math.max(0, (G.phaseTint || 0) - raw * 0.8); G.rewindFx = Math.max(0, (G.rewindFx || 0) - raw * 1.1); G.frozenFx = Math.max(0, (G.frozenFx || 0) - raw); G.stasisFx = Math.max(0, (G.stasisFx || 0) - raw);
    const fx = u.uFx.value; if (G.rewindFx > 0) fx.set(0.6, 0.35, 1, G.rewindFx * 0.45); else if (G.frozenFx > 0) fx.set(0.6, 0.9, 1, 0.5); else if (G.stasisFx > 0) fx.set(0.2, 1, 0.8, 0.4); else if (G.phaseTint > 0) fx.set(0.5, 0.7, 1, G.phaseTint * 0.35); else fx.w = 0;
    if (cr) { const pv = this.preview; this.renderPass.scene = pv.scene; this.renderPass.camera = pv.cam; } else { this.renderPass.scene = this.scene; this.renderPass.camera = this.camera; }
    { // camera motion blur uniforms (skipped on camera cuts / in the creator)
      const cam = this.camera; cam.updateMatrixWorld(); const vp = this._vp || (this._vp = new T.Matrix4()), pv = this._pvp || (this._pvp = new T.Matrix4()), pp = this._pcp || (this._pcp = new T.Vector3()), pq = this._pcq || (this._pcq = new T.Quaternion());
      vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse.copy(cam.matrixWorld).invert());
      const sig2 = G.state + (Cam.override ? 'o' : '') + (Cam.lookOverride ? 'l' : ''); const cut = sig2 !== this._pvSig || !this._pvOK || cam.position.distanceTo(pp) > 40 || cam.quaternion.angleTo(pq) > 0.7 || (G.state !== 'play' && G.state !== 'cutscene' && G.state !== 'menu');
      const sun = this._sv || (this._sv = new V3());
      sun.copy(World.sunDir).transformDirection(cam.matrixWorldInverse);
      const shafts = outside && high && !cheap && st !== 'menu' && sun.z < -.25 && night < .4;
      if (shafts) {
        sun.applyMatrix4(cam.projectionMatrix);
        const edge = smooth(sat((1.22 - Math.max(Math.abs(sun.x), Math.abs(sun.y))) * 4));
        u.uSunS.value.set(.5 + sun.x * .5, .5 + sun.y * .5, edge * sat(1 - World.weather) * sat(1 - 2.5 * night));
      } else u.uSunS.value.z = 0;
      const close = high && !cheap && !cr && !Cam.fp && st !== 'menu' && !Settings.reduceFx && Settings.motion && P.hum.group.visible;
      const focus = close ? Math.hypot(cam.position.x - P.pos.x, cam.position.y - P.pos.y - 1.25, cam.position.z - P.pos.z) : 0;
      u.uFocus.value = focus > .65 && focus < 3.6 ? focus : 0;
      u.uEye.value.copy(cam.position);
      u.uUp.value.fromArray(vp.elements, 4);
      const lake = Math.abs(cam.position.x - LAKE.x) < LAKE.rx + 100 && Math.abs(cam.position.z - LAKE.z) < LAKE.rz + 100;
      const wet = UNI.uWet.value;
      u.uReflection.value.set(wet, night, outside && high && !cheap && (wet > .02 || lake) ? 1 : 0);
      u.uMB.value = cr || cheap || cut || !Settings.motion ? 0 : (Settings.mblur === undefined ? 0.6 : Settings.mblur);
      u.uPrevVP.value.copy(this._pvOK ? pv : vp); u.uInvVP.value.copy(vp).invert();
      u.uAO.value = cr || cheap || Settings.ao === false ? 0 : high ? 1 : .65; u.uTanH.value = Math.tan(cam.fov * Math.PI / 360);
      const rbuf = this.composer.readBuffer; if (rbuf && rbuf.depthTexture) u.tDepth.value = rbuf.depthTexture; else { u.uMB.value = u.uAO.value = u.uFocus.value = u.uSunS.value.z = u.uReflection.value.z = 0; }
      pv.copy(vp); pp.copy(cam.position); pq.copy(cam.quaternion); this._pvOK = true; this._pvSig = sig2;
    }
    if (this.perfLight && !cr && !Settings.forcePost) this.liteRender(); else this.composer.render(raw); // light mode: skip the whole post chain (one pass straight to the screen)
    // one-time safety net: if the detailed building shader fails to compile on this GPU, fall back to the plain material so buildings never vanish
    if (!cr && (this._rmN = (this._rmN || 0) + 1) % 20 === 0) { for (const m of REAL_MATS) { if (m.userData.chk) continue; try { const pr = this.renderer.properties.get(m); const cp = pr && pr.currentProgram; if (!cp) continue; m.userData.chk = 1; if (cp.diagnostics && cp.diagnostics.runnable === false) { console.warn('body shader failed, using plain fallback', cp.diagnostics.fragmentShader && cp.diagnostics.fragmentShader.log); m.onBeforeCompile = () => { }; m.customProgramCacheKey = () => 'realbody-plain'; m.color.setHex(m.userData.fb); m.needsUpdate = true; } } catch (e) { } } }
    if (!this._shChk && !cr && City.bmesh && ++this._shN > 12) { this._shChk = 1; try { const pr = this.renderer.properties.get(City.kitMat || City.bmat); const cp = pr && pr.currentProgram; if (cp && cp.diagnostics && cp.diagnostics.runnable === false) { console.warn('building shader failed, using fallback', cp.diagnostics.fragmentShader && cp.diagnostics.fragmentShader.log); if (City.kitMat) City.kitFail(); City.bmat.onBeforeCompile = () => { }; City.bmat.customProgramCacheKey = () => 'plain'; City.bmat.needsUpdate = true; } } catch (e) { } }
  },
};
window.addEventListener('load', () => { Assets.load().catch((e) => console.warn('assets', e)).then(() => { try { Game.init(); } catch (e) { console.error(e); document.body.insertAdjacentHTML('beforeend', '<pre style="position:fixed;inset:0;background:#200;color:#fcc;padding:20px;z-index:99999;white-space:pre-wrap">' + (e.stack || e) + '</pre>'); } }); });
