// Kitchen layout and primitive models, workshopped with Codex on 2026-12-07.
// Dimensions are in meters. These are visual placeholders; gameplay comes next.
const KITCHEN_LAYOUT = {
  room: { width: 11, depth: 10, height: 5.5, centerZ: -0.5 },
  bench: { x: 0, z: -0.65, width: 3.6, depth: 0.95, top: 0.92 },
  pantry: { x: -3.8, z: -4.8, width: 1.8, height: 2.4 },
  windowHooks: { x: 2.85, y: 2.37, z: -5.18, scale: 0.75 },
  views: {
    workbench: {
      x: 0,
      y: 1.6,
      z: 0.95,
      target: { x: 0, y: 0.94, z: -0.65 },
      narrow: { x: 0, y: 1.75, z: 2.0, target: { x: 0, y: 0.94, z: -0.65 } },
    },
    pantry: {
      x: -3.8,
      y: 1.75,
      z: -3.6,
      target: { x: -3.8, y: 1.23, z: -4.72 },
      narrow: {
        x: -3.8,
        y: 1.75,
        z: -3.4,
        target: { x: -3.8, y: 1.23, z: -4.72 },
      },
    },
    overview: { x: 0, y: 2.7, z: 3.9, target: { x: 0, y: 2.0, z: -2.5 } },
    highShelf: {
      x: -3.9,
      y: 5.25,
      z: -3.0,
      target: { x: -5.1, y: 4.52, z: -3.0 },
      narrow: {
        x: -3.6,
        y: 5.25,
        z: -3.0,
        target: { x: -5.1, y: 4.52, z: -3.0 },
      },
    },
    windowIngredients: {
      x: 2.85,
      y: 2.55,
      z: -4.1,
      target: { x: 2.85, y: 2.2, z: -5.18 },
      narrow: {
        x: 2.85,
        y: 2.55,
        z: -3.55,
        target: { x: 2.85, y: 2.2, z: -5.18 },
      },
    },
  },
  // Order for the cycle-view gesture and the N key. "overview" is left out on purpose.
  viewOrder: ["workbench", "pantry", "highShelf", "windowIngredients"],
};

// Which ingredient each grab gesture picks up (or puts back) at each view.
// Views not listed here have nothing to grab.
const GRAB_STATIONS = {
  pantry: { grabLeft: "yogurt", grabRight: "powder" },
  highShelf: { grabLeft: "carrot", grabRight: "papaya", grabBoth: "cucumber" },
  windowIngredients: { grabLeft: "banana", grabRight: "worm" },
};

// Keys are model names from ModelAssets.js.
//   paw:       which paw holds it.
//   label:     the name shown on screen.
//   holdModel: false until there is a model for holding it; the paw closes
//              empty and a "<label> held" message is shown instead.
const GRABBABLE_INGREDIENTS = {
  yogurt: { paw: "left", label: "yogurt", holdModel: false },
  powder: { paw: "right", label: "cricket powder", holdModel: false },
  carrot: { paw: "left", label: "carrot", holdModel: true },
  papaya: { paw: "right", label: "papaya", holdModel: true },
  cucumber: { paw: "right", label: "cucumber", holdModel: true },
  banana: { paw: "left", label: "banana", holdModel: true },
  worm: { paw: "right", label: "worm", holdModel: true },
};

const KITCHEN_COLORS = {
  wall: [239, 233, 218],
  cream: [249, 243, 226],
  sage: [128, 157, 132],
  darkSage: [74, 106, 87],
  wood: [181, 127, 83],
  lightWood: [213, 171, 119],
  tile: [229, 219, 199],
  tileAlternate: [219, 209, 188],
  terracotta: [192, 108, 79],
  metal: [178, 190, 190],
  ink: [54, 73, 61],
  blue: [178, 211, 213],
};

// Entries keep each model and its local grip / working points together.
// Local points move with the model when grabbing is added later.
const kitchenObjects = {};

function kitchenMaterial(color, extra = {}) {
  return {
    red: color[0],
    green: color[1],
    blue: color[2],
    roughness: 0.85,
    ...extra,
  };
}

function kitchenBox(parent, x, y, z, width, height, depth, color, extra = {}) {
  const box = new AFrameP5.Box({
    x,
    y,
    z,
    width,
    height,
    depth,
    ...kitchenMaterial(color),
    ...extra,
  });
  parent.addChild(box);
  return box;
}

function createKitchen() {
  createKitchenRoom();
  createPantry();
  createWorkbench();
  createWorkbenchObjects();
  createChoppableIngredients();
  createMashableIngredients();
}

