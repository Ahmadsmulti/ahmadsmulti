import * as THREE from 'three';

export type GardenMutation = 'none' | 'wet' | 'gold' | 'frozen' | 'shocked' | 'rainbow' | 'meteor' | 'cosmic';

/**
 * Procedural 3D Crop Factory: Returns a unique, multi-part, beautifully sculpted 3D model
 * for each of the 32 Grow a Garden crops across growth stages 1 (sprout), 2 (growing plant),
 * and 3 (mature iconic fruiting plant/tree + mutation glow).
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
    mutation === 'cosmic'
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

  const stemMat = new THREE.MeshStandardMaterial({
    color: mutation === 'gold' ? 0xeab308 : mutation === 'frozen' ? 0x93c5fd : isTree ? 0x78350f : 0x16a34a,
    roughness: 0.72
  });

  const leafMat = new THREE.MeshStandardMaterial({
    color: mutation === 'gold' ? 0xfacc15 : mutation === 'frozen' ? 0xbae6fd : 0x22c55e,
    roughness: 0.6
  });

  const fruitMat = new THREE.MeshStandardMaterial({
    color: mutColor,
    emissive: mutation !== 'none' ? mutColor : 0x000000,
    emissiveIntensity: mutation !== 'none' ? 0.45 : 0.05,
    roughness: 0.28,
    metalness: 0.15
  });

  const h = stage === 1 ? 0.48 : stage === 2 ? 0.88 : isTree ? 1.65 : 1.35;

  // Stem / Trunk
  const stemGeom = new THREE.CylinderGeometry(
    isTree && stage >= 2 ? 0.16 : 0.07,
    isTree ? 0.24 : 0.11,
    h,
    8
  );
  const stem = new THREE.Mesh(stemGeom, stemMat);
  stem.position.y = h / 2;
  stem.castShadow = true;
  g.add(stem);

  if (stage === 1) {
    // Stage 1: Sprout / Seedling
    const sprout = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), leafMat);
    sprout.position.set(0, h + 0.12, 0);
    g.add(sprout);
    g.scale.setScalar(0.75);
    return g;
  }

  // Stage 2 & 3: Distinct geometry per crop ID
  switch (cropId) {
    case 'carrot': {
      // Cone root + fern leaves
      const carrotBody = new THREE.Mesh(new THREE.ConeGeometry(0.32, stage === 3 ? 1.1 : 0.7, 10), fruitMat);
      carrotBody.position.y = stage === 3 ? 0.55 : 0.4;
      carrotBody.rotation.x = Math.PI;
      carrotBody.castShadow = true;
      g.add(carrotBody);
      for (let i = 0; i < 4; i++) {
        const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.55, 0.08), leafMat);
        const ang = (i / 4) * Math.PI * 2;
        leaf.position.set(Math.cos(ang) * 0.15, h + 0.28, Math.sin(ang) * 0.15);
        leaf.rotation.z = Math.cos(ang) * 0.35;
        g.add(leaf);
      }
      break;
    }
    case 'strawberry': {
      // Heart-ish cluster + seeds
      const berry = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55, 1), fruitMat);
      berry.position.set(0, h * 0.82, 0);
      berry.castShadow = true;
      const crown = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.22, 6), leafMat);
      crown.position.set(0, h * 0.82 + 0.4, 0);
      g.add(berry, crown);
      break;
    }
    case 'blueberry':
    case 'auroraberry': {
      // Cluster of small spheres
      for (let i = 0; i < (stage === 3 ? 7 : 4); i++) {
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), fruitMat);
        const ang = (i / 6) * Math.PI * 2;
        const rad = i === 0 ? 0 : 0.35;
        b.position.set(Math.cos(ang) * rad, h * 0.75 + (i % 2) * 0.2, Math.sin(ang) * rad);
        g.add(b);
      }
      break;
    }
    case 'tomato':
    case 'pepper': {
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.58, 14, 12), fruitMat);
      orb.position.set(0, h * 0.75, 0);
      orb.scale.set(1, cropId === 'pepper' ? 1.4 : 1, 1);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, 0.12, 6), leafMat);
      cap.position.set(0, h * 0.75 + 0.52, 0);
      g.add(orb, cap);
      break;
    }
    case 'corn': {
      const cob = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.32, 1.3, 12), fruitMat);
      cob.position.set(0, h * 0.65, 0);
      const husk1 = new THREE.Mesh(new THREE.BoxGeometry(0.15, 1.1, 0.45), leafMat);
      husk1.position.set(0.3, h * 0.55, 0);
      husk1.rotation.z = -0.22;
      const husk2 = husk1.clone();
      husk2.position.x = -0.3;
      husk2.rotation.z = 0.22;
      g.add(cob, husk1, husk2);
      break;
    }
    case 'bamboo': {
      // Stacked segmented nodes
      for (let s = 0; s < 4; s++) {
        const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.52, 8), stemMat);
        seg.position.set(0, 0.3 + s * 0.55, 0);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.04, 6, 12), fruitMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.set(0, 0.3 + s * 0.55 + 0.25, 0);
        g.add(seg, ring);
      }
      break;
    }
    case 'coconut':
    case 'sugarapple':
    case 'crystalpear': {
      // Tree canopy with round heavy fruits
      const canopy = new THREE.Mesh(new THREE.DodecahedronGeometry(1.25, 1), leafMat);
      canopy.position.set(0, h + 0.8, 0);
      g.add(canopy);
      for (let i = 0; i < 3; i++) {
        const nut = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), fruitMat);
        const ang = (i / 3) * Math.PI * 2;
        nut.position.set(Math.cos(ang) * 0.65, h + 0.25, Math.sin(ang) * 0.65);
        g.add(nut);
      }
      break;
    }
    case 'dragonfruit':
    case 'neondragonfruit': {
      const main = new THREE.Mesh(new THREE.DodecahedronGeometry(0.65, 1), fruitMat);
      main.position.set(0, h * 0.8, 0);
      // Spiky wing scales
      for (let i = 0; i < 5; i++) {
        const wing = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.45, 4), leafMat);
        const ang = (i / 5) * Math.PI * 2;
        wing.position.set(Math.cos(ang) * 0.55, h * 0.8 + (i % 2) * 0.15, Math.sin(ang) * 0.55);
        wing.rotation.z = Math.cos(ang) * 0.6;
        g.add(wing);
      }
      g.add(main);
      break;
    }
    case 'mango':
    case 'peach':
    case 'eternitypeach': {
      const canopy = new THREE.Mesh(new THREE.SphereGeometry(1.35, 14, 12), leafMat);
      canopy.position.set(0, h + 0.9, 0);
      const fruit = new THREE.Mesh(new THREE.SphereGeometry(0.48, 12, 10), fruitMat);
      fruit.position.set(0.42, h + 0.4, 0.35);
      g.add(canopy, fruit);
      break;
    }
    case 'grape': {
      // Hanging cone of grapes
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.3, 1.2), leafMat);
      canopy.position.set(0, h + 0.4, 0);
      g.add(canopy);
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c <= r; c++) {
          const grape = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), fruitMat);
          grape.position.set((c - r * 0.5) * 0.28, h - r * 0.28, 0);
          g.add(grape);
        }
      }
      break;
    }
    case 'mushroom': {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.85, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), fruitMat);
      cap.position.set(0, h + 0.25, 0);
      g.add(cap);
      break;
    }
    case 'cacao': {
      const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.9, 10), fruitMat);
      pod.position.set(0, h * 0.75, 0);
      pod.rotation.z = 0.25;
      g.add(pod);
      break;
    }
    case 'beanstalk': {
      // Extremely tall winding stalk
      const coil = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.16, 8, 24, Math.PI * 4), stemMat);
      coil.rotation.x = Math.PI / 2;
      coil.position.set(0, h * 0.8, 0);
      g.add(coil);
      break;
    }
    case 'starfruit': {
      const starGeom = new THREE.CylinderGeometry(0.55, 0.55, 0.35, 5);
      const star = new THREE.Mesh(starGeom, fruitMat);
      star.position.set(0, h * 0.8, 0);
      star.rotation.z = 0.4;
      g.add(star);
      break;
    }
    case 'lotus': {
      const bloom = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.3, 0.4, 8), fruitMat);
      bloom.position.set(0, h * 0.7, 0);
      g.add(bloom);
      break;
    }
    case 'voidmelon':
    case 'watermelon': {
      const melon = new THREE.Mesh(new THREE.SphereGeometry(0.78, 14, 12), fruitMat);
      melon.position.set(0, h * 0.75, 0);
      melon.scale.set(1.15, 1, 1.15);
      g.add(melon);
      break;
    }
    case 'pineapple': {
      const pine = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.42, 1.1, 10), fruitMat);
      pine.position.set(0, h * 0.7, 0);
      for (let i = 0; i < 5; i++) {
        const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.5, 0.08), leafMat);
        const ang = (i / 5) * Math.PI * 2;
        leaf.position.set(Math.cos(ang) * 0.2, h * 0.7 + 0.65, Math.sin(ang) * 0.2);
        leaf.rotation.z = 0.25;
        g.add(leaf);
      }
      g.add(pine);
      break;
    }
    case 'pumpkin': {
      const pump = new THREE.Mesh(new THREE.SphereGeometry(0.82, 14, 12), fruitMat);
      pump.position.set(0, h * 0.7, 0);
      pump.scale.set(1.2, 0.9, 1.2);
      const stemTop = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.3), stemMat);
      stemTop.position.set(0, h * 0.7 + 0.85, 0);
      g.add(pump, stemTop);
      break;
    }
    case 'goldkiwi':
    case 'plasmaorange':
    case 'obsidianplum': {
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.62, 14, 12), fruitMat);
      orb.position.set(0, h * 0.8, 0);
      g.add(orb);
      break;
    }
    case 'chronoapple':
    case 'singularityfig':
    case 'omegastar': {
      // Cosmic floating star/crystal core atop tree
      const canopy = new THREE.Mesh(new THREE.IcosahedronGeometry(1.2, 1), leafMat);
      canopy.position.set(0, h + 0.85, 0);
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), fruitMat);
      core.position.set(0, h + 0.85, 0);
      g.add(canopy, core);
      break;
    }
    default: {
      const genericFruit = new THREE.Mesh(new THREE.DodecahedronGeometry(0.6, 1), fruitMat);
      genericFruit.position.set(0, h * 0.8, 0);
      g.add(genericFruit);
      break;
    }
  }

  // Mutation halo / aura effect for high mutations
  if (mutation !== 'none' && mutation !== 'wet') {
    const halo = new THREE.Mesh(
      new THREE.RingGeometry(0.85, 1.1, 20),
      new THREE.MeshBasicMaterial({ color: mutColor, side: THREE.DoubleSide, transparent: true, opacity: 0.75 })
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 0.08;
    g.add(halo);
  }

  return g;
}
