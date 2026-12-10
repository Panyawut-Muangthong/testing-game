/**
 * Main Game Engine, Rendering, Shop, and Input Handling
 * for Zombie Home Defense
 */

const canvas = document.getElementById('gameCanvas');
const ctx = canvas ? canvas.getContext('2d') : null;

const SHOP_COSTS = {
  repair: () => 40 + (state.day - 1) * 10,
  fence: () => 80 + (state.fenceLevel - 1) * 60,
  wall: () => 100 + (state.wallLevel - 1) * 75,
  dmg: () => 90 + (state.dmgLevel - 1) * 70,
  mag: () => 75 + (state.magLevel - 1) * 60,
  turret: () => 180 + state.turretLevel * 140,
};

let bannerTimeout = null;

function $(id) {
  return document.getElementById(id);
}

function setText(id, text) {
  const el = $(id);
  if (el) el.textContent = String(text);
}

function resizeCanvas() {
  if (!canvas) return;
  const wrapper = $('canvas-wrapper') || canvas.parentElement;
  if (!wrapper) return;
  const rect = wrapper.getBoundingClientRect();
  const w = Math.max(320, Math.floor(rect.width));
  const h = Math.max(240, Math.floor(rect.height));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
}

function getHouseRect() {
  const w = canvas ? canvas.width : 800;
  const h = canvas ? canvas.height : 500;
  const houseW = Math.min(115, Math.max(78, w * 0.14));
  const houseH = Math.min(240, Math.max(150, h * 0.44));
  return {
    x: 14,
    y: (h - houseH) / 2,
    w: houseW,
    h: houseH,
  };
}

function getFenceRect() {
  const house = getHouseRect();
  const h = canvas ? canvas.height : 500;
  const fenceX = house.x + house.w + Math.max(34, (canvas ? canvas.width : 800) * 0.055);
  const fenceH = Math.min(h - 32, house.h + 110);
  return {
    x: fenceX,
    y: (h - fenceH) / 2,
    w: 16,
    h: fenceH,
  };
}

function getPlayerPos() {
  const house = getHouseRect();
  return {
    x: house.x + house.w + 8,
    y: house.y + house.h / 2,
  };
}

function getTurretPos() {
  const house = getHouseRect();
  return {
    x: house.x + house.w + 6,
    y: house.y + 24,
  };
}

function updateHUD() {
  setText('hud-day', state.day);
  setText('hud-hp', Math.max(0, Math.ceil(state.hp)));
  setText('hud-max-hp', state.maxHp);

  const hpBar = $('hud-hp-bar');
  if (hpBar) {
    const pct = Math.max(0, Math.min(100, (state.hp / Math.max(1, state.maxHp)) * 100));
    hpBar.style.width = `${pct}%`;
  }

  const fencePct = Math.max(0, Math.min(100, (state.fenceHp / Math.max(1, state.fenceMaxHp)) * 100));
  setText('hud-fence-text', `${Math.max(0, Math.ceil(state.fenceHp))}/${state.fenceMaxHp}`);
  const fenceBar = $('hud-fence-bar');
  if (fenceBar) {
    fenceBar.style.width = `${fencePct}%`;
  }

  const remaining = Math.max(0, state.zombiesToSpawn + state.zombies.length);
  setText('hud-zombies', remaining);

  const stats = getActiveWeaponStats();
  if (state.isReloading) {
    setText('hud-ammo', 'รีโหลด...');
  } else {
    setText('hud-ammo', `${state.ammo}/${state.maxAmmo}`);
  }
  setText('hud-weapon-name', `${stats.icon} ${stats.name.split(' ')[0]}`);
  setText('hud-money', state.money);

  const autoShootTargets = [
    { id: 'btn-auto-shoot', suffix: ' [F]' },
    { id: 'btn-auto-shoot-hud', suffix: '' },
    { id: 'btn-auto-shoot-start', suffix: '' },
  ];
  autoShootTargets.forEach(({ id, suffix }) => {
    const btn = $(id);
    if (!btn) return;
    btn.setAttribute('aria-pressed', state.autoShoot ? 'true' : 'false');
    if (state.autoShoot) {
      btn.classList.add('ring-2', 'ring-amber-400', 'bg-amber-600', 'text-white');
      btn.classList.remove('bg-slate-800', 'text-slate-200');
      btn.textContent = `⚡ ยิงอัตโนมัติ: เปิด${suffix}`;
    } else {
      btn.classList.remove('ring-2', 'ring-amber-400', 'bg-amber-600', 'text-white');
      btn.classList.add('bg-slate-800', 'text-slate-200');
      btn.textContent = `⚡ ยิงอัตโนมัติ: ปิด${suffix}`;
    }
  });
}

function showBanner(text) {
  const banner = $('day-banner');
  if (!banner) return;
  banner.textContent = text;
  banner.classList.remove('hidden', 'opacity-0');
  banner.classList.add('opacity-100');

  if (bannerTimeout) clearTimeout(bannerTimeout);
  bannerTimeout = setTimeout(() => {
    banner.classList.add('opacity-0');
    setTimeout(() => {
      banner.classList.add('hidden');
    }, 300);
  }, 2400);
}

function createParticles(x, y, color, count = 8) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 40 + Math.random() * 140;
    state.particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 0.35 + Math.random() * 0.35,
      maxLife: 0.7,
      size: 2 + Math.random() * 3.5,
      color,
    });
  }
}

function addFloatingText(x, y, text, color = '#ffffff') {
  state.floatingTexts.push({
    x,
    y,
    text,
    color,
    life: 0.9,
    maxLife: 0.9,
  });
}

function pickZombieType(dayNum) {
  const roll = Math.random();
  if (dayNum >= 5 && dayNum % 5 === 0 && state.zombiesSpawned === state.zombiesTotal - 1) {
    return 'boss';
  }
  if (dayNum >= 4 && roll < 0.16) return 'tank';
  if (dayNum >= 2 && roll < 0.42) return 'fast';
  return 'normal';
}

function spawnZombie() {
  if (!canvas) return;
  const typeId = pickZombieType(state.day);
  const def = ZOMBIE_TYPES[typeId] || ZOMBIE_TYPES.normal;
  const diff = DIFFICULTY_SETTINGS[state.difficulty] || DIFFICULTY_SETTINGS.normal;

  const dayScale = 1 + (state.day - 1) * 0.14;
  const maxHp = Math.round(def.hp * dayScale * diff.hpMult);
  const speed = def.speed * (1 + Math.min(0.45, (state.day - 1) * 0.03)) * diff.speedMult;
  const reward = Math.round(def.reward * diff.rewardMult);

  const margin = def.radius + 16;
  const spawnY = margin + Math.random() * Math.max(40, canvas.height - margin * 2);

  const z = {
    id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    type: typeId,
    name: def.name,
    x: canvas.width + def.radius + 10,
    y: spawnY,
    hp: maxHp,
    maxHp,
    speed,
    damage: Math.round(def.damage * diff.hpMult),
    attackRate: def.attackRate,
    attackTimer: 0,
    reward,
    radius: def.radius,
    color: def.color,
    headColor: def.headColor,
    hitFlash: 0,
    wobblePhase: Math.random() * Math.PI * 2,
  };
  state.zombies.push(z);

  if (typeId === 'boss') {
    if (typeof AudioSys !== 'undefined' && typeof AudioSys.playBossAlert === 'function') {
      AudioSys.playBossAlert();
    }
    if (typeof AccessibilitySys !== 'undefined') {
      AccessibilitySys.speak('ระวัง! บอสซอมบีปรากฏตัวแล้ว!', true);
    }
  } else if (
    (typeId === 'tank' || Math.random() < 0.45) &&
    typeof AudioSys !== 'undefined' &&
    typeof AudioSys.playZombieGroan3D === 'function'
  ) {
    AudioSys.playZombieGroan3D(z);
  }
}

