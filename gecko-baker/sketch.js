let world;
let ingredients = [];
let leftPaw;
let rightPaw;
let pawsVisible = true;
let currentView = "workbench";
let playPreviewFrame = null;
let pausedShift = null;

async function setup() {
  noCanvas();
  const preview = kitchenParams.get("workbench") === "preview";
  if (typeof Matter === "undefined") await loadKitchenScript("Matter.js?retry=1");
  if (preview) await loadKitchenScript("WorkbenchPreview.js?v=4");
  else if (!kitchenParams.has("desktop")) startHandTracking();
  await prepareIngredientAssets();
  world = new AFrameP5.World("VRScene");
  world.setFlying(false);
  world.enableWASD(!preview && desktopControls);
  world.setWASDAcceleration(preview ? 0 : 12);
  world.setClickOnRelease(true);
  world.setControllerModels(false);
  world.setControllerPointer({ visible: false });
  createKitchenLighting();

  createKitchen();

  leftPaw = new Paw("left");
  rightPaw = new Paw("right");

  setupWorkbenchModels();
  for (const info of Object.values(GRABBABLE_INGREDIENTS)) {
    ingredients.push(new Ingredient(info.label));
  }
  if (preview) {
    playPreviewFrame = setupWorkbenchPreview();
    return;
  }
  game.prepare();
  setupLayoutControls();
  if (desktopControls) setupPawPoseControls();
  setupKitchenControls();
  createPlayerMessage();
  updateHeldDebug();

  // onGesture calls (from Gestures.js) define what to run when a gesture is detected
  onGesture("cycleView", cycleView);
  onGesture("discard", discardHeld);
  for (const name of GRAB_GESTURES) {
    onGesture(name, function () {
      handleGrab(name);
    });
  }
  for (const action of PREP_GESTURES) {
    onGesture(action, function () {
      handlePrepGesture(action);
    });
  }
  updateGestureAvailability(currentView);
}

// Save the shift only when entering practice from a live game.
function startTutorial() {
  if (game.phase === "playing") {
    const now = millis();
    if (!updateRound(now)) return;
    pausedShift = {
      pausedAt: now, orders: game.orders, view: currentView,
      held: heldPortion, board: bench.board, prep: bench.prep, bowl: bench.bowl
    };
  }
  game.startTutorial();
  openKitchen();
}

function startRound() {
  if (game.phase === "playing") return;
  const saved = pausedShift;
  pausedShift = null;
  if (saved) game.resume(saved.orders, millis() - saved.pausedAt);
  else game.start(millis());
  openKitchen(saved);
}

function openKitchen(saved) {
  if (!saved) saved = { board: null, prep: null, bowl: [], held: null, view: "workbench" };
  clearTimeout(playerAlertTimer);
  playerAlertText = "";
  releasePortion();
  bench.board = saved.board;
  bench.prep = saved.prep;
  bench.bowl = saved.bowl;
  if (pawPreviewModels.size) showPawIngredientPreview(null);
  leftPaw.releaseIngredient();
  rightPaw.releaseIngredient();
  pawsVisible = true;
  updatePawVisibility();
  if (saved.held) holdPortion(saved.held);
  animateWorkbench("reset");
  resetGrabOnViewChange();
  setGestureDebugLine("prep", "-");
  setGestureDebugLine("grab", "-");
  setKitchenView(saved.view);
  setPlayerStatus(heldPortion ? portionLabel(heldPortion) + " held" : "");
  showRoundPlay();
}

function completeTutorial() {
  game.phase = "tutorialComplete";
  clearTimeout(playerAlertTimer);
  playerMessageEl.style.display = "none";
  // Keyboard tests don't count as completing the lesson.
  if (!desktopControls) {
    try { localStorage.setItem("stickyKitchen.tutorialComplete", "yes"); } catch {}
  }
  renderTutorialEnd();
}

