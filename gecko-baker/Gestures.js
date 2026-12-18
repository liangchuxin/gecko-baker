//IMPORTANT FUNCTIONS FROM THIS FILE TO USE IN OTHER FILES
//onGesture(name, handler) --> name is a gesture in GESTURES, handler is the function to run when that gesture is triggered
//updateGestures() --> run every frame in draw, runs the handler function if the gesture is detected

// turns handpose detections from HandPose.js into specific gestures that can can be used for interactions

//tune these if gestures aren't detecting correctly
const GESTURE_SETTINGS = {
  // A pose counts as held if it was seen this recently. Necessary because pose detection flickers
  poseGraceMs: 200,
  // After a gesture fires, ignore it for this long so one action can't fire twice
  cooldownMs: 600,
  //Gestures in a group wait this long after one starts matching. 
  //prevents a 2 handed motion from firing at one handed because one hand moved a couple frames before
  groupWindowMs: 200,
  // On-screen readout of detected poses, motions and gesture matches.
  showDebug: true,
};

// tune gestures for actions here
//   pose:    a pose name, a list of accepted poses, or null for any pose
//   motions: a list of motions, any one of which counts, or null for none needed
//   trigger: "once" means gesture must stop matching before it can fire again
//            "eachMotion" for gestures with multiple accepted motions, fires when a new motion is detected even if gesture never stopped being detected
//   cooldownMs: optional override of GESTURE_SETTINGS
//   group:    optional for gestures that are easily mistaken, so that groupWindowMs is used
//   priority: for groups, the higher number in the detected gestures is triggeres
// Can leave a hand out to ignore is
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
    right: { pose: "fist" },
  },
  grabRight: {
    trigger: "once",
    group: "grab",
    priority: 1,
    left: { pose: "fist" },
    right: { pose: "palm", motions: ["forward"] },
  },
  grabBoth: {
    trigger: "once",
    group: "grab",
    priority: 2,
    left: { pose: "fist" },
    right: { pose: "point", motions: ["forward"] },
  },
  chop: {
    trigger: "once",
    cooldownMs: 250,
    left: { pose: "palm" },
    right: { pose: "point", motions: ["down"] }
  },
  mash: {
    trigger: "once",
    cooldownMs: 250,
    left: { pose: "palm" },
    right: { pose: "fist", motions: ["down"] },
  },
  scoop: {
    trigger: "once",
    cooldownMs: 250,
    left: { pose: "palm" },
    right: { pose: "palm", motions: ["down"] },
  },
  mix: {
    trigger: "eachMotion",
    left: { pose: "point", motions: ["clockwise", "counterclockwise"] },
    right: { pose: "point", motions: ["clockwise", "counterclockwise"] }
  }
};

const SUPPORTED_TRIGGERS = ["once", "eachMotion"];
for (const name in GESTURES) {
  if (!SUPPORTED_TRIGGERS.includes(GESTURES[name].trigger)) {
    console.warn("Gesture " + name + " has an unsupported trigger and is ignored.");
  }
  // if (GESTURES[name].group && GESTURES[name].trigger !== "once") {
  //   console.warn("Gesture " + name + " is in a group, so it fires like \"once\"."); // because groupWindowMs 
  // }
}

// keeping track of groups in GESTURE_GROUPS
const GESTURE_GROUPS = {};
for (const name in GESTURES) {
  const group = GESTURES[name].group;
  if (!group) continue;
  if (!GESTURE_GROUPS[group]) GESTURE_GROUPS[group] = [];
  GESTURE_GROUPS[group].push(name);
}

const gestureHandlers = {};
const gestureEnabled = {}; // keys are gesture names values are true and false, so that a gesture that doesn't make sense for the context cant be triggered (ex chopping at the high shelf)
const gestureState = {}; // per gesture: { matched: t/f, lastFired: ms, activeMotions: array of "hand:motion" strings }
const gestureGroupState = {}; // per group: { armed: ready to accept a new gesture?, pending, windowStart, best, lastFired } best is highest priority gesture detected so far in the window, pending is if the group is still in the deciding window
const poseLastSeen = { left: {}, right: {} }; // key for each is the pose, value is timestamp it was last seen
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