function createKitchenRoom() {
  const room = new AFrameP5.Container3D({});
  const c = KITCHEN_COLORS;
  const r = KITCHEN_LAYOUT.room;
  const left = -r.width / 2;
  const right = r.width / 2;
  const back = r.centerZ - r.depth / 2;
  const front = r.centerZ + r.depth / 2;
  const wallThickness = 0.15;

  // Floor tile tops are at y = 0, our common ground level.
  const columns = Math.ceil(r.width);
  const rows = Math.ceil(r.depth);
  const tileWidth = r.width / columns;
  const tileDepth = r.depth / rows;
  for (let column = 0; column < columns; column++) {
    for (let row = 0; row < rows; row++) {
      kitchenBox(
        room,
        left + (column + 0.5) * tileWidth,
        -0.05,
        back + (row + 0.5) * tileDepth,
        tileWidth - 0.012,
        0.1,
        tileDepth - 0.012,
        (column + row) % 2 === 0 ? c.tile : c.tileAlternate,
      );
    }
  }
  kitchenBox(room, 0, -0.085, r.centerZ, r.width, 0.07, r.depth, c.cream, {
    solid: true,
  });

  // Inward normals and inner surface positions are ready for future wall grabs.
  const walls = [
    {
      name: "back",
      position: { x: 0, y: r.height / 2, z: back },
      normal: { x: 0, y: 0, z: 1 },
      width: r.width + wallThickness * 2,
      depth: wallThickness,
    },
    {
      name: "left",
      position: { x: left, y: r.height / 2, z: r.centerZ },
      normal: { x: 1, y: 0, z: 0 },
      width: wallThickness,
      depth: r.depth,
    },
    {
      name: "right",
      position: { x: right, y: r.height / 2, z: r.centerZ },
      normal: { x: -1, y: 0, z: 0 },
      width: wallThickness,
      depth: r.depth,
    },
    {
      name: "front",
      position: { x: 0, y: r.height / 2, z: front },
      normal: { x: 0, y: 0, z: -1 },
      width: r.width + wallThickness * 2,
      depth: wallThickness,
    },
  ];
  for (const wall of walls) {
    wall.model = kitchenBox(
      room,
      wall.position.x - (wall.normal.x * wallThickness) / 2,
      wall.position.y,
      wall.position.z - (wall.normal.z * wallThickness) / 2,
      wall.width,
      r.height,
      wall.depth,
      c.wall,
      { solid: true },
    );
    wall.height = r.height;
  }
  kitchenObjects.walls = walls;
  kitchenBox(
    room,
    0,
    r.height + 0.05,
    r.centerZ,
    r.width + wallThickness * 2,
    0.1,
    r.depth + wallThickness * 2,
    c.cream,
  );

  // Low wall trim makes the room scale and floor boundary easy to read.
  kitchenBox(room, 0, 0.28, back + 0.02, r.width, 0.56, 0.035, c.darkSage);
  kitchenBox(
    room,
    left + 0.02,
    0.28,
    r.centerZ,
    0.035,
    0.56,
    r.depth,
    c.darkSage,
  );
  kitchenBox(
    room,
    right - 0.02,
    0.28,
    r.centerZ,
    0.035,
    0.56,
    r.depth,
    c.darkSage,
  );
  kitchenBox(room, 0, 0.28, front - 0.02, r.width, 0.56, 0.035, c.darkSage);

  // A simple inset-looking window, made entirely from boxes.
  const windowX = r.width * 0.05;
  const windowY = r.height * 0.48;
  const windowWidth = r.width * 0.22;
  const windowHeight = r.height * 0.29;
  kitchenBox(
    room,
    windowX,
    windowY,
    back + 0.035,
    windowWidth,
    windowHeight,
    0.045,
    c.darkSage,
  );
  kitchenBox(
    room,
    windowX,
    windowY,
    back + 0.07,
    windowWidth - 0.16,
    windowHeight - 0.16,
    0.035,
    c.blue,
    { shader: "flat" },
  );
  kitchenBox(
    room,
    windowX,
    windowY,
    back + 0.105,
    0.055,
    windowHeight - 0.08,
    0.055,
    c.cream,
  );
  kitchenBox(
    room,
    windowX,
    windowY,
    back + 0.105,
    windowWidth - 0.08,
    0.055,
    0.055,
    c.cream,
  );
  kitchenBox(
    room,
    windowX,
    windowY - windowHeight / 2 - 0.035,
    back + 0.16,
    windowWidth + 0.12,
    0.09,
    0.3,
    c.lightWood,
  );

  world.add(room);
  kitchenObjects.room = { model: room };
  kitchenObjects.highShelves = [];
  kitchenObjects.shelfItems = [];
  createHighShelf("lowRight", right - 0.025, 1.8, r.centerZ - 1.3, -90, 1.5);
  // The window-side ingredients use individual hooks instead of a shelf.
  createHighShelf(
    "highLeft",
    left + 0.025,
    4.4,
    r.centerZ - r.depth * 0.25,
    90,
    1.7,
    0.72,
  );
}

