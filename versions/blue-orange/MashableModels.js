// Deterministic source for the procedural option and exported GLB assets.
// Meters, Y up, length along Z. The curved silhouettes lie in the XZ plane;
// rotating a model -90 degrees around X makes it hang from its +Z end.

function mashableMaterial() {
  return new AFRAME.THREE.MeshStandardMaterial({
    color: "#ffffff",
    vertexColors: true,
    roughness: 0.82,
  });
}

// Sweep closed cross-sections perpendicular to a planar centerline. A small
// nonzero radius at the tips gives closed caps without collapsed triangles.
function mashableSurface(
  group,
  name,
  centerAt,
  radiusAt,
  colorAt,
  rings,
  segments,
) {
  const T = AFRAME.THREE;
  const positions = [];
  const colors = [];
  const indices = [];
  const stride = segments + 1;
  for (let ring = 0; ring <= rings; ring++) {
    const u = ring / rings;
    const center = centerAt(u);
    const before = centerAt(Math.max(0, u - 0.0001));
    const after = centerAt(Math.min(1, u + 0.0001));
    const tangent = new T.Vector3(
      after.x - before.x,
      0,
      after.z - before.z,
    ).normalize();
    const side = new T.Vector3(tangent.z, 0, -tangent.x);
    for (let segment = 0; segment <= segments; segment++) {
      const angle = (segment / segments) * Math.PI * 2;
      const radius = radiusAt(u, angle);
      const outward = Math.cos(angle) * radius;
      positions.push(
        center.x + side.x * outward,
        center.y + Math.sin(angle) * radius,
        center.z + side.z * outward,
      );
      const color = colorAt(u, angle);
      colors.push(color.r, color.g, color.b);
    }
  }
  for (let ring = 0; ring < rings; ring++) {
    for (let segment = 0; segment < segments; segment++) {
      const a = ring * stride + segment;
      const c = a + stride;
      indices.push(a, a + 1, c, a + 1, c + 1, c);
    }
  }
  for (const ring of [0, rings]) {
    const u = ring / rings;
    const center = centerAt(u);
    const centerIndex = positions.length / 3;
    const color = colorAt(u, 0);
    positions.push(center.x, center.y, center.z);
    colors.push(color.r, color.g, color.b);
    for (let segment = 0; segment < segments; segment++) {
      const a = ring * stride + segment;
      if (ring === 0) indices.push(centerIndex, a + 1, a);
      else indices.push(centerIndex, a, a + 1);
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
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
  const mesh = new T.Mesh(geometry, mashableMaterial());
  mesh.name = name;
  group.add(mesh);
}

function finishMashable(group, name, gripPoint, mashPoint, hangPoint) {
  const T = AFRAME.THREE;
  group.name = name;
  const before = new T.Box3().setFromObject(group);
  const lift = -before.min.y;
  group.position.y += lift;
  const bounds = new T.Box3().setFromObject(group);
  const size = bounds.getSize(new T.Vector3());
  const model = new AFrameP5.Container3D({});
  model.tag.setObject3D("mashable", group);
  const lifted = (point) => ({ x: point.x, y: point.y + lift, z: point.z });
  return {
    model,
    ingredient: name,
    gripPoint: lifted(gripPoint),
    mashPoint: lifted(mashPoint),
    hangPoint: lifted(hangPoint),
    dimensions: { width: size.x, height: size.y, depth: size.z },
    bounds: { min: bounds.min.toArray(), max: bounds.max.toArray() },
  };
}

function createBanana() {
  const T = AFRAME.THREE;
  const group = new T.Group();
  const yellow = new T.Color("#efc34a");
  const highlight = new T.Color("#f8d667");
  const green = new T.Color("#9eaa52");
  const brown = new T.Color("#756044");
  const centerAt = (u) => ({
    x: -0.08 + 0.16 * Math.sin(Math.PI * u),
    y: 0.06,
    z: -0.27 + 0.53 * u,
  });
  const radiusAt = (u, angle) =>
    (0.008 + 0.048 * Math.sin(Math.PI * u) ** 0.55) *
    (1 + 0.035 * Math.cos(angle * 5));
  mashableSurface(
    group,
    "banana-peel",
    centerAt,
    radiusAt,
    function (u, angle) {
      const rib = (Math.cos(angle * 5) + 1) / 2;
      const shoulder = Math.max(0, (u - 0.84) / 0.16);
      return yellow
        .clone()
        .lerp(highlight, 0.12 + rib * 0.18)
        .lerp(green, shoulder * 0.68);
    },
    48,
    30,
  );

  // The narrow stem remains part of the movable banana; the kitchen's hook
  // is a separate object and meets the stem at hangPoint.
  const stemAt = (u) => ({
    x: -0.077 - u * 0.051,
    y: 0.06,
    z: 0.255 + u * 0.062,
  });
  mashableSurface(
    group,
    "banana-stem",
    stemAt,
    (u) => 0.0135 - u * 0.003,
    (u) => green.clone().lerp(brown, Math.max(0, (u - 0.6) / 0.4)),
    8,
    10,
  );
  mashableSurface(
    group,
    "banana-blossom-tip",
    (u) => ({ x: -0.078 - u * 0.013, y: 0.06, z: -0.266 - u * 0.015 }),
    (u) => 0.0085 - u * 0.004,
    () => brown.clone(),
    4,
    10,
  );
  return finishMashable(
    group,
    "banana",
    centerAt(0.5),
    centerAt(0.5),
    stemAt(0.78),
  );
}

function createWorm() {
  const T = AFRAME.THREE;
  const group = new T.Group();
  const body = new T.Color("#c48670");
  const underside = new T.Color("#dca68b");
  const groove = new T.Color("#9a6254");
  const saddle = new T.Color("#b67460");
  const centerAt = (u) => ({
    x: 0.026 * Math.sin(Math.PI * 2 * u) + 0.012 * Math.sin(Math.PI * u),
    y: 0.027,
    z: -0.205 + u * 0.41,
  });
  // A raised saddle band near the head and small repeating ridges make the
  // segmented silhouette readable without separate rings or texture images.
  const saddleAt = (u) => {
    if (u < 0.69 || u > 0.83) return 0;
    return Math.sin(((u - 0.69) / 0.14) * Math.PI) ** 0.65;
  };
  const radiusAt = (u) => {
    const taper = 0.002 + 0.0215 * Math.sin(Math.PI * u) ** 0.24;
    return (
      taper +
      0.00055 * Math.sin(Math.PI * u) * Math.cos(u * Math.PI * 38) +
      saddleAt(u) * 0.0038
    );
  };
  mashableSurface(
    group,
    "worm-segmented-body",
    centerAt,
    radiusAt,
    function (u, angle) {
      const ring = Math.max(0, Math.cos(u * Math.PI * 38)) ** 8;
      return body
        .clone()
        .lerp(underside, 0.1 + 0.15 * Math.sin(angle) ** 2)
        .lerp(groove, ring * 0.27 * (1 - saddleAt(u)))
        .lerp(saddle, saddleAt(u) * 0.46);
    },
    114,
    20,
  );
  return finishMashable(
    group,
    "worm",
    centerAt(0.5),
    centerAt(0.5),
    centerAt(0.92),
  );
}
