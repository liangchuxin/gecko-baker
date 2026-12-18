// Geometry and pose regression checks; run with: node tools/check-paws.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import * as THREE from 'three';

// The shim uses real Three transforms and meshes, with only the AFrameP5 / DOM
// wrapper adapted so the same Paw.js can be checked without a browser.
class Entity {
    constructor(options = {}, geometry) {
        const object3D = new THREE.Group();
        object3D.position.set(options.x ?? 0, options.y ?? 0, options.z ?? 0);
        object3D.rotation.set(...['rotationX', 'rotationY', 'rotationZ'].map(key =>
            THREE.MathUtils.degToRad(options[key] ?? 0)));
        object3D.scale.set(options.scaleX ?? 1, options.scaleY ?? 1, options.scaleZ ?? 1);
        if (geometry) object3D.add(new THREE.Mesh(geometry, new THREE.MeshBasicMaterial()));
        this.tag = { object3D, dataset: {} };
    }
    addChild(child) { this.tag.object3D.add(child.tag.object3D); }
    setRotation(x, y, z) {
        this.tag.object3D.rotation.set(...[x, y, z].map(THREE.MathUtils.degToRad));
    }
    setPosition(x, y, z) { this.tag.object3D.position.set(x, y, z); }
    show() { this.tag.object3D.visible = true; }
}
class Sphere extends Entity {
    constructor(options) { super(options, new THREE.SphereGeometry(options.radius ?? 1, 12, 8)); }
}
class Cylinder extends Entity {
    constructor(options) {
        super(options, new THREE.CylinderGeometry(options.radius, options.radius, options.height, 12));
    }
}
const context = vm.createContext({
    AFrameP5: { Container3D: Entity, Sphere, Cylinder },
    world: { addToHUD() {}, removeFromHUD() {}, addToController() {} }
});
vm.runInContext(await fs.readFile(new URL('../Paw.js', import.meta.url), 'utf8'), context);
const Paw = vm.runInContext('Paw', context);
const left = new Paw('left');
const right = new Paw('right');
const epsilon = 1e-8;
function inModel(paw, entity, offset = new THREE.Vector3()) {
    paw.myPaw.tag.object3D.updateMatrixWorld(true);
    return paw.model.tag.object3D.worldToLocal(entity.tag.object3D.localToWorld(offset.clone()));
}
function close(a, b, message) { assert(a.distanceTo(b) < epsilon, message); }

// The original closed-over palm geometry is unchanged; open tip centers match
// the original five cylinder-and-sphere endpoints, not a new arbitrary spread.
const original = [
    [-2.125, 0, 0], [-1 - 0.875 / Math.SQRT2, 1 + 0.875 / Math.SQRT2, 0],
    [0, 2.125, 0], [1 + 0.875 / Math.SQRT2, 1 + 0.875 / Math.SQRT2, 0], [2.125, 0, 0]
];
right.fingers.forEach((finger, index) => close(inModel(right, finger.tip),
    new THREE.Vector3(...original[index]), 'Open silhouette changed'));

let minGrabPadSeparation = Infinity;
for (const grip of [0, 0.25, 0.5, 0.75, 1]) {
    left.setGrip(grip); right.setGrip(grip);
    left.update(180); right.update(180);
    assert.equal(left.currentGrip, grip);
    left.fingers.forEach((finger, index) => {
        const l = inModel(left, finger.tip);
        const r = inModel(right, right.fingers[index].tip);
        close(l, new THREE.Vector3(-r.x, r.y, r.z), 'Hands are not mirrored');
        const joint = inModel(left, finger.middleJoint);
        const segmentEnd = inModel(left, finger.rootJoint, new THREE.Vector3(0, finger.segmentLengths[0], 0));
        close(joint, segmentEnd, 'Finger segment detached from joint');
        if (grip === 1) {
            assert(l.z < -1.35, 'Grab must curl visibly in front of the palm');
            assert(l.length() > 1.35, 'Grab pad intersects the palm sphere');
            for (let j = index + 1; j < left.fingers.length; j++) {
                minGrabPadSeparation = Math.min(minGrabPadSeparation,
                    l.distanceTo(inModel(left, left.fingers[j].tip)));
            }
        }
    });
}
assert(minGrabPadSeparation > 0.7, 'Generic grab toe pads overlap');

// Transition timing is independent of how the same elapsed time is partitioned.
const fast = new Paw('right');
const slow = new Paw('right');
fast.setPose('grab'); slow.setPose('grab');
for (let i = 0; i < 18; i++) fast.update(5);
slow.update(90);
assert(Math.abs(fast.currentGrip - slow.currentGrip) < epsilon);
assert.equal(fast.currentGrip, 0.5);
fast.setPose('open'); fast.update(180);
assert.equal(fast.currentGrip, 0);
fast.setGrip(2); fast.update(10000);
assert.equal(fast.currentGrip, 1);
fast.setGrip(-1); fast.update(180);
assert.equal(fast.currentGrip, 0);
fast.setGrip(NaN); fast.setGrip(Infinity); fast.update(NaN);
assert(Number.isFinite(fast.currentGrip));
left.myPaw.tag.object3D.updateMatrixWorld(true);
left.myPaw.tag.object3D.traverse(object => {
    assert(object.matrixWorld.elements.every(Number.isFinite), 'Non-finite transform');
    if (object.isMesh) assert([...object.geometry.attributes.position.array].every(Number.isFinite));
});
console.log('Paw checks passed: original open silhouette, mirrored grab, connected joints, clear pads, stable timing.');
console.log('Minimum grab pad-center separation:', minGrabPadSeparation.toFixed(3), 'model units (pad diameter 0.700).');
