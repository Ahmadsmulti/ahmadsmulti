import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  getAvatarConfig,
  getItemById,
  getServerRole,
  type AvatarConfig,
  type StaffRole
} from './avatarStore';
import { resolveHorizontalCollisions, type WorldCollider } from './collision3d';
import { buildGardenCropModel, type GardenMutation } from './gardenCropModels';

export function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export interface ThreeSceneContext {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  isSoftwareGl: boolean;
  maxAnisotropy: number;
  renderFrame: () => void;
  dispose: () => void;
}

export function createThreeContext(
  container: HTMLElement,
  options: {
    skyColor: number;
    fogNear?: number;
    fogFar?: number;
    fov?: number;
  }
): ThreeSceneContext {
  const isSoftwareGl = detectSoftwareWebGL();
  const width = Math.max(320, container.clientWidth || 760);
  const height = Math.max(240, container.clientHeight || 460);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(options.skyColor);
  scene.fog = new THREE.Fog(
    options.skyColor,
    options.fogNear ?? 32,
    options.fogFar ?? 165
  );

  const camera = new THREE.PerspectiveCamera(
    options.fov ?? 56,
    width / height,
    0.1,
    450
  );

  const renderer = new THREE.WebGLRenderer({
    antialias: !isSoftwareGl,
    powerPreference: 'high-performance'
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.64;
  renderer.setPixelRatio(
    isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
  );
  renderer.setSize(width, height, false);
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.style.display = 'block';
  container.appendChild(renderer.domElement);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envRoom = new RoomEnvironment();
  const envTex = pmrem.fromScene(envRoom, 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.18;
  envRoom.dispose();
  pmrem.dispose();

  // Balanced, eye-friendly lighting rig (deep contrast, zero glare)
  const hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x0f172a, 0.28);
  hemiLight.position.set(0, 40, 0);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xfef3c7, 0.62);
  keyLight.position.set(18, 32, 20);
  if (!isSoftwareGl) {
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.radius = 2.5;
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 110;
    const d = 32;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0004;
    keyLight.shadow.normalBias = 0.02;
  }
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.12);
  rimLight.position.set(-20, 14, -22);
  scene.add(rimLight);

  const warmBounce = new THREE.DirectionalLight(0xfde047, 0.05);
  warmBounce.position.set(-14, 6, 18);
  scene.add(warmBounce);

  const maxAnisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy() || 1);

  let lastW = width;
  let lastH = height;
  const syncSize = () => {
    const w = Math.max(320, container.clientWidth);
    const h = Math.max(240, container.clientHeight);
    if (w === lastW && h === lastH) return;
    lastW = w;
    lastH = h;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const pr = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(pr);
    renderer.setSize(w, h, false);
  };

  const resizeObserver = new ResizeObserver(syncSize);
  resizeObserver.observe(container);
  window.addEventListener('resize', syncSize);
  document.addEventListener('fullscreenchange', syncSize);

  const renderFrame = () => {
    renderer.render(scene, camera);
  };

  const dispose = () => {
    resizeObserver.disconnect();
    window.removeEventListener('resize', syncSize);
    document.removeEventListener('fullscreenchange', syncSize);
    disposeObjectResources(scene);
    envTex.dispose();
    renderer.dispose();
    if (renderer.domElement.parentNode === container) {
      container.removeChild(renderer.domElement);
    }
  };

  return { scene, camera, renderer, isSoftwareGl, maxAnisotropy, renderFrame, dispose };
}

/** Procedural Equirectangular Gradient Sky Dome (Sun, Sunset, or Cosmic Starry Sky) */
export function addGradientSkyDome(
  scene: THREE.Scene,
  options: {
    topColor: string;
    midColor: string;
    horizonColor: string;
    stars?: boolean;
    sun?: boolean;
    sunColor?: string;
    nebulaColor?: string;
  }
): THREE.Mesh {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, options.topColor);
  grad.addColorStop(0.45, options.midColor);
  grad.addColorStop(0.75, options.horizonColor);
  grad.addColorStop(1, options.horizonColor);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  if (options.nebulaColor) {
    for (let i = 0; i < 6; i++) {
      const gx = 60 + i * 85;
      const gy = 70 + (i % 3) * 28;
      const neb = ctx.createRadialGradient(gx, gy, 4, gx, gy, 72);
      neb.addColorStop(0, options.nebulaColor);
      neb.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = neb;
      ctx.fillRect(gx - 72, gy - 72, 144, 144);
    }
  }

  if (options.stars) {
    for (let i = 0; i < 190; i++) {
      const sx = (i * 137.5) % 512;
      const sy = (i * 53.7) % 150;
      const r = (i % 5 === 0) ? 1.8 : 0.9;
      ctx.fillStyle = i % 7 === 0 ? '#fde047' : i % 4 === 0 ? '#7dd3fc' : '#ffffff';
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (options.sun) {
    const sunGrad = ctx.createRadialGradient(256, 108, 6, 256, 108, 56);
    sunGrad.addColorStop(0, 'rgba(253, 224, 71, 0.48)');
    sunGrad.addColorStop(0.35, options.sunColor ?? 'rgba(250, 204, 21, 0.22)');
    sunGrad.addColorStop(1, 'rgba(250, 204, 21, 0)');
    ctx.fillStyle = sunGrad;
    ctx.beginPath();
    ctx.arc(256, 108, 56, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(360, 28, 18),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false, depthWrite: false })
  );
  scene.add(dome);
  return dome;
}