const MODAL_ORDER = ['howto-modal', 'gameover-modal', 'pause-modal', 'upgrade-modal', 'start-modal'];
let _lastActiveModalId = null;
let _lastFocusedBeforeModal = null;

function getTopVisibleModal() {
  for (const id of MODAL_ORDER) {
    const el = $(id);
    if (el && !el.classList.contains('hidden')) {
      return el;
    }
  }
  return null;
}

function getFocusableInModal(modal) {
  if (!modal) return [];
  const selector = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
  return Array.from(modal.querySelectorAll(selector)).filter((el) => {
    const hiddenParent = el.closest('.hidden');
    return !hiddenParent || hiddenParent === modal;
  });
}

function syncModalAccessibility() {
  const topModal = getTopVisibleModal();
  const hasModal = Boolean(topModal);

  const bgEls = [
    typeof document !== 'undefined' ? document.querySelector('header') : null,
    $('gameCanvas'),
    typeof document !== 'undefined' ? document.querySelector('footer') : null,
  ];

  bgEls.forEach((el) => {
    if (!el) return;
    if (hasModal) {
      el.inert = true;
      el.setAttribute('aria-hidden', 'true');
    } else {
      el.inert = false;
      el.removeAttribute('aria-hidden');
    }
  });

  const nextId = topModal ? topModal.id : null;
  if (nextId !== _lastActiveModalId) {
    if (topModal) {
      if (!_lastActiveModalId && typeof document !== 'undefined' && document.activeElement) {
        _lastFocusedBeforeModal = document.activeElement;
      }
      const focusables = getFocusableInModal(topModal);
      if (focusables.length > 0) {
        focusables[0].focus();
      } else {
        topModal.setAttribute('tabindex', '-1');
        topModal.focus();
      }
    } else if (_lastFocusedBeforeModal && typeof _lastFocusedBeforeModal.focus === 'function') {
      _lastFocusedBeforeModal.focus();
      _lastFocusedBeforeModal = null;
    }
    _lastActiveModalId = nextId;
  }
}

function setActiveModal(modalId) {
  const el = modalId ? $(modalId) : null;
  if (el) el.classList.remove('hidden');
  syncModalAccessibility();
}

function hideAllModals() {
  MODAL_ORDER.forEach((id) => {
    const el = $(id);
    if (el) el.classList.add('hidden');
  });
  syncModalAccessibility();
}

function startDay(dayNum) {
  state.day = dayNum;
  state.phase = 'playing';
  state.isPaused = false;
  state.zombies = [];
  state.bullets = [];
  state.particles = [];
  state.floatingTexts = [];

  const diff = DIFFICULTY_SETTINGS[state.difficulty] || DIFFICULTY_SETTINGS.normal;
  const baseCount = 6 + dayNum * 3;
  const total = Math.max(5, Math.round(baseCount * diff.spawnMult));

  state.zombiesTotal = total;
  state.zombiesToSpawn = total;
  state.zombiesSpawned = 0;
  state.spawnInterval = Math.max(0.42, 1.45 - dayNum * 0.08);
  state.spawnTimer = 0.5;

  const stats = getActiveWeaponStats();
  state.maxAmmo = stats.magSize;
  state.ammo = stats.magSize;
  state.weaponAmmo[state.activeWeapon] = state.ammo;
  state.isReloading = false;
  state.reloadTimer = 0;

  hideAllModals();
  updateHUD();
  SaveSys.saveGame('playing');
  showBanner(`วันที่ ${dayNum} — ระวังฝูงซอมบี้!`);

  if (typeof AccessibilitySys !== 'undefined') {
    if (dayNum === 1 && typeof AccessibilitySys.playDayOneTaunt === 'function') {
      state.day1Taunting = true;
      AccessibilitySys.playDayOneTaunt(() => {
        state.day1Taunting = false;
      });
    } else {
      AccessibilitySys.speak(`เริ่มวันที่ ${dayNum} มีซอมบี้ทั้งหมด ${total} ตัว`, true);
    }
  }
}

function fireWeaponProjectile(originX, originY, targetX, targetY, isTurret = false) {
  const stats = getActiveWeaponStats();
  const baseAngle = Math.atan2(targetY - originY, targetX - originX);

  if (!isTurret) {
    state.playerAngle = baseAngle;
    state.muzzleFlash = 0.08;
  }

  const pellets = isTurret ? 1 : stats.pellets;
  const spread = isTurret ? 0.02 : stats.spread;
  const speed = isTurret ? 850 : stats.bulletSpeed;
  const damage = isTurret ? Math.round(14 + state.turretLevel * 8) : stats.damage;
  const pierce = isTurret ? 1 : stats.pierce;
  const color = isTurret ? '#38bdf8' : stats.bulletColor;

  for (let i = 0; i < pellets; i++) {
    const offset = (Math.random() - 0.5) * spread * 2;
    const angle = baseAngle + offset;
    state.bullets.push({
      x: originX + Math.cos(angle) * 18,
      y: originY + Math.sin(angle) * 18,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      damage,
      pierceLeft: pierce,
      hitIds: new Set(),
      color,
      radius: isTurret ? 3.5 : stats.id === 'sniper' ? 5 : 4,
      life: 1.8,
    });
  }

  if (typeof AudioSys !== 'undefined' && typeof AudioSys.playShoot === 'function') {
    AudioSys.playShoot(isTurret, stats.id);
  }
  if (!isTurret && typeof HapticSys !== 'undefined' && typeof HapticSys.vibrate === 'function') {
    HapticSys.vibrate(12);
  }
}

function shootAt(targetX, targetY) {
  if (state.phase !== 'playing' || state.isPaused) return false;
  if (state.isReloading || state.fireCooldown > 0) return false;

  if (state.ammo <= 0) {
    if (typeof AudioSys !== 'undefined' && typeof AudioSys.playDryFire === 'function') {
      AudioSys.playDryFire();
    }
    startReload(true);
    return false;
  }

  const stats = getActiveWeaponStats();
  const origin = getPlayerPos();
  fireWeaponProjectile(origin.x, origin.y, targetX, targetY, false);

  state.ammo -= 1;
  state.weaponAmmo[state.activeWeapon] = state.ammo;
  state.fireCooldown = stats.fireRate;

  if (state.ammo === 2 || state.ammo === 1) {
    if (typeof AudioSys !== 'undefined' && typeof AudioSys.playLowAmmo === 'function') {
      AudioSys.playLowAmmo();
    }
  }

  if (state.ammo <= 0) {
    startReload(true);
  }
  updateHUD();
  return true;
}

