// ============================================================
// THREE.JS VOLCANIC WORLD RENDERER — MELTDOWN EDITION v4
// Full 3D: platforms, hazards, gems, characters, environment
// Android-optimised: mesh pooling, adaptive particles, texture LOD
// ============================================================

const IS_MOBILE = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || window.innerWidth < 1024;

let scene, camera, renderer;
let mainLight, ambientLight, playerLight;
let lavaGlow1, lavaGlow2, lavaGlow3;
let platformMeshes = [], trapMeshes = [], gemMeshes = [];
let checkpointMeshes = [], projectileMeshes = [];
// Projectile mesh pool — reuse instead of create/destroy every frame
let projPool = [], projPoolActive = [];
let playerMesh;
let materials = {};
let lavaTexture, rockTexture, lavaOceanMat;
let bgSky, bgMtnFar, bgMtnMid, bgMtnNear;
let lavaOcean, lavaOcean2;
let lavaEmbers, ashParticles;
// Pre-shared read-only geometries for projectiles
const _projGeo = new THREE.SphereGeometry(7, IS_MOBILE ? 4 : 6, IS_MOBILE ? 4 : 6);
const _projMat = new THREE.MeshBasicMaterial({ color: 0xff3300 });
const PROJ_POOL_SIZE = 24;

// ============================================================
// INIT
// ============================================================
function initThree() {
    renderer = new THREE.WebGLRenderer({ antialias: !IS_MOBILE, powerPreference: 'high-performance' });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, IS_MOBILE ? 1.0 : 1.5));
    renderer.shadowMap.enabled = !IS_MOBILE; // Disable shadows entirely on mobile
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = IS_MOBILE ? 1.0 : 1.1;

    renderer.domElement.id = 'threeCanvas';
    Object.assign(renderer.domElement.style, { position:'absolute', top:'0', left:'0', zIndex:'1' });
    document.body.insertBefore(renderer.domElement, document.body.firstChild);

    scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x1a0600, 0.00032);
    scene.background = new THREE.Color(0x080200);

    camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 1, 9000);
    camera.position.set(300, 280, 490);

    // Volcanic lighting
    ambientLight = new THREE.AmbientLight(0xff5500, 0.22);
    scene.add(ambientLight);

    mainLight = new THREE.DirectionalLight(0xff9944, 0.55);
    mainLight.position.set(500, 900, 500);
    mainLight.castShadow = true;
    mainLight.shadow.mapSize.set(512, 512);
    mainLight.shadow.camera.left = -1500;
    mainLight.shadow.camera.right = 1500;
    mainLight.shadow.camera.top  = 800;
    mainLight.shadow.camera.bottom = -400;
    scene.add(mainLight);

    lavaGlow1 = new THREE.PointLight(0xff3300, 5.5, 750);
    lavaGlow1.position.set(0, -55, 45);
    scene.add(lavaGlow1);

    lavaGlow2 = new THREE.PointLight(0xff6600, 4.5, 650);
    lavaGlow2.position.set(1000, -55, 45);
    scene.add(lavaGlow2);

    lavaGlow3 = new THREE.PointLight(0xff2200, 5, 650);
    lavaGlow3.position.set(-500, -55, 45);
    scene.add(lavaGlow3);

    playerLight = new THREE.PointLight(0xff8833, 3.5, 420);
    playerLight.castShadow = false;
    scene.add(playerLight);

    // Build world — use smaller textures on mobile to save VRAM
    const texSize = IS_MOBILE ? 256 : 512;
    lavaTexture = buildLavaTexture(texSize, texSize);
    rockTexture = buildRockTexture(texSize, texSize);
    initMaterials();
    createVolcanicBackground();
    createLavaOcean();
    createLavaEmbers();
    if (!IS_MOBILE) createAshParticles(); // Ash skipped on mobile

    // Pre-fill projectile pool
    for (let i = 0; i < PROJ_POOL_SIZE; i++) {
        const m = new THREE.Mesh(_projGeo, _projMat);
        m.visible = false;
        scene.add(m);
        projPool.push(m);
    }

    window.addEventListener('resize', onWindowResize);
    recreatePlayerMesh();
}

function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}

function to3DY(y) { return 600 - y; }

// ============================================================
// TEXTURE BUILDERS
// ============================================================
function buildLavaTexture(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');

    ctx.fillStyle = '#0e0805'; ctx.fillRect(0, 0, w, h);

    // Basalt polygon patches
    for (let i = 0; i < 55; i++) {
        const px = Math.random() * w, py = Math.random() * h;
        const r = 8 + Math.random() * 24, sides = 5 + Math.floor(Math.random() * 4);
        ctx.beginPath();
        for (let s = 0; s < sides; s++) {
            const a = (s / sides) * Math.PI * 2;
            const rx = r * (0.6 + Math.random() * 0.6);
            s === 0 ? ctx.moveTo(px + Math.cos(a)*rx, py + Math.sin(a)*rx)
                    : ctx.lineTo(px + Math.cos(a)*rx, py + Math.sin(a)*rx);
        }
        ctx.closePath();
        const g = ctx.createRadialGradient(px, py, 0, px, py, r);
        g.addColorStop(0, '#1e1008'); g.addColorStop(1, '#0a0503');
        ctx.fillStyle = g; ctx.fill();
    }

    // Glowing lava cracks
    ctx.save(); ctx.lineJoin = 'round';
    for (let i = 0; i < 40; i++) {
        let x = Math.random() * w, y = Math.random() * h;
        ctx.beginPath(); ctx.moveTo(x, y);
        for (let j = 0; j < 5; j++) {
            x += (Math.random() - 0.5) * 65; y += (Math.random() - 0.5) * 65; ctx.lineTo(x, y);
        }
        ctx.strokeStyle = Math.random() > 0.4 ? '#ff3300' : '#ff7700';
        ctx.lineWidth = 2 + Math.random() * 3; ctx.shadowBlur = 16; ctx.shadowColor = '#ff5500'; ctx.stroke();
    }
    // Yellow hot cores
    for (let i = 0; i < 22; i++) {
        const px = Math.random() * w, py = Math.random() * h;
        const g2 = ctx.createRadialGradient(px, py, 0, px, py, 14);
        g2.addColorStop(0, 'rgba(255,230,80,0.9)'); g2.addColorStop(0.4, 'rgba(255,100,0,0.55)'); g2.addColorStop(1, 'rgba(255,50,0,0)');
        ctx.fillStyle = g2; ctx.beginPath(); ctx.arc(px, py, 14, 0, Math.PI*2); ctx.fill();
    }
    ctx.restore();

    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    return tex;
}

function buildRockTexture(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#100a07'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) {
        ctx.fillStyle = `rgba(${20+Math.random()*25},${8+Math.random()*12},${4+Math.random()*6},0.7)`;
        ctx.fillRect(Math.random()*w, Math.random()*h, 2+Math.random()*8, 2+Math.random()*8);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    return tex;
}