function createHighShelf(name, x, surfaceY, z, rotationY, width, depth = 0.52) {
  const c = KITCHEN_COLORS;
  const shelf = new AFrameP5.Container3D({ x, y: surfaceY, z, rotationY });
  kitchenBox(shelf, 0, -0.045, depth / 2, width, 0.09, depth, c.lightWood, {
    solid: true,
  });
  for (const bracketX of [-width * 0.32, width * 0.32]) {
    kitchenBox(shelf, bracketX, -0.2, 0.09, 0.06, 0.32, 0.17, c.darkSage);
  }

  world.add(shelf);

  kitchenObjects.highShelves.push({
    name,
    model: shelf,
    position: { x, y: surfaceY, z },
    surfaceY,
    rotationY,
    width,
    depth,
    workingPoint: { x: 0, y: 0, z: depth / 2 },
  });
}

function createChoppableIngredients() {
  const shelf = kitchenObjects.highShelves.find(function (item) {
    return item.name === "highLeft";
  });
  const angle = (shelf.rotationY * Math.PI) / 180;
  kitchenObjects.produce = {};
  const names = ["carrot", "cucumber", "papaya"];
  names.forEach(function (name, index) {
    const asset = createIngredientAsset(name);
    const x = (index - 1) * 0.52;
    const z = shelf.depth / 2;
    // Place each item in world space, so grabbing it later won't move its shelf.
    asset.model.setPosition(
      shelf.position.x + x * Math.cos(angle) + z * Math.sin(angle),
      shelf.surfaceY,
      shelf.position.z - x * Math.sin(angle) + z * Math.cos(angle),
    );
    // A slight diagonal shows the silhouette and still keeps each item on the board.
    asset.model.setRotation(0, shelf.rotationY + 35, 0);
    world.add(asset.model);
    const item = {
      ...asset,
      ingredient: name,
      state: "whole",
      shelf: shelf.name,
    };
    kitchenObjects.produce[name] = item;
    kitchenObjects.shelfItems.push(item);
  });
}

// Separate hooks and food let a future grab detach just the ingredient.
function createIngredientHook(parent, x) {
  const T = AFRAME.THREE;
  const hook = new AFrameP5.Container3D({ x });
  const group = new T.Group();
  const shapeScale = KITCHEN_LAYOUT.windowHooks.scale;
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
  hook.tag.setObject3D("market-hook", group);
  parent.addChild(hook);
  return hook;
}

function createMashableIngredients() {
  const p = KITCHEN_LAYOUT.windowHooks;
  const fixtures = new AFrameP5.Container3D({ x: p.x, y: p.y, z: p.z });
  const placements = [
    { name: "banana", x: -0.62, scale: 1 },
    { name: "worm", x: 0.01, scale: 0.92 },
    { name: "worm", x: 0.28, scale: 1.06 },
    { name: "worm", x: 0.55, scale: 0.98 },
  ];
  kitchenObjects.mashableIngredients = [];
  kitchenObjects.worms = [];
  const hooks = [];
  placements.forEach(function (placement, index) {
    const hook = createIngredientHook(fixtures, placement.x);
    const asset = createIngredientAsset(placement.name);
    const anchor = {
      x: p.x + placement.x + 0.01 * p.scale,
      // Move with the scaled bowl, preserving clearance for the food.
      y: p.y + 0.36 + (0.02 - 0.36) * p.scale + 0.02,
      z: p.z,
    };
    const point = asset.hangPoint;
    const scale = placement.scale;
    // Rotate -90 degrees about X: local +Z points up, +Y points toward the wall.
    // Rest the model's stem / neck in the hook's lower curve.
    asset.model.setRotation(-90, 0, 0);
    asset.model.setScale(scale, scale, scale);
    asset.model.setPosition(
      anchor.x - point.x * scale,
      anchor.y - point.z * scale,
      anchor.z + point.y * scale,
    );
    asset.model.tag.dataset.instance = placement.name + "-" + index;
    world.add(asset.model);
    const item = {
      ...asset,
      state: "whole",
      station: "window",
      hookIndex: index,
    };
    kitchenObjects.mashableIngredients.push(item);
    if (placement.name === "banana") kitchenObjects.banana = item;
    else kitchenObjects.worms.push(item);
    hooks.push({ model: hook, anchor });
  });
  world.add(fixtures);
  kitchenObjects.windowHooks = { model: fixtures, hooks };
}