// called once per frame from draw()
function updateGestures() {
  const now = performance.now();
  // getHandPose and getHandMotion are defined in HandPose.js, they return detected poses and motions this frame
  const poses = getHandPose();
  const motions = getHandMotion();
  rememberPoses(poses, now); //update poseLastSeen for this frame

  const matchedNow = {}; //every gesture with a supported trigger
  for (const name in GESTURES) {
    const gesture = GESTURES[name];
    if (!SUPPORTED_TRIGGERS.includes(gesture.trigger)) continue;
    if (!gestureState[name]) {
      gestureState[name] = { matched: false, lastFired: -Infinity, activeMotions: [] };
    }
    matchedNow[name] =
      isGestureEnabled(name) && gestureMatches(gesture, motions, now);
  }

  for (const name in matchedNow) {
    const gesture = GESTURES[name];
    if (gesture.group) continue;
    const state = gestureState[name]; // state from the last frame
    const coolingDown = now - state.lastFired < gestureCooldown(name);

    //runs if the trigger is "eachMotion"
    if (gesture.trigger === "eachMotion") {
      const active = matchedNow[name] ? activeRequiredMotions(gesture, motions) : [];
      const newStroke = active.some(function (motion) {
        return !state.activeMotions.includes(motion);
      });
      state.activeMotions = active;
      if (newStroke && !coolingDown) fireGesture(name, state, now); //fire if there is a new motion that wasn't registered last frame and the gesture itself is not cooling down
      continue;
    }

    //runs if trigger is "once"
    const started = matchedNow[name] && !state.matched; //detected now and wasn't detected last frame
    if (started && !coolingDown) fireGesture(name, state, now); //and also isn't cooling down
  }

  for (const group in GESTURE_GROUPS) {
    updateGestureGroup(group, matchedNow, now);
  }

  for (const name in matchedNow) gestureState[name].matched = matchedNow[name];//update gestureState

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
  //gestures in the group that are currently detected
  const matching = GESTURE_GROUPS[group].filter(function (name) {
    return matchedNow[name];
  });

  if (state.pending) { //while still deciding which to fire
    for (const name of matching) state.best = higherPriority(state.best, name);
    if (now - state.windowStart >= GESTURE_SETTINGS.groupWindowMs) {
      //runs if the window is over and its time to decide which gesture to fire
      const winner = state.best;
      state.pending = false;
      state.best = null;
      state.lastFired = now;
      fireGesture(winner, gestureState[winner], now);
    }
    return;
  }

  if (matching.length === 0) {
    state.armed = true; //group is not pending and no gestures in the group are detected
    return;
  }
  if (!state.armed) return; //group is not pending but waiting for a gesture thats still matching to stop
  //new gesture detected
  state.armed = false;
  if (now - state.lastFired < GESTURE_SETTINGS.cooldownMs) return; //throw away the gesture if in the cooldown window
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
    const accepted = Array.isArray(rule.pose) ? rule.pose : [rule.pose]; //turn the pose field of the gesture into an array
    const posed = accepted.some(function (pose) {
      return handHasPose(side, pose, now);
    });
    if (!posed) return false; //pose doesn't match
  }
  if (rule.motions && rule.motions.length > 0) {
    const moving = rule.motions.some(function (motion) {
      return motions[side].includes(motion);
    });
    if (!moving) return false; //no detected motion matches
  }
  return true;
}

function gestureMatches(gesture, motions, now) {
  return (
    handMatches("left", gesture.left, motions, now) &&
    handMatches("right", gesture.right, motions, now)
  );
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

function updateGestureDebug(poses, motions, now) {
  if (!GESTURE_SETTINGS.showDebug) {
    if (gestureDebugEl) gestureDebugEl.style.display = "none";
    return;
  }
  if (!gestureDebugEl) gestureDebugEl = createGestureDebugElement();
  gestureDebugEl.style.display = "block";

  let top = 8;
  if (recipePanelEl && recipePanelEl.style.display != "none") {
    top = recipePanelEl.offsetTop + recipePanelEl.offsetHeight + 8;
  }
  gestureDebugEl.style.top = top + "px";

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
  //lines.push("");
  // for (const name in gestureState) {
  //   const gesture = GESTURES[name];
  //   const state = gestureState[name];
  //   const leftOk = handMatches("left", gesture.left, motions, now);
  //   const rightOk = handMatches("right", gesture.right, motions, now);
  //   if (!isGestureEnabled(name)) {
  //     lines.push(name + ":  (off)");
  //     continue;
  //   }
  //   const cooling = now - state.lastFired < gestureCooldown(name);
  //   lines.push(
  //     name +
  //       ":  left " +
  //       (leftOk ? "yes" : "no ") +
  //       "  right " +
  //       (rightOk ? "yes" : "no ") +
  //       (cooling ? "  (cooldown)" : ""),
  //   );
  // }
  // for (const group in gestureGroupState) {
  //   const state = gestureGroupState[group];
  //   lines.push(
  //     group +
  //       " group: " +
  //       (state.pending ? "deciding (" + state.best + ")" : "waiting"),
  //   );
  // }
  // lines.push("last fired: " + lastGestureFired);
  // for (const label in gestureDebugLines) {
  //   lines.push(label + ": " + gestureDebugLines[label]);
  // }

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
    fontSize: "12px/1.4",
    fontFamily: "'Irish Grover', Arial, sans-serif",
    color: "#F9F7F1",
    background: "rgba(53, 58, 71, 0.6)",
    borderRadius: "6px",
    pointerEvents: "none",
    zIndex: "9999",
  });
  document.body.appendChild(el);
  return el;
}
