import * as THREE from 'three';
import {
  buildBeachCreature,
  buildShopStall,
  makeNumberTexture,
  type ArticulatedHero,
  type BrainrotMutation,
  type BrainrotRarityTier,
  type BrainrotTrait
} from './threeHelpers';
import type { WorldCollider } from './collision3d';
import type { ScaledDifficultyTier } from './mathQuestionEngine';
import { scopedStorageKey } from './avatarStore';

export interface StealCatalogItem {
  name: string;
  tier: BrainrotRarityTier;
  cost: number;
  incomePerSec: number;
  mathTier: ScaledDifficultyTier;
  isAhmadCustom?: boolean;
}

export const STEAL_BRAINROT_CATALOG: StealCatalogItem[] = [
  { name: 'Noobini Pizzanini', tier: 'common', cost: 25, incomePerSec: 3, mathTier: 'easy' },
  { name: 'Lirilì Larilà', tier: 'uncommon', cost: 90, incomePerSec: 12, mathTier: 'easy' },
  { name: 'Chimpanzini Bananini', tier: 'rare', cost: 260, incomePerSec: 38, mathTier: 'medium' },
  { name: 'Tung Tung Tung Sahur', tier: 'epic', cost: 720, incomePerSec: 105, mathTier: 'medium' },
  { name: 'Ballerina Cappuccina', tier: 'epic', cost: 1150, incomePerSec: 165, mathTier: 'medium' },
  { name: 'Tralalero Tralala', tier: 'legendary', cost: 2800, incomePerSec: 420, mathTier: 'hard' },
  { name: 'Cappuccino Assassino', tier: 'mythic', cost: 7500, incomePerSec: 1150, mathTier: 'hard' },
  { name: 'Dragon Cannelloni', tier: 'divine', cost: 22000, incomePerSec: 3400, mathTier: 'hard' },
  { name: 'La Vacca Saturno', tier: 'secret', cost: 58000, incomePerSec: 9200, mathTier: 'ultra' },
  { name: 'Meowl Kosmos', tier: 'cosmic', cost: 140000, incomePerSec: 22000, mathTier: 'ultra' },
  { name: 'Strawberry Elephant', tier: 'og', cost: 350000, incomePerSec: 55000, mathTier: 'ultra' },
  // 4 Custom Ahmad Showcase Brainrots
  { name: 'Ahmadini Supremeini', tier: 'secret', cost: 85000, incomePerSec: 16000, mathTier: 'ultra', isAhmadCustom: true },
  { name: 'Ahmad Tacosini', tier: 'divine', cost: 190000, incomePerSec: 36000, mathTier: 'ultra', isAhmadCustom: true },
  { name: 'Ahmadissimo Crabini', tier: 'cosmic', cost: 420000, incomePerSec: 78000, mathTier: 'ultra', isAhmadCustom: true },
  { name: 'King Ahmad Robloxini', tier: 'og', cost: 900000, incomePerSec: 175000, mathTier: 'ultra', isAhmadCustom: true }
];

export const STEAL_MUTATION_MULT: Record<BrainrotMutation, number> = {
  none: 1,
  gold: 2.5,
  diamond: 5,
  rainbow: 12,
  winter: 25,
  taco: 35,
  crabbed: 45,
  ahmad: 100
};

export interface StealPedestalSlot {
  baseIdx: number; // 0 = Player, 1..3 = Rival AI Bases
  x: number;
  z: number;
  item: StealCatalogItem | null;
  mutation: BrainrotMutation;
  traits: BrainrotTrait[];
  mesh: THREE.Group | null;
}

export interface StealConveyorUnit {
  id: number;
  item: StealCatalogItem;
  mutation: BrainrotMutation;
  traits: BrainrotTrait[];
  z: number;
  xOffset: number;
  mesh: THREE.Group;
}

export interface StealBaseInfo {
  idx: number;
  name: string;
  cx: number;
  cz: number;
  color: number;
  lockTimer: number;
  shieldMesh: THREE.Mesh;
  guardMesh: THREE.Group | null;
  guardStunTimer: number;
  guardAngle: number;
}

export interface StealHudPrompt {
  actionKind: 'buy-carpet' | 'steal-rival' | 'lock-base' | 'deposit-base' | 'open-shop';
  title: string;
  subtitle: string;
  mathTier: ScaledDifficultyTier;
  cost: number;
  targetId?: number; // conveyor id or rival pedestal index
}

export interface StealPendingQuiz {
  actionKind: 'buy-carpet' | 'steal-rival';
  item: StealCatalogItem;
  mutation: BrainrotMutation;
  traits: BrainrotTrait[];
  targetId: number;
  mathTier: ScaledDifficultyTier;
}

