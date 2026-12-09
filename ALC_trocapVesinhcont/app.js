/* ===== Theo dõi thanh toán trợ cấp vệ sinh container =====
   Logic thuần JS: chuẩn hoá dữ liệu, kiểm tra lỗi, tính thống kê, vẽ giao diện. */

// ---------- Cấu hình (chỉnh tại đây) ----------
const CONFIG = {
  // Đơn giá ước tính / 1 cont (suy ra từ dữ liệu: mọi số tiền PGI-XUAT chia hết 50.000, OTS=>PGV chia hết 30.000)
  donGia: { 'PGI-XUAT': 50000, 'PGI-XUAT OTS=>PGV': 30000 },
  kyChuanNgay: 7,          // kỳ đề nghị chuẩn (tuần)
  kyToiDaNgay: 31,         // kỳ dài hơn -> cảnh báo
  treDeNghiNgay: 180,      // đề nghị sau khi kết thúc kỳ quá X ngày -> cảnh báo
  choChiToiDaNgay: 30,     // "Đã duyệt" mà chưa chi quá X ngày -> cảnh báo
};

const SEV = {
  critical: { label: 'Nghiêm trọng', icon: '⛔', rank: 0 },
  serious:  { label: 'Cần sửa',      icon: '⚠️', rank: 1 },
  warning:  { label: 'Cảnh báo',     icon: '🔶', rank: 2 },
  info:     { label: 'Thông tin',    icon: 'ℹ️', rank: 3 },
};