function createPantry() {
  const c = KITCHEN_COLORS;
  const p = KITCHEN_LAYOUT.pantry;
  const pantry = new AFrameP5.Container3D({ x: p.x, z: p.z });
  // Only the boards are solid: leave the middle opening reachable by a spoon.
  kitchenBox(pantry, 0, 1.25, -0.28, 1.8, 2.3, 0.08, c.darkSage, {
    solid: true,
  });
  kitchenBox(pantry, -0.86, 1.25, 0, 0.08, 2.3, 0.64, c.sage, { solid: true });
  kitchenBox(pantry, 0.86, 1.25, 0, 0.08, 2.3, 0.64, c.sage, { solid: true });

  for (const shelfY of [0.23, 0.92, 1.61, 2.35]) {
    kitchenBox(pantry, 0, shelfY, 0.015, 1.8, 0.1, 0.67, c.lightWood, {
      solid: true,
    });
  }
  for (const x of [-0.72, 0.72]) {
    for (const z of [-0.2, 0.23]) {
      kitchenBox(pantry, x, 0.09, z, 0.12, 0.18, 0.12, c.darkSage);
    }
  }

  const rows = [
    { y: 0.28, color: c.terracotta },
    { y: 1.66, color: c.blue },
  ];
  for (const row of rows) {
    const tray = createStorageTray(row.color);
    tray.setPosition(0, row.y, 0.035);
    pantry.addChild(tray);
  }
  world.add(pantry);
  kitchenObjects.pantry = { model: pantry };
  createPantryIngredients();
}

function createPantryIngredients() {
  const p = KITCHEN_LAYOUT.pantry;
  // Reuse the middle shelf after removing its tray. Each source is a separate
  // object so a future scoop can use its local scoopPoint without moving it.
  const shelfTop = 0.92 + 0.05;
  const yogurt = createIngredientAsset("yogurt");
  const powder = createIngredientAsset("powder");
  yogurt.model.setPosition(p.x - 0.39, shelfTop, p.z + 0.08);
  powder.model.setPosition(p.x + 0.39, shelfTop, p.z + 0.08);
  world.add(yogurt.model);
  world.add(powder.model);
  kitchenObjects.yogurt = {
    ...yogurt,
    ingredient: "yogurt",
    fixedContents: true,
  };
  kitchenObjects.powder = {
    ...powder,
    ingredient: "cricketPowder",
    fixedContents: true,
  };
  kitchenObjects.scoopSources = [kitchenObjects.yogurt, kitchenObjects.powder];
}

function createStorageTray(color) {
  const tray = new AFrameP5.Container3D({});
  kitchenBox(tray, 0, 0.025, 0, 1.5, 0.05, 0.5, color);
  kitchenBox(tray, 0, 0.125, 0.265, 1.56, 0.25, 0.03, color);
  kitchenBox(tray, 0, 0.125, -0.265, 1.56, 0.25, 0.03, color);
  kitchenBox(tray, -0.765, 0.125, 0, 0.03, 0.25, 0.5, color);
  kitchenBox(tray, 0.765, 0.125, 0, 0.03, 0.25, 0.5, color);
  return tray;
}

function createWorkbench() {
  const c = KITCHEN_COLORS;
  const b = KITCHEN_LAYOUT.bench;
  const bench = new AFrameP5.Container3D({ x: b.x, z: b.z });
  kitchenBox(bench, 0, b.top - 0.055, 0, b.width, 0.11, b.depth, c.lightWood, {
    solid: true,
  });
  kitchenBox(bench, 0, 0.74, 0, 3.38, 0.18, 0.77, c.sage);
  for (const x of [-1.55, 1.55]) {
    for (const z of [-0.31, 0.31]) {
      kitchenBox(bench, x, 0.37, z, 0.15, 0.74, 0.15, c.darkSage);
    }
  }
  kitchenBox(bench, 0, 0.24, 0, 3.2, 0.07, 0.65, c.sage);

  world.add(bench);
  kitchenObjects.bench = { model: bench, surfaceY: b.top };
}

