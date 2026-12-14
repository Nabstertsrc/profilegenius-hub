// ============================================================
// MELTDOWN — CORE GAME LOGIC  v7
// ============================================================

const canvas = document.getElementById('gameCanvas');
const ctx    = canvas.getContext('2d');

let GAME_W = window.innerWidth;
let GAME_H = window.innerHeight;
canvas.width = GAME_W; canvas.height = GAME_H;

function resize() {
    GAME_W = window.innerWidth; GAME_H = window.innerHeight;
    canvas.width = GAME_W; canvas.height = GAME_H;
}
resize();
window.addEventListener('resize', resize);

// ============================================================
// AUDIO — defer until first user gesture
// ============================================================
const AudioCtx = window.AudioContext || window.webkitAudioContext;
let audioCtx = null;

function initAudio() {
    if (audioCtx) { audioCtx.resume(); return; }
    try { audioCtx = new AudioCtx(); } catch(e) {}
}

function playTone(f, t, d, v = 0.2) {
    if (!audioCtx) return;
    if (audioCtx.state === 'suspended') { audioCtx.resume(); return; }
    try {
        const o = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        o.connect(g); g.connect(audioCtx.destination);
        o.type = (t === 'noise') ? 'sawtooth' : t;
        o.frequency.setValueAtTime(f, audioCtx.currentTime);
        g.gain.setValueAtTime(v, audioCtx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + d);
        o.start(); o.stop(audioCtx.currentTime + d);
    } catch(e) {}
}

// ============================================================
// LEVEL GENERATOR
// ============================================================
function generateLevel(n) {
    // Make stages longer (starting at 12000 units, increasing by 1500 units per level)
    const len = 12000 + n * 1500;
    const theme = n % 2 === 0
        ? { bg1:'#1a0400', bg2:'#3d0800' }
        : { bg1:'#0d0300', bg2:'#2a0600' };

    const platforms = [
        { x:50,   y:350, w:800, h:250, type:'static' },
        { x:900,  y:350, w:300, h:250, type:'static' },
        { x:1300, y:300, w:300, h:300, type:'static' }
    ];

    let curX = 1700;
    const traps = [], gems = [], checkpoints = [];

    while (curX < len - 400) {
        const gap = 180 + Math.random() * 120;
        const w   = 200 + Math.random() * 200;
        const y   = 300 + Math.random() * 200;

        let type = 'static';
        const r = Math.random();
        if      (r > 0.88) type = 'movingV';
        else if (r > 0.76) type = 'movingH';
        else if (r > 0.64) type = 'falling';
        else if (r > 0.52) type = 'fragile';
        else if (r > 0.44) type = 'conveyor';
        else if (r > 0.36 && curX > 3000) type = 'trapdoor'; // Spawns trapdoors at later points

        const p = {
            x:curX, y, w, h: 600 - y, type,
            startX: curX, startY: y,
            range: 100 + Math.random() * 150,
            speed: 0.002 + Math.random() * 0.003,
            state:'idle', timer:0
        };
        platforms.push(p);

        const isStable = type !== 'movingH' && type !== 'movingV' && type !== 'falling' && type !== 'trapdoor';
        const cpZone   = curX > 1000 && curX % 2500 < 500;
        if (cpZone && isStable) p.hasCheckpoint = true;

        const in3D = curX > 8000 && (curX - 8000) % 8000 < 2500;
        const density = in3D ? 0.3 : 1.0;

        if (isStable) {
            if (!p.hasCheckpoint && Math.random() > 0.82) {
                traps.push({ type:'spring', x: curX + w/2 - 20, y: y - 10, w:40, h:10 });
            }
            if (!p.hasCheckpoint && Math.random() < 0.85) {
                const gx = curX + 20 + Math.random() * (w - 40);
                if (Math.random() > 0.80) {
                    for (let i = 0; i < 3; i++)
                        gems.push({ x: gx + i*30, y: y - 50 - i*10, collected:false, type:'gem' });
                } else if (Math.random() > 0.92) {
                    gems.push({ x:gx, y:y-50, type: Math.random() > 0.5 ? 'shield' : 'magnet', collected:false });
                } else {
                    gems.push({ x:gx, y:y-50, collected:false, type:'gem' });
                }
            }
        }

        const nearCp = checkpoints.length > 0 &&
            (Math.abs(curX - (Math.floor(curX/2500)*2500+2500)) < 500 ||
             Math.abs(curX - checkpoints[checkpoints.length-1].x) < 500);

        if (!nearCp && !p.hasCheckpoint) {
            if (Math.random() > 1 - 0.4*density) {
                const lastT = traps[traps.length-1];
                if (!lastT || curX - lastT.x > 500)
                    traps.push({ type:'sentry', x: curX+w/2, y: y-30, angle:0, fireTimer:0, state:'idle' });
            }
            if (Math.random() > 1 - 0.3*density) {
                const lastT = traps[traps.length-1];
                if (!lastT || curX - lastT.x > 600)
                    traps.push({ type:'patrol', x: curX+w/2, y: y-50,
                                 startX: curX+50, endX: curX+w-50, dir:1, state:'patrol', timer:0 });
            }
            if (Math.random() > 1 - 0.15*density && curX > 3000) {
                // Spawns moving saws
                traps.push({ type:'saw', x: curX+w/2, y: y-35, r: 25, startX: curX+w/2, range: 80+Math.random()*80, speed: 0.003+Math.random()*0.003 });
            }
            if (Math.random() > 1 - 0.1*density && curX > 4000)
                traps.push({ type:'drone', x:curX, y:y-200, w:30, h:30, speed:1.0+Math.random() });
            if (isStable && Math.random() > 0.9)
                traps.push({ type:'dash', x: curX+w/2-20, y:y-10, w:40, h:10 });
            // Teleportation gates
            if (isStable && Math.random() > 0.93 && curX < len - 1500) {
                const targetX = curX + 900 + Math.random() * 600;
                traps.push({ type:'teleporter', x: curX + w/2, y: y - 50, w:40, h:40, targetX: targetX, targetY: y - 100 });
            }
        }

        if (p.hasCheckpoint)
            checkpoints.push({ x: curX+w/2, y: y-60, active:false });

        curX += w + gap;
    }
    platforms.push({ x: len-400, y:400, w:400, h:200, type:'static' });

    const zones = [];
    for (let zx = 8000; zx < len - 2000; zx += 8000)
        zones.push({ x:zx, w:2500, type:'3D' });

    return { len, theme, platforms, traps, gems, checkpoints, zones, projectiles:[] };
}

