import './styles.css';
import { GameEngine } from './game/engine';
import { getTodayDateKey, LEVELS } from './game/levels';
import { TOOLS } from './game/tools';
import {
  getToolHandleDef,
  getTruckPaintDef,
  SNOWGLOBES,
  TOOL_CHARMS,
  TOOL_HANDLES,
  TOOL_TRAILS,
  TRUCK_PAINTS,
  TRUCK_TOPPERS,
  VILLAGE_UPGRADES,
} from './game/village';
import type {
  HudSnapshot,
  LevelDef,
  ShiftSummary,
  ToolCharmId,
  ToolHandleId,
  ToolTrailId,
  TruckPaintId,
  TruckTopperId,
  VillageUpgradeId,
} from './game/types';
import type { BonusHudInfo } from './game/bonus/bonusTypes';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const hudTop = document.getElementById('hud-top') as HTMLElement;
const hudBottom = document.getElementById('hud-bottom') as HTMLElement;
const hudLevelName = document.getElementById('hud-level-name') as HTMLElement;
const hudWeatherIcon = document.getElementById('hud-weather-icon') as HTMLElement;
const hudWeatherLabel = document.getElementById('hud-weather-label') as HTMLElement;
const hudRateTag = document.getElementById('hud-rate-tag') as HTMLElement;
const hudIceBadge = document.getElementById('hud-ice-badge') as HTMLElement;
const hudIcePct = document.getElementById('hud-ice-pct') as HTMLElement;
const hudSlowmoBadge = document.getElementById('hud-slowmo-badge') as HTMLElement;
const hudSlowmoSec = document.getElementById('hud-slowmo-sec') as HTMLElement;
const hudSnownadoBadge = document.getElementById('hud-snownado-badge') as HTMLElement;
const hudBroomBadge = document.getElementById('hud-broom-badge') as HTMLElement;
const hudBroomPct = document.getElementById('hud-broom-pct') as HTMLElement;
const hudFeverBadge = document.getElementById('hud-fever-badge') as HTMLElement;
const hudFeverSec = document.getElementById('hud-fever-sec') as HTMLElement;
const hudFeverFill = document.getElementById('hud-fever-fill') as HTMLElement;
const hudShiftPanel = document.getElementById('hud-shift-panel') as HTMLElement;
const hudTimer = document.getElementById('hud-timer') as HTMLElement;
const hudLoadPct = document.getElementById('hud-load-pct') as HTMLElement;
const hudLoadFill = document.getElementById('hud-load-fill') as HTMLElement;
const hudScore = document.getElementById('hud-score') as HTMLElement;
const hudCombo = document.getElementById('hud-combo') as HTMLElement;
const hudHeartsBlock = document.getElementById('hud-hearts-block') as HTMLElement;
const hudHearts = document.getElementById('hud-hearts') as HTMLElement;
const toolDock = document.getElementById('tool-dock') as HTMLElement;
const btnLevels = document.getElementById('btn-levels') as HTMLButtonElement;
const btnVillage = document.getElementById('btn-village') as HTMLButtonElement;
const btnBonusMenu = document.getElementById('btn-bonus-menu') as HTMLButtonElement;
const btnZen = document.getElementById('btn-zen') as HTMLButtonElement;
const btnAudio = document.getElementById('btn-audio') as HTMLButtonElement;
const audioIcon = document.getElementById('audio-icon') as HTMLElement;
const audioLabel = document.getElementById('audio-label') as HTMLElement;
const btnMusic = document.getElementById('btn-music') as HTMLButtonElement;
const btnReset = document.getElementById('btn-reset') as HTMLButtonElement;
const btnCocoaFlare = document.getElementById('btn-cocoa-flare') as HTMLButtonElement;
const flareCountEl = document.getElementById('flare-count') as HTMLElement;
const btnPlowTruck = document.getElementById('btn-plow-truck') as HTMLButtonElement;
const plowChargeFill = document.getElementById('plow-charge-fill') as HTMLElement;
const plowCooldownLabel = document.getElementById('plow-cooldown-label') as HTMLElement;
const toastBanner = document.getElementById('toast-banner') as HTMLElement;
const modalOverlay = document.getElementById('modal-overlay') as HTMLElement;
const modalCard = document.getElementById('modal-card') as HTMLElement;

// Bonus HUD elements
const hudBonus = document.getElementById('hud-bonus') as HTMLElement;
const bonusFooter = document.getElementById('bonus-footer') as HTMLElement;
const bonusPhaseLabel = document.getElementById('bonus-phase-label') as HTMLElement;
const bonusTitleShort = document.getElementById('bonus-title-short') as HTMLElement;
const bonusProgressPct = document.getElementById('bonus-progress-pct') as HTMLElement;
const bonusProgressFill = document.getElementById('bonus-progress-fill') as HTMLElement;
const bonusSpeed = document.getElementById('bonus-speed') as HTMLElement;
const bonusScore = document.getElementById('bonus-score') as HTMLElement;
const bonusHintPill = document.getElementById('bonus-hint-pill') as HTMLElement;
const btnBonusAction = document.getElementById('btn-bonus-action') as HTMLButtonElement;
const bonusDrivePedals = document.getElementById('bonus-drive-pedals') as HTMLElement;
const btnDriveBrake = document.getElementById('btn-drive-brake') as HTMLButtonElement;
const btnDriveGas = document.getElementById('btn-drive-gas') as HTMLButtonElement;
const bonusCompleteCard = document.getElementById('bonus-complete-card') as HTMLElement;
const bonusCompleteTitle = document.getElementById('bonus-complete-title') as HTMLElement;
const bonusCompleteSub = document.getElementById('bonus-complete-sub') as HTMLElement;
const btnBonusExit = document.getElementById('btn-bonus-exit') as HTMLButtonElement;
const btnBonusReplay = document.getElementById('btn-bonus-replay') as HTMLButtonElement;
const btnBonusAgain = document.getElementById('btn-bonus-again') as HTMLButtonElement;
const btnBonusContinue = document.getElementById('btn-bonus-continue') as HTMLButtonElement;

let toastTimeout = 0;
let pedalGasHeld = false;
let pedalBrakeHeld = false;
let globeRafId = 0;

function showToast(msg: string): void {
  toastBanner.textContent = msg;
  toastBanner.classList.remove('hidden');
  window.clearTimeout(toastTimeout);
  toastTimeout = window.setTimeout(() => {
    toastBanner.classList.add('hidden');
  }, 4600);
}

