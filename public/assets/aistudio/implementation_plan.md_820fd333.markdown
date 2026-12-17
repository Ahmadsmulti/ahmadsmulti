# 3D Model Overhaul, Admin Abuse Chaos FX, Solid Collisions & Gameplay Reliability Plan

Upgrade all 3D game visuals with custom multi-part crop and world models, transform Owner Admin Abuse into an explosive disco + camera-shake spectacle, extend Escape Tsunami into a long deep-ocean marathon, add solid tree and prop collisions across every 3D map, and eliminate unsolvable math prompts and lost coin rewards.

---

### User Review & Critical Decisions

> [!IMPORTANT]
> Since the clarifying preference questions were left open, the plan adopts recommended defaults across the four design choices below. Reply with revisions if you prefer a different tuning before approving.

- **Admin Abuse Intensity & Duration (Default: Full Chaos — 30s)**: Combines rhythmic camera trauma shake, cycling neon disco beams, glowing fog shifts, confetti/coin rain particles, and dynamic sound pulses for 30 seconds (with graceful dampening when reduced motion is active).
- **Difficulty & Economy Balance (Default: Tough & Rewarding)**: Raises enemy/wave speed, sharpens obstacle patterns, makes rare Mythic/Cosmic/Omega drops noticeably scarcer, and scales late-game shop and upgrade costs higher while keeping progression fair.
- **Escape Tsunami Course Length (Default: 2.5× Marathon Ocean Track to 540m+)**: Expands the ocean runway from 225m to 540m+ with 16 progressive rarity zones, staggered mid-ocean safety bunkers, raised coral sanctuaries, and escalating multi-speed tidal & lava waves.
- **3D Tree & Obstacle Collisions (Default: Smooth Wall Sliding)**: Players collide solidly with trunks, boulders, fences, stalls, and walls and slide cleanly along their edges instead of walking through or snagging on corners.

---

### 1. Overview & Core Concept

- **What It Delivers**:
  1. **32 Distinct Procedural Grow a Garden Models**: Every seed and crop—from Carrot, Strawberry, Blueberry, and Corn up to Pineapple, Dragonfruit, Crystal Pear, Void Melon, Chrono Apple, Singularity Fig, and Omega Star Flower—receives its own custom sculpted multi-part 3D model across growth stages (sprout, growing sapling/vine, mature harvestable fruit/flower with mutation aura) instead of sharing one recolored shape.
  2. **100× Admin Abuse Experience**: Activating Admin Abuse triggers synchronized 3D camera shake (with subtle Dutch-tilt impact), sweeping disco spotlights, rainbow sky/fog washes, glowing neon floor accents, falling prize particles, pulsing viewport edge glow, and live in-game event chaos across all 22 games.
  3. **Upgraded World & Creature Models**: Rebuilds trees (layered root flare, tapered bark trunks, sculpted branching canopies), Brainrot creatures, fish, houses, stalls, boulders, and vehicles with distinct multi-part silhouettes and calibrated PBR surface contrast.
  4. **Solid World Collisions Everywhere**: Adds shared circle-vs-circle and circle-vs-box obstacle collision handling across all walkable 3D maps so trees, rocks, fences, booths, lighthouses, and walls feel physically solid.
  5. **100% Solvable Math + Reliable Coin & Admin Rewards**: Synchronizes 3D signposts, gates, crates, aliens, and blocks whenever questions change (including after hits/wrong answers) and fixes local/server economy syncing so both earned game coins and admin money commands apply immediately and persist cleanly.
  6. **Extended Escape Tsunami & Steeper Challenge**: Extends Escape Tsunami beyond 540m with deeper hazard tiers, faster waves, and tougher rarity curves across the arcade and tycoon shops.
- **Target Audience**: Players on the math arcade portal exploring 3D worlds solo or in co-op rooms, plus Admins and the Owner running live events and economy commands.

---

### 2. User Experience & Visual Design