function findClosestZombie() {
  if (!state.zombies.length) return null;
  let closest = null;
  let minX = Infinity;
  for (const z of state.zombies) {
    if (z.x < minX) {
      minX = z.x;
      closest = z;
    }
  }
  return closest;
}

function shootClosestZombie() {
  const target = findClosestZombie();
  if (!target) {
    const player = getPlayerPos();
    return shootAt(player.x + 300, player.y);
  }
  return shootAt(target.x, target.y);
}

function startReload(isAuto = false) {
  if (state.phase !== 'playing' || state.isReloading) return;
  const stats = getActiveWeaponStats();
  if (state.ammo >= stats.magSize) return;

  state.isReloading = true;
  state.reloadDuration = stats.reloadTime;
  state.reloadTimer = stats.reloadTime;

  if (typeof AudioSys !== 'undefined' && typeof AudioSys.playReloadStart === 'function') {
    AudioSys.playReloadStart();
  }
  if (!isAuto && typeof AccessibilitySys !== 'undefined') {
    AccessibilitySys.speak('กำลังรีโหลดกระสุน', false);
  }
  updateHUD();
}

function completeDay() {
  state.phase = 'upgrade';
  state.isReloading = false;
  const dayBonus = 50 + state.day * 15;
  state.money += dayBonus;

  StatsSys.saveRecord(state.day, state.kills);
  SaveSys.saveGame('upgrade');
  moveShopItemsToEOD();
  refreshShopUI();

  setText('eod-summary', `ได้รับโบนัส +💰 ${dayBonus} • เงินทุนรวม 💰 ${state.money} • 💾 บันทึกอัตโนมัติแล้ว`);

  setActiveModal('upgrade-modal');

  showBanner(`ผ่านวันที่ ${state.day} แล้ว! โบนัส +$${dayBonus}`);

  if (typeof AudioSys !== 'undefined' && typeof AudioSys.playCoin === 'function') {
    AudioSys.playCoin();
  }
  if (typeof AccessibilitySys !== 'undefined') {
    AccessibilitySys.speak(
      `จบวันที่ ${state.day} ได้รับโบนัส ${dayBonus} ดอลลาร์ มีเงินทั้งหมด ${state.money} ดอลลาร์`,
      true
    );
  }
}

function triggerGameOver() {
  state.phase = 'gameover';
  StatsSys.saveRecord(state.day, state.kills);
  SaveSys.clearSave();
  updateSaveUI();

  setText('go-day', state.day);
  setText('go-kills', state.kills);

  setActiveModal('gameover-modal');

  if (typeof AccessibilitySys !== 'undefined') {
    AccessibilitySys.speak(
      `บ้านถูกทำลายแล้ว จบเกมในวันที่ ${state.day} กำจัดซอมบี้ได้ ${state.kills} ตัว`,
      true
    );
  }
}

function refreshShopUI() {
  setText('hud-money', state.money);
  setText('shop-money', state.money);

  const repairCost = SHOP_COSTS.repair();
  const fenceCost = SHOP_COSTS.fence();
  const wallCost = SHOP_COSTS.wall();
  const dmgCost = SHOP_COSTS.dmg();
  const magCost = SHOP_COSTS.mag();
  const turretCost = SHOP_COSTS.turret();

  setText('cost-repair', `💰 ${repairCost}`);
  setText('cost-fence', `💰 ${fenceCost}`);
  setText('cost-wall', `💰 ${wallCost}`);
  setText('cost-dmg', `💰 ${dmgCost}`);
  setText('cost-mag', `💰 ${magCost}`);
  setText('cost-turret', `💰 ${turretCost}`);

  setText('lvl-fence', `Lv.${state.fenceLevel}`);
  setText('lvl-wall', `Lv.${state.wallLevel}`);
  setText('lvl-dmg', `Lv.${state.dmgLevel}`);
  setText('lvl-mag', `Lv.${state.magLevel}`);
  setText('lvl-turret', `Lv.${state.turretLevel}`);

  const btnStates = [
    ['btn-repair', state.money >= repairCost && (state.hp < state.maxHp || state.fenceHp < state.fenceMaxHp)],
    ['btn-fence', state.money >= fenceCost],
    ['btn-wall', state.money >= wallCost],
    ['btn-dmg', state.money >= dmgCost],
    ['btn-mag', state.money >= magCost],
    ['btn-turret', state.money >= turretCost],
  ];

  btnStates.forEach(([id, enabled]) => {
    const btn = $(id);
    if (!btn) return;
    btn.disabled = !enabled;
    btn.classList.toggle('opacity-50', !enabled);
    btn.classList.toggle('cursor-not-allowed', !enabled);
  });

  renderWeaponShop();
  updateHUD();
}

function renderWeaponShop() {
  const container = $('weapon-shop-list');
  if (!container) return;

  container.innerHTML = '';
  WEAPON_ORDER.forEach((weaponId) => {
    const def = WEAPON_DEFS[weaponId];
    const unlocked = Boolean(state.unlockedWeapons[weaponId]);
    const isActive = state.activeWeapon === weaponId;

    const card = document.createElement('div');
    card.className = `flex items-center justify-between gap-2 p-2.5 rounded-lg border ${
      isActive
        ? 'bg-amber-950/60 border-amber-400'
        : 'bg-slate-800/80 border-slate-700'
    }`;

    const info = document.createElement('div');
    info.className = 'text-left min-w-0';
    info.innerHTML = `
      <div class="font-bold text-sm text-white">${def.icon} ${def.name}</div>
      <div class="text-xs text-slate-300 truncate">${def.desc}</div>
    `;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'px-3 py-1.5 rounded-md text-xs font-bold shrink-0 transition';

    if (isActive) {
      btn.textContent = 'กำลังใช้งาน';
      btn.disabled = true;
      btn.className += ' bg-amber-500 text-slate-950';
    } else if (unlocked) {
      btn.textContent = 'สวมใส่';
      btn.className += ' bg-emerald-600 hover:bg-emerald-500 text-white';
      btn.addEventListener('click', () => {
        equipWeapon(weaponId, true);
        refreshShopUI();
        if (state.phase === 'upgrade') SaveSys.saveGame('upgrade');
      });
    } else {
      const canBuy = state.money >= def.buyCost;
      btn.textContent = `ซื้อ $${def.buyCost}`;
      btn.disabled = !canBuy;
      btn.className += canBuy
        ? ' bg-sky-600 hover:bg-sky-500 text-white'
        : ' bg-slate-700 text-slate-400 opacity-60 cursor-not-allowed';
      btn.addEventListener('click', () => {
        if (state.money < def.buyCost) return;
        state.money -= def.buyCost;
        state.unlockedWeapons[weaponId] = true;
        state.weaponAmmo[weaponId] = getWeaponMagSize(weaponId);
        equipWeapon(weaponId, true);
        if (typeof AudioSys !== 'undefined' && typeof AudioSys.playCoin === 'function') {
          AudioSys.playCoin();
        }
        refreshShopUI();
        if (state.phase === 'upgrade') SaveSys.saveGame('upgrade');
      });
    }

    card.appendChild(info);
    card.appendChild(btn);
    container.appendChild(card);
  });
}

