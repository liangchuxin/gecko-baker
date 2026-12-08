// One deterministic source for the live models and exported GLB files.
// Meters, Y up, length along Z. finishProduce rests each model on y = 0.

function produceMaterial(color, extra = {}) {
  return new AFRAME.THREE.MeshStandardMaterial({
    color,
    roughness: 0.85,
    ...extra,
  });
}

function produceRadius(profile, u) {
  for (let i = 1; i < profile.length; i++) {
    if (u <= profile[i][0]) {
      const previous = profile[i - 1];
      const next = profile[i];
      const t = (u - previous[0]) / (next[0] - previous[0]);
      return previous[1] + (next[1] - previous[1]) * t;
    }
  }
  return profile[profile.length - 1][1];
}

// A surface made from cross-sections: this allows gentle bends, tapered ends,
// subtle ribs and vertex colors without texture images or hundreds of primitives.
function produceBody(group, name, sample, colorAt, rings = 32, segments = 32) {
  const T = AFRAME.THREE;
  const positions = [];
  const colors = [];
  const indices = [];
  const stride = segments + 1;
  for (let ring = 0; ring <= rings; ring++) {
    const u = ring / rings;
    for (let segment = 0; segment <= segments; segment++) {
      const angle = (segment / segments) * Math.PI * 2;
      const point = sample(u, angle);
      const color = colorAt(u, angle);
      positions.push(point.x, point.y, point.z);
      colors.push(color.r, color.g, color.b);
    }
  }
  for (let ring = 0; ring < rings; ring++) {
    for (let segment = 0; segment < segments; segment++) {
      const a = ring * stride + segment;
      const b = a + 1;
      const c = a + stride;
      indices.push(a, b, c, b, c + 1, c);
    }
  }
  // Close both ends; cap normals point away from the fruit.
  for (const end of [0, rings]) {
    const first = end * stride;
    const opposite = first + segments / 2;
    const center = positions.length / 3;
    positions.push(
      (positions[first * 3] + positions[opposite * 3]) / 2,
      (positions[first * 3 + 1] + positions[opposite * 3 + 1]) / 2,
      positions[first * 3 + 2],
    );
    const color = colorAt(end / rings, 0);
    colors.push(color.r, color.g, color.b);
    for (let segment = 0; segment < segments; segment++) {
      if (end === 0) indices.push(center, first + segment + 1, first + segment);
      else indices.push(center, first + segment, first + segment + 1);
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  // The duplicated ring seam needs shared normals to stay visually smooth.
  const normals = geometry.getAttribute("normal");
  for (let ring = 0; ring <= rings; ring++) {
    const a = ring * stride;
    const b = a + segments;
    const normal = new T.Vector3()
      .fromBufferAttribute(normals, a)
      .add(new T.Vector3().fromBufferAttribute(normals, b))
      .normalize();
    normals.setXYZ(a, normal.x, normal.y, normal.z);
    normals.setXYZ(b, normal.x, normal.y, normal.z);
  }
  const mesh = new T.Mesh(
    geometry,
    produceMaterial("#ffffff", { vertexColors: true }),
  );
  mesh.name = name;
  group.add(mesh);
  return mesh;
}

function produceTube(group, name, points, radius, color) {
  const T = AFRAME.THREE;
  const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)));
  const mesh = new T.Mesh(
    new T.TubeGeometry(curve, 16, radius, 5, false),
    produceMaterial(color),
  );
  mesh.name = name;
  group.add(mesh);
  return mesh;
}

