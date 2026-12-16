// Chop, mash and scoop at the workbench.
// This file decides whether a detected action counts. What an action does is
// in the Ingredient class (sketch.js): chop(), mash() and scoop().

// gestures for preparing, defined in Gestures.js
const PREP_GESTURES = ["chop", "mash", "scoop", "mix"];

const ACTION_PAST_TENSE = { chop: "CHOPPED", mash: "MASHED", scoop: "SCOOPED", mix: "MIXED" };

// Called by the chop, mash and scoop gestures, once per registered gesture
function handlePrepGesture(action) {
  // can only chop and mash and scoop at the workbench
  if (currentView !== "workbench") return;

  const ingredient = findIngredient(heldIngredient);
  if (!ingredient) {
    setGestureDebugLine("prep", action + ": nothing held");
    return;
  }

  if(action == "mix") {
    if(checkAllPrepared()){
      ingredient.mix(); 
      return;
    }
    else{
      showPlayerMessage("Prepare all ingredients before mixing!");
    }
  }

  // blocks the player if held ingredient is not in the recipe/already prepared
  if (!isNeededForRecipe(ingredient)) {
    showPlayerMessage("Not needed! Put it back!");
    setGestureDebugLine("prep", action + ": " + ingredient.name + " not needed");
    return;
  }

  // blocks the player if the registered action does not match what is possible for the ingredient
  // gives info about what the correct one is
  if (ingredient.action !== action) {
    showPlayerMessage(wrongActionMessage(ingredient.action));
    setGestureDebugLine(
      "prep",
      action + ": " + ingredient.name + " needs " + ingredient.action,
    );
    return;
  }

  setGestureDebugLine("prep", action + ": registered on " + ingredient.name);

  //run function for each action
  if (action === "chop") ingredient.chop();
  else if (action === "mash") ingredient.mash();
  else if (action === "scoop") ingredient.scoop();
}

function checkArrivalAtWorkbench() {
  const ingredient = findIngredient(heldIngredient);
  if (ingredient && !isNeededForRecipe(ingredient)) {
    showPlayerMessage("Not needed! Put it back!");
  }
}

function checkAllPrepared(){
    for(action in recipe){
      if(!recipe[action].every(item => preparedIngredients.includes(item))){
        return false;
      }
    }
    return true;
  }

function isNeededForRecipe(ingredient) {
  const list = recipe[ingredient.action];
  return Array.isArray(list) && list.includes(ingredient.name);
}

// e.g. "This ingredient must be MASHED! To mash: left hand palm, right hand fist, move right hand up or down"
//describeGesture is from Gestures.js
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