export function makeNumberTexture(
  label: string,
  options?: {
    bg?: string;
    fg?: string;
    border?: string;
    fontSize?: number;
    anisotropy?: number;
  }
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const bg = options?.bg ?? '#234f32';
  const fg = options?.fg ?? '#ffffff';
  const border = options?.border ?? '#eec45f';

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 256);

  ctx.lineWidth = 18;
  ctx.strokeStyle = border;
  ctx.strokeRect(9, 9, 238, 238);

  ctx.fillStyle = fg;
  ctx.font = `900 ${options?.fontSize ?? (label.length > 3 ? 68 : 104)}px Montserrat, Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 128, 132);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = options?.anisotropy ?? 4;
  tex.needsUpdate = true;
  return tex;
}

/** Procedural Grayscale Micro-Detail Bump Map for Unreal-style surface grain & planks */
export function makeSurfaceBumpTexture(
  kind: 'grain' | 'stone' | 'wood' = 'grain',
  repeats = 6,
  anisotropy = 4
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);

  if (kind === 'wood') {
    for (let y = 0; y < 256; y += 32) {
      ctx.fillStyle = '#404040';
      ctx.fillRect(0, y, 256, 3);
      for (let s = 0; s < 14; s++) {
        ctx.fillStyle = s % 2 === 0 ? '#9c9c9c' : '#686868';
        ctx.fillRect((s * 43 + y) % 256, y + 6 + (s % 4) * 5, 38, 2);
      }
    }
  } else if (kind === 'stone') {
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        const off = r % 2 === 1 ? 32 : 0;
        ctx.fillStyle = (r + c) % 2 === 0 ? '#b0b0b0' : '#969696';
        ctx.fillRect((c * 64 + off) % 256 + 3, r * 64 + 3, 56, 56);
      }
    }
  } else {
    for (let i = 0; i < 1600; i++) {
      const v = (i * 53) % 2 === 0 ? 158 : 102;
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect((i * 79) % 256, (i * 113) % 256, 2, 2);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeats, repeats);
  tex.anisotropy = anisotropy;
  return tex;
}

export function makeGrassTexture(anisotropy = 4): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const bg = ctx.createLinearGradient(0, 0, 512, 512);
  bg.addColorStop(0, '#166534');
  bg.addColorStop(0.5, '#15803d');
  bg.addColorStop(1, '#14532d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 512);

  const shades = ['#16a34a', '#15803d', '#3f6212', '#14532d', '#166534'];
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = shades[i % shades.length];
    const x = (i * 97.3) % 512;
    const y = (i * 151.7) % 512;
    ctx.fillRect(x, y, 4, 14);
    if (i % 27 === 0) {
      ctx.fillStyle = i % 54 === 0 ? '#eab308' : '#cbd5e1';
      ctx.beginPath();
      ctx.arc(x + 2, y, 2.0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(20, 20);
  tex.anisotropy = anisotropy;
  return tex;
}

export function makeStonePathTexture(anisotropy = 4): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#44403c';
  ctx.fillRect(0, 0, 512, 512);
  const stones = ['#78716c', '#57534e', '#8c857e', '#64748b'];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const offset = r % 2 === 1 ? 32 : 0;
      const sx = (c * 64 + offset) % 512;
      const sy = r * 64;
      ctx.fillStyle = stones[(r * 5 + c) % stones.length];
      ctx.fillRect(sx + 4, sy + 4, 54, 54);
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(sx + 4, sy + 4, 54, 6);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 12);
  tex.anisotropy = anisotropy;
  return tex;
}

export function makeRoadStripeTexture(anisotropy = 4): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle asphalt grain + tire wear tracks
  for (let i = 0; i < 1100; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.22)';
    ctx.fillRect((i * 73) % 512, (i * 139) % 512, 3, 3);
  }
  [85, 256, 427].forEach((lx) => {
    ctx.fillStyle = 'rgba(30, 41, 59, 0.45)';
    ctx.fillRect(lx - 42, 0, 84, 512);
  });

  // Crisp glowing dashed lane dividers
  ctx.fillStyle = '#f8fafc';
  [168, 344].forEach((dx) => {
    ctx.fillRect(dx - 5, 22, 10, 104);
    ctx.fillRect(dx - 5, 154, 10, 104);
    ctx.fillRect(dx - 5, 286, 10, 104);
    ctx.fillRect(dx - 5, 418, 10, 74);
  });
  // Glowing golden-cyan highway shoulders
  ctx.fillStyle = '#facc15';
  ctx.fillRect(10, 0, 12, 512);
  ctx.fillRect(490, 0, 12, 512);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 10);
  tex.anisotropy = anisotropy;
  return tex;
}

export function makeCheckerBoardTexture(
  c1: string,
  c2: string,
  repeats = 6,
  anisotropy = 4
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = c1;
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = c2;
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillRect(128, 128, 128, 128);
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.16)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 124, 124);
  ctx.strokeRect(130, 130, 124, 124);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeats, repeats);
  tex.anisotropy = anisotropy;
  return tex;
}

/** Illuminated Skyscraper Glass & Neon Window Facade Texture */
export function makeBuildingFacadeTexture(
  wallHex = '#0f172a',
  winLitHex = '#fde047',
  accentHex = '#38bdf8',
  anisotropy = 4
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = wallHex;
  ctx.fillRect(0, 0, 256, 512);

  for (let row = 0; row < 16; row++) {
    for (let col = 0; col < 6; col++) {
      const lit = (row * 7 + col * 11) % 5 !== 0;
      const isAccent = (row + col) % 7 === 0;
      ctx.fillStyle = !lit ? '#1e293b' : isAccent ? accentHex : winLitHex;
      ctx.fillRect(16 + col * 38, 14 + row * 31, 24, 18);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/** Shimmering Water Ripples Texture (scroll offset.y for flowing ocean / moat / river) */
export function makeWaterTexture(
  baseHex = '#0284c7',
  highlightHex = '#7dd3fc',
  anisotropy = 4
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 65; i++) {
    const wx = (i * 83) % 512;
    const wy = (i * 127) % 512;
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(255,255,255,0.14)' : highlightHex;
    ctx.globalAlpha = 0.16;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(wx, wy, 22 + (i % 4) * 10, 0.1 * Math.PI, 0.9 * Math.PI);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 8);
  tex.anisotropy = anisotropy;
  return tex;
}

export function makeContactShadowMesh(radius = 0.7): THREE.Mesh {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.45)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(radius * 2, radius * 2),
    new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false
    })
  );
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.03;
  return m;
}

export interface ArticulatedHero {
  group: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  head: THREE.Group;
  snapTimer?: number;
}

export function triggerHeroSnap(actor: ArticulatedHero): void {
  actor.snapTimer = 1.15;
}

export function makeRobloxFaceTexture(
  faceId: string,
  skinHex: string,
  anisotropy = 4
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = skinHex;
  ctx.fillRect(0, 0, 256, 256);

  const faceItem = getItemById(faceId);
  const faceStyle = faceItem?.style ?? faceId;
  const faceMain = faceItem?.color ?? '#0f172a';
  const faceAccent = faceItem?.accent ?? '#38bdf8';

  // Cylinder UV wraps front at x = 128 (mid-front)
  const cx = 128;
  const cy = 126;

  if (faceStyle === 'cool' || faceId === 'face-cool') {
    const lensCol = faceId === 'face-cool' ? '#0f172a' : faceMain;
    const gleamCol = faceId === 'face-cool' ? '#38bdf8' : faceAccent;
    ctx.fillStyle = lensCol;
    ctx.fillRect(cx - 56, cy - 26, 46, 26);
    ctx.fillRect(cx + 10, cy - 26, 46, 26);
    ctx.fillRect(cx - 12, cy - 20, 24, 7);
    ctx.fillStyle = gleamCol;
    ctx.fillRect(cx - 48, cy - 20, 14, 6);
    ctx.fillRect(cx + 18, cy - 20, 14, 6);
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx, cy + 20, 22, 0.15 * Math.PI, 0.78 * Math.PI);
    ctx.stroke();
  } else if (faceStyle === 'robot' || faceId === 'face-robot') {
    const eyeGlow = faceId === 'face-robot' ? '#22d3ee' : faceMain;
    const frameCol = faceId === 'face-robot' ? '#0f172a' : '#0f172a';
    ctx.fillStyle = frameCol;
    ctx.fillRect(cx - 60, cy - 30, 120, 42);
    ctx.strokeStyle = faceAccent;
    ctx.lineWidth = 3;
    ctx.strokeRect(cx - 60, cy - 30, 120, 42);
    ctx.fillStyle = eyeGlow;
    ctx.fillRect(cx - 44, cy - 16, 28, 12);
    ctx.fillRect(cx + 16, cy - 16, 28, 12);
    ctx.fillStyle = '#64748b';
    ctx.fillRect(cx - 26, cy + 26, 52, 8);
  } else if (faceStyle === 'cat') {
    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.ellipse(cx - 26, cy - 16, 8, 13, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 26, cy - 16, 8, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = faceMain;
    ctx.beginPath();
    ctx.arc(cx - 26, cy - 16, 4.5, 0, Math.PI * 2);
    ctx.arc(cx + 26, cy - 16, 4.5, 0, Math.PI * 2);
    ctx.fill();
    // Cute cat nose + w-mouth
    ctx.fillStyle = faceAccent;
    ctx.beginPath();
    ctx.moveTo(cx - 7, cy - 2);
    ctx.lineTo(cx + 7, cy - 2);
    ctx.lineTo(cx, cy + 5);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx - 10, cy + 10, 10, 0, Math.PI);
    ctx.arc(cx + 10, cy + 10, 10, 0, Math.PI);
    ctx.stroke();
    // Whiskers
    ctx.lineWidth = 3;
    [-1, 1].forEach((side) => {
      ctx.beginPath();
      ctx.moveTo(cx + side * 34, cy + 2);
      ctx.lineTo(cx + side * 62, cy - 4);
      ctx.moveTo(cx + side * 34, cy + 10);
      ctx.lineTo(cx + side * 62, cy + 12);
      ctx.stroke();
    });
  } else if (faceStyle === 'monocle') {
    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.ellipse(cx - 26, cy - 16, 8, 12, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 26, cy - 16, 8, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = faceMain;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(cx + 26, cy - 16, 19, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx + 45, cy - 12);
    ctx.lineTo(cx + 50, cy + 28);
    ctx.stroke();
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx, cy + 14, 22, 0.12 * Math.PI, 0.72 * Math.PI);
    ctx.stroke();
  } else if (faceStyle === 'star' || faceId === 'face-star') {
    ctx.fillStyle = faceId === 'face-star' ? '#f59e0b' : faceMain;
    const drawStar = (sx: number, sy: number) => {
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? 18 : 8;
        const a = (i * Math.PI) / 5 - Math.PI / 2;
        if (i === 0) ctx.moveTo(sx + Math.cos(a) * r, sy + Math.sin(a) * r);
        else ctx.lineTo(sx + Math.cos(a) * r, sy + Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
    };
    drawStar(cx - 28, cy - 14);
    drawStar(cx + 28, cy - 14);
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(cx, cy + 16, 24, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  } else if (faceStyle === 'wink' || faceId === 'face-wink') {
    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.ellipse(cx - 26, cy - 16, 9, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx - 29, cy - 21, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx + 26, cy - 12, 14, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy + 10, 28, 0.12 * Math.PI, 0.88 * Math.PI);
    ctx.stroke();
  } else if (faceStyle === 'angry' || faceId === 'face-angry') {
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 44, cy - 34);
    ctx.lineTo(cx - 12, cy - 22);
    ctx.moveTo(cx + 44, cy - 34);
    ctx.lineTo(cx + 12, cy - 22);
    ctx.stroke();
    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.arc(cx - 26, cy - 13, 9, 0, Math.PI * 2);
    ctx.arc(cx + 26, cy - 13, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(cx - 26, cy - 13, 4, 0, Math.PI * 2);
    ctx.arc(cx + 26, cy - 13, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(cx - 24, cy + 24);
    ctx.quadraticCurveTo(cx, cy + 14, cx + 24, cy + 20);
    ctx.stroke();
  } else if (faceStyle === 'ninja' || faceId === 'face-ninja') {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, cy - 2, 256, 130);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(0, cy - 4, 256, 8);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(cx - 42, cy - 24, 26, 13);
    ctx.fillRect(cx + 16, cy - 24, 26, 13);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(cx - 32, cy - 22, 10, 10);
    ctx.fillRect(cx + 22, cy - 22, 10, 10);
  } else if (faceStyle === 'laser' || faceId === 'face-laser') {
    const beamCol = faceId === 'face-laser' ? '#ff2222' : faceMain;
    const coreCol = faceId === 'face-laser' ? '#fef08a' : faceAccent;
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(cx - 56, cy - 26, 44, 20);
    ctx.fillRect(cx + 12, cy - 26, 44, 20);
    ctx.fillStyle = beamCol;
    ctx.fillRect(cx - 50, cy - 21, 32, 10);
    ctx.fillRect(cx + 18, cy - 21, 32, 10);
    ctx.fillStyle = coreCol;
    ctx.fillRect(cx - 40, cy - 18, 12, 4);
    ctx.fillRect(cx + 28, cy - 18, 12, 4);
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(cx, cy + 16, 22, 0.2 * Math.PI, 0.8 * Math.PI);
    ctx.stroke();
  } else if (faceStyle === 'cyborg' || faceId === 'face-cyborg') {
    ctx.fillStyle = '#64748b';
    ctx.fillRect(cx + 4, cy - 52, 64, 98);
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(cx + 28, cy - 16, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#22d3ee';
    ctx.beginPath();
    ctx.arc(cx + 28, cy - 16, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.ellipse(cx - 26, cy - 16, 8, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(cx, cy + 16, 22, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  } else if (faceStyle === 'diamond' || faceId === 'face-diamond') {
    const drawDiamond = (dx: number, dy: number) => {
      ctx.fillStyle = '#22d3ee';
      ctx.beginPath();
      ctx.moveTo(dx, dy - 16);
      ctx.lineTo(dx + 14, dy);
      ctx.lineTo(dx, dy + 16);
      ctx.lineTo(dx - 14, dy);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath();
      ctx.arc(dx - 3, dy - 4, 4, 0, Math.PI * 2);
      ctx.fill();
    };
    drawDiamond(cx - 27, cy - 15);
    drawDiamond(cx + 27, cy - 15);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx, cy + 10, 26, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  } else if (faceStyle === 'blush' || faceId === 'face-happy-blush') {
    ctx.fillStyle = '#f472b6';
    ctx.beginPath();
    ctx.ellipse(cx - 46, cy + 4, 13, 8, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 46, cy + 4, 13, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.ellipse(cx - 26, cy - 16, 9, 14, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 26, cy - 16, 9, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx - 29, cy - 21, 4, 0, Math.PI * 2);
    ctx.arc(cx + 23, cy - 21, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx, cy + 6, 20, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  } else if (faceStyle === 'shock' || faceId === 'face-shock') {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx - 27, cy - 16, 15, 0, Math.PI * 2);
    ctx.arc(cx + 27, cy - 16, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.arc(cx - 27, cy - 16, 6, 0, Math.PI * 2);
    ctx.arc(cx + 27, cy - 16, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx, cy + 20, 12, 16, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (faceStyle === 'heart' || faceId === 'face-heart') {
    const drawHeart = (hx: number, hy: number) => {
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.moveTo(hx, hy + 13);
      ctx.bezierCurveTo(hx - 20, hy - 2, hx - 14, hy - 18, hx, hy - 7);
      ctx.bezierCurveTo(hx + 14, hy - 18, hx + 20, hy - 2, hx, hy + 13);
      ctx.fill();
    };
    drawHeart(cx - 28, cy - 15);
    drawHeart(cx + 28, cy - 15);
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx, cy + 12, 24, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  } else if (faceStyle === 'rich' || faceId === 'face-rich') {
    ctx.fillStyle = '#16a34a';
    ctx.font = 'bold 36px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('$', cx - 28, cy - 13);
    ctx.fillText('$', cx + 28, cy - 13);
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx, cy + 10, 26, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  } else if (faceStyle === 'fire' || faceId === 'face-fire') {
    [-27, 27].forEach((ox) => {
      ctx.fillStyle = '#ea580c';
      ctx.beginPath();
      ctx.moveTo(cx + ox - 15, cy - 6);
      ctx.lineTo(cx + ox, cy - 34);
      ctx.lineTo(cx + ox + 15, cy - 6);
      ctx.arc(cx + ox, cy - 6, 15, 0, Math.PI);
      ctx.fill();
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(cx + ox, cy - 9, 7, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx, cy + 16, 22, 0.12 * Math.PI, 0.8 * Math.PI);
    ctx.stroke();
  } else if (faceStyle === 'anime' || faceId === 'face-anime') {
    const irisOuter = faceId === 'face-anime' ? '#312e81' : '#0f172a';
    const irisInner = faceId === 'face-anime' ? '#a855f7' : faceMain;
    [-27, 27].forEach((ox) => {
      ctx.fillStyle = irisOuter;
      ctx.beginPath();
      ctx.ellipse(cx + ox, cy - 15, 13, 17, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = irisInner;
      ctx.beginPath();
      ctx.ellipse(cx + ox, cy - 12, 10, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cx + ox - 4, cy - 22, 5, 0, Math.PI * 2);
      ctx.arc(cx + ox + 4, cy - 10, 2.8, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx, cy + 12, 18, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  } else {
    // Classic Roblox ":)" smiling face
    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.ellipse(cx - 26, cy - 16, 8, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx + 26, cy - 16, 8, 13, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx - 29, cy - 21, 3, 0, Math.PI * 2);
    ctx.arc(cx + 23, cy - 21, 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx, cy + 8, 28, 0.18 * Math.PI, 0.82 * Math.PI);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

/** Genuine Roblox R6/R15-style Blocky 3D Character with forward-facing head texture, beveled details, hats & gear */
export function buildRobloxAvatar(
  customConfig?: AvatarConfig,
  fallbackOverrides?: { defaultHatId?: string; defaultGearId?: string; isMage?: boolean }
): ArticulatedHero {
  const cfg = customConfig ?? getAvatarConfig();
  const skinItem = getItemById(cfg.skinId);
  const skinColor = skinItem?.color ?? '#facc15';
  const skinStyle = skinItem?.style;

  const shirtItem = getItemById(cfg.shirtId);
  const shirtColor = shirtItem?.color ?? '#2563eb';
  const shirtStyle = shirtItem?.style ?? cfg.shirtId;

  const pantsItem = getItemById(cfg.pantsId);
  const pantsColor = pantsItem?.color ?? '#1e3a8a';
  const pantsStyle = pantsItem?.style ?? cfg.pantsId;

  const hatId = cfg.hatId !== 'hat-none' ? cfg.hatId : (fallbackOverrides?.defaultHatId ?? 'hat-none');
  const hatItem = getItemById(hatId);
  const hatStyle = hatItem?.style ?? hatId;
  const hatColor = hatItem?.color ?? '#2563eb';
  const hatAccent = hatItem?.accent ?? '#facc15';

  const gearId = cfg.gearId !== 'gear-none' ? cfg.gearId : (fallbackOverrides?.defaultGearId ?? 'gear-none');
  const gearItem = getItemById(gearId);
  const gearStyle = gearItem?.style ?? gearId;
  const gearColor = gearItem?.color ?? '#2563eb';
  const gearAccent = gearItem?.accent ?? '#facc15';

  const group = new THREE.Group();
  const isMetallicSkin =
    skinStyle === 'metal' ||
    skinStyle === 'crystal' ||
    skinStyle === 'glow' ||
    cfg.skinId === 'skin-gold' ||
    cfg.skinId === 'skin-silver' ||
    cfg.skinId === 'skin-cyber' ||
    cfg.skinId === 'skin-ice' ||
    cfg.skinId === 'skin-diamond' ||
    cfg.skinId === 'skin-obsidian';
  const skinEmissiveHex =
    skinStyle === 'glow'
      ? skinColor
      : cfg.skinId === 'skin-lava'
        ? '#991b1b'
        : cfg.skinId === 'skin-cyber' || cfg.skinId === 'skin-diamond'
          ? '#0891b2'
          : cfg.skinId === 'skin-plasma'
            ? '#db2777'
            : cfg.skinId === 'skin-obsidian'
              ? '#4c1d95'
              : '#000000';
  const skinMat = new THREE.MeshStandardMaterial({
    color: skinColor,
    roughness: skinStyle === 'metal' ? 0.16 : skinStyle === 'crystal' ? 0.18 : isMetallicSkin ? 0.24 : 0.36,
    metalness:
      skinStyle === 'metal'
        ? 0.78
        : skinStyle === 'crystal'
          ? 0.52
          : isMetallicSkin
            ? 0.32
            : 0.04,
    emissive: skinEmissiveHex,
    emissiveIntensity: skinEmissiveHex !== '#000000' ? 0.24 : 0
  });

  const isShinyShirt =
    shirtStyle === 'armor' ||
    shirtStyle === 'neon' ||
    shirtStyle === 'rainbow' ||
    cfg.shirtId === 'shirt-gold' ||
    cfg.shirtId === 'shirt-ice';
  const shirtMat = new THREE.MeshStandardMaterial({
    color: shirtColor,
    roughness: isShinyShirt ? 0.24 : 0.45,
    metalness:
      shirtStyle === 'armor'
        ? 0.56
        : isShinyShirt
          ? 0.32
          : 0.08
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: shirtItem?.accent ?? pantsColor,
    roughness: 0.34,
    metalness: isShinyShirt ? 0.38 : 0.12
  });

  const isShinyPants =
    pantsStyle === 'shiny' ||
    pantsStyle === 'rainbow' ||
    cfg.pantsId === 'pants-cyber';
  const pantsMat = new THREE.MeshStandardMaterial({
    color: pantsColor,
    roughness: isShinyPants ? 0.25 : 0.52,
    metalness: pantsStyle === 'shiny' ? 0.58 : isShinyPants ? 0.3 : 0.06
  });
  const pantsAccentMat = new THREE.MeshStandardMaterial({
    color: pantsItem?.accent ?? shirtItem?.accent ?? '#f8fafc',
    roughness: 0.34,
    metalness: isShinyPants ? 0.38 : 0.1
  });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.65 });
  const soleWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 });

  const isShorts = pantsStyle === 'shorts' || cfg.pantsId === 'pants-shorts-sport' || cfg.pantsId === 'pants-shorts-red';
  const hasLegStripes =
    pantsStyle === 'stripe' ||
    cfg.pantsId === 'pants-track' ||
    cfg.pantsId === 'pants-sweats' ||
    cfg.pantsId === 'pants-cyber' ||
    cfg.pantsId === 'pants-astro';

  // Articulated Roblox R15-Style Legs with knee pad, patterns & layered sneakers (pivot at hip y = 0.74)
  const makeLeg = (x: number, sideSign: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.74, 0);
    const upperLeg = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.28, 0.37), pantsMat);
    upperLeg.position.y = -0.14;
    upperLeg.castShadow = true;

    const kneePad = new THREE.Mesh(
      new THREE.BoxGeometry(0.375, 0.09, 0.39),
      isShorts ? skinMat : pantsItem?.accent ? pantsAccentMat : trimMat
    );
    kneePad.position.y = -0.3;

    const lowerLeg = new THREE.Mesh(
      new THREE.BoxGeometry(0.35, 0.25, 0.36),
      isShorts ? skinMat : pantsMat
    );
    lowerLeg.position.y = -0.45;
    lowerLeg.castShadow = true;

    const cuff = new THREE.Mesh(
      new THREE.BoxGeometry(0.375, 0.06, 0.385),
      isShorts ? soleWhiteMat : pantsItem?.accent ? pantsAccentMat : trimMat
    );
    cuff.position.y = -0.57;

    const shoeUpper = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.12, 0.44), shoeMat);
    shoeUpper.position.set(0, -0.64, 0.03);
    shoeUpper.castShadow = true;

    const shoeToe = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.07, 0.12), soleWhiteMat);
    shoeToe.position.set(0, -0.65, 0.24);

    const shoeSole = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.055, 0.46), soleWhiteMat);
    shoeSole.position.set(0, -0.71, 0.035);

    pivot.add(upperLeg, kneePad, lowerLeg, cuff, shoeUpper, shoeToe, shoeSole);

    if (isShorts) {
      const sockRing = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.04, 0.375), pantsMat);
      sockRing.position.y = -0.53;
      pivot.add(sockRing);
    } else if (hasLegStripes) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.54, 0.16), pantsAccentMat);
      stripe.position.set(sideSign * 0.175, -0.3, 0);
      pivot.add(stripe);
    } else if (cfg.pantsId === 'pants-fire') {
      const hiVis = new THREE.Mesh(
        new THREE.BoxGeometry(0.375, 0.08, 0.385),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xeab308, emissiveIntensity: 0.35 })
      );
      hiVis.position.y = -0.48;
      pivot.add(hiVis);
    } else if (pantsStyle === 'band' || cfg.pantsId === 'pants-tiger' || cfg.pantsId === 'pants-zebra' || cfg.pantsId === 'pants-camo' || cfg.pantsId === 'pants-chef') {
      const patMat = cfg.pantsId === 'pants-camo' ? new THREE.MeshStandardMaterial({ color: 0x3f6212, roughness: 0.7 }) : pantsAccentMat;
      [-0.12, -0.24, -0.42, -0.52].forEach((py, idx) => {
        const band = new THREE.Mesh(new THREE.BoxGeometry(0.372, 0.05, 0.38), patMat);
        band.position.set(idx % 2 === 0 ? 0.005 : -0.005, py, 0);
        pivot.add(band);
      });
    } else if (pantsStyle === 'rainbow') {
      const cols = [0xef4444, 0xfacc15, 0x22c55e, 0x38bdf8, 0xa855f7];
      cols.forEach((rc, ri) => {
        const strip = new THREE.Mesh(
          new THREE.BoxGeometry(0.372, 0.08, 0.382),
          new THREE.MeshStandardMaterial({ color: rc, emissive: rc, emissiveIntensity: 0.25, roughness: 0.3 })
        );
        strip.position.y = -0.09 - ri * 0.11;
        pivot.add(strip);
      });
    }
    return pivot;
  };
  const leftLeg = makeLeg(-0.195, -1);
  const rightLeg = makeLeg(0.195, 1);

  // Articulated Roblox Torso (y = 0.74 -> 1.52) with outfit-specific sculpted clothing details
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.78, 0.42), shirtMat);
  torso.position.set(0, 1.13, 0);
  torso.castShadow = true;

  const waist = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.18, 0.38), pantsMat);
  waist.position.set(0, 0.82, 0);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.12, 12), skinMat);
  neck.position.set(0, 1.54, 0);

  const collar = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.08, 0.43), trimMat);
  collar.position.set(0, 1.49, 0);

  const isGlowingChest = shirtStyle === 'neon' || shirtStyle === 'rainbow' || shirtStyle === 'armor';
  const chestBadge = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.24, 0.05),
    new THREE.MeshStandardMaterial({
      color: shirtItem?.accent ?? '#facc15',
      emissive: isGlowingChest ? (shirtItem?.accent ?? '#38bdf8') : '#000000',
      emissiveIntensity: isGlowingChest ? 0.5 : 0,
      roughness: 0.3,
      metalness: 0.25
    })
  );
  chestBadge.position.set(0, 1.2, 0.21);

  if (shirtStyle === 'rainbow') {
    const rbCols = [0xef4444, 0xfacc15, 0x22c55e, 0x38bdf8, 0xa855f7];
    rbCols.forEach((rc, ri) => {
      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(0.79, 0.085, 0.435),
        new THREE.MeshStandardMaterial({ color: rc, emissive: rc, emissiveIntensity: 0.25, roughness: 0.3 })
      );
      strip.position.set(0, 0.92 + ri * 0.11, 0);
      group.add(strip);
    });
  } else if (shirtStyle === 'hoodie') {
    const hoodBack = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.22, 0.22), shirtMat);
    hoodBack.position.set(0, 1.5, -0.22);
    const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.2, 0.05), trimMat);
    pocket.position.set(0, 0.96, 0.215);
    [-0.1, 0.1].forEach((sx) => {
      const cord = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.24, 0.04), soleWhiteMat);
      cord.position.set(sx, 1.36, 0.22);
      group.add(cord);
    });
    group.add(hoodBack, pocket);
  } else if (shirtStyle === 'cross') {
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.795, 0.12, 0.435), trimMat);
    crossH.position.set(0, 1.16, 0);
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.77, 0.435), trimMat);
    crossV.position.set(-0.1, 1.13, 0);
    group.add(crossH, crossV);
  } else if (shirtStyle === 'stripe-v') {
    [-0.2, 0.2].forEach((sx) => {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.77, 0.435), trimMat);
      stripe.position.set(sx, 1.13, 0);
      group.add(stripe);
    });
  } else if (shirtStyle === 'stripe-h') {
    [0.9, 1.06, 1.22, 1.38].forEach((sy) => {
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.795, 0.075, 0.435), trimMat);
      band.position.set(0, sy, 0);
      group.add(band);
    });
  } else if (shirtStyle === 'suit' || shirtStyle === 'tux') {
    const shirtFront = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.54, 0.04), soleWhiteMat);
    shirtFront.position.set(0, 1.22, 0.205);
    group.add(shirtFront);
    if (shirtStyle === 'tux') {
      const bow = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.09, 0.06), shoeMat);
      bow.position.set(0, 1.43, 0.225);
      group.add(bow);
    } else {
      const tie = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.36, 0.05), trimMat);
      tie.position.set(0, 1.24, 0.222);
      group.add(tie);
    }
    chestBadge.visible = false;
  } else if (shirtStyle === 'varsity') {
    [0.96, 1.1, 1.24, 1.38].forEach((by) => {
      const snap = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.03, 8), trimMat);
      snap.rotation.x = Math.PI / 2;
      snap.position.set(0, by, 0.22);
      group.add(snap);
    });
    const patch = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, 0.04), trimMat);
    patch.position.set(-0.2, 1.28, 0.215);
    group.add(patch);
    chestBadge.visible = false;
  } else if (cfg.shirtId === 'shirt-fire' || cfg.shirtId === 'shirt-police') {
    if (cfg.shirtId === 'shirt-fire') {
      [0.94, 1.28].forEach((ry) => {
        const stripe = new THREE.Mesh(
          new THREE.BoxGeometry(0.8, 0.085, 0.44),
          new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xeab308, emissiveIntensity: 0.4 })
        );
        stripe.position.set(0, ry, 0);
        group.add(stripe);
      });
    } else {
      const star = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.08, 0),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.85, roughness: 0.18 })
      );
      star.position.set(-0.21, 1.28, 0.225);
      group.add(star);
    }
  } else if (cfg.shirtId === 'shirt-chef' || cfg.shirtId === 'shirt-doctor') {
    const line = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.66, 0.04), trimMat);
    line.position.set(0, 1.15, 0.215);
    group.add(line);
    if (cfg.shirtId === 'shirt-doctor') {
      const medH = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.04), new THREE.MeshStandardMaterial({ color: 0xef4444 }));
      medH.position.set(0.2, 1.28, 0.225);
      const medV = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 0.04), new THREE.MeshStandardMaterial({ color: 0xef4444 }));
      medV.position.set(0.2, 1.28, 0.225);
      group.add(medH, medV);
      chestBadge.visible = false;
    }
  } else if (shirtStyle === 'sash') {
    const sash = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.13, 0.44), trimMat);
    sash.position.set(0, 1.16, 0);
    sash.rotation.z = 0.62;
    group.add(sash);
    if (cfg.shirtId === 'shirt-vampire') {
      const highCollar = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.26, 0.08), trimMat);
      highCollar.position.set(0, 1.62, -0.22);
      group.add(highCollar);
    }
  } else if (shirtStyle === 'armor') {
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.48, 0.48), trimMat);
    plate.position.set(0, 1.22, 0);
    group.add(plate);
  } else if (shirtStyle === 'neon') {
    const core = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.12, 0.44),
      new THREE.MeshStandardMaterial({ color: shirtItem?.accent ?? '#22d3ee', emissive: shirtItem?.accent ?? '#22d3ee', emissiveIntensity: 0.7 })
    );
    core.position.set(0, 1.14, 0);
    group.add(core);
  } else if (cfg.shirtId === 'shirt-camo') {
    const camoDark = new THREE.MeshStandardMaterial({ color: 0x365314, roughness: 0.7 });
    const camoBrown = new THREE.MeshStandardMaterial({ color: 0x713f12, roughness: 0.75 });
    const p1 = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.44), camoDark);
    p1.position.set(-0.2, 1.25, 0);
    const p2 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.44), camoBrown);
    p2.position.set(0.18, 1.0, 0);
    group.add(p1, p2);
  }

  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.81, 0.1, 0.44), shoeMat);
  belt.position.set(0, 0.79, 0);

  const buckle = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.11, 0.06),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.8, roughness: 0.2 })
  );
  buckle.position.set(0, 0.79, 0.22);

  // Articulated Roblox R15 Arms with outfit-specific sleeves & hand gear (pivot at shoulder y = 1.44)
  const makeArm = (x: number, withGearItem: boolean) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 1.44, 0);
    const isSleeveless = cfg.shirtId === 'shirt-basket';
    const sleeveUseMat = shirtStyle === 'varsity' ? trimMat : isSleeveless ? skinMat : shirtMat;
    const shoulder = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.14, 0.37), trimMat);
    shoulder.position.y = -0.02;
    const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.24, 0.34), sleeveUseMat);
    sleeve.position.y = -0.18;
    sleeve.castShadow = true;
    const elbowJoint = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.32, 10), isSleeveless ? skinMat : trimMat);
    elbowJoint.rotation.z = Math.PI / 2;
    elbowJoint.position.y = -0.32;
    const forearm = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.18, 0.32), skinMat);
    forearm.position.y = -0.42;
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.22, 0.31), skinMat);
    hand.position.y = -0.58;
    hand.castShadow = true;
    pivot.add(shoulder, sleeve, elbowJoint, forearm, hand);

    if (withGearItem && gearStyle === 'can') {
      const canMat = new THREE.MeshStandardMaterial({ color: gearColor, metalness: 0.55, roughness: 0.25 });
      const can = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, 0.28, 14), canMat);
      can.position.set(0.05, -0.66, 0.16);
      const handle = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.025, 8, 12, Math.PI), canMat);
      handle.rotation.y = Math.PI / 2;
      handle.position.set(0.05, -0.62, -0.02);
      const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.055, 0.28, 8), canMat);
      spout.rotation.x = Math.PI / 3;
      spout.position.set(0.05, -0.58, 0.35);
      const rose = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.035, 0.05, 10), new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.6 }));
      rose.rotation.x = Math.PI / 3;
      rose.position.set(0.05, -0.51, 0.48);
      pivot.add(can, handle, spout, rose);
    } else if (withGearItem && gearStyle === 'soccerball') {
      const ball = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.21, 1),
        new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 })
      );
      ball.position.set(0.06, -0.68, 0.14);
      const patch = new THREE.Mesh(new THREE.IcosahedronGeometry(0.12, 0), shoeMat);
      patch.position.set(0.06, -0.68, 0.24);
      pivot.add(ball, patch);
    } else if (withGearItem && gearStyle === 'wand') {
      const stick = new THREE.Mesh(
        new THREE.CylinderGeometry(0.035, 0.04, 0.72, 10),
        new THREE.MeshStandardMaterial({ color: gearColor, roughness: 0.3 })
      );
      stick.rotation.x = Math.PI / 2.6;
      stick.position.set(0, -0.55, 0.34);
      const starTip = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.12, 0),
        new THREE.MeshStandardMaterial({ color: gearAccent, emissive: gearAccent, emissiveIntensity: 1.4 })
      );
      starTip.position.set(0, -0.44, 0.68);
      pivot.add(stick, starTip);
    } else if (withGearItem && gearStyle === 'trophy') {
      const goldMat = new THREE.MeshStandardMaterial({ color: gearColor, metalness: 0.85, roughness: 0.16 });
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.16), shoeMat);
      base.position.set(0, -0.58, 0.24);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.14, 10), goldMat);
      stem.position.set(0, -0.48, 0.24);
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.07, 0.22, 14), goldMat);
      cup.position.set(0, -0.34, 0.24);
      pivot.add(base, stem, cup);
    } else if (withGearItem && gearStyle === 'pick') {
      const woodMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85 });
      const diamondMat = new THREE.MeshStandardMaterial({ color: gearColor, emissive: gearColor, emissiveIntensity: 0.25, metalness: 0.75, roughness: 0.18 });
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.96), woodMat);
      handle.position.set(0, -0.62, 0.4);
      const headMid = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.13, 0.16), diamondMat);
      headMid.position.set(0, -0.62, 0.84);
      const bladeL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.09, 0.12), diamondMat);
      bladeL.position.set(-0.2, -0.62, 0.78);
      bladeL.rotation.y = 0.25;
      const bladeR = bladeL.clone();
      bladeR.position.x = 0.2;
      bladeR.rotation.y = -0.25;
      pivot.add(handle, headMid, bladeL, bladeR);
    } else if (withGearItem && gearStyle === 'sword') {
      const hiltMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.25 });
      const guardMat = new THREE.MeshStandardMaterial({ color: gearAccent, metalness: 0.8, roughness: 0.2 });
      const bladeMat = new THREE.MeshStandardMaterial({
        color: gearColor,
        emissive: gearColor,
        emissiveIntensity: 0.85,
        metalness: 0.65,
        roughness: 0.12
      });
      const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.24, 10), hiltMat);
      hilt.rotation.x = Math.PI / 2;
      hilt.position.set(0, -0.62, 0.16);
      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.07), guardMat);
      guard.position.set(0, -0.62, 0.28);
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.88), bladeMat);
      blade.position.set(0, -0.62, 0.74);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.22, 4), bladeMat);
      tip.rotation.x = Math.PI / 2;
      tip.rotation.z = Math.PI / 4;
      tip.position.set(0, -0.62, 1.28);
      pivot.add(hilt, guard, blade, tip);
    } else if (withGearItem && gearStyle === 'moneybag') {
      const bagMat = new THREE.MeshStandardMaterial({ color: gearColor, roughness: 0.65 });
      const tieMat = new THREE.MeshStandardMaterial({ color: gearAccent, metalness: 0.7, roughness: 0.25 });
      const sack = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 12), bagMat);
      sack.scale.set(1, 1.15, 0.95);
      sack.position.set(0.04, -0.78, 0.12);
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.08, 12), tieMat);
      collar.position.set(0.04, -0.58, 0.12);
      const top = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.14, 10), bagMat);
      top.rotation.x = Math.PI;
      top.position.set(0.04, -0.51, 0.12);
      pivot.add(sack, collar, top);
    } else if (withGearItem && gearStyle === 'firestaff') {
      const staffDark = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.7 });
      const goldTrim = new THREE.MeshStandardMaterial({ color: gearAccent, metalness: 0.8, roughness: 0.2 });
      const fireMat = new THREE.MeshStandardMaterial({ color: gearColor, emissive: gearColor, emissiveIntensity: 1.4, roughness: 0.15 });
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 1.45, 10), staffDark);
      shaft.rotation.x = Math.PI / 6;
      shaft.position.set(0.04, -0.35, 0.34);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.03, 8, 14), goldTrim);
      ring.position.set(0.04, 0.28, 0.68);
      const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 1), fireMat);
      orb.position.set(0.04, 0.28, 0.68);
      pivot.add(shaft, ring, orb);
    } else if (withGearItem && fallbackOverrides?.isMage) {
      const staffWood = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.75 });
      const orbGold = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.7, roughness: 0.2 });
      const crystalMat = new THREE.MeshStandardMaterial({ color: 0xa855f7, emissive: 0x7c3aed, emissiveIntensity: 1.4, roughness: 0.15 });
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 1.35, 10), staffWood);
      shaft.rotation.x = Math.PI / 6;
      shaft.position.set(0.04, -0.35, 0.32);
      const cradle = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.025, 8, 14), orbGold);
      cradle.position.set(0.04, 0.24, 0.65);
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), crystalMat);
      gem.position.set(0.04, 0.24, 0.65);
      pivot.add(shaft, cradle, gem);
    }
    return pivot;
  };
  const leftArm = makeArm(-0.57, false);
  const rightArm = makeArm(0.57, true);

  // Iconic Rounded Roblox Cylinder Head — rotated Math.PI so canvas center (u=0.5) faces +Z forward!
  const head = new THREE.Group();
  head.position.set(0, 1.8, 0);
  const faceTex = makeRobloxFaceTexture(cfg.faceId, skinColor);
  const headSideMat = new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.34, metalness: 0.04 });
  const headCyl = new THREE.Mesh(
    new THREE.CylinderGeometry(0.285, 0.285, 0.42, 24),
    [headSideMat, skinMat, skinMat]
  );
  headCyl.rotation.y = Math.PI;
  headCyl.castShadow = true;

  const capTop = new THREE.Mesh(new THREE.SphereGeometry(0.285, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.42), skinMat);
  capTop.position.y = 0.09;
  capTop.scale.y = 0.46;
  const capBot = new THREE.Mesh(new THREE.SphereGeometry(0.285, 20, 8, 0, Math.PI * 2, Math.PI * 0.58, Math.PI * 0.42), skinMat);
  capBot.position.y = -0.09;
  capBot.scale.y = 0.42;
  const stud = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.065, 16), skinMat);
  stud.position.y = 0.245;
  head.add(headCyl, capTop, capBot, stud);

  // Equippable 3D Hats (style & color/accent driven so all 210 hats render distinctly)
  if (hatStyle === 'straw' || hatStyle === 'sombrero') {
    const isSombrero = hatStyle === 'sombrero';
    const strawMat = new THREE.MeshStandardMaterial({ color: hatColor, roughness: 0.75 });
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(isSombrero ? 0.68 : 0.56, isSombrero ? 0.64 : 0.58, 0.06, 22), strawMat);
    brim.position.y = 0.21;
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(isSombrero ? 0.24 : 0.29, 0.33, isSombrero ? 0.34 : 0.25, 18), strawMat);
    crown.position.y = isSombrero ? 0.38 : 0.34;
    const ribbon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.335, 0.335, isSombrero ? 0.09 : 0.065, 18),
      new THREE.MeshStandardMaterial({ color: hatAccent, roughness: 0.45 })
    );
    ribbon.position.y = 0.26;
    head.add(brim, crown, ribbon);
  } else if (hatStyle === 'ninja') {
    const bandMat = new THREE.MeshStandardMaterial({ color: hatColor, roughness: 0.5 });
    const plateMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.8, roughness: 0.2 });
    const tailMat = new THREE.MeshStandardMaterial({ color: hatAccent, roughness: 0.45 });
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.12, 20), bandMat);
    band.position.y = 0.13;
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.1, 0.06), plateMat);
    plate.position.set(0, 0.13, 0.29);
    const tailL = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.26, 0.03), tailMat);
    tailL.position.set(-0.08, 0.05, -0.32);
    tailL.rotation.z = -0.3;
    tailL.rotation.x = 0.25;
    const tailR = tailL.clone();
    tailR.position.x = 0.08;
    tailR.rotation.z = 0.3;
    head.add(band, plate, tailL, tailR);
  } else if (hatStyle === 'cap' || hatStyle === 'propeller') {
    const capMat = new THREE.MeshStandardMaterial({ color: hatColor, roughness: 0.4 });
    const badgeMat = new THREE.MeshStandardMaterial({ color: hatAccent, roughness: 0.3 });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.315, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), capMat);
    dome.position.y = 0.14;
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.055, 0.34), capMat);
    visor.position.set(0, 0.16, 0.27);
    visor.rotation.x = 0.08;
    const badge = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.04), badgeMat);
    badge.position.set(0, 0.27, 0.29);
    head.add(dome, visor, badge);
    if (hatStyle === 'propeller') {
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.14, 8), shoeMat);
      stem.position.y = 0.48;
      const blade = new THREE.Mesh(
        new THREE.BoxGeometry(0.56, 0.025, 0.09),
        new THREE.MeshStandardMaterial({ color: hatAccent, emissive: hatAccent, emissiveIntensity: 0.35 })
      );
      blade.position.y = 0.55;
      blade.rotation.y = 0.45;
      const blade2 = blade.clone();
      blade2.rotation.y = 0.45 + Math.PI / 2;
      head.add(stem, blade, blade2);
    }
  } else if (hatStyle === 'beanie') {
    const knitMat = new THREE.MeshStandardMaterial({ color: hatColor, roughness: 0.8 });
    const cuffMat = new THREE.MeshStandardMaterial({ color: hatAccent, roughness: 0.82 });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.315, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), knitMat);
    dome.position.y = 0.14;
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.325, 0.325, 0.1, 18), cuffMat);
    cuff.position.y = 0.16;
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 10), cuffMat);
    pom.position.y = 0.47;
    head.add(dome, cuff, pom);
  } else if (hatStyle === 'chef') {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.305, 0.305, 0.16, 18), soleWhiteMat);
    band.position.y = 0.21;
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.34, 18, 12), soleWhiteMat);
    puff.scale.set(1, 0.85, 1);
    puff.position.y = 0.39;
    head.add(band, puff);
  } else if (hatStyle === 'police') {
    const navy = new THREE.MeshStandardMaterial({ color: hatColor, roughness: 0.4 });
    const goldMat = new THREE.MeshStandardMaterial({ color: hatAccent, metalness: 0.8, roughness: 0.2 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.31, 0.12, 18), navy);
    base.position.y = 0.18;
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.31, 0.14, 18), navy);
    top.position.y = 0.29;
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.04, 0.28), shoeMat);
    visor.position.set(0, 0.15, 0.26);
    visor.rotation.x = 0.14;
    const badge = new THREE.Mesh(new THREE.OctahedronGeometry(0.065, 0), goldMat);
    badge.position.set(0, 0.28, 0.35);
    head.add(base, top, visor, badge);
  } else if (hatStyle === 'fire') {
    const redMat = new THREE.MeshStandardMaterial({ color: hatColor, roughness: 0.28, metalness: 0.2 });
    const goldMat = new THREE.MeshStandardMaterial({ color: hatAccent, metalness: 0.75, roughness: 0.22 });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.335, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), redMat);
    dome.position.y = 0.14;
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.05, 18), redMat);
    brim.position.set(0, 0.16, -0.05);
    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.05), goldMat);
    shield.position.set(0, 0.29, 0.32);
    head.add(dome, brim, shield);
  } else if (hatStyle === 'tophat') {
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.05, 22), shoeMat);
    brim.position.y = 0.2;
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.28, 0.42, 20), shoeMat);
    cyl.position.y = 0.42;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.295, 0.295, 0.075, 20), new THREE.MeshStandardMaterial({ color: hatAccent, roughness: 0.4 }));
    band.position.y = 0.26;
    head.add(brim, cyl, band);
  } else if (hatStyle === 'helmet') {
    const helMat = new THREE.MeshStandardMaterial({ color: hatColor, metalness: 0.35, roughness: 0.25 });
    const hel = new THREE.Mesh(new THREE.SphereGeometry(0.34, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), helMat);
    hel.position.y = 0.15;
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 0.64), helMat);
    ridge.position.y = 0.41;
    const lamp = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085, 0.095, 0.09, 12),
      new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfde047, emissiveIntensity: 1.6 })
    );
    lamp.rotation.x = Math.PI / 2;
    lamp.position.set(0, 0.27, 0.33);
    head.add(hel, ridge, lamp);
  } else if (hatStyle === 'pirate') {
    const hatMat = new THREE.MeshStandardMaterial({ color: hatColor, roughness: 0.65 });
    const goldMat = new THREE.MeshStandardMaterial({ color: hatAccent, metalness: 0.75, roughness: 0.2 });
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.5, 0.08, 3), hatMat);
    brim.position.y = 0.22;
    brim.rotation.y = Math.PI / 3;
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.24, 14), hatMat);
    crown.position.y = 0.33;
    const trim = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.06, 14), goldMat);
    trim.position.y = 0.25;
    const skull = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.05), soleWhiteMat);
    skull.position.set(0, 0.34, 0.3);
    head.add(brim, crown, trim, skull);
  } else if (hatStyle === 'wizard') {
    const wizMat = new THREE.MeshStandardMaterial({ color: hatColor, roughness: 0.45 });
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.56, 0.06, 20), wizMat);
    brim.position.y = 0.21;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.33, 0.76, 16), wizMat);
    cone.position.set(0, 0.58, -0.04);
    cone.rotation.x = -0.1;
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.33, 0.075, 16),
      new THREE.MeshStandardMaterial({ color: hatAccent, metalness: 0.7, roughness: 0.22 })
    );
    band.position.y = 0.26;
    const starBuckle = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.07, 0),
      new THREE.MeshStandardMaterial({ color: hatAccent, emissive: hatAccent, emissiveIntensity: 1.0 })
    );
    starBuckle.position.set(0, 0.27, 0.33);
    head.add(brim, cone, band, starBuckle);
  } else if (hatStyle === 'cat' || hatStyle === 'bunny') {
    const isBunny = hatStyle === 'bunny';
    const earMat = new THREE.MeshStandardMaterial({ color: hatColor, roughness: 0.45 });
    const innerMat = new THREE.MeshStandardMaterial({ color: hatAccent, roughness: 0.5 });
    const arc = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.04, 8, 18, Math.PI), earMat);
    arc.position.y = 0.12;
    [-0.17, 0.17].forEach((ex, idx) => {
      if (isBunny) {
        const ear = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.42, 0.06), earMat);
        ear.position.set(ex, 0.44, 0);
        ear.rotation.z = idx === 0 ? 0.14 : -0.14;
        const inn = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.28, 0.07), innerMat);
        inn.position.set(ex, 0.43, 0.01);
        inn.rotation.z = idx === 0 ? 0.14 : -0.14;
        head.add(ear, inn);
      } else {
        const ear = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.24, 4), earMat);
        ear.position.set(ex, 0.36, 0);
        ear.rotation.z = idx === 0 ? 0.25 : -0.25;
        const inn = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.14, 4), innerMat);
        inn.position.set(ex, 0.35, 0.04);
        inn.rotation.z = idx === 0 ? 0.25 : -0.25;
        head.add(ear, inn);
      }
    });
    head.add(arc);
  } else if (hatStyle === 'horns') {
    const hornMat = new THREE.MeshStandardMaterial({ color: hatColor, emissive: hatAccent, emissiveIntensity: 0.28, roughness: 0.28 });
    [-1, 1].forEach((side) => {
      const h1 = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.38, 10), hornMat);
      h1.position.set(side * 0.24, 0.38, 0.02);
      h1.rotation.z = -side * 0.42;
      h1.rotation.x = -0.28;
      head.add(h1);
    });
  } else if (hatStyle === 'antlers') {
    const antMat = new THREE.MeshStandardMaterial({ color: hatColor, emissive: hatColor, emissiveIntensity: 0.3, roughness: 0.22, metalness: 0.45 });
    const tipMat = new THREE.MeshStandardMaterial({ color: hatAccent, emissive: hatAccent, emissiveIntensity: 0.7 });
    [-1, 1].forEach((side) => {
      const stem = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.44, 0.065), antMat);
      stem.position.set(side * 0.24, 0.4, 0);
      stem.rotation.z = -side * 0.35;
      const branch = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.25, 0.05), antMat);
      branch.position.set(side * 0.38, 0.46, 0.04);
      branch.rotation.z = -side * 0.85;
      const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.06, 0), tipMat);
      orb.position.set(side * 0.34, 0.62, 0);
      head.add(stem, branch, orb);
    });
  } else if (hatStyle === 'halo') {
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.28, 0.045, 10, 24),
      new THREE.MeshStandardMaterial({ color: hatColor, emissive: hatAccent, emissiveIntensity: 1.3, metalness: 0.6 })
    );
    halo.rotation.x = Math.PI / 2;
    halo.position.y = 0.44;
    head.add(halo);
  } else if (hatStyle === 'phones') {
    const bandMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.3 });
    const cupMat = new THREE.MeshStandardMaterial({ color: hatColor, emissive: hatColor, emissiveIntensity: 0.65 });
    const arc = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.052, 10, 20, Math.PI), bandMat);
    arc.position.y = 0.09;
    const cupL = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.09, 14), bandMat);
    cupL.rotation.z = Math.PI / 2;
    cupL.position.set(-0.32, 0.02, 0);
    const glowL = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.1, 14), cupMat);
    glowL.rotation.z = Math.PI / 2;
    glowL.position.set(-0.33, 0.02, 0);
    const cupR = cupL.clone();
    cupR.position.x = 0.32;
    const glowR = glowL.clone();
    glowR.position.x = 0.33;
    head.add(arc, cupL, glowL, cupR, glowR);
  } else if (hatStyle === 'viking') {
    const steelMat = new THREE.MeshStandardMaterial({ color: hatColor, metalness: 0.72, roughness: 0.26 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.75, roughness: 0.22 });
    const hornMat = new THREE.MeshStandardMaterial({ color: hatAccent, roughness: 0.45 });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.33, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), steelMat);
    dome.position.y = 0.14;
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.335, 0.335, 0.075, 18), goldMat);
    rim.position.y = 0.16;
    [-1, 1].forEach((side) => {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.34, 10), hornMat);
      horn.position.set(side * 0.36, 0.32, 0);
      horn.rotation.z = -side * 0.85;
      head.add(horn);
    });
    head.add(dome, rim);
  } else if (hatStyle === 'knight') {
    const steelMat = new THREE.MeshStandardMaterial({ color: hatColor, metalness: 0.8, roughness: 0.24 });
    const plumeMat = new THREE.MeshStandardMaterial({ color: hatAccent, roughness: 0.5 });
    const helm = new THREE.Mesh(new THREE.CylinderGeometry(0.325, 0.33, 0.44, 18), steelMat);
    helm.position.y = 0.12;
    const slit = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.07, 0.08), shoeMat);
    slit.position.set(0, 0.08, 0.3);
    const crest = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.22, 0.48), plumeMat);
    crest.position.set(0, 0.42, -0.04);
    head.add(helm, slit, crest);
  } else if (hatStyle === 'astro') {
    const suitMat = new THREE.MeshStandardMaterial({ color: hatColor, roughness: 0.28, metalness: 0.12 });
    const glassMat = new THREE.MeshPhysicalMaterial({ color: hatAccent, emissive: hatAccent, emissiveIntensity: 0.35, metalness: 0.75, roughness: 0.08, clearcoat: 1.0 });
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.41, 20, 14), suitMat);
    shell.position.y = 0.04;
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.3, 0.26), glassMat);
    visor.position.set(0, 0.04, 0.26);
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.24, 8), trimMat);
    ant.position.set(0.32, 0.34, -0.1);
    head.add(shell, visor, ant);
  } else if (hatStyle === 'cyber') {
    const frameMat = new THREE.MeshStandardMaterial({ color: hatColor, metalness: 0.8, roughness: 0.2 });
    const neonMat = new THREE.MeshStandardMaterial({ color: hatAccent, emissive: hatAccent, emissiveIntensity: 1.3, roughness: 0.1 });
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.16, 0.22), neonMat);
    visor.position.set(0, 0.05, 0.23);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.14, 18), frameMat);
    band.position.y = 0.05;
    const crest = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.18, 0.42), neonMat);
    crest.position.set(0, 0.32, 0);
    head.add(band, visor, crest);
  } else if (hatStyle === 'crown') {
    const crownMat = new THREE.MeshStandardMaterial({ color: hatColor, metalness: 0.82, roughness: 0.18 });
    const gemMat = new THREE.MeshStandardMaterial({ color: hatAccent, emissive: hatAccent, emissiveIntensity: 0.65 });
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.29, 0.17, 18), crownMat);
    band.position.y = 0.26;
    head.add(band);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.18, 6), crownMat);
      tip.position.set(Math.sin(a) * 0.25, 0.41, Math.cos(a) * 0.25);
      head.add(tip);
    }
    const jewel = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), gemMat);
    jewel.position.set(0, 0.27, 0.31);
    head.add(jewel);
  } else if (hatStyle === 'samurai') {
    const redLacquer = new THREE.MeshStandardMaterial({ color: hatColor, metalness: 0.45, roughness: 0.25 });
    const goldMat = new THREE.MeshStandardMaterial({ color: hatAccent, metalness: 0.85, roughness: 0.18 });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.34, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), redLacquer);
    dome.position.y = 0.14;
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.46, 0.16, 18, 1, false, Math.PI * 0.3, Math.PI * 1.4), redLacquer);
    skirt.position.set(0, 0.12, -0.02);
    const hornL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.28, 0.04), goldMat);
    hornL.position.set(-0.14, 0.34, 0.28);
    hornL.rotation.z = 0.45;
    const hornR = hornL.clone();
    hornR.position.x = 0.14;
    hornR.rotation.z = -0.45;
    head.add(dome, skirt, hornL, hornR);
  } else if (hatStyle === 'diamond-crown') {
    const platMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.9, roughness: 0.12 });
    const diaMat = new THREE.MeshStandardMaterial({ color: hatColor, emissive: hatColor, emissiveIntensity: 0.8, metalness: 0.5, roughness: 0.1 });
    const ameMat = new THREE.MeshStandardMaterial({ color: hatAccent, emissive: hatAccent, emissiveIntensity: 0.85, roughness: 0.12 });
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.3, 0.18, 18), platMat);
    band.position.y = 0.26;
    head.add(band);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.062, i % 2 === 0 ? 0.24 : 0.16, 4), i % 2 === 0 ? diaMat : platMat);
      spike.position.set(Math.sin(a) * 0.26, i % 2 === 0 ? 0.44 : 0.4, Math.cos(a) * 0.26);
      head.add(spike);
    }
    const centerGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), ameMat);
    centerGem.position.set(0, 0.28, 0.32);
    head.add(centerGem);
  }

  // Equippable 3D Back Gear (style & color/accent driven so all 190 gear items render distinctly)
  if (gearStyle === 'pack') {
    const packMat = new THREE.MeshStandardMaterial({ color: gearColor, roughness: 0.42 });
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.62, 0.25), packMat);
    pack.position.set(0, 1.13, -0.32);
    const pocket = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.28, 0.08),
      new THREE.MeshStandardMaterial({ color: gearAccent, roughness: 0.45 })
    );
    pocket.position.set(0, 0.98, -0.45);
    group.add(pack, pocket);
  } else if (gearStyle === 'guitar') {
    const bodyMat = new THREE.MeshStandardMaterial({ color: gearColor, roughness: 0.24, metalness: 0.35 });
    const neckMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.5 });
    const trimG = new THREE.MeshStandardMaterial({ color: gearAccent, metalness: 0.75, roughness: 0.2 });
    const gGroup = new THREE.Group();
    const gBody = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.52, 0.1), bodyMat);
    const gPickguard = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, 0.115), trimG);
    gPickguard.position.set(0.04, -0.02, 0.01);
    const gNeck = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.68, 0.06), neckMat);
    gNeck.position.set(0, 0.56, 0);
    const gHead = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.07), bodyMat);
    gHead.position.set(0.03, 0.95, 0);
    gGroup.add(gBody, gPickguard, gNeck, gHead);
    gGroup.position.set(0, 1.08, -0.29);
    gGroup.rotation.z = -0.58;
    group.add(gGroup);
  } else if (gearStyle === 'chest') {
    const wood = new THREE.MeshStandardMaterial({ color: gearColor, roughness: 0.72 });
    const goldMat = new THREE.MeshStandardMaterial({ color: gearAccent, metalness: 0.85, roughness: 0.2 });
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.44, 0.34), wood);
    box.position.set(0, 1.13, -0.36);
    const bandL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.46, 0.36), goldMat);
    bandL.position.set(-0.2, 1.13, -0.36);
    const bandR = bandL.clone();
    bandR.position.x = 0.2;
    const lock = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.06), goldMat);
    lock.position.set(0, 1.16, -0.53);
    group.add(box, bandL, bandR, lock);
  } else if (gearStyle === 'shield') {
    const shieldMat = new THREE.MeshStandardMaterial({
      color: gearColor,
      metalness: 0.58,
      roughness: 0.26
    });
    const trimCol = new THREE.MeshStandardMaterial({
      color: gearAccent,
      metalness: 0.75,
      roughness: 0.2
    });
    const shieldBody = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.08, 16), shieldMat);
    shieldBody.rotation.x = Math.PI / 2;
    shieldBody.position.set(0, 1.14, -0.27);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.045, 8, 20), trimCol);
    rim.position.set(0, 1.14, -0.3);
    const boss = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), trimCol);
    boss.position.set(0, 1.14, -0.32);
    group.add(shieldBody, rim, boss);
  } else if (gearStyle === 'cape') {
    const cape = new THREE.Mesh(
      new THREE.BoxGeometry(0.76, 0.96, 0.06),
      new THREE.MeshStandardMaterial({ color: gearColor, roughness: 0.55 })
    );
    cape.position.set(0, 0.98, -0.27);
    cape.rotation.x = 0.16;
    const claspL = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.06, 0.05, 10),
      new THREE.MeshStandardMaterial({ color: gearAccent, metalness: 0.8, roughness: 0.2 })
    );
    claspL.rotation.x = Math.PI / 2;
    claspL.position.set(-0.28, 1.43, -0.22);
    const claspR = claspL.clone();
    claspR.position.x = 0.28;
    group.add(cape, claspL, claspR);
  } else if (gearStyle === 'rainbow-cape') {
    const colors = [0xef4444, 0xf97316, 0xfacc15, 0x22c55e, 0x38bdf8, 0xa855f7];
    colors.forEach((col, i) => {
      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(0.13, 0.98, 0.06),
        new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.35, roughness: 0.35 })
      );
      strip.position.set(-0.325 + i * 0.13, 0.98, -0.28);
      strip.rotation.x = 0.16;
      group.add(strip);
    });
  } else if (gearStyle === 'katana') {
    const scabbardMat = new THREE.MeshStandardMaterial({ color: gearColor, roughness: 0.35, metalness: 0.5 });
    const hiltRed = new THREE.MeshStandardMaterial({ color: gearAccent, roughness: 0.4 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.8, roughness: 0.2 });
    [-1, 1].forEach((side) => {
      const kGroup = new THREE.Group();
      const sheath = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.28, 0.06), scabbardMat);
      const guard = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.03, 10), goldMat);
      guard.position.y = 0.65;
      const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.26, 8), hiltRed);
      hilt.position.y = 0.78;
      kGroup.add(sheath, guard, hilt);
      kGroup.position.set(0, 1.15, -0.28);
      kGroup.rotation.z = side * 0.55;
      group.add(kGroup);
    });
  } else if (gearStyle === 'wings') {
    const featherMat = new THREE.MeshStandardMaterial({ color: gearColor, emissive: gearAccent, emissiveIntensity: 0.25, roughness: 0.35 });
    [-1, 1].forEach((side) => {
      const wg = new THREE.Group();
      const upper = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.38, 0.07), featherMat);
      upper.position.set(side * 0.45, 1.32, -0.25);
      upper.rotation.z = side * 0.32;
      const lower = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.28, 0.06), featherMat);
      lower.position.set(side * 0.36, 1.02, -0.24);
      lower.rotation.z = side * 0.14;
      wg.add(upper, lower);
      wg.rotation.y = side * -0.25;
      group.add(wg);
    });
  } else if (gearStyle === 'dragonwings') {
    const wingMat = new THREE.MeshStandardMaterial({
      color: gearColor,
      emissive: gearColor,
      emissiveIntensity: 0.28,
      roughness: 0.42
    });
    const boneMat = new THREE.MeshStandardMaterial({
      color: gearAccent,
      emissive: gearAccent,
      emissiveIntensity: 0.3,
      metalness: 0.65,
      roughness: 0.25
    });
    [-1, 1].forEach((side) => {
      const wg = new THREE.Group();
      const membrane = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.48, 0.06), wingMat);
      membrane.position.set(side * 0.52, 1.28, -0.26);
      membrane.rotation.z = side * 0.36;
      const spar = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.07, 0.08), boneMat);
      spar.position.set(side * 0.54, 1.48, -0.26);
      spar.rotation.z = side * 0.36;
      wg.add(membrane, spar);
      wg.rotation.y = side * -0.28;
      group.add(wg);
    });
  } else if (gearStyle === 'jetpack') {
    const metal = new THREE.MeshStandardMaterial({
      color: gearColor,
      metalness: 0.68,
      roughness: 0.2,
      emissive: gearColor,
      emissiveIntensity: 0.22
    });
    const darkMetal = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.8, roughness: 0.25 });
    const flame = new THREE.MeshStandardMaterial({
      color: gearAccent,
      emissive: gearAccent,
      emissiveIntensity: 1.6
    });
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.42, 0.12), darkMetal);
    plate.position.set(0, 1.15, -0.24);
    group.add(plate);
    [-0.18, 0.18].forEach((tx) => {
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.58, 14), metal);
      tank.position.set(tx, 1.13, -0.32);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.125, 12, 8), darkMetal);
      cap.position.set(tx, 1.42, -0.32);
      const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.1, 10), darkMetal);
      nozzle.position.set(tx, 0.82, -0.32);
      const jet = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.26, 10), flame);
      jet.rotation.x = Math.PI;
      jet.position.set(tx, 0.68, -0.32);
      group.add(tank, cap, nozzle, jet);
    });
  }

  group.add(leftLeg, rightLeg, torso, waist, neck, collar, chestBadge, belt, buckle, leftArm, rightArm, head, makeContactShadowMesh(0.6));
  if (!customConfig) {
    const localRole = getServerRole();
    if (localRole === 'owner' || localRole === 'admin' || localRole === 'helper') {
      group.add(makeRankBadgeSprite(localRole, 4));
    }
  }
  return { group, leftLeg, rightLeg, leftArm, rightArm, head };
}

export function buildGardenerActor(): ArticulatedHero {
  return buildRobloxAvatar(undefined, { defaultHatId: 'hat-straw', defaultGearId: 'gear-can' });
}

export function buildMinerActor(): ArticulatedHero {
  return buildRobloxAvatar(undefined, { defaultHatId: 'hat-helmet', defaultGearId: 'gear-pick' });
}

export function buildMageActor(): ArticulatedHero {
  return buildRobloxAvatar(undefined, { defaultHatId: 'hat-wizard', defaultGearId: 'gear-cape', isMage: true });
}

export function buildRunnerActor(): ArticulatedHero {
  return buildRobloxAvatar(undefined, { defaultGearId: 'gear-pack' });
}

/** Sculpted Supercar 3D Model with ExtrudeGeometry aerodynamic profile, brake discs, driver & neon underglow */
export function buildSportsCar(colorHex = 0xef4444): { group: THREE.Group; wheels: THREE.Mesh[] } {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: colorHex,
    metalness: 0.78,
    roughness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06
  });
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.28 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8,
    metalness: 0.85,
    roughness: 0.08,
    clearcoat: 1.0
  });
  const darkTrim = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5, metalness: 0.48 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.82, metalness: 0.1 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.15, metalness: 0.94 });
  const caliperMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.3, metalness: 0.4 });
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfacc15,
    emissiveIntensity: 1.9,
    roughness: 0.15
  });

  // Aerodynamic side-profile extruded chassis
  const carShape = new THREE.Shape();
  carShape.moveTo(-1.62, 0.22);
  carShape.lineTo(1.58, 0.22);
  carShape.lineTo(1.62, 0.56);
  carShape.lineTo(1.22, 0.72);
  carShape.lineTo(0.45, 0.78);
  carShape.lineTo(-0.18, 1.04);
  carShape.lineTo(-0.75, 0.76);
  carShape.lineTo(-1.55, 0.58);
  carShape.lineTo(-1.64, 0.36);
  carShape.closePath();

  const bodyGeo = new THREE.ExtrudeGeometry(carShape, {
    depth: 1.48,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 2
  });
  bodyGeo.center();
  bodyGeo.rotateY(-Math.PI / 2);
  const chassis = new THREE.Mesh(bodyGeo, bodyMat);
  chassis.position.set(0, 0.56, 0);
  chassis.castShadow = true;

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 2.85), stripeMat);
  stripe.position.set(0, 0.78, -0.02);

  const splitterFront = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.09, 0.34), darkTrim);
  splitterFront.position.set(0, 0.2, -1.55);

  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.18, 0.1), darkTrim);
  grille.position.set(0, 0.34, -1.65);

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.38, 0.16), glassMat);
  windshield.position.set(0, 0.88, -0.35);
  windshield.rotation.x = -0.52;

  const sideScoopL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.24, 0.78), darkTrim);
  sideScoopL.position.set(-0.84, 0.52, 0.25);
  const sideScoopR = sideScoopL.clone();
  sideScoopR.position.x = 0.84;

  // Carbon-fiber GT rear wing
  const spoilerLegL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.32, 0.2), darkTrim);
  spoilerLegL.position.set(-0.56, 0.92, 1.38);
  const spoilerLegR = spoilerLegL.clone();
  spoilerLegR.position.x = 0.56;
  const spoiler = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.08, 0.38), darkTrim);
  spoiler.position.set(0, 1.1, 1.4);
  const endplateL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 0.44), bodyMat);
  endplateL.position.set(-0.88, 1.08, 1.4);
  const endplateR = endplateL.clone();
  endplateR.position.x = 0.88;

  // Visible Custom Roblox Driver Inside Open Targa Cockpit
  const driver = buildRobloxAvatar();
  driver.group.scale.setScalar(0.6);
  driver.group.rotation.y = Math.PI;
  driver.group.position.set(0, 0.24, 0.16);
  driver.leftLeg.visible = false;
  driver.rightLeg.visible = false;

  const headL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.1), glowMat);
  headL.position.set(-0.54, 0.46, -1.66);
  const headR = headL.clone();
  headR.position.x = 0.54;

  const tailMat = new THREE.MeshStandardMaterial({
    color: 0xff2222,
    emissive: 0xef4444,
    emissiveIntensity: 2.1
  });
  const tailBar = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.11, 0.09), tailMat);
  tailBar.position.set(0, 0.58, 1.66);

  const underglowMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.78 });
  const underglow = new THREE.Mesh(new THREE.PlaneGeometry(1.56, 2.95), underglowMat);
  underglow.rotation.x = -Math.PI / 2;
  underglow.position.set(0, 0.05, 0);

  const exL = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.26, 10), rimMat);
  exL.rotation.x = Math.PI / 2;
  exL.position.set(-0.44, 0.28, 1.68);
  const exR = exL.clone();
  exR.position.x = 0.44;

  const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.26, 20);
  wheelGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.28, 12);
  hubGeo.rotateZ(Math.PI / 2);
  const calGeo = new THREE.BoxGeometry(0.28, 0.14, 0.14);

  const wheels: THREE.Mesh[] = [];
  const wheelCoords: Array<[number, number]> = [
    [-0.84, -0.96],
    [0.84, -0.96],
    [-0.84, 0.96],
    [0.84, 0.96]
  ];
  for (const [wx, wz] of wheelCoords) {
    const tire = new THREE.Mesh(wheelGeo, tireMat);
    tire.position.set(wx, 0.32, wz);
    const hub = new THREE.Mesh(hubGeo, rimMat);
    const cal = new THREE.Mesh(calGeo, caliperMat);
    cal.position.set(0, 0.08, -0.06);
    tire.add(hub, cal);
    wheels.push(tire);
    group.add(tire);
  }

  group.add(
    chassis,
    stripe,
    splitterFront,
    grille,
    windshield,
    sideScoopL,
    sideScoopR,
    spoilerLegL,
    spoilerLegR,
    spoiler,
    endplateL,
    endplateR,
    driver.group,
    headL,
    headR,
    tailBar,
    underglow,
    exL,
    exR,
    makeContactShadowMesh(1.85)
  );
  return { group, wheels };
}

/** Detailed Traffic Coupe obstacle car for Highway */
export function buildTrafficCar(colorHex = 0x3b82f6): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshPhysicalMaterial({ color: colorHex, metalness: 0.62, roughness: 0.22, clearcoat: 0.95 });
  const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x93c5fd, metalness: 0.85, roughness: 0.1, clearcoat: 1.0 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.85 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.9, roughness: 0.2 });

  const sedanShape = new THREE.Shape();
  sedanShape.moveTo(-1.42, 0.22);
  sedanShape.lineTo(1.42, 0.22);
  sedanShape.lineTo(1.42, 0.66);
  sedanShape.lineTo(0.82, 0.72);
  sedanShape.lineTo(0.45, 1.12);
  sedanShape.lineTo(-0.62, 1.12);
  sedanShape.lineTo(-0.96, 0.72);
  sedanShape.lineTo(-1.44, 0.6);
  sedanShape.closePath();

  const bodyGeo = new THREE.ExtrudeGeometry(sedanShape, {
    depth: 1.42,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 2
  });
  bodyGeo.center();
  bodyGeo.rotateY(-Math.PI / 2);
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  body.position.y = 0.64;
  body.castShadow = true;

  const cabGlass = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.34, 1.24), glassMat);
  cabGlass.position.set(0, 0.9, 0.08);
  const tail = new THREE.Mesh(
    new THREE.BoxGeometry(1.32, 0.13, 0.08),
    new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 1.9 })
  );
  tail.position.set(0, 0.56, 1.46);
  const headGlow = new THREE.Mesh(
    new THREE.BoxGeometry(1.26, 0.12, 0.08),
    new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfde047, emissiveIntensity: 1.5 })
  );
  headGlow.position.set(0, 0.48, -1.46);

  const wGeo = new THREE.CylinderGeometry(0.27, 0.27, 0.22, 16);
  wGeo.rotateZ(Math.PI / 2);
  const hGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.24, 10);
  hGeo.rotateZ(Math.PI / 2);
  [
    [-0.78, -0.84],
    [0.78, -0.84],
    [-0.78, 0.84],
    [0.78, 0.84]
  ].forEach(([wx, wz]) => {
    const w = new THREE.Mesh(wGeo, tireMat);
    w.position.set(wx, 0.27, wz);
    w.add(new THREE.Mesh(hGeo, rimMat));
    g.add(w);
  });
  g.add(body, cabGlass, tail, headGlow, makeContactShadowMesh(1.5));
  return g;
}

/** Multi-layered Curling 3D Tsunami Wave with foam crest */
export function buildTsunamiWave(): THREE.Group {
  const wave = new THREE.Group();
  const deepMat = new THREE.MeshPhysicalMaterial({ color: 0x0369a1, roughness: 0.16, metalness: 0.1, clearcoat: 0.9 });
  const midMat = new THREE.MeshPhysicalMaterial({ color: 0x0ea5e9, roughness: 0.22, clearcoat: 0.85 });
  const foamMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.55 });

  const wallBase = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 4.1, 14, 22), deepMat);
  wallBase.rotation.x = Math.PI / 2;

  const midRoll = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 2.1, 14.2, 20), midMat);
  midRoll.rotation.x = Math.PI / 2;
  midRoll.position.set(1.2, 1.9, 0);

  const crest = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.62, 12, 26, Math.PI * 1.1), foamMat);
  crest.position.set(1.1, 2.35, 0);

  for (let i = -5; i <= 5; i++) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.58 + (Math.abs(i) % 2) * 0.18, 10, 8), foamMat);
    puff.position.set(2.35 + (i % 2) * 0.25, 2.75 + Math.cos(i) * 0.25, i * 1.15);
    wave.add(puff);
  }
  wave.add(wallBase, midRoll, crest);
  return wave;
}

/** Detailed Surfboard with fin and racing stripe */
export function buildSurfboard(): THREE.Group {
  const g = new THREE.Group();
  const deckMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.22, metalness: 0.18 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.25 });
  const deck = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.14, 0.88), deckMat);
  const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.14, 14), deckMat);
  nose.scale.set(1.2, 1, 1);
  nose.position.set(1.12, 0, 0);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.14, 0.68), deckMat);
  tail.position.set(-1.05, 0, 0);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.15, 0.2), stripeMat);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.28, 0.06), new THREE.MeshStandardMaterial({ color: 0x0f172a }));
  fin.position.set(-0.85, -0.16, 0);
  g.add(deck, nose, tail, stripe, fin);
  return g;
}

/** Composite 3D Pine Tree prop */
export function buildPineTree(scale = 1): THREE.Group {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.28, 1.2, 8),
    new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 })
  );
  trunk.position.y = 0.6;
  trunk.castShadow = true;
  const cone1 = new THREE.Mesh(
    new THREE.ConeGeometry(1.1, 1.9, 8),
    new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.78 })
  );
  cone1.position.y = 1.9;
  cone1.castShadow = true;
  const cone2 = new THREE.Mesh(
    new THREE.ConeGeometry(0.78, 1.4, 8),
    new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.72 })
  );
  cone2.position.y = 2.8;
  cone2.castShadow = true;
  g.add(trunk, cone1, cone2);
  g.scale.setScalar(scale);
  return g;
}

/** Composite 3D Oak Tree with lush rounded canopy */
export function buildOakTree(scale = 1): THREE.Group {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.36, 1.8, 10),
    new THREE.MeshStandardMaterial({ color: 0x713f12, roughness: 0.9 })
  );
  trunk.position.y = 0.9;
  trunk.castShadow = true;

  const leafMat1 = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.78 });
  const leafMat2 = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.82 });
  const c1 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.15, 1), leafMat1);
  c1.position.set(0, 2.5, 0);
  c1.castShadow = true;
  const c2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.85, 1), leafMat2);
  c2.position.set(-0.65, 2.2, 0.45);
  const c3 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.8, 1), leafMat1);
  c3.position.set(0.65, 2.35, -0.35);

  g.add(trunk, c1, c2, c3);
  g.scale.setScalar(scale);
  return g;
}

/** Composite 3D Garden Cottage / Barn (pivot at y=0) */
export function buildCottageModel(): THREE.Group {
  const g = new THREE.Group();
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.75 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.65 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.8 });
  const winMat = new THREE.MeshStandardMaterial({
    color: 0xfde047,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.45,
    roughness: 0.25
  });

  const base = new THREE.Mesh(new THREE.BoxGeometry(5.4, 3.2, 4.4), wallMat);
  base.position.y = 1.6;
  base.castShadow = true;
  base.receiveShadow = true;

  const roof = new THREE.Mesh(new THREE.ConeGeometry(4.2, 2.4, 4), roofMat);
  roof.position.y = 4.4;
  roof.rotation.y = Math.PI / 4;
  roof.castShadow = true;

  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.4, 0.6), new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.85 }));
  chimney.position.set(1.4, 4.5, -0.8);

  const door = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.85, 0.16), woodMat);
  door.position.set(0, 0.925, 2.24);

  const winL = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.8, 0.16), winMat);
  winL.position.set(-1.55, 1.75, 2.22);
  const winR = winL.clone();
  winR.position.x = 1.55;

  g.add(base, roof, chimney, door, winL, winR);
  return g;
}

/** Composite 3D Stone Water Well */
export function buildStoneWell(): THREE.Group {
  const g = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.85 });
  const waterMat = new THREE.MeshPhysicalMaterial({ color: 0x0ea5e9, roughness: 0.12, clearcoat: 0.9 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.8 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.7 });

  const wall = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.15, 0.95, 14), stoneMat);
  wall.position.y = 0.475;
  wall.castShadow = true;

  const water = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.88, 0.1, 14), waterMat);
  water.position.y = 0.78;

  const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.8, 8), woodMat);
  postL.position.set(-0.85, 1.65, 0);
  const postR = postL.clone();
  postR.position.x = 0.85;

  const roof = new THREE.Mesh(new THREE.ConeGeometry(1.45, 1.0, 4), roofMat);
  roof.position.y = 2.75;
  roof.rotation.y = Math.PI / 4;

  g.add(wall, water, postL, postR, roof);
  return g;
}

/** Composite 3D Wooden Bridge */
export function buildWoodenBridge(length = 4.6, width = 2.6): THREE.Group {
  const g = new THREE.Group();
  const plankMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.85 });
  const railMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85 });

  const deck = new THREE.Mesh(new THREE.BoxGeometry(width, 0.22, length), plankMat);
  deck.position.y = 0.28;
  deck.receiveShadow = true;
  g.add(deck);

  [-width / 2 + 0.12, width / 2 - 0.12].forEach((rx) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, length), railMat);
    rail.position.set(rx, 0.95, 0);
    g.add(rail);
    [-length / 2 + 0.25, 0, length / 2 - 0.25].forEach((rz) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.8, 0.14), railMat);
      post.position.set(rx, 0.6, rz);
      g.add(post);
    });
  });

  return g;
}

/** Composite 3D Tropical Palm Tree */
export function buildPalmTree(scale = 1): THREE.Group {
  const g = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.88 });
  const frondMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.72 });

  for (let i = 0; i < 4; i++) {
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.18 - i * 0.02, 0.22 - i * 0.02, 0.9, 8), trunkMat);
    seg.position.set(i * 0.08, 0.45 + i * 0.82, 0);
    seg.rotation.z = -0.08;
    g.add(seg);
  }
  for (let f = 0; f < 6; f++) {
    const ang = (f / 6) * Math.PI * 2;
    const frond = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.08, 0.42), frondMat);
    frond.position.set(0.25 + Math.cos(ang) * 0.75, 3.35, Math.sin(ang) * 0.75);
    frond.rotation.y = -ang;
    frond.rotation.z = -0.28;
    g.add(frond);
  }
  g.scale.setScalar(scale);
  return g;
}

/** Upgraded Composite 3D Starfighter with twin laser cannons & cockpit */
export function buildStarfighter(): THREE.Group {
  const g = new THREE.Group();
  const hullMat = new THREE.MeshPhysicalMaterial({ color: 0x38bdf8, metalness: 0.72, roughness: 0.22, clearcoat: 0.9 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.8, roughness: 0.28 });
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x06b6d4,
    emissiveIntensity: 1.6
  });

  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.38, 1.85, 10), hullMat);
  fuselage.rotation.x = -Math.PI / 2;
  fuselage.position.set(0, 0.36, -0.05);

  const wings = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.1, 0.88), darkMat);
  wings.position.set(0, 0.3, 0.22);

  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.48, 0.55), hullMat);
  fin.position.set(0, 0.62, 0.45);

  const cannonL = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 1.0, 8), darkMat);
  cannonL.rotation.x = Math.PI / 2;
  cannonL.position.set(-1.12, 0.32, -0.22);
  const cannonR = cannonL.clone();
  cannonR.position.x = 1.12;

  const canopy = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 14, 12),
    new THREE.MeshStandardMaterial({ color: 0xfef08a, metalness: 0.65, roughness: 0.14 })
  );
  canopy.scale.set(0.88, 0.65, 1.5);
  canopy.position.set(0, 0.55, -0.02);

  const thrusterL = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.48, 12), glowMat);
  thrusterL.rotation.x = Math.PI / 2;
  thrusterL.position.set(-0.44, 0.32, 0.82);
  const thrusterR = thrusterL.clone();
  thrusterR.position.x = 0.44;

  g.add(fuselage, wings, fin, cannonL, cannonR, canopy, thrusterL, thrusterR);
  return g;
}

/** Multi-part 3D UFO Alien Invader for Space Invaders 3x3 */
export function buildAlienInvader(accentHex = 0x8b5cf6): THREE.Group {
  const g = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: 0x312e81, metalness: 0.7, roughness: 0.25 });
  const rimMat = new THREE.MeshStandardMaterial({ color: accentHex, emissive: accentHex, emissiveIntensity: 0.5, roughness: 0.3 });
  const domeMat = new THREE.MeshPhysicalMaterial({ color: 0x38bdf8, roughness: 0.15, clearcoat: 1.0 });

  const saucer = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.22, 0.28, 18), hullMat);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.11, 8, 22), rimMat);
  ring.rotation.x = Math.PI / 2;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.55, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), domeMat);
  dome.position.y = 0.14;

  const antMat = new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 1.4 });
  [-0.25, 0.25].forEach((ax) => {
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.34, 6), hullMat);
    stalk.position.set(ax, 0.65, 0);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), antMat);
    bulb.position.set(ax, 0.83, 0);
    g.add(stalk, bulb);
  });

  g.add(saucer, ring, dome);
  return g;
}

/** Upgraded Composite 3D Ghost for Pac-Maze with scalloped bottom lobes */
export function buildGhostActor(colorHex: number): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.32,
    metalness: 0.15
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.4, 18, 14), bodyMat);
  dome.position.y = 0.5;
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.41, 0.36, 18), bodyMat);
  skirt.position.y = 0.32;

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const lobe = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), bodyMat);
    lobe.position.set(Math.cos(a) * 0.27, 0.14, Math.sin(a) * 0.27);
    g.add(lobe);
  }

  const eyeWhite = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2 });
  const eyePupil = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.1 });
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), eyeWhite);
  eyeL.position.set(-0.15, 0.54, 0.33);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.15;
  const pupL = new THREE.Mesh(new THREE.SphereGeometry(0.058, 8, 8), eyePupil);
  pupL.position.set(-0.15, 0.54, 0.42);
  const pupR = pupL.clone();
  pupR.position.x = 0.15;

  g.add(dome, skirt, eyeL, eyeR, pupL, pupR);
  g.userData = { bodyMat, originalColor: colorHex };
  return g;
}

/** Composite 3D Pac-Chomper Hero with eyes & chomp cap */
export function buildPacHero(): { group: THREE.Group; jaw: THREE.Mesh } {
  const group = new THREE.Group();
  const pacMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xca8a04,
    emissiveIntensity: 0.28,
    roughness: 0.25
  });
  const top = new THREE.Mesh(new THREE.SphereGeometry(0.44, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.65), pacMat);
  top.position.y = 0.44;
  const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.44, 20, 12, 0, Math.PI * 2, Math.PI * 0.55, Math.PI * 0.45), pacMat);
  jaw.position.y = 0.44;

  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a });
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 8), eyeMat);
  eyeL.position.set(-0.16, 0.66, 0.33);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.16;

  group.add(top, jaw, eyeL, eyeR, makeContactShadowMesh(0.48));
  return { group, jaw };
}

/** Upgraded Composite 3D Flappy Aviator Bird with crest, tail & goggles */
export function buildBirdModel(): { group: THREE.Group; wingL: THREE.Mesh; wingR: THREE.Mesh } {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.38, metalness: 0.1 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.48, 22, 18), bodyMat);
  const belly = new THREE.Mesh(
    new THREE.SphereGeometry(0.37, 16, 12),
    new THREE.MeshStandardMaterial({ color: 0xfef9c3, roughness: 0.5 })
  );
  belly.position.set(0.1, -0.15, 0);

  const crest = new THREE.Mesh(
    new THREE.ConeGeometry(0.12, 0.32, 8),
    new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.4 })
  );
  crest.position.set(-0.08, 0.52, 0);
  crest.rotation.z = 0.35;

  const tail = new THREE.Mesh(
    new THREE.BoxGeometry(0.38, 0.1, 0.34),
    new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.45 })
  );
  tail.position.set(-0.56, 0.06, 0);
  tail.rotation.z = -0.25;

  const beak = new THREE.Mesh(
    new THREE.ConeGeometry(0.18, 0.45, 10),
    new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.38 })
  );
  beak.rotation.z = -Math.PI / 2;
  beak.position.set(0.6, -0.02, 0);

  const eyeWhite = new THREE.Mesh(
    new THREE.SphereGeometry(0.13, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2 })
  );
  eyeWhite.position.set(0.28, 0.18, 0.3);
  const eyePupil = new THREE.Mesh(
    new THREE.SphereGeometry(0.075, 8, 8),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.1 })
  );
  eyePupil.position.set(0.34, 0.18, 0.37);

  const eyeWhiteR = eyeWhite.clone();
  eyeWhiteR.position.z = -0.3;
  const eyePupilR = eyePupil.clone();
  eyePupilR.position.z = -0.37;

  const wingGeo = new THREE.BoxGeometry(0.38, 0.09, 0.56);
  const wingMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.4 });
  const wingL = new THREE.Mesh(wingGeo, wingMat);
  wingL.position.set(-0.05, 0.06, 0.56);
  const wingR = new THREE.Mesh(wingGeo, wingMat);
  wingR.position.set(-0.05, 0.06, -0.56);

  group.add(body, belly, crest, tail, beak, eyeWhite, eyePupil, eyeWhiteR, eyePupilR, wingL, wingR);
  return { group, wingL, wingR };
}

/** Composite 3D Butterfly for 3x3 Garden ambiance */
export function buildButterfly(colorHex = 0xf472b6): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: colorHex, emissive: colorHex, emissiveIntensity: 0.35, roughness: 0.4 });
  const wL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.03, 0.18), mat);
  wL.position.set(-0.12, 0, 0);
  wL.rotation.z = 0.3;
  const wR = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.03, 0.18), mat);
  wR.position.set(0.12, 0, 0);
  wR.rotation.z = -0.3;
  g.add(wL, wR);
  return g;
}

/** Composite 3D Flower / Crop / Tree with Grow a Garden mutation visuals */
export function buildFlowerModel(
  petalColor: number,
  stage: number,
  isTree = false,
  mutation: GardenMutation = 'none',
  cropId?: string
): THREE.Group {
  return buildGardenCropModel(cropId || 'carrot', petalColor, stage, isTree, mutation);
}

/** Upgraded Composite 3D Monster Goblin with legs, clawed arms, club & tusks */
export function buildGoblinMonster(): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.48 });
  const armorMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.65, roughness: 0.32 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 1.3 });

  [-0.24, 0.24].forEach((lx) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.55, 0.32), armorMat);
    leg.position.set(lx, 0.275, 0);
    leg.castShadow = true;
    g.add(leg);
  });

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.78, 0.54), bodyMat);
  torso.position.y = 0.92;
  torso.castShadow = true;

  const chestPlate = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.44, 0.58), armorMat);
  chestPlate.position.y = 0.98;

  const shoulder = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.24, 0.6), armorMat);
  shoulder.position.y = 1.24;

  const armL = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.65, 0.26), bodyMat);
  armL.position.set(-0.62, 0.95, 0.1);
  const armR = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.65, 0.26), bodyMat);
  armR.position.set(0.62, 0.95, 0.2);
  armR.rotation.x = -0.5;
  const club = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.06, 0.85, 8), woodMat);
  club.rotation.x = Math.PI / 3;
  club.position.set(0.62, 0.85, 0.62);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.52, 0.54), bodyMat);
  head.position.y = 1.58;

  const earL = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.34, 6), bodyMat);
  earL.rotation.z = Math.PI / 2.3;
  earL.position.set(-0.38, 1.62, 0);
  const earR = earL.clone();
  earR.rotation.z = -Math.PI / 2.3;
  earR.position.x = 0.38;

  const hornL = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.32, 8), armorMat);
  hornL.position.set(-0.2, 1.92, 0.05);
  hornL.rotation.z = 0.28;
  const hornR = hornL.clone();
  hornR.position.x = 0.2;
  hornR.rotation.z = -0.28;

  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), eyeMat);
  eyeL.position.set(-0.15, 1.63, 0.28);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.15;

  g.add(torso, chestPlate, shoulder, armL, armR, club, head, earL, earR, hornL, hornR, eyeL, eyeR, makeContactShadowMesh(0.76));
  return g;
}

/** Animate articulated 3D character legs, arms, snap emote & rotation smoothly */
export function animateThirdPersonHero(
  actor: ArticulatedHero,
  vx: number,
  vz: number,
  dt: number,
  elapsed: number,
  boundsLimit: number,
  colliders?: readonly WorldCollider[]
): void {
  const speed = Math.hypot(vx, vz);
  if (speed > 0.05) {
    actor.group.position.x = THREE.MathUtils.clamp(actor.group.position.x + vx * dt, -boundsLimit, boundsLimit);
    actor.group.position.z = THREE.MathUtils.clamp(actor.group.position.z + vz * dt, -boundsLimit, boundsLimit);
    if (colliders && colliders.length > 0) {
      resolveHorizontalCollisions(actor.group.position, 0.55, colliders);
      actor.group.position.x = THREE.MathUtils.clamp(actor.group.position.x, -boundsLimit, boundsLimit);
      actor.group.position.z = THREE.MathUtils.clamp(actor.group.position.z, -boundsLimit, boundsLimit);
    }
    const targetYaw = Math.atan2(vx, vz);
    let diff = targetYaw - actor.group.rotation.y;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    actor.group.rotation.y += diff * Math.min(1, dt * 12);

    const swing = Math.sin(elapsed * 12) * 0.65;
    actor.leftLeg.rotation.x = swing;
    actor.rightLeg.rotation.x = -swing;
    actor.leftArm.rotation.x = -swing * 0.85;
    actor.rightArm.rotation.x = swing * 0.85;
  } else {
    actor.leftLeg.rotation.x = THREE.MathUtils.damp(actor.leftLeg.rotation.x, 0, 10, dt);
    actor.rightLeg.rotation.x = THREE.MathUtils.damp(actor.rightLeg.rotation.x, 0, 10, dt);
    actor.leftArm.rotation.x = THREE.MathUtils.damp(actor.leftArm.rotation.x, 0, 10, dt);
    actor.rightArm.rotation.x = THREE.MathUtils.damp(actor.rightArm.rotation.x, 0, 10, dt);
  }

  // Dramatic "THE AHMAD SNAP" hero pose!
  if (actor.snapTimer && actor.snapTimer > 0) {
    actor.snapTimer = Math.max(0, actor.snapTimer - dt);
    const p = actor.snapTimer / 1.15;
    // Right arm snaps high upward and slightly outward
    actor.rightArm.rotation.x = -Math.PI * 0.88 * Math.sin(p * Math.PI);
    actor.rightArm.rotation.z = -0.35 * Math.sin(p * Math.PI);
    actor.head.rotation.z = 0.14 * Math.sin(p * Math.PI);
  } else {
    actor.rightArm.rotation.z = THREE.MathUtils.damp(actor.rightArm.rotation.z, 0, 10, dt);
    actor.head.rotation.z = THREE.MathUtils.damp(actor.head.rotation.z, 0, 10, dt);
  }
}

/** 3D Wooden Market / Upgrade Stall with Canvas Banner Sign (pivot at y=0) */
export function buildShopStall(
  bannerLabel: string,
  awningColor = 0x16a34a,
  signBg = '#14532d',
  anisotropy = 4
): THREE.Group {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.82 });
  const counterMat = new THREE.MeshStandardMaterial({ color: 0xa16207, roughness: 0.72 });
  const awningMat = new THREE.MeshStandardMaterial({ color: awningColor, roughness: 0.55 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.5 });

  const counter = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.05, 1.4), counterMat);
  counter.position.set(0, 0.525, 0);
  counter.castShadow = true;
  counter.receiveShadow = true;

  [
    [-1.4, -0.55],
    [1.4, -0.55],
    [-1.4, 0.55],
    [1.4, 0.55]
  ].forEach(([px, pz]) => {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.8, 0.18), woodMat);
    post.position.set(px, 1.4, pz);
    post.castShadow = true;
    g.add(post);
  });

  const roof = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.25, 2.0), awningMat);
  roof.position.set(0, 2.75, 0.08);
  roof.rotation.x = 0.16;
  roof.castShadow = true;

  const trim = new THREE.Mesh(new THREE.BoxGeometry(3.62, 0.12, 0.18), trimMat);
  trim.position.set(0, 2.55, 1.02);

  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(2.8, 0.68, 0.14),
    new THREE.MeshStandardMaterial({
      map: makeNumberTexture(bannerLabel, {
        bg: signBg,
        fg: '#fef08a',
        border: '#facc15',
        fontSize: 42,
        anisotropy
      }),
      roughness: 0.35
    })
  );
  sign.position.set(0, 3.2, 0.1);

  const pad = new THREE.Mesh(
    new THREE.RingGeometry(1.75, 2.05, 24),
    new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide })
  );
  pad.rotation.x = -Math.PI / 2;
  pad.position.set(0, 0.06, 1.15);

  g.add(counter, roof, trim, sign, pad);
  g.scale.setScalar(1.22);
  return g;
}

export type BrainrotRarityTier =
  | 'common'
  | 'uncommon'
  | 'rare'
  | 'epic'
  | 'legendary'
  | 'mythic'
  | 'secret'
  | 'divine'
  | 'cosmic'
  | 'og';

export type BrainrotMutation =
  | 'none'
  | 'gold'
  | 'diamond'
  | 'rainbow'
  | 'taco'
  | 'crabbed'
  | 'winter'
  | 'ahmad';

export type BrainrotTrait = 'taco' | 'crab' | 'winter' | 'ahmad' | 'galactic';

/** 3D Collectible Brainrot Figure for Escape Tsunami & Steal a Brainrot — Enlarged 1:1 Sculpted Silhouettes! */
export function buildBeachCreature(
  tier: BrainrotRarityTier,
  mutation: BrainrotMutation = 'none',
  name?: string,
  traits: BrainrotTrait[] = []
): THREE.Group {
  const g = new THREE.Group();

  const tierPalette: Record<BrainrotRarityTier, { main: number; accent: number; scale: number }> = {
    common: { main: 0xf97316, accent: 0xfef08a, scale: 1.12 },
    uncommon: { main: 0x22c55e, accent: 0x86efac, scale: 1.2 },
    rare: { main: 0x3b82f6, accent: 0xfacc15, scale: 1.28 },
    epic: { main: 0xa855f7, accent: 0xf472b6, scale: 1.38 },
    legendary: { main: 0x0284c7, accent: 0x38bdf8, scale: 1.48 },
    mythic: { main: 0xf59e0b, accent: 0xef4444, scale: 1.58 },
    secret: { main: 0x06b6d4, accent: 0xec4899, scale: 1.7 },
    divine: { main: 0xe11d48, accent: 0xfde047, scale: 1.84 },
    cosmic: { main: 0x6366f1, accent: 0x22d3ee, scale: 1.94 },
    og: { main: 0xd946ef, accent: 0xfef08a, scale: 2.08 }
  };

  const pal = tierPalette[tier];
  const mainCol =
    mutation === 'ahmad'
      ? 0xfacc15
      : mutation === 'taco'
        ? 0xf59e0b
        : mutation === 'crabbed'
          ? 0xef4444
          : mutation === 'winter'
            ? 0xbae6fd
            : mutation === 'gold'
              ? 0xfacc15
              : mutation === 'diamond'
                ? 0x67e8f9
                : mutation === 'rainbow'
                  ? 0xf472b6
                  : pal.main;
  const accentCol =
    mutation === 'ahmad'
      ? 0xec4899
      : mutation === 'taco'
        ? 0x22c55e
        : mutation === 'crabbed'
          ? 0xfde047
          : mutation === 'winter'
            ? 0xf8fafc
            : mutation === 'gold'
              ? 0xfef08a
              : mutation === 'diamond'
                ? 0xe0f2fe
                : mutation === 'rainbow'
                  ? 0x22d3ee
                  : pal.accent;

  const isHighTier =
    tier === 'legendary' ||
    tier === 'mythic' ||
    tier === 'secret' ||
    tier === 'divine' ||
    tier === 'cosmic' ||
    tier === 'og' ||
    mutation !== 'none';

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: mainCol,
    roughness: isHighTier ? 0.16 : 0.34,
    metalness:
      mutation === 'gold'
        ? 0.88
        : mutation === 'diamond'
          ? 0.72
          : tier === 'secret' || tier === 'divine' || tier === 'cosmic' || tier === 'og'
            ? 0.78
            : 0.18,
    clearcoat: 0.92
  });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 });
  const glowMat = new THREE.MeshStandardMaterial({
    color: accentCol,
    emissive: accentCol,
    emissiveIntensity:
      tier === 'og'
        ? 2.2
        : tier === 'cosmic'
          ? 2.0
          : tier === 'divine'
            ? 1.8
            : tier === 'secret'
              ? 1.5
              : tier === 'mythic'
                ? 1.2
                : isHighTier
                  ? 0.85
                  : 0.45,
    roughness: 0.25
  });

  const n = (name || '').toLowerCase();

  if (n.includes('tralalero') || (!name && tier === 'legendary')) {
    // Tralalero Tralala: Great White Shark wearing 3 Blue/White Nike-style sneakers!
    const sharkMat = mutation === 'none'
      ? new THREE.MeshPhysicalMaterial({ color: 0x38bdf8, roughness: 0.22, metalness: 0.25, clearcoat: 0.9 })
      : bodyMat;
    const sharkBody = new THREE.Mesh(new THREE.CapsuleGeometry(0.34, 0.86, 10, 16), sharkMat);
    sharkBody.rotation.x = Math.PI / 2;
    sharkBody.position.y = 0.64;
    sharkBody.castShadow = true;
    const belly = new THREE.Mesh(new THREE.CapsuleGeometry(0.26, 0.65, 8, 12), whiteMat);
    belly.rotation.x = Math.PI / 2;
    belly.position.set(0, 0.52, 0.05);
    const dorsal = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.48, 6), sharkMat);
    dorsal.position.set(0, 1.04, -0.05);
    dorsal.rotation.x = -0.35;
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.46, 5), sharkMat);
    tail.position.set(0, 0.66, -0.74);
    tail.rotation.x = Math.PI / 2;
    const shoeMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.3 });
    [
      [-0.25, 0.15, 0.26],
      [0.25, 0.15, 0.26],
      [0, 0.15, -0.36]
    ].forEach(([sx, sy, sz]) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.34, 8), sharkMat);
      leg.position.set(sx, sy + 0.18, sz);
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.15, 0.36), shoeMat);
      shoe.position.set(sx, sy, sz + 0.03);
      const sole = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.05, 0.38), whiteMat);
      sole.position.set(sx, sy - 0.07, sz + 0.03);
      g.add(leg, shoe, sole);
    });
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), eyeMat);
    eyeL.position.set(-0.22, 0.72, 0.44);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.22;
    g.add(sharkBody, belly, dorsal, tail, eyeL, eyeR, makeContactShadowMesh(0.68));
  } else if (n.includes('ballerina')) {
    // Ballerina Cappuccina: Latte cup head + pink ballet tutu & pointe shoes
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.45 });
    const tutuMat = mutation === 'none'
      ? new THREE.MeshPhysicalMaterial({ color: 0xf472b6, roughness: 0.28, clearcoat: 0.85 })
      : bodyMat;
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.56, 12), tutuMat);
    torso.position.y = 0.76;
    const tutu = new THREE.Mesh(new THREE.ConeGeometry(0.56, 0.26, 16), tutuMat);
    tutu.position.y = 0.58;
    const cupHead = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.24, 0.46, 16), whiteMat);
    cupHead.position.y = 1.24;
    const foam = new THREE.Mesh(new THREE.SphereGeometry(0.29, 12, 10), new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.5 }));
    foam.scale.set(1, 0.32, 1);
    foam.position.y = 1.48;
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.04, 8, 12), whiteMat);
    handle.position.set(0.32, 1.24, 0);
    [-0.14, 0.14].forEach((lx) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.045, 0.52, 8), skinMat);
      leg.position.set(lx, 0.28, 0);
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 0.2), tutuMat);
      shoe.position.set(lx, 0.05, 0.03);
      g.add(leg, shoe);
    });
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), eyeMat);
    eyeL.position.set(-0.11, 1.24, 0.28);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.11;
    g.add(torso, tutu, cupHead, foam, handle, eyeL, eyeR, makeContactShadowMesh(0.58));
  } else if (n.includes('tung') || (!name && tier === 'epic')) {
    // Tung Tung Tung Sahur: Carved wooden drum-man holding baseball bat!
    const woodMat = mutation === 'none'
      ? new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.55 })
      : bodyMat;
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 1.15, 14), woodMat);
    drum.position.y = 0.72;
    drum.castShadow = true;
    const slit = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.42, 0.12), eyeMat);
    slit.position.set(0, 0.74, 0.29);
    const bat = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.05, 0.92, 10), glowMat);
    bat.position.set(0.46, 0.8, 0.18);
    bat.rotation.z = -0.42;
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), whiteMat);
    eyeL.position.set(-0.13, 1.05, 0.3);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.13;
    const pupL = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), eyeMat);
    pupL.position.set(-0.13, 1.05, 0.36);
    const pupR = pupL.clone();
    pupR.position.x = 0.13;
    g.add(drum, slit, bat, eyeL, eyeR, pupL, pupR, makeContactShadowMesh(0.58));
  } else if (n.includes('bombardiro')) {
    // Bombardiro Crocodilo: WWII Bomber Plane fuselage with crocodile jaws & wings!
    const planeMat = mutation === 'none'
      ? new THREE.MeshStandardMaterial({ color: 0x4d7c0f, roughness: 0.45, metalness: 0.35 })
      : bodyMat;
    const fuse = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.24, 1.45, 14), planeMat);
    fuse.rotation.x = Math.PI / 2;
    fuse.position.y = 0.72;
    const wings = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.08, 0.48), planeMat);
    wings.position.set(0, 0.76, 0.08);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.42, 0.32), planeMat);
    fin.position.set(0, 1.0, -0.58);
    const prop = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.08, 0.04), glowMat);
    prop.position.set(0, 0.72, 0.76);
    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.22, 0.56), new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.5 }));
    snout.position.set(0, 0.68, 0.74);
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), glowMat);
    eyeL.position.set(-0.16, 0.92, 0.48);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.16;
    g.add(fuse, wings, fin, prop, snout, eyeL, eyeR, makeContactShadowMesh(0.75));
  } else if (n.includes('chimpanzini') || (!name && tier === 'rare')) {
    // Chimpanzini Bananini: Curved Banana peel + monkey head!
    const peelMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35 });
    const furMat = mutation === 'none' ? new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.6 }) : bodyMat;
    const banana = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 0.98, 12), peelMat);
    banana.position.y = 0.54;
    banana.castShadow = true;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.31, 14, 12), furMat);
    head.position.set(0, 0.98, 0.08);
    const earL = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), new THREE.MeshStandardMaterial({ color: 0xfdba74 }));
    earL.position.set(-0.31, 1.0, 0.06);
    const earR = earL.clone();
    earR.position.x = 0.31;
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), eyeMat);
    eyeL.position.set(-0.11, 1.02, 0.34);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.11;
    g.add(banana, head, earL, earR, eyeL, eyeR, makeContactShadowMesh(0.56));
  } else if (n.includes('boneca')) {
    // Boneca Ambalabu: Car tire body + green frog head + legs!
    const tire = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.18, 12, 20), new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85 }));
    tire.position.y = 0.68;
    const frogHead = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10), new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.4 }));
    frogHead.position.y = 1.15;
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), whiteMat);
    eyeL.position.set(-0.13, 1.36, 0.16);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.13;
    [-0.18, 0.18].forEach((lx) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.42, 8), glowMat);
      leg.position.set(lx, 0.21, 0);
      g.add(leg);
    });
    g.add(tire, frogHead, eyeL, eyeR, makeContactShadowMesh(0.58));
  } else if (n.includes('cappuccino') || (!name && tier === 'mythic')) {
    // Cappuccino Assassino: Espresso ninja cup with crossed katana blades!
    const cupMat = mutation === 'none'
      ? new THREE.MeshPhysicalMaterial({ color: 0x78350f, roughness: 0.22, clearcoat: 0.9 })
      : bodyMat;
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.3, 0.84, 16), cupMat);
    cup.position.y = 0.54;
    cup.castShadow = true;
    const foam = new THREE.Mesh(new THREE.SphereGeometry(0.36, 12, 10), new THREE.MeshStandardMaterial({ color: 0xfef3c7 }));
    foam.scale.set(1, 0.35, 1);
    foam.position.y = 0.96;
    const headband = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.065, 8, 18), glowMat);
    headband.rotation.x = Math.PI / 2;
    headband.position.y = 0.78;
    const bladeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.92, roughness: 0.15 });
    const sword1 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.12, 0.04), bladeMat);
    sword1.position.set(0, 0.8, -0.36);
    sword1.rotation.z = 0.65;
    const sword2 = sword1.clone();
    sword2.rotation.z = -0.65;
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), glowMat);
    eyeL.position.set(-0.14, 0.72, 0.39);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.14;
    g.add(cup, foam, headband, sword1, sword2, eyeL, eyeR, makeContactShadowMesh(0.62));
  } else if (n.includes('frigo')) {
    // Frigo Camelo: Refrigerator torso + camel neck & desert boots!
    const fridge = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.92, 0.56), whiteMat);
    fridge.position.y = 0.72;
    const seam = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.04, 0.58), eyeMat);
    seam.position.y = 0.86;
    const camelHead = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.28, 0.44), new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.6 }));
    camelHead.position.set(0, 1.32, 0.18);
    [-0.22, 0.22].forEach((bx) => {
      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.3, 0.26), glowMat);
      boot.position.set(bx, 0.15, 0.05);
      g.add(boot);
    });
    g.add(fridge, seam, camelHead, makeContactShadowMesh(0.62));
  } else if (n.includes('vacca')) {
    // La Vacca Saturno Saturnita: Spotted cow orb surrounded by glowing Saturn rings!
    const cow = new THREE.Mesh(new THREE.SphereGeometry(0.45, 16, 12), whiteMat);
    cow.position.y = 0.76;
    const spot = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), eyeMat);
    spot.position.set(0.22, 0.82, 0.26);
    const ring1 = new THREE.Mesh(new THREE.TorusGeometry(0.84, 0.08, 8, 28), glowMat);
    ring1.rotation.x = Math.PI / 2.4;
    ring1.rotation.y = 0.35;
    ring1.position.y = 0.76;
    const hornL = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.22, 6), glowMat);
    hornL.position.set(-0.2, 1.24, 0.15);
    const hornR = hornL.clone();
    hornR.position.x = 0.2;
    g.add(cow, spot, ring1, hornL, hornR, makeContactShadowMesh(0.7));
  } else if (n.includes('dragon') || (!name && tier === 'divine')) {
    // Dragon Cannelloni: Towering pasta-armored cosmic winged dragon!
    const dragonMat = mutation === 'none'
      ? new THREE.MeshPhysicalMaterial({ color: 0xe11d48, emissive: 0x9f1239, emissiveIntensity: 0.45, roughness: 0.2, clearcoat: 1.0 })
      : bodyMat;
    const pastaMat = new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: 0xfacc15, emissiveIntensity: 0.65, roughness: 0.25 });
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.48, 1.1, 14), dragonMat);
    torso.position.y = 0.7;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.42, 0.66), dragonMat);
    head.position.set(0, 1.38, 0.18);
    const hornL = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.38, 6), pastaMat);
    hornL.position.set(-0.18, 1.68, 0.08);
    const hornR = hornL.clone();
    hornR.position.x = 0.18;
    const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.1, 0.42), pastaMat);
    wingL.position.set(-0.76, 0.98, -0.1);
    wingL.rotation.z = 0.42;
    const wingR = wingL.clone();
    wingR.position.x = 0.76;
    wingR.rotation.z = -0.42;
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.055, 8, 24), glowMat);
    halo.rotation.x = Math.PI / 2;
    halo.position.y = 1.08;
    g.add(torso, head, hornL, hornR, wingL, wingR, halo, makeContactShadowMesh(0.75));
  } else if (n.includes('noobini') || (!name && tier === 'common')) {
    // Noobini Pizzanini: Classic yellow-blue Noob wearing oversized pepperoni pizza wedge!
    const noobHead = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.42), new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35 }));
    noobHead.position.y = 0.98;
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.52, 0.32), new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.4 }));
    torso.position.y = 0.5;
    const pizzaSlice = new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.75, 3), new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.45 }));
    pizzaSlice.position.set(0, 1.44, 0);
    const pep = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 10), new THREE.MeshStandardMaterial({ color: 0xdc2626 }));
    pep.rotation.x = Math.PI / 2;
    pep.position.set(0, 1.38, 0.24);
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), eyeMat);
    eyeL.position.set(-0.1, 1.0, 0.22);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.1;
    g.add(noobHead, torso, pizzaSlice, pep, eyeL, eyeR, makeContactShadowMesh(0.55));
  } else if (n.includes('lirili')) {
    // Lirilì Larilà: Cactus-elephant body with ears, trunk & orange sandals
    const cactusMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.55 });
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.88, 10), cactusMat);
    trunk.position.y = 0.58;
    const earL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.38, 0.08), cactusMat);
    earL.position.set(-0.4, 0.76, 0);
    const earR = earL.clone();
    earR.position.x = 0.4;
    const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.42, 8), cactusMat);
    nose.rotation.x = Math.PI / 3;
    nose.position.set(0, 0.74, 0.4);
    [-0.18, 0.18].forEach((sx) => {
      const sandal = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.3), glowMat);
      sandal.position.set(sx, 0.05, 0.04);
      g.add(sandal);
    });
    g.add(trunk, earL, earR, nose, makeContactShadowMesh(0.56));
  } else if (n.includes('strawberry')) {
    // Strawberry Elephant (OG): plump crimson strawberry-elephant with leafy crown & golden trunk
    const berryMat =
      mutation === 'none'
        ? new THREE.MeshPhysicalMaterial({ color: 0xe11d48, roughness: 0.24, clearcoat: 0.95 })
        : bodyMat;
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.45 });
    const berry = new THREE.Mesh(new THREE.SphereGeometry(0.48, 16, 14), berryMat);
    berry.scale.set(1.0, 1.15, 1.0);
    berry.position.y = 0.68;
    berry.castShadow = true;
    const leafCrown = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.24, 7), leafMat);
    leafCrown.position.set(0, 1.25, 0);
    const earL = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.44, 0.08), berryMat);
    earL.position.set(-0.48, 0.84, -0.05);
    const earR = earL.clone();
    earR.position.x = 0.48;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.54, 10), glowMat);
    trunk.rotation.x = Math.PI / 3;
    trunk.position.set(0, 0.68, 0.52);
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), eyeMat);
    eyeL.position.set(-0.18, 0.86, 0.42);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.18;
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.05, 8, 22), glowMat);
    halo.rotation.x = Math.PI / 2;
    halo.position.y = 1.38;
    g.add(berry, leafCrown, earL, earR, trunk, eyeL, eyeR, halo, makeContactShadowMesh(0.7));
  } else if (n.includes('meowl') || (!name && (tier === 'cosmic' || tier === 'og'))) {
    // Meowl / Cosmic Cat-Owl (Cosmic/OG): winged owl body + glowing cat ears & star aura
    const plumMat =
      mutation === 'none'
        ? new THREE.MeshPhysicalMaterial({ color: 0x6366f1, emissive: 0x312e81, emissiveIntensity: 0.45, roughness: 0.2 })
        : bodyMat;
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.44, 0.92, 14), plumMat);
    torso.position.y = 0.62;
    const catHead = new THREE.Mesh(new THREE.SphereGeometry(0.34, 14, 12), plumMat);
    catHead.position.y = 1.18;
    const earL = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.26, 4), glowMat);
    earL.position.set(-0.2, 1.5, 0.02);
    const earR = earL.clone();
    earR.position.x = 0.2;
    const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.1, 0.34), glowMat);
    wingL.position.set(-0.56, 0.72, -0.05);
    wingL.rotation.z = 0.4;
    const wingR = wingL.clone();
    wingR.position.x = 0.56;
    wingR.rotation.z = -0.4;
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), glowMat);
    eyeL.position.set(-0.13, 1.2, 0.3);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.13;
    const orbitRing = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.045, 8, 26), glowMat);
    orbitRing.rotation.x = Math.PI / 2.2;
    orbitRing.position.y = 0.88;
    g.add(torso, catHead, earL, earR, wingL, wingR, eyeL, eyeR, orbitRing, makeContactShadowMesh(0.72));
  } else {
    // Patapim, Trippi Troppi, Garama & Madundung & remaining Secret/Uncommon custom silhouettes
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 12), bodyMat);
    body.scale.set(1.15, 0.92, 1.0);
    body.position.y = 0.52;
    body.castShadow = true;

    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), eyeMat);
    eyeL.position.set(-0.16, 0.64, 0.35);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.16;

    g.add(body, eyeL, eyeR, makeContactShadowMesh(0.58));

    if (tier === 'uncommon') {
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.48, 7), glowMat);
      cap.position.set(0, 1.06, 0);
      g.add(cap);
    } else {
      const crown = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.44, 6), glowMat);
      crown.position.set(0, 1.08, 0);
      const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.08, 0.32), glowMat);
      wingL.position.set(-0.58, 0.68, -0.06);
      wingL.rotation.z = 0.38;
      const wingR = wingL.clone();
      wingR.position.x = 0.58;
      wingR.rotation.z = -0.38;
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.055, 8, 22), glowMat);
      halo.rotation.x = Math.PI / 2;
      halo.position.y = 0.94;
      g.add(crown, wingL, wingR, halo);
    }
  }

  // Custom Ahmad Signature Brainrots override/crown!
  if (n.includes('ahmad')) {
    const crownMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.1,
      metalness: 0.78,
      roughness: 0.2
    });
    const baseCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.3, 0.26, 8), crownMat);
    baseCrown.position.set(0, 1.56, 0);
    g.add(baseCrown);
    for (let c = 0; c < 4; c++) {
      const ang = (c / 4) * Math.PI * 2;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.26, 5), crownMat);
      spike.position.set(Math.cos(ang) * 0.28, 1.76, Math.sin(ang) * 0.28);
      g.add(spike);
    }
    const cape = new THREE.Mesh(
      new THREE.BoxGeometry(0.86, 0.92, 0.08),
      new THREE.MeshStandardMaterial({ color: 0xec4899, emissive: 0xbe185d, emissiveIntensity: 0.5 })
    );
    cape.position.set(0, 0.78, -0.46);
    cape.rotation.x = 0.16;
    g.add(cape);
  }

  // Orbiting Special Trait Props (Taco, Crab, Snowflake, Ahmad Gem, Galactic Orbit)
  const effectiveTraits = new Set<BrainrotTrait>(traits);
  if (mutation === 'taco') effectiveTraits.add('taco');
  if (mutation === 'crabbed') effectiveTraits.add('crab');
  if (mutation === 'winter') effectiveTraits.add('winter');
  if (mutation === 'ahmad') effectiveTraits.add('ahmad');

  let tIdx = 0;
  effectiveTraits.forEach((tr) => {
    const ang = (tIdx / Math.max(1, effectiveTraits.size)) * Math.PI * 2;
    const rad = 0.78;
    const prop =
      tr === 'taco'
        ? buildAbuseTacoMesh(0.55)
        : tr === 'crab'
          ? buildAbuseCrabMesh(0.48)
          : tr === 'winter'
            ? new THREE.Mesh(
                new THREE.OctahedronGeometry(0.2, 0),
                new THREE.MeshStandardMaterial({ color: 0xe0f2fe, emissive: 0x38bdf8, emissiveIntensity: 1.1 })
              )
            : new THREE.Mesh(
                new THREE.OctahedronGeometry(0.22, 0),
                new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xf59e0b, emissiveIntensity: 1.4 })
              );
    prop.position.set(Math.cos(ang) * rad, 1.38 + (tIdx % 2) * 0.24, Math.sin(ang) * rad);
    g.add(prop);
    tIdx++;
  });

  if (mutation !== 'none') {
    const aura = new THREE.Mesh(
      new THREE.RingGeometry(0.76, 1.02, 24),
      new THREE.MeshBasicMaterial({ color: accentCol, side: THREE.DoubleSide })
    );
    aura.rotation.x = -Math.PI / 2;
    aura.position.y = 0.08;
    g.add(aura);
  }

  g.scale.setScalar(pal.scale);
  return g;
}

/** 3D Golden-Shell Taco prop for "It's Raining Tacos" Admin Abuse */
export function buildAbuseTacoMesh(scale = 1): THREE.Group {
  const g = new THREE.Group();
  const shell = new THREE.Mesh(
    new THREE.CylinderGeometry(0.44, 0.44, 0.22, 12, 1, false, 0, Math.PI),
    new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xd97706, emissiveIntensity: 0.35, roughness: 0.45 })
  );
  shell.rotation.z = Math.PI / 2;
  const meat = new THREE.Mesh(
    new THREE.BoxGeometry(0.2, 0.16, 0.56),
    new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.7 })
  );
  meat.position.y = 0.14;
  const lettuce = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.1, 0.58),
    new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.45 })
  );
  lettuce.position.y = 0.22;
  const tomato = new THREE.Mesh(
    new THREE.SphereGeometry(0.08, 8, 8),
    new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.3 })
  );
  tomato.position.set(0, 0.28, 0.12);
  g.add(shell, meat, lettuce, tomato);
  g.scale.setScalar(scale);
  return g;
}

/** 3D Dancing Red Crab prop for "Crab Raid" Admin Abuse */
export function buildAbuseCrabMesh(scale = 1): THREE.Group {
  const g = new THREE.Group();
  const redMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xb91c1c, emissiveIntensity: 0.35, roughness: 0.35 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.26, 0.5), redMat);
  body.position.y = 0.26;
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), eyeMat);
  eyeL.position.set(-0.16, 0.48, 0.2);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.16;
  const clawL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.2, 0.28), redMat);
  clawL.position.set(-0.46, 0.42, 0.26);
  const clawR = clawL.clone();
  clawR.position.x = 0.46;
  for (let i = 0; i < 3; i++) {
    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.06, 0.06), redMat);
    legL.position.set(-0.42, 0.12, -0.15 + i * 0.15);
    legL.rotation.z = 0.45;
    const legR = legL.clone();
    legR.position.x = 0.42;
    legR.rotation.z = -0.45;
    g.add(legL, legR);
  }
  g.add(body, eyeL, eyeR, clawL, clawR);
  g.scale.setScalar(scale);
  return g;
}

/** 3D Expanding Golden-Rainbow Shockwave Ring for "The Ahmad Snap" */
export function buildShockwaveRingMesh(): THREE.Mesh {
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(1.0, 0.16, 10, 36),
    new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.95 })
  );
  ring.rotation.x = Math.PI / 2;
  return ring;
}

/** Massive Glowing Zone Archway for Escape Tsunami Runway */
export function buildZoneArch(
  label: string,
  pillarColor: number,
  bgHex: string,
  borderHex: string,
  spanWidth = 31,
  anisotropy = 4
): THREE.Group {
  const g = new THREE.Group();
  const pillarMat = new THREE.MeshStandardMaterial({
    color: pillarColor,
    emissive: pillarColor,
    emissiveIntensity: 0.35,
    roughness: 0.35
  });
  const half = spanWidth / 2;
  [-half, half].forEach((px) => {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.8, 5.2, 0.8), pillarMat);
    post.position.set(px, 2.6, 0);
    post.castShadow = true;
    g.add(post);
  });

  const crossbar = new THREE.Mesh(new THREE.BoxGeometry(spanWidth + 1.0, 0.6, 0.7), pillarMat);
  crossbar.position.set(0, 5.1, 0);

  const banner = new THREE.Mesh(
    new THREE.BoxGeometry(10.5, 1.45, 0.3),
    new THREE.MeshStandardMaterial({
      map: makeNumberTexture(label, {
        bg: bgHex,
        fg: '#ffffff',
        border: borderHex,
        fontSize: 38,
        anisotropy
      }),
      roughness: 0.3
    })
  );
  banner.position.set(0, 5.25, 0.35);
  g.add(crossbar, banner);
  return g;
}

/** Spinning Lucky Block Mystery Crate for Tsunami & Bonus Events */
export function buildLuckyBlock(anisotropy = 4): THREE.Group {
  const g = new THREE.Group();
  const crate = new THREE.Mesh(
    new THREE.BoxGeometry(1.15, 1.15, 1.15),
    new THREE.MeshStandardMaterial({
      map: makeNumberTexture('?', {
        bg: '#f59e0b',
        fg: '#ffffff',
        border: '#fef08a',
        fontSize: 84,
        anisotropy
      }),
      emissive: 0xd97706,
      emissiveIntensity: 0.35,
      roughness: 0.25
    })
  );
  crate.position.y = 0.85;
  crate.castShadow = true;

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.85, 0.07, 8, 22),
    new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: 0xfacc15, emissiveIntensity: 1.4 })
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.85;

  g.add(crate, ring, makeContactShadowMesh(0.7));
  return g;
}

/** Authentic Glossy Flanged Green Pipe Segment for Flappy Bird 3D */
export function buildFlappyPipeSection(height: number, flangeTop: boolean, flangeBottom: boolean): THREE.Group {
  const g = new THREE.Group();
  const pipeMat = new THREE.MeshPhysicalMaterial({
    color: 0x22c55e,
    roughness: 0.24,
    metalness: 0.12,
    clearcoat: 0.9
  });
  const rimMat = new THREE.MeshPhysicalMaterial({
    color: 0x16a34a,
    roughness: 0.2,
    metalness: 0.15,
    clearcoat: 0.95
  });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.88, Math.max(0.2, height), 18), pipeMat);
  shaft.castShadow = true;
  g.add(shaft);
  if (flangeTop) {
    const capT = new THREE.Mesh(new THREE.CylinderGeometry(1.06, 1.06, 0.38, 18), rimMat);
    capT.position.y = height / 2 - 0.15;
    g.add(capT);
  }
  if (flangeBottom) {
    const capB = new THREE.Mesh(new THREE.CylinderGeometry(1.06, 1.06, 0.38, 18), rimMat);
    capB.position.y = -height / 2 + 0.15;
    g.add(capB);
  }
  return g;
}

/** Minecraft Nether Portal Landmark for Blocky 3x3 */
export function buildNetherPortal(): THREE.Group {
  const g = new THREE.Group();
  const obsMat = new THREE.MeshStandardMaterial({ color: 0x1e1b4b, roughness: 0.75 });
  const portalMat = new THREE.MeshStandardMaterial({
    color: 0xa855f7,
    emissive: 0x9333ea,
    emissiveIntensity: 1.3,
    transparent: true,
    opacity: 0.82
  });
  const leftP = new THREE.Mesh(new THREE.BoxGeometry(0.7, 3.8, 0.7), obsMat);
  leftP.position.set(-1.35, 1.9, 0);
  const rightP = leftP.clone();
  rightP.position.x = 1.35;
  const topB = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.7, 0.7), obsMat);
  topB.position.set(0, 3.85, 0);
  const botB = topB.clone();
  botB.position.y = 0.35;
  const swirl = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 2.8), portalMat);
  swirl.position.set(0, 2.1, 0);
  const swirlBack = swirl.clone();
  swirlBack.rotation.y = Math.PI;
  g.add(leftP, rightP, topB, botB, swirl, swirlBack);
  return g;
}

/** Roblox Blade Ball Homing Crimson Energy Sphere for Mage 3x3 */
export function buildBladeBall(): THREE.Group {
  const g = new THREE.Group();
  const core = new THREE.Mesh(
    new THREE.SphereGeometry(0.52, 18, 14),
    new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xdc2626,
      emissiveIntensity: 1.7,
      roughness: 0.15
    })
  );
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.75, 0.08, 8, 22),
    new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: 0xfacc15, emissiveIntensity: 1.5 })
  );
  ring.rotation.x = Math.PI / 2;
  g.add(core, ring);
  return g;
}

/** 3D Companion Pet / Farm Animal with articulated legs/wings/head for live action */
export function buildFarmPet(
  kind:
    | 'chicken'
    | 'cow'
    | 'dog'
    | 'bee'
    | 'panda'
    | 'giraffe'
    | 'rabbit'
    | 'fox'
    | 'dragon'
    | 'unicorn'
    | 'phoenix'
    | 'quantumcat'
    | 'cosmicturtle'
): THREE.Group {
  const g = new THREE.Group();

  if (kind === 'bee') {
    const yellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35 });
    const blackMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.45 });
    const wingMat = new THREE.MeshPhysicalMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.72,
      roughness: 0.12,
      clearcoat: 1.0
    });

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 12), yellowMat);
    body.scale.set(0.9, 0.9, 1.28);
    body.position.y = 1.45;
    body.castShadow = true;

    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.18, 14), blackMat);
    stripe.rotation.x = Math.PI / 2;
    stripe.position.set(0, 1.45, -0.04);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), blackMat);
    head.position.set(0, 1.5, 0.36);

    const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.04, 0.22), wingMat);
    wingL.position.set(-0.28, 1.72, 0.02);
    const wingR = wingL.clone();
    wingR.position.x = 0.28;

    g.add(body, stripe, head, wingL, wingR, makeContactShadowMesh(0.38));
    g.userData = { wingL, wingR, head, legs: [] };
    return g;
  }

  if (kind === 'dragon') {
    const scaleMat = new THREE.MeshPhysicalMaterial({
      color: 0xe11d48,
      emissive: 0x9f1239,
      emissiveIntensity: 0.35,
      roughness: 0.24,
      clearcoat: 0.9
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.45,
      roughness: 0.25
    });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.48, 0.92), scaleMat);
    body.position.y = 1.22;
    body.castShadow = true;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.36, 0.52), scaleMat);
    head.position.set(0, 1.54, 0.52);
    const hornL = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.24, 5), goldMat);
    hornL.position.set(-0.14, 1.82, 0.44);
    const hornR = hornL.clone();
    hornR.position.x = 0.14;
    const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.06, 0.42), goldMat);
    wingL.position.set(-0.62, 1.48, -0.04);
    const wingR = wingL.clone();
    wingR.position.x = 0.62;
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.68, 6), scaleMat);
    tail.rotation.x = -Math.PI / 2;
    tail.position.set(0, 1.2, -0.78);
    g.add(body, head, hornL, hornR, wingL, wingR, tail, makeContactShadowMesh(0.55));
    g.userData = { wingL, wingR, head, legs: [] };
    return g;
  }

  if (kind === 'phoenix') {
    const fireMat = new THREE.MeshPhysicalMaterial({
      color: 0xf97316,
      emissive: 0xea580c,
      emissiveIntensity: 0.55,
      roughness: 0.2,
      clearcoat: 0.9
    });
    const flameMat = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.65,
      roughness: 0.25
    });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.38, 14, 12), fireMat);
    body.scale.set(0.95, 0.9, 1.3);
    body.position.y = 1.42;
    body.castShadow = true;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), flameMat);
    head.position.set(0, 1.72, 0.38);
    const crest = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.34, 5), fireMat);
    crest.position.set(0, 1.98, 0.34);
    const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.06, 0.44), flameMat);
    wingL.position.set(-0.66, 1.54, 0);
    const wingR = wingL.clone();
    wingR.position.x = 0.66;
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.8, 6), flameMat);
    tail.rotation.x = -Math.PI / 2.2;
    tail.position.set(0, 1.32, -0.68);
    g.add(body, head, crest, wingL, wingR, tail, makeContactShadowMesh(0.48));
    g.userData = { wingL, wingR, head, legs: [] };
    return g;
  }

  if (kind === 'unicorn') {
    const coatMat = new THREE.MeshPhysicalMaterial({ color: 0xfdf4ff, roughness: 0.32, clearcoat: 0.6 });
    const maneMat = new THREE.MeshStandardMaterial({
      color: 0xec4899,
      emissive: 0xa855f7,
      emissiveIntensity: 0.35,
      roughness: 0.3
    });
    const hornMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.55,
      metalness: 0.5
    });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.48, 0.96), coatMat);
    body.position.y = 0.64;
    body.castShadow = true;
    const neck = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.42, 0.28), coatMat);
    neck.position.set(0, 0.96, 0.36);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.3, 0.46), coatMat);
    head.position.set(0, 1.18, 0.5);
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.42, 8), hornMat);
    horn.rotation.x = 0.35;
    horn.position.set(0, 1.44, 0.64);
    const mane = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.44, 0.24), maneMat);
    mane.position.set(0, 1.08, 0.26);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.34, 0.26), maneMat);
    tail.position.set(0, 0.62, -0.58);
    const legs: THREE.Mesh[] = [];
    [-0.18, 0.18].forEach((lx) => {
      [-0.32, 0.32].forEach((lz) => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.42, 0.13), maneMat);
        leg.position.set(lx, 0.21, lz);
        g.add(leg);
        legs.push(leg);
      });
    });
    g.add(body, neck, head, horn, mane, tail, makeContactShadowMesh(0.55));
    g.userData = { head, legs };
    return g;
  }

  if (kind === 'quantumcat') {
    const qMat = new THREE.MeshPhysicalMaterial({
      color: 0x06b6d4,
      emissive: 0x0891b2,
      emissiveIntensity: 0.45,
      roughness: 0.15,
      clearcoat: 1.0
    });
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0x67e8f9,
      emissive: 0x22d3ee,
      emissiveIntensity: 0.7
    });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.38, 0.72), qMat);
    body.position.y = 0.54;
    body.castShadow = true;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.36, 0.38), qMat);
    head.position.set(0, 0.84, 0.36);
    [-0.14, 0.14].forEach((ex) => {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.2, 4), ringMat);
      ear.position.set(ex, 1.1, 0.36);
      g.add(ear);
    });
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.045, 8, 24), ringMat);
    halo.rotation.x = Math.PI / 2;
    halo.position.y = 0.65;
    const legs: THREE.Mesh[] = [];
    [-0.16, 0.16].forEach((lx) => {
      [-0.22, 0.22].forEach((lz) => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.32, 0.12), ringMat);
        leg.position.set(lx, 0.16, lz);
        g.add(leg);
        legs.push(leg);
      });
    });
    g.add(body, head, halo, makeContactShadowMesh(0.5));
    g.userData = { head, legs, halo };
    return g;
  }

  if (kind === 'cosmicturtle') {
    const shellMat = new THREE.MeshPhysicalMaterial({
      color: 0x4c1d95,
      emissive: 0x7c3aed,
      emissiveIntensity: 0.45,
      roughness: 0.2,
      clearcoat: 1.0
    });
    const starMat = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xfacc15,
      emissiveIntensity: 0.6
    });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.4 });
    const shell = new THREE.Mesh(
      new THREE.SphereGeometry(0.54, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2),
      shellMat
    );
    shell.scale.set(1.05, 0.9, 1.25);
    shell.position.y = 0.26;
    shell.castShadow = true;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.07, 8, 22), starMat);
    rim.rotation.x = Math.PI / 2;
    rim.scale.set(1.05, 1.25, 1);
    rim.position.y = 0.26;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), skinMat);
    head.position.set(0, 0.38, 0.68);
    const legs: THREE.Mesh[] = [];
    [-0.36, 0.36].forEach((lx) => {
      [-0.3, 0.3].forEach((lz) => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 0.22), skinMat);
        leg.position.set(lx, 0.11, lz);
        g.add(leg);
        legs.push(leg);
      });
    });
    g.add(shell, rim, head, makeContactShadowMesh(0.65));
    g.userData = { head, legs, halo: rim };
    return g;
  }

  const isCow = kind === 'cow';
  const isDog = kind === 'dog';
  const isPanda = kind === 'panda';
  const isGiraffe = kind === 'giraffe';
  const isRabbit = kind === 'rabbit';
  const isFox = kind === 'fox';

  const bodyCol = isCow
    ? 0xf8fafc
    : isDog
      ? 0xd97706
      : isPanda
        ? 0xffffff
        : isGiraffe
          ? 0xfacc15
          : isRabbit
            ? 0xfdf4ff
            : isFox
              ? 0xea580c
              : 0xfef3c7;
  const spotCol = isCow
    ? 0x1e293b
    : isDog
      ? 0x78350f
      : isPanda
        ? 0x0f172a
        : isGiraffe
          ? 0xb45309
          : isRabbit
            ? 0xf472b6
            : isFox
              ? 0xf8fafc
              : 0xef4444;
  const bodyMat = new THREE.MeshStandardMaterial({ color: bodyCol, roughness: 0.58 });
  const spotMat = new THREE.MeshStandardMaterial({ color: spotCol, roughness: 0.58 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a });

  const body = new THREE.Mesh(
    new THREE.BoxGeometry(
      isCow || isGiraffe ? 0.82 : isDog || isFox ? 0.56 : 0.46,
      isCow ? 0.55 : isDog || isFox ? 0.44 : 0.4,
      isCow || isGiraffe ? 1.08 : isDog || isFox ? 0.82 : 0.56
    ),
    bodyMat
  );
  body.position.y = isGiraffe ? 0.82 : isDog || isFox ? 0.54 : 0.46;
  body.castShadow = true;

  const head = new THREE.Mesh(
    new THREE.BoxGeometry(isDog || isFox ? 0.42 : 0.38, 0.38, isDog || isFox ? 0.46 : 0.38),
    bodyMat
  );
  head.position.set(
    0,
    isGiraffe ? 1.48 : isDog || isFox ? 0.82 : 0.7,
    isCow || isGiraffe ? 0.58 : isDog || isFox ? 0.46 : 0.32
  );

  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), eyeMat);
  eyeL.position.set(-0.12, head.position.y + 0.05, head.position.z + 0.21);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.12;
  g.add(eyeL, eyeR);

  if (isGiraffe) {
    const neck = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.62, 0.24), bodyMat);
    neck.position.set(0, 1.15, 0.46);
    g.add(neck);
  }
  if (kind === 'chicken') {
    const beak = new THREE.Mesh(
      new THREE.ConeGeometry(0.08, 0.18, 6),
      new THREE.MeshStandardMaterial({ color: 0xf97316 })
    );
    beak.rotation.x = Math.PI / 2;
    beak.position.set(0, 0.7, 0.58);
    const comb = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.2), spotMat);
    comb.position.set(0, 0.94, 0.34);
    g.add(beak, comb);
  } else if (isRabbit) {
    [-0.1, 0.1].forEach((ex) => {
      const ear = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.42, 0.1), bodyMat);
      ear.position.set(ex, 1.06, 0.26);
      g.add(ear);
    });
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), spotMat);
    puff.position.set(0, 0.48, -0.34);
    g.add(puff);
  } else if (isFox) {
    [-0.14, 0.14].forEach((ex) => {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.22, 4), bodyMat);
      ear.position.set(ex, 1.08, 0.42);
      g.add(ear);
    });
    const brushTail = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.56), spotMat);
    brushTail.position.set(0, 0.66, -0.62);
    brushTail.rotation.x = 0.35;
    g.add(brushTail);
  } else if (isDog) {
    const collar = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.12, 0.16),
      new THREE.MeshStandardMaterial({ color: 0xef4444 })
    );
    collar.position.set(0, 0.66, 0.34);
    const earL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.22, 0.14), spotMat);
    earL.position.set(-0.22, 0.86, 0.44);
    const earR = earL.clone();
    earR.position.x = 0.22;
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.32), spotMat);
    tail.position.set(0, 0.7, -0.48);
    tail.rotation.x = 0.55;
    g.add(collar, earL, earR, tail);
  } else {
    const patch = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.35), spotMat);
    patch.position.set(0.18, body.position.y + 0.12, 0.04);
    g.add(patch);
    if (isCow) {
      [-0.14, 0.14].forEach((hx) => {
        const horn = new THREE.Mesh(
          new THREE.ConeGeometry(0.055, 0.18, 6),
          new THREE.MeshStandardMaterial({ color: 0xfef3c7 })
        );
        horn.position.set(hx, 0.96, 0.58);
        g.add(horn);
      });
    }
  }

  const legs: THREE.Mesh[] = [];
  [-0.2, 0.2].forEach((lx) => {
    [-0.24, 0.24].forEach((lz) => {
      const leg = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, isGiraffe ? 0.65 : 0.32, 0.14),
        spotMat
      );
      leg.position.set(lx, isGiraffe ? 0.32 : 0.16, lz);
      g.add(leg);
      legs.push(leg);
    });
  });

  g.add(body, head, makeContactShadowMesh(0.55));
  g.userData = { head, legs };
  return g;
}

/** 3D Stone Koi Pond for Carpenter Upgrade in 3x3 Garden */
export function buildWaterPond(): THREE.Group {
  const g = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.85 });
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: 0x0ea5e9,
    roughness: 0.12,
    metalness: 0.1,
    clearcoat: 0.95
  });

  const rim = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.26, 10, 24), stoneMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.16;

  const water = new THREE.Mesh(new THREE.CylinderGeometry(2.05, 2.05, 0.12, 24), waterMat);
  water.position.y = 0.1;

  const koiMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.3 });
  const fish1 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.45), koiMat);
  fish1.position.set(0.8, 0.18, 0);
  const fish2 = new THREE.Mesh(
    new THREE.BoxGeometry(0.2, 0.12, 0.4),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.3 })
  );
  fish2.position.set(-0.8, 0.18, 0.3);

  g.add(rim, water, fish1, fish2);
  g.userData = { fish1, fish2 };
  return g;
}

/** 3D Gold Treasure Chest */
export function buildTreasureChest(): THREE.Group {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.75 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.85, roughness: 0.2 });

  const base = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.58, 0.78), wood);
  base.position.y = 0.29;
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.39, 1.1, 12, 1, false, 0, Math.PI), wood);
  lid.rotation.z = Math.PI / 2;
  lid.rotation.y = Math.PI / 2;
  lid.position.y = 0.58;
  const lock = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.24, 0.12), gold);
  lock.position.set(0, 0.54, 0.42);
  const bandL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.66, 0.84), gold);
  bandL.position.set(-0.36, 0.36, 0);
  const bandR = bandL.clone();
  bandR.position.x = 0.36;

  g.add(base, lid, lock, bandL, bandR);
  return g;
}

/** Sleek Aerodynamic Subway Surfers 3D Train Car with sloped nose, pantograph & rooftop AC pods */
export function buildSubwayTrain(colorHex = 0xdc2626): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshPhysicalMaterial({ color: colorHex, metalness: 0.68, roughness: 0.2, clearcoat: 0.9 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.84, roughness: 0.2 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.6, roughness: 0.45 });
  const winMat = new THREE.MeshStandardMaterial({
    color: 0xbae6fd,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.55,
    metalness: 0.78,
    roughness: 0.1
  });
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.3 });
  const lightMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfacc15,
    emissiveIntensity: 2.3
  });

  const body = new THREE.Mesh(new THREE.BoxGeometry(2.38, 2.48, 8.6), bodyMat);
  body.position.y = 1.38;
  body.castShadow = true;

  // Aerodynamic sloped front cab
  const nose = new THREE.Mesh(new THREE.BoxGeometry(2.34, 2.28, 0.75), bodyMat);
  nose.position.set(0, 1.3, 4.46);
  nose.rotation.x = -0.14;

  const sideStripe = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.24, 8.95), stripeMat);
  sideStripe.position.set(0, 0.88, 0.1);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(2.44, 0.24, 9.0), roofMat);
  roof.position.y = 2.66;
  [-2.6, 0, 2.6].forEach((az) => {
    const acPod = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.22, 1.4), roofMat);
    acPod.position.set(0, 2.86, az);
    g.add(acPod);
  });

  // Overhead pantograph frame
  const panto = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.04, 6, 8), darkMat);
  panto.position.set(0, 3.02, -1.3);
  g.add(panto);

  const cabinGlass = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.86, 0.12), winMat);
  cabinGlass.position.set(0, 1.78, 4.78);
  cabinGlass.rotation.x = -0.14;
  const destLed = new THREE.Mesh(
    new THREE.BoxGeometry(1.3, 0.22, 0.12),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x06b6d4, emissiveIntensity: 1.8 })
  );
  destLed.position.set(0, 2.38, 4.7);

  const headL = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.16, 12), lightMat);
  headL.rotation.x = Math.PI / 2;
  headL.position.set(-0.76, 0.74, 4.82);
  const headR = headL.clone();
  headR.position.x = 0.76;

  const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.44, 0.35, 0.28), darkMat);
  bumper.position.set(0, 0.28, 4.78);

  [-2.4, 0, 2.4].forEach((wz) => {
    [-1.2, 1.2].forEach((wx) => {
      const sw = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.8, 1.5), winMat);
      sw.position.set(wx, 1.76, wz);
      g.add(sw);
    });
  });

  const wGeo = new THREE.CylinderGeometry(0.3, 0.3, 0.22, 12);
  wGeo.rotateZ(Math.PI / 2);
  [-2.8, -1.2, 1.2, 2.8].forEach((wz) => {
    [-1.16, 1.16].forEach((wx) => {
      const w = new THREE.Mesh(wGeo, darkMat);
      w.position.set(wx, 0.28, wz);
      g.add(w);
    });
  });

  g.add(body, nose, sideStripe, roof, cabinGlass, destLed, headL, headR, bumper, makeContactShadowMesh(2.25));
  return g;
}

/** Subway Surfers 3D Hoverboard shield prop with neon thrusters */
export function buildHoverboardMesh(colorHex = 0x06b6d4): THREE.Group {
  const g = new THREE.Group();
  const deckMat = new THREE.MeshPhysicalMaterial({
    color: colorHex,
    metalness: 0.7,
    roughness: 0.18,
    clearcoat: 1.0
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 1.8
  });

  const deck = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.08, 1.6), deckMat);
  const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.425, 0.425, 0.08, 16), deckMat);
  nose.scale.set(1, 1, 0.8);
  nose.position.set(0, 0, 0.8);
  const tail = nose.clone();
  tail.position.z = -0.8;

  // Neon underglow strip
  const strip = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.04, 1.45), glowMat);
  strip.position.y = -0.04;

  // Twin jet nozzles
  [-0.22, 0.22].forEach((nx) => {
    const nozzle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.12, 0.2, 10),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.8 })
    );
    nozzle.position.set(nx, -0.04, -0.85);
    const plume = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.28, 8), glowMat);
    plume.rotation.x = -Math.PI / 2;
    plume.position.set(nx, -0.04, -1.02);
    g.add(nozzle, plume);
  });

  g.add(deck, nose, tail, strip);
  return g;
}

/** Subway Surfers 3D Wooden Barricade hurdle to jump over */
export function buildSubwayHurdle(): THREE.Group {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85 });
  const barMat = new THREE.MeshStandardMaterial({
    map: makeCheckerBoardTexture('#ef4444', '#f8fafc', 4),
    roughness: 0.4
  });

  [-1.1, 1.1].forEach((px) => {
    const leg1 = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.1, 0.14), woodMat);
    leg1.rotation.z = px < 0 ? 0.2 : -0.2;
    leg1.position.set(px, 0.52, 0);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.7), woodMat);
    foot.position.set(px * 1.1, 0.04, 0);
    g.add(leg1, foot);
  });

  const plankTop = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.32, 0.08), barMat);
  plankTop.position.set(0, 0.85, 0);
  const plankBot = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.24, 0.08), barMat);
  plankBot.position.set(0, 0.42, 0);

  g.add(plankTop, plankBot, makeContactShadowMesh(1.1));
  return g;
}

/** Subway Surfers 3D Coin Magnet Pickup */
export function buildCoinMagnetMesh(): THREE.Group {
  const g = new THREE.Group();
  const redMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.3 });
  const silverMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, metalness: 0.85, roughness: 0.2 });

  const arc = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.12, 10, 20, Math.PI), redMat);
  arc.rotation.z = Math.PI;
  arc.position.y = 0.48;

  [-0.48, 0.48].forEach((tx) => {
    const pole = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.32, 0.24), redMat);
    pole.position.set(tx, 0.32, 0);
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.18, 0.25), silverMat);
    tip.position.set(tx, 0.09, 0);
    g.add(pole, tip);
  });

  const spark = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.16, 0),
    new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 1.8 })
  );
  spark.position.set(0, 0.15, 0);

  g.add(arc, spark);
  return g;
}

/** Need for Speed 3D Police Cruiser with Flashing Siren Lights */
export function buildPoliceCar(): {
  group: THREE.Group;
  sirenRed: THREE.Mesh;
  sirenBlue: THREE.Mesh;
} {
  const group = new THREE.Group();
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 });
  const blackMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, metalness: 0.8, roughness: 0.15 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.46, 3.2), blackMat);
  body.position.y = 0.45;
  const doorWhite = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.38, 1.4), whiteMat);
  doorWhite.position.set(0, 0.45, 0);

  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.44, 1.5), glassMat);
  cab.position.set(0, 0.88, 0.05);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.08, 1.35), whiteMat);
  roof.position.set(0, 1.12, 0.05);

  // Rooftop Emergency Siren Light Bar
  const sirenBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.88, 0.08, 0.16),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.8 })
  );
  sirenBar.position.set(0, 1.2, 0.05);

  const sirenRed = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.12, 0.18),
    new THREE.MeshStandardMaterial({ color: 0xff0000, emissive: 0xef4444, emissiveIntensity: 2.2 })
  );
  sirenRed.position.set(-0.25, 1.24, 0.05);

  const sirenBlue = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.12, 0.18),
    new THREE.MeshStandardMaterial({ color: 0x0066ff, emissive: 0x3b82f6, emissiveIntensity: 2.2 })
  );
  sirenBlue.position.set(0.25, 1.24, 0.05);

  const bumperFront = new THREE.Mesh(
    new THREE.BoxGeometry(1.7, 0.28, 0.22),
    new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.8 })
  );
  bumperFront.position.set(0, 0.36, -1.62);

  // 4 Wheels
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.9 });
  const wGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.22, 14);
  wGeo.rotateZ(Math.PI / 2);
  [-0.95, 0.95].forEach((wz) => {
    [-0.82, 0.82].forEach((wx) => {
      const w = new THREE.Mesh(wGeo, tireMat);
      w.position.set(wx, 0.28, wz);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.24, 10), rimMat);
      hub.rotateZ(Math.PI / 2);
      w.add(hub);
      group.add(w);
    });
  });

  group.add(body, doorWhite, cab, roof, sirenBar, sirenRed, sirenBlue, bumperFront, makeContactShadowMesh(1.6));
  return { group, sirenRed, sirenBlue };
}

/** Authentic Minecraft 3D Creeper Model */
export function buildCreeperModel(): {
  group: THREE.Group;
  head: THREE.Mesh;
  bodyMat: THREE.MeshStandardMaterial;
} {
  const group = new THREE.Group();
  const creeperCanvas = document.createElement('canvas');
  creeperCanvas.width = 128;
  creeperCanvas.height = 128;
  const ctx = creeperCanvas.getContext('2d')!;
  ctx.fillStyle = '#22c55e';
  ctx.fillRect(0, 0, 128, 128);
  // Pixelated camo green spots
  const greens = ['#16a34a', '#15803d', '#4ade80', '#14532d'];
  for (let i = 0; i < 64; i++) {
    ctx.fillStyle = greens[i % greens.length];
    ctx.fillRect(((i * 37) % 128) - 4, ((i * 59) % 128) - 4, 16, 16);
  }
  // Creeper frown face on front
  ctx.fillStyle = '#052e16';
  // Eyes
  ctx.fillRect(24, 32, 24, 24);
  ctx.fillRect(80, 32, 24, 24);
  // Center nose bridge
  ctx.fillRect(48, 56, 32, 32);
  // Frown sides
  ctx.fillRect(36, 68, 16, 44);
  ctx.fillRect(76, 68, 16, 44);

  const creeperTex = new THREE.CanvasTexture(creeperCanvas);
  creeperTex.colorSpace = THREE.SRGBColorSpace;
  creeperTex.magFilter = THREE.NearestFilter;

  const bodyMat = new THREE.MeshStandardMaterial({ map: creeperTex, roughness: 0.65 });

  // Vertical body
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.72, 1.25, 0.44), bodyMat);
  body.position.y = 1.05;
  body.castShadow = true;

  // Head
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.78, 0.78), bodyMat);
  head.position.y = 1.95;
  head.castShadow = true;

  // 4 stubby feet
  const footGeo = new THREE.BoxGeometry(0.34, 0.45, 0.36);
  [-0.2, 0.2].forEach((fx) => {
    [-0.18, 0.18].forEach((fz) => {
      const foot = new THREE.Mesh(footGeo, bodyMat);
      foot.position.set(fx, 0.225, fz);
      group.add(foot);
    });
  });

  group.add(body, head, makeContactShadowMesh(0.6));
  return { group, head, bodyMat };
}

/** Crisp Beveled Glossy 3D Tetromino Geometries */
export function buildTetromino(
  type: 'I' | 'O' | 'T' | 'S' | 'Z' | 'J' | 'L',
  size = 0.7
): THREE.Group {
  const g = new THREE.Group();
  const colors: Record<string, number> = {
    I: 0x06b6d4, // Cyan
    O: 0xfacc15, // Yellow
    T: 0xa855f7, // Purple
    S: 0x22c55e, // Green
    Z: 0xef4444, // Red
    J: 0x3b82f6, // Blue
    L: 0xf97316  // Orange
  };
  const hex = colors[type] || 0x06b6d4;
  const mat = new THREE.MeshPhysicalMaterial({
    color: hex,
    emissive: hex,
    emissiveIntensity: 0.18,
    metalness: 0.28,
    roughness: 0.18,
    clearcoat: 0.95
  });
  const bevelMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: hex,
    emissiveIntensity: 0.3,
    roughness: 0.2,
    transparent: true,
    opacity: 0.38
  });

  const layouts: Record<string, Array<[number, number]>> = {
    I: [[-1, 0], [0, 0], [1, 0], [2, 0]],
    O: [[0, 0], [1, 0], [0, 1], [1, 1]],
    T: [[-1, 0], [0, 0], [1, 0], [0, 1]],
    S: [[-1, 0], [0, 0], [0, 1], [1, 1]],
    Z: [[-1, 1], [0, 1], [0, 0], [1, 0]],
    J: [[-1, 1], [-1, 0], [0, 0], [1, 0]],
    L: [[-1, 0], [0, 0], [1, 0], [1, 1]]
  };

  const coords = layouts[type] || layouts.I;
  const cubeGeo = new THREE.BoxGeometry(size * 0.94, size * 0.94, size * 0.94);
  const innerGeo = new THREE.BoxGeometry(size * 0.62, size * 0.62, size * 0.98);
  coords.forEach(([cx, cy]) => {
    const block = new THREE.Mesh(cubeGeo, mat);
    block.position.set(cx * size, cy * size, 0);
    block.castShadow = true;
    const core = new THREE.Mesh(innerGeo, bevelMat);
    block.add(core);
    g.add(block);
  });

  return g;
}

/** Authentic Arkanoid 3D Vaus Capsule Paddle */
export function buildArkanoidPaddle(length = 3.4): {
  group: THREE.Group;
  cannons: THREE.Group;
} {
  const group = new THREE.Group();
  const silverMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.88, roughness: 0.16 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, metalness: 0.45, roughness: 0.3 });
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 1.6
  });

  // Cylinder center with hemispherical ends
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, length - 0.56, 18), silverMat);
  body.rotation.z = Math.PI / 2;
  body.position.y = 0.28;

  const redRing = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, length * 0.45, 18), redMat);
  redRing.rotation.z = Math.PI / 2;
  redRing.position.y = 0.28;

  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.65, 12), coreMat);
  core.rotation.z = Math.PI / 2;
  core.position.set(0, 0.28, 0.24);

  const capGeo = new THREE.SphereGeometry(0.28, 16, 12);
  const capL = new THREE.Mesh(capGeo, silverMat);
  capL.position.set(-(length - 0.56) / 2, 0.28, 0);
  const capR = new THREE.Mesh(capGeo, silverMat);
  capR.position.set((length - 0.56) / 2, 0.28, 0);

  // Twin Laser Cannons (Equipped on [L] powerup)
  const cannons = new THREE.Group();
  cannons.visible = false;
  const cannonMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.85 });
  [-length / 2 + 0.2, length / 2 - 0.2].forEach((cx) => {
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.08, 0.65, 8), cannonMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(cx, 0.35, -0.25);
    cannons.add(barrel);
  });

  group.add(body, redRing, core, capL, capR, cannons, makeContactShadowMesh(length * 0.55));
  return { group, cannons };
}

/** Arkanoid Falling Powerup Capsule ([L], [M], [E]) */
export function buildPowerupCapsule(type: 'L' | 'M' | 'E'): THREE.Group {
  const g = new THREE.Group();
  const colors: Record<string, number> = {
    L: 0xef4444, // Red = Laser
    M: 0x3b82f6, // Blue = Multi-ball
    E: 0x22c55e  // Green = Expand
  };
  const hex = colors[type] || 0xfacc15;
  const capMat = new THREE.MeshPhysicalMaterial({
    color: hex,
    metalness: 0.55,
    roughness: 0.2,
    clearcoat: 1.0
  });

  const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.45, 14), capMat);
  cyl.rotation.z = Math.PI / 2;

  const tipL = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), capMat);
  tipL.position.x = -0.22;
  const tipR = tipL.clone();
  tipR.position.x = 0.22;

  const badge = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.28, 0.46),
    new THREE.MeshStandardMaterial({
      map: makeNumberTexture(type, {
        bg: '#0f172a',
        fg: '#ffffff',
        border: '#ffffff',
        fontSize: 72
      })
    })
  );

  g.add(cyl, tipL, tipR, badge);
  return g;
}

/** Subway Surfers Inspector Guard & Hound chasing behind the player */
export function buildSubwayGuard(): { group: THREE.Group; legL: THREE.Mesh; legR: THREE.Mesh; dog: THREE.Group } {
  const group = new THREE.Group();
  const navyMat = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.55 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xfdba74, roughness: 0.45 });
  const hatMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.75, roughness: 0.2 });

  const legL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.72, 0.34), navyMat);
  legL.position.set(-0.2, 0.36, 0);
  const legR = legL.clone();
  legR.position.x = 0.2;

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.86, 0.52), navyMat);
  torso.position.y = 1.15;
  const badge = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.2, 0.06), goldMat);
  badge.position.set(0.24, 1.25, -0.28);

  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.42, 16), skinMat);
  head.position.y = 1.8;
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.16, 16), hatMat);
  cap.position.y = 2.04;
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 0.26), hatMat);
  visor.position.set(0, 1.98, -0.22);

  // Flashlight in hand
  const torch = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.05, 0.38, 10), goldMat);
  torch.rotation.x = Math.PI / 2.2;
  torch.position.set(0.56, 1.15, -0.35);

  // Police Dog beside the guard
  const dog = new THREE.Group();
  const dogMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.65 });
  const dBody = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.36, 0.72), dogMat);
  dBody.position.y = 0.42;
  const dHead = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.3, 0.34), dogMat);
  dHead.position.set(0, 0.62, -0.38);
  const dCollar = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.1, 0.14), new THREE.MeshStandardMaterial({ color: 0xef4444 }));
  dCollar.position.set(0, 0.56, -0.22);
  dog.add(dBody, dHead, dCollar);
  dog.position.set(0.88, 0, -0.2);

  group.add(legL, legR, torso, badge, head, cap, visor, torch, dog, makeContactShadowMesh(0.8));
  return { group, legL, legR, dog };
}

/** Subway Surfers Overhead Sign Barrier (Must Duck/Roll under with S / ArrowDown!) */
export function buildSubwayOverheadSign(): THREE.Group {
  const g = new THREE.Group();
  const postMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.7, roughness: 0.3 });
  const signMat = new THREE.MeshStandardMaterial({
    map: makeCheckerBoardTexture('#f59e0b', '#1e293b', 4),
    roughness: 0.4
  });
  [-1.25, 1.25].forEach((px) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 2.75, 10), postMat);
    post.position.set(px, 1.375, 0);
    g.add(post);
  });
  const beam = new THREE.Mesh(new THREE.BoxGeometry(2.65, 1.05, 0.28), signMat);
  beam.position.set(0, 2.05, 0);
  beam.castShadow = true;
  g.add(beam);
  return g;
}

/** Subway Surfers Inclined Train Ramp leading onto train rooftops */
export function buildTrainRamp(): THREE.Group {
  const g = new THREE.Group();
  const rampMat = new THREE.MeshStandardMaterial({
    map: makeCheckerBoardTexture('#facc15', '#334155', 3),
    roughness: 0.55
  });
  const plank = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.18, 5.4), rampMat);
  plank.rotation.x = 0.46;
  plank.position.set(0, 1.22, 0);
  plank.castShadow = true;
  g.add(plank);
  return g;
}

/** Need for Speed Semi-Truck Cargo Rig obstacle */
export function buildSemiTruck(cabHex = 0x2563eb): THREE.Group {
  const g = new THREE.Group();
  const cabMat = new THREE.MeshStandardMaterial({ color: cabHex, metalness: 0.55, roughness: 0.28 });
  const trailerMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.45 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: cabHex, roughness: 0.4 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.85 });

  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.45, 1.55), cabMat);
  cab.position.set(0, 1.02, 1.75);
  cab.castShadow = true;
  const glass = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.52, 0.1), new THREE.MeshStandardMaterial({ color: 0x38bdf8, metalness: 0.8 }));
  glass.position.set(0, 1.32, 2.52);

  const trailer = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.95, 4.4), trailerMat);
  trailer.position.set(0, 1.32, -1.35);
  trailer.castShadow = true;
  const sideStripe = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.28, 4.2), stripeMat);
  sideStripe.position.set(0, 1.32, -1.35);

  const wGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.24, 12);
  wGeo.rotateZ(Math.PI / 2);
  [1.75, -0.6, -2.5].forEach((wz) => {
    [-0.92, 0.92].forEach((wx) => {
      const w = new THREE.Mesh(wGeo, tireMat);
      w.position.set(wx, 0.34, wz);
      g.add(w);
    });
  });

  g.add(cab, glass, trailer, sideStripe, makeContactShadowMesh(2.2));
  return g;
}

/** Need for Speed Glowing Blue Nitro Bottle Pickup */
export function buildNitroBottle(): THREE.Group {
  const g = new THREE.Group();
  const tankMat = new THREE.MeshPhysicalMaterial({
    color: 0x06b6d4,
    emissive: 0x0284c7,
    emissiveIntensity: 0.9,
    metalness: 0.65,
    roughness: 0.18,
    clearcoat: 1.0
  });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.82, 14), tankMat);
  body.position.y = 0.65;
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.22, 0.22, 12), tankMat);
  neck.position.y = 1.15;
  const valve = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.14, 0.14),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.8 })
  );
  valve.position.y = 1.32;
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.45, 0.05, 8, 18),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x22d3ee, emissiveIntensity: 1.5 })
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.18;
  g.add(body, neck, valve, ring);
  return g;
}

/** Need for Speed Police Roadblock Barricade with Red Flares */
export function buildRoadblockBarrier(): THREE.Group {
  const g = new THREE.Group();
  const barMat = new THREE.MeshStandardMaterial({
    map: makeCheckerBoardTexture('#dc2626', '#f8fafc', 4),
    roughness: 0.4
  });
  const plank = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.55, 0.28), barMat);
  plank.position.y = 0.78;
  const legL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.95, 0.6), new THREE.MeshStandardMaterial({ color: 0x1e293b }));
  legL.position.set(-1.05, 0.475, 0);
  const legR = legL.clone();
  legR.position.x = 1.05;
  const flareMat = new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xef4444, emissiveIntensity: 2.0 });
  [-0.9, 0.9].forEach((fx) => {
    const fl = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), flareMat);
    fl.position.set(fx, 1.15, 0);
    g.add(fl);
  });
  g.add(plank, legL, legR, makeContactShadowMesh(1.1));
  return g;
}

/** Articulated 3D Storm Duck Hero with flapping wings, explorer scarf, bill & webbed feet */
export function buildDuckActor(): {
  group: THREE.Group;
  wingL: THREE.Mesh;
  wingR: THREE.Mesh;
  legL: THREE.Mesh;
  legR: THREE.Mesh;
  head: THREE.Group;
} {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.42 });
  const bellyMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.48 });
  const orangeMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.35 });
  const scarfMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.5 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.15 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25 });

  const body = new THREE.Mesh(new THREE.SphereGeometry(0.46, 16, 14), bodyMat);
  body.scale.set(0.95, 0.85, 1.25);
  body.position.set(0, 0.58, 0);
  body.castShadow = true;

  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.34, 8), bodyMat);
  tail.rotation.x = -Math.PI / 3;
  tail.position.set(0, 0.72, -0.58);

  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.08, 8, 16), scarfMat);
  scarf.rotation.x = Math.PI / 2;
  scarf.position.set(0, 0.94, 0.24);

  const head = new THREE.Group();
  head.position.set(0, 1.15, 0.28);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 14), bellyMat);
  skull.castShadow = true;
  const bill = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.09, 0.3), orangeMat);
  bill.position.set(0, -0.05, 0.36);
  const crest = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.2, 6), bodyMat);
  crest.position.set(0, 0.34, -0.04);
  crest.rotation.x = -0.3;
  [-0.14, 0.14].forEach((ex) => {
    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), whiteMat);
    sclera.position.set(ex, 0.08, 0.26);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), eyeMat);
    pupil.position.set(ex, 0.08, 0.32);
    head.add(sclera, pupil);
  });
  head.add(skull, bill, crest);

  const wingGeo = new THREE.BoxGeometry(0.12, 0.32, 0.52);
  const wingL = new THREE.Mesh(wingGeo, bodyMat);
  wingL.position.set(-0.46, 0.62, 0);
  const wingR = new THREE.Mesh(wingGeo, bodyMat);
  wingR.position.set(0.46, 0.62, 0);

  const footGeo = new THREE.BoxGeometry(0.22, 0.12, 0.34);
  const legL = new THREE.Mesh(footGeo, orangeMat);
  legL.position.set(-0.2, 0.08, 0.08);
  const legR = new THREE.Mesh(footGeo, orangeMat);
  legR.position.set(0.2, 0.08, 0.08);

  group.add(body, tail, scarf, head, wingL, wingR, legL, legR, makeContactShadowMesh(0.58));
  return { group, wingL, wingR, legL, legR, head };
}

/** 3D Collectible Egg with Lathe silhouette and rarity material */
export function buildEggMesh(
  tier: 'common' | 'spotted' | 'crystal' | 'gold' | 'rainbow'
): THREE.Group {
  const g = new THREE.Group();
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    const ang = t * Math.PI;
    const r = Math.sin(ang) * (0.34 - 0.09 * t);
    pts.push(new THREE.Vector2(Math.max(0.001, r), t * 0.72));
  }
  const eggGeo = new THREE.LatheGeometry(pts, 16);
  const colorMap: Record<typeof tier, { col: number; em: number; metal: number; rough: number }> = {
    common: { col: 0xf1f5f9, em: 0x000000, metal: 0.05, rough: 0.55 },
    spotted: { col: 0x38bdf8, em: 0x0369a1, metal: 0.1, rough: 0.4 },
    crystal: { col: 0xc084fc, em: 0x7c3aed, metal: 0.45, rough: 0.15 },
    gold: { col: 0xfacc15, em: 0xca8a04, metal: 0.85, rough: 0.18 },
    rainbow: { col: 0xf472b6, em: 0xdb2777, metal: 0.65, rough: 0.14 }
  };
  const cfg = colorMap[tier];
  const shellMat = new THREE.MeshStandardMaterial({
    color: cfg.col,
    emissive: cfg.em,
    emissiveIntensity: tier === 'common' ? 0 : 0.4,
    metalness: cfg.metal,
    roughness: cfg.rough
  });
  const egg = new THREE.Mesh(eggGeo, shellMat);
  egg.position.y = 0.06;
  egg.castShadow = true;
  g.add(egg);

  if (tier === 'spotted' || tier === 'rainbow') {
    const spotMat = new THREE.MeshStandardMaterial({
      color: tier === 'rainbow' ? 0x22d3ee : 0xfef08a,
      emissive: tier === 'rainbow' ? 0x06b6d4 : 0x000000,
      emissiveIntensity: 0.5,
      roughness: 0.3
    });
    for (let s = 0; s < 4; s++) {
      const a = (s / 4) * Math.PI * 2;
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), spotMat);
      dot.position.set(Math.cos(a) * 0.27, 0.32 + (s % 2) * 0.16, Math.sin(a) * 0.27);
      g.add(dot);
    }
  }
  if (tier === 'gold' || tier === 'rainbow' || tier === 'crystal') {
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.42, 0.04, 8, 20),
      new THREE.MeshStandardMaterial({ color: cfg.col, emissive: cfg.col, emissiveIntensity: 0.8 })
    );
    halo.rotation.x = Math.PI / 2;
    halo.position.y = 0.08;
    g.add(halo);
  }
  return g;
}

/** Patrolling Farm Guard Robot with red detection cone for Egg Hunter 3D */
export function buildGuardBot(): { group: THREE.Group; cone: THREE.Mesh } {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, metalness: 0.5, roughness: 0.35 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.6 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 1.4 });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 0.72, 12), bodyMat);
  base.position.y = 0.56;
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.42, 0.48), darkMat);
  head.position.y = 1.15;
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.14, 0.08), eyeMat);
  visor.position.set(0, 1.18, 0.24);
  const beacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.12, 8, 8),
    new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 1.8 })
  );
  beacon.position.y = 1.46;

  const coneGeo = new THREE.ConeGeometry(1.7, 3.6, 16, 1, true);
  coneGeo.translate(0, -1.8, 0);
  coneGeo.rotateX(-Math.PI / 2);
  const cone = new THREE.Mesh(
    coneGeo,
    new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false
    })
  );
  cone.position.set(0, 0.35, 0.2);

  group.add(base, head, visor, beacon, cone, makeContactShadowMesh(0.6));
  return { group, cone };
}

/** Swirling 3D Cosmic Portal Gate with Number Sign */
export function buildPortalGate(
  label: string,
  accentHex: number,
  anisotropy = 4
): { group: THREE.Group; ring: THREE.Mesh; sign: THREE.Mesh } {
  const group = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.75, roughness: 0.25 });
  const glowMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 0.9,
    roughness: 0.2
  });

  [-1.25, 1.25].forEach((px) => {
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 2.9, 10), frameMat);
    pillar.position.set(px, 1.45, 0);
    group.add(pillar);
  });

  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.13, 10, 24), glowMat);
  ring.position.set(0, 1.55, 0);

  const veil = new THREE.Mesh(
    new THREE.CircleGeometry(1.06, 20),
    new THREE.MeshBasicMaterial({ color: accentHex, transparent: true, opacity: 0.32, side: THREE.DoubleSide })
  );
  veil.position.set(0, 1.55, 0);

  const hexStr = `#${accentHex.toString(16).padStart(6, '0')}`;
  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(1.45, 0.82, 0.18),
    new THREE.MeshStandardMaterial({
      map: makeNumberTexture(label, { bg: '#0f172a', fg: '#ffffff', border: hexStr, fontSize: 64, anisotropy }),
      roughness: 0.35
    })
  );
  sign.position.set(0, 3.15, 0);

  group.add(ring, veil, sign, makeContactShadowMesh(1.3));
  return { group, ring, sign };
}

