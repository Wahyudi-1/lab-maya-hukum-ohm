/* =========================================================
   Lab Maya Hukum Ohm — app.js (Zero-Scroll + Paginasi)
   Router SPA, state global, Cover, Panduan berhalaman & Kreator
   Kompatibel Chrome 64+, Edge 79+, Firefox 67+, Opera 51+, Safari 12+
   ========================================================= */
(() => {
  "use strict";

  const STEPS = [
    { id: "cover", label: "Laman Muka" },
    { id: "panduan", label: "Panduan & Teori" },
    { id: "simulasi", label: "Simulasi" },
    { id: "lkpd", label: "LKPD & Evaluasi" },
    { id: "kreator", label: "Identitas Kreator" }
  ];

  const appState = {
    currentStepIndex: 0,
    visitedSteps: new Set(["cover"]),
    panduanTab: "teori",
    audioMuted: false,
    simulation: {
      voltage: 12.0,
      resistance: 20,
      switchClosed: true,
      loadType: "resistor"
    },
    observations: [],
    reflections: { q1: "", q2: "", q3: "" },
    quizAnswers: {},
    quizSubmitted: false
  };

  let toastTimer = null;
  let confirmCallback = null;
  let lastFocusedEl = null;
  let teoriPager = null;
  let prosedurPager = null;

  /* ---------- Helper Keamanan & Penyimpanan ---------- */
  function escapeHtml(text) {
    const str = text === null || text === undefined ? "" : String(text);
    return str
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function safeSave(key, data) {
    try {
      localStorage.setItem(key, JSON.stringify(data));
    } catch (err) {
      // Fallback diam-diam ke state memori jika iframe membatasi storage
    }
  }

  function safeLoad(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (err) {
      return fallback;
    }
  }

  function playSfx(methodName) {
    if (appState.audioMuted) return;
    if (window.LabAudio && typeof window.LabAudio[methodName] === "function") {
      try {
        window.LabAudio[methodName]();
      } catch (err) {
        // Abaikan bila perangkat tidak mendukung Web Audio API
      }
    }
  }

  /* ---------- Helper Paginasi Sub-Halaman (Zero-Scroll) ---------- */
  function setupSubPager(config) {
    const pages = document.querySelectorAll(config.pageSelector);
    const prevBtn = document.getElementById(config.prevId);
    const nextBtn = document.getElementById(config.nextId);
    const infoEl = document.getElementById(config.infoId);
    const dotsEl = config.dotsId ? document.getElementById(config.dotsId) : null;
    const total = pages.length;
    let current = 1;

    if (!total) return null;

    function render() {
      for (let i = 0; i < total; i += 1) {
        pages[i].hidden = (i + 1) !== current;
      }

      if (prevBtn) {
        prevBtn.disabled = current <= 1;
      }

      if (nextBtn) {
        const atEnd = current >= total;
        nextBtn.textContent = atEnd
          ? (config.doneLabel || "Selesai")
          : (config.nextLabel || "Lanjutan →");
        nextBtn.disabled = atEnd && typeof config.onDone !== "function";
      }

      if (infoEl) {
        infoEl.textContent = "Halaman " + current + " dari " + total;
      }

      if (dotsEl) {
        let dotsHtml = "";
        for (let d = 1; d <= total; d += 1) {
          dotsHtml +=
            '<span class="subpage-dot' +
            (d === current ? " is-active" : "") +
            '" aria-hidden="true"></span>';
        }
        dotsEl.innerHTML = dotsHtml;
      }

      const stageBody = document.querySelector(".stage-body");
      if (stageBody) stageBody.scrollTop = 0;
    }

    if (prevBtn) {
      prevBtn.addEventListener("click", () => {
        if (current > 1) {
          current -= 1;
          playSfx("click");
          render();
        }
      });
    }

    if (nextBtn) {
      nextBtn.addEventListener("click", () => {
        if (current < total) {
          current += 1;
          playSfx("click");
          render();
        } else if (typeof config.onDone === "function") {
          playSfx("click");
          config.onDone();
        }
      });
    }

    render();

    return {
      goTo(pageNum) {
        current = Math.min(total, Math.max(1, Number(pageNum) || 1));
        render();
      },
      getCurrent() {
        return current;
      },
      getTotal() {
        return total;
      }
    };
  }

  /* ---------- Notifikasi Toast & Modal Konfirmasi Inline ---------- */
  function showToast(message, durationMs = 2600) {
    const toast = document.getElementById("lab-toast");
    if (!toast) return;
    toast.textContent = message === null || message === undefined ? "" : String(message);
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.hidden = true;
    }, durationMs);
  }

  function closeConfirmModal() {
    const modal = document.getElementById("confirm-modal");
    if (!modal || modal.hidden) return;
    modal.hidden = true;
    confirmCallback = null;
    if (lastFocusedEl && typeof lastFocusedEl.focus === "function") {
      lastFocusedEl.focus();
    }
    lastFocusedEl = null;
  }

  function showConfirm({ title, message, okLabel = "Ya, Lanjutkan", onConfirm }) {
    const modal = document.getElementById("confirm-modal");
    const titleEl = document.getElementById("confirm-title");
    const msgEl = document.getElementById("confirm-message");
    const okBtn = document.getElementById("confirm-ok");
    const cancelBtn = document.getElementById("confirm-cancel");

    if (!modal || !titleEl || !msgEl || !okBtn || !cancelBtn) return;

    lastFocusedEl = document.activeElement;
    titleEl.textContent = title || "Konfirmasi";
    msgEl.textContent = message || "Apakah kamu yakin?";
    okBtn.textContent = okLabel;
    confirmCallback = typeof onConfirm === "function" ? onConfirm : null;
    modal.hidden = false;
    cancelBtn.focus();
  }

  /* ---------- Render Layar 1: Laman Muka (Cover) ---------- */
  function renderCover() {
    const container = document.getElementById("screen-cover");
    if (!container) return;

    container.innerHTML = `
      <div class="cover-layout">
        <div class="cover-copy">
          <span class="cover-badge">Simulasi Praktikum Interaktif</span>
          <h2 class="cover-heading">Laboratorium Maya<br>Hukum Ohm</h2>
          <p class="cover-desc">
            Atur besar tegangan dan hambatan listrik secara mandiri, amati jarum amperemeter
            serta voltmeter, lalu buktikan hubungan <strong>V</strong>, <strong>I</strong>, dan
            <strong>R</strong> melalui grafik serta eksperimen langsung.
          </p>
          <ul class="cover-highlights">
            <li>Simulasi dua arah dengan beban ohmik &amp; non-ohmik</li>
            <li>Pencatatan data otomatis ke lembar kerja (LKPD)</li>
            <li>Evaluasi studi kasus dengan umpan balik instan</li>
          </ul>
          <div class="cover-actions">
            <button type="button" class="btn btn-primary btn-lg" id="btn-start-lab">
              Mulai Lab Maya →
            </button>
            <button type="button" class="btn btn-secondary btn-lg" id="btn-open-theory">
              Baca Teori Dulu
            </button>
          </div>
        </div>

        <figure class="cover-visual" aria-label="Ilustrasi rangkaian listrik arus searah dengan amperemeter seri dan voltmeter paralel">
          <svg viewBox="0 0 460 310" class="hero-svg" role="img" aria-labelledby="hero-svg-title">
            <title id="hero-svg-title">Skema rangkaian DC Hukum Ohm: sumber 12,0 V, amperemeter 0,60 A seri, sakelar tertutup, resistor 20 Ohm, dan voltmeter 12,0 V paralel</title>
            <defs>
              <pattern id="bpGrid" width="22" height="22" patternUnits="userSpaceOnUse">
                <path d="M 22 0 L 0 0 0 22" fill="none" stroke="rgba(186,230,253,0.14)" stroke-width="1"/>
              </pattern>
            </defs>

            <rect x="0" y="0" width="460" height="310" rx="20" fill="#0c4a6e"/>
            <rect x="0" y="0" width="460" height="310" rx="20" fill="url(#bpGrid)"/>

            <!-- Jalur Kabel Utama -->
            <path d="M 76 68 H 390 V 248 H 76 Z" fill="none" stroke="#38bdf8" stroke-width="6" stroke-linejoin="round"/>
            <path class="wire-flow" d="M 76 68 H 390 V 248 H 76 Z" fill="none" stroke="#fde047" stroke-width="3.5" stroke-linejoin="round" stroke-dasharray="10 16"/>

            <!-- Cabang Paralel Voltmeter -->
            <path d="M 152 248 V 176 H 204 M 256 176 H 308 V 248" fill="none" stroke="#7dd3fc" stroke-width="4" stroke-linejoin="round"/>
            <circle cx="152" cy="248" r="5" fill="#fde047"/>
            <circle cx="308" cy="248" r="5" fill="#fde047"/>

            <!-- Catu Daya DC (Kiri) -->
            <rect x="28" y="112" width="96" height="92" rx="12" fill="#0f172a" stroke="#7dd3fc" stroke-width="3"/>
            <text x="76" y="138" text-anchor="middle" fill="#bae6fd" font-size="11" font-weight="700">CATU DAYA DC</text>
            <rect x="42" y="147" width="68" height="28" rx="6" fill="#020617" stroke="#38bdf8" stroke-width="1.5"/>
            <text x="76" y="166" text-anchor="middle" fill="#38bdf8" font-size="15" font-weight="800">12,0 V</text>
            <text x="76" y="193" text-anchor="middle" fill="#f87171" font-size="12" font-weight="800">−    |    +</text>
            <circle cx="76" cy="112" r="5" fill="#f87171"/>
            <circle cx="76" cy="204" r="5" fill="#94a3b8"/>
            <text x="93" y="102" fill="#fecaca" font-size="13" font-weight="800">+</text>
            <text x="93" y="224" fill="#e2e8f0" font-size="15" font-weight="800">−</text>

            <!-- Amperemeter (Atas Kiri - Seri) -->
            <circle cx="182" cy="68" r="27" fill="#ffffff" stroke="#0284c7" stroke-width="4"/>
            <text x="182" y="75" text-anchor="middle" fill="#0c4a6e" font-size="22" font-weight="900">A</text>
            <line x1="182" y1="68" x2="196" y2="52" stroke="#dc2626" stroke-width="2.5" stroke-linecap="round"/>
            <rect x="148" y="102" width="68" height="22" rx="6" fill="#0f172a"/>
            <text x="182" y="117" text-anchor="middle" fill="#fde047" font-size="12" font-weight="700">0,60 A</text>

            <!-- Sakelar Tertutup (Atas Kanan) -->
            <rect x="274" y="54" width="64" height="28" rx="8" fill="#0c4a6e"/>
            <circle cx="282" cy="68" r="5.5" fill="#ffffff" stroke="#38bdf8" stroke-width="2"/>
            <circle cx="330" cy="68" r="5.5" fill="#ffffff" stroke="#38bdf8" stroke-width="2"/>
            <line x1="286" y1="66" x2="326" y2="66" stroke="#4ade80" stroke-width="5" stroke-linecap="round"/>
            <text x="306" y="45" text-anchor="middle" fill="#bbf7d0" font-size="11" font-weight="700">SAKELAR: ON</text>

            <!-- Voltmeter (Paralel) -->
            <circle cx="230" cy="176" r="27" fill="#ffffff" stroke="#d97706" stroke-width="4"/>
            <text x="230" y="183" text-anchor="middle" fill="#92400e" font-size="22" font-weight="900">V</text>
            <rect x="196" y="124" width="68" height="22" rx="6" fill="#0f172a"/>
            <text x="230" y="139" text-anchor="middle" fill="#fcd34d" font-size="12" font-weight="700">12,0 V</text>

            <!-- Resistor 20 Ohm (Merah-Hitam-Hitam-Emas) -->
            <rect x="186" y="232" width="88" height="32" rx="9" fill="#fde68a" stroke="#92400e" stroke-width="2.5"/>
            <rect x="200" y="233" width="8" height="30" fill="#dc2626"/>
            <rect x="216" y="233" width="8" height="30" fill="#0f172a"/>
            <rect x="232" y="233" width="8" height="30" fill="#0f172a"/>
            <rect x="252" y="233" width="7" height="30" fill="#ca8a04"/>
            <text x="230" y="286" text-anchor="middle" fill="#f8fafc" font-size="13" font-weight="700">Resistor R = 20 Ω</text>

            <!-- Badge Rumus -->
            <rect x="330" y="132" width="96" height="44" rx="10" fill="rgba(15,23,42,0.82)" stroke="#38bdf8" stroke-width="1.5"/>
            <text x="378" y="159" text-anchor="middle" fill="#ffffff" font-size="16" font-weight="800">V = I · R</text>
          </svg>
        </figure>
      </div>
    `;

    const startBtn = document.getElementById("btn-start-lab");
    const theoryBtn = document.getElementById("btn-open-theory");
    if (startBtn) {
      startBtn.addEventListener("click", () => {
        playSfx("click");
        goToStep("simulasi");
      });
    }
    if (theoryBtn) {
      theoryBtn.addEventListener("click", () => {
        playSfx("click");
        appState.panduanTab = "teori";
        if (teoriPager) teoriPager.goTo(1);
        updatePanduanTabs();
        goToStep("panduan");
      });
    }
  }

  /* ---------- Render Layar 2: Panduan & Teori (Paginasi Zero-Scroll) ---------- */
  function renderPanduan() {
    const container = document.getElementById("screen-panduan");
    if (!container) return;

    container.innerHTML = `
      <div class="screen-header-bar">
        <div>
          <h2 class="section-title">Panduan &amp; Materi Dasar</h2>
          <p class="section-subtitle">Pahami konsep inti dan langkah praktikum sebelum mulai mengatur rangkaian.</p>
        </div>
        <div class="tab-bar" role="tablist" aria-label="Tab panduan dan teori">
          <button type="button" class="tab-btn is-active" role="tab" id="tab-teori" aria-selected="true" aria-controls="panel-teori" data-panduan-tab="teori">
            📘 Teori
          </button>
          <button type="button" class="tab-btn" role="tab" id="tab-prosedur" aria-selected="false" aria-controls="panel-prosedur" data-panduan-tab="prosedur">
            🧪 Prosedur Percobaan
          </button>
        </div>
      </div>

      <!-- Panel 1: Teori (2 sub-halaman) -->
      <div id="panel-teori" role="tabpanel" aria-labelledby="tab-teori" class="panduan-panel">
        <!-- Teori Hal 1/2 -->
        <div class="theory-grid panduan-page" data-teori-page="1">
          <section class="card panduan-card">
            <h3>Bunyi &amp; Rumus Hukum Ohm</h3>
            <p>
              Pada suhu tetap, kuat arus listrik (<strong><i>I</i></strong>) yang mengalir melalui suatu penghantar
              <strong>berbanding lurus</strong> dengan beda potensial atau tegangan (<strong><i>V</i></strong>) di antara kedua ujungnya,
              dan <strong>berbanding terbalik</strong> dengan hambatannya (<strong><i>R</i></strong>).
            </p>
            <div class="formula-row">
              <div class="formula-box">
                <span class="formula-math"><i>V</i> = <i>I</i> · <i>R</i></span>
                <span class="formula-note">Tegangan (Volt, V)</span>
              </div>
              <div class="formula-box">
                <span class="formula-math"><i>I</i> = <span class="frac"><span><i>V</i></span><span><i>R</i></span></span></span>
                <span class="formula-note">Kuat arus (Ampere, A)</span>
              </div>
              <div class="formula-box">
                <span class="formula-math"><i>P</i> = <i>V</i> · <i>I</i></span>
                <span class="formula-note">Daya listrik (Watt, W)</span>
              </div>
            </div>
            <p class="note-box">
              <strong>Satuan praktis:</strong> 1 A = 1.000 mA. Semakin besar daya <i>P</i> yang diserap resistor atau lampu,
              semakin besar pula energi listrik per detik yang diubah menjadi panas dan/atau cahaya.
            </p>
          </section>

          <section class="card panduan-card">
            <h3>Konduktor Ohmik vs. Non-Ohmik</h3>
            <figure class="mini-figure">
              <svg viewBox="0 0 320 175" class="diagram-svg" role="img" aria-label="Perbandingan grafik I terhadap V pada konduktor ohmik dan non-ohmik">
                <rect width="320" height="175" rx="10" fill="#f8fafc" stroke="#e2e8f0"/>
                <path d="M 48 56 H 288 M 48 88 H 288 M 48 120 H 288 M 108 24 V 146 M 168 24 V 146 M 228 24 V 146" stroke="#e2e8f0" stroke-width="1"/>
                <path d="M 48 22 V 146 H 294" fill="none" stroke="#0f172a" stroke-width="2.5"/>
                <polygon points="48,16 43,26 53,26" fill="#0f172a"/>
                <polygon points="300,146 290,141 290,151" fill="#0f172a"/>
                <text x="36" y="28" text-anchor="end" fill="#0f172a" font-size="12" font-weight="800">I</text>
                <text x="292" y="165" text-anchor="end" fill="#0f172a" font-size="12" font-weight="800">V (Tegangan)</text>
                <line x1="48" y1="146" x2="268" y2="38" stroke="#0369a1" stroke-width="3.5" stroke-linecap="round"/>
                <path d="M 48 146 Q 130 88 272 74" fill="none" stroke="#d97706" stroke-width="3.5" stroke-dasharray="7 5" stroke-linecap="round"/>
                <rect x="132" y="102" width="152" height="38" rx="6" fill="#ffffff" stroke="#cbd5e1"/>
                <line x1="140" y1="115" x2="162" y2="115" stroke="#0369a1" stroke-width="3"/>
                <text x="168" y="119" fill="#0f172a" font-size="11" font-weight="700">Ohmik (linear)</text>
                <line x1="140" y1="131" x2="162" y2="131" stroke="#d97706" stroke-width="3" stroke-dasharray="5 3"/>
                <text x="168" y="135" fill="#0f172a" font-size="11" font-weight="700">Non-ohmik (lampu)</text>
              </svg>
              <figcaption>Kemiringan grafik <i>I–V</i> pada resistor tetap bernilai konstan (<i>1/R</i>), sedangkan pada lampu pijar melandai karena hambatan filamen meningkat saat memanas.</figcaption>
            </figure>
          </section>
        </div>

        <!-- Teori Hal 2/2 -->
        <div class="theory-grid theory-single panduan-page" data-teori-page="2" hidden>
          <section class="card panduan-card">
            <h3>Cara Memasang Alat Ukur yang Benar</h3>
            <p class="panduan-lead">
              Salah memasang alat ukur dapat menghasilkan pembacaan keliru atau merusak alat di laboratorium nyata. Perhatikan perbedaan posisi kedua alat ukur berikut:
            </p>
            <div class="meter-diagrams">
              <figure class="mini-figure">
                <svg viewBox="0 0 320 165" class="diagram-svg" role="img" aria-label="Skema pemasangan amperemeter secara seri">
                  <rect width="320" height="165" rx="10" fill="#f8fafc" stroke="#e2e8f0"/>
                  <path d="M 46 38 H 124 M 164 38 H 268 V 60 M 268 110 V 136 H 46 V 92 M 46 76 V 38" fill="none" stroke="#0369a1" stroke-width="3.5"/>
                  <line x1="28" y1="76" x2="64" y2="76" stroke="#0f172a" stroke-width="3"/>
                  <line x1="36" y1="90" x2="56" y2="90" stroke="#0f172a" stroke-width="5"/>
                  <text x="20" y="72" fill="#b91c1c" font-size="13" font-weight="800">+</text>
                  <text x="20" y="102" fill="#334155" font-size="15" font-weight="800">−</text>
                  <circle cx="144" cy="38" r="20" fill="#ffffff" stroke="#0369a1" stroke-width="3"/>
                  <text x="144" y="44" text-anchor="middle" fill="#0369a1" font-size="17" font-weight="900">A</text>
                  <rect x="255" y="60" width="26" height="50" rx="4" fill="#fde68a" stroke="#92400e" stroke-width="2.5"/>
                  <text x="242" y="90" text-anchor="end" fill="#0f172a" font-size="13" font-weight="800">R</text>
                </svg>
                <figcaption><strong>Amperemeter dipasang SERI:</strong> seluruh arus yang melewati resistor juga melewati amperemeter.</figcaption>
              </figure>

              <figure class="mini-figure">
                <svg viewBox="0 0 320 165" class="diagram-svg" role="img" aria-label="Skema pemasangan voltmeter secara paralel">
                  <rect width="320" height="165" rx="10" fill="#f8fafc" stroke="#e2e8f0"/>
                  <path d="M 46 38 H 124 M 200 38 H 274 V 136 H 46 V 92 M 46 76 V 38" fill="none" stroke="#0369a1" stroke-width="3.5"/>
                  <path d="M 96 38 V 92 H 142 M 182 92 H 228 V 38" fill="none" stroke="#d97706" stroke-width="3"/>
                  <circle cx="96" cy="38" r="4.5" fill="#d97706"/>
                  <circle cx="228" cy="38" r="4.5" fill="#d97706"/>
                  <line x1="28" y1="76" x2="64" y2="76" stroke="#0f172a" stroke-width="3"/>
                  <line x1="36" y1="90" x2="56" y2="90" stroke="#0f172a" stroke-width="5"/>
                  <text x="20" y="72" fill="#b91c1c" font-size="13" font-weight="800">+</text>
                  <text x="20" y="102" fill="#334155" font-size="15" font-weight="800">−</text>
                  <rect x="124" y="25" width="76" height="26" rx="4" fill="#fde68a" stroke="#92400e" stroke-width="2.5"/>
                  <text x="162" y="18" text-anchor="middle" fill="#0f172a" font-size="13" font-weight="800">R</text>
                  <circle cx="162" cy="92" r="20" fill="#ffffff" stroke="#d97706" stroke-width="3"/>
                  <text x="162" y="98" text-anchor="middle" fill="#92400e" font-size="17" font-weight="900">V</text>
                </svg>
                <figcaption><strong>Voltmeter dipasang PARALEL:</strong> mengukur beda potensial tepat di antara kedua ujung resistor <i>R</i>.</figcaption>
              </figure>
            </div>
          </section>
        </div>

        <nav class="subpager" aria-label="Navigasi sub-halaman teori">
          <button type="button" class="btn btn-secondary" id="teori-prev" disabled>← Sebelumnya</button>
          <div class="subpager-center">
            <span class="subpage-dots" id="teori-dots"></span>
            <span class="subpager-info" id="teori-page-info">Halaman 1 dari 2</span>
          </div>
          <button type="button" class="btn btn-primary" id="teori-next">Lanjutan →</button>
        </nav>
      </div>

      <!-- Panel 2: Prosedur Percobaan (2 sub-halaman) -->
      <div id="panel-prosedur" role="tabpanel" aria-labelledby="tab-prosedur" class="panduan-panel" hidden>
        <!-- Prosedur Hal 1/2 -->
        <div class="procedure-grid panduan-page" data-prosedur-page="1">
          <section class="card panduan-card">
            <h3>Alat &amp; Variabel Simulasi</h3>
            <ul class="clean-list">
              <li><strong>Catu Daya DC (<i>V</i>):</strong> mengatur tegangan dari <code>0,0 V</code> hingga <code>24,0 V</code> (kelipatan <code>0,5 V</code>).</li>
              <li><strong>Hambatan / Beban (<i>R</i>):</strong> memilih resistor karbon, resistor variabel, atau lampu pijar (<code>5 Ω</code> – <code>100 Ω</code>, kelipatan <code>5 Ω</code>).</li>
              <li><strong>Sakelar:</strong> memutus (<em>OFF</em>) atau menyambungkan (<em>ON</em>) aliran arus pada rangkaian.</li>
              <li><strong>Amperemeter &amp; Voltmeter:</strong> membaca arus <i>I</i> (A / mA) dan tegangan <i>V</i> secara real-time.</li>
              <li><strong>Grafik <i>I–V</i>:</strong> menampilkan kurva teoritis dan titik data eksperimenmu secara langsung.</li>
            </ul>
          </section>

          <section class="card panduan-card">
            <h3>3 Skenario Eksplorasi</h3>
            <div class="scenario-mini-list">
              <div class="scenario-mini-item">
                <span class="scenario-mini-badge">Skenario 1</span>
                <div>
                  <strong>R Tetap, V Berubah</strong>
                  <p>Kunci <i>R</i> = 20 Ω pada resistor karbon, ubah <i>V</i> bertahap untuk membuktikan <i>I ∝ V</i>.</p>
                </div>
              </div>
              <div class="scenario-mini-item">
                <span class="scenario-mini-badge">Skenario 2</span>
                <div>
                  <strong>V Tetap, R Berubah</strong>
                  <p>Pertahankan <i>V</i> = 12,0 V, naikkan <i>R</i> bertahap untuk mengamati penurunan arus <i>I</i> dan daya <i>P</i>.</p>
                </div>
              </div>
              <div class="scenario-mini-item">
                <span class="scenario-mini-badge is-amber">Skenario 3</span>
                <div>
                  <strong>Ohmik vs. Non-Ohmik</strong>
                  <p>Ganti beban ke lampu pijar dan bandingkan kelengkungan kurva <i>I–V</i> terhadap resistor ideal.</p>
                </div>
              </div>
            </div>
          </section>
        </div>

        <!-- Prosedur Hal 2/2 -->
        <div class="procedure-grid procedure-single panduan-page" data-prosedur-page="2" hidden>
          <section class="card panduan-card">
            <h3>Langkah Praktikum</h3>
            <ol class="step-list step-list-2col">
              <li>Buka layar <strong>3. Simulasi</strong>, pastikan sakelar dalam posisi <strong>ON</strong> agar arus dapat mengalir.</li>
              <li><strong>Skenario 1 (<i>R</i> tetap):</strong> pilih <em>Resistor Karbon</em>, kunci <i>R</i> di <code>20 Ω</code>, ubah <i>V</i> (4 → 8 → 12 → 16 V), lalu tekan <strong>Catat ke LKPD</strong>.</li>
              <li><strong>Skenario 2 (<i>V</i> tetap):</strong> atur <i>V</i> tetap di <code>12,0 V</code>, lalu naikkan <i>R</i> (10 → 20 → 40 → 60 Ω). Amati perubahan arus <i>I</i> dan daya <i>P</i>.</li>
              <li><strong>Skenario 3 (Lampu Pijar):</strong> ganti beban ke <em>Lampu Pijar</em>, geser <i>V</i> dari rendah ke tinggi, lalu amati kelengkungan grafik <i>I–V</i>.</li>
              <li>Buka layar <strong>4. LKPD &amp; Evaluasi</strong>, lengkapi jawaban refleksi dari datamu, lalu kerjakan 5 soal kuis evaluasi.</li>
              <li>Gunakan tombol <strong>Salin Ringkasan</strong> atau <strong>Unduh (.txt)</strong> untuk menyimpan hasil praktikum secara lokal.</li>
            </ol>
          </section>
        </div>

        <nav class="subpager" aria-label="Navigasi sub-halaman prosedur">
          <button type="button" class="btn btn-secondary" id="prosedur-prev" disabled>← Sebelumnya</button>
          <div class="subpager-center">
            <span class="subpage-dots" id="prosedur-dots"></span>
            <span class="subpager-info" id="prosedur-page-info">Halaman 1 dari 2</span>
          </div>
          <button type="button" class="btn btn-primary" id="prosedur-next">Lanjutan →</button>
        </nav>
      </div>
    `;

    container.querySelectorAll("[data-panduan-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        playSfx("click");
        appState.panduanTab = btn.dataset.panduanTab;
        updatePanduanTabs();
      });
    });

    teoriPager = setupSubPager({
      pageSelector: "[data-teori-page]",
      prevId: "teori-prev",
      nextId: "teori-next",
      infoId: "teori-page-info",
      dotsId: "teori-dots",
      nextLabel: "Lanjutan →",
      doneLabel: "Prosedur Percobaan →",
      onDone() {
        appState.panduanTab = "prosedur";
        if (prosedurPager) prosedurPager.goTo(1);
        updatePanduanTabs();
      }
    });

    prosedurPager = setupSubPager({
      pageSelector: "[data-prosedur-page]",
      prevId: "prosedur-prev",
      nextId: "prosedur-next",
      infoId: "prosedur-page-info",
      dotsId: "prosedur-dots",
      nextLabel: "Lanjutan →",
      doneLabel: "Menuju Simulasi →",
      onDone() {
        goToStep("simulasi");
      }
    });

    updatePanduanTabs();
  }

  function updatePanduanTabs() {
    const isTeori = appState.panduanTab !== "prosedur";
    const tabTeori = document.getElementById("tab-teori");
    const tabProsedur = document.getElementById("tab-prosedur");
    const panelTeori = document.getElementById("panel-teori");
    const panelProsedur = document.getElementById("panel-prosedur");

    if (tabTeori && tabProsedur && panelTeori && panelProsedur) {
      tabTeori.classList.toggle("is-active", isTeori);
      tabTeori.setAttribute("aria-selected", String(isTeori));
      tabProsedur.classList.toggle("is-active", !isTeori);
      tabProsedur.setAttribute("aria-selected", String(!isTeori));
      panelTeori.hidden = !isTeori;
      panelProsedur.hidden = isTeori;
    }

    const stageBody = document.querySelector(".stage-body");
    if (stageBody) stageBody.scrollTop = 0;
  }

  /* ---------- Placeholder Aman Bila Modul Belum Dimuat ---------- */
  function renderModulePlaceholders() {
    const sim = document.getElementById("screen-simulasi");
    if (sim && !window.LabSimulation) {
      sim.innerHTML = `
        <div class="card placeholder-card">
          <h2>Aktivitas Interaktif</h2>
          <p>Pastikan berkas <code>./js/simulation.js</code> tersedia di folder proyek.</p>
        </div>
      `;
    }
    const lkpd = document.getElementById("screen-lkpd");
    if (lkpd && !window.LabLkpd) {
      lkpd.innerHTML = `
        <div class="card placeholder-card">
          <h2>LKPD &amp; Evaluasi</h2>
          <p>Pastikan berkas <code>./js/lkpd-evaluasi.js</code> tersedia di folder proyek.</p>
        </div>
      `;
    }
  }

  /* ---------- Render Layar 5: Identitas Kreator ---------- */
  function renderKreator() {
    const container = document.getElementById("screen-kreator");
    if (!container) return;

    container.innerHTML = `
      <div class="creator-layout">
        <section class="card creator-hero-card">
          <div class="creator-avatar" aria-hidden="true">W</div>
          <div>
            <span class="cover-badge">Identitas Kreator</span>
            <h2 class="creator-name">Wahyudi</h2>
            <p class="creator-org">UPT SMAN 1 Balongpanggang, Gresik, Jawa Timur</p>
            <p class="creator-role">Perancang Konsep, Substansi Fisika, dan Pengembang Laboratorium Maya</p>
          </div>
        </section>

        <div class="creator-meta-grid">
          <section class="card">
            <h3>Kredit Aset Visual &amp; Audio</h3>
            <ul class="clean-list">
              <li><strong>Visual &amp; Diagram:</strong> Seluruh ilustrasi, skema rangkaian, ikon, dan grafik dibuat dengan <strong>SVG kustom dan HTML5 Canvas</strong> lokal (tidak menggunakan aset pihak ketiga maupun gambar buatan AI).</li>
              <li><strong>Audio Efek (SFX):</strong> Dihasilkan secara offline melalui <strong>Web Audio API</strong> langsung di peramban (tanpa berkas audio eksternal).</li>
              <li><strong>Tipografi:</strong> Menggunakan <em>system font stack</em> perangkat agar tajam, cepat, dan 100% offline.</li>
            </ul>
          </section>

          <section class="card">
            <h3>Referensi &amp; Kepatuhan</h3>
            <ul class="clean-list">
              <li>Buku Teks Fisika SMA/MA — Materi Listrik Arus Searah &amp; Hukum Ohm (Kemendikbudristek / Kemendikdasmen).</li>
              <li>Prinsip dasar hubungan tegangan, arus, dan hambatan listrik oleh Georg Simon Ohm (1827).</li>
              <li><strong>Privasi &amp; Keamanan:</strong> Aplikasi berjalan 100% offline tanpa pelacakan, iklan komersial, maupun pengiriman data murid ke server eksternal.</li>
            </ul>
          </section>
        </div>

        <div class="cta-strip">
          <span>Ingin mencoba ulang simulasi atau memeriksa kembali catatan eksperimenmu?</span>
          <div class="cta-strip-actions">
            <button type="button" class="btn btn-secondary" id="btn-back-lkpd">← Lihat LKPD &amp; Kuis</button>
            <button type="button" class="btn btn-primary" id="btn-back-sim">Ulangi Eksperimen</button>
          </div>
        </div>
      </div>
    `;

    const backLkpd = document.getElementById("btn-back-lkpd");
    const backSim = document.getElementById("btn-back-sim");
    if (backLkpd) {
      backLkpd.addEventListener("click", () => {
        playSfx("click");
        goToStep("lkpd");
      });
    }
    if (backSim) {
      backSim.addEventListener("click", () => {
        playSfx("click");
        goToStep("simulasi");
      });
    }
  }

  /* ---------- Navigasi SPA & Sinkronisasi Indikator ---------- */
  function goToStep(stepId) {
    const index = STEPS.findIndex((s) => s.id === stepId);
    if (index === -1) return;

    appState.currentStepIndex = index;
    appState.visitedSteps.add(stepId);

    document.querySelectorAll("[data-screen]").forEach((el) => {
      el.hidden = el.dataset.screen !== stepId;
    });

    document.querySelectorAll(".step-pill").forEach((pill) => {
      const isCurrent = pill.dataset.goto === stepId;
      pill.classList.toggle("is-active", isCurrent);
      if (isCurrent) {
        pill.setAttribute("aria-current", "step");
      } else {
        pill.removeAttribute("aria-current");
      }
    });

    const progressText = document.getElementById("progress-label");
    if (progressText) {
      progressText.textContent = "Langkah " + (index + 1) + " dari " + STEPS.length + ": " + STEPS[index].label;
    }

    const progressFill = document.getElementById("progress-fill");
    if (progressFill) {
      progressFill.style.width = Math.round(((index + 1) / STEPS.length) * 100) + "%";
    }

    const prevBtn = document.getElementById("btn-prev");
    const nextBtn = document.getElementById("btn-next");
    if (prevBtn) prevBtn.disabled = index === 0;
    if (nextBtn) {
      nextBtn.disabled = index === STEPS.length - 1;
      nextBtn.textContent = index === STEPS.length - 1 ? "Selesai" : "Berikutnya →";
    }

    const stageBody = document.querySelector(".stage-body");
    if (stageBody) stageBody.scrollTop = 0;

    if (stepId !== "simulasi" && window.LabSimulation && typeof window.LabSimulation.stop === "function") {
      window.LabSimulation.stop();
    }
    if (stepId === "simulasi" && window.LabSimulation && typeof window.LabSimulation.onEnter === "function") {
      window.LabSimulation.onEnter();
    }
    if (stepId === "lkpd" && window.LabLkpd && typeof window.LabLkpd.onEnter === "function") {
      window.LabLkpd.onEnter();
    }
  }

  function updateMuteButton() {
    const muteBtn = document.getElementById("btn-mute");
    if (!muteBtn) return;
    muteBtn.setAttribute("aria-pressed", String(appState.audioMuted));
    muteBtn.setAttribute("aria-label", appState.audioMuted ? "Aktifkan efek suara" : "Matikan efek suara");
    muteBtn.title = appState.audioMuted ? "Suara Nonaktif" : "Suara Aktif";
    muteBtn.textContent = appState.audioMuted ? "🔇" : "🔊";
  }

  /* ---------- Ekspos Antarmuka Antar Modul ---------- */
  window.LabApp = {
    state: appState,
    steps: STEPS,
    goToStep,
    showToast,
    showConfirm,
    escapeHtml,
    safeSave,
    safeLoad,
    playSfx,
    setupSubPager
  };

  /* ---------- Inisialisasi Utama ---------- */
  function init() {
    const savedMuted = safeLoad("labOhm_muted", false);
    appState.audioMuted = Boolean(savedMuted);
    if (window.LabAudio && typeof window.LabAudio.setMuted === "function") {
      window.LabAudio.setMuted(appState.audioMuted);
    }

    renderCover();
    renderPanduan();
    renderModulePlaceholders();
    renderKreator();

    if (window.LabSimulation && typeof window.LabSimulation.init === "function") {
      try {
        window.LabSimulation.init(window.LabApp);
      } catch (err) {
        console.error("Gagal menginisialisasi modul simulasi:", err);
      }
    }

    if (window.LabLkpd && typeof window.LabLkpd.init === "function") {
      try {
        window.LabLkpd.init(window.LabApp);
      } catch (err) {
        console.error("Gagal menginisialisasi modul LKPD & Evaluasi:", err);
      }
    }

    document.querySelectorAll(".step-pill").forEach((pill) => {
      pill.addEventListener("click", () => {
        playSfx("click");
        goToStep(pill.dataset.goto);
      });
    });

    const prevBtn = document.getElementById("btn-prev");
    const nextBtn = document.getElementById("btn-next");
    if (prevBtn) {
      prevBtn.addEventListener("click", () => {
        if (appState.currentStepIndex > 0) {
          playSfx("click");
          goToStep(STEPS[appState.currentStepIndex - 1].id);
        }
      });
    }
    if (nextBtn) {
      nextBtn.addEventListener("click", () => {
        if (appState.currentStepIndex < STEPS.length - 1) {
          playSfx("click");
          goToStep(STEPS[appState.currentStepIndex + 1].id);
        }
      });
    }

    const muteBtn = document.getElementById("btn-mute");
    if (muteBtn) {
      muteBtn.addEventListener("click", () => {
        appState.audioMuted = !appState.audioMuted;
        if (window.LabAudio && typeof window.LabAudio.setMuted === "function") {
          window.LabAudio.setMuted(appState.audioMuted);
        }
        safeSave("labOhm_muted", appState.audioMuted);
        updateMuteButton();
        if (!appState.audioMuted) playSfx("click");
        showToast(appState.audioMuted ? "Efek suara dimatikan" : "Efek suara diaktifkan");
      });
    }

    const cancelBtn = document.getElementById("confirm-cancel");
    const okBtn = document.getElementById("confirm-ok");
    const modal = document.getElementById("confirm-modal");

    if (cancelBtn) cancelBtn.addEventListener("click", closeConfirmModal);
    if (okBtn) {
      okBtn.addEventListener("click", () => {
        const fn = confirmCallback;
        closeConfirmModal();
        if (fn) fn();
      });
    }
    if (modal) {
      modal.addEventListener("click", (e) => {
        if (e.target === modal) closeConfirmModal();
      });
    }

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeConfirmModal();
    });

    updateMuteButton();
    goToStep("cover");
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
