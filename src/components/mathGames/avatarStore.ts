import { useState, useEffect } from 'react';

export type AvatarCategory = 'hat' | 'gear' | 'face' | 'shirt' | 'pants' | 'skin';

export interface AvatarConfig {
  skinId: string;
  shirtId: string;
  pantsId: string;
  faceId: string;
  hatId: string;
  gearId: string;
}

export type AvatarRarity = 'common' | 'rare' | 'epic' | 'legendary' | 'mythic';

export interface AvatarShopItem {
  id: string;
  category: AvatarCategory;
  name: string;
  price: number;
  color: string;
  accent?: string;
  rarity?: AvatarRarity;
  style?: string;
}

export const AVATAR_CATEGORY_LABELS: Record<AvatarCategory, string> = {
  hat: 'Hattar',
  gear: 'Rygg & Saker',
  face: 'Ansikten',
  shirt: 'Tröjor',
  pants: 'Byxor',
  skin: 'Hudfärg'
};

const CORE_AVATAR_ITEMS: AvatarShopItem[] = [
  // Skin tones (18)
  { id: 'skin-yellow', category: 'skin', name: 'Klassisk Gul', price: 0, color: '#facc15', rarity: 'common' },
  { id: 'skin-light', category: 'skin', name: 'Ljus', price: 0, color: '#fde68a', rarity: 'common' },
  { id: 'skin-peach', category: 'skin', name: 'Persika', price: 250, color: '#fed7aa', rarity: 'common' },
  { id: 'skin-tan', category: 'skin', name: 'Solbränd', price: 250, color: '#e0a96d', rarity: 'common' },
  { id: 'skin-brown', category: 'skin', name: 'Mörkbrun', price: 300, color: '#7c4a2d', rarity: 'common' },
  { id: 'skin-dark', category: 'skin', name: 'Skuggsvart', price: 350, color: '#1e293b', rarity: 'common' },
  { id: 'skin-blue', category: 'skin', name: 'Blå Robot', price: 1200, color: '#38bdf8', rarity: 'rare', style: 'metal' },
  { id: 'skin-green', category: 'skin', name: 'Grön Alien', price: 1500, color: '#4ade80', rarity: 'rare' },
  { id: 'skin-cyber', category: 'skin', name: 'Neon Cyber', price: 6500, color: '#06b6d4', rarity: 'epic', style: 'glow' },
  { id: 'skin-ice', category: 'skin', name: 'Isgolem', price: 7500, color: '#bae6fd', rarity: 'epic', style: 'crystal' },
  { id: 'skin-lava', category: 'skin', name: 'Lavamonster', price: 8500, color: '#ef4444', rarity: 'epic', style: 'glow' },
  { id: 'skin-silver', category: 'skin', name: 'Chrome Silver', price: 9500, color: '#cbd5e1', rarity: 'epic', style: 'metal' },
  { id: 'skin-emerald', category: 'skin', name: 'Smaragd', price: 11000, color: '#10b981', rarity: 'epic', style: 'crystal' },
  { id: 'skin-plasma', category: 'skin', name: 'Plasma Rosa', price: 35000, color: '#f472b6', rarity: 'legendary', style: 'glow' },
  { id: 'skin-gold', category: 'skin', name: 'Ren Guld', price: 42000, color: '#fbbf24', rarity: 'legendary', style: 'metal' },
  { id: 'skin-cosmic', category: 'skin', name: 'Galax-Lila', price: 55000, color: '#7c3aed', rarity: 'legendary', style: 'glow' },
  { id: 'skin-diamond', category: 'skin', name: 'Diamant-hud', price: 150000, color: '#67e8f9', rarity: 'mythic', style: 'crystal' },
  { id: 'skin-obsidian', category: 'skin', name: 'Obsidian', price: 180000, color: '#312e81', rarity: 'mythic', style: 'glow' },

  // Shirts & Outfits (40)
  { id: 'shirt-blue', category: 'shirt', name: 'Klassisk Blå', price: 0, color: '#2563eb', rarity: 'common' },
  { id: 'shirt-red', category: 'shirt', name: 'Röd Hjälte', price: 0, color: '#dc2626', rarity: 'common' },
  { id: 'shirt-green', category: 'shirt', name: 'Skogsgrön', price: 20, color: '#16a34a', rarity: 'common' },
  { id: 'shirt-ninja', category: 'shirt', name: 'Ninja-dräkt', price: 25, color: '#0f172a', accent: '#ef4444', rarity: 'common', style: 'sash' },
  { id: 'shirt-soccer-se', category: 'shirt', name: 'Sverige-tröja', price: 25, color: '#facc15', accent: '#2563eb', rarity: 'rare', style: 'cross' },
  { id: 'shirt-soccer-red', category: 'shirt', name: 'Fotbollströja Röd', price: 25, color: '#dc2626', accent: '#ffffff', rarity: 'common', style: 'stripe-v' },
  { id: 'shirt-stripe-bw', category: 'shirt', name: 'Randig Tröja', price: 25, color: '#1e293b', accent: '#f8fafc', rarity: 'common', style: 'stripe-h' },
  { id: 'shirt-purple', category: 'shirt', name: 'Magikerlila', price: 30, color: '#6d28d9', rarity: 'common' },
  { id: 'shirt-basket', category: 'shirt', name: 'Basketlinne 23', price: 30, color: '#7c3aed', accent: '#facc15', rarity: 'rare', style: 'stripe-v' },
  { id: 'shirt-hoodie', category: 'shirt', name: 'Gamer Hoodie', price: 35, color: '#ec4899', accent: '#facc15', rarity: 'rare', style: 'hoodie' },
  { id: 'shirt-hoodie-mint', category: 'shirt', name: 'Mint Hoodie', price: 35, color: '#10b981', accent: '#ffffff', rarity: 'rare', style: 'hoodie' },
  { id: 'shirt-varsity', category: 'shirt', name: 'Baseballjacka', price: 35, color: '#1d4ed8', accent: '#f8fafc', rarity: 'rare', style: 'varsity' },
  { id: 'shirt-camo', category: 'shirt', name: 'Kamouflage-jacka', price: 40, color: '#4d7c0f', accent: '#27272a', rarity: 'rare' },
  { id: 'shirt-denim', category: 'shirt', name: 'Jeansjacka', price: 40, color: '#2563eb', accent: '#93c5fd', rarity: 'rare' },
  { id: 'shirt-chef', category: 'shirt', name: 'Kockrock', price: 40, color: '#f8fafc', accent: '#1e293b', rarity: 'rare' },
  { id: 'shirt-ice', category: 'shirt', name: 'Frost-rustning', price: 45, color: '#0284c7', accent: '#e0f2fe', rarity: 'epic', style: 'armor' },
  { id: 'shirt-hoodie-flame', category: 'shirt', name: 'Eld Hoodie', price: 45, color: '#ea580c', accent: '#facc15', rarity: 'epic', style: 'hoodie' },
  { id: 'shirt-hoodie-shadow', category: 'shirt', name: 'Skugg-Hoodie', price: 45, color: '#0f172a', accent: '#a855f7', rarity: 'epic', style: 'hoodie' },
  { id: 'shirt-doctor', category: 'shirt', name: 'Läkarrock', price: 45, color: '#f1f5f9', accent: '#0ea5e9', rarity: 'rare' },
  { id: 'shirt-cyber', category: 'shirt', name: 'Neon Cyber', price: 50, color: '#06b6d4', accent: '#0f172a', rarity: 'epic', style: 'neon' },
  { id: 'shirt-police', category: 'shirt', name: 'Polisuniform', price: 50, color: '#1e3a8a', accent: '#facc15', rarity: 'rare' },
  { id: 'shirt-fire', category: 'shirt', name: 'Brandman', price: 50, color: '#b91c1c', accent: '#facc15', rarity: 'rare' },
  { id: 'shirt-pirate', category: 'shirt', name: 'Piratkapten', price: 55, color: '#7f1d1d', accent: '#facc15', rarity: 'epic', style: 'sash' },
  { id: 'shirt-lava', category: 'shirt', name: 'Lava-pansar', price: 60, color: '#b91c1c', accent: '#f97316', rarity: 'epic', style: 'armor' },
  { id: 'shirt-suit', category: 'shirt', name: 'Svart Kostym', price: 60, color: '#111827', accent: '#ef4444', rarity: 'epic', style: 'suit' },
  { id: 'shirt-tiger', category: 'shirt', name: 'Tigermönster', price: 65, color: '#f97316', accent: '#111827', rarity: 'epic', style: 'stripe-h' },
  { id: 'shirt-zebra', category: 'shirt', name: 'Zebramönster', price: 65, color: '#f8fafc', accent: '#0f172a', rarity: 'epic', style: 'stripe-h' },
  { id: 'shirt-emerald', category: 'shirt', name: 'Smaragdriddare', price: 70, color: '#059669', accent: '#6ee7b7', rarity: 'epic', style: 'armor' },
  { id: 'shirt-tux', category: 'shirt', name: 'Lyx-Smoking', price: 75, color: '#09090b', accent: '#ffffff', rarity: 'legendary', style: 'tux' },
  { id: 'shirt-astro', category: 'shirt', name: 'Astronautdräkt', price: 80, color: '#f8fafc', accent: '#38bdf8', rarity: 'legendary', style: 'armor' },
  { id: 'shirt-gold', category: 'shirt', name: 'Kunglig Guld', price: 85, color: '#eab308', accent: '#b45309', rarity: 'legendary', style: 'armor' },
  { id: 'shirt-superhero', category: 'shirt', name: 'Superhjälte', price: 85, color: '#1d4ed8', accent: '#ef4444', rarity: 'legendary', style: 'cross' },
  { id: 'shirt-samurai', category: 'shirt', name: 'Samuraj-rustning', price: 90, color: '#991b1b', accent: '#facc15', rarity: 'legendary', style: 'armor' },
  { id: 'shirt-galaxy', category: 'shirt', name: 'Galax-jacka', price: 95, color: '#4c1d95', accent: '#38bdf8', rarity: 'legendary', style: 'neon' },
  { id: 'shirt-vampire', category: 'shirt', name: 'Vampyr-rock', price: 95, color: '#3b0764', accent: '#dc2626', rarity: 'legendary', style: 'sash' },
  { id: 'shirt-knight', category: 'shirt', name: 'Silverriddare', price: 100, color: '#94a3b8', accent: '#e2e8f0', rarity: 'legendary', style: 'armor' },
  { id: 'shirt-diamond', category: 'shirt', name: 'Diamantrustning', price: 130, color: '#0ea5e9', accent: '#bae6fd', rarity: 'mythic', style: 'armor' },
  { id: 'shirt-dragon', category: 'shirt', name: 'Drak-pansar', price: 140, color: '#7f1d1d', accent: '#f59e0b', rarity: 'mythic', style: 'armor' },
  { id: 'shirt-rainbow', category: 'shirt', name: 'Regnbågs-VIP', price: 150, color: '#db2777', accent: '#facc15', rarity: 'mythic', style: 'rainbow' },
  { id: 'shirt-obsidian', category: 'shirt', name: 'Obsidian-rustning', price: 175, color: '#1e1b4b', accent: '#c084fc', rarity: 'mythic', style: 'armor' },

  // Pants (26)
  { id: 'pants-jeans', category: 'pants', name: 'Blå Jeans', price: 0, color: '#1e3a8a', rarity: 'common' },
  { id: 'pants-dark', category: 'pants', name: 'Svart Ninja', price: 0, color: '#1e293b', rarity: 'common' },
  { id: 'pants-shorts-sport', category: 'pants', name: 'Sportshorts Blå', price: 15, color: '#2563eb', accent: '#ffffff', rarity: 'common', style: 'shorts' },
  { id: 'pants-shorts-red', category: 'pants', name: 'Sportshorts Röd', price: 15, color: '#dc2626', accent: '#facc15', rarity: 'common', style: 'shorts' },
  { id: 'pants-cargo', category: 'pants', name: 'Grön Cargo', price: 20, color: '#15803d', rarity: 'common' },
  { id: 'pants-khaki', category: 'pants', name: 'Khaki Chinos', price: 20, color: '#ca9e67', accent: '#78350f', rarity: 'common' },
  { id: 'pants-crimson', category: 'pants', name: 'Röda Ninja', price: 25, color: '#991b1b', rarity: 'common' },
  { id: 'pants-sweats', category: 'pants', name: 'Mjukisbyxor Grå', price: 25, color: '#64748b', accent: '#f8fafc', rarity: 'common', style: 'stripe' },
  { id: 'pants-track', category: 'pants', name: 'Träningsbyxor', price: 30, color: '#0f172a', accent: '#22c55e', rarity: 'rare', style: 'stripe' },
  { id: 'pants-camo', category: 'pants', name: 'Kamouflagebyxor', price: 35, color: '#4d7c0f', accent: '#27272a', rarity: 'rare', style: 'band' },
  { id: 'pants-chef', category: 'pants', name: 'Rutiga Kockbyxor', price: 35, color: '#1e293b', accent: '#f8fafc', rarity: 'rare', style: 'band' },
  { id: 'pants-cyber', category: 'pants', name: 'Neon-byxor', price: 40, color: '#0891b2', accent: '#22d3ee', rarity: 'epic', style: 'stripe' },
  { id: 'pants-ice', category: 'pants', name: 'Frost-byxor', price: 45, color: '#0369a1', accent: '#bae6fd', rarity: 'epic' },
  { id: 'pants-suit', category: 'pants', name: 'Kostymbyxor', price: 45, color: '#111827', accent: '#475569', rarity: 'rare' },
  { id: 'pants-fire', category: 'pants', name: 'Brandmansbyxor', price: 45, color: '#991b1b', accent: '#facc15', rarity: 'rare' },
  { id: 'pants-lava', category: 'pants', name: 'Magma-byxor', price: 55, color: '#c2410c', accent: '#facc15', rarity: 'epic' },
  { id: 'pants-tiger', category: 'pants', name: 'Tiger-byxor', price: 55, color: '#f97316', accent: '#111827', rarity: 'epic', style: 'band' },
  { id: 'pants-zebra', category: 'pants', name: 'Zebra-byxor', price: 55, color: '#f8fafc', accent: '#0f172a', rarity: 'epic', style: 'band' },
  { id: 'pants-emerald', category: 'pants', name: 'Smaragd-ben', price: 65, color: '#047857', accent: '#6ee7b7', rarity: 'epic' },
  { id: 'pants-gold', category: 'pants', name: 'Guldrustning', price: 65, color: '#ca8a04', accent: '#fef08a', rarity: 'legendary', style: 'shiny' },
  { id: 'pants-astro', category: 'pants', name: 'Astronaut-byxor', price: 70, color: '#e2e8f0', accent: '#38bdf8', rarity: 'legendary', style: 'stripe' },
  { id: 'pants-knight', category: 'pants', name: 'Silver-rustning', price: 80, color: '#94a3b8', accent: '#cbd5e1', rarity: 'legendary', style: 'shiny' },
  { id: 'pants-galaxy', category: 'pants', name: 'Stjärn-byxor', price: 90, color: '#5b21b6', accent: '#38bdf8', rarity: 'legendary' },
  { id: 'pants-diamond', category: 'pants', name: 'Diamant-byxor', price: 110, color: '#0ea5e9', accent: '#bae6fd', rarity: 'mythic', style: 'shiny' },
  { id: 'pants-rainbow', category: 'pants', name: 'Regnbågsbyxor', price: 135, color: '#ec4899', accent: '#facc15', rarity: 'mythic', style: 'rainbow' },
  { id: 'pants-obsidian', category: 'pants', name: 'Obsidian-ben', price: 140, color: '#1e1b4b', accent: '#c084fc', rarity: 'mythic', style: 'shiny' },

  // Faces (16)
  { id: 'face-smile', category: 'face', name: 'Glad Klassiker', price: 0, color: '#111827', rarity: 'common', style: 'smile' },
  { id: 'face-wink', category: 'face', name: 'Proffs-blink', price: 20, color: '#2563eb', rarity: 'common', style: 'wink' },
  { id: 'face-happy-blush', category: 'face', name: 'Söt & Glad', price: 20, color: '#f472b6', rarity: 'common', style: 'blush' },
  { id: 'face-cool', category: 'face', name: 'Solglasögon', price: 25, color: '#0f172a', rarity: 'rare', style: 'cool' },
  { id: 'face-shock', category: 'face', name: 'Chockad', price: 25, color: '#334155', rarity: 'common', style: 'shock' },
  { id: 'face-angry', category: 'face', name: 'Boss-blick', price: 30, color: '#dc2626', rarity: 'rare', style: 'angry' },
  { id: 'face-ninja', category: 'face', name: 'Ninjamask', price: 40, color: '#0f172a', rarity: 'rare', style: 'ninja' },
  { id: 'face-robot', category: 'face', name: 'Robotvisor', price: 45, color: '#06b6d4', rarity: 'epic', style: 'robot' },
  { id: 'face-heart', category: 'face', name: 'Hjärtögon', price: 50, color: '#ef4444', rarity: 'epic', style: 'heart' },
  { id: 'face-rich', category: 'face', name: 'Penga-ögon $$', price: 60, color: '#16a34a', rarity: 'epic', style: 'rich' },
  { id: 'face-laser', category: 'face', name: 'Laserögon', price: 65, color: '#ef4444', rarity: 'epic', style: 'laser' },
  { id: 'face-star', category: 'face', name: 'Stjärnögon', price: 70, color: '#f59e0b', rarity: 'legendary', style: 'star' },
  { id: 'face-fire', category: 'face', name: 'Eld-ögon', price: 75, color: '#f97316', rarity: 'legendary', style: 'fire' },
  { id: 'face-cyborg', category: 'face', name: 'Cyborg-öga', price: 80, color: '#38bdf8', rarity: 'legendary', style: 'cyborg' },
  { id: 'face-anime', category: 'face', name: 'Stjärnglöd', price: 85, color: '#a855f7', rarity: 'legendary', style: 'anime' },
  { id: 'face-diamond', category: 'face', name: 'Diamant-VIP', price: 100, color: '#22d3ee', rarity: 'mythic', style: 'diamond' },

  // Hats (27)
  { id: 'hat-none', category: 'hat', name: 'Ingen hatt', price: 0, color: '#94a3b8', rarity: 'common', style: 'none' },
  { id: 'hat-straw', category: 'hat', name: 'Stråhatt', price: 20, color: '#fbbf24', accent: '#dc2626', rarity: 'common', style: 'straw' },
  { id: 'hat-ninja', category: 'hat', name: 'Ninja-pannband', price: 25, color: '#0f172a', accent: '#ef4444', rarity: 'common', style: 'ninja' },
  { id: 'hat-cap-blue', category: 'hat', name: 'Blå Keps', price: 25, color: '#2563eb', accent: '#ffffff', rarity: 'common', style: 'cap' },
  { id: 'hat-cap', category: 'hat', name: 'Röd Keps', price: 30, color: '#ef4444', accent: '#ffffff', rarity: 'common', style: 'cap' },
  { id: 'hat-cap-black', category: 'hat', name: 'Svart Keps', price: 30, color: '#0f172a', accent: '#22d3ee', rarity: 'rare', style: 'cap' },
  { id: 'hat-beanie', category: 'hat', name: 'Gamer-mössa', price: 30, color: '#2563eb', accent: '#f8fafc', rarity: 'common', style: 'beanie' },
  { id: 'hat-chef', category: 'hat', name: 'Kockmössa', price: 35, color: '#f8fafc', accent: '#cbd5e1', rarity: 'rare', style: 'chef' },
  { id: 'hat-helmet', category: 'hat', name: 'Gruvhjälm', price: 40, color: '#facc15', accent: '#fef08a', rarity: 'rare', style: 'helmet' },
  { id: 'hat-pirate', category: 'hat', name: 'Pirathatt', price: 45, color: '#1e293b', accent: '#facc15', rarity: 'rare', style: 'pirate' },
  { id: 'hat-police', category: 'hat', name: 'Polismössa', price: 45, color: '#1e3a8a', accent: '#facc15', rarity: 'rare', style: 'police' },
  { id: 'hat-fire', category: 'hat', name: 'Brandhjälm', price: 45, color: '#dc2626', accent: '#facc15', rarity: 'rare', style: 'fire' },
  { id: 'hat-wizard', category: 'hat', name: 'Trollkarlshatt', price: 50, color: '#5b21b6', accent: '#facc15', rarity: 'epic', style: 'wizard' },
  { id: 'hat-cat', category: 'hat', name: 'Katt-öron', price: 50, color: '#ec4899', accent: '#fbcfe8', rarity: 'epic', style: 'cat' },
  { id: 'hat-bunny', category: 'hat', name: 'Kaninöron', price: 55, color: '#f8fafc', accent: '#f472b6', rarity: 'epic', style: 'bunny' },
  { id: 'hat-phones', category: 'hat', name: 'Hörlurar', price: 60, color: '#06b6d4', accent: '#1e293b', rarity: 'epic', style: 'phones' },
  { id: 'hat-viking', category: 'hat', name: 'Vikingahjälm', price: 60, color: '#94a3b8', accent: '#fef3c7', rarity: 'epic', style: 'viking' },
  { id: 'hat-tophat', category: 'hat', name: 'Cylinderhatt', price: 60, color: '#111827', accent: '#dc2626', rarity: 'epic', style: 'tophat' },
  { id: 'hat-sombrero', category: 'hat', name: 'Sombrero', price: 65, color: '#f59e0b', accent: '#dc2626', rarity: 'epic', style: 'sombrero' },
  { id: 'hat-knight', category: 'hat', name: 'Riddarhjälm', price: 70, color: '#64748b', accent: '#dc2626', rarity: 'epic', style: 'knight' },
  { id: 'hat-astro', category: 'hat', name: 'Astronaut-hjälm', price: 85, color: '#f8fafc', accent: '#38bdf8', rarity: 'legendary', style: 'astro' },
  { id: 'hat-horns', category: 'hat', name: 'Demonhorn', price: 90, color: '#7f1d1d', accent: '#ef4444', rarity: 'legendary', style: 'horns' },
  { id: 'hat-cyber', category: 'hat', name: 'Cyber-visir', price: 95, color: '#0f172a', accent: '#22d3ee', rarity: 'legendary', style: 'cyber' },
  { id: 'hat-crown', category: 'hat', name: 'Guldkrona', price: 110, color: '#facc15', accent: '#ef4444', rarity: 'legendary', style: 'crown' },
  { id: 'hat-samurai', category: 'hat', name: 'Samurai-hjälm', price: 115, color: '#991b1b', accent: '#facc15', rarity: 'legendary', style: 'samurai' },
  { id: 'hat-halo', category: 'hat', name: 'Änglagloria', price: 120, color: '#fef08a', accent: '#facc15', rarity: 'mythic', style: 'halo' },
  { id: 'hat-diamond-crown', category: 'hat', name: 'Diamantkrona', price: 160, color: '#38bdf8', accent: '#a855f7', rarity: 'mythic', style: 'diamond-crown' },

  // Back Gear & Hand Items (22)
  { id: 'gear-none', category: 'gear', name: 'Inget', price: 0, color: '#94a3b8', rarity: 'common', style: 'none' },
  { id: 'gear-pack', category: 'gear', name: 'Ryggsäck', price: 25, color: '#2563eb', rarity: 'common', style: 'pack' },
  { id: 'gear-can', category: 'gear', name: 'Vattenkanna', price: 30, color: '#0ea5e9', rarity: 'common', style: 'can' },
  { id: 'gear-soccerball', category: 'gear', name: 'Fotboll', price: 30, color: '#f8fafc', accent: '#0f172a', rarity: 'common', style: 'soccerball' },
  { id: 'gear-sword', category: 'gear', name: 'Energisvärd', price: 35, color: '#38bdf8', accent: '#1e293b', rarity: 'rare', style: 'sword' },
  { id: 'gear-shield', category: 'gear', name: 'Sköld på ryggen', price: 45, color: '#2563eb', accent: '#facc15', rarity: 'rare', style: 'shield' },
  { id: 'gear-wand', category: 'gear', name: 'Magisk Trollstav', price: 50, color: '#7c3aed', accent: '#facc15', rarity: 'rare', style: 'wand' },
  { id: 'gear-pick', category: 'gear', name: 'Diamanthacka', price: 55, color: '#38bdf8', rarity: 'epic', style: 'pick' },
  { id: 'gear-moneybag', category: 'gear', name: 'Pengasäck', price: 55, color: '#16a34a', accent: '#facc15', rarity: 'epic', style: 'moneybag' },
  { id: 'gear-cape', category: 'gear', name: 'Hjältemantel', price: 70, color: '#dc2626', rarity: 'epic', style: 'cape' },
  { id: 'gear-firestaff', category: 'gear', name: 'Eldstav', price: 75, color: '#f97316', accent: '#facc15', rarity: 'epic', style: 'firestaff' },
  { id: 'gear-trophy', category: 'gear', name: 'Guldpokal', price: 85, color: '#facc15', accent: '#eab308', rarity: 'epic', style: 'trophy' },
  { id: 'gear-katana', category: 'gear', name: 'Dubbel Katana', price: 90, color: '#0f172a', accent: '#ef4444', rarity: 'legendary', style: 'katana' },
  { id: 'gear-neonsword', category: 'gear', name: 'Neonsvärd Lila', price: 95, color: '#c084fc', accent: '#0f172a', rarity: 'legendary', style: 'sword' },
  { id: 'gear-jetpack', category: 'gear', name: 'Jetpack', price: 100, color: '#f97316', accent: '#38bdf8', rarity: 'legendary', style: 'jetpack' },
  { id: 'gear-goldshield', category: 'gear', name: 'Kunglig Guldsköld', price: 105, color: '#facc15', accent: '#dc2626', rarity: 'legendary', style: 'shield' },
  { id: 'gear-wings', category: 'gear', name: 'Änglavingar', price: 110, color: '#f8fafc', accent: '#bae6fd', rarity: 'legendary', style: 'wings' },
  { id: 'gear-chest', category: 'gear', name: 'Skattkista på rygg', price: 115, color: '#78350f', accent: '#facc15', rarity: 'legendary', style: 'chest' },
  { id: 'gear-neonpack', category: 'gear', name: 'Neon Jetpack', price: 125, color: '#a855f7', accent: '#22d3ee', rarity: 'mythic', style: 'jetpack' },
  { id: 'gear-demonwings', category: 'gear', name: 'Skuggvingar', price: 135, color: '#1e1b4b', accent: '#a855f7', rarity: 'mythic', style: 'dragonwings' },
  { id: 'gear-dragonwings', category: 'gear', name: 'Drakvingar', price: 145, color: '#dc2626', accent: '#facc15', rarity: 'mythic', style: 'dragonwings' },
  { id: 'gear-rainbow-cape', category: 'gear', name: 'Regnbågsmantel', price: 180, color: '#ec4899', accent: '#38bdf8', rarity: 'mythic', style: 'rainbow-cape' }
];