function switchMainMenuTab(tabName, announce = true) {
  const tabHome = $('tab-home');
  const tabShop = $('tab-shop');
  const panelHome = $('panel-home');
  const panelShop = $('panel-shop');

  const isShop = tabName === 'shop';

  if (panelHome) panelHome.classList.toggle('hidden', isShop);
  if (panelShop) panelShop.classList.toggle('hidden', !isShop);

  if (tabHome) {
    tabHome.setAttribute('aria-selected', String(!isShop));
    tabHome.classList.toggle('bg-amber-500', !isShop);
    tabHome.classList.toggle('text-slate-950', !isShop);
    tabHome.classList.toggle('bg-slate-800', isShop);
    tabHome.classList.toggle('text-slate-300', isShop);
  }
  if (tabShop) {
    tabShop.setAttribute('aria-selected', String(isShop));
    tabShop.classList.toggle('bg-amber-500', isShop);
    tabShop.classList.toggle('text-slate-950', isShop);
    tabShop.classList.toggle('bg-slate-800', !isShop);
    tabShop.classList.toggle('text-slate-300', !isShop);
  }

  if (isShop) {
    returnShopItemsToHome();
    refreshShopUI();
  }

  if (announce && typeof AccessibilitySys !== 'undefined') {
    AccessibilitySys.speak(isShop ? 'เปิดหน้าร้านค้าและอัปเกรด' : 'เปิดหน้าหลัก', true);
  }
}

function moveShopItemsToEOD() {
  const shopItems = $('shared-shop-items');
  const eodSlot = $('eod-shop-slot');
  if (shopItems && eodSlot && shopItems.parentElement !== eodSlot) {
    eodSlot.appendChild(shopItems);
  }
}

function returnShopItemsToHome() {
  const shopItems = $('shared-shop-items');
  const panelShop = $('panel-shop');
  if (shopItems && panelShop && shopItems.parentElement !== panelShop) {
    panelShop.insertBefore(shopItems, panelShop.firstChild);
  }
}

function togglePause() {
  if (state.phase !== 'playing' && state.phase !== 'paused') return;
  const pauseModal = $('pause-modal');

  if (!state.isPaused) {
    state.isPaused = true;
    state.phase = 'paused';
    setActiveModal('pause-modal');
    if (typeof AudioSys !== 'undefined' && typeof AudioSys.pauseBGM === 'function') {
      AudioSys.pauseBGM();
    }
    if (typeof AccessibilitySys !== 'undefined') {
      AccessibilitySys.speak('พักเกมชั่วคราว', true);
    }
  } else {
    state.isPaused = false;
    state.phase = 'playing';
    if (pauseModal) pauseModal.classList.add('hidden');
    syncModalAccessibility();
    state.lastTime = performance.now();
    if (typeof AudioSys !== 'undefined' && typeof AudioSys.resumeBGM === 'function') {
      AudioSys.resumeBGM();
    }
    if (typeof AccessibilitySys !== 'undefined') {
      AccessibilitySys.speak('เล่นเกมต่อ', true);
    }
  }
}

function handleUpgradePurchase(type) {
  const costFn = SHOP_COSTS[type];
  if (!costFn) return;
  const cost = costFn();
  if (state.money < cost) return;

  if (type === 'repair') {
    if (state.hp >= state.maxHp && state.fenceHp >= state.fenceMaxHp) return;
    state.money -= cost;
    state.hp = Math.min(state.maxHp, state.hp + Math.round(state.maxHp * 0.4));
    state.fenceHp = Math.min(state.fenceMaxHp, state.fenceHp + Math.round(state.fenceMaxHp * 0.6));
  } else if (type === 'fence') {
    state.money -= cost;
    state.fenceLevel += 1;
    state.fenceMaxHp += 60;
    state.fenceHp = state.fenceMaxHp;
  } else if (type === 'wall') {
    state.money -= cost;
    state.wallLevel += 1;
    state.maxHp += 35;
    state.hp = Math.min(state.maxHp, state.hp + 35);
  } else if (type === 'dmg') {
    state.money -= cost;
    state.dmgLevel += 1;
  } else if (type === 'mag') {
    state.money -= cost;
    state.magLevel += 1;
    const stats = getActiveWeaponStats();
    state.maxAmmo = stats.magSize;
    state.ammo = stats.magSize;
  } else if (type === 'turret') {
    state.money -= cost;
    state.turretLevel += 1;
  }

  if (typeof AudioSys !== 'undefined' && typeof AudioSys.playCoin === 'function') {
    AudioSys.playCoin();
  }
  refreshShopUI();
  if (state.phase === 'upgrade') {
    SaveSys.saveGame('upgrade');
  }
}

function isAutoAimEnabled() {
  return typeof AccessibilitySys !== 'undefined' && Boolean(AccessibilitySys.autoAimEnabled);
}