/** 3D Panda Resort Attraction Building (Level 0 Plot -> Level 3 Golden Pagoda) */
export function buildResortBuilding(
  kind: 'cafe' | 'spa' | 'cabin' | 'park' | 'pagoda',
  level: number
): THREE.Group {
  const g = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({
    color: level === 0 ? 0x475569 : 0x78350f,
    roughness: 0.85
  });
  const pad = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.25, 4.2), baseMat);
  pad.position.y = 0.125;
  pad.receiveShadow = true;
  g.add(pad);

  if (level <= 0) {
    // Unbuilt construction blueprint border posts
    const postMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 });
    [
      [-1.8, -1.8],
      [1.8, -1.8],
      [-1.8, 1.8],
      [1.8, 1.8]
    ].forEach(([px, pz]) => {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.9, 8), postMat);
      p.position.set(px, 0.45, pz);
      g.add(p);
    });
    return g;
  }

  const wallColors: Record<typeof kind, number> = {
    cafe: 0x16a34a,
    spa: 0x0284c7,
    cabin: 0xb45309,
    park: 0xea580c,
    pagoda: 0x991b1b
  };
  const roofHex = level >= 3 ? 0xfacc15 : level === 2 ? 0xf97316 : 0x15803d;
  const wallMat = new THREE.MeshStandardMaterial({ color: wallColors[kind], roughness: 0.6 });
  const roofMat = new THREE.MeshStandardMaterial({
    color: roofHex,
    metalness: level >= 3 ? 0.65 : 0.15,
    roughness: level >= 3 ? 0.22 : 0.6
  });
  const bambooMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.5 });

  if (kind === 'spa') {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.25, 10, 20), new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.8 }));
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.42;
    const water = new THREE.Mesh(
      new THREE.CylinderGeometry(1.48, 1.48, 0.25, 20),
      new THREE.MeshPhysicalMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.35, roughness: 0.1, clearcoat: 1 })
    );
    water.position.y = 0.34;
    g.add(rim, water);
    if (level >= 2) {
      const arch = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.3, 0.5), roofMat);
      arch.position.set(0, 2.2, -1.6);
      [-1.1, 1.1].forEach((px) => {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 2.1, 8), bambooMat);
        col.position.set(px, 1.1, -1.6);
        g.add(col);
      });
      g.add(arch);
    }
    return g;
  }

  const h = 1.55 + (level - 1) * 0.45;
  const body = new THREE.Mesh(new THREE.BoxGeometry(3.2, h, 2.8), wallMat);
  body.position.y = 0.25 + h / 2;
  body.castShadow = true;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(2.65, 1.15, 4), roofMat);
  roof.rotation.y = Math.PI / 4;
  roof.position.y = 0.25 + h + 0.55;
  roof.castShadow = true;
  g.add(body, roof);

  if (level >= 2) {
    const upperRoof = new THREE.Mesh(new THREE.ConeGeometry(1.75, 0.85, 4), roofMat);
    upperRoof.rotation.y = Math.PI / 4;
    upperRoof.position.y = 0.25 + h + 1.35;
    g.add(upperRoof);
  }
  [-1.65, 1.65].forEach((bx) => {
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 2.4, 8), bambooMat);
    stalk.position.set(bx, 1.3, 1.45);
    g.add(stalk);
  });
  return g;
}

