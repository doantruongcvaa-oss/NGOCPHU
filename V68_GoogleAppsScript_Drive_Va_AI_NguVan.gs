// =====================================================================
// NGỌC PHÚ PHYSICS V6.8 Pro — GOOGLE APPS SCRIPT: DRIVE VAULT + AI NGỮ VĂN
// Tương thích ngược 100% với Kho Drive Private V5.5/V5.5.1 + Bổ sung AI Chấm Văn:
// 1. Giữ nguyên VAULT_SECRET cũ (nếu nâng cấp từ V5.5 -> chỉ cần dán đè & Triển khai Phiên bản mới)
// 2. GEMINI_API_KEY có thể dán trực tiếp tại dòng dưới HOẶC cấu hình ngay trên Web trong mục AI Ngữ văn!
// 3. Lấy khóa Gemini MIỄN PHÍ 100% tại: https://aistudio.google.com/apikey
// =====================================================================

var VAULT_SECRET = 'THAY_KHOA_BI_MAT_CUA_BAN';
var ROOT_FOLDER_NAME = 'NGOCPHU_BaiLam';
var GEMINI_API_KEY = ''; // Tùy chọn: có thể để trống nếu đã nhập khóa AI ngay trên giao diện Web!
var DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';

function _toHex(bytes) {
  var out = [];
  for (var i = 0; i < bytes.length; i++) {
    var v = (bytes[i] < 0 ? bytes[i] + 256 : bytes[i]).toString(16);
    out.push(v.length === 1 ? '0' + v : v);
  }
  return out.join('');
}

function _safeEq(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  var diff = 0;
  for (var i = 0; i < a.length; i++) diff |= (a.charCodeAt(i) ^ b.charCodeAt(i));
  return diff === 0;
}