function buildMountainCanvas(w, h, numPeaks, peakMinH, peakMaxH, rockColor, rimColor, lavaAccent) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const ctx = c.getContext('2d'); ctx.clearRect(0, 0, w, h);

    const pts = [{ x:0, y:h }];
    let x = 0;
    while (x <= w) {
        const isPeak = Math.random() > 0.38;
        const y = isPeak ? h - peakMinH - Math.random()*(peakMaxH-peakMinH) : h - peakMinH*(0.08+Math.random()*0.35);
        pts.push({ x, y });
        x += (w / (numPeaks * 4)) * (0.4 + Math.random());
    }
    pts.push({ x:w, y:h }); pts.push({ x:0, y:h });

    ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) {
        const p = pts[i], prev = pts[i-1];
        ctx.quadraticCurveTo(prev.x, prev.y, (prev.x+p.x)/2, (prev.y+p.y)/2);
    }
    ctx.closePath();
    const fg = ctx.createLinearGradient(0, h-peakMaxH, 0, h);
    fg.addColorStop(0, rockColor); fg.addColorStop(0.65, rimColor); fg.addColorStop(1, lavaAccent);
    ctx.fillStyle = fg; ctx.fill();

    // Base lava glow
    const gg = ctx.createLinearGradient(0, h-70, 0, h);
    gg.addColorStop(0,'rgba(255,80,0,0)'); gg.addColorStop(0.5,'rgba(255,55,0,0.45)'); gg.addColorStop(1,'rgba(255,130,0,0.95)');
    ctx.fillStyle = gg; ctx.fillRect(0, h-70, w, 70);

    // Lava veins
    ctx.save(); ctx.shadowBlur = 9; ctx.shadowColor = '#ff4400'; ctx.strokeStyle = '#ff4400'; ctx.lineWidth = 1.5;
    for (let i = 0; i < numPeaks*3; i++) {
        const vx = Math.random()*w, vy = h - peakMinH*(0.25+Math.random()*0.7);
        ctx.beginPath(); ctx.moveTo(vx, vy);
        let cx = vx, cy = vy;
        for (let s = 0; s < 5; s++) { cx += (Math.random()-0.5)*28; cy += 8+Math.random()*22; ctx.lineTo(cx, cy); }
        ctx.stroke();
    }
    ctx.restore();
    return c;
}

function buildSkyCanvas(w, h) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0,'#020001'); grad.addColorStop(0.2,'#060108'); grad.addColorStop(0.45,'#180500');
    grad.addColorStop(0.65,'#3d0f00'); grad.addColorStop(0.8,'#7a2200'); grad.addColorStop(0.92,'#cc4400'); grad.addColorStop(1,'#ff6600');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,180,120,0.45)';
    for (let i = 0; i < 300; i++) {
        const sz = Math.random()*1.5+0.3;
        ctx.beginPath(); ctx.arc(Math.random()*w, Math.random()*h*0.42, sz, 0, Math.PI*2); ctx.fill();
    }
    for (let i = 0; i < 7; i++) {
        const cx=Math.random()*w, cy=h*0.28+Math.random()*h*0.32, cr=90+Math.random()*130;
        const cg = ctx.createRadialGradient(cx,cy,0,cx,cy,cr);
        cg.addColorStop(0,'rgba(55,18,5,0.28)'); cg.addColorStop(1,'rgba(0,0,0,0)');
        ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(cx,cy,cr,0,Math.PI*2); ctx.fill();
    }
    return c;
}

// ============================================================
// MATERIALS
// ============================================================
function initMaterials() {
    lavaTexture.repeat.set(2.5, 1.5);

    materials.platformBody = new THREE.MeshStandardMaterial({
        map: lavaTexture, color: 0x1e0d06, roughness: 0.78, metalness: 0.12
    });
    materials.platformTop = new THREE.MeshStandardMaterial({
        emissive: 0xff4400, emissiveIntensity: 1.0, roughness: 0.3, metalness: 0.4,
        map: lavaTexture, emissiveMap: lavaTexture, color: 0x3a1505
    });
    materials.platformFalling = new THREE.MeshStandardMaterial({
        map: lavaTexture, emissiveMap: lavaTexture, emissive: 0xff1100,
        emissiveIntensity: 1.8, roughness: 0.5, metalness: 0.1, color: 0x3d0a05
    });
    materials.platformConveyor = new THREE.MeshStandardMaterial({
        map: lavaTexture, emissiveMap: lavaTexture, emissive: 0xffcc00,
        emissiveIntensity: 1.2, roughness: 0.4, metalness: 0.4, color: 0x2e1f05
    });
    materials.platformFragile = new THREE.MeshStandardMaterial({
        map: lavaTexture, emissiveMap: lavaTexture, emissive: 0xff5500,
        emissiveIntensity: 1.4, roughness: 0.8, metalness: 0.05, color: 0x1f0e07
    });
    materials.platformMoving = new THREE.MeshStandardMaterial({
        map: lavaTexture, emissiveMap: lavaTexture, emissive: 0xff6600,
        emissiveIntensity: 1.0, roughness: 0.5, metalness: 0.3, color: 0x251408
    });

    materials.metal  = new THREE.MeshStandardMaterial({ color: 0x1a1208, roughness: 0.15, metalness: 0.95 });
    materials.darkMetal = new THREE.MeshStandardMaterial({ color: 0x0e0905, roughness: 0.2, metalness: 0.9 });
    materials.redGlow  = new THREE.MeshBasicMaterial({ color: 0xff2200 });
    materials.greenGlow= new THREE.MeshBasicMaterial({ color: 0x22ff55 });
    materials.orangeGlow= new THREE.MeshBasicMaterial({ color: 0xff8800 });
    materials.whiteGlow= new THREE.MeshBasicMaterial({ color: 0xffffff });
    materials.gemGreen = new THREE.MeshStandardMaterial({ color:0x22ff88, emissive:0x00ee55, emissiveIntensity:1.5, roughness:0.05, metalness:0.9, transparent:true, opacity:0.85 });
    materials.gemBlue  = new THREE.MeshStandardMaterial({ color:0x44aaff, emissive:0x0066ff, emissiveIntensity:1.5, roughness:0.05, metalness:0.9, transparent:true, opacity:0.85 });
    materials.gemRed   = new THREE.MeshStandardMaterial({ color:0xff4444, emissive:0xff0000, emissiveIntensity:1.5, roughness:0.05, metalness:0.9, transparent:true, opacity:0.85 });
    materials.dangerGlow = new THREE.MeshBasicMaterial({ color: 0xff3300 });
}

