/* =========================================================
   Lab Maya Hukum Ohm — lkpd-evaluasi.js (Zero-Scroll + Paginasi)
   Pemisahan Tabel/Refleksi via LabApp.setupSubPager,
   paginasi tabel 5 baris/halaman, ekspor lokal & kuis 5 soal.
   Kompatibel Chrome 64+, Edge 79+, Firefox 67+, Opera 51+, Safari 12+
   ========================================================= */
(() => {
  "use strict";

  const STORAGE_KEY_OBS = "labOhm_observations";
  const STORAGE_KEY_REF = "labOhm_reflections";
  const STORAGE_KEY_STUDENT = "labOhm_student";
  const STORAGE_KEY_QUIZ = "labOhm_quiz";

  const OBS_PER_PAGE = 5;

  const LOAD_LABELS = {
    resistor: "Resistor Karbon",
    variable: "Resistor Variabel",
    lamp: "Lampu Pijar"
  };

  const QUIZ_GRAPH_SVG = `
    <figure class="quiz-figure">
      <svg viewBox="0 0 300 155" class="quiz-svg" role="img" aria-label="Grafik garis lurus I terhadap V melalui titik (0, 0) dan titik (10 V, 0,5 A)">
        <rect width="300" height="155" rx="10" fill="#f8fafc" stroke="#cbd5e1"/>
        <!-- Grid -->
        <path d="M 52 38 H 270 M 52 78 H 270 M 52 118 H 270 M 148 22 V 118 M 244 22 V 118" stroke="#e2e8f0" stroke-width="1"/>
        <!-- Sumbu -->
        <path d="M 52 20 V 118 H 276" fill="none" stroke="#0f172a" stroke-width="2.2"/>
        <polygon points="52,14 47,23 57,23" fill="#0f172a"/>
        <polygon points="282,118 273,113 273,123" fill="#0f172a"/>
        <!-- Label Sumbu -->
        <text x="44" y="24" text-anchor="end" fill="#0f172a" font-size="11" font-weight="800">I (A)</text>
        <text x="276" y="142" text-anchor="end" fill="#0f172a" font-size="11" font-weight="800">V (Volt)</text>
        <text x="44" y="122" text-anchor="end" fill="#475569" font-size="10.5" font-weight="700">0</text>
        <text x="44" y="82" text-anchor="end" fill="#475569" font-size="10.5" font-weight="700">0,5</text>
        <text x="44" y="42" text-anchor="end" fill="#475569" font-size="10.5" font-weight="700">1,0</text>
        <text x="148" y="133" text-anchor="middle" fill="#475569" font-size="10.5" font-weight="700">10</text>
        <text x="244" y="133" text-anchor="middle" fill="#475569" font-size="10.5" font-weight="700">20</text>
        <!-- Garis Ohmik -->
        <line x1="52" y1="118" x2="244" y2="38" stroke="#0369a1" stroke-width="3.2" stroke-linecap="round"/>
        <!-- Garis Bantu Titik Uji -->
        <path d="M 148 118 V 78 H 52" fill="none" stroke="#dc2626" stroke-width="1.5" stroke-dasharray="4 3"/>
        <circle cx="148" cy="78" r="5" fill="#dc2626" stroke="#ffffff" stroke-width="1.5"/>
        <rect x="155" y="68" width="84" height="22" rx="5" fill="#ffffff" stroke="#fca5a5"/>
        <text x="197" y="83" text-anchor="middle" fill="#b91c1c" font-size="10.5" font-weight="800">(10 V; 0,5 A)</text>
      </svg>
    </figure>
  `;

  const QUIZ_QUESTIONS = [
    {
      id: "q1",
      tag: "Perhitungan Dasar",
      prompt: "Sebuah resistor tetap 40 Ω dihubungkan ke sumber tegangan searah 12 V (sakelar tertutup). Berapakah kuat arus listrik yang mengalir melalui resistor tersebut?",
      options: [
        "0,30 A (300 mA)",
        "3,33 A (3.330 mA)",
        "0,48 A (480 mA)",
        "4,80 A (4.800 mA)"
      ],
      correctIndex: 0,
      explanation: "Sesuai Hukum Ohm, I = V / R = 12 V / 40 Ω = 0,30 A (setara dengan 300 mA)."
    },
    {
      id: "q2",
      tag: "Hubungan Variabel",
      prompt: "Pada rangkaian arus searah dengan tegangan sumber dijaga tetap, seorang murid menaikkan nilai hambatan resistor dari 15 Ω menjadi 45 Ω. Bagaimana perubahan kuat arus listrik yang terbaca di amperemeter?",
      options: [
        "Meningkat menjadi tiga (3) kali semula",
        "Berkurang menjadi sepertiga (1/3) kali semula",
        "Tetap sama karena tegangan sumber tidak berubah",
        "Berkurang menjadi seperenam (1/6) kali semula"
      ],
      correctIndex: 1,
      explanation: "Pada tegangan V tetap, kuat arus berbanding terbalik dengan hambatan (I ∝ 1/R). Karena R naik 3 kali lipat (15 Ω → 45 Ω), arus turun menjadi 1/3 kali semula."
    },
    {
      id: "q3",
      tag: "Analisis Grafik I–V",
      prompt: "Perhatikan grafik hubungan kuat arus (I) terhadap tegangan (V) sebuah resistor ohmik berikut. Berdasarkan titik uji (10 V; 0,5 A), berapakah nilai hambatan resistor tersebut?",
      svg: QUIZ_GRAPH_SVG,
      options: [
        "5 Ω",
        "10,5 Ω",
        "20 Ω",
        "50 Ω"
      ],
      correctIndex: 2,
      explanation: "Kemiringan grafik I–V bernilai 1/R = 0,5 A / 10 V = 0,05 S, sehingga hambatan resistor adalah R = V / I = 10 V / 0,5 A = 20 Ω."
    },
    {
      id: "q4",
      tag: "Ohmik vs. Non-Ohmik",
      prompt: "Mengapa kurva grafik I–V pada lampu pijar semakin melandai (tidak linear) ketika tegangan dinaikkan menuju nilai tinggi?",
      options: [
        "Tegangan sumber otomatis terputus saat lampu menyala terang",
        "Hambatan filamen berkurang drastis hingga mendekati nol",
        "Amperemeter berubah dari pemasangan seri menjadi paralel",
        "Suhu filamen meningkat sehingga hambatan efektif lampu ikut bertambah"
      ],
      correctIndex: 3,
      explanation: "Lampu pijar termasuk konduktor non-ohmik. Semakin besar arus, suhu filamen naik sehingga hambatan efektifnya membesar dan laju pertambahan arus melambat."
    },
    {
      id: "q5",
      tag: "Studi Kasus Daya",
      prompt: "Sebuah resistor 20 Ω dengan batas daya maksimum 10 W dihubungkan langsung ke catu daya 20 V (sakelar tertutup). Berapakah daya yang diserap resistor dan apakah kondisinya aman?",
      options: [
        "10 W — aman karena tepat pada batas maksimum",
        "20 W — tidak aman (overload), melebihi batas daya",
        "1 W — aman karena arusnya sangat kecil",
        "40 W — tidak aman karena tegangan langsung berlipat ganda"
      ],
      correctIndex: 1,
      explanation: "Arus yang mengalir adalah I = V / R = 20 V / 20 Ω = 1,0 A, sehingga daya P = V · I = 20 V × 1,0 A = 20 W. Karena 20 W > 10 W, resistor mengalami overload dan berisiko panas berlebih."
    }
  ];

  let app = null;
  let root = null;
  let activeTab = "lkpd"; // "lkpd" | "kuis"
  let currentQuizIndex = 0;
  let manualFormOpen = false;
  let copyPreviewOpen = false;
  let studentName = "";
  let obsPage = 1;
  let lastObsCount = 0;
  let lkpdPager = null;

  /* ---------- Helper Format & Event Aman ---------- */
  function fmt(num, digits = 1) {
    return Number(num).toFixed(digits).replace(".", ",");
  }

  function parseIdNumber(raw) {
    const str = raw === null || raw === undefined ? "" : String(raw);
    return parseFloat(str.trim().replace(",", "."));
  }

  function onElEvent(id, eventName, handler) {
    const el = document.getElementById(id);
    if (el) el.addEventListener(eventName, handler);
  }

  function getObsTotalPages() {
    const len = Array.isArray(app.state.observations) ? app.state.observations.length : 0;
    return Math.max(1, Math.ceil(len / OBS_PER_PAGE));
  }

  function clampObsPage() {
    const totalPages = getObsTotalPages();
    if (obsPage > totalPages) obsPage = totalPages;
    if (obsPage < 1) obsPage = 1;
    return totalPages;
  }

  function getQuizScore() {
    let correct = 0;
    let answered = 0;
    QUIZ_QUESTIONS.forEach((q) => {
      const ans = app.state.quizAnswers[q.id];
      if (typeof ans === "number") {
        answered += 1;
        if (ans === q.correctIndex) correct += 1;
      }
    });
    const total = QUIZ_QUESTIONS.length;
    const score = Math.round((correct / total) * 100);
    return { correct, answered, total, score };
  }

  function saveReflections() {
    app.safeSave(STORAGE_KEY_REF, app.state.reflections);
  }

  function saveQuizState() {
    app.safeSave(STORAGE_KEY_QUIZ, {
      answers: app.state.quizAnswers,
      submitted: app.state.quizSubmitted
    });
  }

  function syncSimulation() {
    if (window.LabSimulation && typeof window.LabSimulation.refresh === "function") {
      window.LabSimulation.refresh();
    }
  }

  function syncFallbackIfOpen() {
    if (!copyPreviewOpen) return;
    const ta = document.getElementById("lkpd-fallback-text");
    if (ta) ta.value = buildSummaryText();
  }

  /* ---------- Pengatur Mode Panel (Jaga Zero-Scroll) ---------- */
  function setManualFormOpen(open) {
    manualFormOpen = Boolean(open);
    const form = document.getElementById("lkpd-manual-form");
    const tableWrap = document.getElementById("lkpd-table-wrap");
    const footnote = document.getElementById("lkpd-table-footnote");
    const toggleBtn = document.getElementById("btn-toggle-manual");
    const clearBtn = document.getElementById("btn-clear-obs");
    const obsCount = Array.isArray(app.state.observations) ? app.state.observations.length : 0;

    if (form) form.hidden = !manualFormOpen;
    if (tableWrap) tableWrap.hidden = manualFormOpen;
    if (footnote) footnote.hidden = manualFormOpen;

    if (toggleBtn) {
      toggleBtn.textContent = manualFormOpen ? "← Kembali ke Tabel" : "+ Input Manual";
      toggleBtn.setAttribute("aria-expanded", String(manualFormOpen));
    }
    if (clearBtn) {
      clearBtn.disabled = manualFormOpen || obsCount === 0;
    }

    if (manualFormOpen) {
      const manV = document.getElementById("man-v");
      if (manV) manV.focus();
    }
  }

  function setCopyFallbackOpen(open, text) {
    copyPreviewOpen = Boolean(open);
    const box = document.getElementById("lkpd-copy-fallback");
    const ta = document.getElementById("lkpd-fallback-text");
    const list = document.getElementById("lkpd-reflection-list");

    if (box) box.hidden = !copyPreviewOpen;
    if (list) list.hidden = copyPreviewOpen;

    if (copyPreviewOpen && ta) {
      ta.value = text === null || text === undefined ? buildSummaryText() : String(text);
      ta.focus();
      ta.select();
    }
  }

  /* ---------- Generator Ringkasan Teks LKPD ---------- */
  function buildSummaryText() {
    const obs = app.state.observations || [];
    const ref = app.state.reflections || { q1: "", q2: "", q3: "" };
    const { correct, answered, total, score } = getQuizScore();
    const who = studentName.trim() ? studentName.trim() : "(Belum diisi)";
    const dateStr = new Date().toLocaleString("id-ID");

    const lines = [
      "=== RINGKASAN LKPD LABORATORIUM MAYA HUKUM OHM ===",
      "Nama / Kelompok : " + who,
      "Waktu Ringkasan : " + dateStr,
      "",
      "--- 1. TABEL DATA PENGAMATAN ---"
    ];

    if (obs.length === 0) {
      lines.push("(Belum ada data pengamatan tercatat)");
    } else {
      lines.push("No | Beban | V (V) | R (Ohm) | I (A) | V/I (Ohm) | P (W) | Ket.");
      obs.forEach((row, idx) => {
        const ratio = row.switchClosed && row.currentA > 0.0001 ? fmt(row.vLoad / row.currentA, 1) : "-";
        const ket = row.switchClosed ? "ON" : "Sakelar OFF";
        lines.push(
          (idx + 1) + " | " + row.loadLabel + " | " + fmt(row.vLoad, 1) + " | " +
          fmt(row.rEffective, 1) + " | " + fmt(row.currentA, 3) + " | " +
          ratio + " | " + fmt(row.powerW, 2) + " | " + ket
        );
      });
    }

    lines.push(
      "",
      "--- 2. ANALISIS & REFLEKSI ---",
      "1) Hubungan V, I, dan rasio V/I saat hambatan tetap:",
      ref.q1.trim() || "(Belum diisi)",
      "",
      "2) Pengaruh kenaikan hambatan R terhadap arus I dan daya P saat tegangan tetap:",
      ref.q2.trim() || "(Belum diisi)",
      "",
      "3) Perbandingan resistor ohmik vs. lampu pijar & contoh penerapan:",
      ref.q3.trim() || "(Belum diisi)",
      "",
      "--- 3. HASIL EVALUASI KUIS ---",
      answered === 0
        ? "Belum dikerjakan."
        : "Terjawab: " + answered + "/" + total + " soal | Benar: " + correct + "/" + total + " | Skor: " + score + "/100"
    );

    return lines.join("\n");
  }

  /* ---------- Render Kerangka Utama Layar 4 ---------- */
  function buildMarkup() {
    if (!root) return;

    root.innerHTML = `
      <div class="screen-header-bar">
        <div>
          <h2 class="section-title">LKPD &amp; Evaluasi Pemahaman</h2>
          <p class="section-subtitle">Kelola data hasil simulasi, tuliskan kesimpulanmu, lalu uji pemahaman lewat kuis.</p>
        </div>
        <div class="tab-bar" role="tablist" aria-label="Tab LKPD dan Evaluasi">
          <button type="button" class="tab-btn is-active" role="tab" id="tab-lkpd-data" aria-selected="true" aria-controls="panel-lkpd-data" data-lkpd-tab="lkpd">
            📋 Lembar Kerja (<span id="lkpd-tab-count">0</span>)
          </button>
          <button type="button" class="tab-btn" role="tab" id="tab-lkpd-kuis" aria-selected="false" aria-controls="panel-lkpd-kuis" data-lkpd-tab="kuis">
            🎯 Evaluasi Kuis (<span id="kuis-tab-progress">0/5</span>)
          </button>
        </div>
      </div>

      <!-- Panel 1: Lembar Kerja (2 sub-halaman via LabApp.setupSubPager) -->
      <div id="panel-lkpd-data" role="tabpanel" aria-labelledby="tab-lkpd-data" class="lkpd-panel">
        <!-- Sub-halaman 1/2: Tabel Data Pengamatan -->
        <div class="lkpd-page" data-lkpd-page="1">
          <section class="card lkpd-card lkpd-table-card">
            <div class="lkpd-card-head">
              <div class="lkpd-head-title">
                <h3>Tabel Data Pengamatan</h3>
                <div class="lkpd-badges" id="lkpd-badges"></div>
              </div>
              <div class="lkpd-head-actions">
                <button type="button" class="btn btn-secondary btn-sm" id="btn-toggle-manual" aria-expanded="false" aria-controls="lkpd-manual-form">
                  + Input Manual
                </button>
                <button type="button" class="btn btn-secondary btn-sm btn-danger-outline" id="btn-clear-obs">
                  Kosongkan
                </button>
              </div>
            </div>

            <!-- Form Input Manual (Tampil penuh menggantikan tabel agar zero-scroll) -->
            <form class="manual-form" id="lkpd-manual-form" hidden novalidate>
              <p class="manual-form-title">Tambah Data Pengamatan Manual</p>
              <div class="manual-fields">
                <label class="field-mini">
                  <span>Jenis Beban</span>
                  <select id="man-load">
                    <option value="resistor">Resistor Karbon</option>
                    <option value="variable">Resistor Variabel</option>
                    <option value="lamp">Lampu Pijar</option>
                  </select>
                </label>
                <label class="field-mini">
                  <span>Tegangan V (Volt)</span>
                  <input type="number" id="man-v" inputmode="decimal" min="0" max="240" step="0.1" placeholder="12.0" required>
                </label>
                <label class="field-mini">
                  <span>Hambatan R (Ω)</span>
                  <input type="number" id="man-r" inputmode="decimal" min="1" max="10000" step="0.1" placeholder="20" required>
                </label>
                <label class="field-mini">
                  <span>Arus I (Ampere)</span>
                  <input type="number" id="man-i" inputmode="decimal" min="0" max="100" step="0.001" placeholder="0.600" required>
                </label>
              </div>
              <div class="manual-actions">
                <button type="submit" class="btn btn-primary btn-sm">Simpan Baris</button>
                <button type="button" class="btn btn-secondary btn-sm" id="btn-cancel-manual">Batal</button>
              </div>
            </form>

            <div class="table-scroll" id="lkpd-table-wrap"></div>
            <p class="table-footnote" id="lkpd-table-footnote">
              Tip: Pada beban <strong>ohmik</strong> (sakelar ON), nilai rasio <strong>V / I</strong> akan selalu mendekati nilai hambatannya (<strong>R</strong>).
            </p>
          </section>
        </div>

        <!-- Sub-halaman 2/2: Analisis, Refleksi & Ekspor -->
        <div class="lkpd-page" data-lkpd-page="2" hidden>
          <section class="card lkpd-card lkpd-reflect-card">
            <div class="lkpd-card-head">
              <h3>Analisis &amp; Refleksi</h3>
              <label class="student-inline">
                <span class="sr-only">Nama Murid atau Kelompok</span>
                <input type="text" id="lkpd-student-name" maxlength="60" placeholder="Nama / Kelompok (opsional)">
              </label>
            </div>

            <div class="reflection-list" id="lkpd-reflection-list">
              <label class="reflect-item">
                <span>1. Pada hambatan tetap (Skenario 1), bagaimana hubungan <em>V</em> terhadap <em>I</em> dan bagaimana nilai rasio <em>V/I</em>?</span>
                <textarea id="ref-q1" rows="2" placeholder="Tuliskan pola yang kamu amati dari tabel dan grafik..."></textarea>
              </label>
              <label class="reflect-item">
                <span>2. Pada tegangan tetap (Skenario 2), apa yang terjadi pada kuat arus <em>I</em> dan daya <em>P</em> saat hambatan <em>R</em> diperbesar?</span>
                <textarea id="ref-q2" rows="2" placeholder="Jelaskan kecenderungan nilai I dan P..."></textarea>
              </label>
              <label class="reflect-item">
                <span>3. Bandingkan kurva <em>I–V</em> resistor karbon vs. lampu pijar, serta sebutkan satu penerapan Hukum Ohm dalam kehidupan sehari-hari.</span>
                <textarea id="ref-q3" rows="2" placeholder="Tulis perbandingan dan contoh penerapannya..."></textarea>
              </label>
            </div>

            <!-- Fallback Inline Jika Clipboard API / Unduhan Diblokir -->
            <div class="copy-fallback" id="lkpd-copy-fallback" hidden>
              <div class="copy-fallback-head">
                <span>Blok lalu tekan Salin (Ctrl+C) pada ringkasan di bawah:</span>
                <button type="button" class="mini-pill" id="btn-close-fallback">← Kembali ke Refleksi</button>
              </div>
              <textarea id="lkpd-fallback-text" rows="8" readonly></textarea>
            </div>

            <div class="export-bar">
              <span class="export-hint">Tersimpan lokal di perangkatmu (tidak dikirim ke server).</span>
              <div class="export-actions">
                <button type="button" class="btn btn-primary btn-sm" id="btn-copy-lkpd">📋 Salin Ringkasan</button>
                <button type="button" class="btn btn-secondary btn-sm" id="btn-download-lkpd">⬇ Unduh (.txt)</button>
              </div>
            </div>
          </section>
        </div>

        <!-- Navigasi Sub-Halaman LKPD (diatur oleh LabApp.setupSubPager) -->
        <nav class="subpager" aria-label="Navigasi sub-halaman LKPD">
          <button type="button" class="btn btn-secondary" id="lkpd-prev" disabled>← Sebelumnya</button>
          <div class="subpager-center">
            <span class="subpage-dots" id="lkpd-dots"></span>
            <span class="subpager-info" id="lkpd-page-info">Halaman 1 dari 2</span>
          </div>
          <button type="button" class="btn btn-primary" id="lkpd-next">Lanjutan: Refleksi →</button>
        </nav>
      </div>

      <!-- Panel 2: Evaluasi Kuis (1 soal per layar) -->
      <div id="panel-lkpd-kuis" role="tabpanel" aria-labelledby="tab-lkpd-kuis" class="lkpd-panel" hidden>
        <div class="quiz-layout">
          <div class="card quiz-top-card">
            <div class="quiz-nav-row">
              <div class="quiz-pills" id="quiz-pills" role="group" aria-label="Pilih nomor soal evaluasi"></div>
              <div class="quiz-score-pill" id="quiz-live-score" aria-live="polite">Skor: 0 / 100</div>
            </div>
          </div>

          <div id="quiz-body-area" class="quiz-body-area"></div>
        </div>
      </div>
    `;
  }

  /* ---------- Render Isi Tabel Pengamatan (Paginasi 5 Baris/Halaman) ---------- */
  function renderObservationsTable() {
    const obs = app.state.observations || [];
    const wrap = document.getElementById("lkpd-table-wrap");
    const badges = document.getElementById("lkpd-badges");
    const tabCount = document.getElementById("lkpd-tab-count");
    const clearBtn = document.getElementById("btn-clear-obs");

    if (tabCount) tabCount.textContent = String(obs.length);
    if (clearBtn) clearBtn.disabled = manualFormOpen || obs.length === 0;

    if (badges) {
      const ohmicCount = obs.filter((r) => r.loadType !== "lamp").length;
      const lampCount = obs.filter((r) => r.loadType === "lamp").length;
      badges.innerHTML =
        '<span class="mini-badge">Total: ' + obs.length + "</span>" +
        '<span class="mini-badge is-blue">Ohmik: ' + ohmicCount + "</span>" +
        '<span class="mini-badge is-amber">Non-Ohmik: ' + lampCount + "</span>";
    }

    if (!wrap) return;

    if (obs.length === 0) {
      obsPage = 1;
      wrap.innerHTML = `
        <div class="empty-table-state">
          <p><strong>Belum ada data pengamatan.</strong></p>
          <p>Atur variabel di layar <strong>Simulasi</strong> lalu tekan <strong>Catat ke LKPD</strong>, atau gunakan tombol <strong>+ Input Manual</strong>.</p>
          <button type="button" class="btn btn-primary btn-sm" id="btn-empty-to-sim">Kembali ke Simulasi</button>
        </div>
      `;
      onElEvent("btn-empty-to-sim", "click", () => {
        app.playSfx("click");
        app.goToStep("simulasi");
      });
      return;
    }

    const totalPages = clampObsPage();
    const startIdx = (obsPage - 1) * OBS_PER_PAGE;
    const pageRows = obs.slice(startIdx, startIdx + OBS_PER_PAGE);

    const rowsHtml = pageRows.map((row, idx) => {
      const rowNum = startIdx + idx + 1;
      const isOhmic = row.loadType !== "lamp";
      const ratio = row.switchClosed && row.currentA > 0.0001
        ? fmt(row.vLoad / row.currentA, 1)
        : "—";
      const statusBadge = row.switchClosed
        ? '<span class="row-tag ' + (isOhmic ? "is-ohmic" : "is-lamp") + '">' + (isOhmic ? "Ohmik" : "Lampu") + "</span>"
        : '<span class="row-tag is-off">OFF</span>';

      return (
        "<tr>" +
        '<td class="col-center">' + rowNum + "</td>" +
        "<td>" + app.escapeHtml(row.loadLabel) + " " + statusBadge + "</td>" +
        '<td class="col-num">' + fmt(row.vLoad, 1) + "</td>" +
        '<td class="col-num">' + fmt(row.rEffective, 1) + "</td>" +
        '<td class="col-num"><strong>' + fmt(row.currentA, 3) + "</strong></td>" +
        '<td class="col-num">' + ratio + "</td>" +
        '<td class="col-num">' + fmt(row.powerW, 2) + "</td>" +
        '<td class="col-center">' +
          '<button type="button" class="btn-del-row" data-del-id="' + app.escapeHtml(row.id) +
          '" aria-label="Hapus baris ' + rowNum + '" title="Hapus baris">✕</button>' +
        "</td>" +
        "</tr>"
      );
    }).join("");

    const pagerHtml = totalPages > 1
      ? '<div class="subpager-compact" aria-label="Halaman tabel pengamatan">' +
          '<button type="button" class="btn btn-secondary" id="obs-prev"' + (obsPage <= 1 ? " disabled" : "") + ">‹ Sebelumnya</button>" +
          '<span class="subpager-info">Data ' + (startIdx + 1) + "–" + (startIdx + pageRows.length) + " dari " + obs.length + " (Hal " + obsPage + "/" + totalPages + ")</span>" +
          '<button type="button" class="btn btn-secondary" id="obs-next"' + (obsPage >= totalPages ? " disabled" : "") + ">Berikutnya ›</button>" +
        "</div>"
      : "";

    wrap.innerHTML =
      '<div class="obs-table-scroller">' +
        '<table class="obs-table">' +
          "<thead>" +
            "<tr>" +
              '<th scope="col" class="col-center">No</th>' +
              '<th scope="col">Beban</th>' +
              '<th scope="col" class="col-num">V (V)</th>' +
              '<th scope="col" class="col-num">R (Ω)</th>' +
              '<th scope="col" class="col-num">I (A)</th>' +
              '<th scope="col" class="col-num">V/I (Ω)</th>' +
              '<th scope="col" class="col-num">P (W)</th>' +
              '<th scope="col" class="col-center">Hapus</th>' +
            "</tr>" +
          "</thead>" +
          "<tbody>" + rowsHtml + "</tbody>" +
        "</table>" +
      "</div>" +
      pagerHtml;

    wrap.querySelectorAll("[data-del-id]").forEach((btn) => {
      btn.addEventListener("click", () => deleteObservation(btn.dataset.delId));
    });

    onElEvent("obs-prev", "click", () => {
      if (obsPage > 1) {
        obsPage -= 1;
        app.playSfx("click");
        renderObservationsTable();
      }
    });

    onElEvent("obs-next", "click", () => {
      if (obsPage < totalPages) {
        obsPage += 1;
        app.playSfx("click");
        renderObservationsTable();
      }
    });
  }

  /* ---------- Render Evaluasi Kuis ---------- */
  function renderQuiz() {
    const pillsWrap = document.getElementById("quiz-pills");
    const liveScoreEl = document.getElementById("quiz-live-score");
    const tabProgEl = document.getElementById("kuis-tab-progress");
    const bodyArea = document.getElementById("quiz-body-area");
    if (!pillsWrap || !bodyArea) return;

    const { correct, answered, total, score } = getQuizScore();
    if (tabProgEl) tabProgEl.textContent = answered + "/" + total;
    if (liveScoreEl) liveScoreEl.textContent = "Benar: " + correct + "/" + total + " • Skor: " + score;

    const allAnswered = answered === total;
    const pillsHtml = QUIZ_QUESTIONS.map((q, idx) => {
      const userAns = app.state.quizAnswers[q.id];
      const classes = ["quiz-pill"];
      if (currentQuizIndex === idx) classes.push("is-current");
      if (typeof userAns === "number") {
        classes.push(userAns === q.correctIndex ? "is-correct" : "is-wrong");
      }
      return (
        '<button type="button" class="' + classes.join(" ") + '" data-quiz-idx="' + idx +
        '" aria-label="Buka soal ' + (idx + 1) + '">Soal ' + (idx + 1) + "</button>"
      );
    }).join("");

    const summaryPillClass = currentQuizIndex === total ? "quiz-pill is-current" : "quiz-pill";
    pillsWrap.innerHTML =
      pillsHtml +
      '<button type="button" class="' + summaryPillClass + '" data-quiz-idx="' + total + '"' +
      (allAnswered ? "" : " disabled") + ">🏆 Skor Akhir</button>";

    pillsWrap.querySelectorAll("[data-quiz-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        app.playSfx("click");
        currentQuizIndex = Number(btn.dataset.quizIdx);
        renderQuiz();
      });
    });

    if (currentQuizIndex === total) {
      let badgeText = "Perlu Latihan Lagi";
      let badgeClass = "is-low";
      let message = "Coba ulangi simulasi pada skenario yang belum kamu pahami, lalu kerjakan ulang kuis ini.";
      if (score === 100) {
        badgeText = "Sempurna!";
        badgeClass = "is-great";
        message = "Luar biasa! Kamu menguasai perhitungan, grafik I–V, perilaku non-ohmik, dan konsep daya Hukum Ohm.";
      } else if (score >= 80) {
        badgeText = "Sangat Baik";
        badgeClass = "is-great";
        message = "Pemahamanmu sudah kuat! Periksa kembali pembahasan pada soal yang belum tepat.";
      } else if (score >= 60) {
        badgeText = "Cukup Baik";
        badgeClass = "is-mid";
        message = "Kamu sudah memahami konsep utama. Pelajari ulang pembahasan singkat dan coba tingkatkan skormu.";
      }

      const reviewItems = QUIZ_QUESTIONS.map((q, idx) => {
        const isRight = app.state.quizAnswers[q.id] === q.correctIndex;
        return (
          '<div class="review-chip ' + (isRight ? "is-right" : "is-wrong") + '">' +
            "<strong>Soal " + (idx + 1) + "</strong> (" + app.escapeHtml(q.tag) + "): " +
            (isRight ? "Benar ✓" : "Belum tepat ✕") +
          "</div>"
        );
      }).join("");

      bodyArea.innerHTML = `
        <section class="card quiz-summary-card">
          <div class="summary-top">
            <span class="summary-badge ${badgeClass}">${badgeText}</span>
            <div class="summary-score">${score}<span>/100</span></div>
            <p class="summary-detail">Kamu menjawab benar <strong>${correct} dari ${total} soal</strong>.</p>
            <p class="summary-msg">${app.escapeHtml(message)}</p>
          </div>
          <div class="review-grid">${reviewItems}</div>
          <div class="summary-actions">
            <button type="button" class="btn btn-secondary" id="btn-review-q1">Lihat Pembahasan</button>
            <button type="button" class="btn btn-primary" id="btn-restart-quiz">↺ Ulangi Kuis</button>
            <button type="button" class="btn btn-success" id="btn-to-creator">Identitas Kreator →</button>
          </div>
        </section>
      `;

      onElEvent("btn-review-q1", "click", () => {
        app.playSfx("click");
        currentQuizIndex = 0;
        renderQuiz();
      });
      onElEvent("btn-restart-quiz", "click", resetQuiz);
      onElEvent("btn-to-creator", "click", () => {
        app.playSfx("click");
        app.goToStep("kreator");
      });
      return;
    }

    const q = QUIZ_QUESTIONS[currentQuizIndex];
    const picked = app.state.quizAnswers[q.id];
    const isAnswered = typeof picked === "number";
    const isRight = isAnswered && picked === q.correctIndex;
    const letters = ["A", "B", "C", "D"];

    const optionsHtml = q.options.map((opt, oIdx) => {
      const cls = ["quiz-option"];
      if (isAnswered) {
        if (oIdx === q.correctIndex) cls.push("is-correct");
        else if (oIdx === picked) cls.push("is-wrong");
        else cls.push("is-dimmed");
      }
      return (
        '<button type="button" class="' + cls.join(" ") + '" data-opt-idx="' + oIdx + '"' +
        (isAnswered ? " disabled" : "") + ">" +
          '<span class="opt-letter">' + letters[oIdx] + "</span>" +
          '<span class="opt-text">' + app.escapeHtml(opt) + "</span>" +
          (isAnswered && oIdx === q.correctIndex ? '<span class="opt-mark" aria-hidden="true">✓</span>' : "") +
          (isAnswered && oIdx === picked && oIdx !== q.correctIndex ? '<span class="opt-mark" aria-hidden="true">✕</span>' : "") +
        "</button>"
      );
    }).join("");

    const feedbackHtml = isAnswered
      ? '<div class="quiz-feedback ' + (isRight ? "is-correct" : "is-wrong") + '" role="status" aria-live="polite">' +
          "<strong>" + (isRight ? "Jawabanmu tepat!" : "Belum tepat. Jawaban benar: " + letters[q.correctIndex] + ".") + "</strong> " +
          app.escapeHtml(q.explanation) +
        "</div>"
      : '<p class="quiz-hint">Sentuh salah satu pilihan jawaban untuk melihat umpan balik dan pembahasan langsung.</p>';

    const isLast = currentQuizIndex === total - 1;
    bodyArea.innerHTML = `
      <section class="card quiz-question-card">
        <div class="quiz-q-main">
          <div class="quiz-q-head">
            <span class="cover-badge">${app.escapeHtml(q.tag)}</span>
            <span class="quiz-counter">Soal ${currentQuizIndex + 1} dari ${total}</span>
          </div>

          <p class="quiz-prompt">${app.escapeHtml(q.prompt)}</p>
          ${q.svg ? q.svg : ""}

          <div class="quiz-options">${optionsHtml}</div>
          ${feedbackHtml}
        </div>

        <div class="quiz-footer-nav">
          <button type="button" class="btn btn-secondary btn-sm" id="btn-q-prev"${currentQuizIndex === 0 ? " disabled" : ""}>← Soal Sebelumnya</button>
          <button type="button" class="btn btn-secondary btn-sm btn-danger-outline" id="btn-q-reset"${answered === 0 ? " disabled" : ""}>Ulangi Kuis</button>
          <button type="button" class="btn btn-primary btn-sm" id="btn-q-next">
            ${isLast ? (allAnswered ? "Lihat Skor Akhir →" : "Kembali ke Soal 1") : "Soal Berikutnya →"}
          </button>
        </div>
      </section>
    `;

    bodyArea.querySelectorAll("[data-opt-idx]").forEach((btn) => {
      btn.addEventListener("click", () => handleSelectAnswer(q, Number(btn.dataset.optIdx)));
    });

    onElEvent("btn-q-prev", "click", () => {
      if (currentQuizIndex > 0) {
        app.playSfx("click");
        currentQuizIndex -= 1;
        renderQuiz();
      }
    });

    onElEvent("btn-q-next", "click", () => {
      app.playSfx("click");
      if (isLast) {
        currentQuizIndex = allAnswered ? total : 0;
      } else {
        currentQuizIndex += 1;
      }
      renderQuiz();
    });

    onElEvent("btn-q-reset", "click", confirmResetQuiz);
  }

  /* ---------- Aksi Pengguna LKPD & Kuis ---------- */
  function updateTabs() {
    const isLkpd = activeTab === "lkpd";
    const tabLkpd = document.getElementById("tab-lkpd-data");
    const tabKuis = document.getElementById("tab-lkpd-kuis");
    const panelLkpd = document.getElementById("panel-lkpd-data");
    const panelKuis = document.getElementById("panel-lkpd-kuis");

    if (tabLkpd && tabKuis && panelLkpd && panelKuis) {
      tabLkpd.classList.toggle("is-active", isLkpd);
      tabLkpd.setAttribute("aria-selected", String(isLkpd));
      tabKuis.classList.toggle("is-active", !isLkpd);
      tabKuis.setAttribute("aria-selected", String(!isLkpd));
      panelLkpd.hidden = !isLkpd;
      panelKuis.hidden = isLkpd;
    }

    const stageBody = document.querySelector(".stage-body");
    if (stageBody) stageBody.scrollTop = 0;
  }

  function handleSelectAnswer(question, optionIndex) {
    if (typeof app.state.quizAnswers[question.id] === "number") return;

    app.state.quizAnswers[question.id] = optionIndex;
    const isCorrect = optionIndex === question.correctIndex;
    app.playSfx(isCorrect ? "correct" : "wrong");

    const { answered, total } = getQuizScore();
    if (answered === total) {
      app.state.quizSubmitted = true;
      setTimeout(() => {
        if (app.state.quizSubmitted) app.playSfx("finish");
      }, 220);
    }

    saveQuizState();
    syncFallbackIfOpen();
    renderQuiz();
  }

  function resetQuiz() {
    app.state.quizAnswers = {};
    app.state.quizSubmitted = false;
    currentQuizIndex = 0;
    saveQuizState();
    syncFallbackIfOpen();
    app.playSfx("click");
    renderQuiz();
    app.showToast("Kuis direset — silakan kerjakan kembali");
  }

  function confirmResetQuiz() {
    app.showConfirm({
      title: "Ulangi Evaluasi Kuis?",
      message: "Semua jawaban dan skor kuis saat ini akan dikosongkan agar kamu dapat mencoba dari awal.",
      okLabel: "Ya, Ulangi Kuis",
      onConfirm: resetQuiz
    });
  }

  function deleteObservation(id) {
    const idx = app.state.observations.findIndex((r) => r.id === id);
    if (idx === -1) return;

    app.state.observations.splice(idx, 1);
    lastObsCount = app.state.observations.length;
    clampObsPage();
    app.safeSave(STORAGE_KEY_OBS, app.state.observations);
    app.playSfx("click");
    renderObservationsTable();
    syncSimulation();
    syncFallbackIfOpen();
    app.showToast("Satu baris data dihapus");
  }

  function confirmClearObservations() {
    if (app.state.observations.length === 0) return;
    app.showConfirm({
      title: "Kosongkan Tabel Pengamatan?",
      message: "Seluruh " + app.state.observations.length + " data pengamatan di tabel LKPD akan dihapus. Tindakan ini tidak mengubah catatan refleksimu.",
      okLabel: "Ya, Kosongkan",
      onConfirm() {
        app.state.observations = [];
        lastObsCount = 0;
        obsPage = 1;
        app.safeSave(STORAGE_KEY_OBS, []);
        app.playSfx("click");
        renderObservationsTable();
        syncSimulation();
        syncFallbackIfOpen();
        app.showToast("Tabel pengamatan dikosongkan");
      }
    });
  }

  function handleManualSubmit(e) {
    e.preventDefault();
    const loadSel = document.getElementById("man-load");
    const vInput = document.getElementById("man-v");
    const rInput = document.getElementById("man-r");
    const iInput = document.getElementById("man-i");
    if (!loadSel || !vInput || !rInput || !iInput) return;

    const loadType = Object.prototype.hasOwnProperty.call(LOAD_LABELS, loadSel.value)
      ? loadSel.value
      : "resistor";
    const vVal = parseIdNumber(vInput.value);
    const rVal = parseIdNumber(rInput.value);
    const iVal = parseIdNumber(iInput.value);

    if (!Number.isFinite(vVal) || vVal < 0 || !Number.isFinite(rVal) || rVal <= 0 || !Number.isFinite(iVal) || iVal < 0) {
      app.playSfx("wrong");
      app.showToast("Masukkan angka valid: V ≥ 0, R > 0, dan I ≥ 0");
      return;
    }

    const rEff = loadType === "lamp" && iVal > 0.001 ? vVal / iVal : rVal;
    const entry = {
      id: "man-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6),
      scenario: "Input manual",
      loadType,
      loadLabel: LOAD_LABELS[loadType],
      vSource: Number(vVal.toFixed(1)),
      vLoad: Number(vVal.toFixed(1)),
      rNominal: Number(rVal.toFixed(1)),
      rEffective: Number(rEff.toFixed(1)),
      currentA: Number(iVal.toFixed(3)),
      powerW: Number((vVal * iVal).toFixed(2)),
      switchClosed: true,
      timestamp: new Date().toLocaleTimeString("id-ID", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit"
      })
    };

    app.state.observations.push(entry);
    lastObsCount = app.state.observations.length;
    obsPage = getObsTotalPages();
    app.safeSave(STORAGE_KEY_OBS, app.state.observations);
    app.playSfx("correct");

    vInput.value = "";
    rInput.value = "";
    iInput.value = "";
    setManualFormOpen(false);

    renderObservationsTable();
    syncSimulation();
    syncFallbackIfOpen();
    app.showToast("Data manual berhasil ditambahkan ke tabel");
  }

  async function copySummary() {
    const text = buildSummaryText();
    app.playSfx("click");

    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        await navigator.clipboard.writeText(text);
        app.showToast("Ringkasan LKPD berhasil disalin!");
        return;
      }
    } catch (err) {
      // Lanjut ke fallback execCommand
    }

    try {
      const temp = document.createElement("textarea");
      temp.value = text;
      temp.setAttribute("readonly", "");
      temp.style.position = "fixed";
      temp.style.opacity = "0";
      document.body.appendChild(temp);
      temp.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(temp);
      if (ok) {
        app.showToast("Ringkasan LKPD berhasil disalin!");
        return;
      }
    } catch (err) {
      // Lanjut ke kotak salin manual
    }

    setCopyFallbackOpen(true, text);
    app.showToast("Gunakan kotak teks untuk menyalin manual");
  }

  function downloadSummary() {
    const text = buildSummaryText();
    app.playSfx("click");

    try {
      const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "ringkasan-lkpd-hukum-ohm.txt";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      app.showToast("File ringkasan-lkpd-hukum-ohm.txt diunduh");
    } catch (err) {
      setCopyFallbackOpen(true, text);
      app.showToast("Unduhan dibatasi perangkat — salin teks dari kotak ringkasan");
    }
  }

  function syncFormValues() {
    const nameEl = document.getElementById("lkpd-student-name");
    if (nameEl) nameEl.value = studentName;

    ["q1", "q2", "q3"].forEach((key) => {
      const ta = document.getElementById("ref-" + key);
      if (ta) ta.value = app.state.reflections[key] || "";
    });
  }

  function bindEvents() {
    root.querySelectorAll("[data-lkpd-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        app.playSfx("click");
        activeTab = btn.dataset.lkpdTab;
        updateTabs();
        if (activeTab === "kuis") renderQuiz();
      });
    });

    onElEvent("btn-toggle-manual", "click", () => {
      app.playSfx("click");
      setManualFormOpen(!manualFormOpen);
    });

    onElEvent("btn-cancel-manual", "click", () => {
      app.playSfx("click");
      setManualFormOpen(false);
    });

    onElEvent("lkpd-manual-form", "submit", handleManualSubmit);
    onElEvent("btn-clear-obs", "click", confirmClearObservations);

    onElEvent("lkpd-student-name", "input", (e) => {
      studentName = e.target.value;
      app.safeSave(STORAGE_KEY_STUDENT, studentName);
      syncFallbackIfOpen();
    });

    ["q1", "q2", "q3"].forEach((key) => {
      onElEvent("ref-" + key, "input", (e) => {
        app.state.reflections[key] = e.target.value;
        saveReflections();
        syncFallbackIfOpen();
      });
    });

    onElEvent("btn-copy-lkpd", "click", copySummary);
    onElEvent("btn-download-lkpd", "click", downloadSummary);

    onElEvent("btn-close-fallback", "click", () => {
      app.playSfx("click");
      setCopyFallbackOpen(false);
    });
  }

  function initSubPager() {
    const pagerFn =
      window.LabApp && typeof window.LabApp.setupSubPager === "function"
        ? window.LabApp.setupSubPager
        : app && typeof app.setupSubPager === "function"
          ? app.setupSubPager
          : null;

    if (!pagerFn) return;

    lkpdPager = pagerFn({
      pageSelector: "[data-lkpd-page]",
      prevId: "lkpd-prev",
      nextId: "lkpd-next",
      infoId: "lkpd-page-info",
      dotsId: "lkpd-dots",
      nextLabel: "Lanjutan: Refleksi →",
      doneLabel: "Lanjut Evaluasi Kuis →",
      onDone() {
        activeTab = "kuis";
        updateTabs();
        renderQuiz();
      }
    });
  }

  /* ---------- Antarmuka Modul Publik ---------- */
  window.LabLkpd = {
    init(appInstance) {
      app = appInstance;
      root = document.getElementById("screen-lkpd");
      if (!root) return;

      const savedObs = app.safeLoad(STORAGE_KEY_OBS, null);
      if (Array.isArray(savedObs) && app.state.observations.length === 0) {
        app.state.observations = savedObs;
      }
      lastObsCount = Array.isArray(app.state.observations) ? app.state.observations.length : 0;
      obsPage = 1;

      const savedRef = app.safeLoad(STORAGE_KEY_REF, null);
      if (savedRef && typeof savedRef === "object") {
        app.state.reflections = {
          q1: String(savedRef.q1 || ""),
          q2: String(savedRef.q2 || ""),
          q3: String(savedRef.q3 || "")
        };
      }

      const savedStudent = app.safeLoad(STORAGE_KEY_STUDENT, "");
      studentName = typeof savedStudent === "string" ? savedStudent : "";

      const savedQuiz = app.safeLoad(STORAGE_KEY_QUIZ, null);
      if (savedQuiz && typeof savedQuiz === "object") {
        if (savedQuiz.answers && typeof savedQuiz.answers === "object") {
          app.state.quizAnswers = savedQuiz.answers;
        }
        app.state.quizSubmitted = Boolean(savedQuiz.submitted);
      }

      buildMarkup();
      syncFormValues();
      bindEvents();
      initSubPager();
      renderObservationsTable();
      renderQuiz();
      updateTabs();
    },

    onEnter() {
      const obsLen = Array.isArray(app.state.observations) ? app.state.observations.length : 0;
      if (obsLen > lastObsCount) {
        obsPage = Math.max(1, Math.ceil(obsLen / OBS_PER_PAGE));
        if (activeTab === "lkpd" && lkpdPager) {
          lkpdPager.goTo(1);
        }
      }
      lastObsCount = obsLen;
      clampObsPage();
      renderObservationsTable();
      renderQuiz();
      updateTabs();
      syncFallbackIfOpen();
    },

    refresh() {
      clampObsPage();
      renderObservationsTable();
      syncFallbackIfOpen();
    }
  };
})();
