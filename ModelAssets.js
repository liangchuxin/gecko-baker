// Change this to 'procedural' to build from the source files instead of GLBs.
// Re-export after editing a generator: npm run build:models
const INGREDIENT_MODEL_MODE = "glb";

const INGREDIENT_FACTORIES = {
  carrot: "createCarrot",
  cucumber: "createCucumber",
  papaya: "createPapaya",
  banana: "createBanana",
  worm: "createWorm",
  yogurt: "createYogurtContainer",
  powder: "createPowderContainer",
};
let ingredientModelMode = INGREDIENT_MODEL_MODE;
let ingredientModelCatalog = {};

function loadModelScript(src) {
  return new Promise(function (resolve, reject) {
    const script = document.createElement("script");
    script.src = src;
    script.onload = resolve;
    script.onerror = function () {
      reject(new Error("Cannot load model source: " + src));
    };
    document.head.appendChild(script);
  });
}

async function prepareIngredientAssets() {
  // The URL option makes it easy to compare both versions without an extra UI.
  const requested = new URLSearchParams(window.location.search).get("models");
  if (requested === "glb" || requested === "procedural")
    ingredientModelMode = requested;

  if (ingredientModelMode === "procedural") {
    await Promise.all([
      loadModelScript("IngredientContainers.js"),
      loadModelScript("ProduceModels.js"),
      loadModelScript("MashableModels.js"),
    ]);
    return;
  }

  const response = await fetch("assets/models/manifest.json");
  if (!response.ok)
    throw new Error("Model manifest could not load. Run npm run build:models.");
  const manifest = await response.json();
  ingredientModelCatalog = manifest.models;
  const assets = document.getElementById("VRAssets");
  for (const name of Object.keys(INGREDIENT_FACTORIES)) {
    const entry = ingredientModelCatalog[name];
    if (!entry) throw new Error("Missing model in manifest: " + name);
    const item = document.createElement("a-asset-item");
    item.id = "ingredient-asset-" + name;
    item.setAttribute(
      "src",
      "assets/models/" + entry.file + "?v=" + entry.sha256.slice(0, 12),
    );
    item.setAttribute("response-type", "arraybuffer");
    assets.appendChild(item);
  }
}

function createIngredientAsset(name) {
  const factory = INGREDIENT_FACTORIES[name];
  if (!factory) throw new Error("Unknown ingredient model: " + name);

  if (ingredientModelMode === "procedural") {
    const asset = window[factory]();
    asset.model.tag.dataset.ingredient = name;
    asset.model.tag.dataset.modelSource = "procedural";
    asset.model.tag.dataset.modelState = "ready";
    return asset;
  }

  const entry = ingredientModelCatalog[name];
  const model = new AFrameP5.Container3D({});
  const visual = new AFrameP5.GLTF({ asset: "ingredient-asset-" + name });
  model.tag.dataset.ingredient = name;
  model.tag.dataset.modelSource = "glb";
  model.tag.dataset.modelState = "loading";
  visual.tag.addEventListener(
    "model-loaded",
    function () {
      model.tag.dataset.modelState = "ready";
    },
    { once: true },
  );
  visual.tag.addEventListener(
    "model-error",
    function () {
      model.tag.dataset.modelState = "error";
      console.error("Could not load ingredient GLB: " + entry.file);
    },
    { once: true },
  );
  model.addChild(visual);
  // The same origin, dimensions and interaction anchors as the generator.
  return { ...entry.metadata, model };
}
