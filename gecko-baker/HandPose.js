let handPose;
let capture;
let hands = [];

async function setupHandPose(onDetection) {
  handPose = await ml5.handPose();

  pixelDensity(1);
  capture = createCapture({
    video: {
      mandatory: {
        minWidth: 640,
        minHeight: 480,
        maxWidth: 640,
        maxHeight: 480,
      },
    },
    audio: false,
  });
  capture.hide();

  handPose.detectStart(capture, function (results) {
    gotHands(results);
    if (onDetection) onDetection();
  });
}

function getCapture() {
  return capture;
}

// Keep the most confident detection for each hand.
function selectHands(results) {
  const selected = { left: null, right: null };
  for (const hand of results) {
    const side = handLabel(hand);
    const confidence = hand.confidence ?? 1;
    if (!side || confidence < 0.7) continue;
    if (!selected[side] || confidence > (selected[side].confidence ?? 1)) {
      selected[side] = hand;
    }
  }
  return selected;
}

const poseHistory = { left: [], right: [] };
const stablePoses = { left: [], right: [] };
const rawPoses = { left: [], right: [] };

// Require 3 of the last 5 detections to agree.
function updatePoses(selected) {
  for (const side of ["left", "right"]) {
    const history = poseHistory[side];
    const detected = selected[side] ? classifyPose(selected[side]) : null;
    rawPoses[side] = detected ? [detected] : [];
    history.push(detected);
    if (history.length > 5) history.shift();

    stablePoses[side] = [];
    for (const pose of ["fist", "palm", "point"]) {
      const votes = history.filter((sample) => sample === pose).length;
      if (votes >= 3) {
        stablePoses[side] = [pose];
        break;
      }
    }
  }
}

function getHandPose() {
  return stablePoses;
}

function getHandMotion() {
  let up = isMoveUp();
  let down = isMoveDown();
  let forward = isMoveForward();
  let backward = isMoveBackward();
  let cw = isMoveCircleCW();
  let ccw = isMoveCircleCCW();

  let motion = { left: [], right: [] };
  if (up.hand[0] == 1) motion.left.push("up");
  if (down.hand[0] == 1) motion.left.push("down");
  if (forward.hand[0] == 1) motion.left.push("forward");
  if (backward.hand[0] == 1) motion.left.push("backward");
  if (cw.hand[0] == 1) motion.left.push("clockwise");
  if (ccw.hand[0] == 1) motion.left.push("counterclockwise");

  if (up.hand[1] == 1) motion.right.push("up");
  if (down.hand[1] == 1) motion.right.push("down");
  if (forward.hand[1] == 1) motion.right.push("forward");
  if (backward.hand[1] == 1) motion.right.push("backward");
  if (cw.hand[1] == 1) motion.right.push("clockwise");
  if (ccw.hand[1] == 1) motion.right.push("counterclockwise");

  return motion;
}

// Angle at joint b, in degrees.
function angleAt(a, b, c) {
  const v1 = { x: a.x - b.x, y: a.y - b.y, z: (a.z || 0) - (b.z || 0) };
  const v2 = { x: c.x - b.x, y: c.y - b.y, z: (c.z || 0) - (b.z || 0) };
  const dot = v1.x * v2.x + v1.y * v2.y + v1.z * v2.z;
  const mag = Math.hypot(v1.x, v1.y, v1.z) * Math.hypot(v2.x, v2.y, v2.z);
  if (mag === 0) return 180;
  const cos = Math.min(1, Math.max(-1, dot / mag));
  return (Math.acos(cos) * 180) / Math.PI;
}

// Mirror ml5's labels to match the player.
function handLabel(hand) {
  const label = (hand.handedness || "").toLowerCase();
  if (label === "left") return "right";
  if (label === "right") return "left";
  return null;
}

