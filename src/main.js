import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass';


// Raycaster for click detection
const raycaster = new THREE.Raycaster();
const mouse = new THREE.Vector2();
let clickableObjects = [];
let selectedObject = null;
let isAnimating = false;
let animationStartTime = 0;

// View animation variables
let isViewAnimating = false;
let viewAnimationStartTime = 0;
let targetViewPosition = null;
let targetViewLookAt = null;
let initialViewPosition = null;
let initialViewLookAt = null;

// camera view presets
const cameraViews = {
    default: {
        position: new THREE.Vector3(0, 10, 20),
        lookAt: new THREE.Vector3(0, 0, 0)
    },
    eagle: {
        position: new THREE.Vector3(0, 50, 0),
        lookAt: new THREE.Vector3(0, 0, 0)
    },
    side: {
        position: new THREE.Vector3(40, 10, 0),
        lookAt: new THREE.Vector3(0, 5, 0)
    },
    behind: {
        position: new THREE.Vector3(0, 8, -25),
        lookAt: new THREE.Vector3(0, 3, 0)
    },
    front: {
        position: new THREE.Vector3(0, 8, 35),
        lookAt: new THREE.Vector3(0, 3, 0)
    }
};

// Scene setup
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x000010); // Very dark blue for Tron
scene.fog = new THREE.FogExp2(0x000010, 0.02);

// Camera
const camera = new THREE.PerspectiveCamera(
    75, 
    window.innerWidth / window.innerHeight, 
    0.1, 
    1000
);
camera.position.set(0, 10, 20);

// Renderer
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(window.devicePixelRatio);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
document.body.appendChild(renderer.domElement);

// Controls
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.05;

// distance limits
controls.minDistance = 12;  
controls.maxDistance = 42;

// limit vertical angle 
controls.maxPolarAngle = Math.PI / 2;      // Can't go below horizon (90°)
controls.minPolarAngle = Math.PI / 6;      // Can't go too high (30° from top)

// limit horizontal angle (in radians)
controls.minAzimuthAngle = -Math.PI * (2 / 3);  // -120°
controls.maxAzimuthAngle = Math.PI * (2 / 3);    // 120°

// Bloom effect in Post
const composer = new EffectComposer(renderer);
const renderPass = new RenderPass(scene, camera);
composer.addPass(renderPass);

const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
    0.9,    // strength - adjustable (0.5-3.0)
    1.1,    // radius 
    0.1   // threshold - brightness needed to bloom (0.85 = only bright things)
)
composer.addPass(bloomPass);

// Minimal lighting to emphasize bloom/darkness
const ambientLight = new THREE.AmbientLight(0x1a1a2e, 0.3);
scene.add(ambientLight);

// Load Tron city model
const loader = new GLTFLoader();
loader.load(
    // '/models/full_1.0.glb',
    '/models/Manual_city_1.36.glb',
    (gltf) => {
        scene.add(gltf.scene);
        console.log('Tron city loaded!');
        
        // Store all meshes as clickable objects
        gltf.scene.traverse((child) => {
            if (child.isMesh) {
                clickableObjects.push(child);
            }
        });
        
        console.log(`Found ${clickableObjects.length} clickable objects`);
    },
    (progress) => {
        console.log(`Loading: ${(progress.loaded / progress.total * 100).toFixed(2)}%`);
    },
    (error) => {
        console.error('Error loading model:', error);
    }
);

// Click detection function
function onMouseClick(event) {
    // Calculate mouse position in normalized device coordinates (-1 to +1)
    mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
    mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;
    
    // Update raycaster with camera and mouse position
    raycaster.setFromCamera(mouse, camera);
    
    // Check for intersections with clickable objects
    const intersects = raycaster.intersectObjects(clickableObjects, true);
    
    if (intersects.length > 0) {
        const clickedObject = intersects[0].object;
        
        // HELPER: Print object name to console
        //console.log('Clicked object name:', clickedObject.name);
        //console.log('Clicked object position:', clickedObject.position);
        //console.log('Full object:', clickedObject);
        
        // Check if this is the Road and perform animation if so
        if (clickedObject.name === 'Road' || clickedObject.name.includes('Road')) {
            startCameraAnimation(clickedObject);
        }
    }
}

// Camera animation to object
function startCameraAnimation(targetObject) {
    // Don't start new animation if one is already running
    if (isAnimating) return;
    
    selectedObject = targetObject;
    isAnimating = true;
    animationStartTime = performance.now();
    
    // Store original camera position and target for return
    startCameraAnimation.originalCameraPos = camera.position.clone();
    startCameraAnimation.originalTargetPos = controls.target.clone();
    
    // Disable orbit controls during animation
    controls.enabled = false;
    
    console.log('Starting camera animation on:', targetObject.name);
}

