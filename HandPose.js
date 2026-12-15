//accounting for left and right hands
let handPose;
let capture;
let hands = [];
async function setupHandPose(){
    // Load the handPose model
    handPose = await ml5.handPose();

    // Create the video and hide it
    pixelDensity(1);
    capture = createCapture({
        video: {
            mandatory: {
                minWidth: 640,
                minHeight: 480,
                maxWidth: 640,
                maxHeight: 480
            }
        },
        audio: false
    });
    capture.hide();

    // start detecting hands from the webcam video
    handPose.detectStart(capture, gotHands);
}

function getCapture(){
    return capture;
}

//main driver function
function getHandPose(){
    let fist = isFist();
    let palm = isPalms();
    let point = isChop();

    let pose = {left: [], right: []}
    if(fist.hand[0] == 1) pose.left.push("fist")
    if(palm.hand[0] == 1) pose.left.push("palm")
    if(point.hand[0] == 1) pose.left.push("point")

    if(fist.hand[1] == 1) pose.right.push("fist")
    if(palm.hand[1] == 1) pose.right.push("palm")
    if(point.hand[1] == 1) pose.right.push("point")
    return pose
}

function getHandMotion(){
    let up = isMoveUp();
    let down = isMoveDown();
    let forward = isMoveForward();
    let backward = isMoveBackward();
    let cw = isMoveCircleCW();
    let ccw = isMoveCircleCCW();

    let motion = {left: [], right: []}
    if(up.hand[0] == 1) motion.left.push("up");
    if(down.hand[0] == 1) motion.left.push("down");
    if(forward.hand[0] == 1) motion.left.push("forward")
    if(backward.hand[0] == 1) motion.left.push("backward")
    if(cw.hand[0] == 1) motion.left.push("clockwise")
    if(ccw.hand[0] == 1) motion.left.push("counterclockwise")

    if(up.hand[1] == 1) motion.right.push("up");
    if(down.hand[1] == 1) motion.right.push("down");
    if(forward.hand[1] == 1) motion.right.push("forward")
    if(backward.hand[1] == 1) motion.right.push("backward")
    if(cw.hand[1] == 1) motion.right.push("clockwise")
    if(ccw.hand[1] == 1) motion.right.push("counterclockwise")

    return motion;
}

//POSE functions

// Pose detection settings
const FIST_ANGLE_THRESHOLD = 110;  // degrees; a PIP joint bent tighter than this counts as curled (straight ≈ 180)
const PALM_ANGLE_THRESHOLD = 150;  // degrees; a PIP joint straighter than this counts as extended
const MIN_HAND_CONFIDENCE = 0.7;   // ignore low-confidence detections
const SWAP_HANDEDNESS = true;      // mirrors ml5's labels so "left"/"right" match your actual hands

// Keypoint indices [MCP, PIP, DIP] for each of the four fingers
const FINGER_JOINTS = {
    index:  [5, 6, 7],
    middle: [9, 10, 11],
    ring:   [13, 14, 15],
    pinky:  [17, 18, 19]
};

// Angle ABC in degrees, where b is the joint
function angleAt(a, b, c) {
    const v1 = { x: a.x - b.x, y: a.y - b.y, z: (a.z || 0) - (b.z || 0) };
    const v2 = { x: c.x - b.x, y: c.y - b.y, z: (c.z || 0) - (b.z || 0) };
    const dot = v1.x * v2.x + v1.y * v2.y + v1.z * v2.z;
    const mag = Math.hypot(v1.x, v1.y, v1.z) * Math.hypot(v2.x, v2.y, v2.z);
    if (mag === 0) return 180;
    const cos = Math.min(1, Math.max(-1, dot / mag));
    return Math.acos(cos) * 180 / Math.PI;
}

// "left" or "right" from ml5's handedness label
function handLabel(hand) {
    let label = (hand.handedness || "").toLowerCase();
    if (SWAP_HANDEDNESS) label = label === "left" ? "right" : "left";
    return label;
}

