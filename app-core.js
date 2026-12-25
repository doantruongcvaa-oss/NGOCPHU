// =====================================================================
// HỆ THỐNG KIỂM TRA TRỰC TUYẾN NGỌC PHÚ — BƯỚC 2A (LÕI GIAO DIỆN)
// Đăng nhập (Giáo viên / Mã vnEdu), Đổi mật khẩu mạnh 8-12 ký tự,
// Quản trị tài khoản 4 lớp (12B1, 12B2, 12C2, 12C3) & Import Excel vnEdu
// =====================================================================

(function () {
  const NP = window.NP;

  const state = {
    session: null,
    loginRole: 'student',
    teacherTab: 'students',
    studentTab: 'exams',
    classes: [],
    students: [],
    selectedClassId: 'all',
    searchQuery: '',
    showArchived: false,
    studentExams: [],
    pendingExamCode: null,
    sidebarOpen: false
  };

  NP.state = state;

  function parseHashExamCode() {
    const m = (window.location.hash || '').match(/^#\/thi\/([a-zA-Z0-9_-]+)/);
    return m ? m[1] : null;
  }

  NP.init = async function () {
    state.pendingExamCode = parseHashExamCode();
    window.addEventListener('hashchange', () => {
      const code = parseHashExamCode();
      if (code) {
        state.pendingExamCode = code;
        if (state.session && state.session.role === 'student') {
          NP.openStudentExamLobby(code);
        }
      }
    });

    const saved = NP.getSession();
    if (saved && saved.token) {
      try {
        const res = await NP.rpc('rpc_get_session', { p_token: saved.token });
        state.session = { token: saved.token, role: res.role, user: res.user, server_now: res.server_now };
        NP.setSession(state.session);
        await enterPortal();
        return;
      } catch (err) {
        NP.setSession(null);
        state.session = null;
      }
    }
    renderLogin();
  };

  async function enterPortal() {
    if (state.session.role === 'teacher') {
      await loadTeacherStudentsData();
      renderTeacherShell();
    } else {
      await loadStudentExams();
      renderStudentShell();
      if (state.session.user.must_change_password) {
        openChangePasswordModal(true);
      } else if (state.pendingExamCode) {
        NP.openStudentExamLobby(state.pendingExamCode);
      }
    }
  }

  // ===================================================================
  // 1. MÀN HÌNH ĐĂNG NHẬP (GIÁO VIÊN & HỌC SINH MÃ VNEDU)
  // ===================================================================
  function renderLogin() {
    const app = document.getElementById('app');
    const isStudent = state.loginRole === 'student';
    const examNotice = state.pendingExamCode
      ? `<div class="info-banner teal">${NP.icon('fileText')}<div>Em đang mở link đề thi mã <strong>${NP.esc(state.pendingExamCode)}</strong>. Hãy đăng nhập bằng <strong>Mã học sinh vnEdu</strong> để vào phòng thi.</div></div>`
      : '';

    app.innerHTML = `
      <div class="login-page">
        <div class="login-shell">
          <div class="login-brand-panel">
            <div>
              <div class="brand-mark">
                <div class="brand-logo-box">${NP.icon('logo', 'ico-lg')}</div>
                <div>
                  <div class="brand-title">${NP.CONFIG.APP_NAME}</div>
                  <div class="brand-sub">Trường ${NP.CONFIG.SCHOOL_NAME} • Năm học 2026–2027</div>
                </div>
              </div>
              <div class="brand-hero">
                <h1>Kiểm tra đánh giá chuẩn cấu trúc Bộ GD&amp;ĐT 2018</h1>
                <p>Nền tảng thi trực tuyến tối ưu cho học sinh THPT: hiển thị sắc nét công thức Toán – Lý – Hóa, lưu nháp tự động chống rớt mạng và đồng bộ bảng điểm chuẩn thứ tự sổ điểm vnEdu.</p>
                <ul class="brand-features">
                  <li><span class="dot-pill">${NP.icon('check', 'ico-sm')}</span> Đăng nhập trực tiếp bằng Mã học sinh vnEdu 10 số</li>
                  <li><span class="dot-pill">${NP.icon('check', 'ico-sm')}</span> Đủ 3 phần chuẩn 2018: ABCD, Đúng/Sai, Trả lời ngắn 4 ký tự</li>
                  <li><span class="dot-pill">${NP.icon('check', 'ico-sm')}</span> Bảo mật đề thi, đồng hồ máy chủ &amp; giám sát công bằng</li>
                </ul>
              </div>
            </div>
            <div style="font-size:12px; opacity:0.78;">Phụ trách chuyên môn: Thầy Đặng Ngọc Phú</div>
          </div>

          <div class="login-form-panel">
            <div class="role-tabs">
              <button type="button" class="role-tab ${isStudent ? 'active' : ''}" id="tab-role-student">
                ${NP.icon('user', 'ico-sm')} Học sinh
              </button>
              <button type="button" class="role-tab ${!isStudent ? 'active' : ''}" id="tab-role-teacher">
                ${NP.icon('shield', 'ico-sm')} Giáo viên
              </button>
            </div>

            <h2 class="login-heading">${isStudent ? 'Đăng nhập Học sinh' : 'Đăng nhập Quản trị Giáo viên'}</h2>
            <p class="login-desc">${isStudent ? 'Dành cho học sinh các lớp 12B1, 12B2, 12C2, 12C3.' : 'Quản lý danh sách lớp, kho đề thi và giám sát phòng thi.'}</p>

            ${examNotice}

            ${isStudent ? `
              <div class="info-banner warm">
                ${NP.icon('key', 'ico-sm')}
                <div><strong>Mật khẩu lần đầu:</strong> 8 chữ số ngày sinh <code>ddmmyyyy</code> (VD: sinh 17/09/2009 nhập <strong>17092009</strong>). Sau khi vào hệ thống, em nên đổi mật khẩu mạnh để bảo mật bài thi.</div>
              </div>
            ` : ''}

            <div id="login-error-box" class="info-banner danger" style="display:none;"></div>

            <form id="login-form" autocomplete="on">
              <div class="form-group">
                <label class="form-label" for="login-id">${isStudent ? 'Mã học sinh vnEdu (10 chữ số)' : 'Tên đăng nhập giáo viên'}</label>
                <div class="input-with-icon">
                  <span class="left-ico">${NP.icon('user', 'ico-sm')}</span>
                  <input id="login-id" class="form-control has-left" type="text"
                    inputmode="${isStudent ? 'numeric' : 'text'}"
                    placeholder="${isStudent ? 'Ví dụ: 2404490451' : 'Nhập tên đăng nhập (VD: ngocphu)'}"
                    required autofocus />
                </div>
              </div>

              <div class="form-group">
                <label class="form-label" for="login-pw">Mật khẩu (Mã PIN)</label>
                <div class="input-with-icon">
                  <span class="left-ico">${NP.icon('lock', 'ico-sm')}</span>
                  <input id="login-pw" class="form-control has-left has-right" type="password"
                    placeholder="${isStudent ? 'Nhập 8 số ddmmyyyy hoặc mật khẩu đã đổi' : 'Nhập mật khẩu giáo viên'}"
                    required />
                  <button type="button" class="input-eye-btn" data-eye-target="login-pw" title="Hiện/Ẩn mật khẩu">
                    ${NP.icon('eye', 'ico-sm')}
                  </button>
                </div>
              </div>

              <button type="submit" class="btn btn-primary btn-block" id="login-submit-btn" style="padding:11px 16px; margin-top:6px;">
                ${NP.icon('play', 'ico-sm')} <span>${isStudent ? 'Vào phòng thi' : 'Đăng nhập quản trị'}</span>
              </button>
            </form>
          </div>
        </div>
      </div>
    `;

    NP.bindPasswordEyes(app);
    document.getElementById('tab-role-student').onclick = () => { state.loginRole = 'student'; renderLogin(); };
    document.getElementById('tab-role-teacher').onclick = () => { state.loginRole = 'teacher'; renderLogin(); };

    document.getElementById('login-form').onsubmit = async (e) => {
      e.preventDefault();
      const btn = document.getElementById('login-submit-btn');
      const errBox = document.getElementById('login-error-box');
      const idVal = document.getElementById('login-id').value.trim();
      const pwVal = document.getElementById('login-pw').value;

      errBox.style.display = 'none';
      btn.disabled = true;
      btn.innerHTML = `<span class="spinner-sm"></span> Đang xác thực...`;

      try {
        const res = await NP.rpc('rpc_login', {
          p_identifier: idVal,
          p_password: pwVal,
          p_role: state.loginRole
        });
        state.session = { token: res.token, role: res.role, user: res.user, server_now: res.server_now };
        NP.setSession(state.session);
        NP.toast(`Xin chào ${res.user.full_name}!`, 'success');
        await enterPortal();
      } catch (err) {
        errBox.innerHTML = `${NP.icon('alert', 'ico-sm')}<div>${NP.esc(err.message)}</div>`;
        errBox.style.display = 'flex';
        btn.disabled = false;
        btn.innerHTML = `${NP.icon('play', 'ico-sm')} <span>${isStudent ? 'Vào phòng thi' : 'Đăng nhập quản trị'}</span>`;
      }
    };
  }

  async function handleLogout() {
    try {
      if (state.session && state.session.token) {
        await NP.rpc('rpc_logout', { p_token: state.session.token });
      }
    } catch (e) {}
    NP.setSession(null);
    state.session = null;
    NP.toast('Đã đăng xuất an toàn.', 'info');
    renderLogin();
  }
  NP.logout = handleLogout;

  // ===================================================================
  // 2. MODAL ĐỔI MẬT KHẨU MẠNH (8-12 KÝ TỰ, HOA, THƯỜNG, SỐ, ĐẶC BIỆT)
  // ===================================================================
  function openChangePasswordModal(forced = false) {
    const isStudent = state.session.role === 'student';
    NP.openModal({
      title: forced ? 'Đổi mật khẩu bảo mật (Bắt buộc)' : 'Đổi mật khẩu tài khoản',
      icon: 'key',
      bodyHtml: `
        <div class="info-banner teal">
          ${NP.icon('shield', 'ico-sm')}
          <div>Mật khẩu mới dài từ <strong>8 đến 12 ký tự</strong>, không chứa khoảng trắng hay chữ có dấu tiếng Việt, phải có đủ: <strong>chữ HOA, chữ thường, chữ số và ký tự đặc biệt</strong>.</div>
        </div>
        <div id="cpw-err" class="info-banner danger" style="display:none;"></div>
        <form id="cpw-form">
          <div class="form-group">
            <label class="form-label" for="cpw-old">Mật khẩu hiện tại</label>
            <div class="input-with-icon">
              <input id="cpw-old" class="form-control has-right" type="password"
                placeholder="${isStudent ? 'Nhập mật khẩu cũ (hoặc 8 số ddmmyyyy)' : 'Nhập mật khẩu hiện tại'}" required />
              <button type="button" class="input-eye-btn" data-eye-target="cpw-old">${NP.icon('eye', 'ico-sm')}</button>
            </div>
          </div>

          <div class="form-group">
            <label class="form-label" for="cpw-new">Mật khẩu mới (8–12 ký tự)</label>
            <div class="input-with-icon">
              <input id="cpw-new" class="form-control has-right" type="password" maxlength="12"
                placeholder="Ví dụ: VatLy@2026" required />
              <button type="button" class="input-eye-btn" data-eye-target="cpw-new">${NP.icon('eye', 'ico-sm')}</button>
            </div>
          </div>

          <div class="pw-rules" id="cpw-rules">
            <div class="pw-rule" data-r="lengthOk">${NP.icon('check', 'ico-sm')} 8 đến 12 ký tự</div>
            <div class="pw-rule" data-r="hasUpper">${NP.icon('check', 'ico-sm')} Có chữ VIẾT HOA (A-Z)</div>
            <div class="pw-rule" data-r="hasLower">${NP.icon('check', 'ico-sm')} Có chữ thường (a-z)</div>
            <div class="pw-rule" data-r="hasDigit">${NP.icon('check', 'ico-sm')} Có chữ số (0-9)</div>
            <div class="pw-rule" data-r="hasSpecial">${NP.icon('check', 'ico-sm')} Có ký tự đặc biệt (@#$!*)</div>
            <div class="pw-rule" data-r="noSpaceOrAccent">${NP.icon('check', 'ico-sm')} Không dấu cách / dấu TV</div>
          </div>

          <div class="form-group">
            <label class="form-label" for="cpw-confirm">Nhập lại mật khẩu mới</label>
            <div class="input-with-icon">
              <input id="cpw-confirm" class="form-control has-right" type="password" maxlength="12"
                placeholder="Nhập lại khớp hoàn toàn mật khẩu mới" required />
              <button type="button" class="input-eye-btn" data-eye-target="cpw-confirm">${NP.icon('eye', 'ico-sm')}</button>
            </div>
          </div>
        </form>
      `,
      footerHtml: `
        ${forced ? '' : `<button type="button" class="btn btn-outline" onclick="window.NP.closeModal()">Hủy</button>`}
        <button type="button" class="btn btn-primary" id="cpw-save-btn">${NP.icon('check', 'ico-sm')} Lưu mật khẩu mới</button>
      `
    });

    if (forced) {
      const closeBtn = document.getElementById('np-modal-close');
      if (closeBtn) closeBtn.style.display = 'none';
      const bd = document.getElementById('np-modal-backdrop');
      if (bd) bd.onclick = null;
    }

    NP.bindPasswordEyes(document.getElementById('modal-root'));

    const newInp = document.getElementById('cpw-new');
    newInp.addEventListener('input', () => {
      const val = newInp.value;
      const chk = NP.checkStrongPassword(val);
      document.querySelectorAll('#cpw-rules .pw-rule').forEach((el) => {
        const key = el.dataset.r;
        el.classList.remove('pass', 'fail-warn');
        if (val.length === 0) return;
        if (chk[key]) el.classList.add('pass');
        else if (key === 'noSpaceOrAccent') el.classList.add('fail-warn');
      });
    });

    document.getElementById('cpw-save-btn').onclick = async () => {
      const oldPw = document.getElementById('cpw-old').value;
      const newPw = document.getElementById('cpw-new').value;
      const cfPw = document.getElementById('cpw-confirm').value;
      const errEl = document.getElementById('cpw-err');
      const btn = document.getElementById('cpw-save-btn');
      errEl.style.display = 'none';

      const chk = NP.checkStrongPassword(newPw);
      if (!chk.valid) {
        errEl.innerHTML = `${NP.icon('alert', 'ico-sm')}<div>Mật khẩu mới chưa đạt đủ 6 tiêu chí màu xanh ở trên (lưu ý tắt bộ gõ tiếng Việt Unikey/Telex).</div>`;
        errEl.style.display = 'flex';
        return;
      }
      if (newPw !== cfPw) {
        errEl.innerHTML = `${NP.icon('alert', 'ico-sm')}<div>Xác nhận mật khẩu mới chưa khớp.</div>`;
        errEl.style.display = 'flex';
        return;
      }

      btn.disabled = true;
      btn.innerHTML = `<span class="spinner-sm"></span> Đang cập nhật...`;
      try {
        await NP.rpc('rpc_change_password', {
          p_token: state.session.token,
          p_old_password: oldPw,
          p_new_password: newPw
        });
        if (state.session.role === 'student') {
          state.session.user.is_default_password = false;
          state.session.user.must_change_password = false;
          NP.setSession(state.session);
        }
        NP.closeModal();
        NP.toast('Đã đổi mật khẩu mới thành công!', 'success');
        if (state.session.role === 'student') renderStudentShell();
      } catch (err) {
        errEl.innerHTML = `${NP.icon('alert', 'ico-sm')}<div>${NP.esc(err.message)}</div>`;
        errEl.style.display = 'flex';
        btn.disabled = false;
        btn.innerHTML = `${NP.icon('check', 'ico-sm')} Lưu mật khẩu mới`;
      }
    };
  }
  NP.openChangePasswordModal = openChangePasswordModal;

  // ===================================================================
  // 3. CỔNG GIÁO VIÊN (SIDEBAR + QUẢN TRỊ TÀI KHOẢN 4 LỚP VNEDU)
  // ===================================================================
  async function loadTeacherStudentsData() {
    const res = await NP.rpc('rpc_teacher_list_classes_and_students', {
      p_token: state.session.token,
      p_class_id: null,
      p_include_archived: state.showArchived
    });
    state.classes = res.classes || [];
    state.students = res.students || [];
  }
  NP.reloadStudents = loadTeacherStudentsData;

  function renderTeacherShell() {
    const app = document.getElementById('app');
    const u = state.session.user;
    const hasExamsMod = !!NP.Modules.exams;
    const hasMonitorMod = !!NP.Modules.monitor;

    app.innerHTML = `
      <div class="app-layout">
        <header class="topbar">
          <div class="topbar-left">
            <button class="btn-icon mobile-menu-btn" id="btn-toggle-sidebar" type="button">${NP.icon('menu')}</button>
            <div class="topbar-logo">${NP.icon('logo')}</div>
            <div>
              <div class="topbar-title">${NP.CONFIG.APP_NAME}</div>
              <div class="topbar-subtitle">Cổng Giáo Viên • ${NP.CONFIG.SCHOOL_NAME}</div>
            </div>
          </div>
          <div class="topbar-right">
            <div class="user-pill">
              <div class="user-avatar">${NP.initials(u.full_name)}</div>
              <div class="user-meta">
                <strong>${NP.esc(u.full_name)}</strong>
                <span>Giáo viên quản trị</span>
              </div>
            </div>
            <button class="btn-icon" id="btn-teacher-cpw" title="Đổi mật khẩu giáo viên">${NP.icon('key', 'ico-sm')}</button>
            <button class="btn btn-outline btn-sm" id="btn-logout">${NP.icon('logout', 'ico-sm')} <span>Đăng xuất</span></button>
          </div>
        </header>

        <div class="workspace">
          <aside class="sidebar ${state.sidebarOpen ? 'open' : ''}" id="teacher-sidebar">
            <div class="nav-section-label">Nghiệp vụ chính</div>
            <button class="nav-item ${state.teacherTab === 'students' ? 'active' : ''}" data-tab="students">
              ${NP.icon('users')} <span>Quản lý học sinh</span>
            </button>
            <button class="nav-item ${state.teacherTab === 'exams' ? 'active' : ''}" data-tab="exams">
              ${NP.icon('fileText')} <span>Kho đề &amp; Soạn đề</span>
              ${hasExamsMod ? '' : '<span class="nav-badge">2B</span>'}
            </button>
            <button class="nav-item ${state.teacherTab === 'monitor' ? 'active' : ''}" data-tab="monitor">
              ${NP.icon('chart')} <span>Giám thị &amp; Bảng điểm</span>
              ${hasMonitorMod ? '' : '<span class="nav-badge">2D</span>'}
            </button>
            <div class="nav-section-label">Tài khoản</div>
            <button class="nav-item" id="nav-cpw-btn">
              ${NP.icon('key')} <span>Đổi mật khẩu</span>
            </button>
          </aside>

          <main class="main-content" id="teacher-main"></main>
        </div>
      </div>
    `;

    document.getElementById('btn-logout').onclick = handleLogout;
    document.getElementById('btn-teacher-cpw').onclick = () => openChangePasswordModal(false);
    document.getElementById('nav-cpw-btn').onclick = () => openChangePasswordModal(false);
    document.getElementById('btn-toggle-sidebar').onclick = () => {
      state.sidebarOpen = !state.sidebarOpen;
      document.getElementById('teacher-sidebar').classList.toggle('open', state.sidebarOpen);
    };

    document.querySelectorAll('#teacher-sidebar .nav-item[data-tab]').forEach((btn) => {
      btn.onclick = () => {
        state.teacherTab = btn.dataset.tab;
        state.sidebarOpen = false;
        renderTeacherShell();
      };
    });

    const main = document.getElementById('teacher-main');
    if (state.teacherTab === 'students') {
      renderStudentManager(main);
    } else if (state.teacherTab === 'exams') {
      if (NP.Modules.exams && typeof NP.Modules.exams.render === 'function') {
        NP.Modules.exams.render(main);
      } else {
        main.innerHTML = `
          <div class="card"><div class="empty-state">
            <div class="empty-ico">${NP.icon('fileText', 'ico-lg')}</div>
            <h3>Mô-đun Kho đề &amp; Nhập đề Word (Bước 2B)</h3>
            <p>Cổng quản trị đã sẵn sàng. Khi thầy tạo thêm tệp <strong>module-exams.js</strong> ở Bước 2B trên GitHub, chức năng đưa file Word (gạch chân hoặc bảng đáp án), hiển thị KaTeX và cấu hình thang điểm sẽ tự động kích hoạt ngay tại đây.</p>
          </div></div>
        `;
      }
    } else if (state.teacherTab === 'monitor') {
      if (NP.Modules.monitor && typeof NP.Modules.monitor.render === 'function') {
        NP.Modules.monitor.render(main);
      } else {
        main.innerHTML = `
          <div class="card"><div class="empty-state">
            <div class="empty-ico">${NP.icon('chart', 'ico-lg')}</div>
            <h3>Mô-đun Giám thị &amp; Xuất bảng điểm (Bước 2D)</h3>
            <p>Khi thầy tạo thêm tệp <strong>module-monitor.js</strong> ở Bước 2D trên GitHub, màn hình theo dõi trực tiếp sĩ số 4 lớp, chấm lại hàng loạt và xuất bảng điểm Excel đúng 100% thứ tự STT gốc sẽ kích hoạt ngay tại đây.</p>
          </div></div>
        `;
      }
    }
  }
  NP.renderTeacherShell = renderTeacherShell;

  function getFilteredStudents() {
    const q = NP.removeAccents(state.searchQuery.trim());
    return state.students.filter((s) => {
      if (state.selectedClassId !== 'all' && s.class_id !== state.selectedClassId) return false;
      if (q) {
        const hay = NP.removeAccents(`${s.full_name} ${s.vnedu_code} ${s.class_code} ${s.dob_text}`);
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function renderStudentTableRows() {
    const tbody = document.getElementById('stu-table-body');
    const countLabel = document.getElementById('stu-count-label');
    if (!tbody) return;
    const filtered = getFilteredStudents();
    if (countLabel) countLabel.innerHTML = `Hiển thị <strong>${filtered.length}</strong> học sinh`;

    if (filtered.length === 0) {
      tbody.innerHTML = `<tr><td colspan="8" style="text-align:center; padding:34px; color:var(--text-muted);">Không tìm thấy học sinh phù hợp.</td></tr>`;
      return;
    }

    tbody.innerHTML = filtered.map((s) => {
      const isTempLocked = s.locked_until && new Date(s.locked_until) > new Date();
      return `
        <tr class="${s.is_locked || s.is_archived ? 'row-locked' : ''}">
          <td><strong>${s.order_index}</strong></td>
          <td><span class="code-mono">${NP.esc(s.vnedu_code)}</span></td>
          <td>
            <strong>${NP.esc(s.last_name)} ${NP.esc(s.first_name)}</strong>
            ${s.is_archived ? ' <span class="badge badge-gray">Lưu trữ</span>' : ''}
          </td>
          <td><span class="badge badge-teal">${NP.esc(s.class_code)}</span></td>
          <td>${NP.esc(s.dob_text)}</td>
          <td>
            ${s.is_default_password
              ? `<span class="badge badge-warm" title="Mặc định 8 số ngày sinh">PIN ngày sinh</span>`
              : `<span class="badge badge-success">Mật khẩu riêng</span>`}
          </td>
          <td>
            ${s.is_locked
              ? `<span class="badge badge-danger">Đã khóa</span>`
              : isTempLocked
                ? `<span class="badge badge-warm">Tạm khóa 5p</span>`
                : `<span class="badge badge-success">Hoạt động</span>`}
          </td>
          <td style="text-align:right;">
            <div class="action-row">
              <button class="btn-icon" data-act="edit" data-sid="${s.id}" title="Sửa thông tin">${NP.icon('edit', 'ico-sm')}</button>
              <button class="btn-icon warn" data-act="reset_dob" data-sid="${s.id}" title="Đặt lại mật khẩu về ngày sinh (${s.dob_text.replace(/\//g, '')})">${NP.icon('refresh', 'ico-sm')}</button>
              <button class="btn-icon" data-act="set_pin" data-sid="${s.id}" title="Đặt mật khẩu/PIN mới thủ công">${NP.icon('key', 'ico-sm')}</button>
              <button class="btn-icon ${s.is_locked ? '' : 'warn'}" data-act="${s.is_locked ? 'unlock' : 'lock'}" data-sid="${s.id}" title="${s.is_locked ? 'Mở khóa tài khoản' : 'Khóa tài khoản'}">
                ${NP.icon(s.is_locked ? 'unlock' : 'lock', 'ico-sm')}
              </button>
              ${s.is_archived
                ? `<button class="btn-icon" data-act="restore" data-sid="${s.id}" title="Khôi phục tài khoản">${NP.icon('check', 'ico-sm')}</button>`
                : `<button class="btn-icon danger" data-act="delete" data-sid="${s.id}" title="Xóa tài khoản">${NP.icon('trash', 'ico-sm')}</button>`}
            </div>
          </td>
        </tr>
      `;
    }).join('');

    tbody.querySelectorAll('[data-act]').forEach((btn) => {
      btn.onclick = () => {
        const stu = state.students.find((x) => x.id === btn.dataset.sid);
        if (stu) handleStudentRowAction(stu, btn.dataset.act);
      };
    });
  }

  function renderStudentManager(container) {
    const activeStudents = state.students.filter((s) => !s.is_archived);
    const lockedCount = activeStudents.filter((s) => s.is_locked).length;
    const changedPwCount = activeStudents.filter((s) => !s.is_default_password).length;
    const curClass = state.classes.find((c) => c.id === state.selectedClassId);

    container.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">Quản lý Tài khoản Học sinh (vnEdu)</h1>
          <p class="page-sub">
            ${curClass
              ? `Lớp <strong>${NP.esc(curClass.code)}</strong> • GVCN: ${NP.esc(curClass.homeroom_teacher || 'Chưa cập nhật')} • Sắp xếp đúng thứ tự STT gốc Excel`
              : `Đang quản lý ${state.classes.length} lớp học • Mật khẩu khởi tạo mặc định: 8 số ngày sinh (ddmmyyyy)`}
          </p>
        </div>
        <div class="toolbar-right">
          <button class="btn btn-soft" id="btn-export-accounts">${NP.icon('download', 'ico-sm')} Xuất danh sách Excel</button>
          <button class="btn btn-outline" id="btn-import-excel">${NP.icon('upload', 'ico-sm')} Nhập file Excel vnEdu</button>
          <button class="btn btn-primary" id="btn-add-student">${NP.icon('plus', 'ico-sm')} Thêm học sinh</button>
        </div>
      </div>

      <div class="stats-grid">
        <div class="stat-card">
          <div class="stat-ico teal">${NP.icon('users', 'ico-lg')}</div>
          <div><div class="stat-num">${activeStudents.length}</div><div class="stat-label">Tổng học sinh hoạt động</div></div>
        </div>
        <div class="stat-card">
          <div class="stat-ico success">${NP.icon('shield', 'ico-lg')}</div>
          <div><div class="stat-num">${changedPwCount}</div><div class="stat-label">Đã đổi mật khẩu mạnh</div></div>
        </div>
        <div class="stat-card">
          <div class="stat-ico warm">${NP.icon('key', 'ico-lg')}</div>
          <div><div class="stat-num">${activeStudents.length - changedPwCount}</div><div class="stat-label">Đang dùng PIN ngày sinh</div></div>
        </div>
        <div class="stat-card">
          <div class="stat-ico danger">${NP.icon('lock', 'ico-lg')}</div>
          <div><div class="stat-num">${lockedCount}</div><div class="stat-label">Tài khoản đang khóa</div></div>
        </div>
      </div>

      <div class="class-pills">
        <button class="class-pill ${state.selectedClassId === 'all' ? 'active' : ''}" data-cid="all">
          Tất cả các lớp <span class="pill-count">${activeStudents.length}</span>
        </button>
        ${state.classes.map((c) => `
          <button class="class-pill ${state.selectedClassId === c.id ? 'active' : ''}" data-cid="${c.id}">
            Lớp ${NP.esc(c.code)} <span class="pill-count">${c.active_count}</span>
          </button>
        `).join('')}
      </div>

      <div class="card">
        <div class="card-header">
          <div class="toolbar-left">
            <div class="input-with-icon search-box">
              <span class="left-ico">${NP.icon('search', 'ico-sm')}</span>
              <input id="stu-search" class="form-control has-left" type="text"
                value="${NP.esc(state.searchQuery)}"
                placeholder="Tìm theo họ tên hoặc mã vnEdu (không cần dấu)..." />
            </div>
            <label style="display:inline-flex; align-items:center; gap:6px; font-size:13px; color:var(--text-sub); cursor:pointer;">
              <input type="checkbox" id="chk-show-archived" ${state.showArchived ? 'checked' : ''} style="accent-color:var(--primary);" />
              Hiện tài khoản đã lưu trữ
            </label>
          </div>
          <div id="stu-count-label" style="font-size:13px; color:var(--text-sub);"></div>
        </div>

        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th style="width:62px;">STT</th>
                <th>Mã vnEdu</th>
                <th>Họ và tên</th>
                <th>Lớp</th>
                <th>Ngày sinh</th>
                <th>Mật khẩu</th>
                <th>Trạng thái</th>
                <th style="text-align:right;">Thao tác quản trị</th>
              </tr>
            </thead>
            <tbody id="stu-table-body"></tbody>
          </table>
        </div>
      </div>
    `;

    renderStudentTableRows();

    container.querySelectorAll('.class-pill').forEach((pill) => {
      pill.onclick = () => {
        state.selectedClassId = pill.dataset.cid;
        renderStudentManager(container);
      };
    });

    document.getElementById('stu-search').oninput = (e) => {
      state.searchQuery = e.target.value;
      renderStudentTableRows();
    };

    document.getElementById('chk-show-archived').onchange = async (e) => {
      state.showArchived = e.target.checked;
      await loadTeacherStudentsData();
      renderStudentManager(container);
    };

    document.getElementById('btn-add-student').onclick = () => openStudentFormModal(null);
    document.getElementById('btn-import-excel').onclick = () => openExcelImportModal();
    document.getElementById('btn-export-accounts').onclick = () => exportStudentListExcel(getFilteredStudents(), curClass ? curClass.code : 'TatCaLop');
  }

  async function handleStudentRowAction(stu, action) {
    if (action === 'edit') return openStudentFormModal(stu);
    if (action === 'set_pin') return openSetCustomPinModal(stu);

    if (action === 'reset_dob') {
      const dobPin = stu.dob_text.replace(/\//g, '');
      if (!confirm(`Đặt lại mật khẩu của em ${stu.full_name} (${stu.class_code}) về ngày sinh ${dobPin}?`)) return;
    } else if (action === 'lock') {
      if (!confirm(`Khóa tài khoản của em ${stu.full_name}? Học sinh sẽ lập tức bị đăng xuất.`)) return;
    } else if (action === 'delete') {
      const msg = stu.attempt_count > 0
        ? `Em ${stu.full_name} đã có ${stu.attempt_count} bài kiểm tra. Xóa sẽ chuyển tài khoản sang Lưu trữ để bảo toàn bảng điểm. Tiếp tục?`
        : `Xóa vĩnh viễn tài khoản của em ${stu.full_name} (${stu.vnedu_code})?`;
      if (!confirm(msg)) return;
    }

    try {
      const res = await NP.rpc('rpc_teacher_manage_student_account', {
        p_token: state.session.token,
        p_student_id: stu.id,
        p_action: action,
        p_new_pin: null
      });
      NP.toast(res.message || 'Thao tác thành công.', 'success');
      await loadTeacherStudentsData();
      renderStudentManager(document.getElementById('teacher-main'));
    } catch (err) {
      NP.toast(err.message, 'error');
    }
  }

  function openStudentFormModal(stu) {
    const isEdit = !!stu;
    const defaultClassId = stu ? stu.class_id : (state.selectedClassId !== 'all' ? state.selectedClassId : (state.classes[0]?.id || ''));

    NP.openModal({
      title: isEdit ? `Chỉnh sửa học sinh: ${stu.full_name}` : 'Thêm tài khoản học sinh mới',
      icon: isEdit ? 'edit' : 'plus',
      bodyHtml: `
        <div id="sf-err" class="info-banner danger" style="display:none;"></div>
        <form id="sf-form">
          <div class="form-grid-2">
            <div class="form-group">
              <label class="form-label">Lớp học *</label>
              <select id="sf-class" class="form-control" required>
                ${state.classes.map((c) => `<option value="${c.id}" ${c.id === defaultClassId ? 'selected' : ''}>Lớp ${NP.esc(c.code)}</option>`).join('')}
              </select>
            </div>
            <div class="form-group">
              <label class="form-label">STT trong sổ điểm</label>
              <input id="sf-order" class="form-control" type="number" min="1"
                value="${stu ? stu.order_index : ''}" placeholder="Để trống = xếp cuối lớp" />
            </div>
          </div>

          <div class="form-grid-2">
            <div class="form-group">
              <label class="form-label">Mã học sinh vnEdu *</label>
              <input id="sf-vnedu" class="form-control" type="text" value="${NP.esc(stu?.vnedu_code || '')}" placeholder="10 chữ số vnEdu" required />
            </div>
            <div class="form-group">
              <label class="form-label">Ngày sinh (dd/mm/yyyy) *</label>
              <input id="sf-dob" class="form-control" type="text" value="${NP.esc(stu?.dob_text || '')}" placeholder="VD: 17/09/2009" required />
            </div>
          </div>

          <div class="form-grid-2">
            <div class="form-group">
              <label class="form-label">Họ và tên đệm *</label>
              <input id="sf-last" class="form-control" type="text" value="${NP.esc(stu?.last_name || '')}" placeholder="VD: Nguyễn Cao Tuấn" required />
            </div>
            <div class="form-group">
              <label class="form-label">Tên *</label>
              <input id="sf-first" class="form-control" type="text" value="${NP.esc(stu?.first_name || '')}" placeholder="VD: Anh" required />
            </div>
          </div>
          ${!isEdit ? `<p class="form-hint">Mật khẩu mặc định của học sinh mới sẽ tự động khởi tạo bằng 8 số ngày sinh <strong>ddmmyyyy</strong>.</p>` : ''}
        </form>
      `,
      footerHtml: `
        <button type="button" class="btn btn-outline" onclick="window.NP.closeModal()">Hủy</button>
        <button type="button" class="btn btn-primary" id="sf-save">${NP.icon('check', 'ico-sm')} ${isEdit ? 'Lưu thay đổi' : 'Tạo tài khoản'}</button>
      `
    });

    document.getElementById('sf-save').onclick = async () => {
      const btn = document.getElementById('sf-save');
      const errEl = document.getElementById('sf-err');
      errEl.style.display = 'none';
      btn.disabled = true;

      try {
        const res = await NP.rpc('rpc_teacher_upsert_student', {
          p_token: state.session.token,
          p_payload: {
            id: stu ? stu.id : null,
            class_id: document.getElementById('sf-class').value,
            order_index: document.getElementById('sf-order').value || null,
            vnedu_code: document.getElementById('sf-vnedu').value.trim(),
            last_name: document.getElementById('sf-last').value.trim(),
            first_name: document.getElementById('sf-first').value.trim(),
            dob_text: document.getElementById('sf-dob').value.trim()
          }
        });
        NP.closeModal();
        NP.toast(isEdit ? 'Đã cập nhật thông tin học sinh.' : `Đã thêm học sinh! Mật khẩu mặc định: ${res.default_pin}`, 'success');
        await loadTeacherStudentsData();
        renderStudentManager(document.getElementById('teacher-main'));
      } catch (err) {
        errEl.innerHTML = `${NP.icon('alert', 'ico-sm')}<div>${NP.esc(err.message)}</div>`;
        errEl.style.display = 'flex';
        btn.disabled = false;
      }
    };
  }

  function openSetCustomPinModal(stu) {
    NP.openModal({
      title: `Đổi mã PIN / Mật khẩu: ${stu.full_name}`,
      icon: 'key',
      bodyHtml: `
        <p style="font-size:13px; color:var(--text-sub); margin-bottom:14px;">
          Lớp <strong>${NP.esc(stu.class_code)}</strong> • Mã vnEdu: <span class="code-mono">${NP.esc(stu.vnedu_code)}</span>
        </p>
        <div id="spin-err" class="info-banner danger" style="display:none;"></div>
        <div class="form-group">
          <label class="form-label" for="spin-val">Mật khẩu / Mã PIN mới (6–12 ký tự)</label>
          <input id="spin-val" class="form-control" type="text" maxlength="12" placeholder="Nhập mã PIN mới cho học sinh..." />
          <p class="form-hint">Hoặc dùng nút xoay mũi tên ngoài bảng để đặt nhanh về ngày sinh <strong>${stu.dob_text.replace(/\//g, '')}</strong>.</p>
        </div>
      `,
      footerHtml: `
        <button type="button" class="btn btn-outline" onclick="window.NP.closeModal()">Hủy</button>
        <button type="button" class="btn btn-primary" id="spin-save">${NP.icon('check', 'ico-sm')} Cập nhật mật khẩu</button>
      `
    });

    document.getElementById('spin-save').onclick = async () => {
      const val = document.getElementById('spin-val').value.trim();
      const errEl = document.getElementById('spin-err');
      errEl.style.display = 'none';
      try {
        const res = await NP.rpc('rpc_teacher_manage_student_account', {
          p_token: state.session.token,
          p_student_id: stu.id,
          p_action: 'set_pin',
          p_new_pin: val
        });
        NP.closeModal();
        NP.toast(res.message, 'success');
        await loadTeacherStudentsData();
        renderStudentManager(document.getElementById('teacher-main'));
      } catch (err) {
        errEl.innerHTML = `${NP.icon('alert', 'ico-sm')}<div>${NP.esc(err.message)}</div>`;
        errEl.style.display = 'flex';
      }
    };
  }

  function openExcelImportModal() {
    let parsedSheets = [];

    NP.openModal({
      title: 'Nhập danh sách lớp từ file Excel vnEdu (.xls / .xlsx)',
      icon: 'upload',
      size: 'lg',
      bodyHtml: `
        <div class="info-banner teal">
          ${NP.icon('fileText', 'ico-sm')}
          <div>Hỗ trợ trực tiếp file xuất từ vnEdu (giống file <strong>Danh sách học sinh.xls</strong> của trường). Hệ thống tự đọc các sheet lớp, giữ đúng STT gốc và khởi tạo mật khẩu mặc định <code>ddmmyyyy</code>.</div>
        </div>
        <div class="form-group">
          <label class="form-label">Chọn tệp Excel (.xls hoặc .xlsx)</label>
          <input id="excel-file-inp" class="form-control" type="file" accept=".xls,.xlsx" />
        </div>
        <div id="excel-preview-area"></div>
      `,
      footerHtml: `
        <button type="button" class="btn btn-outline" onclick="window.NP.closeModal()">Đóng</button>
        <button type="button" class="btn btn-primary" id="btn-run-excel-import" disabled>${NP.icon('upload', 'ico-sm')} Nạp các lớp đã chọn</button>
      `
    });

    document.getElementById('excel-file-inp').onchange = async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      if (typeof window.XLSX === 'undefined') {
        NP.toast('Thư viện đọc Excel đang tải, thầy thử lại sau 2 giây nhé.', 'warn');
        return;
      }

      const buf = await file.arrayBuffer();
      const wb = window.XLSX.read(buf, { type: 'array' });
      parsedSheets = [];

      wb.SheetNames.forEach((sheetName) => {
        const ws = wb.Sheets[sheetName];
        const rows = window.XLSX.utils.sheet_to_json(ws, { header: 1, raw: false });
        let gvcn = '';
        const list = [];

        rows.forEach((r) => {
          if (!Array.isArray(r) || r.length === 0) return;
          for (const cell of r) {
            const txt = String(cell || '').trim();
            if (txt.toUpperCase().includes('GIÁO VIÊN CHỦ NHIỆM')) {
              gvcn = txt.split(':').slice(1).join(':').trim();
            }
          }
          const stt = parseInt(String(r[0] ?? '').trim(), 10);
          const ma = String(r[1] ?? '').replace(/\.0$/, '').trim();
          const hoDem = String(r[2] ?? '').trim();
          const ten = String(r[3] ?? '').trim();
          const dob = String(r[4] ?? '').trim();
          if (!isNaN(stt) && stt > 0 && /^\d{6,}$/.test(ma) && ten) {
            list.push({ order_index: stt, vnedu_code: ma, last_name: hoDem, first_name: ten, dob_text: dob });
          }
        });

        if (list.length > 0) {
          parsedSheets.push({ code: sheetName.trim(), homeroom_teacher: gvcn, students: list });
        }
      });

      const preview = document.getElementById('excel-preview-area');
      const runBtn = document.getElementById('btn-run-excel-import');

      if (parsedSheets.length === 0) {
        preview.innerHTML = `<div class="info-banner danger">${NP.icon('alert', 'ico-sm')}<div>Không tìm thấy bảng học sinh hợp lệ trong file Excel này.</div></div>`;
        runBtn.disabled = true;
        return;
      }

      const defaultPick = new Set(['12B1', '12B2', '12C2', '12C3']);
      preview.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
          <strong style="font-size:13.5px;">Tìm thấy ${parsedSheets.length} lớp học — Tick chọn lớp muốn nạp:</strong>
          <div style="display:flex; gap:8px;">
            <button type="button" class="btn btn-outline btn-sm" id="pick-all-sheets">Chọn tất cả</button>
            <button type="button" class="btn btn-outline btn-sm" id="unpick-all-sheets">Bỏ chọn</button>
          </div>
        </div>
        <div class="sheet-pick-grid">
          ${parsedSheets.map((sh, i) => `
            <label class="sheet-pick-item ${defaultPick.has(sh.code) ? 'selected' : ''}">
              <input type="checkbox" class="sheet-chk" value="${i}" ${defaultPick.has(sh.code) ? 'checked' : ''} />
              <div>
                <strong>Lớp ${NP.esc(sh.code)}</strong>
                <div style="font-size:12px; color:var(--text-sub);">${sh.students.length} học sinh</div>
              </div>
            </label>
          `).join('')}
        </div>
        <div id="excel-progress" style="margin-top:12px; font-size:13px; color:var(--primary-hover); font-weight:600;"></div>
      `;

      const syncCards = () => {
        let count = 0;
        preview.querySelectorAll('.sheet-chk').forEach((chk) => {
          chk.closest('.sheet-pick-item').classList.toggle('selected', chk.checked);
          if (chk.checked) count++;
        });
        runBtn.disabled = count === 0;
      };
      preview.querySelectorAll('.sheet-chk').forEach((chk) => { chk.onchange = syncCards; });
      document.getElementById('pick-all-sheets').onclick = () => { preview.querySelectorAll('.sheet-chk').forEach((c) => c.checked = true); syncCards(); };
      document.getElementById('unpick-all-sheets').onclick = () => { preview.querySelectorAll('.sheet-chk').forEach((c) => c.checked = false); syncCards(); };
      syncCards();
    };

    document.getElementById('btn-run-excel-import').onclick = async () => {
      const selected = [...document.querySelectorAll('.sheet-chk:checked')].map((c) => parsedSheets[Number(c.value)]);
      if (selected.length === 0) return;

      const btn = document.getElementById('btn-run-excel-import');
      const prog = document.getElementById('excel-progress');
      btn.disabled = true;
      btn.innerHTML = `<span class="spinner-sm"></span> Đang nạp dữ liệu...`;

      let totalImported = 0;
      try {
        for (let i = 0; i < selected.length; i++) {
          const sh = selected[i];
          prog.textContent = `Đang nạp lớp ${sh.code} (${i + 1}/${selected.length})...`;
          const res = await NP.rpc('rpc_teacher_bulk_import_students', {
            p_token: state.session.token,
            p_class_code: sh.code,
            p_homeroom_teacher: sh.homeroom_teacher,
            p_students: sh.students
          });
          totalImported += res.imported_count || 0;
        }
        NP.closeModal();
        NP.toast(`Đã nạp thành công ${totalImported} học sinh từ ${selected.length} lớp!`, 'success');
        await loadTeacherStudentsData();
        renderStudentManager(document.getElementById('teacher-main'));
      } catch (err) {
        NP.toast(err.message, 'error');
        btn.disabled = false;
        btn.innerHTML = `${NP.icon('upload', 'ico-sm')} Nạp các lớp đã chọn`;
      }
    };
  }

  function exportStudentListExcel(list, suffix) {
    if (typeof window.XLSX === 'undefined') {
      NP.toast('Thư viện Excel chưa tải xong, thử lại sau 2 giây.', 'warn');
      return;
    }
    const rows = list.map((s) => ({
      'STT': s.order_index,
      'Mã học sinh (vnEdu)': s.vnedu_code,
      'Họ và tên đệm': s.last_name,
      'Tên': s.first_name,
      'Lớp': s.class_code,
      'Ngày sinh': s.dob_text,
      'Mật khẩu mặc định': s.dob_text.replace(/\//g, ''),
      'Trạng thái mật khẩu': s.is_default_password ? 'Chưa đổi (dùng ngày sinh)' : 'Đã đổi mật khẩu riêng',
      'Trạng thái tài khoản': s.is_locked ? 'Đã khóa' : 'Hoạt động'
    }));
    const ws = window.XLSX.utils.json_to_sheet(rows);
    const wb = window.XLSX.utils.book_new();
    window.XLSX.utils.book_append_sheet(wb, ws, suffix.slice(0, 31));
    window.XLSX.writeFile(wb, `DanhSachTaiKhoan_${suffix}.xlsx`);
    NP.toast('Đã xuất file danh sách tài khoản Excel!', 'success');
  }

  // ===================================================================
  // 4. CỔNG HỌC SINH (DANH SÁCH BÀI THI, MÃ ĐỀ & ĐỔI MẬT KHẨU)
  // ===================================================================
  async function loadStudentExams() {
    try {
      const res = await NP.rpc('rpc_student_list_exams', { p_token: state.session.token });
      state.studentExams = res.exams || [];
    } catch (e) {
      state.studentExams = [];
    }
  }
  NP.reloadStudentExams = loadStudentExams;

  NP.openStudentExamLobby = function (code) {
    if (NP.Modules.takeExam && typeof NP.Modules.takeExam.openLobby === 'function') {
      NP.Modules.takeExam.openLobby(code);
    } else {
      NP.toast(`Phòng thi trực tuyến (Bước 2C) sẽ mở cho mã đề ${code} sau khi thầy tạo tệp module-take-exam.js trên GitHub.`, 'warn');
    }
  };

  function renderStudentShell() {
    const app = document.getElementById('app');
    const u = state.session.user;

    app.innerHTML = `
      <div class="app-layout">
        <header class="topbar">
          <div class="topbar-left">
            <div class="topbar-logo">${NP.icon('logo')}</div>
            <div>
              <div class="topbar-title">${NP.CONFIG.APP_NAME}</div>
              <div class="topbar-subtitle">Phòng Thi Học Sinh • Lớp ${NP.esc(u.class_code)}</div>
            </div>
          </div>
          <div class="topbar-right">
            <div class="user-pill">
              <div class="user-avatar">${NP.initials(u.full_name)}</div>
              <div class="user-meta">
                <strong>${NP.esc(u.full_name)}</strong>
                <span>${NP.esc(u.class_code)} • ${NP.esc(u.vnedu_code)}</span>
              </div>
            </div>
            <button class="btn btn-soft btn-sm" id="btn-stu-cpw">${NP.icon('key', 'ico-sm')} <span>Đổi mật khẩu</span></button>
            <button class="btn btn-outline btn-sm" id="btn-stu-logout">${NP.icon('logout', 'ico-sm')} <span>Thoát</span></button>
          </div>
        </header>

        <main class="main-content" id="student-main">
          ${u.is_default_password ? `
            <div class="info-banner warm" style="align-items:center; justify-content:space-between; flex-wrap:wrap;">
              <div style="display:flex; gap:10px; align-items:center;">
                ${NP.icon('shield')}
                <div><strong>Bảo mật tài khoản:</strong> Em đang dùng mật khẩu mặc định theo ngày sinh. Hãy đổi sang mật khẩu mạnh (8–12 ký tự) để bạn khác không vào nhầm tài khoản của em.</div>
              </div>
              <button class="btn btn-warm btn-sm" id="btn-banner-cpw">${NP.icon('key', 'ico-sm')} Đổi mật khẩu ngay</button>
            </div>
          ` : ''}

          <div class="page-header">
            <div>
              <h1 class="page-title">Xin chào, ${NP.esc(u.full_name)}!</h1>
              <p class="page-sub">Lớp <strong>${NP.esc(u.class_code)}</strong> • STT sổ điểm: <strong>${u.order_index}</strong> • Mã vnEdu: <span class="code-mono">${NP.esc(u.vnedu_code)}</span></p>
            </div>
            <div class="toolbar-right">
              <div class="input-with-icon" style="width:210px;">
                <span class="left-ico">${NP.icon('qr', 'ico-sm')}</span>
                <input id="quick-exam-code" class="form-control has-left" type="text" placeholder="Nhập mã đề thi..." />
              </div>
              <button class="btn btn-primary" id="btn-join-code">${NP.icon('play', 'ico-sm')} Vào đề</button>
            </div>
          </div>

          <div id="student-exam-list-area">
            ${state.studentExams.length === 0 ? `
              <div class="card"><div class="empty-state">
                <div class="empty-ico">${NP.icon('fileText', 'ico-lg')}</div>
                <h3>Chưa có bài kiểm tra nào đang mở</h3>
                <p>Khi thầy Đặng Ngọc Phú giao đề cho lớp <strong>${NP.esc(u.class_code)}</strong> hoặc gửi đường link đề thi vào nhóm lớp, bài kiểm tra sẽ hiển thị ngay tại đây.</p>
                <button class="btn btn-soft" id="btn-refresh-stu-exams">${NP.icon('refresh', 'ico-sm')} Tải lại danh sách đề</button>
              </div></div>
            ` : `
              <div class="exam-card-grid">
                ${state.studentExams.map((ex) => {
                  const stBadge = ex.time_state === 'upcoming'
                    ? `<span class="badge badge-warm">Chưa tới giờ mở</span>`
                    : ex.time_state === 'closed'
                      ? `<span class="badge badge-gray">Đã khóa đề</span>`
                      : `<span class="badge badge-success">Đang mở phòng thi</span>`;
                  const att = ex.latest_attempt;
                  return `
                    <div class="exam-card">
                      <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
                        <span class="badge badge-teal">${NP.esc(ex.subject)} • Khối ${ex.grade}</span>
                        ${stBadge}
                      </div>
                      <div>
                        <h3 style="font-size:16px; font-weight:800; margin-bottom:4px;">${NP.esc(ex.title)}</h3>
                        <div style="font-size:12.5px; color:var(--text-sub); display:flex; flex-wrap:wrap; gap:10px;">
                          <span>${ex.question_count} câu hỏi</span>
                          <span>•</span>
                          <span>${ex.duration_minutes > 0 ? ex.duration_minutes + ' phút' : 'Không giới hạn giờ'}</span>
                        </div>
                      </div>
                      <div style="font-size:12px; color:var(--text-muted); border-top:1px dashed var(--border); padding-top:10px;">
                        <div>Mở đề: <strong>${NP.fmtDateTime(ex.starts_at)}</strong></div>
                        <div>Khóa đề: <strong>${NP.fmtDateTime(ex.ends_at)}</strong></div>
                      </div>
                      <div style="display:flex; justify-content:space-between; align-items:center; margin-top:auto; padding-top:4px;">
                        ${att && att.can_view_score && att.total_score !== null
                          ? `<span class="badge badge-teal" style="font-size:13px;">Điểm: <strong>${att.total_score}/10</strong></span>`
                          : att && att.status !== 'in_progress'
                            ? `<span class="badge badge-warm">Đã nộp (chờ công bố)</span>`
                            : `<span style="font-size:12px; color:var(--text-muted);">Đã làm: ${ex.attempt_count}/${ex.max_attempts || '∞'} lượt</span>`}
                        <button class="btn btn-primary btn-sm" data-open-exam="${NP.esc(ex.short_code)}">
                          ${NP.icon('play', 'ico-sm')} ${att && att.status === 'in_progress' ? 'Làm tiếp' : 'Mở đề'}
                        </button>
                      </div>
                    </div>
                  `;
                }).join('')}
              </div>
            `}
          </div>
        </main>
      </div>
    `;

    document.getElementById('btn-stu-logout').onclick = handleLogout;
    document.getElementById('btn-stu-cpw').onclick = () => openChangePasswordModal(false);
    const bannerBtn = document.getElementById('btn-banner-cpw');
    if (bannerBtn) bannerBtn.onclick = () => openChangePasswordModal(false);

    const refreshBtn = document.getElementById('btn-refresh-stu-exams');
    if (refreshBtn) {
      refreshBtn.onclick = async () => {
        await loadStudentExams();
        renderStudentShell();
        NP.toast('Đã làm mới danh sách đề.', 'info');
      };
    }

    document.getElementById('btn-join-code').onclick = () => {
      const code = document.getElementById('quick-exam-code').value.trim();
      if (!code) return NP.toast('Em hãy nhập mã đề thi thầy gửi.', 'warn');
      NP.openStudentExamLobby(code);
    };

    app.querySelectorAll('[data-open-exam]').forEach((btn) => {
      btn.onclick = () => NP.openStudentExamLobby(btn.dataset.openExam);
    });
  }
  NP.renderStudentShell = renderStudentShell;

  window.addEventListener('DOMContentLoaded', () => {
    NP.init();
  });
})();
