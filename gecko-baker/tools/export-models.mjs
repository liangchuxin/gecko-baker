// Run: npm run build:models. Only exported GLBs are needed at runtime.
import fs from "node:fs/promises";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import * as THREE from "three";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import validator from "gltf-validator";

const toolsDirectory = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(toolsDirectory, "..");
const outputDirectory = path.join(root, "assets", "models");
const definitions = [
  { name: "carrot", source: "ProduceModels.js", factory: "createCarrot" },
  { name: "cucumber", source: "ProduceModels.js", factory: "createCucumber" },
  { name: "papaya", source: "ProduceModels.js", factory: "createPapaya" },
  { name: "banana", source: "MashableModels.js", factory: "createBanana" },
  { name: "worm", source: "MashableModels.js", factory: "createWorm" },
  {
    name: "yogurt",
    source: "IngredientContainers.js",
    factory: "createYogurtContainer",
  },
  {
    name: "powder",
    source: "IngredientContainers.js",
    factory: "createPowderContainer",
  },
  ...[
    "carrot-chopped", "cucumber-chopped", "papaya-chopped",
    "banana-mashed", "worm-mashed", "yogurt-scooped", "powder-scooped",
  ].map(name => ({ name, source: "WorkbenchAssets.js", factory: "createPreparedModel" })),
  { name: "market-hook", source: "WorkbenchAssets.js", factory: "createMarketHook" },
];

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

// GLTFExporter uses browser FileReader to assemble its binary Blob. Node has
// Blob but no FileReader, so this small adapter supplies its array-buffer path.
class BlobReader {
  readAsArrayBuffer(blob) {
    blob
      .arrayBuffer()
      .then((result) => {
        this.result = result;
        if (this.onloadend) this.onloadend();
      })
      .catch((error) => {
        this.error = error;
        if (this.onerror) this.onerror(error);
        else throw error;
      });
  }
}
globalThis.FileReader = BlobReader;

// Only adapt the scene wrapper; all geometry and material code stays in the
// original source files. Constructors must remain independent of browser UI.
class Container3D {
  constructor(options = {}) {
    const object3D = new THREE.Group();
    object3D.position.set(options.x || 0, options.y || 0, options.z || 0);
    object3D.rotation.set(
      THREE.MathUtils.degToRad(options.rotationX || 0),
      THREE.MathUtils.degToRad(options.rotationY || 0),
      THREE.MathUtils.degToRad(options.rotationZ || 0),
    );
    object3D.scale.set(
      options.scaleX ?? 1,
      options.scaleY ?? 1,
      options.scaleZ ?? 1,
    );
    const children = new Map();
    this.tag = {
      object3D,
      setObject3D(name, child) {
        if (children.has(name)) object3D.remove(children.get(name));
        children.set(name, child);
        object3D.add(child);
      },
      getObject3D(name) {
        return children.get(name);
      },
    };
  }

  addChild(child) {
    this.tag.object3D.add(child.tag.object3D);
  }
  setPosition(x, y, z) {
    this.tag.object3D.position.set(x, y, z);
  }
  setRotation(x, y, z) {
    this.tag.object3D.rotation.set(...[x, y, z].map(THREE.MathUtils.degToRad));
  }
  setScale(x, y, z) {
    this.tag.object3D.scale.set(x, y, z);
  }
}

async function createSourceContext() {
  const context = vm.createContext({
    AFRAME: { THREE },
    AFrameP5: { Container3D },
    console,
  });
  const sources = {};
  for (const filename of new Set(definitions.map((entry) => entry.source))) {
    const code = await fs.readFile(path.join(toolsDirectory, filename), "utf8");
    sources[filename] = sha256(code);
    vm.runInContext(code, context, { filename });
  }
  return { context, sources };
}

function inspectModel(object) {
  object.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(object);
  if (box.isEmpty() || ![...box.min, ...box.max].every(Number.isFinite)) {
    throw new Error(`Invalid or empty geometry: ${object.name}`);
  }
  let meshes = 0;
  let triangles = 0;
  object.traverse((child) => {
    if (!child.isMesh) return;
    meshes++;
    triangles +=
      (child.geometry.index?.count ??
        child.geometry.attributes.position.count) / 3;
  });
  return {
    bounds: { min: box.min.toArray(), max: box.max.toArray() },
    meshes,
    triangles,
  };
}