function formatTime(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

// Build illustrated tool dock buttons
const toolButtons = new Map<string, HTMLButtonElement>();
let rcCountBadge: HTMLElement | null = null;
let saltStatusBadge: HTMLElement | null = null;
let thermalStatusBadge: HTMLElement | null = null;
for (const tool of TOOLS) {
  const btn = document.createElement('button');
  btn.className = 'tool-btn';
  btn.title = `${tool.name} (${tool.key}) — ${tool.description}`;
  const extraBadge =
    tool.id === 'rcplow'
      ? '<span class="tool-count" id="rc-plow-count">3</span>'
      : tool.id === 'salt'
        ? '<span class="tool-status" id="salt-status">10s</span>'
        : tool.id === 'thermal'
          ? '<span class="tool-status" id="thermal-status">7s</span>'
          : '';
  btn.innerHTML = `
    ${extraBadge}
    <span class="tool-key">${tool.key}</span>
    <img class="tool-sprite" src="${tool.sprite}" alt="${tool.name}" />
    <span class="tool-name">${tool.name}</span>
  `;
  if (tool.id === 'rcplow') rcCountBadge = btn.querySelector('#rc-plow-count');
  if (tool.id === 'salt') saltStatusBadge = btn.querySelector('#salt-status');
  if (tool.id === 'thermal') thermalStatusBadge = btn.querySelector('#thermal-status');
  btn.addEventListener('click', () => {
    engine.audio.unlockFromGesture();
    engine.selectTool(tool.id);
  });
  toolDock.appendChild(btn);
  toolButtons.set(tool.id, btn);
}

function renderHud(hud: HudSnapshot): void {
  hudLevelName.textContent = hud.levelName;
  hudWeatherIcon.textContent = hud.weatherIcon;
  hudWeatherLabel.textContent = hud.weatherLabel;

  hudRateTag.textContent = hud.fallRateTag;
  hudRateTag.className = `rate-tag ${hud.fallRateTag.toLowerCase()}`;

  if (hud.icePct > 0) {
    hudIceBadge.classList.remove('hidden');
    hudIcePct.textContent = `${hud.icePct}%`;
  } else {
    hudIceBadge.classList.add('hidden');
  }

  if (hud.monsterSlowTimer > 0) {
    hudSlowmoBadge.classList.remove('hidden');
    hudSlowmoSec.textContent = `${Math.ceil(hud.monsterSlowTimer)}s`;
  } else {
    hudSlowmoBadge.classList.add('hidden');
  }

  hudSnownadoBadge.classList.toggle('hidden', !hud.snownadoActive);

  if (hud.broomFinishActive) {
    hudBroomBadge.classList.remove('hidden');
    hudBroomPct.textContent = `${hud.broomFinishPct}%`;
  } else {
    hudBroomBadge.classList.add('hidden');
  }

  if (hud.feverActive) {
    hudFeverBadge.classList.remove('hidden');
    hudFeverSec.textContent = `${Math.ceil(hud.feverTimer)}s`;
  } else {
    hudFeverBadge.classList.add('hidden');
  }
  hudFeverFill.style.width = `${Math.min(100, Math.max(0, hud.feverCharge))}%`;
  hudFeverFill.classList.toggle('active', hud.feverActive);

  hudShiftPanel.style.opacity = hud.zenMode ? '0.45' : '1';
  hudTimer.textContent = hud.zenMode
    ? '∞'
    : hud.broomFinishActive
      ? 'BROOM!'
      : formatTime(hud.timeRemaining);
  hudLoadPct.textContent = `${hud.loadPct}%`;
  hudLoadFill.style.width = `${hud.loadPct}%`;
  hudLoadFill.classList.toggle('warn', hud.loadPct >= 58 && hud.loadPct < 82);
  hudLoadFill.classList.toggle('danger', hud.loadPct >= 82);

  hudScore.textContent = hud.score.toLocaleString();
  if (hud.combo > 1) {
    hudCombo.textContent = `x${hud.combo}`;
    hudCombo.classList.remove('hidden');
  } else {
    hudCombo.classList.add('hidden');
  }

  hudHeartsBlock.classList.toggle('hidden', hud.zenMode);
  hudHearts.textContent = '❤️'.repeat(Math.max(0, hud.hp)) + '🖤'.repeat(Math.max(0, hud.maxHp - hud.hp));

  btnZen.classList.toggle('active', hud.zenMode);

  if (!hud.audioUnlocked) {
    btnAudio.classList.add('needs-unlock');
    audioIcon.textContent = '🔇';
    audioLabel.textContent = 'Enable Sound';
  } else if (hud.audioMuted) {
    btnAudio.classList.remove('needs-unlock');
    audioIcon.textContent = '🔇';
    audioLabel.textContent = 'Muted';
  } else {
    btnAudio.classList.remove('needs-unlock');
    audioIcon.textContent = '🔊';
    audioLabel.textContent = 'Sound';
  }

  btnMusic.classList.toggle('muted', hud.musicMuted || hud.audioMuted);
  btnMusic.title = hud.musicMuted ? 'Music OFF — click to enable Adaptive Winter Music' : 'Adaptive Winter Music ON — click to mute';

  for (const tool of TOOLS) {
    const btn = toolButtons.get(tool.id);
    if (!btn) continue;
    const unlocked = hud.unlockedTools.includes(tool.id);
    btn.classList.toggle('locked', !unlocked);
    btn.classList.toggle('active', hud.activeTool === tool.id);
  }

  if (rcCountBadge) {
    rcCountBadge.textContent = `${hud.rcPlowsRemaining}`;
    rcCountBadge.classList.toggle('empty', hud.rcPlowsRemaining <= 0);
  }

  const saltBtn = toolButtons.get('salt');
  if (saltStatusBadge && saltBtn) {
    const reloading = hud.saltReloadTimer > 0;
    saltStatusBadge.textContent = reloading ? `LOAD ${Math.ceil(hud.saltReloadTimer)}s` : `${Math.ceil(hud.saltSupply)}s`;
    saltStatusBadge.classList.toggle('off', reloading);
    saltBtn.classList.toggle('cooling', reloading);
  }

  const thermalBtn = toolButtons.get('thermal');
  if (thermalStatusBadge && thermalBtn) {
    const off = hud.thermalCooldown > 0;
    thermalStatusBadge.textContent = off ? `OFF ${Math.ceil(hud.thermalCooldown)}s` : `${Math.ceil(hud.thermalFuel)}s`;
    thermalStatusBadge.classList.toggle('off', off);
    thermalBtn.classList.toggle('cooling', off);
  }

  const ready = hud.plowTruckCooldown <= 0.05;
  const pct = ready ? 1 : Math.max(0, 1 - hud.plowTruckCooldown / Math.max(1, hud.plowTruckMaxCooldown));
  btnPlowTruck.classList.toggle('hidden', !hud.plowTruckVisible);
  btnPlowTruck.classList.toggle('ready', ready);
  plowChargeFill.style.width = `${Math.round(pct * 100)}%`;
  plowCooldownLabel.textContent = ready ? 'READY' : `${Math.ceil(hud.plowTruckCooldown)}s`;

  btnCocoaFlare.classList.toggle('hidden', hud.cocoaFlares <= 0);
  flareCountEl.textContent = `${hud.cocoaFlares}`;
  btnVillage.classList.toggle('can-buy', hud.canBuyUpgrade);
}

function renderBonusHud(info: BonusHudInfo | null): void {
  const inBonus = info !== null;
  hudTop.classList.toggle('hidden', inBonus);
  hudBottom.classList.toggle('hidden', inBonus);
  hudBonus.classList.toggle('hidden', !inBonus);
  bonusFooter.classList.toggle('hidden', !inBonus);

  if (!info) return;

  bonusPhaseLabel.textContent = info.phaseLabel;
  bonusTitleShort.textContent = info.title;
  bonusProgressPct.textContent = `${info.progressPct}%`;
  bonusProgressFill.style.width = `${info.progressPct}%`;
  bonusSpeed.textContent = info.speedLabel;
  bonusScore.textContent = info.score.toLocaleString();

  const isIcyDrive = info.phaseLabel.includes('Icy Country Road Drive');
  const isCaveSweep = info.phaseLabel.includes('Sweeping') || info.phaseLabel.includes('Jumping Into Car');
  const isDirectTapBonus =
    info.title.includes('SIEGE') || info.title.includes('AVALANCHE') || info.title.includes('TRAIN');
  bonusDrivePedals.classList.toggle('hidden', !isIcyDrive || info.finished);
  if (!isIcyDrive || info.finished) {
    pedalGasHeld = false;
    pedalBrakeHeld = false;
    btnDriveGas.classList.remove('pressed');
    btnDriveBrake.classList.remove('pressed');
    engine.setDrivePedals(false, false);
  }

  bonusHintPill.textContent = info.hint;
  bonusHintPill.classList.toggle('hidden', info.finished);
  btnBonusAction.classList.toggle('hidden', info.finished || isIcyDrive || isCaveSweep || isDirectTapBonus);
  if (info.phaseLabel.includes('Flight')) {
    btnBonusAction.textContent = '🪽 Shed Wing Snow';
  } else if (info.phaseLabel.includes('Take Skis Off')) {
    btnBonusAction.textContent = '🎿 Take Skis Off!';
  } else if (info.title.includes('ICE-BREAKER')) {
    btnBonusAction.textContent = '🚢 Steam Ram';
  } else if (info.phaseLabel.includes('Chute') || info.phaseLabel.includes('Valley') || info.phaseLabel.includes('Pond')) {
    btnBonusAction.textContent = '🛷 Hop Bump';
  } else {
    btnBonusAction.textContent = '🎿 Jump Turn';
  }

  bonusCompleteCard.classList.toggle('hidden', !info.finished);
  bonusCompleteCard.classList.toggle('failed', Boolean(info.failed));
  if (info.finished) {
    bonusCompleteTitle.textContent = info.finishTitle ?? 'Bonus Complete!';
    bonusCompleteSub.textContent = info.finishSubtitle ?? '';
    btnBonusContinue.textContent = info.nextActionLabel ?? 'Continue →';
  }
}

function closeModal(): void {
  if (globeRafId) {
    cancelAnimationFrame(globeRafId);
    globeRafId = 0;
  }
  modalOverlay.classList.add('hidden');
  engine.paused = false;
}

function startInteractiveSnowglobe(canvasEl: HTMLCanvasElement, globeId: string): void {
  if (globeRafId) cancelAnimationFrame(globeRafId);
  const gCtx = canvasEl.getContext('2d');
  if (!gCtx) return;
  const def = SNOWGLOBES.find((g) => g.id === globeId) ?? SNOWGLOBES[0];

  const flakes = Array.from({ length: 85 }, () => ({
    x: (Math.random() - 0.5) * 160,
    y: (Math.random() - 0.5) * 160,
    vx: (Math.random() - 0.5) * 16,
    vy: 14 + Math.random() * 24,
    r: 1.5 + Math.random() * 2.5,
  }));

  let swirlEnergy = 1.6;
  let dragging = false;
  let lastX = 0;
  let lastY = 0;

  const kick = (dx: number, dy: number) => {
    swirlEnergy = Math.min(4.5, swirlEnergy + Math.hypot(dx, dy) * 0.045);
    for (const f of flakes) {
      f.vx += dx * 2.2 + (Math.random() - 0.5) * 70;
      f.vy += dy * 2.2 - 35 - Math.random() * 65;
    }
  };

  canvasEl.addEventListener('pointerdown', (e) => {
    dragging = true;
    lastX = e.clientX;
    lastY = e.clientY;
    kick((Math.random() - 0.5) * 35, -35);
    engine.audio.playPentatonicStep(4);
  });
  window.addEventListener('pointerup', () => {
    dragging = false;
  });
  canvasEl.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    kick(e.clientX - lastX, e.clientY - lastY);
    lastX = e.clientX;
    lastY = e.clientY;
  });

  const cx = 100;
  const cy = 92;
  const rad = 82;
  let lastT = performance.now();

  const tick = (now: number) => {
    if (!document.body.contains(canvasEl)) {
      globeRafId = 0;
      return;
    }
    const dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;
    swirlEnergy = Math.max(0.25, swirlEnergy - dt * 0.85);

    gCtx.clearRect(0, 0, 200, 200);

    // Pedestal base
    gCtx.fillStyle = '#451a03';
    gCtx.beginPath();
    gCtx.roundRect(42, 162, 116, 26, 8);
    gCtx.fill();
    gCtx.fillStyle = '#d97706';
    gCtx.fillRect(58, 168, 84, 8);

    // Clipped glass sphere interior
    gCtx.save();
    gCtx.beginPath();
    gCtx.arc(cx, cy, rad, 0, Math.PI * 2);
    gCtx.clip();

    const sky = gCtx.createLinearGradient(0, cy - rad, 0, cy + rad);
    sky.addColorStop(0, def.skyTop);
    sky.addColorStop(1, def.skyBot);
    gCtx.fillStyle = sky;
    gCtx.fillRect(0, 0, 200, 200);

    // Miniature cozy snowy hill + glowing cabin silhouette inside the dome
    gCtx.fillStyle = '#e2eef8';
    gCtx.beginPath();
    gCtx.ellipse(cx, cy + 72, 92, 42, 0, 0, Math.PI * 2);
    gCtx.fill();

    // Miniature glowing landmark icon
    gCtx.font = '38px sans-serif';
    gCtx.textAlign = 'center';
    gCtx.textBaseline = 'middle';
    gCtx.fillText(def.icon, cx, cy + 16);

    // Swirl miniature snowflakes inside glass sphere
    for (const f of flakes) {
      f.vx += (Math.sin(now * 0.002 + f.y * 0.05) * 28 * swirlEnergy - f.vx) * dt * 1.4;
      f.vy += (28 - f.vy) * dt * 1.2;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      if (f.y > rad - 10) {
        f.y = -rad + 10;
        f.x = (Math.random() - 0.5) * 140;
      }
      if (Math.hypot(f.x, f.y) > rad - 4) {
        f.vx *= -0.6;
        f.vy *= -0.6;
      }
      gCtx.fillStyle = 'rgba(255,255,255,0.9)';
      gCtx.beginPath();
      gCtx.arc(cx + f.x, cy + f.y, f.r, 0, Math.PI * 2);
      gCtx.fill();
    }
    gCtx.restore();

    // Crisp glossy glass rim & specular reflection arc
    gCtx.strokeStyle = def.accent;
    gCtx.lineWidth = 3;
    gCtx.beginPath();
    gCtx.arc(cx, cy, rad, 0, Math.PI * 2);
    gCtx.stroke();
    gCtx.strokeStyle = 'rgba(255,255,255,0.45)';
    gCtx.lineWidth = 4;
    gCtx.lineCap = 'round';
    gCtx.beginPath();
    gCtx.arc(cx, cy, rad - 8, Math.PI * 1.15, Math.PI * 1.42);
    gCtx.stroke();

    globeRafId = requestAnimationFrame(tick);
  };
  globeRafId = requestAnimationFrame(tick);
}