export function disposeObjectResources(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    const mat = mesh.material;
    if (Array.isArray(mat)) {
      mat.forEach((m) => disposeSingleMaterial(m));
    } else if (mat) {
      disposeSingleMaterial(mat);
    }
  });
}

function disposeSingleMaterial(mat: THREE.Material): void {
  const std = mat as THREE.MeshPhysicalMaterial;
  if (std.map) std.map.dispose();
  if (std.emissiveMap) std.emissiveMap.dispose();
  if (std.normalMap) std.normalMap.dispose();
  if (std.bumpMap) std.bumpMap.dispose();
  if (std.roughnessMap) std.roughnessMap.dispose();
  if (std.clearcoatNormalMap) std.clearcoatNormalMap.dispose();
  if (std.aoMap) std.aoMap.dispose();
  mat.dispose();
}

export interface RemotePeerSnapshot {
  id: string;
  username: string;
  role?: StaffRole;
  x: number;
  y: number;
  z: number;
  yaw: number;
  avatarConfig?: Partial<AvatarConfig> | null;
}

interface PeerOverlayProvider {
  isFriend?: (username: string) => boolean;
  getBubble?: (username: string) => string | null;
}

let peerOverlayProvider: PeerOverlayProvider = {};

export function setPeerOverlayProvider(provider: PeerOverlayProvider): void {
  peerOverlayProvider = provider;
}

