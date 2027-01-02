/**
 * ============================================================================
 * ĐOÀN TRƯỜNG THPT CHU VĂN AN A — APP-HUBS.JS (CLEAN V39.7 YOUTH PULSE UNIFIED)
 * PHẦN 4C / 2: PHÂN HỆ 1 -> 5
 * - Giỏ chờ giữ rà soát + chống trùng 3 lớp cho Tiết học, Xin về, Ghi nhận, Chung sức
 * - BXH 25 Chi đoàn hỗ trợ đủ chế độ Tháng (MONTH), Biểu đồ 6 chủ đề & Dấu vân tay
 * - Chi tiết gộp ô, Bảng BCS gọn 2 dòng, Báo cáo/VnEdu & Đối soát 8 tình huống NĐ 13
 * ============================================================================
 */
'use strict';

// ============================================================================
// 1. PHÂN HỆ 1: TIẾT HỌC PA1, XIN VỀ, GHI NHẬN MỞ RỘNG & ADMIN NHẬP TAY
// ============================================================================
function updateMobileStickySaveBar() {
  const bar = document.getElementById('mobileStickySaveBar');
  if (bar) bar.classList.add('hidden');
}

function setHub1ActiveBtn(btn) {
  document.querySelectorAll('#hub1Tabs .tab-btn').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
}

function switchHub1Mode(mode, btn) {
  setHub1ActiveBtn(btn);
  APP.recMode = mode; APP.h1Panel = 'h1RecordPanel';
  ['h1RecordPanel', 'h1LessonPanel', 'h1LeavePanel', 'h1ManualPanel'].forEach(id => {
    const el = document.getElementById(id); if (el) el.classList.toggle('hidden', id !== 'h1RecordPanel');
  });
  const banners = {
    '1_TRUC_TAI_CONG': 'Trực tại cổng: Đi trễ ≤ ' + (APP.sysConfig.LATE_APPROVAL_CUTOFF || '06:45') + ' chuyển Admin duyệt; ưu tiên lỗi phổ biến.',
    '2_DIEM_DANH': 'Điểm danh buổi sáng: Khóa chéo chống ghi trùng chuyên cần và mâu thuẫn vắng học.',
    '3_CAP_NHAT_DOT_XUAT': 'Trực đột xuất & Khen thưởng: Hỗ trợ chọn nhiều lỗi cụ thể cùng lượt.'
  };
  const bEl = document.getElementById('h1ModeBanner'); if (bEl) bEl.textContent = banners[mode] || '';
  const isAtt = mode === '2_DIEM_DANH';
  const mw = document.getElementById('multiRuleToggleWrap'); if (mw) mw.classList.toggle('hidden', isAtt);
  if (isAtt && APP.multiRuleMode) {
    const chk = document.getElementById('chkMultiRuleMode'); if (chk) chk.checked = false;
    toggleMultiRuleMode();
  }
  renderRecRuleSelect(); onRecClassChanged();
  if (typeof renderPinnedNoteBarV396 === 'function') renderPinnedNoteBarV396('REC');
  updateMobileStickySaveBar();
}

function switchHub1Tab(panelId, btn) {
  setHub1ActiveBtn(btn);
  APP.h1Panel = panelId;
  ['h1RecordPanel', 'h1LessonPanel', 'h1LeavePanel', 'h1ManualPanel'].forEach(id => {
    const el = document.getElementById(id); if (el) el.classList.toggle('hidden', id !== panelId);
  });
  updateMobileStickySaveBar();
  if (panelId === 'h1LessonPanel') onLesDateChangedV395();
  if (panelId === 'h1LeavePanel') loadLeaveStudents();
  if (panelId === 'h1ManualPanel') loadManualStudents();
}

function setRecNowTime() {
  document.getElementById('recDate').value = getTodayIso();
  document.getElementById('recTime').value = getNowTimeHHMM();
  onRecDateChanged(); showToast('Đã đặt về ngày và giờ hiện tại.', 'ok');
}
function setRecQuickDateOffset(off) {
  const d = new Date(); d.setDate(d.getDate() + off); const p = n => String(n).padStart(2, '0');
  document.getElementById('recDate').value = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  onRecDateChanged();
}
function onRecDateChanged() {
  const wk = findWeekLocal(document.getElementById('recDate').value);
  if (wk && document.getElementById('recWeek')) document.getElementById('recWeek').value = wk;
}
function onRecClassChanged() {
  const cls = document.getElementById('recClass').value;
  APP.recSelectedStudents = []; APP.recCollective = false;
  const srch = document.getElementById('recStuSearch'); if (srch) srch.value = '';
  const box = document.getElementById('recStudentBox');
  if (box) box.innerHTML = `<div class="text-muted text-center" style="padding:10px;">Đang tải danh sách lớp ${esc(cls)}...</div>`;
  fetchStudentsCached(cls, list => { renderRecStudentBox(list); renderRecPinnedTagsV396(); updateRecSelectedCount(); });
}
function renderRecStudentBox(list) {
  const box = document.getElementById('recStudentBox'), cls = document.getElementById('recClass').value;
  if (!box) return;
  const students = list || APP.studentsCache[cls] || [];
  const pickedSet = new Set((APP.recSelectedStudents || []).map(x => x.maHS));
  box.innerHTML = !students.length
    ? `<div class="text-muted text-center" style="padding:12px;">Lớp ${esc(cls)} chưa có danh sách học sinh.</div>`
    : students.map(s => {
        const on = pickedSet.has(s.maHS);
        return `<label class="stu-item ${on ? 'selected' : ''}" data-q="${esc(normVN(s.hoTen + ' ' + s.maHS))}">
          <input type="checkbox" class="rec-stu-cb" value="${esc(s.maHS)}" data-name="${esc(s.hoTen)}" ${on ? 'checked' : ''} onchange="syncRecSelectedStudents()">
          <span style="flex:1;">${s.stt}. ${esc(s.hoTen)}</span><span class="text-muted" style="font-size:11.5px;">${esc(s.maHS)}</span>
        </label>`;
      }).join('');
}
function filterRecStudentList() {
  const q = normVN(document.getElementById('recStuSearch').value);
  document.querySelectorAll('#recStudentBox .stu-item').forEach(el => {
    el.style.display = (!q || (el.getAttribute('data-q') || '').indexOf(q) >= 0) ? 'flex' : 'none';
  });
}

function renderRecPinnedTagsV396() {
  const box = document.getElementById('recPinnedTags'); if (!box) return;
  const cls = (document.getElementById('recClass') || {}).value || '';
  if (APP.recCollective) {
    box.innerHTML = `<span class="v39-tag" onclick="clearRecStudents()">Tập thể Chi đoàn ${esc(cls)} ✕</span>`;
    return;
  }
  box.innerHTML = (APP.recSelectedStudents || []).map(s =>
    `<span class="v39-tag" onclick="unpickRecStudentV396('${esc(s.maHS)}')">${esc(s.hoTen)} ✕</span>`
  ).join('');
}
function unpickRecStudentV396(maHS) {
  APP.recSelectedStudents = (APP.recSelectedStudents || []).filter(x => x.maHS !== maHS);
  syncRecCheckboxesFromStateV396();
}
function syncRecCheckboxesFromStateV396() {
  const pickedSet = new Set((APP.recSelectedStudents || []).map(x => x.maHS));
  document.querySelectorAll('#recStudentBox .rec-stu-cb').forEach(cb => {
    const on = !APP.recCollective && pickedSet.has(cb.value);
    cb.checked = on;
    const row = cb.closest('.stu-item'); if (row) row.classList.toggle('selected', on);
  });
  renderRecPinnedTagsV396();
  updateRecSelectedCount();
}

function syncRecSelectedStudents() {
  APP.recCollective = false;
  APP.recSelectedStudents = Array.from(document.querySelectorAll('#recStudentBox .rec-stu-cb:checked')).map(cb => {
    cb.closest('.stu-item').classList.add('selected');
    return { maHS: cb.value, hoTen: cb.getAttribute('data-name') };
  });
  document.querySelectorAll('#recStudentBox .rec-stu-cb:not(:checked)').forEach(cb => cb.closest('.stu-item').classList.remove('selected'));
  renderRecPinnedTagsV396();
  updateRecSelectedCount();
}
function toggleRecCollective() {
  clearRecStudents(); APP.recCollective = true;
  renderRecPinnedTagsV396(); updateRecSelectedCount();
  playVoiceConfirmBeep(true);
  showToast('Đang chọn Tập thể lớp ' + document.getElementById('recClass').value, 'ok');
}
function clearRecStudents() {
  APP.recCollective = false; APP.recSelectedStudents = [];
  document.querySelectorAll('#recStudentBox .rec-stu-cb').forEach(cb => { cb.checked = false; cb.closest('.stu-item').classList.remove('selected'); });
  renderRecPinnedTagsV396();
  updateRecSelectedCount();
}
function updateRecSelectedCount() {
  const el = document.getElementById('recSelectedCount');
  if (el) el.textContent = APP.recCollective ? ('Tập thể ' + document.getElementById('recClass').value) : (APP.recSelectedStudents.length + ' HS');
  updateRecSubmitBtnLabel();
}
function getRulesForRecMode() {
  const m = APP.recMode;
  return (APP.rules || []).filter(r => {
    const rm = String(r.mode || r.phanHe || '');
    if (m === '1_TRUC_TAI_CONG') return rm.indexOf('1_TRUC_TAI_CONG') >= 0;
    if (m === '2_DIEM_DANH') return rm.indexOf('2_DIEM_DANH') >= 0;
    return rm.indexOf('3_CAP_NHAT_DOT_XUAT') >= 0 || rm.indexOf('3_DOT_XUAT') >= 0;
  });
}
function renderRecRuleSelect() {
  const list = getRulesForRecMode();
  document.getElementById('recRule').innerHTML = list.map(r => {
    const ptsTxt = r.ma === '3010' ? '-10đ / +1→+10đ' : ((r.diem > 0 ? '+' : '') + r.diem + 'đ');
    return `<option value="${esc(r.ma)}">[${esc(r.ma)}] ${esc(r.ten)} (${ptsTxt})</option>`;
  }).join('');
  onRecRuleChanged();
  if (APP.multiRuleMode) renderMultiRuleListBox();
}
function onRecRuleChanged() {
  const code = document.getElementById('recRule').value;
  const r = (APP.rules || []).find(x => String(x.ma) === String(code));
  APP.recSelectedStackChips = [];
  if (!V39.pinnedNoteR) document.getElementById('recCustomDetail').value = '';
  document.getElementById('tht3010Box').classList.toggle('hidden', code !== '3010');
  if (!r) return;
  document.getElementById('recRuleMetaInfo').innerHTML = `<b>${esc(r.nhom)}</b> • ${esc(r.ghiChu || '')}`;
  const goiY = Array.isArray(r.goiY) ? r.goiY : (Array.isArray(r.chiTietGoiY) ? r.chiTietGoiY : []);
  const clsTone = r.diem < 0 ? 'minus' : (r.diem > 0 ? 'plus' : '');
  document.getElementById('recChips').innerHTML = !goiY.length
    ? '<span class="text-muted">Nhập chi tiết bổ sung bên dưới nếu cần.</span>'
    : goiY.map(txt => `<span class="chip ${clsTone}" data-chip="${esc(txt)}" onclick="toggleStackChip(this)">${esc(txt)}</span>`).join('');
  updateRecSubmitBtnLabel();
}
function toggleStackChip(el) {
  if (APP.recMode === '2_DIEM_DANH') document.querySelectorAll('#recChips .chip.active').forEach(c => { if (c !== el) c.classList.remove('active'); });
  el.classList.toggle('active');
  APP.recSelectedStackChips = Array.from(document.querySelectorAll('#recChips .chip.active')).map(c => c.getAttribute('data-chip'));
  playVoiceConfirmBeep(true);
  updateRecSubmitBtnLabel();
}
function clearSelectedStackChips() {
  APP.recSelectedStackChips = [];
  document.querySelectorAll('#recChips .chip.active').forEach(c => c.classList.remove('active'));
  updateRecSubmitBtnLabel();
}
function toggleMultiRuleMode() {
  APP.multiRuleMode = document.getElementById('chkMultiRuleMode').checked;
  document.getElementById('singleRuleArea').classList.toggle('hidden', APP.multiRuleMode);
  document.getElementById('multiRuleArea').classList.toggle('hidden', !APP.multiRuleMode);
  if (APP.multiRuleMode) renderMultiRuleListBox();
  updateRecSubmitBtnLabel();
}
function renderMultiRuleListBox() {
  document.getElementById('multiRuleListBox').innerHTML = getRulesForRecMode().map(r => {
    const ptsTxt = r.ma === '3010' ? '+1→+10 / -10' : ((r.diem > 0 ? '+' : '') + r.diem + 'đ');
    return `<div class="multi-rule-row"><input type="checkbox" class="mr-cb" value="${esc(r.ma)}" style="width:18px;height:18px;accent-color:var(--primary);" onchange="updateRecSubmitBtnLabel()">
      <div style="flex:1;min-width:0;"><div style="font-weight:700;font-size:12.5px;">${esc(r.ten)} <span class="${r.diem < 0 ? 'text-err' : 'text-ok'}">(${ptsTxt})</span></div>
      <input type="text" class="inp mr-det mt-1" data-ma="${esc(r.ma)}" style="min-height:32px;padding:4px 8px;font-size:12px;" placeholder="Chi tiết cụ thể (tùy chọn)..."></div></div>`;
  }).join('');
}
function updateRecSubmitBtnLabel() { updateMobileStickySaveBar(); }

function submitRecFormToQueueV395() {
  const cls = document.getElementById('recClass').value;
  const isoDate = document.getElementById('recDate').value || getTodayIso();
  const timeVal = document.getElementById('recTime').value || getNowTimeHHMM();
  const targets = APP.recCollective
    ? [{ lop: cls, maHS: 'TT-' + cls, hoTen: 'Tập thể Chi đoàn ' + cls, isCollective: true }]
    : APP.recSelectedStudents.map(s => ({ lop: cls, maHS: s.maHS, hoTen: s.hoTen, isCollective: false }));
  if (!targets.length) { showToast('Vui lòng chọn ít nhất 1 học sinh hoặc Tập thể lớp.', 'warn'); return; }

  let rulesToQueue = [], noteVal = '';
  if (APP.multiRuleMode) {
    const checked = Array.from(document.querySelectorAll('#multiRuleListBox .mr-cb:checked'));
    if (!checked.length) { showToast('Vui lòng tích chọn ít nhất 1 mục điểm.', 'warn'); return; }
    rulesToQueue = checked.map(cb => {
      const rObj = (APP.rules || []).find(x => String(x.ma) === String(cb.value));
      const detInp = document.querySelector(`#multiRuleListBox .mr-det[data-ma="${cb.value}"]`);
      const det = (detInp && detInp.value.trim()) ? correctVietnamesePostAsrV396(detInp.value.trim()) : (rObj ? rObj.ten : cb.value);
      return { code: String(cb.value), detail: det, diem: rObj ? (Number(rObj.diem) || 0) : 0 };
    });
  } else {
    const code = document.getElementById('recRule').value;
    const rObj = (APP.rules || []).find(x => String(x.ma) === String(code));
    let customDetail = document.getElementById('recCustomDetail').value.trim();
    if (!customDetail && V39.pinnedNoteR && V39.pinnedTextR) customDetail = V39.pinnedTextR;
    if (customDetail) customDetail = correctVietnamesePostAsrV396(customDetail);
    const stack = APP.recSelectedStackChips.slice();
    if (stack.length) {
      rulesToQueue = stack.map(d => ({ code, detail: d, diem: rObj ? (Number(rObj.diem) || 0) : 0 }));
      noteVal = customDetail;
    } else {
      rulesToQueue = [{ code, detail: customDetail || (rObj ? rObj.ten : code), diem: rObj ? (Number(rObj.diem) || 0) : 0 }];
    }
  }

  const enq = enqueueV39Batch(targets, rulesToQueue, isoDate, timeVal, noteVal, 'DISCIPLINE', null, true);
  if (enq && enq.blockedDup) {
    playVoiceConfirmBeep(false);
    showToast('Phiếu này vừa được lưu trước đó — hệ thống đã tự chặn trùng!', 'warn');
    return;
  }
  clearRecStudents(); clearSelectedStackChips();
  if (!V39.pinnedNoteR) document.getElementById('recCustomDetail').value = '';
  else if (V39.pinnedTextR) document.getElementById('recCustomDetail').value = V39.pinnedTextR;
  playVoiceConfirmBeep(true);
  if (typeof showSaveConfirmBarV397 === 'function') showSaveConfirmBarV397('REC', `Đã lưu tạm vào Giỏ chờ (${V39.queue.length} phiếu) cho lớp ${cls}.`, true);
  showToast(`Đã lưu tạm vào Giỏ chờ (${V39.queue.length} phiếu) — sẵn sàng nhập tiếp!`, 'ok');
}

function submitRecForm(extraOpts) {
  const cls = document.getElementById('recClass').value;
  const dateVN = isoToVN(document.getElementById('recDate').value);
  const timeVal = document.getElementById('recTime').value || getNowTimeHHMM();
  const weekStr = document.getElementById('recWeek').value;
  const students = APP.recCollective ? [] : APP.recSelectedStudents.slice();
  if (!APP.recCollective && !students.length) { showToast('Vui lòng chọn ít nhất 1 học sinh hoặc bấm Tập thể lớp.', 'warn'); return; }
  const tgtLabel = APP.recCollective ? `Tập thể Chi đoàn ${cls}` : students.map(s => s.hoTen).join(', ');

  if (!navigator.onLine && !extraOpts) { submitRecFormToQueueV395(); return; }

  if (APP.multiRuleMode && !extraOpts) {
    const checked = Array.from(document.querySelectorAll('#multiRuleListBox .mr-cb:checked'));
    if (!checked.length) { showToast('Vui lòng tích chọn ít nhất 1 mục điểm.', 'warn'); return; }
    const ruleItems = checked.map(cb => {
      const detInp = document.querySelector(`#multiRuleListBox .mr-det[data-ma="${cb.value}"]`);
      return { ruleCode: cb.value, customDetail: detInp && detInp.value.trim() ? correctVietnamesePostAsrV396(detInp.value.trim()) : '' };
    });
    const payload = { userName: APP.user.name, userRole: APP.user.role, modeTab: APP.recMode, className: cls, week: weekStr, capturedDate: dateVN, capturedTime: timeVal, students, ruleItems };
    openFinalConfirm('Xác nhận Lưu nhiều mục', `<div class="info-box"><div><b>Chi đoàn:</b> ${esc(cls)} • ${esc(weekStr)} (${esc(dateVN)} lúc ${esc(timeVal)})</div><div><b>Đối tượng:</b> ${esc(tgtLabel)}</div><div><b>Số mục:</b> ${ruleItems.length} mục</div></div>`, () => {
      runServer('submitMultiDisciplineRecordsV30', [payload], 'Đang lưu dữ liệu...', res => {
        showToast((res && res.message) || 'Lỗi lưu.', (res && res.success) ? 'ok' : 'err');
        if (res && res.success) {
          playVoiceConfirmBeep(true); clearRecStudents();
          document.querySelectorAll('#multiRuleListBox .mr-cb').forEach(c => c.checked = false);
          if (typeof showSaveConfirmBarV397 === 'function') showSaveConfirmBarV397('REC', res.message || 'Đã lên sổ điểm!', false);
          if (res.writtenRows && res.writtenRows.length) showUndoBanner(res, res.message);
        }
      });
    });
    return;
  }

  const code = document.getElementById('recRule').value;
  let customDetail = document.getElementById('recCustomDetail').value.trim();
  if (!customDetail && V39.pinnedNoteR && V39.pinnedTextR) customDetail = V39.pinnedTextR;
  if (customDetail) customDetail = correctVietnamesePostAsrV396(customDetail);
  const stackDetails = APP.recSelectedStackChips.slice();
  if (customDetail) { if (stackDetails.length) stackDetails[stackDetails.length - 1] += ' (' + customDetail + ')'; else stackDetails.push(customDetail); }

  const payload = Object.assign({
    userName: APP.user.name, userRole: APP.user.role, modeTab: APP.recMode,
    className: cls, week: weekStr, capturedDate: dateVN, capturedTime: timeVal,
    ruleCode: code, thtCount: code === '3010' ? Number(document.getElementById('recTht3010Count').value) : undefined,
    stackDetails, customDetail: stackDetails.join('; '), students
  }, extraOpts || {});

  const doSend = () => {
    runServer('submitDisciplineRecord', [payload], 'Đang lưu sổ cái...', res => {
      if (res && !res.success && res.conflictType) {
        APP.pendingOverwrite = { type: 'DISCIPLINE', payload, existing: res.existing };
        const ex = res.existing || {}, pr = res.proposed || {};
        document.getElementById('owMessage').textContent = res.message;
        document.getElementById('owOldDetail').innerHTML = `<b>${esc(ex.hoTen)}</b><br>[${esc(ex.maLoi)}] ${esc(ex.noiDung)} (<b>${ex.diem}đ</b>)<br>Gốc: ${esc(ex.nguoiGhi)}`;
        document.getElementById('owNewDetail').innerHTML = `[${esc(pr.maLoi)}] ${esc(pr.noiDung)} (<b>${pr.diem}đ</b>)<br>Lúc ${esc(pr.timeStr)}`;
        document.getElementById('btnOwAddNew').classList.toggle('hidden', !res.canAddNew);
        document.getElementById('owReasonInput').value = '';
        openModal('modalOverwrite');
        return;
      }
      if (!res || !res.success) { showToast((res && res.message) || 'Lưu thất bại.', 'err'); return; }
      playVoiceConfirmBeep(true);
      showToast(res.message, res.queuedForAdmin ? 'warn' : 'ok');
      if (typeof showSaveConfirmBarV397 === 'function') showSaveConfirmBarV397('REC', res.message || 'Đã lên sổ điểm!', !!res.queuedForAdmin);
      clearRecStudents(); clearSelectedStackChips();
      if (!V39.pinnedNoteR) document.getElementById('recCustomDetail').value = '';
      else if (V39.pinnedTextR) document.getElementById('recCustomDetail').value = V39.pinnedTextR;
      if (res.writtenRows && res.writtenRows.length) showUndoBanner(res, res.message);
    });
  };
  if (extraOpts) { doSend(); return; }
  const r = (APP.rules || []).find(x => String(x.ma) === String(code));
  openFinalConfirm('Xác nhận Ghi nhận', `<div class="info-box"><div><b>Chi đoàn:</b> ${esc(cls)} • ${esc(weekStr)} (${esc(dateVN)} lúc ${esc(timeVal)})</div><div><b>Đối tượng:</b> ${esc(tgtLabel)}</div><div><b>Mục điểm:</b> ${esc(r ? r.ten : code)}</div><div class="mt-1"><b>Chi tiết:</b> ${esc(stackDetails.join('; ') || (r ? r.ten : ''))}</div></div>`, doSend);
}

function confirmOverwriteAction(choice) {
  if (!APP.pendingOverwrite) return;
  const reason = document.getElementById('owReasonInput').value.trim();
  if (choice === 'OVERWRITE' && !reason) { showToast('Vui lòng nhập lý do cập nhật đè.', 'warn'); return; }
  const pend = APP.pendingOverwrite; APP.pendingOverwrite = null; closeModal('modalOverwrite');
  if (pend.type === 'DISCIPLINE') {
    if (choice === 'ADD_NEW') submitRecForm({ forceRepeat: true });
    else {
      const ex = pend.existing || {};
      submitRecForm({
        overwriteRowIdx: ex.rowIdx, overwriteReason: reason,
        origFingerprint: { dateVN: ex.dateVN, lop: pend.payload.className, hoTen: ex.hoTen, maLoi: ex.maLoi, diem: ex.diem }
      });
    }
  } else if (pend.type === 'LESSON') submitLessonForm(true, reason);
}

// Xếp loại Tiết học PA1
function applyLessonPresetV395(t, k, tb, y, km) {
  [['lesTot', t], ['lesKha', k], ['lesTb', tb], ['lesYeu', y], ['lesKem', km]].forEach(([id, v]) => {
    const el = document.getElementById(id); if (el) { el.value = v; flashFieldEl(el); }
  });
  previewLessonCalc(); playVoiceConfirmBeep(true);
}
function onLesDateChangedV395() {
  const iso = (document.getElementById('lesDate') || {}).value;
  if (iso) {
    const matchedWeek = findWeekLocal(iso);
    const wkSel = document.getElementById('lesWeek');
    if (wkSel && matchedWeek) wkSel.value = matchedWeek;
  }
  loadLessonContext();
}
function previewLessonCalc() {
  const t = Number(document.getElementById('lesTot').value) || 0, k = Number(document.getElementById('lesKha').value) || 0,
    tb = Number(document.getElementById('lesTb').value) || 0, y = Number(document.getElementById('lesYeu').value) || 0,
    km = Number(document.getElementById('lesKem').value) || 0;
  const score = t * 10 + k * 5 - y * 5 - km * 10;
  document.getElementById('lesPreviewText').textContent = `Tổng buổi: ${t + k + tb + y + km} tiết • ${score >= 0 ? '+' : ''}${score} điểm`;
}
function loadLessonContext() {
  const cls = document.getElementById('lesClass').value, dateVN = isoToVN(document.getElementById('lesDate').value), weekStr = document.getElementById('lesWeek').value;
  if (!cls) return;
  runServer('getWeeklyLessonContext', [{ className: cls, date: dateVN, week: weekStr }], 'Đang tải dữ liệu tiết học...', res => {
    if (!res || !res.success) return;
    if (res.week) document.getElementById('lesWeek').value = res.week;
    const da = res.dayAttendance || { cp: 0, kp: 0, tronTiet: 0, exempt: 0 }, wa = res.weekAttendance || { cp: 0, kp: 0, tronTiet: 0, exempt: 0 };
    document.getElementById('lesAttBox').innerHTML = `<b>${esc(res.thu)} (${esc(res.dateVN)}):</b> ${da.cp} CP · <b class="${da.kp > 0 ? 'text-err' : ''}">${da.kp} KP</b> · ${da.tronTiet} BT · ${da.exempt} Miễn<br><b>Lũy kế ${esc(res.week)}:</b> ${wa.cp} CP · <b class="${wa.kp > 0 ? 'text-err' : ''}">${wa.kp} KP</b> · ${wa.tronTiet} BT`;
    const pa = res.pa1Preview;
    document.getElementById('lesPa1Box').innerHTML = pa ? `<b>Quy đổi PA1 (${esc(cls)}):</b> ${pa.actualLessons}/${pa.stdLessons} tiết → Gốc <b>${pa.rawScore}đ</b> • Sau PA1: <b class="text-ok">${pa.normalizedScore}đ</b>${pa.diffPts ? ` (${pa.diffPts > 0 ? '+' : ''}${pa.diffPts}đ)` : ''}${pa.bonus100 ? ` • +${pa.bonus100}đ (100%T)` : ''}${pa.noteTag ? `<div class="text-muted" style="font-size:11px;">${esc(pa.noteTag)}</div>` : ''}` : 'Chưa có dữ liệu tiết học tuần này.';
    if (res.existingSession) {
      document.getElementById('lesTot').value = res.existingSession.tot; document.getElementById('lesKha').value = res.existingSession.kha;
      document.getElementById('lesTb').value = res.existingSession.tb; document.getElementById('lesYeu').value = res.existingSession.yeu;
      document.getElementById('lesKem').value = res.existingSession.kem;
    }
    previewLessonCalc();
    const rows = res.recordedDays || [];
    document.getElementById('lesRecordedTableWrap').innerHTML = !rows.length
      ? `<div class="text-muted text-center" style="padding:12px;">Chưa có buổi xếp loại tiết học nào trong ${esc(res.week)}.</div>`
      : `<table class="tbl"><thead><tr><th>Thứ / Ngày</th><th>Cơ cấu tiết</th><th>Điểm</th><th>Người ghi</th><th>Trạng thái</th></tr></thead><tbody>` +
        rows.map(r => `<tr><td><b>${esc(r.thu)}</b><br><span class="text-muted">${esc(r.dateVN)}</span></td><td>T:${r.tot} · K:${r.kha} · TB:${r.tb} · Y:${r.yeu} · Kém:${r.kem} (${r.tongTiet}t)</td><td class="text-ok">+${r.diem}đ</td><td>${esc(r.nguoiGhi)}</td><td><span class="pill pill-cyan">${esc(r.trangThai)}</span></td></tr>`).join('') + `</tbody></table>`;
  });
}
function buildLessonPayloadV395(confirmOverwrite, overwriteReason) {
  const iso = document.getElementById('lesDate').value || getTodayIso();
  return {
    userName: APP.user.name, userRole: APP.user.role, className: document.getElementById('lesClass').value,
    date: isoToVN(iso), week: findWeekLocal(iso),
    tot: Number(document.getElementById('lesTot').value) || 0, kha: Number(document.getElementById('lesKha').value) || 0,
    tb: Number(document.getElementById('lesTb').value) || 0, yeu: Number(document.getElementById('lesYeu').value) || 0,
    kem: Number(document.getElementById('lesKem').value) || 0,
    confirmOverwrite: !!confirmOverwrite, overwriteReason: overwriteReason || ''
  };
}
function submitLessonToQueueV395() {
  const p = buildLessonPayloadV395(true, 'Lưu từ Giỏ chờ');
  const score = p.tot * 10 + p.kha * 5 - p.yeu * 5 - p.kem * 10;
  const iso = document.getElementById('lesDate').value || getTodayIso();
  const enq = enqueueV39Batch(
    [{ lop: p.className, maHS: 'TT-' + p.className, hoTen: 'Tập thể Chi đoàn ' + p.className, isCollective: true }],
    [{ code: '2101', detail: `Xếp loại Tiết học (T:${p.tot} · K:${p.kha} · TB:${p.tb} · Y:${p.yeu} · Kém:${p.kem})`, diem: score }],
    iso, getNowTimeHHMM(), 'Xếp loại Tiết học SĐB', 'LESSON_RATING', p, true
  );
  if (enq && enq.blockedDup) { showToast('Buổi xếp loại tiết học này đã nằm trong Giỏ chờ.', 'warn'); return; }
  playVoiceConfirmBeep(true);
  showToast(`Đã lưu tạm Xếp loại Tiết học ${p.className} vào Giỏ chờ (${V39.queue.length} phiếu)!`, 'ok');
}
function submitLessonForm(confirmOverwrite, overwriteReason) {
  if (!navigator.onLine) { submitLessonToQueueV395(); return; }
  const payload = buildLessonPayloadV395(confirmOverwrite, overwriteReason);
  runServer('submitLessonRating', [payload], 'Đang lưu Xếp loại Tiết học...', res => {
    if (res && !res.success && res.conflictType === 'LESSON_DUPLICATE') {
      APP.pendingOverwrite = { type: 'LESSON', payload };
      const ex = res.existing || {};
      document.getElementById('owMessage').textContent = res.message;
      document.getElementById('owOldDetail').innerHTML = `T:${ex.tot} / K:${ex.kha} / TB:${ex.tb} / Y:${ex.yeu} / Kém:${ex.kem} = <b>${ex.diem}đ</b><br>Gốc: ${esc(ex.nguoiGhi)}`;
      document.getElementById('owNewDetail').innerHTML = `T:${payload.tot} / K:${payload.kha} / TB:${payload.tb} / Y:${payload.yeu} / Kém:${payload.kem}`;
      document.getElementById('btnOwAddNew').classList.add('hidden');
      document.getElementById('owReasonInput').value = 'Cập nhật khớp Sổ đầu bài';
      openModal('modalOverwrite');
      return;
    }
    showToast((res && res.message) || 'Lỗi lưu tiết học.', (res && res.success) ? 'ok' : 'err');
    if (res && res.success) { playVoiceConfirmBeep(true); loadLessonContext(); }
  });
}
function triggerRunWeekendPa1() {
  const w = document.getElementById('lesWeek').value;
  openFinalConfirm('Chốt Quy đổi PA1', `<div class="info-box">Chốt Quy đổi PA1 (tự thích ứng tuần nghỉ lễ) và Thưởng 100% Tiết Tốt cho 25 lớp trong <b>${esc(w)}</b>?</div>`, () => {
    runServer('runWeekendLessonNormalizationBatchV30', [{ userRole: APP.user.role, userName: APP.user.name, week: w }], 'Đang chốt PA1...', res => {
      showToast((res && res.message) || 'Hoàn tất.', (res && res.success) ? 'ok' : 'err');
      if (res && res.success) loadLessonContext();
    });
  });
}
function triggerCleanDupLessons() {
  runServer('cleanupDuplicateLessonSessionsV29', [{ userRole: APP.user.role }], 'Đang dọn trùng Thứ...', res => {
    showToast((res && res.message) || 'Hoàn tất.', (res && res.success) ? 'ok' : 'err');
    if (res && res.success) loadLessonContext();
  });
}

