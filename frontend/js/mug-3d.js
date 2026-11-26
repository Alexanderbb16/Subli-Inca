import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js";

const exteriorProfile = [
    new THREE.Vector2(.78, .06),
    new THREE.Vector2(.9, .09),
    new THREE.Vector2(.96, .16),
    new THREE.Vector2(.98, .28),
    new THREE.Vector2(1.03, 1.58),
    new THREE.Vector2(1.02, 1.68),
    new THREE.Vector2(.98, 1.72)
];

function getMugSurfaceMetrics() {
    const height = exteriorProfile[exteriorProfile.length - 1].y - exteriorProfile[0].y;
    const radiusIntegral = exteriorProfile.slice(1).reduce((area, point, index) => {
        const previous = exteriorProfile[index];
        return area + (point.y - previous.y) * (point.x + previous.x) / 2;
    }, 0);
    const averageRadius = radiusIntegral / height;
    return { height, perimeter: 2 * Math.PI * averageRadius };
}

function configureMugTexture(texturaNavidad) {
    texturaNavidad.colorSpace = THREE.SRGBColorSpace;
    texturaNavidad.wrapS = THREE.ClampToEdgeWrapping;
    texturaNavidad.wrapT = THREE.ClampToEdgeWrapping;
    texturaNavidad.repeat.set(1, 1);
    texturaNavidad.offset.set(0, 0);
    texturaNavidad.anisotropy = 8;
    texturaNavidad.needsUpdate = true;
    return texturaNavidad;
}

