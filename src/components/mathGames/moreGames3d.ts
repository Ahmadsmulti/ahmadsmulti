import * as THREE from 'three';
import {
  generateMathQuestion,
  playSfx,
  shuffleArray,
  type MathGameSlug,
  type MathQuestion
} from './mathQuestionEngine';
import { addCoins, getOwnerForceMutations } from './avatarStore';
import type { RemotePeerState } from './multiplayerClient';
import {
  addGradientSkyDome,
  addScenicHorizonRing,
  buildBonusStarPickup,
  buildOakTree,
  buildRobloxAvatar,
  buildShopStall,
  makeGrassTexture,
  makeNumberTexture,
  makeStonePathTexture,
  makeWaterTexture
} from './threeHelpers';

export interface MoreGameHudState {
  kind: 'memory' | 'fishing' | 'tower' | 'colorjump';
  headline: string;
  subline: string;
  gold?: number;
  rodLevel?: number;
  carrying?: number;
  nearShop?: boolean;
  fishingState?: 'idle' | 'waiting' | 'bite';
  wave?: number;
  castleHp?: number;
  heightScore?: number;
  canBuild?: boolean;
}

export interface MoreGameEnv {
  slug: Extract<MathGameSlug, 'memory-3x3' | 'fishing-3x3' | 'tower-3x3' | 'colorjump-3x3'>;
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
  getNDC: (ev: PointerEvent) => THREE.Vector2;
  setFeedback: (f: { text: string; ok: boolean } | null) => void;
  setProximityHint: (h: string | null) => void;
  setArcadeHud: (h: { mult: number; combo: number; nitro: number; extra: string | null } | null) => void;
  setMoreHud: (h: MoreGameHudState | null) => void;
  getMySlot: () => number;
  maxSlots: number;
  getPeers: () => RemotePeerState[];
  sendCoopSync: (state: Record<string, unknown>, force?: boolean) => void;
  getOrbitYaw?: () => number;
}

export interface MoreGameHooks {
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

const _cam = new THREE.Vector3();
const _look = new THREE.Vector3();
const _groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const _v3 = new THREE.Vector3();

function swingLimbs(
  hero: ReturnType<typeof buildRobloxAvatar>,
  phase: number,
  moving: boolean,
  dt: number
) {
  if (moving) {
    const sw = Math.sin(phase) * 0.65;
    hero.leftArm.rotation.x = sw;
    hero.rightArm.rotation.x = -sw;
    hero.leftLeg.rotation.x = -sw;
    hero.rightLeg.rotation.x = sw;
  } else {
    hero.leftArm.rotation.x *= Math.max(0, 1 - dt * 10);
    hero.rightArm.rotation.x *= Math.max(0, 1 - dt * 10);
    hero.leftLeg.rotation.x *= Math.max(0, 1 - dt * 10);
    hero.rightLeg.rotation.x *= Math.max(0, 1 - dt * 10);
  }
}

export function isMore3DGame(slug: MathGameSlug): boolean {
  return (
    slug === 'memory-3x3' ||
    slug === 'fishing-3x3' ||
    slug === 'tower-3x3' ||
    slug === 'colorjump-3x3'
  );
}

export function buildMoreGame(env: MoreGameEnv): MoreGameHooks {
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
    getNDC,
    setFeedback,
    setProximityHint,
    setArcadeHud,
    setMoreHud,
    getMySlot,
    maxSlots,
    sendCoopSync,
    getOrbitYaw
  } = env;
  const rotateMove = (ix: number, iz: number) => {
    const y = getOrbitYaw ? getOrbitYaw() : 0;
    if (!y) return { rx: ix, rz: iz };
    const cos = Math.cos(y);
    const sin = Math.sin(y);
    return { rx: ix * cos + iz * sin, rz: -ix * sin + iz * cos };
  };

