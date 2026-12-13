import { SPECIES, RARITY_COLORS, pickSpecies } from './species.js';
import { SoundBank } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const sound = new SoundBank();

// URL Params & Staging
const urlParams = new URLSearchParams(window.location.search);
const shotParam = urlParams.get('shot');
const seedParam = parseInt(urlParams.get('seed') || '1', 10);
const stagedRng = mulberry32(seedParam);

function mulberry32(a) {
  return function() {
    let t = a += 0x6D2B79F5;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// Game State: TITLE, FISHING, WAITING, BITING, REELING, CATCH, SHOP, LOG, SUMMARY, VICTORY, PAUSED
let state = 'TITLE';
let coins = 50;
let day = 1;
let castsLeft = 8;
let catchesToday = 0;
let dayTime = 0; // 0 to 240 seconds (06:00 to 18:00)
let ledger = {}; // speciesId -> { species, count, maxWeight, totalValue }
let upgrades = {
  rod: 0,   // 0 to 3
  line: 0,  // 0 to 3
  lure: 0,  // 0 to 3
  cooler: 0 // 0 to 3
};

// Fishing variables
let castPower = 0; // 0 to 1
let castDepth = 0.5; // 0 to 1
let bobber = { x: 480, y: 300, vx: 0, vy: 0, active: false, time: 0 };
let biteTimer = 0;
let hookWindowTimer = 0;
let currentFish = null;
let fishWeight = 0;
let tension = 0; // 0 to 1
let reelProgress = 0; // 0 to 1
let lastCaught = null;
let messageNotice = '';
let messageTimer = 0;

// Visual elements & environment
let particles = [];
let ripples = [];
let clouds = [
  { x: 120, y: 40, speed: 12, size: 70 },
  { x: 480, y: 70, speed: 8, size: 100 },
  { x: 800, y: 30, speed: 15, size: 60 }
];
let seagulls = [
  { x: 150, y: 80, vx: 0.6, size: 14 },
  { x: 550, y: 60, vx: 0.4, size: 12 },
  { x: 850, y: 95, vx: 0.5, size: 16 }
];
let fishShadows = [
  { x: 300, y: 320, vx: 0.8, depth: 0.3, size: 25 },
  { x: 600, y: 400, vx: -0.6, depth: 0.7, size: 35 },
  { x: 750, y: 360, vx: 0.5, depth: 0.5, size: 20 },
  { x: 200, y: 450, vx: -0.9, depth: 0.9, size: 45 }
];
let reeds = [
  { x: 30, y: 225, h: 45 },
  { x: 55, y: 228, h: 35 },
  { x: 910, y: 220, h: 50 },
  { x: 935, y: 226, h: 40 }
];
let lilyPads = [
  { x: 380, y: 240, r: 18 },
  { x: 720, y: 260, r: 22 },
  { x: 840, y: 290, r: 15 }
];

// UI Hit Boxes for Mouse/Touch Clicks
const uiButtons = {
  log: { x: 580, y: 20, w: 75, h: 40 },
  shop: { x: 665, y: 20, w: 75, h: 40 },
  mute: { x: 750, y: 20, w: 65, h: 40 },
  pause: { x: 825, y: 20, w: 65, h: 40 }
};

let pointer = { x: 0, y: 0, down: false };
let isStaged = false;

// Initialize Staging if shot param is provided
if (shotParam) {
  isStaged = true;
  day = 2;
  dayTime = 88; // ~10:24
  coins = 342;
  catchesToday = 5;
  upgrades = { rod: 1, line: 1, lure: 1, cooler: 1 };
  
  // Populate ledger with 7 species
  for (let i = 0; i < 7; i++) {
    const s = SPECIES[i];
    ledger[s.id] = {
      species: s,
      count: i + 1,
      maxWeight: Number((s.minKg + (s.maxKg - s.minKg) * 0.6).toFixed(2)),
      totalValue: Math.round((s.minKg + 1) * s.pricePerKg * (i + 1))
    };
  }

  if (shotParam === 'title') {
    state = 'TITLE';
  } else if (shotParam === 'play') {
    state = 'REELING';
    currentFish = SPECIES[6]; // Velvet Eel (rare)
    fishWeight = 6.4;
    reelProgress = 0.52;
    tension = 0.48; // in green zone
    bobber.x = 640;
    bobber.y = 280;
    bobber.active = true;
  } else if (shotParam === 'caught') {
    state = 'CATCH';
    const rareFish = SPECIES[6]; // Velvet Eel
    lastCaught = {
      fish: rareFish,
      weight: 7.2,
      earn: 396,
      isNew: true
    };
  } else if (shotParam === 'shop') {
    state = 'SHOP';
    upgrades = { rod: 2, line: 1, lure: 2, cooler: 2 };
  }
}

// Input Handlers
window.addEventListener('pointermove', e => {
  const rect = canvas.getBoundingClientRect();
  pointer.x = (e.clientX - rect.left) * (canvas.width / rect.width);
  pointer.y = (e.clientY - rect.top) * (canvas.height / rect.height);
});

window.addEventListener('pointerdown', e => {
  sound.ensure();
  pointer.down = true;
  const rect = canvas.getBoundingClientRect();
  pointer.x = (e.clientX - rect.left) * (canvas.width / rect.width);
  pointer.y = (e.clientY - rect.top) * (canvas.height / rect.height);

  handlePointerClick();
});

window.addEventListener('pointerup', () => {
  pointer.down = false;
  handlePointerRelease();
});

window.addEventListener('keydown', e => {
  sound.ensure();
  handleKeyPress(e);
});

function announce(msg) {
  messageNotice = msg;
  messageTimer = 3.0;
  if (statusEl) statusEl.textContent = msg;
}

function handlePointerClick() {
  if (isStaged) return; // Frozen staging frame

  // Check top-right UI buttons if not on title
  if (state !== 'TITLE' && pointer.y >= 20 && pointer.y <= 60) {
    if (pointer.x >= uiButtons.log.x && pointer.x <= uiButtons.log.x + uiButtons.log.w) {
      state = state === 'LOG' ? (castsLeft <= 0 ? 'SUMMARY' : 'FISHING') : 'LOG';
      sound.buy();
      return;
    }
    if (pointer.x >= uiButtons.shop.x && pointer.x <= uiButtons.shop.x + uiButtons.shop.w) {
      state = state === 'SHOP' ? (castsLeft <= 0 ? 'SUMMARY' : 'FISHING') : 'SHOP';
      sound.buy();
      return;
    }
    if (pointer.x >= uiButtons.mute.x && pointer.x <= uiButtons.mute.x + uiButtons.mute.w) {
      const muted = sound.toggleMute();
      announce(muted ? 'Audio muted' : 'Audio unmuted');
      return;
    }
    if (pointer.x >= uiButtons.pause.x && pointer.x <= uiButtons.pause.x + uiButtons.pause.w) {
      state = state === 'PAUSED' ? 'FISHING' : 'PAUSED';
      sound.buy();
      return;
    }
  }

  if (state === 'TITLE') {
    startGame();
  } else if (state === 'SHOP') {
    checkShopClick();
  } else if (state === 'LOG') {
    state = castsLeft <= 0 ? 'SUMMARY' : 'FISHING';
  } else if (state === 'CATCH') {
    closeCatch();
  } else if (state === 'SUMMARY') {
    nextDay();
  } else if (state === 'VICTORY') {
    resetGame();
  } else if (state === 'PAUSED') {
    state = 'FISHING';
  } else if (state === 'FISHING') {
    // Start casting charge if clicking in water or anywhere
    castPower = 0.1;
  } else if (state === 'BITING') {
    hookFish();
  }
}

function handlePointerRelease() {
  if (isStaged) return;
  if (state === 'FISHING' && castPower > 0) {
    executeCast();
  }
}

function handleKeyPress(e) {
  if (isStaged) return;

  if (e.code === 'Space' || e.code === 'Enter') {
    e.preventDefault();
    if (state === 'TITLE') startGame();
    else if (state === 'BITING') hookFish();
    else if (state === 'CATCH') closeCatch();
    else if (state === 'SUMMARY') nextDay();
    else if (state === 'VICTORY') resetGame();
    else if (state === 'PAUSED') state = 'FISHING';
  }

  if (e.key === 'l' || e.key === 'L') {
    if (state === 'LOG') state = castsLeft <= 0 ? 'SUMMARY' : 'FISHING';
    else state = 'LOG';
    sound.buy();
  }
  if (e.key === 's' || e.key === 'S') {
    if (state === 'SHOP') state = castsLeft <= 0 ? 'SUMMARY' : 'FISHING';
    else state = 'SHOP';
    sound.buy();
  }
  if (e.key === 'm' || e.key === 'M') {
    const muted = sound.toggleMute();
    announce(muted ? 'Audio muted' : 'Audio unmuted');
  }
  if (e.key === 'p' || e.key === 'P') {
    state = state === 'PAUSED' ? 'FISHING' : 'PAUSED';
    sound.buy();
  }
  if (e.key === 'r' || e.key === 'R') {
    restartDay();
  }
  if (e.key === 'Escape') {
    if (['SHOP', 'LOG', 'PAUSED'].includes(state)) {
      state = castsLeft <= 0 ? 'SUMMARY' : 'FISHING';
    }
  }

  // Shop purchase keys 1-4
  if (state === 'SHOP') {
    if (e.key === '1') buyUpgrade('rod');
    if (e.key === '2') buyUpgrade('line');
    if (e.key === '3') buyUpgrade('lure');
    if (e.key === '4') buyUpgrade('cooler');
  }
}

function startGame() {
  coins = 50;
  day = 1;
  castsLeft = 8;
  catchesToday = 0;
  dayTime = 0;
  ledger = {};
  upgrades = { rod: 0, line: 0, lure: 0, cooler: 0 };
  state = 'FISHING';
  sound.buy();
  announce('Day 1 started. Click and hold in water to cast.');
}

function nextDay() {
  day++;
  castsLeft = 8 + (upgrades.cooler > 0 ? upgrades.cooler * 2 : 0); // boat/cooler bonus
  catchesToday = 0;
  dayTime = 0;
  state = 'FISHING';
  sound.buy();
  announce(`Day ${day} began. Remaining casts: ${castsLeft}`);
}

function restartDay() {
  castsLeft = 8 + upgrades.cooler * 2;
  catchesToday = 0;
  dayTime = 0;
  state = 'FISHING';
  sound.buy();
  announce(`Day ${day} restarted.`);
}

function resetGame() {
  state = 'TITLE';
  sound.buy();
  announce('Welcome to TIDELEDGER.');
}

function executeCast() {
  sound.cast();
  const targetX = Math.max(220, Math.min(880, pointer.x));
  const targetDepth = Math.max(0.1, Math.min(0.95, (pointer.y - 220) / 300));
  castDepth = targetDepth;

  bobber.x = targetX;
  bobber.y = 220;
  bobber.active = true;
  bobber.time = 0;

  castsLeft--;
  state = 'WAITING';
  const lureDiscount = upgrades.lure * 0.4;
  biteTimer = Math.max(1.5, (3.5 + Math.random() * 3.0) - lureDiscount);
  sound.plop();
  addRipple(targetX, 220, 1.2);
  castPower = 0;
  announce('Bobber cast. Waiting for a bite...');
}

function hookFish() {
  if (state !== 'BITING' && state !== 'WAITING') return;
  
  const randFn = isStaged ? stagedRng : Math.random;
  currentFish = pickSpecies(randFn, castDepth, upgrades.lure);
  const weightSpan = currentFish.maxKg - currentFish.minKg;
  fishWeight = Number((currentFish.minKg + randFn() * weightSpan).toFixed(2));

  tension = 0.35;
  reelProgress = 0.05;
  state = 'REELING';
  sound.bite();
  announce(`A ${currentFish.name} (${fishWeight} kg) hooked! Reel carefully!`);
}

function closeCatch() {
  if (castsLeft <= 0 || Object.keys(ledger).length >= SPECIES.length) {
    if (Object.keys(ledger).length >= SPECIES.length) {
      state = 'VICTORY';
    } else {
      state = 'SUMMARY';
      sound.dayEnd();
    }
  } else {
    state = 'FISHING';
    announce(`Casts remaining today: ${castsLeft}`);
  }
}

function buyUpgrade(type) {
  const costs = {
    rod: (upgrades.rod + 1) * 75,
    line: (upgrades.line + 1) * 70,
    lure: (upgrades.lure + 1) * 80,
    cooler: (upgrades.cooler + 1) * 90
  };
  const maxLvl = 3;
  if (upgrades[type] >= maxLvl) {
    sound.denied();
    announce(`${type.toUpperCase()} is already max level.`);
    return;
  }
  const cost = costs[type];
  if (coins >= cost) {
    coins -= cost;
    upgrades[type]++;
    sound.buy();
    announce(`Upgraded ${type.toUpperCase()} to Level ${upgrades[type]}!`);
  } else {
    sound.denied();
    announce(`Not enough coins for ${type.toUpperCase()} upgrade (${cost} required).`);
  }
}

function checkShopClick() {
  if (pointer.x >= 260 && pointer.x <= 700) {
    if (pointer.y >= 160 && pointer.y <= 210) buyUpgrade('rod');
    else if (pointer.y >= 220 && pointer.y <= 270) buyUpgrade('line');
    else if (pointer.y >= 280 && pointer.y <= 330) buyUpgrade('lure');
    else if (pointer.y >= 340 && pointer.y <= 390) buyUpgrade('cooler');
  }
}

function addRipple(x, y, scale = 1) {
  ripples.push({ x, y, r: 6 * scale, alpha: 1 });
}

function addParticle(x, y, color) {
  particles.push({
    x, y,
    vx: (Math.random() - 0.5) * 4,
    vy: (Math.random() - 0.5) * 4 - 1.5,
    life: 1,
    color
  });
}

// Main Loop
let lastTime = performance.now();

function loop(time) {
  const dt = Math.min(0.05, (time - lastTime) / 1000);
  lastTime = time;

  if (!isStaged) {
    update(dt);
  }
  render();

  requestAnimationFrame(loop);
}

function update(dt) {
  if (messageTimer > 0) {
    messageTimer -= dt;
  }

  // Update day clock (06:00 to 18:00 over 240s)
  if (['FISHING', 'WAITING', 'BITING', 'REELING'].includes(state)) {
    dayTime += dt;
    if (dayTime >= 240) {
      dayTime = 240;
      state = 'SUMMARY';
      sound.dayEnd();
      announce(`Day ${day} concluded.`);
    }
  }

  // Update clouds
  for (const c of clouds) {
    c.x += c.speed * dt;
    if (c.x > 1050) c.x = -100;
  }

  // Update seagulls
  for (const g of seagulls) {
    g.x += g.vx;
    if (g.x > 1020) g.x = -60;
  }

  // Update fish shadows
  for (const fs of fishShadows) {
    fs.x += fs.vx;
    if (fs.x > 940 || fs.x < 180) fs.vx *= -1;
  }

  // Update ripples
  for (let i = ripples.length - 1; i >= 0; i--) {
    const r = ripples[i];
    r.r += dt * 35;
    r.alpha -= dt * 1.5;
    if (r.alpha <= 0) ripples.splice(i, 1);
  }

  // Update particles
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx;
    p.y += p.vy;
    p.life -= dt * 2;
    if (p.life <= 0) particles.splice(i, 1);
  }

  if (state === 'FISHING') {
    if (pointer.down) {
      castPower = Math.min(1, castPower + dt * 0.9);
    }
  } else if (state === 'WAITING') {
    biteTimer -= dt;
    bobber.time += dt;
    bobber.y = 220 + Math.sin(bobber.time * 7) * 4;

    if (Math.random() < 0.025) {
      sound.nibble();
      addRipple(bobber.x, bobber.y, 0.7);
    }

    if (biteTimer <= 0) {
      state = 'BITING';
      hookWindowTimer = 1.6; // time to press space/click
      sound.bite();
      announce('BITE! Click or press Space/Enter now!');
    }
  } else if (state === 'BITING') {
    hookWindowTimer -= dt;
    bobber.y = 220 + Math.sin(performance.now() * 0.02) * 8;
    if (hookWindowTimer <= 0) {
      sound.denied();
      state = 'FISHING';
      announce('Fish got away! The bait was stolen.');
    }
  } else if (state === 'REELING') {
    const rodPower = 1 + upgrades.rod * 0.35;
    const lineBuffer = 1 + upgrades.line * 0.3;
    const fishPower = currentFish.strength;

    if (pointer.down || (typeof window !== 'undefined' && pointer.isSpaceDown)) {
      tension += dt * (0.5 * fishPower - 0.12 * rodPower);
      reelProgress += dt * (0.32 * rodPower);
      if (Math.random() < 0.35) sound.reelTick();
      if (Math.random() < 0.1) addParticle(bobber.x, bobber.y, '#ffffff');
    } else {
      tension -= dt * 0.4;
      reelProgress -= dt * 0.06;
    }

    tension = Math.max(0, Math.min(1, tension));
    reelProgress = Math.max(0, Math.min(1, reelProgress));

    // Surge occasionally
    if (Math.random() < 0.02) {
      tension += 0.15;
    }

    const maxTensionLimit = 0.85 * lineBuffer;
    if (tension >= maxTensionLimit) {
      sound.denied();
      state = 'FISHING';
      announce('Line snapped! The fish broke free.');
      currentFish = null;
    } else if (reelProgress >= 1) {
      sound.coin();
      sound.splashBig();
      
      const coolerBonus = 1 + upgrades.cooler * 0.15;
      const earn = Math.round(fishWeight * currentFish.pricePerKg * coolerBonus);
      coins += earn;
      catchesToday++;

      const isNew = !ledger[currentFish.id];
      if (isNew || fishWeight > ledger[currentFish.id].maxWeight) {
        ledger[currentFish.id] = {
          species: currentFish,
          count: (ledger[currentFish.id]?.count || 0) + 1,
          maxWeight: fishWeight,
          totalValue: (ledger[currentFish.id]?.totalValue || 0) + earn
        };
      } else {
        ledger[currentFish.id].count++;
        ledger[currentFish.id].totalValue += earn;
      }

      lastCaught = {
        fish: currentFish,
        weight: fishWeight,
        earn,
        isNew
      };

      currentFish = null;
      state = 'CATCH';
      announce(`Caught ${lastCaught.fish.name} (${lastCaught.weight} kg)!`);

      if (Object.keys(ledger).length >= SPECIES.length) {
        state = 'VICTORY';
      }
    }
  }
}

// Rendering Pipeline
function render() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // For staging shot frozen time t = 3.2s
  const animTime = isStaged ? 3.2 : performance.now() * 0.001;

  drawSky(animTime);
  drawClouds();
  drawMountains();
  drawWater(animTime);
  drawFishShadows(animTime);
  drawReeds();
  drawLilyPads();
  drawPierAndAngler();

  if (bobber.active || state === 'REELING') {
    renderBobber(animTime);
  }

  // Render State Specific Overlays & HUD
  if (state === 'TITLE') {
    renderTitle();
  } else if (state === 'SHOP') {
    renderShopOverlay();
  } else if (state === 'LOG') {
    renderLogOverlay();
  } else if (state === 'CATCH') {
    renderCatchPopup();
  } else if (state === 'SUMMARY') {
    renderDaySummary();
  } else if (state === 'VICTORY') {
    renderVictory();
  } else if (state === 'PAUSED') {
    renderPauseOverlay();
  } else if (state === 'BITING') {
    renderBitePrompt(animTime);
  }

  if (state === 'FISHING' && pointer.down) {
    renderCastMeter();
  }

  renderHeaderAndHUD();
}