// ============================================================
// PLATFORM BUILDER — detailed lava-rock assembly
// ============================================================
function buildPlatformMesh(p) {
    const grp = new THREE.Group();
    const W = p.w, H = p.h, D = 90;

    // Choose body material
    let bodyMat = materials.platformBody;
    let isMoving = false;
    if (p.type === 'falling')  { bodyMat = materials.platformFalling; }
    else if (p.type === 'conveyor') { bodyMat = materials.platformConveyor; }
    else if (p.type === 'fragile')  { bodyMat = materials.platformFragile; }
    else if (p.type === 'movingH' || p.type === 'movingV') { bodyMat = materials.platformMoving; isMoving = true; }
    else if (p.type === 'trapdoor') {
        bodyMat = new THREE.MeshStandardMaterial({
            map: lavaTexture,
            emissiveMap: lavaTexture,
            emissive: 0xff00ff,
            emissiveIntensity: 1.5,
            roughness: 0.3,
            metalness: 0.8,
            color: 0x2e053a
        });
    }

    // ── Main basalt body ──────────────────────────────────
    // Shared geometry cache to avoid garbage collection delays
    if (!window.geoCache) window.geoCache = {};
    const geoKey = `${W}_${H}_${D}`;
    if (!window.geoCache[geoKey]) {
        window.geoCache[geoKey] = new THREE.BoxGeometry(W, H, D);
    }
    const bodyGeo = window.geoCache[geoKey];
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.castShadow = false; // Shadow casting disabled globally for performance
    body.receiveShadow = false;
    grp.add(body);

    // ── Glowing top lava surface ──────────────────────────
    const topGeoKey = `top_${W}_${D}`;
    if (!window.geoCache[topGeoKey]) {
        window.geoCache[topGeoKey] = new THREE.BoxGeometry(W, 6, D + 2);
    }
    const topGeo = window.geoCache[topGeoKey];
    const topSurf = new THREE.Mesh(topGeo, materials.platformTop.clone());
    topSurf.position.y = H / 2 + 3;
    grp.add(topSurf);

    // ── Emissive edge glow lines ──────────────────────────
    const edgeGeoKey = `edge_${W}_${H}_${D}`;
    if (!window.geoCache[edgeGeoKey]) {
        window.geoCache[edgeGeoKey] = new THREE.EdgesGeometry(new THREE.BoxGeometry(W + 2, H + 2, D + 2));
    }
    const edgeGeo = window.geoCache[edgeGeoKey];
    const edgeColor = p.type === 'falling' ? 0xff1100 :
                      p.type === 'conveyor' ? 0xffcc00 :
                      p.type === 'fragile'  ? 0xff5500 :
                      isMoving              ? 0xff9900 : 0xff4400;
    const lineMat = new THREE.LineBasicMaterial({ color: edgeColor, linewidth: 1 });
    const edges = new THREE.LineSegments(edgeGeo, lineMat);
    grp.add(edges);

    // ── Lava drip points (desktop only) ──
    if (!IS_MOBILE) {
        if (!window.geoCache['drip_sm']) window.geoCache['drip_sm'] = new THREE.SphereGeometry(2.5, 4, 4);
        const dripGeo = window.geoCache['drip_sm'];
        const dripMat = materials.redGlow;
        for (let i = 0; i < 4; i++) {
            const drip = new THREE.Mesh(dripGeo, dripMat);
            drip.position.set(
                (Math.random() - 0.5) * W * 0.8,
                -H / 2 - 4 - Math.random() * 12,
                (Math.random() - 0.5) * D * 0.6
            );
            grp.add(drip);
        }
    }

    // ── Conveyor: animated arrow markers (stored for update) ─
    if (p.type === 'conveyor') {
        const arrowGroup = new THREE.Group();
        const arrowCount = Math.floor(W / 60);
        for (let i = 0; i < arrowCount; i++) {
            const aGeo = new THREE.ConeGeometry(7, 18, 4);
            const aMesh = new THREE.Mesh(aGeo, new THREE.MeshBasicMaterial({ color: 0xffdd00 }));
            aGeo.rotateZ(-Math.PI / 2);
            aMesh.position.set(-W / 2 + 30 + i * 60, H / 2 + 10, 0);
            arrowGroup.add(aMesh);
        }
        arrowGroup.userData.isConveyorArrows = true;
        grp.add(arrowGroup);
        grp.userData.conveyorArrows = arrowGroup;
    }

    // ── Moving: hover thruster glow at corners ────────────
    if (isMoving) {
        const thrustPositions = [[-W/2+10, -H/2, D/2-5], [W/2-10, -H/2, D/2-5]];
        thrustPositions.forEach(pos => {
            const tGeo = new THREE.CylinderGeometry(8, 14, 12, 8);
            const tMesh = new THREE.Mesh(tGeo, new THREE.MeshBasicMaterial({ color: 0xff5500 }));
            tMesh.position.set(...pos);
            grp.add(tMesh);
        });
    }

    // ── Fragile: visible crack lines ─────────────────────
    if (p.type === 'fragile') {
        const crackMat = new THREE.LineBasicMaterial({ color: 0xff0000 });
        const cPts = [
            new THREE.Vector3(-W*0.3, H/2+4, D/2),
            new THREE.Vector3(-W*0.1, H/2+4, D/3),
            new THREE.Vector3( W*0.15, H/2+4, D/4)
        ];
        const crackGeo = new THREE.BufferGeometry().setFromPoints(cPts);
        grp.add(new THREE.Line(crackGeo, crackMat));
    }

    // Position the group (center of platform)
    grp.position.set(p.x + W/2, to3DY(p.y) - H/2, -D/2);
    grp.userData.type = p.type;
    grp.userData.topSurf = topSurf;
    return grp;
}

// ============================================================
// HAZARD BUILDERS
// ============================================================
function buildSawBlade(radius) {
    const grp = new THREE.Group();
    if (!window.geoCache) window.geoCache = {};

    // Main disc — cache by radius
    const discKey = `saw_disc_${radius}`;
    if (!window.geoCache[discKey]) {
        const g = new THREE.CylinderGeometry(radius, radius, 10, IS_MOBILE ? 16 : 28);
        g.rotateX(Math.PI / 2);
        window.geoCache[discKey] = g;
    }
    const disc = new THREE.Mesh(window.geoCache[discKey],
        new THREE.MeshStandardMaterial({ color: 0x222222, metalness: 0.96, roughness: 0.08 }));
    grp.add(disc);

    // Teeth — reduced count on mobile
    const teethCount = IS_MOBILE ? 8 : 18;
    const toothKey = `saw_tooth_${radius}`;
    if (!window.geoCache[toothKey]) {
        const tg = new THREE.ConeGeometry(6, 15, 3);
        tg.rotateX(Math.PI / 2);
        window.geoCache[toothKey] = tg;
    }
    const toothMat = new THREE.MeshStandardMaterial({ color:0x555555, metalness:0.9, emissive:0xff1100, emissiveIntensity:0.4 });
    for (let i = 0; i < teethCount; i++) {
        const a = (i / teethCount) * Math.PI * 2;
        const tooth = new THREE.Mesh(window.geoCache[toothKey], toothMat);
        tooth.position.set(Math.cos(a)*(radius+6), 0, Math.sin(a)*(radius+6));
        tooth.rotation.y = -a;
        grp.add(tooth);
    }

    // Center hub glowing
    const hubKey = `saw_hub_${radius}`;
    if (!window.geoCache[hubKey]) {
        const hg = new THREE.CylinderGeometry(radius*0.18, radius*0.18, 14, 8);
        hg.rotateX(Math.PI / 2);
        window.geoCache[hubKey] = hg;
    }
    grp.add(new THREE.Mesh(window.geoCache[hubKey], new THREE.MeshBasicMaterial({ color: 0xff4400 })));

    // Inner glow ring (skip on mobile)
    if (!IS_MOBILE) {
        const ringKey = `saw_ring_${radius}`;
        if (!window.geoCache[ringKey]) {
            const rg = new THREE.TorusGeometry(radius * 0.55, 3, 6, 24);
            rg.rotateX(Math.PI / 2);
            window.geoCache[ringKey] = rg;
        }
        grp.add(new THREE.Mesh(window.geoCache[ringKey], new THREE.MeshBasicMaterial({ color: 0xff2200 })));
    }

    // Glow light — reduced on mobile
    const sawLight = new THREE.PointLight(0xff2200, IS_MOBILE ? 1.5 : 2.5, IS_MOBILE ? 100 : 160);
    grp.add(sawLight);
    grp.userData.isSaw = true;
    return grp;
}

function buildSpring(w, h) {
    const grp = new THREE.Group();
    w = w || 40; h = h || 25;

    // Base plate (dark iron)
    const baseGeo = new THREE.BoxGeometry(w, 5, 35);
    grp.add(new THREE.Mesh(baseGeo, new THREE.MeshStandardMaterial({ color:0x1a0800, metalness:0.9, roughness:0.2 })));

    // Helical coil: stack of tilted torus rings
    const coilCount = 7;
    for (let i = 0; i < coilCount; i++) {
        const t = i / coilCount;
        const ringGeo = new THREE.TorusGeometry(w*0.28, 3, 7, 20);
        const ring = new THREE.Mesh(ringGeo, new THREE.MeshStandardMaterial({ color:0xaaaaaa, metalness:0.95, roughness:0.1 }));
        ring.position.y = 5 + t * (h - 5) - h/2;
        ring.rotation.x = Math.PI / 2;
        ring.rotation.z = t * 1.2;
        grp.add(ring);
    }

    // Glowing launch pad on top
    const topGeo = new THREE.BoxGeometry(w, 5, 36);
    const top = new THREE.Mesh(topGeo, new THREE.MeshStandardMaterial({ color:0x003300, emissive:0x00ff44, emissiveIntensity:1.2 }));
    top.position.y = h - h/2;
    grp.add(top);

    // Green glow light
    const gl = new THREE.PointLight(0x00ff44, 2, 120);
    gl.position.y = h - h/2;
    grp.add(gl);

    grp.position.y = to3DY(0) - 0;
    grp.userData.isSpring = true;
    return grp;
}

