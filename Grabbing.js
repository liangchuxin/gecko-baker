// Picking ingredients up and putting them back.
// The player can hold one ingredient at a time, in total. A held ingredient is
// a copy in the paw; the kitchen's own item stays where it is.
// Which ingredient each gesture picks at each view is set in GRAB_STATIONS,
// and which paw holds it in GRABBABLE_INGREDIENTS (both in kitchen.js).

// Model name of the ingredient being held, or "none".
let heldIngredient = "none";

// Called by the grabLeft, grabRight and grabBoth gestures.
function handleGrab(gestureName) {
  const station = GRAB_STATIONS[currentView];
  const name = station ? station[gestureName] : undefined;
  if (!name) {
    setGestureDebugLine("grab", gestureName + ": nothing to grab here");
    return;
  }

  // The same gesture at the item's own view puts it back.
  if (heldIngredient === name) {
    putBackIngredient(name);
    return;
  }

  if (heldIngredient !== "none") {
    showPlayerMessage("Paws full! Replace the item before grabbing another");
    setGestureDebugLine("grab", gestureName + ": paws full");
    return;
  }

  pickUpIngredient(name);
}

function pickUpIngredient(name) {
  const info = GRABBABLE_INGREDIENTS[name];
  pawForSide(info.paw).holdIngredient(info.holdModel ? name : null);
  heldIngredient = name;
  setIngredientHeldBy(name, info.paw);
  // Stand-in until there is a model for holding this ingredient.
  setPlayerStatus(info.holdModel ? "" : info.label + " held");
  setGestureDebugLine("grab", "picked up " + name);
  updateHeldDebug();
}

function putBackIngredient(name) {
  const info = GRABBABLE_INGREDIENTS[name];
  pawForSide(info.paw).releaseIngredient();
  heldIngredient = "none";
  setIngredientHeldBy(name, "none");
  setPlayerStatus("");
  setGestureDebugLine("grab", "put back " + name);
  updateHeldDebug();
}

function pawForSide(side) {
  return side === "left" ? leftPaw : rightPaw;
}

// Keeps the matching Ingredient object (sketch.js) in step.
function setIngredientHeldBy(name, side) {
  for (const ingredient of ingredients) {
    if (ingredient.name === name) ingredient.heldBy = side;
  }
}

function updateHeldDebug() {
  const info = GRABBABLE_INGREDIENTS[heldIngredient];
  setGestureDebugLine(
    "held",
    info ? heldIngredient + " (" + info.paw + " paw)" : "none",
  );
}