function _jsonOut(obj, callback) {
  var json = JSON.stringify(obj);
  if (callback && /^[a-zA-Z0-9_.$]+$/.test(callback)) {
    return ContentService.createTextOutput(callback + '(' + json + ');')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(json)
    .setMimeType(ContentService.MimeType.JSON);
}

function _getOrCreateSubFolder(parent, name) {
  var clean = String(name || 'Chung').replace(/[\\/:*?"<>|]+/g, '_').trim().slice(0, 60) || 'Chung';
  var it = parent.getFoldersByName(clean);
  return it.hasNext() ? it.next() : parent.createFolder(clean);
}

function _resolveFolder(pathArr) {
  var root = _getOrCreateSubFolder(DriveApp.getRootFolder(), ROOT_FOLDER_NAME);
  var cur = root;
  if (Array.isArray(pathArr)) {
    for (var i = 0; i < pathArr.length; i++) {
      if (pathArr[i]) cur = _getOrCreateSubFolder(cur, pathArr[i]);
    }
  }
  return cur;
}

function _invokeGeminiOnce(key, model, parts, systemInstruction, temperature, useThinkingCap) {
  var cleanModel = String(model || DEFAULT_GEMINI_MODEL).replace(/^models\//i, '').trim();
  var url = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(cleanModel) + ':generateContent?key=' + encodeURIComponent(key);

  var genCfg = {
    temperature: typeof temperature === 'number' ? temperature : 0.15,
    responseMimeType: 'application/json'
  };
  // V6.8 Pro: Giới hạn thinkingBudget hợp lý cho bản 3.5-flash đầy đủ để chấm sâu NHƯNG chỉ mất ~25-45s (không bị timeout 75s!)
  var allowThink = (useThinkingCap !== false) && /flash(?!-lite)|pro/i.test(cleanModel);
  if (allowThink) {
    genCfg.thinkingConfig = { thinkingBudget: 1024 };
  }

  var body = {
    contents: [{ role: 'user', parts: parts }],
    generationConfig: genCfg
  };
  if (systemInstruction) {
    body.systemInstruction = { parts: [{ text: systemInstruction }] };
  }

  var resp = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify(body),
    muteHttpExceptions: true
  });
  var code = resp.getResponseCode();
  var txt = resp.getContentText();
  if (code < 200 || code >= 300) {
    var errMsg = 'Gemini API HTTP ' + code;
    try {
      var ej = JSON.parse(txt);
      if (ej && ej.error && ej.error.message) errMsg = ej.error.message;
    } catch (ex) {}
    // Nếu model không hỗ trợ thinkingConfig -> tự gọi lại ngay không kèm thinkingConfig!
    if (allowThink && code === 400 && /thinking|budget|unknown name/i.test(errMsg)) {
      return _invokeGeminiOnce(key, model, parts, systemInstruction, temperature, false);
    }
    return { ok: false, code: code, error: errMsg, model: cleanModel };
  }
  var parsed = JSON.parse(txt);
  var rawText = '';
  try {
    var cParts = parsed.candidates[0].content.parts || [];
    for (var pi = cParts.length - 1; pi >= 0; pi--) {
      if (cParts[pi] && cParts[pi].text && !cParts[pi].thought) { rawText = cParts[pi].text; break; }
    }
    if (!rawText && cParts[0] && cParts[0].text) rawText = cParts[0].text;
  } catch (ex) {
    return { ok: false, code: 500, error: 'AI không trả về nội dung hợp lệ (có thể ảnh quá mờ).', model: cleanModel };
  }
  rawText = rawText.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  return { ok: true, data: JSON.parse(rawText), model: cleanModel };
}

function _discoverActiveFlashModels(key) {
  try {
    var r = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models?key=' + encodeURIComponent(key), {
      method: 'get', muteHttpExceptions: true
    });
    if (r.getResponseCode() !== 200) return [];
    var j = JSON.parse(r.getContentText());
    var list = (j && j.models) || [];
    var out = [];
    for (var i = 0; i < list.length; i++) {
      var m = list[i];
      var methods = m.supportedGenerationMethods || [];
      if (methods.indexOf('generateContent') === -1) continue;
      var nm = String(m.name || '').replace(/^models\//i, '');
      if (/gemini/i.test(nm) && !/embedding|imagen|veo|tts|audio|live|aqa/i.test(nm)) out.push(nm);
    }
    // Ưu tiên bản flash mới nhất (3.5-flash-lite / 3.5-flash / 3.0-flash / flash-latest)
    out.sort(function (a, b) {
      var sc = function (x) {
        var s = 0;
        if (/3\.5.*flash-lite/i.test(x)) s += 100;
        else if (/3\.5.*flash/i.test(x)) s += 95;
        else if (/3\..*flash/i.test(x)) s += 85;
        else if (/flash-lite/i.test(x)) s += 70;
        else if (/flash/i.test(x)) s += 65;
        if (/pro/i.test(x)) s += 40;
        if (/exp|preview|001/i.test(x)) s -= 5;
        return s;
      };
      return sc(b) - sc(a);
    });
    return out.slice(0, 4);
  } catch (e) {
    return [];
  }
}

var _LAST_USED_MODEL = DEFAULT_GEMINI_MODEL;

function _callGeminiJson(apiKey, modelName, parts, systemInstruction, temperature) {
  var key = String(apiKey || GEMINI_API_KEY || '').trim();
  if (!key) throw new Error('Chưa cấu hình Khóa Gemini AI. Hãy lấy khóa miễn phí tại aistudio.google.com và dán vào mục Cài đặt AI Ngữ văn.');

  var reqModel = String(modelName || DEFAULT_GEMINI_MODEL || 'gemini-3.5-flash-lite').replace(/^models\//i, '').trim();
  // Tự động nâng cấp nếu DB vẫn đang lưu model cũ đã ngưng hỗ trợ cho tài khoản mới
  if (reqModel === 'gemini-2.5-flash' || reqModel === 'gemini-2.0-flash') {
    reqModel = DEFAULT_GEMINI_MODEL;
  }

  var tried = {};
  var queue = [reqModel, 'gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-3.0-flash', 'gemini-2.5-flash-lite'];
  var lastErr = '';
  var discovered = false;

  for (var i = 0; i < queue.length; i++) {
    var m = queue[i];
    if (!m || tried[m]) continue;
    tried[m] = true;

    var res = _invokeGeminiOnce(key, m, parts, systemInstruction, temperature);
    if (res.ok) {
      _LAST_USED_MODEL = res.model;
      return res.data;
    }
    lastErr = res.error || ('HTTP ' + res.code);
    if (res.code === 429) {
      throw new Error('Vượt giới hạn tốc độ miễn phí (429). Chờ 10–15 giây rồi bấm chấm lại hoặc dùng khóa Gemini cá nhân.');
    }
    // Nếu Google báo lỗi model cũ/không tồn tại -> tự trích tên model Google gợi ý hoặc tự dò danh sách model còn sống!
    var isModelErr = (res.code === 404 || res.code === 400) && /no longer available|not found|not supported|deprecated|invalid/i.test(lastErr);
    if (isModelErr) {
      var hintMatches = lastErr.match(/models\/([a-zA-Z0-9._-]+)/g) || [];
      for (var h = 0; h < hintMatches.length; h++) {
        var hm = hintMatches[h].replace(/^models\//i, '').replace(/[.,;)]+$/, '');
        if (hm && !tried[hm] && queue.indexOf(hm) === -1) queue.splice(i + 1, 0, hm);
      }
      if (!discovered) {
        discovered = true;
        var live = _discoverActiveFlashModels(key);
        for (var k = 0; k < live.length; k++) {
          if (!tried[live[k]] && queue.indexOf(live[k]) === -1) queue.push(live[k]);
        }
      }
      continue;
    }
    throw new Error(lastErr);
  }
  throw new Error(lastErr || 'Không tìm được mô hình Gemini khả dụng cho khóa API này.');
}

function _buildPccmParseSystemPrompt() {
  return [
    'Bạn là Hệ thống trích xuất Bảng Phân công Chuyên môn (PCCM) trường THPT Việt Nam chính xác tuyệt đối.',
    'Nhiệm vụ: Đọc văn bản và/hoặc ảnh bảng phân công chuyên môn (có thể trình bày theo danh sách Giáo viên -> Lớp dạy, hoặc Ma trận 25 Lớp x các Môn học, có thể có ô gộp hoặc viết tắt môn như VL=Vật lí, HH=Hóa học, SH=Sinh học, TA=Tiếng Anh, NV=Ngữ văn, LS=Lịch sử, ĐL=Địa lí, KTPL=GDKT & PL, TH=Tin học, CN=Công nghệ, QP=Giáo dục QP & AN).',
    'QUY TẮC BẮT BUỘC:',
    '1. Chuẩn hóa tên môn về đúng danh mục GDPT 2018: "Toán học", "Vật lí", "Hóa học", "Sinh học", "GDKT & PL", "Lịch sử", "Địa lí", "Công nghệ (Công nghiệp)", "Công nghệ (Nông nghiệp)", "Tin học", "Tiếng Anh", "Ngữ văn", "Giáo dục QP & AN".',
    '2. Tách từng lớp cụ thể viết hoa không dấu cách (VD: "12A1, 12B1, 12C2" tách thành 3 bản ghi riêng biệt cho từng lớp).',
    '3. Nếu cột/dòng ghi giáo viên chủ nhiệm (GVCN) của lớp nào thì gắn is_homeroom = true cho dòng của lớp đó.',
    '4. Trả về DUY NHẤT JSON theo lược đồ:',
    '{',
    '  "rows": [',
    '    { "class_code": "12B1", "subject_name": "Vật lí", "teacher_name": "Đặng Ngọc Phú", "teacher_phone": "", "is_homeroom": true }',
    '  ]',
    '}'
  ].join('\n');
}

function _buildOmrKeyParseSystemPrompt() {
  return [
    'Bạn là Hệ thống trích xuất Bảng Đáp án Trắc nghiệm OMR chính xác tuyệt đối chuẩn GDPT 2018 (CV 1239) của Bộ GD&ĐT Việt Nam.',
    'Nhiệm vụ: Đọc toàn bộ văn bản và/hoặc ảnh bảng đáp án được cung cấp (có thể là bảng dọc, bảng ngang, bảng gộp ô, ảnh chụp Zalo, PDF scan...) và trả về JSON chứa ĐẦY ĐỦ các mã đề trắc nghiệm.',
    'QUY TẮC BẮT BUỘC:',
    '1. Mã đề luôn chuẩn hóa thành chuỗi 4 chữ số (VD: "101" -> "0101", "0201" -> "0201").',
    '2. Phần I (p1 — Nhiều phương án lựa chọn): object dạng {"1":"A","2":"B",...} với giá trị chỉ là "A", "B", "C" hoặc "D".',
    '3. Phần II (p2 — Đúng/Sai): object dạng {"1":{"a":true,"b":false,"c":true,"d":true},...} (Đ/D/T = true, S/F = false). Chú ý: bảng có thể viết gộp 4 ký tự "ĐSĐĐ" hoặc tách 4 cột a) b) c) d) dưới tiêu đề gộp "Câu 1".',
    '4. Phần III (p3 — Trả lời ngắn): object dạng {"1":"48","2":"2,2","3":"105","4":"3,75",...} giữ nguyên dấu âm "-" và dấu phẩy thập phân ",".',
    '5. TUYỆT ĐỐI BỎ QUA phần Tự luận / Hướng dẫn chấm tự luận / cột điểm (0,25đ, 0,5đ...). KHÔNG đưa số điểm tự luận vào p3!',
    '6. Trả về DUY NHẤT JSON theo đúng lược đồ:',
    '{',
    '  "keys": {',
    '    "0201": {',
    '      "p1": { "1": "B", "2": "D" },',
    '      "p2": { "1": { "a": true, "b": false, "c": true, "d": true } },',
    '      "p3": { "1": "48", "2": "2,2" }',
    '    }',
    '  }',
    '}'
  ].join('\n');
}

function _buildRubricParseSystemPrompt() {
  return [
    'Bạn là Chuyên gia Khảo thí & Giáo viên giỏi Ngữ văn THPT Việt Nam (Chương trình GDPT 2018).',
    'Nhiệm vụ: Bóc tách Đề kiểm tra và Đáp án/Hướng dẫn chấm thành cấu trúc biểu điểm JSON chuẩn để chấm tự luận Ngữ văn.',
    'Trả về DUY NHẤT JSON theo đúng lược đồ sau:',
    '{',
    '  "title": "Tên kỳ kiểm tra gợi ý",',
    '  "grade": 11,',
    '  "max_score": 10,',
    '  "parts": [',
    '    {',
    '      "part_code": "I",',
    '      "part_name": "ĐỌC HIỂU",',
    '      "max_points": 4.0,',
    '      "questions": [',
    '        {',
    '          "q_id": "I.1",',
    '          "label": "Câu 1",',
    '          "prompt": "Tóm tắt ngắn yêu cầu câu hỏi",',
    '          "max_points": 0.5,',
    '          "criteria": [',
    '            { "c_id": "I.1.a", "name": "Ý chính / Tiêu chí", "max_points": 0.5, "guide": "Nội dung đáp án cốt lõi & hướng chấm mở chấp nhận diễn đạt tương đương" }',
    '          ]',
    '        }',
    '      ]',
    '    }',
    '  ]',
    '}',
    'QUY TẮC: Tổng max_points của các criteria trong 1 câu PHẢI bằng max_points của câu đó; tổng các câu trong phần PHẢI bằng max_points của phần. Đối với câu Viết (Phần II), tách đúng 5 tiêu chí a (Bố cục/Cấu trúc), b (Xác định vấn đề), c (Triển khai luận điểm/hệ thống ý), d (Chính tả, ngữ pháp), e (Sáng tạo).'
  ].join('\n');
}

function _buildEssayGradeSystemPrompt(style, roundingStep) {
  var styleDesc = style === 'strict'
    ? 'NGHIÊM KHẮC (Ôn HSG / Thi thử TN): Siết chặt chính tả, diễn đạt, bố cục, trích dẫn thơ và độ sâu phân tích nghệ thuật. Không nới tay cho bài diễn xuôi.'
    : (style === 'standard'
      ? 'CHUẨN HƯỚNG DẪN CHẤM: Bám sát biểu điểm và khung ý của tổ chuyên môn, chấp nhận cách diễn đạt tương đương nhưng giữ nguyên mức độ phân hóa.'
      : 'CHẤM MỞ PHÁT HUY NĂNG LỰC (CÓ LỢI CHO HỌC SINH — CHỐNG LẠM PHÁT ĐIỂM): Không gò bó từ ngữ đáp án; học sinh diễn đạt bằng ngôn từ riêng đúng ngữ cảnh & tinh thần câu hỏi vẫn cho trọn điểm; công nhận & cộng điểm ý sáng tạo, liên hệ đời sống/thời sự phù hợp chuẩn mực đạo đức & pháp luật; nguyên tắc "có ý là có điểm" theo bậc 0,25. Tuy nhiên PHẢI trung thực với năng lực thực tế, tuyệt đối KHÔNG chấm hào phóng vô căn cứ.');

  return [
    'Bạn là Giáo viên giỏi Ngữ văn THPT Việt Nam & Chuyên gia Khảo thí chuẩn GDPT 2018 – Thông tư 22.',
    'PHONG CÁCH CHẤM ĐANG CHỌN: ' + styleDesc,
    'BẬC LÀM TRÒN ĐIỂM: ' + String(roundingStep || 0.25) + ' điểm.',
    '',
    '=== QUY TRÌNH CHẤM 2 NHỊP NEO BẰNG CHỨNG (EVIDENCE-FIRST CALIBRATION — BẮT BUỘC) ===',
    '',
    'NHỊP 1 — KIỂM ĐỊNH VĂN BẢN & PHÁT HIỆN LỖI CỐT LÕI (THỰC HIỆN TRƯỚC KHI CHO ĐIỂM):',
    '1. Đọc ĐỒNG THỜI toàn bộ các trang ảnh (Trang 1..N) theo đúng mạch liên tục (câu trả lời có thể vắt từ cuối trang trước sang đầu trang sau).',
    '2. Đọc cột Phách (cột phải Trang 1): trích xuất chính xác sbd, phach_code (nếu có), full_name, dob.',
    '3. Ký hiệu sửa bài của học sinh: chữ viết chêm nhỏ phía trên dòng là chữ THÊM VÀO; đoạn gạch ngang hoặc đóng ngoặc đơn lớn kèm chữ "sai" / "bỏ" là ĐOẠN ĐÃ HỦY -> bỏ qua hoàn toàn khi chấm và ghi chú vào writing_audit.cancelled_text_note.',
    '4. KIỂM TRA LỖI NGƯỢC NGHĨA PHỦ ĐỊNH (CỰC KỲ QUAN TRỌNG — polarity_error):',
    '   - Soi kỹ từng từ phủ định ("không", "không bị", "chẳng", "tránh", "không phải").',
    '   - Nếu học sinh viết thiếu chữ phủ định làm NGƯỢC HẲN NGHĨA so với đáp án (VD: đáp án là "giúp không bị lạc lối/mất phương hướng" nhưng học sinh viết "nhấn mạnh sự mất phương hướng") -> BẮT BUỘC đặt polarity_error = true, needs_review = true, ghi rõ vào polarity_detail và KHÔNG cho điểm ý nội dung bị ngược nghĩa đó (0,0đ cho ý nội dung đó)!',
    '5. KIỂM TRA ĐỘ SÂU CÂU ĐỌC HIỂU THÔNG HIỂU/VẬN DỤNG:',
    '   - Nếu học sinh chỉ chép lại hoặc diễn đạt gần nguyên văn câu hỏi/nhận định của đề mà chưa giải thích mở rộng thành 2 vế rõ ràng -> đặt copy_paste_prompt = true và tối đa 0,75/1,0đ.',
    '6. KIỂM ĐỊNH BÀI VIẾT PHẦN II (writing_audit — BẮT BUỘC ĐIỀN ĐỦ CHO MỖI CÂU VIẾT):',
    '   - has_direct_quotes: học sinh có trích dẫn trực tiếp câu thơ/dẫn chứng trong tác phẩm để phân tích không? (true/false)',
    '   - has_artistic_analysis: có phân tích nghệ thuật (biện pháp tu từ, hình ảnh, thể thơ, giọng điệu, nhịp thơ...) không? (true/false)',
    '   - is_mostly_paraphrase: bài viết có chủ yếu là diễn xuôi/kể lại nội dung, lặp ý thay vì tách luận điểm phân tích sâu không? (true/false)',
    '   - is_monolithic_block: thân bài có viết liền 1 khối dài không tách đoạn luận điểm không? (true/false)',
    '   - spelling_errors: liệt kê MẢNG các lỗi chính tả / dùng từ sai / lặp cụm từ thực tế đọc thấy trên giấy (VD: ["trân thành", "tỉnh tác", "không bao giờ không", "lặp cụm người con gái anh thương nhiều lần"]).',
    '',
    'NHỊP 2 — ÁNH XẠ KHUNG ĐIỂM CHUẨN SƯ PHẠM (CHỐNG LẠM PHÁT ĐIỂM):',
    '- MỌI điểm của câu PHẢI BẰNG ĐÚNG TỔNG điểm các criteria con bên trong câu đó!',
    '- Với câu Nghị luận văn học (mục c. Triển khai luận điểm 3,0đ):',
    '  + 2,50 – 3,00đ: CHỈ KHI phân tích sâu sắc, tách luận điểm rõ, CÓ trích dẫn thơ trực tiếp VÀ CÓ phân tích nghệ thuật.',
    '  + 1,50 – 2,00đ: Hiểu đúng nhân vật/chủ đề, cảm nhận chân thành nhưng thiên về DIỄN XUÔI, viết liền khối, thiếu trích dẫn thơ hoặc chưa phân tích nghệ thuật (mức chuẩn cho bài diễn xuôi đủ ý cơ bản là 1,50đ; có ý tốt đạt 1,75đ).',
    '  + 0,50 – 1,25đ: Phân tích sơ sài, chung chung, thiếu nhiều ý hoặc hiểu lệch.',
    '- Với câu Đoạn văn NLXH (mục c. Triển khai hệ thống ý 1,0đ): đủ giải thích + ý nghĩa + phê phán + bài học cho 0,75 – 1,0đ; thiếu 1–2 ý cho 0,5 – 0,75đ.',
    '- Với tiêu chí d. Chính tả, ngữ pháp (0,25đ): CHỈ cho 0,25đ khi bài sạch lỗi (dưới 3 lỗi nhẹ, không lặp). Nếu có từ 3 lỗi chính tả/dùng từ/ngữ pháp trở lên hoặc lặp một lỗi sai nhiều lần (như "trân thành", lặp câu/từ dày đặc) -> BẮT BUỘC cho 0,0đ!',
    '- Với tiêu chí e. Sáng tạo (0,25đ): TUYỆT ĐỐI KHÔNG cho mặc định! CHỈ cho 0,25đ khi học sinh có ít nhất 1 chi tiết sáng tạo cụ thể (liên hệ thực tế/thời sự mới mẻ như "kỷ nguyên số, kỷ nguyên AI", góc nhìn riêng sâu sắc, giọng văn giàu hình ảnh/cảm xúc) VÀ PHẢI ghi rõ chi tiết đó vào creative_note. Nếu không có chi tiết sáng tạo nổi bật hoặc văn diễn xuôi lặp từ -> BẮT BUỘC cho 0,0đ!',
    '- NHẬN XÉT THÔNG TƯ 22 PHẢI KHỚP VỚI DẢI ĐIỂM: Không viết "em làm rất xuất sắc" với bài dưới 8,25đ! Với bài 6,5–7,75đ, khen chân thành điểm mạnh cụ thể (VD: chắc Đọc hiểu, mở đoạn thời sự) và nêu 2 góp ý cụ thể giúp em tiến bộ (VD: tách đoạn luận điểm, trích thơ phân tích nghệ thuật, sửa lỗi chính tả cụ thể).',
    '',
    'TỌA ĐỘ MỰC ĐỎ TRÊN BÀI LÀM:',
    '- Với MỖI câu: xác định page_index (0 = Trang 1, 1 = Trang 2...), y_pct (12..92%), và nếu câu kéo sang trang sau thì ghi thêm continuation_pages (mảng số thứ tự trang tiếp nối, VD: [2, 3]).',
    '- Trên trang cuối cùng: xác định last_page_blank_y_pct (0..100, ngay dưới dòng chữ cuối; đặt 95 nếu viết kín trang).',
    '',
    'Trả về DUY NHẤT JSON hợp lệ theo lược đồ sau:',
    '{',
    '  "student_info": { "full_name": "", "sbd": "", "dob": "", "phach_code": "", "class_hint": "" },',
    '  "parts": [',
    '    {',
    '      "part_code": "I",',
    '      "part_name": "ĐỌC HIỂU",',
    '      "score": 3.25,',
    '      "max_points": 4.0,',
    '      "questions": [',
    '        {',
    '          "q_id": "I.1",',
    '          "label": "Câu 1",',
    '          "score": 0.5,',
    '          "max_points": 0.5,',
    '          "page_index": 0,',
    '          "y_pct": 44,',
    '          "continuation_pages": [],',
    '          "margin_tag": "C1: 0,5đ Đ",',
    '          "margin_note": "",',
    '          "creative_note": "",',
    '          "polarity_error": false,',
    '          "polarity_detail": "",',
    '          "copy_paste_prompt": false,',
    '          "needs_review": false,',
    '          "writing_audit": {',
    '            "has_direct_quotes": false,',
    '            "has_artistic_analysis": false,',
    '            "is_mostly_paraphrase": false,',
    '            "is_monolithic_block": false,',
    '            "spelling_errors": [],',
    '            "cancelled_text_note": ""',
    '          },',
    '          "evidence_quote": "Trích ngắn đúng câu chữ học sinh đã viết",',
    '          "reason": "Giải thích ngắn gọn, trung thực vì sao cho mức điểm này",',
    '          "criteria": [',
    '            { "c_id": "I.1.a", "name": "Tên tiêu chí", "score": 0.5, "max_points": 0.5, "note": "Lý do ngắn" }',
    '          ]',
    '        }',
    '      ]',
    '    }',
    '  ],',
    '  "total_score": 7.0,',
    '  "score_p1": 3.25,',
    '  "score_p2": 3.75,',
    '  "needs_review": false,',
    '  "last_page_blank_y_pct": 38,',
    '  "feedback": {',
    '    "strengths": "Điểm sáng & năng lực nổi bật thực sự có trong bài",',
    '    "improvements": "1-2 gợi ý cụ thể (tách đoạn, trích dẫn thơ, lỗi chính tả cụ thể...)",',
    '    "encouragement": "1 câu nhận xét động viên nhân văn Thông tư 22 phù hợp đúng mức điểm đạt được"',
    '  }',
    '}'
  ].join('\n');
}

function doGet(e) {
  var p = (e && e.parameter) || {};
  var cb = p.callback || '';
  try {
    if (p.action === 'ping') {
      if (!_safeEq(String(p.secret || ''), VAULT_SECRET)) {
        return _jsonOut({ ok: false, error: 'Khóa bí mật không khớp với Apps Script.' }, cb);
      }
      var root = _getOrCreateSubFolder(DriveApp.getRootFolder(), ROOT_FOLDER_NAME);
      return _jsonOut({ ok: true, version: 'V6.8', folder: root.getName(), hasBuiltinAiKey: !!GEMINI_API_KEY, time: new Date().toISOString() }, cb);
    }

    if (p.action === 'view') {
      var fid = String(p.fid || '').trim();
      var exp = Number(p.exp || 0);
      var sig = String(p.sig || '').trim().toLowerCase();
      var nowSec = Math.floor(Date.now() / 1000);
      if (!fid || !exp || !sig) return _jsonOut({ ok: false, error: 'Thiếu tham số vé xem ảnh.' }, cb);
      if (nowSec > exp + 15) return _jsonOut({ ok: false, error: 'Vé xem ảnh đã hết hạn (quá 5 phút). Vui lòng mở lại.' }, cb);

      var expectedSig = _toHex(Utilities.computeHmacSha256Signature(fid + '|' + String(exp), VAULT_SECRET));
      if (!_safeEq(sig, expectedSig)) {
        return _jsonOut({ ok: false, error: 'Chữ ký vé xem ảnh không hợp lệ.' }, cb);
      }

      var file = DriveApp.getFileById(fid);
      var blob = file.getBlob();
      var mime = blob.getContentType() || 'image/jpeg';
      var b64 = Utilities.base64Encode(blob.getBytes());
      return _jsonOut({ ok: true, fileName: file.getName(), dataUrl: 'data:' + mime + ';base64,' + b64 }, cb);
    }

    return _jsonOut({ ok: true, service: 'NGOC PHU PHYSICS Drive Vault & Essay AI V6.0' }, cb);
  } catch (err) {
    return _jsonOut({ ok: false, error: String(err && err.message ? err.message : err) }, cb);
  }
}

function doPost(e) {
  try {
    var d = JSON.parse((e && e.postData && e.postData.contents) || '{}');

    // A. Đẩy ảnh phiếu OMR hoặc trang bài làm Ngữ văn lên Google Drive (PRIVATE 100%)
    if (d.action === 'upload_omr' || d.action === 'upload_essay_page') {
      if (!_safeEq(String(d.secret || ''), VAULT_SECRET)) {
        return _jsonOut({ ok: false, error: 'Khóa bí mật không khớp.' });
      }
      var b64Raw = String(d.base64Jpeg || '').replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
      if (!b64Raw) return _jsonOut({ ok: false, error: 'Thiếu dữ liệu ảnh.' });

      var folder = _resolveFolder(d.folderPath || ['2026-2027', 'Chung']);
      var fileName = String(d.fileName || ('BaiLam_' + Date.now() + '.jpg')).replace(/[\\/:*?"<>|]+/g, '_');

      var oldIt = folder.getFilesByName(fileName);
      while (oldIt.hasNext()) { try { oldIt.next().setTrashed(true); } catch (ex) {} }

      var blob = Utilities.newBlob(Utilities.base64Decode(b64Raw), 'image/jpeg', fileName);
      var created = folder.createFile(blob);
      try { created.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE); } catch (ex) {}

      return _jsonOut({ ok: true, fileId: created.getId(), fileName: created.getName() });
    }

    // B. Kiểm tra nhanh kết nối AI Gemini V6.0
    if (d.action === 'ping_ai') {
      if (!_safeEq(String(d.secret || ''), VAULT_SECRET)) {
        return _jsonOut({ ok: false, error: 'Khóa bí mật Drive Vault không khớp.' });
      }
      var outTest = _callGeminiJson(d.geminiApiKey, d.model, [{ text: 'Trả về JSON {"ready":true,"msg":"Kết nối AI Ngữ văn thành công!"}' }], '', 0);
      return _jsonOut({ ok: true, model: _LAST_USED_MODEL || d.model || DEFAULT_GEMINI_MODEL, ai: outTest });
    }

    // C. Bóc tách tự động Đề thi + Đáp án (PDF/Word/Ảnh) thành Ma trận Biểu điểm Ngữ văn
    if (d.action === 'parse_essay_rubric') {
      if (!_safeEq(String(d.secret || ''), VAULT_SECRET)) {
        return _jsonOut({ ok: false, error: 'Khóa bí mật Drive Vault không khớp.' });
      }
      var parts = [];
      var promptTxt = 'Hãy bóc tách thành Ma trận Biểu điểm Ngữ văn JSON chuẩn từ tài liệu sau:\n\n';
      if (d.examText) promptTxt += '=== ĐỀ KIỂM TRA ===\n' + String(d.examText).slice(0, 18000) + '\n\n';
      if (d.rubricText) promptTxt += '=== ĐÁP ÁN & HƯỚNG DẪN CHẤM ===\n' + String(d.rubricText).slice(0, 24000) + '\n';
      parts.push({ text: promptTxt });

      if (Array.isArray(d.images)) {
        for (var i = 0; i < Math.min(8, d.images.length); i++) {
          var imgB64 = String(d.images[i] || '').replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
          if (imgB64) parts.push({ inline_data: { mime_type: 'image/jpeg', data: imgB64 } });
        }
      }
      var rubricJson = _callGeminiJson(d.geminiApiKey, d.model, parts, _buildRubricParseSystemPrompt(), 0.1);
      return _jsonOut({ ok: true, rubric: rubricJson });
    }

    // C2. Trích xuất Bảng Đáp án OMR bằng AI Vision/Text (Tầng 3 dự phòng cho PDF scan, ảnh Zalo, bảng dị biệt)
    if (d.action === 'parse_omr_keys') {
      if (!_safeEq(String(d.secret || ''), VAULT_SECRET)) {
        return _jsonOut({ ok: false, error: 'Khóa bí mật Drive Vault không khớp.' });
      }
      var oParts = [];
      var oPrompt = 'Hãy đọc chính xác toàn bộ bảng đáp án trắc nghiệm (Phần I, II, III) cho tất cả các mã đề trong tài liệu/ảnh sau (bỏ qua phần Tự luận nếu có):\n';
      if (d.structureHint) oPrompt += 'Gợi ý cấu trúc kỳ chấm hiện tại: ' + String(d.structureHint) + '\n';
      if (d.rawText) oPrompt += '\n=== VĂN BẢN TRÍCH XUẤT ===\n' + String(d.rawText).slice(0, 22000) + '\n';
      oParts.push({ text: oPrompt });

      if (Array.isArray(d.images)) {
        for (var oi = 0; oi < Math.min(6, d.images.length); oi++) {
          var ob64 = String(d.images[oi] || '').replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
          if (ob64) oParts.push({ inline_data: { mime_type: 'image/jpeg', data: ob64 } });
        }
      }
      // Ưu tiên flash-lite (nhanh 3-6 giây) để đọc bảng đáp án
      var oModel = d.model || DEFAULT_GEMINI_MODEL || 'gemini-3.5-flash-lite';
      var oRes = _callGeminiJson(d.geminiApiKey, oModel, oParts, _buildOmrKeyParseSystemPrompt(), 0.05);
      return _jsonOut({ ok: true, model: _LAST_USED_MODEL || oModel, keys: (oRes && oRes.keys) ? oRes.keys : oRes });
    }

    // C3. Trích xuất Bảng Phân công Chuyên môn (PCCM) bằng AI Vision/Text (V6.8 Pro)
    if (d.action === 'parse_pccm') {
      if (!_safeEq(String(d.secret || ''), VAULT_SECRET)) {
        return _jsonOut({ ok: false, error: 'Khóa bí mật Drive Vault không khớp.' });
      }
      var pParts = [];
      var pPrompt = 'Hãy đọc chính xác toàn bộ Bảng Phân công Chuyên môn (Lớp, Môn, Họ tên Giáo viên, SĐT nếu có, GVCN) từ tài liệu/ảnh sau:\n';
      if (d.rawText) pPrompt += '\n=== VĂN BẢN TRÍCH XUẤT ===\n' + String(d.rawText).slice(0, 26000) + '\n';
      pParts.push({ text: pPrompt });

      if (Array.isArray(d.images)) {
        for (var pi = 0; pi < Math.min(6, d.images.length); pi++) {
          var pb64 = String(d.images[pi] || '').replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
          if (pb64) pParts.push({ inline_data: { mime_type: 'image/jpeg', data: pb64 } });
        }
      }
      var pModel = d.model || DEFAULT_GEMINI_MODEL || 'gemini-3.5-flash-lite';
      var pRes = _callGeminiJson(d.geminiApiKey, pModel, pParts, _buildPccmParseSystemPrompt(), 0.05);
      return _jsonOut({ ok: true, model: _LAST_USED_MODEL || pModel, rows: (pRes && Array.isArray(pRes.rows)) ? pRes.rows : [] });
    }

    // D. Chấm bài Tự luận Ngữ văn từ 1..6 trang ảnh viết tay + Ma trận Đáp án + Chế độ Chấm Mở
    if (d.action === 'grade_essay') {
      if (!_safeEq(String(d.secret || ''), VAULT_SECRET)) {
        return _jsonOut({ ok: false, error: 'Khóa bí mật Drive Vault không khớp.' });
      }
      var imgs = Array.isArray(d.pageImages) ? d.pageImages : [];
      if (!imgs.length) return _jsonOut({ ok: false, error: 'Chưa có ảnh trang bài làm nào để chấm.' });

      var gParts = [];
      var ctxTxt = '=== THÔNG TIN KỲ KIỂM TRA ===\n';
      if (d.sessionTitle) ctxTxt += 'Kỳ thi: ' + d.sessionTitle + '\n';
      if (d.examText) ctxTxt += '\n=== ĐỀ THI ===\n' + String(d.examText).slice(0, 14000) + '\n';
      var hasStructRub = !!(d.rubricJson && Array.isArray(d.rubricJson.parts) && d.rubricJson.parts.length);
      ctxTxt += '\n=== MA TRẬN BIỂU ĐIỂM & DÀN Ý ĐÁP ÁN ===\n' + JSON.stringify(d.rubricJson || {}) + '\n';
      if (d.rubricText && !hasStructRub) ctxTxt += '\n=== CHI TIẾT HƯỚNG DẪN CHẤM GỐC ===\n' + String(d.rubricText).slice(0, 12000) + '\n';
      ctxTxt += '\nDưới đây là ' + imgs.length + ' trang bài làm viết tay của học sinh (theo đúng thứ tự Trang 1 đến Trang ' + imgs.length + '). Hãy đọc kỹ toàn bài và chấm theo đúng nguyên tắc đã chỉ định.';
      gParts.push({ text: ctxTxt });

      for (var k = 0; k < Math.min(8, imgs.length); k++) {
        var cleanB64 = String(imgs[k] || '').replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
        if (cleanB64) {
          gParts.push({ text: '[ẢNH TRANG ' + (k + 1) + ' — page_index = ' + k + ']' });
          gParts.push({ inline_data: { mime_type: 'image/jpeg', data: cleanB64 } });
        }
      }

      var graded = _callGeminiJson(
        d.geminiApiKey,
        d.model,
        gParts,
        _buildEssayGradeSystemPrompt(d.gradingStyle || 'open', d.roundingStep || 0.25),
        0.08
      );
      return _jsonOut({ ok: true, graded: graded });
    }

    // E. Tương thích ngược: Đẩy bảng điểm sang Google Sheets
    if (d.headers || d.rows) {
      var ss = SpreadsheetApp.getActiveSpreadsheet();
      if (!ss) return _jsonOut({ ok: false, error: 'Script này chưa gắn với Google Sheets.' });
      var shName = String(d.sheetTitle || 'BangDiem').slice(0, 31);
      var sh = ss.getSheetByName(shName) || ss.insertSheet(shName);
      sh.clear();
      if (d.headers) sh.appendRow(d.headers);
      if (d.rows && d.rows.length) sh.getRange(2, 1, d.rows.length, d.rows[0].length).setValues(d.rows);
      return _jsonOut({ ok: true });
    }

    return _jsonOut({ ok: false, error: 'Hành động không được hỗ trợ.' });
  } catch (err) {
    return _jsonOut({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}
