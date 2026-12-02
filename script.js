const GOOGLE_SHEETS_API_URL = "https://script.google.com/macros/s/AKfycbyaZPJZI8OIQ3MVKW34qZEPlvr857rkfFf4QXeGSomb8Jvy6g1FwynvOM7nKG-14Js/exec";

let ipprData = [];
let notulensiData = [];
let pengaduanData = [];
let activeTab = "home";
let charts = {};

document.addEventListener("DOMContentLoaded", () => {
  let saved = null;
  try { saved = localStorage.getItem("theme"); } catch (e) {}
  applyTheme(saved || "light");
  syncFromGoogleSheets();
  setInterval(syncFromGoogleSheets, 30000);
});

document.addEventListener("click", () => closeAccountMenu());
document.addEventListener("keydown", e => {
  if (e.key === "Escape") { closeAccountMenu(); closeDetailModal(); }
});

async function syncFromGoogleSheets() {
  if (GOOGLE_SHEETS_API_URL.includes("TEMPEL_URL")) {
    loadMockData();
    return;
  }
  try {
    const res = await fetch(GOOGLE_SHEETS_API_URL);
    const json = await res.json();

    const rawIppr = (json.ippr || []).filter(hasData);
    const rawNotul = (json.notulensi || []).filter(hasData);
    const rawAduan = (json.pengaduan || []).filter(hasData);

    const parseRow = (row, mapping, index) => {
      const keys = Object.keys(row);
      const findVal = (possibleNames) => {
        for (let name of possibleNames) {
          const foundKey = keys.find(k => k.trim().toLowerCase() === name.toLowerCase());
          if (foundKey && row[foundKey] !== undefined && row[foundKey] !== "") {
            return row[foundKey];
          }
        }
        return "";
      };

      let result = { no: findVal(["no", "NO"]) || index + 1 };
      for (let targetKey in mapping) {
        result[targetKey] = findVal(mapping[targetKey]);
      }
      return result;
    };

    // 1. Mapping Progres IPPR (+ Auto-fill)
    let lastTgl = "-";
    let lastKet = "-";
    ipprData = rawIppr.map((row, index) => {
      let parsed = parseRow(row, {
        tglMasuk: ["tgl berkas masuk", "tanggal"],
        jenisBerkas: ["jenis berkas", "jenis"],
        keterangan: ["keterangan"],
        kecamatan: ["kecamatan"],
        kodeKasus: ["kode kasus"],
        statusBerkas: ["status berkas", "status"],
        catatan: ["catatan"],
        namaPemohon: ["nama pemohon / pt / cv / yayasan / dll", "nama pemohon / pt"],
        namaKegiatan: ["nama kegiatan"],
        kodeKbli: ["kode kbli oss rba", "kode kbli"],
        alamatLahan: ["alamat lahan"],
        luasLahan: ["luas lahan m2", "luas lahan"],
        titikKoordinat: ["titik koordinat"],
        noTelp: ["no telp pemohon", "no telp"],
        nop: ["nop"],
        pic: ["nama pic / ppk", "pic"],
        linkDrive: ["link drive"]
      }, index);

      if (parsed.tglMasuk) lastTgl = parsed.tglMasuk;
      else parsed.tglMasuk = lastTgl;

      if (parsed.keterangan) lastKet = parsed.keterangan;
      else parsed.keterangan = lastKet;

      return parsed;
    });

    // 2. Mapping Notulensi Rapat/Verlap
    let lastTglNotul = "-";
    notulensiData = rawNotul.map((row, index) => {
      let parsed = parseRow(row, {
        tanggal: ["tanggal rapat / verlap", "tanggal"],
        jenis: ["jenis"],
        judul: ["judul kegiatan rapat/verlap", "agenda"],
        tempat: ["tempat rapat/tampat verlap", "tempat"],
        peserta: ["peserta rapat/personil verlap", "peserta"],
        notulen: ["notulen"],
        operator: ["operator/dokumentasi/jaga absensi", "operator"],
        kesimpulan: ["kesimpulan/hasil akhir", "kesimpulan"],
        linkDrive: ["link drive"]
      }, index);

      if (parsed.tanggal) lastTglNotul = parsed.tanggal;
      else parsed.tanggal = lastTglNotul;

      return parsed;
    });

    // 3. Mapping Rekap Pengaduan
    pengaduanData = rawAduan.map((row, index) => {
      return parseRow(row, {
        berkasMasuk: ["berkas aduan masuk", "tgl masuk"],
        namaPengadu: ["nama pengadu", "pelapor"],
        kecamatan: ["kecamatan aduan", "kecamatan"],
        alamat: ["alamat lengkap aduan", "alamat"],
        perihal: ["perihal", "substansi"],
        penanganan: ["penanganan", "status"],
        linkDrive: ["link drive"]
      }, index);
    });

    // Info pengecekan: buka Console (F12) untuk melihat ringkasan ini
    const tally = {};
    ipprData.forEach(d => { const k = String(d.statusBerkas || "(kosong)"); tally[k] = (tally[k] || 0) + 1; });
    console.info(`[Dashboard] IPPR: ${rawIppr.length} baris terisi dari ${(json.ippr || []).length} baris yang diterima`);
    console.info("[Dashboard] Isi kolom Status IPPR:", tally);
    const tl = (arr, k) => arr.reduce((o, d) => { const v = String(d[k] || "(kosong)").trim().slice(0, 60); o[v] = (o[v] || 0) + 1; return o; }, {});
    console.info("[Dashboard] Jenis rapat/verlap:", tl(notulensiData, "jenis"));
    console.info("[Dashboard] Isi kolom Penanganan pengaduan:", tl(pengaduanData, "penanganan"));

    refreshUI();
  } catch (err) {
    console.error("Gagal sinkronisasi, menggunakan data lokal:", err);
    loadMockData();
  }
}

