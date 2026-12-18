// Sample ingredients are separate copies; the kitchen's sources stay in place.
const PAW_PREVIEW_INGREDIENTS = [
  null,
  "carrot",
  "cucumber",
  "papaya",
  "banana",
  "worm",
];
let pawPreviewIndex = 0;
const pawPreviewModels = new Map();

function showPawIngredientPreview(name) {
  for (const paw of [leftPaw, rightPaw]) {
    const previous = pawPreviewModels.get(paw.hand);
    if (previous) paw.gripPoint.removeChild(previous.model);
    pawPreviewModels.delete(paw.hand);
    delete paw.myPaw.tag.dataset.previewIngredient;
    if (!name) continue;

    const asset = createIngredientAsset(name);
    const grip = asset.gripPoint;
    // Food is vertical through the hand. Keep its original scene size and
    // move larger pieces forward just enough to clear the palm surface.
    const palmRadius = 0.065;
    const anchorDepth = -paw.gripPoint.getZ();
    const clearance = Math.max(
      0,
      palmRadius + asset.dimensions.height / 2 - anchorDepth,
    );
    asset.model.setRotation(-90, 0, 0);
    asset.model.setPosition(-grip.x, -grip.z, grip.y - clearance);
    asset.model.tag.dataset.pawPreview = paw.hand;
    paw.gripPoint.addChild(asset.model);
    pawPreviewModels.set(paw.hand, asset);
    paw.myPaw.tag.dataset.previewIngredient = name;
    paw.setPose("grab");
  }
}

function setupPawPoseControls() {
  window.addEventListener("keydown", function (event) {
    if (game.phase !== "playing") return;
    if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
    if (event.target.matches("input, textarea, select, [contenteditable]"))
      return;
    const key = event.key.toLowerCase();
    if (key === "g") {
      const pose =
        leftPaw.targetGrip > 0.5 && rightPaw.targetGrip > 0.5 ? "open" : "grab";
      for (const paw of [leftPaw, rightPaw]) paw.setPose(pose);
    }
    if (key === "j")
      leftPaw.setPose(leftPaw.targetGrip > 0.5 ? "open" : "grab");
    if (key === "k")
      rightPaw.setPose(rightPaw.targetGrip > 0.5 ? "open" : "grab");
    if (key === "b") {
      pawPreviewIndex = (pawPreviewIndex + 1) % PAW_PREVIEW_INGREDIENTS.length;
      showPawIngredientPreview(PAW_PREVIEW_INGREDIENTS[pawPreviewIndex]);
    }
    if (key === "o") {
      pawPreviewIndex = 0;
      showPawIngredientPreview(null);
      for (const paw of [leftPaw, rightPaw]) paw.setPose("open");
    }
  });

  // Controller grip buttons already emit these A-Frame events. This only
  // changes the fingers; pickup, release and collisions are a later step.
  for (const paw of [leftPaw, rightPaw]) {
    const controller =
      paw.hand === "left" ? world.camera.leftHand : world.camera.rightHand;
    if (!controller) continue;
    controller.addEventListener("gripdown", function () {
      paw.setPose("grab");
    });
    controller.addEventListener("gripup", function () {
      paw.setPose("open");
    });
  }
}