export interface StealStateSnapshot {
  cash: number;
  incomePerSec: number;
  rebirths: number;
  lockTimer: number;
  speedLevel: number;
  shieldLevel: number;
  batLevel: number;
  carryingName: string | null;
  carryingTier: string | null;
  occupiedSlots: number;
  maxSlots: number;
  prompt: StealHudPrompt | null;
  alertBanner: string | null;
}

export interface StealBrainrotWorldHandle {
  update: (dt: number, elapsed: number, playerPos: THREE.Vector3) => void;
  tryInteract: (playerPos: THREE.Vector3) => StealPendingQuiz | 'shop' | 'locked' | 'deposited' | 'no-money' | 'no-space' | null;
  trySlapBat: (playerPos: THREE.Vector3) => string | null;
  completeQuizSuccess: (quiz: StealPendingQuiz) => string;
  buyUpgrade: (which: 'speed' | 'shield' | 'bat' | 'rebirth') => string;
  forceMutationAndTraits: (mutation: BrainrotMutation, traits: BrainrotTrait[]) => void;
  spawnAhmadAbuseDrop: (mutation?: BrainrotMutation, traits?: BrainrotTrait[]) => void;
  getSnapshot: (playerPos: THREE.Vector3) => StealStateSnapshot;
  getCash: () => number;
  addCash: (delta: number) => void;
  dispose: () => void;
}

const SAVE_KEY = 'ahmad_steal_brainrot_v1';