function buildDashPad(w) {
    w = w || 40;
    const grp = new THREE.Group();

    // Base
    const baseGeo = new THREE.BoxGeometry(w, 6, 40);
    grp.add(new THREE.Mesh(baseGeo, new THREE.MeshStandardMaterial({ color:0x1a1200, metalness:0.7, roughness:0.3, emissive:0x443300, emissiveIntensity:0.4 })));

    // Glowing arrow indicators
    const arrowCount = 3;
    for (let i = 0; i < arrowCount; i++) {
        const aGeo = new THREE.ConeGeometry(5, 14, 4);
        aGeo.rotateZ(-Math.PI / 2);
        const arrow = new THREE.Mesh(aGeo, new THREE.MeshBasicMaterial({ color: 0xffdd00 }));
        arrow.position.set(-10 + i * 12, 5, 0);
        grp.add(arrow);
    }

    // Yellow strip glow
    const stripGeo = new THREE.BoxGeometry(w, 2, 42);
    const strip = new THREE.Mesh(stripGeo, new THREE.MeshBasicMaterial({ color: 0xffcc00 }));
    strip.position.y = 3;
    grp.add(strip);

    const gl = new THREE.PointLight(0xffcc00, 2, 100);
    gl.position.y = 10;
    grp.add(gl);

    return grp;
}

function buildTeleporter() {
    const grp = new THREE.Group();
    // Two concentric vertical blue glowing rings
    const ringGeo1 = new THREE.TorusGeometry(20, 2, 8, 30);
    const ringMat1 = new THREE.MeshBasicMaterial({ color: 0x00d2ff });
    const ring1 = new THREE.Mesh(ringGeo1, ringMat1);
    grp.add(ring1);

    const ringGeo2 = new THREE.TorusGeometry(14, 1.5, 8, 24);
    const ringMat2 = new THREE.MeshBasicMaterial({ color: 0x0066ff });
    const ring2 = new THREE.Mesh(ringGeo2, ringMat2);
    grp.add(ring2);

    // Inner glowing sphere core
    const core = new THREE.Mesh(new THREE.SphereGeometry(6, 12, 12), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    grp.add(core);

    // Light source inside portal
    const pl = new THREE.PointLight(0x00d2ff, 5.0, 200);
    grp.add(pl);

    grp.userData.isTeleporter = true;
    return grp;
}

function buildDrone() {
    const grp = new THREE.Group();

    const enemyLavaMat = new THREE.MeshStandardMaterial({
        map: lavaTexture,
        emissiveMap: lavaTexture,
        emissive: 0xff3300,
        emissiveIntensity: 1.8,
        roughness: 0.2,
        metalness: 0.8,
        color: 0x5a1505
    });

    // Main body
    const bodyGeo = new THREE.SphereGeometry(14, 16, 16);
    const body = new THREE.Mesh(bodyGeo, enemyLavaMat);
    grp.add(body);

    // 4 rotor arms
    const armAngles = [0, Math.PI/2, Math.PI, 3*Math.PI/2];
    armAngles.forEach(a => {
        const armGeo = new THREE.BoxGeometry(40, 3, 3);
        const arm = new THREE.Mesh(armGeo, new THREE.MeshStandardMaterial({ color:0x333333, metalness:0.9 }));
        arm.rotation.y = a;
        arm.position.set(Math.cos(a)*22, 0, Math.sin(a)*22);
        grp.add(arm);

        // Rotor disc at arm tip
        const rotGeo = new THREE.CylinderGeometry(10, 10, 2, 16);
        const rotor = new THREE.Mesh(rotGeo, new THREE.MeshStandardMaterial({ color:0xff5500, emissive:0xff3300, emissiveIntensity:1.2, metalness:0.8, transparent:true, opacity:0.75 }));
        rotor.position.set(Math.cos(a)*40, 5, Math.sin(a)*40);
        rotor.userData.isRotor = true;
        grp.add(rotor);
    });

    // Glowing red sensor eye
    const eyeGeo = new THREE.SphereGeometry(5, 10, 10);
    const eye = new THREE.Mesh(eyeGeo, new THREE.MeshBasicMaterial({ color: 0xff0000 }));
    eye.position.set(0, 0, 12);
    grp.add(eye);

    // Red scan light
    const scanLight = new THREE.PointLight(0xff3300, 4.0, 250);
    scanLight.position.set(0, 0, 20);
    grp.add(scanLight);

    return grp;
}

function buildSentry() {
    const grp = new THREE.Group();

    // Base turret platform
    const baseGeo = new THREE.CylinderGeometry(18, 22, 12, 10);
    const enemyLavaMat = new THREE.MeshStandardMaterial({
        map: lavaTexture,
        emissiveMap: lavaTexture,
        emissive: 0xff3300,
        emissiveIntensity: 1.8,
        roughness: 0.2,
        metalness: 0.8,
        color: 0x5a1505
    });
    grp.add(new THREE.Mesh(baseGeo, enemyLavaMat));

    // Main body box
    const bodyGeo = new THREE.BoxGeometry(28, 20, 22);
    const bodyM = new THREE.Mesh(bodyGeo, enemyLavaMat);
    bodyM.position.y = 16;
    grp.add(bodyM);

    // Rotating turret head
    const headGrp = new THREE.Group();
    const headGeo = new THREE.SphereGeometry(13, 14, 14);
    headGrp.add(new THREE.Mesh(headGeo, enemyLavaMat));

    // Barrel
    const barrelGeo = new THREE.CylinderGeometry(3.5, 3.5, 22, 8);
    barrelGeo.rotateX(Math.PI / 2);
    const barrel = new THREE.Mesh(barrelGeo, new THREE.MeshStandardMaterial({ color:0x666666, metalness:0.95 }));
    barrel.position.set(0, 0, 11);
    headGrp.add(barrel);

    // Muzzle glow
    const muzzleGeo = new THREE.SphereGeometry(4, 8, 8);
    const muzzle = new THREE.Mesh(muzzleGeo, new THREE.MeshBasicMaterial({ color: 0xffaa00 }));
    muzzle.position.set(0, 0, 22);
    headGrp.add(muzzle);

    // Red sensor eye
    const eyeGeo = new THREE.SphereGeometry(5, 8, 8);
    const eye = new THREE.Mesh(eyeGeo, new THREE.MeshBasicMaterial({ color: 0xff0000 }));
    eye.position.set(5, 3, 11);
    headGrp.add(eye);

    headGrp.position.y = 30;
    headGrp.userData.isTurretHead = true;
    grp.add(headGrp);
    grp.userData.head = headGrp;

    // Sentry light
    const sl = new THREE.PointLight(0xff5500, 6.0, 350);
    sl.position.y = 30;
    grp.add(sl);

    return grp;
}

function buildPatrolBot(dir) {
    const grp = new THREE.Group();

    const enemyLavaMat = new THREE.MeshStandardMaterial({
        map: lavaTexture,
        emissiveMap: lavaTexture,
        emissive: 0xff3300,
        emissiveIntensity: 1.8,
        roughness: 0.2,
        metalness: 0.8,
        color: 0x5a1505
    });

    // Body
    const bodyGeo = new THREE.BoxGeometry(32, 24, 22);
    grp.add(new THREE.Mesh(bodyGeo, enemyLavaMat));

    // Sensor visor
    const visorGeo = new THREE.BoxGeometry(26, 8, 5);
    const visor = new THREE.Mesh(visorGeo, new THREE.MeshStandardMaterial({ color:0x001100, emissive:0x00ff44, emissiveIntensity:0.8, metalness:0.5 }));
    visor.position.set(0, 5, 12);
    grp.add(visor);

    // Patrol beam eyes
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(4,8,8), new THREE.MeshBasicMaterial({ color: 0x00ff44 }));
    const eyeR = new THREE.Mesh(new THREE.SphereGeometry(4,8,8), new THREE.MeshBasicMaterial({ color: 0x00ff44 }));
    eyeL.position.set(-7, 5, 14); eyeR.position.set(7, 5, 14);
    grp.add(eyeL); grp.add(eyeR);
    grp.userData.eyeL = eyeL; grp.userData.eyeR = eyeR;

    // Legs
    [-10, 10].forEach(xOff => {
        const legGeo = new THREE.BoxGeometry(8, 14, 8);
        const leg = new THREE.Mesh(legGeo, new THREE.MeshStandardMaterial({ color:0x222222, metalness:0.9 }));
        leg.position.set(xOff, -19, 0);
        grp.add(leg);
        const footGeo = new THREE.BoxGeometry(12, 4, 12);
        const foot = new THREE.Mesh(footGeo, enemyLavaMat);
        foot.position.set(xOff, -26, 0);
        grp.add(foot);
    });

    // Scan beam light
    const bl = new THREE.PointLight(0x00ff44, 4.0, 300);
    bl.position.set(dir > 0 ? 20 : -20, 5, 30);
    grp.add(bl);
    grp.userData.scanLight = bl;

    return grp;
}