function loadLeaveStudents() {
  fetchStudentsCached(document.getElementById('lvClass').value, list => {
    document.getElementById('lvStudent').innerHTML = list.map(s => `<option value="${esc(s.maHS)}" data-name="${esc(s.hoTen)}">${s.stt}. ${esc(s.hoTen)} (${esc(s.maHS)})</option>`).join('');
  });
}
function buildEarlyLeavePayloadV395() {
  const sel = document.getElementById('lvStudent'), opt = sel.options[sel.selectedIndex];
  if (!opt) return null;
  const mode = document.getElementById('lvExemptMode').value;
  return {
    userName: APP.user.name, userRole: APP.user.role, className: document.getElementById('lvClass').value,
    maHS: opt.value, hoTen: opt.getAttribute('data-name'), lessonsOff: document.getElementById('lvLessons').value,
    date: isoToVN(document.getElementById('lvDate').value), time: document.getElementById('lvTime').value,
    isHospitalExempt: mode === 'EXEMPT', deductScore: mode === 'DEDUCT',
    reason: document.getElementById('lvReason').value.trim() || 'Xin về giữa buổi có xác nhận GVCN / PHHS'
  };
}
function submitEarlyLeaveToQueueV395() {
  const p = buildEarlyLeavePayloadV395(); if (!p) { showToast('Vui lòng chọn học sinh.', 'warn'); return; }
  const iso = document.getElementById('lvDate').value || getTodayIso();
  const enq = enqueueV39Batch(
    [{ lop: p.className, maHS: p.maHS, hoTen: p.hoTen, isCollective: false }],
    [{ code: p.deductScore ? '1007' : '1001', detail: `Xin về giữa buổi (${p.lessonsOff}): ${p.reason}`, diem: p.deductScore ? -2 : 0 }],
    iso, p.time || getNowTimeHHMM(), p.reason, 'EARLY_LEAVE', p, true
  );
  if (enq && enq.blockedDup) { showToast('Phiếu xin về này vừa được lưu trước đó.', 'warn'); return; }
  document.getElementById('lvReason').value = ''; playVoiceConfirmBeep(true);
  showToast(`Đã lưu tạm Xin về của ${p.hoTen} vào Giỏ chờ!`, 'ok');
}
function submitEarlyLeaveForm() {
  if (!navigator.onLine) { submitEarlyLeaveToQueueV395(); return; }
  const p = buildEarlyLeavePayloadV395(); if (!p) { showToast('Vui lòng chọn học sinh.', 'warn'); return; }
  runServer('submitEarlyLeave', [p], 'Đang lưu Học sinh xin về...', res => {
    showToast((res && res.message) || 'Lỗi.', (res && res.success) ? 'ok' : 'err');
    if (res && res.success) { playVoiceConfirmBeep(true); document.getElementById('lvReason').value = ''; if (res.writtenRows && res.writtenRows.length) showUndoBanner(res, res.message); }
  });
}
function loadManualStudents() {
  const cls = document.getElementById('manClass').value;
  fetchStudentsCached(cls, list => {
    document.getElementById('manStudent').innerHTML = `<option value="">Tập thể Chi đoàn ${esc(cls)}</option>` +
      list.map(s => `<option value="${esc(s.maHS)}" data-name="${esc(s.hoTen)}">${s.stt}. ${esc(s.hoTen)} (${esc(s.maHS)})</option>`).join('');
  });
}
function submitAdminManualForm() {
  const sel = document.getElementById('manStudent'), opt = sel.options[sel.selectedIndex];
  const stuArr = (opt && opt.value) ? [{ maHS: opt.value, hoTen: opt.getAttribute('data-name') }] : [];
  runServer('submitAdminManualScore', [{
    userName: APP.user.name, userRole: APP.user.role, className: document.getElementById('manClass').value,
    week: document.getElementById('manWeek').value, points: document.getElementById('manPoints').value,
    reason: document.getElementById('manReason').value.trim(), students: stuArr
  }], 'Đang lưu Admin nhập tay...', res => {
    showToast((res && res.message) || 'Lỗi.', (res && res.success) ? 'ok' : 'err');
    if (res && res.success) { playVoiceConfirmBeep(true); document.getElementById('manPoints').value = ''; document.getElementById('manReason').value = ''; if (res.writtenRows && res.writtenRows.length) showUndoBanner(res, res.message); }
  });
}

// ============================================================================
// 2. PHÂN HỆ 2: LAO ĐỘNG RÈN LUYỆN LINH HOẠT & ĐOÀN VIÊN CHUNG SỨC
// ============================================================================
let v39LaborFilter = 'ALL';
function switchHub2Tab(panelId, btn) {
  document.querySelectorAll('#viewHub2 .tab-btn').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  ['h2Labor', 'h2Union'].forEach(id => document.getElementById(id).classList.toggle('hidden', id !== panelId));
  if (panelId === 'h2Labor') loadLaborGloryList(); else loadDvStudents();
}
function loadLaborGloryList() {
  const wk = document.getElementById('ldWeek').value || APP.currentWeek;
  runServer('getLaborGloryCandidates', [{ week: wk, userRole: APP.user ? APP.user.role : '' }], 'Đang tải danh sách rèn luyện...', res => {
    if (!res || !res.success) { showToast((res && res.message) || 'Lỗi tải danh sách.', 'err'); return; }
    APP.laborData = res; renderLaborGloryTable();
  });
}
function renderLaborGloryTable() {
  const data = APP.laborData; if (!data) return;
  const sm = data.stats || { unassigned: 0, pending: 0, done: 0, failed: 0 }, f = v39LaborFilter;
  document.getElementById('v38LaborStats').innerHTML =
    `<div class="la-filter-card ${f === 'CHUA_PHAN_CONG' ? 'active' : ''}" onclick="v39LaborFilter=(v39LaborFilter==='CHUA_PHAN_CONG'?'ALL':'CHUA_PHAN_CONG');renderLaborGloryTable();"><div class="la-filter-num">${sm.unassigned}</div><div class="la-filter-lbl">Chưa phân công</div></div>` +
    `<div class="la-filter-card ${f === 'CHUA_HOAN_THANH' ? 'active' : ''}" onclick="v39LaborFilter=(v39LaborFilter==='CHUA_HOAN_THANH'?'ALL':'CHUA_HOAN_THANH');renderLaborGloryTable();"><div class="la-filter-num text-warn">${sm.pending}</div><div class="la-filter-lbl">Chưa hoàn thành</div></div>` +
    `<div class="la-filter-card ${f === 'DA_HOAN_THANH' ? 'active' : ''}" onclick="v39LaborFilter=(v39LaborFilter==='DA_HOAN_THANH'?'ALL':'DA_HOAN_THANH');renderLaborGloryTable();"><div class="la-filter-num text-ok">${sm.done}</div><div class="la-filter-lbl">Đã hoàn thành</div></div>` +
    `<div class="la-filter-card ${f === 'KHONG_THUC_HIEN' ? 'active' : ''}" onclick="v39LaborFilter=(v39LaborFilter==='KHONG_THUC_HIEN'?'ALL':'KHONG_THUC_HIEN');renderLaborGloryTable();"><div class="la-filter-num text-err">${sm.failed}</div><div class="la-filter-lbl">Không thực hiện</div></div>`;

  const q = normVN((document.getElementById('v38LaborSearch') || {}).value || '');
  const list = (data.candidates || []).filter(s => (f === 'ALL' || s.statusCode === f) && (!q || normVN(s.hoTen + ' ' + s.lop + ' ' + s.taskDesc).indexOf(q) >= 0));
  document.getElementById('ldTableWrap').innerHTML = `<table class="tbl"><thead><tr>
    <th style="width:34px;"><input type="checkbox" onchange="document.querySelectorAll('.ld-cb').forEach(c=>c.checked=this.checked)"></th>
    <th>#</th><th>Lớp</th><th>Họ và tên</th><th>Điểm trừ</th><th>Nhiệm vụ • Khu vực • Dụng cụ • Giờ</th><th>Trạng thái</th><th>Nhanh</th>
  </tr></thead><tbody>` +
  (list.map(s => {
    const isDone = s.statusCode === 'DA_HOAN_THANH' || s.statusCode === 'MIEN_TRU';
    const trCls = isDone ? 'v38-ld-done' : (s.statusCode === 'CHUA_HOAN_THANH' ? 'v38-ld-pending' : '');
    const pillCls = isDone ? 'pill-green' : (s.statusCode === 'KHONG_THUC_HIEN' ? 'pill-red' : (s.statusCode === 'CHUA_HOAN_THANH' ? 'pill-amber' : 'pill-cyan'));
    const taskHtml = s.taskDesc ? `<b>${esc(s.taskDesc)}</b><div class="text-muted" style="font-size:11px;">KV: ${esc(s.area || '—')} • DC: ${esc(s.tools || '—')} • ${esc(s.scheduleTime || '—')}</div>` : '<span class="text-muted">Chưa phân công</span>';
    const quickBtn = isDone ? `<button type="button" class="v39-clear-mini" onclick="v38QuickOneLabor('${esc(s.assignKey)}','CHUA_HOAN_THANH')">Mở lại</button>` : `<button type="button" class="btn btn-ok btn-sm" style="min-height:28px;padding:2px 8px;font-size:11px;" onclick="v38QuickOneLabor('${esc(s.assignKey)}','DA_HOAN_THANH')">Xong</button>`;
    return `<tr class="${trCls}"><td><input type="checkbox" class="ld-cb" data-key="${esc(s.assignKey)}" style="width:18px;height:18px;accent-color:var(--primary);"></td>
      <td><b>${s.stt}</b></td><td><b>${esc(s.lop)}</b></td><td><b>${esc(s.hoTen)}</b><div class="text-muted" style="font-size:11px;">${esc(s.reasonsText)}</div></td>
      <td class="text-err"><b>${s.net}đ</b></td><td style="font-size:12px;">${taskHtml}</td><td><span class="pill ${pillCls}">${esc(s.status)}</span></td><td>${quickBtn}</td></tr>`;
  }).join('') || '<tr><td colspan="8" class="text-center text-muted">Không có học sinh nào thuộc bộ lọc.</td></tr>') + `</tbody></table>`;
}
function getPickedLaborItems() { const keys = new Set(Array.from(document.querySelectorAll('.ld-cb:checked')).map(c => c.getAttribute('data-key'))); return ((APP.laborData && APP.laborData.candidates) || []).filter(s => keys.has(s.assignKey)); }
function v38SelectTopLabor(n) { const cbs = Array.from(document.querySelectorAll('.ld-cb')); cbs.forEach((c, i) => { c.checked = (n > 0 && i < n); }); if (n > 0) showToast(`Đã chọn Top ${Math.min(n, cbs.length)} học sinh điểm thấp nhất.`, 'ok'); }
function v38SaveLaborAssign() {
  const items = getPickedLaborItems(); if (!items.length) { showToast('Vui lòng tích chọn học sinh.', 'warn'); return; }
  const taskDesc = (document.getElementById('v38LdTask') || {}).value.trim(); if (!taskDesc) { showToast('Vui lòng nhập Nhiệm vụ cụ thể.', 'warn'); return; }
  runServer('assignLaborGloryBatchV38', [{ userRole: APP.user.role, userName: APP.user.name, week: document.getElementById('ldWeek').value, taskDesc, area: (document.getElementById('v38LdArea') || {}).value.trim(), tools: (document.getElementById('v38LdTools') || {}).value.trim(), scheduleTime: (document.getElementById('v38LdTime') || {}).value.trim(), items }], 'Đang lưu phân công...', res => { showToast((res && res.message) || 'Hoàn tất.', (res && res.success) ? 'ok' : 'err'); if (res && res.success) loadLaborGloryList(); });
}
function v38UpdateLaborBatch(action) {
  const items = getPickedLaborItems(); if (!items.length) { showToast('Vui lòng chọn ít nhất 1 học sinh.', 'warn'); return; }
  runServer('updateLaborStatusBatchV38', [{ userRole: APP.user.role, userName: APP.user.name, week: document.getElementById('ldWeek').value, statusAction: action, items }], 'Đang cập nhật...', res => { showToast((res && res.message) || 'Hoàn tất.', (res && res.success) ? 'ok' : 'err'); if (res && res.success) loadLaborGloryList(); });
}
function v38QuickOneLabor(key, action) {
  const item = ((APP.laborData && APP.laborData.candidates) || []).find(s => s.assignKey === key); if (!item) return;
  runServer('updateLaborStatusBatchV38', [{ userRole: APP.user.role, userName: APP.user.name, week: document.getElementById('ldWeek').value, statusAction: action, items: [item] }], 'Đang cập nhật...', res => { showToast((res && res.message) || 'Hoàn tất.', (res && res.success) ? 'ok' : 'err'); if (res && res.success) loadLaborGloryList(); });
}
function v38CopyLaborZalo() {
  const picked = getPickedLaborItems(), list = picked.length ? picked : ((APP.laborData && APP.laborData.candidates) || []).filter(s => s.statusCode === 'CHUA_HOAN_THANH');
  if (!list.length) { showToast('Hãy tích chọn học sinh hoặc phân công trước.', 'warn'); return; }
  const txt = `THÔNG BÁO HOẠT ĐỘNG RÈN LUYỆN (${(APP.laborData && APP.laborData.week) || ''})\n` + list.map((s, i) => `${i + 1}. ${s.hoTen} (${s.lop}) | ${s.taskDesc || 'Rèn luyện'} | KV: ${s.area || 'Sân trường'} | DC: ${s.tools || 'Theo hướng dẫn'} | ${s.scheduleTime || ''}`).join('\n');
  navigator.clipboard.writeText(txt).then(() => { playVoiceConfirmBeep(true); showToast(`Đã chép tin Zalo cho ${list.length} học sinh!`, 'ok'); }).catch(() => showToast('Không sao chép tự động được.', 'warn'));
}
function v38ExportLaborA4() { const keys = getPickedLaborItems().map(s => s.assignKey); exportDocA4('LABOR_GLORY', { week: document.getElementById('ldWeek').value, selectedKeys: keys, onlyAssigned: keys.length === 0 }); }
function loadDvStudents() {
  const cls = document.getElementById('dvClass').value, box = document.getElementById('dvStudentBox'); if (!cls || !box) return;
  fetchStudentsCached(cls, list => { box.innerHTML = list.map(s => `<label class="stu-item"><input type="checkbox" class="dv-stu-cb" value="${esc(s.maHS)}" data-name="${esc(s.hoTen)}"><span style="flex:1;">${s.stt}. ${esc(s.hoTen)}</span><span class="text-muted">${esc(s.maHS)}</span></label>`).join(''); });
}
function buildYouthUnionPayloadV395() {
  const students = Array.from(document.querySelectorAll('.dv-stu-cb:checked')).map(cb => ({ maHS: cb.value, hoTen: cb.getAttribute('data-name') }));
  if (!students.length) return null;
  return {
    userName: APP.user.name, className: document.getElementById('dvClass').value, week: document.getElementById('dvWeek').value,
    points: Number(document.getElementById('dvPoints').value) || 30, activity: document.getElementById('dvActivity').value.trim() || 'Tham gia ngày Chủ nhật xanh',
    fromDate: isoToVN(document.getElementById('dvFromDate').value), toDate: isoToVN(document.getElementById('dvToDate').value), students
  };
}
function submitYouthUnionToQueueV395() {
  const p = buildYouthUnionPayloadV395(); if (!p) { showToast('Vui lòng chọn ít nhất 1 Đoàn viên.', 'warn'); return; }
  const iso = document.getElementById('dvFromDate').value || getTodayIso();
  const enq = enqueueV39Batch(p.students.map(s => ({ lop: p.className, maHS: s.maHS, hoTen: s.hoTen, isCollective: false })), [{ code: '5001', detail: p.activity, diem: p.points }], iso, getNowTimeHHMM(), p.activity, 'YOUTH_UNION', p, true);
  if (enq && enq.blockedDup) { showToast('Phiếu Đoàn viên chung sức này đã nằm trong Giỏ chờ.', 'warn'); return; }
  document.querySelectorAll('.dv-stu-cb').forEach(c => c.checked = false); playVoiceConfirmBeep(true);
  showToast(`Đã lưu tạm ${p.students.length} Đoàn viên chung sức vào Giỏ chờ!`, 'ok');
}
function submitYouthUnionForm() {
  if (!navigator.onLine) { submitYouthUnionToQueueV395(); return; }
  const p = buildYouthUnionPayloadV395(); if (!p) { showToast('Vui lòng chọn ít nhất 1 Đoàn viên.', 'warn'); return; }
  runServer('submitYouthUnionActivity', [p], 'Đang lưu Đoàn viên chung sức...', res => {
    showToast((res && res.message) || 'Lỗi.', (res && res.success) ? 'ok' : 'err');
    if (res && res.success) { playVoiceConfirmBeep(true); document.querySelectorAll('.dv-stu-cb').forEach(c => c.checked = false); if (res.writtenRows && res.writtenRows.length) showUndoBanner(res, res.message); }
  });
}

// ============================================================================
// 3. PHÂN HỆ 3: BXH 25 CHI ĐOÀN (HỖ TRỢ THÁNG), BIỂU ĐỒ 6 CHỦ ĐỀ & 3 KIỂM TOÁN
// ============================================================================
const DD_ROW_MAP = {};

function switchHub3Tab(panelId, btn) {
  document.querySelectorAll('#viewHub3 .tab-btn').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  ['h3Rank', 'h3Stars', 'h3Progress', 'h3LesAudit', 'h3BcsWork'].forEach(id => document.getElementById(id).classList.toggle('hidden', id !== panelId));
  if (panelId === 'h3Rank') loadRankingData();
  else if (panelId === 'h3Stars') loadBrightStarsData();
  else if (panelId === 'h3Progress') loadProgressData();
  else if (panelId === 'h3LesAudit') loadLessonAuditData();
  else if (panelId === 'h3BcsWork') loadBcsWorkloadData();
}
function onRankPeriodChange() {
  const val = document.getElementById('rkPeriod').value;
  document.getElementById('rkWeek').classList.toggle('hidden', val !== 'WEEK');
  document.getElementById('rkDate').classList.toggle('hidden', val !== 'DAY');
  const rkM = document.getElementById('rkMonth');
  if (rkM) rkM.classList.toggle('hidden', val !== 'MONTH');
  document.getElementById('rkFromW').classList.toggle('hidden', val !== 'RANGE');
  document.getElementById('rkToW').classList.toggle('hidden', val !== 'RANGE');
  loadRankingData();
}
function getRankFilterPayload() {
  return {
    periodType: document.getElementById('rkPeriod').value,
    week: document.getElementById('rkWeek').value,
    date: isoToVN(document.getElementById('rkDate').value),
    month: (document.getElementById('rkMonth') || {}).value || getThisMonthYM(),
    fromWeek: document.getElementById('rkFromW').value,
    toWeek: document.getElementById('rkToW').value
  };
}
function exportSelectedClassFromRank() {
  const cls = (document.getElementById('rkExportClassSel') || {}).value;
  if (!cls) { showToast('Vui lòng chọn Chi đoàn cần xuất.', 'warn'); return; }
  exportDocA4('SINGLE_CLASS', Object.assign({ className: cls }, getRankFilterPayload()));
}
function loadRankingData() {
  const payload = getRankFilterPayload();
  runServer('getLiveRankingForChartAndTable', [payload], 'Đang tải Bảng Xếp Hạng 25 Chi đoàn...', res => {
    if (!res || !res.success) { const _m = (res && (res.message || res.error)) || 'Không tải được Bảng xếp hạng.'; showToast(_m, 'err'); const _w = document.getElementById('rkTableWrap'); if (_w) _w.innerHTML = `<div class="warn-box text-center" style="padding:16px;"><div style="font-weight:700;margin-bottom:8px;">${esc(_m)}</div><div class="flex-wrap" style="justify-content:center;gap:6px;"><button type="button" class="btn btn-primary btn-sm" onclick="loadRankingData()">Thử lại</button><button type="button" class="btn btn-outline btn-sm" onclick="if(typeof runConnectionDiagV401==='function')runConnectionDiagV401()">Chẩn đoán kết nối</button></div></div>`; return; }
    APP.liveRankingData = res;
    document.getElementById('rkFormulaBanner').innerHTML = `<b>${esc(res.titleLabel)}</b> — ${esc(res.formulaNote || '')}${res.activeWeeksCount > 1 ? ` • <b>${res.activeWeeksCount} tuần thực học</b>` : ''}`;
    const lockBtn = document.getElementById('btnLockWeekRank');
    const exclBtn = document.getElementById('btnExcludeWeekRank');
    if (APP.user && APP.user.role === 'ADMIN' && payload.periodType === 'WEEK') {
      const isLk = !!(APP.lockedWeeks[payload.week] && APP.lockedWeeks[payload.week].locked);
      lockBtn.classList.remove('hidden'); lockBtn.textContent = isLk ? 'Mở khóa tuần' : 'Khóa tuần';
      if (exclBtn) {
        exclBtn.classList.remove('hidden');
        exclBtn.textContent = res.isExcluded ? 'Mở lại xét tuần' : 'Không xét tuần';
      }
    } else {
      lockBtn.classList.add('hidden');
      if (exclBtn) exclBtn.classList.add('hidden');
    }
    if (res.isExcluded) {
      if (APP.rankingChart) { APP.rankingChart.destroy(); APP.rankingChart = null; }
      const chBox = document.getElementById('rankChartCanvas')?.closest('.chart-card-box');
      if (chBox) chBox.classList.add('hidden');
      document.getElementById('rkTableWrap').innerHTML = `
        <div class="v402-excl-card">
          <div class="v402-excl-badge">Không xét thi đua</div>
          <div class="v402-excl-title">${esc(res.titleLabel)} — ${esc(res.excludeReason || 'Tuần kiểm tra đánh giá')}</div>
          <div class="v402-excl-sub">Điểm số và thứ hạng tuần này không tính vào Điểm trung bình Học kỳ và Năm học.</div>
          ${res.latestActiveWeek ? `<button type="button" class="btn btn-primary btn-sm mt-2" onclick="document.getElementById('rkWeek').value='${esc(res.latestActiveWeek)}';loadRankingData();">Xem BXH ${esc(res.latestActiveWeek)} (gần nhất)</button>` : ''}
        </div>`;
      return;
    }
    const chBoxShow = document.getElementById('rankChartCanvas')?.closest('.chart-card-box');
    if (chBoxShow) chBoxShow.classList.remove('hidden');
    renderRankingChart(res); renderRankingTable(res);
  });
}

function hexToRgbArr(hex) { const h = hex.replace('#', ''); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; }
function sampleColorRamp(stops, t) {
  const sc = Math.max(0, Math.min(1, t)) * (stops.length - 1), idx = Math.min(stops.length - 2, Math.floor(sc)), f = sc - idx;
  const c1 = hexToRgbArr(stops[idx]), c2 = hexToRgbArr(stops[idx + 1]);
  const r = Math.round(c1[0] + (c2[0] - c1[0]) * f), g = Math.round(c1[1] + (c2[1] - c1[1]) * f), b = Math.round(c1[2] + (c2[2] - c1[2]) * f);
  return { r, g, b, solid: `rgb(${r},${g},${b})` };
}
function getThemeChartPaletteV335(themeCls) {
  const map = {
    'theme-youth':    { stops: ['#1D4ED8', '#2563EB', '#0EA5E9', '#38BDF8', '#F59E0B', '#FB7185'], dark: false },
    'theme-berry':    { stops: ['#BE185D', '#EC4899', '#A855F7', '#C084FC', '#FB923C', '#F43F5E'], dark: false },
    'theme-titanium': { stops: ['#0F172A', '#1E293B', '#475569', '#64748B', '#F97316', '#DC2626'], dark: false },
    'theme-prism':    { stops: ['#7C3AED', '#3B82F6', '#06B6D4', '#10B981', '#F59E0B', '#F43F5E'], dark: false },
    'theme-calm':     { stops: ['#065F46', '#059669', '#10B981', '#38BDF8', '#F59E0B', '#FB7185'], dark: false },
    'theme-gaming':   { stops: ['#00F0FF', '#00D2FF', '#3B82F6', '#A855F7', '#E879F9', '#FF2A85'], dark: true }
  };
  return map[themeCls] || map['theme-youth'];
}
function buildSmoothChartColorsV335(ctx, count) {
  const pal = getThemeChartPaletteV335(APP.currentTheme), h = (ctx && ctx.canvas) ? ctx.canvas.height : 280;
  const fills = [], borders = [], total = Math.max(1, count - 1);
  for (let i = 0; i < count; i++) {
    const c = sampleColorRamp(pal.stops, i / total);
    if (ctx) { const grad = ctx.createLinearGradient(0, 0, 0, h); grad.addColorStop(0, `rgba(${c.r},${c.g},${c.b},${pal.dark ? 0.98 : 0.95})`); grad.addColorStop(1, `rgba(${c.r},${c.g},${c.b},${pal.dark ? 0.42 : 0.56})`); fills.push(grad); }
    else fills.push(c.solid);
    borders.push(`rgba(${c.r},${c.g},${c.b},${pal.dark ? 1 : 0.85})`);
  }
  return { fills, borders, dark: pal.dark };
}
function updateRankingChartThemeSmooth() {
  if (!APP.rankingChart || !APP.liveRankingData) return;
  const chart = APP.rankingChart, sty = buildSmoothChartColorsV335(chart.ctx, (APP.liveRankingData.rows || []).length);
  chart.data.datasets[0].backgroundColor = sty.fills; chart.data.datasets[0].borderColor = sty.borders;
  chart.data.datasets[0].borderWidth = sty.dark ? 1.8 : 0.5;
  chart.options.scales.y.grid.color = sty.dark ? 'rgba(0,240,255,0.16)' : '#E2E8F0';
  chart.options.scales.y.ticks.color = sty.dark ? '#CBD5E1' : '#475569';
  chart.options.scales.x.ticks.color = sty.dark ? '#00F0FF' : '#0F172A';
  chart.options.plugins.legend.labels.color = sty.dark ? '#F8FAFC' : '#0F172A';
  chart.update();
}
function renderRankingChart(res) {
  const canvas = document.getElementById('rankChartCanvas'); if (!canvas || typeof Chart === 'undefined') return;
  if (APP.rankingChart) { APP.rankingChart.destroy(); APP.rankingChart = null; }
  const rows = res.rows || [], ctx = canvas.getContext('2d'), sty = buildSmoothChartColorsV335(ctx, rows.length), isStu = APP.user && APP.user.role === 'HOC_SINH';
  APP.rankingChart = new Chart(ctx, {
    type: 'bar',
    data: { labels: rows.map(r => r.lop), datasets: [{ label: res.rankingMethod === 'AVG' ? 'Điểm TB Chi đoàn' : 'Tổng điểm Chi đoàn', data: rows.map(r => Number(r.tong) || 0), backgroundColor: sty.fills, borderColor: sty.borders, borderWidth: sty.dark ? 1.8 : 0.5, borderRadius: sty.dark ? 4 : 8, borderSkipped: false }] },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: true, labels: { color: sty.dark ? '#F8FAFC' : '#0F172A', font: { weight: 'bold' } } } },
      scales: { y: { min: res.chartSuggestedMin, suggestedMax: res.chartSuggestedMax, grid: { color: sty.dark ? 'rgba(0,240,255,0.16)' : '#E2E8F0' }, ticks: { color: sty.dark ? '#CBD5E1' : '#475569' } }, x: { grid: { display: false }, ticks: { color: sty.dark ? '#00F0FF' : '#0F172A', font: { weight: 'bold', size: 11 } } } },
      onClick: (_, els) => { if (!isStu && els && els.length && rows[els[0].index]) openClassDrilldown(rows[els[0].index].lop); }
    }
  });
}
function buildClassErrorMicroBadges(b) {
  b = b || {}; const kp = Number(b.vangKP) || 0, late = Number(b.diTre) || 0, cp = Number(b.vangCP) || 0;
  const other = (Number(b.tacPhong) || 0) + (Number(b.noiQuy) || 0) + (Number(b.atgtNang) || 0) + (Number(b.khac) || 0), tags = [];
  if (kp > 0) tags.push(`<span class="err-tag et-kp">KP/BT: ${kp}</span>`);
  if (late > 0) tags.push(`<span class="err-tag et-late">Trễ: ${late}</span>`);
  if (cp > 0) tags.push(`<span class="err-tag et-cp">CP: ${cp}</span>`);
  if (other > 0) tags.push(`<span class="err-tag et-other">Lỗi khác: ${other}</span>`);
  return `<div class="err-micro-strip">${tags.length ? tags.join('') : '<span class="err-tag et-clean">Không phát sinh lỗi</span>'}</div>`;
}
function renderRankingTable(res) {
  const rows = res.rows || [], isPeriodAvg = res.rankingMethod === 'AVG', isStu = APP.user && APP.user.role === 'HOC_SINH';
  const compHead = res.compareLabel || (isPeriodAvg ? 'Tổng cộng dồn' : 'Ghi chú');
  document.getElementById('rkTableWrap').innerHTML = `<table class="tbl"><thead><tr>
    <th>Hạng</th><th>Chi đoàn &amp; Lỗi phổ biến</th><th>GVCN</th><th>Cộng &amp; Tiết (PA1)</th>
    <th>Điểm trừ</th><th>${isPeriodAvg ? 'Điểm TB' : 'Tổng điểm'}</th><th>${esc(compHead)}</th><th>Xếp loại</th>${isStu ? '' : '<th>Chi tiết</th>'}
  </tr></thead><tbody>` +
  rows.map(r => {
    const isTop5 = r.hang <= 5, rowCls = (isTop5 ? 'rk-row rk-top5' : (r.xepLoai === 'Hoàn thành nhiệm vụ' ? 'rk-row rk-warn-row' : 'rk-row')) + (isStu ? ' no-click' : '');
    const xlCls = r.xepLoai.indexOf('xuất sắc') >= 0 ? 'pill-green' : (r.xepLoai.indexOf('tốt') >= 0 ? 'pill-blue' : 'pill-amber');
    let diffHtml = '—';
    if (r.scoreDiff !== null && r.scoreDiff !== undefined) diffHtml = `<div class="${r.scoreDiff >= 0 ? 'text-ok' : 'text-err'}">${r.scoreDiff > 0 ? '+' : ''}${r.scoreDiff}đ</div><span class="pill ${r.rankDiff >= 0 ? 'pill-green' : 'pill-red'}" style="font-size:10.5px;">${r.rankDiff > 0 ? '▲ +' + r.rankDiff : (r.rankDiff < 0 ? '▼ ' + Math.abs(r.rankDiff) : '—')}</span>`;
    else if (isPeriodAvg && r.tongCongDon) diffHtml = `<b>${Math.round(r.tongCongDon)}đ</b><div class="text-muted">(${r.weeksCount} tuần)</div>`;
    return `<tr class="${rowCls}" ${isStu ? '' : `onclick="openClassDrilldown('${esc(r.lop)}')"`}>
      <td><b style="font-size:14.5px;color:${isTop5 ? 'var(--ok)' : 'var(--primary-dark)'};">#${r.hang}</b></td>
      <td><b style="font-size:14.5px;color:var(--primary-dark);">${esc(r.lop)}</b>${buildClassErrorMicroBadges(r.errBuckets)}</td>
      <td style="font-size:12px;">${esc(r.gvcn)}</td>
      <td><span class="text-ok">+${r.diemCong || 0}</span><div class="text-muted" style="font-size:11.5px;">Tiết: ${r.diemTietHoc || 0} ${r.lessonNoteTag ? '(' + esc(r.lessonNoteTag) + ')' : ''}</div>${r.thuong100Tot > 0 ? `<div class="text-ok" style="font-size:11px;">+${r.thuong100Tot}đ (100%T)</div>` : ''}</td>
      <td class="${(r.diemTru || 0) < 0 ? 'text-err' : 'text-muted'}">${r.diemTru || 0}</td>
      <td><b style="font-size:15px;color:var(--primary-dark);">${r.tong}</b></td>
      <td>${diffHtml}</td><td><span class="pill ${xlCls}">${esc(r.xepLoai)}</span></td>
      ${isStu ? '' : `<td><button type="button" class="btn btn-outline btn-sm" onclick="event.stopPropagation();openClassDrilldown('${esc(r.lop)}');">Xem ›</button></td>`}
    </tr>`;
  }).join('') + `</tbody></table>`;
}
function toggleCurrentRankWeekLock() {
  const wk = document.getElementById('rkWeek').value, curLk = !!(APP.lockedWeeks[wk] && APP.lockedWeeks[wk].locked);
  openFinalConfirm(curLk ? 'Mở khóa tuần' : 'Khóa sổ tuần', `<div class="warn-box">Xác nhận ${curLk ? 'mở khóa' : 'khóa sổ'} <b>${esc(wk)}</b>?</div>`, () => {
    runServer('toggleWeekLockByAdmin', [{ userRole: APP.user.role, userName: APP.user.name, week: wk, locked: !curLk }], 'Đang cập nhật khóa tuần...', res => {
      showToast((res && res.message) || 'Hoàn tất.', (res && res.success) ? 'ok' : 'err');
      if (res && res.lockedWeeks) { APP.lockedWeeks = res.lockedWeeks; loadRankingData(); }
    });
  });
}