function produceLeaf(group, name, base, tip, width, color) {
  const T = AFRAME.THREE;
  const start = new T.Vector3(...base);
  const end = new T.Vector3(...tip);
  const side = new T.Vector3()
    .subVectors(end, start)
    .cross(new T.Vector3(0, 1, 0))
    .normalize();
  const positions = [];
  const indices = [];
  for (let i = 0; i <= 6; i++) {
    const t = i / 6;
    const center = start.clone().lerp(end, t);
    center.y += Math.sin(t * Math.PI) * 0.018;
    // A tiny width at each tip avoids zero-area triangles in the GLB export.
    const halfWidth = Math.max(0.0007, (Math.sin(t * Math.PI) * width) / 2);
    const left = center.clone().addScaledVector(side, halfWidth);
    const right = center.clone().addScaledVector(side, -halfWidth);
    positions.push(
      left.x,
      left.y,
      left.z,
      center.x,
      center.y + halfWidth * 0.2,
      center.z,
      right.x,
      right.y,
      right.z,
    );
    if (i < 6) {
      const a = i * 3;
      indices.push(
        a,
        a + 3,
        a + 1,
        a + 1,
        a + 3,
        a + 4,
        a + 1,
        a + 4,
        a + 2,
        a + 2,
        a + 4,
        a + 5,
      );
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const mesh = new T.Mesh(
    geometry,
    produceMaterial(color, { side: T.DoubleSide }),
  );
  mesh.name = name;
  group.add(mesh);
}

function finishProduce(group, name, gripPoint, chopPoint) {
  const T = AFRAME.THREE;
  group.name = name;
  const before = new T.Box3().setFromObject(group);
  const lift = -before.min.y;
  group.position.y += lift;
  const bounds = new T.Box3().setFromObject(group);
  const size = bounds.getSize(new T.Vector3());
  const model = new AFrameP5.Container3D({});
  model.tag.setObject3D("produce", group);
  return {
    model,
    ingredient: name,
    gripPoint: { ...gripPoint, y: gripPoint.y + lift },
    chopPoint: { ...chopPoint, y: chopPoint.y + lift },
    dimensions: { width: size.x, height: size.y, depth: size.z },
    bounds: { min: bounds.min.toArray(), max: bounds.max.toArray() },
  };
}

function createCarrot() {
  const T = AFRAME.THREE;
  const group = new T.Group();
  const profile = [
    [0, 0.002],
    [0.12, 0.016],
    [0.33, 0.036],
    [0.6, 0.056],
    [0.82, 0.066],
    [0.93, 0.064],
    [1, 0.027],
  ];
  const sample = function (u, angle) {
    const radius = produceRadius(profile, u);
    return {
      x: Math.sin(u * Math.PI) * 0.01 + Math.cos(angle) * radius,
      y: 0.071 + Math.sin(u * Math.PI) * 0.006 + Math.sin(angle) * radius,
      z: -0.235 + u * 0.415,
    };
  };
  const orange = new T.Color("#e98626");
  const gold = new T.Color("#f5a43d");
  produceBody(group, "carrot-root", sample, (u, angle) =>
    orange.clone().lerp(gold, 0.16 + 0.2 * Math.sin(angle) ** 2 + 0.12 * u),
  );
  for (let i = 0; i < 4; i++) {
    const u = 0.25 + i * 0.19;
    const points = [];
    for (let j = 0; j <= 7; j++) {
      const angle = Math.PI * (0.22 + (j / 7) * (i % 2 ? 0.47 : 0.35));
      const point = sample(u + Math.sin((j / 7) * Math.PI) * 0.006, angle);
      points.push([point.x, point.y + 0.001, point.z]);
    }
    produceTube(group, "carrot-root-mark-" + i, points, 0.0011, "#c97022");
  }
  produceTube(
    group,
    "carrot-crown",
    [
      [0, 0.071, 0.173],
      [0, 0.083, 0.207],
      [0, 0.097, 0.233],
    ],
    0.012,
    "#497d32",
  );
  const leaves = [
    { tip: [-0.08, 0.135, 0.31], width: 0.045, color: "#467a32" },
    { tip: [-0.025, 0.17, 0.336], width: 0.042, color: "#638d37" },
    { tip: [0.05, 0.155, 0.327], width: 0.045, color: "#528638" },
    { tip: [0.092, 0.1, 0.28], width: 0.039, color: "#3f7130" },
    { tip: [0.002, 0.067, 0.342], width: 0.037, color: "#709744" },
  ];
  leaves.forEach((leaf, i) =>
    produceLeaf(
      group,
      "carrot-leaf-" + i,
      [0, 0.086, 0.205],
      leaf.tip,
      leaf.width,
      leaf.color,
    ),
  );
  return finishProduce(
    group,
    "carrot",
    { x: 0.008, y: 0.075, z: 0.025 },
    { x: 0.008, y: 0.075, z: -0.055 },
  );
}

function createCucumber() {
  const T = AFRAME.THREE;
  const group = new T.Group();
  const profile = [
    [0, 0.004],
    [0.06, 0.042],
    [0.17, 0.065],
    [0.35, 0.073],
    [0.62, 0.075],
    [0.82, 0.066],
    [0.95, 0.039],
    [1, 0.009],
  ];
  const sample = function (u, angle) {
    const radius =
      produceRadius(profile, u) * (1 + 0.025 * Math.cos(angle * 7));
    return {
      x: 0.02 * Math.sin(u * Math.PI) - 0.01 + radius * Math.cos(angle),
      y: 0.077 + Math.sin(angle) * radius,
      z: -0.28 + u * 0.56,
    };
  };
  const green = new T.Color("#315d2b");
  const stripe = new T.Color("#729044");
  produceBody(
    group,
    "cucumber-skin",
    sample,
    function (u, angle) {
      const line = Math.pow(
        Math.max(0, Math.cos(angle * 7 + 0.17 * Math.sin(u * 5))),
        5,
      );
      return green.clone().lerp(stripe, 0.1 + line * 0.37);
    },
    36,
    48,
  );
  const bumpGeometry = new T.SphereGeometry(0.003, 6, 4);
  const bumpMaterial = produceMaterial("#527638");
  for (let i = 0; i < 26; i++) {
    const u = 0.14 + ((i * 0.61803398875) % 1) * 0.71;
    const angle = 0.08 * Math.PI + ((i * 0.38196601125) % 1) * 0.84 * Math.PI;
    const point = sample(u, angle);
    const bump = new T.Mesh(bumpGeometry, bumpMaterial);
    bump.name = "cucumber-bump-" + i;
    bump.position.set(point.x, point.y, point.z);
    group.add(bump);
  }
  produceTube(
    group,
    "cucumber-stem",
    [
      [-0.01, 0.077, 0.27],
      [-0.01, 0.081, 0.292],
      [-0.018, 0.092, 0.313],
    ],
    0.008,
    "#6a7834",
  );
  return finishProduce(
    group,
    "cucumber",
    { x: 0.009, y: 0.077, z: 0 },
    { x: 0.009, y: 0.077, z: 0 },
  );
}

function createPapaya() {
  const T = AFRAME.THREE;
  const group = new T.Group();
  const profile = [
    [0, 0.004],
    [0.1, 0.06],
    [0.25, 0.104],
    [0.45, 0.125],
    [0.65, 0.116],
    [0.82, 0.082],
    [0.95, 0.035],
    [1, 0.015],
  ];
  const sample = function (u, angle) {
    const radius =
      produceRadius(profile, u) * (1 + 0.018 * Math.cos(angle * 5));
    return {
      x: Math.sin(u * Math.PI) * 0.009 + radius * Math.cos(angle),
      y: 0.105 + radius * Math.sin(angle) * 0.83,
      z: -0.25 + u * 0.5,
    };
  };
  const gold = new T.Color("#eeb239");
  const orange = new T.Color("#e9902b");
  const green = new T.Color("#7e9a42");
  produceBody(
    group,
    "papaya-skin",
    sample,
    function (u, angle) {
      const ripePatch = Math.max(0, Math.sin(angle * 2 + u * 4)) * 0.25;
      const shoulder = Math.max(0, (u - 0.57) / 0.43);
      const greenPatch = Math.max(0, Math.cos(angle * 3 - u * 5)) * 0.13;
      return gold
        .clone()
        .lerp(orange, ripePatch)
        .lerp(green, shoulder * 0.77 + greenPatch);
    },
    36,
    40,
  );
  produceTube(
    group,
    "papaya-stem",
    [
      [0, 0.105, 0.245],
      [-0.006, 0.116, 0.274],
      [-0.016, 0.121, 0.286],
    ],
    0.011,
    "#68733a",
  );
  return finishProduce(
    group,
    "papaya",
    { x: 0.007, y: 0.105, z: -0.02 },
    { x: 0.007, y: 0.105, z: -0.02 },
  );
}