// ml5 landmarks for index, middle, ring and pinky.
function fingerAngles(hand) {
  let k = hand.keypoints;
  if (hand.keypoints3D && hand.keypoints3D.length === 21) k = hand.keypoints3D;
  return [
    angleAt(k[5], k[6], k[7]),
    angleAt(k[9], k[10], k[11]),
    angleAt(k[13], k[14], k[15]),
    angleAt(k[17], k[18], k[19]),
  ];
}

function classifyPose(hand) {
  const angles = fingerAngles(hand);
  if (angles.every((a) => a < 110)) return "fist";
  if (angles.every((a) => a > 150)) return "palm";

  // The pinky often curls less when pointing.
  const [index, middle, ring, pinky] = angles;
  if (index > 150 && middle < 110 && ring < 110 && pinky < 125) {
    return "point";
  }
  return null;
}

const MOTION_WINDOW_MS = 250;
const CIRCLE_MAX_GAP_MS = 220;
const CIRCLE_MIN_ANGLE = 300;
const CIRCLE_MIN_RADIUS = 30;

function newMotionState(circleHistory = []) {
  return {
    history: [],
    circleHistory,
    missing: 0,
    up: false,
    down: false,
    forward: false,
    backward: false,
    cw: false,
    ccw: false,
    upOff: 0,
    downOff: 0,
    forwardOff: 0,
    backwardOff: 0,
    cwOff: 0,
    ccwOff: 0,
  };
}

const motionState = { left: newMotionState(), right: newMotionState() };

function wristPos(hand) {
  const w = hand.wrist || hand.keypoints[0];
  return { x: w.x, y: w.y };
}

// Estimate palm size from the wrist and two knuckles.
function handScale(hand) {
  const k = hand.keypoints;
  const d = (a, b) => Math.hypot(k[a].x - k[b].x, k[a].y - k[b].y);
  return (d(0, 5) + d(0, 17) + d(5, 17)) / 3;
}

// Measure how far the wrist turns around the centre of its path.
function circleSweep(points) {
  if (points.length < 3) return 0;

  const cx = points.reduce((s, p) => s + p.x, 0) / points.length;
  const cy = points.reduce((s, p) => s + p.y, 0) / points.length;
  const radii = points.map((p) => Math.hypot(p.x - cx, p.y - cy));
  const meanRadius = radii.reduce((s, r) => s + r, 0) / radii.length;

  if (meanRadius < CIRCLE_MIN_RADIUS) return 0;
  if (Math.min(...radii) < meanRadius * 0.4) return 0;

  let sweep = 0;
  let prev = Math.atan2(points[0].y - cy, points[0].x - cx);
  for (let i = 1; i < points.length; i++) {
    const a = Math.atan2(points[i].y - cy, points[i].x - cx);
    let d = a - prev;
    if (d > Math.PI) d -= 2 * Math.PI; // wrap to (-180, 180]
    if (d <= -Math.PI) d += 2 * Math.PI;
    sweep += d;
    prev = a;
  }
  return (sweep * 180) / Math.PI;
}

// Check the most recent points first.
function recentCircleSweep(points) {
  let best = 0;
  for (let start = points.length - 3; start >= 0; start--) {
    const sweep = circleSweep(points.slice(start));
    if (Math.abs(sweep) >= CIRCLE_MIN_ANGLE) return sweep;
    if (Math.abs(sweep) > Math.abs(best)) best = sweep;
  }
  return best;
}

// Wait four quiet frames before clearing a direction.
function holdDirection(state, dir, moving) {
  const offKey = dir + "Off";
  if (moving) {
    state[dir] = true;
    state[offKey] = 0;
  } else if (state[dir]) {
    state[offKey]++;
    if (state[offKey] >= 4) {
      state[dir] = false;
      state[offKey] = 0;
    }
  }
}

// A reversal cancels the previous direction immediately.
function updateAxis(state, dirA, movingA, dirB, movingB) {
  if (movingA) {
    state[dirB] = false;
    state[dirB + "Off"] = 0;
  }
  if (movingB) {
    state[dirA] = false;
    state[dirA + "Off"] = 0;
  }
  holdDirection(state, dirA, movingA);
  holdDirection(state, dirB, movingB);
}

