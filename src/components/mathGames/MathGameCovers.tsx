import React, { useState } from 'react';
import type { MathGameSlug } from './mathQuestionEngine';
import runnerCoverImg from '../../assets/images/runner_cover_1796818554696.jpg';
import tsunamiCoverImg from '../../assets/images/tsunami_cover_1796818554996.jpg';
import gardenCoverImg from '../../assets/images/garden_cover_1796818557306.jpg';
import highwayCoverImg from '../../assets/images/highway_cover_1796818554986.jpg';
import blockyCoverImg from '../../assets/images/blocky_cover_1796818555175.jpg';
import fishingCoverImg from '../../assets/images/fishing_cover_1796818554711.jpg';
import obbyCoverImg from '../../assets/images/obby_cover_1797427015974.jpg';
import eggsCoverImg from '../../assets/images/eggs_cover_1797427014015.jpg';
import pandaresortCoverImg from '../../assets/images/pandaresort_cover_1797427016069.jpg';
import mageCoverImg from '../../assets/images/mage_cover_1797427014876.jpg';
import pacmanCoverImg from '../../assets/images/pacman_cover_1797427016737.jpg';
import towerCoverImg from '../../assets/images/tower_cover_1797427016180.jpg';
import stealBrainrotCoverImg from '../../assets/images/steal_brainrot_cover_1797588320760.jpg';

function CoverArtworkFrame({
  src,
  title,
  badge,
  badgeBorder,
  badgeText,
  promptTag
}: {
  src: string;
  title: string;
  badge: string;
  badgeBorder: string;
  badgeText: string;
  promptTag?: string;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className="relative w-full h-full overflow-hidden bg-gradient-to-br from-[#0f172a] via-[#1e293b] to-[#020617] select-none">
      {!imgFailed ? (
        <img
          src={src}
          alt={title}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
        />
      ) : (
        <div className="w-full h-full flex items-center justify-center p-4 text-center">
          <span className="text-sm font-black text-white/90">{title}</span>
        </div>
      )}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(180deg, rgba(2,6,23,0.42) 0%, rgba(2,6,23,0) 36%, rgba(2,6,23,0.52) 100%)'
        }}
      />
      <div
        className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-[#0f172a]/90 text-[10px] font-black tracking-wide shadow-md border whitespace-nowrap"
        style={{ borderColor: badgeBorder, color: badgeText }}
      >
        {badge}
      </div>
      {promptTag && (
        <div className="absolute top-2 right-2 px-2 py-0.5 rounded-md bg-[#0f172a]/90 border border-[#facc15]/80 text-[#fef08a] text-[10px] font-black shadow-md whitespace-nowrap">
          {promptTag}
        </div>
      )}
    </div>
  );
}

