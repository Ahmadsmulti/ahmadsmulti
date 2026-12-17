import * as THREE from 'three';
import {
  generateMathQuestion,
  playSfx,
  type MathGameSlug,
  type MathQuestion
} from './mathQuestionEngine';
import { addCoins, getOwnerForceMutations } from './avatarStore';
import type { RemotePeerState } from './multiplayerClient';
import {
  addGradientSkyDome,
  addScenicHorizonRing,
  buildBonusStarPickup,
  buildDuckActor,
  buildEggMesh,
  buildFarmPet,
  buildGuardBot,
  buildOakTree,
  buildPineTree,
  buildPortalGate,
  buildResortBuilding,
  buildRobloxAvatar,
  buildShopStall,
  buildTreasureChest,
  buildWoodenBridge,
  makeCheckerBoardTexture,
  makeGrassTexture,
  makeNumberTexture,
  makeStonePathTexture,
  makeWaterTexture
} from './threeHelpers';

export interface ResortBuildingHud {
  id: 'cafe' | 'spa' | 'cabin' | 'park' | 'pagoda';
  name: string;
  level: number;
  nextCost: number;
  income: number;
}

export interface ResortHudState {
  bamboo: number;
  incomePerSec: number;
  stars: number;
  guests: number;
  buildings: ResortBuildingHud[];
}

export interface EggsShopHudState {
  eggCoins: number;
  carrying: number;
  capacity: number;
  bootsLv: number;
  bagLv: number;
  cloakLeft: number;
}

export interface NewestGameEnv {
  slug: Extract<
    MathGameSlug,
    'obby-3x3' | 'eggs-3x3' | 'pandaresort-3x3' | 'speedescape-3x3' | 'duck-3x3' | 'spoinky-3x3'
  >;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  maxAnisotropy: number;
  raycaster: THREE.Raycaster;
  diff: { timeMult: number; speedMult: number; coinMult: number };
  heldKeys: Set<string>;
  tablesRef: React.MutableRefObject<number[]>;
  mutedRef: React.MutableRefObject<boolean>;
  adminGodRef: React.MutableRefObject<boolean>;
  adminSpeedRef: React.MutableRefObject<boolean>;
  adminNoMathRef: React.MutableRefObject<boolean>;
  getCurrentQ: () => MathQuestion;
  setNewQ: (q: MathQuestion) => void;
  addRawScore: (pts: number) => void;
  healLives: (target: number) => void;
  getEnded: () => boolean;
  registerRight: (pos: THREE.Vector3, msgPrefix?: string) => void;
  registerWrong: (pos: THREE.Vector3, msg?: string) => void;
  spawnSparks3D: (pos: THREE.Vector3, colorHex: number, count?: number) => void;
  updateSignMesh: (
    mesh: THREE.Mesh,
    label: string,
    opts?: { bg?: string; fg?: string; border?: string; fontSize?: number }
  ) => void;
  getNDC: (ev: PointerEvent) => THREE.Vector2;
  setFeedback: (f: { text: string; ok: boolean } | null) => void;
  setProximityHint: (h: string | null) => void;
  setMinimap: (
    m: {
      range: number;
      playerX: number;
      playerZ: number;
      playerYaw: number;
      dots: Array<{ x: number; z: number; color: string; size?: number }>;
    } | null
  ) => void;
  setArcadeHud: (h: { mult: number; combo: number; nitro: number; extra: string | null } | null) => void;
  setResortHud: (h: ResortHudState | null) => void;
  setEggsHud: (h: EggsShopHudState | null) => void;
  getMySlot: () => number;
  maxSlots: number;
  getPeers: () => RemotePeerState[];
  sendCoopSync: (state: Record<string, unknown>, force?: boolean) => void;
  getOrbitYaw?: () => number;
}

export interface NewestGameHooks {
  onUpdate: (dt: number, elapsed: number) => void;
  onKeyAction: (k: string) => void;
  onAnswerInput: (val: number) => void;
  onInteractAction: () => void;
  onShopBuy: (item: string) => void;
  onPointerDownScene: (ev: PointerEvent) => void;
  onGameAdmin: (cmd: string, arg?: number) => { ok: boolean; text: string } | null;
  getPlayerPose: () => { x: number; y: number; z: number; yaw: number };
  onQuestionSync?: () => void;
}

const _v3 = new THREE.Vector3();
const _cam = new THREE.Vector3();
const _look = new THREE.Vector3();
const _groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

function swingHeroLimbs(
  hero: ReturnType<typeof buildRobloxAvatar>,
  walkTime: number,
  moving: boolean
): void {
  const swing = moving ? Math.sin(walkTime) * 0.62 : 0;
  hero.leftLeg.rotation.x = swing;
  hero.rightLeg.rotation.x = -swing;
  hero.leftArm.rotation.x = -swing * 0.85;
  hero.rightArm.rotation.x = swing * 0.85;
}

export function isNewest3DGame(slug: MathGameSlug): boolean {
  return (
    slug === 'obby-3x3' ||
    slug === 'eggs-3x3' ||
    slug === 'pandaresort-3x3' ||
    slug === 'speedescape-3x3' ||
    slug === 'duck-3x3' ||
    slug === 'spoinky-3x3'
  );
}

