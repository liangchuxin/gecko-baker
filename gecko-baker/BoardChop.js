// Side view in millimetres, with Y pointing down.
class BoardChop {
  // Knife contact times.
  static firstHit = 0.36;
  static secondHit = 0.64;

  constructor(key, duration) {
    const engine = Matter.Engine.create({ positionIterations: 8 });
    engine.gravity.scale = 0.0098;
    const { Bodies, Body, Composite } = Matter;
    const fixed = { isStatic: true, friction: 0.7 };
    Composite.add(engine.world, [
      Bodies.rectangle(30, 15, 700, 30, fixed),
      Bodies.rectangle(-276, -100, 20, 240, fixed),
      Bodies.rectangle(347, -100, 20, 240, fixed),
    ]);

    this.slices = [];
    const bodies = [];
    let depth = random(-0.06, 0.06);
    for (let i = 0; i < 6; i++) {
      const radius = key === "carrot" ? 64 - 4 * i : 64;
      const side = i < 3 ? -1 : 1;
      const x = 35 + (i - 2.5) * 69;
      const lean = random([-1, 1]);
      const angle = lean * random(1.08, 1.35);
      const body = Bodies.rectangle(x, -radius - 6, radius * 2, radius * 0.44, {
        angle,
        restitution: 0.22,
        friction: 0.68,
        frictionAir: 0.028,
      });
      Body.setVelocity(body, {
        x: side * random(-1.5, 6.5),
        y: -random(5, 17),
      });
      Body.setAngularVelocity(body, -lean * random(0.035, 0.17));
      bodies.push(body);
      depth = constrain(depth + random(-0.075, 0.075), -0.105, 0.12);
      this.slices.push({
        size: radius / 1000,
        yaw: -lean * random(8, 38),
        depth,
      });
    }
    Composite.add(engine.world, bodies);

    // Save the cut for replay.
    this.frames = [];
    const dt = 1000 / 120;
    const steps = Math.ceil((duration * (1 - BoardChop.firstHit)) / dt);
    const second = Math.round(
      (duration * (BoardChop.secondHit - BoardChop.firstHit)) / dt,
    );
    for (let i = 0; i <= steps; i++) {
      const frame = [];
      for (const body of bodies) {
        frame.push({
          x: body.position.x / 1000,
          y: -body.position.y / 1000,
          roll: -degrees(body.angle),
        });
      }
      this.frames.push(frame);
      if (i === steps) break;
      // Second hit at x = 83 mm.
      if (i === second) {
        for (const body of bodies) {
          if (Math.abs(body.position.x - 83) > 95) continue;
          Body.setVelocity(body, { x: random(-3, 4), y: -random(3, 9) });
          Body.setAngularVelocity(body, random(-0.095, 0.095));
        }
      }
      Matter.Engine.update(engine, dt);
    }
    Composite.clear(engine.world, false);
    Matter.Engine.clear(engine);
  }

  show(models, t) {
    const progress = constrain(
      (t - BoardChop.firstHit) / (1 - BoardChop.firstHit),
      0,
      1,
    );
    const frame = this.frames[Math.round(progress * (this.frames.length - 1))];
    const spread = 1 - (1 - progress) ** 5;
    for (let i = 0; i < models.length; i++) {
      const slice = this.slices[i];
      const pose = frame[i];
      models[i].setPosition(pose.x, pose.y, slice.depth * spread);
      models[i].setRotation(0, slice.yaw * spread, pose.roll);
    }
  }
}
