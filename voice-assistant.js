// =====================================================================
// NGỌC PHÚ PHYSICS — v4.1: voice-assistant.js (BƯỚC 6.3B — Tệp mới)
// Trợ lý Giọng nói AI Tiếng Việt tích hợp toàn hệ thống:
// 1. Tự gắn nút Micro Vector SVG hiện đại ở cuối mọi ô nhập (text, search,
//    number, textarea) — đọc tự nhiên tiếng Việt, tự đổi chữ số & thập phân
// 2. Nút "Nói nhanh" thông minh trên biểu mẫu Tạo/Cấu hình kỳ chấm & Đáp án:
//    VD: "phần 1 18 câu không phẩy hai lăm phần 2 6 câu mười hai lăm năm mươi
//    một trăm phần 3 6 câu không phẩy hai lăm" -> tự tách & điền đủ mọi ô!
// 3. Dự phòng hộp thoại gõ/dán lệnh nếu trình duyệt chưa hỗ trợ Web Speech
// =====================================================================

(function () {
  if (window.NP_VOICE && window.NP_VOICE.__loaded) return;

  const MIC_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="2.5" width="6" height="11" rx="3"/><path d="M5 10.5a7 7 0 0 0 14 0"/><line x1="12" y1="17.5" x2="12" y2="21.5"/><line x1="8.5" y1="21.5" x2="15.5" y2="21.5"/></svg>`;
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition || null;

  let activeRec = null;
  let activeBtn = null;

  function stopListening() {
    if (activeRec) { try { activeRec.abort(); } catch (e) {} activeRec = null; }
    if (activeBtn) { activeBtn.classList.remove('listening'); activeBtn = null; }
  }

  // ===================================================================
  // 1. BỘ CHUYỂN NGÔN NGỮ SỐ TIẾNG VIỆT SANG SỐ HỌC CHUẨN
  //    VD: "không phẩy hai lăm" -> "0.25", "mười hai lăm" -> "10 25"
  // ===================================================================
  function normalizeViNumbers(rawText) {
    let s = String(rawText || '').toLowerCase().trim();
    if (!s) return '';

    s = s.replace(/\bphần\s+(i{1,3}|iv|một|nhất|1)\b/gi, (_, p) => {
      const k = p.toLowerCase();
      if (k === 'ii') return ' phần 2 ';
      if (k === 'iii') return ' phần 3 ';
      if (k === 'iv') return ' phần 4 ';
      return ' phần 1 ';
    });
    s = s.replace(/\bphần\s+(hai|nhì|2)\b/gi, ' phần 2 ');
    s = s.replace(/\bphần\s+(ba|3)\b/gi, ' phần 3 ');
    s = s.replace(/\bphần\s+(bốn|tư|4)\b/gi, ' phần 4 ');

    const phrases = [
      [/\bkhông\s*(phẩy|chấm)\s*hai\s*(lăm|năm|mươi\s*lăm|mươi\s*năm)\b/g, '0.25'],
      [/\bkhông\s*(phẩy|chấm)\s*bảy\s*(lăm|năm|mươi\s*lăm)\b/g, '0.75'],
      [/\bkhông\s*(phẩy|chấm)\s*một\s*không\b/g, '0.1'],
      [/\bkhông\s*(phẩy|chấm)\s*năm\s*mươi\b/g, '0.5'],
      [/\bkhông\s*(phẩy|chấm)\s*một\b/g, '0.1'],
      [/\bkhông\s*(phẩy|chấm)\s*hai\b/g, '0.2'],
      [/\bkhông\s*(phẩy|chấm)\s*ba\b/g, '0.3'],
      [/\bkhông\s*(phẩy|chấm)\s*bốn\b/g, '0.4'],
      [/\bkhông\s*(phẩy|chấm)\s*năm\b/g, '0.5'],
      [/\bkhông\s*(phẩy|chấm)\s*sáu\b/g, '0.6'],
      [/\bkhông\s*(phẩy|chấm)\s*bảy\b/g, '0.7'],
      [/\bkhông\s*(phẩy|chấm)\s*tám\b/g, '0.8'],
      [/\bkhông\s*(phẩy|chấm)\s*chín\b/g, '0.9'],
      [/\bmột\s*(phẩy|chấm)\s*năm\b/g, '1.5'],
      [/\bhai\s*(phẩy|chấm)\s*năm\b/g, '2.5'],
      [/\bmột\s*trăm\b/g, '100'],
      [/\bnăm\s*mươi\b/g, '50'],
      [/\bbảy\s*mươi\s*(lăm|năm)\b/g, '75'],
      [/\bbảy\s*(lăm|năm)\b/g, '75'],
      [/\bhai\s*mươi\s*(lăm|năm)\b/g, '25'],
      [/\bhai\s*(lăm|năm)\b/g, '25'],
      [/\bbốn\s*mươi\b/g, '40'],
      [/\bba\s*mươi\b/g, '30'],
      [/\bhai\s*mươi\b/g, '20'],
      [/\bmười\s*chín\b/g, '19'],
      [/\bmười\s*tám\b/g, '18'],
      [/\bmười\s*bảy\b/g, '17'],
      [/\bmười\s*sáu\b/g, '16'],
      [/\bmười\s*(lăm|năm)\b/g, '15'],
      [/\bmười\s*bốn\b/g, '14'],
      [/\bmười\s*ba\b/g, '13'],
      [/\bmười\s*hai\b/g, '12'],
      [/\bmười\s*một\b/g, '11'],
      [/\bmười\b/g, '10'],
      [/\bchín\b/g, '9'], [/\btám\b/g, '8'], [/\bbảy\b/g, '7'], [/\bsáu\b/g, '6'],
      [/\bnăm\b/g, '5'], [/\bbốn\b/g, '4'], [/\bba\b/g, '3'], [/\bhai\b/g, '2'], [/\bmột\b/g, '1'], [/\bkhông\b/g, '0']
    ];
    for (const [re, rep] of phrases) s = s.replace(re, rep);

    // Chuyển "0 phẩy 25" hoặc "0,25" liền nhau sang số thập phân, giữ nguyên "10, 25, 50, 100" là 4 số riêng
    s = s.replace(/(\d+)\s*(?:phẩy|chấm)\s*(\d+)/g, '$1.$2');
    s = s.replace(/(\d+),(\d+)/g, '$1.$2');
    return s.replace(/\s+/g, ' ').trim();
  }

  function extractNumbers(str) {
    return (String(str || '').match(/\d+(?:\.\d+)?/g) || []).map(Number).filter((n) => !isNaN(n));
  }

  function setInputValue(el, val) {
    if (!el) return;
    el.value = String(val);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  // ===================================================================
  // 2. PHÂN TÍCH NGỮ CẢNH THÔNG MINH CHO BIỂU MẪU TẠO / CẤU HÌNH KỲ CHẤM
  // ===================================================================
  function applyVoiceToOmrSessionForm(transcript, pref) {
    const norm = normalizeViNumbers(transcript);
    const applied = [];

    const subSel = document.getElementById(`${pref}-sub`);
    if (subSel) {
      const subDict = [
        [/vật\s*l[íý]/i, 'Vật lí'], [/toán/i, 'Toán học'], [/hóa/i, 'Hóa học'],
        [/sinh\s*học|môn\s*sinh/i, 'Sinh học'], [/tiếng\s*anh|môn\s*anh/i, 'Tiếng Anh'],
        [/lịch\s*sử|môn\s*sử/i, 'Lịch sử'], [/địa\s*l[íý]|môn\s*địa/i, 'Địa lí'],
        [/kinh\s*tế|pháp\s*luật|gdkt/i, 'GDKT & PL'], [/tin\s*học|môn\s*tin/i, 'Tin học'],
        [/công\s*nghiệp/i, 'Công nghệ (Công nghiệp)'], [/nông\s*nghiệp/i, 'Công nghệ (Nông nghiệp)'],
        [/quốc\s*phòng|qp/i, 'Giáo dục QP & AN'], [/ngữ\s*văn|môn\s*văn/i, 'Ngữ văn']
      ];
      for (const [re, name] of subDict) {
        if (re.test(transcript)) { setInputValue(subSel, name); applied.push(`Môn ${name}`); break; }
      }
    }

    const grSel = document.getElementById(`${pref}-grade`);
    const gm = norm.match(/(?:khối|lớp)\s*(10|11|12)\b/);
    if (grSel && gm) { setInputValue(grSel, gm[1]); applied.push(`Khối ${gm[1]}`); }

    const titleInp = document.getElementById(`${pref}-title`);
    const tm = transcript.match(/(?:tên\s*(?:kỳ\s*chấm|bài|đề)|kỳ\s*(?:thi|chấm))\s+([^,.;]+?)(?=\s+(?:môn|khối|phần|mã\s*đề)|$)/i);
    if (titleInp && tm && tm[1].trim().length >= 3) {
      setInputValue(titleInp, tm[1].trim());
      applied.push(`Tên: "${tm[1].trim()}"`);
    }

    const idSel = document.getElementById(`${pref}-idmode`);
    if (idSel) {
      if (/số\s*báo\s*danh|sbd/i.test(transcript) && !/vnedu/i.test(transcript)) { setInputValue(idSel, 'sbd'); applied.push('Đọc SBD 8 số'); }
      else if (/vnedu|mã\s*học\s*sinh/i.test(transcript) && !/sbd/i.test(transcript)) { setInputValue(idSel, 'vnedu'); applied.push('Đọc vnEdu'); }
    }

    const codesInp = document.getElementById(`${pref}-codes`);
    if (codesInp && /mã\s*đề/i.test(norm)) {
      const cmRange = norm.match(/mã\s*đề\s*(\d{3,4})\s*(?:đến|tới|-)\s*(\d{3,4})/);
      if (cmRange) {
        const a = parseInt(cmRange[1], 10), b = parseInt(cmRange[2], 10), pad = cmRange[1].length;
        if (b >= a && b - a <= 12) {
          const arr = [];
          for (let k = a; k <= b; k++) arr.push(String(k).padStart(pad, '0'));
          setInputValue(codesInp, arr.join(', '));
          applied.push(`Mã đề ${arr[0]}–${arr[arr.length - 1]}`);
        }
      } else {
        const seg = norm.slice(norm.search(/mã\s*đề/));
        const list = (seg.match(/\b\d{3,4}\b/g) || []).slice(0, 12);
        if (list.length) { setInputValue(codesInp, list.join(', ')); applied.push(`${list.length} mã đề`); }
      }
    }

    const secRegex = /phần\s*([123])/g;
    const marks = [];
    let m;
    while ((m = secRegex.exec(norm)) !== null) {
      marks.push({ sec: Number(m[1]), start: m.index + m[0].length, fullStart: m.index });
    }

    marks.forEach((mk, idx) => {
      const end = (idx + 1 < marks.length) ? marks[idx + 1].fullStart : norm.length;
      const chunk = norm.slice(mk.start, end);
      const nums = extractNumbers(chunk);

      if (mk.sec === 1 && nums.length >= 1) {
        const count = Math.min(40, Math.max(0, Math.round(nums[0])));
        setInputValue(document.getElementById(`${pref}-p1c`), count);
        let ptsTxt = '';
        if (nums.length >= 2) {
          const pts = nums[1] > 10 ? (nums[1] / 100) : nums[1];
          setInputValue(document.getElementById(`${pref}-p1p`), pts);
          ptsTxt = ` (${pts}đ/câu)`;
        }
        applied.push(`P.I: ${count} câu${ptsTxt}`);
      } else if (mk.sec === 2) {
        let restNums = nums;
        if (nums.length >= 1) {
          const count = Math.min(8, Math.max(0, Math.round(nums[0])));
          setInputValue(document.getElementById(`${pref}-p2c`), count);
          restNums = nums.slice(1);
          applied.push(`P.II: ${count} câu`);
        }
        if (/chia\s*đều/i.test(chunk)) {
          [0.25, 0.5, 0.75, 1.0].forEach((v, i) => setInputValue(document.getElementById(`${pref}-tf${i + 1}`), v));
          applied.push('P.II chia đều');
        } else if (restNums.length >= 4) {
          let s4 = restNums.slice(0, 4);
          if (Math.max(...s4) > 5) s4 = s4.map((x) => Math.round((x / 100) * 100) / 100);
          s4.forEach((v, i) => setInputValue(document.getElementById(`${pref}-tf${i + 1}`), v));
          applied.push(`Thang Đ/S: ${s4.join('/')}`);
        }
      } else if (mk.sec === 3 && nums.length >= 1) {
        const count = Math.min(6, Math.max(0, Math.round(nums[0])));
        setInputValue(document.getElementById(`${pref}-p3c`), count);
        let ptsTxt = '';
        if (nums.length >= 2) {
          const pts = nums[1] > 10 ? (nums[1] / 100) : nums[1];
          setInputValue(document.getElementById(`${pref}-p3p`), pts);
          ptsTxt = ` (${pts}đ/câu)`;
        }
        applied.push(`P.III: ${count} câu${ptsTxt}`);
      }
    });

    const presetSel = document.getElementById(`${pref}-preset`);
    if (presetSel && applied.length && [...presetSel.options].some((o) => o.value === 'custom')) {
      presetSel.value = 'custom';
    }
    return applied;
  }

  function applyVoiceToQuickKeys(transcript) {
    const norm = normalizeViNumbers(transcript);
    const applied = [];
    const secRegex = /phần\s*([123])/g;
    const marks = [];
    let m;
    while ((m = secRegex.exec(norm)) !== null) marks.push({ sec: Number(m[1]), start: m.index + m[0].length, fullStart: m.index });

    const parseSection = (sec, chunk) => {
      if (sec === 1) {
        const cleaned = chunk.toUpperCase().replace(/\b(CÂU|ĐÁP ÁN)\b/g, ' ')
          .replace(/\bA\b/g, 'A').replace(/\bBÊ|B\b/g, 'B').replace(/\bXÊ|C\b/g, 'C').replace(/\bDÊ|ĐÊ|D\b/g, 'D');
        const letters = cleaned.replace(/[^A-D]/g, '');
        if (letters) { setInputValue(document.getElementById('omr-qk-1'), letters); applied.push(`P.I: ${letters.length} đáp án`); }
      } else if (sec === 2) {
        const tok = chunk.replace(/đúng/g, 'Đ').replace(/sai/g, 'S').toUpperCase().replace(/[^ĐS]/g, '');
        if (tok.length >= 4) {
          const groups = [];
          for (let i = 0; i + 4 <= tok.length; i += 4) groups.push(`${groups.length + 1}:${tok.slice(i, i + 4)}`);
          setInputValue(document.getElementById('omr-qk-2'), groups.join(' '));
          applied.push(`P.II: ${groups.length} câu`);
        }
      } else if (sec === 3) {
        const nums = extractNumbers(chunk.replace(/âm\s+/g, '-')).map((n) => String(n).replace('.', ','));
        if (nums.length) { setInputValue(document.getElementById('omr-qk-3'), nums.join(' | ')); applied.push(`P.III: ${nums.length} số`); }
      }
    };

    if (marks.length) {
      marks.forEach((mk, i) => parseSection(mk.sec, norm.slice(mk.start, i + 1 < marks.length ? marks[i + 1].fullStart : norm.length)));
    } else {
      parseSection(1, norm);
    }
    return applied;
  }

  // ===================================================================
  // 3. KHỞI CHẠY MICRO THU ÂM TIẾNG VIỆT (WEB SPEECH API + FALLBACK)
  // ===================================================================
  function startDictation(btnEl, onTranscript, fallbackHint = '') {
    if (activeBtn === btnEl) { stopListening(); return; }
    stopListening();

    if (!SpeechRec) {
      const typed = prompt(fallbackHint || 'Trình duyệt chưa hỗ trợ thu âm trực tiếp. Nhập câu lệnh (VD: Phần 1 18 câu 0,25 phần 2 4 câu 10 25 50 100 phần 3 6 câu 0,25):', '');
      if (typed && typed.trim()) onTranscript(typed.trim());
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = 'vi-VN';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.continuous = false;

      activeRec = rec;
      activeBtn = btnEl;
      btnEl.classList.add('listening');
      if (window.NP?.toast) window.NP.toast('Đang lắng nghe tiếng Việt... Mời thầy nói!', 'info');

      rec.onresult = (ev) => {
        const text = ev.results?.[0]?.[0]?.transcript || '';
        stopListening();
        if (text.trim()) onTranscript(text.trim());
      };
      rec.onerror = (ev) => {
        stopListening();
        if (ev.error === 'not-allowed') window.NP?.toast?.('Vui lòng cấp quyền Micro cho trình duyệt.', 'error');
        else if (ev.error !== 'aborted' && ev.error !== 'no-speech') window.NP?.toast?.('Không nghe rõ, mời thầy bấm nói lại.', 'warn');
      };
      rec.onend = () => stopListening();
      rec.start();
    } catch (err) {
      stopListening();
      window.NP?.toast?.('Không khởi động được Micro: ' + err.message, 'error');
    }
  }

  // ===================================================================
  // 4. TỰ ĐỘNG GẮN NÚT MICRO SVG VÀO MỌI Ô NHẬP & THANH NÓI NHANH
  // ===================================================================
  function shouldAttachMic(el) {
    if (!el || el.dataset.v4VoiceDone === '1' || el.disabled || el.readOnly) return false;
    if (el.closest('.login-page')) return false;
    if (el.closest('.exam-room-grid, #exam-room-paper')) return false;
    if (el.closest('.input-with-icon') && el.closest('.input-with-icon').querySelector('.input-eye-btn')) return false;

    if (el.tagName === 'TEXTAREA') return true;
    if (el.tagName === 'INPUT') {
      const tp = (el.type || 'text').toLowerCase();
      if (!['text', 'search', 'number', 'tel', 'email'].includes(tp)) return false;
      if (el.classList.contains('short-answer-input')) return false;
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.width < 92) return false;
      return true;
    }
    return false;
  }

  function enhanceInputsWithVoice(root = document) {
    const scope = root || document;
    scope.querySelectorAll('input.form-control, textarea.form-control').forEach((inp) => {
      if (!shouldAttachMic(inp)) return;
      inp.dataset.v4VoiceDone = '1';

      let wrap = inp.parentElement;
      if (!wrap || (!wrap.classList.contains('v4-voice-wrap') && !wrap.classList.contains('input-with-icon'))) {
        wrap = document.createElement('div');
        wrap.className = 'v4-voice-wrap' + (inp.tagName === 'TEXTAREA' ? ' is-textarea' : '');
        inp.parentNode.insertBefore(wrap, inp);
        wrap.appendChild(inp);
      } else {
        wrap.classList.add('v4-voice-wrap');
        if (inp.tagName === 'TEXTAREA') wrap.classList.add('is-textarea');
      }

      if (wrap.querySelector('.v4-voice-btn')) return;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'v4-voice-btn';
      btn.title = 'Nhập bằng giọng nói';
      btn.setAttribute('aria-label', 'Nhập bằng giọng nói');
      btn.innerHTML = MIC_SVG;
      btn.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        startDictation(btn, (spoken) => {
          if (inp.type === 'number') {
            const nums = extractNumbers(normalizeViNumbers(spoken));
            if (nums.length) setInputValue(inp, nums[0]);
            else window.NP?.toast?.(`Chưa nhận ra chữ số trong: "${spoken}"`, 'warn');
          } else {
            const cur = inp.value.trim();
            setInputValue(inp, cur && inp.tagName === 'TEXTAREA' ? `${cur} ${spoken}` : spoken);
          }
          inp.focus();
        });
      };
      wrap.appendChild(btn);
    });

    ['ns', 'oc'].forEach((pref) => {
      const p1c = document.getElementById(`${pref}-p1c`);
      if (!p1c) return;
      const hierWrap = p1c.closest('.omr-hier-wrap');
      if (!hierWrap || hierWrap.previousElementSibling?.classList.contains('v4-smart-voice-bar')) return;

      const bar = document.createElement('div');
      bar.className = 'v4-smart-voice-bar';
      bar.innerHTML = `
        <div style="font-size:11.8px; color:var(--text-sub); line-height:1.35; min-width:0;">
          <strong style="color:var(--primary-deep);">Nói nhanh tự điền cấu trúc:</strong>
          <span>VD: "Phần 1 18 câu 0,25, phần 2 4 câu 10 25 50 100, phần 3 6 câu 0,25"</span>
        </div>
        <button type="button" class="v4-smart-voice-btn" id="${pref}-btn-smart-voice">${MIC_SVG}<span>Nói nhanh</span></button>
      `;
      hierWrap.parentNode.insertBefore(bar, hierWrap);

      const sBtn = bar.querySelector(`#${pref}-btn-smart-voice`);
      sBtn.onclick = () => {
        startDictation(sBtn, (spoken) => {
          const applied = applyVoiceToOmrSessionForm(spoken, pref);
          if (applied.length) {
            window.NP?.toast?.(`Đã điền: ${applied.join(' • ')}`, 'success');
          } else {
            window.NP?.toast?.(`Nghe được: "${spoken}". Hãy đọc kèm từ "Phần 1... Phần 2... Phần 3..."`, 'warn');
          }
        }, 'Nhập câu lệnh (VD: Phần 1 18 câu 0,25 phần 2 4 câu 10 25 50 100 phần 3 6 câu 0,25):');
      };
    });

    const qkBtn = document.getElementById('btn-apply-omr-qk');
    if (qkBtn && !document.getElementById('v4-btn-voice-qk')) {
      const vb = document.createElement('button');
      vb.id = 'v4-btn-voice-qk';
      vb.type = 'button';
      vb.className = 'v4-smart-voice-btn';
      vb.style.padding = '5px 10px';
      vb.innerHTML = `${MIC_SVG}<span>Đọc đáp án</span>`;
      vb.onclick = () => {
        startDictation(vb, (spoken) => {
          const applied = applyVoiceToQuickKeys(spoken);
          if (applied.length) window.NP?.toast?.(`Đã tách: ${applied.join(' • ')} — Bấm Áp dụng!`, 'success');
          else window.NP?.toast?.(`Nghe được: "${spoken}"`, 'warn');
        }, 'Đọc đáp án (VD: Phần 1 A B C D A B, phần 2 đúng sai đúng đúng):');
      };
      qkBtn.parentNode.insertBefore(vb, qkBtn);
    }
  }

  let deb = null;
  function scheduleEnhance() {
    clearTimeout(deb);
    deb = setTimeout(() => enhanceInputsWithVoice(document), 120);
  }

  function boot() {
    enhanceInputsWithVoice(document);
    const obs = new MutationObserver((muts) => {
      for (const m of muts) {
        if (m.target && m.target.closest && m.target.closest('.toast-container, #v4-thumb-dock')) return;
      }
      scheduleEnhance();
    });
    obs.observe(document.body, { childList: true, subtree: true });
  }

  window.NP_VOICE = {
    __loaded: true,
    version: '4.1',
    normalizeViNumbers,
    applyVoiceToOmrSessionForm,
    applyVoiceToQuickKeys,
    startDictation,
    stopListening,
    enhanceInputsWithVoice
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
