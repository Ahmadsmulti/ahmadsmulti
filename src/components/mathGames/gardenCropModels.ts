import * as THREE from 'three';

export type GardenMutation =
  | 'none'
  | 'wet'
  | 'gold'
  | 'frozen'
  | 'shocked'
  | 'rainbow'
  | 'meteor'
  | 'cosmic'
  | 'winter'
  | 'taco'
  | 'crabbed'
  | 'void'
  | 'ahmad';

/**
 * Procedural 3D Crop Factory: Returns a unique, multi-part, beautifully sculpted 3D model
 * for each of the 36 Grow a Garden crops (including 4 Ahmad Showcase specials) across
 * growth stages 1 (sprout), 2 (growing plant), and 3 (mature iconic fruiting plant/tree + mutation aura).
 */
export function buildGardenCropModel(
  cropId: string,
  petalHex: number,
  stage: number,
  isTree = false,
  mutation: GardenMutation = 'none'
): THREE.Group {
  const g = new THREE.Group();

  const mutColor =
    mutation === 'ahmad'
      ? 0xfacc15
      : mutation === 'void'
        ? 0x7c3aed
        : mutation === 'crabbed'
          ? 0xef4444
          : mutation === 'taco'
            ? 0xf59e0b
            : mutation === 'winter'
              ? 0xe0f2fe
              : mutation === 'cosmic'
                ? 0x38bdf8
                : mutation === 'meteor'
                  ? 0xf97316
                  : mutation === 'rainbow'
                    ? 0xec4899
                    : mutation === 'shocked'
                      ? 0xa855f7
                      : mutation === 'frozen'
                        ? 0x7dd3fc
                        : mutation === 'gold'
                          ? 0xfacc15
                          : mutation === 'wet'
                            ? 0x0284c7
                            : petalHex;

  const isGoldOrAhmad = mutation === 'gold' || mutation === 'ahmad';
  const isIceOrWinter = mutation === 'frozen' || mutation === 'winter';

  const stemMat = new THREE.MeshStandardMaterial({
    color: isGoldOrAhmad ? 0xeab308 : isIceOrWinter ? 0x93c5fd : isTree ? 0x78350f : 0x16a34a,
    roughness: 0.68
  });

  const leafMat = new THREE.MeshStandardMaterial({
    color: isGoldOrAhmad ? 0xfacc15 : isIceOrWinter ? 0xbae6fd : mutation === 'void' ? 0x312e81 : 0x22c55e,
    roughness: 0.55
  });

  const fruitMat = new THREE.MeshStandardMaterial({
    color: mutColor,
    emissive: mutation !== 'none' ? mutColor : 0x000000,
    emissiveIntensity: mutation === 'ahmad' ? 0.85 : mutation !== 'none' ? 0.5 : 0.08,
    roughness: 0.25,
    metalness: isGoldOrAhmad ? 0.65 : 0.18
  });

  const h = stage === 1 ? 0.54 : stage === 2 ? 0.96 : isTree ? 1.85 : 1.48;

  // Stem / Trunk
  const stemGeom = new THREE.CylinderGeometry(
    isTree && stage >= 2 ? 0.18 : 0.08,
    isTree ? 0.28 : 0.13,
    h,
    8
  );
  const stem = new THREE.Mesh(stemGeom, stemMat);
  stem.position.y = h / 2;
  stem.castShadow = true;
  g.add(stem);

  if (stage === 1) {
    // Stage 1: Sprout / Seedling tinted to crop color so even sprouts show variety
    const sprout = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), leafMat);
    sprout.position.set(0, h + 0.1, 0);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), fruitMat);
    tip.position.set(0, h + 0.3, 0);
    g.add(sprout, tip);
    g.scale.setScalar(0.95);
    return g;
  }

  // Stage 2 & 3: Distinct geometry per crop ID
  switch (cropId) {
    case 'carrot': {
      const carrotBody = new THREE.Mesh(new THREE.ConeGeometry(0.36, stage === 3 ? 1.18 : 0.78, 10), fruitMat);
      carrotBody.position.y = stage === 3 ? 0.58 : 0.42;
      carrotBody.rotation.x = Math.PI;
      carrotBody.castShadow = true;
      g.add(carrotBody);
      for (let i = 0; i < 4; i++) {
        const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.6, 0.1), leafMat);
        const ang = (i / 4) * Math.PI * 2;
        leaf.position.set(Math.cos(ang) * 0.16, h + 0.28, Math.sin(ang) * 0.16);
        leaf.rotation.z = Math.cos(ang) * 0.35;
        g.add(leaf);
      }
      break;
    }
    case 'strawberry': {
      const berry = new THREE.Mesh(new THREE.DodecahedronGeometry(0.58, 1), fruitMat);
      berry.position.set(0, h * 0.82, 0);
      berry.castShadow = true;
      const crown = new THREE.Mesh(new THREE.ConeGeometry(0.48, 0.24, 6), leafMat);
      crown.position.set(0, h * 0.82 + 0.42, 0);
      g.add(berry, crown);
      break;
    }
    case 'blueberry':
    case 'auroraberry': {
      for (let i = 0; i < (stage === 3 ? 7 : 4); i++) {
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), fruitMat);
        const ang = (i / 6) * Math.PI * 2;
        const rad = i === 0 ? 0 : 0.38;
        b.position.set(Math.cos(ang) * rad, h * 0.75 + (i % 2) * 0.22, Math.sin(ang) * rad);
        g.add(b);
      }
      break;
    }
    case 'tomato':
    case 'pepper': {
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.62, 14, 12), fruitMat);
      orb.position.set(0, h * 0.75, 0);
      orb.scale.set(1, cropId === 'pepper' ? 1.45 : 1, 1);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.27, 0.14, 6), leafMat);
      cap.position.set(0, h * 0.75 + 0.56, 0);
      g.add(orb, cap);
      break;
    }
    case 'corn': {
      const cob = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.34, 1.38, 12), fruitMat);
      cob.position.set(0, h * 0.65, 0);
      const husk1 = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.15, 0.48), leafMat);
      husk1.position.set(0.32, h * 0.55, 0);
      husk1.rotation.z = -0.22;
      const husk2 = husk1.clone();
      husk2.position.x = -0.32;
      husk2.rotation.z = 0.22;
      g.add(cob, husk1, husk2);
      break;
    }
    case 'bamboo': {
      for (let s = 0; s < 4; s++) {
        const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.56, 8), stemMat);
        seg.position.set(0, 0.32 + s * 0.58, 0);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.045, 6, 12), fruitMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.set(0, 0.32 + s * 0.58 + 0.26, 0);
        g.add(seg, ring);
      }
      break;
    }
    case 'coconut':
    case 'sugarapple':
    case 'crystalpear': {
      const canopy = new THREE.Mesh(new THREE.DodecahedronGeometry(1.32, 1), leafMat);
      canopy.position.set(0, h + 0.84, 0);
      g.add(canopy);
      for (let i = 0; i < 3; i++) {
        const nut = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 10), fruitMat);
        const ang = (i / 3) * Math.PI * 2;
        nut.position.set(Math.cos(ang) * 0.7, h + 0.26, Math.sin(ang) * 0.7);
        g.add(nut);
      }
      break;
    }
    case 'dragonfruit':
    case 'neondragonfruit': {
      const main = new THREE.Mesh(new THREE.DodecahedronGeometry(0.68, 1), fruitMat);
      main.position.set(0, h * 0.8, 0);
      for (let i = 0; i < 5; i++) {
        const wing = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.48, 4), leafMat);
        const ang = (i / 5) * Math.PI * 2;
        wing.position.set(Math.cos(ang) * 0.58, h * 0.8 + (i % 2) * 0.16, Math.sin(ang) * 0.58);
        wing.rotation.z = Math.cos(ang) * 0.6;
        g.add(wing);
      }
      g.add(main);
      break;
    }
    case 'mango':
    case 'peach':
    case 'eternitypeach': {
      const canopy = new THREE.Mesh(new THREE.SphereGeometry(1.42, 14, 12), leafMat);
      canopy.position.set(0, h + 0.94, 0);
      const fruit = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 10), fruitMat);
      fruit.position.set(0.45, h + 0.42, 0.38);
      g.add(canopy, fruit);
      break;
    }
    case 'grape': {
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.32, 1.25), leafMat);
      canopy.position.set(0, h + 0.42, 0);
      g.add(canopy);
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c <= r; c++) {
          const grape = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), fruitMat);
          grape.position.set((c - r * 0.5) * 0.3, h - r * 0.3, 0);
          g.add(grape);
        }
      }
      break;
    }
    case 'mushroom': {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.92, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), fruitMat);
      cap.position.set(0, h + 0.28, 0);
      g.add(cap);
      break;
    }
    case 'cacao': {
      const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.96, 10), fruitMat);
      pod.position.set(0, h * 0.75, 0);
      pod.rotation.z = 0.25;
      g.add(pod);
      break;
    }
    case 'beanstalk': {
      const coil = new THREE.Mesh(new THREE.TorusGeometry(0.65, 0.18, 8, 24, Math.PI * 4), stemMat);
      coil.rotation.x = Math.PI / 2;
      coil.position.set(0, h * 0.8, 0);
      g.add(coil);
      break;
    }
    case 'starfruit': {
      const starGeom = new THREE.CylinderGeometry(0.6, 0.6, 0.38, 5);
      const star = new THREE.Mesh(starGeom, fruitMat);
      star.position.set(0, h * 0.8, 0);
      star.rotation.z = 0.4;
      g.add(star);
      break;
    }
    case 'lotus': {
      const bloom = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.32, 0.42, 8), fruitMat);
      bloom.position.set(0, h * 0.7, 0);
      g.add(bloom);
      break;
    }
    case 'voidmelon':
    case 'watermelon': {
      const melon = new THREE.Mesh(new THREE.SphereGeometry(0.84, 14, 12), fruitMat);
      melon.position.set(0, h * 0.75, 0);
      melon.scale.set(1.18, 1, 1.18);
      g.add(melon);
      break;
    }
    case 'pineapple': {
      const pine = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.46, 1.18, 10), fruitMat);
      pine.position.set(0, h * 0.7, 0);
      for (let i = 0; i < 5; i++) {
        const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.55, 0.09), leafMat);
        const ang = (i / 5) * Math.PI * 2;
        leaf.position.set(Math.cos(ang) * 0.22, h * 0.7 + 0.7, Math.sin(ang) * 0.22);
        leaf.rotation.z = 0.25;
        g.add(leaf);
      }
      g.add(pine);
      break;
    }
    case 'pumpkin': {
      const pump = new THREE.Mesh(new THREE.SphereGeometry(0.88, 14, 12), fruitMat);
      pump.position.set(0, h * 0.7, 0);
      pump.scale.set(1.22, 0.92, 1.22);
      const stemTop = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.34), stemMat);
      stemTop.position.set(0, h * 0.7 + 0.9, 0);
      g.add(pump, stemTop);
      break;
    }
    case 'goldkiwi':
    case 'plasmaorange':
    case 'obsidianplum': {
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.68, 14, 12), fruitMat);
      orb.position.set(0, h * 0.8, 0);
      g.add(orb);
      break;
    }
    case 'chronoapple':
    case 'singularityfig':
    case 'omegastar': {
      const canopy = new THREE.Mesh(new THREE.IcosahedronGeometry(1.28, 1), leafMat);
      canopy.position.set(0, h + 0.88, 0);
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.62, 0), fruitMat);
      core.position.set(0, h + 0.88, 0);
      g.add(canopy, core);
      break;
    }
    // ================= 4 CUSTOM AHMAD SHOWCASE CROPS =================
    case 'ahmadapple': {
      const goldLeafMat = new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.35,
        roughness: 0.35
      });
      const canopy = new THREE.Mesh(new THREE.DodecahedronGeometry(1.38, 1), goldLeafMat);
      canopy.position.set(0, h + 0.88, 0);
      g.add(canopy);
      for (let i = 0; i < 4; i++) {
        const ang = (i / 4) * Math.PI * 2;
        const apple = new THREE.Mesh(new THREE.SphereGeometry(0.36, 12, 10), fruitMat);
        apple.position.set(Math.cos(ang) * 0.82, h + 0.35, Math.sin(ang) * 0.82);
        g.add(apple);
      }
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.32, 0.38, 6), fruitMat);
      crown.position.set(0, h + 2.35, 0);
      g.add(crown);
      break;
    }
    case 'ahmadmelon': {
      const melon = new THREE.Mesh(new THREE.IcosahedronGeometry(0.92, 1), fruitMat);
      melon.position.set(0, h * 0.8, 0);
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(1.18, 0.08, 8, 22),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 1.2 })
      );
      ring.rotation.x = Math.PI / 2.6;
      ring.position.set(0, h * 0.8, 0);
      g.add(melon, ring);
      break;
    }
    case 'ahmadbanana': {
      for (let i = 0; i < 3; i++) {
        const banana = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 1.35, 10), fruitMat);
        const ang = (i / 3) * Math.PI * 2;
        banana.position.set(Math.cos(ang) * 0.34, h * 0.78, Math.sin(ang) * 0.34);
        banana.rotation.z = Math.cos(ang) * 0.38;
        banana.rotation.x = Math.sin(ang) * 0.38;
        g.add(banana);
      }
      const starGem = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.36, 0),
        new THREE.MeshStandardMaterial({ color: 0xec4899, emissive: 0xdb2777, emissiveIntensity: 1.3 })
      );
      starGem.position.set(0, h + 0.55, 0);
      g.add(starGem);
      break;
    }
    case 'ahmadstar': {
      const prismMat = new THREE.MeshStandardMaterial({
        color: 0xa855f7,
        emissive: 0x9333ea,
        emissiveIntensity: 0.75,
        roughness: 0.2
      });
      const canopy = new THREE.Mesh(new THREE.OctahedronGeometry(1.48, 0), prismMat);
      canopy.position.set(0, h + 1.05, 0);
      const starCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.74, 0), fruitMat);
      starCore.position.set(0, h + 2.55, 0);
      const ringA = new THREE.Mesh(
        new THREE.TorusGeometry(1.55, 0.08, 8, 28),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xf59e0b, emissiveIntensity: 1.4 })
      );
      ringA.rotation.x = Math.PI / 2.2;
      ringA.position.set(0, h + 1.05, 0);
      g.add(canopy, starCore, ringA);
      break;
    }
    default: {
      const genericFruit = new THREE.Mesh(new THREE.DodecahedronGeometry(0.65, 1), fruitMat);
      genericFruit.position.set(0, h * 0.8, 0);
      g.add(genericFruit);
      break;
    }
  }

  // Special Mutation Halo & Floating Prop Effects
  if (mutation !== 'none' && mutation !== 'wet') {
    const halo = new THREE.Mesh(
      new THREE.RingGeometry(0.92, 1.24, 24),
      new THREE.MeshBasicMaterial({ color: mutColor, side: THREE.DoubleSide, transparent: true, opacity: 0.82 })
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 0.09;
    g.add(halo);

    if (mutation === 'ahmad' || mutation === 'void' || mutation === 'taco' || mutation === 'crabbed') {
      const topBadge = new THREE.Mesh(
        mutation === 'taco'
          ? new THREE.CylinderGeometry(0.28, 0.28, 0.14, 10, 1, false, 0, Math.PI)
          : mutation === 'crabbed'
            ? new THREE.BoxGeometry(0.38, 0.22, 0.3)
            : new THREE.OctahedronGeometry(0.28, 0),
        new THREE.MeshStandardMaterial({ color: mutColor, emissive: mutColor, emissiveIntensity: 1.2 })
      );
      topBadge.position.set(0, h + 1.65, 0);
      g.add(topBadge);
    }
  }

  // Grand 1-to-1 scale boost across all crops
  g.scale.multiplyScalar(1.36);
  return g;
}
