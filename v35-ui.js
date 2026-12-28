// =====================================================================
// NGỌC PHÚ PHYSICS — v35-ui.js (v4.2 International Edition)
// 1. Dọn sạch thanh 4 nút chủ đề trùng lặp cũ; thay bằng 1 nút Bảng màu
//    mở hộp thẻ UI mini xem trước 4 chủ đề (Ngọc lam / Tím / Lục bảo / Tối)
// 2. Nút Cài đặt App (PWA) gọn trên Topbar & trong Menu Avatar di động
// 3. Nút cứng Quay về nhỏ gọn đặt sát lề phải mọi trang + Nút ảo SVG
//    góc dưới-phải hiện 2 giây khi kéo/lăn chuột ở cả PC & Mobile
// 4. Lịch sử điều hướng thông minh + Động cơ in sạch iframe cô lập
// =====================================================================

(function () {
  if (window.NP_V35 && window.NP_V35.__loaded) return;

  const SVG = {
    palette: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="13.5" cy="6.5" r="1.15" fill="currentColor" stroke="none"/><circle cx="17.5" cy="10.5" r="1.15" fill="currentColor" stroke="none"/><circle cx="8.5" cy="7.5" r="1.15" fill="currentColor" stroke="none"/><circle cx="6.5" cy="12.5" r="1.15" fill="currentColor" stroke="none"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.93 0 1.5-.75 1.5-1.5 0-.39-.15-.74-.39-1.01-.23-.26-.38-.61-.38-.99 0-.83.67-1.5 1.5-1.5H16c3.31 0 6-2.69 6-6 0-4.96-4.49-9-10-9z"/></svg>`,
    check: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`,
    download: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>`,
    sidebar: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2.5"/><line x1="9" y1="4" x2="9" y2="20"/></svg>`,
    back: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 14 4 9l5-5"/><path d="M20 20v-7a4 4 0 0 0-4-4H4"/></svg>`,
    arrowUp: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5"/><path d="m5 12 7-7 7 7"/></svg>`,
    settings: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`,
    logout: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>`
  };

  const THEMES = [
    { id: 'teal', name: 'Ngọc lam', bar: '#07A4B5', bg: '#F4F9FB', accent: '#0E5A6D' },
    { id: 'indigo', name: 'Tím xanh', bar: '#4F46E5', bg: '#F5F6FC', accent: '#312E81' },
    { id: 'emerald', name: 'Lục bảo', bar: '#059669', bg: '#F2FAF7', accent: '#064E3B' },
    { id: 'dark', name: 'Chế độ tối', bar: '#1E293B', bg: '#0F172A', accent: '#22D3EE' }
  ];

  const NAV_HISTORY = [];
  let lastRecordedTab = null;
  let dockHideTimer = null;
  let dockHovering = false;
  let applyDebounce = null;
  let customDockHtml = '';

  function getActiveTheme() {
    try { return document.documentElement.getAttribute('data-theme') || localStorage.getItem('np_theme_v3') || 'teal'; }
    catch (e) { return 'teal'; }
  }

  function syncThemeUi(themeId) {
    const t = themeId || getActiveTheme();
    document.querySelectorAll('.v4-tp-card').forEach((card) => {
      card.classList.toggle('active', card.dataset.tpTheme === t);
    });
  }

  function applyTheme(id) {
    if (window.NP && typeof window.NP.setTheme === 'function') window.NP.setTheme(id);
    else {
      document.documentElement.setAttribute('data-theme', id);
      try { localStorage.setItem('np_theme_v3', id); } catch (e) {}
    }
    syncThemeUi(id);
  }

  function recordCurrentTab() {
    const curTab = window.NP?.state?.teacherTab;
    if (!curTab) return;
    if (lastRecordedTab && lastRecordedTab !== curTab) {
      if (NAV_HISTORY[NAV_HISTORY.length - 1] !== lastRecordedTab) {
        NAV_HISTORY.push(lastRecordedTab);
        if (NAV_HISTORY.length > 20) NAV_HISTORY.shift();
      }
    }
    lastRecordedTab = curTab;
  }

  function findNativeBackButton() {
    return (
      document.getElementById('btn-omr-nav-back') ||
      document.getElementById('btn-back-exam-list') ||
      document.getElementById('btn-lobby-back') ||
      document.getElementById('btn-rev-back')
    );
  }

  function goBackSmart() {
    if (document.querySelector('#modal-root .modal-backdrop') && window.NP?.closeModal) {
      window.NP.closeModal();
      return;
    }
    const nativeBtn = findNativeBackButton();
    if (nativeBtn) { nativeBtn.click(); return; }
    if (window.NP?.state?.session?.role === 'teacher' && typeof window.NP.renderTeacherShell === 'function') {
      const cur = window.NP.state.teacherTab;
      let prev = null;
      while (NAV_HISTORY.length) {
        const cand = NAV_HISTORY.pop();
        if (cand && cand !== cur) { prev = cand; break; }
      }
      if (!prev && cur !== 'students') prev = 'students';
      if (prev) {
        lastRecordedTab = prev;
        window.NP.state.teacherTab = prev;
        window.NP.renderTeacherShell();
        return;
      }
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
    document.querySelectorAll('.main-content').forEach((el) => {
      if (el.scrollTop > 0) el.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  // ===================================================================
  // 1. MỘT NÚT BẢNG MÀU TINH GỌN (MỞ THẺ 4 CHỦ ĐỀ) + CÀI ĐẶT APP PWA
  // ===================================================================
  function ensureThemePopover() {
    let pop = document.getElementById('v4-theme-popover');
    if (pop) return pop;
    pop = document.createElement('div');
    pop.id = 'v4-theme-popover';
    pop.className = 'v4-theme-popover no-print';
    pop.innerHTML = `
      <div class="v4-tp-title">Chọn chủ đề giao diện</div>
      <div class="v4-tp-grid">
        ${THEMES.map((t) => `
          <button type="button" class="v4-tp-card" data-tp-theme="${t.id}">
            <span class="v4-tp-check">${SVG.check}</span>
            <div class="v4-tp-preview" style="background:${t.bg};">
              <div class="v4-tp-prev-top" style="background:${t.bar};"></div>
              <div class="v4-tp-prev-body">
                <span class="v4-tp-prev-pill" style="background:${t.accent};"></span>
                <span class="v4-tp-prev-dot" style="background:${t.bar};"></span>
              </div>
            </div>
            <div class="v4-tp-name">${t.name}</div>
          </button>`).join('')}
      </div>
    `;
    document.body.appendChild(pop);

    pop.querySelectorAll('.v4-tp-card').forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        applyTheme(btn.dataset.tpTheme);
        pop.classList.remove('open');
      };
    });

    document.addEventListener('click', (e) => {
      if (!pop.classList.contains('open')) return;
      if (pop.contains(e.target) || (e.target.closest && e.target.closest('#v4-theme-trigger'))) return;
      pop.classList.remove('open');
    });

    syncThemeUi(getActiveTheme());
    return pop;
  }

  function enhanceTopbarThemesAndAvatar() {
    const topbar = document.querySelector('.topbar, header.topbar');
    if (!topbar) return;

    const sub = topbar.querySelector('.topbar-subtitle');
    if (sub && !sub.dataset.v4Trimmed) {
      const txt = (sub.textContent || '').trim();
      if (txt.includes('•') && /TRƯỜNG\s+/i.test(txt)) {
        sub.textContent = txt.split('•')[0].trim();
        sub.dataset.v4Trimmed = '1';
      }
    }

    const right = topbar.querySelector('.topbar-right');
    if (!right) return;

    // Xóa sạch mọi thanh 4 nút chủ đề cũ nếu còn sót trong cache
    document.querySelectorAll('.theme-switcher-pill, #theme-switcher-pill, .v4-theme-pill, #v4-theme-pill').forEach((el) => el.remove());

    // Nút Cài đặt App (PWA) gọn — chỉ hiển thị khi chưa chạy dạng App độc lập và được trình duyệt hỗ trợ
    const canInstallNow = !!window.__NP_INSTALL_PROMPT__;
    if (!right.querySelector('#v4-pwa-install-btn')) {
      const pwaBtn = document.createElement('button');
      pwaBtn.id = 'v4-pwa-install-btn';
      pwaBtn.type = 'button';
      pwaBtn.className = 'v4-pwa-btn';
      pwaBtn.title = 'Cài đặt ứng dụng';
      pwaBtn.style.display = (canInstallNow && !(window.NP?.isStandalonePwa && window.NP.isStandalonePwa())) ? 'inline-flex' : 'none';
      pwaBtn.innerHTML = `${SVG.download}<span>Cài App</span>`;
      pwaBtn.onclick = () => window.NP?.promptInstallPwa && window.NP.promptInstallPwa();
      const userPill = right.querySelector('.user-pill');
      right.insertBefore(pwaBtn, userPill || right.firstChild);
    }

    // Thay toàn bộ 4 nút cũ bằng đúng 1 nút Bảng màu hiện đại
    if (!right.querySelector('#v4-theme-trigger')) {
      const trig = document.createElement('button');
      trig.id = 'v4-theme-trigger';
      trig.type = 'button';
      trig.className = 'v4-theme-trigger';
      trig.title = 'Đổi chủ đề giao diện';
      trig.setAttribute('aria-label', 'Đổi chủ đề giao diện');
      trig.innerHTML = `${SVG.palette}<span class="v4-cur-swatch"></span>`;
      trig.onclick = (e) => {
        e.stopPropagation();
        const dd = document.getElementById('v35-avatar-dropdown');
        if (dd) dd.classList.remove('open');
        const pop = ensureThemePopover();
        syncThemeUi(getActiveTheme());
        pop.classList.toggle('open');
      };
      const userPill = right.querySelector('.user-pill');
      right.insertBefore(trig, userPill || right.firstChild);
    }

    if (topbar.dataset.v35TopbarReady === '1') return;
    topbar.dataset.v35TopbarReady = '1';

    const userTrigger = right.querySelector('.user-pill');
    let settingsBtn = null, logoutBtn = null;
    [...right.querySelectorAll('button')].forEach((b) => {
      if ((userTrigger && userTrigger.contains(b)) || b.id === 'v4-theme-trigger' || b.id === 'v4-pwa-install-btn') return;
      const t = ((b.textContent || '') + ' ' + (b.title || '') + ' ' + (b.id || '')).toLowerCase();
      if (t.includes('thoát') || t.includes('logout')) {
        logoutBtn = b;
        b.classList.add('v35-hide-mobile');
      } else if (t.includes('tài khoản') || t.includes('profile') || t.includes('đổi mật khẩu') || b.id === 'btn-stu-cpw') {
        settingsBtn = b;
        b.classList.add('v35-hide-mobile');
      }
    });
    if (!userTrigger) return;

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

    userTrigger.addEventListener('click', (e) => {
      if (window.innerWidth > 860) return;
      e.preventDefault();
      e.stopPropagation();
      const pop = document.getElementById('v4-theme-popover');
      if (pop) pop.classList.remove('open');

      const u = window.NP?.state?.session?.user || {};
      const isStu = window.NP?.state?.session?.role === 'student';
      const name = u.full_name || 'Tài khoản';
      const subTxt = isStu
        ? `Lớp ${u.class_code || ''} • ${u.vnedu_code || ''}`
        : `${u.school_name || 'Giáo viên'}${u.subject_specialty ? ' • ' + u.subject_specialty : ''}`;

      dd.innerHTML = `
        <div class="v35-av-head">
          <div class="v35-av-name">${window.NP ? window.NP.esc(name) : name}</div>
          <div class="v35-av-sub">${window.NP ? window.NP.esc(subTxt) : subTxt}</div>
        </div>
        ${!(window.NP?.isStandalonePwa && window.NP.isStandalonePwa()) ? `<button type="button" class="v35-av-item" id="v35-av-pwa">${SVG.download}<span>Cài đặt ứng dụng</span></button>` : ''}
        ${settingsBtn ? `<button type="button" class="v35-av-item" id="v35-av-acc">${SVG.settings}<span>${isStu ? 'Đổi mật khẩu' : 'Tài khoản &amp; Drive'}</span></button>` : ''}
        ${logoutBtn ? `<button type="button" class="v35-av-item danger" id="v35-av-out">${SVG.logout}<span>Đăng xuất</span></button>` : ''}
      `;
      const pwaB = dd.querySelector('#v35-av-pwa');
      if (pwaB) pwaB.onclick = () => { dd.classList.remove('open'); window.NP?.promptInstallPwa && window.NP.promptInstallPwa(); };
      const accBtn = dd.querySelector('#v35-av-acc');
      if (accBtn) accBtn.onclick = () => { dd.classList.remove('open'); settingsBtn.click(); };
      const outBtn = dd.querySelector('#v35-av-out');
      if (outBtn) outBtn.onclick = () => { dd.classList.remove('open'); logoutBtn.click(); };
      dd.classList.toggle('open');
    });
  }

  // ===================================================================
  // 2. SIDEBAR THU GỌN KIỂU GEMINI
  // ===================================================================
  function restoreSidebarState() {
    try {
      const key = window.NP?.CONFIG?.SIDEBAR_PREF_KEY || 'np_sidebar_collapsed_v3';
      if (window.innerWidth > 860 && localStorage.getItem(key) === '1') {
        document.body.classList.add('v35-sb-collapsed');
      }
    } catch (e) {}
  }

  function toggleSidebarSmart() {
    const sb = document.getElementById('teacher-sidebar') || document.querySelector('.sidebar');
    const bd = document.getElementById('sidebar-backdrop');
    if (window.innerWidth <= 860) {
      if (sb) {
        const isOpen = sb.classList.toggle('open');
        if (bd) bd.classList.toggle('show', isOpen);
        if (window.NP?.state) window.NP.state.mobileSidebarOpen = isOpen;
      }
      return;
    }
    const collapsed = document.body.classList.toggle('v35-sb-collapsed');
    if (sb) sb.classList.toggle('collapsed', collapsed);
    if (window.NP?.state) window.NP.state.sidebarCollapsed = collapsed;
    try { localStorage.setItem(window.NP?.CONFIG?.SIDEBAR_PREF_KEY || 'np_sidebar_collapsed_v3', collapsed ? '1' : '0'); } catch (e) {}
    setTimeout(() => { if (window.NP_V35_EXAM?.reflowExamOptions) window.NP_V35_EXAM.reflowExamOptions(document); }, 200);
  }

  function enhanceSidebarToggle() {
    const oldFab = document.getElementById('v35-sb-reopen-fab');
    if (oldFab) oldFab.remove();
    const sb = document.getElementById('teacher-sidebar') || document.querySelector('.sidebar');
    if (!sb || sb.querySelector('.v35-sb-toggle-btn')) return;

    const labels = [...sb.querySelectorAll('.nav-section-label')];
    const firstLbl = labels[0] || null;
    labels.slice(1).forEach((el) => el.classList.add('v35-sb-extra-cap'));

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'v35-sb-toggle-btn';
    btn.title = 'Thu gọn / Đóng thanh bên';
    btn.innerHTML = SVG.sidebar;
    btn.onclick = toggleSidebarSmart;

    if (firstLbl) {
      const capText = firstLbl.textContent.trim();
      firstLbl.classList.add('v35-sb-inline-row');
      firstLbl.innerHTML = `<span class="v35-sb-cap-txt">${capText}</span>`;
      firstLbl.appendChild(btn);
    } else {
      const row = document.createElement('div');
      row.className = 'v35-sb-inline-row';
      row.style.justifyContent = 'flex-end';
      row.appendChild(btn);
      sb.insertBefore(row, sb.firstChild);
    }
  }

  // ===================================================================
  // 3. NÚT CỨNG QUAY VỀ NHỎ GỌN SÁT LỀ PHẢI TRÊN MỌI TRANG
  // ===================================================================
  function enhancePageHeaderBackAndLayouts() {
    const main = document.querySelector('#teacher-main, #student-main, .main-content');
    if (!main) return;

    const oldBottomRow = main.querySelector('.v4-bottom-back-row');
    if (oldBottomRow) oldBottomRow.remove();

    main.querySelectorAll('.stats-grid').forEach((grid) => {
      const cards = grid.querySelectorAll(':scope > .stat-card');
      grid.classList.toggle('v4-stats-3', cards.length === 3);
    });

    main.querySelectorAll('.exam-card-grid').forEach((grid) => {
      const hubCards = grid.querySelectorAll(':scope > button[data-hub-go]');
      if (hubCards.length >= 4) {
        grid.classList.add('v4-hub-grid');
        hubCards.forEach((card) => {
          if (card.dataset.v4HubStyled === '1') return;
          card.dataset.v4HubStyled = '1';
          const divs = card.querySelectorAll(':scope > div');
          if (divs[1]) {
            const inner = divs[1].querySelectorAll(':scope > div');
            if (inner[0]) inner[0].classList.add('v4-hub-title');
            if (inner[1]) inner[1].classList.add('v4-hub-desc');
          }
          const arr = card.querySelector(':scope > span');
          if (arr) arr.classList.add('v4-hub-arrow');
        });
      }
    });

    const nativeTopBack = document.getElementById('btn-omr-nav-back') || document.getElementById('btn-back-exam-list');
    if (nativeTopBack) nativeTopBack.style.display = 'none';

    const hdr = main.querySelector('.page-header');
    if (hdr && !hdr.querySelector('.v4-top-back-btn')) {
      let tr = hdr.querySelector('.toolbar-right');
      if (!tr) {
        tr = document.createElement('div');
        tr.className = 'toolbar-right';
        hdr.appendChild(tr);
      }
      const backBtn = document.createElement('button');
      backBtn.type = 'button';
      backBtn.className = 'v4-top-back-btn';
      backBtn.title = 'Quay về';
      backBtn.innerHTML = `${SVG.back}<span>Quay về</span>`;
      backBtn.onclick = goBackSmart;
      tr.appendChild(backBtn);
    }
  }

  // ===================================================================
  // 4. NÚT QUAY VỀ ẢO SVG GÓC DƯỚI-PHẢI (HIỆN 2S TRÊN CẢ PC & MOBILE)
  // ===================================================================
  function ensureThumbDock() {
    let dock = document.getElementById('v4-thumb-dock');
    if (dock) return dock;

    const oldDock = document.getElementById('v35-ghost-dock');
    if (oldDock) oldDock.remove();

    dock = document.createElement('div');
    dock.id = 'v4-thumb-dock';
    dock.className = 'v4-thumb-dock no-print';
    document.body.appendChild(dock);

    dock.addEventListener('mouseenter', () => { dockHovering = true; clearTimeout(dockHideTimer); });
    dock.addEventListener('mouseleave', () => { dockHovering = false; scheduleHideDock(); });
    dock.addEventListener('touchstart', () => { dockHovering = true; clearTimeout(dockHideTimer); }, { passive: true });
    dock.addEventListener('touchend', () => { dockHovering = false; scheduleHideDock(); }, { passive: true });

    let lastTrig = 0;
    const triggerDock = (e) => {
      const now = Date.now();
      if (now - lastTrig < 90) return;
      lastTrig = now;

      if (document.body.classList.contains('v4-modal-open')) return;
      if (document.body.classList.contains('v35-omr-fullscreen')) return;
      if (document.querySelector('#modal-root .modal-backdrop')) return;
      if (document.querySelector('.login-page')) return;
      if (e && e.target && e.target.closest && e.target.closest('.modal-box, .sidebar')) return;

      renderThumbDockButtons(dock);
      if (dock.children.length > 0) {
        dock.classList.add('is-visible');
        scheduleHideDock();
      }
    };

    document.addEventListener('scroll', triggerDock, { passive: true, capture: true });
    window.addEventListener('wheel', triggerDock, { passive: true });
    window.addEventListener('touchmove', triggerDock, { passive: true });
    window.addEventListener('keydown', (e) => {
      if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp'].includes(e.key)) triggerDock(e);
    }, { passive: true });

    return dock;
  }

  function renderThumbDockButtons(dock) {
    const mainEl = document.querySelector('.main-content');
    const scrolled = window.scrollY > 110 || (mainEl && mainEl.scrollTop > 110);
    dock.innerHTML = '';

    if (scrolled) {
      const topB = document.createElement('button');
      topB.type = 'button';
      topB.className = 'v4-thumb-btn';
      topB.setAttribute('aria-label', 'Lên đầu trang');
      topB.title = 'Lên đầu trang';
      topB.innerHTML = SVG.arrowUp;
      topB.onclick = () => {
        window.scrollTo({ top: 0, behavior: 'smooth' });
        document.querySelectorAll('.main-content').forEach((el) => {
          if (el.scrollTop > 0) el.scrollTo({ top: 0, behavior: 'smooth' });
        });
        scheduleHideDock();
      };
      dock.appendChild(topB);
    }

    const backB = document.createElement('button');
    backB.type = 'button';
    backB.className = 'v4-thumb-btn is-back';
    backB.setAttribute('aria-label', 'Quay về');
    backB.title = 'Quay về';
    backB.innerHTML = SVG.back;
    backB.onclick = () => {
      dock.classList.remove('is-visible');
      goBackSmart();
    };
    dock.appendChild(backB);
  }

  function scheduleHideDock() {
    clearTimeout(dockHideTimer);
    dockHideTimer = setTimeout(() => {
      if (dockHovering) return;
      const dock = document.getElementById('v4-thumb-dock');
      if (dock) dock.classList.remove('is-visible');
    }, 2000);
  }

  // ===================================================================
  // 5. ĐĂNG NHẬP MOBILE & ĐỘNG CƠ IN SẠCH QUA IFRAME CÔ LẬP
  // ===================================================================
  function optimizeMobileLogin() {
    const btns = [...document.querySelectorAll('#app button')];
    const stuBtn = btns.find((b) => (b.textContent || '').trim().includes('Học sinh'));
    const tchBtn = btns.find((b) => (b.textContent || '').trim().includes('Giáo viên'));
    const regBtn = btns.find((b) => (b.textContent || '').trim().includes('Đăng ký GV'));
    if (stuBtn && tchBtn && regBtn && stuBtn.parentElement === tchBtn.parentElement) {
      stuBtn.parentElement.classList.add('v35-role-tabs-1row');
    }

    document.querySelectorAll('#app h1, #app h2').forEach((h) => {
      if ((h.textContent || '').includes('Khảo thí Thông minh')) {
        h.classList.add('v35-hide-hero-title');
        const banner = h.parentElement;
        if (banner) {
          banner.classList.add('v35-auth-banner');
          const p = banner.querySelector('p');
          if (p && (p.textContent || '').includes('Tích hợp trọn bộ')) {
            p.classList.add('v35-hero-short-desc');
            if (window.innerWidth <= 680 && !p.dataset.v35Short) {
              p.dataset.v35Short = '1';
              p.textContent = 'Thi trực tuyến, đảo đề Word & chấm phiếu Camera.';
            }
          }
        }
      }
    });
  }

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
    body { font-family: "Times New Roman", Times, serif; font-size: 12.5pt; line-height: 1.45; color: #000; background: #fff; margin: 0; padding: 0; }
    img { max-width: 100%; height: auto; }
    table { border-collapse: collapse; width: 100%; }
    ${extraCss}
  </style>
</head>
<body>${bodyHtml}</body>
</html>`);
    doc.close();

    const cleanup = () => { try { iframe.remove(); } catch (e) {} };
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
          iframe.contentWindow.addEventListener('afterprint', cleanup, { once: true });
          iframe.contentWindow.focus();
          iframe.contentWindow.print();
        } catch (e) {}
        setTimeout(cleanup, 15000);
      }, 320);
    };

    if (doc.readyState === 'complete') doPrint();
    else iframe.onload = doPrint;
  }

  function applyAll() {
    recordCurrentTab();
    enhanceSidebarToggle();
    enhanceTopbarThemesAndAvatar();
    enhancePageHeaderBackAndLayouts();
    optimizeMobileLogin();
    ensureThumbDock();
  }

  function scheduleApply() {
    clearTimeout(applyDebounce);
    applyDebounce = setTimeout(applyAll, 80);
  }

  function boot() {
    applyTheme(getActiveTheme());
    restoreSidebarState();
    if (window.NP && typeof window.NP.renderGlobalCopyrightFooter === 'function') {
      window.NP.renderGlobalCopyrightFooter();
    }
    if (window.NP) {
      window.NP.printCleanHtml = printHtmlClean;
      window.NP.goBackSmart = goBackSmart;
    }
    applyAll();

    const obs = new MutationObserver((mutations) => {
      for (const m of mutations) {
        const t = m.target;
        if (t && t.closest && t.closest('#v4-thumb-dock, #v35-avatar-dropdown, #v4-theme-popover, #v35-print-iframe, #global-copyright-footer, .toast-container')) {
          return;
        }
      }
      scheduleApply();
    });
    obs.observe(document.getElementById('app') || document.body, { childList: true, subtree: true });

    let resizeT = null;
    window.addEventListener('resize', () => {
      clearTimeout(resizeT);
      resizeT = setTimeout(optimizeMobileLogin, 160);
    });
  }

  window.NP_V35 = {
    __loaded: true,
    version: '4.2',
    applyAll,
    syncThemeUi,
    goBackSmart,
    printHtmlClean,
    syncCustomDockHtml(html) { customDockHtml = html || ''; }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
