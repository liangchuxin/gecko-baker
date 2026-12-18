let handPose;
let capture;
let hands = [];
async function setupHandPose(){
    handPose = await ml5.handPose();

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

    handPose.detectStart(capture, gotHands);
}

function getCapture(){
    return capture;
}

//main driver function for pose, returns an object of the format {left: ["pose type"], right: ["pose type"]}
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

//main driver function for motion, similarly to getHandPose returns an object of the format {left: ["motion type"], right:["motion type"]}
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
const FIST_ANGLE_THRESHOLD = 110;  //degrees, lower value means a tighter curl is necessary
const PALM_ANGLE_THRESHOLD = 150;  //degrees, higher values means straighter fingers are necessary
const MIN_HAND_CONFIDENCE = 0.7;   //threshold to ignore detections
const SWAP_HANDEDNESS = true;      //mirroring models labels to match actual hands

//keypoint indices for joints
const FINGER_JOINTS = {
    index:  [5, 6, 7],
    middle: [9, 10, 11],
    ring:   [13, 14, 15],
    pinky:  [17, 18, 19]
};

// angle between 3D vectors a-->b and b-->c
function angleAt(a, b, c) {
    //vector in 3D from middle joint on finger (aka PIP) to knuckle (aka MCP)
    const v1 = { x: a.x - b.x, y: a.y - b.y, z: (a.z || 0) - (b.z || 0) };
    //vector in 3D from PIP to top joint on finger (aka DIP)
    const v2 = { x: c.x - b.x, y: c.y - b.y, z: (c.z || 0) - (b.z || 0) };
    //finding the angle using angle between two vectors formula
    const dot = v1.x * v2.x + v1.y * v2.y + v1.z * v2.z;
    const mag = Math.hypot(v1.x, v1.y, v1.z) * Math.hypot(v2.x, v2.y, v2.z);
    if (mag === 0) return 180;
    const cos = Math.min(1, Math.max(-1, dot / mag));
    return Math.acos(cos) * 180 / Math.PI;
}

//returns "left" or "right" depending on hand
function handLabel(hand) {
    let label = (hand.handedness || "").toLowerCase();
    if (SWAP_HANDEDNESS) label = label === "left" ? "right" : "left";
    return label;
}

//returns angle of PIP joint for each finger, excluding thumb
function fingerAngles(hand) {
    //fallback to 2D
    const k = (hand.keypoints3D && hand.keypoints3D.length === 21) ? hand.keypoints3D : hand.keypoints;
    //use indices in FINGER_JOINTS as input to angleAt
    return Object.values(FINGER_JOINTS).map(([mcp, pip, dip]) => angleAt(k[mcp], k[pip], k[dip]));
}

//true if all fingers are curled 
function handIsFist(hand) {
    return fingerAngles(hand).every(a => a < FIST_ANGLE_THRESHOLD);
}

//true if all fingers are straight
function handIsPalm(hand) {
    return fingerAngles(hand).every(a => a > PALM_ANGLE_THRESHOLD);
}

//true if pointer is extended but all others are curled
function handIsChop(hand) {
    const [index, ...others] = fingerAngles(hand);  //index references pointer bc its first in FINGER_JOINTS
    return index > PALM_ANGLE_THRESHOLD && others.every(a => a < FIST_ANGLE_THRESHOLD);
}

//for use with handIsFist, handIsChop, handIsPalm
//a value in the output is 1 if the input function returned true and false otherwise
//index 0 in hte output in left hand and 1 is right hand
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

//returns object like {isFist: true/false, hand: [left, right]}, where hand[0] is 1 if the left hand was a fist. right hand is similar for hand[1]
function isFist(){
    const hand = detectPose(handIsFist);
    return { isFist: hand[0] === 1 || hand[1] === 1, hand };
}

//exactly like isFist
function isPalms(){
    const hand = detectPose(handIsPalm);
    return { isPalm: hand[0] === 1 || hand[1] === 1, hand };
}

//exactly like isFist
function isChop(){
    const hand = detectPose(handIsChop);
    return { isChop: hand[0] === 1 || hand[1] === 1, hand };
}

//MOTION functions

// Motion detection settings
const MOTION_WINDOW_MS = 250;      //window to measure movement in, so small changes don't mess up the bigger picture
const MOTION_THRESHOLD = 40;       //min pixel movement to count for up and down
const MOTION_DEPTH_THRESHOLD = 0.15; //min hand shrinkage/growth to count as forward and backward movement
const MOTION_LOST_FRAMES = 3;      // detections a hand can go missing before its tracking resets
const MOTION_HOLD_FRAMES = 4;      //false detections in a row before the movement is decided to be over
const MOTION_DEBUG = false;

// Circle detection settings
const CIRCLE_WINDOW_MS = 1500;
const CIRCLE_MIN_ANGLE = 300;
const CIRCLE_MIN_RADIUS = 30;
const CIRCLE_ROUNDNESS = 0.4;      
const CIRCLE_FLIP_DIRECTION = false; 

function newMotionState() {
    return {
        history: [], circleHistory: [], missing: 0,
        up: false, down: false, forward: false, backward: false, cw: false, ccw: false,
        upOff: 0, downOff: 0, forwardOff: 0, backwardOff: 0, cwOff: 0, ccwOff: 0
    };
}

// Per-hand motion tracking, updated once per detection from gotHands()
const motionState = { left: newMotionState(), right: newMotionState() };

//returns wrist position in pixels
function wristPos(hand) {
    const w = hand.wrist || hand.keypoints[0];
    return { x: w.x, y: w.y };
}

