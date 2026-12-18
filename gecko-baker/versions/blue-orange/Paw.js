// Original sphere-and-cylinder paw design by the project team.
class Paw {
  constructor(hand) {
    this.hand = hand;
    this.heldIngredient = false;
    this.myPaw = new AFrameP5.Container3D({});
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
        ...kitchenMaterial(KITCHEN_COLORS.pawSkin, { roughness: 0.85 }),
      }),
    );
    this.model.addChild(create_finger(-1, 0, 90, 2.25));
    this.model.addChild(create_finger(-1, 1, 45, 1.75));
    this.model.addChild(create_finger(0, 1, 0, 2.25));
    this.model.addChild(create_finger(1, 1, -45, 1.75));
    this.model.addChild(create_finger(1, 0, -90, 2.25));
    this.gripPoint = new AFrameP5.Container3D({ x: 0, y: 0.025, z: -0.055 });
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

  update() {
    // The first layout pass only displays the paws. Grabbing comes next.
  }
}

function create_finger(x, y, rot, height) {
  const finger = new AFrameP5.Cylinder({
    x: x,
    y: y,
    z: 0,
    ...kitchenMaterial(KITCHEN_COLORS.pawSkin, { roughness: 0.85 }),
    rotationZ: rot,
    radius: 0.35,
    height: height,
  });
  finger.addChild(
    new AFrameP5.Sphere({
      x: 0,
      y: height / 2,
      z: 0,
      ...kitchenMaterial(KITCHEN_COLORS.pawPads, { roughness: 0.85 }),
      radius: 0.35,
    }),
  );
  return finger;
}