function getVisibleBadgeSpec(
  role?: StaffRole
): { text: string; bg: string; fg: string; border: string } | null {
  if (role === 'owner') {
    return { text: '👑 OWNER', bg: '#facc15', fg: '#0f172a', border: '#fef08a' };
  }
  if (role === 'admin') {
    return { text: '🛡️ ADMIN', bg: '#0284c7', fg: '#ffffff', border: '#7dd3fc' };
  }
  if (role === 'helper') {
    return { text: '🤝 HJÄLPARE', bg: '#059669', fg: '#ffffff', border: '#6ee7b7' };
  }
  return null;
}

function makeRankBadgeSprite(role: StaffRole, anisotropy = 4): THREE.Sprite {
  const spec = getVisibleBadgeSpec(role) ?? {
    text: '👑 OWNER',
    bg: '#facc15',
    fg: '#0f172a',
    border: '#fef08a'
  };
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = spec.bg;
  ctx.beginPath();
  ctx.roundRect(12, 8, 232, 48, 18);
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = spec.border;
  ctx.stroke();
  ctx.fillStyle = spec.fg;
  ctx.font = '900 28px Montserrat, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(spec.text, 128, 33);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.05, 0.52, 1);
  sprite.position.set(0, 2.55, 0);
  return sprite;
}

