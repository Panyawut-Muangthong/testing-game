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
    _zombieBuffer: null,
    _zombieBufferLoading: false,
    _zombieBufferFailed: false,
    _zombieHtmlPool: [],
    _activeGroans: 0,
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
        this._ensureZombieHtmlPool();
        this._preloadZombieSound();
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

    _preloadZombieSound() {
        if (this._zombieBuffer || this._zombieBufferLoading || !this.ctx) {
            return;
        }

        // Priority 1: Decode embedded base64 MP3 (works 100% on file:// and http:// with zero CORS/autoplay issues)
        if (typeof window !== 'undefined' && typeof window.ZOMBIE_MP3_BASE64 === 'string' && window.ZOMBIE_MP3_BASE64.length > 0) {
            this._zombieBufferLoading = true;
            try {
                const binary = atob(window.ZOMBIE_MP3_BASE64);
                const bytes = new Uint8Array(binary.length);
                for (let i = 0; i < binary.length; i++) {
                    bytes[i] = binary.charCodeAt(i);
                }
                this.ctx.decodeAudioData(
                    bytes.buffer,
                    (decoded) => {
                        this._zombieBuffer = decoded;
                        this._zombieBufferLoading = false;
                    },
                    () => {
                        this._zombieBufferLoading = false;
                        this._zombieBufferFailed = true;
                        this._ensureZombieHtmlPool();
                    }
                );
                return;
            } catch (e) {
                this._zombieBufferLoading = false;
            }
        }

        if (typeof window !== 'undefined' && window.location && window.location.protocol === 'file:') {
            this._zombieBufferFailed = true;
            this._ensureZombieHtmlPool();
            return;
        }
        if (this._zombieBufferFailed || typeof fetch !== 'function') {
            return;
        }
        this._zombieBufferLoading = true;
        fetch('assets/zombie.mp3')
            .then((res) => {
                if (!res.ok) throw new Error('HTTP ' + res.status);
                return res.arrayBuffer();
            })
            .then((arr) => this.ctx.decodeAudioData(arr))
            .then((decoded) => {
                this._zombieBuffer = decoded;
                this._zombieBufferLoading = false;
            })
            .catch(() => {
                // Likely file:// CORS restriction; fallback to HTMLAudioElement pool
                this._zombieBufferLoading = false;
                this._zombieBufferFailed = true;
                this._ensureZombieHtmlPool();
            });
    },

    _ensureZombieHtmlPool() {
        if (this._zombieHtmlPool.length > 0 || typeof Audio === 'undefined') return;
        for (let i = 0; i < 4; i++) {
            try {
                const a = new Audio('assets/zombie.mp3');
                a.preload = 'auto';
                this._zombieHtmlPool.push({ audio: a, busyUntil: 0 });
            } catch (e) {}
        }
    },

    _getZombieVoiceParams(zombie) {
        const type = zombie.type || 'normal';
        if (typeof zombie._voicePitch !== 'number') {
            if (type === 'boss') {
                zombie._voicePitch = 0.58 + Math.random() * 0.08;
            } else if (type === 'tank') {
                zombie._voicePitch = 0.72 + Math.random() * 0.1;
            } else if (type === 'fast') {
                zombie._voicePitch = 1.22 + Math.random() * 0.18;
            } else {
                zombie._voicePitch = 0.9 + Math.random() * 0.18;
            }
        }

        const pan = this._getPan(zombie.x);

        let distFactor = 0.85;
        if (typeof canvas !== 'undefined' && canvas && canvas.width > 0 && typeof zombie.x === 'number') {
            const fenceX =
                typeof getFenceRect === 'function' ? getFenceRect().x + getFenceRect().w : 140;
            const maxDist = Math.max(1, canvas.width - fenceX);
            const distRatio = Math.max(0, Math.min(1, (zombie.x - fenceX) / maxDist));
            distFactor = 1.0 - distRatio * 0.45;
        }

        const typeVol =
            type === 'boss' ? 1.0 : type === 'tank' ? 0.9 : type === 'fast' ? 0.78 : 0.85;

        return {
            pitch: zombie._voicePitch,
            pan,
            volume: Math.min(1.0, typeVol * distFactor),
            type,
        };
    },

    playZombieGroan3D(zombie) {
        if (!this._canPlaySFX() || !zombie) return;
        if (this._activeGroans >= 4) return;

        if (!this._zombieBuffer && !this._zombieBufferLoading && !this._zombieBufferFailed) {
            this._preloadZombieSound();
        }

        const { pitch, pan, volume } = this._getZombieVoiceParams(zombie);

        // Tier 1: Web Audio API decoded buffer (supports 3D stereo pan, pitch, & random clip slicing)
        if (this._zombieBuffer && this.ctx) {
            const ctx = this.ctx;
            const buf = this._zombieBuffer;
            const clipDur = Math.min(buf.duration, 1.4 + Math.random() * 0.8);
            const maxOffset = Math.max(0, buf.duration - clipDur);
            const offset = maxOffset > 0 ? Math.random() * maxOffset : 0;

            const src = ctx.createBufferSource();
            src.buffer = buf;
            src.playbackRate.setValueAtTime(pitch, ctx.currentTime);

            const gain = ctx.createGain();
            const now = ctx.currentTime;
            const realDur = clipDur / Math.max(0.4, pitch);
            gain.gain.setValueAtTime(0.001, now);
            gain.gain.linearRampToValueAtTime(volume, now + 0.05);
            gain.gain.setValueAtTime(volume, Math.max(now + 0.08, now + realDur - 0.22));
            gain.gain.exponentialRampToValueAtTime(0.001, now + realDur);

            const out = this._createOutputNode(pan);
            src.connect(gain);
            gain.connect(out);

            this._activeGroans += 1;
            src.onended = () => {
                this._activeGroans = Math.max(0, this._activeGroans - 1);
            };
            src.start(now, offset, clipDur);
            return;
        }

        // Tier 2: HTMLAudioElement pool fallback (works even on file:// without CORS)
        this._ensureZombieHtmlPool();
        const nowMs = Date.now();
        const slot = this._zombieHtmlPool.find((s) => nowMs >= s.busyUntil);
        if (slot) {
            const a = slot.audio;
            const clipMs = 1600;
            slot.busyUntil = nowMs + clipMs + 100;
            this._activeGroans += 1;
            try {
                a.preservesPitch = false;
                a.mozPreservesPitch = false;
                a.webkitPreservesPitch = false;
                a.playbackRate = pitch;
                a.volume = Math.max(0.15, Math.min(1, volume));
                if (a.readyState >= 1 && Number.isFinite(a.duration) && a.duration > 1.8) {
                    a.currentTime = Math.random() * (a.duration - 1.6);
                } else {
                    a.currentTime = 0;
                }
                const p = a.play();
                if (p && typeof p.catch === 'function') p.catch(() => {});
                setTimeout(() => {
                    try {
                        a.pause();
                    } catch (e) {}
                    this._activeGroans = Math.max(0, this._activeGroans - 1);
                }, clipMs);
                return;
            } catch (e) {
                this._activeGroans = Math.max(0, this._activeGroans - 1);
            }
        }

        // Tier 3: Procedural synth fallback if asset hasn't loaded yet
        const baseFreq = 115 * pitch;
        const endFreq = 72 * pitch;
        const dur = 0.36;
        const synthVol = 0.16 * (volume / 0.45);
        this._playTone('sawtooth', baseFreq, endFreq, dur, synthVol, pan);
        this._playNoise(dur * 0.85, 'bandpass', baseFreq * 3.5, baseFreq * 2, synthVol * 0.55, pan);
    }
};

window.AudioSys = AudioSys;