// Check deadlines between frames too.
function updateRound(now = millis()) {
  if (game.phase === "tutorial") return true;
  if (game.phase !== "playing") return false;
  const expiredBefore = game.expired;
  game.update(now);
  if (game.phase === "over") {
    clearTimeout(playerAlertTimer);
    playerMessageEl.style.display = "none";
    renderRoundEnd();
    return false;
  }
  const expired = game.expired - expiredBefore;
  if (expired) {
    showPlayerMessage(expired === 1 ? "Order expired · New ticket in!" : "Both orders expired · New tickets in!");
  }
  updateRoundHUD(now);
  return true;
}

function updateGestureAvailability(view) {
  const station = GRAB_STATIONS[view];
  for (const name of GRAB_GESTURES) {
    setGestureEnabled(name, view === "workbench" || Boolean(station && station[name]));
  }
  for (const action of PREP_GESTURES) {
    setGestureEnabled(action, view === "workbench");
  }
}

// Player-facing text at the bottom of the screen: a status line that stays
// until changed (e.g. "yogurt held") and a short-lived alert line.
let playerMessageEl;
let playerStatusText = "";
let playerAlertText = "";
let playerAlertTimer = null;

function createPlayerMessage() {
  playerMessageEl = document.createElement("div");
  playerMessageEl.id = "player-message";
  playerMessageEl.setAttribute("role", "status");
  document.body.appendChild(playerMessageEl);
}

function setPlayerStatus(text) {
  playerStatusText = text;
  renderPlayerMessage();
}

function showPlayerMessage(text, durationMs = 2500) {
  playerAlertText = text;
  renderPlayerMessage();
  clearTimeout(playerAlertTimer);
  playerAlertTimer = setTimeout(function () {
    playerAlertText = "";
    renderPlayerMessage();
  }, durationMs);
}

function renderPlayerMessage() {
  if (!playerMessageEl) return;
  refreshKitchenControls();
  const showStatus = game.phase === "tutorial" || desktopControls;
  const lines = [playerAlertText, showStatus && playerStatusText].filter(Boolean);
  playerMessageEl.textContent = lines.join("\n");
  playerMessageEl.style.display = lines.length > 0 ? "block" : "none";
}

function startHandTracking() {
  setupHandPose(updateGestures).catch(function (error) {
    console.warn("Hand tracking unavailable:", error);
    setGestureDebugLine("error", "hand tracking failed, see console");
  });
}

function draw() {
  if (!leftPaw || !rightPaw) return;
  leftPaw.update(deltaTime);
  rightPaw.update(deltaTime);
  if (playPreviewFrame) return playPreviewFrame(deltaTime);
  updateRound();
  updateGestureDebug();
  updateWorkbenchModels(deltaTime);
}

function createKitchenLighting() {
  world.setBackground(239, 233, 218);
  world.add(
    new AFrameP5.Light({ type: "ambient", color: "#fff6e5", intensity: 0.65 }),
  );
  world.add(
    new AFrameP5.Light({
      type: "directional",
      x: -2,
      y: 5,
      z: 2,
      color: "#fff8e9",
      intensity: 0.8,
    }),
  );
}

