/**
 * What this device can run for optional on-device AI (KaiHub brief section 12).
 * Reads only feature flags and coarse hardware hints the browser already exposes. Nothing is sent
 * anywhere, and nothing is downloaded by detection.
 */
export interface DeviceCapabilities {
  /** A WebGPU adapter was granted (fast inference on the graphics chip). */
  webgpu: boolean;
  /** WebAssembly with SIMD (the CPU fallback most runtimes need). */
  wasmSimd: boolean;
  /** SharedArrayBuffer is usable (cross-origin isolated), so a runtime can use several threads. */
  threads: boolean;
  /** Logical CPU cores, if known. */
  cores: number | null;
  /** Approximate device memory in GB (Chrome-family browsers only; capped at 8 by the browser). */
  memoryGB: number | null;
  /** Free storage for this site in MB, if the browser reports it. */
  storageFreeMB: number | null;
  /** Phone or tablet. */
  mobile: boolean;
  /** Chrome's built-in Proofreader API (Gemini Nano) is exposed. */
  browserProofreader: boolean;
}

interface Environment {
  navigator?: Partial<Omit<Navigator, 'gpu'>> & { gpu?: { requestAdapter?: () => Promise<unknown> }; deviceMemory?: number; userAgentData?: { mobile?: boolean } };
  WebAssembly?: typeof WebAssembly;
  crossOriginIsolated?: boolean;
  SharedArrayBuffer?: unknown;
  Proofreader?: unknown;
}

// The smallest module using a SIMD instruction (i32x4.splat); validates only where SIMD exists.
const SIMD_PROBE = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]);

export async function detectDeviceCapabilities(env: Environment = globalThis as unknown as Environment): Promise<DeviceCapabilities> {
  const nav = env.navigator ?? {};
  let webgpu: boolean;
  try { webgpu = Boolean(nav.gpu?.requestAdapter && await withTimeout(nav.gpu.requestAdapter(), 2000)); } catch { webgpu = false; }
  let wasmSimd: boolean;
  try { wasmSimd = Boolean(env.WebAssembly?.validate(SIMD_PROBE)); } catch { wasmSimd = false; }
  let storageFreeMB: number | null = null;
  try {
    const estimate = await nav.storage?.estimate?.();
    if (estimate && typeof estimate.quota === 'number') storageFreeMB = Math.max(0, Math.round((estimate.quota - (estimate.usage ?? 0)) / 1e6));
  } catch { storageFreeMB = null; }
  const ua = typeof nav.userAgent === 'string' ? nav.userAgent : '';
  return {
    webgpu,
    wasmSimd,
    threads: env.crossOriginIsolated === true && typeof env.SharedArrayBuffer === 'function',
    cores: typeof nav.hardwareConcurrency === 'number' && nav.hardwareConcurrency > 0 ? nav.hardwareConcurrency : null,
    memoryGB: typeof nav.deviceMemory === 'number' && nav.deviceMemory > 0 ? nav.deviceMemory : null,
    storageFreeMB,
    mobile: nav.userAgentData?.mobile ?? /Android|iPhone|iPad|Mobile/i.test(ua),
    browserProofreader: typeof env.Proofreader === 'function' || (typeof env.Proofreader === 'object' && env.Proofreader !== null),
  };
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  return Promise.race([promise, new Promise<null>((resolve) => setTimeout(() => resolve(null), ms))]);
}

/** Plain-English summary for the settings panel. */
export function describeCapabilities(c: DeviceCapabilities): string[] {
  return [
    c.webgpu ? 'Graphics acceleration (WebGPU): available' : 'Graphics acceleration (WebGPU): not available, so models would run more slowly on the processor',
    c.wasmSimd ? 'Processor support for local models (WebAssembly SIMD): available' : 'Processor support for local models (WebAssembly SIMD): not available, so local models cannot run here',
    `Processor cores: ${c.cores ?? 'unknown'}${c.threads ? ', usable together' : ''}`,
    `Memory: ${c.memoryGB === null ? 'not reported by this browser' : `about ${c.memoryGB} GB`}`,
    `Free storage for KaiWriter: ${c.storageFreeMB === null ? 'not reported' : `${c.storageFreeMB.toLocaleString('en-GB')} MB`}`,
    c.browserProofreader ? "This browser's built-in proofreader is available" : "This browser's built-in proofreader is not available",
  ];
}
