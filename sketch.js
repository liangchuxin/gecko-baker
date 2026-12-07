let world;
let ingredients = [];
let leftPaw;
let rightPaw;
let mess = 0;

// 0 = collecting ingredients, 1 = mixing, 2 = finished.
let recipeStep = 0;

function setup() {
    noCanvas();
    world = new AFrameP5.World('VRScene');

    createKitchen();

    // Add the paw models and controllers later.
    leftPaw = new Paw('left');
    rightPaw = new Paw('right');

    ingredients.push(new Ingredient('egg'));
    ingredients.push(new Ingredient('flour'));
    ingredients.push(new Ingredient('sugar'));
}

function draw() {
    leftPaw.update();
    rightPaw.update();

    for (let i = 0; i < ingredients.length; i++) {
        ingredients[i].update();
    }

    checkRecipe();
    showInstructions();
}

function createKitchen() {
    // Add the table, cupboard and bowl.
}

function checkRecipe() {
    // First recipe draft: one egg, one flour object and one sugar object, any order.
    // This checks data only. Nothing currently puts ingredients in the bowl.
    if (recipeStep == 0) {
        let ingredientsInBowl = 0;

        for (let i = 0; i < ingredients.length; i++) {
            if (ingredients[i].inBowl == true) {
                ingredientsInBowl++;
            }
        }

        if (ingredients.length > 0 && ingredientsInBowl == ingredients.length) {
            recipeStep = 1;
        }
    }

    // Figure out when mixing is done.
}

function showInstructions() {
    // Show the current recipe step here.
}

class Paw {
    constructor(hand) {
        this.hand = hand;
        this.myPaw = false; // Add the paw model later.
        this.heldIngredient = false;
        // Build the paw and attach it to the controller here.
        world.setControllerModels(false);
        world.setControllerPointer({ visible: false });
        this.myPaw = new AFrameP5.Container3D({})
        let palm = new AFrameP5.Sphere({
            x:0, y:0, z:0,
            red:154, green:205, blue:50
        })
        this.myPaw.addChild(palm)

        //fingers are numbered from left to right (ex. leftmost is finger_1)
        let finger_1 = create_finger(-1, 0, 90, 2.25)
        let finger_2 = create_finger(-1, 1, 45, 1.75)
        let finger_3 = create_finger(0, 1, 0, 2.25)
        let finger_4 = create_finger(1, 1, -45, 1.75)
        let finger_5 = create_finger(1, 0, -90, 2.25)
        this.myPaw.addChild(finger_1)
        this.myPaw.addChild(finger_2)
        this.myPaw.addChild(finger_3)
        this.myPaw.addChild(finger_4)
        this.myPaw.addChild(finger_5)
        world.addToController({ controller: hand, entity: this.myPaw, x: 0, y: 0, z: 0 });
    }

    update() {
        // Pick up ingredients that touch the paw and aren't already held.
        // Try shaking to let go once we have controllers.
    }
}

function create_finger(x, y, rot, height){
    let finger = new AFrameP5.Cylinder({
            x:x, y:y, z:0,
            red:154, green:205, blue:50,
            rotationZ:rot,
            radius: 0.35, height:height
        })
    let pad = new AFrameP5.Sphere({
            x:0, y:height/2, z:0,
            red:154, green:205, blue:50,
            radius: 0.35
        })
    finger.addChild(pad);
    return finger;
}

class Ingredient {
    constructor(name) {
        this.name = name;
        this.myObject = false; // Add the ingredient's shape later.
        this.heldBy = 'none';
        this.wasReleased = false;
        this.inBowl = false;
        this.messCounted = false;
    }

    update() {
        // Add grabbing and falling using the class examples.
        // Keep track of which hand holds it and whether it was dropped.
        // Reset messCounted for each new drop. Only one hand can hold it.
    }

    enterBowl() {
        // Call this when a dropped ingredient lands in the bowl.
        if (this.wasReleased == true && this.inBowl == false) {
            this.inBowl = true;
        }
    }

    makeMess() {
        // Call this when a dropped ingredient hits the table or floor.
        // Don't count ingredients sitting on the counter at the start.
        if (this.wasReleased == true && this.inBowl == false && this.messCounted == false) {
            mess++;
            this.messCounted = true;
        }
    }
}

// Later: add recovery, mixing, sound and reset, then test in VR.

