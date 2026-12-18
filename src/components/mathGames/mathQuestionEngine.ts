import { scopedStorageKey } from './avatarStore';

export type MathGameSlug =
  | 'runner-3x3'
  | 'highway-3x3'
  | 'tsunami-3x3'
  | 'mage-3x3'
  | 'garden-3x3'
  | 'blocky-3x3'
  | 'snake-3x3'
  | 'flappy-3x3'
  | 'invaders-3x3'
  | 'pacman-3x3'
  | 'blockdrop-3x3'
  | 'breaker-3x3'
  | 'obby-3x3'
  | 'eggs-3x3'
  | 'pandaresort-3x3'
  | 'speedescape-3x3'
  | 'duck-3x3'
  | 'spoinky-3x3'
  | 'memory-3x3'
  | 'fishing-3x3'
  | 'tower-3x3'
  | 'colorjump-3x3'
  | 'steal-brainrot-3x3';

export type MathGameCategory = 'classic-math' | 'famous-edition';

export interface MathGameMeta {
  slug: MathGameSlug;
  title: string;
  category: MathGameCategory;
  categoryLabel: string;
  description: string;
  goalTip: string;
  controls: string;
  accentColor: string;
}

export type DifficultyLevel = 'easy' | 'medium' | 'hard';

export interface DifficultyConfig {
  id: DifficultyLevel;
  label: string;
  desc: string;
  timeMult: number;
  speedMult: number;
  coinMult: number;
}

export const DIFFICULTY_SETTINGS: Record<DifficultyLevel, DifficultyConfig> = {
  easy: {
    id: 'easy',
    label: 'Lätt',
    desc: 'Bra betänketid (14s) & lugnt tempo',
    timeMult: 1.35,
    speedMult: 0.85,
    coinMult: 1
  },
  medium: {
    id: 'medium',
    label: 'Medel',
    desc: 'Skärpt tid (9s) & snabbare hinder',
    timeMult: 0.85,
    speedMult: 1.12,
    coinMult: 1.25
  },
  hard: {
    id: 'hard',
    label: 'Svår',
    desc: 'Extrem press (5s) & snabba faror · 2.5x mynt!',
    timeMult: 0.48,
    speedMult: 1.6,
    coinMult: 2.5
  }
};

export interface MathQuestion {
  a: number;
  b: number;
  answer: number;
  choices: number[];
}

