// Gesture recognition: turns HandPose.js detections into named game actions.
// HandPose.js reports what each hand is doing. This file decides which
// gesture that is. What a gesture *does* is set in sketch.js with onGesture().

const GESTURE_SETTINGS = {
  // A pose counts as held if it was seen this recently. Pose detection can
  // flicker while a hand moves quickly, especially toward the camera.
  poseGraceMs: 200,
  // After a gesture fires, ignore it for this long so one push can't fire twice.
  cooldownMs: 600,
  // Gestures in a group wait this long after one starts matching, then only the
  // highest-priority gesture seen in that time fires. Hands rarely start moving
  // on the same frame, so this stops a two-hand push firing a one-hand gesture.
  groupWindowMs: 200,
  // On-screen readout of detected poses, motions and gesture matches.
  showDebug: true,
};

// What each hand must do for each gesture. To change a gesture, edit it here.
//   pose:    a pose name, a list of accepted poses, or null for any pose.
//   motions: a list of motions, any one of which counts, or null for none needed.
//   trigger: "once" fires a single time each time the gesture starts. The
//            gesture must stop matching before it can fire again.
//   group:    optional. Gestures in the same group can overlap; when one starts,
//             the group waits groupWindowMs and fires only one of them.
//   priority: within a group, the higher number wins.
// Leave a hand out entirely to ignore what it is doing.
const GESTURES = {
  cycleView: {
    trigger: "once",
    left: { pose: "fist", motions: ["forward"] },
    right: { pose: "fist", motions: ["forward"] },
  },
  grabLeft: {
    trigger: "once",
    group: "grab",
    priority: 1,
    left: { pose: "palm", motions: ["forward"] },
    //left: { pose: "palm", motions: null },
    right: { pose: "fist" },
  },
  grabRight: {
    trigger: "once",
    group: "grab",
    priority: 1,
    left: { pose: "fist" },
    right: { pose: "palm", motions: ["forward"] },
    //right: { pose: "palm", motions: null },
  },
  grabBoth: {
    trigger: "once",
    group: "grab",
    priority: 2,
    left: { pose: "fist" },
    right: { pose: "point", motions: ["forward"] },
  },
};

const SUPPORTED_TRIGGERS = ["once"];
for (const name in GESTURES) {
  if (!SUPPORTED_TRIGGERS.includes(GESTURES[name].trigger)) {
    console.warn("Gesture " + name + " has an unsupported trigger and is ignored.");
  }
}

// Group name -> list of its gesture names.
const GESTURE_GROUPS = {};
for (const name in GESTURES) {
  const group = GESTURES[name].group;
  if (!group) continue;
  if (!GESTURE_GROUPS[group]) GESTURE_GROUPS[group] = [];
  GESTURE_GROUPS[group].push(name);
}

const gestureHandlers = {};
const gestureState = {}; // per gesture: { matched, lastFired }
const gestureGroupState = {}; // per group: { armed, pending, windowStart, best, lastFired }
const poseLastSeen = { left: {}, right: {} }; // pose name -> time last detected
const gestureDebugLines = {};
let gestureDebugEl = null;
let lastGestureFired = "none";

// Connect a gesture name from GESTURES to the function it should run.
function onGesture(name, handler) {
  if (!GESTURES[name]) {
    console.warn("Unknown gesture:", name);
    return;
  }
  gestureHandlers[name] = handler;
}

// Call once per frame from draw().
function updateGestures() {
  const now = performance.now();
  // One snapshot per frame, so every gesture is checked against the same data.
  const poses = getHandPose();
  const motions = getHandMotion();
  rememberPoses(poses, now);

  const matchedNow = {};
  for (const name in GESTURES) {
    const gesture = GESTURES[name];
    if (!SUPPORTED_TRIGGERS.includes(gesture.trigger)) continue;
    if (!gestureState[name]) {
      gestureState[name] = { matched: false, lastFired: -Infinity };
    }
    matchedNow[name] = gestureMatches(gesture, motions, now);
  }

  for (const name in matchedNow) {
    if (GESTURES[name].group) continue;
    const state = gestureState[name];
    // "once": fire only when the gesture goes from not matching to matching.
    const started = matchedNow[name] && !state.matched;
    const coolingDown = now - state.lastFired < GESTURE_SETTINGS.cooldownMs;
    if (started && !coolingDown) fireGesture(name, state, now);
  }

  for (const group in GESTURE_GROUPS) {
    updateGestureGroup(group, matchedNow, now);
  }

  for (const name in matchedNow) gestureState[name].matched = matchedNow[name];

  updateGestureDebug(poses, motions, now);
}

