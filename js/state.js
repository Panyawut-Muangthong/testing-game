/**
 * Game State, Touch State, Weapon Stats, and Persistent Statistics
 */

const state = {
  phase: 'menu', // 'menu' | 'playing' | 'paused' | 'upgrade' | 'gameover'
  difficulty: 'normal',
  day: 1,
  money: 100,
  kills: 0,
  hp: 100,
  maxHp: 100,
  fenceHp: 100,
  fenceMaxHp: 100,
  fenceLevel: 1,
  wallLevel: 1,
  dmgLevel: 1,
  magLevel: 1,
  turretLevel: 0,
  turretTimer: 0,

  activeWeapon: 'pistol',
  unlockedWeapons: {
    pistol: true,
    shotgun: false,
    rifle: false,
    sniper: false,
  },
  weaponAmmo: {
    pistol: 12,
    shotgun: 6,
    rifle: 30,
    sniper: 5,
  },
  ammo: 12,
  maxAmmo: 12,
  isReloading: false,
  reloadTimer: 0,
  reloadDuration: 1.1,
  fireCooldown: 0,
  autoShoot: false,

  zombies: [],
  bullets: [],
  particles: [],
  floatingTexts: [],

  zombiesToSpawn: 0,
  zombiesSpawned: 0,
  zombiesTotal: 0,
  spawnTimer: 0,
  spawnInterval: 1.4,

  screenShake: 0,
  muzzleFlash: 0,
  playerAngle: 0,
  lastTime: 0,
  isPaused: false,
  day1Taunting: false,
};

const touchState = {
  isTouching: false,
  x: 0,
  y: 0,
};

const StatsSys = {
  KEY_BEST_DAY: 'zhd_best_day',
  KEY_BEST_KILLS: 'zhd_best_kills',

  getBestDay() {
    const val = parseInt(localStorage.getItem(this.KEY_BEST_DAY) || '0', 10);
    return Number.isFinite(val) ? val : 0;
  },

  getBestKills() {
    const val = parseInt(localStorage.getItem(this.KEY_BEST_KILLS) || '0', 10);
    return Number.isFinite(val) ? val : 0;
  },

  saveRecord(day, kills) {
    const prevDay = this.getBestDay();
    const prevKills = this.getBestKills();
    if (day > prevDay) {
      localStorage.setItem(this.KEY_BEST_DAY, String(day));
    }
    if (kills > prevKills) {
      localStorage.setItem(this.KEY_BEST_KILLS, String(kills));
    }
    this.updateDisplay();
  },

  updateDisplay() {
    const bestDay = this.getBestDay();
    const bestKills = this.getBestKills();
    const dayIds = ['best-day', 'stat-best-day', 'menu-best-day'];
    const killIds = ['best-kills', 'stat-best-kills', 'menu-best-kills'];

    dayIds.forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.textContent = String(bestDay);
    });
    killIds.forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.textContent = String(bestKills);
    });
  },
};

function getWeaponMagSize(weaponId) {
  const def = WEAPON_DEFS[weaponId] || WEAPON_DEFS.pistol;
  const bonusPerLevel = Math.max(1, Math.round(def.baseMag * 0.25));
  return def.baseMag + (state.magLevel - 1) * bonusPerLevel;
}

function getActiveWeaponStats() {
  const def = WEAPON_DEFS[state.activeWeapon] || WEAPON_DEFS.pistol;
  const damage = def.baseDamage + (state.dmgLevel - 1) * def.dmgPerLevel;
  const magSize = getWeaponMagSize(def.id);
  return {
    ...def,
    damage,
    magSize,
  };
}

function equipWeapon(weaponId, announce = true) {
  if (!WEAPON_DEFS[weaponId] || !state.unlockedWeapons[weaponId]) {
    return false;
  }

  // Save current weapon's remaining ammo before switching
  if (state.activeWeapon && state.weaponAmmo) {
    state.weaponAmmo[state.activeWeapon] = state.ammo;
  }

  state.activeWeapon = weaponId;
  state.isReloading = false;
  state.reloadTimer = 0;

  const stats = getActiveWeaponStats();
  state.maxAmmo = stats.magSize;
  const savedAmmo = state.weaponAmmo[weaponId];
  state.ammo =
    typeof savedAmmo === 'number'
      ? Math.min(savedAmmo, stats.magSize)
      : stats.magSize;
  state.weaponAmmo[weaponId] = state.ammo;

  if (typeof updateHUD === 'function') {
    updateHUD();
  }
  if (typeof renderWeaponShop === 'function') {
    renderWeaponShop();
  }

  if (announce && typeof AccessibilitySys !== 'undefined') {
    AccessibilitySys.speak(`เปลี่ยนอาวุธเป็น ${stats.name}`, true);
  }
  return true;
}

function cycleWeapon() {
  const unlocked = WEAPON_ORDER.filter((id) => state.unlockedWeapons[id]);
  if (unlocked.length <= 1) return false;
  const idx = unlocked.indexOf(state.activeWeapon);
  const nextId = unlocked[(idx + 1) % unlocked.length];
  return equipWeapon(nextId, true);
}

function resetGameState() {
  const diff = DIFFICULTY_SETTINGS[state.difficulty] || DIFFICULTY_SETTINGS.normal;

  state.day = 1;
  state.money = diff.startMoney;
  state.kills = 0;
  state.maxHp = diff.startHp;
  state.hp = diff.startHp;
  state.fenceMaxHp = 100;
  state.fenceHp = 100;
  state.fenceLevel = 1;
  state.wallLevel = 1;
  state.dmgLevel = 1;
  state.magLevel = 1;
  state.turretLevel = 0;
  state.turretTimer = 0;

  state.activeWeapon = 'pistol';
  state.unlockedWeapons = {
    pistol: true,
    shotgun: false,
    rifle: false,
    sniper: false,
  };
  state.weaponAmmo = {
    pistol: WEAPON_DEFS.pistol.baseMag,
    shotgun: WEAPON_DEFS.shotgun.baseMag,
    rifle: WEAPON_DEFS.rifle.baseMag,
    sniper: WEAPON_DEFS.sniper.baseMag,
  };

  const stats = getActiveWeaponStats();
  state.maxAmmo = stats.magSize;
  state.ammo = stats.magSize;
  state.isReloading = false;
  state.reloadTimer = 0;
  state.reloadDuration = stats.reloadTime;
  state.fireCooldown = 0;

  state.zombies = [];
  state.bullets = [];
  state.particles = [];
  state.floatingTexts = [];

  state.zombiesToSpawn = 0;
  state.zombiesSpawned = 0;
  state.zombiesTotal = 0;
  state.spawnTimer = 0;
  state.spawnInterval = 1.4;

  state.screenShake = 0;
  state.muzzleFlash = 0;
  state.playerAngle = 0;
  state.isPaused = false;
  state.day1Taunting = false;
}