function drawSky(time) {
  const progress = isStaged ? 0.4 : (dayTime / 240);
  
  const grad = ctx.createLinearGradient(0, 0, 0, 220);
  if (progress < 0.3) {
    grad.addColorStop(0, '#04151f');
    grad.addColorStop(0.6, '#0f384c');
    grad.addColorStop(1, '#1b4d63');
  } else if (progress < 0.7) {
    grad.addColorStop(0, '#1976d2');
    grad.addColorStop(0.6, '#42a5f5');
    grad.addColorStop(1, '#90caf9');
  } else {
    grad.addColorStop(0, '#4a148c');
    grad.addColorStop(0.6, '#880e4f');
    grad.addColorStop(1, '#b71c1c');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 960, 220);

  const sunX = 150 + progress * 660;
  const sunY = 50 + Math.sin(progress * Math.PI) * -30;
  ctx.fillStyle = progress > 0.7 ? '#ffcc80' : '#ffeb3b';
  ctx.beginPath();
  ctx.arc(sunX, sunY, 32, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#b2dfdb';
  ctx.lineWidth = 2;
  for (const g of seagulls) {
    ctx.beginPath();
    ctx.arc(g.x, g.y + Math.sin(time * 3 + g.x) * 4, g.size / 2, Math.PI, 0, false);
    ctx.arc(g.x + g.size, g.y + Math.sin(time * 3 + g.x) * 4, g.size / 2, Math.PI, 0, false);
    ctx.stroke();
  }
}

function drawClouds() {
  ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
  for (const c of clouds) {
    ctx.beginPath();
    ctx.arc(c.x, c.y, c.size * 0.4, 0, Math.PI * 2);
    ctx.arc(c.x + c.size * 0.3, c.y - c.size * 0.1, c.size * 0.35, 0, Math.PI * 2);
    ctx.arc(c.x + c.size * 0.6, c.y, c.size * 0.3, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawMountains() {
  ctx.fillStyle = '#0d3240';
  ctx.beginPath();
  ctx.moveTo(0, 220);
  ctx.lineTo(0, 150);
  ctx.lineTo(180, 170);
  ctx.lineTo(400, 110);
  ctx.lineTo(680, 160);
  ctx.lineTo(960, 120);
  ctx.lineTo(960, 220);
  ctx.fill();

  ctx.fillStyle = '#09232d';
  ctx.beginPath();
  ctx.moveTo(250, 220);
  ctx.lineTo(400, 130);
  ctx.lineTo(580, 220);
  ctx.fill();
}

function drawWater(time) {
  const grad = ctx.createLinearGradient(0, 220, 0, 540);
  grad.addColorStop(0, '#0d47a1');
  grad.addColorStop(0.4, '#01579b');
  grad.addColorStop(1, '#001940');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 220, 960, 320);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.lineWidth = 1.5;
  for (let y = 240; y < 520; y += 35) {
    ctx.beginPath();
    for (let x = 0; x < 960; x += 15) {
      const wy = y + Math.sin(x * 0.03 + time * 3 + y) * 3;
      if (x === 0) ctx.moveTo(x, wy);
      else ctx.lineTo(x, wy);
    }
    ctx.stroke();
  }
}

function drawFishShadows(time) {
  ctx.fillStyle = 'rgba(0, 20, 40, 0.35)';
  for (const fs of fishShadows) {
    ctx.beginPath();
    const fx = fs.x + Math.sin(time + fs.y) * 15;
    const fy = fs.y + Math.cos(time * 0.8) * 8;
    ctx.ellipse(fx, fy, fs.size, fs.size * 0.4, 0.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Approaching fish shadow under bobber in WAITING state
  if (state === 'WAITING') {
    const approachProgress = Math.max(0, 1 - (biteTimer / 5.0));
    const shadowX = bobber.x + (220 - approachProgress * 200);
    const shadowY = bobber.y + 25;
    ctx.fillStyle = 'rgba(0, 15, 30, 0.55)';
    ctx.beginPath();
    ctx.ellipse(shadowX, shadowY, 22, 10, 0.15, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawReeds() {
  ctx.fillStyle = '#2e7d32';
  for (const r of reeds) {
    ctx.fillRect(r.x, r.y - r.h, 4, r.h);
    ctx.fillStyle = '#4caf50';
    ctx.fillRect(r.x - 3, r.y - r.h - 10, 10, 12);
    ctx.fillStyle = '#2e7d32';
  }
}

function drawLilyPads() {
  ctx.fillStyle = '#1b5e20';
  for (const lp of lilyPads) {
    ctx.beginPath();
    ctx.arc(lp.x, lp.y, lp.r, 0.5, Math.PI * 1.8);
    ctx.fill();
  }
}

function drawPierAndAngler() {
  // Wooden pier
  ctx.fillStyle = '#4e342e';
  ctx.fillRect(0, 185, 340, 40);

  // Pillars
  ctx.fillStyle = '#3e2723';
  ctx.fillRect(80, 220, 22, 130);
  ctx.fillRect(200, 220, 22, 130);
  ctx.fillRect(300, 220, 22, 130);

  // Wood planks lines
  ctx.strokeStyle = '#3e2723';
  ctx.lineWidth = 2;
  for (let x = 30; x < 340; x += 40) {
    ctx.beginPath();
    ctx.moveTo(x, 185);
    ctx.lineTo(x, 225);
    ctx.stroke();
  }

  // Angler
  ctx.fillStyle = '#263238';
  ctx.fillRect(230, 125, 26, 65);
  ctx.beginPath();
  ctx.arc(243, 112, 12, 0, Math.PI * 2);
  ctx.fill();
  // Hat
  ctx.fillStyle = '#37474f';
  ctx.fillRect(227, 102, 32, 6);

  // Fishing rod (bends according to tension or cast power)
  const bend = (state === 'REELING' ? tension * 25 : (castPower * 20));
  ctx.strokeStyle = '#cfd8dc';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(245, 135);
  ctx.quadraticCurveTo(320, 80 - bend, 390, 95 - bend);
  ctx.stroke();

  // Line from rod tip to bobber
  if (bobber.active || state === 'REELING' || isStaged) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(390, 95 - bend);
    ctx.quadraticCurveTo((390 + bobber.x) / 2, 150, bobber.x, bobber.y);
    ctx.stroke();
  }
}

function renderBobber(time) {
  ctx.fillStyle = '#e53935';
  ctx.beginPath();
  ctx.arc(bobber.x, bobber.y, 8, 0, Math.PI, true);
  ctx.fillStyle = '#ffffff';
  ctx.arc(bobber.x, bobber.y, 8, Math.PI, Math.PI * 2, true);
  ctx.fill();

  // Ripples
  for (const r of ripples) {
    ctx.strokeStyle = `rgba(255, 255, 255, ${r.alpha})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Splashing fish near surface if reeling or staged play (around x=620 or bobber.x)
  if (state === 'REELING' || (isStaged && shotParam === 'play')) {
    const fx = isStaged ? 620 : bobber.x + 15;
    const fy = isStaged ? 280 : bobber.y + 10;
    
    // Ripple rings around fish at surface
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(fx, fy + 5, 24 + Math.sin(time * 6) * 4, 0, Math.PI * 2);
    ctx.stroke();

    // Fish half out of the water, tilted in species colors
    const fColor = currentFish ? currentFish.color : '#26a69a';
    ctx.save();
    ctx.translate(fx, fy);
    ctx.rotate(-0.35); // tilted
    ctx.fillStyle = fColor;
    ctx.beginPath();
    ctx.ellipse(0, 0, 22, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    // Belly & fin accents
    ctx.fillStyle = currentFish ? currentFish.belly : '#e0f2f1';
    ctx.beginPath();
    ctx.ellipse(0, 4, 18, 7, 0, 0, Math.PI);
    ctx.fill();
    ctx.restore();

    // Splash droplets
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 4; i++) {
      const angle = (i * Math.PI / 2) + time * 5;
      const dx = fx + Math.cos(angle) * 18;
      const dy = fy + Math.sin(angle) * 10 - 5;
      ctx.beginPath();
      ctx.arc(dx, dy, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function renderCastMeter() {
  ctx.fillStyle = 'rgba(0,0,0,0.7)';
  ctx.fillRect(360, 470, 240, 28);
  ctx.fillStyle = '#4caf50';
  ctx.fillRect(362, 472, 236 * castPower, 24);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 14px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('CAST POWER (Release to cast)', 480, 489);
}

function renderBitePrompt(time) {
  ctx.fillStyle = 'rgba(229, 57, 53, 0.85)';
  ctx.beginPath();
  ctx.arc(bobber.x, bobber.y - 35, 24, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 28px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('!', bobber.x, bobber.y - 25);
}

function renderTitle() {
  ctx.fillStyle = 'rgba(3, 20, 26, 0.35)';
  ctx.fillRect(0, 0, 960, 540);

  ctx.fillStyle = '#80deea';
  ctx.font = 'bold 52px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('TIDELEDGER', 480, 170);

  ctx.fillStyle = '#b2dfdb';
  ctx.font = '20px sans-serif';
  ctx.fillText('A peaceful yet thrilling coastal fishing odyssey', 480, 225);

  ctx.fillStyle = '#ffffff';
  ctx.font = '16px sans-serif';
  ctx.fillText('• Click & Drag in water to cast line & select depth', 480, 285);
  ctx.fillText('• Hold Click during reeling to pull, release to manage tension', 480, 315);
  ctx.fillText('• Complete the 12-species Ledger to discover the Aurora Leviathan', 480, 345);

  ctx.fillStyle = '#ffca28';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText('Click anywhere or Press SPACE to Start', 480, 430);
}

function renderHeaderAndHUD() {
  if (state === 'TITLE') return;

  // Top bar HUD background
  ctx.fillStyle = 'rgba(6, 34, 43, 0.85)';
  ctx.fillRect(20, 15, 540, 50);
  ctx.strokeStyle = '#00897b';
  ctx.lineWidth = 2;
  ctx.strokeRect(20, 15, 540, 50);

  const progress = isStaged ? 0.4 : (dayTime / 240);
  const totalMins = 6 * 60 + progress * (12 * 60);
  const hrs = Math.floor(totalMins / 60);
  const mins = Math.floor(totalMins % 60);
  const clockStr = `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;

  ctx.fillStyle = '#e0f2f1';
  ctx.font = 'bold 15px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`Day: ${day}  |  🕒 ${clockStr}  |  🪙 ${coins}  |  Catches: ${catchesToday}  |  Species: ${Object.keys(ledger).length}/12`, 35, 45);

  // Top-right clickable buttons (Log, Shop, Mute, Pause)
  drawButton(uiButtons.log.x, uiButtons.log.y, uiButtons.log.w, uiButtons.log.h, 'Log (L)');
  drawButton(uiButtons.shop.x, uiButtons.shop.y, uiButtons.shop.w, uiButtons.shop.h, 'Shop (S)');
  drawButton(uiButtons.mute.x, uiButtons.mute.y, uiButtons.mute.w, uiButtons.mute.h, sound.muted ? 'Unmute' : 'Mute');
  drawButton(uiButtons.pause.x, uiButtons.pause.y, uiButtons.pause.w, uiButtons.pause.h, state === 'PAUSED' ? 'Resume' : 'Pause');

  // Reeling Minigame HUD (compact bottom strip)
  if (state === 'REELING') {
    renderReelingMinigame();
  }

  // Context hint at bottom
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fillRect(0, 510, 960, 30);
  ctx.fillStyle = '#b2dfdb';
  ctx.font = '13px sans-serif';
  ctx.textAlign = 'center';
  const hintText = messageTimer > 0 ? messageNotice : 'Press L for Ledger, S for Shop, M to Mute, P to Pause, Esc to Close Overlays.';
  ctx.fillText(hintText, 480, 530);
}

function drawButton(x, y, w, h, label) {
  ctx.fillStyle = '#004d40';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = '#26a69a';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x, y, w, h);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, x + w / 2, y + 25);
}

function renderReelingMinigame() {
  // Compact bottom strip: y ≈ 452..505, semi-transparent dark
  ctx.fillStyle = 'rgba(3, 20, 26, 0.88)';
  ctx.fillRect(20, 452, 920, 53);
  ctx.strokeStyle = '#00897b';
  ctx.lineWidth = 2;
  ctx.strokeRect(20, 452, 920, 53);

  const nameStr = currentFish ? currentFish.name : 'Unknown Fish';
  const rarityStr = currentFish ? currentFish.rarity.toUpperCase() : 'RARE';
  const weightStr = fishWeight || 6.4;

  // Text left
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`REELING: ${nameStr} · ${rarityStr} · ~${weightStr} kg`, 35, 483);

  // Catch progress bar and line tension bar stacked thin on the right half
  const bx = 510;
  const bw = 410;

  // Catch progress bar
  ctx.fillStyle = '#263238';
  ctx.fillRect(bx, 458, bw, 10);
  ctx.fillStyle = '#26a69a';
  ctx.fillRect(bx, 458, bw * reelProgress, 10);
  ctx.strokeStyle = '#ffffff';
  ctx.strokeRect(bx, 458, bw, 10);
  ctx.fillStyle = '#ffffff';
  ctx.font = '9px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('CATCH PROGRESS', bx + bw / 2, 466);

  // Line tension bar with green safe zone
  ctx.fillStyle = '#263238';
  ctx.fillRect(bx, 474, bw, 12);
  // Safe zone (0.3 to 0.7)
  ctx.fillStyle = 'rgba(76, 175, 80, 0.45)';
  ctx.fillRect(bx + bw * 0.3, 474, bw * 0.4, 12);
  const tColor = tension > 0.85 ? '#e53935' : (tension > 0.7 ? '#ff9800' : '#4caf50');
  ctx.fillStyle = tColor;
  ctx.fillRect(bx, 474, bw * tension, 12);
  ctx.strokeStyle = '#ffffff';
  ctx.strokeRect(bx, 474, bw, 12);
  ctx.fillStyle = '#ffffff';
  ctx.font = '9px sans-serif';
  ctx.fillText('LINE TENSION (Safe Zone in Green)', bx + bw / 2, 483);
}

function renderShopOverlay() {
  ctx.fillStyle = 'rgba(3, 20, 26, 0.95)';
  ctx.fillRect(200, 80, 560, 390);
  ctx.strokeStyle = '#00897b';
  ctx.lineWidth = 3;
  ctx.strokeRect(200, 80, 560, 390);

  ctx.fillStyle = '#80deea';
  ctx.font = 'bold 24px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('TACKLE SHOP & UPGRADES', 480, 125);

  const items = [
    { name: '1. Sturdy Rod', lvl: upgrades.rod, cost: (upgrades.rod + 1) * 75, desc: 'Increases reeling power & safe-zone efficiency' },
    { name: '2. Strong Line', lvl: upgrades.line, cost: (upgrades.line + 1) * 70, desc: 'Increases line snap tolerance' },
    { name: '3. Master Lure', lvl: upgrades.lure, cost: (upgrades.lure + 1) * 80, desc: 'Attracts rarer species & faster bites' },
    { name: '4. Deluxe Cooler', lvl: upgrades.cooler, cost: (upgrades.cooler + 1) * 90, desc: '+15% coin value per catch & +2 daily casts' }
  ];

  let y = 165;
  for (const item of items) {
    ctx.fillStyle = 'rgba(0, 77, 64, 0.6)';
    ctx.fillRect(230, y, 500, 55);
    ctx.strokeStyle = '#26a69a';
    ctx.strokeRect(230, y, 500, 55);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 15px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`${item.name} (Lvl ${item.lvl}/3)`, 250, y + 23);

    ctx.fillStyle = '#b2dfdb';
    ctx.font = '12px sans-serif';
    ctx.fillText(item.desc, 250, y + 43);

    ctx.fillStyle = '#ffca28';
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'right';
    const costText = item.lvl >= 3 ? 'MAX' : `${item.cost} 🪙`;
    ctx.fillText(costText, 710, y + 33);

    y += 65;
  }

  ctx.fillStyle = '#b2dfdb';
  ctx.font = '13px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Click item or press keys 1-4 to buy. Press Esc or S to close.', 480, 445);
}

function renderLogOverlay() {
  ctx.fillStyle = 'rgba(3, 20, 26, 0.96)';
  ctx.fillRect(150, 60, 660, 430);
  ctx.strokeStyle = '#00897b';
  ctx.lineWidth = 3;
  ctx.strokeRect(150, 60, 660, 430);

  ctx.fillStyle = '#80deea';
  ctx.font = 'bold 24px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`TIDELEDGER SPECIES LOG (${Object.keys(ledger).length} / ${SPECIES.length})`, 480, 105);

  let col1X = 180;
  let col2X = 500;
  let startY = 145;
  let rowH = 48;

  SPECIES.forEach((s, idx) => {
    const isEven = idx % 2 === 0;
    const x = isEven ? col1X : col2X;
    const rIdx = Math.floor(idx / 2);
    const y = startY + rIdx * rowH;

    const entry = ledger[s.id];
    const found = !!entry;

    ctx.fillStyle = 'rgba(0, 50, 60, 0.6)';
    ctx.fillRect(x, y, 290, 42);
    ctx.strokeStyle = found ? (RARITY_COLORS[s.rarity] || '#26a69a') : '#37474f';
    ctx.strokeRect(x, y, 290, 42);

    ctx.fillStyle = found ? (RARITY_COLORS[s.rarity] || '#fff') : '#90a4ae';
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'left';
    const displayName = found ? s.name : '??? (Undiscovered)';
    ctx.fillText(displayName, x + 12, y + 26);

    if (found) {
      ctx.fillStyle = '#ffffff';
      ctx.font = '12px sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(`${entry.count}x | ${entry.maxWeight}kg`, x + 278, y + 26);
    }
  });

  ctx.fillStyle = '#ffca28';
  ctx.font = 'bold 14px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Press L or Esc to close Log', 480, 465);
}

function drawFishIllustration(cx, cy, w, h, fish) {
  if (!fish) return;
  ctx.save();
  ctx.translate(cx, cy);
  // Body
  ctx.fillStyle = fish.color || '#26a69a';
  ctx.beginPath();
  ctx.ellipse(0, 0, w * 0.42, h * 0.32, -0.08, 0, Math.PI * 2);
  ctx.fill();
  // Belly
  ctx.fillStyle = fish.belly || '#e0f2f1';
  ctx.beginPath();
  ctx.ellipse(0, h * 0.12, w * 0.34, h * 0.18, 0, 0, Math.PI);
  ctx.fill();
  // Tail fin
  ctx.fillStyle = fish.fin || '#00897b';
  ctx.beginPath();
  ctx.moveTo(-w * 0.38, 0);
  ctx.lineTo(-w * 0.58, -h * 0.32);
  ctx.lineTo(-w * 0.5, 0);
  ctx.lineTo(-w * 0.58, h * 0.32);
  ctx.closePath();
  ctx.fill();
  // Dorsal fin
  ctx.beginPath();
  ctx.moveTo(-w * 0.1, -h * 0.32);
  ctx.lineTo(w * 0.12, -h * 0.48);
  ctx.lineTo(w * 0.28, -h * 0.26);
  ctx.closePath();
  ctx.fill();
  // Pectoral fin
  ctx.beginPath();
  ctx.moveTo(0, h * 0.14);
  ctx.lineTo(-w * 0.14, h * 0.38);
  ctx.lineTo(w * 0.08, h * 0.28);
  ctx.closePath();
  ctx.fill();
  // Eye
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(w * 0.24, -h * 0.1, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(w * 0.26, -h * 0.1, 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function renderCatchPopup() {
  if (!lastCaught) return;
  // Narrower card so water/pier show at edges (x: 250..710, width 460)
  ctx.fillStyle = 'rgba(3, 20, 26, 0.94)';
  ctx.fillRect(250, 85, 460, 370);
  ctx.strokeStyle = '#26a69a';
  ctx.lineWidth = 3;
  ctx.strokeRect(250, 85, 460, 370);

  ctx.fillStyle = '#80deea';
  ctx.font = 'bold 24px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('FISH CAUGHT!', 480, 122);

  if (lastCaught.isNew) {
    ctx.fillStyle = '#ffca28';
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText('✨ NEW SPECIES DISCOVERED! ✨', 480, 146);
  }

  // Draw caught fish illustration large above the name
  drawFishIllustration(480, 205, 140, 70, lastCaught.fish);

  ctx.fillStyle = RARITY_COLORS[lastCaught.fish.rarity] || '#fff';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText(lastCaught.fish.name, 480, 265);

  ctx.fillStyle = '#ffffff';
  ctx.font = '15px sans-serif';
  ctx.fillText(`Rarity: ${lastCaught.fish.rarity.toUpperCase()}  |  Weight: ${lastCaught.weight} kg`, 480, 295);
  ctx.fillText(`Coin Value: ${lastCaught.earn} 🪙`, 480, 325);

  ctx.fillStyle = '#b2dfdb';
  ctx.font = '13px sans-serif';
  ctx.fillText(`Ledger Progress: ${Object.keys(ledger).length} / ${SPECIES.length} species`, 480, 365);

  ctx.fillStyle = '#ffca28';
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText('Click or Press SPACE to continue', 480, 420);
}

function renderDaySummary() {
  ctx.fillStyle = 'rgba(3, 20, 26, 0.96)';
  ctx.fillRect(180, 70, 600, 400);
  ctx.strokeStyle = '#00897b';
  ctx.lineWidth = 3;
  ctx.strokeRect(180, 70, 600, 400);

  ctx.fillStyle = '#80deea';
  ctx.font = 'bold 26px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`DAY ${day} SUMMARY`, 480, 120);

  ctx.fillStyle = '#ffffff';
  ctx.font = '16px sans-serif';
  ctx.fillText(`Total Coins: ${coins} 🪙`, 480, 170);
  ctx.fillText(`Catches Today: ${catchesToday}`, 480, 205);
  ctx.fillText(`Unique Species in Ledger: ${Object.keys(ledger).length} / ${SPECIES.length}`, 480, 240);

  ctx.fillStyle = '#b2dfdb';
  ctx.font = '14px sans-serif';
  ctx.fillText('Recent Catches Log:', 480, 285);

  let y = 315;
  const entries = Object.values(ledger).slice(-3);
  for (const e of entries) {
    ctx.fillStyle = RARITY_COLORS[e.species.rarity] || '#fff';
    ctx.fillText(`${e.species.name} — ${e.count} caught (Best: ${e.maxWeight} kg)`, 480, y);
    y += 24;
  }

  ctx.fillStyle = '#ffca28';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText('Click or Press ENTER / SPACE for Next Day', 480, 440);
}

function renderVictory() {
  ctx.fillStyle = 'rgba(3, 20, 26, 0.98)';
  ctx.fillRect(140, 50, 680, 440);
  ctx.strokeStyle = '#ff8bcb';
  ctx.lineWidth = 4;
  ctx.strokeRect(140, 50, 680, 440);

  ctx.fillStyle = '#ff8bcb';
  ctx.font = 'bold 34px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('✨ TIDELEDGER MASTER ✨', 480, 115);

  ctx.fillStyle = '#ffffff';
  ctx.font = '18px sans-serif';
  ctx.fillText('You have successfully filled the 12-species Ledger,', 480, 175);
  ctx.fillText('unlocking the secrets of the Aurora Leviathan!', 480, 205);

  ctx.fillStyle = '#80deea';
  ctx.font = '16px sans-serif';
  ctx.fillText(`Final Net Worth: ${coins} 🪙`, 480, 265);
  ctx.fillText(`Total Days Fished: ${day}`, 480, 295);

  ctx.fillStyle = '#ffca28';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText('Click or Press SPACE to Play Again', 480, 415);
}

function renderPauseOverlay() {
  ctx.fillStyle = 'rgba(3, 20, 26, 0.85)';
  ctx.fillRect(280, 160, 400, 220);
  ctx.strokeStyle = '#00897b';
  ctx.lineWidth = 3;
  ctx.strokeRect(280, 160, 400, 220);

  ctx.fillStyle = '#80deea';
  ctx.font = 'bold 28px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('GAME PAUSED', 480, 220);

  ctx.fillStyle = '#ffffff';
  ctx.font = '16px sans-serif';
  ctx.fillText('Press P or Resume button to continue', 480, 280);
  ctx.fillText('Press R to restart current day', 480, 315);
}

// Start animation loop
requestAnimationFrame(loop);