function normActorV39(s) { let t = String(s || '').trim().replace(/\s*[•|]\s*.*$/, '').replace(/\s*\([^)]*\)\s*$/, '').trim(); if (t.indexOf(' - ') !== -1) t = t.split(' - ').pop().trim(); return normVN(t); }
function canProposeScoreActionV39(rowCls, rowActor, isLocked) {
  if (!APP.user || APP.user.role === 'HOC_SINH') return false;
  if (APP.user.role === 'ADMIN') return true;
  if (isLocked) return false;
  if (APP.user.scope === 'ALL' || APP.user.scope === rowCls) return true;
  const myK = normActorV39(APP.user.name), recK = normActorV39(rowActor);
  return myK !== '' && myK === recK;
}
function openClassDrilldown(cls) {
  if (APP.user && APP.user.role === 'HOC_SINH') return;
  APP.currentDrilldownClass = cls;
  const payload = Object.assign({ className: cls, userRole: APP.user ? APP.user.role : '' }, getRankFilterPayload());
  runServer('getClassDrilldownDetail', [payload], `Đang tải chi tiết Chi đoàn ${cls}...`, res => {
    if (!res || !res.success) { showToast((res && res.message) || 'Lỗi tải chi tiết.', 'err'); return; }
    APP.drilldownData = res; renderDrilldownModalBody(); openModal('modalDrilldown');
  });
}
function renderDrilldownModalBody() {
  const res = APP.drilldownData; if (!res) return;
  const cls = res.className, s = res.rankSummary || { hang: '-', tong: 0, diemCong: 0, diemTru: 0, xepLoai: '-' };
  const isAdmin = APP.user && APP.user.role === 'ADMIN', colRecs = (res.records || []).filter(r => r.isCollective), groups = res.studentGroups || [];
  document.getElementById('ddTitle').textContent = `Chi tiết Chi đoàn ${cls} — ${res.periodLabel} (Hạng #${s.hang} • ${s.tong}đ)`;
  const top3Html = (res.top3Recurring && res.top3Recurring.length) ? `<div class="psych-banner mb-2" style="font-size:12px;"><b>Gợi ý Sinh hoạt lớp (Top lỗi lặp):</b> ${res.top3Recurring.map(x => `${esc(x.label)} (<b>${x.count}</b>)`).join(' • ')}</div>` : '';

  Object.keys(DD_ROW_MAP).forEach(k => delete DD_ROW_MAP[k]);
  let ddSeq = 0;

  const makeAct = r => {
    if (!r.isSynthetic && r.rowIdx >= 5 && canProposeScoreActionV39(cls, r.nguoiGhi, r.locked)) {
      const k = 'DD_' + (++ddSeq);
      DD_ROW_MAP[k] = {
        rowIdx: r.rowIdx, hoTen: r.hoTen, maHS: r.maHS, maLoi: r.maLoi,
        detail: r.detail, diem: r.diem, dateVN: r.dateVN,
        fp: { dateVN: r.dateVN, weekStr: r.week, lop: cls, hoTen: r.hoTen, maHS: r.maHS, maLoi: r.maLoi, diem: r.diem }
      };
      return `<div class="icon-act-group">
        <button type="button" class="icon-btn icon-btn-edit" title="${isAdmin ? 'Sửa trực tiếp' : 'Gửi Admin duyệt sửa'}" onclick="openEditFromDrilldownV397('${k}')">${ICON_EDIT_SVG}</button>
        <button type="button" class="icon-btn icon-btn-del" title="${isAdmin ? 'Chuyển Thùng rác' : 'Gửi Admin duyệt xóa'}" onclick="deleteFromDrilldownV397('${k}')">${ICON_DEL_SVG}</button>
      </div>`;
    }
    return '<span class="text-muted">—</span>';
  };

  let rowsHtml = '', stt = 0;
  if (colRecs.length) {
    stt++; const cp = colRecs.filter(x => x.diem > 0).reduce((a, b) => a + b.diem, 0), cm = colRecs.filter(x => x.diem < 0).reduce((a, b) => a + b.diem, 0), cn = cp + cm;
    colRecs.forEach((r, idx) => {
      rowsHtml += `<tr class="dd-col-row">${idx === 0 ? `<td rowspan="${colRecs.length}" class="dd-col-merged"><b>${stt}</b></td><td rowspan="${colRecs.length}" class="dd-col-merged"><b>Tập thể ${esc(cls)}</b><div class="text-muted" style="font-size:11px;">Thứ 2 → Thứ 7</div></td>` : ''}<td><b>${esc(r.thu || r.dateVN)}</b><div class="text-muted" style="font-size:11px;">${esc(r.dateVN)}</div></td><td><span class="pill pill-cyan">${esc(r.maLoi)}</span> ${esc(r.detail)} <b>(${r.diem > 0 ? '+' : ''}${r.diem}đ)</b></td><td style="font-size:11.5px;">${esc(r.nguoiGhi)}</td>${idx === 0 ? `<td rowspan="${colRecs.length}" class="dd-col-merged text-ok">+${cp}</td><td rowspan="${colRecs.length}" class="dd-col-merged text-err">${cm}</td><td rowspan="${colRecs.length}" class="dd-col-merged"><b>${cn >= 0 ? '+' : ''}${cn}đ</b></td>` : ''}<td>${makeAct(r)}</td></tr>`;
    });
  }
  groups.forEach(g => {
    stt++; const rs = Math.max(1, g.rows.length);
    g.rows.forEach((r, idx) => {
      rowsHtml += `<tr>${idx === 0 ? `<td rowspan="${rs}"><b>${stt}</b></td><td rowspan="${rs}"><b>${esc(g.hoTen)}</b><div class="text-muted" style="font-size:11px;">${esc(g.maHS)}</div></td>` : ''}<td>${esc(r.dateVN)}<div class="text-muted" style="font-size:11px;">${esc(r.timeStr || '')}</div></td><td><span class="pill pill-cyan">${esc(r.maLoi)}</span> ${esc(r.detail)} <b class="${r.diem < 0 ? 'text-err' : 'text-ok'}">(${r.diem > 0 ? '+' : ''}${r.diem}đ)</b></td><td style="font-size:11.5px;">${esc(r.nguoiGhi)}</td>${idx === 0 ? `<td rowspan="${rs}" class="text-ok">${g.plus > 0 ? ('+' + g.plus) : '0'}</td><td rowspan="${rs}" class="${g.minus < 0 ? 'text-err' : 'text-muted'}">${g.minus}</td><td rowspan="${rs}"><b class="${g.net > 0 ? 'text-ok' : (g.net < 0 ? 'text-err' : '')}">${g.net > 0 ? '+' : ''}${g.net}đ</b></td>` : ''}<td>${makeAct(r)}</td></tr>`;
    });
  });

  document.getElementById('ddBody').innerHTML =
    `<div class="stat-grid"><div class="stat-card sc-rank"><div class="stat-val">#${s.hang}/25</div><div class="stat-lbl">Thứ hạng</div></div><div class="stat-card sc-plus"><div class="stat-val">+${s.diemCong || 0}đ</div><div class="stat-lbl">Cộng &amp; Tiết PA1</div></div><div class="stat-card sc-minus"><div class="stat-val">${s.diemTru || 0}đ</div><div class="stat-lbl">Tổng Điểm trừ</div></div><div class="stat-card sc-total"><div class="stat-val">${s.tong}đ</div><div class="stat-lbl">Tổng / ĐTB</div></div></div>` +
    top3Html + `<div class="flex-between mb-2"><span class="text-muted">Gộp theo từng học sinh • Xếp tổng điểm từ <b>cao xuống thấp</b></span><button type="button" class="btn btn-cyan btn-sm" onclick="exportCurrentDrilldownA4()">Xuất Báo cáo A4 (Gộp ô)</button></div>` +
    `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>#</th><th>Tập thể / Học sinh</th><th>Ngày/Giờ</th><th>Nội dung cụ thể</th><th>Người ghi</th><th>Cộng</th><th>Trừ</th><th>Tổng</th><th>${isAdmin ? 'Sửa/Xóa' : 'Đề nghị'}</th></tr></thead><tbody>${rowsHtml || '<tr><td colspan="9" class="text-center text-muted">Không phát sinh bản ghi.</td></tr>'}</tbody></table></div>`;
}
function openEditFromDrilldownV397(k) {
  const it = DD_ROW_MAP[k]; if (!it) return;
  openEditScoreModal(it.rowIdx, `${it.hoTen} — [${it.maLoi}] (${it.dateVN})`, it.diem, it.detail, it.fp);
}
function deleteFromDrilldownV397(k) {
  const it = DD_ROW_MAP[k]; if (!it) return;
  deleteScoreRecordQuick(it.rowIdx, it.hoTen, it.fp);
}
function deleteScoreRecordQuick(rowIdx, hoTen, fpOpt) {
  openActionReasonModal({
    title: 'Xóa bản ghi điểm', message: `Bản ghi xóa của <b>${esc(hoTen)}</b> sẽ chuyển vào <b>Thùng rác</b> (có thể khôi phục trong 30 ngày).`,
    label: 'Lý do xóa bản ghi', placeholder: 'VD: Ghi nhầm học sinh / đã đối soát lại...', btnText: 'Xác nhận',
    onConfirm: reason => {
      runServer('editOrDeleteScoreRecord', [{ userRole: APP.user.role, userName: APP.user.name, userScope: APP.user.scope, rowIdx, origFingerprint: fpOpt || null, action: 'DELETE', reason: reason || 'Đề nghị xóa bản ghi nhầm' }], 'Đang xử lý...', res => {
        showToast((res && res.message) || 'Lỗi.', (res && res.success) ? 'ok' : 'err');
        if (res && res.success) {
          if (typeof refreshServerTrashCountV396 === 'function') refreshServerTrashCountV396();
          if (APP.currentDrilldownClass) openClassDrilldown(APP.currentDrilldownClass);
          loadRankingData();
        }
      });
    }
  });
}
function exportCurrentDrilldownA4() { if (APP.currentDrilldownClass) exportDocA4('SINGLE_CLASS', Object.assign({ className: APP.currentDrilldownClass }, getRankFilterPayload())); }

function loadBrightStarsData() {
  runServer('getWhereAreYouAndBrightStars', [{
    userRole: APP.user ? APP.user.role : 'HOC_SINH', periodType: document.getElementById('stPeriod').value,
    week: document.getElementById('stWeek').value, date: isoToVN(document.getElementById('stDate').value),
    month: document.getElementById('stMonth').value, fromWeek: document.getElementById('stFromW').value,
    toWeek: document.getElementById('stToW').value, className: document.getElementById('stClass').value
  }], 'Đang tải Gương sáng & Tiến bộ...', res => { if (res && res.success) { APP.brightStarsData = res; renderBrightStarsTables(); } });
}
function renderBrightStarsTables() {
  const res = APP.brightStarsData; if (!res) return;
  const q = normVN(document.getElementById('stSearchName').value), pBox = document.getElementById('stPersonalBox');
  if (q && !res.privacyProtected) {
    const m = (res.allPersonal || []).filter(s => normVN(s.hoTen + ' ' + s.maHS).indexOf(q) >= 0).slice(0, 6);
    pBox.classList.remove('hidden');
    pBox.innerHTML = m.length ? m.map(x => `<div><b>${esc(x.hoTen)} (${esc(x.lop)})</b>: Cộng <b class="text-ok">+${x.plus}</b> · Trừ <b class="text-err">${x.minus}</b> · Ròng <b>${x.net > 0 ? '+' : ''}${x.net}đ</b></div>`).join('') : 'Không tìm thấy học sinh phù hợp.';
  } else pBox.classList.add('hidden');
  document.getElementById('stBrightWrap').innerHTML = `<table class="tbl"><thead><tr><th>Hạng</th><th>Lớp</th><th>Họ và tên</th><th>Điểm cộng</th><th>Điểm ròng</th><th>Thành tích nổi bật</th></tr></thead><tbody>` + ((res.brightStars || []).map(s => `<tr class="${s.isWinner ? 'rk-top5' : ''}"><td><b>#${s.rank}</b></td><td><b>${esc(s.lop)}</b></td><td><b>${esc(s.hoTen)}</b></td><td class="text-ok">+${s.plus}</td><td class="text-ok">+${s.net}đ</td><td style="font-size:12px;">${esc(s.reasonsText)}</td></tr>`).join('') || '<tr><td colspan="6" class="text-center text-muted">Chưa có gương sáng trong kỳ.</td></tr>') + `</tbody></table>`;
  const imp = res.improvedStars || [];
  document.getElementById('v38ImprovedWrap').innerHTML = !imp.length ? '' : `<h4 style="margin:10px 0 6px;color:var(--primary-dark);">Gương sáng Tiến bộ (${imp.length} HS vượt khó không lỗi tuần này)</h4><div class="tbl-wrap"><table class="tbl"><thead><tr><th>STT</th><th>Lớp</th><th>Họ và tên</th><th>Bước tiến nổi bật</th></tr></thead><tbody>` + imp.map((x, i) => `<tr class="rk-top5"><td>${i + 1}</td><td><b>${esc(x.lop)}</b></td><td><b>${esc(x.hoTen)}</b></td><td class="text-ok">${esc(x.note)}</td></tr>`).join('') + `</tbody></table></div>`;
  document.getElementById('stBreakWrap').innerHTML = res.privacyProtected ? '<div class="info-box">Theo Nghị định 13/2023/NĐ-CP về bảo vệ dữ liệu cá nhân học sinh, danh sách rèn luyện chỉ hiển thị cho GVCN và Ban Chấp hành Đoàn trường.</div>' : `<table class="tbl"><thead><tr><th>STT</th><th>Lớp</th><th>Họ và tên</th><th>Điểm ròng</th><th>Nội dung cần khắc phục</th></tr></thead><tbody>` + ((res.breakthrough || []).map(s => `<tr><td>${s.stt}</td><td><b>${esc(s.lop)}</b></td><td><b>${esc(s.hoTen)}</b></td><td class="text-err">${s.net}đ</td><td style="font-size:12px;">${esc(s.reasonsText)}</td></tr>`).join('') || '<tr><td colspan="5" class="text-center text-muted">Không có học sinh vi phạm âm điểm.</td></tr>') + `</tbody></table>`;
}
function onProgressMainWeekChange() { const n = parseInt(String(document.getElementById('prWeek').value).replace(/\D/g, ''), 10) || 16; if (n > 1) document.getElementById('prCompareW').value = 'Tuần ' + (n - 1); loadProgressData(); }
function loadProgressData() {
  runServer('getProgressComparisonData', [{ periodType: document.getElementById('prPeriod').value, week: document.getElementById('prWeek').value, compareWeek: document.getElementById('prCompareW').value, fromWeek: document.getElementById('prFromW').value, toWeek: document.getElementById('prToW').value }], 'Đang phân tích tiến bộ 25 Chi đoàn...', res => {
    if (!res || !res.success) { const _m = (res && (res.message || res.error)) || 'Không tải được Tiến bộ 25 Chi đoàn.'; showToast(_m, 'err'); const _w = document.getElementById('prTableWrap'); if (_w) _w.innerHTML = `<div class="warn-box text-center" style="padding:16px;"><div style="font-weight:700;margin-bottom:8px;">${esc(_m)}</div><div class="flex-wrap" style="justify-content:center;gap:6px;"><button type="button" class="btn btn-primary btn-sm" onclick="loadProgressData()">Thử lại</button><button type="button" class="btn btn-outline btn-sm" onclick="if(typeof runConnectionDiagV401==='function')runConnectionDiagV401()">Chẩn đoán kết nối</button></div></div>`; return; }
    if (res.isExcluded || res.noDataWeek) {
      document.getElementById('prTableWrap').innerHTML = `
        <div class="v402-excl-card">
          <div class="v402-excl-badge">${res.isExcluded ? 'Không xét thi đua' : 'Chưa phát sinh dữ liệu'}</div>
          <div class="v402-excl-title">${esc(res.titleLabel)} ${res.excludeReason ? ('— ' + esc(res.excludeReason)) : 'chưa có dữ liệu điểm để so sánh tiến bộ'}</div>
          <div class="v402-excl-sub">Hệ thống tự động tạm khóa nhãn Bứt phá / Chấn chỉnh để đảm bảo độ chính xác thống kê.</div>
          ${res.latestActiveWeek ? `<button type="button" class="btn btn-primary btn-sm mt-2" onclick="document.getElementById('prWeek').value='${esc(res.latestActiveWeek)}';onProgressMainWeekChange();">So sánh ${esc(res.latestActiveWeek)} gần nhất</button>` : ''}
        </div>`;
      return;
    }
    document.getElementById('prTableWrap').innerHTML = `<table class="tbl"><thead><tr><th>Hạng</th><th>Lớp</th><th>Kỳ này</th><th>Đối chiếu (${esc(res.compareTitle)})</th><th>Chênh điểm</th><th>Đổi bậc</th><th>Xu hướng</th></tr></thead><tbody>` + (res.rows || []).map(r => `<tr class="${r.hang <= 5 ? 'rk-top5' : ''}"><td><b>#${r.hang}</b></td><td><b>${esc(r.lop)}</b><div class="text-muted">${esc(r.gvcn)}</div></td><td><b>${r.tong}đ</b></td><td>${r.prevTong !== null ? `${r.prevTong}đ (H#${r.prevHang})` : '—'}</td><td class="${r.scoreDiff >= 0 ? 'text-ok' : 'text-err'}">${r.scoreDiff > 0 ? '+' : ''}${r.scoreDiff}đ</td><td><b>${r.rankDiff > 0 ? '▲ +' + r.rankDiff : (r.rankDiff < 0 ? '▼ ' + Math.abs(r.rankDiff) : '—')}</b></td><td><span class="pill ${r.scoreDiff >= 0 ? 'pill-green' : 'pill-amber'}">${esc(r.trend)}</span></td></tr>`).join('') + `</tbody></table>`;
  });
}
function loadLessonAuditData(isManualChange) {
  APP.laStatusFilter = 'ALL';
  const stdSel = document.getElementById('laStdSessions');
  runServer('getLessonAuditOnlyV29', [{ periodType: document.getElementById('laPeriod').value, week: document.getElementById('laWeek').value, date: isoToVN(document.getElementById('laDate').value), month: document.getElementById('laMonth').value, fromWeek: document.getElementById('laFromW').value, toWeek: document.getElementById('laToW').value, useManualExpected: !!isManualChange, expectedPerWeek: Math.max(2, Math.min(6, Number(stdSel ? stdSel.value : 6) || 6)) }], 'Đang kiểm toán Xếp loại Tiết học...', res => {
    if (!res || !res.success) { const _m = (res && (res.message || res.error)) || 'Không tải được Kiểm toán Tiết học.'; showToast(_m, 'err'); const _w = document.getElementById('laTableWrap'); if (_w) _w.innerHTML = `<div class="warn-box text-center" style="padding:16px;"><div style="font-weight:700;margin-bottom:8px;">${esc(_m)}</div><div class="flex-wrap" style="justify-content:center;gap:6px;"><button type="button" class="btn btn-primary btn-sm" onclick="loadLessonAuditData()">Thử lại</button><button type="button" class="btn btn-outline btn-sm" onclick="if(typeof runConnectionDiagV401==='function')runConnectionDiagV401()">Chẩn đoán kết nối</button></div></div>`; return; }
    APP.lessonAuditData = res; const sm = res.summary || {};
    const ban = document.getElementById('laScopeBanner'); ban.classList.remove('hidden');
    if (stdSel && !isManualChange && res.expectedSessions >= 2 && res.expectedSessions <= 6 && res.periodType === 'WEEK') stdSel.value = String(res.expectedSessions);
    ban.innerHTML = res.isExcluded
      ? `<span class="v402-excl-badge" style="margin-right:6px;">Không xét thi đua</span> <b>${esc(res.scopeLabel || res.week)}</b> — ${esc(res.excludeReason || 'Tuần kiểm tra đánh giá')}`
      : `<b>Phạm vi:</b> ${esc(res.scopeLabel || res.week)} | <b>Chuẩn buổi:</b> ${res.expectedSessions} buổi | <b>PA1:</b> ${sm.pa1Target || 29} tiết (Thưởng 100%T: +${sm.bonus100Val || 10}đ)`;
    renderLessonAuditFilterCards(); renderLessonAuditTable();
  });
}
function setLaStatusFilter(code) { APP.laStatusFilter = APP.laStatusFilter === code ? 'ALL' : code; renderLessonAuditFilterCards(); renderLessonAuditTable(); }
function renderLessonAuditFilterCards() {
  const sm = (APP.lessonAuditData && APP.lessonAuditData.summary) || { okCnt: 0, partialCnt: 0, missingCnt: 0, errorCnt: 0 }, f = APP.laStatusFilter;
  document.getElementById('laStatusStrip').innerHTML =
    `<div class="la-filter-card ${f === 'OK' ? 'active' : ''}" onclick="setLaStatusFilter('OK')"><div class="la-filter-num text-ok">${sm.okCnt}</div><div class="la-filter-lbl"><span class="st-dot dot-ok"></span> Đủ tiến độ</div></div>` +
    `<div class="la-filter-card ${f === 'PARTIAL' ? 'active' : ''}" onclick="setLaStatusFilter('PARTIAL')"><div class="la-filter-num text-warn">${sm.partialCnt}</div><div class="la-filter-lbl"><span class="st-dot dot-partial"></span> Thiếu tiến độ</div></div>` +
    `<div class="la-filter-card ${f === 'MISSING' ? 'active' : ''}" onclick="setLaStatusFilter('MISSING')"><div class="la-filter-num" style="color:var(--muted);">${sm.missingCnt}</div><div class="la-filter-lbl"><span class="st-dot dot-missing"></span> Chưa cập nhật</div></div>` +
    `<div class="la-filter-card ${f === 'ERROR' ? 'active' : ''}" onclick="setLaStatusFilter('ERROR')"><div class="la-filter-num text-err">${sm.errorCnt}</div><div class="la-filter-lbl"><span class="st-dot dot-error"></span> Sai lệch</div></div>`;
}
function renderLessonAuditTable() {
  const res = APP.lessonAuditData; if (!res) return;
  const isAdmin = APP.user && APP.user.role === 'ADMIN', rows = (res.rows || []).filter(r => APP.laStatusFilter === 'ALL' || r.statusCode === APP.laStatusFilter);
  document.getElementById('laTableWrap').innerHTML = `<table class="tbl"><thead><tr><th>Lớp</th><th>Thành viên BCS cập nhật</th><th>Tiến độ buổi / Thiếu</th><th>Tiết học &amp; PA1</th><th>Vắng (CP/KP)</th><th>Trạng thái</th><th>Ghi chú</th>${isAdmin ? '<th>Duyệt</th>' : ''}</tr></thead><tbody>` +
    (rows.map(r => {
      const pCls = r.statusCode === 'OK' ? 'pill-green' : (r.statusCode === 'PARTIAL' ? 'pill-amber' : (r.statusCode === 'ERROR' ? 'pill-red' : 'pill-cyan'));
      return `<tr><td><b>${esc(r.lop)}</b><div class="text-muted" style="font-size:11px;">${esc(r.gvcn)}</div></td><td style="font-size:12px;">${esc(r.updatersText || '—')}</td><td><b>${r.sessionsCount}/${r.expectedSessions}</b> <span class="pill pill-blue" style="font-size:10.5px;">${r.completionPct}%</span><div class="text-muted" style="font-size:11px;">${esc(r.missingDaysText || '')}</div></td><td><b>${r.totalLessons}/${r.stdLessons}t → <span class="text-ok">${r.pa1Score}đ</span></b>${r.pa1Diff ? ` (${r.pa1Diff > 0 ? '+' : ''}${r.pa1Diff})` : ''}${r.bonus100 ? `<div class="text-ok" style="font-size:11px;">+${r.bonus100}đ (100%T)</div>` : ''}</td><td style="font-size:12px;">${r.vangCP} CP / <span class="${r.vangKP > 0 ? 'text-err' : ''}">${r.vangKP} KP</span></td><td><span class="pill ${pCls}">${esc(r.statusLabel)}</span></td><td style="font-size:11.5px;">${esc(r.psychNote)}</td>${isAdmin ? `<td><button type="button" class="btn btn-ok btn-sm" onclick="verifyLessonClassAdmin('${esc(r.lop)}','${esc(res.week)}')">Duyệt</button></td>` : ''}</tr>`;
    }).join('') || '<tr><td colspan="8" class="text-center text-muted">Không có Chi đoàn nào thuộc trạng thái đang lọc.</td></tr>') + `</tbody></table>`;
}
function triggerRunWeekendPa1FromAudit() {
  const w = document.getElementById('laWeek').value || APP.currentWeek;
  openFinalConfirm('Chốt Quy đổi PA1', `<div class="info-box">Chốt Quy đổi PA1 (tự thích ứng tuần nghỉ lễ) và Thưởng 100% Tiết Tốt cho 25 lớp trong <b>${esc(w)}</b>?</div>`, () => {
    runServer('runWeekendLessonNormalizationBatchV30', [{ userRole: APP.user.role, userName: APP.user.name, week: w }], 'Đang chốt PA1...', res => { showToast((res && res.message) || 'Hoàn tất.', (res && res.success) ? 'ok' : 'err'); if (res && res.success) loadLessonAuditData(); });
  });
}
function verifyLessonClassAdmin(cls, weekStr) { runServer('verifyWeeklyLessonByAdmin', [{ userRole: APP.user.role, adminName: APP.user.name, className: cls, week: weekStr }], 'Đang xác thực SĐB...', res => { showToast((res && res.message) || 'Hoàn tất.', (res && res.success) ? 'ok' : 'err'); if (res && res.success) loadLessonAuditData(); }); }
function loadBcsWorkloadData() {
  runServer('getBcsWorkloadOnlyV29', [{ periodType: document.getElementById('bwPeriod').value, week: document.getElementById('bwWeek').value, date: isoToVN(document.getElementById('bwDate').value), month: document.getElementById('bwMonth').value, fromWeek: document.getElementById('bwFromW').value, toWeek: document.getElementById('bwToW').value, className: document.getElementById('bwClass').value, officerGroup: document.getElementById('bwGroup').value }], 'Đang thống kê số lượt thao tác...', res => {
    if (!res || !res.success) { const _m = (res && (res.message || res.error)) || 'Không tải được Khối lượng Sao đỏ & BCS.'; showToast(_m, 'err'); const _w = document.getElementById('bwTableWrap'); if (_w) _w.innerHTML = `<div class="warn-box text-center" style="padding:16px;"><div style="font-weight:700;margin-bottom:8px;">${esc(_m)}</div><div class="flex-wrap" style="justify-content:center;gap:6px;"><button type="button" class="btn btn-primary btn-sm" onclick="loadBcsWorkloadData()">Thử lại</button><button type="button" class="btn btn-outline btn-sm" onclick="if(typeof runConnectionDiagV401==='function')runConnectionDiagV401()">Chẩn đoán kết nối</button></div></div>`; return; }
    const sm = res.summary || { total: 0, excellent: 0, dualRoleCount: 0, inactive: 0 };
    document.getElementById('bwSummaryStrip').innerHTML = `<div class="stat-card sc-total"><div class="stat-val">${sm.total}</div><div class="stat-lbl">Tổng Sao đỏ &amp; BCS</div></div><div class="stat-card sc-plus"><div class="stat-val">${sm.excellent}</div><div class="stat-lbl">Tích cực xuất sắc</div></div><div class="stat-card sc-rank"><div class="stat-val">${sm.dualRoleCount}</div><div class="stat-lbl">Kiêm nhiệm (gộp)</div></div><div class="stat-card sc-minus"><div class="stat-val">${sm.inactive}</div><div class="stat-lbl">Chưa có lượt</div></div>`;
    document.getElementById('bwTableWrap').innerHTML = `<table class="tbl"><thead><tr><th>#</th><th>Lớp</th><th>Họ và tên &amp; Chức vụ</th><th>Lưu nề nếp</th><th>Tiết học</th><th>Tổng lượt</th><th>Phạm vi (Chạm mở rộng)</th><th>Đánh giá</th></tr></thead><tbody>` +
      (res.rows || []).map((a, i) => {
        const pCls = a.badgeColor === 'green' ? 'pill-green' : (a.badgeColor === 'blue' ? 'pill-blue' : (a.badgeColor === 'cyan' ? 'pill-cyan' : 'pill-amber'));
        return `<tr><td>${i + 1}</td><td><b>${esc(a.lop)}</b></td><td><b>${esc(a.hoTen)}</b>${a.isDualRole ? ' <span class="pill pill-blue" style="font-size:10.5px;">Kiêm nhiệm</span>' : ''}<div class="text-muted" style="font-size:11.5px;">${esc(a.chucVu)}</div></td><td><span class="text-err">${a.errOps || 0}</span> / <span class="text-ok">${(a.bonusOps || 0) + (a.zeroOps || 0)}</span></td><td>${a.lessonOps || 0} buổi</td><td><b class="text-royal" style="font-size:14.5px;">${a.totalActions} lượt</b><div class="text-muted">${a.daysActive} ngày</div></td><td style="font-size:11.5px;"><b>${a.classesCount || 0} lớp</b>${a.classesText ? `<div class="text-muted v396-cls-clamp" onclick="this.classList.toggle('expanded')" title="Chạm để xem hết / thu gọn">${esc(a.classesText)}</div>` : ''}</td><td><span class="pill ${pCls}">${esc(a.rating)}</span><div class="text-muted" style="font-size:11.5px;">${esc(a.psychComment)}</div></td></tr>`;
      }).join('') + `</tbody></table>`;
    const pb = document.getElementById('bwPsychBox'); pb.textContent = res.overallPsychRemark || ''; pb.classList.toggle('hidden', !res.overallPsychRemark);
  });
}

// ============================================================================
// 4. PHÂN HỆ 4: BÁO CÁO NGÀY, CẢNH BÁO GVCN, CHUYÊN CẦN & VNEDU
// ============================================================================
function switchHub4Tab(panelId, btn) {
  document.querySelectorAll('#viewHub4 .tab-btn').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  ['h4Daily', 'h4Gvcn', 'h4AttSum', 'h4Vnedu'].forEach(id => document.getElementById(id).classList.toggle('hidden', id !== panelId));
  if (panelId === 'h4Daily') loadDailyReportData();
  else if (panelId === 'h4Gvcn') loadGvcnWarningsData();
  else if (panelId === 'h4AttSum') loadAttendanceSummaryV32();
  else if (panelId === 'h4Vnedu') loadVnEduSyncPreview();
}
function loadDailyReportData() {
  runServer('getDailyReportData', [{ periodType: document.getElementById('drPeriod').value, date: isoToVN(document.getElementById('drDate').value), week: document.getElementById('drWeek').value, month: document.getElementById('drMonth').value, fromWeek: document.getElementById('drFromW').value, toWeek: document.getElementById('drToW').value, className: document.getElementById('drClass').value, filterType: document.getElementById('drType').value }], 'Đang tải Báo cáo hằng ngày...', res => {
    if (!res || !res.success) return;
    const bar = document.getElementById('drSummaryBar'); bar.classList.remove('hidden');
    bar.innerHTML = `<b>${esc(res.thu)}, ${esc(res.dateVN)}</b> • Tổng: <b>${res.totalRecords}</b> • Cộng: <b class="text-ok">+${res.totalPlus}đ</b> • Trừ: <b class="text-err">${res.totalMinus}đ</b>`;
    document.getElementById('drTableWrap').innerHTML = `<table class="tbl"><thead><tr><th>Ngày/Giờ</th><th>Lớp</th><th>Học sinh / Tập thể</th><th>Nội dung cụ thể</th><th>Điểm</th><th>Người ghi</th></tr></thead><tbody>` + ((res.rows || []).map(r => `<tr><td>${esc(r.dateVN)}<div class="text-muted">${esc(r.timeStr)}</div></td><td><b>${esc(r.lop)}</b></td><td><b>${esc(r.hoTen)}</b><div class="text-muted">${esc(r.maHS)}</div></td><td><span class="pill pill-cyan">${esc(r.maLoi)}</span> ${esc(r.detail)}</td><td class="${r.diem > 0 ? 'text-ok' : (r.diem < 0 ? 'text-err' : 'text-muted')}">${r.diem > 0 ? '+' : ''}${r.diem}</td><td style="font-size:12px;">${esc(r.nguoiGhi)}</td></tr>`).join('') || '<tr><td colspan="6" class="text-center text-muted">Không có bản ghi nào.</td></tr>') + `</tbody></table>`;
  });
}
function loadGvcnWarningsData() {
  runServer('getGvcnWarningCandidates', [{ periodType: document.getElementById('gvPeriod').value, week: document.getElementById('gvWeek').value, date: isoToVN(document.getElementById('gvDate').value), month: document.getElementById('gvMonth').value, fromWeek: document.getElementById('gvFromW').value, toWeek: document.getElementById('gvToW').value, className: document.getElementById('gvClass').value }], 'Đang lọc danh sách phối hợp GVCN...', res => {
    if (!res || !res.success) return;
    APP.gvcnWarningsData = res;
    document.getElementById('gvCountText').textContent = `Tìm thấy ${res.totalWarnings} học sinh chạm ngưỡng (${res.periodLabel})`;
    document.getElementById('gvTableWrap').innerHTML = `<table class="tbl"><thead><tr><th style="width:36px;">Chọn</th><th>Mức độ</th><th>Lớp</th><th>Học sinh</th><th>Ngày sinh</th><th>Lý do chạm ngưỡng</th><th>Nội dung vi phạm</th><th>Tổng trừ</th></tr></thead><tbody>` + ((res.warnings || []).map(w => `<tr><td><input type="checkbox" class="gv-cb" value="${esc(w.id)}" checked style="width:18px;height:18px;accent-color:var(--primary);"></td><td><span class="pill ${w.severityScore >= 100 ? 'pill-red' : 'pill-amber'}">${esc(w.levelLabel)}</span></td><td><b>${esc(w.lop)}</b><div class="text-muted" style="font-size:11px;">${esc(w.gvcn)}</div></td><td><b>${esc(w.hoTen)}</b><div class="text-muted">${esc(w.maHS)}</div></td><td>${esc(w.ngaySinh)}</td><td style="font-size:12px;">${esc(w.triggerReason)}</td><td style="font-size:11.5px;">${esc(w.groupedErrText)}</td><td class="text-err">${w.totalCount} lần (${w.totalMinus}đ)</td></tr>`).join('') || '<tr><td colspan="8" class="text-center text-ok">Không có học sinh nào chạm ngưỡng cảnh báo.</td></tr>') + `</tbody></table>`;
  });
}
function toggleAllGvcnChecks(ck) { document.querySelectorAll('.gv-cb').forEach(c => c.checked = !!ck); }
function exportSelectedGvcnNotices() {
  const ids = Array.from(document.querySelectorAll('.gv-cb:checked')).map(c => c.value);
  if (!ids.length) { showToast('Vui lòng chọn ít nhất 1 học sinh.', 'warn'); return; }
  exportDocA4('GVCN_WARN', { periodType: document.getElementById('gvPeriod').value, week: document.getElementById('gvWeek').value, date: isoToVN(document.getElementById('gvDate').value), month: document.getElementById('gvMonth').value, fromWeek: document.getElementById('gvFromW').value, toWeek: document.getElementById('gvToW').value, className: document.getElementById('gvClass').value, selectedStudentIds: ids });
}
function loadAttendanceSummaryV32() {
  runServer('getStudentAttendanceSummaryV32', [{ periodType: document.getElementById('asPeriod').value, week: document.getElementById('asWeek').value, fromWeek: document.getElementById('asFromW').value, toWeek: document.getElementById('asToW').value, className: document.getElementById('asClass').value }], 'Đang tổng hợp chuyên cần...', res => {
    if (!res || !res.success) { const _m = (res && (res.message || res.error)) || 'Không tải được Tổng hợp chuyên cần.'; showToast(_m, 'err'); const _w = document.getElementById('asTableWrap'); if (_w) _w.innerHTML = `<div class="warn-box text-center" style="padding:16px;"><div style="font-weight:700;margin-bottom:8px;">${esc(_m)}</div><div class="flex-wrap" style="justify-content:center;gap:6px;"><button type="button" class="btn btn-primary btn-sm" onclick="loadAttendanceSummaryV32()">Thử lại</button><button type="button" class="btn btn-outline btn-sm" onclick="if(typeof runConnectionDiagV401==='function')runConnectionDiagV401()">Chẩn đoán kết nối</button></div></div>`; return; }
    document.getElementById('asTableWrap').innerHTML = `<table class="tbl"><thead><tr><th>STT</th><th>Lớp</th><th>Mã HS</th><th>Họ và tên</th><th>Vắng CP</th><th>Vắng KP</th><th>Bỏ tiết</th><th>Miễn trừ</th><th>Tổng</th></tr></thead><tbody>` + ((res.rows || []).map((s, i) => `<tr><td>${i + 1}</td><td><b>${esc(s.lop)}</b></td><td>${esc(s.maHS)}</td><td><b>${esc(s.hoTen)}</b></td><td class="${s.cp > 0 ? 'text-royal' : 'text-muted'}">${s.cp}</td><td class="${s.kp > 0 ? 'text-err' : 'text-muted'}">${s.kp}</td><td class="${s.tronTiet > 0 ? 'text-err' : 'text-muted'}">${s.tronTiet}</td><td>${s.exempt}</td><td><b>${s.total}</b></td></tr>`).join('') || '<tr><td colspan="9" class="text-center text-muted">Chưa có dữ liệu chuyên cần.</td></tr>') + `</tbody></table>`;
  });
}
function loadVnEduSyncPreview() {
  runServer('exportVnEduSyncDataV29', [{ periodType: document.getElementById('vnPeriod').value, week: document.getElementById('vnWeek').value, date: isoToVN(document.getElementById('vnDate').value), month: document.getElementById('vnMonth').value, fromWeek: document.getElementById('vnFromW').value, toWeek: document.getElementById('vnToW').value, className: document.getElementById('vnClass').value }], 'Đang tổng hợp dữ liệu VnEdu...', res => {
    if (!res || !res.success) return;
    APP.vnEduData = res;
    const bar = document.getElementById('vnSummaryBar'); bar.classList.remove('hidden');
    bar.innerHTML = `Kỳ <b>${esc(res.periodLabel)}</b>: Đủ <b>${res.classCount} sheet lớp</b> nguyên sĩ số (${res.activeClassCount || 0} lớp có lỗi / <b>${res.studentCount} HS</b>) — mã 1007 chuẩn không gắn -1.`;
    document.getElementById('vnTableWrap').innerHTML = `<table class="tbl"><thead><tr><th>STT</th><th>Lớp</th><th>Mã HS</th><th>Họ tên</th><th>Ngày sinh</th><th>Mã VnEdu</th></tr></thead><tbody>` + ((res.rows || []).slice(0, 300).map(r => `<tr><td>${r.stt}</td><td><b>${esc(r.lop)}</b></td><td>${esc(r.maHS)}</td><td><b>${esc(r.hoTen)}</b></td><td>${esc(r.ngaySinh)}</td><td><code>${esc(r.vneduCodeStr)}</code></td></tr>`).join('') || '<tr><td colspan="6" class="text-center text-muted">Không có phát sinh lỗi trong kỳ.</td></tr>') + `</tbody></table>`;
  });
}
function downloadVnEduFile(which) {
  if (!APP.vnEduData) { showToast('Vui lòng bấm Nạp dữ liệu trước.', 'warn'); return; }
  const xml = which === 'RULES' ? APP.vnEduData.rulesCatalogXml : APP.vnEduData.workbookXml;
  const fName = which === 'RULES' ? 'Danh_Muc_Ne_Nep_VnEdu_V397.xls' : (`Import_VnEdu_${String(APP.vnEduData.periodLabel || 'Tuan').replace(/\W+/g, '_')}.xls`);
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + xml], { type: 'application/vnd.ms-excel;charset=utf-8' })); a.download = fName; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
}