function loadMockData() {
  ipprData = [{ no: 1, tglMasuk: "31 Okt 2025", jenisBerkas: "Arahan", kecamatan: "Rancabali", kodeKasus: "RCB-001", statusBerkas: "FGD", namaPemohon: "PT Contoh", linkDrive: "#" }];
  notulensiData = [{ no: 1, tanggal: "13 Jan 2026", jenis: "Rapat", judul: "Rapat Koordinasi", tempat: "DPUTR", linkDrive: "#" }];
  pengaduanData = [{ no: 1, berkasMasuk: "12 Jan 2026", namaPengadu: "Warga", kecamatan: "Cimenyan", perihal: "Aduan Ruang", linkDrive: "#" }];
  refreshUI();
}

function refreshUI() {
  updateTabCounters();
  populateDropdowns();
  renderIpprView();
  renderNotulView();
  renderAduanView();
  renderHome();
}

function switchTab(tabKey) {
  if (tabKey === activeTab && document.getElementById(`view-${tabKey}`).classList.contains("active")) {
    if (window.innerWidth <= 768) document.querySelector(".app-layout").classList.remove("sidebar-mobile-open");
    return;
  }
  activeTab = tabKey;
  if (window.innerWidth <= 768) {
    document.querySelector(".app-layout").classList.remove("sidebar-mobile-open");
  }

  document.querySelectorAll(".sidebar-item").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.tab === tabKey);
  });
  document.querySelectorAll(".window-view").forEach(view => {
    view.classList.toggle("active", view.id === `view-${tabKey}`);
  });

  const titles = {
    home: ["Beranda", ""],
    peta: ["Peta Sebaran IPPR", ""],
    ippr: ["Progres IPPR", "Monitoring Perizinan Pemanfaatan Ruang dan Dokumen Tata Ruang."],
    notulensi: ["Notulensi Rapat/Verlap", "Catatan agenda rapat koordinasi dan verifikasi lapangan."],
    pengaduan: ["Rekap Pengaduan", "Pemantauan penanganan pengaduan dan laporan masyarakat."]
  };
  document.querySelector(".page-head").hidden = tabKey === "home" || tabKey === "peta";
  document.getElementById("header-main-title").textContent = titles[tabKey][0];
  document.getElementById("header-subtitle").textContent = titles[tabKey][1];

  // Grafik di tab yang baru tampil perlu dihitung ulang ukurannya
  requestAnimationFrame(() => Object.values(charts).forEach(c => c.resize()));
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function toggleSidebar() {
  const layout = document.querySelector(".app-layout");
  if (window.innerWidth <= 768) {
    layout.classList.toggle("sidebar-mobile-open");
  } else {
    layout.classList.toggle("sidebar-collapsed");
  }
}

function applyTheme(theme) {
  document.body.setAttribute("data-theme", theme);
  document.getElementById("theme-text").textContent = theme === "dark" ? "Mode Terang" : "Mode Gelap";
  try { localStorage.setItem("theme", theme); } catch (e) {}
  if (ipprData.length || notulensiData.length || pengaduanData.length) refreshUI();
}

function toggleDarkMode() {
  applyTheme(document.body.getAttribute("data-theme") === "dark" ? "light" : "dark");
}

function toggleAccountMenu(e) {
  e.stopPropagation();
  const acc = document.getElementById("account");
  const open = acc.classList.toggle("open");
  acc.querySelector(".account-btn").setAttribute("aria-expanded", open);
}