function syncDockCosmetics(): void {
  const handle = getToolHandleDef(engine.progress.cosmetics.equippedHandle);
  const paint = getTruckPaintDef(engine.progress.cosmetics.equippedTruckPaint);
  for (const tool of TOOLS) {
    const btn = toolButtons.get(tool.id);
    if (!btn) continue;
    const img = btn.querySelector<HTMLImageElement>('.tool-sprite');
    if (img) {
      img.style.filter = handle.cssFilter === 'none' ? '' : handle.cssFilter;
    }
    btn.style.setProperty('--handle-swatch', handle.id === 'classic' ? '' : handle.swatch);
    btn.classList.toggle('custom-handle', handle.id !== 'classic');
  }
  const plowImg = btnPlowTruck.querySelector<HTMLImageElement>('.plow-sprite');
  if (plowImg) {
    plowImg.style.filter = paint.cssFilter === 'none' ? '' : paint.cssFilter;
  }
}

function openVillageModal(tab: 'upgrades' | 'customize' | 'globes' = 'upgrades', selectedGlobeId?: string): void {
  if (globeRafId) {
    cancelAnimationFrame(globeRafId);
    globeRafId = 0;
  }
  engine.paused = true;
  modalOverlay.classList.remove('hidden');

  const bank = Math.round(engine.progress.bankWarmth);
  const ownedGlobes = engine.progress.snowglobes;
  const activeGlobe = selectedGlobeId ?? ownedGlobes[0] ?? SNOWGLOBES[0].id;
  const cos = engine.progress.cosmetics;

  const upgradesHtml = VILLAGE_UPGRADES.map((u) => {
    const owned = engine.hasUpgrade(u.id);
    const canAfford = bank >= u.cost;
    return `
      <div class="upgrade-card ${owned ? 'owned' : ''}">
        <div>
          <div class="level-card-top">
            <span class="level-card-title">${u.icon} ${u.name}</span>
          </div>
          <div class="level-card-desc">${u.summary}</div>
        </div>
        <button class="upgrade-buy-btn ${owned ? 'owned' : ''}" data-upgrade-id="${u.id}" data-cost="${u.cost}" ${
          owned || !canAfford ? 'disabled' : ''
        }>
          ${owned ? '✓ Restored & Active' : `🔥 Restore (${u.cost.toLocaleString()} Warmth)`}
        </button>
      </div>
    `;
  }).join('');

  const handlesHtml = TOOL_HANDLES.map((h) => {
    const owned = cos.ownedHandles.includes(h.id);
    const equipped = cos.equippedHandle === h.id;
    const canAfford = bank >= h.cost;
    return `
      <button class="swatch-card ${equipped ? 'equipped' : ''} ${owned ? 'owned' : ''}" data-handle-id="${h.id}" data-cost="${h.cost}" ${
        !owned && !canAfford ? 'disabled' : ''
      }>
        <span class="swatch-dot" style="background:${h.swatch};"></span>
        <span class="swatch-name">${h.name}</span>
        <span class="swatch-price">${equipped ? '✓ Equipped' : owned ? 'Equip' : `🔥 ${h.cost.toLocaleString()}`}</span>
      </button>
    `;
  }).join('');

  const trailsHtml = TOOL_TRAILS.map((t) => {
    const owned = cos.ownedTrails.includes(t.id);
    const equipped = cos.equippedTrail === t.id;
    const canAfford = bank >= t.cost;
    return `
      <button class="cosmetic-card ${equipped ? 'equipped' : ''} ${owned ? 'owned' : ''}" data-trail-id="${t.id}" data-cost="${t.cost}" ${
        !owned && !canAfford ? 'disabled' : ''
      }>
        <div class="level-card-top">
          <span class="level-card-title">${t.icon} ${t.name}</span>
          <span class="swatch-price">${equipped ? '✓ Equipped' : owned ? 'Equip' : `🔥 ${t.cost.toLocaleString()}`}</span>
        </div>
        <div class="level-card-desc">${t.summary}</div>
      </button>
    `;
  }).join('');

  const charmsHtml = TOOL_CHARMS.map((ch) => {
    const owned = cos.ownedCharms.includes(ch.id);
    const equipped = cos.equippedCharm === ch.id;
    const canAfford = bank >= ch.cost;
    return `
      <button class="cosmetic-card ${equipped ? 'equipped' : ''} ${owned ? 'owned' : ''}" data-charm-id="${ch.id}" data-cost="${ch.cost}" ${
        !owned && !canAfford ? 'disabled' : ''
      }>
        <div class="level-card-top">
          <span class="level-card-title">${ch.icon} ${ch.name}</span>
          <span class="swatch-price">${equipped ? '✓ Equipped' : owned ? 'Equip' : `🔥 ${ch.cost.toLocaleString()}`}</span>
        </div>
        <div class="level-card-desc">${ch.summary}</div>
      </button>
    `;
  }).join('');

  const truckPaintsHtml = TRUCK_PAINTS.map((p) => {
    const owned = cos.ownedTruckPaints.includes(p.id);
    const equipped = cos.equippedTruckPaint === p.id;
    const canAfford = bank >= p.cost;
    return `
      <button class="swatch-card ${equipped ? 'equipped' : ''} ${owned ? 'owned' : ''}" data-truck-paint-id="${p.id}" data-cost="${p.cost}" ${
        !owned && !canAfford ? 'disabled' : ''
      }>
        <span class="swatch-dot" style="background:${p.swatch};"></span>
        <span class="swatch-name">${p.icon} ${p.name}</span>
        <span class="swatch-price">${equipped ? '✓ Equipped' : owned ? 'Equip' : `🔥 ${p.cost.toLocaleString()}`}</span>
      </button>
    `;
  }).join('');

  const truckToppersHtml = TRUCK_TOPPERS.map((tp) => {
    const owned = cos.ownedTruckToppers.includes(tp.id);
    const equipped = cos.equippedTruckTopper === tp.id;
    const canAfford = bank >= tp.cost;
    return `
      <button class="cosmetic-card ${equipped ? 'equipped' : ''} ${owned ? 'owned' : ''}" data-truck-topper-id="${tp.id}" data-cost="${tp.cost}" ${
        !owned && !canAfford ? 'disabled' : ''
      }>
        <div class="level-card-top">
          <span class="level-card-title">${tp.icon} ${tp.name}</span>
          <span class="swatch-price">${equipped ? '✓ Equipped' : owned ? 'Equip' : `🔥 ${tp.cost.toLocaleString()}`}</span>
        </div>
        <div class="level-card-desc">${tp.summary}</div>
      </button>
    `;
  }).join('');

  const customizeHtml = `
    <div class="customize-section">
      <div class="customize-heading">🎨 Colored Tool Handles (Shovels, Brooms & ALL 7 Tools!)</div>
      <div class="swatch-grid">${handlesHtml}</div>
    </div>
    <div class="customize-section">
      <div class="customize-heading">⭐ Floating Tool Magic Trails (Stars, Hearts & Sparkles!)</div>
      <div class="cosmetic-grid">${trailsHtml}</div>
    </div>
    <div class="customize-section">
      <div class="customize-heading">👑 Tool Charms & Toppers</div>
      <div class="cosmetic-grid">${charmsHtml}</div>
    </div>
    <div class="customize-section">
      <div class="customize-heading">🚜 Personalize Your Heavy Plow & Mini RC Trucks!</div>
      <div class="truck-name-row">
        <label class="truck-name-label" for="truck-name-input">🏷️ Custom Truck Nameplate (painted right on your Plow Truck!):</label>
        <div class="truck-name-controls">
          <input id="truck-name-input" class="truck-name-input" type="text" maxlength="14" placeholder="e.g. SNOW KING" value="${cos.truckName.replace(/"/g, '&quot;')}" />
          <button id="btn-save-truck-name" class="btn-secondary" style="height:34px; padding:0 14px;">Save Name</button>
        </div>
      </div>
      <div class="swatch-grid" style="margin-top:10px;">${truckPaintsHtml}</div>
      <div class="cosmetic-grid" style="margin-top:10px;">${truckToppersHtml}</div>
    </div>
  `;

  const globesHtml = SNOWGLOBES.map((g) => {
    const unlocked = ownedGlobes.includes(g.id);
    const selected = g.id === activeGlobe;
    return `
      <button class="globe-card ${selected ? 'selected' : ''} ${unlocked ? '' : 'locked'}" data-globe-id="${g.id}">
        <div class="level-card-top">
          <span class="level-card-title">${unlocked ? g.icon : '🔒'} ${g.name}</span>
          <span class="level-badge">${unlocked ? '✓ Earned' : ''}</span>
        </div>
        <div class="level-card-desc">${g.unlockRule}</div>
      </button>
    `;
  }).join('');

  modalCard.innerHTML = `
    <div class="modal-header">
      <div>
        <div class="modal-title">🏡 Cozy Snowbound Village & Personalize Shop</div>
        <div class="modal-sub">Spend earned Warmth Points on Village Upgrades, Colored Tool Handles, Floating Star Trails, Custom Plow Trucks & Snowglobes!</div>
      </div>
      <div style="display:flex; align-items:center; gap:8px;">
        <span class="bank-pill">🔥 ${bank.toLocaleString()}</span>
        <button id="modal-close" class="icon-btn" title="Close">✕</button>
      </div>
    </div>

    <div class="village-tabs">
      <button id="tab-upgrades" class="village-tab ${tab === 'upgrades' ? 'active' : ''}">🏡 Upgrades (${engine.progress.upgrades.length}/${VILLAGE_UPGRADES.length})</button>
      <button id="tab-customize" class="village-tab ${tab === 'customize' ? 'active' : ''}">🎨 Customize Tools & Trucks</button>
      <button id="tab-globes" class="village-tab ${tab === 'globes' ? 'active' : ''}">🔮 Snowglobes (${ownedGlobes.length}/${SNOWGLOBES.length})</button>
    </div>

    ${
      tab === 'upgrades'
        ? `<div class="upgrade-grid">${upgradesHtml}</div>`
        : tab === 'customize'
          ? customizeHtml
          : `
            <div class="globe-stage">
              <canvas id="snowglobe-canvas" width="200" height="200"></canvas>
              <div class="modal-sub" style="margin-top:0;">Click or drag the Snowglobe to shake it! Select any unlocked globe below:</div>
            </div>
            <div class="snowglobe-grid">${globesHtml}</div>
          `
    }

    <div class="modal-actions">
      <button id="modal-resume" class="btn-secondary">Back to Snowdrift</button>
    </div>
  `;

  modalCard.querySelector('#modal-close')?.addEventListener('click', closeModal);
  modalCard.querySelector('#modal-resume')?.addEventListener('click', closeModal);
  modalCard.querySelector('#tab-upgrades')?.addEventListener('click', () => openVillageModal('upgrades'));
  modalCard.querySelector('#tab-customize')?.addEventListener('click', () => openVillageModal('customize'));
  modalCard.querySelector('#tab-globes')?.addEventListener('click', () => openVillageModal('globes', activeGlobe));

  modalCard.querySelectorAll<HTMLButtonElement>('.upgrade-buy-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.upgradeId as VillageUpgradeId;
      const cost = Number(btn.dataset.cost ?? 0);
      if (engine.buyUpgrade(id, cost)) {
        showToast('🏡 Village Upgrade Restored! Enjoy your permanent new power!');
        openVillageModal('upgrades');
      }
    });
  });

  modalCard.querySelectorAll<HTMLButtonElement>('[data-handle-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.handleId as ToolHandleId;
      const cost = Number(btn.dataset.cost ?? 0);
      const res = engine.buyOrEquipHandle(id, cost);
      if (res !== 'cant_afford') {
        syncDockCosmetics();
        showToast(res === 'bought' ? '🎨 New Tool Handle Color unlocked & equipped across ALL 7 tools!' : '🎨 Tool Handle Color equipped!');
        openVillageModal('customize');
      }
    });
  });

  modalCard.querySelectorAll<HTMLButtonElement>('[data-trail-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.trailId as ToolTrailId;
      const cost = Number(btn.dataset.cost ?? 0);
      const res = engine.buyOrEquipTrail(id, cost);
      if (res !== 'cant_afford') {
        showToast(res === 'bought' ? '⭐ New Magic Tool Trail unlocked & equipped!' : '⭐ Tool Trail equipped!');
        openVillageModal('customize');
      }
    });
  });

  modalCard.querySelectorAll<HTMLButtonElement>('[data-charm-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.charmId as ToolCharmId;
      const cost = Number(btn.dataset.cost ?? 0);
      const res = engine.buyOrEquipCharm(id, cost);
      if (res !== 'cant_afford') {
        showToast(res === 'bought' ? '👑 New Tool Charm unlocked & attached!' : '👑 Tool Charm equipped!');
        openVillageModal('customize');
      }
    });
  });

  modalCard.querySelectorAll<HTMLButtonElement>('[data-truck-paint-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.truckPaintId as TruckPaintId;
      const cost = Number(btn.dataset.cost ?? 0);
      const res = engine.buyOrEquipTruckPaint(id, cost);
      if (res !== 'cant_afford') {
        syncDockCosmetics();
        showToast(res === 'bought' ? '🚜 New Truck Paint Wrap unlocked & equipped on Heavy Plow & RC Plows!' : '🚜 Truck Paint equipped!');
        openVillageModal('customize');
      }
    });
  });

  modalCard.querySelectorAll<HTMLButtonElement>('[data-truck-topper-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.truckTopperId as TruckTopperId;
      const cost = Number(btn.dataset.cost ?? 0);
      const res = engine.buyOrEquipTruckTopper(id, cost);
      if (res !== 'cant_afford') {
        showToast(res === 'bought' ? '🦌 New Truck Topper mounted on your Plow Trucks!' : '🦌 Truck Topper equipped!');
        openVillageModal('customize');
      }
    });
  });

  const saveNameBtn = modalCard.querySelector<HTMLButtonElement>('#btn-save-truck-name');
  const nameInput = modalCard.querySelector<HTMLInputElement>('#truck-name-input');
  saveNameBtn?.addEventListener('click', () => {
    if (!nameInput) return;
    engine.setTruckName(nameInput.value);
    showToast(
      engine.progress.cosmetics.truckName
        ? `🏷️ Truck Nameplate painted: "${engine.progress.cosmetics.truckName}"!`
        : '🏷️ Truck Nameplate cleared.'
    );
  });

  modalCard.querySelectorAll<HTMLButtonElement>('.globe-card').forEach((btn) => {
    btn.addEventListener('click', () => {
      const gid = btn.dataset.globeId;
      if (gid && ownedGlobes.includes(gid)) {
        openVillageModal('globes', gid);
      }
    });
  });

  if (tab === 'globes') {
    const gc = modalCard.querySelector<HTMLCanvasElement>('#snowglobe-canvas');
    if (gc) startInteractiveSnowglobe(gc, activeGlobe);
  }
}

