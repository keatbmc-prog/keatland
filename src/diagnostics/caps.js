// Device / browser / renderer capabilities. Only what the browser actually exposes: anything it does not
// is reported as unavailable, never guessed.
const M = (value) => ({ value, kind: 'measured' });
const NA = (why) => ({ value: null, kind: 'unavailable', note: why });

export function capabilities(renderer, quality) {
  const gl = renderer.getContext(), cap = renderer.capabilities;
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  const nav = navigator;
  const out = {
    userAgent: M(nav.userAgent),
    platform: nav.userAgentData?.platform ? M(nav.userAgentData.platform) : nav.platform ? M(nav.platform) : NA('not exposed'),
    webgl: M(cap.isWebGL2 ? 'WebGL2' : 'WebGL1'),
    glVendor: dbg ? M(gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL)) : M(gl.getParameter(gl.VENDOR) + ' (masked)'),
    glRenderer: dbg ? M(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : M(gl.getParameter(gl.RENDERER) + ' (masked: WEBGL_debug_renderer_info unavailable)'),
    maxTextureSize: M(cap.maxTextureSize),
    maxRenderbufferSize: M(gl.getParameter(gl.MAX_RENDERBUFFER_SIZE)),
    maxAnisotropy: M(cap.getMaxAnisotropy()),
    maxSamples: cap.maxSamples != null ? M(cap.maxSamples) : NA('not exposed'),
    precision: M(cap.precision),
    gpuTimerQuery: M(!!gl.getExtension('EXT_disjoint_timer_query_webgl2')),
    devicePixelRatio: M(devicePixelRatio),
    screen: M(`${screen.width}x${screen.height}`),
    viewport: M(`${innerWidth}x${innerHeight}`),
    hardwareConcurrency: nav.hardwareConcurrency ? M(nav.hardwareConcurrency) : NA('not exposed'),
    deviceMemoryGB: nav.deviceMemory ? { value: nav.deviceMemory, kind: 'measured', note: 'navigator.deviceMemory: coarse, rounded by the browser' } : NA('navigator.deviceMemory not exposed by this browser'),
    jsHeap: performance.memory ? { value: { usedMB: +(performance.memory.usedJSHeapSize / 1048576).toFixed(1), totalMB: +(performance.memory.totalJSHeapSize / 1048576).toFixed(1), limitMB: +(performance.memory.jsHeapSizeLimit / 1048576).toFixed(0) }, kind: 'measured', note: 'performance.memory: Chromium-only, coarse/quantized JS heap (not GPU memory)' } : NA('performance.memory is Chromium-only'),
    qualityPreset: M(quality?.name ?? 'unknown'),
    touch: M(!!quality?.touch),
  };
  return out;
}

export function jsHeapMB() { return performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null; }
