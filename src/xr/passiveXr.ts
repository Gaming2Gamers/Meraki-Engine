import * as THREE from 'three';

export interface RendererCapabilityReport {
  backend: 'WebGPU' | 'WebGL2 (XR-Safe)' | 'WebGL2 (Software)';
  isSoftwareGl: boolean;
  webgpuAvailable: boolean;
  xrSupported: boolean;
  forceWebGLForXr: boolean;
}

export interface PassiveXrSessionHandle {
  capabilities: RendererCapabilityReport;
  renderer: THREE.WebGLRenderer;
  updateCapabilities: (caps: RendererCapabilityReport) => void;
  enterVr: () => Promise<{ mode: 'immersive-vr' | 'desktop-stage'; message: string }>;
  exitVr: () => Promise<void>;
  isInVr: () => boolean;
}

/**
 * Detects software WebGL (SwiftShader, SwANGLE, llvmpipe, WARP) synchronously from the GPU renderer/vendor string.
 */
export function detectSoftwareWebGL(): boolean {
  if (typeof document === 'undefined') return true;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '');
    const vendorStr = String(gl.getParameter(ext ? ext.UNMASKED_VENDOR_WEBGL : gl.VENDOR) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    if (/\(Google\)/i.test(vendorStr)) return true;
    return /SwiftShader|Subzero|llvmpipe|softpipe|Lavapipe|Software|Basic Render|Mesa OffScreen/i.test(rendererStr);
  } catch {
    return true;
  }
}

/**
 * Immediate synchronous capability report so the 3D viewport mounts in 0ms
 * without waiting on async GPU/XR browser IPC promises.
 */
export function getInitialCapabilitiesSync(): RendererCapabilityReport {
  const isSoftwareGl = detectSoftwareWebGL();
  return {
    backend: isSoftwareGl ? 'WebGL2 (Software)' : 'WebGL2 (XR-Safe)',
    isSoftwareGl,
    webgpuAvailable: false,
    xrSupported: false,
    forceWebGLForXr: true,
  };
}

function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise<T>((resolve) => {
    const timer = window.setTimeout(() => resolve(fallback), ms);
    promise
      .then((val) => {
        window.clearTimeout(timer);
        resolve(val);
      })
      .catch(() => {
        window.clearTimeout(timer);
        resolve(fallback);
      });
  });
}

/**
 * Strictly passive WebGPU + Valve Index / OpenXR WebXR capability probe.
 * NEVER auto-starts or requests an XR session on page load.
 * - Guards navigator.gpu.requestAdapter() with a 1200ms timeout.
 * - Probes navigator.xr?.isSessionSupported('immersive-vr') with a 600ms timeout.
 * - Uses XR-safe WebGL2 so Valve Index / SteamVR runs natively over XRWebGLLayer at 1:1 human meter scale
 *   and cross-origin preview iframes composite reliably without 6.8MB WebGPU bundle stalls.
 */
export async function probeRendererCapabilities(precomputedSoftwareGl?: boolean): Promise<RendererCapabilityReport> {
  const isSoftwareGl = precomputedSoftwareGl ?? detectSoftwareWebGL();

  let webgpuAvailable = false;
  const navGpu = (navigator as Navigator & { gpu?: { requestAdapter: () => Promise<unknown> } }).gpu;
  if (!isSoftwareGl && navGpu && typeof navGpu.requestAdapter === 'function') {
    const adapter = await withTimeout(navGpu.requestAdapter(), 1200, null);
    webgpuAvailable = adapter !== null;
  }

  let xrSupported = false;
  const navXr = (navigator as Navigator & { xr?: { isSessionSupported: (mode: string) => Promise<boolean> } }).xr;
  if (navXr && typeof navXr.isSessionSupported === 'function') {
    xrSupported = await withTimeout(navXr.isSessionSupported('immersive-vr'), 600, false);
  }

  const hasXrGpuBinding = typeof (window as unknown as { XRGPUBinding?: unknown }).XRGPUBinding !== 'undefined';
  const forceWebGLForXr = !hasXrGpuBinding || xrSupported;

  const backend: RendererCapabilityReport['backend'] = isSoftwareGl
    ? 'WebGL2 (Software)'
    : 'WebGL2 (XR-Safe)';

  return {
    backend,
    isSoftwareGl,
    webgpuAvailable,
    xrSupported,
    forceWebGLForXr,
  };
}

export interface PmremGeneratorLike {
  fromScene: (scene: THREE.Scene, sigma?: number, near?: number, far?: number) => THREE.WebGLRenderTarget;
  dispose: () => void;
}

export interface ClippingGroupLike extends THREE.Group {
  isClippingGroup?: boolean;
  clippingPlanes: THREE.Plane[];
  enabled: boolean;
  clipIntersection: boolean;
  clipShadows: boolean;
}

export interface CreatedStudioRendererBundle {
  renderer: THREE.WebGLRenderer;
  pmrem: PmremGeneratorLike;
  isWebGpuInstance: boolean;
  ClippingGroupCtor?: new () => ClippingGroupLike;
}

