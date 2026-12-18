// The contents are fixed display meshes: scooping will not change their volume.
// Each profile traces the underside, outer wall, rim, then inner wall in order.

function vesselMaterial(color, roughness = 0.75, extra = {}) {
  return new AFRAME.THREE.MeshStandardMaterial({ color, roughness, ...extra });
}

function vesselLathe(group, profile, material, segments = 48) {
  const T = AFRAME.THREE;
  const points = profile.map(function (point) {
    return new T.Vector2(point[0], point[1]);
  });
  const mesh = new T.Mesh(new T.LatheGeometry(points, segments), material);
  group.add(mesh);
  return mesh;
}

function vesselRing(group, radius, tube, y, material, segments = 48) {
  const T = AFRAME.THREE;
  const mesh = new T.Mesh(
    new T.TorusGeometry(radius, tube, 8, segments),
    material,
  );
  mesh.rotation.x = Math.PI / 2;
  mesh.position.y = y;
  group.add(mesh);
  return mesh;
}

// A circular top built from rings of vertices. Height and color can vary at
// each vertex, so a groove or mound is part of the food rather than a decal.
function vesselFoodSurface(
  group,
  radius,
  sample,
  lightColor,
  darkColor,
  rings,
  segments,
) {
  const T = AFRAME.THREE;
  const positions = [];
  const colors = [];
  const indices = [];
  const light = new T.Color(lightColor);
  const dark = new T.Color(darkColor);

  function addVertex(r, angle) {
    const point = sample(r, angle);
    const color = light.clone().lerp(dark, point.shade);
    positions.push(Math.cos(angle) * r, point.y, Math.sin(angle) * r);
    colors.push(color.r, color.g, color.b);
  }

  addVertex(0, 0);
  for (let ring = 1; ring <= rings; ring++) {
    for (let segment = 0; segment < segments; segment++) {
      addVertex((radius * ring) / rings, (Math.PI * 2 * segment) / segments);
    }
  }

  // This winding faces upward (+Y), including the center fan.
  for (let segment = 0; segment < segments; segment++) {
    const next = (segment + 1) % segments;
    indices.push(0, 1 + next, 1 + segment);
  }
  for (let ring = 1; ring < rings; ring++) {
    const inner = 1 + (ring - 1) * segments;
    const outer = inner + segments;
    for (let segment = 0; segment < segments; segment++) {
      const next = (segment + 1) % segments;
      indices.push(inner + segment, outer + next, outer + segment);
      indices.push(inner + segment, inner + next, outer + next);
    }
  }

  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const mesh = new T.Mesh(
    geometry,
    vesselMaterial("#ffffff", 0.9, { vertexColors: true }),
  );
  group.add(mesh);
  return mesh;
}

