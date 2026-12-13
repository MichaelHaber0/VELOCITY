'use strict';
// ============================================================================
// NAV: tiny grid A* over the collision boxes, so ground enemies walk AROUND a building instead of grinding against its facade.
// Nav.path() rasterises the solids near the segment onto a 2 m grid (a cell is blocked when its CENTRE lies inside the solid inflated by the walker's radius, so a 3.6 m alley between two buildings stays open), runs A* (8 neighbours, no corner cutting), then
// string-pulls the result into a few waypoints. Cheap enough to call about once a second per blocked enemy (see Foes.navDir); a per-frame budget caps the cost.
// ============================================================================
const Nav = {
  CELL: 2, MARGIN: 40, MAXSPAN: 260, budget: 1, lastMs: 0, maxMs: 0, calls: 0, tmp: [],
  // true when the box blocks a walker standing at height y (feet): taller than a step, and low enough to meet the body (terrain is not flat: districts sit on hills)
  solid(b, ylo = 0, yhi = ylo) { return !b.noBlock && !b.dead && !(b.phase && b.phaseActive) && b.y1 > ylo + 1.2 && b.y0 < yhi + 1.5; },
  // returns [{x,z}, ...] (last = goal), [] when the straight line is fine, or null when no route exists / too far
  path(ax, az, bx, bz, rad = 0.6, ay = 0, by = ay) {
    const t0 = performance.now(); this.calls++; const C = this.CELL, M = this.MARGIN;
    const gx0 = Math.min(ax, bx) - M, gz0 = Math.min(az, bz) - M, gx1 = Math.max(ax, bx) + M, gz1 = Math.max(az, bz) + M;
    if (gx1 - gx0 > this.MAXSPAN || gz1 - gz0 > this.MAXSPAN) return null;
    const W = Math.ceil((gx1 - gx0) / C), H = Math.ceil((gz1 - gz0) / C), blk = new Uint8Array(W * H);
    const cxm = (gx0 + gx1) / 2, czm = (gz0 + gz1) / 2, rr = Math.max(gx1 - gx0, gz1 - gz0) / 2 + 2;
    const list = Col.near(cxm, czm, rr, this.tmp);
    for (let i = 0; i < list.length; i++) {
      const b = list[i]; if (!this.solid(b, Math.min(ay, by), Math.max(ay, by))) continue;
      // cell centres sit at (k + 0.5) * C: block those inside the inflated box; a box thinner than one cell still blocks the nearest centre line
      let i0 = Math.ceil((b.x0 - rad - gx0) / C - 0.5), i1 = Math.floor((b.x1 + rad - gx0) / C - 0.5), j0 = Math.ceil((b.z0 - rad - gz0) / C - 0.5), j1 = Math.floor((b.z1 + rad - gz0) / C - 0.5);
      if (i0 > i1) i0 = i1 = Math.round(((b.x0 + b.x1) / 2 - gx0) / C - 0.5); if (j0 > j1) j0 = j1 = Math.round(((b.z0 + b.z1) / 2 - gz0) / C - 0.5);
      i0 = Math.max(0, i0); i1 = Math.min(W - 1, i1); j0 = Math.max(0, j0); j1 = Math.min(H - 1, j1);
      for (let j = j0; j <= j1; j++) for (let k = i0; k <= i1; k++) blk[j * W + k] = 1;
    }
    const cell = (x, z) => ({ i: Math.min(W - 1, Math.max(0, Math.floor((x - gx0) / C))), j: Math.min(H - 1, Math.max(0, Math.floor((z - gz0) / C))) });
    const S = cell(ax, az), G = cell(bx, bz); blk[S.j * W + S.i] = 0;
    // the goal cell may be inside an inflated wall band (the player hugging a facade): walk to the nearest free cell instead
    if (blk[G.j * W + G.i]) { let best = null, bd = 1e9; for (let dj = -3; dj <= 3; dj++) for (let di = -3; di <= 3; di++) { const i = G.i + di, j = G.j + dj; if (i < 0 || j < 0 || i >= W || j >= H || blk[j * W + i]) continue; const d = di * di + dj * dj; if (d < bd) { bd = d; best = { i, j }; } } if (!best) return null; G.i = best.i; G.j = best.j; }
    const los = (i0, j0, i1, j1) => { const n = Math.max(Math.abs(i1 - i0), Math.abs(j1 - j0)) * 2 + 1; for (let s = 0; s <= n; s++) { const t = s / n, i = Math.round(i0 + (i1 - i0) * t), j = Math.round(j0 + (j1 - j0) * t); if (blk[j * W + i]) return false; } return true; };
    if (los(S.i, S.j, G.i, G.j) && G.i === cell(bx, bz).i && G.j === cell(bx, bz).j) return [];
    // A*
    const N = W * H, gC = new Float32Array(N).fill(1e9), from = new Int32Array(N).fill(-1), closed = new Uint8Array(N); const heap = [];
    const hh = (i, j) => { const dx = Math.abs(i - G.i), dz = Math.abs(j - G.j); return (dx + dz) + (1.4142 - 2) * Math.min(dx, dz); };
    const push = (id, f) => { heap.push([f, id]); let c = heap.length - 1; while (c > 0) { const p = (c - 1) >> 1; if (heap[p][0] <= heap[c][0]) break; [heap[p], heap[c]] = [heap[c], heap[p]]; c = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let c = 0; for (;;) { const l = c * 2 + 1, r = l + 1; let m = c; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === c) break; [heap[m], heap[c]] = [heap[c], heap[m]]; c = m; } } return top; };
    const sid = S.j * W + S.i, gid = G.j * W + G.i; gC[sid] = 0; push(sid, hh(S.i, S.j)); let found = false, exp = 0;
    while (heap.length && exp++ < 14000) {
      const [, id] = pop(); if (closed[id]) continue; closed[id] = 1; if (id === gid) { found = true; break; }
      const ci = id % W, cj = (id / W) | 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue; const ni = ci + di, nj = cj + dj; if (ni < 0 || nj < 0 || ni >= W || nj >= H) continue; const nid = nj * W + ni; if (blk[nid] || closed[nid]) continue;
        if (di && dj && (blk[cj * W + ni] || blk[nj * W + ci])) continue; // no corner cutting
        const g = gC[id] + (di && dj ? 1.4142 : 1); if (g < gC[nid]) { gC[nid] = g; from[nid] = id; push(nid, g + hh(ni, nj)); }
      }
    }
    if (!found) { this.lastMs = performance.now() - t0; return null; }
    const cells = []; for (let id = gid; id !== -1; id = from[id]) cells.push({ i: id % W, j: (id / W) | 0 }); cells.reverse();
    // string pulling
    const out = []; let a = 0; while (a < cells.length - 1) { let b = cells.length - 1; while (b > a + 1 && !los(cells[a].i, cells[a].j, cells[b].i, cells[b].j)) b--; out.push({ x: gx0 + (cells[b].i + 0.5) * C, z: gz0 + (cells[b].j + 0.5) * C }); a = b; }
    if (out.length) { out[out.length - 1] = { x: bx, z: bz }; if (blk[cell(bx, bz).j * W + cell(bx, bz).i]) out[out.length - 1] = { x: gx0 + (G.i + 0.5) * C, z: gz0 + (G.j + 0.5) * C }; }
    this.lastMs = performance.now() - t0; this.maxMs = Math.max(this.maxMs, this.lastMs); return out;
  },
};