// A group starts deciding when any member starts matching. After
// groupWindowMs it fires the highest-priority member seen in that time.
// Then no member can fire until every member has stopped matching.
function updateGestureGroup(group, matchedNow, now) {
  if (!gestureGroupState[group]) {
    gestureGroupState[group] = {
      armed: true,
      pending: false,
      windowStart: 0,
      best: null,
      lastFired: -Infinity,
    };
  }
  const state = gestureGroupState[group];
  const matching = GESTURE_GROUPS[group].filter(function (name) {
    return matchedNow[name];
  });

  if (state.pending) {
    for (const name of matching) state.best = higherPriority(state.best, name);
    if (now - state.windowStart >= GESTURE_SETTINGS.groupWindowMs) {
      const winner = state.best;
      state.pending = false;
      state.best = null;
      state.lastFired = now;
      fireGesture(winner, gestureState[winner], now);
    }
    return;
  }

  if (matching.length === 0) {
    state.armed = true;
    return;
  }
  if (!state.armed) return;
  // This start is used up whether or not the cooldown lets it fire.
  state.armed = false;
  if (now - state.lastFired < GESTURE_SETTINGS.cooldownMs) return;
  state.pending = true;
  state.windowStart = now;
  for (const name of matching) state.best = higherPriority(state.best, name);
}

function higherPriority(a, b) {
  if (!a) return b;
  return (GESTURES[b].priority || 0) > (GESTURES[a].priority || 0) ? b : a;
}

function rememberPoses(poses, now) {
  for (const side of ["left", "right"]) {
    for (const pose of poses[side]) poseLastSeen[side][pose] = now;
  }
}

function handHasPose(side, pose, now) {
  const seen = poseLastSeen[side][pose];
  return seen !== undefined && now - seen <= GESTURE_SETTINGS.poseGraceMs;
}

function handMatches(side, rule, motions, now) {
  if (!rule) return true;
  if (rule.pose) {
    const accepted = Array.isArray(rule.pose) ? rule.pose : [rule.pose];
    const posed = accepted.some(function (pose) {
      return handHasPose(side, pose, now);
    });
    if (!posed) return false;
  }
  if (rule.motions && rule.motions.length > 0) {
    const moving = rule.motions.some(function (motion) {
      return motions[side].includes(motion);
    });
    if (!moving) return false;
  }
  return true;
}

function gestureMatches(gesture, motions, now) {
  return (
    handMatches("left", gesture.left, motions, now) &&
    handMatches("right", gesture.right, motions, now)
  );
}

function fireGesture(name, state, now) {
  state.lastFired = now;
  lastGestureFired = name + " at " + (now / 1000).toFixed(1) + "s";
  if (gestureHandlers[name]) gestureHandlers[name]();
}

// Lets other files add a labeled line to the debug readout (e.g. current view).
function setGestureDebugLine(label, text) {
  gestureDebugLines[label] = text;
}

function updateGestureDebug(poses, motions, now) {
  if (!GESTURE_SETTINGS.showDebug) {
    if (gestureDebugEl) gestureDebugEl.style.display = "none";
    return;
  }
  if (!gestureDebugEl) gestureDebugEl = createGestureDebugElement();
  gestureDebugEl.style.display = "block";

  const list = function (items) {
    return items.length > 0 ? items.join(", ") : "-";
  };
  const lines = [];
  lines.push(
    "hand tracking: " +
      (typeof handPose !== "undefined" && handPose
        ? hands.length + " hand(s) seen"
        : "loading..."),
  );
  for (const side of ["left", "right"]) {
    lines.push(
      side.padEnd(5) +
        "  pose: " +
        list(poses[side]).padEnd(12) +
        "  motion: " +
        list(motions[side]),
    );
  }
  lines.push("");
  for (const name in gestureState) {
    const gesture = GESTURES[name];
    const state = gestureState[name];
    const leftOk = handMatches("left", gesture.left, motions, now);
    const rightOk = handMatches("right", gesture.right, motions, now);
    const cooling = now - state.lastFired < GESTURE_SETTINGS.cooldownMs;
    lines.push(
      name +
        ":  left " +
        (leftOk ? "yes" : "no ") +
        "  right " +
        (rightOk ? "yes" : "no ") +
        (cooling ? "  (cooldown)" : ""),
    );
  }
  for (const group in gestureGroupState) {
    const state = gestureGroupState[group];
    lines.push(
      group +
        " group: " +
        (state.pending ? "deciding (" + state.best + ")" : "waiting"),
    );
  }
  lines.push("last fired: " + lastGestureFired);
  for (const label in gestureDebugLines) {
    lines.push(label + ": " + gestureDebugLines[label]);
  }

  const text = lines.join("\n");
  if (gestureDebugEl.textContent !== text) gestureDebugEl.textContent = text;
}

function createGestureDebugElement() {
  const el = document.createElement("pre");
  el.id = "gesture-debug";
  Object.assign(el.style, {
    position: "fixed",
    top: "8px",
    left: "8px",
    margin: "0",
    padding: "8px 10px",
    font: "12px/1.4 monospace",
    color: "#fff",
    background: "rgba(0, 0, 0, 0.6)",
    borderRadius: "6px",
    pointerEvents: "none",
    zIndex: "9999",
  });
  document.body.appendChild(el);
  return el;
}