- **Key User Flows**:
  - **Planting & Harvesting in Sunny Garden**: Player buys distinct seeds in the shop, walks around solid fenced plots (unable to walk through fences, stalls, barn walls, or perimeter trees), solves synchronized multiplication prompts on-screen, watches each crop grow through three visually unique 3D forms per species, and collects rare mutated harvests to sell.
  - **Running Escape Tsunami**: Player sprints out from the 6-base beach through 16 escalating oceanic zones past 540m, dives into mid-route safety bunkers as Mega/Lava/Cosmic waves roar in, grabs deep-water Brainrots, and races back to bank income.
  - **Triggering Admin Abuse**: Owner activates an Admin Abuse mode from the Owner Console or quick `;abuse` command; every connected player in the room/server experiences camera tremor, sweeping disco light cones, rhythmic ambient color shifts, particle showers, and boosted spawns simultaneously.
- **Visual Identity & 3D Rendering Standards**:
  - **Lighting & Environment**: Three-point studio/outdoor illumination paired with a procedural `RoomEnvironment` map so metallic golds, crystal pears, plasma skins, and glossy fruits reflect crisp specular highlights without flat plastic fills, matched to horizon fog (`Fog` / `FogExp2`).
  - **Material Realism & Surface Contrast**: Vary PBR roughness (`>= 0.25` delta between matte bark/soil, waxy leaves, glossy berries, metallic trim, and emissive cosmic cores) using beveled extrusions, curved tubes, and lathe profiles rather than raw cubes and spheres.
  - **HUD & Canvas Discipline**: Keep the 3D WebGL canvas in a dedicated isolated mount filling the viewport, with semantic DOM HUD overlays (`rgba(...)` dark scrims, no `backdrop-filter` stalls over WebGL), tabular numbers (`tabular-nums`) for scores/coins/timers, unboxed metadata separators, and zero decorative pulsing dots.
- **Interactive Feedback & Motion**:
  - Frame-rate-independent exponential damping for smooth third-person follow cameras layered with decaying trauma shake during explosions, waves, and Admin Abuse.
  - Immediate floating reward confirmations (`+🪙`, `+Gold`) synced directly with persistent wallet totals and cloud saves.

---

### 3. Key Product Decisions & Trade-Offs

- **Unified Procedural Crop Factory over External Assets**:
  - *Chosen Approach*: Build a dedicated 32-species parametric procedural 3D builder combining Lathe profiles, beveled Extrude petals/stars, curved Tube vines/fronds, and distinct fruit clusters cached cleanly per stage and mutation.
  - *Why*: Guarantees zero 404 asset failures, instant load times, dynamic mutation shader/material shifts (`wet`, `gold`, `frozen`, `shocked`, `rainbow`, `meteor`, `cosmic`), and crisp geometry at any zoom distance.
  - *Alternatives Considered*: Loading external `.glb` models (higher bundle/network latency and fragile mutation re-texturing).
- **Synchronized Question-Change Hook for 3D Worlds**:
  - *Chosen Approach*: Route question updates from wrong hits, timeouts, and admin solves through a per-game `onQuestionUpdated` sync callback so 3D target boards, portals, gates, chests, ores, pipes, and alien rows immediately repaint with the active question's choices.
  - *Why*: Eliminates the root cause where taking obstacle damage advanced the HUD prompt while leaving old answer numbers painted on 3D objects.
- **Server-Safe Dual Currency Credit & Anti-Rollback Protection**:
  - *Chosen Approach*: Ensure wallet mutations (`addCoins`, `setCoins`, game payouts, and `;coins` / `;money` commands) update scoped storage immediately, apply directly inside active economy games (`Garden Gold`, `Tsunami Coins`, `Resort/Fishing/Tower Gold`), force an immediate server progress sync, and ignore stale incoming snapshot packets that would overwrite newer local gains.
  - *Why*: Prevents admin coin grants and fast end-of-round payouts from appearing to do nothing or snapping back to pre-reward totals.
