// Top view. Matter (x, y) maps to AFrameP5 (x, z).
class BowlMix {
  constructor(pieces, radius) {
    this.engine = Matter.Engine.create({ positionIterations: 8 });
    this.engine.gravity.y = 0;
    this.step = 0;
    this.pieces = pieces;

    // Build the rim from overlapping walls.
    const walls = [];
    const count = 24;
    const distance = radius * 1000 + 20;
    for (let i = 0; i < count; i++) {
      const a = (i * Math.PI * 2) / count;
      walls.push(
        Matter.Bodies.rectangle(
          distance * Math.cos(a),
          distance * Math.sin(a),
          40,
          2 * distance * Math.tan(Math.PI / count) + 6,
          { isStatic: true, angle: a, label: "rim" },
        ),
      );
    }
    this.stirRadius = 100;
    this.spoon = Matter.Bodies.circle(0, this.stirRadius, 38, {
      isStatic: true,
      label: "spoon",
    });
    Matter.Composite.add(this.engine.world, [...walls, this.spoon]);
    for (const piece of pieces) {
      const slice = piece.state === "chopped";
      const model = piece.model;
      piece.body = Matter.Bodies.circle(
        model.getX() * 1000,
        model.getZ() * 1000,
        piece.radius * 1000,
        {
          label: piece.state,
          frictionAir: slice ? 0.12 : 0.24,
          restitution: slice ? 0.38 : 0.08,
        },
      );
      Matter.Composite.add(this.engine.world, piece.body);
    }
  }

  // Fixed steps keep replays consistent.
  advance(progress, duration) {
    const dt = 1000 / 180;
    const steps = Math.round(duration / dt);
    const target = Math.floor(progress * steps);
    while (this.step < target) {
      this.step++;
      const a = (4 * Math.PI * this.step) / steps;
      Matter.Body.setPosition(
        this.spoon,
        { x: this.stirRadius * Math.sin(a), y: this.stirRadius * Math.cos(a) },
        true,
      );
      Matter.Engine.update(this.engine, dt);
    }
    for (const { body, model } of this.pieces) {
      model.setPosition(
        body.position.x / 1000,
        model.getY(),
        body.position.y / 1000,
      );
      model.setRotation(0, -degrees(body.angle), 0);
    }
    return { x: this.spoon.position.x / 1000, z: this.spoon.position.y / 1000 };
  }

  clear() {
    Matter.Composite.clear(this.engine.world, false);
    Matter.Engine.clear(this.engine);
  }
}
