// Picking ingredients up and putting them back.
// The player can hold one ingredient at a time, in total. A held ingredient is
// a copy in the paw; the kitchen's own item stays where it is.
// Which ingredient each gesture picks at each view is set in GRAB_STATIONS,
// and which paw holds it in GRABBABLE_INGREDIENTS (both in kitchen.js).

// The gestures that grab and put back (defined in Gestures.js).
const GRAB_GESTURES = ["grabLeft", "grabRight", "grabBoth"];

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

// The Ingredient object (sketch.js) for a model name, or undefined.
// Ingredient objects are named by their on-screen label.
function findIngredient(modelName) {
  const info = GRABBABLE_INGREDIENTS[modelName];
  if (!info) return undefined;
  return ingredients.find(function (ingredient) {
    return ingredient.name === info.label;
  });
}

// Keeps the matching Ingredient object in step.
function setIngredientHeldBy(name, side) {
  const ingredient = findIngredient(name);
  if (ingredient) ingredient.heldBy = side;
}

function updateHeldDebug() {
  const info = GRABBABLE_INGREDIENTS[heldIngredient];
  setGestureDebugLine(
    "held",
    info ? heldIngredient + " (" + info.paw + " paw)" : "none",
  );
}