interface ThemeSpec {
  key: string;
  label: string;
  color: string;
  accent: string;
  tier: number; // 1..5
  rarity: AvatarRarity;
  skinStyle?: string;
}

const AVATAR_THEMES: ThemeSpec[] = [
  { key: 'kobolt', label: 'Kobolt', color: '#2563eb', accent: '#93c5fd', tier: 1, rarity: 'common' },
  { key: 'rubin', label: 'Rubin', color: '#dc2626', accent: '#fca5a5', tier: 2, rarity: 'rare', skinStyle: 'crystal' },
  { key: 'smaragd', label: 'Smaragd', color: '#10b981', accent: '#a7f3d0', tier: 2, rarity: 'rare', skinStyle: 'crystal' },
  { key: 'solgul', label: 'Solsken', color: '#eab308', accent: '#fef08a', tier: 1, rarity: 'common' },
  { key: 'korall', label: 'Korall', color: '#fb7185', accent: '#fff1f2', tier: 1, rarity: 'common' },
  { key: 'havsbla', label: 'Djuphav', color: '#0284c7', accent: '#bae6fd', tier: 2, rarity: 'rare' },
  { key: 'ametist', label: 'Ametist', color: '#7c3aed', accent: '#ddd6fe', tier: 3, rarity: 'epic', skinStyle: 'crystal' },
  { key: 'neoncyan', label: 'Neon Cyan', color: '#06b6d4', accent: '#0f172a', tier: 3, rarity: 'epic', skinStyle: 'glow' },
  { key: 'neongron', label: 'Laserlime', color: '#84cc16', accent: '#0f172a', tier: 3, rarity: 'epic', skinStyle: 'glow' },
  { key: 'neonrosa', label: 'Neon Rosa', color: '#ec4899', accent: '#fde047', tier: 3, rarity: 'epic', skinStyle: 'glow' },
  { key: 'skugga', label: 'Skuggsvart', color: '#0f172a', accent: '#a855f7', tier: 3, rarity: 'epic' },
  { key: 'sno', label: 'Snövit', color: '#f8fafc', accent: '#38bdf8', tier: 2, rarity: 'rare' },
  { key: 'mandarin', label: 'Tangerin', color: '#f97316', accent: '#fef08a', tier: 1, rarity: 'common' },
  { key: 'turkos', label: 'Lagun', color: '#14b8a6', accent: '#f0fdfa', tier: 2, rarity: 'rare' },
  { key: 'guld', label: 'Kungaguld', color: '#facc15', accent: '#b45309', tier: 4, rarity: 'legendary', skinStyle: 'metal' },
  { key: 'silver', label: 'Kromsilver', color: '#cbd5e1', accent: '#0f172a', tier: 3, rarity: 'epic', skinStyle: 'metal' },
  { key: 'brons', label: 'Brons', color: '#b45309', accent: '#fde68a', tier: 2, rarity: 'rare', skinStyle: 'metal' },
  { key: 'magma', label: 'Magma', color: '#b91c1c', accent: '#facc15', tier: 4, rarity: 'legendary', skinStyle: 'glow' },
  { key: 'frost', label: 'Isfrost', color: '#7dd3fc', accent: '#ffffff', tier: 3, rarity: 'epic', skinStyle: 'crystal' },
  { key: 'galax', label: 'Galax', color: '#3b0764', accent: '#38bdf8', tier: 5, rarity: 'mythic', skinStyle: 'glow' },
  { key: 'diamant', label: 'Diamant', color: '#38bdf8', accent: '#e0f2fe', tier: 5, rarity: 'mythic', skinStyle: 'crystal' },
  { key: 'obsidian', label: 'Obsidian', color: '#1e1b4b', accent: '#c084fc', tier: 5, rarity: 'mythic', skinStyle: 'glow' },
  { key: 'sakura', label: 'Sakura', color: '#f472b6', accent: '#ffffff', tier: 2, rarity: 'rare' },
  { key: 'skog', label: 'Tallskog', color: '#166534', accent: '#bbf7d0', tier: 1, rarity: 'common' },
  { key: 'lava', label: 'Vulkan', color: '#ea580c', accent: '#1e293b', tier: 3, rarity: 'epic', skinStyle: 'glow' },
  { key: 'plasma', label: 'Plasma', color: '#d946ef', accent: '#22d3ee', tier: 4, rarity: 'legendary', skinStyle: 'glow' },
  { key: 'kaffe', label: 'Mockabrun', color: '#78350f', accent: '#fde68a', tier: 1, rarity: 'common' },
  { key: 'indigo', label: 'Midnatt', color: '#312e81', accent: '#facc15', tier: 3, rarity: 'epic' },
  { key: 'stjarna', label: 'Stjärnstoft', color: '#6366f1', accent: '#fde047', tier: 4, rarity: 'legendary', skinStyle: 'glow' },
  { key: 'mint', label: 'Mintchoklad', color: '#34d399', accent: '#451a03', tier: 2, rarity: 'rare' },
  { key: 'blodapelsin', label: 'Blodapelsin', color: '#e11d48', accent: '#fb923c', tier: 3, rarity: 'epic' },
  { key: 'jade', label: 'Kejsarjade', color: '#059669', accent: '#facc15', tier: 4, rarity: 'legendary', skinStyle: 'crystal' },
  { key: 'titan', label: 'Titan', color: '#475569', accent: '#38bdf8', tier: 4, rarity: 'legendary', skinStyle: 'metal' },
  { key: 'solstorm', label: 'Solstorm', color: '#f59e0b', accent: '#dc2626', tier: 4, rarity: 'legendary', skinStyle: 'glow' },
  { key: 'kristall', label: 'Kvartskristall', color: '#a5f3fc', accent: '#c084fc', tier: 5, rarity: 'mythic', skinStyle: 'crystal' },
  { key: 'drake', label: 'Drakeld', color: '#991b1b', accent: '#f59e0b', tier: 5, rarity: 'mythic', skinStyle: 'glow' },
  { key: 'aurora', label: 'Norrsken', color: '#2dd4bf', accent: '#a855f7', tier: 5, rarity: 'mythic', skinStyle: 'glow' },
  { key: 'regnbage', label: 'Prisma', color: '#ec4899', accent: '#22d3ee', tier: 5, rarity: 'mythic', skinStyle: 'glow' },
  { key: 'platina', label: 'Platina', color: '#e2e8f0', accent: '#38bdf8', tier: 4, rarity: 'legendary', skinStyle: 'metal' },
  { key: 'void', label: 'Tomrum', color: '#09090b', accent: '#e11d48', tier: 5, rarity: 'mythic', skinStyle: 'glow' },
  { key: 'karamell', label: 'Karamell', color: '#d97706', accent: '#fffbeb', tier: 1, rarity: 'common' },
  { key: 'lavendel', label: 'Lavendel', color: '#c084fc', accent: '#f5f3ff', tier: 2, rarity: 'rare' },
  { key: 'sand', label: 'Ökensand', color: '#d6d3d1', accent: '#ca8a04', tier: 1, rarity: 'common' },
  { key: 'akvamarin', label: 'Akvamarin', color: '#22d3ee', accent: '#0f172a', tier: 3, rarity: 'epic', skinStyle: 'crystal' },
  { key: 'crimson', label: 'Karmosin', color: '#881337', accent: '#fda4af', tier: 3, rarity: 'epic' },
  { key: 'elektro', label: 'Elektro', color: '#facc15', accent: '#06b6d4', tier: 4, rarity: 'legendary', skinStyle: 'glow' }
];

