// Original sphere-and-cylinder paw design by the project team.

// Angles describe a relaxed cup, rather than a clenched fist. The first finger
// is the inward-facing side digit; mirroring the fan gives the other hand.
const PAW_FINGER_POSES = [
  { openFan: 90, grabFan: 100, reach: 2.125, rootCurl: 49, tipCurl: 47 },
  {
    openFan: 45,
    grabFan: 43,
    reach: Math.SQRT2 + 0.875,
    rootCurl: 37,
    tipCurl: 49,
  },
  { openFan: 0, grabFan: 0, reach: 2.125, rootCurl: 34, tipCurl: 53 },
  {
    openFan: -45,
    grabFan: -43,
    reach: Math.SQRT2 + 0.875,
    rootCurl: 38,
    tipCurl: 48,
  },
  { openFan: -90, grabFan: -83, reach: 2.125, rootCurl: 42, tipCurl: 45 },
];

class Paw {
  constructor(hand) {
    this.hand = hand;
    this.heldIngredient = false;
    this.pose = "open";
    this.targetGrip = 0;
    this.currentGrip = 0;
    this.transitionStart = 0;
    this.transitionElapsed = 0;
    this.transitionDuration = 180;
    this.myPaw = new AFrameP5.Container3D({});
    this.myPaw.tag.dataset.pawHand = hand;
    this.myPaw.tag.dataset.pawPose = "open";
    this.myPaw.tag.dataset.grip = "0.000";
    // Scale only the visual model: held tools can use the unscaled gripPoint.
    this.model = new AFrameP5.Container3D({
      scaleX: 0.065,
      scaleY: 0.065,
      scaleZ: 0.065,
    });
    this.myPaw.addChild(this.model);
    this.model.addChild(
      new AFrameP5.Sphere({
        x: 0,
        y: 0,
        z: 0,
        red: 154,
        green: 205,
        blue: 50,
      }),
    );
    const mirror = hand === "left" ? -1 : 1;
    this.fingers = PAW_FINGER_POSES.map(function (profile) {
      return new PawFinger(profile, mirror);
    });
    for (const finger of this.fingers) this.model.addChild(finger.frame);
    // Keep held items in front of the palm, outside its 6.5 cm radius.
    this.gripPoint = new AFrameP5.Container3D({ x: 0, y: 0.025, z: -0.12 });
    this.myPaw.addChild(this.gripPoint);
    this.mount(false);
  }

  mount(inVR) {
    const side = this.hand === "left" ? -1 : 1;
    if (inVR) {
      world.removeFromHUD(this.myPaw);
      this.myPaw.setRotation(-65, 0, side * -10);
      world.addToController({
        controller: this.hand,
        entity: this.myPaw,
        x: 0,
        y: 0,
        z: -0.025,
      });
      this.myPaw.show();
    } else {
      this.myPaw.setRotation(-35, 0, side * -12);
      world.addToHUD(this.myPaw, side * 0.29, -0.25, -0.62);
    }
  }

  // Put a copy of an ingredient in this paw and close it. The kitchen's own
  // item is not touched. Pass null to close the paw without a model.
  holdIngredient(modelName) {
    this.removeHeldCopy();
    if (modelName) {
      const asset = createIngredientAsset(modelName);
      const grip = asset.gripPoint;
      // Food is vertical through the hand. Keep its original scene size and
      // move larger pieces forward just enough to clear the palm surface.
      const palmRadius = 0.065;
      const anchorDepth = -this.gripPoint.tag.object3D.position.z;
      const clearance = Math.max(
        0,
        palmRadius + asset.dimensions.height / 2 - anchorDepth,
      );
      asset.model.setRotation(-90, 0, 0);
      asset.model.setPosition(-grip.x, -grip.z, grip.y - clearance);
      this.gripPoint.addChild(asset.model);
      this.heldIngredient = asset;
      this.myPaw.tag.dataset.heldIngredient = modelName;
    }
    this.setPose("grab");
  }

  // Remove the held copy (if any) and open the paw.
  releaseIngredient() {
    this.removeHeldCopy();
    this.setPose("open");
  }

  removeHeldCopy() {
    if (this.heldIngredient) {
      this.gripPoint.removeChild(this.heldIngredient.model);
    }
    this.heldIngredient = false;
    delete this.myPaw.tag.dataset.heldIngredient;
  }

  setPose(name) {
    if (name !== "open" && name !== "grab")
      throw new Error("Unknown paw pose: " + name);
    this.setGrip(name === "grab" ? 1 : 0);
  }

  // 0 is the original spread paw; 1 is the generic cupped grab. Intermediate
  // values can later be driven by a controller squeeze or ingredient size.
  setGrip(amount) {
    if (!Number.isFinite(amount)) return;
    const target = Math.max(0, Math.min(1, amount));
    if (target === this.targetGrip) return;
    this.targetGrip = target;
    this.pose = target === 0 ? "open" : "grab";
    this.transitionStart = this.currentGrip;
    this.transitionElapsed = 0;
    this.myPaw.tag.dataset.pawPose = this.pose;
  }

  update(deltaMs) {
    if (this.currentGrip === this.targetGrip) return;
    const frameTime = Number.isFinite(deltaMs)
      ? deltaMs
      : typeof deltaTime === "number" && Number.isFinite(deltaTime)
        ? deltaTime
        : 1000 / 60;
    this.transitionElapsed = Math.min(
      this.transitionDuration,
      this.transitionElapsed + Math.max(0, frameTime),
    );
    const t = this.transitionElapsed / this.transitionDuration;
    const eased = t * t * (3 - 2 * t);
    this.currentGrip =
      t === 1
        ? this.targetGrip
        : this.transitionStart +
          (this.targetGrip - this.transitionStart) * eased;
    for (const finger of this.fingers) finger.setGrip(this.currentGrip);
    this.myPaw.tag.dataset.grip = this.currentGrip.toFixed(3);
  }
}

class PawFinger {
  constructor(profile, mirror) {
    this.profile = profile;
    this.mirror = mirror;
    this.rootRadius = 0.2;
    const length = profile.reach - this.rootRadius;
    this.segmentLengths = [length * 0.56, length * 0.44];
    this.frame = new AFrameP5.Container3D({});
    // Palm -> fan rotation -> root joint -> first phalanx -> middle joint
    // -> second phalanx / toe pad. Rotating a joint moves its descendants.
    this.rootJoint = new AFrameP5.Container3D({ y: this.rootRadius });
    this.middleJoint = new AFrameP5.Container3D({ y: this.segmentLengths[0] });
    this.frame.addChild(this.rootJoint);
    this.addSegment(this.rootJoint, this.segmentLengths[0]);
    this.rootJoint.addChild(this.middleJoint);
    this.tip = this.addSegment(this.middleJoint, this.segmentLengths[1]);
    this.setGrip(0);
  }

  addSegment(joint, length) {
    const color = { red: 154, green: 205, blue: 50 };
    joint.addChild(
      new AFrameP5.Cylinder({
        y: length / 2,
        height: length,
        radius: 0.35,
        ...color,
      }),
    );
    const end = new AFrameP5.Sphere({ y: length, radius: 0.35, ...color });
    joint.addChild(end);
    return end;
  }

  setGrip(amount) {
    const p = this.profile;
    this.frame.setRotation(
      0,
      0,
      this.mirror * (p.openFan + (p.grabFan - p.openFan) * amount),
    );
    // Negative local X rotation curls toward -Z, the palm's gripping side.
    this.rootJoint.setRotation(-p.rootCurl * amount, 0, 0);
    this.middleJoint.setRotation(-p.tipCurl * amount, 0, 0);
  }
}
