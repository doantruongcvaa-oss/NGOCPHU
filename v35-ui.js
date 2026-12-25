// =====================================================================
// THẦY PHÚ VẬT LÝ — v35-ui.js (GIAI ĐOẠN 1.2)
// Khung giao diện chuẩn hóa v3.5:
// - Sidebar Toggle dưới Banner (kiểu Gemini)
// - Topbar Responsive & Menu thả xuống Avatar cho Mobile
// - Thanh nổi ảo 2 giây giữa chân trang (Vector SVG)
// - Bản quyền 1 dòng liền mạch + Hộp thoại bản quyền
// - Màn hình Đăng nhập gọn trọn 1 màn hình điện thoại (3 tab 1 hàng)
// - Tự đo bề rộng đáp án sau KaTeX (4/2/1 cột) & Chống rơi dấu câu
// - Động cơ in sạch qua iframe cô lập (0% dính giao diện màn hình)
// =====================================================================

(function () {
  if (window.NP_V35 && window.NP_V35.__loaded) return;

  const SVG = {
    sidebar: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2.5"/><line x1="9" y1="4" x2="9" y2="20"/></svg>`,
    arrowUp: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5"/><path d="m5 12 7-7 7 7"/></svg>`,
    save: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>`,
    printer: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>`,
    excel: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><path d="M8 13h8"/><path d="M8 17h8"/></svg>`,
    refresh: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>`,
    settings: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`,
    logout: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>`,
    mail: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>`,
    phone: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>`,
    info: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>`,
    copy: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M14.83 14.83a4 4 0 1 1 0-5.66"/></svg>`
  };

  let dockHideTimer = null;
  let dockHovering = false;
  let applyDebounce = null;
  let origTopbarSidebarBtn = null;

  // ===================================================================
  // 1. SIDEBAR TOGGLE DƯỚI BANNER (KIỂU GEMINI)
  // ===================================================================
  function restoreSidebarState() {
    try {
      if (window.innerWidth > 860 && localStorage.getItem('np_v35_sb_collapsed') === '1') {
        document.body.classList.add('v35-sb-collapsed');
      }
    } catch (e) {}
  }

  function toggleSidebarSmart() {
    const sb = document.querySelector('.sidebar, aside.sidebar');
    if (window.innerWidth <= 860) {
      if (origTopbarSidebarBtn) {
        origTopbarSidebarBtn.click();
      } else if (sb) {
        sb.classList.toggle('open');
        sb.classList.toggle('show');
      }
      return;
    }
    const collapsed = document.body.classList.toggle('v35-sb-collapsed');
    try { localStorage.setItem('np_v35_sb_collapsed', collapsed ? '1' : '0'); } catch (e) {}
    setTimeout(() => reflowMcqGrids(document), 220);
  }

  function enhanceSidebarToggle() {
    const topbarLeft = document.querySelector('.topbar-left');
    const sb = document.querySelector('.sidebar, aside.sidebar');
    if (!sb) {
      const fab = document.getElementById('v35-sb-reopen-fab');
      if (fab) fab.classList.remove('is-needed');
      return;
    }

    // Ẩn nút ẩn/hiện Sidebar cũ nằm trên thanh Banner ngang
    if (topbarLeft) {
      const candidates = [...topbarLeft.querySelectorAll('button')];
      for (const btn of candidates) {
        if (btn.id === 'btn-lobby-back' || btn.id === 'btn-rev-back') continue;
        const txt = (btn.textContent || '').trim();
        const title = (btn.title || btn.getAttribute('aria-label') || '').toLowerCase();
        const isToggle = !txt && (btn.id.includes('sidebar') || btn.id.includes('menu') || title.includes('menu') || title.includes('sidebar') || title.includes('thanh') || btn === candidates[0]);
        if (isToggle && !btn.dataset.v35HiddenTopSb) {
          origTopbarSidebarBtn = btn;
          btn.style.display = 'none';
          btn.dataset.v35HiddenTopSb = '1';
          break;
        }
      }
    }

    // Gắn nút thu gọn vào mép phải phía trên cùng của thanh Sidebar (dưới Banner)
    if (!sb.querySelector('.v35-sb-header-row')) {
      const firstCap = sb.querySelector('.nav-section-title, .sidebar-section-title, .sb-section-title');
      const capText = firstCap ? firstCap.textContent.trim() : 'NGHIỆP VỤ CHÍNH';
      if (firstCap) firstCap.style.display = 'none';

      const row = document.createElement('div');
      row.className = 'v35-sb-header-row';
      row.innerHTML = `
        <span class="v35-sb-section-cap">${capText}</span>
        <button type="button" class="v35-sb-toggle-btn" title="Thu gọn / Mở rộng thanh bên">${SVG.sidebar}</button>
      `;
      row.querySelector('.v35-sb-toggle-btn').onclick = toggleSidebarSmart;
      sb.insertBefore(row, sb.firstChild);
    }

    // Nút mở Sidebar gọn dưới Banner cho điện thoại (< 860px)
    let fab = document.getElementById('v35-sb-reopen-fab');
    if (!fab) {
      fab = document.createElement('button');
      fab.id = 'v35-sb-reopen-fab';
      fab.type = 'button';
      fab.className = 'v35-sb-reopen-fab no-print';
      fab.title = 'Mở danh mục';
      fab.innerHTML = SVG.sidebar;
      fab.onclick = toggleSidebarSmart;
      document.body.appendChild(fab);
    }
    fab.classList.add('is-needed');
  }

  // ===================================================================
  // 2. TOPBAR RESPONSIVE & MENU AVATAR TRÊN MÀN HÌNH HẸP
  // ===================================================================
  function enhanceTopbarAndAvatar() {
    const topbar = document.querySelector('.topbar, header.topbar, .app-header');
    if (!topbar || topbar.dataset.v35TopbarReady === '1') return;
    topbar.dataset.v35TopbarReady = '1';

    const right = topbar.querySelector('.topbar-right');
    if (!right) return;

    const userTrigger = right.querySelector('.user-pill, .topbar-user');
    const themeWrap = right.querySelector('.theme-switcher, [class*="theme-pill"], [id*="theme-switch"]');
    const allBtns = [...right.querySelectorAll('button')];

    let settingsBtn = null;
    let logoutBtn = null;

    allBtns.forEach((b) => {
      if (userTrigger && userTrigger.contains(b)) return;
      if (themeWrap && themeWrap.contains(b)) return;
      const t = ((b.textContent || '') + ' ' + (b.title || '') + ' ' + (b.id || '')).toLowerCase();
      if (t.includes('đăng xuất') || t.includes('thoát') || t.includes('logout')) {
        logoutBtn = b;
        b.classList.add('v35-hide-mobile');
      } else if (t.includes('cài đặt') || t.includes('tài khoản') || t.includes('account') || t.includes('setting')) {
        settingsBtn = b;
        b.classList.add('v35-hide-mobile');
      }
    });

    if (themeWrap) themeWrap.classList.add('v35-hide-mobile');
    if (!userTrigger) return;

    // Tạo menu thả xuống từ Avatar
    let dd = document.getElementById('v35-avatar-dropdown');
    if (!dd) {
      dd = document.createElement('div');
      dd.id = 'v35-avatar-dropdown';
      dd.className = 'v35-avatar-dropdown no-print';
      document.body.appendChild(dd);
      document.addEventListener('click', (e) => {
        if (!dd.classList.contains('open')) return;
        if (dd.contains(e.target) || (userTrigger && userTrigger.contains(e.target))) return;
        dd.classList.remove('open');
      });
    }

    userTrigger.classList.add('v35-user-trigger');
    userTrigger.addEventListener('click', (e) => {
      if (window.innerWidth > 860) return; // Desktop giữ hành vi cũ
      e.preventDefault();
      e.stopPropagation();

      const u = window.NP?.state?.session?.user || {};
      const name = u.full_name || userTrigger.textContent.trim() || 'Tài khoản';
      const sub = u.class_code ? `Lớp ${u.class_code} • ${u.vnedu_code || ''}` : (u.school_name || 'Giáo viên');

      dd.innerHTML = `
        <div class="v35-av-head">
          <div class="v35-av-name">${name}</div>
          <div class="v35-av-sub">${sub}</div>
        </div>
        ${themeWrap ? `<div class="v35-av-themes"><span style="font-size:12px;font-weight:700;color:var(--text-sub,#64748b);">Màu giao diện</span><div id="v35-av-theme-slot" style="display:flex;gap:6px;"></div></div>` : ''}
        <button type="button" class="v35-av-item" id="v35-av-acc">${SVG.settings}<span>Tài khoản &amp; Cài đặt</span></button>
        <button type="button" class="v35-av-item danger" id="v35-av-out">${SVG.logout}<span>Đăng xuất</span></button>
      `;

      // Nhân bản nút chọn màu và nối thẳng vào nút gốc của theme-switcher.js
      if (themeWrap) {
        const slot = dd.querySelector('#v35-av-theme-slot');
        const origDots = [...themeWrap.querySelectorAll('button')];
        origDots.forEach((origDot) => {
          const clone = origDot.cloneNode(true);
          clone.style.width = '24px';
          clone.style.height = '24px';
          clone.onclick = () => { origDot.click(); dd.classList.remove('open'); };
          slot.appendChild(clone);
        });
      }

      dd.querySelector('#v35-av-acc').onclick = () => {
        dd.classList.remove('open');
        if (settingsBtn) settingsBtn.click();
        else if (window.NP?.state) {
          window.NP.state.teacherTab = 'account';
          if (window.NP.renderTeacherShell) window.NP.renderTeacherShell();
        }
      };
      dd.querySelector('#v35-av-out').onclick = () => {
        dd.classList.remove('open');
        if (logoutBtn) logoutBtn.click();
        else if (window.NP?.logout) window.NP.logout();
      };

      dd.classList.toggle('open');
    });
  }

  // ===================================================================
  // 3. THANH NỔI ẢO 2 GIÂY (GHOST BOTTOM PILL — VECTOR SVG)
  // ===================================================================
  function buildGhostDock() {
    let dock = document.getElementById('v35-ghost-dock');
    if (dock) return dock;

    dock = document.createElement('div');
    dock.id = 'v35-ghost-dock';
    dock.className = 'v35-ghost-dock no-print';
    document.body.appendChild(dock);

    dock.addEventListener('mouseenter', () => { dockHovering = true; clearTimeout(dockHideTimer); });
    dock.addEventListener('mouseleave', () => { dockHovering = false; scheduleHideDock(); });
    dock.addEventListener('touchstart', () => { dockHovering = true; clearTimeout(dockHideTimer); }, { passive: true });
    dock.addEventListener('touchend', () => { dockHovering = false; scheduleHideDock(); }, { passive: true });

    const onUserScroll = () => {
      if (document.body.classList.contains('v35-omr-fullscreen')) return;
      if (document.querySelector('.login-page, .auth-shell')) return;
      refreshGhostDockActions();
      dock.classList.add('is-visible');
      scheduleHideDock();
    };

    window.addEventListener('scroll', onUserScroll, { passive: true });
    window.addEventListener('wheel', onUserScroll, { passive: true });
    window.addEventListener('touchmove', onUserScroll, { passive: true });

    return dock;
  }

  function scheduleHideDock() {
    clearTimeout(dockHideTimer);
    dockHideTimer = setTimeout(() => {
      if (dockHovering) return;
      const dock = document.getElementById('v35-ghost-dock');
      if (dock) dock.classList.remove('is-visible');
    }, 2000);
  }

  function findVisibleButtonByKeywords(keywords) {
    const btns = [...document.querySelectorAll('main button, .main-content button, .content-area button')];
    for (const b of btns) {
      if (b.closest('.v35-ghost-dock, .modal, .v35-avatar-dropdown')) continue;
      if (b.offsetParent === null || b.disabled) continue;
      const txt = (b.textContent || '').toLowerCase();
      if (keywords.some((k) => txt.includes(k))) return b;
    }
    return null;
  }

  function refreshGhostDockActions() {
    const dock = document.getElementById('v35-ghost-dock');
    if (!dock) return;

    const btnSave = findVisibleButtonByKeywords(['lưu', 'xuất bản', 'nộp bài']);
    const btnPdf = findVisibleButtonByKeywords(['xuất pdf', 'lưu pdf', 'in phiếu']);
    const btnExcel = findVisibleButtonByKeywords(['excel', 'vnedu']);
    const btnReload = findVisibleButtonByKeywords(['làm mới']);

    const actions = [];
    if (btnSave) actions.push({ icon: SVG.save, label: 'Lưu nhanh', primary: true, fn: () => btnSave.click() });
    if (btnPdf) actions.push({ icon: SVG.printer, label: 'PDF / In', fn: () => btnPdf.click() });
    if (btnExcel) actions.push({ icon: SVG.excel, label: 'Excel', fn: () => btnExcel.click() });
    if (btnReload) actions.push({ icon: SVG.refresh, label: 'Làm mới', fn: () => btnReload.click() });

    dock.innerHTML = '';
    actions.forEach((a) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `v35-gd-btn ${a.primary ? 'is-primary' : ''}`;
      b.title = a.label;
      b.innerHTML = `${a.icon}<span class="v35-gd-lbl">${a.label}</span>`;
      b.onclick = () => { a.fn(); scheduleHideDock(); };
      dock.appendChild(b);
    });

    if (actions.length > 0) {
      const sep = document.createElement('span');
      sep.className = 'v35-gd-sep';
      dock.appendChild(sep);
    }

    const topBtn = document.createElement('button');
    topBtn.type = 'button';
    topBtn.className = 'v35-gd-btn';
    topBtn.title = 'Trở về đầu trang';
    topBtn.innerHTML = `${SVG.arrowUp}<span class="v35-gd-lbl">Đầu trang</span>`;
    topBtn.onclick = () => {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      const main = document.querySelector('.main-content, .content-area');
      if (main && main.scrollTop > 0) main.scrollTo({ top: 0, behavior: 'smooth' });
      scheduleHideDock();
    };
    dock.appendChild(topBtn);
  }

  // ===================================================================
  // 4. THANH BẢN QUYỀN CHÂN TRANG 1 DÒNG DUY NHẤT
  // ===================================================================
  function openCopyrightModal() {
    const html = `
      <div style="font-size:13.5px; line-height:1.65; color:var(--text-main, #18223A);">
        <p style="margin:0 0 8px;"><strong>Hệ thống Quản trị Học tập &amp; Khảo thí Trực tuyến — Thầy Phú Vật Lý (v3.5)</strong></p>
        <p style="margin:0 0 6px;">• Đơn vị: <strong>Trường THPT Chu Văn An A — Đồng Nai</strong></p>
        <p style="margin:0 0 6px;">• Tác giả &amp; Chủ sở hữu bản quyền: <strong>Đặng Ngọc Phú</strong></p>
        <p style="margin:0 0 6px;">• Email hỗ trợ: <a href="mailto:ngocphuvl89@gmail.com" style="color:var(--primary,#07A4B5);font-weight:700;">ngocphuvl89@gmail.com</a></p>
        <p style="margin:0 0 10px;">• Điện thoại / Zalo: <a href="tel:0979545416" style="color:var(--primary,#07A4B5);font-weight:700;">0979 545 416</a></p>
        <div style="padding:10px 12px; border-radius:10px; background:var(--bg-main,#f4fafc); font-size:12.5px; color:var(--text-sub,#475569);">
          © 2026 Đặng Ngọc Phú. Bảo lưu mọi quyền. Hệ thống tích hợp thi trực tuyến chống gian lận, đảo đề Word nguyên bản &amp; chấm phiếu Camera chuẩn Công văn 7991 / 1239.
        </div>
      </div>`;
    if (window.NP && window.NP.openModal) {
      window.NP.openModal({
        title: 'Thông tin bản quyền & Liên hệ',
        icon: 'shield',
        bodyHtml: html,
        footerHtml: `<button class="btn btn-primary btn-sm" onclick="window.NP.closeModal()">Đóng</button>`
      });
    } else {
      alert('Bản quyền thuộc về Đặng Ngọc Phú • ngocphuvl89@gmail.com • 0979545416');
    }
  }

  function normalizeFooterOneLine() {
    const candidates = [...document.querySelectorAll('footer, .app-footer, .site-footer, .copyright-bar, div')];
    for (const el of candidates) {
      if (el.classList.contains('v35-footer-bar') || el.dataset.v35FooterDone === '1') continue;
      if (el.closest('.modal, .v35-avatar-dropdown')) continue;
      const txt = el.textContent || '';
      if (txt.includes('ngocphuvl89@gmail.com') && txt.includes('Đặng Ngọc Phú') && txt.length < 320) {
        // Chỉ chọn phần tử bao bọc trực tiếp footer (không chọn #app hay body)
        if (el.id === 'app' || el.tagName === 'MAIN' || el.querySelector('table, form, .topbar')) continue;
        el.dataset.v35FooterDone = '1';
        el.className = 'v35-footer-bar no-print';
        el.innerHTML = `
          <span class="v35-ft-ver">v3.5</span>
          <span class="v35-ft-item v35-ft-hide-sm">Hệ thống quản trị học tập trực tuyến</span>
          <span class="v35-ft-dot v35-ft-hide-sm">•</span>
          <span class="v35-ft-item">${SVG.copy}<strong>Đặng Ngọc Phú</strong></span>
          <span class="v35-ft-dot v35-ft-hide-sm">•</span>
          <a class="v35-ft-item v35-ft-hide-sm" href="mailto:ngocphuvl89@gmail.com">${SVG.mail}<span>ngocphuvl89@gmail.com</span></a>
          <span class="v35-ft-dot v35-ft-hide-sm">•</span>
          <a class="v35-ft-item v35-ft-hide-sm" href="tel:0979545416">${SVG.phone}<span>0979545416</span></a>
          <span class="v35-ft-dot">•</span>
          <button type="button" class="v35-ft-info-btn" id="v35-open-copyright">${SVG.info}<span>Bản quyền</span></button>
        `;
        const btn = el.querySelector('#v35-open-copyright');
        if (btn) btn.onclick = openCopyrightModal;
        break;
      }
    }
  }

  // ===================================================================
  // 5. GỌN HÓA MÀN HÌNH ĐĂNG NHẬP ĐIỆN THOẠI (3 TAB TRÊN 1 HÀNG)
  // ===================================================================
  function optimizeMobileLogin() {
    const btns = [...document.querySelectorAll('button')];
    const stuBtn = btns.find((b) => (b.textContent || '').trim().includes('Học sinh'));
    const tchBtn = btns.find((b) => (b.textContent || '').trim().includes('Giáo viên'));
    const regBtn = btns.find((b) => (b.textContent || '').trim().includes('Đăng ký GV'));

    if (stuBtn && tchBtn && regBtn && stuBtn.parentElement === tchBtn.parentElement) {
      stuBtn.parentElement.classList.add('v35-role-tabs-1row');
    }

    // Rút gọn Banner xanh trên điện thoại
    const headings = [...document.querySelectorAll('h1, h2')];
    headings.forEach((h) => {
      if ((h.textContent || '').includes('Khảo thí Thông minh')) {
        h.classList.add('v35-hide-hero-title');
        const banner = h.parentElement;
        if (banner) {
          banner.classList.add('v35-auth-banner');
          const p = banner.querySelector('p');
          if (p && !p.dataset.v35Shortened && (p.textContent || '').includes('Tích hợp trọn bộ')) {
            p.dataset.v35Shortened = '1';
            p.classList.add('v35-hero-short-desc');
            if (window.innerWidth <= 680) {
              p.textContent = 'Tích hợp trọn bộ thi trực tuyến, đảo đề Word & chấm phiếu Camera.';
            }
          }
        }
      }
    });

    // Thu gọn hộp nhắc mật khẩu mặc định
    document.querySelectorAll('.info-banner, [class*="hint"]').forEach((box) => {
      if ((box.textContent || '').includes('Mật khẩu mặc định')) {
        box.classList.add('v35-pwd-hint-compact');
      }
    });
  }

  // ===================================================================
  // 6. TỰ CHIA CỘT ĐÁP ÁN THEO BỀ RỘNG THỰC (4 / 2 / 1) & KHÓA DẤU CÂU
  // ===================================================================
  function protectKatexPunctuation(root) {
    const scope = root || document;
    scope.querySelectorAll('.mcq-opt .katex, .q-content .katex').forEach((kx) => {
      if (kx.parentElement && kx.parentElement.dataset.v35PunctLocked === '1') return;
      const next = kx.nextSibling;
      if (next && next.nodeType === 3) {
        const m = next.nodeValue.match(/^(\s*[.,;:!?]+)/);
        if (m) {
          const wrap = document.createElement('span');
          wrap.dataset.v35PunctLocked = '1';
          wrap.style.whiteSpace = 'nowrap';
          wrap.style.display = 'inline-block';
          kx.parentNode.insertBefore(wrap, kx);
          wrap.appendChild(kx);
          wrap.appendChild(document.createTextNode(m[1].trimStart()));
          next.nodeValue = next.nodeValue.slice(m[1].length);
        }
      }
    });

    // Căn giữa dòng chú thích Hình 1, Hình 2...
    scope.querySelectorAll('.q-stem p, .q-stem div, .q-block p, .q-block div').forEach((el) => {
      if (el.children.length === 0 && /^Hình\s+\d+[.:]?$/i.test((el.textContent || '').trim())) {
        el.classList.add('v35-fig-caption');
      }
    });
  }

  function measureOptionNaturalWidth(optEl) {
    const content = optEl.querySelector('.q-content');
    if (!content) return 0;
    if (content.querySelector('img, table')) return 9999;

    // Tạo bản sao đo 1 dòng duy nhất ngoài khung nhìn
    const probe = document.createElement('div');
    probe.style.cssText = 'position:fixed;left:-9999px;top:-9999px;visibility:hidden;white-space:nowrap;display:inline-flex;align-items:baseline;gap:7px;font:inherit;';
    const cs = window.getComputedStyle(content);
    probe.style.fontFamily = cs.fontFamily;
    probe.style.fontSize = cs.fontSize;
    probe.innerHTML = content.innerHTML;
    document.body.appendChild(probe);
    const w = probe.getBoundingClientRect().width;
    probe.remove();
    return w;
  }

  function reflowMcqGrids(root) {
    const scope = root || document;
    protectKatexPunctuation(scope);

    const grids = scope.querySelectorAll('.mcq-grid');
    grids.forEach((grid) => {
      const gridW = grid.getBoundingClientRect().width;
      if (gridW < 120) return;

      const opts = [...grid.querySelectorAll('.mcq-opt')];
      if (!opts.length) return;

      let maxW = 0;
      for (const o of opts) {
        const w = measureOptionNaturalWidth(o);
        if (w > maxW) maxW = w;
      }

      // Cộng phần nhãn "A." + khoảng đệm padding 2 bên (~56px)
      const needed = maxW + 58;
      const col4W = (gridW - 30) / 4;
      const col2W = (gridW - 10) / 2;

      grid.classList.remove('cols-4', 'cols-2', 'cols-1');
      if (needed <= col4W && gridW >= 540) {
        grid.classList.add('cols-4');
      } else if (needed <= col2W && gridW >= 320) {
        grid.classList.add('cols-2');
      } else {
        grid.classList.add('cols-1');
      }
    });
  }

  // ===================================================================
  // 7. ĐỘNG CƠ IN SẠCH QUA IFRAME CÔ LẬP (KHÔNG DÍNH MÀN HÌNH)
  // ===================================================================
  function printHtmlClean(bodyHtml, docTitle = 'Tài liệu in', extraCss = '') {
    const old = document.getElementById('v35-print-iframe');
    if (old) old.remove();

    const iframe = document.createElement('iframe');
    iframe.id = 'v35-print-iframe';
    iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden;';
    document.body.appendChild(iframe);

    const katexLinks = [...document.querySelectorAll('link[rel="stylesheet"]')]
      .filter((l) => /katex/i.test(l.href || ''))
      .map((l) => `<link rel="stylesheet" href="${l.href}" />`)
      .join('\n');

    const doc = iframe.contentWindow.document;
    doc.open();
    doc.write(`<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <title>${docTitle}</title>
  ${katexLinks}
  <style>
    @page { size: A4 portrait; margin: 14mm 15mm; }
    * { box-sizing: border-box; }
    body {
      font-family: "Times New Roman", Times, serif;
      font-size: 12.5pt;
      line-height: 1.45;
      color: #000;
      background: #fff;
      margin: 0;
      padding: 0;
    }
    img { max-width: 100%; height: auto; }
    table { border-collapse: collapse; width: 100%; }
    .page-break { page-break-after: always; }
    .no-break { page-break-inside: avoid; break-inside: avoid; }
    ${extraCss}
  </style>
</head>
<body>${bodyHtml}</body>
</html>`);
    doc.close();

    const doPrint = () => {
      try {
        if (window.renderMathInElement) {
          window.renderMathInElement(doc.body, {
            delimiters: [
              { left: '$$', right: '$$', display: true },
              { left: '$', right: '$', display: false },
              { left: '\\(', right: '\\)', display: false },
              { left: '\\[', right: '\\]', display: true }
            ],
            throwOnError: false
          });
        }
      } catch (e) {}

      setTimeout(() => {
        try {
          iframe.contentWindow.focus();
          iframe.contentWindow.print();
        } catch (e) {}
        setTimeout(() => { try { iframe.remove(); } catch (e) {} }, 2500);
      }, 320);
    };

    if (doc.readyState === 'complete') doPrint();
    else iframe.onload = doPrint;
  }

  // ===================================================================
  // 8. KHỞI CHẠY & TỰ ĐỒNG BỘ MƯỢT (DEBOUNCE — KHÔNG GÂY TREO MÁY)
  // ===================================================================
  function applyAll() {
    enhanceSidebarToggle();
    enhanceTopbarAndAvatar();
    normalizeFooterOneLine();
    optimizeMobileLogin();
    buildGhostDock();
    reflowMcqGrids(document);
  }

  function scheduleApply() {
    clearTimeout(applyDebounce);
    applyDebounce = setTimeout(applyAll, 120);
  }

  function hookNP() {
    if (window.NP && typeof window.NP.renderMath === 'function' && !window.NP.renderMath.__v35Wrapped) {
      const orig = window.NP.renderMath;
      const wrapped = function (el) {
        const r = orig.apply(this, arguments);
        setTimeout(() => reflowMcqGrids(el || document), 50);
        return r;
      };
      wrapped.__v35Wrapped = true;
      window.NP.renderMath = wrapped;
    }
    if (window.NP) {
      window.NP.printCleanHtml = printHtmlClean;
    }
  }

  function boot() {
    restoreSidebarState();
    hookNP();
    applyAll();

    const obs = new MutationObserver((mutations) => {
      for (const m of mutations) {
        const t = m.target;
        if (t && t.closest && t.closest('#v35-ghost-dock, #v35-avatar-dropdown, #v35-print-iframe, .toast-container')) {
          return;
        }
      }
      hookNP();
      scheduleApply();
    });
    const root = document.getElementById('app') || document.body;
    obs.observe(root, { childList: true, subtree: true });

    let resizeT = null;
    window.addEventListener('resize', () => {
      clearTimeout(resizeT);
      resizeT = setTimeout(() => {
        reflowMcqGrids(document);
        optimizeMobileLogin();
      }, 180);
    });
  }

  window.NP_V35 = {
    __loaded: true,
    version: '3.5',
    applyAll,
    reflowMcqGrids,
    printHtmlClean,
    openCopyrightModal
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