  if (slug === 'memory-3x3') {
    addGradientSkyDome(scene, {
      topColor: '#1e1b4b',
      midColor: '#312e81',
      horizonColor: '#0f172a',
      stars: true,
      nebulaColor: 'rgba(168, 85, 247, 0.28)'
    });
    scene.fog = new THREE.Fog(0x1e1b4b, 34, 128);
    addScenicHorizonRing(scene, {
      theme: 'cosmic',
      innerRadius: 34,
      outerRadius: 72,
      count: 46,
      includeClouds: false
    });

    const floorTex = makeStonePathTexture(maxAnisotropy);
    floorTex.repeat.set(6, 6);
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(90, 90),
      new THREE.MeshStandardMaterial({
        map: floorTex,
        roughness: 0.72
      })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const tableBase = new THREE.Mesh(
      new THREE.BoxGeometry(20, 0.4, 17),
      new THREE.MeshStandardMaterial({ color: 0x312e81, roughness: 0.35 })
    );
    tableBase.position.set(0, 0.2, -0.5);
    scene.add(tableBase);

    const goldBorder = new THREE.Mesh(
      new THREE.BoxGeometry(20.6, 0.16, 17.6),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xca8a04, emissiveIntensity: 0.25, metalness: 0.7, roughness: 0.3 })
    );
    goldBorder.position.set(0, 0.08, -0.5);
    scene.add(goldBorder);

    // 4 Glowing Starlight Obelisk Pillars
    const obeliskCrystals: THREE.Mesh[] = [];
    for (const [ox, oz] of [[-14.5, -12.5], [14.5, -12.5], [-14.5, 11.5], [14.5, 11.5]] as const) {
      const col = new THREE.Mesh(
        new THREE.CylinderGeometry(0.75, 1.05, 6.2, 8),
        new THREE.MeshStandardMaterial({ color: 0x1e1b4b, roughness: 0.45, metalness: 0.4 })
      );
      col.position.set(ox, 3.1, oz);
      const gem = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.85, 0),
        new THREE.MeshStandardMaterial({ color: 0xa855f7, emissive: 0xa855f7, emissiveIntensity: 0.85, roughness: 0.2 })
      );
      gem.position.set(ox, 7.2, oz);
      scene.add(col, gem);
      obeliskCrystals.push(gem);
    }

    const memStars: Array<{ mesh: THREE.Group; active: boolean; baseX: number; baseZ: number }> = [];
    for (const [sx, sz] of [[-12.5, -9.5], [12.5, -9.5], [-12.5, 9.0], [12.5, 9.0]] as const) {
      const star = buildBonusStarPickup(0xfacc15);
      star.position.set(sx, 1.05, sz);
      scene.add(star);
      memStars.push({ mesh: star, active: true, baseX: sx, baseZ: sz });
    }

    const hero = buildRobloxAvatar();
    const memSpawnX = ((getMySlot() % Math.max(1, maxSlots)) - (maxSlots - 1) / 2) * 3.0;
    hero.group.position.set(memSpawnX, 0, 10.2);
    scene.add(hero.group);

    let heroPhase = 0;
    let clickTarget: THREE.Vector3 | null = null;
    let round = 1;
    let matchedPairs = 0;
    let lockWait = 0;

    interface CardObj {
      idx: number;
      pairId: number;
      text: string;
      group: THREE.Group;
      faceMesh: THREE.Mesh;
      revealed: boolean;
      matched: boolean;
      rotX: number;
    }

    const cards: CardObj[] = [];
    const selected: CardObj[] = [];
    const cardGeo = new THREE.BoxGeometry(2.8, 0.24, 3.1);
    const backTex = makeNumberTexture('?', { bg: '#312e81', fg: '#a5b4fc', border: '#6366f1', fontSize: 120, anisotropy: maxAnisotropy });

    function populateBoard() {
      for (const c of cards) {
        scene.remove(c.group);
      }
      cards.length = 0;
      selected.length = 0;
      matchedPairs = 0;
      lockWait = 0;
      for (const s of memStars) {
        s.active = true;
        s.mesh.visible = true;
      }

      const entries: Array<{ pairId: number; text: string; isQ: boolean }> = [];
      const usedProducts = new Set<number>();
      let guard = 0;
      while (entries.length < 16 && guard < 120) {
        guard++;
        const q = generateMathQuestion(tablesRef.current, 3);
        if (usedProducts.has(q.answer)) continue;
        usedProducts.add(q.answer);
        const pairId = entries.length / 2;
        entries.push({ pairId, text: `${q.a}×${q.b}`, isQ: true });
        entries.push({ pairId, text: String(q.answer), isQ: false });
      }
      const shuffled = shuffleArray(entries);
      shuffled.forEach((item, idx) => {
        const col = idx % 4;
        const row = Math.floor(idx / 4);
        const x = -6.0 + col * 4.0;
        const z = -6.2 + row * 3.8;

        const cg = new THREE.Group();
        cg.position.set(x, 0.56, z);
        const backMat = new THREE.MeshStandardMaterial({ map: backTex, roughness: 0.45 });
        const sideMat = new THREE.MeshStandardMaterial({ color: 0x4338ca, roughness: 0.4 });
        const faceTex = makeNumberTexture(item.text, {
          bg: item.isQ ? '#1e40af' : '#065f46',
          fg: '#ffffff',
          border: item.isQ ? '#60a5fa' : '#34d399',
          fontSize: item.text.length >= 4 ? 70 : 96,
          anisotropy: maxAnisotropy
        });
        const faceMat = new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.35 });
        const box = new THREE.Mesh(cardGeo, [sideMat, sideMat, backMat, faceMat, sideMat, sideMat]);
        box.castShadow = true;
        box.userData = { cardIdx: idx };
        cg.add(box);
        cg.rotation.x = 0;
        scene.add(cg);
        cards.push({
          idx,
          pairId: item.pairId,
          text: item.text,
          group: cg,
          faceMesh: box,
          revealed: false,
          matched: false,
          rotX: 0
        });
      });

      setMoreHud({
        kind: 'memory',
        headline: `Runda ${round} · 0 / 8 par`,
        subline: ''
      });
    }

    populateBoard();

    let boardResetTimer = 0;

    function flipCard(card: CardObj) {
      if (getEnded() || lockWait > 0 || boardResetTimer > 0 || card.matched || card.revealed) return;
      card.revealed = true;
      selected.push(card);
      playSfx('jump', mutedRef.current);

      // In No-Math Admin mode, auto-reveal the partner card cleanly!
      if (adminNoMathRef.current && selected.length === 1) {
        const partner = cards.find((c) => c.pairId === card.pairId && c.idx !== card.idx && !c.matched);
        if (partner) {
          partner.revealed = true;
          selected.push(partner);
        }
      }

      if (selected.length === 2) {
        const [a, b] = selected;
        if (a.pairId === b.pairId) {
          a.matched = true;
          b.matched = true;
          matchedPairs++;
          selected.length = 0;
          registerRight(b.group.position, `Par ${matchedPairs}/8! ${a.text} = ${b.text}`);
          spawnSparks3D(b.group.position, 0x34d399, 16);
          if (matchedPairs >= 8) {
            round++;
            addRawScore(120);
            addCoins(16);
            setFeedback({ text: `🎉 Brädet rensat! Runda ${round}! +120p +16🪙`, ok: true });
            lockWait = 1.05;
            boardResetTimer = 1.05;
          } else {
            setMoreHud({
              kind: 'memory',
              headline: `Runda ${round} · ${matchedPairs} / 8 par`,
              subline: ''
            });
          }
        } else {
          lockWait = 0.85;
          registerWrong(b.group.position, `${a.text} ≠ ${b.text}`);
        }
      }
    }

    function flipNearest() {
      let best: CardObj | null = null;
      let bestD = 3.4;
      for (const c of cards) {
        if (c.matched || c.revealed) continue;
        const d = hero.group.position.distanceTo(c.group.position);
        if (d < bestD) {
          bestD = d;
          best = c;
        }
      }
      if (best) flipCard(best);
    }

    return {
      onUpdate(dt, elapsed) {
        for (const gem of obeliskCrystals) {
          gem.rotation.y += dt * 1.4;
          gem.position.y = 7.2 + Math.sin(elapsed * 2.2) * 0.35;
        }
        for (const st of memStars) {
          if (!st.active) continue;
          st.mesh.rotation.y += dt * 2.2;
          st.mesh.position.y = 1.05 + Math.sin(elapsed * 3 + st.baseX) * 0.2;
          if (Math.hypot(hero.group.position.x - st.mesh.position.x, hero.group.position.z - st.mesh.position.z) < 1.8) {
            st.active = false;
            st.mesh.visible = false;
            addRawScore(35);
            addCoins(3);
            playSfx('win', mutedRef.current);
            spawnSparks3D(st.mesh.position, 0xfacc15, 16);
            setFeedback({ text: '⭐ Stjärnkristall! +35p +3🪙', ok: true });
          }
        }
        if (boardResetTimer > 0 && !getEnded()) {
          boardResetTimer -= dt;
          if (boardResetTimer <= 0) {
            boardResetTimer = 0;
            populateBoard();
          }
        }
        if (lockWait > 0) {
          lockWait -= dt;
          if (lockWait <= 0 && selected.length === 2) {
            selected[0].revealed = false;
            selected[1].revealed = false;
            selected.length = 0;
          }
        }
        for (const c of cards) {
          const targetRot = c.revealed || c.matched ? Math.PI : 0;
          c.rotX += (targetRot - c.rotX) * Math.min(1, dt * 11);
          c.group.rotation.x = c.rotX;
          c.group.position.y = c.matched ? 0.72 : c.revealed ? 0.65 : 0.56;
        }

        if (!getEnded()) {
          let vx = 0;
          let vz = 0;
          if (heldKeys.has('arrowleft') || heldKeys.has('a') || heldKeys.has('ArrowLeft') || heldKeys.has('KeyA')) vx -= 1;
          if (heldKeys.has('arrowright') || heldKeys.has('d') || heldKeys.has('ArrowRight') || heldKeys.has('KeyD')) vx += 1;
          if (heldKeys.has('arrowup') || heldKeys.has('w') || heldKeys.has('ArrowUp') || heldKeys.has('KeyW')) vz -= 1;
          if (heldKeys.has('arrowdown') || heldKeys.has('s') || heldKeys.has('ArrowDown') || heldKeys.has('KeyS')) vz += 1;
          let keyUsed = false;
          if (vx !== 0 || vz !== 0) {
            keyUsed = true;
            clickTarget = null;
          }
          if (vx === 0 && vz === 0 && clickTarget) {
            const dx = clickTarget.x - hero.group.position.x;
            const dz = clickTarget.z - hero.group.position.z;
            const d = Math.hypot(dx, dz);
            if (d > 0.35) {
              vx = dx / d;
              vz = dz / d;
            } else {
              clickTarget = null;
            }
          }
          const spd = (adminSpeedRef.current ? 18 : 10.5) * diff.speedMult;
          const moving = vx !== 0 || vz !== 0;
          if (moving) {
            const len = Math.hypot(vx, vz) || 1;
            const rot = keyUsed ? rotateMove(vx / len, vz / len) : { rx: vx / len, rz: vz / len };
            hero.group.position.x = THREE.MathUtils.clamp(hero.group.position.x + rot.rx * spd * dt, -16.5, 16.5);
            hero.group.position.z = THREE.MathUtils.clamp(hero.group.position.z + rot.rz * spd * dt, -13.5, 14);
            hero.group.rotation.y = Math.atan2(rot.rx, rot.rz);
            heroPhase += dt * 11;
          }
          swingLimbs(hero, heroPhase, moving, dt);
        }

        const near = cards.some((c) => !c.matched && !c.revealed && hero.group.position.distanceTo(c.group.position) < 3.4);
        setProximityHint(near ? 'E / Mellanslag' : null);
        _cam.set(hero.group.position.x * 0.48, 13.5, hero.group.position.z + 12.5);
        camera.position.lerp(_cam, Math.min(1, dt * 6));
        _look.set(hero.group.position.x * 0.3, 0.5, -1.0);
        camera.lookAt(_look);
      },
      onKeyAction(k) {
        if (k === 'Space' || k === 'KeyE') flipNearest();
      },
      onAnswerInput() {},
      onInteractAction() {
        flipNearest();
      },
      onShopBuy() {},
      onPointerDownScene(ev) {
        if (getEnded()) return;
        raycaster.setFromCamera(getNDC(ev), camera);
        const hits = raycaster.intersectObjects(cards.map((c) => c.faceMesh), false);
        if (hits.length > 0) {
          const idx = Number(hits[0].object.userData.cardIdx);
          if (cards[idx]) {
            flipCard(cards[idx]);
            return;
          }
        }
        const pt = new THREE.Vector3();
        if (raycaster.ray.intersectPlane(_groundPlane, pt)) {
          clickTarget = pt;
        }
      },
      onGameAdmin(cmd) {
        if (cmd === 'memory-reveal') {
          for (const c of cards) {
            c.revealed = true;
            c.matched = true;
          }
          matchedPairs = 8;
          addRawScore(240);
          addCoins(30);
          healLives(5);
          spawnSparks3D(new THREE.Vector3(0, 1, -1), 0xfacc15, 24);
          setFeedback({ text: '🃏 ADMIN: Alla 8 par matchade! +240p +30🪙', ok: true });
          setTimeout(() => {
            round++;
            populateBoard();
          }, 900);
          return { ok: true, text: 'Memory-brädet rensat (+240p +30🪙)!' };
        }
        if (cmd === 'abuse-memory' || cmd.startsWith('abuse-')) {
          for (const c of cards) {
            c.revealed = true;
            c.matched = true;
          }
          matchedPairs = 8;
          addRawScore(450);
          addCoins(45);
          healLives(5);
          spawnSparks3D(new THREE.Vector3(0, 1, -1), 0xa855f7, 28);
          setFeedback({ text: '👑 ADMIN ABUSE: Flash Memory Vision! Hela brädet rensat +450p +45🪙!', ok: true });
          setTimeout(() => {
            round++;
            populateBoard();
          }, 900);
          return { ok: true, text: '🃏 Memory Admin Abuse aktiverad!' };
        }
        return null;
      },
      getPlayerPose() {
        return {
          x: hero.group.position.x,
          y: hero.group.position.y,
          z: hero.group.position.z,
          yaw: hero.group.rotation.y
        };
      }
    };
  }

  if (slug === 'fishing-3x3') {
    addGradientSkyDome(scene, {
      topColor: '#0369a1',
      midColor: '#38bdf8',
      horizonColor: '#fef3c7',
      sun: true
    });
    scene.fog = new THREE.Fog(0x38bdf8, 45, 160);
    addScenicHorizonRing(scene, {
      theme: 'ocean',
      innerRadius: 52,
      outerRadius: 112,
      count: 52,
      includeClouds: true
    });

    const oceanTex = makeWaterTexture('#0284c7', '#7dd3fc', maxAnisotropy);
    oceanTex.repeat.set(8, 8);
    const ocean = new THREE.Mesh(
      new THREE.PlaneGeometry(250, 250),
      new THREE.MeshPhysicalMaterial({
        map: oceanTex,
        color: 0x0284c7,
        roughness: 0.18,
        clearcoat: 0.9
      })
    );
    ocean.rotation.x = -Math.PI / 2;
    ocean.position.y = -0.15;
    scene.add(ocean);

    const island = new THREE.Mesh(
      new THREE.CylinderGeometry(24, 26, 0.9, 32),
      new THREE.MeshStandardMaterial({ map: makeGrassTexture(maxAnisotropy), roughness: 0.85 })
    );
    island.position.set(0, 0.05, 10);
    island.receiveShadow = true;
    scene.add(island);

    // 6 Side-by-side 18m Long Wooden Fishing Piers for 6 Co-op Players!
    const PIER_XS = [-14.5, -8.7, -2.9, 2.9, 8.7, 14.5];
    const PIER_COLS = [0x92400e, 0x0369a1, 0x15803d, 0x9333ea, 0xb45309, 0xbe123c];
    PIER_XS.forEach((px, idx) => {
      const dock = new THREE.Mesh(
        new THREE.BoxGeometry(3.5, 0.34, 18.5),
        new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.78 })
      );
      dock.position.set(px, 0.55, -8.2);
      dock.castShadow = true;
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.28, 1.45, 8),
        new THREE.MeshStandardMaterial({ color: PIER_COLS[idx], roughness: 0.5 })
      );
      post.position.set(px, 1.05, -0.5);
      const endLantern = new THREE.Mesh(
        new THREE.SphereGeometry(0.28, 10, 8),
        new THREE.MeshBasicMaterial({ color: 0xfef08a })
      );
      endLantern.position.set(px, 1.35, -17.0);
      scene.add(dock, post, endLantern);
    });

    // Lighthouse Landmark on right cliff
    const lighthouse = new THREE.Group();
    const lhBase = new THREE.Mesh(
      new THREE.CylinderGeometry(1.7, 2.4, 9.5, 14),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 })
    );
    lhBase.position.y = 4.75;
    const lhStripe = new THREE.Mesh(
      new THREE.CylinderGeometry(1.88, 2.15, 2.8, 14),
      new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.5 })
    );
    lhStripe.position.y = 4.8;
    const lhLamp = new THREE.Mesh(
      new THREE.CylinderGeometry(1.25, 1.25, 1.5, 12),
      new THREE.MeshBasicMaterial({ color: 0xfef08a })
    );
    lhLamp.position.y = 10.2;
    const lhRoof = new THREE.Mesh(
      new THREE.ConeGeometry(1.65, 1.8, 12),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4 })
    );
    lhRoof.position.y = 11.7;
    lighthouse.add(lhBase, lhStripe, lhLamp, lhRoof);
    lighthouse.position.set(16.5, 0.45, 11.5);
    scene.add(lighthouse);

    const shopStall = buildShopStall('FISKEBOD', 0x0ea5e9, '#0369a1', maxAnisotropy);
    shopStall.position.set(-9.5, 0.45, 9.5);
    scene.add(shopStall);

    for (const [tx, tz, sc] of [
      [-15.5, 13.5, 1.25],
      [11.5, 14.2, 1.15],
      [-2.5, 17.5, 1.3],
      [18.0, 5.5, 1.0]
    ] as const) {
      const tr = buildOakTree(sc);
      tr.position.set(tx, 0.45, tz);
      scene.add(tr);
    }

    const seaStars: Array<{ mesh: THREE.Group; timer: number }> = [];
    for (const [sx, sz] of [
      [-14.5, -14.5],
      [2.9, -15.5],
      [14.5, -13.5],
      [0, 5.5]
    ] as const) {
      const star = buildBonusStarPickup(0x38bdf8);
      star.position.set(sx, 1.25, sz);
      scene.add(star);
      seaStars.push({ mesh: star, timer: 0 });
    }

    let fishSlot = getMySlot() % 6;
    const hero = buildRobloxAvatar();
    hero.group.position.set(PIER_XS[fishSlot], 0.7, -4.5);
    scene.add(hero.group);

    // Fishing rod mesh attached to hero right arm
    const rodMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.055, 2.55, 8),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.35 })
    );
    rodMesh.rotation.x = -Math.PI / 3;
    rodMesh.position.set(0, -0.3, 0.95);
    hero.rightArm.add(rodMesh);

    const rodTipMarker = new THREE.Object3D();
    rodTipMarker.position.set(0, 1.25, 0);
    rodMesh.add(rodTipMarker);

    const bobber = new THREE.Group();
    const bobberTop = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 14, 10),
      new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xf97316, emissiveIntensity: 0.65 })
    );
    bobberTop.position.y = 0.08;
    const bobberBottom = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 14, 10),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 })
    );
    bobberBottom.position.y = -0.06;
    const rippleRing = new THREE.Mesh(
      new THREE.RingGeometry(0.35, 0.52, 24),
      new THREE.MeshBasicMaterial({ color: 0xbae6fd, side: THREE.DoubleSide, transparent: true, opacity: 0.75 })
    );
    rippleRing.rotation.x = -Math.PI / 2;
    rippleRing.position.y = -0.04;
    bobber.add(bobberTop, bobberBottom, rippleRing);
    bobber.visible = false;
    scene.add(bobber);

    const linePoints = new Float32Array([0, 0, 0, 0, 0, 0, 0, 0, 0]);
    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute('position', new THREE.BufferAttribute(linePoints, 3));
    const fishingLine = new THREE.Line(
      lineGeo,
      new THREE.LineBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.9 })
    );
    fishingLine.visible = false;
    fishingLine.frustumCulled = false;
    scene.add(fishingLine);

    // 3D leaping fish catch animation
    const caughtFishGroup = new THREE.Group();
    const fishBodyMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.35, roughness: 0.25, emissive: 0xfacc15, emissiveIntensity: 0.2 });
    const fishBodyMesh = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 10), fishBodyMat);
    fishBodyMesh.scale.set(0.62, 0.8, 1.55);
    const fishTailMesh = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.55, 6), fishBodyMat);
    fishTailMesh.rotation.x = Math.PI / 2;
    fishTailMesh.position.set(0, 0, -0.78);
    const fishFinTop = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.4, 4), fishBodyMat);
    fishFinTop.position.set(0, 0.38, -0.05);
    caughtFishGroup.add(fishBodyMesh, fishTailMesh, fishFinTop);
    caughtFishGroup.visible = false;
    scene.add(caughtFishGroup);

    let catchAnimT = -1;
    const catchStartPos = new THREE.Vector3();
    const catchEndPos = new THREE.Vector3();
    let castSwingT = 0;

    const FISH_TABLE = [
      { name: 'Torsk', val: 18, color: 0x94a3b8 },
      { name: 'Guldfisk', val: 45, color: 0xfacc15 },
      { name: 'Svärdfisk', val: 105, color: 0x38bdf8 },
      { name: 'Guldhaj', val: 240, color: 0xf59e0b },
      { name: 'Jättebläckfisk', val: 380, color: 0xec4899 },
      { name: 'Kosmisk Val', val: 580, color: 0xa855f7 },
      { name: 'Gulddrake', val: 820, color: 0xfbbf24 },
      { name: 'Leviathan', val: 1200, color: 0x22d3ee }
    ];

    let fishGold = 0;
    let rodLevel = 1;
    let bagCount = 0;
    let bagValue = 0;
    let fishingState: 'idle' | 'waiting' | 'bite' = 'idle';
    let waitTimer = 0;
    let heroPhase = 0;
    let clickTarget: THREE.Vector3 | null = null;
    let pendingFish = FISH_TABLE[0];

    const pushHud = () => {
      const nearShop = hero.group.position.distanceTo(shopStall.position) < 4.8;
      setMoreHud({
        kind: 'fishing',
        headline: `🐟 Fiskmynt: ${fishGold} · Spö Lv.${rodLevel} · Korg: ${bagCount} (${bagValue} 🪙)`,
        subline: '',
        gold: fishGold,
        rodLevel,
        carrying: bagCount,
        nearShop,
        fishingState
      });
    };
    pushHud();

    function castOrReel() {
      if (getEnded()) return;
      const onDock = hero.group.position.z < -0.5;
      if (hero.group.position.distanceTo(shopStall.position) < 4.8 && bagCount > 0) {
        fishGold += bagValue;
        addRawScore(bagValue);
        addCoins(Math.max(2, Math.floor(bagValue / 25)));
        setFeedback({ text: `💰 Sålde ${bagCount} fisk för +${bagValue} Fiskmynt!`, ok: true });
        bagCount = 0;
        bagValue = 0;
        playSfx('win', mutedRef.current);
        pushHud();
        return;
      }

      if (fishingState === 'idle') {
        if (!onDock) {
          setFeedback({ text: 'Gå ut på bryggan för att kasta!', ok: false });
          return;
        }
        fishingState = 'waiting';
        castSwingT = 0.45;
        waitTimer = Math.max(0.65, 1.75 - rodLevel * 0.32);
        const fwdX = Math.sin(hero.group.rotation.y);
        const fwdZ = Math.cos(hero.group.rotation.y);
        const castZ = fwdZ < 0.25 ? fwdZ : -1;
        const castX = fwdZ < 0.25 ? fwdX : 0;
        bobber.position.set(
          hero.group.position.x + castX * 4.8,
          -0.05,
          hero.group.position.z + castZ * 4.8
        );
        bobber.visible = true;
        fishingLine.visible = true;
        spawnSparks3D(bobber.position, 0xbae6fd, 8);
        playSfx('shoot', mutedRef.current);
        pushHud();
      } else if (fishingState === 'bite') {
        if (adminNoMathRef.current) {
          catchFish(true);
        } else {
          setFeedback({ text: `NAPP (${pendingFish.name})! Välj svar på skärmen!`, ok: true });
        }
      }
    }

    function catchFish(correct: boolean) {
      fishingState = 'idle';
      bobber.visible = false;
      fishingLine.visible = false;
      if (correct) {
        bagCount++;
        bagValue += pendingFish.val;
        castSwingT = 0.55;
        fishBodyMat.color.setHex(pendingFish.color);
        fishBodyMat.emissive.setHex(pendingFish.color);
        catchStartPos.copy(bobber.position);
        catchStartPos.y = 0.1;
        catchEndPos.copy(hero.group.position).add(new THREE.Vector3(0, 1.4, -0.3));
        caughtFishGroup.position.copy(catchStartPos);
        caughtFishGroup.visible = true;
        catchAnimT = 0;
        registerRight(bobber.position, `Fångade ${pendingFish.name} (+${pendingFish.val}🪙)!`);
        spawnSparks3D(bobber.position, pendingFish.color, 20);
        setNewQ(generateMathQuestion(tablesRef.current, 3));
      } else {
        registerWrong(bobber.position, `${pendingFish.name} slet sig!`);
        setNewQ(generateMathQuestion(tablesRef.current, 3));
      }
      pushHud();
    }

    const _rodTipWorld = new THREE.Vector3();

    return {
      onUpdate(dt, elapsed) {
        lhLamp.rotation.y = elapsed * 2.5;
        for (const st of seaStars) {
          if (st.timer > 0) {
            st.timer -= dt;
            if (st.timer <= 0) st.mesh.visible = true;
          } else {
            st.mesh.rotation.y += dt * 2.2;
            if (Math.hypot(hero.group.position.x - st.mesh.position.x, hero.group.position.z - st.mesh.position.z) < 1.9) {
              st.timer = 14;
              st.mesh.visible = false;
              fishGold += 45;
              addRawScore(40);
              addCoins(4);
              playSfx('win', mutedRef.current);
              spawnSparks3D(st.mesh.position, 0x38bdf8, 16);
              setFeedback({ text: '⭐ Havsskatt! +45 Fiskmynt +40p +4🪙', ok: true });
              pushHud();
            }
          }
        }
        if (fishingState === 'waiting') {
          bobber.position.y = -0.05 + Math.sin(elapsed * 4) * 0.08;
          const s = 1 + Math.sin(elapsed * 5) * 0.25;
          rippleRing.scale.set(s, s, 1);
          waitTimer -= dt;
          if (waitTimer <= 0) {
            fishingState = 'bite';
            const ownerMut = getOwnerForceMutations();
            const maxIdx = Math.min(FISH_TABLE.length - 1, rodLevel * 2);
            const idx = ownerMut ? FISH_TABLE.length - 1 : Math.floor(Math.random() * (maxIdx + 1));
            const baseFish = FISH_TABLE[idx];
            pendingFish = ownerMut
              ? { ...baseFish, name: `🌌 Kosmisk-Muterad ${baseFish.name}`, val: baseFish.val * 5, color: 0xd946ef }
              : baseFish;
            playSfx('jump', mutedRef.current);
            spawnSparks3D(bobber.position, 0xfacc15, 10);
            setFeedback({
              text: adminNoMathRef.current
                ? `🐟 ${pendingFish.name} på kroken! Tryck E/Mellanslag!`
                : `🐟 NAPP (${pendingFish.name})! Svara ${getCurrentQ().a} × ${getCurrentQ().b}!`,
              ok: true
            });
            pushHud();
          }
        } else if (fishingState === 'bite') {
          bobber.position.y = -0.15 + Math.abs(Math.sin(elapsed * 18)) * 0.28;
          const s = 1.15 + Math.abs(Math.sin(elapsed * 12)) * 0.65;
          rippleRing.scale.set(s, s, 1);
        }

        if (catchAnimT >= 0) {
          catchAnimT += dt * 1.45;
          if (catchAnimT >= 1) {
            catchAnimT = -1;
            caughtFishGroup.visible = false;
            spawnSparks3D(hero.group.position, pendingFish.color, 12);
          } else {
            const p = catchAnimT;
            caughtFishGroup.position.lerpVectors(catchStartPos, catchEndPos, p);
            caughtFishGroup.position.y += Math.sin(p * Math.PI) * 3.8;
            caughtFishGroup.lookAt(catchEndPos.x, catchEndPos.y + 1.5, catchEndPos.z);
            fishTailMesh.rotation.y = Math.sin(elapsed * 28) * 0.5;
          }
        }

        if (castSwingT > 0) {
          castSwingT = Math.max(0, castSwingT - dt);
        }

        if (!getEnded()) {
          let vx = 0;
          let vz = 0;
          if (heldKeys.has('arrowleft') || heldKeys.has('a') || heldKeys.has('ArrowLeft') || heldKeys.has('KeyA')) vx -= 1;
          if (heldKeys.has('arrowright') || heldKeys.has('d') || heldKeys.has('ArrowRight') || heldKeys.has('KeyD')) vx += 1;
          if (heldKeys.has('arrowup') || heldKeys.has('w') || heldKeys.has('ArrowUp') || heldKeys.has('KeyW')) vz -= 1;
          if (heldKeys.has('arrowdown') || heldKeys.has('s') || heldKeys.has('ArrowDown') || heldKeys.has('KeyS')) vz += 1;
          let keyUsed = false;
          if (vx !== 0 || vz !== 0) {
            keyUsed = true;
            clickTarget = null;
          }
          if (vx === 0 && vz === 0 && clickTarget) {
            const dx = clickTarget.x - hero.group.position.x;
            const dz = clickTarget.z - hero.group.position.z;
            const d = Math.hypot(dx, dz);
            if (d > 0.35) {
              vx = dx / d;
              vz = dz / d;
            } else {
              clickTarget = null;
            }
          }
          const spd = (adminSpeedRef.current ? 16 : 9.5) * diff.speedMult;
          const moving = vx !== 0 || vz !== 0;
          if (moving) {
            const len = Math.hypot(vx, vz) || 1;
            const rot = keyUsed ? rotateMove(vx / len, vz / len) : { rx: vx / len, rz: vz / len };
            let nx = hero.group.position.x + rot.rx * spd * dt;
            let nz = hero.group.position.z + rot.rz * spd * dt;
            if (nz < -0.6) {
              let nearestPier = PIER_XS[fishSlot];
              let bestDist = Infinity;
              for (const px of PIER_XS) {
                const d = Math.abs(nx - px);
                if (d < bestDist) {
                  bestDist = d;
                  nearestPier = px;
                }
              }
              nx = THREE.MathUtils.clamp(nx, nearestPier - 1.6, nearestPier + 1.6);
              nz = THREE.MathUtils.clamp(nz, -17.2, 20);
            } else {
              nx = THREE.MathUtils.clamp(nx, -20.5, 20.5);
              nz = THREE.MathUtils.clamp(nz, -17.2, 20);
            }
            hero.group.position.set(nx, nz < -0.5 ? 0.72 : 0.48, nz);
            hero.group.rotation.y = Math.atan2(rot.rx, rot.rz);
            heroPhase += dt * 11;
          }
          swingLimbs(hero, heroPhase, moving, dt);
        }

        // Dynamic rod tilt & fishing line vertex sync
        if (castSwingT > 0) {
          hero.rightArm.rotation.x = -0.95 - Math.sin(castSwingT * 10) * 0.5;
        } else if (fishingState === 'bite') {
          hero.rightArm.rotation.x = -0.75 + Math.sin(elapsed * 22) * 0.32;
        } else if (fishingState === 'waiting') {
          hero.rightArm.rotation.x = -0.45 + Math.sin(elapsed * 2.5) * 0.06;
        }

        if (fishingLine.visible && bobber.visible) {
          hero.group.updateMatrixWorld(true);
          rodTipMarker.getWorldPosition(_rodTipWorld);
          const posAttr = lineGeo.getAttribute('position') as THREE.BufferAttribute;
          const midX = (_rodTipWorld.x + bobber.position.x) * 0.5;
          const sag = fishingState === 'bite' ? 0.05 : 0.45;
          const midY = (_rodTipWorld.y + bobber.position.y) * 0.5 - sag;
          const midZ = (_rodTipWorld.z + bobber.position.z) * 0.5;
          posAttr.setXYZ(0, _rodTipWorld.x, _rodTipWorld.y, _rodTipWorld.z);
          posAttr.setXYZ(1, midX, midY, midZ);
          posAttr.setXYZ(2, bobber.position.x, bobber.position.y + 0.16, bobber.position.z);
          posAttr.needsUpdate = true;
        }

        const nearShop = hero.group.position.distanceTo(shopStall.position) < 4.8;
        const onDock = hero.group.position.z < -0.5;
        setProximityHint(
          nearShop
            ? 'E = Sälj fisk'
            : onDock
            ? fishingState === 'bite'
              ? 'NAPP! Svara på skärmen eller E!'
              : 'E / Mellanslag = Kasta!'
            : null
        );
      },
      onKeyAction(k) {
        if (k === 'Space' || k === ' ' || k === 'KeyE' || k.toLowerCase() === 'e') castOrReel();
      },
      onAnswerInput(val) {
        if (fishingState !== 'bite') return;
        catchFish(adminNoMathRef.current || val === getCurrentQ().answer);
      },
      onInteractAction() {
        castOrReel();
      },
      onShopBuy(item) {
        if (item === 'sell' && bagCount > 0) {
          fishGold += bagValue;
          addRawScore(bagValue);
          bagCount = 0;
          bagValue = 0;
          playSfx('win', mutedRef.current);
          pushHud();
          return;
        }
        if (item === 'rod') {
          const cost = rodLevel * 120;
          if (rodLevel >= 4) {
            setFeedback({ text: 'Du har redan Max Plasma-spö!', ok: true });
            return;
          }
          if (fishGold < cost) {
            setFeedback({ text: `Behöver ${cost - fishGold} fler Fiskmynt!`, ok: false });
            return;
          }
          fishGold -= cost;
          rodLevel++;
          (rodMesh.material as THREE.MeshStandardMaterial).color.setHex(
            rodLevel === 2 ? 0x38bdf8 : rodLevel === 3 ? 0xfacc15 : 0xd946ef
          );
          playSfx('win', mutedRef.current);
          setFeedback({ text: `🎣 Uppgraderade spö till Nivå ${rodLevel}!`, ok: true });
          pushHud();
        }
      },
      onPointerDownScene(ev) {
        if (getEnded()) return;
        raycaster.setFromCamera(getNDC(ev), camera);
        const pt = new THREE.Vector3();
        if (raycaster.ray.intersectPlane(_groundPlane, pt)) {
          clickTarget = pt;
        }
      },
      onGameAdmin(cmd, arg) {
        if (cmd === 'game-money') {
          const amt = arg ?? 1000;
          fishGold += amt;
          sendCoopSync({ fishGold, rodLevel }, true);
          pushHud();
          return { ok: true, text: `🎣 +${amt.toLocaleString('sv-SE')} Fiskmynt!` };
        }
        if (cmd === 'fishing-whale') {
          fishGold += 1000;
          addRawScore(580);
          addCoins(25);
          spawnSparks3D(hero.group.position, 0xa855f7, 24);
          setFeedback({ text: '🐋 ADMIN: Fångade Kosmisk Val! +1000 Fiskmynt +25🪙', ok: true });
          sendCoopSync({ fishGold, rodLevel }, true);
          pushHud();
          return { ok: true, text: 'Kosmisk Val fångad (+1000 Fiskmynt)!' };
        }
        if (cmd === 'fishing-maxrod') {
          rodLevel = 4;
          fishGold += 2500;
          (rodMesh.material as THREE.MeshStandardMaterial).color.setHex(0xd946ef);
          pushHud();
          return { ok: true, text: 'Max Plasma-spö upplåst (+2500 Fiskmynt)!' };
        }
        if (cmd === 'abuse-fishing' || cmd.startsWith('abuse-')) {
          rodLevel = 4;
          fishGold += 2500;
          (rodMesh.material as THREE.MeshStandardMaterial).color.setHex(0xd946ef);
          addRawScore(600);
          addCoins(45);
          pendingFish = { name: '🌌 ADMIN KOSMISK MEGAVAL', val: 2500, color: 0xd946ef };
          fishingState = 'bite';
          bobber.position.set(hero.group.position.x, -0.05, hero.group.position.z - 4.2);
          bobber.visible = true;
          spawnSparks3D(hero.group.position, 0xa855f7, 30);
          setFeedback({ text: `👑 ADMIN ABUSE: Kosmisk Val-svärm på Brygga #${(getMySlot() % 6) + 1}/6! +2500 Fiskmynt!`, ok: true });
          pushHud();
          return { ok: true, text: '🐋 Fishing Island Admin Abuse aktiverad!' };
        }
        return null;
      },
      getPlayerPose() {
        return {
          x: hero.group.position.x,
          y: hero.group.position.y,
          z: hero.group.position.z,
          yaw: hero.group.rotation.y
        };
      }
    };
  }

  if (slug === 'tower-3x3') {
    addGradientSkyDome(scene, {
      topColor: '#1e293b',
      midColor: '#334155',
      horizonColor: '#0f172a',
      stars: true
    });
    scene.fog = new THREE.Fog(0x1e293b, 42, 130);
    addScenicHorizonRing(scene, {
      theme: 'nature',
      innerRadius: 38,
      outerRadius: 86,
      count: 48,
      includeClouds: true
    });

    const grassTex = makeGrassTexture(maxAnisotropy);
    grassTex.repeat.set(8, 6);
    const grass = new THREE.Mesh(
      new THREE.PlaneGeometry(120, 90),
      new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.88 })
    );
    grass.rotation.x = -Math.PI / 2;
    grass.receiveShadow = true;
    scene.add(grass);

    const lane = new THREE.Mesh(
      new THREE.BoxGeometry(50, 0.16, 4.2),
      new THREE.MeshStandardMaterial({ map: makeStonePathTexture(maxAnisotropy), color: 0xca8a04, roughness: 0.8 })
    );
    lane.position.set(0, 0.08, 0);
    scene.add(lane);

    // Grand Fortress Castle at X = +25 with twin watchtowers
    const castle = new THREE.Group();
    const keep = new THREE.Mesh(
      new THREE.BoxGeometry(5.5, 5.8, 7.2),
      new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.7 })
    );
    keep.position.y = 2.9;
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(4.2, 2.8, 4),
      new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.5 })
    );
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 7.1;
    for (const wz of [-4.4, 4.4] as const) {
      const wt = new THREE.Mesh(
        new THREE.CylinderGeometry(1.3, 1.5, 7.2, 10),
        new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.7 })
      );
      wt.position.set(-0.5, 3.6, wz);
      const wr = new THREE.Mesh(
        new THREE.ConeGeometry(1.7, 2.0, 10),
        new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.45 })
      );
      wr.position.set(-0.5, 8.2, wz);
      castle.add(wt, wr);
    }
    castle.add(keep, roof);
    castle.position.set(25.5, 0, 0);
    scene.add(castle);

    // 10 Buildable Tower Pads along the 50m canyon road
    const PAD_POS = [-20, -15, -10, -5, 0, 5, 10, 15, 19, 21];
    interface TowerPad {
      idx: number;
      x: number;
      z: number;
      level: number;
      cooldown: number;
      padMesh: THREE.Mesh;
      turretGroup: THREE.Group;
    }
    const pads: TowerPad[] = PAD_POS.map((x, idx) => {
      const z = idx % 2 === 0 ? -4.5 : 4.5;
      const padMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(1.4, 1.55, 0.38, 16),
        new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.5 })
      );
      padMesh.position.set(x, 0.19, z);
      padMesh.userData = { padIdx: idx };
      scene.add(padMesh);
      const turretGroup = new THREE.Group();
      turretGroup.position.set(x, 0.38, z);
      scene.add(turretGroup);
      return { idx, x, z, level: 0, cooldown: 0, padMesh, turretGroup };
    });

    function rebuildTurretVisual(p: TowerPad) {
      while (p.turretGroup.children.length > 0) p.turretGroup.remove(p.turretGroup.children[0]);
      if (p.level <= 0) return;
      const col = p.level === 1 ? 0xf97316 : p.level === 2 ? 0x38bdf8 : 0xa855f7;
      const colMat = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.35, roughness: 0.3 });
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.9, 1.4 + p.level * 0.48, 12), colMat);
      base.position.y = (1.4 + p.level * 0.48) / 2;
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.54, 12, 10), new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 0.85 }));
      orb.position.y = 1.65 + p.level * 0.48;
      p.turretGroup.add(base, orb);
    }

    // Build two starter towers along the longer road
    pads[1].level = 1;
    rebuildTurretVisual(pads[1]);
    pads[4].level = 1;
    rebuildTurretVisual(pads[4]);

    // 4 Clickable Gold Supply Stars on the flanks
    const supplyStars: Array<{ mesh: THREE.Group; timer: number }> = [];
    for (const [sx, sz] of [[-12, -8.5], [12, -8.5], [-8, 8.5], [14, 8.5]] as const) {
      const star = buildBonusStarPickup(0xfacc15);
      star.position.set(sx, 1.2, sz);
      star.userData = { supplyStarIdx: supplyStars.length };
      scene.add(star);
      supplyStars.push({ mesh: star, timer: 0 });
    }

    interface EnemyGob {
      mesh: THREE.Group;
      x: number;
      hp: number;
      speed: number;
    }
    const enemies: EnemyGob[] = [];
    const bullets: Array<{ mesh: THREE.Mesh; vx: number; vz: number; life: number }> = [];
    let wave = 1;
    let spawnTimer = 0.5;
    let spawnedInWave = 0;
    let castleHp = 100;
    let towerGold = 60;

    const pushHud = () => {
      setMoreHud({
        kind: 'tower',
        headline: `🏰 Borg: ${castleHp} HP · Våg ${wave}`,
        subline: '',
        gold: towerGold,
        wave,
        castleHp,
        canBuild: towerGold >= 40
      });
    };
    pushHud();

    function spawnEnemy() {
      const isBoss = wave % 3 === 0 && spawnedInWave === 0;
      const g = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(isBoss ? 1.45 : 0.95, isBoss ? 1.9 : 1.3, isBoss ? 1.45 : 0.95),
        new THREE.MeshStandardMaterial({ color: isBoss ? 0xdc2626 : wave % 2 === 0 ? 0x16a34a : 0x22c55e, roughness: 0.55 })
      );
      body.position.y = isBoss ? 0.95 : 0.65;
      g.add(body);
      if (isBoss) {
        const crown = new THREE.Mesh(
          new THREE.ConeGeometry(0.55, 0.7, 5),
          new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xca8a04, emissiveIntensity: 0.5 })
        );
        crown.position.y = 2.25;
        g.add(crown);
      }
      g.position.set(-24.5, 0, (Math.random() - 0.5) * 1.6);
      scene.add(g);
      enemies.push({
        mesh: g,
        x: -24.5,
        hp: isBoss ? 4 + wave : 1 + Math.floor(wave / 2),
        speed: (isBoss ? 1.85 + wave * 0.18 : 2.5 + wave * 0.28) * diff.speedMult
      });
    }

    function upgradeNextPad(): boolean {
      const target =
        pads.find((p) => p.level === 0) ??
        pads.slice().sort((a, b) => a.level - b.level).find((p) => p.level < 3);
      if (!target) return false;
      target.level = Math.min(3, target.level + 1);
      rebuildTurretVisual(target);
      spawnSparks3D(target.turretGroup.position, 0xf97316, 16);
      return true;
    }

    function spendGoldToBuild(specificPad?: TowerPad) {
      const target =
        specificPad ??
        pads.find((p) => p.level === 0) ??
        pads.slice().sort((a, b) => a.level - b.level).find((p) => p.level < 3);
      if (!target || target.level >= 3) {
        setFeedback({ text: 'Alla kanoner på denna plats är redan MAX (Lv 3)!', ok: true });
        return;
      }
      const cost = adminNoMathRef.current ? 0 : 40;
      if (towerGold < cost) {
        setFeedback({
          text: `Behöver ${cost} 🪙 guld! Svara på matte (+30🪙) eller klicka Guldstjärna (+25🪙).`,
          ok: false
        });
        return;
      }
      towerGold -= cost;
      target.level = Math.min(3, target.level + 1);
      rebuildTurretVisual(target);
      spawnSparks3D(target.turretGroup.position, 0xf97316, 16);
      playSfx('win', mutedRef.current);
      setFeedback({ text: `🗼 Kanon #${target.idx + 1} uppgraderad till Lv ${target.level}!`, ok: true });
      pushHud();
    }

    function handleTowerAnswer(val: number) {
      if (adminNoMathRef.current || val === getCurrentQ().answer) {
        towerGold += 30;
        upgradeNextPad();
        registerRight(new THREE.Vector3(0, 1, 0), 'Nytt/Uppgraderat torn +30🪙!');
        pushHud();
        setNewQ(generateMathQuestion(tablesRef.current, 3));
      } else {
        registerWrong(new THREE.Vector3(0, 1, 0), 'Fel tal! Försök igen!');
        setNewQ(generateMathQuestion(tablesRef.current, 3));
      }
    }

    return {
      onUpdate(dt) {
        if (getEnded()) return;
        for (const st of supplyStars) {
          if (st.timer > 0) {
            st.timer -= dt;
            if (st.timer <= 0) st.mesh.visible = true;
          } else {
            st.mesh.rotation.y += dt * 2.2;
          }
        }
        spawnTimer -= dt;
        if (spawnTimer <= 0 && spawnedInWave < 5 + wave * 2) {
          spawnEnemy();
          spawnedInWave++;
          spawnTimer = Math.max(0.65, 2.1 - wave * 0.12);
        } else if (spawnedInWave >= 5 + wave * 2 && enemies.length === 0) {
          wave++;
          spawnedInWave = 0;
          towerGold += 40;
          addRawScore(65);
          addCoins(8);
          setFeedback({ text: `🎉 Våg ${wave - 1} klarad! +40 🪙 & Nästa våg: ${wave}!`, ok: true });
          pushHud();
        }

        for (let i = enemies.length - 1; i >= 0; i--) {
          const e = enemies[i];
          e.x += e.speed * dt;
          e.mesh.position.x = e.x;
          if (e.x >= 23.0) {
            scene.remove(e.mesh);
            enemies.splice(i, 1);
            if (!adminGodRef.current) {
              castleHp = Math.max(0, castleHp - 20);
              registerWrong(castle.position, 'En Goblin nådde borgen!');
              pushHud();
            }
          }
        }

        for (const p of pads) {
          if (p.level <= 0) continue;
          p.cooldown -= dt;
          if (p.cooldown <= 0 && enemies.length > 0) {
            let closest = enemies[0];
            let bestD = 999;
            for (const e of enemies) {
              const d = Math.hypot(e.mesh.position.x - p.x, e.mesh.position.z - p.z);
              if (d < bestD) {
                bestD = d;
                closest = e;
              }
            }
            if (bestD < 15.5) {
              p.cooldown = Math.max(0.24, 0.88 - p.level * 0.21);
              const shot = new THREE.Mesh(
                new THREE.SphereGeometry(0.24, 8, 8),
                new THREE.MeshBasicMaterial({ color: p.level >= 2 ? 0x38bdf8 : 0xfacc15 })
              );
              shot.position.set(p.x, 2.0, p.z);
              scene.add(shot);
              const dx = closest.mesh.position.x - p.x;
              const dz = closest.mesh.position.z - p.z;
              const len = Math.hypot(dx, dz) || 1;
              bullets.push({ mesh: shot, vx: (dx / len) * 26, vz: (dz / len) * 26, life: 1.0 });
            }
          }
        }

        for (let i = bullets.length - 1; i >= 0; i--) {
          const b = bullets[i];
          b.mesh.position.x += b.vx * dt;
          b.mesh.position.z += b.vz * dt;
          b.life -= dt;
          let hit = false;
          for (let j = enemies.length - 1; j >= 0; j--) {
            const e = enemies[j];
            if (Math.hypot(b.mesh.position.x - e.mesh.position.x, b.mesh.position.z - e.mesh.position.z) < 1.25) {
              hit = true;
              e.hp -= 1;
              if (e.hp <= 0) {
                spawnSparks3D(e.mesh.position, 0x22c55e, 10);
                scene.remove(e.mesh);
                enemies.splice(j, 1);
                towerGold += 15;
                addRawScore(18);
                pushHud();
              }
              break;
            }
          }
          if (hit || b.life <= 0) {
            scene.remove(b.mesh);
            bullets.splice(i, 1);
          }
        }

        _cam.set(0, 23, 24);
        camera.position.lerp(_cam, Math.min(1, dt * 6));
        camera.lookAt(0, 0.5, 0);
      },
      onKeyAction(k) {
        if ((k === 'Space' || k === ' ') && adminNoMathRef.current) {
          if (upgradeNextPad()) {
            registerRight(new THREE.Vector3(0, 1, 0), 'Torn byggt!');
          }
        }
        if (k === '1' || k === '2' || k === '3') {
          const val = getCurrentQ().choices[Number(k) - 1];
          if (val !== undefined) handleTowerAnswer(val);
        }
      },
      onAnswerInput(val) {
        handleTowerAnswer(val);
      },
      onInteractAction() {
        spendGoldToBuild();
      },
      onShopBuy(item) {
        if (item === 'build') {
          spendGoldToBuild();
        } else if (item === 'wave') {
          wave += 1;
          spawnedInWave = 0;
          spawnTimer = 0.25;
          towerGold += 25;
          addRawScore(40);
          playSfx('jump', mutedRef.current);
          setFeedback({ text: `⚔️ Våg ${wave} startad! +25 🪙 vågbonus!`, ok: true });
          pushHud();
        }
      },
      onPointerDownScene(ev) {
        if (getEnded()) return;
        raycaster.setFromCamera(getNDC(ev), camera);
        const activeStarMeshes = supplyStars.filter((s) => s.timer <= 0).map((s) => s.mesh);
        const starHits = raycaster.intersectObjects(activeStarMeshes, true);
        if (starHits.length > 0) {
          let obj: THREE.Object3D | null = starHits[0].object;
          while (obj && obj.userData.supplyStarIdx === undefined) obj = obj.parent;
          const sIdx = obj ? Number(obj.userData.supplyStarIdx) : -1;
          if (supplyStars[sIdx] && supplyStars[sIdx].timer <= 0) {
            supplyStars[sIdx].timer = 15;
            supplyStars[sIdx].mesh.visible = false;
            towerGold += 25;
            addRawScore(40);
            addCoins(3);
            playSfx('win', mutedRef.current);
            spawnSparks3D(supplyStars[sIdx].mesh.position, 0xfacc15, 14);
            setFeedback({ text: '⭐ Guldstjärna! +25 guld, +40p +3🪙', ok: true });
            pushHud();
            return;
          }
        }
        const hits = raycaster.intersectObjects(pads.map((p) => p.padMesh), false);
        if (hits.length > 0) {
          const idx = Number(hits[0].object.userData.padIdx);
          if (pads[idx]) {
            spendGoldToBuild(pads[idx]);
          }
        }
      },
      onGameAdmin(cmd, arg) {
        if (cmd === 'game-money') {
          const amt = arg ?? 500;
          towerGold += amt;
          pushHud();
          return { ok: true, text: `🏰 +${amt.toLocaleString('sv-SE')} Torn-guld!` };
        }
        if (cmd === 'tower-nuke') {
          for (const e of enemies) {
            spawnSparks3D(e.mesh.position, 0xf97316, 12);
            scene.remove(e.mesh);
          }
          enemies.length = 0;
          for (const p of pads) {
            p.level = 3;
            rebuildTurretVisual(p);
          }
          castleHp = 100;
          healLives(5);
          addRawScore(300);
          addCoins(25);
          pushHud();
          return { ok: true, text: 'Alla 10 torn maxade + fiender sprängda (+300p)!' };
        }
        if (cmd === 'abuse-tower' || cmd.startsWith('abuse-')) {
          for (const e of enemies) {
            spawnSparks3D(e.mesh.position, 0xd946ef, 14);
            scene.remove(e.mesh);
          }
          enemies.length = 0;
          for (const p of pads) {
            p.level = 3;
            rebuildTurretVisual(p);
          }
          castleHp = 100;
          healLives(5);
          addRawScore(500);
          addCoins(45);
          setFeedback({ text: `👑 ADMIN ABUSE: Orbital Laser Nuke (Bastion #${(getMySlot() % 4) + 1}/4)! +500p +45🪙`, ok: true });
          pushHud();
          return { ok: true, text: '🏰 Tower Defense Admin Abuse aktiverad!' };
        }
        return null;
      },
      getPlayerPose() {
        const tSlot = getMySlot() % 4;
        const tXs = [-14, -5, 5, 14];
        return { x: tXs[tSlot], y: 0, z: 9.5, yaw: 0 };
      }
    };
  }

  // 'colorjump-3x3' — Neon Hop 3D vertical climb!
  addGradientSkyDome(scene, {
    topColor: '#090d1f',
    midColor: '#311042',
    horizonColor: '#050814',
    stars: true,
    nebulaColor: 'rgba(236, 72, 153, 0.25)'
  });
  scene.fog = new THREE.Fog(0x090d1f, 36, 130);
  addScenicHorizonRing(scene, {
    theme: 'neon',
    innerRadius: 32,
    outerRadius: 76,
    count: 60,
    baseY: -4
  });

  const hero = buildRobloxAvatar();
  const cjSpawnX = ((getMySlot() % Math.max(1, maxSlots)) - (maxSlots - 1) / 2) * 1.8;
  hero.group.position.set(cjSpawnX, 0.25, 0);
  scene.add(hero.group);

  const basePad = new THREE.Mesh(
    new THREE.BoxGeometry(18, 0.55, 5),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4 })
  );
  basePad.position.set(0, 0, 0);
  scene.add(basePad);

  const lavaLaser = new THREE.Mesh(
    new THREE.BoxGeometry(38, 0.35, 12),
    new THREE.MeshBasicMaterial({ color: 0xe11d48 })
  );
  lavaLaser.position.set(0, -4.5, 0);
  scene.add(lavaLaser);

  interface TierRow {
    y: number;
    q: MathQuestion;
    solved: boolean;
    platforms: Array<{ mesh: THREE.Mesh; trim: THREE.Mesh; value: number; isCorrect: boolean }>;
  }
  const rows: TierRow[] = [];
  const jumpStars: Array<{ mesh: THREE.Group; active: boolean }> = [];
  const shockRings: Array<{ mesh: THREE.Mesh; age: number }> = [];
  let highestRowY = 0;
  let velY = 0;
  let grounded = true;
  let walkPhase = 0;
  let squashY = 1;

  function spawnLandRing(x: number, y: number, colorHex: number) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.15, 0.08, 8, 28),
      new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.9 })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.set(x, y, 0);
    scene.add(ring);
    shockRings.push({ mesh: ring, age: 0 });
  }

  function spawnRow(y: number) {
    const q = generateMathQuestion(tablesRef.current, 3);
    const platforms: TierRow['platforms'] = [];
    const xs = [-4.8, 0, 4.8];
    const colors = [0x0ea5e9, 0xec4899, 0x22c55e];
    q.choices.forEach((choice, idx) => {
      const isRight = choice === q.answer;
      const mat = new THREE.MeshStandardMaterial({
        color: colors[idx % 3],
        emissive: colors[idx % 3],
        emissiveIntensity: 0.42,
        roughness: 0.28
      });
      const tex = makeNumberTexture(String(choice), {
        bg: '#0f172a',
        fg: '#fef08a',
        border: '#38bdf8',
        fontSize: 96,
        anisotropy: maxAnisotropy
      });
      const topMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.35 });
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.46, 2.9), [mat, mat, topMat, mat, mat, mat]);
      mesh.position.set(xs[idx], y, 0);
      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(3.68, 0.14, 3.08),
        new THREE.MeshBasicMaterial({ color: colors[idx % 3] })
      );
      trim.position.set(xs[idx], y - 0.16, 0);
      scene.add(mesh, trim);
      platforms.push({ mesh, trim, value: choice, isCorrect: isRight });
    });
    if (rows.length % 2 === 1) {
      const star = buildBonusStarPickup(0xfacc15);
      star.position.set(xs[rows.length % 3], y + 1.4, 0);
      scene.add(star);
      jumpStars.push({ mesh: star, active: true });
    }
    rows.push({ y, q, solved: false, platforms });
    highestRowY = y;
  }

  for (let r = 1; r <= 7; r++) {
    spawnRow(r * 2.8);
  }
  setNewQ(rows[0].q);

  let lastCjHeight = -1;
  let lastCjSolved = -1;
  const pushHud = () => {
    setMoreHud({
      kind: 'colorjump',
      headline: `⚡ Höjd: ${Math.max(0, Math.floor(hero.group.position.y))} m`,
      subline: '',
      heightScore: Math.max(0, Math.floor(hero.group.position.y))
    });
  };
  pushHud();

  function stepToChoice(idxOrVal: number, byIndex = false) {
    const targetRow = rows.find((r) => !r.solved);
    if (!targetRow) return;
    const plat = byIndex
      ? targetRow.platforms[idxOrVal]
      : targetRow.platforms.find((p) => p.value === idxOrVal) ?? targetRow.platforms[0];
    if (!plat) return;
    if (adminNoMathRef.current || plat.isCorrect) {
      const dest = targetRow.platforms.find((p) => p.isCorrect) ?? plat;
      hero.group.position.set(dest.mesh.position.x, targetRow.y + 0.35, 0);
      velY = 9.4;
      grounded = false;
      squashY = 1.32;
      targetRow.solved = true;
      (dest.trim.material as THREE.MeshBasicMaterial).color.setHex(0x4ade80);
      spawnLandRing(dest.mesh.position.x, targetRow.y + 0.28, 0x4ade80);
      registerRight(hero.group.position, `Hopp upp till ${Math.floor(targetRow.y)}m!`);
      const next = rows.find((r) => !r.solved);
      if (next) setNewQ(next.q);
    } else {
      squashY = 0.72;
      registerWrong(hero.group.position, 'Fel plattform!');
    }
    pushHud();
  }

  return {
    onUpdate(dt, elapsed) {
      if (getEnded()) return;
      for (const st of jumpStars) {
        if (!st.active) continue;
        st.mesh.rotation.y += dt * 2.6;
        if (Math.hypot(hero.group.position.x - st.mesh.position.x, hero.group.position.y - st.mesh.position.y) < 1.8) {
          st.active = false;
          st.mesh.visible = false;
          velY = Math.max(velY, 14.5);
          grounded = false;
          squashY = 1.38;
          addRawScore(35);
          addCoins(2);
          playSfx('win', mutedRef.current);
          spawnSparks3D(st.mesh.position, 0xfacc15, 14);
          setFeedback({ text: '🚀 Jetpack-stjärna! +35p +2🪙', ok: true });
        }
      }

      // Pulse unsolved neon platforms & animate shock rings
      for (const row of rows) {
        for (const p of row.platforms) {
          if (!row.solved) {
            p.trim.scale.setScalar(1 + Math.sin(elapsed * 4 + p.mesh.position.x) * 0.03);
          }
        }
      }
      for (let i = shockRings.length - 1; i >= 0; i--) {
        const sr = shockRings[i];
        sr.age += dt;
        const p = sr.age / 0.45;
        if (p >= 1) {
          scene.remove(sr.mesh);
          sr.mesh.geometry.dispose();
          (sr.mesh.material as THREE.Material).dispose();
          shockRings.splice(i, 1);
        } else {
          sr.mesh.scale.setScalar(1 + p * 2.1);
          (sr.mesh.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - p);
        }
      }

      let vx = 0;
      if (heldKeys.has('arrowleft') || heldKeys.has('a') || heldKeys.has('ArrowLeft') || heldKeys.has('KeyA')) vx -= 1;
      if (heldKeys.has('arrowright') || heldKeys.has('d') || heldKeys.has('ArrowRight') || heldKeys.has('KeyD')) vx += 1;
      hero.group.position.x = THREE.MathUtils.clamp(
        hero.group.position.x + vx * (adminSpeedRef.current ? 16 : 10.5) * diff.speedMult * dt,
        -7.2,
        7.2
      );
      if (vx !== 0) {
        hero.group.rotation.y = vx > 0 ? Math.PI / 2 : -Math.PI / 2;
        walkPhase += dt * 13;
      } else if (!grounded) {
        walkPhase += dt * 8;
      }

      velY -= 24 * dt;
      const prevY = hero.group.position.y;
      hero.group.position.y += velY * dt;
      const wasGrounded = grounded;
      grounded = false;

      if (hero.group.position.y <= 0.25 && velY <= 0) {
        if (!wasGrounded && velY < -3) squashY = 0.72;
        hero.group.position.y = 0.25;
        velY = 0;
        grounded = true;
      }

      if (velY <= 0) {
        for (const row of rows) {
          for (const p of row.platforms) {
            const topY = row.y + 0.24;
            if (
              prevY >= topY - 0.3 &&
              hero.group.position.y <= topY + 0.22 &&
              Math.abs(hero.group.position.x - p.mesh.position.x) < 2.05
            ) {
              if (!row.solved) {
                if (adminNoMathRef.current || adminGodRef.current || p.isCorrect) {
                  row.solved = true;
                  hero.group.position.y = topY;
                  velY = 0;
                  grounded = true;
                  squashY = 0.72;
                  (p.trim.material as THREE.MeshBasicMaterial).color.setHex(0x4ade80);
                  spawnLandRing(p.mesh.position.x, topY + 0.04, 0x4ade80);
                  registerRight(hero.group.position, `Rätt på ${Math.floor(row.y)}m!`);
                  const next = rows.find((r) => !r.solved);
                  if (next) setNewQ(next.q);
                } else {
                  registerWrong(hero.group.position, `${p.value} är fel!`);
                  velY = 5.5;
                  squashY = 0.78;
                }
              } else {
                if (!wasGrounded) squashY = 0.78;
                hero.group.position.y = topY;
                velY = 0;
                grounded = true;
              }
            }
          }
        }
      }

      squashY = THREE.MathUtils.lerp(squashY, 1, Math.min(1, dt * 12));
      const invXZ = 1 / Math.sqrt(Math.max(0.5, squashY));
      hero.group.scale.set(invXZ, squashY, invXZ);
      swingLimbs(hero, walkPhase, vx !== 0 || !grounded, dt);

      // Spawn more tiers ahead
      while (highestRowY < hero.group.position.y + 22) {
        spawnRow(highestRowY + 2.8);
      }

      lavaLaser.position.y = Math.max(lavaLaser.position.y + 0.4 * diff.speedMult * dt, hero.group.position.y - 10);
      if (hero.group.position.y < lavaLaser.position.y + 0.25 && !adminGodRef.current) {
        const lastSolvedRow = [...rows].reverse().find((r) => r.solved);
        const safeY = lastSolvedRow ? lastSolvedRow.y + 0.4 : 0.4;
        hero.group.position.y = Math.max(safeY, lavaLaser.position.y + 1.2);
        velY = 12.2;
        squashY = 1.35;
        registerWrong(hero.group.position, 'Laser underifrån!');
      }

      const cjHeight = Math.max(0, Math.floor(hero.group.position.y));
      const cjSolved = rows.filter((r) => r.solved).length;
      if (cjHeight !== lastCjHeight || cjSolved !== lastCjSolved) {
        lastCjHeight = cjHeight;
        lastCjSolved = cjSolved;
        setArcadeHud({ mult: 1, combo: cjSolved, nitro: 0, extra: `${cjHeight}m` });
        pushHud();
      }

      _cam.set(hero.group.position.x * 0.35, hero.group.position.y + 3.8, 15.5);
      camera.position.lerp(_cam, Math.min(1, dt * 7));
      _look.set(hero.group.position.x * 0.2, hero.group.position.y + 2.2, 0);
      camera.lookAt(_look);
    },
    onKeyAction(k) {
      const l = k.toLowerCase();
      if ((k === 'Space' || l === ' ' || k === 'KeyW' || l === 'w' || k === 'ArrowUp' || l === 'arrowup') && grounded) {
        velY = 12.8;
        grounded = false;
        squashY = 1.32;
        spawnLandRing(hero.group.position.x, hero.group.position.y + 0.05, 0x38bdf8);
        playSfx('jump', mutedRef.current);
      }
      if (k === 'Digit1' || l === '1') stepToChoice(0, true);
      if (k === 'Digit2' || l === '2') stepToChoice(1, true);
      if (k === 'Digit3' || l === '3') stepToChoice(2, true);
    },
    onAnswerInput(val) {
      stepToChoice(val, false);
    },
    onInteractAction() {
      if (adminNoMathRef.current) stepToChoice(0, true);
    },
    onShopBuy() {},
    onPointerDownScene() {},
    onGameAdmin(cmd) {
      if (cmd === 'colorjump-boost') {
        hero.group.position.y += 14;
        velY = 8;
        addRawScore(250);
        addCoins(20);
        healLives(5);
        while (highestRowY < hero.group.position.y + 18) spawnRow(highestRowY + 2.8);
        setFeedback({ text: '⚡ ADMIN: Rakethopp +14m! +250p +20🪙', ok: true });
        pushHud();
        return { ok: true, text: 'Rakethopp +14m aktiverat (+250p)!' };
      }
      if (cmd === 'abuse-colorjump' || cmd.startsWith('abuse-')) {
        hero.group.position.y += 22;
        velY = 12;
        addRawScore(450);
        addCoins(40);
        healLives(5);
        while (highestRowY < hero.group.position.y + 22) spawnRow(highestRowY + 2.8);
        spawnSparks3D(hero.group.position, 0xfacc15, 28);
        setFeedback({ text: `👑 ADMIN ABUSE: Kosmisk Raketskjut +22m (Plats #${(getMySlot() % maxSlots) + 1}/${maxSlots})!`, ok: true });
        pushHud();
        return { ok: true, text: '🌈 Color Jump Admin Abuse aktiverad!' };
      }
      return null;
    },
    getPlayerPose() {
      return {
        x: hero.group.position.x,
        y: hero.group.position.y,
        z: hero.group.position.z,
        yaw: hero.group.rotation.y
      };
    },
    onQuestionSync() {
      const activeRow = rows.find((r) => !r.solved);
      if (activeRow) setNewQ(activeRow.q);
    }
  };
}
