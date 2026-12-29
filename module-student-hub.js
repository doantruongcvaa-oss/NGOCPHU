// =====================================================================
// NGỌC PHÚ PHYSICS — V5.4 Pro: module-student-hub.js
// Cổng Hồ sơ Học tập Cá nhân cho 1.045 Học sinh (Đa môn, Mobile-First):
// - Tự động gom toàn bộ điểm Online + OMR của CHÍNH học sinh đó trên mọi môn
// - Biểu đồ Đường Tiến bộ Cá nhân (SVG) so sánh nhẹ nhàng với TB lớp (0 xếp hạng chót)
// - Khung Lời nhắn & Động viên Tâm lý từ Thầy/Cô (Thông tư 22)
// - Dòng thời gian Đợt kiểm tra (đổi linh hoạt Thẻ Mobile / Bảng PC)
// - Xem chi tiết bài làm 3 tầng dự phòng: Ảnh thật 7 ngày -> Drive V5.5 -> Dữ liệu số vĩnh viễn
// =====================================================================

(function () {
  const NP = window.NP;
  if (!NP) return;

  const SH = {
    data: null,
    subject: 'all',
    viewMode: window.innerWidth >= 760 ? 'table' : 'cards',
    container: null
  };

  function r2(n) { return Math.round((Number(n) || 0) * 100) / 100; }
  function fmtVn(n) { return String(r2(n)).replace('.', ','); }
  function norm10(sc, mx) { return r2((Number(sc) / Math.max(1, Number(mx) || 10)) * 10); }
  function fmtDate(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
  }

  function buildStudentAutoEncouragement(scoredItems) {
    if (!scoredItems.length) {
      return 'Khi thầy/cô chấm phiếu trắc nghiệm hoặc em nộp bài trực tuyến, điểm số và biểu đồ tiến bộ sẽ tự động cập nhật tại đây nhé!';
    }
    const vals10 = scoredItems.map((x) => norm10(x.score, x.max_score));
    if (NP.Modules?.gradebook?.evaluateStudentPsychology) {
      return NP.Modules.gradebook.evaluateStudentPsychology(vals10).suggestion;
    }
    const avg = vals10.reduce((a, b) => a + b, 0) / vals10.length;
    if (avg >= 8) return 'Phong độ của em rất ấn tượng! Hãy giữ vững sự cẩn thận và thử sức thêm các câu vận dụng cao nhé.';
    if (avg >= 6.5) return 'Em đang nắm khá vững kiến thức. Rà kỹ những câu sai trong từng phiếu để bứt phá lên mức Tốt nhé!';
    return 'Mỗi bài kiểm tra là một cơ hội để nhìn rõ phần cần bổ sung. Em xem lại chi tiết bài làm và trao đổi thêm với thầy/cô nhé!';
  }

  function buildProgressLineChartSvg(scoredItems) {
    if (!scoredItems.length) {
      return `<div style="text-align:center; padding:18px; color:var(--text-muted); font-size:13px;">Chưa có dữ liệu điểm để vẽ biểu đồ tiến bộ.</div>`;
    }
    const W = 540, H = 200, pL = 34, pR = 18, pT = 24, pB = 34;
    const plotW = W - pL - pR, plotH = H - pT - pB, baseY = pT + plotH;
    const n = scoredItems.length;
    const xAt = (i) => n === 1 ? (pL + plotW / 2) : (pL + (i / (n - 1)) * plotW);
    const yAt = (v10) => baseY - (Math.max(0, Math.min(10, v10)) / 10) * plotH;

    let grid = '';
    [0, 2.5, 5, 7.5, 10].forEach((val) => {
      const y = yAt(val).toFixed(1);
      grid += `<line x1="${pL}" y1="${y}" x2="${W - pR}" y2="${y}" stroke="${val === 5 ? '#CBD5E1' : '#E2E8F0'}" stroke-dasharray="${val === 5 ? '4,3' : ''}" stroke-width="1"/>` +
        `<text x="${pL - 6}" y="${(Number(y) + 4).toFixed(1)}" text-anchor="end" font-size="10" font-weight="600" fill="#64748B">${fmtVn(val)}</text>`;
    });

    const myPts = scoredItems.map((it, i) => ({ x: xAt(i), y: yAt(norm10(it.score, it.max_score)), v10: norm10(it.score, it.max_score), it }));
    const avgPts = scoredItems
      .map((it, i) => (it.class_avg !== null && it.class_avg !== undefined && !isNaN(Number(it.class_avg)))
        ? { x: xAt(i), y: yAt(norm10(it.class_avg, it.max_score)), v10: norm10(it.class_avg, it.max_score) }
        : null)
      .filter(Boolean);

    let areaPath = '', myLine = '';
    if (myPts.length >= 2) {
      const lineStr = myPts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
      myLine = `<polyline fill="none" stroke="#07A4B5" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" points="${lineStr}"/>`;
      areaPath = `<polygon fill="rgba(7,164,181,0.12)" points="${myPts[0].x.toFixed(1)},${baseY.toFixed(1)} ${lineStr} ${myPts[myPts.length - 1].x.toFixed(1)},${baseY.toFixed(1)}"/>`;
    }

    let avgLine = '';
    if (avgPts.length >= 2) {
      avgLine = `<polyline fill="none" stroke="#94A3B8" stroke-width="2" stroke-dasharray="5,4" stroke-linecap="round" points="${avgPts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}"/>`;
    } else if (avgPts.length === 1) {
      avgLine = `<circle cx="${avgPts[0].x.toFixed(1)}" cy="${avgPts[0].y.toFixed(1)}" r="4" fill="#94A3B8"/>`;
    }

    let dots = '';
    myPts.forEach((p, idx) => {
      const shortLbl = (p.it.title || `Đợt ${idx + 1}`).slice(0, 11);
      dots += `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="5" fill="#FFFFFF" stroke="#07A4B5" stroke-width="3"/>` +
        `<text x="${p.x.toFixed(1)}" y="${Math.max(13, p.y - 9).toFixed(1)}" text-anchor="middle" font-size="11" font-weight="800" fill="#0F4C5C">${fmtVn(p.v10)}</text>` +
        `<text x="${p.x.toFixed(1)}" y="${H - 10}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#475569">${NP.esc(shortLbl)}</text>`;
    });

    return `
      <svg viewBox="0 0 ${W} ${H}" style="width:100%; height:auto; display:block;">
        ${grid}${areaPath}${avgLine}${myLine}${dots}
      </svg>
      <div style="display:flex; justify-content:center; gap:16px; flex-wrap:wrap; margin-top:4px; font-size:11.5px; color:var(--text-sub);">
        <span style="display:inline-flex; align-items:center; gap:5px;"><span style="width:16px; height:3px; background:#07A4B5; border-radius:2px; display:inline-block;"></span>Điểm của em (quy đổi /10)</span>
        <span style="display:inline-flex; align-items:center; gap:5px;"><span style="width:16px; border-top:2px dashed #94A3B8; display:inline-block;"></span>Trung bình lớp</span>
      </div>`;
  }

  async function openStudentOmrDetailModal(item) {
    NP.openModal({
      title: `Đang mở bài làm — ${item.title}`,
      icon: 'eye',
      size: 'xl',
      bodyHtml: `<div style="text-align:center; padding:28px;"><div class="spinner-ring" style="margin:0 auto 10px;"></div><p style="font-size:13px; color:var(--text-sub);">Đang tải chi tiết phiếu bài làm của em...</p></div>`
    });
    try {
      const det = await NP.rpc('rpc_student_get_omr_detail', {
        p_token: NP.state.session.token,
        p_result_id: item.result_id
      }, 12000);

      const digHtml = NP.Modules?.gradebook?.buildOmrDigitalTableHtml
        ? NP.Modules.gradebook.buildOmrDigitalTableHtml(det.answers_json, det.answer_key, det.structure_config)
        : `<div style="font-size:13px;">Phần I: ${fmtVn(det.score_p1)}đ • Phần II: ${fmtVn(det.score_p2)}đ • Phần III: ${fmtVn(det.score_p3)}đ</div>`;

      NP.openModal({
        title: `${det.title} • Môn ${det.subject}`,
        icon: 'eye',
        size: 'xl',
        bodyHtml: `
          <div class="v54-detail-top">
            <div class="v54-dt-score">${fmtVn(det.total_score)}<span>/${fmtVn(det.max_score)}</span></div>
            <div class="v54-dt-meta">
              <div><strong>${NP.esc(det.title)}</strong> • GV: ${NP.esc(det.teacher_name)}</div>
              <div style="margin-top:4px; display:flex; gap:6px; flex-wrap:wrap;">
                <span class="badge badge-teal">Mã đề: ${NP.esc(det.exam_code || '—')}</span>
                <span class="badge badge-gray">Phần I: ${fmtVn(det.score_p1)}đ</span>
                <span class="badge badge-gray">Phần II: ${fmtVn(det.score_p2)}đ</span>
                <span class="badge badge-gray">Phần III: ${fmtVn(det.score_p3)}đ</span>
                ${Number(det.score_p4 || 0) > 0 ? `<span class="badge badge-warm">Tự luận: ${fmtVn(det.score_p4)}đ</span>` : ''}
              </div>
            </div>
          </div>
          <div class="v54-detail-split">
            <div class="v54-detail-img-col" id="v55-stu-img-slot">
              ${det.image_url ? `
                <img src="${det.image_url}" alt="Phiếu bài làm của em" style="width:100%; border-radius:11px; border:1px solid var(--border); display:block;" />
                <div style="margin-top:7px; display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; font-size:12px; color:var(--text-sub);">
                  <span>Ảnh phiếu gốc lưu đám mây <strong>7 ngày</strong> — em nên tải về máy lưu lại.</span>
                  <a class="btn btn-soft btn-sm" href="${det.image_url}" download="BaiLam_${NP.esc(det.exam_code || 'OMR')}.jpg" style="padding:4px 10px; font-size:12px;">${NP.icon('download', 'ico-sm')} Tải ảnh phiếu</a>
                </div>
              ` : (det.drive_file_id ? `
                <div style="text-align:center; padding:26px; border:1px dashed var(--border-strong); border-radius:11px;">
                  <div class="spinner-ring" style="margin:0 auto 10px;"></div>
                  <div style="font-size:12.5px; color:var(--text-sub);">Đang xác thực quyền riêng tư &amp; tải phiếu bài làm từ kho lưu trữ vĩnh viễn của Thầy/Cô...</div>
                </div>
              ` : `
                <div class="info-banner teal" style="margin:0;">
                  ${NP.icon('info', 'ico-sm')}
                  <div><strong>Ảnh chụp phiếu đã quá hạn 7 ngày trên đám mây</strong> (hoặc thầy/cô đã dọn cho nhẹ dữ liệu). Bảng đối chiếu chi tiết từng câu đúng/sai ở bên cạnh vẫn được lưu <strong>vĩnh viễn</strong> cho em xem lại bất cứ lúc nào.</div>
                </div>
              `)}
            </div>
            <div class="v54-detail-dig-col">${digHtml}</div>
          </div>`,
        footerHtml: `<button type="button" class="btn btn-outline btn-sm" onclick="window.NP.closeModal()">Đóng</button>`
      });

      if (!det.image_url && det.drive_file_id && NP.DriveVault?.loadProtectedImage) {
        const slot = document.getElementById('v55-stu-img-slot');
        const res = await NP.DriveVault.loadProtectedImage(det.id);
        if (!slot) return;
        if (res.ok && res.dataUrl) {
          slot.innerHTML = `
            <img src="${res.dataUrl}" alt="Phiếu bài làm của em" style="width:100%; border-radius:11px; border:1px solid var(--border); display:block;" />
            <div style="margin-top:7px; display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; font-size:12px; color:#15803D; font-weight:700;">
              <span>✓ Phiếu lưu trữ vĩnh viễn trên kho bảo mật của Thầy/Cô (chỉ mình em xem được)</span>
              <a class="btn btn-soft btn-sm" href="${res.dataUrl}" download="BaiLam_${NP.esc(det.exam_code || 'OMR')}.jpg" style="padding:4px 10px; font-size:12px;">${NP.icon('download', 'ico-sm')} Tải ảnh phiếu</a>
            </div>`;
        } else {
          slot.innerHTML = `<div class="info-banner warm" style="margin:0;">${NP.icon('alert', 'ico-sm')}<div>Chưa tải được ảnh từ kho lưu trữ: ${NP.esc(res.error || 'Thử lại sau')}. Em vẫn xem được đầy đủ từng câu đúng/sai ở bảng bên cạnh nhé.</div></div>`;
        }
      }
    } catch (err) {
      NP.closeModal();
      NP.toast(err.message || 'Không tải được chi tiết bài làm.', 'error');
    }
  }

  function openStudentOnlineDetail(item) {
    if (item.can_view_detail && NP.Modules?.takeExam?.openAttemptReview && item.attempt_id) {
      NP.Modules.takeExam.openAttemptReview(item.attempt_id, item.short_code || '');
      return;
    }
    NP.openModal({
      title: `${item.title} • Môn ${item.subject}`,
      icon: 'fileText',
      size: 'sm',
      bodyHtml: `
        <div class="v54-detail-top">
          <div class="v54-dt-score">${item.can_view_score && item.score !== null ? fmtVn(item.score) : '—'}<span>/${fmtVn(item.max_score)}</span></div>
          <div class="v54-dt-meta">
            <div><strong>${NP.esc(item.title)}</strong></div>
            <div style="font-size:12px; color:var(--text-sub); margin-top:2px;">GV: ${NP.esc(item.teacher_name)} • Ngày ${fmtDate(item.date_at)}</div>
          </div>
        </div>
        <div class="info-banner warm" style="margin-top:8px; font-size:12.5px;">
          ${NP.icon('clock', 'ico-sm')}
          <div>${item.can_view_score ? 'Giáo viên chưa mở chế độ xem đáp án chi tiết cho kỳ kiểm tra trực tuyến này.' : 'Điểm số và đáp án sẽ tự động hiển thị ngay khi giáo viên mở công bố.'}</div>
        </div>
        ${item.teacher_comment ? `<div class="info-banner teal" style="margin-top:8px;"><strong>Lời nhắn của Thầy/Cô:</strong> ${NP.esc(item.teacher_comment)}</div>` : ''}`,
      footerHtml: `<button type="button" class="btn btn-outline btn-sm" onclick="window.NP.closeModal()">Đóng</button>`
    });
  }

  async function render(container) {
    SH.container = container;
    container.innerHTML = `<div class="card"><div class="empty-state"><div class="spinner-ring" style="margin:0 auto 10px;"></div><p style="font-size:13px; color:var(--text-sub);">Đang tổng hợp bảng điểm &amp; biểu đồ tiến bộ của em...</p></div></div>`;
    try {
      SH.data = await NP.rpc('rpc_student_get_progress_hub', {
        p_token: NP.state.session.token
      }, 14000);
      renderView(container);
    } catch (err) {
      container.innerHTML = `<div class="card"><div class="empty-state">
        <div class="empty-ico">${NP.icon('alert', 'ico-lg')}</div>
        <h3>Chưa tải được hồ sơ điểm số</h3>
        <p style="max-width:440px; margin:6px auto 12px;">${NP.esc(err.message || 'Hệ thống đang nâng cấp dữ liệu học sinh V5.4.')}</p>
        <button type="button" class="btn btn-soft btn-sm" id="btn-sh-retry">${NP.icon('refresh', 'ico-sm')} Tải lại</button>
      </div></div>`;
      const br = document.getElementById('btn-sh-retry');
      if (br) br.onclick = () => render(container);
    }
  }

  function renderView(container) {
    const data = SH.data;
    if (!data || !container) return;
    const allItems = data.items || [];
    const notes = data.notes || [];
    const subjects = [...new Set(allItems.map((x) => x.subject).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'vi'));
    if (SH.subject !== 'all' && !subjects.includes(SH.subject)) SH.subject = 'all';

    const items = SH.subject === 'all' ? allItems : allItems.filter((x) => x.subject === SH.subject);
    const scoredItems = items.filter((x) => x.can_view_score && x.score !== null && !isNaN(Number(x.score)));
    const vals10 = scoredItems.map((x) => norm10(x.score, x.max_score));
    const avg10 = vals10.length ? r2(vals10.reduce((a, b) => a + b, 0) / vals10.length) : null;
    const lastDelta = vals10.length >= 2 ? r2(vals10[vals10.length - 1] - vals10[vals10.length - 2]) : null;
    const trendTxt = lastDelta === null ? 'Ổn định' : (lastDelta >= 0.4 ? `▲ +${fmtVn(lastDelta)}đ` : (lastDelta <= -0.4 ? `▼ ${fmtVn(lastDelta)}đ` : 'Ổn định'));

    const matchedNote = SH.subject === 'all'
      ? notes[0]
      : (notes.find((n) => n.subject === SH.subject) || notes[0]);
    const coachText = matchedNote ? matchedNote.note_text : buildStudentAutoEncouragement(scoredItems);
    const coachAuthor = matchedNote ? `${matchedNote.teacher_name} • Môn ${matchedNote.subject}` : 'Gợi ý đồng hành học tập';

    let prev10 = null;
    const enriched = items.map((it) => {
      let delta = null;
      if (it.can_view_score && it.score !== null && !isNaN(Number(it.score))) {
        const c10 = norm10(it.score, it.max_score);
        if (prev10 !== null) delta = r2(c10 - prev10);
        prev10 = c10;
      }
      return Object.assign({}, it, { _delta10: delta });
    });
    const displayList = [...enriched].reverse();

    container.innerHTML = `
      <div class="v54-sh-wrap">
        <div class="v54-sub-pills">
          <button type="button" class="v54-sub-pill ${SH.subject === 'all' ? 'active' : ''}" data-sh-sub="all">Tất cả môn (${allItems.length})</button>
          ${subjects.map((sb) => `<button type="button" class="v54-sub-pill ${SH.subject === sb ? 'active' : ''}" data-sh-sub="${NP.esc(sb)}">${NP.esc(sb)} (${allItems.filter((x) => x.subject === sb).length})</button>`).join('')}
        </div>

        <div class="v53-inline-stats">
          <div class="v53-is-card">
            <div class="v53-is-top"><span class="v53-is-ico teal">${NP.icon('fileText', 'ico-sm')}</span><strong class="v53-is-num">${items.length}</strong></div>
            <div class="v53-is-lbl">Bài kiểm tra đã có</div>
          </div>
          <div class="v53-is-card">
            <div class="v53-is-top"><span class="v53-is-ico success">${NP.icon('chart', 'ico-sm')}</span><strong class="v53-is-num">${avg10 !== null ? fmtVn(avg10) : '—'}</strong></div>
            <div class="v53-is-lbl">Điểm TB quy đổi (/10)</div>
          </div>
          <div class="v53-is-card">
            <div class="v53-is-top"><span class="v53-is-ico warm">${NP.icon('check', 'ico-sm')}</span><strong class="v53-is-num" style="font-size:17px;">${NP.esc(trendTxt)}</strong></div>
            <div class="v53-is-lbl">Xu hướng gần nhất</div>
          </div>
        </div>

        <div class="v54-coach-card">
          <div class="v54-coach-ico">${NP.icon('info', 'ico-sm')}</div>
          <div>
            <div class="v54-coach-hdr"><strong>Lời nhắn đồng hành từ Thầy/Cô</strong> <span>• ${NP.esc(coachAuthor)}</span></div>
            <div class="v54-coach-body">${NP.esc(coachText)}</div>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <strong>Biểu đồ Tiến bộ Cá nhân</strong>
            <span class="badge badge-teal">${SH.subject === 'all' ? 'Tất cả môn' : NP.esc(SH.subject)} • ${scoredItems.length} đợt</span>
          </div>
          <div class="card-body">${buildProgressLineChartSvg(scoredItems)}</div>
        </div>

        <div class="card">
          <div class="card-header" style="gap:8px; flex-wrap:wrap;">
            <strong>Dòng thời gian các đợt kiểm tra (${displayList.length})</strong>
            <div style="display:flex; gap:5px;">
              <button type="button" class="btn btn-sm ${SH.viewMode === 'cards' ? 'btn-primary' : 'btn-outline'}" id="btn-sh-v-cards" style="padding:4px 9px; font-size:11.5px;">Dạng thẻ</button>
              <button type="button" class="btn btn-sm ${SH.viewMode === 'table' ? 'btn-primary' : 'btn-outline'}" id="btn-sh-v-table" style="padding:4px 9px; font-size:11.5px;">Dạng bảng</button>
              <button type="button" class="btn btn-sm btn-outline" id="btn-sh-ref" style="padding:4px 8px;">${NP.icon('refresh', 'ico-sm')}</button>
            </div>
          </div>
          <div class="card-body" style="padding:${SH.viewMode === 'table' ? '0' : '12px'};">
            ${!displayList.length ? `
              <div class="empty-state" style="padding:24px 12px;">
                <p style="font-size:13px; color:var(--text-muted);">Chưa có đợt kiểm tra nào trong mục này.</p>
              </div>
            ` : (SH.viewMode === 'cards' ? `
              <div class="v54-tl-list">
                ${displayList.map((it, idx) => {
                  const scTxt = (it.can_view_score && it.score !== null) ? `${fmtVn(it.score)}/${fmtVn(it.max_score)}` : 'Chờ công bố';
                  const dHtml = (it._delta10 !== null && Math.abs(it._delta10) >= 0.05)
                    ? `<span class="v54-delta ${it._delta10 > 0 ? 'up' : 'dn'}">${it._delta10 > 0 ? '▲+' : '▼'}${fmtVn(it._delta10)}</span>` : '';
                  return `<div class="v54-tl-card">
                    <div class="v54-tl-left">
                      <div class="v54-tl-tags">
                        <span class="v54-kind-pill ${it.kind === 'omr' ? 'is-omr' : 'is-on'}">${it.kind === 'omr' ? 'Phiếu OMR' : 'Trực tuyến'}</span>
                        <span class="badge badge-gray" style="font-size:10.5px;">${NP.esc(it.subject)}</span>
                        <span class="v54-tl-date">${fmtDate(it.date_at)}</span>
                      </div>
                      <div class="v54-tl-title">${NP.esc(it.title)}</div>
                      <div class="v54-tl-sub">GV: ${NP.esc(it.teacher_name)}${it.class_avg ? ` • TB lớp: <strong>${fmtVn(it.class_avg)}/${fmtVn(it.max_score)}</strong>` : ''}${it.has_image ? ` • <span style="color:#16A34A; font-weight:700;">Có ảnh phiếu (${it.image_expires_in_days || 7} ngày)</span>` : ''}</div>
                    </div>
                    <div class="v54-tl-right">
                      <div class="v54-tl-score">${NP.esc(scTxt)} ${dHtml}</div>
                      <button type="button" class="btn btn-soft btn-sm" data-sh-open="${idx}" style="font-size:12px; padding:5px 10px;">${NP.icon('eye', 'ico-sm')} Xem bài làm</button>
                    </div>
                  </div>`;
                }).join('')}
              </div>
            ` : `
              <div class="table-wrap">
                <table class="data-table">
                  <thead><tr><th>Ngày</th><th>Môn</th><th>Đợt kiểm tra</th><th>Hình thức</th><th style="text-align:center;">Điểm của em</th><th style="text-align:center;">TB lớp</th><th style="text-align:right;">Bài làm</th></tr></thead>
                  <tbody>
                    ${displayList.map((it, idx) => {
                      const scTxt = (it.can_view_score && it.score !== null) ? `${fmtVn(it.score)} / ${fmtVn(it.max_score)}` : 'Chờ công bố';
                      const dHtml = (it._delta10 !== null && Math.abs(it._delta10) >= 0.05)
                        ? ` <span class="v54-delta ${it._delta10 > 0 ? 'up' : 'dn'}">${it._delta10 > 0 ? '▲+' : '▼'}${fmtVn(it._delta10)}</span>` : '';
                      return `<tr>
                        <td style="white-space:nowrap;">${fmtDate(it.date_at)}</td>
                        <td><span class="badge badge-gray">${NP.esc(it.subject)}</span></td>
                        <td><strong>${NP.esc(it.title)}</strong><div style="font-size:11.5px; color:var(--text-muted);">GV: ${NP.esc(it.teacher_name)}</div></td>
                        <td><span class="v54-kind-pill ${it.kind === 'omr' ? 'is-omr' : 'is-on'}">${it.kind === 'omr' ? 'OMR' : 'Online'}</span></td>
                        <td style="text-align:center; font-weight:900; color:var(--primary-hover); white-space:nowrap;">${NP.esc(scTxt)}${dHtml}</td>
                        <td style="text-align:center; color:var(--text-sub);">${it.class_avg ? `${fmtVn(it.class_avg)}/${fmtVn(it.max_score)}` : '—'}</td>
                        <td style="text-align:right;"><button type="button" class="btn btn-soft btn-sm" data-sh-open="${idx}">${NP.icon('eye', 'ico-sm')} Xem bài</button></td>
                      </tr>`;
                    }).join('')}
                  </tbody>
                </table>
              </div>
            `)}
          </div>
        </div>
      </div>`;

    container.querySelectorAll('[data-sh-sub]').forEach((b) => {
      b.onclick = () => { SH.subject = b.dataset.shSub; renderView(container); };
    });
    const bCards = document.getElementById('btn-sh-v-cards');
    const bTable = document.getElementById('btn-sh-v-table');
    if (bCards) bCards.onclick = () => { SH.viewMode = 'cards'; renderView(container); };
    if (bTable) bTable.onclick = () => { SH.viewMode = 'table'; renderView(container); };
    const bRef = document.getElementById('btn-sh-ref');
    if (bRef) bRef.onclick = () => render(container);

    container.querySelectorAll('[data-sh-open]').forEach((b) => {
      b.onclick = () => {
        const it = displayList[Number(b.dataset.shOpen)];
        if (!it) return;
        if (it.kind === 'omr') openStudentOmrDetailModal(it);
        else openStudentOnlineDetail(it);
      };
    });
  }

  NP.Modules.studentHub = {
    version: 'V5.5',
    render
  };
})();