function updateMotion(selected) {
  const now = performance.now();

  for (const side of ["left", "right"]) {
    const state = motionState[side];
    const h = selected[side];

    const last = state.circleHistory[state.circleHistory.length - 1];
    if (!h) {
      state.missing++;
      if (state.missing > 3) {
        const recent = last && now - last.t < CIRCLE_MAX_GAP_MS;
        motionState[side] = newMotionState(recent ? state.circleHistory : []);
      }
      continue;
    }
    state.missing = 0;

    const pos = wristPos(h);
    state.history.push({ t: now, x: pos.x, y: pos.y, scale: handScale(h) });

    while (
      state.history.length > 1 &&
      now - state.history[0].t > MOTION_WINDOW_MS
    ) {
      state.history.shift();
    }

    // Start a new path after a gap or a sudden jump.
    if (
      last &&
      (now - last.t >= CIRCLE_MAX_GAP_MS ||
        Math.hypot(pos.x - last.x, pos.y - last.y) >= 90)
    ) {
      state.circleHistory = [];
      state.cw = state.ccw = false;
      state.cwOff = state.ccwOff = 0;
    }
    state.circleHistory.push({ t: now, x: pos.x, y: pos.y });
    while (
      state.circleHistory.length > 1 &&
      now - state.circleHistory[0].t > 1500
    ) {
      state.circleHistory.shift();
    }

    const oldest = state.history[0];
    const newest = state.history[state.history.length - 1];

    // Screen y increases downward.
    const dy = newest.y - oldest.y;
    updateAxis(state, "up", dy < -40, "down", dy > 40);

    // A 15% change in palm size signals a push or pull.
    const dScale =
      oldest.scale > 0 ? (newest.scale - oldest.scale) / oldest.scale : 0;
    updateAxis(state, "forward", dScale > 0.15, "backward", dScale < -0.15);

    // A short tracking gap can split a circle.
    const circleStart =
      state.circleHistory[0].t < oldest.t
        ? state.circleHistory.find((p) => now - p.t <= MOTION_WINDOW_MS)
        : oldest;
    const recentTravel = Math.hypot(
      newest.x - circleStart.x,
      newest.y - circleStart.y,
    );
    let sweep = 0;
    if (recentTravel >= CIRCLE_MIN_RADIUS / 2) {
      sweep = -recentCircleSweep(state.circleHistory);
    } else {
      state.circleHistory = state.circleHistory.slice(-1);
    }
    const keepAngle = CIRCLE_MIN_ANGLE * 0.75;
    const circlingCW =
      sweep > CIRCLE_MIN_ANGLE || (state.cw && sweep > keepAngle);
    const circlingCCW =
      sweep < -CIRCLE_MIN_ANGLE || (state.ccw && sweep < -keepAngle);
    updateAxis(state, "cw", circlingCW, "ccw", circlingCCW);
  }
}

// Hand order is [left, right].
function motionResult(dir, key) {
  const hand = [motionState.left[dir] ? 1 : 0, motionState.right[dir] ? 1 : 0];
  return { [key]: hand[0] === 1 || hand[1] === 1, hand };
}

function isMoveUp() {
  return motionResult("up", "isMoveUp");
}

function isMoveDown() {
  return motionResult("down", "isMoveDown");
}

function isMoveForward() {
  return motionResult("forward", "isMoveForward");
}

function isMoveBackward() {
  return motionResult("backward", "isMoveBackward");
}

function isMoveCircleCW() {
  return motionResult("cw", "isMoveCircleCW");
}

function isMoveCircleCCW() {
  return motionResult("ccw", "isMoveCircleCCW");
}

function gotHands(results) {
  hands = results;
  const selected = selectHands(results);
  updatePoses(selected);
  updateMotion(selected);
}
