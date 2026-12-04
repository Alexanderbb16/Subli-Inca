import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

const MUG_TEXTURE_URL = "assets/studio/goku-taza.webp";

const exteriorProfile = [
    new THREE.Vector2(.78, .06),
    new THREE.Vector2(.9, .09),
    new THREE.Vector2(.96, .16),
    new THREE.Vector2(.98, .28),
    new THREE.Vector2(1.03, 1.58),
    new THREE.Vector2(1.02, 1.68),
    new THREE.Vector2(.98, 1.72)
];

function configureMugTexture(texture, maxAnisotropy) {
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.repeat.set(1, 1);
    texture.offset.set(0, 0);
    texture.anisotropy = Math.min(8, maxAnisotropy || 1);
    texture.needsUpdate = true;
    return texture;
}

function createStudioEnvironmentTexture() {
    const canvas = document.createElement("canvas");
    canvas.width = 1024;
    canvas.height = 512;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("No se pudo crear el entorno de estudio.");
    const sky = ctx.createLinearGradient(0, 0, 0, 512);
    sky.addColorStop(0, "#14110e");
    sky.addColorStop(.5, "#2b2219");
    sky.addColorStop(1, "#060505");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 1024, 512);
    const box = (x, y, w, h, color) => { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); };
    box(60, 120, 150, 210, "#ffffff");
    box(330, 140, 120, 190, "#fff6e0");
    box(570, 110, 170, 230, "#ffffff");
    box(840, 130, 110, 200, "#fff0cf");
    box(240, 90, 22, 270, "#ffffff");
    box(780, 90, 22, 270, "#ffffff");
    box(490, 150, 14, 200, "#fbbf24");
    box(0, 0, 1024, 46, "#f4f1ea");
    const texture = new THREE.CanvasTexture(canvas);
    texture.mapping = THREE.EquirectangularReflectionMapping;
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
}

function createPedestal() {
    const pedestal = new THREE.Group();
    const stoneMaterial = color => new THREE.MeshStandardMaterial({ color, roughness: .34, metalness: .55 });
    const tier = (radiusTop, radiusBottom, height, y, color) => {
        const mesh = new THREE.Mesh(
            new THREE.CylinderGeometry(radiusTop, radiusBottom, height, 96, 1, false),
            stoneMaterial(color)
        );
        mesh.position.y = y;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        pedestal.add(mesh);
    };
    tier(1.18, 1.22, .16, 0, "#1c1713");
    tier(1.44, 1.48, .16, -.16, "#15110e");
    tier(1.74, 1.8, .18, -.33, "#0f0c0a");

    const ring = (radius, y, color, emissive) => {
        const mesh = new THREE.Mesh(
            new THREE.TorusGeometry(radius, .018, 14, 160),
            new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: 1.7, metalness: .85, roughness: .24 })
        );
        mesh.rotation.x = Math.PI / 2;
        mesh.position.y = y;
        pedestal.add(mesh);
    };
    ring(1.185, .082, "#FBBF24", "#F59E0B");
    ring(1.445, -.078, "#F59E0B", "#FBBF24");

    const glowCanvas = document.createElement("canvas");
    glowCanvas.width = 256;
    glowCanvas.height = 256;
    const glowCtx = glowCanvas.getContext("2d");
    if (!glowCtx) throw new Error("No se pudo crear el resplandor del suelo.");
    const glowGradient = glowCtx.createRadialGradient(128, 128, 20, 128, 128, 126);
    glowGradient.addColorStop(0, "rgba(251, 191, 36, .85)");
    glowGradient.addColorStop(.42, "rgba(245, 158, 11, .32)");
    glowGradient.addColorStop(1, "rgba(245, 158, 11, 0)");
    glowCtx.fillStyle = glowGradient;
    glowCtx.fillRect(0, 0, 256, 256);
    const glow = new THREE.Mesh(
        new THREE.PlaneGeometry(7, 7),
        new THREE.MeshBasicMaterial({
            map: new THREE.CanvasTexture(glowCanvas),
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            opacity: .75
        })
    );
    glow.rotation.x = -Math.PI / 2;
    glow.position.y = -.41;
    pedestal.add(glow);

    const shadowCanvas = document.createElement("canvas");
    shadowCanvas.width = 128;
    shadowCanvas.height = 128;
    const shadowContext = shadowCanvas.getContext("2d");
    if (!shadowContext) throw new Error("No se pudo crear la sombra de contacto.");
    const gradient = shadowContext.createRadialGradient(64, 64, 8, 64, 64, 62);
    gradient.addColorStop(0, "rgba(0, 0, 0, 0.65)");
    gradient.addColorStop(.52, "rgba(0, 0, 0, 0.3)");
    gradient.addColorStop(1, "rgba(0, 0, 0, 0)");
    shadowContext.fillStyle = gradient;
    shadowContext.fillRect(0, 0, 128, 128);
    const contactShadow = new THREE.Mesh(
        new THREE.PlaneGeometry(2.14, 2.14),
        new THREE.MeshBasicMaterial({
            map: new THREE.CanvasTexture(shadowCanvas),
            transparent: true,
            depthWrite: false,
            opacity: .85,
            polygonOffset: true,
            polygonOffsetFactor: -1
        })
    );
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = .081;
    contactShadow.renderOrder = 1;
    pedestal.add(contactShadow);

    return pedestal;
}

