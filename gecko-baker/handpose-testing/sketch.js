async function setup(){
    createCanvas(640, 480);
    background(128)
    await setupHandPose();
}

function draw(){
    pose = getHandPose();
    motion = getHandMotion();
    if (getCapture()) {
        image(getCapture(), 0, 0, width, height);
    }

    textSize(25)
    text(`pose: ${pose.right}`, width/4, height/2)
    text(`motion: ${motion.right}`, width/4, height/2+100)
}