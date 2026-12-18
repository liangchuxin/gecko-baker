// Count each camera result once.
const GESTURE_SETTINGS = {
  cooldownMs: 600,
  showDebug: true,
};

// tune gestures for actions here
//   pose:    a pose name, a list of accepted poses, or null for any pose
//   motions: a list of motions, any one of which counts, or null for none needed
//   trigger: "once" means gesture must stop matching before it can fire again
//            "eachMotion" for gestures with multiple accepted motions, fires when a new motion is detected even if gesture never stopped being detected
//   cooldownMs: optional override of GESTURE_SETTINGS
//   group:    all grabs share a cooldown and require a fresh push
const GESTURES = {
  cycleView: {
    trigger: "once",
    left: { pose: "fist", motions: ["forward"] },
    right: { pose: "fist", motions: ["forward"] },
  },
  grabLeft: {
    trigger: "once",
    group: "grab",
    left: { pose: "palm", motions: ["forward"] },
    right: { pose: "fist" },
  },
  grabRight: {
    trigger: "once",
    group: "grab",
    left: { pose: "fist" },
    right: { pose: "palm", motions: ["forward"] },
  },
  grabBoth: {
    trigger: "once",
    group: "grab",
    left: { pose: "fist" },
    right: { pose: "point", motions: ["forward"] },
  },
  chop: {
    trigger: "once",
    cooldownMs: 250,
    left: { pose: "palm" },
    right: { pose: "point", motions: ["down"] },
  },
  mash: {
    trigger: "once",
    cooldownMs: 250,
    left: { pose: "palm" },
    right: { pose: "fist", motions: ["down"] },
  },
  scoop: {
    group: "palms",
    trigger: "once",
    cooldownMs: 250,
    left: { pose: "palm" },
    right: { pose: "palm", motions: ["down"] },
  },
  discard: {
    group: "palms",
    trigger: "once",
    left: { pose: "palm", motions: ["down"] },
    right: { pose: "palm", motions: ["down"] },
  },
  mix: {
    // The hands can move in opposite directions.
    trigger: "eachMotion",
    left: { pose: "point", motions: ["down", "up"] },
    right: { pose: "point", motions: ["down", "up"] },
  },
};

const gestureHandlers = {};
const gestureEnabled = {};
const gestureState = {};
let latestMotions = { left: [], right: [] };
let grabReady = true;
let lastGrabTime = -Infinity;
const gestureDebugLines = {};
let gestureDebugEl = null;
let lastGestureFired = "none";

// connect a gesture name from GESTURES to the function it should run
function onGesture(name, handler) {
  if (!GESTURES[name]) {
    console.warn("Unknown gesture:", name);
    return;
  }
  gestureHandlers[name] = handler;
  gestureState[name] = {
    matched: false,
    lastFired: -Infinity,
    activeMotions: [],
  };
}

// turns a gesture on or off, if its off it can never match. default is all gestures on
function setGestureEnabled(name, enabled) {
  if (!GESTURES[name]) {
    console.warn("Unknown gesture:", name);
    return;
  }
  gestureEnabled[name] = enabled;
}

function isGestureEnabled(name) {
  return gestureEnabled[name] !== false;
}

function gestureCooldown(name) {
  const own = GESTURES[name].cooldownMs;
  return typeof own === "number" ? own : GESTURE_SETTINGS.cooldownMs; //either gesture specific cool down or general settings cool down
}

// turns GESTURES info into plain language to guide the player if they forget what gesture to do
function describeGesture(name) {
  if (name === "mix")
    return "point both index fingers up and move both hands up and down";
  if (name === "scoop")
    return "open both palms, keep the left still and lower the right";
  if (name === "discard") return "open both palms and lower them together";
  const gesture = GESTURES[name];
  const parts = [];
  for (const side of ["left", "right"]) {
    const rule = gesture[side];
    if (rule && rule.pose) {
      const poses = Array.isArray(rule.pose) ? rule.pose : [rule.pose];
      parts.push(side + " hand " + poses.join(" or "));
    }
  }
  for (const side of ["left", "right"]) {
    const rule = gesture[side];
    if (rule && rule.motions && rule.motions.length > 0) {
      parts.push("move " + side + " hand " + rule.motions.join(" or "));
    }
  }
  return parts.join(", ");
}

// returns motions from "motions" out of needed motions for a gesture, array of "side:motion" strings
function activeRequiredMotions(gesture, motions) {
  const active = [];
  for (const side of ["left", "right"]) {
    const rule = gesture[side];
    if (!rule || !rule.motions) continue;
    for (const motion of rule.motions) {
      if (motions[side].includes(motion)) active.push(side + ":" + motion);
    }
  }
  return active;
}

function handMatches(side, rule) {
  if (!rule) return true;
  if (rule.pose) {
    const allowed = Array.isArray(rule.pose) ? rule.pose : [rule.pose];
    const pose = getHandPose()[side][0];
    if (!allowed.includes(pose)) return false;
  }
  if (rule.motions && rule.motions.length) {
    return rule.motions.some((motion) => latestMotions[side].includes(motion));
  }
  return true;
}

