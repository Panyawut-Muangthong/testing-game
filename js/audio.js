// ============================================================
// 3D Spatial Web Audio SFX + Background Music (assets/bgm.mp3)
// ============================================================

const AudioSys = {
    ctx: null,
    bgm: null,
    bgmNormalVolume: 0.28,
    bgmDuckVolume: 0.06,
    _isDucked: false,
    radarTimer: 0,
    groanTimer: 0,
    _noiseBuffer: null,
    bgmEnabled: (() => {
        try {
            const saved = localStorage.getItem('zhd_bgm_enabled');
            return saved !== '0' && saved !== 'false';
        } catch (e) {
            return true;
        }
    })(),
    sfxEnabled: (() => {
        try {
            const saved = localStorage.getItem('zhd_sfx_enabled');
            return saved !== '0' && saved !== 'false';
        } catch (e) {
            return true;
        }
    })(),

    init() {
        try {
            if (!this.ctx && typeof window !== 'undefined') {
                const AudioCtx = window.AudioContext || window.webkitAudioContext;
                if (AudioCtx) {
                    this.ctx = new AudioCtx();
                }
            }
            if (this.ctx && this.ctx.state === 'suspended') {
                this.ctx.resume().catch(() => {});
            }
        } catch (e) {
            // Ignore AudioContext init errors
        }

        this._ensureBGM();
        if (this.bgmEnabled && this.sfxEnabled && this.bgm) {
            this.bgm.volume = this._isDucked ? this.bgmDuckVolume : this.bgmNormalVolume;
            if (typeof state === 'undefined' || !state.isPaused) {
                this.bgm.play().catch(() => {});
            }
        }
    },

    _ensureBGM() {
        if (this.bgm || typeof Audio === 'undefined') return;
        try {
            const audio = new Audio('assets/bgm.mp3');
            audio.loop = true;
            audio.volume = this._isDucked ? this.bgmDuckVolume : this.bgmNormalVolume;
            audio.preload = 'auto';
            this.bgm = audio;
        } catch (e) {
            // Ignore HTMLAudioElement errors
        }
    },

    pauseBGM() {
        if (this.bgm && !this.bgm.paused) {
            try {
                this.bgm.pause();
            } catch (e) {}
        }
    },

    resumeBGM() {
        if (!this.bgmEnabled || !this.sfxEnabled) return;
        this._ensureBGM();
        if (this.bgm) {
            this.bgm.volume = this._isDucked ? this.bgmDuckVolume : this.bgmNormalVolume;
            if (this.bgm.paused) {
                this.bgm.play().catch(() => {});
            }
        }
    },

    duckBGM(isDucked) {
        this._isDucked = Boolean(isDucked);
        if (this.bgm && this.bgmEnabled && this.sfxEnabled) {
            this.bgm.volume = this._isDucked ? this.bgmDuckVolume : this.bgmNormalVolume;
        }
    },

    syncButtons() {
        if (typeof document === 'undefined') return;
        const sfxLabel = this.sfxEnabled ? '🔊 เสียงเกม: เปิด' : '🔇 เสียงเกม: ปิด';
        ['btn-toggle-sfx', 'btn-toggle-sfx-start'].forEach((id) => {
            const btn = document.getElementById(id);
            if (btn) {
                btn.textContent = sfxLabel;
                btn.setAttribute('aria-pressed', String(this.sfxEnabled));
            }
        });

        const bgmLabel = this.bgmEnabled ? '🎵 เพลงพื้นหลัง: เปิด' : '🔇 เพลงพื้นหลัง: ปิด';
        ['btn-toggle-bgm', 'btn-toggle-bgm-start'].forEach((id) => {
            const btn = document.getElementById(id);
            if (btn) {
                btn.textContent = bgmLabel;
                btn.setAttribute('aria-pressed', String(this.bgmEnabled));
            }
        });
    },

    toggleBGM() {
        this.bgmEnabled = !this.bgmEnabled;
        try {
            localStorage.setItem('zhd_bgm_enabled', this.bgmEnabled ? '1' : '0');
        } catch (e) {}

        this.syncButtons();

        if (this.bgmEnabled && this.sfxEnabled) {
            this.resumeBGM();
            if (typeof AccessibilitySys !== 'undefined' && AccessibilitySys.announceSR) {
                AccessibilitySys.announceSR('เปิดเพลงพื้นหลังแล้ว');
            }
        } else {
            this.pauseBGM();
            if (typeof AccessibilitySys !== 'undefined' && AccessibilitySys.announceSR) {
                AccessibilitySys.announceSR('ปิดเพลงพื้นหลังแล้ว');
            }
        }
        return this.bgmEnabled;
    },

    toggleSFX() {
        this.sfxEnabled = !this.sfxEnabled;
        try {
            localStorage.setItem('zhd_sfx_enabled', this.sfxEnabled ? '1' : '0');
        } catch (e) {}

        this.syncButtons();

        if (this.sfxEnabled) {
            this.init();
            this.playCoin();
            if (typeof AccessibilitySys !== 'undefined' && AccessibilitySys.announceSR) {
                AccessibilitySys.announceSR('เปิดเสียงเกมแล้ว');
            }
        } else {
            this.pauseBGM();
            if (typeof AccessibilitySys !== 'undefined' && AccessibilitySys.announceSR) {
                AccessibilitySys.announceSR('ปิดเสียงเกมแล้ว');
            }
        }
        return this.sfxEnabled;
    },

    _canPlaySFX() {
        if (!this.sfxEnabled) return false;
        if (!this.ctx) this.init();
        if (!this.ctx) return false;
        if (this.ctx.state === 'suspended') {
            this.ctx.resume().catch(() => {});
        }
        return true;
    },

    _getNoiseBuffer() {
        if (this._noiseBuffer || !this.ctx) return this._noiseBuffer;
        const sampleRate = this.ctx.sampleRate;
        const length = Math.floor(sampleRate * 0.6);
        const buffer = this.ctx.createBuffer(1, length, sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < length; i++) {
            data[i] = Math.random() * 2 - 1;
        }
        this._noiseBuffer = buffer;
        return buffer;
    },

    _getPan(x) {
        if (typeof x !== 'number' || Number.isNaN(x)) return 0;
        const width =
            typeof canvas !== 'undefined' && canvas && canvas.width > 0
                ? canvas.width
                : 800;
        const centerX = width / 2;
        const pan = (x - centerX) / (width / 2);
        return Math.max(-0.95, Math.min(0.95, pan));
    },

    _createOutputNode(pan = 0) {
        if (!this.ctx) return null;
        if (typeof this.ctx.createStereoPanner === 'function') {
            const panner = this.ctx.createStereoPanner();
            panner.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), this.ctx.currentTime);
            panner.connect(this.ctx.destination);
            return panner;
        }
        return this.ctx.destination;
    },

    _playNoise(duration, filterType, startFreq, endFreq, gainLevel, pan = 0) {
        const ctx = this.ctx;
        const buffer = this._getNoiseBuffer();
        if (!ctx || !buffer) return;

        const now = ctx.currentTime;
        const src = ctx.createBufferSource();
        src.buffer = buffer;

        const filter = ctx.createBiquadFilter();
        filter.type = filterType;
        filter.frequency.setValueAtTime(startFreq, now);
        if (endFreq !== startFreq) {
            filter.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
        }

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(gainLevel, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

        const out = this._createOutputNode(pan);
        src.connect(filter);
        filter.connect(gain);
        gain.connect(out);

        src.start(now);
        src.stop(now + duration);
    },

    _playTone(type, startFreq, endFreq, duration, gainLevel, pan = 0, delay = 0) {
        const ctx = this.ctx;
        if (!ctx) return;

        const now = ctx.currentTime + delay;
        const osc = ctx.createOscillator();
        osc.type = type;
        osc.frequency.setValueAtTime(startFreq, now);
        if (endFreq !== startFreq) {
            osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
        }

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(gainLevel, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

        const out = this._createOutputNode(pan);
        osc.connect(gain);
        gain.connect(out);

        osc.start(now);
        osc.stop(now + duration);
    },

    playShoot(isTurret = false, weaponId = 'pistol') {
        if (!this._canPlaySFX()) return;

        if (isTurret) {
            this._playTone('square', 640, 180, 0.07, 0.08, 0);
            this._playNoise(0.06, 'bandpass', 1800, 600, 0.09, 0);
            return;
        }

        switch (weaponId) {
            case 'shotgun':
                this._playTone('sawtooth', 160, 42, 0.22, 0.28, 0);
                this._playNoise(0.24, 'lowpass', 2200, 260, 0.34, 0);
                break;
            case 'rifle':
                this._playTone('triangle', 320, 90, 0.09, 0.16, 0);
                this._playNoise(0.09, 'bandpass', 2600, 750, 0.2, 0);
                break;
            case 'sniper':
                this._playTone('sawtooth', 240, 38, 0.32, 0.32, 0);
                this._playNoise(0.35, 'highpass', 900, 220, 0.32, 0);
                this._playTone('sine', 95, 32, 0.28, 0.24, 0);
                break;
            case 'pistol':
            default:
                this._playTone('triangle', 280, 75, 0.11, 0.18, 0);
                this._playNoise(0.1, 'bandpass', 2000, 500, 0.2, 0);
                break;
        }
    },

    playHit() {
        if (!this._canPlaySFX()) return;
        this._playTone('sine', 190, 65, 0.08, 0.14, 0);
        this._playNoise(0.05, 'lowpass', 900, 200, 0.1, 0);
    },

    playCoin() {
        if (!this._canPlaySFX()) return;
        this._playTone('sine', 987.77, 987.77, 0.07, 0.12, 0, 0);
        this._playTone('sine', 1318.51, 1318.51, 0.14, 0.12, 0, 0.06);
    },

    playKill(isBoss = false, x) {
        if (!this._canPlaySFX()) return;
        const pan = this._getPan(x);
        if (isBoss) {
            this._playTone('triangle', 261.63, 261.63, 0.16, 0.18, pan, 0);
            this._playTone('sine', 392.0, 392.0, 0.18, 0.16, pan, 0.06);
            this._playTone('sine', 523.25, 523.25, 0.24, 0.18, pan, 0.12);
            this._playTone('triangle', 659.25, 659.25, 0.3, 0.14, pan, 0.18);
        } else {
            this._playTone('sine', 783.99, 783.99, 0.07, 0.12, pan, 0);
            this._playTone('sine', 1046.5, 1046.5, 0.12, 0.13, pan, 0.05);
        }
    },

    playLowAmmo() {
        if (!this._canPlaySFX()) return;
        this._playTone('square', 1100, 820, 0.035, 0.06, 0, 0);
        this._playTone('square', 880, 660, 0.04, 0.06, 0, 0.07);
    },

    playBossAlert() {
        if (!this._canPlaySFX()) return;
        this._playTone('sawtooth', 220, 145, 0.22, 0.24, 0, 0);
        this._playTone('square', 440, 330, 0.18, 0.14, 0, 0.02);
        this._playTone('sawtooth', 240, 130, 0.28, 0.26, 0, 0.24);
        this._playTone('square', 480, 310, 0.22, 0.16, 0, 0.26);
    },

    playDryFire() {
        if (!this._canPlaySFX()) return;
        this._playTone('square', 920, 420, 0.035, 0.08, 0);
    },

    playReloadStart() {
        if (!this._canPlaySFX()) return;
        this._playTone('triangle', 420, 240, 0.06, 0.12, 0, 0);
        this._playNoise(0.05, 'bandpass', 1500, 900, 0.08, 0);
    },

    playReloadComplete() {
        if (!this._canPlaySFX()) return;
        this._playTone('triangle', 520, 780, 0.06, 0.14, 0, 0);
        this._playTone('square', 840, 1080, 0.07, 0.1, 0, 0.07);
    },

    playFenceDamage(x, y) {
        if (!this._canPlaySFX()) return;
        const pan = this._getPan(x);
        this._playTone('triangle', 150, 55, 0.14, 0.22, pan);
        this._playNoise(0.12, 'lowpass', 1200, 260, 0.2, pan);
    },

    playFenceBreak(x, y) {
        if (!this._canPlaySFX()) return;
        const pan = this._getPan(x);
        this._playTone('sawtooth', 140, 34, 0.35, 0.3, pan);
        this._playNoise(0.38, 'bandpass', 1600, 180, 0.35, pan);
    },

    playHouseDamage() {
        if (!this._canPlaySFX()) return;
        this._playTone('sawtooth', 120, 45, 0.25, 0.28, 0, 0);
        this._playTone('sine', 330, 220, 0.18, 0.14, 0, 0.04);
    },

    playRadarPing(proximity = 0.5, x, y) {
        if (!this._canPlaySFX()) return;
        const prox = Math.max(0, Math.min(1, proximity));
        const pan = this._getPan(x);
        const freq = 520 + prox * 580;
        const vol = 0.04 + prox * 0.12;
        this._playTone('sine', freq, freq * 0.92, 0.14, vol, pan);
    },

    playZombieGroan3D(zombie) {
        if (!this._canPlaySFX() || !zombie) return;
        const pan = this._getPan(zombie.x);

        let distFactor = 0.7;
        if (typeof canvas !== 'undefined' && canvas && canvas.height > 0 && typeof zombie.y === 'number') {
            const houseTop =
                typeof getHouseRect === 'function' ? getHouseRect().y : canvas.height - 80;
            const distRatio = Math.max(0, Math.min(1, (houseTop - zombie.y) / Math.max(1, houseTop)));
            distFactor = 1.0 - distRatio * 0.65;
        }

        const type = zombie.type || 'normal';
        let baseFreq = 115 + Math.random() * 25;
        let endFreq = 72;
        let dur = 0.36;
        let vol = 0.13 * distFactor;

        if (type === 'boss') {
            baseFreq = 70 + Math.random() * 14;
            endFreq = 42;
            dur = 0.55;
            vol = 0.22 * distFactor;
        } else if (type === 'tank') {
            baseFreq = 84 + Math.random() * 16;
            endFreq = 50;
            dur = 0.45;
            vol = 0.17 * distFactor;
        } else if (type === 'fast') {
            baseFreq = 180 + Math.random() * 40;
            endFreq = 120;
            dur = 0.25;
            vol = 0.11 * distFactor;
        }

        this._playTone('sawtooth', baseFreq, endFreq, dur, vol, pan);
        this._playNoise(dur * 0.85, 'bandpass', baseFreq * 3.5, baseFreq * 2, vol * 0.55, pan);
    }
};

window.AudioSys = AudioSys;