// Bend angle at the PIP joint of each of the four fingers (≈180 straight, smaller = more curled)
function fingerAngles(hand) {
    // 3D keypoints handle tilted hands better; fall back to 2D if they are missing
    const k = (hand.keypoints3D && hand.keypoints3D.length === 21) ? hand.keypoints3D : hand.keypoints;
    return Object.values(FINGER_JOINTS).map(([mcp, pip, dip]) => angleAt(k[mcp], k[pip], k[dip]));
}

// True if all four fingers are curled
function handIsFist(hand) {
    return fingerAngles(hand).every(a => a < FIST_ANGLE_THRESHOLD);
}

// True if all four fingers are extended
function handIsPalm(hand) {
    return fingerAngles(hand).every(a => a > PALM_ANGLE_THRESHOLD);
}

// True if the index finger is extended and the other three fingers are curled
function handIsChop(hand) {
    const [index, ...others] = fingerAngles(hand);  // order: index, middle, ring, pinky
    return index > PALM_ANGLE_THRESHOLD && others.every(a => a < FIST_ANGLE_THRESHOLD);
}

// Runs a per-hand test on each visible hand and returns [left, right],
// where each slot is 1 if that hand is visible and passes the test, otherwise 0.
function detectPose(testFn) {
    const visible = hands.filter(h => (h.confidence ?? 1) >= MIN_HAND_CONFIDENCE);
    const hand = [0, 0];

    for (const h of visible) {
        if (!testFn(h)) continue;
        const label = handLabel(h);
        if (label === "left") hand[0] = 1;
        else if (label === "right") hand[1] = 1;
    }

    return hand;
}

// Returns { isFist: true/false, hand: [left, right] }
// isFist is true if either hand is a fist.
function isFist(){
    const hand = detectPose(handIsFist);
    return { isFist: hand[0] === 1 || hand[1] === 1, hand };
}

// Returns { isPalm: true/false, hand: [left, right] }
// isPalm is true if either hand is an open palm (all four fingers extended).
function isPalms(){
    const hand = detectPose(handIsPalm);
    return { isPalm: hand[0] === 1 || hand[1] === 1, hand };
}

// Returns { isChop: true/false, hand: [left, right] }
// isChop is true if either hand is pointing with the index finger.
function isChop(){
    const hand = detectPose(handIsChop);
    return { isChop: hand[0] === 1 || hand[1] === 1, hand };
}

//MOTION functions

// Motion detection settings
const MOTION_WINDOW_MS = 250;      // how far back (in ms) to look when measuring movement
const MOTION_THRESHOLD = 40;       // pixels the wrist must travel up/down within the window to count as moving
const MOTION_DEPTH_THRESHOLD = 0.15; // fraction the hand must grow/shrink within the window to count as forward/backward (0.15 = 15%)
const MOTION_LOST_FRAMES = 3;      // detections a hand can go missing before its tracking resets
const MOTION_HOLD_FRAMES = 4;      // detections in a row without movement before a motion turns off
const MOTION_DEBUG = false;        // true = log movement for each hand to the console

// Circle detection settings
const CIRCLE_WINDOW_MS = 1500;     // how far back (in ms) to look for a circle; one loop must fit inside this
const CIRCLE_MIN_ANGLE = 300;      // degrees the wrist must sweep around the centre to count (360 = one full loop)
const CIRCLE_MIN_RADIUS = 30;      // pixels; smaller circles are ignored
const CIRCLE_ROUNDNESS = 0.4;      // 0-1; the path's closest point to the centre must be at least this fraction
                                   // of the average radius (filters out back-and-forth lines through the centre)
const CIRCLE_FLIP_DIRECTION = false; // set true if clockwise and counter-clockwise come out backwards

function newMotionState() {
    return {
        history: [], circleHistory: [], missing: 0,
        up: false, down: false, forward: false, backward: false, cw: false, ccw: false,
        upOff: 0, downOff: 0, forwardOff: 0, backwardOff: 0, cwOff: 0, ccwOff: 0
    };
}

// Per-hand motion tracking, updated once per detection from gotHands()
const motionState = { left: newMotionState(), right: newMotionState() };

// Wrist position in pixels
function wristPos(hand) {
    const w = hand.wrist || hand.keypoints[0];
    return { x: w.x, y: w.y };
}

