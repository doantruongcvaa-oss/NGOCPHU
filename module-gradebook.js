// =====================================================================
// NGỌC PHÚ PHYSICS — V5.4 Pro: module-gradebook.js
// Sổ Điểm Số & Dòng Thời Gian Tiến Bộ Lớp Học (Góc nhìn Giáo viên):
// - Tự động hợp nhất điểm Kiểm tra trực tuyến (Online) + Chấm phiếu OMR
// - Cột cố định trái (STT • Họ tên • SBD) + Các đợt theo dòng thời gian
// - Biểu đồ xu hướng Sparkline SVG mini từng học sinh
// - Động cơ Đánh giá Thông tư 22 + Nhận xét Tâm lý Học đường (Growth Mindset)
// - Chạm trực tiếp ô điểm -> xem ảnh phiếu thật (7 ngày) & dữ liệu số từng câu
// - Xuất Excel Sổ điểm Dòng thời gian (.xlsx)
// =====================================================================

(function () {
  const NP = window.NP;
  if (!NP) return;

  const GB = {
    classId: '',
    kindFilter: 'all',
    search: '',
    data: null,
    container: null,
    loading: false
  };

  function r2(n) { return Math.round((Number(n) || 0) * 100) / 100; }
  function fmtVn(n) { return String(r2(n)).replace('.', ','); }
  function fmtShortDate(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
  }
  function norm10(score, maxScore) {
    const m = Math.max(1, Number(maxScore) || 10);
    return r2((Number(score) / m) * 10);
  }

  function evaluateStudentPsychology(series10) {
    if (!series10 || !series10.length) {
      return {
        avg10: null, last10: null, delta10: null,
        rank: 'Chưa có điểm', rankKey: 'none', careFlag: false, careReason: '',
        suggestion: 'Chưa có dữ liệu điểm để đánh giá.'
      };
    }
    const n = series10.length;
    const avg10 = r2(series10.reduce((a, b) => a + b, 0) / n);
    const last10 = series10[n - 1];
    const prev10 = n >= 2 ? series10[n - 2] : null;
    const delta10 = prev10 !== null ? r2(last10 - prev10) : null;

    let rank = 'Chưa đạt', rankKey = 'yeu';
    if (avg10 >= 8.0) { rank = 'Tốt'; rankKey = 'tot'; }
    else if (avg10 >= 6.5) { rank = 'Khá'; rankKey = 'kha'; }
    else if (avg10 >= 5.0) { rank = 'Đạt'; rankKey = 'dat'; }

    const twoLow = n >= 2 && series10[n - 1] < 5.0 && series10[n - 2] < 5.0;
    const suddenDrop = delta10 !== null && delta10 <= -1.5;
    const careFlag = suddenDrop || twoLow || (n === 1 && last10 < 4.5);
    const careReason = suddenDrop
      ? `Tụt ${fmtVn(Math.abs(delta10))}đ (quy đổi /10) so với đợt trước`
      : twoLow ? 'Chưa đạt 2 đợt liên tiếp'
      : (n === 1 && last10 < 4.5 ? 'Đợt đầu dưới trung bình' : '');

    let suggestion = '';
    if (suddenDrop) {
      suggestion = 'Kết quả đợt này thấp hơn năng lực thường ngày của em. Em xem lại bài chi tiết và trao đổi thêm với thầy/cô để gỡ vướng kịp thời nhé.';
    } else if (rankKey === 'tot' && (delta10 === null || delta10 >= -0.3)) {
      suggestion = 'Đạt mức Tốt, kiến thức vững vàng và phong độ ổn định. Thầy/cô khuyến khích em thử sức thêm các câu vận dụng cao.';
    } else if ((rankKey === 'tot' || rankKey === 'kha') && delta10 !== null && delta10 < -0.5) {
      suggestion = 'Nền tảng của em rất tốt, đợt này có chút chững lại ở vài câu chi tiết. Rà lại các câu sai trong phiếu là em lấy lại phong độ ngay.';
    } else if ((rankKey === 'dat' || rankKey === 'yeu') && delta10 !== null && delta10 >= 0.5) {
      suggestion = 'Rất đáng khen! Em đã tiến bộ rõ rệt so với đợt trước — hướng ôn tập hiện tại đang phát huy tác dụng, tiếp tục giữ đà này nhé.';
    } else if (rankKey === 'kha') {
      suggestion = 'Đạt mức Khá, nắm chắc phần kiến thức cơ bản. Chú ý đọc kỹ câu Đúng–Sai và Trả lời ngắn để bứt phá lên mức Tốt nhé.';
    } else if (rankKey === 'dat') {
      suggestion = 'Đạt yêu cầu chuẩn kiến thức. Em nên rà lại những câu sai ở Phần I và luyện thêm bài tập nền tảng để điểm số vững hơn.';
    } else {
      suggestion = 'Em cần củng cố lại nhóm kiến thức cốt lõi ở Phần I trước; chỉ cần chắc phần cơ bản là điểm số sẽ cải thiện ngay ở đợt kiểm tra tới.';
    }

    return { avg10, last10, delta10, rank, rankKey, careFlag, careReason, suggestion };
  }

  function buildSparklineSvg(vals10) {
    if (!vals10 || !vals10.length) return '<span style="color:var(--text-muted); font-size:11px;">—</span>';
    const W = 74, H = 26, pad = 4;
    if (vals10.length === 1) {
      const v = vals10[0];
      const y = (H - pad - (Math.max(0, Math.min(10, v)) / 10) * (H - pad * 2)).toFixed(1);
      const col = v >= 8 ? '#16A34A' : v >= 6.5 ? '#07A4B5' : v >= 5 ? '#D97706' : '#DC2626';
      return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" style="display:block;"><line x1="2" y1="${H / 2}" x2="${W - 2}" y2="${H / 2}" stroke="#CBD5E1" stroke-dasharray="2,2" stroke-width="1"/><circle cx="${W / 2}" cy="${y}" r="3.4" fill="${col}"/></svg>`;
    }
    const pts = vals10.map((v, i) => {
      const x = pad + (i / (vals10.length - 1)) * (W - pad * 2);
      const y = H - pad - (Math.max(0, Math.min(10, v)) / 10) * (H - pad * 2);
      return [x, y];
    });
    const d = vals10[vals10.length - 1] - vals10[vals10.length - 2];
    const stroke = d >= 0.4 ? '#16A34A' : d <= -1.0 ? '#DC2626' : '#07A4B5';
    const poly = pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
    return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" style="display:block;">
      <line x1="2" y1="${H / 2}" x2="${W - 2}" y2="${H / 2}" stroke="#CBD5E1" stroke-dasharray="2,2" stroke-width="1"/>
      <polyline fill="none" stroke="${stroke}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" points="${poly}"/>
      ${pts.map(([x, y], i) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${i === pts.length - 1 ? 3 : 2}" fill="${i === pts.length - 1 ? stroke : '#FFFFFF'}" stroke="${stroke}" stroke-width="1.5"/>`).join('')}
      <title>Quỹ đạo quy đổi /10: ${vals10.map(fmtVn).join(' → ')}</title>
    </svg>`;
  }

  function buildOmrDigitalTableHtml(answersJson, answerKey, structCfg) {
    const ans = answersJson || {};
    const key = answerKey || {};
    const st = structCfg || {};
    const p1c = Math.min(40, Math.max(0, Number(st.p1_count ?? 12)));
    const p2c = Math.min(8, Math.max(0, Number(st.p2_count ?? 2)));
    const p3c = Math.min(6, Math.max(0, Number(st.p3_count ?? 4)));
    const normShort = (s) => {
      const c = String(s || '').trim().replace(/\s+/g, '').replace(/\./g, ',');
      if (!c) return '';
      const n = Number(c.replace(/,/g, '.'));
      return !isNaN(n) ? String(n) : c.toLowerCase();
    };

    let html = '';
    if (p1c > 0) {
      const kp1 = key.p1 || {}, sp1 = ans.p1 || {};
      html += `<div class="v54-dig-sec"><div class="v54-dig-title">Phần I — Trắc nghiệm nhiều lựa chọn (${p1c} câu)</div><div class="v54-dig-grid">`;
      for (let q = 1; q <= p1c; q++) {
        const k = String(q), sv = String(sp1[k] || ''), av = String(kp1[k] || '').toUpperCase();
        const isMulti = sv === 'MULTI';
        const isOk = !isMulti && sv && av && sv.toUpperCase() === av;
        const cls = isOk ? 'ok' : (!sv ? 'blank' : 'wrong');
        html += `<div class="v54-dig-cell ${cls}">
          <span class="v54-dc-q">C${q}</span>
          <strong class="v54-dc-v">${isMulti ? 'Đúp' : (sv || '—')}</strong>
          ${!isOk && av ? `<span class="v54-dc-a">→ ${NP.esc(av)}</span>` : ''}
        </div>`;
      }
      html += `</div></div>`;
    }

    if (p2c > 0) {
      const kp2 = key.p2 || {}, sp2 = ans.p2 || {}, subs = ['a', 'b', 'c', 'd'];
      html += `<div class="v54-dig-sec"><div class="v54-dig-title">Phần II — Trắc nghiệm Đúng / Sai (${p2c} câu)</div><div class="v54-dig-p2-grid">`;
      for (let q = 1; q <= p2c; q++) {
        const k = String(q), sO = sp2[k] || {}, aO = kp2[k] || {};
        html += `<div class="v54-dig-p2-card"><div class="v54-dp2-h">Câu ${q}</div><div class="v54-dp2-subs">`;
        subs.forEach((sb) => {
          const sv = sO[sb], av = aO[sb];
          const sTxt = sv === true ? 'Đ' : sv === false ? 'S' : sv === 'MULTI' ? 'Đúp' : '—';
          const aTxt = av === true ? 'Đ' : av === false ? 'S' : '';
          const ok = (sv === true || sv === false) && (av === true || av === false) && sv === av;
          const cls = ok ? 'ok' : (sv === null || sv === undefined ? 'blank' : 'wrong');
          html += `<span class="v54-dp2-pill ${cls}"><strong>${sb})</strong> ${sTxt}${!ok && aTxt ? `/${aTxt}` : ''}</span>`;
        });
        html += `</div></div>`;
      }
      html += `</div></div>`;
    }

    if (p3c > 0) {
      const kp3 = key.p3 || {}, sp3 = ans.p3 || {};
      html += `<div class="v54-dig-sec"><div class="v54-dig-title">Phần III — Trả lời ngắn (${p3c} câu)</div><div class="v54-dig-p3-grid">`;
      for (let q = 1; q <= p3c; q++) {
        const k = String(q), sv = String(sp3[k] || ''), avRaw = String(kp3[k] || '');
        const avFirst = avRaw.split('|')[0] || '';
        const acc = avRaw.split('|').map(normShort).filter(Boolean);
        const isMulti = sv === 'MULTI', isGap = sv.includes('_');
        const ok = !isMulti && !isGap && sv && acc.includes(normShort(sv));
        const cls = ok ? 'ok' : (!sv ? 'blank' : 'wrong');
        html += `<div class="v54-dig-p3-item ${cls}">
          <span class="v54-dc-q">Câu ${q}</span>
          <strong>${isMulti ? 'Tô đúp' : (isGap ? `Lệch cột (${NP.esc(sv)})` : (NP.esc(sv) || 'Trống'))}</strong>
          ${!ok && avFirst ? `<span class="v54-dc-a">ĐA: ${NP.esc(avFirst)}</span>` : ''}
        </div>`;
      }
      html += `</div></div>`;
    }
    return html || '<div style="font-size:12.5px; color:var(--text-muted);">Chưa có dữ liệu chi tiết câu hỏi.</div>';
  }

  async function openOmrCellModal(student, assessment, cell) {
    let imgUrl = cell.image_url || '';
    if (!imgUrl && NP.OMR?.ImageVault?.get && cell.result_id) {
      const loc = await NP.OMR.ImageVault.get(cell.result_id).catch(() => null);
      if (loc?.sheetDataUrl) imgUrl = loc.sheetDataUrl;
    }
    const keyObj = (assessment.answer_keys && cell.exam_code) ? assessment.answer_keys[cell.exam_code] : {};
    const digHtml = buildOmrDigitalTableHtml(cell.answers_json, keyObj, assessment.structure_config);

    NP.openModal({
      title: `${student.full_name} • ${assessment.title}`,
      icon: 'eye',
      size: 'xl',
      bodyHtml: `
        <div class="v54-detail-top">
          <div class="v54-dt-score">${fmtVn(cell.score)}<span>/${fmtVn(cell.max_score)}</span></div>
          <div class="v54-dt-meta">
            <div><strong>${NP.esc(student.full_name)}</strong> • STT ${student.order_index} • Mã vnEdu: <span class="code-mono">${NP.esc(student.vnedu_code)}</span></div>
            <div style="margin-top:3px; display:flex; gap:6px; flex-wrap:wrap;">
              <span class="badge badge-teal">OMR • Mã đề ${NP.esc(cell.exam_code || '—')}</span>
              <span class="badge badge-gray">P1: ${fmtVn(cell.score_p1)}đ</span>
              <span class="badge badge-gray">P2: ${fmtVn(cell.score_p2)}đ</span>
              <span class="badge badge-gray">P3: ${fmtVn(cell.score_p3)}đ</span>
              ${Number(cell.score_p4 || 0) > 0 ? `<span class="badge badge-warm">Tự luận: ${fmtVn(cell.score_p4)}đ</span>` : ''}
            </div>
          </div>
        </div>
        <div class="v54-detail-split">
          <div class="v54-detail-img-col" id="v55-gb-img-slot">
            ${imgUrl ? `
              <img src="${imgUrl}" alt="Phiếu bài làm" style="width:100%; border-radius:11px; border:1px solid var(--border); display:block;" />
              <div style="margin-top:6px; font-size:11.8px; color:var(--text-sub); display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap;">
                <span>Ảnh phiếu chụp thực tế (lưu đám mây 7 ngày)</span>
                <a class="btn btn-outline btn-sm" href="${imgUrl}" download="Phieu_${NP.esc(student.vnedu_code || 'HS')}.jpg" style="padding:3px 9px; font-size:11.5px;">${NP.icon('download', 'ico-sm')} Tải ảnh</a>
              </div>
            ` : (cell.drive_file_id ? `
              <div style="text-align:center; padding:26px; border:1px dashed var(--border-strong); border-radius:11px;">
                <div class="spinner-ring" style="margin:0 auto 10px;"></div>
                <div style="font-size:12.5px; color:var(--text-sub);">Đang xin Vé ký số 5 phút &amp; tải ảnh Private từ Google Drive...</div>
              </div>
            ` : `
              <div class="info-banner teal" style="margin:0;">
                ${NP.icon('info', 'ico-sm')}
                <div><strong>Ảnh phiếu đám mây đã tự xóa (quá 7 ngày hoặc đã dọn)</strong> để nhẹ hệ thống. Toàn bộ dữ liệu số từng câu đúng/sai bên cạnh được lưu <strong>vĩnh viễn 100%</strong>.</div>
              </div>
            `)}
          </div>
          <div class="v54-detail-dig-col">${digHtml}</div>
        </div>`,
      footerHtml: `<button type="button" class="btn btn-outline btn-sm" onclick="window.NP.closeModal()">Đóng</button>`
    });

    if (!imgUrl && cell.drive_file_id && NP.DriveVault?.loadProtectedImage) {
      const slot = document.getElementById('v55-gb-img-slot');
      const res = await NP.DriveVault.loadProtectedImage(cell.result_id);
      if (!slot) return;
      if (res.ok && res.dataUrl) {
        slot.innerHTML = `
          <img src="${res.dataUrl}" alt="Phiếu bài làm trên Drive" style="width:100%; border-radius:11px; border:1px solid var(--border); display:block;" />
          <div style="margin-top:6px; font-size:11.8px; color:#15803D; font-weight:700; display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap;">
            <span>✓ Ảnh lưu vĩnh viễn trên Google Drive Private (Vé 5 phút)</span>
            <a class="btn btn-outline btn-sm" href="${res.dataUrl}" download="Phieu_${NP.esc(student.vnedu_code || 'HS')}.jpg" style="padding:3px 9px; font-size:11.5px;">${NP.icon('download', 'ico-sm')} Tải ảnh</a>
          </div>`;
      } else {
        slot.innerHTML = `<div class="info-banner warm" style="margin:0;">${NP.icon('alert', 'ico-sm')}<div>Không tải được ảnh từ Google Drive: ${NP.esc(res.error || 'Kiểm tra Apps Script')}. Bảng số bên cạnh vẫn đầy đủ.</div></div>`;
      }
    }
  }

  function openOnlineCellModal(student, assessment, cell) {
    if (NP.Modules?.monitor?.openAttemptDetailModal && cell.attempt_id) {
      NP.Modules.monitor.openAttemptDetailModal(cell.attempt_id);
      return;
    }
    const sc = cell.section_scores || {};
    NP.openModal({
      title: `${student.full_name} • ${assessment.title}`,
      icon: 'fileText',
      size: 'md',
      bodyHtml: `
        <div class="v54-detail-top">
          <div class="v54-dt-score">${fmtVn(cell.score)}<span>/${fmtVn(cell.max_score)}</span></div>
          <div class="v54-dt-meta">
            <div><strong>${NP.esc(student.full_name)}</strong> • STT ${student.order_index}</div>
            <div style="margin-top:3px;"><span class="badge badge-teal">Kiểm tra trực tuyến</span></div>
          </div>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap; margin-top:8px;">
          ${Object.keys(sc).length ? Object.keys(sc).map((k) => `<span class="badge badge-gray">Phần ${NP.esc(k)}: <strong>${fmtVn(sc[k])}đ</strong></span>`).join('') : '<span style="font-size:12.5px; color:var(--text-sub);">Chi tiết bài thi đã lưu trên máy chủ.</span>'}
        </div>
        ${cell.teacher_comment ? `<div class="info-banner teal" style="margin-top:10px;"><strong>Nhận xét:</strong> ${NP.esc(cell.teacher_comment)}</div>` : ''}`,
      footerHtml: `<button type="button" class="btn btn-outline btn-sm" onclick="window.NP.closeModal()">Đóng</button>`
    });
  }

  function openEditNoteModal(student, evalInfo, existingNote, clsCode, subject) {
    const curText = existingNote?.note_text || evalInfo.suggestion || '';
    NP.openModal({
      title: `Nhận xét tâm lý & TT 22 — ${student.full_name}`,
      icon: 'edit',
      size: 'md',
      bodyHtml: `
        <div class="info-banner teal" style="margin-bottom:10px; font-size:12.5px;">
          ${NP.icon('info', 'ico-sm')}
          <div>Nhận xét sẽ hiển thị trực tiếp trong khung <strong>Lời nhắn từ Thầy/Cô</strong> trên tài khoản của đúng em <strong>${NP.esc(student.full_name)}</strong>.</div>
        </div>
        <div style="display:flex; gap:6px; flex-wrap:wrap; margin-bottom:10px;">
          <span class="badge badge-teal">Lớp ${NP.esc(clsCode)}</span>
          <span class="badge badge-gray">Môn: ${NP.esc(subject)}</span>
          <span class="badge ${evalInfo.rankKey === 'tot' ? 'badge-success' : evalInfo.rankKey === 'kha' ? 'badge-teal' : evalInfo.rankKey === 'dat' ? 'badge-warm' : 'badge-danger'}">Xếp loại: ${NP.esc(evalInfo.rank)} (${evalInfo.avg10 !== null ? fmtVn(evalInfo.avg10) + '/10' : '—'})</span>
          ${evalInfo.careFlag ? `<span class="badge badge-warm">⚑ ${NP.esc(evalInfo.careReason)}</span>` : ''}
        </div>
        <div class="form-group">
          <label class="form-label">Câu nhận xét &amp; khích lệ gửi học sinh</label>
          <textarea id="v54-note-txt" class="form-control" rows="4" placeholder="Nhập lời nhận xét tích cực theo Thông tư 22...">${NP.esc(curText)}</textarea>
        </div>
        <div style="display:flex; gap:6px; flex-wrap:wrap; margin-bottom:4px;">
          <button type="button" class="btn btn-outline btn-sm" id="btn-v54-use-auto" style="font-size:11.5px;">Dùng gợi ý tâm lý</button>
          <button type="button" class="btn btn-outline btn-sm" data-qnote="Em học rất chăm chỉ và có tiến bộ rõ rệt. Thầy/cô ghi nhận sự nỗ lực của em, tiếp tục phát huy nhé!">Mẫu: Khen nỗ lực</button>
          <button type="button" class="btn btn-outline btn-sm" data-qnote="Em rà kỹ lại các câu sai ở bài vừa rồi và chủ động hỏi thầy/cô phần còn vướng nhé — thầy/cô luôn sẵn sàng hỗ trợ em!">Mẫu: Động viên</button>
        </div>`,
      footerHtml: `
        <button type="button" class="btn btn-outline btn-sm" onclick="window.NP.closeModal()">Hủy</button>
        <button type="button" class="btn btn-primary btn-sm" id="btn-v54-save-note">${NP.icon('save', 'ico-sm')} Lưu &amp; Gửi học sinh</button>`
    });

    const ta = document.getElementById('v54-note-txt');
    document.getElementById('btn-v54-use-auto').onclick = () => { ta.value = evalInfo.suggestion; };
    document.querySelectorAll('[data-qnote]').forEach((b) => { b.onclick = () => { ta.value = b.dataset.qnote; }; });

    document.getElementById('btn-v54-save-note').onclick = async () => {
      const txt = ta.value.trim();
      const btn = document.getElementById('btn-v54-save-note');
      btn.disabled = true; btn.innerHTML = `<span class="spinner-sm"></span> Đang lưu...`;
      try {
        await NP.rpc('rpc_teacher_save_student_note', {
          p_token: NP.state.session.token,
          p_class_code: clsCode,
          p_student_vnedu: student.vnedu_code || student.id,
          p_subject: subject,
          p_note: txt,
          p_rank_label: evalInfo.rank
        });
        if (!GB.data.notes) GB.data.notes = [];
        const idx = GB.data.notes.findIndex((n) => n.student_vnedu === (student.vnedu_code || student.id));
        const rec = { student_vnedu: student.vnedu_code || student.id, subject, rank_label: evalInfo.rank, note_text: txt, updated_at: new Date().toISOString() };
        if (idx >= 0) GB.data.notes[idx] = rec; else GB.data.notes.push(rec);
        NP.closeModal();
        NP.toast(`Đã lưu nhận xét cho ${student.full_name}!`, 'success');
        renderGradebookView(GB.container);
      } catch (err) {
        NP.toast(err.message || 'Lỗi lưu nhận xét.', 'error');
        btn.disabled = false; btn.innerHTML = `${NP.icon('save', 'ico-sm')} Lưu &amp; Gửi học sinh`;
      }
    };
  }

  async function exportGradebookExcel(data, rowsComputed, visibleAssessments) {
    if (typeof window.XLSX === 'undefined') return NP.toast('Thư viện Excel đang tải, vui lòng thử lại sau 2 giây.', 'warn');
    const clsCode = data.class_info?.code || 'Lop';
    const sheetRows = rowsComputed.map((rw) => {
      const obj = {
        'STT': rw.student.order_index,
        'Mã vnEdu': rw.student.vnedu_code || '',
        'SBD': rw.student.exam_sbd || '',
        'Họ và tên': rw.student.full_name
      };
      visibleAssessments.forEach((a, idx) => {
        const key = `${idx + 1}. ${a.title.slice(0, 22)} (/${fmtVn(a.max_score)})`;
        const c = a.cells?.[rw.stuKey];
        obj[key] = c ? Number(c.score) : '';
      });
      obj['ĐTB quy đổi (/10)'] = rw.ev.avg10 !== null ? rw.ev.avg10 : '';
      obj['Xếp loại (TT 22)'] = rw.ev.rank;
      obj['Nhận xét tâm lý'] = rw.noteText;
      return obj;
    });
    const wb = window.XLSX.utils.book_new();
    const ws = window.XLSX.utils.json_to_sheet(sheetRows);
    ws['!cols'] = [
      { wch: 6 }, { wch: 15 }, { wch: 12 }, { wch: 24 },
      ...visibleAssessments.map(() => ({ wch: 15 })),
      { wch: 16 }, { wch: 14 }, { wch: 48 }
    ];
    window.XLSX.utils.book_append_sheet(wb, ws, `SoDiem_${clsCode}`.slice(0, 31));
    window.XLSX.writeFile(wb, `SoDiem_TienBo_${clsCode}.xlsx`);
    NP.toast(`Đã xuất Excel Sổ điểm dòng thời gian lớp ${clsCode}!`, 'success');
  }

  async function loadGradebook(classId) {
    GB.loading = true;
    try {
      GB.data = await NP.rpc('rpc_teacher_get_class_gradebook', {
        p_token: NP.state.session.token,
        p_class_id: classId
      }, 15000);
    } finally {
      GB.loading = false;
    }
  }

  async function render(container, preferredClassId = '') {
    GB.container = container;
    const classes = NP.state?.classes || [];
    if (!classes.length) {
      container.innerHTML = `<div class="card"><div class="empty-state">
        <div class="empty-ico">${NP.icon('users', 'ico-lg')}</div>
        <h3>Chưa có lớp học nào được đồng bộ</h3>
        <p>Thầy/cô hãy bấm <strong>Đồng bộ lớp dạy</strong> từ Danh bạ trường để xem Sổ điểm dòng thời gian.</p>
        <button type="button" class="btn btn-primary btn-sm" id="btn-gb-sync-now">${NP.icon('cloudCheck', 'ico-sm')} Đồng bộ lớp dạy ngay</button>
      </div></div>`;
      const bs = document.getElementById('btn-gb-sync-now');
      if (bs && NP.Roster?.openSchoolRosterModal) bs.onclick = () => NP.Roster.openSchoolRosterModal(async () => { NP.renderTeacherShell(); });
      return;
    }

    if (preferredClassId && preferredClassId !== 'all' && classes.some((c) => c.id === preferredClassId)) {
      GB.classId = preferredClassId;
    } else if (!GB.classId || !classes.some((c) => c.id === GB.classId)) {
      const stCls = NP.state.selectedClassId;
      GB.classId = (stCls && stCls !== 'all' && classes.some((c) => c.id === stCls)) ? stCls : classes[0].id;
    }

    container.innerHTML = `<div class="card"><div class="empty-state"><div class="spinner-ring" style="margin:0 auto 10px;"></div><p style="font-size:13px; color:var(--text-sub);">Đang tổng hợp Sổ điểm dòng thời gian (Online + OMR)...</p></div></div>`;
    try {
      await loadGradebook(GB.classId);
      renderGradebookView(container);
    } catch (err) {
      container.innerHTML = `<div class="card"><div class="empty-state">
        <div class="empty-ico">${NP.icon('alert', 'ico-lg')}</div>
        <h3>Chưa nạp được Sổ điểm dòng thời gian</h3>
        <p style="max-width:460px; margin:6px auto 12px;">${NP.esc(err.message || 'Vui lòng chạy tệp V54_SQL_SoDiem_CongHocSinh.sql trên Supabase để kích hoạt Sổ điểm V5.4.')}</p>
        <button type="button" class="btn btn-soft btn-sm" id="btn-gb-retry">${NP.icon('refresh', 'ico-sm')} Thử lại</button>
      </div></div>`;
      const br = document.getElementById('btn-gb-retry');
      if (br) br.onclick = () => render(container, GB.classId);
    }
  }

  function renderGradebookView(container) {
    const data = GB.data;
    if (!data || !container) return;
    const classes = NP.state?.classes || [];
    const clsCode = data.class_info?.code || '';
    const subject = data.teacher_subject || 'Vật lí';
    const allAssessments = data.assessments || [];
    const visibleAssessments = GB.kindFilter === 'omr'
      ? allAssessments.filter((a) => a.kind === 'omr')
      : GB.kindFilter === 'online'
        ? allAssessments.filter((a) => a.kind === 'online')
        : allAssessments;

    const noteMap = new Map();
    (data.notes || []).forEach((n) => { if (n.student_vnedu) noteMap.set(n.student_vnedu, n); });

    const q = NP.removeAccents((GB.search || '').trim());
    const allRows = (data.students || []).map((st) => {
      const stuKey = st.vnedu_code || st.id;
      const series10 = [];
      const cellsList = visibleAssessments.map((a) => {
        const c = a.cells?.[stuKey] || null;
        if (c && c.score !== null && c.score !== undefined && !isNaN(Number(c.score))) {
          series10.push(norm10(c.score, c.max_score));
        }
        return c;
      });
      const ev = evaluateStudentPsychology(series10);
      const savedNote = noteMap.get(stuKey) || null;
      const noteText = (savedNote && savedNote.note_text) ? savedNote.note_text : ev.suggestion;
      return { student: st, stuKey, series10, cellsList, ev, savedNote, noteText };
    });

    let rows = allRows;
    if (GB.kindFilter === 'care') rows = rows.filter((r) => r.ev.careFlag);
    if (q) rows = rows.filter((r) => NP.removeAccents(`${r.student.full_name} ${r.student.vnedu_code} ${r.student.exam_sbd}`).includes(q));

    const gradedStudents = allRows.filter((r) => r.ev.avg10 !== null);
    const classAvg10 = gradedStudents.length ? r2(gradedStudents.reduce((a, b) => a + b.ev.avg10, 0) / gradedStudents.length) : null;
    const improvingCnt = allRows.filter((r) => r.ev.delta10 !== null && r.ev.delta10 >= 0.4).length;
    const careCnt = allRows.filter((r) => r.ev.careFlag).length;

    container.innerHTML = `
      <div class="v54-gb-wrap">
        <div class="v54-gb-bar">
          <div class="v54-gb-bar-left">
            <select id="gb-cls-sel" class="form-control" style="width:auto; min-width:136px; font-weight:800;">
              ${classes.map((c) => `<option value="${c.id}" ${c.id === GB.classId ? 'selected' : ''}>Lớp ${NP.esc(c.code)} (${c.active_count} HS)</option>`).join('')}
            </select>
            <select id="gb-kind-sel" class="form-control" style="width:auto; min-width:130px;">
              <option value="all" ${GB.kindFilter === 'all' ? 'selected' : ''}>Tất cả (${allAssessments.length} đợt)</option>
              <option value="omr" ${GB.kindFilter === 'omr' ? 'selected' : ''}>Chỉ Chấm OMR</option>
              <option value="online" ${GB.kindFilter === 'online' ? 'selected' : ''}>Chỉ Kiểm tra Online</option>
              <option value="care" ${GB.kindFilter === 'care' ? 'selected' : ''}>Cần quan tâm (${careCnt})</option>
            </select>
            <div class="input-with-icon" style="flex:1; min-width:165px;">
              <span class="left-ico">${NP.icon('search', 'ico-sm')}</span>
              <input id="gb-search" class="form-control has-left" value="${NP.esc(GB.search)}" placeholder="Tìm học sinh, SBD..." />
            </div>
          </div>
          <div class="v54-gb-bar-right">
            <button type="button" class="btn btn-soft btn-sm" id="btn-gb-auto-notes" ${allRows.length ? '' : 'disabled'} title="Lưu &amp; gửi nhận xét tâm lý TT 22 cho cả lớp sang Cổng học sinh">${NP.icon('check', 'ico-sm')} Gửi nhận xét cả lớp</button>
            <button type="button" class="btn btn-outline btn-sm" id="btn-gb-excel" ${allRows.length ? '' : 'disabled'}>${NP.icon('download', 'ico-sm')} Excel</button>
            <button type="button" class="btn btn-outline btn-sm" id="btn-gb-refresh" title="Làm mới">${NP.icon('refresh', 'ico-sm')}</button>
          </div>
        </div>

        <div class="v53-inline-stats v54-gb-stats">
          <div class="v53-is-card">
            <div class="v53-is-top"><span class="v53-is-ico teal">${NP.icon('users', 'ico-sm')}</span><strong class="v53-is-num">${allRows.length}</strong></div>
            <div class="v53-is-lbl">Sĩ số lớp ${NP.esc(clsCode)}</div>
          </div>
          <div class="v53-is-card">
            <div class="v53-is-top"><span class="v53-is-ico success">${NP.icon('chart', 'ico-sm')}</span><strong class="v53-is-num">${classAvg10 !== null ? fmtVn(classAvg10) : '—'}</strong></div>
            <div class="v53-is-lbl">ĐTB lớp (/10 • ${visibleAssessments.length} đợt)</div>
          </div>
          <div class="v53-is-card">
            <div class="v53-is-top"><span class="v53-is-ico warm">${NP.icon('alert', 'ico-sm')}</span><strong class="v53-is-num">${careCnt}</strong></div>
            <div class="v53-is-lbl">Cần hỏi thăm • ${improvingCnt} tiến bộ</div>
          </div>
        </div>

        ${!visibleAssessments.length ? `
          <div class="card"><div class="empty-state">
            <div class="empty-ico">${NP.icon('chart', 'ico-lg')}</div>
            <h3>Lớp ${NP.esc(clsCode)} chưa có điểm đợt kiểm tra nào</h3>
            <p>Khi thầy/cô chấm phiếu OMR hoặc cho lớp làm bài Kiểm tra trực tuyến, điểm sẽ tự động đổ về Sổ điểm dòng thời gian này.</p>
          </div></div>
        ` : `
          <div class="card">
            <div class="v54-gb-scroll">
              <table class="v54-gb-table">
                <thead>
                  <tr>
                    <th class="v54-sticky-col">Học sinh (${rows.length})</th>
                    ${visibleAssessments.map((a) => `
                      <th class="v54-ass-th">
                        <div class="v54-th-top">
                          <span class="v54-kind-pill ${a.kind === 'omr' ? 'is-omr' : 'is-on'}">${a.kind === 'omr' ? 'OMR' : 'Online'}</span>
                          <span class="v54-th-dt">${fmtShortDate(a.date_at)}</span>
                        </div>
                        <div class="v54-th-title" title="${NP.esc(a.title)}">${NP.esc(a.title)}</div>
                        <div class="v54-th-sub">Thang /${fmtVn(a.max_score)} • ${a.graded_count} bài</div>
                      </th>
                    `).join('')}
                    <th style="min-width:86px; text-align:center;">Xu hướng</th>
                    <th style="min-width:255px;">Đánh giá TT 22 &amp; Nhận xét tâm lý</th>
                  </tr>
                </thead>
                <tbody>
                  ${rows.map((rw) => {
                    let prevN10 = null;
                    const rankCls = rw.ev.rankKey === 'tot' ? 'badge-success' : rw.ev.rankKey === 'kha' ? 'badge-teal' : rw.ev.rankKey === 'dat' ? 'badge-warm' : rw.ev.rankKey === 'yeu' ? 'badge-danger' : 'badge-gray';
                    return `<tr class="${rw.ev.careFlag ? 'is-care' : ''}">
                      <td class="v54-sticky-col">
                        <div class="v54-stu-name">
                          <span class="v54-stt">${rw.student.order_index}.</span>
                          <strong>${NP.esc(rw.student.full_name)}</strong>
                          ${rw.ev.careFlag ? `<span class="v54-care-dot" title="Cần hỏi thăm: ${NP.esc(rw.ev.careReason)}">⚑</span>` : ''}
                        </div>
                        <div class="v54-stu-sub">${rw.student.exam_sbd ? `SBD: ${NP.esc(rw.student.exam_sbd)}` : `vnEdu: ${NP.esc(rw.student.vnedu_code)}`}</div>
                      </td>
                      ${visibleAssessments.map((a, aIdx) => {
                        const c = rw.cellsList[aIdx];
                        if (!c) return `<td class="v54-sc-td is-empty">—</td>`;
                        const curN10 = norm10(c.score, c.max_score);
                        const diff = prevN10 !== null ? r2(curN10 - prevN10) : null;
                        prevN10 = curN10;
                        const deltaHtml = diff !== null && Math.abs(diff) >= 0.05
                          ? `<span class="v54-delta ${diff > 0 ? 'up' : 'dn'}">${diff > 0 ? '▲+' : '▼'}${fmtVn(diff)}</span>`
                          : '';
                        const scCls = curN10 >= 8 ? 'is-tot' : curN10 >= 6.5 ? 'is-kha' : curN10 >= 5 ? 'is-dat' : 'is-yeu';
                        return `<td class="v54-sc-td">
                          <button type="button" class="v54-sc-btn ${scCls}" data-gb-stu="${NP.esc(rw.stuKey)}" data-gb-ass="${aIdx}" title="Chạm xem chi tiết bài làm">
                            <span class="v54-sc-val">${fmtVn(c.score)}</span>
                            ${deltaHtml}
                            ${c.image_url ? `<span class="v54-img-dot" title="Có ảnh phiếu thật (7 ngày)">●</span>` : ''}
                          </button>
                        </td>`;
                      }).join('')}
                      <td style="text-align:center;">
                        <div style="display:flex; flex-direction:column; align-items:center; gap:2px;">
                          ${buildSparklineSvg(rw.series10)}
                          <span style="font-size:11px; font-weight:800; color:var(--text-sub);">${rw.ev.avg10 !== null ? `TB ${fmtVn(rw.ev.avg10)}` : ''}</span>
                        </div>
                      </td>
                      <td>
                        <div class="v54-note-cell">
                          <div style="display:flex; align-items:center; justify-content:space-between; gap:6px; margin-bottom:3px;">
                            <span class="badge ${rankCls}" style="font-size:10.5px; padding:1px 7px;">${NP.esc(rw.ev.rank)}</span>
                            <button type="button" class="v54-note-edit" data-edit-note="${NP.esc(rw.stuKey)}" title="Sửa &amp; gửi lời nhắn cho học sinh">${NP.icon('edit', 'ico-sm')} ${rw.savedNote ? 'Đã gửi' : 'Sửa'}</button>
                          </div>
                          <div class="v54-note-txt">${NP.esc(rw.noteText)}</div>
                        </div>
                      </td>
                    </tr>`;
                  }).join('')}
                </tbody>
              </table>
            </div>
            <div style="padding:8px 12px; font-size:11.8px; color:var(--text-muted); border-top:1px solid var(--border); display:flex; justify-content:space-between; flex-wrap:wrap; gap:6px;">
              <span>Chạm vào bất kỳ <strong>ô điểm</strong> nào để mở ảnh phiếu thật (7 ngày) &amp; chi tiết từng câu.</span>
              <span>Chấm xanh <strong>●</strong> = Còn ảnh phiếu thật trên đám mây • Cờ <strong>⚑</strong> = Chỉ giáo viên thấy.</span>
            </div>
          </div>
        `}
      </div>`;

    document.getElementById('gb-cls-sel').onchange = (e) => {
      GB.classId = e.target.value;
      NP.state.selectedClassId = GB.classId;
      render(container, GB.classId);
    };
    document.getElementById('gb-kind-sel').onchange = (e) => { GB.kindFilter = e.target.value; renderGradebookView(container); };
    document.getElementById('gb-search').oninput = (e) => { GB.search = e.target.value; renderGradebookView(container); };
    document.getElementById('btn-gb-refresh').onclick = () => render(container, GB.classId);
    document.getElementById('btn-gb-excel').onclick = () => exportGradebookExcel(data, allRows, visibleAssessments);

    document.getElementById('btn-gb-auto-notes').onclick = async () => {
      const targets = allRows.filter((r) => r.ev.avg10 !== null && !r.savedNote);
      const listToSave = targets.length ? targets : allRows.filter((r) => r.ev.avg10 !== null);
      if (!listToSave.length) return NP.toast('Chưa có học sinh nào có điểm để tạo nhận xét.', 'warn');
      if (!confirm(`Lưu nhận xét tâm lý TT 22 cho ${listToSave.length} học sinh lớp ${clsCode} để hiển thị trên Cổng Học sinh?`)) return;
      const btn = document.getElementById('btn-gb-auto-notes');
      btn.disabled = true; btn.innerHTML = `<span class="spinner-sm"></span> Đang gửi 0/${listToSave.length}...`;
      let done = 0;
      try {
        for (let i = 0; i < listToSave.length; i += 4) {
          const part = listToSave.slice(i, i + 4);
          await Promise.all(part.map((rw) =>
            NP.rpc('rpc_teacher_save_student_note', {
              p_token: NP.state.session.token,
              p_class_code: clsCode,
              p_student_vnedu: rw.stuKey,
              p_subject: subject,
              p_note: rw.noteText,
              p_rank_label: rw.ev.rank
            }, 9000).then(() => { done++; }).catch(() => {})
          ));
          btn.innerHTML = `<span class="spinner-sm"></span> Đang gửi ${done}/${listToSave.length}...`;
        }
        NP.toast(`Đã lưu & gửi nhận xét tâm lý cho ${done} học sinh lớp ${clsCode}!`, 'success');
        await loadGradebook(GB.classId);
        renderGradebookView(container);
      } catch (err) {
        NP.toast(err.message || 'Lỗi lưu nhận xét hàng loạt.', 'error');
        btn.disabled = false;
      }
    };

    container.querySelectorAll('[data-gb-stu]').forEach((btn) => {
      btn.onclick = () => {
        const stuKey = btn.dataset.gbStu, aIdx = Number(btn.dataset.gbAss);
        const rw = allRows.find((x) => x.stuKey === stuKey);
        const ass = visibleAssessments[aIdx];
        if (!rw || !ass) return;
        const cell = ass.cells?.[stuKey];
        if (!cell) return;
        if (ass.kind === 'omr') openOmrCellModal(rw.student, ass, cell);
        else openOnlineCellModal(rw.student, ass, cell);
      };
    });

    container.querySelectorAll('[data-edit-note]').forEach((btn) => {
      btn.onclick = () => {
        const rw = allRows.find((x) => x.stuKey === btn.dataset.editNote);
        if (rw) openEditNoteModal(rw.student, rw.ev, rw.savedNote, clsCode, subject);
      };
    });
  }

  NP.Modules.gradebook = {
    version: 'V5.5',
    render,
    evaluateStudentPsychology,
    buildOmrDigitalTableHtml
  };
})();
