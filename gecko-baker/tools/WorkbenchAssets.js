// Offline model sources. Each portion has radius 1 so the same GLB works
// on the cutting board, in either bowl, on a spoon or held in a paw.
function createPreparedModel(name) {
  const T = AFRAME.THREE;
  const [ingredient, state] = name.split("-");
  const color = {
    carrot: "#ff9237", cucumber: "#c2e289", papaya: "#fc7551",
    banana: "#ffe18b", worm: "#c78069", yogurt: "#fffbed", powder: "#c6a170",
  }[ingredient];
  const model = new AFrameP5.Container3D();
  const materials = {};
  function piece(geometry, tint, x, y, z, sx, sy, sz) {
    if (!materials[tint]) {
      materials[tint] = new T.MeshStandardMaterial({color: tint, roughness: 0.78});
    }
    const part = new T.Mesh(geometry, materials[tint]);
    part.position.set(x, y, z);
    part.scale.set(sx, sy, sz);
    model.tag.object3D.add(part);
    return part;
  }

  const ball = new T.SphereGeometry(1, 14, 10);
  if (state === "chopped") {
    // One flat slice with the cut face pointing up. The game arranges copies.
    const disc = new T.CylinderGeometry(1, 1, 1, 20);
    const skin = {carrot: "#d76521", cucumber: "#43823b", papaya: "#edb542"};
    piece(disc, skin[ingredient], 0, 0, 0, 1, 0.44, 1);
    piece(disc, color, 0, 0.22, 0, 0.85, 0.04, 0.85);
    if (ingredient === "carrot") {
      piece(disc, "#ffc150", 0, 0.25, 0, 0.43, 0.03, 0.43);
    } else {
      const seed = ingredient === "papaya" ? "#5c3730" : "#f9f6c8";
      for (let i = 0; i < 3; i++) {
        const a = i * Math.PI * 2 / 3;
        piece(ball, seed, 0.29 * Math.sin(a), 0.25, 0.29 * Math.cos(a),
          0.12, 0.06, 0.19).rotation.y = a;
      }
    }
  } else if (ingredient === "powder") {
    piece(new T.ConeGeometry(1, 1, 20), color, 0, 0.31, 0, 1, 0.65, 1);
  } else {
    // Yogurt has a smooth peak. Mashes retain small chunks.
    piece(ball, color, 0, 0, 0, 1, 0.46, 0.96);
    if (ingredient === "yogurt") {
      piece(ball, color, -0.16, 0.32, 0, 0.49, 0.32, 0.48);
    } else {
      const chunk = ingredient === "banana" ? "#edba65" : "#9c5348";
      // Scatter smaller pieces across the mound, including the centre.
      // Each row gives x, z and radius in the model's local coordinates.
      const bits = [
        [-0.56, -0.36, 0.18], [-0.06, -0.63, 0.19], [0.47, -0.43, 0.17],
        [0.65, 0.08, 0.20], [0.31, 0.55, 0.18], [-0.23, 0.61, 0.19],
        [-0.64, 0.19, 0.17], [0.10, -0.19, 0.20], [-0.14, 0.17, 0.18],
      ];
      for (let i = 0; i < bits.length; i++) {
        const [x, z, r] = bits[i];
        const surface = 0.46 * Math.sqrt(1 - x * x - (z / 0.96) ** 2);
        piece(ball, i % 2 ? color : chunk, x, surface - r * 0.36, z,
          r, r * 0.8, r * 0.95);
      }
    }
  }
  return {model, ingredient, state, color};
}

// One hook, support and wall plate. The origin is the fixture's mounting point.
function createMarketHook() {
  const T = AFRAME.THREE;
  const model = new AFrameP5.Container3D();
  const group = model.tag.object3D;
  const shapeScale = 0.75;
  const material = new T.MeshStandardMaterial({
    color: "#535a55",
    metalness: 0.35,
    roughness: 0.5,
  });
  // Follow the reference silhouette: long straight shank, sloping shoulder,
  // a true circular bowl, and a short outward-facing tip with a wide opening.
  const wallPlate = new T.Mesh(
    new T.BoxGeometry(0.05 * shapeScale, 0.06 * shapeScale, 0.012),
    material,
  );
  wallPlate.position.set(0, 0.366, -0.315);
  group.add(wallPlate);
  const support = new T.Mesh(
    new T.CylinderGeometry(0.005, 0.005, 0.31, 10),
    material,
  );
  support.rotation.x = Math.PI / 2;
  support.position.set(0, 0.366, -0.155);
  group.add(support);
  const plate = new T.Mesh(
    new T.BoxGeometry(0.14 * shapeScale, 0.012, 0.065 * shapeScale),
    material,
  );
  plate.position.set(0, 0.366, 0);
  group.add(plate);
  const top = new T.Vector3(0, 0.36, 0);
  const stem = new T.Vector3(0, 0.22, 0);
  const tip = new T.Vector3(0.125, 0.11, 0);
  const startAngle = Math.PI * 0.75;
  const endAngle = (Math.PI * 23) / 12;
  const bowl = new T.Curve();
  bowl.getPoint = function (t, target = new T.Vector3()) {
    const angle = startAngle + (endAngle - startAngle) * t;
    return target.set(
      0.01 + 0.085 * Math.cos(angle),
      0.105 + 0.085 * Math.sin(angle),
      0,
    );
  };
  const bowlStart = bowl.getPoint(0);
  const bowlEnd = bowl.getPoint(1);
  const tangent = (angle) =>
    new T.Vector3(-Math.sin(angle), Math.cos(angle), 0);
  const curve = new T.CurvePath();
  curve.add(new T.LineCurve3(top, stem));
  curve.add(
    new T.CubicBezierCurve3(
      stem,
      new T.Vector3(0, 0.204, 0),
      bowlStart.clone().addScaledVector(tangent(startAngle), -0.02),
      bowlStart,
    ),
  );
  curve.add(bowl);
  curve.add(
    new T.CubicBezierCurve3(
      bowlEnd,
      bowlEnd.clone().addScaledVector(tangent(endAngle), 0.02),
      new T.Vector3(0.11, 0.11, 0),
      tip,
    ),
  );
  // Scale the silhouette uniformly around its fixed mount, keeping the wire
  // thickness so the smaller hook feels sturdier relative to the ingredients.
  const scaledCurve = new T.Curve();
  scaledCurve.getPoint = function (t, target = new T.Vector3()) {
    return target
      .copy(curve.getPoint(t))
      .sub(top)
      .multiplyScalar(shapeScale)
      .add(top);
  };
  const bend = new T.Mesh(
    new T.TubeGeometry(scaledCurve, 80, 0.0045, 10, false),
    material,
  );
  group.add(bend);
  for (const point of [top, tip]) {
    const cap = new T.Mesh(new T.SphereGeometry(0.0045, 10, 6), material);
    cap.position.copy(point).sub(top).multiplyScalar(shapeScale).add(top);
    group.add(cap);
  }
  // Include 2 cm of clearance above the bottom of the hook.
  const hangPoint = {
    x: 0.01 * shapeScale,
    y: top.y + (0.02 - top.y) * shapeScale + 0.02,
    z: 0,
  };
  return {model, hangPoint};
}
