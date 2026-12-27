/* =========================================================
   Lab Maya Hukum Ohm — simulation.js (Tahap 3C) 
   Engine simulasi fisika, SVG interaktif & grafik I-V Canvas
   ========================================================= */
(() => {
  "use strict";

  const RESISTANCE_MIN = 5;
  const RESISTANCE_MAX = 100;
  const RESISTANCE_STEP = 5;
  const VOLTAGE_MIN = 0;
  const VOLTAGE_MAX = 24;
  const VOLTAGE_STEP = 0.5;
  const LAMP_TEMP_COEFF = 0.055; // koefisien kenaikan hambatan filamen (V^-1)
  const STORAGE_KEY_OBS = "labOhm_observations";

  const BAND_COLORS = [
    "#111827", // 0 hitam
    "#78350f", // 1 cokelat
    "#dc2626", // 2 merah
    "#ea580c", // 3 oranye
    "#eab308", // 4 kuning
    "#16a34a", // 5 hijau
    "#2563eb", // 6 biru
    "#7c3aed", // 7 ungu
    "#64748b", // 8 abu-abu
    "#f8fafc"  // 9 putih
  ];

  const SCENARIOS = {
    s1: {
      id: "s1",
      label: "Skenario 1: R Tetap",
      shortName: "R tetap, V berubah",
      tip: "Kunci R = 20 Ω, ubah V bertahap (4 → 8 → 12 → 16 V), lalu tekan Catat ke LKPD untuk membuktikan I ∝ V.",
      preset: { loadType: "resistor", resistance: 20, voltage: 4, switchClosed: true }
    },
    s2: {
      id: "s2",
      label: "Skenario 2: V Tetap",
      shortName: "V tetap, R berubah",
      tip: "Pertahankan V = 12 V, naikkan R bertahap (10 → 20 → 40 → 60 Ω), lalu amati penurunan arus I dan daya P.",
      preset: { loadType: "variable", resistance: 10, voltage: 12, switchClosed: true }
    },
    s3: {
      id: "s3",
      label: "Skenario 3: Ohmik vs Non-Ohmik",
      shortName: "Ohmik vs Lampu Pijar",
      tip: "Geser V dari rendah ke tinggi pada Lampu Pijar. Bandingkan kurva oranye dengan garis biru putus-putus resistor ideal.",
      preset: { loadType: "lamp", resistance: 20, voltage: 6, switchClosed: true }
    }
  };

  const LOAD_META = {
    resistor: { label: "Resistor Karbon", short: "Resistor", isOhmic: true },
    variable: { label: "Resistor Variabel", short: "Rheostat", isOhmic: true },
    lamp: { label: "Lampu Pijar", short: "Lampu Pijar", isOhmic: false }
  };

  let app = null;
  let root = null;
  let activeScenario = "s1";
  let flowMode = "conventional"; // "conventional" | "electron"
  let animFrameId = null;
  let lastFrameTime = 0;
  let dashOffset = 0;
  let lastOverloadState = "normal";
  let reducedMotion = false;
  let resizeBound = false;

  /* ---------- Helper Format & Perhitungan Fisika ---------- */
  function fmt(num, digits = 1) {
    return Number(num).toFixed(digits).replace(".", ",");
  }

  function clamp(val, min, max) {
    return Math.min(max, Math.max(min, val));
  }

  function getEffectiveResistance(loadType, rNominal, vSource) {
    const base = Math.max(1, Number(rNominal) || 20);
    if (loadType === "lamp") {
      return base * (1 + LAMP_TEMP_COEFF * Math.max(0, vSource));
    }
    return base;
  }

  function computeMetrics(sim) {
    const vSource = clamp(Number(sim.voltage) || 0, VOLTAGE_MIN, VOLTAGE_MAX);
    const rNominal = clamp(Number(sim.resistance) || 20, RESISTANCE_MIN, RESISTANCE_MAX);
    const rEff = getEffectiveResistance(sim.loadType, rNominal, vSource);

    if (!sim.switchClosed) {
      return {
        vSource,
        vLoad: 0,
        rNominal,
        rEffective: rEff,
        currentA: 0,
        currentMa: 0,
        powerW: 0,
        status: "open"
      };
    }

    const currentA = vSource / rEff;
    const powerW = vSource * currentA;
    let status = "normal";
    if (powerW > 50 || currentA >= 3.5) {
      status = "overload";
    } else if (powerW > 20 || currentA > 2.5) {
      status = "warning";
    } else if (vSource === 0) {
      status = "zero";
    }

    return {
      vSource,
      vLoad: vSource,
      rNominal,
      rEffective: rEff,
      currentA,
      currentMa: currentA * 1000,
      powerW,
      status
    };
  }

  function getResistorBands(ohms) {
    const r = clamp(Math.round(ohms), 5, 100);
    let d1, d2, multColor;
    if (r < 10) {
      // contoh: 5 Ω = 50 × 0,1 (emas)
      d1 = r;
      d2 = 0;
      multColor = "#ca8a04";
    } else if (r < 100) {
      // contoh: 20 Ω = 20 × 1 (hitam)
      d1 = Math.floor(r / 10);
      d2 = r % 10;
      multColor = BAND_COLORS[0];
    } else {
      // 100 Ω = 10 × 10 (cokelat)
      d1 = 1;
      d2 = 0;
      multColor = BAND_COLORS[1];
    }
    return [BAND_COLORS[d1], BAND_COLORS[d2], multColor, "#ca8a04"];
  }

  function getAmmeterScaleMax(currentA) {
    if (currentA <= 1.0) return 1.0;
    if (currentA <= 2.5) return 2.5;
    return 5.0;
  }

  /* ---------- Render Kerangka Layar Simulasi ---------- */
  function buildMarkup() {
    if (!root) return;

    root.innerHTML = `
      <div class="sim-top-strip">
        <div class="scenario-pills" role="group" aria-label="Pilih skenario eksplorasi">
          ${Object.values(SCENARIOS).map((sc) => `
            <button
              type="button"
              class="scenario-btn ${sc.id === activeScenario ? "is-active" : ""}"
              data-scenario="${sc.id}"
            >${app.escapeHtml(sc.label)}</button>
          `).join("")}
        </div>
        <div class="scenario-tip" id="sim-scenario-tip" aria-live="polite"></div>
      </div>

      <div class="sim-workspace">
        <!-- Kolom Kiri: Papan Rangkaian SVG + Pembacaan Digital -->
        <div class="sim-left-col">
          <div class="card circuit-card">
            <div class="circuit-toolbar">
              <span class="circuit-caption">Rangkaian Pengujian Hukum Ohm</span>
              <div class="flow-toggle" role="group" aria-label="Mode arah aliran muatan">
                <button type="button" class="mini-pill is-active" data-flow="conventional">Arus (+ → −)</button>
                <button type="button" class="mini-pill" data-flow="electron">Elektron (− → +)</button>
              </div>
            </div>

            <svg viewBox="0 0 560 318" class="circuit-svg" id="sim-circuit-svg" role="img" aria-label="Skema rangkaian listrik interaktif Hukum Ohm">
              <defs>
                <pattern id="simLabGrid" width="24" height="24" patternUnits="userSpaceOnUse">
                  <path d="M 24 0 L 0 0 0 24" fill="none" stroke="#e2e8f0" stroke-width="1"/>
                </pattern>
                <radialGradient id="lampGlowGrad" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stop-color="#fef08a" stop-opacity="0.95"/>
                  <stop offset="45%" stop-color="#facc15" stop-opacity="0.45"/>
                  <stop offset="100%" stop-color="#f59e0b" stop-opacity="0"/>
                </radialGradient>
                <radialGradient id="heatGlowGrad" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stop-color="#ef4444" stop-opacity="0.65"/>
                  <stop offset="100%" stop-color="#f97316" stop-opacity="0"/>
                </radialGradient>
              </defs>

              <!-- Latar Meja Lab -->
              <rect x="0" y="0" width="560" height="318" rx="14" fill="#f8fafc"/>
              <rect x="0" y="0" width="560" height="318" rx="14" fill="url(#simLabGrid)"/>

              <!-- Kabel Utama (Loop Seri) -->
              <path d="M 88 102 V 58 H 488 V 252 H 88 V 208" fill="none" stroke="#334155" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"/>
              <path d="M 88 102 V 58 H 488 V 252 H 88 V 208" fill="none" stroke="#475569" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/>

              <!-- Animasi Partikel Arus / Elektron -->
              <path
                id="sim-flow-path"
                d="M 88 102 V 58 H 488 V 252 H 88 V 208"
                fill="none"
                stroke="#facc15"
                stroke-width="4.5"
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-dasharray="1 24"
                stroke-dashoffset="0"
              />

              <!-- Panah Penunjuk Arah pada Kabel Kanan & Atas -->
              <polygon id="sim-dir-top" points="145,51 157,58 145,65" fill="#0369a1"/>
              <polygon id="sim-dir-right" points="481,150 488,162 495,150" fill="#0369a1"/>

              <!-- Cabang Paralel Voltmeter -->
              <path d="M 240 252 V 164 H 296 M 364 164 H 420 V 252" fill="none" stroke="#d97706" stroke-width="4" stroke-linejoin="round"/>
              <circle cx="240" cy="252" r="5.5" fill="#d97706" stroke="#ffffff" stroke-width="1.5"/>
              <circle cx="420" cy="252" r="5.5" fill="#d97706" stroke="#ffffff" stroke-width="1.5"/>
              <text x="428" y="210" fill="#92400e" font-size="11" font-weight="800">Paralel</text>

              <!-- Catu Daya DC (Kiri) -->
              <g id="sim-svg-source" class="svg-clickable" role="button" tabindex="0" aria-label="Catu daya DC. Sentuh untuk fokus ke pengaturan tegangan.">
                <rect x="24" y="102" width="128" height="106" rx="14" fill="#0f172a" stroke="#38bdf8" stroke-width="3"/>
                <text x="88" y="124" text-anchor="middle" fill="#bae6fd" font-size="10.5" font-weight="800" letter-spacing="0.5">CATU DAYA DC</text>
                <rect x="38" y="133" width="100" height="36" rx="7" fill="#020617" stroke="#0ea5e9" stroke-width="1.8"/>
                <text id="sim-svg-psu-val" x="88" y="157" text-anchor="middle" fill="#38bdf8" font-size="19" font-weight="800">12,0 V</text>
                <text x="88" y="186" text-anchor="middle" fill="#cbd5e1" font-size="10" font-weight="700">Tegangan Sumber</text>
                <circle cx="88" cy="102" r="6" fill="#ef4444" stroke="#ffffff" stroke-width="1.5"/>
                <circle cx="88" cy="208" r="6" fill="#64748b" stroke="#ffffff" stroke-width="1.5"/>
                <text x="103" y="96" fill="#b91c1c" font-size="15" font-weight="900">+</text>
                <text x="103" y="227" fill="#334155" font-size="17" font-weight="900">−</text>
              </g>

              <!-- Amperemeter Analog (Atas - Seri) -->
              <g id="sim-svg-ammeter" aria-label="Amperemeter terpasang seri">
                <circle cx="212" cy="58" r="34" fill="#ffffff" stroke="#0369a1" stroke-width="4"/>
                <!-- Busur Skala (pivot 212, 72, r=23, -150 s.d. -30 deg) -->
                <path d="M 192.1 60.5 A 23 23 0 0 1 231.9 60.5" fill="none" stroke="#94a3b8" stroke-width="2"/>
                <path d="M 224 52.3 A 23 23 0 0 1 231.9 60.5" fill="none" stroke="#dc2626" stroke-width="2.5"/>
                <text x="190" y="72" text-anchor="middle" fill="#475569" font-size="8.5" font-weight="700">0</text>
                <text id="sim-ammeter-max-lbl" x="234" y="72" text-anchor="middle" fill="#475569" font-size="8.5" font-weight="700">1</text>
                <line id="sim-ammeter-needle" x1="212" y1="72" x2="212" y2="48" stroke="#dc2626" stroke-width="2.6" stroke-linecap="round" transform="rotate(0 212 72)"/>
                <circle cx="212" cy="72" r="3.5" fill="#0f172a"/>
                <text x="212" y="84" text-anchor="middle" fill="#0369a1" font-size="13" font-weight="900">A</text>
                <rect x="174" y="99" width="76" height="22" rx="6" fill="#0c4a6e"/>
                <text id="sim-svg-ammeter-val" x="212" y="114" text-anchor="middle" fill="#fde047" font-size="11.5" font-weight="800">0,60 A</text>
                <text x="212" y="133" text-anchor="middle" fill="#0369a1" font-size="10.5" font-weight="800">Seri</text>
              </g>

              <!-- Sakelar Interaktif (Atas Kanan) -->
              <g id="sim-svg-switch" class="svg-clickable" role="button" tabindex="0" aria-label="Sakelar rangkaian: sentuh untuk membuka atau menutup">
                <rect x="336" y="20" width="112" height="72" rx="12" fill="rgba(255,255,255,0.01)"/>
                <rect x="358" y="49" width="68" height="18" fill="#f8fafc"/>
                <circle cx="358" cy="58" r="6.5" fill="#ffffff" stroke="#0f172a" stroke-width="2.5"/>
                <circle cx="426" cy="58" r="6.5" fill="#ffffff" stroke="#0f172a" stroke-width="2.5"/>
                <line id="sim-switch-blade" x1="358" y1="58" x2="426" y2="58" stroke="#16a34a" stroke-width="6" stroke-linecap="round"/>
                <rect id="sim-switch-pill" x="352" y="72" width="80" height="20" rx="10" fill="#dcfce7" stroke="#15803d" stroke-width="1.2"/>
                <text id="sim-switch-lbl" x="392" y="86" text-anchor="middle" fill="#15803d" font-size="10" font-weight="800">SAKELAR: ON</text>
              </g>

              <!-- Voltmeter Analog (Tengah - Paralel) -->
              <g id="sim-svg-voltmeter" aria-label="Voltmeter terpasang paralel">
                <rect x="292" y="102" width="76" height="22" rx="6" fill="#92400e"/>
                <text id="sim-svg-voltmeter-val" x="330" y="117" text-anchor="middle" fill="#fef08a" font-size="11.5" font-weight="800">12,0 V</text>
                <circle cx="330" cy="164" r="34" fill="#ffffff" stroke="#d97706" stroke-width="4"/>
                <path d="M 310.1 152.5 A 23 23 0 0 1 349.9 152.5" fill="none" stroke="#94a3b8" stroke-width="2"/>
                <text x="308" y="164" text-anchor="middle" fill="#475569" font-size="8.5" font-weight="700">0</text>
                <text x="352" y="164" text-anchor="middle" fill="#475569" font-size="8.5" font-weight="700">24</text>
                <line id="sim-voltmeter-needle" x1="330" y1="178" x2="330" y2="154" stroke="#b45309" stroke-width="2.6" stroke-linecap="round" transform="rotate(0 330 178)"/>
                <circle cx="330" cy="178" r="3.5" fill="#0f172a"/>
                <text x="330" y="190" text-anchor="middle" fill="#92400e" font-size="13" font-weight="900">V</text>
              </g>

              <!-- Beban Interaktif (Bawah): Resistor / Rheostat / Lampu -->
              <g id="sim-svg-load" class="svg-clickable" role="button" tabindex="0" aria-label="Beban listrik: sentuh untuk mengganti jenis beban">
                <rect x="262" y="216" width="136" height="72" rx="12" fill="rgba(255,255,255,0.01)"/>

                <!-- Efek Pijar Panas (Resistors Overload) -->
                <ellipse id="sim-resistor-heat" cx="330" cy="252" rx="68" ry="30" fill="url(#heatGlowGrad)" opacity="0"/>

                <!-- 1. Resistor Karbon 4 Pita -->
                <g id="sim-load-resistor">
                  <rect x="278" y="234" width="104" height="36" rx="11" fill="#fde68a" stroke="#92400e" stroke-width="2.6"/>
                  <rect id="sim-band-1" x="295" y="235" width="9" height="34" fill="#dc2626"/>
                  <rect id="sim-band-2" x="313" y="235" width="9" height="34" fill="#111827"/>
                  <rect id="sim-band-3" x="331" y="235" width="9" height="34" fill="#111827"/>
                  <rect id="sim-band-4" x="357" y="235" width="8" height="34" fill="#ca8a04"/>
                </g>

                <!-- 2. Resistor Variabel / Rheostat -->
                <g id="sim-load-variable" hidden>
                  <rect x="276" y="236" width="108" height="32" rx="6" fill="#e2e8f0" stroke="#334155" stroke-width="2.5"/>
                  <path d="M 284 252 L 292 242 L 300 262 L 308 242 L 316 262 L 324 242 L 332 262 L 340 242 L 348 262 L 356 242 L 364 262 L 372 242 L 376 252" fill="none" stroke="#0f172a" stroke-width="2.3" stroke-linejoin="round"/>
                  <g id="sim-rheostat-wiper" transform="translate(0, 0)">
                    <line x1="286" y1="220" x2="286" y2="236" stroke="#0369a1" stroke-width="3.5"/>
                    <polygon points="280,234 292,234 286,243" fill="#0369a1"/>
                    <rect x="278" y="214" width="16" height="8" rx="3" fill="#0369a1"/>
                  </g>
                </g>

                <!-- 3. Lampu Pijar (Non-Ohmik) -->
                <g id="sim-load-lamp" hidden>
                  <circle id="sim-lamp-halo" cx="330" cy="236" r="46" fill="url(#lampGlowGrad)" opacity="0"/>
                  <rect x="319" y="253" width="22" height="16" rx="3" fill="#94a3b8" stroke="#334155" stroke-width="2"/>
                  <circle cx="330" cy="236" r="21" fill="#fef9c3" fill-opacity="0.35" stroke="#475569" stroke-width="2.5"/>
                  <path id="sim-lamp-filament" d="M 322 252 L 324 238 L 328 243 L 330 233 L 332 243 L 336 238 L 338 252" fill="none" stroke="#64748b" stroke-width="2.4" stroke-linejoin="round"/>
                </g>

                <text id="sim-svg-load-lbl" x="330" y="294" text-anchor="middle" fill="#0f172a" font-size="12" font-weight="800">Resistor Karbon • 20 Ω</text>
                <text x="330" y="309" text-anchor="middle" fill="#64748b" font-size="9.5" font-weight="600">(Sentuh komponen untuk mengganti)</text>
              </g>
            </svg>
          </div>

          <!-- Kartu Pembacaan Digital -->
          <div class="readout-grid" aria-live="polite">
            <div class="readout-box">
              <span class="readout-label">Tegangan Beban (V)</span>
              <strong class="readout-value" id="sim-out-v">12,0 V</strong>
            </div>
            <div class="readout-box is-primary">
              <span class="readout-label">Kuat Arus (I)</span>
              <strong class="readout-value" id="sim-out-i">0,600 A</strong>
              <span class="readout-sub" id="sim-out-ma">600 mA</span>
            </div>
            <div class="readout-box">
              <span class="readout-label" id="sim-out-r-lbl">Hambatan (R)</span>
              <strong class="readout-value" id="sim-out-r">20,0 Ω</strong>
            </div>
            <div class="readout-box">
              <span class="readout-label">Daya Listrik (P)</span>
              <strong class="readout-value" id="sim-out-p">7,20 W</strong>
            </div>
          </div>

          <div class="status-banner is-normal" id="sim-status-banner" role="status" aria-live="polite">
            Rangkaian aktif dan stabil. Hukum Ohm: I = V / R.
          </div>
        </div>

        <!-- Kolom Kanan: Kontrol Variabel, Grafik Canvas & Aksi -->
        <div class="sim-right-col">
          <div class="card control-card">
            <div class="control-row-top">
              <button type="button" class="btn btn-switch is-on" id="sim-btn-switch" aria-pressed="true">
                ⚡ Sakelar: ON
              </button>
              <div class="load-selector" role="group" aria-label="Pilih jenis beban">
                <button type="button" class="load-pill is-active" data-load="resistor">Resistor</button>
                <button type="button" class="load-pill" data-load="variable">Rheostat</button>
                <button type="button" class="load-pill" data-load="lamp">Lampu</button>
              </div>
            </div>

            <div class="slider-group">
              <div class="slider-head">
                <label for="sim-range-v">Tegangan Sumber (<i>V</i>)</label>
                <strong id="sim-lbl-v">12,0 V</strong>
              </div>
              <div class="slider-control">
                <button type="button" class="btn-step" id="sim-v-dec" aria-label="Kurangi tegangan 0,5 volt">−</button>
                <input type="range" id="sim-range-v" min="${VOLTAGE_MIN}" max="${VOLTAGE_MAX}" step="${VOLTAGE_STEP}" value="12">
                <button type="button" class="btn-step" id="sim-v-inc" aria-label="Tambah tegangan 0,5 volt">+</button>
              </div>
            </div>

            <div class="slider-group">
              <div class="slider-head">
                <label for="sim-range-r" id="sim-r-title">Hambatan Nominal (<i>R</i>)</label>
                <strong id="sim-lbl-r">20 Ω</strong>
              </div>
              <div class="slider-control">
                <button type="button" class="btn-step" id="sim-r-dec" aria-label="Kurangi hambatan 5 ohm">−</button>
                <input type="range" id="sim-range-r" min="${RESISTANCE_MIN}" max="${RESISTANCE_MAX}" step="${RESISTANCE_STEP}" value="20">
                <button type="button" class="btn-step" id="sim-r-inc" aria-label="Tambah hambatan 5 ohm">+</button>
              </div>
            </div>
          </div>

          <div class="card graph-card">
            <div class="graph-head">
              <h3>Grafik Real-Time Arus (<i>I</i>) vs. Tegangan (<i>V</i>)</h3>
              <span class="graph-legend">
                <span><i class="dot dot-ohmic"></i>Ohmik</span>
                <span><i class="dot dot-lamp"></i>Lampu</span>
                <span><i class="dot dot-live"></i>Aktif</span>
              </span>
            </div>
            <div class="canvas-wrap">
              <canvas id="sim-iv-canvas" aria-label="Grafik hubungan kuat arus terhadap tegangan secara real-time"></canvas>
            </div>
          </div>

          <div class="sim-action-bar">
            <button type="button" class="btn btn-success btn-record" id="sim-btn-record">
              📋 Catat ke LKPD (0)
            </button>
            <button type="button" class="btn btn-secondary" id="sim-btn-open-lkpd">
              Lihat LKPD
            </button>
            <button type="button" class="btn btn-secondary btn-reset-outline" id="sim-btn-reset">
              ↺ Reset
            </button>
          </div>
        </div>
      </div>
    `;
  }

  /* ---------- Sinkronisasi UI & Visual Rangkaian ---------- */
  function updateAllUI() {
    if (!app || !root) return;
    const sim = app.state.simulation;
    const m = computeMetrics(sim);

    // Scenario buttons & tip
    const scObj = SCENARIOS[activeScenario] || SCENARIOS.s1;
    root.querySelectorAll("[data-scenario]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.scenario === activeScenario);
    });
    const tipEl = document.getElementById("sim-scenario-tip");
    if (tipEl) tipEl.textContent = scObj.tip;

    // Flow mode pills
    root.querySelectorAll("[data-flow]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.flow === flowMode);
    });

    // Flow arrows direction on SVG
    const topArrow = document.getElementById("sim-dir-top");
    const rightArrow = document.getElementById("sim-dir-right");
    if (topArrow && rightArrow) {
      if (flowMode === "conventional") {
        topArrow.setAttribute("points", "145,51 157,58 145,65");
        rightArrow.setAttribute("points", "481,150 488,162 495,150");
      } else {
        topArrow.setAttribute("points", "157,51 145,58 157,65");
        rightArrow.setAttribute("points", "481,162 488,150 495,162");
      }
      const hideArrows = m.currentA <= 0.001;
      topArrow.style.opacity = hideArrows ? "0.2" : "1";
      rightArrow.style.opacity = hideArrows ? "0.2" : "1";
    }

    // Power Supply & Meters SVG
    const psuVal = document.getElementById("sim-svg-psu-val");
    if (psuVal) psuVal.textContent = `${fmt(m.vSource, 1)} V`;

    const ammVal = document.getElementById("sim-svg-ammeter-val");
    if (ammVal) ammVal.textContent = `${fmt(m.currentA, 2)} A`;

    const voltVal = document.getElementById("sim-svg-voltmeter-val");
    if (voltVal) voltVal.textContent = `${fmt(m.vLoad, 1)} V`;

    // Amperemeter auto-range needle
    const ammMax = getAmmeterScaleMax(m.currentA);
    const ammMaxLbl = document.getElementById("sim-ammeter-max-lbl");
    if (ammMaxLbl) ammMaxLbl.textContent = fmt(ammMax, ammMax === 2.5 ? 1 : 0);

    const ammNeedle = document.getElementById("sim-ammeter-needle");
    if (ammNeedle) {
      const ammRatio = clamp(m.currentA / ammMax, 0, 1);
      const ammAngle = -60 + ammRatio * 120;
      ammNeedle.setAttribute("transform", `rotate(${ammAngle.toFixed(1)} 212 72)`);
    }

    // Voltmeter needle (0-24 V)
    const voltNeedle = document.getElementById("sim-voltmeter-needle");
    if (voltNeedle) {
      const voltRatio = clamp(m.vLoad / VOLTAGE_MAX, 0, 1);
      const voltAngle = -60 + voltRatio * 120;
      voltNeedle.setAttribute("transform", `rotate(${voltAngle.toFixed(1)} 330 178)`);
    }

    // Switch SVG + Button
    const blade = document.getElementById("sim-switch-blade");
    const swPill = document.getElementById("sim-switch-pill");
    const swLbl = document.getElementById("sim-switch-lbl");
    const swBtn = document.getElementById("sim-btn-switch");

    if (blade && swPill && swLbl) {
      if (sim.switchClosed) {
        blade.setAttribute("transform", "rotate(0 358 58)");
        blade.setAttribute("stroke", "#16a34a");
        swPill.setAttribute("fill", "#dcfce7");
        swPill.setAttribute("stroke", "#15803d");
        swLbl.setAttribute("fill", "#15803d");
        swLbl.textContent = "SAKELAR: ON";
      } else {
        blade.setAttribute("transform", "rotate(-28 358 58)");
        blade.setAttribute("stroke", "#dc2626");
        swPill.setAttribute("fill", "#fee2e2");
        swPill.setAttribute("stroke", "#b91c1c");
        swLbl.setAttribute("fill", "#b91c1c");
        swLbl.textContent = "SAKELAR: OFF";
      }
    }

    if (swBtn) {
      swBtn.setAttribute("aria-pressed", String(sim.switchClosed));
      swBtn.classList.toggle("is-on", sim.switchClosed);
      swBtn.classList.toggle("is-off", !sim.switchClosed);
      swBtn.textContent = sim.switchClosed ? "⚡ Sakelar: ON" : "○ Sakelar: OFF";
    }

    // Load visuals
    const resGroup = document.getElementById("sim-load-resistor");
    const varGroup = document.getElementById("sim-load-variable");
    const lampGroup = document.getElementById("sim-load-lamp");
    if (resGroup) resGroup.hidden = sim.loadType !== "resistor";
    if (varGroup) varGroup.hidden = sim.loadType !== "variable";
    if (lampGroup) lampGroup.hidden = sim.loadType !== "lamp";

    root.querySelectorAll("[data-load]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.load === sim.loadType);
    });

    // Update resistor 4 color bands
    const bands = getResistorBands(m.rNominal);
    bands.forEach((color, idx) => {
      const bandEl = document.getElementById(`sim-band-${idx + 1}`);
      if (bandEl) bandEl.setAttribute("fill", color);
    });

    // Update rheostat wiper position (0 .. 88 px)
    const wiper = document.getElementById("sim-rheostat-wiper");
    if (wiper) {
      const ratio = (m.rNominal - RESISTANCE_MIN) / (RESISTANCE_MAX - RESISTANCE_MIN);
      const offsetX = ratio * 88;
      wiper.setAttribute("transform", `translate(${offsetX.toFixed(1)}, 0)`);
    }

    // Heat glow on resistors when power high
    const heatEl = document.getElementById("sim-resistor-heat");
    if (heatEl) {
      if (sim.loadType !== "lamp" && sim.switchClosed && m.powerW > 18) {
        const op = clamp((m.powerW - 18) / 45, 0, 0.9);
        heatEl.setAttribute("opacity", op.toFixed(2));
      } else {
        heatEl.setAttribute("opacity", "0");
      }
    }

    // Lamp glow intensity based on power
    const halo = document.getElementById("sim-lamp-halo");
    const filament = document.getElementById("sim-lamp-filament");
    if (halo && filament && sim.loadType === "lamp") {
      if (!sim.switchClosed || m.powerW <= 0.05) {
        halo.setAttribute("opacity", "0");
        filament.setAttribute("stroke", "#64748b");
      } else {
        const bright = clamp(Math.sqrt(m.powerW / 18), 0.12, 1);
        halo.setAttribute("opacity", bright.toFixed(2));
        halo.setAttribute("r", String((28 + bright * 28).toFixed(1)));
        filament.setAttribute("stroke", bright > 0.55 ? "#f59e0b" : "#b45309");
      }
    }

    // Load caption inside SVG
    const loadLbl = document.getElementById("sim-svg-load-lbl");
    if (loadLbl) {
      if (sim.loadType === "lamp") {
        loadLbl.textContent = `Lampu Pijar • R_ef = ${fmt(m.rEffective, 1)} Ω`;
      } else {
        const meta = LOAD_META[sim.loadType] || LOAD_META.resistor;
        loadLbl.textContent = `${meta.label} • ${fmt(m.rNominal, 0)} Ω`;
      }
    }

    // Controls labels & sliders
    const rangeV = document.getElementById("sim-range-v");
    const rangeR = document.getElementById("sim-range-r");
    const lblV = document.getElementById("sim-lbl-v");
    const lblR = document.getElementById("sim-lbl-r");
    const rTitle = document.getElementById("sim-r-title");

    if (rangeV) rangeV.value = String(m.vSource);
    if (rangeR) rangeR.value = String(m.rNominal);
    if (lblV) lblV.textContent = `${fmt(m.vSource, 1)} V`;
    if (lblR) lblR.textContent = `${fmt(m.rNominal, 0)} Ω`;
    if (rTitle) {
      rTitle.innerHTML = sim.loadType === "lamp"
        ? "Hambatan Dingin Awal (<i>R</i><sub>0</sub>)"
        : "Hambatan Listrik (<i>R</i>)";
    }

    // Readout cards
    const outV = document.getElementById("sim-out-v");
    const outI = document.getElementById("sim-out-i");
    const outMa = document.getElementById("sim-out-ma");
    const outRLbl = document.getElementById("sim-out-r-lbl");
    const outR = document.getElementById("sim-out-r");
    const outP = document.getElementById("sim-out-p");

    if (outV) outV.textContent = `${fmt(m.vLoad, 1)} V`;
    if (outI) outI.textContent = `${fmt(m.currentA, 3)} A`;
    if (outMa) outMa.textContent = `${fmt(m.currentMa, 0)} mA`;
    if (outRLbl) outRLbl.textContent = sim.loadType === "lamp" ? "Hambatan Efektif (R_ef)" : "Hambatan (R)";
    if (outR) outR.textContent = `${fmt(m.rEffective, 1)} Ω`;
    if (outP) outP.textContent = `${fmt(m.powerW, 2)} W`;

    // Status banner
    const banner = document.getElementById("sim-status-banner");
    if (banner) {
      banner.className = `status-banner is-${m.status}`;
      if (m.status === "open") {
        banner.textContent = `Sakelar terbuka: tidak ada arus mengalir (I = 0 A) dan tegangan pada beban V = 0,0 V. Catu daya tetap siap pada ${fmt(m.vSource, 1)} V.`;
      } else if (m.status === "zero") {
        banner.textContent = "Tegangan sumber 0,0 V: beda potensial nol sehingga arus listrik I = 0,000 A.";
      } else if (m.status === "overload") {
        banner.textContent = `Overload! Daya mencapai ${fmt(m.powerW, 1)} W (arus ${fmt(m.currentA, 2)} A). Di laboratorium nyata, komponen dapat rusak — turunkan V atau naikkan R.`;
      } else if (m.status === "warning") {
        banner.textContent = `Peringatan arus tinggi: P = ${fmt(m.powerW, 1)} W (${fmt(m.currentA, 2)} A). Komponen mulai menghangat.`;
      } else if (sim.loadType === "lamp") {
        banner.textContent = `Mode Non-Ohmik: hambatan filamen naik dari ${fmt(m.rNominal, 0)} Ω menjadi ${fmt(m.rEffective, 1)} Ω akibat pemanasan arus.`;
      } else {
        banner.textContent = `Rangkaian stabil (Ohmik): I = V / R = ${fmt(m.vLoad, 1)} / ${fmt(m.rEffective, 1)} = ${fmt(m.currentA, 3)} A.`;
      }
    }

    // Play soft alert once when entering overload
    if (m.status === "overload" && lastOverloadState !== "overload") {
      app.playSfx("wrong");
    }
    lastOverloadState = m.status;

    updateRecordButtonCount();
    drawGraph();
  }

  function updateRecordButtonCount() {
    const recBtn = document.getElementById("sim-btn-record");
    if (!recBtn || !app) return;
    const count = app.state.observations.length;
    recBtn.textContent = `📋 Catat ke LKPD (${count})`;
  }

  /* ---------- Grafik Real-Time I–V (HTML5 Canvas HiDPI) ---------- */
  function drawGraph() {
    const canvas = document.getElementById("sim-iv-canvas");
    if (!canvas || !app) return;

    const wrap = canvas.parentElement;
    if (!wrap) return;
    const width = Math.max(240, wrap.clientWidth);
    const height = Math.max(150, wrap.clientHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    }

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const sim = app.state.simulation;
    const m = computeMetrics(sim);
    const obs = app.state.observations || [];

    // Tentukan skala maksimum sumbu I agar grafik selalu proporsional
    let maxNeededI = VOLTAGE_MAX / m.rNominal;
    maxNeededI = Math.max(maxNeededI, m.currentA);
    obs.forEach((o) => {
      if (Number(o.currentA) > maxNeededI) maxNeededI = Number(o.currentA);
    });

    const scaleSteps = [0.5, 1.0, 1.5, 2.0, 2.5, 3.0, 4.0, 5.0];
    let iMax = scaleSteps.find((s) => s >= maxNeededI * 1.05) || 5.0;

    const padL = 44;
    const padR = 14;
    const padT = 12;
    const padB = 30;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;

    const xOf = (v) => padL + (clamp(v, 0, VOLTAGE_MAX) / VOLTAGE_MAX) * plotW;
    const yOf = (i) => padT + plotH - (clamp(i, 0, iMax) / iMax) * plotH;

    // Latar belakang plot
    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(padL, padT, plotW, plotH);

    // Grid horizontal & vertikal
    ctx.strokeStyle = "#e2e8f0";
    ctx.lineWidth = 1;
    ctx.font = "600 10px system-ui, -apple-system, sans-serif";
    ctx.fillStyle = "#475569";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";

    for (let step = 0; step <= 4; step++) {
      const valI = (iMax / 4) * step;
      const y = yOf(valI);
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(padL + plotW, y);
      ctx.stroke();
      ctx.fillText(fmt(valI, iMax <= 1 ? 2 : 1), padL - 6, y);
    }

    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    for (let v = 0; v <= 24; v += 6) {
      const x = xOf(v);
      ctx.beginPath();
      ctx.moveTo(x, padT);
      ctx.lineTo(x, padT + plotH);
      ctx.stroke();
      ctx.fillText(String(v), x, padT + plotH + 5);
    }

    // Sumbu utama
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(padL, padT);
    ctx.lineTo(padL, padT + plotH);
    ctx.lineTo(padL + plotW, padT + plotH);
    ctx.stroke();

    // Label sumbu
    ctx.fillStyle = "#0f172a";
    ctx.font = "700 10.5px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("Tegangan V (Volt)", padL + plotW / 2, height - 12);

    ctx.save();
    ctx.translate(11, padT + plotH / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText("Arus I (A)", 0, 0);
    ctx.restore();

    // Kurva 1: Garis Ohmik ideal (I = V / R_nominal)
    ctx.save();
    ctx.strokeStyle = "#0369a1";
    ctx.lineWidth = sim.loadType === "lamp" ? 2 : 2.6;
    if (sim.loadType === "lamp") ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(xOf(0), yOf(0));
    ctx.lineTo(xOf(VOLTAGE_MAX), yOf(VOLTAGE_MAX / m.rNominal));
    ctx.stroke();
    ctx.restore();

    // Kurva 2: Non-Ohmik Lampu Pijar (hanya ditampilkan saat mode Lampu)
    if (sim.loadType === "lamp") {
      ctx.save();
      ctx.strokeStyle = "#d97706";
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      for (let v = 0; v <= VOLTAGE_MAX; v += 0.5) {
        const iLamp = v / getEffectiveResistance("lamp", m.rNominal, v);
        if (v === 0) ctx.moveTo(xOf(v), yOf(iLamp));
        else ctx.lineTo(xOf(v), yOf(iLamp));
      }
      ctx.stroke();
      ctx.restore();
    }

    // Titik-titik pengamatan yang sudah dicatat ke LKPD
    obs.forEach((row) => {
      const px = xOf(Number(row.vLoad) || 0);
      const py = yOf(Number(row.currentA) || 0);
      if (row.loadType === "lamp") {
        ctx.fillStyle = "#d97706";
        ctx.beginPath();
        ctx.moveTo(px, py - 5);
        ctx.lineTo(px + 5, py);
        ctx.lineTo(px, py + 5);
        ctx.lineTo(px - 5, py);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillStyle = "#0369a1";
        ctx.beginPath();
        ctx.arc(px, py, 4.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1.2;
      ctx.stroke();
    });

    // Crosshair & Titik Kerja Saat Ini
    const lx = xOf(m.vLoad);
    const ly = yOf(m.currentA);

    ctx.save();
    ctx.strokeStyle = "rgba(220, 38, 38, 0.5)";
    ctx.lineWidth = 1.2;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(lx, padT + plotH);
    ctx.lineTo(lx, ly);
    ctx.lineTo(padL, ly);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = "#dc2626";
    ctx.beginPath();
    ctx.arc(lx, ly, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  /* ---------- Animasi Aliran Muatan (requestAnimationFrame) ---------- */
  function startAnimation() {
    if (animFrameId !== null) return;
    lastFrameTime = performance.now();

    const tick = (now) => {
      const simScreen = document.getElementById("screen-simulasi");
      if (!simScreen || simScreen.hidden) {
        animFrameId = null;
        return;
      }

      const dt = Math.min((now - lastFrameTime) / 1000, 0.1);
      lastFrameTime = now;

      const flowPath = document.getElementById("sim-flow-path");
      if (flowPath && app) {
        const m = computeMetrics(app.state.simulation);
        if (m.currentA <= 0.001) {
          flowPath.style.opacity = "0";
        } else {
          flowPath.style.opacity = "1";
          if (!reducedMotion) {
            // Kecepatan animasi proporsional dengan arus I
            const speed = clamp(24 + m.currentA * 72, 24, 240);
            const sign = flowMode === "conventional" ? -1 : 1;
            dashOffset = (dashOffset + sign * speed * dt) % 250;
            flowPath.setAttribute("stroke-dashoffset", dashOffset.toFixed(1));
          }
          flowPath.setAttribute("stroke", flowMode === "conventional" ? "#f59e0b" : "#0ea5e9");
        }
      }

      animFrameId = requestAnimationFrame(tick);
    };

    animFrameId = requestAnimationFrame(tick);
  }

  function stopAnimation() {
    if (animFrameId !== null) {
      cancelAnimationFrame(animFrameId);
      animFrameId = null;
    }
  }

  /* ---------- Aksi Interaksi Pengguna ---------- */
  function setVoltage(val) {
    app.state.simulation.voltage = clamp(Math.round(val / VOLTAGE_STEP) * VOLTAGE_STEP, VOLTAGE_MIN, VOLTAGE_MAX);
    updateAllUI();
  }

  function setResistance(val) {
    app.state.simulation.resistance = clamp(Math.round(val / RESISTANCE_STEP) * RESISTANCE_STEP, RESISTANCE_MIN, RESISTANCE_MAX);
    updateAllUI();
  }

  function toggleSwitch() {
    app.state.simulation.switchClosed = !app.state.simulation.switchClosed;
    app.playSfx("click");
    updateAllUI();
  }

  function setLoadType(type) {
    if (!LOAD_META[type]) return;
    app.state.simulation.loadType = type;
    app.playSfx("click");
    updateAllUI();
  }

  function cycleLoadType() {
    const order = ["resistor", "variable", "lamp"];
    const nextIdx = (order.indexOf(app.state.simulation.loadType) + 1) % order.length;
    setLoadType(order[nextIdx]);
    app.showToast(`Beban diganti: ${LOAD_META[order[nextIdx]].label}`);
  }

  function applyScenario(id) {
    const sc = SCENARIOS[id];
    if (!sc) return;
    activeScenario = id;
    app.state.simulation.loadType = sc.preset.loadType;
    app.state.simulation.resistance = sc.preset.resistance;
    app.state.simulation.voltage = sc.preset.voltage;
    app.state.simulation.switchClosed = sc.preset.switchClosed;
    app.playSfx("click");
    updateAllUI();
    app.showToast(`${sc.label} dimuat`);
  }

  function recordObservation() {
    const sim = app.state.simulation;
    const m = computeMetrics(sim);
    const meta = LOAD_META[sim.loadType] || LOAD_META.resistor;
    const scObj = SCENARIOS[activeScenario] || SCENARIOS.s1;

    const entry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      scenario: scObj.shortName,
      loadType: sim.loadType,
      loadLabel: meta.label,
      vSource: m.vSource,
      vLoad: m.vLoad,
      rNominal: m.rNominal,
      rEffective: Number(m.rEffective.toFixed(1)),
      currentA: Number(m.currentA.toFixed(3)),
      powerW: Number(m.powerW.toFixed(2)),
      switchClosed: sim.switchClosed,
      timestamp: new Date().toLocaleTimeString("id-ID", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit"
      })
    };

    app.state.observations.push(entry);
    app.safeSave(STORAGE_KEY_OBS, app.state.observations);
    app.playSfx("correct");
    updateAllUI();

    if (window.LabLkpd && typeof window.LabLkpd.refresh === "function") {
      window.LabLkpd.refresh();
    }

    if (!sim.switchClosed) {
      app.showToast(`Tercatat (sakelar terbuka): V = 0,0 V, I = 0,000 A`);
    } else {
      app.showToast(`Tercatat: ${meta.short}, V = ${fmt(m.vLoad, 1)} V, I = ${fmt(m.currentA, 3)} A`);
    }
  }

  function confirmReset() {
    app.showConfirm({
      title: "Reset Variabel Simulasi?",
      message: "Tegangan, hambatan, beban, dan sakelar akan dikembalikan ke nilai awal (12,0 V, 20 Ω, Resistor Karbon, Sakelar ON). Data yang sudah tercatat di LKPD tidak akan terhapus.",
      okLabel: "Ya, Reset Simulasi",
      onConfirm: () => {
        activeScenario = "s1";
        app.state.simulation = {
          voltage: 12.0,
          resistance: 20,
          switchClosed: true,
          loadType: "resistor"
        };
        app.playSfx("click");
        updateAllUI();
        app.showToast("Variabel simulasi dikembalikan ke nilai awal");
      }
    });
  }

  function bindClickableSvg(el, handler) {
    if (!el) return;
    el.addEventListener("click", handler);
    el.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        handler();
      }
    });
  }

  function bindEvents() {
    root.querySelectorAll("[data-scenario]").forEach((btn) => {
      btn.addEventListener("click", () => applyScenario(btn.dataset.scenario));
    });

    root.querySelectorAll("[data-flow]").forEach((btn) => {
      btn.addEventListener("click", () => {
        flowMode = btn.dataset.flow;
        app.playSfx("click");
        updateAllUI();
      });
    });

    root.querySelectorAll("[data-load]").forEach((btn) => {
      btn.addEventListener("click", () => setLoadType(btn.dataset.load));
    });

    const swBtn = document.getElementById("sim-btn-switch");
    if (swBtn) swBtn.addEventListener("click", toggleSwitch);

    const rangeV = document.getElementById("sim-range-v");
    const rangeR = document.getElementById("sim-range-r");
    if (rangeV) {
      rangeV.addEventListener("input", (e) => setVoltage(parseFloat(e.target.value)));
    }
    if (rangeR) {
      rangeR.addEventListener("input", (e) => setResistance(parseFloat(e.target.value)));
    }

    const vDec = document.getElementById("sim-v-dec");
    const vInc = document.getElementById("sim-v-inc");
    const rDec = document.getElementById("sim-r-dec");
    const rInc = document.getElementById("sim-r-inc");

    if (vDec) vDec.addEventListener("click", () => { app.playSfx("click"); setVoltage(app.state.simulation.voltage - VOLTAGE_STEP); });
    if (vInc) vInc.addEventListener("click", () => { app.playSfx("click"); setVoltage(app.state.simulation.voltage + VOLTAGE_STEP); });
    if (rDec) rDec.addEventListener("click", () => { app.playSfx("click"); setResistance(app.state.simulation.resistance - RESISTANCE_STEP); });
    if (rInc) rInc.addEventListener("click", () => { app.playSfx("click"); setResistance(app.state.simulation.resistance + RESISTANCE_STEP); });

    const recBtn = document.getElementById("sim-btn-record");
    const openLkpdBtn = document.getElementById("sim-btn-open-lkpd");
    const resetBtn = document.getElementById("sim-btn-reset");

    if (recBtn) recBtn.addEventListener("click", recordObservation);
    if (openLkpdBtn) {
      openLkpdBtn.addEventListener("click", () => {
        app.playSfx("click");
        app.goToStep("lkpd");
      });
    }
    if (resetBtn) resetBtn.addEventListener("click", confirmReset);

    // Interaksi langsung pada komponen SVG rangkaian
    bindClickableSvg(document.getElementById("sim-svg-switch"), toggleSwitch);
    bindClickableSvg(document.getElementById("sim-svg-load"), cycleLoadType);
    bindClickableSvg(document.getElementById("sim-svg-source"), () => {
      if (rangeV) {
        rangeV.focus();
        app.showToast("Atur tegangan sumber menggunakan slider atau tombol − / +");
      }
    });

    if (!resizeBound) {
      resizeBound = true;
      window.addEventListener("resize", () => {
        const simScreen = document.getElementById("screen-simulasi");
        if (simScreen && !simScreen.hidden) drawGraph();
      });
    }
  }

  /* ---------- Antarmuka Modul Publik ---------- */
  window.LabSimulation = {
    init(appInstance) {
      app = appInstance;
      root = document.getElementById("screen-simulasi");
      if (!root) return;

      reducedMotion = Boolean(
        window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches
      );

      // Muat catatan LKPD yang tersimpan (jika sandbox mengizinkan)
      const savedObs = app.safeLoad(STORAGE_KEY_OBS, null);
      if (Array.isArray(savedObs) && app.state.observations.length === 0) {
        app.state.observations = savedObs;
      }

      buildMarkup();
      bindEvents();
      updateAllUI();
    },

    onEnter() {
      updateAllUI();
      startAnimation();
    },

    refresh() {
      updateRecordButtonCount();
      drawGraph();
    },

    stop() {
      stopAnimation();
    }
  };
})();