function buildGem(type) {
    const grp = new THREE.Group();

    let mat = materials.gemGreen.clone();
    let glowColor = 0x00ff88;
    if (type === 'shield') { mat = materials.gemBlue.clone(); glowColor = 0x4488ff; }
    if (type === 'magnet') { mat = materials.gemRed.clone(); glowColor = 0xff3333; }

    // Outer shell (translucent)
    const outerGeo = new THREE.OctahedronGeometry(14);
    const outerMesh = new THREE.Mesh(outerGeo, mat);
    grp.add(outerMesh);

    // Inner bright core
    const innerMat = new THREE.MeshBasicMaterial({ color: glowColor });
    const innerGeo = new THREE.OctahedronGeometry(7);
    grp.add(new THREE.Mesh(innerGeo, innerMat));

    // Point glow light
    const gLight = new THREE.PointLight(glowColor, 2.2, 120);
    grp.add(gLight);
    grp.userData.isGem = true;

    return grp;
}

function buildCheckpointTorch(active) {
    const grp = new THREE.Group();

    // Stone pillar
    const pillarGeo = new THREE.CylinderGeometry(7, 9, 80, 8);
    grp.add(new THREE.Mesh(pillarGeo, new THREE.MeshStandardMaterial({ color:0x1a0d06, roughness:0.9, metalness:0.1 })));

    // Iron bracket
    const bracketGeo = new THREE.BoxGeometry(8, 30, 8);
    const bracket = new THREE.Mesh(bracketGeo, new THREE.MeshStandardMaterial({ color:0x333333, metalness:0.9 }));
    bracket.position.set(12, 50, 0);
    grp.add(bracket);

    // Torch bowl
    const bowlGeo = new THREE.CylinderGeometry(10, 6, 14, 10);
    const bowl = new THREE.Mesh(bowlGeo, new THREE.MeshStandardMaterial({ color:0x222222, metalness:0.9 }));
    bowl.position.set(12, 66, 0);
    grp.add(bowl);

    // Flame cone
    const flameGeo = new THREE.ConeGeometry(8, 28, 8);
    const flameMat = new THREE.MeshBasicMaterial({ color: active ? 0xff6600 : 0x222222 });
    const flame = new THREE.Mesh(flameGeo, flameMat);
    flame.position.set(12, 88, 0);
    grp.add(flame);
    grp.userData.flame = flame;
    grp.userData.flameMat = flameMat;

    // Active glow light
    const torchLight = new THREE.PointLight(active ? 0xff6600 : 0x000000, active ? 4 : 0, 220);
    torchLight.position.set(12, 90, 0);
    grp.add(torchLight);
    grp.userData.torchLight = torchLight;

    return grp;
}

// ============================================================
// VOLCANIC ENVIRONMENT
// ============================================================
function createVolcanicBackground() {
    // Use lower resolution textures on mobile to prevent OOM crashes
    const skyW  = IS_MOBILE ? 1024 : 2048;
    const mtnW  = IS_MOBILE ? 2048 : 8192; // 8192 is way too much for mobile VRAM
    const mtnH  = IS_MOBILE ? 512  : 1024;

    const skyTex = new THREE.CanvasTexture(buildSkyCanvas(skyW, skyW / 2));
    bgSky = new THREE.Mesh(new THREE.PlaneGeometry(40000, 6000), new THREE.MeshBasicMaterial({ map: skyTex, depthWrite: false }));
    bgSky.position.set(10000, 1400, -1800); scene.add(bgSky);

    const farTex = new THREE.CanvasTexture(buildMountainCanvas(mtnW, mtnH, 14, 250, 700, '#1a0800', '#0d0400', '#ff2200'));
    bgMtnFar = new THREE.Mesh(new THREE.PlaneGeometry(40000, 5120), new THREE.MeshBasicMaterial({ map: farTex, transparent: true, depthWrite: false }));
    bgMtnFar.position.set(10000, 1000, -1400); scene.add(bgMtnFar);

    const midTex = new THREE.CanvasTexture(buildMountainCanvas(mtnW, mtnH, 10, 200, 540, '#2a0e04', '#180700', '#ff3300'));
    bgMtnMid = new THREE.Mesh(new THREE.PlaneGeometry(30000, 4500), new THREE.MeshBasicMaterial({ map: midTex, transparent: true, depthWrite: false }));
    bgMtnMid.position.set(10000, 600, -900); scene.add(bgMtnMid);

    // Near mountains: skip on mobile (saves one 2048 canvas allocation)
    if (!IS_MOBILE) {
        const nearTex = new THREE.CanvasTexture(buildMountainCanvas(mtnW, mtnH, 7, 150, 380, '#3d1505', '#250a02', '#ff4400'));
        bgMtnNear = new THREE.Mesh(new THREE.PlaneGeometry(22000, 3500), new THREE.MeshBasicMaterial({ map: nearTex, transparent: true, depthWrite: false }));
        bgMtnNear.position.set(10000, 280, -400); scene.add(bgMtnNear);
    }

    createVolcanoCone(5000, -300, -1100);
    if (!IS_MOBILE) createVolcanoCone(15000, -300, -1200); // One less volcano on mobile
}

function createVolcanoCone(wx, wy, wz) {
    const grp = new THREE.Group();

    // Volcanic mountain cone (dark basalt rock with emissive lava lines)
    const coneGeo = new THREE.ConeGeometry(750, 1500, 24);
    const volcanoMat = new THREE.MeshStandardMaterial({
        map: lavaTexture,
        emissiveMap: lavaTexture,
        emissive: 0xee2200,
        emissiveIntensity: 0.9,
        roughness: 0.9,
        metalness: 0.15,
        color: 0x1f0b04
    });
    const cone = new THREE.Mesh(coneGeo, volcanoMat);
    cone.position.set(0, 750, 0);
    grp.add(cone);

    // Glowing crater ring (melted lava inside the summit)
    const craterGeo = new THREE.TorusGeometry(120, 35, 12, 32);
    const craterMat = new THREE.MeshStandardMaterial({
        map: lavaTexture,
        emissiveMap: lavaTexture,
        emissive: 0xff3300,
        emissiveIntensity: 3.5,
        roughness: 0.1,
        color: 0xffaa00
    });
    const crater = new THREE.Mesh(craterGeo, craterMat);
    crater.rotation.x = Math.PI / 2;
    crater.position.set(0, 1500, 0);
    grp.add(crater);

    // Volcanic crater light source (flickers in update)
    const cl = new THREE.PointLight(0xff5500, 12, 2200);
    cl.position.set(0, 1530, 0);
    grp.add(cl);
    grp.userData.craterLight = cl;

    // Multiple animating lava cascades / streams down the slopes
    const streamCount = 3;
    const streams = [];
    for (let i = 0; i < streamCount; i++) {
        // Flat boxes aligned with the cone slope
        const streamGeo = new THREE.BoxGeometry(32, 1200, 10);
        const streamMat = new THREE.MeshStandardMaterial({
            map: lavaTexture,
            emissiveMap: lavaTexture,
            emissive: 0xff4400,
            emissiveIntensity: 3.0,
            roughness: 0.05,
            color: 0xffaa00
        });
        const stream = new THREE.Mesh(streamGeo, streamMat);
        
        // Arrange streams symmetrically around the volcano
        const rotY = (i / streamCount) * Math.PI * 2;
        stream.rotation.y = rotY;
        stream.rotation.z = 0.44; // Slope angle
        stream.position.set(Math.cos(rotY) * 280, 850, Math.sin(rotY) * 280);
        
        grp.add(stream);
        streams.push(stream);
    }
    grp.userData.streams = streams;

    grp.position.set(wx, wy - 300, wz);
    scene.add(grp);

    // Keep reference in a global list if we want to animate it
    if (!window.activeVolcanoes) window.activeVolcanoes = [];
    window.activeVolcanoes.push(grp);
}