function closeAccountMenu() {
  const acc = document.getElementById("account");
  if (!acc) return;
  acc.classList.remove("open");
  acc.querySelector(".account-btn").setAttribute("aria-expanded", "false");
}

function updateTabCounters() {
  document.getElementById("count-tab-ippr").textContent = ipprData.length;
  document.getElementById("count-tab-notulensi").textContent = notulensiData.length;
  document.getElementById("count-tab-pengaduan").textContent = pengaduanData.length;
}

function populateDropdowns() {
  const ipprKec = document.getElementById("ippr-filter-kecamatan");
  const kecs = [...new Set(ipprData.map(d => d.kecamatan).filter(Boolean))];
  ipprKec.innerHTML = `<option value="ALL">Semua Kecamatan</option>` + kecs.map(k => `<option value="${k}">${k}</option>`).join("");

  const aduanKec = document.getElementById("aduan-filter-kecamatan");
  const adKecs = [...new Set(pengaduanData.map(d => d.kecamatan).filter(Boolean))];
  aduanKec.innerHTML = `<option value="ALL">Semua Kecamatan</option>` + adKecs.map(k => `<option value="${k}">${k}</option>`).join("");
}

// ================= RENDER TAB 1 =================
function renderIpprView() {
  const fJenis = document.getElementById("ippr-filter-jenis").value;
  const fStatus = document.getElementById("ippr-filter-status").value;
  const fKec = document.getElementById("ippr-filter-kecamatan").value;
  const q = document.getElementById("ippr-search").value.toLowerCase();

  const filtered = ipprData.filter(d => {
    return (fJenis === "ALL" || String(d.jenisBerkas || "").toLowerCase().includes(fJenis.toLowerCase())) &&
           (fStatus === "ALL" || statusGroup(d.statusBerkas) === fStatus) &&
           (fKec === "ALL" || d.kecamatan === fKec) &&
           (!q || Object.values(d).some(v => String(v).toLowerCase().includes(q)));
  });

  setNum("ippr-total", filtered.length);
  setNum("ippr-fgd", filtered.filter(d => statusGroup(d.statusBerkas) === "FGD").length);
  setNum("ippr-kajian", filtered.filter(d => statusGroup(d.statusBerkas) === "Kajian").length);
  setNum("ippr-selesai", filtered.filter(d => statusGroup(d.statusBerkas) === "Selesai").length);
  document.getElementById("ippr-table-info").textContent = `Menampilkan ${filtered.length} data`;

  // Render Mini Cards Jenis Berkas
  const uniqueJenis = [...new Set(filtered.map(d => d.jenisBerkas).filter(Boolean))];
  document.getElementById("ippr-jenis-cards").innerHTML = uniqueJenis.length === 0 ?
    `<p class="empty-note">Tidak ada data jenis berkas.</p>` :
    uniqueJenis.map(j => `
      <div class="mini-stat-card">
        <span class="mini-name">${esc(j)}</span>
        <div class="mini-count">${filtered.filter(d => d.jenisBerkas === j).length}</div>
        <span class="mini-sub">Jumlah berkas</span>
      </div>
    `).join("");

  document.getElementById("ippr-tbody").innerHTML = filtered.length === 0 ?
    `<tr><td colspan="11" style="text-align:center; padding:20px;">Tidak ada data</td></tr>` :
    filtered.map(r => `
      <tr>
        <td>${esc(r.no)}</td>
        <td>${esc(r.tglMasuk) || "-"}</td>
        <td><span class="code-badge">${esc(r.jenisBerkas) || "-"}</span></td>
        <td>${esc(r.keterangan) || "-"}</td>
        <td><span class="code-badge">${esc(r.kodeKasus) || "-"}</span></td>
        <td><span class="pill ${statusClass(r.statusBerkas)}">${esc(r.statusBerkas) || "-"}</span></td>
        <td>${esc(r.namaKegiatan) || "-"}</td>
        <td>${esc(r.kodeKbli) || "-"}</td>
        <td>${esc(r.luasLahan) || "-"}</td>
        <td>${esc(r.pic) || "-"}</td>
        <td><button class="btn-detail" onclick="showDetail('ippr', '${esc(r.no)}')">Lihat detail</button></td>
      </tr>
    `).join("");

  const kecLabels = [...new Set(filtered.map(d => d.kecamatan).filter(Boolean))];
  renderChart("ipprChart", "bar", kecLabels, kecLabels.map(k => filtered.filter(d => d.kecamatan === k).length), "#3b49df");
}