// How big the hand looks on screen, in pixels: the average length of the palm triangle
// (wrist, index knuckle, pinky knuckle). It grows as the hand moves toward the camera.
function handScale(hand) {
    const k = hand.keypoints;
    const d = (a, b) => Math.hypot(k[a].x - k[b].x, k[a].y - k[b].y);
    return (d(0, 5) + d(0, 17) + d(5, 17)) / 3;
}

// Signed angle (degrees) the path sweeps around its own centre.
// Positive = clockwise as drawn on the camera image (canvas y grows downward).
// Returns 0 if the path is too small or not round enough to be a circle.
function circleSweep(points) {
    if (points.length < 3) return 0;

    const cx = points.reduce((s, p) => s + p.x, 0) / points.length;
    const cy = points.reduce((s, p) => s + p.y, 0) / points.length;
    const radii = points.map(p => Math.hypot(p.x - cx, p.y - cy));
    const meanRadius = radii.reduce((s, r) => s + r, 0) / radii.length;

    if (meanRadius < CIRCLE_MIN_RADIUS) return 0;
    if (Math.min(...radii) < meanRadius * CIRCLE_ROUNDNESS) return 0;

    let sweep = 0;
    let prev = Math.atan2(points[0].y - cy, points[0].x - cx);
    for (let i = 1; i < points.length; i++) {
        const a = Math.atan2(points[i].y - cy, points[i].x - cx);
        let d = a - prev;
        if (d > Math.PI) d -= 2 * Math.PI;      // wrap to (-180, 180]
        if (d <= -Math.PI) d += 2 * Math.PI;
        sweep += d;
        prev = a;
    }
    return sweep * 180 / Math.PI;
}

// Looks for a circle in the most recent part of the path: tries starting points further and
// further back and returns the first sweep big enough to count (or the biggest one found).
// This way, older movement before the circle doesn't hide it.
function recentCircleSweep(points) {
    let best = 0;
    for (let start = points.length - 3; start >= 0; start--) {
        const sweep = circleSweep(points.slice(start));
        if (Math.abs(sweep) >= CIRCLE_MIN_ANGLE) return sweep;
        if (Math.abs(sweep) > Math.abs(best)) best = sweep;
    }
    return best;
}

// Turns a direction on as soon as raw movement is seen, and only turns it off
// after MOTION_HOLD_FRAMES detections in a row without that movement.
function holdDirection(state, dir, moving) {
    const offKey = dir + "Off";
    if (moving) {
        state[dir] = true;
        state[offKey] = 0;
    } else if (state[dir]) {
        state[offKey]++;
        if (state[offKey] >= MOTION_HOLD_FRAMES) {
            state[dir] = false;
            state[offKey] = 0;
        }
    }
}

// Applies one pair of opposite directions (e.g. up/down). A clear move one way
// cancels the other straight away, then both go through the hold logic.
function updateAxis(state, dirA, movingA, dirB, movingB) {
    if (movingA) { state[dirB] = false; state[dirB + "Off"] = 0; }
    if (movingB) { state[dirA] = false; state[dirA + "Off"] = 0; }
    holdDirection(state, dirA, movingA);
    holdDirection(state, dirB, movingB);
}