function createLavaOcean() {
    const lGeo = new THREE.PlaneGeometry(50000, 1200, 80, 1);
    lavaOceanMat = new THREE.MeshStandardMaterial({ map: lavaTexture, emissiveMap: lavaTexture, emissive: 0xff2200, emissiveIntensity: 2.3, roughness: 0.1, metalness: 0.05, color: 0xff3300 });
    lavaOcean = new THREE.Mesh(lGeo, lavaOceanMat);
    lavaOcean.rotation.x = -Math.PI / 2; lavaOcean.position.set(10000, -115, -30); scene.add(lavaOcean);

    lavaOcean2 = new THREE.Mesh(new THREE.PlaneGeometry(50000, 1200), new THREE.MeshBasicMaterial({ color: 0xff6600, transparent: true, opacity: 0.18, depthWrite: false }));
    lavaOcean2.rotation.x = -Math.PI / 2; lavaOcean2.position.set(10000, -112, -20); scene.add(lavaOcean2);
}

function createLavaEmbers() {
    // Reduce particle count on mobile — 500 particles is too many for mobile GPUs
    const count = IS_MOBILE ? 150 : 500;
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    const spd = new Float32Array(count);
    for (let i = 0; i < count; i++) {
        pos[i*3] = Math.random()*20000; pos[i*3+1] = -120+Math.random()*900; pos[i*3+2] = -200+Math.random()*240;
        spd[i] = 50 + Math.random() * 110;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.userData.speeds = spd;
    lavaEmbers = new THREE.Points(geo, new THREE.PointsMaterial({
        size: IS_MOBILE ? 4.0 : 5.5, color:0xff6600,
        transparent:true, opacity:0.9,
        blending:THREE.AdditiveBlending, depthWrite:false
    }));
    scene.add(lavaEmbers);
}

function createAshParticles() {
    const count = IS_MOBILE ? 80 : 380;
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    const spd = new Float32Array(count);
    for (let i = 0; i < count; i++) {
        pos[i*3] = Math.random()*20000; pos[i*3+1] = 200+Math.random()*700; pos[i*3+2] = -300+Math.random()*350;
        spd[i] = 8 + Math.random() * 18;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.userData.speeds = spd;
    ashParticles = new THREE.Points(geo, new THREE.PointsMaterial({ size:3.5, color:0x553322, transparent:true, opacity:0.55, depthWrite:false }));
    scene.add(ashParticles);
}

// ============================================================
// LEVEL SCENE RESET
// ============================================================
function reset3DScene(levelData, theme) {
    if (!scene) return;

    // Theme accent (Blender special levels) — tint fog, lava glow and player light
    const accent = (theme && typeof theme.accent === 'string')
        ? parseInt(theme.accent.replace('#', ''), 16) : null;
    if (scene.fog) {
        if (accent !== null) scene.fog.color.setHex(accent).multiplyScalar(0.22);
        else scene.fog.color.setHex(0x1a0600);
    }
    if (lavaGlow1) lavaGlow1.color.setHex(accent !== null ? accent : 0xff3300);
    if (lavaGlow2) lavaGlow2.color.setHex(accent !== null ? accent : 0xff6600);
    if (lavaGlow3) lavaGlow3.color.setHex(accent !== null ? accent : 0xff2200);
    if (playerLight) playerLight.color.setHex(accent !== null ? accent : 0xff8833);

    // Clear previous level objects
    [...platformMeshes, ...trapMeshes, ...gemMeshes,
     ...checkpointMeshes, ...projectileMeshes].forEach(m => scene.remove(m));
    platformMeshes = []; trapMeshes = []; gemMeshes = [];
    checkpointMeshes = []; projectileMeshes = [];

    // ── Platforms ─────────────────────────────────────────
    levelData.platforms.forEach((p, idx) => {
        const mesh = buildPlatformMesh(p);
        mesh.userData.id = idx;
        scene.add(mesh);
        platformMeshes.push(mesh);
    });

    // ── Traps ─────────────────────────────────────────────
    levelData.traps.forEach((tr, idx) => {
        if (tr.type === 'destroyed') return;
        let grp = null;

        if (tr.type === 'spring') {
            grp = buildSpring(tr.w, tr.h);
            grp.position.set(tr.x + tr.w/2, to3DY(tr.y) - (tr.h||10)/2, 0);
        } else if (tr.type === 'dash') {
            grp = buildDashPad(tr.w);
            grp.position.set(tr.x + tr.w/2, to3DY(tr.y) + 3, 0);
        } else if (tr.type === 'drone') {
            grp = buildDrone();
            grp.position.set(tr.x, to3DY(tr.y), 0);
        } else if (tr.type === 'sentry') {
            grp = buildSentry();
            grp.position.set(tr.x, to3DY(tr.y), 0);
        } else if (tr.type === 'patrol') {
            grp = buildPatrolBot(tr.dir || 1);
            grp.position.set(tr.x, to3DY(tr.y) - 15, 0);
        } else if (tr.type === 'saw') {
            grp = buildSawBlade(tr.r || 25);
            grp.position.set(tr.x, to3DY(tr.y), 0);
        } else if (tr.type === 'teleporter') {
            grp = buildTeleporter();
            grp.position.set(tr.x, to3DY(tr.y), 0);
        }

        if (grp) {
            grp.userData.id = idx; grp.userData.trapType = tr.type;
            scene.add(grp); trapMeshes.push(grp);
        }
    });

    // ── Gems ──────────────────────────────────────────────
    levelData.gems.forEach((g, idx) => {
        const grp = buildGem(g.type || 'gem');
        grp.position.set(g.x, to3DY(g.y), 0);
        grp.userData.id = idx;
        scene.add(grp);
        gemMeshes.push(grp);
    });

    // ── Checkpoints ───────────────────────────────────────
    levelData.checkpoints.forEach((cp, idx) => {
        const grp = buildCheckpointTorch(cp.active);
        grp.position.set(cp.x - 12, to3DY(cp.y) - 80, 0);
        grp.userData.id = idx;
        scene.add(grp);
        checkpointMeshes.push(grp);
    });

    recreatePlayerMesh();
}

// ============================================================
// PLAYER CHARACTER MESH
// ============================================================
function recreatePlayerMesh() {
    if (typeof scene === 'undefined' || !scene) return;
    if (playerMesh && scene) {
        try {
            scene.remove(playerMesh);
        } catch(e) {}
    }

    const char = (typeof selectedChar !== 'undefined' ? selectedChar : null) || 'blue';
    const charInfo = (typeof CHAR_DATA !== 'undefined' && CHAR_DATA[char]) ? CHAR_DATA[char] : { color: '#ff4400' };
    const colorHex = parseInt(charInfo.color.replace('#', '0x'));

    playerMesh = new THREE.Group();

    if (char === 'blue') {
        // Electric jagged sphere
        const outer = new THREE.Mesh(new THREE.IcosahedronGeometry(22, 1),
            new THREE.MeshStandardMaterial({ color: colorHex, emissive: colorHex, emissiveIntensity: 0.9, wireframe: true }));
        const inner = new THREE.Mesh(new THREE.SphereGeometry(13, 14, 14),
            new THREE.MeshBasicMaterial({ color: 0xffffff }));
        playerMesh.add(outer); playerMesh.add(inner);
        const orbitGeo = new THREE.TorusGeometry(28, 2, 6, 20);
        const orbit = new THREE.Mesh(orbitGeo, new THREE.MeshBasicMaterial({ color: colorHex }));
        orbit.rotation.x = Math.PI / 2; playerMesh.add(orbit);

    } else if (char === 'pink') {
        // Translucent wisp with orbiting motes
        const wisp = new THREE.Mesh(new THREE.SphereGeometry(20, 16, 16),
            new THREE.MeshStandardMaterial({ color: colorHex, emissive: colorHex, emissiveIntensity: 1.1, transparent: true, opacity: 0.55 }));
        const core = new THREE.Mesh(new THREE.SphereGeometry(9, 12, 12),
            new THREE.MeshBasicMaterial({ color: 0xffffff }));
        playerMesh.add(wisp); playerMesh.add(core);
        for (let i = 0; i < 4; i++) {
            const mote = new THREE.Mesh(new THREE.SphereGeometry(4, 6, 6),
                new THREE.MeshBasicMaterial({ color: colorHex }));
            const a = (i / 4) * Math.PI * 2;
            mote.position.set(Math.cos(a)*28, Math.sin(a)*15, Math.sin(a)*20);
            playerMesh.add(mote);
        }

    } else if (char === 'green') {
        // Glitchy offset cubes
        [[0,0,0],[8,8,0],[-6,-7,5],[5,-5,-6]].forEach((off, i) => {
            const s = 12 + i * 2;
            const cube = new THREE.Mesh(new THREE.BoxGeometry(s,s,s),
                new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.1, metalness: 0.9, emissive: colorHex, emissiveIntensity: 0.6 }));
            cube.position.set(...off); cube.rotation.set(i*0.5, i*0.3, 0);
            playerMesh.add(cube);
        });

    } else if (char === 'red') {
        // Crimson angular bot: diamond body + chrome plating
        const diamond = new THREE.Mesh(new THREE.OctahedronGeometry(22),
            new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.15, metalness: 0.95 }));
        playerMesh.add(diamond);
        const ringGeo = new THREE.TorusGeometry(24, 3, 6, 20);
        const ring = new THREE.Mesh(ringGeo, new THREE.MeshStandardMaterial({ color: 0x888888, metalness: 0.99 }));
        ring.rotation.x = Math.PI / 3; playerMesh.add(ring);
        const eye = new THREE.Mesh(new THREE.SphereGeometry(5, 8, 8), new THREE.MeshBasicMaterial({ color: 0xff0000 }));
        eye.position.set(0, 8, 16); playerMesh.add(eye);

    } else if (char === 'purple') {
        // Time Mage: torus + orbiting clock-hand rings
        const body = new THREE.Mesh(new THREE.TorusGeometry(16, 5, 8, 28),
            new THREE.MeshStandardMaterial({ color: colorHex, emissive: colorHex, emissiveIntensity: 0.9 }));
        playerMesh.add(body);
        for (let i = 0; i < 2; i++) {
            const hr = new THREE.Mesh(new THREE.BoxGeometry(32, 3, 2),
                new THREE.MeshBasicMaterial({ color: 0xffffff }));
            hr.rotation.z = i * Math.PI / 2;
            playerMesh.add(hr);
        }

    } else if (char === 'orange') {
        // Rocket: fuselage + nose cone + fins + exhaust
        const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(9, 11, 38, 12),
            new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.3, metalness: 0.8 }));
        playerMesh.add(fuselage);
        const noseGeo = new THREE.ConeGeometry(9, 18, 12);
        noseGeo.translate(0, 28, 0);
        playerMesh.add(new THREE.Mesh(noseGeo, new THREE.MeshStandardMaterial({ color: 0xdddddd, metalness: 0.9 })));
        [-1, 1].forEach(side => {
            const finGeo = new THREE.BoxGeometry(side * 22, 14, 3);
            const fin = new THREE.Mesh(finGeo, new THREE.MeshStandardMaterial({ color: 0xcc4400, metalness: 0.8 }));
            fin.position.set(side * 12, -16, 0); playerMesh.add(fin);
        });
        const exhaustGeo = new THREE.ConeGeometry(10, 20, 12);
        exhaustGeo.translate(0, -28, 0);
        playerMesh.add(new THREE.Mesh(exhaustGeo, new THREE.MeshBasicMaterial({ color: 0xff6600 })));

    } else if (char === 'silver') {
        // Ghost: translucent wobbly sphere + floating eyes
        const ghost = new THREE.Mesh(new THREE.SphereGeometry(20, 14, 14),
            new THREE.MeshStandardMaterial({ color: colorHex, transparent: true, opacity: 0.38, depthWrite: false }));
        playerMesh.add(ghost);
        [-5, 5].forEach(ex => {
            const eyeM = new THREE.Mesh(new THREE.SphereGeometry(3, 8, 8), new THREE.MeshBasicMaterial({ color: 0x000000 }));
            eyeM.position.set(ex, 5, 17); playerMesh.add(eyeM);
        });

    } else {
        // Gold star core: rotating cube star
        const box = new THREE.Mesh(new THREE.BoxGeometry(22, 22, 22),
            new THREE.MeshStandardMaterial({ color: 0xffd700, emissive: 0xffd700, emissiveIntensity: 0.9 }));
        const box2 = new THREE.Mesh(new THREE.BoxGeometry(18, 18, 18),
            new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffcc44, emissiveIntensity: 0.7 }));
        box2.rotation.set(Math.PI/4, Math.PI/4, 0);
        playerMesh.add(box); playerMesh.add(box2);
        for (let i = 0; i < 3; i++) {
            const a = (i / 3) * Math.PI * 2;
            const orb = new THREE.Mesh(new THREE.SphereGeometry(4, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffd700 }));
            orb.position.set(Math.cos(a)*28, Math.sin(a)*28, 0);
            playerMesh.add(orb);
        }
    }

    scene.add(playerMesh);
    if (playerLight) playerLight.color.setHex(colorHex);
}

