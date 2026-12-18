// Both orders share the workbench.
const bench = { board: null, prep: null, bowl: [] };
const PREP_GESTURES = ["chop", "mash", "scoop", "mix"];
const PREP_STATE = { chop: "chopped", mash: "mashed", scoop: "scooped" };
const PREP_SLOT = { chop: "board", mash: "prep", scoop: "bowl" };
const STATION_NAMES = {
  board: "Cutting board",
  prep: "Prep bowl",
  bowl: "Mixing bowl",
};
const STATION_SLOTS = {
  grabLeft: "board",
  grabBoth: "prep",
  grabRight: "bowl",
};

function stationFull(slot) {
  if (slot === "bowl" || !bench[slot]) return false;
  showPlayerMessage(
    STATION_NAMES[slot] +
      " is full! Take out the " +
      portionLabel(bench[slot]) +
      " first.",
  );
  return true;
}

function handlePrepGesture(action) {
  if (currentView !== "workbench") return;
  if (action === "mix") {
    submitBowl();
    return;
  }
  if (!updateRound()) return;
  if (!heldPortion) {
    showPlayerMessage("Pick up an ingredient first.");
    return;
  }
  if (heldPortion.state !== "raw") {
    showPlayerMessage("Already prepared. Put it in the mixing bowl.");
    return;
  }
  const ingredient = findIngredient(heldIngredient);
  if (!ingredient || !PREP_STATE[action]) return;
  if (ingredient.action !== action) {
    showPlayerMessage(
      "Use " + ingredient.action + " for " + ingredient.name + ".",
    );
    return;
  }

  const slot = PREP_SLOT[action];
  if (stationFull(slot)) return;
  const portion = releasePortion();
  portion.state = PREP_STATE[action];
  placePortion(slot, portion, action);
}

function placePortion(slot, portion, action) {
  if (slot === "bowl") bench.bowl.push(portion);
  else bench[slot] = portion;
  animateWorkbench(action, portion);
  setGestureDebugLine(
    "prep",
    portionLabel(portion) + " in " + STATION_NAMES[slot],
  );
  let message = "";
  if (game.phase === "tutorial")
    message = STATION_NAMES[slot] + " · " + portionLabel(portion);
  if (slot === "bowl") {
    const result = closestOrder();
    if (result.extra.length) message = "Extra ingredient in the mixing bowl!";
    else if (result.correct)
      message = game.phase === "tutorial" ? "Tropical bowl ready!" : "";
  }
  showPlayerMessage(message);
}

function useStation(gesture) {
  const slot = STATION_SLOTS[gesture];
  if (!slot) return;
  if (heldPortion) {
    if (stationFull(slot)) return;
    if (heldPortion.state === "raw") {
      showPlayerMessage(
        "Use " +
          findIngredient(heldIngredient).action +
          " to prepare it first.",
      );
      return;
    }
    if (
      (slot === "board" && heldPortion.state !== "chopped") ||
      (slot === "prep" && heldPortion.state !== "mashed")
    ) {
      showPlayerMessage("Use its original station or the mixing bowl.");
      return;
    }
    placePortion(slot, releasePortion(), "place");
    return;
  }

  let portion;
  if (slot === "bowl") {
    // Remove the most recent mistake first
    const extra = closestOrder().extra;
    const index = extra.length
      ? extra[extra.length - 1]
      : bench.bowl.length - 1;
    if (index >= 0) portion = bench.bowl.splice(index, 1)[0];
  } else {
    portion = bench[slot];
    bench[slot] = null;
  }
  if (!portion) {
    showPlayerMessage(STATION_NAMES[slot] + " is empty.");
    return;
  }
  holdPortion(portion);
  animateWorkbench("take", portion);
  showPlayerMessage("");
}

// Each portion counts once.
function matchOrder(order) {
  const recipe = order.recipe;
  const items = [];
  for (const action in recipe) {
    for (const name of recipe[action]) {
      items.push({ name, action, ready: false });
    }
  }
  const extra = [];
  for (let i = 0; i < bench.bowl.length; i++) {
    const portion = bench.bowl[i];
    const name = GRABBABLE_INGREDIENTS[portion.key].label;
    let matched = false;
    for (const item of items) {
      if (item.ready || item.name !== name) continue;
      if (PREP_STATE[item.action] !== portion.state) continue;
      item.ready = true;
      matched = true;
      break;
    }
    if (!matched) extra.push(i);
  }
  const missing = items.filter((item) => !item.ready);
  return {
    order,
    items,
    extra,
    missing,
    correct: !extra.length && !missing.length,
  };
}

// Prefer fewer extras, then fewer missing items, then the older order.
function closestOrder(matches = game.orders.map(matchOrder)) {
  const [first, second] = matches;
  if (!second) return first; // Only one dish in the tutorial.
  if (second.extra.length < first.extra.length) return second;
  if (
    second.extra.length === first.extra.length &&
    second.missing.length < first.missing.length
  )
    return second;
  return first;
}

function submitBowl() {
  // Judge at the instant Mix starts
  const now = millis();
  if (currentView !== "workbench" || !updateRound(now)) return;
  if (heldPortion) {
    showPlayerMessage("Free your paws before mixing.");
    return;
  }
  if (bench.bowl.length === 0) {
    showPlayerMessage("Add ingredients to the mixing bowl first.");
    return;
  }
  const result = closestOrder();
  if (game.phase === "tutorial" && !result.correct) {
    showPlayerMessage(
      result.extra.length
        ? "Remove the extra ingredient first."
        : "The bowl still needs ingredients.",
    );
    return;
  }
  const contents = bench.bowl.slice();
  if (animateWorkbench("mix", contents) === false) {
    showPlayerMessage(
      "The mixer couldn't start. Your ingredients are still in the bowl.",
    );
    return;
  }
  bench.bowl.length = 0;
  if (game.phase === "tutorial") {
    completeTutorial();
    return;
  }
  const points = game.serve(result, now);
  showScorePopup(points);
  if (result.correct) {
    showPlayerMessage("Order #" + result.order.id + " served!");
  } else {
    const problems = [];
    if (result.extra.length)
      problems.push(
        "extra " +
          result.extra
            .map((i) => GRABBABLE_INGREDIENTS[contents[i].key].label)
            .join(", "),
      );
    if (result.missing.length)
      problems.push(
        "missing " + result.missing.map((item) => item.name).join(", "),
      );
    showPlayerMessage("No match · " + problems.join(" · "), 3600);
  }
}

function checkArrivalAtWorkbench() {
  if (!heldPortion || !game.active) return;
  const ingredient = findIngredient(heldIngredient);
  let needed = false;
  for (const order of game.orders) {
    const foods = order.recipe[ingredient.action];
    if (foods && foods.includes(ingredient.name)) needed = true;
  }
  if (!needed) {
    const message =
      game.phase === "tutorial"
        ? "This recipe doesn’t need "
        : "Neither order needs ";
    showPlayerMessage(message + ingredient.name + ".");
  } else if (game.phase === "tutorial" && heldPortion.state === "raw") {
    showPlayerMessage(
      "Ready to " + ingredient.action + " " + ingredient.name + ".",
    );
  }
}