function buildExpandedCatalog(): AvatarShopItem[] {
  const items: AvatarShopItem[] = [...CORE_AVATAR_ITEMS];
  const seenIds = new Set(items.map((i) => i.id));
  const pushUnique = (item: AvatarShopItem) => {
    if (seenIds.has(item.id)) return;
    seenIds.add(item.id);
    items.push(item);
  };

  // 1) Skins -> target 100 total (82 added across 2 variants * 41 themes)
  const skinStyles = [
    { suffix: 'ton', nameFmt: (t: ThemeSpec) => `${t.label}-hud`, priceBase: 20, style: undefined },
    { suffix: 'skimmer', nameFmt: (t: ThemeSpec) => `${t.label} Skimmer`, priceBase: 55, style: 'glow' }
  ];
  for (let si = 0; si < skinStyles.length; si++) {
    const spec = skinStyles[si];
    for (let ti = 0; ti < 41; ti++) {
      const t = AVATAR_THEMES[ti];
      const tierMult = t.tier >= 5 ? 6 : t.tier === 4 ? 3.5 : t.tier === 3 ? 2 : 1;
      pushUnique({
        id: `skin-${t.key}-${spec.suffix}`,
        category: 'skin',
        name: spec.nameFmt(t),
        price: Math.round((spec.priceBase + t.tier * 22) * tierMult),
        color: si === 1 ? t.accent : t.color,
        accent: t.accent,
        rarity: t.rarity,
        style: spec.style || t.skinStyle || 'matte'
      });
    }
  }

  // 2) Shirts -> target 230 total (190 added: 5 styles * 38 themes)
  const shirtArchetypes = [
    { id: 'hoodie', label: 'Hoodie', style: 'hoodie', priceBase: 30 },
    { id: 'armor', label: 'Rustning', style: 'armor', priceBase: 65 },
    { id: 'suit', label: 'Kavaj', style: 'suit', priceBase: 50 },
    { id: 'jersey', label: 'Matchtröja', style: 'stripe-v', priceBase: 25 },
    { id: 'varsity', label: 'Jacka', style: 'varsity', priceBase: 40 }
  ];
  for (const arch of shirtArchetypes) {
    for (let ti = 0; ti < 38; ti++) {
      const t = AVATAR_THEMES[ti];
      const tierMult = t.tier >= 5 ? 5 : t.tier === 4 ? 3 : t.tier === 3 ? 1.8 : 1;
      pushUnique({
        id: `shirt-${arch.id}-${t.key}`,
        category: 'shirt',
        name: `${t.label} ${arch.label}`,
        price: Math.round((arch.priceBase + t.tier * 25) * tierMult),
        color: t.color,
        accent: t.accent,
        rarity: t.rarity,
        style: arch.style
      });
    }
  }

  // 3) Pants -> target 170 total (144 added: 4 styles * 36 themes)
  const pantsArchetypes = [
    { id: 'cargo', label: 'Cargobyxor', style: 'band', priceBase: 20 },
    { id: 'track', label: 'Sportbyxor', style: 'stripe', priceBase: 30 },
    { id: 'shorts', label: 'Shorts', style: 'shorts', priceBase: 15 },
    { id: 'greaves', label: 'Benskydd', style: 'shiny', priceBase: 55 }
  ];
  for (const arch of pantsArchetypes) {
    for (let ti = 0; ti < 36; ti++) {
      const t = AVATAR_THEMES[ti];
      const tierMult = t.tier >= 5 ? 5 : t.tier === 4 ? 3 : t.tier === 3 ? 1.8 : 1;
      pushUnique({
        id: `pants-${arch.id}-${t.key}`,
        category: 'pants',
        name: `${t.label} ${arch.label}`,
        price: Math.round((arch.priceBase + t.tier * 20) * tierMult),
        color: t.color,
        accent: t.accent,
        rarity: t.rarity,
        style: arch.style
      });
    }
  }

  // 4) Faces -> target 130 total (114 added: 6 expressions * 19 themes)
  const faceArchetypes = [
    { id: 'visor', label: 'Cybervisor', style: 'robot', priceBase: 45 },
    { id: 'shades', label: 'Solglasögon', style: 'cool', priceBase: 25 },
    { id: 'anime', label: 'Stjärnblick', style: 'anime', priceBase: 60 },
    { id: 'cat', label: 'Kattmorrhår', style: 'cat', priceBase: 30 },
    { id: 'monocle', label: 'Lyxmonokel', style: 'monocle', priceBase: 55 },
    { id: 'laser', label: 'Laserblick', style: 'laser', priceBase: 70 }
  ];
  for (const arch of faceArchetypes) {
    for (let ti = 0; ti < 19; ti++) {
      const t = AVATAR_THEMES[ti];
      pushUnique({
        id: `face-${arch.id}-${t.key}`,
        category: 'face',
        name: `${t.label} ${arch.label}`,
        price: arch.priceBase + t.tier * 12,
        color: t.color,
        accent: t.accent,
        rarity: t.rarity,
        style: arch.style
      });
    }
  }

  // 5) Hats -> target 210 total (183 added: 7 styles * 26 themes + 1 extra)
  const hatArchetypes = [
    { id: 'cap', label: 'Keps', style: 'cap', priceBase: 20 },
    { id: 'beanie', label: 'Mössa', style: 'beanie', priceBase: 25 },
    { id: 'crown', label: 'Krona', style: 'crown', priceBase: 85 },
    { id: 'wizard', label: 'Trollkarlshatt', style: 'wizard', priceBase: 50 },
    { id: 'phones', label: 'Hörlurar', style: 'phones', priceBase: 55 },
    { id: 'horns', label: 'Horn', style: 'horns', priceBase: 70 },
    { id: 'propeller', label: 'Propellerkeps', style: 'propeller', priceBase: 40 }
  ];
  for (const arch of hatArchetypes) {
    for (let ti = 0; ti < 26; ti++) {
      const t = AVATAR_THEMES[ti];
      pushUnique({
        id: `hat-${arch.id}-${t.key}`,
        category: 'hat',
        name: `${t.label} ${arch.label}`,
        price: arch.priceBase + t.tier * 18,
        color: t.color,
        accent: t.accent,
        rarity: t.rarity,
        style: arch.style
      });
    }
  }
  pushUnique({
    id: 'hat-antlers-legend',
    category: 'hat',
    name: 'Legend-Hornkrona',
    price: 165,
    color: '#38bdf8',
    accent: '#facc15',
    rarity: 'mythic',
    style: 'antlers'
  });

  // 6) Gear -> target 190 total (168 added: 7 styles * 24 themes)
  const gearArchetypes = [
    { id: 'pack', label: 'Ryggsäck', style: 'pack', priceBase: 25 },
    { id: 'cape', label: 'Mantel', style: 'cape', priceBase: 50 },
    { id: 'wings', label: 'Vingar', style: 'wings', priceBase: 90 },
    { id: 'jetpack', label: 'Jetpack', style: 'jetpack', priceBase: 85 },
    { id: 'sword', label: 'Energisvärd', style: 'sword', priceBase: 45 },
    { id: 'shield', label: 'Sköld', style: 'shield', priceBase: 40 },
    { id: 'guitar', label: 'Elgitarr', style: 'guitar', priceBase: 65 }
  ];
  for (const arch of gearArchetypes) {
    for (let ti = 0; ti < 24; ti++) {
      const t = AVATAR_THEMES[ti];
      pushUnique({
        id: `gear-${arch.id}-${t.key}`,
        category: 'gear',
        name: `${t.label} ${arch.label}`,
        price: arch.priceBase + t.tier * 18,
        color: t.color,
        accent: t.accent,
        rarity: t.rarity,
        style: arch.style
      });
    }
  }

  const rarityTierScale: Record<AvatarRarity, { mult: number; min: number }> = {
    common: { mult: 12, min: 220 },
    rare: { mult: 38, min: 1100 },
    epic: { mult: 140, min: 6500 },
    legendary: { mult: 480, min: 35000 },
    mythic: { mult: 1050, min: 125000 }
  };

  return items.map((item) => {
    if (item.price <= 0 || item.price >= 240) return item;
    const tier = rarityTierScale[item.rarity || 'common'];
    const scaled = Math.max(tier.min, Math.round((item.price * tier.mult) / 10) * 10);
    return { ...item, price: scaled };
  });
}