export function MathGameCover({ slug, title }: { slug: MathGameSlug; title: string }) {
  switch (slug) {
    case 'runner-3x3':
      return (
        <CoverArtworkFrame
          src={runnerCoverImg}
          title={title}
          badge="🏃 SPEED RUN 3D"
          badgeBorder="#22c55e"
          badgeText="#4ade80"
          promptTag="3 × 8 = 24"
        />
      );

    case 'tsunami-3x3':
      return (
        <CoverArtworkFrame
          src={tsunamiCoverImg}
          title={title}
          badge="🌊 TSUNAMI RUN 3D"
          badgeBorder="#38bdf8"
          badgeText="#7dd3fc"
          promptTag="BRAINROTS"
        />
      );

    case 'garden-3x3':
      return (
        <CoverArtworkFrame
          src={gardenCoverImg}
          title={title}
          badge="🌱 SUNNY GARDEN"
          badgeBorder="#22c55e"
          badgeText="#86efac"
          promptTag="BILJARDER"
        />
      );

    case 'highway-3x3':
      return (
        <CoverArtworkFrame
          src={highwayCoverImg}
          title={title}
          badge="🏎️ NITRO RACER"
          badgeBorder="#ec4899"
          badgeText="#f9a8d4"
          promptTag="6 × 7 = 42"
        />
      );

    case 'blocky-3x3':
      return (
        <CoverArtworkFrame
          src={blockyCoverImg}
          title={title}
          badge="⛏️ VOXEL MINER 3D"
          badgeBorder="#22d3ee"
          badgeText="#67e8f9"
          promptTag="6 × 9 = 54"
        />
      );

    case 'fishing-3x3':
      return (
        <CoverArtworkFrame
          src={fishingCoverImg}
          title={title}
          badge="🎣 FISHING ISLAND"
          badgeBorder="#38bdf8"
          badgeText="#7dd3fc"
          promptTag="5 × 8 = 40"
        />
      );

    case 'obby-3x3':
      return (
        <CoverArtworkFrame
          src={obbyCoverImg}
          title={title}
          badge="🧗 OBBY PARKOUR"
          badgeBorder="#ec4899"
          badgeText="#f9a8d4"
          promptTag="5 × 9 = 45"
        />
      );

    case 'eggs-3x3':
      return (
        <CoverArtworkFrame
          src={eggsCoverImg}
          title={title}
          badge="🥚 EGG HUNTER 3D"
          badgeBorder="#f59e0b"
          badgeText="#fde047"
          promptTag="6 × 6 = 36"
        />
      );

    case 'pandaresort-3x3':
      return (
        <CoverArtworkFrame
          src={pandaresortCoverImg}
          title={title}
          badge="🐼 PANDA RESORT"
          badgeBorder="#10b981"
          badgeText="#6ee7b7"
          promptTag="7 × 4 = 28"
        />
      );

    case 'mage-3x3':
      return (
        <CoverArtworkFrame
          src={mageCoverImg}
          title={title}
          badge="🧙 WIZARD 3D"
          badgeBorder="#a855f7"
          badgeText="#d8b4fe"
          promptTag="7 × 8 = 56"
        />
      );

    case 'pacman-3x3':
      return (
        <CoverArtworkFrame
          src={pacmanCoverImg}
          title={title}
          badge="🍒 PAC-MAZE 3D"
          badgeBorder="#facc15"
          badgeText="#fde047"
          promptTag="8 × 9 = 72"
        />
      );

    case 'tower-3x3':
      return (
        <CoverArtworkFrame
          src={towerCoverImg}
          title={title}
          badge="🏰 TOWER DEFENSE"
          badgeBorder="#f97316"
          badgeText="#fdba74"
          promptTag="9 × 6 = 54"
        />
      );

    case 'steal-brainrot-3x3':
      return (
        <CoverArtworkFrame
          src={stealBrainrotCoverImg}
          title={title}
          badge="🧠 STEAL A BRAINROT"
          badgeBorder="#d946ef"
          badgeText="#f0abfc"
          promptTag="NY! 1:1"
        />
      );

    case 'snake-3x3':
      return (
        <svg viewBox="0 0 240 180" className="w-full h-full select-none" role="img" aria-label={title}>
          <defs>
            <linearGradient id="mgc-snake-bg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#021813" />
              <stop offset="55%" stopColor="#064e3b" />
              <stop offset="100%" stopColor="#022c22" />
            </linearGradient>
            <linearGradient id="mgc-snake-body" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#86efac" />
              <stop offset="50%" stopColor="#22c55e" />
              <stop offset="100%" stopColor="#15803d" />
            </linearGradient>
            <radialGradient id="mgc-snake-apple" cx="35%" cy="32%" r="68%">
              <stop offset="0%" stopColor="#fecaca" />
              <stop offset="45%" stopColor="#ef4444" />
              <stop offset="100%" stopColor="#991b1b" />
            </radialGradient>
            <radialGradient id="mgc-snake-aura" cx="65%" cy="52%" r="55%">
              <stop offset="0%" stopColor="#34d399" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#021813" stopOpacity="0" />
            </radialGradient>
            <filter id="mgc-snake-glow" x="-25%" y="-25%" width="150%" height="150%">
              <feGaussianBlur stdDeviation="3.5" result="b" />
              <feMerge>
                <feMergeNode in="b" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          <rect width="240" height="180" fill="url(#mgc-snake-bg)" />
          <rect width="240" height="180" fill="url(#mgc-snake-aura)" />
          {/* Perspective Cyber Grid Floor */}
          <polygon points="0,180 28,96 212,96 240,180" fill="#065f46" opacity="0.48" />
          <path
            d="M28,96 L212,96 M14,122 L226,122 M4,150 L236,150 M55,96 L20,180 M90,96 L72,180 M120,96 L120,180 M150,96 L168,180 M185,96 L220,180"
            stroke="#34d399"
            strokeOpacity="0.28"
            strokeWidth="1.2"
          />
          <ellipse cx="112" cy="134" rx="82" ry="16" fill="#000000" opacity="0.35" />
          {/* 3D Segmented Cyber Snake */}
          <g filter="url(#mgc-snake-glow)">
            <rect x="26" y="114" width="22" height="22" rx="7" fill="#15803d" stroke="#4ade80" strokeWidth="1.2" />
            <rect x="52" y="108" width="24" height="24" rx="7" fill="#16a34a" stroke="#86efac" strokeWidth="1.4" />
            <rect x="80" y="102" width="25" height="25" rx="8" fill="#22c55e" stroke="#bbf7d0" strokeWidth="1.5" />
            <rect x="109" y="100" width="26" height="26" rx="8" fill="#22c55e" stroke="#bbf7d0" strokeWidth="1.6" />
            <rect x="139" y="96" width="32" height="32" rx="10" fill="url(#mgc-snake-body)" stroke="#ecfdf5" strokeWidth="2.2" />
            <circle cx="160" cy="105" r="3.4" fill="#020617" />
            <circle cx="160" cy="119" r="3.4" fill="#020617" />
            <circle cx="161" cy="104" r="1.1" fill="#ffffff" />
            <circle cx="161" cy="118" r="1.1" fill="#ffffff" />
            <path d="M171,112 L187,112 L193,106 M187,112 L193,118" stroke="#fb7185" strokeWidth="2.4" fill="none" strokeLinecap="round" />
          </g>
          {/* Floating Math Apples */}
          <g transform="translate(198, 66)" filter="url(#mgc-snake-glow)">
            <circle cx="0" cy="0" r="18" fill="url(#mgc-snake-apple)" stroke="#fecaca" strokeWidth="2.2" />
            <path d="M0,-18 Q6,-26 11,-20" stroke="#4ade80" strokeWidth="2.6" fill="none" />
            <text x="0" y="5" textAnchor="middle" fill="#ffffff" fontSize="14" fontWeight="900" fontFamily="sans-serif">40</text>
          </g>
          <g transform="translate(52, 62)">
            <circle cx="0" cy="0" r="14" fill="#d97706" stroke="#fde68a" strokeWidth="2" />
            <text x="0" y="4" textAnchor="middle" fill="#ffffff" fontSize="12" fontWeight="900" fontFamily="sans-serif">35</text>
          </g>
          <rect x="10" y="8" width="118" height="22" rx="6" fill="#0f172a" fillOpacity="0.92" stroke="#22c55e" strokeWidth="1.8" />
          <text x="69" y="23" textAnchor="middle" fill="#4ade80" fontSize="10.5" fontWeight="900" fontFamily="sans-serif">🐍 CYBER SNAKE 3D</text>
          <rect x="136" y="8" width="94" height="22" rx="6" fill="#064e3b" fillOpacity="0.92" stroke="#facc15" strokeWidth="1.8" />
          <text x="183" y="23" textAnchor="middle" fill="#fef08a" fontSize="12" fontWeight="900" fontFamily="sans-serif">5 × 8 = ?</text>
        </svg>
      );

    case 'flappy-3x3':
      return (
        <svg viewBox="0 0 240 180" className="w-full h-full select-none" role="img" aria-label={title}>
          <defs>
            <linearGradient id="mgc-flap-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0369a1" />
              <stop offset="52%" stopColor="#38bdf8" />
              <stop offset="100%" stopColor="#bae6fd" />
            </linearGradient>
            <linearGradient id="mgc-flap-pipe" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#14532d" />
              <stop offset="32%" stopColor="#4ade80" />
              <stop offset="70%" stopColor="#16a34a" />
              <stop offset="100%" stopColor="#052e16" />
            </linearGradient>
            <radialGradient id="mgc-flap-bird" cx="35%" cy="32%" r="72%">
              <stop offset="0%" stopColor="#fef9c3" />
              <stop offset="55%" stopColor="#facc15" />
              <stop offset="100%" stopColor="#b45309" />
            </radialGradient>
          </defs>
          <rect width="240" height="180" fill="url(#mgc-flap-sky)" />
          <circle cx="42" cy="48" r="28" fill="#fef08a" opacity="0.35" />
          <circle cx="42" cy="48" r="16" fill="#fde047" opacity="0.65" />
          {/* Layered Sky Clouds */}
          <ellipse cx="64" cy="54" rx="34" ry="13" fill="#ffffff" opacity="0.9" />
          <ellipse cx="192" cy="42" rx="40" ry="15" fill="#ffffff" opacity="0.9" />
          {/* Distant Emerald Hills */}
          <path d="M0,158 Q45,120 95,158 T190,158 L240,140 L240,162 L0,162 Z" fill="#0284c7" opacity="0.32" />
          <path d="M0,158 Q60,132 125,158 T240,152 L240,162 L0,162 Z" fill="#15803d" opacity="0.45" />
          {/* 3D Shaded Warp Pipes */}
          <g transform="translate(150, 0)">
            <rect x="0" y="0" width="48" height="40" fill="url(#mgc-flap-pipe)" stroke="#052e16" strokeWidth="2" />
            <rect x="-4" y="36" width="56" height="12" rx="3" fill="url(#mgc-flap-pipe)" stroke="#052e16" strokeWidth="2" />
            <rect x="-5" y="56" width="58" height="44" rx="8" fill="#fef08a" stroke="#f59e0b" strokeWidth="2.8" />
            <text x="24" y="85" textAnchor="middle" fill="#78350f" fontSize="22" fontWeight="900" fontFamily="sans-serif">28</text>
            <rect x="-4" y="108" width="56" height="12" rx="3" fill="url(#mgc-flap-pipe)" stroke="#052e16" strokeWidth="2" />
            <rect x="0" y="120" width="48" height="60" fill="url(#mgc-flap-pipe)" stroke="#052e16" strokeWidth="2" />
          </g>
          <rect x="0" y="158" width="240" height="22" fill="#65a30d" stroke="#365314" strokeWidth="2" />
          <rect x="0" y="158" width="240" height="6" fill="#a3e635" />
          {/* Speed Rings & Hero Bird */}
          <path d="M18,76 Q42,68 56,78" stroke="#ffffff" strokeOpacity="0.65" strokeWidth="2.5" strokeDasharray="5 4" fill="none" />
          <g transform="translate(72, 82)">
            <ellipse cx="0" cy="24" rx="15" ry="4.5" fill="#000000" opacity="0.25" />
            <polygon points="-8,-4 -28,-13 -22,6" fill="#ef4444" stroke="#991b1b" strokeWidth="1.2" />
            <circle cx="0" cy="0" r="17" fill="url(#mgc-flap-bird)" stroke="#a16207" strokeWidth="2" />
            <ellipse cx="-4" cy="4" rx="9" ry="5.5" fill="#ffffff" stroke="#ca8a04" strokeWidth="1.5" />
            <circle cx="7" cy="-4" r="5.5" fill="#ffffff" stroke="#0f172a" strokeWidth="2" />
            <circle cx="8" cy="-4" r="2.6" fill="#020617" />
            <polygon points="13,-2 26,2 13,7" fill="#f97316" stroke="#9a3412" strokeWidth="1.2" />
          </g>
          <rect x="10" y="8" width="104" height="22" rx="6" fill="#0f172a" fillOpacity="0.92" stroke="#facc15" strokeWidth="1.8" />
          <text x="62" y="23" textAnchor="middle" fill="#fde047" fontSize="10.5" fontWeight="900" fontFamily="sans-serif">🐤 FLAPPY 3D</text>
          <rect x="122" y="8" width="96" height="22" rx="6" fill="#0c4a6e" fillOpacity="0.92" stroke="#38bdf8" strokeWidth="1.8" />
          <text x="170" y="23" textAnchor="middle" fill="#ffffff" fontSize="12" fontWeight="900" fontFamily="sans-serif">4 × 7 = ?</text>
        </svg>
      );

    case 'invaders-3x3':
      return (
        <svg viewBox="0 0 240 180" className="w-full h-full select-none" role="img" aria-label={title}>
          <defs>
            <radialGradient id="mgc-inv-nebula" cx="50%" cy="42%" r="72%">
              <stop offset="0%" stopColor="#4338ca" />
              <stop offset="52%" stopColor="#0f172a" />
              <stop offset="100%" stopColor="#020617" />
            </radialGradient>
            <linearGradient id="mgc-inv-laser" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="40%" stopColor="#22d3ee" />
              <stop offset="100%" stopColor="#0284c7" />
            </linearGradient>
            <filter id="mgc-inv-glow" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="3.5" result="b" />
              <feMerge>
                <feMergeNode in="b" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          <rect width="240" height="180" fill="url(#mgc-inv-nebula)" />
          <ellipse cx="188" cy="118" rx="48" ry="18" fill="#06b6d4" opacity="0.14" transform="rotate(-18 188 118)" />
          {[
            [20, 25], [45, 80], [80, 20], [130, 45], [170, 15], [210, 75],
            [35, 140], [90, 160], [185, 135], [225, 30], [60, 110], [160, 115]
          ].map(([sx, sy], i) => (
            <circle key={i} cx={sx} cy={sy} r={i % 2 === 0 ? 1.7 : 1.1} fill="#e0f2fe" opacity={0.85} />
          ))}
          <g transform="translate(46, 58)">
            <ellipse cx="0" cy="0" rx="22" ry="11" fill="#334155" stroke="#94a3b8" strokeWidth="2" />
            <circle cx="0" cy="-6" r="8" fill="#38bdf8" opacity="0.85" />
            <text x="0" y="4" textAnchor="middle" fill="#ffffff" fontSize="12" fontWeight="900" fontFamily="sans-serif">48</text>
          </g>
          <g transform="translate(120, 52)" filter="url(#mgc-inv-glow)">
            <ellipse cx="0" cy="0" rx="24" ry="13" fill="#7c3aed" stroke="#e9d5ff" strokeWidth="2.5" />
            <circle cx="0" cy="-7" r="9" fill="#f43f5e" />
            <text x="0" y="5" textAnchor="middle" fill="#ffffff" fontSize="14" fontWeight="900" fontFamily="sans-serif">56</text>
            <circle cx="-18" cy="-12" r="3" fill="#fde047" />
            <circle cx="18" cy="-12" r="3" fill="#fde047" />
          </g>
          <g transform="translate(194, 58)">
            <ellipse cx="0" cy="0" rx="22" ry="11" fill="#334155" stroke="#94a3b8" strokeWidth="2" />
            <circle cx="0" cy="-6" r="8" fill="#38bdf8" opacity="0.85" />
            <text x="0" y="4" textAnchor="middle" fill="#ffffff" fontSize="12" fontWeight="900" fontFamily="sans-serif">64</text>
          </g>
          <rect x="117.5" y="72" width="5" height="48" rx="2.5" fill="url(#mgc-inv-laser)" filter="url(#mgc-inv-glow)" />
          <g transform="translate(120, 146)">
            <polygon points="-7,10 7,10 0,25" fill="#f97316" filter="url(#mgc-inv-glow)" />
            <polygon points="0,-24 -22,12 0,6 22,12" fill="#0284c7" stroke="#bae6fd" strokeWidth="2" />
            <polygon points="0,-16 -10,4 0,0 10,4" fill="#38bdf8" />
            <circle cx="0" cy="-4" r="4" fill="#ffffff" />
          </g>
          <rect x="10" y="8" width="124" height="22" rx="6" fill="#0f172a" fillOpacity="0.92" stroke="#818cf8" strokeWidth="1.8" />
          <text x="72" y="23" textAnchor="middle" fill="#c7d2fe" fontSize="10.5" fontWeight="900" fontFamily="sans-serif">👾 SPACE WARS 3D</text>
          <rect x="142" y="8" width="88" height="22" rx="6" fill="#1e1b4b" fillOpacity="0.92" stroke="#facc15" strokeWidth="1.8" />
          <text x="186" y="23" textAnchor="middle" fill="#fef08a" fontSize="12" fontWeight="900" fontFamily="sans-serif">7 × 8 = ?</text>
        </svg>
      );

    case 'blockdrop-3x3':
      return (
        <svg viewBox="0 0 240 180" className="w-full h-full select-none" role="img" aria-label={title}>
          <defs>
            <linearGradient id="mgc-bd-bg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#090d1f" />
              <stop offset="100%" stopColor="#1e1b4b" />
            </linearGradient>
            <linearGradient id="mgc-bd-block" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#60a5fa" />
              <stop offset="100%" stopColor="#1d4ed8" />
            </linearGradient>
            <filter id="mgc-bd-glow" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="2.5" result="b" />
              <feMerge>
                <feMergeNode in="b" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          <rect width="240" height="180" fill="url(#mgc-bd-bg)" />
          <path d="M60,0 V180 M120,0 V180 M180,0 V180" stroke="#334155" strokeOpacity="0.55" strokeWidth="2" />
          {/* Stacked 3D Tetromino Silhouettes */}
          <rect x="16" y="92" width="18" height="18" rx="3" fill="#a855f7" opacity="0.35" stroke="#c084fc" strokeWidth="1" />
          <rect x="34" y="92" width="18" height="18" rx="3" fill="#a855f7" opacity="0.35" stroke="#c084fc" strokeWidth="1" />
          <rect x="196" y="88" width="18" height="18" rx="3" fill="#f59e0b" opacity="0.35" stroke="#fcd34d" strokeWidth="1" />
          <rect x="196" y="106" width="18" height="18" rx="3" fill="#f59e0b" opacity="0.35" stroke="#fcd34d" strokeWidth="1" />
          <g transform="translate(120, 62)" filter="url(#mgc-bd-glow)">
            <line x1="-30" y1="-34" x2="-30" y2="-10" stroke="#38bdf8" strokeWidth="2.5" strokeDasharray="4 4" />
            <line x1="30" y1="-34" x2="30" y2="-10" stroke="#38bdf8" strokeWidth="2.5" strokeDasharray="4 4" />
            <rect x="-38" y="-18" width="76" height="36" rx="7" fill="url(#mgc-bd-block)" stroke="#bae6fd" strokeWidth="2.5" />
            <text x="0" y="7" textAnchor="middle" fill="#ffffff" fontSize="18" fontWeight="900" fontFamily="sans-serif">6 × 6</text>
          </g>
          <g transform="translate(0, 128)">
            <g transform="translate(18, 0)">
              <rect x="0" y="0" width="46" height="44" rx="7" fill="#1e293b" stroke="#475569" strokeWidth="2" />
              <text x="23" y="27" textAnchor="middle" fill="#e2e8f0" fontSize="15" fontWeight="900" fontFamily="sans-serif">30</text>
            </g>
            <g transform="translate(73, 0)">
              <rect x="0" y="0" width="46" height="44" rx="7" fill="#15803d" stroke="#86efac" strokeWidth="3" />
              <text x="23" y="27" textAnchor="middle" fill="#ffffff" fontSize="15" fontWeight="900" fontFamily="sans-serif">36 ★</text>
            </g>
            <g transform="translate(128, 0)">
              <rect x="0" y="0" width="46" height="44" rx="7" fill="#1e293b" stroke="#475569" strokeWidth="2" />
              <text x="23" y="27" textAnchor="middle" fill="#e2e8f0" fontSize="15" fontWeight="900" fontFamily="sans-serif">42</text>
            </g>
            <g transform="translate(183, 0)">
              <rect x="0" y="0" width="46" height="44" rx="7" fill="#1e293b" stroke="#475569" strokeWidth="2" />
              <text x="23" y="27" textAnchor="middle" fill="#e2e8f0" fontSize="15" fontWeight="900" fontFamily="sans-serif">48</text>
            </g>
          </g>
          <rect x="10" y="8" width="126" height="22" rx="6" fill="#0f172a" fillOpacity="0.92" stroke="#60a5fa" strokeWidth="1.8" />
          <text x="73" y="23" textAnchor="middle" fill="#93c5fd" fontSize="10.5" fontWeight="900" fontFamily="sans-serif">🧱 BLOCK DROP 3D</text>
          <rect x="142" y="8" width="88" height="22" rx="6" fill="#1e1b4b" fillOpacity="0.92" stroke="#facc15" strokeWidth="1.8" />
          <text x="186" y="23" textAnchor="middle" fill="#fef08a" fontSize="12" fontWeight="900" fontFamily="sans-serif">6 × 6 = ?</text>
        </svg>
      );

    case 'breaker-3x3':
      return (
        <svg viewBox="0 0 240 180" className="w-full h-full select-none" role="img" aria-label={title}>
          <defs>
            <linearGradient id="mgc-brk-bg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#18181b" />
              <stop offset="55%" stopColor="#1e1b4b" />
              <stop offset="100%" stopColor="#09090b" />
            </linearGradient>
            <filter id="mgc-brk-glow" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="3" result="b" />
              <feMerge>
                <feMergeNode in="b" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          <rect width="240" height="180" fill="url(#mgc-brk-bg)" />
          <line x1="0" y1="132" x2="240" y2="132" stroke="#f43f5e" strokeOpacity="0.6" strokeWidth="2" />
          {/* Top Brick Row + Answer Row */}
          <g transform="translate(16, 40)">
            {[
              { x: 0, n: '20', col: '#ef4444' },
              { x: 52, n: '24', col: '#f59e0b' },
              { x: 104, n: '28', col: '#3b82f6' },
              { x: 156, n: '32', col: '#10b981' }
            ].map((b, i) => (
              <g key={i} transform={`translate(${b.x}, 0)`}>
                <rect x="0" y="0" width="48" height="26" rx="5" fill={b.col} stroke="#ffffff" strokeWidth="1.8" />
                <text x="24" y="18" textAnchor="middle" fill="#ffffff" fontSize="14" fontWeight="900" fontFamily="sans-serif">{b.n}</text>
              </g>
            ))}
          </g>
          {/* Twin Laser Beams */}
          <rect x="96" y="70" width="3" height="72" rx="1.5" fill="#f43f5e" filter="url(#mgc-brk-glow)" />
          <rect x="141" y="70" width="3" height="72" rx="1.5" fill="#f43f5e" filter="url(#mgc-brk-glow)" />
          <g transform="translate(120, 102)" filter="url(#mgc-brk-glow)">
            <ellipse cx="-10" cy="10" rx="11" ry="5" fill="#f97316" opacity="0.65" transform="rotate(-40)" />
            <circle cx="0" cy="0" r="10" fill="#fef08a" stroke="#f59e0b" strokeWidth="2" />
            <circle cx="0" cy="0" r="4.5" fill="#ffffff" />
          </g>
          <g transform="translate(86, 148)" filter="url(#mgc-brk-glow)">
            <rect x="0" y="0" width="68" height="14" rx="7" fill="#0ea5e9" stroke="#e0f2fe" strokeWidth="2" />
            <rect x="22" y="3" width="24" height="8" rx="3" fill="#ffffff" />
          </g>
          <rect x="10" y="8" width="124" height="22" rx="6" fill="#0f172a" fillOpacity="0.92" stroke="#ef4444" strokeWidth="1.8" />
          <text x="72" y="23" textAnchor="middle" fill="#fca5a5" fontSize="10.5" fontWeight="900" fontFamily="sans-serif">🏓 BRICK BREAKER</text>
          <rect x="142" y="8" width="88" height="22" rx="6" fill="#27272a" fillOpacity="0.92" stroke="#facc15" strokeWidth="1.8" />
          <text x="186" y="23" textAnchor="middle" fill="#fef08a" fontSize="12" fontWeight="900" fontFamily="sans-serif">4 × 6 = ?</text>
        </svg>
      );

    case 'speedescape-3x3':
      return (
        <svg viewBox="0 0 240 180" className="w-full h-full select-none" role="img" aria-label={title}>
          <defs>
            <linearGradient id="mgc-se-bg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#130c2e" />
              <stop offset="55%" stopColor="#3b0764" />
              <stop offset="100%" stopColor="#0e7490" />
            </linearGradient>
            <filter id="mgc-se-glow" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="3" result="b" />
              <feMerge>
                <feMergeNode in="b" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          <rect width="240" height="180" fill="url(#mgc-se-bg)" />
          {/* Neon Skyline Silhouette */}
          <rect x="8" y="48" width="16" height="72" fill="#0f172a" opacity="0.7" />
          <rect x="28" y="64" width="14" height="56" fill="#1e1b4b" opacity="0.75" />
          <rect x="198" y="56" width="14" height="64" fill="#1e1b4b" opacity="0.75" />
          <rect x="216" y="44" width="16" height="76" fill="#0f172a" opacity="0.7" />
          {/* Neon Arch */}
          <path d="M56,120 A64,58 0 0,1 184,120" stroke="#f472b6" strokeWidth="5" fill="none" filter="url(#mgc-se-glow)" />
          {/* Candy Speed Track */}
          <polygon points="8,180 78,78 162,78 232,180" fill="#db2777" stroke="#22d3ee" strokeWidth="3" />
          <polygon points="48,180 94,78 146,78 192,180" fill="#0891b2" />
          <path d="M98,150 L120,134 L142,150" stroke="#fef08a" strokeWidth="4" fill="none" strokeLinecap="round" />
          <path d="M102,126 L120,113 L138,126" stroke="#fef08a" strokeWidth="4" fill="none" strokeLinecap="round" />
          <rect x="82" y="42" width="76" height="30" rx="6" fill="#0f172a" stroke="#22d3ee" strokeWidth="2.5" />
          <text x="120" y="62" textAnchor="middle" fill="#fef08a" fontSize="15" fontWeight="900" fontFamily="sans-serif">⚡ LV 12</text>
          <g transform="translate(120, 148)" filter="url(#mgc-se-glow)">
            <line x1="-28" y1="0" x2="-12" y2="0" stroke="#22d3ee" strokeWidth="3.5" />
            <line x1="12" y1="0" x2="28" y2="0" stroke="#22d3ee" strokeWidth="3.5" />
            <rect x="-10" y="-12" width="20" height="20" rx="4" fill="#facc15" stroke="#ffffff" strokeWidth="1" />
            <rect x="-7" y="-25" width="14" height="12" rx="3" fill="#ffffff" />
          </g>
          <rect x="10" y="8" width="124" height="22" rx="6" fill="#0f172a" fillOpacity="0.92" stroke="#22d3ee" strokeWidth="1.8" />
          <text x="72" y="23" textAnchor="middle" fill="#67e8f9" fontSize="10.5" fontWeight="900" fontFamily="sans-serif">⚡ SPEED ESCAPE</text>
          <rect x="140" y="8" width="90" height="22" rx="6" fill="#312e81" fillOpacity="0.92" stroke="#f472b6" strokeWidth="1.8" />
          <text x="185" y="23" textAnchor="middle" fill="#ffffff" fontSize="12" fontWeight="900" fontFamily="sans-serif">8 × 7 = ?</text>
        </svg>
      );

    case 'duck-3x3':
      return (
        <svg viewBox="0 0 240 180" className="w-full h-full select-none" role="img" aria-label={title}>
          <defs>
            <linearGradient id="mgc-duck-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#091529" />
              <stop offset="65%" stopColor="#1e293b" />
              <stop offset="100%" stopColor="#0369a1" />
            </linearGradient>
            <linearGradient id="mgc-duck-sea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0284c7" />
              <stop offset="100%" stopColor="#0c4a6e" />
            </linearGradient>
            <filter id="mgc-duck-glow" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="3" result="b" />
              <feMerge>
                <feMergeNode in="b" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          <rect width="240" height="180" fill="url(#mgc-duck-sky)" />
          {/* Storm Cloud & Lightning */}
          <ellipse cx="182" cy="36" rx="28" ry="12" fill="#334155" />
          <polygon points="184,38 170,66 182,66 168,96 196,58 184,58" fill="#fde047" filter="url(#mgc-duck-glow)" />
          <rect x="0" y="128" width="240" height="52" fill="url(#mgc-duck-sea)" />
          {/* Wooden Bridge */}
          <rect x="112" y="125" width="44" height="9" rx="2" fill="#92400e" stroke="#f59e0b" strokeWidth="1.2" />
          <ellipse cx="75" cy="136" rx="56" ry="18" fill="#15803d" stroke="#4ade80" strokeWidth="2" />
          <ellipse cx="185" cy="132" rx="44" ry="15" fill="#15803d" stroke="#4ade80" strokeWidth="2" />
          <g transform="translate(74, 108)">
            <ellipse cx="0" cy="8" rx="18" ry="12" fill="#facc15" stroke="#a16207" strokeWidth="2" />
            <circle cx="8" cy="-8" r="11" fill="#fde047" stroke="#a16207" strokeWidth="2" />
            <polygon points="16,-9 28,-6 16,-2" fill="#f97316" />
            <circle cx="11" cy="-10" r="2.2" fill="#0f172a" />
          </g>
          <g transform="translate(182, 104)">
            <rect x="-18" y="-6" width="36" height="24" rx="4" fill="#92400e" stroke="#facc15" strokeWidth="2.5" />
            <text x="0" y="11" textAnchor="middle" fill="#fef08a" fontSize="13" fontWeight="900" fontFamily="sans-serif">🔑 54</text>
          </g>
          <rect x="10" y="8" width="118" height="22" rx="6" fill="#0f172a" fillOpacity="0.92" stroke="#eab308" strokeWidth="1.8" />
          <text x="69" y="23" textAnchor="middle" fill="#fde047" fontSize="10.5" fontWeight="900" fontFamily="sans-serif">🦆 STORM DUCK</text>
          <rect x="136" y="8" width="94" height="22" rx="6" fill="#1e293b" fillOpacity="0.92" stroke="#38bdf8" strokeWidth="1.8" />
          <text x="183" y="23" textAnchor="middle" fill="#ffffff" fontSize="12" fontWeight="900" fontFamily="sans-serif">6 × 9 = ?</text>
        </svg>
      );

    case 'spoinky-3x3':
      return (
        <svg viewBox="0 0 240 180" className="w-full h-full select-none" role="img" aria-label={title}>
          <defs>
            <radialGradient id="mgc-sp-bg" cx="50%" cy="50%" r="72%">
              <stop offset="0%" stopColor="#4c1d95" />
              <stop offset="60%" stopColor="#1e1b4b" />
              <stop offset="100%" stopColor="#090d1f" />
            </radialGradient>
            <filter id="mgc-sp-glow" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="3" result="b" />
              <feMerge>
                <feMergeNode in="b" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          <rect width="240" height="180" fill="url(#mgc-sp-bg)" />
          <rect x="16" y="136" width="208" height="24" rx="6" fill="#1e1b4b" stroke="#6366f1" strokeWidth="2" />
          <ellipse cx="64" cy="134" rx="22" ry="6" fill="#22c55e" stroke="#86efac" strokeWidth="2" />
          <g transform="translate(122, 82)" filter="url(#mgc-sp-glow)">
            <ellipse cx="0" cy="0" rx="22" ry="30" fill="#7c3aed" stroke="#e9d5ff" strokeWidth="3" />
            <ellipse cx="0" cy="0" rx="14" ry="20" fill="#1e1b4b" />
            <text x="0" y="5" textAnchor="middle" fill="#fde047" fontSize="15" fontWeight="900" fontFamily="sans-serif">48</text>
          </g>
          <g transform="translate(190, 86)">
            <ellipse cx="0" cy="0" rx="19" ry="26" fill="#0284c7" stroke="#bae6fd" strokeWidth="2.5" />
            <ellipse cx="0" cy="0" rx="12" ry="17" fill="#0f172a" />
            <text x="0" y="5" textAnchor="middle" fill="#ffffff" fontSize="13" fontWeight="900" fontFamily="sans-serif">42</text>
          </g>
          <path d="M64,126 Q86,62 110,82" stroke="#4ade80" strokeWidth="3" strokeDasharray="5 4" fill="none" />
          <circle cx="84" cy="76" r="12" fill="#f43f5e" stroke="#fecdd3" strokeWidth="2" filter="url(#mgc-sp-glow)" />
          <rect x="10" y="8" width="124" height="22" rx="6" fill="#0f172a" fillOpacity="0.92" stroke="#a855f7" strokeWidth="1.8" />
          <text x="72" y="23" textAnchor="middle" fill="#d8b4fe" fontSize="10.5" fontWeight="900" fontFamily="sans-serif">🌀 PORTAL BOUNCE</text>
          <rect x="140" y="8" width="90" height="22" rx="6" fill="#2e1065" fillOpacity="0.92" stroke="#facc15" strokeWidth="1.8" />
          <text x="185" y="23" textAnchor="middle" fill="#fef08a" fontSize="12" fontWeight="900" fontFamily="sans-serif">6 × 8 = ?</text>
        </svg>
      );

    case 'memory-3x3':
      return (
        <svg viewBox="0 0 240 180" className="w-full h-full select-none" role="img" aria-label={title}>
          <defs>
            <linearGradient id="mgc-mem-bg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#0f172a" />
              <stop offset="50%" stopColor="#312e81" />
              <stop offset="100%" stopColor="#1e1b4b" />
            </linearGradient>
            <filter id="mgc-mem-glow" x="-25%" y="-25%" width="150%" height="150%">
              <feGaussianBlur stdDeviation="2.5" result="b" />
              <feMerge>
                <feMergeNode in="b" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          <rect width="240" height="180" fill="url(#mgc-mem-bg)" />
          <rect x="20" y="42" width="200" height="122" rx="12" fill="#1e1b4b" stroke="#facc15" strokeWidth="2.2" />
          <rect x="34" y="56" width="52" height="44" rx="7" fill="#4f46e5" stroke="#c7d2fe" strokeWidth="2" filter="url(#mgc-mem-glow)" />
          <text x="60" y="83" textAnchor="middle" fill="#ffffff" fontSize="14" fontWeight="900" fontFamily="sans-serif">7 × 8</text>
          <rect x="94" y="56" width="52" height="44" rx="7" fill="#10b981" stroke="#a7f3d0" strokeWidth="2" filter="url(#mgc-mem-glow)" />
          <text x="120" y="83" textAnchor="middle" fill="#ffffff" fontSize="16" fontWeight="900" fontFamily="sans-serif">56</text>
          <rect x="154" y="56" width="52" height="44" rx="7" fill="#0f172a" stroke="#6366f1" strokeWidth="2" />
          <text x="180" y="83" textAnchor="middle" fill="#a5b4fc" fontSize="18" fontWeight="900" fontFamily="sans-serif">?</text>
          <rect x="34" y="108" width="52" height="44" rx="7" fill="#0f172a" stroke="#6366f1" strokeWidth="2" />
          <text x="60" y="135" textAnchor="middle" fill="#a5b4fc" fontSize="18" fontWeight="900" fontFamily="sans-serif">?</text>
          <rect x="94" y="108" width="52" height="44" rx="7" fill="#f59e0b" stroke="#fef08a" strokeWidth="2" />
          <text x="120" y="135" textAnchor="middle" fill="#0f172a" fontSize="15" fontWeight="900" fontFamily="sans-serif">4 × 9</text>
          <rect x="154" y="108" width="52" height="44" rx="7" fill="#0f172a" stroke="#6366f1" strokeWidth="2" />
          <text x="180" y="135" textAnchor="middle" fill="#a5b4fc" fontSize="18" fontWeight="900" fontFamily="sans-serif">?</text>
          <rect x="10" y="8" width="132" height="22" rx="6" fill="#0f172a" fillOpacity="0.92" stroke="#6366f1" strokeWidth="1.8" />
          <text x="76" y="23" textAnchor="middle" fill="#a5b4fc" fontSize="10.5" fontWeight="900" fontFamily="sans-serif">🃏 MEMORY MATCH</text>
          <rect x="148" y="8" width="82" height="22" rx="6" fill="#312e81" fillOpacity="0.92" stroke="#34d399" strokeWidth="1.8" />
          <text x="189" y="23" textAnchor="middle" fill="#6ee7b7" fontSize="11.5" fontWeight="900" fontFamily="sans-serif">PAR!</text>
        </svg>
      );

    case 'colorjump-3x3':
      return (
        <svg viewBox="0 0 240 180" className="w-full h-full select-none" role="img" aria-label={title}>
          <defs>
            <linearGradient id="mgc-cj-bg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#090d1f" />
              <stop offset="60%" stopColor="#311042" />
              <stop offset="100%" stopColor="#1e1b4b" />
            </linearGradient>
            <filter id="mgc-cj-glow" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="3" result="b" />
              <feMerge>
                <feMergeNode in="b" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          <rect width="240" height="180" fill="url(#mgc-cj-bg)" />
          <rect x="0" y="164" width="240" height="16" fill="#e11d48" opacity="0.65" />
          <rect x="28" y="134" width="60" height="14" rx="5" fill="#16a34a" stroke="#86efac" strokeWidth="2" filter="url(#mgc-cj-glow)" />
          <rect x="92" y="100" width="60" height="14" rx="5" fill="#e11d48" stroke="#fda4af" strokeWidth="2" filter="url(#mgc-cj-glow)" />
          <text x="122" y="94" textAnchor="middle" fill="#ffffff" fontSize="13" fontWeight="900" fontFamily="sans-serif">48</text>
          <rect x="156" y="68" width="60" height="14" rx="5" fill="#0284c7" stroke="#bae6fd" strokeWidth="2" filter="url(#mgc-cj-glow)" />
          <text x="186" y="62" textAnchor="middle" fill="#fde047" fontSize="13" fontWeight="900" fontFamily="sans-serif">54 ★</text>
          <path d="M58,128 Q88,82 118,74" stroke="#fde047" strokeWidth="2.5" strokeDasharray="4 4" fill="none" />
          <circle cx="122" cy="74" r="10" fill="#facc15" stroke="#ffffff" strokeWidth="2" filter="url(#mgc-cj-glow)" />
          <rect x="10" y="8" width="122" height="22" rx="6" fill="#0f172a" fillOpacity="0.92" stroke="#e11d48" strokeWidth="1.8" />
          <text x="71" y="23" textAnchor="middle" fill="#fda4af" fontSize="10.5" fontWeight="900" fontFamily="sans-serif">⚡ NEON HOP</text>
          <rect x="138" y="8" width="92" height="22" rx="6" fill="#4c0519" fillOpacity="0.92" stroke="#facc15" strokeWidth="1.8" />
          <text x="184" y="23" textAnchor="middle" fill="#fef08a" fontSize="12" fontWeight="900" fontFamily="sans-serif">6 × 9 = ?</text>
        </svg>
      );
  }
}
