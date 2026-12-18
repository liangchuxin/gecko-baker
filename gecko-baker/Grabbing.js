// Each prepared portion can only be in one place.
const GRAB_GESTURES = ["grabLeft", "grabRight", "grabBoth"];
let heldIngredient = "none"; // model key, also used by the gesture readout
let heldPortion = null;

function handleGrab(gestureName) {
  if (!updateRound()) return;
  if (currentView === "workbench") {
    useStation(gestureName);
    return;
  }

  const station = GRAB_STATIONS[currentView];
  const key = station && station[gestureName];
  if (!key) return;
  if (!heldPortion) {
    pickUpIngredient(key);
  } else if (heldPortion.state === "raw" && heldIngredient === key) {
    putBackIngredient(key);
  } else {
    showPlayerMessage("Paws full! Return or discard the item first.");
    setGestureDebugLine("grab", "paws full");
  }
}

function portionLabel(portion) {
  const label = GRABBABLE_INGREDIENTS[portion.key].label;
  return portion.state === "raw" ? label : portion.state + " " + label;
}

function portionSide(portion) {
  return portion.state === "raw"
    ? GRABBABLE_INGREDIENTS[portion.key].paw
    : "left";
}

function holdPortion(portion) {
  const info = GRABBABLE_INGREDIENTS[portion.key];
  const side = portionSide(portion);
  const showRaw = portion.state === "raw" && info.holdModel;
  pawForSide(side).holdIngredient(showRaw ? portion.key : null);
  heldIngredient = portion.key;
  heldPortion = portion;
  setIngredientHeldBy(portion.key, side);
  updateHeldDebug();
  setPlayerStatus(portionLabel(portion) + " held");
  setGestureDebugLine("grab", "picked up " + portionLabel(portion));
}

function releasePortion() {
  const portion = heldPortion;
  if (!portion) return null;
  pawForSide(portionSide(portion)).releaseIngredient();
  setIngredientHeldBy(portion.key, "none");
  heldIngredient = "none";
  heldPortion = null;
  updateHeldDebug();
  setPlayerStatus("");
  return portion;
}

function pickUpIngredient(key) {
  if (heldPortion || !GRABBABLE_INGREDIENTS[key]) return;
  holdPortion({ key, state: "raw" });
  showPlayerMessage("");
}

function putBackIngredient(key) {
  if (heldIngredient !== key || !heldPortion || heldPortion.state !== "raw")
    return;
  releasePortion();
  showPlayerMessage("Returned " + GRABBABLE_INGREDIENTS[key].label);
  setGestureDebugLine("grab", "put back " + key);
}

function discardHeld() {
  if (!updateRound() || !heldPortion) return;
  const portion = releasePortion();
  animateWorkbench("discard", portion);
  showPlayerMessage("Discarded " + portionLabel(portion));
  setGestureDebugLine("grab", "discarded " + portionLabel(portion));
}

function pawForSide(side) {
  return side === "left" ? leftPaw : rightPaw;
}

function findIngredient(modelName) {
  const info = GRABBABLE_INGREDIENTS[modelName];
  if (!info) return undefined;
  return ingredients.find((ingredient) => ingredient.name === info.label);
}

function setIngredientHeldBy(name, side) {
  const ingredient = findIngredient(name);
  if (ingredient) ingredient.heldBy = side;
}

function updateHeldDebug() {
  const text = heldPortion
    ? portionLabel(heldPortion) + " (" + portionSide(heldPortion) + " paw)"
    : "none";
  setGestureDebugLine("held", text);
}