function resetIpprFilters() {
  document.getElementById("ippr-filter-jenis").value = "ALL";
  document.getElementById("ippr-filter-status").value = "ALL";
  document.getElementById("ippr-filter-kecamatan").value = "ALL";
  document.getElementById("ippr-search").value = "";
  renderIpprView();
}

// ================= RENDER TAB 2 =================
function renderNotulView() {
  const fJenis = document.getElementById("notul-filter-jenis").value;
  const q = document.getElementById("notul-search").value.toLowerCase();

  const filtered = notulensiData.filter(d => {
    return (fJenis === "ALL" || isJenis(d.jenis, fJenis)) &&
           (!q || Object.values(d).some(v => String(v).toLowerCase().includes(q)));
  });

  setNum("notul-total", filtered.length);
  setNum("notul-rapat", filtered.filter(d => isJenis(d.jenis, "Rapat")).length);
  setNum("notul-verlap", filtered.filter(d => isJenis(d.jenis, "Verlap")).length);
  setNum("notul-selesai", filtered.filter(d => d.linkDrive).length);
  document.getElementById("notul-table-info").textContent = `Menampilkan ${filtered.length} kegiatan`;

  document.getElementById("notul-highlights").innerHTML = filtered.slice(0, 3).map(r => `
    <div style="padding: 10px; background:var(--hover-color); border-radius:8px; margin-bottom:8px;">
      <div style="font-size:0.75rem; color:var(--text-muted);">${r.tanggal} • ${r.tempat}</div>
      <div style="font-size:0.85rem; font-weight:600; margin-top:2px;">${r.judul}</div>
    </div>
  `).join("") || `<p style="font-size:0.85rem; color:var(--text-muted);">Tidak ada agenda.</p>`;

  document.getElementById("notul-tbody").innerHTML = filtered.length === 0 ?
    `<tr><td colspan="11" style="text-align:center; padding:20px;">Tidak ada data</td></tr>` :
    filtered.map(r => `
      <tr>
        <td>${r.no}</td>
        <td>${r.tanggal || "-"}</td>
        <td><span class="code-badge">${r.jenis || "-"}</span></td>
        <td><strong>${r.judul || "-"}</strong></td>
        <td>${r.tempat || "-"}</td>
        <td>${r.peserta || "-"}</td>
        <td>${r.notulen || "-"}</td>
        <td>${r.operator || "-"}</td>
        <td>${r.kesimpulan || "-"}</td>
        <td>${r.linkDrive ? `<a href="${r.linkDrive}" target="_blank" class="link-pill">Buka Drive</a>` : "-"}</td>
        <td><button class="btn-detail" onclick="showDetail('notulensi', ${r.no})">Detail</button></td>
      </tr>
    `).join("");

  renderChart("notulChart", "doughnut", ["Rapat", "Verlap"], [
    filtered.filter(d => isJenis(d.jenis, "Rapat")).length,
    filtered.filter(d => isJenis(d.jenis, "Verlap")).length
  ], ["#3b49df", "#10b981"]);
}

function resetNotulFilters() {
  document.getElementById("notul-filter-jenis").value = "ALL";
  document.getElementById("notul-search").value = "";
  renderNotulView();
}

// ================= RENDER TAB 3 =================
function renderAduanView() {
  const fKec = document.getElementById("aduan-filter-kecamatan").value;
  const q = document.getElementById("aduan-search").value.toLowerCase();

  const filtered = pengaduanData.filter(d => {
    return (fKec === "ALL" || d.kecamatan === fKec) &&
           (!q || Object.values(d).some(v => String(v).toLowerCase().includes(q)));
  });

  setNum("aduan-total", filtered.length);
  const aduanSelesai = filtered.filter(isAduanSelesai).length;
  setNum("aduan-proses", filtered.length - aduanSelesai);
  setNum("aduan-selesai", aduanSelesai);
  document.getElementById("aduan-table-info").textContent = `Menampilkan ${filtered.length} pengaduan`;

  document.getElementById("aduan-tbody").innerHTML = filtered.length === 0 ?
    `<tr><td colspan="9" style="text-align:center; padding:20px;">Tidak ada data</td></tr>` :
    filtered.map(r => `
      <tr>
        <td>${r.no}</td>
        <td>${r.berkasMasuk || "-"}</td>
        <td><strong>${r.namaPengadu || "-"}</strong></td>
        <td>${r.kecamatan || "-"}</td>
        <td>${r.alamat || "-"}</td>
        <td>${r.perihal || "-"}</td>
        <td>${r.penanganan || "-"}</td>
        <td>${r.linkDrive ? `<a href="${r.linkDrive}" target="_blank" class="link-pill">Buka Drive</a>` : "-"}</td>
        <td><button class="btn-detail" onclick="showDetail('pengaduan', ${r.no})">Detail</button></td>
      </tr>
    `).join("");

  const kecs = [...new Set(filtered.map(d => d.kecamatan).filter(Boolean))];
  renderChart("aduanChart", "bar", kecs, kecs.map(k => filtered.filter(d => d.kecamatan === k).length), "#059669");
}