// ============================================================================
// 5. PHÂN HỆ 5: PHẢN HỒI CẤU TRÚC 8 TÌNH HUỐNG & ĐỀ NGHỊ CỘNG ĐIỂM
// ============================================================================
let v39FbSelectedStu = null;
function switchHub5Tab(panelId, btn) {
  document.querySelectorAll('#viewHub5 .tab-btn').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  ['h5Send', 'h5Bonus', 'h5List'].forEach(id => document.getElementById(id).classList.toggle('hidden', id !== panelId));
  if (panelId === 'h5List') loadAppealRequestsList();
  else if (panelId === 'h5Bonus') {
    const rSel = document.getElementById('h5bRule');
    if (rSel) rSel.innerHTML = (APP.rules || []).filter(r => Number(r.diem) > 0).map(r => `<option value="${esc(r.ma)}">[${esc(r.ma)}] ${esc(r.ten)} (+${r.diem}đ)</option>`).join('');
    loadH5BonusStudents();
  }
}
function initHub5ByRole() {
  const isStu = APP.user && APP.user.role === 'HOC_SINH';
  document.getElementById('apStudentArea').classList.toggle('hidden', !isStu);
  document.getElementById('apClassArea').classList.toggle('hidden', isStu);
  renderV38FbRules();
  if (!isStu) loadAppealCandidates();
}
function loadAppealCandidates() {
  const isStu = APP.user && APP.user.role === 'HOC_SINH', rawDate = isStu ? document.getElementById('apStuDate').value : document.getElementById('apDate').value;
  const payload = { userRole: APP.user.role, userScope: APP.user.scope, week: isStu ? document.getElementById('apStuWeek').value : document.getElementById('apWeek').value, date: rawDate ? isoToVN(rawDate) : '', filterType: isStu ? 'ALL' : document.getElementById('apFilterType').value, maHS: isStu ? document.getElementById('apStuId').value.trim() : '', className: isStu ? '' : document.getElementById('apClass').value };
  if (isStu && !payload.maHS) { showToast('Vui lòng nhập Mã học sinh để tra cứu.', 'warn'); return; }
  runServer('getAppealCandidatesV29', [payload], 'Đang tải danh sách điểm...', res => {
    if (!res || !res.success) { showToast((res && res.message) || 'Không tìm thấy.', 'err'); return; }
    APP.appealCandidates = res.items || []; APP.appealStudentInfo = res.student || null;
    const ban = document.getElementById('apStuInfoBanner');
    if (res.student) { ban.classList.remove('hidden'); ban.innerHTML = `<b>${esc(res.student.hoTen)}</b> • Lớp <b>${esc(res.student.lop)}</b> • GVCN: ${esc(res.student.gvcn)} • <b>${APP.appealCandidates.length}</b> bản ghi.`; }
    else ban.classList.add('hidden');
    renderAppealCandidatesTable();
  });
}
function renderAppealCandidatesTable() {
  const q = normVN((document.getElementById('apQuickSearch') || {}).value || '');
  const items = (APP.appealCandidates || []).map((it, idx) => Object.assign({ _origIdx: idx }, it)).filter(it => !q || normVN(it.hoTen + ' ' + it.maHS + ' ' + it.maLoi + ' ' + it.detail).indexOf(q) >= 0);
  document.getElementById('apCandidatesWrap').innerHTML = `<table class="tbl"><thead><tr><th style="width:36px;">Chọn</th><th>Ngày/Giờ</th><th>Học sinh</th><th>Nội dung</th><th>Điểm</th><th>Người ghi</th></tr></thead><tbody>` + (items.map(it => `<tr><td><input type="checkbox" class="ap-cb" data-idx="${it._origIdx}" onchange="updateV38FbDelta()" style="width:18px;height:18px;accent-color:var(--primary);"></td><td>${esc(it.dateVN)}<div class="text-muted">${esc(it.timeStr)}</div></td><td><b>${esc(it.hoTen)}</b><div class="text-muted">${esc(it.maHS)}</div></td><td><span class="pill pill-cyan">${esc(it.maLoi)}</span> ${esc(it.detail)}</td><td class="${it.diem < 0 ? 'text-err' : 'text-ok'}">${it.diem > 0 ? '+' : ''}${it.diem}đ</td><td style="font-size:12px;">${esc(it.nguoiGhi)}</td></tr>`).join('') || '<tr><td colspan="6" class="text-center text-muted">Không có dòng điểm nào phù hợp.</td></tr>') + `</tbody></table>`;
}
function onV38FbTypeChange() {
  const t = document.getElementById('v38FbType').value;
  document.getElementById('v38FbRuleWrap').classList.toggle('hidden', t !== 'SWITCH_RULE');
  document.getElementById('v38FbStuWrap').classList.toggle('hidden', t !== 'TRANSFER_STUDENT' && t !== 'CHANGE_TARGET_TYPE');
  document.getElementById('v38FbDateWrap').classList.toggle('hidden', t !== 'CHANGE_DATE' && t !== 'FIX_LESSON');
  document.getElementById('v38FbLessonWrap').classList.toggle('hidden', t !== 'FIX_LESSON');
  document.getElementById('v38FbLaborWrap').classList.toggle('hidden', t !== 'LABOR_FEEDBACK');
  updateV38FbDelta();
}
function renderV38FbRules() {
  const sel = document.getElementById('v38FbRuleSel'); if (!sel) return;
  const q = (document.getElementById('v38FbRuleSearch') || {}).value || '';
  const list = q.trim() ? searchRulesSmartV39(q, 45).items : (APP.rules || []).map(r => ({ code: r.ma, detail: r.ten, diem: r.diem }));
  const seen = new Set();
  sel.innerHTML = list.filter(r => { if (seen.has(r.code)) return false; seen.add(r.code); return true; }).map(r => `<option value="${esc(r.code)}" data-pts="${r.diem}">[${esc(r.code)}] ${esc(r.detail)} (${r.diem > 0 ? '+' : ''}${r.diem}đ)</option>`).join('');
  updateV38FbDelta();
}
function updateV38FbDelta() {
  const box = document.getElementById('v38FbDeltaBox'); if (!box) return;
  const cb = document.querySelector('.ap-cb:checked'), orig = cb ? APP.appealCandidates[Number(cb.getAttribute('data-idx'))] : null;
  if (document.getElementById('v38FbType').value === 'SWITCH_RULE') {
    const sel = document.getElementById('v38FbRuleSel'), opt = sel && sel.options[sel.selectedIndex], newPts = opt ? Number(opt.getAttribute('data-pts')) : 0;
    if (orig && opt) { const diff = newPts - (Number(orig.diem) || 0); box.innerHTML = `Cũ: <b>[${esc(orig.maLoi)}] ${orig.diem}đ</b> → Mới: <b>[${esc(opt.value)}] ${newPts}đ</b> (<span class="${diff >= 0 ? 'text-ok' : 'text-err'}">${diff >= 0 ? '+' : ''}${diff}đ</span>)`; }
    else box.textContent = 'Tích chọn 1 dòng ở bảng trên để xem chênh lệch điểm.';
  } else box.textContent = orig ? `Đang chọn: ${orig.hoTen} — [${orig.maLoi}] (${orig.diem}đ)` : 'Nhập đủ thông tin rồi bấm Gửi đề nghị Đối soát.';
}
function renderV38FbStuList() {
  const q = (document.getElementById('v38FbStuSearch') || {}).value || '', box = document.getElementById('v38FbStuList');
  if (!q.trim()) { box.classList.add('hidden'); return; }
  const hits = searchStudentsSmartV39(q, 15).items; box.classList.remove('hidden');
  box.innerHTML = hits.map(s => `<div class="stu-item" onclick="pickV38FbStu('${esc(s.lop)}','${esc(s.maHS)}','${esc(s.hoTen).replace(/'/g, "\\'")}')"><b>${esc(s.hoTen)}</b> <span class="pill pill-cyan">${esc(s.lop)}</span></div>`).join('') || '<div class="text-muted text-center">Không thấy HS.</div>';
}
function pickV38FbStu(lop, maHS, hoTen) { v39FbSelectedStu = { lop, maHS, hoTen }; document.getElementById('v38FbStuSearch').value = `${hoTen} (${lop})`; document.getElementById('v38FbStuList').classList.add('hidden'); }
function submitAppealForm() {
  const checked = Array.from(document.querySelectorAll('.ap-cb:checked')).map(cb => APP.appealCandidates[Number(cb.getAttribute('data-idx'))]).filter(Boolean);
  const reason = document.getElementById('apReason').value.trim(); if (!reason) { showToast('Vui lòng nhập lý do đề nghị đối soát.', 'warn'); return; }
  const act = document.getElementById('v38FbType').value || 'SWITCH_RULE', isStu = APP.user && APP.user.role === 'HOC_SINH', orig = checked[0] || null;
  const cls = (orig && orig.lop) || (APP.appealStudentInfo && APP.appealStudentInfo.lop) || document.getElementById('apClass').value;
  const wk = isStu ? document.getElementById('apStuWeek').value : document.getElementById('apWeek').value;
  const newCode = act === 'SWITCH_RULE' ? (document.getElementById('v38FbRuleSel') || {}).value : '';
  const newRuleObj = newCode ? (APP.rules || []).find(r => String(r.ma) === newCode) : null;
  const proposedSummary = act === 'SWITCH_RULE' && newRuleObj ? `[${newRuleObj.ma}] ${newRuleObj.ten} (${newRuleObj.diem}đ)` : (act === 'TRANSFER_STUDENT' && v39FbSelectedStu ? `Chuyển sang ${v39FbSelectedStu.hoTen} (${v39FbSelectedStu.lop})` : (act === 'CHANGE_DATE' ? `Đổi sang ngày ${isoToVN(document.getElementById('v38FbNewDate').value)}` : ''));
  runServer('submitStructuredAppealV38', [{
    actionType: act, userName: APP.user.name, userRole: APP.user.role,
    senderLabel: isStu && APP.appealStudentInfo ? `HS ${APP.appealStudentInfo.hoTen} (${APP.appealStudentInfo.lop} • ${APP.appealStudentInfo.maHS})` : APP.user.name,
    className: cls, week: wk, recordDate: (orig && orig.dateVN) || isoToVN(getTodayIso()),
    targetSummary: checked.length ? checked.map(c => `${c.hoTen}: [${c.maLoi}] ${c.detail} (${c.diem}đ)`).join(' | ') : `Chi đoàn ${cls}`,
    proposedSummary, targetRowIdx: orig ? orig.rowIdx : 0, targetRowIds: checked.map(c => c.rowIdx).filter(n => n >= 5),
    origFingerprint: orig ? { dateVN: orig.dateVN, lop: orig.lop, hoTen: orig.hoTen, maHS: orig.maHS, maLoi: orig.maLoi, diem: orig.diem } : null,
    newRuleCode: newCode, newRuleDetail: newRuleObj ? newRuleObj.ten : '', newRulePts: newRuleObj ? newRuleObj.diem : null,
    newStudent: v39FbSelectedStu, penalizeImpersonator2016: !!document.getElementById('v38FbPen2016').checked,
    newDate: document.getElementById('v38FbNewDate').value || '',
    lessonFix: act === 'FIX_LESSON' ? { className: cls, week: wk, date: isoToVN(document.getElementById('v38FbNewDate').value || getTodayIso()), tot: Number(document.getElementById('v38FbLTot').value) || 0, kha: Number(document.getElementById('v38FbLKha').value) || 0, tb: Number(document.getElementById('v38FbLTb').value) || 0, yeu: Number(document.getElementById('v38FbLYeu').value) || 0, kem: 0 } : null,
    laborStatus: document.getElementById('v38FbLaborSt').value || 'MIEN_TRU', reason, note: document.getElementById('apNote').value.trim()
  }], 'Đang gửi phiếu phản hồi...', res => { showToast((res && res.message) || 'Hoàn tất.', (res && res.success) ? 'ok' : 'err'); if (res && res.success) { playVoiceConfirmBeep(true); document.getElementById('apReason').value = ''; document.getElementById('apNote').value = ''; } });
}
function loadAppealRequestsList() {
  const isStu = APP.user && APP.user.role === 'HOC_SINH';
  const stuMa = isStu ? (((APP.appealStudentInfo && APP.appealStudentInfo.maHS) || (document.getElementById('apStuId') || {}).value || '').trim()) : '';
  runServer('getAppealRequestsV29', [{ userRole: APP.user.role, userScope: APP.user.scope, maHS: stuMa }], 'Đang tải danh sách Đối soát...', res => {
    if (!res || !res.success) { const _m = (res && (res.message || res.error)) || 'Không tải được danh sách Đối soát.'; showToast(_m, 'err'); const _w = document.getElementById('apListWrap'); if (_w) _w.innerHTML = `<div class="warn-box text-center" style="padding:16px;"><div style="font-weight:700;margin-bottom:8px;">${esc(_m)}</div><div class="flex-wrap" style="justify-content:center;gap:6px;"><button type="button" class="btn btn-primary btn-sm" onclick="loadAppealRequestsList()">Thử lại</button><button type="button" class="btn btn-outline btn-sm" onclick="if(typeof runConnectionDiagV401==='function')runConnectionDiagV401()">Chẩn đoán kết nối</button></div></div>`; return; }
    APP.appealsList = res.list || []; const isAdmin = APP.user && APP.user.role === 'ADMIN';
    if (res.privacyBlocked && !APP.appealsList.length) {
      document.getElementById('apListWrap').innerHTML = `<div class="info-box">${esc(res.message || 'Vui lòng nhập Mã HS ở tab Gửi phản hồi để xem phiếu của riêng bạn.')}</div>`;
      return;
    }
    document.getElementById('apListWrap').innerHTML = `<table class="tbl"><thead><tr><th>Mã / Thời gian</th><th>Lớp &amp; Người gửi</th><th>Nội dung &amp; Đề xuất</th><th>Lý do</th><th>Trạng thái</th>${isAdmin ? '<th>Admin xử lý</th>' : ''}</tr></thead><tbody>` +
      (APP.appealsList.map(a => {
        const done = a.status.indexOf('Đã') === 0, pCls = a.status.indexOf('duyệt') >= 0 ? 'pill-green' : (done ? 'pill-blue' : 'pill-amber');
        const actHtml = isAdmin && !done ? (a.structured ? `<div class="flex-wrap"><button type="button" class="btn btn-ok btn-sm" onclick="resolveV38Appeal(${a.rowIdx},'APPROVED')">Duyệt &amp; Tự áp dụng</button><button type="button" class="btn btn-ghost btn-sm" onclick="resolveV38Appeal(${a.rowIdx},'REJECTED')">Giữ nguyên</button></div>` : `<div class="flex-wrap"><button type="button" class="btn btn-ok btn-sm" onclick="resolveAppealAdmin(${a.rowIdx},'APPROVED',true)">Duyệt &amp; Gỡ gốc</button><button type="button" class="btn btn-ghost btn-sm" onclick="resolveAppealAdmin(${a.rowIdx},'REJECTED',false)">Giữ nguyên</button></div>`) : '<span class="text-muted">Đã xử lý</span>';
        return `<tr><td><b>${esc(a.maKN)}</b><div class="text-muted">${esc(a.time)}</div></td><td><b>${esc(a.lop)}</b> (${esc(a.week)})<div class="text-muted">${esc(a.sender)}</div></td><td style="font-size:12px;"><span class="pill pill-blue" style="font-size:10.5px;">${esc(a.category)}</span><div class="mt-1">${esc(a.targetSummary)}</div></td><td style="font-size:12px;">${esc(a.reason)}</td><td><span class="pill ${pCls}">${esc(a.status)}</span></td>${isAdmin ? `<td>${actHtml}</td>` : ''}</tr>`;
      }).join('') || '<tr><td colspan="6" class="text-center text-muted">Chưa có phiếu phản hồi.</td></tr>') + `</tbody></table>`;
  });
}
function resolveV38Appeal(rowIdx, decision) {
  openActionReasonModal({
    title: decision === 'APPROVED' ? 'Duyệt & Tự động áp dụng điều chỉnh' : 'Từ chối — Giữ nguyên dữ liệu gốc',
    message: 'Hệ thống sẽ tự cập nhật sổ cái qua dấu vân tay và lưu snapshot hoàn tác.', label: 'Ghi chú phản hồi (tùy chọn)', btnText: 'Xác nhận',
    onConfirm: note => { runServer('resolveStructuredAppealByAdminV38', [{ userRole: APP.user.role, adminName: APP.user.name, rowIdx, decision, adminNote: note || '' }], 'Đang áp dụng điều chỉnh...', res => { showToast((res && res.message) || 'Hoàn tất.', (res && res.success) ? 'ok' : 'err'); if (res && res.success) loadAppealRequestsList(); }); }
  });
}
function resolveAppealAdmin(rowIdx, decision, removeOrigin) {
  openActionReasonModal({
    title: decision === 'APPROVED' ? 'Duyệt đối soát & Gỡ dòng gốc' : 'Phản hồi giữ nguyên', message: 'Nhập ghi chú phản hồi (tùy chọn).', label: 'Ghi chú của Admin', btnText: 'Xác nhận',
    onConfirm: note => { runServer('resolveAppealByAdminV29', [{ userRole: APP.user.role, adminName: APP.user.name, rowIdx, decision, removeOriginRows: !!removeOrigin, adminNote: note || '' }], 'Đang xử lý...', res => { showToast((res && res.message) || 'Hoàn tất.', (res && res.success) ? 'ok' : 'err'); if (res && res.success) loadAppealRequestsList(); }); }
  });
}
function loadH5BonusStudents() {
  const cls = (document.getElementById('h5bClass') || {}).value, box = document.getElementById('h5bStuBox'); if (!cls || !box) return;
  fetchStudentsCached(cls, list => { box.innerHTML = list.map(s => `<label class="stu-item"><input type="checkbox" class="h5b-cb" value="${esc(s.maHS)}" data-name="${esc(s.hoTen)}"><span>${s.stt}. ${esc(s.hoTen)}</span></label>`).join(''); });
}
function submitHub5BonusProposal() {
  const cls = document.getElementById('h5bClass').value, reason = document.getElementById('h5bReason').value.trim();
  if (!reason) { showToast('Vui lòng nhập thành tích cụ thể / minh chứng.', 'warn'); return; }
  const students = Array.from(document.querySelectorAll('#h5bStuBox .h5b-cb:checked')).map(cb => ({ maHS: cb.value, hoTen: cb.getAttribute('data-name') }));
  runServer('submitFeedbackOrBonusV35', [{ kind: 'BONUS_PROPOSAL', userName: APP.user.name, userRole: APP.user.role, className: cls, date: isoToVN(document.getElementById('h5bDate').value), ruleCode: document.getElementById('h5bRule').value, students, reason }], 'Đang gửi đề nghị cộng điểm...', res => {
    showToast((res && res.message) || 'Hoàn tất.', (res && res.success) ? 'ok' : 'err');
    if (res && res.success) { playVoiceConfirmBeep(true); document.getElementById('h5bReason').value = ''; document.querySelectorAll('#h5bStuBox .h5b-cb').forEach(c => c.checked = false); }
  });
}
// === HẾT PHẦN 4C / 2 — DÁN TIẾP PHẦN 4D NGAY DƯỚI DÒNG NÀY ===
// ============================================================================
// ĐOÀN TRƯỜNG THPT CHU VĂN AN A — APP-HUBS.JS (V39.7)
// PHẦN 4D / 2: PHÂN HỆ 6 -> 10 (VÁ SẠCH 18 HÀM RPC, DUYỆT ADMIN, SAO ĐỎ,
//              THƯ VIỆN VĂN BẢN, THÙNG RÁC & XUẤT VĂN BẢN A4 CHUẨN NĐ 30)
// ============================================================================

// ============================================================================
// 6. PHÂN HỆ 6: QUẢN TRỊ ĐỘNG, KHUNG ĐIỂM, TUẦN 1–9, NHẬT KÝ, TÀI KHOẢN & HS
// ============================================================================
let usrBatchPickedStudentsV395 = [];
let usrLastCreatedBatchV395 = [];

function initHub6Admin() {
  const isAdmin = APP.user && APP.user.role === 'ADMIN';
  document.querySelectorAll('#adminTabsBar .admin-only').forEach(b => b.classList.toggle('hidden', !isAdmin));
  const activeBtn = document.querySelector('#adminTabsBar .tab-btn.active');
  if (!isAdmin || !activeBtn || activeBtn.classList.contains('hidden')) {
    switchAdminTab('tabPwd', document.querySelector('#adminTabsBar .tab-btn[data-admtab="tabPwd"]'));
  } else {
    switchAdminTab(activeBtn.getAttribute('data-admtab'), activeBtn);
  }
}

function switchAdminTab(tabId, btn) {
  document.querySelectorAll('#adminTabsBar .tab-btn').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  else {
    const match = document.querySelector(`#adminTabsBar .tab-btn[data-admtab="${tabId}"]`);
    if (match) match.classList.add('active');
  }
  ['tabPwd', 'tabCfg', 'tabRules', 'tabW19', 'tabAudit', 'tabUsers', 'tabStudents', 'tabSchoolYear'].forEach(id => {
    const el = document.getElementById(id); if (el) el.classList.toggle('hidden', id !== tabId);
  });
  if (tabId === 'tabPwd' && typeof refreshBiometricButtonsV396 === 'function') refreshBiometricButtonsV396();
  else if (tabId === 'tabCfg') populateDynamicConfigForm();
  else if (tabId === 'tabRules') renderRulesAdminTab();
  else if (tabId === 'tabW19') { loadManualW19Editor(); loadW19AttStudents(); }
  else if (tabId === 'tabAudit') loadAuditLogsTable();
  else if (tabId === 'tabUsers') loadAdminUsersTab();
  else if (tabId === 'tabStudents') loadAdminStudentsTab();
  else if (tabId === 'tabSchoolYear') loadAcademicYearTab();
}

// --- 6.1 Đổi mật khẩu chuẩn 6–12 ký tự ---
function checkPwdStrength() {
  const v = (document.getElementById('pwdNew') || {}).value || '';
  let score = 0;
  if (v.length >= 6 && v.length <= 12) score++;
  if (v.length >= 9 && v.length <= 12) score++;
  if (/[a-z]/.test(v) && /[A-Z]/.test(v)) score++;
  else if (/[a-zA-Z]/.test(v)) score += 0.5;
  if (/\d/.test(v)) score++;
  if (/[^a-zA-Z0-9]/.test(v)) score++;
  const level = Math.min(5, Math.floor(score));
  const colors = ['#E11D48', '#F97316', '#F59E0B', '#10B981', '#059669'];
  document.querySelectorAll('#pwdMeterTrack .pwd-meter-seg').forEach((s, i) => {
    s.style.background = i < level ? colors[Math.max(0, level - 1)] : 'var(--soft-border)';
  });
  const bar = document.getElementById('pwdStrengthBar');
  if (bar) {
    bar.textContent = (v.length < 6 || v.length > 12)
      ? 'Yêu cầu độ dài từ 6 đến 12 ký tự.'
      : (level >= 4 ? 'Mật khẩu mạnh — độ an toàn cao (6–12 ký tự).' : 'Mật khẩu hợp lệ (nên thêm chữ hoa hoặc ký tự đặc biệt để mạnh hơn).');
  }
}

function submitChangePassword() {
  const oldP = document.getElementById('pwdOld').value.trim();
  const newP = document.getElementById('pwdNew').value.trim();
  const cfm  = document.getElementById('pwdConfirm').value.trim();
  if (!oldP || !newP) { showToast('Vui lòng nhập mật khẩu cũ và mới.', 'warn'); return; }
  if (newP.length < 6 || newP.length > 12) { showToast('Mật khẩu mới phải có độ dài từ 6 đến 12 ký tự.', 'warn'); return; }
  if (newP !== cfm) { showToast('Mật khẩu nhập lại không khớp.', 'err'); return; }

  const payload = { userName: APP.user.name, userRole: APP.user.role, oldPin: oldP, newPin: newP };
  runServer('changeUserPasswordV396', [payload], 'Đang đổi mật khẩu (6–12 ký tự)...', res => {
    showToast((res && res.message) || 'Hoàn tất.', (res && res.success) ? 'ok' : 'err');
    if (res && res.success) {
      playVoiceConfirmBeep(true);
      document.getElementById('pwdOld').value = '';
      document.getElementById('pwdNew').value = '';
      document.getElementById('pwdConfirm').value = '';
      document.getElementById('pwdRemindBanner').classList.add('hidden');
      checkPwdStrength();
    }
  });
}

// --- 6.2 Cấu hình Động & Lịch trực Sao đỏ (khớp 100% khóa Code.gs) ---
function renderSdDayCheckboxes(containerId, selectedDays) {
  const box = document.getElementById(containerId); if (!box) return;
  const set = new Set((selectedDays || []).map(Number));
  const days = [[2, 'Thứ 2'], [3, 'Thứ 3'], [4, 'Thứ 4'], [5, 'Thứ 5'], [6, 'Thứ 6'], [7, 'Thứ 7']];
  box.innerHTML = `<div class="sd-day-row">` + days.map(([d, lbl]) => `<label class="sd-day-pill"><input type="checkbox" value="${d}" ${set.has(d) ? 'checked' : ''}><span>${lbl}</span></label>`).join('') + `</div>`;
}
function readSdDayCheckboxes(containerId) {
  return Array.from(document.querySelectorAll(`#${containerId} input:checked`)).map(i => Number(i.value));
}

function normalizeSdScheduleCfgV397(raw) {
  const s = raw || {};
  const gd = s.gradeDays || {};
  const toArr = (v, def) => {
    if (Array.isArray(v) && v.length) return v.map(Number).filter(n => n >= 2 && n <= 8);
    if (typeof v === 'string' && v.trim()) {
      const p = v.split(/[^0-9]+/).map(Number).filter(n => n >= 2 && n <= 8);
      if (p.length) return p;
    }
    return def;
  };
  return {
    k10: toArr(s.k10 || gd['10'], [2, 5]),
    k11: toArr(s.k11 || gd['11'], [3, 6]),
    k12: toArr(s.k12 || gd['12'], [4, 7]),
    ontimeCutoff: String(s.ontimeCutoff || '06:40'),
    lateAfter: String(s.lateAfter || '06:45'),
    monthLateLimit: Number(s.monthLateLimit || s.monthlyLateLimit) || 4,
    monthNearLimit: Number(s.monthNearLimit || s.monthlyNearLimit) || 6
  };
}