function setupLayoutControls() {
  // Preview keys: 1 bench, 2 pantry, 3 room, 4 high shelf, 5 window, N next view,
  // R reset, H paws, V VR.
  const camera = world.camera.cameraEl;
  const start = function () {
    setKitchenView(currentView);
  };
  if (camera.hasLoaded) start();
  else camera.addEventListener("loaded", start, { once: true });

  window.addEventListener("keydown", function (event) {
    if (!desktopControls || !game.active) return;
    if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
    if (event.target.matches("input, textarea, select, [contenteditable]"))
      return;
    const shortcuts = {
      1: "workbench",
      2: "pantry",
      3: "overview",
      4: "highShelf",
      5: "windowIngredients",
    };
    if (shortcuts[event.key]) setKitchenView(shortcuts[event.key]);
    if (event.key.toLowerCase() === "n") cycleView();
    if (event.key.toLowerCase() === "r") setKitchenView("workbench");
    if (event.key.toLowerCase() === "h") {
      pawsVisible = !pawsVisible;
      updatePawVisibility();
    }
    if (event.key.toLowerCase() === "v") {
      const action = world.scene.is("vr-mode")
        ? world.scene.exitVR()
        : world.scene.enterVR();
      if (action && action.catch)
        action.catch(function (error) {
          console.warn("VR unavailable:", error);
        });
    }
  });
  world.scene.addEventListener("enter-vr", function () {
    // A desktop fullscreen preview is not a tracked-headset session.
    if (!world.scene.xrSession) return;
    // In local-floor XR, the headset supplies eye height above the floor.
    const rig = world.camera.holder;
    const position = rig.getAttribute("position");
    rig.setAttribute("rotation", "0 0 0");
    rig.setAttribute("position", { x: position.x, y: 0, z: position.z });
    leftPaw.mount(true);
    rightPaw.mount(true);
  });
  world.scene.addEventListener("exit-vr", function () {
    leftPaw.mount(false);
    rightPaw.mount(false);
    updatePawVisibility();
    setKitchenView(currentView);
  });
  window.addEventListener("resize", function () {
    setKitchenView(currentView);
  });
}

function setKitchenView(name, preset = KITCHEN_LAYOUT.views[name]) {
  if (!preset || world.scene.is("vr-mode")) return;
  const arrivingAtWorkbench = name === "workbench" && currentView !== "workbench";
  if (currentView !== name) resetGrabOnViewChange();
  currentView = name;
  setGestureDebugLine("view", name);
  updateGestureAvailability(name);
  if (arrivingAtWorkbench) checkArrivalAtWorkbench();
  if (playerMessageEl) refreshKitchenControls();
  // Back up in a narrow preview so both ends of the workbench remain visible.
  const narrow = window.innerWidth < window.innerHeight;
  const view = narrow && preset.narrow ? preset.narrow : preset;
  const dx = view.target.x - view.x;
  const dy = view.target.y - view.y;
  const dz = view.target.z - view.z;
  const pitch = Math.atan2(dy, Math.hypot(dx, dz));
  const yaw = Math.atan2(-dx, -dz);

  // Reset the camera angle at each station.
  const camera = world.camera.cameraEl;
  camera.setAttribute("camera", "fov", preset.fov || (narrow ? (name === "overview" ? 110 : 94) : 80));
  const look = camera.getAttribute("rotation");
  if (!desktopControls || (look && (look.x || look.y || look.z))) {
    camera.removeAttribute("look-controls");
    camera.setAttribute("rotation", "0 0 0");
    if (desktopControls) camera.setAttribute("look-controls", "");
  }
  world.camera.holder.setAttribute("rotation", { x: degrees(pitch), y: degrees(yaw), z: 0 });
  world.setUserPosition(view.x, view.y, view.z);
}

// Go to next view in KITCHEN_LAYOUT.viewOrder, wrapping at the end
// From a view outside the list (the overview), this goes to the first view.
function cycleView() {
  if (!updateRound()) return;
  const order = KITCHEN_LAYOUT.viewOrder; //order can be modified in kitchen.js
  const index = order.indexOf(currentView);
  setKitchenView(order[(index + 1) % order.length]);
}

function updatePawVisibility() {
  for (const paw of [leftPaw, rightPaw]) {
    if (pawsVisible) paw.myPaw.show();
    else paw.myPaw.hide();
  }
}

class Ingredient {
  constructor(name) {
    this.name = name;
    this.heldBy = "none";
    if (["carrot", "cucumber", "papaya"].includes(name)) this.action = "chop";
    else if (["worm", "banana"].includes(name)) this.action = "mash";
    else if (["yogurt", "cricket powder"].includes(name)) this.action = "scoop";
  }
}