function resetAduanFilters() {
  document.getElementById("aduan-filter-kecamatan").value = "ALL";
  document.getElementById("aduan-search").value = "";
  renderAduanView();
}

// ================= RENDER BERANDA =================
const BULAN = { jan: 1, januari: 1, feb: 2, februari: 2, mar: 3, maret: 3, apr: 4, april: 4, mei: 5, jun: 6, juni: 6, jul: 7, juli: 7, agu: 8, agt: 8, agustus: 8, sep: 9, sept: 9, september: 9, okt: 10, oktober: 10, nov: 11, november: 11, des: 12, desember: 12 };

function parseTgl(v) {
  const t = String(v ?? "").trim().toLowerCase();
  if (!t || t === "-") return null;
  if (/^\d{4}-\d{2}-\d{2}t/.test(t)) {
    const d = new Date(t);
    return isNaN(d) ? null : { y: d.getFullYear(), m: d.getMonth() + 1 };
  }
  let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return { y: +m[1], m: +m[2] };
  m = t.match(/(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})/);
  if (m) return { y: +m[3], m: +m[2] };
  m = t.match(/([a-z]+)\.?\s+(\d{4})/);
  if (m && BULAN[m[1]]) return { y: +m[2], m: BULAN[m[1]] };
  return null;
}

function byId(id) { return document.getElementById(id); }

function setHtml(id, html) {
  const el = byId(id);
  if (el && el._html !== html) { el.innerHTML = html; el._html = html; }
}

function homeChart(id, config) {
  const ctx = byId(id);
  if (!ctx) return;
  const sig = JSON.stringify([config.type, config.data, document.body.getAttribute("data-theme")]);
  if (charts[id] && charts[id]._sig === sig) return;
  if (charts[id]) charts[id].destroy();
  config.options = Object.assign({ responsive: true, maintainAspectRatio: false, animation: { duration: 800, easing: "easeOutQuart" } }, config.options);
  charts[id] = new Chart(ctx, config);
  charts[id]._sig = sig;
}

const valueLabels = {
  id: "valueLabels",
  afterDatasetsDraw(chart, _args, opt) {
    if (!opt || !opt.enabled) return;
    const { ctx } = chart;
    const horiz = chart.options.indexAxis === "y";
    ctx.save();
    ctx.fillStyle = opt.color;
    ctx.font = "600 12px 'Plus Jakarta Sans', sans-serif";
    ctx.textBaseline = "middle";
    ctx.textAlign = horiz ? "left" : "center";
    chart.getDatasetMeta(0).data.forEach((bar, i) => {
      const v = chart.data.datasets[0].data[i];
      if (v) ctx.fillText(v, horiz ? bar.x + 6 : bar.x, horiz ? bar.y : bar.y - 10);
    });
    ctx.restore();
  }
};