function createMug() {
    const mug = new THREE.Group();
    const printMaterial = new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: null,
        roughness: .45,
        metalness: 0,
        clearcoat: .12,
        clearcoatRoughness: .45,
        envMapIntensity: .35
    });
    const ceramicBlackMaterial = new THREE.MeshStandardMaterial({
        color: 0x111215,
        roughness: .18,
        metalness: .05,
        map: null
    });

    const outerWall = new THREE.Mesh(new THREE.LatheGeometry(exteriorProfile, 128), ceramicBlackMaterial);
    outerWall.castShadow = true;
    outerWall.receiveShadow = true;
    mug.add(outerWall);

    const height = exteriorProfile[exteriorProfile.length - 1].y - exteriorProfile[0].y;
    const printGeometry = new THREE.LatheGeometry(exteriorProfile, 192, -Math.PI, Math.PI * 2);
    const position = printGeometry.attributes.position;
    const uv = printGeometry.attributes.uv;
    const bottom = exteriorProfile[0].y;
    for (let vertex = 0; vertex < position.count; vertex += 1) {
        uv.setY(vertex, (position.getY(vertex) - bottom) / height);
    }
    uv.needsUpdate = true;

    const printPatch = new THREE.Mesh(printGeometry, printMaterial);
    printPatch.scale.set(1.002, 1, 1.002);
    printPatch.castShadow = true;
    mug.add(printPatch);

    const interiorProfile = [
        new THREE.Vector2(.89, 1.72),
        new THREE.Vector2(.86, 1.67),
        new THREE.Vector2(.88, 1.57),
        new THREE.Vector2(.84, .34),
        new THREE.Vector2(.79, .27)
    ];
    mug.add(new THREE.Mesh(new THREE.LatheGeometry(interiorProfile, 128), ceramicBlackMaterial));

    const topRim = new THREE.Mesh(new THREE.RingGeometry(.89, .98, 128), ceramicBlackMaterial);
    topRim.rotation.x = -Math.PI / 2;
    topRim.position.y = 1.72;
    mug.add(topRim);

    const innerBase = new THREE.Mesh(new THREE.CircleGeometry(.79, 128), ceramicBlackMaterial);
    innerBase.rotation.x = -Math.PI / 2;
    innerBase.position.y = .27;
    mug.add(innerBase);

    const outerBase = new THREE.Mesh(new THREE.CircleGeometry(.78, 128), ceramicBlackMaterial);
    outerBase.rotation.x = Math.PI / 2;
    outerBase.position.y = .06;
    mug.add(outerBase);

    const handleCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(.91, 1.48, 0),
        new THREE.Vector3(1.2, 1.48, 0),
        new THREE.Vector3(1.48, 1.28, 0),
        new THREE.Vector3(1.56, .94, 0),
        new THREE.Vector3(1.48, .59, 0),
        new THREE.Vector3(1.2, .38, 0),
        new THREE.Vector3(.89, .38, 0)
    ]);
    const handle = new THREE.Mesh(new THREE.TubeGeometry(handleCurve, 72, .105, 16, false), ceramicBlackMaterial);
    handle.castShadow = true;
    mug.add(handle);

    const foot = new THREE.Mesh(new THREE.TorusGeometry(.83, .025, 12, 96), ceramicBlackMaterial);
    foot.rotation.x = Math.PI / 2;
    foot.position.y = .12;
    mug.add(foot);

    return { mug, printMaterial };
}

