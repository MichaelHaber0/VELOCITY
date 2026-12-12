'use strict';
// ============================================================================
// ACCESSIBILITY: interface size, high-contrast HUD and a one-switch "calm mode" (no camera shake, speed streaks, motion blur,
// screen flashes or brick debris). The controls are appended to the existing Settings panel (UI.settingsMenu is wrapped, so
// the big settings template is untouched) and use the same data-k handler, which stores and saves them.
// ============================================================================
const Access = {
  defaults: { uiScale: 1, hiCon: false, calm: false },
  CALM_KEYS: ['shake', 'motion', 'mblur', 'flashing', 'reduceFx'],
  init() {
    for (const k in this.defaults) if (Settings[k] === undefined) Settings[k] = this.defaults[k];
    this.apply();
    const sm = UI.settingsMenu, ui0 = UI.init; const self = this;
    UI.settingsMenu = function (back) { const r = sm.call(this, back); self.addRows(); return r; };
    // UI.init builds the overlay element the settings panel lives in
    UI.init = function () { const r = ui0.apply(this, arguments); self.listen(); return r; };
  },
  listen() {
    if (this._on || !UI.ov) return; this._on = true; const self = this;
    // listener order is not guaranteed relative to the panel's own handler, so read the control itself instead of Settings
    const after = (e) => { const t = e.target, k = t && t.dataset && t.dataset.k; if (k !== 'uiScale' && k !== 'hiCon' && k !== 'calm') return; Settings[k] = k === 'uiScale' ? +t.value : t.checked; if (k === 'calm') self.setCalm(!!Settings.calm); self.apply(); Settings.save(); };
    UI.ov.addEventListener('input', after); UI.ov.addEventListener('change', after);
  },
  addRows() {
    const rows = UI.ov.querySelector('.srows'); if (!rows || rows.querySelector('[data-k=uiScale]')) return; const S = Settings;
    rows.insertAdjacentHTML('beforeend',
      `<label>Interface size ${'<input type="range" data-k="uiScale" min="0.8" max="1.6" step="0.05" value="' + S.uiScale + '"><span>' + (+S.uiScale).toFixed(2) + '</span>'}</label>` +
      `<label>High-contrast HUD (opaque panels, white borders, text outlines) <input type="checkbox" data-k="hiCon" ${S.hiCon ? 'checked' : ''}></label>` +
      `<label>Calm mode (no camera shake, speed streaks, motion blur, flashes or brick debris) <input type="checkbox" data-k="calm" ${S.calm ? 'checked' : ''}></label>`);
  },
  apply() {
    const s = Math.max(0.8, Math.min(1.6, +Settings.uiScale || 1)); document.documentElement.style.setProperty('--uis', String(s));
    document.body.classList.toggle('hicon', !!Settings.hiCon); this.fit();
  },
  // The interface zoom shrinks the window the panels lay out in (CSS px = real px / zoom), so the compact Settings / Controls layouts key off that effective size:
  // effw = at least 1100 wide, effs = at most 900 tall, effv = at most 640 tall.
  fit() {
    const z = Math.max(0.8, Math.min(1.6, +Settings.uiScale || 1)), w = innerWidth / z, h = innerHeight / z, c = document.body.classList;
    c.toggle('effw', w >= 1100); c.toggle('effs', h <= 900); c.toggle('effv', h <= 640);
  },
  // calm mode remembers the previous values so switching it off puts everything back
  setCalm(on) {
    const S = Settings;
    if (on) { if (!S._calmPre) { S._calmPre = {}; for (const k of this.CALM_KEYS) S._calmPre[k] = S[k]; } S.shake = 0; S.motion = 0; S.mblur = 0; S.flashing = false; S.reduceFx = true; }
    else if (S._calmPre) { for (const k of this.CALM_KEYS) if (S._calmPre[k] !== undefined) S[k] = S._calmPre[k]; S._calmPre = null; }
    S.save();
  },
};
Access.init();
