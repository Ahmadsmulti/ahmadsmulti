import React, { useEffect, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';
import {
  DIFFICULTY_SETTINGS,
  generateMathQuestion,
  generateScaledMathQuestion,
  playSfx,
  type DifficultyLevel,
  type GameMode,
  type MathGameSlug,
  type MathQuestion,
  type ScaledDifficultyTier
} from './mathQuestionEngine';
import type { GardenMutation } from './gardenCropModels';
export type { GardenMutation };
import {
  ADMIN_SONG_LABELS,
  isAdminAudioUnlocked,
  playSnapSound,
  setAdminSongMuted,
  startAdminSong,
  stopAdminSong,
  unlockAdminAudio,
  type AdminSongId
} from './adminAbuseAudio';
import { createHolidayAtmosphere3D, getSeasonalTheme } from './holidayTheme3d';
import {
  buildStealBrainrotWorld,
  STEAL_BRAINROT_CATALOG,
  type StealBrainrotWorldHandle,
  type StealPendingQuiz,
  type StealStateSnapshot
} from './stealBrainrot3d';
import {
  addCoins,
  getCoins,
  scopedStorageKey,
  setOwnerAllSeedsStock,
  setOwnerForceMutations,
  useMathEconomy
} from './avatarStore';
import type { AdminGameExecutor } from './AdminCommandModal';
import {
  initNewestGame3D,
  isNewest3DGame,
  type EggsShopHudState,
  type ResortHudState
} from './newestGames3d';
import {
  buildMoreGame,
  isMore3DGame,
  type MoreGameHudState
} from './moreGames3d';
import {
  getGameMaxSlots,
  getMyRoomSlot,
  getRoomPeers,
  joinGameRoom,
  leaveGameRoom,
  sendCoopStateSync,
  sendGardenPlotsSync,
  sendPlayerPose,
  setServerCode,
  useAuthSession,
  useMyRoomSlot,
  useOwnerAbuseEvent,
  useRoomMaxSlots,
  useRoomPeers
} from './multiplayerClient';
import {
  createThreeContext,
  addGradientSkyDome,
  addScenicHorizonRing,
  buildBonusStarPickup,
  makeNumberTexture,
  makeGrassTexture,
  makeStonePathTexture,
  makeRoadStripeTexture,
  makeCheckerBoardTexture,
  makeBuildingFacadeTexture,
  makeWaterTexture,
  makeSurfaceBumpTexture,
  buildRobloxAvatar,
  buildRunnerActor,
  buildGardenerActor,
  buildMinerActor,
  buildMageActor,
  buildSportsCar,
  buildTrafficCar,
  buildTsunamiWave,
  buildBeachCreature,
  buildShopStall,
  buildFarmPet,
  buildWaterPond,
  buildTreasureChest,
  buildAlienInvader,
  buildButterfly,
  buildPineTree,
  buildOakTree,
  buildPalmTree,
  buildCottageModel,
  buildStoneWell,
  buildWoodenBridge,
  buildGoblinMonster,
  buildStarfighter,
  buildGhostActor,
  buildPacHero,
  buildBirdModel,
  buildFlowerModel,
  animateThirdPersonHero,
  triggerHeroSnap,
  buildAbuseTacoMesh,
  buildAbuseCrabMesh,
  buildShockwaveRingMesh,
  buildSubwayTrain,
  buildHoverboardMesh,
  buildSubwayHurdle,
  buildCoinMagnetMesh,
  buildPoliceCar,
  buildCreeperModel,
  buildTetromino,
  buildArkanoidPaddle,
  buildPowerupCapsule,
  buildZoneArch,
  buildLuckyBlock,
  buildFlappyPipeSection,
  buildNetherPortal,
  buildBladeBall,
  buildSubwayGuard,
  buildSubwayOverheadSign,
  buildTrainRamp,
  buildSemiTruck,
  buildNitroBottle,
  buildRoadblockBarrier,
  createRemotePlayerTracker,
  disposeObjectResources,
  type ArticulatedHero,
  type BrainrotRarityTier,
  type BrainrotMutation,
  type BrainrotTrait
} from './threeHelpers';
import {
  makeTreeCollider,
  makeBoxCollider,
  resolveHorizontalCollisions,
  type WorldCollider
} from './collision3d';

export interface ThreeGameProps {
  slug: MathGameSlug;
  selectedTables: number[];
  difficulty: DifficultyLevel;
  gameMode?: GameMode;
  starterBoosts?: { extraLife: boolean; coinBoost: boolean };
  muted: boolean;
  isFullscreen?: boolean;
  onScoreChange: (score: number, lives: number, streak: number) => void;
  onGameOver: (finalScore: number, correctCount: number) => void;
  resetSignal: number;
  adminExecutorRef?: React.MutableRefObject<AdminGameExecutor | null>;
  cameraSensitivity?: number;
}

const _vec2 = new THREE.Vector2();
const _vec3 = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();
const _smoothLook = new THREE.Vector3();
const _groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

export function formatBigNumber(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return '0';
  if (n < 1000) return String(Math.round(n));
  const units = [
    { val: 1e15, suffix: 'Q' },
    { val: 1e12, suffix: 'T' },
    { val: 1e9, suffix: 'B' },
    { val: 1e6, suffix: 'M' },
    { val: 1e3, suffix: 'K' }
  ];
  for (const u of units) {
    if (n >= u.val) {
      const scaled = n / u.val;
      return `${scaled >= 100 ? Math.round(scaled) : scaled >= 10 ? scaled.toFixed(1) : scaled.toFixed(2)}${u.suffix}`;
    }
  }
  return String(Math.round(n));
}

export const INFINITE_WEALTH_THRESHOLD = 1_000_000_000_000;

export function formatMoneyDisplay(n: number, infiniteUnlocked?: boolean): string {
  if (infiniteUnlocked || n >= INFINITE_WEALTH_THRESHOLD) return '∞';
  return formatBigNumber(n);
}

export const GARDEN_MUTATION_INFO: Record<
  GardenMutation,
  { label: string; emoji: string; mult: number; badgeBg: string }
> = {
  none: { label: 'Normal', emoji: '', mult: 1, badgeBg: '#64748b' },
  wet: { label: 'Blöt', emoji: '💧', mult: 2, badgeBg: '#0284c7' },
  frozen: { label: 'Frusen', emoji: '❄️', mult: 5, badgeBg: '#06b6d4' },
  gold: { label: 'Guld', emoji: '✨', mult: 10, badgeBg: '#ca8a04' },
  shocked: { label: 'Elektrisk', emoji: '⚡', mult: 15, badgeBg: '#7c3aed' },
  rainbow: { label: 'Regnbåge', emoji: '🌈', mult: 50, badgeBg: '#db2777' },
  winter: { label: 'Snöfrost', emoji: '☃️', mult: 75, badgeBg: '#0284c7' },
  meteor: { label: 'Meteor', emoji: '☄️', mult: 100, badgeBg: '#b91c1c' },
  taco: { label: 'Taco-Välsignad', emoji: '🌮', mult: 120, badgeBg: '#d97706' },
  crabbed: { label: 'Krabb-Kaos', emoji: '🦀', mult: 150, badgeBg: '#dc2626' },
  cosmic: { label: 'Kosmisk', emoji: '🌌', mult: 250, badgeBg: '#4c1d95' },
  void: { label: 'Void-Mörker', emoji: '🕳️', mult: 350, badgeBg: '#312e81' },
  ahmad: { label: 'AHMAD-VÄLSIGNAD', emoji: '👑', mult: 500, badgeBg: '#a21caf' }
};

export interface GardenCropDef {
  id: string;
  name: string;
  emoji: string;
  hex: number;
  seedPrice: number;
  sellPrice: number;
  isTree?: boolean;
}

export const GARDEN_CROPS: GardenCropDef[] = [
  { id: 'carrot', name: 'Morot', emoji: '🥕', hex: 0xf97316, seedPrice: 5, sellPrice: 16 },
  { id: 'strawberry', name: 'Jordgubbe', emoji: '🍓', hex: 0xf43f5e, seedPrice: 10, sellPrice: 34 },
  { id: 'blueberry', name: 'Blåbär', emoji: '🫐', hex: 0x3b82f6, seedPrice: 50, sellPrice: 165 },
  { id: 'tomato', name: 'Tomat', emoji: '🍅', hex: 0xef4444, seedPrice: 250, sellPrice: 820 },
  { id: 'corn', name: 'Majs', emoji: '🌽', hex: 0xfacc15, seedPrice: 1500, sellPrice: 4900 },
  { id: 'bamboo', name: 'Bambu', emoji: '🎍', hex: 0x22c55e, seedPrice: 12000, sellPrice: 40000 },
  { id: 'coconut', name: 'Kokosnöt', emoji: '🥥', hex: 0x92400e, seedPrice: 100000, sellPrice: 340000, isTree: true },
  { id: 'dragonfruit', name: 'Drakfrukt', emoji: '🐉', hex: 0xec4899, seedPrice: 1500000, sellPrice: 5200000, isTree: true },
  { id: 'mango', name: 'Mango', emoji: '🥭', hex: 0xf59e0b, seedPrice: 25000000, sellPrice: 90000000, isTree: true },
  { id: 'grape', name: 'Magisk Druva', emoji: '🍇', hex: 0x9333ea, seedPrice: 500000000, sellPrice: 1850000000 },
  { id: 'mushroom', name: 'Glödsvamp', emoji: '🍄', hex: 0xa855f7, seedPrice: 15000000000, sellPrice: 58000000000 },
  { id: 'cacao', name: 'Kakaoträd', emoji: '🍫', hex: 0x78350f, seedPrice: 400000000000, sellPrice: 1600000000000, isTree: true },
  { id: 'beanstalk', name: 'Bönstjälk', emoji: '🌿', hex: 0x16a34a, seedPrice: 10000000000000, sellPrice: 42000000000000, isTree: true },
  { id: 'sugarapple', name: 'Guld-Sockeräpple', emoji: '🍏', hex: 0xfbbf24, seedPrice: 250000000000000, sellPrice: 1100000000000000, isTree: true },
  { id: 'starfruit', name: 'Stjärnfrukt', emoji: '🌟', hex: 0xfde047, seedPrice: 4000000000000000, sellPrice: 18000000000000000, isTree: true },
  { id: 'peach', name: 'Himmelsk Persika', emoji: '🍑', hex: 0xfb7185, seedPrice: 60000000000000000, sellPrice: 280000000000000000, isTree: true },
  { id: 'lotus', name: 'Galax-Lotus', emoji: '🪷', hex: 0xc084fc, seedPrice: 900000000000000000, sellPrice: 4500000000000000000 },
  { id: 'voidmelon', name: 'Tomrums-Melon', emoji: '🔮', hex: 0x38bdf8, seedPrice: 12000000000000000000, sellPrice: 65000000000000000000 },
  // 14 extra crops (sorted by seedPrice in shops while preserving indices 0..17 for existing saves)
  { id: 'watermelon', name: 'Vattenmelon', emoji: '🍉', hex: 0x16a34a, seedPrice: 650, sellPrice: 2200 },
  { id: 'pineapple', name: 'Ananas', emoji: '🍍', hex: 0xfacc15, seedPrice: 4500, sellPrice: 15500 },
  { id: 'pumpkin', name: 'Pumpa', emoji: '🎃', hex: 0xea580c, seedPrice: 35000, sellPrice: 120000 },
  { id: 'pepper', name: 'Eldpeppar', emoji: '🌶️', hex: 0xdc2626, seedPrice: 350000, sellPrice: 1250000 },
  { id: 'goldkiwi', name: 'Guld-Kiwi', emoji: '🥝', hex: 0x84cc16, seedPrice: 5500000, sellPrice: 20000000, isTree: true },
  { id: 'crystalpear', name: 'Kristallpäron', emoji: '🍐', hex: 0x67e8f9, seedPrice: 85000000, sellPrice: 320000000, isTree: true },
  { id: 'plasmaorange', name: 'Plasma-Apelsin', emoji: '🍊', hex: 0xfb923c, seedPrice: 3000000000, sellPrice: 12000000000, isTree: true },
  { id: 'neondragonfruit', name: 'Neon-Drakfrukt', emoji: '🏮', hex: 0xf43f5e, seedPrice: 75000000000, sellPrice: 300000000000, isTree: true },
  { id: 'obsidianplum', name: 'Obsidian-Plommon', emoji: '🟣', hex: 0x6b21a8, seedPrice: 1800000000000, sellPrice: 7600000000000, isTree: true },
  { id: 'auroraberry', name: 'Norrskensbär', emoji: '❄️', hex: 0x2dd4bf, seedPrice: 25000000000000, sellPrice: 112000000000000 },
  { id: 'chronoapple', name: 'Krono-Äpple', emoji: '⏳', hex: 0xfde047, seedPrice: 1500000000000000, sellPrice: 6800000000000000, isTree: true },
  { id: 'singularityfig', name: 'Singularitets-Fikon', emoji: '🌀', hex: 0x818cf8, seedPrice: 25000000000000000, sellPrice: 120000000000000000 },
  { id: 'eternitypeach', name: 'Evighets-Persika', emoji: '🌟', hex: 0xf472b6, seedPrice: 300000000000000000, sellPrice: 1600000000000000000, isTree: true },
  { id: 'omegastar', name: 'Omega Stjärnblomma', emoji: '💠', hex: 0x38bdf8, seedPrice: 5000000000000000000, sellPrice: 28000000000000000000 },
  // 4 Custom Ahmad Showcase Crops (indices 32..35)
  { id: 'ahmadapple', name: 'Ahmad Guld-Äpple', emoji: '👑🍏', hex: 0xfacc15, seedPrice: 750000, sellPrice: 3200000, isTree: true },
  { id: 'ahmadmelon', name: 'Ahmad Kristall-Melon', emoji: '👑🍉', hex: 0x38bdf8, seedPrice: 18000000, sellPrice: 75000000 },
  { id: 'ahmadbanana', name: 'Ahmad Kosmisk Banan', emoji: '👑🍌', hex: 0xfde047, seedPrice: 450000000, sellPrice: 2100000000 },
  { id: 'ahmadstar', name: 'Ahmad Stjärn-Träd', emoji: '👑🌟', hex: 0xec4899, seedPrice: 8000000000000, sellPrice: 42000000000000, isTree: true }
];

export type GardenPetKind =
  | 'chicken'
  | 'dog'
  | 'cow'
  | 'bee'
  | 'rabbit'
  | 'fox'
  | 'dragon'
  | 'unicorn'
  | 'phoenix'
  | 'quantumcat'
  | 'cosmicturtle';

export interface GardenPetDef {
  kind: GardenPetKind;
  name: string;
  emoji: string;
  price: number;
  role: string;
}

export const GARDEN_PET_DEFS: GardenPetDef[] = [
  {
    kind: 'chicken',
    name: 'Kyckling',
    emoji: '🐔',
    price: 45,
    role: 'Vattnar växande plantor automatiskt & kan ge Blöt/Guld-mutation!'
  },
  {
    kind: 'dog',
    name: 'Gårdshund',
    emoji: '🐶',
    price: 250,
    role: 'Gräver fram bonus-Trädgårdsguld (skalar med din gård!) & extra frön!'
  },
  {
    kind: 'cow',
    name: 'Mjölkko',
    emoji: '🐮',
    price: 2500,
    role: 'Ger gödning (+guld) och +40% högre säljpris på Marknaden!'
  },
  {
    kind: 'bee',
    name: 'Gyllene Bi',
    emoji: '🐝',
    price: 50000,
    role: 'Pollinerar snabbt till Guld/Regnbåge + ger +50% skördebonus!'
  },
  {
    kind: 'rabbit',
    name: 'Snabbkanin',
    emoji: '🐰',
    price: 400000,
    role: 'Skuttande snabbvattnare: vattnar 2× snabbare & ger +25% marknadspris!'
  },
  {
    kind: 'fox',
    name: 'Guld-Räv',
    emoji: '🦊',
    price: 5000000,
    role: 'Skattletare som hittar massiva mängder Trädgårdsguld & sällsynta frön!'
  },
  {
    kind: 'dragon',
    name: 'Trädgårdsdrake',
    emoji: '🐲',
    price: 250000000,
    role: 'Mytisk hjälpare! Mognar växter direkt & ger Meteor/Kosmisk mutation!'
  },
  {
    kind: 'unicorn',
    name: 'Enhörning',
    emoji: '🦄',
    price: 3000000000,
    role: 'Sprider Regnbåge/Elektrisk mutation, vattnar automatiskt & +100% säljpris!'
  },
  {
    kind: 'phoenix',
    name: 'Fenix',
    emoji: '🔥',
    price: 40000000000,
    role: 'Eldvingar mognar flera plantor omedelbart med Meteor-eld!'
  },
  {
    kind: 'quantumcat',
    name: 'Kvantkatt',
    emoji: '🐱',
    price: 350000000000,
    role: 'Teleporterar fram gigantiskt Trädgårdsguld & sällsynta toppfrön!'
  },
  {
    kind: 'cosmicturtle',
    name: 'Kosmisk Sköldpadda',
    emoji: '🐢',
    price: 2500000000000,
    role: 'Kosmisk aura ger +200% marknadspris & Kosmiska mutationer!'
  }
];

export type GardenUpgradeId =
  | 'boots'
  | 'pond'
  | 'can'
  | 'sprinkler'
  | 'totem'
  | 'duplicator'
  | 'greenhouse'
  | 'fertilizer'
  | 'quantumcan'
  | 'infinitycore';

export interface GardenCarpenterDef {
  id: GardenUpgradeId;
  name: string;
  price: number;
  desc: string;
}

export const GARDEN_CARPENTER_DEFS: GardenCarpenterDef[] = [
  { id: 'boots', name: 'Snabba Stövlar', price: 50, desc: 'Spring 35% snabbare i byn och mellan rutorna!' },
  { id: 'pond', name: 'Koidamm', price: 300, desc: 'Bygger en vacker Koidamm på torget & gör djur 25% snabbare!' },
  { id: 'can', name: 'Guldvattenkanna', price: 2000, desc: 'Varje vattning hoppar upp +2 växtsteg direkt!' },
  { id: 'sprinkler', name: 'Regnbågs-sprinkler', price: 50000, desc: 'Tripplar chansen för Guld (×10) & Regnbågs-mutationer (×50)!' },
  { id: 'totem', name: 'Väder-totem', price: 500000, desc: 'Aktiverar sällsynta Meteor- & Kosmiska väderhändelser (×250) oftare!' },
  { id: 'duplicator', name: 'Skördedubblare', price: 5000000, desc: 'Ger DUBBEL skörd (2× frukter/värde) varje gång du skördar en planta!' },
  { id: 'greenhouse', name: 'Kristall-Växthus', price: 25000000, desc: 'Dubblar (+100%) skördevärdet på varenda växt på gården!' },
  { id: 'fertilizer', name: 'Kvant-Gödsel', price: 500000000, desc: 'Tripplar hastigheten för djur och automatisk sprinkler!' },
  { id: 'quantumcan', name: 'Kvant-Vattenkanna', price: 15000000000, desc: 'Varje vattning mognar plantan direkt till 3/3 med mutationschans!' },
  { id: 'infinitycore', name: 'Oändlighets-Kärna', price: 500000000000, desc: 'Ger +400% skördevärde och gör vädereffekter extra kraftfulla!' }
];

export interface GardenPlotSave {
  plantIdx: number;
  stage: number;
  mutation: GardenMutation;
}

export interface GardenSaveState {
  gold: number;
  seeds: number[];
  basket: number[];
  basketValue: number;
  pets: GardenPetKind[];
  upgrades: Record<GardenUpgradeId, boolean>;
  plots: GardenPlotSave[];
  rebirths?: number;
  infiniteUnlocked?: boolean;
}

const GARDEN_STORAGE_KEY = 'garden_farm_v3';

function normalizeCropArray(arr: unknown, fallback: number[]): number[] {
  const out = Array.from({ length: GARDEN_CROPS.length }, (_, i) => fallback[i] ?? 0);
  if (Array.isArray(arr)) {
    for (let i = 0; i < Math.min(arr.length, out.length); i++) {
      out[i] = Math.max(0, Math.floor(Number(arr[i]) || 0));
    }
  }
  return out;
}

function normalizePlotArray(arr: unknown): GardenPlotSave[] {
  const validMuts = new Set<GardenMutation>([
    'none',
    'wet',
    'frozen',
    'gold',
    'shocked',
    'rainbow',
    'winter',
    'meteor',
    'taco',
    'crabbed',
    'cosmic',
    'void',
    'ahmad'
  ]);
  return Array.from({ length: 10 }, (_, i) => {
    const raw = Array.isArray(arr) ? (arr[i] as Partial<GardenPlotSave> | undefined) : undefined;
    const plantIdx =
      typeof raw?.plantIdx === 'number' && raw.plantIdx >= 0 && raw.plantIdx < GARDEN_CROPS.length
        ? Math.floor(raw.plantIdx)
        : -1;
    const stage = plantIdx >= 0 && typeof raw?.stage === 'number' ? Math.min(3, Math.max(1, Math.floor(raw.stage))) : 0;
    const mutation: GardenMutation =
      raw?.mutation && validMuts.has(raw.mutation) ? raw.mutation : 'none';
    return { plantIdx: stage > 0 ? plantIdx : -1, stage, mutation: stage > 0 ? mutation : 'none' };
  });
}

function getDefaultGardenSave(): GardenSaveState {
  return {
    gold: 15,
    seeds: normalizeCropArray(null, [2, 1]),
    basket: normalizeCropArray(null, []),
    basketValue: 0,
    pets: [],
    upgrades: {
      boots: false,
      pond: false,
      can: false,
      sprinkler: false,
      totem: false,
      duplicator: false,
      greenhouse: false,
      fertilizer: false,
      quantumcan: false,
      infinitycore: false
    },
    plots: normalizePlotArray(null),
    rebirths: 0,
    infiniteUnlocked: false
  };
}

export function loadGardenSave(): GardenSaveState {
  try {
    const raw = localStorage.getItem(scopedStorageKey(GARDEN_STORAGE_KEY));
    if (!raw) return getDefaultGardenSave();
    const parsed = JSON.parse(raw) as Partial<GardenSaveState>;
    const def = getDefaultGardenSave();
    const basket = normalizeCropArray(parsed.basket, def.basket);
    const fallbackVal = basket.reduce((s, c, idx) => s + c * (GARDEN_CROPS[idx]?.sellPrice ?? 16), 0);
    const goldVal = typeof parsed.gold === 'number' && parsed.gold >= 0 ? Math.floor(parsed.gold) : def.gold;
    return {
      gold: goldVal,
      seeds: normalizeCropArray(parsed.seeds, def.seeds),
      basket,
      basketValue:
        typeof parsed.basketValue === 'number' && parsed.basketValue >= 0
          ? Math.floor(parsed.basketValue)
          : fallbackVal,
      pets: Array.isArray(parsed.pets)
        ? parsed.pets.filter(
            (p): p is GardenPetKind =>
              p === 'chicken' ||
              p === 'dog' ||
              p === 'cow' ||
              p === 'bee' ||
              p === 'rabbit' ||
              p === 'fox' ||
              p === 'dragon' ||
              p === 'unicorn' ||
              p === 'phoenix' ||
              p === 'quantumcat' ||
              p === 'cosmicturtle'
          )
        : [],
      upgrades: {
        boots: Boolean(parsed.upgrades?.boots),
        pond: Boolean(parsed.upgrades?.pond),
        can: Boolean(parsed.upgrades?.can),
        sprinkler: Boolean(parsed.upgrades?.sprinkler),
        totem: Boolean(parsed.upgrades?.totem),
        duplicator: Boolean(parsed.upgrades?.duplicator),
        greenhouse: Boolean(parsed.upgrades?.greenhouse),
        fertilizer: Boolean(parsed.upgrades?.fertilizer),
        quantumcan: Boolean(parsed.upgrades?.quantumcan),
        infinitycore: Boolean(parsed.upgrades?.infinitycore)
      },
      plots: normalizePlotArray(parsed.plots),
      rebirths: typeof parsed.rebirths === 'number' && parsed.rebirths >= 0 ? Math.floor(parsed.rebirths) : 0,
      infiniteUnlocked: Boolean(parsed.infiniteUnlocked) || goldVal >= INFINITE_WEALTH_THRESHOLD
    };
  } catch {
    return getDefaultGardenSave();
  }
}

export function persistGardenSave(s: GardenSaveState): void {
  try {
    localStorage.setItem(scopedStorageKey(GARDEN_STORAGE_KEY), JSON.stringify(s));
  } catch {
    // Ignore quota errors
  }
}

type GardenMenuState =
  | null
  | { type: 'plot'; plotIdx: number }
  | { type: 'seed-shop' }
  | { type: 'pet-shop' }
  | { type: 'market' }
  | { type: 'carpenter' };

interface GardenMathChallenge {
  title: string;
  subtitle: string;
  question: MathQuestion;
  action: {
    kind: 'plant' | 'water' | 'harvest' | 'sell-market' | 'free-seed' | 'well-bonus';
    plotIdx?: number;
    plantIdx?: number;
  };
}

interface Spark3D {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
}

interface MinimapDot {
  x: number;
  z: number;
  color: string;
  size?: number;
}

interface MinimapState {
  range: number;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  dots: MinimapDot[];
}

function getSkyColorForSlug(slug: MathGameSlug): number {
  switch (slug) {
    case 'highway-3x3':
    case 'invaders-3x3':
    case 'pacman-3x3':
    case 'blockdrop-3x3':
      return 0x091124;
    case 'breaker-3x3':
      return 0x111827;
    case 'mage-3x3':
      return 0x1e1b4b;
    case 'blocky-3x3':
      return 0x0284c7;
    case 'snake-3x3':
      return 0x06382b;
    case 'tsunami-3x3':
      return 0x0369a1;
    case 'obby-3x3':
    case 'duck-3x3':
      return 0x0b1730;
    case 'speedescape-3x3':
    case 'spoinky-3x3':
      return 0x111834;
    case 'eggs-3x3':
    case 'pandaresort-3x3':
    case 'fishing-3x3':
      return 0x0b2924;
    case 'memory-3x3':
      return 0x1e1b4b;
    case 'tower-3x3':
      return 0x0f172a;
    case 'colorjump-3x3':
      return 0x111827;
    case 'steal-brainrot-3x3':
      return 0x0f172a;
    default:
      return 0x0284c7;
  }
}

function isWalkableMapGame(slug: MathGameSlug): boolean {
  return (
    slug === 'garden-3x3' ||
    slug === 'blocky-3x3' ||
    slug === 'mage-3x3' ||
    slug === 'pacman-3x3' ||
    slug === 'tsunami-3x3' ||
    slug === 'obby-3x3' ||
    slug === 'eggs-3x3' ||
    slug === 'pandaresort-3x3' ||
    slug === 'speedescape-3x3' ||
    slug === 'duck-3x3' ||
    slug === 'spoinky-3x3' ||
    slug === 'fishing-3x3' ||
    slug === 'tower-3x3' ||
    slug === 'colorjump-3x3' ||
    slug === 'steal-brainrot-3x3'
  );
}

export default function ThreeMathGames({
  slug,
  selectedTables,
  difficulty,
  gameMode = 'classic',
  starterBoosts,
  muted,
  isFullscreen = false,
  onScoreChange: onScoreChangeProp,
  onGameOver: onGameOverProp,
  resetSignal,
  adminExecutorRef,
  cameraSensitivity = 1
}: ThreeGameProps) {
  const {
    godMode,
    speedBoost,
    noMathMode,
    isOwner,
    ownerAllSeedsStock,
    ownerForceMutations
  } = useMathEconomy();
  const adminGodRef = useRef(godMode);
  adminGodRef.current = godMode;
  const adminSpeedRef = useRef(speedBoost);
  adminSpeedRef.current = speedBoost;
  const adminNoMathRef = useRef(noMathMode);
  adminNoMathRef.current = noMathMode;
  const isOwnerRef = useRef(isOwner);
  isOwnerRef.current = isOwner;
  const ownerAllSeedsRef = useRef(isOwner && ownerAllSeedsStock);
  ownerAllSeedsRef.current = Boolean(isOwner && ownerAllSeedsStock);
  const ownerForceMutationsRef = useRef(isOwner && ownerForceMutations);
  ownerForceMutationsRef.current = Boolean(isOwner && ownerForceMutations);
  const adminExecPropRef = useRef(adminExecutorRef);
  adminExecPropRef.current = adminExecutorRef;
  const cameraSensitivityRef = useRef(cameraSensitivity);
  cameraSensitivityRef.current = cameraSensitivity;
  const onScoreChangePropRef = useRef(onScoreChangeProp);
  onScoreChangePropRef.current = onScoreChangeProp;
  const onGameOverPropRef = useRef(onGameOverProp);
  onGameOverPropRef.current = onGameOverProp;

  const mountRef = useRef<HTMLDivElement>(null);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const tablesRef = useRef(selectedTables);
  tablesRef.current = selectedTables;
  const baseDiff = DIFFICULTY_SETTINGS[difficulty];
  const diffRef = useRef({
    ...baseDiff,
    speedMult: baseDiff.speedMult * (gameMode === 'turbo' ? 1.24 : 1),
    timeMult: baseDiff.timeMult * (gameMode === 'turbo' ? 0.85 : 1),
    coinMult:
      baseDiff.coinMult *
      (gameMode === 'turbo' ? 1.5 : 1) *
      (starterBoosts?.coinBoost ? 1.5 : 1)
  });
  diffRef.current = {
    ...baseDiff,
    speedMult: baseDiff.speedMult * (gameMode === 'turbo' ? 1.24 : 1),
    timeMult: baseDiff.timeMult * (gameMode === 'turbo' ? 0.85 : 1),
    coinMult:
      baseDiff.coinMult *
      (gameMode === 'turbo' ? 1.5 : 1) *
      (starterBoosts?.coinBoost ? 1.5 : 1)
  };
  const isPeacefulGame =
    slug === 'garden-3x3' ||
    slug === 'fishing-3x3' ||
    slug === 'pandaresort-3x3' ||
    slug === 'eggs-3x3' ||
    slug === 'memory-3x3';
  const practiceRef = useRef(gameMode === 'practice' || isPeacefulGame);
  practiceRef.current = gameMode === 'practice' || isPeacefulGame;
  const extraLifeRef = useRef(Boolean(starterBoosts?.extraLife));
  extraLifeRef.current = Boolean(starterBoosts?.extraLife);

  const choiceCount =
    slug === 'blocky-3x3'
      ? 9
      : slug === 'invaders-3x3' || slug === 'blockdrop-3x3' || slug === 'mage-3x3' || slug === 'spoinky-3x3'
        ? 4
        : 3;

  const [question, setQuestion] = useState<MathQuestion>(() =>
    generateMathQuestion(selectedTables, choiceCount)
  );
  const [feedback, setFeedback] = useState<{ text: string; ok: boolean } | null>(null);
  useEffect(() => {
    if (!feedback) return;
    const t = window.setTimeout(() => setFeedback(null), 2200);
    return () => window.clearTimeout(t);
  }, [feedback]);
  const [contextLost, setContextLost] = useState(false);
  const [timerHud, setTimerHud] = useState<{ left: number; max: number } | null>(null);

  // Interactive HUD helpers for 3rd-person map & shop games
  const [mageInput, setMageInput] = useState('');
  const [proximityHint, setProximityHint] = useState<string | null>(null);
  const [minimap, setMinimap] = useState<MinimapState | null>(null);
  const [pacOverheadCam, setPacOverheadCam] = useState(false);

  // 3x3 Garden In-Game Economy, Weather, Mutations, Menus, Working Pets & Action-Gated Math
  const [gardenSave, setGardenSave] = useState<GardenSaveState>(() => loadGardenSave());
  const gardenSaveRef = useRef<GardenSaveState>(gardenSave);
  const updateGardenSave = useCallback((updater: (prev: GardenSaveState) => GardenSaveState) => {
    const next = updater(gardenSaveRef.current);
    gardenSaveRef.current = next;
    persistGardenSave(next);
    setGardenSave(next);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('math-garden-updated', { detail: { skipCloudSync: false } }));
    }
  }, []);
  useEffect(() => {
    const syncExternalGarden = (ev: Event) => {
      const ce = ev as CustomEvent<{ skipCloudSync?: boolean }>;
      if (!ce?.detail?.skipCloudSync) return;
      const fresh = loadGardenSave();
      gardenSaveRef.current = fresh;
      setGardenSave(fresh);
    };
    window.addEventListener('math-garden-updated', syncExternalGarden);
    return () => window.removeEventListener('math-garden-updated', syncExternalGarden);
  }, []);
  const [gardenPlotsSnap, setGardenPlotsSnap] = useState<
    Array<{ plantIdx: number; stage: number; mutation: GardenMutation }>
  >(() => Array.from({ length: 10 }, () => ({ plantIdx: -1, stage: 0, mutation: 'none' })));
  const [gardenWeather, setGardenWeather] = useState<{
    id: 'sunny' | 'rain' | 'snow' | 'storm' | 'rainbow' | 'meteor' | 'cosmic';
    label: string;
    desc: string;
  }>({ id: 'sunny', label: '☀️ Soligt', desc: 'Vanligt trädgårdsväder' });
  const [gardenMenu, setGardenMenu] = useState<GardenMenuState>(null);
  const gardenMenuRef = useRef<GardenMenuState>(null);
  gardenMenuRef.current = gardenMenu;
  const [gardenMath, setGardenMath] = useState<GardenMathChallenge | null>(null);
  const gardenMathRef = useRef<GardenMathChallenge | null>(null);
  gardenMathRef.current = gardenMath;
  const [gardenInputVal, setGardenInputVal] = useState('');
  const [gardenRestockSec, setGardenRestockSec] = useState(45);
  const gardenRestockSecRef = useRef(gardenRestockSec);
  gardenRestockSecRef.current = gardenRestockSec;
  const [gardenSeedStock, setGardenSeedStock] = useState<number[]>(() =>
    ownerAllSeedsStock && isOwner
      ? GARDEN_CROPS.map(() => 9999)
      : GARDEN_CROPS.map((_, idx) => (idx <= 1 ? 99 : idx <= 5 ? 4 : idx <= 9 ? 2 : 1))
  );
  const gardenSeedStockRef = useRef<number[]>(gardenSeedStock);
  gardenSeedStockRef.current = gardenSeedStock;

  const gardenSlot = useMyRoomSlot('garden-3x3');
  const gardenPeers = useRoomPeers('garden-3x3');
  const myRoomSlot = useMyRoomSlot(slug);
  const roomMaxSlots = useRoomMaxSlots(slug);
  const activeAbuse = useOwnerAbuseEvent();
  const activeAbuseRef = useRef(activeAbuse);
  activeAbuseRef.current = activeAbuse;
  const lastAbuseIdRef = useRef<string | null>(null);
  const { username: authUsername } = useAuthSession();

  useEffect(() => {
    if (isOwner && ownerAllSeedsStock) {
      const allStock = GARDEN_CROPS.map(() => 9999);
      gardenSeedStockRef.current = allStock;
      setGardenSeedStock(allStock);
    }
  }, [isOwner, ownerAllSeedsStock]);

  // 3x3 Tsunami (Escape Tsunami for Brainrots) Currency, Base Pedestals & Action-Gated Menus
  const [tsunamiHud, setTsunamiHud] = useState<{
    coins: number;
    carrying: number;
    capacity: number;
    carryCoins: number;
    energy: number;
    maxEnergy: number;
    waveKind: string;
    waveAlert: boolean;
    safe: boolean;
    speedLv: number;
    bagLv: number;
    tankLv: number;
    jumpLv: number;
    baseSlots: number;
    pedestalsUsed: number;
    incomePerSec: number;
    baseMultLv: number;
    boostLeft: number;
    zoneName: string;
    distanceM: number;
    rebirths: number;
    discoveredCount: number;
    shieldCharges: number;
    hasJetpack: boolean;
    hasMagnet: boolean;
    infiniteUnlocked?: boolean;
  } | null>(null);
  const [tsunamiMenu, setTsunamiMenu] = useState<null | 'energy' | 'shop'>(null);
  const tsunamiMenuRef = useRef<null | 'energy' | 'shop'>(null);
  tsunamiMenuRef.current = tsunamiMenu;

  const [arcadeHud, setArcadeHud] = useState<{
    mult: number;
    combo: number;
    nitro: number;
    extra: string | null;
  } | null>(null);
  const [resortHud, setResortHud] = useState<ResortHudState | null>(null);
  const [eggsHud, setEggsHud] = useState<EggsShopHudState | null>(null);
  const [moreHud, setMoreHud] = useState<MoreGameHudState | null>(null);
  const [mageRealm, setMageRealm] = useState('Skogsriket');
  const [blockyPets, setBlockyPets] = useState(1);

  // Store Menus for Blocky Multiplication & Multiplication Mage
  const [blockyStoreOpen, setBlockyStoreOpen] = useState(false);
  const blockyStoreRef = useRef(false);
  blockyStoreRef.current = blockyStoreOpen;
  const [blockyStoreInfo, setBlockyStoreInfo] = useState({ pandas: 0, giraffes: 0, pickaxe: false, netherite: false });

  const [mageStoreOpen, setMageStoreOpen] = useState(false);
  const mageStoreRef = useRef(false);
  mageStoreRef.current = mageStoreOpen;
  const [mageStoreInfo, setMageStoreInfo] = useState({ hasWand: false, hasShield: false, hasBoots: false });

  // Steal a Brainrot 3D HUD & Rarity-Scaled Multiplication State
  const [stealHud, setStealHud] = useState<StealStateSnapshot | null>(null);
  const [stealShopOpen, setStealShopOpen] = useState(false);
  const stealShopRef = useRef(false);
  stealShopRef.current = stealShopOpen;
  const [stealQuiz, setStealQuiz] = useState<{
    pending: StealPendingQuiz;
    question: MathQuestion;
  } | null>(null);
  const stealQuizRef = useRef(stealQuiz);
  stealQuizRef.current = stealQuiz;
  const [activeAbuseSong, setActiveAbuseSong] = useState<AdminSongId>('none');
  const [audioUnlocked, setAudioUnlocked] = useState<boolean>(() => isAdminAudioUnlocked());
  const [snapBanner, setSnapBanner] = useState(false);
  const heroActorRef = useRef<ArticulatedHero | null>(null);
  const seasonalTheme = getSeasonalTheme();

  useEffect(() => {
    setAdminSongMuted(muted);
  }, [muted]);

  useEffect(() => {
    if (!activeAbuse || activeAbuse.expiresAt <= Date.now()) {
      stopAdminSong();
      setActiveAbuseSong('none');
      return;
    }
    const timer = window.setInterval(() => {
      setAudioUnlocked(isAdminAudioUnlocked());
    }, 600);
    return () => window.clearInterval(timer);
  }, [activeAbuse]);

  const [rebirthConfirm, setRebirthConfirm] = useState<{
    title: string;
    subtitle: string;
    loses: string[];
    gains: string[];
    onConfirm: () => void;
  } | null>(null);
  const rebirthConfirmRef = useRef(rebirthConfirm);
  rebirthConfirmRef.current = rebirthConfirm;

  const [wealthMilestone, setWealthMilestone] = useState<{
    title: string;
    subtitle: string;
    isInfinite: boolean;
  } | null>(null);
  const milestoneTimerRef = useRef<number | null>(null);
  const triggerMilestoneBanner = useCallback(
    (title: string, subtitle: string, isInfinite = false) => {
      setWealthMilestone({ title, subtitle, isInfinite });
      if (milestoneTimerRef.current) window.clearTimeout(milestoneTimerRef.current);
      milestoneTimerRef.current = window.setTimeout(() => setWealthMilestone(null), isInfinite ? 6000 : 3800);
    },
    []
  );
  const gardenTierRef = useRef<number>(
    gardenSave.gold >= INFINITE_WEALTH_THRESHOLD ? 5 : gardenSave.gold >= 1e9 ? 4 : gardenSave.gold >= 1e6 ? 3 : gardenSave.gold >= 1e5 ? 2 : gardenSave.gold >= 1e3 ? 1 : 0
  );
  useEffect(() => {
    if (slug !== 'garden-3x3') return;
    const g = gardenSave.gold;
    if (g < 100 && gardenTierRef.current > 0 && !gardenSave.infiniteUnlocked) {
      gardenTierRef.current = 0;
    }
    const tier = g >= INFINITE_WEALTH_THRESHOLD ? 5 : g >= 1e9 ? 4 : g >= 1e6 ? 3 : g >= 1e5 ? 2 : g >= 1e3 ? 1 : 0;
    if (tier > gardenTierRef.current) {
      gardenTierRef.current = tier;
      if (tier === 5) {
        if (!gardenSave.infiniteUnlocked) {
          addCoins(500);
          updateGardenSave((prev) => ({ ...prev, infiniteUnlocked: true }));
        }
        triggerMilestoneBanner('♾️ 1T PENGAR UPPNÅTT! (∞)', 'Alla frön, husdjur & uppgraderingar är nu GRATIS + 500 Avatar-mynt!', true);
      } else if (tier === 4) {
        triggerMilestoneBanner('💎 MILJARDÄR! (1B 🪙)', 'Du närmar dig 1T för oändliga pengar!');
      } else if (tier === 3) {
        triggerMilestoneBanner('👑 MILJONÄR! (1M 🪙)', 'Fantastiskt odlat! +1M milstolpe uppnådd!');
      } else if (tier === 2) {
        triggerMilestoneBanner('🌟 100K-KLUBBEN!', 'Din trädgård blomstrar stort!');
      } else if (tier === 1) {
        triggerMilestoneBanner('🌱 FÖRSTA 1 000 GULD!', 'Fortsätt så mot 1T (∞)!');
      }
    }
  }, [slug, gardenSave.gold, gardenSave.infiniteUnlocked, updateGardenSave, triggerMilestoneBanner]);

  const pacOverheadRef = useRef(false);
  pacOverheadRef.current = pacOverheadCam;

  const actionBridgeRef = useRef<{
    key: (k: string) => void;
    holdStart: (k: string) => void;
    holdEnd: (k: string) => void;
    clearKeys: () => void;
    answer: (val: number) => void;
    interact: () => void;
    shopBuy: (item: string) => void;
    gardenCompleteMath: (action: GardenMathChallenge['action']) => void;
    gardenSpawnPet: (kind: GardenPetKind) => void;
    gardenUnlockUpgrade: (id: GardenUpgradeId) => void;
    gardenWrongMath: (msg: string) => void;
    gardenTeleportHome: () => void;
    gardenRebirthReset: () => void;
  }>({
    key: () => {},
    holdStart: () => {},
    holdEnd: () => {},
    clearKeys: () => {},
    answer: () => {},
    interact: () => {},
    shopBuy: () => {},
    gardenCompleteMath: () => {},
    gardenSpawnPet: () => {},
    gardenUnlockUpgrade: () => {},
    gardenWrongMath: () => {},
    gardenTeleportHome: () => {},
    gardenRebirthReset: () => {}
  });

  const anyModalOpen = Boolean(
    gardenMath || gardenMenu || tsunamiMenu || blockyStoreOpen || mageStoreOpen || rebirthConfirm || stealShopOpen || stealQuiz
  );
  const anyModalOpenRef = useRef(false);
  anyModalOpenRef.current = anyModalOpen;
  useEffect(() => {
    if (anyModalOpen) {
      actionBridgeRef.current.clearKeys();
    }
  }, [anyModalOpen]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    const diff = diffRef.current;
    const onScoreChange = (s: number, l: number, st: number) => onScoreChangePropRef.current(s, l, st);
    const onGameOver = (fs: number, cc: number) => onGameOverPropRef.current(fs, cc);
    const isMultiplayerRoom = getGameMaxSlots(slug) > 1;
    heroActorRef.current = null;
    setContextLost(false);
    setFeedback(null);
    setProximityHint(null);
    setMinimap(null);
    setTimerHud(null);
    setTsunamiHud(null);
    setTsunamiMenu(null);
    setArcadeHud(null);
    setResortHud(null);
    setEggsHud(null);
    setMoreHud(null);
    setStealHud(null);
    setStealShopOpen(false);
    setStealQuiz(null);
    setGardenMenu(null);
    setGardenMath(null);
    setGardenInputVal('');
    setGardenRestockSec(45);
    const initStock =
      ownerAllSeedsRef.current
        ? GARDEN_CROPS.map(() => 9999)
        : GARDEN_CROPS.map((_, idx) => (idx <= 1 ? 99 : idx <= 5 ? 4 : idx <= 9 ? 2 : 1));
    gardenSeedStockRef.current = initStock;
    setGardenSeedStock(initStock);
    setGardenWeather({ id: 'sunny', label: '☀️ Soligt', desc: 'Vanligt väder · chans för ✨ Guld (×10)' });
    setMageRealm('Skogsriket');
    setBlockyPets(1);
    setBlockyStoreOpen(false);
    setBlockyStoreInfo({ pandas: 0, giraffes: 0, pickaxe: false, netherite: false });
    setMageStoreOpen(false);
    setMageStoreInfo({ hasWand: false, hasShield: false, hasBoots: false });

    const ctx3d = createThreeContext(mount, {
      skyColor: getSkyColorForSlug(slug),
      fogNear:
        slug === 'tsunami-3x3'
          ? 64
          : slug === 'runner-3x3' || slug === 'highway-3x3' || slug === 'snake-3x3'
            ? 48
            : slug === 'blocky-3x3' || slug === 'garden-3x3' || slug === 'mage-3x3'
              ? 42
              : 32,
      fogFar:
        slug === 'tsunami-3x3'
          ? 245
          : slug === 'runner-3x3' || slug === 'highway-3x3' || slug === 'snake-3x3'
            ? 195
            : slug === 'blocky-3x3' || slug === 'garden-3x3' || slug === 'mage-3x3' || slug === 'pacman-3x3'
              ? 160
              : 135,
      fov: slug === 'snake-3x3' ? 50 : 56
    });
    const { scene, camera, renderer, isSoftwareGl, maxAnisotropy } = ctx3d;

    const onLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onRestored = () => setContextLost(false);
    renderer.domElement.addEventListener('webglcontextlost', onLost);
    renderer.domElement.addEventListener('webglcontextrestored', onRestored);

    let frameId = 0;
    let disposed = false;
    let ended = false;
    let score = 0;
    let lives = extraLifeRef.current ? 4 : 3;
    let streak = 0;
    let correctCount = 0;
    let currentQ = generateMathQuestion(tablesRef.current, choiceCount);
    setQuestion(currentQ);
    onScoreChange(score, lives, streak);

    if (slug === 'garden-3x3') {
      const loaded = loadGardenSave();
      const totalSeeds = loaded.seeds.reduce((a, b) => a + b, 0);
      const totalBasket = loaded.basket.reduce((a, b) => a + b, 0);
      if (loaded.gold < 5 && totalSeeds === 0 && totalBasket === 0) {
        loaded.gold = 15;
        loaded.seeds[0] = 2;
      }
      gardenSaveRef.current = loaded;
      setGardenSave(loaded);
      persistGardenSave(loaded);
    }

    // Shared 3D spark particles pool with cached materials
    const sparks: Spark3D[] = [];
    const sparkGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
    const sparkMatCache = new Map<number, THREE.MeshStandardMaterial>();
    const spawnSparks3D = (pos: THREE.Vector3, colorHex: number, count = 14) => {
      let mat = sparkMatCache.get(colorHex);
      if (!mat) {
        mat = new THREE.MeshStandardMaterial({
          color: colorHex,
          emissive: colorHex,
          emissiveIntensity: 0.7,
          roughness: 0.3
        });
        sparkMatCache.set(colorHex, mat);
      }
      for (let i = 0; i < count; i++) {
        const m = new THREE.Mesh(sparkGeo, mat);
        m.position.copy(pos);
        scene.add(m);
        sparks.push({
          mesh: m,
          vx: (Math.random() - 0.5) * 8,
          vy: 2 + Math.random() * 6,
          vz: (Math.random() - 0.5) * 8,
          life: 0.55 + Math.random() * 0.25
        });
      }
    };

    const registerRight = (fxPos: THREE.Vector3, msgPrefix = 'Rätt!') => {
      streak += 1;
      correctCount += 1;
      const pts = Math.round((10 + Math.min(streak * 3, 30)) * diff.coinMult);
      const coinsEarned = Math.round((5 + Math.min(streak, 10)) * diff.coinMult);
      score += pts;
      addCoins(coinsEarned);
      playSfx('correct', mutedRef.current);
      spawnSparks3D(fxPos, 0x4ade80, 16);
      setFeedback({ text: `${msgPrefix} +${pts}p · +${coinsEarned} mynt!`, ok: true });
      currentQ = generateMathQuestion(tablesRef.current, choiceCount, { avoidAnswer: currentQ.answer });
      setQuestion(currentQ);
      onScoreChange(score, lives, streak);
      onQuestionSync();
    };

    const registerWrong = (fxPos: THREE.Vector3, custom = 'Fel!') => {
      if (adminGodRef.current) {
        spawnSparks3D(fxPos, 0x38bdf8, 12);
        setFeedback({ text: `🛡️ GOD MODE skyddade dig! (${custom})`, ok: true });
        return;
      }
      streak = 0;
      if (!practiceRef.current) {
        lives -= 1;
      }
      playSfx('wrong', mutedRef.current);
      spawnSparks3D(fxPos, 0xef4444, 14);
      setFeedback({ text: practiceRef.current ? `${custom} (Övningsläge)` : custom, ok: false });
      onScoreChange(score, Math.max(0, lives), streak);
      if (lives <= 0 && !practiceRef.current && !ended) {
        ended = true;
        onGameOver(score, correctCount);
      } else {
        currentQ = generateMathQuestion(tablesRef.current, choiceCount, { avoidAnswer: currentQ.answer });
        setQuestion(currentQ);
        onQuestionSync();
      }
    };

    const updateSignMesh = (
      mesh: THREE.Mesh,
      label: string,
      opts?: { bg?: string; fg?: string; border?: string; fontSize?: number }
    ) => {
      const mat = mesh.material as THREE.MeshStandardMaterial;
      if (mat.map) mat.map.dispose();
      mat.map = makeNumberTexture(label, { ...opts, anisotropy: maxAnisotropy });
      mat.needsUpdate = true;
    };

    let onQuestionSync: () => void = () => {};
    let onUpdate: (dt: number, elapsed: number) => void = () => {};
    let onKeyAction: (k: string) => void = () => {};
    let onAnswerInput: (val: number) => void = () => {};
    let onInteractAction: () => void = () => {};
    let onShopBuy: (item: string) => void = () => {};
    let onPointerDownScene: (ev: PointerEvent) => void = () => {};
    let onPointerMoveScene: (ev: PointerEvent) => void = () => {};
    let onGameAdmin: (cmd: string, arg?: number) => { ok: boolean; text: string } | null = () => null;
    let getPlayerPose: () => { x: number; y: number; z: number; yaw: number } = () => ({ x: 0, y: 0, z: 0, yaw: 0 });

    if (isMultiplayerRoom) {
      joinGameRoom(slug);
    }
    const remoteTracker = createRemotePlayerTracker(scene, maxAnisotropy);

    const heldKeys = new Set<string>();
    const raycaster = new THREE.Raycaster();

    const orbitState = {
      yaw: 0,
      pitch: 0.42,
      dist: slug === 'tsunami-3x3' ? 12.2 : slug === 'memory-3x3' ? 14.5 : 10.4,
      dragging: false,
      rightDrag: false,
      moved: false,
      startX: 0,
      startY: 0,
      lastX: 0,
      lastY: 0
    };
    const getOrbitYaw = () => orbitState.yaw;

    const getNDC = (ev: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      _vec2.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      _vec2.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    };

    // =========================================================================
    // 1. 3x3 GARDEN — GROW A GARDEN (5 -> TRILLIONS, WEATHER & MUTATIONS)
    // =========================================================================
    if (slug === 'garden-3x3') {
      camera.position.set(-15, 5.6, 17.5);
      _smoothLook.set(-15, 1.35, 11);
      camera.lookAt(_smoothLook);
      const gardenSkyDome = addGradientSkyDome(scene, {
        topColor: '#075985',
        midColor: '#0284c7',
        horizonColor: '#7dd3fc',
        sun: true,
        sunColor: '#facc15'
      });
      const meadowTex = makeGrassTexture(maxAnisotropy);
      meadowTex.repeat.set(10, 10);
      const grassBump = makeSurfaceBumpTexture('grain', 14, maxAnisotropy);
      const meadow = new THREE.Mesh(
        new THREE.PlaneGeometry(220, 220),
        new THREE.MeshStandardMaterial({ map: meadowTex, bumpMap: grassBump, bumpScale: 0.05, roughness: 0.92 })
      );
      meadow.rotation.x = -Math.PI / 2;
      meadow.receiveShadow = true;
      scene.add(meadow);
      addScenicHorizonRing(scene, {
        theme: 'nature',
        innerRadius: 48,
        outerRadius: 98,
        count: 52,
        includeClouds: true
      });

      // Cobblestone Cross Roads + Plaza Circle + Spurs to all 4 Garden Gates
      const stoneTex = makeStonePathTexture(maxAnisotropy);
      const stoneBump = makeSurfaceBumpTexture('stone', 8, maxAnisotropy);
      const pathMat = new THREE.MeshStandardMaterial({ map: stoneTex, bumpMap: stoneBump, bumpScale: 0.06, roughness: 0.85 });
      const roadNS = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 54), pathMat);
      roadNS.rotation.x = -Math.PI / 2;
      roadNS.position.y = 0.02;
      roadNS.receiveShadow = true;
      const roadEW = new THREE.Mesh(new THREE.PlaneGeometry(54, 3.2), pathMat);
      roadEW.rotation.x = -Math.PI / 2;
      roadEW.position.y = 0.025;
      roadEW.receiveShadow = true;
      const spurSouth = new THREE.Mesh(new THREE.PlaneGeometry(34, 2.4), pathMat);
      spurSouth.rotation.x = -Math.PI / 2;
      spurSouth.position.set(0, 0.022, 10.2);
      spurSouth.receiveShadow = true;
      const spurNorth = new THREE.Mesh(new THREE.PlaneGeometry(34, 2.4), pathMat);
      spurNorth.rotation.x = -Math.PI / 2;
      spurNorth.position.set(0, 0.022, -10.2);
      spurNorth.receiveShadow = true;
      const plaza = new THREE.Mesh(
        new THREE.CylinderGeometry(5.0, 5.2, 0.06, 24),
        new THREE.MeshStandardMaterial({ map: stoneTex, color: 0xe7e5e4, roughness: 0.85 })
      );
      plaza.position.set(0, 0.03, 0);
      plaza.receiveShadow = true;
      scene.add(roadNS, roadEW, spurSouth, spurNorth, plaza);

      // Flowing Animated Stream & Wooden Bridge on far East Side (clear of East gardens)
      const streamWaterTex = makeWaterTexture('#0369a1', '#7dd3fc', maxAnisotropy);
      streamWaterTex.repeat.set(1, 14);
      const stream = new THREE.Mesh(
        new THREE.PlaneGeometry(4.4, 130),
        new THREE.MeshPhysicalMaterial({ map: streamWaterTex, color: 0x0284c7, roughness: 0.12, metalness: 0.1, clearcoat: 0.9 })
      );
      stream.rotation.x = -Math.PI / 2;
      stream.position.set(24.5, 0.015, 0);
      scene.add(stream);

      // Warm Village Lantern Posts framing the Central Plaza
      const lanternPostMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.6, roughness: 0.35 });
      const lanternGlowMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 0.65 });
      [
        [-3.6, -3.6],
        [3.6, -3.6],
        [-3.6, 3.6],
        [3.6, 3.6]
      ].forEach(([lx, lz]) => {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.2, 8), lanternPostMat);
        post.position.set(lx, 1.1, lz);
        const orb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), lanternGlowMat);
        orb.position.set(lx, 2.3, lz);
        scene.add(post, orb);
      });

      const bridge = buildWoodenBridge(5.2, 3.0);
      bridge.rotation.y = Math.PI / 2;
      bridge.position.set(24.5, 0, 0);
      scene.add(bridge);

      // Cottage & Water Well Landmarks
      const gardenColliders: WorldCollider[] = [];
      const cottage = buildCottageModel();
      cottage.position.set(-23.5, 0, -23.5);
      cottage.rotation.y = Math.PI / 5;
      scene.add(cottage);
      gardenColliders.push(makeBoxCollider(-23.5, -23.5, 5.2, 5.2));

      // Stone Water Well (triggers a multiplication well quiz!)
      const well = buildStoneWell();
      well.position.set(0, 0, -6.2);
      scene.add(well);
      gardenColliders.push(makeTreeCollider(0, -6.2, 1.55));
      const wellHitBox = new THREE.Mesh(
        new THREE.CylinderGeometry(1.4, 1.4, 2.2, 12),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      wellHitBox.position.set(0, 1.1, -6.2);
      scene.add(wellHitBox);

      // Koidamm (Carpentry upgrade pond)
      const koiPond = buildWaterPond();
      koiPond.position.set(0, 0.02, -1.6);
      koiPond.visible = gardenSaveRef.current.upgrades.pond;
      scene.add(koiPond);

      // Rainbow Sprinkler centerpiece (Carpentry upgrade)
      const sprinklerMesh = new THREE.Group();
      const spBase = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42, 0.52, 0.35, 12),
        new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.7, roughness: 0.25 })
      );
      spBase.position.y = 0.175;
      const spGem = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.32, 0),
        new THREE.MeshStandardMaterial({ color: 0xf472b6, emissive: 0xec4899, emissiveIntensity: 0.85, roughness: 0.15 })
      );
      spGem.position.y = 0.72;
      sprinklerMesh.add(spBase, spGem);
      sprinklerMesh.position.set(0, 0, 2.4);
      sprinklerMesh.visible = gardenSaveRef.current.upgrades.sprinkler;
      scene.add(sprinklerMesh);

      // Natural Perimeter Fences (±32m) + Windmill + Farm Silo + Dense Oak & Pine Groves
      const windmillGroup = new THREE.Group();
      const wmTower = new THREE.Mesh(
        new THREE.CylinderGeometry(1.1, 1.8, 7.5, 10),
        new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.7 })
      );
      wmTower.position.y = 3.75;
      const wmRoof = new THREE.Mesh(
        new THREE.ConeGeometry(1.4, 2.0, 10),
        new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.5 })
      );
      wmRoof.position.y = 8.4;
      const windmillSails = new THREE.Group();
      windmillSails.position.set(0, 6.2, 1.25);
      for (let b = 0; b < 4; b++) {
        const blade = new THREE.Mesh(
          new THREE.BoxGeometry(0.45, 3.6, 0.08),
          new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.7 })
        );
        blade.position.set(0, 1.9, 0);
        const pivot = new THREE.Group();
        pivot.rotation.z = (b * Math.PI) / 2;
        pivot.add(blade);
        windmillSails.add(pivot);
      }
      windmillGroup.add(wmTower, wmRoof, windmillSails);
      windmillGroup.position.set(-28.5, 0, 10.5);
      windmillGroup.rotation.y = Math.PI / 3;
      scene.add(windmillGroup);

      const farmSilo = new THREE.Group();
      const siloBody = new THREE.Mesh(
        new THREE.CylinderGeometry(2.1, 2.1, 7.2, 14),
        new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.55 })
      );
      siloBody.position.y = 3.6;
      const siloDome = new THREE.Mesh(
        new THREE.SphereGeometry(2.1, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2),
        new THREE.MeshStandardMaterial({ color: 0xd1d5db, metalness: 0.65, roughness: 0.3 })
      );
      siloDome.position.y = 7.2;
      farmSilo.add(siloBody, siloDome);
      farmSilo.position.set(28.5, 0, -14.5);
      scene.add(farmSilo);

      const gardenStars: Array<{ mesh: THREE.Group; timer: number }> = [];
      for (const [sx, sz] of [
        [-20.5, 0],
        [24.5, 9.5],
        [24.5, -9.5],
        [0, 19.5],
        [0, -19.5],
        [-19.5, -20.5]
      ] as const) {
        const star = buildBonusStarPickup(0xfacc15);
        star.position.set(sx, 1.15, sz);
        scene.add(star);
        gardenStars.push({ mesh: star, timer: 0 });
      }

      const fenceMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.85 });
      for (let i = -32; i <= 32; i += 4) {
        [-32, 32].forEach((fz) => {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.0, 0.22), fenceMat);
          post.position.set(i, 0.5, fz);
          if (i < 32) {
            const rail = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.14, 0.12), fenceMat);
            rail.position.set(i + 2, 0.72, fz);
            scene.add(rail);
          }
          scene.add(post);
        });
        [-32, 32].forEach((fx) => {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.0, 0.22), fenceMat);
          post.position.set(fx, 0.5, i);
          if (i < 32) {
            const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 4.0), fenceMat);
            rail.position.set(fx, 0.72, i + 2);
            scene.add(rail);
          }
          scene.add(post);
        });
      }

      for (let t = 0; t < 38; t++) {
        const ang = (t / 38) * Math.PI * 2;
        const dist = 35.5 + (t % 3) * 4.5;
        const tree = t % 2 === 0 ? buildOakTree(1.0 + (t % 3) * 0.2) : buildPineTree(1.05 + (t % 3) * 0.25);
        const tx = Math.cos(ang) * dist;
        const tz = Math.sin(ang) * dist;
        tree.position.set(tx, 0, tz);
        scene.add(tree);
        gardenColliders.push(makeTreeCollider(tx, tz, 0.95));
      }

      // 3D Weather Drop Particles (Rain / Snow / Rainbow Sparks)
      const weatherDrops: THREE.Mesh[] = [];
      const dropGeo = new THREE.BoxGeometry(0.08, 0.55, 0.08);
      const dropMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc });
      for (let w = 0; w < 70; w++) {
        const drop = new THREE.Mesh(dropGeo, dropMat);
        drop.position.set((Math.random() - 0.5) * 48, 2 + Math.random() * 14, (Math.random() - 0.5) * 48);
        drop.visible = false;
        scene.add(drop);
        weatherDrops.push(drop);
      }

      // Dynamic Grow a Garden Weather Cycle
      const WEATHER_TYPES: Array<{
        id: 'sunny' | 'rain' | 'snow' | 'storm' | 'rainbow' | 'meteor' | 'cosmic';
        label: string;
        desc: string;
        sky: number;
        mut: GardenMutation;
      }> = [
        { id: 'sunny', label: '☀️ Soligt', desc: 'Vanligt väder · chans för ✨ Guld (×10)', sky: 0x0284c7, mut: 'gold' },
        { id: 'rain', label: '🌧️ Regnväder', desc: 'Växter får 💧 Blöt (×2 värde)!', sky: 0x475569, mut: 'wet' },
        { id: 'snow', label: '❄️ Snöstorm', desc: 'Växter kan bli ❄️ Frusna (×5 värde)!', sky: 0x64748b, mut: 'frozen' },
        { id: 'storm', label: '⚡ Åskstorm', desc: 'Blixtnedslag ger ⚡ Elektrisk (×15 värde)!', sky: 0x1e293b, mut: 'shocked' },
        { id: 'rainbow', label: '🌈 Regnbågsstorm', desc: 'Sällsynt! Chans för 🌈 Regnbåge (×50 värde)!', sky: 0x831843, mut: 'rainbow' },
        { id: 'meteor', label: '☄️ Meteorregn', desc: 'Episkt! Chans för ☄️ Meteor (×100 värde)!', sky: 0x7f1d1d, mut: 'meteor' },
        { id: 'cosmic', label: '🌌 Kosmisk Storm', desc: 'ULTRA! Chans för 🌌 Kosmisk (×250 värde)!', sky: 0x1e1b4b, mut: 'cosmic' }
      ];
      let weatherIdx = 0;
      let weatherTimer = 18;

      // =========================================================================
      // 4 FENCED CO-OP PLAYER GARDENS (Slot 0..3 around Central Shop Plaza)
      // =========================================================================
      const GARDEN_COMPOUNDS: Array<{
        slot: number;
        label: string;
        cx: number;
        cz: number;
        gateZ: number;
        spawnX: number;
        spawnZ: number;
        spawnYaw: number;
        colorHex: number;
        colorStr: string;
      }> = [
        { slot: 0, label: 'Trädgård 1', cx: -15, cz: 14.2, gateZ: 10.5, spawnX: -15, spawnZ: 8.8, spawnYaw: 0, colorHex: 0x22c55e, colorStr: '#22c55e' },
        { slot: 1, label: 'Trädgård 2', cx: 15, cz: 14.2, gateZ: 10.5, spawnX: 15, spawnZ: 8.8, spawnYaw: 0, colorHex: 0x38bdf8, colorStr: '#38bdf8' },
        { slot: 2, label: 'Trädgård 3', cx: -15, cz: -14.2, gateZ: -10.5, spawnX: -15, spawnZ: -8.8, spawnYaw: Math.PI, colorHex: 0xfacc15, colorStr: '#facc15' },
        { slot: 3, label: 'Trädgård 4', cx: 15, cz: -14.2, gateZ: -10.5, spawnX: 15, spawnZ: -8.8, spawnYaw: Math.PI, colorHex: 0xc084fc, colorStr: '#c084fc' }
      ];

      // 10 Raised 3D Garden Plots per compound (2 rows x 5 cols)
      const PLOT_OFFSETS: Array<[number, number]> = [
        [-4.8, -1.5], [-2.4, -1.5], [0, -1.5], [2.4, -1.5], [4.8, -1.5],
        [-4.8, 1.5], [-2.4, 1.5], [0, 1.5], [2.4, 1.5], [4.8, 1.5]
      ];

      const makeGardenSignTex = (title: string, subtitle: string, borderHex: string) => {
        const canvas = document.createElement('canvas');
        canvas.width = 512;
        canvas.height = 128;
        const ctx = canvas.getContext('2d')!;
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(0, 0, 512, 128);
        ctx.lineWidth = 8;
        ctx.strokeStyle = borderHex;
        ctx.strokeRect(4, 4, 504, 120);
        ctx.fillStyle = '#facc15';
        ctx.font = '900 32px Montserrat, Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(title, 256, 42);
        ctx.fillStyle = '#ffffff';
        ctx.font = '800 30px Montserrat, Arial, sans-serif';
        ctx.fillText(subtitle.slice(0, 22), 256, 88);
        const tex = new THREE.CanvasTexture(canvas);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = maxAnisotropy;
        tex.needsUpdate = true;
        return tex;
      };

      const bedMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85 });
      const rimMat = new THREE.MeshStandardMaterial({ color: 0xa16207, roughness: 0.75 });
      const compoundWoodMat = new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.85 });

      const peerBedsBySlot: Array<{
        signMesh: THREE.Mesh;
        lastSignText: string;
        lastSig: string;
        beds: Array<{
          rim: THREE.Mesh;
          soil: THREE.Mesh;
          model: THREE.Group | null;
          x: number;
          z: number;
        }>;
      }> = [];

      GARDEN_COMPOUNDS.forEach((comp) => {
        const accentMat = new THREE.MeshStandardMaterial({ color: comp.colorHex, roughness: 0.45 });
        const hw = 6.3;
        const hd = 3.7;
        const backZ = comp.cz + (comp.gateZ < comp.cz ? hd : -hd);
        const frontZ = comp.gateZ;

        // Back fence
        const backRail = new THREE.Mesh(new THREE.BoxGeometry(hw * 2, 0.14, 0.14), compoundWoodMat);
        backRail.position.set(comp.cx, 0.65, backZ);
        scene.add(backRail);
        for (let px = -hw; px <= hw; px += 3.15) {
          const p = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.95, 0.2), compoundWoodMat);
          p.position.set(comp.cx + px, 0.47, backZ);
          scene.add(p);
        }

        // Side fences
        [-hw, hw].forEach((sx) => {
          const sRail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, hd * 2), compoundWoodMat);
          sRail.position.set(comp.cx + sx, 0.65, comp.cz);
          scene.add(sRail);
          const cap = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.15, 0.32), accentMat);
          cap.position.set(comp.cx + sx, 0.58, frontZ);
          scene.add(cap);
        });

        // Front fence with 3.2m center gate opening
        const segW = hw - 1.6;
        [-1, 1].forEach((dir) => {
          const fRail = new THREE.Mesh(new THREE.BoxGeometry(segW, 0.14, 0.14), compoundWoodMat);
          fRail.position.set(comp.cx + dir * (1.6 + segW / 2), 0.65, frontZ);
          scene.add(fRail);
        });

        // Colored Gate Archway + Dynamic Owner Signboard facing the Plaza
        [-1.7, 1.7].forEach((gx) => {
          const archPost = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.0, 0.28), accentMat);
          archPost.position.set(comp.cx + gx, 1.5, frontZ);
          scene.add(archPost);
        });
        const lintel = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.24, 0.26), compoundWoodMat);
        lintel.position.set(comp.cx, 2.95, frontZ);
        scene.add(lintel);

        const signMat = new THREE.MeshStandardMaterial({
          map: makeGardenSignTex(`🏡 ${comp.label}`, 'Ledig plats', comp.colorStr),
          roughness: 0.4
        });
        const signMesh = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.95, 0.14), signMat);
        signMesh.position.set(comp.cx, 3.45, frontZ);
        if (comp.gateZ > comp.cz) {
          signMesh.rotation.y = Math.PI;
        }
        scene.add(signMesh);

        // 10 Decorative Peer Beds (hidden for the slot currently owned by local player)
        const beds = PLOT_OFFSETS.map(([ox, oz]) => {
          const bx = comp.cx + ox;
          const bz = comp.cz + oz;
          const rim = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.3, 2.2), rimMat);
          rim.position.set(bx, 0.15, bz);
          const soil = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.35, 1.88), bedMat);
          soil.position.set(bx, 0.18, bz);
          soil.userData.peerCompoundSlot = comp.slot;
          soil.receiveShadow = true;
          scene.add(rim, soil);
          return { rim, soil, model: null as THREE.Group | null, x: bx, z: bz };
        });

        peerBedsBySlot.push({
          signMesh,
          lastSignText: '',
          lastSig: '',
          beds
        });
      });

      let assignedSlot = getMyRoomSlot(slug);
      let hasMovedManually = false;

      const plotStates: Array<{
        x: number;
        z: number;
        plantIdx: number;
        stage: number;
        mutation: GardenMutation;
        model: THREE.Group | null;
        rim: THREE.Mesh;
        soil: THREE.Mesh;
        ring: THREE.Mesh;
      }> = [];

      const initCompound = GARDEN_COMPOUNDS[assignedSlot] ?? GARDEN_COMPOUNDS[0];
      PLOT_OFFSETS.forEach(([ox, oz], idx) => {
        const px = initCompound.cx + ox;
        const pz = initCompound.cz + oz;
        const rim = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.3, 2.2), rimMat);
        rim.position.set(px, 0.15, pz);
        const soil = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.35, 1.88), bedMat);
        soil.position.set(px, 0.18, pz);
        soil.userData.plotIndex = idx;
        soil.receiveShadow = true;
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(1.3, 1.48, 24),
          new THREE.MeshBasicMaterial({ color: 0x4ade80, side: THREE.DoubleSide })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(px, 0.05, pz);
        ring.visible = false;
        scene.add(rim, soil, ring);
        const savedPlot = gardenSaveRef.current.plots[idx];
        plotStates.push({
          x: px,
          z: pz,
          plantIdx: savedPlot?.plantIdx ?? -1,
          stage: savedPlot?.stage ?? 0,
          mutation: savedPlot?.mutation ?? 'none',
          model: null,
          rim,
          soil,
          ring
        });
      });

      const syncPlotsSnap = () => {
        setGardenPlotsSnap(plotStates.map((p) => ({ plantIdx: p.plantIdx, stage: p.stage, mutation: p.mutation })));
      };
      const syncPlotsToSave = () => {
        const compact = plotStates.map((p) => ({ plantIdx: p.plantIdx, stage: p.stage, mutation: p.mutation }));
        updateGardenSave((prev) => ({
          ...prev,
          plots: compact
        }));
        sendGardenPlotsSync(compact);
      };
      syncPlotsSnap();

      // 4 Village Shop Stalls around the Central Plaza (clear of all 4 Gardens)
      const shopZones: Array<{
        menu: Exclude<GardenMenuState, null | { type: 'plot'; plotIdx: number }>;
        label: string;
        x: number;
        z: number;
        walkX: number;
        walkZ: number;
        color: string;
      }> = [
        { menu: { type: 'seed-shop' }, label: 'Fröbutik', x: -7.2, z: 0, walkX: -5.0, walkZ: 0, color: '#65a30d' },
        { menu: { type: 'pet-shop' }, label: 'Husdjursbutik', x: 5.5, z: -5.5, walkX: 3.8, walkZ: -3.8, color: '#f59e0b' },
        { menu: { type: 'market' }, label: 'Skördemarknad', x: 7.2, z: 0, walkX: 5.0, walkZ: 0, color: '#dc2626' },
        { menu: { type: 'carpenter' }, label: 'Snickarbod', x: -5.5, z: -5.5, walkX: -3.8, walkZ: -3.8, color: '#2563eb' }
      ];

      const shopHitMeshes: THREE.Mesh[] = [];
      const addShopStallWithHit = (
        banner: string,
        awning: number,
        signBg: string,
        x: number,
        z: number,
        walkX: number,
        walkZ: number,
        rotY: number,
        shopType: 'seed-shop' | 'pet-shop' | 'market' | 'carpenter'
      ) => {
        const stall = buildShopStall(banner, awning, signBg, maxAnisotropy);
        stall.position.set(x, 0, z);
        stall.rotation.y = rotY;
        scene.add(stall);
        gardenColliders.push(makeBoxCollider(x, z, 3.2, 2.4));
        const hitBox = new THREE.Mesh(
          new THREE.BoxGeometry(3.8, 3.6, 2.8),
          new THREE.MeshBasicMaterial({ visible: false })
        );
        hitBox.position.set(x, 1.8, z);
        hitBox.rotation.y = rotY;
        hitBox.userData.shopType = shopType;
        hitBox.userData.shopX = x;
        hitBox.userData.shopZ = z;
        hitBox.userData.walkX = walkX;
        hitBox.userData.walkZ = walkZ;
        scene.add(hitBox);
        shopHitMeshes.push(hitBox);
      };

      addShopStallWithHit('FRÖBUTIK', 0x65a30d, '#14532d', -7.2, 0, -5.0, 0, Math.PI / 2, 'seed-shop');
      addShopStallWithHit('DJURBUTIK', 0xf59e0b, '#78350f', 5.5, -5.5, 3.8, -3.8, -Math.PI * 0.75, 'pet-shop');
      addShopStallWithHit('MARKNAD', 0xdc2626, '#7f1d1d', 7.2, 0, 5.0, 0, -Math.PI / 2, 'market');
      addShopStallWithHit('SNICKARE', 0x2563eb, '#1e3a8a', -5.5, -5.5, -3.8, -3.8, Math.PI * 0.75, 'carpenter');

      // Hero Gardener spawns at the gate of their assigned Garden Compound!
      const gardener = buildGardenerActor();
      gardener.group.position.set(initCompound.spawnX, 0, initCompound.spawnZ);
      gardener.group.rotation.y = initCompound.spawnYaw;
      camera.position.set(initCompound.spawnX, 5.6, initCompound.spawnZ + 9.4);
      _smoothLook.set(initCompound.spawnX, 1.35, initCompound.spawnZ);
      camera.lookAt(_smoothLook);
      scene.add(gardener.group);

      const butterflies = [0xf472b6, 0xfacc15, 0x38bdf8].map((col, bi) => {
        const bf = buildButterfly(col);
        bf.position.set(-4 + bi * 4, 2.1, -2 + bi * 2);
        scene.add(bf);
        return bf;
      });

      // Active Working 3D Pets!
      interface ActiveGardenPet {
        kind: GardenPetKind;
        mesh: THREE.Group;
        x: number;
        z: number;
        targetX: number;
        targetZ: number;
        targetPlotIdx: number;
        workTimer: number;
        phase: number;
      }
      const activePets: ActiveGardenPet[] = [];

      const spawnPetVisual = (kind: GardenPetKind) => {
        const mesh = buildFarmPet(kind);
        const curComp = GARDEN_COMPOUNDS[assignedSlot] ?? GARDEN_COMPOUNDS[0];
        const startX = curComp.cx - 2.5 + (activePets.length % 5) * 1.3;
        const startZ = curComp.cz - 1.5 + Math.floor(activePets.length / 5) * 1.4;
        mesh.position.set(startX, 0, startZ);
        scene.add(mesh);
        activePets.push({
          kind,
          mesh,
          x: startX,
          z: startZ,
          targetX: startX + 2,
          targetZ: startZ + 1,
          targetPlotIdx: -1,
          workTimer: 4.5 + activePets.length * 1.5,
          phase: activePets.length * 1.7
        });
      };

      gardenSaveRef.current.pets.forEach((pKind) => spawnPetVisual(pKind));

      const refreshCompoundVisuals = () => {
        const peers = getRoomPeers(slug);
        const myName = authUsername || 'Du';
        GARDEN_COMPOUNDS.forEach((comp, s) => {
          const holder = peerBedsBySlot[s];
          if (!holder) return;
          const isMine = s === assignedSlot;
          const occupant = isMine ? null : peers.find((p) => p.slot === s) ?? null;

          const signSubtitle = isMine
            ? `${myName} (Din!)`
            : occupant
              ? occupant.username
              : 'Ledig plats';
          const signKey = `${comp.label}|${signSubtitle}`;
          if (holder.lastSignText !== signKey) {
            holder.lastSignText = signKey;
            const mat = holder.signMesh.material as THREE.MeshStandardMaterial;
            if (mat.map) mat.map.dispose();
            mat.map = makeGardenSignTex(`🏡 ${comp.label}`, signSubtitle, comp.colorStr);
            mat.needsUpdate = true;
          }

          const sig = isMine
            ? 'mine'
            : occupant && Array.isArray(occupant.gardenPlots)
              ? JSON.stringify(occupant.gardenPlots.slice(0, 10))
              : 'empty';

          if (holder.lastSig !== sig) {
            holder.lastSig = sig;
            holder.beds.forEach((b, bi) => {
              b.rim.visible = !isMine;
              b.soil.visible = !isMine;
              if (b.model) {
                scene.remove(b.model);
                disposeObjectResources(b.model);
                b.model = null;
              }
              if (!isMine && occupant && Array.isArray(occupant.gardenPlots)) {
                const gp = occupant.gardenPlots[bi];
                if (gp && gp.stage > 0 && gp.plantIdx >= 0) {
                  const crop = GARDEN_CROPS[gp.plantIdx] ?? GARDEN_CROPS[0];
                  const plant = buildFlowerModel(
                    crop.hex,
                    gp.stage,
                    Boolean(crop.isTree),
                    (gp.mutation || 'none') as GardenMutation,
                    crop.id
                  );
                  plant.position.set(b.x, 0.34, b.z);
                  scene.add(plant);
                  b.model = plant;
                }
              }
            });
          }
        });
      };

      const relocateMyGardenToSlot = (nextSlot: number) => {
        const clamped = Math.max(0, Math.min(3, nextSlot));
        const prevComp = GARDEN_COMPOUNDS[assignedSlot] ?? GARDEN_COMPOUNDS[0];
        assignedSlot = clamped;
        const nextComp = GARDEN_COMPOUNDS[assignedSlot] ?? GARDEN_COMPOUNDS[0];

        PLOT_OFFSETS.forEach(([ox, oz], idx) => {
          const st = plotStates[idx];
          if (!st) return;
          st.x = nextComp.cx + ox;
          st.z = nextComp.cz + oz;
          st.rim.position.set(st.x, 0.15, st.z);
          st.soil.position.set(st.x, 0.18, st.z);
          st.ring.position.set(st.x, 0.05, st.z);
          if (st.model) st.model.position.set(st.x, 0.34, st.z);
        });

        activePets.forEach((pet, pi) => {
          pet.x = nextComp.cx - 2.5 + (pi % 5) * 1.3;
          pet.z = nextComp.cz - 1.5 + Math.floor(pi / 5) * 1.4;
          pet.targetX = pet.x + 1.5;
          pet.targetZ = pet.z + 1.0;
          pet.targetPlotIdx = -1;
          pet.mesh.position.set(pet.x, 0, pet.z);
        });

        const nearOldSpawn =
          Math.hypot(gardener.group.position.x - prevComp.spawnX, gardener.group.position.z - prevComp.spawnZ) < 6;
        if (!hasMovedManually || nearOldSpawn) {
          gardener.group.position.set(nextComp.spawnX, 0, nextComp.spawnZ);
          gardener.group.rotation.y = nextComp.spawnYaw;
          walkTarget = null;
          pendingGardenAction = null;
        }
        setFeedback({
          text: `🏡 Du tilldelades ${nextComp.label}! Odla ihop med vänner på torget.`,
          ok: true
        });
        refreshCompoundVisuals();
        sendGardenPlotsSync(plotStates.map((p) => ({ plantIdx: p.plantIdx, stage: p.stage, mutation: p.mutation })));
      };

      const rebuildPlotVisual = (idx: number, saveToDisk = true) => {
        const st = plotStates[idx];
        if (!st) return;
        if (st.model) {
          scene.remove(st.model);
          st.model.traverse((obj) => {
            const mesh = obj as THREE.Mesh;
            if (mesh.geometry) mesh.geometry.dispose();
            if (Array.isArray(mesh.material)) mesh.material.forEach((m) => m.dispose());
            else if (mesh.material) mesh.material.dispose();
          });
          st.model = null;
        }
        if (st.stage > 0 && st.plantIdx >= 0) {
          const crop = GARDEN_CROPS[st.plantIdx] ?? GARDEN_CROPS[0];
          const newModel = buildFlowerModel(crop.hex, st.stage, Boolean(crop.isTree), st.mutation, crop.id);
          newModel.position.set(st.x, 0.34, st.z);
          scene.add(newModel);
          st.model = newModel;
        }
        syncPlotsSnap();
        if (saveToDisk) syncPlotsToSave();
      };

      plotStates.forEach((st, idx) => {
        if (st.stage > 0 && st.plantIdx >= 0) rebuildPlotVisual(idx, false);
      });
      refreshCompoundVisuals();

      const rollPlotMutation = (cur: GardenMutation, forceWeatherBias?: GardenMutation): GardenMutation => {
        if (ownerForceMutationsRef.current) {
          const rOwner = Math.random();
          return rOwner < 0.5 ? 'cosmic' : 'rainbow';
        }
        const hasSprinkler = gardenSaveRef.current.upgrades.sprinkler;
        const hasTotem = gardenSaveRef.current.upgrades.totem;
        const mult = (hasSprinkler ? 3.0 : 1.0) * (hasTotem ? 2.0 : 1.0);
        const r = Math.random();
        if (forceWeatherBias === 'cosmic' && r < 0.28 * mult) return 'cosmic';
        if (forceWeatherBias === 'meteor' && r < 0.34 * mult) return 'meteor';
        if (forceWeatherBias === 'rainbow' && r < 0.35 * mult) return 'rainbow';
        if (forceWeatherBias === 'shocked' && r < 0.4 * mult) return 'shocked';
        if (forceWeatherBias === 'frozen' && r < 0.45 * mult) return 'frozen';
        if (forceWeatherBias === 'wet' && cur === 'none' && r < 0.65) return 'wet';
        if (hasTotem && r < 0.015 * mult) return 'cosmic';
        if (hasTotem && r < 0.045 * mult && GARDEN_MUTATION_INFO[cur].mult < 100) return 'meteor';
        if (r < 0.03 * mult && GARDEN_MUTATION_INFO[cur].mult < 50) return 'rainbow';
        if (r < 0.12 * mult && GARDEN_MUTATION_INFO[cur].mult < 10) return 'gold';
        if (cur === 'none' && r < 0.28) return 'wet';
        return cur;
      };

      const getEconomyScale = (): number => {
        const cur = gardenSaveRef.current;
        const bestOwnedSeed = cur.seeds.reduce((mx, cnt, idx) => (cnt > 0 ? Math.max(mx, GARDEN_CROPS[idx].seedPrice) : mx), 5);
        return Math.max(5, Math.floor(Math.max(cur.gold * 0.03, bestOwnedSeed * 0.45)));
      };

      const completeGardenMathAction = (action: GardenMathChallenge['action']) => {
        if (ended) return;
        streak += 1;
        correctCount += 1;
        playSfx('correct', mutedRef.current);

        if (action.kind === 'plant' && typeof action.plotIdx === 'number' && typeof action.plantIdx === 'number') {
          const st = plotStates[action.plotIdx];
          const pIdx = action.plantIdx;
          if (st && st.stage === 0 && (gardenSaveRef.current.seeds[pIdx] ?? 0) > 0) {
            updateGardenSave((prev) => {
              const nextSeeds = [...prev.seeds];
              nextSeeds[pIdx] = Math.max(0, (nextSeeds[pIdx] ?? 0) - 1);
              return { ...prev, seeds: nextSeeds };
            });
            st.plantIdx = pIdx;
            st.stage = 1;
            const wCur = WEATHER_TYPES[weatherIdx];
            st.mutation = rollPlotMutation('none', wCur.mut);
            rebuildPlotVisual(action.plotIdx);
            score += 15;
            addCoins(2);
            onScoreChange(score, lives, streak);
            spawnSparks3D(_vec3.set(st.x, 0.9, st.z), GARDEN_CROPS[pIdx].hex, 14);
            const mutInfo = GARDEN_MUTATION_INFO[st.mutation];
            setFeedback({
              text: `Planterade ${GARDEN_CROPS[pIdx].name}${st.mutation !== 'none' ? ` (${mutInfo.emoji} ${mutInfo.label} ×${mutInfo.mult}!)` : ''}! +15p`,
              ok: true
            });
          }
        } else if (action.kind === 'water' && typeof action.plotIdx === 'number') {
          const st = plotStates[action.plotIdx];
          if (st && st.stage > 0 && st.plantIdx >= 0) {
            if (st.stage < 3) {
              const stepGain = gardenSaveRef.current.upgrades.quantumcan
                ? 3
                : gardenSaveRef.current.upgrades.can
                  ? 2
                  : 1;
              st.stage = Math.min(3, st.stage + stepGain);
            }
            const wCur = WEATHER_TYPES[weatherIdx];
            const nextMut = rollPlotMutation(st.mutation, wCur.mut);
            if (GARDEN_MUTATION_INFO[nextMut].mult > GARDEN_MUTATION_INFO[st.mutation].mult) {
              st.mutation = nextMut;
            }
            rebuildPlotVisual(action.plotIdx);
            score += 15;
            addCoins(2);
            onScoreChange(score, lives, streak);
            spawnSparks3D(_vec3.set(st.x, 1.0, st.z), 0x38bdf8, 16);
            const mutInfo = GARDEN_MUTATION_INFO[st.mutation];
            setFeedback({
              text:
                st.stage === 3
                  ? `${GARDEN_CROPS[st.plantIdx].name} är mogen (3/3)${st.mutation !== 'none' ? ` · ${mutInfo.emoji} ${mutInfo.label} ×${mutInfo.mult}` : ''}! Redo att skörda!`
                  : `${GARDEN_CROPS[st.plantIdx].name} växte till steg ${st.stage}/3${st.mutation !== 'none' ? ` · ${mutInfo.emoji} ${mutInfo.label} ×${mutInfo.mult}` : ''}!`,
              ok: true
            });
          }
        } else if (action.kind === 'harvest' && typeof action.plotIdx === 'number') {
          const st = plotStates[action.plotIdx];
          if (st && st.stage === 3 && st.plantIdx >= 0) {
            const cropIdx = st.plantIdx;
            const crop = GARDEN_CROPS[cropIdx];
            const mutInfo = GARDEN_MUTATION_INFO[st.mutation];
            const dupMult = gardenSaveRef.current.upgrades.duplicator ? 2 : 1;
            const greenhouseMult = gardenSaveRef.current.upgrades.greenhouse ? 2 : 1;
            const infinityMult = gardenSaveRef.current.upgrades.infinitycore ? 5 : 1;
            const rebirthMult = 1 + (gardenSaveRef.current.rebirths ?? 0);
            const harvestVal = Math.round(crop.sellPrice * mutInfo.mult) * dupMult * greenhouseMult * infinityMult * rebirthMult;
            updateGardenSave((prev) => {
              const nextBasket = [...prev.basket];
              nextBasket[cropIdx] = (nextBasket[cropIdx] ?? 0) + dupMult;
              return { ...prev, basket: nextBasket, basketValue: prev.basketValue + harvestVal };
            });
            const isMultiHarvest = Boolean(
              crop.isTree || crop.id === 'strawberry' || crop.id === 'blueberry' || crop.id === 'tomato' || crop.id === 'watermelon'
            );
            if (isMultiHarvest) {
              st.stage = 2;
              st.mutation = 'none';
            } else {
              st.stage = 0;
              st.plantIdx = -1;
              st.mutation = 'none';
            }
            rebuildPlotVisual(action.plotIdx);
            score += 30;
            addCoins(3);
            onScoreChange(score, lives, streak);
            playSfx('win', mutedRef.current);
            spawnSparks3D(_vec3.set(st.x, 1.1, st.z), 0xfacc15, 20);
            setFeedback({
              text: isMultiHarvest
                ? `Skördade ${mutInfo.emoji} ${crop.name} (${formatBigNumber(harvestVal)} 🪙)! Trädet/busken bär ny frukt!`
                : `Skördade ${mutInfo.emoji} ${crop.name} (värde ${formatBigNumber(harvestVal)} 🪙)! Sälj på MARKNADEN!`,
              ok: true
            });
          }
        } else if (action.kind === 'sell-market') {
          const cur = gardenSaveRef.current;
          const itemCount = cur.basket.reduce((a, b) => a + b, 0);
          const fallbackBase = cur.basket.reduce((sum, cnt, idx) => sum + cnt * (GARDEN_CROPS[idx]?.sellPrice ?? 16), 0);
          const baseVal = Math.max(cur.basketValue, fallbackBase);
          if (itemCount > 0 && baseVal > 0) {
            const cows = cur.pets.filter((p) => p === 'cow').length;
            const bees = cur.pets.filter((p) => p === 'bee').length;
            const rabbits = cur.pets.filter((p) => p === 'rabbit').length;
            const unicorns = cur.pets.filter((p) => p === 'unicorn').length;
            const turtles = cur.pets.filter((p) => p === 'cosmicturtle').length;
            const bonusMult = 1 + cows * 0.4 + bees * 0.5 + rabbits * 0.25 + unicorns * 1.0 + turtles * 2.0;
            const totalGold = Math.round(baseVal * bonusMult * diff.coinMult);
            const avatarBonus = Math.min(60, Math.max(4, Math.round(itemCount * 5 + Math.log10(Math.max(10, totalGold)) * 3)));
            updateGardenSave((prev) => {
              const nextGold = prev.gold + totalGold;
              return {
                ...prev,
                gold: nextGold,
                infiniteUnlocked: prev.infiniteUnlocked || nextGold >= INFINITE_WEALTH_THRESHOLD,
                basket: normalizeCropArray(null, []),
                basketValue: 0
              };
            });
            addCoins(avatarBonus);
            score += itemCount * 40;
            onScoreChange(score, lives, streak);
            playSfx('win', mutedRef.current);
            spawnSparks3D(_vec3.copy(gardener.group.position).setY(1.6), 0xfacc15, 22);
            setFeedback({
              text: `Sålde skörd för +${formatBigNumber(totalGold)} Trädgårdsguld & +${avatarBonus} Avatar-mynt!`,
              ok: true
            });
          }
        } else if (action.kind === 'free-seed') {
          updateGardenSave((prev) => {
            const nextSeeds = [...prev.seeds];
            nextSeeds[0] = (nextSeeds[0] ?? 0) + 2;
            return { ...prev, seeds: nextSeeds };
          });
          score += 10;
          onScoreChange(score, lives, streak);
          spawnSparks3D(_vec3.copy(gardener.group.position).setY(1.5), 0x4ade80, 12);
          setFeedback({ text: 'Fick 2 gratis Morotsfrön!', ok: true });
        } else if (action.kind === 'well-bonus') {
          const growingIdx = plotStates.findIndex((p) => p.stage > 0 && p.stage < 3);
          if (growingIdx >= 0) {
            const st = plotStates[growingIdx];
            st.stage = Math.min(3, st.stage + (gardenSaveRef.current.upgrades.can ? 2 : 1));
            const nextMut = rollPlotMutation(st.mutation, 'gold');
            if (GARDEN_MUTATION_INFO[nextMut].mult > GARDEN_MUTATION_INFO[st.mutation].mult) {
              st.mutation = nextMut;
            }
            rebuildPlotVisual(growingIdx);
            spawnSparks3D(_vec3.set(st.x, 1.0, st.z), 0x38bdf8, 14);
            setFeedback({
              text: `Brunnsvatten! Ruta #${growingIdx + 1} (${GARDEN_CROPS[st.plantIdx]?.name}) växte till steg ${st.stage}/3!`,
              ok: true
            });
          } else {
            const bonusGold = getEconomyScale();
            updateGardenSave((prev) => ({ ...prev, gold: prev.gold + bonusGold }));
            spawnSparks3D(_vec3.set(0, 1.4, -6.2), 0x38bdf8, 14);
            setFeedback({ text: `Önskebrunnen gav +${formatBigNumber(bonusGold)} Trädgårdsguld!`, ok: true });
          }
          score += 15;
          addCoins(2);
          onScoreChange(score, lives, streak);
        }
      };

      const wrongGardenMath = (msg: string) => {
        streak = 0;
        playSfx('wrong', mutedRef.current);
        onScoreChange(score, lives, streak);
        setFeedback({ text: msg, ok: false });
      };

      let camYaw = 0;
      let walkTarget: THREE.Vector3 | null = null;
      let pendingGardenAction: GardenMenuState | 'well' = null;

      camera.position.set(0, 6.2, 15.5);
      camera.lookAt(0, 1.2, 5);

      const findNearestPlot = (): number => {
        let best = -1;
        let bestD = 2.8;
        plotStates.forEach((st, idx) => {
          const d = Math.hypot(gardener.group.position.x - st.x, gardener.group.position.z - st.z);
          if (d < bestD) {
            bestD = d;
            best = idx;
          }
        });
        return best;
      };

      const findNearestShop = () => {
        for (const sh of shopZones) {
          if (Math.hypot(gardener.group.position.x - sh.x, gardener.group.position.z - sh.z) < 3.6) {
            return sh;
          }
        }
        return null;
      };

      const isNearWell = () => Math.hypot(gardener.group.position.x, gardener.group.position.z - -6.2) < 3.0;

      onInteractAction = () => {
        if (gardenMenuRef.current || gardenMathRef.current) return;
        const nearShop = findNearestShop();
        if (nearShop) {
          walkTarget = null;
          setGardenMenu(nearShop.menu);
          return;
        }
        const nearPlot = findNearestPlot();
        if (nearPlot >= 0) {
          walkTarget = null;
          setGardenMenu({ type: 'plot', plotIdx: nearPlot });
          return;
        }
        if (isNearWell()) {
          walkTarget = null;
          if (adminNoMathRef.current) {
            completeGardenMathAction({ kind: 'well-bonus' });
            return;
          }
          setGardenInputVal('');
          setGardenMath({
            title: 'Önskebrunnen',
            subtitle: 'Lös multiplikationen för att vattna en växt eller få Trädgårdsguld!',
            question: generateMathQuestion(tablesRef.current, 4),
            action: { kind: 'well-bonus' }
          });
        }
      };

      onKeyAction = (k) => {
        if (k === 'Escape') {
          setGardenMath(null);
          setGardenMenu(null);
          return;
        }
        if (gardenMathRef.current) {
          const num = Number(k);
          if (num >= 1 && num <= 4) {
            const ch = gardenMathRef.current.question.choices[num - 1];
            if (typeof ch === 'number') {
              const btnEl = document.getElementById(`garden-choice-${num - 1}`);
              btnEl?.click();
            }
          }
          return;
        }
        const l = k.toLowerCase();
        if (l === ' ' || l === 'e') onInteractAction();
      };

      onPointerDownScene = (ev) => {
        if (gardenMenuRef.current || gardenMathRef.current) return;
        getNDC(ev);
        raycaster.setFromCamera(_vec2, camera);

        const shopHits = raycaster.intersectObjects(shopHitMeshes, false);
        if (shopHits.length > 0) {
          const { shopType, shopX, shopZ, walkX, walkZ } = shopHits[0].object.userData as {
            shopType: 'seed-shop' | 'pet-shop' | 'market' | 'carpenter';
            shopX: number;
            shopZ: number;
            walkX: number;
            walkZ: number;
          };
          const d = Math.hypot(gardener.group.position.x - shopX, gardener.group.position.z - shopZ);
          if (d <= 4.4) {
            walkTarget = null;
            pendingGardenAction = null;
            setGardenMenu({ type: shopType });
          } else {
            walkTarget = new THREE.Vector3(walkX, 0, walkZ);
            pendingGardenAction = { type: shopType };
          }
          return;
        }

        const plotHits = raycaster.intersectObjects(
          plotStates.map((p) => p.soil),
          false
        );
        if (plotHits.length > 0) {
          const idx = plotHits[0].object.userData.plotIndex as number;
          const st = plotStates[idx];
          const d = Math.hypot(gardener.group.position.x - st.x, gardener.group.position.z - st.z);
          if (d <= 3.4) {
            walkTarget = null;
            pendingGardenAction = null;
            setGardenMenu({ type: 'plot', plotIdx: idx });
          } else {
            walkTarget = new THREE.Vector3(st.x, 0, st.z);
            pendingGardenAction = { type: 'plot', plotIdx: idx };
          }
          return;
        }

        const allPeerSoil = peerBedsBySlot.flatMap((holder, slotIdx) =>
          slotIdx === assignedSlot ? [] : holder.beds.map((b) => b.soil)
        );
        const peerHits = raycaster.intersectObjects(allPeerSoil, false);
        if (peerHits.length > 0) {
          const peerSlot = Number(peerHits[0].object.userData.peerCompoundSlot ?? -1);
          if (peerSlot >= 0) {
            const occ = getRoomPeers(slug).find((p) => p.slot === peerSlot);
            setFeedback({
              text: occ
                ? `Detta är ${occ.username}s Trädgård #${peerSlot + 1}! Din egen trädgård är Trädgård #${assignedSlot + 1}.`
                : `Trädgård #${peerSlot + 1} är ledig för nästa vän! Din egen trädgård är Trädgård #${assignedSlot + 1}.`,
              ok: false
            });
            return;
          }
        }

        const wellHits = raycaster.intersectObject(wellHitBox, false);
        if (wellHits.length > 0) {
          if (isNearWell()) {
            walkTarget = null;
            pendingGardenAction = null;
            if (adminNoMathRef.current) {
              completeGardenMathAction({ kind: 'well-bonus' });
              return;
            }
            setGardenInputVal('');
            setGardenMath({
              title: 'Önskebrunnen',
              subtitle: 'Lös multiplikationen för att vattna en växt eller få Trädgårdsguld!',
              question: generateMathQuestion(tablesRef.current, 4),
              action: { kind: 'well-bonus' }
            });
          } else {
            walkTarget = new THREE.Vector3(0, 0, -4.2);
            pendingGardenAction = 'well';
          }
          return;
        }

        const hitPt = new THREE.Vector3();
        if (raycaster.ray.intersectPlane(_groundPlane, hitPt)) {
          hitPt.x = THREE.MathUtils.clamp(hitPt.x, -31.0, 31.0);
          hitPt.z = THREE.MathUtils.clamp(hitPt.z, -31.0, 31.0);
          walkTarget = hitPt;
          pendingGardenAction = null;
          hasMovedManually = true;
        }
      };

      actionBridgeRef.current.gardenCompleteMath = completeGardenMathAction;
      actionBridgeRef.current.gardenSpawnPet = spawnPetVisual;
      actionBridgeRef.current.gardenUnlockUpgrade = (id) => {
        if (id === 'pond') {
          koiPond.visible = true;
          spawnSparks3D(koiPond.position, 0x38bdf8, 20);
        } else if (id === 'sprinkler' || id === 'totem' || id === 'fertilizer' || id === 'infinitycore') {
          sprinklerMesh.visible = true;
          spawnSparks3D(sprinklerMesh.position, 0xf472b6, 22);
        } else {
          spawnSparks3D(gardener.group.position, 0x38bdf8, 18);
        }
      };
      actionBridgeRef.current.gardenWrongMath = wrongGardenMath;
      actionBridgeRef.current.gardenTeleportHome = () => {
        const comp = GARDEN_COMPOUNDS[assignedSlot] ?? GARDEN_COMPOUNDS[0];
        gardener.group.position.set(comp.spawnX, 0, comp.spawnZ);
        gardener.group.rotation.y = comp.spawnYaw;
        walkTarget = null;
        pendingGardenAction = null;
        setFeedback({ text: `🏡 Teleporterad till din ${comp.label}!`, ok: true });
      };
      actionBridgeRef.current.gardenRebirthReset = () => {
        const prevRebirths = gardenSaveRef.current.rebirths ?? 0;
        const nextRebirths = prevRebirths + 1;
        activePets.forEach((p) => {
          scene.remove(p.mesh);
          disposeObjectResources(p.mesh);
        });
        activePets.length = 0;
        plotStates.forEach((st, idx) => {
          st.plantIdx = -1;
          st.stage = 0;
          st.mutation = 'none';
          rebuildPlotVisual(idx, false);
        });
        koiPond.visible = false;
        sprinklerMesh.visible = false;
        const freshSeeds = normalizeCropArray(null, [3, 2, 1]);
        const nextSave: GardenSaveState = {
          gold: 25,
          seeds: freshSeeds,
          basket: normalizeCropArray(null, []),
          basketValue: 0,
          pets: [],
          upgrades: {
            boots: false,
            pond: false,
            can: false,
            sprinkler: false,
            totem: false,
            duplicator: false,
            greenhouse: false,
            fertilizer: false,
            quantumcan: false,
            infinitycore: false
          },
          plots: normalizePlotArray(null),
          rebirths: nextRebirths,
          infiniteUnlocked: false
        };
        gardenSaveRef.current = nextSave;
        persistGardenSave(nextSave);
        setGardenSave(nextSave);
        sendGardenPlotsSync(nextSave.plots);
        addCoins(50);
        score += 500;
        onScoreChange(score, lives, streak);
        playSfx('win', mutedRef.current);
        spawnSparks3D(gardener.group.position, 0xfacc15, 30);
        setGardenMenu(null);
        setFeedback({
          text: `🔄 TRÄDGÅRDS-REBIRTH #${nextRebirths}! Permanent ${nextRebirths + 1}× skördevärde & +50 Avatar-mynt!`,
          ok: true
        });
      };

      onGameAdmin = (cmd, arg) => {
        if (cmd === 'game-money') {
          const amt = arg ?? 10000;
          updateGardenSave((prev) => {
            const nextGold = prev.gold + amt;
            return { ...prev, gold: nextGold, infiniteUnlocked: prev.infiniteUnlocked || nextGold >= INFINITE_WEALTH_THRESHOLD };
          });
          spawnSparks3D(gardener.group.position, 0xfacc15, 18);
          return { ok: true, text: `🌱 +${formatBigNumber(amt)} Trädgårdsguld!` };
        }
        if (cmd === 'garden-gold') {
          const amt = arg ?? 1e12;
          updateGardenSave((prev) => {
            const nextGold = prev.gold + amt;
            return { ...prev, gold: nextGold, infiniteUnlocked: prev.infiniteUnlocked || nextGold >= INFINITE_WEALTH_THRESHOLD };
          });
          spawnSparks3D(gardener.group.position, 0xfacc15, 22);
          playSfx('win', mutedRef.current);
          return { ok: true, text: `👑 Gav +${formatBigNumber(amt)} Trädgårdsguld!` };
        }
        if (cmd === 'garden-all') {
          const amt = arg ?? 1e14;
          const allPetKinds: GardenPetKind[] = [
            'chicken',
            'dog',
            'cow',
            'bee',
            'rabbit',
            'fox',
            'dragon',
            'unicorn',
            'phoenix',
            'quantumcat',
            'cosmicturtle'
          ];
          updateGardenSave((prev) => {
            const missingPets = allPetKinds.filter((k) => !prev.pets.includes(k));
            missingPets.forEach((k) => spawnPetVisual(k));
            const nextGold = prev.gold + amt;
            return {
              ...prev,
              gold: nextGold,
              infiniteUnlocked: true,
              seeds: GARDEN_CROPS.map((_, idx) => (prev.seeds[idx] ?? 0) + 50),
              pets: [...prev.pets, ...missingPets],
              upgrades: {
                boots: true,
                pond: true,
                can: true,
                sprinkler: true,
                totem: true,
                duplicator: true,
                greenhouse: true,
                fertilizer: true,
                quantumcan: true,
                infinitycore: true
              }
            };
          });
          koiPond.visible = true;
          sprinklerMesh.visible = true;
          spawnSparks3D(gardener.group.position, 0x4ade80, 26);
          playSfx('win', mutedRef.current);
          return { ok: true, text: `👑 Maxade Trädgården (+100T guld / ∞, +50 av alla ${GARDEN_CROPS.length} frön, 11 djur & 10 verktyg)!` };
        }
        if (cmd === 'garden-grow' || cmd === 'abuse-garden' || cmd === 'ahmadcrops' || cmd.startsWith('abuse-')) {
          weatherIdx = 6; // Cosmic Storm!
          weatherTimer = 28;
          const wNext = WEATHER_TYPES[weatherIdx];
          setGardenWeather({ id: wNext.id, label: wNext.label, desc: '👑 OWNER ADMIN ABUSE · AHMAD & KOSMISK STORM!' });
          scene.background = new THREE.Color(wNext.sky);
          if (scene.fog instanceof THREE.Fog) scene.fog.color.setHex(wNext.sky);
          (gardenSkyDome.material as THREE.MeshBasicMaterial).color.setHex(0x312e81);

          const curEv = activeAbuseRef.current;
          const forcedMut: GardenMutation =
            cmd === 'ahmadcrops' || curEv?.eventId === 'ahmad-snap' || curEv?.mutation === 'ahmad'
              ? 'ahmad'
              : curEv?.eventId === 'taco-rain' || curEv?.mutation === 'taco'
                ? 'taco'
                : curEv?.eventId === 'crab-raid' || curEv?.mutation === 'crabbed'
                  ? 'crabbed'
                  : curEv?.eventId === 'winter-blizzard' || curEv?.mutation === 'winter'
                    ? 'winter'
                    : 'cosmic';

          plotStates.forEach((st, idx) => {
            if (cmd === 'ahmadcrops' || idx >= 6) {
              st.plantIdx = 32 + (idx % 4); // Ahmad Custom Crops!
            } else if (st.stage === 0 || st.plantIdx < 0) {
              st.plantIdx = GARDEN_CROPS.length - 1;
            }
            st.stage = 3;
            st.mutation = forcedMut;
            rebuildPlotVisual(idx);
            spawnSparks3D(_vec3.set(st.x, 1.2, st.z), 0xa855f7, 14);
          });
          if (cmd !== 'garden-grow') {
            updateGardenSave((prev) => ({
              ...prev,
              gold: prev.gold + 1e12,
              infiniteUnlocked: true,
              seeds: GARDEN_CROPS.map((_, idx) => (prev.seeds[idx] ?? 0) + 15)
            }));
          }
          playSfx('win', mutedRef.current);
          setFeedback({
            text: `👑 OWNER ADMIN ABUSE! +15 av alla frön (inkl. Ahmad-grödor!) & ${GARDEN_MUTATION_INFO[forcedMut].emoji} ${GARDEN_MUTATION_INFO[forcedMut].label} ×${GARDEN_MUTATION_INFO[forcedMut].mult}!`,
            ok: true
          });
          return {
            ok: true,
            text: `👑 Alla 10 rutor fullvuxna med ${GARDEN_MUTATION_INFO[forcedMut].label} (×${GARDEN_MUTATION_INFO[forcedMut].mult}) & Ahmad-frön!`
          };
        }
        if (cmd === 'solve' && gardenMathRef.current) {
          completeGardenMathAction(gardenMathRef.current.action);
          setGardenMath(null);
          return { ok: true, text: '👑 Admin löste trädgårdsutmaningen direkt!' };
        }
        return null;
      };

      let minimapTimer = 0;
      let restockTimer = 45;
      let restockUiTick = 0;
      let sprinklerPulseTimer = 6.5;
      onUpdate = (dt, elapsed) => {
        streamWaterTex.offset.y -= dt * 0.45;
        windmillSails.rotation.z += dt * 1.1;
        for (const st of gardenStars) {
          if (st.timer > 0) {
            st.timer -= dt;
            if (st.timer <= 0) st.mesh.visible = true;
          } else {
            st.mesh.rotation.y += dt * 2.2;
            if (Math.hypot(gardener.group.position.x - st.mesh.position.x, gardener.group.position.z - st.mesh.position.z) < 1.8) {
              st.timer = 18;
              st.mesh.visible = false;
              const gBonus = Math.max(25, Math.round(getEconomyScale() * 0.6));
              updateGardenSave((prev) => ({ ...prev, gold: prev.gold + gBonus }));
              addCoins(3);
              score += 30;
              onScoreChange(score, lives, streak);
              playSfx('win', mutedRef.current);
              spawnSparks3D(st.mesh.position, 0xfacc15, 16);
              setFeedback({ text: `⭐ Eldfluge-stjärna! +${formatBigNumber(gBonus)} Trädgårdsguld +3🪙`, ok: true });
            }
          }
        }
        // Seed Stall Rotating Restock Countdown (45s cycle, just like Grow a Garden!)
        restockTimer -= dt;
        restockUiTick += dt;
        if (restockTimer <= 0) {
          restockTimer = 45;
          const nextStock =
            ownerAllSeedsRef.current
              ? GARDEN_CROPS.map(() => 9999)
              : GARDEN_CROPS.map((_, idx) => {
                  if (idx <= 1) return 99;
                  if (idx <= 4) return 3 + Math.floor(Math.random() * 4);
                  if (idx <= 8) return 1 + Math.floor(Math.random() * 3);
                  return Math.random() < 0.7 ? 1 + Math.floor(Math.random() * 2) : 1;
                });
          gardenSeedStockRef.current = nextStock;
          setGardenSeedStock(nextStock);
          setGardenRestockSec(45);
          setFeedback({ text: '🌱 FRÖBUTIKEN PÅFYLLD! Nya sällsynta frön i lager!', ok: true });
        } else if (restockUiTick >= 1.0) {
          restockUiTick = 0;
          setGardenRestockSec(Math.ceil(restockTimer));
        }

        // Active Rainbow Sprinkler Pulse every 6.5s when owned
        if (sprinklerMesh.visible) {
          sprinklerPulseTimer -= dt;
          if (sprinklerPulseTimer <= 0) {
            sprinklerPulseTimer = 6.5;
            const growIdx = plotStates.findIndex((p) => p.stage > 0 && p.stage < 3 && p.plantIdx >= 0);
            if (growIdx >= 0) {
              const st = plotStates[growIdx];
              st.stage = Math.min(3, st.stage + 1);
              const mutRoll = rollPlotMutation(st.mutation, WEATHER_TYPES[weatherIdx].mut);
              if (GARDEN_MUTATION_INFO[mutRoll].mult > GARDEN_MUTATION_INFO[st.mutation].mult) {
                st.mutation = mutRoll;
              }
              rebuildPlotVisual(growIdx);
              spawnSparks3D(_vec3.set(st.x, 1.1, st.z), 0xf472b6, 16);
            }
          }
        }

        // Weather Event Progression & Visuals
        weatherTimer -= dt;
        if (weatherTimer <= 0) {
          weatherTimer = gardenSaveRef.current.upgrades.totem ? 12 : 18;
          weatherIdx = (weatherIdx + 1) % WEATHER_TYPES.length;
          const wNext = WEATHER_TYPES[weatherIdx];
          setGardenWeather({ id: wNext.id, label: wNext.label, desc: wNext.desc });
          scene.background = new THREE.Color(wNext.sky);
          if (scene.fog instanceof THREE.Fog) scene.fog.color.setHex(wNext.sky);
          const domeTint =
            wNext.id === 'sunny'
              ? 0xe2e8f0
              : wNext.id === 'rain'
                ? 0x64748b
                : wNext.id === 'snow'
                  ? 0x94a3b8
                  : wNext.id === 'storm'
                    ? 0x334155
                    : wNext.id === 'meteor'
                      ? 0x991b1b
                      : wNext.id === 'cosmic'
                        ? 0x312e81
                        : 0x9d174d;
          (gardenSkyDome.material as THREE.MeshBasicMaterial).color.setHex(domeTint);

          // Apply weather mutation pulse to active growing/ripe plots!
          if (wNext.id !== 'sunny') {
            let mutatedAny = false;
            const mutProb = gardenSaveRef.current.upgrades.totem ? 0.78 : 0.55;
            plotStates.forEach((st, idx) => {
              if (st.stage > 0 && st.plantIdx >= 0 && Math.random() < mutProb) {
                if (GARDEN_MUTATION_INFO[wNext.mut].mult > GARDEN_MUTATION_INFO[st.mutation].mult) {
                  st.mutation = wNext.mut;
                  rebuildPlotVisual(idx);
                  spawnSparks3D(_vec3.set(st.x, 1.0, st.z), wNext.sky, 12);
                  mutatedAny = true;
                }
              }
            });
            if (mutatedAny) {
              setFeedback({ text: `${wNext.label}: Växter muterades i din trädgård!`, ok: true });
            }
          }
        }

        const activeW = WEATHER_TYPES[weatherIdx];
        const showDrops = activeW.id !== 'sunny';
        if (showDrops) {
          dropMat.color.setHex(
            activeW.id === 'snow'
              ? 0xffffff
              : activeW.id === 'storm'
                ? 0xc084fc
                : activeW.id === 'meteor'
                  ? 0xf97316
                  : activeW.id === 'cosmic'
                    ? 0x818cf8
                    : activeW.id === 'rainbow'
                      ? 0xf472b6
                      : 0x7dd3fc
          );
        }
        weatherDrops.forEach((d, wi) => {
          d.visible = showDrops;
          if (showDrops) {
            d.position.y -= (activeW.id === 'snow' ? 3.5 : 14) * dt;
            if (d.position.y < 0.1) {
              d.position.y = 14 + (wi % 4);
            }
          }
        });

        if (sprinklerMesh.visible) {
          sprinklerMesh.rotation.y = elapsed * 2.2;
        }

        butterflies.forEach((bf, bi) => {
          const ang = elapsed * (0.75 + bi * 0.18) + bi * 2.1;
          bf.position.set(
            Math.cos(ang) * (5 + bi * 2.5),
            1.9 + Math.sin(elapsed * 4 + bi) * 0.35,
            Math.sin(ang) * (4 + bi * 2)
          );
          bf.rotation.y = -ang;
        });

        // Animate Koi Pond fish if unlocked
        if (koiPond.visible) {
          const ud = koiPond.userData as { fish1?: THREE.Mesh; fish2?: THREE.Mesh };
          if (ud.fish1) {
            ud.fish1.position.set(Math.cos(elapsed * 1.3) * 1.1, 0.18, Math.sin(elapsed * 1.3) * 1.1);
            ud.fish1.rotation.y = -elapsed * 1.3;
          }
          if (ud.fish2) {
            ud.fish2.position.set(Math.cos(-elapsed * 1.1) * 0.75, 0.18, Math.sin(-elapsed * 1.1) * 0.75);
            ud.fish2.rotation.y = elapsed * 1.1;
          }
        }

        const menuOpen = Boolean(gardenMenuRef.current || gardenMathRef.current || rebirthConfirmRef.current);
        let vx = 0;
        let vz = 0;
        if (!menuOpen) {
          if (heldKeys.has('q')) orbitState.yaw += 1.8 * dt;
          camYaw = orbitState.yaw;
          let inX = 0;
          let inZ = 0;
          if (heldKeys.has('arrowleft') || heldKeys.has('a')) inX -= 1;
          if (heldKeys.has('arrowright') || heldKeys.has('d')) inX += 1;
          if (heldKeys.has('arrowup') || heldKeys.has('w')) inZ -= 1;
          if (heldKeys.has('arrowdown') || heldKeys.has('s')) inZ += 1;

          const moveSpeed = (gardenSaveRef.current.upgrades.boots ? 10.2 : 7.5) * (adminSpeedRef.current ? 1.75 : 1);
          if (inX !== 0 || inZ !== 0) {
            hasMovedManually = true;
            walkTarget = null;
            pendingGardenAction = null;
            const len = Math.hypot(inX, inZ);
            const nx = inX / len;
            const nz = inZ / len;
            const cos = Math.cos(camYaw);
            const sin = Math.sin(camYaw);
            vx = (nx * cos + nz * sin) * moveSpeed;
            vz = (-nx * sin + nz * cos) * moveSpeed;
          } else if (walkTarget) {
            const dx = walkTarget.x - gardener.group.position.x;
            const dz = walkTarget.z - gardener.group.position.z;
            const dist = Math.hypot(dx, dz);
            if (dist > Math.max(0.35, moveSpeed * dt * 1.15)) {
              const stepSpd = Math.min(moveSpeed, dist / Math.max(dt, 0.001));
              vx = (dx / dist) * stepSpd;
              vz = (dz / dist) * stepSpd;
            } else {
              walkTarget = null;
              if (pendingGardenAction === 'well') {
                pendingGardenAction = null;
                if (adminNoMathRef.current) {
                  completeGardenMathAction({ kind: 'well-bonus' });
                } else {
                  setGardenInputVal('');
                  setGardenMath({
                    title: 'Önskebrunnen',
                    subtitle: 'Lös multiplikationen för att vattna en växt eller få Trädgårdsguld!',
                    question: generateMathQuestion(tablesRef.current, 4),
                    action: { kind: 'well-bonus' }
                  });
                }
              } else if (pendingGardenAction) {
                const toOpen = pendingGardenAction;
                pendingGardenAction = null;
                setGardenMenu(toOpen);
              }
            }
          }
        }

        const liveSlot = getMyRoomSlot(slug);
        if (liveSlot !== assignedSlot) {
          relocateMyGardenToSlot(liveSlot);
        }

        animateThirdPersonHero(gardener, vx, vz, dt, elapsed, 31.0, gardenColliders);

        const curComp = GARDEN_COMPOUNDS[assignedSlot] ?? GARDEN_COMPOUNDS[0];

        // Autonomous Working 3D Pets! (keep pets roaming inside player's own assigned garden)
        const pondMult =
          (gardenSaveRef.current.upgrades.pond ? 0.75 : 1.0) *
          (gardenSaveRef.current.upgrades.fertilizer ? 0.45 : 1.0);
        activePets.forEach((pet, pIdx) => {
          pet.workTimer -= dt;
          const ud = pet.mesh.userData as {
            legs?: THREE.Mesh[];
            wingL?: THREE.Mesh;
            wingR?: THREE.Mesh;
            head?: THREE.Mesh;
            halo?: THREE.Mesh;
          };
          if (ud.halo) {
            ud.halo.rotation.z = elapsed * 2.2 + pIdx;
          }

          if (
            pet.kind === 'chicken' ||
            pet.kind === 'bee' ||
            pet.kind === 'rabbit' ||
            pet.kind === 'dragon' ||
            pet.kind === 'unicorn' ||
            pet.kind === 'phoenix'
          ) {
            if (pet.targetPlotIdx < 0 || plotStates[pet.targetPlotIdx]?.stage === 0 || plotStates[pet.targetPlotIdx]?.stage === 3) {
              const growingIdx = plotStates.findIndex((st) => st.stage > 0 && st.stage < 3);
              if (growingIdx >= 0) {
                pet.targetPlotIdx = growingIdx;
                pet.targetX = plotStates[growingIdx].x;
                pet.targetZ = plotStates[growingIdx].z;
              } else {
                pet.targetPlotIdx = -1;
                pet.targetX = curComp.cx + Math.cos(elapsed * 0.4 + pet.phase) * 4.2;
                pet.targetZ = curComp.cz + Math.sin(elapsed * 0.4 + pet.phase) * 2.2;
              }
            }
          }

          const dx = pet.targetX - pet.x;
          const dz = pet.targetZ - pet.z;
          const dist = Math.hypot(dx, dz);
          const pSpeed =
            pet.kind === 'phoenix'
              ? 7.2
              : pet.kind === 'dragon' || pet.kind === 'unicorn'
                ? 6.2
                : pet.kind === 'rabbit' || pet.kind === 'quantumcat'
                  ? 5.5
                  : pet.kind === 'bee' || pet.kind === 'fox'
                    ? 4.8
                    : pet.kind === 'dog'
                      ? 4.4
                      : 2.9;

          if (dist > 0.45) {
            const step = Math.min(dist, pSpeed * dt);
            pet.x += (dx / dist) * step;
            pet.z += (dz / dist) * step;
            pet.mesh.rotation.y = Math.atan2(dx, dz);
            if (ud.legs) {
              const swing = Math.sin(elapsed * 14 + pIdx) * 0.55;
              ud.legs.forEach((lg, li) => {
                lg.rotation.x = li % 2 === 0 ? swing : -swing;
              });
            }
          } else {
            if (ud.legs) {
              ud.legs.forEach((lg) => {
                lg.rotation.x = 0;
              });
            }
          }

          if (pet.kind === 'bee' || pet.kind === 'dragon' || pet.kind === 'phoenix') {
            pet.mesh.position.set(pet.x, (pet.kind === 'bee' ? 0 : 0.55) + Math.sin(elapsed * 6 + pIdx) * 0.24, pet.z);
            if (ud.wingL && ud.wingR) {
              const flap = Math.sin(elapsed * 28) * 0.48;
              ud.wingL.rotation.z = flap;
              ud.wingR.rotation.z = -flap;
            }
          } else if (pet.kind === 'rabbit' || pet.kind === 'unicorn') {
            pet.mesh.position.set(pet.x, dist > 0.45 ? Math.abs(Math.sin(elapsed * 12 + pIdx)) * 0.36 : 0, pet.z);
          } else {
            pet.mesh.position.set(pet.x, dist > 0.45 ? Math.abs(Math.sin(elapsed * 10 + pIdx)) * 0.08 : 0, pet.z);
          }

          if (pet.workTimer <= 0) {
            if (pet.kind === 'chicken' || pet.kind === 'rabbit') {
              pet.workTimer = (pet.kind === 'rabbit' ? 4.5 : 8.5) * pondMult;
              if (pet.targetPlotIdx >= 0) {
                const st = plotStates[pet.targetPlotIdx];
                if (st && st.stage > 0 && st.stage < 3) {
                  st.stage += 1;
                  if (st.mutation === 'none' && Math.random() < 0.4) st.mutation = 'wet';
                  rebuildPlotVisual(pet.targetPlotIdx);
                  spawnSparks3D(_vec3.set(st.x, 0.9, st.z), 0x38bdf8, 12);
                  setFeedback({
                    text: `${pet.kind === 'rabbit' ? '🐰 Snabbkaninen' : '🐔 Kycklingen'} vattnade ${GARDEN_CROPS[st.plantIdx]?.name} till steg ${st.stage}/3!`,
                    ok: true
                  });
                }
              }
            } else if (pet.kind === 'bee' || pet.kind === 'unicorn') {
              pet.workTimer = (pet.kind === 'unicorn' ? 4.8 : 6.5) * pondMult;
              if (pet.targetPlotIdx >= 0) {
                const st = plotStates[pet.targetPlotIdx];
                if (st && st.stage > 0 && st.stage < 3) {
                  st.stage = Math.min(3, st.stage + (pet.kind === 'unicorn' ? 2 : 1));
                  const mutRoll: GardenMutation =
                    pet.kind === 'unicorn'
                      ? Math.random() < 0.45
                        ? 'rainbow'
                        : 'shocked'
                      : Math.random() < 0.22
                        ? 'rainbow'
                        : 'gold';
                  if (GARDEN_MUTATION_INFO[mutRoll].mult > GARDEN_MUTATION_INFO[st.mutation].mult) {
                    st.mutation = mutRoll;
                  }
                  rebuildPlotVisual(pet.targetPlotIdx);
                  spawnSparks3D(_vec3.set(st.x, 1.1, st.z), pet.kind === 'unicorn' ? 0xec4899 : 0xfacc15, 16);
                  setFeedback({
                    text: `${pet.kind === 'unicorn' ? '🦄 Enhörningen' : '🐝 Gyllene Biet'} förtrollade ${GARDEN_CROPS[st.plantIdx]?.name} (${GARDEN_MUTATION_INFO[st.mutation].emoji} ${GARDEN_MUTATION_INFO[st.mutation].label})!`,
                    ok: true
                  });
                }
              }
            } else if (pet.kind === 'dragon' || pet.kind === 'phoenix') {
              pet.workTimer = (pet.kind === 'phoenix' ? 4.2 : 5.5) * pondMult;
              if (pet.targetPlotIdx >= 0) {
                const st = plotStates[pet.targetPlotIdx];
                if (st && st.stage > 0 && st.stage < 3) {
                  st.stage = 3;
                  const dragMut: GardenMutation =
                    pet.kind === 'phoenix' ? (Math.random() < 0.45 ? 'cosmic' : 'meteor') : Math.random() < 0.3 ? 'cosmic' : 'meteor';
                  if (GARDEN_MUTATION_INFO[dragMut].mult > GARDEN_MUTATION_INFO[st.mutation].mult) {
                    st.mutation = dragMut;
                  }
                  rebuildPlotVisual(pet.targetPlotIdx);
                  spawnSparks3D(_vec3.set(st.x, 1.3, st.z), pet.kind === 'phoenix' ? 0xf97316 : 0xa855f7, 22);
                  setFeedback({
                    text: `${pet.kind === 'phoenix' ? '🔥 Fenix' : '🐲 Trädgårdsdraken'} mognade ${GARDEN_CROPS[st.plantIdx]?.name} med ${GARDEN_MUTATION_INFO[st.mutation].emoji} ${GARDEN_MUTATION_INFO[st.mutation].label}!`,
                    ok: true
                  });
                }
              }
            } else if (pet.kind === 'dog' || pet.kind === 'fox' || pet.kind === 'quantumcat') {
              pet.workTimer = (pet.kind === 'quantumcat' ? 6.0 : pet.kind === 'fox' ? 8.0 : 10.5) * pondMult;
              const angle = (elapsed * 1.9 + pet.phase) % (Math.PI * 2);
              pet.targetX = curComp.cx + Math.cos(angle) * 4.5;
              pet.targetZ = curComp.cz + Math.sin(angle) * 2.4;
              const mult = pet.kind === 'quantumcat' ? 18 : pet.kind === 'fox' ? 3.5 : 0.6;
              const dugGold = Math.max(8, Math.round(getEconomyScale() * mult));
              const seedIdx =
                pet.kind === 'quantumcat'
                  ? Math.min(GARDEN_CROPS.length - 1, 6 + (Math.floor(elapsed) % 10))
                  : pet.kind === 'fox'
                    ? Math.min(GARDEN_CROPS.length - 1, Math.floor(elapsed) % 8)
                    : 0;
              const bonusSeed = pet.kind === 'fox' || pet.kind === 'quantumcat' || Math.floor(elapsed + pIdx) % 4 === 0 ? 1 : 0;
              updateGardenSave((prev) => {
                const nextSeeds = [...prev.seeds];
                if (bonusSeed > 0) nextSeeds[seedIdx] = (nextSeeds[seedIdx] ?? 0) + 1;
                return { ...prev, gold: prev.gold + dugGold, seeds: nextSeeds };
              });
              spawnSparks3D(_vec3.set(pet.x, 0.6, pet.z), pet.kind === 'quantumcat' ? 0x22d3ee : 0xfacc15, 16);
              setFeedback({
                text: `${pet.kind === 'quantumcat' ? '🐱 Kvantkatten' : pet.kind === 'fox' ? '🦊 Guld-Räven' : '🐶 Gårdshunden'} fann +${formatBigNumber(dugGold)} Trädgårdsguld${bonusSeed ? ` & +1 ${GARDEN_CROPS[seedIdx].name}-frö` : ''}!`,
                ok: true
              });
            } else if (pet.kind === 'cow' || pet.kind === 'cosmicturtle') {
              pet.workTimer = (pet.kind === 'cosmicturtle' ? 7.5 : 13.0) * pondMult;
              const angle = (elapsed * 0.7 + pet.phase) % (Math.PI * 2);
              pet.targetX = curComp.cx + Math.cos(angle) * 3.8;
              pet.targetZ = curComp.cz + Math.sin(angle) * 2.1;
              const milkGold = Math.max(20, Math.round(getEconomyScale() * (pet.kind === 'cosmicturtle' ? 35 : 1)));
              updateGardenSave((prev) => ({ ...prev, gold: prev.gold + milkGold }));
              if (pet.kind === 'cosmicturtle') {
                const randPlotIdx = plotStates.findIndex((st) => st.stage > 0 && st.mutation !== 'cosmic');
                if (randPlotIdx >= 0) {
                  plotStates[randPlotIdx].mutation = 'cosmic';
                  rebuildPlotVisual(randPlotIdx);
                }
              }
              spawnSparks3D(_vec3.set(pet.x, 0.8, pet.z), pet.kind === 'cosmicturtle' ? 0xa855f7 : 0x4ade80, 16);
              setFeedback({
                text: `${pet.kind === 'cosmicturtle' ? '🐢 Kosmisk Sköldpadda' : '🐮 Mjölkkon'} gav +${formatBigNumber(milkGold)} Trädgårdsguld!`,
                ok: true
              });
            }
          }
        });

        // Highlight nearest plot or shop stall
        const nearShop = findNearestShop();
        const nearPlot = findNearestPlot();
        plotStates.forEach((st, idx) => {
          st.ring.visible = idx === nearPlot;
          if (st.model) {
            st.model.rotation.y = Math.sin(elapsed * 1.4 + idx) * 0.1;
          }
        });

        if (menuOpen) {
          setProximityHint(null);
        } else if (nearShop) {
          setProximityHint(`[E / Mellanslag] Öppna ${nearShop.label}`);
        } else if (nearPlot >= 0) {
          const st = plotStates[nearPlot];
          setProximityHint(
            st.stage === 0
              ? `[E / Mellanslag] Öppna Ruta #${nearPlot + 1} (Plantera)`
              : st.stage < 3
                ? `[E / Mellanslag] Öppna Ruta #${nearPlot + 1} (Vattna ${st.stage}/3)`
                : `[E / Mellanslag] Öppna Ruta #${nearPlot + 1} (SKÖRDA!)`
          );
        } else if (isNearWell()) {
          setProximityHint('[E / Mellanslag] Använd Önskebrunnen');
        } else {
          setProximityHint(null);
        }

        minimapTimer += dt;
        if (minimapTimer >= 0.15) {
          minimapTimer = 0;
          refreshCompoundVisuals();
          const peersNow = getRoomPeers(slug);
          setMinimap({
            range: 34,
            playerX: gardener.group.position.x,
            playerZ: gardener.group.position.z,
            playerYaw: gardener.group.rotation.y,
            dots: [
              ...GARDEN_COMPOUNDS.map((c) => ({ x: c.cx, z: c.cz, color: c.colorStr, size: 7.5 })),
              ...shopZones.map((s) => ({ x: s.x, z: s.z, color: s.color, size: 6 })),
              ...plotStates.map((st) => ({
                x: st.x,
                z: st.z,
                color: st.stage === 3 ? '#facc15' : st.stage > 0 ? '#4ade80' : '#a16207',
                size: 3.5
              })),
              ...peersNow.map((p) => ({ x: p.x, z: p.z, color: '#ffffff', size: 5 }))
            ]
          });
        }
      };
      getPlayerPose = () => ({
        x: gardener.group.position.x,
        y: gardener.group.position.y,
        z: gardener.group.position.z,
        yaw: gardener.group.rotation.y
      });
    }

    // =========================================================================
    // 2. BLOCKY MULTIPLICATION — EXPANDED ±21m MINECRAFT VOXEL WORLD
    // =========================================================================
    else if (slug === 'blocky-3x3') {
      camera.position.set(0, 6.8, 9.4);
      _smoothLook.set(0, 1.3, -1.5);
      camera.lookAt(_smoothLook);
      addGradientSkyDome(scene, {
        topColor: '#075985',
        midColor: '#0284c7',
        horizonColor: '#7dd3fc',
        sun: true,
        sunColor: '#facc15'
      });
      const grassTex = makeGrassTexture(maxAnisotropy);
      grassTex.repeat.set(10, 10);
      const terrain = new THREE.Mesh(
        new THREE.PlaneGeometry(220, 220),
        new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.9 })
      );
      terrain.rotation.x = -Math.PI / 2;
      terrain.receiveShadow = true;
      scene.add(terrain);
      addScenicHorizonRing(scene, {
        theme: 'cosmic',
        innerRadius: 42,
        outerRadius: 94,
        count: 46,
        includeClouds: false
      });

      // Expanded 66x66 Textured Cobblestone Quarry Floor Deck
      const quarryStoneTex = makeStonePathTexture(maxAnisotropy);
      quarryStoneTex.repeat.set(10, 10);
      const quarryFloor = new THREE.Mesh(
        new THREE.BoxGeometry(66, 0.18, 66),
        new THREE.MeshStandardMaterial({ map: quarryStoneTex, color: 0x94a3b8, roughness: 0.82 })
      );
      quarryFloor.position.y = 0.05;
      quarryFloor.receiveShadow = true;
      scene.add(quarryFloor);

      // Minecraft Nether Portal & Glowing Lava Pool Landmark in far NE/NW corners
      const netherPortal = buildNetherPortal();
      netherPortal.position.set(25.5, 0.12, -25.5);
      netherPortal.rotation.y = -Math.PI / 4;
      scene.add(netherPortal);

      const lavaMat = new THREE.MeshStandardMaterial({
        color: 0xf97316,
        emissive: 0xea580c,
        emissiveIntensity: 0.6,
        roughness: 0.35
      });
      const lavaPool = new THREE.Mesh(new THREE.CircleGeometry(4.2, 22), lavaMat);
      lavaPool.rotation.x = -Math.PI / 2;
      lavaPool.position.set(-25.5, 0.16, -25.5);
      scene.add(lavaPool);

      // Perimeter Minecart Rail Track + Animated Minecart + 4 Crystal Stars
      const railRing = new THREE.Mesh(
        new THREE.RingGeometry(24.6, 25.4, 48),
        new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.8, roughness: 0.25, side: THREE.DoubleSide })
      );
      railRing.rotation.x = -Math.PI / 2;
      railRing.position.y = 0.16;
      scene.add(railRing);

      const minecartGroup = new THREE.Group();
      const mcBody = new THREE.Mesh(
        new THREE.BoxGeometry(1.5, 0.9, 2.2),
        new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.75, roughness: 0.3 })
      );
      mcBody.position.y = 0.55;
      const mcGold = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 0.45, 1.5),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xca8a04, emissiveIntensity: 0.4 })
      );
      mcGold.position.y = 0.95;
      minecartGroup.add(mcBody, mcGold);
      scene.add(minecartGroup);

      const blockyStars: Array<{ mesh: THREE.Group; timer: number }> = [];
      for (const [sx, sz] of [[-26, 0], [26, 0], [0, -26], [0, 26]] as const) {
        const star = buildBonusStarPickup(0x38bdf8);
        star.position.set(sx, 1.25, sz);
        scene.add(star);
        blockyStars.push({ mesh: star, timer: 0 });
      }

      // Voxel Stone Cliffs & Pine Groves around expanded 66x66 Quarry
      const cliffMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.9 });
      for (let i = 0; i < 32; i++) {
        const ang = (i / 32) * Math.PI * 2;
        const dist = 36.5 + (i % 3) * 2.8;
        const cliff = new THREE.Mesh(new THREE.BoxGeometry(4.2, 3.2 + (i % 4) * 1.6, 4.2), cliffMat);
        cliff.position.set(Math.cos(ang) * dist, 1.4, Math.sin(ang) * dist);
        cliff.castShadow = true;
        scene.add(cliff);

        const pine = buildPineTree(1.2 + (i % 2) * 0.35);
        pine.position.set(Math.cos(ang) * (dist + 5.6), 0, Math.sin(ang) * (dist + 5.6));
        scene.add(pine);
      }

      // 9 Math Ore Pillars spaced across the bigger 3D Quarry Map
      const oreColors = ['#334155', '#0d9488', '#b45309', '#1d4ed8', '#15803d'];
      const oreNodes: Array<{
        x: number;
        z: number;
        val: number;
        group: THREE.Group;
        cube: THREE.Mesh;
        ring: THREE.Mesh;
      }> = [];

      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 3; c++) {
          const idx = r * 3 + c;
          const ox = -9.5 + c * 9.5;
          const oz = -10.5 + r * 8.2;
          const og = new THREE.Group();
          const ped = new THREE.Mesh(
            new THREE.BoxGeometry(2.3, 0.5, 2.3),
            new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 })
          );
          ped.position.y = 0.25;
          const cube = new THREE.Mesh(
            new THREE.BoxGeometry(1.65, 1.65, 1.65),
            new THREE.MeshStandardMaterial({
              map: makeNumberTexture(String(currentQ.choices[idx]), {
                bg: oreColors[idx % oreColors.length],
                fg: '#ffffff',
                border: '#5eead4',
                anisotropy: maxAnisotropy
              }),
              roughness: 0.28,
              metalness: 0.2
            })
          );
          cube.position.y = 1.5;
          cube.castShadow = true;
          cube.userData.blockIdx = idx;

          const ring = new THREE.Mesh(
            new THREE.RingGeometry(1.45, 1.75, 20),
            new THREE.MeshBasicMaterial({ color: 0x5eead4, side: THREE.DoubleSide })
          );
          ring.rotation.x = -Math.PI / 2;
          ring.position.y = 0.16;
          ring.visible = false;

          og.add(ped, cube, ring);
          og.position.set(ox, 0, oz);
          scene.add(og);
          oreNodes.push({ x: ox, z: oz, val: currentQ.choices[idx], group: og, cube, ring });
        }
      }

      // 6 Rare Bonus Ore Veins (Diamond, Emerald, Gold, Ancient Debris) on Quarry Perimeter!
      const rareVeinSpecs: Array<{ name: string; x: number; z: number; col: number; coins: number }> = [
        { name: 'Diamantmalm', x: -17.5, z: -2.0, col: 0x38bdf8, coins: 12 },
        { name: 'Smaragdmalm', x: 17.5, z: -2.0, col: 0x22c55e, coins: 15 },
        { name: 'Guldmalm', x: -17.5, z: 9.0, col: 0xfacc15, coins: 10 },
        { name: 'Ancient Debris', x: 13.5, z: -15.0, col: 0x9333ea, coins: 25 },
        { name: 'Rubinmalm', x: -12.5, z: -15.5, col: 0xef4444, coins: 14 },
        { name: 'Diamantmalm', x: 17.5, z: 10.0, col: 0x38bdf8, coins: 12 }
      ];
      const rareVeins = rareVeinSpecs.map((rv) => {
        const mesh = new THREE.Mesh(
          new THREE.BoxGeometry(1.25, 1.25, 1.25),
          new THREE.MeshPhysicalMaterial({
            color: rv.col,
            emissive: rv.col,
            emissiveIntensity: 0.45,
            roughness: 0.2,
            metalness: 0.5,
            clearcoat: 0.8
          })
        );
        mesh.position.set(rv.x, 0.8, rv.z);
        mesh.castShadow = true;
        scene.add(mesh);
        return { ...rv, mesh, active: true, respawnAt: 0 };
      });

      const blockySlot = getMyRoomSlot(slug) % 6;
      const BLOCKY_CAMP_XS = [-12.5, -7.5, -2.5, 2.5, 7.5, 12.5];
      BLOCKY_CAMP_XS.forEach((cx, si) => {
        const isMine = si === blockySlot;
        const post = new THREE.Mesh(
          new THREE.BoxGeometry(1.7, 0.25, 1.7),
          new THREE.MeshStandardMaterial({ color: isMine ? 0x14b8a6 : 0x334155, roughness: 0.6 })
        );
        post.position.set(cx, 0.14, 18.2);
        const banner = new THREE.Mesh(
          new THREE.BoxGeometry(1.5, 0.85, 0.18),
          new THREE.MeshStandardMaterial({
            map: makeNumberTexture(`GRUVA #${si + 1}`, {
              bg: isMine ? '#0d9488' : '#1e293b',
              fg: '#ffffff',
              border: isMine ? '#5eead4' : '#64748b',
              fontSize: 38,
              anisotropy: maxAnisotropy
            })
          })
        );
        banner.position.set(cx, 1.25, 18.2);
        scene.add(post, banner);
      });

      const miner = buildMinerActor();
      miner.group.position.set(BLOCKY_CAMP_XS[blockySlot] ?? 0, 0, 14.8);
      miner.group.rotation.y = Math.PI;
      scene.add(miner.group);

      const parrot = buildBirdModel();
      parrot.group.scale.setScalar(0.62);
      parrot.group.position.set((BLOCKY_CAMP_XS[blockySlot] ?? 0) + 1.2, 2.3, 14.8);
      scene.add(parrot.group);

      // Animal Friends Shop stall
      const friendStall = buildShopStall('DJURVÄNNER', 0x0d9488, '#134e4a', maxAnisotropy);
      friendStall.position.set(-14.5, 0, 14.5);
      friendStall.rotation.y = Math.PI / 6;
      scene.add(friendStall);
      const friendHitBox = new THREE.Mesh(
        new THREE.BoxGeometry(3.8, 3.6, 2.8),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      friendHitBox.position.set(-14.5, 1.8, 14.5);
      friendHitBox.rotation.y = Math.PI / 6;
      scene.add(friendHitBox);

      const blockyFriendPets: Array<{ mesh: THREE.Group; cx: number; cz: number; phase: number }> = [];
      let petCount = 1;
      let pandaCount = 0;
      let giraffeCount = 0;
      let hasPickaxe = false;
      let hasNetherite = false;

      // 4 Gold Treasure Chests hidden around the Expanded Quarry
      const chestCoords: Array<[number, number]> = [
        [-18.5, -12.0],
        [18.5, -12.0],
        [18.5, 16.5],
        [-18.5, 16.5]
      ];
      const chests = chestCoords.map(([cx, cz]) => {
        const ch = buildTreasureChest();
        ch.position.set(cx, 0.14, cz);
        scene.add(ch);
        return { mesh: ch, x: cx, z: cz, opened: false };
      });

      const buyBlockyItem = (kind: 'panda' | 'giraffe' | 'pickaxe' | 'netherite' | 'heart') => {
        if (kind === 'pickaxe' || kind === 'netherite') {
          const isNether = kind === 'netherite';
          const cost = isNether ? 75 : 45;
          if ((isNether && hasNetherite) || (!isNether && hasPickaxe)) {
            setFeedback({ text: `Du äger redan ${isNether ? 'Netheritehackan' : 'Diamanthackan'}!`, ok: true });
            return;
          }
          if (getCoins() < cost) {
            setFeedback({ text: `Behöver ${cost} mynt för ${isNether ? 'Netheritehacka' : 'Diamanthacka'}!`, ok: false });
            return;
          }
          addCoins(-cost);
          if (isNether) hasNetherite = true;
          hasPickaxe = true;
          setBlockyStoreInfo({ pandas: pandaCount, giraffes: giraffeCount, pickaxe: hasPickaxe, netherite: hasNetherite });
          playSfx('win', mutedRef.current);
          spawnSparks3D(miner.group.position, isNether ? 0xa855f7 : 0x38bdf8, 20);
          setFeedback({
            text: isNether
              ? '🔥 Netheritehacka smidd! Supersnabb & +6 extra mynt per malm!'
              : '⛏️ Diamanthacka köpt! Snabbare gång & +2 extra mynt per malm!',
            ok: true
          });
          return;
        }
        if (kind === 'heart') {
          const maxLives = extraLifeRef.current ? 4 : 3;
          if (lives >= maxLives) {
            setFeedback({ text: 'Du har redan fulla liv!', ok: true });
            return;
          }
          if (getCoins() < 25) {
            setFeedback({ text: 'Behöver 25 mynt för Hjärt-dryck!', ok: false });
            return;
          }
          addCoins(-25);
          lives = Math.min(maxLives, lives + 1);
          onScoreChange(score, lives, streak);
          playSfx('win', mutedRef.current);
          spawnSparks3D(miner.group.position, 0x4ade80, 14);
          setFeedback({ text: '❤️ +1 liv återställt!', ok: true });
          return;
        }
        const price = kind === 'giraffe' ? 35 : 20;
        if (getCoins() < price) {
          setFeedback({
            text: `Behöver ${price} mynt för ${kind === 'giraffe' ? 'Giraff' : 'Panda'}!`,
            ok: false
          });
          return;
        }
        addCoins(-price);
        const pet = buildFarmPet(kind);
        const px = -11.5 + blockyFriendPets.length * 2.5;
        const pz = 15.8;
        pet.position.set(px, 0.14, pz);
        scene.add(pet);
        blockyFriendPets.push({ mesh: pet, cx: px, cz: pz, phase: blockyFriendPets.length * 1.5 });
        petCount += 1;
        if (kind === 'panda') pandaCount += 1;
        else giraffeCount += 1;
        setBlockyPets(petCount);
        setBlockyStoreInfo({ pandas: pandaCount, giraffes: giraffeCount, pickaxe: hasPickaxe, netherite: hasNetherite });
        playSfx('win', mutedRef.current);
        spawnSparks3D(pet.position, 0x5eead4, 16);
        setFeedback({
          text: `${kind === 'giraffe' ? '🦒 Giraff' : '🐼 Panda'} blev din vän! +${kind === 'giraffe' ? 5 : 3} bonusmynt per rätt!`,
          ok: true
        });
      };

      onShopBuy = (item) => {
        if (item === 'panda' || item === 'giraffe' || item === 'pickaxe' || item === 'netherite' || item === 'heart') {
          buyBlockyItem(item as 'panda' | 'giraffe' | 'pickaxe' | 'netherite' | 'heart');
        }
      };

      onGameAdmin = (cmd) => {
        if (cmd === 'blocky-max' || cmd === 'abuse-blocky' || cmd.startsWith('abuse-')) {
          hasPickaxe = true;
          hasNetherite = true;
          (['panda', 'panda', 'giraffe', 'giraffe'] as const).forEach((kind) => {
            const pet = buildFarmPet(kind);
            const px = -11.5 + blockyFriendPets.length * 2.5;
            const pz = 15.8;
            pet.position.set(px, 0.14, pz);
            scene.add(pet);
            blockyFriendPets.push({ mesh: pet, cx: px, cz: pz, phase: blockyFriendPets.length * 1.5 });
            petCount += 1;
            if (kind === 'panda') pandaCount += 1;
            else giraffeCount += 1;
          });
          rareVeins.forEach((rv) => {
            rv.active = true;
            rv.mesh.visible = true;
          });
          lives = Math.max(lives, 10);
          if (cmd !== 'blocky-max') {
            score += 500;
            addCoins(50);
          }
          setBlockyPets(petCount);
          setBlockyStoreInfo({ pandas: pandaCount, giraffes: giraffeCount, pickaxe: hasPickaxe, netherite: hasNetherite });
          onScoreChange(score, lives, streak);
          spawnSparks3D(miner.group.position, 0xa855f7, 24);
          playSfx('win', mutedRef.current);
          setFeedback({ text: '👑 OWNER ADMIN ABUSE! Netherite, djurregn & +500p / +50 Mynt!', ok: true });
          return { ok: true, text: '👑 Admin gav Netheritehacka + 2 Pandor & 2 Giraffer + Malmregn!' };
        }
        if (cmd === 'solve') {
          registerRight(_vec3.copy(miner.group.position).setY(1.6), '👑 Admin Diamant!');
          if (!ended) syncOres();
          return { ok: true, text: '👑 Admin löste matteblocket!' };
        }
        return null;
      };

      // Minecraft Sizzling Creeper Danger Event
      const creeper = buildCreeperModel();
      creeper.group.position.set(0, 0, -20);
      creeper.group.visible = false;
      scene.add(creeper.group);
      let creeperActive = false;
      let creeperTimer = 0;
      let creeperSpawnCooldown = 16.0;

      const defuseCreeper = () => {
        if (!creeperActive) return;
        creeperActive = false;
        creeper.group.visible = false;
        creeperSpawnCooldown = 25.0;
        addCoins(30);
        score += 35;
        onScoreChange(score, lives, streak);
        playSfx('win', mutedRef.current);
        spawnSparks3D(creeper.group.position, 0x22c55e, 26);
        setFeedback({ text: '💥 CREEPER DESARMERAD! +30 Mynt & Krut! 💣', ok: true });
      };

      let pickSwing = 0;
      let walkTarget: THREE.Vector3 | null = null;
      const shiftMax = Math.max(6, Math.round(16 * diff.timeMult));
      let shiftLeft = shiftMax;
      setTimerHud({ left: shiftLeft, max: shiftMax });

      camera.position.set(0, 8.2, 24);
      camera.lookAt(0, 1.2, 8);

      const syncOres = () => {
        shiftLeft = shiftMax;
        setTimerHud({ left: shiftLeft, max: shiftMax });
        oreNodes.forEach((b, idx) => {
          b.val = currentQ.choices[idx];
          updateSignMesh(b.cube, String(b.val), {
            bg: oreColors[idx % oreColors.length],
            fg: '#ffffff',
            border: '#5eead4'
          });
        });
      };
      onQuestionSync = () => {
        if (!ended) syncOres();
      };

      const mineOre = (idx: number) => {
        if (ended || idx < 0 || idx >= oreNodes.length) return;
        pickSwing = 0.35;
        const b = oreNodes[idx];
        if (adminNoMathRef.current || b.val === currentQ.answer) {
          const petBonus = pandaCount * 3 + giraffeCount * 5 + (hasNetherite ? 6 : hasPickaxe ? 2 : 0);
          if (petBonus > 0) addCoins(petBonus);
          registerRight(
            _vec3.set(b.x, 1.6, b.z),
            petBonus > 0 ? `Diamant! (+${petBonus} bonus)` : 'Diamant!'
          );
        } else {
          registerWrong(_vec3.set(b.x, 1.6, b.z));
        }
        if (!ended) syncOres();
      };

      const findNearestOre = (): number => {
        let best = -1;
        let bestD = 3.2;
        oreNodes.forEach((b, idx) => {
          const d = Math.hypot(miner.group.position.x - b.x, miner.group.position.z - b.z);
          if (d < bestD) {
            bestD = d;
            best = idx;
          }
        });
        return best;
      };

      onInteractAction = () => {
        if (blockyStoreRef.current) return;
        if (creeperActive && Math.hypot(miner.group.position.x - creeper.group.position.x, miner.group.position.z - creeper.group.position.z) < 4.5) {
          defuseCreeper();
          return;
        }
        if (Math.hypot(miner.group.position.x - -14.5, miner.group.position.z - 14.5) < 3.8) {
          walkTarget = null;
          setBlockyStoreOpen(true);
          return;
        }
        const idx = findNearestOre();
        if (idx >= 0) mineOre(idx);
      };

      onKeyAction = (k) => {
        if (k === 'Escape') {
          setBlockyStoreOpen(false);
          return;
        }
        const l = k.toLowerCase();
        if (l === 'b') {
          setBlockyStoreOpen((v) => !v);
          return;
        }
        if (blockyStoreRef.current) return;
        if (l === ' ' || l === 'e') onInteractAction();
        const num = Number(k);
        if (num >= 1 && num <= 9) mineOre(num - 1);
      };

      let pendingBlockyTarget: { type: 'shop' } | { type: 'ore'; idx: number } | null = null;

      onPointerDownScene = (ev) => {
        if (blockyStoreRef.current) return;
        getNDC(ev);
        raycaster.setFromCamera(_vec2, camera);
        const stallHits = raycaster.intersectObject(friendHitBox, false);
        if (stallHits.length > 0) {
          if (Math.hypot(miner.group.position.x - -14.5, miner.group.position.z - 14.5) <= 4.0) {
            walkTarget = null;
            pendingBlockyTarget = null;
            setBlockyStoreOpen(true);
          } else {
            walkTarget = new THREE.Vector3(-13.2, 0, 12.8);
            pendingBlockyTarget = { type: 'shop' };
          }
          return;
        }
        const hits = raycaster.intersectObjects(
          oreNodes.map((b) => b.cube),
          false
        );
        if (hits.length > 0) {
          const idx = hits[0].object.userData.blockIdx as number;
          const b = oreNodes[idx];
          if (Math.hypot(miner.group.position.x - b.x, miner.group.position.z - b.z) <= 3.6) {
            pendingBlockyTarget = null;
            mineOre(idx);
          } else {
            walkTarget = new THREE.Vector3(b.x, 0, b.z);
            pendingBlockyTarget = { type: 'ore', idx };
          }
          return;
        }
        const hitPt = new THREE.Vector3();
        if (raycaster.ray.intersectPlane(_groundPlane, hitPt)) {
          hitPt.x = THREE.MathUtils.clamp(hitPt.x, -30.5, 30.5);
          hitPt.z = THREE.MathUtils.clamp(hitPt.z, -30.5, 30.5);
          walkTarget = hitPt;
          pendingBlockyTarget = null;
        }
      };

      let mmTick = 0;
      onUpdate = (dt, elapsed) => {
        const shopPaused = blockyStoreRef.current;
        let vx = 0;
        let vz = 0;
        if (!shopPaused) {
          let inX = 0;
          let inZ = 0;
          if (heldKeys.has('arrowleft') || heldKeys.has('a')) inX -= 1;
          if (heldKeys.has('arrowright') || heldKeys.has('d')) inX += 1;
          if (heldKeys.has('arrowup') || heldKeys.has('w')) inZ -= 1;
          if (heldKeys.has('arrowdown') || heldKeys.has('s')) inZ += 1;

          const spd = (hasNetherite ? 12.0 : hasPickaxe ? 10.2 : 8.2) * (adminSpeedRef.current ? 1.65 : 1);
          if (inX !== 0 || inZ !== 0) {
            walkTarget = null;
            pendingBlockyTarget = null;
            const len = Math.hypot(inX, inZ);
            const nx = inX / len;
            const nz = inZ / len;
            const oy = getOrbitYaw();
            const cos = Math.cos(oy);
            const sin = Math.sin(oy);
            vx = (nx * cos + nz * sin) * spd;
            vz = (-nx * sin + nz * cos) * spd;
          } else if (walkTarget) {
            const dx = walkTarget.x - miner.group.position.x;
            const dz = walkTarget.z - miner.group.position.z;
            const dist = Math.hypot(dx, dz);
            const stopDist = pendingBlockyTarget?.type === 'ore' ? 2.4 : Math.max(0.35, spd * dt * 1.15);
            if (dist > stopDist) {
              const stepSpd = Math.min(spd, dist / Math.max(dt, 0.001));
              vx = (dx / dist) * stepSpd;
              vz = (dz / dist) * stepSpd;
            } else {
              walkTarget = null;
              if (pendingBlockyTarget?.type === 'shop') {
                pendingBlockyTarget = null;
                setBlockyStoreOpen(true);
              } else if (pendingBlockyTarget?.type === 'ore') {
                const targetIdx = pendingBlockyTarget.idx;
                pendingBlockyTarget = null;
                mineOre(targetIdx);
              }
            }
          }
        }

        animateThirdPersonHero(miner, vx, vz, dt, elapsed, 30.5);
        const mcAng = elapsed * 0.35;
        minecartGroup.position.set(Math.cos(mcAng) * 25, 0.16, Math.sin(mcAng) * 25);
        minecartGroup.rotation.y = -mcAng;
        for (const st of blockyStars) {
          if (st.timer > 0) {
            st.timer -= dt;
            if (st.timer <= 0) st.mesh.visible = true;
          } else {
            st.mesh.rotation.y += dt * 2.4;
            if (Math.hypot(miner.group.position.x - st.mesh.position.x, miner.group.position.z - st.mesh.position.z) < 1.9) {
              st.timer = 15;
              st.mesh.visible = false;
              score += 40;
              addCoins(4);
              onScoreChange(score, lives, streak);
              playSfx('win', mutedRef.current);
              spawnSparks3D(st.mesh.position, 0x38bdf8, 16);
              setFeedback({ text: '💎 Gruvkristall! +40p +4🪙', ok: true });
            }
          }
        }
        if (pickSwing > 0) {
          pickSwing -= dt;
          miner.rightArm.rotation.x = -Math.sin((pickSwing / 0.35) * Math.PI) * 1.4;
        }

        const pTargetX = miner.group.position.x + Math.cos(elapsed * 2.2) * 1.1;
        const pTargetZ = miner.group.position.z + Math.sin(elapsed * 2.2) * 1.1;
        parrot.group.position.x = THREE.MathUtils.damp(parrot.group.position.x, pTargetX, 6, dt);
        parrot.group.position.z = THREE.MathUtils.damp(parrot.group.position.z, pTargetZ, 6, dt);
        parrot.group.position.y = 2.35 + Math.sin(elapsed * 5) * 0.18;
        parrot.wingL.rotation.x = Math.sin(elapsed * 14) * 0.5;
        parrot.wingR.rotation.x = -Math.sin(elapsed * 14) * 0.5;
        parrot.group.rotation.y = miner.group.rotation.y - Math.PI / 2;

        blockyFriendPets.forEach((fp, idx) => {
          const a = elapsed * 0.8 + fp.phase;
          const nx = fp.cx + Math.cos(a) * 1.4;
          const nz = fp.cz + Math.sin(a) * 1.4;
          fp.mesh.rotation.y = Math.atan2(nx - fp.mesh.position.x, nz - fp.mesh.position.z);
          fp.mesh.position.set(nx, 0.14 + Math.abs(Math.sin(elapsed * 6 + idx)) * 0.08, nz);
        });

        // Rare Ore Veins pickup & respawn
        rareVeins.forEach((rv, idx) => {
          if (!rv.active) {
            if (elapsed >= rv.respawnAt) {
              rv.active = true;
              rv.mesh.visible = true;
            }
            return;
          }
          rv.mesh.rotation.y = elapsed * 1.5 + idx;
          if (Math.hypot(miner.group.position.x - rv.x, miner.group.position.z - rv.z) < 1.8) {
            rv.active = false;
            rv.mesh.visible = false;
            rv.respawnAt = elapsed + 16;
            pickSwing = 0.35;
            const mutMult = ownerForceMutationsRef.current ? 5 : 1;
            const gainedCoins = rv.coins * mutMult;
            addCoins(gainedCoins);
            score += gainedCoins * 2;
            onScoreChange(score, lives, streak);
            playSfx('win', mutedRef.current);
            spawnSparks3D(_vec3.set(rv.x, 1.0, rv.z), ownerForceMutationsRef.current ? 0xd946ef : rv.col, 16);
            setFeedback({
              text: ownerForceMutationsRef.current
                ? `🌌 KOSMISK MUTERAD ${rv.name}! +${gainedCoins} mynt (×5)!`
                : `⛏️ Bröt ${rv.name}! +${gainedCoins} mynt!`,
              ok: true
            });
          }
        });

        chests.forEach((ch) => {
          if (ch.opened) return;
          if (Math.hypot(miner.group.position.x - ch.x, miner.group.position.z - ch.z) < 1.75) {
            ch.opened = true;
            ch.mesh.visible = false;
            const mutMult = ownerForceMutationsRef.current ? 5 : 1;
            const chestCoins = 20 * mutMult;
            addCoins(chestCoins);
            score += 30 * mutMult;
            onScoreChange(score, lives, streak);
            playSfx('win', mutedRef.current);
            spawnSparks3D(_vec3.set(ch.x, 0.8, ch.z), ownerForceMutationsRef.current ? 0xd946ef : 0xfacc15, 16);
            setFeedback({
              text: ownerForceMutationsRef.current
                ? `🌈 KOSMISK SKATTKISTA! +${chestCoins} mynt & +${30 * mutMult} poäng!`
                : 'Skattkista öppnad! +20 mynt & +30 poäng!',
              ok: true
            });
          }
        });

        const camEase = 1 - Math.exp(-7 * dt);
        _camTarget.set(miner.group.position.x, 6.8, miner.group.position.z + 9.4);
        camera.position.lerp(_camTarget, camEase);
        _lookTarget.set(miner.group.position.x, 1.3, miner.group.position.z - 1.5);
        _smoothLook.lerp(_lookTarget, camEase);
        camera.lookAt(_smoothLook);

        lavaMat.emissiveIntensity = 0.5 + Math.sin(elapsed * 4) * 0.15;
        if (!shopPaused) {
          if (!creeperActive) {
            creeperSpawnCooldown -= dt;
            if (creeperSpawnCooldown <= 0) {
              creeperActive = true;
              creeperTimer = 9.0;
              const spawnAng = Math.random() * Math.PI * 2;
              creeper.group.position.set(Math.cos(spawnAng) * 16, 0, Math.sin(spawnAng) * 16);
              creeper.group.visible = true;
              playSfx('shoot', mutedRef.current);
              setFeedback({ text: '⚠️ SIZZLING CREEPER NÄRMAR SIG! Desarmera med E/Mellanslag!', ok: false });
            }
          } else {
            creeperTimer -= dt;
            const cdx = miner.group.position.x - creeper.group.position.x;
            const cdz = miner.group.position.z - creeper.group.position.z;
            const cDist = Math.hypot(cdx, cdz);
            if (cDist > 0.8) {
              creeper.group.position.x += (cdx / cDist) * 3.5 * dt;
              creeper.group.position.z += (cdz / cDist) * 3.5 * dt;
              creeper.group.rotation.y = Math.atan2(cdx, cdz);
            }
            const flashRate = Math.max(4, 18 - creeperTimer * 1.8);
            const isWhite = Math.sin(elapsed * flashRate) > 0;
            creeper.bodyMat.color.setHex(isWhite ? 0xffffff : 0x22c55e);
            creeper.group.scale.set(1 + (9.0 - creeperTimer) * 0.04, 1 + (9.0 - creeperTimer) * 0.05, 1);

            if (creeperTimer <= 0 || cDist < 1.1) {
              creeperActive = false;
              creeper.group.visible = false;
              creeperSpawnCooldown = 22.0;
              playSfx('wrong', mutedRef.current);
              spawnSparks3D(creeper.group.position, 0xef4444, 32);
              registerWrong(_vec3.copy(miner.group.position).setY(1.4), '💥 BOOM! Creeper exploderade!');
              if (!ended) syncOres();
            }
          }
        }

        const nearShop = Math.hypot(miner.group.position.x - -14.5, miner.group.position.z - 14.5) < 3.8;
        const nearCreeper = creeperActive && Math.hypot(miner.group.position.x - creeper.group.position.x, miner.group.position.z - creeper.group.position.z) < 4.5;
        const near = findNearestOre();
        oreNodes.forEach((b, idx) => {
          b.cube.rotation.y += dt * 0.7;
          b.ring.visible = idx === near;
        });
        if (shopPaused) {
          setProximityHint(null);
        } else if (nearCreeper) {
          setProximityHint('⚠️ [E / Mellanslag] DESARMERA CREEPER! (+30 Mynt)');
        } else if (nearShop) {
          setProximityHint('[E / Mellanslag] Öppna Djurvän-butiken');
        } else {
          setProximityHint(
            near >= 0
              ? `Tryck Mellanslag eller klicka på blocket (${oreNodes[near].val}) för att hugga!`
              : null
          );
        }

        mmTick += dt;
        if (!shopPaused) {
          shiftLeft -= dt;
          if (shiftLeft <= 0) {
            shiftLeft = shiftMax;
            registerWrong(_vec3.copy(miner.group.position).setY(1.5), 'Tiden tog slut!');
            if (!ended) syncOres();
          }
        }
        if (mmTick >= 0.1) {
          mmTick = 0;
          setTimerHud({ left: Math.max(0, shiftLeft), max: shiftMax });
          setMinimap({
            range: 32,
            playerX: miner.group.position.x,
            playerZ: miner.group.position.z,
            playerYaw: miner.group.rotation.y,
            dots: [
              { x: -14.5, z: 14.5, color: '#0d9488', size: 6 },
              ...chests.filter((c) => !c.opened).map((c) => ({ x: c.x, z: c.z, color: '#facc15', size: 5 })),
              ...rareVeins.filter((r) => r.active).map((r) => ({ x: r.x, z: r.z, color: '#c084fc', size: 4 })),
              ...oreNodes.map((b) => ({ x: b.x, z: b.z, color: '#5eead4', size: 4 }))
            ]
          });
        }
      };
      getPlayerPose = () => ({
        x: miner.group.position.x,
        y: miner.group.position.y,
        z: miner.group.position.z,
        yaw: miner.group.rotation.y
      });
    }

    // =========================================================================
    // 3. MULTIPLICATION MAGE — ROBLOX BLADE BALL & CASTLE SIEGE ARENA
    // =========================================================================
    else if (slug === 'mage-3x3') {
      camera.position.set(0, 7.2, 10.6);
      _smoothLook.set(0, 1.3, -3.5);
      camera.lookAt(_smoothLook);
      addGradientSkyDome(scene, {
        topColor: '#090418',
        midColor: '#312e81',
        horizonColor: '#6d28d9',
        stars: true,
        nebulaColor: 'rgba(167,139,250,0.34)'
      });
      const grassTex = makeGrassTexture(maxAnisotropy);
      grassTex.repeat.set(10, 10);
      const valley = new THREE.Mesh(
        new THREE.PlaneGeometry(220, 220),
        new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.9 })
      );
      valley.rotation.x = -Math.PI / 2;
      valley.position.y = -0.3;
      scene.add(valley);
      addScenicHorizonRing(scene, {
        theme: 'cosmic',
        innerRadius: 42,
        outerRadius: 94,
        count: 46,
        includeClouds: false
      });

      // Animated Moat Water & Expanded Stone Courtyard (38x26) + Bridge
      const moatTex = makeWaterTexture('#0369a1', '#7dd3fc', maxAnisotropy);
      moatTex.repeat.set(16, 2);
      const moat = new THREE.Mesh(
        new THREE.PlaneGeometry(160, 12),
        new THREE.MeshPhysicalMaterial({ map: moatTex, color: 0x38bdf8, roughness: 0.14, clearcoat: 0.9 })
      );
      moat.rotation.x = -Math.PI / 2;
      moat.position.set(0, -0.1, -9.5);
      scene.add(moat);

      const castleStoneTex = makeStonePathTexture(maxAnisotropy);
      castleStoneTex.repeat.set(7, 5);
      const courtyard = new THREE.Mesh(
        new THREE.BoxGeometry(38, 0.4, 26),
        new THREE.MeshStandardMaterial({ map: castleStoneTex, color: 0x94a3b8, roughness: 0.82 })
      );
      courtyard.position.set(0, -0.1, 6.2);
      courtyard.receiveShadow = true;
      scene.add(courtyard);

      const arcaneRing = new THREE.Mesh(
        new THREE.RingGeometry(4.2, 4.7, 32),
        new THREE.MeshBasicMaterial({ color: 0xa855f7, side: THREE.DoubleSide })
      );
      arcaneRing.rotation.x = -Math.PI / 2;
      arcaneRing.position.set(0, 0.12, 6.2);
      scene.add(arcaneRing);

      const bridge = new THREE.Mesh(
        new THREE.BoxGeometry(6.4, 0.4, 20),
        new THREE.MeshStandardMaterial({ map: castleStoneTex, color: 0xcbd5e1, roughness: 0.78 })
      );
      bridge.position.set(0, -0.1, -12);
      scene.add(bridge);

      const towerMat = new THREE.MeshStandardMaterial({ map: castleStoneTex, color: 0x94a3b8, roughness: 0.82 });
      const towerCrystals: THREE.Mesh[] = [];
      for (const [tx, tz] of [[-18.5, -5.5], [18.5, -5.5], [-18.5, 13.5], [18.5, 13.5]] as const) {
        const t = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.2, 7.6, 12), towerMat);
        t.position.set(tx, 3.6, tz);
        const cap = new THREE.Mesh(
          new THREE.ConeGeometry(2.4, 2.8, 12),
          new THREE.MeshStandardMaterial({ color: 0x5b21b6, roughness: 0.45 })
        );
        cap.position.set(tx, 8.6, tz);
        const spire = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.6, 0),
          new THREE.MeshStandardMaterial({ color: 0xc084fc, emissive: 0xa855f7, emissiveIntensity: 0.65, roughness: 0.25 })
        );
        spire.position.set(tx, 10.7, tz);
        scene.add(t, cap, spire);
        towerCrystals.push(spire);
      }

      const mageStars: Array<{ mesh: THREE.Group; timer: number }> = [];
      for (const [sx, sz] of [[-14.5, 2.0], [14.5, 2.0], [-14.5, 11.5], [14.5, 11.5]] as const) {
        const star = buildBonusStarPickup(0xa855f7);
        star.position.set(sx, 1.2, sz);
        scene.add(star);
        mageStars.push({ mesh: star, timer: 0 });
      }

      for (let i = 0; i < 20; i++) {
        const tree = buildPineTree(1.25);
        tree.position.set(-30 + i * 3.2, -0.3, -22 - (i % 2) * 2.8);
        scene.add(tree);
      }

      // 4 Glowing Magic Rune Pads spaced nicely across Courtyard
      const runeXs = [-7.8, -2.6, 2.6, 7.8];
      const runeNodes: Array<{ x: number; z: number; val: number; sign: THREE.Mesh; ring: THREE.Mesh }> = [];
      runeXs.forEach((rx, idx) => {
        const rz = 2.0;
        const pad = new THREE.Mesh(
          new THREE.CylinderGeometry(1.15, 1.25, 0.22, 16),
          new THREE.MeshStandardMaterial({ color: 0x312e81, roughness: 0.4 })
        );
        pad.position.set(rx, 0.18, rz);
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(0.98, 1.25, 20),
          new THREE.MeshBasicMaterial({ color: 0xa78bfa, side: THREE.DoubleSide })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(rx, 0.31, rz);
        const sign = new THREE.Mesh(
          new THREE.BoxGeometry(1.3, 1.05, 0.25),
          new THREE.MeshStandardMaterial({
            map: makeNumberTexture(String(currentQ.choices[idx]), {
              bg: '#4c1d95',
              fg: '#ffffff',
              border: '#c4b5fd',
              anisotropy: maxAnisotropy
            }),
            roughness: 0.3
          })
        );
        sign.position.set(rx, 1.45, rz);
        scene.add(pad, ring, sign);
        runeNodes.push({ x: rx, z: rz, val: currentQ.choices[idx], sign, ring });
      });

      const mageSlot = getMyRoomSlot(slug) % 6;
      const mage = buildMageActor();
      mage.group.position.set((mageSlot - 2.5) * 2.2, 0, 8.8);
      mage.group.rotation.y = Math.PI;
      scene.add(mage.group);

      const magicStall = buildShopStall('MAGIBUTIK', 0x7c3aed, '#312e81', maxAnisotropy);
      magicStall.position.set(-11.5, 0, 8.8);
      magicStall.rotation.y = Math.PI / 5;
      scene.add(magicStall);
      const magicHitBox = new THREE.Mesh(
        new THREE.BoxGeometry(3.8, 3.6, 2.8),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      magicHitBox.position.set(-11.5, 1.8, 8.8);
      magicHitBox.rotation.y = Math.PI / 5;
      scene.add(magicHitBox);

      const mageChests = [
        [-11.8, -1.5],
        [11.8, -1.5]
      ].map(([cx, cz]) => {
        const ch = buildTreasureChest();
        ch.position.set(cx, 0.1, cz);
        scene.add(ch);
        return { mesh: ch, x: cx, z: cz, opened: false };
      });

      const MAGE_REALMS = ['Skogsriket', 'Ökenlandet', 'Drakborgen', 'Stjärnriket'];
      const REALM_GROUND = [0x15803d, 0xd97706, 0x334155, 0x312e81];
      let hasWand = false;
      let hasShield = false;
      let hasBoots = false;
      let mageWins = 0;

      const buyMageUpgrade = (item: 'wand' | 'shield' | 'boots' | 'heart') => {
        if (item === 'wand') {
          if (hasWand) {
            setFeedback({ text: 'Du har redan Eldstaven aktiv!', ok: true });
            return;
          }
          if (getCoins() < 20) {
            setFeedback({ text: 'Behöver 20 mynt för Eldstav!', ok: false });
            return;
          }
          addCoins(-20);
          hasWand = true;
          setMageStoreInfo({ hasWand, hasShield, hasBoots });
          playSfx('win', mutedRef.current);
          spawnSparks3D(_vec3.copy(mage.group.position).setY(1.6), 0xf97316, 16);
          setFeedback({ text: 'Eldstav köpt! +5 bonusmynt på varje besvärjelse!', ok: true });
        } else if (item === 'shield') {
          if (hasShield) {
            setFeedback({ text: 'Du har redan en aktiv Is-sköld!', ok: true });
            return;
          }
          if (getCoins() < 25) {
            setFeedback({ text: 'Behöver 25 mynt för Is-sköld!', ok: false });
            return;
          }
          addCoins(-25);
          hasShield = true;
          setMageStoreInfo({ hasWand, hasShield, hasBoots });
          playSfx('win', mutedRef.current);
          spawnSparks3D(_vec3.copy(mage.group.position).setY(1.6), 0x38bdf8, 16);
          setFeedback({ text: 'Is-sköld köpt! Skyddar mot 1 goblinträff!', ok: true });
        } else if (item === 'boots') {
          if (hasBoots) {
            setFeedback({ text: 'Du bär redan Blixtstövlarna!', ok: true });
            return;
          }
          if (getCoins() < 35) {
            setFeedback({ text: 'Behöver 35 mynt för Blixtstövlar!', ok: false });
            return;
          }
          addCoins(-35);
          hasBoots = true;
          setMageStoreInfo({ hasWand, hasShield, hasBoots });
          playSfx('win', mutedRef.current);
          spawnSparks3D(_vec3.copy(mage.group.position).setY(1.6), 0xfacc15, 16);
          setFeedback({ text: '⚡ Blixtstövlar köpta! Spring 35% snabbare mellan runor!', ok: true });
        } else {
          const maxLives = extraLifeRef.current ? 4 : 3;
          if (lives >= maxLives) {
            setFeedback({ text: 'Du har redan fulla liv!', ok: true });
            return;
          }
          if (getCoins() < 25) {
            setFeedback({ text: 'Behöver 25 mynt för Helande Dryck!', ok: false });
            return;
          }
          addCoins(-25);
          lives = Math.min(maxLives, lives + 1);
          onScoreChange(score, lives, streak);
          playSfx('win', mutedRef.current);
          spawnSparks3D(_vec3.copy(mage.group.position).setY(1.6), 0x4ade80, 14);
          setFeedback({ text: '💖 Helande Dryck gav +1 liv!', ok: true });
        }
      };

      onShopBuy = (item) => {
        if (item === 'wand' || item === 'shield' || item === 'boots' || item === 'heart') {
          buyMageUpgrade(item);
        }
      };

      onGameAdmin = (cmd) => {
        if (cmd === 'mage-max' || cmd === 'abuse-mage' || cmd.startsWith('abuse-')) {
          hasWand = true;
          hasShield = true;
          hasBoots = true;
          lives = Math.max(lives, 10);
          if (cmd !== 'mage-max') {
            score += 450;
            addCoins(40);
          }
          setMageStoreInfo({ hasWand, hasShield, hasBoots });
          onScoreChange(score, lives, streak);
          spawnSparks3D(_vec3.copy(mage.group.position).setY(1.6), 0xa855f7, 24);
          playSfx('win', mutedRef.current);
          setFeedback({ text: '👑 OWNER ADMIN ABUSE! Magiskt Elementar-kit + +450p & +40 Mynt!', ok: true });
          return { ok: true, text: '👑 Admin gav Eldstav, Is-sköld & Blixtstövlar!' };
        }
        if (cmd === 'solve') {
          onAnswerInput(currentQ.answer);
          return { ok: true, text: '👑 Admin kastade rätt besvärjelse!' };
        }
        return null;
      };

      // Goblin King + 2 Flanking Raiders
      const goblin = buildGoblinMonster();
      goblin.scale.setScalar(1.25);
      goblin.position.set(0, 0, -17.5);
      scene.add(goblin);

      const minionL = buildGoblinMonster();
      minionL.scale.setScalar(0.82);
      minionL.position.set(-1.9, 0, -19.2);
      const minionR = buildGoblinMonster();
      minionR.scale.setScalar(0.82);
      minionR.position.set(1.9, 0, -19.2);
      scene.add(minionL, minionR);

      // Authentic Roblox Blade Ball Homing Sphere (parry with Space / E!)
      const bladeBall = buildBladeBall();
      bladeBall.position.set(0, 1.35, -14.0);
      scene.add(bladeBall);
      let ballDirToPlayer = true;
      let ballSpeed = 6.2;

      const fireball = new THREE.Mesh(
        new THREE.SphereGeometry(0.38, 14, 12),
        new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xfde047, emissiveIntensity: 0.65 })
      );
      fireball.visible = false;
      scene.add(fireball);
      let fireProgress = -1;
      let fireStart = new THREE.Vector3();
      let runeCooldown = 0;

      const syncRunes = () => {
        runeNodes.forEach((rn, idx) => {
          rn.val = currentQ.choices[idx];
          updateSignMesh(rn.sign, String(rn.val), {
            bg: '#4c1d95',
            fg: '#ffffff',
            border: '#c4b5fd'
          });
        });
      };
      onQuestionSync = () => {
        if (!ended) syncRunes();
      };

      onAnswerInput = (val) => {
        if (ended || mageStoreRef.current) return;
        if (adminNoMathRef.current || val === currentQ.answer) {
          fireStart.copy(mage.group.position).setY(1.8);
          fireProgress = 0;
          fireball.visible = true;
          ballDirToPlayer = false;
          ballSpeed = Math.min(18, ballSpeed + 0.8);
          mageWins += 1;
          if (hasWand) addCoins(5);
          const realmIdx = Math.min(MAGE_REALMS.length - 1, Math.floor(mageWins / 4));
          const realmName = MAGE_REALMS[realmIdx];
          setMageRealm(realmName);
          (valley.material as THREE.MeshStandardMaterial).color.setHex(REALM_GROUND[realmIdx]);
          registerRight(
            _vec3.copy(goblin.position).setY(1.2),
            mageWins % 4 === 0 ? `Nytt rike: ${realmName}!` : hasWand ? 'Eldstav!' : 'Rätt!'
          );
          goblin.position.z = -17.5;
          minionL.position.z = -19.2;
          minionR.position.z = -19.2;
        } else {
          if (hasShield) {
            hasShield = false;
            setMageStoreInfo({ hasWand, hasShield, hasBoots });
            playSfx('jump', mutedRef.current);
            spawnSparks3D(_vec3.copy(mage.group.position).setY(1.5), 0x38bdf8, 16);
            setFeedback({ text: `Is-skölden räddade dig! Rätt: ${currentQ.answer}`, ok: false });
            currentQ = generateMathQuestion(tablesRef.current, choiceCount);
            setQuestion(currentQ);
          } else {
            registerWrong(_vec3.copy(mage.group.position).setY(1.5), `Fel! ${currentQ.a} × ${currentQ.b} = ${currentQ.answer}`);
          }
          goblin.position.z = -17.5;
          minionL.position.z = -19.2;
          minionR.position.z = -19.2;
        }
        if (!ended) syncRunes();
      };

      let mageWalkTarget: THREE.Vector3 | null = null;
      let pendingMageShop = false;

      onInteractAction = () => {
        if (mageStoreRef.current) return;
        if (Math.hypot(mage.group.position.x - -11.5, mage.group.position.z - 8.8) < 3.8) {
          mageWalkTarget = null;
          pendingMageShop = false;
          setMageStoreOpen(true);
          return;
        }
        const ballDist = Math.hypot(mage.group.position.x - bladeBall.position.x, mage.group.position.z - bladeBall.position.z);
        if (ballDirToPlayer && ballDist < 4.5) {
          ballDirToPlayer = false;
          ballSpeed = Math.min(20, ballSpeed + 1.4);
          score += 25;
          addCoins(10);
          onScoreChange(score, lives, streak);
          playSfx('win', mutedRef.current);
          spawnSparks3D(bladeBall.position, 0xfde047, 16);
          spawnSparks3D(bladeBall.position, 0x38bdf8, 12);
          setFeedback({ text: `⚔️ PARERAD! (${ballSpeed.toFixed(1)} m/s) +25p & +10 Mynt!`, ok: true });
        }
      };

      onKeyAction = (k) => {
        if (k === 'Escape') {
          setMageStoreOpen(false);
          return;
        }
        const l = k.toLowerCase();
        if (l === 'b') {
          setMageStoreOpen((v) => !v);
          return;
        }
        if (mageStoreRef.current) return;
        if (k === ' ' || l === 'e') onInteractAction();
      };

      onPointerDownScene = (ev) => {
        if (mageStoreRef.current) return;
        getNDC(ev);
        raycaster.setFromCamera(_vec2, camera);
        const stallHits = raycaster.intersectObject(magicHitBox, false);
        if (stallHits.length > 0) {
          if (Math.hypot(mage.group.position.x - -11.5, mage.group.position.z - 8.8) <= 4.0) {
            mageWalkTarget = null;
            pendingMageShop = false;
            setMageStoreOpen(true);
          } else {
            mageWalkTarget = new THREE.Vector3(-10.2, 0, 7.4);
            pendingMageShop = true;
          }
          return;
        }
        const hits = raycaster.intersectObjects(runeNodes.map((r) => r.sign), false);
        if (hits.length > 0) {
          const hitIdx = runeNodes.findIndex((r) => r.sign === hits[0].object);
          if (hitIdx >= 0) onAnswerInput(runeNodes[hitIdx].val);
          return;
        }
        const hitPt = new THREE.Vector3();
        if (raycaster.ray.intersectPlane(_groundPlane, hitPt)) {
          hitPt.x = THREE.MathUtils.clamp(hitPt.x, -17.5, 17.5);
          hitPt.z = THREE.MathUtils.clamp(hitPt.z, -3.5, 16.5);
          mageWalkTarget = hitPt;
          pendingMageShop = false;
        }
      };

      let hudTick = 0;
      onUpdate = (dt, elapsed) => {
        for (const st of mageStars) {
          if (st.timer > 0) {
            st.timer -= dt;
            if (st.timer <= 0) st.mesh.visible = true;
          } else {
            st.mesh.rotation.y += dt * 2.4;
            if (Math.hypot(mage.group.position.x - st.mesh.position.x, mage.group.position.z - st.mesh.position.z) < 1.8) {
              st.timer = 14;
              st.mesh.visible = false;
              score += 35;
              addCoins(3);
              onScoreChange(score, lives, streak);
              playSfx('win', mutedRef.current);
              spawnSparks3D(st.mesh.position, 0xa855f7, 16);
              setFeedback({ text: '🔮 Manakristall! +35p +3🪙', ok: true });
            }
          }
        }
        const shopPaused = mageStoreRef.current;
        if (runeCooldown > 0) runeCooldown -= dt;
        let vx = 0;
        let vz = 0;
        if (!shopPaused) {
          let inX = 0;
          let inZ = 0;
          if (heldKeys.has('arrowleft') || heldKeys.has('a')) inX -= 1;
          if (heldKeys.has('arrowright') || heldKeys.has('d')) inX += 1;
          if (heldKeys.has('arrowup') || heldKeys.has('w')) inZ -= 1;
          if (heldKeys.has('arrowdown') || heldKeys.has('s')) inZ += 1;

          const spd = (hasBoots ? 10.6 : 8.0) * (adminSpeedRef.current ? 1.65 : 1);
          if (inX !== 0 || inZ !== 0) {
            mageWalkTarget = null;
            pendingMageShop = false;
            const len = Math.hypot(inX, inZ);
            const nx = inX / len;
            const nz = inZ / len;
            const oy = getOrbitYaw();
            const cos = Math.cos(oy);
            const sin = Math.sin(oy);
            vx = (nx * cos + nz * sin) * spd;
            vz = (-nx * sin + nz * cos) * spd;
          } else if (mageWalkTarget) {
            const dx = mageWalkTarget.x - mage.group.position.x;
            const dz = mageWalkTarget.z - mage.group.position.z;
            const dist = Math.hypot(dx, dz);
            if (dist > Math.max(0.35, spd * dt * 1.15)) {
              const stepSpd = Math.min(spd, dist / Math.max(dt, 0.001));
              vx = (dx / dist) * stepSpd;
              vz = (dz / dist) * stepSpd;
            } else {
              mageWalkTarget = null;
              if (pendingMageShop) {
                pendingMageShop = false;
                setMageStoreOpen(true);
              }
            }
          }
        }
        animateThirdPersonHero(mage, vx, vz, dt, elapsed, 17.5);
        mage.group.position.z = THREE.MathUtils.clamp(mage.group.position.z, -3.5, 16.5);

        mageChests.forEach((ch) => {
          if (ch.opened) return;
          if (Math.hypot(mage.group.position.x - ch.x, mage.group.position.z - ch.z) < 1.75) {
            ch.opened = true;
            ch.mesh.visible = false;
            addCoins(15);
            score += 25;
            onScoreChange(score, lives, streak);
            playSfx('win', mutedRef.current);
            spawnSparks3D(_vec3.set(ch.x, 0.8, ch.z), 0xfacc15, 14);
            setFeedback({ text: 'Magisk kista! +15 mynt & +25 poäng!', ok: true });
          }
        });

        const nearMagicShop = Math.hypot(mage.group.position.x - -11.5, mage.group.position.z - 8.8) < 3.8;
        const ballDistNow = Math.hypot(mage.group.position.x - bladeBall.position.x, mage.group.position.z - bladeBall.position.z);
        setProximityHint(
          shopPaused
            ? null
            : ballDirToPlayer && ballDistNow < 4.5
              ? '⚔️ [Mellanslag / E] PARERA ENERGIKLOT NU!'
              : nearMagicShop
                ? '[E / Mellanslag] Öppna Trolldomsbutiken'
                : null
        );

        moatTex.offset.x += dt * 0.28;
        towerCrystals.forEach((sp, si) => {
          sp.rotation.y = elapsed * 1.4 + si;
          sp.position.y = 10.2 + Math.sin(elapsed * 2.5 + si) * 0.25;
        });

        // Homing Energy Ball movement + Goblin Siege march
        const gSpeed = (1.15 + Math.min(streak * 0.1, 1.1)) * diff.speedMult;
        if (!shopPaused) {
          goblin.position.z += gSpeed * dt;
          goblin.position.y = Math.abs(Math.sin(elapsed * 7)) * 0.2;
          minionL.position.z = goblin.position.z - 1.6;
          minionL.position.y = Math.abs(Math.cos(elapsed * 7)) * 0.16;
          minionR.position.z = goblin.position.z - 1.6;
          minionR.position.y = Math.abs(Math.cos(elapsed * 7)) * 0.16;

          bladeBall.rotation.y += dt * 6;
          const targetObj = ballDirToPlayer ? mage.group.position : goblin.position;
          const bdx = targetObj.x - bladeBall.position.x;
          const bdz = targetObj.z - bladeBall.position.z;
          const bDist = Math.hypot(bdx, bdz);
          if (bDist > 0.2) {
            bladeBall.position.x += (bdx / bDist) * ballSpeed * dt;
            bladeBall.position.z += (bdz / bDist) * ballSpeed * dt;
          }
          if (ballDirToPlayer && bDist < 0.95) {
            ballDirToPlayer = true;
            ballSpeed = Math.max(6.2, ballSpeed - 2.0);
            bladeBall.position.set(0, 1.35, goblin.position.z + 1.2);
            if (hasShield) {
              hasShield = false;
              setMageStoreInfo({ hasWand, hasShield, hasBoots });
              playSfx('jump', mutedRef.current);
              spawnSparks3D(mage.group.position, 0x38bdf8, 16);
              setFeedback({ text: '❄️ Is-sköld blockerade klotet!', ok: true });
            } else {
              registerWrong(_vec3.copy(mage.group.position).setY(1.5), '💥 Träffad av energiklot! Parera med Mellanslag!');
              if (!ended) syncRunes();
            }
          } else if (!ballDirToPlayer && bDist < 1.25) {
            ballDirToPlayer = true;
            goblin.position.z = Math.max(-18.5, goblin.position.z - 5.5);
            spawnSparks3D(goblin.position, 0xef4444, 18);
          }
        }

        hudTick += dt;
        if (hudTick >= 0.1) {
          hudTick = 0;
          const distTotal = 18.7;
          const distLeft = Math.max(0, 1.2 - goblin.position.z);
          setTimerHud({ left: distLeft / gSpeed, max: distTotal / gSpeed });
        }

        runeNodes.forEach((r, idx) => {
          r.sign.rotation.y = elapsed * 0.9 + idx;
          if (!shopPaused && runeCooldown <= 0 && Math.hypot(mage.group.position.x - r.x, mage.group.position.z - r.z) < 1.3) {
            runeCooldown = 1.0;
            onAnswerInput(r.val);
          }
        });

        if (fireProgress >= 0) {
          fireProgress += dt * 4.2;
          fireball.position.lerpVectors(fireStart, goblin.position, Math.min(1, fireProgress));
          if (fireProgress >= 1) {
            fireProgress = -1;
            fireball.visible = false;
          }
        }

        if (goblin.position.z >= 1.2) {
          goblin.position.z = -17.5;
          minionL.position.z = -19.2;
          minionR.position.z = -19.2;
          if (hasShield) {
            hasShield = false;
            setMageStoreInfo({ hasWand, hasShield, hasBoots });
            playSfx('jump', mutedRef.current);
            spawnSparks3D(_vec3.copy(mage.group.position).setY(1.5), 0x38bdf8, 16);
            setFeedback({ text: 'Is-skölden stoppade goblinen vid bron!', ok: true });
          } else {
            registerWrong(_vec3.copy(mage.group.position).setY(1.5), 'Goblinkungen kom över bron!');
            if (!ended) syncRunes();
          }
        }
      };
      getPlayerPose = () => ({
        x: mage.group.position.x,
        y: mage.group.position.y,
        z: mage.group.position.z,
        yaw: mage.group.rotation.y
      });
    }

    // =========================================================================
    // 4. PAC-MAZE 3x3 — FULL CLASSIC ARCADE PAC-MAN (19x21 MAZE, TUNNELS, 4 GHOSTS, POWER PELLETS)
    // =========================================================================
    else if (slug === 'pacman-3x3') {
      // 1 = Wall, 0 = Corridor Dot, 2 = Power Pellet, 3 = Ghost House / No-dot, 4 = Warp Tunnel
      const MAZE: number[][] = [
        [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
        [1,2,0,0,0,0,0,0,0,1,0,0,0,0,0,0,0,2,1],
        [1,0,1,1,0,1,1,1,0,1,0,1,1,1,0,1,1,0,1],
        [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
        [1,0,1,1,0,1,0,1,1,1,1,1,0,1,0,1,1,0,1],
        [1,0,0,0,0,1,0,0,0,1,0,0,0,1,0,0,0,0,1],
        [1,1,1,1,0,1,1,1,3,1,3,1,1,1,0,1,1,1,1],
        [1,1,1,1,0,1,3,3,3,3,3,3,3,1,0,1,1,1,1],
        [1,1,1,1,0,1,3,1,1,3,1,1,3,1,0,1,1,1,1],
        [4,4,4,4,0,3,3,1,3,3,3,1,3,3,0,4,4,4,4],
        [1,1,1,1,0,1,3,1,1,1,1,1,3,1,0,1,1,1,1],
        [1,1,1,1,0,1,3,3,3,3,3,3,3,1,0,1,1,1,1],
        [1,1,1,1,0,1,3,1,1,1,1,1,3,1,0,1,1,1,1],
        [1,0,0,0,0,0,0,0,0,1,0,0,0,0,0,0,0,0,1],
        [1,0,1,1,0,1,1,1,0,1,0,1,1,1,0,1,1,0,1],
        [1,2,0,1,0,0,0,0,0,3,0,0,0,0,0,1,0,2,1],
        [1,1,0,1,0,1,0,1,1,1,1,1,0,1,0,1,0,1,1],
        [1,0,0,0,0,1,0,0,0,1,0,0,0,1,0,0,0,0,1],
        [1,0,1,1,1,1,1,1,0,1,0,1,1,1,1,1,1,0,1],
        [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
        [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1]
      ];
      const COLS = MAZE[0].length;
      const ROWS = MAZE.length;
      const CELL = 1.24;

      addGradientSkyDome(scene, {
        topColor: '#020617',
        midColor: '#0f172a',
        horizonColor: '#1e3a8a',
        stars: true,
        nebulaColor: 'rgba(56,189,248,0.24)'
      });
      addScenicHorizonRing(scene, {
        theme: 'neon',
        innerRadius: 24,
        outerRadius: 68,
        count: 54,
        baseY: -0.5
      });

      const outerNeonDeck = new THREE.Mesh(
        new THREE.PlaneGeometry(120, 120),
        new THREE.MeshStandardMaterial({ color: 0x040814, roughness: 0.85 })
      );
      outerNeonDeck.rotation.x = -Math.PI / 2;
      outerNeonDeck.position.y = -0.05;
      scene.add(outerNeonDeck);

      for (const [bx, bz] of [[-13.5, -14.5], [13.5, -14.5], [-13.5, 14.5], [13.5, 14.5]] as const) {
        const col = new THREE.Mesh(
          new THREE.CylinderGeometry(0.45, 0.55, 5.5, 10),
          new THREE.MeshStandardMaterial({ color: 0x1e3a8a, emissive: 0x38bdf8, emissiveIntensity: 0.45 })
        );
        col.position.set(bx, 2.75, bz);
        scene.add(col);
      }

      const mazeFloorTex = makeCheckerBoardTexture('#040814', '#0b1530', 12, maxAnisotropy);
      const floor = new THREE.Mesh(
        new THREE.PlaneGeometry(COLS * CELL + 2, ROWS * CELL + 2),
        new THREE.MeshStandardMaterial({ map: mazeFloorTex, roughness: 0.72, metalness: 0.2 })
      );
      floor.rotation.x = -Math.PI / 2;
      scene.add(floor);

      const toW = (cx: number, cz: number) => ({
        x: (cx - (COLS - 1) / 2) * CELL,
        z: (cz - (ROWS - 1) / 2) * CELL
      });
      const wallMat = new THREE.MeshPhysicalMaterial({
        color: 0x1d4ed8,
        emissive: 0x2563eb,
        emissiveIntensity: 0.55,
        roughness: 0.22,
        clearcoat: 0.8
      });
      const gateMat = new THREE.MeshStandardMaterial({ color: 0xf472b6, emissive: 0xec4899, emissiveIntensity: 0.65 });
      const wallGeo = new THREE.BoxGeometry(CELL * 0.92, 0.96, CELL * 0.92);

      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          if (MAZE[r][c] === 1) {
            const w = toW(c, r);
            const wall = new THREE.Mesh(wallGeo, wallMat);
            wall.position.set(w.x, 0.48, w.z);
            scene.add(wall);
          }
        }
      }
      // Classic Pink Ghost House Gate at (9, 8)
      const gateW = toW(9, 8);
      const ghostGate = new THREE.Mesh(new THREE.BoxGeometry(CELL * 0.96, 0.18, 0.2), gateMat);
      ghostGate.position.set(gateW.x, 0.45, gateW.z);
      scene.add(ghostGate);

      const pacHero = buildPacHero();
      scene.add(pacHero.group);

      // Authentic Pac-Man Dots + 4 Corner Power Pellets (Kraftpiller)
      const pelletMap = new Map<string, { mesh: THREE.Mesh; isPower: boolean }>();
      const pelletGeo = new THREE.SphereGeometry(0.13, 8, 8);
      const powerGeo = new THREE.SphereGeometry(0.32, 12, 10);
      const pelletMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 0.45 });
      const powerMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 0.65 });
      let totalDotsRemaining = 0;

      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          if (MAZE[r][c] === 0 || MAZE[r][c] === 2) {
            const w = toW(c, r);
            const isPower = MAZE[r][c] === 2;
            const dot = new THREE.Mesh(isPower ? powerGeo : pelletGeo, isPower ? powerMat : pelletMat);
            dot.position.set(w.x, isPower ? 0.36 : 0.22, w.z);
            scene.add(dot);
            pelletMap.set(`${c},${r}`, { mesh: dot, isPower });
            totalDotsRemaining += 1;
          }
        }
      }

      // Bonus Arcade Progressive Fruit (Cherry -> Strawberry -> Orange -> Apple -> Melon) at (9, 11)
      const fruitGroup = new THREE.Group();
      const fruitBodyMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 0.45 });
      const cherryL = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), fruitBodyMat);
      cherryL.position.set(-0.18, 0.3, 0.1);
      const cherryR = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), fruitBodyMat);
      cherryR.position.set(0.18, 0.3, -0.08);
      const stemF = new THREE.Mesh(
        new THREE.CylinderGeometry(0.03, 0.03, 0.45, 6),
        new THREE.MeshStandardMaterial({ color: 0x4ade80 })
      );
      stemF.position.set(0, 0.54, 0);
      fruitGroup.add(cherryL, cherryR, stemF);
      const fruitPos = { x: 9, y: 11 };
      const fruitW = toW(fruitPos.x, fruitPos.y);
      fruitGroup.position.set(fruitW.x, 0, fruitW.z);
      fruitGroup.visible = false;
      scene.add(fruitGroup);
      let fruitTimer = 8;
      let fruitActiveLeft = 0;

      const PAC_FRUITS = [
        { label: '🍒 Körsbär', color: 0xef4444, pts: 300, coins: 5, scale: 1.0 },
        { label: '🍓 Jordgubbe', color: 0xf43f5e, pts: 500, coins: 8, scale: 1.1 },
        { label: '🍊 Apelsin', color: 0xf97316, pts: 700, coins: 10, scale: 1.2 },
        { label: '🍏 Äpple', color: 0x22c55e, pts: 1000, coins: 14, scale: 1.28 },
        { label: '🍈 Melon', color: 0x10b981, pts: 1500, coins: 20, scale: 1.38 }
      ];

      // 4 Classic Pac-Man Ghosts: Blinky (Red), Pinky (Pink), Inky (Cyan), Clyde (Orange)
      interface ClassicGhost {
        name: string;
        x: number;
        y: number;
        prevX: number;
        prevY: number;
        homeX: number;
        homeY: number;
        dx: number;
        dy: number;
        scatterX: number;
        scatterY: number;
        respawnTimer: number;
        eaten: boolean;
        mesh: THREE.Group;
      }
      const ghostActors: ClassicGhost[] = [
        { name: 'Blinky', x: 9, y: 7, prevX: 9, prevY: 7, homeX: 9, homeY: 9, dx: -1, dy: 0, scatterX: 17, scatterY: 1, respawnTimer: 0, eaten: false, mesh: buildGhostActor(0xef4444) },
        { name: 'Pinky', x: 9, y: 9, prevX: 9, prevY: 9, homeX: 9, homeY: 9, dx: 0, dy: -1, scatterX: 1, scatterY: 1, respawnTimer: 1.5, eaten: false, mesh: buildGhostActor(0xf472b6) },
        { name: 'Inky', x: 8, y: 9, prevX: 8, prevY: 9, homeX: 8, homeY: 9, dx: 1, dy: 0, scatterX: 17, scatterY: 19, respawnTimer: 3.5, eaten: false, mesh: buildGhostActor(0x06b6d4) },
        { name: 'Clyde', x: 10, y: 9, prevX: 10, prevY: 9, homeX: 10, homeY: 9, dx: -1, dy: 0, scatterX: 1, scatterY: 19, respawnTimer: 5.5, eaten: false, mesh: buildGhostActor(0xf97316) }
      ];
      ghostActors.forEach((g) => scene.add(g.mesh));

      const orbNodes: Array<{ x: number; y: number; val: number; mesh: THREE.Mesh }> = [];
      for (let i = 0; i < 3; i++) {
        const om = new THREE.Mesh(
          new THREE.BoxGeometry(0.84, 0.84, 0.84),
          new THREE.MeshStandardMaterial({
            map: makeNumberTexture('0', { bg: '#16a34a', fg: '#ffffff', border: '#bbf7d0', anisotropy: maxAnisotropy }),
            roughness: 0.25
          })
        );
        scene.add(om);
        orbNodes.push({ x: 0, y: 0, val: 0, mesh: om });
      }

      const PAC_SPAWNS = [
        { x: 9, y: 15 },
        { x: 5, y: 15 },
        { x: 13, y: 15 },
        { x: 9, y: 19 }
      ];
      const pacInit = PAC_SPAWNS[getMyRoomSlot(slug) % 4] ?? PAC_SPAWNS[0];
      let pacPos = { x: pacInit.x, y: pacInit.y };
      let prevPacPos = { x: pacInit.x, y: pacInit.y };
      let pacMoving = false;
      let pacDir = { dx: 1, dy: 0 };
      let pacNext = { dx: 1, dy: 0 };
      let pacTick = 0;
      let ghostTick = 0;
      let pacInvuln = 0;
      let frightTimer = 0;
      let ghostCombo = 0;
      let pacLevel = 1;
      let mmTick = 0;

      const wrapX = (x: number, y: number) => {
        if (y === 9) {
          if (x < 0) return COLS - 1;
          if (x >= COLS) return 0;
        }
        return x;
      };

      const isWalk = (x: number, y: number, allowHouse = false) => {
        if (y < 0 || y >= ROWS) return false;
        const wx = wrapX(x, y);
        if (wx < 0 || wx >= COLS) return false;
        const cell = MAZE[y][wx];
        if (cell === 1) return false;
        if (!allowHouse && ((y === 9 && (wx === 8 || wx === 9 || wx === 10)) || (y === 8 && wx === 9))) {
          return false;
        }
        return true;
      };

      const placeOrbs = () => {
        const spots: Array<{ x: number; y: number }> = [];
        for (let r = 0; r < ROWS; r++) {
          for (let c = 0; c < COLS; c++) {
            const cell = MAZE[r][c];
            if ((cell === 0 || cell === 2) && Math.abs(c - pacPos.x) + Math.abs(r - pacPos.y) >= 4) {
              spots.push({ x: c, y: r });
            }
          }
        }
        for (let i = spots.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          const tmp = spots[i];
          spots[i] = spots[j];
          spots[j] = tmp;
        }
        currentQ.choices.forEach((val, idx) => {
          const s = spots[idx] || { x: 4 + idx * 2, y: 3 };
          orbNodes[idx].x = s.x;
          orbNodes[idx].y = s.y;
          orbNodes[idx].val = val;
          const w = toW(s.x, s.y);
          orbNodes[idx].mesh.position.set(w.x, 0.54, w.z);
          updateSignMesh(orbNodes[idx].mesh, String(val), {
            bg: '#16a34a',
            fg: '#ffffff',
            border: '#bbf7d0'
          });
        });
      };

      placeOrbs();
      onQuestionSync = () => {
        if (!ended) placeOrbs();
      };
      const initW = toW(pacPos.x, pacPos.y);
      pacHero.group.position.set(initW.x, 0, initW.z);
      _smoothLook.set(initW.x, 0.5, initW.z - 1.2);
      camera.position.set(initW.x, 9.5, initW.z + 9.2);
      camera.lookAt(_smoothLook);

      onGameAdmin = (cmd) => {
        if (cmd === 'pacman-power' || cmd === 'abuse-pacman' || cmd.startsWith('abuse-')) {
          frightTimer = cmd === 'pacman-power' ? 20 : 30;
          ghostCombo = 0;
          if (cmd !== 'pacman-power') {
            score += 400;
            addCoins(30);
            onScoreChange(score, lives, streak);
          }
          playSfx('win', mutedRef.current);
          setFeedback({ text: `👑 ADMIN POWER-MODE ${frightTimer}s! Ät alla spöken!`, ok: true });
          return { ok: true, text: `👑 Power-mode aktiverad i ${frightTimer} sekunder!` };
        }
        if (cmd === 'solve') {
          registerRight(_vec3.copy(pacHero.group.position), '👑 Admin Pac-Rätt!');
          if (!ended) placeOrbs();
          return { ok: true, text: '👑 Admin löste Pac-Maze-frågan!' };
        }
        return null;
      };

      onKeyAction = (k) => {
        const l = k.toLowerCase();
        if (l === 'arrowup' || l === 'w') pacNext = { dx: 0, dy: -1 };
        if (l === 'arrowdown' || l === 's') pacNext = { dx: 0, dy: 1 };
        if (l === 'arrowleft' || l === 'a') pacNext = { dx: -1, dy: 0 };
        if (l === 'arrowright' || l === 'd') pacNext = { dx: 1, dy: 0 };
      };

      const resetMazeDots = () => {
        totalDotsRemaining = 0;
        pelletMap.forEach((entry) => {
          entry.mesh.visible = true;
          totalDotsRemaining += 1;
        });
      };

      onUpdate = (dt, elapsed) => {
        if (pacInvuln > 0) pacInvuln -= dt;
        if (frightTimer > 0) {
          frightTimer = Math.max(0, frightTimer - dt);
        }

        // Pulse power pellets & spin orbs
        pelletMap.forEach((entry) => {
          if (entry.isPower && entry.mesh.visible) {
            const s = 1 + Math.sin(elapsed * 8) * 0.25;
            entry.mesh.scale.setScalar(s);
          }
        });
        orbNodes.forEach((o, i) => {
          o.mesh.rotation.y = elapsed * 1.5 + i;
        });

        // Bonus Progressive Arcade Fruit lifecycle
        const curFruitDef = PAC_FRUITS[Math.min(PAC_FRUITS.length - 1, pacLevel - 1)];
        if (!fruitGroup.visible) {
          fruitTimer -= dt;
          if (fruitTimer <= 0) {
            fruitBodyMat.color.setHex(curFruitDef.color);
            fruitBodyMat.emissive.setHex(curFruitDef.color);
            fruitGroup.scale.setScalar(curFruitDef.scale);
            fruitGroup.visible = true;
            fruitActiveLeft = 11;
          }
        } else {
          fruitGroup.rotation.y = elapsed * 2.2;
          fruitActiveLeft -= dt;
          if (fruitActiveLeft <= 0) {
            fruitGroup.visible = false;
            fruitTimer = 14;
          }
        }

        pacTick += dt;
        const pacInterval = Math.max(0.115, 0.16 / Math.sqrt(diff.speedMult));
        while (pacTick >= pacInterval) {
          pacTick -= pacInterval;
          prevPacPos = { x: pacPos.x, y: pacPos.y };
          pacMoving = false;
          if (isWalk(pacPos.x + pacNext.dx, pacPos.y + pacNext.dy)) pacDir = pacNext;
          if (isWalk(pacPos.x + pacDir.dx, pacPos.y + pacDir.dy)) {
            const ny = pacPos.y + pacDir.dy;
            const nx = wrapX(pacPos.x + pacDir.dx, ny);
            pacPos = { x: nx, y: ny };
            pacMoving = true;
          }
          const pellet = pelletMap.get(`${pacPos.x},${pacPos.y}`);
          if (pellet && pellet.mesh.visible) {
            pellet.mesh.visible = false;
            totalDotsRemaining = Math.max(0, totalDotsRemaining - 1);
            if (pellet.isPower) {
              frightTimer = 7.5;
              ghostCombo = 0;
              score += 50;
              playSfx('win', mutedRef.current);
              setFeedback({ text: '⚡ KRAFTPILLER! Ät de blå spökena (+200..1600p)!', ok: true });
              ghostActors.forEach((g) => {
                if (!g.eaten) {
                  g.dx = -g.dx;
                  g.dy = -g.dy;
                }
              });
            } else {
              score += 2;
            }
            onScoreChange(score, lives, streak);
            if (totalDotsRemaining === 0) {
              pacLevel += 1;
              score += 500;
              addCoins(15);
              playSfx('win', mutedRef.current);
              setFeedback({ text: `🎉 Nivå ${pacLevel - 1} klarad! +500p & +15 mynt!`, ok: true });
              onScoreChange(score, lives, streak);
              resetMazeDots();
              pacPos = { x: 9, y: 15 };
              prevPacPos = { x: 9, y: 15 };
              pacMoving = false;
              pacInvuln = 2.0;
            }
          }

          if (fruitGroup.visible && pacPos.x === fruitPos.x && pacPos.y === fruitPos.y) {
            fruitGroup.visible = false;
            fruitTimer = 16;
            score += curFruitDef.pts;
            addCoins(curFruitDef.coins);
            playSfx('win', mutedRef.current);
            spawnSparks3D(_vec3.set(fruitW.x, 0.6, fruitW.z), curFruitDef.color, 16);
            setFeedback({ text: `${curFruitDef.label}! +${curFruitDef.pts}p & +${curFruitDef.coins} mynt!`, ok: true });
            onScoreChange(score, lives, streak);
          }

          const orb = orbNodes.find((o) => o.x === pacPos.x && o.y === pacPos.y);
          if (orb) {
            const w = toW(orb.x, orb.y);
            if (adminNoMathRef.current || orb.val === currentQ.answer) {
              registerRight(_vec3.set(w.x, 0.7, w.z));
            } else {
              registerWrong(_vec3.set(w.x, 0.7, w.z));
            }
            if (!ended) placeOrbs();
          }
        }

        // Smooth constant-velocity linear interpolation eliminates camera/viewport shaking!
        const pacAlpha = pacMoving ? Math.min(1, pacTick / pacInterval) : 1;
        const prevW = toW(prevPacPos.x, prevPacPos.y);
        const pw = toW(pacPos.x, pacPos.y);
        if (Math.abs(pw.x - prevW.x) > CELL * 3) {
          pacHero.group.position.x = pw.x;
          pacHero.group.position.z = pw.z;
        } else {
          pacHero.group.position.x = THREE.MathUtils.lerp(prevW.x, pw.x, pacAlpha);
          pacHero.group.position.z = THREE.MathUtils.lerp(prevW.z, pw.z, pacAlpha);
        }
        pacHero.group.rotation.y = Math.atan2(pacDir.dx, pacDir.dy);
        pacHero.jaw.rotation.x = Math.abs(Math.sin(elapsed * 14)) * 0.38;

        if (pacOverheadRef.current) {
          _camTarget.set(0, 26.5, 11.5);
          camera.position.lerp(_camTarget, 1 - Math.exp(-8 * dt));
          _lookTarget.set(0, 0, 0.5);
          _smoothLook.lerp(_lookTarget, 1 - Math.exp(-8 * dt));
          camera.lookAt(_smoothLook);
        } else {
          const camEase = 1 - Math.exp(-5.5 * dt);
          _camTarget.set(pacHero.group.position.x * 0.85, 9.6, pacHero.group.position.z + 9.2);
          camera.position.lerp(_camTarget, camEase);
          _lookTarget.set(pacHero.group.position.x * 0.85, 0.5, pacHero.group.position.z - 1.2);
          _smoothLook.lerp(_lookTarget, camEase);
          camera.lookAt(_smoothLook);
        }

        // Classic Blinky/Pinky/Inky/Clyde AI, Ghost Eyes Return, & Blinky Cruise Elroy
        const scatterMode = Math.floor(elapsed / 12) % 3 === 2;
        const stepGhost = (g: ClassicGhost, stepDt: number, allowEyeReturn: boolean) => {
          g.prevX = g.x;
          g.prevY = g.y;
          if (g.eaten) {
            if (!allowEyeReturn) return;
            if (g.x === g.homeX && g.y === g.homeY) {
              g.eaten = false;
              g.respawnTimer = 0.8;
              return;
            }
            const dirs = [
              { dx: 1, dy: 0 },
              { dx: -1, dy: 0 },
              { dx: 0, dy: 1 },
              { dx: 0, dy: -1 }
            ].filter((d) => isWalk(g.x + d.dx, g.y + d.dy, true));
            const nonRev = dirs.filter((d) => !(d.dx === -g.dx && d.dy === -g.dy));
            const pool = nonRev.length > 0 ? nonRev : dirs;
            if (pool.length === 0) return;
            let chosen = pool[0];
            let bestD = Infinity;
            pool.forEach((d) => {
              const nx = wrapX(g.x + d.dx, g.y + d.dy);
              const ny = g.y + d.dy;
              const dist = (nx - g.homeX) ** 2 + (ny - g.homeY) ** 2;
              if (dist < bestD) {
                bestD = dist;
                chosen = d;
              }
            });
            g.dx = chosen.dx;
            g.dy = chosen.dy;
            const ny = g.y + g.dy;
            g.x = wrapX(g.x + g.dx, ny);
            g.y = ny;
            return;
          }

          if (g.respawnTimer > 0) {
            g.respawnTimer = Math.max(0, g.respawnTimer - stepDt);
            if (g.respawnTimer <= 0 && g.y >= 8 && g.y <= 10) {
              g.x = 9;
              g.y = 7;
              g.prevX = 9;
              g.prevY = 7;
              g.dx = 1;
              g.dy = 0;
            }
            return;
          }
          const dirs = [
            { dx: 1, dy: 0 },
            { dx: -1, dy: 0 },
            { dx: 0, dy: 1 },
            { dx: 0, dy: -1 }
          ].filter((d) => isWalk(g.x + d.dx, g.y + d.dy, false));
          const nonRev = dirs.filter((d) => !(d.dx === -g.dx && d.dy === -g.dy));
          const pool = nonRev.length > 0 ? nonRev : dirs;
          if (pool.length === 0) return;

          let chosen = pool[0];
          if (frightTimer > 0) {
            chosen = pool[Math.floor(Math.random() * pool.length)];
          } else {
            let tx = pacPos.x;
            let ty = pacPos.y;
            if (scatterMode) {
              tx = g.scatterX;
              ty = g.scatterY;
            } else if (g.name === 'Pinky') {
              tx = pacPos.x + pacDir.dx * 4;
              ty = pacPos.y + pacDir.dy * 4;
            } else if (g.name === 'Inky') {
              tx = pacPos.x + pacDir.dx * 2 - (ghostActors[0].x - pacPos.x);
              ty = pacPos.y + pacDir.dy * 2 - (ghostActors[0].y - pacPos.y);
            } else if (g.name === 'Clyde') {
              const distP = Math.hypot(g.x - pacPos.x, g.y - pacPos.y);
              if (distP < 5) {
                tx = g.scatterX;
                ty = g.scatterY;
              }
            }
            let bestD = Infinity;
            pool.forEach((d) => {
              const nx = wrapX(g.x + d.dx, g.y + d.dy);
              const ny = g.y + d.dy;
              const dist = (nx - tx) ** 2 + (ny - ty) ** 2;
              if (dist < bestD) {
                bestD = dist;
                chosen = d;
              }
            });
          }
          g.dx = chosen.dx;
          g.dy = chosen.dy;
          const ny = g.y + g.dy;
          g.x = wrapX(g.x + g.dx, ny);
          g.y = ny;
        };

        ghostTick += dt;
        const levelMult = Math.min(1.35, 1 + (pacLevel - 1) * 0.08);
        const ghostInterval = Math.max(0.14, (frightTimer > 0 ? 0.31 : 0.22) / (diff.speedMult * levelMult));
        while (ghostTick >= ghostInterval) {
          ghostTick -= ghostInterval;
          ghostActors.forEach((g) => stepGhost(g, ghostInterval, false));
          if (totalDotsRemaining <= 35 && frightTimer <= 0 && !ghostActors[0].eaten && ghostActors[0].respawnTimer <= 0 && Math.random() < 0.38) {
            stepGhost(ghostActors[0], 0, false);
          }
        }
        if (Math.floor((elapsed - dt) * 12) !== Math.floor(elapsed * 12)) {
          ghostActors.forEach((g) => {
            if (g.eaten) stepGhost(g, 0, true);
          });
        }

        const ghostAlpha = Math.min(1, ghostTick / ghostInterval);
        const isBlinkWhite = frightTimer > 0 && frightTimer < 2.5 && Math.floor(elapsed * 8) % 2 === 0;
        ghostActors.forEach((g) => {
          const ud = g.mesh.userData as { bodyMat?: THREE.MeshStandardMaterial; originalColor?: number };
          g.mesh.children.forEach((ch) => {
            const mesh = ch as THREE.Mesh;
            if (ud.bodyMat && mesh.material === ud.bodyMat) {
              mesh.visible = !g.eaten;
            }
          });
          if (ud.bodyMat && typeof ud.originalColor === 'number') {
            if (frightTimer > 0 && g.respawnTimer <= 0 && !g.eaten) {
              ud.bodyMat.color.setHex(isBlinkWhite ? 0xf8fafc : 0x1d4ed8);
              ud.bodyMat.emissive.setHex(isBlinkWhite ? 0x94a3b8 : 0x1e40af);
              ud.bodyMat.emissiveIntensity = 0.45;
            } else {
              ud.bodyMat.color.setHex(ud.originalColor);
              ud.bodyMat.emissive.setHex(0x000000);
              ud.bodyMat.emissiveIntensity = 0;
            }
          }
          const prevGw = toW(g.prevX, g.prevY);
          const gw = toW(g.x, g.y);
          if (g.eaten || Math.abs(gw.x - prevGw.x) > CELL * 3) {
            g.mesh.position.x = THREE.MathUtils.damp(g.mesh.position.x, gw.x, 22, dt);
            g.mesh.position.z = THREE.MathUtils.damp(g.mesh.position.z, gw.z, 22, dt);
          } else {
            g.mesh.position.x = THREE.MathUtils.lerp(prevGw.x, gw.x, ghostAlpha);
            g.mesh.position.z = THREE.MathUtils.lerp(prevGw.z, gw.z, ghostAlpha);
          }
          g.mesh.rotation.y = Math.atan2(g.dx, g.dy);

          const hitSameTile = g.x === pacPos.x && g.y === pacPos.y;
          const hitSwap = g.x === prevPacPos.x && g.y === prevPacPos.y && g.prevX === pacPos.x && g.prevY === pacPos.y;
          if (!g.eaten && g.respawnTimer <= 0 && (hitSameTile || hitSwap)) {
            if (frightTimer > 0) {
              ghostCombo = Math.min(3, ghostCombo + 1);
              const pts = [200, 400, 800, 1600][ghostCombo - 1] ?? 200;
              score += pts;
              addCoins(6);
              playSfx('win', mutedRef.current);
              spawnSparks3D(_vec3.copy(g.mesh.position).setY(0.8), 0x38bdf8, 18);
              setFeedback({ text: `👀 Åt ${g.name}! +${pts}p & +6 mynt!`, ok: true });
              onScoreChange(score, lives, streak);
              g.eaten = true;
            } else if (pacInvuln <= 0) {
              pacInvuln = 2.0;
              pacPos = { x: 9, y: 15 };
              prevPacPos = { x: 9, y: 15 };
              pacMoving = false;
              const rw = toW(pacPos.x, pacPos.y);
              pacHero.group.position.set(rw.x, 0, rw.z);
              registerWrong(_vec3.copy(pacHero.group.position), `${g.name} tog dig!`);
              if (!ended) placeOrbs();
            }
          }
        });

        mmTick += dt;
        if (mmTick >= 0.1) {
          mmTick = 0;
          setMinimap({
            range: 13,
            playerX: pacHero.group.position.x,
            playerZ: pacHero.group.position.z,
            playerYaw: pacHero.group.rotation.y,
            dots: [
              ...orbNodes.map((o) => ({ x: o.mesh.position.x, z: o.mesh.position.z, color: '#4ade80', size: 5 })),
              ...ghostActors.map((g) => ({
                x: g.mesh.position.x,
                z: g.mesh.position.z,
                color: frightTimer > 0 ? '#3b82f6' : '#ef4444',
                size: 5
              }))
            ]
          });
        }
      };
      getPlayerPose = () => ({
        x: pacHero.group.position.x,
        y: pacHero.group.position.y,
        z: pacHero.group.position.z,
        yaw: pacHero.group.rotation.y
      });
    }

    // =========================================================================
    // 5. RUNNER 3x3 & HIGHWAY 3x3 — 3RD-PERSON CHASE CAM WITH FULL WORLD SCENERY
    // =========================================================================
    else if (slug === 'runner-3x3' || slug === 'highway-3x3') {
      const isHighway = slug === 'highway-3x3';
      camera.position.set(0, 4.6, 10.2);
      _smoothLook.set(0, 1.35, -10);
      camera.lookAt(_smoothLook);

      if (isHighway) {
        addGradientSkyDome(scene, {
          topColor: '#020617',
          midColor: '#1e1b4b',
          horizonColor: '#be185d',
          stars: true,
          nebulaColor: 'rgba(236,72,153,0.32)'
        });
      } else {
        addGradientSkyDome(scene, {
          topColor: '#0c4a6e',
          midColor: '#0369a1',
          horizonColor: '#7dd3fc',
          sun: true,
          sunColor: '#facc15'
        });
      }

      addScenicHorizonRing(scene, {
        theme: isHighway ? 'neon' : 'nature',
        innerRadius: 42,
        outerRadius: 106,
        count: 56,
        includeClouds: !isHighway
      });

      const ground = new THREE.Mesh(
        new THREE.PlaneGeometry(240, 280),
        new THREE.MeshStandardMaterial({
          color: isHighway ? 0x090d1a : 0x1e293b,
          roughness: 0.9
        })
      );
      ground.rotation.x = -Math.PI / 2;
      ground.receiveShadow = true;
      scene.add(ground);

      const roadTex = makeRoadStripeTexture(maxAnisotropy);
      roadTex.repeat.set(1, 2);
      const roadBump = makeSurfaceBumpTexture('grain', 12, maxAnisotropy);
      const road = new THREE.Mesh(
        new THREE.PlaneGeometry(13.2, 260),
        new THREE.MeshStandardMaterial({
          map: roadTex,
          bumpMap: roadBump,
          bumpScale: 0.04,
          roughness: 0.72,
          metalness: 0.1
        })
      );
      road.rotation.x = -Math.PI / 2;
      road.position.set(0, 0.02, -45);
      road.receiveShadow = true;
      scene.add(road);

      // Glowing Neon Curb Rails for crisp track/road framing
      const curbMat = new THREE.MeshStandardMaterial({
        color: isHighway ? 0xec4899 : 0xfacc15,
        emissive: isHighway ? 0xdb2777 : 0xeab308,
        emissiveIntensity: 0.55,
        roughness: 0.3
      });
      [-6.7, 6.7].forEach((cx) => {
        const curb = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.28, 260), curbMat);
        curb.position.set(cx, 0.14, -45);
        scene.add(curb);
      });

      // Subway Surfers Railway tracks (3 tracks with steel rails, wooden ties & station platforms)
      const railwayTies: THREE.Mesh[] = [];
      if (!isHighway) {
        const tieGeo = new THREE.BoxGeometry(11.6, 0.06, 0.55);
        const tieMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.9 });
        for (let t = 0; t < 38; t++) {
          const tie = new THREE.Mesh(tieGeo, tieMat);
          tie.position.set(0, 0.03, -t * 5 + 14);
          scene.add(tie);
          railwayTies.push(tie);
        }
        [-4.2, -2.2, -1.0, 1.0, 2.2, 4.2].forEach((rx) => {
          const rail = new THREE.Mesh(
            new THREE.BoxGeometry(0.12, 0.12, 260),
            new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.9, roughness: 0.2 })
          );
          rail.position.set(rx, 0.09, -45);
          scene.add(rail);
        });
      }

      const trackBonusStars: THREE.Group[] = [];
      for (let bs = 0; bs < 2; bs++) {
        const star = buildBonusStarPickup(isHighway ? 0x22d3ee : 0xfacc15);
        star.position.set([-3.2, 0, 3.2][bs % 3], 1.15, -55 - bs * 45);
        scene.add(star);
        trackBonusStars.push(star);
      }

      // Rich Side Scenery: Subway Overpass Arches, Lit City Skyscrapers & Neon Highway Gantries
      const sideProps: THREE.Group[] = [];
      const bldgTexNeonA = makeBuildingFacadeTexture('#0f172a', '#fde047', '#ec4899', maxAnisotropy);
      const bldgTexNeonB = makeBuildingFacadeTexture('#1e1b4b', '#38bdf8', '#22d3ee', maxAnisotropy);
      const bldgTexDay = makeBuildingFacadeTexture('#334155', '#bae6fd', '#f59e0b', maxAnisotropy);

      for (let i = 0; i < 26; i++) {
        const z = -i * 8 + 10;
        if (i % 5 === 0) {
          const gantry = new THREE.Group();
          const gMat = new THREE.MeshStandardMaterial({
            color: isHighway ? 0x1e293b : 0x475569,
            metalness: 0.75,
            roughness: 0.3
          });
          const pL = new THREE.Mesh(new THREE.BoxGeometry(0.4, 6.2, 0.4), gMat);
          pL.position.set(-6.8, 3.1, 0);
          const pR = pL.clone();
          pR.position.x = 6.8;
          const beam = new THREE.Mesh(new THREE.BoxGeometry(14.2, 0.48, 0.52), gMat);
          beam.position.set(0, 6.1, 0);
          const neonBar = new THREE.Mesh(
            new THREE.BoxGeometry(12.2, 0.14, 0.56),
            new THREE.MeshStandardMaterial({
              color: isHighway ? 0x22d3ee : 0xfacc15,
              emissive: isHighway ? 0x06b6d4 : 0xeab308,
              emissiveIntensity: 1.4
            })
          );
          neonBar.position.set(0, 5.82, 0);
          gantry.add(pL, pR, beam, neonBar);
          gantry.position.set(0, 0, z);
          scene.add(gantry);
          sideProps.push(gantry);
        }

        [-8.2, 8.2].forEach((sx, sIdx) => {
          let prop: THREE.Group;
          if (isHighway) {
            prop = new THREE.Group();
            const pole = new THREE.Mesh(
              new THREE.CylinderGeometry(0.09, 0.12, 4.5, 8),
              new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.7, roughness: 0.3 })
            );
            pole.position.y = 2.25;
            const lamp = new THREE.Mesh(
              new THREE.BoxGeometry(0.65, 0.16, 0.28),
              new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 0.65 })
            );
            lamp.position.set(sx < 0 ? 0.38 : -0.38, 4.4, 0);
            prop.add(pole, lamp);
            if (i % 2 === 0) {
              const bh = 10 + (i % 4) * 4.0;
              const bldg = new THREE.Mesh(
                new THREE.BoxGeometry(5.6, bh, 5.6),
                new THREE.MeshStandardMaterial({
                  map: (i + sIdx) % 2 === 0 ? bldgTexNeonA : bldgTexNeonB,
                  emissive: sIdx === 0 ? 0x1d4ed8 : 0xbe185d,
                  emissiveIntensity: 0.25,
                  roughness: 0.45
                })
              );
              bldg.position.set(sx < 0 ? -5.8 : 5.8, bh / 2, 0);
              prop.add(bldg);
            }
          } else {
            if (i % 4 === 0) {
              prop = new THREE.Group();
              const wall = new THREE.Mesh(
                new THREE.BoxGeometry(2.4, 3.8, 5.2),
                new THREE.MeshStandardMaterial({ color: sIdx === 0 ? 0x991b1b : 0x1d4ed8, roughness: 0.75 })
              );
              wall.position.y = 1.9;
              const trim = new THREE.Mesh(
                new THREE.BoxGeometry(2.5, 0.3, 5.3),
                new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35 })
              );
              trim.position.y = 3.6;
              const bh = 9 + (i % 3) * 3.5;
              const cityTower = new THREE.Mesh(
                new THREE.BoxGeometry(5.2, bh, 5.2),
                new THREE.MeshStandardMaterial({ map: bldgTexDay, roughness: 0.6 })
              );
              cityTower.position.set(sx < 0 ? -5.8 : 5.8, bh / 2, 0);
              prop.add(wall, trim, cityTower);
            } else {
              prop = (i + sIdx) % 3 === 0 ? buildOakTree(1.05) : buildPineTree(0.95 + (i % 3) * 0.25);
            }
          }
          prop.position.set(sx, 0, z);
          scene.add(prop);
          sideProps.push(prop);
        });
      }

      const runSlot = getMyRoomSlot(slug) % 6;
      const runner = isHighway ? null : buildRunnerActor();
      const car = isHighway ? buildSportsCar() : null;
      const hero = runner ? runner.group : car!.group;
      if (runner) runner.group.rotation.y = Math.PI;
      const initLaneX = [-3.2, 0, 3.2][runSlot % 3];
      hero.position.set(initLaneX, 0, 4.2 - Math.floor(runSlot / 3) * 1.4);
      scene.add(hero);

      // Subway Surfers Guard + Hound chasing right behind the runner!
      let guardActor: ReturnType<typeof buildSubwayGuard> | null = null;
      let guardGapZ = 3.8; // closes in on stumble, retreats on streak!
      if (runner) {
        guardActor = buildSubwayGuard();
        guardActor.group.position.set(0, 0, hero.position.z + guardGapZ);
        scene.add(guardActor.group);
      }

      // Subway Surfers Hoverboard & Jetpack Powerups
      let hoverboardActive = false;
      let hoverboardTimer = 0;
      let hoverboardMesh: THREE.Group | null = null;
      let jetpackActive = false;
      let jetpackTimer = 0;
      let rollTimer = 0;
      let shoesTimer = 0;
      if (runner) {
        hoverboardMesh = buildHoverboardMesh();
        hoverboardMesh.position.set(0, -0.06, 0);
        hoverboardMesh.visible = false;
        hero.add(hoverboardMesh);
      }

      // Need for Speed Nitro charges, flames & Twin Police Chase
      let nitroActive = false;
      let nitroTimer = 0;
      let nitroCharges = 2;
      const nitroFlames: THREE.Mesh[] = [];
      if (car) {
        const flameMat = new THREE.MeshStandardMaterial({
          color: 0x06b6d4,
          emissive: 0x22d3ee,
          emissiveIntensity: 0.9,
          roughness: 0.15
        });
        [-0.42, 0.42].forEach((fx) => {
          const fl = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.78, 10), flameMat);
          fl.rotation.x = Math.PI / 2;
          fl.position.set(fx, 0.28, 2.05);
          fl.visible = false;
          car.group.add(fl);
          nitroFlames.push(fl);
        });
      }

      const policeCruisers: Array<{ group: THREE.Group; sirenRed: THREE.Mesh; sirenBlue: THREE.Mesh }> = [];
      if (isHighway) {
        [-3.2, 3.2].forEach((px, pi) => {
          const pc = buildPoliceCar();
          pc.group.position.set(px, 0, 15 + pi * 3);
          pc.group.visible = false;
          scene.add(pc.group);
          policeCruisers.push(pc);
        });
      }

      const laneXs = [-3.2, 0, 3.2];
      const gateRow = new THREE.Group();
      const gateBoards: THREE.Mesh[] = [];
      const gateColors = isHighway ? ['#15803d', '#15803d', '#15803d'] : ['#dc2626', '#16a34a', '#2563eb'];

      laneXs.forEach((lx, idx) => {
        const pillarMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.4, roughness: 0.4 });
        const pL = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 3.8, 10), pillarMat);
        pL.position.set(lx - 1.25, 1.9, 0);
        const pR = pL.clone();
        pR.position.x = lx + 1.25;

        const sign = new THREE.Mesh(
          new THREE.BoxGeometry(2.3, 1.35, 0.3),
          new THREE.MeshStandardMaterial({
            map: makeNumberTexture(String(currentQ.choices[idx]), {
              bg: gateColors[idx],
              fg: '#ffffff',
              border: '#fde047',
              anisotropy: maxAnisotropy
            }),
            roughness: 0.35
          })
        );
        sign.position.set(lx, 3.15, 0);
        sign.castShadow = true;
        gateBoards.push(sign);
        gateRow.add(pL, pR, sign);
      });
      gateRow.position.z = -46;
      scene.add(gateRow);

      let laneIdx = runSlot % 3;
      let jumpVy = 0;
      let jumpY = 0;

      // SUBWAY SURFERS OBSTACLES: 3 Trains (1 with climbable Ramp!), 2 Low Hurdles, 2 High Duck Signs!
      const subwayTrains: Array<{ mesh: THREE.Group; ramp: THREE.Group | null; lane: number; hasRamp: boolean }> = [];
      const subwayHurdles: Array<{ mesh: THREE.Group; lane: number; kind: 'low' | 'duck'; cleared: boolean }> = [];
      let jetpackPickup: THREE.Group | null = null;
      let sneakersPickup: THREE.Group | null = null;

      if (!isHighway) {
        [0xdc2626, 0x2563eb, 0x16a34a].forEach((col, idx) => {
          const tr = buildSubwayTrain(col);
          const ln = idx % 3;
          const zPos = -30 - idx * 24;
          tr.position.set(laneXs[ln], 0, zPos);
          scene.add(tr);
          const hasRamp = idx !== 1;
          let ramp: THREE.Group | null = null;
          if (hasRamp) {
            ramp = buildTrainRamp();
            ramp.position.set(laneXs[ln], 0, zPos + 7.1);
            scene.add(ramp);
          }
          subwayTrains.push({ mesh: tr, ramp, lane: ln, hasRamp });
        });

        for (let h = 0; h < 4; h++) {
          const isDuck = h % 2 === 1;
          const hurdle = isDuck ? buildSubwayOverheadSign() : buildSubwayHurdle();
          const ln = (h + 1) % 3;
          const zPos = -18 - h * 15;
          hurdle.position.set(laneXs[ln], 0, zPos);
          scene.add(hurdle);
          subwayHurdles.push({ mesh: hurdle, lane: ln, kind: isDuck ? 'duck' : 'low', cleared: false });
        }

        // Jetpack Powerup Pickup
        jetpackPickup = new THREE.Group();
        const jpTank = new THREE.Mesh(
          new THREE.CylinderGeometry(0.28, 0.28, 0.85, 12),
          new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 0.9, metalness: 0.6 })
        );
        const jpRing = new THREE.Mesh(
          new THREE.TorusGeometry(0.55, 0.06, 8, 16),
          new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x06b6d4, emissiveIntensity: 1.4 })
        );
        jpRing.rotation.x = Math.PI / 2;
        jetpackPickup.add(jpTank, jpRing);
        jetpackPickup.position.set(laneXs[2], 1.1, -48);
        scene.add(jetpackPickup);

        // Super Sneakers Pickup
        sneakersPickup = new THREE.Group();
        const snBox = new THREE.Mesh(
          new THREE.BoxGeometry(0.65, 0.45, 0.85),
          new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x16a34a, emissiveIntensity: 0.9 })
        );
        sneakersPickup.add(snBox);
        sneakersPickup.position.set(laneXs[0], 1.0, -34);
        scene.add(sneakersPickup);
      }

      // Collectible 3D track coins (ground + rooftop!) & Coin Magnet Pickup
      const trackCoins: Array<{ mesh: THREE.Mesh; lane: number; yPos: number; collected: boolean }> = [];
      const trackCoinGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.14, 14);
      trackCoinGeo.rotateX(Math.PI / 2);
      const trackCoinMat = new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xeab308,
        emissiveIntensity: 0.7,
        metalness: 0.75,
        roughness: 0.2
      });
      for (let i = 0; i < 8; i++) {
        const cm = new THREE.Mesh(trackCoinGeo, trackCoinMat);
        const ln = i % 3;
        const yPos = i >= 5 ? 3.55 : 0.95; // 3 rooftop/sky coins + 5 ground coins!
        cm.position.set(laneXs[ln], yPos, -10 - i * 6.5);
        scene.add(cm);
        trackCoins.push({ mesh: cm, lane: ln, yPos, collected: false });
      }

      let magnetActive = false;
      let magnetTimer = 0;
      let magnetMesh: THREE.Group | null = null;
      let mysteryBoxMesh: THREE.Group | null = null;
      if (!isHighway) {
        magnetMesh = buildCoinMagnetMesh();
        magnetMesh.position.set(laneXs[1], 1.1, -26);
        scene.add(magnetMesh);

        mysteryBoxMesh = buildLuckyBlock(maxAnisotropy);
        mysteryBoxMesh.scale.setScalar(0.55);
        mysteryBoxMesh.position.set(laneXs[0], 0.9, -41);
        scene.add(mysteryBoxMesh);
      }

      // NEED FOR SPEED TRAFFIC: 6 Mixed Vehicles (4 Sedans + 2 Semi-Trucks), Roadblocks, Nitro Bottles & Turbo Pads!
      const trafficVehicles: Array<{ mesh: THREE.Group; lane: number; isTruck: boolean }> = [];
      const roadblocks: Array<{ mesh: THREE.Group; lane: number }> = [];
      let nitroBottle: THREE.Group | null = null;
      let turboPad: THREE.Mesh | null = null;

      if (isHighway) {
        [0x3b82f6, 0x10b981, 0xa855f7, 0xf59e0b].forEach((col, ti) => {
          const tc = buildTrafficCar(col);
          const ln = ti % 3;
          tc.position.set(laneXs[ln], 0, -18 - ti * 13);
          scene.add(tc);
          trafficVehicles.push({ mesh: tc, lane: ln, isTruck: false });
        });
        [0x1d4ed8, 0xdc2626].forEach((col, si) => {
          const truck = buildSemiTruck(col);
          const ln = (si * 2) % 3;
          truck.position.set(laneXs[ln], 0, -34 - si * 28);
          scene.add(truck);
          trafficVehicles.push({ mesh: truck, lane: ln, isTruck: true });
        });
        for (let r = 0; r < 2; r++) {
          const rb = buildRoadblockBarrier();
          const ln = (r + 1) % 3;
          rb.position.set(laneXs[ln], 0, -28 - r * 30);
          scene.add(rb);
          roadblocks.push({ mesh: rb, lane: ln });
        }
        nitroBottle = buildNitroBottle();
        nitroBottle.position.set(laneXs[1], 0, -24);
        scene.add(nitroBottle);

        turboPad = new THREE.Mesh(
          new THREE.PlaneGeometry(2.2, 4.2),
          new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide })
        );
        turboPad.rotation.x = -Math.PI / 2;
        turboPad.position.set(laneXs[0], 0.04, -32);
        scene.add(turboPad);
      }

      const triggerHoverboard = () => {
        if (!runner || hoverboardActive) return;
        hoverboardActive = true;
        hoverboardTimer = 12;
        if (hoverboardMesh) hoverboardMesh.visible = true;
        playSfx('win', mutedRef.current);
        spawnSparks3D(hero.position, 0x06b6d4, 18);
        setFeedback({ text: '🛹 HOVERBOARD AKTIV! 100% krockskydd i 12 sek!', ok: true });
      };

      const triggerNitro = () => {
        if (!car || nitroActive) return;
        if (nitroCharges <= 0) {
          setFeedback({ text: '⛽ Tom på Nitro! Plocka blå Nitro-flaskor på vägen!', ok: false });
          return;
        }
        nitroCharges -= 1;
        nitroActive = true;
        nitroTimer = 5.5;
        nitroFlames.forEach((fl) => {
          fl.visible = true;
        });
        playSfx('win', mutedRef.current);
        spawnSparks3D(hero.position, 0x38bdf8, 22);
        setFeedback({ text: `⚡ NITRO TURBO (${nitroCharges} kvar)! 2x fart & eldflammor!`, ok: true });
      };

      onKeyAction = (k) => {
        const l = k.toLowerCase();
        if (l === 'arrowleft' || l === 'a') laneIdx = Math.max(0, laneIdx - 1);
        if (l === 'arrowright' || l === 'd') laneIdx = Math.min(2, laneIdx + 1);
        if ((l === ' ' || l === 'arrowup' || l === 'w') && !isHighway && !jetpackActive) {
          if (jumpVy === 0 && (jumpY <= 0.1 || Math.abs(jumpY - 2.65) < 0.25)) {
            jumpVy = shoesTimer > 0 ? 12.2 : 9.8;
            playSfx('jump', mutedRef.current);
          }
        }
        if ((l === 'arrowdown' || l === 's') && !isHighway && !jetpackActive) {
          rollTimer = 0.72;
          if (jumpY > 0.2 && jumpY < 2.3) jumpVy = -14; // fast slam roll!
          playSfx('jump', mutedRef.current);
        }
        if (l === 'h' && !isHighway) triggerHoverboard();
        if ((l === 'shift' || l === 'n') && isHighway) triggerNitro();
        if (l === '1') laneIdx = 0;
        if (l === '2') laneIdx = 1;
        if (l === '3') laneIdx = 2;
      };

      onInteractAction = () => {
        if (!isHighway) triggerHoverboard();
        else triggerNitro();
      };

      onPointerDownScene = (ev) => {
        getNDC(ev);
        if (_vec2.x < -0.25) laneIdx = 0;
        else if (_vec2.x > 0.25) laneIdx = 2;
        else laneIdx = 1;
      };
      onAnswerInput = (val) => {
        const matchIdx = currentQ.choices.findIndex((c) => c === val);
        if (matchIdx >= 0) laneIdx = matchIdx;
      };

      const refreshGateNumbers = () => {
        currentQ.choices.forEach((val, idx) => {
          updateSignMesh(gateBoards[idx], String(val), {
            bg: gateColors[idx],
            fg: '#ffffff',
            border: '#fde047'
          });
        });
      };
      onQuestionSync = () => {
        if (!ended) refreshGateNumbers();
      };

      onGameAdmin = (cmd) => {
        if (cmd === 'runner-board' || cmd === 'highway-turbo' || cmd === 'abuse-runner' || cmd === 'abuse-highway' || cmd.startsWith('abuse-')) {
          if (cmd.startsWith('abuse-')) {
            score += 400;
            addCoins(35);
            onScoreChange(score, lives, streak);
          }
          if (runner) {
            hoverboardActive = true;
            hoverboardTimer = 30;
            magnetActive = true;
            magnetTimer = 25;
            if (hoverboardMesh) hoverboardMesh.visible = true;
            playSfx('win', mutedRef.current);
            setFeedback({ text: '👑 ADMIN HOVERBOARD & MAGNET 30s! +400p & +35 Mynt!', ok: true });
            return { ok: true, text: '👑 Hoverboard & Myntmagnet aktiverad i 30 sekunder!' };
          }
          if (car) {
            nitroCharges += 10;
            nitroActive = true;
            nitroTimer = 25;
            nitroFlames.forEach((fl) => {
              fl.visible = true;
            });
            playSfx('win', mutedRef.current);
            setFeedback({ text: '👑 ADMIN TURBO KAOS! +10 Nitro & 25s Turbo!', ok: true });
            return { ok: true, text: '👑 Admin gav +10 Nitro & 25s Nitro Turbo!' };
          }
        }
        if (cmd === 'solve') {
          registerRight(_vec3.copy(hero.position), '👑 Admin Port!');
          if (!ended) refreshGateNumbers();
          return { ok: true, text: '👑 Admin klarade matteporten!' };
        }
        return null;
      };

      const getAnswerLane = () => Math.max(0, currentQ.choices.indexOf(currentQ.answer));

      const collectOccupiedLanes = (zTarget: number, ignoreMesh?: THREE.Object3D): Set<number> => {
        const occupied = new Set<number>();
        const checkZ = (lane: number, oz: number, mesh: THREE.Object3D, minGap: number) => {
          if (mesh !== ignoreMesh && Math.abs(oz - zTarget) < minGap) {
            occupied.add(lane);
          }
        };
        subwayTrains.forEach((tr) => checkZ(tr.lane, tr.mesh.position.z, tr.mesh, 19));
        subwayHurdles.forEach((hr) => checkZ(hr.lane, hr.mesh.position.z, hr.mesh, 12));
        roadblocks.forEach((rb) => checkZ(rb.lane, rb.mesh.position.z, rb.mesh, 13));
        trafficVehicles.forEach((tc) => checkZ(tc.lane, tc.mesh.position.z, tc.mesh, tc.isTruck ? 16 : 12.5));
        if (Math.abs(zTarget - gateRow.position.z) < 19) {
          occupied.add(getAnswerLane());
        }
        return occupied;
      };

      const pickSafeSpawn = (baseZ: number, ignoreMesh?: THREE.Object3D): { lane: number; z: number } => {
        for (let attempt = 0; attempt < 6; attempt++) {
          const zCand = baseZ - attempt * 15;
          const occupied = collectOccupiedLanes(zCand, ignoreMesh);
          const free = [0, 1, 2].filter((ln) => !occupied.has(ln));
          // Ensure spawning here STILL leaves at least one open lane!
          if (free.length >= 2 || (free.length === 1 && !occupied.has(getAnswerLane()) && attempt >= 2)) {
            return { lane: free[Math.floor(Math.random() * free.length)], z: zCand };
          }
        }
        const ansLn = getAnswerLane();
        const nonAns = [0, 1, 2].filter((ln) => ln !== ansLn);
        return { lane: nonAns[Math.floor(Math.random() * nonAns.length)], z: baseZ - 90 };
      };

      // Guarantee initial spawn spacing leaves open lanes & answer corridor clear
      subwayTrains.forEach((tr, idx) => {
        const sp = pickSafeSpawn(-28 - idx * 24, tr.mesh);
        tr.lane = sp.lane;
        tr.mesh.position.set(laneXs[sp.lane], 0, sp.z);
        if (tr.ramp) tr.ramp.position.set(laneXs[sp.lane], 0, sp.z + 7.1);
      });
      subwayHurdles.forEach((hr, idx) => {
        const sp = pickSafeSpawn(-18 - idx * 16, hr.mesh);
        hr.lane = sp.lane;
        hr.mesh.position.set(laneXs[sp.lane], 0, sp.z);
      });
      trafficVehicles.forEach((tc, idx) => {
        const sp = pickSafeSpawn(-18 - idx * 14, tc.mesh);
        tc.lane = sp.lane;
        tc.mesh.position.set(laneXs[sp.lane], 0, sp.z);
      });
      roadblocks.forEach((rb, idx) => {
        const sp = pickSafeSpawn(-28 - idx * 30, rb.mesh);
        rb.lane = sp.lane;
        rb.mesh.position.set(laneXs[sp.lane], 0, sp.z);
      });

      let nearMissCombo = 0;
      let hudTimerTick = 0;
      onUpdate = (dt, elapsed) => {
        let baseSpeed = (isHighway ? 17.5 : 14) + Math.min(streak * 1.15, 14);
        if (hoverboardActive) baseSpeed *= 1.3;
        if (jetpackActive) baseSpeed *= 1.55;
        if (nitroActive) baseSpeed *= 1.85;
        const speed = baseSpeed * diff.speedMult;

        roadTex.offset.y -= dt * speed * 0.14;
        gateRow.position.z += speed * dt;

        if (!isHighway) {
          railwayTies.forEach((tie) => {
            tie.position.z += speed * dt;
            if (tie.position.z > 16) tie.position.z -= 190;
          });
        }

        if (rollTimer > 0) rollTimer = Math.max(0, rollTimer - dt);
        if (shoesTimer > 0) shoesTimer = Math.max(0, shoesTimer - dt);
        if (jetpackActive) {
          jetpackTimer -= dt;
          if (jetpackTimer <= 0) jetpackActive = false;
        }
        if (hoverboardActive) {
          hoverboardTimer -= dt;
          if (hoverboardMesh) hoverboardMesh.rotation.y = Math.sin(elapsed * 10) * 0.08;
          if (hoverboardTimer <= 0) {
            hoverboardActive = false;
            if (hoverboardMesh) hoverboardMesh.visible = false;
          }
        }
        if (nitroActive) {
          nitroTimer -= dt;
          nitroFlames.forEach((fl) => {
            fl.scale.set(1 + Math.sin(elapsed * 25) * 0.35, 1 + Math.cos(elapsed * 30) * 0.45, 1);
          });
          if (nitroTimer <= 0) {
            nitroActive = false;
            nitroFlames.forEach((fl) => {
              fl.visible = false;
            });
          }
        }
        if (magnetActive) {
          magnetTimer -= dt;
          if (magnetTimer <= 0) magnetActive = false;
        }
        if (magnetMesh) {
          magnetMesh.position.z += speed * dt;
          magnetMesh.rotation.y += dt * 3;
          if (Math.abs(magnetMesh.position.z - hero.position.z) < 2.2 && Math.abs(magnetMesh.position.x - hero.position.x) < 1.5) {
            magnetActive = true;
            magnetTimer = 9.0;
            magnetMesh.position.z = -58 - Math.random() * 20;
            magnetMesh.position.x = laneXs[Math.floor(Math.random() * 3)];
            playSfx('win', mutedRef.current);
            setFeedback({ text: '🧲 MYNTMAGNET AKTIVERAD! Suger in alla mynt!', ok: true });
          }
          if (magnetMesh.position.z > 12) {
            magnetMesh.position.z = -58 - Math.random() * 30;
            magnetMesh.position.x = laneXs[Math.floor(Math.random() * 3)];
          }
        }
        if (mysteryBoxMesh) {
          mysteryBoxMesh.position.z += speed * dt;
          mysteryBoxMesh.rotation.y += dt * 2.8;
          mysteryBoxMesh.position.y = 0.85 + Math.sin(elapsed * 4.5) * 0.2;
          if (Math.abs(mysteryBoxMesh.position.z - hero.position.z) < 2.0 && Math.abs(mysteryBoxMesh.position.x - hero.position.x) < 1.4) {
            mysteryBoxMesh.position.z = -70 - Math.random() * 25;
            mysteryBoxMesh.position.x = laneXs[Math.floor(Math.random() * 3)];
            const roll = Math.random();
            playSfx('win', mutedRef.current);
            spawnSparks3D(hero.position, 0xfacc15, 22);
            if (roll < 0.35 && !hoverboardActive) {
              hoverboardActive = true;
              hoverboardTimer = 12;
              if (hoverboardMesh) hoverboardMesh.visible = true;
              setFeedback({ text: '🎁 MYSTERY BOX: Gratis 🛹 Hoverboard (12s)!', ok: true });
            } else if (roll < 0.7) {
              magnetActive = true;
              magnetTimer = 9;
              setFeedback({ text: '🎁 MYSTERY BOX: Gratis 🧲 Myntmagnet (9s)!', ok: true });
            } else {
              score += 50;
              addCoins(18);
              onScoreChange(score, lives, streak);
              setFeedback({ text: '🎁 MYSTERY BOX: Jackpot +50 Poäng & +18 Mynt!', ok: true });
            }
          }
          if (mysteryBoxMesh.position.z > 12) {
            mysteryBoxMesh.position.z = -70 - Math.random() * 25;
            mysteryBoxMesh.position.x = laneXs[Math.floor(Math.random() * 3)];
          }
        }

        // Jetpack & Super Sneakers pickups
        if (jetpackPickup) {
          jetpackPickup.position.z += speed * dt;
          jetpackPickup.rotation.y += dt * 3;
          if (Math.abs(jetpackPickup.position.z - hero.position.z) < 2.0 && Math.abs(jetpackPickup.position.x - hero.position.x) < 1.4) {
            jetpackActive = true;
            jetpackTimer = 6.5;
            jetpackPickup.position.z = -75 - Math.random() * 25;
            jetpackPickup.position.x = laneXs[Math.floor(Math.random() * 3)];
            playSfx('win', mutedRef.current);
            spawnSparks3D(hero.position, 0xf97316, 22);
            setFeedback({ text: '🚀 JETPACK! Flyg över alla tåg & plocka guld i skyn!', ok: true });
          }
          if (jetpackPickup.position.z > 12) {
            jetpackPickup.position.z = -75 - Math.random() * 25;
            jetpackPickup.position.x = laneXs[Math.floor(Math.random() * 3)];
          }
        }
        if (sneakersPickup) {
          sneakersPickup.position.z += speed * dt;
          sneakersPickup.rotation.y += dt * 2.5;
          if (Math.abs(sneakersPickup.position.z - hero.position.z) < 2.0 && Math.abs(sneakersPickup.position.x - hero.position.x) < 1.4) {
            shoesTimer = 11.0;
            sneakersPickup.position.z = -62 - Math.random() * 20;
            sneakersPickup.position.x = laneXs[Math.floor(Math.random() * 3)];
            playSfx('win', mutedRef.current);
            setFeedback({ text: '👟 SUPER SNEAKERS! Hoppa upp på tågtaken!', ok: true });
          }
          if (sneakersPickup.position.z > 12) {
            sneakersPickup.position.z = -62 - Math.random() * 20;
            sneakersPickup.position.x = laneXs[Math.floor(Math.random() * 3)];
          }
        }

        // Guard + Dog Chase animation
        if (guardActor) {
          guardGapZ = THREE.MathUtils.damp(guardGapZ, streak >= 2 ? 4.4 : 2.9, 2, dt);
          guardActor.group.position.x = THREE.MathUtils.damp(guardActor.group.position.x, hero.position.x, 5, dt);
          guardActor.group.position.z = hero.position.z + guardGapZ;
          guardActor.legL.rotation.x = Math.sin(elapsed * 14) * 0.65;
          guardActor.legR.rotation.x = -Math.sin(elapsed * 14) * 0.65;
          guardActor.dog.position.y = Math.abs(Math.sin(elapsed * 16)) * 0.14;
        }

        // Dual Police Cruisers Flanking at Heat >= 2 in Highway 3x3
        if (policeCruisers.length > 0) {
          const heatLevel = Math.min(5, 1 + Math.floor(streak / 2) + (nitroActive ? 1 : 0));
          policeCruisers.forEach((pc, pi) => {
            const active = pi === 0 ? heatLevel >= 2 : heatLevel >= 3;
            pc.group.visible = active;
            if (active) {
              const flash = Math.sin(elapsed * 16 + pi) > 0;
              pc.sirenRed.visible = flash;
              pc.sirenBlue.visible = !flash;
              const flankLane = pi === 0 ? Math.max(0, laneIdx - 1) : Math.min(2, laneIdx + 1);
              const tz = hero.position.z + (pi === 0 ? 4.8 : 2.8) + Math.sin(elapsed * 2.5 + pi) * 1.4;
              pc.group.position.z = THREE.MathUtils.damp(pc.group.position.z, tz, 4, dt);
              pc.group.position.x = THREE.MathUtils.damp(pc.group.position.x, laneXs[flankLane], 3, dt);
            }
          });
        }

        trackBonusStars.forEach((star) => {
          star.position.z += speed * dt;
          star.rotation.y += dt * 3.0;
          if (Math.abs(star.position.z - hero.position.z) < 2.0 && Math.abs(star.position.x - hero.position.x) < 1.35) {
            star.position.z = -85 - Math.random() * 30;
            star.position.x = laneXs[Math.floor(Math.random() * 3)];
            score += 35;
            addCoins(3);
            if (isHighway) nitroCharges += 1;
            else {
              magnetActive = true;
              magnetTimer = Math.max(magnetTimer, 6);
            }
            onScoreChange(score, lives, streak);
            playSfx('win', mutedRef.current);
            spawnSparks3D(hero.position, 0x22d3ee, 16);
            setFeedback({ text: isHighway ? '⚡ Nitro-stjärna! +35p +3🪙' : '⭐ Magnet-stjärna! +35p +3🪙', ok: true });
          }
          if (star.position.z > 14) {
            star.position.z = -85 - Math.random() * 30;
            star.position.x = laneXs[Math.floor(Math.random() * 3)];
          }
        });

        sideProps.forEach((p) => {
          p.position.z += speed * dt;
          if (p.position.z > 18) p.position.z -= 208;
        });

        let standingFloorY = 0;

        // Per-frame Corridor & Anti-3-Lane-Wall Guard (keeps answer lane clear & never builds 3-lane walls!)
        const activeObstacles: Array<{
          lane: number;
          z: number;
          zBack: number;
          zFront: number;
          mesh: THREE.Object3D;
          setPos: (ln: number, nz: number) => void;
        }> = [];
        if (!isHighway) {
          subwayTrains.forEach((tr) =>
            activeObstacles.push({
              lane: tr.lane,
              z: tr.mesh.position.z,
              zBack: -5.0,
              zFront: tr.hasRamp ? 9.8 : 5.0,
              mesh: tr.mesh,
              setPos: (ln, nz) => {
                tr.lane = ln;
                tr.mesh.position.set(laneXs[ln], 0, nz);
                if (tr.ramp) tr.ramp.position.set(laneXs[ln], 0, nz + 7.1);
              }
            })
          );
          subwayHurdles.forEach((hr) =>
            activeObstacles.push({
              lane: hr.lane,
              z: hr.mesh.position.z,
              zBack: -1.5,
              zFront: 1.5,
              mesh: hr.mesh,
              setPos: (ln, nz) => {
                hr.lane = ln;
                hr.mesh.position.set(laneXs[ln], 0, nz);
                hr.cleared = false;
              }
            })
          );
        } else {
          trafficVehicles.forEach((tc) =>
            activeObstacles.push({
              lane: tc.lane,
              z: tc.mesh.position.z,
              zBack: tc.isTruck ? -3.8 : -2.3,
              zFront: tc.isTruck ? 3.8 : 2.3,
              mesh: tc.mesh,
              setPos: (ln, nz) => {
                tc.lane = ln;
                tc.mesh.position.set(laneXs[ln], 0, nz);
                tc.mesh.userData.overtaken = false;
              }
            })
          );
          roadblocks.forEach((rb) =>
            activeObstacles.push({
              lane: rb.lane,
              z: rb.mesh.position.z,
              zBack: -1.5,
              zFront: 1.5,
              mesh: rb.mesh,
              setPos: (ln, nz) => {
                rb.lane = ln;
                rb.mesh.position.set(laneXs[ln], 0, nz);
              }
            })
          );
        }

        const ansLaneNow = getAnswerLane();
        // Rule A: Never allow any obstacle to block the answer lane near the upcoming math gate
        if (gateRow.position.z > -42 && gateRow.position.z < 5.5) {
          const corridorMinZ = gateRow.position.z - 16;
          const corridorMaxZ = Math.min(gateRow.position.z + 18, 6.8);
          activeObstacles.forEach((obs) => {
            const obsMinZ = obs.z + obs.zBack;
            const obsMaxZ = obs.z + obs.zFront;
            const overlapsCorridor = obsMaxZ >= corridorMinZ && obsMinZ <= corridorMaxZ;
            if (obs.lane === ansLaneNow && overlapsCorridor && obsMinZ < 6.0) {
              const sp = pickSafeSpawn(-64 - Math.random() * 14, obs.mesh);
              obs.setPos(sp.lane, sp.z);
              obs.lane = sp.lane;
              obs.z = sp.z;
            }
          });
        }
        // Rule B: Break any accidental 3-lane wall caused by differential obstacle speeds
        activeObstacles.forEach((obsA) => {
          if (obsA.z < -48 || obsA.z > 2) return;
          const byLane: Array<typeof obsA | null> = [null, null, null];
          activeObstacles.forEach((obsB) => {
            if (Math.abs(obsB.z - obsA.z) < 15.5) {
              if (!byLane[obsB.lane] || obsB.z < byLane[obsB.lane]!.z) {
                byLane[obsB.lane] = obsB;
              }
            }
          });
          if (byLane[0] && byLane[1] && byLane[2]) {
            const upfield = [byLane[0], byLane[1], byLane[2]]
              .filter((o): o is typeof obsA => Boolean(o && o.z < -3.5))
              .sort((a, b) => a.z - b.z)[0];
            if (upfield) {
              const sp = pickSafeSpawn(-64 - Math.random() * 14, upfield.mesh);
              upfield.setPos(sp.lane, sp.z);
              upfield.lane = sp.lane;
              upfield.z = sp.z;
            }
          }
        });

        // Subway Surfers Trains, Climbable Ramps & Overhead Duck Signs
        if (!isHighway) {
          subwayTrains.forEach((tr) => {
            tr.mesh.position.z += (speed + 6.5) * dt;
            if (tr.ramp) tr.ramp.position.z = tr.mesh.position.z + 7.1;

            if (tr.lane === laneIdx && !jetpackActive) {
              // Climbing up the yellow train ramp!
              if (tr.hasRamp && tr.ramp) {
                const distToRamp = tr.ramp.position.z - hero.position.z;
                if (distToRamp > -2.6 && distToRamp < 2.6) {
                  const progress = THREE.MathUtils.clamp((2.6 - distToRamp) / 5.2, 0, 1);
                  standingFloorY = Math.max(standingFloorY, progress * 2.65);
                }
              }
              // Standing safely ON TOP of the train carriage!
              if (Math.abs(tr.mesh.position.z - hero.position.z) < 4.7) {
                if (jumpY >= 2.25) {
                  standingFloorY = Math.max(standingFloorY, 2.65);
                } else {
                  if (hoverboardActive) {
                    hoverboardActive = false;
                    if (hoverboardMesh) hoverboardMesh.visible = false;
                    playSfx('wrong', mutedRef.current);
                    spawnSparks3D(hero.position, 0x06b6d4, 24);
                    setFeedback({ text: '💥 HOVERBOARD SKYDDADE DIG FRÅN TÅGET!', ok: true });
                    const sp = pickSafeSpawn(-62 - Math.random() * 20, tr.mesh);
                    tr.lane = sp.lane;
                    tr.mesh.position.set(laneXs[tr.lane], 0, sp.z);
                    if (tr.ramp) tr.ramp.position.set(laneXs[tr.lane], 0, sp.z + 7.1);
                  } else {
                    const sp = pickSafeSpawn(-62 - Math.random() * 20, tr.mesh);
                    tr.lane = sp.lane;
                    tr.mesh.position.set(laneXs[tr.lane], 0, sp.z);
                    if (tr.ramp) tr.ramp.position.set(laneXs[tr.lane], 0, sp.z + 7.1);
                    guardGapZ = 1.6;
                    registerWrong(_vec3.copy(hero.position).setY(1.2), 'Påkörd av tåg!');
                    if (!ended) refreshGateNumbers();
                  }
                }
              }
            }
            if (tr.mesh.position.z > 16) {
              const sp = pickSafeSpawn(-58 - Math.random() * 24, tr.mesh);
              tr.lane = sp.lane;
              tr.mesh.position.set(laneXs[tr.lane], 0, sp.z);
              if (tr.ramp) tr.ramp.position.set(laneXs[tr.lane], 0, sp.z + 7.1);
            }
          });

          subwayHurdles.forEach((hr) => {
            hr.mesh.position.z += speed * dt;
            if (!hr.cleared && Math.abs(hr.mesh.position.z - hero.position.z) < 1.35 && hr.lane === laneIdx && !jetpackActive) {
              if (hr.kind === 'low') {
                if (jumpY >= 0.72) {
                  hr.cleared = true;
                  score += 8;
                  addCoins(2);
                  onScoreChange(score, lives, streak);
                  playSfx('jump', mutedRef.current);
                  spawnSparks3D(hero.position, 0xfacc15, 8);
                } else {
                  hr.cleared = true;
                  if (hoverboardActive) {
                    hoverboardActive = false;
                    if (hoverboardMesh) hoverboardMesh.visible = false;
                    setFeedback({ text: '💥 Hoverboard bröts men räddade dig!', ok: true });
                  } else {
                    guardGapZ = 1.5;
                    registerWrong(_vec3.copy(hero.position).setY(1.0), 'Krock med barrikad! Hoppa med Mellanslag!');
                    if (!ended) refreshGateNumbers();
                  }
                }
              } else {
                // Overhead sign: must DUCK/ROLL (`rollTimer > 0`) OR climb over (`jumpY >= 2.2`)!
                if (rollTimer > 0 || jumpY >= 2.2) {
                  hr.cleared = true;
                  score += 10;
                  addCoins(2);
                  onScoreChange(score, lives, streak);
                  playSfx('jump', mutedRef.current);
                  spawnSparks3D(hero.position, 0x38bdf8, 8);
                } else {
                  hr.cleared = true;
                  if (hoverboardActive) {
                    hoverboardActive = false;
                    if (hoverboardMesh) hoverboardMesh.visible = false;
                    setFeedback({ text: '💥 Hoverboard räddade dig från skylten!', ok: true });
                  } else {
                    guardGapZ = 1.5;
                    registerWrong(_vec3.copy(hero.position).setY(1.4), 'Skylt! Rulla under med ↓ / S!');
                    if (!ended) refreshGateNumbers();
                  }
                }
              }
            }
            if (hr.mesh.position.z > 12) {
              const sp = pickSafeSpawn(-48 - Math.random() * 22, hr.mesh);
              hr.lane = sp.lane;
              hr.mesh.position.set(laneXs[hr.lane], 0, sp.z);
              hr.cleared = false;
            }
          });
        }

        // Collectible Gold Coins (Ground, Train Rooftops & Jetpack Sky!)
        trackCoins.forEach((tc, i) => {
          tc.mesh.position.z += speed * dt;
          tc.mesh.rotation.z += dt * 3.5;

          if (magnetActive && !tc.collected && tc.mesh.position.z > -12 && tc.mesh.position.z < 8) {
            tc.mesh.position.x = THREE.MathUtils.damp(tc.mesh.position.x, hero.position.x, 10, dt);
            tc.mesh.position.y = THREE.MathUtils.damp(tc.mesh.position.y, hero.position.y + 0.8, 10, dt);
            tc.mesh.position.z = THREE.MathUtils.damp(tc.mesh.position.z, hero.position.z, 8, dt);
          }

          if (
            !tc.collected &&
            Math.abs(tc.mesh.position.z - hero.position.z) < 1.6 &&
            Math.abs(tc.mesh.position.x - hero.position.x) < 1.25 &&
            Math.abs(tc.mesh.position.y - (hero.position.y + 0.8)) < 1.65
          ) {
            tc.collected = true;
            tc.mesh.visible = false;
            score += 5;
            addCoins(2);
            onScoreChange(score, lives, streak);
            playSfx('jump', mutedRef.current);
          }
          if (tc.mesh.position.z > 10) {
            tc.mesh.position.z = -38 - Math.random() * 16;
            tc.lane = Math.floor(Math.random() * 3);
            tc.yPos = jetpackActive ? 4.8 : i >= 5 ? 3.55 : 0.95;
            tc.mesh.position.set(laneXs[tc.lane], tc.yPos, tc.mesh.position.z);
            tc.collected = false;
            tc.mesh.visible = true;
          }
        });

        // Highway 3x3: Mixed Traffic, Semi-Trucks, Police Roadblocks, Nitro Bottles & Turbo Pads
        if (isHighway) {
          if (nitroBottle) {
            nitroBottle.position.z += speed * dt;
            nitroBottle.rotation.y += dt * 3;
            if (Math.abs(nitroBottle.position.z - hero.position.z) < 2.0 && Math.abs(nitroBottle.position.x - hero.position.x) < 1.3) {
              nitroCharges += 1;
              nitroBottle.position.z = -48 - Math.random() * 18;
              nitroBottle.position.x = laneXs[Math.floor(Math.random() * 3)];
              playSfx('win', mutedRef.current);
              setFeedback({ text: `⚡ +1 Nitro-flaska! Totalt ${nitroCharges} laddningar (Tryck Shift/N)!`, ok: true });
            }
            if (nitroBottle.position.z > 10) {
              nitroBottle.position.z = -48 - Math.random() * 18;
              nitroBottle.position.x = laneXs[Math.floor(Math.random() * 3)];
            }
          }
          if (turboPad) {
            turboPad.position.z += speed * dt;
            if (Math.abs(turboPad.position.z - hero.position.z) < 2.2 && Math.abs(turboPad.position.x - hero.position.x) < 1.3 && !turboPad.userData.hit) {
              turboPad.userData.hit = true;
              score += 18;
              addCoins(4);
              onScoreChange(score, lives, streak);
              playSfx('win', mutedRef.current);
              setFeedback({ text: '🚀 TURBO-PLATTAN! +18 Poäng & +4 Mynt!', ok: true });
            }
            if (turboPad.position.z > 10) {
              turboPad.position.z = -52 - Math.random() * 20;
              turboPad.position.x = laneXs[Math.floor(Math.random() * 3)];
              turboPad.userData.hit = false;
            }
          }
          roadblocks.forEach((rb) => {
            rb.mesh.position.z += speed * dt;
            if (Math.abs(rb.mesh.position.z - hero.position.z) < 1.5 && Math.abs(rb.mesh.position.x - hero.position.x) < 1.2) {
              const sp = pickSafeSpawn(-56 - Math.random() * 16, rb.mesh);
              rb.lane = sp.lane;
              rb.mesh.position.set(laneXs[rb.lane], 0, sp.z);
              nearMissCombo = 0;
              registerWrong(_vec3.copy(hero.position).setY(1.2), '🚨 Polisens vägspärr!');
              if (!ended) refreshGateNumbers();
            }
            if (rb.mesh.position.z > 10) {
              const sp = pickSafeSpawn(-56 - Math.random() * 16, rb.mesh);
              rb.lane = sp.lane;
              rb.mesh.position.set(laneXs[rb.lane], 0, sp.z);
            }
          });
          trafficVehicles.forEach((tc) => {
            tc.mesh.position.z += (speed * (tc.isTruck ? 0.68 : 0.78)) * dt;
            const distZ = tc.mesh.position.z - hero.position.z;
            const distX = Math.abs(tc.mesh.position.x - hero.position.x);
            const hitZ = tc.isTruck ? 3.5 : 2.2;

            if (distZ > 0.5 && distZ < 2.2 && distX > 1.2 && distX < 2.5 && !tc.mesh.userData.overtaken) {
              tc.mesh.userData.overtaken = true;
              nearMissCombo = Math.min(10, nearMissCombo + 1);
              const ptsBonus = 15 * nearMissCombo;
              const cBonus = 2 + nearMissCombo;
              score += ptsBonus;
              addCoins(cBonus);
              onScoreChange(score, lives, streak);
              playSfx('jump', mutedRef.current);
              setFeedback({ text: `💨 TÄT OMKÖRNING ×${nearMissCombo}! +${ptsBonus}p & +${cBonus} Mynt!`, ok: true });
            }

            if (Math.abs(distZ) < hitZ && distX < 1.15) {
              const sp = pickSafeSpawn(-52 - Math.random() * 16, tc.mesh);
              tc.lane = sp.lane;
              tc.mesh.position.set(laneXs[tc.lane], 0, sp.z);
              tc.mesh.userData.overtaken = false;
              nearMissCombo = 0;
              registerWrong(_vec3.copy(hero.position).setY(1.2), tc.isTruck ? 'Krock med långtradare!' : 'Krock med trafik!');
              if (!ended) refreshGateNumbers();
            }
            if (tc.mesh.position.z > 11) {
              const sp = pickSafeSpawn(-48 - Math.random() * 18, tc.mesh);
              tc.lane = sp.lane;
              tc.mesh.position.set(laneXs[tc.lane], 0, sp.z);
              tc.mesh.userData.overtaken = false;
            }
          });
        }

        if (jetpackActive) {
          jumpY = THREE.MathUtils.damp(jumpY, 4.3, 8, dt);
          jumpVy = 0;
        } else {
          if (jumpY > standingFloorY || jumpVy > 0) {
            jumpVy -= 24 * dt;
            jumpY = Math.max(standingFloorY, jumpY + jumpVy * dt);
            if (jumpY <= standingFloorY) jumpVy = 0;
          } else {
            jumpY = standingFloorY;
          }
        }

        hero.position.x = THREE.MathUtils.damp(hero.position.x, laneXs[laneIdx], 12, dt);
        if (runner) {
          hero.scale.y = rollTimer > 0 ? 0.54 : 1.0;
          const swing = Math.sin(elapsed * 13) * 0.55;
          if (jetpackActive) {
            runner.leftLeg.rotation.x = 0.25;
            runner.rightLeg.rotation.x = -0.25;
            hero.position.y = jumpY + Math.sin(elapsed * 7) * 0.14;
          } else if (hoverboardActive) {
            runner.leftLeg.rotation.x = 0.15;
            runner.rightLeg.rotation.x = -0.15;
            runner.leftArm.rotation.x = -0.4;
            runner.rightArm.rotation.x = 0.4;
            hero.position.y = jumpY + 0.35 + Math.sin(elapsed * 8) * 0.08;
          } else {
            runner.leftLeg.rotation.x = swing;
            runner.rightLeg.rotation.x = -swing;
            runner.leftArm.rotation.x = -swing;
            runner.rightArm.rotation.x = swing;
            hero.position.y = jumpY + Math.abs(Math.sin(elapsed * 13)) * 0.1;
          }
        } else if (car) {
          car.wheels.forEach((w) => {
            w.rotation.x -= dt * speed * 0.8;
          });
          hero.rotation.z = THREE.MathUtils.damp(hero.rotation.z, (hero.position.x - laneXs[laneIdx]) * 0.08, 10, dt);
          const targetFov = nitroActive ? 78 : 56 + Math.min(streak * 1.4, 12);
          if (Math.abs(camera.fov - targetFov) > 0.02) {
            camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 4, dt);
            camera.updateProjectionMatrix();
          }
        }
        const stableCamY = 4.6 + (jetpackActive ? 4.3 : hoverboardActive ? jumpY + 0.35 : jumpY) * 0.55;
        camera.position.x = THREE.MathUtils.damp(camera.position.x, hero.position.x * 0.45, 6, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, stableCamY, 6, dt);
        _lookTarget.set(hero.position.x * 0.3, 1.35 + jumpY * 0.2, -10);
        _smoothLook.lerp(_lookTarget, 1 - Math.exp(-6 * dt));
        camera.lookAt(_smoothLook);

        hudTimerTick += dt;
        if (hudTimerTick >= 0.15) {
          hudTimerTick = 0;
          const rem = Math.max(0, 3.8 - gateRow.position.z) / speed;
          setTimerHud({ left: rem, max: 49.8 / speed });
          const mult = 1 + Math.min(4, Math.floor(streak / 2));
          const extraTags: string[] = [];
          if (!isHighway) {
            if (hoverboardActive) extraTags.push(`🛹 ${Math.ceil(hoverboardTimer)}s`);
            if (jetpackActive) extraTags.push(`🚀 ${Math.ceil(jetpackTimer)}s`);
            if (magnetActive) extraTags.push(`🧲 ${Math.ceil(magnetTimer)}s`);
          } else if (nitroActive) {
            extraTags.push(`⚡ NITRO ${Math.ceil(nitroTimer)}s`);
          }
          setArcadeHud({
            mult,
            combo: isHighway ? nearMissCombo : streak,
            nitro: isHighway ? nitroCharges : 0,
            extra: extraTags.length > 0 ? extraTags.join(' · ') : null
          });
        }

        if (gateRow.position.z >= 3.8) {
          const chosen = currentQ.choices[laneIdx];
          if (adminNoMathRef.current || chosen === currentQ.answer) {
            if (runner && !jetpackActive) jumpVy = Math.max(jumpVy, 6.0);
            registerRight(_vec3.set(hero.position.x, hero.position.y + 1.5, hero.position.z));
          } else {
            if (hoverboardActive) {
              hoverboardActive = false;
              if (hoverboardMesh) hoverboardMesh.visible = false;
              setFeedback({ text: '💥 Hoverboard räddade dig från fel grind!', ok: true });
              currentQ = generateMathQuestion(tablesRef.current, choiceCount);
              setQuestion(currentQ);
            } else {
              if (runner) guardGapZ = 1.6;
              registerWrong(_vec3.set(hero.position.x, hero.position.y + 1.5, hero.position.z));
            }
          }
          gateRow.position.z = -46;
          if (!ended) refreshGateNumbers();
        }
      };
      getPlayerPose = () => ({
        x: hero.position.x,
        y: hero.position.y,
        z: hero.position.z,
        yaw: hero.rotation.y
      });
    }


    // =========================================================================
    // 6. TSUNAMI 3x3 — MASSIVE 146m ESCAPE TSUNAMI FOR BRAINROTS (ROBLOX EDITION)
    // =========================================================================
    else if (slug === 'tsunami-3x3') {
      camera.position.set(0, 8.6, 20.7);
      _smoothLook.set(0, 0.9, 4.7);
      camera.lookAt(_smoothLook);
      addGradientSkyDome(scene, {
        topColor: '#0c4a6e',
        midColor: '#0284c7',
        horizonColor: '#7dd3fc',
        sun: true,
        sunColor: '#facc15'
      });
      // Safe Beach (+2 to +22) widened for 6 Co-op Player Bases + 11 Ocean Depth Zones down to -225m!
      addScenicHorizonRing(scene, { theme: 'ocean', innerRadius: 72, outerRadius: 162, count: 56 });
      const sandBump = makeSurfaceBumpTexture('grain', 12, maxAnisotropy);
      const sandBeach = new THREE.Mesh(
        new THREE.PlaneGeometry(72, 24),
        new THREE.MeshStandardMaterial({ color: 0xd4a359, bumpMap: sandBump, bumpScale: 0.045, roughness: 0.92 })
      );
      sandBeach.rotation.x = -Math.PI / 2;
      sandBeach.position.set(0, 0, 11.5);
      sandBeach.receiveShadow = true;
      scene.add(sandBeach);

      const shorelineFoam = new THREE.Mesh(
        new THREE.PlaneGeometry(72, 1.5),
        new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.55 })
      );
      shorelineFoam.rotation.x = -Math.PI / 2;
      shorelineFoam.position.set(0, 0.015, 2.0);
      scene.add(shorelineFoam);

      const oceanWaterTex = makeWaterTexture('#0284c7', '#7dd3fc', maxAnisotropy);
      oceanWaterTex.repeat.set(7, 3);

      const zoneBands: Array<{
        zStart: number;
        zEnd: number;
        col: number;
        archLabel: string;
        archCol: number;
        bgHex: string;
        borderHex: string;
      }> = [
        { zStart: 2, zEnd: -16, col: 0x0ea5e9, archLabel: 'COMMON (0-18m)', archCol: 0xf97316, bgHex: '#9a3412', borderHex: '#fdba74' },
        { zStart: -16, zEnd: -34, col: 0x0284c7, archLabel: 'UNCOMMON (18m)', archCol: 0x22c55e, bgHex: '#14532d', borderHex: '#86efac' },
        { zStart: -34, zEnd: -52, col: 0x0369a1, archLabel: 'RARE (36m)', archCol: 0x3b82f6, bgHex: '#1e3a8a', borderHex: '#93c5fd' },
        { zStart: -52, zEnd: -72, col: 0x075985, archLabel: 'EPIC (54m)', archCol: 0xa855f7, bgHex: '#581c87', borderHex: '#e9d5ff' },
        { zStart: -72, zEnd: -92, col: 0x1d4ed8, archLabel: 'LEGENDARY (74m)', archCol: 0x38bdf8, bgHex: '#0c4a6e', borderHex: '#7dd3fc' },
        { zStart: -92, zEnd: -110, col: 0x4338ca, archLabel: 'MYTHIC (94m)', archCol: 0xfacc15, bgHex: '#854d0e', borderHex: '#fef08a' },
        { zStart: -110, zEnd: -136, col: 0x1e1b4b, archLabel: 'SECRET & DIVINE (112m)', archCol: 0xec4899, bgHex: '#831843', borderHex: '#f472b6' },
        { zStart: -136, zEnd: -156, col: 0x312e81, archLabel: 'COSMIC (136m)', archCol: 0x818cf8, bgHex: '#312e81', borderHex: '#a5b4fc' },
        { zStart: -156, zEnd: -178, col: 0x090d16, archLabel: 'OG VOID (156m)', archCol: 0xfde047, bgHex: '#451a03', borderHex: '#fde047' },
        { zStart: -178, zEnd: -202, col: 0x172554, archLabel: 'ABYSSAL RIFT (180m)', archCol: 0x38bdf8, bgHex: '#0c4a6e', borderHex: '#7dd3fc' },
        { zStart: -202, zEnd: -225, col: 0x050811, archLabel: 'OMEGA TRENCH (205m+)', archCol: 0xfacc15, bgHex: '#451a03', borderHex: '#fde047' }
      ];

      zoneBands.forEach((zb) => {
        const len = zb.zStart - zb.zEnd;
        const midZ = (zb.zStart + zb.zEnd) / 2;
        const bandMesh = new THREE.Mesh(
          new THREE.PlaneGeometry(72, len),
          new THREE.MeshPhysicalMaterial({ map: oceanWaterTex, color: zb.col, roughness: 0.16, clearcoat: 0.9 })
        );
        bandMesh.rotation.x = -Math.PI / 2;
        bandMesh.position.set(0, -0.08, midZ);
        scene.add(bandMesh);

        const arch = buildZoneArch(zb.archLabel, zb.archCol, zb.bgHex, zb.borderHex, 52, maxAnisotropy);
        arch.position.set(0, 0, zb.zStart - 0.5);
        scene.add(arch);
      });

      // Side reef barrier walls widened to ±29.0m along the full 250m runway
      const wallMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 });
      [-29.0, 29.0].forEach((wx) => {
        const sideWall = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.4, 252), wallMat);
        sideWall.position.set(wx, 1.1, -102);
        scene.add(sideWall);
      });

      // Landmarks: Beach Lighthouse (right) & Deep Horizon Volcano Island (left)
      const lighthouse = new THREE.Group();
      const lhBase = new THREE.Mesh(
        new THREE.CylinderGeometry(1.9, 2.5, 9.5, 16),
        new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.6 })
      );
      lhBase.position.y = 4.75;
      const lhStripe = new THREE.Mesh(
        new THREE.CylinderGeometry(2.1, 2.25, 2.4, 16),
        new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.5 })
      );
      lhStripe.position.y = 5.0;
      const lhLamp = new THREE.Mesh(
        new THREE.SphereGeometry(1.25, 14, 12),
        new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: 0xfacc15, emissiveIntensity: 1.5 })
      );
      lhLamp.position.y = 10.2;
      const lhCap = new THREE.Mesh(
        new THREE.ConeGeometry(1.9, 2.2, 14),
        new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45 })
      );
      lhCap.position.y = 11.7;
      lighthouse.add(lhBase, lhStripe, lhLamp, lhCap);
      lighthouse.position.set(27.5, 0, 8.0);
      scene.add(lighthouse);

      const volcano = new THREE.Group();
      const vCone = new THREE.Mesh(
        new THREE.ConeGeometry(12, 16, 12),
        new THREE.MeshStandardMaterial({ color: 0x292524, roughness: 0.92 })
      );
      vCone.position.y = 7.5;
      const vLava = new THREE.Mesh(
        new THREE.CylinderGeometry(2.6, 3.2, 1.6, 12),
        new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xef4444, emissiveIntensity: 1.4 })
      );
      vLava.position.y = 14.8;
      volcano.add(vCone, vLava);
      volcano.position.set(-38, -0.5, -135);
      scene.add(volcano);

      // Palm trees framing the upper safe beach
      [
        [-24.2, 16.5],
        [-23.5, 5.5],
        [24.2, 16.5],
        [23.5, 5.5]
      ].forEach(([px, pz], i) => {
        const palm = buildPalmTree(0.95 + (i % 2) * 0.22);
        palm.position.set(px, 0, pz);
        scene.add(palm);
      });

      // 6 CO-OP BEACH BASES (Slot 0..5) along the beach so up to 6 players get their own Brainrot Base!
      const TSUNAMI_BASE_XS = [-15.5, -9.3, -3.1, 3.1, 9.3, 15.5];
      let assignedTsunamiSlot = getMyRoomSlot(slug) % 6;
      const basePos = { x: TSUNAMI_BASE_XS[assignedTsunamiSlot], z: 12.6 };

      const tsunamiBaseStalls = TSUNAMI_BASE_XS.map((bx, sIdx) => {
        const isMine = sIdx === assignedTsunamiSlot;
        const st = buildShopStall(isMine ? `DIN BAS #${sIdx + 1}` : `BAS #${sIdx + 1}`, isMine ? 0x16a34a : 0x334155, isMine ? '#14532d' : '#1e293b', maxAnisotropy);
        st.position.set(bx, 0, 12.6);
        st.rotation.y = Math.PI;
        scene.add(st);

        const padMarker = new THREE.Mesh(
          new THREE.PlaneGeometry(5.6, 5.2),
          new THREE.MeshBasicMaterial({ color: isMine ? 0x22c55e : 0x475569, transparent: true, opacity: isMine ? 0.22 : 0.12, side: THREE.DoubleSide })
        );
        padMarker.rotation.x = -Math.PI / 2;
        padMarker.position.set(bx, 0.02, 15.8);
        scene.add(padMarker);
        return { stall: st, padMarker, lastLabel: '' };
      });

      const baseRing = new THREE.Mesh(
        new THREE.RingGeometry(2.0, 2.5, 28),
        new THREE.MeshBasicMaterial({ color: 0x22c55e, side: THREE.DoubleSide })
      );
      baseRing.rotation.x = -Math.PI / 2;
      baseRing.position.set(basePos.x, 0.06, basePos.z - 0.8);
      scene.add(baseRing);

      // 16 Compact 3D Base Pedestals centered on the player's assigned Beach Base (4x4 grid inside 5.6m plot!)
      interface BasePedestalNode {
        pad: THREE.Mesh;
        ring: THREE.Mesh;
        x: number;
        z: number;
        ox: number;
        oz: number;
        unlocked: boolean;
        name: string;
        tier: null | BrainrotRarityTier;
        mutation: BrainrotMutation;
        ratePerSec: number;
        creatureMesh: THREE.Group | null;
      }
      const pedestals: BasePedestalNode[] = [];
      const pedGeo = new THREE.CylinderGeometry(0.48, 0.56, 0.22, 14);
      const lockedPadMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.85 });
      const openPadMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.45, metalness: 0.2 });

      for (let i = 0; i < 16; i++) {
        const col = i % 4;
        const row = Math.floor(i / 4);
        const ox = -1.95 + col * 1.3;
        const oz = 14.3 + row * 1.25;
        const px = basePos.x + ox;
        const pz = oz;
        const unlocked = i < 4;
        const pad = new THREE.Mesh(pedGeo, unlocked ? openPadMat : lockedPadMat);
        pad.position.set(px, 0.11, pz);
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(0.52, 0.64, 16),
          new THREE.MeshBasicMaterial({ color: unlocked ? 0x4ade80 : 0x94a3b8, side: THREE.DoubleSide })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(px, 0.04, pz);
        ring.visible = unlocked;
        scene.add(pad, ring);
        pedestals.push({
          pad,
          ring,
          x: px,
          z: pz,
          ox,
          oz,
          unlocked,
          name: '',
          tier: null,
          mutation: 'none',
          ratePerSec: 0,
          creatureMesh: null
        });
      }

      // Energy & 2x Multiplier Station (far left) & Base/Upgrade Shop (far right)
      const energyPos = { x: -20.2, z: 10.6 };
      const energyStall = buildShopStall('ENERGI 2X', 0x0284c7, '#0c4a6e', maxAnisotropy);
      energyStall.position.set(energyPos.x, 0, energyPos.z);
      energyStall.rotation.y = Math.PI * 0.72;
      scene.add(energyStall);

      const shopPos = { x: 20.2, z: 10.6 };
      const upgradeStall = buildShopStall('BAS & BUTIK', 0xf59e0b, '#78350f', maxAnisotropy);
      upgradeStall.position.set(shopPos.x, 0, shopPos.z);
      upgradeStall.rotation.y = -Math.PI * 0.72;
      scene.add(upgradeStall);

      const tsunamiHitBoxes: THREE.Mesh[] = [];
      let baseHitBox!: THREE.Mesh;
      const addTsunamiHit = (kind: 'base' | 'energy' | 'shop', x: number, z: number) => {
        const hb = new THREE.Mesh(
          new THREE.BoxGeometry(3.8, 3.6, 2.8),
          new THREE.MeshBasicMaterial({ visible: false })
        );
        hb.position.set(x, 1.8, z);
        hb.userData = { kind, x, z };
        scene.add(hb);
        tsunamiHitBoxes.push(hb);
        if (kind === 'base') baseHitBox = hb;
      };
      addTsunamiHit('base', basePos.x, basePos.z);
      addTsunamiHit('energy', energyPos.x, energyPos.z);
      addTsunamiHit('shop', shopPos.x, shopPos.z);

      // 12 Staggered Safety Trenches / Pits along the 225m runway
      const pitCoords: Array<[number, number]> = [
        [-6.5, 0.5],
        [5.8, -14.0],
        [-7.5, -31.0],
        [4.8, -49.0],
        [-6.2, -68.0],
        [7.2, -86.0],
        [-4.8, -104.0],
        [3.6, -118.0],
        [-6.0, -138.0],
        [5.4, -158.0],
        [-6.0, -184.0],
        [6.0, -208.0]
      ];
      pitCoords.forEach(([px, pz]) => {
        const hole = new THREE.Mesh(
          new THREE.CylinderGeometry(1.75, 1.5, 0.28, 24),
          new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 })
        );
        hole.position.set(px, -0.06, pz);
        const safetyRim = new THREE.Mesh(
          new THREE.RingGeometry(1.75, 2.15, 28),
          new THREE.MeshBasicMaterial({ color: 0x4ade80, side: THREE.DoubleSide })
        );
        safetyRim.rotation.x = -Math.PI / 2;
        safetyRim.position.set(px, 0.08, pz);
        scene.add(hole, safetyRim);
      });

      // 30 Named Brainrots across ALL 8 Rarity Tiers + Mutations!
      interface BeachCreatureNode {
        name: string;
        x: number;
        z: number;
        tier: BrainrotRarityTier;
        mutation: BrainrotMutation;
        coins: number;
        ratePerSec: number;
        mesh: THREE.Group;
        collected: boolean;
        respawnAt: number;
      }

      const rollMutation = (tier: BrainrotRarityTier): BrainrotMutation => {
        if (ownerForceMutationsRef.current) {
          return Math.random() < 0.5 ? 'rainbow' : 'diamond';
        }
        const r = Math.random();
        if (tier === 'common' || tier === 'uncommon') return r < 0.08 ? 'gold' : 'none';
        if (r < 0.06) return 'rainbow';
        if (r < 0.16) return 'diamond';
        if (r < 0.34) return 'gold';
        return 'none';
      };

      const mutMult = (m: BrainrotMutation) =>
        m === 'rainbow' ? 8 : m === 'diamond' ? 4 : m === 'gold' ? 2 : 1;

      const rawSpecs: Array<[string, number, number, BrainrotRarityTier, number, number]> = [
        // Common Reef (+2 to -16)
        ['Noobini Pizzanini', -10.5, -2.5, 'common', 10, 2],
        ['Noobini Pizzanini', -2.8, -6.5, 'common', 10, 2],
        ['Lirilì Larilà', 4.2, -8.5, 'common', 14, 3],
        ['Noobini Pizzanini', 10.8, -12.0, 'common', 14, 3],
        // Uncommon Lagoon (-16 to -34)
        ['Brr Brr Patapim', -9.2, -20.5, 'uncommon', 35, 8],
        ['Brr Brr Patapim', 2.4, -24.0, 'uncommon', 40, 9],
        ['Trippi Troppi', -3.6, -28.5, 'uncommon', 45, 10],
        ['Trippi Troppi', 9.6, -31.5, 'uncommon', 50, 12],
        // Rare Coral (-34 to -52)
        ['Chimpanzini Bananini', -8.8, -38.5, 'rare', 140, 32],
        ['Chimpanzini Bananini', 3.5, -42.0, 'rare', 160, 38],
        ['Boneca Ambalabu', -2.2, -46.5, 'rare', 190, 44],
        ['Boneca Ambalabu', 9.8, -50.0, 'rare', 210, 50],
        // Epic Trench (-52 to -72)
        ['Tung Tung Tung Sahur', -9.5, -56.5, 'epic', 650, 145],
        ['Tung Tung Tung Sahur', 2.8, -61.0, 'epic', 780, 175],
        ['Bombardiro Crocodilo', -4.2, -65.5, 'epic', 920, 210],
        ['Bombardiro Crocodilo', 9.0, -70.0, 'epic', 1100, 250],
        // Legendary Abyss (-72 to -92)
        ['Tralalero Tralala', -8.5, -76.5, 'legendary', 3500, 780],
        ['Tralalero Tralala', 3.2, -81.0, 'legendary', 4200, 950],
        ['Ballerina Cappuccina', -2.5, -86.5, 'legendary', 5000, 1200],
        ['Ballerina Cappuccina', 10.2, -90.0, 'legendary', 5800, 1400],
        // Mythic Ridge (-92 to -110)
        ['Cappuccino Assassino', -7.8, -96.5, 'mythic', 25000, 5500],
        ['Cappuccino Assassino', 4.6, -101.0, 'mythic', 32000, 7200],
        ['Frigo Camelo', -2.0, -106.5, 'mythic', 40000, 9000],
        // Secret & Divine Deep (-110 to -126)
        ['Garama & Madundung', -8.2, -114.0, 'secret', 200000, 45000],
        ['Garama & Madundung', 7.5, -116.5, 'secret', 260000, 60000],
        ['La Vacca Saturno', -3.0, -120.5, 'secret', 420000, 95000],
        ['Dragon Cannelloni', 0.0, -124.5, 'divine', 2500000, 600000],
        // Cosmic Abyss (-136 to -156)
        ['Cosmic Chimpanzini', -7.2, -142.0, 'cosmic', 18000000, 4200000],
        ['Meowl', 6.8, -150.0, 'cosmic', 35000000, 8500000],
        // OG Void (-156 to -178)
        ['Strawberry Elephant', -4.5, -163.0, 'og', 250000000, 62000000],
        ['Void Dragon', 2.0, -172.0, 'og', 950000000, 240000000],
        // Abyssal Rift & Omega Trench (-178 to -225) + Custom Ahmad Specials!
        ['Abyssal Kraken', -6.5, -186.0, 'og', 1400000000, 350000000],
        ['Omega Meowl', 6.5, -198.0, 'og', 2200000000, 560000000],
        ['Omega Leviathan', 0.0, -216.0, 'og', 4500000000, 1200000000],
        ['Ahmadini Supremeini', -8.0, -130.0, 'secret', 950000, 220000],
        ['Ahmad Tacosini', 7.5, -144.0, 'divine', 42000000, 9800000],
        ['Ahmadissimo Crabini', -5.5, -168.0, 'cosmic', 480000000, 115000000],
        ['King Ahmad Robloxini', 0.0, -222.0, 'og', 9000000000, 2400000000]
      ];

      const creatures: BeachCreatureNode[] = rawSpecs.map(([name, cx, cz, tier, cVal, rate]) => {
        const mut = rollMutation(tier);
        const m = mutMult(mut);
        const mesh = buildBeachCreature(tier, mut, name);
        if (tier === 'mythic' || tier === 'secret' || tier === 'divine' || tier === 'cosmic' || tier === 'og') {
          const beaconCol =
            tier === 'og'
              ? 0xfacc15
              : tier === 'cosmic'
                ? 0x818cf8
                : tier === 'divine'
                  ? 0xfde047
                  : tier === 'secret'
                    ? 0x06b6d4
                    : 0xfacc15;
          const beacon = new THREE.Mesh(
            new THREE.CylinderGeometry(0.18, 0.35, 9, 10),
            new THREE.MeshBasicMaterial({ color: beaconCol, transparent: true, opacity: 0.28, depthWrite: false })
          );
          beacon.position.y = 4.6;
          mesh.add(beacon);
        }
        mesh.position.set(cx, 0.05, cz);
        scene.add(mesh);
        return {
          name,
          x: cx,
          z: cz,
          tier,
          mutation: mut,
          coins: cVal * m,
          ratePerSec: rate * m,
          mesh,
          collected: false,
          respawnAt: 0
        };
      });

      // 7 Spinning Lucky Blocks (?) + 6 Floating Ocean Treasure Stars in deeper zones
      const luckyCoords: Array<{ x: number; z: number; minTier: BrainrotRarityTier }> = [
        { x: 11.2, z: -44.0, minTier: 'epic' },
        { x: -11.2, z: -64.0, minTier: 'legendary' },
        { x: 11.0, z: -98.0, minTier: 'mythic' },
        { x: -10.5, z: -122.0, minTier: 'secret' },
        { x: 10.2, z: -146.0, minTier: 'cosmic' },
        { x: -9.8, z: -168.0, minTier: 'og' },
        { x: 9.5, z: -194.0, minTier: 'og' }
      ];
      const luckyBlocks = luckyCoords.map((lc) => {
        const mesh = buildLuckyBlock(maxAnisotropy);
        mesh.position.set(lc.x, 0.1, lc.z);
        scene.add(mesh);
        return { ...lc, mesh, collected: false, respawnAt: 0 };
      });

      const treasureStars = [
        [-13.5, -24],
        [13.5, -52],
        [-14.0, -86],
        [14.0, -124],
        [-13.0, -162],
        [12.0, -206]
      ].map(([tx, tz]) => {
        const mesh = buildBonusStarPickup(0xfacc15);
        mesh.position.set(tx, 1.0, tz);
        scene.add(mesh);
        return { x: tx, z: tz, mesh, collected: false, respawnAt: 0 };
      });

      // 3D Player Hero spawned at assigned Co-op Beach Base
      const hero = buildRobloxAvatar();
      heroActorRef.current = hero;
      hero.group.position.set(basePos.x, 0, 10.2);
      hero.group.rotation.y = Math.PI;
      scene.add(hero.group);
      let heroY = 0;
      let heroVy = 0;

      const relocateTsunamiBase = (nextSlot: number) => {
        const clamped = ((nextSlot % 6) + 6) % 6;
        const oldX = basePos.x;
        assignedTsunamiSlot = clamped;
        basePos.x = TSUNAMI_BASE_XS[clamped];
        baseRing.position.set(basePos.x, 0.06, basePos.z - 0.8);
        baseHitBox.position.set(basePos.x, 1.8, basePos.z);
        baseHitBox.userData = { kind: 'base', x: basePos.x, z: basePos.z };
        pedestals.forEach((ped) => {
          ped.x = basePos.x + ped.ox;
          ped.pad.position.x = ped.x;
          ped.ring.position.x = ped.x;
          if (ped.creatureMesh) ped.creatureMesh.position.x = ped.x;
        });
        tsunamiBaseStalls.forEach((b, si) => {
          const isMine = si === clamped;
          (b.padMarker.material as THREE.MeshBasicMaterial).color.setHex(isMine ? 0x22c55e : 0x475569);
          (b.padMarker.material as THREE.MeshBasicMaterial).opacity = isMine ? 0.22 : 0.12;
        });
        if (Math.hypot(hero.group.position.x - oldX, hero.group.position.z - 10.2) < 4) {
          hero.group.position.set(basePos.x, 0, 10.2);
        }
        setFeedback({ text: `🏖️ Du fick Strandbas #${clamped + 1} (av 6 spelarbaser)!`, ok: true });
      };

      // Giant Tsunami Wave sweeping from deep ocean (-236m) onto beach (+10m)
      const wave = buildTsunamiWave();
      wave.scale.set(1.5, 1.15, 3.0);
      wave.rotation.y = -Math.PI / 2;
      wave.position.set(0, -0.4, -236);
      scene.add(wave);

      // Gameplay State (Escape Tsunami for Brainrots Economy, Rebirth & Collection Index)
      let tsunamiCoins = 25;
      let tsunamiInfinite = false;
      let tsunamiMilestoneTier = 0;
      let speedLv = 1;
      let bagLv = 1;
      let tankLv = 1;
      let jumpLv = 1;
      let baseSlots = 4;
      let baseMultLv = 1;
      let rebirths = 0;
      let boost2xTimer = 0;
      let shieldCharges = 0;
      let hasJetpack = false;
      let hasMagnet = false;
      const discoveredTiers = new Set<string>();
      let carryingQueue: Array<{ name: string; tier: BrainrotRarityTier; mutation: BrainrotMutation; coins: number; rate: number }> = [];
      let carryCoins = 0;
      let maxEnergy = 100;
      let energy = 100;
      let passiveAccum = 0;

      const checkTsunamiWealth = () => {
        const t = tsunamiCoins >= INFINITE_WEALTH_THRESHOLD ? 5 : tsunamiCoins >= 1e9 ? 4 : tsunamiCoins >= 1e6 ? 3 : tsunamiCoins >= 1e5 ? 2 : tsunamiCoins >= 1e3 ? 1 : 0;
        if (t > tsunamiMilestoneTier) {
          tsunamiMilestoneTier = t;
          if (t === 5) {
            if (!tsunamiInfinite) {
              tsunamiInfinite = true;
              addCoins(500);
            }
            triggerMilestoneBanner('♾️ 1T TSUNAMI-MYNT! (∞)', 'Alla strand-uppgraderingar är nu GRATIS + 500 Avatar-mynt!', true);
          } else if (t === 4) {
            triggerMilestoneBanner('💎 1B TSUNAMI-MILJARDÄR!', 'Snart 1T för oändliga pengar (∞)!');
          } else if (t === 3) {
            triggerMilestoneBanner('👑 1M TSUNAMI-MILJONÄR!', 'Fortsätt bygga din Brainrot-bas!');
          } else if (t === 2) {
            triggerMilestoneBanner('🌟 100K TSUNAMI-KLUBBEN!', 'Stor strandrikedom!');
          } else if (t === 1) {
            triggerMilestoneBanner('🌊 1 000 TSUNAMI-MYNT!', 'Fortsätt mot 1T (∞)!');
          }
        }
      };

      const WAVE_CYCLE: Array<{ label: string; timeMult: number; surgeSpeed: number; reachZ: number; heightScale: number; jumpClearY: number }> = [
        { label: 'Liten våg', timeMult: 1.0, surgeSpeed: 26, reachZ: 5.5, heightScale: 0.95, jumpClearY: 1.05 },
        { label: 'Stor Tsunami', timeMult: 0.9, surgeSpeed: 34, reachZ: 8.5, heightScale: 1.3, jumpClearY: 1.85 },
        { label: 'Blixtvåg!', timeMult: 0.72, surgeSpeed: 46, reachZ: 9.6, heightScale: 1.15, jumpClearY: 1.55 },
        { label: 'MEGA TSUNAMI!', timeMult: 1.05, surgeSpeed: 40, reachZ: 10.2, heightScale: 1.85, jumpClearY: 99 },
        { label: '🌋 Dödlig Lavavåg!', timeMult: 0.85, surgeSpeed: 48, reachZ: 10.4, heightScale: 1.75, jumpClearY: 99 },
        { label: '⚡ Hyper-Plasma!', timeMult: 0.75, surgeSpeed: 54, reachZ: 10.4, heightScale: 1.65, jumpClearY: 2.2 },
        { label: '🌌 Kosmisk Virvel!', timeMult: 0.95, surgeSpeed: 50, reachZ: 10.6, heightScale: 2.0, jumpClearY: 99 },
        { label: '👑 OG SUPERTSUNAMI!', timeMult: 1.1, surgeSpeed: 56, reachZ: 10.8, heightScale: 2.2, jumpClearY: 99 }
      ];
      let waveIdx = 0;
      const getWaveDuration = () => Math.max(5.2, 13.5 * diff.timeMult * WAVE_CYCLE[waveIdx].timeMult);
      let waveTimerMax = getWaveDuration();
      let waveTimeLeft = waveTimerMax;
      let waveSurging = false;
      let waveZ = -236;
      let hitCheckedThisWave = false;
      let walkTarget: THREE.Vector3 | null = null;
      let pendingTsunamiTarget: 'base' | 'energy' | 'shop' | null = null;

      const getRebirthMult = () => Math.pow(2, rebirths);

      const getIncomePerSec = () => {
        const baseSum = pedestals.reduce((s, p) => s + (p.unlocked && p.tier ? p.ratePerSec : 0), 0);
        return Math.round(baseSum * baseMultLv * getRebirthMult() * (boost2xTimer > 0 ? 2 : 1));
      };

      const getZoneNameAtZ = (z: number) => {
        if (z > 2) return 'Säker Bas';
        if (z > -16) return 'Common Reef';
        if (z > -34) return 'Uncommon Lagoon';
        if (z > -52) return 'Rare Coral';
        if (z > -72) return 'Epic Trench';
        if (z > -92) return 'Legendary Abyss';
        if (z > -110) return 'Mythic Ridge';
        if (z > -136) return 'Secret & Divine';
        if (z > -156) return 'Cosmic Abyss';
        if (z > -178) return 'OG Void';
        if (z > -202) return 'Abyssal Rift';
        return 'Omega Trench';
      };

      const pushTsunamiHud = (safe: boolean) => {
        const pz = hero.group.position.z;
        const distM = Math.max(0, Math.round(2 - pz));
        setTsunamiHud({
          coins: tsunamiCoins,
          carrying: carryingQueue.length,
          capacity: 2 + bagLv * 2,
          carryCoins,
          energy: Math.round(energy),
          maxEnergy,
          waveKind: WAVE_CYCLE[waveIdx].label,
          waveAlert: waveSurging || waveTimeLeft < 2.2,
          safe,
          speedLv,
          bagLv,
          tankLv,
          jumpLv,
          baseSlots,
          pedestalsUsed: pedestals.filter((p) => p.unlocked && p.tier !== null).length,
          incomePerSec: getIncomePerSec(),
          baseMultLv,
          boostLeft: Math.ceil(boost2xTimer),
          zoneName: getZoneNameAtZ(pz),
          distanceM: distM,
          rebirths,
          discoveredCount: discoveredTiers.size,
          shieldCharges,
          hasJetpack,
          hasMagnet,
          infiniteUnlocked: tsunamiInfinite || tsunamiCoins >= INFINITE_WEALTH_THRESHOLD
        });
      };
      pushTsunamiHud(true);
      setTimerHud({ left: waveTimeLeft, max: waveTimerMax });

      camera.position.set(0, 9.2, 20.0);
      camera.lookAt(0, 0.8, 3);

      const bankCreaturesAtBase = () => {
        if (carryingQueue.length <= 0) return;
        const payout = Math.round(carryCoins * getRebirthMult() * diff.coinMult);
        const avatarEarn = Math.max(4, Math.min(60, Math.round(carryingQueue.length * 4 + Math.log10(Math.max(10, payout)) * 5)));
        tsunamiCoins += payout;
        checkTsunamiWealth();
        addCoins(avatarEarn);
        score += carryingQueue.length * 40;
        correctCount += carryingQueue.length;

        const sorted = [...carryingQueue].sort((a, b) => b.rate - a.rate);
        let placedCount = 0;
        sorted.forEach((item) => {
          discoveredTiers.add(item.tier);
          const emptyPed = pedestals.find((p) => p.unlocked && p.tier === null);
          const weakerPed = !emptyPed
            ? pedestals
                .filter((p) => p.unlocked && p.tier !== null && p.ratePerSec < item.rate)
                .sort((a, b) => a.ratePerSec - b.ratePerSec)[0]
            : undefined;
          const targetPed = emptyPed || weakerPed;
          if (targetPed) {
            if (targetPed.creatureMesh) {
              scene.remove(targetPed.creatureMesh);
            }
            const cMesh = buildBeachCreature(item.tier, item.mutation, item.name);
            cMesh.position.set(targetPed.x, 0.25, targetPed.z);
            scene.add(cMesh);
            targetPed.creatureMesh = cMesh;
            targetPed.name = item.name;
            targetPed.tier = item.tier;
            targetPed.mutation = item.mutation;
            targetPed.ratePerSec = item.rate;
            placedCount += 1;
          }
        });

        playSfx('win', mutedRef.current);
        spawnSparks3D(_vec3.copy(hero.group.position).setY(1.5), 0xfacc15, 24);
        setFeedback({
          text: `Lämnade ${carryingQueue.length} Brainrots! +${formatBigNumber(payout)} 🪙${placedCount > 0 ? ` (${placedCount} nya på Bas!)` : ''}`,
          ok: true
        });
        carryingQueue = [];
        carryCoins = 0;
        onScoreChange(score, lives, streak);
      };

      const buyTsunamiUpgrade = (kind: string) => {
        const isInf = tsunamiInfinite || tsunamiCoins >= INFINITE_WEALTH_THRESHOLD;
        const effPrice = (raw: number) => (isInf ? 0 : raw);

        if (kind === 'speed') {
          const price = effPrice(Math.round(15 * Math.pow(1.85, speedLv - 1)));
          if (tsunamiCoins < price) {
            setFeedback({ text: `Behöver ${formatBigNumber(price)} Tsunami-mynt för Snabbhet!`, ok: false });
            return;
          }
          tsunamiCoins -= price;
          speedLv += 1;
          playSfx('win', mutedRef.current);
          setFeedback({ text: `👟 Snabbhet nivå ${speedLv} köpt! Nu når du djupare zoner!`, ok: true });
        } else if (kind === 'bag') {
          const price = effPrice(20 * Math.pow(2, bagLv - 1));
          if (tsunamiCoins < price) {
            setFeedback({ text: `Behöver ${formatBigNumber(price)} Tsunami-mynt för Ryggsäck!`, ok: false });
            return;
          }
          tsunamiCoins -= price;
          bagLv += 1;
          playSfx('win', mutedRef.current);
          setFeedback({ text: `🎒 Ryggsäck uppgraderad till ${2 + bagLv * 2} platser!`, ok: true });
        } else if (kind === 'jump') {
          const price = effPrice(25 * Math.pow(2, jumpLv - 1));
          if (tsunamiCoins < price) {
            setFeedback({ text: `Behöver ${formatBigNumber(price)} Tsunami-mynt för Hoppkraft!`, ok: false });
            return;
          }
          tsunamiCoins -= price;
          jumpLv += 1;
          playSfx('win', mutedRef.current);
          setFeedback({ text: `🦘 Hoppkraft nivå ${jumpLv} köpt!`, ok: true });
        } else if (kind === 'tank') {
          const price = effPrice(20 * Math.pow(2, tankLv - 1));
          if (tsunamiCoins < price) {
            setFeedback({ text: `Behöver ${formatBigNumber(price)} Tsunami-mynt för Energitank!`, ok: false });
            return;
          }
          tsunamiCoins -= price;
          tankLv += 1;
          maxEnergy += 35;
          energy = maxEnergy;
          playSfx('win', mutedRef.current);
          setFeedback({ text: `⚡ Maxenergi ökad till ${maxEnergy}!`, ok: true });
        } else if (kind === 'expand') {
          if (baseSlots >= 16) {
            setFeedback({ text: 'Din Bas har redan alla 16 piedestaler upplåsta!', ok: true });
            return;
          }
          const price = effPrice(baseSlots === 4 ? 120 : baseSlots === 8 ? 1800 : 35000);
          if (tsunamiCoins < price) {
            setFeedback({ text: `Behöver ${formatBigNumber(price)} Tsunami-mynt för Bas-utbyggnad!`, ok: false });
            return;
          }
          tsunamiCoins -= price;
          const nextSlots = Math.min(16, baseSlots + 4);
          for (let i = baseSlots; i < nextSlots; i++) {
            pedestals[i].unlocked = true;
            pedestals[i].pad.material = openPadMat;
            pedestals[i].ring.visible = true;
            (pedestals[i].ring.material as THREE.MeshBasicMaterial).color.setHex(0x4ade80);
          }
          baseSlots = nextSlots;
          playSfx('win', mutedRef.current);
          setFeedback({ text: `🏛️ Bas utökad till ${baseSlots} piedestaler!`, ok: true });
        } else if (kind === 'shield') {
          const price = effPrice(650);
          if (tsunamiCoins < price) {
            setFeedback({ text: `Behöver ${formatBigNumber(price)} Tsunami-mynt för Vågsköld!`, ok: false });
            return;
          }
          tsunamiCoins -= price;
          shieldCharges += 1;
          playSfx('win', mutedRef.current);
          setFeedback({ text: `🛡️ Vågsköld köpt (${shieldCharges} st)! Skyddar mot 1 vågträff!`, ok: true });
        } else if (kind === 'jetpack') {
          if (hasJetpack) {
            setFeedback({ text: 'Du äger redan Jetpack-glidaren!', ok: true });
            return;
          }
          const price = effPrice(4500);
          if (tsunamiCoins < price) {
            setFeedback({ text: `Behöver ${formatBigNumber(price)} Tsunami-mynt för Jetpack!`, ok: false });
            return;
          }
          tsunamiCoins -= price;
          hasJetpack = true;
          playSfx('win', mutedRef.current);
          setFeedback({ text: '🚀 JETPACK GLIDARE KÖPT! Långsam svävning när du hoppar!', ok: true });
        } else if (kind === 'magnet') {
          if (hasMagnet) {
            setFeedback({ text: 'Du äger redan Brainrot-magneten!', ok: true });
            return;
          }
          const price = effPrice(18000);
          if (tsunamiCoins < price) {
            setFeedback({ text: `Behöver ${formatBigNumber(price)} Tsunami-mynt för Brainrot-magnet!`, ok: false });
            return;
          }
          tsunamiCoins -= price;
          hasMagnet = true;
          playSfx('win', mutedRef.current);
          setFeedback({ text: '🧲 BRAINROT-MAGNET KÖPT! Drar automatiskt in Brainrots inom 4.6m!', ok: true });
        } else if (kind === 'basemult') {
          const price = effPrice(80 * Math.pow(3, baseMultLv - 1));
          if (tsunamiCoins < price) {
            setFeedback({ text: `Behöver ${formatBigNumber(price)} Tsunami-mynt för att levla upp Basen!`, ok: false });
            return;
          }
          tsunamiCoins -= price;
          baseMultLv += 1;
          playSfx('win', mutedRef.current);
          setFeedback({ text: `⬆️ Bas-multiplikator nu ${baseMultLv}× Tsunami-mynt/sek!`, ok: true });
        } else if (kind === 'rebirth') {
          const price = effPrice(15000 * Math.pow(10, rebirths));
          if (tsunamiCoins < price) {
            setFeedback({ text: `Behöver ${formatBigNumber(price)} Tsunami-mynt för Rebirth!`, ok: false });
            return;
          }
          setRebirthConfirm({
            title: `🔄 Rebirth #${rebirths + 1} i Escape Tsunami?`,
            subtitle: 'Varning! Om du gör Rebirth förlorar du dina nuvarande framsteg i denna runda i utbyte mot permanent styrka.',
            loses: [
              'Alla dina Tsunami-mynt (återställs till 50 🪙) & eventuell Oändlig (∞) status',
              'Snabbhet, Ryggsäck, Hoppkraft, Energitank & Bas-multiplikator (återställs till Nivå 1)',
              'Alla Brainrots du just nu bär i ryggsäcken'
            ],
            gains: [
              `Permanent ${Math.pow(2, rebirths + 1)}× inkomst & skattbonus hela rundan`,
              '+25 Avatar-mynt & +500 poäng direkt',
              `Rebirth-titel R${rebirths + 1}`
            ],
            onConfirm: () => {
              setRebirthConfirm(null);
              buyTsunamiUpgrade('rebirth-confirmed');
            }
          });
          return;
        } else if (kind === 'rebirth-confirmed') {
          rebirths += 1;
          tsunamiCoins = 50;
          tsunamiInfinite = false;
          tsunamiMilestoneTier = 0;
          speedLv = 1;
          bagLv = 1;
          tankLv = 1;
          jumpLv = 1;
          baseMultLv = 1;
          maxEnergy = 100;
          energy = 100;
          carryingQueue = [];
          carryCoins = 0;
          score += 500;
          addCoins(25);
          onScoreChange(score, lives, streak);
          playSfx('win', mutedRef.current);
          setFeedback({
            text: `🔄 REBIRTH ${rebirths}! Permanent ${getRebirthMult()}× inkomst & +25 Avatar-mynt!`,
            ok: true
          });
        }
        pushTsunamiHud(hero.group.position.z >= 10.8);
        spawnSparks3D(_vec3.copy(hero.group.position).setY(1.5), 0xfacc15, 16);
      };

      onShopBuy = (item) => {
        buyTsunamiUpgrade(item);
      };

      onGameAdmin = (cmd, arg) => {
        if (cmd === 'game-money') {
          const amt = arg ?? 10000;
          tsunamiCoins += amt;
          checkTsunamiWealth();
          pushTsunamiHud(true);
          return { ok: true, text: `🌊 +${formatBigNumber(amt)} Tsunami-mynt!` };
        }
        if (cmd === 'tsunami-coins') {
          const amt = arg ?? 10_000_000;
          tsunamiCoins += amt;
          checkTsunamiWealth();
          pushTsunamiHud(true);
          playSfx('win', mutedRef.current);
          return { ok: true, text: `👑 Gav +${formatBigNumber(amt)} Tsunami-mynt!` };
        }
        if (cmd === 'tsunami-max') {
          speedLv = Math.max(speedLv, 10);
          bagLv = Math.max(bagLv, 10);
          tankLv = Math.max(tankLv, 10);
          jumpLv = Math.max(jumpLv, 10);
          baseMultLv = Math.max(baseMultLv, 12);
          maxEnergy = Math.max(maxEnergy, 415);
          energy = maxEnergy;
          boost2xTimer = 180;
          shieldCharges = Math.max(shieldCharges, 10);
          hasJetpack = true;
          hasMagnet = true;
          for (let i = 0; i < pedestals.length; i++) {
            pedestals[i].unlocked = true;
            pedestals[i].pad.material = openPadMat;
            pedestals[i].ring.visible = true;
            (pedestals[i].ring.material as THREE.MeshBasicMaterial).color.setHex(0x4ade80);
          }
          baseSlots = 16;
          pushTsunamiHud(true);
          spawnSparks3D(hero.group.position, 0x06b6d4, 24);
          playSfx('win', mutedRef.current);
          return { ok: true, text: '👑 Maxade Bas (16 platser), Jetpack, Magnet, Sköldar & 2× Boost!' };
        }
        if (cmd === 'tsunami-shield') {
          shieldCharges += 10;
          hasJetpack = true;
          hasMagnet = true;
          pushTsunamiHud(true);
          spawnSparks3D(hero.group.position, 0x38bdf8, 22);
          playSfx('win', mutedRef.current);
          return { ok: true, text: '🛡️ Gav +10 Vågsköldar + Jetpack + Brainrot-magnet!' };
        }
        if (cmd === 'tsunami-brainrots' || cmd === 'abuse-tsunami' || cmd.startsWith('abuse-')) {
          for (let i = 0; i < pedestals.length; i++) {
            const ped = pedestals[i];
            ped.unlocked = true;
            ped.pad.material = openPadMat;
            ped.ring.visible = true;
            (ped.ring.material as THREE.MeshBasicMaterial).color.setHex(0x4ade80);
            if (ped.creatureMesh) scene.remove(ped.creatureMesh);
            const tier: BrainrotRarityTier = i < 4 ? 'og' : i < 8 ? 'cosmic' : i % 2 === 0 ? 'divine' : 'secret';
            const curEv = activeAbuseRef.current;
            const mut: BrainrotMutation =
              curEv?.eventId === 'ahmad-snap' || curEv?.mutation === 'ahmad'
                ? 'ahmad'
                : curEv?.eventId === 'taco-rain' || curEv?.mutation === 'taco'
                  ? 'taco'
                  : curEv?.eventId === 'crab-raid' || curEv?.mutation === 'crabbed'
                    ? 'crabbed'
                    : curEv?.eventId === 'winter-blizzard' || curEv?.mutation === 'winter'
                      ? 'winter'
                      : 'rainbow';
            const trs: BrainrotTrait[] =
              curEv?.traits && curEv.traits.length > 0
                ? (curEv.traits as BrainrotTrait[])
                : curEv?.eventId === 'ahmad-snap'
                  ? ['ahmad', 'taco', 'crab']
                  : [];
            const name =
              i % 4 === 0
                ? 'King Ahmad Robloxini'
                : i % 4 === 1
                  ? 'Ahmadissimo Crabini'
                  : i % 4 === 2
                    ? 'Ahmad Tacosini'
                    : 'Ahmadini Supremeini';
            const cMesh = buildBeachCreature(tier, mut, name, trs);
            cMesh.position.set(ped.x, 0.25, ped.z);
            scene.add(cMesh);
            ped.creatureMesh = cMesh;
            ped.name = name;
            ped.tier = tier;
            ped.mutation = mut;
            ped.ratePerSec =
              tier === 'og' ? 240000000 : tier === 'cosmic' ? 8500000 : tier === 'divine' ? 750000 : 95000;
            discoveredTiers.add(tier);
          }
          baseSlots = 16;
          if (cmd !== 'tsunami-brainrots') {
            tsunamiCoins += 10_000_000;
            checkTsunamiWealth();
            boost2xTimer = Math.max(boost2xTimer, 90);
            hasJetpack = true;
            hasMagnet = true;
            waveSurging = false;
            waveZ = -236;
            wave.position.z = -236;
            waveTimerMax = 45;
            waveTimeLeft = 45;
            addCoins(40);
            score += 500;
            onScoreChange(score, lives, streak);
          }
          pushTsunamiHud(true);
          spawnSparks3D(hero.group.position, 0xfacc15, 26);
          playSfx('win', mutedRef.current);
          setFeedback({ text: '👑 OWNER ADMIN ABUSE! OG/Cosmic Brainrots + 2× Inkomst + Fryst Våg!', ok: true });
          return { ok: true, text: '👑 Fyllde alla 16 piedestaler med Rainbow OG/Cosmic/Divine Brainrots!' };
        }
        if (cmd === 'tsunami-freeze') {
          waveSurging = false;
          waveZ = -236;
          wave.position.z = -236;
          waveTimerMax = 45;
          waveTimeLeft = 45;
          pushTsunamiHud(true);
          return { ok: true, text: '🧊 Sköt tillbaka vågen (-236m) och återställde 45s lugn tid!' };
        }
        if (cmd === 'solve') {
          energy = maxEnergy;
          boost2xTimer = 60;
          setTsunamiMenu(null);
          registerRight(_vec3.copy(hero.group.position).setY(1.8), '👑 Admin Energi & 2×!');
          pushTsunamiHud(true);
          return { ok: true, text: '👑 Full energi + 2× Basinkomst i 60s!' };
        }
        return null;
      };

      onAnswerInput = (val) => {
        if (ended) return;
        if (adminNoMathRef.current || val === currentQ.answer) {
          energy = maxEnergy;
          boost2xTimer = 30;
          setTsunamiMenu(null);
          streak += 1;
          correctCount += 1;
          const pts = Math.round(20 * diff.coinMult);
          score += pts;
          addCoins(4);
          playSfx('correct', mutedRef.current);
          spawnSparks3D(_vec3.copy(hero.group.position).setY(1.8), 0x38bdf8, 18);
          setFeedback({ text: `⚡ Energi 100% + 2× Basinkomst i 30s! +${pts}p & +4 Avatar-mynt`, ok: true });
          currentQ = generateMathQuestion(tablesRef.current, choiceCount);
          setQuestion(currentQ);
          onScoreChange(score, lives, streak);
        } else {
          streak = 0;
          playSfx('wrong', mutedRef.current);
          setFeedback({ text: `Fel! ${currentQ.a} × ${currentQ.b} = ${currentQ.answer}. Försök igen!`, ok: false });
          currentQ = generateMathQuestion(tablesRef.current, choiceCount);
          setQuestion(currentQ);
        }
      };

      onInteractAction = () => {
        if (tsunamiMenuRef.current) return;
        pendingTsunamiTarget = null;
        const px = hero.group.position.x;
        const pz = hero.group.position.z;
        if (Math.hypot(px - basePos.x, pz - basePos.z) < 3.4) {
          if (carryingQueue.length > 0) bankCreaturesAtBase();
          else setTsunamiMenu('shop');
          return;
        }
        if (Math.hypot(px - energyPos.x, pz - energyPos.z) < 3.6) {
          if (adminNoMathRef.current) {
            onAnswerInput(currentQ.answer);
            return;
          }
          currentQ = generateMathQuestion(tablesRef.current, choiceCount);
          setQuestion(currentQ);
          setTsunamiMenu('energy');
          return;
        }
        if (Math.hypot(px - shopPos.x, pz - shopPos.z) < 3.6) {
          setTsunamiMenu('shop');
          return;
        }
        if (heroY <= 0.05) {
          heroVy = 7.4 + (jumpLv - 1) * 1.65;
          playSfx('jump', mutedRef.current);
        }
      };

      onKeyAction = (k) => {
        if (k === 'Escape') {
          setTsunamiMenu(null);
          return;
        }
        if (tsunamiMenuRef.current) {
          if (tsunamiMenuRef.current === 'energy') {
            const num = Number(k);
            if (num >= 1 && num <= 3 && typeof currentQ.choices[num - 1] === 'number') {
              onAnswerInput(currentQ.choices[num - 1]);
            }
          }
          return;
        }
        const l = k.toLowerCase();
        if (l === 'e') onInteractAction();
        else if (l === ' ') {
          const px = hero.group.position.x;
          const pz = hero.group.position.z;
          const nearAny =
            Math.hypot(px - basePos.x, pz - basePos.z) < 3.4 ||
            Math.hypot(px - energyPos.x, pz - energyPos.z) < 3.6 ||
            Math.hypot(px - shopPos.x, pz - shopPos.z) < 3.6;
          if (nearAny) onInteractAction();
          else if (heroY <= 0.05) {
            heroVy = 7.4 + (jumpLv - 1) * 1.65;
            playSfx('jump', mutedRef.current);
          }
        }
      };

      onPointerDownScene = (ev) => {
        if (tsunamiMenuRef.current) return;
        getNDC(ev);
        raycaster.setFromCamera(_vec2, camera);
        const stallHits = raycaster.intersectObjects(tsunamiHitBoxes, false);
        if (stallHits.length > 0) {
          const { kind, x, z } = stallHits[0].object.userData as {
            kind: 'base' | 'energy' | 'shop';
            x: number;
            z: number;
          };
          const d = Math.hypot(hero.group.position.x - x, hero.group.position.z - z);
          if (d < 3.8) {
            walkTarget = null;
            pendingTsunamiTarget = null;
            if (kind === 'base') {
              if (carryingQueue.length > 0) bankCreaturesAtBase();
              else setTsunamiMenu('shop');
            } else if (kind === 'energy') {
              if (adminNoMathRef.current) {
                onAnswerInput(currentQ.answer);
              } else {
                currentQ = generateMathQuestion(tablesRef.current, choiceCount);
                setQuestion(currentQ);
                setTsunamiMenu('energy');
              }
            } else {
              setTsunamiMenu('shop');
            }
          } else {
            walkTarget = new THREE.Vector3(x, 0, z - 1.5);
            pendingTsunamiTarget = kind;
          }
          return;
        }
        const hitPt = new THREE.Vector3();
        if (raycaster.ray.intersectPlane(_groundPlane, hitPt)) {
          hitPt.x = THREE.MathUtils.clamp(hitPt.x, -27.0, 27.0);
          hitPt.z = THREE.MathUtils.clamp(hitPt.z, -222, 18.5);
          walkTarget = hitPt;
          pendingTsunamiTarget = null;
        }
      };

      let hudTick = 0;
      let coopSyncTick = 0;
      onUpdate = (dt, elapsed) => {
        const liveTsuSlot = getMyRoomSlot(slug) % 6;
        if (liveTsuSlot !== assignedTsunamiSlot) {
          relocateTsunamiBase(liveTsuSlot);
        }
        coopSyncTick += dt;
        if (coopSyncTick >= 1.2) {
          coopSyncTick = 0;
          sendCoopStateSync({
            baseRate: getIncomePerSec(),
            petsCount: pedestals.filter((p) => p.unlocked && p.tier !== null).length,
            rebirths
          });
        }
        oceanWaterTex.offset.y += dt * 0.42;
        if (boost2xTimer > 0) boost2xTimer = Math.max(0, boost2xTimer - dt);

        const rateNow = getIncomePerSec();
        if (rateNow > 0) {
          passiveAccum += rateNow * dt;
          if (passiveAccum >= 1) {
            const whole = Math.floor(passiveAccum);
            passiveAccum -= whole;
            tsunamiCoins += whole;
            checkTsunamiWealth();
          }
        }
        pedestals.forEach((p, idx) => {
          if (p.creatureMesh) {
            p.creatureMesh.rotation.y = elapsed * 1.6 + idx;
            p.creatureMesh.position.y = 0.25 + Math.sin(elapsed * 3.5 + idx) * 0.06;
          }
        });

        let vx = 0;
        let vz = 0;
        if (!tsunamiMenuRef.current) {
          let inX = 0;
          let inZ = 0;
          if (heldKeys.has('arrowleft') || heldKeys.has('a')) inX -= 1;
          if (heldKeys.has('arrowright') || heldKeys.has('d')) inX += 1;
          if (heldKeys.has('arrowup') || heldKeys.has('w')) inZ -= 1;
          if (heldKeys.has('arrowdown') || heldKeys.has('s')) inZ += 1;

          const baseSpeed = 6.8 + (speedLv - 1) * 1.65;
          const depthSlow =
            hero.group.position.z < -136
              ? 0.8
              : hero.group.position.z < -72
                ? 0.85
                : hero.group.position.z < -16
                  ? 0.92
                  : 1.0;
          const carrySlow = Math.max(0.76, 1 - carryingQueue.length * 0.04);
          const curSpeed = (energy <= 2 ? 2.8 : baseSpeed * depthSlow * carrySlow) * (adminSpeedRef.current ? 1.65 : 1);

          if (inX !== 0 || inZ !== 0) {
            walkTarget = null;
            pendingTsunamiTarget = null;
            const len = Math.hypot(inX, inZ);
            const yaw = getOrbitYaw();
            const cosY = Math.cos(yaw);
            const sinY = Math.sin(yaw);
            const wx = (inX * cosY + inZ * sinY) / len;
            const wz = (-inX * sinY + inZ * cosY) / len;
            vx = wx * curSpeed;
            vz = wz * curSpeed;
          } else if (walkTarget) {
            const dx = walkTarget.x - hero.group.position.x;
            const dz = walkTarget.z - hero.group.position.z;
            const dist = Math.hypot(dx, dz);
            if (dist > Math.max(0.35, curSpeed * dt * 1.15)) {
              const stepSpd = Math.min(curSpeed, dist / Math.max(dt, 0.001));
              vx = (dx / dist) * stepSpd;
              vz = (dz / dist) * stepSpd;
            } else {
              walkTarget = null;
              if (pendingTsunamiTarget) {
                const targetKind = pendingTsunamiTarget;
                pendingTsunamiTarget = null;
                if (targetKind === 'base') {
                  if (carryingQueue.length > 0) bankCreaturesAtBase();
                  else setTsunamiMenu('shop');
                } else if (targetKind === 'energy') {
                  if (adminNoMathRef.current) {
                    onAnswerInput(currentQ.answer);
                  } else {
                    currentQ = generateMathQuestion(tablesRef.current, choiceCount);
                    setQuestion(currentQ);
                    setTsunamiMenu('energy');
                  }
                } else {
                  setTsunamiMenu('shop');
                }
              }
            }
          }
        }

        // Pass large boundsLimit so hero can run the full 225m ocean runway!
        animateThirdPersonHero(hero, vx, vz, dt, elapsed, 232);
        hero.group.position.x = THREE.MathUtils.clamp(hero.group.position.x, -27.0, 27.0);
        hero.group.position.z = THREE.MathUtils.clamp(hero.group.position.z, -222.0, 18.5);

        if (heroY > 0 || heroVy > 0) {
          heroVy -= (hasJetpack && heroVy < 0 ? 9.5 : 20) * dt;
          heroY += heroVy * dt;
          if (heroY <= 0) {
            heroY = 0;
            heroVy = 0;
          }
          hero.group.position.y = heroY;
        }

        const moving = Math.hypot(vx, vz) > 0.2;
        if (moving) {
          const pz = hero.group.position.z;
          const drainRate = pz < -136 ? 12.5 : pz < -90 ? 10.5 : pz < -52 ? 7.5 : pz < -16 ? 4.8 : pz < 2 ? 3.2 : 1.6;
          energy = Math.max(0, energy - drainRate * dt);
        }
        const nearEnergyStation = Math.hypot(hero.group.position.x - energyPos.x, hero.group.position.z - energyPos.z) < 3.6;

        const inBase = hero.group.position.z >= 10.8 || Math.hypot(hero.group.position.x - basePos.x, hero.group.position.z - basePos.z) < 3.0;
        const inPit = pitCoords.some(
          ([px, pz]) => Math.hypot(hero.group.position.x - px, hero.group.position.z - pz) < 2.05
        );
        const curWaveDef = WAVE_CYCLE[waveIdx];
        const jumpedWave = heroY >= curWaveDef.jumpClearY;
        const safe = inBase || inPit || jumpedWave;

        if (Math.hypot(hero.group.position.x - basePos.x, hero.group.position.z - basePos.z) < 3.0 && carryingQueue.length > 0) {
          bankCreaturesAtBase();
        }

        // Pick up / respawn 3D Brainrot Creatures (Magnet extends pickup range to 4.6m!)
        const cap = 2 + bagLv * 2;
        const collectDist = hasMagnet ? 4.6 : 1.85;
        creatures.forEach((cr, idx) => {
          if (cr.collected) {
            if (elapsed >= cr.respawnAt) {
              cr.collected = false;
              cr.mesh.visible = true;
            }
            return;
          }
          cr.mesh.rotation.y = elapsed * 1.4 + idx;
          cr.mesh.position.y = 0.08 + Math.sin(elapsed * 3.5 + idx) * 0.1;
          if (Math.hypot(hero.group.position.x - cr.x, hero.group.position.z - cr.z) < collectDist) {
            if (carryingQueue.length >= cap) {
              setFeedback({ text: 'Ryggsäcken är full! Spring tillbaka till DIN BAS!', ok: false });
            } else {
              cr.collected = true;
              cr.mesh.visible = false;
              cr.respawnAt = elapsed + 9.0;
              carryingQueue.push({ name: cr.name, tier: cr.tier, mutation: cr.mutation, coins: cr.coins, rate: cr.ratePerSec });
              carryCoins += cr.coins;
              playSfx('correct', mutedRef.current);
              spawnSparks3D(
                _vec3.set(cr.x, 0.9, cr.z),
                cr.tier === 'og'
                  ? 0xfacc15
                  : cr.tier === 'cosmic'
                    ? 0x818cf8
                    : cr.tier === 'divine'
                      ? 0xfde047
                      : cr.tier === 'secret'
                        ? 0x06b6d4
                        : 0x38bdf8,
                14
              );
              const mutTag = cr.mutation !== 'none' ? ` [${cr.mutation.toUpperCase()}]` : '';
              setFeedback({
                text: `Fångade ${cr.name}${mutTag} (${cr.tier.toUpperCase()})! +${formatBigNumber(cr.coins)} 🪙 · +${formatBigNumber(cr.ratePerSec)}/s`,
                ok: true
              });
            }
          }
        });

        // Lucky Block Pickups -> Grant Random High-Tier Brainrot + Bonus Coins!
        luckyBlocks.forEach((lb, idx) => {
          if (lb.collected) {
            if (elapsed >= lb.respawnAt) {
              lb.collected = false;
              lb.mesh.visible = true;
            }
            return;
          }
          lb.mesh.rotation.y = elapsed * 1.8 + idx;
          lb.mesh.position.y = 0.2 + Math.sin(elapsed * 4 + idx) * 0.18;
          if (Math.hypot(hero.group.position.x - lb.x, hero.group.position.z - lb.z) < 1.95) {
            if (carryingQueue.length >= cap) {
              setFeedback({ text: 'Ryggsäcken full — töm i basen för Lucky Block!', ok: false });
            } else {
              lb.collected = true;
              lb.mesh.visible = false;
              lb.respawnAt = elapsed + 18.0;
              const rewardTiers: BrainrotRarityTier[] = ['epic', 'legendary', 'mythic', 'secret', 'divine', 'cosmic', 'og'];
              const baseIdx = rewardTiers.indexOf(lb.minTier);
              const rolledTier = rewardTiers[Math.min(rewardTiers.length - 1, baseIdx + (Math.random() < 0.35 ? 1 : 0))];
              const rolledMut: BrainrotMutation = ownerForceMutationsRef.current
                ? 'rainbow'
                : Math.random() < 0.5
                ? 'gold'
                : Math.random() < 0.5
                ? 'diamond'
                : 'rainbow';
              const coinMap: Record<string, number> = {
                epic: 1200,
                legendary: 7500,
                mythic: 55000,
                secret: 450000,
                divine: 3500000,
                cosmic: 25000000,
                og: 300000000
              };
              const rateMap: Record<string, number> = {
                epic: 260,
                legendary: 1600,
                mythic: 11000,
                secret: 95000,
                divine: 750000,
                cosmic: 5500000,
                og: 72000000
              };
              const rwCoins = coinMap[rolledTier] * mutMult(rolledMut);
              const rwRate = rateMap[rolledTier] * mutMult(rolledMut);
              carryingQueue.push({
                name: `Lucky ${rolledTier.toUpperCase()}`,
                tier: rolledTier,
                mutation: rolledMut,
                coins: rwCoins,
                rate: rwRate
              });
              carryCoins += rwCoins;
              tsunamiCoins += 150;
              checkTsunamiWealth();
              playSfx('win', mutedRef.current);
              spawnSparks3D(_vec3.set(lb.x, 1.0, lb.z), 0xfacc15, 22);
              setFeedback({
                text: `🎁 LUCKY BLOCK! Fick [${rolledMut.toUpperCase()}] ${rolledTier.toUpperCase()} Brainrot (+${formatBigNumber(rwCoins)} 🪙)!`,
                ok: true
              });
            }
          }
        });

        // Floating Ocean Treasure Stars
        treasureStars.forEach((ts, idx) => {
          if (ts.collected) {
            if (elapsed >= ts.respawnAt) {
              ts.collected = false;
              ts.mesh.visible = true;
            }
            return;
          }
          ts.mesh.rotation.y = elapsed * 2.2 + idx;
          ts.mesh.position.y = 1.0 + Math.sin(elapsed * 3.5 + idx) * 0.22;
          if (Math.hypot(hero.group.position.x - ts.x, hero.group.position.z - ts.z) < 2.2) {
            ts.collected = true;
            ts.mesh.visible = false;
            ts.respawnAt = elapsed + 16.0;
            const bonus = 150 * getRebirthMult();
            tsunamiCoins += bonus;
            checkTsunamiWealth();
            score += 30;
            addCoins(3);
            onScoreChange(score, lives, streak);
            playSfx('win', mutedRef.current);
            spawnSparks3D(_vec3.set(ts.x, 1.1, ts.z), 0xfacc15, 16);
            setFeedback({ text: `⭐ Skattstjärna! +${formatBigNumber(bonus)} 🪙 & +30p!`, ok: true });
          }
        });

        // Tsunami Wave Countdown & Sweep from -236m to reachZ
        if (!waveSurging) {
          waveTimeLeft -= dt;
          const prepRatio = THREE.MathUtils.clamp(1 - waveTimeLeft / waveTimerMax, 0, 1);
          waveZ = THREE.MathUtils.lerp(-236, -216, prepRatio);
          if (waveTimeLeft <= 0) {
            waveSurging = true;
            hitCheckedThisWave = false;
            playSfx('shoot', mutedRef.current);
          }
        } else {
          waveZ += curWaveDef.surgeSpeed * dt;
          if (!hitCheckedThisWave && waveZ >= hero.group.position.z - 0.8 && hero.group.position.z < curWaveDef.reachZ) {
            hitCheckedThisWave = true;
            if (!safe) {
              if (shieldCharges > 0) {
                shieldCharges -= 1;
                playSfx('jump', mutedRef.current);
                spawnSparks3D(_vec3.copy(hero.group.position).setY(1.4), 0x38bdf8, 22);
                setFeedback({ text: `🛡️ VÅGSKÖLD RÄDDADE DIG! (${shieldCharges} sköldar kvar)`, ok: true });
              } else {
                carryingQueue = [];
                carryCoins = 0;
                hero.group.position.set(basePos.x, 0, 10.2);
                walkTarget = null;
                pendingTsunamiTarget = null;
                registerWrong(_vec3.copy(hero.group.position).setY(1.4), `${curWaveDef.label} spolade bort dig! Göm dig i grön skyddsgrop!`);
              }
            } else {
              score += 20;
              onScoreChange(score, lives, streak);
              setFeedback({ text: `Klarade ${curWaveDef.label}! +20p`, ok: true });
            }
          }
          if (waveZ >= curWaveDef.reachZ + 2.0) {
            waveSurging = false;
            waveZ = -236;
            waveIdx = (waveIdx + 1) % WAVE_CYCLE.length;
            waveTimerMax = getWaveDuration();
            waveTimeLeft = waveTimerMax;
          }
        }

        wave.position.z = waveZ;
        wave.scale.set(1.5, 1.15 * curWaveDef.heightScale, 3.0);
        wave.position.y = -0.25 + Math.sin(elapsed * 4) * 0.16;

        const nearShop = Math.hypot(hero.group.position.x - shopPos.x, hero.group.position.z - shopPos.z) < 3.6;
        if (tsunamiMenuRef.current) {
          setProximityHint(null);
        } else if (nearShop) {
          setProximityHint('[E / Klick] Öppna Bas & Strandbutik');
        } else if (nearEnergyStation) {
          setProximityHint('[E / Klick] Ladda Energi + 2× Basinkomst (Gångertabellen)');
        } else if (inPit) {
          setProximityHint('Säker i skyddsgrop! Vänta tills vågen passerat.');
        } else {
          setProximityHint(null);
        }

        hudTick += dt;
        if (hudTick >= 0.1) {
          hudTick = 0;
          setTimerHud({ left: Math.max(0, waveTimeLeft), max: waveTimerMax });
          pushTsunamiHud(safe);
          setMinimap({
            range: 52,
            playerX: hero.group.position.x,
            playerZ: hero.group.position.z,
            playerYaw: hero.group.rotation.y,
            dots: [
              { x: basePos.x, z: basePos.z, color: '#22c55e', size: 6 },
              { x: energyPos.x, z: energyPos.z, color: '#38bdf8', size: 5 },
              { x: shopPos.x, z: shopPos.z, color: '#f59e0b', size: 5 },
              ...pitCoords.map(([px, pz]) => ({ x: px, z: pz, color: '#4ade80', size: 5 })),
              ...treasureStars.filter((t) => !t.collected).map((t) => ({ x: t.x, z: t.z, color: '#facc15', size: 4.5 })),
              ...luckyBlocks.filter((l) => !l.collected).map((l) => ({ x: l.x, z: l.z, color: '#fde047', size: 5 })),
              ...creatures
                .filter((c) => !c.collected)
                .map((c) => ({
                  x: c.x,
                  z: c.z,
                  color:
                    c.tier === 'og'
                      ? '#fde047'
                      : c.tier === 'cosmic'
                        ? '#818cf8'
                        : c.tier === 'divine'
                          ? '#f43f5e'
                          : c.tier === 'secret'
                            ? '#06b6d4'
                            : c.tier === 'mythic'
                              ? '#facc15'
                              : c.tier === 'legendary'
                                ? '#38bdf8'
                                : c.tier === 'epic'
                                  ? '#a855f7'
                                  : '#fb923c',
                  size: c.tier === 'og' || c.tier === 'cosmic' || c.tier === 'divine' || c.tier === 'secret' ? 4.5 : 3.5
                }))
            ]
          });
        }
      };
      getPlayerPose = () => ({
        x: hero.group.position.x,
        y: hero.group.position.y,
        z: hero.group.position.z,
        yaw: hero.group.rotation.y
      });
    }

    // =========================================================================
    // 7. FLAPPY 3x3 — AUTHENTIC FLAPPY BIRD 3D WITH SEQUENTIAL FLANGED PIPES & CITYSCAPE
    // =========================================================================
    else if (slug === 'flappy-3x3') {
      camera.position.set(0, 0.2, 16.5);
      camera.lookAt(1.5, 0, 0);
      const flappySkyDome = addGradientSkyDome(scene, {
        topColor: '#075985',
        midColor: '#0284c7',
        horizonColor: '#7dd3fc',
        sun: true,
        sunColor: '#facc15',
        stars: true
      });

      // Moving Clouds + Lit Textured Cityscape Skyline + Scenic Nature Horizon
      addScenicHorizonRing(scene, { theme: 'nature', innerRadius: 34, outerRadius: 78, count: 44, baseY: -5 });
      const clouds: THREE.Mesh[] = [];
      for (let i = 0; i < 14; i++) {
        const cloud = new THREE.Mesh(
          new THREE.SphereGeometry(1.1 + (i % 3) * 0.4, 12, 10),
          new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.95 })
        );
        cloud.scale.set(1.8, 0.75, 0.9);
        cloud.position.set(-22 + i * 3.6, 3.4 + (i % 2) * 1.4, -8 - (i % 3) * 2.5);
        scene.add(cloud);
        clouds.push(cloud);
      }

      const cityBuildings: THREE.Mesh[] = [];
      const flappyCityTex = makeBuildingFacadeTexture('#0c4a6e', '#fef08a', '#38bdf8', maxAnisotropy);
      const bldgMat = new THREE.MeshStandardMaterial({ map: flappyCityTex, roughness: 0.65 });
      for (let i = 0; i < 22; i++) {
        const bh = 3.2 + (i % 5) * 1.25;
        const bldg = new THREE.Mesh(new THREE.BoxGeometry(2.1, bh, 1.6), bldgMat);
        bldg.position.set(-24 + i * 2.4, -4.6 + bh / 2, -7.2);
        scene.add(bldg);
        cityBuildings.push(bldg);
      }

      const flappyGrassTex = makeGrassTexture(maxAnisotropy);
      flappyGrassTex.repeat.set(12, 3);
      const grass = new THREE.Mesh(
        new THREE.BoxGeometry(120, 2, 24),
        new THREE.MeshStandardMaterial({ map: flappyGrassTex, roughness: 0.85 })
      );
      grass.position.set(0, -5.8, 0);
      scene.add(grass);

      const flappySlot = getMyRoomSlot(slug) % 8;
      const birdModel = buildBirdModel();
      birdModel.group.position.set(-4.5 + (flappySlot - 3.5) * 0.42, 0.6 + ((flappySlot % 4) - 1.5) * 0.25, 0);
      scene.add(birdModel.group);

      // 3 Sequential Flanged Pipe Walls scrolling toward the bird with Shifting & Moving Gaps + Day/Sunset/Night Sky!
      const baseGapYs = [2.9, 0.1, -2.7];
      const SHIFT_OFFSETS = [-0.55, 0, 0.55];
      interface PipeGate {
        group: THREE.Group;
        shiftGroup: THREE.Group;
        gapCubes: THREE.Mesh[];
        coinMesh: THREE.Mesh;
        isBonusCoin: boolean;
        coinActive: boolean;
        baseShift: number;
        curShift: number;
        oscPhase: number;
        evaluated: boolean;
      }
      const pipeGates: PipeGate[] = [];
      for (let w = 0; w < 3; w++) {
        const pw = new THREE.Group();
        const shiftGroup = new THREE.Group();
        const baseShift = SHIFT_OFFSETS[w % SHIFT_OFFSETS.length];
        shiftGroup.position.y = baseShift;
        pw.add(shiftGroup);

        [
          { y: 5.9, h: 3.4, ft: false, fb: true },
          { y: 1.5, h: 1.1, ft: true, fb: true },
          { y: -1.3, h: 1.1, ft: true, fb: true },
          { y: -5.3, h: 3.4, ft: true, fb: false }
        ].forEach((s) => {
          const seg = buildFlappyPipeSection(s.h, s.ft, s.fb);
          seg.position.y = s.y;
          shiftGroup.add(seg);
        });

        const gapCubes: THREE.Mesh[] = [];
        baseGapYs.forEach((gy, idx) => {
          const c = new THREE.Mesh(
            new THREE.BoxGeometry(1.18, 1.18, 1.18),
            new THREE.MeshStandardMaterial({
            map: makeNumberTexture(String(currentQ.choices[idx]), {
              bg: '#d97706',
              fg: '#ffffff',
              border: '#fde047',
              anisotropy: maxAnisotropy
            }),
            roughness: 0.3
            })
          );
          c.position.y = gy;
          gapCubes.push(c);
          shiftGroup.add(c);
        });

        const isBonusCoin = w === 1;
        const coinMesh = new THREE.Mesh(
          new THREE.CylinderGeometry(isBonusCoin ? 0.52 : 0.42, isBonusCoin ? 0.52 : 0.42, 0.14, 16),
          new THREE.MeshStandardMaterial({
            color: isBonusCoin ? 0x34d399 : 0xfacc15,
            emissive: isBonusCoin ? 0x10b981 : 0xeab308,
            emissiveIntensity: 0.45,
            metalness: 0.7
          })
        );
        coinMesh.rotation.x = Math.PI / 2;
        coinMesh.position.set(5.5, baseGapYs[w % 3] + baseShift, 0);
        pw.add(coinMesh);

        pw.position.set(9.5 + w * 11.5, 0, 0);
        scene.add(pw);
        pipeGates.push({
          group: pw,
          shiftGroup,
          gapCubes,
          coinMesh,
          isBonusCoin,
          coinActive: true,
          baseShift,
          curShift: baseShift,
          oscPhase: w * 2.1,
          evaluated: false
        });
      }

      const skyStars = [0, 1, 2].map((i) => {
        const star = buildBonusStarPickup(0xfacc15);
        star.position.set(15.2 + i * 11.5, [-2.2, 0.6, 2.5][i], 0);
        scene.add(star);
        return { mesh: star, active: true };
      });

      const syncPipeGateChoices = (pg: PipeGate) => {
        pg.gapCubes.forEach((c, idx) =>
          updateSignMesh(c, String(currentQ.choices[idx]), {
            bg: '#d97706',
            fg: '#ffffff',
            border: '#fde047'
          })
        );
      };
      onQuestionSync = () => {
        if (!ended) pipeGates.filter((o) => !o.evaluated).forEach(syncPipeGateChoices);
      };

      const skyDay = new THREE.Color(0x0284c7);
      const skySunset = new THREE.Color(0xc2410c);
      const skyNight = new THREE.Color(0x0f172a);
      const skyTarget = new THREE.Color(0x0284c7);

      let birdVy = 0;
      let birdInvuln = 0;
      let flappyHudTick = 0;

      const flap = () => {
        birdVy = 6.4;
        playSfx('jump', mutedRef.current);
      };
      onKeyAction = (k) => {
        if (k === ' ' || k.toLowerCase() === 'arrowup' || k.toLowerCase() === 'w') flap();
      };
      onPointerDownScene = () => flap();
      onGameAdmin = (cmd) => {
        if (cmd === 'flappy-shield' || cmd === 'abuse-flappy' || cmd.startsWith('abuse-')) {
          birdInvuln = cmd === 'flappy-shield' ? 25 : 30;
          if (cmd !== 'flappy-shield') {
            score += 500;
            addCoins(40);
            onScoreChange(score, lives, streak);
          }
          playSfx('win', mutedRef.current);
          setFeedback({ text: `🛡️ ADMIN FLAPPY SKÖLD! ${birdInvuln}s odödlig!`, ok: true });
          return { ok: true, text: `🛡️ Aktiverade ${birdInvuln}s Flappy-sköld!` };
        }
        if (cmd === 'solve') {
          registerRight(_vec3.copy(birdModel.group.position), '👑 Admin Flappy!');
          if (!ended) pipeGates.forEach(syncPipeGateChoices);
          return { ok: true, text: '👑 Admin klarade Flappy-frågan!' };
        }
        return null;
      };
      getPlayerPose = () => ({
        x: birdModel.group.position.x,
        y: birdModel.group.position.y + 4.5,
        z: birdModel.group.position.z,
        yaw: 0
      });

      onUpdate = (dt, elapsed) => {
        if (birdInvuln > 0) birdInvuln = Math.max(0, birdInvuln - dt);
        birdVy -= 15.5 * dt;
        birdModel.group.position.y += birdVy * dt;
        birdModel.group.rotation.z = THREE.MathUtils.clamp(birdVy * 0.08, -0.5, 0.45);
        const wingAngle = Math.sin(elapsed * 18) * 0.55;
        birdModel.wingL.rotation.x = wingAngle;
        birdModel.wingR.rotation.x = -wingAngle;

        // Smooth Day -> Sunset -> Night Sky progression
        if (score >= 160) skyTarget.copy(skyNight);
        else if (score >= 70) skyTarget.copy(skySunset);
        else skyTarget.copy(skyDay);
        if (scene.background instanceof THREE.Color) {
          scene.background.lerp(skyTarget, Math.min(1, dt * 0.8));
          if (scene.fog instanceof THREE.Fog) scene.fog.color.copy(scene.background);
        }
        const domeColorTarget = score >= 160 ? 0x1e293b : score >= 70 ? 0xc2410c : 0xe2e8f0;
        _lookTarget.set(
          ((domeColorTarget >> 16) & 255) / 255,
          ((domeColorTarget >> 8) & 255) / 255,
          (domeColorTarget & 255) / 255
        );
        const fMat = flappySkyDome.material as THREE.MeshBasicMaterial;
        fMat.color.r = THREE.MathUtils.lerp(fMat.color.r, _lookTarget.x, Math.min(1, dt * 0.8));
        fMat.color.g = THREE.MathUtils.lerp(fMat.color.g, _lookTarget.y, Math.min(1, dt * 0.8));
        fMat.color.b = THREE.MathUtils.lerp(fMat.color.b, _lookTarget.z, Math.min(1, dt * 0.8));

        if (birdModel.group.position.y > 4.4) {
          birdModel.group.position.y = 4.4;
          birdVy = -0.5;
        }
        if (birdModel.group.position.y < -4.2) {
          birdModel.group.position.y = 0.2;
          birdVy = 3.5;
          if (birdInvuln <= 0) {
            birdInvuln = 1.1;
            registerWrong(_vec3.copy(birdModel.group.position), 'Mark!');
            pipeGates.forEach(syncPipeGateChoices);
          }
        }

        const pipeSpeed = (4.8 + Math.min(streak * 0.35, 3.8)) * diff.speedMult;
        clouds.forEach((cl) => {
          cl.position.x -= pipeSpeed * 0.2 * dt;
          if (cl.position.x < -24) cl.position.x = 26;
        });
        cityBuildings.forEach((cb) => {
          cb.position.x -= pipeSpeed * 0.4 * dt;
          if (cb.position.x < -25) cb.position.x = 27;
        });
        skyStars.forEach((st) => {
          st.mesh.position.x -= pipeSpeed * dt;
          st.mesh.rotation.y += dt * 2.8;
          if (st.active && Math.abs(st.mesh.position.x - birdModel.group.position.x) < 1.1 && Math.abs(st.mesh.position.y - birdModel.group.position.y) < 1.15) {
            st.active = false;
            st.mesh.visible = false;
            score += 40;
            addCoins(4);
            onScoreChange(score, lives, streak);
            playSfx('win', mutedRef.current);
            spawnSparks3D(_vec3.copy(st.mesh.position), 0xfacc15, 16);
            setFeedback({ text: '⭐ Gyllene Stjärna! +40p & +4 mynt!', ok: true });
          }
          if (st.mesh.position.x < -12.5) {
            st.mesh.position.x = 22 + Math.random() * 6;
            st.mesh.position.y = -2.4 + Math.random() * 5.0;
            st.active = true;
            st.mesh.visible = true;
          }
        });

        let frontGate = pipeGates[0];
        let frontX = Infinity;
        pipeGates.forEach((pg) => {
          pg.group.position.x -= pipeSpeed * dt;
          // Gentle vertical oscillation on high streak, clamped safely above ground hazard!
          const osc = streak >= 4 ? Math.sin(elapsed * 1.9 + pg.oscPhase) * 0.42 : 0;
          pg.curShift = THREE.MathUtils.clamp(pg.baseShift + osc, -1.25, 1.25);
          pg.shiftGroup.position.y = pg.curShift;

          pg.gapCubes.forEach((c) => {
            c.rotation.y += dt * 1.4;
          });
          pg.coinMesh.rotation.z += dt * 3;
          if (pg.coinActive && Math.abs(pg.group.position.x + pg.coinMesh.position.x - birdModel.group.position.x) < 0.95 && Math.abs(pg.coinMesh.position.y - birdModel.group.position.y) < 1.05) {
            pg.coinActive = false;
            pg.coinMesh.visible = false;
            addCoins(pg.isBonusCoin ? 8 : 4);
            score += pg.isBonusCoin ? 25 : 10;
            onScoreChange(score, lives, streak);
            playSfx('win', mutedRef.current);
            if (pg.isBonusCoin) {
              setFeedback({ text: '💎 2× BONUSMYNT! +25p & +8 mynt!', ok: true });
            }
          }
          if (!pg.evaluated && pg.group.position.x > birdModel.group.position.x - 0.3 && pg.group.position.x < frontX) {
            frontX = pg.group.position.x;
            frontGate = pg;
          }

          if (!pg.evaluated && pg.group.position.x <= birdModel.group.position.x + 0.35) {
            pg.evaluated = true;
            let bestGap = 0;
            let minDist = Infinity;
            baseGapYs.forEach((gy, idx) => {
              const d = Math.abs(birdModel.group.position.y - (gy + pg.curShift));
              if (d < minDist) {
                minDist = d;
                bestGap = idx;
              }
            });
            if (minDist > 1.28) {
              if (birdInvuln <= 0) {
                birdInvuln = 1.1;
                registerWrong(_vec3.copy(birdModel.group.position), 'Krock i röret!');
              }
            } else if (adminNoMathRef.current || currentQ.choices[bestGap] === currentQ.answer) {
              registerRight(_vec3.copy(birdModel.group.position));
            } else if (birdInvuln <= 0) {
              birdInvuln = 1.1;
              registerWrong(_vec3.copy(birdModel.group.position));
            }
            pipeGates.filter((o) => !o.evaluated).forEach(syncPipeGateChoices);
          }

          if (pg.group.position.x < -12.5) {
            const maxRight = Math.max(...pipeGates.map((g) => g.group.position.x));
            pg.group.position.x = maxRight + 11.5;
            pg.baseShift = SHIFT_OFFSETS[Math.floor(Math.random() * SHIFT_OFFSETS.length)];
            pg.evaluated = false;
            pg.coinActive = true;
            pg.coinMesh.visible = true;
            pg.coinMesh.position.y = baseGapYs[Math.floor(Math.random() * 3)] + pg.baseShift;
            syncPipeGateChoices(pg);
          }
        });

        flappyHudTick += dt;
        if (flappyHudTick >= 0.1) {
          flappyHudTick = 0;
          const distLeft = Math.max(0, frontGate.group.position.x - birdModel.group.position.x);
          setTimerHud({ left: distLeft / pipeSpeed, max: 11.5 / pipeSpeed });
        }
      };
    }

    // =========================================================================
    // 8. MATH SNAKE 3D
    // =========================================================================
    else if (slug === 'snake-3x3') {
      const COLS = 55;
      const ROWS = 43;
      camera.position.set(0, 19.5, 14.5);
      _smoothLook.set(0, 0, 0.5);
      camera.lookAt(_smoothLook);
      addGradientSkyDome(scene, {
        topColor: '#022c22',
        midColor: '#064e3b',
        horizonColor: '#0f172a',
        stars: true,
        nebulaColor: 'rgba(16,185,129,0.28)'
      });
      addScenicHorizonRing(scene, { theme: 'neon', innerRadius: 38, outerRadius: 85, count: 52, baseY: -1 });

      const boardTex = makeCheckerBoardTexture('#070b14', '#0f172a', 27, maxAnisotropy);
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(COLS, 0.4, ROWS),
        new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.6, metalness: 0.2 })
      );
      board.position.y = -0.2;
      board.receiveShadow = true;
      scene.add(board);

      // Glowing Red Slither.io Laser Danger Perimeter Wall!
      const wallMat = new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: 0xdc2626,
        emissiveIntensity: 0.55,
        roughness: 0.3
      });
      const wallN = new THREE.Mesh(new THREE.BoxGeometry(COLS + 1.0, 0.7, 0.45), wallMat);
      wallN.position.set(0, 0.3, -ROWS / 2 - 0.22);
      const wallS = wallN.clone();
      wallS.position.z = ROWS / 2 + 0.22;
      const wallW = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.7, ROWS + 1.0), wallMat);
      wallW.position.set(-COLS / 2 - 0.22, 0.3, 0);
      const wallE = wallW.clone();
      wallE.position.x = COLS / 2 + 0.22;
      scene.add(wallN, wallS, wallW, wallE);

      const gridToWorld = (gx: number, gz: number) => ({
        x: gx - (COLS - 1) / 2,
        z: gz - (ROWS - 1) / 2
      });

      const snakeSlotY = 12 + (getMyRoomSlot(slug) % 6) * 3;
      let snakeCells: Array<{ x: number; y: number }> = [
        { x: 27, y: snakeSlotY },
        { x: 26, y: snakeSlotY },
        { x: 25, y: snakeSlotY },
        { x: 24, y: snakeSlotY },
        { x: 23, y: snakeSlotY },
        { x: 22, y: snakeSlotY }
      ];
      let prevSnakeCells: Array<{ x: number; y: number }> = snakeCells.map((c) => ({ ...c }));
      let dir = { dx: 1, dy: 0 };
      let dirQueue: Array<{ dx: number; dy: number }> = [];
      let stepAccum = 0;
      let growPending = 0;
      let slitherBoosting = false;
      let boostDropTick = 0;
      let mmTick = 0;

      const segGroup = new THREE.Group();
      scene.add(segGroup);
      const headMat = new THREE.MeshStandardMaterial({
        color: 0x0ea5e9,
        emissive: 0x0284c7,
        emissiveIntensity: 0.48,
        roughness: 0.22,
        metalness: 0.25
      });
      const bodyMat = new THREE.MeshStandardMaterial({
        color: 0x10b981,
        emissive: 0x059669,
        emissiveIntensity: 0.28,
        roughness: 0.3,
        metalness: 0.12
      });
      const bodyStripeMat = new THREE.MeshStandardMaterial({
        color: 0x047857,
        emissive: 0x064e3b,
        emissiveIntensity: 0.22,
        roughness: 0.34,
        metalness: 0.15
      });
      const boostBodyMat = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.95,
        roughness: 0.2
      });
      const segGeo = new THREE.SphereGeometry(0.46, 16, 12);
      const dorsalGeo = new THREE.BoxGeometry(0.36, 0.14, 0.42);
      const tailConeGeo = new THREE.ConeGeometry(0.34, 0.82, 12);
      const eyeGlowMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 0.65 });
      const slitPupilMat = new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.2 });
      const tongueMat = new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xe11d48, emissiveIntensity: 0.55 });

      const buildViperHeadGroup = (baseMat: THREE.Material) => {
        const hg = new THREE.Group();
        const cranium = new THREE.Mesh(segGeo, baseMat);
        cranium.scale.set(0.98, 0.72, 1.32);
        cranium.castShadow = true;
        const snout = new THREE.Mesh(segGeo, baseMat);
        snout.scale.set(0.68, 0.48, 0.85);
        snout.position.set(0, -0.04, 0.42);
        hg.add(cranium, snout);

        [-0.24, 0.24].forEach((cx) => {
          const cheek = new THREE.Mesh(segGeo, baseMat);
          cheek.scale.set(0.42, 0.34, 0.56);
          cheek.position.set(cx, -0.05, -0.05);
          const brow = new THREE.Mesh(dorsalGeo, baseMat);
          brow.scale.set(0.45, 0.6, 0.8);
          brow.position.set(cx * 0.85, 0.24, 0.18);
          const eye = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 8), eyeGlowMat);
          eye.position.set(cx * 0.92, 0.19, 0.32);
          const slit = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.15, 0.08), slitPupilMat);
          slit.position.set(cx * 0.95, 0.19, 0.41);
          const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 6), slitPupilMat);
          nostril.position.set(cx * 0.38, 0.06, 0.74);
          hg.add(cheek, brow, eye, slit, nostril);
        });

        const tongue = new THREE.Group();
        const tStem = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.025, 0.42), tongueMat);
        tStem.position.set(0, -0.08, 0.9);
        const tForkL = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.025, 0.18), tongueMat);
        tForkL.position.set(-0.06, -0.08, 1.14);
        tForkL.rotation.y = -0.5;
        const tForkR = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.025, 0.18), tongueMat);
        tForkR.position.set(0.06, -0.08, 1.14);
        tForkR.rotation.y = 0.5;
        tongue.add(tStem, tForkL, tForkR);
        hg.userData.tongue = tongue;
        hg.add(tongue);
        return hg;
      };

      const playerHeadGroup = buildViperHeadGroup(headMat);

      const syncSnakeMeshes = () => {
        while (segGroup.children.length < snakeCells.length) {
          const isHead = segGroup.children.length === 0;
          if (isHead) {
            segGroup.add(playerHeadGroup);
          } else {
            const m = new THREE.Mesh(segGeo, slitherBoosting ? boostBodyMat : bodyMat);
            m.castShadow = true;
            const ridge = new THREE.Mesh(dorsalGeo, bodyStripeMat);
            ridge.position.set(0, 0.38, 0);
            m.add(ridge);
            segGroup.add(m);
          }
        }
        while (segGroup.children.length > snakeCells.length) {
          segGroup.remove(segGroup.children[segGroup.children.length - 1]);
        }
        snakeCells.forEach((c, idx) => {
          const w = gridToWorld(c.x, c.y);
          const child = segGroup.children[idx];
          if (idx === 0) {
            child.position.set(w.x, 0.48, w.z);
            child.scale.setScalar(1.08);
            child.rotation.y = Math.atan2(dir.dx, dir.dy);
          } else {
            const mesh = child as THREE.Mesh;
            mesh.material = slitherBoosting ? boostBodyMat : idx % 2 === 0 ? bodyMat : bodyStripeMat;
            mesh.position.set(w.x, 0.42, w.z);
            const taper = idx === snakeCells.length - 1 ? 0.52 : Math.max(0.68, 1.0 - (idx / snakeCells.length) * 0.32);
            mesh.scale.set(taper, taper * 0.86, taper * 1.15);
            const prevCell = snakeCells[idx - 1];
            mesh.rotation.y = Math.atan2(prevCell.x - c.x, prevCell.y - c.y);
          }
        });
      };

      // 42 Floating Food Orbs + Dynamic Death Loot Orbs from crushed AI Snakes!
      const foodColors = [0xec4899, 0x06b6d4, 0x22c55e, 0xfacc15, 0xa855f7];
      const foodOrbs: Array<{
        mesh: THREE.Mesh;
        x: number;
        y: number;
        active: boolean;
        isLoot: boolean;
        respawnAt?: number;
      }> = [];
      const orbGeo = new THREE.SphereGeometry(0.24, 10, 8);
      const lootOrbMat = new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.65,
        roughness: 0.2
      });
      for (let i = 0; i < 78; i++) {
        const col = foodColors[i % foodColors.length];
        const m = new THREE.Mesh(
          orbGeo,
          new THREE.MeshStandardMaterial({
            color: col,
            emissive: col,
            emissiveIntensity: 0.55,
            roughness: 0.25
          })
        );
        const fx = 1 + Math.floor(Math.random() * (COLS - 2));
        const fy = 1 + Math.floor(Math.random() * (ROWS - 2));
        const w = gridToWorld(fx, fy);
        m.position.set(w.x, 0.36, w.z);
        scene.add(m);
        foodOrbs.push({ mesh: m, x: fx, y: fy, active: true, isLoot: false });
      }

      const snakeBonusStars = [0, 1, 2].map(() => {
        const sx = 4 + Math.floor(Math.random() * (COLS - 8));
        const sy = 4 + Math.floor(Math.random() * (ROWS - 8));
        const sw = gridToWorld(sx, sy);
        const mesh = buildBonusStarPickup(0xfacc15);
        mesh.position.set(sw.x, 0.75, sw.z);
        scene.add(mesh);
        return { x: sx, y: sy, mesh, active: true, respawnAt: 0 };
      });

      // 6 Named AI Rival Snakes roaming & hunting in the giant 55x43 Slither.io arena!
      interface RivalSnake {
        name: string;
        cells: Array<{ x: number; y: number }>;
        dir: { dx: number; dy: number };
        group: THREE.Group;
        mat: THREE.MeshStandardMaterial;
        head: THREE.Group;
      }
      const rivalSpecs = [
        { name: 'CrimsonBoa', col: 0xf43f5e, sx: 6, sy: 5, len: 7 },
        { name: 'GoldPython', col: 0xf59e0b, sx: COLS - 7, sy: 6, len: 8 },
        { name: 'VioletCobra', col: 0xa855f7, sx: 7, sy: ROWS - 6, len: 9 },
        { name: 'NeonViper', col: 0x3b82f6, sx: COLS - 7, sy: ROWS - 7, len: 6 },
        { name: 'EmeraldAdder', col: 0x22c55e, sx: 14, sy: 10, len: 7 },
        { name: 'CyanMamba', col: 0x06b6d4, sx: COLS - 14, sy: ROWS - 11, len: 8 }
      ];
      const rivals: RivalSnake[] = rivalSpecs.map((spec) => {
        const rg = new THREE.Group();
        const rMat = new THREE.MeshStandardMaterial({
          color: spec.col,
          emissive: spec.col,
          emissiveIntensity: 0.42,
          roughness: 0.28
        });
        const rHead = buildViperHeadGroup(rMat);
        rg.add(rHead);
        const cells: Array<{ x: number; y: number }> = [];
        for (let i = 0; i < spec.len; i++) {
          cells.push({ x: Math.max(2, spec.sx - i), y: spec.sy });
          if (i > 0) {
            const isLast = i === spec.len - 1;
            const seg = new THREE.Mesh(isLast ? tailConeGeo : segGeo, rMat);
            const tScale = isLast ? 0.72 : Math.max(0.65, 0.94 - (i / spec.len) * 0.25);
            seg.scale.set(tScale, tScale * 0.85, tScale * 1.12);
            if (isLast) seg.rotation.x = -Math.PI / 2;
            rg.add(seg);
          }
        }
        scene.add(rg);
        return { name: spec.name, cells, dir: { dx: 1, dy: 0 }, group: rg, mat: rMat, head: rHead };
      });

      const dropLootTrail = (cells: Array<{ x: number; y: number }>) => {
        cells.forEach((c) => {
          const lm = new THREE.Mesh(orbGeo, lootOrbMat);
          lm.scale.setScalar(1.55);
          const lw = gridToWorld(c.x, c.y);
          lm.position.set(lw.x, 0.42, lw.z);
          scene.add(lm);
          foodOrbs.push({ mesh: lm, x: c.x, y: c.y, active: true, isLoot: true });
        });
      };

      // 3 Multiplication Answer Gate Orbs
      const appleNodes: Array<{
        x: number;
        y: number;
        val: number;
        group: THREE.Group;
        sign: THREE.Mesh;
      }> = [];
      for (let i = 0; i < 3; i++) {
        const ag = new THREE.Group();
        const appleBody = new THREE.Mesh(
          new THREE.SphereGeometry(0.48, 16, 14),
          new THREE.MeshPhysicalMaterial({ color: 0x3b82f6, roughness: 0.15, clearcoat: 1.0 })
        );
        appleBody.position.y = 0.48;
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(0.62, 0.07, 8, 16),
          new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xfacc15, emissiveIntensity: 1.2 })
        );
        ring.rotation.x = Math.PI / 2;
        ring.position.y = 0.48;

        const sign = new THREE.Mesh(
          new THREE.BoxGeometry(1.2, 1.2, 1.2),
          new THREE.MeshStandardMaterial({
            map: makeNumberTexture('0', {
              bg: '#1e3a8a',
              fg: '#ffffff',
              border: '#60a5fa',
              anisotropy: maxAnisotropy
            }),
            roughness: 0.35
          })
        );
        sign.position.y = 1.65;
        ag.add(appleBody, ring, sign);
        scene.add(ag);
        appleNodes.push({ x: 0, y: 0, val: 0, group: ag, sign });
      }

      const placeApples = () => {
        const taken = new Set(snakeCells.map((s) => `${s.x},${s.y}`));
        currentQ.choices.forEach((val, idx) => {
          let ax = 0;
          let ay = 0;
          let tries = 0;
          do {
            ax = 2 + Math.floor(Math.random() * (COLS - 4));
            ay = 2 + Math.floor(Math.random() * (ROWS - 4));
            tries++;
          } while (
            (taken.has(`${ax},${ay}`) || (Math.abs(ax - snakeCells[0].x) <= 3 && Math.abs(ay - snakeCells[0].y) <= 3)) &&
            tries < 50
          );
          taken.add(`${ax},${ay}`);
          const node = appleNodes[idx];
          node.x = ax;
          node.y = ay;
          node.val = val;
          const w = gridToWorld(ax, ay);
          node.group.position.set(w.x, 0, w.z);
          updateSignMesh(node.sign, String(val), { bg: '#1e3a8a', fg: '#ffffff', border: '#60a5fa' });
        });
      };

      syncSnakeMeshes();
      placeApples();
      onQuestionSync = () => {
        if (!ended) placeApples();
      };

      onKeyAction = (k) => {
        const l = k.toLowerCase();
        const lastDir = dirQueue.length > 0 ? dirQueue[dirQueue.length - 1] : dir;
        const pushTurn = (dx: number, dy: number) => {
          if ((dx === -lastDir.dx && dy === -lastDir.dy) || (dx === lastDir.dx && dy === lastDir.dy)) return;
          if (dirQueue.length < 2) dirQueue.push({ dx, dy });
        };
        if (l === 'arrowup' || l === 'w') pushTurn(0, -1);
        if (l === 'arrowdown' || l === 's') pushTurn(0, 1);
        if (l === 'arrowleft' || l === 'a') pushTurn(-1, 0);
        if (l === 'arrowright' || l === 'd') pushTurn(1, 0);
        if (l === ' ' || l === 'shift') {
          slitherBoosting = !slitherBoosting;
        }
      };

      onInteractAction = () => {
        slitherBoosting = !slitherBoosting;
      };

      onGameAdmin = (cmd) => {
        if (cmd === 'snake-mega' || cmd === 'abuse-snake' || cmd.startsWith('abuse-')) {
          growPending += cmd === 'snake-mega' ? 15 : 20;
          addCoins(50);
          if (cmd !== 'snake-mega') {
            score += 400;
            onScoreChange(score, lives, streak);
          }
          playSfx('win', mutedRef.current);
          setFeedback({ text: '🐍 ADMIN MEGA-ORM! +20 Längd, +400p & +50 Mynt!', ok: true });
          return { ok: true, text: '🐍 Mega-Orm: +20 längd & +50 mynt!' };
        }
        if (cmd === 'solve') {
          const hw = gridToWorld(snakeCells[0].x, snakeCells[0].y);
          registerRight(_vec3.set(hw.x, 0.8, hw.z), '👑 Admin Snake!');
          if (!ended) placeApples();
          return { ok: true, text: '👑 Admin löste Snake-frågan!' };
        }
        return null;
      };
      getPlayerPose = () => {
        const hw = gridToWorld(snakeCells[0].x, snakeCells[0].y);
        return { x: hw.x, y: 0.4, z: hw.z, yaw: Math.atan2(dir.dx, dir.dy) };
      };

      onUpdate = (dt, elapsed) => {
        appleNodes.forEach((a, i) => {
          a.sign.rotation.y = elapsed * 1.5 + i;
        });

        foodOrbs.forEach((fo, idx) => {
          if (!fo.active) {
            if (fo.respawnAt !== undefined && elapsed >= fo.respawnAt) {
              fo.respawnAt = undefined;
              fo.x = 1 + Math.floor(Math.random() * (COLS - 2));
              fo.y = 1 + Math.floor(Math.random() * (ROWS - 2));
              const nw = gridToWorld(fo.x, fo.y);
              fo.mesh.position.set(nw.x, 0.36, nw.z);
              fo.mesh.visible = true;
              fo.active = true;
            }
            return;
          }
          fo.mesh.position.y = 0.36 + Math.sin(elapsed * 4 + idx) * 0.08;
        });

        snakeBonusStars.forEach((bs, idx) => {
          if (!bs.active) {
            if (elapsed >= bs.respawnAt) {
              bs.x = 4 + Math.floor(Math.random() * (COLS - 8));
              bs.y = 4 + Math.floor(Math.random() * (ROWS - 8));
              const sw = gridToWorld(bs.x, bs.y);
              bs.mesh.position.set(sw.x, 0.75, sw.z);
              bs.mesh.visible = true;
              bs.active = true;
            }
            return;
          }
          bs.mesh.rotation.y = elapsed * 2.2 + idx;
          bs.mesh.position.y = 0.75 + Math.sin(elapsed * 3.5 + idx) * 0.16;
        });

        const baseInterval = Math.max(0.065, (0.15 - Math.min(streak * 0.005, 0.045)) / diff.speedMult);
        const interval = slitherBoosting ? baseInterval * 0.52 : baseInterval;
        stepAccum += dt;
        if (stepAccum >= interval) {
          stepAccum -= interval;
          prevSnakeCells = snakeCells.map((c) => ({ ...c }));
          if (dirQueue.length > 0) {
            dir = dirQueue.shift()!;
          }
          const nx = snakeCells[0].x + dir.dx;
          const ny = snakeCells[0].y + dir.dy;
          const w = gridToWorld(nx, ny);

          // Check Red Laser Danger Wall OR Self-Collision OR Running Head-First into a Rival!
          const hitWall = nx < 0 || nx >= COLS || ny < 0 || ny >= ROWS;
          const hitSelf = snakeCells.slice(0, -1).some((s) => s.x === nx && s.y === ny);
          const hitRival = rivals.some((rv) => rv.cells.some((rc) => rc.x === nx && rc.y === ny));

          if (hitWall || hitSelf || hitRival) {
            snakeCells = [
              { x: 27, y: 21 },
              { x: 26, y: 21 },
              { x: 25, y: 21 },
              { x: 24, y: 21 }
            ];
            prevSnakeCells = snakeCells.map((c) => ({ ...c }));
            stepAccum = 0;
            dir = { dx: 1, dy: 0 };
            dirQueue = [];
            slitherBoosting = false;
            registerWrong(
              _vec3.set(w.x, 0.5, w.z),
              hitWall ? 'Laser-vägg! Vänd före röda kanten!' : hitRival ? 'Krockade i en rival-orm!' : 'Krock med din egen svans!'
            );
            placeApples();
          } else {
            snakeCells.unshift({ x: nx, y: ny });

            // Eat Food / Death Loot Orbs
            for (let fi = foodOrbs.length - 1; fi >= 0; fi--) {
              const fo = foodOrbs[fi];
              if (fo.active && fo.x === nx && fo.y === ny) {
                if (fo.isLoot) {
                  scene.remove(fo.mesh);
                  foodOrbs.splice(fi, 1);
                  score += 6;
                  addCoins(2);
                  growPending += 2;
                } else {
                  fo.active = false;
                  fo.mesh.visible = false;
                  fo.respawnAt = elapsed + 7.0;
                  score += 2;
                  addCoins(1);
                  growPending += 1;
                }
                onScoreChange(score, lives, streak);
                playSfx('jump', mutedRef.current);
                spawnSparks3D(_vec3.set(w.x, 0.5, w.z), fo.isLoot ? 0xfacc15 : 0x22d3ee, 6);
              }
            }

            const hitStar = snakeBonusStars.find((bs) => bs.active && Math.abs(bs.x - nx) <= 1 && Math.abs(bs.y - ny) <= 1);
            if (hitStar) {
              hitStar.active = false;
              hitStar.mesh.visible = false;
              hitStar.respawnAt = elapsed + 14.0;
              growPending += 3;
              score += 40;
              addCoins(4);
              onScoreChange(score, lives, streak);
              playSfx('win', mutedRef.current);
              spawnSparks3D(_vec3.set(w.x, 0.75, w.z), 0xfacc15, 16);
              setFeedback({ text: '⭐ Gyllene Stjärna! +3 Längd, +40p & +4 mynt!', ok: true });
            }

            const hit = appleNodes.find((a) => a.x === nx && a.y === ny);
            if (hit) {
              if (adminNoMathRef.current || hit.val === currentQ.answer) {
                growPending += 5;
                addCoins(8);
                registerRight(_vec3.set(w.x, 0.7, w.z), 'Rätt svar! +5 Längd & +8 Mynt!');
              } else {
                registerWrong(_vec3.set(w.x, 0.7, w.z));
              }
              placeApples();
            }
            if (growPending > 0) growPending--;
            else snakeCells.pop();

            // Authentic Slither.io Boost: sheds glowing golden pellet & 1 length segment every 4 steps
            if (slitherBoosting && snakeCells.length > 6) {
              boostDropTick += 1;
              if (boostDropTick >= 4) {
                boostDropTick = 0;
                const shed = snakeCells.pop();
                if (shed) {
                  const sw = gridToWorld(shed.x, shed.y);
                  const pellet = new THREE.Mesh(orbGeo, lootOrbMat);
                  pellet.scale.setScalar(1.15);
                  pellet.position.set(sw.x, 0.36, sw.z);
                  scene.add(pellet);
                  foodOrbs.push({ mesh: pellet, x: shed.x, y: shed.y, active: true, isLoot: true });
                }
              }
            }
          }

          // Update 4 AI Rival Snakes!
          rivals.forEach((rv) => {
            const head = rv.cells[0];
            const safeDirs = [
              { dx: 1, dy: 0 },
              { dx: -1, dy: 0 },
              { dx: 0, dy: 1 },
              { dx: 0, dy: -1 }
            ].filter((d) => {
              if (d.dx === -rv.dir.dx && d.dy === -rv.dir.dy) return false;
              const tx = head.x + d.dx;
              const ty = head.y + d.dy;
              return tx >= 1 && tx < COLS - 1 && ty >= 1 && ty < ROWS - 1;
            });
            if (safeDirs.length > 0 && Math.random() < 0.28) {
              rv.dir = safeDirs[Math.floor(Math.random() * safeDirs.length)];
            } else if (!safeDirs.some((d) => d.dx === rv.dir.dx && d.dy === rv.dir.dy) && safeDirs.length > 0) {
              rv.dir = safeDirs[Math.floor(Math.random() * safeDirs.length)];
            }
            const bnx = head.x + rv.dir.dx;
            const bny = head.y + rv.dir.dy;

            // If rival crashes into Player Snake Body -> EXPLODES INTO GOLDEN LOOT ORBS!
            if (snakeCells.slice(1).some((s) => s.x === bnx && s.y === bny)) {
              playSfx('win', mutedRef.current);
              score += 50;
              addCoins(16);
              onScoreChange(score, lives, streak);
              dropLootTrail(rv.cells);
              const bw = gridToWorld(bnx, bny);
              spawnSparks3D(_vec3.set(bw.x, 0.8, bw.z), 0xfacc15, 24);
              setFeedback({ text: `💥 ${rv.name} KRASCHADE I DIG! Ät guldbubblorna (+50p & +16 Mynt)!`, ok: true });
              let sx = 4;
              let sy = 4;
              let respawnTries = 0;
              do {
                sx = 4 + Math.floor(Math.random() * (COLS - 8));
                sy = 3 + Math.floor(Math.random() * (ROWS - 6));
                respawnTries++;
              } while (
                respawnTries < 30 &&
                snakeCells.some((sc) => Math.abs(sc.x - sx) <= 4 && Math.abs(sc.y - sy) <= 3)
              );
              rv.cells = [
                { x: sx, y: sy },
                { x: sx - 1, y: sy },
                { x: sx - 2, y: sy },
                { x: sx - 3, y: sy }
              ];
            } else {
              rv.cells.unshift({ x: bnx, y: bny });
              rv.cells.pop();
            }

            while (rv.group.children.length < rv.cells.length) {
              const seg = new THREE.Mesh(segGeo, rv.mat);
              seg.scale.set(0.84, 0.72, 0.96);
              rv.group.add(seg);
            }
            while (rv.group.children.length > rv.cells.length) {
              rv.group.remove(rv.group.children[rv.group.children.length - 1]);
            }
            rv.cells.forEach((bc, idx) => {
              const bw = gridToWorld(bc.x, bc.y);
              const bm = rv.group.children[idx];
              bm.position.set(bw.x, idx === 0 ? 0.48 : 0.42, bw.z);
              if (idx === 0) {
                bm.rotation.y = Math.atan2(rv.dir.dx, rv.dir.dy);
              }
            });
          });

          syncSnakeMeshes();
        }

        // Animate snake head tongue flicker + smooth sub-grid interpolation
        const tongueWave = 0.65 + 0.55 * Math.sin(elapsed * 14);
        const pTongue = playerHeadGroup.userData.tongue as THREE.Group | undefined;
        if (pTongue) pTongue.scale.z = Math.max(0.25, tongueWave);
        rivals.forEach((rv, rIdx) => {
          const rTongue = rv.head.userData.tongue as THREE.Group | undefined;
          if (rTongue) rTongue.scale.z = Math.max(0.25, 0.65 + 0.55 * Math.sin(elapsed * 13 + rIdx));
        });

        const snakeAlpha = THREE.MathUtils.clamp(stepAccum / interval, 0, 1);
        snakeCells.forEach((c, idx) => {
          const child = segGroup.children[idx];
          if (!child) return;
          const curW = gridToWorld(c.x, c.y);
          const prevC = prevSnakeCells[idx] ?? prevSnakeCells[prevSnakeCells.length - 1] ?? c;
          const prevW = gridToWorld(prevC.x, prevC.y);
          child.position.x = THREE.MathUtils.lerp(prevW.x, curW.x, snakeAlpha);
          child.position.z = THREE.MathUtils.lerp(prevW.z, curW.z, snakeAlpha);
        });
        const headCurW = gridToWorld(snakeCells[0].x, snakeCells[0].y);
        const headPrevW = prevSnakeCells[0] ? gridToWorld(prevSnakeCells[0].x, prevSnakeCells[0].y) : headCurW;
        const smoothHeadX = THREE.MathUtils.lerp(headPrevW.x, headCurW.x, snakeAlpha);
        const smoothHeadZ = THREE.MathUtils.lerp(headPrevW.z, headCurW.z, snakeAlpha);
        const snakeCamEase = 1 - Math.exp(-6.5 * dt);
        _camTarget.set(smoothHeadX * 0.68, 19.5, smoothHeadZ * 0.68 + 14.5);
        camera.position.lerp(_camTarget, snakeCamEase);
        _lookTarget.set(smoothHeadX * 0.68, 0, smoothHeadZ * 0.68);
        _smoothLook.lerp(_lookTarget, snakeCamEase);
        camera.lookAt(_smoothLook);

        mmTick += dt;
        if (mmTick >= 0.12) {
          mmTick = 0;
          const pw = gridToWorld(snakeCells[0].x, snakeCells[0].y);
          setMinimap({
            range: 29,
            playerX: pw.x,
            playerZ: pw.z,
            playerYaw: Math.atan2(dir.dx, dir.dy),
            dots: [
              ...appleNodes.map((a) => ({ x: a.group.position.x, z: a.group.position.z, color: '#38bdf8', size: 5 })),
              ...snakeBonusStars.filter((s) => s.active).map((s) => ({ x: s.mesh.position.x, z: s.mesh.position.z, color: '#facc15', size: 4.5 })),
              ...rivals.map((rv) => {
                const rw = gridToWorld(rv.cells[0].x, rv.cells[0].y);
                return { x: rw.x, z: rw.z, color: '#f43f5e', size: 4 };
              })
            ]
          });
        }
      };
    }


    // =========================================================================
    // 9. SPACE INVADERS 3x3 — FULL GALAGA FLEET, BUNKERS, ALIEN FIRE & BOSS UFO
    // =========================================================================
    else if (slug === 'invaders-3x3') {
      camera.position.set(0, 11.4, 18.2);
      camera.lookAt(0, 0.5, -3.8);
      addGradientSkyDome(scene, {
        topColor: '#020617',
        midColor: '#0f172a',
        horizonColor: '#312e81',
        stars: true,
        nebulaColor: 'rgba(139,92,246,0.32)'
      });
      addScenicHorizonRing(scene, { theme: 'cosmic', innerRadius: 32, outerRadius: 80, count: 48, baseY: -1 });

      // Two Saturn-Ringed Space Planets flanking the Galaga Arena
      [
        { x: -25, y: 6.5, z: -32, col: 0x38bdf8, r: 3.4 },
        { x: 26, y: 8.0, z: -36, col: 0xa855f7, r: 4.0 }
      ].forEach((pl) => {
        const pg = new THREE.Group();
        pg.add(new THREE.Mesh(
          new THREE.SphereGeometry(pl.r, 18, 14),
          new THREE.MeshStandardMaterial({ color: pl.col, roughness: 0.45, metalness: 0.2 })
        ));
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(pl.r * 1.6, 0.35, 8, 28),
          new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: pl.col, emissiveIntensity: 0.35 })
        );
        ring.rotation.x = Math.PI * 0.38;
        ring.rotation.y = 0.3;
        pg.add(ring);
        pg.position.set(pl.x, pl.y, pl.z);
        scene.add(pg);
      });

      const starPos = new Float32Array(420 * 3);
      for (let i = 0; i < 420; i++) {
        starPos[i * 3] = (Math.random() - 0.5) * 78;
        starPos[i * 3 + 1] = Math.random() * 20 - 2;
        starPos[i * 3 + 2] = -Math.random() * 64 + 8;
      }
      const starsGeo = new THREE.BufferGeometry();
      starsGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
      scene.add(new THREE.Points(starsGeo, new THREE.PointsMaterial({ color: 0xe0f2fe, size: 0.17 })));

      const deckTex = makeCheckerBoardTexture('#050914', '#0f1a33', 14, maxAnisotropy);
      const deck = new THREE.Mesh(
        new THREE.PlaneGeometry(46, 52),
        new THREE.MeshStandardMaterial({ map: deckTex, roughness: 0.72, metalness: 0.25 })
      );
      deck.rotation.x = -Math.PI / 2;
      scene.add(deck);

      const invSlot = getMyRoomSlot(slug) % 4;
      const fighter = buildStarfighter();
      fighter.position.set((invSlot - 1.5) * 3.4, 0.3, 8.2);
      scene.add(fighter);

      // 4 Destructible Green Pixel Shield Bunkers protecting the Starfighter
      const bunkers: Array<{ mesh: THREE.Mesh; hp: number }> = [];
      const bunkerMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.45 });
      [-7.2, -2.4, 2.4, 7.2].forEach((bx) => {
        for (let sx = -1; sx <= 1; sx += 2) {
          const blk = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.9, 0.9), bunkerMat.clone());
          blk.position.set(bx + sx * 0.62, 0.45, 4.8);
          scene.add(blk);
          bunkers.push({ mesh: blk, hp: 3 });
        }
      });

      // 24-Alien Galaga Armada (4 rows x 6 cols: Answer Invaders + Wingmen + Escorts + 2-HP Commanders)
      interface InvaderNode {
        group: THREE.Group;
        box: THREE.Mesh | null;
        val: number;
        isAnswer: boolean;
        hp: number;
        maxHp: number;
        alive: boolean;
        baseX: number;
        baseZ: number;
        diving: boolean;
        diveT: number;
      }
      const alienNodes: InvaderNode[] = [];
      const alienXs = [-9.0, -5.4, -1.8, 1.8, 5.4, 9.0];
      const alienAccents = [0x8b5cf6, 0xec4899, 0x06b6d4, 0xfacc15];

      for (let row = 0; row < 4; row++) {
        const rz = -9.2 - row * 2.6;
        alienXs.forEach((ax, idx) => {
          const isCmd = row === 3;
          const isAnsSlot = row === 0 && idx >= 1 && idx - 1 < currentQ.choices.length;
          const ag = buildAlienInvader(isCmd ? 0x10b981 : alienAccents[(idx + row) % alienAccents.length]);
          let badge: THREE.Mesh | null = null;
          let val = 0;
          if (isAnsSlot) {
            val = currentQ.choices[idx - 1];
            badge = new THREE.Mesh(
              new THREE.BoxGeometry(1.45, 1.45, 1.45),
              new THREE.MeshStandardMaterial({
                map: makeNumberTexture(String(val), { bg: '#312e81', fg: '#ffffff', border: '#a5b4fc', anisotropy: maxAnisotropy }),
                roughness: 0.3
              })
            );
            badge.position.y = 1.48;
            ag.add(badge);
          } else if (isCmd) {
            ag.scale.setScalar(1.08);
          } else {
            ag.scale.setScalar(0.84);
          }
          ag.position.set(ax, 0.4, rz);
          scene.add(ag);
          alienNodes.push({
            group: ag,
            box: badge,
            val,
            isAnswer: isAnsSlot,
            hp: isCmd ? 2 : 1,
            maxHp: isCmd ? 2 : 1,
            alive: true,
            baseX: ax,
            baseZ: rz,
            diving: false,
            diveT: 0
          });
        });
      }

      const powerStars: Array<{ mesh: THREE.Group; x: number; z: number }> = [];

      // Swooping Red Mystery Boss UFO across the top (-18..+18)
      const mysteryUfo = buildAlienInvader(0xef4444);
      mysteryUfo.scale.setScalar(1.35);
      mysteryUfo.position.set(-22, 0.8, -17.6);
      mysteryUfo.visible = false;
      scene.add(mysteryUfo);
      let ufoActive = false;
      let ufoCooldown = 7.0;
      let ufoDir = 1;

      const bolts: THREE.Mesh[] = [];
      const enemyBolts: THREE.Mesh[] = [];
      const boltGeo = new THREE.CylinderGeometry(0.1, 0.1, 0.9, 8);
      boltGeo.rotateX(Math.PI / 2);
      const boltMat = new THREE.MeshStandardMaterial({
        color: 0x22d3ee,
        emissive: 0x06b6d4,
        emissiveIntensity: 0.75
      });
      const enemyBoltMat = new THREE.MeshStandardMaterial({
        color: 0xf43f5e,
        emissive: 0xef4444,
        emissiveIntensity: 0.75
      });

      let alienDir = 1;
      let formationOffsetX = 0;
      let formationOffsetZ = 0;
      let targetShipX = (invSlot - 1.5) * 2.8;
      let fireCd = 0;
      let enemyFireCd = 1.8;
      let diveCooldown = 5.5;
      let dualLaserLeft = 0;
      let invHudTick = 0;

      const resetAliens = () => {
        let ansIdx = 0;
        alienDir = 1;
        formationOffsetX = 0;
        formationOffsetZ = 0;
        if (correctCount > 0 && correctCount % 4 === 0) {
          bunkers.forEach((bk) => {
            bk.hp = 3;
            bk.mesh.visible = true;
            bk.mesh.scale.setScalar(1);
          });
        }
        alienNodes.forEach((a) => {
          a.alive = true;
          a.hp = a.maxHp;
          a.diving = false;
          a.diveT = 0;
          a.group.visible = true;
          a.group.position.set(a.baseX, 0.4, a.baseZ);
          a.group.rotation.set(0, 0, 0);
          if (a.isAnswer && a.box) {
            a.val = currentQ.choices[ansIdx];
            updateSignMesh(a.box, String(a.val), { bg: '#312e81', fg: '#ffffff', border: '#a5b4fc' });
            ansIdx++;
          }
        });
        bolts.forEach((b) => scene.remove(b));
        bolts.length = 0;
        enemyBolts.forEach((b) => scene.remove(b));
        enemyBolts.length = 0;
      };
      onQuestionSync = () => {
        if (!ended) resetAliens();
      };

      const shoot = () => {
        if (ended || fireCd > 0) return;
        if (dualLaserLeft > 0) {
          [-0.55, 0.55].forEach((ox) => {
            const m = new THREE.Mesh(boltGeo, boltMat);
            m.position.set(fighter.position.x + ox, 0.65, fighter.position.z - 1.1);
            scene.add(m);
            bolts.push(m);
          });
          fireCd = 0.18;
        } else {
          const m = new THREE.Mesh(boltGeo, boltMat);
          m.position.set(fighter.position.x, 0.65, fighter.position.z - 1.1);
          scene.add(m);
          bolts.push(m);
          fireCd = 0.22;
        }
        playSfx('shoot', mutedRef.current);
      };

      onKeyAction = (k) => {
        const l = k.toLowerCase();
        if (l === 'arrowleft' || l === 'a') targetShipX = Math.max(-10.6, targetShipX - 1.6);
        if (l === 'arrowright' || l === 'd') targetShipX = Math.min(10.6, targetShipX + 1.6);
        if (l === ' ' || l === 'arrowup' || l === 'w') shoot();
      };
      onPointerDownScene = (ev) => {
        getNDC(ev);
        targetShipX = THREE.MathUtils.clamp(_vec2.x * 11.2, -10.6, 10.6);
        shoot();
      };
      onPointerMoveScene = (ev) => {
        if (ev.buttons > 0) {
          getNDC(ev);
          targetShipX = THREE.MathUtils.clamp(_vec2.x * 11.2, -10.6, 10.6);
        }
      };

      onGameAdmin = (cmd) => {
        if (cmd === 'invaders-nuke' || cmd === 'abuse-invaders' || cmd.startsWith('abuse-')) {
          ufoActive = false;
          mysteryUfo.visible = false;
          alienNodes.forEach((al) => {
            if (al.alive && !al.isAnswer) {
              al.alive = false;
              al.diving = false;
              al.group.visible = false;
            }
          });
          bunkers.forEach((bk) => {
            bk.hp = 3;
            bk.mesh.visible = true;
            bk.mesh.scale.setScalar(1);
          });
          dualLaserLeft = 30;
          score += cmd === 'invaders-nuke' ? 250 : 400;
          addCoins(40);
          onScoreChange(score, lives, streak);
          playSfx('win', mutedRef.current);
          spawnSparks3D(_vec3.set(0, 1, -6), 0x22d3ee, 26);
          setFeedback({ text: '🛸 ADMIN ALIEN-NUKE! Alla fiender sprängda + 30s Dubbel-Laser!', ok: true });
          return { ok: true, text: '🛸 Alien-Nuke! +400p, +40 mynt & 30s Dubbel-Laser!' };
        }
        if (cmd === 'solve') {
          registerRight(_vec3.copy(fighter.position), '👑 Admin Laser!');
          if (!ended) resetAliens();
          return { ok: true, text: '👑 Admin rensade alien-vågen!' };
        }
        return null;
      };
      getPlayerPose = () => ({
        x: fighter.position.x,
        y: 0.6,
        z: fighter.position.z,
        yaw: 0
      });

      onUpdate = (dt) => {
        if (fireCd > 0) fireCd -= dt;
        if (dualLaserLeft > 0) dualLaserLeft = Math.max(0, dualLaserLeft - dt);
        if (heldKeys.has('arrowleft') || heldKeys.has('a')) targetShipX = Math.max(-10.6, targetShipX - 13 * dt);
        if (heldKeys.has('arrowright') || heldKeys.has('d')) targetShipX = Math.min(10.6, targetShipX + 13 * dt);
        fighter.position.x = THREE.MathUtils.damp(fighter.position.x, targetShipX, 14, dt);
        fighter.rotation.z = (fighter.position.x - targetShipX) * 0.22;

        for (let pi = powerStars.length - 1; pi >= 0; pi--) {
          const ps = powerStars[pi];
          ps.z += 5.5 * dt;
          ps.mesh.position.z = ps.z;
          ps.mesh.rotation.y += dt * 3.5;
          if (Math.abs(ps.x - fighter.position.x) < 1.65 && Math.abs(ps.z - fighter.position.z) < 1.2) {
            scene.remove(ps.mesh);
            powerStars.splice(pi, 1);
            dualLaserLeft = 12.0;
            score += 40;
            addCoins(4);
            onScoreChange(score, lives, streak);
            playSfx('win', mutedRef.current);
            spawnSparks3D(fighter.position, 0xfacc15, 18);
            setFeedback({ text: '⭐ DUBBEL-LASER 12s! +40p & +4 mynt!', ok: true });
          } else if (ps.z > 10.5) {
            scene.remove(ps.mesh);
            powerStars.splice(pi, 1);
          }
        }

        // Mystery Red UFO sweep
        if (!ufoActive) {
          ufoCooldown -= dt;
          if (ufoCooldown <= 0) {
            ufoActive = true;
            ufoDir = Math.random() < 0.5 ? 1 : -1;
            mysteryUfo.position.set(ufoDir > 0 ? -18 : 18, 0.8, -17.6);
            mysteryUfo.visible = true;
          }
        } else {
          mysteryUfo.position.x += ufoDir * 8.5 * dt;
          mysteryUfo.rotation.y += dt * 4;
          if (Math.abs(mysteryUfo.position.x) > 19) {
            ufoActive = false;
            mysteryUfo.visible = false;
            ufoCooldown = 11.0;
          }
        }

        const marchSpeedZ = (0.62 + Math.min(streak * 0.08, 0.82)) * diff.speedMult;
        const marchZ = marchSpeedZ * dt;
        const marchX = alienDir * (2.3 + Math.min(streak * 0.25, 2.2)) * diff.speedMult * dt;
        formationOffsetX = THREE.MathUtils.clamp(formationOffsetX + marchX, -2.2, 2.2);
        formationOffsetZ += marchZ;

        // Trigger periodic swoop dive by an alive non-answer drone
        diveCooldown -= dt;
        if (diveCooldown <= 0) {
          diveCooldown = Math.max(4.5, 7.5 / diff.speedMult);
          const divePool = alienNodes.filter((a) => a.alive && !a.isAnswer && !a.diving);
          if (divePool.length > 0) {
            const diver = divePool[Math.floor(Math.random() * divePool.length)];
            diver.diving = true;
            diver.diveT = 0;
          }
        }

        let flip = false;
        alienNodes.forEach((a) => {
          if (!a.alive) return;
          const slotX = a.baseX + formationOffsetX;
          const slotZ = a.baseZ + formationOffsetZ;
          if (a.diving) {
            a.diveT += dt * 0.55 * diff.speedMult;
            const arc = Math.sin(a.diveT * Math.PI);
            a.group.position.x = slotX + Math.sin(a.diveT * Math.PI * 2) * 3.2;
            a.group.position.z = THREE.MathUtils.lerp(slotZ, 7.2, arc);
            a.group.rotation.z = Math.cos(a.diveT * Math.PI * 2) * 0.4;
            if (Math.abs(a.group.position.x - fighter.position.x) < 1.25 && Math.abs(a.group.position.z - fighter.position.z) < 1.15) {
              a.diving = false;
              a.group.rotation.z = 0;
              registerWrong(_vec3.copy(fighter.position), '💥 Stört-dykare krockade!');
              if (!ended) resetAliens();
            } else if (a.diveT >= 1) {
              a.diving = false;
              a.group.rotation.z = 0;
              a.group.position.set(slotX, 0.4, slotZ);
            }
          } else {
            a.group.position.x = slotX;
            a.group.position.z = slotZ;
            if (a.box) a.box.rotation.y += dt * 0.9;
            if (a.group.position.x > 11.2 || a.group.position.x < -11.2) flip = true;
          }
        });
        if (flip) alienDir *= -1;

        // Enemy Alien Plasma Fire!
        enemyFireCd -= dt;
        if (enemyFireCd <= 0) {
          enemyFireCd = Math.max(0.85, (2.2 - streak * 0.08) / diff.speedMult);
          const shooters = alienNodes.filter((a) => a.alive);
          if (shooters.length > 0) {
            const shooter = shooters[Math.floor(Math.random() * shooters.length)];
            const eb = new THREE.Mesh(boltGeo, enemyBoltMat);
            eb.position.set(shooter.group.position.x, 0.65, shooter.group.position.z + 1.0);
            scene.add(eb);
            enemyBolts.push(eb);
          }
        }

        invHudTick += dt;
        if (invHudTick >= 0.1) {
          invHudTick = 0;
          const frontZ = Math.max(...alienNodes.filter((a) => a.alive && !a.diving).map((a) => a.group.position.z), -9.0);
          setTimerHud({
            left: Math.max(0, (3.2 - frontZ) / marchSpeedZ),
            max: (3.2 - -8.4) / marchSpeedZ
          });
        }

        // Player bolts check bunkers, Mystery UFO, Escorts, Commanders, and Answer Invaders
        for (let bi = bolts.length - 1; bi >= 0; bi--) {
          const b = bolts[bi];
          b.position.z -= 24 * dt;
          if (b.position.z < -20) {
            scene.remove(b);
            bolts.splice(bi, 1);
            continue;
          }
          let consumed = false;
          for (const bk of bunkers) {
            if (bk.hp > 0 && Math.abs(b.position.x - bk.mesh.position.x) < 0.75 && Math.abs(b.position.z - bk.mesh.position.z) < 0.7) {
              bk.hp -= 1;
              if (bk.hp <= 0) bk.mesh.visible = false;
              else bk.mesh.scale.setScalar(0.55 + bk.hp * 0.15);
              scene.remove(b);
              bolts.splice(bi, 1);
              consumed = true;
              break;
            }
          }
          if (consumed) continue;

          if (ufoActive && Math.abs(b.position.x - mysteryUfo.position.x) < 1.5 && Math.abs(b.position.z - mysteryUfo.position.z) < 1.5) {
            ufoActive = false;
            mysteryUfo.visible = false;
            ufoCooldown = 14.0;
            dualLaserLeft = 9.0;
            scene.remove(b);
            bolts.splice(bi, 1);
            score += 60;
            addCoins(18);
            onScoreChange(score, lives, streak);
            playSfx('win', mutedRef.current);
            spawnSparks3D(mysteryUfo.position, 0xef4444, 24);
            setFeedback({ text: '🛸 MYSTERY UFO + ⚡ DUBBEL-LASER I 9s! +60p & +18 Mynt!', ok: true });
            continue;
          }

          let waveReset = false;
          for (const al of alienNodes) {
            if (!al.alive) continue;
            if (Math.abs(b.position.x - al.group.position.x) < 1.25 && Math.abs(b.position.z - al.group.position.z) < 1.25) {
              scene.remove(b);
              bolts.splice(bi, 1);
              if (al.isAnswer) {
                if (adminNoMathRef.current || al.val === currentQ.answer) {
                  registerRight(_vec3.copy(al.group.position));
                } else {
                  registerWrong(_vec3.copy(al.group.position));
                }
                if (!ended) resetAliens();
                waveReset = true;
              } else {
                al.hp -= 1;
                if (al.hp > 0) {
                  playSfx('shoot', mutedRef.current);
                  spawnSparks3D(_vec3.copy(al.group.position), 0xfacc15, 8);
                  setFeedback({ text: '🛡️ Kommendör skadad! (1 träff kvar)', ok: true });
                } else {
                  const wasDiving = al.diving;
                  al.alive = false;
                  al.diving = false;
                  al.group.visible = false;
                  const pts = wasDiving ? 45 : al.maxHp > 1 ? 35 : 15;
                  const cns = wasDiving ? 10 : al.maxHp > 1 ? 8 : 3;
                  score += pts;
                  addCoins(cns);
                  onScoreChange(score, lives, streak);
                  playSfx('win', mutedRef.current);
                  spawnSparks3D(_vec3.copy(al.group.position), wasDiving ? 0xfacc15 : 0x38bdf8, 14);
                  if (Math.random() < 0.28) {
                    const star = buildBonusStarPickup(0xfacc15);
                    star.position.set(al.group.position.x, 0.75, al.group.position.z);
                    scene.add(star);
                    powerStars.push({ mesh: star, x: al.group.position.x, z: al.group.position.z });
                  }
                  if (wasDiving) {
                    setFeedback({ text: `🎯 DYK-TRÄFF! +${pts}p & +${cns} mynt!`, ok: true });
                  }
                }
              }
              break;
            }
          }
          if (waveReset) break;
        }

        // Enemy plasma bolts check bunkers & player starfighter
        for (let ei = enemyBolts.length - 1; ei >= 0; ei--) {
          const eb = enemyBolts[ei];
          eb.position.z += 11.5 * dt;
          if (eb.position.z > 10) {
            scene.remove(eb);
            enemyBolts.splice(ei, 1);
            continue;
          }
          let blocked = false;
          for (const bk of bunkers) {
            if (bk.hp > 0 && Math.abs(eb.position.x - bk.mesh.position.x) < 0.78 && Math.abs(eb.position.z - bk.mesh.position.z) < 0.7) {
              bk.hp -= 1;
              if (bk.hp <= 0) bk.mesh.visible = false;
              else bk.mesh.scale.setScalar(0.55 + bk.hp * 0.15);
              scene.remove(eb);
              enemyBolts.splice(ei, 1);
              blocked = true;
              break;
            }
          }
          if (blocked) continue;
          if (Math.abs(eb.position.x - fighter.position.x) < 1.15 && Math.abs(eb.position.z - fighter.position.z) < 1.0) {
            scene.remove(eb);
            enemyBolts.splice(ei, 1);
            registerWrong(_vec3.copy(fighter.position), '💥 Träffad av Alien-laser!');
            if (!ended) resetAliens();
            break;
          }
        }

        if (!ended && alienNodes.some((a) => a.alive && !a.diving && a.group.position.z >= 3.2)) {
          registerWrong(_vec3.set(0, 0.5, 3.2), 'Alien-flottan landade!');
          if (!ended) resetAliens();
        }
      };
    }

    // =========================================================================
    // 10. BLOCK DROP — AUTHENTIC TETRIS 3D WITH SRS ROTATION & FULL LINE CLEARS
    // =========================================================================
    else if (slug === 'blockdrop-3x3') {
      camera.position.set(0, 7.6, 18.8);
      camera.lookAt(0, 6.2, 0);
      addGradientSkyDome(scene, {
        topColor: '#020617',
        midColor: '#0f172a',
        horizonColor: '#1e1b4b',
        stars: true,
        nebulaColor: 'rgba(56,189,248,0.25)'
      });
      addScenicHorizonRing(scene, { theme: 'neon', innerRadius: 24, outerRadius: 68, count: 48, baseY: -2 });

      // Flanking Hologram Pylons & Crystal Spinners around Tetris Matrix
      const bdCrystals: THREE.Mesh[] = [];
      [-7.4, 7.4].forEach((px, idx) => {
        const pylon = new THREE.Mesh(
          new THREE.CylinderGeometry(0.35, 0.55, 8.5, 10),
          new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.5 })
        );
        pylon.position.set(px, 4.0, -1.5);
        const cry = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.85, 0),
          new THREE.MeshStandardMaterial({
            color: idx === 0 ? 0xfacc15 : 0x22d3ee,
            emissive: idx === 0 ? 0xeab308 : 0x06b6d4,
            emissiveIntensity: 0.85
          })
        );
        cry.position.set(px, 9.4, -1.5);
        scene.add(pylon, cry);
        bdCrystals.push(cry);
      });

      // Authentic 8-Column x 12-Row Uniform Square Tetris 3D Matrix Well + Side Hold/Next Displays
      const WCOLS = 8;
      const WROWS = 12;
      const CW = 0.96;
      const ROW_H = 0.96;
      const BASE_Y = 1.68;
      const colXs = Array.from({ length: WCOLS }, (_, i) => (i - (WCOLS - 1) / 2) * CW);

      const stageTex = makeCheckerBoardTexture('#081024', '#111e3d', 12, maxAnisotropy);
      const stage = new THREE.Mesh(
        new THREE.BoxGeometry(WCOLS * CW + 5.8, 0.5, 6.0),
        new THREE.MeshStandardMaterial({ map: stageTex, roughness: 0.65, metalness: 0.25 })
      );
      stage.position.y = -0.25;
      scene.add(stage);

      // Glowing Neon Tetris Side Rails
      const railMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.6 });
      [-WCOLS * CW * 0.5 - 0.28, WCOLS * CW * 0.5 + 0.28].forEach((rx) => {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.3, WROWS * ROW_H + 1.8, 1.3), railMat);
        rail.position.set(rx, BASE_Y + WROWS * ROW_H * 0.5 - 0.1, 0);
        scene.add(rail);
      });

      // 4 Answer Target Zone Bins spanning the 8 columns (2 columns per bin!)
      const binMeshes: THREE.Mesh[] = [];
      for (let zIdx = 0; zIdx < 4; zIdx++) {
        const centerX = (colXs[zIdx * 2] + colXs[zIdx * 2 + 1]) / 2;
        const m = new THREE.Mesh(
          new THREE.BoxGeometry(CW * 1.9, 1.05, 1.4),
          new THREE.MeshStandardMaterial({
            map: makeNumberTexture(String(currentQ.choices[zIdx]), {
              bg: '#1e3a8a',
              fg: '#ffffff',
              border: '#60a5fa',
              anisotropy: maxAnisotropy
            }),
            roughness: 0.3
          })
        );
        m.position.set(centerX, 0.55, 0);
        scene.add(m);
        binMeshes.push(m);
      }

      // Real 2D Occupancy Grid for Tetris Line Clears!
      const cellGeo = new THREE.BoxGeometry(CW * 0.94, ROW_H * 0.94, CW * 0.94);
      const gridRows: Array<Array<THREE.Mesh | null>> = Array.from({ length: WROWS }, () =>
        Array.from({ length: WCOLS }, () => null)
      );
      const stackedGroup = new THREE.Group();
      scene.add(stackedGroup);

      type TetroKind = 'I' | 'O' | 'T' | 'S' | 'Z' | 'J' | 'L';
      const TETRO_TYPES: TetroKind[] = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'];
      const TETRO_HEX: Record<TetroKind, number> = {
        I: 0x06b6d4,
        O: 0xfacc15,
        T: 0xa855f7,
        S: 0x22c55e,
        Z: 0xef4444,
        J: 0x3b82f6,
        L: 0xf97316
      };
      const BASE_COORDS: Record<TetroKind, Array<[number, number]>> = {
        I: [[-1, 0], [0, 0], [1, 0], [2, 0]],
        O: [[0, 0], [1, 0], [0, 1], [1, 1]],
        T: [[-1, 0], [0, 0], [1, 0], [0, 1]],
        S: [[-1, 0], [0, 0], [0, 1], [1, 1]],
        Z: [[-1, 1], [0, 1], [0, 0], [1, 0]],
        J: [[-1, 1], [-1, 0], [0, 0], [1, 0]],
        L: [[-1, 0], [0, 0], [1, 0], [1, 1]]
      };
      const getPieceCells = (type: TetroKind, rIdx: number): Array<[number, number]> =>
        BASE_COORDS[type].map(([x, y]) => {
          let rx = x;
          let ry = y;
          for (let s = 0; s < rIdx; s++) {
            const nextX = -ry;
            const nextY = rx;
            rx = nextX;
            ry = nextY;
          }
          return [rx, ry];
        });

      const clampColForCells = (col: number, cells: Array<[number, number]>) => {
        const minDc = Math.min(...cells.map(([dc]) => dc));
        const maxDc = Math.max(...cells.map(([dc]) => dc));
        return Math.max(-minDc, Math.min(WCOLS - 1 - maxDc, col));
      };

      let currentType: TetroKind = TETRO_TYPES[0];
      let nextType: TetroKind = TETRO_TYPES[1];
      let holdType: TetroKind | null = null;
      let canHold = true;

      const SPAWN_Y = BASE_Y + (WROWS - 1) * ROW_H;
      let activeTetro = buildTetromino(currentType, CW);
      let dropCol = 3;
      let dropY = SPAWN_Y;
      let rotIdx = 0;
      let dropHudTick = 0;
      activeTetro.position.set(colXs[dropCol], dropY, 0);
      scene.add(activeTetro);

      // Next Piece Preview Showcase on the Right
      let nextPreview = buildTetromino(nextType, 0.45);
      nextPreview.position.set(WCOLS * CW * 0.5 + 2.3, 8.6, 0);
      scene.add(nextPreview);
      const nextBanner = new THREE.Mesh(
        new THREE.BoxGeometry(1.7, 0.75, 0.2),
        new THREE.MeshStandardMaterial({
          map: makeNumberTexture('NÄSTA', { bg: '#0f172a', fg: '#38bdf8', border: '#38bdf8', fontSize: 44, anisotropy: maxAnisotropy })
        })
      );
      nextBanner.position.set(WCOLS * CW * 0.5 + 2.3, 10.1, 0);
      scene.add(nextBanner);

      // Hold Piece Showcase on the Left (Press C / Shift)
      let holdPreview: THREE.Group | null = null;
      const holdBanner = new THREE.Mesh(
        new THREE.BoxGeometry(1.7, 0.75, 0.2),
        new THREE.MeshStandardMaterial({
          map: makeNumberTexture('SPARA', { bg: '#0f172a', fg: '#facc15', border: '#facc15', fontSize: 44, anisotropy: maxAnisotropy })
        })
      );
      holdBanner.position.set(-WCOLS * CW * 0.5 - 2.3, 10.1, 0);
      scene.add(holdBanner);

      // Top Question Gantry (mounted above the well so rotating pieces never turns text upside down)
      const qSign = new THREE.Mesh(
        new THREE.BoxGeometry(3.2, 1.15, 0.28),
        new THREE.MeshStandardMaterial({
          map: makeNumberTexture(`${currentQ.a}×${currentQ.b}`, {
            bg: '#2563eb',
            fg: '#ffffff',
            border: '#93c5fd',
            fontSize: 62,
            anisotropy: maxAnisotropy
          }),
          roughness: 0.25
        })
      );
      qSign.position.set(0, BASE_Y + WROWS * ROW_H + 1.25, 0);
      scene.add(qSign);

      let ghostTetro = buildTetromino(currentType, CW);
      const applyGhostMat = (grp: THREE.Group) => {
        grp.traverse((child) => {
          if ((child as THREE.Mesh).material) {
            (child as THREE.Mesh).material = new THREE.MeshBasicMaterial({
              color: 0x38bdf8,
              transparent: true,
              opacity: 0.3,
              wireframe: true
            });
          }
        });
      };
      applyGhostMat(ghostTetro);
      ghostTetro.position.set(colXs[dropCol], BASE_Y, 0);
      scene.add(ghostTetro);

      const getColumnTopRow = (c: number): number => {
        if (c < 0 || c >= WCOLS) return WROWS;
        for (let r = WROWS - 1; r >= 0; r--) {
          if (gridRows[r][c]) return r + 1;
        }
        return 0;
      };

      const getLandingRow = (col: number, type: TetroKind, rIdx: number): number => {
        const cells = getPieceCells(type, rIdx);
        return Math.max(0, ...cells.map(([dc, dr]) => getColumnTopRow(col + dc) - dr));
      };

      const rebuildGhostTetro = (type: TetroKind) => {
        ghostTetro.traverse((child) => {
          const m = child as THREE.Mesh;
          if (m.geometry) m.geometry.dispose();
          if (m.material) {
            if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
            else m.material.dispose();
          }
        });
        scene.remove(ghostTetro);
        ghostTetro = buildTetromino(type, CW);
        applyGhostMat(ghostTetro);
        ghostTetro.rotation.z = rotIdx * (Math.PI / 2);
        ghostTetro.position.set(colXs[dropCol], BASE_Y + getLandingRow(dropCol, type, rotIdx) * ROW_H, 0);
        scene.add(ghostTetro);
      };

      const dropBeam = new THREE.Mesh(
        new THREE.BoxGeometry(CW * 1.15, WROWS * ROW_H + 1.2, 0.08),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.14, depthWrite: false })
      );
      dropBeam.position.set(colXs[dropCol], BASE_Y + WROWS * ROW_H * 0.45, -0.75);
      scene.add(dropBeam);

      const syncGridPositions = () => {
        for (let r = 0; r < WROWS; r++) {
          for (let c = 0; c < WCOLS; c++) {
            const m = gridRows[r][c];
            if (m) m.position.set(colXs[c], BASE_Y + r * ROW_H, 0);
          }
        }
      };

      const clearFullRows = (): number => {
        let cleared = 0;
        for (let r = 0; r < WROWS; r++) {
          if (gridRows[r].every((cell) => cell !== null)) {
            cleared++;
            gridRows[r].forEach((m) => {
              if (m) stackedGroup.remove(m);
            });
            gridRows.splice(r, 1);
            gridRows.push(Array.from({ length: WCOLS }, () => null));
            r--;
          }
        }
        if (cleared > 0) syncGridPositions();
        return cleared;
      };

      const addLockedCell = (r: number, c: number, colHex: number) => {
        if (r < 0 || r >= WROWS || c < 0 || c >= WCOLS || gridRows[r][c]) return;
        const block = new THREE.Mesh(
          cellGeo,
          new THREE.MeshPhysicalMaterial({ color: colHex, roughness: 0.25, metalness: 0.2, clearcoat: 0.8 })
        );
        stackedGroup.add(block);
        gridRows[r][c] = block;
      };

      const rotateTetromino = () => {
        const nextRot = (rotIdx + 1) % 4;
        const cells = getPieceCells(currentType, nextRot);
        const kicks = [0, -1, 1, -2, 2];
        const curRow = Math.max(0, Math.round((dropY - BASE_Y) / ROW_H));
        for (const k of kicks) {
          const candCol = dropCol + k;
          const outOfBounds = cells.some(([dc]) => candCol + dc < 0 || candCol + dc >= WCOLS);
          if (outOfBounds) continue;
          const overlaps = cells.some(([dc, dr]) => {
            const r = curRow + dr;
            const c = candCol + dc;
            return r < 0 || (r < WROWS && Boolean(gridRows[r][c]));
          });
          if (!overlaps) {
            rotIdx = nextRot;
            dropCol = candCol;
            activeTetro.rotation.z = rotIdx * (Math.PI / 2);
            ghostTetro.rotation.z = rotIdx * (Math.PI / 2);
            playSfx('jump', mutedRef.current);
            return;
          }
        }
      };

      const swapHoldPiece = () => {
        if (!canHold) return;
        canHold = false;
        const prev = currentType;
        if (holdType) {
          currentType = holdType;
        } else {
          currentType = nextType;
          nextType = TETRO_TYPES[Math.floor(Math.random() * TETRO_TYPES.length)];
        }
        holdType = prev;
        if (holdPreview) scene.remove(holdPreview);
        holdPreview = buildTetromino(holdType, 0.45);
        holdPreview.position.set(-WCOLS * CW * 0.5 - 2.3, 8.6, 0);
        scene.add(holdPreview);

        scene.remove(activeTetro);
        activeTetro = buildTetromino(currentType, CW);
        rotIdx = 0;
        dropCol = clampColForCells(dropCol, getPieceCells(currentType, 0));
        dropY = SPAWN_Y;
        activeTetro.position.set(colXs[dropCol], dropY, 0);
        scene.add(activeTetro);

        rebuildGhostTetro(currentType);
        playSfx('win', mutedRef.current);
      };

      const respawnTetromino = () => {
        canHold = true;
        scene.remove(activeTetro);
        currentType = nextType;
        nextType = TETRO_TYPES[Math.floor(Math.random() * TETRO_TYPES.length)];

        scene.remove(nextPreview);
        nextPreview = buildTetromino(nextType, 0.45);
        nextPreview.position.set(WCOLS * CW * 0.5 + 2.3, 8.6, 0);
        scene.add(nextPreview);

        activeTetro = buildTetromino(currentType, CW);
        rotIdx = 0;
        dropCol = clampColForCells(dropCol, getPieceCells(currentType, 0));
        dropY = SPAWN_Y;
        activeTetro.position.set(colXs[dropCol], dropY, 0);
        scene.add(activeTetro);

        rebuildGhostTetro(currentType);

        updateSignMesh(qSign, `${currentQ.a}×${currentQ.b}`, {
          bg: '#2563eb',
          fg: '#ffffff',
          border: '#93c5fd',
          fontSize: 62
        });
        currentQ.choices.forEach((val, idx) =>
          updateSignMesh(binMeshes[idx], String(val), {
            bg: '#1e3a8a',
            fg: '#ffffff',
            border: '#60a5fa'
          })
        );
      };
      onQuestionSync = () => {
        if (ended) return;
        updateSignMesh(qSign, `${currentQ.a}×${currentQ.b}`, {
          bg: '#2563eb',
          fg: '#ffffff',
          border: '#93c5fd',
          fontSize: 62
        });
        currentQ.choices.forEach((val, idx) =>
          updateSignMesh(binMeshes[idx], String(val), {
            bg: '#1e3a8a',
            fg: '#ffffff',
            border: '#60a5fa'
          })
        );
      };

      onAnswerInput = (val) => {
        const idx = currentQ.choices.findIndex((c) => c === val);
        if (idx >= 0) {
          let cells = getPieceCells(currentType, rotIdx);
          let candCol = clampColForCells(idx * 2, cells);
          if (Math.floor(candCol / 2) !== idx) {
            candCol = clampColForCells(idx * 2 + 1, cells);
          }
          if (Math.floor(candCol / 2) !== idx) {
            // Rotate e.g. horizontal I-piece vertically so it fits inside target bin 3 cleanly
            rotIdx = (rotIdx + 1) % 4;
            activeTetro.rotation.z = rotIdx * (Math.PI / 2);
            ghostTetro.rotation.z = rotIdx * (Math.PI / 2);
            cells = getPieceCells(currentType, rotIdx);
            candCol = clampColForCells(idx * 2, cells);
          }
          dropCol = candCol;
          dropY = BASE_Y + getLandingRow(dropCol, currentType, rotIdx) * ROW_H;
        }
      };

      onKeyAction = (k) => {
        const l = k.toLowerCase();
        const cells = getPieceCells(currentType, rotIdx);
        if (l === 'arrowleft' || l === 'a') dropCol = clampColForCells(dropCol - 1, cells);
        if (l === 'arrowright' || l === 'd') dropCol = clampColForCells(dropCol + 1, cells);
        if (l === 'arrowup' || l === 'w' || l === 'r') rotateTetromino();
        if (l === 'c' || l === 'shift') swapHoldPiece();
        if (l === ' ' || l === 'arrowdown' || l === 's') dropY = BASE_Y + getLandingRow(dropCol, currentType, rotIdx) * ROW_H;
      };

      onInteractAction = () => {
        rotateTetromino();
      };

      onGameAdmin = (cmd) => {
        if (cmd === 'blockdrop-clear' || cmd === 'abuse-blockdrop' || cmd.startsWith('abuse-')) {
          const rowsToClear = cmd === 'blockdrop-clear' ? 6 : 8;
          for (let rem = 0; rem < rowsToClear; rem++) {
            gridRows[0].forEach((m) => {
              if (m) stackedGroup.remove(m);
            });
            gridRows.shift();
            gridRows.push(Array.from({ length: WCOLS }, () => null));
          }
          syncGridPositions();
          score += 600;
          addCoins(45);
          onScoreChange(score, lives, streak);
          playSfx('win', mutedRef.current);
          setFeedback({ text: '🧱 ADMIN RAD-BOMBEN! Rensade 8 rader (+600p & +45 Mynt)!', ok: true });
          return { ok: true, text: '🧱 Rensade rader & gav +600p + 45 mynt!' };
        }
        if (cmd === 'solve') {
          registerRight(_vec3.set(0, 2, 0), '👑 Admin Kloss!');
          if (!ended) respawnTetromino();
          return { ok: true, text: '👑 Admin löste kloss-frågan!' };
        }
        return null;
      };
      getPlayerPose = () => ({ x: activeTetro.position.x, y: 1.0, z: 0, yaw: 0 });

      onPointerDownScene = (ev) => {
        getNDC(ev);
        const col = Math.min(WCOLS - 1, Math.max(0, Math.floor(((_vec2.x + 1) / 2) * WCOLS)));
        dropCol = clampColForCells(col, getPieceCells(currentType, rotIdx));
        dropY = BASE_Y + getLandingRow(dropCol, currentType, rotIdx) * ROW_H;
      };

      onUpdate = (dt, elapsed) => {
        nextPreview.rotation.y = elapsed * 1.4;
        if (holdPreview) holdPreview.rotation.y = elapsed * 1.4;
        bdCrystals.forEach((c, idx) => {
          c.rotation.y = elapsed * 1.8 + idx;
          c.position.y = 9.4 + Math.sin(elapsed * 2.5 + idx) * 0.25;
        });

        const speed = (2.1 + Math.min(streak * 0.22, 2.6)) * diff.speedMult;
        dropY -= speed * dt;
        activeTetro.position.x = THREE.MathUtils.damp(activeTetro.position.x, colXs[dropCol], 16, dt);
        activeTetro.position.y = dropY;
        dropBeam.position.x = THREE.MathUtils.damp(dropBeam.position.x, colXs[dropCol], 18, dt);

        const landingRow = getLandingRow(dropCol, currentType, rotIdx);
        const floorY = BASE_Y + landingRow * ROW_H;
        ghostTetro.position.set(colXs[dropCol], floorY, 0);

        const activeBin = Math.min(3, Math.max(0, Math.floor(dropCol / 2)));
        binMeshes.forEach((b, i) => {
          b.scale.setScalar(i === activeBin ? 1.09 : 1.0);
        });

        dropHudTick += dt;
        if (dropHudTick >= 0.1) {
          dropHudTick = 0;
          setTimerHud({
            left: Math.max(0, (dropY - floorY) / speed),
            max: Math.max(0.5, (SPAWN_Y - floorY) / speed)
          });
        }

        if (dropY <= floorY) {
          const chosen = currentQ.choices[activeBin];
          const cells = getPieceCells(currentType, rotIdx);
          if (adminNoMathRef.current || chosen === currentQ.answer) {
            const hex = TETRO_HEX[currentType] || 0x38bdf8;
            cells.forEach(([dc, dr]) => {
              addLockedCell(Math.min(WROWS - 1, Math.max(0, landingRow + dr)), dropCol + dc, hex);
            });
            syncGridPositions();

            const lines = clearFullRows();
            if (lines > 0) {
              const lineBonus = lines >= 4 ? 120 : lines * 40;
              score += lineBonus;
              addCoins(lines * 14);
              registerRight(
                _vec3.copy(activeTetro.position),
                lines >= 4 ? `TETRIS ×4 RADER RENSADE! +${lineBonus}p!` : `RADBONUS ×${lines} RADER RENSADE! +${lineBonus}p!`
              );
            } else {
              addCoins(8);
              score += 20;
              registerRight(_vec3.copy(activeTetro.position), 'Snyggt block! Fyll hela raden för RADBONUS!');
            }
            onScoreChange(score, lives, streak);
          } else {
            cells.forEach(([dc, dr]) => {
              addLockedCell(Math.min(WROWS - 1, Math.max(0, landingRow + dr)), dropCol + dc, 0x475569);
            });
            syncGridPositions();
            registerWrong(_vec3.copy(activeTetro.position));
          }
          // Keep stack safely below spawn height so columns never jam at ceiling
          if (Array.from({ length: WCOLS }, (_, ci) => getColumnTopRow(ci)).some((tr) => tr >= WROWS - 2)) {
            for (let rem = 0; rem < 2; rem++) {
              gridRows[0].forEach((m) => {
                if (m) stackedGroup.remove(m);
              });
              gridRows.shift();
              gridRows.push(Array.from({ length: WCOLS }, () => null));
            }
            syncGridPositions();
          }
          if (!ended) respawnTetromino();
        }
      };
    }

    // =========================================================================
    // 11. BRICK BREAKER 3x3 — AUTHENTIC ARKANOID 3D
    // =========================================================================
    else if (slug === 'breaker-3x3') {
      camera.position.set(0, 16.5, 14.8);
      camera.lookAt(0, 0, -1.2);
      addGradientSkyDome(scene, {
        topColor: '#020617',
        midColor: '#0f172a',
        horizonColor: '#312e81',
        stars: true,
        nebulaColor: 'rgba(168,85,247,0.28)'
      });
      addScenicHorizonRing(scene, { theme: 'neon', innerRadius: 24, outerRadius: 68, count: 48, baseY: -2 });

      const courtTex = makeCheckerBoardTexture('#060b19', '#101b36', 14, maxAnisotropy);
      const court = new THREE.Mesh(
        new THREE.PlaneGeometry(26.0, 21.0),
        new THREE.MeshStandardMaterial({ map: courtTex, roughness: 0.65, metalness: 0.2 })
      );
      court.rotation.x = -Math.PI / 2;
      scene.add(court);

      const railMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.45, roughness: 0.2 });
      const railL = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.9, 21.0), railMat);
      railL.position.set(-12.8, 0.45, -0.3);
      const railR = railL.clone();
      railR.position.x = 12.8;
      const railTop = new THREE.Mesh(new THREE.BoxGeometry(26.2, 0.9, 0.45), railMat);
      railTop.position.set(0, 0.45, -10.6);
      scene.add(railL, railR, railTop);

      // Two Glowing Pinball Bumpers flanking the lower arena (+10p & +1 coin on bounce!)
      const bumpers = [-9.6, 9.6].map((bx) => {
        const mesh = new THREE.Mesh(
          new THREE.CylinderGeometry(0.72, 0.82, 0.7, 16),
          new THREE.MeshStandardMaterial({ color: 0xec4899, emissive: 0xdb2777, emissiveIntensity: 0.75, roughness: 0.2 })
        );
        mesh.position.set(bx, 0.35, 1.4);
        scene.add(mesh);
        return { x: bx, z: 1.4, mesh, cd: 0 };
      });

      const brkSlot = getMyRoomSlot(slug) % 4;
      let paddleWidth = 3.8;
      const vaus = buildArkanoidPaddle(paddleWidth);
      vaus.group.position.set((brkSlot - 1.5) * 2.8, 0.25, 6.4);
      scene.add(vaus.group);

      const ballMat = new THREE.MeshStandardMaterial({
        color: 0xfde047,
        emissive: 0xeab308,
        emissiveIntensity: 0.55,
        roughness: 0.2
      });
      const fireBallMat = new THREE.MeshStandardMaterial({
        color: 0xf97316,
        emissive: 0xef4444,
        emissiveIntensity: 0.75,
        roughness: 0.2
      });
      const ballGeo = new THREE.SphereGeometry(0.36, 16, 14);

      const ballScale = Math.sqrt(diff.speedMult);
      const balls: Array<{ mesh: THREE.Mesh; vx: number; vz: number; alive: boolean }> = [
        {
          mesh: new THREE.Mesh(ballGeo, ballMat),
          vx: 6.0 * ballScale,
          vz: -7.2 * ballScale,
          alive: true
        }
      ];
      balls[0].mesh.position.set(0, 0.36, 4.4);
      scene.add(balls[0].mesh);

      const fallingCapsules: Array<{ mesh: THREE.Group; type: 'L' | 'M' | 'E' | 'F'; z: number; x: number }> = [];

      let laserCannonsActive = false;
      let laserTimer = 0;
      let fireballTimer = 0;
      let stageLevel = 1;
      const laserBolts: THREE.Mesh[] = [];
      const boltGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.75, 8);
      boltGeo.rotateX(Math.PI / 2);
      const boltMat = new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: 0xdc2626,
        emissiveIntensity: 0.8
      });

      let targetPadX = (brkSlot - 1.5) * 2.2;

      const firePaddleLasers = () => {
        if (!laserCannonsActive) return;
        playSfx('shoot', mutedRef.current);
        [-paddleWidth / 2 + 0.3, paddleWidth / 2 - 0.3].forEach((lx) => {
          const bolt = new THREE.Mesh(boltGeo, boltMat);
          bolt.position.set(vaus.group.position.x + lx, 0.45, vaus.group.position.z - 0.6);
          scene.add(bolt);
          laserBolts.push(bolt);
        });
      };

      const bricks: Array<{
        mesh: THREE.Mesh;
        val: number;
        hp: number;
        kind: 'normal' | 'silver' | 'gold' | 'tnt';
        alive: boolean;
        r: number;
        c: number;
      }> = [];
      const brickPalette = ['#ef4444', '#f59e0b', '#3b82f6', '#10b981', '#a855f7'];

      const build3DBricks = () => {
        bricks.forEach((b) => {
          scene.remove(b.mesh);
          b.mesh.geometry.dispose();
          const mat = b.mesh.material as THREE.MeshStandardMaterial;
          if (mat.map) mat.map.dispose();
          mat.dispose();
        });
        bricks.length = 0;
        const cols = 9;
        const rows = 6;
        const slots: Array<{ r: number; c: number }> = [];
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            // Stage 2 Twin Towers gap in center; Stage 3 Diamond Core pattern!
            if (stageLevel % 3 === 2 && c === 4 && r > 0 && r < 5) continue;
            slots.push({ r, c });
          }
        }
        const answerSet = new Set<number>();
        while (answerSet.size < Math.min(4, slots.length)) {
          answerSet.add(Math.floor(Math.random() * slots.length));
        }
        slots.forEach(({ r, c }, idx) => {
          const isAns = answerSet.has(idx);
          let kind: 'normal' | 'silver' | 'gold' | 'tnt' = 'normal';
          if (!isAns) {
            if ((r + c) % 11 === 0) kind = 'tnt';
            else if (r === 0 && c % 2 === 0) kind = 'gold';
            else if (r === 1 && c % 2 === 1) kind = 'silver';
          }
          const hp = kind === 'gold' ? 3 : kind === 'silver' ? 2 : 1;
          const dist = currentQ.choices.find((v) => v !== currentQ.answer) ?? currentQ.answer + 3;
          const rawVal = isAns ? currentQ.answer : Math.random() < 0.5 ? dist : Math.max(2, currentQ.answer + ((idx % 5) - 2) * 3);
          const val = !isAns && rawVal === currentQ.answer ? rawVal + 2 : rawVal;

          const bg =
            kind === 'tnt'
              ? '#dc2626'
              : kind === 'gold'
                ? '#ca8a04'
                : kind === 'silver'
                  ? '#64748b'
                  : brickPalette[r % brickPalette.length];
          const label = kind === 'tnt' ? 'TNT' : String(val);

          const mesh = new THREE.Mesh(
            new THREE.BoxGeometry(2.25, 0.65, 1.0),
            new THREE.MeshStandardMaterial({
              map: makeNumberTexture(label, {
                bg,
                fg: '#ffffff',
                border: isAns ? '#facc15' : kind === 'tnt' ? '#fde047' : '#ffffff',
                fontSize: kind === 'tnt' ? 54 : undefined,
                anisotropy: maxAnisotropy
              }),
              metalness: kind === 'gold' || kind === 'silver' ? 0.55 : 0.1,
              roughness: 0.28
            })
          );
          mesh.position.set(-10.0 + c * 2.5, 0.35, -8.6 + r * 1.25);
          scene.add(mesh);
          bricks.push({ mesh, val, hp, kind, alive: true, r, c });
        });
      };
      build3DBricks();
      onQuestionSync = () => {
        if (!ended) build3DBricks();
      };

      const damageBrick = (br: (typeof bricks)[number], piercing: boolean) => {
        br.hp = piercing ? 0 : br.hp - 1;
        if (br.hp > 0) {
          br.mesh.scale.setScalar(0.92);
          const bMat = br.mesh.material as THREE.MeshStandardMaterial;
          bMat.emissive.setHex(0xffffff);
          bMat.emissiveIntensity = br.hp === 1 ? 0.35 : 0.18;
          playSfx('jump', mutedRef.current);
          spawnSparks3D(br.mesh.position, 0xe2e8f0, 8);
          return false;
        }
        br.alive = false;
        br.mesh.visible = false;

        if (br.kind === 'tnt') {
          playSfx('win', mutedRef.current);
          spawnSparks3D(br.mesh.position, 0xf97316, 26);
          score += 20;
          addCoins(5);
          setFeedback({ text: '💥 TNT-EXPLOSION! Sprängde grannklossarna (+20p & +5 Mynt)!', ok: true });
          bricks.forEach((nbr) => {
            if (nbr.alive && nbr.val !== currentQ.answer && Math.abs(nbr.r - br.r) <= 1 && Math.abs(nbr.c - br.c) <= 1) {
              nbr.alive = false;
              nbr.mesh.visible = false;
              score += 4;
            }
          });
          onScoreChange(score, lives, streak);
        }

        if (Math.random() < 0.36) {
          const types: Array<'L' | 'M' | 'E' | 'F'> = ['L', 'M', 'E', 'F'];
          const pType = types[Math.floor(Math.random() * types.length)];
          let cap: THREE.Group;
          if (pType === 'F') {
            cap = new THREE.Group();
            const orb = new THREE.Mesh(
              new THREE.SphereGeometry(0.32, 12, 10),
              new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xef4444, emissiveIntensity: 1.8 })
            );
            cap.add(orb);
          } else {
            cap = buildPowerupCapsule(pType);
          }
          cap.position.set(br.mesh.position.x, 0.35, br.mesh.position.z);
          scene.add(cap);
          fallingCapsules.push({ mesh: cap, type: pType, z: br.mesh.position.z, x: br.mesh.position.x });
        }

        if (br.val === currentQ.answer) {
          stageLevel += 1;
          registerRight(_vec3.copy(br.mesh.position), `Bana ${stageLevel - 1} krossad!`);
          if (!ended) build3DBricks();
        } else {
          playSfx('shoot', mutedRef.current);
          spawnSparks3D(br.mesh.position, 0xf59e0b, 8);
          score += 3;
          onScoreChange(score, lives, streak);
        }
        return true;
      };

      onKeyAction = (k) => {
        const l = k.toLowerCase();
        if (l === 'arrowleft' || l === 'a') targetPadX = Math.max(-10.5, targetPadX - 2.2);
        if (l === 'arrowright' || l === 'd') targetPadX = Math.min(10.5, targetPadX + 2.2);
        if (l === ' ' || l === 'arrowup' || l === 'w') firePaddleLasers();
      };

      onInteractAction = () => {
        firePaddleLasers();
      };

      onPointerMoveScene = (ev) => {
        getNDC(ev);
        targetPadX = THREE.MathUtils.clamp(_vec2.x * 11.4, -10.5, 10.5);
      };
      onPointerDownScene = (ev) => {
        onPointerMoveScene(ev);
        firePaddleLasers();
      };

      onUpdate = (dt) => {
        if (heldKeys.has('arrowleft') || heldKeys.has('a')) targetPadX = Math.max(-10.5, targetPadX - 16 * dt);
        if (heldKeys.has('arrowright') || heldKeys.has('d')) targetPadX = Math.min(10.5, targetPadX + 16 * dt);
        vaus.group.position.x = THREE.MathUtils.damp(vaus.group.position.x, targetPadX, 16, dt);
        bumpers.forEach((bp) => {
          if (bp.cd > 0) bp.cd = Math.max(0, bp.cd - dt);
          bp.mesh.scale.setScalar(bp.cd > 0 ? 1.2 : 1.0);
        });

        if (laserCannonsActive) {
          laserTimer -= dt;
          if (laserTimer <= 0) {
            laserCannonsActive = false;
            vaus.cannons.visible = false;
          }
        }
        if (fireballTimer > 0) {
          fireballTimer = Math.max(0, fireballTimer - dt);
        }

        for (let b = laserBolts.length - 1; b >= 0; b--) {
          const bolt = laserBolts[b];
          bolt.position.z -= 22 * dt;
          for (const br of bricks) {
            if (!br.alive) continue;
            if (Math.abs(bolt.position.x - br.mesh.position.x) < 1.25 && Math.abs(bolt.position.z - br.mesh.position.z) < 0.6) {
              scene.remove(bolt);
              laserBolts.splice(b, 1);
              damageBrick(br, false);
              break;
            }
          }
          if (bolt.position.z < -11.0) {
            scene.remove(bolt);
            laserBolts.splice(b, 1);
          }
        }

        for (let c = fallingCapsules.length - 1; c >= 0; c--) {
          const cap = fallingCapsules[c];
          cap.z += 4.8 * dt;
          cap.mesh.position.z = cap.z;
          cap.mesh.rotation.y += dt * 3.5;
          if (
            Math.abs(cap.z - vaus.group.position.z) < 0.65 &&
            Math.abs(cap.x - vaus.group.position.x) < paddleWidth / 2 + 0.35
          ) {
            playSfx('win', mutedRef.current);
            spawnSparks3D(vaus.group.position, 0xfacc15, 18);
            if (cap.type === 'L') {
              laserCannonsActive = true;
              laserTimer = 11.0;
              vaus.cannons.visible = true;
              setFeedback({ text: '🔴 LASER-KANONER! Skjut med Mellanslag/Klick!', ok: true });
            } else if (cap.type === 'M') {
              for (let i = 0; i < 2; i++) {
                const extraBall = new THREE.Mesh(ballGeo, fireballTimer > 0 ? fireBallMat : ballMat);
                extraBall.position.copy(balls[0].mesh.position);
                scene.add(extraBall);
                balls.push({
                  mesh: extraBall,
                  vx: (i === 0 ? 5.6 : -5.6) * ballScale,
                  vz: -6.4 * ballScale,
                  alive: true
                });
              }
              setFeedback({ text: '🔵 MULTI-BOLL! Flera bollar i spel!', ok: true });
            } else if (cap.type === 'E') {
              paddleWidth = 5.2;
              vaus.group.scale.set(1.45, 1, 1);
              setFeedback({ text: '🟢 UTÖKAD PADDEL! Extra bred fångst!', ok: true });
            } else if (cap.type === 'F') {
              fireballTimer = 8.0;
              setFeedback({ text: '🔥 ELD-BOLL! Plöjer rakt igenom pansarklossar!', ok: true });
            }
            scene.remove(cap.mesh);
            fallingCapsules.splice(c, 1);
          } else if (cap.z > 8.2) {
            scene.remove(cap.mesh);
            fallingCapsules.splice(c, 1);
          }
        }

        balls.forEach((ballObj) => {
          if (!ballObj.alive) return;
          const bm = ballObj.mesh;
          bm.material = fireballTimer > 0 ? fireBallMat : ballMat;
          bm.position.x += ballObj.vx * dt;
          bm.position.z += ballObj.vz * dt;

          if (bm.position.x < -12.1) {
            bm.position.x = -12.1;
            ballObj.vx = Math.abs(ballObj.vx);
          }
          if (bm.position.x > 12.1) {
            bm.position.x = 12.1;
            ballObj.vx = -Math.abs(ballObj.vx);
          }
          if (bm.position.z < -10.0) {
            bm.position.z = -10.0;
            ballObj.vz = Math.abs(ballObj.vz);
          }

          bumpers.forEach((bp) => {
            const dx = bm.position.x - bp.x;
            const dz = bm.position.z - bp.z;
            const d = Math.hypot(dx, dz);
            if (bp.cd <= 0 && d < 1.1) {
              bp.cd = 0.25;
              const spd = Math.hypot(ballObj.vx, ballObj.vz);
              const nx = dx / Math.max(0.01, d);
              const nz = dz / Math.max(0.01, d);
              ballObj.vx = nx * spd;
              ballObj.vz = nz * spd;
              score += 10;
              addCoins(1);
              onScoreChange(score, lives, streak);
              playSfx('jump', mutedRef.current);
              spawnSparks3D(bp.mesh.position, 0xec4899, 10);
            }
          });

          if (
            ballObj.vz > 0 &&
            bm.position.z >= 5.8 &&
            bm.position.z <= 6.8 &&
            Math.abs(bm.position.x - vaus.group.position.x) <= paddleWidth / 2 + 0.35
          ) {
            const offset = THREE.MathUtils.clamp((bm.position.x - vaus.group.position.x) / (paddleWidth / 2), -0.92, 0.92);
            const speed = Math.hypot(ballObj.vx, ballObj.vz);
            ballObj.vx = offset * speed * 0.92;
            ballObj.vz = -Math.max(5.2, Math.sqrt(Math.max(28, speed * speed - ballObj.vx * ballObj.vx)));
            playSfx('jump', mutedRef.current);
          }

          for (const br of bricks) {
            if (!br.alive) continue;
            const dx = bm.position.x - br.mesh.position.x;
            const dz = bm.position.z - br.mesh.position.z;
            if (Math.abs(dx) < 1.32 && Math.abs(dz) < 0.72) {
              if (fireballTimer <= 0) {
                if (Math.abs(dx) / 1.15 > Math.abs(dz) / 0.52) {
                  ballObj.vx = -ballObj.vx;
                } else {
                  ballObj.vz = -ballObj.vz;
                }
                if (Math.abs(ballObj.vz) < 3.2 * ballScale) {
                  ballObj.vz = (ballObj.vz >= 0 ? 1 : -1) * 3.2 * ballScale;
                }
              }
              damageBrick(br, fireballTimer > 0);
              break;
            }
          }

          if (Math.abs(ballObj.vz) < 2.8 * ballScale) {
            ballObj.vz = (ballObj.vz >= 0 ? 1 : -1) * 2.8 * ballScale;
          }

          if (bm.position.z > 8.6) {
            const aliveOthers = balls.filter((b) => b.alive && b !== ballObj);
            if (aliveOthers.length > 0) {
              scene.remove(bm);
              ballObj.alive = false;
            } else {
              paddleWidth = 3.8;
              vaus.group.scale.set(1, 1, 1);
              laserCannonsActive = false;
              vaus.cannons.visible = false;
              fireballTimer = 0;
              bm.position.set(vaus.group.position.x, 0.36, 4.4);
              ballObj.vx = 5.8 * ballScale * (Math.random() < 0.5 ? 1 : -1);
              ballObj.vz = -7.0 * ballScale;
              registerWrong(_vec3.copy(vaus.group.position), 'Miss!');
              if (!ended) build3DBricks();
            }
          }
        });
        if (!ended && !bricks.some((b) => b.alive && b.val === currentQ.answer)) {
          build3DBricks();
        }
      };

      onGameAdmin = (cmd) => {
        if (cmd === 'breaker-op' || cmd === 'abuse-breaker' || cmd.startsWith('abuse-')) {
          laserCannonsActive = true;
          laserTimer = 60;
          vaus.cannons.visible = true;
          fireballTimer = 60;
          paddleWidth = 5.6;
          vaus.group.scale.set(1.55, 1, 1);
          for (let i = 0; i < 2; i++) {
            const extraBall = new THREE.Mesh(ballGeo, fireBallMat);
            extraBall.position.copy(balls[0].mesh.position);
            scene.add(extraBall);
            balls.push({
              mesh: extraBall,
              vx: (i === 0 ? 5.6 : -5.6) * ballScale,
              vz: -6.4 * ballScale,
              alive: true
            });
          }
          if (cmd !== 'breaker-op') {
            score += 500;
            addCoins(40);
            onScoreChange(score, lives, streak);
          }
          playSfx('win', mutedRef.current);
          setFeedback({ text: '🔴 ADMIN MULTIBOLL & LASER! +500p & +40 Mynt!', ok: true });
          return { ok: true, text: '🔴 Laser, Eldboll, Multiboll & Bred Paddel aktiverade!' };
        }
        if (cmd === 'solve') {
          registerRight(_vec3.copy(vaus.group.position), '👑 Admin Bana!');
          if (!ended) build3DBricks();
          return { ok: true, text: '👑 Admin krossade banan!' };
        }
        return null;
      };
      getPlayerPose = () => ({ x: vaus.group.position.x, y: 0.4, z: vaus.group.position.z, yaw: 0 });
    } else if (isNewest3DGame(slug)) {
      const hooks = initNewestGame3D({
        slug: slug as Extract<
          MathGameSlug,
          'obby-3x3' | 'eggs-3x3' | 'pandaresort-3x3' | 'speedescape-3x3' | 'duck-3x3' | 'spoinky-3x3'
        >,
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
        getCurrentQ: () => currentQ,
        setNewQ: (nq) => {
          currentQ = nq;
          setQuestion(nq);
        },
        addRawScore: (pts) => {
          score += pts;
          onScoreChange(score, lives, streak);
        },
        healLives: (target) => {
          lives = Math.max(lives, target);
          onScoreChange(score, lives, streak);
        },
        getEnded: () => ended,
        registerRight,
        registerWrong,
        spawnSparks3D,
        updateSignMesh,
        getNDC: (ev) => {
          getNDC(ev);
          return _vec2;
        },
        getMySlot: () => getMyRoomSlot(slug),
        maxSlots: getGameMaxSlots(slug),
        getPeers: () => getRoomPeers(slug),
        sendCoopSync: (state) => sendCoopStateSync(state),
        setFeedback,
        setProximityHint,
        setMinimap,
        setArcadeHud,
        setResortHud,
        setEggsHud,
        getOrbitYaw
      });
      onUpdate = hooks.onUpdate;
      onKeyAction = hooks.onKeyAction;
      onAnswerInput = hooks.onAnswerInput;
      onInteractAction = hooks.onInteractAction;
      onShopBuy = hooks.onShopBuy;
      onPointerDownScene = hooks.onPointerDownScene;
      onGameAdmin = hooks.onGameAdmin;
      if (hooks.getPlayerPose) getPlayerPose = hooks.getPlayerPose;
      if (hooks.onQuestionSync) onQuestionSync = hooks.onQuestionSync;
    } else if (isMore3DGame(slug)) {
      const hooks = buildMoreGame({
        slug: slug as Extract<MathGameSlug, 'memory-3x3' | 'fishing-3x3' | 'tower-3x3' | 'colorjump-3x3'>,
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
        getCurrentQ: () => currentQ,
        setNewQ: (nq) => {
          currentQ = nq;
          setQuestion(nq);
        },
        addRawScore: (pts) => {
          score += pts;
          onScoreChange(score, lives, streak);
        },
        healLives: (target) => {
          lives = Math.max(lives, target);
          onScoreChange(score, lives, streak);
        },
        getEnded: () => ended,
        registerRight,
        registerWrong,
        spawnSparks3D,
        getNDC: (ev) => {
          getNDC(ev);
          return _vec2;
        },
        getMySlot: () => getMyRoomSlot(slug),
        maxSlots: getGameMaxSlots(slug),
        getPeers: () => getRoomPeers(slug),
        sendCoopSync: (state) => sendCoopStateSync(state),
        setFeedback,
        setProximityHint,
        setArcadeHud,
        setMoreHud,
        getOrbitYaw
      });
      onUpdate = hooks.onUpdate;
      onKeyAction = hooks.onKeyAction;
      onAnswerInput = hooks.onAnswerInput;
      onInteractAction = hooks.onInteractAction;
      onShopBuy = hooks.onShopBuy;
      onPointerDownScene = hooks.onPointerDownScene;
      onGameAdmin = hooks.onGameAdmin;
      getPlayerPose = hooks.getPlayerPose;
      if (hooks.onQuestionSync) onQuestionSync = hooks.onQuestionSync;
    } else if (slug === 'steal-brainrot-3x3') {
      // =========================================================================
      // 1-TO-1 STEAL A BRAINROT 3D (Red Carpet, Shields, Rival Bases, Slap Bat & Scaled Math)
      // =========================================================================
      const colliders: WorldCollider[] = [];
      const stealHero = buildRobloxAvatar();
      heroActorRef.current = stealHero;
      stealHero.group.position.set(-17, 0.25, 22);
      scene.add(stealHero.group);

      const stealWorld = buildStealBrainrotWorld(scene, stealHero, colliders, maxAnisotropy, adminNoMathRef.current);
      let heroY = 0;
      let heroVy = 0;
      let hudSyncTick = 0;

      const finishStealQuiz = (quiz: StealPendingQuiz) => {
        const msg = stealWorld.completeQuizSuccess(quiz);
        score += quiz.mathTier === 'ultra' ? 120 : quiz.mathTier === 'hard' ? 70 : quiz.mathTier === 'medium' ? 40 : 20;
        addCoins(quiz.mathTier === 'ultra' ? 12 : quiz.mathTier === 'hard' ? 8 : 4);
        onScoreChange(score, lives, streak);
        playSfx('win', mutedRef.current);
        spawnSparks3D(_vec3.copy(stealHero.group.position).setY(1.6), 0xfacc15, 20);
        setFeedback({ text: msg, ok: true });
      };

      onAnswerInput = (val) => {
        const sq = stealQuizRef.current;
        if (!sq) return;
        if (adminNoMathRef.current || val === sq.question.answer) {
          streak += 1;
          correctCount += 1;
          finishStealQuiz(sq.pending);
          setStealQuiz(null);
        } else {
          streak = 0;
          playSfx('wrong', mutedRef.current);
          setFeedback({
            text: `Fel! ${sq.question.a} × ${sq.question.b} = ${sq.question.answer}`,
            ok: false
          });
          setStealQuiz({
            pending: sq.pending,
            question: generateScaledMathQuestion(sq.pending.mathTier, 4, { avoidAnswer: sq.question.answer })
          });
        }
      };

      onInteractAction = () => {
        if (stealQuizRef.current || stealShopRef.current) return;
        const res = stealWorld.tryInteract(stealHero.group.position);
        if (!res) return;
        if (res === 'shop') {
          setStealShopOpen(true);
        } else if (res === 'locked' || res === 'deposited') {
          playSfx('win', mutedRef.current);
          spawnSparks3D(_vec3.copy(stealHero.group.position).setY(1.6), 0x22d3ee, 18);
        } else if (res === 'no-money' || res === 'no-space') {
          playSfx('wrong', mutedRef.current);
        } else {
          // Rarity-scaled multiplication challenge!
          setStealQuiz({
            pending: res,
            question: generateScaledMathQuestion(res.mathTier, 4)
          });
        }
      };

      onShopBuy = (item) => {
        if (item === 'speed' || item === 'shield' || item === 'bat' || item === 'rebirth') {
          const msg = stealWorld.buyUpgrade(item);
          setFeedback({ text: msg, ok: !msg.startsWith('Behöver') && !msg.startsWith('Rebirth kostar') });
          playSfx('win', mutedRef.current);
          setStealHud(stealWorld.getSnapshot(stealHero.group.position));
        }
      };

      onKeyAction = (k) => {
        if (k === 'Escape') {
          setStealShopOpen(false);
          setStealQuiz(null);
          return;
        }
        if (stealQuizRef.current) {
          const num = Number(k);
          const choices = stealQuizRef.current.question.choices;
          if (num >= 1 && num <= choices.length) {
            onAnswerInput(choices[num - 1]);
          }
          return;
        }
        const l = k.toLowerCase();
        if (l === 'e') onInteractAction();
        else if (l === 'f') {
          const msg = stealWorld.trySlapBat(stealHero.group.position);
          if (msg) {
            playSfx('shoot', mutedRef.current);
            setFeedback({ text: msg, ok: true });
          }
        } else if (l === 'b') {
          setStealShopOpen((v) => !v);
        } else if (l === ' ' && heroY <= 0.05) {
          heroVy = 8.4;
          playSfx('jump', mutedRef.current);
        }
      };

      onGameAdmin = (cmd, arg) => {
        if (cmd === 'game-money' || cmd === 'steal-cash') {
          const amt = arg ?? 500000;
          stealWorld.addCash(amt);
          setStealHud(stealWorld.getSnapshot(stealHero.group.position));
          playSfx('win', mutedRef.current);
          return { ok: true, text: `💸 +$${formatBigNumber(amt)} i Steal a Brainrot!` };
        }
        if (cmd === 'solve' && stealQuizRef.current) {
          finishStealQuiz(stealQuizRef.current.pending);
          setStealQuiz(null);
          return { ok: true, text: '👑 Admin löste multiplikationen!' };
        }
        if (cmd.startsWith('abuse-') || cmd === 'taco-rain' || cmd === 'crab-raid' || cmd === 'ahmad-snap') {
          const curEv = activeAbuseRef.current;
          const mut: BrainrotMutation =
            cmd === 'taco-rain' || curEv?.mutation === 'taco'
              ? 'taco'
              : cmd === 'crab-raid' || curEv?.mutation === 'crabbed'
                ? 'crabbed'
                : 'ahmad';
          const trs: BrainrotTrait[] =
            curEv?.traits && curEv.traits.length > 0
              ? (curEv.traits as BrainrotTrait[])
              : ['ahmad', 'taco', 'crab'];
          stealWorld.forceMutationAndTraits(mut, trs);
          stealWorld.spawnAhmadAbuseDrop(mut, trs);
          stealWorld.spawnAhmadAbuseDrop('ahmad', ['ahmad', 'taco', 'crab']);
          stealWorld.addCash(250000);
          setStealHud(stealWorld.getSnapshot(stealHero.group.position));
          playSfx('win', mutedRef.current);
          return { ok: true, text: `👑 AHMAD ABUSE! Special-Brainrots & [${mut.toUpperCase()}] mutationer släppta på rullbandet!` };
        }
        return null;
      };

      onUpdate = (dt, elapsed) => {
        stealWorld.update(dt, elapsed, stealHero.group.position);

        let vx = 0;
        let vz = 0;
        if (!stealShopRef.current && !stealQuizRef.current) {
          let inX = 0;
          let inZ = 0;
          if (heldKeys.has('arrowleft') || heldKeys.has('a')) inX -= 1;
          if (heldKeys.has('arrowright') || heldKeys.has('d')) inX += 1;
          if (heldKeys.has('arrowup') || heldKeys.has('w')) inZ -= 1;
          if (heldKeys.has('arrowdown') || heldKeys.has('s')) inZ += 1;

          const snapNow = stealWorld.getSnapshot(stealHero.group.position);
          const spd =
            (7.8 + snapNow.speedLevel * 2.1) *
            (snapNow.carryingName ? 0.86 : 1) *
            (adminSpeedRef.current ? 1.55 : 1);

          if (inX !== 0 || inZ !== 0) {
            const len = Math.hypot(inX, inZ);
            const yaw = getOrbitYaw();
            const cosY = Math.cos(yaw);
            const sinY = Math.sin(yaw);
            vx = ((inX * cosY + inZ * sinY) / len) * spd;
            vz = ((-inX * sinY + inZ * cosY) / len) * spd;
          }
        }

        animateThirdPersonHero(stealHero, vx, vz, dt, elapsed, 36, colliders);
        if (heroY > 0 || heroVy > 0) {
          heroVy -= 22 * dt;
          heroY = Math.max(0, heroY + heroVy * dt);
          if (heroY === 0) heroVy = 0;
          stealHero.group.position.y = 0.25 + heroY;
        }

        hudSyncTick += dt;
        if (hudSyncTick >= 0.12) {
          hudSyncTick = 0;
          const snap = stealWorld.getSnapshot(stealHero.group.position);
          setStealHud(snap);
          setProximityHint(snap.prompt ? `${snap.prompt.title} — ${snap.prompt.subtitle}` : null);
        }
      };

      getPlayerPose = () => ({
        x: stealHero.group.position.x,
        y: stealHero.group.position.y,
        z: stealHero.group.position.z,
        yaw: stealHero.group.rotation.y
      });
    }


    actionBridgeRef.current = {
      ...actionBridgeRef.current,
      key: onKeyAction,
      holdStart: (k: string) => heldKeys.add(k.toLowerCase()),
      holdEnd: (k: string) => heldKeys.delete(k.toLowerCase()),
      clearKeys: () => heldKeys.clear(),
      answer: onAnswerInput,
      interact: onInteractAction,
      shopBuy: onShopBuy
    };

    if (adminExecPropRef.current) {
      adminExecPropRef.current.current = (cmd, arg) => {
        if (ended) {
          return { ok: false, text: 'Spelet är slut! Tryck Starta om först.' };
        }
        const handled = onGameAdmin(cmd, arg);
        if (handled) return handled;

        if (cmd === 'game-money') {
          return { ok: true, text: 'Avatar-mynt krediterade!' };
        }

        if (cmd === 'solve') {
          registerRight(new THREE.Vector3(0, 1.5, 0), '👑 Admin Rätt!');
          return { ok: true, text: '👑 Mattefrågan löst direkt!' };
        }
        if (cmd === 'score') {
          const pts = Math.max(100, Math.round(arg ?? 5000));
          score += pts;
          onScoreChange(score, lives, streak);
          spawnSparks3D(new THREE.Vector3(0, 1.5, 0), 0xfacc15, 20);
          playSfx('win', mutedRef.current);
          setFeedback({ text: `👑 Admin gav +${pts.toLocaleString('sv-SE')} poäng!`, ok: true });
          return { ok: true, text: `👑 Gav +${pts.toLocaleString('sv-SE')} poäng!` };
        }
        if (cmd === 'heal') {
          const target = Math.max(lives, Math.round(arg ?? 20));
          lives = target;
          onScoreChange(score, lives, streak);
          playSfx('win', mutedRef.current);
          setFeedback({ text: `❤️ Admin satte Liv till ${lives}!`, ok: true });
          return { ok: true, text: `❤️ Satte dina liv till ${lives}!` };
        }
        if (cmd === 'win') {
          score += 10000;
          correctCount += 50;
          addCoins(500);
          onScoreChange(score, lives, streak);
          spawnSparks3D(new THREE.Vector3(0, 1.8, 0), 0x4ade80, 28);
          playSfx('win', mutedRef.current);
          setFeedback({ text: '👑 INSTANT ADMIN-VINST! +10 000p & +500 Mynt!', ok: true });
          return { ok: true, text: '👑 Instant Vinst: +10 000 poäng & +500 avatar-mynt!' };
        }
        if (cmd === 'allseeds') {
          if (isOwnerRef.current) {
            setOwnerAllSeedsStock(true);
            const allStock = GARDEN_CROPS.map(() => 9999);
            gardenSeedStockRef.current = allStock;
            setGardenSeedStock(allStock);
            return { ok: true, text: `👑 Ägar-Lager AKTIVERAT: Alla ${GARDEN_CROPS.length} frön är nu i obegränsat lager (9999 st)!` };
          }
          return { ok: false, text: 'Endast Ägaren kan göra alla frön i lager.' };
        }
        if (cmd === 'mutations') {
          if (isOwnerRef.current) {
            setOwnerForceMutations(true);
            return { ok: true, text: '👑 Ägar-Mutationer AKTIVERAT: 100% Kosmisk/Regnbågs-mutation tvingas nu i alla spel!' };
          }
          return { ok: false, text: 'Endast Ägaren kan tvinga 100% mutationer.' };
        }
        if (cmd.startsWith('server:') || cmd === 'server') {
          const rawCode = cmd.includes(':') ? cmd.split(':')[1] : String(arg || '');
          if (rawCode) {
            const clean = setServerCode(rawCode);
            return { ok: true, text: `🌐 Bytte till serverkod: ${clean}` };
          }
        }
        return { ok: false, text: `Kommandot "${cmd}" gäller inte för just det här spelet.` };
      };
    }

    const useRobloxCam = isWalkableMapGame(slug) || slug === 'memory-3x3';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (ended) return;
      if (unlockAdminAudio()) setAudioUnlocked(true);
      if (rebirthConfirmRef.current) {
        if (e.key === 'Escape') setRebirthConfirm(null);
        return;
      }
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
        if (e.key === 'Escape') onKeyAction('Escape');
        return;
      }
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) {
        e.preventDefault();
      }
      heldKeys.add(e.key.toLowerCase());
      onKeyAction(e.key);
    };
    const handleKeyUp = (e: KeyboardEvent) => heldKeys.delete(e.key.toLowerCase());
    const handleWindowBlur = () => {
      heldKeys.clear();
      orbitState.dragging = false;
    };
    const handleVisibilityChange = () => {
      if (document.hidden) {
        heldKeys.clear();
        orbitState.dragging = false;
      }
    };

    const handleDomPointerDown = (ev: PointerEvent) => {
      if (unlockAdminAudio()) setAudioUnlocked(true);
      if (!useRobloxCam) {
        onPointerDownScene(ev);
        return;
      }
      orbitState.dragging = true;
      orbitState.rightDrag = ev.button === 2 || ev.button === 1;
      orbitState.moved = false;
      orbitState.startX = ev.clientX;
      orbitState.startY = ev.clientY;
      orbitState.lastX = ev.clientX;
      orbitState.lastY = ev.clientY;
    };
    const handleWindowPointerMove = (ev: PointerEvent) => {
      if (!useRobloxCam || !orbitState.dragging) return;
      const dx = ev.clientX - orbitState.lastX;
      const dy = ev.clientY - orbitState.lastY;
      orbitState.lastX = ev.clientX;
      orbitState.lastY = ev.clientY;
      if (!orbitState.moved && Math.hypot(ev.clientX - orbitState.startX, ev.clientY - orbitState.startY) > 6) {
        orbitState.moved = true;
      }
      if (orbitState.moved || orbitState.rightDrag) {
        const sens = cameraSensitivityRef.current;
        orbitState.yaw -= dx * 0.0085 * sens;
        orbitState.pitch = THREE.MathUtils.clamp(orbitState.pitch + dy * 0.0065 * sens, 0.08, 1.22);
      }
    };
    const handleWindowPointerUp = (ev: PointerEvent) => {
      if (!useRobloxCam || !orbitState.dragging) return;
      const wasClick = !orbitState.moved && ev.button === 0;
      orbitState.dragging = false;
      if (wasClick && !anyModalOpenRef.current) {
        onPointerDownScene(ev);
      }
    };
    const handleWheelZoom = (ev: WheelEvent) => {
      if (!useRobloxCam) return;
      ev.preventDefault();
      orbitState.dist = THREE.MathUtils.clamp(orbitState.dist + ev.deltaY * 0.012, 5.2, 24);
    };
    const handleContextMenu = (ev: MouseEvent) => {
      if (useRobloxCam) ev.preventDefault();
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleWindowBlur);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    renderer.domElement.addEventListener('pointerdown', handleDomPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMoveScene);
    if (useRobloxCam) {
      window.addEventListener('pointermove', handleWindowPointerMove);
      window.addEventListener('pointerup', handleWindowPointerUp);
      renderer.domElement.addEventListener('wheel', handleWheelZoom, { passive: false });
      renderer.domElement.addEventListener('contextmenu', handleContextMenu);
    }

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // === MAIN RENDER LOOP (with Software WebGL pacing) ===
    const clock = new THREE.Clock();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const abuseGlowLight = new THREE.PointLight(0xfacc15, 0, 58);
    abuseGlowLight.position.set(0, 12, 0);
    scene.add(abuseGlowLight);

    const discoLightL = new THREE.PointLight(0xec4899, 0, 46);
    discoLightL.position.set(-10, 9, -6);
    scene.add(discoLightL);

    const discoLightR = new THREE.PointLight(0x22d3ee, 0, 46);
    discoLightR.position.set(10, 9, 6);
    scene.add(discoLightR);

    // Global Holiday Snow & Pine Tree + Admin Abuse 3D Pools (Falling Tacos, Dancing Crabs, Snap Shockwave!)
    const holidayAtmos = createHolidayAtmosphere3D(scene, {
      isSoftwareGl,
      treePos: isWalkableMapGame(slug) ? [22, 0, -18] : undefined,
      snowRadius: 42
    });

    const tacoPool: Array<{ mesh: THREE.Group; vx: number; vy: number; rot: number }> = [];
    const crabPool: Array<{ mesh: THREE.Group; baseX: number; baseZ: number; phase: number }> = [];
    for (let i = 0; i < (isSoftwareGl ? 6 : 14); i++) {
      const t = buildAbuseTacoMesh(1.1);
      t.visible = false;
      t.position.set((Math.random() - 0.5) * 32, 8 + Math.random() * 14, (Math.random() - 0.5) * 32);
      scene.add(t);
      tacoPool.push({ mesh: t, vx: (Math.random() - 0.5) * 2.5, vy: 5 + Math.random() * 4, rot: 2 + Math.random() * 3 });
    }
    for (let i = 0; i < (isSoftwareGl ? 4 : 9); i++) {
      const c = buildAbuseCrabMesh(1.15);
      c.visible = false;
      const bx = (Math.random() - 0.5) * 24;
      const bz = (Math.random() - 0.5) * 24;
      c.position.set(bx, 0.25, bz);
      scene.add(c);
      crabPool.push({ mesh: c, baseX: bx, baseZ: bz, phase: i * 0.9 });
    }
    const snapRing = buildShockwaveRingMesh();
    snapRing.visible = false;
    scene.add(snapRing);
    let snapRingTimer = 0;
    let shakeTimer = 0;

    let poseAccum = 0;
    let abuseSparkTick = 0;
    let orbitCamInit = false;
    const _orbitCamPos = new THREE.Vector3();

    function tick() {
      if (disposed) return;
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.elapsedTime;

      const curAbuse = activeAbuseRef.current;
      const abuseMatchesGame = Boolean(
        curAbuse && (!curAbuse.targetSlug || curAbuse.targetSlug === 'global' || curAbuse.targetSlug === slug)
      );

      let showTacos = false;
      let showCrabs = false;
      let showBlizzard = false;
      let doDisco = false;

      if (curAbuse && abuseMatchesGame) {
        if (curAbuse.id !== lastAbuseIdRef.current) {
          lastAbuseIdRef.current = curAbuse.id;
          const cmdToRun = curAbuse.gameCmd || `abuse-${slug.replace('-3x3', '')}`;
          adminExecPropRef.current?.current?.(cmdToRun);
          if (curAbuse.eventId === 'lucky-shower' || curAbuse.eventId === 'ahmad-snap') {
            addCoins(25);
          }
          if (curAbuse.song && curAbuse.song !== 'none') {
            startAdminSong(curAbuse.song as AdminSongId, mutedRef.current);
            setActiveAbuseSong(curAbuse.song as AdminSongId);
          } else if (curAbuse.eventId === 'taco-rain') {
            startAdminSong('tacos', mutedRef.current);
            setActiveAbuseSong('tacos');
          } else if (curAbuse.eventId === 'crab-raid') {
            startAdminSong('crab', mutedRef.current);
            setActiveAbuseSong('crab');
          } else if (curAbuse.eventId === 'ahmad-snap') {
            startAdminSong('all', mutedRef.current);
            setActiveAbuseSong('all');
          } else if (curAbuse.eventId === 'disco-party') {
            startAdminSong('disco', mutedRef.current);
            setActiveAbuseSong('disco');
          }

          const basePose = getPlayerPose();
          if (curAbuse.eventId === 'ahmad-snap' || curAbuse.snapActivated) {
            playSnapSound(mutedRef.current);
            if (heroActorRef.current) triggerHeroSnap(heroActorRef.current);
            snapRing.visible = true;
            snapRing.position.set(basePose.x, basePose.y + 0.5, basePose.z);
            snapRing.scale.setScalar(0.5);
            snapRingTimer = 1.4;
            shakeTimer = 1.6;
            setSnapBanner(true);
            window.setTimeout(() => setSnapBanner(false), 2600);
          } else if (curAbuse.eventId === 'super-chaos' || curAbuse.eventId === 'crab-raid') {
            shakeTimer = 0.85;
          }

          spawnSparks3D(_vec3.set(basePose.x, basePose.y + 3, basePose.z), 0xfacc15, 28);
          spawnSparks3D(_vec3.set(basePose.x, basePose.y + 3.5, basePose.z), 0xc084fc, 22);
          playSfx('win', mutedRef.current);
        }

        const evId = curAbuse.eventId;
        showTacos = evId === 'taco-rain' || evId === 'ahmad-snap';
        showCrabs = evId === 'crab-raid' || evId === 'ahmad-snap';
        showBlizzard = evId === 'winter-blizzard' || evId === 'ahmad-snap';
        doDisco = evId === 'disco-party' || evId === 'super-chaos' || evId === 'ahmad-snap' || evId === 'game-special' || evId === 'cosmic-rain' || evId === 'lucky-shower';

        const basePoseForLight = getPlayerPose();
        abuseGlowLight.intensity = doDisco ? 4.4 : 3.2;
        abuseGlowLight.position.set(basePoseForLight.x, basePoseForLight.y + 11, basePoseForLight.z);
        discoLightL.intensity = 3.6;
        discoLightR.intensity = 3.6;
        discoLightL.position.set(
          basePoseForLight.x + Math.cos(elapsed * 2.4) * 11,
          basePoseForLight.y + 8,
          basePoseForLight.z + Math.sin(elapsed * 2.4) * 11
        );
        discoLightR.position.set(
          basePoseForLight.x + Math.cos(elapsed * 2.4 + Math.PI) * 11,
          basePoseForLight.y + 8,
          basePoseForLight.z + Math.sin(elapsed * 2.4 + Math.PI) * 11
        );
        discoLightL.color.setHSL((elapsed * 1.1) % 1, 0.98, 0.56);
        discoLightR.color.setHSL((elapsed * 1.1 + 0.5) % 1, 0.98, 0.56);

        if (evId === 'cosmic-rain') {
          abuseGlowLight.color.setHex(0xa855f7);
        } else if (evId === 'lucky-shower' || evId === 'taco-rain') {
          abuseGlowLight.color.setHex(0xfacc15);
        } else if (evId === 'crab-raid') {
          abuseGlowLight.color.setHex(0xef4444);
        } else if (evId === 'winter-blizzard') {
          abuseGlowLight.color.setHex(0x38bdf8);
        } else {
          abuseGlowLight.color.setHSL((elapsed * 1.6) % 1, 0.95, 0.58);
        }
        abuseSparkTick += dt;
        if (abuseSparkTick >= 0.34) {
          abuseSparkTick = 0;
          const fxCol =
            evId === 'cosmic-rain'
              ? 0xa855f7
              : evId === 'lucky-shower' || evId === 'taco-rain'
                ? 0xfacc15
                : evId === 'crab-raid'
                  ? 0xef4444
                  : Math.random() > 0.5
                    ? 0xec4899
                    : 0x22d3ee;
          spawnSparks3D(
            _vec3.set(
              basePoseForLight.x + (Math.random() - 0.5) * 12,
              basePoseForLight.y + 4.8,
              basePoseForLight.z + (Math.random() - 0.5) * 12
            ),
            fxCol,
            10
          );
        }
      } else {
        abuseGlowLight.intensity = 0;
        discoLightL.intensity = 0;
        discoLightR.intensity = 0;
      }

      // Animate Admin Abuse 3D Pools & Snap Shockwave Ring
      const poseForFx = getPlayerPose();
      for (const t of tacoPool) {
        t.mesh.visible = showTacos;
        if (showTacos) {
          t.mesh.position.y -= t.vy * dt;
          t.mesh.position.x += t.vx * dt;
          t.mesh.rotation.y += t.rot * dt;
          t.mesh.rotation.x += dt * 1.5;
          if (t.mesh.position.y < 0.2) {
            t.mesh.position.set(
              poseForFx.x + (Math.random() - 0.5) * 28,
              14 + Math.random() * 8,
              poseForFx.z + (Math.random() - 0.5) * 28
            );
          }
        }
      }
      for (const c of crabPool) {
        c.mesh.visible = showCrabs;
        if (showCrabs) {
          c.mesh.position.x = poseForFx.x * 0.4 + c.baseX + Math.sin(elapsed * 4 + c.phase) * 2.5;
          c.mesh.position.z = poseForFx.z * 0.4 + c.baseZ;
          c.mesh.position.y = 0.25 + Math.abs(Math.sin(elapsed * 8 + c.phase)) * 0.35;
          c.mesh.rotation.y = Math.sin(elapsed * 3 + c.phase) * 0.4;
        }
      }
      if (snapRingTimer > 0) {
        snapRingTimer = Math.max(0, snapRingTimer - dt);
        const prog = 1 - snapRingTimer / 1.4;
        snapRing.scale.setScalar(0.6 + prog * 28);
        (snapRing.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - prog);
        if (snapRingTimer <= 0) snapRing.visible = false;
      }

      holidayAtmos.setBlizzardBoost(showBlizzard);
      holidayAtmos.update(dt, elapsed, _vec3.set(poseForFx.x, poseForFx.y, poseForFx.z));

      if (!ended) {
        onUpdate(dt, elapsed);
      }

      if (useRobloxCam && !(slug === 'pacman-3x3' && pacOverheadRef.current)) {
        const pose = getPlayerPose();
        const cosP = Math.cos(orbitState.pitch);
        const sinP = Math.sin(orbitState.pitch);
        _camTarget.set(
          pose.x + Math.sin(orbitState.yaw) * cosP * orbitState.dist,
          Math.max(pose.y + 0.9, pose.y + 1.45 + sinP * orbitState.dist),
          pose.z + Math.cos(orbitState.yaw) * cosP * orbitState.dist
        );
        _lookTarget.set(pose.x, pose.y + 1.35, pose.z);
        if (!orbitCamInit) {
          _orbitCamPos.copy(_camTarget);
          _smoothLook.copy(_lookTarget);
          orbitCamInit = true;
        } else {
          _orbitCamPos.lerp(_camTarget, 1 - Math.exp(-13 * dt));
          _smoothLook.lerp(_lookTarget, 1 - Math.exp(-15 * dt));
        }
        camera.position.copy(_orbitCamPos);
        camera.lookAt(_smoothLook);
      }

      // Dramatic Camera Shake & Disco Beat Bounce on Admin Abuse & The Ahmad Snap!
      if (shakeTimer > 0) {
        shakeTimer = Math.max(0, shakeTimer - dt);
        const amp = Math.min(0.45, shakeTimer * 0.36);
        camera.position.x += Math.sin(elapsed * 52) * amp;
        camera.position.y += Math.cos(elapsed * 47) * amp * 0.7;
      } else if (curAbuse && abuseMatchesGame && doDisco) {
        const beat = Math.pow(Math.abs(Math.sin(elapsed * 8.2)), 4);
        camera.position.y += beat * 0.08;
        camera.position.x += Math.sin(elapsed * 16.4) * 0.04;
      }

      if (isMultiplayerRoom) {
        poseAccum += dt;
        if (poseAccum >= 0.055) {
          poseAccum = 0;
          const pose = getPlayerPose();
          sendPlayerPose(slug, pose.x, pose.y, pose.z, pose.yaw);
        }
        remoteTracker.syncPeers(getRoomPeers(slug), dt);
      }

      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.vy -= 14 * dt;
        s.mesh.position.x += s.vx * dt;
        s.mesh.position.y += s.vy * dt;
        s.mesh.position.z += s.vz * dt;
        s.mesh.rotation.x += dt * 6;
        s.mesh.rotation.y += dt * 6;
        s.life -= dt;
        s.mesh.scale.setScalar(Math.max(0.01, s.life * 1.6));
        if (s.life <= 0) {
          scene.remove(s.mesh);
          sparks.splice(i, 1);
        }
      }

      ctx3d.renderFrame();

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    if (isSoftwareGl) {
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      remoteTracker.disposeAll();
      if (isMultiplayerRoom) {
        leaveGameRoom(slug);
      }
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleWindowBlur);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      renderer.domElement.removeEventListener('pointerdown', handleDomPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMoveScene);
      if (useRobloxCam) {
        window.removeEventListener('pointermove', handleWindowPointerMove);
        window.removeEventListener('pointerup', handleWindowPointerUp);
        renderer.domElement.removeEventListener('wheel', handleWheelZoom);
        renderer.domElement.removeEventListener('contextmenu', handleContextMenu);
      }
      renderer.domElement.removeEventListener('webglcontextlost', onLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onRestored);
      sparkGeo.dispose();
      sparkMatCache.forEach((m) => m.dispose());
      sparkMatCache.clear();
      holidayAtmos.dispose();
      stopAdminSong();
      if (adminExecPropRef.current) {
        adminExecPropRef.current.current = null;
      }
      ctx3d.dispose();
    };
  }, [slug, difficulty, resetSignal, choiceCount]);

  const sendVirtualKey = useCallback((k: string) => {
    actionBridgeRef.current.key(k);
  }, []);
  const holdStart = useCallback((k: string) => actionBridgeRef.current.holdStart(k), []);
  const holdEnd = useCallback((k: string) => actionBridgeRef.current.holdEnd(k), []);
  const sendAnswer = useCallback((val: number) => {
    actionBridgeRef.current.answer(val);
  }, []);
  const sendInteract = useCallback(() => {
    actionBridgeRef.current.interact();
  }, []);
  const sendShopBuy = useCallback((item: string) => {
    actionBridgeRef.current.shopBuy(item);
  }, []);

  // 3x3 Garden Menu & Action-Gated Multiplication Helpers
  const startGardenMath = useCallback(
    (title: string, subtitle: string, action: GardenMathChallenge['action']) => {
      if (adminNoMathRef.current) {
        actionBridgeRef.current.gardenCompleteMath(action);
        setGardenMath(null);
        if (
          action.kind === 'plant' ||
          action.kind === 'water' ||
          action.kind === 'harvest' ||
          action.kind === 'sell-market'
        ) {
          setGardenMenu(null);
        }
        return;
      }
      setGardenInputVal('');
      setGardenMath({
        title,
        subtitle,
        question: generateMathQuestion(tablesRef.current, 4),
        action
      });
    },
    []
  );

  const submitGardenMathAnswer = useCallback(
    (chosenVal: number) => {
      const challenge = gardenMathRef.current;
      if (!challenge) return;
      if (chosenVal === challenge.question.answer) {
        actionBridgeRef.current.gardenCompleteMath(challenge.action);
        setGardenMath(null);
        if (
          challenge.action.kind === 'plant' ||
          challenge.action.kind === 'water' ||
          challenge.action.kind === 'harvest' ||
          challenge.action.kind === 'sell-market'
        ) {
          setGardenMenu(null);
        }
      } else {
        actionBridgeRef.current.gardenWrongMath(
          `Fel! ${challenge.question.a} × ${challenge.question.b} = ${challenge.question.answer} — Försök igen!`
        );
        setGardenMath({
          ...challenge,
          question: generateMathQuestion(tablesRef.current, 4)
        });
      }
      setGardenInputVal('');
    },
    []
  );

  const buyGardenSeedItem = useCallback(
    (cropIdx: number, qty: number) => {
      const crop = GARDEN_CROPS[cropIdx];
      if (!crop) return;
      const inStock = ownerAllSeedsRef.current ? 9999 : (gardenSeedStockRef.current[cropIdx] ?? 0);
      if (!ownerAllSeedsRef.current && cropIdx > 1 && inStock < qty) {
        setFeedback({
          text: inStock <= 0
            ? `Slutsåld just nu! Fröbutiken fylls på om ${gardenRestockSecRef.current}s!`
            : `Bara ${inStock} st ${crop.name} kvar i lager tills påfyllning!`,
          ok: false
        });
        return;
      }
      const isInf = gardenSaveRef.current.infiniteUnlocked || gardenSaveRef.current.gold >= INFINITE_WEALTH_THRESHOLD;
      const total = isInf ? 0 : crop.seedPrice * qty;
      if (gardenSaveRef.current.gold < total) {
        setFeedback({
          text: `Behöver ${formatBigNumber(total)} Trädgårdsguld för ${qty}× ${crop.name}! Sälj skörd på Marknaden.`,
          ok: false
        });
        return;
      }
      if (cropIdx > 1 && !ownerAllSeedsRef.current) {
        const nextStock = [...gardenSeedStockRef.current];
        nextStock[cropIdx] = Math.max(0, (nextStock[cropIdx] ?? 0) - qty);
        gardenSeedStockRef.current = nextStock;
        setGardenSeedStock(nextStock);
      }
      updateGardenSave((prev) => {
        const nextSeeds = [...prev.seeds];
        nextSeeds[cropIdx] = (nextSeeds[cropIdx] ?? 0) + qty;
        return { ...prev, gold: prev.gold - total, seeds: nextSeeds };
      });
      playSfx('correct', mutedRef.current);
      setFeedback({
        text: isInf
          ? `Köpte ${qty}× ${crop.name}-frö GRATIS (∞)!`
          : `Köpte ${qty}× ${crop.name}-frö för ${formatBigNumber(total)} Trädgårdsguld!`,
        ok: true
      });
    },
    [updateGardenSave]
  );

  const buyGardenPetItem = useCallback(
    (def: GardenPetDef) => {
      const isInf = gardenSaveRef.current.infiniteUnlocked || gardenSaveRef.current.gold >= INFINITE_WEALTH_THRESHOLD;
      const cost = isInf ? 0 : def.price;
      if (gardenSaveRef.current.gold < cost) {
        setFeedback({
          text: `Behöver ${formatBigNumber(cost)} Trädgårdsguld för ${def.name}! Odla & sälj skördar först.`,
          ok: false
        });
        return;
      }
      updateGardenSave((prev) => ({
        ...prev,
        gold: prev.gold - cost,
        pets: [...prev.pets, def.kind]
      }));
      actionBridgeRef.current.gardenSpawnPet(def.kind);
      playSfx('win', mutedRef.current);
      setFeedback({ text: `${def.emoji} ${def.name} köpt! Börjar genast arbeta i din trädgård!`, ok: true });
    },
    [updateGardenSave]
  );

  const buyGardenCarpenterItem = useCallback(
    (up: GardenCarpenterDef) => {
      if (gardenSaveRef.current.upgrades[up.id]) {
        setFeedback({ text: `Du äger redan ${up.name}!`, ok: true });
        return;
      }
      const isInf = gardenSaveRef.current.infiniteUnlocked || gardenSaveRef.current.gold >= INFINITE_WEALTH_THRESHOLD;
      const cost = isInf ? 0 : up.price;
      if (gardenSaveRef.current.gold < cost) {
        setFeedback({ text: `Behöver ${formatBigNumber(cost)} Trädgårdsguld för ${up.name}!`, ok: false });
        return;
      }
      updateGardenSave((prev) => ({
        ...prev,
        gold: prev.gold - cost,
        upgrades: { ...prev.upgrades, [up.id]: true }
      }));
      actionBridgeRef.current.gardenUnlockUpgrade(up.id);
      playSfx('win', mutedRef.current);
      setFeedback({ text: `${up.name} köpt & aktiverad!`, ok: true });
    },
    [updateGardenSave]
  );

  const walkable = isWalkableMapGame(slug);
  const gardenTotalSeeds = gardenSave.seeds.reduce((a, b) => a + b, 0);
  const gardenTotalBasket = gardenSave.basket.reduce((a, b) => a + b, 0);
  const gardenCowCount = gardenSave.pets.filter((p) => p === 'cow').length;
  const gardenBeeCount = gardenSave.pets.filter((p) => p === 'bee').length;
  const gardenRabbitCount = gardenSave.pets.filter((p) => p === 'rabbit').length;
  const gardenUnicornCount = gardenSave.pets.filter((p) => p === 'unicorn').length;
  const gardenTurtleCount = gardenSave.pets.filter((p) => p === 'cosmicturtle').length;
  const gardenSellMult =
    (1 +
      gardenCowCount * 0.4 +
      gardenBeeCount * 0.5 +
      gardenRabbitCount * 0.25 +
      gardenUnicornCount * 1.0 +
      gardenTurtleCount * 2.0) *
    diffRef.current.coinMult;
  const gardenBasketFallbackBase = gardenSave.basket.reduce(
    (sum, cnt, idx) => sum + cnt * (GARDEN_CROPS[idx]?.sellPrice ?? 16),
    0
  );
  const gardenBasketBaseVal = Math.max(gardenSave.basketValue, gardenBasketFallbackBase);
  const gardenBasketGold = Math.round(gardenBasketBaseVal * gardenSellMult);

  return (
    <div className={isFullscreen ? 'flex-1 flex flex-col min-h-0 h-full gap-2' : 'space-y-3'}>
      {/* 3D WebGL Viewport with Semantic DOM HUD Overlay (no backdrop-blur over WebGL) */}
      <div
        className={`relative w-full rounded-xl overflow-hidden border-2 border-[#b6dff7] bg-[#0f172a] select-none ${
          isFullscreen ? 'flex-1 min-h-[260px]' : 'h-[480px]'
        }`}
      >
        <div ref={mountRef} className="w-full h-full cursor-pointer" />

        {(godMode || speedBoost || noMathMode) && (
          <div className="pointer-events-none absolute bottom-3 right-3 z-10 flex items-center gap-1.5">
            {noMathMode && (
              <span className="px-2 py-0.5 rounded bg-[#78350f]/95 border border-[#fbbf24] text-[#fef08a] text-[10px] font-black shadow">
                🚫 FRI FRÅN MULTIPLIKATION
              </span>
            )}
            {godMode && (
              <span className="px-2 py-0.5 rounded bg-[#14532d]/90 border border-[#4ade80] text-[#bbf7d0] text-[10px] font-black shadow">
                🛡️ GOD MODE
              </span>
            )}
            {speedBoost && (
              <span className="px-2 py-0.5 rounded bg-[#083344]/90 border border-[#22d3ee] text-[#a5f3fc] text-[10px] font-black shadow">
                ⚡ SUPERFART
              </span>
            )}
          </div>
        )}

        {/* Screen Disco Lights, Laser Sweeps & Glowing Party Frame during Admin Abuse */}
        {activeAbuse && (!activeAbuse.targetSlug || activeAbuse.targetSlug === 'global' || activeAbuse.targetSlug === slug) && (
          <div className="pointer-events-none fixed inset-0 z-20 overflow-hidden">
            {/* Neon pulsing border glow */}
            <div className="absolute inset-0 border-[4px] border-[#ec4899]/80 shadow-[inset_0_0_55px_rgba(236,72,153,0.45),inset_0_0_95px_rgba(56,189,248,0.35)] disco-color-cycle" />
            {/* Left sweeping spotlight beam */}
            <div
              className="disco-beam-left absolute -top-24 -left-16 w-[48vw] h-[145vh]"
              style={{
                background:
                  'conic-gradient(from 135deg at 10% 0%, transparent 0deg, rgba(236,72,153,0.34) 18deg, rgba(250,204,21,0.28) 32deg, transparent 52deg)'
              }}
            />
            {/* Right sweeping spotlight beam */}
            <div
              className="disco-beam-right absolute -top-24 -right-16 w-[48vw] h-[145vh]"
              style={{
                background:
                  'conic-gradient(from 205deg at 90% 0%, transparent 0deg, rgba(56,189,248,0.36) 18deg, rgba(168,85,247,0.3) 34deg, transparent 54deg)'
              }}
            />
            {/* Ambient corner glow orbs */}
            <div
              className="disco-color-cycle absolute -bottom-24 -left-24 w-72 h-72 rounded-full opacity-45"
              style={{ background: 'radial-gradient(circle, rgba(250,204,21,0.55), transparent 70%)' }}
            />
            <div
              className="disco-color-cycle absolute -bottom-24 -right-24 w-72 h-72 rounded-full opacity-45"
              style={{ background: 'radial-gradient(circle, rgba(168,85,247,0.55), transparent 70%)' }}
            />
          </div>
        )}

        {/* Active Owner Admin Abuse Live Spectacle Banner */}
        {activeAbuse && (!activeAbuse.targetSlug || activeAbuse.targetSlug === 'global' || activeAbuse.targetSlug === slug) && (
          <div className="pointer-events-auto absolute bottom-12 left-1/2 -translate-x-1/2 z-30 px-4 py-1.5 rounded-xl bg-gradient-to-r from-[#7e22ce]/95 via-[#db2777]/95 to-[#f59e0b]/95 border-2 border-[#fde047] shadow-2xl text-center flex flex-wrap items-center justify-center gap-2.5 max-w-[92%]">
            <div>
              <div className="text-[11px] font-black text-[#fef08a] tracking-wide">
                👑 OWNER ADMIN ABUSE · {activeAbuse.label}
              </div>
              <div className="text-[10px] font-bold text-white/95">
                Startad av 👑 {activeAbuse.fromUsername} · Disco &amp; Musik Live!
              </div>
            </div>
            {(!audioUnlocked || activeAbuseSong === 'none' || muted) && (
              <button
                type="button"
                onClick={() => {
                  unlockAdminAudio();
                  setAudioUnlocked(true);
                  const chosenSong: AdminSongId =
                    (activeAbuse.song && activeAbuse.song !== 'none'
                      ? (activeAbuse.song as AdminSongId)
                      : activeAbuse.eventId === 'taco-rain'
                        ? 'tacos'
                        : activeAbuse.eventId === 'crab-raid'
                          ? 'crab'
                          : activeAbuse.eventId === 'ahmad-snap'
                            ? 'all'
                            : 'disco');
                  startAdminSong(chosenSong, false);
                  setActiveAbuseSong(chosenSong);
                }}
                className="px-2.5 py-1 rounded-lg bg-[#facc15] hover:bg-[#fde047] text-[#0f172a] text-[10px] font-black cursor-pointer shadow whitespace-nowrap"
              >
                🔊 Spela Musik
              </button>
            )}
          </div>
        )}

        {/* Co-op Assigned Slot & Capacity Pill (only for multiplayer games) */}
        {slug !== 'garden-3x3' && roomMaxSlots > 1 && (
          <div className="pointer-events-none absolute bottom-3 left-3 z-10 px-2.5 py-1 rounded-lg bg-[#0f172a]/90 border border-[#38bdf8]/60 text-[#e0f2fe] text-[10px] font-black shadow">
            {`👥 Plats #${(myRoomSlot % roomMaxSlots) + 1} / ${roomMaxSlots}`}
          </div>
        )}

        {/* 3x3 Garden Dedicated In-Game Currency, Weather, 4-Garden Co-op & Inventory HUD */}
        {slug === 'garden-3x3' && (
          <div className="absolute top-3 left-3 z-10 flex flex-col gap-1.5 bg-[#0f172a]/90 border-2 border-[#86efac] rounded-xl px-3 py-2 text-white shadow-lg max-w-[260px]">
            <div className="flex items-center justify-between gap-2 text-xs font-black text-[#fde047]">
              <span>
                🪙 {formatMoneyDisplay(gardenSave.gold, gardenSave.infiniteUnlocked)}
                {(gardenSave.rebirths ?? 0) > 0 ? ` · R${gardenSave.rebirths ?? 0}` : ''}
              </span>
              <span className="px-1.5 py-0.5 rounded bg-[#1e293b] border border-[#60a5fa] text-[10px] font-black text-[#e0f2fe]">
                {gardenWeather.label}
              </span>
            </div>
            <div className="text-[10px] font-bold text-[#bae6fd] leading-tight">
              {gardenWeather.desc}
            </div>
            <div className="flex flex-wrap gap-2 text-[11px] font-bold text-white/90">
              <span>🌱 Frön: {gardenTotalSeeds}</span>
              <span>🧺 Korg: {gardenTotalBasket} ({formatBigNumber(gardenBasketGold)}🪙)</span>
              <span>🐾 Djur: {gardenSave.pets.length}</span>
            </div>

            {/* 4-Garden Co-op Slots */}
            <div className="grid grid-cols-2 gap-1 pt-0.5">
              {[0, 1, 2, 3].map((slotIdx) => {
                const isMine = slotIdx === gardenSlot;
                const occ = isMine ? null : gardenPeers.find((p) => p.slot === slotIdx);
                const borderCols = ['#22c55e', '#38bdf8', '#facc15', '#c084fc'];
                return (
                  <div
                    key={slotIdx}
                    className={`px-1.5 py-0.5 rounded text-[9px] font-black truncate border ${
                      isMine
                        ? 'bg-[#14532d] text-[#bbf7d0]'
                        : occ
                          ? 'bg-[#1e3a8a]/80 text-[#e0f2fe]'
                          : 'bg-[#1e293b]/70 text-[#94a3b8]'
                    }`}
                    style={{ borderColor: borderCols[slotIdx] }}
                    title={
                      isMine
                        ? `Trädgård ${slotIdx + 1}: Din`
                        : occ
                          ? `Trädgård ${slotIdx + 1}: ${occ.username}`
                          : `Trädgård ${slotIdx + 1}: Ledig`
                    }
                  >
                    T{slotIdx + 1}: {isMine ? 'Du' : occ ? occ.username : 'Ledig'}
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap gap-1 pt-0.5">
              <button
                type="button"
                onClick={() => actionBridgeRef.current.gardenTeleportHome()}
                className="px-2 py-0.5 rounded bg-[#22c55e] hover:bg-[#16a34a] text-[#052e16] text-[10px] font-black cursor-pointer"
              >
                🏡 Min Trädgård (#{gardenSlot + 1})
              </button>
              {gardenTotalBasket > 0 && (
                <span className="px-2 py-0.5 rounded bg-[#dc2626] text-[10px] font-black text-white">
                  Sälj på MARKNADEN!
                </span>
              )}
              {(gardenCowCount > 0 ||
                gardenBeeCount > 0 ||
                gardenRabbitCount > 0 ||
                gardenUnicornCount > 0 ||
                gardenTurtleCount > 0) && (
                <span className="px-2 py-0.5 rounded bg-[#15803d] text-[10px] font-black text-white">
                  Marknad: +
                  {Math.round(
                    gardenCowCount * 40 +
                      gardenBeeCount * 50 +
                      gardenRabbitCount * 25 +
                      gardenUnicornCount * 100 +
                      gardenTurtleCount * 200
                  )}
                  %
                </span>
              )}
            </div>
          </div>
        )}

        {/* Tsunami 3x3 (Escape Tsunami for Brainrots) Live HUD */}
        {slug === 'tsunami-3x3' && tsunamiHud && (
          <div className="pointer-events-none absolute top-3 left-3 z-10 flex flex-col gap-1 bg-[#0f172a]/90 border border-[#38bdf8] rounded-xl px-3 py-2 text-white shadow-lg min-w-[235px]">
            {tsunamiHud.waveAlert && (
              <div className="px-2 py-0.5 rounded bg-[#dc2626] text-[10px] font-black text-center text-white">
                ⚠️ VÅG KOMMER! TILL BAS / GROP!
              </div>
            )}
            <div className="flex items-center justify-between text-[11px] font-black gap-2">
              <span className="text-[#7dd3fc]">{tsunamiHud.waveKind}</span>
              <span className={tsunamiHud.safe ? 'text-[#4ade80]' : 'text-[#fbbf24]'}>
                {tsunamiHud.safe ? 'SÄKER' : 'UTE'}
              </span>
            </div>
            <div className="text-[10px] font-black text-[#e0f2fe] flex items-center justify-between gap-2">
              <span>📍 {tsunamiHud.zoneName} ({tsunamiHud.distanceM}m)</span>
              <span className="text-[#f472b6]">Index {tsunamiHud.discoveredCount}/10</span>
            </div>
            <div className="text-[11px] font-black text-[#fde047] flex items-center justify-between gap-2">
              <span>🪙 {formatMoneyDisplay(tsunamiHud.coins, tsunamiHud.infiniteUnlocked)}</span>
              <span className="text-[#4ade80]">+{formatBigNumber(tsunamiHud.incomePerSec)}/s</span>
            </div>
            <div className="text-[10px] font-bold text-white/85 flex items-center justify-between gap-2">
              <span>🏛️ Bas: {tsunamiHud.pedestalsUsed}/{tsunamiHud.baseSlots} {tsunamiHud.rebirths > 0 ? `(R${tsunamiHud.rebirths})` : ''}</span>
              <span>🎒 {tsunamiHud.carrying}/{tsunamiHud.capacity} ({formatBigNumber(tsunamiHud.carryCoins)}🪙)</span>
            </div>
            {(tsunamiHud.shieldCharges > 0 || tsunamiHud.hasJetpack || tsunamiHud.hasMagnet) && (
              <div className="flex flex-wrap gap-1.5 text-[10px] font-black">
                {tsunamiHud.shieldCharges > 0 && (
                  <span className="px-1.5 py-0.5 rounded bg-[#1d4ed8] text-[#dbeafe]">🛡️ {tsunamiHud.shieldCharges}</span>
                )}
                {tsunamiHud.hasJetpack && (
                  <span className="px-1.5 py-0.5 rounded bg-[#7e22ce] text-[#f3e8ff]">🚀 Jetpack</span>
                )}
                {tsunamiHud.hasMagnet && (
                  <span className="px-1.5 py-0.5 rounded bg-[#be185d] text-[#fce7f3]">🧲 Magnet</span>
                )}
              </div>
            )}
            {tsunamiHud.boostLeft > 0 && (
              <div className="px-2 py-0.5 rounded bg-[#0284c7] text-[10px] font-black text-center text-[#fef08a]">
                ⚡ 2× BAS-INKOMST AKTIV ({tsunamiHud.boostLeft}s)
              </div>
            )}
            <div>
              <div className="flex justify-between text-[10px] font-bold mb-0.5">
                <span>Energi</span>
                <span>{tsunamiHud.energy}/{tsunamiHud.maxEnergy}</span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-white/15 overflow-hidden">
                <div
                  className={`h-full ${tsunamiHud.energy < 25 ? 'bg-[#ef4444]' : 'bg-[#22c55e]'}`}
                  style={{ width: `${Math.min(100, Math.round((tsunamiHud.energy / tsunamiHud.maxEnergy) * 100))}%` }}
                />
              </div>
            </div>
          </div>
        )}

        {/* Runner, Highway & Newest 3D Games Live HUD */}
        {(slug === 'runner-3x3' ||
          slug === 'highway-3x3' ||
          slug === 'obby-3x3' ||
          slug === 'eggs-3x3' ||
          slug === 'speedescape-3x3' ||
          slug === 'duck-3x3' ||
          slug === 'spoinky-3x3') &&
          arcadeHud && (
            <div className="pointer-events-none absolute top-3 left-3 z-10 flex flex-col gap-1 bg-[#0f172a]/90 border border-[#38bdf8] rounded-xl px-3 py-2 text-white shadow-lg">
              <div className="flex items-center gap-2 text-xs font-black">
                <span className="text-[#fde047]">
                  {slug === 'speedescape-3x3'
                    ? `⚡ Fart Lv ${arcadeHud.mult}`
                    : slug === 'obby-3x3'
                      ? `🧗 Bana ${arcadeHud.mult}`
                      : slug === 'duck-3x3'
                        ? `🏝️ Ö-nivå ${arcadeHud.mult}`
                        : slug === 'spoinky-3x3'
                          ? `🌀 Kammare ${arcadeHud.mult}`
                          : `🔥 Poäng ×${arcadeHud.mult}`}
                </span>
                {slug === 'highway-3x3' && (
                  <span className="text-[#38bdf8]">⚡ Nitro: {arcadeHud.nitro}</span>
                )}
              </div>
              {slug === 'highway-3x3' && arcadeHud.combo > 0 && (
                <div className="text-[10px] font-black text-[#4ade80]">
                  💨 Omkörnings-combo: ×{arcadeHud.combo}
                </div>
              )}
              {arcadeHud.extra && (
                <div className="text-[10px] font-black text-[#7dd3fc]">{arcadeHud.extra}</div>
              )}
            </div>
          )}

        {/* Panda Resort Live HUD */}
        {slug === 'pandaresort-3x3' && resortHud && (
          <div className="pointer-events-none absolute top-3 left-3 z-10 flex flex-col gap-1 bg-[#064e3b]/95 border-2 border-[#34d399] rounded-xl px-3 py-2 text-white shadow-lg">
            <div className="flex items-center gap-2 text-xs font-black text-[#fde047]">
              <span>🎍 Bambu-mynt: {formatBigNumber(resortHud.bamboo)}</span>
              <span className="text-[#4ade80]">+{resortHud.incomePerSec}/s</span>
            </div>
            <div className="text-[10px] font-bold text-[#a7f3d0]">
              {'⭐'.repeat(resortHud.stars)} Resort · 🐼 Gäster: {resortHud.guests}
            </div>
          </div>
        )}

        {/* World Companions / Realm Badges */}
        {slug === 'mage-3x3' && (
          <div className="pointer-events-none absolute top-3 left-3 z-10 px-3 py-1.5 rounded-lg bg-[#312e81]/95 border border-[#a78bfa] text-white text-xs font-extrabold shadow">
            Rike: {mageRealm}
          </div>
        )}
        {slug === 'blocky-3x3' && (
          <div className="pointer-events-none absolute top-3 left-3 z-10 px-3 py-1.5 rounded-lg bg-[#134e4a]/95 border border-[#5eead4] text-white text-xs font-extrabold shadow">
            Djurvänner: {blockyPets} st
          </div>
        )}

        {/* Seasonal Winter Badge + Active Admin Abuse Music Badge */}
        {(seasonalTheme.isSnowSeason || activeAbuseSong !== 'none') && (
          <div className="pointer-events-none absolute bottom-3 left-3 z-10 flex flex-wrap gap-1.5">
            {seasonalTheme.isSnowSeason && (
              <span className="px-2.5 py-1 rounded-lg bg-[#0f172a]/85 border border-[#7dd3fc] text-[#e0f2fe] text-[10px] font-black shadow">
                {seasonalTheme.emoji} {seasonalTheme.label}
              </span>
            )}
            {activeAbuseSong !== 'none' && (
              <span className="px-2.5 py-1 rounded-lg bg-[#701a75]/90 border border-[#f472b6] text-white text-[10px] font-black shadow animate-pulse">
                🎵 {ADMIN_SONG_LABELS[activeAbuseSong]}
              </span>
            )}
          </div>
        )}

        {/* THE AHMAD SNAP Dramatic Top Banner */}
        {snapBanner && (
          <div className="pointer-events-none absolute top-14 left-1/2 -translate-x-1/2 z-30 px-6 py-2.5 rounded-2xl bg-gradient-to-r from-[#facc15] via-[#ec4899] to-[#7c3aed] border-2 border-white text-white shadow-2xl text-center animate-bounce">
            <div className="text-sm font-black tracking-wide">🫰 THE AHMAD SNAP!</div>
            <div className="text-[11px] font-bold">ALLA EVENT AKTIVERADE · TACOS, KRABBOR, SNÖ &amp; AHMAD-MUTATION!</div>
          </div>
        )}

        {/* Steal a Brainrot 3D HUD */}
        {slug === 'steal-brainrot-3x3' && stealHud && (
          <div className="pointer-events-none absolute top-3 left-3 z-10 flex flex-col gap-1 bg-[#0f172a]/92 border-2 border-[#ec4899] rounded-xl px-3 py-2 text-white shadow-xl max-w-[260px]">
            <div className="flex items-center gap-2 text-xs font-black">
              <span className="text-[#4ade80]">💵 ${formatBigNumber(stealHud.cash)}</span>
              <span className="text-[#fde047]">+{formatBigNumber(stealHud.incomePerSec)}/s</span>
            </div>
            <div className="text-[10px] font-bold text-[#fbcfe8]">
              🔒 Sköld: {stealHud.lockTimer > 0 ? `${Math.ceil(stealHud.lockTimer)}s` : 'ÖPPEN!'} ·
              Bas: {stealHud.occupiedSlots}/{stealHud.maxSlots} · R{stealHud.rebirths}
            </div>
            {stealHud.carryingName && (
              <div className="px-2 py-0.5 rounded bg-[#be185d] text-white text-[10px] font-black animate-pulse">
                🎒 Bär: {stealHud.carryingName} — Spring hem!
              </div>
            )}
            {stealHud.alertBanner && (
              <div className="text-[10px] font-black text-[#fde047]">{stealHud.alertBanner}</div>
            )}
          </div>
        )}

        {/* More 3D Games Live HUD (Memory, Fiske, Tornförsvar, Färghopp) */}
        {moreHud && (slug === 'memory-3x3' || slug === 'fishing-3x3' || slug === 'tower-3x3' || slug === 'colorjump-3x3') && (
          <div className="pointer-events-none absolute top-3 left-3 z-10 flex flex-col gap-1 bg-[#0f172a]/90 border border-[#38bdf8] rounded-xl px-3 py-2 text-white shadow-lg max-w-[245px]">
            <div className="text-xs font-black text-[#fde047]">{moreHud.headline}</div>
            <div className="text-[10px] font-bold text-[#bae6fd]">{moreHud.subline}</div>
            {moreHud.kind === 'fishing' && (
              <div className="text-[10px] font-black text-[#4ade80]">
                🪙 {moreHud.gold ?? 0} · 🎣 Spö Lv {moreHud.rodLevel ?? 1} · 🐟 Korg {moreHud.carrying ?? 0}
              </div>
            )}
            {moreHud.kind === 'tower' && (
              <div className="text-[10px] font-black text-[#f9a8d4]">
                🪙 {moreHud.gold ?? 0} guld · 🏰 Slott HP {moreHud.castleHp ?? 10} · Våg {moreHud.wave ?? 1}
              </div>
            )}
            {moreHud.kind === 'colorjump' && (
              <div className="text-[10px] font-black text-[#a5f3fc]">
                🏔️ Höjd: {moreHud.heightScore ?? 0}m
              </div>
            )}
          </div>
        )}

        {/* Top-Center In-Screen Math Pop-up Card + Timer + Feedback */}
        <div className="pointer-events-none absolute top-2.5 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-1.5 max-w-[92%]">
          {(() => {
            const hasPopupChoices =
              slug === 'mage-3x3' ||
              slug === 'runner-3x3' ||
              slug === 'highway-3x3' ||
              slug === 'blockdrop-3x3' ||
              slug === 'obby-3x3' ||
              slug === 'speedescape-3x3' ||
              slug === 'duck-3x3' ||
              slug === 'spoinky-3x3' ||
              slug === 'eggs-3x3' ||
              slug === 'pandaresort-3x3' ||
              slug === 'memory-3x3' ||
              slug === 'fishing-3x3' ||
              slug === 'tower-3x3' ||
              slug === 'colorjump-3x3';

            if (noMathMode && slug !== 'garden-3x3' && slug !== 'tsunami-3x3' && slug !== 'steal-brainrot-3x3') {
              return (
                <div className="px-5 py-1.5 rounded-xl bg-[#0f172a]/90 border-2 border-[#eec45f] shadow-lg text-white text-lg font-black">
                  👑 FRI FRÅN MULTIPLIKATION!
                </div>
              );
            }

            if (hasPopupChoices) {
              if (anyModalOpen) return null;
              if (slug === 'fishing-3x3' && moreHud?.fishingState !== 'bite') {
                return null;
              }
              return (
                <div className="pointer-events-auto flex flex-col items-center gap-2 px-4 py-2.5 rounded-2xl bg-[#0f172a]/95 border-2 border-[#eec45f] shadow-2xl">
                  {slug === 'fishing-3x3' && (
                    <div className="text-[11px] font-black uppercase tracking-wide text-[#fde047]">
                      🐟 Napp på kroken! Svara för att dra upp!
                    </div>
                  )}
                  <div className="flex flex-wrap items-center justify-center gap-3">
                    <span className="text-white text-xl sm:text-2xl font-black tracking-tight tabular-nums">
                      {question.a} × {question.b} = ?
                    </span>
                    <div className="flex flex-wrap items-center justify-center gap-1.5">
                      {question.choices.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => sendAnswer(c)}
                          className="min-w-[44px] px-3 py-1.5 rounded-xl bg-[#2563eb] hover:bg-[#3b82f6] active:scale-95 text-white font-black text-base border border-[#93c5fd] shadow cursor-pointer transition"
                        >
                          {c}
                        </button>
                      ))}
                    </div>
                  </div>
                  {slug === 'mage-3x3' && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const val = Number(mageInput.trim());
                        if (Number.isFinite(val) && mageInput.trim() !== '') {
                          sendAnswer(val);
                          setMageInput('');
                        }
                      }}
                      className="flex items-center gap-1.5"
                    >
                      <input
                        type="number"
                        value={mageInput}
                        onChange={(e) => setMageInput(e.target.value)}
                        placeholder="Skriv svar..."
                        className="w-28 px-2.5 py-1 rounded-lg border border-[#a78bfa] bg-white text-[#0f172a] text-xs font-bold text-center"
                      />
                      <button
                        type="submit"
                        className="px-3 py-1 rounded-lg bg-[#7c3aed] hover:bg-[#6d28d9] text-white text-xs font-extrabold cursor-pointer"
                      >
                        Kasta
                      </button>
                    </form>
                  )}
                </div>
              );
            }

            if (slug !== 'garden-3x3' && slug !== 'tsunami-3x3' && slug !== 'steal-brainrot-3x3') {
              return (
                <div className="px-6 py-2 rounded-xl bg-[#0f172a]/90 border-2 border-[#eec45f] shadow-lg text-white text-2xl sm:text-3xl font-black tracking-tight tabular-nums">
                  {question.a} × {question.b} = ?
                </div>
              );
            }
            return null;
          })()}

          {timerHud && timerHud.max > 0 && (
            <div className="w-44 sm:w-56 bg-[#0f172a]/90 border border-[#60a5fa] rounded-lg px-2.5 py-1 shadow">
              <div className="flex items-center justify-between text-[10px] font-extrabold text-white/90 tabular-nums mb-1">
                <span>{slug === 'tsunami-3x3' ? 'Nästa våg' : 'Tid kvar'}</span>
                <span>{timerHud.left.toFixed(1)}s</span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-white/15 overflow-hidden">
                <div
                  className={`h-full transition-all duration-100 ${
                    timerHud.left / timerHud.max < 0.35 ? 'bg-[#ef4444]' : 'bg-[#38bdf8]'
                  }`}
                  style={{ width: `${Math.max(4, Math.min(100, (timerHud.left / timerHud.max) * 100))}%` }}
                />
              </div>
            </div>
          )}
          {feedback && (
            <div
              className={`px-3 py-1.5 rounded-lg text-xs font-extrabold shadow-lg ${
                feedback.ok ? 'bg-[#16a34a] text-white' : 'bg-[#dc2626] text-white'
              }`}
            >
              {feedback.text}
            </div>
          )}
        </div>

        {/* 3x3 GARDEN INTERACTIVE ACTION MENUS & GÅNGERTABELLEN CHALLENGE */}
        {slug === 'garden-3x3' && (gardenMath || gardenMenu) && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#0f172a]/70 p-3">
            {gardenMath ? (
              <div className="w-full max-w-md rounded-2xl bg-white border-4 border-[#65a30d] shadow-2xl p-5 space-y-4 text-center">
                <div className="space-y-1">
                  <div className="text-xs font-black uppercase tracking-wider text-[#65a30d]">
                    Gångertabellen · {gardenMath.title}
                  </div>
                  <div className="text-xs font-bold text-[#475569]">{gardenMath.subtitle}</div>
                  <div className="py-2 text-4xl font-black text-[#0f172a] tabular-nums">
                    {gardenMath.question.a} × {gardenMath.question.b} = ?
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  {gardenMath.question.choices.map((c, idx) => (
                    <button
                      key={`${c}-${idx}`}
                      id={`garden-choice-${idx}`}
                      type="button"
                      onClick={() => submitGardenMathAnswer(c)}
                      className="py-3 rounded-xl bg-[#234f32] hover:bg-[#65a30d] text-white font-black text-xl border-2 border-[#86efac] shadow cursor-pointer"
                    >
                      {c}
                    </button>
                  ))}
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const v = Number(gardenInputVal.trim());
                    if (Number.isFinite(v) && gardenInputVal.trim() !== '') {
                      submitGardenMathAnswer(v);
                    }
                  }}
                  className="flex gap-2"
                >
                  <input
                    type="number"
                    value={gardenInputVal}
                    onChange={(e) => setGardenInputVal(e.target.value)}
                    placeholder="Eller skriv svar..."
                    className="flex-1 px-3 py-2 rounded-lg border-2 border-[#cbd5e1] text-sm font-bold text-center text-[#0f172a]"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg bg-[#f59e0b] hover:bg-[#d97706] text-white text-xs font-black cursor-pointer"
                  >
                    Svara
                  </button>
                  <button
                    type="button"
                    onClick={() => setGardenMath(null)}
                    className="px-3 py-2 rounded-lg bg-[#e2e8f0] hover:bg-[#cbd5e1] text-[#334155] text-xs font-bold cursor-pointer"
                  >
                    Avbryt
                  </button>
                </form>
              </div>
            ) : gardenMenu?.type === 'plot' ? (
              (() => {
                const plotIdx = gardenMenu.plotIdx;
                const snap = gardenPlotsSnap[plotIdx] ?? { plantIdx: -1, stage: 0, mutation: 'none' as GardenMutation };
                const crop = snap.plantIdx >= 0 ? GARDEN_CROPS[snap.plantIdx] : null;
                const mutInfo = GARDEN_MUTATION_INFO[snap.mutation];
                const mutatedPrice = crop ? crop.sellPrice * mutInfo.mult : 0;
                return (
                  <div className="w-full max-w-lg rounded-2xl bg-white border-4 border-[#65a30d] shadow-2xl p-4 sm:p-5 space-y-3">
                    <div className="flex items-center justify-between border-b border-[#e2e8f0] pb-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-base font-black text-[#14532d]">
                            🌱 Jordruta #{plotIdx + 1}
                          </h3>
                          {snap.stage > 0 && snap.mutation !== 'none' && (
                            <span
                              className="px-2 py-0.5 rounded text-[10px] font-black text-white"
                              style={{ backgroundColor: mutInfo.badgeBg }}
                            >
                              {mutInfo.emoji} {mutInfo.label} (×{mutInfo.mult})
                            </span>
                          )}
                        </div>
                        <p className="text-xs font-semibold text-[#64748b]">
                          {snap.stage === 0
                            ? 'Tom jordruta — välj ett frö från din väska att plantera!'
                            : `${crop?.emoji ?? ''} ${crop?.name ?? 'Växt'} · Steg ${snap.stage}/3`}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setGardenMenu(null)}
                        className="px-3 py-1.5 rounded-lg bg-[#f1f5f9] hover:bg-[#e2e8f0] text-xs font-black text-[#334155] cursor-pointer"
                      >
                        Stäng (Esc)
                      </button>
                    </div>

                    {snap.stage === 0 ? (
                      <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                        {gardenTotalSeeds === 0 && (
                          <div className="rounded-xl bg-[#fef9c3] border border-[#facc15] p-2.5 flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-extrabold text-[#854d0e]">
                              Du har 0 frön i väskan just nu!
                            </span>
                            <div className="flex flex-wrap gap-1.5">
                              {gardenSave.gold >= 5 ? (
                                <button
                                  type="button"
                                  onClick={() => setGardenMenu({ type: 'seed-shop' })}
                                  className="px-3 py-1.5 rounded-lg bg-[#65a30d] hover:bg-[#4d7c0f] text-white text-xs font-black cursor-pointer"
                                >
                                  🏪 Gå till Fröbutiken
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    startGardenMath(
                                      'Gratis Morotsfrön',
                                      'Lös multiplikationen för 2 gratis Morotsfrön!',
                                      { kind: 'free-seed' }
                                    )
                                  }
                                  className="px-3 py-1.5 rounded-lg bg-[#f59e0b] hover:bg-[#d97706] text-white text-xs font-black cursor-pointer"
                                >
                                  🥕 Få 2 gratis Morotsfrön (Matte)
                                </button>
                              )}
                            </div>
                          </div>
                        )}
                        {GARDEN_CROPS.map((cr, idx) => ({ cr, idx, cnt: gardenSave.seeds[idx] ?? 0 }))
                          .sort((a, b) => (b.cnt > 0 ? 1 : 0) - (a.cnt > 0 ? 1 : 0) || a.cr.seedPrice - b.cr.seedPrice)
                          .map(({ cr, idx, cnt }) => {
                          return (
                            <div
                              key={cr.id}
                              className="flex items-center justify-between gap-2 rounded-xl border border-[#e2e8f0] bg-[#f8fafc] px-3 py-2"
                            >
                              <div className="text-left">
                                <div className="text-xs font-black text-[#0f172a]">
                                  {cr.emoji} {cr.name}{' '}
                                  <span className="text-[#15803d]">({cnt} frön kvar)</span>
                                </div>
                                <div className="text-[11px] font-semibold text-[#64748b]">
                                  Baspris: {formatBigNumber(cr.sellPrice)} 🪙 (upp till ×50 med Regnbåge!)
                                </div>
                              </div>
                              {cnt > 0 ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    startGardenMath(
                                      `Plantera ${cr.name}`,
                                      'Lös multiplikationen för att plantera fröet!',
                                      { kind: 'plant', plotIdx, plantIdx: idx }
                                    )
                                  }
                                  className="px-3.5 py-2 rounded-lg bg-[#65a30d] hover:bg-[#4d7c0f] text-white text-xs font-black cursor-pointer"
                                >
                                  Plantera
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setGardenMenu({ type: 'seed-shop' })}
                                  className="text-[11px] font-bold text-[#0284c7] hover:underline cursor-pointer"
                                >
                                  Köp i Fröbutiken
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    ) : snap.stage < 3 ? (
                      <div className="space-y-3 py-2 text-center">
                        <div className="w-full h-3 rounded-full bg-[#e2e8f0] overflow-hidden">
                          <div
                            className="h-full bg-[#22c55e]"
                            style={{ width: `${Math.round((snap.stage / 3) * 100)}%` }}
                          />
                        </div>
                        <p className="text-xs font-bold text-[#334155]">
                          {gardenSave.upgrades.can
                            ? 'Guldvattenkanna aktiv (+2 steg per vattning!)'
                            : 'Vattna växten genom att lösa gångertabellen!'}
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            startGardenMath(
                              `Vattna ${crop?.name ?? ''}`,
                              'Lös multiplikationen för att vattna plantan!',
                              { kind: 'water', plotIdx }
                            )
                          }
                          className="w-full py-3 rounded-xl bg-[#0284c7] hover:bg-[#0369a1] text-white font-black text-sm cursor-pointer shadow"
                        >
                          💧 Vattna (Lös gångertabellen)
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-3 py-2 text-center">
                        <div className="rounded-xl bg-[#fef9c3] border border-[#facc15] p-3 text-xs font-extrabold text-[#854d0e]">
                          ✨ {crop?.emoji} {crop?.name} {snap.mutation !== 'none' ? `(${mutInfo.emoji} ${mutInfo.label} ×${mutInfo.mult})` : ''} är mogen! Värde: {formatBigNumber(mutatedPrice)} 🪙!
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            startGardenMath(
                              `Skörda ${crop?.name ?? ''}`,
                              'Lös multiplikationen för att skörda!',
                              { kind: 'harvest', plotIdx }
                            )
                          }
                          className="w-full py-3 rounded-xl bg-[#f59e0b] hover:bg-[#d97706] text-white font-black text-sm cursor-pointer shadow"
                        >
                          🌾 Skörda till korgen! (Lös gångertabellen)
                        </button>
                      </div>
                    )}
                  </div>
                );
              })()
            ) : gardenMenu?.type === 'seed-shop' ? (
              <div className="w-full max-w-lg rounded-2xl bg-white border-4 border-[#65a30d] shadow-2xl p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between border-b border-[#e2e8f0] pb-2">
                  <div>
                    <h3 className="text-base font-black text-[#14532d]">🏪 Fröbutiken ({GARDEN_CROPS.length} grödor)</h3>
                    <p className="text-xs font-bold text-[#ca8a04]">
                      Ditt Trädgårdsguld: 🪙 {formatMoneyDisplay(gardenSave.gold, gardenSave.infiniteUnlocked)} · Nytt lager om {gardenRestockSec}s
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setGardenMenu(null)}
                    className="px-3 py-1.5 rounded-lg bg-[#f1f5f9] hover:bg-[#e2e8f0] text-xs font-black text-[#334155] cursor-pointer"
                  >
                    Stäng (Esc)
                  </button>
                </div>
                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {GARDEN_CROPS.map((cr, idx) => ({ cr, idx }))
                    .sort((a, b) => a.cr.seedPrice - b.cr.seedPrice)
                    .map(({ cr, idx }) => {
                    const isAllSeedsOwner = Boolean(ownerAllSeedsStock && isOwner);
                    const isInf = Boolean(gardenSave.infiniteUnlocked || gardenSave.gold >= INFINITE_WEALTH_THRESHOLD);
                    const stock = isAllSeedsOwner ? 9999 : idx <= 1 ? 99 : (gardenSeedStock[idx] ?? 0);
                    return (
                    <div
                      key={cr.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#e2e8f0] bg-[#f8fafc] px-3 py-2"
                    >
                      <div className="text-left">
                        <div className="text-xs font-black text-[#0f172a]">
                          {cr.emoji} {cr.name} (Du har {gardenSave.seeds[idx] ?? 0} st) ·{' '}
                          <span className={stock > 0 ? 'text-[#15803d]' : 'text-[#dc2626]'}>
                            {isAllSeedsOwner
                              ? '👑 ÄGAR-LAGER (9999 st)'
                              : idx <= 1
                              ? 'Alltid i lager'
                              : stock > 0
                              ? `Lager: ${stock}`
                              : 'Slutsåld'}
                          </span>
                        </div>
                        <div className="text-[11px] font-semibold text-[#64748b]">
                          Pris: {isInf ? 'Gratis (∞)' : `${formatBigNumber(cr.seedPrice)} 🪙`} · Säljs för {formatBigNumber(cr.sellPrice)} 🪙
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={stock < 1}
                          onClick={() => buyGardenSeedItem(idx, 1)}
                          className="px-2.5 py-1.5 rounded-lg bg-[#65a30d] hover:bg-[#4d7c0f] disabled:bg-[#cbd5e1] disabled:cursor-not-allowed text-white text-xs font-black cursor-pointer"
                        >
                          1 st ({isInf ? '∞' : `${formatBigNumber(cr.seedPrice)}🪙`})
                        </button>
                        <button
                          type="button"
                          disabled={stock < 3}
                          onClick={() => buyGardenSeedItem(idx, 3)}
                          className="px-2.5 py-1.5 rounded-lg bg-[#15803d] hover:bg-[#14532d] disabled:bg-[#cbd5e1] disabled:cursor-not-allowed text-white text-xs font-black cursor-pointer"
                        >
                          3 st ({isInf ? '∞' : `${formatBigNumber(cr.seedPrice * 3)}🪙`})
                        </button>
                      </div>
                    </div>
                  );
                  })}
                </div>
                {gardenTotalSeeds === 0 && gardenSave.gold < 5 && (
                  <button
                    type="button"
                    onClick={() =>
                      startGardenMath(
                        'Nödhjälp: Gratis Morotsfrö',
                        'Lös multiplikationen för 2 gratis Morotsfrön!',
                        { kind: 'free-seed' }
                      )
                    }
                    className="w-full py-2.5 rounded-xl bg-[#f59e0b] hover:bg-[#d97706] text-white text-xs font-black cursor-pointer"
                  >
                    🥕 Slut på guld & frön? Lös gångertabellen för 2 gratis Morotsfrön!
                  </button>
                )}
              </div>
            ) : gardenMenu?.type === 'pet-shop' ? (
              <div className="w-full max-w-lg rounded-2xl bg-white border-4 border-[#f59e0b] shadow-2xl p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between border-b border-[#e2e8f0] pb-2">
                  <div>
                    <h3 className="text-base font-black text-[#78350f]">🐾 Husdjursbutiken ({GARDEN_PET_DEFS.length} djur)</h3>
                    <p className="text-xs font-bold text-[#ca8a04]">
                      Ditt Trädgårdsguld: 🪙 {formatMoneyDisplay(gardenSave.gold, gardenSave.infiniteUnlocked)} · Varje djur jobbar aktivt på gården!
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setGardenMenu(null)}
                    className="px-3 py-1.5 rounded-lg bg-[#f1f5f9] hover:bg-[#e2e8f0] text-xs font-black text-[#334155] cursor-pointer"
                  >
                    Stäng (Esc)
                  </button>
                </div>
                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {GARDEN_PET_DEFS.map((pet) => {
                    const ownedCount = gardenSave.pets.filter((p) => p === pet.kind).length;
                    const isInf = Boolean(gardenSave.infiniteUnlocked || gardenSave.gold >= INFINITE_WEALTH_THRESHOLD);
                    return (
                      <div
                        key={pet.kind}
                        className="flex items-center justify-between gap-2 rounded-xl border border-[#fde68a] bg-[#fffbeb] px-3 py-2.5"
                      >
                        <div className="text-left">
                          <div className="text-xs font-black text-[#0f172a]">
                            {pet.emoji} {pet.name}{' '}
                            {ownedCount > 0 && (
                              <span className="text-[#15803d]">({ownedCount} på gården)</span>
                            )}
                          </div>
                          <div className="text-[11px] font-semibold text-[#475569]">{pet.role}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => buyGardenPetItem(pet)}
                          className="shrink-0 px-3 py-2 rounded-lg bg-[#f59e0b] hover:bg-[#d97706] text-white text-xs font-black cursor-pointer"
                        >
                          {isInf ? 'Gratis (∞)' : `Köp (${formatBigNumber(pet.price)}🪙)`}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : gardenMenu?.type === 'market' ? (
              <div className="w-full max-w-lg rounded-2xl bg-white border-4 border-[#dc2626] shadow-2xl p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between border-b border-[#e2e8f0] pb-2">
                  <div>
                    <h3 className="text-base font-black text-[#7f1d1d]">🧺 Skördemarknaden</h3>
                    <p className="text-xs font-bold text-[#ca8a04]">
                      Ditt Trädgårdsguld: 🪙 {formatMoneyDisplay(gardenSave.gold, gardenSave.infiniteUnlocked)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setGardenMenu(null)}
                    className="px-3 py-1.5 rounded-lg bg-[#f1f5f9] hover:bg-[#e2e8f0] text-xs font-black text-[#334155] cursor-pointer"
                  >
                    Stäng (Esc)
                  </button>
                </div>
                {gardenTotalBasket === 0 ? (
                  <p className="py-4 text-center text-xs font-bold text-[#64748b]">
                    Din skördekorg är tom! Plantera frön, vattna och skörda mogna växter först.
                  </p>
                ) : (
                  <>
                    <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                      {GARDEN_CROPS.map((cr, idx) => {
                        const cnt = gardenSave.basket[idx] ?? 0;
                        if (cnt === 0) return null;
                        return (
                          <div
                            key={cr.id}
                            className="flex items-center justify-between rounded-lg bg-[#fef2f2] px-3 py-1.5 text-xs font-bold text-[#0f172a]"
                          >
                            <span>
                              {cr.emoji} {cnt}× {cr.name}
                            </span>
                            <span className="text-[#ca8a04]">
                              {formatBigNumber(cnt * cr.sellPrice)} 🪙 (bas)
                            </span>
                          </div>
                        );
                      })}
                      <div className="flex items-center justify-between rounded-lg bg-[#fefce8] border border-[#fde047] px-3 py-1.5 text-xs font-black text-[#854d0e]">
                        <span>Totalt korgvärde (inkl. mutationer):</span>
                        <span>{formatBigNumber(gardenBasketBaseVal)} 🪙</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        startGardenMath(
                          'Sälj skörd på Marknaden',
                          `Lös multiplikationen för att sälja allt och få ${formatBigNumber(gardenBasketGold)} Trädgårdsguld!`,
                          { kind: 'sell-market' }
                        )
                      }
                      className="w-full py-3 rounded-xl bg-[#dc2626] hover:bg-[#b91c1c] text-white font-black text-sm cursor-pointer shadow"
                    >
                      💰 Sälj allt för +{formatBigNumber(gardenBasketGold)} Trädgårdsguld! (Gångertabellen)
                    </button>
                  </>
                )}
              </div>
            ) : (
              <div className="w-full max-w-lg rounded-2xl bg-white border-4 border-[#2563eb] shadow-2xl p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between border-b border-[#e2e8f0] pb-2">
                  <div>
                    <h3 className="text-base font-black text-[#1e3a8a]">🔨 Snickarbod &amp; Uppgraderingar</h3>
                    <p className="text-xs font-bold text-[#ca8a04]">
                      Ditt Trädgårdsguld: 🪙 {formatMoneyDisplay(gardenSave.gold, gardenSave.infiniteUnlocked)} · Rebirth #{gardenSave.rebirths ?? 0}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setGardenMenu(null)}
                    className="px-3 py-1.5 rounded-lg bg-[#f1f5f9] hover:bg-[#e2e8f0] text-xs font-black text-[#334155] cursor-pointer"
                  >
                    Stäng (Esc)
                  </button>
                </div>
                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {GARDEN_CARPENTER_DEFS.map((up) => {
                    const owned = gardenSave.upgrades[up.id];
                    const isInf = Boolean(gardenSave.infiniteUnlocked || gardenSave.gold >= INFINITE_WEALTH_THRESHOLD);
                    return (
                      <div
                        key={up.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-[#bfdbfe] bg-[#eff6ff] px-3 py-2.5"
                      >
                        <div className="text-left">
                          <div className="text-xs font-black text-[#0f172a]">{up.name}</div>
                          <div className="text-[11px] font-semibold text-[#475569]">{up.desc}</div>
                        </div>
                        {owned ? (
                          <span className="px-3 py-1.5 rounded-lg bg-[#16a34a] text-white text-xs font-black">
                            Ägs ✓
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => buyGardenCarpenterItem(up)}
                            className="shrink-0 px-3 py-2 rounded-lg bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-xs font-black cursor-pointer"
                          >
                            {isInf ? 'Gratis (∞)' : `Köp (${formatBigNumber(up.price)}🪙)`}
                          </button>
                        )}
                      </div>
                    );
                  })}

                  {/* Garden Rebirth Row with Confirmation Modal */}
                  <div className="flex items-center justify-between gap-2 rounded-xl border-2 border-[#f472b6] bg-[#fdf2f8] px-3 py-2.5">
                    <div className="text-left">
                      <div className="text-xs font-black text-[#831843]">
                        🔄 Trädgårds-Rebirth (Nivå R{gardenSave.rebirths ?? 0} → R{(gardenSave.rebirths ?? 0) + 1})
                      </div>
                      <div className="text-[11px] font-semibold text-[#9d174d]">
                        Permanent +{Math.round(((gardenSave.rebirths ?? 0) + 1) * 100)}% skördevärde · Kräver 100K guld
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const rCount = gardenSave.rebirths ?? 0;
                        const isInf = Boolean(gardenSave.infiniteUnlocked || gardenSave.gold >= INFINITE_WEALTH_THRESHOLD);
                        const reqGold = isInf ? 0 : 100_000 * Math.pow(5, rCount);
                        if (!isInf && gardenSave.gold < reqGold) {
                          setFeedback({
                            text: `Behöver ${formatBigNumber(reqGold)} Trädgårdsguld för Trädgårds-Rebirth!`,
                            ok: false
                          });
                          return;
                        }
                        setRebirthConfirm({
                          title: `🔄 Trädgårds-Rebirth R${rCount + 1}?`,
                          subtitle: 'Varning! Om du gör Rebirth återställs din trädgård från grunden.',
                          loses: [
                            'Allt Trädgårdsguld (återställs till 25 🪙) & eventuell Oändlig (∞) status',
                            'Alla frön i väskan, skördekorgen, planterade grödor & köpta husdjur',
                            'Alla 10 Snickarbod-uppgraderingar'
                          ],
                          gains: [
                            `Permanent +${Math.round((rCount + 1) * 100)}% försäljningsbonus på alla skördar`,
                            '+50 Avatar-mynt & +500 poäng direkt',
                            `Trädgårds-Rebirth titel R${rCount + 1}`
                          ],
                          onConfirm: () => {
                            setRebirthConfirm(null);
                            setGardenMenu(null);
                            actionBridgeRef.current.gardenRebirthReset();
                          }
                        });
                      }}
                      className="shrink-0 px-3 py-2 rounded-lg bg-[#db2777] hover:bg-[#be185d] text-white text-xs font-black cursor-pointer"
                    >
                      Rebirth (
                      {gardenSave.infiniteUnlocked || gardenSave.gold >= INFINITE_WEALTH_THRESHOLD
                        ? '∞'
                        : `${formatBigNumber(100_000 * Math.pow(5, gardenSave.rebirths ?? 0))}🪙`}
                      )
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* 3x3 TSUNAMI ACTION-GATED MENUS (ENERGY 2X MATH & BASE/STRAND SHOP) */}
        {slug === 'tsunami-3x3' && tsunamiMenu && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#0f172a]/70 p-3">
            {tsunamiMenu === 'energy' ? (
              <div className="w-full max-w-md rounded-2xl bg-white border-4 border-[#0284c7] shadow-2xl p-5 space-y-4 text-center">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black uppercase text-[#0284c7]">
                    ⚡ Energistation &amp; 2× Bas-boost
                  </span>
                  <button
                    type="button"
                    onClick={() => setTsunamiMenu(null)}
                    className="px-2.5 py-1 rounded bg-[#f1f5f9] text-xs font-bold text-[#334155] cursor-pointer"
                  >
                    Stäng (Esc)
                  </button>
                </div>
                <p className="text-xs font-bold text-[#475569]">
                  Lös multiplikationen för 100% Energi + 30s 2× inkomst på alla Brainrots i Din Bas!
                </p>
                <div className="text-4xl font-black text-[#0f172a] tabular-nums">
                  {question.a} × {question.b} = ?
                </div>
                <div className="grid grid-cols-3 gap-2.5">
                  {question.choices.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => sendAnswer(c)}
                      className="py-3 rounded-xl bg-[#0284c7] hover:bg-[#0369a1] text-white font-black text-xl shadow cursor-pointer"
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="w-full max-w-lg rounded-2xl bg-white border-4 border-[#f59e0b] shadow-2xl p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between border-b border-[#e2e8f0] pb-2">
                  <div>
                    <h3 className="text-base font-black text-[#78350f]">🏪 Bas &amp; Strandbutik</h3>
                    <p className="text-xs font-bold text-[#ca8a04]">
                      🪙 {formatMoneyDisplay(tsunamiHud?.coins ?? 0, tsunamiHud?.infiniteUnlocked)} · Inkomst: +{formatBigNumber(tsunamiHud?.incomePerSec ?? 0)}/sek
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTsunamiMenu(null)}
                    className="px-2.5 py-1 rounded bg-[#f1f5f9] text-xs font-bold text-[#334155] cursor-pointer"
                  >
                    Stäng (Esc)
                  </button>
                </div>
                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  <div className="flex items-center justify-between rounded-xl bg-[#fffbeb] border border-[#fde68a] px-3 py-2">
                    <div className="text-xs font-bold text-[#0f172a]">
                      👟 Snabbhet (Nivå {tsunamiHud?.speedLv ?? 1})
                    </div>
                    <button
                      type="button"
                      onClick={() => sendShopBuy('speed')}
                      className="px-3 py-1.5 rounded-lg bg-[#f59e0b] hover:bg-[#d97706] text-white text-xs font-black cursor-pointer"
                    >
                      {tsunamiHud?.infiniteUnlocked ? 'Gratis (∞)' : `Köp (${formatBigNumber(Math.round(15 * Math.pow(1.85, (tsunamiHud?.speedLv ?? 1) - 1)))}🪙)`}
                    </button>
                  </div>
                  <div className="flex items-center justify-between rounded-xl bg-[#f0fdf4] border border-[#bbf7d0] px-3 py-2">
                    <div className="text-xs font-bold text-[#0f172a]">
                      🎒 Ryggsäck ({tsunamiHud?.capacity ?? 4} platser)
                    </div>
                    <button
                      type="button"
                      onClick={() => sendShopBuy('bag')}
                      className="px-3 py-1.5 rounded-lg bg-[#16a34a] hover:bg-[#15803d] text-white text-xs font-black cursor-pointer"
                    >
                      {tsunamiHud?.infiniteUnlocked ? 'Gratis (∞)' : `Köp (${formatBigNumber(20 * Math.pow(2, (tsunamiHud?.bagLv ?? 1) - 1))}🪙)`}
                    </button>
                  </div>
                  <div className="flex items-center justify-between rounded-xl bg-[#e0f2fe] border border-[#7dd3fc] px-3 py-2">
                    <div className="text-xs font-bold text-[#0f172a]">
                      🦘 Hoppkraft (Nivå {tsunamiHud?.jumpLv ?? 1} · Mellanslag)
                    </div>
                    <button
                      type="button"
                      onClick={() => sendShopBuy('jump')}
                      className="px-3 py-1.5 rounded-lg bg-[#0284c7] hover:bg-[#0369a1] text-white text-xs font-black cursor-pointer"
                    >
                      {tsunamiHud?.infiniteUnlocked ? 'Gratis (∞)' : `Köp (${formatBigNumber(25 * Math.pow(2, (tsunamiHud?.jumpLv ?? 1) - 1))}🪙)`}
                    </button>
                  </div>
                  <div className="flex items-center justify-between rounded-xl bg-[#fef2f2] border border-[#fecaca] px-3 py-2">
                    <div className="text-xs font-bold text-[#0f172a]">
                      🏛️ Utöka Bas ({tsunamiHud?.baseSlots ?? 4}/16 piedestaler)
                    </div>
                    {(tsunamiHud?.baseSlots ?? 4) >= 16 ? (
                      <span className="px-3 py-1.5 rounded-lg bg-[#16a34a] text-white text-xs font-black">
                        Max (16/16) ✓
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => sendShopBuy('expand')}
                        className="px-3 py-1.5 rounded-lg bg-[#dc2626] hover:bg-[#b91c1c] text-white text-xs font-black cursor-pointer"
                      >
                        {tsunamiHud?.infiniteUnlocked ? '+4 Platser (∞)' : `+4 Platser (${formatBigNumber((tsunamiHud?.baseSlots ?? 4) === 4 ? 120 : (tsunamiHud?.baseSlots ?? 4) === 8 ? 1800 : 35000)}🪙)`}
                      </button>
                    )}
                  </div>
                  <div className="flex items-center justify-between rounded-xl bg-[#fefce8] border border-[#fde047] px-3 py-2">
                    <div className="text-xs font-bold text-[#0f172a]">
                      ⬆️ Levla upp Brainrots ({tsunamiHud?.baseMultLv ?? 1}× /sek)
                    </div>
                    <button
                      type="button"
                      onClick={() => sendShopBuy('basemult')}
                      className="px-3 py-1.5 rounded-lg bg-[#ca8a04] hover:bg-[#a16207] text-white text-xs font-black cursor-pointer"
                    >
                      {tsunamiHud?.infiniteUnlocked ? 'Gratis (∞)' : `Uppgradera (${formatBigNumber(80 * Math.pow(3, (tsunamiHud?.baseMultLv ?? 1) - 1))}🪙)`}
                    </button>
                  </div>
                  <div className="flex items-center justify-between rounded-xl bg-[#faf5ff] border border-[#e9d5ff] px-3 py-2">
                    <div className="text-xs font-bold text-[#0f172a]">
                      ⚡ Energitank ({tsunamiHud?.maxEnergy ?? 100} max)
                    </div>
                    <button
                      type="button"
                      onClick={() => sendShopBuy('tank')}
                      className="px-3 py-1.5 rounded-lg bg-[#7c3aed] hover:bg-[#6d28d9] text-white text-xs font-black cursor-pointer"
                    >
                      {tsunamiHud?.infiniteUnlocked ? 'Gratis (∞)' : `Köp (${formatBigNumber(20 * Math.pow(2, (tsunamiHud?.tankLv ?? 1) - 1))}🪙)`}
                    </button>
                  </div>
                  <div className="flex items-center justify-between rounded-xl bg-[#eff6ff] border border-[#bfdbfe] px-3 py-2">
                    <div className="text-xs font-bold text-[#0f172a]">
                      🛡️ Vågsköld (Tål 1 Tsunami-träff · Du har {tsunamiHud?.shieldCharges ?? 0})
                    </div>
                    <button
                      type="button"
                      onClick={() => sendShopBuy('shield')}
                      className="px-3 py-1.5 rounded-lg bg-[#1d4ed8] hover:bg-[#1e40af] text-white text-xs font-black cursor-pointer"
                    >
                      {tsunamiHud?.infiniteUnlocked ? 'Gratis (∞)' : 'Köp (650🪙)'}
                    </button>
                  </div>
                  <div className="flex items-center justify-between rounded-xl bg-[#f5f3ff] border border-[#ddd6fe] px-3 py-2">
                    <div className="text-xs font-bold text-[#0f172a]">
                      🚀 Jetpack Glidare (Hopp 2× högre över vågor!)
                    </div>
                    {tsunamiHud?.hasJetpack ? (
                      <span className="px-3 py-1.5 rounded-lg bg-[#16a34a] text-white text-xs font-black">Ägs ✓</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => sendShopBuy('jetpack')}
                        className="px-3 py-1.5 rounded-lg bg-[#7c3aed] hover:bg-[#6d28d9] text-white text-xs font-black cursor-pointer"
                      >
                        {tsunamiHud?.infiniteUnlocked ? 'Gratis (∞)' : 'Köp (4,5k🪙)'}
                      </button>
                    )}
                  </div>
                  <div className="flex items-center justify-between rounded-xl bg-[#fdf2f8] border border-[#fbcfe8] px-3 py-2">
                    <div className="text-xs font-bold text-[#0f172a]">
                      🧲 Brainrot-magnet (Drar in Brainrots på 6m avstånd!)
                    </div>
                    {tsunamiHud?.hasMagnet ? (
                      <span className="px-3 py-1.5 rounded-lg bg-[#16a34a] text-white text-xs font-black">Ägs ✓</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => sendShopBuy('magnet')}
                        className="px-3 py-1.5 rounded-lg bg-[#be185d] hover:bg-[#9d174d] text-white text-xs font-black cursor-pointer"
                      >
                        {tsunamiHud?.infiniteUnlocked ? 'Gratis (∞)' : 'Köp (18k🪙)'}
                      </button>
                    )}
                  </div>
                  <div className="flex items-center justify-between rounded-xl bg-[#fdf2f8] border border-[#fbcfe8] px-3 py-2">
                    <div className="text-xs font-bold text-[#831843]">
                      🔄 Rebirth ({tsunamiHud?.rebirths ?? 0} · Ger {Math.pow(2, (tsunamiHud?.rebirths ?? 0) + 1)}× ALLT!)
                    </div>
                    <button
                      type="button"
                      onClick={() => sendShopBuy('rebirth')}
                      className="px-3 py-1.5 rounded-lg bg-[#db2777] hover:bg-[#be185d] text-white text-xs font-black cursor-pointer"
                    >
                      {tsunamiHud?.infiniteUnlocked ? 'Rebirth (∞)' : `Rebirth (${formatBigNumber(15000 * Math.pow(10, tsunamiHud?.rebirths ?? 0))}🪙)`}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* BLOCKY MULTIPLICATION DEDICATED STORE MENU */}
        {slug === 'blocky-3x3' && blockyStoreOpen && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#0f172a]/70 p-3">
            <div className="w-full max-w-md rounded-2xl bg-white border-4 border-[#0d9488] shadow-2xl p-5 space-y-3">
              <div className="flex items-center justify-between border-b border-[#e2e8f0] pb-2">
                <div>
                  <h3 className="text-base font-black text-[#134e4a]">🐾 Djurvän-butiken</h3>
                  <p className="text-xs font-bold text-[#ca8a04]">
                    Dina mynt: 🪙 {getCoins()} · Aktiva vänner: {blockyPets} st
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setBlockyStoreOpen(false)}
                  className="px-2.5 py-1 rounded bg-[#f1f5f9] text-xs font-bold text-[#334155] cursor-pointer"
                >
                  Stäng (Esc)
                </button>
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between rounded-xl bg-[#f0fdfa] border border-[#99f6e4] px-3 py-2">
                  <div>
                    <div className="text-xs font-black text-[#0f172a]">
                      🐼 Panda ({blockyStoreInfo.pandas} ägd)
                    </div>
                    <div className="text-[11px] font-semibold text-[#475569]">
                      Ger +3 bonusmynt på varje rätt malmblock!
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => sendShopBuy('panda')}
                    className="shrink-0 px-3 py-1.5 rounded-lg bg-[#0d9488] hover:bg-[#0f766e] text-white text-xs font-black cursor-pointer"
                  >
                    Köp (20🪙)
                  </button>
                </div>
                <div className="flex items-center justify-between rounded-xl bg-[#fffbeb] border border-[#fde68a] px-3 py-2">
                  <div>
                    <div className="text-xs font-black text-[#0f172a]">
                      🦒 Giraff ({blockyStoreInfo.giraffes} ägd)
                    </div>
                    <div className="text-[11px] font-semibold text-[#475569]">
                      Ger +5 bonusmynt på varje rätt malmblock!
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => sendShopBuy('giraffe')}
                    className="shrink-0 px-3 py-1.5 rounded-lg bg-[#d97706] hover:bg-[#b45309] text-white text-xs font-black cursor-pointer"
                  >
                    Köp (35🪙)
                  </button>
                </div>
                <div className="flex items-center justify-between rounded-xl bg-[#eff6ff] border border-[#bfdbfe] px-3 py-2">
                  <div>
                    <div className="text-xs font-black text-[#0f172a]">⛏️ Diamanthacka</div>
                    <div className="text-[11px] font-semibold text-[#475569]">
                      Spring 25% snabbare &amp; +2 extra mynt per block!
                    </div>
                  </div>
                  {blockyStoreInfo.pickaxe ? (
                    <span className="px-3 py-1.5 rounded-lg bg-[#16a34a] text-white text-xs font-black">
                      Ägs ✓
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => sendShopBuy('pickaxe')}
                      className="shrink-0 px-3 py-1.5 rounded-lg bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-xs font-black cursor-pointer"
                    >
                      Köp (45🪙)
                    </button>
                  )}
                </div>
                <div className="flex items-center justify-between rounded-xl bg-[#faf5ff] border border-[#d8b4fe] px-3 py-2">
                  <div>
                    <div className="text-xs font-black text-[#0f172a]">🔥 Netheritehacka</div>
                    <div className="text-[11px] font-semibold text-[#475569]">
                      Maxhastighet &amp; +5 extra mynt på varje malmblock!
                    </div>
                  </div>
                  {blockyStoreInfo.netherite ? (
                    <span className="px-3 py-1.5 rounded-lg bg-[#16a34a] text-white text-xs font-black">
                      Ägs ✓
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => sendShopBuy('netherite')}
                      className="shrink-0 px-3 py-1.5 rounded-lg bg-[#7c3aed] hover:bg-[#6d28d9] text-white text-xs font-black cursor-pointer"
                    >
                      Köp (75🪙)
                    </button>
                  )}
                </div>
                <div className="flex items-center justify-between rounded-xl bg-[#fef2f2] border border-[#fecaca] px-3 py-2">
                  <div>
                    <div className="text-xs font-black text-[#0f172a]">❤️ Extra Hjärt-kit</div>
                    <div className="text-[11px] font-semibold text-[#475569]">
                      Återställer +1 liv direkt (upp till maxliv)
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => sendShopBuy('heart')}
                    className="shrink-0 px-3 py-1.5 rounded-lg bg-[#dc2626] hover:bg-[#b91c1c] text-white text-xs font-black cursor-pointer"
                  >
                    Köp (25🪙)
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* STEAL A BRAINROT RARITY-SCALED MULTIPLICATION QUIZ */}
        {slug === 'steal-brainrot-3x3' && stealQuiz && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#0f172a]/75 p-3">
            <div className="w-full max-w-md rounded-2xl bg-white border-4 border-[#ec4899] shadow-2xl p-5 space-y-4 text-center">
              <div className="space-y-1">
                <span
                  className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                    stealQuiz.pending.mathTier === 'ultra'
                      ? 'bg-[#701a75] text-white'
                      : stealQuiz.pending.mathTier === 'hard'
                        ? 'bg-[#dc2626] text-white'
                        : stealQuiz.pending.mathTier === 'medium'
                          ? 'bg-[#d97706] text-white'
                          : 'bg-[#16a34a] text-white'
                  }`}
                >
                  {stealQuiz.pending.mathTier === 'ultra'
                    ? '🔥 ULTRA-SVÅR GÅNGERTABELL (11×–22×)'
                    : stealQuiz.pending.mathTier === 'hard'
                      ? '⚡ SVÅR GÅNGERTABELL (7×–12×)'
                      : stealQuiz.pending.mathTier === 'medium'
                        ? '📘 MEDEL GÅNGERTABELL (3×–9×)'
                        : '🌱 LÄTT GÅNGERTABELL (1×–5×)'}
                </span>
                <div className="text-sm font-black text-[#0f172a]">
                  {stealQuiz.pending.actionKind === 'steal-rival' ? '🦊 Stjäl' : '🛒 Köp'} {stealQuiz.pending.item.name}
                </div>
                <div className="py-2 text-4xl font-black text-[#0f172a] tabular-nums">
                  {stealQuiz.question.a} × {stealQuiz.question.b} = ?
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {stealQuiz.question.choices.map((c, idx) => (
                  <button
                    key={`${c}-${idx}`}
                    type="button"
                    onClick={() => sendAnswer(c)}
                    className="py-3 rounded-xl bg-[#be185d] hover:bg-[#9d174d] text-white font-black text-xl shadow cursor-pointer"
                  >
                    {c}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setStealQuiz(null)}
                className="px-4 py-1.5 rounded-lg bg-[#e2e8f0] text-[#334155] text-xs font-bold cursor-pointer"
              >
                Avbryt (Esc)
              </button>
            </div>
          </div>
        )}

        {/* STEAL A BRAINROT UPGRADE SHOP & REBIRTH MODAL */}
        {slug === 'steal-brainrot-3x3' && stealShopOpen && stealHud && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#0f172a]/70 p-3">
            <div className="w-full max-w-md rounded-2xl bg-white border-4 border-[#ec4899] shadow-2xl p-5 space-y-3">
              <div className="flex items-center justify-between border-b border-[#e2e8f0] pb-2">
                <div>
                  <h3 className="text-base font-black text-[#831843]">🏪 Steal Butik &amp; Rebirth</h3>
                  <p className="text-xs font-bold text-[#16a34a]">
                    💵 ${formatBigNumber(stealHud.cash)} · +{formatBigNumber(stealHud.incomePerSec)}/s
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setStealShopOpen(false)}
                  className="px-2.5 py-1 rounded bg-[#f1f5f9] text-xs font-bold text-[#334155] cursor-pointer"
                >
                  Stäng (Esc)
                </button>
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between rounded-xl bg-[#fdf2f8] border border-[#fbcfe8] px-3 py-2">
                  <div>
                    <div className="text-xs font-black text-[#0f172a]">⚡ Speed Coil (Lv {stealHud.speedLevel})</div>
                    <div className="text-[11px] font-semibold text-[#475569]">Spring snabbare hem med stulna Brainrots!</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => sendShopBuy('speed')}
                    className="px-3 py-1.5 rounded-lg bg-[#ec4899] text-white text-xs font-black cursor-pointer"
                  >
                    ${formatBigNumber(400 * Math.pow(3, stealHud.speedLevel))}
                  </button>
                </div>
                <div className="flex items-center justify-between rounded-xl bg-[#ecfeff] border border-[#a5f3fc] px-3 py-2">
                  <div>
                    <div className="text-xs font-black text-[#0f172a]">🛡️ Lasersköld Pro (Lv {stealHud.shieldLevel})</div>
                    <div className="text-[11px] font-semibold text-[#475569]">+20s längre Base Lock ({60 + stealHud.shieldLevel * 20}s)</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => sendShopBuy('shield')}
                    className="px-3 py-1.5 rounded-lg bg-[#0891b2] text-white text-xs font-black cursor-pointer"
                  >
                    ${formatBigNumber(650 * Math.pow(3, stealHud.shieldLevel))}
                  </button>
                </div>
                <div className="flex items-center justify-between rounded-xl bg-[#fffbeb] border border-[#fde68a] px-3 py-2">
                  <div>
                    <div className="text-xs font-black text-[#0f172a]">🏏 Mega Slap Bat (Lv {stealHud.batLevel})</div>
                    <div className="text-[11px] font-semibold text-[#475569]">Tryck [F] för att chocka vakter längre!</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => sendShopBuy('bat')}
                    className="px-3 py-1.5 rounded-lg bg-[#d97706] text-white text-xs font-black cursor-pointer"
                  >
                    ${formatBigNumber(550 * Math.pow(3, stealHud.batLevel))}
                  </button>
                </div>
                <div className="flex items-center justify-between rounded-xl bg-[#faf5ff] border border-[#d8b4fe] px-3 py-2">
                  <div>
                    <div className="text-xs font-black text-[#581c87]">👑 REBIRTH (R{stealHud.rebirths})</div>
                    <div className="text-[11px] font-semibold text-[#6b21a8]">+{stealHud.rebirths + 2}× Inkomst &amp; fler piedestaler!</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => sendShopBuy('rebirth')}
                    className="px-3 py-1.5 rounded-lg bg-[#7c3aed] text-white text-xs font-black cursor-pointer"
                  >
                    ${formatBigNumber(15000 * Math.pow(4, stealHud.rebirths))}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* MULTIPLICATION MAGE DEDICATED STORE MENU */}
        {slug === 'mage-3x3' && mageStoreOpen && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#0f172a]/70 p-3">
            <div className="w-full max-w-md rounded-2xl bg-white border-4 border-[#7c3aed] shadow-2xl p-5 space-y-3">
              <div className="flex items-center justify-between border-b border-[#e2e8f0] pb-2">
                <div>
                  <h3 className="text-base font-black text-[#4c1d95]">🧙 Trolldomsbutiken</h3>
                  <p className="text-xs font-bold text-[#ca8a04]">
                    Dina mynt: 🪙 {getCoins()} · Rike: {mageRealm}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setMageStoreOpen(false)}
                  className="px-2.5 py-1 rounded bg-[#f1f5f9] text-xs font-bold text-[#334155] cursor-pointer"
                >
                  Stäng (Esc)
                </button>
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between rounded-xl bg-[#fff7ed] border border-[#fed7aa] px-3 py-2">
                  <div>
                    <div className="text-xs font-black text-[#0f172a]">🔥 Eldstav</div>
                    <div className="text-[11px] font-semibold text-[#475569]">
                      Ger +5 bonusmynt på varje besvärjelse!
                    </div>
                  </div>
                  {mageStoreInfo.hasWand ? (
                    <span className="px-3 py-1.5 rounded-lg bg-[#16a34a] text-white text-xs font-black">
                      Aktiv ✓
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => sendShopBuy('wand')}
                      className="shrink-0 px-3 py-1.5 rounded-lg bg-[#f97316] hover:bg-[#ea580c] text-white text-xs font-black cursor-pointer"
                    >
                      Köp (20🪙)
                    </button>
                  )}
                </div>
                <div className="flex items-center justify-between rounded-xl bg-[#f0f9ff] border border-[#bae6fd] px-3 py-2">
                  <div>
                    <div className="text-xs font-black text-[#0f172a]">❄️ Is-sköld</div>
                    <div className="text-[11px] font-semibold text-[#475569]">
                      Skyddar mot 1 goblinträff eller fel svar!
                    </div>
                  </div>
                  {mageStoreInfo.hasShield ? (
                    <span className="px-3 py-1.5 rounded-lg bg-[#16a34a] text-white text-xs font-black">
                      Aktiv ✓
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => sendShopBuy('shield')}
                      className="shrink-0 px-3 py-1.5 rounded-lg bg-[#0284c7] hover:bg-[#0369a1] text-white text-xs font-black cursor-pointer"
                    >
                      Köp (25🪙)
                    </button>
                  )}
                </div>
                <div className="flex items-center justify-between rounded-xl bg-[#fefce8] border border-[#fef08a] px-3 py-2">
                  <div>
                    <div className="text-xs font-black text-[#0f172a]">⚡ Blixtstövlar</div>
                    <div className="text-[11px] font-semibold text-[#475569]">
                      Spring 35% snabbare mellan magirunorna!
                    </div>
                  </div>
                  {mageStoreInfo.hasBoots ? (
                    <span className="px-3 py-1.5 rounded-lg bg-[#16a34a] text-white text-xs font-black">
                      Aktiv ✓
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => sendShopBuy('boots')}
                      className="shrink-0 px-3 py-1.5 rounded-lg bg-[#eab308] hover:bg-[#ca8a04] text-white text-xs font-black cursor-pointer"
                    >
                      Köp (35🪙)
                    </button>
                  )}
                </div>
                <div className="flex items-center justify-between rounded-xl bg-[#fef2f2] border border-[#fecaca] px-3 py-2">
                  <div>
                    <div className="text-xs font-black text-[#0f172a]">💖 Helande Dryck</div>
                    <div className="text-[11px] font-semibold text-[#475569]">
                      Återställer +1 liv direkt (upp till maxliv)
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => sendShopBuy('heart')}
                    className="shrink-0 px-3 py-1.5 rounded-lg bg-[#dc2626] hover:bg-[#b91c1c] text-white text-xs font-black cursor-pointer"
                  >
                    Köp (25🪙)
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Proximity Action Prompt for 3rd-Person World Interaction */}
        {proximityHint && (
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10">
            <button
              type="button"
              onClick={sendInteract}
              className="px-4 py-2 rounded-xl bg-[#234f32] hover:bg-[#166534] border-2 border-[#eec45f] text-white text-xs font-extrabold shadow-lg cursor-pointer"
            >
              {proximityHint}
            </button>
          </div>
        )}

        {/* Corner Mini-Map for 3rd-Person Exploration Games */}
        {minimap && (
          <div className="pointer-events-none absolute top-3 right-3 z-10 w-24 h-24 rounded-xl bg-[#0f172a]/90 border-2 border-[#94a3b8] p-1 shadow-lg">
            <svg viewBox="-50 -50 100 100" className="w-full h-full">
              <rect x="-48" y="-48" width="96" height="96" rx="8" fill="#1e293b" />
              {minimap.dots.map((d, idx) => {
                const mx = (d.x / minimap.range) * 44;
                const mz = (d.z / minimap.range) * 44;
                return (
                  <circle key={idx} cx={mx} cy={mz} r={d.size ?? 4} fill={d.color} />
                );
              })}
              <circle
                cx={(minimap.playerX / minimap.range) * 44}
                cy={(minimap.playerZ / minimap.range) * 44}
                r={5.5}
                fill="#ffffff"
                stroke="#37a7e9"
                strokeWidth="2.5"
              />
            </svg>
          </div>
        )}

        {/* Pac-Maze Camera Toggle */}
        {slug === 'pacman-3x3' && (
          <button
            type="button"
            onClick={() => setPacOverheadCam((v) => !v)}
            className="absolute top-3 left-3 z-10 px-3 py-1.5 rounded-lg bg-[#0f172a]/90 border border-[#60a5fa] text-white text-[11px] font-bold cursor-pointer"
          >
            {pacOverheadCam ? 'Kamera: 3D-rygg' : 'Kamera: Översikt'}
          </button>
        )}

        {/* Wealth Milestone Celebration Banner */}
        {wealthMilestone && (
          <div
            className={`pointer-events-none absolute top-16 left-1/2 -translate-x-1/2 z-30 px-5 py-2.5 rounded-2xl border-2 shadow-2xl text-center animate-bounce ${
              wealthMilestone.isInfinite
                ? 'bg-gradient-to-r from-[#f59e0b] via-[#eab308] to-[#10b981] border-[#fef08a] text-[#0f172a]'
                : 'bg-[#0f172a]/95 border-[#facc15] text-white'
            }`}
          >
            <div className="text-sm font-black tracking-wide">{wealthMilestone.title}</div>
            <div className="text-[11px] font-bold opacity-90">{wealthMilestone.subtitle}</div>
          </div>
        )}

        {/* Rebirth Confirmation Warning Modal */}
        {rebirthConfirm && (
          <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#0f172a]/85 p-3">
            <div className="w-full max-w-md rounded-2xl bg-white border-4 border-[#db2777] shadow-2xl p-5 space-y-3 text-left">
              <div className="space-y-1">
                <h3 className="text-base font-black text-[#831843]">{rebirthConfirm.title}</h3>
                <p className="text-xs font-bold text-[#475569]">{rebirthConfirm.subtitle}</p>
              </div>
              <div className="rounded-xl bg-[#fef2f2] border border-[#fecaca] p-3 space-y-1">
                <div className="text-[11px] font-black text-[#991b1b] uppercase">⚠️ Du förlorar:</div>
                <ul className="list-disc pl-4 text-xs font-bold text-[#7f1d1d] space-y-0.5">
                  {rebirthConfirm.loses.map((l) => (
                    <li key={l}>{l}</li>
                  ))}
                </ul>
              </div>
              <div className="rounded-xl bg-[#f0fdf4] border border-[#86efac] p-3 space-y-1">
                <div className="text-[11px] font-black text-[#166534] uppercase">✨ Du får permanent:</div>
                <ul className="list-disc pl-4 text-xs font-bold text-[#14532d] space-y-0.5">
                  {rebirthConfirm.gains.map((g) => (
                    <li key={g}>{g}</li>
                  ))}
                </ul>
              </div>
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setRebirthConfirm(null)}
                  className="px-4 py-2 rounded-xl bg-[#e2e8f0] hover:bg-[#cbd5e1] text-[#334155] text-xs font-black cursor-pointer"
                >
                  Avbryt
                </button>
                <button
                  type="button"
                  onClick={rebirthConfirm.onConfirm}
                  className="px-4 py-2 rounded-xl bg-[#db2777] hover:bg-[#be185d] text-white text-xs font-black cursor-pointer shadow"
                >
                  Ja, gör Rebirth!
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Context Lost Fallback */}
        {contextLost && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#0f172a]/95 text-white text-sm font-bold p-6 text-center">
            3D-grafiken återställs... Klicka på &ldquo;Starta om&rdquo; om vyn inte laddar direkt.
          </div>
        )}
      </div>

      {/* Unified Bottom Controls & World Interaction Bar */}
      {walkable && slug !== 'pacman-3x3' && (
        <div className="flex flex-wrap items-center justify-end gap-1.5 rounded-xl bg-[#f8fcff] border border-[#b6dff7] px-3 py-2">
          {(['ArrowLeft', 'ArrowUp', 'ArrowDown', 'ArrowRight'] as const).map((k) => {
            const label =
              k === 'ArrowLeft' ? '←' : k === 'ArrowUp' ? '↑' : k === 'ArrowDown' ? '↓' : '→';
            return (
              <button
                key={k}
                type="button"
                onPointerDown={() => holdStart(k)}
                onPointerUp={() => holdEnd(k)}
                onPointerLeave={() => holdEnd(k)}
                className="w-8 h-8 rounded-lg bg-[#e8f4fc] hover:bg-[#37a7e9] hover:text-white font-black text-sm cursor-pointer"
              >
                {label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={sendInteract}
            className="px-3 h-8 rounded-lg bg-[#234f32] text-white font-extrabold text-xs cursor-pointer"
          >
            {slug === 'garden-3x3'
              ? 'Meny (E)'
              : slug === 'blocky-3x3'
                ? 'Hugg / Köp'
                : slug === 'tsunami-3x3'
                  ? 'Interagera (E)'
                  : 'Kasta / Köp'}
          </button>
        </div>
      )}

      {slug === 'mage-3x3' && (
        <div className="flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => setMageStoreOpen(true)}
            className="px-4 py-2 rounded-lg bg-[#7c3aed] hover:bg-[#6d28d9] text-white text-xs font-extrabold cursor-pointer shadow-sm"
          >
            🧙 Öppna Trolldomsbutiken (B)
          </button>
        </div>
      )}

      {slug === 'blocky-3x3' && (
        <div className="flex flex-wrap items-center justify-end gap-2 rounded-xl bg-[#f0fdfa] border border-[#5eead4] px-3 py-2">
          <button
            type="button"
            onClick={() => setBlockyStoreOpen(true)}
            className="px-4 py-1.5 rounded-lg bg-[#0d9488] hover:bg-[#0f766e] text-white text-xs font-extrabold cursor-pointer shadow-sm"
          >
            🐾 Djurvän-butiken (B)
          </button>
        </div>
      )}

      {slug === 'garden-3x3' && gardenSave.pets.length > 0 && (
        <div className="flex flex-wrap items-center justify-end gap-2 rounded-xl bg-[#f0fdf4] border border-[#86efac] px-3 py-2 text-xs font-bold text-[#15803d]">
          <span>
            {gardenSave.pets
              .map((p) =>
                p === 'chicken'
                  ? '🐔'
                  : p === 'dog'
                    ? '🐶'
                    : p === 'cow'
                      ? '🐮'
                      : p === 'bee'
                        ? '🐝'
                        : p === 'rabbit'
                          ? '🐰'
                          : p === 'fox'
                            ? '🦊'
                            : p === 'dragon'
                              ? '🐲'
                              : p === 'unicorn'
                                ? '🦄'
                                : p === 'phoenix'
                                  ? '🔥'
                                  : p === 'quantumcat'
                                    ? '🐱'
                                    : '🐢'
              )
              .join(' ')}
          </span>
        </div>
      )}

      {(slug === 'snake-3x3' || slug === 'pacman-3x3') && (
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button type="button" onClick={() => sendVirtualKey('ArrowLeft')} className="px-3.5 py-2 rounded-lg bg-[#e8f4fc] hover:bg-[#37a7e9] hover:text-white font-extrabold text-xs cursor-pointer">← Vänster</button>
          <button type="button" onClick={() => sendVirtualKey('ArrowUp')} className="px-3.5 py-2 rounded-lg bg-[#e8f4fc] hover:bg-[#37a7e9] hover:text-white font-extrabold text-xs cursor-pointer">↑ Upp</button>
          <button type="button" onClick={() => sendVirtualKey('ArrowDown')} className="px-3.5 py-2 rounded-lg bg-[#e8f4fc] hover:bg-[#37a7e9] hover:text-white font-extrabold text-xs cursor-pointer">↓ Ner</button>
          <button type="button" onClick={() => sendVirtualKey('ArrowRight')} className="px-3.5 py-2 rounded-lg bg-[#e8f4fc] hover:bg-[#37a7e9] hover:text-white font-extrabold text-xs cursor-pointer">Höger →</button>
          {slug === 'snake-3x3' && (
            <button
              type="button"
              onClick={() => sendInteract()}
              className="px-4 py-2 rounded-lg bg-[#06b6d4] hover:bg-[#0891b2] text-white font-black text-xs cursor-pointer shadow"
            >
              💨 Turbo Boost (Mellanslag)
            </button>
          )}
        </div>
      )}

      {slug === 'invaders-3x3' && (
        <div className="flex items-center justify-center gap-2">
          <button type="button" onClick={() => sendVirtualKey('ArrowLeft')} className="px-4 py-2 rounded-lg bg-[#e8f4fc] hover:bg-[#37a7e9] hover:text-white font-extrabold text-xs cursor-pointer">← Vänster</button>
          <button type="button" onClick={() => sendVirtualKey(' ')} className="px-6 py-2 rounded-lg bg-[#4f46e5] text-white font-extrabold text-xs cursor-pointer">Skjut laser</button>
          <button type="button" onClick={() => sendVirtualKey('ArrowRight')} className="px-4 py-2 rounded-lg bg-[#e8f4fc] hover:bg-[#37a7e9] hover:text-white font-extrabold text-xs cursor-pointer">Höger →</button>
        </div>
      )}

      {slug === 'tsunami-3x3' && (
        <div className="flex flex-wrap items-center justify-end gap-2 rounded-xl bg-[#e0f2fe] border border-[#7dd3fc] px-3 py-2">
          <button
            type="button"
            onClick={() => sendVirtualKey(' ')}
            className="px-3 py-1.5 rounded-lg bg-[#0284c7] hover:bg-[#0369a1] text-white text-xs font-black cursor-pointer"
          >
            🦘 Hoppa (Mellanslag)
          </button>
          <button
            type="button"
            onClick={() => setTsunamiMenu('shop')}
            className="px-3.5 py-1.5 rounded-lg bg-[#f59e0b] hover:bg-[#d97706] text-white text-xs font-black cursor-pointer"
          >
            🏪 Bas &amp; Strandbutik
          </button>
        </div>
      )}

      {slug === 'steal-brainrot-3x3' && (
        <div className="flex flex-wrap items-center justify-end gap-2 rounded-xl bg-[#fdf2f8] border border-[#f9a8d4] px-3 py-2">
          <button
            type="button"
            onClick={() => sendVirtualKey('e')}
            className="px-3 py-1.5 rounded-lg bg-[#16a34a] hover:bg-[#15803d] text-white text-xs font-black cursor-pointer"
          >
            🤝 Köp / Stjäl / Lås (E)
          </button>
          <button
            type="button"
            onClick={() => sendVirtualKey('f')}
            className="px-3 py-1.5 rounded-lg bg-[#dc2626] hover:bg-[#b91c1c] text-white text-xs font-black cursor-pointer"
          >
            🏏 Slap Bat (F)
          </button>
          <button
            type="button"
            onClick={() => setStealShopOpen(true)}
            className="px-3.5 py-1.5 rounded-lg bg-[#ec4899] hover:bg-[#db2777] text-white text-xs font-black cursor-pointer"
          >
            🏪 Steal Butik &amp; Rebirth (B)
          </button>
        </div>
      )}

      {(slug === 'runner-3x3' || slug === 'highway-3x3') && (
        <div className="flex flex-wrap items-center justify-center gap-1.5 rounded-xl bg-[#f8fcff] border border-[#b6dff7] px-3 py-2">
          <button type="button" onClick={() => sendVirtualKey('ArrowLeft')} className="px-3.5 py-2 rounded-lg bg-[#e8f4fc] hover:bg-[#37a7e9] hover:text-white font-extrabold text-xs cursor-pointer">← Byt bana</button>
          {slug === 'runner-3x3' && (
            <>
              <button type="button" onClick={() => sendVirtualKey(' ')} className="px-3.5 py-2 rounded-lg bg-[#f59e0b] hover:bg-[#d97706] text-white font-extrabold text-xs cursor-pointer">Hoppa (Mellanslag)</button>
              <button type="button" onClick={() => sendVirtualKey('ArrowDown')} className="px-3.5 py-2 rounded-lg bg-[#8b5cf6] hover:bg-[#7c3aed] text-white font-extrabold text-xs cursor-pointer">↓ Rulla (S)</button>
              <button type="button" onClick={() => sendVirtualKey('h')} className="px-3.5 py-2 rounded-lg bg-[#06b6d4] hover:bg-[#0891b2] text-white font-extrabold text-xs cursor-pointer">🛹 Hoverboard (H)</button>
            </>
          )}
          {slug === 'highway-3x3' && (
            <button type="button" onClick={() => sendVirtualKey('shift')} className="px-3.5 py-2 rounded-lg bg-[#06b6d4] hover:bg-[#0891b2] text-white font-extrabold text-xs cursor-pointer">⚡ Nitro Boost (Shift/N)</button>
          )}
          <button type="button" onClick={() => sendVirtualKey('ArrowRight')} className="px-3.5 py-2 rounded-lg bg-[#e8f4fc] hover:bg-[#37a7e9] hover:text-white font-extrabold text-xs cursor-pointer">Byt bana →</button>
        </div>
      )}

      {slug === 'flappy-3x3' && (
        <div className="flex items-center justify-center">
          <button
            type="button"
            onClick={() => sendVirtualKey(' ')}
            className="px-8 py-2.5 rounded-xl bg-[#16a34a] hover:bg-[#15803d] text-white font-black text-sm shadow cursor-pointer"
          >
            Flaxa upp! (Klicka / Mellanslag)
          </button>
        </div>
      )}

      {slug === 'blockdrop-3x3' && (
        <div className="flex flex-wrap items-center justify-center gap-1.5 rounded-xl bg-[#eff6ff] border border-[#93c5fd] px-3 py-2">
          <button type="button" onClick={() => sendVirtualKey('ArrowLeft')} className="px-3 py-2 rounded-lg bg-[#e8f4fc] hover:bg-[#37a7e9] hover:text-white font-extrabold text-xs cursor-pointer">← Vänster</button>
          <button type="button" onClick={() => sendVirtualKey('ArrowUp')} className="px-3.5 py-2 rounded-lg bg-[#a855f7] hover:bg-[#9333ea] text-white font-extrabold text-xs cursor-pointer">🔄 Rotera (W/Upp)</button>
          <button type="button" onClick={() => sendVirtualKey('c')} className="px-3.5 py-2 rounded-lg bg-[#06b6d4] hover:bg-[#0891b2] text-white font-extrabold text-xs cursor-pointer">📦 Spara (C)</button>
          <button type="button" onClick={() => sendVirtualKey(' ')} className="px-4 py-2 rounded-lg bg-[#2563eb] hover:bg-[#1d4ed8] text-white font-extrabold text-xs cursor-pointer">Släpp ner!</button>
          <button type="button" onClick={() => sendVirtualKey('ArrowRight')} className="px-3 py-2 rounded-lg bg-[#e8f4fc] hover:bg-[#37a7e9] hover:text-white font-extrabold text-xs cursor-pointer">Höger →</button>
        </div>
      )}

      {slug === 'breaker-3x3' && (
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onPointerDown={() => holdStart('ArrowLeft')}
            onPointerUp={() => holdEnd('ArrowLeft')}
            onPointerLeave={() => holdEnd('ArrowLeft')}
            className="px-5 py-2 rounded-lg bg-[#e8f4fc] hover:bg-[#37a7e9] hover:text-white font-extrabold text-xs cursor-pointer"
          >
            ← Flytta racket
          </button>
          <button
            type="button"
            onClick={() => sendInteract()}
            className="px-6 py-2 rounded-lg bg-[#ef4444] hover:bg-[#dc2626] text-white font-black text-xs cursor-pointer shadow"
          >
            🔴 Skjut Laser (Mellanslag)
          </button>
          <button
            type="button"
            onPointerDown={() => holdStart('ArrowRight')}
            onPointerUp={() => holdEnd('ArrowRight')}
            onPointerLeave={() => holdEnd('ArrowRight')}
            className="px-5 py-2 rounded-lg bg-[#e8f4fc] hover:bg-[#37a7e9] hover:text-white font-extrabold text-xs cursor-pointer"
          >
            Flytta racket →
          </button>
        </div>
      )}

      {/* Bottom Quick Controls for the 6 Newest 3D Games */}
      {(slug === 'obby-3x3' ||
        slug === 'speedescape-3x3' ||
        slug === 'duck-3x3' ||
        slug === 'spoinky-3x3' ||
        slug === 'eggs-3x3' ||
        slug === 'pandaresort-3x3') && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-end gap-1.5 rounded-xl bg-[#f8fcff] border border-[#b6dff7] px-3 py-2">
            {slug !== 'pandaresort-3x3' && (
              <button
                type="button"
                onClick={() => sendVirtualKey(' ')}
                className="px-3.5 py-2 rounded-lg bg-[#f59e0b] hover:bg-[#d97706] text-white font-extrabold text-xs cursor-pointer"
              >
                🦘 Hoppa (Mellanslag)
              </button>
            )}
            {(slug === 'eggs-3x3' || slug === 'pandaresort-3x3') && (
              <button
                type="button"
                onClick={sendInteract}
                className="px-3.5 py-2 rounded-lg bg-[#16a34a] hover:bg-[#15803d] text-white font-extrabold text-xs cursor-pointer"
              >
                {slug === 'eggs-3x3' ? '🥚 Lämna / Lås upp (E)' : '🐼 Servera (E)'}
              </button>
            )}
          </div>

          {slug === 'pandaresort-3x3' && resortHud && (
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {resortHud.buildings.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => sendShopBuy(b.id)}
                  className="rounded-xl bg-[#ecfdf5] hover:bg-[#d1fae5] border-2 border-[#34d399] px-2.5 py-2 text-left cursor-pointer"
                >
                  <div className="text-[11px] font-black text-[#064e3b] truncate">
                    {b.name} (Lv {b.level}/3)
                  </div>
                  <div className="text-[10px] font-bold text-[#047857]">
                    {b.level >= 3 ? 'MAX ✓' : `Bygg: ${b.nextCost} 🎍`}
                  </div>
                </button>
              ))}
            </div>
          )}

          {slug === 'eggs-3x3' && eggsHud && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#fffbeb] border border-[#fde68a] px-3 py-2">
              <span className="text-xs font-black text-[#78350f]">
                🥚 Ägg-mynt: {eggsHud.eggCoins} · Korg: {eggsHud.carrying}/{eggsHud.capacity}
                {eggsHud.cloakLeft > 0 ? ` · 👻 Osynlig: ${eggsHud.cloakLeft}s` : ''}
              </span>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => sendShopBuy('boots')}
                  className="px-3 py-1.5 rounded-lg bg-[#f59e0b] hover:bg-[#d97706] text-white text-xs font-black cursor-pointer"
                >
                  👟 Snabbare ({30 * Math.pow(2, eggsHud.bootsLv)}🥚)
                </button>
                <button
                  type="button"
                  onClick={() => sendShopBuy('bag')}
                  className="px-3 py-1.5 rounded-lg bg-[#16a34a] hover:bg-[#15803d] text-white text-xs font-black cursor-pointer"
                >
                  🧺 +3 Korg ({40 * Math.pow(2, eggsHud.bagLv)}🥚)
                </button>
                <button
                  type="button"
                  onClick={() => sendShopBuy('cloak')}
                  className="px-3 py-1.5 rounded-lg bg-[#7c3aed] hover:bg-[#6d28d9] text-white text-xs font-black cursor-pointer"
                >
                  👻 Osynlighetsmantel (50🥚)
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Bottom Action Controls for Fishing / Tower / Colorjump (no math under screen!) */}
      {(slug === 'fishing-3x3' || slug === 'tower-3x3' || slug === 'colorjump-3x3') && (
        <div className="flex flex-wrap items-center justify-end gap-1.5 rounded-xl bg-[#f8fcff] border border-[#b6dff7] px-3 py-2">
          {slug === 'fishing-3x3' && (
            <>
              <button
                type="button"
                onClick={sendInteract}
                className="px-3.5 py-2 rounded-lg bg-[#0284c7] hover:bg-[#0369a1] text-white font-extrabold text-xs cursor-pointer"
              >
                {moreHud?.fishingState === 'bite' ? '🎣 DRA UPP FISK! (E)' : '🎣 Kasta / Sälj (E)'}
              </button>
              <button
                type="button"
                onClick={() => sendShopBuy('sell')}
                className="px-3 py-2 rounded-lg bg-[#16a34a] hover:bg-[#15803d] text-white font-extrabold text-xs cursor-pointer"
              >
                💰 Sälj Fisk
              </button>
              <button
                type="button"
                onClick={() => sendShopBuy('rod')}
                className="px-3 py-2 rounded-lg bg-[#f59e0b] hover:bg-[#d97706] text-white font-extrabold text-xs cursor-pointer"
              >
                ⬆️ Uppgradera Spö
              </button>
            </>
          )}
          {slug === 'tower-3x3' && (
            <>
              <button
                type="button"
                onClick={sendInteract}
                className="px-3.5 py-2 rounded-lg bg-[#7c3aed] hover:bg-[#6d28d9] text-white font-extrabold text-xs cursor-pointer"
              >
                🗼 Bygg Kanon (E · 40🪙)
              </button>
              <button
                type="button"
                onClick={() => sendShopBuy('wave')}
                className="px-3 py-2 rounded-lg bg-[#dc2626] hover:bg-[#b91c1c] text-white font-extrabold text-xs cursor-pointer"
              >
                ⚔️ Nästa våg
              </button>
            </>
          )}
          {slug === 'colorjump-3x3' && (
            <button
              type="button"
              onClick={() => sendVirtualKey(' ')}
              className="px-4 py-2 rounded-lg bg-[#f59e0b] hover:bg-[#d97706] text-white font-extrabold text-xs cursor-pointer"
            >
              🦘 Hoppa (Mellanslag)
            </button>
          )}
        </div>
      )}
    </div>
  );
}