export const MATH_GAME_CATALOG: MathGameMeta[] = [
  {
    slug: 'runner-3x3',
    title: 'Speed Runner',
    category: 'classic-math',
    categoryLabel: 'Äventyrsspel',
    description: 'Snabb löpning i 3D! Tågramper upp på taken, låga skyltar att rulla under, jagande Vakt & Hund, Jetpack, Super Sneakers, Magnet & Hoverboard!',
    goalTip: 'Mål & Grejer: Spring upp på tågtak via ramper, rulla under skyltar (S/↓), flyg med Jetpack, ta Super Sneakers & Magnet eller aktivera Hoverboard (H)!',
    controls: '← / → för bana · Mellanslag hoppa · ↓ / S rulla · H Hoverboard',
    accentColor: '#16a34a'
  },
  {
    slug: 'highway-3x3',
    title: 'Highway Racer',
    category: 'classic-math',
    categoryLabel: 'Äventyrsspel',
    description: 'Neonracing i 3D! Tunga långtradare, polisens vägspärrar, Nitro-flaskor, gula Turbo-plattor & dubbel polisjakt upp till Heat 5!',
    goalTip: 'Mål & Grejer: Väja för långtradare & polisspärrar, plocka Nitro-flaskor, kör över gula Turbo-plattor och bränn iväg från dubbla polisbilar med Shift/N!',
    controls: '← / → för körfält · Shift / N för Nitro Turbo Boost',
    accentColor: '#ea580c'
  },
  {
    slug: 'tsunami-3x3',
    title: 'Tsunami Escape',
    category: 'classic-math',
    categoryLabel: 'Äventyrsspel',
    description: 'Enorm 146m-bana i 3D med 8 sällsyntheter (Noobini till Dragon Cannelloni!), Lucky Blocks, 5 vågor, mutationer & Rebirth!',
    goalTip: 'Mål & Grejer: Spring förbi zonportarna (Common -> Divine), göm dig i gröna skyddsgropar från Mega-Tsunami & Lavavågor, samla Lucky Blocks och gör Rebirth för 2× inkomst!',
    controls: 'WASD / Piltangenter för att springa · Mellanslag för att hoppa · E vid bas, energi & butik',
    accentColor: '#0284c7'
  },
  {
    slug: 'mage-3x3',
    title: 'Multiplication Mage',
    category: 'classic-math',
    categoryLabel: 'Äventyrsspel',
    description: 'Magisk borgstrid i 3D! Parera det målsökande röda energiklotet mot Goblinkungen, öppna kistor och uppgradera din magiker!',
    goalTip: 'Mål & Grejer: Lös magirunor eller parera energiklotet med Mellanslag/E (+25p) för att knuffa tillbaka Goblinkungen & köpa Eldstav / Is-sköld!',
    controls: 'WASD / Piltangenter · Mellanslag/E för att parera energiklotet · Klicka på runa',
    accentColor: '#7c3aed'
  },
  {
    slug: 'garden-3x3',
    title: 'Sunny Garden',
    category: 'classic-math',
    categoryLabel: 'Äventyrsspel',
    description: 'Stor bondgård i 3D! Börja med 5🪙 Morot & 10🪙 Jordgubbe upp till biljarder, fånga väder-mutationer (×50 Regnbåge!) & lös gångertabellen!',
    goalTip: 'Mål & Grejer: Köp frön (5 → Biljarder) -> klicka på en ruta & lös gångertabellen för att plantera, vattna & skörda! Regn, Snö & Regnbågsstorm ger värdefulla mutationer (upp till ×50) till Marknaden.',
    controls: 'WASD / Piltangenter eller klicka för att gå · E / Mellanslag / Klick öppnar meny vid ruta & butik',
    accentColor: '#65a30d'
  },
  {
    slug: 'blocky-3x3',
    title: 'Blocky Miner',
    category: 'classic-math',
    categoryLabel: 'Äventyrsspel',
    description: 'Stor kubvärld i 3D! Glödande portal, lavapöl, sällsynta Diamant/Smaragd/Ancient Debris-ådror, Netheritehacka och farliga varelser!',
    goalTip: 'Mål & Grejer: Utforska den stora gruvan, bryt sällsynta bonusådror, smid Netheritehacka i butiken och desarmera smygande faror (E/Mellanslag)!',
    controls: 'WASD / Piltangenter för att gå · Mellanslag / E för att hugga & desarmera',
    accentColor: '#0d9488'
  },
  {
    slug: 'snake-3x3',
    title: 'Math Snake 3D',
    category: 'famous-edition',
    categoryLabel: 'Arkadklassiker',
    description: 'Stor orm-arena i 3D (35×27)! Röda laserväggar, 42 lysande matklot, 4 namngivna AI-ormar (CrimsonBoa, NeonViper...) som sprängs i gyllene loot & Turbo Boost!',
    goalTip: 'Mål & Grejer: Skär av rival-ormarna med Turbo Boost (Mellanslag) så de sprängs till gyllene loot-klot (+50p) utan att krocka i de röda laserväggarna!',
    controls: 'Piltangenter / WASD för att styra · Mellanslag / Shift för Turbo Boost',
    accentColor: '#15803d'
  },
  {
    slug: 'flappy-3x3',
    title: 'Flappy Sky',
    category: 'famous-edition',
    categoryLabel: 'Arkadklassiker',
    description: 'Flygande fågeläventyr i 3D! Skiftande och rörliga gröna rör, Dag -> Solnedgång -> Natt-himmel, stadssiluett & 2× bonusmynt!',
    goalTip: 'Mål & Grejer: Flaxa genom rätt sifferlucka i de skiftande rören, ta 2× bonusmynt och se himlen växla från dag till solnedgång och natt!',
    controls: 'Mellanslag / ↑ / Klicka för att flaxa',
    accentColor: '#eab308'
  },
  {
    slug: 'invaders-3x3',
    title: 'Space Defenders 3D',
    category: 'famous-edition',
    categoryLabel: 'Arkadklassiker',
    description: 'Rymdstrid i 3D! 16-skepps armada med 2-HP Kommendörer, dykande rymdskepp, bunkrar & Dubbel-Laser från Mystery UFOt!',
    goalTip: 'Mål & Grejer: Skjut ner Mystery UFOt för 9s Dubbel-Laser, stoppa dykande rymdskepp (+45p) och träffa rätt svars-UFO!',
    controls: '← / → + Mellanslag eller klicka för att skjuta',
    accentColor: '#4f46e5'
  },
  {
    slug: 'pacman-3x3',
    title: 'Pac-Maze 3D',
    category: 'famous-edition',
    categoryLabel: 'Arkadklassiker',
    description: 'Labyrintjakt i 3D! Warp-tunnlar, snabba spöken, spökögon som flyr hem till spökhuset, Kraftpiller & nivåfrukter upp till Melon!',
    goalTip: 'Mål: Ät Kraftpiller för att jaga blå spöken (deras ögon flyr hem!), samla nivåfrukter (Körsbär -> Melon) och välj rätt produkt!',
    controls: 'Piltangenter / WASD eller riktningsknappar · Använd sidotunnlarna för att warpa!',
    accentColor: '#d97706'
  },
  {
    slug: 'blockdrop-3x3',
    title: 'Block Drop 3D',
    category: 'famous-edition',
    categoryLabel: 'Arkadklassiker',
    description: 'Riktig 8×12 fallande block i 3D! 7 klassiska blockformer, spara bit (Hold C), NÄSTA-förhandsvisning, ghost-skugga & radrensning!',
    goalTip: 'Mål & Grejer: Rensa hela vågräta rader för Radbonus (+30p), spara bit med C/Shift, se NÄSTA-biten och landa i rätt svarsfack!',
    controls: '← / → flytta · W / Upp rotera · C / Shift spara bit · Mellanslag släpp ner',
    accentColor: '#2563eb'
  },
  {
    slug: 'breaker-3x3',
    title: 'Brick Breaker 3D',
    category: 'famous-edition',
    categoryLabel: 'Arkadklassiker',
    description: 'Klosskrossare i 3D! 35-klossars fästning över flera banor med pansarklossar (2–3 träffar), sprängande TNT-klossar, [L] Laser, [M] Multi-boll, [E] Bred & [F] Eldklot!',
    goalTip: 'Mål & Grejer: Krossa Silver/Guld-klossar & kedjespräng TNT, fånga kraftkapslar ([L] Laser, [M] 3× Boll, [E] Bred, [F] Eldklot) och skjut med Mellanslag!',
    controls: 'Mus / ← / → styr paddeln · Mellanslag skjuter laserkanoner',
    accentColor: '#dc2626'
  },
  {
    slug: 'obby-3x3',
    title: 'Obby Parkour 3D',
    category: 'classic-math',
    categoryLabel: 'Äventyrsspel',
    description: 'Parkour-bana i 3D över molnen! Hoppa över snurrande laserbommar, rörliga plattformar, hoppmattor och lås upp Checkpoint-portar med multiplikation!',
    goalTip: 'Mål & Grejer: Spring & hoppa (Mellanslag) över hinder utan att ramla ner! Gå igenom rätt svarsport vid varje Checkpoint för att spara och ta pokalen!',
    controls: 'WASD / Piltangenter för att springa · Mellanslag hoppa · Klicka/1-3 på portar',
    accentColor: '#ec4899'
  },
  {
    slug: 'eggs-3x3',
    title: 'Egg Hunter 3D',
    category: 'classic-math',
    categoryLabel: 'Äventyrsspel',
    description: 'Äggjakt i 3D! Smyg förbi patrullerande gårdsvakter, lås upp hemliga bon med gångertabellen, samla Guld- & Regnbågsägg och lämna dem i Din Korg!',
    goalTip: 'Mål & Grejer: Hämta sällsynta ägg runt ön (aktsam för röda vaktsvep!), lös multiplikationslås på låsta bon och spring hem till Korgen för att sälja & uppgradera!',
    controls: 'WASD / Piltangenter eller klicka · E / Mellanslag vid bo, korg & butik',
    accentColor: '#f59e0b'
  },
  {
    slug: 'pandaresort-3x3',
    title: 'Panda Resort 3D',
    category: 'classic-math',
    categoryLabel: 'Äventyrsspel',
    description: 'Bygg & driv ditt eget Panda-resort i 3D! Servera söta pandagäster med gångertabellen, tjäna Bambu-mynt och bygg Bambukafé, Spa, Stugor & Zen-pagod!',
    goalTip: 'Mål & Grejer: Lös pandornas beställningar (E eller klicka), samla Bambu-mynt i kassan och bygg & uppgradera alla 5 attraktioner till 5 stjärnor!',
    controls: 'WASD / Piltangenter för att gå · E / Klicka på Panda, Kassa eller Resortbutik',
    accentColor: '#10b981'
  },
  {
    slug: 'speedescape-3x3',
    title: 'Speed Escape 3D',
    category: 'famous-edition',
    categoryLabel: 'Arkadklassiker',
    description: 'Fartfylld godis- & neon-escape i 3D! Lös gångertabellen för att levla upp din Springfart och rusa över gigantiska banor & hinder till Pokalvalvet!',
    goalTip: 'Mål & Grejer: Svara rätt på multiplikationer för högre Fart-nivå (Lv 1→25+), hoppa över rullande godisklot & laserhinder och nå målportalen!',
    controls: 'WASD / Piltangenter för att springa · Mellanslag hoppa · 1-3 för fartboost',
    accentColor: '#06b6d4'
  },
  {
    slug: 'duck-3x3',
    title: 'Storm Duck 3D',
    category: 'famous-edition',
    categoryLabel: 'Arkadklassiker',
    description: 'Spela som Äventyrsankan i 3D! Vagga över öar & broar i åskstormen, lös skattkistor för 3 magiska nycklar & öppna Tempeldörren!',
    goalTip: 'Mål & Grejer: Undvik blixtmoln & virvlar, samla 3 magiska nycklar genom att välja rätt skattkista och gå genom den gyllene Tempeldörren till nästa ö!',
    controls: 'WASD / Piltangenter eller klicka på öarna · Mellanslag kvack-hopp · 1-3 nyckelsvar',
    accentColor: '#eab308'
  },
  {
    slug: 'spoinky-3x3',
    title: 'Portal Bounce 3D',
    category: 'famous-edition',
    categoryLabel: 'Arkadklassiker',
    description: 'Studsa i en kosmisk portal-arena i 3D! Flyg på fjäderplattor, ta stjärnkristaller, väj för studsbumprar och hoppa in i rätt svarsportal!',
    goalTip: 'Mål & Grejer: Använd lysande studs-plattor för att flyga över arenan och hoppa in i rymdportalen som visar rätt produkt för att warpa vidare!',
    controls: 'WASD / Piltangenter · Mellanslag extra studs · 1-4 för snabbportal',
    accentColor: '#8b5cf6'
  },
  {
    slug: 'memory-3x3',
    title: 'Memory Match 3D',
    category: 'famous-edition',
    categoryLabel: 'Arkadklassiker',
    description: 'Magiskt 3D-kortbord! Vänd på 3D-kort och para ihop multiplikationer (t.ex. 6×7) med rätt svar (42) för höga kombopoäng!',
    goalTip: 'Mål & Grejer: Gå fram till eller klicka på två 3D-kort för att vända dem. Para ihop frågekort med svarskort för att rensa brädet!',
    controls: 'WASD / Piltangenter eller klicka på kort · E / Mellanslag vänder kortet',
    accentColor: '#6366f1'
  },
  {
    slug: 'fishing-3x3',
    title: 'Fishing Island 3D',
    category: 'classic-math',
    categoryLabel: 'Äventyrsspel',
    description: 'Avkopplande fiskeö i 3D! Kasta ut spöt från bryggan, fånga allt från Guldfisk till Kosmisk Val genom att svara snabbt, och uppgradera ditt fiskespö!',
    goalTip: 'Mål & Grejer: Gå ut på träbryggan, tryck Mellanslag/E eller klicka för att kasta & kroka fisk, sälj fångsten i fiskeboden och köp Guld- eller Plasma-spö!',
    controls: 'WASD / Piltangenter · Mellanslag / E / Klick kasta & dra upp · Besök Fiskebod',
    accentColor: '#0ea5e9'
  },
  {
    slug: 'tower-3x3',
    title: 'Tower Defense 3D',
    category: 'famous-edition',
    categoryLabel: 'Arkadklassiker',
    description: 'Försvara slottet i 3D! Lös multiplikationer för att bygga Kanon-, Laser- & Trollkarlstorn längs vägen och spräng vågor av Goblins!',
    goalTip: 'Mål & Grejer: Välj en tornplats & svara rätt för att bygga eller uppgradera försvarstorn längs stigen innan Goblins når din borgport!',
    controls: 'Klicka på plattor/knappar eller 1-4 för att bygga/uppgradera · Mellanslag supervåg',
    accentColor: '#f97316'
  },
  {
    slug: 'colorjump-3x3',
    title: 'Neon Hop 3D',
    category: 'classic-math',
    categoryLabel: 'Äventyrsspel',
    description: 'Vertikalt neon-hopp i 3D! Klättra uppåt plattform för plattform, välj plattformen med rätt multiplikationstal och flyg förbi lasrar upp i rymden!',
    goalTip: 'Mål & Grejer: Hoppa upp till rätt svarsplattform innan neon-golvet stiger under dig. Samla stjärnfjädrar för dubbelhopp!',
    controls: 'A / D / Piltangenter · Mellanslag / W för höghopp · 1-3 snabbval',
    accentColor: '#e11d48'
  },
  {
    slug: 'steal-brainrot-3x3',
    title: 'Steal a Brainrot 3D',
    category: 'classic-math',
    categoryLabel: 'Äventyrsspel',
    description: '1-till-1 Steal a Brainrot i 3D! Rött rullband, bas med cyan lasersköld, 3 rivalbaser att stjäla ifrån, Base Lock, Slap Bat, Rebirth & Ahmad-specials! Sällsynta Brainrots ger svårare gångertabell!',
    goalTip: 'Mål & Grejer: Köp Brainrots från röda bandet eller smyg in i rivalernas baser och stjäl deras bästa (inklusive Ahmad-specials)! Ju ovanligare Brainrot desto svårare gångertabell får du lösa.',
    controls: 'WASD / Piltangenter · E köpa/stjäla/låsa · F Slap Bat · Q Speed Coil · Mellanslag hoppa',
    accentColor: '#ec4899'
  }
];