function openLevelSelect(): void {
  engine.paused = true;
  modalOverlay.classList.remove('hidden');

  const renderLevelCard = (lvl: LevelDef, idx: number) => {
    const done = engine.progress.completedLevels.includes(lvl.id);
    const best = engine.progress.bestScores[lvl.id];
    const stars = engine.progress.bestStars[lvl.id] ?? (done ? 1 : 0);
    const hasSecret = engine.progress.secretsFound.includes(lvl.id);
    const isCurrent = idx === engine.levelIndex && !engine.activeBonus;
    const starText = '★'.repeat(stars) + '☆'.repeat(Math.max(0, 3 - stars));
    const tagClass = lvl.town === 2 ? 'act-town2' : `act-${lvl.act}`;
    const tagLabel = lvl.town === 2 ? `TOWN 2 • ${lvl.actName}` : `ACT ${lvl.act} • ${lvl.actName}`;
    return `
      <button class="level-card ${isCurrent ? 'current' : ''} ${lvl.town === 2 ? 'town2-card' : ''}" data-level-idx="${idx}">
        <span class="act-tag ${tagClass}">${tagLabel}</span>
        <div class="level-card-top">
          <span class="level-card-title">${lvl.id}. ${lvl.name}</span>
          <span class="level-stars">${done ? starText : ''}${hasSecret ? ' 🔑' : ''}</span>
        </div>
        <div class="level-card-desc">${lvl.subtitle}${best ? ` • Best: ${Math.round(best).toLocaleString()}` : ''}</div>
      </button>
    `;
  };

  const town2CardsHtml = LEVELS.map((lvl, idx) => ({ lvl, idx }))
    .filter((x) => x.lvl.town === 2)
    .map((x) => renderLevelCard(x.lvl, x.idx))
    .join('');

  const town1CardsHtml = LEVELS.map((lvl, idx) => ({ lvl, idx }))
    .filter((x) => x.lvl.town !== 2)
    .map((x) => renderLevelCard(x.lvl, x.idx))
    .join('');

  const todayKey = getTodayDateKey();
  const dailyBest = engine.progress.dailyBestScores[todayKey] ?? 0;

  modalCard.innerHTML = `
    <div class="modal-header">
      <div>
        <div class="modal-title">❄ Two Towns (20 Levels), Daily Blizzard & 7 Winter Side Games</div>
        <div class="modal-sub">Explore <strong>Town 2: Piney Creek Country</strong> (Pond, Cabin Hideout & Deep Velvet Purple Snow!) or play all 16 levels of <strong>Town 1: Alpine Village</strong>!</div>
      </div>
      <button id="modal-close" class="icon-btn" title="Close">✕</button>
    </div>

    <div class="bonus-section-label town2-label">🏡 NEW TOWN 2 — Piney Creek Country (Pond, Cabin Hideout & Purple Snow!)</div>
    <div class="level-grid">${town2CardsHtml}</div>

    <button class="daily-card" id="launch-daily" style="margin-top:14px;">
      <div class="level-card-top">
        <span class="level-card-title">📅 Daily Blizzard Challenge (${todayKey})</span>
        <span class="level-badge">${dailyBest > 0 ? `Best: ${dailyBest.toLocaleString()}` : '2x Village Warmth!'}</span>
      </div>
      <div class="level-card-desc">60-second shared daily weather seed • All 7 tools unlocked • Double Village Bank Warmth!</div>
    </button>

    <div class="bonus-section-label">Winter Side-Game Arcade (7 Games)</div>
    <div class="bonus-grid">
      <button class="bonus-card" id="launch-bobsled">
        <div class="level-card-top"><span class="level-card-title">🛷 Bobsled Run</span></div>
        <div class="level-card-desc">1st-person icy luge chute → pines & boulders → campfire with friends!</div>
      </button>
      <button class="bonus-card" id="launch-cave">
        <div class="level-card-top"><span class="level-card-title">🕳️ Secret Cave Drive</span></div>
        <div class="level-card-desc">Sweep winding road → jump in car & drive icy curves/hills to the cabin!</div>
      </button>
      <button class="bonus-card" id="launch-avalanche">
        <div class="level-card-top"><span class="level-card-title">🧨 Avalanche Blaster</span></div>
        <div class="level-card-desc">Toss dynamite onto alpine cornices for roaring chain-reaction avalanches!</div>
      </button>
      <button class="bonus-card" id="launch-train">
        <div class="level-card-top"><span class="level-card-title">🚂 Blizzard Express</span></div>
        <div class="level-card-desc">Race a speeding steam train — blast rail drifts, icicles & flip switches!</div>
      </button>
      <button class="bonus-card" id="launch-siege">
        <div class="level-card-top"><span class="level-card-title">🏰 Snowball Fort Siege</span></div>
        <div class="level-card-desc">3-lane Castle Crush-style snowball, giant boulder & ice-wall defense!</div>
      </button>
      <button class="bonus-card" id="launch-icebreaker">
        <div class="level-card-top"><span class="level-card-title">🚢 Harbor Ice-Breaker</span></div>
        <div class="level-card-desc">Drive an Arctic tugboat smashing cyan ice floes to rescue 5 sailboats!</div>
      </button>
      <button class="bonus-card" id="launch-finale">
        <div class="level-card-top"><span class="level-card-title">✈️ Plane & Ski Lodge</span></div>
        <div class="level-card-desc">Bush-plane blizzard landing → ski vertical wall & bowl → hot cocoa!</div>
      </button>
    </div>

    <div class="bonus-section-label">🏔️ TOWN 1 — Alpine Village Campaign (Levels 1–16 • 4 Acts)</div>
    <div class="level-grid">${town1CardsHtml}</div>
    <div class="modal-actions">
      <button id="modal-resume" class="btn-secondary">Resume</button>
    </div>
  `;

  modalCard.querySelector('#modal-close')?.addEventListener('click', closeModal);
  modalCard.querySelector('#modal-resume')?.addEventListener('click', closeModal);
  modalCard.querySelector('#launch-daily')?.addEventListener('click', () => {
    modalOverlay.classList.add('hidden');
    engine.startDailyBlizzard();
  });
  modalCard.querySelector('#launch-bobsled')?.addEventListener('click', () => {
    modalOverlay.classList.add('hidden');
    engine.startBonus('bobsled');
  });
  modalCard.querySelector('#launch-cave')?.addEventListener('click', () => {
    modalOverlay.classList.add('hidden');
    engine.startBonus('cave');
  });
  modalCard.querySelector('#launch-avalanche')?.addEventListener('click', () => {
    modalOverlay.classList.add('hidden');
    engine.startBonus('avalanche');
  });
  modalCard.querySelector('#launch-train')?.addEventListener('click', () => {
    modalOverlay.classList.add('hidden');
    engine.startBonus('train');
  });
  modalCard.querySelector('#launch-siege')?.addEventListener('click', () => {
    modalOverlay.classList.add('hidden');
    engine.startBonus('siege');
  });
  modalCard.querySelector('#launch-icebreaker')?.addEventListener('click', () => {
    modalOverlay.classList.add('hidden');
    engine.startBonus('icebreaker');
  });
  modalCard.querySelector('#launch-finale')?.addEventListener('click', () => {
    modalOverlay.classList.add('hidden');
    engine.startBonus('finale');
  });
  modalCard.querySelectorAll<HTMLButtonElement>('.level-card').forEach((card) => {
    card.addEventListener('click', () => {
      const idx = Number(card.dataset.levelIdx ?? 0);
      modalOverlay.classList.add('hidden');
      engine.loadLevel(idx, true);
    });
  });
}