// Called on every new detection. Measures how far each wrist has moved
// vertically, and how much each hand has grown or shrunk, over the last MOTION_WINDOW_MS.
function updateMotion() {
    const now = performance.now();
    const visible = hands.filter(h => (h.confidence ?? 1) >= MIN_HAND_CONFIDENCE);

    for (const side of ["left", "right"]) {
        const state = motionState[side];
        const h = visible.find(v => handLabel(v) === side);

        // Hand missing: allow a short gap before resetting
        if (!h) {
            state.missing++;
            if (state.missing > MOTION_LOST_FRAMES) motionState[side] = newMotionState();
            continue;
        }
        state.missing = 0;

        const pos = wristPos(h);
        const last = state.history[state.history.length - 1];

        // Repeated camera frame (identical position): skip it
        if (last && last.x === pos.x && last.y === pos.y) continue;

        state.history.push({ t: now, x: pos.x, y: pos.y, scale: handScale(h) });

        // Keep only samples inside the time window
        while (state.history.length > 1 && now - state.history[0].t > MOTION_WINDOW_MS) {
            state.history.shift();
        }

        // Circles need a longer history
        state.circleHistory.push({ t: now, x: pos.x, y: pos.y });
        while (state.circleHistory.length > 1 && now - state.circleHistory[0].t > CIRCLE_WINDOW_MS) {
            state.circleHistory.shift();
        }

        const oldest = state.history[0];
        const newest = state.history[state.history.length - 1];

        // Up/down: net vertical movement (canvas y grows downward, so negative = up)
        const dy = newest.y - oldest.y;
        updateAxis(state, "up", dy < -MOTION_THRESHOLD, "down", dy > MOTION_THRESHOLD);

        // Forward/backward: relative change in apparent hand size (bigger = closer to the camera)
        const dScale = oldest.scale > 0 ? (newest.scale - oldest.scale) / oldest.scale : 0;
        updateAxis(state, "forward", dScale > MOTION_DEPTH_THRESHOLD, "backward", dScale < -MOTION_DEPTH_THRESHOLD);

        // Circles: the camera image isn't mirrored, so a clockwise circle from your point of view
        // shows up counter-clockwise on the image. Flip the sign so CW means CW for you.
        // Only counts while the hand is still moving (it has travelled at least half of
        // CIRCLE_MIN_RADIUS within MOTION_WINDOW_MS), so the result turns off soon after you stop.
        const recentTravel = Math.hypot(newest.x - oldest.x, newest.y - oldest.y);
        let sweep = 0;
        if (recentTravel >= CIRCLE_MIN_RADIUS / 2) {
            sweep = -recentCircleSweep(state.circleHistory);
            if (CIRCLE_FLIP_DIRECTION) sweep = -sweep;
        } else {
            // Hand has stopped: forget the old path so it can't combine with the next movement
            state.circleHistory = state.circleHistory.slice(-1);
        }
        // Once a circle is detected, keep it on while the sweep stays above 75% of CIRCLE_MIN_ANGLE
        const keepAngle = CIRCLE_MIN_ANGLE * 0.75;
        const circlingCW  = sweep >  CIRCLE_MIN_ANGLE || (state.cw  && sweep >  keepAngle);
        const circlingCCW = sweep < -CIRCLE_MIN_ANGLE || (state.ccw && sweep < -keepAngle);
        updateAxis(state, "cw", circlingCW, "ccw", circlingCCW);

        if (MOTION_DEBUG) {
            console.log(`${side}: dy=${dy.toFixed(1)} dScale=${(dScale * 100).toFixed(1)}% sweep=${sweep.toFixed(0)}° ` +
                `up=${state.up} down=${state.down} forward=${state.forward} backward=${state.backward} ` +
                `cw=${state.cw} ccw=${state.ccw}`);
        }
    }
}

// Builds { [key]: true/false, hand: [left, right] } for one motion direction
function motionResult(dir, key) {
    const hand = [motionState.left[dir] ? 1 : 0, motionState.right[dir] ? 1 : 0];
    return { [key]: hand[0] === 1 || hand[1] === 1, hand };
}

// Returns { isMoveUp: true/false, hand: [left, right] }
function isMoveUp(){
    return motionResult("up", "isMoveUp");
}

// Returns { isMoveDown: true/false, hand: [left, right] }
function isMoveDown(){
    return motionResult("down", "isMoveDown");
}

// Returns { isMoveForward: true/false, hand: [left, right] }
// Forward = toward the camera (the hand gets bigger on screen).
function isMoveForward(){
    return motionResult("forward", "isMoveForward");
}

// Returns { isMoveBackward: true/false, hand: [left, right] }
// Backward = away from the camera (the hand gets smaller on screen).
function isMoveBackward(){
    return motionResult("backward", "isMoveBackward");
}

// Returns { isMoveCircleCW: true/false, hand: [left, right] }
// Clockwise as seen by the person moving their hand.
function isMoveCircleCW(){
    return motionResult("cw", "isMoveCircleCW");
}

// Returns { isMoveCircleCCW: true/false, hand: [left, right] }
// Counter-clockwise as seen by the person moving their hand.
function isMoveCircleCCW(){
    return motionResult("ccw", "isMoveCircleCCW");
}

function gotHands(results) {
    // save the output to the hands variable
    hands = results;
    // track hand movement once per detection
    updateMotion();
}