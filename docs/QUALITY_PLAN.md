# VELOCITY: quality overhaul — plan, progress, honest status

## Engine decision
Stay on **Three.js + Electron**. Unreal/Unity/Godot would need multi-GB installs, licences and a GPU, and a full rewrite of the ~25k-line game. A Windows build could not be produced or verified from the Linux cloud container used for development. Rendering is improved in place instead (PBR textures, lighting, post-processing).

## Audit (baseline screenshots, before)
- Always-on chromatic aberration fringed window lights and edges.
- Flat roads and plazas with no surface detail.
- Pitch-black night streets.
- Uniform window grids, blocky facades, blob trees, bald first-person hands, flat grey daytime haze.

## Done in this pass
- Chromatic-aberration base reduced to 1/6 (only grows with speed/damage/vision).
- PBR road/paver/concrete textures generated in Blender (albedo + tangent-space normal + roughness): aggregate, patched repairs, cracks, oil stains, grime. Roads now use the normal and roughness maps.
- Street-lamp light pools (1000+ instanced soft discs) fade in at night.
- Night lighting: stronger moonlight and sky fill so asphalt is readable at night.
- Earlier rounds: Blender models for props, gear, bosses, world pieces; ribbon-bolt powers; prop distance culling.

## Not done / limits (do not treat as finished)
- Research of reference games not carried out in this container; no Poly Haven/ambientCG downloads were added in this pass (the license record is ASSET_CREDITS.md).
- Foliage, facade variation, street clutter, reflections, IK/foot-placement, audio redesign and UI redesign are NOT overhauled.
- Night near-field road is still quite dark; only far road/plaza is clearly improved.
- Performance: only headless SwiftShader proxies (draw calls/triangles) measured. Real FPS on real hardware was never measured; "steady 60 fps on low-end PCs" is a target, not a verified result.
- The 100-point rubric was not scored, because scoring without a real-hardware playtest would be fabricated.
- The Windows build is unsigned and has never been run on real Windows.
- Desktop delivery is impossible from this container (no attached computer): the zip is delivered as a download.

## Low-end GPU auto-preset
On first launch the game reads the GPU name (WEBGL_debug_renderer_info). Old GeForce GT/8-9 series, Radeon HD and older Intel HD/UHD start on: low quality, light-performance mode, render scale 0.85, no AO/bloom/shadows/motion blur. Everything can be raised in Settings. Reference machine from the user: i7-2600, GeForce GT 710 (2 GB), 16 GB RAM. Real frame rate on that machine has NOT been measured; a steady 60 fps there is a target, not a verified result.

## Gore
`src/gore.js`: blood spray droplets, persistent splatter decals (ground and walls), pools that spread under bodies, bleeding wounds, gibs and bone chunks on powerful finishers (speed punch, counter, storm, boom, lightning, heavy, dash, vortex, ~18% of others), screen blood when the player is hit. Pooled and instanced (one draw call each for decals and particles); halved on weak GPUs. Toggle in Settings ("Gore"). Not applied to robots/drones. Verified in headless Chromium screenshots only; not playtested on real hardware.

## Light-mode render path
With performance lighting on, the frame is rendered in a single pass straight to the screen (no post-processing chain, no half-float render target), the city draw distance is 650 m, and shaders are pre-compiled once at the menu. Visual cost: no AA, no speed blur/grade/vignette. Real frame rate on a GT 710 is still unmeasured; ~230 draw calls and ~0.9 M triangles per frame in the downtown test view are the proxies.

## Responsiveness + lowest-preset quality (latest)
- Input: ground acceleration response ~2x faster (grip), stopping ~1.8x faster, light attack hits after 0.05 s (was 0.1), heavy after 0.2 s (was 0.38). Dynamic resolution now uses a few coarse steps with hysteresis (each pixel-ratio change rebuilds buffers = a hitch), drops quickly, rises slowly, and remembers a step that did not hold.
- Lowest preset: removed the extra 0.75 resolution penalty (dynamic resolution handles load instead); light mode now renders to one half-float target and runs ONE pass (edge anti-aliasing + ACES tone mapping + soft vignette) instead of raw output; slightly longer prop/window detail distances.
- Not measured on real hardware. Software-rendered headless Chromium only.