export const AVATAR_SHOP_ITEMS: AvatarShopItem[] = buildExpandedCatalog();

export type StaffRole = 'owner' | 'admin' | 'helper' | 'goliska_hattare' | 'player';

const COINS_KEY = 'math_wallet_coins_v1';
const CONFIG_KEY = 'math_avatar_config_v1';
const OWNED_KEY = 'math_avatar_owned_v1';
const ADMIN_UNLOCK_KEY = 'math_admin_hannes_v1';
const HELPER_UNLOCK_KEY = 'math_helper_role_v1';
const SERVER_ROLE_KEY = 'math_server_role_v1';
const OWNER_UNLOCK_KEY = 'math_owner_role_v1';
const OWNER_ALL_SEEDS_KEY = 'math_owner_all_seeds_v1';
const OWNER_FORCE_MUTATIONS_KEY = 'math_owner_force_mutations_v1';
const ADMIN_GOD_KEY = 'math_admin_god_v1';
const ADMIN_SPEED_KEY = 'math_admin_speed_v1';
const ADMIN_NOMATH_KEY = 'math_admin_nomath_v1';
const ECONOMY_EVENT = 'math-economy-updated';

const DEFAULT_CONFIG: AvatarConfig = {
  skinId: 'skin-yellow',
  shirtId: 'shirt-blue',
  pantsId: 'pants-jeans',
  faceId: 'face-smile',
  hatId: 'hat-none',
  gearId: 'gear-none'
};

