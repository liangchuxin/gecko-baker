// Animation preview at ?workbench=preview
function setupWorkbenchPreview() {
  document.title = "Workbench preview · Gecko Baker";
  const panel = ui("kitchen-ui");
  panel.innerHTML = `
    <section id="preview-tools" aria-label="Workbench preview">
      <header>
        <strong>Workbench preview</strong>
        <label><input id="close-up" type="checkbox"> Close-up</label>
        <a href="./">Back to game</a>
      </header>
      <div id="preview-food">
        <div data-action="chop"><b>Chop</b>
          <button data-key="carrot">Carrot</button>
          <button data-key="cucumber">Cucumber</button>
          <button data-key="papaya">Papaya</button>
        </div>
        <div data-action="mash"><b>Mash</b>
          <button data-key="banana">Banana</button>
          <button data-key="worm">Worm</button>
        </div>
        <div data-action="scoop"><b>Scoop</b>
          <button data-key="yogurt">Yogurt</button>
          <button data-key="powder">Powder</button>
        </div>
        <button id="preview-mix">Mix</button>
      </div>
    </section>
    <section id="preview-player" aria-label="Playback">
      <div><strong id="preview-caption" aria-live="polite"></strong>
        <button id="preview-hold">Hold</button>
      </div>
      <div>
        <button id="preview-play"></button>
        <input type="range" id="preview-seek" min="0" step="1" aria-label="Animation time">
        <select id="preview-speed" aria-label="Speed">
          <option value="0.25">0.25×</option>
          <option value="0.5">0.5×</option>
          <option value="1" selected>1×</option>
        </select>
        <label><input type="checkbox" id="preview-loop"> Loop</label>
      </div>
    </section>`;
  panel.hidden = false;

  const selected = { chop: "carrot", mash: "banana", scoop: "yogurt" };
  const buttons = panel.querySelectorAll("[data-key]");
  const hold = ui("preview-hold");
  const play = ui("preview-play");
  const seek = ui("preview-seek");
  const closeUp = ui("close-up");
  let action = "chop";
  let elapsed = 0;
  let playing = false;
  let currentFood;

  function portion(type) {
    return { key: selected[type], state: PREP_STATE[type] };
  }

  function frameView() {
    if (!world.camera.cameraEl.hasLoaded) return;
    const zoom = closeUp.checked && !heldPortion;
    pawsVisible = !zoom;
    updatePawVisibility();
    if (!zoom) return setKitchenView("workbench");
    const fixture = action === "chop" ? kitchenObjects.cuttingBoard :
      action === "mash" ? kitchenObjects.prepBowl : kitchenObjects.mixingBowl;
    const pos = fixture.model.getPosition();
    const target = { x: pos.x, y: KITCHEN_LAYOUT.bench.top + 0.15, z: pos.z };
    const portrait = window.innerWidth < window.innerHeight;
    setKitchenView("workbench", {
      x: target.x, y: 1.93, z: target.z + 1.15, target,
      fov: portrait ? 73 : 44
    });
  }

  function playbackLabel() {
    play.textContent = playing ? "Pause" : heldPortion ? "Play" :
      elapsed >= workbenchModels.durations[action] ? "Replay" : "Play";
  }

  function stage(inHand = false, still = false, reuse = false) {
    releasePortion();
    bench.board = bench.prep = null;
    bench.bowl.length = 0;
    const mixing = action === "mix";
    // Only a fresh play gets a new cut.
    if (!reuse) currentFood = mixing ? Object.keys(selected).map(portion) : portion(action);
    const food = currentFood;
    if (inHand) holdPortion(food);
    else if (action === "chop") bench.board = food;
    else if (action === "mash") bench.prep = food;
    else if (action === "scoop") bench.bowl.push(food);

    if (!animateWorkbench(inHand || still ? "reset" : action, food)) {
      playing = false;
      ui("preview-caption").textContent = "Mixer unavailable. Reload to try again.";
      return;
    }
    elapsed = still ? workbenchModels.durations[action] : 0;
    playing = !inHand && !still;
    seek.max = workbenchModels.durations[action];
    seek.value = elapsed;
    seek.disabled = closeUp.disabled = inHand;
    hold.hidden = mixing;
    hold.textContent = inHand ? "Put down" : "Hold";
    const names = Object.values(selected).map(key => GRABBABLE_INGREDIENTS[key].label);
    const mixTitle = names.join(" + ");
    ui("preview-mix").title = "Mix " + mixTitle;
    ui("preview-mix").setAttribute("aria-pressed", String(mixing));
    ui("preview-caption").textContent = mixing ? "Mix · " + mixTitle :
      inHand ? "Holding " + portionLabel(food) :
      action[0].toUpperCase() + action.slice(1) + " · " + GRABBABLE_INGREDIENTS[food.key].label;
    for (const button of buttons) {
      const type = button.parentElement.dataset.action;
      const chosen = button.dataset.key === selected[type];
      button.setAttribute("aria-pressed", String(chosen));
      button.classList.toggle("active", chosen && action === type);
    }
    frameView();
    playbackLabel();
  }

  for (const button of buttons) {
    button.onclick = () => {
      action = button.parentElement.dataset.action;
      selected[action] = button.dataset.key;
      stage();
    };
  }
  ui("preview-mix").onclick = () => { action = "mix"; stage(); };
  hold.onclick = () => stage(!heldPortion, !!heldPortion, true);
  closeUp.onchange = frameView;
  play.onclick = () => {
    if (heldPortion || elapsed >= workbenchModels.durations[action]) stage();
    else {
      playing = !playing;
      playbackLabel();
    }
  };
  seek.oninput = () => {
    const time = Number(seek.value);
    // Rewind from frame zero.
    if (time < elapsed) stage(false, false, true);
    playing = false;
    updateWorkbenchModels(time - elapsed);
    elapsed = time;
    seek.value = elapsed;
    playbackLabel();
  };
  window.addEventListener("resize", frameView);
  window.addEventListener("keydown", event => {
    if (event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
    if (event.target.matches("input, select, button:focus-visible")) return;
    if (event.code === "Space") {
      event.preventDefault();
      play.click();
    }
  });
  const camera = world.camera.cameraEl;
  if (!camera.hasLoaded) camera.addEventListener("loaded", frameView, { once: true });
  stage(true);
  return function advance(dt) {
    if (!playing) return;
    const step = dt * Number(ui("preview-speed").value);
    updateWorkbenchModels(step);
    elapsed += step;
    seek.value = elapsed;
    if (elapsed >= workbenchModels.durations[action]) {
      if (ui("preview-loop").checked) stage();
      else {
        playing = false;
        playbackLabel();
      }
    }
  };
}