function renderHome() {
  const sel = byId("home-year");
  if (!sel) return;

  const years = new Set();
  [[ipprData, "tglMasuk"], [notulensiData, "tanggal"], [pengaduanData, "berkasMasuk"]].forEach(([arr, k]) =>
    arr.forEach(d => { const p = parseTgl(d[k]); if (p) years.add(p.y); }));
  const prev = sel.value || "ALL";
  const opts = `<option value="ALL">Semua tahun</option>` + [...years].sort((a, b) => b - a).map(y => `<option value="${y}">${y}</option>`).join("");
  if (sel._opts !== opts) { sel.innerHTML = opts; sel._opts = opts; }
  sel.value = [...sel.options].some(o => o.value === prev) ? prev : "ALL";
  const y = sel.value;

  const inYear = v => { if (y === "ALL") return true; const p = parseTgl(v); return !!p && String(p.y) === y; };
  const ip = ipprData.filter(d => inYear(d.tglMasuk));
  const nt = notulensiData.filter(d => inYear(d.tanggal));
  const ad = pengaduanData.filter(d => inYear(d.berkasMasuk));
  document.querySelectorAll(".js-period").forEach(e => { e.textContent = y === "ALL" ? "Keseluruhan" : `Tahun ${y}`; });

  const c = { muted: cssVar("--muted"), grid: cssVar("--line"), brand: cssVar("--brand"), amber: cssVar("--brand-2"),
              blue: cssVar("--pill-kajian"), green: cssVar("--pill-selesai"), fgd: cssVar("--pill-fgd"), surface: cssVar("--surface") };
  const valAxis = { beginAtZero: true, grace: "15%", ticks: { color: c.muted, precision: 0 }, grid: { color: c.grid }, border: { display: false } };
  const catAxis = { ticks: { color: c.muted }, grid: { display: false }, border: { display: false } };
  const labelPlugin = { legend: { display: false }, valueLabels: { enabled: true, color: c.muted } };
  const top = (obj, n) => Object.entries(obj).sort((a, b) => b[1] - a[1]).slice(0, n);
  const count = (arr, key) => arr.reduce((o, d) => { const k = String(d[key] || "").trim(); if (k) o[k] = (o[k] || 0) + 1; return o; }, {});

  // 1. Capaian: donat status
  setNum("home-ippr-total", ip.length);
  const groups = { FGD: 0, Kajian: 0, Selesai: 0, Lainnya: 0 };
  ip.forEach(d => groups[statusGroup(d.statusBerkas)]++);
  homeChart("homeStatusChart", {
    type: "doughnut",
    data: { labels: Object.keys(groups), datasets: [{ data: Object.values(groups), backgroundColor: [c.fgd, c.blue, c.green, c.muted], borderColor: c.surface, borderWidth: 3 }] },
    options: { cutout: "72%", plugins: { legend: { display: false } } }
  });
  setHtml("home-status-chips", Object.entries(groups)
    .filter(([k, n]) => k !== "Lainnya" || n > 0)
    .map(([k, n]) => `<span class="pill ${statusClass(k)}">${k} · ${n}</span>`).join(""));

  // 2. Sumber temuan: bar horizontal per jenis berkas
  const jenis = top(count(ip, "jenisBerkas"), 8);
  homeChart("homeJenisChart", {
    type: "bar", plugins: [valueLabels],
    data: { labels: jenis.map(j => j[0]), datasets: [{ data: jenis.map(j => j[1]), backgroundColor: c.brand, borderRadius: 6, maxBarThickness: 26 }] },
    options: { indexAxis: "y", plugins: labelPlugin, scales: { x: valAxis, y: catAxis } }
  });

  // 3. Kegiatan: kartu
  const rapat = nt.filter(d => isJenis(d.jenis, "Rapat")).length;
  const verlap = nt.filter(d => isJenis(d.jenis, "Verlap")).length;
  const selesai = ad.filter(isAduanSelesai).length;
  const totalKeg = ad.length + nt.length;
  const pct = (n, t) => (t ? (n / t) * 100 : 0);
  const capAll = "Proporsi terhadap seluruh kegiatan (pengaduan, rapat, dan verifikasi lapangan).";
  const cards = [
    ["Pengaduan", "Ditindaklanjuti", ad.length, "pengaduan", pct(ad.length, totalKeg), capAll],
    ["Pengaduan", "Selesai Ditangani", selesai, "pengaduan", pct(selesai, ad.length), "Proporsi pengaduan yang sudah selesai dari seluruh pengaduan."],
    ["Rapat", "Rapat Koordinasi", rapat, "kali", pct(rapat, totalKeg), capAll],
    ["Lapangan", "Verifikasi Lapangan", verlap, "kali", pct(verlap, totalKeg), capAll]
  ];
  setHtml("home-kegiatan", cards.map(([lab, ttl, n, unit, p, cap]) => `
    <div class="act-card">
      <span class="act-pct">${p.toFixed(1)}%</span>
      <span class="act-label">${lab}</span>
      <h4>${ttl}</h4>
      <div class="act-num"><b>${n}</b><small>${unit}</small></div>
      <div class="act-track"><i style="width:${p}%"></i></div>
      <p>${cap}</p>
    </div>`).join(""));

  // 4. Tren bulanan
  const perBulan = (arr, k) => { const r = Array(12).fill(0); arr.forEach(d => { const p = parseTgl(d[k]); if (p) r[p.m - 1]++; }); return r; };
  const line = (label, data, color) => ({ label, data, borderColor: color, backgroundColor: color, borderWidth: 2.5, tension: .35, pointRadius: 3, pointHoverRadius: 5 });
  homeChart("homeTrenChart", {
    type: "line",
    data: { labels: ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"],
            datasets: [line("IPPR", perBulan(ip, "tglMasuk"), c.brand), line("Pengaduan", perBulan(ad, "berkasMasuk"), c.amber), line("Rapat/Verlap", perBulan(nt, "tanggal"), c.blue)] },
    options: { interaction: { mode: "index", intersect: false }, plugins: { legend: { position: "bottom", labels: { color: c.muted, usePointStyle: true } } }, scales: { x: catAxis, y: valAxis } }
  });

  // 5. Pengaduan per triwulan
  const tw = [0, 0, 0, 0];
  ad.forEach(d => { const p = parseTgl(d.berkasMasuk); if (p) tw[Math.ceil(p.m / 3) - 1]++; });
  homeChart("homeTriwulanChart", {
    type: "bar", plugins: [valueLabels],
    data: { labels: ["Triwulan 1", "Triwulan 2", "Triwulan 3", "Triwulan 4"], datasets: [{ data: tw, backgroundColor: c.amber, borderRadius: 8, maxBarThickness: 52 }] },
    options: { plugins: labelPlugin, scales: { x: catAxis, y: valAxis } }
  });

  // 6. Kecamatan (IPPR + pengaduan)
  const kec = {};
  ip.forEach(d => { const k = String(d.kecamatan || "").trim(); if (k) (kec[k] = kec[k] || [0, 0])[0]++; });
  ad.forEach(d => { const k = String(d.kecamatan || "").trim(); if (k) (kec[k] = kec[k] || [0, 0])[1]++; });
  const kecTop = Object.entries(kec).sort((a, b) => (b[1][0] + b[1][1]) - (a[1][0] + a[1][1])).slice(0, 6);
  homeChart("homeKecChart", {
    type: "bar",
    data: { labels: kecTop.map(k => k[0]), datasets: [
      { label: "IPPR", data: kecTop.map(k => k[1][0]), backgroundColor: c.brand, borderRadius: 4 },
      { label: "Pengaduan", data: kecTop.map(k => k[1][1]), backgroundColor: c.amber, borderRadius: 4 }] },
    options: { indexAxis: "y", plugins: { legend: { position: "bottom", labels: { color: c.muted, usePointStyle: true } } },
               scales: { x: { ...valAxis, stacked: true }, y: { ...catAxis, stacked: true } } }
  });

  // 7. Beban per PIC
  const pic = top(count(ip, "pic"), 6);
  homeChart("homePicChart", {
    type: "bar", plugins: [valueLabels],
    data: { labels: pic.map(p => p[0]), datasets: [{ data: pic.map(p => p[1]), backgroundColor: c.blue, borderRadius: 6, maxBarThickness: 26 }] },
    options: { indexAxis: "y", plugins: labelPlugin, scales: { x: valAxis, y: catAxis } }
  });

  // 8. Rincian kegiatan terbaru (urutan sesuai sheet, baris paling bawah dianggap terbaru)
  setHtml("home-rincian", nt.slice(-8).reverse().map((r, i) => `
    <li><span class="num">${i + 1}</span><div><strong>${esc(r.judul) || "-"}</strong><small>${esc(r.tanggal) || "-"} · ${esc(r.jenis) || "-"}${r.tempat ? " · " + esc(r.tempat) : ""}</small></div></li>`).join("")
    || `<p class="empty-note">Belum ada kegiatan.</p>`);

  // Catatan jika ada tanggal yang tidak terbaca
  const noDate = (arr, k) => arr.filter(d => !parseTgl(d[k])).length;
  const lost = y === "ALL" ? 0 : noDate(ipprData, "tglMasuk") + noDate(notulensiData, "tanggal") + noDate(pengaduanData, "berkasMasuk");
  const lostAll = y === "ALL" ? noDate(ipprData, "tglMasuk") + noDate(pengaduanData, "berkasMasuk") + noDate(notulensiData, "tanggal") : 0;
  byId("home-note").textContent = [
    lost && `${lost} data tanpa tanggal yang terbaca tidak ikut dihitung pada tahun ini.`,
    lostAll && `${lostAll} data tanpa tanggal yang terbaca tidak muncul di grafik tren dan triwulan.`
  ].filter(Boolean).join(" ");
}

