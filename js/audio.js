/* =========================================================
   Lab Maya Hukum Ohm — audio.js (Tahap 3E)
   SFX sintetis 100% offline via Web Audio API + Mute aman
   ========================================================= */
(() => {
  "use strict";

  let ctx = null;
  let muted = false;
  let activeTimers = [];

  function clearPendingTimers() {
    for (let i = 0; i < activeTimers.length; i += 1) {
      clearTimeout(activeTimers[i]);
    }
    activeTimers = [];
  }

  function schedule(fn, delayMs) {
    const id = setTimeout(() => {
      activeTimers = activeTimers.filter((item) => item !== id);
      if (!muted) fn();
    }, delayMs);
    activeTimers.push(id);
  }

  function ensureContext() {
    if (muted) return null;
    try {
      if (!ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        ctx = new AudioCtx();
      }
      if (ctx.state === "suspended" && typeof ctx.resume === "function") {
        const res = ctx.resume();
        if (res && typeof res.catch === "function") {
          res.catch(() => {});
        }
      }
      return ctx;
    } catch (err) {
      return null;
    }
  }

  function playTone(freq, durationSec, type, peakGain) {
    if (muted) return;
    const audio = ensureContext();
    if (!audio) return;

    try {
      const now = audio.currentTime;
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      const dur = Math.max(0.03, Number(durationSec) || 0.1);
      const level = Math.max(0.005, Math.min(0.18, Number(peakGain) || 0.06));

      osc.type = type || "sine";
      osc.frequency.setValueAtTime(freq, now);

      gain.gain.setValueAtTime(0.0008, now);
      gain.gain.linearRampToValueAtTime(level, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);

      osc.connect(gain);
      gain.connect(audio.destination);

      osc.start(now);
      osc.stop(now + dur + 0.015);
    } catch (err) {
      // Abaikan bila perangkat membatasi output audio
    }
  }

  function playCompleteFanfare() {
    if (muted) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      schedule(() => playTone(freq, idx === 3 ? 0.24 : 0.13, "triangle", 0.065), idx * 95);
    });
  }

  window.LabAudio = {
    setMuted(val) {
      muted = Boolean(val);
      if (muted) clearPendingTimers();
    },

    isMuted() {
      return muted;
    },

    click() {
      playTone(540, 0.055, "triangle", 0.045);
    },

    correct() {
      playTone(523.25, 0.095, "sine", 0.065);
      schedule(() => playTone(659.25, 0.16, "sine", 0.065), 85);
    },

    wrong() {
      playTone(235, 0.14, "sawtooth", 0.038);
      schedule(() => playTone(195, 0.16, "triangle", 0.045), 110);
    },

    finish: playCompleteFanfare,
    complete: playCompleteFanfare
  };
})();
