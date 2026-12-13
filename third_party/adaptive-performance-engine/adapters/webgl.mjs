// Uses elapsed GPU queries only when the active rendering context supports them.
export class WebGlGpuTimer {
  #gl;
  #extension;
  #pending = [];
  #active = null;
  #limit = 8;

  constructor(gl) {
    this.#gl = gl;
    this.#extension = gl?.getExtension('EXT_disjoint_timer_query_webgl2') ?? null;
  }

  get available() { return this.#extension !== null; }

  begin() {
    if (!this.available || this.#active || this.#pending.length >= this.#limit || this.#gl.isContextLost()) return;
    const gl = this.#gl;
    if (gl.getQuery(this.#extension.TIME_ELAPSED_EXT, gl.CURRENT_QUERY)) return;
    const query = gl.createQuery();
    if (!query) return;
    gl.beginQuery(this.#extension.TIME_ELAPSED_EXT, query);
    this.#active = query;
  }

  end(frameId) {
    if (!this.#active) return;
    const query = this.#active;
    this.#active = null;
    if (this.#gl.isContextLost()) return;
    this.#gl.endQuery(this.#extension.TIME_ELAPSED_EXT);
    if (frameId === null || frameId === undefined) this.#gl.deleteQuery(query);
    else this.#pending.push({ query, frameId });
  }

  poll(onSample) {
    if (!this.available) return;
    const gl = this.#gl;
    if (gl.isContextLost() || gl.getParameter(this.#extension.GPU_DISJOINT_EXT)) {
      for (const { query } of this.#pending) gl.deleteQuery(query);
      this.#pending.length = 0;
      return;
    }
    while (this.#pending.length && gl.getQueryParameter(this.#pending[0].query, gl.QUERY_RESULT_AVAILABLE)) {
      const { query, frameId } = this.#pending.shift();
      const ms = gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6;
      gl.deleteQuery(query);
      if (Number.isFinite(ms) && ms >= 0) onSample(frameId, ms);
    }
  }

  dispose() {
    if (this.#active) this.end(null);
    for (const { query } of this.#pending) this.#gl.deleteQuery(query);
    this.#pending.length = 0;
    this.#extension = null;
  }
}

export function inspectWebGl(gl) {
  if (!gl) return null;
  const debug = gl.getExtension('WEBGL_debug_renderer_info');
  return {
    api: gl.getParameter(gl.VERSION),
    shadingLanguage: gl.getParameter(gl.SHADING_LANGUAGE_VERSION),
    renderer: debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : null,
    vendor: debug ? gl.getParameter(debug.UNMASKED_VENDOR_WEBGL) : null,
    maxTextureSize: gl.getParameter(gl.MAX_TEXTURE_SIZE),
    gpuTimingAvailable: Boolean(gl.getExtension('EXT_disjoint_timer_query_webgl2')),
  };
}

export function makeRenderScaleAdapter({ levels = [0.75, 0.85, 0.92, 1], initial = levels.length - 1, resize }) {
  if (typeof resize !== 'function' || levels.some(value => !Number.isFinite(value) || value <= 0 || value > 1)) {
    throw new TypeError('Invalid render scale adapter');
  }
  return {
    settings: [{ id: 'render-scale', levels, initial, cause: 'gpu', impact: 2, adaptive: true }],
    applySetting(id, value, previous) {
      if (id !== 'render-scale') return false;
      return resize(value, previous) === true;
    },
  };
}