function populateDynamicConfigForm() {
  const c = APP.sysConfig || {};
  const setV = (id, v) => { const el = document.getElementById(id); if (el) el.value = (v !== undefined && v !== null) ? v : ''; };
  const setC = (id, v) => { const el = document.getElementById(id); if (el) el.checked = (v === true || String(v).toUpperCase() === 'TRUE'); };
  setV('cfgPa1From', c.APPLY_PA1_FROM_WEEK || 13);
  setV('cfgPa1Mode', c.PA1_MODE || 'FIXED_TARGET');
  setV('cfgPa1Target', c.PA1_TARGET_LESSONS || 29);
  setV('cfgBonus100', c.BONUS_100_GOOD_LESSONS || 10);
  setV('cfgG10', c.GRADE_10_LESSONS || 28);
  setV('cfgG11', c.GRADE_11_LESSONS || 29);
  setV('cfgG12', c.GRADE_12_LESSONS || 29);
  setV('cfgWeekCustom', c.WEEK_CUSTOM_LESSONS || '');
  setV('cfgExcludedWeeks', c.EXCLUDED_WEEKS || '17:Kiểm tra đánh giá cuối HK1');
  setV('cfgWeekExpSessions', c.WEEK_EXPECTED_SESSIONS || '16:4');
  setV('cfgLateCutoff', c.LATE_APPROVAL_CUTOFF || '06:45');
  setV('cfgPeriodMethod', c.PERIOD_RANKING_METHOD || 'AVG');
  setV('cfgW19Min', c.W1_9_TARGET_MIN || 305);
  setV('cfgW19Max', c.W1_9_TARGET_MAX || 455);
  setC('cfgStackSame', c.ALLOW_STACKING_SAME_RULE !== false);
  setC('cfgBcsEditOwn', c.ALLOW_BCS_EDIT_OWN_CLASS !== false);
  setC('cfgShowPhone', c.SHOW_PUBLIC_PHONE);
  setC('cfgPa1Realtime', c.PA1_AUTO_REALTIME !== false);
  setV('cfgTopExc', c.RANK_EXCELLENT_TOP || 5);
  setV('cfgMinExc', c.RANK_EXCELLENT_MIN || 380);
  setV('cfgMinGood', c.RANK_GOOD_MIN || 300);
  setV('cfgSchoolYear', c.SCHOOL_YEAR || '2026 - 2027');
  setV('cfgBghTitle', c.BGH_SIGNER_TITLE || 'HIỆU TRƯỞNG');
  setV('cfgBghName', c.BGH_SIGNER_NAME || '');
  setV('cfgSignerName', c.SIGNER_NAME || 'PHAN THỤY KIM NGÂN');

  runServer('getSaoDoDutyScheduleConfigV352', [], false, res => {
    const sc = normalizeSdScheduleCfgV397(res && (res.scheduleConfig || res.config || res));
    V39.saoDoCfg = sc;
    renderSdDayCheckboxes('admSdDaysK10', sc.k10);
    renderSdDayCheckboxes('admSdDaysK11', sc.k11);
    renderSdDayCheckboxes('admSdDaysK12', sc.k12);
    setV('admSdOntime', sc.ontimeCutoff);
    setV('admSdLateAfter', sc.lateAfter);
    setV('admSdLateLim', sc.monthLateLimit);
    setV('admSdNearLim', sc.monthNearLimit);
  });
}

function saveDynamicConfigForm() {
  const cfgObj = {
    APPLY_PA1_FROM_WEEK: Number(document.getElementById('cfgPa1From').value) || 13,
    PA1_MODE: document.getElementById('cfgPa1Mode').value,
    PA1_TARGET_LESSONS: Number(document.getElementById('cfgPa1Target').value) || 29,
    BONUS_100_GOOD_LESSONS: Number(document.getElementById('cfgBonus100').value) || 10,
    GRADE_10_LESSONS: Number(document.getElementById('cfgG10').value) || 28,
    GRADE_11_LESSONS: Number(document.getElementById('cfgG11').value) || 29,
    GRADE_12_LESSONS: Number(document.getElementById('cfgG12').value) || 29,
    WEEK_CUSTOM_LESSONS: document.getElementById('cfgWeekCustom').value.trim(),
    EXCLUDED_WEEKS: (document.getElementById('cfgExcludedWeeks') ? document.getElementById('cfgExcludedWeeks').value.trim() : ''),
    WEEK_EXPECTED_SESSIONS: (document.getElementById('cfgWeekExpSessions') ? document.getElementById('cfgWeekExpSessions').value.trim() : ''),
    LATE_APPROVAL_CUTOFF: document.getElementById('cfgLateCutoff').value || '06:45',
    PERIOD_RANKING_METHOD: document.getElementById('cfgPeriodMethod').value,
    W1_9_TARGET_MIN: Number(document.getElementById('cfgW19Min').value) || 305,
    W1_9_TARGET_MAX: Number(document.getElementById('cfgW19Max').value) || 455,
    ALLOW_STACKING_SAME_RULE: document.getElementById('cfgStackSame').checked,
    ALLOW_BCS_EDIT_OWN_CLASS: document.getElementById('cfgBcsEditOwn').checked,
    SHOW_PUBLIC_PHONE: document.getElementById('cfgShowPhone').checked,
    PA1_AUTO_REALTIME: document.getElementById('cfgPa1Realtime').checked,
    RANK_EXCELLENT_TOP: Number(document.getElementById('cfgTopExc').value) || 5,
    RANK_EXCELLENT_MIN: Number(document.getElementById('cfgMinExc').value) || 380,
    RANK_GOOD_MIN: Number(document.getElementById('cfgMinGood').value) || 300,
    SCHOOL_YEAR: document.getElementById('cfgSchoolYear').value.trim(),
    BGH_SIGNER_TITLE: document.getElementById('cfgBghTitle').value.trim(),
    BGH_SIGNER_NAME: document.getElementById('cfgBghName').value.trim(),
    SIGNER_NAME: document.getElementById('cfgSignerName').value.trim()
  };
  runServer('saveDynamicConfigV30', [{ userRole: APP.user.role, userName: APP.user.name, config: cfgObj }], 'Đang lưu Cấu hình Động...', res => {
    showToast((res && res.message) || 'Hoàn tất.', (res && res.success) ? 'ok' : 'err');
    if (res && res.success) {
      if (res.config) APP.sysConfig = res.config;
      saveSessionLocally({}); playVoiceConfirmBeep(true);
    }
  });
}

function triggerReapplyClassificationFromW10V31() {
  openFinalConfirm('Áp dụng lại Xếp loại', '<div class="warn-box">Tính lại Xếp loại 25 Chi đoàn từ Tuần 10 đến hiện tại theo cấu hình mới?</div>', () => {
    runServer('reapplyClassificationFromWeek10V31', [{
      userRole: APP.user.role, adminName: APP.user.name,
      applyFromWeek: 10,
      topCount: Number(document.getElementById('cfgTopExc').value) || 5,
      excellentMin: Number(document.getElementById('cfgMinExc').value) || 380,
      goodMin: Number(document.getElementById('cfgMinGood').value) || 300,
      periodMethod: document.getElementById('cfgPeriodMethod').value || 'AVG',
      bghTitle: document.getElementById('cfgBghTitle').value.trim(),
      bghName: document.getElementById('cfgBghName').value.trim()
    }], 'Đang áp dụng lại xếp loại...', res => {
      showToast((res && res.message) || 'Hoàn tất.', (res && res.success) ? 'ok' : 'err');
      if (res && res.sysConfig) { APP.sysConfig = res.sysConfig; saveSessionLocally({}); }
    });
  });
}

function saveV352SaoDoSchedFromAdmin() {
  const payload = {
    userRole: APP.user.role, userName: APP.user.name,
    k10: readSdDayCheckboxes('admSdDaysK10'),
    k11: readSdDayCheckboxes('admSdDaysK11'),
    k12: readSdDayCheckboxes('admSdDaysK12'),
    ontimeCutoff: document.getElementById('admSdOntime').value || '06:40',
    lateAfter: document.getElementById('admSdLateAfter').value || '06:45',
    monthLateLimit: Number(document.getElementById('admSdLateLim').value) || 4,
    monthNearLimit: Number(document.getElementById('admSdNearLim').value) || 6
  };
  runServer('saveSaoDoDutyScheduleConfigV352', [payload], 'Đang lưu lịch trực Sao đỏ...', res => {
    showToast((res && res.message) || 'Hoàn tất.', (res && res.success) ? 'ok' : 'err');
    if (res && res.success) {
      if (res.scheduleConfig) V39.saoDoCfg = normalizeSdScheduleCfgV397(res.scheduleConfig);
      playVoiceConfirmBeep(true);
    }
  });
}
function triggerInstallReverseSyncV31() {
  runServer('installWeeklyReverseSyncTriggerV31', [{ userRole: APP.user.role }], 'Đang bật Đồng bộ ngược...', res => { showToast((res && res.message) || 'Hoàn tất.', (res && res.success) ? 'ok' : 'err'); });
}
function triggerManualReverseSyncV31() {
  const wk = document.getElementById('cfgRevSyncWeek').value;
  runServer('reverseSyncWeeklySheetToMasterV31', [{ userRole: APP.user.role, adminName: APP.user.name, week: wk }], `Đang đồng bộ ngược ${wk}...`, res => { showToast((res && res.message) || 'Hoàn tất.', (res && res.success) ? 'ok' : 'err'); });
}

// --- 6.3 Khung điểm & Chuẩn hóa (khớp addOrUpdateRuleByAdminV29 / deleteRuleByAdminV31) ---
function renderRulesAdminTab() {
  const groups = Array.from(new Set((APP.rules || []).map(r => r.nhom).filter(Boolean)));
  document.getElementById('rlGroupSel').innerHTML = groups.map(g => `<option value="${esc(g)}">${esc(g)}</option>`).join('') + '<option value="__NEW__">+ Nhóm mới...</option>';
  renderRuleEditorChipsV31();
  document.getElementById('rulesAdminTableWrap').innerHTML = `<table class="tbl"><thead><tr><th>Mã</th><th>Nhóm</th><th>Nội dung &amp; Thẻ gợi ý</th><th>Điểm</th><th>Thao tác</th></tr></thead><tbody>` +
    (APP.rules || []).map(r => {
      const gy = Array.isArray(r.goiY) ? r.goiY : (Array.isArray(r.chiTietGoiY) ? r.chiTietGoiY : []);
      return `<tr><td><b>${esc(r.ma)}</b><div class="text-muted">${esc(r.kyHieu || '')}</div></td><td style="font-size:12px;">${esc(r.nhom)}</td><td><b>${esc(r.ten)}</b><div class="text-muted" style="font-size:11px;">${esc(gy.slice(0, 4).join(' • '))}</div></td><td class="${r.diem < 0 ? 'text-err' : (r.diem > 0 ? 'text-ok' : '')}"><b>${r.diem > 0 ? '+' : ''}${r.diem}</b></td><td><div class="icon-act-group"><button type="button" class="icon-btn icon-btn-edit" onclick="editRuleItemV31('${esc(r.ma)}')">${ICON_EDIT_SVG}</button><button type="button" class="icon-btn icon-btn-del" onclick="deleteRuleItemV31('${esc(r.ma)}')">${ICON_DEL_SVG}</button></div></td></tr>`;
    }).join('') + `</tbody></table>`;
}
function onRuleGroupSelectChange() { document.getElementById('rlGroupCustom').classList.toggle('hidden', document.getElementById('rlGroupSel').value !== '__NEW__'); }
function renderRuleEditorChipsV31() {
  document.getElementById('rlChipsContainer').innerHTML = (APP.ruleEditorChips || []).map((c, i) => `<span class="v39-tag" onclick="APP.ruleEditorChips.splice(${i},1);renderRuleEditorChipsV31();">${esc(c)} ✕</span>`).join('');
}
function addChipToRuleEditorV31() {
  const inp = document.getElementById('rlChipInput'), v = inp.value.trim();
  if (!v) return;
  if (APP.ruleEditorChips.indexOf(v) === -1) APP.ruleEditorChips.push(v);
  inp.value = ''; renderRuleEditorChipsV31();
}
function resetRuleEditorV31() {
  ['rlOldMa', 'rlMa', 'rlPoints', 'rlKyHieu', 'rlTen', 'rlGroupCustom', 'rlChipInput'].forEach(id => { const e = document.getElementById(id); if (e) e.value = ''; });
  APP.ruleEditorChips = []; renderRuleEditorChipsV31();
}
function editRuleItemV31(ma) {
  const r = (APP.rules || []).find(x => String(x.ma) === String(ma)); if (!r) return;
  document.getElementById('rlOldMa').value = r.ma; document.getElementById('rlMa').value = r.ma;
  document.getElementById('rlGroupSel').value = r.nhom; onRuleGroupSelectChange();
  document.getElementById('rlPoints').value = r.diem; document.getElementById('rlKyHieu').value = r.kyHieu || '';
  document.getElementById('rlTen').value = r.ten || ''; document.getElementById('rlMode').value = r.mode || r.phanHe || '1_TRUC_TAI_CONG & 3_DOT_XUAT';
  document.getElementById('rlRepeatMode').value = r.repeatMode || 'UNLIMITED';
  document.getElementById('rlRepeatMins').value = r.repeatMinutes || r.repeatMins || 0;
  document.getElementById('rlPriority').value = r.priority || 20;
  APP.ruleEditorChips = Array.isArray(r.goiY) ? r.goiY.slice() : (Array.isArray(r.chiTietGoiY) ? r.chiTietGoiY.slice() : []);
  renderRuleEditorChipsV31();
  window.scrollTo({ top: 120, behavior: 'smooth' });
}
function saveRuleEditorV31() {
  const grpSel = document.getElementById('rlGroupSel').value;
  const nhom = grpSel === '__NEW__' ? document.getElementById('rlGroupCustom').value.trim() : grpSel;
  const payload = {
    userRole: APP.user.role, userName: APP.user.name,
    oldMa: document.getElementById('rlOldMa').value.trim(),
    ma: document.getElementById('rlMa').value.trim(),
    nhom, ten: document.getElementById('rlTen').value.trim(),
    newPoints: Number(document.getElementById('rlPoints').value),
    kyHieu: document.getElementById('rlKyHieu').value.trim(),
    mode: document.getElementById('rlMode').value,
    repeatMode: document.getElementById('rlRepeatMode').value,
    repeatMinutes: Number(document.getElementById('rlRepeatMins').value) || 0,
    priority: Number(document.getElementById('rlPriority').value) || 20,
    goiY: APP.ruleEditorChips.slice()
  };
  if (!payload.ma || !payload.ten || isNaN(payload.newPoints)) { showToast('Cần nhập Mã VnEdu, Số điểm và Nội dung mô tả.', 'warn'); return; }
  runServer('addOrUpdateRuleByAdminV29', [payload], 'Đang lưu Mục điểm...', res => {
    showToast((res && res.message) || 'Hoàn tất.', (res && res.success) ? 'ok' : 'err');
    if (res && res.rules) { APP.rules = res.rules; resetRuleEditorV31(); renderRulesAdminTab(); buildLocalIndexes(null); saveSessionLocally({}); }
  });
}
function deleteRuleItemV31(ma) {
  openFinalConfirm('Xóa Mục điểm', `<div class="warn-box">Xác nhận xóa mục điểm mã <b>${esc(ma)}</b> khỏi danh mục chọn mới (điểm lịch sử vẫn được giữ nguyên)?</div>`, () => {
    runServer('deleteRuleByAdminV31', [{ userRole: APP.user.role, userName: APP.user.name, ma }], 'Đang xóa mục điểm...', res => {
      showToast((res && res.message) || 'Hoàn tất.', (res && res.success) ? 'ok' : 'err');
      if (res && res.rules) { APP.rules = res.rules; renderRulesAdminTab(); buildLocalIndexes(null); saveSessionLocally({}); }
    });
  });
}
function triggerMigrateLegacyV33() {
  openFinalConfirm('Chuẩn hóa Dữ liệu lịch sử', '<div class="warn-box">Hệ thống sẽ chuẩn hóa khung điểm & đồng bộ mã lịch sử. Xác nhận thực hiện?</div>', () => {
    runServer('migrateLegacyV33DataSafeV32', [{ userRole: APP.user.role, userName: APP.user.name }], 'Đang chuẩn hóa dữ liệu...', res => {
      showToast((res && res.message) || 'Hoàn tất.', (res && res.success) ? 'ok' : 'err');
      if (res && res.rules) { APP.rules = res.rules; renderRulesAdminTab(); buildLocalIndexes(null); }
    });
  });
}
function triggerRecalcWeeksV30() {
  const fW = document.getElementById('recalcFromW').value, tW = document.getElementById('recalcToW').value;
  const fNum = parseInt(String(fW).replace(/\D/g, ''), 10) || 10;
  const tNum = parseInt(String(tW).replace(/\D/g, ''), 10) || 35;
  openFinalConfirm('Tính lại điểm theo khoảng tuần', `<div class="warn-box">Tính lại toàn bộ điểm từ <b>${esc(fW)}</b> đến <b>${esc(tW)}</b> theo khung điểm hiện hành?</div>`, () => {
    runServer('recalculateAllWeeksScoringV30', [{ userRole: APP.user.role, userName: APP.user.name, fromWeek: fNum, toWeek: tNum, applyNewRulePts: true, syncWeeklySheets: true }], 'Đang tính lại dữ liệu...', res => {
      showToast((res && res.message) || 'Hoàn tất.', (res && res.success) ? 'ok' : 'err');
    });
  });
}

// --- 6.4 Tuần 1–9 & Chuyên cần (khớp saveManualWeek1To9Data / convertWeeks1To9ToNewScaleV32 / saveWeek1To9AttendanceOnlyV32) ---
function loadManualW19Editor() {
  const wk = document.getElementById('w19SelectWeek').value;
  runServer('getManualWeek1To9ForEditor', [wk], `Đang tải điểm ${wk}...`, res => {
    if (!res || !res.success) return;
    if (res.bounds) {
      if (document.getElementById('w19TargetMin')) document.getElementById('w19TargetMin').value = res.bounds.targetMin || 305;
      if (document.getElementById('w19TargetMax')) document.getElementById('w19TargetMax').value = res.bounds.targetMax || 455;
    }
    document.getElementById('w19TableWrap').innerHTML = `<table class="tbl"><thead><tr><th>Chi đoàn</th><th>GVCN</th><th>Điểm cũ</th><th>Quy đổi mới</th></tr></thead><tbody>` +
      (res.rows || []).map(r => `<tr><td><b>${esc(r.lop)}</b></td><td>${esc(r.gvcn)}</td><td><input type="number" step="0.1" class="inp w19-inp" data-lop="${esc(r.lop)}" value="${r.rawScore !== '' ? r.rawScore : ''}" style="max-width:110px;min-height:34px;"></td><td><b>${r.convertedScore !== '' ? r.convertedScore : '—'}</b></td></tr>`).join('') + `</tbody></table>`;
  });
}
function saveManualW19Editor() {
  const rows = Array.from(document.querySelectorAll('.w19-inp')).map(i => ({ lop: i.getAttribute('data-lop'), rawScore: Number(i.value) || 0 }));
  runServer('saveManualWeek1To9Data', [{
    userRole: APP.user.role, userName: APP.user.name, week: document.getElementById('w19SelectWeek').value,
    autoConvert: true,
    targetMin: Number(document.getElementById('w19TargetMin').value) || 305,
    targetMax: Number(document.getElementById('w19TargetMax').value) || 455,
    rows
  }], 'Đang lưu & quy đổi...', res => { showToast((res && res.message) || 'Hoàn tất.', (res && res.success) ? 'ok' : 'err'); if (res && res.success) loadManualW19Editor(); });
}
function triggerConvertAllW19() {
  runServer('convertWeeks1To9ToNewScaleV32', [{
    userRole: APP.user.role,
    targetMin: Number(document.getElementById('w19TargetMin').value) || 305,
    targetMax: Number(document.getElementById('w19TargetMax').value) || 455
  }], 'Đang quy đổi T1–9...', res => { showToast((res && res.message) || 'Hoàn tất.', (res && res.success) ? 'ok' : 'err'); if (res && res.success) loadManualW19Editor(); });
}
function loadW19AttStudents() {
  const cls = document.getElementById('w19AttClass').value, box = document.getElementById('w19AttStudentBox'); if (!cls || !box) return;
  fetchStudentsCached(cls, list => { box.innerHTML = list.map(s => `<label class="stu-item"><input type="checkbox" class="w19-att-cb" value="${esc(s.maHS)}" data-name="${esc(s.hoTen)}"><span>${s.stt}. ${esc(s.hoTen)} (${esc(s.maHS)})</span></label>`).join(''); });
}
function submitW19AttendanceOnly() {
  const students = Array.from(document.querySelectorAll('.w19-att-cb:checked')).map(c => ({ maHS: c.value, hoTen: c.getAttribute('data-name') }));
  if (!students.length) { showToast('Vui lòng chọn ít nhất 1 học sinh.', 'warn'); return; }
  runServer('saveWeek1To9AttendanceOnlyV32', [{
    userRole: APP.user.role, userName: APP.user.name,
    week: document.getElementById('w19AttWeek').value,
    className: document.getElementById('w19AttClass').value,
    attCode: document.getElementById('w19AttCode').value,
    soBuoi: Number(document.getElementById('w19AttQty').value) || 1,
    students
  }], 'Đang lưu Chuyên cần T1–9...', res => { showToast((res && res.message) || 'Hoàn tất.', (res && res.success) ? 'ok' : 'err'); if (res && res.success) document.querySelectorAll('.w19-att-cb').forEach(c => c.checked = false); });
}

// --- 6.5 Nhật ký (đọc đúng res.list + nút Hoàn tác), Bảo mật Thiết bị & Quét trùng ---
function runManualCleanAnomaliesUI_V352() {
  const incl = !!document.getElementById('chkCleanInclLocked').checked;
  openFinalConfirm('Quét dọn trùng & mâu thuẫn', `<div class="warn-box">Quét dọn toàn bộ trùng chuyên cần & lỗi mâu thuẫn HS vắng học (${incl ? 'BAO GỒM cả tuần đã khóa' : 'chỉ các tuần chưa khóa'})?</div>`, () => {
    runServer('runManualCleanAnomaliesV351', [{ userRole: APP.user.role, userName: APP.user.name, includeLocked: incl }], 'Đang quét dọn dữ liệu...', res => {
      showToast((res && res.message) || 'Hoàn tất.', (res && res.success) ? 'ok' : 'err');
      refreshServerTrashCountV396(); loadAuditLogsTable();
    });
  });
}
function loadAuditLogsTable() {
  runServer('getDeviceSecurityAlertsV395', [APP.user.role], false, secRes => {
    const wrap = document.getElementById('secDeviceAlertsWrap'); if (!wrap) return;
    const alerts = (secRes && secRes.list) ? secRes.list : [];
    wrap.innerHTML = !alerts.length
      ? '<div class="info-box"><b>Bảo mật Thiết bị (DeviceID):</b> Chưa phát hiện trường hợp đổi tên người khác trên cùng một máy.</div>'
      : `<div class="v395-sec-warn"><div class="flex-between mb-1"><b>Cảnh báo Bảo mật Thiết bị (${alerts.length} lượt đổi tên trên cùng máy)</b></div>` +
        `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Thời gian</th><th>Mã máy &amp; Lớp</th><th>Tên gốc → Tên mới</th><th>Bối cảnh</th></tr></thead><tbody>` +
        alerts.slice(0, 20).map(a => `<tr><td style="font-size:11.5px;">${esc(a.time)}</td><td><code>${esc(a.deviceId.slice(0, 12))}</code> <span class="pill pill-cyan">${esc(a.scope)}</span></td><td><b>${esc(a.prevName)}</b> → <b class="text-err">${esc(a.newName)}</b></td><td style="font-size:11.5px;">${esc(a.context)}</td></tr>`).join('') + `</tbody></table></div></div>`;
  });

  runServer('getUserActivityLogsForAdmin', [APP.user.role], 'Đang tải Nhật ký thao tác...', res => {
    if (!res || !res.success) return;
    const logs = res.list || res.logs || [];
    document.getElementById('auditTableWrap').innerHTML = `<table class="tbl"><thead><tr><th>Thời gian</th><th>Người thao tác</th><th>Hành động</th><th>Đối tượng</th><th>Chi tiết &amp; Lý do</th><th>Hoàn tác</th></tr></thead><tbody>` +
      (logs.slice(0, 120).map(l => {
        const actor = l.actor || l.user || '';
        const isWarn = String(l.warn || '').indexOf('CẢNH BÁO') >= 0;
        const alreadyRev = String(l.status || '').indexOf('HOÀN TÁC') >= 0;
        const revBtn = (l.hasSnapshot && !alreadyRev && l.rowIdx >= 2)
          ? `<button type="button" class="btn btn-outline btn-sm" style="min-height:28px;padding:2px 8px;font-size:11px;" onclick="revertAuditLogRowV397(${l.rowIdx})">Khôi phục</button>`
          : `<span class="text-muted" style="font-size:11px;">${esc(l.status || '—')}</span>`;
        return `<tr><td style="font-size:11.5px;">${esc(l.time)}</td><td><b>${esc(actor)}</b><div class="text-muted">${esc(l.role)}</div></td><td><span class="pill ${isWarn ? 'pill-red' : 'pill-blue'}">${esc(l.action)}</span></td><td style="font-size:12px;">${esc(l.target)}<div class="text-muted" style="font-size:11px;">${esc(l.period || '')}</div></td><td style="font-size:11.5px;"><div><b>Cũ:</b> ${esc(l.oldData || '—')}</div><div><b>Mới:</b> ${esc(l.newData || '—')}</div>${l.reason ? `<div class="text-muted">Lý do: ${esc(l.reason)}</div>` : ''}</td><td>${revBtn}</td></tr>`;
      }).join('') || '<tr><td colspan="6" class="text-center text-muted">Chưa có nhật ký.</td></tr>') + `</tbody></table>`;
  });
}
function revertAuditLogRowV397(logRowIdx) {
  openFinalConfirm('Hoàn tác từ Nhật ký kiểm toán', '<div class="warn-box">Khôi phục lại nguyên trạng bản ghi gốc từ dòng nhật ký này?</div>', () => {
    runServer('revertActivityLogByAdmin', [{ userRole: APP.user.role, adminName: APP.user.name, logRowIdx }], 'Đang hoàn tác...', res => {
      showToast((res && res.message) || 'Hoàn tất.', (res && res.success) ? 'ok' : 'err');
      if (res && res.success) loadAuditLogsTable();
    });
  });
}