export function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function generateMathQuestion(
  selectedTables: number[],
  choiceCount = 3,
  opts?: { avoidAnswer?: number }
): MathQuestion {
  const validTables = selectedTables.filter((n) => Number.isFinite(n) && n >= 1 && n <= 12);
  const pool = validTables.length > 0 ? validTables : [2, 3, 4, 5, 6, 7, 8, 9, 10];
  let table = pool[Math.floor(Math.random() * pool.length)];
  let other = Math.floor(Math.random() * 10) + 1;
  if (opts?.avoidAnswer !== undefined && pool.length * 10 > 1) {
    for (let retry = 0; retry < 5 && table * other === opts.avoidAnswer; retry++) {
      table = pool[Math.floor(Math.random() * pool.length)];
      other = Math.floor(Math.random() * 10) + 1;
    }
  }
  const swap = Math.random() < 0.45;
  const a = swap ? other : table;
  const b = swap ? table : other;
  const answer = a * b;
  const targetCount = Math.max(2, Math.floor(choiceCount));

  const candidates = new Set<number>([answer]);
  const nearOffsets = shuffleArray([
    answer + 1,
    Math.max(1, answer - 1),
    answer + 2,
    Math.max(1, answer - 2),
    (a + 1) * b,
    Math.max(1, (a - 1) * b),
    a * (b + 1),
    Math.max(1, a * (b - 1)),
    answer + table,
    Math.max(1, answer - table),
    answer + 4,
    Math.max(1, answer - 4),
    answer + 6,
    Math.max(1, answer - 6),
    answer + 10
  ]);

  for (const val of nearOffsets) {
    if (candidates.size >= targetCount) break;
    if (Number.isInteger(val) && val > 0 && val !== answer) {
      candidates.add(val);
    }
  }

  let fallback = 1;
  while (candidates.size < targetCount) {
    const up = answer + fallback;
    if (!candidates.has(up)) candidates.add(up);
    if (candidates.size < targetCount && answer - fallback > 0) {
      const down = answer - fallback;
      if (!candidates.has(down)) candidates.add(down);
    }
    fallback++;
  }

  const finalChoices = Array.from(candidates).slice(0, targetCount);
  if (!finalChoices.includes(answer)) {
    finalChoices[0] = answer;
  }

  return {
    a,
    b,
    answer,
    choices: shuffleArray(finalChoices)
  };
}