function pushingForward() {
  return (
    latestMotions.left.includes("forward") ||
    latestMotions.right.includes("forward")
  );
}

// Wait for the left palm to distinguish discard from scoop.
const PALM_SYNC_MS = 160;
let palmStroke = null;

function palmDownAction(now) {
  const left = latestMotions.left.includes("down");
  const right = latestMotions.right.includes("down");
  if (!left && !right) {
    palmStroke = null;
    return null;
  }

  const pose = getHandPose();
  const open = pose.left[0] === "palm" && pose.right[0] === "palm";
  if (!palmStroke) {
    palmStroke = { start: now, leftFirst: left, used: !open };
  }
  if (palmStroke.used || !right) return null;

  const elapsed = now - palmStroke.start;
  if (left) {
    palmStroke.used = true;
    return open && elapsed <= PALM_SYNC_MS ? "discard" : null;
  }
  if (elapsed < PALM_SYNC_MS || !open) return null;
  palmStroke.used = true;
  return palmStroke.leftFirst ? null : "scoop";
}

function resetGrabOnViewChange() {
  grabReady = !pushingForward();
  if (palmStroke) palmStroke.used = true;
}

function updateGestures() {
  const now = performance.now();
  latestMotions = getHandMotion();
  const palmAction = palmDownAction(now);
  if (!pushingForward()) grabReady = true;

  for (const name in gestureHandlers) {
    const gesture = GESTURES[name];
    const state = gestureState[name];
    const matches =
      isGestureEnabled(name) &&
      (gesture.group !== "palms" || palmAction === name) &&
      handMatches("left", gesture.left) &&
      handMatches("right", gesture.right);

    if (gesture.group === "grab") {
      // One grab per push.
      if (!matches || !grabReady) continue;
      grabReady = false;
      if (now - lastGrabTime < GESTURE_SETTINGS.cooldownMs) continue;
      lastGrabTime = now;
      fireGesture(name, state, now);
      continue;
    }

    const coolingDown = now - state.lastFired < gestureCooldown(name);
    if (gesture.trigger === "eachMotion") {
      const active = matches
        ? activeRequiredMotions(gesture, latestMotions)
        : [];
      const newStroke = active.some(
        (motion) => !state.activeMotions.includes(motion),
      );
      state.activeMotions = active;
      if (newStroke && !coolingDown) fireGesture(name, state, now);
    } else {
      const started = matches && !state.matched;
      state.matched = matches;
      if (started && !coolingDown) fireGesture(name, state, now);
    }
  }
}

//runs the function to run if the gesture is detected
function fireGesture(name, state, now) {
  state.lastFired = now;
  lastGestureFired = name + " at " + (now / 1000).toFixed(1) + "s";
  if (gestureHandlers[name]) gestureHandlers[name]();
}

//END OF GESTURE LOGIC, BELOW IS DEBUG STUFF

// Lets other files add a labeled line to the debug readout (e.g. current view).
function setGestureDebugLine(label, text) {
  gestureDebugLines[label] = text;
}

function updateGestureDebug() {
  const now = performance.now();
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
  lines.push("       Raw Pose   Stable Pose   Motion");
  for (const side of ["left", "right"]) {
    lines.push(
      side.padEnd(7) +
        list(rawPoses[side]).padEnd(11) +
        list(getHandPose()[side]).padEnd(14) +
        list(latestMotions[side]),
    );
  }
  lines.push("");
  for (const name in gestureState) {
    const gesture = GESTURES[name];
    const state = gestureState[name];
    const leftOk = handMatches("left", gesture.left);
    const rightOk = handMatches("right", gesture.right);
    if (!isGestureEnabled(name)) {
      lines.push(name + ":  (off)");
      continue;
    }
    const lastTime = gesture.group === "grab" ? lastGrabTime : state.lastFired;
    const cooling = now - lastTime < gestureCooldown(name);
    lines.push(
      name +
        ":  left " +
        (leftOk ? "yes" : "no ") +
        "  right " +
        (rightOk ? "yes" : "no ") +
        (cooling ? "  (cooldown)" : ""),
    );
  }
  if (isGestureEnabled("grabRight")) {
    const cooling = now - lastGrabTime < GESTURE_SETTINGS.cooldownMs;
    const status = !grabReady ? "pull back" : cooling ? "cooldown" : "ready";
    lines.push("next grab: " + status);
  }
  lines.push("last fired: " + lastGestureFired);
  for (const label in gestureDebugLines) {
    lines.push(label + ": " + gestureDebugLines[label]);
  }
  if (isGestureEnabled("grabRight")) {
    lines.push(
      "",
      "Push toward camera. Repeat to return.",
      "Right: left fist + push right palm",
      "Left: right fist + push left palm",
    );
    if (isGestureEnabled("grabBoth"))
      lines.push("Middle: left fist + push right index");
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
