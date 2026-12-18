import * as THREE from 'three';

export type SeasonTheme = 'winter' | 'spring' | 'summer' | 'autumn';

export interface HolidayThemeInfo {
  season: SeasonTheme;
  label: string;
  emoji: string;
  badgeText: string;
  isSnowSeason: boolean;
}

// Automatically activates Snow & Winter Holiday theme during Dec (11), Jan (0), Feb (1).
export function getSeasonalTheme(date: Date = new Date()): HolidayThemeInfo {
  const m = date.getMonth();
  if (m === 11 || m === 0 || m === 1) {
    return {
      season: 'winter',
      label: 'Vinter & Snö',
      emoji: '❄️',
      badgeText: 'Vinter-tema (Dec–Feb) · Snöfall aktivt',
      isSnowSeason: true,
    };
  }
  if (m >= 2 && m <= 4) {
    return {
      season: 'spring',
      label: 'Vårblomning',
      emoji: '🌸',
      badgeText: 'Vår-tema (Mar–Maj)',
      isSnowSeason: false,
    };
  }
  if (m >= 5 && m <= 7) {
    return {
      season: 'summer',
      label: 'Sommarsol',
      emoji: '☀️',
      badgeText: 'Sommar-tema (Jun–Aug)',
      isSnowSeason: false,
    };
  }
  return {
    season: 'autumn',
    label: 'Höstlöv',
    emoji: '🍁',
    badgeText: 'Höst-tema (Sep–Nov)',
    isSnowSeason: false,
  };
}

export interface HolidayAtmosphereHandle {
  group: THREE.Group;
  setBlizzardBoost: (active: boolean) => void;
  update: (dt: number, elapsed: number, center?: THREE.Vector3) => void;
  dispose: () => void;
}

