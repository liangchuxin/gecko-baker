// Load GLBs exported by npm run build:models.
let ingredientModelCatalog = {};

function loadKitchenScript(src) {
  return new Promise(function (resolve, reject) {
    const script = document.createElement("script");
    script.src = src;
    script.onload = resolve;
    script.onerror = function () {
      reject(new Error("Cannot load game script: " + src));
    };
    document.head.appendChild(script);
  });
}

async function prepareIngredientAssets() {
  const response = await fetch("assets/models/manifest.json", {
    cache: "no-cache",
  });
  if (!response.ok) throw new Error("Could not load the kitchen model list.");
  const manifest = await response.json();
  ingredientModelCatalog = manifest.models;
  const assets = document.getElementById("VRAssets");
  for (const [name, entry] of Object.entries(ingredientModelCatalog)) {
    const item = document.createElement("a-asset-item");
    item.id = "ingredient-asset-" + name;
    item.setAttribute("response-type", "arraybuffer");
    item.setAttribute(
      "src",
      "assets/models/" + entry.file + "?v=" + entry.sha256.slice(0, 12),
    );
    assets.appendChild(item);
  }
}

function createIngredientAsset(name) {
  const entry = ingredientModelCatalog[name];
  if (!entry) throw new Error("Unknown kitchen model: " + name);
  const model = new AFrameP5.GLTF({ asset: "ingredient-asset-" + name });
  model.tag.dataset.ingredient = name;
  model.tag.dataset.modelSource = "glb";
  model.tag.dataset.modelState = "loading";
  model.tag.addEventListener(
    "model-loaded",
    function () {
      model.tag.dataset.modelState = "ready";
    },
    { once: true },
  );
  model.tag.addEventListener(
    "model-error",
    function () {
      model.tag.dataset.modelState = "error";
      console.error("Could not load model: " + entry.file);
    },
    { once: true },
  );
  return { ...entry.metadata, model };
}