function makePlayerNameSprite(
  name: string,
  isFriend = false,
  anisotropy = 4,
  role?: StaffRole
): THREE.Sprite {
  const badge = getVisibleBadgeSpec(role);
  const canvas = document.createElement('canvas');
  canvas.width = 280;
  canvas.height = badge ? 112 : 64;
  const ctx = canvas.getContext('2d')!;

  if (badge) {
    ctx.fillStyle = badge.bg;
    ctx.beginPath();
    ctx.roundRect(30, 4, 220, 40, 14);
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = badge.border;
    ctx.stroke();
    ctx.fillStyle = badge.fg;
    ctx.font = '900 22px Montserrat, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(badge.text, 140, 25);
  }

  const nameY = badge ? 52 : 6;
  ctx.fillStyle = isFriend ? 'rgba(6, 78, 59, 0.92)' : 'rgba(15, 23, 42, 0.85)';
  ctx.fillRect(8, nameY, 264, 52);
  ctx.lineWidth = 4;
  ctx.strokeStyle = isFriend ? '#4ade80' : badge ? badge.border : '#38bdf8';
  ctx.strokeRect(8, nameY, 264, 52);
  ctx.fillStyle = isFriend ? '#bbf7d0' : '#ffffff';
  ctx.font = '900 25px Montserrat, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const label = isFriend ? `★ ${name.slice(0, 14)}` : name.slice(0, 16);
  ctx.fillText(label, 140, nameY + 27);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true });
  const sprite = new THREE.Sprite(mat);
  if (badge) {
    sprite.scale.set(2.38, 0.95, 1);
    sprite.position.set(0, 2.74, 0);
  } else {
    sprite.scale.set(2.2, 0.56, 1);
    sprite.position.set(0, 2.55, 0);
  }
  return sprite;
}

