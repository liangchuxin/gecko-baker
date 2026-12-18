// Keyboard controls are for testing.
const kitchenParams = new URLSearchParams(location.search);
const desktopControls =
  kitchenParams.has("desktop") || kitchenParams.has("debug");
const viewLabels = {
  workbench: "Workbench",
  pantry: "Pantry",
  highShelf: "High shelf",
  windowIngredients: "Window",
  overview: "Kitchen",
};
const slotButtons = {
  grabLeft: "left-slot",
  grabBoth: "middle-slot",
  grabRight: "right-slot",
};
const tutorialPickups = {
  papaya: { view: "highShelf", reach: "grabRight" },
  banana: { view: "windowIngredients", reach: "grabLeft" },
  yogurt: { view: "pantry", reach: "grabLeft" },
};
const ui = (id) => document.getElementById(id);

const gestureLabels = {
  cycleView: "Next station",
  mix: "Mix & serve",
  discard: "Discard",
  grabLeft: "Reach left",
  grabBoth: "Reach middle",
  grabRight: "Reach right",
  chop: "Chop",
  mash: "Mash",
  scoop: "Scoop",
};

function showGesture(image, name) {
  if (image.dataset.gesture === name) return;
  image.dataset.gesture = name;
  image.alt = describeGesture(name);
  image.src = "assets/gestures/" + name + ".gif";
}

function setupGestureGuide() {
  for (const name in gestureLabels) {
    const tile = document.createElement("div");
    const image = document.createElement("img");
    showGesture(image, name);
    tile.append(image, gestureLabels[name]);
    ui("gesture-grid").appendChild(tile);
  }
}

function setupKitchenControls() {
  GESTURE_SETTINGS.showDebug = kitchenParams.has("debug");
  setupGestureGuide();
  ui("kitchen-ui").hidden = false;
  ui("tutorial-open").onclick = startTutorial;
  ui("tutorial-exit").onclick = startRound;
  ui("guide-toggle").onclick = function () {
    ui("guide").hidden = !ui("guide").hidden;
    this.setAttribute("aria-expanded", String(!ui("guide").hidden));
  };
  window.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && !ui("guide").hidden)
      ui("guide-toggle").click();
  });
  showWelcome();
  if (!desktopControls) return;

  ui("next-view").onclick = cycleView;
  for (const name in slotButtons) {
    ui(slotButtons[name]).onclick = () => handleGrab(name);
  }
  ui("discard").onclick = discardHeld;
  ui("prepare").onclick = function () {
    handlePrepGesture(
      heldPortion ? findIngredient(heldIngredient).action : "mix",
    );
  };

  const keys = {
    z: "left-slot",
    x: "middle-slot",
    c: "right-slot",
    enter: "prepare",
    t: "discard",
  };
  window.addEventListener("keydown", function (event) {
    if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
    if (event.target.matches("input, textarea, select, [contenteditable]"))
      return;
    if (event.key === "`")
      GESTURE_SETTINGS.showDebug = !GESTURE_SETTINGS.showDebug;
    if (event.key === "Enter" && event.target.matches("button:focus-visible"))
      return;
    if (!game.active) {
      if (event.key === "Enter" && ui("guide").hidden) {
        event.preventDefault();
        ui("round-start").click();
      }
      return;
    }
    const button = ui(keys[event.key.toLowerCase()]);
    if (button && !button.hidden) {
      event.preventDefault();
      button.click();
    }
  });
}

function closeGuide() {
  ui("guide").hidden = true;
  ui("guide-toggle").setAttribute("aria-expanded", "false");
}

function showRoundPlay() {
  closeGuide();
  const tutorial = game.phase === "tutorial";
  ui("round-panel").hidden = true;
  ui("points-layer").replaceChildren();
  ui("shift-clock").hidden = tutorial;
  ui("total-score").hidden = tutorial;
  ui("tickets").hidden = false;
  ui("tutorial-open").hidden = false;
  ui("tutorial-open").textContent = tutorial ? "Restart" : "Tutorial";
  ui("tutorial-exit").hidden = !tutorial;
  ui("tutorial-exit").textContent = pausedShift
    ? "Resume shift"
    : "Skip tutorial";
  refreshKitchenControls();
}