// --- 6.6 Tài khoản PIN (khớp saveAdminUser / deleteAdminUser) ---
function loadAdminUsersTab() {
  runServer('getAdminUsersList', [APP.user.role], 'Đang tải danh sách tài khoản...', res => {
    if (!res || !res.success) return;
    APP.adminUsers = res.list || [];
    renderAdminUsersTable();
  });
}
function renderAdminUsersTable() {
  document.getElementById('usersAdminTableWrap').innerHTML = `<table class="tbl"><thead><tr><th>Họ tên / Đơn vị</th><th>Vai trò</th><th>PIN</th><th>Phạm vi</th><th>Thao tác</th></tr></thead><tbody>` +
    (APP.adminUsers || []).map(u => {
      const safeName = esc(u.name).replace(/'/g, "\\'");
      return `<tr><td><b>${esc(u.name)}</b><div class="text-muted" style="font-size:11.5px;">${esc(u.note || '')}</div></td><td><span class="pill pill-blue">${esc(u.role)}</span></td><td><code>${esc(u.pin)}</code></td><td><b>${esc(u.scope)}</b></td><td><div class="icon-act-group">` +
        `<button type="button" class="icon-btn icon-btn-edit" title="Sửa tài khoản" onclick="editAdminUserRow(${u.rowIdx})">${ICON_EDIT_SVG}</button>` +
        `<button type="button" class="icon-btn icon-btn-edit" title="Thu hồi Sinh trắc học (Vân tay/Face ID)" onclick="revokeUserBioAdminV396('${safeName}')">${SVG_V39.bio(15)}</button>` +
        `<button type="button" class="icon-btn icon-btn-del" title="Xóa tài khoản" onclick="deleteAdminUserRow(${u.rowIdx},'${safeName}')">${ICON_DEL_SVG}</button>` +
        `</div></td></tr>`;
    }).join('') + `</tbody></table>`;
}
function revokeUserBioAdminV396(targetName) {
  openFinalConfirm('Thu hồi Sinh trắc học từ xa', `<div class="warn-box">Vô hiệu hóa toàn bộ khóa <b>Vân tay / Khuôn mặt</b> đã đăng ký của <b>${esc(targetName)}</b> (yêu cầu đăng nhập lại bằng mật khẩu)?</div>`, () => {
    runServer('revokeBiometricCredV396', [{ userRole: APP.user.role, targetName }], 'Đang thu hồi sinh trắc học...', res => {
      showToast((res && res.message) || 'Hoàn tất.', (res && res.success) ? 'ok' : 'err');
      if (res && res.success) playVoiceConfirmBeep(true);
    });
  });
}
function onUsrStuPickInputV395() {
  const q = (document.getElementById('usrStuPickSearch') || {}).value || '', drop = document.getElementById('usrStuPickDrop');
  if (!drop) return; if (!q.trim()) { drop.classList.add('hidden'); return; }
  const hits = searchStudentsSmartV39(q, 20).items; drop.classList.remove('hidden');
  drop.innerHTML = hits.length
    ? hits.map((s, i) => `<div class="v39-drop-row" data-upi="${i}"><div><b>${esc(s.hoTen)}</b><div class="text-muted" style="font-size:11px;">Mã: ${esc(s.maHS)}${s.ngaySinh ? ' • ' + esc(s.ngaySinh) : ''}</div></div><span class="pill pill-cyan">${esc(s.lop)}</span></div>`).join('')
    : `<div class="text-muted text-center" style="padding:8px;">Không thấy HS khớp "${esc(q)}"</div>`;
  drop.querySelectorAll('.v39-drop-row').forEach((el, i) => {
    el.onclick = () => {
      const s = hits[i];
      if (!usrBatchPickedStudentsV395.some(x => x.maHS === s.maHS && x.lop === s.lop)) usrBatchPickedStudentsV395.push({ lop: s.lop, maHS: s.maHS, hoTen: s.hoTen });
      renderUsrBatchPickedTagsV395();
      document.getElementById('usrStuPickSearch').value = ''; drop.classList.add('hidden');
    };
  });
}
function renderUsrBatchPickedTagsV395() {
  document.getElementById('usrBatchPickedTags').innerHTML = usrBatchPickedStudentsV395.map((s, i) => `<span class="v39-tag" onclick="usrBatchPickedStudentsV395.splice(${i},1);renderUsrBatchPickedTagsV395();">${esc(s.hoTen)} (${esc(s.lop)}) ✕</span>`).join('');
}
function createBatchUsersAutoPinV395() {
  if (!usrBatchPickedStudentsV395.length) { showToast('Hãy tìm và chọn ít nhất 1 học sinh trước.', 'warn'); return; }
  const role = document.getElementById('usrBatchRole').value;
  const title = document.getElementById('usrBatchTitle').value.trim() || (role === 'SAO_DO' ? 'Sao đỏ' : 'Ban Cán sự');
  runServer('createBatchUsersWithAutoPinV395', [{
    userRole: APP.user.role, userName: APP.user.name, role, title, students: usrBatchPickedStudentsV395
  }], 'Đang cấp tài khoản & sinh PIN tự động...', res => {
    showToast((res && res.message) || 'Hoàn tất.', (res && res.success) ? 'ok' : 'err');
    if (res && res.success) {
      playVoiceConfirmBeep(true);
      usrBatchPickedStudentsV395 = []; renderUsrBatchPickedTagsV395();
      if (res.list) { APP.adminUsers = res.list; renderAdminUsersTable(); }
      const combined = [].concat(res.created || [], res.merged || []);
      usrLastCreatedBatchV395 = combined;
      const box = document.getElementById('usrNewCreatedBox');
      if (box && combined.length) {
        box.classList.remove('hidden');
        box.innerHTML = `<div class="info-box mt-2"><div class="flex-between mb-1"><b class="text-ok">Danh sách Người dùng mới cấp PIN (${combined.length})</b><button type="button" class="btn btn-cyan btn-sm" onclick="copyNewCreatedPinsV395()">Sao chép gửi Zalo</button></div>` +
          `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Lớp</th><th>Tài khoản hiển thị</th><th>Vai trò</th><th>Mã PIN mới</th></tr></thead><tbody>` +
          combined.map(x => `<tr><td><b>${esc(x.lop)}</b></td><td><b>${esc(x.displayName)}</b></td><td><span class="pill pill-blue">${esc(x.role)}</span></td><td><b class="text-royal" style="font-size:14px;">${esc(x.pin)}</b></td></tr>`).join('') + `</tbody></table></div></div>`;
      }
    }
  });
}
function copyNewCreatedPinsV395() {
  if (!usrLastCreatedBatchV395.length) return;
  const txt = 'DANH SÁCH MÃ PIN ĐĂNG NHẬP HỆ THỐNG THI ĐUA (GIỮ BÍ MẬT):\n' + usrLastCreatedBatchV395.map((x, i) => `${i + 1}. ${x.displayName} | PIN: ${x.pin}`).join('\n');
  navigator.clipboard.writeText(txt).then(() => { playVoiceConfirmBeep(true); showToast('Đã sao chép danh sách PIN mới!', 'ok'); }).catch(() => showToast('Không thể sao chép tự động.', 'warn'));
}

function editAdminUserRow(rowIdx) {
  const u = (APP.adminUsers || []).find(x => x.rowIdx === rowIdx); if (!u) return;
  document.getElementById('usrRowIdx').value = u.rowIdx; document.getElementById('usrName').value = u.name;
  document.getElementById('usrRole').value = u.role; document.getElementById('usrPin').value = u.pin;
  document.getElementById('usrScope').value = u.scope; document.getElementById('usrNote').value = u.note || '';
}
function resetAdminUserForm() { ['usrRowIdx', 'usrName', 'usrPin', 'usrNote'].forEach(id => document.getElementById(id).value = ''); document.getElementById('usrScope').value = 'ALL'; }
function saveAdminUserForm() {
  const roleVal = document.getElementById('usrRole').value;
  const payload = {
    userRole: APP.user.role, userName: APP.user.name,
    rowIdx: Number(document.getElementById('usrRowIdx').value) || 0,
    name: document.getElementById('usrName').value.trim(),
    role: roleVal,
    pin: document.getElementById('usrPin').value.trim(),
    perms: roleVal === 'HOC_SINH' ? 'VIEW' : 'EDIT',
    scope: document.getElementById('usrScope').value.trim() || 'ALL',
    note: document.getElementById('usrNote').value.trim()
  };
  if (!payload.name || !payload.pin) { showToast('Cần nhập Họ tên và Mã PIN.', 'warn'); return; }
  if (payload.pin !== '0000' && (payload.pin.length < 6 || payload.pin.length > 12)) { showToast('Mã PIN phải từ 6 đến 12 ký tự (trừ mã 0000).', 'warn'); return; }
  runServer('saveAdminUser', [payload], 'Đang lưu tài khoản...', res => {
    showToast((res && res.message) || 'Hoàn tất.', (res && res.success) ? 'ok' : 'err');
    if (res && res.success) { resetAdminUserForm(); if (res.list) { APP.adminUsers = res.list; renderAdminUsersTable(); } else loadAdminUsersTab(); }
  });
}
function deleteAdminUserRow(rowIdx, name) {
  openFinalConfirm('Xóa Tài khoản', `<div class="warn-box">Xác nhận xóa tài khoản <b>${esc(name)}</b>?</div>`, () => {
    runServer('deleteAdminUser', [{ userRole: APP.user.role, userName: APP.user.name, rowIdx }], 'Đang xóa tài khoản...', res => {
      showToast((res && res.message) || 'Hoàn tất.', (res && res.success) ? 'ok' : 'err');
      if (res && res.success) { if (res.list) { APP.adminUsers = res.list; renderAdminUsersTable(); } else loadAdminUsersTab(); }
    });
  });
}

// --- 6.7 Học sinh 25 lớp & Đa Năm học (khớp saveAdminStudent / deleteAdminStudent / archiveAndStartNewSchoolYearV31 / importStudentsBulkByAdminV31) ---
function loadAdminStudentsTab() {
  const cls = document.getElementById('admStuClass').value; if (!cls) return;
  runServer('getStudentsByClass', [cls], `Đang tải DS lớp ${cls}...`, res => {
    const list = (res && res.students) ? res.students : [];
    APP.studentsCache[cls] = list;
    document.getElementById('admStuTableWrap').innerHTML = `<table class="tbl"><thead><tr><th>STT</th><th>Mã HS</th><th>Họ và tên</th><th>Ngày sinh</th><th>Thao tác</th></tr></thead><tbody>` +
      (list.map(s => `<tr><td>${s.stt}</td><td><code>${esc(s.maHS)}</code></td><td><b>${esc(s.hoTen)}</b></td><td>${esc(s.ngaySinh || '')}</td><td><div class="icon-act-group"><button type="button" class="icon-btn icon-btn-edit" onclick="editAdminStudentRow(${s.rowIdx || 0},'${esc(s.maHS)}','${esc(s.hoTen).replace(/'/g, "\\'")}','${esc(s.ngaySinh || '')}')">${ICON_EDIT_SVG}</button><button type="button" class="icon-btn icon-btn-del" onclick="deleteAdminStudentRow(${s.rowIdx || 0},'${esc(s.hoTen).replace(/'/g, "\\'")}')">${ICON_DEL_SVG}</button></div></td></tr>`).join('') || '<tr><td colspan="5" class="text-center text-muted">Chưa có học sinh.</td></tr>') + `</tbody></table>`;
  });
}
function editAdminStudentRow(rowIdx, maHS, hoTen, dob) {
  document.getElementById('admStuRowIdx').value = rowIdx || ''; document.getElementById('admStuCode').value = maHS || '';
  document.getElementById('admStuName').value = hoTen || ''; document.getElementById('admStuDob').value = dob || '';
}
function resetAdminStudentForm() { ['admStuRowIdx', 'admStuCode', 'admStuName', 'admStuDob'].forEach(id => document.getElementById(id).value = ''); }
function saveAdminStudentForm() {
  const payload = {
    userRole: APP.user.role, userName: APP.user.name, className: document.getElementById('admStuClass').value,
    rowIdx: Number(document.getElementById('admStuRowIdx').value) || 0,
    maHS: document.getElementById('admStuCode').value.trim(), hoTen: document.getElementById('admStuName').value.trim(),
    ngaySinh: document.getElementById('admStuDob').value.trim()
  };
  if (!payload.hoTen) { showToast('Cần nhập Họ và tên học sinh.', 'warn'); return; }
  runServer('saveAdminStudent', [payload], 'Đang lưu Học sinh...', res => {
    showToast((res && res.message) || 'Hoàn tất.', (res && res.success) ? 'ok' : 'err');
    if (res && res.success) { resetAdminStudentForm(); loadAdminStudentsTab(); syncOfflineCatalogV39(true); }
  });
}
function deleteAdminStudentRow(rowIdx, hoTen) {
  openFinalConfirm('Xóa Học sinh', `<div class="warn-box">Chuyển học sinh <b>${esc(hoTen)}</b> vào Thùng rác và xóa khỏi lớp ${esc(document.getElementById('admStuClass').value)}?</div>`, () => {
    runServer('deleteAdminStudent', [{ userRole: APP.user.role, userName: APP.user.name, className: document.getElementById('admStuClass').value, rowIdx }], 'Đang xóa học sinh...', res => {
      showToast((res && res.message) || 'Hoàn tất.', (res && res.success) ? 'ok' : 'err');
      if (res && res.success) { refreshServerTrashCountV396(); loadAdminStudentsTab(); syncOfflineCatalogV39(true); }
    });
  });
}

function loadAcademicYearTab() {
  runServer('getAcademicYearManagementV31', [APP.user.role], false, res => {
    if (!res || !res.success) return;
    const list = res.archives || [];
    document.getElementById('syArchivesWrap').innerHTML = !list.length ? '' : `<div class="info-box"><b>Các bản sao lưu năm học cũ:</b><ul style="margin:6px 0 0;padding-left:18px;">` +
      list.map(a => `<li>${a.url && a.url.indexOf('http') === 0 ? `<a href="${esc(a.url)}" target="_blank" rel="noopener"><b>${esc(a.year || a.name)}</b></a>` : `<b>${esc(a.year || a.name)}</b>`} (${esc(a.archivedAt || a.time || '')} • ${esc(a.note || '')})</li>`).join('') + `</ul></div>`;
  });
}
function triggerStartNewSchoolYearV31() {
  const ny = document.getElementById('syNewYear').value.trim(), mode = document.getElementById('syRolloverMode').value;
  if (!ny) { showToast('Vui lòng nhập Tên năm học mới.', 'warn'); return; }
  openFinalConfirm('Khởi tạo Năm học mới', `<div class="warn-box">Hệ thống sẽ sao lưu toàn bộ năm học hiện tại lên Google Drive rồi chuyển sang năm học <b>${esc(ny)}</b>. Xác nhận thực hiện?</div>`, () => {
    runServer('archiveAndStartNewSchoolYearV31', [{ userRole: APP.user.role, adminName: APP.user.name, newSchoolYear: ny, studentRolloverMode: mode }], 'Đang sao lưu & khởi tạo năm học mới...', res => { showToast((res && res.message) || 'Hoàn tất.', (res && res.success) ? 'ok' : 'err'); if (res && res.success) loadAcademicYearTab(); });
  });
}
function triggerBulkImportStudentsV31() {
  const cls = document.getElementById('syImportClass').value, raw = document.getElementById('syImportText').value.trim();
  if (!raw) { showToast('Vui lòng dán danh sách học sinh từ Excel.', 'warn'); return; }
  runServer('importStudentsBulkByAdminV31', [{ userRole: APP.user.role, adminName: APP.user.name, className: cls, rawText: raw }], `Đang nhập danh sách lớp ${cls}...`, res => {
    showToast((res && res.message) || 'Hoàn tất.', (res && res.success) ? 'ok' : 'err');
    if (res && res.success) { document.getElementById('syImportText').value = ''; syncOfflineCatalogV39(true); }
  });
}

// --- 6.8 Hàng đợi Admin phê duyệt khẩn (VÁ ĐÚNG APPROVE + it.module + maYC CHỐNG DUYỆT NHẦM) ---
function openAdminUrgentModal() {
  const list = APP.pendingOverwrites || [], bd = document.getElementById('adminUrgentBody');
  bd.innerHTML = !list.length ? '<div class="info-box text-center text-ok">Hiện không có đề nghị hoặc cảnh báo nào chờ duyệt.</div>'
    : list.map(it => {
        const modLabel = it.module || it.moduleName || 'Đề nghị Admin duyệt';
        const isSec = modLabel.indexOf('Bảo mật') >= 0;
        const safeCode = esc(it.maYC || '').replace(/'/g, "\\'");
        return `<div class="card" style="padding:11px;margin-bottom:8px;border-left:4px solid ${isSec ? 'var(--err)' : 'var(--warn)'};">
          <div class="flex-between mb-1"><b>${esc(it.maYC)} • ${esc(modLabel)}</b><span class="pill ${isSec ? 'pill-red' : 'pill-amber'}">${esc(it.lop || 'ALL')} • ${esc(it.week || '')}</span></div>
          <div class="text-muted" style="font-size:11.5px;">Người gửi: <b>${esc(it.actorName)}</b> (${esc(it.time)})</div>
          <div class="mt-1" style="font-size:12.5px;"><b>Cũ:</b> ${esc(it.oldSummary)}<br><b>Mới:</b> ${esc(it.newSummary)}<br><b>Lý do:</b> ${esc(it.reason)}</div>
          <div class="flex-wrap mt-2">
            <button type="button" class="btn btn-ok btn-sm" onclick="resolveUrgentItemAdmin(${it.rowIdx},'APPROVE','${safeCode}')">${isSec ? 'Đã kiểm tra (Đóng)' : 'Chấp thuận &amp; Áp dụng'}</button>
            <button type="button" class="btn btn-ghost btn-sm" onclick="resolveUrgentItemAdmin(${it.rowIdx},'REJECT','${safeCode}')">Từ chối</button>
            <button type="button" class="btn btn-err btn-sm" onclick="forceDeleteUrgentItemAdminV396(${it.rowIdx},'${safeCode}')">Xóa mục kẹt</button>
          </div></div>`;
      }).join('');
  openModal('modalAdminUrgent');
}
function resolveUrgentItemAdmin(rowIdx, decision, maYC) {
  runServer('resolveOverwriteRequestByAdminV29', [{ userRole: APP.user.role, adminName: APP.user.name, rowIdx, maYC: maYC || '', decision }], 'Đang xử lý yêu cầu...', res => {
    showToast((res && res.message) || 'Hoàn tất.', (res && res.success) ? 'ok' : 'err');
    if (res && Array.isArray(res.pendingOverwrites)) {
      APP.pendingOverwrites = res.pendingOverwrites;
    } else if (res && res.success) {
      APP.pendingOverwrites = (APP.pendingOverwrites || []).filter(x => (maYC ? x.maYC !== maYC : x.rowIdx !== rowIdx));
    }
    updateUrgentTopBadge(); openAdminUrgentModal();
    if (res && res.success) playVoiceConfirmBeep(true);
  });
}
function forceDeleteUrgentItemAdminV396(rowIdx, maYC) {
  openFinalConfirm('Xóa mục không duyệt được (Mất dấu)', `<div class="warn-box">Xóa hẳn đề nghị <b>${esc(maYC || ('#' + rowIdx))}</b> khỏi Hàng đợi Admin phê duyệt (không thay đổi sổ điểm)?</div>`, () => {
    runServer('omniSearchServerV396', [{ action: 'FORCE_DELETE_PENDING_V396', userRole: APP.user.role, adminName: APP.user.name, rowIdx, maYC }], 'Đang xóa mục kẹt...', res => {
      showToast((res && res.message) || 'Hoàn tất.', (res && res.success) ? 'ok' : 'err');
      if (res && res.success) {
        playVoiceConfirmBeep(true);
        APP.pendingOverwrites = (APP.pendingOverwrites || []).filter(x => (maYC ? x.maYC !== maYC : x.rowIdx !== rowIdx));
        updateUrgentTopBadge(); openAdminUrgentModal();
      }
    });
  });
}

// ============================================================================
// 7. PHÂN HỆ 7: ĐIỂM DANH SAO ĐỎ, BÁO CÁO, LỊCH TRỰC CHÉO, BCS & BTV
// ============================================================================
const SD_ATT = { portal: null, reportRows: [], pickedIds: new Set(), editingRec: null };

function getThuVNFromIsoV396(iso) {
  const ms = isoToMidMs(iso || getTodayIso());
  const d = ms ? new Date(ms) : new Date();
  const dow = d.getDay();
  const vnCode = dow === 0 ? 8 : (dow + 1);
  const labels = { 2: 'Thứ Hai', 3: 'Thứ Ba', 4: 'Thứ Tư', 5: 'Thứ Năm', 6: 'Thứ Sáu', 7: 'Thứ Bảy', 8: 'Chủ Nhật' };
  return { vnCode, label: labels[vnCode] || '' };
}

function setSdAttQuickDateOffsetV396(off) {
  const d = new Date(); d.setDate(d.getDate() + off); const p = n => String(n).padStart(2, '0');
  const el = document.getElementById('sdAttDate');
  if (el) el.value = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  playVoiceConfirmBeep(true);
  loadV352SaoDoAttendancePortal();
}

function onSdDutyDateChangedV396() {
  const iso = (document.getElementById('sdDutyDate') || {}).value;
  if (iso) {
    const wk = findWeekLocal(iso);
    const sel = document.getElementById('sdDutyWeek');
    if (sel && wk) sel.value = wk;
  }
  loadSaoDoPortalV31();
}

function openHub7Default() {
  const td = getTodayIso();
  if (document.getElementById('sdAttDate') && !document.getElementById('sdAttDate').value) document.getElementById('sdAttDate').value = td;
  if (document.getElementById('sdAttTime')) document.getElementById('sdAttTime').value = getNowTimeHHMM();
  if (document.getElementById('sdDutyDate') && !document.getElementById('sdDutyDate').value) document.getElementById('sdDutyDate').value = td;
  switchHub7Tab('h7Attendance', document.getElementById('btnTabH7Attendance'));
}
function switchHub7Tab(panelId, btn) {
  document.querySelectorAll('#viewHub7 .tab-btn').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  ['h7Attendance', 'h7Duty', 'h7SaoDo', 'h7Bcs', 'h7Btv', 'h7Guide'].forEach(id => {
    const el = document.getElementById(id); if (el) el.classList.toggle('hidden', id !== panelId);
  });
  syncSdFloatingBar();
  if (panelId === 'h7Attendance') { loadV352SaoDoAttendancePortal(); loadV352SaoDoAttendanceReport(); }
  else if (panelId === 'h7Duty' || panelId === 'h7SaoDo' || panelId === 'h7Bcs' || panelId === 'h7Btv') {
    loadSaoDoPortalV31();
  }
}

function syncSdFloatingBar() {
  const bar = document.getElementById('v356SdFloatingBar'); if (!bar) return;
  const inH7 = APP.activeHub === 7 && !document.getElementById('h7Attendance').classList.contains('hidden');
  const isAdmin = APP.user && APP.user.role === 'ADMIN';
  const cnt = SD_ATT.pickedIds.size;
  const adminBar = document.getElementById('sdAttAdminBar');
  const barOffScreen = adminBar ? (adminBar.getBoundingClientRect().bottom < 70) : false;
  const show = inH7 && isAdmin && (cnt > 0 || barOffScreen);
  bar.classList.toggle('hidden', !show);
  if (!show) return;
  document.getElementById('v356FltCountTxt').textContent = `Đã chọn: ${cnt}`;
  document.getElementById('v356FltClearBtn').classList.toggle('hidden', cnt === 0);
}

function normalizeSaoDoAttendancePortalV396(res, isoDate, dateVN, showAll) {
  const sc = normalizeSdScheduleCfgV397((res && (res.scheduleConfig || res.config)) || V39.saoDoCfg);
  const thuInfo = getThuVNFromIsoV396(isoDate);

  let dutyGrades = (res && Array.isArray(res.scheduledGrades) && res.scheduledGrades.length) ? res.scheduledGrades.map(String)
                 : ((res && Array.isArray(res.dutyGrades) && res.dutyGrades.length) ? res.dutyGrades.map(String) : []);
  if (!dutyGrades.length) {
    if (sc.k10.indexOf(thuInfo.vnCode) >= 0) dutyGrades.push('10');
    if (sc.k11.indexOf(thuInfo.vnCode) >= 0) dutyGrades.push('11');
    if (sc.k12.indexOf(thuInfo.vnCode) >= 0) dutyGrades.push('12');
  }

  let rawList = (res && (res.items || res.roster || res.members || res.list)) || [];
  let usedFallback = false;
  if (!rawList.length) {
    const srcPool = (V39.saoDoRoster && V39.saoDoRoster.length) ? V39.saoDoRoster
      : ((APP.saoDoPortal && Array.isArray(APP.saoDoPortal.saoDoList)) ? APP.saoDoPortal.saoDoList : []);
    if (srcPool.length) {
      usedFallback = true;
      rawList = srcPool.filter(m => {
        const g = String(m.lop || '').slice(0, 2);
        return showAll || !dutyGrades.length || dutyGrades.indexOf(g) >= 0;
      });
    }
  }

  const roster = rawList.map((m, idx) => {
    const lop = String(m.lop || m.className || '').trim();
    const hoTen = String(m.hoTen || m.name || '').trim();
    const maHS = String(m.maHS || m.studentId || '').trim();
    const chucDanh = String(m.chucDanh || m.chucVu || m.role || 'Sao đỏ').trim();
    const key = String(m.key || m.memberKey || (`${lop}|${maHS || normVN(hoTen)}|${idx}`));
    const status = String(m.status || m.statusCode || '').trim().toUpperCase();
    const marked = (m.marked === true || status !== '');
    const timeEval = String(m.timeEval || '').trim();
    let tierCode = '';
    if (status === 'CO_MAT') {
      if (timeEval.indexOf('Đúng') >= 0) tierCode = 'ONTIME';
      else if (timeEval.indexOf('Sát') >= 0) tierCode = 'NEAR';
      else if (timeEval.indexOf('Trễ') >= 0) tierCode = 'LATE';
      else tierCode = 'ONTIME';
    }
    const pts = Number(m.points) || 0;
    const statusLabel = marked
      ? (timeEval ? `${timeEval}${pts !== 0 ? ` (${pts > 0 ? '+' : ''}${pts}đ)` : ' (0đ)'}` : (status === 'VANG_CO_PHEP' ? 'Vắng có phép (0đ)' : (status === 'VANG_KHONG_PHEP' ? 'Vắng không phép (-5đ)' : 'Có mặt')))
      : 'Chưa điểm danh';
    return {
      key, lop, maHS, hoTen, chucDanh, marked, status, tierCode, statusLabel,
      presentTime: m.presentTime || '',
      recordId: m.recordId || m.id || '',
      viaQr: /Quét QR|QR/i.test(String(m.recordedBy || '') + ' ' + String(m.note || '')),
      note: m.note || '',
      dateVN: m.dateVN || dateVN
    };
  }).filter(m => m.hoTen);

  roster.sort((a, b) => (a.marked === b.marked ? 0 : (a.marked ? 1 : -1)) || a.lop.localeCompare(b.lop) || a.hoTen.localeCompare(b.hoTen, 'vi'));

  const stats = {
    total: roster.length,
    ontime: roster.filter(m => m.tierCode === 'ONTIME').length,
    near: roster.filter(m => m.tierCode === 'NEAR').length,
    late: roster.filter(m => m.tierCode === 'LATE').length,
    vcp: roster.filter(m => m.status === 'VANG_CO_PHEP').length,
    vkp: roster.filter(m => m.status === 'VANG_KHONG_PHEP').length,
    pending: roster.filter(m => !m.marked).length
  };

  return {
    success: true,
    dateVN: (res && res.dateVN) || dateVN,
    thu: (res && (res.thuLabel || res.thu)) || thuInfo.label,
    dutyGrades, scheduleConfig: sc, roster, stats, usedFallback
  };
}

function loadV352SaoDoAttendancePortal() {
  const isoDate = (document.getElementById('sdAttDate') || {}).value || getTodayIso();
  const dateVN = isoToVN(isoDate);
  const showAll = !!(document.getElementById('sdAttShowAllGrades') && document.getElementById('sdAttShowAllGrades').checked);
  const applyPortal = res => {
    const norm = normalizeSaoDoAttendancePortalV396(res, isoDate, dateVN, showAll);
    renderV352SaoDoPortalHeaderAndList(norm);
  };
  runServer('getSaoDoAttendancePortalV352', [{ date: dateVN, showAllGrades: showAll, userRole: APP.user ? APP.user.role : '' }], 'Đang tải danh sách trực Sao đỏ...', res => applyPortal(res), () => applyPortal(null));
}

function renderV352SaoDoPortalHeaderAndList(res) {
  SD_ATT.portal = res; SD_ATT.pickedIds.clear();
  if (res.scheduleConfig) V39.saoDoCfg = res.scheduleConfig;
  const isAdmin = APP.user && APP.user.role === 'ADMIN';
  const b = document.getElementById('sdAttSchedBanner');
  if (b) {
    b.innerHTML = `<b>${esc(res.thu || '')}, ${esc(res.dateVN || '')}</b> • Khối trực: <b class="text-royal">${esc((res.dutyGrades || []).map(g => 'Khối ' + g).join(', ') || 'Ngày nghỉ')}</b>` +
      ` • Đúng giờ ≤ <b>${esc((res.scheduleConfig && res.scheduleConfig.ontimeCutoff) || '06:40')}</b> (+5đ) | Trễ &gt; <b>${esc((res.scheduleConfig && res.scheduleConfig.lateAfter) || '06:45')}</b>` +
      (res.usedFallback ? ' <span class="pill pill-cyan" style="font-size:10.5px;">Đồng bộ từ DS Sao đỏ</span>' : '');
  }
  const sm = res.stats || { total: 0, ontime: 0, near: 0, late: 0, vcp: 0, vkp: 0 };
  document.getElementById('sdAttStatsStrip').innerHTML =
    `<div class="stat-card sc-total"><div class="stat-val">${sm.total}</div><div class="stat-lbl">Phân công trực</div></div>` +
    `<div class="stat-card sc-plus"><div class="stat-val">${sm.ontime}</div><div class="stat-lbl">Đúng giờ (+5đ)</div></div>` +
    `<div class="stat-card sc-rank"><div class="stat-val">${sm.near + sm.late}</div><div class="stat-lbl">Sát / Trễ giờ</div></div>` +
    `<div class="stat-card sc-minus"><div class="stat-val">${sm.vcp}/${sm.vkp}</div><div class="stat-lbl">Vắng CP / KP</div></div>`;
  document.getElementById('sdAttAdminBar').classList.toggle('hidden', !isAdmin);
  renderV352SaoDoChecklist();
}

function renderV352SaoDoChecklist() {
  const res = SD_ATT.portal; if (!res) return;
  const isAdmin = APP.user && APP.user.role === 'ADMIN', list = res.roster || [];
  document.getElementById('sdAttPickedCnt').textContent = SD_ATT.pickedIds.size;
  const chkAll = document.getElementById('sdAttChkAll');
  const pendingItems = list.filter(m => !m.marked);
  if (chkAll) chkAll.checked = pendingItems.length > 0 && pendingItems.every(m => SD_ATT.pickedIds.has(m.key));

  document.getElementById('sdAttChecklistWrap').innerHTML = !list.length
    ? '<div class="info-box text-center text-muted">Không có Sao đỏ trực theo lịch ngày này — hãy tích chọn <b>"Hiện cả 3 khối"</b> hoặc kiểm tra tab <b>Đội Sao đỏ</b>.</div>'
    : list.map(m => {
        const picked = SD_ATT.pickedIds.has(m.key);
        const stCls = m.tierCode === 'ONTIME' ? 'sd-sb-ontime' : (m.tierCode === 'NEAR' ? 'sd-sb-near' : (m.tierCode === 'LATE' ? 'sd-sb-late' : (m.status === 'VANG_CO_PHEP' ? 'sd-sb-vcp' : (m.status === 'VANG_KHONG_PHEP' ? 'sd-sb-vkp' : 'sd-sb-wait'))));
        const safeKey = esc(m.key).replace(/'/g, "\\'");
        const actsHtml = !isAdmin ? '' : (m.marked
          ? `<div class="sd-att-acts">
               <button type="button" class="icon-btn icon-btn-edit" title="Sửa điểm danh" onclick="openEditV352SaoDoAttModal('${esc(m.recordId || '')}','${safeKey}')">${ICON_EDIT_SVG}</button>
               <button type="button" class="icon-btn icon-btn-del" title="Xóa điểm danh (tự hoàn điểm)" onclick="deleteV395SaoDoAttRow('${esc(m.recordId || '')}','${esc(res.dateVN)}','${esc(m.lop)}','${esc(m.hoTen).replace(/'/g, "\\'")}')">${ICON_DEL_SVG}</button>
             </div>`
          : `<div class="sd-att-acts">
               <button type="button" class="sd-row-act sd-ra-ok" title="Có mặt" onclick="submitV352SaoDoSingle('${safeKey}','CO_MAT')">${SVG_V39.check(15)}</button>
               <button type="button" class="sd-row-act sd-ra-vcp" title="Vắng có phép" onclick="submitV352SaoDoSingle('${safeKey}','VANG_CO_PHEP')">${SVG_V39.vcp(15)}</button>
               <button type="button" class="sd-row-act sd-ra-vkp" title="Vắng không phép (-5đ)" onclick="submitV352SaoDoSingle('${safeKey}','VANG_KHONG_PHEP')">${SVG_V39.x(15)}</button>
             </div>`);
        return `<div class="sd-att-card ${m.marked ? 'is-marked' : (picked ? 'is-picked' : '')}">
          ${isAdmin && !m.marked ? `<input type="checkbox" class="sd-att-cb" ${picked ? 'checked' : ''} onchange="toggleV352SaoDoItem('${safeKey}',this.checked)">` : ''}
          <div class="sd-att-info">
            <div class="sd-att-name"><span class="pill pill-cyan" style="padding:1px 7px;font-size:11px;">${esc(m.lop)}</span> ${esc(m.hoTen)}${m.viaQr ? '<span class="sd-qr-tag">QR</span>' : ''}</div>
            <div class="sd-att-meta">${esc(m.chucDanh || 'Sao đỏ')}${m.presentTime ? (' • Giờ: ' + esc(m.presentTime)) : ''}</div>
            <div class="mt-1"><span class="sd-status-box ${stCls}">${esc(m.statusLabel || 'Chưa điểm danh')}</span></div>
          </div>${actsHtml}</div>`;
      }).join('');
  syncSdFloatingBar();
}

function toggleV352SaoDoItem(key, ck) { if (ck) SD_ATT.pickedIds.add(key); else SD_ATT.pickedIds.delete(key); renderV352SaoDoChecklist(); }
function toggleAllV352SaoDoPending(ck) {
  SD_ATT.pickedIds.clear();
  if (ck && SD_ATT.portal) (SD_ATT.portal.roster || []).filter(m => !m.marked).forEach(m => SD_ATT.pickedIds.add(m.key));
  renderV352SaoDoChecklist();
}
function submitV352SaoDoSingle(key, status) {
  const m = ((SD_ATT.portal && SD_ATT.portal.roster) || []).find(x => x.key === key); if (!m) return;
  sendV352SaoDoEntries([m], status);
}
function submitV352SaoDoBatch(status) {
  const list = ((SD_ATT.portal && SD_ATT.portal.roster) || []).filter(m => SD_ATT.pickedIds.has(m.key));
  if (!list.length) { showToast('Vui lòng tích chọn ít nhất 1 Sao đỏ.', 'warn'); return; }
  sendV352SaoDoEntries(list, status);
}
function sendV352SaoDoEntries(members, status) {
  const dateVN = isoToVN(document.getElementById('sdAttDate').value || getTodayIso());
  const hhmm = document.getElementById('sdAttTime').value || getNowTimeHHMM();
  const showAll = !!(document.getElementById('sdAttShowAllGrades') && document.getElementById('sdAttShowAllGrades').checked);
  const entries = members.map(m => ({ date: dateVN, timeHHMM: hhmm, lop: m.lop, maHS: m.maHS, hoTen: m.hoTen, chucDanh: m.chucDanh || 'Sao đỏ', status, note: '' }));
  runServer('saveSaoDoAttendanceBatchV352', [{ userRole: APP.user.role, userName: APP.user.name, date: dateVN, showAllGrades: showAll, entries }], 'Đang lưu điểm danh Sao đỏ...', res => {
    showToast((res && res.message) || 'Hoàn tất.', (res && res.success) ? 'ok' : 'err');
    if (res && res.success) { playVoiceConfirmBeep(true); SD_ATT.pickedIds.clear(); loadV352SaoDoAttendancePortal(); loadV352SaoDoAttendanceReport(); }
  });
}

function openEditV352SaoDoAttModal(recordId, keyOrIdx) {
  let rec = null;
  if (recordId) rec = (SD_ATT.reportRows || []).find(r => String(r.id || r.recordId) === String(recordId));
  if (!rec && SD_ATT.portal) rec = (SD_ATT.portal.roster || []).find(m => (recordId && String(m.recordId) === String(recordId)) || m.key === keyOrIdx);
  if (!rec) { showToast('Không tìm thấy dữ liệu bản ghi để sửa.', 'warn'); return; }
  SD_ATT.editingRec = rec;
  document.getElementById('edSdAttInfo').innerHTML = `<b>${esc(rec.hoTen)}</b> (${esc(rec.lop)}) • Ngày: <b>${esc(rec.dateVN || (SD_ATT.portal && SD_ATT.portal.dateVN) || '')}</b>`;
  document.getElementById('edSdAttStatus').value = rec.status || 'CO_MAT';
  document.getElementById('edSdAttTimeWrap').classList.toggle('hidden', (rec.status || 'CO_MAT') !== 'CO_MAT');
  const mTime = String(rec.presentTime || '').match(/(\d{1,2})[h:](\d{2})/);
  document.getElementById('edSdAttTime').value = mTime ? `${mTime[1].padStart(2, '0')}:${mTime[2]}` : getNowTimeHHMM();
  document.getElementById('edSdAttNote').value = rec.note || '';
  openModal('modalEditSaoDoAttV352');
}
function saveEditV352SaoDoAttModal() {
  const rec = SD_ATT.editingRec; if (!rec) return;
  const st = document.getElementById('edSdAttStatus').value;
  const dateVN = rec.dateVN || (SD_ATT.portal && SD_ATT.portal.dateVN) || isoToVN(getTodayIso());
  const hhmm = document.getElementById('edSdAttTime').value || '06:35';
  const note = document.getElementById('edSdAttNote').value.trim();
  runServer('saveSaoDoAttendanceBatchV352', [{
    userRole: APP.user.role, userName: APP.user.name, date: dateVN,
    entries: [{
      date: dateVN, timeHHMM: hhmm, lop: rec.lop, maHS: rec.maHS || '',
      hoTen: rec.hoTen, chucDanh: rec.chucDanh || 'Sao đỏ', status: st, note
    }]
  }], 'Đang cập nhật điểm danh Sao đỏ...', res => {
    showToast((res && res.message) || 'Hoàn tất.', (res && res.success) ? 'ok' : 'err');
    if (res && res.success) { playVoiceConfirmBeep(true); closeModal('modalEditSaoDoAttV352'); loadV352SaoDoAttendancePortal(); loadV352SaoDoAttendanceReport(); }
  });
}

function deleteV395SaoDoAttRow(recordId, dateVN, lop, hoTen) {
  openActionReasonModal({
    title: 'Xóa lượt điểm danh Sao đỏ',
    message: `Chuyển điểm danh Sao đỏ của <b>${esc(hoTen)}</b> (${esc(lop)} • ${esc(dateVN)}) vào <b>Thùng rác</b> và tự động hoàn lại điểm (+5đ / -5đ / phạt tháng)?`,
    label: 'Lý do xóa', defaultVal: 'Điểm danh nhầm', btnText: 'Xóa & Hoàn điểm',
    onConfirm: reason => {
      runServer('deleteSaoDoAttendanceRecordV395', [{
        userRole: APP.user.role, userName: APP.user.name, recordId, dateVN, lop, hoTen, reason
      }], 'Đang xóa & hoàn lại điểm...', res => {
        showToast((res && res.message) || 'Hoàn tất.', (res && res.success) ? 'ok' : 'err');
        if (res && res.success) {
          if (typeof refreshServerTrashCountV396 === 'function') refreshServerTrashCountV396();
          loadV352SaoDoAttendancePortal(); loadV352SaoDoAttendanceReport();
        }
      });
    }
  });
}

function openV352SaoDoSchedModal() {
  const sc = normalizeSdScheduleCfgV397(V39.saoDoCfg);
  renderSdDayCheckboxes('modSdDaysK10', sc.k10);
  renderSdDayCheckboxes('modSdDaysK11', sc.k11);
  renderSdDayCheckboxes('modSdDaysK12', sc.k12);
  document.getElementById('modSdOntime').value = sc.ontimeCutoff;
  document.getElementById('modSdLateAfter').value = sc.lateAfter;
  document.getElementById('modSdLateLim').value = sc.monthLateLimit;
  document.getElementById('modSdNearLim').value = sc.monthNearLimit;
  openModal('modalSaoDoSchedCfgV352');
}
function saveV352SaoDoSchedModal() {
  const payload = {
    userRole: APP.user.role, userName: APP.user.name,
    k10: readSdDayCheckboxes('modSdDaysK10'),
    k11: readSdDayCheckboxes('modSdDaysK11'),
    k12: readSdDayCheckboxes('modSdDaysK12'),
    ontimeCutoff: document.getElementById('modSdOntime').value || '06:40',
    lateAfter: document.getElementById('modSdLateAfter').value || '06:45',
    monthLateLimit: Number(document.getElementById('modSdLateLim').value) || 4,
    monthNearLimit: Number(document.getElementById('modSdNearLim').value) || 6
  };
  runServer('saveSaoDoDutyScheduleConfigV352', [payload], 'Đang lưu cấu hình lịch trực...', res => {
    showToast((res && res.message) || 'Hoàn tất.', (res && res.success) ? 'ok' : 'err');
    if (res && res.success) {
      if (res.scheduleConfig) V39.saoDoCfg = normalizeSdScheduleCfgV397(res.scheduleConfig);
      closeModal('modalSaoDoSchedCfgV352'); loadV352SaoDoAttendancePortal();
    }
  });
}

function onV352SaoDoRepPeriodChange() {
  const p = document.getElementById('sdRepPeriod').value;
  document.getElementById('sdRepDate').classList.toggle('hidden', p !== 'DAY');
  document.getElementById('sdRepWeek').classList.toggle('hidden', p !== 'WEEK');
  document.getElementById('sdRepMonth').classList.toggle('hidden', p !== 'MONTH');
}
function loadV352SaoDoAttendanceReport() {
  const payload = {
    periodType: document.getElementById('sdRepPeriod').value, date: isoToVN(document.getElementById('sdRepDate').value),
    week: document.getElementById('sdRepWeek').value, month: document.getElementById('sdRepMonth').value,
    khoi: document.getElementById('sdRepKhoi').value, className: document.getElementById('sdRepClass').value,
    statusFilter: document.getElementById('sdRepStatus').value
  };
  runServer('getSaoDoAttendanceReportV352', [payload], false, res => {
    if (!res || !res.success) return;
    SD_ATT.reportRows = res.rows || [];
    const sm = res.summary || {};
    const rate = sm.attendanceRate !== undefined ? sm.attendanceRate : (sm.rate || 0);
    const vcp = sm.absentExcused !== undefined ? sm.absentExcused : (sm.vcp || 0);
    const vkp = sm.absentUnexcused !== undefined ? sm.absentUnexcused : (sm.vkp || 0);
    const isAdmin = APP.user && APP.user.role === 'ADMIN';
    const bar = document.getElementById('sdRepSummaryBar'); bar.classList.remove('hidden');
    bar.innerHTML = `<b>${esc(res.periodLabel || '')}</b> • Chuyên cần: <b>${rate}% (${sm.present || 0}/${sm.total || 0})</b> • Đúng giờ: <b class="text-ok">${sm.ontime || 0}</b> • Sát giờ: <b>${sm.near || 0}</b> • Trễ: <b class="text-warn">${sm.late || 0}</b> • Vắng CP: <b>${vcp}</b> • Vắng KP: <b class="text-err">${vkp}</b>`;
    document.getElementById('sdRepTableWrap').innerHTML = `<table class="tbl"><thead><tr>
      <th>STT</th><th>Họ tên &amp; Chức danh</th><th>Lớp</th><th>Ngày trực &amp; Trạng thái</th><th>Giờ có mặt</th><th>Nhận xét &amp; Điểm</th><th>Lời muốn nói</th>${isAdmin ? '<th>Sửa/Xóa</th>' : ''}
    </tr></thead><tbody>` +
    (SD_ATT.reportRows.map((r, i) => {
      const recId = r.id || r.recordId || '';
      const pCls = r.points > 0 ? 'pill-green' : (r.points < 0 ? 'pill-red' : (r.status === 'VANG_CO_PHEP' ? 'pill-cyan' : 'pill-amber'));
      const actTd = isAdmin ? `<td><div class="icon-act-group">
        <button type="button" class="icon-btn icon-btn-edit" title="Sửa điểm danh" onclick="openEditV352SaoDoAttModal('${esc(recId)}')">${ICON_EDIT_SVG}</button>
        <button type="button" class="icon-btn icon-btn-del" title="Xóa &amp; Hoàn điểm" onclick="deleteV395SaoDoAttRow('${esc(recId)}','${esc(r.dateVN)}','${esc(r.lop)}','${esc(r.hoTen).replace(/'/g, "\\'")}')">${ICON_DEL_SVG}</button>
      </div></td>` : '';
      return `<tr><td>${i + 1}</td><td><b>${esc(r.hoTen)}</b><div class="text-muted" style="font-size:11px;">${esc(r.chucDanh || '')}</div></td><td><b>${esc(r.lop)}</b></td>
        <td style="font-size:12px;"><b>${esc(r.dutyDateLabel || (r.thu + ', ' + r.dateVN))}</b><div class="text-muted">${esc(r.statusText || r.statusShort || '')}</div></td>
        <td>${esc(r.presentTime || '—')}</td>
        <td><span class="pill ${pCls}">${esc(r.timeEval || r.tierLabel || r.status)}</span><div style="font-size:11.5px;margin-top:2px;"><b>${r.points > 0 ? '+' : ''}${r.points}đ</b></div></td>
        <td style="font-size:11.5px;">${esc(r.psychNote || r.remark || '')}</td>${actTd}</tr>`;
    }).join('') || `<tr><td colspan="${isAdmin ? 8 : 7}" class="text-center text-muted">Chưa có dữ liệu điểm danh Sao đỏ trong kỳ.</td></tr>`) + `</tbody></table>`;
  });
}
function exportV352SaoDoAttendanceA4() {
  exportDocA4('SAO_DO_ATTENDANCE_REPORT', {
    periodType: document.getElementById('sdRepPeriod').value, date: isoToVN(document.getElementById('sdRepDate').value),
    week: document.getElementById('sdRepWeek').value, month: document.getElementById('sdRepMonth').value,
    khoi: document.getElementById('sdRepKhoi').value, className: document.getElementById('sdRepClass').value,
    statusFilter: document.getElementById('sdRepStatus').value
  });
}
function exportV356SaoDoGateSchedule(mode) {
  const iso = (document.getElementById('sdAttDate') || {}).value || getTodayIso();
  const m = String(mode || 'DAY').toUpperCase();
  exportDocA4(m === 'DAY' ? 'SAO_DO_GATE_SCHEDULE_DAY' : 'SAO_DO_GATE_SCHEDULE_WEEK', {
    periodType: m, mode: m, date: isoToVN(iso), week: findWeekLocal(iso) || APP.currentWeek
  });
}
function copyV356SaoDoZaloNotice(mode) {
  const iso = (document.getElementById('sdAttDate') || {}).value || getTodayIso();
  const m = String(mode || 'DAY').toUpperCase();
  runServer('getSaoDoGateScheduleZaloTextV356', [{ periodType: m, date: isoToVN(iso), week: findWeekLocal(iso) || APP.currentWeek }], false, res => {
    if (res && res.success && res.text) {
      navigator.clipboard.writeText(res.text)
        .then(() => { playVoiceConfirmBeep(true); showToast('Đã sao chép thông báo Zalo gửi nhóm Sao đỏ!', 'ok'); })
        .catch(() => showToast('Không thể sao chép tự động.', 'warn'));
      return;
    }
    showToast('Không tạo được nội dung tin nhắn Zalo.', 'warn');
  });
}

// --- 7.2 Lịch trực chéo (đọc đúng dailySchedule của Backend), Đội Sao đỏ, BCS & BTV ---
function normalizeSaoDoPortalV396(res, isoDate, dateVN) {
  res = res || {};
  const gvMap = {}; (APP.classes || []).forEach(c => { gvMap[c.lop] = c.gvcn || ''; });

  const saoDoList = (res.saoDoMembers || res.saoDoList || []).map(m => ({
    rowIdx: m.rowIdx || 0, lop: m.lop || '', chucVu: m.chucVu || m.chucDanh || 'Sao đỏ',
    hoTen: m.hoTen || '', phone: m.sdt || m.phone || '', sdtRaw: m.sdtRaw || m.sdt || '', canEdit: m.canEdit !== false
  }));
  const bcsList = (res.bcsList || res.bcsMembers || []).map(m => ({
    rowIdx: m.rowIdx || 0, lop: m.lop || '', chucVu: m.chucDanh || m.chucVu || 'BCS',
    hoTen: m.hoTen || '', phone: m.sdt || m.phone || '', sdtRaw: m.sdtRaw || m.sdt || '', canEdit: m.canEdit !== false
  }));
  const btvList = (res.btvList || res.btvMembers || []).map(m => ({
    rowIdx: m.rowIdx || 0, term: m.nhiemKy || m.term || '2026 - 2027', chucVu: m.chucVu || '',
    lop: m.lop || '', hoTen: m.hoTen || '', task: m.phuTrach || m.task || '',
    phone: m.sdt || m.phone || '', sdtRaw: m.sdtRaw || m.sdt || ''
  }));

  let dutyRows = [];
  if (Array.isArray(res.dailySchedule) && res.dailySchedule.length) {
    dutyRows = res.dailySchedule.map(d => {
      const targetClass = d.lopDuocKiemTra || '';
      const gName = d.gatePerson ? `${d.gatePerson.name} (${d.gatePerson.role || 'Cổng'})` : '';
      const cName = d.classPerson ? `${d.classPerson.name} (${d.classPerson.role || 'Lớp'})` : '';
      return {
        targetClass,
        targetGvcn: gvMap[targetClass] || '',
        checkerClass: d.lopTruc || '',
        checkerNames: [gName ? ('Cổng: ' + gName) : '', cName ? ('Lớp: ' + cName) : ''].filter(Boolean).join(' • ') || '—'
      };
    });
  } else if ((APP.classes || []).length) {
    const clsArr = APP.classes.map(c => c.lop);
    const sdByCls = {};
    (saoDoList.length ? saoDoList : (V39.saoDoRoster || [])).forEach(m => {
      if (!m.lop) return;
      if (!sdByCls[m.lop]) sdByCls[m.lop] = [];
      sdByCls[m.lop].push(`${m.hoTen} (${m.chucVu || m.chucDanh || 'Sao đỏ'})`);
    });
    const wkStr = (document.getElementById('sdDutyWeek') || {}).value || findWeekLocal(isoDate) || APP.currentWeek;
    const w = Math.max(10, Math.min(35, parseInt(String(wkStr).replace(/\D/g, ''), 10) || 10));
    const shift = ((w - 10) % 24) + 1;
    dutyRows = clsArr.map((lopTruc, i) => {
      const targetClass = clsArr[(i + shift) % clsArr.length];
      return { targetClass, targetGvcn: gvMap[targetClass] || '', checkerClass: lopTruc, checkerNames: (sdByCls[lopTruc] || []).join(' • ') || ('Chi đoàn ' + lopTruc) };
    });
  }

  const btvNoteText = Array.isArray(res.btvResponsibilities) ? res.btvResponsibilities.join('\n') : (res.btvNote || '');
  return Object.assign({}, res, {
    success: true,
    swapBanner: res.swapModeText || res.swapBanner || `Lịch trực chéo Sao đỏ luân phiên 25 Chi đoàn (${dateVN}).`,
    dutyRows, saoDoList, bcsList, btvList, btvNote: btvNoteText,
    bcsRoles: res.bcsRoles || ['Sao đỏ 1', 'Sao đỏ 2', 'Bí thư Chi đoàn', 'Phó Bí thư Chi đoàn', 'Lớp trưởng', 'Lớp phó Học tập', 'Lớp phó Lao động', 'Lớp phó Văn thể mỹ']
  });
}

function loadSaoDoPortalV31() {
  const isoDate = (document.getElementById('sdDutyDate') || {}).value || getTodayIso();
  const dateVN = isoToVN(isoDate);
  const weekStr = (document.getElementById('sdDutyWeek') || {}).value || findWeekLocal(isoDate) || APP.currentWeek;

  const applyPortalRes = rawRes => {
    const res = normalizeSaoDoPortalV396(rawRes, isoDate, dateVN);
    APP.saoDoPortal = res;
    if (res.saoDoList.length && (!V39.saoDoRoster || !V39.saoDoRoster.length)) {
      V39.saoDoRoster = res.saoDoList.map(m => ({ lop: m.lop, hoTen: m.hoTen, chucDanh: m.chucVu }));
    }
    const isAdmin = APP.user && APP.user.role === 'ADMIN';
    const canEditClass = isAdmin || !!res.allowBcsEditOwn;
    document.getElementById('sdEditCard').classList.toggle('hidden', !canEditClass);
    document.getElementById('bcsEditCard').classList.toggle('hidden', !canEditClass);
    document.getElementById('bcsAdminRoleMgr').classList.toggle('hidden', !isAdmin);

    const bcsRoleSel = document.getElementById('bcsFormRole');
    if (bcsRoleSel && Array.isArray(res.bcsRoles)) bcsRoleSel.innerHTML = res.bcsRoles.map(r => `<option value="${esc(r)}">${esc(r)}</option>`).join('');

    document.getElementById('sdSwapBanner').innerHTML = esc(res.swapBanner);
    document.getElementById('sdDutyTableWrap').innerHTML = `<table class="tbl"><thead><tr><th>Chi đoàn trực</th><th>Kiểm tra chéo lớp</th><th>GVCN lớp được chấm</th><th>Thành viên Sao đỏ trực</th></tr></thead><tbody>` +
      (res.dutyRows.map(d => `<tr><td><span class="pill pill-blue">${esc(d.checkerClass)}</span></td><td><b>${esc(d.targetClass)}</b></td><td style="font-size:12px;">${esc(d.targetGvcn || '')}</td><td style="font-size:12px;">${esc(d.checkerNames || '—')}</td></tr>`).join('') || '<tr><td colspan="4" class="text-center text-muted">Chưa có dữ liệu lịch trực chéo.</td></tr>') + `</tbody></table>`;

    renderSaoDoMembersTable(); renderBcsMembersTable(); renderBtvTable();
    loadRosterPickerStudents('sdFormClass', 'sdPickerBox'); loadRosterPickerStudents('bcsFormClass', 'bcsPickerBox');
  };

  runServer('getSaoDoAndDutyPortalV31', [{
    userRole: APP.user.role, userScope: APP.user.scope, date: dateVN, week: weekStr
  }], 'Đang tải Lịch trực & Danh sách Sao đỏ...', res => applyPortalRes(res), () => applyPortalRes(null));
}

function exportSaoDoDuty(mode) {
  const iso = (document.getElementById('sdDutyDate') || {}).value || getTodayIso();
  const dateVN = isoToVN(iso);
  const wk = (document.getElementById('sdDutyWeek') || {}).value || findWeekLocal(iso) || APP.currentWeek;
  const mon = (document.getElementById('sdExportMonth') || {}).value || getThisMonthYM();
  const m = String(mode || 'WEEK').toUpperCase();
  exportDocA4('SAO_DO_DUTY_SCHEDULE', { periodType: m, mode: m, date: dateVN, week: wk, month: mon });
}
function loadRosterPickerStudents(selId, boxId) {
  const cls = (document.getElementById(selId) || {}).value, box = document.getElementById(boxId); if (!cls || !box) return;
  const targetInpId = selId === 'sdFormClass' ? 'sdFormManualName' : (selId === 'bcsFormClass' ? 'bcsFormManualName' : 'btvFormManualName');
  fetchStudentsCached(cls, list => {
    box.innerHTML = list.map(s => `<div class="stu-item" onclick="document.getElementById('${targetInpId}').value='${esc(s.hoTen).replace(/'/g, "\\'")}'"><span style="flex:1;">${s.stt}. <b>${esc(s.hoTen)}</b></span><span class="text-muted">${esc(s.maHS)}</span></div>`).join('');
  });
}
function renderSaoDoMembersTable() {
  const res = APP.saoDoPortal; if (!res) return;
  const f = document.getElementById('sdFilterClass').value || 'ALL', isAdmin = APP.user && APP.user.role === 'ADMIN';
  const rows = (res.saoDoList || []).filter(m => f === 'ALL' || m.lop === f);
  const anyEdit = isAdmin || rows.some(m => m.canEdit);
  document.getElementById('sdMembersTableWrap').innerHTML = `<table class="tbl"><thead><tr><th>Lớp</th><th>Chức vụ</th><th>Họ và tên</th><th>SĐT</th>${anyEdit ? '<th>Thao tác</th>' : ''}</tr></thead><tbody>` +
    (rows.map(m => `<tr><td><b>${esc(m.lop)}</b></td><td><span class="pill pill-blue">${esc(m.chucVu)}</span></td><td><b>${esc(m.hoTen)}</b></td><td>${esc(m.phone || '—')}</td>${anyEdit ? `<td>${(isAdmin || m.canEdit) ? `<div class="icon-act-group"><button type="button" class="icon-btn icon-btn-edit" onclick="editSaoDoV32(${m.rowIdx})">${ICON_EDIT_SVG}</button><button type="button" class="icon-btn icon-btn-del" onclick="deleteSaoDoV32(${m.rowIdx},'${esc(m.hoTen).replace(/'/g, "\\'")}','${esc(m.lop)}')">${ICON_DEL_SVG}</button></div>` : '—'}</td>` : ''}</tr>`).join('') || '<tr><td colspan="5" class="text-center text-muted">Chưa có danh sách Sao đỏ.</td></tr>') + `</tbody></table>`;
}
function editSaoDoV32(rowIdx) { const m = ((APP.saoDoPortal && APP.saoDoPortal.saoDoList) || []).find(x => x.rowIdx === rowIdx); if (!m) return; document.getElementById('sdFormRowIdx').value = m.rowIdx; document.getElementById('sdFormClass').value = m.lop; document.getElementById('sdFormRole').value = m.chucVu; document.getElementById('sdFormPhone').value = m.sdtRaw || m.phone || ''; document.getElementById('sdFormManualName').value = m.hoTen; }
function resetSaoDoFormV32() { ['sdFormRowIdx', 'sdFormPhone', 'sdFormManualName'].forEach(id => document.getElementById(id).value = ''); }
function saveSaoDoFormV32() {
  const name = document.getElementById('sdFormManualName').value.trim(); if (!name) { showToast('Vui lòng chọn hoặc nhập tên học sinh.', 'warn'); return; }
  runServer('saveSaoDoMemberV32', [{ action: 'SAVE', userRole: APP.user.role, userName: APP.user.name, userScope: APP.user.scope, rowIdx: Number(document.getElementById('sdFormRowIdx').value) || 0, lop: document.getElementById('sdFormClass').value, chucVu: document.getElementById('sdFormRole').value, hoTen: name, sdt: document.getElementById('sdFormPhone').value.trim() }], 'Đang lưu Sao đỏ...', res => { showToast((res && res.message) || 'Hoàn tất.', (res && res.success) ? 'ok' : 'err'); if (res && res.success) { resetSaoDoFormV32(); loadSaoDoPortalV31(); } });
}
function deleteSaoDoV32(rowIdx, name, lop) {
  openFinalConfirm('Xóa thành viên Sao đỏ', `<div class="warn-box">Xóa <b>${esc(name)}</b> khỏi Đội Sao đỏ?</div>`, () => {
    runServer('saveSaoDoMemberV32', [{ action: 'DELETE', userRole: APP.user.role, userName: APP.user.name, userScope: APP.user.scope, lop: lop || '', rowIdx }], 'Đang xóa...', res => { showToast((res && res.message) || 'Hoàn tất.', (res && res.success) ? 'ok' : 'err'); if (res && res.success) loadSaoDoPortalV31(); });
  });
}

function renderBcsMembersTable() {
  const res = APP.saoDoPortal; if (!res) return;
  const f = document.getElementById('bcsFilterClass').value || 'ALL', isAdmin = APP.user && APP.user.role === 'ADMIN';
  const rows = (res.bcsList || []).filter(m => f === 'ALL' || m.lop === f);
  const anyEdit = isAdmin || rows.some(m => m.canEdit);
  document.getElementById('bcsMembersTableWrap').innerHTML = `<table class="tbl"><thead><tr><th>Lớp</th><th>Chức danh</th><th>Họ và tên</th><th>SĐT</th>${anyEdit ? '<th>Thao tác</th>' : ''}</tr></thead><tbody>` +
    (rows.map(m => `<tr><td><b>${esc(m.lop)}</b></td><td><span class="pill pill-cyan">${esc(m.chucVu)}</span></td><td><b>${esc(m.hoTen)}</b></td><td>${esc(m.phone || '—')}</td>${anyEdit ? `<td>${(isAdmin || m.canEdit) ? `<div class="icon-act-group"><button type="button" class="icon-btn icon-btn-edit" onclick="editBcsV32(${m.rowIdx})">${ICON_EDIT_SVG}</button><button type="button" class="icon-btn icon-btn-del" onclick="deleteBcsV32(${m.rowIdx},'${esc(m.hoTen).replace(/'/g, "\\'")}','${esc(m.lop)}')">${ICON_DEL_SVG}</button></div>` : '—'}</td>` : ''}</tr>`).join('') || '<tr><td colspan="5" class="text-center text-muted">Chưa có danh sách BCS.</td></tr>') + `</tbody></table>`;
}
function editBcsV32(rowIdx) { const m = ((APP.saoDoPortal && APP.saoDoPortal.bcsList) || []).find(x => x.rowIdx === rowIdx); if (!m) return; document.getElementById('bcsFormRowIdx').value = m.rowIdx; document.getElementById('bcsFormClass').value = m.lop; document.getElementById('bcsFormRole').value = m.chucVu; document.getElementById('bcsFormPhone').value = m.sdtRaw || m.phone || ''; document.getElementById('bcsFormManualName').value = m.hoTen; }
function resetBcsFormV32() { ['bcsFormRowIdx', 'bcsFormPhone', 'bcsFormManualName'].forEach(id => document.getElementById(id).value = ''); }
function saveBcsFormV32() {
  const name = document.getElementById('bcsFormManualName').value.trim(); if (!name) { showToast('Vui lòng chọn hoặc nhập tên học sinh.', 'warn'); return; }
  runServer('saveBcsMemberV32', [{ action: 'SAVE', userRole: APP.user.role, userName: APP.user.name, userScope: APP.user.scope, rowIdx: Number(document.getElementById('bcsFormRowIdx').value) || 0, lop: document.getElementById('bcsFormClass').value, chucDanh: document.getElementById('bcsFormRole').value, hoTen: name, sdt: document.getElementById('bcsFormPhone').value.trim() }], 'Đang lưu Ban Cán sự...', res => { showToast((res && res.message) || 'Hoàn tất.', (res && res.success) ? 'ok' : 'err'); if (res && res.success) { resetBcsFormV32(); loadSaoDoPortalV31(); } });
}
function deleteBcsV32(rowIdx, name, lop) {
  openFinalConfirm('Xóa thành viên BCS', `<div class="warn-box">Xóa <b>${esc(name)}</b> khỏi Ban Cán sự?</div>`, () => {
    runServer('saveBcsMemberV32', [{ action: 'DELETE', userRole: APP.user.role, userName: APP.user.name, userScope: APP.user.scope, lop: lop || '', rowIdx }], 'Đang xóa...', res => { showToast((res && res.message) || 'Hoàn tất.', (res && res.success) ? 'ok' : 'err'); if (res && res.success) loadSaoDoPortalV31(); });
  });
}
function addBcsRoleCatalogV32() {
  const v = document.getElementById('newBcsRoleInput').value.trim(); if (!v) return;
  runServer('saveBcsRoleCatalogByAdminV31', [{ userRole: APP.user.role, action: 'ADD', roleName: v }], 'Đang thêm chức danh...', res => { showToast((res && res.message) || 'Hoàn tất.', (res && res.success) ? 'ok' : 'err'); if (res && res.success) { document.getElementById('newBcsRoleInput').value = ''; loadSaoDoPortalV31(); } });
}

function onBtvClassChanged() {
  const v = document.getElementById('btvFormClass').value, isCls = v && v !== 'Giáo viên';
  document.getElementById('btvPickerWrap').classList.toggle('hidden', !isCls);
  if (isCls) loadRosterPickerStudents('btvFormClass', 'btvPickerBox');
}
function renderBtvTable() {
  const res = APP.saoDoPortal; if (!res) return;
  const isAdmin = APP.user && APP.user.role === 'ADMIN';
  document.getElementById('btvTableWrap').innerHTML = `<table class="tbl"><thead><tr><th>STT</th><th>Họ và tên</th><th>Chức vụ</th><th>Lớp / Đơn vị</th><th>Phụ trách</th><th>SĐT</th>${isAdmin ? '<th>Sửa/Xóa</th>' : ''}</tr></thead><tbody>` +
    ((res.btvList || []).map((m, i) => `<tr><td>${i + 1}</td><td><b>${esc(m.hoTen)}</b></td><td><span class="pill pill-blue">${esc(m.chucVu)}</span></td><td>${esc(m.lop)}</td><td style="font-size:12px;">${esc(m.task || '')}</td><td>${esc(m.phone || '—')}</td>${isAdmin ? `<td><div class="icon-act-group"><button type="button" class="icon-btn icon-btn-edit" onclick="editBtvV32(${m.rowIdx})">${ICON_EDIT_SVG}</button><button type="button" class="icon-btn icon-btn-del" onclick="deleteBtvV32(${m.rowIdx},'${esc(m.hoTen).replace(/'/g, "\\'")}')">${ICON_DEL_SVG}</button></div></td>` : ''}</tr>`).join('') || '<tr><td colspan="7" class="text-center text-muted">Chưa có danh sách BCH / BTV.</td></tr>') + `</tbody></table>`;
  document.getElementById('btvResponsibilitiesBox').innerHTML = esc(res.btvNote || 'Ban Thường vụ & BCH Đoàn trường chịu trách nhiệm điều phối thi đua 25 Chi đoàn theo Quy chế và QĐ 94-QĐ/ĐTN.').replace(/\n/g, '<br>');
}
function editBtvV32(rowIdx) { const m = ((APP.saoDoPortal && APP.saoDoPortal.btvList) || []).find(x => x.rowIdx === rowIdx); if (!m) return; document.getElementById('btvFormRowIdx').value = m.rowIdx; document.getElementById('btvFormTerm').value = m.term || '2026 - 2027'; document.getElementById('btvFormRole').value = m.chucVu; document.getElementById('btvFormClass').value = m.lop; document.getElementById('btvFormPhone').value = m.sdtRaw || m.phone || ''; document.getElementById('btvFormManualName').value = m.hoTen; document.getElementById('btvFormTask').value = m.task || ''; }
function resetBtvFormV32() { ['btvFormRowIdx', 'btvFormPhone', 'btvFormManualName', 'btvFormTask'].forEach(id => document.getElementById(id).value = ''); }
function saveBtvFormV32() {
  const name = document.getElementById('btvFormManualName').value.trim(); if (!name) { showToast('Vui lòng nhập họ tên.', 'warn'); return; }
  runServer('saveBtvMemberV32', [{ action: 'SAVE', userRole: APP.user.role, userName: APP.user.name, rowIdx: Number(document.getElementById('btvFormRowIdx').value) || 0, nhiemKy: document.getElementById('btvFormTerm').value.trim(), chucVu: document.getElementById('btvFormRole').value, lop: document.getElementById('btvFormClass').value, hoTen: name, sdt: document.getElementById('btvFormPhone').value.trim(), phuTrach: document.getElementById('btvFormTask').value.trim() }], 'Đang lưu thành viên BTV...', res => { showToast((res && res.message) || 'Hoàn tất.', (res && res.success) ? 'ok' : 'err'); if (res && res.success) { resetBtvFormV32(); loadSaoDoPortalV31(); } });
}
function deleteBtvV32(rowIdx, name) {
  openFinalConfirm('Xóa thành viên BTV', `<div class="warn-box">Xóa <b>${esc(name)}</b> khỏi danh sách BCH/BTV?</div>`, () => {
    runServer('saveBtvMemberV32', [{ action: 'DELETE', userRole: APP.user.role, userName: APP.user.name, rowIdx }], 'Đang xóa...', res => { showToast((res && res.message) || 'Hoàn tất.', (res && res.success) ? 'ok' : 'err'); if (res && res.success) loadSaoDoPortalV31(); });
  });
}

// ============================================================================
// 8. PHÂN HỆ 8 & 9: THƯ VIỆN VĂN BẢN (đọc đúng res.list) & TRA CỨU QUY CHẾ
// ============================================================================
function switchHub8Tab(panelId, btn) {
  document.querySelectorAll('#viewHub8 .tab-btn').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  ['h8QuyChe', 'h8VanBan'].forEach(id => document.getElementById(id).classList.toggle('hidden', id !== panelId));
}
function loadHub8DocsV32() {
  runServer('getRegulationsAndDocsV32', [], 'Đang tải thư viện văn bản...', res => {
    if (!res || !res.success) return;
    APP.docsData = res.list || res.docs || [];
    const isAdmin = APP.user && APP.user.role === 'ADMIN';
    const renderCards = list => !list.length ? '<div class="info-box text-muted">Chưa có văn bản nào trong mục này.</div>' : list.map(d => {
      const docNum = d.docNumber || d.number || 'Văn bản';
      const docDate = d.issueDate || d.date || '';
      const docDesc = d.description || d.desc || '';
      const prev = d.previewUrl || d.url || '';
      const dl = d.downloadUrl || d.url || prev;
      return `<div class="doc-card">
        <div class="flex-between"><span class="pill pill-blue">${esc(docNum)}</span><span class="text-muted" style="font-size:11.5px;">${esc(docDate)}</span></div>
        <div style="font-weight:800;font-size:14px;color:var(--primary-dark);">${esc(d.title)}</div>
        <div class="text-muted" style="font-size:12px;">${esc(docDesc)}</div>
        <div class="flex-wrap mt-1">
          <button type="button" class="btn btn-primary btn-sm" onclick="openOfficialDocViewerV32('${esc(d.title).replace(/'/g, "\\'")}','${esc(prev)}','${esc(dl)}',${d.isImage ? 'true' : 'false'})">Xem văn bản</button>
          ${isAdmin ? `<button type="button" class="icon-btn icon-btn-del" onclick="deleteOfficialDocV32(${d.rowIdx},'${esc(d.title).replace(/'/g, "\\'")}')">${ICON_DEL_SVG}</button>` : ''}
        </div>
      </div>`;
    }).join('');
    document.getElementById('hub8QuyCheGrid').innerHTML = renderCards(APP.docsData.filter(d => d.category === 'QUY_CHE'));
    document.getElementById('hub8VanBanGrid').innerHTML = renderCards(APP.docsData.filter(d => d.category !== 'QUY_CHE'));
  });
}
function openOfficialDocViewerV32(title, prevUrl, dlUrl, isImgFlag) {
  document.getElementById('mvTitle').textContent = title || 'Xem văn bản';
  document.getElementById('mvDownloadBtn').href = dlUrl || prevUrl || '#';
  document.getElementById('mvOpenNewBtn').href = prevUrl || dlUrl || '#';
  const isImg = isImgFlag || /\.(png|jpe?g|webp|gif)(\?|$)/i.test(prevUrl || '') || String(prevUrl || '').indexOf('lh3.googleusercontent.com') >= 0;
  document.getElementById('mvBody').innerHTML = isImg
    ? `<img src="${esc(prevUrl)}" style="max-width:100%;max-height:70vh;border-radius:8px;">`
    : `<iframe src="${esc(prevUrl)}" style="width:100%;height:68vh;border:none;border-radius:8px;background:#FFF;"></iframe>`;
  openModal('modalMediaViewer');
}
function submitUploadOfficialDocV32() {
  const title = document.getElementById('docUpTitle').value.trim(); if (!title) { showToast('Cần nhập Tiêu đề văn bản.', 'warn'); return; }
  const fileInp = document.getElementById('docUpFile'), file = fileInp.files && fileInp.files[0];
  const driveUrl = document.getElementById('docUpDriveUrl').value.trim();
  if (!file && !driveUrl) { showToast('Chọn tệp Ảnh/PDF hoặc dán link Google Drive.', 'warn'); return; }
  const basePayload = {
    userRole: APP.user.role, userName: APP.user.name,
    category: document.getElementById('docUpCat').value,
    title, docNumber: document.getElementById('docUpNumber').value.trim(),
    issueDate: isoToVN(document.getElementById('docUpDate').value),
    description: document.getElementById('docUpDesc').value.trim(),
    driveUrl
  };
  const sendNow = p => runServer('uploadOfficialDocumentFileV32', [p], 'Đang đăng tải văn bản...', res => {
    showToast((res && res.message) || 'Hoàn tất.', (res && res.success) ? 'ok' : 'err');
    if (res && res.success) { ['docUpTitle', 'docUpNumber', 'docUpDriveUrl', 'docUpDesc'].forEach(id => document.getElementById(id).value = ''); fileInp.value = ''; loadHub8DocsV32(); }
  });
  if (file) {
    if (file.size > 4.5 * 1024 * 1024) { showToast('Tệp vượt quá 4MB — hãy tải lên Drive rồi dán link nhé!', 'warn'); return; }
    const rd = new FileReader();
    rd.onload = () => { basePayload.fileName = file.name; basePayload.mimeType = file.type; basePayload.base64Data = String(rd.result || '').split(',')[1] || ''; sendNow(basePayload); };
    rd.readAsDataURL(file);
  } else sendNow(basePayload);
}
function deleteOfficialDocV32(rowIdx, title) {
  openFinalConfirm('Xóa Văn bản', `<div class="warn-box">Xóa văn bản <b>${esc(title)}</b>?</div>`, () => {
    runServer('deleteOfficialDocumentFileV32', [{ userRole: APP.user.role, userName: APP.user.name, rowIdx }], 'Đang xóa văn bản...', res => { showToast((res && res.message) || 'Hoàn tất.', (res && res.success) ? 'ok' : 'err'); if (res && res.success) loadHub8DocsV32(); });
  });
}

function setQuickRulesFilter(mode, btn) {
  APP.quickRulesFilter = mode;
  document.querySelectorAll('#qrFilterBtns .tab-btn').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  renderQuickRulesCatalog();
}
function renderQuickRulesCatalog() {
  const rules = APP.rules || [], qRaw = (document.getElementById('qrSearch') || {}).value || '', f = APP.quickRulesFilter || 'ALL';
  const plusCnt = rules.filter(r => Number(r.diem) > 0).length, minusCnt = rules.filter(r => Number(r.diem) < 0).length;
  const attCnt = rules.filter(r => String(r.mode || r.phanHe || '').indexOf('2_DIEM_DANH') >= 0).length;
  document.getElementById('qrSummaryStrip').innerHTML =
    `<div class="stat-card sc-total"><div class="stat-val">${rules.length}</div><div class="stat-lbl">Tổng mã quy chế</div></div>` +
    `<div class="stat-card sc-minus"><div class="stat-val">${minusCnt}</div><div class="stat-lbl">Mục điểm trừ</div></div>` +
    `<div class="stat-card sc-plus"><div class="stat-val">${plusCnt}</div><div class="stat-lbl">Mục điểm cộng</div></div>` +
    `<div class="stat-card sc-rank"><div class="stat-val">${attCnt}</div><div class="stat-lbl">Chuyên cần</div></div>`;

  let matchedCodes = null;
  if (qRaw.trim()) matchedCodes = new Set(searchRulesSmartV39(qRaw, 100).items.map(x => x.code));
  const list = rules.filter(r => {
    const isAtt = String(r.mode || r.phanHe || '').indexOf('2_DIEM_DANH') >= 0 || /^10(0[1-9]|10)$/.test(String(r.ma));
    if (f === 'PLUS' && Number(r.diem) <= 0) return false;
    if (f === 'MINUS' && (Number(r.diem) >= 0 || isAtt)) return false;
    if (f === 'ATT' && !isAtt) return false;
    return !matchedCodes || matchedCodes.has(String(r.ma));
  });
  document.getElementById('qrTableWrap').innerHTML = `<table class="tbl"><thead><tr><th>Mã</th><th>Nhóm</th><th>Nội dung &amp; Hành vi cụ thể</th><th>Điểm</th></tr></thead><tbody>` +
    (list.map(r => {
      const gy = Array.isArray(r.goiY) ? r.goiY : (Array.isArray(r.chiTietGoiY) ? r.chiTietGoiY : []);
      return `<tr><td><b>${esc(r.ma)}</b><div class="text-muted">${esc(r.kyHieu || '')}</div></td><td style="font-size:12px;">${esc(r.nhom)}</td><td><b>${esc(r.ten)}</b>${gy.length ? `<div class="text-muted" style="font-size:11.5px;">• ${esc(gy.join(' • '))}</div>` : ''}</td><td class="${r.diem > 0 ? 'text-ok' : (r.diem < 0 ? 'text-err' : 'text-muted')}"><b>${r.diem > 0 ? '+' : ''}${r.diem}đ</b></td></tr>`;
    }).join('') || '<tr><td colspan="4" class="text-center text-muted">Không có mục điểm khớp bộ lọc.</td></tr>') + `</tbody></table>`;
  document.getElementById('qrFormulaBox').innerHTML = `<b>Công thức Điểm Tuần V39.7:</b> 200 điểm sàn + Điểm Tiết học (Quy đổi PA1 tự thích ứng tuần nghỉ lễ về mốc ${APP.sysConfig.PA1_TARGET_LESSONS || 29}t + thưởng +${APP.sysConfig.BONUS_100_GOOD_LESSONS || 10}đ nếu 100% Tiết Tốt) + Điểm Cộng - Điểm Trừ.`;
}

// ============================================================================
// 9. THÙNG RÁC 2 CHIỀU (MÁY CHỦ 30 NGÀY & GIỎ CHỜ CỤC BỘ 24H)
// ============================================================================
const TRASH_UI = { tab: 'SERVER', serverItems: [], isAdmin: false };

function openTrashBinModalV395() {
  if (APP.user && APP.user.role === 'HOC_SINH') { showToast('Tài khoản công khai không có quyền mở Thùng rác.', 'warn'); return; }
  openModal('modalTrashBinV395');
  switchTrashTabV395('SERVER', document.getElementById('btnTrashTabServer'));
}
function switchTrashTabV395(tab, btn) {
  TRASH_UI.tab = tab;
  ['btnTrashTabServer', 'btnTrashTabLocal'].forEach(id => { const el = document.getElementById(id); if (el) el.classList.remove('active'); });
  if (btn) btn.classList.add('active');
  if (tab === 'SERVER') loadServerTrashV395();
  else renderTrashModalBodyV395();
}
function loadServerTrashV395() {
  document.getElementById('trashListBody').innerHTML = '<div class="text-muted text-center" style="padding:16px;">Đang tải Thùng rác từ máy chủ...</div>';
  runServer('getTrashBinItemsV395', [{ userRole: APP.user.role, userScope: APP.user.scope }], false, res => {
    if (!res || !res.success) {
      document.getElementById('trashListBody').innerHTML = `<div class="text-err text-center">${esc((res && res.message) || 'Không tải được Thùng rác.')}</div>`;
      return;
    }
    TRASH_UI.serverItems = res.items || [];
    TRASH_UI.isAdmin = !!res.isAdmin;
    V39.serverTrashCount = TRASH_UI.serverItems.length;
    if (typeof updateTrashCountBadgeV396 === 'function') updateTrashCountBadgeV396();
    renderTrashModalBodyV395();
  });
}
function renderTrashModalBodyV395() {
  const q = normVN((document.getElementById('trashSearchInp') || {}).value || '');
  const tools = document.getElementById('trashAdminTools'), cntLbl = document.getElementById('trashCountLbl'), body = document.getElementById('trashListBody');
  const isAdmin = APP.user && APP.user.role === 'ADMIN';

  if (TRASH_UI.tab === 'LOCAL') {
    tools.classList.toggle('hidden', V39.localTrash.length === 0);
    if (cntLbl) cntLbl.textContent = `${V39.localTrash.length} phiếu Giỏ chờ đã xóa trên máy (tự hủy sau 24h)`;
    const filtered = V39.localTrash.filter(it => !q || normVN(`${(it.targets || []).map(t => t.hoTen + ' ' + t.lop).join(' ')} ${(it.rules || []).map(r => r.detail).join(' ')} ${it.note || ''}`).indexOf(q) >= 0);
    body.innerHTML = !filtered.length
      ? '<div class="info-box text-center text-muted">Thùng rác Giỏ chờ cục bộ đang trống.</div>'
      : `<div class="mb-2 text-right"><button type="button" class="btn btn-err btn-sm" onclick="clearAllLocalTrashV395()">Dọn sạch Thùng rác máy</button></div>` +
        filtered.map(it => `<div class="v395-trash-card"><div style="flex:1;min-width:0;">
          <b>${esc((it.targets || []).map(t => t.hoTen + ' (' + t.lop + ')').join(', '))}</b>
          <div class="text-muted" style="font-size:11.5px;">Đã xóa lúc: ${esc(it.deletedAtStr || '')} • Ngày ghi: ${esc(it.dateVN)} (${esc(it.timeHHMM)})</div>
          <div style="font-size:12px;margin-top:3px;">${esc((it.rules || []).map(r => `[${r.code}] ${r.detail}`).join(' + '))}</div>
        </div><div class="flex" style="flex-shrink:0;gap:5px;">
          <button type="button" class="btn btn-ok btn-sm" onclick="restoreLocalTrashV395('${esc(it.id)}')">Khôi phục</button>
          <button type="button" class="icon-btn icon-btn-del" onclick="deleteLocalTrashV395('${esc(it.id)}')">${ICON_DEL_SVG}</button>
        </div></div>`).join('');
    return;
  }

  tools.classList.toggle('hidden', !isAdmin);
  const filtered = (TRASH_UI.serverItems || []).filter(it => !q || normVN(`${it.target} ${it.lop} ${it.summary} ${it.deletedBy} ${it.reason}`).indexOf(q) >= 0);
  if (cntLbl) cntLbl.textContent = `${filtered.length}/${TRASH_UI.serverItems.length} mục đang nằm trong Thùng rác máy chủ`;
  body.innerHTML = !filtered.length
    ? '<div class="info-box text-center text-muted">Thùng rác máy chủ đang trống sạch.</div>'
    : filtered.map(it => `<div class="v395-trash-card"><div style="flex:1;min-width:0;">
        <div><span class="pill pill-cyan" style="font-size:10.5px;">${esc(it.lop || 'ALL')}</span> <b>${esc(it.target)}</b> <span class="text-muted" style="font-size:11px;">(${esc(it.period)})</span></div>
        <div style="font-size:12.5px;margin-top:2px;">${esc(it.summary)}</div>
        <div class="text-muted" style="font-size:11px;margin-top:2px;">Người xóa: <b>${esc(it.deletedBy)}</b> • Lúc ${esc(it.deletedAt)} • Lý do: ${esc(it.reason || '—')} • Hạn: ${esc(it.expireDate)}</div>
      </div><div class="flex" style="flex-shrink:0;gap:5px;">
        ${isAdmin
          ? `<button type="button" class="btn btn-ok btn-sm" onclick="restoreServerTrashV395(${it.rowIdx})">Khôi phục</button>
             <button type="button" class="icon-btn icon-btn-del" title="Xóa vĩnh viễn" onclick="purgeTrashV395('SINGLE',${it.rowIdx})">${ICON_DEL_SVG}</button>`
          : `<button type="button" class="btn btn-outline btn-sm" onclick="requestRestoreServerTrashV395(${it.rowIdx},'${esc(it.id)}','${esc(it.lop)}','${esc(it.period)}','${esc(it.target).replace(/'/g, "\\'")}','${esc(it.summary).replace(/'/g, "\\'")}')">Đề nghị khôi phục</button>`}
      </div></div>`).join('');
}

function restoreLocalTrashV395(id) {
  const idx = V39.localTrash.findIndex(x => x.id === id); if (idx === -1) return;
  const item = Object.assign({}, V39.localTrash[idx], { holdForReview: true });
  delete item.deletedAtMs; delete item.deletedAtStr;
  V39.localTrash.splice(idx, 1); saveLocalTrash();
  V39.queue.unshift(item); saveQueue(); renderTrashModalBodyV395();
  playVoiceConfirmBeep(true);
  showToast('Đã khôi phục phiếu về Giỏ chờ!', 'ok');
}
function deleteLocalTrashV395(id) { V39.localTrash = V39.localTrash.filter(x => x.id !== id); saveLocalTrash(); renderTrashModalBodyV395(); }
function clearAllLocalTrashV395() { V39.localTrash = []; saveLocalTrash(); renderTrashModalBodyV395(); showToast('Đã dọn sạch Thùng rác trên máy.', 'ok'); }

function restoreServerTrashV395(rowIdx) {
  openFinalConfirm('Khôi phục dữ liệu từ Thùng rác', '<div class="info-box">Khôi phục bản ghi này về sổ cái gốc và tự động đồng bộ lại BXH 25 lớp?</div>', () => {
    runServer('restoreTrashItemByAdminV395', [{ userRole: APP.user.role, adminName: APP.user.name, rowIdx }], 'Đang khôi phục & đồng bộ...', res => {
      showToast((res && res.message) || 'Hoàn tất.', (res && res.success) ? 'ok' : 'err');
      if (res && res.success) { playVoiceConfirmBeep(true); loadServerTrashV395(); }
    });
  });
}
function requestRestoreServerTrashV395(rowIdx, trashId, lop, period, target, summary) {
  openActionReasonModal({
    title: 'Đề nghị Admin khôi phục từ Thùng rác', message: `Gửi yêu cầu khôi phục dòng của <b>${esc(target)}</b> (${esc(lop)})?`,
    label: 'Lý do cần khôi phục', defaultVal: 'Xóa nhầm, đề nghị khôi phục lại', btnText: 'Gửi Admin',
    onConfirm: reason => {
      runServer('requestRestoreTrashByStaffV395', [{ userRole: APP.user.role, userName: APP.user.name, rowIdx, trashId, lop, period, target, summary, reason }], 'Đang gửi đề nghị...', res => { showToast((res && res.message) || 'Hoàn tất.', (res && res.success) ? 'ok' : 'err'); });
    }
  });
}
function purgeTrashV395(mode, singleRowIdx) {
  if (TRASH_UI.tab === 'LOCAL') { clearAllLocalTrashV395(); return; }
  const msg = mode === 'ALL'
    ? 'Xóa VĨNH VIỄN toàn bộ các mục đang nằm trong Thùng rác máy chủ? Thao tác này không thể hoàn tác!'
    : (mode === 'SINGLE' ? 'Xóa vĩnh viễn mục này khỏi Thùng rác?' : 'Dọn sạch các mục đã quá hạn 30 ngày và các mục đã khôi phục?');
  openFinalConfirm('Dọn Thùng rác máy chủ', `<div class="warn-box">${msg}</div>`, () => {
    runServer('purgeTrashItemsByAdminV395', [{ userRole: APP.user.role, userName: APP.user.name, mode, rowIdx: singleRowIdx || 0 }], 'Đang dọn Thùng rác...', res => {
      showToast((res && res.message) || 'Hoàn tất.', (res && res.success) ? 'ok' : 'err');
      if (res && res.success) loadServerTrashV395();
    });
  });
}

// ============================================================================
// 10. XUẤT VĂN BẢN HÀNH CHÍNH A4 (WORD / EXCEL A4 / IN PDF — CHUẨN NĐ 30)
// ============================================================================
function openRulesNoticeModal() { openModal('modalRulesNotice'); }
function triggerExportRulesNotice() {
  closeModal('modalRulesNotice');
  exportDocA4('RULES_NOTICE', {
    noticePurpose: document.getElementById('rnPurpose').value,
    noticeOrient: document.getElementById('rnOrient').value,
    noticeDeadline: document.getElementById('rnDeadline').value.trim()
  });
}
function openClassificationNoticeModalV31() {
  if (APP.sysConfig) {
    if (APP.sysConfig.BGH_SIGNER_TITLE) document.getElementById('cnBghTitle').value = APP.sysConfig.BGH_SIGNER_TITLE;
    if (APP.sysConfig.BGH_SIGNER_NAME) document.getElementById('cnBghName').value = APP.sysConfig.BGH_SIGNER_NAME;
  }
  openModal('modalClassificationNotice');
}
function triggerExportClassificationNotice() {
  closeModal('modalClassificationNotice');
  exportDocA4('CLASSIFICATION_NOTICE', {
    bghTitle: document.getElementById('cnBghTitle').value.trim(),
    bghName: document.getElementById('cnBghName').value.trim(),
    noticeOrient: document.getElementById('cnOrient').value
  });
}

function getSelectedDocSignerOptions(isCustomApplied) {
  const appType = (document.getElementById('docSignApproverType') || {}).value || 'NONE';
  const issIdx = Number((document.getElementById('docSignIssuerSel') || {}).value || 0);
  const issuer = (APP.adminIssuers || [])[issIdx] || { name: 'PHAN THỤY KIM NGÂN', title: 'BÍ THƯ ĐOÀN TRƯỜNG' };
  return {
    customSignApplied: !!isCustomApplied,
    approverType: appType,
    approverTitle: (document.getElementById('docSignApproverTitle') || {}).value || '',
    approverName: (document.getElementById('docSignApproverName') || {}).value || '',
    issuerTitle: issuer.title, issuerName: issuer.name
  };
}
function onDocApproverTypeChange() {
  const v = document.getElementById('docSignApproverType').value;
  document.getElementById('docSignApproverTitleWrap').classList.toggle('hidden', v !== 'CUSTOM');
  document.getElementById('docSignApproverNameWrap').classList.toggle('hidden', v === 'NONE');
}

function exportDocA4(docType, extraParams) {
  let params = Object.assign(
    { docType, userRole: APP.user ? APP.user.role : 'HOC_SINH', userName: APP.user ? APP.user.name : '' },
    getSelectedDocSignerOptions(extraParams && extraParams.customSignApplied),
    extraParams || {}
  );
  if (docType === 'RANKING_SUMMARY_SHORT' || docType === 'WEEKLY_FULL_25') {
    params = Object.assign(params, getRankFilterPayload());
    try {
      if (APP.rankingChart && typeof APP.rankingChart.toBase64Image === 'function') {
        params.chartImage = APP.rankingChart.toBase64Image('image/png', 0.92);
      }
    } catch (e) {}
  } else if (docType === 'PROGRESS_REPORT') {
    params = Object.assign(params, { periodType: document.getElementById('prPeriod').value, week: document.getElementById('prWeek').value, compareWeek: document.getElementById('prCompareW').value, fromWeek: document.getElementById('prFromW').value, toWeek: document.getElementById('prToW').value });
  } else if (docType === 'LESSON_AUDIT_REPORT') {
    params = Object.assign(params, { periodType: document.getElementById('laPeriod').value, week: document.getElementById('laWeek').value, date: isoToVN(document.getElementById('laDate').value), month: document.getElementById('laMonth').value, fromWeek: document.getElementById('laFromW').value, toWeek: document.getElementById('laToW').value, expectedPerWeek: Number(document.getElementById('laStdSessions').value) || 6 });
  } else if (docType === 'BCS_WORKLOAD_REPORT') {
    params = Object.assign(params, { periodType: document.getElementById('bwPeriod').value, week: document.getElementById('bwWeek').value, date: isoToVN(document.getElementById('bwDate').value), month: document.getElementById('bwMonth').value, fromWeek: document.getElementById('bwFromW').value, toWeek: document.getElementById('bwToW').value, className: document.getElementById('bwClass').value, officerGroup: document.getElementById('bwGroup').value });
  } else if (docType === 'DAILY_REPORT') {
    params = Object.assign(params, { periodType: document.getElementById('drPeriod').value, date: isoToVN(document.getElementById('drDate').value), week: document.getElementById('drWeek').value, month: document.getElementById('drMonth').value, fromWeek: document.getElementById('drFromW').value, toWeek: document.getElementById('drToW').value, className: document.getElementById('drClass').value, filterType: document.getElementById('drType').value });
  } else if (docType === 'ATTENDANCE_SUMMARY_REPORT') {
    params = Object.assign(params, { periodType: document.getElementById('asPeriod').value, week: document.getElementById('asWeek').value, fromWeek: document.getElementById('asFromW').value, toWeek: document.getElementById('asToW').value, className: document.getElementById('asClass').value });
  }

  APP.lastDocRequest = params;
  const openDoc = res => {
    APP.currentDoc = { html: res.html || '', fileName: res.fileName || ('Bao_Cao_' + docType) };
    document.getElementById('docPreviewTitle').textContent = res.title || 'Xem trước Văn bản Hành chính A4';
    document.getElementById('docPreviewFrame').srcdoc = APP.currentDoc.html;
    openModal('modalDocPreview');
  };

  runServer('omniSearchServerV396', [Object.assign({ action: 'EXPORT_DOC_V396' }, params)], 'Đang tạo Văn bản Hành chính A4...', res => {
    if (res && res.success && res.html) { openDoc(res); return; }
    if (res && res.privacyBlocked) { showToast(res.message || 'Không đủ quyền xuất văn bản này.', 'warn'); return; }
    runServer('buildOfficialDocumentHtmlV352', [params], false, res2 => {
      if (res2 && res2.success && res2.html) { openDoc(res2); return; }
      showToast((res2 && res2.message) || (res && res.message) || 'Không thể tạo văn bản A4.', 'err');
    });
  });
}
function regenerateCurrentDocWithSigners() {
  if (!APP.lastDocRequest) return;
  exportDocA4(APP.lastDocRequest.docType, Object.assign({}, APP.lastDocRequest, getSelectedDocSignerOptions(true)));
}
function downloadCurrentDocAsWord() {
  if (!APP.currentDoc.html) return;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\ufeff' + APP.currentDoc.html], { type: 'application/msword;charset=utf-8' }));
  a.download = APP.currentDoc.fileName + '.doc'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
}
function downloadCurrentDocAsExcelA4() {
  if (!APP.currentDoc.html) return;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\ufeff' + APP.currentDoc.html], { type: 'application/vnd.ms-excel;charset=utf-8' }));
  a.download = APP.currentDoc.fileName + '.xls'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
}
function printCurrentDocPdf() {
  const fr = document.getElementById('docPreviewFrame');
  if (fr && fr.contentWindow) { fr.contentWindow.focus(); fr.contentWindow.print(); }
}


function toggleCurrentRankWeekExcludedV402() {
  const wk = document.getElementById('rkWeek').value;
  const isCurrentlyExcluded = !!(APP.liveRankingData && APP.liveRankingData.isExcluded);
  if (isCurrentlyExcluded) {
    openFinalConfirm('Mở lại xét thi đua ' + wk, `<div class="info-box">Mở lại tính điểm thi đua bình thường cho <b>${esc(wk)}</b>?</div>`, () => {
      runServer('toggleExcludedWeekByAdminV402', [{ userRole: APP.user.role, userName: APP.user.name, week: wk, excluded: false }], 'Đang cập nhật...', res => {
        showToast((res && res.message) || 'Hoàn tất.', (res && res.success) ? 'ok' : 'err');
        if (res && res.sysConfig) APP.sysConfig = res.sysConfig;
        if (res && res.success) loadRankingData();
      });
    });
    return;
  }
  openActionReasonModal({
    title: 'Đặt ' + wk + ' là Tuần Không xét thi đua',
    message: `<b>${esc(wk)}</b> sẽ hiển thị trạng thái <b>Không xét thi đua</b> và không tính vào Điểm trung bình Học kỳ / Cả năm.`,
    label: 'Lý do không xét thi đua',
    defaultVal: 'Kiểm tra đánh giá cuối HK1',
    placeholder: 'VD: Tuần kiểm tra đánh giá giữa kỳ / cuối kỳ...',
    btnText: 'Xác nhận Không xét',
    onConfirm: reason => {
      runServer('toggleExcludedWeekByAdminV402', [{ userRole: APP.user.role, userName: APP.user.name, week: wk, excluded: true, reason: reason || 'Tuần kiểm tra đánh giá' }], 'Đang lưu cấu hình...', res => {
        showToast((res && res.message) || 'Hoàn tất.', (res && res.success) ? 'ok' : 'err');
        if (res && res.sysConfig) APP.sysConfig = res.sysConfig;
        if (res && res.success) loadRankingData();
      });
    }
  });
}

function saveCurrentWeekExpectedSessionsV402() {
  const wk = (document.getElementById('laWeek') || {}).value || APP.currentWeek;
  const sess = Number((document.getElementById('laStdSessions') || {}).value) || 6;
  runServer('saveWeekExpectedSessionsByAdminV402', [{ userRole: APP.user.role, userName: APP.user.name, week: wk, sessions: sess }], `Đang lưu chuẩn ${sess} buổi cho ${wk}...`, res => {
    showToast((res && res.message) || 'Hoàn tất.', (res && res.success) ? 'ok' : 'err');
    if (res && res.sysConfig) APP.sysConfig = res.sysConfig;
    if (res && res.success) loadLessonAuditData(false);
  });
}


// ============================================================================
// V40.3 PRO: GIAO DIỆN TRUNG TÂM QUÉT & DỌN DỮ LIỆU TRÙNG / PHI LÝ ĐA KỲ
// ============================================================================
const DUP_SCAN_V403 = { groupA: [], groupB: [] };

function runScanDuplicatesV403() {
  const payload = {
    userRole: APP.user.role,
    periodType: (document.getElementById('dupPeriod') || {}).value || 'WEEK',
    week: (document.getElementById('dupWeek') || {}).value || APP.currentWeek,
    date: isoToVN((document.getElementById('dupDate') || {}).value || ''),
    fromWeek: (document.getElementById('dupFromW') || {}).value || 'Tuần 10',
    toWeek: (document.getElementById('dupToW') || {}).value || APP.currentWeek,
    includeLocked: !!((document.getElementById('chkCleanInclLocked') || {}).checked)
  };
  runServer('scanDuplicateAnomaliesV403', [payload], 'Đang quét dữ liệu trùng & phi lý...', res => {
    if (!res || !res.success) { showToast((res && res.message) || 'Lỗi quét dữ liệu.', 'err'); return; }
    DUP_SCAN_V403.groupA = res.groupA || [];
    DUP_SCAN_V403.groupB = res.groupB || [];
    renderDupScanResultsV403(res);
  });
}

function renderDupScanResultsV403(res) {
  const wrap = document.getElementById('dupScanResultWrap');
  if (!wrap) return;
  const gA = DUP_SCAN_V403.groupA || [], gB = DUP_SCAN_V403.groupB || [];
  if (!gA.length && !gB.length) {
    wrap.innerHTML = `<div class="info-box text-ok text-center"><b>Sạch 100%!</b> Đã quét ${res ? res.scannedTotal : 0} bản ghi — không phát hiện dòng trùng cứng, phi lý hay nghi ngờ lặp nào.</div>`;
    return;
  }

  let html = '';
  html += `<div class="card mb-2" style="border-color:var(--err);background:var(--card);">
    <div class="flex-between mb-2">
      <b class="text-err">Nhóm A — Sai tuyệt đối (${gA.length} dòng: Trùng cứng &amp; Phi lý vắng học)</b>
      ${gA.length ? `<button type="button" class="btn btn-err btn-sm" onclick="deleteDupGroupAllV403('A')">Xóa sạch Nhóm A (${gA.length})</button>` : ''}
    </div>`;
  if (!gA.length) {
    html += `<div class="text-muted" style="font-size:12px;">Không có lỗi trùng cứng hay phi lý nào.</div>`;
  } else {
    html += `<div class="tbl-wrap"><table class="tbl"><thead><tr>
      <th style="width:34px;text-align:center;"><input type="checkbox" checked onchange="document.querySelectorAll('.dupA-cb').forEach(c=>c.checked=this.checked)"></th>
      <th>Ngày/Giờ</th><th>Lớp &amp; Học sinh</th><th>Nội dung &amp; Lý do sai</th><th>Người ghi</th><th style="width:44px;text-align:center;">Xóa</th>
    </tr></thead><tbody>` +
    gA.map((it, i) => `<tr>
      <td style="text-align:center;"><input type="checkbox" class="dupA-cb" data-idx="${i}" checked style="width:17px;height:17px;accent-color:var(--err);"></td>
      <td style="white-space:nowrap;"><b>${esc(it.dateVN)}</b><div class="text-muted" style="font-size:11px;">${esc(it.timeStr)}</div></td>
      <td><b>${esc(it.hoTen)}</b> <span class="pill pill-cyan">${esc(it.lop)}</span></td>
      <td><span class="pill pill-red">${esc(it.maLoi)}</span> ${esc(it.detail)} (<b>${it.diem > 0 ? '+' : ''}${it.diem}đ</b>)<div class="text-err" style="font-size:11px;">${esc(it.reason)}</div></td>
      <td style="font-size:11.5px;">${esc(it.nguoiGhi)}</td>
      <td style="text-align:center;"><button type="button" class="icon-btn icon-btn-del" title="Xóa dòng này vào Thùng rác" onclick="deleteDupSingleV403('A',${i})">${ICON_DEL_SVG}</button></td>
    </tr>`).join('') + `</tbody></table></div>`;
  }
  html += `</div>`;

  html += `<div class="card" style="border-color:var(--warn);background:var(--card);">
    <div class="flex-between mb-2">
      <b class="text-warn">Nhóm B — Nghi ngờ lặp trong ngày (${gB.length} dòng • Xếp ngày tăng dần)</b>
      ${gB.length ? `<button type="button" class="btn btn-warn btn-sm" onclick="deleteDupSelectedV403('B')">Xóa các mục đã chọn</button>` : ''}
    </div>`;
  if (!gB.length) {
    html += `<div class="text-muted" style="font-size:12px;">Không có dòng nghi ngờ lặp nào.</div>`;
  } else {
    html += `<div class="tbl-wrap"><table class="tbl"><thead><tr>
      <th style="width:34px;text-align:center;"><input type="checkbox" onchange="document.querySelectorAll('.dupB-cb').forEach(c=>c.checked=this.checked)"></th>
      <th>Ngày/Giờ</th><th>Lớp &amp; Học sinh</th><th>Nội dung lặp</th><th>Người ghi</th><th style="width:44px;text-align:center;">Xóa</th>
    </tr></thead><tbody>` +
    gB.map((it, i) => `<tr>
      <td style="text-align:center;"><input type="checkbox" class="dupB-cb" data-idx="${i}" style="width:17px;height:17px;accent-color:var(--warn);"></td>
      <td style="white-space:nowrap;"><b>${esc(it.dateVN)}</b><div class="text-muted" style="font-size:11px;">${esc(it.timeStr)}</div></td>
      <td><b>${esc(it.hoTen)}</b> <span class="pill pill-cyan">${esc(it.lop)}</span></td>
      <td><span class="pill pill-amber">${esc(it.maLoi)}</span> ${esc(it.detail)} (<b>${it.diem > 0 ? '+' : ''}${it.diem}đ</b>)<div class="text-muted" style="font-size:11px;">${esc(it.reason)}</div></td>
      <td style="font-size:11.5px;">${esc(it.nguoiGhi)}</td>
      <td style="text-align:center;"><button type="button" class="icon-btn icon-btn-del" title="Xóa dòng này vào Thùng rác" onclick="deleteDupSingleV403('B',${i})">${ICON_DEL_SVG}</button></td>
    </tr>`).join('') + `</tbody></table></div>`;
  }
  html += `</div>`;
  wrap.innerHTML = html;
}

function _execDeleteDupItemsV403(items, titleLbl) {
  if (!items || !items.length) { showToast('Vui lòng tích chọn ít nhất 1 dòng cần xóa.', 'warn'); return; }
  openFinalConfirm(titleLbl, `<div class="warn-box">Chuyển <b>${items.length} dòng</b> đã chọn vào <b>Thùng rác (lưu 30 ngày)</b> và tự tính lại Bảng Xếp Hạng?</div>`, () => {
    runServer('deleteDuplicateRowsBatchV403', [{
      userRole: APP.user.role, userName: APP.user.name, items: items
    }], `Đang xóa ${items.length} dòng & cập nhật BXH...`, res => {
      showToast((res && res.message) || 'Hoàn tất.', (res && res.success) ? 'ok' : 'err');
      if (res && res.success) {
        if (typeof refreshServerTrashCountV396 === 'function') refreshServerTrashCountV396();
        runScanDuplicatesV403();
      }
    });
  });
}

function deleteDupSingleV403(grp, idx) {
  const arr = grp === 'A' ? DUP_SCAN_V403.groupA : DUP_SCAN_V403.groupB;
  const it = arr && arr[idx];
  if (!it) return;
  _execDeleteDupItemsV403([it], 'Xóa 1 dòng trùng / phi lý');
}

function deleteDupGroupAllV403(grp) {
  const cbs = Array.from(document.querySelectorAll(grp === 'A' ? '.dupA-cb:checked' : '.dupB-cb:checked'));
  const src = grp === 'A' ? DUP_SCAN_V403.groupA : DUP_SCAN_V403.groupB;
  const items = cbs.length ? cbs.map(c => src[Number(c.dataset.idx)]).filter(Boolean) : src.slice();
  _execDeleteDupItemsV403(items, 'Xóa sạch Nhóm A (' + items.length + ' dòng)');
}

function deleteDupSelectedV403(grp) {
  const src = grp === 'A' ? DUP_SCAN_V403.groupA : DUP_SCAN_V403.groupB;
  const items = Array.from(document.querySelectorAll(grp === 'A' ? '.dupA-cb:checked' : '.dupB-cb:checked'))
    .map(c => src[Number(c.dataset.idx)]).filter(Boolean);
  _execDeleteDupItemsV403(items, 'Xóa ' + items.length + ' dòng đã chọn');
}