const DEFAULT_OWNED = AVATAR_SHOP_ITEMS.filter((i) => i.price === 0).map((i) => i.id);

export const TAB_ACTIVE_USER_KEY = 'ahmad_tab_active_user_v1';
let activeScopeUserCache: string | null = null;

export function getActiveAccountScope(): string {
  if (activeScopeUserCache) return activeScopeUserCache;
  try {
    const raw = sessionStorage.getItem(TAB_ACTIVE_USER_KEY);
    if (raw && raw.trim()) {
      activeScopeUserCache = raw.trim().toLowerCase();
      return activeScopeUserCache;
    }
  } catch {
    // Ignore sessionStorage errors
  }
  return 'guest';
}

export function setActiveAccountScope(username: string | null): void {
  const clean = username && username.trim() ? username.trim().toLowerCase() : 'guest';
  activeScopeUserCache = clean;
  try {
    if (username && username.trim()) {
      sessionStorage.setItem(TAB_ACTIVE_USER_KEY, clean);
    } else {
      sessionStorage.removeItem(TAB_ACTIVE_USER_KEY);
    }
  } catch {
    // Ignore sessionStorage errors
  }
}

export function scopedStorageKey(baseKey: string): string {
  return `${baseKey}::${getActiveAccountScope()}`;
}