export type ScaledDifficultyTier = 'easy' | 'medium' | 'hard' | 'ultra';

/**
 * Generates a multiplication problem scaled directly to Brainrot / Seed rarity:
 * - easy (Common / Bad): 1× to 5× (factors 1..6)
 * - medium (Rare / Epic): 3× to 9× (factors 2..10)
 * - hard (Legendary / Mythic / God): 7× to 12× (factors 4..12)
 * - ultra (Secret / OG / Ahmad Custom): 11× to 22× (factors 6..15)
 */
export function generateScaledMathQuestion(
  tier: ScaledDifficultyTier,
  choiceCount = 4,
  opts?: { avoidAnswer?: number }
): MathQuestion {
  const pool =
    tier === 'easy'
      ? [1, 2, 3, 4, 5]
      : tier === 'medium'
        ? [3, 4, 5, 6, 7, 8, 9]
        : tier === 'hard'
          ? [7, 8, 9, 10, 11, 12]
          : [11, 12, 13, 14, 15, 16, 18, 20, 22];

  const minOther = tier === 'easy' ? 1 : tier === 'medium' ? 2 : tier === 'hard' ? 4 : 6;
  const maxOther = tier === 'easy' ? 6 : tier === 'medium' ? 10 : tier === 'hard' ? 12 : 15;

  let table = pool[Math.floor(Math.random() * pool.length)];
  let other = minOther + Math.floor(Math.random() * (maxOther - minOther + 1));

  if (opts?.avoidAnswer !== undefined) {
    for (let retry = 0; retry < 6 && table * other === opts.avoidAnswer; retry++) {
      table = pool[Math.floor(Math.random() * pool.length)];
      other = minOther + Math.floor(Math.random() * (maxOther - minOther + 1));
    }
  }

  const swap = Math.random() < 0.45;
  const a = swap ? other : table;
  const b = swap ? table : other;
  const answer = a * b;
  const targetCount = Math.max(2, Math.floor(choiceCount));

  const candidates = new Set<number>([answer]);
  const offsets = shuffleArray([
    answer + 2,
    Math.max(1, answer - 2),
    answer + table,
    Math.max(1, answer - table),
    (a + 1) * b,
    Math.max(1, (a - 1) * b),
    a * (b + 1),
    Math.max(1, a * (b - 1)),
    answer + 5,
    Math.max(1, answer - 5),
    answer + 10,
    Math.max(1, answer - 10)
  ]);

  for (const val of offsets) {
    if (candidates.size >= targetCount) break;
    if (Number.isInteger(val) && val > 0 && val !== answer) {
      candidates.add(val);
    }
  }

  let step = 1;
  while (candidates.size < targetCount) {
    const up = answer + step;
    if (!candidates.has(up)) candidates.add(up);
    if (candidates.size < targetCount && answer - step > 0) {
      const down = answer - step;
      if (!candidates.has(down)) candidates.add(down);
    }
    step++;
  }

  const finalChoices = Array.from(candidates).slice(0, targetCount);
  if (!finalChoices.includes(answer)) finalChoices[0] = answer;

  return {
    a,
    b,
    answer,
    choices: shuffleArray(finalChoices)
  };
}

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedAudioCtx) {
    try {
      sharedAudioCtx = new Ctor();
    } catch {
      return null;
    }
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

export type SfxKind = 'correct' | 'wrong' | 'shoot' | 'jump' | 'win';

export function playSfx(kind: SfxKind, muted: boolean): void {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  try {
    if (kind === 'correct') {
      [523.25, 659.25, 783.99].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + idx * 0.055);
        gain.gain.setValueAtTime(0.08, now + idx * 0.055);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.055 + 0.13);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.055);
        osc.stop(now + idx * 0.055 + 0.14);
      });
    } else if (kind === 'wrong') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(210, now);
      osc.frequency.exponentialRampToValueAtTime(115, now + 0.22);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.25);
    } else if (kind === 'shoot') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(680, now);
      osc.frequency.exponentialRampToValueAtTime(240, now + 0.09);
      gain.gain.setValueAtTime(0.045, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.1);
    } else if (kind === 'jump') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(310, now);
      osc.frequency.exponentialRampToValueAtTime(520, now + 0.08);
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.1);
    } else if (kind === 'win') {
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + idx * 0.07);
        gain.gain.setValueAtTime(0.09, now + idx * 0.07);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.07 + 0.2);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.07);
        osc.stop(now + idx * 0.07 + 0.21);
      });
    }
  } catch {
    // Ignore audio context errors
  }
}

