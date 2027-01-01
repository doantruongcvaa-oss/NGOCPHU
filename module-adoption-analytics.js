// =====================================================================
// NGỌC PHÚ PHYSICS — V7.4 Pro: module-adoption-analytics.js
// Bảng điều khiển Thống kê Tiến độ Đăng nhập & Đổi mật khẩu Toàn trường
// (Chuẩn Google Workspace Security Dashboard & Microsoft Entra Adoption):
// - 4 Vòng tròn SVG Gauge (Tỷ lệ ĐN HS · Đổi MK HS · ĐN GV · Sinh trắc học)
// - Thanh Vector SVG Tiến độ 3 tầng (An toàn hoàn tất · Còn MK mặc định · Chưa ĐN)
// - Biểu đồ Xu hướng Đăng nhập 14 ngày gần nhất (SVG Đôi HS & GV)
// - Bảng Tiến độ 25 Lớp & Chi tiết từng HS/GV + Nút Nhắc nhở Zalo & Xuất Excel 4 Sheet
// =====================================================================

(function () {
  const NP = window.NP;
  if (!NP) return;

  const AA = {
    data: null,
    subTab: 'overview',      // 'overview' | 'students' | 'teachers'
    clsSort: 'lowest_login', // 'lowest_login' | 'highest_login' | 'name'
    clsGrade: 'all',         // 'all' | '12' | '11' | '10'
    stuClass: 'all',
    stuStatus: 'not_logged', // 'all' | 'not_logged' | 'default_pw' | 'safe' | 'bio'
    stuSearch: '',
    tchStatus: 'all',        // 'all' | 'not_logged' | 'unregistered' | 'logged' | 'bio'
    tchSearch: ''
  };

  function normVi(s) {
    return (NP.removeAccents ? NP.removeAccents(String(s || '')) : String(s || ''))
      .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  }

  function toTitleCase(s) {
    if (NP.ExamOps?.toTitleCaseVi) return NP.ExamOps.toTitleCaseVi(s);
    return String(s || '').trim();
  }

  function pct(part, total) {
    const t = Number(total) || 0;
    if (!t) return 0;
    return Math.round(((Number(part) || 0) / t) * 1000) / 10;
  }

  function fmtPct(v) {
    return String(Math.round((Number(v) || 0) * 10) / 10).replace('.', ',') + '%';
  }

  // ===================================================================
  // 1. THÀNH PHẦN ĐỒ HỌA VECTOR SVG (RING GAUGE · STACKED BAR · 14D TREND)
  // ===================================================================
  function buildSvgRingGauge(percent, color, label, mainVal, subTxt) {
    const p = Math.max(0, Math.min(100, Number(percent) || 0));
    const r = 34, circ = 2 * Math.PI * r;
    const dash = ((p / 100) * circ).toFixed(2);
    return `
      <div class="v74-ring-card">
        <div class="v74-ring-svg-wrap">
          <svg viewBox="0 0 84 84" width="76" height="76">
            <circle cx="42" cy="42" r="${r}" fill="none" stroke="var(--border)" stroke-width="8"/>
            <circle cx="42" cy="42" r="${r}" fill="none" stroke="${color}" stroke-width="8" stroke-linecap="round"
              stroke-dasharray="${dash} ${circ.toFixed(2)}" transform="rotate(-90 42 42)"/>
            <text x="42" y="46" text-anchor="middle" font-size="14" font-weight="900" fill="var(--text-main)">${Math.round(p)}%</text>
          </svg>
        </div>
        <div class="v74-ring-meta">
          <div class="v74-ring-lbl">${NP.esc(label)}</div>
          <div class="v74-ring-val">${NP.esc(mainVal)}</div>
          <div class="v74-ring-sub">${subTxt}</div>
        </div>
      </div>`;
  }

  // Thanh Vector SVG tiến độ 3 đoạn sắc nét (An toàn / Đã ĐN chưa đổi MK / Chưa ĐN)
  function buildStackedSvgBar(safeCnt, warnCnt, missCnt, height = 18, showLabels = true) {
    const total = Math.max(1, (Number(safeCnt) || 0) + (Number(warnCnt) || 0) + (Number(missCnt) || 0));
    const W = 400, H = height, R = Math.min(9, H / 2);
    const w1 = (safeCnt / total) * W;
    const w2 = (warnCnt / total) * W;
    const w3 = Math.max(0, W - w1 - w2);
    const clipId = 'v74c_' + Math.random().toString(36).slice(2, 8);
    const p1 = pct(safeCnt, total), p2 = pct(warnCnt, total), p3 = pct(missCnt, total);

    const lbl = (x, w, p) => (showLabels && w >= 48 && p >= 8)
      ? `<text x="${(x + w / 2).toFixed(1)}" y="${(H / 2 + 3.8).toFixed(1)}" text-anchor="middle" font-size="10.5" font-weight="900" fill="#FFFFFF">${Math.round(p)}%</text>` : '';

    return `
      <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" class="v74-svg-bar" style="width:100%; height:${H}px; display:block;">
        <defs><clipPath id="${clipId}"><rect x="0" y="0" width="${W}" height="${H}" rx="${R}" ry="${R}"/></clipPath></defs>
        <g clip-path="url(#${clipId})">
          <rect x="0" y="0" width="${W}" height="${H}" fill="#E2E8F0"/>
          ${w1 > 0 ? `<rect x="0" y="0" width="${w1.toFixed(1)}" height="${H}" fill="#10B981"/>` : ''}
          ${w2 > 0 ? `<rect x="${w1.toFixed(1)}" y="0" width="${w2.toFixed(1)}" height="${H}" fill="#F59E0B"/>` : ''}
          ${w3 > 0 ? `<rect x="${(w1 + w2).toFixed(1)}" y="0" width="${w3.toFixed(1)}" height="${H}" fill="#EF4444" fill-opacity="0.82"/>` : ''}
          ${lbl(0, w1, p1)}${lbl(w1, w2, p2)}${lbl(w1 + w2, w3, p3)}
        </g>
      </svg>`;
  }

  // Biểu đồ Xu hướng Đăng nhập 14 ngày (SVG Đôi: Học sinh & Giáo viên)
  function buildDailyTrend14dSvg(daily) {
    const arr = Array.isArray(daily) ? daily : [];
    if (!arr.length) return `<div style="text-align:center; padding:16px; font-size:12.5px; color:var(--text-muted);">Chưa có dữ liệu phiên đăng nhập 14 ngày qua.</div>`;
    const maxV = Math.max(5, ...arr.map((d) => Math.max(Number(d.stu_logins) || 0, Number(d.tch_logins) || 0)));
    const W = 560, H = 180, pL = 34, pR = 16, pT = 20, pB = 30;
    const plotW = W - pL - pR, plotH = H - pT - pB, baseY = pT + plotH;
    const n = arr.length;
    const xAt = (i) => n === 1 ? (pL + plotW / 2) : (pL + (i / (n - 1)) * plotW);
    const yAt = (v) => baseY - (Math.max(0, v) / maxV) * plotH;

    let grid = '';
    [0, 0.5, 1].forEach((f) => {
      const y = (baseY - f * plotH).toFixed(1);
      grid += `<line x1="${pL}" y1="${y}" x2="${W - pR}" y2="${y}" stroke="#E2E8F0" stroke-dasharray="${f === 0 ? '' : '4,3'}"/>` +
        `<text x="${pL - 6}" y="${(Number(y) + 3.5).toFixed(1)}" text-anchor="end" font-size="9.5" font-weight="700" fill="#64748B">${Math.round(maxV * f)}</text>`;
    });

    const stuPts = arr.map((d, i) => ({ x: xAt(i), y: yAt(Number(d.stu_logins) || 0), v: Number(d.stu_logins) || 0, lbl: d.label }));
    const tchPts = arr.map((d, i) => ({ x: xAt(i), y: yAt(Number(d.tch_logins) || 0), v: Number(d.tch_logins) || 0, lbl: d.label }));
    const stuStr = stuPts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    const tchStr = tchPts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

    const stuArea = `<polygon fill="rgba(7,164,181,0.14)" points="${stuPts[0].x.toFixed(1)},${baseY.toFixed(1)} ${stuStr} ${stuPts[n - 1].x.toFixed(1)},${baseY.toFixed(1)}"/>`;
    const stuLine = `<polyline fill="none" stroke="#07A4B5" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" points="${stuStr}"/>`;
    const tchLine = `<polyline fill="none" stroke="#F59E0B" stroke-width="2.4" stroke-dasharray="5,3" stroke-linecap="round" stroke-linejoin="round" points="${tchStr}"/>`;

    const dots = stuPts.map((p, i) => {
      const showLbl = (i % 2 === 0 || i === n - 1);
      return `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="3.6" fill="#FFFFFF" stroke="#07A4B5" stroke-width="2.2"/>` +
        (p.v > 0 ? `<text x="${p.x.toFixed(1)}" y="${Math.max(12, p.y - 7).toFixed(1)}" text-anchor="middle" font-size="9.5" font-weight="800" fill="#0F4C5C">${p.v}</text>` : '') +
        (showLbl ? `<text x="${p.x.toFixed(1)}" y="${H - 8}" text-anchor="middle" font-size="9" font-weight="700" fill="#64748B">${NP.esc(p.lbl)}</text>` : '');
    }).join('');

    return `
      <svg viewBox="0 0 ${W} ${H}" style="width:100%; height:auto; display:block;">
        ${grid}${stuArea}${tchLine}${stuLine}${dots}
      </svg>
      <div style="display:flex; justify-content:center; gap:16px; flex-wrap:wrap; margin-top:4px; font-size:11.5px; color:var(--text-sub);">
        <span><b style="color:#07A4B5;">━━</b> Học sinh đăng nhập / ngày</span>
        <span><b style="color:#F59E0B;">╌╌</b> Giáo viên đăng nhập / ngày</span>
      </div>`;
  }

  // ===================================================================
  // 2. TẠO BÁO CÁO NHẮC NHỞ ZALO 1 CHẠM & XUẤT BÁO CÁO EXCEL 4 SHEET
  // ===================================================================
  async function copyZaloReminderForClass(clsCode) {
    if (!AA.data) return;
    const stus = (AA.data.students || []).filter((s) => !clsCode || clsCode === 'all' || s.class_code === clsCode);
    const total = stus.length;
    const notLogged = stus.filter((s) => !s.has_logged_in);
    const defPw = stus.filter((s) => s.has_logged_in && !s.pw_changed);
    const safeCnt = total - notLogged.length - defPw.length;
    const nowStr = NP.fmtDateTime(new Date().toISOString());

    const lines = [];
    if (clsCode && clsCode !== 'all') {
      const cInfo = (AA.data.class_breakdown || []).find((c) => c.class_code === clsCode);
      lines.push(`📊 BÁO CÁO TIẾN ĐỘ ĐĂNG NHẬP & BẢO MẬT — LỚP ${clsCode}`);
      if (cInfo?.gvcn) lines.push(`👩‍🏫 GVCN: ${toTitleCase(cInfo.gvcn)}`);
    } else {
      lines.push(`📊 BÁO CÁO TIẾN ĐỘ KÍCH HOẠT TÀI KHOẢN TOÀN TRƯỜNG — THPT CHU VĂN AN A`);
    }
    lines.push(`🕒 Cập nhật: ${nowStr}`);
    lines.push(`• Sĩ số: ${total} HS | Đã đăng nhập: ${total - notLogged.length}/${total} (${fmtPct(pct(total - notLogged.length, total))})`);
    lines.push(`• An toàn (Đã đổi MK riêng): ${safeCnt}/${total} (${fmtPct(pct(safeCnt, total))})`);
    lines.push(`• Đã ĐN nhưng còn MK mặc định: ${defPw.length} HS | Chưa đăng nhập: ${notLogged.length} HS`);

    if (notLogged.length) {
      lines.push('');
      lines.push(`🔴 DANH SÁCH CHƯA ĐĂNG NHẬP (${notLogged.length} em — đề nghị đăng nhập ngay bằng Mã vnEdu + ngày sinh ddmmyyyy):`);
      notLogged.slice(0, 45).forEach((s, i) => {
        lines.push(`${i + 1}. ${s.full_name}${!clsCode || clsCode === 'all' ? ` (${s.class_code})` : ''} — Mã: ${s.vnedu_code}`);
      });
      if (notLogged.length > 45) lines.push(`... và ${notLogged.length - 45} học sinh khác (xem chi tiết trong file Excel báo cáo).`);
    }
    if (defPw.length) {
      lines.push('');
      lines.push(`🟡 ĐÃ ĐĂNG NHẬP NHƯNG CHƯA ĐỔI MẬT KHẨU RIÊNG (${defPw.length} em — vào Cài đặt → Đổi mật khẩu ngay để bảo vệ điểm số):`);
      defPw.slice(0, 35).forEach((s, i) => {
        lines.push(`${i + 1}. ${s.full_name}${!clsCode || clsCode === 'all' ? ` (${s.class_code})` : ''}`);
      });
      if (defPw.length > 35) lines.push(`... và ${defPw.length - 35} học sinh khác.`);
    }
    if (!notLogged.length && !defPw.length) {
      lines.push('');
      lines.push(`🎉 Chúc mừng tập thể đã hoàn thành 100% đăng nhập và đổi mật khẩu bảo mật!`);
    }

    const txt = lines.join('\n');
    try {
      await navigator.clipboard.writeText(txt);
      NP.toast(`Đã sao chép tin nhắn nhắc nhở Zalo${clsCode && clsCode !== 'all' ? ' lớp ' + clsCode : ' toàn trường'} — dán gửi ngay!`, 'success');
    } catch (e) {
      NP.openModal({
        title: 'Nội dung Báo cáo & Nhắc nhở Zalo', icon: 'copy',
        bodyHtml: `<textarea class="form-control" rows="12" readonly style="font-size:12.5px;">${NP.esc(txt)}</textarea>`,
        footerHtml: `<button type="button" class="btn btn-primary btn-sm" onclick="window.NP.closeModal()">Đóng</button>`
      });
    }
  }

  async function copyZaloReminderTeachers() {
    if (!AA.data) return;
    const list = AA.data.teachers || [];
    const notLogged = list.filter((t) => t.is_registered && !t.has_logged_in);
    const unreg = list.filter((t) => !t.is_registered);
    const lines = [
      `📊 BÁO CÁO TIẾN ĐỘ ĐĂNG NHẬP GIÁO VIÊN — NGỌC PHÚ PHYSICS`,
      `🕒 Cập nhật: ${NP.fmtDateTime(new Date().toISOString())}`,
      `• Tổng giáo viên: ${list.length} | Đã đăng nhập: ${list.filter((t) => t.has_logged_in).length}/${list.length} (${fmtPct(pct(list.filter((t) => t.has_logged_in).length, list.length))})`
    ];
    if (notLogged.length) {
      lines.push('', `🟡 THẦY/CÔ ĐÃ CÓ TÀI KHOẢN NHƯNG CHƯA ĐĂNG NHẬP (${notLogged.length}):`);
      notLogged.forEach((t, i) => lines.push(`${i + 1}. ${t.full_name} (${t.subject_specialty || 'GV'})`));
    }
    if (unreg.length) {
      lines.push('', `🔴 THẦY/CÔ TRONG PCCM CHƯA ĐĂNG KÝ TÀI KHOẢN (${unreg.length}):`);
      unreg.forEach((t, i) => lines.push(`${i + 1}. ${t.full_name} (${t.subject_specialty || 'GV'})`));
    }
    const txt = lines.join('\n');
    try {
      await navigator.clipboard.writeText(txt);
      NP.toast('Đã sao chép danh sách nhắc nhở Giáo viên gửi Zalo!', 'success');
    } catch (e) {
      NP.toast('Không sao chép tự động được, hãy dùng Xuất Excel.', 'warn');
    }
  }

  function exportAdoptionExcel() {
    if (typeof window.XLSX === 'undefined') return NP.toast('Thư viện Excel đang tải.', 'warn');
    if (!AA.data) return;
    const wb = window.XLSX.utils.book_new();
    const clsRows = (AA.data.class_breakdown || []).map((c, i) => ({
      'STT': i + 1,
      'Lớp': c.class_code,
      'Khối': c.grade || '',
      'GVCN': toTitleCase(c.gvcn || ''),
      'Sĩ số': c.total,
      'Đã đăng nhập': c.logged_in,
      'Tỷ lệ ĐN (%)': c.pct_login,
      'Chưa đăng nhập': c.not_logged_in,
      'Đã đổi MK riêng': c.pw_changed,
      'Tỷ lệ đổi MK (%)': c.pct_pw,
      'Đã ĐN còn MK mặc định': c.logged_default_pw,
      'Đã bật Vân tay/Face ID': c.biometric_on
    }));
    window.XLSX.utils.book_append_sheet(wb, window.XLSX.utils.json_to_sheet(clsRows.length ? clsRows : [{ 'Thông báo': 'Chưa có dữ liệu' }]), 'TongQuan_25Lop');

    const notLogged = (AA.data.students || []).filter((s) => !s.has_logged_in).map((s, i) => ({
      'STT': i + 1, 'Lớp': s.class_code, 'STT Lớp': s.order_index || '', 'Mã vnEdu': s.vnedu_code,
      'Họ và tên': s.full_name, 'Trạng thái': 'Chưa đăng nhập lần nào'
    }));
    window.XLSX.utils.book_append_sheet(wb, window.XLSX.utils.json_to_sheet(notLogged.length ? notLogged : [{ 'Kết quả': '100% học sinh đã đăng nhập!' }]), 'HS_ChuaDangNhap');

    const defPw = (AA.data.students || []).filter((s) => s.has_logged_in && !s.pw_changed).map((s, i) => ({
      'STT': i + 1, 'Lớp': s.class_code, 'Mã vnEdu': s.vnedu_code, 'Họ và tên': s.full_name,
      'Số lần ĐN': s.login_count, 'Lần ĐN cuối': s.last_login_at ? NP.fmtDateTime(s.last_login_at) : '',
      'Nhắc nhở': 'Cần đổi mật khẩu ngày sinh mặc định'
    }));
    window.XLSX.utils.book_append_sheet(wb, window.XLSX.utils.json_to_sheet(defPw.length ? defPw : [{ 'Kết quả': '100% HS đăng nhập đã đổi mật khẩu!' }]), 'HS_ChuaDoiMK');

    if (AA.data.is_admin && Array.isArray(AA.data.teachers) && AA.data.teachers.length) {
      const tRows = AA.data.teachers.map((t, i) => ({
        'STT': i + 1, 'Họ và tên': t.full_name, 'Môn': t.subject_specialty || '', 'SĐT': t.phone || '',
        'Tài khoản': t.is_registered ? (t.approval_status === 'approved' ? 'Đã duyệt' : 'Chờ duyệt') : 'Chưa đăng ký',
        'Đăng nhập': t.has_logged_in ? `Đã ĐN (${t.login_count} lần)` : 'Chưa đăng nhập',
        'Lần ĐN cuối': t.last_login_at ? NP.fmtDateTime(t.last_login_at) : '',
        'Mật khẩu': t.is_registered ? (t.pw_changed ? 'Đã đặt riêng' : 'Mặc định') : '—',
        'Sinh trắc học': t.biometric_on ? 'Đã bật' : 'Chưa bật'
      }));
      window.XLSX.utils.book_append_sheet(wb, window.XLSX.utils.json_to_sheet(tRows), 'TienDo_GiaoVien');
    }

    const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    window.XLSX.writeFile(wb, `BaoCao_TienDo_DangNhap_DoiMK_${stamp}.xlsx`);
    NP.toast('Đã xuất Báo cáo Excel 4 Sheet (Tổng quan 25 lớp + Danh sách nhắc nhở)!', 'success');
  }

  // ===================================================================
  // 3. MÀN HÌNH CHÍNH: BẢNG THỐNG KÊ TIẾN ĐỘ ĐĂNG NHẬP & ĐỔI MẬT KHẨU
  // ===================================================================
  async function render(container, force = true) {
    if (!container) return;
    if (force || !AA.data) {
      container.innerHTML = `<div class="card"><div class="empty-state"><div class="spinner-ring" style="margin:0 auto 10px;"></div><p style="font-size:13px; color:var(--text-sub);">Đang tổng hợp tiến độ đăng nhập &amp; đổi mật khẩu toàn trường...</p></div></div>`;
      try {
        AA.data = await NP.rpc('rpc_admin_get_adoption_analytics', { p_token: NP.state.session.token }, 15000);
      } catch (err) {
        const ce = NP.classifyError ? NP.classifyError(err, 'Chưa kích hoạt SQL V7.4 Thống kê Đăng nhập & Đổi mật khẩu') : { kind: 'other', title: 'Chưa tải được thống kê', detail: err.message };
        container.innerHTML = `<div class="card"><div class="empty-state" style="padding:26px 14px;">
          <div class="empty-ico">${NP.icon('alert', 'ico-lg')}</div>
          <h3>${NP.esc(ce.title)}</h3>
          <p style="max-width:460px; margin:6px auto 12px;">${NP.esc(ce.detail)}</p>
          ${ce.kind === 'session'
            ? `<button type="button" class="btn btn-primary btn-sm" id="btn-aa-relogin">Đăng nhập lại ngay</button>`
            : `<button type="button" class="btn btn-soft btn-sm" id="btn-aa-retry">${NP.icon('refresh', 'ico-sm')} Thử lại</button>`}
        </div></div>`;
        const b1 = document.getElementById('btn-aa-retry'); if (b1) b1.onclick = () => render(container, true);
        const b2 = document.getElementById('btn-aa-relogin'); if (b2) b2.onclick = () => NP.logout?.();
        return;
      }
    }

    const d = AA.data || {};
    const isAdmin = !!d.is_admin;
    const ss = d.student_summary || { total: 0, logged_in: 0, not_logged_in: 0, pw_changed: 0, logged_default_pw: 0, biometric_on: 0, active_7d: 0 };
    const ts = d.teacher_summary || { total: 0, registered: 0, unregistered: 0, logged_in: 0, not_logged_in: 0, pw_changed: 0, biometric_on: 0, active_7d: 0 };
    const clsList = d.class_breakdown || [];
    const stuList = d.students || [];
    const tchList = d.teachers || [];
    const sub = (!isAdmin && AA.subTab === 'teachers') ? 'overview' : AA.subTab;

    const pStuLog = pct(ss.logged_in, ss.total);
    const pStuPw  = pct(ss.pw_changed, ss.total);
    const pTchLog = pct(ts.logged_in, ts.total);
    const totalUsers = (ss.total || 0) + (isAdmin ? (ts.total || 0) : 0);
    const totalBio   = (ss.biometric_on || 0) + (isAdmin ? (ts.biometric_on || 0) : 0);
    const pBio       = pct(totalBio, totalUsers);

    // Tính tiến độ theo 3 Khối (12, 11, 10)
    const gradeBlocks = [12, 11, 10].map((g) => {
      const gCls = clsList.filter((c) => Number(c.grade) === g);
      const tot = gCls.reduce((a, b) => a + b.total, 0);
      const log = gCls.reduce((a, b) => a + b.logged_in, 0);
      const pw  = gCls.reduce((a, b) => a + b.pw_changed, 0);
      const def = gCls.reduce((a, b) => a + b.logged_default_pw, 0);
      return { grade: g, classes: gCls.length, total: tot, logged_in: log, pw_changed: pw, logged_default_pw: def, not_logged: tot - log };
    }).filter((g) => g.total > 0);

    container.innerHTML = `
      <div class="page-header" style="margin-bottom:10px;">
        <div>
          <h1 class="page-title">Thống kê Tiến độ Đăng nhập &amp; Đổi Mật khẩu</h1>
          <p class="page-sub">${isAdmin ? 'Theo dõi toàn trường (25 lớp · 1.045 HS &amp; Đội ngũ Giáo viên) — kiểm soát bảo mật &amp; gửi nhắc nhở 1 chạm.' : 'Theo dõi tiến độ kích hoạt tài khoản &amp; đổi mật khẩu học sinh các lớp thầy/cô phụ trách.'}</p>
        </div>
        <div class="toolbar-right" style="gap:6px; flex-wrap:wrap;">
          <button type="button" class="btn btn-soft btn-sm" id="btn-aa-zalo">${NP.icon('copy', 'ico-sm')} Báo cáo Zalo</button>
          <button type="button" class="btn btn-primary btn-sm" id="btn-aa-xls">${NP.icon('download', 'ico-sm')} Xuất Excel</button>
          <button type="button" class="btn btn-outline btn-sm" id="btn-aa-ref">${NP.icon('refresh', 'ico-sm')}</button>
        </div>
      </div>

      <!-- 4 VÒNG TRÒN ĐO LƯỜNG VECTOR SVG (RING GAUGES) -->
      <div class="v74-rings-grid">
        ${buildSvgRingGauge(pStuLog, '#07A4B5', 'Học sinh đã đăng nhập', `${ss.logged_in} / ${ss.total}`, `Chưa ĐN: <strong style="color:#DC2626;">${ss.not_logged_in} HS</strong> · 7 ngày: ${ss.active_7d}`)}
        ${buildSvgRingGauge(pStuPw, '#10B981', 'HS đã đổi mật khẩu riêng', `${ss.pw_changed} / ${ss.total}`, `Còn MK mặc định: <strong style="color:#D97706;">${ss.logged_default_pw} HS</strong>`)}
        ${isAdmin
          ? buildSvgRingGauge(pTchLog, '#6366F1', 'Giáo viên đã đăng nhập', `${ts.logged_in} / ${ts.total}`, `Chưa ĐN: <strong style="color:#DC2626;">${ts.not_logged_in} GV</strong> · Chưa ĐK: ${ts.unregistered}`)
          : buildSvgRingGauge(pct(ss.active_7d, ss.total), '#6366F1', 'HS hoạt động 7 ngày qua', `${ss.active_7d} / ${ss.total}`, `Đăng nhập gần đây`)}
        ${buildSvgRingGauge(pBio, '#F59E0B', 'Đã bật Vân tay / Face ID', `${totalBio} / ${totalUsers}`, `HS: ${ss.biometric_on}${isAdmin ? ` · GV: ${ts.biometric_on}` : ''}`)}
      </div>

      <!-- Chú thích màu 3 trạng thái bảo mật -->
      <div class="v74-legend-strip">
        <span><i style="background:#10B981;"></i> An toàn hoàn tất (Đã ĐN + Đã đổi MK)</span>
        <span><i style="background:#F59E0B;"></i> Đã ĐN · Còn MK mặc định (cần đổi)</span>
        <span><i style="background:#EF4444;"></i> Chưa đăng nhập lần nào (cần nhắc)</span>
      </div>

      <div class="v67-sw-tabs" style="grid-template-columns:repeat(${isAdmin ? 3 : 2}, minmax(0,1fr)); margin-bottom:12px;">
        <button type="button" class="v67-sw-tab ${sub === 'overview' ? 'active' : ''}" data-aa-tab="overview">Tổng quan &amp; 25 Lớp (${clsList.length})</button>
        <button type="button" class="v67-sw-tab ${sub === 'students' ? 'active' : ''}" data-aa-tab="students">Chi tiết Học sinh (${stuList.length})</button>
        ${isAdmin ? `<button type="button" class="v67-sw-tab ${sub === 'teachers' ? 'active' : ''}" data-aa-tab="teachers">Đội ngũ Giáo viên (${tchList.length})</button>` : ''}
      </div>

      <div id="v74-aa-body"></div>`;

    document.getElementById('btn-aa-zalo').onclick = () => copyZaloReminderForClass(AA.stuClass !== 'all' ? AA.stuClass : 'all');
    document.getElementById('btn-aa-xls').onclick = exportAdoptionExcel;
    document.getElementById('btn-aa-ref').onclick = () => render(container, true);
    container.querySelectorAll('[data-aa-tab]').forEach((b) => {
      b.onclick = () => { AA.subTab = b.dataset.aaTab; render(container, false); };
    });

    const body = document.getElementById('v74-aa-body');
    if (sub === 'overview') {
      let sortedCls = clsList.filter((c) => AA.clsGrade === 'all' || String(c.grade) === AA.clsGrade);
      if (AA.clsSort === 'lowest_login') sortedCls.sort((a, b) => (a.pct_login - b.pct_login) || (a.pct_pw - b.pct_pw));
      else if (AA.clsSort === 'highest_login') sortedCls.sort((a, b) => (b.pct_login - a.pct_login) || (b.pct_pw - a.pct_pw));
      else sortedCls.sort((a, b) => a.class_code.localeCompare(b.class_code));

      body.innerHTML = `
        <!-- Phễu thanh Vector SVG Toàn trường & 3 Khối -->
        <div class="card" style="margin-bottom:12px;">
          <div class="card-header">
            <strong>Thanh Vector SVG Tiến độ Kích hoạt &amp; Bảo mật Toàn trường</strong>
            <span class="badge badge-teal">${ss.logged_in}/${ss.total} HS (${fmtPct(pStuLog)})</span>
          </div>
          <div class="card-body" style="padding:12px; display:flex; flex-direction:column; gap:10px;">
            <div>
              <div class="v74-bar-hdr"><strong>TOÀN TRƯỜNG (${ss.total} Học sinh)</strong><span>Đã ĐN: <b>${ss.logged_in}</b> (${fmtPct(pStuLog)}) · Chưa ĐN: <b style="color:#DC2626;">${ss.not_logged_in}</b></span></div>
              ${buildStackedSvgBar(ss.pw_changed, ss.logged_default_pw, ss.not_logged_in, 22, true)}
            </div>
            ${gradeBlocks.map((g) => `
              <div>
                <div class="v74-bar-hdr"><span><strong>Khối ${g.grade}</strong> (${g.classes} lớp · ${g.total} HS)</span><span>ĐN: <b>${g.logged_in}/${g.total}</b> (${fmtPct(pct(g.logged_in, g.total))}) · Đổi MK: <b>${g.pw_changed}</b> (${fmtPct(pct(g.pw_changed, g.total))})</span></div>
                ${buildStackedSvgBar(g.pw_changed, g.logged_default_pw, g.not_logged, 16, true)}
              </div>`).join('')}
            ${isAdmin && ts.total > 0 ? `
              <div style="padding-top:6px; border-top:1px dashed var(--border);">
                <div class="v74-bar-hdr"><span><strong>Đội ngũ Giáo viên</strong> (${ts.total} GV)</span><span>Đã ĐN: <b>${ts.logged_in}</b> (${fmtPct(pTchLog)}) · Đã ĐK chưa ĐN: <b>${Math.max(0, ts.registered - ts.logged_in)}</b> · Chưa ĐK: <b style="color:#DC2626;">${ts.unregistered}</b></span></div>
                ${buildStackedSvgBar(ts.logged_in, Math.max(0, ts.registered - ts.logged_in), ts.unregistered, 18, true)}
              </div>` : ''}
          </div>
        </div>

        <!-- Biểu đồ 14 ngày gần nhất -->
        <div class="card" style="margin-bottom:12px;">
          <div class="card-header"><strong>Nhịp độ Đăng nhập 14 ngày gần nhất (Hiệu quả đôn đốc)</strong></div>
          <div class="card-body" style="padding:10px 12px;">${buildDailyTrend14dSvg(d.daily_14d)}</div>
        </div>

        <!-- Bảng tiến độ 25 Lớp với Thanh Vector SVG & Nút Nhắc Zalo từng lớp -->
        <div class="card">
          <div class="card-header" style="gap:8px; flex-wrap:wrap;">
            <strong>Tiến độ Chi tiết Từng Lớp (${sortedCls.length} lớp)</strong>
            <div style="display:flex; gap:6px; flex-wrap:wrap;">
              <select id="aa-cls-gr" class="form-control" style="width:auto; height:30px; font-size:12px; padding:2px 7px;">
                <option value="all" ${AA.clsGrade === 'all' ? 'selected' : ''}>Tất cả khối</option>
                <option value="12" ${AA.clsGrade === '12' ? 'selected' : ''}>Khối 12</option>
                <option value="11" ${AA.clsGrade === '11' ? 'selected' : ''}>Khối 11</option>
                <option value="10" ${AA.clsGrade === '10' ? 'selected' : ''}>Khối 10</option>
              </select>
              <select id="aa-cls-sort" class="form-control" style="width:auto; height:30px; font-size:12px; padding:2px 7px;">
                <option value="lowest_login" ${AA.clsSort === 'lowest_login' ? 'selected' : ''}>Cần nhắc nhất (Thấp → Cao)</option>
                <option value="highest_login" ${AA.clsSort === 'highest_login' ? 'selected' : ''}>Tiên phong nhất (Cao → Thấp)</option>
                <option value="name" ${AA.clsSort === 'name' ? 'selected' : ''}>Theo tên lớp (10A1 → 12D2)</option>
              </select>
            </div>
          </div>
          <div class="card-body" style="padding:8px;">
            <div class="table-wrap"><table class="data-table">
              <thead><tr><th>Lớp / GVCN</th><th style="min-width:170px;">Thanh Vector SVG Tiến độ</th><th style="text-align:center;">Đã ĐN</th><th style="text-align:center;">Chưa ĐN</th><th style="text-align:center;">Đổi MK</th><th style="text-align:right;">Nhắc nhở</th></tr></thead>
              <tbody>
                ${sortedCls.map((c) => `<tr>
                  <td data-drill-cls="${NP.esc(c.class_code)}" style="cursor:pointer;">
                    <strong class="code-mono" style="color:var(--primary-hover); font-size:13.5px;">${NP.esc(c.class_code)}</strong>
                    <span style="font-size:11px; color:var(--text-muted); margin-left:4px;">(${c.total} HS)</span>
                    ${c.gvcn ? `<div style="font-size:11px; color:var(--text-sub);">${NP.esc(toTitleCase(c.gvcn))}</div>` : ''}
                  </td>
                  <td data-drill-cls="${NP.esc(c.class_code)}" style="cursor:pointer;">
                    ${buildStackedSvgBar(c.pw_changed, c.logged_default_pw, c.not_logged_in, 15, true)}
                  </td>
                  <td style="text-align:center; white-space:nowrap;"><strong style="color:#0891B2;">${c.logged_in}</strong> <span style="font-size:11px; color:var(--text-muted);">(${fmtPct(c.pct_login)})</span></td>
                  <td style="text-align:center; white-space:nowrap;">${c.not_logged_in > 0 ? `<span class="badge badge-danger">${c.not_logged_in}</span>` : `<span class="badge badge-success">0</span>`}</td>
                  <td style="text-align:center; white-space:nowrap;"><strong style="color:#059669;">${c.pw_changed}</strong> <span style="font-size:11px; color:var(--text-muted);">(${fmtPct(c.pct_pw)})</span></td>
                  <td style="text-align:right; white-space:nowrap;">
                    <button type="button" class="btn btn-soft btn-sm" data-zalo-cls="${NP.esc(c.class_code)}" style="font-size:11.2px; padding:4px 8px;" title="Sao chép danh sách nhắc nhở Zalo cho lớp ${NP.esc(c.class_code)}">${NP.icon('copy', 'ico-sm')} Zalo</button>
                  </td>
                </tr>`).join('')}
              </tbody>
            </table></div>
          </div>
        </div>`;

      document.getElementById('aa-cls-gr').onchange = (e) => { AA.clsGrade = e.target.value; render(container, false); };
      document.getElementById('aa-cls-sort').onchange = (e) => { AA.clsSort = e.target.value; render(container, false); };
      body.querySelectorAll('[data-drill-cls]').forEach((td) => {
        td.onclick = () => { AA.stuClass = td.dataset.drillCls; AA.stuStatus = 'all'; AA.subTab = 'students'; render(container, false); };
      });
      body.querySelectorAll('[data-zalo-cls]').forEach((b) => {
        b.onclick = (e) => { e.stopPropagation(); copyZaloReminderForClass(b.dataset.zaloCls); };
      });
    } else if (sub === 'students') {
      const q = normVi(AA.stuSearch);
      const flt = stuList.filter((s) => {
        if (AA.stuClass !== 'all' && s.class_code !== AA.stuClass) return false;
        if (AA.stuStatus === 'not_logged' && s.has_logged_in) return false;
        if (AA.stuStatus === 'default_pw' && !(s.has_logged_in && !s.pw_changed)) return false;
        if (AA.stuStatus === 'safe' && !s.pw_changed) return false;
        if (AA.stuStatus === 'bio' && !s.biometric_on) return false;
        if (q && !normVi(`${s.full_name} ${s.vnedu_code} ${s.class_code}`).includes(q)) return false;
        return true;
      });
      const allClsCodes = [...new Set(clsList.map((c) => c.class_code))].sort();

      body.innerHTML = `
        <div class="card">
          <div class="card-header" style="gap:7px; flex-wrap:wrap;">
            <strong>Danh sách Học sinh (${flt.length}/${stuList.length})</strong>
            <div style="display:flex; gap:6px; flex-wrap:wrap;">
              <select id="aa-stu-cls" class="form-control" style="width:auto; height:31px; font-size:12px;">
                <option value="all">Tất cả lớp (${allClsCodes.length})</option>
                ${allClsCodes.map((c) => `<option value="${NP.esc(c)}" ${AA.stuClass === c ? 'selected' : ''}>Lớp ${NP.esc(c)}</option>`).join('')}
              </select>
              <select id="aa-stu-st" class="form-control" style="width:auto; height:31px; font-size:12px;">
                <option value="all" ${AA.stuStatus === 'all' ? 'selected' : ''}>Mọi trạng thái</option>
                <option value="not_logged" ${AA.stuStatus === 'not_logged' ? 'selected' : ''}>🔴 Chưa đăng nhập</option>
                <option value="default_pw" ${AA.stuStatus === 'default_pw' ? 'selected' : ''}>🟡 Đã ĐN · Còn MK mặc định</option>
                <option value="safe" ${AA.stuStatus === 'safe' ? 'selected' : ''}>🟢 An toàn (Đã đổi MK)</option>
                <option value="bio" ${AA.stuStatus === 'bio' ? 'selected' : ''}>✦ Đã bật Vân tay / Face ID</option>
              </select>
              <input id="aa-stu-q" class="form-control" style="width:165px; height:31px; font-size:12px;" placeholder="Tìm tên, mã vnEdu..." value="${NP.esc(AA.stuSearch)}" />
            </div>
          </div>
          <div class="card-body" style="padding:8px;">
            ${!flt.length ? `<div class="empty-state" style="padding:24px;"><p style="font-size:13px; color:var(--text-muted);">Không có học sinh nào trong nhóm lọc này!</p></div>` : `
              <div class="table-wrap"><table class="data-table">
                <thead><tr><th>Lớp</th><th>Học sinh</th><th>Mã vnEdu</th><th style="text-align:center;">Đăng nhập</th><th style="text-align:center;">Mật khẩu</th><th style="text-align:center;">Face ID</th></tr></thead>
                <tbody>
                  ${flt.slice(0, 150).map((s) => `<tr>
                    <td class="code-mono"><strong>${NP.esc(s.class_code)}</strong></td>
                    <td><strong>${NP.esc(s.full_name)}</strong>${s.last_login_at ? `<div style="font-size:10.5px; color:var(--text-muted);">ĐN cuối: ${NP.fmtDateTime(s.last_login_at)}</div>` : ''}</td>
                    <td class="code-mono" style="font-size:12px;">${NP.esc(s.vnedu_code)}</td>
                    <td style="text-align:center;">${s.has_logged_in ? `<span class="badge badge-teal">✓ Đã ĐN${s.login_count > 1 ? ` (${s.login_count})` : ''}</span>` : `<span class="badge badge-danger">Chưa ĐN</span>`}</td>
                    <td style="text-align:center;">${s.pw_changed ? `<span class="badge badge-success">✓ Đã đổi</span>` : `<span class="badge badge-warm">Mặc định</span>`}</td>
                    <td style="text-align:center;">${s.biometric_on ? `<span class="badge badge-teal">✓ Bật</span>` : `<span style="color:var(--text-muted);">—</span>`}</td>
                  </tr>`).join('')}
                </tbody>
              </table>
              ${flt.length > 150 ? `<div style="padding:8px; text-align:center; font-size:11.8px; color:var(--text-muted);">Đang hiển thị 150/${flt.length} học sinh — chọn lọc theo Lớp hoặc bấm Xuất Excel để xem toàn bộ.</div>` : ''}
              </div>`}
          </div>
        </div>`;

      document.getElementById('aa-stu-cls').onchange = (e) => { AA.stuClass = e.target.value; render(container, false); };
      document.getElementById('aa-stu-st').onchange = (e) => { AA.stuStatus = e.target.value; render(container, false); };
      document.getElementById('aa-stu-q').oninput = (e) => { AA.stuSearch = e.target.value; render(container, false); };
    } else if (sub === 'teachers' && isAdmin) {
      const q = normVi(AA.tchSearch);
      const flt = tchList.filter((t) => {
        if (AA.tchStatus === 'not_logged' && t.has_logged_in) return false;
        if (AA.tchStatus === 'unregistered' && t.is_registered) return false;
        if (AA.tchStatus === 'logged' && !t.has_logged_in) return false;
        if (AA.tchStatus === 'bio' && !t.biometric_on) return false;
        if (q && !normVi(`${t.full_name} ${t.subject_specialty} ${t.phone}`).includes(q)) return false;
        return true;
      });

      body.innerHTML = `
        <div class="card">
          <div class="card-header" style="gap:7px; flex-wrap:wrap;">
            <strong>Tiến độ Đăng nhập &amp; Bảo mật Đội ngũ Giáo viên (${flt.length}/${tchList.length})</strong>
            <div style="display:flex; gap:6px; flex-wrap:wrap;">
              <button type="button" class="btn btn-soft btn-sm" id="btn-aa-zalo-gv">${NP.icon('copy', 'ico-sm')} Chép nhắc GV (Zalo)</button>
              <select id="aa-tch-st" class="form-control" style="width:auto; height:31px; font-size:12px;">
                <option value="all" ${AA.tchStatus === 'all' ? 'selected' : ''}>Tất cả GV</option>
                <option value="not_logged" ${AA.tchStatus === 'not_logged' ? 'selected' : ''}>🔴 Chưa đăng nhập</option>
                <option value="unregistered" ${AA.tchStatus === 'unregistered' ? 'selected' : ''}>⚪ Chưa đăng ký (từ PCCM)</option>
                <option value="logged" ${AA.tchStatus === 'logged' ? 'selected' : ''}>🟢 Đã đăng nhập</option>
                <option value="bio" ${AA.tchStatus === 'bio' ? 'selected' : ''}>✦ Đã bật Vân tay / Face ID</option>
              </select>
              <input id="aa-tch-q" class="form-control" style="width:155px; height:31px; font-size:12px;" placeholder="Tìm tên GV, môn..." value="${NP.esc(AA.tchSearch)}" />
            </div>
          </div>
          <div class="card-body" style="padding:8px;">
            <div class="table-wrap"><table class="data-table">
              <thead><tr><th>Họ và tên GV</th><th>Môn</th><th style="text-align:center;">Tài khoản</th><th style="text-align:center;">Đăng nhập</th><th style="text-align:center;">Mật khẩu</th><th style="text-align:center;">Face ID</th></tr></thead>
              <tbody>
                ${flt.map((t) => `<tr>
                  <td><strong>${NP.esc(t.full_name)}</strong>${t.role === 'super_admin' ? ' <span class="badge badge-teal" style="font-size:9.5px;">Admin</span>' : ''}${t.last_login_at ? `<div style="font-size:10.5px; color:var(--text-muted);">ĐN cuối: ${NP.fmtDateTime(t.last_login_at)}</div>` : ''}</td>
                  <td><span class="badge badge-gray">${NP.esc(t.subject_specialty || '—')}</span></td>
                  <td style="text-align:center;">${t.is_registered ? (t.approval_status === 'approved' ? `<span class="badge badge-success">Đã duyệt</span>` : `<span class="badge badge-warm">Chờ duyệt</span>`) : `<span class="badge badge-danger">Chưa ĐK</span>`}</td>
                  <td style="text-align:center;">${t.has_logged_in ? `<span class="badge badge-teal">✓ Đã ĐN (${t.login_count})</span>` : `<span class="badge badge-danger">Chưa ĐN</span>`}</td>
                  <td style="text-align:center;">${t.is_registered ? (t.pw_changed ? `<span class="badge badge-success">✓ Đã đặt</span>` : `<span class="badge badge-warm">Mặc định</span>`) : '—'}</td>
                  <td style="text-align:center;">${t.biometric_on ? `<span class="badge badge-teal">✓ Bật</span>` : `<span style="color:var(--text-muted);">—</span>`}</td>
                </tr>`).join('')}
              </tbody>
            </table></div>
          </div>
        </div>`;

      document.getElementById('btn-aa-zalo-gv').onclick = copyZaloReminderTeachers;
      document.getElementById('aa-tch-st').onchange = (e) => { AA.tchStatus = e.target.value; render(container, false); };
      document.getElementById('aa-tch-q').oninput = (e) => { AA.tchSearch = e.target.value; render(container, false); };
    }
  }

  NP.AdoptionAnalytics = {
    version: 'V7.4',
    state: AA,
    render,
    clearCache: () => { AA.data = null; }
  };
})();