function getScopedItem(baseKey: string): string | null {
  try {
    const scoped = localStorage.getItem(scopedStorageKey(baseKey));
    if (scoped !== null) return scoped;
  } catch {
    // Ignore
  }
  return null;
}

function setScopedItem(baseKey: string, val: string): void {
  try {
    localStorage.setItem(scopedStorageKey(baseKey), val);
  } catch {
    // Ignore quota errors
  }
}

function removeScopedItem(baseKey: string): void {
  try {
    localStorage.removeItem(scopedStorageKey(baseKey));
  } catch {
    // Ignore
  }
}

function notifyEconomyUpdate(skipCloudSync = false): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(ECONOMY_EVENT, { detail: { skipCloudSync } }));
  }
}

export function isOwnerUnlocked(): boolean {
  try {
    return getScopedItem(OWNER_UNLOCK_KEY) === '1';
  } catch {
    return false;
  }
}

export function getServerRole(): StaffRole {
  try {
    if (isOwnerUnlocked()) return 'owner';
    const raw = getScopedItem(SERVER_ROLE_KEY);
    if (raw === 'owner' || raw === 'admin' || raw === 'helper' || raw === 'goliska_hattare') return raw;
    return 'player';
  } catch {
    return 'player';
  }
}

export function isHelperUnlocked(): boolean {
  try {
    return (
      isOwnerUnlocked() ||
      getScopedItem(HELPER_UNLOCK_KEY) === '1' ||
      getServerRole() === 'admin' ||
      getServerRole() === 'helper'
    );
  } catch {
    return false;
  }
}

