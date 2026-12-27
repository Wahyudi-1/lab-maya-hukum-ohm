/* =========================================================
   Lab Maya Hukum Ohm — simulation.js (Optimal Ruang & Anti-Overlap)
   Engine simulasi DC ohmik/non-ohmik, SVG interaktif, partikel arus,
   dan grafik Canvas real-time presisi tinggi.
   Kompatibel Chrome 64+, Edge 79+, Firefox 67+, Opera 51+, Safari 12+
   ========================================================= */
(() => {
  "use strict";

  const STORAGE_KEY_OBS = "labOhm_observations";

  const LOAD_META = {
    resistor: {
      shortLabel: "Resistor",
      label: "Resistor Karbon",
      desc: "Konduktor ohmik: rasio V/I konstan"
    },
    variable: {
      shortLabel: "Rheostat",
      label: "Resistor Variabel",
      desc: "Hambatan geser ohmik yang dapat diatur"
    },
    lamp: {
      shortLabel: "Lampu",
      label: "Lampu Pijar",
      desc: "Non-ohmik: hambatan naik saat filamen memanas"
    }
  };

  const LOAD_ORDER = ["resistor", "variable", "lamp"];

  const SCENARIOS = [
    {
      id: "s1",
      title: "Skenario 1: R Tetap",
      tip: "Kunci R = 20 Ω, ubah V bertahap (4 → 8 → 12 → 16 V), lalu tekan Catat ke LKPD untuk membuktikan I ∝ V.",
      preset: { loadType: "resistor", voltage: 12.0, resistance: 20, switchClosed: true }
    },
    {
      id: "s2",
      title: "Skenario 2: V Tetap",
      tip: "Pertahankan V = 12,0 V, naikkan R bertahap (10 → 20 → 40 → 60 Ω), lalu amati penurunan arus I dan daya P.",
      preset: { loadType: "variable", voltage: 12.0, resistance: 20, switchClosed: true }
    },
    {
      id: "s3",
      title: "Skenario 3: Ohmik vs Non-Ohmik",
      tip: "Ganti beban ke Lampu Pijar dan geser V dari rendah ke tinggi untuk membandingkan kurva oranye terhadap garis ohmik.",
      preset: { loadType: "lamp", voltage: 12.0, resistance: 20, switchClosed: true }
    }
  ];

  const BAND_COLORS = [
    "#111827", // 0 Hitam
    "#78350f", // 1 Cokelat
    "#dc2626", // 2 Merah
    "#f97316", // 3 Jingga
    "#eab308", // 4 Kuning
    "#16a34a", // 5 Hijau
    "#2563eb", // 6 Biru
    "#7c3aed", // 7 Ungu
    "#64748b", // 8 Abu-abu
    "#f8fafc"  // 9 Putih
  ];

  /* Jalur lintasan partikel searah jarum jam (arus konvensional + → −) */
  const WIRE_SEGMENTS = [
    { x1: 60, y1: 74, x2: 60, y2: 34, len: 40 },
    { x1: 60, y1: 34, x2: 430, y2: 34, len: 370 },
    { x1: 430, y1: 34, x2: 430, y2: 206, len: 172 },
    { x1: 430, y1: 206, x2: 60, y2: 206, len: 370 },
    { x1: 60, y1: 206, x2: 60, y2: 176, len: 30 }
  ];
  const TOTAL_WIRE_LEN = 982;
  const PARTICLE_COUNT = 22;

  const OVERLOAD_POWER_W = 25;
  const OVERLOAD_CURRENT_A = 2.5;
  const CAUTION_POWER_W = 18;

  let app = null;
  let root = null;
  let activeScenarioId = "s1";
  let flowDir = "conventional"; // "conventional" | "electron"
  let rafId = null;
  let lastFrameTime = 0;
  let particleOffset = 0;
  let wasOverload = false;
  let resizeObserver = null;
  let resizeTimer = null;

  /* Cache elemen DOM yang sering diperbarui */
  let dom = {};

  /* ---------- Helper Format & Fisika ---------- */
  function fmt(num, digits) {
    return Number(num).toFixed(digits).replace(".", ",");
  }

  function clamp(val, min, max) {
    return Math.min(max, Math.max(min, val));
  }

  function playAudio(primary, fallback) {
    if (!app) return;
    if (window.LabAudio && typeof window.LabAudio[primary] === "function") {
      app.playSfx(primary);
    } else if (fallback && window.LabAudio && typeof window.LabAudio[fallback] === "function") {
      app.playSfx(fallback);
    } else if (primary === "click") {
      app.playSfx("click");
    }
  }

  function playOverloadOnce() {
    if (!app || !window.LabAudio) return;
    const aliases = ["overload", "warning", "warn", "alarm", "wrong"];
    for (let i = 0; i < aliases.length; i += 1) {
      if (typeof window.LabAudio[aliases[i]] === "function") {
        app.playSfx(aliases[i]);
        return;
      }
    }
  }

  /* Model lampu pijar non-ohmik: monoton naik dan melandai saat V membesar */
  function getLampEffectiveR(v, rNominal) {
    if (v <= 0) return rNominal;
    const ratio = clamp(v / 24, 0, 1);
    return rNominal * (1 + 1.2 * Math.pow(ratio, 0.75));
  }

  function computePoint(vSource, rNominal, loadType, switchClosed) {
    const vSafe = clamp(Number(vSource) || 0, 0, 24);
    const rSafe = clamp(Number(rNominal) || 20, 5, 100);

    if (!switchClosed) {
      return {
        vSource: vSafe,
        vLoad: 0,
        rNominal: rSafe,
        rEffective: rSafe,
        currentA: 0,
        powerW: 0,
        switchClosed: false,
        loadType: loadType,
        isOverload: false,
        isCaution: false
      };
    }

    const rEff = loadType === "lamp" ? getLampEffectiveR(vSafe, rSafe) : rSafe;
    const currentA = rEff > 0 ? vSafe / rEff : 0;
    const powerW = vSafe * currentA;
    const isOverload = powerW > OVERLOAD_POWER_W || currentA > OVERLOAD_CURRENT_A;
    const isCaution = !isOverload && powerW > CAUTION_POWER_W;

    return {
      vSource: vSafe,
      vLoad: vSafe,
      rNominal: rSafe,
      rEffective: rEff,
      currentA: currentA,
      powerW: powerW,
      switchClosed: true,
      loadType: loadType,
      isOverload: isOverload,
      isCaution: isCaution
    };
  }

  function getCurrentMetrics() {
    const sim = app.state.simulation;
    return computePoint(sim.voltage, sim.resistance, sim.loadType, sim.switchClosed);
  }

  function getResistorBandColors(rVal) {
    const r = Math.round(rVal);
    if (r === 5) {
      return [BAND_COLORS[5], BAND_COLORS[0], "#ca8a04", "#ca8a04"]; // 50 x 0,1 Ω ±5%
    }
    if (r >= 100) {
      return [BAND_COLORS[1], BAND_COLORS[0], BAND_COLORS[1], "#ca8a04"]; // 10 x 10 Ω ±5%
    }
    const d1 = clamp(Math.floor(r / 10), 1, 9);
    const d2 = clamp(r % 10, 0, 9);
    return [BAND_COLORS[d1], BAND_COLORS[d2], BAND_COLORS[0], "#ca8a04"]; // d1d2 x 1 Ω ±5%
  }

  /* Skala sumbu Y selalu kelipatan 4 interval rapi */
  function getNiceMaxI(peakI) {
    const safe = Math.max(0.2, peakI);
    let step = 0.1;
    if (safe > 3.6) step = 1.5;
    else if (safe > 1.8) step = 1.0;
    else if (safe > 1.4) step = 0.5;
    else if (safe > 1.05) step = 0.4;
    else if (safe > 0.7) step = 0.3;
    else if (safe > 0.35) step = 0.2;
    return step * 4;
  }

  function getAmmeterMaxScale(currentA) {
    if (currentA > 2.0) return 5;
    if (currentA > 1.0) return 2;
    return 1;
  }

  function getPointOnWire(distance) {
    let d = ((distance % TOTAL_WIRE_LEN) + TOTAL_WIRE_LEN) % TOTAL_WIRE_LEN;
    for (let i = 0; i < WIRE_SEGMENTS.length; i += 1) {
      const seg = WIRE_SEGMENTS[i];
      if (d <= seg.len) {
        const t = seg.len > 0 ? d / seg.len : 0;
        return {
          x: seg.x1 + (seg.x2 - seg.x1) * t,
          y: seg.y1 + (seg.y2 - seg.y1) * t
        };
      }
      d -= seg.len;
    }
    return { x: 60, y: 74 };
  }

  /* ---------- Build Markup Utama Layar Simulasi ---------- */
  function buildMarkup() {
    if (!root) return;

    const scenarioBtnsHtml = SCENARIOS.map((sc) => {
      const active = sc.id === activeScenarioId ? " is-active" : "";
      return (
        '<button type="button" class="sim-scenario-btn' + active +
        '" data-scenario-id="' + sc.id + '">' +
        app.escapeHtml(sc.title) +
        "</button>"
      );
    }).join("");

    const loadBtnsHtml = LOAD_ORDER.map((key) => {
      return (
        '<button type="button" class="sim-load-btn" data-load-type="' + key +
        '" aria-pressed="false">' +
        app.escapeHtml(LOAD_META[key].shortLabel) +
        "</button>"
      );
    }).join("");

    let particlesHtml = "";
    for (let i = 0; i < PARTICLE_COUNT; i += 1) {
      particlesHtml += '<circle class="sim-particle" r="3.4" cx="60" cy="34" fill="#facc15"></circle>';
    }

    root.innerHTML = `
      <div class="sim-top-bar">
        <div class="sim-scenario-group" role="group" aria-label="Pilih skenario eksperimen">
          ${scenarioBtnsHtml}
        </div>
        <div class="sim-scenario-tip" id="sim-scenario-tip" aria-live="polite"></div>
      </div>

      <div class="sim-grid">
        <!-- KOLOM KIRI: Rangkaian, 4 Readout & Status Banner -->
        <div class="sim-left-col">
          <section class="card sim-circuit-card">
            <div class="sim-card-head">
              <h3>Rangkaian Pengujian Hukum Ohm</h3>
              <div class="sim-flow-group" role="group" aria-label="Arah aliran partikel">
                <button type="button" class="sim-flow-btn is-active" id="btn-flow-conv" data-flow="conventional" aria-pressed="true">
                  Arus (+ → −)
                </button>
                <button type="button" class="sim-flow-btn" id="btn-flow-elec" data-flow="electron" aria-pressed="false">
                  Elektron (− → +)
                </button>
              </div>
            </div>

            <div class="sim-svg-wrap">
              <svg viewBox="0 0 460 256" class="sim-circuit-svg" id="sim-svg" role="img" aria-label="Skema rangkaian interaktif Hukum Ohm">
                <defs>
                  <pattern id="simGrid" width="20" height="20" patternUnits="userSpaceOnUse">
                    <path d="M 20 0 L 0 0 0 20" fill="none" stroke="rgba(148,163,184,0.18)" stroke-width="1"/>
                  </pattern>
                  <radialGradient id="lampGlowGrad" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stop-color="#fef08a" stop-opacity="0.95"/>
                    <stop offset="45%" stop-color="#facc15" stop-opacity="0.55"/>
                    <stop offset="100%" stop-color="#f59e0b" stop-opacity="0"/>
                  </radialGradient>
                </defs>

                <!-- Latar Grid -->
                <rect x="0" y="0" width="460" height="256" rx="12" fill="#f8fafc" stroke="#e2e8f0" stroke-width="1.5"/>
                <rect x="0" y="0" width="460" height="256" rx="12" fill="url(#simGrid)"/>

                <!-- Kabel Utama (terputus di area sakelar saat OFF) -->
                <path d="M 60 74 V 34 H 306 M 366 34 H 430 V 206 H 294 M 198 206 H 60 V 176"
                      fill="none" stroke="#1e293b" stroke-width="5.5" stroke-linejoin="round" stroke-linecap="round"/>

                <!-- Cabang Paralel Voltmeter -->
                <path d="M 150 206 V 128 H 221 M 271 128 H 342 V 206"
                      fill="none" stroke="#d97706" stroke-width="3.5" stroke-linejoin="round"/>
                <circle cx="150" cy="206" r="4.5" fill="#d97706" stroke="#ffffff" stroke-width="1.5"/>
                <circle cx="342" cy="206" r="4.5" fill="#d97706" stroke="#ffffff" stroke-width="1.5"/>
                <text x="349" y="171" fill="#b45309" font-size="11.5" font-weight="800">Paralel</text>

                <!-- Arah Panah Indikator Aliran -->
                <g id="sim-flow-arrows" fill="#0284c7">
                  <polygon id="arrow-top" points="246,27 259,34 246,41"/>
                  <polygon id="arrow-right" points="423,115 437,115 430,128"/>
                  <polygon id="arrow-bot" points="122,199 109,206 122,213"/>
                </g>

                <!-- Partikel Arus (di atas kabel, di bawah komponen) -->
                <g id="sim-particles">${particlesHtml}</g>

                <!-- Catu Daya DC -->
                <g>
                  <rect x="12" y="74" width="96" height="102" rx="11" fill="#0f172a" stroke="#0369a1" stroke-width="2.5"/>
                  <text x="60" y="96" text-anchor="middle" fill="#7dd3fc" font-size="10.5" font-weight="800">CATU DAYA DC</text>
                  <rect x="22" y="106" width="76" height="32" rx="6" fill="#020617" stroke="#38bdf8" stroke-width="1.5"/>
                  <text id="svg-psu-v" x="60" y="128" text-anchor="middle" fill="#38bdf8" font-size="16" font-weight="800">12,0 V</text>
                  <text x="60" y="158" text-anchor="middle" fill="#cbd5e1" font-size="10" font-weight="700">Tegangan Sumber</text>
                  <circle cx="60" cy="74" r="5" fill="#ef4444" stroke="#ffffff" stroke-width="1.5"/>
                  <circle cx="60" cy="176" r="5" fill="#94a3b8" stroke="#ffffff" stroke-width="1.5"/>
                  <text x="74" y="65" fill="#dc2626" font-size="15" font-weight="900">+</text>
                  <text x="74" y="191" fill="#334155" font-size="16" font-weight="900">−</text>
                </g>

                <!-- Amperemeter (Seri) -->
                <g>
                  <circle cx="166" cy="34" r="25" fill="#ffffff" stroke="#0284c7" stroke-width="4"/>
                  <path d="M 149 41 A 19 19 0 0 1 183 41" fill="none" stroke="#cbd5e1" stroke-width="2"/>
                  <text x="148" y="49" text-anchor="middle" fill="#64748b" font-size="9" font-weight="800">0</text>
                  <text id="svg-a-max" x="184" y="49" text-anchor="middle" fill="#64748b" font-size="9" font-weight="800">1</text>
                  <line id="svg-a-needle" x1="166" y1="43" x2="166" y2="18" stroke="#dc2626" stroke-width="2.6" stroke-linecap="round" transform="rotate(-60 166 43)"/>
                  <circle cx="166" cy="43" r="3.2" fill="#0f172a"/>
                  <text x="166" y="34" text-anchor="middle" fill="#0369a1" font-size="13" font-weight="900">A</text>
                  <rect x="132" y="64" width="68" height="20" rx="5" fill="#0c4a6e"/>
                  <text id="svg-a-val" x="166" y="78" text-anchor="middle" fill="#fde047" font-size="11.5" font-weight="800">0,60 A</text>
                  <text x="166" y="96" text-anchor="middle" fill="#0369a1" font-size="11" font-weight="800">Seri</text>
                </g>

                <!-- Voltmeter (Paralel) -->
                <g>
                  <rect x="212" y="74" width="68" height="20" rx="5" fill="#92400e"/>
                  <text id="svg-v-val" x="246" y="88" text-anchor="middle" fill="#fef08a" font-size="11.5" font-weight="800">12,0 V</text>
                  <circle cx="246" cy="128" r="25" fill="#ffffff" stroke="#d97706" stroke-width="4"/>
                  <path d="M 229 135 A 19 19 0 0 1 263 135" fill="none" stroke="#cbd5e1" stroke-width="2"/>
                  <text x="228" y="143" text-anchor="middle" fill="#64748b" font-size="9" font-weight="800">0</text>
                  <text x="264" y="143" text-anchor="middle" fill="#64748b" font-size="9" font-weight="800">24</text>
                  <line id="svg-v-needle" x1="246" y1="137" x2="246" y2="112" stroke="#b45309" stroke-width="2.6" stroke-linecap="round" transform="rotate(-60 246 137)"/>
                  <circle cx="246" cy="137" r="3.2" fill="#0f172a"/>
                  <text x="246" y="128" text-anchor="middle" fill="#92400e" font-size="13" font-weight="900">V</text>
                </g>

                <!-- Sakelar Interaktif -->
                <g id="svg-switch-group" class="svg-clickable" role="button" tabindex="0" aria-label="Toggle sakelar rangkaian">
                  <rect x="294" y="4" width="84" height="66" rx="8" fill="transparent"/>
                  <rect x="306" y="25" width="60" height="18" fill="#f8fafc"/>
                  <line id="svg-switch-blade" x1="306" y1="34" x2="366" y2="34" stroke="#16a34a" stroke-width="5.5" stroke-linecap="round"/>
                  <circle cx="306" cy="34" r="5.5" fill="#ffffff" stroke="#0f172a" stroke-width="2.5"/>
                  <circle cx="366" cy="34" r="5.5" fill="#ffffff" stroke="#0f172a" stroke-width="2.5"/>
                  <rect id="svg-switch-pill" x="296" y="48" width="80" height="20" rx="10" fill="#dcfce7" stroke="#16a34a" stroke-width="1.5"/>
                  <text id="svg-switch-text" x="336" y="62" text-anchor="middle" fill="#166534" font-size="10.5" font-weight="800">SAKELAR: ON</text>
                </g>

                <!-- Beban Interaktif (sentuh untuk ganti Resistor / Rheostat / Lampu) -->
                <g id="svg-load-group" class="svg-clickable" role="button" tabindex="0" aria-label="Ganti jenis beban rangkaian">
                  <rect x="184" y="166" width="124" height="64" rx="10" fill="transparent"/>

                  <!-- 1. Resistor Karbon -->
                  <g id="svg-load-resistor">
                    <rect x="198" y="189" width="96" height="34" rx="9" fill="#fde68a" stroke="#92400e" stroke-width="2.5"/>
                    <rect id="band-1" x="213" y="190.5" width="9" height="31" fill="#dc2626"/>
                    <rect id="band-2" x="230" y="190.5" width="9" height="31" fill="#111827"/>
                    <rect id="band-3" x="247" y="190.5" width="9" height="31" fill="#111827"/>
                    <rect id="band-4" x="271" y="190.5" width="8" height="31" fill="#ca8a04"/>
                    <rect x="198" y="189" width="96" height="34" rx="9" fill="none" stroke="#92400e" stroke-width="2.5"/>
                  </g>

                  <!-- 2. Rheostat / Resistor Variabel -->
                  <g id="svg-load-variable" hidden>
                    <rect x="198" y="191" width="96" height="30" rx="6" fill="#e0f2fe" stroke="#0369a1" stroke-width="2.5"/>
                    <path d="M 208 192 V 220 M 216 192 V 220 M 224 192 V 220 M 232 192 V 220 M 240 192 V 220 M 248 192 V 220 M 256 192 V 220 M 264 192 V 220 M 272 192 V 220 M 280 192 V 220"
                          stroke="#38bdf8" stroke-width="2"/>
                    <g id="svg-rheo-wiper" transform="translate(220 0)">
                      <line x1="0" y1="173" x2="0" y2="188" stroke="#0c4a6e" stroke-width="3.5" stroke-linecap="round"/>
                      <polygon points="-6,184 6,184 0,192" fill="#0c4a6e"/>
                      <rect x="-8" y="168" width="16" height="7" rx="3" fill="#0284c7"/>
                    </g>
                  </g>

                  <!-- 3. Lampu Pijar (Non-Ohmik) -->
                  <g id="svg-load-lamp" hidden>
                    <circle id="svg-lamp-glow" cx="246" cy="200" r="34" fill="url(#lampGlowGrad)" opacity="0"/>
                    <line x1="198" y1="206" x2="225" y2="206" stroke="#1e293b" stroke-width="4"/>
                    <line x1="267" y1="206" x2="294" y2="206" stroke="#1e293b" stroke-width="4"/>
                    <circle cx="246" cy="200" r="21" fill="#fef9c3" stroke="#92400e" stroke-width="2.6"/>
                    <path d="M 227 206 L 236 206 L 240 194 L 246 206 L 252 194 L 256 206 L 265 206"
                          fill="none" stroke="#b45309" stroke-width="2.4" stroke-linejoin="round" id="svg-lamp-filament"/>
                    <rect x="236" y="218" width="20" height="8" rx="3" fill="#64748b" stroke="#334155" stroke-width="1.5"/>
                  </g>

                  <text id="svg-load-label" x="246" y="238" text-anchor="middle" fill="#0f172a" font-size="11.5" font-weight="800">Resistor Karbon • 20 Ω</text>
                  <text x="246" y="250" text-anchor="middle" fill="#64748b" font-size="9.5" font-weight="600">(Sentuh komponen untuk mengganti)</text>
                </g>
              </svg>
            </div>
          </section>

          <div class="sim-readout-grid" aria-live="polite">
            <div class="sim-readout-card">
              <span class="sim-r-label">Tegangan Beban (V)</span>
              <strong class="sim-r-val" id="ro-v">12,0 V</strong>
            </div>
            <div class="sim-readout-card is-accent">
              <span class="sim-r-label">Kuat Arus (I)</span>
              <strong class="sim-r-val" id="ro-i">0,600 A</strong>
              <span class="sim-r-sub" id="ro-ma">600 mA</span>
            </div>
            <div class="sim-readout-card">
              <span class="sim-r-label" id="ro-r-label">Hambatan (R)</span>
              <strong class="sim-r-val" id="ro-r">20,0 Ω</strong>
              <span class="sim-r-sub" id="ro-r-sub" hidden>R₀ = 20 Ω</span>
            </div>
            <div class="sim-readout-card">
              <span class="sim-r-label">Daya Listrik (P)</span>
              <strong class="sim-r-val" id="ro-p">7,20 W</strong>
            </div>
          </div>

          <div class="sim-status-banner is-ok" id="sim-status-banner" role="status" aria-live="polite">
            Rangkaian stabil (Ohmik): I = V / R = 12,0 / 20,0 = 0,600 A.
          </div>
        </div>

        <!-- KOLOM KANAN: Kontrol, Grafik I-V & 3 Tombol Aksi -->
        <div class="sim-right-col">
          <section class="card sim-control-card">
            <div class="sim-ctrl-top">
              <button type="button" class="btn sim-switch-btn is-on" id="btn-switch-toggle" aria-pressed="true">
                ⚡ Sakelar: ON
              </button>
              <div class="sim-load-group" role="group" aria-label="Pilih jenis beban">
                ${loadBtnsHtml}
              </div>
            </div>

            <div class="sim-slider-block">
              <div class="sim-slider-head">
                <label for="slider-v">Tegangan Sumber (<em>V</em>)</label>
                <strong id="val-v">12,0 V</strong>
              </div>
              <div class="sim-slider-row">
                <button type="button" class="btn btn-secondary sim-step-btn" id="btn-v-minus" aria-label="Kurangi tegangan 0,5 volt">−</button>
                <input type="range" id="slider-v" min="0" max="24" step="0.5" value="12" aria-label="Slider tegangan sumber">
                <button type="button" class="btn btn-secondary sim-step-btn" id="btn-v-plus" aria-label="Tambah tegangan 0,5 volt">+</button>
              </div>
            </div>

            <div class="sim-slider-block">
              <div class="sim-slider-head">
                <label for="slider-r" id="label-slider-r">Hambatan Listrik (<em>R</em>)</label>
                <strong id="val-r">20 Ω</strong>
              </div>
              <div class="sim-slider-row">
                <button type="button" class="btn btn-secondary sim-step-btn" id="btn-r-minus" aria-label="Kurangi hambatan 5 ohm">−</button>
                <input type="range" id="slider-r" min="5" max="100" step="5" value="20" aria-label="Slider hambatan listrik">
                <button type="button" class="btn btn-secondary sim-step-btn" id="btn-r-plus" aria-label="Tambah hambatan 5 ohm">+</button>
              </div>
            </div>
          </section>

          <section class="card sim-graph-card">
            <div class="sim-graph-head">
              <h3>Grafik Real-Time Arus (<em>I</em>) vs. Tegangan (<em>V</em>)</h3>
              <div class="sim-graph-legend" aria-hidden="true">
                <span class="leg-item"><i class="leg-dot is-ohmic"></i>Ohmik</span>
                <span class="leg-item"><i class="leg-dot is-lamp"></i>Lampu</span>
                <span class="leg-item"><i class="leg-dot is-active"></i>Aktif</span>
              </div>
            </div>
            <div class="sim-canvas-wrap" id="sim-canvas-wrap">
              <canvas id="sim-graph-canvas" aria-label="Grafik hubungan kuat arus I terhadap tegangan V secara real-time"></canvas>
            </div>
          </section>

          <div class="sim-action-row">
            <button type="button" class="btn btn-success sim-act-btn" id="btn-record-lkpd">
              📋 Catat ke LKPD (<span id="sim-obs-count">0</span>)
            </button>
            <button type="button" class="btn btn-secondary sim-act-btn" id="btn-open-lkpd">
              Lihat LKPD
            </button>
            <button type="button" class="btn btn-secondary btn-danger-outline sim-act-btn" id="btn-reset-sim">
              ↺ Reset
            </button>
          </div>
        </div>
      </div>
    `;

    dom = {
      tip: document.getElementById("sim-scenario-tip"),
      psuV: document.getElementById("svg-psu-v"),
      aMax: document.getElementById("svg-a-max"),
      aNeedle: document.getElementById("svg-a-needle"),
      aVal: document.getElementById("svg-a-val"),
      vNeedle: document.getElementById("svg-v-needle"),
      vVal: document.getElementById("svg-v-val"),
      switchGroup: document.getElementById("svg-switch-group"),
      switchBlade: document.getElementById("svg-switch-blade"),
      switchPill: document.getElementById("svg-switch-pill"),
      switchText: document.getElementById("svg-switch-text"),
      loadGroup: document.getElementById("svg-load-group"),
      loadResistor: document.getElementById("svg-load-resistor"),
      loadVariable: document.getElementById("svg-load-variable"),
      loadLamp: document.getElementById("svg-load-lamp"),
      band1: document.getElementById("band-1"),
      band2: document.getElementById("band-2"),
      band3: document.getElementById("band-3"),
      band4: document.getElementById("band-4"),
      rheoWiper: document.getElementById("svg-rheo-wiper"),
      lampGlow: document.getElementById("svg-lamp-glow"),
      lampFilament: document.getElementById("svg-lamp-filament"),
      loadLabel: document.getElementById("svg-load-label"),
      flowArrows: document.getElementById("sim-flow-arrows"),
      arrowTop: document.getElementById("arrow-top"),
      arrowRight: document.getElementById("arrow-right"),
      arrowBot: document.getElementById("arrow-bot"),
      particles: Array.prototype.slice.call(document.querySelectorAll(".sim-particle")),
      roV: document.getElementById("ro-v"),
      roI: document.getElementById("ro-i"),
      roMa: document.getElementById("ro-ma"),
      roRLabel: document.getElementById("ro-r-label"),
      roR: document.getElementById("ro-r"),
      roRSub: document.getElementById("ro-r-sub"),
      roP: document.getElementById("ro-p"),
      statusBanner: document.getElementById("sim-status-banner"),
      switchBtn: document.getElementById("btn-switch-toggle"),
      sliderV: document.getElementById("slider-v"),
      sliderR: document.getElementById("slider-r"),
      labelR: document.getElementById("label-slider-r"),
      valV: document.getElementById("val-v"),
      valR: document.getElementById("val-r"),
      canvasWrap: document.getElementById("sim-canvas-wrap"),
      canvas: document.getElementById("sim-graph-canvas"),
      obsCount: document.getElementById("sim-obs-count")
    };
  }

  /* ---------- Sinkronisasi UI, SVG & Banner Status ---------- */
  function updateUI(silentAudio) {
    const sim = app.state.simulation;
    const m = getCurrentMetrics();
    const meta = LOAD_META[sim.loadType] || LOAD_META.resistor;

    /* 1. Tombol Skenario & Petunjuk */
    const activeSc = SCENARIOS.find((s) => s.id === activeScenarioId) || SCENARIOS[0];
    root.querySelectorAll("[data-scenario-id]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.scenarioId === activeScenarioId);
    });
    if (dom.tip) dom.tip.textContent = activeSc.tip;

    /* 2. Tombol Aliran */
    const isConv = flowDir === "conventional";
    root.querySelectorAll("[data-flow]").forEach((btn) => {
      const match = btn.dataset.flow === flowDir;
      btn.classList.toggle("is-active", match);
      btn.setAttribute("aria-pressed", String(match));
    });
    if (dom.flowArrows) {
      dom.flowArrows.setAttribute("fill", isConv ? "#d97706" : "#0284c7");
      dom.flowArrows.style.opacity = m.switchClosed && m.currentA > 0.001 ? "1" : "0.25";
    }
    if (dom.arrowTop && dom.arrowRight && dom.arrowBot) {
      if (isConv) {
        dom.arrowTop.setAttribute("points", "246,27 259,34 246,41");
        dom.arrowRight.setAttribute("points", "423,115 437,115 430,128");
        dom.arrowBot.setAttribute("points", "122,199 109,206 122,213");
      } else {
        dom.arrowTop.setAttribute("points", "259,27 246,34 259,41");
        dom.arrowRight.setAttribute("points", "423,128 437,128 430,115");
        dom.arrowBot.setAttribute("points", "109,199 122,206 109,213");
      }
    }

    /* 3. Kontrol Kanan */
    if (dom.switchBtn) {
      dom.switchBtn.classList.toggle("is-on", sim.switchClosed);
      dom.switchBtn.classList.toggle("is-off", !sim.switchClosed);
      dom.switchBtn.setAttribute("aria-pressed", String(sim.switchClosed));
      dom.switchBtn.textContent = sim.switchClosed ? "⚡ Sakelar: ON" : "○ Sakelar: OFF";
    }

    root.querySelectorAll("[data-load-type]").forEach((btn) => {
      const match = btn.dataset.loadType === sim.loadType;
      btn.classList.toggle("is-active", match);
      btn.setAttribute("aria-pressed", String(match));
    });

    if (dom.sliderV) dom.sliderV.value = String(sim.voltage);
    if (dom.sliderR) dom.sliderR.value = String(sim.resistance);
    if (dom.valV) dom.valV.textContent = fmt(sim.voltage, 1) + " V";
    if (dom.valR) dom.valR.textContent = Math.round(sim.resistance) + " Ω";
    if (dom.labelR) {
      dom.labelR.innerHTML = sim.loadType === "lamp"
        ? "Hambatan Dasar Dingin (<em>R₀</em>)"
        : "Hambatan Listrik (<em>R</em>)";
    }

    /* 4. SVG Catu Daya, Amperemeter & Voltmeter */
    if (dom.psuV) dom.psuV.textContent = fmt(sim.voltage, 1) + " V";

    const aMax = getAmmeterMaxScale(m.currentA);
    const aFrac = clamp(m.currentA / aMax, 0, 1);
    const aDeg = -60 + aFrac * 120;
    if (dom.aMax) dom.aMax.textContent = String(aMax);
    if (dom.aNeedle) dom.aNeedle.setAttribute("transform", "rotate(" + aDeg.toFixed(1) + " 166 43)");
    if (dom.aVal) dom.aVal.textContent = fmt(m.currentA, 2) + " A";

    const vFrac = clamp(m.vLoad / 24, 0, 1);
    const vDeg = -60 + vFrac * 120;
    if (dom.vNeedle) dom.vNeedle.setAttribute("transform", "rotate(" + vDeg.toFixed(1) + " 246 137)");
    if (dom.vVal) dom.vVal.textContent = fmt(m.vLoad, 1) + " V";

    /* 5. SVG Sakelar */
    if (dom.switchBlade && dom.switchPill && dom.switchText) {
      if (sim.switchClosed) {
        dom.switchBlade.setAttribute("x2", "366");
        dom.switchBlade.setAttribute("y2", "34");
        dom.switchBlade.setAttribute("stroke", "#16a34a");
        dom.switchPill.setAttribute("fill", "#dcfce7");
        dom.switchPill.setAttribute("stroke", "#16a34a");
        dom.switchText.setAttribute("fill", "#166534");
        dom.switchText.textContent = "SAKELAR: ON";
      } else {
        dom.switchBlade.setAttribute("x2", "356");
        dom.switchBlade.setAttribute("y2", "10");
        dom.switchBlade.setAttribute("stroke", "#64748b");
        dom.switchPill.setAttribute("fill", "#f1f5f9");
        dom.switchPill.setAttribute("stroke", "#94a3b8");
        dom.switchText.setAttribute("fill", "#334155");
        dom.switchText.textContent = "SAKELAR: OFF";
      }
    }

    /* 6. SVG Beban (Resistor / Rheostat / Lampu) */
    if (dom.loadResistor) dom.loadResistor.setAttribute("hidden", sim.loadType === "resistor" ? null : "");
    if (dom.loadVariable) dom.loadVariable.setAttribute("hidden", sim.loadType === "variable" ? null : "");
    if (dom.loadLamp) dom.loadLamp.setAttribute("hidden", sim.loadType === "lamp" ? null : "");

    if (dom.loadResistor) {
      if (sim.loadType === "resistor") dom.loadResistor.removeAttribute("hidden");
      else dom.loadResistor.setAttribute("hidden", "");
    }
    if (dom.loadVariable) {
      if (sim.loadType === "variable") dom.loadVariable.removeAttribute("hidden");
      else dom.loadVariable.setAttribute("hidden", "");
    }
    if (dom.loadLamp) {
      if (sim.loadType === "lamp") dom.loadLamp.removeAttribute("hidden");
      else dom.loadLamp.setAttribute("hidden", "");
    }

    if (sim.loadType === "resistor") {
      const cols = getResistorBandColors(sim.resistance);
      if (dom.band1) dom.band1.setAttribute("fill", cols[0]);
      if (dom.band2) dom.band2.setAttribute("fill", cols[1]);
      if (dom.band3) dom.band3.setAttribute("fill", cols[2]);
      if (dom.band4) dom.band4.setAttribute("fill", cols[3]);
    } else if (sim.loadType === "variable" && dom.rheoWiper) {
      const wx = 206 + ((sim.resistance - 5) / 95) * 80;
      dom.rheoWiper.setAttribute("transform", "translate(" + wx.toFixed(1) + " 0)");
    } else if (sim.loadType === "lamp" && dom.lampGlow && dom.lampFilament) {
      const glow = m.switchClosed ? clamp(m.powerW / 12, 0, 1) : 0;
      dom.lampGlow.setAttribute("opacity", glow.toFixed(2));
      dom.lampGlow.setAttribute("r", (22 + glow * 18).toFixed(1));
      dom.lampFilament.setAttribute("stroke", glow > 0.25 ? "#ea580c" : "#64748b");
    }

    if (dom.loadLabel) {
      const dispR = sim.loadType === "lamp" ? fmt(m.rEffective, 1) : Math.round(sim.resistance);
      dom.loadLabel.textContent = meta.label + " • " + dispR + " Ω";
    }

    /* 7. Readout Cards */
    if (dom.roV) dom.roV.textContent = fmt(m.vLoad, 1) + " V";
    if (dom.roI) dom.roI.textContent = fmt(m.currentA, 3) + " A";
    if (dom.roMa) dom.roMa.textContent = Math.round(m.currentA * 1000) + " mA";
    if (dom.roR) dom.roR.textContent = fmt(m.rEffective, 1) + " Ω";
    if (dom.roRLabel && dom.roRSub) {
      if (sim.loadType === "lamp") {
        dom.roRLabel.textContent = "Hambatan Efektif";
        dom.roRSub.textContent = "R₀ dingin = " + Math.round(sim.resistance) + " Ω";
        dom.roRSub.hidden = false;
      } else {
        dom.roRLabel.textContent = "Hambatan (R)";
        dom.roRSub.hidden = true;
      }
    }
    if (dom.roP) dom.roP.textContent = fmt(m.powerW, 2) + " W";

    /* 8. Jumlah Data LKPD */
    if (dom.obsCount) {
      dom.obsCount.textContent = String(Array.isArray(app.state.observations) ? app.state.observations.length : 0);
    }

    /* 9. Banner Status + Bunyi Overload 1x */
    if (dom.statusBanner) {
      dom.statusBanner.classList.remove("is-ok", "is-warn", "is-danger", "is-off");
      if (!m.switchClosed) {
        dom.statusBanner.classList.add("is-off");
        dom.statusBanner.textContent = "Sakelar terbuka (OFF) — arus berhenti mengalir (0,000 A) dan tegangan pada beban 0,0 V.";
      } else if (m.isOverload) {
        dom.statusBanner.classList.add("is-danger");
        dom.statusBanner.textContent =
          "PERINGATAN OVERLOAD! Daya " + fmt(m.powerW, 2) + " W / arus " + fmt(m.currentA, 3) +
          " A melebihi batas aman (25 W / 2,5 A). Turunkan V atau naikkan R!";
      } else if (m.isCaution) {
        dom.statusBanner.classList.add("is-warn");
        dom.statusBanner.textContent =
          "Mendekati batas daya tinggi: P = " + fmt(m.powerW, 2) + " W (" +
          (sim.loadType === "lamp" ? "Lampu berpijar sangat terang" : "Resistor mulai panas") + ").";
      } else if (m.vSource <= 0) {
        dom.statusBanner.classList.add("is-off");
        dom.statusBanner.textContent = "Tegangan sumber 0,0 V — tidak ada beda potensial yang mendorong arus listrik.";
      } else if (sim.loadType === "lamp") {
        dom.statusBanner.classList.add("is-warn");
        dom.statusBanner.textContent =
          "Non-Ohmik (Lampu Pijar): R efektif naik menjadi " + fmt(m.rEffective, 1) +
          " Ω dari R₀ " + Math.round(sim.resistance) + " Ω, sehingga kurva I–V melandai.";
      } else {
        dom.statusBanner.classList.add("is-ok");
        dom.statusBanner.textContent =
          "Rangkaian stabil (Ohmik): I = V / R = " + fmt(m.vLoad, 1) + " / " +
          fmt(m.rEffective, 1) + " = " + fmt(m.currentA, 3) + " A.";
      }
    }

    if (!silentAudio && m.isOverload && !wasOverload) {
      playOverloadOnce();
    }
    wasOverload = m.isOverload;

    /* 10. Warna Partikel */
    const pColor = isConv ? "#facc15" : "#0ea5e9";
    const pActive = m.switchClosed && m.currentA > 0.001;
    dom.particles.forEach((el) => {
      el.setAttribute("fill", pActive ? pColor : "#94a3b8");
      el.setAttribute("opacity", pActive ? "0.95" : "0.35");
    });

    /* 11. Render Grafik Canvas */
    drawGraph();
  }

  /* ---------- Render Grafik Real-Time Anti-Overlap ---------- */
  function drawGraph() {
    const canvas = dom.canvas;
    const wrap = dom.canvasWrap;
    if (!canvas || !wrap) return;

    const rect = wrap.getBoundingClientRect();
    if (rect.width < 20 || rect.height < 20) return;

    const cssW = Math.floor(rect.width);
    const cssH = Math.floor(rect.height);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.floor(cssW * dpr);
    const targetH = Math.floor(cssH * dpr);

    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);

    /* Margin aman agar angka 0–24 & judul sumbu selalu di dalam batas kanvas */
    const pad = {
      top: 10,
      right: 16,
      bottom: 35,
      left: 48
    };
    const plotW = Math.max(40, cssW - pad.left - pad.right);
    const plotH = Math.max(40, cssH - pad.top - pad.bottom);

    const sim = app.state.simulation;
    const m = getCurrentMetrics();
    const ohmicMaxI = 24 / sim.resistance;
    const peakI = Math.max(ohmicMaxI, m.currentA, 0.25);
    const maxI = getNiceMaxI(peakI);
    const stepsY = 4;

    function xOf(v) {
      return pad.left + (v / 24) * plotW;
    }
    function yOf(iVal) {
      return pad.top + plotH - (clamp(iVal, 0, maxI) / maxI) * plotH;
    }

    /* Latar Plot */
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(pad.left, pad.top, plotW, plotH);

    /* Grid Horizontal & Tick Y (4 interval bersih) */
    ctx.font = "700 10.5px system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif";
    ctx.textBaseline = "middle";
    for (let s = 0; s <= stepsY; s += 1) {
      const valI = (maxI / stepsY) * s;
      const py = yOf(valI);

      ctx.strokeStyle = s === 0 ? "#0f172a" : "#e2e8f0";
      ctx.lineWidth = s === 0 ? 1.5 : 1;
      ctx.beginPath();
      ctx.moveTo(pad.left, py);
      ctx.lineTo(pad.left + plotW, py);
      ctx.stroke();

      ctx.fillStyle = "#475569";
      ctx.textAlign = "right";
      ctx.fillText(fmt(valI, 1), pad.left - 7, py);
    }

    /* Grid Vertikal & Tick X (0, 6, 12, 18, 24) */
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    const xTicks = [0, 6, 12, 18, 24];
    for (let t = 0; t < xTicks.length; t += 1) {
      const vTick = xTicks[t];
      const px = xOf(vTick);

      ctx.strokeStyle = vTick === 0 ? "#0f172a" : "#e2e8f0";
      ctx.lineWidth = vTick === 0 ? 1.5 : 1;
      ctx.beginPath();
      ctx.moveTo(px, pad.top);
      ctx.lineTo(px, pad.top + plotH);
      ctx.stroke();

      ctx.fillStyle = "#475569";
      ctx.fillText(String(vTick), px, pad.top + plotH + 14);
    }

    /* Judul Sumbu X (terkunci 6 px di atas tepi bawah kanvas) */
    ctx.fillStyle = "#0f172a";
    ctx.font = "800 10.5px system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.fillText("Tegangan V (Volt)", pad.left + plotW / 2, pad.top + plotH + 29);

    /* Judul Sumbu Y */
    ctx.save();
    ctx.translate(12, pad.top + plotH / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = "#0f172a";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("Arus I (A)", 0, 0);
    ctx.restore();

    /* Kurva Teoritis Ohmik (biru) */
    ctx.save();
    ctx.strokeStyle = "#0369a1";
    ctx.lineWidth = sim.loadType === "lamp" ? 2 : 2.6;
    if (sim.loadType === "lamp") ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(xOf(0), yOf(0));
    ctx.lineTo(xOf(24), yOf(24 / sim.resistance));
    ctx.stroke();
    ctx.restore();

    /* Kurva Non-Ohmik Lampu Pijar (oranye) saat mode lampu atau skenario 3 */
    if (sim.loadType === "lamp" || activeScenarioId === "s3") {
      ctx.save();
      ctx.strokeStyle = "#d97706";
      ctx.lineWidth = sim.loadType === "lamp" ? 2.6 : 1.8;
      ctx.beginPath();
      for (let v = 0; v <= 24; v += 0.5) {
        const iLamp = v / getLampEffectiveR(v, sim.resistance);
        const px = xOf(v);
        const py = yOf(iLamp);
        if (v === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.restore();
    }

    /* Plot Titik Data LKPD (hanya yang muat dalam skala Y aktif) */
    const obs = Array.isArray(app.state.observations) ? app.state.observations : [];
    for (let k = 0; k < obs.length; k += 1) {
      const row = obs[k];
      if (!row || !row.switchClosed) continue;
      if (row.vLoad < 0 || row.vLoad > 24 || row.currentA > maxI * 1.02) continue;

      const ox = xOf(row.vLoad);
      const oy = yOf(row.currentA);
      ctx.beginPath();
      ctx.arc(ox, oy, 3.6, 0, Math.PI * 2);
      ctx.fillStyle = row.loadType === "lamp" ? "#f59e0b" : "#0284c7";
      ctx.fill();
      ctx.lineWidth = 1.3;
      ctx.strokeStyle = "#ffffff";
      ctx.stroke();
    }

    /* Garis Bantu & Titik Operasional Aktif (Merah) */
    if (m.switchClosed) {
      const ax = xOf(m.vLoad);
      const ay = yOf(m.currentA);

      ctx.save();
      ctx.strokeStyle = "rgba(220, 38, 38, 0.55)";
      ctx.lineWidth = 1.4;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(pad.left, ay);
      ctx.lineTo(ax, ay);
      ctx.lineTo(ax, pad.top + plotH);
      ctx.stroke();
      ctx.restore();

      ctx.beginPath();
      ctx.arc(ax, ay, 5.2, 0, Math.PI * 2);
      ctx.fillStyle = "#dc2626";
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#ffffff";
      ctx.stroke();
    }
  }

  /* ---------- Animasi Partikel Arus ---------- */
  function positionParticles() {
    const spacing = TOTAL_WIRE_LEN / PARTICLE_COUNT;
    for (let i = 0; i < dom.particles.length; i += 1) {
      const pt = getPointOnWire(particleOffset + i * spacing);
      dom.particles[i].setAttribute("cx", pt.x.toFixed(1));
      dom.particles[i].setAttribute("cy", pt.y.toFixed(1));
    }
  }

  function stepAnimation(ts) {
    if (!lastFrameTime) lastFrameTime = ts;
    const dt = Math.min((ts - lastFrameTime) / 1000, 0.05);
    lastFrameTime = ts;

    const m = getCurrentMetrics();
    if (m.switchClosed && m.currentA > 0.001) {
      const speed = 35 + Math.min(m.currentA, 2.5) * 85; // px/detik
      const dir = flowDir === "conventional" ? 1 : -1;
      particleOffset = (particleOffset + dir * speed * dt) % TOTAL_WIRE_LEN;
    }

    positionParticles();
    rafId = window.requestAnimationFrame(stepAnimation);
  }

  function startAnimation() {
    if (rafId !== null || document.hidden) return;
    lastFrameTime = 0;
    rafId = window.requestAnimationFrame(stepAnimation);
  }

  function stopAnimation() {
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  /* ---------- Aksi Interaktif ---------- */
  function applyScenario(scenarioId) {
    const sc = SCENARIOS.find((s) => s.id === scenarioId);
    if (!sc) return;

    activeScenarioId = sc.id;
    app.state.simulation.loadType = sc.preset.loadType;
    app.state.simulation.voltage = sc.preset.voltage;
    app.state.simulation.resistance = sc.preset.resistance;
    app.state.simulation.switchClosed = sc.preset.switchClosed;

    playAudio("click");
    updateUI(false);
    app.showToast(sc.title + " diaktifkan");
  }

  function setLoadType(type) {
    if (!Object.prototype.hasOwnProperty.call(LOAD_META, type)) return;
    if (app.state.simulation.loadType === type) return;
    app.state.simulation.loadType = type;
    playAudio("click");
    updateUI(false);
  }

  function cycleLoadType() {
    const idx = LOAD_ORDER.indexOf(app.state.simulation.loadType);
    const next = LOAD_ORDER[(idx + 1) % LOAD_ORDER.length];
    setLoadType(next);
    app.showToast("Beban diganti ke " + LOAD_META[next].label);
  }

  function toggleSwitch() {
    app.state.simulation.switchClosed = !app.state.simulation.switchClosed;
    playAudio("toggle", "click");
    updateUI(false);
  }

  function setVoltage(val) {
    const rounded = Math.round(clamp(val, 0, 24) * 2) / 2;
    app.state.simulation.voltage = rounded;
    updateUI(false);
  }

  function setResistance(val) {
    const rounded = Math.round(clamp(val, 5, 100) / 5) * 5;
    app.state.simulation.resistance = rounded;
    updateUI(false);
  }

  function recordObservation() {
    const m = getCurrentMetrics();
    const meta = LOAD_META[m.loadType] || LOAD_META.resistor;
    const sc = SCENARIOS.find((s) => s.id === activeScenarioId);

    const entry = {
      id: "sim-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6),
      scenario: sc ? sc.title : "Eksplorasi",
      loadType: m.loadType,
      loadLabel: meta.label,
      vSource: Number(m.vSource.toFixed(1)),
      vLoad: Number(m.vLoad.toFixed(1)),
      rNominal: Number(m.rNominal.toFixed(1)),
      rEffective: Number(m.rEffective.toFixed(1)),
      currentA: Number(m.currentA.toFixed(3)),
      powerW: Number(m.powerW.toFixed(2)),
      switchClosed: m.switchClosed,
      timestamp: new Date().toLocaleTimeString("id-ID", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit"
      })
    };

    if (!Array.isArray(app.state.observations)) app.state.observations = [];
    app.state.observations.push(entry);
    app.safeSave(STORAGE_KEY_OBS, app.state.observations);

    playAudio("record", "correct");
    updateUI(true);

    if (window.LabLkpd && typeof window.LabLkpd.refresh === "function") {
      window.LabLkpd.refresh();
    }
    app.showToast("Data tercatat ke LKPD (total: " + app.state.observations.length + ")");
  }

  function confirmReset() {
    app.showConfirm({
      title: "Reset Pengaturan Simulasi?",
      message: "Nilai V, R, beban, dan sakelar akan dikembalikan ke posisi awal (12,0 V; 20 Ω; Resistor Karbon; ON). Data di tabel LKPD tidak ikut terhapus.",
      okLabel: "Ya, Reset",
      onConfirm() {
        activeScenarioId = "s1";
        flowDir = "conventional";
        app.state.simulation.voltage = 12.0;
        app.state.simulation.resistance = 20;
        app.state.simulation.switchClosed = true;
        app.state.simulation.loadType = "resistor";
        wasOverload = false;
        playAudio("click");
        updateUI(true);
        app.showToast("Simulasi dikembalikan ke pengaturan awal");
      }
    });
  }

  function bindResize() {
    const scheduleDraw = () => {
      if (!root || root.hidden) return;
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        drawGraph();
      }, 40);
    };

    window.addEventListener("resize", scheduleDraw);

    if (typeof ResizeObserver === "function" && dom.canvasWrap) {
      try {
        resizeObserver = new ResizeObserver(scheduleDraw);
        resizeObserver.observe(dom.canvasWrap);
      } catch (err) {
        // Fallback aman ke window resize listener
      }
    }

    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        stopAnimation();
      } else if (root && !root.hidden) {
        startAnimation();
      }
    });
  }

  function bindEvents() {
    root.querySelectorAll("[data-scenario-id]").forEach((btn) => {
      btn.addEventListener("click", () => applyScenario(btn.dataset.scenarioId));
    });

    root.querySelectorAll("[data-flow]").forEach((btn) => {
      btn.addEventListener("click", () => {
        flowDir = btn.dataset.flow;
        playAudio("click");
        updateUI(true);
      });
    });

    root.querySelectorAll("[data-load-type]").forEach((btn) => {
      btn.addEventListener("click", () => setLoadType(btn.dataset.loadType));
    });

    if (dom.switchBtn) dom.switchBtn.addEventListener("click", toggleSwitch);

    if (dom.switchGroup) {
      dom.switchGroup.addEventListener("click", toggleSwitch);
      dom.switchGroup.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          toggleSwitch();
        }
      });
    }

    if (dom.loadGroup) {
      dom.loadGroup.addEventListener("click", cycleLoadType);
      dom.loadGroup.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          cycleLoadType();
        }
      });
    }

    if (dom.sliderV) {
      dom.sliderV.addEventListener("input", (e) => setVoltage(parseFloat(e.target.value)));
    }
    const vMinus = document.getElementById("btn-v-minus");
    const vPlus = document.getElementById("btn-v-plus");
    if (vMinus) {
      vMinus.addEventListener("click", () => {
        playAudio("click");
        setVoltage(app.state.simulation.voltage - 0.5);
      });
    }
    if (vPlus) {
      vPlus.addEventListener("click", () => {
        playAudio("click");
        setVoltage(app.state.simulation.voltage + 0.5);
      });
    }

    if (dom.sliderR) {
      dom.sliderR.addEventListener("input", (e) => setResistance(parseFloat(e.target.value)));
    }
    const rMinus = document.getElementById("btn-r-minus");
    const rPlus = document.getElementById("btn-r-plus");
    if (rMinus) {
      rMinus.addEventListener("click", () => {
        playAudio("click");
        setResistance(app.state.simulation.resistance - 5);
      });
    }
    if (rPlus) {
      rPlus.addEventListener("click", () => {
        playAudio("click");
        setResistance(app.state.simulation.resistance + 5);
      });
    }

    const recBtn = document.getElementById("btn-record-lkpd");
    const openLkpdBtn = document.getElementById("btn-open-lkpd");
    const resetBtn = document.getElementById("btn-reset-sim");

    if (recBtn) recBtn.addEventListener("click", recordObservation);
    if (openLkpdBtn) {
      openLkpdBtn.addEventListener("click", () => {
        playAudio("click");
        app.goToStep("lkpd");
      });
    }
    if (resetBtn) resetBtn.addEventListener("click", confirmReset);
  }

  /* ---------- Antarmuka Modul Publik ---------- */
  window.LabSimulation = {
    init(appInstance) {
      app = appInstance;
      root = document.getElementById("screen-simulasi");
      if (!root) return;

      buildMarkup();
      bindEvents();
      bindResize();
      positionParticles();
      updateUI(true);
    },

    onEnter() {
      updateUI(true);
      /* Gambar ulang setelah layout flex layar aktif selesai dihitung */
      window.requestAnimationFrame(() => {
        drawGraph();
      });
      startAnimation();
    },

    stop() {
      stopAnimation();
    },

    refresh() {
      updateUI(true);
    }
  };
})();