// ============================================================
// PER-FRAME UPDATE
// ============================================================
function updateThreeScene(dt) {
    if (!renderer || !scene) return;

    const t = Date.now() / 1000;
    const px = (typeof player !== 'undefined') ? player.x : 300;
    const py = (typeof player !== 'undefined') ? player.y : 300;

    // ── Lava texture flow ───────────────────────────────────
    if (lavaTexture) { lavaTexture.offset.x += 0.05 * dt; lavaTexture.offset.y += 0.025 * dt; }

    // ── Lava ocean bob ──────────────────────────────────────
    if (lavaOcean) { lavaOcean.position.x = px; lavaOcean.position.y = -115 + Math.sin(t * 1.2) * 8; }
    if (lavaOcean2) { lavaOcean2.position.x = px; lavaOcean2.position.y = -108 + Math.sin(t * 1.8+1) * 5; lavaOcean2.material.opacity = 0.12 + Math.sin(t*2.5)*0.06; }
    if (lavaOceanMat) lavaOceanMat.emissiveIntensity = 2.0 + Math.sin(t * 2.2) * 0.5;

    // ── Lava glow lights ────────────────────────────────────
    if (lavaGlow1) { lavaGlow1.position.x = px-350; lavaGlow1.intensity = 4.5 + Math.sin(t*3.1)*1.8; }
    if (lavaGlow2) { lavaGlow2.position.x = px+350; lavaGlow2.intensity = 4 + Math.sin(t*2.7+1)*1.5; }
    if (lavaGlow3) { lavaGlow3.position.x = px;     lavaGlow3.intensity = 5 + Math.sin(t*3.5+2)*2; }

    // ── Parallax backgrounds ────────────────────────────────
    // Animate active volcanoes (flickering crater lights + flowing lava stream offsets)
    if (window.activeVolcanoes) {
        window.activeVolcanoes.forEach(vol => {
            if (vol.userData.craterLight) {
                vol.userData.craterLight.intensity = 10 + Math.sin(t * 8.5) * 4;
            }
            if (vol.userData.streams) {
                vol.userData.streams.forEach(str => {
                    if (str.material.map) {
                        str.material.map.offset.y -= 0.12 * dt;
                    }
                });
            }
        });
    }

    if (bgSky)    bgSky.position.x     = px + px * 0.02;
    if (bgMtnFar) bgMtnFar.position.x  = px + px * 0.05;
    if (bgMtnMid) bgMtnMid.position.x  = px + px * 0.12;
    if (bgMtnNear)bgMtnNear.position.x = px + px * 0.22;

    // ── Embers ──────────────────────────────────────────────
    if (lavaEmbers) {
        const pos = lavaEmbers.geometry.attributes.position.array;
        const spd = lavaEmbers.geometry.userData.speeds;
        for (let i = 0, n = pos.length/3; i < n; i++) {
            pos[i*3+1] += spd[i] * dt;
            pos[i*3]   += Math.sin(t*1.4 + i*0.7) * 14 * dt;
            if (pos[i*3+1] > 750) {
                pos[i*3] = px + (Math.random()-0.5)*1600; pos[i*3+1] = -140 - Math.random()*40;
                pos[i*3+2] = -200 + Math.random()*240;
            }
        }
        lavaEmbers.geometry.attributes.position.needsUpdate = true;
        lavaEmbers.material.opacity = 0.7 + Math.sin(t*4)*0.2;
    }

    // ── Ash ─────────────────────────────────────────────────
    if (ashParticles) {
        const pos = ashParticles.geometry.attributes.position.array;
        const spd = ashParticles.geometry.userData.speeds;
        for (let i = 0, n = pos.length/3; i < n; i++) {
            pos[i*3+1] += spd[i] * dt;
            pos[i*3]   += Math.sin(t*0.4 + i)*20*dt;
            if (pos[i*3+1] > 1200) { pos[i*3] = px+(Math.random()-0.5)*2000; pos[i*3+1] = 140+Math.random()*100; }
        }
        ashParticles.geometry.attributes.position.needsUpdate = true;
    }

    // ── Camera LERP ─────────────────────────────────────────
    const tX = px + 120, tY = to3DY(py) + 60;
    const tZ = (typeof is3D !== 'undefined' && is3D) ? 370 : 480;
    camera.position.x += (tX - camera.position.x) * 0.09;
    camera.position.y += (tY - camera.position.y) * 0.07;
    camera.position.z += (tZ - camera.position.z) * 0.06;
    camera.position.x += Math.sin(t*8.3)*0.35; // heat-haze
    camera.position.y += Math.sin(t*6.7)*0.25;
    camera.lookAt(camera.position.x, camera.position.y - 30, 0);

    // ── Player mesh ─────────────────────────────────────────
    if (playerMesh && typeof player !== 'undefined') {
        playerMesh.position.set(px + player.w/2, to3DY(py) - player.h/2, 5);
        const char = typeof selectedChar !== 'undefined' ? selectedChar : 'blue';
        playerMesh.rotation.y = (char==='gold'||char==='blue') ? t*5 : t*1.6;
        playerMesh.rotation.z = typeof player.currentTilt !== 'undefined' ? player.currentTilt : 0;
        playerLight.position.set(px+20, to3DY(py)-20, 65);
        playerLight.intensity = 3.2 + Math.sin(t*5)*0.7;
    }

    if (typeof levelData === 'undefined' || !levelData) { renderer.render(scene, camera); return; }

    // ── Platform sync ───────────────────────────────────────
    platformMeshes.forEach(mesh => {
        const p = levelData.platforms[mesh.userData.id];
        if (!p) return;
        const D = 90;
        mesh.position.set(p.x + p.w/2, to3DY(p.y) - p.h/2, -D/2);

        if (p.type === 'falling' && p.state === 'shaking') {
            mesh.position.x += (Math.random()-0.5)*6; mesh.position.y += (Math.random()-0.5)*6;
        }
        if ((p.type==='fragile' && p.state==='crumbling') && mesh.userData.topSurf) {
            mesh.userData.topSurf.material.emissiveIntensity = 1.4 + Math.sin(t*28)*0.8;
        }
        // Trapdoor flip animation
        if (p.type === 'trapdoor') {
            const targetRot = p.state === 'open' ? Math.PI / 2 : 0;
            mesh.rotation.x += (targetRot - mesh.rotation.x) * 0.15;
        }
        // Animate conveyor arrows
        if (mesh.userData.conveyorArrows) {
            mesh.userData.conveyorArrows.position.x = Math.sin(t*4) * 8;
        }
    });

    // ── Gem sync ─────────────────────────────────────────────
    gemMeshes.forEach(grp => {
        const g = levelData.gems[grp.userData.id];
        if (!g) return;
        if (g.collected) {
            grp.scale.multiplyScalar(0.82);
            if (grp.scale.x < 0.06) scene.remove(grp);
        } else {
            grp.position.set(g.x, to3DY(g.y) + Math.sin(t*4+g.x*0.01)*10, 0);
            grp.rotation.y = t * 3.5; grp.rotation.x = t * 1.8;
        }
    });

    // ── Trap sync ────────────────────────────────────────────
    trapMeshes.forEach(grp => {
        const tr = levelData.traps[grp.userData.id];
        if (!tr) return;
        if (tr.type === 'destroyed') { grp.scale.multiplyScalar(0.88); return; }

        const tx = tr.x + (tr.w ? tr.w/2 : 0);
        const ty = to3DY(tr.y) - (tr.h ? tr.h/2 : 0);
        grp.position.set(tx, ty, 0);

        const tt = grp.userData.trapType;
        if (tt === 'saw') { grp.rotation.z -= 18 * dt; }
        if (tt === 'drone') {
            grp.position.y += Math.sin(t*6)*12;
            // Spin rotors
            grp.children.forEach(c => { if (c.userData.isRotor) c.rotation.y += 25 * dt; });
        }
        if (tt === 'sentry' && grp.userData.head) {
            grp.userData.head.rotation.y = Math.sin(t * 1.5) * 0.8; // tracking sweep
        }
        if (tt === 'patrol') {
            // Mirror dir
            if (tr.dir < 0) { grp.scale.x = -Math.abs(grp.scale.x); }
            else             { grp.scale.x =  Math.abs(grp.scale.x); }
            // Alert: eyes go red
            if (grp.userData.eyeL) {
                const alertColor = tr.state === 'alert' ? 0xff0000 : 0x00ff44;
                grp.userData.eyeL.material.color.setHex(alertColor);
                grp.userData.eyeR.material.color.setHex(alertColor);
            }
            if (grp.userData.scanLight) {
                grp.userData.scanLight.color.setHex(tr.state === 'alert' ? 0xff0000 : 0x00ff44);
                grp.userData.scanLight.intensity = tr.state === 'alert' ? 3.5 : 2;
            }
        }
        if (tt === 'spring') {
            // Slight compress animation when player is near
            const dist = typeof player !== 'undefined' ? Math.hypot(player.x - tr.x, player.y - tr.y) : 999;
            grp.scale.y = dist < 60 ? 0.7 : 1.0;
        }
        if (tt === 'teleporter') {
            // Spin outer and inner rings in opposite directions
            if (grp.children[0]) grp.children[0].rotation.z += 2 * dt;
            if (grp.children[1]) grp.children[1].rotation.y -= 3 * dt;
        }
    });

    // ── Checkpoint torches ───────────────────────────────────
    checkpointMeshes.forEach(grp => {
        const cp = levelData.checkpoints[grp.userData.id];
        if (!cp) return;
        if (grp.userData.flameMat) {
            grp.userData.flameMat.color.setHex(cp.active ? 0xff6600 : 0x220800);
        }
        if (grp.userData.torchLight) {
            grp.userData.torchLight.intensity = cp.active ? 4 + Math.sin(t*8)*1.2 : 0;
            if (cp.active) grp.userData.torchLight.color.setHex(0xff6600);
        }
        if (cp.active && grp.userData.flame) {
            grp.userData.flame.position.y = 88 + Math.sin(t*12)*3;
            grp.userData.flame.rotation.y = t*4;
        }
    });

    // ── Projectiles — pool-based, zero allocations per frame ─
    // Hide all active pool meshes first
    for (let i = 0; i < projPool.length; i++) projPool[i].visible = false;
    // Re-use pooled meshes for live projectiles
    const projData = levelData.projectiles;
    for (let i = 0, n = Math.min(projData.length, projPool.length); i < n; i++) {
        const m = projPool[i];
        m.position.set(projData[i].x, to3DY(projData[i].y), 0);
        m.visible = true;
    }

    renderer.render(scene, camera);
}