export function setOwnerUnlocked(unlocked: boolean): void {
  try {
    if (unlocked) {
      setScopedItem(OWNER_UNLOCK_KEY, '1');
      setScopedItem(ADMIN_UNLOCK_KEY, '1');
      setScopedItem(HELPER_UNLOCK_KEY, '1');
      setScopedItem(SERVER_ROLE_KEY, 'owner');
    } else {
      removeScopedItem(OWNER_UNLOCK_KEY);
      removeScopedItem(HELPER_UNLOCK_KEY);
      removeScopedItem(SERVER_ROLE_KEY);
      removeScopedItem(OWNER_ALL_SEEDS_KEY);
      removeScopedItem(OWNER_FORCE_MUTATIONS_KEY);
    }
  } catch {
    // Ignore storage errors
  }
  notifyEconomyUpdate(true);
}

export function getOwnerAllSeedsStock(): boolean {
  try {
    return isOwnerUnlocked() && getScopedItem(OWNER_ALL_SEEDS_KEY) === '1';
  } catch {
    return false;
  }
}

export function setOwnerAllSeedsStock(enabled: boolean): void {
  try {
    if (enabled && isOwnerUnlocked()) {
      setScopedItem(OWNER_ALL_SEEDS_KEY, '1');
    } else {
      removeScopedItem(OWNER_ALL_SEEDS_KEY);
    }
  } catch {
    // Ignore
  }
  notifyEconomyUpdate();
}

export function getOwnerForceMutations(): boolean {
  try {
    return isOwnerUnlocked() && getScopedItem(OWNER_FORCE_MUTATIONS_KEY) === '1';
  } catch {
    return false;
  }
}

export function setOwnerForceMutations(enabled: boolean): void {
  try {
    if (enabled && isOwnerUnlocked()) {
      setScopedItem(OWNER_FORCE_MUTATIONS_KEY, '1');
    } else {
      removeScopedItem(OWNER_FORCE_MUTATIONS_KEY);
    }
  } catch {
    // Ignore
  }
  notifyEconomyUpdate();
}

export function isAdminUnlocked(): boolean {
  try {
    return isOwnerUnlocked() || getScopedItem(ADMIN_UNLOCK_KEY) === '1';
  } catch {
    return false;
  }
}

export function setAdminUnlocked(unlocked: boolean): void {
  try {
    if (unlocked) {
      setScopedItem(ADMIN_UNLOCK_KEY, '1');
    } else {
      removeScopedItem(ADMIN_UNLOCK_KEY);
      removeScopedItem(ADMIN_GOD_KEY);
      removeScopedItem(ADMIN_SPEED_KEY);
      removeScopedItem(ADMIN_NOMATH_KEY);
    }
  } catch {
    // Ignore storage errors
  }
  notifyEconomyUpdate();
}

export function getAdminGodMode(): boolean {
  try {
    return isAdminUnlocked() && getScopedItem(ADMIN_GOD_KEY) === '1';
  } catch {
    return false;
  }
}

export function setAdminGodMode(enabled: boolean): void {
  try {
    if (enabled && isAdminUnlocked()) setScopedItem(ADMIN_GOD_KEY, '1');
    else removeScopedItem(ADMIN_GOD_KEY);
  } catch {
    // Ignore
  }
  notifyEconomyUpdate();
}

export function getAdminSpeedBoost(): boolean {
  try {
    return isAdminUnlocked() && getScopedItem(ADMIN_SPEED_KEY) === '1';
  } catch {
    return false;
  }
}

export function setAdminSpeedBoost(enabled: boolean): void {
  try {
    if (enabled && isAdminUnlocked()) setScopedItem(ADMIN_SPEED_KEY, '1');
    else removeScopedItem(ADMIN_SPEED_KEY);
  } catch {
    // Ignore
  }
  notifyEconomyUpdate();
}

export function getAdminNoMathMode(): boolean {
  try {
    return isAdminUnlocked() && getScopedItem(ADMIN_NOMATH_KEY) === '1';
  } catch {
    return false;
  }
}

export function setAdminNoMathMode(enabled: boolean): void {
  try {
    if (enabled && isAdminUnlocked()) setScopedItem(ADMIN_NOMATH_KEY, '1');
    else removeScopedItem(ADMIN_NOMATH_KEY);
  } catch {
    // Ignore
  }
  notifyEconomyUpdate();
}

let lastLocalCoinMutationAt = 0;

export function getLastLocalCoinMutationAt(): number {
  return lastLocalCoinMutationAt;
}

export function getCoins(): number {
  try {
    const raw = getScopedItem(COINS_KEY);
    if (raw === null) return 0;
    const n = Number(raw);
    return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
  } catch {
    return 0;
  }
}

export function addCoins(delta: number): number {
  const num = Number(delta);
  if (!Number.isFinite(num) || num === 0) return getCoins();
  const cleanDelta = num > 0 && num < 1 ? 1 : Math.trunc(num);
  if (cleanDelta === 0) return getCoins();
  const next = Math.max(0, getCoins() + cleanDelta);
  lastLocalCoinMutationAt = Date.now();
  setScopedItem(COINS_KEY, String(next));
  notifyEconomyUpdate();
  return next;
}

export function setCoins(amount: number): number {
  const next = Math.max(0, Math.floor(Number.isFinite(amount) ? amount : 0));
  lastLocalCoinMutationAt = Date.now();
  setScopedItem(COINS_KEY, String(next));
  notifyEconomyUpdate();
  return next;
}

export function getOwnedItems(): string[] {
  try {
    const raw = getScopedItem(OWNED_KEY);
    if (!raw) return [...DEFAULT_OWNED];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return Array.from(new Set([...DEFAULT_OWNED, ...parsed.filter((x) => typeof x === 'string')]));
    }
  } catch {
    // Ignore parse errors
  }
  return [...DEFAULT_OWNED];
}

export function unlockAllAvatarItems(): string[] {
  const allIds = AVATAR_SHOP_ITEMS.map((i) => i.id);
  setScopedItem(OWNED_KEY, JSON.stringify(allIds));
  notifyEconomyUpdate();
  return allIds;
}

export function grantAvatarItem(itemId: string): AvatarShopItem | null {
  const item = AVATAR_SHOP_ITEMS.find((i) => i.id === itemId);
  if (!item) return null;
  const owned = getOwnedItems();
  if (!owned.includes(item.id)) {
    owned.push(item.id);
    setScopedItem(OWNED_KEY, JSON.stringify(owned));
  }
  equipItem(item);
  return item;
}