- **Lightweight Analytic 2D/3D Obstacle Registry**:
  - *Chosen Approach*: Register static trees, boulders, fences, stalls, and structures in a spatial collider list (`Circle` & `Box` bounds) per world, resolving player (and pet/guard where applicable) movement with iterative sliding projection every tick.
  - *Why*: Fast zero-GC math that runs smoothly at 60 FPS even on software WebGL while eliminating walk-throughs without jittery physics engines.

---

### 4. Technical Architecture & Data Strategy *(Technical Reference)*

```
┌─────────────────────────────────────────────────────────────────────────┐
│                    React Game Player & Admin Console                    │
│  [Question Prompt HUD]   [Admin / Owner Triggers]   [Economy Store]     │
└────────────┬──────────────────────────┬───────────────────────┬─────────┘
             │ Q sync / Input           │ Live Cmd & Abuse      │ Wallet + Cloud Sync
             ▼                          ▼                       ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                     Core 3D Runtime & Scene Loop                        │
│  ┌─────────────────────┐  ┌──────────────────────┐  ┌────────────────┐  │
│  │ Admin Abuse FX Rig  │  │ Obstacle & Slide     │  │ Math Question  │  │
│  │ · Trauma Cam Shake  │  │ Collision Resolver   │  │ Integrity &    │  │
│  │ · Disco Spotlights  │  │ · Circle Trunks/Rocks│  │ Board Sync Hook│  │
│  │ · Sky/Fog/Particle  │  │ · Box Fences/Stalls  │  │                │  │
│  └─────────────────────┘  └──────────────────────┘  └────────────────┘  │
└────────────┬──────────────────────────┬───────────────────────┬─────────┘
             │                          │                       │
             ▼                          ▼                       ▼
┌─────────────────────────┐  ┌───────────────────────┐  ┌─────────────────┐
│ Procedural 3D Asset Kit │  │ Walkable & Arcade     │  │ Marathon Worlds │
│ · 32 Crop Builders      │  │ Worlds (All 22 Games) │  │ · Tsunami 540m+ │
│ · Multi-part Trees/Props│  │ · Solid Boundaries    │  │ · 16 Ocean Zones│
│ · Detailed Creatures    │  │ · Balanced Difficulty │  │ · Dynamic Waves │
└─────────────────────────┘  └───────────────────────┘  └─────────────────┘
```

- **State & Entity Mapping**:
  - **Math Integrity Pipeline**: `generateMathQuestion` enforces integer-unique options guaranteed to include `a * b` within `choiceCount`; every game scene subscribes to question transitions so 3D target labels (`choices[]`) stay locked in 1:1 parity with the displayed prompt.
  - **Collision Pipeline**: World builders register static obstacles into a scene-local `WorldCollider[]` array alongside mesh placement; player movement vectors pass through `resolveHorizontalCollisions(x, z, radius, colliders)` each tick for smooth sliding around tree trunks, fences, stalls, and boulders.
  - **Admin Abuse State Machine**: Active abuse events drive trauma decay, disco spotlight sweeping angles, dynamic sky/fog hue modulation, particle emitters, and active-game bonus chaos hooks across solo and multiplayer sessions.
  - **Economy & Admin Command Sync**: Admin currency commands (`;coins`, `;money`, `;gold`, `;setcoins`, `;win`) dispatch both global wallet credits and in-game currency events when an active tycoon/adventure game is open, triggering instant HUD re-renders and debounced/immediate `/api/progress/save` cloud persistence without rollback races.
  - **Tsunami Marathon Layout**: Zone descriptor table drives 16 ocean floor bands, overhead rarity arches, staggered safety bunker pits, mid-ocean reef islands, Deep-tier Brainrots, Lucky Blocks, and multi-pattern wave physics scaled cleanly across the expanded `-540m` runway.