// ============================================================
// STATE
// ============================================================
const STATE = { MENU:0, SELECT:1, PLAY:2, WIN:3, OVER:4 };
let gameState  = STATE.MENU;
let currentLevel = 1;
let selectedChar = 'blue';
let score        = 0;
let highScore    = parseInt(localStorage.getItem('meltdown_highscore') || 0);
let lives        = 3;
let camX         = 0;
let levelData    = null;
let gameSpeed    = parseFloat(localStorage.getItem('meltdown_speed') || 1.0);
let timeStopActive = false;
let is3D = localStorage.getItem('meltdown_3d') === 'true';
let jumpDown     = false;

const player = {
    x:100, y:300, vx:0, vy:0, w:40, h:40,
    onGround:false, jumpCount:0, dead:false,
    powerCooldown:0,
    color:'#ff4400',
    shield:false, magnetTimer:0, invincible:false,
    nitroActive:false,
    fuel:100, coins:0,
    combo:0, comboTimer:0,
    spawnX:50, spawnY:290,
    inventory:{ shield:0, magnet:0, emp:0, nitro:0 },
    dimension:'2D',
    targetTilt:0, currentTilt:0,
    iframeTimer:0
};

// ============================================================
// CHARACTER DATA
// ============================================================
const CHAR_DATA = {
    blue:   { name:'VOLT',    power:'DASH',     desc:'Shift → burst forward',      cost:0,    color:'#3498db', icon:'⚡' },
    pink:   { name:'BLINK',   power:'TELEPORT', desc:'Shift → teleport ahead',     cost:100,  color:'#e056fd', icon:'🌸' },
    gold:   { name:'STAR',    power:'AIR RESET',desc:'Shift → reset air jumps',    cost:250,  color:'#f1c40f', icon:'⭐' },
    green:  { name:'IMP',     power:'GLIDE',    desc:'Shift → speed glide burst',  cost:500,  color:'#2ecc71', icon:'🍃' },
    red:    { name:'CRUSHER', power:'STOMP',    desc:'Shift (air) → smash down',   cost:1000, color:'#e74c3c', icon:'🤖' },
    purple: { name:'TIME',    power:'SLOW TIME',desc:'Shift → slow everything',    cost:2000, color:'#9b59b6', icon:'🔮' },
    orange: { name:'ROCKET',  power:'JETPACK',  desc:'Shift → thrust burst',       cost:3000, color:'#e67e22', icon:'🚀' },
    silver: { name:'GHOST',   power:'PHASE',    desc:'Shift → go invincible',      cost:5000, color:'#bdc3c7', icon:'👻' },
    laser:  { name:'LASER',   power:'BLAST',    desc:'Shift → destroy near traps', cost:7500, color:'#00ffff', icon:'🔫' }
};

const ITEM_DATA = {
    shield:{ name:'Lava Shield',   cost:200,  desc:'Absorb one lethal hit' },
    magnet:{ name:'Gem Magnet',    cost:150,  desc:'Pull gems for 30 seconds' },
    emp:   { name:'EMP Pulse',     cost:300,  desc:'Disable all enemies briefly' },
    nitro: { name:'Nitro Dash',    cost:500,  desc:'Invincible smash through enemies' }
};

// ============================================================
// POWER HANDLERS (Shift key)
// ============================================================
const POWER_HANDLERS = {
    blue: () => {
        player.vx = player.vx >= 0 ? 28 : -28;
        player.powerCooldown = 50;
        playTone(600,'square',0.1);
    },
    pink: () => {
        const dist = (keys['ArrowLeft'] || keys['KeyA']) ? -200 : 200;
        player.x += dist;
        player.powerCooldown = 90;
        playTone(900,'sine',0.08);
    },
    gold: () => {
        // Air-reset: can jump again mid-air
        player.jumpCount = 0;
        if (!player.onGround) { player.vy = -16; }
        player.powerCooldown = 80;
        playTone(880,'sine',0.12);
    },
    green: () => {
        // Speed glide burst
        player.vx = (keys['ArrowLeft'] || keys['KeyA']) ? -22 : 22;
        if (!player.onGround) player.vy = Math.min(player.vy, -3);
        player.powerCooldown = 70;
        playTone(440,'triangle',0.12);
    },
    red: () => {
        if (!player.onGround) {
            player.vy = 32;
            player.shield = true;
            player.powerCooldown = 60;
            playTone(100,'sawtooth',0.3);
        }
    },
    purple: () => {
        timeStopActive = true;
        player.powerCooldown = 200;
        playTone(300,'triangle',0.12);
    },
    orange: () => {
        // Thrust burst + refuel
        player.fuel = 100;
        player.vy   = -20;
        player.powerCooldown = 120;
        playTone(700,'sawtooth',0.18);
    },
    silver: () => {
        player.invincible = true;
        player.iframeTimer = 180;
        player.powerCooldown = 200;
        playTone(1000,'sine',0.1);
    },
    laser: () => {
        if (!levelData) return;
        levelData.traps.forEach(tr => {
            if (tr.type !== 'destroyed' && Math.hypot(player.x - tr.x, player.y - tr.y) < 320)
                tr.type = 'destroyed';
        });
        levelData.projectiles = [];
        player.powerCooldown = 300;
        playTone(1800,'square',0.12);
    }
};