function showMenu(title, summary, primary, onPrimary, secondary, onSecondary) {
  closeGuide();
  ui("tickets").hidden = true;
  ui("shift-clock").hidden = true;
  ui("total-score").hidden = true;
  ui("points-layer").replaceChildren();
  ui("kitchen-actions").hidden = true;
  ui("gesture-hint").hidden = true;
  ui("station-name").hidden = true;
  ui("next-view").hidden = true;
  ui("tutorial-open").hidden = true;
  ui("tutorial-exit").hidden = true;
  ui("round-title").textContent = title;
  ui("round-summary").textContent = summary;
  ui("round-start").textContent = primary;
  ui("round-start").onclick = onPrimary;
  ui("round-other").textContent = secondary;
  ui("round-other").onclick = onSecondary;
  ui("round-panel").hidden = false;
}

function showWelcome() {
  let practiced = false;
  try {
    practiced =
      localStorage.getItem("stickyKitchen.tutorialComplete") === "yes";
  } catch {}
  const camera = kitchenParams.has("desktop")
    ? ""
    : " Allow camera access and keep both hands in view.";
  const summary = "Serve as many orders as you can in 3 minutes." + camera;
  if (practiced) {
    showMenu(
      "Gecko Baker",
      summary,
      "Start shift",
      startRound,
      "Replay tutorial",
      startTutorial,
    );
  } else {
    showMenu(
      "Gecko Baker",
      summary,
      "Start tutorial",
      startTutorial,
      "Skip tutorial",
      startRound,
    );
  }
}

function renderTutorialEnd() {
  const summary =
    "You’ve mastered the skills of a gecko chef. " +
    (pausedShift ? "Let’s get back to work!" : "Let’s start your shift!");
  showMenu(
    "Great job!",
    summary,
    pausedShift ? "Resume shift" : "Start shift",
    startRound,
    "Replay tutorial",
    startTutorial,
  );
}

function renderRoundEnd() {
  const summary =
    game.score +
    " pts · " +
    game.completed +
    " served · " +
    game.wrong +
    " wrong · " +
    game.expired +
    " expired";
  showMenu(
    "Time’s up!",
    summary,
    "Play again",
    startRound,
    "Replay tutorial",
    startTutorial,
  );
}

// Only new tickets play the entry animation.
function refreshTicket(result, closest) {
  const order = result.order;
  let ticket = ui("ticket-" + order.id);
  if (!ticket) {
    ticket = document.createElement("section");
    ticket.id = "ticket-" + order.id;
    ticket.className = "ticket";
    ticket.innerHTML =
      game.phase === "tutorial"
        ? "<header><span>Tutorial</span><strong></strong></header><ul></ul>"
        : "<header><span>Order #" +
          String(order.id).padStart(2, "0") +
          "</span><time></time></header><ul></ul>";
    ui("tickets").appendChild(ticket);
  }
  if (game.phase === "tutorial") {
    const total = result.items.length;
    ticket.querySelector("strong").textContent =
      total - result.missing.length + " / " + total;
  }
  ticket.classList.toggle("complete", result.correct);
  const list = ticket.querySelector("ul");
  list.replaceChildren();
  for (const item of result.items) {
    const row = document.createElement("li");
    const label = PREP_STATE[item.action] + " " + item.name;
    row.textContent = label[0].toUpperCase() + label.slice(1);
    if (item.ready) row.className = "ready";
    list.append(row);
  }
  // Show extras on the closest order.
  if (result === closest && result.extra.length) {
    const row = document.createElement("li");
    row.className = "extra";
    const index = result.extra[result.extra.length - 1];
    const key = bench.bowl[index].key;
    row.textContent = "Extra " + GRABBABLE_INGREDIENTS[key].label;
    if (result.extra.length > 1)
      row.textContent += " +" + (result.extra.length - 1);
    list.append(row);
  }
}

function displayTime(element, remaining) {
  const seconds = Math.max(0, Math.ceil(remaining / 1000));
  const text =
    Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
  if (element.textContent !== text) element.textContent = text;
  element.classList.toggle("urgent", seconds <= 15);
}

function updateRoundHUD(now) {
  if (game.phase !== "playing") return;
  displayTime(ui("shift-clock"), game.endsAt - now);
  for (const order of game.orders) {
    const ticket = ui("ticket-" + order.id);
    displayTime(ticket.querySelector("time"), order.expiresAt - now);
  }
  if (ui("points-layer").childElementCount) positionScorePopup();
}