// Camera animation update (called every frame)
function updateCameraAnimation() {
    if (!isAnimating || !selectedObject) return;
    
    const currentTime = performance.now();
    const elapsedTime = (currentTime - animationStartTime) / 1000; // Convert to seconds
    
    // Get world position of the target object
    const targetWorldPosition = new THREE.Vector3(2000, 0, 0);
    selectedObject.getWorldPosition(targetWorldPosition);
    
    // Phase 1: Zoom to object (first 2 seconds)
    if (elapsedTime < 2) {
        const t = elapsedTime / 2; // 0 to 1 over 2 seconds
        const easeT = easeInOutCubic(t); // Smooth easing
        
        // Calculate target camera position (in front of object, looking at it)
        const offset = new THREE.Vector3(0, 1, 25); 
        const targetCameraPosition = targetWorldPosition.clone().add(offset);
        
        // Store initial camera position on first frame
        if (!updateCameraAnimation.initialCameraPos) {
            updateCameraAnimation.initialCameraPos = camera.position.clone();
            updateCameraAnimation.initialTargetPos = controls.target.clone();
        }
        
        // Interpolate camera position
        camera.position.lerpVectors(
            updateCameraAnimation.initialCameraPos,
            targetCameraPosition,
            easeT
        );
        
        // Interpolate look-at target
        const tempTarget = new THREE.Vector3();
        tempTarget.lerpVectors(
            updateCameraAnimation.initialTargetPos,
            targetWorldPosition,
            easeT
        );
        camera.lookAt(tempTarget);
        
    } 
    // Phase 2: Move forward (2-8 seconds)
    else if (elapsedTime < 8) {
        const moveSpeed = 2; // Units per second
        const deltaTime = 0.008; // Approximate frame time
        
        // Move camera forward (negative Z)
        camera.position.z -= moveSpeed * deltaTime;
        
        // Calculate where camera should look during movement
        // Look ahead along the path, slightly downward
        const lookAtTarget = camera.position.clone();
        lookAtTarget.z -= 0; // Look 10 units ahead
        lookAtTarget.y += 0;  // Look slightly down (adjust this value to change angle)
        
        //camera.lookAt(lookAtTarget); SCRATCH CUSTOM CAMERA VIEW
        
    }
    // Phase 3: Return to original position (8-10 seconds)
    else if (elapsedTime < 10) {
        const returnDuration = 2; // 2 seconds to return
        const t = (elapsedTime - 8) / returnDuration; // 0 to 1 over return duration
        const easeT = easeInOutCubic(t);
        
        // Get current position at start of return (first frame of phase 3)
        if (!updateCameraAnimation.returnStartPos) {
            updateCameraAnimation.returnStartPos = camera.position.clone();
        }
        
        // Interpolate back to original position
        camera.position.lerpVectors(
            updateCameraAnimation.returnStartPos,
            startCameraAnimation.originalCameraPos,
            easeT
        );
        
        // Interpolate look-at back to original
        const lookAtTarget = new THREE.Vector3();
        const currentLookAt = camera.position.clone();
        currentLookAt.z -= 10;
        currentLookAt.y -= 2;
        
        lookAtTarget.lerpVectors(
            currentLookAt,
            startCameraAnimation.originalTargetPos,
            easeT
        );
        camera.lookAt(lookAtTarget);
        
        // If return is complete, stop animation
        if (t >= 1) {
            stopCameraAnimation();
        }
    }
    // Fallback: stop if time exceeds expected duration
    else {
        stopCameraAnimation();
    }
}

// Easing function for smooth animation
function easeInOutCubic(t) {
    return t < 0.5 
        ? 4 * t * t * t 
        : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

// Stop animation and re-enable controls
function stopCameraAnimation() {
    isAnimating = false;
    selectedObject = null;
    controls.enabled = true;
    
    // Ensure camera is at original position
    if (startCameraAnimation.originalCameraPos) {
        camera.position.copy(startCameraAnimation.originalCameraPos);
        controls.target.copy(startCameraAnimation.originalTargetPos);
    }
    
    // Clear stored positions
    delete updateCameraAnimation.initialCameraPos;
    delete updateCameraAnimation.initialTargetPos;
    delete updateCameraAnimation.returnStartPos;
    delete startCameraAnimation.originalCameraPos;
    delete startCameraAnimation.originalTargetPos;
    
    console.log('Camera animation completed - returned to original position');
}

// Add keyboard shortcut to stop animation early (press ESC)
window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && isAnimating) {
        stopCameraAnimation();
        console.log('Animation stopped by user');
    }
});