let bonusAdvanceNextIdx: number | null = null;

function openShiftEndModal(
  won: boolean,
  level: LevelDef,
  score: number,
  failReason?: string,
  summary?: ShiftSummary
): void {
  modalOverlay.classList.remove('hidden');
  const isDaily = level.id === 99;
  const hasNext = !isDaily && engine.levelIndex < LEVELS.length - 1;
  const isAct1End = won && level.id === 4;
  const isHarborStage = won && level.id === 7;
  const isAct2End = won && level.id === 8;
  const isSiegeStage = won && level.id === 10;
  const isAct3End = won && level.id === 12;
  const isFinale = won && level.id === 16;

  // Zeigarnik "So Close!" framing on failure so immediate replay feels irresistible
  const secLeft = Math.max(1, Math.ceil(engine.getTimeRemaining()));
  const pctSurvived = Math.max(
    1,
    Math.min(99, Math.round(((level.durationSec - secLeft) / Math.max(1, level.durationSec)) * 100))
  );
  const soCloseHtml = !won
    ? `<div class="so-close-chip">${
        secLeft <= 18
          ? `🔥 SO CLOSE — only ${secLeft}s left until shift clear! (${score.toLocaleString()} Warmth)`
          : `⚡ You conquered ${pctSurvived}% of ${level.name} (${score.toLocaleString()} Warmth) — tip: Salt + Heater triggers a Steam Blast!`
      }</div>`
    : '';

  const starsHtml =
    won && summary
      ? `
      <div class="star-showcase">
        <span class="${summary.star1 ? 'star-on' : 'star-off'}">★</span>
        <span class="${summary.star2 ? 'star-on' : 'star-off'}">★</span>
        <span class="${summary.star3 ? 'star-on' : 'star-off'}">★</span>
        <span style="font-size:15px; letter-spacing:0; color:${summary.secretFound ? '#fef08a' : '#64748b'};">
          ${summary.secretFound ? '🔑 Secret Found!' : '🔒 Secret Hidden'}
        </span>
      </div>
      <div class="mastery-list">
        <div class="mastery-item done">✓ ★ Shift Cleared (Act ${level.act}: ${level.actName})</div>
        <div class="mastery-item ${summary.star2 ? 'done' : ''}">${summary.star2 ? '✓' : '○'} ★★ Keep Peak Snow Load under 65% (yours: ${summary.peakLoadPct}%)</div>
        <div class="mastery-item ${summary.star3 ? 'done' : ''}">${summary.star3 ? '✓' : '○'} ★★★ Zero monster hits & trigger a Snap, Fever, or Steam Blast (${summary.damageTaken} hits, ${summary.combosTriggered} combos)</div>
        <div class="mastery-item ${summary.secretFound ? 'secret-done' : ''}">${summary.secretFound ? '🔑 Secret Unlocked!' : `🔍 Secret Hint: ${summary.secretLabel}`}</div>
      </div>`
      : '';

  modalCard.innerHTML = `
    <div class="modal-header">
      <div>
        <div class="modal-title">${
          isDaily && won
            ? '📅 Daily Blizzard Conquered!'
            : isFinale
              ? '🌅 Dawn Breaks — All 16 Levels Cleared!'
              : isAct1End
                ? '🛷 Act I Complete — Bobsled Bonus!'
                : isHarborStage
                  ? '🚢 Ice Harbor Cleared — Harbor Ice-Breaker!'
                  : isAct2End
                    ? '🧨 Act II Complete — Avalanche Blaster!'
                    : isSiegeStage
                      ? '🏰 Slopes Cleared — Snowball Fort Siege!'
                      : isAct3End
                        ? '🚂 Act III Complete — Blizzard Express!'
                        : won
                          ? '✨ Shift Cleared!'
                      : failReason
                        ? failReason.includes('Snownado')
                          ? '🌪️ Swept Away by Snownado!'
                          : '☠️ Defeated by Frost Monsters!'
                        : '❄️ Snowed In!'
        }</div>
        <div class="modal-sub">
          ${
            isDaily && won
              ? `You crushed today's Daily Blizzard with <strong>${score.toLocaleString()}</strong> Warmth — earning <strong>DOUBLE Village Bank Warmth</strong>!`
              : isFinale
                ? `You survived the Whiteout Dawn Finale with <strong>${score.toLocaleString()}</strong> Warmth! Board the bush plane for the grand flight, alpine ski descent & hot cocoa!`
                : isAct1End
                  ? `Act I conquered with <strong>${score.toLocaleString()}</strong> Warmth! Jump into the <strong>Bobsled Chute & Campfire</strong> run!`
                  : isHarborStage
                    ? `Ice Harbor Pier cleared with <strong>${score.toLocaleString()}</strong> Warmth! Command the tugboat in <strong>Frozen Harbor Ice-Breaker</strong>!`
                    : isAct2End
                      ? `Act II conquered with <strong>${score.toLocaleString()}</strong> Warmth! Grab the detonator for <strong>Dynamite Avalanche Blaster</strong>!`
                      : isSiegeStage
                        ? `Timber Chalet Slopes cleared with <strong>${score.toLocaleString()}</strong> Warmth! Man the snowball launchers in <strong>Snowball Fort Siege</strong>!`
                        : isAct3End
                          ? `Act III conquered with <strong>${score.toLocaleString()}</strong> Warmth! All aboard the speeding <strong>Blizzard Train Express</strong>!`
                      : won
                        ? `You kept <strong>${level.name}</strong> clear through the storm with <strong>${score.toLocaleString()}</strong> Warmth Points.`
                        : failReason
                          ? failReason
                          : `The snowdrifts overwhelmed <strong>${level.name}</strong>. Use Salt + Heater for explosive Steam Blasts, Ice Pick (4) to shatter ice, and Cocoa Flares (F) for warmth!`
          }
        </div>
        ${soCloseHtml}
        ${starsHtml}
      </div>
    </div>
    <div class="modal-actions">
      <button id="end-levels" class="btn-secondary">All Levels</button>
      <button id="end-retry" class="${won ? 'btn-secondary' : 'btn-primary'}">${won ? 'Replay' : '⚡ Instant Retry'}</button>
      ${
        isAct1End
          ? '<button id="end-next" class="btn-secondary">Skip to Act II</button><button id="end-bonus-bobsled" class="btn-primary">🛷 Play Bobsled Bonus!</button>'
          : isHarborStage
            ? '<button id="end-next" class="btn-secondary">Next Shift →</button><button id="end-bonus-icebreaker" class="btn-primary">🚢 Play Harbor Ice-Breaker!</button>'
            : isAct2End
              ? '<button id="end-next" class="btn-secondary">Skip to Act III</button><button id="end-bonus-avalanche" class="btn-primary">🧨 Play Avalanche Blaster!</button>'
              : isSiegeStage
                ? '<button id="end-next" class="btn-secondary">Next Shift →</button><button id="end-bonus-siege" class="btn-primary">🏰 Play Snowball Fort Siege!</button>'
                : isAct3End
                  ? '<button id="end-next" class="btn-secondary">Skip to Act IV</button><button id="end-bonus-train" class="btn-primary">🚂 Play Blizzard Express!</button>'
                  : isFinale
                    ? '<button id="end-next" class="btn-secondary">🏡 Enter Town 2: Country!</button><button id="end-bonus-finale" class="btn-primary">✈️ Play Plane & Ski Finale!</button>'
                    : won && hasNext
                      ? '<button id="end-next" class="btn-primary">Next Shift →</button>'
                      : ''
      }
    </div>
  `;

  modalCard.querySelector('#end-levels')?.addEventListener('click', openLevelSelect);
  modalCard.querySelector('#end-retry')?.addEventListener('click', () => {
    modalOverlay.classList.add('hidden');
    if (isDaily) engine.startDailyBlizzard();
    else engine.loadLevel(engine.levelIndex, false);
  });
  modalCard.querySelector('#end-next')?.addEventListener('click', () => {
    modalOverlay.classList.add('hidden');
    engine.loadLevel(engine.levelIndex + 1, true);
  });
  modalCard.querySelector('#end-bonus-bobsled')?.addEventListener('click', () => {
    modalOverlay.classList.add('hidden');
    bonusAdvanceNextIdx = 4;
    engine.startBonus('bobsled');
  });
  modalCard.querySelector('#end-bonus-icebreaker')?.addEventListener('click', () => {
    modalOverlay.classList.add('hidden');
    bonusAdvanceNextIdx = 7;
    engine.startBonus('icebreaker');
  });
  modalCard.querySelector('#end-bonus-avalanche')?.addEventListener('click', () => {
    modalOverlay.classList.add('hidden');
    bonusAdvanceNextIdx = 8;
    engine.startBonus('avalanche');
  });
  modalCard.querySelector('#end-bonus-siege')?.addEventListener('click', () => {
    modalOverlay.classList.add('hidden');
    bonusAdvanceNextIdx = 10;
    engine.startBonus('siege');
  });
  modalCard.querySelector('#end-bonus-train')?.addEventListener('click', () => {
    modalOverlay.classList.add('hidden');
    bonusAdvanceNextIdx = 12;
    engine.startBonus('train');
  });
  modalCard.querySelector('#end-bonus-finale')?.addEventListener('click', () => {
    modalOverlay.classList.add('hidden');
    bonusAdvanceNextIdx = 0;
    engine.startBonus('finale');
  });
}

const engine = new GameEngine(canvas, {
  onHudUpdate: renderHud,
  onBonusHudUpdate: renderBonusHud,
  onToast: showToast,
  onShiftEnd: openShiftEndModal,
});

btnLevels.addEventListener('click', () => {
  engine.audio.unlockFromGesture();
  openLevelSelect();
});

btnVillage.addEventListener('click', () => {
  engine.audio.unlockFromGesture();
  openVillageModal('upgrades');
});

btnCocoaFlare.addEventListener('click', () => {
  engine.audio.unlockFromGesture();
  engine.deployCocoaFlare();
});

btnBonusMenu.addEventListener('click', () => {
  engine.audio.unlockFromGesture();
  openLevelSelect();
});

btnBonusExit.addEventListener('click', () => {
  engine.audio.unlockFromGesture();
  engine.exitBonus();
});

btnBonusReplay.addEventListener('click', () => {
  engine.audio.unlockFromGesture();
  engine.resetActiveBonus();
});

btnBonusAction.addEventListener('click', () => {
  engine.audio.unlockFromGesture();
  engine.activeBonus?.onActionClick(
    engine.world.width * 0.5,
    engine.world.height * 0.5,
    engine.world.width,
    engine.world.height
  );
});

btnBonusAgain.addEventListener('click', () => {
  engine.audio.unlockFromGesture();
  engine.resetActiveBonus();
});

function syncPedals(): void {
  btnDriveGas.classList.toggle('pressed', pedalGasHeld);
  btnDriveBrake.classList.toggle('pressed', pedalBrakeHeld);
  engine.setDrivePedals(pedalGasHeld, pedalBrakeHeld);
}

btnDriveGas.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  e.stopPropagation();
  engine.audio.unlockFromGesture();
  pedalGasHeld = true;
  syncPedals();
});
const releaseGas = () => {
  if (!pedalGasHeld) return;
  pedalGasHeld = false;
  syncPedals();
};
btnDriveGas.addEventListener('pointerup', releaseGas);
btnDriveGas.addEventListener('pointercancel', releaseGas);
btnDriveGas.addEventListener('pointerleave', releaseGas);

btnDriveBrake.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  e.stopPropagation();
  engine.audio.unlockFromGesture();
  pedalBrakeHeld = true;
  syncPedals();
});
const releaseBrake = () => {
  if (!pedalBrakeHeld) return;
  pedalBrakeHeld = false;
  syncPedals();
};
btnDriveBrake.addEventListener('pointerup', releaseBrake);
btnDriveBrake.addEventListener('pointercancel', releaseBrake);
btnDriveBrake.addEventListener('pointerleave', releaseBrake);

btnBonusContinue.addEventListener('click', () => {
  engine.audio.unlockFromGesture();
  const bonusId = engine.activeBonus?.id;
  const nextIdx = bonusAdvanceNextIdx;
  bonusAdvanceNextIdx = null;
  if (nextIdx !== null) {
    engine.exitBonus(nextIdx);
  } else if (bonusId === 'bobsled') {
    engine.exitBonus(4); // Continue to Act II (Level 5)!
  } else if (bonusId === 'avalanche') {
    engine.exitBonus(8); // Continue to Act III (Level 9)!
  } else if (bonusId === 'train') {
    engine.exitBonus(12); // Continue to Act IV (Level 13)!
  } else if (bonusId === 'finale') {
    engine.exitBonus(0);
  } else {
    engine.exitBonus(); // Return directly to your Snowdrift level!
  }
});

btnZen.addEventListener('click', () => {
  engine.audio.unlockFromGesture();
  engine.setZenMode(!engine.zenMode);
});

btnAudio.addEventListener('click', () => {
  if (btnAudio.classList.contains('needs-unlock') || !engine.audio.unlocked) {
    engine.audio.unlockFromGesture();
    engine.audio.setMuted(false);
    btnAudio.classList.remove('needs-unlock');
    audioIcon.textContent = '🔊';
    audioLabel.textContent = 'Sound';
    engine.audio.playChime(1.0);
  } else {
    engine.audio.setMuted(!engine.audio.muted);
    audioIcon.textContent = engine.audio.muted ? '🔇' : '🔊';
    audioLabel.textContent = engine.audio.muted ? 'Muted' : 'Sound';
    if (!engine.audio.muted) engine.audio.playChime(1.0);
  }
});

btnMusic.addEventListener('click', () => {
  engine.audio.unlockFromGesture();
  engine.audio.setMusicMuted(!engine.audio.musicMuted);
  btnMusic.classList.toggle('muted', engine.audio.musicMuted || engine.audio.muted);
  showToast(engine.audio.musicMuted ? '🎵 Adaptive Winter Music muted (snow Foley still active)' : '🎵 Adaptive Winter Music ON!');
});

btnReset.addEventListener('click', () => {
  engine.audio.unlockFromGesture();
  engine.loadLevel(engine.levelIndex, false);
});

btnPlowTruck.addEventListener('click', () => {
  engine.audio.unlockFromGesture();
  engine.summonPlowTruck();
});

window.addEventListener('keydown', (e) => {
  const target = e.target as HTMLElement | null;
  if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
  if (e.key.toLowerCase() === 'm') {
    engine.audio.unlockFromGesture();
    engine.audio.setMuted(!engine.audio.muted);
  } else if (e.key === 'Escape' && !modalOverlay.classList.contains('hidden')) {
    closeModal();
  } else if (e.key === 'Enter' && engine.ended && !modalOverlay.classList.contains('hidden')) {
    modalOverlay.classList.add('hidden');
    engine.loadLevel(engine.levelIndex, false);
  }
});

modalOverlay.addEventListener('click', (e) => {
  if (e.target === modalOverlay && !engine.ended) {
    closeModal();
  }
});

syncDockCosmetics();
engine.start();
showToast('Sweep across the drift — click anywhere to activate crisp snow & blizzard audio!');