function makeChatBubbleSprite(text: string, anisotropy = 4): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 112;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
  ctx.beginPath();
  ctx.roundRect(10, 8, 364, 78, 20);
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#0f172a';
  ctx.stroke();

  // Speech pointer
  ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
  ctx.beginPath();
  ctx.moveTo(176, 84);
  ctx.lineTo(192, 106);
  ctx.lineTo(208, 84);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#0f172a';
  ctx.font = '800 24px Montserrat, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const clean = text.trim().slice(0, 36);
  if (clean.length > 20) {
    const splitAt = clean.lastIndexOf(' ', 20);
    const cut = splitAt > 8 ? splitAt : 20;
    ctx.fillText(clean.slice(0, cut), 192, 34);
    ctx.fillText(clean.slice(cut).trim(), 192, 62);
  } else {
    ctx.fillText(clean, 192, 48);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(3.2, 0.94, 1);
  sprite.position.set(0, 3.35, 0);
  return sprite;
}

export function createRemotePlayerTracker(scene: THREE.Scene, maxAnisotropy = 4) {
  const active = new Map<
    string,
    {
      hero: ArticulatedHero;
      target: THREE.Vector3;
      targetYaw: number;
      walkPhase: number;
      cfgKey: string;
      friendFlag: boolean;
      bubbleText: string | null;
      bubbleSprite: THREE.Sprite | null;
    }
  >();

  const toCfg = (p: RemotePeerSnapshot): AvatarConfig => ({
    skinId: p.avatarConfig?.skinId || 'skin-yellow',
    shirtId: p.avatarConfig?.shirtId || 'shirt-blue',
    pantsId: p.avatarConfig?.pantsId || 'pants-jeans',
    faceId: p.avatarConfig?.faceId || 'face-smile',
    hatId: p.avatarConfig?.hatId || 'hat-none',
    gearId: p.avatarConfig?.gearId || 'gear-none'
  });

  return {
    syncPeers(peers: RemotePeerSnapshot[], dt: number) {
      const seenIds = new Set<string>();
      for (const p of peers) {
        seenIds.add(p.id);
        const cfg = toCfg(p);
        const roleKey: StaffRole =
          p.role === 'owner' || p.role === 'admin' || p.role === 'helper' ? p.role : 'player';
        const cfgKey = `${cfg.skinId}|${cfg.shirtId}|${cfg.pantsId}|${cfg.faceId}|${cfg.hatId}|${cfg.gearId}|${roleKey}`;
        const isFriend = Boolean(peerOverlayProvider.isFriend?.(p.username));
        const bubble = peerOverlayProvider.getBubble?.(p.username) ?? null;

        let entry = active.get(p.id);
        if (!entry || entry.cfgKey !== cfgKey || entry.friendFlag !== isFriend) {
          const prevPos = entry ? entry.hero.group.position.clone() : new THREE.Vector3(p.x, p.y, p.z);
          const prevYaw = entry ? entry.hero.group.rotation.y : p.yaw;
          const prevWalk = entry ? entry.walkPhase : 0;
          if (entry) {
            scene.remove(entry.hero.group);
            disposeObjectResources(entry.hero.group);
          }
          const hero = buildRobloxAvatar(cfg);
          const tag = makePlayerNameSprite(p.username, isFriend, maxAnisotropy, roleKey);
          hero.group.add(tag);
          hero.group.position.copy(prevPos);
          hero.group.rotation.y = prevYaw;
          scene.add(hero.group);
          entry = {
            hero,
            target: new THREE.Vector3(p.x, p.y, p.z),
            targetYaw: p.yaw,
            walkPhase: prevWalk,
            cfgKey,
            friendFlag: isFriend,
            bubbleText: null,
            bubbleSprite: null
          };
          active.set(p.id, entry);
        } else {
          entry.target.set(p.x, p.y, p.z);
          entry.targetYaw = p.yaw;
        }

        // Sync floating 3D Roblox chat bubble above peer's head
        if (bubble !== entry.bubbleText) {
          if (entry.bubbleSprite) {
            entry.hero.group.remove(entry.bubbleSprite);
            disposeObjectResources(entry.bubbleSprite);
            entry.bubbleSprite = null;
          }
          entry.bubbleText = bubble;
          if (bubble) {
            const spr = makeChatBubbleSprite(bubble, maxAnisotropy);
            entry.hero.group.add(spr);
            entry.bubbleSprite = spr;
          }
        }

        const prevX = entry.hero.group.position.x;
        const prevZ = entry.hero.group.position.z;
        const alpha = Math.min(1, dt * 10);
        entry.hero.group.position.lerp(entry.target, alpha);
        const dyaw = entry.targetYaw - entry.hero.group.rotation.y;
        const wrappedYaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw));
        entry.hero.group.rotation.y += wrappedYaw * alpha;

        const moved = Math.hypot(
          entry.hero.group.position.x - prevX,
          entry.hero.group.position.z - prevZ
        );
        if (moved > 0.008) {
          entry.walkPhase += dt * 11;
          const sw = Math.sin(entry.walkPhase) * 0.55;
          entry.hero.leftArm.rotation.x = sw;
          entry.hero.rightArm.rotation.x = -sw;
          entry.hero.leftLeg.rotation.x = -sw;
          entry.hero.rightLeg.rotation.x = sw;
        } else {
          entry.hero.leftArm.rotation.x *= 0.82;
          entry.hero.rightArm.rotation.x *= 0.82;
          entry.hero.leftLeg.rotation.x *= 0.82;
          entry.hero.rightLeg.rotation.x *= 0.82;
        }
      }

      for (const [id, entry] of active.entries()) {
        if (!seenIds.has(id)) {
          scene.remove(entry.hero.group);
          disposeObjectResources(entry.hero.group);
          active.delete(id);
        }
      }
    },
    disposeAll() {
      for (const entry of active.values()) {
        scene.remove(entry.hero.group);
        disposeObjectResources(entry.hero.group);
      }
      active.clear();
    }
  };
}