function createMugArtwork() {
    const canvas = document.createElement("canvas");
    canvas.height = 680;
    const { height, perimeter } = getMugSurfaceMetrics();
    canvas.width = Math.round(canvas.height * perimeter / height);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("No se pudo crear el lienzo de la textura.");

    const width = canvas.width;
    const centerX = width / 2;
    const moduleWidth = width / 32;
    context.fillStyle = "#121212";
    context.fillRect(0, 0, canvas.width, canvas.height);

    const background = context.createLinearGradient(0, 0, 0, canvas.height);
    background.addColorStop(0, "#17110d");
    background.addColorStop(.5, "#121212");
    background.addColorStop(1, "#18100f");
    context.fillStyle = background;
    context.fillRect(0, 0, width, canvas.height);

    const gold = "#f4ce69";
    const brightGold = "#fff0a8";
    const red = "#b51f2b";
    const white = "#fff4df";
    const drawSnowflake = (x, y, radius, color) => {
        context.save();
        context.translate(x, y);
        context.strokeStyle = color;
        context.lineWidth = Math.max(2, radius * .1);
        context.lineCap = "round";
        for (let arm = 0; arm < 6; arm += 1) {
            context.rotate(Math.PI / 3);
            context.beginPath();
            context.moveTo(0, 0);
            context.lineTo(0, -radius);
            context.moveTo(0, -radius * .58);
            context.lineTo(-radius * .22, -radius * .78);
            context.moveTo(0, -radius * .58);
            context.lineTo(radius * .22, -radius * .78);
            context.stroke();
        }
        context.restore();
    };

    const drawChakana = (x, y, size, color) => {
        const arm = size * .22;
        context.save();
        context.translate(x, y);
        context.strokeStyle = color;
        context.lineWidth = Math.max(2, size * .075);
        context.lineJoin = "miter";
        context.beginPath();
        context.moveTo(-arm, -size);
        context.lineTo(arm, -size);
        context.lineTo(arm, -arm);
        context.lineTo(size, -arm);
        context.lineTo(size, arm);
        context.lineTo(arm, arm);
        context.lineTo(arm, size);
        context.lineTo(-arm, size);
        context.lineTo(-arm, arm);
        context.lineTo(-size, arm);
        context.lineTo(-size, -arm);
        context.lineTo(-arm, -arm);
        context.closePath();
        context.stroke();
        context.strokeRect(-arm * .46, -arm * .46, arm * .92, arm * .92);
        context.restore();
    };

    const drawStar = (x, y, radius, color) => {
        context.save();
        context.translate(x, y);
        context.fillStyle = color;
        context.shadowColor = color;
        context.shadowBlur = radius * 2;
        context.beginPath();
        context.moveTo(0, -radius);
        context.lineTo(radius * .22, -radius * .22);
        context.lineTo(radius, 0);
        context.lineTo(radius * .22, radius * .22);
        context.lineTo(0, radius);
        context.lineTo(-radius * .22, radius * .22);
        context.lineTo(-radius, 0);
        context.lineTo(-radius * .22, -radius * .22);
        context.closePath();
        context.fill();
        context.restore();
    };

    const drawGuard = (y, direction) => {
        context.save();
        context.strokeStyle = gold;
        context.lineWidth = 3;
        context.beginPath();
        context.moveTo(0, y - direction * 34);
        context.lineTo(width, y - direction * 34);
        context.moveTo(0, y + direction * 34);
        context.lineTo(width, y + direction * 34);
        context.stroke();
        context.strokeStyle = red;
        context.lineWidth = 2;
        context.beginPath();
        context.moveTo(0, y - direction * 24);
        context.lineTo(width, y - direction * 24);
        context.moveTo(0, y + direction * 24);
        context.lineTo(width, y + direction * 24);
        context.stroke();
        for (let index = 0; index < 32; index += 1) {
            const x = (index + .5) * moduleWidth;
            drawChakana(x, y, 12, index % 4 === 0 ? white : index % 2 === 0 ? gold : red);
            context.strokeStyle = index % 2 === 0 ? gold : white;
            context.lineWidth = 2;
            context.beginPath();
            context.moveTo(x - moduleWidth * .32, y);
            context.lineTo(x, y - direction * 15);
            context.lineTo(x + moduleWidth * .32, y);
            context.lineTo(x, y + direction * 15);
            context.closePath();
            context.stroke();
        }
        context.restore();
    };

    drawGuard(60, -1);
    drawGuard(620, 1);

    for (let column = 0; column < 32; column += 1) {
        const x = (column + .5) * moduleWidth;
        const rows = [
            145 + (column % 4) * 13,
            530 - (column % 4) * 11
        ];
        rows.forEach((y, row) => {
            const inFrontArtwork = Math.abs(x - centerX) < width * .13 && y > 145 && y < 535;
            if (inFrontArtwork) return;
            if (column % 4 === 0) {
                drawSnowflake(x, y, row === 0 ? 17 : 14, column % 2 === 0 ? white : gold);
            } else {
                drawStar(x, y, 5 + (column % 3), column % 2 === 0 ? brightGold : gold);
            }
        });
        if (column % 2 === 0) {
            drawStar(x, 330 + (column % 4 - 1.5) * 28, 4, red);
        }
    }

    context.save();
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.shadowColor = "rgba(255, 190, 55, .8)";
    context.shadowBlur = 22;
    const title = context.createLinearGradient(0, 120, 0, 235);
    title.addColorStop(0, "#fff4bd");
    title.addColorStop(.42, "#f6ca52");
    title.addColorStop(1, "#b77719");
    context.fillStyle = title;
    context.font = "700 96px Georgia, 'Times New Roman', serif";
    context.letterSpacing = "10px";
    context.fillText("SUBLI-INCA", centerX, 178);
    context.shadowBlur = 0;
    context.strokeStyle = "rgba(255, 244, 189, .78)";
    context.lineWidth = 2;
    context.strokeText("SUBLI-INCA", centerX, 178);

    const hatX = centerX + 345;
    context.save();
    context.translate(hatX, 126);
    context.rotate(.18);
    context.fillStyle = red;
    context.beginPath();
    context.moveTo(-34, 24);
    context.quadraticCurveTo(-15, -20, 20, -44);
    context.quadraticCurveTo(17, -8, 47, 5);
    context.lineTo(40, 27);
    context.closePath();
    context.fill();
    context.fillStyle = white;
    context.beginPath();
    context.ellipse(6, 24, 43, 10, 0, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.arc(22, -39, 11, 0, Math.PI * 2);
    context.fill();
    context.restore();
    context.restore();

    context.save();
    context.translate(centerX, 0);
    const mountain = context.createLinearGradient(0, 245, 0, 455);
    mountain.addColorStop(0, "#412015");
    mountain.addColorStop(.55, "#26180f");
    mountain.addColorStop(1, "#17110d");
    context.fillStyle = mountain;
    context.strokeStyle = gold;
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(-495, 420);
    context.lineTo(-360, 312);
    context.lineTo(-258, 365);
    context.lineTo(-85, 250);
    context.lineTo(28, 336);
    context.lineTo(190, 268);
    context.lineTo(318, 353);
    context.lineTo(405, 304);
    context.lineTo(495, 420);
    context.closePath();
    context.fill();
    context.stroke();
    context.strokeStyle = "rgba(255, 231, 160, .78)";
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(-420, 400);
    context.lineTo(-360, 312);
    context.lineTo(-295, 374);
    context.moveTo(-140, 330);
    context.lineTo(-85, 250);
    context.lineTo(-20, 342);
    context.moveTo(135, 320);
    context.lineTo(190, 268);
    context.lineTo(258, 365);
    context.stroke();

    context.fillStyle = "#d3a83b";
    for (let row = 0; row < 4; row += 1) {
        const y = 365 + row * 17;
        const inset = row * 28;
        context.fillRect(-290 + inset, y, 580 - inset * 2, 10);
    }
    for (let column = -5; column <= 5; column += 1) {
        const x = column * 43 - 18;
        const buildingHeight = 38 + (Math.abs(column) % 3) * 7;
        context.fillStyle = "#e7bd53";
        context.fillRect(x, 360 - buildingHeight, 36, buildingHeight);
        context.fillStyle = "#25150e";
        context.fillRect(x + 12, 333 - buildingHeight / 2, 8, 15);
    }
    context.strokeStyle = "#fff0a8";
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(-330, 435);
    context.lineTo(330, 435);
    context.stroke();
    context.restore();

    context.save();
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.shadowColor = "rgba(255, 190, 55, .7)";
    context.shadowBlur = 14;
    context.fillStyle = "#fff0a8";
    context.font = "700 30px Georgia, 'Times New Roman', serif";
    context.letterSpacing = "8px";
    context.fillText("FELIZ NAVIDAD", centerX, 482);
    context.shadowBlur = 0;
    context.fillStyle = white;
    context.font = "600 17px Georgia, 'Times New Roman', serif";
    context.letterSpacing = "5px";
    context.fillText("EDICIÓN NAVIDEÑA · HECHO CON IDENTIDAD ANDINA", centerX, 515);
    drawSnowflake(centerX - 330, 485, 14, gold);
    drawSnowflake(centerX + 330, 485, 14, gold);
    context.restore();

    return configureMugTexture(new THREE.CanvasTexture(canvas));
}

function createCoaster() {
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 256;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("No se pudo crear la textura de la base.");

    context.fillStyle = "#342c23";
    context.fillRect(0, 0, canvas.width, canvas.height);
    let seed = 41;
    for (let i = 0; i < 900; i += 1) {
        seed = (seed * 1664525 + 1013904223) % 4294967296;
        const x = (seed / 4294967296) * canvas.width;
        seed = (seed * 1664525 + 1013904223) % 4294967296;
        const y = (seed / 4294967296) * canvas.height;
        const size = .5 + (i % 4) * .35;
        context.fillStyle = i % 9 === 0 ? "#a7834b" : i % 2 === 0 ? "#655747" : "#1d1915";
        context.globalAlpha = .16 + (i % 3) * .04;
        context.beginPath();
        context.arc(x, y, size, 0, Math.PI * 2);
        context.fill();
    }
    context.globalAlpha = 1;

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;

    const coaster = new THREE.Group();
    const stone = new THREE.Mesh(
        new THREE.CylinderGeometry(1.16, 1.22, .16, 96),
        new THREE.MeshStandardMaterial({ color: "#b3a28b", map: texture, roughness: .72, metalness: .08 })
    );
    stone.position.y = 0;
    stone.castShadow = true;
    stone.receiveShadow = true;
    coaster.add(stone);

    const goldEdge = new THREE.Mesh(
        new THREE.TorusGeometry(1.145, .014, 10, 128),
        new THREE.MeshStandardMaterial({ color: "#c9a653", metalness: .66, roughness: .32 })
    );
    goldEdge.rotation.x = Math.PI / 2;
    goldEdge.position.y = .066;
    coaster.add(goldEdge);

    const shadowCanvas = document.createElement("canvas");
    shadowCanvas.width = 128;
    shadowCanvas.height = 128;
    const shadowContext = shadowCanvas.getContext("2d");
    if (!shadowContext) throw new Error("No se pudo crear la sombra de contacto.");
    const gradient = shadowContext.createRadialGradient(64, 64, 8, 64, 64, 62);
    gradient.addColorStop(0, "rgba(8, 5, 2, 0.58)");
    gradient.addColorStop(.52, "rgba(8, 5, 2, 0.27)");
    gradient.addColorStop(1, "rgba(8, 5, 2, 0)");
    shadowContext.fillStyle = gradient;
    shadowContext.fillRect(0, 0, 128, 128);

    const contactShadow = new THREE.Mesh(
        new THREE.PlaneGeometry(2.18, 2.18),
        new THREE.MeshBasicMaterial({
            map: new THREE.CanvasTexture(shadowCanvas),
            transparent: true,
            depthWrite: false,
            opacity: .8,
            polygonOffset: true,
            polygonOffsetFactor: -1
        })
    );
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = .081;
    contactShadow.renderOrder = 1;
    coaster.add(contactShadow);

    return coaster;
}

function createMug(texturaNavidad) {
    const mug = new THREE.Group();
    const printMaterial = new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: texturaNavidad,
        roughness: .18,
        metalness: .03,
        clearcoat: 1,
        clearcoatRoughness: .1
    });
    const blackPorcelain = new THREE.MeshPhysicalMaterial({
        color: "#121212",
        roughness: .18,
        metalness: .1,
        clearcoat: 1,
        clearcoatRoughness: .1
    });

    const outerWall = new THREE.Mesh(new THREE.LatheGeometry(exteriorProfile, 128), blackPorcelain);
    outerWall.castShadow = true;
    outerWall.receiveShadow = true;
    mug.add(outerWall);

    const createPrintGeometry = () => {
        const height = exteriorProfile[exteriorProfile.length - 1].y - exteriorProfile[0].y;
        const geometry = new THREE.LatheGeometry(exteriorProfile, 192, -Math.PI, Math.PI * 2);
        const position = geometry.attributes.position;
        const uv = geometry.attributes.uv;
        const bottom = exteriorProfile[0].y;
        for (let vertex = 0; vertex < position.count; vertex += 1) {
            uv.setY(vertex, (position.getY(vertex) - bottom) / height);
        }
        uv.needsUpdate = true;
        return geometry;
    };
    const printPatch = new THREE.Mesh(createPrintGeometry(), printMaterial);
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
    const innerWall = new THREE.Mesh(new THREE.LatheGeometry(interiorProfile, 128), blackPorcelain);
    mug.add(innerWall);

    const topRim = new THREE.Mesh(
        new THREE.RingGeometry(.89, .98, 128),
        blackPorcelain
    );
    topRim.rotation.x = -Math.PI / 2;
    topRim.position.y = 1.72;
    mug.add(topRim);

    const innerBase = new THREE.Mesh(new THREE.CircleGeometry(.79, 128), blackPorcelain);
    innerBase.rotation.x = -Math.PI / 2;
    innerBase.position.y = .27;
    mug.add(innerBase);

    const outerBase = new THREE.Mesh(new THREE.CircleGeometry(.78, 128), blackPorcelain);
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
    const handle = new THREE.Mesh(new THREE.TubeGeometry(handleCurve, 72, .105, 16, false), blackPorcelain);
    handle.castShadow = true;
    mug.add(handle);

    const foot = new THREE.Mesh(
        new THREE.TorusGeometry(.83, .025, 12, 96),
        blackPorcelain
    );
    foot.rotation.x = Math.PI / 2;
    foot.position.y = .12;
    mug.add(foot);

    return mug;
}