// Transition to a camera view
function transitionToView(viewName) {
    if (!cameraViews[viewName]) {
        console.error('Unknown view:', viewName);
        return;
    }
    
    // Don't start new transition if one is running or Road animation is active
    if (isViewAnimating || isAnimating) {
        console.log('Cannot change view during animation');
        return;
    }
    
    const targetView = cameraViews[viewName];
    
    // Store current camera state
    initialViewPosition = camera.position.clone();
    
    // Calculate current look-at point
    const cameraDirection = new THREE.Vector3();
    camera.getWorldDirection(cameraDirection);
    const lookDistance = 10;
    initialViewLookAt = camera.position.clone().add(
        cameraDirection.multiplyScalar(lookDistance)
    );
    
    // Set target view
    targetViewPosition = targetView.position.clone();
    targetViewLookAt = targetView.lookAt.clone();
    
    // REMOVE CAMERA LIMITS for transition
    controls.minDistance = 0;
    controls.maxDistance = Infinity;
    controls.minPolarAngle = 0;
    controls.maxPolarAngle = Math.PI;
    controls.minAzimuthAngle = -Infinity;
    controls.maxAzimuthAngle = Infinity;
    
    // Start animation
    isViewAnimating = true;
    viewAnimationStartTime = performance.now();
    controls.enabled = false;
    
    console.log('Transitioning to view:', viewName);
}

// Update view animation (called every frame)
function updateViewAnimation() {
    if (!isViewAnimating) return;
    
    const currentTime = performance.now();
    const elapsedTime = (currentTime - viewAnimationStartTime) / 1000;
    const duration = 2; // 2 seconds for transition
    
    if (elapsedTime < duration) {
        const t = elapsedTime / duration;
        const easeT = easeInOutCubic(t);
        
        // Interpolate camera position
        camera.position.lerpVectors(
            initialViewPosition,
            targetViewPosition,
            easeT
        );
        
        // Interpolate look-at point
        const currentLookAt = new THREE.Vector3();
        currentLookAt.lerpVectors(
            initialViewLookAt,
            targetViewLookAt,
            easeT
        );
        
        camera.lookAt(currentLookAt);
        
        // Update controls target
        controls.target.copy(currentLookAt);
    } else {
        // Animation complete
        camera.position.copy(targetViewPosition);
        camera.lookAt(targetViewLookAt);
        controls.target.copy(targetViewLookAt);
        
        isViewAnimating = false;
        // KEEP controls.enabled = false so user can't move camera manually
        
        console.log('View transition complete - controls remain disabled');
    }
}

// Restore original camera limits
function restoreCameraLimits() {
    controls.minDistance = 12;
    controls.maxDistance = 42;
    controls.minPolarAngle = Math.PI / 6;
    controls.maxPolarAngle = Math.PI / 2;
    controls.minAzimuthAngle = -Math.PI * (2 / 3);
    controls.maxAzimuthAngle = Math.PI * (2 / 3);
    controls.enabled = true;
    
    console.log('Camera limits and controls restored');
}

// View button functionality
document.addEventListener('DOMContentLoaded', () => {
    const viewButtons = document.querySelectorAll('.view-button');
    
    viewButtons.forEach(button => {
        button.addEventListener('click', () => {
            const viewName = button.getAttribute('data-view');
            
            // Update active button state
            viewButtons.forEach(btn => btn.classList.remove('active'));
            button.classList.add('active');
            
            // Start view transition
            transitionToView(viewName);
            
            // If "default" view, restore limits and controls after transition
            if (viewName === 'default') {
                setTimeout(() => {
                    restoreCameraLimits();
                }, 2100); // After 2-second transition + small delay
            }
        });
    });
    
    // Set default view as active on load
    const defaultButton = document.querySelector('[data-view="default"]');
    if (defaultButton) defaultButton.classList.add('active');
});

// Add event listener
window.addEventListener('click', onMouseClick);

// Performance monitoring
let lastTime = performance.now();
let frames = 0;
let fps = 0;

// Animation loop
function animate() {
    requestAnimationFrame(animate);
    
    // FPS counter
    frames++;
    const currentTime = performance.now();
    if (currentTime >= lastTime + 1000) {
        fps = Math.round((frames * 1000) / (currentTime - lastTime));
        frames = 0;
        lastTime = currentTime;
        document.title = `FPS: ${fps}`;  // Show in browser tab
    }

    // Update camera animation if active (Road click animation)
    updateCameraAnimation();

    // Update view animation if active (view button transitions)
    updateViewAnimation();

    // Only update orbit controls if not animating
    if (!isAnimating && !isViewAnimating) {
        controls.update();
    }
    
    composer.render();  // Use composer instead of renderer for bloom
}

// Handle window resize
window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    composer.setSize(window.innerWidth, window.innerHeight);  // Important! DO NOT CHANGE
});

animate();