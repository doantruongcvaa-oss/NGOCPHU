// =====================================================================
// THẦY PHÚ VẬT LÝ — v3.3: theme-switcher.js
// Bộ chuyển 4 Giao diện Học thuật Quốc tế (Mặc định: Phòng Lab Vật Lý)
// - Biểu tượng Vector SVG hình tròn pha trộn các khối màu đồng tâm
// - Tự động gắn vào mọi màn hình (Đăng nhập, Giáo viên, Học sinh, Phòng thi)
// - Nâng cấp Đồng hồ ảo chống áp lực (chạm ẩn/hiện số giây khi > 5 phút)
// =====================================================================

(function () {
  const NP = window.NP = window.NP || {};
  const THEME_KEY = 'np_theme_v33';
  const DEFAULT_THEME = 'lab'; // Ưu tiên mặc định: Phòng Lab Vật Lý (Tactile STEM)

  const THEMES = [
    {
      id: 'lab',
      name: 'Phòng Lab Vật Lý',
      desc: 'Năng động, lưới đồ thị mờ & nút bấm xúc giác (Mặc định)',
      colors: ['#4F46E5', '#06B6D4', '#F97316', '#312E81']
    },
    {
      id: 'teal',
      name: 'Ngọc Lam Thương Hiệu',
      desc: 'Thanh lịch, dịu nhẹ chuẩn thương hiệu Thầy Phú',
      colors: ['#07A4B5', '#7DD3FC', '#FED8A7', '#18223A']
    },
    {
      id: 'ivory',
      name: 'Học Viện Giấy Ngà',
      desc: 'Chuẩn Digital SAT — chống chói ánh sáng xanh',
      colors: ['#2563EB', '#15803D', '#D97706', '#EFE7D6']
    },
    {
      id: 'dark',
      name: 'Chiều Sâu Đêm (Dark)',
      desc: 'Dịu mắt buổi tối, đồ thị bọc khung sáng sắc nét',
      colors: ['#0F172A', '#2DD4BF', '#6366F1', '#FBBF24']
    }
  ];

  // Sinh biểu tượng Vector SVG hình tròn pha trộn các khối màu đồng tâm
  function buildColorWheelSvg(theme, uid) {
    const [c1, c2, c3, c4] = theme.colors;
    const p = `tw_${theme.id}_${uid}`;
    return `
      <svg viewBox="0 0 40 40" class="theme-orb-svg" aria-hidden="true">
        <defs>
          <clipPath id="${p}_clip"><circle cx="20" cy="20" r="18"/></clipPath>
          <linearGradient id="${p}_g1" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="${c1}"/>
            <stop offset="100%" stop-color="${c2}"/>
          </linearGradient>
          <linearGradient id="${p}_g2" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="${c2}"/>
            <stop offset="100%" stop-color="${c3}"/>
          </linearGradient>
          <linearGradient id="${p}_g3" x1="100%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="${c3}"/>
            <stop offset="100%" stop-color="${c4}"/>
          </linearGradient>
          <linearGradient id="${p}_g4" x1="100%" y1="100%" x2="0%" y2="0%">
            <stop offset="0%" stop-color="${c4}"/>
            <stop offset="100%" stop-color="${c1}"/>
          </linearGradient>
          <radialGradient id="${p}_blend" cx="50%" cy="50%" r="54%">
            <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.42"/>
            <stop offset="42%" stop-color="${c2}" stop-opacity="0.18"/>
            <stop offset="100%" stop-color="#000000" stop-opacity="0.14"/>
          </radialGradient>
          <radialGradient id="${p}_gloss" cx="32%" cy="26%" r="55%">
            <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.55"/>
            <stop offset="45%" stop-color="#FFFFFF" stop-opacity="0.06"/>
            <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0"/>
          </radialGradient>
        </defs>
        <g clip-path="url(#${p}_clip)">
          <path d="M20,20 L20,0 A20,20 0 0,1 40,20 Z" fill="url(#${p}_g1)"/>
          <path d="M20,20 L40,20 A20,20 0 0,1 20,40 Z" fill="url(#${p}_g2)"/>
          <path d="M20,20 L20,40 A20,20 0 0,1 0,20 Z" fill="url(#${p}_g3)"/>
          <path d="M20,20 L0,20 A20,20 0 0,1 20,0 Z" fill="url(#${p}_g4)"/>
          <circle cx="20" cy="20" r="18" fill="url(#${p}_blend)"/>
          <circle cx="20" cy="20" r="18" fill="url(#${p}_gloss)"/>
        </g>
        <circle cx="20" cy="20" r="18" fill="none" stroke="#FFFFFF" stroke-width="2.4"/>
      </svg>`;
  }

  function getSavedTheme() {
    try {
      const v = localStorage.getItem(THEME_KEY);
      if (THEMES.some((t) => t.id === v)) return v;
    } catch (e) {}
    return DEFAULT_THEME;
  }

  function applyTheme(themeId, silent = true) {
    const t = THEMES.find((x) => x.id === themeId) || THEMES[0];
    document.documentElement.setAttribute('data-theme', t.id);
    try { localStorage.setItem(THEME_KEY, t.id); } catch (e) {}
    document.querySelectorAll('.theme-orb-btn').forEach((btn) => {
      const isAct = btn.dataset.themeId === t.id;
      btn.classList.toggle('active', isAct);
      btn.setAttribute('aria-pressed', isAct ? 'true' : 'false');
    });
    if (!silent && typeof NP.toast === 'function') {
      NP.toast(`Đã chuyển sang giao diện: ${t.name}`, 'info');
    }
  }

  let mountSeq = 0;
  function createThemePillElement(extraClass = '') {
    mountSeq++;
    const cur = getSavedTheme();
    const wrap = document.createElement('div');
    wrap.className = `theme-switcher-pill no-print ${extraClass}`.trim();
    wrap.setAttribute('role', 'group');
    wrap.setAttribute('aria-label', 'Chọn giao diện hiển thị');

    wrap.innerHTML = THEMES.map((t) => `
      <button type="button"
        class="theme-orb-btn ${t.id === cur ? 'active' : ''}"
        data-theme-id="${t.id}"
        title="${t.name} — ${t.desc}"
        aria-label="Giao diện ${t.name}"
        aria-pressed="${t.id === cur ? 'true' : 'false'}">
        ${buildColorWheelSvg(t, mountSeq)}
      </button>
    `).join('');

    wrap.querySelectorAll('.theme-orb-btn').forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        applyTheme(btn.dataset.themeId, false);
      };
    });
    return wrap;
  }

  function mountThemeSwitchers() {
    const topRight = document.querySelector('#app .topbar .topbar-right');
    if (topRight && !topRight.querySelector('.theme-switcher-pill')) {
      topRight.insertBefore(createThemePillElement('in-topbar'), topRight.firstChild);
    }
    const loginPage = document.querySelector('#app .login-page');
    if (loginPage && !loginPage.querySelector('.theme-switcher-pill')) {
      loginPage.appendChild(createThemePillElement('on-login'));
    }
    enhanceAntiAnxietyTimer();
  }

  function enhanceAntiAnxietyTimer() {
    const pill = document.getElementById('floating-exam-timer');
    if (!pill || pill.dataset.zenEnhanced === '1') return;
    pill.dataset.zenEnhanced = '1';

    const eyeBtn = document.createElement('span');
    eyeBtn.className = 'ft-zen-toggle';
    eyeBtn.title = 'Chạm để ẩn/hiện số giây đồng hồ (tự hiện lại ở 5 phút cuối)';
    eyeBtn.innerHTML = (NP.icon ? NP.icon('eyeOff', 'ico-sm') : '●');

    let hiddenByUser = false;
    const syncState = () => {
      const digitsEl = document.getElementById('ft-digits');
      if (!digitsEl) return;
      const isUrgent = pill.classList.contains('warn') || pill.classList.contains('urgent');
      if (isUrgent && hiddenByUser) {
        hiddenByUser = false;
        pill.classList.remove('timer-masked');
      }
      pill.classList.toggle('timer-masked', hiddenByUser);
      eyeBtn.innerHTML = NP.icon ? NP.icon(hiddenByUser ? 'eye' : 'eyeOff', 'ico-sm') : '●';
    };

    eyeBtn.onclick = (e) => {
      e.stopPropagation();
      if (pill.classList.contains('warn') || pill.classList.contains('urgent')) {
        if (NP.toast) NP.toast('Còn dưới 5 phút cuối — đồng hồ luôn hiển thị để em kịp nộp bài!', 'warn');
        return;
      }
      hiddenByUser = !hiddenByUser;
      syncState();
    };

    pill.appendChild(eyeBtn);
    const timerObs = new MutationObserver(syncState);
    timerObs.observe(pill, { attributes: true, attributeFilter: ['class'] });
  }

  applyTheme(getSavedTheme(), true);

  function startObserver() {
    mountThemeSwitchers();
    const appEl = document.getElementById('app');
    if (appEl) {
      const obs = new MutationObserver(() => mountThemeSwitchers());
      obs.observe(appEl, { childList: true, subtree: true });
    }
    const bodyObs = new MutationObserver(() => enhanceAntiAnxietyTimer());
    bodyObs.observe(document.body, { childList: true });
  }

  if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', startObserver);
  } else {
    startObserver();
  }

  NP.Theme = {
    THEMES,
    get: getSavedTheme,
    set: applyTheme,
    mount: mountThemeSwitchers
  };
})();
