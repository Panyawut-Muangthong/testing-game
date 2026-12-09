// ============================================================
// Accessibility & Haptic Feedback System (Thai TTS + Vibration)
// ============================================================

const HapticSys = {
    vibrate(pattern) {
        try {
            if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
                navigator.vibrate(pattern);
            }
        } catch (e) {
            // Ignore vibration errors on unsupported browsers/devices
        }
    },
    light() {
        this.vibrate(15);
    },
    medium() {
        this.vibrate(35);
    },
    heavy() {
        this.vibrate([50, 30, 70]);
    },
    damage() {
        this.vibrate([80, 40, 80]);
    }
};

const AccessibilitySys = {
    ttsEnabled: (() => {
        try {
            const saved = localStorage.getItem('zhd_tts_enabled');
            return saved !== '0' && saved !== 'false';
        } catch (e) {
            return true;
        }
    })(),
    autoAimEnabled: (() => {
        try {
            const saved = localStorage.getItem('zhd_auto_aim');
            return saved !== '0' && saved !== 'false';
        } catch (e) {
            return true;
        }
    })(),
    lastHpWarnTime: 0,
    _activeUtterance: null,

    announceSR(text) {
        if (!text || typeof document === 'undefined') return;
        const el = document.getElementById('sr-announcer');
        if (el) {
            el.textContent = '';
            // Microtask/timeout ensures screen readers re-announce identical strings
            setTimeout(() => {
                el.textContent = text;
            }, 10);
        }
    },

    syncButtons() {
        if (typeof document === 'undefined') return;
        const ttsLabel = this.ttsEnabled ? '🗣️ เสียงพากย์: เปิด' : '🔇 เสียงพากย์: ปิด';
        ['btn-toggle-tts', 'btn-toggle-tts-start'].forEach((id) => {
            const btn = document.getElementById(id);
            if (btn) {
                btn.textContent = ttsLabel;
                btn.setAttribute('aria-pressed', String(this.ttsEnabled));
            }
        });

        const aimLabel = this.autoAimEnabled ? '🎯 เล็งอัตโนมัติ: เปิด' : '🎯 เล็งอัตโนมัติ: ปิด';
        ['btn-toggle-aim', 'btn-toggle-aim-start'].forEach((id) => {
            const btn = document.getElementById(id);
            if (btn) {
                btn.textContent = aimLabel;
                btn.setAttribute('aria-pressed', String(this.autoAimEnabled));
            }
        });
    },

    toggleAutoAim() {
        this.autoAimEnabled = !this.autoAimEnabled;
        try {
            localStorage.setItem('zhd_auto_aim', this.autoAimEnabled ? '1' : '0');
        } catch (e) {}
        this.syncButtons();
        this.speak(
            this.autoAimEnabled
                ? 'เปิดเล็งอัตโนมัติแล้ว แตะตรงไหนก็ยิงโดนตัวใกล้สุด'
                : 'ปิดเล็งอัตโนมัติแล้ว ยิงตามตำแหน่งที่แตะ',
            true
        );
        return this.autoAimEnabled;
    },

    toggleTTS() {
        this.ttsEnabled = !this.ttsEnabled;
        try {
            localStorage.setItem('zhd_tts_enabled', this.ttsEnabled ? '1' : '0');
        } catch (e) {
            // Ignore storage errors
        }
        this.syncButtons();

        if (!this.ttsEnabled) {
            if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
                try {
                    window.speechSynthesis.cancel();
                } catch (e) {}
            }
            this.announceSR('ปิดเสียงพากย์แล้ว');
        } else {
            this.speak('เปิดเสียงพากย์แล้ว', true);
        }
        return this.ttsEnabled;
    },

    speak(text, interrupt = false, options = {}) {
        if (!text) {
            if (typeof options.onEnd === 'function') options.onEnd();
            return;
        }

        this.announceSR(text);

        if (!this.ttsEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) {
            if (typeof options.onEnd === 'function') options.onEnd();
            return;
        }

        try {
            const synth = window.speechSynthesis;
            if (interrupt) {
                synth.cancel();
            }

            const utter = new SpeechSynthesisUtterance(text);
            utter.lang = options.lang || 'th-TH';
            utter.rate = options.rate !== undefined ? options.rate : 1.15;
            utter.pitch = options.pitch !== undefined ? options.pitch : 1.0;
            utter.volume = options.volume !== undefined ? options.volume : 1.0;

            const voices = synth.getVoices ? synth.getVoices() : [];
            const thaiVoice = voices.find((v) => v.lang && v.lang.toLowerCase().startsWith('th'));
            if (thaiVoice) {
                utter.voice = thaiVoice;
            }

            let finished = false;
            let fallbackTimer = null;
            const finishOnce = () => {
                if (finished) return;
                finished = true;
                if (fallbackTimer) clearTimeout(fallbackTimer);
                if (this._activeUtterance === utter) {
                    this._activeUtterance = null;
                }
                if (typeof AudioSys !== 'undefined' && typeof AudioSys.duckBGM === 'function') {
                    AudioSys.duckBGM(false);
                }
                if (typeof options.onEnd === 'function') {
                    options.onEnd();
                }
            };

            utter.onend = finishOnce;
            utter.onerror = finishOnce;

            const timeoutMs = options.timeoutMs || 7000;
            fallbackTimer = setTimeout(finishOnce, timeoutMs);

            // Duck BGM while speaking so Thai TTS is clear
            if (typeof AudioSys !== 'undefined' && typeof AudioSys.duckBGM === 'function') {
                AudioSys.duckBGM(true);
            }

            // Keep reference to prevent GC before onend fires in some browsers
            this._activeUtterance = utter;
            synth.speak(utter);
        } catch (e) {
            if (typeof options.onEnd === 'function') {
                options.onEnd();
            }
        }
    },

    playDayOneTaunt(onFinished) {
        const cb = typeof onFinished === 'function' ? onFinished : () => {};
        const taunt = 'วันที่หนึ่ง! ฝูงซอมบี้กำลังบุกมาแล้ว เตรียมตัวปกป้องบ้านให้ดี!';

        if (!this.ttsEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) {
            this.announceSR(taunt);
            cb();
            return;
        }

        this.speak(taunt, true, {
            rate: 1.1,
            pitch: 1.0,
            timeoutMs: 4500,
            onEnd: cb
        });
    },

    announceStatus() {
        if (typeof state === 'undefined' || !state) {
            this.speak('ยังไม่มีข้อมูลสถานะเกมในขณะนี้', true);
            return;
        }

        const hp = Math.max(0, Math.ceil(state.hp || 0));
        const maxHp = Math.ceil(state.maxHp || 100);
        const fence = Math.max(0, Math.ceil(state.fenceHp || 0));
        const zombiesLeft = Array.isArray(state.zombies)
            ? state.zombies.length + (state.zombiesRemainingToSpawn || 0)
            : 0;

        let weaponName = state.activeWeapon || 'ปืนพก';
        let maxMag = state.maxAmmo || 12;
        if (typeof getActiveWeaponStats === 'function') {
            const stats = getActiveWeaponStats();
            if (stats) {
                if (stats.name) weaponName = stats.name;
                if (stats.mag) maxMag = stats.mag;
            }
        } else if (typeof WEAPON_DEFS !== 'undefined' && WEAPON_DEFS[state.activeWeapon]) {
            weaponName = WEAPON_DEFS[state.activeWeapon].name || weaponName;
        }

        const ammo = state.ammo !== undefined ? state.ammo : 0;
        const money = state.money !== undefined ? state.money : 0;
        const day = state.day !== undefined ? state.day : 1;

        let closestInfo = '';
        if (Array.isArray(state.zombies) && state.zombies.length > 0) {
            let closest = state.zombies[0];
            for (let i = 1; i < state.zombies.length; i++) {
                if ((state.zombies[i].y || 0) > (closest.y || 0)) {
                    closest = state.zombies[i];
                }
            }
            const typeMap = {
                boss: 'บอส',
                fast: 'ตัววิ่ง',
                tank: 'ตัวถัง',
                normal: 'ทั่วไป'
            };
            const typeLabel = typeMap[closest.type] || 'ทั่วไป';
            closestInfo = `, ตัวใกล้สุดเป็นซอมบี้${typeLabel}`;
        }

        const aimStatus = this.autoAimEnabled ? 'เปิด' : 'ปิด';

        const summary =
            `วันที่ ${day}, ` +
            `เลือดบ้าน ${hp} จาก ${maxHp}, ` +
            `รั้ว ${fence}, ` +
            `ซอมบี้เหลือ ${zombiesLeft} ตัว${closestInfo}, ` +
            `อาวุธ ${weaponName} กระสุน ${ammo} จาก ${maxMag}, ` +
            `เล็งอัตโนมัติ${aimStatus}, ` +
            `เงิน ${money} บาท`;

        this.speak(summary, true);
    }
};

window.HapticSys = HapticSys;
window.AccessibilitySys = AccessibilitySys;