export function mountMugViewer(studio) {
    const canvas = studio.querySelector("[data-mug-canvas]");
    if (!canvas) throw new Error("No se encontró el canvas del visor 3D.");

    const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setClearColor(0x000000, 0);

    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xffedc2, 0x24170e, 2.1));

    const keyLight = new THREE.DirectionalLight(0xfff4dc, 3.2);
    keyLight.position.set(-3, 5, 5);
    scene.add(keyLight);

    const goldLight = new THREE.PointLight(0xe5a91a, 18, 8);
    goldLight.position.set(2.4, 1.7, 2.4);
    scene.add(goldLight);

    const fillLight = new THREE.PointLight(0xffffff, 8, 8);
    fillLight.position.set(-2.2, 1.4, 2);
    scene.add(fillLight);

    const camera = new THREE.PerspectiveCamera(38, 1, .1, 100);
    camera.position.set(0, 1.03, 4.2);
    camera.lookAt(0, .98, 0);

    scene.add(createCoaster());
    const texturaNavidad = createMugArtwork();
    const mug = createMug(texturaNavidad);
    mug.position.y = .03;
    scene.add(mug);

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let activePointer = null;
    let previousX = 0;
    let previousY = 0;
    let velocityY = 0;
    let velocityX = 0;
    let lastInteraction = performance.now();

    studio.addEventListener("pointerdown", event => {
        activePointer = event.pointerId;
        studio.classList.add("is-dragging");
        document.body.classList.add("mug-is-dragging");
        previousX = event.clientX;
        previousY = event.clientY;
        lastInteraction = performance.now();
        studio.setPointerCapture(event.pointerId);
    });

    studio.addEventListener("pointermove", event => {
        if (activePointer !== event.pointerId) return;
        const deltaX = event.clientX - previousX;
        const deltaY = event.clientY - previousY;
        mug.rotation.y += deltaX * .012;
        mug.rotation.x = THREE.MathUtils.clamp(mug.rotation.x + deltaY * .006, -.48, .48);
        velocityY = deltaX * .0012;
        velocityX = deltaY * .0005;
        previousX = event.clientX;
        previousY = event.clientY;
        lastInteraction = performance.now();
    });

    const finishPointer = event => {
        if (activePointer === event.pointerId) {
            activePointer = null;
            studio.classList.remove("is-dragging");
            document.body.classList.remove("mug-is-dragging");
        }
    };
    studio.addEventListener("pointerup", finishPointer);
    studio.addEventListener("pointercancel", finishPointer);
    studio.addEventListener("lostpointercapture", finishPointer);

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
        mug.rotation.x = THREE.MathUtils.clamp(mug.rotation.x + rotation[0], -.48, .48);
        mug.rotation.y += rotation[1];
        lastInteraction = performance.now();
        velocityX = 0;
        velocityY = 0;
    });

    const resize = () => {
        const { width, height } = studio.getBoundingClientRect();
        if (!width || !height) return;
        renderer.setSize(width, height, false);
        camera.aspect = width / height;
        camera.position.z = Math.max(3.4, 2.9 / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect));
        camera.lookAt(0, .98, 0);
        camera.updateProjectionMatrix();
    };
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(studio);
    resize();

    let previousFrame = performance.now();
    const animate = now => {
        requestAnimationFrame(animate);
        const elapsed = Math.min((now - previousFrame) / 16.67, 2);
        previousFrame = now;
        if (activePointer === null) {
            mug.rotation.y += velocityY * elapsed;
            mug.rotation.x = THREE.MathUtils.clamp(mug.rotation.x + velocityX * elapsed, -.48, .48);
            velocityY *= Math.pow(.94, elapsed);
            velocityX *= Math.pow(.94, elapsed);
            if (!reducedMotion && now - lastInteraction > 2600 && Math.abs(velocityY) < .001) {
                mug.rotation.y += .0015 * elapsed;
            }
        }
        renderer.render(scene, camera);
    };
    requestAnimationFrame(animate);
}