export function createHolidayAtmosphere3D(
  scene: THREE.Scene,
  opts: {
    isSoftwareGl?: boolean;
    treePos?: [number, number, number];
    snowRadius?: number;
    forceSnow?: boolean;
  } = {}
): HolidayAtmosphereHandle {
  const info = getSeasonalTheme();
  const group = new THREE.Group();
  const showSnow = Boolean(opts.forceSnow || info.isSnowSeason);
  const radius = opts.snowRadius ?? 42;
  const count = opts.isSoftwareGl ? 180 : 420;

  let blizzard = false;
  const positions = new Float32Array(count * 3);
  const speeds = new Float32Array(count);
  const drifts = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - 0.5) * radius * 2;
    positions[i * 3 + 1] = 1 + Math.random() * 24;
    positions[i * 3 + 2] = (Math.random() - 0.5) * radius * 2;
    speeds[i] = 2.2 + Math.random() * 3.1;
    drifts[i] = Math.random() * Math.PI * 2;
  }

  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const snowMat = new THREE.PointsMaterial({
    color: 0xf8fafc,
    size: opts.isSoftwareGl ? 0.34 : 0.28,
    transparent: true,
    opacity: showSnow ? 0.88 : 0,
    depthWrite: false,
  });
  const snowPoints = new THREE.Points(snowGeo, snowMat);
  snowPoints.visible = showSnow;
  group.add(snowPoints);

  // Decorated Holiday Pine Tree + Snowman Landmark + Presents (only in winter/snow season)
  const ornaments: THREE.Mesh[] = [];
  let starMesh: THREE.Mesh | null = null;

  if (info.isSnowSeason && opts.treePos) {
    const [tx, ty, tz] = opts.treePos;
    const tree = new THREE.Group();
    tree.position.set(tx, ty, tz);

    // Snow mound base
    const mound = new THREE.Mesh(
      new THREE.CylinderGeometry(3.4, 4.1, 0.42, 16),
      new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.9 })
    );
    mound.position.y = 0.21;
    tree.add(mound);

    // Trunk
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.55, 2.0, 10),
      new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 })
    );
    trunk.position.y = 1.0;
    tree.add(trunk);

    // 4 snowy pine tiers
    const tierMat = new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.78 });
    const snowCapMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.85 });
    const tiers = [
      { y: 2.3, r: 2.6, h: 2.2 },
      { y: 3.7, r: 2.0, h: 2.0 },
      { y: 5.0, r: 1.45, h: 1.75 },
      { y: 6.1, r: 0.95, h: 1.45 },
    ];
    for (const t of tiers) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(t.r, t.h, 12), tierMat);
      cone.position.y = t.y;
      tree.add(cone);

      const snowRim = new THREE.Mesh(new THREE.ConeGeometry(t.r * 0.62, t.h * 0.48, 12), snowCapMat);
      snowRim.position.y = t.y + t.h * 0.28;
      tree.add(snowRim);
    }

    // Glowing ornaments
    const ornColors = [0xef4444, 0xfbbf24, 0x38bdf8, 0xf472b6, 0x22c55e];
    for (let i = 0; i < 16; i++) {
      const tier = tiers[i % 3];
      const ang = (i / 16) * Math.PI * 6;
      const rr = tier.r * 0.76;
      const col = ornColors[i % ornColors.length];
      const orb = new THREE.Mesh(
        new THREE.SphereGeometry(0.18, 10, 10),
        new THREE.MeshStandardMaterial({
          color: col,
          emissive: col,
          emissiveIntensity: 0.7,
          roughness: 0.25,
        })
      );
      orb.position.set(Math.cos(ang) * rr, tier.y - 0.35 + (i % 2) * 0.35, Math.sin(ang) * rr);
      tree.add(orb);
      ornaments.push(orb);
    }

    // Golden topper star
    starMesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.48, 0),
      new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xf59e0b,
        emissiveIntensity: 1.1,
        metalness: 0.5,
        roughness: 0.2,
      })
    );
    starMesh.position.y = 7.1;
    tree.add(starMesh);

    // Gift boxes under tree
    const gifts = [
      { x: -1.4, z: 1.2, c: 0xef4444, r: 0xfacc15, s: 0.8 },
      { x: 1.3, z: 1.4, c: 0x3b82f6, r: 0xf8fafc, s: 0.9 },
      { x: 0.2, z: -1.6, c: 0x10b981, r: 0xfef08a, s: 0.75 },
    ];
    for (const g of gifts) {
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(g.s, g.s * 0.82, g.s),
        new THREE.MeshStandardMaterial({ color: g.c, roughness: 0.4 })
      );
      box.position.set(g.x, 0.38 + g.s * 0.41, g.z);
      tree.add(box);
      const ribbon = new THREE.Mesh(
        new THREE.BoxGeometry(g.s * 1.05, g.s * 0.2, g.s * 0.24),
        new THREE.MeshStandardMaterial({ color: g.r, roughness: 0.3 })
      );
      ribbon.position.set(g.x, 0.38 + g.s * 0.84, g.z);
      tree.add(ribbon);
    }

    // Friendly Snowman next to the tree
    const sm = new THREE.Group();
    sm.position.set(2.5, 0.35, -0.4);
    const body1 = new THREE.Mesh(new THREE.SphereGeometry(0.62, 12, 10), snowCapMat);
    body1.position.y = 0.55;
    sm.add(body1);
    const body2 = new THREE.Mesh(new THREE.SphereGeometry(0.45, 12, 10), snowCapMat);
    body2.position.y = 1.4;
    sm.add(body2);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), snowCapMat);
    head.position.y = 2.02;
    sm.add(head);
    const carrot = new THREE.Mesh(
      new THREE.ConeGeometry(0.06, 0.28, 8),
      new THREE.MeshStandardMaterial({ color: 0xf97316 })
    );
    carrot.rotation.x = Math.PI / 2;
    carrot.position.set(0, 2.02, 0.36);
    sm.add(carrot);
    const hat = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.26, 0.38, 10),
      new THREE.MeshStandardMaterial({ color: 0x1e293b })
    );
    hat.position.y = 2.42;
    sm.add(hat);
    tree.add(sm);

    group.add(tree);
  }

  scene.add(group);

  const setBlizzardBoost = (active: boolean) => {
    blizzard = active;
    snowPoints.visible = showSnow || active;
    snowMat.opacity = active ? 0.96 : showSnow ? 0.86 : 0;
    snowMat.size = active ? 0.44 : opts.isSoftwareGl ? 0.34 : 0.28;
  };

  const update = (dt: number, elapsed: number, center?: THREE.Vector3) => {
    if (starMesh) {
      starMesh.rotation.y = elapsed * 1.4;
      starMesh.position.y = 7.1 + Math.sin(elapsed * 2.5) * 0.1;
    }
    for (let i = 0; i < ornaments.length; i++) {
      const m = ornaments[i].material as THREE.MeshStandardMaterial;
      m.emissiveIntensity = 0.45 + Math.sin(elapsed * 4 + i * 0.9) * 0.4;
    }

    if (!snowPoints.visible) return;
    const posAttr = snowGeo.getAttribute('position') as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    const cx = center?.x ?? 0;
    const cz = center?.z ?? 0;
    const speedMult = blizzard ? 2.6 : 1.0;
    const wind = blizzard ? 4.2 : 0.75;

    for (let i = 0; i < count; i++) {
      const ix = i * 3;
      arr[ix + 1] -= speeds[i] * speedMult * dt;
      arr[ix] += (Math.sin(elapsed * 1.2 + drifts[i]) * 0.9 + wind) * dt;
      arr[ix + 2] += Math.cos(elapsed * 0.9 + drifts[i]) * 0.6 * dt;

      if (arr[ix + 1] < 0.1 || Math.abs(arr[ix] - cx) > radius * 1.25 || Math.abs(arr[ix + 2] - cz) > radius * 1.25) {
        arr[ix] = cx + (Math.random() - 0.5) * radius * 2;
        arr[ix + 1] = 18 + Math.random() * 10;
        arr[ix + 2] = cz + (Math.random() - 0.5) * radius * 2;
      }
    }
    posAttr.needsUpdate = true;
  };

  const dispose = () => {
    scene.remove(group);
    group.traverse((obj) => {
      if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
      const mat = (obj as THREE.Mesh).material;
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
      else if (mat) mat.dispose();
    });
  };

  return { group, setBlizzardBoost, update, dispose };
}
