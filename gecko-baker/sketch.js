let world;
let ingredients = [];
let leftPaw;
let rightPaw;
let mess = 0;
let pawsVisible = true;
let currentView = "workbench";

// 0 = collecting ingredients, 1 = mixing, 2 = finished.
let recipeStep = 0;

let recipe = {chop: ["carrot"], mash: ["worm"], scoop: ["yogurt"]}; //dummy recipe
//ingredient put into preparedIngredients when finished preparing it
let preparedIngredients = [];
let completedRecipes = 0;
let recipePanelEl = null;
const recipePanelLines = {};

async function setup() {
  noCanvas();
  // kitchen loads while the hand model and camera start up
  startHandTracking();
  await prepareIngredientAssets();
  world = new AFrameP5.World("VRScene");
  world.setFlying(false);
  world.setWASDAcceleration(12);
  world.setClickOnRelease(true);
  world.setControllerModels(false);
  world.setControllerPointer({ visible: false });
  createKitchenLighting();

  createKitchen();

  leftPaw = new Paw("left");
  rightPaw = new Paw("right");

  // Preview navigation; ingredient interactions will use the shared model anchors.
  setupLayoutControls();
  setupPawPoseControls();

  // creating ingredient objects
  for (const info of Object.values(GRABBABLE_INGREDIENTS)) {
    ingredients.push(new Ingredient(info.label));
  }
  createPlayerMessage();
  updateHeldDebug();

  // onGesture calls (from Gestures.js) define what to run when a gesture is detected
  onGesture("cycleView", cycleView);
  for (const name of GRAB_GESTURES) {
    onGesture(name, function () {
      handleGrab(name);
    });
  }
  //PREP_GESTURES defined in Preparing.js, include chop, mash, and scoop
  for (const action of PREP_GESTURES) {
    onGesture(action, function () {
      handlePrepGesture(action); //also defined in Preparing.js, calls Ingredient chop(), mash(), and scoop()
    });
  }
  updateGestureAvailability(currentView);

  new_recipe();
}