// ================= UTILITIES & CHARTS =================
function cssVar(name) {
  return getComputedStyle(document.body).getPropertyValue(name).trim();
}

function setNum(id, to) {
  const el = document.getElementById(id);
  if (!el) return;
  const from = parseInt(el.textContent, 10) || 0;
  cancelAnimationFrame(el._raf);
  if (from === to || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    el.textContent = to;
    return;
  }
  const t0 = performance.now();
  const step = t => {
    const p = Math.min((t - t0) / 450, 1);
    el.textContent = Math.round(from + (to - from) * (1 - Math.pow(1 - p, 3)));
    if (p < 1) el._raf = requestAnimationFrame(step);
  };
  el._raf = requestAnimationFrame(step);
}

function esc(v) {
  return String(v ?? "").replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
}

function hasData(row) {
  // Baris dianggap kosong jika semua kolom selain "No" tidak terisi
  return Object.entries(row).some(([k, v]) => k.trim().toLowerCase() !== "no" && String(v ?? "").trim() !== "");
}

function statusGroup(s) {
  s = String(s || "").toLowerCase();
  if (s.includes("selesai")) return "Selesai";
  if (s.includes("fgd")) return "FGD";
  if (s.includes("kajian")) return "Kajian";
  return "Lainnya";
}