export function getAvatarConfig(): AvatarConfig {
  try {
    const raw = getScopedItem(CONFIG_KEY);
    if (!raw) return { ...DEFAULT_CONFIG };
    const parsed = JSON.parse(raw) as Partial<AvatarConfig>;
    return {
      skinId: parsed.skinId || DEFAULT_CONFIG.skinId,
      shirtId: parsed.shirtId || DEFAULT_CONFIG.shirtId,
      pantsId: parsed.pantsId || DEFAULT_CONFIG.pantsId,
      faceId: parsed.faceId || DEFAULT_CONFIG.faceId,
      hatId: parsed.hatId || DEFAULT_CONFIG.hatId,
      gearId: parsed.gearId || DEFAULT_CONFIG.gearId
    };
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

export function equipItem(item: AvatarShopItem): AvatarConfig {
  const cur = getAvatarConfig();
  const next: AvatarConfig = { ...cur };
  if (item.category === 'skin') next.skinId = item.id;
  if (item.category === 'shirt') next.shirtId = item.id;
  if (item.category === 'pants') next.pantsId = item.id;
  if (item.category === 'face') next.faceId = item.id;
  if (item.category === 'hat') next.hatId = item.id;
  if (item.category === 'gear') next.gearId = item.id;
  setScopedItem(CONFIG_KEY, JSON.stringify(next));
  notifyEconomyUpdate();
  return next;
}

export function buyOrEquipAvatarItem(itemId: string): {
  ok: boolean;
  reason?: string;
  coins: number;
  owned: string[];
  config: AvatarConfig;
} {
  const item = AVATAR_SHOP_ITEMS.find((i) => i.id === itemId);
  if (!item) {
    return {
      ok: false,
      reason: 'Föremålet hittades inte.',
      coins: getCoins(),
      owned: getOwnedItems(),
      config: getAvatarConfig()
    };
  }

  const owned = getOwnedItems();
  let coins = getCoins();

  if (!owned.includes(item.id)) {
    if (coins < item.price) {
      return {
        ok: false,
        reason: `Behöver ${item.price - coins} fler mynt!`,
        coins,
        owned,
        config: getAvatarConfig()
      };
    }
    coins -= item.price;
    owned.push(item.id);
    lastLocalCoinMutationAt = Date.now();
    setScopedItem(COINS_KEY, String(coins));
    setScopedItem(OWNED_KEY, JSON.stringify(owned));
  }

  const config = equipItem(item);
  return { ok: true, coins, owned, config };
}

export function getItemById(id: string): AvatarShopItem | undefined {
  return AVATAR_SHOP_ITEMS.find((i) => i.id === id);
}

export function exportAvatarSnapshot() {
  return {
    coins: getCoins(),
    owned: getOwnedItems(),
    config: getAvatarConfig(),
    isAdmin: isAdminUnlocked(),
    isHelper: isHelperUnlocked(),
    serverRole: getServerRole(),
    isOwner: isOwnerUnlocked(),
    ownerAllSeedsStock: getOwnerAllSeedsStock(),
    ownerForceMutations: getOwnerForceMutations(),
    godMode: getAdminGodMode(),
    speedBoost: getAdminSpeedBoost(),
    noMathMode: getAdminNoMathMode()
  };
}

export function hydrateAvatarSnapshot(
  snap: {
    coins?: number;
    owned?: string[];
    config?: Partial<AvatarConfig>;
    isAdmin?: boolean;
    isHelper?: boolean;
    serverRole?: StaffRole;
    isOwner?: boolean;
    ownerAllSeedsStock?: boolean;
    ownerForceMutations?: boolean;
    godMode?: boolean;
    speedBoost?: boolean;
    noMathMode?: boolean;
  },
  opts?: { protectRecentCoinsMs?: number }
): void {
  try {
    if (typeof snap.coins === 'number') {
      const incoming = Math.max(0, Math.floor(snap.coins));
      const curLocal = getCoins();
      const protectMs = opts?.protectRecentCoinsMs ?? 0;
      const recentlyMutated = protectMs > 0 && Date.now() - lastLocalCoinMutationAt < protectMs;
      if (!recentlyMutated || incoming >= curLocal) {
        setScopedItem(COINS_KEY, String(incoming));
      }
    }
    if (Array.isArray(snap.owned)) {
      const localOwned = getOwnedItems();
      const merged = Array.from(new Set([...DEFAULT_OWNED, ...localOwned, ...snap.owned.filter((x) => typeof x === 'string')]));
      setScopedItem(OWNED_KEY, JSON.stringify(merged));
    }
    if (snap.config && typeof snap.config === 'object') {
      setScopedItem(
        CONFIG_KEY,
        JSON.stringify({
          skinId: snap.config.skinId || DEFAULT_CONFIG.skinId,
          shirtId: snap.config.shirtId || DEFAULT_CONFIG.shirtId,
          pantsId: snap.config.pantsId || DEFAULT_CONFIG.pantsId,
          faceId: snap.config.faceId || DEFAULT_CONFIG.faceId,
          hatId: snap.config.hatId || DEFAULT_CONFIG.hatId,
          gearId: snap.config.gearId || DEFAULT_CONFIG.gearId
        })
      );
    }

    const role: StaffRole = snap.isOwner
      ? 'owner'
      : snap.serverRole === 'admin'
      ? 'admin'
      : snap.serverRole === 'helper' || snap.isHelper
      ? 'helper'
      : snap.serverRole === 'goliska_hattare'
      ? 'goliska_hattare'
      : 'player';

    setScopedItem(SERVER_ROLE_KEY, role);

    if (role === 'owner') {
      setScopedItem(OWNER_UNLOCK_KEY, '1');
      if (snap.ownerAllSeedsStock) setScopedItem(OWNER_ALL_SEEDS_KEY, '1');
      else removeScopedItem(OWNER_ALL_SEEDS_KEY);
      if (snap.ownerForceMutations) setScopedItem(OWNER_FORCE_MUTATIONS_KEY, '1');
      else removeScopedItem(OWNER_FORCE_MUTATIONS_KEY);
    } else {
      removeScopedItem(OWNER_UNLOCK_KEY);
      removeScopedItem(OWNER_ALL_SEEDS_KEY);
      removeScopedItem(OWNER_FORCE_MUTATIONS_KEY);
    }

    if (role === 'owner' || role === 'admin' || role === 'helper') {
      setScopedItem(HELPER_UNLOCK_KEY, '1');
    } else {
      removeScopedItem(HELPER_UNLOCK_KEY);
    }

    if (role === 'owner' || role === 'admin') {
      setScopedItem(ADMIN_UNLOCK_KEY, '1');
      if (snap.godMode) setScopedItem(ADMIN_GOD_KEY, '1');
      else removeScopedItem(ADMIN_GOD_KEY);
      if (snap.speedBoost) setScopedItem(ADMIN_SPEED_KEY, '1');
      else removeScopedItem(ADMIN_SPEED_KEY);
      if (snap.noMathMode) setScopedItem(ADMIN_NOMATH_KEY, '1');
      else removeScopedItem(ADMIN_NOMATH_KEY);
    } else {
      removeScopedItem(ADMIN_UNLOCK_KEY);
      removeScopedItem(ADMIN_GOD_KEY);
      removeScopedItem(ADMIN_SPEED_KEY);
      removeScopedItem(ADMIN_NOMATH_KEY);
    }
  } catch {
    // Ignore storage errors
  }
  notifyEconomyUpdate(true);
}

export function useMathEconomy(): {
  coins: number;
  owned: string[];
  config: AvatarConfig;
  isAdmin: boolean;
  isHelper: boolean;
  serverRole: StaffRole;
  isOwner: boolean;
  ownerAllSeedsStock: boolean;
  ownerForceMutations: boolean;
  godMode: boolean;
  speedBoost: boolean;
  noMathMode: boolean;
} {
  const [state, setState] = useState(() => ({
    coins: getCoins(),
    owned: getOwnedItems(),
    config: getAvatarConfig(),
    isAdmin: isAdminUnlocked(),
    isHelper: isHelperUnlocked(),
    serverRole: getServerRole(),
    isOwner: isOwnerUnlocked(),
    ownerAllSeedsStock: getOwnerAllSeedsStock(),
    ownerForceMutations: getOwnerForceMutations(),
    godMode: getAdminGodMode(),
    speedBoost: getAdminSpeedBoost(),
    noMathMode: getAdminNoMathMode()
  }));

  useEffect(() => {
    const sync = () => {
      setState({
        coins: getCoins(),
        owned: getOwnedItems(),
        config: getAvatarConfig(),
        isAdmin: isAdminUnlocked(),
        isHelper: isHelperUnlocked(),
        serverRole: getServerRole(),
        isOwner: isOwnerUnlocked(),
        ownerAllSeedsStock: getOwnerAllSeedsStock(),
        ownerForceMutations: getOwnerForceMutations(),
        godMode: getAdminGodMode(),
        speedBoost: getAdminSpeedBoost(),
        noMathMode: getAdminNoMathMode()
      });
    };
    const onStorage = (ev: StorageEvent) => {
      if (!ev.key || ev.key.endsWith(`::${getActiveAccountScope()}`)) {
        sync();
      }
    };
    window.addEventListener(ECONOMY_EVENT, sync);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(ECONOMY_EVENT, sync);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  return state;
}