async function validateModel(bytes, filename) {
  // Check the GLB envelope as well as the accessor/material/mesh semantics.
  if (
    bytes.toString("ascii", 0, 4) !== "glTF" ||
    bytes.readUInt32LE(4) !== 2 ||
    bytes.readUInt32LE(8) !== bytes.byteLength
  ) {
    throw new Error(`Invalid GLB header: ${filename}`);
  }
  const report = await validator.validateBytes(new Uint8Array(bytes), {
    uri: filename,
    maxIssues: 100,
    externalResourceFunction: async (uri) => {
      throw new Error(
        `Model must be self-contained; found external resource: ${uri}`,
      );
    },
  });
  if (report.issues.numErrors) {
    throw new Error(`${filename}: ${JSON.stringify(report.issues, null, 2)}`);
  }
  const warnings = report.issues.messages.filter(
    (issue) => issue.severity === 1,
  );
  if (warnings.length) console.warn(filename, warnings);
  return {
    errors: report.issues.numErrors,
    warnings: report.issues.numWarnings,
  };
}

async function buildModels() {
  const { context, sources } = await createSourceContext();
  const manifest = {
    version: 1,
    units: "meters",
    upAxis: "Y",
    generator: "tools/export-models.mjs; Three.js GLTFExporter",
    threeVersion: "super-three@0.173.5",
    models: {},
  };
  // Validate all outputs before writing them, so a failed constructor
  // cannot leave an apparently successful but incomplete asset collection.
  const files = [];
  for (const definition of definitions) {
    const result = context[definition.factory](definition.name);
    const { model, ...metadata } = result;
    const object = model.tag.object3D;
    object.name = definition.name;
    object.userData = {
      source: definition.source,
      factory: definition.factory,
      units: "meters",
      ...JSON.parse(JSON.stringify(metadata)),
    };
    const inspection = inspectModel(object);
    const exported = await new GLTFExporter().parseAsync(object, {
      binary: true,
    });
    const bytes = Buffer.from(exported);
    const filename = `${definition.name}.glb`;
    const validation = await validateModel(bytes, filename);
    manifest.models[definition.name] = {
      file: filename,
      factory: definition.factory,
      source: "tools/" + definition.source,
      sourceSha256: sources[definition.source],
      metadata: JSON.parse(JSON.stringify(metadata)),
      ...inspection,
      bytes: bytes.length,
      sha256: sha256(bytes),
      validation,
    };
    files.push({ filename, bytes });
    console.log(
      `${filename}: ${bytes.length} bytes, ${inspection.triangles} triangles, ${validation.errors} errors, ${validation.warnings} warnings`,
    );
  }
  await fs.mkdir(outputDirectory, { recursive: true });
  for (const file of files)
    await fs.writeFile(path.join(outputDirectory, file.filename), file.bytes);
  await fs.writeFile(
    path.join(outputDirectory, "manifest.json"),
    JSON.stringify(manifest, null, 2) + "\n",
  );
}

async function checkModels() {
  const manifest = JSON.parse(
    await fs.readFile(path.join(outputDirectory, "manifest.json"), "utf8"),
  );
  for (const definition of definitions) {
    const entry = manifest.models[definition.name];
    if (!entry || entry.file !== `${definition.name}.glb`)
      throw new Error(`Missing asset: ${definition.name}`);
    const code = await fs.readFile(path.join(toolsDirectory, definition.source));
    if (sha256(code) !== entry.sourceSha256) {
      throw new Error(
        `${definition.source} changed; run npm run build:models to update the GLBs.`,
      );
    }
    const bytes = await fs.readFile(path.join(outputDirectory, entry.file));
    if (sha256(bytes) !== entry.sha256)
      throw new Error(`Asset checksum changed: ${entry.file}`);
    const validation = await validateModel(bytes, entry.file);
    console.log(
      `${entry.file}: source and checksum match, ${validation.errors} errors, ${validation.warnings} warnings`,
    );
  }
}

if (process.argv.includes("--check")) await checkModels();
else await buildModels();