function isJenis(value, wanted) {
  const v = String(value || "").toLowerCase(), w = wanted.toLowerCase();
  if (w === "verlap") return /verlap|verifikasi|lapangan/.test(v);
  return v.includes(w);
}

function isAduanSelesai(d) {
  return /selesai|tuntas/i.test(d.penanganan);
}

function statusClass(s) {
  return { FGD: "pill-fgd", Kajian: "pill-kajian", Selesai: "pill-selesai" }[statusGroup(s)] || "";
}

function renderChart(canvasId, type, labels, data) {
  const ctx = document.getElementById(canvasId);
  if (!ctx) return;
  if (charts[canvasId]) charts[canvasId].destroy();
  const isDonut = type === "doughnut";
  const muted = cssVar("--muted");
  const grid = cssVar("--line");
  charts[canvasId] = new Chart(ctx, {
    type,
    data: {
      labels,
      datasets: [{
        data,
        backgroundColor: isDonut ? [cssVar("--brand"), cssVar("--brand-2")] : cssVar("--brand"),
        borderColor: isDonut ? cssVar("--surface") : undefined,
        borderWidth: isDonut ? 3 : 0,
        borderRadius: isDonut ? 0 : 6,
        maxBarThickness: 44
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: isDonut ? "68%" : undefined,
      animation: { duration: 700, easing: "easeOutQuart" },
      plugins: { legend: { display: isDonut, position: "bottom", labels: { color: muted, usePointStyle: true } } },
      scales: isDonut ? {} : {
        x: { ticks: { color: muted }, grid: { display: false }, border: { display: false } },
        y: { beginAtZero: true, ticks: { color: muted, precision: 0 }, grid: { color: grid }, border: { display: false } }
      }
    }
  });
}

const DETAIL_LABELS = {
  no: "No", tglMasuk: "Tanggal masuk", jenisBerkas: "Jenis berkas", keterangan: "Keterangan", kecamatan: "Kecamatan",
  kodeKasus: "Kode kasus", statusBerkas: "Status", catatan: "Catatan", namaPemohon: "Nama pemohon",
  namaKegiatan: "Kegiatan", kodeKbli: "KBLI", alamatLahan: "Alamat lahan", luasLahan: "Luas lahan (m²)",
  titikKoordinat: "Koordinat", noTelp: "No. telepon", nop: "NOP", pic: "PIC", linkDrive: "Drive",
  tanggal: "Tanggal", jenis: "Jenis", judul: "Judul kegiatan", tempat: "Tempat", peserta: "Peserta",
  notulen: "Notulen", operator: "Operator", kesimpulan: "Kesimpulan", berkasMasuk: "Tanggal masuk",
  namaPengadu: "Nama pengadu", alamat: "Alamat", perihal: "Perihal", penanganan: "Penanganan"
};

function showDetail(type, no) {
  const source = { ippr: ipprData, notulensi: notulensiData, pengaduan: pengaduanData }[type] || [];
  const item = source.find(d => String(d.no) === String(no));
  if (!item) return;

  const titles = { ippr: "berkas IPPR", notulensi: "rapat / verlap", pengaduan: "pengaduan" };
  document.getElementById("modal-title").textContent = `Detail ${titles[type]}`;
  document.getElementById("modal-body").innerHTML = Object.entries(item).map(([k, v]) => {
    const isLink = k === "linkDrive" && /^https?:\/\//i.test(v);
    const value = isLink ? `<a href="${esc(v)}" target="_blank" rel="noopener" class="link-pill">Buka Drive</a>` : (esc(v) || "-");
    return `
      <div class="detail-row">
        <span class="detail-label">${DETAIL_LABELS[k] || esc(k)}</span>
        <span>${value}</span>
      </div>`;
  }).join("");
  document.getElementById("detailModal").classList.add("open");
}

function closeDetailModal() {
  document.getElementById("detailModal").classList.remove("open");
}

function closeModalOnBackdrop(e) {
  if (e.target.id === "detailModal") closeDetailModal();
}