// ============================================================
// INPUT
// ============================================================
const keys = {};
window.onkeydown = e => {
    keys[e.code] = true;
    if (e.key === 'Shift' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') usePower();
    if (selectedChar === 'red' && (e.code === 'ArrowDown' || e.code === 'KeyS')) usePower();

    if (gameState === STATE.PLAY) {
        if (e.key === '1' && player.inventory.shield > 0) {
            player.shield = true; player.inventory.shield--;
            playTone(600,'square',0.3);
        }
        if (e.key === '2' && player.inventory.magnet > 0) {
            player.magnetTimer = 1800; player.inventory.magnet--;
            playTone(700,'triangle',0.3);
        }
        if (e.key === '3' && (player.inventory.emp || 0) > 0) {
            useEMP(); player.inventory.emp--;
        }
        if (e.key === '4' && (player.inventory.nitro || 0) > 0) {
            useNitro(); player.inventory.nitro--;
        }
    }
};
window.onkeyup = e => keys[e.code] = false;

function initMobileControls() {
    const bind = (id, key) => {
        const el = document.getElementById(id);
        if (!el) return;
        const start = e => { e.preventDefault(); keys[key] = true; };
        const end   = e => { e.preventDefault(); keys[key] = false; };
        el.addEventListener('touchstart', start, { passive:false });
        el.addEventListener('touchend',   end,   { passive:false });
        el.addEventListener('mousedown',  start);
        el.addEventListener('mouseup',    end);
        el.addEventListener('mouseleave', end);
    };
    bind('m-left',  'ArrowLeft');
    bind('m-right', 'ArrowRight');
    bind('m-jump',  'ArrowUp');
    const pBtn = document.getElementById('m-power');
    if (pBtn) {
        pBtn.addEventListener('touchstart', e => { e.preventDefault(); usePower(); }, { passive:false });
        pBtn.addEventListener('mousedown',  e => { e.preventDefault(); usePower(); });
    }
}

// ============================================================
// MENU FLOW
// ============================================================
function initMenu() {
    updateSettingsUI();
    // Three.js initialises once on first load
    if (!renderer && typeof initThree === 'function') initThree();
}

/* Called when user clicks ▶ Play on main menu */
function goToCharSelect() {
    initAudio();                                           // first gesture → unlock audio
    document.getElementById('menu-overlay').style.display = 'none';
    const cs = document.getElementById('char-screen');
    cs.style.display = 'flex';
    renderCharSelect();
}

function backToMenu() {
    document.getElementById('char-screen').style.display = 'none';
    document.getElementById('menu-overlay').style.display = 'flex';
}

/* Called when user clicks "Enter the Meltdown" on char select */
function confirmCharAndPlay() {
    initAudio();
    document.getElementById('char-screen').style.display = 'none';
    const savedLevel = parseInt(localStorage.getItem('meltdown_level') || 1);
    startLevel(savedLevel);
}

function toggle3D() {
    initAudio();
    is3D = !is3D;
    localStorage.setItem('meltdown_3d', is3D);
    updateSettingsUI();
    playTone(400,'sine',0.1);
}

function toggleSpeed() {
    initAudio();
    if      (gameSpeed === 1.0) gameSpeed = 1.3;
    else if (gameSpeed === 1.3) gameSpeed = 0.7;
    else gameSpeed = 1.0;
    localStorage.setItem('meltdown_speed', gameSpeed);
    updateSettingsUI();
    playTone(400,'sine',0.1);
}

function updateSettingsUI() {
    const s3d = document.getElementById('3d-status');
    const btn3d = document.getElementById('btn-3d');
    if (s3d)  s3d.innerText = is3D ? 'ON' : 'OFF';
    if (btn3d) btn3d.classList.toggle('active', is3D);

    const ingame3d = document.getElementById('btn-ingame-3d');
    if (ingame3d) {
        ingame3d.classList.toggle('active', is3D);
        ingame3d.style.borderColor = is3D ? '#ffcc00' : 'rgba(255,80,0,0.3)';
    }

    const sspd = document.getElementById('speed-status');
    if (sspd) {
        const labels = { 0.7:'0.7× SLOW', 1.0:'1.0× NORMAL', 1.3:'1.3× FAST' };
        sspd.innerText = labels[gameSpeed] || gameSpeed + '×';
    }
    const bspd = document.getElementById('btn-spd');
    if (bspd) bspd.classList.toggle('active', gameSpeed !== 1.0);

    const ingameSpd = document.getElementById('ingame-speed-status');
    const btnIngameSpd = document.getElementById('btn-ingame-spd');
    if (ingameSpd) {
        ingameSpd.innerText = gameSpeed + '×';
    }
    if (btnIngameSpd) {
        btnIngameSpd.classList.toggle('active', gameSpeed !== 1.0);
    }
}

// ============================================================
// CHARACTER SELECT RENDER
// ============================================================
function renderCharSelect() {
    const container = document.getElementById('char-select');
    if (!container) return;
    container.innerHTML = '';
    const unlocked = JSON.parse(localStorage.getItem('meltdown_chars') || '["blue", "pink", "gold"]');

    Object.keys(CHAR_DATA).forEach(key => {
        const data = CHAR_DATA[key];
        const isUnlocked = unlocked.includes(key);

        const card = document.createElement('div');
        card.className = 'char-card' +
            (selectedChar === key ? ' selected' : '') +
            (!isUnlocked ? ' locked' : '');
        card.id = 'char-' + key;

        card.innerHTML = `
            <div class="char-icon">${data.icon}</div>
            <h3>${data.name}</h3>
            <span class="char-power" style="background:${data.color}22;color:${data.color};">${data.power}</span>
            <p>${isUnlocked ? data.desc : '<span class="char-locked-tag">🔒 LOCKED</span>'}</p>`;

        card.onclick = () => {
            if (isUnlocked) selectChar(key);
            else { playTone(150,'sawtooth',0.2); }
        };
        container.appendChild(card);
    });
}

function selectChar(c) {
    selectedChar = c;
    renderCharSelect();
    player.color = CHAR_DATA[c].color;
    playTone(440,'sine',0.1);
    if (typeof recreatePlayerMesh === 'function') recreatePlayerMesh();

    // Auto-enter level instantly upon character selection
    setTimeout(() => {
        const cs = document.getElementById('char-screen');
        if (cs) cs.style.display = 'none';
        const savedLevel = parseInt(localStorage.getItem('meltdown_level') || 1);
        startLevel(savedLevel);
    }, 150);
}

// ============================================================
// STORE
// ============================================================
function showStore() {
    initAudio();
    document.getElementById('menu-overlay').style.display = 'none';
    const cs = document.getElementById('char-screen');
    if (cs) cs.style.display = 'none';
    document.getElementById('store-overlay').style.display = 'flex';
    renderStore();
}

function closeStore() {
    document.getElementById('store-overlay').style.display = 'none';
    document.getElementById('menu-overlay').style.display = 'flex';
}

function renderStore() {
    const grid = document.getElementById('store-grid');
    if (!grid) return;
    grid.innerHTML = '';

    const coins    = parseInt(localStorage.getItem('meltdown_coins') || 0);
    const unlocked = JSON.parse(localStorage.getItem('meltdown_chars') || '["blue", "pink", "gold"]');
    const coinsEl  = document.getElementById('store-coins');
    if (coinsEl) coinsEl.innerText = '💎 ' + coins + ' GEMS';

    // Characters section
    const cTitle = document.createElement('div');
    cTitle.className = 'store-section-title'; cTitle.innerText = '👾 Characters';
    grid.appendChild(cTitle);

    Object.keys(CHAR_DATA).forEach(key => {
        if (unlocked.includes(key)) return;
        const data = CHAR_DATA[key];
        const gemPrice  = unlocked.length * 1000;
        const randPrice = unlocked.length * 10;

        const card = document.createElement('div');
        card.className = 'char-card';
        card.style.cssText = 'text-align:center;';
        card.innerHTML = `
            <div class="char-icon">${data.icon}</div>
            <h3 style="color:${data.color}">${data.name}</h3>
            <span class="char-power" style="background:${data.color}22;color:${data.color};">${data.power}</span>
            <p style="margin:8px 0;">${data.desc}</p>
            <button class="btn" style="font-size:11px;padding:6px 12px;width:100%;margin-top:6px;"
                onclick="buyChar('${key}',${gemPrice},'gems')">💎 ${gemPrice} GEMS</button>
            <button class="btn btn-ghost" style="font-size:11px;padding:6px 12px;width:100%;margin-top:5px;"
                onclick="buyChar('${key}',${randPrice},'rand')">💳 R${randPrice} (GPay)</button>`;
        grid.appendChild(card);
    });

    // Items section
    const iTitle = document.createElement('div');
    iTitle.className = 'store-section-title'; iTitle.innerText = '⚡ Power Items';
    grid.appendChild(iTitle);

    const inventory = JSON.parse(localStorage.getItem('meltdown_inventory') || '{}');
    Object.keys(ITEM_DATA).forEach(key => {
        const data  = ITEM_DATA[key];
        const count = inventory[key] || 0;
        const card  = document.createElement('div');
        card.className = 'char-card'; card.style.cssText = 'text-align:center;';
        card.innerHTML = `
            <h3 style="color:#ffcc00;font-size:14px;">${data.name}</h3>
            <p>${data.desc}</p>
            <p style="color:#ffaa44;margin:6px 0;font-size:12px;">Owned: <b>${count}</b></p>
            <button class="btn" style="font-size:11px;padding:6px 12px;width:100%;margin-top:6px;"
                onclick="buyItem('${key}',${data.cost},'gems')">💎 ${data.cost} GEMS</button>
            <button class="btn btn-ghost" style="font-size:11px;padding:6px 12px;width:100%;margin-top:5px;"
                onclick="buyItem('${key}',5,'rand')">💳 R5 (GPay)</button>`;
        grid.appendChild(card);
    });
}

function simulateGPay(amount, callback) {
    const overlay = document.getElementById('payment-overlay');
    const amountEl = document.getElementById('pay-amount');
    if (amountEl) amountEl.innerText = 'R ' + amount.toFixed(2);
    if (overlay)  overlay.style.display = 'flex';
    setTimeout(() => {
        if (overlay) overlay.style.display = 'none';
        callback(true);
    }, 2000);
}

function buyChar(key, cost, type) {
    initAudio();
    if (type === 'gems') {
        let coins = parseInt(localStorage.getItem('meltdown_coins') || 0);
        if (coins >= cost) {
            coins -= cost;
            localStorage.setItem('meltdown_coins', coins);
            completeCharUnlock(key);
        } else { playTone(200,'sawtooth',0.2); alert('Not enough gems! Collect more in-game.'); }
    } else { simulateGPay(cost, ok => { if (ok) completeCharUnlock(key); }); }
}

function completeCharUnlock(key) {
    const unlocked = JSON.parse(localStorage.getItem('meltdown_chars') || '["blue"]');
    if (!unlocked.includes(key)) unlocked.push(key);
    localStorage.setItem('meltdown_chars', JSON.stringify(unlocked));
    playTone(1000,'square',0.4);
    renderStore();
}

function buyItem(key, cost, type) {
    initAudio();
    if (type === 'gems') {
        let coins = parseInt(localStorage.getItem('meltdown_coins') || 0);
        if (coins >= cost) {
            coins -= cost;
            localStorage.setItem('meltdown_coins', coins);
            completeItemPurchase(key);
        } else { playTone(200,'sawtooth',0.2); alert('Not enough gems!'); }
    } else { simulateGPay(cost, ok => { if (ok) completeItemPurchase(key); }); }
}

function completeItemPurchase(key) {
    const inventory = JSON.parse(localStorage.getItem('meltdown_inventory') || '{}');
    inventory[key] = (inventory[key] || 0) + 1;
    localStorage.setItem('meltdown_inventory', JSON.stringify(inventory));
    playTone(900,'square',0.4);
    renderStore();
}

// ============================================================
// LEVEL SELECT
// ============================================================
function showLevelSelect() {
    initAudio();
    document.getElementById('menu-overlay').style.display = 'none';
    const unlocked = parseInt(localStorage.getItem('meltdown_max_level') || 1);
    const grid = document.getElementById('level-grid');
    grid.innerHTML = '';
    for (let i = 1; i <= 100; i++) {
        const btn = document.createElement('div');
        btn.innerText = i;
        btn.className = 'level-btn ' + (i <= unlocked ? 'unlocked' : 'locked');
        if (i <= unlocked) {
            btn.onclick = () => {
                document.getElementById('level-select').style.display = 'none';
                document.getElementById('char-screen').style.display = 'flex';
                renderCharSelect();
                // override confirm to start at chosen level
                document.getElementById('char-play-btn').onclick = () => {
                    initAudio();
                    document.getElementById('char-screen').style.display = 'none';
                    startLevel(i);
                    // restore default
                    document.getElementById('char-play-btn').onclick = confirmCharAndPlay;
                };
            };
        }
        grid.appendChild(btn);
    }
    document.getElementById('level-select').style.display = 'flex';
}

function closeLevelSelect() {
    document.getElementById('level-select').style.display = 'none';
    document.getElementById('menu-overlay').style.display = 'flex';
}

// ============================================================
// GAME START / RESET
// ============================================================
function startLevel(n) {
    currentLevel = n;
    levelData    = generateLevel(n);

    player.spawnX = 50; player.spawnY = 290;
    player.x = player.spawnX; player.y = player.spawnY;
    player.vx = 0; player.vy = 0;
    player.dead = false; player.jumpCount = 0;
    player.combo = 0; player.comboTimer = 0;
    player.shield = false; player.magnetTimer = 0;
    player.invincible = false; player.nitroActive = false;
    player.fuel = 100; player.iframeTimer = 0;
    player.powerCooldown = 0;
    timeStopActive = false;

    const inv = JSON.parse(localStorage.getItem('meltdown_inventory') || '{}');
    player.inventory = { shield:0, magnet:0, emp:0, nitro:0, ...inv };

    camX = 0; score = 0;
    gameState = STATE.PLAY;
    document.getElementById('ui').style.display = 'none';
    if (typeof reset3DScene === 'function') reset3DScene(levelData, levelData.theme);
}

function usePower() {
    if (gameState !== STATE.PLAY || player.dead || player.powerCooldown > 0) return;
    const h = POWER_HANDLERS[selectedChar];
    if (h) h();
}

function useEMP() {
    playTone(200,'sine',1.0);
    if (!levelData) return;
    levelData.projectiles = [];
    levelData.traps.forEach(tr => {
        if (['sentry','patrol','drone'].includes(tr.type)) {
            tr.state = 'disabled'; tr.disabledTimer = 300;
        }
    });
}

function useNitro() {
    player.nitroActive = true; player.iframeTimer = 90;
    player.vx = player.vx >= 0 ? 40 : -40;
    playTone(1000,'sawtooth',0.5);
    setTimeout(() => { player.nitroActive = false; }, 1500);
}

// ============================================================
// GAME UPDATE (called with dt = capped seconds)
// ============================================================
function update(dt) {
    if (gameState !== STATE.PLAY) return;

    const worldDt  = dt * gameSpeed * (timeStopActive ? 0.2 : 1);
    const playerDt = dt * gameSpeed;
    const safeDt   = dt; // already capped in loop

    // 3D zone detection
    let in3DZone = false;
    levelData.zones.forEach(z => {
        if (player.x > z.x && player.x < z.x + z.w) in3DZone = true;
    });
    if (in3DZone && player.dimension === '2D')  { player.dimension = '3D'; playTone(200,'sine',0.5); }
    if (!in3DZone && player.dimension === '3D') { player.dimension = '2D'; playTone(400,'sine',0.5); }

    // Tilt smoothing
    player.targetTilt  = player.vx * 0.04;
    player.currentTilt += (player.targetTilt - player.currentTilt) * 0.12;

    // Combo decay
    if (player.combo > 0) {
        player.comboTimer -= dt;
        if (player.comboTimer <= 0) player.combo = 0;
    }

    // Silver invincible auto-expire
    if (selectedChar === 'silver' && player.invincible && player.iframeTimer <= 0) player.invincible = false;
    // Red stomp shield resets on ground
    if (selectedChar === 'red' && player.onGround) player.shield = false;

    const speedScale = 60;
    if (player.onGround && player.fuel < 100) player.fuel = Math.min(100, player.fuel + 50*dt);

    // ── MOVEMENT ─────────────────────────────────────────────
    if (player.dimension === '3D') {
        if (keys['ArrowUp']    || keys['KeyW']) player.vy -= 1.0 * speedScale * playerDt;
        if (keys['ArrowDown']  || keys['KeyS']) player.vy += 1.0 * speedScale * playerDt;
        if (keys['ArrowRight'] || keys['KeyD']) player.vx += 1.0 * speedScale * playerDt;
        if (keys['ArrowLeft']  || keys['KeyA']) player.vx -= 1.0 * speedScale * playerDt;
        player.vx *= Math.pow(0.85, playerDt * speedScale);
        player.vy *= Math.pow(0.80, playerDt * speedScale);
        if (player.y < 50)        player.y = 50;
        if (player.y > GAME_H - 100) player.y = GAME_H - 100;
        jumpDown = false;
    } else {
        if (keys['ArrowRight'] || keys['KeyD']) player.vx += 1.0 * speedScale * playerDt;
        if (keys['ArrowLeft']  || keys['KeyA']) player.vx -= 1.0 * speedScale * playerDt;
        player.vx *= Math.pow(0.85, playerDt * speedScale);
        const maxSpd = 500 * playerDt;
        player.vx = Math.max(-maxSpd, Math.min(maxSpd, player.vx));

        const jumpKey = keys['ArrowUp'] || keys['KeyW'] || keys['Space'];
        if (jumpKey && !jumpDown) {
            const maxJumps = selectedChar === 'gold' ? 3 : 2;
            if (player.jumpCount < maxJumps) {
                player.vy = -16;
                player.jumpCount++;
                player.onGround = false;
                playTone(280 + player.jumpCount * 80,'sine',0.08);
            }
        }
        // Glide (green)
        if (selectedChar === 'green' && (keys['ArrowUp']||keys['KeyW']||keys['Space']) && player.vy > 0) {
            player.vy *= 0.88; player.vx *= 1.04;
        }
        // Jetpack (orange)
        if (selectedChar === 'orange' && (keys['ArrowUp']||keys['KeyW']||keys['Space']) && player.fuel > 0) {
            player.vy -= 1.4 * speedScale * playerDt; player.fuel -= 55 * dt;
        }
        jumpDown = jumpKey;
        player.vy += 0.6 * speedScale * playerDt; // gravity
    }

    player.x += player.vx * speedScale * playerDt;
    player.y += player.vy * speedScale * playerDt;

    player.onGround = false;
    const t = Date.now() / 1000;

    // ── PLATFORM PHYSICS ─────────────────────────────────────
    levelData.platforms.forEach(p => {
        let dx = 0;
        if (p.type === 'movingV') {
            p.y = p.startY + Math.sin(t * p.speed * (timeStopActive ? 0.2 : 1)) * p.range;
        } else if (p.type === 'movingH') {
            const oldX = p.x;
            p.x = p.startX + Math.sin(t * p.speed * (timeStopActive ? 0.2 : 1)) * p.range;
            dx = p.x - oldX;
        } else if (p.type === 'falling') {
            if (p.state === 'shaking') { p.timer -= worldDt; if (p.timer <= 0) p.state = 'falling'; }
            else if (p.state === 'falling') p.y += 300 * worldDt;
        }

        if (p.state !== 'falling' && p.state !== 'broken' && p.state !== 'open' &&
            player.x + player.w*0.2 < p.x + p.w && player.x + player.w*0.8 > p.x &&
            player.y + player.h > p.y && player.y + player.h < p.y + 35 && player.vy >= 0) {

            player.y = p.y - player.h;
            player.vy = 0;
            player.onGround = true;
            player.jumpCount = 0;
            player.x += dx;

            if (p.type === 'falling' && p.state === 'idle') {
                p.state = 'shaking'; p.timer = 1.0 / (gameSpeed * (timeStopActive ? 0.2 : 1));
            }
            if (p.type === 'conveyor') player.x += 100 * worldDt;
            if (p.type === 'fragile' && p.state === 'idle') {
                p.state = 'crumbling'; p.timer = 0.5 / (gameSpeed * (timeStopActive ? 0.2 : 1));
                playTone(150,'square',0.04);
            }
        }
    });

    // Fragile crumble timers and Trapdoor oscillations
    levelData.platforms.forEach(p => {
        if (p.type === 'fragile' && p.state === 'crumbling') {
            p.timer -= worldDt;
            if (p.timer <= 0) { p.y += 1000; p.state = 'broken'; playTone(100,'sawtooth',0.15); }
        }
        if (p.type === 'trapdoor') {
            p.timer = (p.timer || 0) + worldDt;
            // Cycle: 1.5 seconds closed, 1.5 seconds open
            const cycleTime = 3.0;
            const cycleVal = p.timer % cycleTime;
            if (cycleVal > 1.5) {
                if (p.state !== 'open') {
                    p.state = 'open';
                    playTone(300, 'triangle', 0.1);
                }
            } else {
                p.state = 'idle'; // closed
            }
        }
    });

    // ── ENEMY AI ─────────────────────────────────────────────
    levelData.traps.forEach(tr => {
        if (tr.type === 'destroyed') return;
        if (tr.state === 'disabled') {
            tr.disabledTimer = (tr.disabledTimer || 0) - safeDt * 60;
            if (tr.disabledTimer <= 0) tr.state = 'idle';
            return;
        }

        if (tr.type === 'sentry') {
            const dx = player.x - tr.x, dy = player.y - tr.y;
            tr.angle = Math.atan2(dy, dx);
            tr.fireTimer = (tr.fireTimer || 0) + safeDt * 60;
            if (tr.fireTimer > 140) {
                tr.fireTimer = 0;
                levelData.projectiles.push({
                    x: tr.x + Math.cos(tr.angle)*30,
                    y: tr.y + Math.sin(tr.angle)*30,
                    vx: Math.cos(tr.angle)*8,
                    vy: Math.sin(tr.angle)*8,
                    life: 120
                });
                playTone(1200,'sine',0.06,0.05);
            }
            // Collision
            if (Math.hypot(player.x+20 - tr.x, player.y+20 - tr.y) < 35) damagePlayer(tr);

        } else if (tr.type === 'patrol') {
            tr.timer = (tr.timer||0) + safeDt;
            if (tr.state === 'patrol') {
                tr.x += tr.dir * 2 * 60 * safeDt;
                if (tr.x > tr.endX) tr.dir = -1;
                if (tr.x < tr.startX) tr.dir  = 1;
                const ddx = player.x - tr.x, ddy = player.y - tr.y;
                if (tr.dir * ddx > 0 && Math.abs(ddy) < 60 && Math.abs(ddx) < 160) {
                    tr.state = 'alert'; tr.alertTimer = 70;
                    playTone(440,'square',0.15,0.05);
                }
            } else if (tr.state === 'alert') {
                tr.x += tr.dir * 8 * 60 * safeDt;
                tr.alertTimer -= safeDt * 60;
                if (tr.alertTimer <= 0) tr.state = 'patrol';
            }
            if (Math.hypot(player.x+20 - tr.x, player.y+20 - tr.y) < 35) damagePlayer(tr);

        } else if (tr.type === 'drone') {
            const ddx = player.x - tr.x, ddy = player.y - tr.y;
            const dist = Math.hypot(ddx, ddy);
            if (dist < 600 && dist > 1) {
                tr.x += (ddx/dist) * tr.speed * 60 * worldDt;
                tr.y += (ddy/dist) * tr.speed * 60 * worldDt;
            }
            if (Math.hypot(player.x+20 - tr.x, player.y+20 - tr.y) < 28) damagePlayer(tr);
        } else if (tr.type === 'saw') {
            if (typeof tr.range !== 'undefined' && tr.range > 0) {
                // Saw slides horizontally back and forth
                tr.x = tr.startX + Math.sin(t * tr.speed * (timeStopActive ? 0.2 : 1)) * tr.range;
            }
            if (Math.hypot(player.x+20 - tr.x, player.y+20 - tr.y) < (tr.r || 25) + 12) damagePlayer(tr);
        }
    });

    // ── PROJECTILES ─────────────────────────────────────────
    for (let i = levelData.projectiles.length - 1; i >= 0; i--) {
        const p = levelData.projectiles[i];
        p.x += p.vx; p.y += p.vy;
        p.life -= safeDt * 60;
        if (p.life <= 0) { levelData.projectiles.splice(i,1); continue; }
        if (Math.hypot(player.x+20 - p.x, player.y+20 - p.y) < 16) {
            levelData.projectiles.splice(i,1);
            die();
        }
    }

    // ── TRAP TRIGGERS (spring / dash) ────────────────────────
    levelData.traps.forEach(tr => {
        if (tr.type === 'spring') {
            if (player.x+10 < tr.x+tr.w && player.x+30 > tr.x &&
                player.y+40 > tr.y && player.y+40 < tr.y+20 && player.vy > 0) {
                player.vy = -36; player.y = tr.y - 40;
                playTone(700,'sine',0.2);
            }
        } else if (tr.type === 'dash') {
            if (player.x+10 < tr.x+tr.w && player.x+30 > tr.x &&
                player.y+40 > tr.y && player.y+40 < tr.y+22 && player.vy > 0) {
                player.vx = 38; player.iframeTimer = 60;
                playTone(900,'sawtooth',0.2);
            }
        } else if (tr.type === 'teleporter') {
            const dist = Math.hypot(player.x + 20 - tr.x, player.y + 20 - tr.y);
            if (dist < 40) {
                player.x = tr.targetX;
                player.y = tr.targetY;
                player.vx = 8;
                player.vy = -5;
                player.iframeTimer = 45;
                playTone(1200, 'sine', 0.25);
            }
        }
    });

    // ── GEMS ─────────────────────────────────────────────────
    levelData.gems.forEach(g => {
        if (g.collected) return;
        // Magnet pull
        if (player.magnetTimer > 0) {
            const ddx = player.x - g.x, ddy = player.y - g.y;
            const dist = Math.hypot(ddx, ddy);
            if (dist < 350 && dist > 1) { g.x += (ddx/dist)*12*60*worldDt; g.y += (ddy/dist)*12*60*worldDt; }
        }
        if (Math.hypot(player.x - g.x, player.y - g.y) < 42) {
            g.collected = true;
            if (g.type === 'shield') { player.shield = true; playTone(600,'square',0.2); }
            else if (g.type === 'magnet') { player.magnetTimer = 360; playTone(700,'triangle',0.2); }
            else {
                score += 50;
                player.combo++;  player.comboTimer = 3.0;
                const val = Math.floor((5 + (currentLevel-1)*5) * (1 + player.combo*0.1));
                player.coins += val;
                const total = parseInt(localStorage.getItem('meltdown_coins')||0) + val;
                localStorage.setItem('meltdown_coins', total);
                playTone(Math.min(1600, 600 + player.combo*80),'sine',0.08);
            }
        }
    });

    // ── CHECKPOINTS ──────────────────────────────────────────
    levelData.checkpoints.forEach(cp => {
        if (!cp.active && Math.abs(player.x - cp.x) < 90 && Math.abs(player.y - cp.y) < 90) {
            cp.active = true;
            levelData.checkpoints.forEach(c => { if (c !== cp) c.active = false; });
            player.spawnX = cp.x; player.spawnY = cp.y;
            playTone(400,'sine',0.08); playTone(700,'sine',0.25);
        }
    });

    // ── CAMERA ───────────────────────────────────────────────
    camX = player.x - GAME_W * 0.3;
    if (camX < 0) camX = 0;

    // ── DEATH / WIN ──────────────────────────────────────────
    if (player.y > GAME_H + 300) die();
    if (player.x > levelData.len - 100) win();

    // ── TIMERS ───────────────────────────────────────────────
    if (player.powerCooldown > 0) player.powerCooldown -= safeDt * 60;
    if (player.iframeTimer   > 0) player.iframeTimer   -= safeDt * 60;
    if (player.magnetTimer   > 0) player.magnetTimer   -= safeDt * 60;
    if (timeStopActive && player.powerCooldown <= 0) timeStopActive = false;
}

function damagePlayer(tr) {
    if (player.nitroActive) {
        tr.type = 'destroyed'; playTone(200,'noise',0.2); return;
    }
    die();
}

// ============================================================
// DIE / WIN
// ============================================================
function die() {
    if (player.dead || player.iframeTimer > 0 || player.invincible) return;
    if (player.shield) {
        player.shield = false; player.vy = -10; player.iframeTimer = 120;
        playTone(200,'square',0.2); return;
    }
    player.dead = true;
    playTone(200,'sawtooth',0.5);
    if (score > highScore) { highScore = score; localStorage.setItem('meltdown_highscore', highScore); }
    gameState = STATE.OVER;
    const ui = document.getElementById('ui');
    ui.style.display = 'block'; ui.style.pointerEvents = 'auto';
    document.getElementById('ui-title').innerText  = '💀 GAME OVER';
    document.getElementById('ui-msg').innerText    = `Score: ${score}  |  Best: ${highScore}`;
    document.getElementById('next-btn').style.display    = 'none';
    document.getElementById('retry-btn').style.display   = 'inline-flex';
    document.getElementById('menu-btn').style.display    = 'inline-flex';
}

function win() {
    if (gameState === STATE.WIN) return;
    gameState = STATE.WIN;
    playTone(1000,'sine',0.5);
    const max = parseInt(localStorage.getItem('meltdown_max_level') || 1);
    if (currentLevel >= max) localStorage.setItem('meltdown_max_level', currentLevel + 1);
    localStorage.setItem('meltdown_level', currentLevel + 1);
    const ui = document.getElementById('ui');
    ui.style.display = 'block'; ui.style.pointerEvents = 'auto';
    document.getElementById('ui-title').innerText  = '🏆 LEVEL ' + currentLevel + ' CLEAR!';
    document.getElementById('ui-msg').innerText    = `Score: ${score}`;
    document.getElementById('next-btn').style.display    = 'inline-flex';
    document.getElementById('retry-btn').style.display   = 'inline-flex';
    document.getElementById('menu-btn').style.display    = 'inline-flex';
}

document.getElementById('next-btn').onclick = () => startLevel(currentLevel + 1);

function nextLevel()  { startLevel(currentLevel + 1); }
function retryLevel() {
    initAudio();
    if (player.spawnX > 100 && levelData) {
        // Reset all platforms to their initial states, positions, and timers
        levelData.platforms.forEach(p => {
            p.state = 'idle';
            p.timer = 0;
            if (typeof p.startX !== 'undefined') p.x = p.startX;
            if (typeof p.startY !== 'undefined') p.y = p.startY;
        });

        player.x = player.spawnX; player.y = player.spawnY - 50;
        player.vx = 0; player.vy = 0; player.dead = false;
        player.fuel = 100; player.iframeTimer = 120;
        player.shield = false; player.invincible = false;
        player.powerCooldown = 0; timeStopActive = false;
        gameState = STATE.PLAY;
        document.getElementById('ui').style.display = 'none';
        document.getElementById('ui').style.pointerEvents = 'none';
        if (typeof reset3DScene === 'function') reset3DScene(levelData, levelData.theme);
    } else { startLevel(currentLevel); }
}

function goToMenu() {
    document.getElementById('ui').style.display = 'none';
    document.getElementById('ui').style.pointerEvents = 'none';
    document.getElementById('menu-overlay').style.display = 'flex';
    gameState = STATE.MENU;
}

// ============================================================
// RENDER LOOP — smooth dt with EMA
// ============================================================
let lastTime   = 0;
let smoothDt   = 0.016;  // exponential moving average
const DT_ALPHA = 0.1;    // smoothing factor
const DT_MAX   = 0.033;  // cap at ~30 fps equivalent

function loop(timestamp) {
    if (!lastTime) lastTime = timestamp;
    const rawDt = (timestamp - lastTime) / 1000;
    lastTime    = timestamp;

    // EMA smoothing — prevents stutters from background tab bursts
    smoothDt = smoothDt + DT_ALPHA * (rawDt - smoothDt);
    const dt = Math.min(smoothDt, DT_MAX);

    ctx.clearRect(0, 0, GAME_W, GAME_H);

    if (gameState === STATE.PLAY) {
        update(dt);
        updateThreeScene(dt);   // Three.js 3D render
        drawHUD(timestamp / 1000);
    } else if (typeof updateThreeScene === 'function') {
        // Keep scene alive in menus (rotate player in background)
        updateThreeScene(dt);
    }

    requestAnimationFrame(loop);
}

// ============================================================
// HUD (transparent 2D canvas overlay)
// ============================================================
function drawHUD(t) {
    // Combo
    if (player.combo > 1) {
        const screenX = (player.x - camX) * (GAME_W / 1000) + player.w / 2 - 55;
        const screenY = ((player.y - 60) / 600) * GAME_H;
        ctx.save();
        ctx.fillStyle = `hsl(${30 + player.combo * 20},100%,60%)`;
        ctx.font = `bold ${22 + player.combo}px "Exo 2", Arial`;
        ctx.shadowColor = '#ff6600'; ctx.shadowBlur = 12;
        ctx.fillText(`${player.combo}× COMBO!`, screenX, screenY);
        ctx.fillStyle = 'rgba(255,200,100,0.4)';
        ctx.fillRect(screenX, screenY+6, 80*(player.comboTimer/3.0), 4);
        ctx.restore();
    }

    // HUD panel
    ctx.save();
    ctx.fillStyle = 'rgba(8,2,0,0.65)';
    ctx.beginPath(); ctx.roundRect(10, 10, 200, 130, 10); ctx.fill();

    ctx.font = 'bold 15px "Exo 2", Arial';
    const hud = [
        { label:'SCORE', val: score,         color:'#ffcc00' },
        { label:'BEST',  val: highScore,      color:'#ff9955' },
        { label:'LEVEL', val: currentLevel,   color:'#ffaa44' },
        { label:'GEMS',  val: localStorage.getItem('meltdown_coins')||0, color:'#44ffcc' }
    ];
    hud.forEach((h, i) => {
        ctx.fillStyle = 'rgba(255,100,0,0.4)';
        ctx.fillText(h.label, 22, 32 + i*30);
        ctx.fillStyle = h.color;
        ctx.fillText(h.val, 100, 32 + i*30);
    });
    ctx.restore();

    // Inventory
    ctx.save();
    const items = [
        { k:'shield', label:'[1] 🛡', val:player.inventory.shield },
        { k:'magnet', label:'[2] 🧲', val:player.inventory.magnet },
        { k:'emp',    label:'[3] ⚡', val:player.inventory.emp||0 },
        { k:'nitro',  label:'[4] 🚀', val:player.inventory.nitro||0 }
    ];
    ctx.fillStyle = 'rgba(8,2,0,0.6)';
    ctx.beginPath(); ctx.roundRect(10, GAME_H-130, 160, 120, 10); ctx.fill();
    ctx.font = 'bold 13px "Exo 2", Arial';
    items.forEach((it, i) => {
        ctx.fillStyle = it.val > 0 ? '#ffcc66' : 'rgba(255,150,80,0.35)';
        ctx.fillText(`${it.label}: ${it.val}`, 22, GAME_H - 110 + i*25);
    });
    ctx.restore();

    // Power bar + active icons
    let iconY = 155;
    if (player.powerCooldown > 0) {
        drawPowerBar(20, iconY, 'POWER', 1 - player.powerCooldown/300, '#f1c40f'); iconY += 38;
    }
    if (player.shield)                  { drawPowerBar(20, iconY, '🛡 SHIELD',    1, '#3498db'); iconY+=38; }
    if (player.magnetTimer > 0)         { drawPowerBar(20, iconY, '🧲 MAGNET',    player.magnetTimer/360, '#e74c3c'); iconY+=38; }
    if (player.invincible)              { drawPowerBar(20, iconY, '👻 PHASE',      1, '#bdc3c7'); iconY+=38; }
    if (timeStopActive)                 { drawPowerBar(20, iconY, '🔮 TIME STOP',  player.powerCooldown/200, '#9b59b6'); iconY+=38; }
    if (selectedChar==='orange' && player.fuel < 100) { drawPowerBar(20, iconY, '⛽ FUEL', player.fuel/100, '#e67e22'); iconY+=38; }
}

function drawPowerBar(x, y, label, pct, color) {
    ctx.save();
    ctx.fillStyle = 'rgba(8,2,0,0.7)';
    ctx.beginPath(); ctx.roundRect(x, y, 160, 30, 8); ctx.fill();
    ctx.fillStyle = color + '44';
    ctx.beginPath(); ctx.roundRect(x, y, 160*Math.max(0,Math.min(1,pct)), 30, 8); ctx.fill();
    ctx.strokeStyle = color + '88'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(x, y, 160, 30, 8); ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 11px "Exo 2", Arial';
    ctx.fillText(label, x+10, y+19);
    ctx.restore();
}

// ============================================================
// BOOTSTRAP
// ============================================================
window.onload = () => {
    // Set default char data on player
    player.color = CHAR_DATA[selectedChar].color;

    // Init menu UI state
    initMenu();
    initMobileControls();

    // Start render loop immediately (Three.js background runs even in menu)
    requestAnimationFrame(loop);

    // Fade out splash screen after 2.5 seconds
    setTimeout(() => {
        const splash = document.getElementById('app-splash');
        if (splash) {
            splash.style.opacity = '0';
            setTimeout(() => {
                splash.style.display = 'none';
            }, 800);
        }
    }, 2500);
};
