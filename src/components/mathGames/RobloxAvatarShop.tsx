import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Coins, Check, Lock, Sparkles, Search, RotateCw, Hand, Zap } from 'lucide-react';
import {
  AVATAR_CATEGORY_LABELS,
  AVATAR_SHOP_ITEMS,
  buyOrEquipAvatarItem,
  useMathEconomy,
  type AvatarCategory,
  type AvatarRarity
} from './avatarStore';
import {
  buildRobloxAvatar,
  createThreeContext,
  disposeObjectResources,
  type ArticulatedHero
} from './threeHelpers';

const CATEGORIES: AvatarCategory[] = ['shirt', 'pants', 'hat', 'gear', 'face', 'skin'];

const RARITY_FILTERS: Array<{ id: 'all' | AvatarRarity; label: string; dot: string }> = [
  { id: 'all', label: 'Alla', dot: '#64748b' },
  { id: 'common', label: 'Vanlig', dot: '#94a3b8' },
  { id: 'rare', label: 'Sällsynt', dot: '#38bdf8' },
  { id: 'epic', label: 'Episk', dot: '#a855f7' },
  { id: 'legendary', label: 'Legendarisk', dot: '#f59e0b' },
  { id: 'mythic', label: 'Mytisk', dot: '#ec4899' }
];

const RARITY_BORDER: Record<AvatarRarity, string> = {
  common: '#cbd5e1',
  rare: '#38bdf8',
  epic: '#a855f7',
  legendary: '#f59e0b',
  mythic: '#ec4899'
};

type PoseMode = 'spin' | 'wave' | 'jump';
const PAGE_SIZE = 48;