//average of distance between wrist and index knuckle, index knuckle and pinky knuckle, and pinky knuckle and wrist
//used to determine how big the hand looks
function handScale(hand) {
    const k = hand.keypoints;
    const d = (a, b) => Math.hypot(k[a].x - k[b].x, k[a].y - k[b].y);
    return (d(0, 5) + d(0, 17) + d(5, 17)) / 3;
}

//returns 0 if no circle in detected, or the angle of the path around the center if there is a revolution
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

//checks if the path is a circle by looking for the most recent sweep big enough to count
function recentCircleSweep(points) {
    let best = 0;
    for (let start = points.length - 3; start >= 0; start--) {
        const sweep = circleSweep(points.slice(start));
        if (Math.abs(sweep) >= CIRCLE_MIN_ANGLE) return sweep;
        if (Math.abs(sweep) > Math.abs(best)) best = sweep;
    }
    return best;
}

//a real gesture will have intermittent pauses and noise, wait a few frames of no motion before deciding the gesture is over
function holdDirection(state, dir, moving) {
    const offKey = dir + "Off";
    if (moving) { //if there is movement in the direction, turn it on
        state[dir] = true;
        state[offKey] = 0;
    } else if (state[dir]) {
        state[offKey]++; //if there's no movement, start counting
        if (state[offKey] >= MOTION_HOLD_FRAMES) {
            state[dir] = false; //only once there has been no movement for long enough does the detection stop
            state[offKey] = 0;
        }
    }
}

//sets opposite motions on or off (up/down, forward/back, clockwise/counterclockwise)
//a clear move in one direction cancels the other, its impossible to have both
function updateAxis(state, dirA, movingA, dirB, movingB) {
    if (movingA) { state[dirB] = false; state[dirB + "Off"] = 0; }//if moving one way, turn the opposite off
    if (movingB) { state[dirA] = false; state[dirA + "Off"] = 0; }//if moving the other way, turn the opposite off
    holdDirection(state, dirA, movingA);
    holdDirection(state, dirB, movingB);
}

//called for every new detection, measures movement from key points and calls the functions to set motions on and off
function updateMotion() {
    const now = performance.now();
    const visible = hands.filter(h => (h.confidence ?? 1) >= MIN_HAND_CONFIDENCE);

    for (const side of ["left", "right"]) {
        const state = motionState[side];
        const h = visible.find(v => handLabel(v) === side);

        //if there is no hand, wait a few frames before trying again
        if (!h) {
            state.missing++;
            if (state.missing > MOTION_LOST_FRAMES) motionState[side] = newMotionState();
            continue;
        }
        state.missing = 0;

        const pos = wristPos(h);
        const last = state.history[state.history.length - 1];

        //no change between this frame and the last frame
        if (last && last.x === pos.x && last.y === pos.y) continue;

        state.history.push({ t: now, x: pos.x, y: pos.y, scale: handScale(h) });//update history

        //keep the history in the current window
        while (state.history.length > 1 && now - state.history[0].t > MOTION_WINDOW_MS) {
            state.history.shift();
        }

        //a separate history for circles, which need more frames
        state.circleHistory.push({ t: now, x: pos.x, y: pos.y });
        while (state.circleHistory.length > 1 && now - state.circleHistory[0].t > CIRCLE_WINDOW_MS) {
            state.circleHistory.shift();
        }

        const oldest = state.history[0];
        const newest = state.history[state.history.length - 1];

        //checking up and down, difference in y between most recent frame and frame at the beginning of the window
        //detects bigger movements this way while ignoring small fluctuations in y
        const dy = newest.y - oldest.y;
        updateAxis(state, "up", dy < -MOTION_THRESHOLD, "down", dy > MOTION_THRESHOLD);

        //checking forward and back similarly 
        const dScale = oldest.scale > 0 ? (newest.scale - oldest.scale) / oldest.scale : 0;
        updateAxis(state, "forward", dScale > MOTION_DEPTH_THRESHOLD, "backward", dScale < -MOTION_DEPTH_THRESHOLD);

        //circles get turned off as soon as the movement stops
        const recentTravel = Math.hypot(newest.x - oldest.x, newest.y - oldest.y);
        let sweep = 0;
        if (recentTravel >= CIRCLE_MIN_RADIUS / 2) { //only counts if hand has traveled at least half of the min radius within the window
            sweep = -recentCircleSweep(state.circleHistory);
            if (CIRCLE_FLIP_DIRECTION) sweep = -sweep; //mirror to be the same direction as the player sees
        } else {
            state.circleHistory = state.circleHistory.slice(-1); //get rid of the history once movement has stopped
        }
        //keep it on if the sweep is large enough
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

//builds the expected object format for each motion
function motionResult(dir, key) {
    const hand = [motionState.left[dir] ? 1 : 0, motionState.right[dir] ? 1 : 0];
    return { [key]: hand[0] === 1 || hand[1] === 1, hand };
}

//returns an object {isMoveUp: true/false, hand:[left, right]}, similar to the outputs for poses where left == 1 if this motion is detected
function isMoveUp(){
    return motionResult("up", "isMoveUp");
}

// the rest of these are the same as isMoveUp
function isMoveDown(){
    return motionResult("down", "isMoveDown");
}

function isMoveForward(){
    return motionResult("forward", "isMoveForward");
}

function isMoveBackward(){
    return motionResult("backward", "isMoveBackward");
}

function isMoveCircleCW(){
    return motionResult("cw", "isMoveCircleCW");
}

function isMoveCircleCCW(){
    return motionResult("ccw", "isMoveCircleCCW");
}

function gotHands(results) {
    //save the output to the hands variable
    hands = results;
    //track hand movement once per detection
    updateMotion();
}