function update(dt) {
  if (state.phase !== 'playing' || state.isPaused) return;

  if (state.fireCooldown > 0) state.fireCooldown = Math.max(0, state.fireCooldown - dt);
  if (state.screenShake > 0) state.screenShake = Math.max(0, state.screenShake - dt * 18);
  if (state.muzzleFlash > 0) state.muzzleFlash = Math.max(0, state.muzzleFlash - dt);

  // Reload progress
  if (state.isReloading) {
    state.reloadTimer -= dt;
    if (state.reloadTimer <= 0) {
      state.isReloading = false;
      state.reloadTimer = 0;
      const stats = getActiveWeaponStats();
      state.maxAmmo = stats.magSize;
      state.ammo = stats.magSize;
      state.weaponAmmo[state.activeWeapon] = state.ammo;
      if (typeof AudioSys !== 'undefined' && typeof AudioSys.playReloadComplete === 'function') {
        AudioSys.playReloadComplete();
      }
      updateHUD();
    }
  }

  // Auto-shoot or touch hold firing
  if (touchState.isTouching) {
    if (isAutoAimEnabled()) {
      shootClosestZombie();
    } else {
      shootAt(touchState.x, touchState.y);
    }
  } else if (state.autoShoot && state.zombies.length > 0) {
    shootClosestZombie();
  }

  // Automated turret
  if (state.turretLevel > 0 && state.zombies.length > 0) {
    state.turretTimer -= dt;
    if (state.turretTimer <= 0) {
      const target = findClosestZombie();
      if (target) {
        const turretPos = getTurretPos();
        fireWeaponProjectile(turretPos.x, turretPos.y, target.x, target.y, true);
        state.turretTimer = Math.max(0.28, 1.1 - state.turretLevel * 0.14);
      }
    }
  }

  // Spawn zombies
  if (state.zombiesToSpawn > 0) {
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      spawnZombie();
      state.zombiesToSpawn -= 1;
      state.zombiesSpawned += 1;
      state.spawnTimer = state.spawnInterval * (0.75 + Math.random() * 0.5);
      updateHUD();
    }
  }

  const house = getHouseRect();
  const fence = getFenceRect();

  // Audio radar & zombie groans
  if (typeof AudioSys !== 'undefined' && state.zombies.length > 0) {
    const closest = findClosestZombie();
    if (closest) {
      if (typeof AudioSys.radarTimer === 'number') {
        AudioSys.radarTimer -= dt;
        if (AudioSys.radarTimer <= 0) {
          const dist = Math.max(0, closest.x - (fence.x + fence.w));
          const maxDist = Math.max(1, (canvas ? canvas.width : 800) - (fence.x + fence.w));
          const proximity = 1 - Math.min(1, dist / maxDist);
          if (typeof AudioSys.playRadarPing === 'function') {
            AudioSys.playRadarPing(proximity, closest.x, closest.y);
          }
          AudioSys.radarTimer = Math.max(0.35, 1.4 - proximity * 1.0);
        }
      }
      if (typeof AudioSys.groanTimer === 'number') {
        AudioSys.groanTimer -= dt;
        if (AudioSys.groanTimer <= 0) {
          const randZ = state.zombies[Math.floor(Math.random() * state.zombies.length)];
          if (typeof AudioSys.playZombieGroan3D === 'function') {
            AudioSys.playZombieGroan3D(randZ);
          }
          AudioSys.groanTimer = 1.8 + Math.random() * 2.2;
        }
      }
    }
  }

  // Update bullets
  const w = canvas ? canvas.width : 800;
  const h = canvas ? canvas.height : 500;

  for (let i = state.bullets.length - 1; i >= 0; i--) {
    const b = state.bullets[i];
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;

    if (b.life <= 0 || b.x < -40 || b.x > w + 40 || b.y < -40 || b.y > h + 40) {
      state.bullets.splice(i, 1);
      continue;
    }

    for (let j = state.zombies.length - 1; j >= 0; j--) {
      const z = state.zombies[j];
      if (b.hitIds.has(z.id)) continue;

      const dx = b.x - z.x;
      const dy = b.y - z.y;
      const hitDist = z.radius + b.radius;
      if (dx * dx + dy * dy <= hitDist * hitDist) {
        b.hitIds.add(z.id);
        b.pierceLeft -= 1;

        z.hp -= b.damage;
        z.hitFlash = 0.1;
        createParticles(b.x, b.y, '#ef4444', 5);
        addFloatingText(z.x, z.y - z.radius, `-${b.damage}`, '#fde047');

        if (typeof AudioSys !== 'undefined' && typeof AudioSys.playHit === 'function') {
          AudioSys.playHit();
        }

        if (z.hp <= 0) {
          state.kills += 1;
          state.money += z.reward;
          createParticles(z.x, z.y, z.color, 14);
          addFloatingText(z.x, z.y - z.radius - 14, `+$${z.reward}`, '#4ade80');
          if (typeof AudioSys !== 'undefined' && typeof AudioSys.playKill === 'function') {
            AudioSys.playKill(z.type === 'boss', z.x);
          }
          state.zombies.splice(j, 1);
          const remaining = state.zombiesToSpawn + state.zombies.length;
          if (remaining === 3 && typeof AccessibilitySys !== 'undefined') {
            AccessibilitySys.speak('เหลือซอมบี 3 ตัวสุดท้าย!', true);
          }
          updateHUD();
        }

        if (b.pierceLeft <= 0) {
          state.bullets.splice(i, 1);
          break;
        }
      }
    }
  }

  // Update zombies
  for (let i = state.zombies.length - 1; i >= 0; i--) {
    const z = state.zombies[i];
    if (z.hitFlash > 0) z.hitFlash = Math.max(0, z.hitFlash - dt);
    z.wobblePhase += dt * 6;

    const fenceTargetX = fence.x + fence.w + z.radius;
    const houseTargetX = house.x + house.w + z.radius;

    if (state.fenceHp > 0 && z.x > fenceTargetX) {
      z.x -= z.speed * dt;
    } else if (state.fenceHp > 0 && z.x <= fenceTargetX && z.y >= fence.y && z.y <= fence.y + fence.h) {
      z.attackTimer -= dt;
      if (z.attackTimer <= 0) {
        z.attackTimer = z.attackRate;
        const prevFence = state.fenceHp;
        state.fenceHp = Math.max(0, state.fenceHp - z.damage);
        state.screenShake = 3;
        createParticles(fence.x + fence.w, z.y, '#fbbf24', 6);
        updateHUD();

        if (prevFence > 0 && state.fenceHp <= 0) {
          if (typeof AudioSys !== 'undefined' && typeof AudioSys.playFenceBreak === 'function') {
            AudioSys.playFenceBreak(fence.x, z.y);
          }
          if (typeof AccessibilitySys !== 'undefined') {
            AccessibilitySys.speak('รั้วป้องกันถูกทำลายแล้ว!', true);
          }
        } else if (typeof AudioSys !== 'undefined' && typeof AudioSys.playFenceDamage === 'function') {
          AudioSys.playFenceDamage(fence.x, z.y);
        }
      }
    } else if (z.x > houseTargetX) {
      z.x -= z.speed * dt;
    } else {
      z.attackTimer -= dt;
      if (z.attackTimer <= 0) {
        z.attackTimer = z.attackRate;
        state.hp = Math.max(0, state.hp - z.damage);
        state.screenShake = 6;
        createParticles(house.x + house.w, z.y, '#f87171', 7);
        updateHUD();

        if (typeof AudioSys !== 'undefined' && typeof AudioSys.playHouseDamage === 'function') {
          AudioSys.playHouseDamage();
        }
        if (typeof HapticSys !== 'undefined' && typeof HapticSys.vibrate === 'function') {
          HapticSys.vibrate([40, 30, 40]);
        }
        if (state.hp > 0 && state.hp <= state.maxHp * 0.3 && typeof AccessibilitySys !== 'undefined') {
          const now = Date.now();
          if (now - (AccessibilitySys.lastHpWarnTime || 0) > 5000) {
            AccessibilitySys.lastHpWarnTime = now;
            AccessibilitySys.speak(`คำเตือน เลือดบ้านเหลือ ${Math.ceil(state.hp)}`, true);
          }
        }
        if (state.hp <= 0) {
          triggerGameOver();
          return;
        }
      }
    }
  }

  // Update particles
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const p = state.particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
    if (p.life <= 0) state.particles.splice(i, 1);
  }

  // Update floating texts
  for (let i = state.floatingTexts.length - 1; i >= 0; i--) {
    const ft = state.floatingTexts[i];
    ft.y -= 28 * dt;
    ft.life -= dt;
    if (ft.life <= 0) state.floatingTexts.splice(i, 1);
  }

  // Check wave completion
  if (state.zombiesToSpawn <= 0 && state.zombies.length === 0) {
    completeDay();
  }
}