export function initNewestGame3D(env: NewestGameEnv): NewestGameHooks {
  const {
    slug,
    scene,
    camera,
    maxAnisotropy,
    raycaster,
    diff,
    heldKeys,
    tablesRef,
    mutedRef,
    adminGodRef,
    adminSpeedRef,
    adminNoMathRef,
    getCurrentQ,
    setNewQ,
    addRawScore,
    healLives,
    getEnded,
    registerRight,
    registerWrong,
    spawnSparks3D,
    updateSignMesh,
    getNDC,
    setFeedback,
    setProximityHint,
    setMinimap,
    setArcadeHud,
    setResortHud,
    setEggsHud,
    getMySlot,
    maxSlots,
    getPeers,
    sendCoopSync,
    getOrbitYaw
  } = env;
  const orbitYaw = () => (getOrbitYaw ? getOrbitYaw() : 0);
  const rotateMove = (ix: number, iz: number) => {
    const y = orbitYaw();
    if (!y) return { rx: ix, rz: iz };
    const cos = Math.cos(y);
    const sin = Math.sin(y);
    return { rx: ix * cos + iz * sin, rz: -ix * sin + iz * cos };
  };

  let onUpdate: (dt: number, elapsed: number) => void = () => {};
  let onKeyAction: (k: string) => void = () => {};
  let onAnswerInput: (val: number) => void = () => {};
  let onInteractAction: () => void = () => {};
  let onShopBuy: (item: string) => void = () => {};
  let onPointerDownScene: (ev: PointerEvent) => void = () => {};
  let onGameAdmin: (cmd: string, arg?: number) => { ok: boolean; text: string } | null = () => null;
  let getPlayerPose: () => { x: number; y: number; z: number; yaw: number } = () => ({ x: 0, y: 0, z: 0, yaw: 0 });
  let onQuestionSync: () => void = () => {};

  // ===========================================================================
  // 1. OBBY PARKOUR 3D (Recreation of 3x3 Obby)
  // ===========================================================================
  if (slug === 'obby-3x3') {
    addGradientSkyDome(scene, {
      topColor: '#091128',
      midColor: '#132a5e',
      horizonColor: '#0c4a6e',
      stars: true,
      nebulaColor: 'rgba(56,189,248,0.22)'
    });
    scene.fog = new THREE.Fog(0x0c4a6e, 45, 165);
    addScenicHorizonRing(scene, { theme: 'cosmic', innerRadius: 54, outerRadius: 120, count: 54, baseY: -2 });

    const hero = buildRobloxAvatar();
    const obbySpawnX = ((getMySlot() % Math.max(1, maxSlots)) - (maxSlots - 1) / 2) * 0.9;
    hero.group.position.set(obbySpawnX, 0, 2);
    scene.add(hero.group);
    getPlayerPose = () => ({
      x: hero.group.position.x,
      y: hero.group.position.y,
      z: hero.group.position.z,
      yaw: hero.group.rotation.y
    });
    camera.position.set(0, 5.2, 9.2);
    _look.set(0, 1.5, -2);
    camera.lookAt(_look);

    interface ObbyPlatform {
      mesh: THREE.Mesh;
      cx: number;
      cy: number;
      cz: number;
      w: number;
      d: number;
      baseX: number;
      moveAmp: number;
      moveSpeed: number;
      phase: number;
      bounce?: boolean;
      crumble?: boolean;
      crumbleTimer?: number;
      hidden?: boolean;
    }
    interface ObbySweeper {
      pivot: THREE.Group;
      cx: number;
      cy: number;
      cz: number;
      len: number;
      speed: number;
      angle: number;
    }
    interface ObbyGate {
      group: THREE.Group;
      ring: THREE.Mesh;
      sign: THREE.Mesh;
      val: number;
      x: number;
      y: number;
      z: number;
    }
    interface ObbyStar {
      mesh: THREE.Group;
      x: number;
      y: number;
      z: number;
      taken: boolean;
    }

    const stageGroups: THREE.Group[] = [];
    const platforms: ObbyPlatform[] = [];
    const sweepers: ObbySweeper[] = [];
    const obbyStars: ObbyStar[] = [];
    let currentGates: ObbyGate[] = [];

    let stageNum = 1;
    let stageBaseZ = 0;
    let stageBaseY = 0;
    let checkpoint = new THREE.Vector3(0, 0.25, 2);
    let vy = 0;
    let onGround = true;
    let walkTime = 0;
    let clickTarget: THREE.Vector3 | null = null;
    let prevMoverX = 0;

    const checkerTex = makeCheckerBoardTexture('#1e293b', '#0f172a', 4);
    const platMats = [
      new THREE.MeshStandardMaterial({ color: 0xec4899, roughness: 0.45 }),
      new THREE.MeshStandardMaterial({ color: 0x06b6d4, roughness: 0.45 }),
      new THREE.MeshStandardMaterial({ color: 0x8b5cf6, roughness: 0.45 }),
      new THREE.MeshStandardMaterial({ map: checkerTex, roughness: 0.55 })
    ];
    const cpMat = new THREE.MeshStandardMaterial({
      color: 0x15803d,
      emissive: 0x16a34a,
      emissiveIntensity: 0.35,
      roughness: 0.5
    });
    const bounceMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xca8a04,
      emissiveIntensity: 0.65,
      roughness: 0.25
    });
    const laserMat = new THREE.MeshStandardMaterial({
      color: 0xf43f5e,
      emissive: 0xe11d48,
      emissiveIntensity: 1.5,
      roughness: 0.2
    });

    const addPlat = (
      grp: THREE.Group,
      x: number,
      y: number,
      z: number,
      w: number,
      d: number,
      mat: THREE.Material,
      opts?: { moveAmp?: number; moveSpeed?: number; phase?: number; bounce?: boolean; crumble?: boolean }
    ) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.55, d), mat);
      m.position.set(x, y - 0.275, z);
      m.receiveShadow = true;
      grp.add(m);
      platforms.push({
        mesh: m,
        cx: x,
        cy: y,
        cz: z,
        w,
        d,
        baseX: x,
        moveAmp: opts?.moveAmp ?? 0,
        moveSpeed: opts?.moveSpeed ?? 1.4,
        phase: opts?.phase ?? 0,
        bounce: opts?.bounce,
        crumble: opts?.crumble,
        crumbleTimer: 0,
        hidden: false
      });
    };

    const addStar = (grp: THREE.Group, x: number, y: number, z: number) => {
      const star = buildBonusStarPickup(0xfacc15);
      star.position.set(x, y, z);
      grp.add(star);
      obbyStars.push({ mesh: star, x, y, z, taken: false });
    };

    const spawnStage = (startZ: number, startY: number, q: MathQuestion) => {
      const grp = new THREE.Group();
      scene.add(grp);
      stageGroups.push(grp);

      // Checkpoint start pad
      addPlat(grp, 0, startY, startZ, 9.6, 6.8, cpMat);
      // Moving side bridge
      addPlat(grp, 0, startY + 0.35, startZ - 7.2, 4.2, 3.8, platMats[1], {
        moveAmp: 3.4,
        moveSpeed: 1.35 * diff.speedMult,
        phase: stageNum
      });
      addStar(grp, 0, startY + 1.5, startZ - 7.2);

      // Twin-Cross Sweeper Arena
      addPlat(grp, 0, startY + 0.7, startZ - 14.5, 6.8, 6.2, platMats[0]);
      const swPivot = new THREE.Group();
      swPivot.position.set(0, startY + 1.25, startZ - 14.5);
      const hub = new THREE.Mesh(
        new THREE.CylinderGeometry(0.45, 0.52, 0.55, 10),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.6, roughness: 0.3 })
      );
      const bar = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.28, 0.28), laserMat);
      bar.position.y = 0.08;
      swPivot.add(hub, bar);
      grp.add(swPivot);
      sweepers.push({
        pivot: swPivot,
        cx: 0,
        cy: startY + 1.25,
        cz: startZ - 14.5,
        len: 2.9,
        speed: (1.55 + Math.min(stageNum * 0.14, 1.5)) * diff.speedMult,
        angle: 0
      });

      // Split Dual Lanes: Left Crumble Lane + Right High-Bounce Bonus Star Lane
      addPlat(grp, -2.5, startY + 1.0, startZ - 21.5, 3.0, 3.2, platMats[2], { crumble: true });
      addPlat(grp, 2.5, startY + 1.0, startZ - 21.5, 3.0, 3.2, platMats[2], { crumble: true });
      addPlat(grp, 0, startY + 1.4, startZ - 26.8, 4.6, 3.8, bounceMat, { bounce: true });
      addStar(grp, 0, startY + 3.4, startZ - 29.8);

      // Extended Zig-Zag Moving Pads + Second Sweeper!
      addPlat(grp, -3.0, startY + 2.1, startZ - 33.5, 3.4, 3.2, platMats[1], {
        moveAmp: 2.2,
        moveSpeed: 1.5 * diff.speedMult,
        phase: stageNum + 1.4
      });
      addPlat(grp, 3.0, startY + 2.1, startZ - 33.5, 3.4, 3.2, platMats[0], {
        moveAmp: 2.2,
        moveSpeed: 1.5 * diff.speedMult,
        phase: stageNum + 4.5
      });
      addPlat(grp, 0, startY + 2.5, startZ - 41.2, 6.0, 5.4, platMats[2]);
      addStar(grp, 0, startY + 3.6, startZ - 41.2);

      // Final Checkpoint & 3 Answer Gates Platform (52m per stage!)
      const gateY = startY + 3.0;
      const gateZ = startZ - 52.0;
      addPlat(grp, 0, gateY, gateZ, 12.2, 8.4, platMats[3]);

      currentGates = [];
      const gateXs = [-3.8, 0, 3.8];
      const gateCols = [0x06b6d4, 0xec4899, 0x22c55e];
      q.choices.forEach((val, idx) => {
        const g = buildPortalGate(String(val), gateCols[idx % 3], maxAnisotropy);
        g.group.position.set(gateXs[idx], gateY, gateZ - 1.4);
        g.sign.userData.obbyVal = val;
        grp.add(g.group);
        currentGates.push({
          group: g.group,
          ring: g.ring,
          sign: g.sign,
          val,
          x: gateXs[idx],
          y: gateY,
          z: gateZ - 1.4
        });
      });
    };

    spawnStage(stageBaseZ, stageBaseY, getCurrentQ());
    setArcadeHud({ mult: 1, combo: 0, nitro: 0, extra: `Bana ${stageNum} · Hoppa till Svarsporten!` });

    const unlockGate = (chosenVal: number, fxPos: THREE.Vector3) => {
      const q = getCurrentQ();
      if (adminNoMathRef.current || chosenVal === q.answer) {
        stageNum += 1;
        stageBaseZ -= 52.0;
        stageBaseY += 3.0;
        checkpoint.set(0, stageBaseY + 0.15, stageBaseZ);
        hero.group.position.copy(checkpoint);
        vy = 0;
        onGround = true;
        clickTarget = null;
        registerRight(fxPos, `Checkpoint ${stageNum}!`);
        if (!getEnded()) {
          spawnStage(stageBaseZ, stageBaseY, getCurrentQ());
          // Prune old stages far behind
          while (stageGroups.length > 3) {
            const old = stageGroups.shift();
            if (old) scene.remove(old);
          }
          setArcadeHud({
            mult: stageNum,
            combo: stageNum - 1,
            nitro: 0,
            extra: `Bana ${stageNum} · Checkpoint sparad!`
          });
        }
      } else {
        hero.group.position.z += 2.2;
        vy = 4.5;
        registerWrong(fxPos, 'Fel port! Testa rätt multiplikation!');
        refreshGates();
      }
    };

    const refreshGates = () => {
      currentGates.forEach((gt, idx) => {
        const val = getCurrentQ().choices[idx] ?? gt.val;
        gt.val = val;
        gt.sign.userData.obbyVal = val;
        updateSignMesh(gt.sign, String(val), { bg: '#0f172a', fg: '#ffffff', border: '#f472b6', fontSize: 64 });
      });
    };
    onQuestionSync = refreshGates;

    onAnswerInput = (val) => {
      unlockGate(val, _v3.copy(hero.group.position));
    };

    onKeyAction = (k) => {
      const l = k.toLowerCase();
      if (l === ' ' && onGround) {
        vy = 10.6;
        onGround = false;
        playSfx('jump', mutedRef.current);
      }
      if (l === '1' || l === '2' || l === '3') {
        const idx = Number(l) - 1;
        const val = getCurrentQ().choices[idx];
        if (val !== undefined) unlockGate(val, _v3.copy(hero.group.position));
      }
    };

    onPointerDownScene = (ev) => {
      raycaster.setFromCamera(getNDC(ev), camera);
      const signHits = raycaster.intersectObjects(currentGates.map((g) => g.sign));
      if (signHits.length > 0) {
        const v = Number(signHits[0].object.userData.obbyVal);
        if (Number.isFinite(v)) {
          unlockGate(v, signHits[0].point);
          return;
        }
      }
      _groundPlane.constant = -checkpoint.y;
      if (raycaster.ray.intersectPlane(_groundPlane, _v3)) {
        clickTarget = _v3.clone();
      }
    };

    onUpdate = (dt, elapsed) => {
      const spd = 8.4 * (adminSpeedRef.current ? 1.75 : 1);
      let mx = 0;
      let mz = 0;
      if (heldKeys.has('a') || heldKeys.has('arrowleft')) mx -= 1;
      if (heldKeys.has('d') || heldKeys.has('arrowright')) mx += 1;
      if (heldKeys.has('w') || heldKeys.has('arrowup')) mz -= 1;
      if (heldKeys.has('s') || heldKeys.has('arrowdown')) mz += 1;

      if (mx !== 0 || mz !== 0) {
        clickTarget = null;
        const len = Math.hypot(mx, mz);
        const { rx, rz } = rotateMove(mx / len, mz / len);
        hero.group.position.x += rx * spd * dt;
        hero.group.position.z += rz * spd * dt;
        hero.group.rotation.y = Math.atan2(rx, rz);
        walkTime += dt * 9;
      } else if (clickTarget) {
        const dx = clickTarget.x - hero.group.position.x;
        const dz = clickTarget.z - hero.group.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.35) {
          hero.group.position.x += (dx / dist) * spd * dt;
          hero.group.position.z += (dz / dist) * spd * dt;
          hero.group.rotation.y = Math.atan2(dx, dz);
          walkTime += dt * 9;
        } else {
          clickTarget = null;
        }
      }

      // Animate moving platforms & crumble blocks
      for (const p of platforms) {
        if (p.moveAmp > 0) {
          const nextX = p.baseX + Math.sin(elapsed * p.moveSpeed + p.phase) * p.moveAmp;
          p.cx = nextX;
          p.mesh.position.x = nextX;
        }
        if (p.crumble && p.crumbleTimer && p.crumbleTimer > 0) {
          p.crumbleTimer -= dt;
          if (p.crumbleTimer <= 0 && !p.hidden) {
            p.hidden = true;
            p.mesh.visible = false;
            p.crumbleTimer = -2.2;
          }
        } else if (p.crumble && p.hidden && p.crumbleTimer !== undefined && p.crumbleTimer < 0) {
          p.crumbleTimer += dt;
          if (p.crumbleTimer >= 0) {
            p.hidden = false;
            p.mesh.visible = true;
            p.crumbleTimer = 0;
          }
        }
      }

      // Gravity & Platform landing
      const prevY = hero.group.position.y;
      vy -= 26 * dt;
      hero.group.position.y += vy * dt;
      onGround = false;

      let stoodOnMover: ObbyPlatform | null = null;
      for (const p of platforms) {
        if (p.hidden) continue;
        if (
          Math.abs(hero.group.position.x - p.cx) <= p.w / 2 + 0.32 &&
          Math.abs(hero.group.position.z - p.cz) <= p.d / 2 + 0.32 &&
          prevY >= p.cy - 0.35 &&
          hero.group.position.y <= p.cy + 0.15 &&
          vy <= 0
        ) {
          hero.group.position.y = p.cy;
          if (p.bounce) {
            vy = 13.8;
            onGround = false;
            playSfx('jump', mutedRef.current);
            spawnSparks3D(hero.group.position, 0xfacc15, 8);
          } else {
            vy = 0;
            onGround = true;
            if (p.moveAmp > 0) stoodOnMover = p;
            if (p.crumble && p.crumbleTimer === 0) {
              p.crumbleTimer = 0.85;
            }
          }
          break;
        }
      }
      if (stoodOnMover) {
        const dx = stoodOnMover.cx - prevMoverX;
        if (Math.abs(dx) < 1.2) hero.group.position.x += dx;
        prevMoverX = stoodOnMover.cx;
      } else {
        prevMoverX = 0;
      }

      // Sweeper beam hazard
      for (const sw of sweepers) {
        sw.angle += sw.speed * dt;
        sw.pivot.rotation.y = sw.angle;
        const dx = hero.group.position.x - sw.cx;
        const dz = hero.group.position.z - sw.cz;
        const distXZ = Math.hypot(dx, dz);
        if (distXZ < sw.len && Math.abs(hero.group.position.y - (sw.cy - 0.55)) < 0.75) {
          const beamDirX = Math.cos(-sw.angle);
          const beamDirZ = Math.sin(-sw.angle);
          const perp = Math.abs(dx * beamDirZ - dz * beamDirX);
          if (perp < 0.42 && !adminGodRef.current) {
            hero.group.position.z = Math.min(hero.group.position.z + 1.6, sw.cz + 2.2);
            vy = 5.2;
            registerWrong(_v3.copy(hero.group.position), 'Laserbom träffade dig!');
          }
        }
      }

      // Gate collision check
      for (const gt of currentGates) {
        gt.ring.rotation.z += dt * 1.8;
        if (
          Math.abs(hero.group.position.x - gt.x) < 1.35 &&
          Math.abs(hero.group.position.z - gt.z) < 1.15 &&
          Math.abs(hero.group.position.y - gt.y) < 2.2
        ) {
          unlockGate(gt.val, _v3.set(gt.x, gt.y + 1.2, gt.z));
          break;
        }
      }

      // Bonus star pickups
      for (const st of obbyStars) {
        if (st.taken) continue;
        st.mesh.rotation.y += dt * 2.5;
        if (Math.hypot(hero.group.position.x - st.x, hero.group.position.z - st.z) < 1.4 && Math.abs(hero.group.position.y + 0.8 - st.y) < 1.8) {
          st.taken = true;
          st.mesh.visible = false;
          addRawScore(30);
          addCoins(3);
          playSfx('correct', mutedRef.current);
          spawnSparks3D(_v3.set(st.x, st.y, st.z), 0xfacc15, 12);
          setFeedback({ text: '⭐ Bonusstjärna! +30p +3🪙', ok: true });
        }
      }

      // Abyss fall check
      if (hero.group.position.y < checkpoint.y - 6.5) {
        hero.group.position.copy(checkpoint);
        vy = 0;
        clickTarget = null;
        registerWrong(_v3.copy(checkpoint), 'Ramla inte ner! Tillbaka till Checkpoint!');
      }

      swingHeroLimbs(hero, walkTime, mx !== 0 || mz !== 0 || Boolean(clickTarget));

      _cam.set(hero.group.position.x * 0.7, hero.group.position.y + 5.2, hero.group.position.z + 8.6);
      camera.position.lerp(_cam, 1 - Math.exp(-7 * dt));
      _look.set(hero.group.position.x, hero.group.position.y + 1.4, hero.group.position.z - 4.5);
      camera.lookAt(_look);
    };

    onGameAdmin = (cmd) => {
      if (cmd === 'obby-skip' || cmd === 'solve') {
        unlockGate(getCurrentQ().answer, _v3.copy(hero.group.position));
        return { ok: true, text: `👑 Flög förbi till Checkpoint ${stageNum}!` };
      }
      if (cmd === 'abuse-obby' || cmd.startsWith('abuse-')) {
        unlockGate(getCurrentQ().answer, _v3.copy(hero.group.position));
        vy = 14;
        onGround = false;
        addRawScore(300);
        addCoins(35);
        healLives(5);
        spawnSparks3D(hero.group.position, 0xd946ef, 28);
        setFeedback({ text: `👑 ADMIN ABUSE: Mega-Jetpack & Bana-hopp! +300p +35🪙 (Plats #${getMySlot() + 1}/${maxSlots})`, ok: true });
        return { ok: true, text: '👑 Obby Admin Abuse aktiverad!' };
      }
      return null;
    };
  }

  // ===========================================================================
  // 2. EGG HUNTER 3D (Recreation of 3x3 Eggs)
  // ===========================================================================
  else if (slug === 'eggs-3x3') {
    addGradientSkyDome(scene, {
      topColor: '#0c2340',
      midColor: '#0f4c5c',
      horizonColor: '#1b4332',
      sun: true,
      sunColor: '#fde047'
    });
    scene.fog = new THREE.Fog(0x1b4332, 42, 145);

    const grassTex = makeGrassTexture(maxAnisotropy);
    grassTex.repeat.set(16, 16);
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(170, 170),
      new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.9 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    addScenicHorizonRing(scene, { theme: 'nature', innerRadius: 37, outerRadius: 78, count: 52 });

    // Crystal Lagoon & Barn Landmark
    const lagoonWater = new THREE.Mesh(
      new THREE.CylinderGeometry(7.2, 7.5, 0.14, 24),
      new THREE.MeshPhysicalMaterial({ color: 0x0ea5e9, roughness: 0.14, clearcoat: 0.9 })
    );
    lagoonWater.position.set(18, 0.06, -4);
    scene.add(lagoonWater);

    const barnGrp = new THREE.Group();
    const barnBody = new THREE.Mesh(new THREE.BoxGeometry(5.5, 4.0, 5.0), new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.7 }));
    barnBody.position.y = 2.0;
    const barnRoof = new THREE.Mesh(new THREE.ConeGeometry(4.5, 2.5, 4), new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.75 }));
    barnRoof.rotation.y = Math.PI / 4;
    barnRoof.position.y = 5.2;
    barnGrp.add(barnBody, barnRoof);
    barnGrp.position.set(-22, 0, -10);
    scene.add(barnGrp);

    const BASKET_SLOTS: Array<{ x: number; z: number; hex: number; border: string; label: string }> = [
      { x: -16, z: 24, hex: 0x22c55e, border: '#22c55e', label: 'KORG #1' },
      { x: -5.5, z: 24, hex: 0x38bdf8, border: '#38bdf8', label: 'KORG #2' },
      { x: 5.5, z: 24, hex: 0xfacc15, border: '#facc15', label: 'KORG #3' },
      { x: 16, z: 24, hex: 0xc084fc, border: '#c084fc', label: 'KORG #4' }
    ];
    let assignedEggSlot = getMySlot() % 4;
    const stoneTex = makeStonePathTexture(maxAnisotropy);
    const basketNodes = BASKET_SLOTS.map((bs, idx) => {
      const homePad = new THREE.Mesh(
        new THREE.CylinderGeometry(3.2, 3.4, 0.16, 20),
        new THREE.MeshStandardMaterial({ map: stoneTex, color: 0xfef3c7, roughness: 0.8 })
      );
      homePad.position.set(bs.x, 0.08, bs.z);
      scene.add(homePad);

      const grp = new THREE.Group();
      const rim = new THREE.Mesh(
        new THREE.TorusGeometry(1.25, 0.2, 8, 20),
        new THREE.MeshStandardMaterial({ color: bs.hex, roughness: 0.45 })
      );
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 0.72;
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(1.25, 0.9, 0.72, 16),
        new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.75 })
      );
      base.position.y = 0.36;
      const sign = new THREE.Mesh(
        new THREE.BoxGeometry(2.4, 0.72, 0.14),
        new THREE.MeshStandardMaterial({
          map: makeNumberTexture(idx === assignedEggSlot ? 'DIN KORG' : bs.label, {
            bg: '#0f172a',
            fg: '#fef08a',
            border: bs.border,
            fontSize: 42,
            anisotropy: maxAnisotropy
          })
        })
      );
      sign.position.set(0, 1.75, 0);
      grp.add(base, rim, sign);
      grp.position.set(bs.x, 0, bs.z);
      scene.add(grp);
      return { grp, sign, ...bs };
    });

    // Egg Shop Stall
    const eggShop = buildShopStall('ÄGGBUTIK', 0xd97706, '#f59e0b', maxAnisotropy);
    eggShop.position.set(-24, 0, 20);
    eggShop.rotation.y = Math.PI / 4;
    scene.add(eggShop);

    // Interior Grove Trees
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2;
      const tr = i % 2 === 0 ? buildPineTree(1.2) : buildOakTree(1.1);
      tr.position.set(Math.cos(ang) * 34, 0, Math.sin(ang) * 34);
      scene.add(tr);
    }

    const hero = buildRobloxAvatar();
    hero.group.position.set(BASKET_SLOTS[assignedEggSlot].x, 0, 19);
    scene.add(hero.group);
    getPlayerPose = () => ({
      x: hero.group.position.x,
      y: hero.group.position.y,
      z: hero.group.position.z,
      yaw: hero.group.rotation.y
    });

    type EggTier = 'common' | 'spotted' | 'crystal' | 'gold' | 'rainbow';
    const TIER_VALUE: Record<EggTier, number> = {
      common: 10,
      spotted: 25,
      crystal: 65,
      gold: 160,
      rainbow: 450
    };
    const TIER_LABEL: Record<EggTier, string> = {
      common: 'Vanligt Ägg',
      spotted: 'Prickigt Ägg',
      crystal: 'Kristallägg',
      gold: 'Guldägg',
      rainbow: 'Regnbågsägg'
    };

    interface EggSpawn {
      mesh: THREE.Group;
      x: number;
      z: number;
      tier: EggTier;
      locked: boolean;
      respawn: number;
    }

    const eggs: EggSpawn[] = [];
    const spawnSpecs: Array<[number, number, EggTier, boolean]> = [
      [-8, 11, 'common', false],
      [8, 11, 'common', false],
      [-15, 4, 'spotted', false],
      [15, 4, 'spotted', false],
      [0, 2, 'crystal', true],
      [-21, -2, 'crystal', false],
      [25, -4, 'gold', false],
      [-12, -9, 'crystal', false],
      [12, -9, 'crystal', true],
      [0, -14, 'gold', true],
      [-22, -16, 'gold', false],
      [22, -16, 'gold', true],
      [-14, -23, 'gold', false],
      [14, -23, 'rainbow', true],
      [0, -27, 'rainbow', false],
      [-26, -26, 'rainbow', true],
      [26, -26, 'rainbow', false],
      [0, -8, 'spotted', false]
    ];

    spawnSpecs.forEach(([ex, ez, tier, locked]) => {
      const m = buildEggMesh(tier);
      m.position.set(ex, 0.05, ez);
      if (locked) {
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(0.68, 0.85, 16),
          new THREE.MeshBasicMaterial({ color: 0xf43f5e, side: THREE.DoubleSide })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.04;
        m.add(ring);
      }
      scene.add(m);
      eggs.push({ mesh: m, x: ex, z: ez, tier, locked, respawn: 0 });
    });

    // Collectible Speed Stars across the island
    const eggStars: Array<{ mesh: THREE.Group; x: number; z: number; respawn: number }> = [
      [-10, 14],
      [10, -10],
      [-18, -12],
      [18, 10]
    ].map(([sx, sz]) => {
      const m = buildBonusStarPickup(0x38bdf8);
      m.position.set(sx, 0.9, sz);
      scene.add(m);
      return { mesh: m, x: sx, z: sz, respawn: 0 };
    });

    // 5 Patrolling Guard Bots across the expanded island
    const guards: Array<{
      bot: ReturnType<typeof buildGuardBot>;
      ax: number;
      az: number;
      bx: number;
      bz: number;
      t: number;
      dir: number;
    }> = [
      { bot: buildGuardBot(), ax: -18, az: 0, bx: 18, bz: 0, t: 0.2, dir: 1 },
      { bot: buildGuardBot(), ax: -22, az: -11, bx: 22, bz: -11, t: 0.8, dir: -1 },
      { bot: buildGuardBot(), ax: -18, az: -20, bx: 18, bz: -20, t: 0.4, dir: 1 },
      { bot: buildGuardBot(), ax: -24, az: -26, bx: 24, bz: -26, t: 0.6, dir: -1 },
      { bot: buildGuardBot(), ax: 0, az: -24, bx: 0, bz: 8, t: 0.5, dir: 1 }
    ];
    guards.forEach((g) => scene.add(g.bot.group));

    let eggCoins = 0;
    let carryValues: number[] = [];
    let capacity = 3;
    let bootsLv = 0;
    let bagLv = 0;
    let cloakLeft = 0;
    let eggTurboLeft = 0;
    let vy = 0;
    let onGround = true;
    let walkTime = 0;
    let activeNest: EggSpawn | null = null;
    let clickTarget: THREE.Vector3 | null = null;
    let caughtCooldown = 0;

    let guardsFreezeLeft = 0;
    let coopSyncTick = 0;

    const syncHud = () => {
      setEggsHud({
        eggCoins,
        carrying: carryValues.length,
        capacity,
        bootsLv,
        bagLv,
        cloakLeft: Math.ceil(cloakLeft)
      });
      setArcadeHud({
        mult: 1 + bootsLv,
        combo: carryValues.length,
        nitro: Math.ceil(cloakLeft),
        extra: `🥚 Ägg-mynt: ${eggCoins} · Korg #${assignedEggSlot + 1}/4 (${carryValues.length}/${capacity})`
      });
    };
    syncHud();

    const bankEggs = () => {
      if (carryValues.length === 0) return;
      const totalEggVal = carryValues.reduce((a, b) => a + b, 0);
      const count = carryValues.length;
      carryValues = [];
      eggCoins += totalEggVal;
      addRawScore(Math.round(totalEggVal * diff.coinMult));
      addCoins(Math.max(4, Math.round((count * 6) * diff.coinMult)));
      playSfx('win', mutedRef.current);
      spawnSparks3D(basketNodes[assignedEggSlot].grp.position, 0xfacc15, 18);
      setFeedback({ text: `🥚 Lämnade ${count} ägg i Korg #${assignedEggSlot + 1}! +${totalEggVal} Ägg-mynt!`, ok: true });
      sendCoopSync({ basketCoins: eggCoins, carrying: 0 }, true);
      syncHud();
    };

    const pickEgg = (eg: EggSpawn) => {
      if (carryValues.length >= capacity) {
        setFeedback({ text: `Korgen är full (${capacity}/${capacity})! Spring tillbaka till KORG #${assignedEggSlot + 1}!`, ok: false });
        return;
      }
      eg.respawn = 9;
      eg.mesh.visible = false;
      const ownerMut = getOwnerForceMutations();
      const val = TIER_VALUE[eg.tier] * (ownerMut ? 5 : 1);
      carryValues.push(val);
      playSfx('correct', mutedRef.current);
      spawnSparks3D(_v3.set(eg.x, 0.8, eg.z), ownerMut ? 0xd946ef : 0xfacc15, 14);
      setFeedback({
        text: ownerMut
          ? `🌌 Plockade Kosmiskt Muterat ${TIER_LABEL[eg.tier]} (+${val}🪙)! Spring till Korg #${assignedEggSlot + 1}!`
          : `Plockade ${TIER_LABEL[eg.tier]} (+${val}🪙)! Spring till Korg #${assignedEggSlot + 1}!`,
        ok: true
      });
      syncHud();
    };

    onAnswerInput = (val) => {
      if (adminNoMathRef.current || val === getCurrentQ().answer) {
        if (activeNest && activeNest.respawn <= 0) {
          pickEgg(activeNest);
          activeNest = null;
          setNewQ(generateMathQuestion(tablesRef.current, 3));
        } else {
          eggCoins += 35;
          registerRight(_v3.copy(hero.group.position), 'Ägg-bonus +35🪙!');
          syncHud();
        }
      } else {
        registerWrong(_v3.copy(hero.group.position), 'Fel lås-kod!');
      }
    };

    onInteractAction = () => {
      const myB = BASKET_SLOTS[assignedEggSlot];
      const distBasket = Math.hypot(hero.group.position.x - myB.x, hero.group.position.z - myB.z);
      if (distBasket < 4.5) {
        bankEggs();
        return;
      }
      if (activeNest) {
        onAnswerInput(getCurrentQ().answer);
      }
    };

    onShopBuy = (item) => {
      if (item === 'boots') {
        const cost = 30 * Math.pow(2, bootsLv);
        if (eggCoins < cost) {
          setFeedback({ text: `Behöver ${cost} Ägg-mynt för Snabb-kängor!`, ok: false });
          return;
        }
        eggCoins -= cost;
        bootsLv += 1;
        playSfx('win', mutedRef.current);
        setFeedback({ text: `👟 Snabb-kängor Nivå ${bootsLv}!`, ok: true });
      } else if (item === 'bag') {
        const cost = 40 * Math.pow(2, bagLv);
        if (eggCoins < cost) {
          setFeedback({ text: `Behöver ${cost} Ägg-mynt för Större Korg!`, ok: false });
          return;
        }
        eggCoins -= cost;
        bagLv += 1;
        capacity += 3;
        playSfx('win', mutedRef.current);
        setFeedback({ text: `🧺 Korg utökad till ${capacity} ägg!`, ok: true });
      } else if (item === 'cloak') {
        if (eggCoins < 50) {
          setFeedback({ text: 'Behöver 50 Ägg-mynt för Osynlighetsmantel!', ok: false });
          return;
        }
        eggCoins -= 50;
        cloakLeft = 20;
        playSfx('win', mutedRef.current);
        setFeedback({ text: '👻 Osynlighetsmantel aktiv i 20s! Vakter ser dig inte!', ok: true });
      }
      syncHud();
    };

    onKeyAction = (k) => {
      const l = k.toLowerCase();
      if (l === ' ' && onGround) {
        vy = 9.5;
        onGround = false;
        playSfx('jump', mutedRef.current);
      }
      if (l === 'e') onInteractAction();
      if (l === '1' || l === '2' || l === '3') {
        const v = getCurrentQ().choices[Number(l) - 1];
        if (v !== undefined) onAnswerInput(v);
      }
    };

    onPointerDownScene = (ev) => {
      raycaster.setFromCamera(getNDC(ev), camera);
      if (raycaster.ray.intersectPlane(_groundPlane, _v3)) {
        clickTarget = _v3.clone();
      }
    };

    onUpdate = (dt, elapsed) => {
      const liveEggSlot = getMySlot() % 4;
      if (liveEggSlot !== assignedEggSlot) {
        assignedEggSlot = liveEggSlot;
        basketNodes.forEach((bn, idx) => {
          updateSignMesh(bn.sign, idx === assignedEggSlot ? 'DIN KORG' : bn.label, {
            bg: '#0f172a',
            fg: '#fef08a',
            border: bn.border,
            fontSize: 42
          });
        });
        syncHud();
      }
      coopSyncTick += dt;
      if (coopSyncTick >= 1.2) {
        coopSyncTick = 0;
        const peersNow = getPeers();
        basketNodes.forEach((bn, idx) => {
          if (idx === assignedEggSlot) return;
          const peer = peersNow.find((p) => (p.slot ?? 0) % 4 === idx);
          const tag = peer ? `${peer.username.slice(0, 7)} ${Number(peer.coopState?.basketCoins ?? 0)}🪙` : bn.label;
          updateSignMesh(bn.sign, tag, { bg: '#0f172a', fg: '#e2e8f0', border: bn.border, fontSize: 36 });
        });
      }

      if (caughtCooldown > 0) caughtCooldown -= dt;
      if (guardsFreezeLeft > 0) guardsFreezeLeft = Math.max(0, guardsFreezeLeft - dt);
      if (eggTurboLeft > 0) eggTurboLeft = Math.max(0, eggTurboLeft - dt);
      if (cloakLeft > 0) {
        cloakLeft = Math.max(0, cloakLeft - dt);
        if (Math.floor(cloakLeft) !== Math.floor(cloakLeft + dt)) syncHud();
      }

      for (const st of eggStars) {
        if (st.respawn > 0) {
          st.respawn -= dt;
          if (st.respawn <= 0) st.mesh.visible = true;
        } else {
          st.mesh.rotation.y += dt * 2.5;
          if (Math.hypot(hero.group.position.x - st.x, hero.group.position.z - st.z) < 1.8) {
            st.respawn = 12;
            st.mesh.visible = false;
            eggTurboLeft = 6;
            eggCoins += 30;
            addRawScore(35);
            playSfx('correct', mutedRef.current);
            spawnSparks3D(_v3.set(st.x, 1, st.z), 0x38bdf8, 12);
            setFeedback({ text: '⚡ Turbokraft 6s +30 Ägg-mynt!', ok: true });
            syncHud();
          }
        }
      }

      const spd = (8.8 + bootsLv * 1.8) * (eggTurboLeft > 0 ? 1.45 : 1) * (adminSpeedRef.current ? 1.75 : 1);
      let mx = 0;
      let mz = 0;
      if (heldKeys.has('a') || heldKeys.has('arrowleft')) mx -= 1;
      if (heldKeys.has('d') || heldKeys.has('arrowright')) mx += 1;
      if (heldKeys.has('w') || heldKeys.has('arrowup')) mz -= 1;
      if (heldKeys.has('s') || heldKeys.has('arrowdown')) mz += 1;

      if (mx !== 0 || mz !== 0) {
        clickTarget = null;
        const len = Math.hypot(mx, mz);
        const { rx, rz } = rotateMove(mx / len, mz / len);
        hero.group.position.x = THREE.MathUtils.clamp(hero.group.position.x + rx * spd * dt, -32, 32);
        hero.group.position.z = THREE.MathUtils.clamp(hero.group.position.z + rz * spd * dt, -32, 29);
        hero.group.rotation.y = Math.atan2(rx, rz);
        walkTime += dt * 9;
      } else if (clickTarget) {
        const dx = clickTarget.x - hero.group.position.x;
        const dz = clickTarget.z - hero.group.position.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.4) {
          hero.group.position.x = THREE.MathUtils.clamp(hero.group.position.x + (dx / d) * spd * dt, -32, 32);
          hero.group.position.z = THREE.MathUtils.clamp(hero.group.position.z + (dz / d) * spd * dt, -32, 29);
          hero.group.rotation.y = Math.atan2(dx, dz);
          walkTime += dt * 9;
        } else {
          clickTarget = null;
        }
      }

      if (!onGround) {
        vy -= 24 * dt;
        hero.group.position.y += vy * dt;
        if (hero.group.position.y <= 0) {
          hero.group.position.y = 0;
          vy = 0;
          onGround = true;
        }
      }
      swingHeroLimbs(hero, walkTime, mx !== 0 || mz !== 0 || Boolean(clickTarget));

      // Home Basket Auto-Bank
      const myBasket = BASKET_SLOTS[assignedEggSlot];
      if (carryValues.length > 0 && Math.hypot(hero.group.position.x - myBasket.x, hero.group.position.z - myBasket.z) < 2.6) {
        bankEggs();
      }

      // Egg Pickups & Respawns
      let foundNest: EggSpawn | null = null;
      for (const eg of eggs) {
        if (eg.respawn > 0) {
          eg.respawn -= dt;
          if (eg.respawn <= 0) {
            eg.mesh.visible = true;
          }
          continue;
        }
        eg.mesh.rotation.y = elapsed * 1.4;
        const d = Math.hypot(hero.group.position.x - eg.x, hero.group.position.z - eg.z);
        if (d < 1.55) {
          if (!eg.locked || adminNoMathRef.current) {
            pickEgg(eg);
          } else {
            foundNest = eg;
          }
        }
      }
      activeNest = foundNest;
      setProximityHint(
        activeNest
          ? `🔒 Låst ${TIER_LABEL[activeNest.tier]}! Välj rätt svar (${getCurrentQ().a} × ${getCurrentQ().b}) nedan!`
          : null
      );

      // Guard Bot Patrols & Detection
      for (const gd of guards) {
        if (guardsFreezeLeft <= 0) {
          gd.t += gd.dir * 0.16 * diff.speedMult * dt;
          if (gd.t >= 1) {
            gd.t = 1;
            gd.dir = -1;
          } else if (gd.t <= 0) {
            gd.t = 0;
            gd.dir = 1;
          }
          const gx = THREE.MathUtils.lerp(gd.ax, gd.bx, gd.t);
          const gz = THREE.MathUtils.lerp(gd.az, gd.bz, gd.t);
          gd.bot.group.position.set(gx, 0, gz);
          gd.bot.group.rotation.y = gd.dir > 0 ? Math.PI / 2 : -Math.PI / 2;

          if (cloakLeft <= 0 && caughtCooldown <= 0 && !adminGodRef.current) {
            const d = Math.hypot(hero.group.position.x - gx, hero.group.position.z - gz);
            if (d < 2.4) {
              caughtCooldown = 2.4;
              carryValues = [];
              hero.group.position.set(myBasket.x, 0, 12);
              registerWrong(_v3.set(gx, 1, gz), 'Vakt fångade dig! Tappade ägg!');
              syncHud();
            }
          }
        } else {
          gd.bot.group.rotation.y += dt * 4;
        }
      }

      setMinimap({
        range: 34,
        playerX: hero.group.position.x,
        playerZ: hero.group.position.z,
        playerYaw: hero.group.rotation.y,
        dots: [
          ...BASKET_SLOTS.map((b) => ({ x: b.x, z: b.z, color: b.border, size: 5.5 })),
          ...eggs.filter((e) => e.respawn <= 0).map((e) => ({ x: e.x, z: e.z, color: e.locked ? '#f43f5e' : '#38bdf8', size: 3.5 })),
          ...guards.map((g) => ({ x: g.bot.group.position.x, z: g.bot.group.position.z, color: '#ef4444', size: 4.5 }))
        ]
      });

      _cam.set(hero.group.position.x * 0.75, 8.2, hero.group.position.z + 10.5);
      camera.position.lerp(_cam, 1 - Math.exp(-7 * dt));
      _look.set(hero.group.position.x, 1.0, hero.group.position.z - 2.0);
      camera.lookAt(_look);
    };

    onGameAdmin = (cmd, arg) => {
      if (cmd === 'game-money') {
        const amt = arg ?? 2500;
        eggCoins += amt;
        syncHud();
        return { ok: true, text: `🥚 +${amt.toLocaleString('sv-SE')} Ägg-mynt!` };
      }
      if (cmd === 'eggs-max') {
        eggCoins += 10000;
        capacity = 15;
        cloakLeft = 60;
        syncHud();
        return { ok: true, text: '🥚 +10 000 Ägg-mynt, Korg 15 & Osynlighetsmantel 60s!' };
      }
      if (cmd === 'abuse-eggs' || cmd.startsWith('abuse-')) {
        guardsFreezeLeft = 18;
        cloakLeft = Math.max(cloakLeft, 18);
        eggCoins += 750;
        eggs.forEach((e) => {
          e.respawn = 0;
          e.mesh.visible = true;
          e.tier = 'rainbow';
        });
        addRawScore(350);
        addCoins(35);
        spawnSparks3D(hero.group.position, 0xfacc15, 28);
        setFeedback({ text: '👑 ADMIN ABUSE: Vakter frysta 18s + Alla nästen är REGNBÅGSÄGG! +750 Ägg-mynt!', ok: true });
        syncHud();
        return { ok: true, text: '🥚 Egg Hunter Admin Abuse aktiverad!' };
      }
      return null;
    };
  }

  // ===========================================================================
  // 3. PANDA RESORT 3D (Recreation of Panda Resort)
  // ===========================================================================
  else if (slug === 'pandaresort-3x3') {
    addGradientSkyDome(scene, {
      topColor: '#052e2b',
      midColor: '#0f4c3a',
      horizonColor: '#166534',
      sun: true,
      sunColor: '#fde047'
    });
    scene.fog = new THREE.Fog(0x166534, 44, 150);

    const grassTex = makeGrassTexture(maxAnisotropy);
    grassTex.repeat.set(16, 16);
    const valley = new THREE.Mesh(
      new THREE.PlaneGeometry(175, 175),
      new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.9 })
    );
    valley.rotation.x = -Math.PI / 2;
    valley.receiveShadow = true;
    scene.add(valley);

    addScenicHorizonRing(scene, { theme: 'bamboo', innerRadius: 36, outerRadius: 82, count: 58 });

    const stoneTex = makeStonePathTexture(maxAnisotropy);
    const plaza = new THREE.Mesh(
      new THREE.CylinderGeometry(7.0, 7.6, 0.16, 28),
      new THREE.MeshStandardMaterial({ map: stoneTex, color: 0xd6d3d1, roughness: 0.85 })
    );
    plaza.position.y = 0.08;
    scene.add(plaza);

    // Central Golden Koi Fountain Landmark
    const koiWater = new THREE.Mesh(
      new THREE.CylinderGeometry(3.4, 3.4, 0.25, 22),
      new THREE.MeshPhysicalMaterial({ color: 0x38bdf8, roughness: 0.12, clearcoat: 1 })
    );
    koiWater.position.y = 0.22;
    const fountainPillar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.75, 2.2, 14),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.65, roughness: 0.25 })
    );
    fountainPillar.position.y = 1.25;
    scene.add(koiWater, fountainPillar);

    // Collectible Wild Golden Bamboo Shoots around the big valley
    const bambooShoots: Array<{ mesh: THREE.Group; x: number; z: number; respawn: number }> = [
      [-24, 0],
      [24, 0],
      [0, 26],
      [0, -26],
      [-25, -24],
      [25, 24]
    ].map(([bx, bz]) => {
      const m = buildBonusStarPickup(0x4ade80);
      m.position.set(bx, 0.9, bz);
      scene.add(m);
      return { mesh: m, x: bx, z: bz, respawn: 0 };
    });

    const RESORT_PLOTS: Array<{ ox: number; oz: number; col: string; hex: number }> = [
      { ox: -14, oz: 14, col: '#22c55e', hex: 0x22c55e },
      { ox: 14, oz: 14, col: '#38bdf8', hex: 0x38bdf8 },
      { ox: -14, oz: -14, col: '#facc15', hex: 0xfacc15 },
      { ox: 14, oz: -14, col: '#c084fc', hex: 0xc084fc }
    ];
    let assignedResortSlot = getMySlot() % 4;

    const plotSigns = RESORT_PLOTS.map((rp, idx) => {
      const sign = new THREE.Mesh(
        new THREE.BoxGeometry(3.4, 0.95, 0.2),
        new THREE.MeshStandardMaterial({
          map: makeNumberTexture(idx === assignedResortSlot ? `DIN RESORT #${idx + 1}` : `RESORT #${idx + 1}`, {
            bg: '#064e3b',
            fg: '#fde047',
            border: rp.col,
            fontSize: 38,
            anisotropy: maxAnisotropy
          })
        })
      );
      sign.position.set(rp.ox, 2.2, rp.oz + 6.4);
      scene.add(sign);
      return sign;
    });

    const hero = buildRobloxAvatar();
    hero.group.position.set(RESORT_PLOTS[assignedResortSlot].ox, 0, RESORT_PLOTS[assignedResortSlot].oz + 2);
    scene.add(hero.group);
    getPlayerPose = () => ({
      x: hero.group.position.x,
      y: hero.group.position.y,
      z: hero.group.position.z,
      yaw: hero.group.rotation.y
    });

    type BldgId = 'cafe' | 'spa' | 'cabin' | 'park' | 'pagoda';
    interface ResortBldg {
      id: BldgId;
      name: string;
      relX: number;
      relZ: number;
      x: number;
      z: number;
      level: number;
      baseCost: number;
      baseIncome: number;
      group: THREE.Group;
    }

    const basePlot = RESORT_PLOTS[assignedResortSlot];
    const bldgs: ResortBldg[] = [
      { id: 'cafe', name: 'Bambu-kafé', relX: -4.2, relZ: 1.5, x: basePlot.ox - 4.2, z: basePlot.oz + 1.5, level: 1, baseCost: 40, baseIncome: 4, group: new THREE.Group() },
      { id: 'spa', name: 'Varma Källor Spa', relX: 4.2, relZ: 1.5, x: basePlot.ox + 4.2, z: basePlot.oz + 1.5, level: 0, baseCost: 90, baseIncome: 10, group: new THREE.Group() },
      { id: 'cabin', name: 'Gäststugor', relX: -4.2, relZ: -4.2, x: basePlot.ox - 4.2, z: basePlot.oz - 4.2, level: 0, baseCost: 220, baseIncome: 24, group: new THREE.Group() },
      { id: 'park', name: 'Pandapark', relX: 4.2, relZ: -4.2, x: basePlot.ox + 4.2, z: basePlot.oz - 4.2, level: 0, baseCost: 550, baseIncome: 55, group: new THREE.Group() },
      { id: 'pagoda', name: 'Zen-pagod', relX: 0, relZ: -6.2, x: basePlot.ox, z: basePlot.oz - 6.2, level: 0, baseCost: 1400, baseIncome: 140, group: new THREE.Group() }
    ];

    const rebuildBldg = (b: ResortBldg) => {
      scene.remove(b.group);
      b.group = buildResortBuilding(b.id, b.level);
      b.group.position.set(b.x, 0, b.z);
      scene.add(b.group);
    };
    bldgs.forEach(rebuildBldg);

    // Cute roaming Panda Guests!
    const pandas: Array<{ mesh: THREE.Group; tx: number; tz: number; wait: number }> = [];
    const spawnPanda = (x: number, z: number) => {
      const p = buildFarmPet('panda');
      p.position.set(x, 0, z);
      scene.add(p);
      pandas.push({ mesh: p, tx: (Math.random() - 0.5) * 32, tz: (Math.random() - 0.5) * 32, wait: 0 });
    };
    spawnPanda(-4, -2);
    spawnPanda(4, -3);
    spawnPanda(0, 8);
    spawnPanda(-14, 4);
    spawnPanda(14, -4);

    let bambooCoins = 50;
    let passiveAccum = 0;
    let walkTime = 0;
    let clickTarget: THREE.Vector3 | null = null;
    let nearbyPandaIdx = -1;

    const getBldgCost = (b: ResortBldg) => Math.round(b.baseCost * Math.pow(2.1, b.level));
    const getBldgIncome = (b: ResortBldg) => (b.level === 0 ? 0 : b.baseIncome * b.level);

    const syncResort = () => {
      const totalInc = bldgs.reduce((s, b) => s + getBldgIncome(b), 0);
      const totalLv = bldgs.reduce((s, b) => s + b.level, 0);
      const stars = Math.min(5, Math.max(1, Math.ceil(totalLv / 3)));
      setResortHud({
        bamboo: Math.floor(bambooCoins),
        incomePerSec: totalInc,
        stars,
        guests: pandas.length,
        buildings: bldgs.map((b) => ({
          id: b.id,
          name: b.name,
          level: b.level,
          nextCost: getBldgCost(b),
          income: getBldgIncome(b)
        }))
      });
    };
    syncResort();

    const serveOrder = (val: number) => {
      const q = getCurrentQ();
      if (adminNoMathRef.current || val === q.answer) {
        const totalLv = bldgs.reduce((s, b) => s + b.level, 0);
        const reward = Math.round((35 + totalLv * 14) * diff.coinMult);
        bambooCoins += reward;
        registerRight(_v3.copy(hero.group.position), `Pandaservering +${reward}🎍!`);
        syncResort();
      } else {
        registerWrong(_v3.copy(hero.group.position), 'Fel pandabeställning!');
      }
    };

    onAnswerInput = serveOrder;
    onInteractAction = () => {
      if (nearbyPandaIdx >= 0) {
        serveOrder(getCurrentQ().answer);
      }
    };

    onShopBuy = (itemId) => {
      const b = bldgs.find((x) => x.id === itemId);
      if (!b) return;
      if (b.level >= 3) {
        setFeedback({ text: `${b.name} är redan maxnivå (Lv 3 Guld)!`, ok: true });
        return;
      }
      const cost = getBldgCost(b);
      if (bambooCoins < cost) {
        setFeedback({ text: `Behöver ${cost} Bambu-mynt! Servera pandor med gångertabellen!`, ok: false });
        return;
      }
      bambooCoins -= cost;
      b.level += 1;
      rebuildBldg(b);
      spawnSparks3D(_v3.set(b.x, 1.5, b.z), 0xfacc15, 20);
      playSfx('win', mutedRef.current);
      addRawScore(120 * b.level);
      addCoins(12);
      if (pandas.length < 7) {
        spawnPanda(b.x, b.z + 2.5);
      }
      setFeedback({ text: `🏗️ Byggde ${b.name} till Nivå ${b.level}! +${getBldgIncome(b)}🎍/sek!`, ok: true });
      syncResort();
    };

    onKeyAction = (k) => {
      const l = k.toLowerCase();
      if (l === 'e') onInteractAction();
      if (l === '1' || l === '2' || l === '3') {
        const v = getCurrentQ().choices[Number(l) - 1];
        if (v !== undefined) serveOrder(v);
      }
    };

    onPointerDownScene = (ev) => {
      raycaster.setFromCamera(getNDC(ev), camera);
      if (raycaster.ray.intersectPlane(_groundPlane, _v3)) {
        clickTarget = _v3.clone();
      }
    };

    onUpdate = (dt, elapsed) => {
      const liveResortSlot = getMySlot() % 4;
      if (liveResortSlot !== assignedResortSlot) {
        assignedResortSlot = liveResortSlot;
        const pNext = RESORT_PLOTS[assignedResortSlot];
        bldgs.forEach((b) => {
          b.x = pNext.ox + b.relX;
          b.z = pNext.oz + b.relZ;
          rebuildBldg(b);
        });
        hero.group.position.set(pNext.ox, 0, pNext.oz + 2);
        plotSigns.forEach((s, i) => {
          updateSignMesh(s, i === assignedResortSlot ? `DIN RESORT #${i + 1}` : `RESORT #${i + 1}`, {
            bg: '#064e3b',
            fg: '#fde047',
            border: RESORT_PLOTS[i].col,
            fontSize: 38
          });
        });
      }

      for (const sh of bambooShoots) {
        if (sh.respawn > 0) {
          sh.respawn -= dt;
          if (sh.respawn <= 0) sh.mesh.visible = true;
        } else {
          sh.mesh.rotation.y += dt * 2.4;
          if (Math.hypot(hero.group.position.x - sh.x, hero.group.position.z - sh.z) < 1.8) {
            sh.respawn = 12;
            sh.mesh.visible = false;
            bambooCoins += 30;
            addRawScore(25);
            addCoins(2);
            playSfx('correct', mutedRef.current);
            spawnSparks3D(_v3.set(sh.x, 1, sh.z), 0x4ade80, 12);
            setFeedback({ text: '🎍 Vild Bambu +30🎍 +2🪙!', ok: true });
            syncResort();
          }
        }
      }

      const spd = 9.0 * (adminSpeedRef.current ? 1.75 : 1);
      let mx = 0;
      let mz = 0;
      if (heldKeys.has('a') || heldKeys.has('arrowleft')) mx -= 1;
      if (heldKeys.has('d') || heldKeys.has('arrowright')) mx += 1;
      if (heldKeys.has('w') || heldKeys.has('arrowup')) mz -= 1;
      if (heldKeys.has('s') || heldKeys.has('arrowdown')) mz += 1;

      if (mx !== 0 || mz !== 0) {
        clickTarget = null;
        const len = Math.hypot(mx, mz);
        const { rx, rz } = rotateMove(mx / len, mz / len);
        hero.group.position.x = THREE.MathUtils.clamp(hero.group.position.x + rx * spd * dt, -31, 31);
        hero.group.position.z = THREE.MathUtils.clamp(hero.group.position.z + rz * spd * dt, -31, 31);
        hero.group.rotation.y = Math.atan2(rx, rz);
        walkTime += dt * 9;
      } else if (clickTarget) {
        const dx = clickTarget.x - hero.group.position.x;
        const dz = clickTarget.z - hero.group.position.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.35) {
          hero.group.position.x = THREE.MathUtils.clamp(hero.group.position.x + (dx / d) * spd * dt, -31, 31);
          hero.group.position.z = THREE.MathUtils.clamp(hero.group.position.z + (dz / d) * spd * dt, -31, 31);
          hero.group.rotation.y = Math.atan2(dx, dz);
          walkTime += dt * 9;
        } else {
          clickTarget = null;
        }
      }
      swingHeroLimbs(hero, walkTime, mx !== 0 || mz !== 0 || Boolean(clickTarget));

      // Passive Resort Income
      const totalInc = bldgs.reduce((s, b) => s + getBldgIncome(b), 0);
      passiveAccum += totalInc * dt;
      if (passiveAccum >= 1) {
        const gain = Math.floor(passiveAccum);
        passiveAccum -= gain;
        bambooCoins += gain;
        syncResort();
        sendCoopSync({ bamboo: Math.floor(bambooCoins), stars: Math.min(5, Math.max(1, Math.ceil(bldgs.reduce((s, b) => s + b.level, 0) / 3))) });
      }

      // Roaming Pandas
      let nearest = -1;
      let nearestD = 3.2;
      pandas.forEach((p, idx) => {
        const dx = p.tx - p.mesh.position.x;
        const dz = p.tz - p.mesh.position.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.4) {
          p.wait -= dt;
          if (p.wait <= 0) {
            const built = bldgs.filter((b) => b.level > 0);
            if (built.length > 0 && Math.random() < 0.7) {
              const targetB = built[Math.floor(Math.random() * built.length)];
              p.tx = targetB.x + (Math.random() - 0.5) * 5;
              p.tz = targetB.z + 3.5;
            } else {
              p.tx = (Math.random() - 0.5) * 32;
              p.tz = (Math.random() - 0.5) * 32;
            }
            p.wait = 1.5;
          }
        } else {
          p.mesh.position.x += (dx / d) * 2.1 * dt;
          p.mesh.position.z += (dz / d) * 2.1 * dt;
          p.mesh.rotation.y = Math.atan2(dx, dz);
          p.mesh.position.y = Math.abs(Math.sin(elapsed * 7 + idx)) * 0.12;
        }
        const dp = Math.hypot(hero.group.position.x - p.mesh.position.x, hero.group.position.z - p.mesh.position.z);
        if (dp < nearestD) {
          nearestD = dp;
          nearest = idx;
        }
      });
      nearbyPandaIdx = nearest;
      setProximityHint(
        nearbyPandaIdx >= 0
          ? `🐼 Pandagäst vill ha svar på ${getCurrentQ().a} × ${getCurrentQ().b}! (Klicka svarsknapp eller E)`
          : null
      );

      setMinimap({
        range: 34,
        playerX: hero.group.position.x,
        playerZ: hero.group.position.z,
        playerYaw: hero.group.rotation.y,
        dots: [
          ...RESORT_PLOTS.map((rp) => ({ x: rp.ox, z: rp.oz, color: rp.col, size: 6.5 })),
          ...bldgs.map((b) => ({ x: b.x, z: b.z, color: b.level > 0 ? '#22c55e' : '#94a3b8', size: 4.5 })),
          ...pandas.map((p) => ({ x: p.mesh.position.x, z: p.mesh.position.z, color: '#ffffff', size: 3.5 }))
        ]
      });

      _cam.set(hero.group.position.x * 0.72, 8.6, hero.group.position.z + 10.6);
      camera.position.lerp(_cam, 1 - Math.exp(-7 * dt));
      _look.set(hero.group.position.x, 1.0, hero.group.position.z - 2.0);
      camera.lookAt(_look);
    };

    onGameAdmin = (cmd, arg) => {
      if (cmd === 'game-money') {
        const amt = arg ?? 10000;
        bambooCoins += amt;
        syncResort();
        return { ok: true, text: `🐼 +${amt.toLocaleString('sv-SE')} Bambu-mynt!` };
      }
      if (cmd === 'panda-max') {
        bambooCoins += 1_000_000;
        bldgs.forEach((b) => {
          b.level = 3;
          rebuildBldg(b);
        });
        while (pandas.length < 7) spawnPanda((Math.random() - 0.5) * 10, (Math.random() - 0.5) * 8);
        syncResort();
        return { ok: true, text: '🐼 +1M Bambu-mynt & ALLA 5 Resortbyggnader uppgraderade till Nivå 3 Guld!' };
      }
      if (cmd === 'abuse-panda' || cmd.startsWith('abuse-')) {
        bambooCoins += 50_000;
        bldgs.forEach((b) => {
          b.level = Math.min(3, b.level + 1);
          rebuildBldg(b);
        });
        for (let k = 0; k < 5 && pandas.length < 14; k++) {
          spawnPanda((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14);
        }
        addRawScore(450);
        addCoins(40);
        spawnSparks3D(hero.group.position, 0xfacc15, 28);
        setFeedback({ text: '👑 ADMIN ABUSE: VIP Guld-Panda Invasion! +50K Bambu + +1 nivå på alla hus!', ok: true });
        syncResort();
        return { ok: true, text: '🐼 Panda Resort Admin Abuse aktiverad!' };
      }
      return null;
    };
  }

  // ===========================================================================
  // 4. SPEED ESCAPE 3D (Recreation of 3x3 Speed Escape)
  // ===========================================================================
  else if (slug === 'speedescape-3x3') {
    addGradientSkyDome(scene, {
      topColor: '#130c2e',
      midColor: '#3b0764',
      horizonColor: '#0e7490',
      stars: true,
      nebulaColor: 'rgba(236,72,153,0.2)'
    });
    scene.fog = new THREE.Fog(0x0e7490, 48, 175);

    const hero = buildRobloxAvatar();
    const speedSpawnX = ((getMySlot() % Math.max(1, maxSlots)) - (maxSlots - 1) / 2) * 1.0;
    hero.group.position.set(speedSpawnX, 0, 0);
    scene.add(hero.group);
    getPlayerPose = () => ({
      x: hero.group.position.x,
      y: hero.group.position.y,
      z: hero.group.position.z,
      yaw: hero.group.rotation.y
    });
    camera.position.set(0, 4.8, 8.5);

    const trackLen = 260;
    const candyTex = makeCheckerBoardTexture('#db2777', '#0891b2', 8);
    candyTex.repeat.set(3, 34);
    const track = new THREE.Mesh(
      new THREE.BoxGeometry(14, 0.5, trackLen),
      new THREE.MeshStandardMaterial({ map: candyTex, roughness: 0.45 })
    );
    track.position.set(0, -0.25, -trackLen / 2 + 10);
    track.receiveShadow = true;
    scene.add(track);

    // Towering Neon Skyscraper Borders flanking the 260m Track
    addScenicHorizonRing(scene, { theme: 'neon', innerRadius: 34, outerRadius: 95, count: 64 });
    const railMat = new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 0.7 });
    [-7.15, 7.15].forEach((rx) => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.75, trackLen), railMat);
      rail.position.set(rx, 0.37, -trackLen / 2 + 10);
      scene.add(rail);
    });
    // Neon Overhead Arches every 40m
    [-35, -75, -115, -155, -195].forEach((az) => {
      const arch = new THREE.Mesh(
        new THREE.TorusGeometry(7.6, 0.28, 8, 22, Math.PI),
        new THREE.MeshStandardMaterial({ color: 0xf472b6, emissive: 0xec4899, emissiveIntensity: 1.1 })
      );
      arch.position.set(0, 0, az);
      scene.add(arch);
    });

    // Trophy Finish Arch at Z = -230
    const finishGate = buildPortalGate('MÅL!', 0xfacc15, maxAnisotropy);
    finishGate.group.position.set(0, 0, -230);
    finishGate.group.scale.set(2.8, 1.6, 1);
    scene.add(finishGate.group);

    // 20 Moving Candy Rollers / Hurdles along the 260m course
    const obstacles: Array<{ mesh: THREE.Mesh; baseX: number; z: number; amp: number; speed: number }> = [];
    const rollerMat = new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xbe123c, emissiveIntensity: 0.4, roughness: 0.3 });
    for (let i = 0; i < 20; i++) {
      const z = -14 - i * 10.6;
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 3.8, 14), rollerMat);
      m.rotation.z = Math.PI / 2;
      m.position.set(0, 0.65, z);
      scene.add(m);
      obstacles.push({ mesh: m, baseX: (i % 2 === 0 ? -1 : 1) * 1.8, z, amp: 4.1, speed: 1.45 + i * 0.08 });
    }

    // 8 Glowing Speed Booster Pads
    const boostPads: Array<{ mesh: THREE.Mesh; z: number }> = [];
    const padMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xeab308, emissiveIntensity: 1.1 });
    [-20, -48, -76, -104, -134, -162, -190, -214].forEach((pz) => {
      const pad = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.14, 2.4), padMat);
      pad.position.set(0, 0.07, pz);
      scene.add(pad);
      boostPads.push({ mesh: pad, z: pz });
    });

    // 10 Collectible Nitro Stars along the lanes
    const nitroStars: Array<{ mesh: THREE.Group; x: number; z: number; respawn: number }> = [];
    for (let i = 0; i < 10; i++) {
      const sx = ((i % 3) - 1) * 3.8;
      const sz = -18 - i * 21;
      const m = buildBonusStarPickup(0x22d3ee);
      m.position.set(sx, 0.9, sz);
      scene.add(m);
      nitroStars.push({ mesh: m, x: sx, z: sz, respawn: 0 });
    }

    let speedLevel = 1;
    let sector = 1;
    let vy = 0;
    let onGround = true;
    let walkTime = 0;
    let boostBurst = 0;

    const syncHud = () => {
      setArcadeHud({
        mult: speedLevel,
        combo: sector,
        nitro: Math.round(boostBurst * 10),
        extra: `⚡ Fart-nivå Lv ${speedLevel} · Sektor ${sector}`
      });
    };
    syncHud();

    const answerSpeedBoost = (val: number) => {
      if (adminNoMathRef.current || val === getCurrentQ().answer) {
        speedLevel += 2;
        boostBurst = 2.0;
        registerRight(_v3.copy(hero.group.position), `⚡ FART-BOOST! Lv ${speedLevel}!`);
        syncHud();
      } else {
        registerWrong(_v3.copy(hero.group.position), 'Fel svar! Fart sänkt!');
        speedLevel = Math.max(1, speedLevel - 1);
        syncHud();
      }
    };

    onAnswerInput = answerSpeedBoost;
    onKeyAction = (k) => {
      const l = k.toLowerCase();
      if (l === ' ' && onGround) {
        vy = 10.8;
        onGround = false;
        playSfx('jump', mutedRef.current);
      }
      if (l === 'e' && adminNoMathRef.current) {
        answerSpeedBoost(getCurrentQ().answer);
      }
      if (l === '1' || l === '2' || l === '3') {
        const v = getCurrentQ().choices[Number(l) - 1];
        if (v !== undefined) answerSpeedBoost(v);
      }
    };

    onUpdate = (dt, elapsed) => {
      if (boostBurst > 0) boostBurst = Math.max(0, boostBurst - dt);
      const forwardSpd = (7.2 + speedLevel * 1.1 + (boostBurst > 0 ? 5.5 : 0)) * (adminSpeedRef.current ? 1.65 : 1);
      const strafeSpd = 9.0;

      let mx = 0;
      let mz = 0;
      if (heldKeys.has('a') || heldKeys.has('arrowleft')) mx -= 1;
      if (heldKeys.has('d') || heldKeys.has('arrowright')) mx += 1;
      if (heldKeys.has('w') || heldKeys.has('arrowup')) mz -= 1;
      if (heldKeys.has('s') || heldKeys.has('arrowdown')) mz += 1;

      const { rx: rmX, rz: rmZ } = rotateMove(mx, mz);
      hero.group.position.x = THREE.MathUtils.clamp(hero.group.position.x + rmX * strafeSpd * dt, -6.1, 6.1);
      hero.group.position.z += rmZ * forwardSpd * dt;
      if (mx !== 0 || mz !== 0) {
        hero.group.rotation.y = Math.atan2(rmX, rmZ);
        walkTime += dt * 12;
      }

      if (!onGround) {
        vy -= 26 * dt;
        hero.group.position.y += vy * dt;
        if (hero.group.position.y <= 0) {
          hero.group.position.y = 0;
          vy = 0;
          onGround = true;
        }
      }
      swingHeroLimbs(hero, walkTime, mx !== 0 || mz !== 0);

      for (const ns of nitroStars) {
        if (ns.respawn > 0) {
          ns.respawn -= dt;
          if (ns.respawn <= 0) ns.mesh.visible = true;
        } else {
          ns.mesh.rotation.y += dt * 2.6;
          if (Math.hypot(hero.group.position.x - ns.x, hero.group.position.z - ns.z) < 1.65) {
            ns.respawn = 10;
            ns.mesh.visible = false;
            boostBurst = Math.max(boostBurst, 1.5);
            addRawScore(40);
            addCoins(2);
            playSfx('correct', mutedRef.current);
            spawnSparks3D(hero.group.position, 0x22d3ee, 10);
          }
        }
      }

      for (const pad of boostPads) {
        if (Math.abs(hero.group.position.z - pad.z) < 1.5 && Math.abs(hero.group.position.x) < 2.6 && boostBurst <= 0.2) {
          boostBurst = 1.8;
          spawnSparks3D(hero.group.position, 0xfacc15, 10);
          playSfx('jump', mutedRef.current);
        }
      }

      for (const ob of obstacles) {
        ob.mesh.position.x = ob.baseX + Math.sin(elapsed * ob.speed * diff.speedMult) * ob.amp;
        ob.mesh.rotation.x += dt * 4;
        if (
          Math.abs(hero.group.position.z - ob.z) < 0.95 &&
          Math.abs(hero.group.position.x - ob.mesh.position.x) < 1.95 &&
          hero.group.position.y < 1.05 &&
          !adminGodRef.current
        ) {
          hero.group.position.z += 6;
          registerWrong(_v3.copy(hero.group.position), 'Krockade i godishindret!');
        }
      }

      // Finish line reached at 230m!
      if (hero.group.position.z <= -228) {
        sector += 1;
        hero.group.position.set(hero.group.position.x, hero.group.position.y, 0);
        addRawScore(180 * sector);
        addCoins(35);
        playSfx('win', mutedRef.current);
        spawnSparks3D(hero.group.position, 0x4ade80, 28);
        setFeedback({ text: `🏆 SEKTOR ${sector - 1} KLARAD! +${180 * sector}p & +35 mynt!`, ok: true });
        syncHud();
      }

      finishGate.ring.rotation.z += dt * 2.2;
      _cam.set(hero.group.position.x * 0.65, hero.group.position.y + 4.8, hero.group.position.z + 8.5);
      camera.position.lerp(_cam, 1 - Math.exp(-8 * dt));
      _look.set(hero.group.position.x, 1.2, hero.group.position.z - 6);
      camera.lookAt(_look);
    };

    onGameAdmin = (cmd) => {
      if (cmd === 'speedescape-max') {
        speedLevel = 25;
        boostBurst = 30;
        syncHud();
        return { ok: true, text: '⚡ Maxad Fart-nivå Lv 25 + 30s Turbo!' };
      }
      if (cmd === 'abuse-speed' || cmd.startsWith('abuse-')) {
        speedLevel += 12;
        boostBurst = 22;
        addRawScore(400);
        addCoins(35);
        spawnSparks3D(hero.group.position, 0x22d3ee, 28);
        setFeedback({ text: `👑 ADMIN ABUSE: Hyper Warp Overdrive! Lv ${speedLevel} + 22s Turbo!`, ok: true });
        syncHud();
        return { ok: true, text: '⚡ Speed Escape Admin Abuse aktiverad!' };
      }
      return null;
    };
  }

  // ===========================================================================
  // 5. STORM DUCK 3D (Recreation of Multiplication Duck)
  // ===========================================================================
  else if (slug === 'duck-3x3') {
    addGradientSkyDome(scene, {
      topColor: '#091529',
      midColor: '#1e293b',
      horizonColor: '#0369a1',
      stars: true
    });
    scene.fog = new THREE.Fog(0x0369a1, 46, 160);

    const oceanTex = makeWaterTexture('#0c4a6e', '#38bdf8', maxAnisotropy);
    oceanTex.repeat.set(22, 22);
    const ocean = new THREE.Mesh(
      new THREE.PlaneGeometry(250, 250),
      new THREE.MeshPhysicalMaterial({ map: oceanTex, color: 0x0369a1, roughness: 0.16, clearcoat: 0.85 })
    );
    ocean.rotation.x = -Math.PI / 2;
    ocean.position.y = -0.15;
    scene.add(ocean);
    addScenicHorizonRing(scene, { theme: 'ocean', innerRadius: 44, outerRadius: 96, count: 44 });

    const grassTex = makeGrassTexture(maxAnisotropy);
    const islandMat = new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.88 });
    const islandCenters: Array<[number, number, number]> = [
      [0, 14, 7.2],     // South Start Island
      [-14, 1, 6.0],    // West Island
      [14, 1, 6.0],     // East Island
      [-15, -14, 5.5],  // NW Treasure Isle
      [15, -14, 5.5],   // NE Crystal Isle
      [0, -24, 7.2]     // North Grand Temple Island
    ];
    islandCenters.forEach(([ix, iz, rad]) => {
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad + 0.7, 0.65, 24), islandMat);
      cyl.position.set(ix, 0.1, iz);
      cyl.receiveShadow = true;
      scene.add(cyl);
      const t = buildPineTree(1.05);
      t.position.set(ix + (ix >= 0 ? 3.6 : -3.6), 0.35, iz - 2.4);
      scene.add(t);
    });

    // Lighthouse Landmark on East Island
    const lighthouse = new THREE.Group();
    const lhTower = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 1.05, 6.8, 12), new THREE.MeshStandardMaterial({ color: 0xfef2f2, roughness: 0.5 }));
    lhTower.position.y = 3.4;
    const lhTop = new THREE.Mesh(new THREE.SphereGeometry(0.75, 12, 10), new THREE.MeshBasicMaterial({ color: 0xfacc15 }));
    lhTop.position.y = 7.1;
    lighthouse.add(lhTower, lhTop);
    lighthouse.position.set(17.5, 0.35, 2);
    scene.add(lighthouse);

    // 6 Bridges connecting the 6 islands
    const bridgeSpecs: Array<[number, number, number, number]> = [
      [-7, 7.5, Math.PI / 4, 9.2],
      [7, 7.5, -Math.PI / 4, 9.2],
      [-14.5, -6.5, 0, 8.2],
      [14.5, -6.5, 0, 8.2],
      [-7.5, -19, -Math.PI / 4, 9.2],
      [7.5, -19, Math.PI / 4, 9.2]
    ];
    bridgeSpecs.forEach(([bx, bz, ry, len]) => {
      const br = buildWoodenBridge(len, 2.8);
      br.position.set(bx, 0.16, bz);
      br.rotation.y = ry;
      scene.add(br);
    });

    // Temple Exit Door on North Island
    const exitDoor = buildPortalGate('TEMPEL', 0xfacc15, maxAnisotropy);
    exitDoor.group.position.set(0, 0.4, -27.5);
    scene.add(exitDoor.group);

    // 4 Treasure Chests with candidate numbers across the 6 islands!
    const chestSpots: Array<[number, number]> = [
      [-14, 1],
      [14, 1],
      [-15, -14],
      [15, -14]
    ];
    const chests: Array<{ grp: THREE.Group; sign: THREE.Mesh; x: number; z: number; val: number }> = [];
    chestSpots.forEach(([cx, cz], idx) => {
      const grp = buildTreasureChest();
      grp.position.set(cx, 0.4, cz);
      const sign = new THREE.Mesh(
        new THREE.BoxGeometry(1.5, 0.85, 0.16),
        new THREE.MeshStandardMaterial({
          map: makeNumberTexture(String(getCurrentQ().choices[idx % getCurrentQ().choices.length] ?? 12), { bg: '#0f172a', fg: '#fef08a', border: '#facc15', fontSize: 64, anisotropy: maxAnisotropy })
        })
      );
      sign.position.set(0, 1.55, 0);
      sign.userData.chestIdx = idx;
      grp.add(sign);
      scene.add(grp);
      chests.push({ grp, sign, x: cx, z: cz, val: getCurrentQ().choices[idx % getCurrentQ().choices.length] ?? 12 });
    });

    // 5 Collectible Golden Bread Stars across bridges & isles
    const duckStars: Array<{ mesh: THREE.Group; x: number; z: number; respawn: number }> = [
      [-7, 7.5],
      [7, 7.5],
      [-14.5, -6.5],
      [14.5, -6.5],
      [0, -18]
    ].map(([sx, sz]) => {
      const m = buildBonusStarPickup(0xfacc15);
      m.position.set(sx, 1.1, sz);
      scene.add(m);
      return { mesh: m, x: sx, z: sz, respawn: 0 };
    });

    // 4 Storm Lightning Clouds patrolling
    const stormClouds: Array<{ mesh: THREE.Group; cx: number; cz: number; amp: number; speed: number }> = [];
    const cloudMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 });
    const zapMat = new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: 0xfacc15, emissiveIntensity: 1.6 });
    [
      [0, 6.5, 6.5, 1.5],
      [0, -4.5, 8.5, 1.9],
      [-14, -7, 4.0, 1.8],
      [14, -14, 5.0, 2.1]
    ].forEach(([cx, cz, amp, speed]) => {
      const g = new THREE.Group();
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.85, 12, 10), cloudMat);
      puff.scale.set(1.5, 0.65, 1);
      puff.position.y = 1.6;
      const bolt = new THREE.Mesh(new THREE.ConeGeometry(0.24, 1.2, 6), zapMat);
      bolt.rotation.x = Math.PI;
      bolt.position.y = 0.7;
      g.add(puff, bolt);
      g.position.set(cx, 0.2, cz);
      scene.add(g);
      stormClouds.push({ mesh: g, cx, cz, amp, speed });
    });

    const duck = buildDuckActor();
    const duckSpawnX = ((getMySlot() % Math.max(1, maxSlots)) - (maxSlots - 1) / 2) * 2.1;
    duck.group.position.set(duckSpawnX, 0.4, 14);
    scene.add(duck.group);
    getPlayerPose = () => ({
      x: duck.group.position.x,
      y: duck.group.position.y,
      z: duck.group.position.z,
      yaw: duck.group.rotation.y
    });

    let keysFound = 0;
    let islandStage = 1;
    let vy = 0;
    let onGround = true;
    let walkTime = 0;
    let chestCooldown = 0;
    let zapCooldown = 0;
    let clickTarget: THREE.Vector3 | null = null;

    const refreshChestLabels = () => {
      const q = getCurrentQ();
      chests.forEach((c, idx) => {
        const v = q.choices[idx] ?? q.answer;
        c.val = v;
        updateSignMesh(c.sign, String(v), { bg: '#0f172a', fg: '#fef08a', border: '#facc15', fontSize: 64 });
      });
    };
    onQuestionSync = refreshChestLabels;

    const syncDuckHud = () => {
      setArcadeHud({
        mult: islandStage,
        combo: keysFound,
        nitro: 0,
        extra: `🔑 Nycklar: ${keysFound}/3 · Ö-nivå ${islandStage}${keysFound >= 3 ? ' · DÖRR ÖPPEN!' : ''}`
      });
    };
    syncDuckHud();

    const tryChest = (val: number, fxPos: THREE.Vector3) => {
      if (chestCooldown > 0) return;
      chestCooldown = 0.7;
      if (adminNoMathRef.current || val === getCurrentQ().answer) {
        keysFound += 1;
        registerRight(fxPos, `🔑 Nyckel ${keysFound}/3 hittad!`);
        refreshChestLabels();
        syncDuckHud();
      } else {
        registerWrong(fxPos, 'Tom kista! Välj rätt produkt!');
        refreshChestLabels();
      }
    };

    onAnswerInput = (val) => tryChest(val, _v3.copy(duck.group.position));
    onKeyAction = (k) => {
      const l = k.toLowerCase();
      if (l === ' ' && onGround) {
        vy = 9.5;
        onGround = false;
        playSfx('jump', mutedRef.current);
      }
      if (l === '1' || l === '2' || l === '3') {
        const v = getCurrentQ().choices[Number(l) - 1];
        if (v !== undefined) tryChest(v, _v3.copy(duck.group.position));
      }
    };

    onPointerDownScene = (ev) => {
      raycaster.setFromCamera(getNDC(ev), camera);
      const hits = raycaster.intersectObjects(chests.map((c) => c.sign));
      if (hits.length > 0) {
        const idx = Number(hits[0].object.userData.chestIdx);
        if (Number.isFinite(idx) && chests[idx]) {
          tryChest(chests[idx].val, hits[0].point);
          return;
        }
      }
      if (raycaster.ray.intersectPlane(_groundPlane, _v3)) {
        clickTarget = _v3.clone();
      }
    };

    onUpdate = (dt, elapsed) => {
      if (chestCooldown > 0) chestCooldown -= dt;
      if (zapCooldown > 0) zapCooldown -= dt;
      oceanTex.offset.y += dt * 0.08;

      const spd = 9.4 * (adminSpeedRef.current ? 1.75 : 1);
      let mx = 0;
      let mz = 0;
      if (heldKeys.has('a') || heldKeys.has('arrowleft')) mx -= 1;
      if (heldKeys.has('d') || heldKeys.has('arrowright')) mx += 1;
      if (heldKeys.has('w') || heldKeys.has('arrowup')) mz -= 1;
      if (heldKeys.has('s') || heldKeys.has('arrowdown')) mz += 1;

      if (mx !== 0 || mz !== 0) {
        clickTarget = null;
        const len = Math.hypot(mx, mz);
        const { rx, rz } = rotateMove(mx / len, mz / len);
        duck.group.position.x = THREE.MathUtils.clamp(duck.group.position.x + rx * spd * dt, -24, 24);
        duck.group.position.z = THREE.MathUtils.clamp(duck.group.position.z + rz * spd * dt, -29, 21);
        duck.group.rotation.y = Math.atan2(rx, rz);
        walkTime += dt * 11;
      } else if (clickTarget) {
        const dx = clickTarget.x - duck.group.position.x;
        const dz = clickTarget.z - duck.group.position.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.35) {
          duck.group.position.x = THREE.MathUtils.clamp(duck.group.position.x + (dx / d) * spd * dt, -24, 24);
          duck.group.position.z = THREE.MathUtils.clamp(duck.group.position.z + (dz / d) * spd * dt, -29, 21);
          duck.group.rotation.y = Math.atan2(dx, dz);
          walkTime += dt * 11;
        } else {
          clickTarget = null;
        }
      }

      if (!onGround) {
        vy -= 24 * dt;
        duck.group.position.y += vy * dt;
        if (duck.group.position.y <= 0.4) {
          duck.group.position.y = 0.4;
          vy = 0;
          onGround = true;
        }
      }

      // Waddle & wing flap animation
      const moving = mx !== 0 || mz !== 0 || Boolean(clickTarget);
      duck.legL.position.z = 0.08 + (moving ? Math.sin(walkTime) * 0.16 : 0);
      duck.legR.position.z = 0.08 - (moving ? Math.sin(walkTime) * 0.16 : 0);
      duck.wingL.rotation.z = moving || !onGround ? Math.sin(elapsed * 14) * 0.45 : 0.1;
      duck.wingR.rotation.z = -(moving || !onGround ? Math.sin(elapsed * 14) * 0.45 : 0.1);

      // Golden Bread Star Pickups
      for (const ds of duckStars) {
        if (ds.respawn > 0) {
          ds.respawn -= dt;
          if (ds.respawn <= 0) ds.mesh.visible = true;
        } else {
          ds.mesh.rotation.y += dt * 2.5;
          if (Math.hypot(duck.group.position.x - ds.x, duck.group.position.z - ds.z) < 1.8) {
            ds.respawn = 12;
            ds.mesh.visible = false;
            addRawScore(35);
            addCoins(3);
            playSfx('correct', mutedRef.current);
            spawnSparks3D(_v3.set(ds.x, 1.1, ds.z), 0xfacc15, 12);
            setFeedback({ text: '🍞 Gyllene Brödstjärna! +35p +3🪙', ok: true });
          }
        }
      }

      // Chest pickup proximity
      for (const c of chests) {
        const d = Math.hypot(duck.group.position.x - c.x, duck.group.position.z - c.z);
        if (d < 1.85 && chestCooldown <= 0) {
          tryChest(c.val, _v3.set(c.x, 1.2, c.z));
          break;
        }
      }

      // Storm clouds
      for (const sc of stormClouds) {
        sc.mesh.position.x = sc.cx + Math.sin(elapsed * sc.speed * diff.speedMult) * sc.amp;
        if (
          zapCooldown <= 0 &&
          !adminGodRef.current &&
          Math.hypot(duck.group.position.x - sc.mesh.position.x, duck.group.position.z - sc.cz) < 1.6 &&
          duck.group.position.y < 1.25
        ) {
          zapCooldown = 2.0;
          registerWrong(_v3.copy(duck.group.position), 'Blixtmolnet träffade ankan!');
        }
      }

      // Temple Door Exit
      exitDoor.ring.rotation.z += dt * (keysFound >= 3 ? 3.2 : 0.5);
      if (keysFound >= 3 && Math.hypot(duck.group.position.x, duck.group.position.z + 27.5) < 2.4) {
        islandStage += 1;
        keysFound = 0;
        duck.group.position.set(0, 0.4, 14);
        addRawScore(180);
        addCoins(25);
        healLives(3);
        playSfx('win', mutedRef.current);
        spawnSparks3D(duck.group.position, 0xfacc15, 24);
        setFeedback({ text: `🏝️ Ö-NIVÅ ${islandStage - 1} KLARAD! +180p & +25 mynt!`, ok: true });
        syncDuckHud();
      }

      setMinimap({
        range: 30,
        playerX: duck.group.position.x,
        playerZ: duck.group.position.z,
        playerYaw: duck.group.rotation.y,
        dots: [
          ...chests.map((c) => ({ x: c.x, z: c.z, color: c.val === getCurrentQ().answer ? '#4ade80' : '#facc15', size: 4.5 })),
          { x: 0, z: -27.5, color: keysFound >= 3 ? '#22c55e' : '#94a3b8', size: 6 }
        ]
      });

      _cam.set(duck.group.position.x * 0.7, 7.6, duck.group.position.z + 10.2);
      camera.position.lerp(_cam, 1 - Math.exp(-7 * dt));
      _look.set(duck.group.position.x, 1.0, duck.group.position.z - 3);
      camera.lookAt(_look);
    };

    onGameAdmin = (cmd) => {
      if (cmd === 'duck-keys') {
        keysFound = 3;
        syncDuckHud();
        return { ok: true, text: '🔑 Alla 3 magiska nycklar upplåsta! Tempeldörren är öppen!' };
      }
      if (cmd === 'abuse-duck' || cmd.startsWith('abuse-')) {
        keysFound = 3;
        addRawScore(300);
        addCoins(35);
        healLives(5);
        spawnSparks3D(duck.group.position, 0xfacc15, 26);
        setFeedback({ text: '👑 ADMIN ABUSE: Storm-Nycklar & Odödlighetsvind! Tempeldörren öppen!', ok: true });
        syncDuckHud();
        return { ok: true, text: '🦆 Storm Duck Admin Abuse aktiverad!' };
      }
      return null;
    };
  }

  // ===========================================================================
  // 6. PORTAL BOUNCE 3D (Recreation of Spoinky)
  // ===========================================================================
  else if (slug === 'spoinky-3x3') {
    addGradientSkyDome(scene, {
      topColor: '#0b0824',
      midColor: '#1e1b4b',
      horizonColor: '#312e81',
      stars: true,
      nebulaColor: 'rgba(139,92,246,0.28)'
    });
    scene.fog = new THREE.Fog(0x1e1b4b, 48, 165);
    addScenicHorizonRing(scene, { theme: 'cosmic', innerRadius: 36, outerRadius: 90, count: 56 });

    const checkerTex = makeCheckerBoardTexture('#1e1b4b', '#312e81', 8);
    const arenaFloor = new THREE.Mesh(
      new THREE.CylinderGeometry(28, 29, 0.9, 36),
      new THREE.MeshStandardMaterial({ map: checkerTex, roughness: 0.6 })
    );
    arenaFloor.position.y = -0.45;
    arenaFloor.receiveShadow = true;
    scene.add(arenaFloor);

    // 9 Bounce Spring Pads across the 28m arena!
    const pads: Array<{ x: number; z: number; ring: THREE.Mesh }> = [];
    const padGlow = new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x16a34a, emissiveIntensity: 1.1 });
    [
      [0, 0],
      [-9, 5],
      [9, 5],
      [-9, -5],
      [9, -5],
      [-17, 0],
      [17, 0],
      [0, 14],
      [0, -14]
    ].forEach(([px, pz]) => {
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.65, 0.25, 16), padGlow);
      disc.position.set(px, 0.125, pz);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.65, 0.08, 8, 20), padGlow);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(px, 0.28, pz);
      scene.add(disc, ring);
      pads.push({ x: px, z: pz, ring });
    });

    // 4 Outer Swirling Cosmic Portals around the 28m arena
    const portalCoords: Array<[number, number, number]> = [
      [-19, -9, 0x06b6d4],
      [-7.5, -19.5, 0xa855f7],
      [7.5, -19.5, 0x22c55e],
      [19, -9, 0xf43f5e]
    ];
    const portals: Array<{ gate: ReturnType<typeof buildPortalGate>; x: number; z: number; val: number }> = [];
    portalCoords.forEach(([px, pz, col], idx) => {
      const val = getCurrentQ().choices[idx] ?? getCurrentQ().answer;
      const gate = buildPortalGate(String(val), col, maxAnisotropy);
      gate.group.position.set(px, 0, pz);
      gate.group.lookAt(0, 0, 12);
      gate.sign.userData.portalIdx = idx;
      scene.add(gate.group);
      portals.push({ gate, x: px, z: pz, val });
    });

    // 6 Mid-Air Star Crystals to grab while bouncing
    const airStars: Array<{ mesh: THREE.Group; x: number; y: number; z: number; respawn: number }> = [
      [0, 3.6, 0],
      [-9, 3.6, 5],
      [9, 3.6, 5],
      [-9, 3.6, -5],
      [9, 3.6, -5],
      [0, 3.8, -14]
    ].map(([sx, sy, sz]) => {
      const m = buildBonusStarPickup(0x38bdf8);
      m.position.set(sx, sy, sz);
      scene.add(m);
      return { mesh: m, x: sx, y: sy, z: sz, respawn: 0 };
    });

    // 4 Orbiting Bumper Pucks
    const bumpers: Array<{ mesh: THREE.Mesh; angle: number; radius: number; speed: number }> = [
      {
        mesh: new THREE.Mesh(
          new THREE.SphereGeometry(1.05, 16, 12),
          new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xe11d48, emissiveIntensity: 0.9, roughness: 0.25 })
        ),
        angle: 0,
        radius: 8.5,
        speed: 1.5 * diff.speedMult
      },
      {
        mesh: new THREE.Mesh(
          new THREE.SphereGeometry(1.05, 16, 12),
          new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 0.9, roughness: 0.25 })
        ),
        angle: Math.PI,
        radius: 13.5,
        speed: -1.3 * diff.speedMult
      },
      {
        mesh: new THREE.Mesh(
          new THREE.SphereGeometry(1.05, 16, 12),
          new THREE.MeshStandardMaterial({ color: 0xa855f7, emissive: 0x9333ea, emissiveIntensity: 0.9, roughness: 0.25 })
        ),
        angle: Math.PI / 2,
        radius: 17.5,
        speed: 1.15 * diff.speedMult
      },
      {
        mesh: new THREE.Mesh(
          new THREE.SphereGeometry(1.05, 16, 12),
          new THREE.MeshStandardMaterial({ color: 0x06b6d4, emissive: 0x0891b2, emissiveIntensity: 0.9, roughness: 0.25 })
        ),
        angle: -Math.PI / 2,
        radius: 21.0,
        speed: -1.05 * diff.speedMult
      }
    ];
    bumpers.forEach((b) => scene.add(b.mesh));

    const hero = buildRobloxAvatar();
    const spoinkySpawnX = ((getMySlot() % Math.max(1, maxSlots)) - (maxSlots - 1) / 2) * 2.0;
    hero.group.position.set(spoinkySpawnX, 0, 11);
    scene.add(hero.group);
    getPlayerPose = () => ({
      x: hero.group.position.x,
      y: hero.group.position.y,
      z: hero.group.position.z,
      yaw: hero.group.rotation.y
    });

    let roomNum = 1;
    let vy = 0;
    let onGround = true;
    let walkTime = 0;
    let warpCooldown = 0;
    let hitCooldown = 0;
    let clickTarget: THREE.Vector3 | null = null;

    const syncPortals = () => {
      const q = getCurrentQ();
      portals.forEach((p, idx) => {
        const v = q.choices[idx] ?? q.answer;
        p.val = v;
        updateSignMesh(p.gate.sign, String(v), { bg: '#0f172a', fg: '#ffffff', border: '#c084fc', fontSize: 64 });
      });
      setArcadeHud({ mult: roomNum, combo: roomNum - 1, nitro: 0, extra: `🌀 Rymdkammare ${roomNum}` });
    };
    syncPortals();
    onQuestionSync = syncPortals;

    const enterPortal = (val: number, fxPos: THREE.Vector3) => {
      if (warpCooldown > 0) return;
      warpCooldown = 0.65;
      if (adminNoMathRef.current || val === getCurrentQ().answer) {
        roomNum += 1;
        vy = 10.5;
        onGround = false;
        registerRight(fxPos, `🌀 Warp till Kammare ${roomNum}!`);
        syncPortals();
      } else {
        vy = 4.2;
        registerWrong(fxPos, 'Fel portal! Kolla produkten!');
        syncPortals();
      }
    };

    onAnswerInput = (val) => enterPortal(val, _v3.copy(hero.group.position));
    onKeyAction = (k) => {
      const l = k.toLowerCase();
      if (l === ' ' && onGround) {
        vy = 11.4;
        onGround = false;
        playSfx('jump', mutedRef.current);
      }
      if (l === '1' || l === '2' || l === '3' || l === '4') {
        const v = getCurrentQ().choices[Number(l) - 1];
        if (v !== undefined) enterPortal(v, _v3.copy(hero.group.position));
      }
    };

    onPointerDownScene = (ev) => {
      raycaster.setFromCamera(getNDC(ev), camera);
      const hits = raycaster.intersectObjects(portals.map((p) => p.gate.sign));
      if (hits.length > 0) {
        const idx = Number(hits[0].object.userData.portalIdx);
        if (Number.isFinite(idx) && portals[idx]) {
          enterPortal(portals[idx].val, hits[0].point);
          return;
        }
      }
      if (raycaster.ray.intersectPlane(_groundPlane, _v3)) {
        clickTarget = _v3.clone();
      }
    };

    onUpdate = (dt, elapsed) => {
      if (warpCooldown > 0) warpCooldown -= dt;
      if (hitCooldown > 0) hitCooldown -= dt;

      const spd = 9.6 * (adminSpeedRef.current ? 1.75 : 1);
      let mx = 0;
      let mz = 0;
      if (heldKeys.has('a') || heldKeys.has('arrowleft')) mx -= 1;
      if (heldKeys.has('d') || heldKeys.has('arrowright')) mx += 1;
      if (heldKeys.has('w') || heldKeys.has('arrowup')) mz -= 1;
      if (heldKeys.has('s') || heldKeys.has('arrowdown')) mz += 1;

      if (mx !== 0 || mz !== 0) {
        clickTarget = null;
        const len = Math.hypot(mx, mz);
        const { rx, rz } = rotateMove(mx / len, mz / len);
        hero.group.position.x = THREE.MathUtils.clamp(hero.group.position.x + rx * spd * dt, -24, 24);
        hero.group.position.z = THREE.MathUtils.clamp(hero.group.position.z + rz * spd * dt, -24, 24);
        hero.group.rotation.y = Math.atan2(rx, rz);
        walkTime += dt * 10;
      } else if (clickTarget) {
        const dx = clickTarget.x - hero.group.position.x;
        const dz = clickTarget.z - hero.group.position.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.35) {
          hero.group.position.x = THREE.MathUtils.clamp(hero.group.position.x + (dx / d) * spd * dt, -24, 24);
          hero.group.position.z = THREE.MathUtils.clamp(hero.group.position.z + (dz / d) * spd * dt, -24, 24);
          hero.group.rotation.y = Math.atan2(dx, dz);
          walkTime += dt * 10;
        } else {
          clickTarget = null;
        }
      }

      if (!onGround) {
        vy -= 24 * dt;
        hero.group.position.y += vy * dt;
        if (hero.group.position.y <= 0) {
          hero.group.position.y = 0;
          vy = 0;
          onGround = true;
        }
      }
      swingHeroLimbs(hero, walkTime, mx !== 0 || mz !== 0 || Boolean(clickTarget));

      for (const as of airStars) {
        if (as.respawn > 0) {
          as.respawn -= dt;
          if (as.respawn <= 0) as.mesh.visible = true;
        } else {
          as.mesh.rotation.y += dt * 2.5;
          if (Math.hypot(hero.group.position.x - as.x, hero.group.position.z - as.z) < 1.8 && Math.abs(hero.group.position.y + 0.8 - as.y) < 2.2) {
            as.respawn = 10;
            as.mesh.visible = false;
            addRawScore(35);
            addCoins(3);
            playSfx('correct', mutedRef.current);
            spawnSparks3D(_v3.set(as.x, as.y, as.z), 0x38bdf8, 12);
            setFeedback({ text: '✨ Stjärnkristall! +35p +3🪙', ok: true });
          }
        }
      }

      for (const pad of pads) {
        pad.ring.position.y = 0.28 + Math.sin(elapsed * 5) * 0.08;
        if (hero.group.position.y < 0.6 && Math.hypot(hero.group.position.x - pad.x, hero.group.position.z - pad.z) < 1.65) {
          vy = 14.5;
          onGround = false;
          playSfx('jump', mutedRef.current);
          spawnSparks3D(hero.group.position, 0x4ade80, 10);
        }
      }

      for (const b of bumpers) {
        b.angle += b.speed * dt;
        b.mesh.position.set(Math.cos(b.angle) * b.radius, 0.95, Math.sin(b.angle) * b.radius);
        if (
          hitCooldown <= 0 &&
          !adminGodRef.current &&
          Math.hypot(hero.group.position.x - b.mesh.position.x, hero.group.position.z - b.mesh.position.z) < 1.35 &&
          hero.group.position.y < 1.75
        ) {
          hitCooldown = 1.6;
          vy = 9.0;
          onGround = false;
          registerWrong(_v3.copy(hero.group.position), 'Studsbumper knuffade dig!');
        }
      }

      for (const p of portals) {
        p.gate.ring.rotation.z += dt * 2.1;
        if (Math.hypot(hero.group.position.x - p.x, hero.group.position.z - p.z) < 1.7 && hero.group.position.y < 3.2) {
          enterPortal(p.val, _v3.set(p.x, 1.5, p.z));
          break;
        }
      }

      _cam.set(hero.group.position.x * 0.68, hero.group.position.y + 6.5, hero.group.position.z + 11.2);
      camera.position.lerp(_cam, 1 - Math.exp(-7 * dt));
      _look.set(hero.group.position.x * 0.5, 1.2, hero.group.position.z - 4);
      camera.lookAt(_look);
    };

    onGameAdmin = (cmd) => {
      if (cmd === 'spoinky-warp') {
        enterPortal(getCurrentQ().answer, _v3.copy(hero.group.position));
        return { ok: true, text: `🌀 Warpade direkt till Kammare ${roomNum}!` };
      }
      if (cmd === 'abuse-spoinky' || cmd.startsWith('abuse-')) {
        vy = 16;
        onGround = false;
        addRawScore(450);
        addCoins(40);
        healLives(5);
        enterPortal(getCurrentQ().answer, _v3.copy(hero.group.position));
        spawnSparks3D(hero.group.position, 0xc084fc, 28);
        setFeedback({ text: '👑 ADMIN ABUSE: Gravity Warp Fiesta! +450p +40🪙!', ok: true });
        return { ok: true, text: '🌀 Portal Bounce Admin Abuse aktiverad!' };
      }
      return null;
    };
  }

  return {
    onUpdate,
    onKeyAction,
    onAnswerInput,
    onInteractAction,
    onShopBuy,
    onPointerDownScene,
    onGameAdmin,
    getPlayerPose,
    onQuestionSync: () => onQuestionSync()
  };
}