export default function RobloxAvatarShop({
  onPlayGames
}: {
  onPlayGames?: () => void;
}) {
  const { coins, owned, config } = useMathEconomy();
  const [activeCat, setActiveCat] = useState<AvatarCategory>('shirt');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [rarityFilter, setRarityFilter] = useState<'all' | AvatarRarity>('all');
  const [onlyOwned, setOnlyOwned] = useState<boolean>(false);
  const [visibleCount, setVisibleCount] = useState<number>(PAGE_SIZE);
  const [poseMode, setPoseMode] = useState<PoseMode>('spin');
  const [notice, setNotice] = useState<{ text: string; ok: boolean } | null>(null);

  const previewRef = useRef<HTMLDivElement>(null);
  const heroRef = useRef<ArticulatedHero | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const poseModeRef = useRef<PoseMode>('spin');
  const dragRef = useRef<{ active: boolean; lastX: number; rotY: number }>({
    active: false,
    lastX: 0,
    rotY: 0.35
  });

  useEffect(() => {
    poseModeRef.current = poseMode;
  }, [poseMode]);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [activeCat, searchQuery, rarityFilter, onlyOwned]);

  // Mount single 3D preview renderer
  useEffect(() => {
    const mount = previewRef.current;
    if (!mount) return;

    const ctx3d = createThreeContext(mount, {
      skyColor: 0x0f172a,
      fogNear: 14,
      fogFar: 40,
      fov: 42
    });
    const { scene, camera, renderer, isSoftwareGl } = ctx3d;
    sceneRef.current = scene;

    camera.position.set(0, 1.55, 4.35);
    camera.lookAt(0, 1.08, 0);

    // Pedestal floor + stage ring
    const floor = new THREE.Mesh(
      new THREE.CylinderGeometry(2.4, 2.6, 0.25, 28),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55, metalness: 0.2 })
    );
    floor.position.y = -0.125;
    floor.receiveShadow = true;
    const rim = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 1.25, 0.14, 24),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.25 })
    );
    rim.position.y = 0.05;
    scene.add(floor, rim);

    let frameId = 0;
    let disposed = false;
    let elapsed = 0;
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
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const dt = Math.min(clock.getDelta(), 0.05);
      elapsed += dt;
      const mode = poseModeRef.current;

      if (!dragRef.current.active && mode === 'spin') {
        dragRef.current.rotY += dt * 0.72;
      }

      const hero = heroRef.current;
      if (hero) {
        hero.group.rotation.y = dragRef.current.rotY;
        if (mode === 'wave') {
          hero.group.position.y = 0.12;
          hero.rightArm.rotation.x = -2.45 + Math.sin(elapsed * 6.5) * 0.35;
          hero.rightArm.rotation.z = -0.35 + Math.cos(elapsed * 6.5) * 0.25;
          hero.leftArm.rotation.x = Math.sin(elapsed * 2) * 0.08;
          hero.leftLeg.rotation.x = 0;
          hero.rightLeg.rotation.x = 0;
          hero.head.rotation.y = Math.sin(elapsed * 2.5) * 0.15;
        } else if (mode === 'jump') {
          const hop = Math.abs(Math.sin(elapsed * 4.5));
          hero.group.position.y = 0.12 + hop * 0.55;
          hero.leftArm.rotation.x = -hop * 1.3;
          hero.rightArm.rotation.x = -hop * 1.3;
          hero.rightArm.rotation.z = 0;
          hero.leftLeg.rotation.x = hop * 0.35;
          hero.rightLeg.rotation.x = -hop * 0.35;
          hero.head.rotation.y = 0;
        } else {
          hero.group.position.y = 0.12;
          hero.leftArm.rotation.x = Math.sin(elapsed * 2.2) * 0.12;
          hero.rightArm.rotation.x = -Math.sin(elapsed * 2.2) * 0.12;
          hero.rightArm.rotation.z = 0;
          hero.leftLeg.rotation.x = 0;
          hero.rightLeg.rotation.x = 0;
          hero.head.rotation.y = 0;
        }
      }
      renderer.render(scene, camera);
      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    }

    if (!isSoftwareGl) renderer.compile(scene, camera);
    if (isSoftwareGl) afterDraw(tick);
    else frameId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      sceneRef.current = null;
      heroRef.current = null;
      ctx3d.dispose();
    };
  }, []);

  // Rebuild 3D Roblox model inside preview whenever avatar config updates
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    if (heroRef.current) {
      scene.remove(heroRef.current.group);
      disposeObjectResources(heroRef.current.group);
      heroRef.current = null;
    }
    const hero = buildRobloxAvatar(config);
    hero.group.position.set(0, 0.12, 0);
    hero.group.rotation.y = dragRef.current.rotY;
    scene.add(hero.group);
    heroRef.current = hero;
  }, [config]);

  const equippedIdForCategory = (cat: AvatarCategory): string => {
    if (cat === 'skin') return config.skinId;
    if (cat === 'shirt') return config.shirtId;
    if (cat === 'pants') return config.pantsId;
    if (cat === 'face') return config.faceId;
    if (cat === 'hat') return config.hatId;
    return config.gearId;
  };

  const handleSelectOrBuy = (itemId: string) => {
    const res = buyOrEquipAvatarItem(itemId);
    if (!res.ok) {
      setNotice({ text: res.reason ?? 'För få mynt!', ok: false });
    } else {
      const wasBought = !owned.includes(itemId);
      setNotice({
        text: wasBought ? 'Köpt och utrustad på din 3D-avatar!' : 'Avatar uppdaterad!',
        ok: true
      });
    }
  };

  const ownedSet = useMemo(() => new Set(owned), [owned]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return AVATAR_SHOP_ITEMS.filter((item) => {
      if (item.category !== activeCat) return false;
      if (rarityFilter !== 'all' && (item.rarity ?? 'common') !== rarityFilter) return false;
      if (onlyOwned && !ownedSet.has(item.id)) return false;
      if (q && !item.name.toLowerCase().includes(q) && !item.id.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [activeCat, rarityFilter, onlyOwned, ownedSet, searchQuery]);

  const visibleItems = filteredItems.slice(0, visibleCount);
  const currentEquipped = equippedIdForCategory(activeCat);

  return (
    <section className="bg-white rounded-xl p-5 sm:p-6 border border-[#d5e7f5] shadow-sm space-y-5">
      {/* Header + Persistent Coins Wallet */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="text-xl sm:text-2xl font-black text-[#111827]">Butik</h1>
          <span className="px-2.5 py-1 rounded-lg bg-[#e0f2fe] text-[#0369a1] text-xs font-black">
            {AVATAR_SHOP_ITEMS.length} saker
          </span>
        </div>
        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#fef9c3] border-2 border-[#eab308] text-[#854d0e] font-black text-base tabular-nums shadow-sm">
          <Coins className="w-5 h-5 text-[#ca8a04]" />
          <span>{coins} mynt</span>
        </div>
      </div>

      {notice && (
        <div
          className={`px-4 py-2.5 rounded-lg text-xs font-extrabold flex items-center justify-between ${
            notice.ok
              ? 'bg-[#dcfce7] text-[#166534] border border-[#86efac]'
              : 'bg-[#fee2e2] text-[#991b1b] border border-[#fca5a5]'
          }`}
        >
          <span>{notice.text}</span>
          {!notice.ok && onPlayGames && (
            <button
              type="button"
              onClick={onPlayGames}
              className="px-3 py-1 rounded bg-[#234f32] text-white text-[11px] font-bold cursor-pointer"
            >
              Spela för fler mynt →
            </button>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
        {/* Left: Sticky Live 3D Roblox Avatar Preview + Pose Controls */}
        <div className="md:col-span-5 md:sticky md:top-4 space-y-2.5">
          <div
            ref={previewRef}
            onPointerDown={(e) => {
              dragRef.current.active = true;
              dragRef.current.lastX = e.clientX;
            }}
            onPointerMove={(e) => {
              if (!dragRef.current.active) return;
              const dx = e.clientX - dragRef.current.lastX;
              dragRef.current.lastX = e.clientX;
              dragRef.current.rotY += dx * 0.015;
            }}
            onPointerUp={() => {
              dragRef.current.active = false;
            }}
            onPointerLeave={() => {
              dragRef.current.active = false;
            }}
            className="w-full h-[320px] rounded-xl overflow-hidden border-2 border-[#334155] bg-[#0f172a] cursor-grab active:cursor-grabbing"
          />

          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => setPoseMode('spin')}
              className={`py-2 px-2 rounded-lg text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer border ${
                poseMode === 'spin'
                  ? 'bg-[#0284c7] text-white border-[#0284c7]'
                  : 'bg-[#f8fafc] text-[#334155] border-[#cbd5e1]'
              }`}
            >
              <RotateCw className="w-3.5 h-3.5" />
              <span>Snurra</span>
            </button>
            <button
              type="button"
              onClick={() => setPoseMode('wave')}
              className={`py-2 px-2 rounded-lg text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer border ${
                poseMode === 'wave'
                  ? 'bg-[#0284c7] text-white border-[#0284c7]'
                  : 'bg-[#f8fafc] text-[#334155] border-[#cbd5e1]'
              }`}
            >
              <Hand className="w-3.5 h-3.5" />
              <span>Vinka</span>
            </button>
            <button
              type="button"
              onClick={() => setPoseMode('jump')}
              className={`py-2 px-2 rounded-lg text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer border ${
                poseMode === 'jump'
                  ? 'bg-[#0284c7] text-white border-[#0284c7]'
                  : 'bg-[#f8fafc] text-[#334155] border-[#cbd5e1]'
              }`}
            >
              <Zap className="w-3.5 h-3.5" />
              <span>Hoppa</span>
            </button>
          </div>
        </div>

        {/* Right: Category Tabs, Search, Rarity Filter & Shop Grid */}
        <div className="md:col-span-7 space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {CATEGORIES.map((cat) => {
              const catCount = AVATAR_SHOP_ITEMS.filter((i) => i.category === cat).length;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    setActiveCat(cat);
                    setNotice(null);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer transition-colors ${
                    activeCat === cat
                      ? 'bg-[#234f32] text-white'
                      : 'bg-[#e8f4fc] text-[#1f2937] hover:bg-[#37a7e9] hover:text-white'
                  }`}
                >
                  {AVATAR_CATEGORY_LABELS[cat]} ({catCount})
                </button>
              );
            })}
          </div>

          {/* Search & Owned Filter */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[160px]">
              <Search className="w-3.5 h-3.5 text-[#64748b] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Sök i butiken..."
                className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-[#f8fafc] border border-[#cbd5e1] text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#37a7e9]"
              />
            </div>
            <button
              type="button"
              onClick={() => setOnlyOwned((v) => !v)}
              className={`px-3 py-1.5 rounded-lg text-xs font-black cursor-pointer border whitespace-nowrap ${
                onlyOwned
                  ? 'bg-[#16a34a] text-white border-[#16a34a]'
                  : 'bg-[#f8fafc] text-[#334155] border-[#cbd5e1]'
              }`}
            >
              Bara ägda ({ownedSet.size})
            </button>
          </div>

          {/* Rarity Filter Bar */}
          <div className="flex flex-wrap gap-1">
            {RARITY_FILTERS.map((rf) => (
              <button
                key={rf.id}
                type="button"
                onClick={() => setRarityFilter(rf.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-black cursor-pointer inline-flex items-center gap-1.5 border ${
                  rarityFilter === rf.id
                    ? 'bg-[#0f172a] text-white border-[#0f172a]'
                    : 'bg-white text-[#475569] border-[#e2e8f0] hover:border-[#37a7e9]'
                }`}
              >
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: rf.dot }} />
                <span>{rf.label}</span>
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-[440px] overflow-y-auto pr-1">
            {visibleItems.length === 0 ? (
              <div className="col-span-full py-8 text-center text-xs font-bold text-[#64748b]">
                Inga saker matchade din sökning.
              </div>
            ) : (
              visibleItems.map((item) => {
                const isOwned = ownedSet.has(item.id);
                const isEquipped = currentEquipped === item.id;
                const canAfford = coins >= item.price;
                const rarity: AvatarRarity = item.rarity ?? 'common';
                const swatchStyle = item.accent
                  ? { background: `linear-gradient(135deg, ${item.color} 55%, ${item.accent} 55%)` }
                  : { backgroundColor: item.color };
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectOrBuy(item.id)}
                    style={{
                      borderColor: isEquipped ? '#16a34a' : RARITY_BORDER[rarity]
                    }}
                    className={`rounded-xl p-2.5 border-2 text-left transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                      isEquipped ? 'bg-[#f0fdf4] shadow-sm' : 'bg-white hover:brightness-98'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="w-7 h-7 rounded-lg border border-black/15 shrink-0 shadow-inner"
                        style={swatchStyle}
                      />
                      <span className="text-xs font-extrabold text-[#111827] leading-tight line-clamp-2">
                        {item.name}
                      </span>
                    </div>

                    <div className="flex items-center justify-between pt-1 border-t border-[#f1f5f9]">
                      {isEquipped ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-black text-[#16a34a]">
                          <Check className="w-3.5 h-3.5" />
                          <span>Vald</span>
                        </span>
                      ) : isOwned ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#37a7e9]">
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>Använd</span>
                        </span>
                      ) : (
                        <span
                          className={`inline-flex items-center gap-1 text-[11px] font-black ${
                            canAfford ? 'text-[#ca8a04]' : 'text-[#94a3b8]'
                          }`}
                        >
                          {!canAfford && <Lock className="w-3 h-3" />}
                          <Coins className="w-3.5 h-3.5" />
                          <span>{item.price}</span>
                        </span>
                      )}
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: RARITY_BORDER[rarity] }}
                      />
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {filteredItems.length > visibleItems.length && (
            <button
              type="button"
              onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
              className="w-full py-2.5 rounded-xl bg-[#e8f4fc] hover:bg-[#37a7e9] hover:text-white text-[#0c4a6e] text-xs font-black cursor-pointer transition-colors"
            >
              Visa fler ({filteredItems.length - visibleItems.length} kvar)
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
