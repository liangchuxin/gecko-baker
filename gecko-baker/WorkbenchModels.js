// AFrameP5 uses metres and degrees.
let workbenchModels;

function setupWorkbenchModels() {
  const fixtures = kitchenObjects;
  const board = mount(fixtures.cuttingBoard.model, fixtures.cuttingBoard.workingPoint);
  const prep = mount(fixtures.prepBowl.model);
  const bowl = mount(fixtures.mixingBowl.model);
  const left = mount(leftPaw.gripPoint);
  const right = mount(rightPaw.gripPoint);
  const spoonful = mount(fixtures.spoon.model);

  function mount(parent, options = {}) {
    const group = new AFrameP5.Container3D(options);
    parent.addChild(group);
    return group;
  }

  function empty(group) {
    for (const child of group.getChildren()) group.removeChild(child);
  }

  function addFood(parent, name, size, x, y, z) {
    const food = createIngredientAsset(name).model;
    food.setScale(size, size, size);
    food.setPosition(x, y, z);
    parent.addChild(food);
    return food;
  }

  // Stack three slices in a paw or bowl.
  function serving(parent, portion, size, x, y, z) {
    const name = portion.key + "-" + portion.state;
    if (portion.state !== "chopped") return addFood(parent, name, size, x, y, z);
    const stack = mount(parent, { x, y, z });
    stack.setScale(size, size, size);
    for (let i = 0; i < 3; i++) {
      const offset = i - 1;
      let radius = 0.56;
      if (portion.key === "carrot") radius *= 1 - i * 0.065;
      const slice = addFood(stack, name, radius, offset * 0.33, radius * 0.77, Math.sin(i * 2) * 0.13);
      slice.setRotation(38, 0, -16);
    }
    return stack;
  }

  function disc(parent, radius, height, y, hex) {
    const tint = color(hex);
    parent.addChild(new AFrameP5.Cylinder({
      radius, height, y, red: red(tint), green: green(tint), blue: blue(tint),
      roughness: 0.78
    }));
  }

  function fill(container, portions, fixture, stirring = false) {
    empty(container);
    if (!portions.length) return;
    const radius = fixture.radius - 0.025;
    const top = fixture.height - 0.024;
    const last = portions[portions.length - 1];
    const base = ingredientModelCatalog[last.key + "-" + last.state];
    disc(container, radius, top - 0.025, (top + 0.025) / 2, base.metadata.color);

    // Stir each slice separately.
    const pieces = [];
    for (const portion of portions) {
      pieces.push(portion);
      if (stirring && portion.state === "chopped") pieces.push(portion, portion);
    }
    const n = pieces.length;
    const ring = stirring && n > 7 ? radius * 0.45 : radius * 0.56;
    let size = radius * (stirring ? 0.30 : 0.44);
    if (n === 1 && !stirring) size = radius * 0.84;
    if (n > 1) size = Math.min(size, ring * Math.sin(Math.PI / n));
    const toppings = [];
    for (let i = 0; i < n; i++) {
      const a = i * Math.PI * 2 / n + (stirring ? Math.PI / n : 0);
      const x = ring * Math.sin(a);
      const z = n === 1 && !stirring ? 0 : ring * Math.cos(a);
      const portion = pieces[i];
      if (stirring) {
        const slice = portion.state === "chopped";
        const r = slice ? size * 0.9 : size;
        const model = addFood(container, portion.key + "-" + portion.state, r, x, top + (slice ? r * 0.23 : 0), z);
        toppings.push({ model, radius: r, state: portion.state });
      } else {
        serving(container, portion, size, x, top, z);
      }
    }
    return toppings;
  }

  function showHand(portion) {
    empty(left);
    empty(right);
    if (!portion) return;
    if (portion.state === "raw") {
      if (portion.key === "powder" || portion.key === "yogurt") {
        const paw = portion.key === "powder" ? right : left;
        addFood(paw, portion.key, 0.44, 0, -0.02, -0.1).setRotation(57, 0, 0);
      }
    } else if (portion.state === "chopped") {
      const slices = serving(left, portion, 0.113, 0.064, 0.083, -0.013);
      slices.setRotation(66.5, 0, 0);
    } else {
      const tray = mount(left, { x: 0.035, y: 0.016, z: -0.092, rotationX: 65 });
      disc(tray, 0.114, 0.016, 0, "#6c947f");
      disc(tray, 0.106, 0.007, 0.009, "#fff2d2");
      serving(tray, portion, 0.093, 0, 0.014, 0);
    }
  }

  const durations = { chop: 1120, mash: 800, scoop: 660, mix: 1040, take: 240, place: 270, discard: 300 };
  let animation = null;
  let shownHand = null;

  function resetTools() {
    for (const tool of [fixtures.knife, fixtures.spoon]) {
      const home = tool.home;
      tool.model.setPosition(home.x, home.y, home.z);
      tool.model.setRotation(0, home.rotationY, 0);
    }
    empty(spoonful);
    bowl.setScale(1, 1, 1);
    board.setY(fixtures.cuttingBoard.workingPoint.y);
    for (const group of [prep, bowl, left, right]) group.setY(0);
    if (animation && animation.mix) animation.mix.clear();
    animation = null;
  }

  function showBoard(t = 1) {
    empty(board);
    const food = bench.board;
    if (!food) return;
    // Reuse the same cut when the food returns.
    if (!food.cut) food.cut = new BoardChop(food.key, durations.chop);
    const cut = food.cut;
    for (const slice of cut.slices) {
      addFood(board, food.key + "-chopped", slice.size, 0, 0, 0);
    }
    cut.show(board.getChildren(), t);
    return cut;
  }

  function start(action, portion) {
    resetTools();
    shownHand = heldPortion;
    showHand(heldPortion);
    if (durations[action]) animation = { action, portion, elapsed: 0 };

    // Show raw food until the tool lands.
    if (action === "chop") {
      empty(board);
      addFood(board, portion.key, 0.91, 0, 0, 0).setRotation(0, 90, 0);
    } else showBoard();
    if (action === "mash") {
      empty(prep);
      addFood(prep, portion.key, 0.52, 0, 0.055, 0).setRotation(0, 90, 0);
    } else fill(prep, bench.prep ? [bench.prep] : [], fixtures.prepBowl);

    if (action === "mix") {
      const pieces = fill(bowl, portion, fixtures.mixingBowl, true);
      try {
        animation.mix = new BowlMix(pieces, fixtures.mixingBowl.radius - 0.035);
      } catch (error) {
        console.error("Could not start the mixer", error);
        resetTools();
        fill(bowl, bench.bowl, fixtures.mixingBowl);
        return false;
      }
    } else if (action === "scoop") {
      fill(bowl, bench.bowl.slice(0, -1), fixtures.mixingBowl);
      serving(spoonful, portion, 0.063, 0, 0.018, 0);
    } else fill(bowl, bench.bowl, fixtures.mixingBowl);

    if (action === "discard") {
      if (portion.state !== "raw") showHand(portion);
      else {
        const paw = portionSide(portion) === "left" ? left : right;
        addFood(paw, portion.key, 0.42, 0, 0, 0).setRotation(-90, 0, 0);
      }
    }
    update(0);
    return true;
  }

  function update(dt) {
    if (heldPortion !== shownHand) {
      if (animation && animation.action === "discard") resetTools();
      shownHand = heldPortion;
      showHand(heldPortion);
    }
    if (!animation) return;
    const { action, portion } = animation;
    animation.elapsed += dt;
    const t = Math.min(1, animation.elapsed / durations[action]);
    const progress = constrain((t - 0.22) / 0.56, 0, 1);

    // Apply contact even if a frame skips to the end.
    if (action === "chop" && t >= BoardChop.firstHit) {
      if (!animation.cut) animation.cut = showBoard(t);
      else animation.cut.show(board.getChildren(), t);
    }
    if (!animation.converted && progress >= (action === "scoop" ? 0.45 : 0.25)) {
      animation.converted = true;
      if (action === "mash") fill(prep, [bench.prep], fixtures.prepBowl);
      if (action === "scoop") {
        empty(spoonful);
        fill(bowl, bench.bowl, fixtures.mixingBowl);
      }
    }
    if (t >= 1) {
      if (action === "mix") empty(bowl);
      if (action === "discard") showHand(heldPortion);
      resetTools();
      return;
    }
    if (action === "discard") {
      left.setY(-0.8 * t * t);
      right.setY(-0.8 * t * t);
      return;
    }
    if (action === "take") {
      left.setY(-0.12 * (1 - t) ** 2);
      return;
    }
    if (action === "place") {
      let station = bowl;
      if (bench.board === portion) station = board;
      else if (bench.prep === portion) station = prep;
      const floor = station === board ? fixtures.cuttingBoard.workingPoint.y : 0;
      station.setY(floor + 0.07 * (1 - t) ** 2);
      return;
    }

    // Approach, work, return.
    const reach = Math.min(1, t / 0.22, (1 - t) / 0.22);
    const lift = (1 + Math.cos(progress * Math.PI * 4)) / 2;
    const chopping = action === "chop";
    const tool = chopping ? fixtures.knife : fixtures.spoon;
    let fixture = fixtures.mixingBowl;
    if (chopping) fixture = fixtures.cuttingBoard;
    else if (action === "mash") fixture = fixtures.prepBowl;
    const target = fixture.model.getPosition();
    const home = tool.home;
    if (chopping) {
      target.x += 0.19 * progress - 0.06;
      target.y += 0.116 + 0.22 * lift;
      tool.model.setRotation(0, 0, 90 * reach);
    } else {
      const tilt = action === "scoop" ? 180 * progress * reach : 0;
      tool.model.setRotation(-60 * reach, home.rotationY * (1 - reach), tilt);
      target.y += fixture.height + 0.03;
      if (action === "mash") target.y += 0.15 * lift - 0.052;
      if (action === "scoop") target.y += 0.106;
      if (action === "mix") {
        const tip = animation.mix.advance(progress, durations.mix * 0.56);
        target.x += tip.x;
        target.z += tip.z;
        const size = constrain((0.94 - t) / 0.16, 0.001, 1);
        bowl.setScale(size, size, size);
      }
    }
    tool.model.setPosition(
      lerp(home.x, target.x, reach),
      lerp(home.y, target.y, reach) + 0.16 * Math.sin(Math.PI * reach),
      lerp(home.z, target.z, reach)
    );
  }

  workbenchModels = { start, update, durations };
  start("reset");
}

function animateWorkbench(action, portion) {
  if (workbenchModels) return workbenchModels.start(action, portion);
}

function updateWorkbenchModels(dt) {
  if (workbenchModels) workbenchModels.update(dt);
}