const _scenicDummy = new THREE.Object3D();
const _scenicColor = new THREE.Color();

export function addScenicHorizonRing(
  scene: THREE.Scene,
  options: {
    theme: 'nature' | 'neon' | 'cosmic' | 'ocean' | 'bamboo' | 'desert';
    innerRadius?: number;
    outerRadius?: number;
    count?: number;
    includeClouds?: boolean;
    baseY?: number;
  }
): void {
  const innerR = options.innerRadius ?? 42;
  const outerR = options.outerRadius ?? 86;
  const count = options.count ?? 44;
  const baseY = options.baseY ?? 0;

  if (options.theme === 'neon') {
    const towerGeo = new THREE.BoxGeometry(1, 1, 1);
    const towerMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.45, metalness: 0.65 });
    const towers = new THREE.InstancedMesh(towerGeo, towerMat, count);
    const capGeo = new THREE.BoxGeometry(1.06, 0.22, 1.06);
    const capMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const caps = new THREE.InstancedMesh(capGeo, capMat, count);
    const neonPalette = [0x38bdf8, 0xf472b6, 0xa855f7, 0x22d3ee, 0xfacc15];
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + (i % 3) * 0.05;
      const r = innerR + ((i * 19) % 100) / 100 * (outerR - innerR);
      const h = 10 + ((i * 7) % 24);
      const w = 3.2 + (i % 4) * 1.1;
      const x = Math.cos(angle) * r;
      const z = Math.sin(angle) * r;
      _scenicDummy.position.set(x, baseY + h / 2 - 0.5, z);
      _scenicDummy.rotation.set(0, -angle, 0);
      _scenicDummy.scale.set(w, h, w);
      _scenicDummy.updateMatrix();
      towers.setMatrixAt(i, _scenicDummy.matrix);
      _scenicDummy.position.set(x, baseY + h - 0.35, z);
      _scenicDummy.scale.set(w, 1, w);
      _scenicDummy.updateMatrix();
      caps.setMatrixAt(i, _scenicDummy.matrix);
      _scenicColor.setHex(neonPalette[i % neonPalette.length]);
      caps.setColorAt(i, _scenicColor);
    }
    towers.instanceMatrix.needsUpdate = true;
    caps.instanceMatrix.needsUpdate = true;
    if (caps.instanceColor) caps.instanceColor.needsUpdate = true;
    towers.computeBoundingSphere();
    caps.computeBoundingSphere();
    scene.add(towers, caps);
    return;
  }

  if (options.theme === 'cosmic') {
    const rockGeo = new THREE.DodecahedronGeometry(1, 0);
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x312e81, roughness: 0.72, metalness: 0.28 });
    const rocks = new THREE.InstancedMesh(rockGeo, rockMat, count);
    const crystalGeo = new THREE.OctahedronGeometry(0.65, 0);
    const crystalMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const crystals = new THREE.InstancedMesh(crystalGeo, crystalMat, Math.floor(count / 2));
    const cosPalette = [0xa855f7, 0x38bdf8, 0xf472b6, 0x22d3ee];
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      const r = innerR + ((i * 23) % 100) / 100 * (outerR - innerR);
      const s = 2.2 + (i % 5) * 1.25;
      const y = baseY + ((i % 7) - 3) * 3.8;
      _scenicDummy.position.set(Math.cos(angle) * r, y, Math.sin(angle) * r);
      _scenicDummy.rotation.set(i * 0.4, i * 0.7, 0);
      _scenicDummy.scale.set(s * 1.2, s * 0.75, s);
      _scenicDummy.updateMatrix();
      rocks.setMatrixAt(i, _scenicDummy.matrix);
      if (i % 2 === 0) {
        const ci = Math.floor(i / 2);
        _scenicDummy.position.set(Math.cos(angle) * r, y + s * 0.9, Math.sin(angle) * r);
        _scenicDummy.scale.set(s * 0.45, s * 0.85, s * 0.45);
        _scenicDummy.updateMatrix();
        crystals.setMatrixAt(ci, _scenicDummy.matrix);
        _scenicColor.setHex(cosPalette[ci % cosPalette.length]);
        crystals.setColorAt(ci, _scenicColor);
      }
    }
    rocks.instanceMatrix.needsUpdate = true;
    crystals.instanceMatrix.needsUpdate = true;
    if (crystals.instanceColor) crystals.instanceColor.needsUpdate = true;
    rocks.computeBoundingSphere();
    crystals.computeBoundingSphere();
    scene.add(rocks, crystals);
    return;
  }

  // Nature / Ocean / Bamboo / Desert outer hills + trees/rocks
  const hillGeo = new THREE.ConeGeometry(1, 1, 7);
  const hillHex =
    options.theme === 'desert' ? 0xd97706 : options.theme === 'ocean' ? 0x15803d : 0x1e4028;
  const hillMat = new THREE.MeshStandardMaterial({ color: hillHex, roughness: 0.92, flatShading: true });
  const hillCount = Math.max(18, Math.floor(count * 0.65));
  const hills = new THREE.InstancedMesh(hillGeo, hillMat, hillCount);
  for (let i = 0; i < hillCount; i++) {
    const angle = (i / hillCount) * Math.PI * 2 + (i % 2) * 0.08;
    const r = outerR - 6 + (i % 5) * 4.5;
    const w = 10 + (i % 4) * 4.5;
    const h = 8 + (i % 5) * 4.2;
    _scenicDummy.position.set(Math.cos(angle) * r, baseY + h / 2 - 1.2, Math.sin(angle) * r);
    _scenicDummy.rotation.set(0, angle, 0);
    _scenicDummy.scale.set(w, h, w);
    _scenicDummy.updateMatrix();
    hills.setMatrixAt(i, _scenicDummy.matrix);
  }
  hills.instanceMatrix.needsUpdate = true;
  hills.computeBoundingSphere();
  scene.add(hills);

  if (options.theme === 'nature' || options.theme === 'bamboo' || options.theme === 'ocean') {
    const trunkGeo = new THREE.CylinderGeometry(0.24, 0.34, 2.8, 6);
    const trunkMat = new THREE.MeshStandardMaterial({
      color: options.theme === 'bamboo' ? 0x4ade80 : 0x78350f,
      roughness: 0.85
    });
    const topGeo =
      options.theme === 'bamboo'
        ? new THREE.CylinderGeometry(0.42, 0.52, 3.2, 6)
        : new THREE.ConeGeometry(1.55, 3.6, 7);
    const topMat = new THREE.MeshStandardMaterial({
      color: options.theme === 'ocean' ? 0x22c55e : 0x166534,
      roughness: 0.8
    });
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
    const tops = new THREE.InstancedMesh(topGeo, topMat, count);
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + ((i % 5) - 2) * 0.03;
      const r = innerR + ((i * 29) % 100) / 100 * (outerR - innerR - 8);
      const s = 0.9 + (i % 4) * 0.25;
      const x = Math.cos(angle) * r;
      const z = Math.sin(angle) * r;
      _scenicDummy.position.set(x, baseY + 1.4 * s, z);
      _scenicDummy.rotation.set(0, angle, 0);
      _scenicDummy.scale.set(s, s, s);
      _scenicDummy.updateMatrix();
      trunks.setMatrixAt(i, _scenicDummy.matrix);
      _scenicDummy.position.set(x, baseY + (options.theme === 'bamboo' ? 3.5 * s : 3.4 * s), z);
      _scenicDummy.updateMatrix();
      tops.setMatrixAt(i, _scenicDummy.matrix);
    }
    trunks.instanceMatrix.needsUpdate = true;
    tops.instanceMatrix.needsUpdate = true;
    trunks.computeBoundingSphere();
    tops.computeBoundingSphere();
    scene.add(trunks, tops);
  }

  if (options.includeClouds !== false) {
    const cloudGeo = new THREE.DodecahedronGeometry(1, 0);
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.95,
      transparent: true,
      opacity: 0.88
    });
    const cloudCount = 16;
    const clouds = new THREE.InstancedMesh(cloudGeo, cloudMat, cloudCount);
    for (let i = 0; i < cloudCount; i++) {
      const angle = (i / cloudCount) * Math.PI * 2;
      const r = outerR * 0.72 + (i % 3) * 14;
      _scenicDummy.position.set(Math.cos(angle) * r, baseY + 24 + (i % 4) * 5, Math.sin(angle) * r);
      _scenicDummy.rotation.set(0, angle, 0);
      _scenicDummy.scale.set(6.5 + (i % 3) * 2.5, 2.2, 4.2);
      _scenicDummy.updateMatrix();
      clouds.setMatrixAt(i, _scenicDummy.matrix);
    }
    clouds.instanceMatrix.needsUpdate = true;
    clouds.computeBoundingSphere();
    scene.add(clouds);
  }
}

export function buildBonusStarPickup(colorHex = 0xfacc15): THREE.Group {
  const g = new THREE.Group();
  const starMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: colorHex,
    emissiveIntensity: 0.75,
    roughness: 0.2,
    metalness: 0.75
  });
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.48, 0), starMat);
  const halo = new THREE.Mesh(
    new THREE.TorusGeometry(0.68, 0.07, 8, 22),
    new THREE.MeshBasicMaterial({ color: 0xffffff })
  );
  halo.rotation.x = Math.PI / 2;
  g.add(core, halo);
  return g;
}