// ---------- Tiện ích ----------
const DAY = 86400000;
const fmtMoney = n => (n == null ? '' : Math.round(n).toLocaleString('vi-VN'));
const fmtMoneyShort = n => {
  const a = Math.abs(n);
  if (a >= 1e9) return (n / 1e9).toLocaleString('vi-VN', { maximumFractionDigits: 2 }) + ' tỷ';
  if (a >= 1e6) return (n / 1e6).toLocaleString('vi-VN', { maximumFractionDigits: 1 }) + ' tr';
  return fmtMoney(n);
};
const fmtDate = d => d ? d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '';
const fmtDateTime = d => d ? fmtDate(d) + ' ' + d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : '';
const days = (a, b) => (b - a) / DAY;
const startOfDay = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const median = arr => { if (!arr.length) return null; const s = [...arr].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const mode = arr => { const c = {}; arr.forEach(x => c[x] = (c[x] || 0) + 1); return Object.entries(c).sort((a, b) => b[1] - a[1])[0]?.[0]; };

function toDate(v) {
  if (v == null || v === '') return null;
  if (v instanceof Date) return isNaN(v) ? null : v;
  if (typeof v === 'number') return new Date(Math.round((v - 25569) * DAY)); // serial Excel
  const s = String(v).trim();
  let m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/); // dd/mm/yyyy
  if (m) return new Date(+m[3], +m[2] - 1, +m[1], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
  const d = new Date(s);
  return isNaN(d) ? null : d;
}
function toNum(v) {
  if (v == null || v === '') return null;
  if (typeof v === 'number') return v;
  const n = Number(String(v).replace(/[.,\s](?=\d{3}\b)/g, '').replace(',', '.'));
  return isNaN(n) ? null : n;
}

// ---------- Chuẩn hoá bản ghi ----------
// Cột trong file xuất: A Tên Manifest, B Tình trạng, C Số ĐN, D Ngày đề nghị, E Ngày chốt TT, F Ngày duyệt TT,
// G Ngày TT, H Số tiền, I Ghi chú, J Từ ngày, K Đến ngày, L Số tiền hoàn ứng, M ".", N TT Data, O MS Loại thanh toán,
// P Ghi chú, Q Tên NV Nhập liệu
function normalize(header, rows) {
  const h = header.map(x => String(x ?? '').trim().toLowerCase());
  const col = (name, fallback) => { const i = h.indexOf(name.toLowerCase()); return i >= 0 ? i : fallback; };
  const C = {
    manifest: col('Tên Manifest', 0), status: col('Tình trạng', 1), soDN: col('Số ĐN', 2),
    ngayDN: col('Ngày đề nghị', 3), ngayChot: col('Ngày chốt TT', 4), ngayDuyet: col('Ngày duyệt TT', 5),
    ngayTT: col('Ngày TT', 6), soTien: col('Số tiền', 7), ghiChu: 8, tuNgay: col('Từ ngày', 9),
    denNgay: col('Đến ngày', 10), hoanUng: col('Số tiền hoàn ứng', 11), ttData: col('TT Data', 13),
    msLoai: col('MS Loại thanh toán', 14), ghiChu2: 15, nv: col('Tên NV Nhập liệu', 16),
  };
  return rows
    .filter(r => r && r.some(x => x != null && x !== ''))
    .filter(r => !(typeof r[C.manifest] === 'string' && r[C.manifest].startsWith('=')))   // bỏ dòng SUBTOTAL
    .filter(r => r[C.soDN] != null && r[C.soDN] !== '')
    .map((r, i) => ({
      _row: i + 2,
      manifest: String(r[C.manifest] ?? '').trim(),
      status: String(r[C.status] ?? '').trim(),
      soDN: toNum(r[C.soDN]),
      ngayDN: toDate(r[C.ngayDN]), ngayChot: toDate(r[C.ngayChot]),
      ngayDuyet: toDate(r[C.ngayDuyet]), ngayTT: toDate(r[C.ngayTT]),
      soTien: toNum(r[C.soTien]),
      ghiChu: [r[C.ghiChu], r[C.ghiChu2]].filter(x => x != null && String(x).trim()).join(' | '),
      tuNgay: toDate(r[C.tuNgay]), denNgay: toDate(r[C.denNgay]),
      hoanUng: toNum(r[C.hoanUng]) || 0,
      ttData: toNum(r[C.ttData]), msLoai: toNum(r[C.msLoai]),
      nv: String(r[C.nv] ?? '').trim(),
    }));
}

// ---------- Kiểm tra lỗi dữ liệu ----------
function validate(recs, today = new Date()) {
  const issues = [];
  const add = (rec, sev, rule, msg) => issues.push({ soDN: rec ? rec.soDN : null, rec, sev, rule, msg });
  const isPaid = r => r.status === 'Đã Thanh toán';
  const isApproved = r => r.status === 'Đã duyệt';

  // Chuẩn suy ra từ dữ liệu (đa số)
  const msChuan = Number(mode(recs.map(r => r.msLoai).filter(x => x != null)));
  const ttDataByStatus = {};
  [...new Set(recs.map(r => r.status))].forEach(s => ttDataByStatus[s] = Number(mode(recs.filter(r => r.status === s).map(r => r.ttData))));

  // Trùng số ĐN
  const bySo = {};
  recs.forEach(r => (bySo[r.soDN] ||= []).push(r));
  Object.values(bySo).filter(g => g.length > 1).forEach(g => g.forEach(r => add(r, 'critical', 'Trùng Số ĐN', `Số ĐN ${r.soDN} xuất hiện ${g.length} lần`)));

  recs.forEach(r => {
    // Số tiền
    if (r.soTien != null && r.soTien < 0) add(r, 'critical', 'Số tiền âm', `Số tiền ${fmtMoney(r.soTien)} đ — trợ cấp không thể âm (nhập nhầm dấu hoặc là bút toán điều chỉnh chưa ghi chú)`);
    if ((isPaid(r) || isApproved(r)) && !r.soTien) add(r, 'critical', 'Thiếu số tiền', `Trạng thái "${r.status}" nhưng chưa có số tiền`);
    const dg = CONFIG.donGia[r.manifest];
    if (dg && r.soTien && r.soTien % dg !== 0) add(r, 'warning', 'Số tiền lệch đơn giá', `${fmtMoney(r.soTien)} đ không chia hết đơn giá ${fmtMoney(dg)} đ/cont`);
    if (r.hoanUng > 0 && r.soTien != null && r.hoanUng > Math.abs(r.soTien)) add(r, 'critical', 'Hoàn ứng vượt số tiền', `Hoàn ứng ${fmtMoney(r.hoanUng)} > số tiền ${fmtMoney(r.soTien)}`);

    // Mã & trạng thái
    if (r.msLoai != null && r.msLoai !== msChuan) add(r, 'serious', 'Sai mã loại thanh toán', `MS Loại TT = ${r.msLoai}, chuẩn là ${msChuan} (thừa "000"?)`);
    const exp = ttDataByStatus[r.status];
    if (r.ttData != null && exp != null && r.ttData !== exp) add(r, 'serious', 'TT Data không khớp trạng thái', `"${r.status}" thường có TT Data = ${exp}, bản ghi này = ${r.ttData}`);

    // Kỳ đề nghị
    if (!r.tuNgay || !r.denNgay) add(r, 'serious', 'Thiếu kỳ đề nghị', `Thiếu ${!r.tuNgay ? '"Từ ngày"' : ''}${!r.tuNgay && !r.denNgay ? ' và ' : ''}${!r.denNgay ? '"Đến ngày"' : ''}${r.soTien ? ` dù đã nhập ${fmtMoney(r.soTien)} đ` : ''}`);
    if (r.tuNgay && r.denNgay) {
      const len = days(r.tuNgay, r.denNgay) + 1;
      if (len <= 0) add(r, 'critical', 'Kỳ ngược', `Từ ngày ${fmtDate(r.tuNgay)} sau Đến ngày ${fmtDate(r.denNgay)}`);
      else if (len > CONFIG.kyToiDaNgay) add(r, 'warning', 'Kỳ quá dài', `Kỳ ${Math.round(len)} ngày (${fmtDate(r.tuNgay)} – ${fmtDate(r.denNgay)}), chuẩn ${CONFIG.kyChuanNgay} ngày — gộp nhiều kỳ?`);
      if (r.ngayDN) {
        const lag = days(r.denNgay, startOfDay(r.ngayDN));
        if (lag > CONFIG.treDeNghiNgay) add(r, 'warning', 'Đề nghị quá hạn', `Đề nghị ngày ${fmtDate(r.ngayDN)} cho kỳ kết thúc ${fmtDate(r.denNgay)} — trễ ${Math.round(lag)} ngày (~${(lag / 365).toFixed(1)} năm)`);
        if (lag < 0) add(r, 'warning', 'Đề nghị trước khi hết kỳ', `Đề nghị ngày ${fmtDate(r.ngayDN)} khi kỳ chưa kết thúc (${fmtDate(r.denNgay)})`);
      }
    }

    // Quy trình & thứ tự ngày
    if (isPaid(r) && !r.ngayTT) add(r, 'critical', 'Đã TT nhưng thiếu ngày TT', 'Trạng thái "Đã Thanh toán" nhưng trống "Ngày TT"');
    if ((isPaid(r) || isApproved(r)) && !r.ngayDuyet) add(r, 'serious', 'Thiếu ngày duyệt', `Trạng thái "${r.status}" nhưng trống "Ngày duyệt TT"`);
    // Đề nghị có hoàn ứng đi luồng riêng (không qua bước chốt) -> không báo
    if ((isPaid(r) || isApproved(r)) && !r.ngayChot && !(r.hoanUng > 0)) add(r, 'warning', 'Thiếu ngày chốt', `Trạng thái "${r.status}" nhưng trống "Ngày chốt TT" (bỏ qua bước chốt)`);
    if (r.status === 'Nhập máy' && (r.ngayChot || r.ngayDuyet || r.ngayTT)) add(r, 'serious', 'Trạng thái lùi', '"Nhập máy" nhưng đã có ngày chốt/duyệt/TT');
    const seq = [['Ngày đề nghị', r.ngayDN], ['Ngày chốt TT', r.ngayChot], ['Ngày duyệt TT', r.ngayDuyet], ['Ngày TT', r.ngayTT]].filter(x => x[1]);
    for (let i = 1; i < seq.length; i++) if (seq[i][1] < seq[i - 1][1]) add(r, 'critical', 'Sai thứ tự ngày', `${seq[i][0]} (${fmtDateTime(seq[i][1])}) trước ${seq[i - 1][0]} (${fmtDateTime(seq[i - 1][1])})`);
    if (r.ngayTT && r.ngayTT > today) add(r, 'serious', 'Ngày TT ở tương lai', `Ngày TT ${fmtDate(r.ngayTT)} sau hôm nay`);
    if (isApproved(r) && r.ngayDuyet) {
      const w = days(r.ngayDuyet, today);
      if (w > CONFIG.choChiToiDaNgay) add(r, 'warning', 'Duyệt lâu chưa chi', `Đã duyệt ${fmtDate(r.ngayDuyet)}, chờ chi ${Math.floor(w)} ngày`);
    }
  });

  // Kỳ chồng lấn trong cùng manifest
  const byMan = {};
  recs.filter(r => r.tuNgay && r.denNgay).forEach(r => (byMan[r.manifest] ||= []).push(r));
  Object.values(byMan).forEach(list => {
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j];
      if (a.tuNgay <= b.denNgay && b.tuNgay <= a.denNgay) {
        const s = new Date(Math.max(a.tuNgay, b.tuNgay)), e = new Date(Math.min(a.denNgay, b.denNgay));
        const msg = `Kỳ trùng với ĐN ${'{X}'} (${fmtDate(s)} – ${fmtDate(e)}) — nguy cơ chi trùng`;
        add(a, 'critical', 'Kỳ chồng lấn', msg.replace('{X}', b.soDN));
        add(b, 'critical', 'Kỳ chồng lấn', msg.replace('{X}', a.soDN));
      }
    }
  });

  // Số ĐN bị nhảy (mức tập dữ liệu)
  const so = recs.map(r => r.soDN).filter(x => x != null).sort((a, b) => a - b);
  const gaps = [];
  for (let i = 1; i < so.length; i++) for (let k = so[i - 1] + 1; k < so[i]; k++) gaps.push(k);
  if (gaps.length) add(null, 'info', 'Số ĐN bị nhảy', `${gaps.length} số ĐN không có trong danh sách: ${gaps.join(', ')} (đã xoá/huỷ hoặc thuộc loại TT khác?)`);

  issues.sort((a, b) => SEV[a.sev].rank - SEV[b.sev].rank || (b.soDN ?? 0) - (a.soDN ?? 0));
  return { issues, msChuan, ttDataByStatus };
}

