// All deadlines use p5 millis().
const ROUND_MS = 180000;
const ORDER_MS = 90000;
const POINTS_CORRECT = 100;
const POINTS_WRONG = -25;
const TUTORIAL_RECIPE = {
  chop: ["papaya"],
  mash: ["banana"],
  scoop: ["yogurt"],
};

class KitchenRound {
  constructor() {
    this.menu = [];
    for (const chop of ["carrot", "cucumber", "papaya"]) {
      for (const mash of ["banana", "worm"]) {
        for (const scoop of ["cricket powder", "yogurt"]) {
          this.menu.push({ chop: [chop], mash: [mash], scoop: [scoop] });
        }
      }
    }
    this.phase = "ready";
    this.orders = [];
  }

  get active() {
    return this.phase === "playing" || this.phase === "tutorial";
  }

  startTutorial() {
    this.phase = "tutorial";
    this.orders = [{ id: "practice", recipe: TUTORIAL_RECIPE }];
  }

  prepare() {
    this.phase = "ready";
    this.score = 0;
    this.completed = 0;
    this.wrong = 0;
    this.expired = 0;
    this.nextId = 1;
    this.orders = [];
    this.addOrder(0);
    this.addOrder(0);
  }

  start(now) {
    if (this.phase === "playing") return;
    if (this.phase !== "ready" || !this.orders.length) this.prepare();
    this.phase = "playing";
    this.endsAt = now + ROUND_MS;
    for (const order of this.orders) order.expiresAt = now + ORDER_MS;
  }

  // Pause all timers during practice.
  resume(orders, pausedMs) {
    this.orders = orders;
    this.endsAt += pausedMs;
    for (const order of orders) order.expiresAt += pausedMs;
    this.phase = "playing";
  }

  addOrder(now) {
    // Exclude both current recipes.
    const activeRecipes = this.orders.map((order) => order.recipe);
    const choices = this.menu.filter(
      (recipe) => !activeRecipes.includes(recipe),
    );
    this.orders.push({
      id: this.nextId++,
      recipe: random(choices),
      expiresAt: now + ORDER_MS,
    });
  }

  replaceOrder(order, now) {
    this.addOrder(now);
    this.orders.splice(this.orders.indexOf(order), 1);
  }

  update(now) {
    if (this.phase !== "playing") return;
    // Replace expired tickets in order.
    while (
      this.orders[0].expiresAt <= now &&
      this.orders[0].expiresAt < this.endsAt
    ) {
      const order = this.orders[0];
      this.expired++;
      this.replaceOrder(order, order.expiresAt);
    }
    if (now >= this.endsAt) this.phase = "over";
  }

  serve(result, now) {
    if (
      this.phase !== "playing" ||
      now >= this.endsAt ||
      !this.orders.includes(result.order) ||
      now >= result.order.expiresAt
    )
      return 0;
    if (result.correct) {
      this.completed++;
      this.score += POINTS_CORRECT;
      this.replaceOrder(result.order, now);
      return POINTS_CORRECT;
    }
    this.wrong++;
    this.score += POINTS_WRONG;
    return POINTS_WRONG;
  }
}

const game = new KitchenRound();
