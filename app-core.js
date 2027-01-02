// =====================================================================
// NGỌC PHÚ PHYSICS — v4.9 Pro: app-core.js
// - Đăng nhập/Đăng ký GV + Duyệt Admin, Vân tay/Face ID, Sidebar kiểu Gemini
// - Tích hợp Mô hình Lai Danh bạ Trường (vnEdu + SBD 8 số + Đệm Offline)
// - Nhập Excel linh hoạt (tự nhận cả Mã vnEdu + SBD 8 số) & Đồng bộ 1 chạm
// - Dọn sạch dữ liệu, Tài khoản & Google Drive/Sheets, Cổng Học sinh Mobile
// =====================================================================

(function () {
  const NP = window.NP;
  if (!NP) return;

  const _memLS = {};
  function safeGetLS(k) {
    try { return localStorage.getItem(k); } catch (e) { return Object.prototype.hasOwnProperty.call(_memLS, k) ? _memLS[k] : null; }
  }
  function safeSetLS(k, v) {
    _memLS[k] = String(v);
    try { localStorage.setItem(k, String(v)); } catch (e) {}
  }
  function safeRemLS(k) {
    delete _memLS[k];
    try { localStorage.removeItem(k); } catch (e) {}
  }
  function isNetworkFailure(err) {
    if (navigator.onLine === false) return true;
    if (err && err.isNetworkError) return true;
    const m = String(err && err.message ? err.message : (err || '')).toLowerCase();
    return /failed to fetch|networkerror|load failed|chưa kết nối|phản hồi quá lâu|mạng|offline|internet|timeout/.test(m);
  }

  const state = {
    session: null,
    isOfflineMode: false,
    loginTab: 'student',
    teacherTab: 'home',
    homeGuideCollapsed: safeGetLS('np_v53_guide_collapsed') === '1',
    studentsSubTab: 'list',
    studentPortalTab: 'home', studentActiveSubject: '',
    sidebarCollapsed: safeGetLS(NP.CONFIG.SIDEBAR_PREF_KEY) === '1',
    mobileSidebarOpen: false,
    classes: [],
    students: [],
    selectedClassId: 'all',
    searchQuery: '',
    showArchived: false,
    studentExams: [],
    pendingExamCode: null,
    pendingTeacherCount: 0,
    adminTeachers: [],
    selectedGrade: 'all',
    gradeTrayOpen: false,
    showHiddenClasses: false,
    showAllStudents: false,
    hiddenClassIds: (() => {
      try { return JSON.parse(localStorage.getItem('np_hidden_class_ids_v47') || '[]'); }
      catch (e) { return []; }
    })()
  };
  NP.state = state;

  const ADMIN_PIN_VAULT_KEY = 'np_admin_pin_vault_v49';
  const STU_PIN_VAULT_KEY = 'np_stu_pin_vault_v49';
  function getPinVault(key) {
    try { return JSON.parse(localStorage.getItem(key) || '{}') || {}; } catch (e) { return {}; }
  }
  function savePinToVault(key, id, pin) {
    if (!id) return;
    try {
      const v = getPinVault(key);
      if (!pin) delete v[id]; else v[id] = String(pin);
      localStorage.setItem(key, JSON.stringify(v));
    } catch (e) {}
  }
  function formatDobPin(dobText) {
    const raw = String(dobText || '').trim();
    const m = raw.match(/(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})/);
    if (m) {
      const dd = m[1].padStart(2, '0'), mm = m[2].padStart(2, '0');
      const yy = m[3].length === 2 ? ('20' + m[3]) : m[3];
      return `${dd}${mm}${yy}`;
    }
    return raw.replace(/\D/g, '');
  }
  function statusDotHtml(kind, label) {
    return `<span class="v49-status-dot is-${kind}" title="${NP.esc(label)}" aria-label="${NP.esc(label)}"></span>`;
  }


  function parseHashExamCode() {
    const m = (window.location.hash || '').match(/^#\/thi\/([a-zA-Z0-9_-]+)/);
    return m ? m[1] : null;
  }

  NP.init = async function () {
    window.__NP_INIT_STARTED__ = true;
    state.pendingExamCode = parseHashExamCode();
    if (!window.__NP_HASH_BOUND__) {
      window.__NP_HASH_BOUND__ = true;
      window.addEventListener('hashchange', () => {
        const c = parseHashExamCode();
        if (c) {
          state.pendingExamCode = c;
          if (state.session?.role === 'student') NP.openStudentExamLobby(c);
        }
      });
      window.addEventListener('online', async () => {
        if (!state.session?.token) return;
        try {
          if (typeof NP.ensureSupabaseClient === 'function') await NP.ensureSupabaseClient();
          const res = await NP.rpc('rpc_get_session', { p_token: state.session.token }, 10000);
          state.session = { token: state.session.token, role: res.role, user: res.user, server_now: res.server_now };
          NP.setSession(state.session);
          if (state.isOfflineMode) {
            state.isOfflineMode = false;
            NP.toast('Đã có mạng trở lại — tự động đồng bộ dữ liệu!', 'success');
            if (state.session.role === 'teacher') {
              loadTeacherStudentsData().catch(() => {});
              if (state.teacherTab === 'home') renderTeacherHome(document.getElementById('teacher-main'));
              if (NP.OMR_CAM?.syncOfflineResults && NP.OMR_CAM.loadOfflineResults?.(null)?.length > 0) {
                NP.OMR_CAM.syncOfflineResults(null).catch(() => {});
              }
            }
          }
        } catch (e) {}
      });
      window.addEventListener('offline', () => {
        if (state.session?.role === 'teacher') {
          state.isOfflineMode = true;
          if (state.teacherTab === 'home') renderTeacherHome(document.getElementById('teacher-main'));
        }
      });
    }

    // V7.0 Pro: Đồng bộ đa tab (tránh lỗi phiên xác sống khi mở song song Admin & Học sinh)
    if (!window.__NP_STORAGE_SYNC__) {
      window.__NP_STORAGE_SYNC__ = true;
      window.addEventListener('storage', (ev) => {
        if (ev.key !== NP.CONFIG.SESSION_STORAGE_KEY) return;
        const curTok = state.session?.token || '';
        let nextObj = null;
        try { nextObj = ev.newValue ? JSON.parse(ev.newValue) : null; } catch (e) {}
        if (!curTok) return;
        if (!nextObj || nextObj.token !== curTok) {
          state.session = null;
          NP.toast('Trình duyệt vừa đăng xuất hoặc chuyển sang tài khoản khác ở tab bên cạnh.', 'warn');
          renderLogin();
        }
      });
    }

    const saved = NP.getSession();
    if (saved?.token) {
      // Nếu mất mạng ngay lúc mở app & có phiên giáo viên đã lưu -> vào thẳng chế độ Ngoại tuyến chấm OMR 100%!
      if ((navigator.onLine === false || !NP.sb) && saved.role === 'teacher' && saved.user) {
        state.session = saved;
        state.isOfflineMode = true;
        await enterPortal();
        NP.toast('Đang mở chế độ Ngoại tuyến — chấm phiếu OMR bình thường, có mạng tự đồng bộ!', 'info');
        return;
      }
      try {
        const res = await NP.rpc('rpc_get_session', { p_token: saved.token }, 10000);
        state.session = { token: saved.token, role: res.role, user: res.user, server_now: res.server_now };
        state.isOfflineMode = false;
        NP.setSession(state.session);
        return await enterPortal();
      } catch (e) {
        if (isNetworkFailure(e) && saved.role === 'teacher' && saved.user) {
          state.session = saved;
          state.isOfflineMode = true;
          await enterPortal();
          NP.toast('Mạng đang mất/yếu — đã mở chế độ Ngoại tuyến để chấm phiếu OMR!', 'warn');
          return;
        }
        NP.setSession(null);
        state.session = null;
        state.isOfflineMode = false;
      }
    }
    renderLogin();
  };

  function getTeacherCacheKey() { return 'np_teacher_cache_v51_' + (state.session?.user?.id || 'default'); }
  function hydrateTeacherCache() {
    try {
      const obj = JSON.parse(safeGetLS(getTeacherCacheKey()) || 'null');
      if (obj && Array.isArray(obj.classes) && Array.isArray(obj.students)) {
        state.classes = obj.classes; state.students = obj.students; return true;
      }
    } catch (e) {}
    return false;
  }
  function saveTeacherCache() {
    try {
      if (!state.showArchived && state.session?.role === 'teacher') {
        safeSetLS(getTeacherCacheKey(), JSON.stringify({ classes: state.classes, students: state.students, ts: Date.now() }));
      }
    } catch (e) {}
  }

  function prioritizeTeacherOwnDataV863() {
    const u = state.session?.user;
    if (!u || state.session?.role !== 'teacher') return;
    const myName = String(u.full_name || '').trim();
    const myHr = String(u.homeroom_class_code || '').trim().toUpperCase();
    // 1. Ưu tiên TKB cá nhân của chính GV đăng nhập (VD: Nguyễn Thị Xuân) lên đầu khi mở TKB Trường!
    if (myName && NP.TimetableSub) {
      NP.TimetableSub.state = NP.TimetableSub.state || {};
      if (!NP.TimetableSub.state._v863InitTeacher || NP.TimetableSub.state._v863InitTeacher !== myName) {
        NP.TimetableSub.state._v863InitTeacher = myName;
        NP.TimetableSub.state.hubTab = 'teachers';
        NP.TimetableSub.state.selectedTeacher = myName;
        NP.TimetableSub.state.teacherName = myName;
        if (myHr) NP.TimetableSub.state.selectedClass = myHr;
      }
    }
    // 2. Xếp Lớp Chủ nhiệm của GV lên vị trí #1, kế đến các lớp GV trực tiếp giảng dạy!
    if (Array.isArray(state.classes) && state.classes.length > 1) {
      state.classes.sort((a, b) => {
        const ca = String(a.code || a.name || '').toUpperCase();
        const cb = String(b.code || b.name || '').toUpperCase();
        if (myHr && ca === myHr && cb !== myHr) return -1;
        if (myHr && cb === myHr && ca !== myHr) return 1;
        return ca.localeCompare(cb, 'vi', { numeric: true });
      });
    }
  }

  // Điều hướng về Trang chủ khi người dùng mở lại App (PWA/Tab) sau khi ẩn đi
  if (!window.__NP_V863_HOME_REOPEN__) {
    window.__NP_V863_HOME_REOPEN__ = true;
    let _hiddenSince = 0;
    const goHomeOnReopen = () => {
      if (!state.session?.role) return;
      if (document.getElementById('exam-room-paper') || document.body.classList.contains('v35-omr-fullscreen') || document.body.classList.contains('v4-modal-open')) return;
      if (state.session.role === 'teacher' && state.teacherTab !== 'home') {
        state.teacherTab = 'home';
        state.mobileSidebarOpen = false;
        renderTeacherShell();
      } else if (state.session.role === 'student' && (state.studentPortalTab !== 'home' || state.studentActiveSubject)) {
        state.studentPortalTab = 'home';
        state.studentActiveSubject = '';
        renderStudentShell();
      }
    };
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') { _hiddenSince = Date.now(); }
      else if (document.visibilityState === 'visible' && _hiddenSince > 0 && (Date.now() - _hiddenSince) >= 45000) {
        _hiddenSince = 0;
        goHomeOnReopen();
      }
    });
    window.addEventListener('pageshow', (ev) => { if (ev.persisted) goHomeOnReopen(); });
  }

  async function enterPortal() {
    // Luôn đưa mọi người dùng (Giáo viên & Học sinh) về Trang chủ khi đăng nhập hoặc mở lại hệ thống!
    state.mobileSidebarOpen = false;
    state.selectedClassId = 'all';
    if (state.session.role === 'teacher') {
      state.teacherTab = 'home';
      state.studentsSubTab = 'list';
      prioritizeTeacherOwnDataV863();
      const hasCache = hydrateTeacherCache();
      if (hasCache || state.isOfflineMode || navigator.onLine === false) {
        renderTeacherShell();
        if (navigator.onLine !== false && !state.isOfflineMode) {
          loadTeacherStudentsData().then(() => {
            if (state.teacherTab === 'students') renderStudentManager(document.getElementById('teacher-main'));
            else if (state.teacherTab === 'home') renderTeacherHome(document.getElementById('teacher-main'));
          }).catch(() => {});
        }
      } else {
        try {
          await loadTeacherStudentsData();
        } catch (e) {
          if (isNetworkFailure(e)) state.isOfflineMode = true;
        }
        renderTeacherShell();
      }
      if (navigator.onLine !== false && !state.isOfflineMode) {
        // V8.3 Pro: Gom toàn bộ nạp nền thành 1 nhịp song song duy nhất -> tăng tốc tải trang 3×!
        const isSuperAdm = state.session.user.teacher_role === 'super_admin';
        const bgTasks = [];
        if (NP.Roster?.syncFromCloud) bgTasks.push(NP.Roster.syncFromCloud(false).catch(() => {}));
        if (isSuperAdm) bgTasks.push(loadAdminPendingBadge().catch(() => {}));
        if (NP.Ecosystem?.loadBootstrap) {
          bgTasks.push(NP.Ecosystem.loadBootstrap(true).then(() => NP.Ecosystem.autoSyncTeacherClassesFromPccm()).catch(() => 0));
        }
        if (NP.ExamOps?.loadHub) bgTasks.push(NP.ExamOps.loadHub(true).catch(() => {}));
        if (NP.DataSaas?.loadAndApplyBranding) bgTasks.push(NP.DataSaas.loadAndApplyBranding(false).catch(() => {}));
        if (NP.TimetableSub?.loadFullTimetable) bgTasks.push(NP.TimetableSub.loadFullTimetable(false).catch(() => {}));

        const alKey = `np_v83_al_${state.session.user.id || 't'}`;
        if (!isSuperAdm && !sessionStorage.getItem(alKey)) {
          sessionStorage.setItem(alKey, '1');
          bgTasks.push(NP.rpc('rpc_auto_link_teacher_ecosystem', { p_token: state.session.token }, 10000).then(async (lk) => {
            if (lk && (lk.classes_created > 0 || lk.students_synced > 0 || lk.pccm_linked > 0)) {
              await loadTeacherStudentsData().catch(() => {});
              NP.toast(`Đã tự động đồng bộ ${lk.classes_created || 0} lớp & ${lk.students_synced || 0} học sinh theo phân công!`, 'success');
            }
          }).catch(() => {}));
        }

        Promise.allSettled(bgTasks).then(() => {
          if (state.session?.role === 'teacher' && state.teacherTab === 'home') {
            renderTeacherHome(document.getElementById('teacher-main'));
          }
        });
      }
    } else {
      NP.setGhostFooterActions('');
      state.studentPortalTab = 'home'; state.studentActiveSubject = '';
      // V8.3 Pro: Chỉ chờ 3 tác vụ siêu nhẹ để mở Cổng Học sinh tức thì (<150ms)!
      await Promise.all([
        loadStudentExams(),
        NP.Ecosystem?.loadBootstrap ? NP.Ecosystem.loadBootstrap(false).catch(() => null) : Promise.resolve(),
        NP.TkbConduct?.loadTimetable ? NP.TkbConduct.loadTimetable(null, false).catch(() => null) : Promise.resolve()
      ]);
      renderStudentShell();

      // Gom toàn bộ nạp bổ trợ vào 1 batch duy nhất -> chỉ vẽ lại 1 lần mượt mà!
      Promise.allSettled([
        NP.Modules.studentHub?.loadData ? NP.Modules.studentHub.loadData(true).catch(() => null) : Promise.resolve(),
        NP.ExamOps?.loadHub ? NP.ExamOps.loadHub(true).catch(() => null) : Promise.resolve(),
        NP.TimetableSub?.loadFullTimetable ? NP.TimetableSub.loadFullTimetable(false).catch(() => null) : Promise.resolve(),
        NP.ConductAnalytics?.preloadStudentOfficerBadge ? NP.ConductAnalytics.preloadStudentOfficerBadge().catch(() => null) : Promise.resolve(),
        NP.HomeworkVnedu?.preloadStudentVneduGrades ? NP.HomeworkVnedu.preloadStudentVneduGrades().catch(() => null) : Promise.resolve(),
        NP.StudentPillars?.preloadStudentPillarData ? NP.StudentPillars.preloadStudentPillarData().catch(() => null) : Promise.resolve()
      ]).then(() => {
        if (state.session?.role === 'student' && (state.studentPortalTab || 'home') === 'home') {
          renderStudentShell();
        }
      });
      if (state.session.user.must_change_password) openChangePasswordModal(true);
      else if (state.pendingExamCode) NP.openStudentExamLobby(state.pendingExamCode);
    }
  }

  async function loadAdminPendingBadge() {
    const res = await NP.rpc('rpc_admin_list_teachers', { p_token: state.session.token });
    state.adminTeachers = res.teachers || [];
    state.pendingTeacherCount = state.adminTeachers.filter((t) => t.approval_status === 'pending').length;
    const b = document.getElementById('nav-pending-gv-badge');
    if (b) {
      b.textContent = state.pendingTeacherCount;
      b.style.display = state.pendingTeacherCount > 0 ? 'inline-flex' : 'none';
    }
    window.dispatchEvent(new CustomEvent('np:admin-pending-updated', { detail: { count: state.pendingTeacherCount } }));
  }
  NP.reloadAdminPendingBadge = loadAdminPendingBadge;

  // ===================================================================
  // 1. MÀN HÌNH ĐĂNG NHẬP / ĐĂNG KÝ GIÁO VIÊN (v5.1 GỌN SANG — KHÔNG CẦN EMAIL)
  // ===================================================================
  function renderLogin() {
    NP.setGhostFooterActions('');
    const app = document.getElementById('app');
    const tab = state.loginTab;
    const bioRole = tab === 'student' ? 'student' : 'teacher';
    const bioVault = NP.Biometric.getVault(bioRole);
    const canBio = NP.Biometric.isSupported() && NP.Biometric.isEnabled(bioRole);
    const examNotice = state.pendingExamCode
      ? `<div class="info-banner teal" style="margin-bottom:12px;">${NP.icon('fileText', 'ico-sm')}<div>Đang mở mã đề <strong>${NP.esc(state.pendingExamCode)}</strong>. Đăng nhập bằng <strong>Mã vnEdu</strong> để vào kiểm tra.</div></div>`
      : '';

    let formBody = '';
    if (tab === 'register') {
      formBody = `
        <div id="login-error-box" class="info-banner danger" style="display:none;"></div>
        <div id="reg-success-box" class="info-banner success" style="display:none;"></div>
        <form id="register-form" class="v51-auth-form">
          <div class="form-group" style="position:relative;">
            <label class="form-label" for="reg-name">Họ và tên * <span style="font-weight:600; color:var(--text-muted); font-size:11px;">(gõ tên để chọn nhanh từ danh sách trường)</span></label>
            <input id="reg-name" class="form-control v51-auth-inp" placeholder="Gõ họ tên (VD: Đậu Đức Hữu)..." required autocomplete="off" />
            <div id="v75-reg-suggest" class="v75-reg-suggest" style="display:none;"></div>
          </div>
          <div class="v51-auth-row2">
            <div class="form-group">
              <label class="form-label" for="reg-phone">Số điện thoại *</label>
              <input id="reg-phone" class="form-control v51-auth-inp" type="tel" inputmode="numeric" placeholder="09xxxxxxxx" required autocomplete="tel" />
            </div>
            <div class="form-group">
              <label class="form-label" for="reg-username">Tên đăng nhập *</label>
              <input id="reg-username" class="form-control v51-auth-inp" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="VD: thaytuan hoặc SĐT" required autocomplete="username" />
            </div>
          </div>
          <div class="form-group">
            <label class="form-label" for="reg-pw">Mật khẩu (6–12 ký tự, cho phép mọi ký tự) *</label>
            <div class="input-with-icon">
              <input id="reg-pw" class="form-control v51-auth-inp has-right" type="password" minlength="6" maxlength="12" placeholder="Nhập 6–12 ký tự tùy chọn" required autocomplete="new-password" />
              <button type="button" class="input-eye-btn" data-eye-target="reg-pw" title="Hiện / Ẩn">${NP.icon('eye', 'ico-sm')}</button>
            </div>
            <div class="v66-pw-meter" id="reg-pw-meter" style="display:none;">
              <div class="v66-pw-track"><div class="v66-pw-fill" id="reg-pw-fill"></div></div>
              <div class="v66-pw-meta"><span id="reg-pw-lbl"></span><span id="reg-pw-len">0/12</span></div>
            </div>
          </div>
          <div class="form-group">
            <label class="form-label" for="reg-pw2">Xác nhận lại mật khẩu *</label>
            <div class="input-with-icon">
              <input id="reg-pw2" class="form-control v51-auth-inp has-right" type="password" minlength="6" maxlength="12" placeholder="Nhập lại đúng mật khẩu ở trên" required autocomplete="new-password" />
              <button type="button" class="input-eye-btn" data-eye-target="reg-pw2" title="Hiện / Ẩn">${NP.icon('eye', 'ico-sm')}</button>
            </div>
            <div class="v66-pw-match-msg" id="reg-pw2-msg"></div>
          </div>
          <div class="v51-auth-row2">
            <div class="form-group">
              <label class="form-label" for="reg-subject">Môn giảng dạy (tích chọn 1 hoặc nhiều môn)</label>
              <div id="reg-subject-ms"></div>
              <select id="reg-subject" style="display:none;">
                ${NP.PRESETS.SUBJECTS.map((s) => `<option value="${NP.esc(s)}" ${s === 'Vật lí' ? 'selected' : ''}>${NP.esc(s)}</option>`).join('')}
                <option value="__other__">Môn khác...</option>
              </select>
              <input id="reg-subject-other" type="hidden" value="Vật lí" />
            </div>
            <div class="form-group">
              <label class="form-label" for="reg-school">Trường công tác</label>
              <input id="reg-school" class="form-control v51-auth-inp" value="${NP.esc(NP.CONFIG.SCHOOL_NAME)}" placeholder="Gõ cvaa, cva..." />
            </div>
          </div>
          <button type="submit" class="btn btn-primary btn-block v51-auth-btn" id="reg-submit-btn">${NP.icon('userPlus', 'ico-sm')} Đăng ký tài khoản</button>
        </form>`;
    } else {
      const isStu = tab === 'student';
      formBody = `
        ${examNotice}
        <div id="login-error-box" class="info-banner danger" style="display:none;"></div>
        <form id="login-form" class="v51-auth-form" autocomplete="on">
          <div class="form-group">
            <label class="form-label" for="login-id">${isStu ? 'Mã học sinh vnEdu (10 số)' : 'Số điện thoại hoặc Tên đăng nhập'}</label>
            <div class="input-with-icon">
              <span class="left-ico">${NP.icon('user', 'ico-sm')}</span>
              <input id="login-id" class="form-control v51-auth-inp has-left" type="text" inputmode="${isStu ? 'numeric' : 'text'}" autocapitalize="none" autocorrect="off" spellcheck="false" autocomplete="username" placeholder="${isStu ? 'VD: 2404490451' : 'Nhập SĐT hoặc tên đăng nhập'}" required autofocus />
            </div>
          </div>
          <div class="form-group">
            <label class="form-label" for="login-pw">${isStu ? 'Mật khẩu (8 số ngày sinh ddmmyyyy)' : 'Mật khẩu / Mã PIN'}</label>
            <div class="input-with-icon">
              <span class="left-ico">${NP.icon('lock', 'ico-sm')}</span>
              <input id="login-pw" class="form-control v51-auth-inp has-left has-right" type="password" autocapitalize="none" autocorrect="off" spellcheck="false" autocomplete="current-password" placeholder="${isStu ? 'VD: 17092009' : 'Nhập mã PIN (6–9 ký tự)'}" required />
              <button type="button" class="input-eye-btn" data-eye-target="login-pw" title="Hiện / Ẩn">${NP.icon('eye', 'ico-sm')}</button>
            </div>
          </div>
          <button type="submit" class="btn btn-primary btn-block v51-auth-btn" id="login-submit-btn">${NP.icon('arrowRight', 'ico-sm')} <span>${isStu ? 'Đăng nhập Học sinh' : 'Đăng nhập'}</span></button>
          ${canBio ? `<button type="button" class="btn btn-soft btn-block v51-auth-bio" id="btn-bio-login">${NP.icon('fingerprint', 'ico-sm')} Mở nhanh Vân tay / Face ID (${NP.esc(bioVault?.label || 'Đã lưu')})</button>` : ''}
        </form>`;
    }

    app.innerHTML = `
      <div class="login-page v51-login-page">
        <div class="v51-auth-card">
          <div class="v51-auth-head">
            <div class="v51-auth-crest">${NP.icon('logo')}</div>
            <div class="v51-auth-brand">${NP.CONFIG.APP_NAME}</div>
            <div class="v51-auth-school">${NP.CONFIG.SCHOOL_NAME}</div>
          </div>
          <div class="v51-auth-body">
            <div class="role-tabs v51-role-tabs">
              <button type="button" class="role-tab ${tab === 'student' ? 'active' : ''}" data-ltab="student">${NP.icon('user', 'ico-sm')} Học sinh</button>
              <button type="button" class="role-tab ${tab === 'teacher' ? 'active' : ''}" data-ltab="teacher">${NP.icon('shield', 'ico-sm')} Giáo viên</button>
              <button type="button" class="role-tab ${tab === 'register' ? 'active' : ''}" data-ltab="register">${NP.icon('userPlus', 'ico-sm')} Đăng ký GV</button>
            </div>
            ${formBody}
            ${!NP.isStandalonePwa?.() ? `<button type="button" class="v863-login-pwa-btn" id="v863-login-pwa-btn">${NP.icon('download', 'ico-sm')}<span>${/iPad|iPhone|iPod/.test(navigator.userAgent) ? 'Thêm vào Màn hình chính (iPhone/iPad)' : 'Cài đặt Ứng dụng lên thiết bị'}</span></button>` : ''}
          </div>
        </div>
      </div>`;

    NP.bindPasswordEyes(app);
    const bLoginPwa = document.getElementById('v863-login-pwa-btn'); if (bLoginPwa) bLoginPwa.onclick = () => NP.promptInstallPwa?.();
    app.querySelectorAll('[data-ltab]').forEach((b) => { b.onclick = () => { state.loginTab = b.dataset.ltab; renderLogin(); }; });

    if (tab === 'register') {
      const phInp = document.getElementById('reg-phone'), unInp = document.getElementById('reg-username'), scInp = document.getElementById('reg-school');
      // V7.5 Pro: Gợi ý họ tên giáo viên gần giống nhất khi đăng ký (chống sai chính tả, tự điền môn!)
      const regNameInp = document.getElementById('reg-name');
      const regSugBox = document.getElementById('v75-reg-suggest');
      if (regNameInp && regSugBox) {
        let sugTmr = null, sugSeq = 0;
        regNameInp.addEventListener('input', () => {
          clearTimeout(sugTmr);
          const q = regNameInp.value.trim();
          if (q.length < 2) { regSugBox.style.display = 'none'; regSugBox.innerHTML = ''; return; }
          sugTmr = setTimeout(async () => {
            const myS = ++sugSeq;
            try {
              const r = await NP.rpc('rpc_public_suggest_teacher_names', { p_query: q }, 6000);
              if (myS !== sugSeq) return;
              const list = (r && Array.isArray(r.suggestions)) ? r.suggestions : [];
              if (!list.length) { regSugBox.style.display = 'none'; return; }
              regSugBox.innerHTML = list.map((it, idx) => `
                <button type="button" class="v75-reg-sug-item ${it.already_registered ? 'is-taken' : ''}" data-rsug="${idx}">
                  <div><strong>${NP.esc(it.full_name)}</strong>${it.subject_name ? ` <span class="badge badge-teal" style="font-size:10px;">${NP.esc(it.subject_name)}</span>` : ''}${it.homeroom_class ? ` <span class="badge badge-warm" style="font-size:9.5px;">GVCN ${NP.esc(it.homeroom_class)}</span>` : ''}</div>
                  <span style="font-size:10.5px; color:${it.already_registered ? '#D97706' : '#059669'}; font-weight:700;">${it.already_registered ? 'Đã có TK' : 'Chọn ›'}</span>
                </button>`).join('');
              regSugBox.style.display = 'block';
              regSugBox.querySelectorAll('[data-rsug]').forEach((b) => {
                b.onclick = () => {
                  const pick = list[Number(b.dataset.rsug)];
                  if (!pick) return;
                  regNameInp.value = pick.full_name;
                  if (pick.subject_name && regSubMs) { const cSub = NP.SmartPicker?.canonicalSubject?.(pick.subject_name) || pick.subject_name; regSubMs.setValues([cSub]); if (subSel && subOther) { subSel.value = '__other__'; subOther.value = cSub; } } else if (pick.subject_name && subSel) {
                    const optMatch = [...subSel.options].find((o) => o.value.toLowerCase() === pick.subject_name.toLowerCase() || pick.subject_name.toLowerCase().includes(o.value.toLowerCase()));
                    if (optMatch) { subSel.value = optMatch.value; if (subOther) subOther.style.display = 'none'; }
                    else { subSel.value = '__other__'; if (subOther) { subOther.style.display = 'block'; subOther.value = pick.subject_name; } }
                  }
                  regSugBox.style.display = 'none';
                  NP.toast(`Đã chọn chính xác: ${pick.full_name} — khi được duyệt sẽ tự động gắn kết lớp & TKB!`, 'success');
                };
              });
            } catch (e) {}
          }, 220);
        });
        document.addEventListener('click', (ev) => {
          if (!regSugBox.contains(ev.target) && ev.target !== regNameInp) regSugBox.style.display = 'none';
        });
      }
      const pwInp = document.getElementById('reg-pw'), pw2Inp = document.getElementById('reg-pw2');
      const pwMeter = document.getElementById('reg-pw-meter'), pwFill = document.getElementById('reg-pw-fill');
      const pwLbl = document.getElementById('reg-pw-lbl'), pwLen = document.getElementById('reg-pw-len'), pw2Msg = document.getElementById('reg-pw2-msg');
      const subSel = document.getElementById('reg-subject'), subOther = document.getElementById('reg-subject-other');
      let regSubMs = null;
      if (NP.SmartPicker?.mountMultiSelect) {
        const host = document.getElementById('reg-subject-ms');
        if (host) {
          regSubMs = NP.SmartPicker.mountMultiSelect(host, {
            items: NP.SmartPicker.SUBJECT_LIST_14,
            selected: ['Vật lí'],
            placeholder: 'Chọn 1 hoặc nhiều môn dạy...',
            onChange: (vals) => { if (subSel && subOther) { subSel.value = '__other__'; subOther.value = vals.join(', ') || 'Vật lí'; } }
          });
          if (subSel && subOther) { subSel.value = '__other__'; subOther.value = 'Vật lí'; }
        }
      }

      phInp.addEventListener('blur', () => { if (!unInp.value.trim() && phInp.value.trim()) unInp.value = phInp.value.replace(/\D/g, ''); });
      scInp.addEventListener('blur', () => { if (scInp.value.trim()) scInp.value = NP.normalizeSchoolName(scInp.value); });
      subSel.addEventListener('change', () => {
        const isOth = subSel.value === '__other__';
        subOther.style.display = isOth ? 'block' : 'none';
        if (isOth) subOther.focus();
      });

      const syncPwFeedback = () => {
        const v1 = pwInp.value || '', v2 = pw2Inp.value || '';
        if (!v1.length) {
          pwMeter.style.display = 'none';
        } else {
          const st = NP.evalPasswordStrength(v1);
          pwMeter.style.display = 'block';
          pwFill.style.width = st.pct + '%';
          pwFill.style.background = st.color;
          pwLbl.textContent = st.label;
          pwLbl.style.color = st.color;
          pwLen.textContent = `${v1.length}/12`;
        }
        pw2Inp.classList.remove('is-pw-match', 'is-pw-mismatch');
        pw2Msg.className = 'v66-pw-match-msg';
        if (!v2.length) {
          pw2Msg.textContent = '';
        } else if (v1 === v2 && NP.checkSimplePin(v1).valid) {
          pw2Inp.classList.add('is-pw-match');
          pw2Msg.classList.add('is-ok');
          pw2Msg.textContent = '✓ Mật khẩu trùng khớp';
        } else {
          pw2Inp.classList.add('is-pw-mismatch');
          pw2Msg.classList.add('is-err');
          pw2Msg.textContent = v1 !== v2 ? 'Mật khẩu xác nhận chưa trùng khớp' : 'Mật khẩu cần từ 6–12 ký tự (không dấu cách đầu/cuối)';
        }
      };
      pwInp.addEventListener('input', syncPwFeedback);
      pw2Inp.addEventListener('input', syncPwFeedback);

      document.getElementById('register-form').onsubmit = async (e) => {
        e.preventDefault();
        const errBox = document.getElementById('login-error-box'), okBox = document.getElementById('reg-success-box'), btn = document.getElementById('reg-submit-btn');
        errBox.style.display = 'none'; okBox.style.display = 'none';
        const fullName = document.getElementById('reg-name').value.trim();
        const phone = phInp.value.replace(/\s+/g, '').trim();
        const username = unInp.value.trim().toLowerCase().replace(/\s+/g, '');
        const pin = pwInp.value;
        const pin2 = pw2Inp.value;
        const schoolNorm = NP.normalizeSchoolName(scInp.value);
        scInp.value = schoolNorm;
        const subj = subSel.value === '__other__' ? (subOther.value.trim() || 'Vật lí') : (subSel.value || 'Vật lí');

        if (!phone || phone.replace(/\D/g, '').length < 9) { errBox.innerHTML = `${NP.icon('alert', 'ico-sm')}<div>Vui lòng nhập số điện thoại hợp lệ (9–11 chữ số).</div>`; errBox.style.display = 'flex'; return; }
        if (!username || username.length < 3 || !/^[a-z0-9._-]+$/i.test(username)) { errBox.innerHTML = `${NP.icon('alert', 'ico-sm')}<div>Tên đăng nhập tối thiểu 3 ký tự viết liền không dấu.</div>`; errBox.style.display = 'flex'; return; }
        if (!NP.checkSimplePin(pin).valid) { errBox.innerHTML = `${NP.icon('alert', 'ico-sm')}<div>Mật khẩu cần từ 6–12 ký tự (cho phép mọi ký tự, không để dấu cách ở đầu hoặc cuối).</div>`; errBox.style.display = 'flex'; pwInp.focus(); return; }
        if (pin !== pin2) { errBox.innerHTML = `${NP.icon('alert', 'ico-sm')}<div>Mật khẩu nhập lại lần 2 chưa trùng khớp. Vui lòng kiểm tra lại!</div>`; errBox.style.display = 'flex'; syncPwFeedback(); pw2Inp.focus(); return; }

        btn.disabled = true; btn.innerHTML = `<span class="spinner-sm"></span> Đang gửi...`;
        try {
          const res = await NP.rpc('rpc_register_teacher', {
            p_email: username, p_password: pin, p_full_name: fullName,
            p_school_name: schoolNorm, p_subject: subj, p_phone: phone
          });
          okBox.innerHTML = `${NP.icon('check', 'ico-sm')}<div>${NP.esc(res.message || 'Đăng ký thành công! Vui lòng chờ Admin phê duyệt.')}</div>`;
          okBox.style.display = 'flex'; document.getElementById('register-form').reset();
          scInp.value = NP.CONFIG.SCHOOL_NAME; subSel.value = 'Vật lí'; subOther.style.display = 'none';
          syncPwFeedback();
          NP.toast('Đã gửi đăng ký tài khoản!', 'success');
        } catch (err) {
          errBox.innerHTML = `${NP.icon('alert', 'ico-sm')}<div>${NP.esc(err.message)}</div>`; errBox.style.display = 'flex';
        } finally { btn.disabled = false; btn.innerHTML = `${NP.icon('userPlus', 'ico-sm')} Đăng ký tài khoản`; }
      };
    } else {
      const submitLogin = async (tidOverride = null) => {
        const btn = document.getElementById('login-submit-btn'), errBox = document.getElementById('login-error-box'), isStu = tab === 'student';
        errBox.style.display = 'none';
        if (navigator.onLine === false) {
          errBox.innerHTML = `${NP.icon('alert', 'ico-sm')}<div>Thiết bị chưa bật mạng (Wi-Fi/4G). Vui lòng bật kết nối mạng để đăng nhập lần đầu!</div>`;
          errBox.style.display = 'flex';
          return;
        }
        let rawId = document.getElementById('login-id').value.trim();
        if (isStu || /^[\d\s.\-+]+$/.test(rawId)) rawId = rawId.replace(/[\s.\-]+/g, '');
        const rawPw = document.getElementById('login-pw').value.trim();

        btn.disabled = true; btn.innerHTML = `<span class="spinner-sm"></span> Đang xác thực...`;
        let res = null;
        try {
          res = await NP.rpc('rpc_login', {
            p_identifier: rawId,
            p_password: rawPw,
            p_role: tab, p_teacher_id: tidOverride, p_exam_code: state.pendingExamCode || null
          });
        } catch (err) {
          errBox.innerHTML = `${NP.icon('alert', 'ico-sm')}<div>${NP.esc(err.message || 'Không thể đăng nhập, vui lòng thử lại.')}</div>`;
          errBox.style.display = 'flex'; btn.disabled = false;
          btn.innerHTML = `${NP.icon('arrowRight', 'ico-sm')} <span>${isStu ? 'Đăng nhập Học sinh' : 'Đăng nhập'}</span>`;
          return;
        }

        if (res?.need_pick_teacher && Array.isArray(res.teachers) && res.teachers.length) {
          // V6.7 Pro: Học sinh không cần chọn giáo viên lúc đăng nhập — tự vào thẳng Cổng Đa Môn!
          const preferred = res.teachers.find((t) => /vật\s*l[iíy]/i.test(String(t.subject || ''))) || res.teachers[0];
          if (preferred && preferred.teacher_id && !tidOverride) {
            state.studentTeachers = res.teachers;
            return submitLogin(preferred.teacher_id);
          }
          btn.disabled = false; btn.innerHTML = `${NP.icon('play', 'ico-sm')} <span>Đăng nhập</span>`;
          return openPickTeacherModal(res.teachers, (tid) => submitLogin(tid));
        }
        state.session = { token: res.token, role: res.role, user: res.user, server_now: res.server_now };
        state.isOfflineMode = false;
        NP.setSession(state.session);
        const bv = NP.Biometric.getVault(res?.role || bioRole);
        if (bv && bv.label === res.user.full_name && bv.role === res.role) {
          bv.token = res.token;
          safeSetLS(NP.CONFIG.BIO_STORAGE_KEY, JSON.stringify(bv));
          if (!bv.bioToken && res.role === 'teacher') {
            NP.rpc('rpc_biometric_register', { p_token: res.token, p_cred_id: bv.credId || '', p_device_label: 'Thiết bị cá nhân' }, 8000)
              .then((reg) => { if (reg?.bio_token) { bv.bioToken = reg.bio_token; safeSetLS(NP.CONFIG.BIO_STORAGE_KEY, JSON.stringify(bv)); } })
              .catch(() => {});
          }
        }
        NP.toast(`Xin chào ${res.user.full_name}!`, 'success');
        try {
          await enterPortal();
        } catch (err) {
          if (state.session.role === 'teacher') renderTeacherShell();
          else renderStudentShell();
        }
      };
      document.getElementById('login-form').onsubmit = (e) => { e.preventDefault(); submitLogin(null); };
      const bioBtn = document.getElementById('btn-bio-login');
      if (bioBtn) {
        bioBtn.onclick = async () => {
          const errBox = document.getElementById('login-error-box'); errBox.style.display = 'none';
          if (navigator.onLine === false) {
            errBox.innerHTML = `${NP.icon('alert', 'ico-sm')}<div>Thiết bị chưa bật mạng (Wi-Fi/4G). Vui lòng bật mạng để đăng nhập bằng Vân tay / Face ID!</div>`;
            errBox.style.display = 'flex';
            return;
          }
          try {
            const unlocked = await NP.Biometric.unlock(bioRole);
            const bioTok = (typeof unlocked === 'object' && unlocked) ? (unlocked.bioToken || '') : '';
            const legacyTok = (typeof unlocked === 'object' && unlocked) ? (unlocked.token || '') : String(unlocked || '');
            let res = null;
            let activeTok = '';
            if (bioTok) {
              res = await NP.rpc('rpc_biometric_login', { p_bio_token: bioTok }, 12000);
              activeTok = res.token;
            } else if (legacyTok) {
              res = await NP.rpc('rpc_get_session', { p_token: legacyTok }, 10000);
              activeTok = legacyTok;
            } else {
              throw new Error('Vui lòng đăng nhập bằng mật khẩu rồi kích hoạt lại Vân tay / Face ID (V5.7).');
            }
            state.session = { token: activeTok, role: res.role, user: res.user, server_now: res.server_now };
            state.isOfflineMode = false;
            NP.setSession(state.session);
            // Tự nâng cấp vault cũ sang mã 180 ngày nếu chưa có bioToken
            const bv = NP.Biometric.getVault(res?.role || bioRole);
            if (bv) {
              bv.token = activeTok;
              if (!bv.bioToken && res.role === 'teacher') {
                NP.rpc('rpc_biometric_register', { p_token: activeTok, p_cred_id: bv.credId || '', p_device_label: 'Thiết bị cá nhân' }, 8000)
                  .then((reg) => { if (reg?.bio_token) { bv.bioToken = reg.bio_token; safeSetLS(NP.CONFIG.BIO_STORAGE_KEY, JSON.stringify(bv)); } })
                  .catch(() => {});
              } else {
                safeSetLS(NP.CONFIG.BIO_STORAGE_KEY, JSON.stringify(bv));
              }
            }
            NP.toast(`Xin chào ${res.user.full_name}!`, 'success');
            await enterPortal();
          } catch (err) {
            const rawM = String(err?.message || '');
            const niceM = /hết hạn|invalid|not found|không hợp lệ/i.test(rawM)
              ? 'Phiên sinh trắc học cũ đã hết hạn. Hãy đăng nhập 1 lần bằng mật khẩu, rồi vào Cài đặt → Bật lại Vân tay / Face ID (bản V5.7 dùng bền 180 ngày kể cả sau khi bấm Thoát).'
              : (rawM || 'Không thể mở khóa sinh trắc học.');
            errBox.innerHTML = `${NP.icon('alert', 'ico-sm')}<div>${NP.esc(niceM)}</div>`;
            errBox.style.display = 'flex';
          }
        };
      }
    }
  }

  function openPickTeacherModal(teachers, onPick) {
    NP.openModal({
      title: 'Chọn lớp / giáo viên bộ môn', icon: 'users',
      bodyHtml: `<p style="font-size:13.5px; color:var(--text-sub); margin-bottom:12px;">Chọn giáo viên bộ môn em muốn vào thi:</p><div style="display:flex; flex-direction:column; gap:8px;">${teachers.map((t) => `<button type="button" class="mcq-opt" data-pick-tid="${t.teacher_id}" style="justify-content:space-between; align-items:center;"><div><strong>${NP.esc(t.subject)} — ${NP.esc(t.teacher_name)}</strong><div style="font-size:12px; color:var(--text-sub);">Lớp ${NP.esc(t.class_code)}</div></div>${NP.icon('arrowRight', 'ico-sm')}</button>`).join('')}</div>`
    });
    document.querySelectorAll('[data-pick-tid]').forEach((b) => { b.onclick = () => { const tid = b.dataset.pickTid; NP.closeModal(); onPick(tid); }; });
  }

  async function handleLogout() {
    try { if (state.session?.token) await NP.rpc('rpc_logout', { p_token: state.session.token }); } catch (e) {}
    if (NP.Modules?.studentHub?.clearCache) NP.Modules.studentHub.clearCache(); if (NP.Ecosystem?.clearCache) NP.Ecosystem.clearCache(); if (NP.TkbConduct?.clearCache) NP.TkbConduct.clearCache(); if (NP.ExamOps?.clearCache) NP.ExamOps.clearCache(); if (NP.ConductAnalytics?.clearCache) NP.ConductAnalytics.clearCache(); if (NP.HomeworkVnedu?.clearCache) NP.HomeworkVnedu.clearCache(); if (NP.AdoptionAnalytics?.clearCache) NP.AdoptionAnalytics.clearCache(); if (NP.SpotlightV75?.clearCache) NP.SpotlightV75.clearCache(); if (NP.CalendarTimeline?.clearCache) NP.CalendarTimeline.clearCache(); if (NP.TimetableSub?.clearCache) NP.TimetableSub.clearCache(); if (NP.StudentPillars?.clearCache) NP.StudentPillars.clearCache(); if (NP.DataSaas?.clearCache) NP.DataSaas.clearCache(); NP.setSession(null); state.session = null; state.studentPortalTab = 'home'; state.studentActiveSubject = ''; NP.toast('Đã đăng xuất an toàn.', 'info'); renderLogin();
  }
  NP.logout = handleLogout;

  // V7.0 Pro: Bộ đánh chặn hết phiên toàn cục (không để màn hình xác sống hay báo sai SQL)
  let _expHandling = false;
  NP._onSessionExpired = function (reasonMsg) {
    if (_expHandling || !state.session) return;
    _expHandling = true;
    const prevRole = state.session.role === 'student' ? 'student' : 'teacher';
    const bioAvail = NP.Biometric?.isSupported?.() && NP.Biometric?.isEnabled?.(prevRole);
    state.session = null;
    NP.setSession(null);
    if (NP.Modules?.studentHub?.clearCache) NP.Modules.studentHub.clearCache();
    if (NP.Ecosystem?.clearCache) NP.Ecosystem.clearCache();
    if (NP.TkbConduct?.clearCache) NP.TkbConduct.clearCache(); if (NP.ExamOps?.clearCache) NP.ExamOps.clearCache(); if (NP.ConductAnalytics?.clearCache) NP.ConductAnalytics.clearCache(); if (NP.HomeworkVnedu?.clearCache) NP.HomeworkVnedu.clearCache(); if (NP.AdoptionAnalytics?.clearCache) NP.AdoptionAnalytics.clearCache(); if (NP.SpotlightV75?.clearCache) NP.SpotlightV75.clearCache(); if (NP.CalendarTimeline?.clearCache) NP.CalendarTimeline.clearCache(); if (NP.TimetableSub?.clearCache) NP.TimetableSub.clearCache(); if (NP.StudentPillars?.clearCache) NP.StudentPillars.clearCache(); if (NP.DataSaas?.clearCache) NP.DataSaas.clearCache();
    try {
      NP.openModal({
        title: 'Phiên làm việc đã hết hạn',
        icon: 'lock',
        size: 'sm',
        bodyHtml: `
          <div class="info-banner warm" style="margin-bottom:10px; font-size:13px;">
            ${NP.icon('alert', 'ico-sm')}
            <div>${NP.esc(reasonMsg || 'Phiên đăng nhập đã hết hạn hoặc tài khoản vừa được đổi ở tab/thiết bị khác.')}</div>
          </div>
          <p style="font-size:12.5px; color:var(--text-sub); margin:0;">Bấm nút bên dưới để đăng nhập lại ngay (dữ liệu của bạn vẫn được lưu an toàn 100%).</p>`,
        footerHtml: `
          ${bioAvail ? `<button type="button" class="btn btn-soft btn-sm" id="btn-v70-re-bio">${NP.icon('fingerprint', 'ico-sm')} Mở khóa Vân tay/Face ID</button>` : ''}
          <button type="button" class="btn btn-primary btn-sm" id="btn-v70-re-login">${NP.icon('play', 'ico-sm')} Đăng nhập lại</button>`
      });
      const bLog = document.getElementById('btn-v70-re-login');
      if (bLog) bLog.onclick = () => { NP.closeModal(); state.loginTab = prevRole; _expHandling = false; renderLogin(); };
      const bBio = document.getElementById('btn-v70-re-bio');
      if (bBio) bBio.onclick = async () => {
        bBio.disabled = true; bBio.innerHTML = `<span class="spinner-sm"></span> Đang xác thực...`;
        try {
          const unlocked = await NP.Biometric.unlock(prevRole);
          const r = unlocked.bioToken
            ? await NP.rpc('rpc_biometric_login', { p_bio_token: unlocked.bioToken }, 12000)
            : await NP.rpc('rpc_get_session', { p_token: unlocked.token }, 10000);
          state.session = { token: r.token || unlocked.token, role: r.role, user: r.user, server_now: r.server_now };
          NP.setSession(state.session);
          NP.closeModal();
          _expHandling = false;
          NP.toast(`Chào mừng trở lại, ${r.user.full_name}!`, 'success');
          await enterPortal();
        } catch (e) {
          NP.closeModal();
          state.loginTab = prevRole;
          _expHandling = false;
          NP.toast(e.message || 'Vui lòng đăng nhập lại bằng mật khẩu.', 'warn');
          renderLogin();
        }
      };
    } catch (e) {
      state.loginTab = prevRole;
      _expHandling = false;
      renderLogin();
    }
    setTimeout(() => { _expHandling = false; }, 4000);
  };

  // V7.0 Pro: Nút Làm mới Thông minh theo ngữ cảnh cho Admin & Giáo viên (giữ nguyên vị trí tab!)
  NP.refreshCurrentTeacherView = async function () {
    if (state.session?.role !== 'teacher') return;
    if (navigator.onLine === false) {
      NP.toast('Thiết bị đang ngoại tuyến (Offline) — dùng dữ liệu cục bộ trên máy.', 'warn');
      return;
    }
    try {
      const tasks = [loadTeacherStudentsData().catch(() => {})];
      if (state.session.user?.teacher_role === 'super_admin') tasks.push(loadAdminPendingBadge().catch(() => {}));
      if (NP.Ecosystem?.loadBootstrap) tasks.push(NP.Ecosystem.loadBootstrap(true).catch(() => {})); if (NP.ExamOps?.loadHub) tasks.push(NP.ExamOps.loadHub(true).catch(() => {})); if (NP.TimetableSub?.loadFullTimetable) tasks.push(NP.TimetableSub.loadFullTimetable(true).catch(() => {}));
      await Promise.all(tasks);
      renderTeacherShell(true);
      NP.toast('Đã làm mới dữ liệu trang hiện tại!', 'success');
    } catch (err) {
      NP.toast(err.message || 'Không thể làm mới lúc này.', 'error');
    }
  };

  // ===================================================================
  // 2. MODAL ĐỔI MẬT KHẨU / MÃ PIN (GV: 6–9 KÝ TỰ | HS: 8–12 KÝ TỰ)
  // ===================================================================
  function openChangePasswordModal(forced = false) {
    const isStu = state.session.role === 'student';
    NP.openModal({
      title: forced ? 'Đổi mật khẩu bảo mật (Bắt buộc)' : (isStu ? 'Đổi mật khẩu tài khoản' : 'Đổi Mã PIN / Mật khẩu'), icon: 'key',
      bodyHtml: `
        <div class="info-banner teal">${NP.icon('shield', 'ico-sm')}<div>${isStu ? 'Mật khẩu mới dài <strong>8–12 ký tự</strong>, gồm chữ HOA, thường, số, ký tự đặc biệt và không dấu TV/cách.' : 'Mật khẩu giáo viên dài từ <strong>6–12 ký tự</strong> (cho phép mọi loại ký tự, không để dấu cách đầu/cuối).'}</div></div>
        <div id="cpw-err" class="info-banner danger" style="display:none;"></div>
        <div class="form-group"><label class="form-label">Mật khẩu / Mã PIN hiện tại</label><div class="input-with-icon"><input id="cpw-old" class="form-control has-right" type="password" placeholder="${isStu ? 'Mật khẩu cũ hoặc 8 số ngày sinh' : 'Mã PIN hiện tại'}" /><button type="button" class="input-eye-btn" data-eye-target="cpw-old">${NP.icon('eye', 'ico-sm')}</button></div></div>
        <div class="form-group"><label class="form-label">${isStu ? 'Mật khẩu mới (8–12 ký tự)' : 'Mật khẩu mới (6–12 ký tự)'}</label><div class="input-with-icon"><input id="cpw-new" class="form-control has-right" type="password" maxlength="12" placeholder="${isStu ? 'VD: VatLy@2026' : 'VD: 123456 hoặc an2026'}" /><button type="button" class="input-eye-btn" data-eye-target="cpw-new">${NP.icon('eye', 'ico-sm')}</button></div></div>
        ${isStu ? `<div class="pw-rules" id="cpw-rules">
          <div class="pw-rule" data-r="lengthOk">${NP.icon('check', 'ico-sm')} 8–12 ký tự</div>
          <div class="pw-rule" data-r="hasUpper">${NP.icon('check', 'ico-sm')} Chữ HOA</div>
          <div class="pw-rule" data-r="hasLower">${NP.icon('check', 'ico-sm')} Chữ thường</div>
          <div class="pw-rule" data-r="hasDigit">${NP.icon('check', 'ico-sm')} Chữ số</div>
          <div class="pw-rule" data-r="hasSpecial">${NP.icon('check', 'ico-sm')} Ký tự đặc biệt</div>
          <div class="pw-rule" data-r="noSpaceOrAccent">${NP.icon('check', 'ico-sm')} Không dấu TV</div>
        </div>` : ''}
        <div class="form-group"><label class="form-label">Nhập lại mã PIN / mật khẩu mới</label><div class="input-with-icon"><input id="cpw-confirm" class="form-control has-right" type="password" maxlength="${isStu ? 12 : 9}" /><button type="button" class="input-eye-btn" data-eye-target="cpw-confirm">${NP.icon('eye', 'ico-sm')}</button></div></div>`,
      footerHtml: `${forced ? '' : `<button class="btn btn-outline" onclick="window.NP.closeModal()">Hủy</button>`}<button class="btn btn-primary" id="cpw-save-btn">${NP.icon('check', 'ico-sm')} Lưu mật khẩu</button>`
    });
    if (forced) {
      const c = document.getElementById('np-modal-close'); if (c) c.style.display = 'none';
      const bd = document.getElementById('np-modal-backdrop'); if (bd) bd.onclick = null;
    }
    NP.bindPasswordEyes(document.getElementById('modal-root'));
    const newInp = document.getElementById('cpw-new');
    if (isStu) {
      newInp.addEventListener('input', () => {
        const chk = NP.checkStrongPassword(newInp.value);
        document.querySelectorAll('#cpw-rules .pw-rule').forEach((el) => {
          el.classList.remove('pass', 'fail-warn');
          if (!newInp.value) return;
          if (chk[el.dataset.r]) el.classList.add('pass');
          else if (el.dataset.r === 'noSpaceOrAccent') el.classList.add('fail-warn');
        });
      });
    }
    document.getElementById('cpw-save-btn').onclick = async () => {
      const errEl = document.getElementById('cpw-err'); errEl.style.display = 'none';
      const oldPw = document.getElementById('cpw-old').value, newPw = newInp.value, cfPw = document.getElementById('cpw-confirm').value;
      const validPw = isStu ? NP.checkStrongPassword(newPw).valid : NP.checkSimplePin(newPw).valid;
      if (!validPw) { errEl.innerHTML = `${NP.icon('alert', 'ico-sm')}<div>${isStu ? 'Mật khẩu mới chưa đạt đủ 6 tiêu chí.' : 'Mật khẩu cần từ 6–12 ký tự (không để dấu cách ở đầu/cuối).'}</div>`; errEl.style.display = 'flex'; return; }
      if (newPw !== cfPw) { errEl.innerHTML = `${NP.icon('alert', 'ico-sm')}<div>Xác nhận mật khẩu chưa khớp.</div>`; errEl.style.display = 'flex'; return; }
      try {
        await NP.rpc('rpc_change_password', { p_token: state.session.token, p_old_password: oldPw, p_new_password: newPw });
        NP.rpc('rpc_biometric_revoke', { p_token: state.session.token, p_revoke_all: true }).catch(() => {});
        NP.Biometric.disable(state.session.role);
        if (state.session.role === 'student') {
          state.session.user.is_default_password = false; state.session.user.must_change_password = false; NP.setSession(state.session);
        }
        NP.closeModal(); NP.toast('Đã đổi mật khẩu thành công!', 'success');
        if (state.session.role === 'student') renderStudentShell();
      } catch (err) { errEl.innerHTML = `${NP.icon('alert', 'ico-sm')}<div>${NP.esc(err.message)}</div>`; errEl.style.display = 'flex'; }
    };
  }
  NP.openChangePasswordModal = openChangePasswordModal;

  // ===================================================================
  // 3. CỔNG GIÁO VIÊN v4.0 (SIDEBAR KIỂU GEMINI + TOPBAR GỌN MOBILE)
  // ===================================================================
  async function loadTeacherStudentsData() {
    const res = await NP.rpc('rpc_teacher_list_classes_and_students', {
      p_token: state.session.token, p_class_id: null, p_include_archived: state.showArchived
    });
    state.classes = res.classes || [];
    state.students = res.students || [];
    prioritizeTeacherOwnDataV863();
    saveTeacherCache();
  }
  NP.reloadStudents = loadTeacherStudentsData;

  function mountTeacherTabContent() {
    const u = state.session.user;
    const isAdmin = u.teacher_role === 'super_admin';
    const sb = document.getElementById('teacher-sidebar');
    if (sb) {
      sb.classList.toggle('open', !!state.mobileSidebarOpen);
      sb.querySelectorAll('.nav-item[data-tab]').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.tab === state.teacherTab);
      });
    }
    const bd = document.getElementById('sidebar-backdrop');
    if (bd) bd.classList.toggle('show', !!state.mobileSidebarOpen);

    const main = document.getElementById('teacher-main');
    if (!main) return;
    NP.setGhostFooterActions('');
    main.classList.remove('v49-pane-fade');
    if (window.NP_V35?.scrollToTopInstant) window.NP_V35.scrollToTopInstant();
    else { try { window.scrollTo(0, 0); } catch (e) {} }
    try { window.dispatchEvent(new CustomEvent('np:tab-changed', { detail: { tab: state.teacherTab } })); } catch (e) {}

    if (state.teacherTab === 'home') renderTeacherHome(main);
    else if (state.teacherTab === 'students') renderStudentManager(main);
    else if (state.teacherTab === 'exams') NP.Modules.exams?.render ? NP.Modules.exams.render(main) : renderPending(main, 'fileText', 'Kho đề & Soạn đề', 'Chưa tải được module-exams.js.');
    else if (state.teacherTab === 'shuffler') NP.Modules.shuffler?.render ? NP.Modules.shuffler.render(main) : renderPending(main, 'shuffle', 'Đảo đề trực tuyến & Phiếu CV 1239', 'Chưa tải được module-shuffler.js.');
    else if (state.teacherTab === 'omr') NP.Modules.omr?.render ? NP.Modules.omr.render(main) : renderPending(main, 'camera', 'Chấm phiếu Camera OMR', 'Chưa tải được module-omr.js.');
    else if (state.teacherTab === 'essay') NP.Modules.essay?.render ? NP.Modules.essay.render(main) : renderPending(main, 'edit', 'Chấm Tự luận Ngữ văn (AI)', 'Chưa tải được module-essay.js.');
    else if (state.teacherTab === 'monitor') NP.Modules.monitor?.render ? NP.Modules.monitor.render(main) : renderPending(main, 'chart', 'Giám thị & Bảng điểm', 'Chưa tải được module-monitor.js.');
    else if (state.teacherTab === 'homework') NP.HomeworkVnedu?.renderTeacherHomeworkConsole ? NP.HomeworkVnedu.renderTeacherHomeworkConsole(main) : renderPending(main, 'upload', 'Bài tập HS (Drive)', 'Đang tải module-homework-vnedu.js...');
    else if (state.teacherTab === 'vnedu_grades') NP.HomeworkVnedu?.renderTeacherVneduGrades ? NP.HomeworkVnedu.renderTeacherVneduGrades(main) : renderPending(main, 'sheet', 'Điểm vnEdu & Thông tư 22', 'Đang tải module-homework-vnedu.js...');
    else if (state.teacherTab === 'feedback') NP.Ecosystem?.renderTeacherFeedbackInbox ? NP.Ecosystem.renderTeacherFeedbackInbox(main) : renderPending(main, 'bell', 'Phản hồi điểm HS', 'Đang tải module-pccm-ecosystem.js...');
    else if (state.teacherTab === 'schedule') NP.TkbConduct?.renderTeacherScheduleView ? NP.TkbConduct.renderTeacherScheduleView(main) : renderPending(main, 'calendar', 'Lịch giảng dạy', 'Đang tải module-timetable-conduct.js...');
    else if (state.teacherTab === 'school_timetable') { prioritizeTeacherOwnDataV863(); if (NP.TimetableSub?.renderSchoolTimetableHub) NP.TimetableSub.renderSchoolTimetableHub(main, true); else renderPending(main, 'shuffle', 'TKB Trường & Đổi tiết', 'Đang tải module-timetable-sub.js...'); }
    else if (state.teacherTab === 'work_calendar') NP.CalendarTimeline?.renderUserCalendarHub ? NP.CalendarTimeline.renderUserCalendarHub(main, true) : renderPending(main, 'clock', 'Lịch công tác', 'Đang tải module-calendar-timeline.js...');
    else if (state.teacherTab === 'timeline') NP.CalendarTimeline?.renderAuditTimelineView ? NP.CalendarTimeline.renderAuditTimelineView(main) : renderPending(main, 'fileText', 'Dòng thời gian', 'Đang tải module-calendar-timeline.js...');
    else if (state.teacherTab === 'teacher_info') NP.ExamOps?.renderTeacherInfoHub ? NP.ExamOps.renderTeacherInfoHub(main) : renderPending(main, 'user', 'Thông tin Giáo viên', 'Đang tải module-exam-ops.js...');
    else if (state.teacherTab === 'homeroom') NP.ConductAnalytics?.renderHomeroomDashboard ? NP.ConductAnalytics.renderHomeroomDashboard(main) : renderPending(main, 'award', 'Lớp Chủ nhiệm', 'Đang tải module-conduct-analytics.js...');
    else if (state.teacherTab === 'youth_contests') NP.StudentPillars?.renderTeacherContestsConsole ? NP.StudentPillars.renderTeacherContestsConsole(main) : renderPending(main, 'flag', 'Cuộc thi & Phong trào', 'Đang tải module-student-pillars.js...');
    else if (state.teacherTab === 'data_hub') NP.DataSaas?.renderDataExchangeHub ? NP.DataSaas.renderDataExchangeHub(main) : renderPending(main, 'download', 'Xuất / Nhập dữ liệu', 'Đang tải module-data-saas.js...');
    else if (state.teacherTab === 'partner_saas') NP.DataSaas?.renderPartnerSaasConsole ? NP.DataSaas.renderPartnerSaasConsole(main) : renderPending(main, 'share', 'Đa trường & Bản quyền', 'Đang tải module-data-saas.js...');
    else if (state.teacherTab === 'adoption') NP.AdoptionAnalytics?.render ? NP.AdoptionAnalytics.render(main, true) : renderPending(main, 'shield', 'Thống kê ĐN & MK', 'Đang tải module-adoption-analytics.js...');
    else if (state.teacherTab === 'admin' && isAdmin) {
      if (NP.Ecosystem?.renderAdminConsole) NP.Ecosystem.renderAdminConsole(main, renderAdminTeachersView);
      else renderAdminTeachersView(main);
    }
    else if (state.teacherTab === 'cleanup') renderCleanupView(main);
    else if (state.teacherTab === 'profile') renderProfileAndDriveView(main);

    if (window.NP_V35?.applyAll) window.NP_V35.applyAll();
    void main.offsetWidth;
    main.classList.add('v49-pane-fade');
  }

  function renderTeacherShell(forceFull = false) {
    const app = document.getElementById('app');
    const u = state.session.user;
    const isAdmin = u.teacher_role === 'super_admin';

    // Giữ nguyên khung Topbar + QuickStrip + Sidebar -> chỉ thay nội dung trong #teacher-main tại chỗ (0% nhảy trang!)
    installV53RosterModal();
    if (!forceFull && document.getElementById('teacher-main') && document.getElementById('teacher-sidebar')) {
      mountTeacherTabContent();
      return;
    }

    NP.setGhostFooterActions('');
    app.innerHTML = `
      <div class="app-layout">
        <header class="topbar no-print">
          <div class="topbar-left">
            <div class="topbar-logo">${NP.icon('logo')}</div>
            <div class="topbar-brand-text">
              <div class="topbar-title brand-wordmark">${NP.CONFIG.APP_NAME}</div>
              <div class="topbar-subtitle">${NP.esc(u.school_name || NP.CONFIG.SCHOOL_NAME)}</div>
            </div>
          </div>
          <div class="topbar-right">
            <div class="user-pill">
              <div class="user-avatar">${NP.initials(u.full_name)}</div>
              <div class="user-meta"><strong>${NP.esc(u.full_name)}</strong><span>${isAdmin ? 'Super Admin' : 'Giáo viên'}</span></div>
            </div>
            <button class="btn-icon hide-on-mobile" id="btn-top-profile" title="Tài khoản, Vân tay &amp; Google Drive">${NP.icon('settings', 'ico-sm')}</button>
            <button class="btn btn-outline btn-sm" id="btn-logout">${NP.icon('logout', 'ico-sm')} <span class="hide-on-mobile">Thoát</span></button>
          </div>
        </header>
        <div class="sidebar-backdrop ${state.mobileSidebarOpen ? 'show' : ''}" id="sidebar-backdrop"></div>
        <div class="workspace">
          <aside class="sidebar no-print ${state.sidebarCollapsed ? 'collapsed' : ''} ${state.mobileSidebarOpen ? 'open' : ''}" id="teacher-sidebar" data-focus-ws="${isAdmin ? (NP.SpotlightV75?.getFocusWorkspace?.() || 'admin') : 'all'}">
            ${isAdmin ? `
              <div class="v75-ws-box">
                <div class="v75-ws-lbl">KHÔNG GIAN LÀM VIỆC</div>
                <div class="v75-ws-pills">
                  <button type="button" class="v75-ws-pill ${(NP.SpotlightV75?.getFocusWorkspace?.() || 'admin') === 'teaching' ? 'active' : ''}" data-focus-set="teaching" title="Tập trung 100% giảng dạy Vật lí &amp; Công nghệ">
                    <svg class="v831-ws-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 2 9 2 12 0v-5"/></svg>
                    <span>Dạy học</span>
                  </button>
                  <button type="button" class="v75-ws-pill ${(NP.SpotlightV75?.getFocusWorkspace?.() || 'admin') === 'youth' ? 'active' : ''}" data-focus-set="youth" title="Tập trung Công tác Đoàn trường &amp; 25 Chi đoàn">
                    <svg class="v831-ws-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 22V4"/><path d="M4 4h11l-1.8 4.5L15 13H4"/></svg>
                    <span>Đoàn</span>
                  </button>
                  <button type="button" class="v75-ws-pill ${(NP.SpotlightV75?.getFocusWorkspace?.() || 'admin') === 'admin' ? 'active' : ''}" data-focus-set="admin" title="Toàn quyền Quản trị Hệ sinh thái (54 GV &amp; 1.045 HS)">
                    <svg class="v831-ws-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg>
                    <span>Quản trị</span>
                  </button>
                </div>
              </div>` : ''}

            <div class="nav-section-label">Giảng dạy &amp; Đánh giá</div>
            <button class="nav-item ${state.teacherTab === 'home' ? 'active' : ''}" data-tab="home" title="Trang chủ">${NP.icon('home')} <span class="nav-label">Trang chủ</span></button>
            <button class="nav-item ${state.teacherTab === 'omr' ? 'active' : ''}" data-tab="omr" title="Chấm phiếu Camera OMR Offline">${NP.icon('camera')} <span class="nav-label">Chấm phiếu Camera</span></button>
            <button class="nav-item ${state.teacherTab === 'exams' ? 'active' : ''}" data-tab="exams" title="Kiểm tra trực tuyến &amp; Soạn đề AI">${NP.icon('fileText')} <span class="nav-label">Kiểm tra trực tuyến</span></button>
            <button class="nav-item ${state.teacherTab === 'homework' ? 'active' : ''}" data-tab="homework" title="Bài tập AI 2D, Chấm bút đỏ &amp; Cộng trừ TX">${NP.icon('penTool')} <span class="nav-label">Bài tập AI &amp; Bút đỏ</span></button>
            <button class="nav-item ${state.teacherTab === 'shuffler' ? 'active' : ''}" data-tab="shuffler" title="Đảo đề siêu tốc &amp; Phiếu CV 1239">${NP.icon('shuffle')} <span class="nav-label">Đảo đề trực tuyến</span></button>
            <button class="nav-item ${state.teacherTab === 'essay' ? 'active' : ''}" data-tab="essay" title="Chấm Tự luận Ngữ văn AI (Chấm Mở)">${NP.icon('edit')} <span class="nav-label">Chấm Tự luận Ngữ văn</span></button>
            <button class="nav-item ${state.teacherTab === 'monitor' ? 'active' : ''}" data-tab="monitor" title="Giám thị phòng kiểm tra &amp; Bảng điểm">${NP.icon('chart')} <span class="nav-label">Giám thị &amp; Bảng điểm</span></button>

            <div class="nav-section-label">Lớp học, Điểm &amp; Lịch</div>
            <button class="nav-item ${state.teacherTab === 'school_timetable' ? 'active' : ''}" data-tab="school_timetable" title="TKB Toàn trường (25 lớp · 54 GV), Dạy thay Lấp tiết lủng &amp; Đơn nghỉ phép">${NP.icon('zap')} <span class="nav-label">TKB &amp; Dạy thay</span></button>
            <button class="nav-item ${state.teacherTab === 'students' ? 'active' : ''}" data-tab="students" title="Quản lý lớp dạy, Sổ điểm &amp; Góc nhìn GVCN">${NP.icon('users')} <span class="nav-label">Quản lý học sinh</span></button>
            <button class="nav-item ${state.teacherTab === 'vnedu_grades' ? 'active' : ''}" data-tab="vnedu_grades" title="Nạp Bảng điểm vnEdu &amp; Phân tích Thông tư 22">${NP.icon('sheet')} <span class="nav-label">Điểm vnEdu &amp; TT22</span></button>
            <button class="nav-item ${state.teacherTab === 'work_calendar' ? 'active' : ''}" data-tab="work_calendar" title="Lịch công tác Nhà trường (3 lớp) &amp; Lịch cá nhân">${NP.icon('clock')} <span class="nav-label">Lịch công tác</span></button>
            <button class="nav-item ${state.teacherTab === 'feedback' ? 'active' : ''}" data-tab="feedback" title="Hộp thư Phản hồi điểm từ Học sinh">${NP.icon('bell')} <span class="nav-label">Phản hồi điểm HS</span><span class="nav-badge alert" id="nav-stu-fb-badge" style="display:${(NP.Ecosystem?.state?.pendingFeedbackCount || 0) > 0 ? 'inline-flex' : 'none'};">${NP.Ecosystem?.state?.pendingFeedbackCount || 0}</span></button>

            <div class="nav-section-label">Chủ nhiệm &amp; Đoàn trường</div>
            <button class="nav-item ${state.teacherTab === 'homeroom' ? 'active' : ''}" data-tab="homeroom" title="Lớp Chủ nhiệm: Đồ thị Thi đua SVG, Ban Cán Sự &amp; Tuyên dương">${NP.icon('award')} <span class="nav-label">Lớp chủ nhiệm</span></button>
            <button class="nav-item ${state.teacherTab === 'youth_contests' ? 'active' : ''}" data-tab="youth_contests" title="Trung tâm Cuộc thi Trực tuyến TW Đoàn &amp; 25 Chi đoàn">${NP.icon('flag')} <span class="nav-label">Cuộc thi &amp; Phong trào</span></button>

            ${(() => {
              const moreTabs = ['admin', 'teacher_info', 'schedule', 'adoption', 'data_hub', 'partner_saas', 'timeline', 'cleanup', 'profile'];
              const moreOpen = !!state.sbMoreOpen || moreTabs.includes(state.teacherTab);
              return `
                <button type="button" class="v84-sb-more-btn ${moreOpen ? 'is-open' : ''}" id="v84-sb-more-btn" aria-expanded="${moreOpen ? 'true' : 'false'}">
                  <span class="v84-sb-more-txt">Tiện ích &amp; Hệ thống ${state.pendingTeacherCount && isAdmin ? `(${state.pendingTeacherCount})` : ''}</span>
                  <span class="v84-sb-more-arr">${moreOpen ? '▴' : '▾'}</span>
                </button>
                <div class="v84-sb-more-list" id="v84-sb-more-list" style="display:${moreOpen ? 'flex' : 'none'};">
                  ${isAdmin ? `<button class="nav-item ${state.teacherTab === 'admin' ? 'active' : ''}" data-tab="admin" title="Trung tâm Quản trị (GV · PCCM · Mã môn · Cấu hình)">${NP.icon('crown')} <span class="nav-label">Trung tâm Quản trị</span><span class="nav-badge alert" id="nav-pending-gv-badge" style="display:${state.pendingTeacherCount > 0 ? 'inline-flex' : 'none'};">${state.pendingTeacherCount}</span></button>` : ''}
                  <button class="nav-item ${state.teacherTab === 'teacher_info' ? 'active' : ''}" data-tab="teacher_info" title="Hồ sơ GV, Đầu mã Bộ GD, Lịch coi kiểm tra &amp; Sơ đồ">${NP.icon('user')} <span class="nav-label">Thông tin GV</span></button>
                  <button class="nav-item ${state.teacherTab === 'schedule' ? 'active' : ''}" data-tab="schedule" title="Lịch giảng dạy cá nhân">${NP.icon('calendar')} <span class="nav-label">Lịch dạy cá nhân</span></button>
                  <button class="nav-item ${state.teacherTab === 'adoption' ? 'active' : ''}" data-tab="adoption" title="Thống kê tiến độ Đăng nhập &amp; Đổi mật khẩu">${NP.icon('shield')} <span class="nav-label">Thống kê ĐN &amp; MK</span></button>
                  <button class="nav-item ${state.teacherTab === 'data_hub' ? 'active' : ''}" data-tab="data_hub" title="Xuất / Nhập Dữ liệu Toàn diện">${NP.icon('download')} <span class="nav-label">Xuất / Nhập dữ liệu</span></button>
                  ${isAdmin ? `<button class="nav-item ${state.teacherTab === 'partner_saas' ? 'active' : ''}" data-tab="partner_saas" title="Đa trường White-Label, License Key &amp; Demo">${NP.icon('share')} <span class="nav-label">Đa trường &amp; Bản quyền</span></button>` : ''}
                  <button class="nav-item ${state.teacherTab === 'timeline' ? 'active' : ''}" data-tab="timeline" title="Dòng thời gian &amp; Lịch sử cập nhật">${NP.icon('fileText')} <span class="nav-label">Dòng thời gian</span></button>
                  <button class="nav-item ${state.teacherTab === 'cleanup' ? 'active' : ''}" data-tab="cleanup" title="Dọn sạch dữ liệu &amp; Bộ nhớ tạm">${NP.icon('cleanup')} <span class="nav-label">Dọn sạch dữ liệu</span></button>
                  <button class="nav-item ${state.teacherTab === 'profile' ? 'active' : ''}" data-tab="profile" title="Tài khoản, Nhiều môn dạy, Vân tay &amp; Google Drive">${NP.icon('settings')} <span class="nav-label">Tài khoản &amp; Drive</span></button>
                </div>`;
            })()}
          </aside>
          <main class="main-content" id="teacher-main"></main>
        </div>
      </div>`;

    document.getElementById('btn-logout').onclick = handleLogout;
    document.querySelectorAll('[data-focus-set]').forEach((b) => {
      b.onclick = () => { if (NP.SpotlightV75?.setFocusWorkspace) NP.SpotlightV75.setFocusWorkspace(b.dataset.focusSet); };
    });
    const tp = document.getElementById('btn-top-profile');
    if (tp) tp.onclick = () => { state.teacherTab = 'profile'; renderTeacherShell(); };

    const toggleTeacherSidebar = () => {
      const sb = document.getElementById('teacher-sidebar');
      const bd = document.getElementById('sidebar-backdrop');
      if (!sb) return;
      if (window.innerWidth <= 860) {
        state.mobileSidebarOpen = !state.mobileSidebarOpen;
        sb.classList.toggle('open', state.mobileSidebarOpen);
        if (bd) bd.classList.toggle('show', state.mobileSidebarOpen);
      } else {
        state.sidebarCollapsed = !state.sidebarCollapsed;
        safeSetLS(NP.CONFIG.SIDEBAR_PREF_KEY, state.sidebarCollapsed ? '1' : '0');
        sb.classList.toggle('collapsed', state.sidebarCollapsed);
        document.body.classList.toggle('v35-sb-collapsed', state.sidebarCollapsed);
      }
    };
    NP.toggleTeacherSidebar = toggleTeacherSidebar;
    NP.toggleActiveSidebar = toggleTeacherSidebar;
    const oldSbBtn = document.getElementById('btn-toggle-sidebar');
    if (oldSbBtn) oldSbBtn.onclick = toggleTeacherSidebar;
    document.getElementById('sidebar-backdrop').onclick = () => {
      state.mobileSidebarOpen = false;
      document.getElementById('teacher-sidebar').classList.remove('open');
      document.getElementById('sidebar-backdrop').classList.remove('show');
    };
    document.querySelectorAll('#teacher-sidebar .nav-item[data-tab]').forEach((btn) => {
      btn.onclick = () => { state.teacherTab = btn.dataset.tab; state.mobileSidebarOpen = false; renderTeacherShell(); };
    });
    const sbMoreBtn = document.getElementById('v84-sb-more-btn');
    if (sbMoreBtn) {
      sbMoreBtn.onclick = () => {
        state.sbMoreOpen = !state.sbMoreOpen;
        const list = document.getElementById('v84-sb-more-list');
        if (list) list.style.display = state.sbMoreOpen ? 'flex' : 'none';
        sbMoreBtn.classList.toggle('is-open', state.sbMoreOpen);
        sbMoreBtn.setAttribute('aria-expanded', state.sbMoreOpen ? 'true' : 'false');
        const arr = sbMoreBtn.querySelector('.v84-sb-more-arr');
        if (arr) arr.textContent = state.sbMoreOpen ? '▴' : '▾';
      };
    }

    mountTeacherTabContent();
  }
  NP.renderTeacherShell = renderTeacherShell;

  function renderPending(el, ico, title, desc) {
    el.innerHTML = `<div class="card"><div class="empty-state"><div class="empty-ico">${NP.icon(ico, 'ico-lg')}</div><h3>${NP.esc(title)}</h3><p>${NP.esc(desc)}</p></div></div>`;
  }

  // ===================================================================
  // 4. QUẢN LÝ LỚP & HỌC SINH (VNEDU + SBD 8 SỐ + DANH BẠ TRƯỜNG LAI)
  // ===================================================================
  function getStudentSbd(s) {
    if (s.exam_sbd && String(s.exam_sbd).trim()) return String(s.exam_sbd).trim();
    if (NP.Roster && NP.Roster.state?.byVneduFull) {
      const ref = NP.Roster.state.byVneduFull.get(String(s.vnedu_code || '').replace(/\D/g, ''));
      if (ref && ref.exam_sbd) return ref.exam_sbd;
    }
    return '';
  }

  function saveHiddenClassIds() {
    try { localStorage.setItem('np_hidden_class_ids_v47', JSON.stringify(state.hiddenClassIds || [])); } catch (e) {}
  }

  function getClassGrade(code) {
    const m = String(code || '').match(/^(10|11|12)/);
    return m ? m[1] : 'other';
  }

  function getVisibleClasses() {
    const hid = new Set(state.hiddenClassIds || []);
    return (state.classes || []).filter((c) => !hid.has(c.id));
  }

  function getFilteredStudents() {
    const qRaw = state.searchQuery.trim();
    const q = NP.removeAccents(qRaw);
    const qCompact = q.replace(/\s+/g, '');
    const hid = new Set(state.hiddenClassIds || []);

    // Nếu người dùng gõ/nói đúng tên 1 lớp (VD: "12B1", "lớp 10A1") -> hiển thị đủ cả lớp đó
    const clsMatch = qRaw ? (state.classes || []).find((c) => {
      const cc = NP.removeAccents(c.code).replace(/\s+/g, '');
      return qCompact === cc || qCompact === ('lop' + cc);
    }) : null;

    return state.students.filter((s) => {
      if (clsMatch) return s.class_id === clsMatch.id;
      if (state.selectedClassId !== 'all') {
        if (s.class_id !== state.selectedClassId) return false;
      } else if (!q) {
        if (hid.has(s.class_id)) return false;
        if (state.selectedGrade !== 'all' && getClassGrade(s.class_code) !== state.selectedGrade) return false;
      }
      if (q) {
        const sbd = getStudentSbd(s);
        const hay = NP.removeAccents(`${s.full_name} ${s.vnedu_code} ${sbd} ${s.class_code} lop ${s.class_code} ${s.dob_text}`);
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function renderStudentTableRows() {
    const tbody = document.getElementById('stu-table-body');
    const lbl = document.getElementById('stu-count-label');
    if (!tbody) return;
    const filtered = getFilteredStudents();
    const isSearching = state.searchQuery.trim().length > 0;
    const isSpecificClass = state.selectedClassId !== 'all';
    const stuPins = getPinVault(STU_PIN_VAULT_KEY);

    if (lbl) lbl.innerHTML = `Hiển thị <strong>${filtered.length}</strong> học sinh`;

    if (!filtered.length) {
      tbody.innerHTML = `<tr><td colspan="9" style="text-align:center; padding:26px; color:var(--text-muted);">Không có học sinh phù hợp. Chọn lớp khác, bấm <strong>Danh bạ trường</strong> hoặc kiểm tra từ khóa tìm kiếm.</td></tr>`;
      return;
    }

    if (!isSpecificClass && !isSearching && !state.showAllStudents && filtered.length > 60) {
      const visCls = getVisibleClasses().filter((c) => state.selectedGrade === 'all' || getClassGrade(c.code) === state.selectedGrade);
      tbody.innerHTML = `<tr><td colspan="9" style="padding:20px 14px; text-align:center; background:var(--bg-main);">
        <div style="font-size:13.5px; font-weight:800; color:var(--text-main); margin-bottom:6px;">
          Đang có ${filtered.length} học sinh (${visCls.length} lớp) — Chọn 1 lớp hoặc gõ/nói vào ô tìm nhanh để xem ngay
        </div>
        <div style="font-size:12.2px; color:var(--text-sub); margin-bottom:12px;">
          Mẹo: Gõ/nói <strong>tên lớp</strong> (VD: <code>12B1</code>) để xem đủ cả lớp, hoặc gõ/nói <strong>tên / SBD / 4 số cuối vnEdu</strong> để tìm ngay học sinh kèm lớp.
        </div>
        <button type="button" class="btn btn-soft btn-sm" id="btn-stu-expand-all">Xem toàn bộ ${filtered.length} học sinh</button>
      </td></tr>`;
      const exB = document.getElementById('btn-stu-expand-all');
      if (exB) exB.onclick = () => { state.showAllStudents = true; renderStudentTableRows(); };
      return;
    }

    tbody.innerHTML = filtered.map((s) => {
      const tmpLock = s.locked_until && new Date(s.locked_until) > new Date();
      const sbd = getStudentSbd(s);
      const dobPin = formatDobPin(s.dob_text);
      const customPin = stuPins[s.id] || '';
      const pinCell = s.is_default_password
        ? `<span class="v49-pin-pill" title="PIN mặc định theo ngày sinh">${NP.esc(dobPin || '—')}</span>`
        : customPin
          ? `<span class="v49-pin-pill is-custom" title="PIN giáo viên đã đặt">${NP.esc(customPin)}</span>`
          : `<span class="v49-pin-pill is-private" title="Học sinh đã đổi mật khẩu riêng">MK riêng</span>`;

      const stDot = s.is_archived
        ? statusDotHtml('gray', 'Đã lưu trữ / Không hoạt động')
        : s.is_locked
          ? statusDotHtml('red', 'Tài khoản đã khóa')
          : tmpLock
            ? statusDotHtml('amber', 'Tạm khóa 5 phút')
            : statusDotHtml('green', 'Đang hoạt động');

      return `<tr class="${s.is_locked || s.is_archived ? 'row-locked' : ''}">
        <td><strong>${s.order_index}</strong></td>
        <td><span class="code-mono">${NP.esc(s.vnedu_code)}</span></td>
        <td>${sbd ? `<span class="badge badge-teal code-mono">${NP.esc(sbd)}</span>` : `<span style="color:var(--text-muted); font-size:12px;">—</span>`}</td>
        <td><strong>${NP.esc(s.last_name)} ${NP.esc(s.first_name)}</strong>${s.is_archived ? ' <span class="badge badge-gray">Lưu trữ</span>' : ''}${s.student_note && /nghỉ/i.test(s.student_note) ? ' <span class="badge badge-danger">Nghỉ học</span>' : ''}</td>
        <td><span class="badge badge-teal">${NP.esc(s.class_code)}</span></td>
        <td>${NP.esc(s.dob_text)}</td>
        <td>${pinCell}</td>
        <td style="text-align:center;">${stDot}</td>
        <td style="text-align:right;"><div class="v49-act-row">
          <button class="v49-ico-btn is-blue" data-act="edit" data-sid="${s.id}" title="Sửa thông tin &amp; SBD">${NP.icon('edit', 'ico-sm')}</button>
          <button class="v49-ico-btn is-amber" data-act="reset_dob" data-sid="${s.id}" title="Reset PIN về ngày sinh (${NP.esc(dobPin)})">${NP.icon('refresh', 'ico-sm')}</button>
          <button class="v49-ico-btn is-teal" data-act="set_pin" data-sid="${s.id}" title="Đặt PIN mới">${NP.icon('key', 'ico-sm')}</button>
          <button class="v49-ico-btn ${s.is_locked ? 'is-green' : 'is-amber'}" data-act="${s.is_locked ? 'unlock' : 'lock'}" data-sid="${s.id}" title="${s.is_locked ? 'Mở khóa tài khoản' : 'Khóa tài khoản'}">${NP.icon(s.is_locked ? 'unlock' : 'lock', 'ico-sm')}</button>
          ${s.is_archived ? `<button class="v49-ico-btn is-green" data-act="restore" data-sid="${s.id}" title="Khôi phục">${NP.icon('check', 'ico-sm')}</button>` : `<button class="v49-ico-btn is-red" data-act="delete" data-sid="${s.id}" title="Xóa học sinh">${NP.icon('trash', 'ico-sm')}</button>`}
        </div></td>
      </tr>`;
    }).join('');
    tbody.querySelectorAll('[data-act]').forEach((b) => {
      b.onclick = () => { const stu = state.students.find((x) => x.id === b.dataset.sid); if (stu) handleStudentRowAction(stu, b.dataset.act); };
    });
  }

  function renderGradeZoneInPlace() {
    const zone = document.getElementById('v47-grade-zone');
    if (!zone) return;
    const hidSet = new Set(state.hiddenClassIds || []);
    const visClasses = state.classes.filter((c) => !hidSet.has(c.id));
    const hidClasses = state.classes.filter((c) => hidSet.has(c.id));
    const countGrade = (g) => visClasses.filter((c) => g === 'all' || getClassGrade(c.code) === g).length;
    const trayClasses = visClasses.filter((c) => state.selectedGrade === 'all' || getClassGrade(c.code) === state.selectedGrade);

    zone.innerHTML = `
      <div class="v47-grade-bar">
        ${[
          { g: 'all', lb: 'Tất cả' },
          { g: '10', lb: 'Khối 10' },
          { g: '11', lb: 'Khối 11' },
          { g: '12', lb: 'Khối 12' }
        ].map((it) => {
          const isAct = state.selectedGrade === it.g && (state.gradeTrayOpen || (it.g === 'all' && state.selectedClassId === 'all'));
          const arrow = state.gradeTrayOpen && state.selectedGrade === it.g ? '▴' : '▾';
          return `<button type="button" class="v47-grade-btn ${isAct ? 'active' : ''}" data-grade-tab="${it.g}">
            <span>${it.lb}</span><span class="v47-gb-cnt">${countGrade(it.g)}</span><span class="v47-gb-arr">${arrow}</span>
          </button>`;
        }).join('')}
      </div>
      <div class="v49-tray-shell ${state.gradeTrayOpen ? 'is-open' : ''}">
        <div class="v49-tray-inner">
          <div class="v47-class-tray">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:8px; flex-wrap:wrap;">
              <span style="font-size:12px; font-weight:700; color:var(--text-sub);">
                Chạm lớp để xem • Bấm <strong>×</strong> góc trên phải để ẩn lớp không dạy
              </span>
              <div style="display:flex; gap:6px; align-items:center;">
                ${hidClasses.length ? `<button type="button" class="btn btn-soft btn-sm" id="btn-toggle-hid-cls" style="padding:3px 9px; font-size:11.5px;">${state.showHiddenClasses ? 'Ẩn lớp đã tắt' : `+ Hiện lại ${hidClasses.length} lớp ẩn`}</button>` : ''}
                <button type="button" class="btn btn-outline btn-sm" id="btn-close-grade-tray" style="padding:3px 9px; font-size:11.5px;">Thu gọn ▴</button>
              </div>
            </div>
            <div class="v47-cls-grid">
              <button type="button" class="v47-cls-chip ${state.selectedClassId === 'all' ? 'active' : ''}" data-pick-cid="all">
                <span>Tất cả</span><span class="v49-cls-cnt">${trayClasses.length} lớp</span>
              </button>
              ${trayClasses.map((c) => `
                <div class="v47-cls-chip ${state.selectedClassId === c.id ? 'active' : ''}" data-pick-cid="${c.id}">
                  <span>Lớp ${NP.esc(c.code)}</span>
                  <span class="v49-cls-cnt">${c.active_count}</span>
                  <button type="button" class="v47-cls-x" data-hide-cid="${c.id}" title="Ẩn lớp ${NP.esc(c.code)}">×</button>
                </div>`).join('')}
            </div>
            ${state.showHiddenClasses && hidClasses.length ? `
              <div style="margin-top:9px; padding-top:8px; border-top:1px dashed var(--border-strong);">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
                  <span style="font-size:11.8px; font-weight:700; color:var(--text-muted);">Các lớp đang ẩn (chạm để mở lại):</span>
                  <button type="button" class="btn btn-outline btn-sm" id="btn-restore-all-cls" style="padding:2px 8px; font-size:11px;">Mở lại tất cả</button>
                </div>
                <div class="v47-cls-grid">
                  ${hidClasses.map((c) => `<button type="button" class="v47-cls-chip is-hidden" data-unhide-cid="${c.id}"><span>+ Lớp ${NP.esc(c.code)}</span><span class="v49-cls-cnt">${c.active_count}</span></button>`).join('')}
                </div>
              </div>` : ''}
          </div>
        </div>
      </div>`;

    const qSel = document.getElementById('stu-quick-class');
    if (qSel) {
      qSel.innerHTML = `<option value="all" ${state.selectedClassId === 'all' ? 'selected' : ''}>-- Chọn lớp (${visClasses.length}) --</option>` +
        visClasses.map((c) => `<option value="${c.id}" ${state.selectedClassId === c.id ? 'selected' : ''}>Lớp ${NP.esc(c.code)} (${c.active_count} HS)</option>`).join('');
    }
    const subEl = document.getElementById('stu-page-sub');
    if (subEl) {
      const curC = state.classes.find((c) => c.id === state.selectedClassId);
      const rosterSum = NP.Roster ? NP.Roster.getSummary() : null;
      subEl.innerHTML = curC
        ? `Lớp <strong>${NP.esc(curC.code)}</strong> • GVCN: ${NP.esc(curC.homeroom_teacher || '—')}`
        : `${visClasses.length}/${state.classes.length} lớp đang hiện${rosterSum && rosterSum.total_students ? ` • Offline: <strong>${rosterSum.total_students} HS</strong> (${rosterSum.with_sbd_count} SBD)` : ''}`;
    }

    zone.querySelectorAll('[data-grade-tab]').forEach((b) => {
      b.onclick = () => {
        const g = b.dataset.gradeTab;
        if (state.selectedGrade === g && state.gradeTrayOpen) {
          state.gradeTrayOpen = false;
        } else {
          state.selectedGrade = g;
          state.gradeTrayOpen = true;
          if (g !== 'all' && state.selectedClassId !== 'all') {
            const curC = state.classes.find((x) => x.id === state.selectedClassId);
            if (curC && getClassGrade(curC.code) !== g) state.selectedClassId = 'all';
          }
        }
        state.showAllStudents = false;
        renderGradeZoneInPlace();
        renderStudentTableRows();
      };
    });

    const closeTray = zone.querySelector('#btn-close-grade-tray');
    if (closeTray) closeTray.onclick = () => { state.gradeTrayOpen = false; renderGradeZoneInPlace(); };

    const togHid = zone.querySelector('#btn-toggle-hid-cls');
    if (togHid) togHid.onclick = () => { state.showHiddenClasses = !state.showHiddenClasses; renderGradeZoneInPlace(); };

    const restAll = zone.querySelector('#btn-restore-all-cls');
    if (restAll) restAll.onclick = () => { state.hiddenClassIds = []; saveHiddenClassIds(); state.showHiddenClasses = false; renderGradeZoneInPlace(); renderStudentTableRows(); };

    zone.querySelectorAll('[data-hide-cid]').forEach((xBtn) => {
      xBtn.onclick = (e) => {
        e.stopPropagation();
        const cid = xBtn.dataset.hideCid;
        const clsObj = (state.classes || []).find((x) => x.id === cid);
        const clsCode = clsObj ? clsObj.code : '';
        NP.openModal({
          title: `Quản lý lớp ${clsCode}`,
          icon: 'users',
          size: 'sm',
          bodyHtml: `
            <div style="font-size:13px; color:var(--text-sub); margin-bottom:12px; line-height:1.5;">
              Thầy/cô muốn xử lý <strong>Lớp ${NP.esc(clsCode)}</strong> (${clsObj ? clsObj.active_count : 0} HS) như thế nào?
            </div>
            <div style="display:flex; flex-direction:column; gap:8px;">
              <button type="button" class="btn btn-soft btn-block" id="btn-cls-act-hide" style="justify-content:flex-start;">
                ${NP.icon('eyeOff', 'ico-sm')} <span><strong>Ẩn tạm trên máy này</strong> (Vẫn giữ dữ liệu, mở lại 1 chạm)</span>
              </button>
              <button type="button" class="btn btn-danger-soft btn-block" id="btn-cls-act-remove" style="justify-content:flex-start;">
                ${NP.icon('trash', 'ico-sm')} <span><strong>Ngừng đồng bộ &amp; Xóa khỏi tài khoản</strong> (Chọn lại được trong Danh bạ trường)</span>
              </button>
            </div>`,
          footerHtml: `<button type="button" class="btn btn-outline btn-sm" onclick="window.NP.closeModal()">Hủy</button>`
        });
        document.getElementById('btn-cls-act-hide').onclick = () => {
          NP.closeModal();
          if (!state.hiddenClassIds.includes(cid)) state.hiddenClassIds.push(cid);
          if (state.selectedClassId === cid) state.selectedClassId = 'all';
          saveHiddenClassIds();
          renderGradeZoneInPlace();
          renderStudentTableRows();
          NP.toast(`Đã ẩn tạm lớp ${clsCode} trên thiết bị này.`, 'info');
        };
        document.getElementById('btn-cls-act-remove').onclick = async () => {
          if (!confirm(`Ngừng đồng bộ và xóa hẳn Lớp ${clsCode} khỏi danh sách lớp dạy của thầy/cô?\n(Danh bạ gốc toàn trường vẫn giữ nguyên, sau này cần có thể chọn lấy lại).`)) return;
          const btn = document.getElementById('btn-cls-act-remove');
          btn.disabled = true;
          btn.innerHTML = `<span class="spinner-sm"></span> Đang gỡ lớp ${NP.esc(clsCode)}...`;
          try {
            const res = await NP.rpc('rpc_teacher_remove_class', {
              p_token: state.session.token,
              p_class_id: cid,
              p_class_code: clsCode
            }, 12000);
            state.hiddenClassIds = (state.hiddenClassIds || []).filter((x) => x !== cid);
            if (state.selectedClassId === cid) state.selectedClassId = 'all';
            saveHiddenClassIds();
            NP.closeModal();
            NP.toast(res.message || `Đã gỡ lớp ${clsCode} khỏi tài khoản!`, 'success');
            await loadTeacherStudentsData();
            renderStudentManager(document.getElementById('teacher-main'));
          } catch (err) {
            NP.toast(err.message || 'Chưa cài hàm gỡ lớp trên Supabase — hãy chạy tệp SQL V5.3 trước nhé!', 'error');
            btn.disabled = false;
            btn.innerHTML = `${NP.icon('trash', 'ico-sm')} Ngừng đồng bộ &amp; Xóa khỏi tài khoản`;
          }
        };
      };
    });

    zone.querySelectorAll('[data-unhide-cid]').forEach((uBtn) => {
      uBtn.onclick = () => {
        const cid = uBtn.dataset.unhideCid;
        state.hiddenClassIds = (state.hiddenClassIds || []).filter((x) => x !== cid);
        saveHiddenClassIds();
        renderGradeZoneInPlace();
        renderStudentTableRows();
      };
    });

    zone.querySelectorAll('[data-pick-cid]').forEach((pEl) => {
      pEl.onclick = (e) => {
        if (e.target.closest('[data-hide-cid]')) return;
        state.selectedClassId = pEl.dataset.pickCid;
        state.showAllStudents = false;
        if (state.selectedClassId !== 'all') state.gradeTrayOpen = false;
        renderGradeZoneInPlace();
        renderStudentTableRows();
      };
    });
  }

  // ===================================================================
  // V5.3 PRO: TRANG CHỦ DẠNG LƯỚI PHÂN TẦNG + HƯỚNG DẪN 4 KHUNG
  // ===================================================================
  const V84_TEACHER_GUIDE_ITEMS = [
    {
      cls: 'g-amber', ico: 'search',
      title: '1. Đồng bộ lớp dạy · Tìm kiếm & Hồ sơ 360°',
      steps: [
        'Bấm thanh <strong>Đồng bộ lớp dạy</strong> đầu trang → tích chọn đúng lớp phụ trách để lưu đệm chấm <strong>Offline 100%</strong>.',
        'Bấm biểu tượng <strong>Kính lúp (Ctrl+K)</strong> ở thanh tiêu đề, gõ tên GV/HS/Lớp/Môn → nhấp thẳng vào dòng kết quả để mở <strong>Hồ sơ Chi tiết 360°</strong> (xem điểm, TKB, Chuyển lớp).'
      ]
    },
    {
      cls: 'g-teal', ico: 'camera',
      title: '2. Quét phiếu OMR Camera & Excel STT vnEdu',
      steps: [
        'Vào <strong>Quét phiếu OMR Camera</strong> → tạo <strong>Kỳ chấm</strong> (thang điểm GDPT 2018) → nạp Đáp án.',
        'Chạm nút <strong>Camera tròn chính giữa</strong> ở thanh đáy để quét liên tục cả khi mất mạng; vào <strong>Xuất KQ</strong> để xuất Excel đúng <strong>100% STT vnEdu</strong> hoặc PDF gộp gửi Zalo.'
      ]
    },
    {
      cls: 'g-blue', ico: 'sparkles',
      title: '3. Kiểm tra Trực tuyến & Soạn đề AI đa tầng',
      steps: [
        'Vào <strong>Kiểm tra Trực tuyến → Tạo đề mới</strong>: kéo thả <strong>mọi tệp đề</strong> (Word, PDF, Excel, Ảnh scan) hoặc dùng <strong>AI Soạn Đề 4 Phần + Hình 2D SVG</strong>.',
        'Chọn <strong>Mức suy luận AI (Thấp · Trung bình · Cao)</strong> và tích <strong>AI tự giải đáp án &amp; lời giải chi tiết</strong> (tự chia lô chống timeout với đề khó). Xuất bản để phát Link/QR phòng kiểm tra.'
      ]
    },
    {
      cls: 'g-rose', ico: 'penTool',
      title: '4. Bài tập AI 2D · Chấm Bút đỏ & Cộng/Trừ TX',
      steps: [
        'Vào <strong>Giao Bài tập AI &amp; Bút đỏ</strong>: soạn đề bằng <strong>Rich Formula Editor</strong> (ký tự Hy Lạp α, ω, Ω, Δ), đính kèm tệp Drive hoặc bấm <strong>AI Tạo Đề 2D</strong> (đáp án ẩn tự động).',
        'Theo dõi <strong>Thanh tiến độ 4 màu</strong> (Sớm/Đúng/Trễ/Chưa), bấm <strong>Chấm AI Hàng loạt</strong> vẽ bút đỏ trực tiếp lên ảnh, thiết lập <strong>Quy tắc Cộng/Trừ TX</strong> và xuất báo cáo kèm <strong>Ghi chú Tâm lý Trường học Hạnh phúc</strong>.'
      ]
    },
    {
      cls: 'g-emerald', ico: 'zap',
      title: '5. TKB Trường · Dạy thay Lấp tiết lủng & Đơn phép',
      steps: [
        'Vào <strong>TKB Trường · Dạy thay &amp; Đơn phép</strong> → chọn khoảng ngày (1 ngày → 3 tuần) hoặc tích <strong>nhiều ngày lẻ trên lịch mini</strong>.',
        'Bấm <strong>Tìm GV Lấp tiết lủng</strong> để chốt cặp <strong>Khớp lủng đôi</strong> (hết ngày tự hoàn tác TKB gốc), dùng <strong>AI Đọc Đơn</strong> và xuất <strong>Đơn xin nghỉ phép chuẩn Nghị định 30/2020/NĐ-CP</strong> ra PDF / Word / Excel đủ 4 chữ ký.'
      ]
    },
    {
      cls: 'g-purple', ico: 'shuffle',
      title: '6. Đảo đề Siêu tốc CV 1239 & Điểm vnEdu TT22',
      steps: [
        'Vào <strong>Đảo đề Siêu tốc</strong> → nạp 1 đề Word gốc → chọn số mã đề chuẩn Bộ GD → tải 1 gói <strong>.ZIP</strong> nguyên công thức + đẩy thẳng đáp án sang Camera OMR.',
        'Vào <strong>Điểm vnEdu &amp; TT22</strong> → kéo thả sổ điểm vnEdu (Chi tiết hoặc Tổng kết) để tự phân loại Tốt/Khá/Đạt và vẽ đồ thị tiến bộ từng em.'
      ]
    },
    {
      cls: 'g-orange', ico: 'award',
      title: '7. Lớp Chủ nhiệm · Đồ thị Thi đua SVG & Ban Cán Sự',
      steps: [
        'Vào <strong>Lớp Chủ nhiệm &amp; Thi đua</strong> → chọn Tuần (hiện rõ ngày theo <strong>Lịch khung 35 Tuần</strong>) → rê hoặc chạm vào từng điểm trên <strong>Đồ thị SVG</strong> để xem Thứ hạng, Điểm, Tổng cộng/trừ &amp; tăng/giảm hạng.',
        'Xem đủ <strong>5 tab Thi đua hợp nhất 12 sheet</strong> (BXH 25 Chi đoàn SVG · Báo cáo ngày &amp; Tâm lý · Tiết học PA1 · Sao đỏ &amp; BCS gộp kiêm nhiệm · Khiếu nại/Xin về), bấm <strong>Tải BXH PDF</strong> hoặc <strong>Mở Hệ thống Thi đua gốc</strong>.'
      ]
    },
    {
      cls: 'g-slate', ico: 'settings',
      title: '8. Tài khoản nhiều môn · 3 Logo NP & 6 Chủ đề',
      steps: [
        'Vào <strong>Tài khoản &amp; Drive</strong> để cập nhật <strong>nhiều môn giảng dạy</strong> khi đổi phân công chuyên môn, bật <strong>Vân tay / Face ID</strong> và gắn Cổng Google Drive Private.',
        'Bấm biểu tượng <strong>Bảng màu</strong> trên tiêu đề để chọn <strong>6 Chủ đề giao diện</strong>, chỉnh cỡ chữ <strong>A− / A+</strong> chống mỏi mắt hoặc đổi 3 mẫu Logo NP trong <strong>Cài đặt</strong>.'
      ]
    }
  ];

  const V84_STUDENT_GUIDE_ITEMS = [
    {
      cls: 'g-blue', ico: 'fileText',
      title: '1. Kiểm tra Trực tuyến & Tải Đề + Lời giải PDF/Word',
      steps: [
        'Mở mục <strong>Học tập → Kiểm tra trực tuyến</strong> (hoặc bấm <strong>Nhập mã đề</strong>) để vào phòng kiểm tra đúng giờ.',
        'Sau khi nộp bài và được giáo viên công bố đáp án, em xem ngay <strong>Hướng dẫn giải chi tiết</strong> và bấm nút <strong>Tải PDF / Word</strong> về máy ôn tập.'
      ]
    },
    {
      cls: 'g-teal', ico: 'camera',
      title: '2. Nộp Bài tập trên Điện thoại & Xem Chấm Bút đỏ',
      steps: [
        'Chọn đúng <strong>Môn học</strong> → mở thẻ <strong>Bài tập</strong> → làm câu trắc nghiệm trực tiếp và/hoặc bấm <strong>Chụp ảnh vở · Chọn ảnh Thư viện · Tệp mọi định dạng</strong>.',
        'Nộp sớm trước hạn để tích lũy <strong>điểm cộng Thường xuyên</strong>; khi thầy/cô chấm xong bấm <strong>Xem bài chấm bút đỏ</strong> để đọc nhận xét và lời động viên.'
      ]
    },
    {
      cls: 'g-purple', ico: 'award',
      title: '3. Bảng điểm Tổng hợp · Lịch kiểm tra & Cập nhật Môn thi TN',
      steps: [
        'Vào <strong>Bảng điểm tổng hợp</strong> để xem điểm tất cả các môn HK1/HK2/Cả năm, xếp loại TT22 và xuất <strong>Phiếu điểm PDF</strong>.',
        'Chạm vào <strong>Thẻ chào đầu trang</strong> để xem Mã vnEdu, SBD 8 số, Phòng kiểm tra, Sơ đồ phòng kiểm tra và bấm <strong>Cập nhật thông tin / Môn thi TN</strong>.'
      ]
    },
    {
      cls: 'g-amber', ico: 'flag',
      title: '4. Thi đua Chi đoàn · Khiếu nại & Cuộc thi TW Đoàn',
      steps: [
        'Chuyển sang trụ cột <strong>Phong trào</strong> để xem <strong>Đồ thị xếp hạng Chi đoàn</strong>, nhật ký cộng/trừ riêng tư của em và gửi <strong>Khiếu nại</strong> trực tuyến khi cần.',
        'Tham gia các <strong>Cuộc thi Trực tuyến TW Đoàn</strong>, nộp ảnh minh chứng trong 1 chạm và xem <strong>TKB Toàn trường</strong> (có cảnh báo tiết đổi/dạy thay).'
      ]
    }
  ];

  function exportQuickGuidePdf(role) {
    const isStu = role === 'student';
    const items = isStu ? V84_STUDENT_GUIDE_ITEMS : V84_TEACHER_GUIDE_ITEMS;
    const br = NP.DataSaas?.state?.branding || {};
    const school = br.school_name || NP.Ecosystem?.state?.settings?.school_name || NP.CONFIG.SCHOOL_NAME;
    const addr = br.school_address || 'P. Chơn Thành, TP. Đồng Nai';
    const logoAbs = new URL('logo.png?v=8.3', window.location.href).href;
    const today = new Date();
    const dateLine = `Chơn Thành, ngày ${String(today.getDate()).padStart(2, '0')} tháng ${String(today.getMonth() + 1).padStart(2, '0')} năm ${today.getFullYear()}`;
    const docTitle = isStu
      ? 'CẨM NANG HƯỚNG DẪN SỬ DỤNG — DÀNH CHO HỌC SINH'
      : 'CẨM NANG HƯỚNG DẪN SỬ DỤNG — DÀNH CHO GIÁO VIÊN & QUẢN TRỊ';

    const cardsHtml = items.map((it) => `
      <div class="g-box">
        <div class="g-ttl">${it.title}</div>
        <ul>${it.steps.map((st) => `<li>${st}</li>`).join('')}</ul>
      </div>`).join('');

    const fullHtml = `<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"/><title>${docTitle} (NGỌC PHÚ PHYSICS V8.4 Pro)</title>
      <style>
        @page { size: A4 portrait; margin: 13mm 14mm; }
        * { box-sizing: border-box; }
        body { font-family: "Be Vietnam Pro", "Noto Sans", Arial, sans-serif; color: #0F172A; font-size: 10.2pt; line-height: 1.46; margin: 0; }
        .top { display: flex; align-items: center; justify-content: space-between; gap: 14px; border-bottom: 2.5px solid #07A4B5; padding-bottom: 10px; margin-bottom: 12px; }
        .top-l { display: flex; align-items: center; gap: 11px; }
        .top-l img { width: 54px; height: 54px; object-fit: contain; }
        .brand { font-size: 14.5pt; font-weight: 900; color: #083A54; letter-spacing: 0.02em; }
        .sch { font-size: 9.8pt; font-weight: 700; color: #07A4B5; margin-top: 2px; }
        .top-r { text-align: right; font-size: 9pt; color: #475569; }
        h1 { text-align: center; font-size: 13.5pt; font-weight: 900; color: #083A54; margin: 6px 0 4px; text-transform: uppercase; }
        .sub { text-align: center; font-size: 9.5pt; color: #475569; margin-bottom: 12px; }
        .grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 9px; }
        .g-box { border: 1.2px solid #CBD5E1; border-top: 3.5px solid #07A4B5; border-radius: 9px; padding: 9px 11px; background: #F8FAFC; page-break-inside: avoid; }
        .g-ttl { font-size: 10.4pt; font-weight: 800; color: #083A54; margin-bottom: 5px; }
        ul { margin: 0; padding-left: 16px; }
        li { margin-bottom: 4px; font-size: 9.5pt; color: #1E293B; }
        .ftr { margin-top: 14px; padding-top: 7px; border-top: 1px dashed #94A3B8; display: flex; justify-content: space-between; font-size: 8.6pt; color: #475569; }
      </style></head><body>
      <div class="top">
        <div class="top-l">
          <img src="${logoAbs}" alt="Logo NP" />
          <div>
            <div class="brand">NGỌC PHÚ PHYSICS PRO V8.6</div>
            <div class="sch">${NP.esc(school)} · ${NP.esc(addr)}</div>
          </div>
        </div>
        <div class="top-r"><strong>${dateLine}</strong><br/>Tài liệu Hướng dẫn Nhanh</div>
      </div>
      <h1>${docTitle}</h1>
      <div class="sub">Hệ sinh thái Quản trị Học tập, Đánh giá AI, Dạy thay Thông minh &amp; Thi đua Chi đoàn</div>
      <div class="grid">${cardsHtml}</div>
      <div class="ftr">
        <span>© 2026–2027 Đặng Ngọc Phú · ${NP.esc(school)}</span>
        <span>Hỗ trợ kỹ thuật (ĐT/Zalo): 0979.545.416</span>
      </div>
      </body></html>`;

    const w = window.open('', '_blank', 'width=940,height=820');
    if (!w) {
      const blob = new Blob([fullHtml], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = isStu ? 'HuongDan_HocSinh_NgocPhuPhysics_V86.html' : 'HuongDan_GiaoVien_NgocPhuPhysics_V86.html';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      return NP.toast('Đã tải bản Hướng dẫn chuẩn A4 — mở tệp và chọn In / Lưu PDF!', 'info');
    }
    w.document.open(); w.document.write(fullHtml); w.document.close();
    setTimeout(() => { try { w.focus(); w.print(); } catch (e) {} }, 420);
  }
  NP.exportQuickGuidePdf = exportQuickGuidePdf;

  function buildStudentQuickGuideHtml() {
    const guideClosed = !!state.studentGuideCollapsed;
    return `
      <div class="v53-guide-shell v84-guide-shell" id="v84-guide-anchor" style="margin-top:14px;">
        <div class="v53-guide-head">
          <div>
            <div class="v53-guide-title">${NP.icon('bookOpen', 'ico-sm')} HƯỚNG DẪN SỬ DỤNG NHANH DÀNH CHO HỌC SINH</div>
            <div class="v53-guide-sub">4 thao tác cốt lõi giúp em làm bài, nộp vở trên điện thoại &amp; theo dõi điểm số dễ dàng</div>
          </div>
          <div class="v84-guide-acts">
            <button type="button" class="btn btn-primary btn-sm v84-pdf-dl-btn" id="btn-v84-stu-guide-pdf" title="Tải bản Hướng dẫn Học sinh dạng PDF A4">
              ${NP.icon('download', 'ico-sm')} <span>Tải PDF</span>
            </button>
            <button type="button" class="btn btn-outline btn-sm" id="btn-v84-stu-toggle-guide">${guideClosed ? 'Mở ▾' : 'Thu gọn ▴'}</button>
          </div>
        </div>
        <div class="v53-guide-grid v84-guide-grid" id="v84-stu-guide-grid" style="${guideClosed ? 'display:none;' : ''}">
          ${V84_STUDENT_GUIDE_ITEMS.map((it) => `
            <div class="v53-guide-card ${it.cls}">
              <div class="v53-gc-title">${NP.icon(it.ico, 'ico-xs')} ${it.title}</div>
              <ul class="v53-gc-list">${it.steps.map((s) => `<li>${s}</li>`).join('')}</ul>
            </div>`).join('')}
        </div>
      </div>`;
  }

  function jumpToQuickGuide() {
    const role = state.session?.role;
    if (!role) return;
    const focusAndScroll = () => {
      const anchor = document.getElementById('v84-guide-anchor');
      if (!anchor) return;
      anchor.scrollIntoView({ behavior: 'smooth', block: 'start' });
      anchor.classList.remove('v84-guide-pulse');
      void anchor.offsetWidth;
      anchor.classList.add('v84-guide-pulse');
      setTimeout(() => anchor.classList.remove('v84-guide-pulse'), 1600);
    };

    if (role === 'teacher') {
      state.homeGuideCollapsed = false;
      try { localStorage.setItem('np_v53_guide_collapsed', '0'); } catch (e) {}
      if (state.teacherTab !== 'home') {
        state.teacherTab = 'home';
        state.mobileSidebarOpen = false;
        renderTeacherShell();
        setTimeout(focusAndScroll, 140);
      } else {
        const g = document.getElementById('v53-guide-grid');
        if (g) g.style.display = '';
        const b = document.getElementById('btn-v53-toggle-guide');
        if (b) b.textContent = 'Thu gọn ▴';
        setTimeout(focusAndScroll, 40);
      }
    } else if (role === 'student') {
      state.studentGuideCollapsed = false;
      if (state.studentPortalTab !== 'home') {
        state.studentPortalTab = 'home';
        state.mobileSidebarOpen = false;
        renderStudentShell();
        setTimeout(focusAndScroll, 140);
      } else {
        const g = document.getElementById('v84-stu-guide-grid');
        if (g) g.style.display = '';
        const b = document.getElementById('btn-v84-stu-toggle-guide');
        if (b) b.textContent = 'Thu gọn ▴';
        setTimeout(focusAndScroll, 40);
      }
    }
  }
  NP.jumpToQuickGuide = jumpToQuickGuide;

  function renderTeacherHome(container) {
    const u = state.session.user || {};
    const isAdmin = u.teacher_role === 'super_admin';
    const focusWs = isAdmin ? (NP.SpotlightV75?.getFocusWorkspace?.() || 'admin') : 'all';
    const isLitTeacher = /van/i.test(NP.removeAccents(u.subject_specialty || ''));
    const activeStudents = (state.students || []).filter((s) => !s.is_archived);
    const myClassesCount = (state.classes || []).length;
    const rosterSum = NP.Roster?.getSummary ? NP.Roster.getSummary() : { total_students: 0, with_sbd_count: 0 };
    const needSync = myClassesCount === 0;
    const guideClosed = !!state.homeGuideCollapsed;

    const openTab = (tab, subAction = null) => {
      state.teacherTab = tab;
      state.mobileSidebarOpen = false;
      renderTeacherShell();
      if (subAction === 'omr_hub' && NP.Modules?.omr?.openOmrCommandCenter) {
        NP.Modules.omr.openOmrCommandCenter('hub');
      }
    };

    // Tầng 1 thông minh: Nếu đã đồng bộ lớp -> thu gọn thành 1 thanh nhỏ gọn (nhường không gian cho 6 chức năng chính!)
    const syncBannerHtml = needSync ? `
      <div class="v53-sync-hero v57-sync-orange is-urgent" id="v53-home-sync-card" role="button" tabindex="0">
        <div class="v53-sync-ico v57-sync-ico">${NP.icon('alert', 'ico-lg')}</div>
        <div class="v53-sync-body">
          <div class="v53-sync-top">
            <span class="v57-imp-pill">BƯỚC ĐẦU TIÊN</span>
            <strong class="v53-sync-title">Đồng bộ học sinh lớp dạy về thiết bị</strong>
          </div>
          <div class="v53-sync-desc v57-sync-note">Chạm để chọn đúng các lớp thầy/cô dạy — hỗ trợ chấm OMR &amp; quản lý Offline 100%.</div>
        </div>
        <div class="v53-sync-cta">
          <span class="btn btn-warm btn-sm v57-sync-btn">${NP.icon('users', 'ico-sm')} Đồng bộ ngay</span>
        </div>
      </div>` : `
      <div class="v84-sync-compact" id="v53-home-sync-card" role="button" tabindex="0" title="Bấm để chọn thêm hoặc đổi lớp giảng dạy">
        <div class="v84-sc-left">
          <span class="v84-sc-ico">${NP.icon('cloudCheck', 'ico-sm')}</span>
          <span><strong>${myClassesCount} lớp</strong> · <strong>${activeStudents.length.toLocaleString('vi-VN')} HS</strong></span>
        </div>
        <span class="btn btn-outline btn-sm v84-sc-btn">${NP.icon('users', 'ico-xs')} Chọn / Đổi lớp</span>
      </div>`;

    // V8.6.3: Ưu tiên hiển thị Lịch dạy hôm nay của chính GV đang đăng nhập ngay tại Trang chủ (nếu có tiết)
    let myTodayTkbHtml = '';
    try {
      const myNorm = NP.removeAccents(u.full_name || '').trim();
      const allSlots = NP.TimetableSub?.state?.slots || NP.TimetableSub?.state?.fullSlots || NP.TimetableSub?.getAllSlots?.() || [];
      const dowMap = { 1: 2, 2: 3, 3: 4, 4: 5, 5: 6, 6: 7 };
      const todayDow = dowMap[new Date().getDay()] || 0;
      if (myNorm && todayDow && Array.isArray(allSlots) && allSlots.length) {
        const myToday = allSlots.filter((sl) => {
          const tNm = NP.removeAccents(sl.teacher_name || sl.gv || sl.teacher || '').trim();
          const dNum = Number(sl.day_of_week || sl.thu || 0);
          return tNm && (tNm === myNorm || tNm.includes(myNorm) || myNorm.includes(tNm)) && dNum === todayDow;
        }).sort((a, b) => (Number(a.period || a.tiet || 0) - Number(b.period || b.tiet || 0)));
        if (myToday.length) {
          const dowLabel = ['Chủ nhật', 'Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'][todayDow] || '';
          myTodayTkbHtml = `
            <div class="v863-my-tkb-strip" id="v863-home-my-tkb" role="button" tabindex="0" title="Bấm xem toàn bộ TKB của ${NP.esc(u.full_name || '')}">
              <div class="v863-mtkb-hd">
                <span>${NP.icon('calendar', 'ico-xs')} <strong>Lịch dạy ${dowLabel} của ${NP.esc(u.full_name || '')}</strong> (${myToday.length} tiết)</span>
                <span class="v863-mtkb-go">Xem TKB ›</span>
              </div>
              <div class="v863-mtkb-pills">
                ${myToday.slice(0, 8).map((sl) => `<span class="v863-mtkb-pill">T${NP.esc(sl.period || sl.tiet || '?')} · <strong>${NP.esc(sl.class_code || sl.lop || '')}</strong>${sl.subject ? ` (${NP.esc(sl.subject)})` : ''}</span>`).join('')}
              </div>
            </div>`;
        }
      }
    } catch (eTkb) {}

    // Tầng 2: Lưới 6 Chức năng Cốt lõi (Tự thích ứng Không gian làm việc & Chuyên môn GV!)
    const primaryTiles = focusWs === 'youth' ? [
      { tab: 'youth_contests', cls: 't-rose', ico: 'flag', title: 'Cuộc thi & Phong trào TW Đoàn', desc: 'Tiến độ 25 Chi đoàn · Xuất báo cáo' },
      { tab: 'homeroom', cls: 't-amber', ico: 'award', title: 'Thi đua 25 Chi đoàn & Ban Cán Sự', desc: 'BXH 35 tuần · Biểu đồ SVG' },
      { tab: 'work_calendar', cls: 't-teal', ico: 'clock', title: 'Lịch Công tác 3 Lớp', desc: 'Lịch GV & HS · Xuất .ics' },
      { tab: 'school_timetable', cls: 't-blue', ico: 'zap', title: 'TKB Trường · Dạy thay & Đơn phép', desc: 'Lấp tiết lủng · Đơn NĐ 30' },
      { tab: 'students', cls: 't-purple', ico: 'users', title: 'Danh bạ 1.045 HS & Hồ sơ 360°', desc: '25 lớp · Ngày sinh · Hồ sơ 360°' },
      { tab: 'timeline', cls: 't-emerald', ico: 'fileText', title: 'Dòng Thời gian Kiểm toán', desc: 'Nhật ký cập nhật minh bạch' }
    ] : [
      ...(isLitTeacher ? [{ tab: 'essay', cls: 't-rose', ico: 'edit', title: 'Chấm Tự luận Ngữ văn (AI)', desc: 'Chấm mở · Mực đỏ dọc lề' }] : []),
      { tab: 'omr', cls: 't-teal', ico: 'camera', title: 'Quét phiếu OMR Camera', desc: 'Offline 100% · Xuất vnEdu' },
      { tab: 'exams', cls: 't-blue', ico: 'fileText', title: 'Kiểm tra TT & Soạn đề AI', desc: 'Soạn đề AI · Phòng kiểm tra' },
      { tab: 'homework', cls: 't-rose', ico: 'penTool', title: 'Giao Bài tập AI & Bút đỏ', desc: 'Đề 2D SVG · Bút đỏ · Điểm TX' },
      { tab: 'school_timetable', cls: 't-emerald', ico: 'zap', title: 'TKB Trường · Dạy thay & Đơn phép', desc: 'Lấp tiết lủng · Đơn NĐ 30' },
      { tab: 'shuffler', cls: 't-purple', ico: 'shuffle', title: 'Đảo đề Siêu tốc (CV 1239)', desc: 'Trộn nhiều mã đề chuẩn công thức Word · Đẩy đáp án sang OMR 1 chạm' },
      { tab: 'homeroom', cls: 't-amber', ico: 'award', title: 'Lớp Chủ nhiệm & Thi đua', desc: 'Đồ thị xếp hạng SVG tương tác · Ban Cán Sự · Tuyên dương / Nhắc nhở' }
    ];

    container.innerHTML = `
      <div class="v53-home-wrap">
        <div class="v53-home-head">
          <div class="v66-home-top">
            <div class="v53-home-hello">Xin chào, <strong>${NP.esc(u.full_name || 'Thầy/Cô')}</strong></div>
            <span class="badge badge-teal v66-role-badge">${isAdmin ? 'Quản trị viên' : 'Giáo viên'}</span>
          </div>
          <div class="v53-home-meta">${NP.esc(NP.formatSchoolDisplay(u.school_name || NP.CONFIG.SCHOOL_NAME))} · Môn <strong>${NP.esc(u.subject_specialty || 'Vật lí')}</strong></div>
        </div>

        ${NP.ExamOps?.buildTeacherProctorAlertHtml ? NP.ExamOps.buildTeacherProctorAlertHtml() : ''}
        ${NP.TimetableSub?.buildUpcomingAlertsBannerHtml ? NP.TimetableSub.buildUpcomingAlertsBannerHtml() : ''}
        ${NP.ExamOps?.buildTeacherMilestonesWidgetHtml ? NP.ExamOps.buildTeacherMilestonesWidgetHtml(3) : ''}

        ${(state.isOfflineMode || navigator.onLine === false) ? `
          <div class="info-banner warm" style="margin-bottom:0; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px;">
            <div style="display:flex; align-items:center; gap:8px;">
              ${NP.icon('cloudOff', 'ico-sm')}
              <div><strong>Chế độ Ngoại tuyến (Offline):</strong> Vẫn vào <strong>Quét phiếu OMR Camera</strong> chấm bình thường — có mạng tự đồng bộ!</div>
            </div>
          </div>` : ''}
        ${syncBannerHtml}
      ${myTodayTkbHtml}

        <!-- Tầng 2: Lưới 6 Chức năng Cốt lõi Hằng ngày -->
        <div class="v53-sec-label">${focusWs === 'youth' ? 'Nghiệp vụ Đoàn trường cốt lõi' : 'Chức năng chính hằng ngày'}</div>
        <div class="v53-primary-grid v84-primary-grid">
          ${primaryTiles.slice(0, 6).map((t) => `
            <button type="button" class="v53-tile ${t.cls}" data-home-go="${t.tab}">
              <div class="v53-tile-top">
                <span class="v53-tile-ico">${NP.icon(t.ico, 'ico-lg')}</span>
                <span class="v53-tile-arr">${NP.icon('arrowRight', 'ico-sm')}</span>
              </div>
              <div class="v53-tile-title">${t.title}</div>
              <div class="v53-tile-desc">${t.desc}</div>
            </button>`).join('')}
        </div>

        <!-- Tầng 3: Dải Truy cập Nhanh gọn 1 chạm (thay khối 7 ô cũ cồng kềnh!) -->
        <div class="v53-sec-label is-sub">Truy cập nhanh khác</div>
        <div class="v84-quick-strip">
          <button type="button" class="v84-qchip" data-home-go="students">${NP.icon('users', 'ico-xs')} <span>Lớp học &amp; Sổ điểm</span></button>
          <button type="button" class="v84-qchip" data-home-go="vnedu_grades">${NP.icon('sheet', 'ico-xs')} <span>Điểm vnEdu &amp; TT22</span></button>
          <button type="button" class="v84-qchip" data-home-go="monitor">${NP.icon('chart', 'ico-xs')} <span>Giám thị &amp; Phòng kiểm tra</span></button>
          <button type="button" class="v84-qchip" data-home-go="work_calendar">${NP.icon('clock', 'ico-xs')} <span>Lịch công tác</span></button>
          <button type="button" class="v84-qchip" data-home-go="youth_contests">${NP.icon('flag', 'ico-xs')} <span>Cuộc thi Đoàn</span></button>
          <button type="button" class="v84-qchip" data-home-go="feedback">${NP.icon('bell', 'ico-xs')} <span>Phản hồi HS${(NP.Ecosystem?.state?.pendingFeedbackCount || 0) > 0 ? ` (${NP.Ecosystem.state.pendingFeedbackCount})` : ''}</span></button>
          ${!isLitTeacher ? `<button type="button" class="v84-qchip" data-home-go="essay">${NP.icon('edit', 'ico-xs')} <span>Chấm Văn AI</span></button>` : ''}
          ${isAdmin ? `<button type="button" class="v84-qchip is-admin" data-home-go="admin">${NP.icon('crown', 'ico-xs')} <span>Trung tâm Quản trị${state.pendingTeacherCount ? ` (${state.pendingTeacherCount})` : ''}</span></button>` : ''}
        </div>

        <!-- Tầng 4: Trung tâm Hướng dẫn Sử dụng Đầy đủ (V8.0–V8.4) + Nút Vector SVG Tải PDF -->
        <div class="v53-guide-shell v84-guide-shell" id="v84-guide-anchor">
          <div class="v53-guide-head">
            <div>
              <div class="v53-guide-title">${NP.icon('bookOpen', 'ico-sm')} HƯỚNG DẪN SỬ DỤNG NHANH HỆ SINH THÁI (V8.6 PRO)</div>
              <div class="v53-guide-sub">8 quy trình trọng tâm mới nhất — trình bày ngắn gọn, dễ thao tác trên cả điện thoại &amp; máy tính</div>
            </div>
            <div class="v84-guide-acts">
              <button type="button" class="btn btn-primary btn-sm v84-pdf-dl-btn" id="btn-v84-guide-pdf" title="Tải toàn bộ Cẩm nang Hướng dẫn Sử dụng dạng PDF A4 về máy">
                ${NP.icon('download', 'ico-sm')} <span>Tải Hướng dẫn (PDF)</span>
              </button>
              <button type="button" class="btn btn-outline btn-sm" id="btn-v53-toggle-guide">${guideClosed ? 'Mở hướng dẫn ▾' : 'Thu gọn ▴'}</button>
            </div>
          </div>
          <div class="v53-guide-grid v84-guide-grid" id="v53-guide-grid" style="${guideClosed ? 'display:none;' : ''}">
            ${V84_TEACHER_GUIDE_ITEMS.map((it) => `
              <div class="v53-guide-card ${it.cls}">
                <div class="v53-gc-title">${NP.icon(it.ico, 'ico-xs')} ${it.title}</div>
                <ul class="v53-gc-list">${it.steps.map((s) => `<li>${s}</li>`).join('')}</ul>
              </div>`).join('')}
          </div>
        </div>
      </div>`;

    if (NP.ExamOps?.bindProctorMapJumpButtons) NP.ExamOps.bindProctorMapJumpButtons(container);
    if (NP.TimetableSub?.bindAlertJumpButton) NP.TimetableSub.bindAlertJumpButton(container);
    const syncCard = document.getElementById('v53-home-sync-card');
    const triggerRoster = () => {
      if (NP.Roster && typeof NP.Roster.openSchoolRosterModal === 'function') {
        NP.Roster.openSchoolRosterModal(async () => {
          await loadTeacherStudentsData();
          if (state.teacherTab === 'home') renderTeacherHome(document.getElementById('teacher-main'));
          else if (state.teacherTab === 'students') renderStudentManager(document.getElementById('teacher-main'));
        });
      } else openTab('students');
    };
    if (syncCard) {
      syncCard.onclick = triggerRoster;
      syncCard.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); triggerRoster(); } };
    }

    const myTkbCard = document.getElementById('v863-home-my-tkb');
    if (myTkbCard) myTkbCard.onclick = () => {
      if (NP.TimetableSub) {
        NP.TimetableSub.state = NP.TimetableSub.state || {};
        NP.TimetableSub.state.hubTab = 'teachers';
        NP.TimetableSub.state.selectedTeacher = u.full_name || '';
        NP.TimetableSub.state.teacherName = u.full_name || '';
      }
      openTab('school_timetable');
    };
    container.querySelectorAll('[data-home-go]').forEach((btn) => {
      btn.onclick = () => {
        const dest = btn.dataset.homeGo;
        if (dest === 'omr') openTab('omr', 'omr_hub');
        else openTab(dest);
      };
    });

    const bPdf = document.getElementById('btn-v84-guide-pdf');
    if (bPdf) bPdf.onclick = () => exportQuickGuidePdf('teacher');

    const bGuide = document.getElementById('btn-v53-toggle-guide');
    if (bGuide) {
      bGuide.onclick = () => {
        state.homeGuideCollapsed = !state.homeGuideCollapsed;
        try { localStorage.setItem('np_v53_guide_collapsed', state.homeGuideCollapsed ? '1' : '0'); } catch (e) {}
        const grid = document.getElementById('v53-guide-grid');
        if (grid) grid.style.display = state.homeGuideCollapsed ? 'none' : '';
        bGuide.textContent = state.homeGuideCollapsed ? 'Mở hướng dẫn ▾' : 'Thu gọn ▴';
      };
    }
  }

  function installV53RosterModal() {
    if (!NP.Roster || NP.Roster.__v53Upgraded) return;
    const origOpen = NP.Roster.openSchoolRosterModal;
    NP.Roster.__origOpenSchoolRosterModal = origOpen;
    NP.Roster.__v53Upgraded = true;

    NP.Roster.openSchoolRosterModal = async function (onAfterSync) {
      const isAdmin = state.session?.user?.teacher_role === 'super_admin';
      NP.openModal({
        title: 'Đồng bộ lớp dạy & Danh bạ trường',
        icon: 'users',
        size: 'lg',
        bodyHtml: `<div style="text-align:center; padding:26px;"><div class="spinner-ring" style="margin:0 auto 10px;"></div><div style="font-size:13px; color:var(--text-sub);">Đang tải danh bạ toàn trường...</div></div>`
      });

      await NP.Roster.syncFromCloud(false).catch(() => {});
      let meta = null;
      try { meta = await NP.rpc('rpc_school_roster_meta', { p_token: NP.state.session.token }, 10000); } catch (e) {}

      const sum = NP.Roster.getSummary ? NP.Roster.getSummary() : { school_name: NP.CONFIG.SCHOOL_NAME, total_students: 0, with_sbd_count: 0, classes: [] };
      const classes = (meta && Array.isArray(meta.classes) && meta.classes.length) ? meta.classes : (sum.classes || []);
      const totalSt = Math.max(meta ? (meta.total_students || 0) : 0, sum.total_students || 0);
      const withSbd = Math.max(meta ? (meta.with_sbd_count || 0) : 0, sum.with_sbd_count || 0);
      const myClassMap = new Map((NP.state.classes || []).map((c) => [String(c.code).toUpperCase(), c]));

      const renderModal = () => {
        NP.openModal({
          title: 'Đồng bộ lớp dạy & Danh bạ trường',
          icon: 'users',
          size: 'lg',
          bodyHtml: `
            <div class="v53-roster-shell">
              <div class="v53-roster-top">
                <div class="v53-roster-summary">
                  <div>
                    <strong>${NP.esc(meta?.school_name || sum.school_name)}</strong>
                    <span>• <strong>${totalSt} HS</strong> (${classes.length} lớp) • SBD: <strong>${withSbd}</strong></span>
                  </div>
                  <button type="button" class="btn btn-outline btn-sm" id="btn-v53-r-refresh" title="Cập nhật lại bộ đệm Offline từ máy chủ" style="padding:4px 9px; font-size:11.5px;">
                    ${NP.icon('refresh', 'ico-sm')} Làm mới đệm
                  </button>
                </div>

                ${isAdmin ? `
                  <div class="role-tabs" style="grid-template-columns:repeat(3,1fr); margin:8px 0 6px;">
                    <button type="button" class="role-tab active" data-v53rt="pick">1. Chọn lớp dạy</button>
                    <button type="button" class="role-tab" data-v53rt="admin">2. Nạp Excel / PDF</button>
                    <button type="button" class="role-tab" data-v53rt="offline">3. Xuất &amp; Offline</button>
                  </div>` : `
                  <div class="role-tabs" style="grid-template-columns:repeat(2,1fr); margin:8px 0 6px;">
                    <button type="button" class="role-tab active" data-v53rt="pick">1. Chọn lớp dạy</button>
                    <button type="button" class="role-tab" data-v53rt="offline">2. Xuất &amp; Offline</button>
                  </div>`}
              </div>

              <div id="v53-rt-pick" class="v53-roster-pane">
                ${!classes.length ? `
                  <div class="info-banner warm">Chưa có danh bạ toàn trường. ${isAdmin ? 'Mở tab <strong>2. Nạp Excel / PDF</strong> để nạp 1 lần dùng chung.' : 'Vui lòng liên hệ Quản trị viên để nạp danh bạ trường.'}</div>
                ` : `
                  <div class="v53-roster-filterbar">
                    <span class="v53-rf-hint">Chạm vào đúng lớp thầy/cô dạy để tích chọn:</span>
                    <div class="v53-rf-btns">
                      <button type="button" class="btn btn-outline btn-sm" data-v53g="10">Khối 10</button>
                      <button type="button" class="btn btn-outline btn-sm" data-v53g="11">Khối 11</button>
                      <button type="button" class="btn btn-outline btn-sm" data-v53g="12">Khối 12</button>
                      <button type="button" class="btn btn-outline btn-sm" id="btn-v53-clear-pick">Bỏ chọn</button>
                    </div>
                  </div>
                  <div class="v53-roster-scroll" id="v53-r-grid">
                    ${classes.map((c) => {
                      const up = String(c.class_code).toUpperCase();
                      const savedCls = myClassMap.get(up);
                      const isSaved = !!savedCls;
                      const gNum = c.grade || (up.startsWith('10') ? 10 : up.startsWith('11') ? 11 : 12);
                      return `<div class="v53-r-item ${isSaved ? 'is-saved' : ''}" data-rcode="${NP.esc(c.class_code)}">
                        <label class="v53-r-lbl">
                          <input type="checkbox" class="v53-r-chk" value="${NP.esc(c.class_code)}" data-grade="${gNum}" />
                          <div class="v53-r-info">
                            <div class="v53-r-name">
                              <strong>Lớp ${NP.esc(c.class_code)}</strong>
                              ${isSaved ? `<span class="v53-r-saved-tag">Đã lưu</span>` : ''}
                            </div>
                            <div class="v53-r-meta">${c.student_count} HS • SBD: ${c.sbd_count || c.student_count}</div>
                          </div>
                        </label>
                        ${isSaved ? `<button type="button" class="v53-r-unpin" data-unpin-code="${NP.esc(c.class_code)}" data-unpin-id="${NP.esc(savedCls.id)}" title="Ngừng đồng bộ &amp; gỡ lớp ${NP.esc(c.class_code)}">×</button>` : ''}
                      </div>`;
                    }).join('')}
                  </div>
                  <div id="v53-r-progress" style="display:none; margin-top:6px;"></div>
                `}
              </div>

              ${isAdmin ? `
                <div id="v53-rt-admin" class="v53-roster-pane" style="display:none;">
                  <div class="info-banner teal" style="margin-bottom:10px;">
                    ${NP.icon('upload', 'ico-sm')}
                    <div>Chế độ Quản trị viên: mở trình nạp file <strong>Excel danh bạ</strong> và <strong>PDF phòng kiểm tra ghép SBD 8 số</strong> cho toàn trường.</div>
                  </div>
                  <button type="button" class="btn btn-primary btn-block" id="btn-v53-open-orig-upload">${NP.icon('upload', 'ico-sm')} Mở trình Nạp Excel / PDF toàn trường</button>
                </div>` : ''}

              <div id="v53-rt-offline" class="v53-roster-pane" style="display:none;">
                <div class="info-banner teal" style="margin-bottom:10px;">
                  ${NP.icon('cloudCheck', 'ico-sm')}
                  <div>Đệm Offline hiện có <strong>${sum.total_students || 0} HS</strong> (${sum.with_sbd_count || 0} SBD) — dùng chấm Camera không cần mạng.</div>
                </div>
                <div style="display:flex; flex-direction:column; gap:8px;">
                  <button type="button" class="btn btn-primary btn-sm" id="btn-v53-r-exp-xlsx">${NP.icon('download', 'ico-sm')} Tải Excel tổng hợp toàn trường (${totalSt} HS)</button>
                  <button type="button" class="btn btn-soft btn-sm" id="btn-v53-r-open-orig-off">${NP.icon('share', 'ico-sm')} Xuất / Nạp gói chấm Offline (.json)</button>
                </div>
              </div>
            </div>`,
          footerHtml: `
            <div class="v53-roster-foot">
              <div class="v53-rf-count" id="v53-r-picked-cnt">Chưa chọn lớp nào</div>
              <div class="v53-rf-acts">
                <button type="button" class="btn btn-outline btn-sm" onclick="window.NP.closeModal()">Đóng</button>
                <button type="button" class="btn btn-primary btn-sm" id="btn-v53-r-sync" disabled>${NP.icon('check', 'ico-sm')} Lưu &amp; Đồng bộ</button>
              </div>
            </div>`
        });

        const modalBox = document.querySelector('#modal-root .modal-box');
        if (modalBox) modalBox.classList.add('v53-modal-locked');

        document.querySelectorAll('[data-v53rt]').forEach((tBtn) => {
          tBtn.onclick = () => {
            const k = tBtn.dataset.v53rt;
            document.querySelectorAll('[data-v53rt]').forEach((x) => x.classList.toggle('active', x.dataset.v53rt === k));
            ['pick', 'admin', 'offline'].forEach((p) => {
              const el = document.getElementById(`v53-rt-${p}`);
              if (el) el.style.display = p === k ? '' : 'none';
            });
          };
        });

        const updatePickedUI = () => {
          const chks = [...document.querySelectorAll('.v53-r-chk')];
          const sel = chks.filter((c) => c.checked);
          chks.forEach((c) => c.closest('.v53-r-item')?.classList.toggle('is-checked', c.checked));
          const cntEl = document.getElementById('v53-r-picked-cnt');
          const syncBtn = document.getElementById('btn-v53-r-sync');
          if (cntEl) cntEl.innerHTML = sel.length ? `Đang chọn: <strong>${sel.length} lớp</strong>` : `Đã lưu: <strong>${myClassMap.size} lớp</strong> • Chạm để thêm`;
          if (syncBtn) {
            syncBtn.disabled = sel.length === 0;
            syncBtn.innerHTML = sel.length ? `${NP.icon('check', 'ico-sm')} Lưu &amp; Đồng bộ (${sel.length} lớp)` : `${NP.icon('check', 'ico-sm')} Lưu &amp; Đồng bộ`;
          }
          [10, 11, 12].forEach((g) => {
            const gChks = chks.filter((c) => Number(c.dataset.grade) === g);
            const gBtn = document.querySelector(`[data-v53g="${g}"]`);
            if (gBtn) gBtn.classList.toggle('btn-soft', gChks.length > 0 && gChks.every((c) => c.checked));
          });
        };

        document.querySelectorAll('.v53-r-chk').forEach((c) => { c.onchange = updatePickedUI; });
        updatePickedUI();

        document.querySelectorAll('[data-v53g]').forEach((b) => {
          b.onclick = () => {
            const g = Number(b.dataset.v53g);
            const gChks = [...document.querySelectorAll(`.v53-r-chk[data-grade="${g}"]`)];
            const allOn = gChks.length > 0 && gChks.every((c) => c.checked);
            gChks.forEach((c) => { c.checked = !allOn; });
            updatePickedUI();
          };
        });
        const clrBtn = document.getElementById('btn-v53-clear-pick');
        if (clrBtn) clrBtn.onclick = () => {
          document.querySelectorAll('.v53-r-chk').forEach((c) => { c.checked = false; });
          updatePickedUI();
        };

        const refBtn = document.getElementById('btn-v53-r-refresh');
        if (refBtn) refBtn.onclick = async () => {
          refBtn.disabled = true;
          refBtn.innerHTML = `<span class="spinner-sm"></span> Đang tải...`;
          try {
            const s = await NP.Roster.syncFromCloud(true);
            NP.toast(`Đã làm mới đệm Offline: ${s.total_students} HS (${s.with_sbd_count} SBD)!`, 'success');
            NP.Roster.openSchoolRosterModal(onAfterSync);
          } catch (e) {
            NP.toast(e.message || 'Lỗi làm mới đệm.', 'error');
            refBtn.disabled = false;
            refBtn.innerHTML = `${NP.icon('refresh', 'ico-sm')} Làm mới đệm`;
          }
        };

        document.querySelectorAll('[data-unpin-code]').forEach((ub) => {
          ub.onclick = async (e) => {
            e.preventDefault(); e.stopPropagation();
            const code = ub.dataset.unpinCode, cid = ub.dataset.unpinId;
            if (!confirm(`Ngừng đồng bộ & gỡ Lớp ${code} khỏi tài khoản của thầy/cô?\n(Danh bạ gốc toàn trường vẫn giữ nguyên để chọn lại bất cứ lúc nào).`)) return;
            ub.disabled = true;
            try {
              const res = await NP.rpc('rpc_teacher_remove_class', { p_token: NP.state.session.token, p_class_id: cid, p_class_code: code }, 12000);
              myClassMap.delete(String(code).toUpperCase());
              NP.toast(res.message || `Đã gỡ lớp ${code}!`, 'success');
              await loadTeacherStudentsData();
              renderModal();
              if (typeof onAfterSync === 'function') await onAfterSync();
            } catch (err) {
              NP.toast(err.message || 'Chưa cài hàm gỡ lớp trên Supabase — hãy chạy tệp SQL V5.3 trước nhé!', 'error');
              ub.disabled = false;
            }
          };
        });

        const syncBtn = document.getElementById('btn-v53-r-sync');
        if (syncBtn) syncBtn.onclick = async () => {
          const picked = [...document.querySelectorAll('.v53-r-chk:checked')].map((c) => c.value);
          if (!picked.length) return NP.toast('Thầy/cô hãy tích chọn ít nhất 1 lớp cần đồng bộ.', 'warn');
          syncBtn.disabled = true;
          const prog = document.getElementById('v53-r-progress');
          if (prog) prog.style.display = 'block';
          const BATCH = 2;
          let totalSynced = 0, doneCls = 0;
          try {
            for (let i = 0; i < picked.length; i += BATCH) {
              const chunk = picked.slice(i, i + BATCH);
              syncBtn.innerHTML = `<span class="spinner-sm"></span> ${Math.min(i + chunk.length, picked.length)}/${picked.length} lớp...`;
              if (prog) {
                prog.innerHTML = `<div class="info-banner teal" style="padding:7px 10px; font-size:12.5px;">Đang đồng bộ lớp <strong>${chunk.join(', ')}</strong> (${doneCls}/${picked.length} lớp)...</div>`;
              }
              const res = await NP.rpc('rpc_teacher_sync_classes_from_roster', {
                p_token: NP.state.session.token,
                p_class_codes: chunk
              }, 18000);
              totalSynced += Number(res?.synced_count || 0);
              doneCls += chunk.length;
            }
            if (prog) prog.innerHTML = `<div class="info-banner teal" style="padding:7px 10px; font-size:12.5px;">Đang cập nhật đệm Offline cho máy...</div>`;
            await NP.Roster.syncFromCloud(false).catch(() => {});
            NP.closeModal();
            NP.toast(`Đã đồng bộ xong ${picked.length} lớp (${totalSynced} học sinh) về tài khoản & bộ đệm máy!`, 'success');
            if (typeof onAfterSync === 'function') await onAfterSync();
          } catch (err) {
            NP.toast('Lỗi đồng bộ: ' + (err.message || err), 'error');
            syncBtn.disabled = false;
            updatePickedUI();
          }
        };

        const bOrigUp = document.getElementById('btn-v53-open-orig-upload');
        if (bOrigUp && typeof origOpen === 'function') {
          bOrigUp.onclick = async () => {
            await origOpen(onAfterSync);
            setTimeout(() => { const t = document.querySelector('[data-rtab="upload"]'); if (t) t.click(); }, 180);
          };
        }
        const bOrigOff = document.getElementById('btn-v53-r-open-orig-off');
        if (bOrigOff && typeof origOpen === 'function') {
          bOrigOff.onclick = async () => {
            await origOpen(onAfterSync);
            setTimeout(() => { const t = document.querySelector('[data-rtab="offline"]'); if (t) t.click(); }, 180);
          };
        }
        const bExpX = document.getElementById('btn-v53-r-exp-xlsx');
        if (bExpX && typeof origOpen === 'function') {
          bExpX.onclick = async () => {
            await origOpen(onAfterSync);
            setTimeout(() => {
              const t = document.querySelector('[data-rtab="offline"]'); if (t) t.click();
              setTimeout(() => { const eb = document.getElementById('btn-r-exp-xlsx'); if (eb) eb.click(); }, 140);
            }, 180);
          };
        }
      };

      renderModal();
    };
  }

  function renderStudentManager(container) {
    const active = state.students.filter((s) => !s.is_archived);
    const withSbd = active.filter((s) => !!getStudentSbd(s)).length;
    const changed = active.filter((s) => !s.is_default_password).length;
    const locked = active.filter((s) => s.is_locked).length;
    const isGb = state.studentsSubTab === 'gradebook';
    const isHr = state.studentsSubTab === 'homeroom';

    const tabsHtml = `
      <div class="v54-mode-tabs v55-tabs-3">
        <button type="button" class="v54-mtab ${!isGb && !isHr ? 'active' : ''}" data-stu-subtab="list">
          ${NP.icon('users', 'ico-sm')} <span>1. Danh sách lớp</span>
        </button>
        <button type="button" class="v54-mtab ${isGb ? 'active' : ''}" data-stu-subtab="gradebook">
          ${NP.icon('chart', 'ico-sm')} <span>2. Sổ điểm &amp; Tiến bộ</span>
        </button>
        <button type="button" class="v54-mtab ${isHr ? 'active' : ''}" data-stu-subtab="homeroom">
          ${NP.icon('shield', 'ico-sm')} <span>3. Góc nhìn GVCN</span>
        </button>
      </div>`;

    if (isHr) {
      container.innerHTML = `
        <div class="page-header">
          <div>
            <h1 class="page-title">Góc nhìn Giáo viên Chủ nhiệm (Đa môn)</h1>
            <p class="page-sub">Tổng hợp điểm &amp; cảnh báo học tập liên môn của lớp Chủ nhiệm • Xem bài OMR bảo mật qua Vé ký số 5 phút.</p>
          </div>
          <div class="toolbar-right">
            <button type="button" class="btn btn-outline btn-sm" id="btn-hr-set-class">${NP.icon('settings', 'ico-sm')} Cài đặt Lớp CN &amp; Drive</button>
          </div>
        </div>
        ${tabsHtml}
        <div id="v55-homeroom-mount"></div>`;

      container.querySelectorAll('[data-stu-subtab]').forEach((b) => {
        b.onclick = () => { state.studentsSubTab = b.dataset.stuSubtab; if (window.NP_V35?.scrollToTopInstant) window.NP_V35.scrollToTopInstant(); renderStudentManager(container); };
      });
      const bSet = document.getElementById('btn-hr-set-class');
      if (bSet) bSet.onclick = () => { state.teacherTab = 'profile'; renderTeacherShell(); };
      const mount = document.getElementById('v55-homeroom-mount');
      if (NP.DriveVault?.renderHomeroomView) {
        NP.DriveVault.renderHomeroomView(mount);
      } else {
        mount.innerHTML = `<div class="card"><div class="empty-state"><h3>Đang tải mô-đun GVCN &amp; Drive Vault...</h3><p>Hãy tải lại trang để nạp <code>module-drive-vault.js</code>.</p></div></div>`;
      }
      return;
    }

    if (isGb) {
      container.innerHTML = `
        <div class="page-header">
          <div>
            <h1 class="page-title">Sổ điểm Dòng thời gian &amp; Tiến bộ</h1>
            <p class="page-sub">Hợp nhất tự động điểm Kiểm tra trực tuyến + Phiếu OMR • Nhận xét tâm lý theo Thông tư 22.</p>
          </div>
          <div class="toolbar-right">
            ${NP.Roster ? `<button class="btn btn-outline btn-sm" id="btn-school-roster">${NP.icon('cloudCheck', 'ico-sm')} Danh bạ trường</button>` : ''}
          </div>
        </div>
        ${tabsHtml}
        <div id="v54-gradebook-mount"></div>`;

      container.querySelectorAll('[data-stu-subtab]').forEach((b) => {
        b.onclick = () => {
          state.studentsSubTab = b.dataset.stuSubtab;
          if (window.NP_V35?.scrollToTopInstant) window.NP_V35.scrollToTopInstant();
          renderStudentManager(container);
        };
      });
      const rBtn = document.getElementById('btn-school-roster');
      if (rBtn && NP.Roster) {
        rBtn.onclick = () => NP.Roster.openSchoolRosterModal(async () => {
          await loadTeacherStudentsData();
          renderStudentManager(document.getElementById('teacher-main'));
        });
      }
      const mount = document.getElementById('v54-gradebook-mount');
      if (NP.Modules.gradebook?.render) {
        NP.Modules.gradebook.render(mount, state.selectedClassId);
      } else {
        mount.innerHTML = `<div class="card"><div class="empty-state"><h3>Đang tải mô-đun Sổ điểm...</h3><p>Hãy tải lại trang nếu tệp <code>module-gradebook.js</code> chưa nạp kịp.</p></div></div>`;
      }
      return;
    }

    container.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">Lớp học &amp; Học sinh</h1>
          <p class="page-sub" id="stu-page-sub"></p>
        </div>
        <div class="toolbar-right">
          ${NP.Roster ? `<button class="btn btn-primary btn-sm" id="btn-school-roster">${NP.icon('cloudCheck', 'ico-sm')} Danh bạ trường</button>` : ''}
          <button class="btn btn-outline btn-sm" id="btn-import-excel">${NP.icon('upload', 'ico-sm')} Nhập Excel</button>
          <button class="btn btn-soft btn-sm" id="btn-export-accounts">${NP.icon('download', 'ico-sm')} Xuất Excel</button>
          <button class="btn btn-outline btn-sm" id="btn-add-student">${NP.icon('plus', 'ico-sm')} Thêm HS</button>
        </div>
      </div>
      ${tabsHtml}

      <div class="stats-grid">
        <div class="stat-card"><div class="stat-ico teal">${NP.icon('users', 'ico-lg')}</div><div><div class="stat-num">${active.length}</div><div class="stat-label">Học sinh hoạt động</div></div></div>
        <div class="stat-card"><div class="stat-ico success">${NP.icon('qr', 'ico-lg')}</div><div><div class="stat-num">${withSbd}</div><div class="stat-label">Đã có SBD 8 số</div></div></div>
        <div class="stat-card"><div class="stat-ico warm">${NP.icon('shield', 'ico-lg')}</div><div><div class="stat-num">${changed}</div><div class="stat-label">Đổi mật khẩu mạnh</div></div></div>
        <div class="stat-card"><div class="stat-ico danger">${NP.icon('lock', 'ico-lg')}</div><div><div class="stat-num">${locked}</div><div class="stat-label">Đang khóa</div></div></div>
      </div>

      <div id="v47-grade-zone"></div>

      <div class="card">
        <div class="card-header" style="gap:8px;">
          <div class="toolbar-left" style="flex:1; gap:7px;">
            <select id="stu-quick-class" class="form-control" style="width:auto; min-width:142px; max-width:190px; font-weight:700;"></select>
            <div class="input-with-icon search-box" style="flex:1; min-width:190px;">
              <span class="left-ico">${NP.icon('search', 'ico-sm')}</span>
              <input id="stu-search" class="form-control has-left" value="${NP.esc(state.searchQuery)}" placeholder="Gõ/nói tên HS, tên lớp (12B1), SBD hoặc mã vnEdu..." />
            </div>
            <label style="display:inline-flex; align-items:center; gap:5px; font-size:12px; color:var(--text-sub); cursor:pointer; white-space:nowrap;">
              <input type="checkbox" id="chk-show-archived" ${state.showArchived ? 'checked' : ''} style="accent-color:var(--primary);" /> Lưu trữ
            </label>
          </div>
          <div id="stu-count-label" style="font-size:12px; color:var(--text-sub); white-space:nowrap;"></div>
        </div>
        <div class="table-wrap"><table class="data-table"><thead><tr><th style="width:48px;">STT</th><th>Mã vnEdu</th><th>SBD (8 số)</th><th>Họ và tên</th><th>Lớp</th><th>Ngày sinh</th><th>Mã PIN</th><th style="text-align:center; width:76px;">Trạng thái</th><th style="text-align:right;">Thao tác</th></tr></thead><tbody id="stu-table-body"></tbody></table></div>
      </div>`;

    container.querySelectorAll('[data-stu-subtab]').forEach((b) => {
      b.onclick = () => { state.studentsSubTab = b.dataset.stuSubtab; if (window.NP_V35?.scrollToTopInstant) window.NP_V35.scrollToTopInstant(); renderStudentManager(container); };
    });
    renderGradeZoneInPlace();
    renderStudentTableRows();

    const rosterBtn = document.getElementById('btn-school-roster');
    if (rosterBtn && NP.Roster) {
      rosterBtn.onclick = () => NP.Roster.openSchoolRosterModal(async () => {
        await loadTeacherStudentsData();
        renderStudentManager(document.getElementById('teacher-main'));
      });
    }

    const qClsSel = document.getElementById('stu-quick-class');
    if (qClsSel) qClsSel.onchange = (e) => {
      state.selectedClassId = e.target.value;
      state.showAllStudents = false;
      renderGradeZoneInPlace();
      renderStudentTableRows();
    };

    document.getElementById('stu-search').oninput = (e) => {
      state.searchQuery = e.target.value;
      renderStudentTableRows();
    };
    document.getElementById('chk-show-archived').onchange = async (e) => { state.showArchived = e.target.checked; await loadTeacherStudentsData(); renderStudentManager(container); };
    document.getElementById('btn-add-student').onclick = () => openStudentFormModal(null);
    document.getElementById('btn-import-excel').onclick = () => openExcelImportModal();
    document.getElementById('btn-export-accounts').onclick = () => {
      const curC = state.classes.find((c) => c.id === state.selectedClassId);
      exportStudentListExcel(getFilteredStudents(), curC ? curC.code : 'TatCaLop');
    };
  }

  async function handleStudentRowAction(stu, action) {
    if (action === 'edit') return openStudentFormModal(stu);
    if (action === 'set_pin') return openSetCustomPinModal(stu);
    if (action === 'reset_dob' && !confirm(`Reset mật khẩu ${stu.full_name} về ${stu.dob_text.replace(/\//g, '')}?`)) return;
    if (action === 'lock' && !confirm(`Khóa tài khoản ${stu.full_name}?`)) return;
    if (action === 'delete' && !confirm(`Xóa tài khoản ${stu.full_name}?`)) return;
    try {
      const res = await NP.rpc('rpc_teacher_manage_student_account', { p_token: state.session.token, p_student_id: stu.id, p_action: action, p_new_pin: null });
      if (action === 'reset_dob') savePinToVault(STU_PIN_VAULT_KEY, stu.id, '');
      NP.toast(res.message || 'Thành công.', 'success');
      await loadTeacherStudentsData(); renderStudentManager(document.getElementById('teacher-main'));
    } catch (err) { NP.toast(err.message, 'error'); }
  }

  function openStudentFormModal(stu) {
    const isEdit = !!stu;
    if (!isEdit && !state.classes.length) {
      NP.toast('Chưa có lớp học. Hãy đồng bộ từ Danh bạ Trường hoặc nhập Excel trước.', 'warn');
      return NP.Roster ? NP.Roster.openSchoolRosterModal(async () => { await loadTeacherStudentsData(); renderStudentManager(document.getElementById('teacher-main')); }) : openExcelImportModal();
    }
    const defCid = stu ? stu.class_id : (state.selectedClassId !== 'all' ? state.selectedClassId : (state.classes[0]?.id || ''));
    const curSbd = stu ? getStudentSbd(stu) : '';
    NP.openModal({
      title: isEdit ? `Sửa: ${stu.full_name}` : 'Thêm học sinh mới', icon: isEdit ? 'edit' : 'plus',
      bodyHtml: `<div id="sf-err" class="info-banner danger" style="display:none;"></div>
        <div class="form-grid-2">
          <div class="form-group"><label class="form-label">Lớp *</label><select id="sf-class" class="form-control">${state.classes.map((c) => `<option value="${c.id}" ${c.id === defCid ? 'selected' : ''}>Lớp ${NP.esc(c.code)}</option>`).join('')}</select></div>
          <div class="form-group"><label class="form-label">STT sổ điểm</label><input id="sf-order" class="form-control" type="number" min="1" value="${stu ? stu.order_index : ''}" /></div>
        </div>
        <div class="form-grid-2">
          <div class="form-group"><label class="form-label">Mã vnEdu (10 số) *</label><input id="sf-vnedu" class="form-control code-mono" value="${NP.esc(stu?.vnedu_code || '')}" /></div>
          <div class="form-group"><label class="form-label">Số báo danh (8 số)</label><input id="sf-sbd" class="form-control code-mono" maxlength="8" inputmode="numeric" value="${NP.esc(curSbd)}" placeholder="VD: 12000007" /></div>
        </div>
        <div class="form-grid-3">
          <div class="form-group"><label class="form-label">Họ đệm *</label><input id="sf-last" class="form-control" value="${NP.esc(stu?.last_name || '')}" /></div>
          <div class="form-group"><label class="form-label">Tên *</label><input id="sf-first" class="form-control" value="${NP.esc(stu?.first_name || '')}" /></div>
          <div class="form-group"><label class="form-label">Ngày sinh *</label><input id="sf-dob" class="form-control" value="${NP.esc(stu?.dob_text || '')}" placeholder="17/09/2009" /></div>
        </div>`,
      footerHtml: `<button class="btn btn-outline btn-sm" onclick="window.NP.closeModal()">Hủy</button><button class="btn btn-primary btn-sm" id="sf-save">${isEdit ? 'Lưu thay đổi' : 'Tạo học sinh'}</button>`
    });
    document.getElementById('sf-save').onclick = async () => {
      try {
        const res = await NP.rpc('rpc_teacher_upsert_student', {
          p_token: state.session.token,
          p_payload: {
            id: stu ? stu.id : null,
            class_id: document.getElementById('sf-class').value,
            order_index: document.getElementById('sf-order').value || null,
            vnedu_code: document.getElementById('sf-vnedu').value.trim(),
            exam_sbd: document.getElementById('sf-sbd').value.replace(/\D/g, '').trim(),
            last_name: document.getElementById('sf-last').value.trim(),
            first_name: document.getElementById('sf-first').value.trim(),
            dob_text: document.getElementById('sf-dob').value.trim()
          }
        });
        NP.closeModal(); NP.toast(isEdit ? 'Đã cập nhật.' : `Đã thêm! PIN: ${res.default_pin}`, 'success');
        await loadTeacherStudentsData(); renderStudentManager(document.getElementById('teacher-main'));
      } catch (err) {
        const el = document.getElementById('sf-err'); el.innerHTML = `${NP.icon('alert', 'ico-sm')}<div>${NP.esc(err.message)}</div>`; el.style.display = 'flex';
      }
    };
  }

  function openSetCustomPinModal(stu) {
    NP.openModal({
      title: `Đổi PIN: ${stu.full_name}`, icon: 'key',
      bodyHtml: `<div id="spin-err" class="info-banner danger" style="display:none;"></div><div class="form-group"><label class="form-label">Mật khẩu mới (6–12 ký tự)</label><input id="spin-val" class="form-control" maxlength="12" /></div>`,
      footerHtml: `<button class="btn btn-outline btn-sm" onclick="window.NP.closeModal()">Hủy</button><button class="btn btn-primary btn-sm" id="spin-save">Lưu</button>`
    });
    document.getElementById('spin-save').onclick = async () => {
      try {
        const npin = document.getElementById('spin-val').value.trim();
        const res = await NP.rpc('rpc_teacher_manage_student_account', { p_token: state.session.token, p_student_id: stu.id, p_action: 'set_pin', p_new_pin: npin });
        savePinToVault(STU_PIN_VAULT_KEY, stu.id, npin);
        NP.closeModal(); NP.toast(res.message, 'success');
        await loadTeacherStudentsData(); renderStudentManager(document.getElementById('teacher-main'));
      } catch (err) { const el = document.getElementById('spin-err'); el.textContent = err.message; el.style.display = 'flex'; }
    };
  }

  function openExcelImportModal() {
    let parsedSheets = [];
    const isAdmin = state.session?.user?.teacher_role === 'super_admin';
    NP.openModal({
      title: 'Nhập hàng loạt lớp & học sinh (Excel vnEdu / Có SBD)', icon: 'upload', size: 'lg',
      bodyHtml: `<div class="info-banner teal">${NP.icon('fileText', 'ico-sm')}<div>Hỗ trợ cả file Excel vnEdu chuẩn (<code>.xls</code>) lẫn file tổng hợp có thêm cột <strong>Số báo danh (8 số)</strong>. Tự giữ đúng STT gốc và PIN mặc định <code>ddmmyyyy</code>.</div></div>
        <div class="form-group"><input id="excel-file-inp" class="form-control" type="file" accept=".xls,.xlsx" /></div>
        <label class="switch-row" style="margin-bottom:10px;">
          <span><strong>Đồng thời cập nhật lên Danh bạ Trường dùng chung</strong> (GV cùng trường đồng bộ 1 chạm)</span>
          <input type="checkbox" id="chk-also-roster" ${isAdmin ? 'checked' : ''} />
        </label>
        <div id="excel-preview-area"></div>`,
      footerHtml: `<button class="btn btn-outline btn-sm" onclick="window.NP.closeModal()">Đóng</button><button class="btn btn-primary btn-sm" id="btn-run-excel-import" disabled>Nạp lớp đã chọn</button>`
    });
    document.getElementById('excel-file-inp').onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return;
      const pv = document.getElementById('excel-preview-area'), btn = document.getElementById('btn-run-excel-import');
      try {
        if (NP.Roster && typeof NP.Roster.parseExcelRosterFile === 'function') {
          const parsed = await NP.Roster.parseExcelRosterFile(f);
          parsedSheets = parsed.sheets || [];
        } else {
          if (typeof window.XLSX === 'undefined') throw new Error('Thư viện Excel đang tải.');
          const wb = window.XLSX.read(await f.arrayBuffer(), { type: 'array' });
          parsedSheets = [];
          wb.SheetNames.forEach((sn) => {
            const rows = window.XLSX.utils.sheet_to_json(wb.Sheets[sn], { header: 1, raw: false, defval: '' });
            let gvcn = ''; const list = [];
            rows.forEach((r) => {
              if (!Array.isArray(r)) return;
              for (const c of r) { const t = String(c || '').trim(); if (t.toUpperCase().includes('GIÁO VIÊN CHỦ NHIỆM')) gvcn = t.split(':').slice(1).join(':').trim(); }
              const stt = parseInt(String(r[0] ?? '').trim(), 10), ma = String(r[1] ?? '').replace(/\.0$/, '').trim(), ho = String(r[2] ?? '').trim(), ten = String(r[3] ?? '').trim(), dob = String(r[4] ?? '').trim();
              if (!isNaN(stt) && stt > 0 && /^\d{6,}$/.test(ma) && ten) list.push({ order_index: stt, class_code: sn.trim().toUpperCase(), vnedu_code: ma, exam_sbd: '', last_name: ho, first_name: ten, dob_text: dob, homeroom_teacher: gvcn });
            });
            if (list.length) parsedSheets.push({ code: sn.trim().toUpperCase(), homeroom_teacher: gvcn, students: list });
          });
        }
        if (!parsedSheets.length) { pv.innerHTML = `<div class="info-banner danger">Không tìm thấy bảng học sinh hợp lệ.</div>`; btn.disabled = true; return; }
        pv.innerHTML = `<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px; flex-wrap:wrap; gap:6px;"><strong>Tìm thấy ${parsedSheets.length} lớp:</strong><div style="display:flex; gap:6px;"><button type="button" class="btn btn-outline btn-sm" id="p-all">Chọn hết</button><button type="button" class="btn btn-outline btn-sm" id="p-none">Bỏ chọn</button></div></div>
          <div class="sheet-pick-grid">${parsedSheets.map((sh, i) => {
            const sbdCnt = sh.students.filter((x) => x.exam_sbd && x.exam_sbd.length >= 6).length;
            return `<label class="sheet-pick-item selected"><input type="checkbox" class="sheet-chk" value="${i}" checked /><div><strong>Lớp ${NP.esc(sh.code)}</strong><div style="font-size:11.5px; color:var(--text-sub);">${sh.students.length} HS${sbdCnt ? ` • ${sbdCnt} SBD` : ''}</div></div></label>`;
          }).join('')}</div>
          <div id="excel-progress" style="margin-top:10px; font-size:13px; color:var(--primary-hover); font-weight:700;"></div>`;
        const sync = () => { let c = 0; pv.querySelectorAll('.sheet-chk').forEach((k) => { k.closest('label').classList.toggle('selected', k.checked); if (k.checked) c++; }); btn.disabled = c === 0; };
        pv.querySelectorAll('.sheet-chk').forEach((k) => { k.onchange = sync; });
        document.getElementById('p-all').onclick = () => { pv.querySelectorAll('.sheet-chk').forEach((k) => { k.checked = true; }); sync(); };
        document.getElementById('p-none').onclick = () => { pv.querySelectorAll('.sheet-chk').forEach((k) => { k.checked = false; }); sync(); };
        sync();
      } catch (err) {
        pv.innerHTML = `<div class="info-banner danger">${NP.esc(err.message)}</div>`;
        btn.disabled = true;
      }
    };
    document.getElementById('btn-run-excel-import').onclick = async () => {
      const sel = [...document.querySelectorAll('.sheet-chk:checked')].map((k) => parsedSheets[Number(k.value)]);
      const alsoRoster = !!document.getElementById('chk-also-roster')?.checked;
      const btn = document.getElementById('btn-run-excel-import'), prog = document.getElementById('excel-progress');
      btn.disabled = true; btn.innerHTML = `<span class="spinner-sm"></span> Đang nạp...`;
      let tot = 0;
      try {
        for (let i = 0; i < sel.length; i++) {
          prog.textContent = `Đang nạp lớp ${sel[i].code} (${i + 1}/${sel.length})...`;
          const res = await NP.rpc('rpc_teacher_bulk_import_students', {
            p_token: state.session.token,
            p_class_code: sel[i].code,
            p_homeroom_teacher: sel[i].homeroom_teacher,
            p_students: sel[i].students
          });
          tot += res.imported_count || 0;
        }
        if (alsoRoster) {
          const allFlat = sel.flatMap((sh) => sh.students);
          for (let i = 0; i < allFlat.length; i += 200) {
            prog.textContent = `Đang cập nhật Danh bạ Trường (${Math.min(i + 200, allFlat.length)}/${allFlat.length})...`;
            await NP.rpc('rpc_school_roster_upsert_bulk', {
              p_token: state.session.token,
              p_students: allFlat.slice(i, i + 200),
              p_sbd_only: false
            }).catch(() => {});
          }
          if (NP.Roster) await NP.Roster.syncFromCloud(true).catch(() => {});
        }
        NP.closeModal(); NP.toast(`Đã nạp ${tot} học sinh từ ${sel.length} lớp!`, 'success');
        await loadTeacherStudentsData(); renderStudentManager(document.getElementById('teacher-main'));
      } catch (err) { NP.toast(err.message, 'error'); btn.disabled = false; btn.textContent = 'Nạp lớp đã chọn'; }
    };
  }

  function exportStudentListExcel(list, suffix) {
    if (typeof window.XLSX === 'undefined') return NP.toast('Thư viện Excel đang tải.', 'warn');
    const rows = list.map((s) => ({
      'STT': s.order_index,
      'Mã vnEdu': s.vnedu_code,
      '8 số cuối vnEdu': String(s.vnedu_code || '').slice(-8),
      'Số báo danh (8 số)': getStudentSbd(s),
      'Họ đệm': s.last_name,
      'Tên': s.first_name,
      'Lớp': s.class_code,
      'Ngày sinh': s.dob_text,
      'PIN mặc định': s.dob_text.replace(/\//g, '')
    }));
    const wb = window.XLSX.utils.book_new();
    window.XLSX.utils.book_append_sheet(wb, window.XLSX.utils.json_to_sheet(rows), suffix.slice(0, 31));
    window.XLSX.writeFile(wb, `DanhSachHS_${suffix}.xlsx`);
    NP.toast('Đã xuất Excel (đủ Mã vnEdu & SBD 8 số)!', 'success');
  }

  // ===================================================================
  // 5. SUPER ADMIN: QUẢN LÝ GIÁO VIÊN TOÀN QUYỀN (THÊM/SỬA/XÓA/KHÓA/XEM & RESET PIN)
  // ===================================================================
  function openAdminTeacherFormModal(teacher, onDone) {
    const isEdit = !!teacher;
    const genPin6 = () => String(Math.floor(100000 + Math.random() * 900000));
    NP.openModal({
      title: isEdit ? `Sửa giáo viên — ${teacher.full_name}` : 'Thêm giáo viên mới',
      icon: isEdit ? 'edit' : 'userPlus',
      bodyHtml: `
        <div id="adm-tf-err" class="info-banner danger" style="display:none;"></div>
        <div class="form-group"><label class="form-label">Họ và tên *</label><input id="adm-tf-name" class="form-control" value="${NP.esc(teacher?.full_name || '')}" placeholder="VD: Trần Thị B" /></div>
        <div class="form-grid-2">
          <div class="form-group"><label class="form-label">Số điện thoại *</label><input id="adm-tf-phone" class="form-control" type="tel" inputmode="numeric" value="${NP.esc(teacher?.phone || '')}" placeholder="09xxxxxxxx" /></div>
          <div class="form-group"><label class="form-label">Tên đăng nhập *</label><input id="adm-tf-user" class="form-control code-mono" value="${NP.esc(teacher?.username || teacher?.email || '')}" placeholder="SĐT hoặc tên ngắn" /></div>
        </div>
        <div class="form-grid-2">
          <div class="form-group"><label class="form-label">Môn giảng dạy</label><select id="adm-tf-sub" class="form-control">${(() => { const curS = teacher?.subject_specialty || 'Vật lí'; const opts = NP.PRESETS.SUBJECTS.includes(curS) ? NP.PRESETS.SUBJECTS : [curS, ...NP.PRESETS.SUBJECTS]; return opts.map((s) => `<option value="${NP.esc(s)}" ${s === curS ? 'selected' : ''}>${NP.esc(s)}</option>`).join(''); })()}</select></div>
          <div class="form-group"><label class="form-label">Cơ sở giáo dục (tự viết HOA)</label><input id="adm-tf-school" class="form-control" value="${NP.esc(NP.normalizeSchoolName(teacher?.school_name || NP.CONFIG.SCHOOL_NAME))}" placeholder="Gõ cvaa, cva..." /></div>
        </div>
        ${!isEdit ? `<div class="form-group"><label class="form-label">Mật khẩu đăng nhập (6–12 ký tự) *</label><div style="display:flex; gap:7px;"><input id="adm-tf-pin" class="form-control code-mono" maxlength="12" value="${genPin6()}" style="font-weight:800;" /><button type="button" class="btn btn-soft btn-sm" id="adm-tf-gen">${NP.icon('refresh', 'ico-sm')} Tạo 6 số</button></div></div>` : ''}`,
      footerHtml: `<button type="button" class="btn btn-outline btn-sm" onclick="window.NP.closeModal()">Hủy</button><button type="button" class="btn btn-primary btn-sm" id="adm-tf-save">${NP.icon('save', 'ico-sm')} ${isEdit ? 'Lưu thay đổi' : 'Tạo & Kích hoạt ngay'}</button>`
    });
    const phI = document.getElementById('adm-tf-phone'), usI = document.getElementById('adm-tf-user'), scI = document.getElementById('adm-tf-school');
    phI.onblur = () => { if (!usI.value.trim() && phI.value.trim()) usI.value = phI.value.replace(/\D/g, ''); };
    scI.onblur = () => { if (scI.value.trim()) scI.value = NP.normalizeSchoolName(scI.value); };
    const gBtn = document.getElementById('adm-tf-gen'); if (gBtn) gBtn.onclick = () => { document.getElementById('adm-tf-pin').value = genPin6(); };
    document.getElementById('adm-tf-save').onclick = async () => {
      const errEl = document.getElementById('adm-tf-err'); errEl.style.display = 'none';
      const fullName = document.getElementById('adm-tf-name').value.trim(), phone = phI.value.replace(/\s+/g, '').trim();
      const username = usI.value.trim().toLowerCase().replace(/\s+/g, ''), schoolNorm = NP.normalizeSchoolName(scI.value);
      const subject = document.getElementById('adm-tf-sub').value.trim() || 'Vật lí', pin = isEdit ? '' : (document.getElementById('adm-tf-pin')?.value || '').trim();
      if (!fullName || !username) { errEl.textContent = 'Nhập đầy đủ Họ tên và Tên đăng nhập.'; errEl.style.display = 'flex'; return; }
      if (!isEdit && !NP.checkSimplePin(pin).valid) { errEl.textContent = 'Mật khẩu cần từ 6–12 ký tự (không để dấu cách ở đầu/cuối).'; errEl.style.display = 'flex'; return; }
      const btn = document.getElementById('adm-tf-save'); btn.disabled = true; btn.innerHTML = `<span class="spinner-sm"></span> Đang lưu...`;
      try {
        const res = await NP.rpc('rpc_admin_manage_teacher', {
          p_token: state.session.token, p_teacher_id: isEdit ? teacher.id : state.session.user.id,
          p_action: isEdit ? 'edit_teacher' : 'create_teacher',
          p_value: JSON.stringify({ full_name: fullName, phone, username, school_name: schoolNorm, subject_specialty: subject, pin })
        });
        if (!isEdit && res?.teacher_id) savePinToVault(ADMIN_PIN_VAULT_KEY, res.teacher_id, pin);
        NP.closeModal(); NP.toast(res.message || (isEdit ? 'Đã cập nhật giáo viên!' : `Đã tạo tài khoản! PIN: ${pin}`), 'success');
        if (typeof onDone === 'function') onDone();
      } catch (err) { errEl.textContent = err.message; errEl.style.display = 'flex'; btn.disabled = false; btn.textContent = isEdit ? 'Lưu thay đổi' : 'Tạo & Kích hoạt ngay'; }
    };
  }

  function openAdminResetTeacherPinModal(teacher, onDone) {
    const genPin6 = () => String(Math.floor(100000 + Math.random() * 900000));
    NP.openModal({
      title: `Reset Mã PIN — ${teacher.full_name}`, icon: 'key',
      bodyHtml: `
        <div class="info-banner teal" style="margin-bottom:10px;">${NP.icon('shield', 'ico-sm')}<div>Đặt mật khẩu mới (<strong>6–12 ký tự</strong>, cho phép mọi ký tự) cho <strong>${NP.esc(teacher.full_name)}</strong>.</div></div>
        <div class="form-group"><label class="form-label">Mật khẩu mới (6–12 ký tự)</label><div style="display:flex; gap:7px;"><input id="adm-rpin-val" class="form-control code-mono" value="${genPin6()}" minlength="6" maxlength="12" style="font-size:16px; font-weight:900; letter-spacing:0.08em;" /><button type="button" class="btn btn-soft btn-sm" id="adm-rpin-gen">${NP.icon('refresh', 'ico-sm')} 6 số mới</button></div></div>`,
      footerHtml: `<button type="button" class="btn btn-outline btn-sm" onclick="window.NP.closeModal()">Hủy</button><button type="button" class="btn btn-primary btn-sm" id="adm-rpin-save">${NP.icon('check', 'ico-sm')} Lưu &amp; Chép PIN</button>`
    });
    document.getElementById('adm-rpin-gen').onclick = () => { document.getElementById('adm-rpin-val').value = genPin6(); };
    document.getElementById('adm-rpin-save').onclick = async () => {
      const val = document.getElementById('adm-rpin-val').value.trim();
      if (!NP.checkSimplePin(val).valid) return NP.toast('Mật khẩu cần từ 6–12 ký tự (không để dấu cách ở đầu/cuối).', 'warn');
      const btn = document.getElementById('adm-rpin-save'); btn.disabled = true; btn.innerHTML = `<span class="spinner-sm"></span> Đang lưu...`;
      try {
        await NP.rpc('rpc_admin_manage_teacher', { p_token: state.session.token, p_teacher_id: teacher.id, p_action: 'reset_password', p_value: val });
        savePinToVault(ADMIN_PIN_VAULT_KEY, teacher.id, val);
        try { await navigator.clipboard.writeText(val); } catch (e) {}
        NP.closeModal(); NP.toast(`Đã cấp PIN mới: ${val} (đã sao chép)!`, 'success');
        if (typeof onDone === 'function') onDone();
      } catch (err) { NP.toast(err.message, 'error'); btn.disabled = false; btn.textContent = 'Lưu & Chép PIN'; }
    };
  }

  function openAdminEditPinNoteModal(teacher, onDone) {
    const cur = getPinVault(ADMIN_PIN_VAULT_KEY)[teacher.id] || teacher.plain_pin || teacher.pin_display || '';
    NP.openModal({
      title: `Ghi chú Mã PIN — ${teacher.full_name}`, icon: 'key',
      bodyHtml: `<div class="form-group"><label class="form-label">Mã PIN lưu hiển thị (trên thiết bị Admin)</label><input id="adm-note-pin" class="form-control code-mono" value="${NP.esc(cur)}" placeholder="Nhập mã PIN..." /></div>`,
      footerHtml: `<button type="button" class="btn btn-outline btn-sm" onclick="window.NP.closeModal()">Đóng</button><button type="button" class="btn btn-primary btn-sm" id="adm-note-save">Lưu hiển thị</button>`
    });
    document.getElementById('adm-note-save').onclick = () => {
      savePinToVault(ADMIN_PIN_VAULT_KEY, teacher.id, document.getElementById('adm-note-pin').value.trim());
      NP.closeModal(); NP.toast('Đã cập nhật hiển thị PIN!', 'success'); if (typeof onDone === 'function') onDone();
    };
  }

  async function renderAdminTeachersView(container) {
    if (!state.adminTeachers.length) container.innerHTML = `<div class="card"><div class="empty-state"><div class="spinner-ring" style="margin:0 auto;"></div></div></div>`;
    try {
      await loadAdminPendingBadge();
      const list = state.adminTeachers, pinVault = getPinVault(ADMIN_PIN_VAULT_KEY);
      const pend = list.filter((t) => t.approval_status === 'pending').length;
      const act = list.filter((t) => t.approval_status === 'approved' && t.is_active).length;

      container.innerHTML = `
        <div class="page-header">
          <div><h1 class="page-title">Quản lý giáo viên</h1><p class="page-sub">Thêm, sửa, duyệt, khóa, xóa tài khoản và xem/cấp lại mã PIN giáo viên.</p></div>
          <div class="toolbar-right">
            <button class="btn btn-primary btn-sm" id="btn-adm-add">${NP.icon('userPlus', 'ico-sm')} Thêm GV</button>
            <button class="btn btn-outline btn-sm" id="btn-adm-ref">${NP.icon('refresh', 'ico-sm')} Làm mới</button>
          </div>
        </div>
        <div class="stats-grid v4-stats-3">
          <div class="stat-card"><div class="stat-ico warm">${NP.icon('clock', 'ico-lg')}</div><div><div class="stat-num">${pend}</div><div class="stat-label">Chờ phê duyệt</div></div></div>
          <div class="stat-card"><div class="stat-ico success">${NP.icon('check', 'ico-lg')}</div><div><div class="stat-num">${act}</div><div class="stat-label">Đang hoạt động</div></div></div>
          <div class="stat-card"><div class="stat-ico teal">${NP.icon('users', 'ico-lg')}</div><div><div class="stat-num">${list.length}</div><div class="stat-label">Tổng giáo viên</div></div></div>
        </div>
        <div class="card"><div class="table-wrap"><table class="data-table">
          <thead><tr><th>Giáo viên / Cơ sở giáo dục</th><th>SĐT / Tài khoản</th><th>Môn &amp; Dữ liệu</th><th>Mã PIN</th><th style="text-align:center; width:72px;">TT</th><th style="text-align:right;">Thao tác</th></tr></thead>
          <tbody>${list.map((t) => {
            const isMe = t.id === state.session.user.id;
            const pinShown = t.plain_pin || t.pin_display || t.pin_hint || pinVault[t.id] || '';
            const schoolFmt = NP.normalizeSchoolName(t.school_name || '');
            const stDot = t.approval_status === 'pending' ? statusDotHtml('amber', 'Chờ phê duyệt') : t.approval_status === 'rejected' ? statusDotHtml('red', 'Đã từ chối') : !t.is_active ? statusDotHtml('red', 'Đã khóa') : statusDotHtml('green', 'Hoạt động');
            const roleBadge = t.role === 'super_admin' ? '<span class="badge badge-teal" style="font-size:11px;">ADMIN</span>' : `<span class="badge badge-gray" style="font-size:11px;">${NP.esc(t.subject_specialty || 'Giáo viên')}</span>`;
            const pinHtml = pinShown
              ? `<div style="display:inline-flex; align-items:center; gap:4px;"><button type="button" class="v49-pin-pill is-copy" data-pin-val="${NP.esc(pinShown)}" data-pin-revealed="0" title="Bấm sao chép">••••••</button><button type="button" class="v49-ico-btn is-teal" style="width:27px; height:27px;" data-pin-eye="1" title="Hiện / Ẩn mã PIN">${NP.icon('eye', 'ico-sm')}</button></div>`
              : `<button type="button" class="v49-pin-pill is-private" data-pin-act="${isMe ? 'note' : 'reset'}" data-tid="${t.id}" title="${isMe ? 'Ghi chú PIN' : 'Reset & hiện mã PIN'}">${isMe ? 'Ghi chú' : 'Cấp PIN'}</button>`;
            const actionBtns = isMe
              ? `<div class="v49-act-row"><button type="button" class="v49-ico-btn is-blue" data-adm="edit" data-tid="${t.id}" title="Sửa thông tin">${NP.icon('edit', 'ico-sm')}</button><button type="button" class="v49-ico-btn is-teal" data-adm="self_cpw" data-tid="${t.id}" title="Đổi mật khẩu">${NP.icon('key', 'ico-sm')}</button></div>`
              : `<div class="v49-act-row">
                  ${t.approval_status !== 'approved' ? `<button type="button" class="v49-ico-btn is-green" data-adm="approve" data-tid="${t.id}" title="Phê duyệt">${NP.icon('check', 'ico-sm')}</button>` : ''}
                  ${t.approval_status === 'pending' ? `<button type="button" class="v49-ico-btn is-red" data-adm="reject" data-tid="${t.id}" title="Từ chối">${NP.icon('x', 'ico-sm')}</button>` : ''}
                  <button type="button" class="v49-ico-btn is-blue" data-adm="edit" data-tid="${t.id}" title="Sửa thông tin">${NP.icon('edit', 'ico-sm')}</button>
                  <button type="button" class="v49-ico-btn is-teal" data-adm="reset_password" data-tid="${t.id}" title="Reset Mã PIN">${NP.icon('key', 'ico-sm')}</button>
                  ${t.approval_status === 'approved' ? `<button type="button" class="v49-ico-btn ${t.is_active ? 'is-amber' : 'is-green'}" data-adm="${t.is_active ? 'lock' : 'unlock'}" data-tid="${t.id}" title="${t.is_active ? 'Khóa' : 'Mở khóa'}">${NP.icon(t.is_active ? 'lock' : 'unlock', 'ico-sm')}</button>` : ''}
                  <button type="button" class="v49-ico-btn is-red" data-adm="delete" data-tid="${t.id}" title="Xóa tài khoản">${NP.icon('trash', 'ico-sm')}</button>
                </div>`;
            return `<tr class="${!t.is_active || t.approval_status === 'rejected' ? 'row-locked' : ''}">
              <td><div style="font-weight:800; color:var(--text-main);">${NP.esc(t.full_name)}</div><div style="font-size:11.5px; color:var(--text-sub); font-weight:700;">${NP.esc(schoolFmt)}</div></td>
              <td style="font-size:12.5px;"><div class="code-mono" style="font-weight:800;">${NP.esc(t.phone || '—')}</div><div style="color:var(--text-muted); font-size:11.8px;">${NP.esc(t.username || t.email || '')}</div></td>
              <td style="font-size:12px;"><div>${roleBadge}</div><div style="color:var(--text-sub); margin-top:3px;">${t.class_count} lớp • ${t.student_count} HS • ${t.exam_count} đề</div></td>
              <td>${pinHtml}</td>
              <td style="text-align:center;">${stDot}</td>
              <td style="text-align:right;">${actionBtns}</td>
            </tr>`;
          }).join('')}</tbody>
        </table></div></div>`;

      document.getElementById('btn-adm-ref').onclick = () => renderAdminTeachersView(container);
      document.getElementById('btn-adm-add').onclick = () => openAdminTeacherFormModal(null, () => renderAdminTeachersView(container));
      container.querySelectorAll('[data-pin-eye]').forEach((eyeBtn) => {
        eyeBtn.onclick = () => {
          const pill = eyeBtn.previousElementSibling; if (!pill) return;
          const isRev = pill.dataset.pinRevealed === '1';
          pill.dataset.pinRevealed = isRev ? '0' : '1';
          pill.textContent = isRev ? '••••••' : pill.dataset.pinVal;
          eyeBtn.innerHTML = NP.icon(isRev ? 'eye' : 'eyeOff', 'ico-sm');
        };
      });
      container.querySelectorAll('[data-pin-val]').forEach((b) => {
        b.onclick = async () => { try { await navigator.clipboard.writeText(b.dataset.pinVal); NP.toast(`Đã sao chép mã PIN: ${b.dataset.pinVal}`, 'success'); } catch (e) { NP.toast(`Mã PIN: ${b.dataset.pinVal}`, 'info'); } };
      });
      container.querySelectorAll('[data-pin-act]').forEach((b) => {
        b.onclick = () => {
          const tObj = list.find((x) => x.id === b.dataset.tid); if (!tObj) return;
          if (b.dataset.pinAct === 'note') openAdminEditPinNoteModal(tObj, () => renderAdminTeachersView(container));
          else openAdminResetTeacherPinModal(tObj, () => renderAdminTeachersView(container));
        };
      });
      container.querySelectorAll('[data-adm]').forEach((b) => {
        b.onclick = async () => {
          const act = b.dataset.adm, tid = b.dataset.tid, tObj = list.find((x) => x.id === tid); if (!tObj) return;
          if (act === 'self_cpw') return openChangePasswordModal(false);
          if (act === 'edit') return openAdminTeacherFormModal(tObj, () => renderAdminTeachersView(container));
          if (act === 'reset_password') return openAdminResetTeacherPinModal(tObj, () => renderAdminTeachersView(container));
          if (act === 'delete' && !confirm(`Xóa vĩnh viễn giáo viên ${tObj.full_name} và toàn bộ dữ liệu của họ?`)) return;
          if (act === 'lock' && !confirm(`Khóa tài khoản giáo viên ${tObj.full_name}?`)) return;
          try {
            const res = await NP.rpc('rpc_admin_manage_teacher', { p_token: state.session.token, p_teacher_id: tid, p_action: act, p_value: null });
            NP.toast(res.message || 'Đã cập nhật.', 'success'); renderAdminTeachersView(container);
          } catch (err) { NP.toast(err.message, 'error'); }
        };
      });
    } catch (err) {
      const ce = NP.classifyError ? NP.classifyError(err, 'Chưa tải được danh sách Giáo viên') : { kind: 'other', title: 'Chưa tải được danh sách Giáo viên', detail: err.message };
      container.innerHTML = `<div class="card"><div class="empty-state" style="padding:26px 14px;">
        <div class="empty-ico">${NP.icon('alert', 'ico-lg')}</div>
        <h3>${NP.esc(ce.title)}</h3>
        <p style="max-width:440px; margin:6px auto 12px;">${NP.esc(ce.detail)}</p>
        <div style="display:flex; gap:8px; justify-content:center; flex-wrap:wrap;">
          ${ce.kind === 'session'
            ? `<button type="button" class="btn btn-primary btn-sm" id="btn-adm-err-relogin">${NP.icon('play', 'ico-sm')} Đăng nhập lại ngay</button>`
            : `<button type="button" class="btn btn-soft btn-sm" id="btn-adm-err-retry">${NP.icon('refresh', 'ico-sm')} Thử lại</button>`}
        </div>
      </div></div>`;
      const bRl = document.getElementById('btn-adm-err-relogin');
      if (bRl) bRl.onclick = () => { state.loginTab = 'teacher'; handleLogout(); };
      const bRt = document.getElementById('btn-adm-err-retry');
      if (bRt) bRt.onclick = () => renderAdminTeachersView(container);
    }
  }

  // ===================================================================
  // 6. TRUNG TÂM DỌN SẠCH DỮ LIỆU
  // ===================================================================
  async function renderCleanupView(container) {
    container.innerHTML = `<div class="card"><div class="empty-state"><div class="spinner-ring" style="margin:0 auto;"></div></div></div>`;
    try {
      const [st, exRes, omrRes] = await Promise.all([
        NP.rpc('rpc_teacher_storage_stats', { p_token: state.session.token }),
        NP.rpc('rpc_teacher_list_exams', { p_token: state.session.token }),
        NP.rpc('rpc_omr_list_sessions', { p_token: state.session.token }).catch(() => ({ sessions: [] }))
      ]);
      const exams = exRes.exams || [], omrs = omrRes.sessions || [];
      container.innerHTML = `
        <div class="page-header">
          <div><h1 class="page-title">Dọn dữ liệu</h1><p class="page-sub">Giải phóng dung lượng máy chủ &amp; trình duyệt. Xuất PDF/Excel lưu hồ sơ trước khi dọn.</p></div>
          <button class="btn btn-outline btn-sm" id="btn-cl-ref">${NP.icon('refresh', 'ico-sm')} Làm mới</button>
        </div>
        <div class="stats-grid">
          <div class="stat-card"><div class="stat-ico teal">${NP.icon('fileText', 'ico-lg')}</div><div><div class="stat-num">${st.exam_count}</div><div class="stat-label">Đề kiểm tra (${st.draft_exam_count} nháp)</div></div></div>
          <div class="stat-card"><div class="stat-ico warm">${NP.icon('users', 'ico-lg')}</div><div><div class="stat-num">${st.attempt_count}</div><div class="stat-label">Lượt làm bài Online</div></div></div>
          <div class="stat-card"><div class="stat-ico danger">${NP.icon('shield', 'ico-lg')}</div><div><div class="stat-num">${st.proctoring_log_count}</div><div class="stat-label">Log giám sát</div></div></div>
          <div class="stat-card"><div class="stat-ico success">${NP.icon('camera', 'ico-lg')}</div><div><div class="stat-num">${st.omr_result_count}</div><div class="stat-label">Phiếu OMR (${st.omr_session_count} kỳ)</div></div></div>
        </div>
        <div class="form-grid-2">
          <div class="card"><div class="card-header"><strong>1. Dọn nhật ký giám sát (Giữ nguyên điểm)</strong></div><div class="card-body">
            <div style="display:flex; gap:8px; flex-wrap:wrap;"><select id="cl-days" class="form-control" style="max-width:190px;"><option value="30">Cũ hơn 30 ngày</option><option value="7">Cũ hơn 7 ngày</option><option value="0">Toàn bộ nhật ký</option></select><button class="btn btn-soft btn-sm" id="btn-cl-logs">Dọn nhật ký</button></div>
          </div></div>
          <div class="card"><div class="card-header"><strong>2. Dọn đề nháp không sử dụng</strong></div><div class="card-body">
            <button class="btn btn-danger-soft btn-sm" id="btn-cl-drafts" ${st.draft_exam_count ? '' : 'disabled'}>Xóa ${st.draft_exam_count} đề nháp &amp; câu hỏi thừa</button>
          </div></div>
          <div class="card"><div class="card-header"><strong>3. Dọn lịch sử làm bài theo đề</strong></div><div class="card-body">
            <div style="display:flex; gap:8px; flex-wrap:wrap;"><select id="cl-ex" class="form-control" style="flex:1; min-width:170px;">${exams.length ? exams.map((e) => `<option value="${e.id}">${NP.esc(e.title)} (${e.submitted_count} bài)</option>`).join('') : '<option value="">Trống</option>'}</select><button class="btn btn-danger-soft btn-sm" id="btn-cl-att" ${exams.length ? '' : 'disabled'}>Xóa bài làm</button></div>
          </div></div>
          <div class="card"><div class="card-header"><strong>4. Dọn kỳ OMR &amp; Ảnh đám mây (7 ngày)</strong></div><div class="card-body">
            <div style="font-size:12px; color:var(--text-sub); margin-bottom:9px; line-height:1.45;">
              Ảnh trên máy tính (đám mây) tự xóa sau <strong>7 ngày</strong>. Dọn ảnh mây cho nhẹ dữ liệu — giữ nguyên bảng điểm &amp; ảnh gốc trên điện thoại chấm.
            </div>
            <div style="display:flex; gap:6px; flex-wrap:wrap; margin-bottom:9px;">
              <select id="cl-omr" class="form-control" style="flex:1; min-width:160px;">${omrs.length ? omrs.map((s) => `<option value="${s.id}">${NP.esc(s.title)} (${s.scanned_count} phiếu)</option>`).join('') : '<option value="">Trống</option>'}</select>
              <button type="button" class="btn btn-soft btn-sm" id="btn-cl-omr-cloud" ${omrs.length ? '' : 'disabled'} title="Chỉ xóa ảnh trên đám mây, giữ nguyên điểm">${NP.icon('cloudOff', 'ico-sm')} Dọn ảnh mây</button>
              <button type="button" class="btn btn-danger-soft btn-sm" id="btn-cl-omr" ${omrs.length ? '' : 'disabled'} title="Xóa toàn bộ kỳ chấm và ảnh mây">${NP.icon('trash', 'ico-sm')} Xóa kỳ</button>
            </div>
            <div style="display:flex; gap:6px; flex-wrap:wrap;">
              <button type="button" class="btn btn-outline btn-sm" id="btn-cl-cloud-7d" ${omrs.length ? '' : 'disabled'}>${NP.icon('clock', 'ico-sm')} Dọn ảnh mây &gt; 7 ngày</button>
              <button type="button" class="btn btn-outline btn-sm" id="btn-cl-local">${NP.icon('cleanup', 'ico-sm')} Dọn ảnh tạm máy này</button>
            </div>
          </div></div>
        </div>`;
      document.getElementById('btn-cl-ref').onclick = () => renderCleanupView(container);
      const go = async (act, tid, days, msg) => {
        if (!confirm(msg)) return;
        try { const r = await NP.rpc('rpc_teacher_cleanup_data', { p_token: state.session.token, p_action: act, p_target_id: tid || null, p_days: days }); NP.toast(r.message, 'success'); renderCleanupView(container); }
        catch (err) { NP.toast(err.message, 'error'); }
      };
      document.getElementById('btn-cl-logs').onclick = () => go('clean_old_logs', null, Number(document.getElementById('cl-days').value), 'Dọn nhật ký giám sát?');
      document.getElementById('btn-cl-drafts').onclick = () => go('clean_draft_exams', null, 0, 'Xóa vĩnh viễn tất cả đề nháp?');
      document.getElementById('btn-cl-att').onclick = () => go('clean_exam_attempts', document.getElementById('cl-ex').value, 0, 'Xóa toàn bộ bài làm của đề này?');
      const cleanCloudStorageDirect = async (sessionId, expiredOnly = false) => {
        if (!NP.sb || !sessionId) return { removedFiles: 0, clearedRows: 0 };
        let resList = [];
        try {
          const r = await NP.rpc('rpc_omr_get_results', { p_token: state.session.token, p_session_id: sessionId }, 9000);
          resList = r.results || [];
        } catch (e) {}
        if (NP.OMR?.ImageVault?.cleanSessionCloudImages) {
          return await NP.OMR.ImageVault.cleanSessionCloudImages(sessionId, resList, { expiredOnly, maxDays: 7 });
        }
        const bucket = NP.CONFIG.STORAGE_BUCKET || 'exam-images';
        const sSess = String(sessionId).replace(/[^a-zA-Z0-9_-]/g, '');
        const folder = `omr/${sSess}`;
        const cutoff = Date.now() - 7 * 86400000;
        let removedFiles = 0, clearedRows = 0;
        try {
          const toRemove = [];
          const { data: files } = await NP.sb.storage.from(bucket).list(folder, { limit: 500 });
          for (const f of (files || [])) {
            if (!f?.name) continue;
            if (expiredOnly) {
              const ft = Date.parse(f.created_at || f.updated_at || '');
              if (isNaN(ft) || ft >= cutoff) continue;
            }
            toRemove.push(`${folder}/${f.name}`);
          }
          for (let i = 0; i < toRemove.length; i += 100) {
            const { error } = await NP.sb.storage.from(bucket).remove(toRemove.slice(i, i + 100));
            if (!error) removedFiles += Math.min(100, toRemove.length - i);
          }
        } catch (e) {}
        const targets = resList.filter((x) => {
          if (!x.image_url && !x.name_crop_url) return false;
          if (!expiredOnly) return true;
          const ts = Date.parse(x.scanned_at || x.created_at || '');
          return !isNaN(ts) && ts < cutoff;
        });
        for (let i = 0; i < targets.length; i += 5) {
          await Promise.all(targets.slice(i, i + 5).map((x) =>
            NP.rpc('rpc_omr_save_result', { p_token: state.session.token, p_payload: { id: x.id, session_id: sessionId, image_url: '', name_crop_url: '' } }, 8000)
              .then(() => { clearedRows++; }).catch(() => {})
          ));
        }
        return { removedFiles, clearedRows };
      };

      const bClCloud = document.getElementById('btn-cl-omr-cloud');
      if (bClCloud) bClCloud.onclick = async () => {
        const sid = document.getElementById('cl-omr').value; if (!sid) return;
        if (!confirm('Dọn toàn bộ ảnh trên đám mây của kỳ chấm này cho nhẹ dữ liệu?\n(Giữ nguyên 100% bảng điểm & ảnh gốc trên điện thoại chấm).')) return;
        bClCloud.disabled = true; bClCloud.innerHTML = `<span class="spinner-sm"></span> Đang dọn...`;
        try {
          const r = await cleanCloudStorageDirect(sid, false);
          NP.toast(`Đã dọn ảnh đám mây (${Math.max(r.clearedRows, Math.round(r.removedFiles / 2))} phiếu). Bảng điểm vẫn giữ nguyên!`, 'success');
        } catch (err) { NP.toast(err.message, 'error'); }
        finally { bClCloud.disabled = false; bClCloud.innerHTML = `${NP.icon('cloudOff', 'ico-sm')} Dọn ảnh mây`; }
      };

      const bCl7d = document.getElementById('btn-cl-cloud-7d');
      if (bCl7d) bCl7d.onclick = async () => {
        if (!confirm('Quét và dọn toàn bộ ảnh đám mây cũ hơn 7 ngày trên tất cả kỳ chấm? (Giữ nguyên bảng điểm).')) return;
        bCl7d.disabled = true; bCl7d.innerHTML = `<span class="spinner-sm"></span> Đang quét...`;
        let totFiles = 0, totRows = 0;
        try {
          for (const s of omrs) {
            const r = await cleanCloudStorageDirect(s.id, true);
            totFiles += r.removedFiles; totRows += r.clearedRows;
          }
          NP.toast(totFiles || totRows ? `Đã dọn ${Math.max(totRows, Math.round(totFiles / 2))} ảnh quá 7 ngày trên đám mây!` : 'Không có ảnh đám mây nào quá 7 ngày.', 'success');
        } catch (err) { NP.toast(err.message, 'error'); }
        finally { bCl7d.disabled = false; bCl7d.innerHTML = `${NP.icon('clock', 'ico-sm')} Dọn ảnh mây &gt; 7 ngày`; }
      };

      document.getElementById('btn-cl-omr').onclick = async () => {
        const sid = document.getElementById('cl-omr').value; if (!sid) return;
        if (!confirm('Xóa vĩnh viễn kỳ chấm OMR này cùng toàn bộ điểm & ảnh trên đám mây?')) return;
        try {
          await cleanCloudStorageDirect(sid, false).catch(() => {});
          const r = await NP.rpc('rpc_teacher_cleanup_data', { p_token: state.session.token, p_action: 'clean_omr_session', p_target_id: sid, p_days: 0 });
          NP.toast(r.message, 'success'); renderCleanupView(container);
        } catch (err) { NP.toast(err.message, 'error'); }
      };
      document.getElementById('btn-cl-local').onclick = () => {
        if (!confirm('Xóa bộ nhớ ảnh phiếu tạm trên thiết bị này? (Nên xuất PDF lưu hồ sơ trước).')) return;
        if (window.indexedDB) { try { indexedDB.deleteDatabase('np_omr_images_v3'); } catch (e) {} }
        try { Object.keys(localStorage).forEach((k) => { if (k.startsWith('np_draft_')) localStorage.removeItem(k); }); } catch (e) {}
        NP.toast('Đã giải phóng bộ nhớ ảnh tạm trên máy!', 'success');
      };
    } catch (err) { NP.toast(err.message, 'error'); }
  }

  // ===================================================================
  // 7. TÀI KHOẢN, VÂN TAY/FACE ID & GOOGLE DRIVE / SHEETS
  // ===================================================================
  function renderProfileAndDriveView(container) {
    const u = state.session.user;
    const bioSup = NP.Biometric.isSupported(), bioOn = NP.Biometric.isEnabled();
    const gsCode = `function doPost(e){\n  var d=JSON.parse(e.postData.contents), ss=SpreadsheetApp.getActiveSpreadsheet();\n  var sh=ss.getSheetByName((d.sheetTitle||'BangDiem').slice(0,31))||ss.insertSheet((d.sheetTitle||'BangDiem').slice(0,31));\n  sh.clear(); if(d.headers) sh.appendRow(d.headers);\n  if(d.rows&&d.rows.length) sh.getRange(2,1,d.rows.length,d.rows[0].length).setValues(d.rows);\n  return ContentService.createTextOutput('{"ok":true}').setMimeType(ContentService.MimeType.JSON);\n}`;

    container.innerHTML = `
      <div class="page-header">
        <div><h1 class="page-title">Tài khoản &amp; Google Drive</h1><p class="page-sub">Thông tin đơn vị in lên đầu đề đảo, sinh trắc học và đồng bộ bảng điểm Google Sheets.</p></div>
        <button class="btn btn-soft btn-sm" id="btn-prof-cpw">${NP.icon('key', 'ico-sm')} Đổi mật khẩu</button>
      </div>
      <div class="form-grid-2" style="align-items:start;">
        <div class="card"><div class="card-header"><strong>Thông tin Đơn vị &amp; Giáo viên</strong></div><div class="card-body">
          <div class="form-group"><label class="form-label">Họ và tên</label><input id="pf-name" class="form-control" value="${NP.esc(u.full_name || '')}" /></div>
          <div class="form-group"><label class="form-label">Sở / Phòng GD&amp;ĐT (Đầu đề)</label><input id="pf-dept" class="form-control" value="${NP.esc(u.department_name || NP.CONFIG.DEPARTMENT_NAME)}" /></div>
          <div class="form-group"><label class="form-label">Tên Trường (In đậm đầu đề)</label><input id="pf-school" class="form-control" value="${NP.esc(u.school_name || NP.CONFIG.SCHOOL_NAME)}" /></div>
          <div class="form-grid-2">
            <div class="form-group">
              <label class="form-label">Các môn giảng dạy (cập nhật khi đổi phân công)</label>
              <div id="pf-sub-ms"></div>
              <input id="pf-sub" type="hidden" value="${NP.esc(u.subject_specialty || 'Vật lí')}" />
            </div>
            <div class="form-group"><label class="form-label">SĐT / Zalo</label><input id="pf-phone" class="form-control" value="${NP.esc(u.phone || '')}" /></div>
          </div>
          <button class="btn btn-primary btn-sm" id="btn-save-prof">${NP.icon('check', 'ico-sm')} Lưu thông tin</button>
        </div></div>
        <div style="display:flex; flex-direction:column; gap:12px;">
          <div class="card"><div class="card-header"><strong>Vân tay / Face ID</strong></div><div class="card-body">
            <p style="font-size:12.5px; color:var(--text-sub); margin-bottom:10px;">${bioSup ? 'Bật mở khóa nhanh không cần gõ mật khẩu trên thiết bị cá nhân này (không nên bật trên máy dùng chung).' : 'Thiết bị chưa hỗ trợ WebAuthn.'}</p>
            <div style="display:flex; gap:8px; flex-wrap:wrap;">
              <button class="btn btn-primary btn-sm" id="btn-bio-on" ${bioSup ? '' : 'disabled'}>${NP.icon('fingerprint', 'ico-sm')} ${bioOn ? 'Đăng ký lại' : 'Kích hoạt Vân tay / Face ID'}</button>
              ${bioOn ? `<button class="btn btn-danger-soft btn-sm" id="btn-bio-off">Tắt</button>` : ''}
            </div>
          </div></div>
          <div class="card"><div class="card-header"><strong>Kho Google Drive Vĩnh viễn (Private 100%) &amp; GVCN</strong><span class="badge badge-teal">V5.5.1 • 0đ</span></div><div class="card-body">
            <div class="form-group" style="margin-bottom:10px;">
              <label class="form-label">${NP.icon('users', 'ico-sm')} Lớp Chủ nhiệm (dùng cho tab 3. Góc nhìn GVCN)</label>
              <div style="display:flex; gap:7px; flex-wrap:wrap;">
                <input id="pf-homeroom" class="form-control" style="flex:1; min-width:160px;" value="${NP.esc(u.homeroom_class_code || '')}" placeholder="VD: 12A1 (để trống nếu không CN)" />
                <button type="button" class="btn btn-soft btn-sm" id="btn-hr-quick-save">${NP.icon('check', 'ico-sm')} Lưu Lớp CN</button>
              </div>
            </div>

            <div id="v551-school-vault-box" style="margin-bottom:12px;">
              <div class="info-banner teal" style="margin:0; font-size:12.5px;">
                ${NP.icon('cloudCheck', 'ico-sm')}
                <div>Đang kiểm tra trạng thái <strong>Kho Google Drive Chung toàn trường</strong>...</div>
              </div>
            </div>

            <details id="v551-personal-vault-details" ${u.teacher_role === 'super_admin' ? 'open' : ''} style="margin-bottom:12px; background:var(--bg-main); padding:10px 12px; border-radius:11px; border:1px solid var(--border);">
              <summary style="cursor:pointer; font-weight:800; font-size:13px; color:var(--primary-hover);">
                ${u.teacher_role === 'super_admin' ? 'Cấu hình Kho Google Drive cá nhân của Admin (nếu muốn dùng riêng hoặc chia sẻ cho cả trường)' : 'Tùy chọn nâng cao: Tự gắn Google Drive cá nhân riêng (không bắt buộc)'}
              </summary>
              <div style="margin-top:10px;">
                <div class="form-group">
                  <label class="form-label">${NP.icon('key', 'ico-sm')} Khóa bí mật HMAC cá nhân (tự sinh)</label>
                  <div style="display:flex; gap:5px;">
                    <input id="pf-dv-secret" class="form-control code-mono" readonly value="Đang tải..." style="font-size:11.5px;" />
                    <button type="button" class="btn btn-outline btn-sm" id="btn-dv-copy-sec" title="Sao chép khóa">${NP.icon('copy', 'ico-sm')}</button>
                  </div>
                </div>
                <div class="form-group">
                  <label class="form-label">${NP.icon('drive', 'ico-sm')} Link Web App Google Drive cá nhân (Apps Script)</label>
                  <input id="pf-dv-url" class="form-control" type="url" value="${NP.esc(u.drive_vault_url || '')}" placeholder="https://script.google.com/macros/s/.../exec" />
                </div>
                <details style="margin-bottom:10px; font-size:12px; color:var(--text-sub); background:var(--surface); padding:8px 10px; border-radius:9px; border:1px solid var(--border);">
                  <summary style="cursor:pointer; font-weight:800; color:var(--primary-hover);">Hướng dẫn &amp; Mã Google Apps Script (1 phút cài đặt)</summary>
                  <ol style="margin:7px 0 8px 16px; padding:0; line-height:1.5;">
                    <li>Mở <strong>script.google.com</strong> → bấm <strong>Dự án mới</strong>.</li>
                    <li>Bấm <strong>Sao chép mã Apps Script</strong> bên dưới rồi dán đè vào → bấm Lưu.</li>
                    <li>Bấm <strong>Triển khai → Triển khai mới → Ứng dụng web</strong> (<em>Thực thi: Tôi</em> &amp; <em>Quyền truy cập: Bất kỳ ai</em>) → Copy Link dán vào ô trên.</li>
                  </ol>
                  <button type="button" class="btn btn-soft btn-sm" id="btn-dv-copy-code" style="margin-bottom:6px;">${NP.icon('copy', 'ico-sm')} Sao chép mã Apps Script (đã điền sẵn khóa)</button>
                  <pre id="pf-dv-code-pre" style="margin:0; max-height:170px; background:#18223A; color:#E8F8FC; padding:9px; border-radius:7px; overflow:auto; font-size:10.8px;"></pre>
                </details>
                <div style="display:flex; gap:7px; flex-wrap:wrap;">
                  <button type="button" class="btn btn-primary btn-sm" id="btn-dv-save-vault">${NP.icon('save', 'ico-sm')} Lưu Drive cá nhân</button>
                  <button type="button" class="btn btn-soft btn-sm" id="btn-dv-ping">${NP.icon('cloudCheck', 'ico-sm')} Kiểm tra kết nối</button>
                  <button type="button" class="btn btn-outline btn-sm" id="btn-dv-regen" title="Đổi khóa bí mật mới">${NP.icon('refresh', 'ico-sm')} Đổi khóa</button>
                </div>
              </div>
            </details>

            <div style="border-top:1px dashed var(--border); padding-top:10px;">
              <div class="form-group"><label class="form-label">${NP.icon('drive', 'ico-sm')} Thư mục Google Drive lưu đáp án tự luận</label><input id="pf-drive" class="form-control" type="url" value="${NP.esc(u.google_drive_folder_url || '')}" placeholder="https://drive.google.com/drive/folders/..." /></div>
              <div class="form-group"><label class="form-label">${NP.icon('sheet', 'ico-sm')} Link Web App Google Sheets (đẩy bảng điểm)</label><input id="pf-sheet" class="form-control" type="url" value="${NP.esc(u.google_sheet_webhook || '')}" placeholder="https://script.google.com/macros/s/.../exec" /></div>
              <button class="btn btn-outline btn-sm" id="btn-save-drive">${NP.icon('check', 'ico-sm')} Lưu link Sheets &amp; Đáp án</button>
            </div>
          </div></div>
        </div>
      </div>`;

    document.getElementById('btn-prof-cpw').onclick = () => openChangePasswordModal(false);
    const saveP = async () => {
      const p = {
        full_name: document.getElementById('pf-name').value.trim(), department_name: NP.normalizeDeptName(document.getElementById('pf-dept').value),
        school_name: NP.normalizeSchoolName(document.getElementById('pf-school').value), subject_specialty: document.getElementById('pf-sub').value.trim(),
        phone: document.getElementById('pf-phone').value.trim(), google_drive_folder_url: document.getElementById('pf-drive').value.trim(),
        google_sheet_webhook: document.getElementById('pf-sheet').value.trim()
      };
      try {
        await NP.rpc('rpc_teacher_update_profile', { p_token: state.session.token, p_payload: p });
        Object.assign(state.session.user, p); NP.setSession(state.session);
        NP.toast('Đã lưu cấu hình!', 'success'); renderTeacherShell(true);
      } catch (err) { NP.toast(err.message, 'error'); }
    };
    if (NP.SmartPicker?.mountMultiSelect) {
      const pfMsHost = document.getElementById('pf-sub-ms');
      if (pfMsHost) {
        const curSubs = String(u.subject_specialty || 'Vật lí').split(/[,;]+/).map((x) => NP.SmartPicker.canonicalSubject(x)).filter(Boolean);
        NP.SmartPicker.mountMultiSelect(pfMsHost, {
          items: [...new Set([...NP.SmartPicker.SUBJECT_LIST_14, ...curSubs])],
          selected: curSubs.length ? curSubs : ['Vật lí'],
          placeholder: 'Chọn 1 hoặc nhiều môn giảng dạy...',
          onChange: (vals) => { const h = document.getElementById('pf-sub'); if (h) h.value = vals.join(', ') || 'Vật lí'; }
        });
      }
    }
    document.getElementById('btn-save-prof').onclick = saveP;
    document.getElementById('btn-save-drive').onclick = saveP;
    document.getElementById('btn-bio-on').onclick = async () => {
      try { const br = await NP.Biometric.register(state.session); NP.toast(br?.persistent ? 'Đã bật Vân tay / Face ID (bền vững 180 ngày, không mất khi bấm Thoát)!' : 'Đã bật Vân tay / Face ID (hãy chạy SQL V5.7 để không mất khi bấm Thoát)!', 'success'); renderProfileAndDriveView(container); }
      catch (err) { NP.toast(err.message, 'error'); }
    };
    const bo = document.getElementById('btn-bio-off'); if (bo) bo.onclick = () => { NP.Biometric.disable(); NP.toast('Đã tắt sinh trắc học.', 'info'); renderProfileAndDriveView(container); };

    // Khởi tạo & gắn sự kiện cho Kho Google Drive Chung Toàn Trường V5.5.1 + Drive Cá nhân + Lớp CN
    if (NP.DriveVault) {
      const urlInp = document.getElementById('pf-dv-url');
      const secInp = document.getElementById('pf-dv-secret');
      const hrInp = document.getElementById('pf-homeroom');
      const preEl = document.getElementById('pf-dv-code-pre');
      const scBox = document.getElementById('v551-school-vault-box');
      const fillCode = (sec) => { if (preEl) preEl.textContent = NP.DriveVault.generateAppsScriptCode(sec); };

      const bHrQuick = document.getElementById('btn-hr-quick-save');
      if (bHrQuick) bHrQuick.onclick = async () => {
        bHrQuick.disabled = true;
        try {
          await NP.DriveVault.saveConfig({ homeroomClass: hrInp ? hrInp.value.trim().toUpperCase() : '' });
          NP.toast('Đã lưu Lớp Chủ nhiệm thành công!', 'success');
        } catch (err) { NP.toast(err.message || 'Lỗi lưu Lớp Chủ nhiệm.', 'error'); }
        finally { bHrQuick.disabled = false; }
      };

      const renderSchoolBox = (cfg) => {
        if (!scBox) return;
        const isAdm = !!cfg.is_admin || u.teacher_role === 'super_admin';
        const scReady = !!cfg.school_vault_ready;
        const scLabel = cfg.school_vault_label || 'Kho Drive Chung Trường THPT Chu Văn An A';

        if (!isAdm) {
          if (scReady) {
            scBox.innerHTML = `
              <div style="padding:12px 14px; border-radius:12px; border:1.5px solid #86EFAC; background:linear-gradient(135deg, rgba(22,163,74,0.10), rgba(7,164,181,0.08));">
                <div style="display:flex; align-items:center; gap:8px; margin-bottom:4px;">
                  <span style="color:#16A34A;">${NP.icon('cloudCheck', 'ico-sm')}</span>
                  <strong style="font-size:13.5px; color:#166534;">Đã kết nối sẵn ${NP.esc(scLabel)}</strong>
                </div>
                <div style="font-size:12.5px; color:var(--text-main); line-height:1.5;">
                  Thầy/cô <strong>KHÔNG CẦN cài đặt bất kỳ bước kỹ thuật nào</strong>. Khi chấm phiếu OMR, chỉ cần bấm nút <strong>Lưu vĩnh viễn lên Google Drive</strong> — ảnh tự xếp vào thư mục riêng mang tên thầy/cô ở chế độ <strong>Private 100%</strong> (học sinh chỉ xem được bài của chính mình qua Vé 5 phút).
                </div>
              </div>`;
          } else {
            scBox.innerHTML = `
              <div class="info-banner warm" style="margin:0; font-size:12.5px;">
                ${NP.icon('info', 'ico-sm')}
                <div>Nhà trường chưa bật <strong>Kho Google Drive Chung</strong>. Thầy/cô vẫn chấm bài &amp; xem bảng điểm bình thường (ảnh lưu 7 ngày trên đám mây), hoặc mở mục <em>Tùy chọn nâng cao</em> bên dưới để tự gắn Google Drive cá nhân.</div>
              </div>`;
          }
          return;
        }

        // Giao diện cấu hình 1 chạm dành riêng cho Super Admin (Thầy Phú)
        const scCode = NP.DriveVault.generateAppsScriptCode(cfg.school_vault_secret || '');
        scBox.innerHTML = `
          <div style="padding:13px 14px; border-radius:13px; border:2px solid ${scReady ? '#16A34A' : '#F59E0B'}; background:${scReady ? 'rgba(22,163,74,0.06)' : 'rgba(254,243,199,0.45)'};">
            <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap; margin-bottom:8px;">
              <strong style="font-size:13.8px; color:var(--text-main);">${NP.icon('crown', 'ico-sm')} Kho Google Drive Chung Toàn Trường (Cách 2)</strong>
              <span class="badge ${scReady ? 'badge-success' : 'badge-warm'}">${scReady ? '✓ Đang chia sẻ cho toàn trường' : 'Chưa kích hoạt'}</span>
            </div>
            <div style="font-size:12.2px; color:var(--text-sub); margin-bottom:10px; line-height:1.45;">
              Cài đặt <strong>1 lần duy nhất</strong> cho tài khoản Gmail chung của trường (15 GB miễn phí ≈ 120.000+ ảnh phiếu). Toàn bộ giáo viên khác <strong>không phải cài đặt gì cả</strong> — ảnh tự tách thư mục riêng theo tên từng giáo viên &amp; giữ chế độ Private 100%.
            </div>
            <label class="switch-row" style="margin-bottom:9px; background:var(--surface); padding:7px 10px; border-radius:9px; border:1px solid var(--border);">
              <span><strong>Bật Kho Drive Chung cho tất cả giáo viên trong trường</strong></span>
              <input type="checkbox" id="pf-sc-enabled" ${cfg.school_vault_enabled !== false ? 'checked' : ''} />
            </label>
            <div class="form-grid-2">
              <div class="form-group" style="margin-bottom:8px;">
                <label class="form-label">Tên hiển thị kho chung</label>
                <input id="pf-sc-label" class="form-control" value="${NP.esc(scLabel)}" />
              </div>
              <div class="form-group" style="margin-bottom:8px;">
                <label class="form-label">Khóa bí mật HMAC kho trường</label>
                <div style="display:flex; gap:5px;">
                  <input id="pf-sc-secret" class="form-control code-mono" readonly value="${NP.esc(cfg.school_vault_secret || '')}" style="font-size:11px;" />
                  <button type="button" class="btn btn-outline btn-sm" id="btn-sc-copy-sec" title="Sao chép khóa trường">${NP.icon('copy', 'ico-sm')}</button>
                </div>
              </div>
            </div>
            <div class="form-group" style="margin-bottom:8px;">
              <label class="form-label">Link Web App Apps Script của Gmail trường (https://script.google.com/macros/s/.../exec)</label>
              <input id="pf-sc-url" class="form-control" type="url" value="${NP.esc(cfg.school_vault_url || '')}" placeholder="Dán link Web App của tài khoản Gmail chung trường..." />
            </div>
            <div style="display:flex; gap:6px; flex-wrap:wrap; margin-bottom:8px;">
              <button type="button" class="btn btn-primary btn-sm" id="btn-sc-save">${NP.icon('save', 'ico-sm')} Lưu Kho Chung Trường</button>
              <button type="button" class="btn btn-soft btn-sm" id="btn-sc-use-mine" title="Dùng luôn kho Drive thầy đã cài ở bên dưới làm kho chung cho cả trường">${NP.icon('cloudCheck', 'ico-sm')} Dùng ngay kho của tôi cho cả trường</button>
              <button type="button" class="btn btn-outline btn-sm" id="btn-sc-ping">${NP.icon('check', 'ico-sm')} Kiểm tra Kho Trường</button>
            </div>
            <details style="font-size:11.8px; color:var(--text-sub); background:var(--surface); padding:7px 10px; border-radius:9px; border:1px solid var(--border);">
              <summary style="cursor:pointer; font-weight:800; color:var(--primary-hover);">Xem / Sao chép mã Apps Script cho Gmail riêng của trường (nếu lập Gmail mới)</summary>
              <div style="margin-top:6px;">
                <button type="button" class="btn btn-soft btn-sm" id="btn-sc-copy-code" style="margin-bottom:6px;">${NP.icon('copy', 'ico-sm')} Sao chép mã Apps Script Kho Trường</button>
                <pre id="pf-sc-code-pre" style="margin:0; max-height:150px; background:#18223A; color:#E8F8FC; padding:8px; border-radius:7px; overflow:auto; font-size:10.5px;">${NP.esc(scCode)}</pre>
              </div>
            </details>
          </div>`;

        document.getElementById('btn-sc-copy-sec').onclick = () => {
          const v = document.getElementById('pf-sc-secret')?.value;
          if (v) { navigator.clipboard?.writeText(v).catch(() => {}); NP.toast('Đã sao chép Khóa Kho Trường!', 'success'); }
        };
        document.getElementById('btn-sc-copy-code').onclick = () => {
          const v = document.getElementById('pf-sc-code-pre')?.textContent;
          if (v) { navigator.clipboard?.writeText(v).catch(() => {}); NP.toast('Đã sao chép mã Apps Script Kho Trường!', 'success'); }
        };
        document.getElementById('btn-sc-save').onclick = async () => {
          const btn = document.getElementById('btn-sc-save');
          btn.disabled = true;
          try {
            const res = await NP.DriveVault.saveSchoolConfig({
              enabled: !!document.getElementById('pf-sc-enabled')?.checked,
              label: document.getElementById('pf-sc-label')?.value?.trim() || '',
              vaultUrl: document.getElementById('pf-sc-url')?.value?.trim() || ''
            });
            NP.toast('Đã lưu cấu hình Kho Google Drive Chung toàn trường!', 'success');
            renderSchoolBox(Object.assign({}, cfg, res));
          } catch (err) { NP.toast(err.message || 'Hãy chạy tệp V551_SQL_KhoDriveChungTruong.sql trên Supabase trước nhé!', 'error'); }
          finally { btn.disabled = false; }
        };
        document.getElementById('btn-sc-use-mine').onclick = async () => {
          const btn = document.getElementById('btn-sc-use-mine');
          btn.disabled = true;
          try {
            const curUrl = urlInp ? urlInp.value.trim() : '';
            if (curUrl) {
              await NP.DriveVault.saveConfig({ vaultUrl: curUrl, homeroomClass: hrInp ? hrInp.value.trim().toUpperCase() : '' });
            }
            const res = await NP.DriveVault.saveSchoolConfig({
              enabled: true,
              label: document.getElementById('pf-sc-label')?.value?.trim() || 'Kho Drive Chung Trường THPT Chu Văn An A',
              useMyVault: true
            });
            NP.toast('Đã bật dùng chung kho Drive của thầy cho toàn bộ giáo viên trong trường!', 'success');
            renderSchoolBox(Object.assign({}, cfg, res));
          } catch (err) { NP.toast(err.message || 'Lỗi kích hoạt dùng chung.', 'error'); }
          finally { btn.disabled = false; }
        };
        document.getElementById('btn-sc-ping').onclick = async () => {
          const btn = document.getElementById('btn-sc-ping');
          btn.disabled = true; btn.innerHTML = `<span class="spinner-sm"></span> Đang kiểm tra...`;
          try {
            const uVal = document.getElementById('pf-sc-url')?.value;
            const sVal = document.getElementById('pf-sc-secret')?.value;
            const r = await NP.DriveVault.pingVault(uVal, sVal);
            NP.toast(`Kho Chung kết nối thành công! Thư mục Drive: "${r.folder || 'NGOCPHU_BaiLam'}"`, 'success');
          } catch (err) { NP.toast('Kiểm tra Kho Chung thất bại: ' + (err.message || err), 'error'); }
          finally { btn.disabled = false; btn.innerHTML = `${NP.icon('check', 'ico-sm')} Kiểm tra Kho Trường`; }
        };
      };

      NP.DriveVault.getConfig(true).then((cfg) => {
        if (urlInp && cfg.drive_vault_url) urlInp.value = cfg.drive_vault_url;
        if (secInp) secInp.value = cfg.drive_vault_secret || '';
        if (hrInp && cfg.homeroom_class_code) hrInp.value = cfg.homeroom_class_code;
        fillCode(cfg.drive_vault_secret || '');
        renderSchoolBox(cfg);
      }).catch(() => {
        if (secInp) secInp.value = '(Chạy SQL V5.5.1 trên Supabase để kích hoạt)';
        fillCode('THAY_KHOA_BI_MAT_CUA_BAN');
        if (scBox) scBox.innerHTML = `<div class="info-banner warm" style="margin:0; font-size:12.5px;">Chạy tệp <strong>V551_SQL_KhoDriveChungTruong.sql</strong> trên Supabase để bật Kho Drive Chung toàn trường.</div>`;
      });

      const bCopySec = document.getElementById('btn-dv-copy-sec');
      if (bCopySec) bCopySec.onclick = () => {
        if (secInp?.value) { navigator.clipboard?.writeText(secInp.value).catch(() => {}); NP.toast('Đã sao chép Khóa bí mật!', 'success'); }
      };
      const bCopyCode = document.getElementById('btn-dv-copy-code');
      if (bCopyCode) bCopyCode.onclick = () => {
        if (preEl?.textContent) { navigator.clipboard?.writeText(preEl.textContent).catch(() => {}); NP.toast('Đã sao chép trọn bộ mã Apps Script!', 'success'); }
      };
      const bSaveDv = document.getElementById('btn-dv-save-vault');
      if (bSaveDv) bSaveDv.onclick = async () => {
        bSaveDv.disabled = true;
        try {
          const r = await NP.DriveVault.saveConfig({
            vaultUrl: urlInp ? urlInp.value.trim() : '',
            homeroomClass: hrInp ? hrInp.value.trim().toUpperCase() : ''
          });
          if (secInp) secInp.value = r.drive_vault_secret || '';
          fillCode(r.drive_vault_secret || '');
          NP.toast('Đã lưu cấu hình Google Drive cá nhân!', 'success');
        } catch (err) { NP.toast(err.message || 'Lỗi lưu Drive cá nhân.', 'error'); }
        finally { bSaveDv.disabled = false; }
      };
      const bPing = document.getElementById('btn-dv-ping');
      if (bPing) bPing.onclick = async () => {
        bPing.disabled = true; bPing.innerHTML = `<span class="spinner-sm"></span> Đang kiểm tra...`;
        try {
          const r = await NP.DriveVault.pingVault(urlInp?.value, secInp?.value);
          NP.toast(`Kết nối thành công! Thư mục Drive: "${r.folder || 'NGOCPHU_BaiLam'}" (${r.version || 'V5.5'}).`, 'success');
        } catch (err) { NP.toast('Kiểm tra thất bại: ' + (err.message || err), 'error'); }
        finally { bPing.disabled = false; bPing.innerHTML = `${NP.icon('cloudCheck', 'ico-sm')} Kiểm tra kết nối`; }
      };
      const bRegen = document.getElementById('btn-dv-regen');
      if (bRegen) bRegen.onclick = async () => {
        if (!confirm('Tạo lại Khóa bí mật cá nhân mới? Nhớ cập nhật lại VAULT_SECRET trong Apps Script nếu dùng kho cá nhân.')) return;
        try {
          const r = await NP.DriveVault.saveConfig({ regenSecret: true });
          if (secInp) secInp.value = r.drive_vault_secret || '';
          fillCode(r.drive_vault_secret || '');
          NP.toast('Đã sinh Khóa bí mật mới!', 'warn');
        } catch (err) { NP.toast(err.message, 'error'); }
      };
    }
  }

  // ===================================================================
  // 8. CỔNG HỌC SINH v4.0 (TỐI ƯU ĐIỆN THOẠI DỌC / NGANG)
  // ===================================================================
  async function loadStudentExams() {
    try { const res = await NP.rpc('rpc_student_list_exams', { p_token: state.session.token }); state.studentExams = res.exams || []; }
    catch (e) { state.studentExams = []; }
  }
  NP.reloadStudentExams = loadStudentExams;
  NP.openStudentExamLobby = function (code) {
    if (NP.Modules.takeExam?.openLobby) NP.Modules.takeExam.openLobby(code);
    else NP.toast(`Phòng kiểm tra mã ${code} đang được tải...`, 'warn');
  };

  function openStudentJoinCodeModal() {
    NP.openModal({
      title: 'Vào phòng kiểm tra bằng Mã đề',
      icon: 'qr',
      size: 'sm',
      bodyHtml: `
        <div class="info-banner teal" style="margin-bottom:10px; font-size:12.5px;">
          ${NP.icon('qr', 'ico-sm')}
          <div>Nhập <strong>Mã đề 6 số</strong> thầy/cô chiếu trên màn hình lớp học để vào thẳng phòng kiểm tra.</div>
        </div>
        <div class="form-group" style="margin-bottom:4px;">
          <label class="form-label" for="stu-modal-exam-code">Mã đề kiểm tra</label>
          <input id="stu-modal-exam-code" class="form-control code-mono" inputmode="numeric" placeholder="VD: 292189" style="font-size:18px; font-weight:900; letter-spacing:0.12em; text-align:center;" autofocus />
        </div>`,
      footerHtml: `<button type="button" class="btn btn-outline btn-sm" onclick="window.NP.closeModal()">Đóng</button><button type="button" class="btn btn-primary btn-sm" id="btn-stu-modal-join">${NP.icon('play', 'ico-sm')} Làm bài</button>`
    });
    const inp = document.getElementById('stu-modal-exam-code');
    const go = () => {
      const c = String(inp?.value || '').trim();
      if (!c) return NP.toast('Em hãy nhập mã đề kiểm tra nhé!', 'warn');
      NP.closeModal();
      NP.openStudentExamLobby(c);
    };
    if (inp) inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
    const btn = document.getElementById('btn-stu-modal-join');
    if (btn) btn.onclick = go;
  }
  NP.openStudentJoinCodeModal = openStudentJoinCodeModal;

  function renderStudentShell() {
    const app = document.getElementById('app'), u = state.session.user || {};
    const tab = state.studentPortalTab || 'home'; // 'home' | 'subject' | 'exams' | 'progress'
    const schoolDisp = NP.formatSchoolDisplay ? NP.formatSchoolDisplay(u.school_name || NP.CONFIG.SCHOOL_NAME) : (u.school_name || NP.CONFIG.SCHOOL_NAME);
    const subjCards = NP.Modules.studentHub?.getSubjectCardsData ? NP.Modules.studentHub.getSubjectCardsData() : [];
    const openExamCount = (state.studentExams || []).filter((e) => e.time_state === 'open').length;

    const examsBodyHtml = !state.studentExams.length
      ? `<div class="card"><div class="empty-state"><div class="empty-ico">${NP.icon('fileText', 'ico-lg')}</div><h3>Chưa có bài kiểm tra trực tuyến nào</h3><p>Khi giáo viên giao đề cho lớp <strong>${NP.esc(u.class_code)}</strong>, bài kiểm tra sẽ hiển thị tại đây. Em có thể xem điểm phiếu trắc nghiệm ở mục <strong>Trang chủ (Các môn học)</strong>.</p><button class="btn btn-soft btn-sm" id="btn-ref-stu">Tải lại</button></div></div>`
      : `<div class="exam-card-grid">${state.studentExams.map((ex) => {
          const st = ex.time_state === 'upcoming' ? `<span class="badge badge-warm">Chưa tới giờ</span>` : ex.time_state === 'closed' ? `<span class="badge badge-gray">Đã khóa</span>` : `<span class="badge badge-success">Đang mở</span>`;
          const att = ex.latest_attempt;
          return `<div class="exam-card">
            <div style="display:flex; justify-content:space-between; gap:8px; flex-wrap:wrap;"><span class="badge badge-teal">${NP.esc(ex.subject)} · Khối ${ex.grade}</span>${st}</div>
            <div><h3 style="font-size:15px; font-weight:800; margin-bottom:4px;">${NP.esc(ex.title)}</h3><div style="font-size:12.2px; color:var(--text-sub);">${ex.question_count} câu · ${ex.duration_minutes > 0 ? ex.duration_minutes + ' phút' : 'Tự do'}${ex.exam_mode === 'one_by_one_locked' ? ' · <strong style="color:var(--accent-warm-text);">Từng câu 1 chiều</strong>' : ''}</div></div>
            <div style="font-size:12px; color:var(--text-muted); border-top:1px dashed var(--border); padding-top:8px;"><div>Mở: <strong>${NP.fmtDateTime(ex.starts_at)}</strong></div><div>Khóa: <strong>${NP.fmtDateTime(ex.ends_at)}</strong></div></div>
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-top:auto; flex-wrap:wrap;">
              ${att && att.can_view_score && att.total_score !== null ? `<span class="badge badge-teal">Điểm: <strong>${att.total_score}/10</strong></span>` : att && att.status !== 'in_progress' ? `<span class="badge badge-warm">Chờ công bố</span>` : `<span style="font-size:12px; color:var(--text-muted);">Lượt: ${ex.attempt_count}/${ex.max_attempts || '∞'}</span>`}
              <button class="btn btn-primary btn-sm" data-open-exam="${NP.esc(ex.short_code)}">${NP.icon('play', 'ico-sm')} ${att?.status === 'in_progress' ? 'Làm tiếp' : 'Mở đề'}</button>
            </div>
          </div>`;
        }).join('')}</div>`;

    app.innerHTML = `
      <div class="app-layout">
        <header class="topbar no-print">
          <div class="topbar-left">
            <div class="topbar-logo">${NP.icon('logo')}</div>
            <div class="topbar-brand-text">
              <div class="topbar-title brand-wordmark">${NP.CONFIG.APP_NAME}</div>
              <div class="topbar-subtitle">${NP.esc(schoolDisp)} · Lớp ${NP.esc(u.class_code || '')}</div>
            </div>
          </div>
          <div class="topbar-right">
            <div class="user-pill">
              <div class="user-avatar">${NP.initials(u.full_name)}</div>
              <div class="user-meta"><strong>${NP.esc(u.full_name)}</strong><span>Học sinh · ${NP.esc(u.class_code)}</span></div>
            </div>
            <button class="btn-icon hide-on-mobile" id="btn-stu-cpw" title="Đổi mật khẩu">${NP.icon('key', 'ico-sm')}</button>
            <button class="btn btn-outline btn-sm hide-on-mobile" id="btn-stu-logout">${NP.icon('logout', 'ico-sm')} <span>Thoát</span></button>
          </div>
        </header>

        <div class="workspace">
          <div class="sidebar-backdrop ${state.mobileSidebarOpen ? 'show' : ''}" id="student-sidebar-backdrop"></div>
          <aside class="sidebar ${state.sidebarCollapsed ? 'collapsed' : ''} ${state.mobileSidebarOpen ? 'open' : ''}" id="student-sidebar">
            <div class="nav-section-label">1. Trụ cột Học tập</div>
            <button class="nav-item ${tab === 'home' ? 'active' : ''}" data-snav="home" title="Trang chủ: 2 Trụ cột Học tập &amp; Phong trào">
              ${NP.icon('home')} <span class="nav-text">Trang chủ</span>
            </button>
            <button class="nav-item ${tab === 'student_info' ? 'active' : ''}" data-snav="student_info" title="SBD, Mã vnEdu, Lịch kiểm tra &amp; Sơ đồ phòng kiểm tra">
              ${NP.icon('user')} <span class="nav-text">Thông tin HS</span>
            </button>
            <button class="nav-item ${tab === 'stu_transcript' ? 'active' : ''}" data-snav="stu_transcript" title="Bảng điểm tổng hợp các môn HK1, HK2, Cả năm &amp; Xếp loại TT22">
              ${NP.icon('sheet')} <span class="nav-text">Bảng điểm Tổng hợp</span>
            </button>
            <button class="nav-item ${tab === 'stu_exam_center' ? 'active' : ''}" data-snav="stu_exam_center" title="Kỳ kiểm tra: Phòng kiểm tra đa môn, SBD, Lịch kiểm tra, Sơ đồ &amp; Thi Online">
              ${NP.icon('flag')} <span class="nav-text">Trung tâm Kỳ kiểm tra</span>
            </button>
            <button class="nav-item ${tab === 'exams' ? 'active' : ''}" data-snav="exams" title="Phòng kiểm tra trực tuyến">
              ${NP.icon('fileText')} <span class="nav-text">Phòng kiểm tra trực tuyến</span>
              ${openExamCount ? `<span class="badge badge-success" style="margin-left:auto; font-size:10px; padding:1px 6px;">${openExamCount}</span>` : ''}
            </button>
            <button class="nav-item ${tab === 'progress' ? 'active' : ''}" data-snav="progress" title="Điểm bài kiểm tra &amp; Biểu đồ tiến bộ">
              ${NP.icon('chart')} <span class="nav-text">Điểm &amp; Biểu đồ</span>
            </button>
            ${NP.Ecosystem?.getFlag?.('timetable', true) !== false ? `<button class="nav-item ${tab === 'timetable' ? 'active' : ''}" data-snav="timetable" title="Thời khóa biểu tuần (xem Offline 100%)">
              ${NP.icon('calendar')} <span class="nav-text">Thời khóa biểu</span>
            </button>` : ''}
            <button class="nav-item ${tab === 'stu_school_tt' ? 'active' : ''}" data-snav="stu_school_tt" title="Tra cứu Thời khóa biểu Toàn trường (25 lớp &amp; 54 Giáo viên)">
              ${NP.icon('users')} <span class="nav-text">TKB 25 Lớp &amp; 54 GV</span>
            </button>
            <button class="nav-item" id="snav-join-code" title="Nhập mã đề kiểm tra nhanh">
              ${NP.icon('qr')} <span class="nav-text">Nhập mã đề kiểm tra</span>
            </button>

            <div class="nav-section-label">2. Trụ cột Phong trào</div>
            <button class="nav-item ${tab === 'stu_contests' ? 'active' : ''}" data-snav="stu_contests" title="Cuộc thi Trực tuyến TW Đoàn / Nhà trường &amp; Nộp minh chứng">
              ${NP.icon('flag')} <span class="nav-text">Cuộc thi Trực tuyến</span>
            </button>
            ${NP.Ecosystem?.getFlag?.('conduct_hub', true) !== false ? `<button class="nav-item ${tab === 'conduct' ? 'active' : ''}" data-snav="conduct" title="Điểm Thi đua Chi đoàn &amp; Khiếu nại">
              ${NP.icon('award')} <span class="nav-text">Thi đua &amp; Rèn luyện</span>
            </button>` : ''}
            <button class="nav-item ${tab === 'stu_calendar' ? 'active' : ''}" data-snav="stu_calendar" title="Lịch hoạt động Nhà trường &amp; Lịch cá nhân">
              ${NP.icon('clock')} <span class="nav-text">Kế hoạch &amp; Lịch</span>
            </button>
            <button class="nav-item ${tab === 'stu_timeline' ? 'active' : ''}" data-snav="stu_timeline" title="Thông báo &amp; Dòng thời gian cập nhật mới nhất">
              ${NP.icon('bell')} <span class="nav-text">Dòng thời gian</span>
            </button>

            ${subjCards.length ? `
              <div class="nav-section-label">Môn học của em (${subjCards.length})</div>
              ${subjCards.map((c) => `
                <button class="nav-item ${tab === 'subject' && state.studentActiveSubject === c.subject ? 'active' : ''}" data-snav-subj="${NP.esc(c.subject)}" title="Môn ${NP.esc(c.subject)}">
                  <span class="v67-sb-dot" style="background:${c.theme.grad};">${NP.esc(c.theme.code)}</span>
                  <span class="nav-text">${NP.esc(c.subject)}</span>
                  <span class="v67-sb-cnt">${c.items.length || c.onlineExams.length}</span>
                </button>`).join('')}
            ` : ''}

            <div class="nav-section-label">Tài khoản &amp; Hồ sơ</div>
            <button class="nav-item ${tab === 'stu_export' ? 'active' : ''}" data-snav="stu_export" title="Xuất Excel Phiếu Tổng hợp Học tập &amp; Thi đua của riêng em">
              ${NP.icon('download')} <span class="nav-text">Xuất hồ sơ cá nhân</span>
            </button>
            <button class="nav-item" id="snav-cpw" title="Đổi mật khẩu bảo mật">
              ${NP.icon('key')} <span class="nav-text">Đổi mật khẩu</span>
            </button>
            <button class="nav-item" id="snav-logout" title="Đăng xuất tài khoản">
              ${NP.icon('logout')} <span class="nav-text">Đăng xuất</span>
            </button>
          </aside>

          <main class="main-content" id="student-main">
            ${u.is_default_password ? `
              <div class="info-banner warm v67-pw-warn">
                <div style="display:flex; gap:8px; align-items:center; flex:1; min-width:180px;">
                  ${NP.icon('shield', 'ico-sm')}
                  <div><strong>Bảo mật:</strong> Đổi sang mật khẩu riêng để bảo vệ bài kiểm tra &amp; điểm số của em.</div>
                </div>
                <button class="btn btn-warm btn-sm" id="btn-banner-cpw">Đổi ngay</button>
              </div>` : ''}

            ${tab === 'home' ? `
              <div class="v53-home-head" id="v71-stu-welcome-card" role="button" tabindex="0" title="Bấm xem Thẻ Học sinh (SBD, Mã vnEdu, Lịch kiểm tra &amp; Sơ đồ phòng)" style="margin-bottom:12px; cursor:pointer;">
                <div class="v66-home-top">
                  <div class="v53-home-hello">Xin chào, <strong>${NP.esc(u.full_name || 'Học sinh')}</strong>${NP.ConductAnalytics?.getStudentOfficer?.()?.role_title ? ` <span class="badge badge-warm v72-officer-pill" style="font-size:10px; margin-left:3px;">${NP.icon('star', 'ico-xs')} ${NP.esc(NP.ConductAnalytics.getStudentOfficer().role_title)}</span>` : ''}</div>
                  <span class="badge badge-teal v66-role-badge">Lớp ${NP.esc(u.class_code || '—')}${u.order_index ? ` · STT ${u.order_index}` : ''}</span>
                </div>
                <div class="v53-home-meta">${NP.esc(schoolDisp)} · Mã vnEdu <span class="code-mono">${NP.esc(u.vnedu_code || '')}</span>${u.exam_sbd ? ` · SBD <span class="code-mono">${NP.esc(u.exam_sbd)}</span>` : ''}</div>
              </div>
              ${NP.TimetableSub?.buildUpcomingAlertsBannerHtml ? NP.TimetableSub.buildUpcomingAlertsBannerHtml() : ''}
              ${NP.StudentPillars?.buildStudentDualPillarHtml ? NP.StudentPillars.buildStudentDualPillarHtml() : ''}
              ${(!NP.StudentPillars || NP.StudentPillars.state?.activePillar !== 'movement') ? `
                ${NP.TkbConduct?.buildTodayMiniStripHtml ? NP.TkbConduct.buildTodayMiniStripHtml() : ''}
                <div id="v67-student-slot"></div>
              ` : ''}
              ${buildStudentQuickGuideHtml()}
            ` : (tab === 'subject' || tab === 'timetable' || tab === 'conduct' || tab === 'student_info' || tab === 'stu_calendar' || tab === 'stu_timeline' || tab === 'stu_school_tt' || tab === 'stu_transcript' || tab === 'stu_exam_center' || tab === 'stu_contests' || tab === 'stu_export' ? `
              <div id="v67-student-slot"></div>
            ` : (tab === 'exams' ? `
              <div class="v67-sec-bar" style="margin-bottom:10px;">
                <div class="v67-sec-title">PHÒNG THI TRỰC TUYẾN (${state.studentExams.length})</div>
                <button type="button" class="btn btn-primary btn-sm" id="btn-stu-exams-code">${NP.icon('qr', 'ico-sm')} Nhập mã đề</button>
              </div>
              ${examsBodyHtml}
            ` : `
              <div class="v67-sec-bar" style="margin-bottom:10px;">
                <div class="v67-sec-title">BẢNG ĐIỂM &amp; TIẾN BỘ TOÀN MÔN</div>
              </div>
              <div id="v67-student-slot"></div>
            `))}
          </main>
        </div>
      </div>`;

    document.body.classList.toggle('v35-sb-collapsed', !!state.sidebarCollapsed);

    const toggleStudentSidebar = () => {
      const sb = document.getElementById('student-sidebar');
      const bd = document.getElementById('student-sidebar-backdrop');
      if (!sb) return;
      if (window.innerWidth <= 860) {
        state.mobileSidebarOpen = !state.mobileSidebarOpen;
        sb.classList.toggle('open', state.mobileSidebarOpen);
        if (bd) bd.classList.toggle('show', state.mobileSidebarOpen);
      } else {
        state.sidebarCollapsed = !state.sidebarCollapsed;
        safeSetLS(NP.CONFIG.SIDEBAR_PREF_KEY, state.sidebarCollapsed ? '1' : '0');
        sb.classList.toggle('collapsed', state.sidebarCollapsed);
        document.body.classList.toggle('v35-sb-collapsed', state.sidebarCollapsed);
      }
    };
    NP.toggleStudentSidebar = toggleStudentSidebar;
    NP.toggleActiveSidebar = toggleStudentSidebar;

    const sbBackdrop = document.getElementById('student-sidebar-backdrop');
    if (sbBackdrop) sbBackdrop.onclick = () => {
      state.mobileSidebarOpen = false;
      const sb = document.getElementById('student-sidebar');
      if (sb) sb.classList.remove('open');
      sbBackdrop.classList.remove('show');
    };

    document.getElementById('btn-stu-logout').onclick = handleLogout;
    const bCpwTop = document.getElementById('btn-stu-cpw'); if (bCpwTop) bCpwTop.onclick = () => openChangePasswordModal(false);
    const bb = document.getElementById('btn-banner-cpw'); if (bb) bb.onclick = () => openChangePasswordModal(false);
    const rf = document.getElementById('btn-ref-stu'); if (rf) rf.onclick = async () => { await loadStudentExams(); renderStudentShell(); };
    const bExCode = document.getElementById('btn-stu-exams-code'); if (bExCode) bExCode.onclick = openStudentJoinCodeModal;
    const sJoin = document.getElementById('snav-join-code'); if (sJoin) sJoin.onclick = () => { state.mobileSidebarOpen = false; openStudentJoinCodeModal(); };
    const sCpw = document.getElementById('snav-cpw'); if (sCpw) sCpw.onclick = () => { state.mobileSidebarOpen = false; openChangePasswordModal(false); };
    const sOut = document.getElementById('snav-logout'); if (sOut) sOut.onclick = handleLogout;

    app.querySelectorAll('[data-open-exam]').forEach((b) => { b.onclick = () => NP.openStudentExamLobby(b.dataset.openExam); });

    app.querySelectorAll('[data-snav]').forEach((b) => {
      b.onclick = () => {
        state.studentPortalTab = b.dataset.snav;
        state.mobileSidebarOpen = false;
        if (window.NP_V35?.scrollToTopInstant) window.NP_V35.scrollToTopInstant();
        renderStudentShell();
      };
    });
    app.querySelectorAll('[data-snav-subj]').forEach((b) => {
      b.onclick = () => {
        state.studentActiveSubject = b.dataset.snavSubj;
        state.studentPortalTab = 'subject';
        state.mobileSidebarOpen = false;
        if (window.NP_V35?.scrollToTopInstant) window.NP_V35.scrollToTopInstant();
        renderStudentShell();
      };
    });

    const slot = document.getElementById('v67-student-slot');
    if (slot && NP.Modules.studentHub) {
      if (tab === 'home') {
        NP.Modules.studentHub.renderHomeSubjects(slot, (subjName) => {
          state.studentActiveSubject = subjName;
          state.studentPortalTab = 'subject';
          if (window.NP_V35?.scrollToTopInstant) window.NP_V35.scrollToTopInstant();
          renderStudentShell();
        });
      } else if (tab === 'subject') {
        NP.Modules.studentHub.renderSubjectWorkspace(slot, state.studentActiveSubject, () => {
          state.studentPortalTab = 'home';
          state.studentActiveSubject = '';
          if (window.NP_V35?.scrollToTopInstant) window.NP_V35.scrollToTopInstant();
          renderStudentShell();
        });
      } else if (tab === 'progress') {
        NP.Modules.studentHub.render(slot);
      } else if (tab === 'timetable' && NP.TkbConduct?.renderStudentTimetable) {
        NP.TkbConduct.renderStudentTimetable(slot);
      } else if (tab === 'conduct') {
        if (NP.ConductAnalytics?.renderStudentConductPro) NP.ConductAnalytics.renderStudentConductPro(slot);
        else if (NP.TkbConduct?.renderStudentConduct) NP.TkbConduct.renderStudentConduct(slot);
      } else if (tab === 'student_info' && NP.ExamOps?.renderStudentInfoHub) {
        NP.ExamOps.renderStudentInfoHub(slot);
      } else if (tab === 'stu_calendar' && NP.CalendarTimeline?.renderUserCalendarHub) {
        NP.CalendarTimeline.renderUserCalendarHub(slot, true);
      } else if (tab === 'stu_timeline' && NP.CalendarTimeline?.renderAuditTimelineView) {
        NP.CalendarTimeline.renderAuditTimelineView(slot);
      } else if (tab === 'stu_school_tt' && NP.TimetableSub?.renderSchoolTimetableHub) {
        NP.TimetableSub.renderSchoolTimetableHub(slot, true);
      } else if (tab === 'stu_transcript' && NP.StudentPillars?.renderStudentTranscriptSummary) {
        NP.StudentPillars.renderStudentTranscriptSummary(slot);
      } else if (tab === 'stu_exam_center' && NP.StudentPillars?.renderStudentExamCenter) {
        NP.StudentPillars.renderStudentExamCenter(slot);
      } else if (tab === 'stu_contests' && NP.StudentPillars?.renderStudentContestsHub) {
        NP.StudentPillars.renderStudentContestsHub(slot, false);
      } else if (tab === 'stu_export' && NP.DataSaas?.renderDataExchangeHub) {
        NP.DataSaas.renderDataExchangeHub(slot);
      }
    }
    const bStuGPdf = document.getElementById('btn-v84-stu-guide-pdf');
    if (bStuGPdf) bStuGPdf.onclick = () => exportQuickGuidePdf('student');
    const bStuGTog = document.getElementById('btn-v84-stu-toggle-guide');
    if (bStuGTog) {
      bStuGTog.onclick = () => {
        state.studentGuideCollapsed = !state.studentGuideCollapsed;
        const g = document.getElementById('v84-stu-guide-grid');
        if (g) g.style.display = state.studentGuideCollapsed ? 'none' : '';
        bStuGTog.textContent = state.studentGuideCollapsed ? 'Mở ▾' : 'Thu gọn ▴';
      };
    }
    const stuWel = document.getElementById('v71-stu-welcome-card');
    if (stuWel) stuWel.onclick = () => { state.studentPortalTab = 'student_info'; if (window.NP_V35?.scrollToTopInstant) window.NP_V35.scrollToTopInstant(); renderStudentShell(); };
    if (NP.TimetableSub?.bindAlertJumpButton) NP.TimetableSub.bindAlertJumpButton(document.getElementById('student-main'));
    if (NP.StudentPillars?.bindStudentDualPillarHome) NP.StudentPillars.bindStudentDualPillarHome(document.getElementById('student-main'));
    const todayStrip = document.getElementById('v69-home-today-strip');
    if (todayStrip) {
      todayStrip.onclick = () => {
        state.studentPortalTab = 'timetable';
        if (window.NP_V35?.scrollToTopInstant) window.NP_V35.scrollToTopInstant();
        renderStudentShell();
      };
    }

    try { window.dispatchEvent(new CustomEvent('np:tab-changed', { detail: { role: 'student', tab } })); } catch (e) {}
  }
  NP.renderStudentShell = renderStudentShell;

  window.addEventListener('DOMContentLoaded', () => NP.init());
})();