function createWorkbenchObjects() {
  const c = KITCHEN_COLORS;
  const b = KITCHEN_LAYOUT.bench;
  const surfaceY = b.top;

  const board = new AFrameP5.Container3D({ x: -1.15, y: surfaceY, z: b.z });
  kitchenBox(board, 0, 0.025, 0, 0.86, 0.05, 0.6, c.wood);
  kitchenBox(board, 0, 0.053, 0, 0.78, 0.006, 0.52, c.lightWood);
  kitchenBox(board, 0.47, 0.025, 0, 0.13, 0.05, 0.18, c.wood);
  world.add(board);
  kitchenObjects.cuttingBoard = {
    model: board,
    workingPoint: { x: 0, y: 0.06, z: 0 },
  };

  const knife = new AFrameP5.Container3D({
    x: -1.32,
    y: surfaceY + 0.072,
    z: b.z + 0.13,
    rotationY: -15,
  });
  // Knife grip is at local origin; blade extends away along negative Z.
  kitchenBox(knife, 0, 0, 0, 0.055, 0.04, 0.2, c.darkSage);
  kitchenBox(knife, 0, 0.002, -0.235, 0.11, 0.012, 0.28, c.metal, {
    roughness: 0.3,
    metalness: 0.35,
  });
  kitchenBox(knife, 0, 0, -0.115, 0.08, 0.045, 0.025, c.cream);
  world.add(knife);
  kitchenObjects.knife = {
    model: knife,
    gripPoint: { x: 0, y: 0, z: 0 },
    workingPoint: { x: 0, y: 0, z: -0.24 },
  };

  addKitchenBowl(
    "prepBowl",
    -0.15,
    surfaceY,
    b.z - 0.06,
    0.21,
    0.14,
    c.terracotta,
  );
  addKitchenBowl("mixingBowl", 1.06, surfaceY, b.z - 0.08, 0.32, 0.21, c.cream);

  const spoon = new AFrameP5.Container3D({
    x: 0.31,
    y: surfaceY + 0.026,
    z: b.z + 0.12,
    rotationY: -12,
  });
  kitchenBox(spoon, 0, 0, 0, 0.036, 0.027, 0.28, c.wood);
  spoon.addChild(
    new AFrameP5.Sphere({
      x: 0,
      y: 0.003,
      z: -0.2,
      radius: 0.085,
      scaleX: 0.75,
      scaleY: 0.23,
      scaleZ: 1,
      ...kitchenMaterial(c.lightWood),
    }),
  );
  world.add(spoon);
  kitchenObjects.spoon = {
    model: spoon,
    gripPoint: { x: 0, y: 0, z: 0.03 },
    workingPoint: { x: 0, y: 0, z: -0.2 },
  };

  const cup = createHollowBowl(0.105, 0.18, c.sage);
  cup.setPosition(1.57, surfaceY, b.z + 0.15);
  cup.addChild(
    new AFrameP5.Torus({
      x: 0.145,
      y: 0.1,
      z: 0,
      radius: 0.065,
      radiusTubular: 0.017,
      rotationY: 0,
      ...kitchenMaterial(c.sage),
    }),
  );
  world.add(cup);
  kitchenObjects.cup = {
    model: cup,
    gripPoint: { x: 0.145, y: 0.1, z: 0 },
    workingPoint: { x: 0, y: 0.18, z: 0 },
  };
}

function addKitchenBowl(name, x, y, z, radius, height, color) {
  const bowl = createHollowBowl(radius, height, color);
  bowl.setPosition(x, y, z);
  world.add(bowl);
  kitchenObjects[name] = {
    model: bowl,
    radius,
    height,
    gripPoint: { x: radius, y: height * 0.65, z: 0 },
    workingPoint: { x: 0, y: height * 0.6, z: 0 },
  };
}

function createHollowBowl(radius, height, color) {
  const bowl = new AFrameP5.Container3D({});
  const thickness = 0.025;
  bowl.addChild(
    new AFrameP5.Cylinder({
      y: thickness / 2,
      radius,
      height: thickness,
      ...kitchenMaterial(color),
    }),
  );

  // A ring of tangent wall segments leaves the center visibly open.
  // This also provides a simple starting point for separate colliders later.
  const segments = 20;
  for (let i = 0; i < segments; i++) {
    const angle = (i * Math.PI * 2) / segments;
    kitchenBox(
      bowl,
      Math.cos(angle) * radius,
      height / 2,
      Math.sin(angle) * radius,
      2 * radius * Math.tan(Math.PI / segments) + 0.008,
      height,
      thickness,
      color,
      { rotationY: 90 - (angle * 180) / Math.PI },
    );
  }
  bowl.addChild(
    new AFrameP5.Torus({
      y: height,
      radius,
      radiusTubular: 0.015,
      rotationX: 90,
      ...kitchenMaterial(color),
    }),
  );
  return bowl;
}