// AFrameP5 supplies the bowl's world position. Project it through the active
// A-Frame camera so the number follows the bowl
function positionScorePopup() {
  const layer = ui("points-layer");
  const bowl = kitchenObjects.mixingBowl;
  const point = bowl.model.getWorldPosition();
  point.y += bowl.height + 0.16;
  point.project(world.scene.camera);
  // Let the animation finish off screen.
  const inView =
    currentView === "workbench" &&
    Math.abs(point.z) <= 1 &&
    Math.abs(point.x) <= 1;
  layer.style.visibility = inView ? "visible" : "hidden";
  layer.style.setProperty("--bowl-x", (point.x + 1) * 50 + "%");
  layer.style.top = (1 - point.y) * 50 + "%";
}

function showScorePopup(points) {
  const number = document.createElement("strong");
  number.className = points > 0 ? "points gain" : "points loss";
  number.textContent = points > 0 ? "+" + points : "−" + Math.abs(points);
  number.onanimationend = () => number.remove();
  ui("points-layer").appendChild(number);
  positionScorePopup();
}

// Hints follow the player's progress.
function nextGesture(result) {
  if (heldPortion) {
    const ingredient = findIngredient(heldIngredient);
    const needed = result.missing.some((item) => item.name === ingredient.name);
    if (!needed) return ["Extra " + ingredient.name, "discard"];
    if (currentView !== "workbench")
      return ["Return to the workbench", "cycleView"];
    if (heldPortion.state !== "raw")
      return ["Add to the mixing bowl", "grabRight"];
    const action = ingredient.action;
    if (
      (action === "chop" && bench.board) ||
      (action === "mash" && bench.prep)
    ) {
      return ["Station full", "discard"];
    }
    return [
      action === "scoop"
        ? "Add yogurt to the bowl"
        : "Prepare the " + ingredient.name,
      action,
    ];
  }
  if (result.correct || result.extra.length || bench.board || bench.prep) {
    if (currentView !== "workbench")
      return ["Return to the workbench", "cycleView"];
    if (result.correct) return ["Mix & serve", "mix"];
    if (result.extra.length) return ["Take out an extra", "grabRight"];
    if (bench.board) return ["Take the slices", "grabLeft"];
    return ["Take the mash", "grabBoth"];
  }
  const name = result.missing[0].name;
  const pickup = tutorialPickups[name];
  if (currentView !== pickup.view)
    return ["Find " + name + " · " + viewLabels[pickup.view], "cycleView"];
  return ["Take " + name, pickup.reach];
}

function refreshKitchenControls() {
  if (!game.active) return;
  for (const ticket of Array.from(ui("tickets").children)) {
    if (!game.orders.some((order) => ticket.id === "ticket-" + order.id))
      ticket.remove();
  }
  const matches = game.orders.map(matchOrder);
  const closest = closestOrder(matches);
  for (const result of matches) refreshTicket(result, closest);
  ui("score").textContent = game.score;
  updateRoundHUD(millis());
  const hint = ui("gesture-hint");
  hint.hidden = game.phase !== "tutorial";
  if (!hint.hidden) {
    const [goal, name] = nextGesture(closest);
    hint.querySelector("strong").textContent = gestureLabels[name];
    hint.querySelector(".hint-label span").textContent =
      goal.toLowerCase() === gestureLabels[name].toLowerCase() ? "" : goal;
    showGesture(hint.querySelector("img"), name);
  }
  if (!desktopControls) {
    ui("station-name").hidden = false;
    ui("station-name").textContent = viewLabels[currentView];
    return;
  }
  ui("next-view").hidden = false;
  ui("next-view").querySelector("span").textContent = viewLabels[currentView];
  const atBench = currentView === "workbench";
  const station = GRAB_STATIONS[currentView];
  for (const name in slotButtons) {
    const button = ui(slotButtons[name]);
    const key = station && station[name];
    button.hidden = !atBench && !key;
    if (button.hidden) continue;
    const slot = STATION_SLOTS[name];
    const label = atBench
      ? STATION_NAMES[slot]
      : GRABBABLE_INGREDIENTS[key].label;
    button.querySelector("span").textContent = label;
    if (!atBench) button.title = label;
    else if (slot === "bowl")
      button.title = bench.bowl.map(portionLabel).join(", ") || "Empty";
    else button.title = bench[slot] ? portionLabel(bench[slot]) : "Empty";
  }
  const prep = ui("prepare");
  prep.hidden = !atBench || (!!heldPortion && heldPortion.state !== "raw");
  prep.disabled = !heldPortion && !bench.bowl.length;
  prep.querySelector("span").textContent = heldPortion
    ? findIngredient(heldIngredient).action
    : "Mix & serve";
  ui("discard").hidden = !heldPortion;
  ui("kitchen-actions").hidden = !atBench && !station && !heldPortion;
}