export function mountMugViewer(studio) {
    if (studio.dataset.mugViewerMounted === "true") return;
    studio.dataset.mugViewerMounted = "true";
    const canvas = studio.querySelector("[data-mug-canvas]");
    if (!canvas) throw new Error("No se encontró el canvas del visor 3D.");

    const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.setClearColor(0x000000, 0);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const environmentTexture = createStudioEnvironmentTexture();
    scene.environment = pmrem.fromEquirectangular(environmentTexture).texture;
    scene.environmentIntensity = .65;
    environmentTexture.dispose();
    pmrem.dispose();

    scene.add(new THREE.HemisphereLight(0xffffff, 0x2a2118, 1.35));

    const keyLight = new THREE.DirectionalLight(0xfff4dc, 1.75);
    keyLight.position.set(-3, 5, 5);
    scene.add(keyLight);

    const goldLight = new THREE.PointLight(0xf59e0b, 6.0, 8.5);
    goldLight.position.set(2.4, 1.7, 2.5);
    scene.add(goldLight);

    const fillLight = new THREE.PointLight(0xffffff, 4.2, 8);
    fillLight.position.set(-2.3, 1.4, 2.1);
    scene.add(fillLight);

    const rimLightGold = new THREE.DirectionalLight(0xffe5a3, 3.4);
    rimLightGold.position.set(3.2, 2.7, -3.6);
    scene.add(rimLightGold);

    const rimLightCool = new THREE.DirectionalLight(0xfff7e8, 2.1);
    rimLightCool.position.set(-3.3, 2.2, -3.1);
    scene.add(rimLightCool);

    const handleRimLight = new THREE.PointLight(0xfbbf24, 12, 9);
    handleRimLight.position.set(1.85, 1.2, -2.2);
    scene.add(handleRimLight);

    const camera = new THREE.PerspectiveCamera(36, 1, 0.05, 100);
    const target = new THREE.Vector3(0, .72, 0);
    const initialPolarAngle = Math.PI * 0.44;
    let cameraDistance = 5.4;

    camera.position.set(
        0,
        target.y + Math.cos(initialPolarAngle) * cameraDistance,
        Math.sin(initialPolarAngle) * cameraDistance
    );
    camera.lookAt(target);

    const pedestal = createPedestal();
    scene.add(pedestal);

    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
    const { mug, printMaterial } = createMug();
    // Apoya la base exterior de la taza (y = 0.06) directamente sobre el pedestal (y = 0.082)
    mug.position.y = .022;
    mug.rotation.y = 0;
    scene.add(mug);

    new THREE.TextureLoader().load(MUG_TEXTURE_URL, texture => {
        configureMugTexture(texture, maxAnisotropy);
        printMaterial.map = texture;
        printMaterial.color.setHex(0xffffff);
        printMaterial.needsUpdate = true;
    });

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const controls = new OrbitControls(camera, canvas);
    controls.target.copy(target);
    controls.enableRotate = true;
    controls.enableZoom = false;
    controls.enablePan = false;
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.rotateSpeed = 0.85;
    controls.minPolarAngle = Math.PI * 0.22;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.autoRotate = !reducedMotion;
    controls.autoRotateSpeed = 0.8;
    controls.update();

    // Mantener touch-action: none permanente para que Chrome móvil nunca secuestre el primer gesto vertical
    canvas.style.touchAction = "none";

    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const isClientPointOnMug = (clientX, clientY) => {
        const rect = canvas.getBoundingClientRect();
        if (!rect.width || !rect.height) return false;
        pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
        pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointerNdc, camera);
        return raycaster.intersectObject(mug, true).length > 0;
    };

    let isDraggingMug = false;
    let isMouseDragging = false;
    let lastTouchScrollY = 0;
    let scrollVelocityY = 0;
    let scrollInertiaRaf = 0;
    let wasBackgroundScrollTouch = false;
    let lastInteraction = performance.now();

    const stopScrollInertia = () => {
        if (scrollInertiaRaf) {
            window.cancelAnimationFrame(scrollInertiaRaf);
            scrollInertiaRaf = 0;
        }
        scrollVelocityY = 0;
    };
    window.addEventListener("touchstart", stopScrollInertia, { passive: true, capture: true });

    controls.addEventListener("start", () => {
        controls.autoRotate = false;
        lastInteraction = performance.now();
        studio.classList.add("is-dragging");
        document.body.classList.add("mug-is-dragging");
    });

    controls.addEventListener("end", () => {
        lastInteraction = performance.now();
        if (!isDraggingMug) {
            studio.classList.remove("is-dragging");
            document.body.classList.remove("mug-is-dragging");
        }
    });

    canvas.addEventListener("pointerdown", event => {
        if (event.pointerType === "touch") {
            const hitMug = isClientPointOnMug(event.clientX, event.clientY);
            isDraggingMug = hitMug;
            controls.enabled = hitMug;
            if (hitMug) {
                controls.autoRotate = false;
                lastInteraction = performance.now();
            }
            return;
        }
        isMouseDragging = true;
        controls.enabled = true;
        controls.autoRotate = false;
        lastInteraction = performance.now();
    }, { capture: true });

    canvas.addEventListener("touchstart", event => {
        stopScrollInertia();
        if (!event.touches || event.touches.length !== 1) return;
        const touch = event.touches[0];
        lastTouchScrollY = touch.clientY;
        scrollVelocityY = 0;
        const hitMug = isClientPointOnMug(touch.clientX, touch.clientY);
        isDraggingMug = hitMug;
        wasBackgroundScrollTouch = !hitMug;
        controls.enabled = hitMug;
        if (hitMug) {
            event.preventDefault();
            controls.autoRotate = false;
            lastInteraction = performance.now();
            studio.classList.add("is-dragging");
            document.body.classList.add("mug-is-dragging");
        }
    }, { passive: false, capture: true });

    canvas.addEventListener("touchmove", event => {
        if (!event.touches || event.touches.length !== 1) return;
        if (isDraggingMug) {
            event.preventDefault();
            lastInteraction = performance.now();
            return;
        }
        const currentY = event.touches[0].clientY;
        const deltaY = lastTouchScrollY - currentY;
        lastTouchScrollY = currentY;
        scrollVelocityY = deltaY;
        if (deltaY !== 0) {
            window.scrollBy({ top: deltaY * 1.35, left: 0, behavior: "instant" });
        }
    }, { passive: false, capture: true });

    const finishTouch = () => {
        const shouldCoastScroll = wasBackgroundScrollTouch && !isDraggingMug && Math.abs(scrollVelocityY) > 2;
        wasBackgroundScrollTouch = false;
        isDraggingMug = false;
        controls.enabled = true;
        lastInteraction = performance.now();
        studio.classList.remove("is-dragging");
        document.body.classList.remove("mug-is-dragging");

        if (shouldCoastScroll) {
            const stepScrollInertia = () => {
                scrollVelocityY *= 0.92;
                if (Math.abs(scrollVelocityY) < 0.5) {
                    scrollInertiaRaf = 0;
                    scrollVelocityY = 0;
                    return;
                }
                window.scrollBy({ top: scrollVelocityY * 1.35, left: 0, behavior: "instant" });
                scrollInertiaRaf = window.requestAnimationFrame(stepScrollInertia);
            };
            scrollInertiaRaf = window.requestAnimationFrame(stepScrollInertia);
        }
    };
    canvas.addEventListener("touchend", finishTouch, { passive: true });
    canvas.addEventListener("touchcancel", finishTouch, { passive: true });
    window.addEventListener("pointerup", event => {
        if (event.pointerType !== "touch") isMouseDragging = false;
    }, { passive: true });

    const keySpherical = new THREE.Spherical();
    const keyOffset = new THREE.Vector3();
    studio.addEventListener("keydown", event => {
        const rotations = {
            ArrowLeft: [0, -.16],
            ArrowRight: [0, .16],
            ArrowUp: [-.12, 0],
            ArrowDown: [.12, 0]
        };
        const rotation = rotations[event.key];
        if (!rotation) return;
        event.preventDefault();
        controls.autoRotate = false;
        keyOffset.copy(camera.position).sub(controls.target);
        keySpherical.setFromVector3(keyOffset);
        keySpherical.phi = THREE.MathUtils.clamp(keySpherical.phi + rotation[0], controls.minPolarAngle, controls.maxPolarAngle);
        keySpherical.theta += rotation[1];
        keyOffset.setFromSpherical(keySpherical);
        camera.position.copy(controls.target).add(keyOffset);
        controls.update();
        lastInteraction = performance.now();
    });

    const resizeOffset = new THREE.Vector3();
    const resize = () => {
        const { width, height } = studio.getBoundingClientRect();
        if (!width || !height) return;
        renderer.setSize(width, height, false);
        camera.aspect = width / height;
        const vFov = THREE.MathUtils.degToRad(camera.fov);
        const zForHeight = 3.7 / (2 * Math.tan(vFov / 2));
        const zForWidth = 4.1 / (2 * Math.tan(vFov / 2) * camera.aspect);
        cameraDistance = Math.hypot(Math.max(4.9, zForHeight, zForWidth), 1.4 - target.y);
        resizeOffset.copy(camera.position).sub(controls.target);
        if (resizeOffset.lengthSq() < 1e-6) {
            resizeOffset.set(0, Math.cos(initialPolarAngle), Math.sin(initialPolarAngle));
        }
        resizeOffset.normalize().multiplyScalar(cameraDistance);
        camera.position.copy(controls.target).add(resizeOffset);
        camera.updateProjectionMatrix();
        controls.update();
    };
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(studio);
    resize();

    let isStudioVisible = true;
    if ("IntersectionObserver" in window) {
        const studioVisibilityObserver = new IntersectionObserver(entries => {
            isStudioVisible = entries.some(entry => entry.isIntersecting);
        }, { threshold: 0.01 });
        studioVisibilityObserver.observe(studio);
    }

    const animate = now => {
        requestAnimationFrame(animate);
        if (document.hidden || !isStudioVisible || document.body.classList.contains("qv-open")) {
            return;
        }
        if (!reducedMotion && !isDraggingMug && !isMouseDragging && now - lastInteraction > 2600) {
            controls.autoRotate = true;
        }
        controls.update();
        renderer.render(scene, camera);
    };
    requestAnimationFrame(animate);
}