function draw() {
  if (!ctx || !canvas) return;
  const w = canvas.width;
  const h = canvas.height;

  ctx.save();
  if (state.screenShake > 0) {
    const sx = (Math.random() - 0.5) * state.screenShake * 2;
    const sy = (Math.random() - 0.5) * state.screenShake * 2;
    ctx.translate(sx, sy);
  }

  // Lawn background
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, w, h);

  // Subtle grass grid
  ctx.strokeStyle = 'rgba(30, 41, 59, 0.7)';
  ctx.lineWidth = 1;
  const gridSize = 44;
  for (let gx = 0; gx < w; gx += gridSize) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, h);
    ctx.stroke();
  }
  for (let gy = 0; gy < h; gy += gridSize) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(w, gy);
    ctx.stroke();
  }

  const house = getHouseRect();
  const fence = getFenceRect();

  // Draw House
  ctx.fillStyle = '#334155';
  ctx.fillRect(house.x, house.y, house.w, house.h);
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 3;
  ctx.strokeRect(house.x, house.y, house.w, house.h);

  // Roof accent
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(house.x + 8, house.y + 8, house.w - 16, house.h - 16);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 14px Kanit, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('HOME', house.x + house.w / 2, house.y + house.h / 2 + 5);

  // Draw Fence
  if (state.fenceHp > 0) {
    const fenceRatio = state.fenceHp / Math.max(1, state.fenceMaxHp);
    ctx.fillStyle = fenceRatio > 0.4 ? '#b45309' : '#dc2626';
    ctx.fillRect(fence.x, fence.y, fence.w, fence.h);
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 2;
    ctx.strokeRect(fence.x, fence.y, fence.w, fence.h);
  } else {
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.35)';
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(fence.x + fence.w / 2, fence.y);
    ctx.lineTo(fence.x + fence.w / 2, fence.y + fence.h);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Draw Turret
  if (state.turretLevel > 0) {
    const tp = getTurretPos();
    ctx.fillStyle = '#0284c7';
    ctx.beginPath();
    ctx.arc(tp.x, tp.y, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#7dd3fc';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // Draw Player Defender
  const player = getPlayerPos();
  ctx.save();
  ctx.translate(player.x, player.y);
  ctx.rotate(state.playerAngle);
  ctx.fillStyle = '#38bdf8';
  ctx.beginPath();
  ctx.arc(0, 0, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(8, -4, 18, 8);
  if (state.muzzleFlash > 0) {
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(28, 0, 7, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Draw Bullets
  for (const b of state.bullets) {
    ctx.fillStyle = b.color;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
    ctx.fill();
  }

  // Draw Zombies
  for (const z of state.zombies) {
    const wobble = Math.sin(z.wobblePhase) * 2;
    ctx.save();
    ctx.translate(z.x, z.y + wobble);

    ctx.fillStyle = z.hitFlash > 0 ? '#ffffff' : z.color;
    ctx.beginPath();
    ctx.arc(0, 0, z.radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = z.hitFlash > 0 ? '#ffffff' : z.headColor;
    ctx.beginPath();
    ctx.arc(-z.radius * 0.25, 0, z.radius * 0.52, 0, Math.PI * 2);
    ctx.fill();

    // HP bar above zombie
    const barW = z.radius * 2;
    const hpPct = Math.max(0, z.hp / z.maxHp);
    ctx.fillStyle = 'rgba(0,0,0,0.65)';
    ctx.fillRect(-barW / 2, -z.radius - 10, barW, 5);
    ctx.fillStyle = hpPct > 0.5 ? '#22c55e' : hpPct > 0.25 ? '#eab308' : '#ef4444';
    ctx.fillRect(-barW / 2, -z.radius - 10, barW * hpPct, 5);

    ctx.restore();
  }

  // Draw Particles
  for (const p of state.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Draw Floating Texts
  ctx.font = 'bold 14px Kanit, sans-serif';
  ctx.textAlign = 'center';
  for (const ft of state.floatingTexts) {
    ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, ft.x, ft.y);
  }
  ctx.globalAlpha = 1;

  ctx.restore();
}

function gameLoop(now) {
  if (!state.lastTime) state.lastTime = now;
  const dt = Math.min(0.05, Math.max(0, (now - state.lastTime) / 1000));
  state.lastTime = now;

  update(dt);
  draw();

  requestAnimationFrame(gameLoop);
}

function getCanvasCoords(clientX, clientY) {
  if (!canvas) return { x: 0, y: 0 };
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / Math.max(1, rect.width);
  const scaleY = canvas.height / Math.max(1, rect.height);
  return {
    x: (clientX - rect.left) * scaleX,
    y: (clientY - rect.top) * scaleY,
  };
}

function bindEvents() {
  const initAudioGesture = () => {
    if (typeof AudioSys !== 'undefined' && typeof AudioSys.init === 'function') {
      AudioSys.init();
    }
  };

  if (canvas) {
    canvas.addEventListener('mousedown', (e) => {
      initAudioGesture();
      const pos = getCanvasCoords(e.clientX, e.clientY);
      touchState.isTouching = true;
      touchState.x = pos.x;
      touchState.y = pos.y;
      if (isAutoAimEnabled()) {
        shootClosestZombie();
      } else {
        shootAt(pos.x, pos.y);
      }
    });

    canvas.addEventListener('mousemove', (e) => {
      if (!touchState.isTouching) return;
      const pos = getCanvasCoords(e.clientX, e.clientY);
      touchState.x = pos.x;
      touchState.y = pos.y;
    });

    window.addEventListener('mouseup', () => {
      touchState.isTouching = false;
    });

    canvas.addEventListener(
      'touchstart',
      (e) => {
        initAudioGesture();
        if (e.touches.length > 0) {
          const t = e.touches[0];
          const pos = getCanvasCoords(t.clientX, t.clientY);
          touchState.isTouching = true;
          touchState.x = pos.x;
          touchState.y = pos.y;
          if (isAutoAimEnabled()) {
            shootClosestZombie();
          } else {
            shootAt(pos.x, pos.y);
          }
        }
      },
      { passive: true }
    );

    canvas.addEventListener(
      'touchmove',
      (e) => {
        if (e.touches.length > 0) {
          const t = e.touches[0];
          const pos = getCanvasCoords(t.clientX, t.clientY);
          touchState.x = pos.x;
          touchState.y = pos.y;
        }
      },
      { passive: true }
    );

    canvas.addEventListener('touchend', () => {
      touchState.isTouching = false;
    });
  }

  const onClick = (id, fn) => {
    const el = $(id);
    if (el) {
      el.addEventListener('click', () => {
        initAudioGesture();
        fn();
      });
    }
  };

  onClick('btn-continue-game', () => {
    const saved = SaveSys.loadRaw();
    if (!saved || !SaveSys.applySave(saved)) return;
    syncDifficultyUI(state.difficulty);

    if (saved.phase === 'upgrade') {
      state.phase = 'upgrade';
      hideAllModals();
      moveShopItemsToEOD();
      refreshShopUI();
      setText(
        'eod-summary',
        `เล่นต่อจากวันที่ ${state.day} • เงินทุนรวม 💰 ${state.money} • 💾 โหลดเซฟแล้ว`
      );
      setActiveModal('upgrade-modal');
      updateHUD();
      if (typeof AccessibilitySys !== 'undefined') {
        AccessibilitySys.speak(
          `โหลดเซฟสำเร็จ อยู่ที่หน้าอัปเกรดหลังจบวันที่ ${state.day} มีเงิน ${state.money} ดอลลาร์`,
          true
        );
      }
    } else {
      startDay(state.day);
    }
  });

  onClick('btn-delete-save', () => {
    SaveSys.clearSave();
    updateSaveUI();
    if (typeof AccessibilitySys !== 'undefined') {
      AccessibilitySys.speak('ลบข้อมูลเซฟเรียบร้อยแล้ว', true);
    }
  });

  onClick('btn-start-game', () => {
    SaveSys.clearSave();
    resetGameState();
    startDay(1);
  });

  onClick('btn-shop-start-now', () => {
    SaveSys.clearSave();
    resetGameState();
    startDay(1);
  });

  onClick('btn-next-day', () => {
    returnShopItemsToHome();
    startDay(state.day + 1);
  });

  onClick('btn-restart', () => {
    SaveSys.clearSave();
    resetGameState();
    startDay(1);
  });

  onClick('btn-repair', () => handleUpgradePurchase('repair'));
  onClick('btn-fence', () => handleUpgradePurchase('fence'));
  onClick('btn-wall', () => handleUpgradePurchase('wall'));
  onClick('btn-dmg', () => handleUpgradePurchase('dmg'));
  onClick('btn-turret', () => handleUpgradePurchase('turret'));
  onClick('btn-mag', () => handleUpgradePurchase('mag'));

  onClick('btn-hud-weapon', () => cycleWeapon());

  const toggleAutoShoot = () => {
    state.autoShoot = !state.autoShoot;
    updateHUD();
    if (state.phase === 'playing' || state.phase === 'paused' || state.phase === 'upgrade') {
      SaveSys.saveGame(state.phase === 'upgrade' ? 'upgrade' : 'playing');
    }
    if (typeof AccessibilitySys !== 'undefined') {
      AccessibilitySys.speak(
        state.autoShoot
          ? 'เปิดโหมดยิงอัตโนมัติ ระบบจะยิงซอมบีให้อัตโนมัติโดยไม่ต้องกดค้าง'
          : 'ปิดโหมดยิงอัตโนมัติ',
        true
      );
    }
  };

  onClick('btn-auto-shoot', toggleAutoShoot);
  onClick('btn-auto-shoot-hud', toggleAutoShoot);
  onClick('btn-auto-shoot-start', toggleAutoShoot);

  onClick('btn-reload', () => startReload(false));

  onClick('btn-read-status', () => {
    if (typeof AccessibilitySys !== 'undefined' && typeof AccessibilitySys.announceStatus === 'function') {
      AccessibilitySys.announceStatus();
    }
  });

  const toggleTTS = () => {
    if (typeof AccessibilitySys !== 'undefined' && typeof AccessibilitySys.toggleTTS === 'function') {
      AccessibilitySys.toggleTTS();
    }
  };
  onClick('btn-toggle-tts', toggleTTS);
  onClick('btn-toggle-tts-start', toggleTTS);

  const toggleSFX = () => {
    if (typeof AudioSys !== 'undefined' && typeof AudioSys.toggleSFX === 'function') {
      AudioSys.toggleSFX();
    }
  };
  onClick('btn-toggle-sfx', toggleSFX);
  onClick('btn-toggle-sfx-start', toggleSFX);

  const toggleAim = () => {
    if (typeof AccessibilitySys !== 'undefined' && typeof AccessibilitySys.toggleAutoAim === 'function') {
      AccessibilitySys.toggleAutoAim();
    }
  };
  onClick('btn-toggle-aim', toggleAim);
  onClick('btn-toggle-aim-start', toggleAim);

  const toggleBGM = () => {
    if (typeof AudioSys !== 'undefined' && typeof AudioSys.toggleBGM === 'function') {
      AudioSys.toggleBGM();
    }
  };
  onClick('btn-toggle-bgm', toggleBGM);
  onClick('btn-toggle-bgm-start', toggleBGM);

  onClick('btn-pause', () => togglePause());
  onClick('btn-resume', () => togglePause());

  onClick('btn-save-game', () => {
    const ok = SaveSys.saveGame('playing');
    const btn = $('btn-save-game');
    if (ok && btn) {
      btn.textContent = '✅ บันทึกเกมเรียบร้อย!';
      setTimeout(() => {
        if ($('btn-save-game')) $('btn-save-game').textContent = '💾 บันทึกเกม';
      }, 1800);
    }
    if (typeof AudioSys !== 'undefined' && typeof AudioSys.playCoin === 'function') {
      AudioSys.playCoin();
    }
    if (typeof AccessibilitySys !== 'undefined') {
      AccessibilitySys.speak(ok ? 'บันทึกเกมเรียบร้อยแล้ว' : 'ไม่สามารถบันทึกเกมได้', true);
    }
  });

  onClick('btn-pause-restart', () => {
    SaveSys.clearSave();
    resetGameState();
    startDay(1);
  });

  const returnToMainMenu = () => {
    if (state.phase === 'playing' || state.phase === 'paused' || state.phase === 'upgrade') {
      SaveSys.saveGame(state.phase === 'upgrade' ? 'upgrade' : 'playing');
    }
    state.phase = 'menu';
    state.isPaused = false;
    returnShopItemsToHome();
    hideAllModals();
    setActiveModal('start-modal');
    switchMainMenuTab('home', false);
    StatsSys.updateDisplay();
    updateSaveUI();
  };

  onClick('btn-pause-menu', returnToMainMenu);
  onClick('btn-eod-menu', returnToMainMenu);

  onClick('tab-home', () => switchMainMenuTab('home', true));
  onClick('tab-shop', () => switchMainMenuTab('shop', true));

  const tabHomeEl = $('tab-home');
  const tabShopEl = $('tab-shop');
  [tabHomeEl, tabShopEl].forEach((tabEl) => {
    if (!tabEl) return;
    tabEl.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        const nextTab = tabEl.id === 'tab-home' ? 'shop' : 'home';
        switchMainMenuTab(nextTab, true);
        const nextEl = $(nextTab === 'home' ? 'tab-home' : 'tab-shop');
        if (nextEl) nextEl.focus();
      }
    });
  });

  document.querySelectorAll('.diff-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      initAudioGesture();
      const diff = btn.getAttribute('data-diff') || 'normal';
      if (DIFFICULTY_SETTINGS[diff]) {
        state.difficulty = diff;
        document.querySelectorAll('.diff-btn').forEach((b) => {
          const active = b.getAttribute('data-diff') === diff;
          b.setAttribute('aria-pressed', String(active));
          b.classList.toggle('ring-2', active);
          b.classList.toggle('ring-amber-400', active);
        });
        if (typeof AccessibilitySys !== 'undefined') {
          AccessibilitySys.speak(`เลือกระดับความยาก ${DIFFICULTY_SETTINGS[diff].label}`, true);
        }
      }
    });
  });

  onClick('btn-open-howto', () => {
    setActiveModal('howto-modal');
  });

  onClick('btn-close-howto', () => {
    const howto = $('howto-modal');
    if (howto) howto.classList.add('hidden');
    syncModalAccessibility();
  });

  onClick('btn-read-howto', () => {
    if (typeof AccessibilitySys !== 'undefined') {
      AccessibilitySys.speak(
        'วิธีเล่น แตะหรือคลิกที่หน้าจอเพื่อยิงซอมบี้ กด Space เพื่อยิงตัวที่ใกล้ที่สุด กด R เพื่อรีโหลด กด Q เพื่อเปลี่ยนอาวุธ และอัปเกรดบ้านหลังจบแต่ละวัน',
        true
      );
    }
  });

  onClick('btn-test-audio', () => {
    if (typeof AudioSys !== 'undefined') {
      if (typeof AudioSys.playShoot === 'function') {
        AudioSys.playShoot(false, state.activeWeapon);
      }
      if (typeof AudioSys.playZombieGroan3D === 'function') {
        setTimeout(() => {
          AudioSys.playZombieGroan3D({
            type: 'normal',
            x: canvas ? canvas.width * 0.75 : 600,
          });
        }, 350);
      }
    }
    if (typeof AccessibilitySys !== 'undefined') {
      AccessibilitySys.speak('ทดสอบระบบเสียงและเสียงพากย์ภาษาไทย พร้อมใช้งาน', true);
    }
  });

  window.addEventListener('keydown', (e) => {
    if (e.target && ['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;

    // Modal focus trap (Tab / Shift+Tab)
    const topModal = getTopVisibleModal();
    if (topModal && e.key === 'Tab') {
      const focusables = getFocusableInModal(topModal);
      if (focusables.length > 0) {
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey) {
          if (document.activeElement === first || !topModal.contains(document.activeElement)) {
            e.preventDefault();
            last.focus();
          }
        } else if (document.activeElement === last || !topModal.contains(document.activeElement)) {
          e.preventDefault();
          first.focus();
        }
      }
      return;
    }

    if (e.key === 'Escape') {
      const howto = $('howto-modal');
      if (howto && !howto.classList.contains('hidden')) {
        e.preventDefault();
        howto.classList.add('hidden');
        syncModalAccessibility();
        return;
      }
    }

    const key = e.key.toLowerCase();

    if (key === ' ' || e.code === 'Space') {
      if (state.phase === 'playing' && !state.isPaused) {
        e.preventDefault();
        initAudioGesture();
        shootClosestZombie();
      }
    } else if (key === 'r') {
      if (state.phase === 'playing' && !state.isPaused) {
        startReload(false);
      }
    } else if (key === 'q') {
      if (state.phase === 'playing' || state.phase === 'upgrade') {
        cycleWeapon();
      }
    } else if (['1', '2', '3', '4'].includes(key)) {
      const idx = parseInt(key, 10) - 1;
      const weaponId = WEAPON_ORDER[idx];
      if (weaponId) equipWeapon(weaponId, true);
    } else if (key === 's') {
      if (typeof AccessibilitySys !== 'undefined' && typeof AccessibilitySys.announceStatus === 'function') {
        AccessibilitySys.announceStatus();
      }
    } else if (key === 'f') {
      state.autoShoot = !state.autoShoot;
      updateHUD();
      if (state.phase === 'playing' || state.phase === 'paused' || state.phase === 'upgrade') {
        SaveSys.saveGame(state.phase === 'upgrade' ? 'upgrade' : 'playing');
      }
      if (typeof AccessibilitySys !== 'undefined') {
        AccessibilitySys.speak(
          state.autoShoot
            ? 'เปิดโหมดยิงอัตโนมัติ ระบบจะยิงซอมบีให้อัตโนมัติโดยไม่ต้องกดค้าง'
            : 'ปิดโหมดยิงอัตโนมัติ',
          true
        );
      }
    } else if (key === 'a') {
      if (typeof AccessibilitySys !== 'undefined' && typeof AccessibilitySys.toggleAutoAim === 'function') {
        AccessibilitySys.toggleAutoAim();
      }
    } else if (key === 'b') {
      if (typeof AudioSys !== 'undefined' && typeof AudioSys.toggleBGM === 'function') {
        AudioSys.toggleBGM();
      }
    } else if (key === 'm') {
      if (typeof AudioSys !== 'undefined' && typeof AudioSys.toggleSFX === 'function') {
        AudioSys.toggleSFX();
      }
    } else if (key === 'p' || e.key === 'Escape') {
      if (state.phase === 'playing' || state.phase === 'paused') {
        togglePause();
      }
    }
  });

  window.addEventListener('resize', resizeCanvas);
  window.addEventListener('beforeunload', () => {
    if (state.phase === 'playing' || state.phase === 'paused' || state.phase === 'upgrade') {
      SaveSys.saveGame(state.phase === 'upgrade' ? 'upgrade' : 'playing');
    }
  });
}