export function getBestScore(slug: MathGameSlug): number {
  try {
    const raw = localStorage.getItem(scopedStorageKey(`math_game_best_${slug}`));
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

export function saveBestScore(slug: MathGameSlug, score: number): number {
  const prev = getBestScore(slug);
  const next = Math.max(prev, score);
  try {
    localStorage.setItem(scopedStorageKey(`math_game_best_${slug}`), String(next));
  } catch {
    // Ignore storage quota errors
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('math-scores-updated', { detail: { skipCloudSync: false } }));
  }
  return next;
}

export type GameMode = 'classic' | 'practice' | 'turbo';

export interface GameModeConfig {
  id: GameMode;
  label: string;
  desc: string;
}

export const GAME_MODES: GameModeConfig[] = [
  { id: 'classic', label: 'Klassisk (3 liv)', desc: 'Standardregler med rekordjakt och 3 hjärtan' },
  { id: 'practice', label: 'Övningsläge (Oändliga liv)', desc: 'Träna i lugn och ro utan Game Over' },
  { id: 'turbo', label: 'Turbo (+50% mynt)', desc: 'Snabbare utmaning som ger 1,5x fler mynt!' }
];

export interface MathGameStats {
  gamesPlayed: number;
  totalCorrect: number;
  bestStreak: number;
}

export function getGameStats(slug: MathGameSlug): MathGameStats {
  try {
    const raw = localStorage.getItem(scopedStorageKey(`math_game_stats_${slug}`));
    if (!raw) return { gamesPlayed: 0, totalCorrect: 0, bestStreak: 0 };
    const p = JSON.parse(raw) as Partial<MathGameStats>;
    return {
      gamesPlayed: Math.max(0, Number(p.gamesPlayed) || 0),
      totalCorrect: Math.max(0, Number(p.totalCorrect) || 0),
      bestStreak: Math.max(0, Number(p.bestStreak) || 0)
    };
  } catch {
    return { gamesPlayed: 0, totalCorrect: 0, bestStreak: 0 };
  }
}

export function recordGameStats(
  slug: MathGameSlug,
  delta: { gamesPlayed?: number; correctCount?: number; streak?: number }
): MathGameStats {
  const cur = getGameStats(slug);
  const next: MathGameStats = {
    gamesPlayed: cur.gamesPlayed + (delta.gamesPlayed ?? 0),
    totalCorrect: cur.totalCorrect + (delta.correctCount ?? 0),
    bestStreak: Math.max(cur.bestStreak, delta.streak ?? 0)
  };
  try {
    localStorage.setItem(scopedStorageKey(`math_game_stats_${slug}`), JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('math-scores-updated', { detail: { skipCloudSync: false } }));
  }
  return next;
}

export function exportAllScoresAndStats(): {
  bestScores: Record<string, number>;
  gameStats: Record<string, MathGameStats>;
} {
  const bestScores: Record<string, number> = {};
  const gameStats: Record<string, MathGameStats> = {};
  for (const g of MATH_GAME_CATALOG) {
    const best = getBestScore(g.slug);
    if (best > 0) bestScores[g.slug] = best;
    const st = getGameStats(g.slug);
    if (st.gamesPlayed > 0 || st.totalCorrect > 0 || st.bestStreak > 0) {
      gameStats[g.slug] = st;
    }
  }
  return { bestScores, gameStats };
}

export function hydrateAllScoresAndStats(
  bestScores?: Record<string, number>,
  gameStats?: Record<string, MathGameStats>
): void {
  try {
    for (const g of MATH_GAME_CATALOG) {
      const bestKey = scopedStorageKey(`math_game_best_${g.slug}`);
      const statsKey = scopedStorageKey(`math_game_stats_${g.slug}`);
      const b = bestScores?.[g.slug];
      if (typeof b === 'number' && b > 0) {
        localStorage.setItem(bestKey, String(Math.floor(b)));
      } else {
        localStorage.removeItem(bestKey);
      }
      const st = gameStats?.[g.slug];
      if (st && typeof st === 'object') {
        localStorage.setItem(
          statsKey,
          JSON.stringify({
            gamesPlayed: Math.max(0, Number(st.gamesPlayed) || 0),
            totalCorrect: Math.max(0, Number(st.totalCorrect) || 0),
            bestStreak: Math.max(0, Number(st.bestStreak) || 0)
          })
        );
      } else {
        localStorage.removeItem(statsKey);
      }
    }
  } catch {
    // Ignore storage errors
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('math-scores-updated', { detail: { skipCloudSync: true } }));
  }
}