function createYogurtContainer() {
  const T = AFRAME.THREE;
  const model = new AFrameP5.Container3D({});
  const group = new T.Group();
  const white = vesselMaterial("#d5dfe1", 0.55);
  const accent = vesselMaterial("#b9653e", 0.8);

  // A tapered plastic tub, with a flared sealing lip and a visible inner wall.
  vesselLathe(
    group,
    [
      [0, 0],
      [0.151, 0],
      [0.162, 0.009],
      [0.166, 0.025],
      [0.18, 0.16],
      [0.202, 0.319],
      [0.209, 0.34],
      [0.224, 0.346],
      [0.225, 0.358],
      [0.219, 0.368],
      [0.202, 0.368],
      [0.194, 0.351],
      [0.191, 0.328],
      [0.155, 0.047],
      [0, 0.047],
    ],
    white,
  );

  // A narrow color band makes this read as packaging without adding a label.
  vesselLathe(
    group,
    [
      [0.176, 0.112],
      [0.1784, 0.138],
      [0.179, 0.145],
    ],
    accent,
  );
  vesselRing(group, 0.16, 0.005, 0.012, white);

  // A small leftover seal tab leaves the entire center open to a spoon.
  const tab = new T.Mesh(
    new T.BoxGeometry(0.052, 0.003, 0.025),
    vesselMaterial("#96afb8", 0.4, { metalness: 0.15 }),
  );
  tab.position.set(0, 0.369, 0.211);
  tab.rotation.x = 0.18;
  group.add(tab);

  const foodRadius = 0.191;
  const sample = function (r, angle) {
    const u = r / foodRadius;
    const phase = angle - u * Math.PI * 4.2 + 0.45;
    const wrapped = Math.atan2(Math.sin(phase), Math.cos(phase));
    const distance = (wrapped * foodRadius) / (Math.PI * 4.2);
    const fadeAtCenter = Math.min(1, r / 0.026);
    const fadeAtEdge = Math.min(1, (1 - u) / 0.1);
    const groove =
      Math.exp(-Math.pow(distance / 0.006, 2)) * fadeAtCenter * fadeAtEdge;
    const centerDip = Math.exp(-Math.pow(r / 0.065, 2));
    return {
      y: 0.326 - centerDip * 0.016 - groove * 0.011,
      shade: 0.08 + groove * 0.54 + centerDip * 0.12,
    };
  };
  vesselFoodSurface(group, foodRadius, sample, "#fffbed", "#d2c9b8", 44, 144);

  // The mesh is attached to the entity's render object; the AFrameP5 model
  // still owns its position, visibility, and future grab / scoop anchors.
  model.tag.setObject3D("ingredient-vessel", group);
  return {
    model,
    radius: 0.225,
    height: 0.373,
    gripPoint: { x: 0, y: 0.17, z: 0 },
    scoopPoint: { x: 0, y: 0.31, z: 0 },
  };
}

function createPowderContainer() {
  const T = AFRAME.THREE;
  const model = new AFrameP5.Container3D({});
  const group = new T.Group();
  const charcoal = vesselMaterial("#182c38", 0.8);
  const edge = vesselMaterial("#966446", 0.72);

  // A broad, gently faceted body narrows into a shoulder and a short mouth.
  // The stepped foot and rim distinguish it from a plain black cylinder.
  vesselLathe(
    group,
    [
      [0, 0],
      [0.162, 0],
      [0.179, 0.014],
      [0.18, 0.03],
      [0.197, 0.043],
      [0.215, 0.092],
      [0.215, 0.235],
      [0.201, 0.276],
      [0.198, 0.304],
      [0.216, 0.31],
      [0.219, 0.326],
      [0.215, 0.344],
      [0.195, 0.344],
      [0.188, 0.328],
      [0.187, 0.3],
      [0.194, 0.235],
      [0.194, 0.1],
      [0.164, 0.053],
      [0, 0.053],
    ],
    charcoal,
    32,
  );
  vesselRing(group, 0.204, 0.007, 0.334, edge, 32);
  vesselRing(group, 0.181, 0.004, 0.03, edge, 32);

  const foodRadius = 0.189;
  const sample = function (r, angle) {
    const u = r / foodRadius;
    const x = r * Math.cos(angle);
    const z = r * Math.sin(angle);
    const seed = Math.sin(x * 187.4 + z * 321.7) * 43758.5453;
    const grain = (seed - Math.floor(seed)) * 2 - 1;
    // A shallow cone; irregular tiny grains avoid concentric/ripple patterns.
    const cone = Math.pow(Math.max(0, 1 - u), 1.08);
    return {
      y: 0.318 + 0.068 * cone + grain * 0.0007 * Math.min(1, u * 12),
      shade: 0.22 + grain * 0.065 + u * 0.1,
    };
  };
  vesselFoodSurface(group, foodRadius, sample, "#cdb98d", "#92794f", 28, 96);
  model.tag.setObject3D("ingredient-vessel", group);
  return {
    model,
    radius: 0.219,
    height: 0.386,
    gripPoint: { x: 0, y: 0.18, z: 0 },
    scoopPoint: { x: 0, y: 0.386, z: 0 },
  };
}