export function buildStealBrainrotWorld(
  scene: THREE.Scene,
  hero: ArticulatedHero,
  colliders: WorldCollider[],
  anisotropy = 4,
  noMathMode = false
): StealBrainrotWorldHandle {
  const worldGroup = new THREE.Group();
  scene.add(worldGroup);

  // Saved progress load
  let cash = 120;
  let rebirths = 0;
  let speedLevel = 0;
  let shieldLevel = 0;
  let batLevel = 0;
  const savedPlayerSlots: Array<{ name: string; mutation: BrainrotMutation; traits: BrainrotTrait[] }> = [];

  try {
    const raw = localStorage.getItem(scopedStorageKey(SAVE_KEY));
    if (raw) {
      const p = JSON.parse(raw);
      if (Number.isFinite(p.cash)) cash = Math.max(0, Number(p.cash));
      if (Number.isFinite(p.rebirths)) rebirths = Math.max(0, Number(p.rebirths));
      if (Number.isFinite(p.speedLevel)) speedLevel = Math.max(0, Number(p.speedLevel));
      if (Number.isFinite(p.shieldLevel)) shieldLevel = Math.max(0, Number(p.shieldLevel));
      if (Number.isFinite(p.batLevel)) batLevel = Math.max(0, Number(p.batLevel));
      if (Array.isArray(p.slots)) {
        for (const s of p.slots) {
          if (s && typeof s.name === 'string') {
            savedPlayerSlots.push({
              name: s.name,
              mutation: s.mutation || 'none',
              traits: Array.isArray(s.traits) ? s.traits : []
            });
          }
        }
      }
    }
  } catch {
    // ignore
  }

  const persist = () => {
    try {
      const mySlots = pedestals
        .filter((p) => p.baseIdx === 0 && p.item)
        .map((p) => ({ name: p.item!.name, mutation: p.mutation, traits: p.traits }));
      localStorage.setItem(
        scopedStorageKey(SAVE_KEY),
        JSON.stringify({ cash: Math.floor(cash), rebirths, speedLevel, shieldLevel, batLevel, slots: mySlots })
      );
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('math-steal-updated'));
      }
    } catch {
      // ignore
    }
  };

  // Floor & Arena Neon Grid
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(76, 82),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.78, metalness: 0.12 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  worldGroup.add(floor);

  const grid = new THREE.GridHelper(76, 38, 0x38bdf8, 0x1e293b);
  grid.position.y = 0.02;
  worldGroup.add(grid);

  // Iconic Central Red Carpet Conveyor Belt (Steal a Brainrot hallmark!)
  const carpet = new THREE.Mesh(
    new THREE.BoxGeometry(6.8, 0.14, 72),
    new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45 })
  );
  carpet.position.set(0, 0.07, 0);
  carpet.receiveShadow = true;
  worldGroup.add(carpet);

  [-3.45, 3.45].forEach((rx) => {
    const rail = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.3, 72),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xf59e0b, emissiveIntensity: 0.45 })
    );
    rail.position.set(rx, 0.15, 0);
    worldGroup.add(rail);
  });

  const beltStripes: THREE.Mesh[] = [];
  for (let i = 0; i < 18; i++) {
    const st = new THREE.Mesh(
      new THREE.BoxGeometry(5.6, 0.04, 0.55),
      new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: 0xfacc15, emissiveIntensity: 0.6 })
    );
    st.position.set(0, 0.15, -34 + i * 4);
    beltStripes.push(st);
    worldGroup.add(st);
  }

  // Upgrade Shop Stall at Front Center-Left
  const shopStall = buildShopStall('STEAL BUTIK & REBIRTH', 0xec4899, '#831843', anisotropy);
  shopStall.position.set(-8.5, 0, 29);
  shopStall.rotation.y = Math.PI;
  worldGroup.add(shopStall);
  colliders.push({ type: 'box', minX: -10.8, maxX: -6.2, minZ: 27.6, maxZ: 30.4 });

  // 4 Bases (Slot 0 = Player, 1..3 = Rivals)
  const baseConfigs = [
    { idx: 0, name: 'DIN BAS', cx: -17, cz: 13, color: 0x22c55e },
    { idx: 1, name: 'NoobiniBot Bas', cx: -17, cz: -14, color: 0x3b82f6 },
    { idx: 2, name: 'CappuccinoBot Bas', cx: 17, cz: -14, color: 0xf97316 },
    { idx: 3, name: 'AhmadBossAI Bas', cx: 17, cz: 13, color: 0xa855f7 }
  ];

  const bases: StealBaseInfo[] = [];
  const pedestals: StealPedestalSlot[] = [];

  for (const cfg of baseConfigs) {
    const pad = new THREE.Mesh(
      new THREE.BoxGeometry(15.5, 0.25, 16.5),
      new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        emissive: cfg.color,
        emissiveIntensity: 0.12,
        roughness: 0.55
      })
    );
    pad.position.set(cfg.cx, 0.12, cfg.cz);
    pad.receiveShadow = true;
    worldGroup.add(pad);

    // Neon rim around base
    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(15.9, 0.14, 16.9),
      new THREE.MeshStandardMaterial({ color: cfg.color, emissive: cfg.color, emissiveIntensity: 0.7 })
    );
    trim.position.set(cfg.cx, 0.05, cfg.cz);
    worldGroup.add(trim);

    // Signpost banner above base
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(7.2, 1.45, 0.3),
      new THREE.MeshStandardMaterial({
        map: makeNumberTexture(cfg.name, {
          bg: '#0f172a',
          fg: cfg.idx === 0 ? '#86efac' : '#fde047',
          border: '#facc15',
          fontSize: 38,
          anisotropy
        })
      })
    );
    sign.position.set(cfg.cx, 4.4, cfg.cz - 7.8);
    worldGroup.add(sign);

    // Translucent Cyan Laser Shield Barrier dome around base (visible when locked!)
    const shieldGeo = new THREE.BoxGeometry(15.6, 4.6, 16.6);
    const shieldMat = new THREE.MeshBasicMaterial({
      color: cfg.idx === 0 ? 0x22d3ee : 0x38bdf8,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const shieldMesh = new THREE.Mesh(shieldGeo, shieldMat);
    shieldMesh.position.set(cfg.cx, 2.35, cfg.cz);
    shieldMesh.visible = cfg.idx === 0;
    worldGroup.add(shieldMesh);

    // Player Base Lock Pad inside base entrance
    if (cfg.idx === 0) {
      const lockPad = new THREE.Mesh(
        new THREE.CylinderGeometry(1.35, 1.45, 0.16, 18),
        new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x16a34a, emissiveIntensity: 0.9 })
      );
      lockPad.position.set(cfg.cx + 5.8, 0.3, cfg.cz);
      worldGroup.add(lockPad);
    }

    // Rival AI Patrol Guard
    let guardMesh: THREE.Group | null = null;
    if (cfg.idx > 0) {
      const gg = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 1.35, 0.65),
        new THREE.MeshStandardMaterial({ color: 0xdc2626, emissive: 0x991b1b, emissiveIntensity: 0.4 })
      );
      body.position.y = 1.0;
      const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.36, 10, 8),
        new THREE.MeshStandardMaterial({ color: 0xfef08a })
      );
      head.position.y = 1.95;
      const visor = new THREE.Mesh(
        new THREE.BoxGeometry(0.56, 0.16, 0.24),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: 0xef4444, emissiveIntensity: 1.2 })
      );
      visor.position.set(0, 1.98, 0.26);
      gg.add(body, head, visor);
      gg.position.set(cfg.cx, 0.25, cfg.cz);
      worldGroup.add(gg);
      guardMesh = gg;
    }

    bases.push({
      idx: cfg.idx,
      name: cfg.name,
      cx: cfg.cx,
      cz: cfg.cz,
      color: cfg.color,
      lockTimer: cfg.idx === 0 ? 45 : (cfg.idx % 2) * 14,
      shieldMesh,
      guardMesh,
      guardStunTimer: 0,
      guardAngle: cfg.idx * 1.7
    });

    // 8 Pedestals per base (2 rows x 4 columns)
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 4; c++) {
        const px = cfg.cx - 4.5 + c * 3.0;
        const pz = cfg.cz - 3.2 + r * 6.4;
        const pedMesh = new THREE.Mesh(
          new THREE.CylinderGeometry(1.0, 1.15, 0.48, 12),
          new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.4 })
        );
        pedMesh.position.set(px, 0.45, pz);
        worldGroup.add(pedMesh);

        pedestals.push({
          baseIdx: cfg.idx,
          x: px,
          z: pz,
          item: null,
          mutation: 'none',
          traits: [],
          mesh: null
        });
      }
    }
  }

  const refreshPedestalVisual = (slot: StealPedestalSlot) => {
    if (slot.mesh) {
      worldGroup.remove(slot.mesh);
      slot.mesh = null;
    }
    if (!slot.item) return;
    const m = buildBeachCreature(slot.item.tier, slot.mutation, slot.item.name, slot.traits);
    m.position.set(slot.x, 0.72, slot.z);
    worldGroup.add(m);
    slot.mesh = m;
  };

  // Populate saved Player Slots (or give starter Noobini Pizzanini on pedestal 0)
  const playerPeds = pedestals.filter((p) => p.baseIdx === 0);
  if (savedPlayerSlots.length > 0) {
    savedPlayerSlots.forEach((sv, i) => {
      const ped = playerPeds[i];
      const item = STEAL_BRAINROT_CATALOG.find((c) => c.name === sv.name);
      if (ped && item) {
        ped.item = item;
        ped.mutation = sv.mutation;
        ped.traits = sv.traits;
        refreshPedestalVisual(ped);
      }
    });
  } else {
    playerPeds[0].item = STEAL_BRAINROT_CATALOG[0];
    refreshPedestalVisual(playerPeds[0]);
  }

  // Stock Rival Bases with escalating stealable Brainrots (including Custom Ahmad Specials in Base 3!)
  const seedRivalBase = (baseIdx: number, catalogIndices: number[]) => {
    const peds = pedestals.filter((p) => p.baseIdx === baseIdx);
    catalogIndices.forEach((ci, idx) => {
      const ped = peds[idx];
      const item = STEAL_BRAINROT_CATALOG[ci % STEAL_BRAINROT_CATALOG.length];
      if (!ped || !item) return;
      ped.item = item;
      ped.mutation = baseIdx === 3 && idx % 2 === 0 ? 'ahmad' : idx === 0 ? 'gold' : idx === 2 ? 'diamond' : 'none';
      ped.traits = item.isAhmadCustom ? ['ahmad'] : [];
      refreshPedestalVisual(ped);
    });
  };
  seedRivalBase(1, [0, 1, 2, 3, 4]);
  seedRivalBase(2, [3, 5, 6, 7, 8]);
  seedRivalBase(3, [8, 9, 10, 11, 12, 13, 14]);

  // Conveyor Units
  let nextUnitId = 1;
  const conveyorUnits: StealConveyorUnit[] = [];
  let spawnTimer = 0.6;
  let incomeTickTimer = 0;

  // Player carry state (Steal Mechanic!)
  let carrying: {
    item: StealCatalogItem;
    mutation: BrainrotMutation;
    traits: BrainrotTrait[];
    mesh: THREE.Group;
  } | null = null;
  let alertBanner: string | null = null;
  let alertTimer = 0;
  let batCooldown = 0;

  const setAlert = (msg: string, dur = 3.2) => {
    alertBanner = msg;
    alertTimer = dur;
  };

  const pickWeightedCatalog = (): StealCatalogItem => {
    const r = Math.random();
    if (r < 0.34) return STEAL_BRAINROT_CATALOG[0];
    if (r < 0.56) return STEAL_BRAINROT_CATALOG[1];
    if (r < 0.72) return STEAL_BRAINROT_CATALOG[2];
    if (r < 0.83) return STEAL_BRAINROT_CATALOG[3];
    if (r < 0.9) return STEAL_BRAINROT_CATALOG[5];
    if (r < 0.95) return STEAL_BRAINROT_CATALOG[6 + Math.floor(Math.random() * 3)];
    return STEAL_BRAINROT_CATALOG[9 + Math.floor(Math.random() * 6)];
  };

  const spawnCarpetUnit = (
    forcedItem?: StealCatalogItem,
    forcedMut?: BrainrotMutation,
    forcedTraits?: BrainrotTrait[]
  ) => {
    if (conveyorUnits.length >= 10) return;
    const item = forcedItem || pickWeightedCatalog();
    const mutation: BrainrotMutation =
      forcedMut ?? (Math.random() < 0.08 ? 'rainbow' : Math.random() < 0.16 ? 'diamond' : Math.random() < 0.25 ? 'gold' : 'none');
    const traits: BrainrotTrait[] = forcedTraits ?? (item.isAhmadCustom ? ['ahmad'] : []);
    const mesh = buildBeachCreature(item.tier, mutation, item.name, traits);
    const xOff = (Math.random() - 0.5) * 3.0;
    mesh.position.set(xOff, 0.2, -35);
    worldGroup.add(mesh);
    conveyorUnits.push({
      id: nextUnitId++,
      item,
      mutation,
      traits,
      z: -35,
      xOffset: xOff,
      mesh
    });
  };

  // Pre-seed 3 units onto Red Carpet
  spawnCarpetUnit(STEAL_BRAINROT_CATALOG[0]);
  spawnCarpetUnit(STEAL_BRAINROT_CATALOG[2]);
  spawnCarpetUnit(STEAL_BRAINROT_CATALOG[11], 'ahmad', ['ahmad']);

  const computeIncomePerSec = (): number => {
    let sum = 0;
    for (const ped of pedestals) {
      if (ped.baseIdx === 0 && ped.item) {
        sum += Math.round(ped.item.incomePerSec * STEAL_MUTATION_MULT[ped.mutation]);
      }
    }
    return Math.round(sum * (1 + rebirths));
  };

  const getMaxPlayerSlots = () => Math.min(8, 5 + rebirths);

  const dropCarrying = (msg: string) => {
    if (!carrying) return;
    hero.group.remove(carrying.mesh);
    carrying = null;
    setAlert(msg, 3.2);
  };

  const update = (dt: number, elapsed: number, playerPos: THREE.Vector3) => {
    if (alertTimer > 0) {
      alertTimer -= dt;
      if (alertTimer <= 0) alertBanner = null;
    }
    if (batCooldown > 0) batCooldown = Math.max(0, batCooldown - dt);

    // Animate Red Carpet Belt stripes
    for (const st of beltStripes) {
      st.position.z += 5.2 * dt;
      if (st.position.z > 35) st.position.z -= 72;
    }

    // Move Conveyor Brainrots
    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      spawnCarpetUnit();
      spawnTimer = 2.6;
    }
    for (let i = conveyorUnits.length - 1; i >= 0; i--) {
      const u = conveyorUnits[i];
      u.z += 4.6 * dt;
      u.mesh.position.set(u.xOffset, 0.22 + Math.sin(elapsed * 4 + u.id) * 0.08, u.z);
      u.mesh.rotation.y = Math.sin(elapsed * 2 + u.id) * 0.3;
      if (u.z > 36) {
        worldGroup.remove(u.mesh);
        conveyorUnits.splice(i, 1);
      }
    }

    // Rotate Brainrots on pedestals
    for (const ped of pedestals) {
      if (ped.mesh) {
        ped.mesh.rotation.y = elapsed * 1.1 + ped.x;
        ped.mesh.position.y = 0.72 + Math.sin(elapsed * 3 + ped.z) * 0.07;
      }
    }

    // Income tick (every 1s)
    incomeTickTimer += dt;
    if (incomeTickTimer >= 1.0) {
      incomeTickTimer -= 1.0;
      const inc = computeIncomePerSec();
      if (inc > 0) cash += inc;
      // Replenish stolen rival pedestals occasionally
      for (const ped of pedestals) {
        if (ped.baseIdx > 0 && !ped.item && Math.random() < 0.06) {
          const ci =
            ped.baseIdx === 3
              ? 8 + Math.floor(Math.random() * 7)
              : Math.floor(Math.random() * 8);
          ped.item = STEAL_BRAINROT_CATALOG[ci];
          ped.mutation = ped.baseIdx === 3 && Math.random() < 0.35 ? 'ahmad' : Math.random() < 0.25 ? 'gold' : 'none';
          ped.traits = ped.item.isAhmadCustom ? ['ahmad'] : [];
          refreshPedestalVisual(ped);
        }
      }
    }

    // Base Laser Shields & Guard AI
    for (const b of bases) {
      if (b.idx === 0) {
        if (b.lockTimer > 0) {
          b.lockTimer = Math.max(0, b.lockTimer - dt);
          b.shieldMesh.visible = true;
          (b.shieldMesh.material as THREE.MeshBasicMaterial).opacity =
            b.lockTimer < 5 ? 0.12 + Math.sin(elapsed * 16) * 0.12 : 0.22;
        } else {
          b.shieldMesh.visible = false;
        }
      } else {
        // Rival shields cycle open/locked every ~24s
        b.lockTimer -= dt;
        if (b.lockTimer <= -18) {
          b.lockTimer = 10 + Math.random() * 6;
        }
        b.shieldMesh.visible = b.lockTimer > 0;

        // Rival Guard Patrol / Chase Carrying Thief
        if (b.guardMesh) {
          if (b.guardStunTimer > 0) {
            b.guardStunTimer -= dt;
            b.guardMesh.rotation.z = Math.PI / 2;
          } else {
            b.guardMesh.rotation.z = 0;
            const dPlayer = Math.hypot(playerPos.x - b.guardMesh.position.x, playerPos.z - b.guardMesh.position.z);
            const inBase = Math.abs(playerPos.x - b.cx) < 8.8 && Math.abs(playerPos.z - b.cz) < 9.2;
            if ((inBase || carrying) && dPlayer < 22) {
              const tx = playerPos.x - b.guardMesh.position.x;
              const tz = playerPos.z - b.guardMesh.position.z;
              const len = Math.max(0.01, Math.hypot(tx, tz));
              b.guardMesh.position.x += (tx / len) * 6.4 * dt;
              b.guardMesh.position.z += (tz / len) * 6.4 * dt;
              b.guardMesh.rotation.y = Math.atan2(tx, tz);
              if (dPlayer < 1.55) {
                if (carrying) {
                  dropCarrying('💥 Vakten slog till dig! Du tappade Brainroten!');
                } else {
                  setAlert('🚨 Akta vakten! Använd Slap Bat [F]!', 1.8);
                }
              }
            } else {
              b.guardAngle += dt * 1.15;
              const gx = b.cx + Math.cos(b.guardAngle) * 5.2;
              const gz = b.cz + Math.sin(b.guardAngle) * 5.2;
              b.guardMesh.position.x += (gx - b.guardMesh.position.x) * Math.min(1, dt * 3);
              b.guardMesh.position.z += (gz - b.guardMesh.position.z) * Math.min(1, dt * 3);
            }
          }
        }
      }
    }
  };

  const findPrompt = (playerPos: THREE.Vector3): StealHudPrompt | null => {
    // 1. Carrying -> Deposit at Player Base!
    if (carrying && Math.abs(playerPos.x - -17) < 7.8 && Math.abs(playerPos.z - 13) < 8.2) {
      return {
        actionKind: 'deposit-base',
        title: `Placera ${carrying.item.name} i Din Bas`,
        subtitle: 'Tryck [E] för att spara & börja tjäna $/s!',
        mathTier: carrying.item.mathTier,
        cost: 0
      };
    }

    // 2. Player Lock Pad
    const dLock = Math.hypot(playerPos.x - (-17 + 5.8), playerPos.z - 13);
    if (dLock < 3.0) {
      return {
        actionKind: 'lock-base',
        title: '🔒 Lås Bas (Lasersköld)',
        subtitle: `Tryck [E] för att aktivera ${60 + shieldLevel * 20}s lasersköld`,
        mathTier: 'easy',
        cost: 0
      };
    }

    // 3. Shop Stall
    const dShop = Math.hypot(playerPos.x - -8.5, playerPos.z - 27.5);
    if (dShop < 4.2) {
      return {
        actionKind: 'open-shop',
        title: '🛒 Steal Butik & Rebirth',
        subtitle: 'Tryck [E] för Speed Coil, Slap Bat & Rebirth',
        mathTier: 'easy',
        cost: 0
      };
    }

    // 4. Nearest Red Carpet Unit
    let bestCarpet: StealConveyorUnit | null = null;
    let bestCarpetD = 3.8;
    for (const u of conveyorUnits) {
      const d = Math.hypot(playerPos.x - u.xOffset, playerPos.z - u.z);
      if (d < bestCarpetD) {
        bestCarpetD = d;
        bestCarpet = u;
      }
    }
    if (bestCarpet) {
      return {
        actionKind: 'buy-carpet',
        title: `Köp ${bestCarpet.item.name} (${bestCarpet.item.tier.toUpperCase()})`,
        subtitle: `Pris: $${bestCarpet.item.cost.toLocaleString('sv-SE')} · Gångertabell: ${bestCarpet.item.mathTier.toUpperCase()}`,
        mathTier: bestCarpet.item.mathTier,
        cost: bestCarpet.item.cost,
        targetId: bestCarpet.id
      };
    }

    // 5. Nearest Rival Pedestal to Steal
    if (!carrying) {
      let bestIdx = -1;
      let bestD = 3.1;
      for (let i = 0; i < pedestals.length; i++) {
        const ped = pedestals[i];
        if (ped.baseIdx === 0 || !ped.item) continue;
        const d = Math.hypot(playerPos.x - ped.x, playerPos.z - ped.z);
        if (d < bestD) {
          bestD = d;
          bestIdx = i;
        }
      }
      if (bestIdx >= 0) {
        const ped = pedestals[bestIdx];
        const b = bases[ped.baseIdx];
        return {
          actionKind: 'steal-rival',
          title: b.lockTimer > 0 ? `🔒 ${b.name} är LÅST!` : `🦊 Stjäl ${ped.item!.name}!`,
          subtitle:
            b.lockTimer > 0
              ? `Vänta ${Math.ceil(b.lockTimer)}s tills skölden släcks`
              : `Tryck [E] & lös ${ped.item!.mathTier.toUpperCase()}-gångertabell!`,
          mathTier: ped.item!.mathTier,
          cost: 0,
          targetId: bestIdx
        };
      }
    }

    return null;
  };

  const attachCarrying = (item: StealCatalogItem, mutation: BrainrotMutation, traits: BrainrotTrait[]) => {
    if (carrying) hero.group.remove(carrying.mesh);
    const mesh = buildBeachCreature(item.tier, mutation, item.name, traits);
    mesh.scale.multiplyScalar(0.68);
    mesh.position.set(0, 2.35, -0.2);
    hero.group.add(mesh);
    carrying = { item, mutation, traits, mesh };
  };

  const tryInteract = (playerPos: THREE.Vector3): StealPendingQuiz | 'shop' | 'locked' | 'deposited' | 'no-money' | 'no-space' | null => {
    const p = findPrompt(playerPos);
    if (!p) return null;

    if (p.actionKind === 'open-shop') return 'shop';
    if (p.actionKind === 'lock-base') {
      bases[0].lockTimer = 60 + shieldLevel * 20;
      setAlert(`🔒 Lasersköld aktiverad i ${bases[0].lockTimer}s!`);
      return 'locked';
    }
    if (p.actionKind === 'deposit-base' && carrying) {
      const maxSlots = getMaxPlayerSlots();
      const freePed = pedestals.find((slot, idx) => slot.baseIdx === 0 && !slot.item && idx < maxSlots);
      if (!freePed) {
        setAlert('❌ Basen är full! Gör Rebirth i butiken för fler platser!');
        return 'no-space';
      }
      freePed.item = carrying.item;
      freePed.mutation = carrying.mutation;
      freePed.traits = carrying.traits;
      refreshPedestalVisual(freePed);
      hero.group.remove(carrying.mesh);
      setAlert(`✅ Sparade ${carrying.item.name} i din bas! (+$${carrying.item.incomePerSec}/s)`);
      carrying = null;
      persist();
      return 'deposited';
    }
    if (p.actionKind === 'buy-carpet' && p.targetId !== undefined) {
      const unit = conveyorUnits.find((u) => u.id === p.targetId);
      if (!unit) return null;
      if (cash < unit.item.cost) {
        setAlert(`💰 Behöver $${unit.item.cost.toLocaleString('sv-SE')}!`);
        return 'no-money';
      }
      const quiz: StealPendingQuiz = {
        actionKind: 'buy-carpet',
        item: unit.item,
        mutation: unit.mutation,
        traits: unit.traits,
        targetId: unit.id,
        mathTier: unit.item.mathTier
      };
      if (noMathMode) {
        completeQuizSuccess(quiz);
        return null;
      }
      return quiz;
    }
    if (p.actionKind === 'steal-rival' && p.targetId !== undefined) {
      const ped = pedestals[p.targetId];
      if (!ped || !ped.item) return null;
      const base = bases[ped.baseIdx];
      if (base.lockTimer > 0) {
        setAlert(`🔒 ${base.name} har lasersköld (${Math.ceil(base.lockTimer)}s kvar)!`);
        return null;
      }
      const quiz: StealPendingQuiz = {
        actionKind: 'steal-rival',
        item: ped.item,
        mutation: ped.mutation,
        traits: ped.traits,
        targetId: p.targetId,
        mathTier: ped.item.mathTier
      };
      if (noMathMode) {
        completeQuizSuccess(quiz);
        return null;
      }
      return quiz;
    }
    return null;
  };

  const completeQuizSuccess = (quiz: StealPendingQuiz): string => {
    if (quiz.actionKind === 'buy-carpet') {
      const idx = conveyorUnits.findIndex((u) => u.id === quiz.targetId);
      if (idx >= 0) {
        const u = conveyorUnits[idx];
        cash = Math.max(0, cash - u.item.cost);
        worldGroup.remove(u.mesh);
        conveyorUnits.splice(idx, 1);
      }
      const maxSlots = getMaxPlayerSlots();
      const freePed = pedestals.find((slot, i) => slot.baseIdx === 0 && !slot.item && i < maxSlots);
      if (freePed) {
        freePed.item = quiz.item;
        freePed.mutation = quiz.mutation;
        freePed.traits = quiz.traits;
        refreshPedestalVisual(freePed);
        persist();
        const msg = `🎉 Köpte ${quiz.item.name}!`;
        setAlert(msg);
        return msg;
      } else {
        attachCarrying(quiz.item, quiz.mutation, quiz.traits);
        const msg = `🎒 Bär ${quiz.item.name} — sälj/gör Rebirth vid din bas!`;
        setAlert(msg);
        return msg;
      }
    } else {
      const ped = pedestals[quiz.targetId];
      if (ped && ped.item) {
        attachCarrying(ped.item, ped.mutation, ped.traits);
        ped.item = null;
        ped.mutation = 'none';
        ped.traits = [];
        refreshPedestalVisual(ped);
      }
      const msg = `🚨 STULEN! Spring hem med ${quiz.item.name} till DIN BAS!`;
      setAlert(msg, 4.5);
      return msg;
    }
  };

  const trySlapBat = (playerPos: THREE.Vector3): string | null => {
    if (batCooldown > 0) return null;
    batCooldown = Math.max(0.9, 2.2 - batLevel * 0.35);
    const reach = 5.2 + batLevel * 1.1;
    let hit = 0;
    for (const b of bases) {
      if (b.guardMesh && Math.hypot(playerPos.x - b.guardMesh.position.x, playerPos.z - b.guardMesh.position.z) < reach) {
        b.guardStunTimer = 5 + batLevel * 2;
        hit++;
      }
    }
    const msg = hit > 0 ? `🏏 SLAP! Chockade ${hit} vakt!` : '🏏 Slap Bat svingad!';
    setAlert(msg, 1.8);
    return msg;
  };

  const buyUpgrade = (which: 'speed' | 'shield' | 'bat' | 'rebirth'): string => {
    if (which === 'speed') {
      const cost = 400 * Math.pow(3, speedLevel);
      if (cash < cost) return `Behöver $${cost.toLocaleString('sv-SE')}`;
      cash -= cost;
      speedLevel++;
      persist();
      return `⚡ Speed Coil Lv ${speedLevel}!`;
    }
    if (which === 'shield') {
      const cost = 650 * Math.pow(3, shieldLevel);
      if (cash < cost) return `Behöver $${cost.toLocaleString('sv-SE')}`;
      cash -= cost;
      shieldLevel++;
      persist();
      return `🛡️ Lasersköld Lv ${shieldLevel} (${60 + shieldLevel * 20}s)!`;
    }
    if (which === 'bat') {
      const cost = 550 * Math.pow(3, batLevel);
      if (cash < cost) return `Behöver $${cost.toLocaleString('sv-SE')}`;
      cash -= cost;
      batLevel++;
      persist();
      return `🏏 Mega Slap Bat Lv ${batLevel}!`;
    }
    const rebirthCost = 15000 * Math.pow(4, rebirths);
    if (cash < rebirthCost) return `Rebirth kostar $${rebirthCost.toLocaleString('sv-SE')}`;
    cash = 150;
    rebirths++;
    for (const ped of pedestals) {
      if (ped.baseIdx === 0) {
        ped.item = null;
        ped.mutation = 'none';
        ped.traits = [];
        refreshPedestalVisual(ped);
      }
    }
    pedestals[0].item = STEAL_BRAINROT_CATALOG[Math.min(rebirths, 4)];
    refreshPedestalVisual(pedestals[0]);
    persist();
    return `👑 REBIRTH ${rebirths}! (${rebirths + 1}× Inkomst & ${getMaxPlayerSlots()} piedestaler!)`;
  };

  const forceMutationAndTraits = (mutation: BrainrotMutation, traits: BrainrotTrait[]) => {
    for (const ped of pedestals) {
      if (ped.item) {
        ped.mutation = mutation;
        ped.traits = Array.from(new Set([...ped.traits, ...traits]));
        refreshPedestalVisual(ped);
      }
    }
    persist();
  };

  const spawnAhmadAbuseDrop = (mutation: BrainrotMutation = 'ahmad', traits: BrainrotTrait[] = ['ahmad', 'taco', 'crab']) => {
    const ahmadItems = STEAL_BRAINROT_CATALOG.filter((c) => c.isAhmadCustom);
    const chosen = ahmadItems[Math.floor(Math.random() * ahmadItems.length)] || STEAL_BRAINROT_CATALOG[11];
    spawnCarpetUnit(chosen, mutation, traits);
  };

  const getSnapshot = (playerPos: THREE.Vector3): StealStateSnapshot => {
    const mySlots = pedestals.filter((p) => p.baseIdx === 0 && p.item).length;
    return {
      cash: Math.floor(cash),
      incomePerSec: computeIncomePerSec(),
      rebirths,
      lockTimer: bases[0].lockTimer,
      speedLevel,
      shieldLevel,
      batLevel,
      carryingName: carrying?.item.name ?? null,
      carryingTier: carrying?.item.tier ?? null,
      occupiedSlots: mySlots,
      maxSlots: getMaxPlayerSlots(),
      prompt: findPrompt(playerPos),
      alertBanner
    };
  };

  const dispose = () => {
    persist();
    if (carrying) hero.group.remove(carrying.mesh);
    scene.remove(worldGroup);
    worldGroup.traverse((obj) => {
      if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
      const mat = (obj as THREE.Mesh).material;
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
      else if (mat) mat.dispose();
    });
  };

  return {
    update,
    tryInteract,
    trySlapBat,
    completeQuizSuccess,
    buyUpgrade,
    forceMutationAndTraits,
    spawnAhmadAbuseDrop,
    getSnapshot,
    getCash: () => cash,
    addCash: (delta: number) => {
      cash = Math.max(0, cash + delta);
      persist();
    },
    dispose
  };
}
