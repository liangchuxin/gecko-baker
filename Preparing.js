// Chop, mash and scoop at the workbench.
// This file decides whether a detected action counts. What an action does is
// in the Ingredient class (sketch.js): chop(), mash() and scoop().

// The prep gestures (defined in Gestures.js), named after the actions.
const PREP_GESTURES = ["chop", "mash", "scoop"];

const ACTION_PAST_TENSE = { chop: "CHOPPED", mash: "MASHED", scoop: "SCOOPED" };

// Called by the chop, mash and scoop gestures, once per registered stroke.
function handlePrepGesture(action) {
  // The gestures are only on at the workbench; this is a safety check.
  if (currentView !== "workbench") return;

  const ingredient = findIngredient(heldIngredient);
  if (!ingredient) {
    setGestureDebugLine("prep", action + ": nothing held");
    return;
  }

  // Is the held ingredient in the recipe? (Prepared ones have been removed.)
  if (!isNeededForRecipe(ingredient)) {
    showPlayerMessage("Not needed! Put it back!");
    setGestureDebugLine("prep", action + ": " + ingredient.name + " not needed");
    return;
  }

  // Does the player's action match the ingredient's action?
  if (ingredient.action !== action) {
    showPlayerMessage(wrongActionMessage(ingredient.action));
    setGestureDebugLine(
      "prep",
      action + ": " + ingredient.name + " needs " + ingredient.action,
    );
    return;
  }

  setGestureDebugLine("prep", action + ": registered on " + ingredient.name);
  if (action === "chop") ingredient.chop();
  else if (action === "mash") ingredient.mash();
  else if (action === "scoop") ingredient.scoop();
}

// Called when the player arrives at the workbench.
function checkArrivalAtWorkbench() {
  const ingredient = findIngredient(heldIngredient);
  if (ingredient && !isNeededForRecipe(ingredient)) {
    showPlayerMessage("Not needed! Put it back!");
  }
}

function isNeededForRecipe(ingredient) {
  const list = recipe[ingredient.action];
  return Array.isArray(list) && list.includes(ingredient.name);
}

// e.g. "This ingredient must be MASHED! To mash: left hand palm, right hand
// fist, move right hand up or down". The how-to part comes from GESTURES.
function wrongActionMessage(requiredAction) {
  return (
    "This ingredient must be " +
    ACTION_PAST_TENSE[requiredAction] +
    "! To " +
    requiredAction +
    ": " +
    describeGesture(requiredAction)
  );
}
