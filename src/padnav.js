'use strict';
// ============================================================================
// GAMEPAD MENU NAVIGATION. While a menu / overlay panel is open and a gamepad is connected, the D-pad or left stick moves a focus
// ring between the visible buttons / slots / sliders (nearest in that direction), A activates, B goes back (a visible Back / Close
// button, else the same Esc the pause handler already understands), left/right on a slider or dropdown changes its value and Start
// keeps its normal pause / resume meaning. Gameplay input is untouched: nothing runs unless a menu root is visible.
// Runs from Input.pollPad (once per frame). Tested with a synthetic gamepad (test/browser/padnav.test.cjs) - never with real hardware.
// ============================================================================
const PadNav = {
  el: null, root: null, list: [], rep: 0, dirKey: '', last: null, shown: false, styled: false,
  style() {
    if (this.styled) return; this.styled = true; const s = document.createElement('style');
    s.textContent = '.padfocus{outline:3px solid #fff!important;outline-offset:3px;box-shadow:0 0 0 7px rgba(255,90,0,.95),0 0 20px rgba(255,255,255,.85)!important;position:relative;z-index:2}';
    document.head.appendChild(s);
    window.addEventListener('mousemove', () => this.clear(), { passive: true });
  },
  menuRoot() {
    const o = UI.ov, m = UI.menuEl;
    if (o && !o.classList.contains('hidden') && o.children.length) return o;
    if (m && !m.classList.contains('hidden') && m.children.length) return m;
    return null;
  },
  items(root) {
    const out = [];
    root.querySelectorAll('button, input:not([type=hidden]), select, .slot, [data-a], [data-t], [data-act]').forEach((e) => {
      if (e.disabled) return; const r = e.getBoundingClientRect(); if (r.width < 4 || r.height < 4) return;
      const cs = getComputedStyle(e); if (cs.visibility === 'hidden' || cs.display === 'none') return; out.push(e);
    });
    return out.filter((e) => !out.some((o) => o !== e && e.contains(o))); // a container that holds another control is not itself a target
  },
  // Position used for navigation: the enclosing settings / key-binding cell when it holds just this one control (so controls of different widths line up in their grid
  // columns), otherwise the control itself.
  rectOf(e) {
    const c = e.closest && e.closest('label, .krow');
    if (c && c !== e && c.querySelectorAll('button, input:not([type=hidden]), select').length === 1) { const r = c.getBoundingClientRect(); if (r.width >= 4 && r.height >= 4) return r; }
    return e.getBoundingClientRect();
  },
  clear() { if (this.el) this.el.classList.remove('padfocus'); this.shown = false; },
  focus(e) {
    if (this.el && this.el !== e) this.el.classList.remove('padfocus');
    this.el = e; e.classList.add('padfocus'); this.shown = true; const r = this.rectOf(e); this.last = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    try { e.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (x) { }
  },
  nearest(x, y) { let best = null, bd = 1e12; for (const e of this.list) { const r = this.rectOf(e), d = (r.left + r.width / 2 - x) ** 2 + (r.top + r.height / 2 - y) ** 2; if (d < bd) { bd = d; best = e; } } return best; },
  move(dx, dy) {
    if (!this.el) return false; const c = this.rectOf(this.el), cx = c.left + c.width / 2, cy = c.top + c.height / 2; let best = null, bs = 1e12;
    for (const e of this.list) {
      if (e === this.el) continue; const r = this.rectOf(e), x = r.left + r.width / 2 - cx, y = r.top + r.height / 2 - cy;
      const along = x * dx + y * dy, across = Math.abs(x * dy - y * dx); if (along < 2 || across > along * 3) continue;
      const sc = along + across * 2.2; if (sc < bs) { bs = sc; best = e; }
    }
    if (best) { this.focus(best); return true; } return false;
  },
  adjust(d) {
    const e = this.el; if (!e) return false;
    if (e.tagName === 'INPUT' && e.type === 'range') {
      const mn = +e.min || 0, mx = e.max === '' ? 100 : +e.max, st = +e.step || 1, inc = Math.max(st, (mx - mn) / 20);
      e.value = String(Math.min(mx, Math.max(mn, (+e.value) + d * inc)));
    } else if (e.tagName === 'SELECT' && e.options.length) { e.selectedIndex = (e.selectedIndex + d + e.options.length) % e.options.length; } else return false;
    e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); return true;
  },
  activate() {
    const e = this.el; if (!e) return; if (e.tagName === 'SELECT') { this.adjust(1); return; } e.click();
  },
  back() {
    const r = this.root; if (!r) return;
    for (const a of ['back', 'close', 'cancel', 'done', 'resume']) { const b = r.querySelector(`[data-a="${a}"]`); if (b && !b.disabled) { b.click(); return; } }
    Input.pressedKeys.Escape = true; // the pause handler (UI.update) treats this as Esc: leave a sub-panel / resume
  },
  update() {
    const P = Input.pad; if (!P || !P.active) return; const root = this.menuRoot();
    if (!root) { if (this.root) { this.clear(); this.root = null; this.el = null; } return; }
    this.style(); const pr = (i) => !!P.btn[i] && !P.prev[i];
    const a0 = pr(0), b0 = pr(1); for (const i of [12, 13, 14, 15]) if (P.btn[i]) P.prev[i] = true; // while a menu is open the D-pad / A / B belong to the menu: they must not also fire the gameplay mapping (skills, jump, brake...)
    if (a0) P.prev[0] = true; if (b0) P.prev[1] = true;
    let dx = 0, dy = 0; if (P.btn[14] || P.lx < -0.6) dx = -1; else if (P.btn[15] || P.lx > 0.6) dx = 1; if (P.btn[12] || P.ly < -0.6) dy = -1; else if (P.btn[13] || P.ly > 0.6) dy = 1;
    const any = dx || dy || a0 || b0;
    if (!any) { this.rep = 0; this.dirKey = ''; if (!this.shown) { this.root = root; return; } if (this.el && root.contains(this.el)) return; } // invisible until the pad is touched; idle frames cost nothing
    const wasShown = this.shown; this.list = this.items(root); if (!this.list.length) return;
    if (root !== this.root || !this.el || !root.contains(this.el) || !this.list.includes(this.el)) { // new panel or it was redrawn: keep the cursor near where it was
      const first = root !== this.root || !this.last; this.root = root; this.focus(first ? this.list[0] : this.nearest(this.last.x, this.last.y) || this.list[0]);
    } else if (!this.shown) this.focus(this.el);
    if (!wasShown) { this.rep = 0.4; this.dirKey = dx + ',' + dy; return; } // the first touch only reveals the ring: it neither moves nor activates
    const key = dx + ',' + dy; const dt = Math.min(0.1, G.rawDt || 0.016);
    if (dx || dy) {
      if (key !== this.dirKey) { this.dirKey = key; this.rep = 0.4; this.step(dx, dy); } else { this.rep -= dt; if (this.rep <= 0) { this.rep = 0.12; this.step(dx, dy); } }
    } else { this.dirKey = ''; this.rep = 0; }
    if (a0) this.activate(); else if (b0) this.back();
  },
  step(dx, dy) { if (dx && this.adjust(dx)) return; this.move(dx, dy) || (dx && this.move(0, dx)); /* sideways with no neighbour falls back to next / previous row */ },
};
(function () { const op = Input.pollPad; if (op) Input.pollPad = function () { op.apply(this, arguments); try { PadNav.update(); } catch (e) { console.error(e); } }; })();