// ---------- Thống kê ----------
function computeStats(recs, today = new Date()) {
  const sum = (arr, f) => arr.reduce((s, r) => s + (f(r) || 0), 0);
  const pos = r => (r.soTien > 0 ? r.soTien : 0);
  const byStatus = s => recs.filter(r => r.status === s);
  const paid = byStatus('Đã Thanh toán'), approved = byStatus('Đã duyệt'), entered = byStatus('Nhập máy');

  const leadPay = paid.filter(r => r.ngayDN && r.ngayTT).map(r => days(r.ngayDN, r.ngayTT));
  const leadApprove = recs.filter(r => r.ngayDN && r.ngayDuyet).map(r => days(r.ngayDN, r.ngayDuyet));
  const lagReq = recs.filter(r => r.ngayDN && r.denNgay).map(r => days(r.denNgay, startOfDay(r.ngayDN)));
  const cont = recs.reduce((s, r) => { const dg = CONFIG.donGia[r.manifest]; return s + (dg && r.soTien > 0 ? r.soTien / dg : 0); }, 0);
  const contPaid = paid.reduce((s, r) => { const dg = CONFIG.donGia[r.manifest]; return s + (dg && r.soTien > 0 ? r.soTien / dg : 0); }, 0);

  const group = (key, filter = () => true) => {
    const g = {};
    recs.filter(filter).forEach(r => { const k = key(r); (g[k] ||= { key: k, count: 0, amount: 0, paid: 0, approved: 0, entered: 0 });
      g[k].count++; g[k].amount += pos(r);
      if (r.status === 'Đã Thanh toán') g[k].paid += pos(r); else if (r.status === 'Đã duyệt') g[k].approved += pos(r); else g[k].entered += pos(r); });
    return Object.values(g);
  };
  const ym = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  const pyKy = group(r => r.denNgay ? String(r.denNgay.getFullYear()) : '(không có kỳ)');

  return {
    total: { count: recs.length, amount: sum(recs, pos), negative: sum(recs, r => (r.soTien < 0 ? r.soTien : 0)) },
    paid: { count: paid.length, amount: sum(paid, pos) },
    approved: { count: approved.length, amount: sum(approved, pos), oldest: approved.filter(r => r.ngayDuyet).map(r => days(r.ngayDuyet, today)).reduce((a, b) => Math.max(a, b), 0) },
    entered: { count: entered.length, amount: sum(entered, pos), noAmount: entered.filter(r => !r.soTien).length },
    leadPay: { avg: leadPay.length ? leadPay.reduce((a, b) => a + b, 0) / leadPay.length : null, med: median(leadPay), max: Math.max(...leadPay, 0), n: leadPay.length },
    leadApprove: { med: median(leadApprove), n: leadApprove.length },
    lagReq: { med: median(lagReq), over1y: lagReq.filter(x => x > 365).length, n: lagReq.length },
    hoanUng: { amount: sum(recs, r => r.hoanUng), count: recs.filter(r => r.hoanUng > 0).length },
    cont: { total: cont, paid: contPaid },
    avgAmount: paid.length ? sum(paid, pos) / paid.filter(r => r.soTien > 0).length : 0,
    byManifest: group(r => r.manifest).sort((a, b) => b.amount - a.amount),
    byNV: group(r => r.nv || '(trống)').sort((a, b) => b.amount - a.amount),
    byMonth: group(r => r.ngayDN ? ym(r.ngayDN) : '(trống)').sort((a, b) => a.key.localeCompare(b.key)),
    byPeriodYear: pyKy.sort((a, b) => a.key.localeCompare(b.key)),
    byStatus: ['Nhập máy', 'Đã duyệt', 'Đã Thanh toán'].map(s => ({ key: s, count: byStatus(s).length, amount: sum(byStatus(s), pos) })),
  };
}

if (typeof module !== 'undefined') module.exports = { normalize, validate, computeStats, CONFIG };