function syncDifficultyUI(diff) {
  document.querySelectorAll('.diff-btn').forEach((b) => {
    const active = b.getAttribute('data-diff') === diff;
    b.setAttribute('aria-pressed', String(active));
    b.classList.toggle('ring-2', active);
    b.classList.toggle('ring-amber-400', active);
  });
}

function updateSaveUI() {
  const container = $('save-slot-container');
  const continueBtn = $('btn-continue-game');
  const summaryEl = $('save-summary');
  if (!container || !continueBtn || !summaryEl) return;

  const data = typeof SaveSys !== 'undefined' ? SaveSys.loadRaw() : null;
  if (!data) {
    container.classList.add('hidden');
    return;
  }

  const diffLabel = (DIFFICULTY_SETTINGS[data.difficulty] || DIFFICULTY_SETTINGS.normal).label;
  const displayDay = data.phase === 'upgrade' ? `${data.day} (อัปเกรด)` : `${data.day}`;
  continueBtn.textContent = `▶️ เล่นต่อจากที่เซฟไว้ (วันที่ ${displayDay})`;
  summaryEl.textContent = `💰 ${Math.floor(data.money || 0)} • ❤️ ${Math.ceil(data.hp || 0)}/${Math.ceil(data.maxHp || 100)} • ${diffLabel}`;
  container.classList.remove('hidden');
}

window.onload = function () {
  resizeCanvas();
  resetGameState();
  StatsSys.updateDisplay();
  updateSaveUI();
  renderWeaponShop();
  updateHUD();

  if (typeof AudioSys !== 'undefined' && typeof AudioSys.syncButtons === 'function') {
    AudioSys.syncButtons();
  }
  if (typeof AccessibilitySys !== 'undefined' && typeof AccessibilitySys.syncButtons === 'function') {
    AccessibilitySys.syncButtons();
  }

  bindEvents();
  syncModalAccessibility();
  requestAnimationFrame(gameLoop);
};