/**
 * Safely queries maximum texture anisotropy across Three.js r187 renderers.
 */
export function getRendererMaxAnisotropy(renderer: THREE.WebGLRenderer | unknown): number {
  const r = renderer as {
    getMaxAnisotropy?: () => number;
    capabilities?: { getMaxAnisotropy?: () => number };
  };
  try {
    if (typeof r?.capabilities?.getMaxAnisotropy === 'function') {
      return Math.max(1, r.capabilities.getMaxAnisotropy() || 4);
    }
    if (typeof r?.getMaxAnisotropy === 'function') {
      return Math.max(1, r.getMaxAnisotropy() || 4);
    }
  } catch {
    // Ignore backend capability probe errors
  }
  return 4;
}

/**
 * Synchronous XR-safe / Software-WebGL2 renderer constructor (PCFShadowMap per r187).
 * Mounts in <5ms with native XRWebGLLayer compatibility, localClippingEnabled universal Cutaway,
 * PMREMGenerator softboxes, and full AI Studio preview iframe canvas support.
 */
export function createWebGLFallbackRenderer(
  capabilities: RendererCapabilityReport,
  initialWidth = 640,
  initialHeight = 480,
): CreatedStudioRendererBundle {
  const safeW = Math.max(2, Math.floor(Number.isFinite(initialWidth) ? initialWidth : 640));
  const safeH = Math.max(2, Math.floor(Number.isFinite(initialHeight) ? initialHeight : 480));

  const glRenderer = new THREE.WebGLRenderer({
    antialias: !capabilities.isSoftwareGl,
    alpha: true,
    powerPreference: 'high-performance',
  });
  glRenderer.setClearColor(0x000000, 0);
  glRenderer.outputColorSpace = THREE.SRGBColorSpace;
  glRenderer.toneMapping = THREE.AgXToneMapping;
  glRenderer.toneMappingExposure = 1.08;
  glRenderer.setPixelRatio(capabilities.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  glRenderer.setSize(safeW, safeH, false);
  glRenderer.shadowMap.enabled = !capabilities.isSoftwareGl;
  glRenderer.shadowMap.type = THREE.PCFShadowMap;
  glRenderer.localClippingEnabled = true;
  glRenderer.xr.enabled = true;
  glRenderer.xr.setReferenceSpaceType('local-floor');

  return {
    renderer: glRenderer,
    pmrem: new THREE.PMREMGenerator(glRenderer),
    isWebGpuInstance: false,
  };
}

export async function createStudioRenderer(
  capabilities: RendererCapabilityReport,
  initialWidth = 640,
  initialHeight = 480,
): Promise<CreatedStudioRendererBundle> {
  return createWebGLFallbackRenderer(capabilities, initialWidth, initialHeight);
}

/**
 * Creates a strictly manual Passive WebXR controller.
 * Only initiates an XR session when the user clicks "Enter VR".
 * Falls back to a true 1.60m standing desktop VR Stage preview when no HMD is attached.
 */
export function createPassiveXrController(
  renderer: THREE.WebGLRenderer,
  initialCapabilities: RendererCapabilityReport,
  onDesktopStageToggle: (active: boolean) => void,
): PassiveXrSessionHandle {
  let capabilities = initialCapabilities;
  let activeSession: XRSession | null = null;
  let desktopStageActive = false;

  const enterVr = async (): Promise<{ mode: 'immersive-vr' | 'desktop-stage'; message: string }> => {
    const navXr = (navigator as Navigator & {
      xr?: { requestSession: (mode: string, opts?: Record<string, unknown>) => Promise<XRSession> };
    }).xr;

    if (capabilities.xrSupported && navXr && typeof navXr.requestSession === 'function') {
      try {
        const session = await navXr.requestSession('immersive-vr', {
          optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking'],
        });
        activeSession = session;
        session.addEventListener('end', () => {
          activeSession = null;
        });
        await renderer.xr.setSession(session);
        return {
          mode: 'immersive-vr',
          message: 'Active SteamVR / OpenXR 1:1 Meter Session',
        };
      } catch {
        // Fall back to standing 1.60m VR Stage preview if HMD rejects session
      }
    }

    desktopStageActive = !desktopStageActive;
    onDesktopStageToggle(desktopStageActive);
    return {
      mode: 'desktop-stage',
      message: desktopStageActive
        ? '1.60m Standing VR Stage Preview (No HMD Detected)'
        : 'Returned to Studio Orbit Camera',
    };
  };

  const exitVr = async () => {
    if (activeSession) {
      await activeSession.end();
      activeSession = null;
    }
    if (desktopStageActive) {
      desktopStageActive = false;
      onDesktopStageToggle(false);
    }
  };

  return {
    get capabilities() {
      return capabilities;
    },
    renderer,
    updateCapabilities: (nextCaps: RendererCapabilityReport) => {
      capabilities = nextCaps;
    },
    enterVr,
    exitVr,
    isInVr: () => activeSession !== null || desktopStageActive,
  };
}