// Some gestures shouldn't do anything if you're at the wrong location. 
// chop, mash and scoop only at workbench. grab only at ingredient locations like pantry
function updateGestureAvailability(view) {
  for (const name of GRAB_GESTURES) {
    setGestureEnabled(name, Boolean(GRAB_STATIONS[view]));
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
  Object.assign(playerMessageEl.style, {
    position: "fixed",
    left: "50%",
    bottom: "24px",
    transform: "translateX(-50%)",
    padding: "10px 16px",
    font: "bold 18px/1.4 sans-serif",
    color: "#fff",
    textAlign: "center",
    whiteSpace: "pre-line",
    background: "rgba(54, 73, 61, 0.85)",
    borderRadius: "8px",
    pointerEvents: "none",
    zIndex: "9999",
    display: "none",
  });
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
  const lines = [playerAlertText, playerStatusText].filter(Boolean);
  playerMessageEl.textContent = lines.join("\n");
  playerMessageEl.style.display = lines.length > 0 ? "block" : "none";
}

function startHandTracking() {
  setupHandPose().catch(function (error) {
    console.warn("Hand tracking unavailable:", error);
    setGestureDebugLine("error", "hand tracking failed, see console");
  });
}

function draw() {
  if (!leftPaw || !rightPaw) return;
  updateGestures();
  leftPaw.update(deltaTime);
  rightPaw.update(deltaTime);

  for (let i = 0; i < ingredients.length; i++) {
    ingredients[i].update();
  }

  checkRecipe();
  showInstructions();
  updateRecipePanel();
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
    if (!world.scene.renderer.xr.isPresenting) return;
    // In local-floor XR, the headset supplies eye height above the floor.
    world.camera.holder.object3D.position.y = 0;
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

function setKitchenView(name) {
  const preset = KITCHEN_LAYOUT.views[name];
  if (!preset || world.scene.is("vr-mode")) return;
  const arrivingAtWorkbench = name === "workbench" && currentView !== "workbench";
  currentView = name;
  setGestureDebugLine("view", name);
  updateGestureAvailability(name);
  if (arrivingAtWorkbench) checkArrivalAtWorkbench();
  // Back up in a narrow preview so both ends of the workbench remain visible.
  const narrow = window.innerWidth < window.innerHeight;
  const view = narrow && preset.narrow ? preset.narrow : preset;
  const dx = view.target.x - view.x;
  const dy = view.target.y - view.y;
  const dz = view.target.z - view.z;
  const pitch = Math.atan2(dy, Math.hypot(dx, dz));
  const yaw = Math.atan2(-dx, -dz);

  // Reset mouse look too, so returning to a station has consistent framing.
  world.camera.holder.object3D.rotation.set(0, 0, 0);
  const camera = world.camera.cameraEl;
  camera.setAttribute(
    "camera",
    "fov",
    narrow ? (name === "overview" ? 110 : 94) : 80,
  );
  const look = camera.components["look-controls"];
  if (look) {
    look.pitchObject.rotation.x = pitch;
    look.yawObject.rotation.y = yaw;
  }
  camera.object3D.rotation.set(pitch, yaw, 0, "YXZ");
  world.setUserPosition(view.x, view.y, view.z);
}

// Go to next view in KITCHEN_LAYOUT.viewOrder, wrapping at the end
// From a view outside the list (the overview), this goes to the first view.
function cycleView() {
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

function checkRecipe() {
  // First recipe draft: one egg, one flour object and one sugar object, any order.
  // This checks data only. Nothing currently puts ingredients in the bowl.
  if (recipeStep == 0) {
    let ingredientsInBowl = 0;

    for (let i = 0; i < ingredients.length; i++) {
      if (ingredients[i].inBowl == true) {
        ingredientsInBowl++;
      }
    }

    if (ingredients.length > 0 && ingredientsInBowl == ingredients.length) {
      recipeStep = 1;
    }
  }

  // Figure out when mixing is done.
}

function showInstructions() {
  // Show the current recipe step here.
}

class Ingredient {
  constructor(name) {
    this.name = name;
    this.myObject = false; // Add the ingredient's shape later.
    this.heldBy = "none";
    this.wasReleased = false;
    this.inBowl = false;
    this.messCounted = false;

    if(this.name == 'carrot' || this.name == 'cucumber' || this.name == 'papaya'){
      this.action = 'chop';
    }
    else if(this.name == 'worm' || this.name == 'banana'){
      this.action = 'mash';
    }
    else if(this.name == 'yogurt' || this.name == 'cricket powder'){
      this.action = 'scoop';
    }
    else{
      console.error("ingredient name is not recognized, action not set")
    }
  }

  //chop(), mash(), and scoop() only run if the detected gesture matches the held ingredient (ex scoop yogurt works, scoop worm doesn't)
  //They also only work if the held ingredient is in the recipe
  //These are called once per detected gesture
  //TODO: ADD LOGIC FOR CHOPPING, MASHING, AND SCOOPING HERE
  chop() {
    showPlayerMessage("Chop detected!");
    preparedIngredients.push(this.name);
  }

  mash() {
    showPlayerMessage("Mash detected!");
    preparedIngredients.push(this.name);
  }

  scoop() {
    showPlayerMessage("Scoop detected!");
    preparedIngredients.push(this.name);
  }

  mix(){
    showPlayerMessage("Mix detected!");

    remove_dish();
    console.log(recipe);
  }

  update() {
    // Add grabbing and falling using the class examples.
    // Keep track of which hand holds it and whether it was dropped.
    // Reset messCounted for each new drop. Only one hand can hold it.
  }

  enterBowl() {
    // Call this when a dropped ingredient lands in the bowl.
    if (this.wasReleased == true && this.inBowl == false) {
      this.inBowl = true;
    }
  }

  makeMess() {
    // Call this when a dropped ingredient hits the table or floor.
    // Don't count ingredients sitting on the counter at the start.
    if (
      this.wasReleased == true &&
      this.inBowl == false &&
      this.messCounted == false
    ) {
      mess++;
      this.messCounted = true;
    }
  }
}

function new_recipe(){
  to_chop = random(["carrot", "cucumber", "papaya"])
  to_mash = random(["banana", "worm"])
  to_scoop = random(["cricket powder", "yogurt"])
  recipe.chop = [to_chop];
  recipe.mash = [to_mash];
  recipe.scoop = [to_scoop];
  preparedIngredients = [];

  recipePanelLines['chop'] = to_chop;
  recipePanelLines['mash'] = to_mash;
  recipePanelLines['scoop'] = to_scoop;
}

function createRecipePanel(){
  const el = document.createElement("pre");
  el.id = "recipe-info";
  Object.assign(el.style, {
    position: "fixed",
    top: "8px",
    left: "8px",
    margin: "0",
    padding: "8px 10px",
    fontSize: "24px",
    fontFamily: "'Irish Grover', Arial, sans-serif",
    color: "#F9F7F1",
    background: "rgba(12, 98, 145, 0.6)",
    borderRadius: "6px",
    pointerEvents: "none",
    zIndex: "9999",
  });
  document.body.appendChild(el);
  return el;
}

function updateRecipePanel(){
  if (!recipePanelEl) recipePanelEl = createRecipePanel();

  const lines = [];
  for(let action in recipePanelLines){
    let item  = recipePanelLines[action];
    let style = "";
    if(preparedIngredients.includes(item)){
      style = "text-decoration: line-through; color: #084261";
    }
    lines.push(`<span style="${style}">${action}: ${item}</span>`);
  }
  const html = lines.join("\n");
  if(recipePanelEl.innerHTML !== html)  recipePanelEl.innerHTML = html;
}

function remove_dish(){
  completedRecipes++;
  new_recipe();
}

// Later: add recovery, mixing, sound and reset, then test in VR.
