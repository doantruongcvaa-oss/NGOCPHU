/**
 * ============================================================================
 * ĐOÀN TRƯỜNG THPT CHU VĂN AN A — APP-CORE.JS (CLEAN V39.7 YOUTH PULSE UNIFIED)
 * PHẦN 4A / 2: CẤU HÌNH, NGĂN GỢI Ý 6 NHÓM CÓ DẤU X, PHẢN HỒI GIÁC QUAN,
 *              PWA UPDATE CHỐNG LẶP, SINH TRẮC HỌC, RPC & CHỈ MỤC ĐỦ 25 LỚP A–E
 * ============================================================================
 */
'use strict';

const DEFAULT_GAS_API_URL = 'https://script.google.com/macros/s/AKfycbyva-bKyTZne9bCjjFqT-T00N4spYTqDqEH5iaoF4eSOXVxoqWOa8iILPC-Zi76u4ZCxg/exec';
const APP_VER_SHORT = 'V40.3';
const APP_BUILD_ID  = '20270102-04';
const AUTO_SYNC_INSURANCE_MS = 4 * 60 * 60 * 1000; // Bảo hiểm tự gửi giỏ chờ sau 4 tiếng

const K_API          = 'CVA_V39_API_URL';
const K_SESSION      = 'CVA_V39_SESSION';
const K_CATALOG      = 'CVA_V39_CATALOG';
const K_QUEUE        = 'CVA_V39_QUEUE';
const K_HISTORY      = 'CVA_V39_HISTORY';
const K_LASTDAY      = 'CVA_V39_LASTDAY';
const K_PIN          = 'CVA_V39_PINNED_RULES';
const K_THEME        = 'CVAA_THEME_V335';
const K_THEME_OK     = 'CVAA_THEME_CONFIRMED_V35';
const K_DEVICE_ID    = 'CVA_V395_DEVICE_ID';
const K_DEV_OWNERS   = 'CVA_V395_DEVICE_OWNERS';
const K_LOCAL_TRASH  = 'CVA_V395_LOCAL_TRASH';
const K_SOUND_MODE   = 'CVA_V396_SOUND_MODE';     // 'BOTH' | 'VIBRATE' | 'OFF'
const K_BIO_CRED     = 'CVA_V396_BIO_CRED';
const K_CUSTOM_RULES = 'CVA_V396_CUSTOM_RECENT';
const K_DRAFT_SS     = 'CVA_V396_AUTODRAFT_SS';
const K_HIDDEN_FAVS  = 'CVA_V397_HIDDEN_FAVS';    // Các thẻ gợi ý người dùng đã bấm dấu X ẩn
const K_FAV_USAGE    = 'CVA_V397_FAV_USAGE';      // Tự học tần suất chấm để ưu tiên nhóm Hay dùng

const IS_NATIVE_GAS = (typeof google !== 'undefined' && google.script && google.script.run);

// Regex chuẩn nhận đủ 25 Chi đoàn khối A, B, C, D, E (10A1..10E1, 11A1..11D2, 12A1..12D2)
const CLS_RE_ONE_V397 = /\b(10|11|12)[a-e][1-9]\b/i;
const CLS_RE_ALL_V397 = /\b(10|11|12)[a-e][1-9]\b/gi;

const THEME_LIST_V335 = ['theme-youth', 'theme-berry', 'theme-titanium', 'theme-prism', 'theme-calm', 'theme-gaming'];
const THEME_NAMES_V335 = {
  'theme-youth': '1. Xanh Thanh niên',
  'theme-berry': '2. Nữ tính Cá tính (Berry Pop)',
  'theme-titanium': '3. Nam tính Mạnh mẽ (Titanium Blaze)',
  'theme-prism': '4. Đa sắc Hòa nhập (Prism Harmony)',
  'theme-calm': '5. Hướng nội Dịu mắt (Calm Sage)',
  'theme-gaming': '6. Gaming / Esport (Cyber Arena Neon)'
};
const THEME_META_COLORS = {
  'theme-youth': '#2563EB', 'theme-berry': '#DB2777', 'theme-titanium': '#0F172A',
  'theme-prism': '#6D28D9', 'theme-calm': '#047857', 'theme-gaming': '#070B19'
};
const LAZY_FONT_URLS_V35 = {
  'theme-berry':  'https://fonts.googleapis.com/css2?family=Quicksand:wght@500;600;700&display=swap',
  'theme-prism':  'https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap',
  'theme-calm':   'https://fonts.googleapis.com/css2?family=Lexend:wght@400;500;600;700&display=swap',
  'theme-gaming': 'https://fonts.googleapis.com/css2?family=Chakra+Petch:wght@600;700&display=swap'
};
const LOADED_FONTS_V35 = {};

const ICON_EDIT_SVG = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg>';
const ICON_DEL_SVG  = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path><line x1="10" y1="11" x2="10" y2="17"></line><line x1="14" y1="11" x2="14" y2="17"></line></svg>';
const ICON_EYE_OPEN = '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle>';
const ICON_EYE_OFF  = '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line>';

const SVG_V39 = {
  s: (d, sz) => `<svg width="${sz||17}" height="${sz||17}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`,
  mic:     sz => SVG_V39.s('<rect x="9" y="2.5" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0"/><path d="M12 17.5V21m-3.5 0h7"/>', sz),
  x:       sz => SVG_V39.s('<path d="M18 6 6 18M6 6l12 12"/>', sz),
  pin:     sz => SVG_V39.s('<path d="M9 4h6l-1 5 3 3v2H7v-2l3-3-1-5Z"/><path d="M12 14v7"/>', sz),
  check:   sz => SVG_V39.s('<polyline points="20 6 9 17 4 12"/>', sz),
  vcp:     sz => SVG_V39.s('<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="9" y1="15" x2="15" y2="15"/>', sz),
  key:     sz => SVG_V39.s('<circle cx="8" cy="14.5" r="4"/><path d="m11 11.5 8.5-8.5M16 6l2.5 2.5M18.5 3.5 21 6"/>', sz),
  palette: sz => SVG_V39.s('<path d="M12 3a9 9 0 1 0 0 18h1.5a2 2 0 0 0 1.5-3.3 2 2 0 0 1 1.5-3.3H18a3 3 0 0 0 3-3A8.4 8.4 0 0 0 12 3Z"/><circle cx="8" cy="10" r="1"/><circle cx="12" cy="7.5" r="1"/><circle cx="16" cy="10" r="1"/>', sz),
  rules:   sz => SVG_V39.s('<rect x="5" y="4" width="14" height="17" rx="2.2"/><path d="M9 2.5h6v3H9zM9 10h6M9 14h6M9 18h4"/>', sz),
  doc:     sz => SVG_V39.s('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>', sz),
  info:    sz => SVG_V39.s('<circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/>', sz),
  logout:  sz => SVG_V39.s('<path d="M10 17l5-5-5-5M15 12H3M21 4v16"/>', sz),
  trash:   sz => SVG_V39.s('<polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>', sz),
  update:  sz => SVG_V39.s('<path d="M21 12a9 9 0 0 0-15.5-6.3L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 15.5 6.3L21 16"/><path d="M16 16h5v5"/>', sz),
  bio:     sz => SVG_V39.s('<path d="M12 10a2 2 0 0 0-2 2c0 1.02-.1 2.51-.26 4"/><path d="M14 13.12c0 2.38 0 6.38-1 8.88"/><path d="M2 12a10 10 0 0 1 18-6"/><path d="M5 19.5C5.5 18 6 15 6 12a6 6 0 0 1 .34-2"/><path d="M9 6.8a6 6 0 0 1 9 5.2v2"/>', sz),
  vol:     sz => SVG_V39.s('<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>', sz)
};

// Từ điển từ khóa ngữ nghĩa cho 45 mã điểm
const RULE_SYNONYMS_V39 = {
  '2001': ['tre', 'di tre', 'muon', 'di muon', 'tre gio', 'vao lop tre', 'sau trong', 'ra choi', 'chao co tre', 'dt'],
  '2003': ['dp', 'dong phuc', 'bang ten', 'the ten', 'the hoc sinh', 'thieu the', 'bt', 'bt2', 'bt3', 'so vin', 'bo ao', 'dong thung', 'sv', 'dep le', 'dep lao', 'dap got', 'quai hau', 'giay dep', 'ao dai', 'ao doan', 'the duc', 'quan jean', 'quan bo', 'ong rong', 'huy hieu', 'ao khoac'],
  '2007': ['nql', 'noi quy', 've sinh', 'vs', 'do', 'ban', 'rac', 'chua quet', 'khong do rac', 'lop ban', 'lop do', 'dien', 'quat', 'tat dien', 'quen tat quat', 'do an', 'an vat', 'tra sua', 'noi chuyen', 'mat trat tu', 'mtt', 'on', 'ghe chao co', 'quen ghe', 'truc nhat'],
  '2019': ['dtdd', 'dien thoai', 'dung dien thoai', 'xai dien thoai', 'sai dien thoai', 'bam may', 'bam dien thoai', 'luot may', 'choi game'],
  '2002': ['tp', 'tac phong', 'toc dai', 'nhuom toc', 'dau toc', 'son moi', 'danh son', 'trang diem', 'make up', 'bong tai', 'khuyen tai', 'khuyen mui', 'mong tay', 'son mong'],
  '2015': ['nsl', 'ngoi sai', 'sai hang', 'sai cho', 'hang ghe', 'chao co', 'sai lop'],
  '2017': ['ntct', 'nt', 'noi tuc', 'chui the', 'chui bay', 'vang tuc', 'noi bay', 'phat ngon', 'mang xa hoi', 'facebook', 'tiktok'],
  '2006': ['atgt', 'giao thong', 'an toan giao thong', 'vi pham giao thong', 'non bao hiem', 'mu bao hiem', 'khong doi non', 'khong doi mu', 'khong cai quai', 'cai quai', 'cai qua', 'xe may', 'phan khoi lon', '50cc', 'cho 3', 'cho ba', 'cho 4', 'kep 3', 'dan hang', 'di nguoc chieu'],
  '2016': ['kbtt', 'khai gian', 'gian doi', 'khai gia', 'gia ten', 'muon the', 'bao che', 'noi doi'],
  '2903': ['kltt', 'khien trach', 'tap the', 'bo truc', 'truc co', 'tre hen', 'thieu trach nhiem', 'bcs'],
  '2902': ['ctn', 'chua trach nhiem', 'vang truc', 'bo truc cong', 'sao do vang', 'tre truc'],
  '2004': ['htl', 'hut thuoc', 'thuoc la', 'vape', 'pod', 'dien tu', 'ruou', 'bia', 'nhau'],
  '2005': ['dn', 'vo le', 'hon', 'cai thay co', 'danh nhau', 'gay go', 'xo xat', 'bao luc'],
  '4002': ['kltc', 'lao dong', 'khong lao dong', 'bo lao dong', 'ren luyen', 'vinh quang'],
  '1007': ['sp', 'cp', 'co phep', 'nghi phep', 'vang phep', 'xin phep', 'om', 'benh', 'chuyen can'],
  '1009': ['sk', 'kp', 'khong phep', 'vang khong phep', 'nghi khong phep', 'cup hoc', 'bo hoc', 'chuyen can'],
  '1006': ['tt', 'tron tiet', 'bo tiet', 'cup tiet', 'tron hoc', 'chuyen can'],
  '1001': ['vbv', 'bv', 'benh vien', 'giay kham', 'nhap vien', 'y te', 'mien tru', 'chuyen can'],
  '1002': ['vdm', 'tang', 'tang che', 'dam ma', 'huu su', 'mien tru', 'chuyen can'],
  '1003': ['dd', 'dieu dong', 'trieu tap', 'doi tuyen', 'hsg', 'hoi thao', 'khkt', 'nvqs', 'nghia vu', 'quan su', 'mien tru', 'chuyen can'],
  '3902': ['cntt', 'trach nhiem', 'ho tro', 'tich cuc', 'su kien', 'cong', 'thuong', 'khen'],
  '3903': ['sdtn', 'sao do', 'truc cong dung gio', 'trach nhiem', 'cong', 'thuong'],
  '5001': ['tn', 'cn', 'chu nhat xanh', 'cnx', 'hien mau', 'thien nguyen', 'tinh nguyen', 'cong', 'thuong'],
  '3302': ['pt', 'phong trao', 'van nghe', 'bieu dien', 'the thao', 'cong', 'thuong'],
  '3001': ['ntvt', 'nguoi tot', 'viec tot', 'nhat cua roi', 'tra lai', 'giup ban', 'cong', 'thuong'],
  '3901': ['khtt', 'truc co', 'chuan bi le', 'ke hoach', 'tap the xuat sac', 'cong', 'thuong'],
  '3301': ['clb', 'cau lac bo', 'cong', 'thuong'],
  '3002': ['hdtc', 'hoat dong tich cuc', 'dong gop', 'hoi thi', 'cong', 'thuong'],
  '3010': ['dktt', 'tht', 'tiet hoc tot', 'dang ky tiet', 'cong', 'thuong']
};

// Suy luận lỗi con nguyên tử chuẩn xác (chạy trên chuỗi không dấu chuẩn hóa)
const ATOMIC_SEMANTIC_RULES_V396 = [
  { code: '1003', detail: 'Vắng làm nhiệm vụ trường / Đoàn / HSG (Miễn trừ 0đ)', isCustomKeep: true, re: /(nghia vu|quan su|nvqs|bo doi|kham suc khoe|dieu dong|trieu tap|doi tuyen|hsg|hoc sinh gioi|khkt|hoi thao|thi dau|nhiem vu|cong an|huyen doan|tinh doan|phuong doan)/ },
  { code: '1001', detail: 'Vắng có giấy xác nhận của Bệnh viện (Miễn trừ 0đ)', isCustomKeep: true, re: /(benh vien|nhap vien|cap cuu|giay kham|kham benh|phau thuat|tiem chung|chich ngua|sot xuat huyet|tai nan)/ },
  { code: '1002', detail: 'Vắng hữu sự / Tang chế (Miễn trừ 0đ)', isCustomKeep: true, re: /(dam tang|tang che|dam ma|huu su|ong mat|ba mat|nguoi than mat)/ },
  { code: '1009', detail: 'Nghỉ học không phép buổi sáng (SK)', re: /(nghi hoc khong phep|vang khong phep|nghi khong phep|khong phep|bo hoc|cup hoc|\bsk\b|\bkp\b)/ },
  { code: '1006', detail: 'Trốn tiết / Bỏ tiết học', re: /(tron tiet|bo tiet|cup tiet)/ },
  { code: '1007', detail: 'Nghỉ học có phép buổi sáng (SP)', re: /(nghi hoc co phep|vang co phep|nghi co phep|co phep|xin phep|nghi phep|vang phep|^phep$|\bphep\b|bi om|bi benh|\bsp\b|\bcp\b)/ },
  { code: '2001', detail: 'Vào lớp trễ sau trống / ra chơi', re: /(vao lop tre|sau trong|ra choi tre|chao co tre)/ },
  { code: '2001', detail: 'Đi học trễ', re: /(di hoc tre|di hoc muon|di tre|tre gio|di muon)/ },
  { code: '2003', detail: 'Không đeo bảng tên / Thiếu bảng tên (Lần 2)', re: /(bang ten lan 2|thieu the lan 2|bt2)/ },
  { code: '2003', detail: 'Không đeo bảng tên / Thiếu bảng tên', re: /(khong deo bang ten|thieu bang ten|bang ten|ban ten|the ten|thieu the|quen the|khong deo the|khong deo bang)/ },
  { code: '2003', detail: 'Không sơ vin (không bỏ áo vào quần)', re: /(khong so vin|so vin|bo ao|dong thung)/ },
  { code: '2003', detail: 'Đi dép lê / Đạp quai hậu / Sai giày dép', re: /(di dep le|dep le|dep lao|dap got|quai hau|sai giay|sai dep)/ },
  { code: '2003', detail: 'Sai đồng phục áo dài / áo Đoàn / thể dục', re: /(sai dong phuc|ao dai|ao doan|the duc|huy hieu)/ },
  { code: '2003', detail: 'Mặc quần sai quy định (quần jean, ống loe...)', isCustomKeep: true, re: /(quan jean|quan bo|quan ong rong|quan ong loe|sai quan|mac ao khoac|ao khoac)/ },
  { code: '2002', detail: 'Vi phạm tác phong (tóc, trang điểm, trang sức)', isCustomKeep: true, re: /(bong tai|khuyen tai|khuyen mui|nhuom toc|toc dai|son moi|trang diem|son mong|mong tay|tac phong)/ },
  { code: '2006', detail: 'Không đội mũ bảo hiểm / Không cài quai', re: /(khong doi mu bao hiem|khong doi non|mu bao hiem|non bao hiem|khong cai quai|cai quai|cai qua|khong doi mu)/ },
  { code: '2006', detail: 'Vi phạm an toàn giao thông (chở 3, xe phân khối...)', isCustomKeep: true, re: /(cho 3|cho ba|cho 4|kep 3|phan khoi|dan hang|nguoc chieu|giao thong|atgt)/ },
  { code: '2019', detail: 'Sử dụng điện thoại trong giờ học', re: /(su dung dien thoai|dung dien thoai|dien thoai|bam may|luot may|choi game)/ },
  { code: '2017', detail: 'Nói tục, chửi thề trong lớp học / sân trường', re: /(noi tuc|chui the|chui bay|vang tuc|noi bay)/ },
  { code: '2007', detail: 'Tập thể lớp vệ sinh bẩn / Chưa đổ rác', re: /(ve sinh ban|ve sinh do|chua quet|do rac|lop ban|lop do)/ },
  { code: '2007', detail: 'Ăn vặt / Mang đồ ăn, nước uống vào lớp', isCustomKeep: true, re: /(an vat|do an|tra sua|xa rac|quen tat quat|quen tat dien|mat trat tu|noi chuyen rieng|quen ghe)/ },
  { code: '2015', detail: 'Ngồi sai hàng / sai vị trí chào cờ', re: /(sai hang|sai cho|ngoi sai|chao co)/ },
  { code: '2016', detail: 'Khai gian / Mượn thẻ / Bao che vi phạm', re: /(khai gian|muon the|gian doi|bao che)/ },
  { code: '2004', detail: 'Hút thuốc lá / thuốc lá điện tử / vape', re: /(hut thuoc|thuoc la|vape|pod)/ },
  { code: '2005', detail: 'Đánh nhau / Gây gổ / Vô lễ giáo viên', re: /(danh nhau|gay go|xo xat|vo le)/ },
  { code: '5001', detail: 'Tham gia ngày Chủ nhật xanh', isCustomKeep: true, re: /(chu nhat xanh|hien mau|thien nguyen|tinh nguyen)/ },
  { code: '3001', detail: 'Nhặt của rơi trả lại người mất', isCustomKeep: true, re: /(nhat cua roi|nhat duoc|tra lai|nguoi tot|viec tot)/ },
  { code: '3902', detail: 'Cá nhân làm việc trách nhiệm, tích cực hỗ trợ công việc chung', isCustomKeep: true, re: /(trach nhiem|ho tro tich cuc|tich cuc)/ }
];

// NGĂN GỢI Ý THÔNG MINH 6 NHÓM GỌN 1 HÀNG (tuyệt đối KHÔNG lặp điểm trong nhãn short!)
const V397_RULE_CATS = [
  {
    id: 'FAV', label: '★ Hay dùng', cls: '', allowRemove: true,
    items: [
      { code: '2001', detail: 'Đi học trễ', short: 'Đi trễ', defPts: -2 },
      { code: '2003', detail: 'Không đeo bảng tên / Thiếu bảng tên', short: 'Thiếu bảng tên', defPts: -3 },
      { code: '2003', detail: 'Không sơ vin (không bỏ áo vào quần)', short: 'Không sơ vin', defPts: -3 },
      { code: '2003', detail: 'Đi dép lê / Đạp quai hậu / Sai giày dép', short: 'Dép lê', defPts: -3 },
      { code: '1007', detail: 'Nghỉ học có phép buổi sáng (SP)', short: 'CP Sáng', defPts: -2 },
      { code: '1009', detail: 'Nghỉ học không phép buổi sáng (SK)', short: 'KP Sáng', defPts: -5 },
      { code: '2006', detail: 'Không đội mũ bảo hiểm / Không cài quai', short: 'Mũ BH / Cài quai', defPts: -15 },
      { code: '2019', detail: 'Sử dụng điện thoại trong giờ học', short: 'Dùng ĐT', defPts: -20 }
    ]
  },
  {
    id: 'ATT', label: 'Chuyên cần', cls: '',
    items: [
      { code: '1007', detail: 'Nghỉ học có phép buổi sáng (SP)', short: 'CP Sáng', defPts: -2 },
      { code: '1009', detail: 'Nghỉ học không phép buổi sáng (SK)', short: 'KP Sáng', defPts: -5 },
      { code: '1006', detail: 'Trốn tiết / Bỏ tiết học', short: 'Trốn tiết', defPts: -5 },
      { code: '1001', detail: 'Vắng có giấy xác nhận của Bệnh viện (Miễn trừ 0đ)', short: 'Miễn BV', defPts: 0 },
      { code: '1002', detail: 'Vắng hữu sự / Tang chế (Miễn trừ 0đ)', short: 'Hữu sự', defPts: 0 },
      { code: '1003', detail: 'Vắng làm nhiệm vụ trường / Đoàn / HSG (Miễn trừ 0đ)', short: 'Miễn NV', defPts: 0 }
    ]
  },
  {
    id: 'STYLE', label: 'Tác phong', cls: '',
    items: [
      { code: '2003', detail: 'Không đeo bảng tên / Thiếu bảng tên', short: 'Thiếu bảng tên', defPts: -3 },
      { code: '2003', detail: 'Không đeo bảng tên / Thiếu bảng tên (Lần 2)', short: 'Bảng tên L2', defPts: -3 },
      { code: '2003', detail: 'Không sơ vin (không bỏ áo vào quần)', short: 'Không sơ vin', defPts: -3 },
      { code: '2003', detail: 'Đi dép lê / Đạp quai hậu / Sai giày dép', short: 'Dép lê', defPts: -3 },
      { code: '2003', detail: 'Sai quy định áo dài / áo Đoàn', short: 'Sai áo dài/Đoàn', defPts: -3 },
      { code: '2002', detail: 'Tóc nam quá dài / Nhuộm tóc sai quy định', short: 'Tóc dài/Nhuộm', defPts: -5 },
      { code: '2002', detail: 'Đánh son môi đậm / Trang điểm', short: 'Son đậm/Trang điểm', defPts: -5 }
    ]
  },
  {
    id: 'DISC', label: 'Nội quy', cls: '',
    items: [
      { code: '2001', detail: 'Đi học trễ', short: 'Đi trễ', defPts: -2 },
      { code: '2001', detail: 'Vào lớp trễ sau trống / ra chơi', short: 'Vào lớp trễ', defPts: -2 },
      { code: '2019', detail: 'Sử dụng điện thoại trong giờ học', short: 'Dùng ĐT', defPts: -20 },
      { code: '2007', detail: 'Tập thể lớp vệ sinh bẩn / Chưa đổ rác', short: 'Vệ sinh bẩn', defPts: -5 },
      { code: '2007', detail: 'Mang đồ ăn, thức uống vào lớp học', short: 'Đồ ăn vào lớp', defPts: -5 },
      { code: '2007', detail: 'Không tắt điện, quạt khi ra về', short: 'Quên tắt điện/quạt', defPts: -5 },
      { code: '2017', detail: 'Nói tục, chửi thề trong lớp học / sân trường', short: 'Nói tục', defPts: -10 },
      { code: '2015', detail: 'Ngồi sai hàng ghế chào cờ', short: 'Sai hàng chào cờ', defPts: -5 }
    ]
  },
  {
    id: 'SEVERE', label: 'ATGT & Nặng', cls: 'warn-tab',
    items: [
      { code: '2006', detail: 'Không đội mũ bảo hiểm / Không cài quai', short: 'Mũ BH / Cài quai', defPts: -15 },
      { code: '2006', detail: 'Đi xe phân khối lớn (>50cc) khi chưa đủ tuổi', short: 'Xe >50cc', defPts: -15 },
      { code: '2006', detail: 'Chở quá số người quy định (chở 3, chở 4)', short: 'Chở 3/4', defPts: -15 },
      { code: '2016', detail: 'Khai báo gian dối họ tên / lớp', short: 'Khai gian / Mượn thẻ', defPts: -20 },
      { code: '2004', detail: 'Hút thuốc lá / Thuốc lá điện tử (Vape/Pod)', short: 'Thuốc lá / Vape', defPts: -30 },
      { code: '2005', detail: 'Vô lễ với Giáo viên, Nhân viên, Bảo vệ', short: 'Vô lễ / Đánh nhau', defPts: -40 },
      { code: '2903', detail: 'Tập thể lớp bị khiển trách', short: 'Khiển trách lớp', defPts: -20 }
    ]
  },
  {
    id: 'PLUS', label: '+ Điểm cộng', cls: 'plus-tab',
    items: [
      { code: '5001', detail: 'Tham gia ngày Chủ nhật xanh', short: '+ CN Xanh', defPts: 30, isPlus: true },
      { code: '3001', detail: 'Nhặt của rơi trả lại người mất', short: '+ Người tốt VT', defPts: 10, isPlus: true },
      { code: '3902', detail: 'Cá nhân làm việc trách nhiệm, tích cực hỗ trợ công việc chung', short: '+ Trách nhiệm', defPts: 10, isPlus: true },
      { code: '3302', detail: 'Hoàn thành tốt hoạt động phong trào Đoàn trường / Phường', short: '+ Phong trào', defPts: 20, isPlus: true },
      { code: '3901', detail: 'Tập thể lớp trực cờ / chuẩn bị lễ nghiêm túc, xuất sắc', short: '+ Tập thể XS', defPts: 15, isPlus: true }
    ]
  }
];

// Danh sách phẳng tương thích ngược để lập chỉ mục lỗi con
const QUICK_RULE_CHIPS_V39 = (function () {
  const out = [], seen = new Set();
  V397_RULE_CATS.forEach(cat => (cat.items || []).forEach(it => {
    const k = it.code + '|' + it.detail;
    if (!seen.has(k)) { seen.add(k); out.push(it); }
  }));
  return out;
})();

const APP = {
  user: null, sessionToken: '', version: 'V39.7 Youth Pulse Unified Pro',
  currentTheme: 'theme-youth', pendingBcsIdentityAfterPicker: false, pendingLoginRes: null,
  logoUrl: 'logo.png?v=5', sysConfig: {},
  adminIssuers: [
    { name: 'PHAN THỤY KIM NGÂN', title: 'BÍ THƯ ĐOÀN TRƯỜNG' },
    { name: 'ĐẶNG NGỌC PHÚ', title: 'PHÓ BÍ THƯ ĐOÀN TRƯỜNG' },
    { name: 'VŨ KHƯƠNG DUY', title: 'PHÓ BÍ THƯ ĐOÀN TRƯỜNG' }
  ],
  nowInfo: null, currentWeek: 'Tuần 16', currentWeekNum: 16, previousWeek: 'Tuần 15', previousWeekNum: 15,
  weeks: [], classes: [], rules: [], lockedWeeks: {}, bcsPositions: [], pendingOverwrites: [], studentsCache: {},
  activeHub: 0, h1Panel: 'h1LessonPanel', recMode: '1_TRUC_TAI_CONG',
  recCollective: false, recSelectedStudents: [], recSelectedStackChips: [], multiRuleMode: false, quickRulesFilter: 'ALL',
  pendingConfirmFn: null, actionReasonCallback: null, pendingOverwrite: null,
  laborData: null, liveRankingData: null, rankingChart: null,
  currentDrilldownClass: null, drilldownData: null, drilldownTab: 'records',
  brightStarsData: null, lessonAuditData: null, laStatusFilter: 'ALL',
  gvcnWarningsData: null, vnEduData: null, appealCandidates: [], appealStudentInfo: null, appealsList: [],
  adminUsers: [], ruleEditorChips: [], saoDoPortal: null, docsData: null,
  currentDoc: { html: '', fileName: 'Bao_Cao_CVAA' }, lastDocRequest: null, undoState: null, undoTimer: null
};

const V39 = {
  mode: 'CAM',
  targets: [], rules: [],
  studentsFlat: [], studentByCode: new Map(),
  saoDoRoster: [], saoDoCfg: { ontimeCutoff: '06:40', lateAfter: '06:45' },
  searchableRules: [], rulesByCode: new Map(),
  pinnedRules: [{ code: '2001', detail: 'Đi học trễ', diem: -2 }],
  camOverrideRule: null,
  camOvOpen: false,
  openDrawer: { Q: '', A: '', C: '' }, // Mặc định gập gọn 1 hàng nút Nhóm để tiết kiệm tối đa diện tích
  hiddenFavKeys: new Set(),
  favUsageMap: {},
  queue: [], history: [], localTrash: [],
  serverTrashCount: 0,
  soundMode: 'BOTH', // 'BOTH' | 'VIBRATE' | 'OFF'
  pinnedNoteQ: false, pinnedTextQ: '', pinnedRuleQ: null,
  pinnedNoteA: false, pinnedTextA: '', pinnedRuleA: null,
  pinnedNoteR: false, pinnedTextR: '', pinnedRuleR: null,
  multiPairsQ: [], multiPairsA: [], multiPairsR: [],
  customRecentRules: [],
  deviceId: '', bioSupported: false, bioCred: null,
  editingQueueId: '', eqTargets: [], eqRules: [],
  isSyncing: false, inFlightSave: false, lastSaveClickMs: 0,
  recentLocalCommits: new Map(),
  attSelected: new Set(),
  attRule: { code: '1007', detail: 'Nghỉ học có phép buổi sáng (SP)', diem: -2 },
  lastScannedStu: null,
  clearHistConfirmUntil: 0,
  spotLimit: 30, tgtLimit: 30, ruleLimit: 30
};

// ============================================================================
// 1. TIỆN ÍCH CỐT LÕI, PHẢN HỒI GIÁC QUAN (BÍP + RUNG), ĐỒNG HỒ & AUTO-DRAFT
// ============================================================================
function esc(s) {
  return String(s === null || s === undefined ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function normVN(str) {
  return String(str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().replace(/[^a-z0-9\/\s-]/g, ' ').replace(/\s+/g, ' ').trim();
}
function toTitleCaseVN(str) {
  return String(str || '').trim().split(/\s+/).filter(Boolean)
    .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ');
}
function getApiUrl() {
  try { const s = (localStorage.getItem(K_API) || '').trim(); if (s && s.startsWith('https://script.google.com/')) return s; } catch (e) {}
  return DEFAULT_GAS_API_URL;
}
function todayInfo() {
  const d = new Date(), p = n => String(n).padStart(2, '0');
  return { iso: `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`, vn: `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`, hhmm: `${p(d.getHours())}:${p(d.getMinutes())}` };
}
function getTodayIso() { return (APP.nowInfo && APP.nowInfo.isoDate) ? APP.nowInfo.isoDate : todayInfo().iso; }
function getThisMonthYM() { return getTodayIso().slice(0, 7); }
function getNowTimeHHMM() { return todayInfo().hhmm; }
function isoToVN(iso) { const p = String(iso || '').split('-'); return p.length === 3 ? `${p[2]}/${p[1]}/${p[0]}` : (iso || ''); }
function isoToMidMs(iso) { const p = String(iso || '').split('-'); return p.length === 3 ? new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]), 12, 0, 0).getTime() : 0; }
function vnToIsoSafe(vn) { const m = String(vn || '').match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/); return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : getTodayIso(); }
function toMins(hhmm) { const m = String(hhmm || '').match(/(\d{1,2})[:hH](\d{2})/); return m ? (Number(m[1]) * 60 + Number(m[2])) : -1; }
function findWeekLocal(isoStr) {
  const ms = isoToMidMs(isoStr || todayInfo().iso);
  const found = (APP.weeks || []).find(w => ms >= w.startMs && ms <= w.endMs);
  return found ? found.name : (APP.currentWeek || 'Tuần 16');
}
function flashFieldEl(el) {
  if (!el) return;
  el.classList.remove('v395-flash-fill');
  void el.offsetWidth;
  el.classList.add('v395-flash-fill');
}

function loadSoundModeV396() {
  try {
    const m = localStorage.getItem(K_SOUND_MODE);
    V39.soundMode = (m === 'VIBRATE' || m === 'OFF') ? m : 'BOTH';
  } catch (e) { V39.soundMode = 'BOTH'; }
}
function setSoundModeV396(mode) {
  V39.soundMode = (mode === 'VIBRATE' || mode === 'OFF') ? mode : 'BOTH';
  try { localStorage.setItem(K_SOUND_MODE, V39.soundMode); } catch (e) {}
  triggerSensoryFeedbackV396(true);
  const lbls = { BOTH: 'Âm bíp + Rung nhẹ', VIBRATE: 'Chỉ rung nhẹ (Im lặng)', OFF: 'Đã tắt âm & rung' };
  showToast('Chế độ phản hồi: ' + lbls[V39.soundMode], 'ok');
}
function triggerSensoryFeedbackV396(ok) {
  if (V39.soundMode === 'OFF') return;
  try { if (navigator.vibrate) navigator.vibrate(ok ? [35, 25, 35] : [80]); } catch (e) {}
  if (V39.soundMode === 'VIBRATE') return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const ctx = new AC(), now = ctx.currentTime;
    const playTone = (freq, start, dur, vol) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = ok ? 'sine' : 'triangle'; o.frequency.setValueAtTime(freq, start);
      g.gain.setValueAtTime(vol, start); g.gain.exponentialRampToValueAtTime(0.001, start + dur);
      o.connect(g); g.connect(ctx.destination); o.start(start); o.stop(start + dur);
    };
    if (ok) { playTone(880, now, 0.08, 0.11); playTone(1175, now + 0.075, 0.11, 0.10); }
    else { playTone(310, now, 0.14, 0.12); }
    setTimeout(() => { try { ctx.close(); } catch (e) {} }, 320);
  } catch (e) {}
}
function playVoiceConfirmBeep(ok) { triggerSensoryFeedbackV396(ok !== false); }

function updateGreetingClockV396() {
  const el = document.getElementById('homeDateWeekInfo');
  if (!el || !APP.user) return;
  const td = todayInfo();
  el.textContent = `${td.vn} - ${td.hhmm} • ${APP.currentWeek || 'Tuần 16'}`;
}

function updateTrashCountBadgeV396() {
  const total = (Number(V39.serverTrashCount) || 0) + (Array.isArray(V39.localTrash) ? V39.localTrash.length : 0);
  const wrap = document.getElementById('trashCountTopWrap'), num = document.getElementById('trashCountTop');
  if (num) num.textContent = total;
  if (wrap) wrap.classList.toggle('hidden', total <= 0);
}
function refreshServerTrashCountV396() {
  if (!APP.user || APP.user.role === 'HOC_SINH' || !navigator.onLine || !APP.sessionToken) {
    updateTrashCountBadgeV396(); return;
  }
  runServer('getTrashCountV396', [{ userRole: APP.user.role, userScope: APP.user.scope }], false, res => {
    if (res && res.success) { V39.serverTrashCount = Number(res.count) || 0; updateTrashCountBadgeV396(); }
  }, () => { updateTrashCountBadgeV396(); });
}

function saveQuickDraftV396() {
  try {
    sessionStorage.setItem(K_DRAFT_SS, JSON.stringify({
      targets: V39.targets, rules: V39.rules,
      attCls: (document.getElementById('v39AttCls') || {}).value || '',
      attSelected: Array.from(V39.attSelected || []),
      attRule: V39.attRule,
      quickNote: (document.getElementById('v39QuickNote') || {}).value || '',
      attNote: (document.getElementById('v39AttNote') || {}).value || '',
      savedAt: Date.now()
    }));
  } catch (e) {}
}
function restoreQuickDraftV396() {
  try {
    const raw = JSON.parse(sessionStorage.getItem(K_DRAFT_SS) || 'null');
    if (!raw || (Date.now() - (raw.savedAt || 0)) > 45 * 60 * 1000) return;
    if (Array.isArray(raw.targets) && raw.targets.length) { V39.targets = raw.targets; if (typeof renderV39Targets === 'function') renderV39Targets(); }
    if (Array.isArray(raw.rules) && raw.rules.length) { V39.rules = raw.rules; if (typeof renderV39Rules === 'function') renderV39Rules(); }
    if (Array.isArray(raw.attSelected) && raw.attSelected.length) {
      if (raw.attCls && document.getElementById('v39AttCls')) document.getElementById('v39AttCls').value = raw.attCls;
      V39.attSelected = new Set(raw.attSelected);
      if (raw.attRule) V39.attRule = raw.attRule;
      if (typeof renderV39AttList === 'function') renderV39AttList();
    }
    if (raw.quickNote && document.getElementById('v39QuickNote')) document.getElementById('v39QuickNote').value = raw.quickNote;
    if (raw.attNote && document.getElementById('v39AttNote')) document.getElementById('v39AttNote').value = raw.attNote;
  } catch (e) {}
}

// ============================================================================
// 2. THANH NỔI 2 GIÂY [GIỎ CHỜ | LƯU & GỬI] KHI VUỐT Ở MỌI MÀN HÌNH
// ============================================================================
let v396FloatTimer = null, v396FloatCtx = '', v396LastScrollY = 0;

function getActiveDualSaveCtxV396() {
  if (!APP.user || APP.user.role === 'HOC_SINH') return null;
  const boxes = document.querySelectorAll('.v395-dual-save[data-float-ctx]');
  for (let i = 0; i < boxes.length; i++) {
    const box = boxes[i];
    if (box.offsetParent === null) continue;
    const rect = box.getBoundingClientRect();
    const isVisible = rect.top < (window.innerHeight - 75) && rect.bottom > 70;
    if (!isVisible) return box.getAttribute('data-float-ctx');
  }
  return null;
}

function getFloatBarLabelsV396(ctx) {
  if (ctx === 'QUICK') return { t: `Nhập nhanh (${V39.targets.length} đối tượng • ${V39.rules.length} mục)`, s: 'Chọn Giỏ chờ hoặc Lưu & Gửi ngay' };
  if (ctx === 'ATT') {
    const cls = (document.getElementById('v39AttCls') || {}).value || '';
    const n = V39.attSelected ? V39.attSelected.size : 0;
    return { t: n > 0 ? `Điểm danh ${cls} (${n} HS)` : `Điểm danh Tập thể ${cls}`, s: V39.attRule ? V39.attRule.detail : 'Chọn Giỏ chờ hoặc Lưu & Gửi' };
  }
  if (ctx === 'LESSON') return { t: `Tiết học ${(document.getElementById('lesClass') || {}).value || ''}`, s: (document.getElementById('lesPreviewText') || {}).textContent || 'Xếp loại Tiết học' };
  if (ctx === 'LEAVE') return { t: `Xin về giữa buổi (${(document.getElementById('lvClass') || {}).value || ''})`, s: 'Lưu Giỏ chờ hoặc Gửi ngay' };
  if (ctx === 'REC') return { t: `Ghi nhận ${(document.getElementById('recClass') || {}).value || ''}`, s: APP.recCollective ? 'Tập thể lớp' : `${(APP.recSelectedStudents || []).length} học sinh đã chọn` };
  if (ctx === 'UNION') return { t: `Đoàn viên chung sức (${(document.getElementById('dvClass') || {}).value || ''})`, s: 'Lưu Giỏ chờ hoặc Gửi ngay' };
  return { t: 'Thao tác nhanh', s: 'Lưu Giỏ chờ hoặc Lưu & Gửi' };
}

function showV396FloatSaveBar(ctx) {
  const bar = document.getElementById('v396FloatSaveBar'); if (!bar) return;
  if (!ctx) { hideV396FloatSaveBar(); return; }
  const oldSticky = document.getElementById('mobileStickySaveBar');
  if (oldSticky) oldSticky.classList.add('hidden');
  v396FloatCtx = ctx;
  const lbl = getFloatBarLabelsV396(ctx);
  document.getElementById('v396FloatSaveTitle').textContent = lbl.t;
  document.getElementById('v396FloatSaveSub').textContent = lbl.s;
  bar.classList.add('show');
  extendV396FloatSaveBar();
}
function extendV396FloatSaveBar() {
  clearTimeout(v396FloatTimer);
  v396FloatTimer = setTimeout(() => hideV396FloatSaveBar(), 2200);
}
function hideV396FloatSaveBar() {
  clearTimeout(v396FloatTimer);
  const bar = document.getElementById('v396FloatSaveBar');
  if (bar) bar.classList.remove('show');
}
function triggerV396FloatSave(queueOnly) {
  hideV396FloatSaveBar();
  const c = v396FloatCtx;
  if (c === 'QUICK') submitV39SmartSave(queueOnly);
  else if (c === 'ATT') submitV39ClassAttSmart(queueOnly);
  else if (c === 'LESSON') { if (queueOnly) submitLessonToQueueV395(); else submitLessonForm(false); }
  else if (c === 'LEAVE') { if (queueOnly) submitEarlyLeaveToQueueV395(); else submitEarlyLeaveForm(); }
  else if (c === 'REC') { if (queueOnly) submitRecFormToQueueV395(); else submitRecForm(); }
  else if (c === 'UNION') { if (queueOnly) submitYouthUnionToQueueV395(); else submitYouthUnionForm(); }
}

window.addEventListener('scroll', () => {
  const curY = window.scrollY || window.pageYOffset || 0;
  if (Math.abs(curY - v396LastScrollY) < 10) return;
  v396LastScrollY = curY;
  const ctx = getActiveDualSaveCtxV396();
  if (ctx) showV396FloatSaveBar(ctx);
  else hideV396FloatSaveBar();
}, { passive: true });

// ============================================================================
// 3. TỰ CẬP NHẬT PWA CHỐNG LẶP, NHẬN DIỆN THIẾT BỊ & SINH TRẮC HỌC WEBAUTHN
// ============================================================================
function cleanupLegacyLocalStorageV39() {
  try {
    const oldQ = localStorage.getItem('CVA_V37_QUEUE');
    if (oldQ && !localStorage.getItem(K_QUEUE)) localStorage.setItem(K_QUEUE, oldQ);
    const oldSess = localStorage.getItem('CVA_V37_SESSION');
    if (oldSess && !localStorage.getItem(K_SESSION)) localStorage.setItem(K_SESSION, oldSess);
    ['CVA_V37_CATALOG', 'CVA_V37_HISTORY', 'CVA_V37_LASTDAY', 'CVA_V37_QUEUE', 'CVA_V37_SESSION', 'CVA_V37_API_URL', 'CVA_V38_PINNED_RULES', 'CVA_V395_AUTOSYNC']
      .forEach(k => { try { localStorage.removeItem(k); } catch (e) {} });
  } catch (e) {}
}

function togglePinEyeVisibility() {
  const inp = document.getElementById('loginPinInput'), svg = document.getElementById('pinEyeSvg');
  if (!inp || !svg) return;
  const showing = inp.type === 'text';
  inp.type = showing ? 'password' : 'text';
  svg.innerHTML = showing ? ICON_EYE_OPEN : ICON_EYE_OFF;
}

function isUserBusyEditingV395() {
  const cam = document.getElementById('cvaProCamOverlay');
  if (cam && !cam.classList.contains('hidden')) return true;
  if (V39.targets.length > 0 || V39.rules.length > 0 || V39.attSelected.size > 0) return true;
  if (APP.activeHub > 0 && APP.activeHub !== 9) return true;
  return false;
}

async function applyAppUpdateNowV395(targetBuild) {
  showLoading('Đang cập nhật lên phiên bản mới nhất...', 'Phiên đăng nhập và Giỏ chờ Offline vẫn được giữ nguyên 100%');
  try {
    const b = targetBuild || window._cvaLastRemoteBuild || '';
    if (b) sessionStorage.setItem('CVA_UPD_TRIED_BUILD', String(b));
  } catch (e) {}
  try {
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map(k => caches.delete(k)));
    }
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      for (const r of regs) {
        try { if (r.waiting) r.waiting.postMessage({ type: 'SKIP_WAITING' }); await r.unregister(); } catch (e) {}
      }
    }
  } catch (e) {}
  setTimeout(() => {
    const cleanUrl = window.location.origin + window.location.pathname + '?v=' + Date.now();
    window.location.replace(cleanUrl);
  }, 350);
}

let updateCheckInFlight = false;
async function checkAppUpdateV395(manualClick) {
  if (IS_NATIVE_GAS || updateCheckInFlight) return;
  if (!navigator.onLine) {
    if (manualClick) showToast('Đang ngoại tuyến — không thể kiểm tra bản mới lúc này.', 'warn');
    return;
  }
  updateCheckInFlight = true;
  try {
    const res = await fetch('./version.json?t=' + Date.now(), { cache: 'no-store' });
    if (!res.ok) throw new Error('no-ver');
    const info = await res.json();
    const remoteBuild = String((info && info.build) || '').trim();
    window._cvaLastRemoteBuild = remoteBuild;
    const hasNew = !!(remoteBuild && remoteBuild !== String(APP_BUILD_ID).trim());
    if (!hasNew) {
      try { sessionStorage.removeItem('CVA_UPD_TRIED_BUILD'); } catch (e) {}
      if (manualClick) showToast(`Bạn đang dùng phiên bản mới nhất (${APP_VER_SHORT})!`, 'ok');
      return;
    }
    let triedBuild = '';
    try { triedBuild = sessionStorage.getItem('CVA_UPD_TRIED_BUILD') || ''; } catch (e) {}
    if (!manualClick && triedBuild === remoteBuild) {
      const ban = document.getElementById('v395UpdateBanner');
      if (ban) ban.classList.add('hidden');
      return;
    }
    if (manualClick || !isUserBusyEditingV395()) {
      showToast(`Phát hiện bản mới ${info.version || ''} — đang tự động cập nhật...`, 'ok');
      setTimeout(() => applyAppUpdateNowV395(remoteBuild), 700);
      return;
    }
    const ban = document.getElementById('v395UpdateBanner');
    if (ban) {
      document.getElementById('v395UpdTitle').textContent = `Đã có phiên bản mới ${info.version || APP_VER_SHORT}!`;
      document.getElementById('v395UpdSub').textContent = info.summary || 'Bấm Cập nhật để nhận tính năng mới (giữ nguyên Giỏ chờ).';
      ban.classList.remove('hidden');
    }
  } catch (e) {
    if (manualClick) showToast('Không kết nối được máy chủ cập nhật — thử lại sau nhé.', 'warn');
  } finally {
    updateCheckInFlight = false;
  }
}

function openSecIdbV395() {
  return new Promise(resolve => {
    try {
      const req = indexedDB.open('cva_v395_sec', 1);
      req.onupgradeneeded = () => { try { req.result.createObjectStore('kv'); } catch (e) {} };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch (e) { resolve(null); }
  });
}

async function initDeviceIdentityV395() {
  let id = '';
  try { id = localStorage.getItem(K_DEVICE_ID) || ''; } catch (e) {}
  const db = await openSecIdbV395();
  if (!id && db) {
    id = await new Promise(res => {
      try {
        const r = db.transaction('kv', 'readonly').objectStore('kv').get('dev_id');
        r.onsuccess = () => res(r.result || ''); r.onerror = () => res('');
      } catch (e) { res(''); }
    });
  }
  if (!id) id = 'DEV-' + Date.now().toString(36).toUpperCase() + '-' + Math.random().toString(36).slice(2, 8).toUpperCase();
  V39.deviceId = id;
  try { localStorage.setItem(K_DEVICE_ID, id); } catch (e) {}
  if (db) { try { db.transaction('kv', 'readwrite').objectStore('kv').put(id, 'dev_id'); } catch (e) {} }
}

function getDeviceOwnersMapV395() {
  try { return JSON.parse(localStorage.getItem(K_DEV_OWNERS) || '{}') || {}; } catch (e) { return {}; }
}
function recordDeviceOwnerV395(scope, cleanName) {
  if (!scope || !cleanName) return;
  const map = getDeviceOwnersMapV395();
  if (!map[scope]) {
    map[scope] = cleanName;
    try { localStorage.setItem(K_DEV_OWNERS, JSON.stringify(map)); } catch (e) {}
  }
}
function checkBcsDeviceIdentityPreviewV395() {
  const warnBox = document.getElementById('bcsDeviceWarnBox');
  if (!warnBox || !APP.user || !APP.user.scope) return;
  const picked = (document.getElementById('bcsIdCustomName').value || '').trim() || (document.getElementById('bcsIdStudent').value || '').trim();
  const prev = getDeviceOwnersMapV395()[APP.user.scope] || '';
  if (prev && picked && normVN(prev) !== normVN(picked)) {
    warnBox.classList.remove('hidden');
    warnBox.innerHTML = `<b>Cảnh báo thiết bị:</b> Máy này trước đó định danh là <b>${esc(prev)}</b>. Nếu bạn tiếp tục chọn tên <b>${esc(picked)}</b>, hệ thống sẽ tự động ghi nhật ký và gửi báo cáo bảo mật về Admin Đoàn trường!`;
  } else {
    warnBox.classList.add('hidden');
  }
}

// Sinh trắc học WebAuthn
function bufToB64UrlV396(buf) {
  const bytes = new Uint8Array(buf); let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function b64UrlToBufV396(b64) {
  const s = atob(String(b64).replace(/-/g, '+').replace(/_/g, '/'));
  const arr = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) arr[i] = s.charCodeAt(i);
  return arr;
}
function loadStoredBioCredV396() {
  try { V39.bioCred = JSON.parse(localStorage.getItem(K_BIO_CRED) || 'null'); } catch (e) { V39.bioCred = null; }
}
async function initBiometricAvailabilityV396() {
  loadStoredBioCredV396();
  try {
    V39.bioSupported = !!(window.PublicKeyCredential && typeof PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable === 'function'
      && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable());
  } catch (e) { V39.bioSupported = false; }
  refreshBiometricButtonsV396();
}
function refreshBiometricButtonsV396() {
  const loginBtn = document.getElementById('btnBioLoginV396');
  const loginLbl = document.getElementById('btnBioLoginLblV396');
  const hasCred = !!(V39.bioCred && V39.bioCred.credId);
  if (loginBtn) {
    loginBtn.classList.toggle('hidden', !(V39.bioSupported && hasCred));
    if (loginLbl && hasCred) loginLbl.textContent = `Vân tay / Khuôn mặt (${V39.bioCred.userName || 'Đã lưu'})`;
  }
  const hub6Btn = document.getElementById('btnBioSetupInHub6');
  if (hub6Btn) {
    const canUse = V39.bioSupported && APP.user && APP.user.role !== 'HOC_SINH';
    hub6Btn.classList.toggle('hidden', !canUse);
    if (canUse) {
      const sameUser = hasCred && normVN(V39.bioCred.userName) === normVN(APP.user.name);
      hub6Btn.textContent = sameUser ? 'Tắt Vân tay / Khuôn mặt' : 'Bật Vân tay / Khuôn mặt';
    }
  }
  const devBox = document.getElementById('v396DeviceInfoBox');
  if (devBox && APP.user) {
    const owners = getDeviceOwnersMapV395();
    const ownerList = Object.keys(owners).map(k => `${k}: ${owners[k]}`).join(' • ');
    devBox.innerHTML = `<b>Định danh Thiết bị (Chống mạo danh):</b> <code>${esc(V39.deviceId || '---')}</code>` +
      `<div class="text-muted mt-1" style="font-size:11.5px;">Sinh trắc học trên máy: <b>${V39.bioSupported ? (hasCred ? ('Đã bật cho ' + esc(V39.bioCred.userName)) : 'Sẵn sàng kích hoạt') : 'Thiết bị không hỗ trợ'}</b>${ownerList ? (' • Đã gắn máy: ' + esc(ownerList)) : ''}</div>`;
  }
}

async function toggleBiometricSetupV396() {
  if (!V39.bioSupported || !APP.user || APP.user.role === 'HOC_SINH') {
    showToast('Thiết bị hoặc tài khoản này không hỗ trợ đăng nhập sinh trắc học.', 'warn'); return;
  }
  if (V39.bioCred && normVN(V39.bioCred.userName) === normVN(APP.user.name)) {
    const oldCred = V39.bioCred.credId;
    localStorage.removeItem(K_BIO_CRED); V39.bioCred = null;
    refreshBiometricButtonsV396();
    runServer('revokeBiometricCredV396', [{ credId: oldCred, userRole: APP.user.role }], false);
    showToast('Đã tắt đăng nhập Sinh trắc học trên thiết bị này.', 'ok');
    return;
  }
  try {
    const challenge = crypto.getRandomValues(new Uint8Array(32));
    const userIdBytes = new TextEncoder().encode((V39.deviceId || 'CVA') + ':' + APP.user.name).slice(0, 64);
    const cred = await navigator.credentials.create({
      publicKey: {
        challenge,
        rp: { name: 'Thi Đua Chi Đoàn THPT Chu Văn An A', id: window.location.hostname },
        user: { id: userIdBytes, name: APP.user.name, displayName: APP.user.name },
        pubKeyCredParams: [{ alg: -7, type: 'public-key' }, { alg: -257, type: 'public-key' }],
        authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required' },
        timeout: 60000
      }
    });
    if (!cred || !cred.rawId) throw new Error('Đã hủy xác thực.');
    const credId = bufToB64UrlV396(cred.rawId);
    runServer('registerBiometricCredV396', [{
      credId, deviceId: V39.deviceId, userName: APP.user.name,
      userRole: APP.user.role, userScope: APP.user.scope || 'ALL',
      userAgent: navigator.userAgent || ''
    }], 'Đang liên kết khóa Sinh trắc học...', res => {
      if (res && res.success) {
        V39.bioCred = { credId, userName: APP.user.name, userRole: APP.user.role, createdAt: Date.now() };
        try { localStorage.setItem(K_BIO_CRED, JSON.stringify(V39.bioCred)); } catch (e) {}
        triggerSensoryFeedbackV396(true);
        refreshBiometricButtonsV396();
        showToast(res.deviceWarning || res.message || 'Đã bật Vân tay / Khuôn mặt thành công!', res.deviceWarning ? 'warn' : 'ok');
      } else {
        showToast((res && res.message) || 'Không thể lưu khóa sinh trắc học.', 'err');
      }
    });
  } catch (e) {
    showToast('Chưa kích hoạt được sinh trắc học: ' + (e && e.message ? e.message : 'Bạn đã hủy thao tác.'), 'warn');
  }
}

async function doBiometricLoginV396() {
  loadStoredBioCredV396();
  if (!V39.bioSupported || !V39.bioCred || !V39.bioCred.credId) {
    showToast('Chưa kích hoạt sinh trắc học — hãy đăng nhập bằng mật khẩu.', 'warn'); return;
  }
  try {
    const challenge = crypto.getRandomValues(new Uint8Array(32));
    const assertion = await navigator.credentials.get({
      publicKey: {
        challenge,
        rpId: window.location.hostname,
        allowCredentials: [{ id: b64UrlToBufV396(V39.bioCred.credId), type: 'public-key' }],
        userVerification: 'required',
        timeout: 60000
      }
    });
    if (!assertion) return;
    runServer('verifyBiometricLoginV396', [{ credId: V39.bioCred.credId, deviceId: V39.deviceId }], 'Đang xác thực Vân tay / Khuôn mặt...', res => {
      if (!res || !res.success) {
        document.getElementById('loginMsg').textContent = (res && res.message) || 'Xác thực sinh trắc học không thành công.';
        return;
      }
      triggerSensoryFeedbackV396(true);
      applyLoginPayload(res);
      document.getElementById('loginScreen').classList.add('hidden');
      document.getElementById('appShell').classList.remove('hidden');
      APP.pendingBcsIdentityAfterPicker = !!res.needsIdentity;
      openThemePicker(true);
    });
  } catch (e) {
    showToast('Đã hủy xác thực vân tay / khuôn mặt.', 'warn');
  }
}

// ============================================================================
// 4. GIAO DIỆN 6 CHỦ ĐỀ, MODAL & CỔNG RPC TRỰC TIẾP HMAC-SHA256
// ============================================================================
function ensureLazyThemeFontV35(themeCls) {
  const url = LAZY_FONT_URLS_V35[themeCls];
  if (!url || LOADED_FONTS_V35[themeCls]) return;
  LOADED_FONTS_V35[themeCls] = true;
  const link = document.createElement('link'); link.rel = 'stylesheet'; link.href = url;
  document.head.appendChild(link);
}
function setAppTheme(themeClass, announceToast) {
  const cls = THEME_LIST_V335.indexOf(themeClass) >= 0 ? themeClass : 'theme-youth';
  ensureLazyThemeFontV35(cls);
  APP.currentTheme = cls;
  THEME_LIST_V335.forEach(t => document.body.classList.remove(t));
  document.body.classList.add(cls);
  document.querySelectorAll('.theme-dot').forEach(d => d.classList.toggle('active', d.getAttribute('data-theme') === cls));
  document.querySelectorAll('.tp-card').forEach(c => c.classList.toggle('active', c.getAttribute('data-tp') === cls));
  try {
    localStorage.setItem(K_THEME, cls);
    if (announceToast) localStorage.setItem(K_THEME_OK, '1');
    const mc = document.querySelector('meta[name="theme-color"]');
    if (mc) mc.setAttribute('content', THEME_META_COLORS[cls] || '#2563EB');
  } catch (e) {}
  if (APP.liveRankingData && typeof updateRankingChartThemeSmooth === 'function') { try { updateRankingChartThemeSmooth(); } catch (e) {} }
  if (announceToast) showToast('Đã chuyển giao diện: ' + (THEME_NAMES_V335[cls] || cls), 'ok');
}
function openThemePicker(isPostLogin) {
  let alreadyPicked = false;
  try { alreadyPicked = localStorage.getItem(K_THEME_OK) === '1'; } catch (e) {}
  if (isPostLogin && alreadyPicked) { confirmThemePickerSelection(); return; }
  const badge = document.getElementById('tpWelcomeBadge');
  if (badge && APP.user) badge.textContent = isPostLogin ? ('Xin chào, ' + APP.user.name + ' • ' + APP.currentWeek) : ('Đổi giao diện • ' + APP.user.name);
  document.querySelectorAll('.tp-card').forEach(c => c.classList.toggle('active', c.getAttribute('data-tp') === APP.currentTheme));
  const ov = document.getElementById('themePickerOverlay'); ov.classList.remove('hidden'); ov.scrollTop = 0;
  updateDockVisibility();
}
function previewThemeInPicker(themeClass) { setAppTheme(themeClass, false); }
function confirmThemePickerSelection() {
  try { localStorage.setItem(K_THEME_OK, '1'); } catch (e) {}
  document.getElementById('themePickerOverlay').classList.add('hidden');
  document.getElementById('appShell').classList.remove('hidden');
  updateDockVisibility();
  if (APP.pendingBcsIdentityAfterPicker && APP.pendingLoginRes) {
    APP.pendingBcsIdentityAfterPicker = false;
    openBcsIdentityModalWithData(APP.pendingLoginRes.classStudents || [], false);
  }
  showSearchCoachmarkOnce();
}

function showLoading(msg, sub) {
  document.getElementById('loadingText').textContent = msg || 'Đang xử lý dữ liệu...';
  document.getElementById('loadingSubText').textContent = sub || 'Chạm bất kỳ đâu để ẩn và tiếp tục thao tác (vẫn chạy ngầm)';
  document.getElementById('loadingOverlay').classList.remove('hidden');
}
function hideLoading() { document.getElementById('loadingOverlay').classList.add('hidden'); }
function showToast(msg, type) {
  const box = document.getElementById('toastBox'); if (!box) return;
  const item = document.createElement('div');
  item.className = 'toast-item ' + (type === 'err' ? 'toast-err' : (type === 'warn' ? 'toast-warn' : 'toast-ok'));
  item.innerHTML = `<span style="flex:1;">${esc(msg)}</span><span style="cursor:pointer;font-weight:800;padding-left:6px;" onclick="this.parentElement.remove()">✕</span>`;
  box.appendChild(item);
  setTimeout(() => { if (item.parentElement) item.remove(); }, 4500);
}
function openModal(id) { const el = document.getElementById(id); if (el) el.classList.remove('hidden'); }
function closeModal(id) { const el = document.getElementById(id); if (el) el.classList.add('hidden'); }

function openActionReasonModal(opts) {
  document.getElementById('arTitle').textContent = (opts && opts.title) || 'Xác nhận thao tác';
  document.getElementById('arMessage').innerHTML = (opts && opts.message) || '';
  document.getElementById('arLabel').textContent = (opts && opts.label) || 'Ghi chú / Lý do';
  const inp = document.getElementById('arInput');
  inp.value = (opts && opts.defaultVal) || '';
  inp.placeholder = (opts && opts.placeholder) || 'Nhập nội dung (tùy chọn)...';
  document.getElementById('arConfirmBtn').textContent = (opts && opts.btnText) || 'Xác nhận';
  APP.actionReasonCallback = (opts && opts.onConfirm) || null;
  openModal('modalActionReason');
}
function executeActionReasonModal() {
  const val = document.getElementById('arInput').value.trim();
  const cb = APP.actionReasonCallback; APP.actionReasonCallback = null;
  closeModal('modalActionReason');
  if (cb) cb(val);
}
function openFinalConfirm(title, bodyHtml, callback) {
  document.getElementById('fcTitle').textContent = title || 'Xác nhận trước khi lưu';
  document.getElementById('fcBody').innerHTML = bodyHtml;
  APP.pendingConfirmFn = callback;
  openModal('modalFinalConfirm');
}
function executeFinalConfirm() {
  const fn = APP.pendingConfirmFn; APP.pendingConfirmFn = null;
  closeModal('modalFinalConfirm');
  if (fn) fn();
}
function onGenericPeriodChange(p) {
  const val = document.getElementById(p + 'Period').value;
  const tg = (id, show) => { const el = document.getElementById(id); if (el) el.classList.toggle('hidden', !show); };
  tg(p + 'Week', val === 'WEEK'); tg(p + 'CompareW', val === 'WEEK');
  tg(p + 'Date', val === 'DAY'); tg(p + 'Month', val === 'MONTH');
  tg(p + 'FromW', val === 'RANGE'); tg(p + 'ToW', val === 'RANGE');
}

const READ_ONLY_FNS = new Set([
  'getOfflineCatalogV39', 'getSaoDoRosterV39',
  'getStudentsByClass', 'getLiveRankingForChartAndTable', 'getClassDrilldownDetail',
  'getWhereAreYouAndBrightStars', 'getProgressComparisonData', 'getLessonAuditOnlyV29',
  'getBcsWorkloadOnlyV29', 'getDailyReportData', 'getGvcnWarningCandidates',
  'getStudentAttendanceSummaryV32', 'exportVnEduSyncDataV29', 'getAppealCandidatesV29',
  'getAppealRequestsV29', 'getSaoDoAndDutyPortalV31', 'getSaoDoAttendancePortalV352',
  'getSaoDoAttendanceReportV352', 'getSaoDoDutyScheduleConfigV352', 'getRegulationsAndDocsV32',
  'getCompactSearchIndexV34', 'quickSpotlightLookupV34', 'getWeeklyLessonContext',
  'getLaborGloryCandidates', 'getAdminUsersList', 'getUserActivityLogsForAdmin',
  'getAcademicYearManagementV31', 'getManualWeek1To9ForEditor', 'refreshSessionStateV37',
  'consumeAutoCleanReportV351', 'getTrashBinItemsV395', 'getDeviceSecurityAlertsV395',
  'omniSearchServerV395', 'omniSearchServerV396', 'getTrashCountV396'
]);

const bgLoadState = { fg: 0, bg: 0, msg: 'Đang tải...', dismissed: false };
function syncLoadUI() {
  const ov = document.getElementById('loadingOverlay'), pill = document.getElementById('v39BgPill');
  const tEl = document.getElementById('loadingText');
  if (pill) pill.classList.add('hidden');
  if (bgLoadState.fg + bgLoadState.bg <= 0) {
    bgLoadState.fg = 0; bgLoadState.bg = 0; bgLoadState.dismissed = false;
    if (ov) ov.classList.add('hidden');
    return;
  }
  if (!bgLoadState.dismissed && ov) {
    if (tEl && bgLoadState.msg) tEl.textContent = bgLoadState.msg;
    ov.classList.remove('hidden');
  }
}

function runServer(fnName, args, loadingMsg, onSuccess, onFail) {
  const showAny = loadingMsg !== false, isBg = READ_ONLY_FNS.has(fnName);
  if (IS_NATIVE_GAS) {
    if (showAny) { bgLoadState.msg = loadingMsg || 'Đang xử lý...'; if (isBg) bgLoadState.bg++; else { bgLoadState.fg++; bgLoadState.dismissed = false; showLoading(bgLoadState.msg); } syncLoadUI(); }
    const done = () => { if (!showAny) return; if (isBg) bgLoadState.bg--; else bgLoadState.fg--; syncLoadUI(); };
    try {
      google.script.run.withSuccessHandler(res => { done(); if (onSuccess) onSuccess(res); })
        .withFailureHandler(err => { done(); showToast('Lỗi: ' + ((err && err.message) || err), 'err'); if (onFail) onFail(err); })[fnName].apply(null, args || []);
    } catch (ex) { done(); showToast('Lỗi gọi hàm: ' + ex.message, 'err'); }
    return;
  }
  if (!navigator.onLine) {
    if (showAny) showToast('Đang ngoại tuyến — thao tác sẽ lưu vào Giỏ chờ!', 'warn');
    if (onFail) onFail(new Error('OFFLINE'));
    return;
  }
  if (showAny) { bgLoadState.msg = loadingMsg || 'Đang xử lý...'; if (isBg) bgLoadState.bg++; else { bgLoadState.fg++; bgLoadState.dismissed = false; showLoading(bgLoadState.msg); } syncLoadUI(); }
  const done = () => { if (!showAny) return; if (isBg) bgLoadState.bg--; else bgLoadState.fg--; syncLoadUI(); };
  const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), 35000);
  fetch(getApiUrl(), {
    method: 'POST', credentials: 'omit', redirect: 'follow', cache: 'no-store',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ rpc: fnName, args: args || [], token: APP.sessionToken || '', deviceId: V39.deviceId || '' }),
    signal: ctrl.signal
  })
    .then(r => {
      clearTimeout(timer);
      if ((r.headers.get('content-type') || '').toLowerCase().indexOf('text/html') >= 0) throw new Error('Máy chủ trả về trang HTML (thường do mở trong Zalo, chưa đăng nhập Google hoặc lỗi quyền triển khai Apps Script).');
      return r.json();
    })
    .then(res => {
      done();
      if (res && res.error && !res.message) res.message = res.error;
      if (res && res.authExpired) {
        localStorage.removeItem(K_SESSION); APP.sessionToken = '';
        showToast(res.message || 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.', 'warn');
        if (onFail) onFail(new Error('AUTH_EXPIRED'));
        doLogout(true); return;
      }
      if ((fnName === 'verifyPinLogin' || fnName === 'verifyBiometricLoginV396') && res && res.success) {
        APP.sessionToken = res.sessionToken || '';
        saveSessionLocally(res);
        setTimeout(() => syncOfflineCatalogV39(true), 200);
      }
      if (onSuccess) onSuccess(res);
    })
    .catch(err => {
      clearTimeout(timer); done();
      if (showAny) showToast((err && err.name === 'AbortError') ? 'Mạng chậm quá 35 giây — thử lại nhé!' : ((err && err.message) || 'Lỗi kết nối'), 'err');
      if (onFail) onFail(err);
    });
}

function fetchStudentsCached(cls, cb) {
  if (!cls) { if (cb) cb([]); return; }
  if (APP.studentsCache[cls] && APP.studentsCache[cls].length) { if (cb) cb(APP.studentsCache[cls]); return; }
  const fromFlat = V39.studentsFlat.filter(s => s.lop === cls);
  if (fromFlat.length) {
    APP.studentsCache[cls] = fromFlat.map((s, i) => ({ stt: i + 1, maHS: s.maHS, hoTen: s.hoTen, ngaySinh: s.ngaySinh || '' }));
    if (cb) cb(APP.studentsCache[cls]); return;
  }
  runServer('getStudentsByClass', [cls], false, res => {
    const list = (res && res.students) ? res.students : [];
    if (list.length) APP.studentsCache[cls] = list;
    if (cb) cb(list);
  }, () => { if (cb) cb([]); });
}

// ============================================================================
// 5. LẬP CHỈ MỤC ĐỦ 25 LỚP (A–E), LỖI CON NGUYÊN TỬ & SỬA CHÍNH TẢ POST-ASR
// ============================================================================
function loadCustomRecentRulesV396() {
  try {
    const arr = JSON.parse(localStorage.getItem(K_CUSTOM_RULES) || '[]');
    V39.customRecentRules = Array.isArray(arr) ? arr.slice(0, 8) : [];
  } catch (e) { V39.customRecentRules = []; }
}
function saveCustomRecentRuleV396() { /* V40.3: Tắt tạo thẻ rác "Mới tạo" */ }
function renderCustomRecentChipsV396() {
  try { localStorage.removeItem(K_CUSTOM_RULES); } catch (e) {}
  const box = document.getElementById('v396CustomRecentQ');
  if (box) { box.innerHTML = ''; box.classList.add('hidden'); }
}
function pickCustomRecentRuleV396(idx) {
  const r = (V39.customRecentRules || [])[idx]; if (!r) return;
  if (typeof addV39Rule === 'function') addV39Rule(Object.assign({}, r));
  triggerSensoryFeedbackV396(true);
}

// Tự nhớ thói quen và ẩn/hiện thẻ trong nhóm ★ Hay dùng
function loadFavPrefsV397() {
  try {
    const hid = JSON.parse(localStorage.getItem(K_HIDDEN_FAVS) || '[]');
    V39.hiddenFavKeys = new Set(Array.isArray(hid) ? hid : []);
  } catch (e) { V39.hiddenFavKeys = new Set(); }
  try {
    V39.favUsageMap = JSON.parse(localStorage.getItem(K_FAV_USAGE) || '{}') || {};
  } catch (e) { V39.favUsageMap = {}; }
}
function recordFavUsageV397(ruleObj) {
  if (!ruleObj || !ruleObj.code || !ruleObj.detail) return;
  const key = ruleObj.code + '|' + normVN(ruleObj.detail);
  V39.favUsageMap[key] = (Number(V39.favUsageMap[key]) || 0) + 1;
  try { localStorage.setItem(K_FAV_USAGE, JSON.stringify(V39.favUsageMap)); } catch (e) {}
}

const VN_ASR_SPELL_MAP_V396 = [
  [/\bbản tên\b/gi, 'bảng tên'], [/\bbảng tênh\b/gi, 'bảng tên'],
  [/\bcài qua\b/gi, 'cài quai'], [/\bcài quay\b/gi, 'cài quai'],
  [/\bnón bảo hiểm\b/gi, 'mũ bảo hiểm'], [/\bsơ vinh\b/gi, 'sơ vin'], [/\bsơ bin\b/gi, 'sơ vin'],
  [/\bnghỉ vụ\b/gi, 'nghĩa vụ'], [/\bnghĩa vự\b/gi, 'nghĩa vụ'],
  [/\bnhặt của dơi\b/gi, 'nhặt của rơi'], [/\bgiầy\b/gi, 'giày'], [/\bdép lào\b/gi, 'dép lê'],
  [/\bsài điện thoại\b/gi, 'sử dụng điện thoại'], [/\bxài điện thoại\b/gi, 'sử dụng điện thoại'], [/\bđiện thoai\b/gi, 'điện thoại'],
  [/\bđi học chở\b/gi, 'đi học trễ'], [/\bđi trẻ\b/gi, 'đi trễ'], [/\bđi mượn\b/gi, 'đi muộn'],
  [/\bbông tay\b/gi, 'bông tai'], [/\bkhuyên tay\b/gi, 'khuyên tai'],
  [/\báo khoát\b/gi, 'áo khoác'], [/\báo phát\b/gi, 'áo khoác'], [/\bquần loe\b/gi, 'quần ống loe'],
  [/\bchửi thể\b/gi, 'chửi thề'], [/\bnói tực\b/gi, 'nói tục'],
  [/\btrốn tiếp\b/gi, 'trốn tiết'], [/\bbỏ tiếp\b/gi, 'bỏ tiết'],
  [/\bkhông phếp\b/gi, 'không phép'], [/\bcó phếp\b/gi, 'có phép'], [/\bvệ sinh dơ\b/gi, 'vệ sinh bẩn']
];

function correctVietnamesePostAsrV396(raw) {
  let s = String(raw || '').replace(/\s+/g, ' ').trim();
  if (!s) return '';
  VN_ASR_SPELL_MAP_V396.forEach(([re, rep]) => { s = s.replace(re, rep); });
  s = s.replace(/(^|\s)[tđcàờừ](\s|$)/gi, ' ').replace(/\s+/g, ' ').trim();
  if (!s) return '';
  return s.charAt(0).toUpperCase() + s.slice(1);
}

// Lọc tạp âm & chuẩn hóa đủ 25 lớp A, B, C, D, E (kể cả đọc "mười đê một" / "10 e 1")
function stripAsrNoiseTokensV396(raw) {
  let s = String(raw || '').trim();
  // Đổi cách đọc tiếng Việt của chữ cái khối lớp cạnh số 10/11/12
  const gradeWords = [
    ['mười hai', '12'], ['muoi hai', '12'],
    ['mười một', '11'], ['muoi mot', '11'],
    ['mười', '10'], ['muoi', '10']
  ];
  const letterMap = { 'a': 'A', 'b': 'B', 'bê': 'B', 'be': 'B', 'c': 'C', 'xê': 'C', 'xe': 'C', 'd': 'D', 'đê': 'D', 'de': 'D', 'đ': 'D', 'e': 'E', 'ê': 'E' };
  const digitMap = { 'một': '1', 'mot': '1', 'hai': '2', 'ba': '3', 'bốn': '4', 'bon': '4', 'tư': '4', 'tu': '4' };
  gradeWords.forEach(([gw, gn]) => {
    s = s.replace(new RegExp('\\b' + gw + '\\s*(a|b|bê|be|c|xê|xe|d|đê|de|đ|e|ê)\\s*([1-4]|một|mot|hai|ba|bốn|bon|tư|tu)\\b', 'gi'), (_, l, d) => {
      const L = letterMap[l.toLowerCase()] || l.toUpperCase();
      const D = digitMap[d.toLowerCase()] || d;
      return gn + L + D;
    });
  });
  s = s.replace(/\b(10|11|12)\s*(a|b|bê|be|c|xê|xe|d|đê|de|đ|e|ê)\s*([1-4]|một|mot|hai|ba|bốn|bon|tư|tu)\b/gi, (_, g, l, d) => {
    const L = letterMap[l.toLowerCase()] || l.toUpperCase();
    const D = digitMap[d.toLowerCase()] || d;
    return g + L + D;
  });
  VN_ASR_SPELL_MAP_V396.forEach(([re, rep]) => { s = s.replace(re, rep); });
  s = s.replace(/(^|\s)(t|ờ|à|ừ|ơ|ê|hả|nha|nhé|ạ)(?=\s|$|[.,;])/gi, ' ').replace(/\s+/g, ' ').trim();
  return s;
}

function phoneticNormV396(str) {
  return normVN(str)
    .replace(/y\b/g, 'i').replace(/uy/g, 'ui').replace(/qu/g, 'k')
    .replace(/\b(gi|r|d)/g, 'z').replace(/\b(tr|ch)/g, 'c').replace(/\b(s|x)/g, 's');
}

function buildLocalIndexes(cat) {
  const flat = [];
  const byCode = new Map();
  const gvcnMap = {};
  (APP.classes || []).forEach(c => { gvcnMap[c.lop] = c.gvcn || ''; });

  const byClsMap = (cat && (cat.studentsByClass || cat.classes)) || null;
  if (byClsMap) {
    Object.keys(byClsMap).forEach(cls => {
      const arr = byClsMap[cls] || [];
      if (arr.length && (!APP.studentsCache[cls] || !APP.studentsCache[cls].length)) {
        APP.studentsCache[cls] = arr.map((s, i) => ({ stt: i + 1, maHS: String(s.maHS || s.id || '').trim(), hoTen: String(s.hoTen || s.name || '').trim(), ngaySinh: String(s.ngaySinh || s.dob || '').trim() }));
      }
      arr.forEach(s => {
        const ma = String(s.maHS || s.id || '').trim();
        const name = String(s.hoTen || s.name || '').trim();
        const dob = String(s.ngaySinh || s.dob || '').trim();
        if (!name) return;
        const item = {
          lop: cls, grade: cls.slice(0, 2), maHS: ma, hoTen: name, ngaySinh: dob,
          gvcn: gvcnMap[cls] || '',
          normName: normVN(name),
          phonName: phoneticNormV396(name),
          last4: ma.slice(-4),
          tokens: normVN(name).split(' ').filter(Boolean)
        };
        flat.push(item);
        if (ma) byCode.set(ma, item);
      });
    });
  } else {
    Object.keys(APP.studentsCache || {}).forEach(cls => {
      (APP.studentsCache[cls] || []).forEach(s => {
        const ma = String(s.maHS || '').trim(), name = String(s.hoTen || '').trim();
        if (!name) return;
        const item = {
          lop: cls, grade: cls.slice(0, 2), maHS: ma, hoTen: name, ngaySinh: s.ngaySinh || '',
          gvcn: gvcnMap[cls] || '', normName: normVN(name), phonName: phoneticNormV396(name),
          last4: ma.slice(-4), tokens: normVN(name).split(' ').filter(Boolean)
        };
        flat.push(item);
        if (ma) byCode.set(ma, item);
      });
    });
  }
  V39.studentsFlat = flat;
  V39.studentByCode = byCode;
  if (cat && Array.isArray(cat.saoDoRoster) && cat.saoDoRoster.length) V39.saoDoRoster = cat.saoDoRoster;
  if (cat && (cat.saoDoScheduleConfig || cat.saoDoCfg)) V39.saoDoCfg = cat.saoDoScheduleConfig || cat.saoDoCfg;

  const sr = [], rMap = new Map(), seenKey = new Set();
  const rulesSrc = (APP.rules && APP.rules.length) ? APP.rules : ((cat && cat.rules) || []);
  rulesSrc.forEach(r => {
    const code = String(r.ma || '').trim(); if (!code) return;
    const diem = Number(r.diem) || 0;
    const syns = (RULE_SYNONYMS_V39[code] || []).join(' ');
    const goiY = Array.isArray(r.goiY) ? r.goiY.filter(Boolean) : (Array.isArray(r.chiTietGoiY) ? r.chiTietGoiY.filter(Boolean) : []);
    const hasSub = goiY.length > 0;
    rMap.set(code, r);

    goiY.forEach(sub => {
      const subClean = String(sub).trim(); if (!subClean) return;
      const k = code + '|' + normVN(subClean);
      if (seenKey.has(k)) return; seenKey.add(k);
      sr.push({
        code, detail: subClean, diem, nhom: r.nhom || '', kyHieu: r.kyHieu || '',
        isAtomic: true, isParentComposite: false,
        searchBlob: normVN(`${code} ${r.kyHieu || ''} ${subClean} ${r.nhom || ''} ${syns}`),
        detailNorm: normVN(subClean)
      });
    });

    const tenClean = String(r.ten || '').trim();
    const kMain = code + '|' + normVN(tenClean);
    if (tenClean && !seenKey.has(kMain)) {
      seenKey.add(kMain);
      const isComposite = hasSub && (tenClean.indexOf(';') >= 0 || tenClean.length > 52);
      sr.push({
        code, detail: tenClean, diem, nhom: r.nhom || '', kyHieu: r.kyHieu || '',
        isAtomic: !isComposite, isParentComposite: isComposite,
        searchBlob: normVN(`${code} ${r.kyHieu || ''} ${tenClean} ${r.nhom || ''} ${syns}`),
        detailNorm: normVN(tenClean)
      });
    }
  });

  QUICK_RULE_CHIPS_V39.forEach(q => {
    const k = q.code + '|' + normVN(q.detail);
    if (seenKey.has(k)) return; seenKey.add(k);
    const parent = rMap.get(q.code);
    const diem = parent ? (Number(parent.diem) || 0) : (q.defPts !== undefined ? q.defPts : -2);
    const syns = (RULE_SYNONYMS_V39[q.code] || []).join(' ');
    sr.push({
      code: q.code, detail: q.detail, diem, nhom: (parent && parent.nhom) || '',
      isAtomic: true, isParentComposite: false,
      searchBlob: normVN(`${q.code} ${q.detail} ${q.short} ${syns}`),
      detailNorm: normVN(q.detail)
    });
  });

  V39.searchableRules = sr;
  V39.rulesByCode = rMap;
  const catBtn = document.getElementById('v39CatStatus');
  if (catBtn) catBtn.textContent = flat.length ? `${flat.length} HS` : 'Nạp DS';
}

function searchStudentsSmartV39(query, limit) {
  const max = limit || 30;
  const cleaned = stripAsrNoiseTokensV396(query);
  const qNorm = normVN(cleaned);
  if (!qNorm) return { items: [], total: 0 };

  const clsMatch = cleaned.match(CLS_RE_ONE_V397);
  const clsFilter = clsMatch ? clsMatch[0].toUpperCase() : '';
  const gradeMatch = !clsFilter ? qNorm.match(/\b(?:khoi\s*)?(10|11|12)\b/) : null;
  const gradeFilter = gradeMatch ? gradeMatch[1] : '';
  const digitsMatch = qNorm.match(/\b\d{4,10}\b/);
  const digits = digitsMatch ? digitsMatch[0] : '';

  const nameTokens = qNorm
    .replace(CLS_RE_ALL_V397, ' ')
    .replace(/\b(?:khoi\s*)?(10|11|12)\b/g, ' ')
    .replace(/\b\d{4,10}\b/g, ' ')
    .replace(/\b(lop|chi doan|em|ban|hoc sinh)\b/g, ' ')
    .trim().split(/\s+/).filter(Boolean);
  const namePhonTokens = nameTokens.map(phoneticNormV396);

  const scored = [];
  for (let i = 0; i < V39.studentsFlat.length; i++) {
    const s = V39.studentsFlat[i];
    if (clsFilter && s.lop !== clsFilter) continue;
    if (gradeFilter && s.grade !== gradeFilter) continue;
    let sc = 0;

    if (digits) {
      if (s.maHS === digits) sc += 200;
      else if (s.last4 === digits) sc += 160;
      else if (s.maHS.endsWith(digits)) sc += 140;
      else if (s.maHS.indexOf(digits) >= 0) sc += 90;
      else continue;
    }

    if (nameTokens.length) {
      let ok = true;
      const lastWord = s.tokens[s.tokens.length - 1] || '';
      const lastPhon = phoneticNormV396(lastWord);
      for (let t = 0; t < nameTokens.length; t++) {
        const tk = nameTokens[t], ptk = namePhonTokens[t];
        if (s.tokens.indexOf(tk) >= 0) {
          sc += (tk === lastWord) ? 75 : 42;
        } else if (s.normName.indexOf(tk) >= 0) {
          sc += 28;
        } else if (ptk.length >= 2 && (lastPhon === ptk || s.phonName.indexOf(ptk) >= 0)) {
          sc += (lastPhon === ptk) ? 62 : 26;
        } else {
          ok = false; break;
        }
      }
      if (!ok) continue;
      if (s.normName === nameTokens.join(' ')) sc += 120;
      else if (s.normName.endsWith(' ' + nameTokens.join(' '))) sc += 85;
    } else {
      if (clsFilter) sc += 60;
      else if (gradeFilter) sc += 30;
    }

    if (clsFilter && s.lop === clsFilter) sc += 35;
    if (sc > 0) scored.push({ s, sc });
  }

  scored.sort((a, b) => (b.sc - a.sc) || a.s.lop.localeCompare(b.s.lop) || a.s.hoTen.localeCompare(b.s.hoTen, 'vi'));
  return { items: scored.slice(0, max).map(x => x.s), total: scored.length };
}

function searchRulesSmartV39(query, limit) {
  const max = limit || 30;
  const cleaned = correctVietnamesePostAsrV396(query);
  const qNorm = normVN(cleaned);
  if (!qNorm || qNorm === 'tat ca' || qNorm === 'all') {
    const cleanAll = V39.searchableRules.filter(r => !r.isParentComposite);
    return { items: cleanAll.slice(0, max), total: cleanAll.length };
  }
  const wantPlus = /\b(cong|thuong|khen|tot)\b/.test(qNorm);
  const wantMinus = /\b(tru|phat|vi pham)\b/.test(qNorm);
  const tokens = qNorm.replace(/\b(loi|muc|diem|bi|mac)\b/g, ' ').trim().split(/\s+/).filter(Boolean);
  const atomicHit = ATOMIC_SEMANTIC_RULES_V396.find(a => a.re.test(qNorm));

  const scored = [];
  V39.searchableRules.forEach(r => {
    if (wantPlus && !tokens.length && r.diem <= 0) return;
    if (wantMinus && !tokens.length && r.diem >= 0) return;

    let sc = 0;
    if (r.code === qNorm) sc += 180;
    if (r.detailNorm === qNorm) sc += 200;
    else if (r.detailNorm.indexOf(qNorm) >= 0) sc += 130;
    else if (r.searchBlob.indexOf(qNorm) >= 0) sc += 75;

    let matchedTk = 0;
    tokens.forEach(tk => {
      if (r.detailNorm.indexOf(tk) >= 0) { sc += 42; matchedTk++; }
      else if (r.searchBlob.indexOf(tk) >= 0) { sc += 20; matchedTk++; }
    });

    if (atomicHit && r.code === atomicHit.code) {
      if (r.detailNorm.indexOf(normVN(atomicHit.detail).slice(0, 14)) >= 0) sc += 140;
      else if (!r.isParentComposite) sc += 30;
    }

    if (sc <= 0 || (tokens.length >= 2 && matchedTk === 0 && (!atomicHit || r.code !== atomicHit.code))) return;
    if (r.isAtomic) sc += 48;
    if (r.isParentComposite) sc -= 95;
    if (sc > 0) scored.push({ r, sc });
  });

  scored.sort((a, b) => (b.sc - a.sc) || (a.r.isParentComposite ? 1 : 0) - (b.r.isParentComposite ? 1 : 0));
  const hasAtomicByCode = new Set(scored.filter(x => x.r.isAtomic).map(x => x.r.code));
  const finalItems = scored
    .filter(x => !(x.r.isParentComposite && hasAtomicByCode.has(x.r.code)))
    .map(x => x.r);

  return { items: finalItems.slice(0, max), total: finalItems.length };
}

function inferRuleFromFreeTextV396(rawText) {
  const corrected = correctVietnamesePostAsrV396(rawText);
  const qNorm = normVN(corrected);
  if (!qNorm || qNorm.length < 2) return null;

  for (let i = 0; i < ATOMIC_SEMANTIC_RULES_V396.length; i++) {
    const a = ATOMIC_SEMANTIC_RULES_V396[i];
    if (a.re.test(qNorm)) {
      const parent = V39.rulesByCode.get(a.code);
      const diem = parent ? (Number(parent.diem) || 0) : (a.code === '1003' || a.code === '1001' || a.code === '1002' ? 0 : (a.code.startsWith('3') || a.code.startsWith('5') ? 10 : -3));
      const isSpecificNew = !!a.isCustomKeep && qNorm.length >= 6 && normVN(a.detail).indexOf(qNorm) === -1;
      return {
        code: a.code,
        detail: isSpecificNew ? corrected : a.detail,
        baseDetail: a.detail,
        diem,
        isCustomNew: isSpecificNew,
        correctedText: corrected
      };
    }
  }

  const hits = searchRulesSmartV39(corrected, 3).items;
  if (hits.length) {
    const top = hits[0];
    const isNewPhrase = top.detailNorm.indexOf(qNorm) === -1 && qNorm.indexOf(top.detailNorm) === -1 && qNorm.length >= 6;
    return {
      code: top.code,
      detail: isNewPhrase ? corrected : top.detail,
      baseDetail: top.detail,
      diem: top.diem,
      isCustomNew: isNewPhrase,
      correctedText: corrected
    };
  }
  return null;
}
// === HẾT PHẦN 4A / 2 — DÁN TIẾP PHẦN 4B NGAY DƯỚI DÒNG NÀY ===
// ============================================================================
// ĐOÀN TRƯỜNG THPT CHU VĂN AN A — APP-CORE.JS (V39.7)
// PHẦN 4B / 2: VOICE AI ĐA HS (A–E), NGĂN GỢI Ý 6 NHÓM CÓ DẤU X, CHỐNG TRÙNG
//              3 LỚP, TÌM KIẾM VẠN NĂNG CÓ SỬA/XÓA NHANH, CÀI ĐẶT & KHỞI ĐỘNG
// ============================================================================

// ============================================================================
// 6. VOICE AI THẾ HỆ MỚI (KHÔNG DÍNH TÊN+LỖI • TÁCH ĐA HS A–E) & GHIM RÕ
// ============================================================================
let activeVoiceRec = null;

function ensureVoiceInputsDecorated() {
  document.querySelectorAll('.v39-voice-box').forEach(box => {
    if (box.getAttribute('data-v39-dec') === '1') return;
    const inp = box.querySelector('input, textarea'); if (!inp) return;
    box.setAttribute('data-v39-dec', '1');
    const acts = document.createElement('span'); acts.className = 'v39-vb-acts';
    const clr = document.createElement('button'); clr.type = 'button'; clr.className = 'v39-vb-btn v39-vb-clear'; clr.innerHTML = SVG_V39.x(13); clr.title = 'Xóa chữ';
    const mic = document.createElement('button'); mic.type = 'button'; mic.className = 'v39-vb-btn'; mic.innerHTML = SVG_V39.mic(14); mic.title = 'Nói bằng giọng nói';
    const syncClr = () => clr.classList.toggle('show', String(inp.value || '').length > 0);
    inp.addEventListener('input', syncClr);
    clr.onclick = () => { inp.value = ''; syncClr(); inp.dispatchEvent(new Event('input', { bubbles: true })); inp.focus(); };
    mic.onclick = () => startFieldVoiceInput(inp, mic);
    acts.appendChild(clr); acts.appendChild(mic); box.appendChild(acts); syncClr();
  });
}

function createSpeechRecognitionV396(onResult, onDone) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { showToast('Trình duyệt này chưa hỗ trợ nhận diện giọng nói — hãy dùng Chrome hoặc Safari.', 'warn'); if (onDone) onDone(); return null; }
  if (activeVoiceRec) { try { activeVoiceRec.stop(); } catch (e) {} activeVoiceRec = null; }
  const rec = new SR();
  rec.lang = 'vi-VN'; rec.interimResults = false; rec.maxAlternatives = 1;
  let got = false;
  rec.onresult = ev => {
    got = true;
    const raw = (ev.results && ev.results[0] && ev.results[0][0]) ? ev.results[0][0].transcript : '';
    if (onResult) onResult(raw);
  };
  rec.onerror = ev => {
    if (ev && ev.error !== 'no-speech' && ev.error !== 'aborted') showToast('Micro chưa nghe rõ — thử đọc lại gần hơn nhé!', 'warn');
  };
  rec.onend = () => { if (activeVoiceRec === rec) activeVoiceRec = null; if (onDone) onDone(got); };
  activeVoiceRec = rec;
  try { rec.start(); } catch (e) { activeVoiceRec = null; if (onDone) onDone(false); return null; }
  return rec;
}

function startFieldVoiceInput(inp, btn) {
  if (btn) btn.classList.add('listening');
  createSpeechRecognitionV396(raw => {
    const txt = (inp.type === 'tel') ? String(raw || '').replace(/\D/g, '') : stripAsrNoiseTokensV396(raw);
    inp.value = txt; flashFieldEl(inp);
    inp.dispatchEvent(new Event('input', { bubbles: true }));
    triggerSensoryFeedbackV396(true);
  }, () => { if (btn) btn.classList.remove('listening'); });
}

function startV39VoiceClassSelect(btn) {
  if (btn) btn.classList.add('listening');
  createSpeechRecognitionV396(raw => {
    const cleaned = stripAsrNoiseTokensV396(raw);
    const mCls = cleaned.match(CLS_RE_ONE_V397);
    let targetCls = mCls ? mCls[0].toUpperCase() : '';
    if (!targetCls) {
      const qn = normVN(cleaned);
      const hit = (APP.classes || []).find(c => normVN(c.gvcn || '').indexOf(qn) >= 0 || normVN(c.lop) === qn);
      if (hit) targetCls = hit.lop;
    }
    if (targetCls && document.getElementById('v39AttCls')) {
      document.getElementById('v39AttCls').value = targetCls;
      flashFieldEl(document.getElementById('v39AttCls'));
      onV39AttClassChanged();
      triggerSensoryFeedbackV396(true);
      showToast(`Đã chọn Chi đoàn ${targetCls}!`, 'ok');
    } else {
      showToast(`Chưa nhận diện được lớp từ "${raw}".`, 'warn');
    }
  }, () => { if (btn) btn.classList.remove('listening'); });
}

function showVoiceHeardBarV397(mode, rawText, summaryText) {
  const id = mode === 'ATT' ? 'v397VoiceHeardA' : (mode === 'REC' ? 'v397VoiceHeardR' : 'v397VoiceHeardQ');
  const box = document.getElementById(id); if (!box) return;
  if (!rawText) { box.classList.add('hidden'); return; }
  box.classList.remove('hidden');
  box.innerHTML = `<div style="flex:1;min-width:0;">Máy nghe được: <b>“${esc(rawText)}”</b>${summaryText ? (' → ' + esc(summaryText)) : ''}</div>` +
    `<button type="button" class="v39-clear-mini" onclick="document.getElementById('${id}').classList.add('hidden')">✕</button>`;
}

// Đọc Thứ 2 -> Thứ 7 & Tuần cho Xếp loại Tiết học
function parseLessonDayAndWeekV396(rawText) {
  const qn = normVN(rawText);
  const p = n => String(n).padStart(2, '0');
  const toIso = d => `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;

  if (/\bhom qua\b/.test(qn)) { const d = new Date(); d.setDate(d.getDate() - 1); return { iso: toIso(d), label: 'Hôm qua' }; }
  if (/\bhom kia\b/.test(qn)) { const d = new Date(); d.setDate(d.getDate() - 2); return { iso: toIso(d), label: 'Hôm kia' }; }
  if (/\bhom nay\b/.test(qn)) { const d = new Date(); return { iso: toIso(d), label: 'Hôm nay' }; }

  const dowMap = [
    { off: 0, lbl: 'Thứ 2', re: /\bthu\s*(2|hai)\b/ },
    { off: 1, lbl: 'Thứ 3', re: /\bthu\s*(3|ba)\b/ },
    { off: 2, lbl: 'Thứ 4', re: /\bthu\s*(4|tu|bon)\b/ },
    { off: 3, lbl: 'Thứ 5', re: /\bthu\s*(5|nam)\b/ },
    { off: 4, lbl: 'Thứ 6', re: /\bthu\s*(6|sau)\b/ },
    { off: 5, lbl: 'Thứ 7', re: /\bthu\s*(7|bay)\b/ }
  ];
  const hitDow = dowMap.find(x => x.re.test(qn));
  if (!hitDow) return null;

  let weekName = (document.getElementById('lesWeek') || {}).value || APP.currentWeek;
  const mWeekNum = qn.match(/\btuan\s*(\d{1,2})\b/);
  if (mWeekNum) {
    weekName = 'Tuần ' + Number(mWeekNum[1]);
  } else if (/\btuan truoc\b/.test(qn)) {
    const curN = parseInt(String(weekName).replace(/\D/g, ''), 10) || APP.currentWeekNum || 16;
    weekName = 'Tuần ' + Math.max(1, curN - 1);
  }

  let startMs = 0;
  const wObj = (APP.weeks || []).find(w => w.name === weekName);
  if (wObj && wObj.startMs) {
    startMs = wObj.startMs;
  } else {
    const now = new Date(), day = now.getDay(), diffToMon = (day === 0 ? -6 : (1 - day));
    const mon = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diffToMon, 12, 0, 0);
    if (/\btuan truoc\b/.test(qn)) mon.setDate(mon.getDate() - 7);
    startMs = mon.getTime();
  }
  const targetDate = new Date(startMs + hitDow.off * 86400000);
  return { iso: toIso(targetDate), weekName, label: `${hitDow.lbl} (${isoToVN(toIso(targetDate))})` };
}

// Danh sách cụm lỗi dùng chung để tìm vị trí cắt & xóa sạch trên chuỗi KHÔNG DẤU (fix dứt điểm dính tên+lỗi!)
const VOICE_RULE_PHRASES_NORM_V397 = [
  'kham nghia vu quan su', 'nghia vu quan su', 'dieu dong', 'trieu tap', 'doi tuyen', 'benh vien', 'nhap vien', 'tang che', 'huu su', 'mien tru',
  'nghi hoc khong phep', 'vang hoc khong phep', 'vang khong phep', 'nghi khong phep', 'khong phep', 'cup hoc', 'bo hoc',
  'nghi hoc co phep', 'vang hoc co phep', 'vang co phep', 'nghi co phep', 'co phep', 'xin phep', 'nghi phep', 'vang phep', 'bi om', 'bi benh',
  'tron tiet', 'bo tiet', 'cup tiet',
  'vao lop tre', 'sau trong', 'ra choi tre', 'chao co tre', 'di hoc tre', 'di hoc muon', 'di tre', 'tre gio', 'di muon',
  'khong deo bang ten lan 2', 'thieu bang ten lan 2', 'bang ten lan 2', 'thieu the lan 2', 'khong deo bang ten', 'thieu bang ten', 'khong deo the', 'thieu the', 'quen the', 'bang ten',
  'khong so vin', 'so vin', 'bo ao', 'dong thung',
  'di dep le', 'dep le', 'dep lao', 'dap got', 'quai hau', 'sai giay', 'sai dep',
  'sai dong phuc', 'mac ao khoac', 'ao khoac', 'ao dai', 'ao doan', 'the duc', 'huy hieu', 'quan jean', 'quan bo', 'ong rong', 'ong loe',
  'khong doi mu bao hiem', 'khong doi non bao hiem', 'khong doi mu', 'khong doi non', 'mu bao hiem', 'non bao hiem', 'khong cai quai', 'cai quai', 'giao thong', 'atgt', 'cho ba', 'cho 3', 'cho 4', 'kep 3', 'phan khoi',
  'su dung dien thoai', 'dung dien thoai', 'dien thoai', 'bam may', 'luot may', 'choi game',
  'noi tuc', 'chui the', 'chui bay', 'vang tuc', 'noi bay',
  've sinh ban', 'chua quet', 'khong do rac', 'do rac', 'lop ban', 'an vat', 'do an', 'tra sua', 'xa rac', 'quen tat quat', 'quen tat dien', 'mat trat tu', 'noi chuyen rieng', 'quen ghe',
  'ngoi sai hang', 'sai hang', 'sai cho', 'ngoi sai', 'chao co',
  'khai gian', 'muon the', 'gian doi', 'bao che',
  'hut thuoc', 'thuoc la', 'vape', 'pod', 'danh nhau', 'gay go', 'xo xat', 'vo le',
  'bong tai', 'khuyen tai', 'khuyen mui', 'nhuom toc', 'toc dai', 'son moi', 'trang diem', 'son mong', 'mong tay', 'tac phong',
  'chu nhat xanh', 'hien mau', 'thien nguyen', 'tinh nguyen', 'nhat cua roi', 'nguoi tot viec tot', 'nguoi tot', 'trach nhiem', 'ho tro tich cuc'
].sort((a, b) => b.length - a.length);

// Tách nhiều học sinh trong 1 cụm tên đọc liền không có dấu phẩy (VD: "phuong minh an" hoặc "huynh ngoc phuong nguyen van an")
function extractMultipleStudentsFromNameNormV397(nameNorm, cls) {
  const cleanName = String(nameNorm || '')
    .replace(CLS_RE_ALL_V397, ' ')
    .replace(/\b(lop|chi doan|em|ban|hoc sinh|bi|mac|loi|vi pham|va|voi|cung|roi|tiep theo|hom nay|hom qua|hom kia|luc)\b/g, ' ')
    .replace(/\b\d{1,2}\s*(gio|h)\s*\d{0,2}\b/g, ' ')
    .replace(/\s+/g, ' ').trim();
  if (!cleanName) return { exact: [], ambiguous: [] };

  const exact = [], ambiguous = [], seenIds = new Set();
  const pushStu = s => { if (s && !seenIds.has(s.maHS)) { seenIds.add(s.maHS); exact.push(s); } };

  // Thử khớp trực tiếp cả cụm trước (1 học sinh đầy đủ họ tên)
  const wholeHits = searchStudentsSmartV39((cls ? cls + ' ' : '') + cleanName, 10).items;
  if (wholeHits.length === 1) { pushStu(wholeHits[0]); return { exact, ambiguous }; }
  if (wholeHits.length > 1) {
    if (wholeHits[0].normName === cleanName || wholeHits[0].normName.endsWith(' ' + cleanName)) {
      const topSame = wholeHits.filter(h => h.normName === cleanName || h.normName.endsWith(' ' + cleanName));
      if (topSame.length === 1) { pushStu(topSame[0]); return { exact, ambiguous }; }
    }
    ambiguous.push({ namePart: cleanName, hits: wholeHits });
    return { exact, ambiguous };
  }

  // Không khớp nguyên cụm -> Quét tham lam từ trái qua phải (4 từ -> 3 -> 2 -> 1 từ) để tách 2–5 học sinh đọc nối tiếp!
  const tokens = cleanName.split(' ').filter(Boolean);
  let i = 0;
  while (i < tokens.length) {
    let matchedLen = 0;
    for (let len = Math.min(4, tokens.length - i); len >= 1; len--) {
      const sub = tokens.slice(i, i + len).join(' ');
      if (len === 1 && sub.length < 2) continue;
      const hits = searchStudentsSmartV39((cls ? cls + ' ' : '') + sub, 8).items;
      if (hits.length === 1) {
        pushStu(hits[0]); matchedLen = len; break;
      }
      if (hits.length > 1 && len >= 2) {
        const strict = hits.filter(h => h.normName === sub || h.normName.endsWith(' ' + sub));
        if (strict.length === 1) { pushStu(strict[0]); matchedLen = len; break; }
        ambiguous.push({ namePart: sub, hits }); matchedLen = len; break;
      }
      if (hits.length > 1 && len === 1 && cls) {
        // Trong cùng 1 lớp mà có 2 bạn trùng tên -> gom vào danh sách chọn nhanh có Ngày sinh
        ambiguous.push({ namePart: sub, hits }); matchedLen = 1; break;
      }
    }
    i += matchedLen > 0 ? matchedLen : 1;
  }
  return { exact, ambiguous };
}

function stripRulesFromNormV397(normTxt) {
  let out = ' ' + String(normTxt || '') + ' ';
  VOICE_RULE_PHRASES_NORM_V397.forEach(ph => {
    const re = new RegExp('(?:^|\\s)' + ph.replace(/\s+/g, '\\s+') + '(?=$|\\s)', 'g');
    out = out.replace(re, ' ');
  });
  return out.replace(/\s+/g, ' ').trim();
}

// Tìm tất cả các cặp [Tên + Lỗi] ngay cả khi đọc 1 lèo KHÔNG có dấu phẩy
function splitByInlineRulesV397(normFull) {
  const matches = [];
  VOICE_RULE_PHRASES_NORM_V397.forEach(ph => {
    const re = new RegExp('(?:^|\\s)(' + ph.replace(/\s+/g, '\\s+') + ')(?=$|\\s)', 'g');
    let m;
    while ((m = re.exec(normFull)) !== null) {
      const start = m.index + (m[0].length - m[1].length);
      const end = start + m[1].length;
      const overlap = matches.some(ex => !(end <= ex.start || start >= ex.end));
      if (!overlap) matches.push({ phrase: m[1], start, end });
    }
  });
  matches.sort((a, b) => a.start - b.start);
  return matches;
}

function extractVoiceDateTimeV397(cleaned) {
  const qn = normVN(cleaned);
  let isoDate = '', hhmm = '';
  const p = n => String(n).padStart(2, '0');
  if (/\bhom qua\b/.test(qn)) { const d = new Date(); d.setDate(d.getDate() - 1); isoDate = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; }
  else if (/\bhom kia\b/.test(qn)) { const d = new Date(); d.setDate(d.getDate() - 2); isoDate = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; }
  const tm = qn.match(/\b(\d{1,2})\s*(?:gio|h|:)\s*(\d{1,2})?\b/);
  if (tm) {
    const h = Number(tm[1]), mi = Number(tm[2] || 0);
    if (h >= 5 && h <= 22 && mi >= 0 && mi <= 59) hhmm = `${p(h)}:${p(mi)}`;
  }
  return { isoDate, hhmm };
}

function parseMultiStudentVoiceV396(rawText, defaultClass) {
  const cleaned = stripAsrNoiseTokensV396(rawText);
  const dtInfo = extractVoiceDateTimeV397(cleaned);
  const normFull = normVN(cleaned);
  const firstClsM = cleaned.match(CLS_RE_ONE_V397);
  let curCls = firstClsM ? firstClsM[0].toUpperCase() : (defaultClass || '');

  // TH1: Phát hiện >= 2 cụm lỗi nối tiếp trong cùng 1 câu nói (không cần dấu phẩy!)
  // VD: "10D1 Phương đi trễ An thiếu bảng tên 10E1 Huy dép lê"
  const inlineRules = splitByInlineRulesV397(normFull);
  if (inlineRules.length >= 2) {
    const pairs = [];
    let cursor = 0, runCls = curCls;
    inlineRules.forEach(rm => {
      const segBefore = normFull.slice(cursor, rm.start).trim();
      cursor = rm.end;
      const mClsSeg = segBefore.match(CLS_RE_ONE_V397);
      if (mClsSeg) runCls = mClsSeg[0].toUpperCase();
      const ruleHit = inferRuleFromFreeTextV396(rm.phrase);
      if (!ruleHit) return;
      const stuRes = extractMultipleStudentsFromNameNormV397(segBefore, runCls);
      const pickedList = stuRes.exact.length ? stuRes.exact : (stuRes.ambiguous.length ? [stuRes.ambiguous[0].hits[0]] : []);
      pickedList.forEach(st => {
        pairs.push({
          student: st,
          rule: { code: ruleHit.code, detail: ruleHit.detail, diem: ruleHit.diem },
          note: ruleHit.isCustomNew ? ruleHit.detail : ''
        });
      });
    });
    const distinctRules = new Set(pairs.map(x => x.rule.code + '|' + normVN(x.rule.detail)));
    if (pairs.length >= 2 && distinctRules.size >= 2) {
      return { kind: 'MULTI_PAIR', pairs, cls: curCls, dtInfo, raw: cleaned };
    }
  }

  // TH2: 1 em hoặc nhiều em CÙNG 1 lỗi (tách theo dấu phẩy / "và" / mã lớp HOẶC tách tên nối tiếp không dấu phẩy!)
  const sharedRule = inferRuleFromFreeTextV396(cleaned);
  const nameOnlyNorm = stripRulesFromNormV397(normFull);

  // Kiểm tra có tách theo nhiều mã lớp khác nhau trong cùng câu không (VD: "10D1 Phương 10E1 Huy đi trễ")
  const rawSegments = nameOnlyNorm
    .replace(/\b((?:10|11|12)[a-e][1-9])\b/gi, '|$1 ')
    .split(/\s*(?:\||,|;|\bvà\b|\bva\b|\bvoi\b|\bcung\b|\broi\b)\s*/i)
    .map(s => s.trim()).filter(Boolean);

  const exactStudents = [], ambiguous = [], seenIds = new Set();
  let runCls = curCls;
  (rawSegments.length ? rawSegments : [nameOnlyNorm]).forEach(seg => {
    const mC = seg.match(CLS_RE_ONE_V397);
    if (mC) runCls = mC[0].toUpperCase();
    const resSeg = extractMultipleStudentsFromNameNormV397(seg, runCls);
    resSeg.exact.forEach(s => { if (!seenIds.has(s.maHS)) { seenIds.add(s.maHS); exactStudents.push(s); } });
    resSeg.ambiguous.forEach(a => ambiguous.push(a));
  });

  return { kind: 'SINGLE_OR_SAME_RULE', cls: curCls, exactStudents, ambiguous, ruleHit: sharedRule, dtInfo, raw: cleaned };
}

function renderMultiPairBoxV396(ctx) {
  const map = { QUICK: ['v396MultiPairBoxQ', 'multiPairsQ'], ATT: ['v396MultiPairBoxA', 'multiPairsA'], REC: ['v396MultiPairBoxR', 'multiPairsR'] };
  const cfg = map[ctx]; if (!cfg) return;
  const box = document.getElementById(cfg[0]), list = V39[cfg[1]] || [];
  if (!box) return;
  box.classList.toggle('hidden', !list.length);
  if (!list.length) { box.innerHTML = ''; return; }
  box.innerHTML = `<div class="flex-between mb-1"><b style="font-size:12.5px;color:var(--primary-dark);">Đã tự tách ${list.length} học sinh (khác lỗi nhau):</b><button type="button" class="v39-clear-mini" onclick="clearMultiPairV396('${ctx}')">Đóng</button></div>` +
    list.map((it, idx) => `<div class="v396-mp-row"><div style="flex:1;min-width:0;"><b>${idx + 1}. ${esc(it.student.hoTen)}</b> <span class="pill pill-cyan" style="padding:1px 6px;font-size:10.5px;">${esc(it.student.lop)}</span> → <span class="${it.rule.diem < 0 ? 'text-err' : 'text-ok'}"><b>[${esc(it.rule.code)}] ${esc(it.rule.detail)} (${it.rule.diem > 0 ? '+' : ''}${it.rule.diem}đ)</b></span></div><button type="button" class="v39-clear-mini" onclick="removeMultiPairV396('${ctx}',${idx})">✕</button></div>`).join('') +
    `<div class="v395-dual-save mt-2"><button type="button" class="btn btn-outline btn-sm" onclick="saveMultiPairBatchV396('${ctx}',true)">Lưu tạm cả ${list.length} em</button><button type="button" class="btn btn-primary btn-sm" onclick="saveMultiPairBatchV396('${ctx}',false)">Lưu &amp; Gửi cả ${list.length} em</button></div>`;
}
function removeMultiPairV396(ctx, idx) {
  const k = ctx === 'ATT' ? 'multiPairsA' : (ctx === 'REC' ? 'multiPairsR' : 'multiPairsQ');
  V39[k].splice(idx, 1); renderMultiPairBoxV396(ctx);
}
function clearMultiPairV396(ctx) {
  const k = ctx === 'ATT' ? 'multiPairsA' : (ctx === 'REC' ? 'multiPairsR' : 'multiPairsQ');
  V39[k] = []; renderMultiPairBoxV396(ctx);
}
function saveMultiPairBatchV396(ctx, queueOnly) {
  const k = ctx === 'ATT' ? 'multiPairsA' : (ctx === 'REC' ? 'multiPairsR' : 'multiPairsQ');
  const list = (V39[k] || []).slice(); if (!list.length) return;
  const iso = ctx === 'ATT' ? ((document.getElementById('v39AttDate') || {}).value || getTodayIso())
            : (ctx === 'REC' ? ((document.getElementById('recDate') || {}).value || getTodayIso())
            : ((document.getElementById('v39QuickDate') || {}).value || getTodayIso()));
  const hhmm = ctx === 'REC' ? ((document.getElementById('recTime') || {}).value || getNowTimeHHMM())
             : ((document.getElementById('v39QuickTime') || {}).value || getNowTimeHHMM());
  let added = 0;
  list.forEach(it => {
    const enq = enqueueV39Batch([{ lop: it.student.lop, maHS: it.student.maHS, hoTen: it.student.hoTen, isCollective: false }], [it.rule], iso, hhmm, it.note || 'Đọc 1 lèo nhiều em', 'DISCIPLINE', null, queueOnly);
    if (enq && !enq.blockedDup) added++;
  });
  V39[k] = []; renderMultiPairBoxV396(ctx);
  triggerSensoryFeedbackV396(true);
  if (!added) { showToast('Các mục này vừa được ghi trước đó (chống trùng tự động).', 'warn'); return; }
  if (false) {
    showSaveConfirmBarV397(ctx, `Đang gửi ${added} phiếu lên sổ điểm...`, false);
    // V40.3: Tắt tự đồng bộ — người dùng tự bấm Đồng bộ ngay trong Giỏ chờ
  } else {
    showSaveConfirmBarV397(ctx, `Đã lưu tạm ${added} phiếu vào Giỏ chờ (tổng ${V39.queue.length} phiếu).`, true);
    showToast(`Đã lưu tạm ${added} phiếu vào Giỏ chờ!`, 'ok');
  }
}

function showAmbiguousVoicePickerV396(boxId, hits, onPick) {
  const box = document.getElementById(boxId); if (!box) return;
  box.classList.remove('hidden');
  box.innerHTML = `<div style="padding:7px 10px;background:var(--soft-bg);font-size:12px;font-weight:800;color:var(--primary-dark);display:flex;justify-content:space-between;align-items:center;"><span>Tìm thấy ${hits.length} em cùng tên — chạm để ghim ngay:</span><button type="button" class="v39-clear-mini" onclick="document.getElementById('${boxId}').classList.add('hidden')">Đóng</button></div>` +
    hits.map((s, i) => `<div class="v39-drop-row" data-vp="${i}"><div><b>${esc(s.hoTen)}</b><div class="text-muted" style="font-size:11px;">NS: ${esc(s.ngaySinh || '---')} • Mã: ...${esc(s.last4 || s.maHS)}</div></div><span class="pill pill-cyan">${esc(s.lop)}</span></div>`).join('');
  box.querySelectorAll('.v39-drop-row').forEach((el, i) => {
    el.onclick = () => { onPick(hits[i]); box.classList.add('hidden'); triggerSensoryFeedbackV396(true); };
  });
}

function startV395SmartVoiceFill(mode, btn) {
  if (btn) btn.classList.add('listening');
  createSpeechRecognitionV396(raw => {
    const cleaned = stripAsrNoiseTokensV396(raw);
    if (!cleaned) { showToast('Chưa nghe rõ nội dung — thử nói lại nhé!', 'warn'); return; }

    // 1. XẾP LOẠI TIẾT HỌC (đủ 25 lớp A–E + nhảy đúng Thứ 2–7)
    if (mode === 'LESSON') {
      const mCls = cleaned.match(CLS_RE_ONE_V397);
      if (mCls && document.getElementById('lesClass')) {
        document.getElementById('lesClass').value = mCls[0].toUpperCase();
        flashFieldEl(document.getElementById('lesClass'));
      }
      const dayInfo = parseLessonDayAndWeekV396(cleaned);
      if (dayInfo && document.getElementById('lesDate')) {
        document.getElementById('lesDate').value = dayInfo.iso;
        if (dayInfo.weekName && document.getElementById('lesWeek')) document.getElementById('lesWeek').value = dayInfo.weekName;
        flashFieldEl(document.getElementById('lesDate'));
      }
      const wn = { 'không': 0, 'khong': 0, 'một': 1, 'mot': 1, 'hai': 2, 'ba': 3, 'bốn': 4, 'bon': 4, 'tư': 4, 'tu': 4, 'năm': 5, 'nam': 5, 'lăm': 5, 'sáu': 6, 'sau': 6, 'bảy': 7, 'bay': 7, 'tám': 8, 'tam': 8 };
      const qn = normVN(cleaned)
        .replace(/\bthu\s*(2|3|4|5|6|7|hai|ba|tu|bon|nam|sau|bay)\b/g, ' ')
        .replace(/\btuan\s*\d{1,2}\b/g, ' ')
        .replace(CLS_RE_ALL_V397, ' ');
      const getCnt = kwRe => {
        const m = qn.match(new RegExp('(\\d+|khong|mot|hai|ba|bon|tu|nam|sau|bay|tam)\\s*(?:tiet\\s*)?' + kwRe));
        if (!m) return 0;
        return /^\d+$/.test(m[1]) ? Number(m[1]) : (wn[m[1]] || 0);
      };
      const t = getCnt('tot'), k = getCnt('kha'), tb = getCnt('(trung binh|tb)'), y = getCnt('yeu'), km = getCnt('kem');
      const applyNums = () => {
        if (t + k + tb + y + km > 0) {
          [['lesTot', t], ['lesKha', k], ['lesTb', tb], ['lesYeu', y], ['lesKem', km]].forEach(([id, v]) => {
            const el = document.getElementById(id); if (el) { el.value = v; flashFieldEl(el); }
          });
          if (typeof previewLessonCalc === 'function') previewLessonCalc();
        }
      };
      if (typeof onLesDateChangedV395 === 'function') onLesDateChangedV395();
      applyNums();
      setTimeout(applyNums, 950);
      triggerSensoryFeedbackV396(true);
      showToast(`Đã điền Tiết học${mCls ? (' ' + mCls[0].toUpperCase()) : ''}${dayInfo ? (' • ' + dayInfo.label) : ''}: T:${t} K:${k} TB:${tb} Y:${y} Kém:${km}`, 'ok');
      return;
    }

    // 2. XIN VỀ GIỮA BUỔI
    if (mode === 'LEAVE') {
      const mCls = cleaned.match(CLS_RE_ONE_V397);
      const cls = mCls ? mCls[0].toUpperCase() : ((document.getElementById('lvClass') || {}).value || '');
      const mLes = normVN(cleaned).match(/(\d)\s*tiet/);
      if (mLes && document.getElementById('lvLessons')) document.getElementById('lvLessons').value = mLes[1] + ' tiết';
      if (document.getElementById('lvReason')) { document.getElementById('lvReason').value = correctVietnamesePostAsrV396(cleaned); flashFieldEl(document.getElementById('lvReason')); }
      if (cls && document.getElementById('lvClass')) {
        document.getElementById('lvClass').value = cls;
        fetchStudentsCached(cls, list => {
          document.getElementById('lvStudent').innerHTML = list.map(s => `<option value="${esc(s.maHS)}" data-name="${esc(s.hoTen)}">${s.stt}. ${esc(s.hoTen)} (${esc(s.maHS)})</option>`).join('');
          const hit = searchStudentsSmartV39(cleaned, 1).items[0];
          if (hit) { document.getElementById('lvStudent').value = hit.maHS; flashFieldEl(document.getElementById('lvStudent')); }
        });
      }
      triggerSensoryFeedbackV396(true);
      showToast('Đã điền nhanh phiếu Xin về giữa buổi!', 'ok');
      return;
    }

    // 3. QUẢN TRỊ THÊM HỌC SINH
    if (mode === 'ADM_STU') {
      const mId = cleaned.match(/\b\d{8,12}\b/);
      if (mId && document.getElementById('admStuCode')) { document.getElementById('admStuCode').value = mId[0]; flashFieldEl(document.getElementById('admStuCode')); }
      const mDob = normVN(cleaned).match(/ngay\s*(\d{1,2})\s*thang\s*(\d{1,2})\s*nam\s*(\d{4})/) || cleaned.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
      if (mDob && document.getElementById('admStuDob')) {
        document.getElementById('admStuDob').value = `${String(mDob[1]).padStart(2, '0')}/${String(mDob[2]).padStart(2, '0')}/${mDob[3]}`;
        flashFieldEl(document.getElementById('admStuDob'));
      }
      const nameOnly = cleaned.replace(/\b\d{8,12}\b/g, '').replace(/ng[àa]y\s*\d{1,2}\s*th[áa]ng\s*\d{1,2}\s*n[ăa]m\s*\d{4}/gi, '').replace(/\d{1,2}\/\d{1,2}\/\d{4}/g, '').trim();
      if (nameOnly && document.getElementById('admStuName')) { document.getElementById('admStuName').value = toTitleCaseVN(nameOnly); flashFieldEl(document.getElementById('admStuName')); }
      triggerSensoryFeedbackV396(true); return;
    }

    // 4. NHẬP NHANH / ĐIỂM DANH LỚP / TRỰC CỔNG - ĐỘT XUẤT
    const defaultCls = mode === 'ATT' ? ((document.getElementById('v39AttCls') || {}).value || '')
                     : (mode === 'REC' ? ((document.getElementById('recClass') || {}).value || '') : '');
    const res = parseMultiStudentVoiceV396(cleaned, defaultCls);

    // Tự điền Ngày / Giờ nếu câu nói có nhắc tới
    if (res.dtInfo) {
      const dId = mode === 'ATT' ? 'v39AttDate' : (mode === 'REC' ? 'recDate' : 'v39QuickDate');
      const tId = mode === 'REC' ? 'recTime' : 'v39QuickTime';
      if (res.dtInfo.isoDate && document.getElementById(dId)) { document.getElementById(dId).value = res.dtInfo.isoDate; flashFieldEl(document.getElementById(dId)); }
      if (res.dtInfo.hhmm && document.getElementById(tId)) { document.getElementById(tId).value = res.dtInfo.hhmm; flashFieldEl(document.getElementById(tId)); }
    }

    if (res.kind === 'MULTI_PAIR') {
      const k = mode === 'ATT' ? 'multiPairsA' : (mode === 'REC' ? 'multiPairsR' : 'multiPairsQ');
      V39[k] = res.pairs;
      renderMultiPairBoxV396(mode);
      showVoiceHeardBarV397(mode, cleaned, `Tách được ${res.pairs.length} em khác lỗi nhau`);
      triggerSensoryFeedbackV396(true);
      showToast(`Đã tự tách ${res.pairs.length} em với lỗi riêng biệt — bấm Lưu 1 chạm!`, 'ok');
      return;
    }

    const rHit = res.ruleHit;
    const sumParts = [];
    if (res.exactStudents.length) sumParts.push(`Ghim ${res.exactStudents.length} HS`);
    if (res.ambiguous.length) sumParts.push(`${res.ambiguous.length} tên cần chọn`);
    if (rHit) sumParts.push(rHit.detail);
    showVoiceHeardBarV397(mode, cleaned, sumParts.join(' • ') || 'Chưa khớp tên — chọn từ danh sách');

    if (mode === 'QUICK') {
      res.exactStudents.forEach(s => addV39Target({ lop: s.lop, maHS: s.maHS, hoTen: s.hoTen, isCollective: false }));
      if (rHit) {
        addV39Rule({ code: rHit.code, detail: rHit.detail, diem: rHit.diem });
        if (rHit.isCustomNew) {
          const ni = document.getElementById('v39QuickNote');
          if (ni) { ni.value = rHit.correctedText; flashFieldEl(ni); }
          saveCustomRecentRuleV396({ code: rHit.code, detail: rHit.detail, diem: rHit.diem });
        }
      }
      if (res.ambiguous.length) {
        showAmbiguousVoicePickerV396('v395QuickVoicePick', res.ambiguous[0].hits, s => addV39Target({ lop: s.lop, maHS: s.maHS, hoTen: s.hoTen, isCollective: false }));
      }
      saveQuickDraftV396();
      triggerSensoryFeedbackV396(true);
      return;
    }

    if (mode === 'ATT') {
      const applyAtt = () => {
        res.exactStudents.forEach(s => V39.attSelected.add(s.maHS));
        if (rHit) {
          V39.attRule = { code: rHit.code, detail: rHit.detail, diem: rHit.diem };
          if (rHit.isCustomNew) {
            const ni = document.getElementById('v39AttNote');
            if (ni) { ni.value = rHit.correctedText; flashFieldEl(ni); }
          }
          renderV39AttChips();
        }
        renderV39AttList();
        if (res.ambiguous.length) {
          showAmbiguousVoicePickerV396('v396AttVoicePick', res.ambiguous[0].hits, s => {
            if (s.lop !== document.getElementById('v39AttCls').value) { document.getElementById('v39AttCls').value = s.lop; onV39AttClassChanged(); }
            V39.attSelected.add(s.maHS); renderV39AttList(); saveQuickDraftV396();
          });
        }
        saveQuickDraftV396();
      };
      if (res.cls && document.getElementById('v39AttCls') && document.getElementById('v39AttCls').value !== res.cls) {
        document.getElementById('v39AttCls').value = res.cls;
        fetchStudentsCached(res.cls, () => { V39.attSelected.clear(); applyAtt(); });
      } else applyAtt();
      triggerSensoryFeedbackV396(true);
      return;
    }

    if (mode === 'REC') {
      const applyRecAfterClass = () => {
        res.exactStudents.forEach(s => {
          if (!APP.recSelectedStudents.some(x => x.maHS === s.maHS)) {
            APP.recCollective = false;
            APP.recSelectedStudents.push({ maHS: s.maHS, hoTen: s.hoTen });
          }
        });
        if (typeof syncRecCheckboxesFromStateV396 === 'function') syncRecCheckboxesFromStateV396();
        if (rHit) {
          const rSel = document.getElementById('recRule');
          if (rSel && Array.from(rSel.options).some(o => o.value === rHit.code)) {
            rSel.value = rHit.code; onRecRuleChanged();
          }
          const chips = Array.from(document.querySelectorAll('#recChips .chip'));
          const hitChip = chips.find(c => normVN(c.getAttribute('data-chip') || '').indexOf(normVN(rHit.detail).slice(0, 12)) >= 0);
          if (hitChip) { if (!hitChip.classList.contains('active')) toggleStackChip(hitChip); }
          else if (document.getElementById('recCustomDetail')) {
            document.getElementById('recCustomDetail').value = rHit.correctedText || rHit.detail;
            flashFieldEl(document.getElementById('recCustomDetail'));
          }
        }
        if (res.ambiguous.length) {
          showAmbiguousVoicePickerV396('v396RecVoicePick', res.ambiguous[0].hits, s => {
            if (!APP.recSelectedStudents.some(x => x.maHS === s.maHS)) {
              APP.recCollective = false;
              APP.recSelectedStudents.push({ maHS: s.maHS, hoTen: s.hoTen });
            }
            if (typeof syncRecCheckboxesFromStateV396 === 'function') syncRecCheckboxesFromStateV396();
          });
        }
      };
      if (res.cls && document.getElementById('recClass') && document.getElementById('recClass').value !== res.cls) {
        document.getElementById('recClass').value = res.cls;
        fetchStudentsCached(res.cls, list => { renderRecStudentBox(list); applyRecAfterClass(); });
      } else applyRecAfterClass();
      triggerSensoryFeedbackV396(true);
    }
  }, () => { if (btn) btn.classList.remove('listening'); });
}

// Hiển thị rõ thẻ Đang Ghim + nút Đổi / Bỏ ghim
function getPinCtxCfgV396(ctx) {
  if (ctx === 'ATT') return { flag: 'pinnedNoteA', txt: 'pinnedTextA', rule: 'pinnedRuleA', inp: 'v39AttNote', btn: 'btnPinNoteAtt', bar: 'v396PinnedBarA', hint: 'v395NoteSemanticHintA' };
  if (ctx === 'REC') return { flag: 'pinnedNoteR', txt: 'pinnedTextR', rule: 'pinnedRuleR', inp: 'recCustomDetail', btn: 'btnPinNoteRec', bar: 'v396PinnedBarR', hint: 'v395NoteSemanticHintR' };
  return { flag: 'pinnedNoteQ', txt: 'pinnedTextQ', rule: 'pinnedRuleQ', inp: 'v39QuickNote', btn: 'btnPinNoteQuick', bar: 'v396PinnedBarQ', hint: 'v395NoteSemanticHintQ' };
}

function renderPinnedNoteBarV396(ctx) {
  const c = getPinCtxCfgV396(ctx);
  const bar = document.getElementById(c.bar), btn = document.getElementById(c.btn);
  const on = !!V39[c.flag];
  if (btn) btn.classList.toggle('pinned', on);
  if (!bar) return;
  if (!on) { bar.classList.add('hidden'); bar.innerHTML = ''; return; }
  const r = V39[c.rule];
  const rTxt = r ? ` • Mã <b>[${esc(r.code)}]</b> (${r.diem > 0 ? '+' : ''}${r.diem}đ)` : '';
  const txt = V39[c.txt] || (r ? r.detail : '');
  bar.classList.remove('hidden');
  bar.innerHTML = `<div class="v396-pinned-txt">${SVG_V39.pin(13)} <b>Đang ghim:</b> “${esc(txt)}”${rTxt}</div>` +
    `<div class="v396-pinned-acts"><button type="button" class="v39-clear-mini" onclick="changePinNoteV396('${ctx}')">Đổi</button><button type="button" class="v39-clear-mini" style="color:var(--err);border-color:#FDA4AF;" onclick="unpinNoteV396('${ctx}')">✕ Bỏ ghim</button></div>`;
}

function togglePinNoteV395(ctx) {
  const c = getPinCtxCfgV396(ctx);
  if (V39[c.flag]) { unpinNoteV396(ctx); return; }
  const inp = document.getElementById(c.inp);
  const rawTxt = inp ? inp.value.trim() : '';
  let activeRule = null;
  if (ctx === 'QUICK' && V39.rules.length) activeRule = Object.assign({}, V39.rules[0]);
  else if (ctx === 'ATT' && V39.attRule) activeRule = Object.assign({}, V39.attRule);
  else if (ctx === 'REC') {
    const code = (document.getElementById('recRule') || {}).value;
    const rObj = V39.rulesByCode.get(String(code));
    if (rObj) activeRule = { code: String(rObj.ma), detail: (APP.recSelectedStackChips[0] || rawTxt || rObj.ten), diem: Number(rObj.diem) || 0 };
  }
  const inferred = rawTxt ? inferRuleFromFreeTextV396(rawTxt) : null;
  const finalTxt = rawTxt ? correctVietnamesePostAsrV396(rawTxt) : (activeRule ? activeRule.detail : '');
  if (!finalTxt) {
    showToast('Vui lòng gõ/nói nội dung hoặc chọn 1 lỗi cụ thể trước khi bấm Ghim!', 'warn');
    if (inp) inp.focus();
    return;
  }
  if (inp && rawTxt) inp.value = finalTxt;
  V39[c.flag] = true;
  V39[c.txt] = finalTxt;
  V39[c.rule] = inferred ? { code: inferred.code, detail: finalTxt, diem: inferred.diem } : activeRule;
  renderPinnedNoteBarV396(ctx);
  triggerSensoryFeedbackV396(true);
  showToast(`Đã ghim: "${finalTxt}" — giữ nguyên khi lưu sang học sinh tiếp theo.`, 'ok');
}

function unpinNoteV396(ctx) {
  const c = getPinCtxCfgV396(ctx);
  V39[c.flag] = false; V39[c.txt] = ''; V39[c.rule] = null;
  renderPinnedNoteBarV396(ctx);
  showToast('Đã bỏ ghim.', 'ok');
}
function changePinNoteV396(ctx) {
  const c = getPinCtxCfgV396(ctx);
  V39[c.flag] = false; V39[c.txt] = ''; V39[c.rule] = null;
  renderPinnedNoteBarV396(ctx);
  const inp = document.getElementById(c.inp);
  if (inp) { inp.value = ''; inp.focus(); }
}

function onV395SemanticNoteInput(ctx) {
  const c = getPinCtxCfgV396(ctx);
  const box = document.getElementById(c.hint);
  if (box) box.classList.add('hidden');
  return; // V40.3: Ô chi tiết chỉ lưu thuần văn bản bổ sung cho mã đã chọn, không gợi ý chéo!
  if (false) {
  const hit = inferRuleFromFreeTextV396(val);
  if (!hit) { box.classList.add('hidden'); return; }
  const safeDet = esc(hit.correctedText || hit.detail).replace(/'/g, "\\'");
  box.classList.remove('hidden');
  box.innerHTML = ''; }
}
function applySemanticHintV396(ctx, code, detail, diem) {
  const c = getPinCtxCfgV396(ctx);
  const inp = document.getElementById(c.inp), box = document.getElementById(c.hint);
  if (inp) inp.value = detail;
  if (box) box.classList.add('hidden');
  const ruleObj = { code: String(code), detail: String(detail), diem: Number(diem) || 0 };
  if (ctx === 'QUICK') { V39.rules = [ruleObj]; renderV39Rules(); }
  else if (ctx === 'ATT') { V39.attRule = ruleObj; renderV39AttChips(); renderV39AttList(); }
  else if (ctx === 'REC') {
    const sel = document.getElementById('recRule');
    if (sel && Array.from(sel.options).some(o => o.value === code)) { sel.value = code; onRecRuleChanged(); }
    if (inp) inp.value = detail;
  }
  saveCustomRecentRuleV396(ruleObj);
  V39[c.flag] = true; V39[c.txt] = detail; V39[c.rule] = ruleObj;
  renderPinnedNoteBarV396(ctx);
  triggerSensoryFeedbackV396(true);
}

// ============================================================================
// 7. ĐĂNG NHẬP, PHIÊN OFFLINE, ĐỊNH DANH BCS, ĐIỀU HƯỚNG & THU HỒI 5 PHÚT
// ============================================================================
function saveSessionLocally(res) {
  try {
    const prev = JSON.parse(localStorage.getItem(K_SESSION) || 'null') || {};
    const merged = Object.assign({}, prev, res || {}, {
      user: APP.user || (res && res.user),
      sessionToken: APP.sessionToken || (res && res.sessionToken) || prev.sessionToken || '',
      sysConfig: APP.sysConfig || (res && res.sysConfig) || prev.sysConfig || {},
      savedAt: Date.now()
    });
    localStorage.setItem(K_SESSION, JSON.stringify(merged));
  } catch (e) {}
}

function restoreSessionFromLocal() {
  try {
    const raw = JSON.parse(localStorage.getItem(K_SESSION) || 'null');
    if (!raw || !raw.user || !raw.sessionToken) return false;
    applyLoginPayload(raw);
    document.getElementById('loginScreen').classList.add('hidden');
    document.getElementById('appShell').classList.remove('hidden');
    updateDockVisibility();
    if (navigator.onLine) {
      runServer('refreshSessionStateV37', [{ userRole: APP.user.role }], false, fresh => {
        if (fresh && fresh.success) {
          APP.pendingOverwrites = fresh.pendingOverwrites || [];
          if (fresh.currentWeek) APP.currentWeek = fresh.currentWeek;
          if (fresh.lockedWeeks) APP.lockedWeeks = fresh.lockedWeeks;
          if (fresh.sysConfig) APP.sysConfig = fresh.sysConfig;
          if (Array.isArray(fresh.rules) && fresh.rules.length) APP.rules = fresh.rules;
          updateUrgentTopBadge();
          updateGreetingClockV396();
          buildLocalIndexes(JSON.parse(localStorage.getItem(K_CATALOG) || 'null'));
          saveSessionLocally(fresh);
        }
      });
      setTimeout(() => {
        try {
          const cat = JSON.parse(localStorage.getItem(K_CATALOG) || 'null');
          if (!cat || !(cat.studentsByClass || cat.classes) || !V39.studentsFlat.length || ((Date.now() - (cat._savedAt || cat.syncedAt || 0)) > 3 * 3600 * 1000)) {
            syncOfflineCatalogV39(true);
          }
        } catch (e) { syncOfflineCatalogV39(true); }
      }, 450);
      setTimeout(() => refreshServerTrashCountV396(), 600);
    }
    return true;
  } catch (e) { return false; }
}

function quickStudentLogin() {
  document.getElementById('loginPinInput').value = '0000';
  doLogin();
}

function doLogin() {
  const pin = (document.getElementById('loginPinInput').value || '').trim();
  const msg = document.getElementById('loginMsg'); msg.textContent = '';
  if (!pin) { msg.textContent = 'Vui lòng nhập Mã PIN / Mật khẩu.'; return; }
  runServer('verifyPinLogin', [pin], 'Đang xác thực đăng nhập...', res => {
    if (!res || !res.success) {
      msg.textContent = (res && res.message) || 'Mã PIN không đúng hoặc không thể kết nối.';
      triggerSensoryFeedbackV396(false);
      return;
    }
    triggerSensoryFeedbackV396(true);
    applyLoginPayload(res);
    document.getElementById('loginScreen').classList.add('hidden');
    document.getElementById('appShell').classList.remove('hidden');
    APP.pendingBcsIdentityAfterPicker = !!res.needsIdentity;
    openThemePicker(true);
  });
}

function applyLoginPayload(res) {
  APP.user = res.user; APP.pendingLoginRes = res;
  APP.sessionToken = res.sessionToken || APP.sessionToken || '';
  APP.sysConfig = res.sysConfig || {};
  if (Array.isArray(res.adminIssuers) && res.adminIssuers.length) APP.adminIssuers = res.adminIssuers;
  APP.nowInfo = res.now || { isoDate: todayInfo().iso, dateVN: todayInfo().vn, fullStamp: todayInfo().vn + ' - ' + todayInfo().hhmm };
  APP.currentWeek = res.currentWeek || 'Tuần 16'; APP.currentWeekNum = res.currentWeekNum || 16;
  APP.previousWeek = res.previousWeek || 'Tuần 15'; APP.previousWeekNum = res.previousWeekNum || 15;
  APP.weeks = res.weeks || []; APP.classes = res.classes || []; APP.rules = res.rules || [];
  APP.lockedWeeks = res.lockedWeeks || {};
  APP.bcsPositions = res.bcsPositions || ['Sao đỏ 1', 'Sao đỏ 2', 'Bí thư Chi đoàn', 'Lớp trưởng'];
  APP.pendingOverwrites = res.pendingOverwrites || [];
  initAfterLogin(res);
}

function doLogout(forceSkipConfirm) {
  if (!forceSkipConfirm && V39.queue.length > 0 && !confirm('Còn ' + V39.queue.length + ' phiếu trong Giỏ chờ chưa đồng bộ. Bạn vẫn muốn đăng xuất?')) return;
  if (typeof window.stopProCamera === 'function') window.stopProCamera();
  localStorage.removeItem(K_SESSION);
  APP.user = null; APP.sessionToken = ''; APP.pendingLoginRes = null; APP.studentsCache = {};
  hideV396FloatSaveBar();
  document.getElementById('mobileStickySaveBar').classList.add('hidden');
  document.getElementById('v356SdFloatingBar').classList.add('hidden');
  document.getElementById('themePickerOverlay').classList.add('hidden');
  document.getElementById('v39SearchCoach').classList.add('hidden');
  document.getElementById('loginPinInput').value = '';
  document.getElementById('appShell').classList.add('hidden');
  document.getElementById('loginScreen').classList.remove('hidden');
  refreshBiometricButtonsV396();
  updateDockVisibility(); openHub(0);
}

function initAfterLogin(res) {
  const u = APP.user;
  const isAdmin = u.role === 'ADMIN', isStudent = u.role === 'HOC_SINH', isGuard = u.role === 'BAO_VE', isOnThi = u.role === 'GV_ON_THI';
  const isBcsOrSd = (u.role === 'BAN_CAN_SU' || u.role === 'SAO_DO') && u.scope && u.scope !== 'ALL';

  document.body.classList.toggle('role-hocsinh', isStudent);
  document.getElementById('topUserSub').textContent = `${u.name} • ${u.role}${u.scope && u.scope !== 'ALL' ? ' (' + u.scope + ')' : ''}`;
  document.getElementById('homeGreeting').textContent = `Xin chào, ${u.name}`;
  updateGreetingClockV396();
  document.getElementById('pwdRemindBanner').classList.toggle('hidden', !res.needsPasswordChange);

  document.querySelectorAll('.admin-only').forEach(el => el.classList.toggle('hidden', !isAdmin));
  document.querySelectorAll('.staff-only').forEach(el => el.classList.toggle('hidden', isStudent));
  ['btnTabAdminManual', 'btnAdminRunPa1', 'btnAdminCleanDupLes'].forEach(id => { const e = document.getElementById(id); if (e) e.classList.toggle('hidden', !isAdmin); });
  document.getElementById('btnSwitchBcsTop').classList.toggle('hidden', !isBcsOrSd);
  document.getElementById('v39QuickWorkspace').classList.toggle('hidden', isStudent);

  document.getElementById('tileHub1').classList.toggle('hidden', isStudent);
  document.getElementById('tileHub2').classList.toggle('hidden', isStudent || isGuard || isOnThi);
  document.getElementById('tileHub3').classList.remove('hidden');
  document.getElementById('tileHub4').classList.toggle('hidden', isStudent || isGuard);
  document.getElementById('tileHub5').classList.toggle('hidden', isGuard || isOnThi);
  document.getElementById('tileHub6').classList.toggle('hidden', isStudent);
  document.getElementById('tileHub7').classList.remove('hidden');
  document.getElementById('tileHub8').classList.remove('hidden');

  const optSd = document.getElementById('v39OptCamSd'); if (optSd) optSd.classList.toggle('hidden', !isAdmin);
  const cpSd = document.getElementById('cpOptSd'); if (cpSd) cpSd.classList.toggle('hidden', !isAdmin);
  const nav2 = document.getElementById('v39NavSecond'), nav2Lbl = document.getElementById('v39NavSecondLbl');
  if (nav2 && nav2Lbl) { nav2Lbl.textContent = isStudent ? 'Đối soát' : 'Giỏ chờ'; nav2.onclick = () => openHub(isStudent ? 5 : 10); }
  if (res.classStudents && u.scope) APP.studentsCache[u.scope] = res.classStudents;

  updateUrgentTopBadge();
  populateAllDropdowns();
  loadCustomRecentRulesV396();
  try { buildLocalIndexes(JSON.parse(localStorage.getItem(K_CATALOG) || 'null')); } catch (e) { buildLocalIndexes(null); }
  renderCustomRecentChipsV396();
  renderPinUI();
  updateNetworkAndBadges();
  refreshBiometricButtonsV396();
  updateTrashCountBadgeV396();
  if (!isStudent) setTimeout(() => refreshServerTrashCountV396(), 900);
  switchV39QuickMode('CAM');
  restoreQuickDraftV396();
  openHub(0);
  updateDockVisibility();
  if (isAdmin && APP.pendingOverwrites.length > 0) showToast(`Có ${APP.pendingOverwrites.length} đề nghị / cảnh báo đang chờ duyệt.`, 'warn');
}

function showSearchCoachmarkOnce() {
  if (!APP.user) return;
  const coach = document.getElementById('v39SearchCoach'), btn = document.getElementById('v39TopSearchBtn');
  if (!coach || !btn) return;
  coach.innerHTML = APP.user.role === 'HOC_SINH'
    ? '<b>Tìm nhanh điểm cá nhân:</b> Chạm kính lúp để gõ/nói tên, Mã HS, quy chế, gương sáng.'
    : '<b>Tìm kiếm Vạn năng AI:</b> Gõ/nói tên HS, <i>10d1 đi trễ</i>, <i>10e1 điểm cộng</i> — bấm sửa/xóa trực tiếp ngay trong bảng!';
  coach.classList.remove('hidden'); btn.classList.add('pulse-hint');
  setTimeout(() => { coach.classList.add('hidden'); btn.classList.remove('pulse-hint'); }, 3200);
}

function openBcsIdentityModalWithData(stuList, allowClose) {
  const u = APP.user; if (!u || !u.scope || u.scope === 'ALL') return;
  document.getElementById('bcsIdClassLbl').textContent = u.scope;
  document.getElementById('btnCloseBcsIdModal').classList.toggle('hidden', !allowClose);
  document.getElementById('bcsIdPos').innerHTML = APP.bcsPositions.map(p => `<option value="${esc(p)}">${esc(p)}</option>`).join('');
  document.getElementById('bcsIdStudent').innerHTML = `<option value="">-- Chọn Họ tên lớp ${esc(u.scope)} --</option>` + (stuList || []).map(s => `<option value="${esc(s.hoTen)}">${s.stt}. ${esc(s.hoTen)}</option>`).join('');
  document.getElementById('bcsIdCustomName').value = '';
  const warnBox = document.getElementById('bcsDeviceWarnBox'); if (warnBox) warnBox.classList.add('hidden');
  openModal('modalBcsIdentity');
}
function openBcsIdentityManual() {
  if (!APP.user || !APP.user.scope || APP.user.scope === 'ALL') return;
  fetchStudentsCached(APP.user.scope, list => openBcsIdentityModalWithData(list, true));
}
function confirmBcsIdentity() {
  const pos = document.getElementById('bcsIdPos').value;
  const finalName = document.getElementById('bcsIdCustomName').value.trim() || document.getElementById('bcsIdStudent').value.trim();
  if (!finalName) { showToast('Vui lòng chọn hoặc nhập Họ và tên.', 'warn'); return; }
  const scope = APP.user.scope || 'ALL';
  const prevBound = getDeviceOwnersMapV395()[scope] || '';
  const fullDisplay = `${pos} ${scope} - ${finalName}`;
  if (prevBound && normVN(prevBound) !== normVN(finalName)) {
    triggerSensoryFeedbackV396(false);
    showToast(`Cảnh báo thiết bị: Máy này đã gắn tên ${prevBound}. Hệ thống đã ghi nhận và gửi báo cáo bảo mật về Admin!`, 'warn');
    runServer('reportDeviceIdentityMismatchV395', [{
      deviceId: V39.deviceId || 'DEV-UNKNOWN', previousName: prevBound, newName: fullDisplay,
      classScope: scope, userRole: APP.user.role,
      actionContext: 'Đổi tên định danh trên PIN chung lớp ' + scope,
      userAgent: navigator.userAgent || '', escalateToAdmin: true
    }], false);
  }
  recordDeviceOwnerV395(scope, finalName);
  APP.user.name = fullDisplay;
  document.getElementById('topUserSub').textContent = `${APP.user.name} • ${APP.user.role} (${scope})`;
  document.getElementById('homeGreeting').textContent = `Xin chào, ${APP.user.name}`;
  saveSessionLocally({});
  closeModal('modalBcsIdentity');
  showToast('Đã xác nhận định danh: ' + APP.user.name, 'ok');
}

function updateUrgentTopBadge() {
  const isAdmin = APP.user && APP.user.role === 'ADMIN';
  const cnt = (APP.pendingOverwrites || []).length;
  const btn = document.getElementById('btnAdminUrgentTop'), num = document.getElementById('urgentCountTop');
  if (num) num.textContent = cnt;
  if (btn) btn.classList.toggle('hidden', !isAdmin);
}
function updateDockVisibility() {
  const dock = document.getElementById('v39DockWrap'); if (!dock) return;
  const pickerOpen = !document.getElementById('themePickerOverlay').classList.contains('hidden');
  dock.classList.toggle('hidden', !APP.user || pickerOpen);
  if (!APP.user || pickerOpen) return;
  const h = APP.activeHub;
  document.getElementById('v39NavHome').classList.toggle('active', h === 0);
  document.getElementById('v39NavSecond').classList.toggle('active', h === 10 || (APP.user.role === 'HOC_SINH' && h === 5));
  document.getElementById('v39NavRank').classList.toggle('active', h === 3);
  document.getElementById('v39NavSettings').classList.toggle('active', h === 6);
}

function openHub(n) {
  APP.activeHub = Number(n) || 0;
  hideV396FloatSaveBar();
  for (let i = 0; i <= 10; i++) {
    const sec = document.getElementById('viewHub' + i);
    if (sec) sec.classList.toggle('hidden', i !== APP.activeHub);
  }
  updateDockVisibility();
  if (typeof updateMobileStickySaveBar === 'function') updateMobileStickySaveBar();
  if (typeof syncSdFloatingBar === 'function') syncSdFloatingBar();
  window.scrollTo({ top: 0, behavior: 'smooth' });

  if (APP.activeHub === 1 && typeof switchHub1Tab === 'function') switchHub1Tab('h1LessonPanel', document.querySelector('#hub1Tabs .tab-btn[data-tab="h1Lesson"]'));
  else if (APP.activeHub === 2 && typeof loadLaborGloryList === 'function') loadLaborGloryList();
  else if (APP.activeHub === 3 && typeof loadRankingData === 'function') loadRankingData();
  else if (APP.activeHub === 4 && typeof loadDailyReportData === 'function') loadDailyReportData();
  else if (APP.activeHub === 5 && typeof initHub5ByRole === 'function') initHub5ByRole();
  else if (APP.activeHub === 6 && typeof initHub6Admin === 'function') { initHub6Admin(); refreshBiometricButtonsV396(); }
  else if (APP.activeHub === 7 && typeof openHub7Default === 'function') openHub7Default();
  else if (APP.activeHub === 8 && typeof loadHub8DocsV32 === 'function') loadHub8DocsV32();
  else if (APP.activeHub === 9 && typeof renderQuickRulesCatalog === 'function') renderQuickRulesCatalog();
  else if (APP.activeHub === 10) renderHub10Queue();
}
function goHome() { openHub(0); }

function populateAllDropdowns() {
  const weeks = (APP.weeks && APP.weeks.length) ? APP.weeks : Array.from({ length: 35 }, (_, i) => ({ name: 'Tuần ' + (i + 1), label: 'Tuần ' + (i + 1) }));
  const weekOpts = weeks.map(w => `<option value="${esc(w.name)}">${esc(w.label || w.name)}</option>`).join('');
  ['recWeek', 'lesWeek', 'manWeek', 'ldWeek', 'dvWeek', 'rkWeek', 'rkFromW', 'rkToW', 'stWeek', 'stFromW', 'stToW',
    'prWeek', 'prCompareW', 'prFromW', 'prToW', 'laWeek', 'laFromW', 'laToW', 'bwWeek', 'bwFromW', 'bwToW',
    'drWeek', 'drFromW', 'drToW', 'gvWeek', 'gvFromW', 'gvToW', 'asWeek', 'asFromW', 'asToW', 'vnWeek', 'vnFromW', 'vnToW',
    'apStuWeek', 'apWeek', 'cfgRevSyncWeek', 'recalcFromW', 'recalcToW', 'sdDutyWeek', 'sdRepWeek', 'dupWeek', 'dupFromW', 'dupToW'].forEach(id => {
    const el = document.getElementById(id); if (!el) return;
    el.innerHTML = weekOpts;
    el.value = (id === 'prCompareW') ? (APP.previousWeek || 'Tuần 15') : (id.endsWith('FromW') ? 'Tuần 10' : (APP.currentWeek || 'Tuần 16'));
  });

  const allClasses = APP.classes || [];
  const u = APP.user || { scope: 'ALL', role: 'HOC_SINH' };
  const scopedClasses = (u.scope && u.scope !== 'ALL' && (u.role === 'BAN_CAN_SU' || u.role === 'GVCN'))
    ? allClasses.filter(c => c.lop === u.scope) : allClasses;
  const clsOptsAll = allClasses.map(c => `<option value="${esc(c.lop)}">${esc(c.lop)}${c.gvcn ? (' — ' + esc(c.gvcn)) : ''}</option>`).join('');
  const clsOptsScoped = (scopedClasses.length ? scopedClasses : allClasses).map(c => `<option value="${esc(c.lop)}">${esc(c.lop)}${c.gvcn ? (' — ' + esc(c.gvcn)) : ''}</option>`).join('');
  const withAll = '<option value="ALL">Tất cả 25 lớp</option>' + clsOptsAll;

  ['v39AttCls', 'recClass', 'lesClass', 'lvClass', 'manClass', 'dvClass', 'apClass', 'h5bClass', 'admStuClass', 'w19AttClass', 'syImportClass', 'rkExportClassSel', 'sdFormClass', 'bcsFormClass'].forEach(id => {
    const el = document.getElementById(id); if (!el) return;
    el.innerHTML = (id === 'lesClass' || id === 'apClass') ? clsOptsScoped : clsOptsAll;
    if (u.scope && u.scope !== 'ALL' && Array.from(el.options).some(o => o.value === u.scope)) el.value = u.scope;
  });
  ['stClass', 'bwClass', 'drClass', 'gvClass', 'asClass', 'vnClass', 'sdFilterClass', 'bcsFilterClass', 'sdRepClass'].forEach(id => {
    const el = document.getElementById(id); if (!el) return;
    el.innerHTML = withAll;
    if (u.scope && u.scope !== 'ALL' && (id === 'gvClass' || id === 'drClass' || id === 'asClass') && Array.from(el.options).some(o => o.value === u.scope)) el.value = u.scope;
  });
  const btvSel = document.getElementById('btvFormClass');
  if (btvSel) btvSel.innerHTML = '<option value="Giáo viên">Giáo viên</option>' + clsOptsAll;

  const issuerSel = document.getElementById('docSignIssuerSel');
  if (issuerSel) issuerSel.innerHTML = (APP.adminIssuers || []).map((x, i) => `<option value="${i}">${esc(x.name)} (${esc(x.title)})</option>`).join('');

  const td = getTodayIso(), ym = getThisMonthYM(), tm = getNowTimeHHMM();
  ['v39QuickDate', 'v39AttDate', 'recDate', 'lesDate', 'lvDate', 'dvFromDate', 'dvToDate', 'rkDate', 'stDate', 'laDate', 'bwDate', 'drDate', 'gvDate', 'vnDate', 'h5bDate', 'sdAttDate', 'sdRepDate', 'dupDate', 'sdDutyDate', 'docUpDate'].forEach(id => { const el = document.getElementById(id); if (el) el.value = td; });
  ['rkMonth', 'stMonth', 'laMonth', 'bwMonth', 'drMonth', 'gvMonth', 'vnMonth', 'sdExportMonth', 'sdRepMonth'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ym; });
  ['v39QuickTime', 'recTime', 'lvTime', 'sdAttTime'].forEach(id => { const el = document.getElementById(id); if (el) el.value = tm; });
  ensureVoiceInputsDecorated();
}

function showUndoBanner(res, desc) {
  if (!res || !Array.isArray(res.writtenRows) || !res.writtenRows.length) return;
  APP.undoState = { rows: res.writtenRows, savedAt: res.savedAt || Date.now(), deadline: Date.now() + 5 * 60 * 1000, desc: desc || 'Vừa lưu dữ liệu' };
  document.getElementById('undoDesc').textContent = APP.undoState.desc;
  document.getElementById('undoBanner').classList.remove('hidden');
  document.getElementById('undoPillBtn').classList.add('hidden');
  clearInterval(APP.undoTimer);
  APP.undoTimer = setInterval(() => {
    if (!APP.undoState) { clearInterval(APP.undoTimer); return; }
    const rem = Math.max(0, Math.floor((APP.undoState.deadline - Date.now()) / 1000));
    const txt = `${String(Math.floor(rem / 60)).padStart(2, '0')}:${String(rem % 60).padStart(2, '0')}`;
    document.getElementById('undoCountdown').textContent = txt;
    document.getElementById('undoPillTimer').textContent = txt;
    if (rem <= 0) {
      APP.undoState = null; clearInterval(APP.undoTimer);
      document.getElementById('undoBanner').classList.add('hidden');
      document.getElementById('undoPillBtn').classList.add('hidden');
    }
  }, 1000);
}
function minimizeUndoBannerV31() { document.getElementById('undoBanner').classList.add('hidden'); if (APP.undoState) document.getElementById('undoPillBtn').classList.remove('hidden'); }
function restoreUndoBannerV31() { if (!APP.undoState) return; document.getElementById('undoPillBtn').classList.add('hidden'); document.getElementById('undoBanner').classList.remove('hidden'); }
function triggerUndoRecent() {
  if (!APP.undoState) return;
  const rows = APP.undoState.rows.slice();
  const savedAt = APP.undoState.savedAt || Date.now();
  APP.undoState = null; clearInterval(APP.undoTimer);
  document.getElementById('undoBanner').classList.add('hidden');
  document.getElementById('undoPillBtn').classList.add('hidden');
  runServer('undoRecentSubmission', [{ userRole: APP.user.role, userName: APP.user.name, writtenRows: rows, savedAt }], 'Đang thu hồi bản ghi...', res => {
    showToast((res && res.message) || 'Đã thu hồi.', (res && res.success) ? 'ok' : 'err');
    if (res && res.success) refreshServerTrashCountV396();
  });
}

// ============================================================================
// 8. ĐỒNG BỘ DANH MỤC MÃ HÓA, NGĂN GỢI Ý 6 NHÓM CÓ DẤU X & QUÉT THẺ
// ============================================================================
async function syncOfflineCatalogV39(silent, forcePublic) {
  if (!navigator.onLine) {
    if (!silent) showToast('Đang ngoại tuyến — dùng danh sách đã lưu trên máy.', 'warn');
    return;
  }
  const btn = document.getElementById('v39CatStatus');
  if (btn && !silent) btn.textContent = 'Đang nạp...';
  const isLoggedStaff = !forcePublic && !!(APP.sessionToken && APP.user && APP.user.role !== 'HOC_SINH');

  if (!isLoggedStaff) {
    if (!silent) showToast('Đang cập nhật Danh mục Quy chế & 25 Lớp...', 'warn');
    try {
      const resp = await fetch(getApiUrl() + '?action=get_public_catalog&t=' + Date.now(), {
        method: 'GET', credentials: 'omit', redirect: 'follow', cache: 'no-store'
      });
      const data = await resp.json();
      if (data && data.success) {
        if (Array.isArray(data.rules) && data.rules.length) APP.rules = data.rules;
        if (data.saoDoScheduleConfig) V39.saoDoCfg = data.saoDoScheduleConfig;
        buildLocalIndexes(Object.assign({}, JSON.parse(localStorage.getItem(K_CATALOG) || '{}'), {
          rules: data.rules, saoDoScheduleConfig: data.saoDoScheduleConfig
        }));
      }
    } catch (e) {}
    return;
  }

  if (!silent) showToast('Đang cập nhật 1.045 HS, Sao đỏ & Quy chế (kênh mã hóa)...', 'warn');
  runServer('getOfflineCatalogV39', [{ forceRefresh: !silent }], false, data => {
    if (data && data.success && (data.studentsByClass || data.classes)) {
      data._savedAt = Date.now();
      data.syncedAt = data._savedAt;
      if (!data.classes && data.studentsByClass) data.classes = data.studentsByClass;
      if (!data.studentsByClass && data.classes) data.studentsByClass = data.classes;
      if (Array.isArray(data.rules) && data.rules.length) APP.rules = data.rules;
      if (data.saoDoScheduleConfig) V39.saoDoCfg = data.saoDoScheduleConfig;
      try { localStorage.setItem(K_CATALOG, JSON.stringify(data)); } catch (e) {}
      buildLocalIndexes(data);
      if (!silent) {
        triggerSensoryFeedbackV396(true);
        showToast(`Đã cập nhật ${V39.studentsFlat.length} học sinh (25 lớp) sẵn sàng Offline!`, 'ok');
      }
      return;
    }
    runServer('getCompactSearchIndexV34', [!silent], false, alt => {
      if (alt && alt.success && Array.isArray(alt.students)) {
        const byCls = {};
        alt.students.forEach(s => {
          const isArr = Array.isArray(s);
          const maHS = isArr ? String(s[0] || '') : String(s.maHS || s.id || '');
          const hoTen = isArr ? String(s[1] || '') : String(s.hoTen || s.n || '');
          const c = isArr ? String(s[2] || '') : String(s.lop || s.c || '');
          const dob = isArr ? String(s[3] || '') : String(s.ngaySinh || s.d || '');
          if (!c || !hoTen) return;
          if (!byCls[c]) byCls[c] = [];
          byCls[c].push({ maHS, hoTen, ngaySinh: dob });
        });
        const catObj = { studentsByClass: byCls, classes: byCls, rules: APP.rules || [], _savedAt: Date.now(), syncedAt: Date.now() };
        try { localStorage.setItem(K_CATALOG, JSON.stringify(catObj)); } catch (e) {}
        buildLocalIndexes(catObj);
        if (!silent) { triggerSensoryFeedbackV396(true); showToast(`Đã cập nhật ${V39.studentsFlat.length} học sinh Offline!`, 'ok'); }
      } else if (!silent) {
        if (btn) btn.textContent = V39.studentsFlat.length ? `${V39.studentsFlat.length} HS` : 'Nạp DS';
        showToast('Không thể cập nhật dữ liệu lúc này — thử lại sau nhé.', 'err');
      }
    }, () => {
      if (btn) btn.textContent = V39.studentsFlat.length ? `${V39.studentsFlat.length} HS` : 'Nạp DS';
    });
  }, () => {
    if (btn) btn.textContent = V39.studentsFlat.length ? `${V39.studentsFlat.length} HS` : 'Nạp DS';
    if (!silent) showToast('Không thể cập nhật dữ liệu lúc này.', 'err');
  });
}
window.syncOfflineCatalogV37 = syncOfflineCatalogV39;

// NGĂN GỢI Ý THÔNG MINH 1 HÀNG 6 NHÓM (CÓ DẤU X Ở ★ HAY DÙNG — TIẾT KIỆM 75% DIỆN TÍCH)
function getEffectivePtsV397(item) {
  const parent = V39.rulesByCode.get(String(item.code));
  if (parent && parent.diem !== undefined && !isNaN(Number(parent.diem))) return Number(parent.diem);
  return item.defPts !== undefined ? Number(item.defPts) : -2;
}
function getFavItemsForDrawerV397() {
  const favCat = V397_RULE_CATS[0];
  const base = (favCat.items || []).slice();
  const seen = new Set(base.map(it => it.code + '|' + normVN(it.detail)));
  // Bổ sung tối đa 4 lỗi hay chấm nhất theo thói quen thực tế của thiết bị
  Object.keys(V39.favUsageMap || {})
    .sort((a, b) => (V39.favUsageMap[b] || 0) - (V39.favUsageMap[a] || 0))
    .slice(0, 6)
    .forEach(k => {
      if (seen.has(k)) return;
      const [code, dNorm] = k.split('|');
      const found = QUICK_RULE_CHIPS_V39.find(x => x.code === code && normVN(x.detail) === dNorm);
      if (found) { seen.add(k); base.unshift(found); }
    });
  return base.filter(it => !V39.hiddenFavKeys.has(it.code + '|' + normVN(it.detail)));
}
function hideFavChipV397(ev, key, ctx) {
  if (ev) ev.stopPropagation();
  V39.hiddenFavKeys.add(key);
  try { localStorage.setItem(K_HIDDEN_FAVS, JSON.stringify(Array.from(V39.hiddenFavKeys))); } catch (e) {}
  renderV397CatBar(ctx);
  showToast('Đã ẩn thẻ khỏi mục ★ Hay dùng (bấm Khôi phục để lấy lại).', 'ok');
}
function restoreHiddenFavsV397(ctx) {
  V39.hiddenFavKeys.clear();
  try { localStorage.removeItem(K_HIDDEN_FAVS); } catch (e) {}
  renderV397CatBar(ctx);
  showToast('Đã khôi phục toàn bộ gợi ý ★ Hay dùng!', 'ok');
}
function toggleV397CatDrawer(ctx, catId) {
  V39.openDrawer[ctx] = (V39.openDrawer[ctx] === catId) ? '' : catId;
  renderV397CatBar(ctx);
}

function renderV397CatBar(ctx) {
  const tabsEl = document.getElementById('v397CatTabs' + ctx);
  const drawerEl = document.getElementById('v397CatDrawer' + ctx);
  if (!tabsEl || !drawerEl) return;

  const openId = V39.openDrawer[ctx] || '';
  tabsEl.innerHTML = V397_RULE_CATS.map(cat => {
    const on = openId === cat.id;
    return `<button type="button" class="v397-cat-tab ${cat.cls || ''} ${on ? 'active' : ''}" onclick="toggleV397CatDrawer('${ctx}','${cat.id}')">${esc(cat.label)}${on ? ' ▴' : ''}</button>`;
  }).join('');

  if (!openId) { drawerEl.classList.add('hidden'); drawerEl.innerHTML = ''; return; }
  const cat = V397_RULE_CATS.find(c => c.id === openId);
  if (!cat) { drawerEl.classList.add('hidden'); return; }

  const items = openId === 'FAV' ? getFavItemsForDrawerV397() : (cat.items || []);
  const pickedSet = new Set();
  if (ctx === 'Q') (V39.rules || []).forEach(r => pickedSet.add(r.code + '|' + normVN(r.detail)));
  else if (ctx === 'A' && V39.attRule) pickedSet.add(V39.attRule.code + '|' + normVN(V39.attRule.detail));
  else if (ctx === 'C' && V39.camOverrideRule) pickedSet.add(V39.camOverrideRule.code + '|' + normVN(V39.camOverrideRule.detail));

  const showRestore = openId === 'FAV' && V39.hiddenFavKeys.size > 0;
  const chipsHtml = items.length
    ? items.map((it, idx) => {
        const diem = getEffectivePtsV397(it);
        const key = it.code + '|' + normVN(it.detail);
        const on = pickedSet.has(key);
        const tone = diem < 0 ? 'minus' : (diem > 0 ? 'plus' : '');
        const cleanShort = String(it.short || it.detail).replace(/\s*\([+-]?\d+đ\)\s*$/i, '').trim();
        const ptsTxt = `(${diem > 0 ? '+' : ''}${diem}đ)`;
        const xBtn = (openId === 'FAV')
          ? `<button type="button" class="v397-chip-x" title="Ẩn gợi ý này" onclick="hideFavChipV397(event,'${esc(key).replace(/'/g, "\\'")}','${ctx}')">×</button>`
          : '';
        return `<span class="chip ${tone} ${on ? 'active' : ''} ${xBtn ? 'has-x' : ''}" data-cidx="${idx}"><span>${esc(cleanShort)} ${ptsTxt}</span>${xBtn}</span>`;
      }).join('')
    : '<span class="text-muted" style="font-size:12px;">Bạn đã ẩn hết gợi ý — bấm Khôi phục để mở lại.</span>';

  drawerEl.classList.remove('hidden');
  drawerEl.innerHTML =
    `<div class="v397-drawer-hd"><span>${esc(cat.label)} • Chạm để chọn${openId === 'FAV' ? ' (bấm × để ẩn bớt)' : ''}</span>` +
    `<div class="flex" style="gap:5px;">${showRestore ? `<button type="button" class="v39-clear-mini" onclick="restoreHiddenFavsV397('${ctx}')">Khôi phục</button>` : ''}` +
    `<button type="button" class="v39-clear-mini" onclick="toggleV397CatDrawer('${ctx}','${openId}')">Thu gọn</button></div></div>` +
    `<div class="chip-wrap" style="margin-top:2px;">${chipsHtml}</div>`;

  drawerEl.querySelectorAll('.chip[data-cidx]').forEach(el => {
    el.onclick = () => {
      const it = items[Number(el.getAttribute('data-cidx'))]; if (!it) return;
      const diem = getEffectivePtsV397(it);
      const ruleObj = { code: it.code, detail: it.detail, diem };
      recordFavUsageV397(ruleObj);
      if (ctx === 'Q') {
        const k = ruleObj.code + '|' + normVN(ruleObj.detail);
        const ex = V39.rules.findIndex(x => (x.code + '|' + normVN(x.detail)) === k);
        if (ex >= 0) V39.rules.splice(ex, 1); else V39.rules.push(ruleObj);
        renderV39Rules(); renderV397CatBar('Q'); saveQuickDraftV396();
      } else if (ctx === 'A') {
        V39.attRule = ruleObj;
        renderV397CatBar('A'); renderV39AttList(); saveQuickDraftV396();
      } else if (ctx === 'C') {
        V39.camOverrideRule = ruleObj;
        renderCamOverrideUI();
      }
      triggerSensoryFeedbackV396(true);
    };
  });
}

function toggleCamOverrideBoxV397() {
  V39.camOvOpen = !V39.camOvOpen;
  const hd = document.getElementById('v397CamOvToggle');
  const bd = document.getElementById('v397CamOvBody');
  if (hd) hd.classList.toggle('open', V39.camOvOpen);
  if (bd) bd.classList.toggle('hidden', !V39.camOvOpen);
  if (V39.camOvOpen) renderV397CatBar('C');
}

function switchV39QuickMode(mode) {
  if (mode === 'SEARCH') { openV35SearchModal(); return; }
  V39.mode = mode || 'CAM';
  ['CAM', 'QUICK', 'ATT'].forEach(m => {
    const idBtn = m === 'CAM' ? 'v39ModeCam' : (m === 'QUICK' ? 'v39ModeQuick' : 'v39ModeAtt');
    const idPane = m === 'CAM' ? 'v39PaneCam' : (m === 'QUICK' ? 'v39PaneQuick' : 'v39PaneAtt');
    const b = document.getElementById(idBtn), p = document.getElementById(idPane);
    if (b) b.classList.toggle('active', V39.mode === m);
    if (p) p.classList.toggle('hidden', V39.mode !== m);
  });
  hideV396FloatSaveBar();
  if (V39.mode === 'CAM') { renderPinUI(); renderCamOverrideUI(); }
  else if (V39.mode === 'QUICK') { renderV39Targets(); renderV39Rules(); renderQuickRuleChips(); renderCustomRecentChipsV396(); renderPinnedNoteBarV396('QUICK'); }
  else if (V39.mode === 'ATT') { onV39AttClassChanged(); renderV39AttChips(); renderPinnedNoteBarV396('ATT'); }
  ensureVoiceInputsDecorated();
}

function loadPinnedRulesV39() {
  try {
    const arr = JSON.parse(localStorage.getItem(K_PIN) || 'null');
    if (Array.isArray(arr) && arr.length) V39.pinnedRules = arr;
  } catch (e) {}
}
function savePinnedRulesV39() {
  try { localStorage.setItem(K_PIN, JSON.stringify(V39.pinnedRules)); } catch (e) {}
  renderPinUI();
}
function syncActivePinVisualsV403() {
  const activeList = V39.camOverrideRule ? [V39.camOverrideRule] : ((V39.pinnedRules && V39.pinnedRules.length) ? V39.pinnedRules : [{ code: '2001', detail: 'Đi học trễ', diem: -2 }]);
  const isOverride = !!V39.camOverrideRule;
  const totalPts = activeList.reduce((s, r) => s + (Number(r.diem) || 0), 0);
  const toneCls = isOverride ? 'is-override' : (totalPts > 0 ? 'is-plus' : (totalPts < 0 ? 'is-minus' : 'is-neutral'));
  const txt = activeList.map(r => `[${r.code}] ${r.detail} (${Number(r.diem) > 0 ? '+' : ''}${Number(r.diem) || 0}đ)`).join(' + ');

  const bar = document.getElementById('v39ActivePinBar');
  if (bar) {
    bar.className = 'v39-pin-bar v403-pin-alert ' + toneCls;
    bar.innerHTML = `<span class="v403-pulse-dot"></span><div style="flex:1;min-width:0;line-height:1.3;"><div style="font-size:10.5px;opacity:0.9;text-transform:uppercase;letter-spacing:0.04em;font-weight:800;">${isOverride ? 'ĐANG ĐỔI LỖI TẠM THỜI (1 LƯỢT)' : 'ĐANG GHIM ÁP DỤNG KHI QUÉT THẺ'}</div><div style="font-size:13px;font-weight:900;">${esc(txt)}</div></div><button type="button" class="v403-pin-chg-btn" onclick="openV39PinPicker()">Đổi lỗi</button>`;
  }
  const hud = document.getElementById('cpPinnedHudV403');
  const hudTxt = document.getElementById('cpPinnedHudTxt');
  if (hud && hudTxt) {
    hud.className = 'v403-cam-hud ' + toneCls;
    hudTxt.textContent = (isOverride ? '1 LƯỢT: ' : 'ĐANG CHẤM: ') + txt;
  }
}

function openPinPickerFromCameraV403() {
  if (window.CvaScannerPro && typeof window.CvaScannerPro.stop === 'function') { try { window.CvaScannerPro.stop(); } catch (e) {} }
  openV39PinPicker();
}

function renderPinUI() {
  const list = V39.pinnedRules || [];
  const sub = document.getElementById('v39TilePinSub'), tile = document.getElementById('v39TilePin');
  if (sub) sub.textContent = list.length ? list.map(r => r.detail).join(' + ') : 'Đi học trễ';
  if (tile) tile.classList.toggle('pinned-on', list.length > 0);
  syncActivePinVisualsV403();
}
function openV39PinPicker() {
  const inp = document.getElementById('v39PinSearchInp'); if (inp) inp.value = '';
  renderV39PinList();
  openModal('modalV39PinPicker');
}
function renderV39PinList() {
  const q = (document.getElementById('v39PinSearchInp') || {}).value || '';
  const tagsBox = document.getElementById('v39PinPickedTags');
  if (tagsBox) {
    tagsBox.innerHTML = (V39.pinnedRules || []).map((r, i) => `<span class="v39-tag ${r.diem < 0 ? 'neg' : (r.diem > 0 ? 'pos' : '')}" onclick="V39.pinnedRules.splice(${i},1);savePinnedRulesV39();renderV39PinList();">[${esc(r.code)}] ${esc(r.detail)} ✕</span>`).join('');
  }
  const items = q.trim() ? searchRulesSmartV39(q, 50).items : V39.searchableRules.filter(r => !r.isParentComposite).slice(0, 50);
  const pickedSet = new Set((V39.pinnedRules || []).map(r => r.code + '|' + normVN(r.detail)));
  const box = document.getElementById('v39PinRuleList'); if (!box) return;
  box.innerHTML = items.map((r, idx) => {
    const on = pickedSet.has(r.code + '|' + normVN(r.detail));
    return `<div class="stu-item ${on ? 'selected' : ''}" data-pi="${idx}"><span style="flex:1;"><span class="pill pill-cyan" style="font-size:10.5px;">${esc(r.code)}</span> ${esc(r.detail)}</span><b class="${r.diem < 0 ? 'text-err' : (r.diem > 0 ? 'text-ok' : '')}">${r.diem > 0 ? '+' : ''}${r.diem}đ</b></div>`;
  }).join('') || '<div class="text-muted text-center" style="padding:10px;">Không tìm thấy lỗi phù hợp.</div>';
  box.querySelectorAll('.stu-item').forEach((el, idx) => {
    el.onclick = () => {
      const r = items[idx], key = r.code + '|' + normVN(r.detail);
      const exIdx = V39.pinnedRules.findIndex(x => (x.code + '|' + normVN(x.detail)) === key);
      if (exIdx >= 0) V39.pinnedRules.splice(exIdx, 1);
      else V39.pinnedRules.push({ code: r.code, detail: r.detail, diem: r.diem });
      savePinnedRulesV39(); renderV39PinList(); triggerSensoryFeedbackV396(true);
    };
  });
}
function resetV39PinDefault() {
  V39.pinnedRules = [{ code: '2001', detail: 'Đi học trễ', diem: -2 }];
  savePinnedRulesV39(); renderV39PinList();
}

function renderCamOverrideUI() {
  setTimeout(() => { if (typeof syncActivePinVisualsV403 === 'function') syncActivePinVisualsV403(); }, 0);
  const tagBox = document.getElementById('v39CamOverrideTag');
  const badge = document.getElementById('v397CamOvBadge');
  if (badge) {
    badge.innerHTML = V39.camOverrideRule
      ? `<span class="text-err">• Đang chọn: [${esc(V39.camOverrideRule.code)}] ${esc(V39.camOverrideRule.detail)}</span>`
      : '(đang dùng lỗi ghim)';
  }
  if (tagBox) {
    tagBox.innerHTML = V39.camOverrideRule
      ? `<span class="v39-tag ${V39.camOverrideRule.diem < 0 ? 'neg' : 'pos'}" onclick="clearCamOverrideRule()">Đang chọn thay thế: [${esc(V39.camOverrideRule.code)}] ${esc(V39.camOverrideRule.detail)} ✕</span>`
      : '';
  }
  if (V39.camOvOpen) renderV397CatBar('C');
}
function clearCamOverrideRule() { V39.camOverrideRule = null; renderCamOverrideUI(); }
function onV39CamOverrideInput() {
  const q = (document.getElementById('v39CamOverrideInp') || {}).value || '', drop = document.getElementById('v39CamOverrideDrop');
  if (!drop) return; if (!q.trim()) { drop.classList.add('hidden'); return; }
  const items = searchRulesSmartV39(q, 20).items; drop.classList.remove('hidden');
  drop.innerHTML = items.map((r, i) => `<div class="v39-drop-row" data-coi="${i}"><span><span class="pill pill-cyan" style="font-size:10.5px;">${esc(r.code)}</span> ${esc(r.detail)}</span><b class="${r.diem < 0 ? 'text-err' : 'text-ok'}">${r.diem > 0 ? '+' : ''}${r.diem}đ</b></div>`).join('')
    || '<div class="text-muted text-center" style="padding:8px;">Không tìm thấy mục điểm.</div>';
  drop.querySelectorAll('.v39-drop-row').forEach((el, i) => {
    el.onclick = () => {
      V39.camOverrideRule = { code: items[i].code, detail: items[i].detail, diem: items[i].diem };
      document.getElementById('v39CamOverrideInp').value = ''; drop.classList.add('hidden');
      renderCamOverrideUI(); triggerSensoryFeedbackV396(true);
    };
  });
}

function onV39CamDigits() {
  const raw = (document.getElementById('v39CamDigits') || {}).value || '', drop = document.getElementById('v39CamDigitsDrop');
  if (!drop) return;
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 3) { drop.classList.add('hidden'); return; }
  const hits = searchStudentsSmartV39(digits, 15).items;
  drop.classList.remove('hidden');
  drop.innerHTML = hits.length
    ? hits.map((s, i) => `<div class="v39-drop-row" data-cdi="${i}"><div><b>${esc(s.hoTen)}</b><div class="text-muted" style="font-size:11px;">Mã: ${esc(s.maHS)} • NS: ${esc(s.ngaySinh || '---')}</div></div><span class="pill pill-cyan">${esc(s.lop)}</span></div>`).join('')
    : `<div class="text-muted text-center" style="padding:8px;">Không thấy HS khớp số "${esc(digits)}"</div>`;
  drop.querySelectorAll('.v39-drop-row').forEach((el, i) => {
    el.onclick = () => {
      document.getElementById('v39CamDigits').value = ''; drop.classList.add('hidden');
      v39HandleScannedStudent(hits[i], '4 số cuối');
    };
  });
}

function openProCamera(modeOverride) {
  if (modeOverride && document.getElementById('v39CamModeSel')) document.getElementById('v39CamModeSel').value = modeOverride;
  if (modeOverride && document.getElementById('cpModeSel')) document.getElementById('cpModeSel').value = modeOverride;
  if (typeof window.startProCamera === 'function') window.startProCamera(modeOverride);
  else showToast('Đang tải mô-đun Camera, thử chạm lại sau 1 giây.', 'warn');
}

function showSaveConfirmBarV397(ctx, msg, isQueued) {
  const id = ctx === 'ATT' ? 'v397SaveConfirmA' : (ctx === 'CAM' ? 'v397SaveConfirmCam' : (ctx === 'REC' ? 'v397SaveConfirmR' : 'v397SaveConfirmQ'));
  const el = document.getElementById(id); if (!el) return;
  el.className = 'v397-save-confirm' + (isQueued ? ' queued' : '');
  el.innerHTML = `<span>${isQueued ? '● ' : '✓ '}${esc(msg)}</span>` +
    (isQueued ? `<button type="button" class="v39-clear-mini" onclick="openHub(10)">Mở Giỏ chờ</button>` : `<button type="button" class="v39-clear-mini" onclick="this.parentElement.classList.add('hidden')">✕</button>`);
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.add('hidden'), 9000);
}

function v39HandleScannedStudent(st, sourceNote, modeOverride, photoTimeOpt) {
  if (!st) return;
  triggerSensoryFeedbackV396(true);
  const mode = modeOverride || (document.getElementById('cpModeSel') || document.getElementById('v39CamModeSel') || {}).value || 'PIN';
  if (mode === 'ADD_TO_BATCH') {
    addV39Target({ lop: st.lop, maHS: st.maHS, hoTen: st.hoTen, isCollective: false });
    showToast(`Đã nối thêm ${st.hoTen} (${st.lop}) vào Nhập nhanh!`, 'ok');
    return;
  }
  if (mode === 'SHEET') { v39OpenCardSheetForStudent(st); return; }
  if (mode === 'SAO_DO_ATT' && APP.user && APP.user.role === 'ADMIN') {
    const td = todayInfo();
    runServer('saveSaoDoAttendanceBatchV352', [{
      userRole: APP.user.role, userName: APP.user.name, source: 'QR',
      entries: [{ date: td.vn, timeHHMM: td.hhmm, lop: st.lop, maHS: st.maHS, hoTen: st.hoTen, chucDanh: 'Sao đỏ', status: 'CO_MAT', note: 'Quét thẻ QR' }]
    }], false, res => showToast((res && res.message) || `Đã điểm danh Sao đỏ ${st.hoTen}!`, (res && res.success) ? 'ok' : 'err'));
    return;
  }
  const rulesToUse = V39.camOverrideRule ? [V39.camOverrideRule] : (V39.pinnedRules.length ? V39.pinnedRules.slice() : [{ code: '2001', detail: 'Đi học trễ', diem: -2 }]);
  const td = todayInfo();
  const useIso = (photoTimeOpt && photoTimeOpt.isoDate) ? photoTimeOpt.isoDate : td.iso;
  const useHhmm = (photoTimeOpt && photoTimeOpt.hhmm) ? photoTimeOpt.hhmm : td.hhmm;
  const isBatchGallery = /Thư viện/i.test(String(sourceNote || ''));
  const timeTagNote = (photoTimeOpt && photoTimeOpt.fromExif) ? ' (EXIF)' : '';
  const enq = enqueueV39Batch([{ lop: st.lop, maHS: st.maHS, hoTen: st.hoTen, isCollective: false }], rulesToUse, useIso, useHhmm, (sourceNote || 'Quét thẻ V40.3') + timeTagNote, 'DISCIPLINE', null, true);
  if (enq && enq.blockedDup) {
    showToast(`${st.hoTen} (${st.lop}) đã có trong Giỏ chờ với lỗi này — đã chặn trùng!`, 'warn');
    return;
  }
  if (V39.camOverrideRule && !isBatchGallery && document.getElementById('v39CamOverrideOnce') && document.getElementById('v39CamOverrideOnce').checked) {
    V39.camOverrideRule = null; renderCamOverrideUI();
  }
  const ruleLbl = rulesToUse.map(r => r.detail).join(' + ');
  showToast(`Đã lưu Giỏ chờ (${V39.queue.length}): ${st.hoTen} (${st.lop}) — ${ruleLbl} (${useHhmm})`, 'ok');
  showSaveConfirmBarV397('CAM', `Đã lưu vào Giỏ chờ (${V39.queue.length} phiếu): ${st.hoTen} (${st.lop}) — ${ruleLbl} lúc ${useHhmm}`, true);
}
window.v39HandleScannedStudent = v39HandleScannedStudent;

function v39OpenCardSheetForStudent(st) {
  if (!st) return;
  V39.lastScannedStu = st;
  document.getElementById('v39SheetStuTitle').textContent = `${st.hoTen} • ${st.lop}`;
  document.getElementById('v39SheetStuMeta').innerHTML = `Mã VnEdu: <b>${esc(st.maHS)}</b> • Ngày sinh: <b class="text-royal">${esc(st.ngaySinh || '---')}</b> • GVCN: <b>${esc(st.gvcn || '---')}</b>`;
  const quick = [
    { code: '2001', detail: 'Đi học trễ', diem: -2 },
    { code: '2003', detail: 'Không đeo bảng tên / Thiếu bảng tên', diem: -3 },
    { code: '2003', detail: 'Không sơ vin (không bỏ áo vào quần)', diem: -3 },
    { code: '2003', detail: 'Đi dép lê / Đạp quai hậu / Sai giày dép', diem: -3 },
    { code: '2006', detail: 'Không đội mũ bảo hiểm / Không cài quai', diem: -15 },
    { code: '2019', detail: 'Sử dụng điện thoại trong giờ học', diem: -20 },
    { code: '2017', detail: 'Nói tục, chửi thề trong lớp học / sân trường', diem: -10 },
    { code: '1007', detail: 'Nghỉ học có phép buổi sáng (SP)', diem: -2 },
    { code: '1009', detail: 'Nghỉ học không phép buổi sáng (SK)', diem: -5 },
    { code: '3001', detail: 'Nhặt của rơi trả lại người mất', diem: 10 }
  ];
  document.getElementById('v39SheetQuickChips').innerHTML = quick.map(c => `<span class="chip ${c.diem < 0 ? 'minus' : 'plus'}" onclick="saveOneTapCardSheet('${c.code}','${esc(c.detail).replace(/'/g, "\\'")}',${c.diem})">${esc(c.detail)} (${c.diem > 0 ? '+' : ''}${c.diem}đ)</span>`).join('');
  openModal('v39CardSheetBg');
}
function saveOneTapCardSheet(code, detail, diem) {
  const st = V39.lastScannedStu; if (!st) return;
  const td = todayInfo();
  const enq = enqueueV39Batch([{ lop: st.lop, maHS: st.maHS, hoTen: st.hoTen, isCollective: false }], [{ code, detail, diem }], td.iso, td.hhmm, 'Đọc thẻ V39.7', 'DISCIPLINE', null, false);
  closeModal('v39CardSheetBg');
  if (enq && enq.blockedDup) { showToast('Mục này vừa được ghi trước đó — đã chặn trùng!', 'warn'); return; }
  triggerSensoryFeedbackV396(true);
  showToast(`Đã ghi [${detail}] cho ${st.hoTen} (${st.lop})!`, 'ok');
  // V40.3: Chỉ lưu vào Giỏ chờ (tắt tự đồng bộ)
}
function addScannedStuToQuickBox() {
  const st = V39.lastScannedStu; if (!st) return;
  closeModal('v39CardSheetBg');
  addV39Target({ lop: st.lop, maHS: st.maHS, hoTen: st.hoTen, isCollective: false });
  switchV39QuickMode('QUICK');
}

// ============================================================================
// 9. TAB NHẬP NHANH & TAB ĐIỂM DANH LỚP (KHÓA CHỐNG TRÙNG 3 LỚP)
// ============================================================================
function addV39Target(t) {
  if (!t || !t.hoTen) return;
  const key = (t.lop || '') + '|' + (t.maHS || t.hoTen);
  if (!V39.targets.some(x => ((x.lop || '') + '|' + (x.maHS || x.hoTen)) === key)) V39.targets.push(t);
  renderV39Targets(); saveQuickDraftV396();
}
function removeV39Target(idx) { V39.targets.splice(idx, 1); renderV39Targets(); saveQuickDraftV396(); }
function clearV39Targets() { V39.targets = []; renderV39Targets(); saveQuickDraftV396(); }
function renderV39Targets() {
  const cnt = document.getElementById('v39TgtCnt'), tags = document.getElementById('v39TgtTags');
  if (cnt) cnt.textContent = V39.targets.length;
  if (tags) tags.innerHTML = V39.targets.map((t, i) => `<span class="v39-tag" onclick="removeV39Target(${i})">${esc(t.hoTen)} (${esc(t.lop)}) ✕</span>`).join('');
}
function onV39TgtInput() {
  const q = (document.getElementById('v39TgtInp') || {}).value || '', drop = document.getElementById('v39TgtDrop');
  if (!drop) return; if (!q.trim()) { drop.classList.add('hidden'); return; }
  const cleaned = stripAsrNoiseTokensV396(q);
  const res = searchStudentsSmartV39(cleaned, V39.tgtLimit);
  const clsM = cleaned.match(/^\s*(10|11|12)[a-e][1-9]\s*$/i);
  let html = '';
  if (clsM) {
    const c = clsM[0].toUpperCase();
    html += `<div class="v39-drop-row" style="background:var(--soft-bg);" onclick="addV39Target({lop:'${c}',maHS:'TT-${c}',hoTen:'Tập thể Chi đoàn ${c}',isCollective:true});document.getElementById('v39TgtInp').value='';document.getElementById('v39TgtDrop').classList.add('hidden');triggerSensoryFeedbackV396(true);"><b>Tập thể Chi đoàn ${c}</b><span class="pill pill-blue">Tập thể</span></div>`;
  }
  html += res.items.map((s, i) => `<div class="v39-drop-row" data-ti="${i}"><div><b>${esc(s.hoTen)}</b><div class="text-muted" style="font-size:11px;">Mã: ${esc(s.maHS)}${s.ngaySinh ? ' • ' + esc(s.ngaySinh) : ''}</div></div><span class="pill pill-cyan">${esc(s.lop)}</span></div>`).join('');
  if (!html) html = `<div class="text-muted text-center" style="padding:8px;">Không thấy HS khớp "${esc(q)}"</div>`;
  drop.innerHTML = html; drop.classList.remove('hidden');
  drop.querySelectorAll('.v39-drop-row[data-ti]').forEach(el => {
    el.onclick = () => {
      const s = res.items[Number(el.getAttribute('data-ti'))];
      addV39Target({ lop: s.lop, maHS: s.maHS, hoTen: s.hoTen, isCollective: false });
      document.getElementById('v39TgtInp').value = ''; drop.classList.add('hidden');
      triggerSensoryFeedbackV396(true);
    };
  });
}

function addV39Rule(r) {
  if (!r || !r.code) return;
  const key = r.code + '|' + normVN(r.detail);
  if (!V39.rules.some(x => (x.code + '|' + normVN(x.detail)) === key)) V39.rules.push(r);
  recordFavUsageV397(r);
  renderV39Rules(); renderQuickRuleChips(); saveQuickDraftV396();
}
function removeV39Rule(idx) { V39.rules.splice(idx, 1); renderV39Rules(); renderQuickRuleChips(); saveQuickDraftV396(); }
function clearV39Rules() { V39.rules = []; renderV39Rules(); renderQuickRuleChips(); saveQuickDraftV396(); }
function renderV39Rules() {
  const cnt = document.getElementById('v39RuleCnt'), tags = document.getElementById('v39RuleTags');
  if (cnt) cnt.textContent = V39.rules.length;
  if (tags) tags.innerHTML = V39.rules.map((r, i) => `<span class="v39-tag ${r.diem < 0 ? 'neg' : (r.diem > 0 ? 'pos' : '')}" onclick="removeV39Rule(${i})">[${esc(r.code)}] ${esc(r.detail)} (${r.diem > 0 ? '+' : ''}${r.diem}đ) ✕</span>`).join('');
}
function renderQuickRuleChips() { renderV397CatBar('Q'); }

function onV39RuleInput() {
  const q = (document.getElementById('v39RuleInp') || {}).value || '', drop = document.getElementById('v39RuleDrop');
  if (!drop) return; if (!q.trim()) { drop.classList.add('hidden'); return; }
  const items = searchRulesSmartV39(q, V39.ruleLimit).items;
  let html = ''; // V40.3: Chỉ tìm đúng trong 45 mã quy chế chính thức!
  html += items.map((r, i) => `<div class="v39-drop-row" data-ri="${i}"><span><span class="pill pill-cyan" style="font-size:10.5px;">${esc(r.code)}</span> ${esc(r.detail)}</span><b class="${r.diem < 0 ? 'text-err' : 'text-ok'}">${r.diem > 0 ? '+' : ''}${r.diem}đ</b></div>`).join('');
  if (!html) html = '<div class="text-muted text-center" style="padding:8px;">Không thấy mục điểm khớp.</div>';
  drop.innerHTML = html; drop.classList.remove('hidden');
  drop.querySelectorAll('.v39-drop-row[data-ri]').forEach(el => {
    el.onclick = () => {
      const r = items[Number(el.getAttribute('data-ri'))];
      addV39Rule({ code: r.code, detail: r.detail, diem: r.diem });
      document.getElementById('v39RuleInp').value = ''; drop.classList.add('hidden');
      triggerSensoryFeedbackV396(true);
    };
  });
}
function pickCustomInferredRuleQ(code, detail, diem) {
  const rObj = { code, detail, diem: Number(diem) || 0 };
  addV39Rule(rObj); saveCustomRecentRuleV396(rObj);
  document.getElementById('v39RuleInp').value = '';
  document.getElementById('v39RuleDrop').classList.add('hidden');
  triggerSensoryFeedbackV396(true);
}
function setV39DateOffset(off) {
  const d = new Date(); d.setDate(d.getDate() + off); const p = n => String(n).padStart(2, '0');
  const el = document.getElementById('v39QuickDate');
  if (el) el.value = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function submitV39SmartSave(queueOnly) {
  const now = Date.now();
  if (V39.inFlightSave || (now - V39.lastSaveClickMs) < 1200) return;
  if (!V39.targets.length) { showToast('Vui lòng chọn ít nhất 1 học sinh hoặc Tập thể lớp.', 'warn'); return; }
  const noteInp = document.getElementById('v39QuickNote');
  let noteVal = noteInp ? noteInp.value.trim() : '';
  if (!noteVal && V39.pinnedNoteQ && V39.pinnedTextQ) noteVal = V39.pinnedTextQ;

  let rulesUse = V39.rules.slice();
  if (!rulesUse.length && V39.pinnedNoteQ && V39.pinnedRuleQ) rulesUse = [Object.assign({}, V39.pinnedRuleQ)];
  if (!rulesUse.length && noteVal) {
    const inf = inferRuleFromFreeTextV396(noteVal);
    if (inf) {
      const cleanDet = inf.correctedText || inf.detail;
      rulesUse = [{ code: inf.code, detail: cleanDet, diem: inf.diem }];
      saveCustomRecentRuleV396(rulesUse[0]);
      noteVal = '';
    }
  }
  if (!rulesUse.length) { showToast('Vui lòng chọn ít nhất 1 nội dung cộng / trừ.', 'warn'); return; }

  V39.inFlightSave = true; V39.lastSaveClickMs = now;
  try {
    const iso = (document.getElementById('v39QuickDate') || {}).value || getTodayIso();
    const hhmm = (document.getElementById('v39QuickTime') || {}).value || getNowTimeHHMM();
    const tgtSnap = V39.targets.slice();
    const enq = enqueueV39Batch(tgtSnap, rulesUse, iso, hhmm, noteVal ? correctVietnamesePostAsrV396(noteVal) : '', 'DISCIPLINE', null, !!queueOnly);
    if (enq && enq.blockedDup) {
      triggerSensoryFeedbackV396(false);
      showToast('Phiếu này vừa được ghi trong 3 phút gần đây — hệ thống đã tự chặn trùng!', 'warn');
      return;
    }

    V39.targets = [];
    if (!V39.pinnedNoteQ) {
      V39.rules = [];
      if (noteInp) noteInp.value = '';
    } else if (noteInp && V39.pinnedTextQ) {
      noteInp.value = V39.pinnedTextQ;
    }
    renderV39Targets(); renderV39Rules(); renderQuickRuleChips(); saveQuickDraftV396();
    triggerSensoryFeedbackV396(true);

    const who = tgtSnap.map(t => `${t.hoTen} (${t.lop})`).slice(0, 2).join(', ') + (tgtSnap.length > 2 ? ` +${tgtSnap.length - 2}` : '');
    const what = rulesUse.map(r => r.detail).join(' + ');
    if (false) {
      showSaveConfirmBarV397('QUICK', `Đang gửi lên hệ thống: ${who} — ${what}`, false);
      // V40.3: Tắt tự đồng bộ — người dùng tự bấm Đồng bộ ngay trong Giỏ chờ
    } else {
      showSaveConfirmBarV397('QUICK', `Đã cất vào Giỏ chờ (tổng ${V39.queue.length}): ${who} — ${what}`, true);
      showToast(`Đã lưu tạm vào Giỏ chờ (${V39.queue.length} phiếu) — sẵn sàng chấm tiếp!`, 'ok');
    }
  } finally {
    setTimeout(() => { V39.inFlightSave = false; }, 700);
  }
}

// --- TAB ĐIỂM DANH LỚP ---
function setV39AttDateOffset(off) {
  const d = new Date(); d.setDate(d.getDate() + off); const p = n => String(n).padStart(2, '0');
  const el = document.getElementById('v39AttDate');
  if (el) el.value = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
function onV39AttClassChanged() {
  const cls = (document.getElementById('v39AttCls') || {}).value; if (!cls) return;
  const cObj = (APP.classes || []).find(x => x.lop === cls);
  const gv = document.getElementById('v39AttGvcnLbl');
  if (gv) gv.textContent = `Lớp ${cls}${cObj && cObj.gvcn ? (' • GVCN: ' + cObj.gvcn) : ''}`;
  V39.attSelected.clear();
  fetchStudentsCached(cls, () => renderV39AttList());
}
function renderV39AttChips() { renderV397CatBar('A'); }
function onV39AttRuleInput() {
  const q = (document.getElementById('v39AttRuleInp') || {}).value || '', drop = document.getElementById('v39AttRuleDrop');
  if (!drop) return; if (!q.trim()) { drop.classList.add('hidden'); return; }
  const items = searchRulesSmartV39(q, 25).items; drop.classList.remove('hidden');
  drop.innerHTML = items.map((r, i) => `<div class="v39-drop-row" data-ari="${i}"><span><span class="pill pill-cyan" style="font-size:10.5px;">${esc(r.code)}</span> ${esc(r.detail)}</span><b class="${r.diem < 0 ? 'text-err' : 'text-ok'}">${r.diem > 0 ? '+' : ''}${r.diem}đ</b></div>`).join('')
    || '<div class="text-muted text-center" style="padding:8px;">Không thấy mục phù hợp.</div>';
  drop.querySelectorAll('.v39-drop-row').forEach((el, i) => {
    el.onclick = () => {
      V39.attRule = { code: items[i].code, detail: items[i].detail, diem: items[i].diem };
      document.getElementById('v39AttRuleInp').value = ''; drop.classList.add('hidden');
      renderV39AttChips(); renderV39AttList(); saveQuickDraftV396(); triggerSensoryFeedbackV396(true);
    };
  });
}
function renderV39AttList() {
  const cls = (document.getElementById('v39AttCls') || {}).value, box = document.getElementById('v39AttList');
  if (!cls || !box) return;
  const students = APP.studentsCache[cls] || [];
  const q = normVN((document.getElementById('v39AttFilter') || {}).value || '');
  const bar = document.getElementById('v39AttTargetBar'), pinTags = document.getElementById('v39AttPinnedTags');
  const selArr = students.filter(s => V39.attSelected.has(s.maHS));
  const r = V39.attRule || { code: '1007', detail: 'Nghỉ học có phép buổi sáng (SP)', diem: -2 };
  if (bar) {
    bar.innerHTML = selArr.length
      ? `<span>Đã chọn: <b class="text-ok">${selArr.length} học sinh (${esc(cls)})</b> • [${esc(r.code)}] ${esc(r.detail)} (${r.diem > 0 ? '+' : ''}${r.diem}đ)</span><button type="button" class="v39-clear-mini" onclick="resetV39AttToCollective()">Về Tập thể lớp</button>`
      : `<span>Mặc định: <b>Tập thể Chi đoàn ${esc(cls)}</b> • [${esc(r.code)}] ${esc(r.detail)} (${r.diem > 0 ? '+' : ''}${r.diem}đ)</span>`;
  }
  if (pinTags) {
    pinTags.innerHTML = selArr.map(s => `<span class="v39-tag" onclick="toggleV39AttStudent('${esc(s.maHS)}')">${esc(s.hoTen)} ✕</span>`).join('');
  }
  const filtered = students.filter(s => !q || normVN(s.hoTen + ' ' + s.maHS).indexOf(q) >= 0);
  box.innerHTML = filtered.length
    ? filtered.map(s => {
        const on = V39.attSelected.has(s.maHS);
        return `<label class="stu-item ${on ? 'selected' : ''}"><input type="checkbox" ${on ? 'checked' : ''} onchange="toggleV39AttStudent('${esc(s.maHS)}')"><span style="flex:1;">${s.stt}. ${esc(s.hoTen)}</span><span class="text-muted" style="font-size:11.5px;">${esc(s.maHS)}</span></label>`;
      }).join('')
    : `<div class="text-muted text-center" style="padding:12px;">Không có học sinh khớp bộ lọc.</div>`;
}
function toggleV39AttStudent(maHS) {
  if (V39.attSelected.has(maHS)) V39.attSelected.delete(maHS); else V39.attSelected.add(maHS);
  renderV39AttList(); saveQuickDraftV396();
}
function resetV39AttToCollective() { V39.attSelected.clear(); renderV39AttList(); saveQuickDraftV396(); }
function submitV39ClassAttSmart(queueOnly) {
  const now = Date.now();
  if (V39.inFlightSave || (now - V39.lastSaveClickMs) < 1200) return;
  const cls = (document.getElementById('v39AttCls') || {}).value; if (!cls) return;
  const students = APP.studentsCache[cls] || [];
  const picked = students.filter(s => V39.attSelected.has(s.maHS));
  const targets = picked.length
    ? picked.map(s => ({ lop: cls, maHS: s.maHS, hoTen: s.hoTen, isCollective: false }))
    : [{ lop: cls, maHS: 'TT-' + cls, hoTen: 'Tập thể Chi đoàn ' + cls, isCollective: true }];
  const noteInp = document.getElementById('v39AttNote');
  let noteVal = noteInp ? noteInp.value.trim() : '';
  if (!noteVal && V39.pinnedNoteA && V39.pinnedTextA) noteVal = V39.pinnedTextA;
  let ruleUse = Object.assign({}, (V39.pinnedNoteA && V39.pinnedRuleA) ? V39.pinnedRuleA : (V39.attRule || { code: '1007', detail: 'Nghỉ học có phép buổi sáng (SP)', diem: -2 }));
  if (noteVal) {
    const inf = inferRuleFromFreeTextV396(noteVal);
    if (inf && inf.isCustomNew) {
      ruleUse = { code: inf.code, detail: inf.correctedText || noteVal, diem: inf.diem };
      noteVal = '';
    }
  }
  V39.inFlightSave = true; V39.lastSaveClickMs = now;
  try {
    const iso = (document.getElementById('v39AttDate') || {}).value || getTodayIso();
    const enq = enqueueV39Batch(targets, [ruleUse], iso, getNowTimeHHMM(), noteVal ? correctVietnamesePostAsrV396(noteVal) : '', 'DISCIPLINE', null, !!queueOnly);
    if (enq && enq.blockedDup) {
      triggerSensoryFeedbackV396(false);
      showToast('Lượt điểm danh này vừa được ghi trước đó — hệ thống đã tự chặn trùng!', 'warn');
      return;
    }
    V39.attSelected.clear();
    if (!V39.pinnedNoteA && noteInp) noteInp.value = '';
    else if (V39.pinnedNoteA && noteInp && V39.pinnedTextA) noteInp.value = V39.pinnedTextA;
    renderV39AttList(); saveQuickDraftV396(); triggerSensoryFeedbackV396(true);
    const who = picked.length ? `${picked.length} HS lớp ${cls}` : `Tập thể ${cls}`;
    if (false) {
      showSaveConfirmBarV397('ATT', `Đang gửi lên hệ thống: ${who} — ${ruleUse.detail}`, false);
      // V40.3: Tắt tự đồng bộ — người dùng tự bấm Đồng bộ ngay trong Giỏ chờ
    } else {
      showSaveConfirmBarV397('ATT', `Đã lưu tạm vào Giỏ chờ (${V39.queue.length}): ${who} — ${ruleUse.detail}`, true);
      showToast(`Đã lưu tạm vào Giỏ chờ (${V39.queue.length} phiếu)!`, 'ok');
    }
  } finally {
    setTimeout(() => { V39.inFlightSave = false; }, 700);
  }
}

// ============================================================================
// 10. GIỎ CHỜ OFFLINE, ĐỒNG BỘ CHỐNG TRÙNG 3 LỚP (CLIENT_TX_ID), BẢO HIỂM 4H
// ============================================================================
function loadQueueAndHistoryV39() {
  const td = todayInfo().iso;
  try {
    const lastDay = localStorage.getItem(K_LASTDAY) || '';
    if (lastDay && lastDay !== td) localStorage.removeItem(K_HISTORY);
    localStorage.setItem(K_LASTDAY, td);
  } catch (e) {}
  try { V39.queue = JSON.parse(localStorage.getItem(K_QUEUE) || '[]') || []; } catch (e) { V39.queue = []; }
  try { V39.history = JSON.parse(localStorage.getItem(K_HISTORY) || '[]') || []; } catch (e) { V39.history = []; }
  loadLocalTrash();
}
function saveQueue() {
  try { localStorage.setItem(K_QUEUE, JSON.stringify(V39.queue)); } catch (e) {}
  updateNetworkAndBadges();
  if (APP.activeHub === 10) renderHub10Queue();
}
function saveHistory() {
  try { localStorage.setItem(K_HISTORY, JSON.stringify(V39.history.slice(0, 150))); } catch (e) {}
  if (APP.activeHub === 10) renderHub10Queue();
}
function loadLocalTrash() {
  const now = Date.now(), dayMs = 24 * 60 * 60 * 1000;
  try {
    const arr = JSON.parse(localStorage.getItem(K_LOCAL_TRASH) || '[]') || [];
    V39.localTrash = arr.filter(x => (now - (x.deletedAtMs || 0)) < dayMs);
  } catch (e) { V39.localTrash = []; }
  updateTrashCountBadgeV396();
}
function saveLocalTrash() {
  try { localStorage.setItem(K_LOCAL_TRASH, JSON.stringify(V39.localTrash.slice(0, 80))); } catch (e) {}
  updateTrashCountBadgeV396();
}

function updateNetworkAndBadges() {
  const online = navigator.onLine;
  const pill = document.getElementById('v39NetPill');
  if (pill) { pill.textContent = online ? '● Trực tuyến' : '● Ngoại tuyến'; pill.classList.toggle('off', !online); }
  const qCnt = (V39.queue || []).length;
  const hdrCnt = document.getElementById('v39HdrQueueCnt'), dockBadge = document.getElementById('v39DockQueueBadge');
  if (hdrCnt) hdrCnt.textContent = qCnt;
  if (dockBadge) { dockBadge.textContent = qCnt; dockBadge.classList.toggle('hidden', qCnt <= 0); }
}

function makeBatchDedupSignatureV397(targets, rules, isoDate, recordKind) {
  const tSig = (targets || []).map(t => `${t.lop || ''}:${t.maHS || normVN(t.hoTen)}`).sort().join(',');
  const rSig = (rules || []).map(r => `${r.code || ''}:${normVN(r.detail)}`).sort().join(',');
  return `${recordKind || 'DISCIPLINE'}|${isoDate || ''}|${tSig}|${rSig}`;
}

function enqueueV39Batch(targets, rules, isoDate, hhmm, note, recordKind, rawPayload, holdForReview) {
  const iso = isoDate || getTodayIso();
  const kind = recordKind || 'DISCIPLINE';
  const sig = makeBatchDedupSignatureV397(targets, rules, iso, kind);
  const now = Date.now();

  // Lớp chống trùng #1 tại điện thoại: chặn nếu cùng đối tượng + cùng lỗi đã ghi trong 3 phút gần đây hoặc đang nằm trong Giỏ chờ
  const lastTs = V39.recentLocalCommits.get(sig) || 0;
  const dupInQueue = (V39.queue || []).some(q => makeBatchDedupSignatureV397(q.targets, q.rules, q.isoDate, q.recordKind) === sig);
  if ((now - lastTs) < 180000 || dupInQueue) {
    return { blockedDup: true };
  }
  V39.recentLocalCommits.set(sig, now);
  if (V39.recentLocalCommits.size > 120) {
    V39.recentLocalCommits.forEach((ts, k) => { if (now - ts > 300000) V39.recentLocalCommits.delete(k); });
  }

  // Giữ lại để rà soát khi người dùng chủ động bấm "Lưu tạm (Giỏ chờ)"
  const isHeld = (holdForReview === true);
  const item = {
    id: 'Q-' + now.toString(36) + '-' + Math.random().toString(36).slice(2, 6),
    createdAtMs: now,
    holdForReview: isHeld,
    recordKind: kind,
    isoDate: iso, dateVN: isoToVN(iso), timeHHMM: hhmm || getNowTimeHHMM(),
    week: findWeekLocal(iso),
    targets: targets || [], rules: rules || [],
    note: note || '', rawPayload: rawPayload || null
  };
  V39.queue.unshift(item);
  saveQueue();
  return item;
}

const SyncProgV396 = {
  cur: 0, ceiling: 0, raf: 0, active: false, label: '',
  start(total) {
    this.cur = 1; this.ceiling = Math.max(8, Math.floor(85 / Math.max(1, total))); this.active = true;
    this.label = `Đang đồng bộ 1/${total}...`;
    this.showBoxes(true); this.render();
    cancelAnimationFrame(this.raf);
    const step = () => {
      if (!this.active) return;
      if (this.cur < this.ceiling) {
        const gap = this.ceiling - this.cur;
        this.cur = Math.min(this.ceiling, this.cur + Math.max(0.28, gap * 0.08));
        this.render();
      }
      this.raf = requestAnimationFrame(step);
    };
    this.raf = requestAnimationFrame(step);
  },
  setStage(idx, total, stuLabel) {
    const startPct = Math.round((idx / Math.max(1, total)) * 100);
    const endPct = Math.round(((idx + 1) / Math.max(1, total)) * 100);
    if (this.cur < startPct) this.cur = startPct;
    this.ceiling = Math.min(98, Math.max(startPct + 4, endPct - 3));
    this.label = `Đang đồng bộ ${idx + 1}/${total}${stuLabel ? (' • ' + stuLabel) : ''}`;
    this.render();
  },
  finish(okCount, total) {
    this.ceiling = 100; this.cur = 100; this.active = false;
    cancelAnimationFrame(this.raf);
    this.label = `Hoàn tất đồng bộ ${okCount}/${total} phiếu!`;
    this.render();
    setTimeout(() => this.showBoxes(false), 1400);
  },
  abort() { this.active = false; cancelAnimationFrame(this.raf); this.showBoxes(false); },
  showBoxes(vis) {
    ['v39SyncProgBox', 'v396HomeSyncProg'].forEach(id => {
      const el = document.getElementById(id); if (el) el.classList.toggle('hidden', !vis);
    });
  },
  render() {
    const pct = Math.max(0, Math.min(100, Math.round(this.cur)));
    [['v396SyncLbl', 'v396SyncPct', 'v396SyncFill'], ['v396HomeSyncLbl', 'v396HomeSyncPct', 'v396HomeSyncFill']].forEach(([lId, pId, fId]) => {
      const l = document.getElementById(lId), p = document.getElementById(pId), f = document.getElementById(fId);
      if (l) l.textContent = this.label; if (p) p.textContent = pct + '%'; if (f) f.style.width = pct + '%';
    });
  }
};

// Lớp chống trùng #2 & #3: gửi gom qua submitQuickBatchV37 kèm clientTxId & forceRepeat: false (KHÔNG BAO GIỜ TẮT CHỐNG TRÙNG!)
function sendOneQueueItemPromise(it) {
  return new Promise(resolve => {
    if (it.recordKind === 'LESSON_RATING' && it.rawPayload) {
      runServer('submitLessonRating', [it.rawPayload], false, res => resolve(res), err => resolve({ success: false, message: err && err.message }));
      return;
    }
    if (it.recordKind === 'EARLY_LEAVE' && it.rawPayload) {
      runServer('submitEarlyLeave', [it.rawPayload], false, res => resolve(res), err => resolve({ success: false, message: err && err.message }));
      return;
    }
    if (it.recordKind === 'YOUTH_UNION' && it.rawPayload) {
      runServer('submitYouthUnionActivity', [it.rawPayload], false, res => resolve(res), err => resolve({ success: false, message: err && err.message }));
      return;
    }
    const tgts = it.targets || [], rules = it.rules || [];
    if (!tgts.length || !rules.length) { resolve({ success: true }); return; }

    runServer('submitQuickBatchV37', [{
      clientTxId: it.id,
      userName: APP.user.name,
      userRole: APP.user.role,
      week: it.week || findWeekLocal(it.isoDate),
      capturedDate: it.dateVN,
      capturedTime: it.timeHHMM,
      note: it.note || '',
      forceRepeat: !!it.forceRepeat,
      repeatReason: it.repeatReason || '',
      isOfflineSync: true,
      targets: tgts.map(t => ({ lop: t.lop, maHS: t.maHS, hoTen: t.hoTen, isCollective: !!t.isCollective })),
      rules: rules.map(r => ({ code: r.code, detail: r.detail }))
    }], false, res => resolve(res || { success: false }), err => resolve({ success: false, message: err && err.message }));
  });
}

async function syncV39QueueAll(silent, onlyExpired4h, includeHeld) {
  if (V39.isSyncing || !APP.user || !APP.sessionToken) return;
  if (!navigator.onLine) { if (!silent) showToast('Không có mạng — dữ liệu vẫn an toàn trong Giỏ chờ.', 'warn'); return; }
  const nowMs = Date.now();
  const manualAll = (includeHeld !== undefined) ? !!includeHeld : !silent;
  const candidates = V39.queue.filter(it => {
    if (onlyExpired4h) return (nowMs - (it.createdAtMs || 0)) >= AUTO_SYNC_INSURANCE_MS;
    if (manualAll) return true;
    return !it.holdForReview || (nowMs - (it.createdAtMs || 0)) >= AUTO_SYNC_INSURANCE_MS;
  });
  if (!candidates.length) {
    if (!silent) showToast('Giỏ chờ hiện đang trống.', 'ok');
    return;
  }

  V39.isSyncing = true;
  const total = candidates.length;
  let okCount = 0, dupIgnoredCount = 0;
  SyncProgV396.start(total);

  try {
    for (let i = 0; i < total; i++) {
      const it = candidates[i];
      // V40.3 Race-Condition Shield: Kiểm tra lại phiếu vẫn còn trong V39.queue trước khi gửi (không bao giờ gửi phiếu đã xóa!)
      if (!V39.queue.some(q => q.id === it.id)) continue;
      V39.inFlightQueueId = it.id;
      const firstTgt = (it.targets && it.targets[0]) ? it.targets[0].hoTen : '';
      SyncProgV396.setStage(i, total, firstTgt);
      let res = await sendOneQueueItemPromise(it);
      // V40.3 Tầng 2: Nếu gặp lỗi lặp có thể hợp lý -> Hỏi xác nhận (Admin lưu thẳng / BCS gửi Admin duyệt!)
      if (res && res.needRepeatConfirm && Array.isArray(res.repeatConflicts) && res.repeatConflicts.length) {
        const repDecision = await askUserRepeatConfirmV403(res.repeatConflicts[0]);
        if (repDecision && repDecision.proceed) {
          res = await sendOneQueueItemPromise(Object.assign({}, it, { forceRepeat: true, repeatReason: repDecision.reason || '' }));
        } else {
          V39.queue = V39.queue.filter(x => x.id !== it.id);
          saveQueue();
          dupIgnoredCount++;
          V39.inFlightQueueId = '';
          continue;
        }
      }
      V39.inFlightQueueId = '';
      if (res && (res.success || res.duplicateIgnored || res.queuedForAdmin)) {
        if (res.duplicateIgnored) dupIgnoredCount++; else okCount++;
        if (res.skippedCount > 0 && Array.isArray(res.skippedDetails) && res.skippedDetails.length) {
          showToast('Đã chặn mục trùng/vắng: ' + res.skippedDetails.slice(0, 2).join('; '), 'warn');
        }
        V39.queue = V39.queue.filter(x => x.id !== it.id);
        V39.history.unshift(Object.assign({}, it, {
          syncedAt: getNowTimeHHMM(),
          serverNote: res.duplicateIgnored ? 'Đã tồn tại (bỏ qua trùng)' : (res.queuedForAdmin ? 'Chuyển Admin duyệt' : 'Đã lên sổ điểm')
        }));
        saveQueue(); saveHistory();
      } else {
        const errDetail = (res && (res.message || res.error)) ? String(res.message || res.error) : 'Máy chủ không phản hồi — phiếu vẫn an toàn trong Giỏ chờ.';
        it.lastError = errDetail;
        if (/khóa sổ|không có quyền|không hợp lệ|sai khóa/i.test(errDetail)) it.holdForReview = true;
        saveQueue();
        if (!silent || /sai khóa|không có quyền|khóa sổ/i.test(errDetail)) showToast('Chưa gửi được phiếu: ' + errDetail, 'err');
      }
    }
    SyncProgV396.finish(okCount + dupIgnoredCount, total);
    if (okCount > 0) {
      triggerSensoryFeedbackV396(true);
      const msg = onlyExpired4h
        ? `Bảo hiểm 4 tiếng: Đã tự đồng bộ ${okCount} phiếu quá hạn lên hệ thống!`
        : `Đã lên sổ điểm thành công ${okCount}/${total} phiếu${dupIgnoredCount ? ` (chặn ${dupIgnoredCount} phiếu trùng)` : ''}!`;
      showToast(msg, 'ok');
      if (APP.activeHub === 0) {
        const ctxKey = V39.mode === 'ATT' ? 'ATT' : (V39.mode === 'CAM' ? 'CAM' : 'QUICK');
        showSaveConfirmBarV397(ctxKey, msg, false);
      }
    } else if (dupIgnoredCount > 0) {
      showToast(`Đã chặn ${dupIgnoredCount} phiếu trùng lặp — sổ điểm an toàn không bị ghi đúp!`, 'warn');
    } else if (!silent) {
      showToast('Chưa đồng bộ được phiếu nào — kiểm tra mạng và thử lại nhé.', 'warn');
    }
  } catch (e) {
    SyncProgV396.abort();
  } finally {
    V39.isSyncing = false;
    updateNetworkAndBadges();
  }
}

function checkInsurance4hAutoSyncV396() {
  // V40.3: Đã tắt 100% tự động đồng bộ ngầm (chỉ đồng bộ khi người dùng tự bấm nút Đồng bộ ngay!)
  return;
}

function formatAutoSendCountdownV396(it) {
  if (!it || !it.createdAtMs) return '';
  if (!it.holdForReview) return ' • Sẵn sàng tự gửi khi có mạng';
  const remMs = (it.createdAtMs + AUTO_SYNC_INSURANCE_MS) - Date.now();
  if (remMs <= 0) return ' • Quá 4g (sắp tự gửi bảo hiểm)';
  const mins = Math.ceil(remMs / 60000), h = Math.floor(mins / 60), m = mins % 60;
  return ` • Đang giữ rà soát (tự gửi sau ${h > 0 ? (h + 'g ') : ''}${m}p)`;
}

function renderHub10Queue() {
  const qSearch = normVN((document.getElementById('v395QueueSearchInp') || {}).value || '');
  const list = (V39.queue || []).filter(it => {
    if (!qSearch) return true;
    const blob = normVN(`${(it.targets || []).map(t => t.hoTen + ' ' + t.lop + ' ' + (t.maHS || '')).join(' ')} ${(it.rules || []).map(r => r.code + ' ' + r.detail).join(' ')} ${it.note || ''}`);
    return blob.indexOf(qSearch) >= 0;
  });
  const sum = document.getElementById('v39QueueSummary'), wrap = document.getElementById('v39QueueListWrap');
  if (sum) sum.textContent = `${list.length}/${V39.queue.length} phiếu trong Giỏ chờ`;
  if (wrap) {
    wrap.innerHTML = !list.length
      ? '<div class="info-box text-center text-muted">Giỏ chờ hiện đang trống sạch.</div>'
      : list.map((it, i) => {
          const tgtStr = (it.targets || []).map(t => `${t.hoTen} (${t.lop})`).join(', ');
          const chipsHtml = (it.rules || []).map(r => `<span class="chip ${r.diem < 0 ? 'minus' : (r.diem > 0 ? 'plus' : '')}" style="padding:3px 9px;font-size:11.5px;">${esc(r.detail)} (${r.diem > 0 ? '+' : ''}${r.diem}đ)</span>`).join('');
          const cdStr = formatAutoSendCountdownV396(it);
          return `<div class="card" style="padding:11px;margin-bottom:8px;border-left:4px solid ${it.holdForReview ? 'var(--primary)' : 'var(--warn)'};">
            <div class="flex-between mb-1"><b style="font-size:13.5px;">${i + 1}. ${esc(tgtStr)}</b><div class="icon-act-group">
              <button type="button" class="icon-btn icon-btn-edit" title="Sửa phiếu" onclick="openEditQueueItemV395('${esc(it.id)}')">${ICON_EDIT_SVG}</button>
              <button type="button" class="icon-btn icon-btn-del" title="Chuyển Thùng rác" onclick="deleteQueueItemToLocalTrashV395('${esc(it.id)}')">${ICON_DEL_SVG}</button>
            </div></div>
            <div class="text-muted" style="font-size:11.5px;">${esc(it.dateVN)} lúc ${esc(it.timeHHMM)} • ${esc(it.week || '')}${it.note ? (' • Ghi chú: ' + esc(it.note)) : ''}<span class="${it.holdForReview ? 'text-royal' : 'text-warn'}">${esc(cdStr)}</span></div>
            <div class="chip-wrap">${chipsHtml}</div>
            ${it.lastError ? `<div class="text-err mt-1" style="font-size:11.5px;">⚠ ${esc(it.lastError)}</div>` : ''}
          </div>`;
        }).join('');
  }
  const hCnt = document.getElementById('v39HistCnt'), hWrap = document.getElementById('v39HistListWrap');
  if (hCnt) hCnt.textContent = (V39.history || []).length;
  if (hWrap) {
    hWrap.innerHTML = !(V39.history || []).length
      ? '<div class="text-muted text-center" style="padding:10px;">Chưa có phiếu đồng bộ thành công hôm nay.</div>'
      : V39.history.slice(0, 40).map(it => `<div class="v39-hist-card"><div class="v39-hist-sq">${SVG_V39.check(15)}</div><div style="flex:1;min-width:0;"><b>${esc((it.targets || []).map(t => t.hoTen + ' (' + t.lop + ')').join(', '))}</b><div class="text-muted" style="font-size:11.5px;">${esc((it.rules || []).map(r => r.detail).join(' + '))} • ${esc(it.serverNote || 'Đã gửi')} lúc ${esc(it.syncedAt || it.timeHHMM)}</div></div></div>`).join('');
  }
}

function deleteQueueItemToLocalTrashV395(id) {
  if (V39.inFlightQueueId && V39.inFlightQueueId === id) {
    showToast('Phiếu này đang trong quá trình gửi lên máy chủ, vui lòng chờ 1 giây!', 'warn');
    return;
  }
  const idx = V39.queue.findIndex(x => x.id === id); if (idx === -1) return;
  const item = Object.assign({}, V39.queue[idx], { deletedAtMs: Date.now(), deletedAtStr: getNowTimeHHMM() + ' ' + todayInfo().vn });
  V39.queue.splice(idx, 1);
  V39.localTrash.unshift(item);
  saveLocalTrash(); saveQueue();
  showToast('Đã chuyển phiếu vào Thùng rác (có thể khôi phục trong 24h).', 'warn');
}
function clearV39QueueConfirm() {
  if (!V39.queue.length) return;
  openFinalConfirm('Chuyển toàn bộ Giỏ chờ vào Thùng rác', `<div class="warn-box">Chuyển tất cả <b>${V39.queue.length} phiếu</b> trong Giỏ chờ vào Thùng rác cục bộ (24h)?</div>`, () => {
    const nowStr = getNowTimeHHMM() + ' ' + todayInfo().vn;
    V39.queue.forEach(it => V39.localTrash.unshift(Object.assign({}, it, { deletedAtMs: Date.now(), deletedAtStr: nowStr })));
    V39.queue = []; saveLocalTrash(); saveQueue();
    showToast('Đã chuyển toàn bộ Giỏ chờ vào Thùng rác.', 'warn');
  });
}
function clearV39HistorySmart() {
  if (!V39.history.length) return;
  if (Date.now() > V39.clearHistConfirmUntil) {
    V39.clearHistConfirmUntil = Date.now() + 4000;
    showToast('Bấm Dọn lịch sử lần nữa trong 4 giây để xác nhận.', 'warn'); return;
  }
  V39.history = []; saveHistory(); showToast('Đã dọn lịch sử đồng bộ hôm nay.', 'ok');
}

function openEditQueueItemV395(id) {
  const it = V39.queue.find(x => x.id === id); if (!it) return;
  V39.editingQueueId = id;
  V39.eqTargets = (it.targets || []).slice();
  V39.eqRules = (it.rules || []).slice();
  document.getElementById('eqOrigInfo').innerHTML = `Phiếu tạo lúc <b>${esc(it.timeHHMM)} (${esc(it.dateVN)})</b>`;
  document.getElementById('eqDateInp').value = it.isoDate || getTodayIso();
  document.getElementById('eqTimeInp').value = it.timeHHMM || getNowTimeHHMM();
  document.getElementById('eqNoteInp').value = it.note || '';
  document.getElementById('eqStuSearch').value = ''; document.getElementById('eqRuleSearch').value = '';
  document.getElementById('eqStuDrop').classList.add('hidden'); document.getElementById('eqRuleDrop').classList.add('hidden');
  renderEqPickedTagsV395(); openModal('modalEditQueueV395');
}
function renderEqPickedTagsV395() {
  document.getElementById('eqPickedStuTags').innerHTML = V39.eqTargets.map((t, i) => `<span class="v39-tag" onclick="V39.eqTargets.splice(${i},1);renderEqPickedTagsV395();">${esc(t.hoTen)} (${esc(t.lop)}) ✕</span>`).join('');
  document.getElementById('eqPickedRuleTags').innerHTML = V39.eqRules.map((r, i) => `<span class="v39-tag ${r.diem < 0 ? 'neg' : 'pos'}" onclick="V39.eqRules.splice(${i},1);renderEqPickedTagsV395();">[${esc(r.code)}] ${esc(r.detail)} ✕</span>`).join('');
}
function renderEqStuPickerV395() {
  const q = document.getElementById('eqStuSearch').value || '', box = document.getElementById('eqStuDrop');
  if (!q.trim()) { box.classList.add('hidden'); return; }
  const hits = searchStudentsSmartV39(q, 15).items; box.classList.remove('hidden');
  box.innerHTML = hits.map((s, i) => `<div class="stu-item" data-eqs="${i}"><b>${esc(s.hoTen)}</b> <span class="pill pill-cyan">${esc(s.lop)}</span></div>`).join('') || '<div class="text-muted text-center">Không thấy HS.</div>';
  box.querySelectorAll('.stu-item').forEach((el, i) => {
    el.onclick = () => {
      const s = hits[i];
      if (!V39.eqTargets.some(x => x.maHS === s.maHS && x.lop === s.lop)) V39.eqTargets.push({ lop: s.lop, maHS: s.maHS, hoTen: s.hoTen, isCollective: false });
      renderEqPickedTagsV395(); document.getElementById('eqStuSearch').value = ''; box.classList.add('hidden');
    };
  });
}
function renderEqRulePickerV395() {
  const q = document.getElementById('eqRuleSearch').value || '', box = document.getElementById('eqRuleDrop');
  if (!q.trim()) { box.classList.add('hidden'); return; }
  const hits = searchRulesSmartV39(q, 15).items; box.classList.remove('hidden');
  box.innerHTML = hits.map((r, i) => `<div class="stu-item" data-eqr="${i}"><span>[${esc(r.code)}] ${esc(r.detail)}</span> <b class="${r.diem < 0 ? 'text-err' : 'text-ok'}">${r.diem > 0 ? '+' : ''}${r.diem}đ</b></div>`).join('') || '<div class="text-muted text-center">Không thấy lỗi.</div>';
  box.querySelectorAll('.stu-item').forEach((el, i) => {
    el.onclick = () => {
      V39.eqRules = [{ code: hits[i].code, detail: hits[i].detail, diem: hits[i].diem }];
      renderEqPickedTagsV395(); document.getElementById('eqRuleSearch').value = ''; box.classList.add('hidden');
    };
  });
}
function saveEditQueueItemV395() {
  const it = V39.queue.find(x => x.id === V39.editingQueueId); if (!it) return;
  if (!V39.eqTargets.length || !V39.eqRules.length) { showToast('Cần chọn ít nhất 1 học sinh và 1 mục điểm.', 'warn'); return; }
  it.targets = V39.eqTargets.slice(); it.rules = V39.eqRules.slice();
  it.isoDate = document.getElementById('eqDateInp').value || it.isoDate;
  it.dateVN = isoToVN(it.isoDate); it.week = findWeekLocal(it.isoDate);
  it.timeHHMM = document.getElementById('eqTimeInp').value || it.timeHHMM;
  it.note = document.getElementById('eqNoteInp').value.trim();
  delete it.lastError;
  saveQueue(); closeModal('modalEditQueueV395'); triggerSensoryFeedbackV396(true);
  showToast('Đã cập nhật phiếu trong Giỏ chờ!', 'ok');
}

// ============================================================================
// 11. TÌM KIẾM VẠN NĂNG AI (CÓ SỬA/XÓA TRỰC TIẾP) & CHỈNH SỬA BẢN GHI V34
// ============================================================================
const SPOT_STATE = { kind: '', period: 'WEEK', data: null, spec: null, lastZaloText: '', rowMap: {} };

function openV35SearchModal() {
  const inp = document.getElementById('v35SpotInput');
  if (inp) inp.value = '';
  renderSpotDefaultShortcutsV396();
  openModal('modalV35Search');
  setTimeout(() => { if (inp) inp.focus(); }, 120);
}

function renderSpotDefaultShortcutsV396() {
  const box = document.getElementById('v35SpotResults'); if (!box) return;
  const isStu = APP.user && APP.user.role === 'HOC_SINH';
  const chips = isStu
    ? [['Top 5 tuần này', 'top 5'], ['Gương sáng & Điểm cộng', 'điểm cộng'], ['Quy chế điểm thi đua', 'quy chế'], ['Lịch trực Sao đỏ', 'sao đỏ']]
    : [['10D1 đi học trễ', '10d1 đi học trễ'], ['10E1 điểm cộng', '10e1 điểm cộng'], ['Khối 10 vắng không phép', 'khối 10 vắng không phép'], ['Top 5 tuần này', 'top 5'], ['Lớp chưa nhập tiết học', 'chưa nhập tiết học'], ['Sao đỏ trực hôm nay', 'sao đỏ trực hôm nay'], ['Thùng rác', 'thùng rác'], ['Giỏ chờ', 'giỏ chờ']];
  box.innerHTML = `<div class="info-box mb-2"><b>Gợi ý câu hỏi tự nhiên (nói hoặc gõ — đủ 25 lớp A–E):</b><div class="chip-wrap mt-1">` +
    chips.map(([lbl, q]) => `<span class="chip" onclick="document.getElementById('v35SpotInput').value='${q}';onV35SpotInput();">${esc(lbl)}</span>`).join('') + `</div></div>`;
}

function detectOmniIntentV396(raw) {
  const cleaned = stripAsrNoiseTokensV396(raw);
  const qn = normVN(cleaned);
  if (!qn) return null;

  const clsM = cleaned.match(CLS_RE_ONE_V397);
  const className = clsM ? clsM[0].toUpperCase() : '';
  const gradeM = !className ? qn.match(/\bkhoi\s*(10|11|12)\b/) : null;
  const grade = gradeM ? gradeM[1] : '';
  const scopeLbl = className ? ('Lớp ' + className) : (grade ? ('Khối ' + grade) : 'Toàn trường');

  if (/\b(thung rac|khoi phuc|da xoa)\b/.test(qn)) return { type: 'JUMP', label: 'Mở Thùng rác & Khôi phục dữ liệu', fn: () => { closeModal('modalV35Search'); openTrashBinModalV395(); } };
  if (/\b(hang doi|gio cho|cho dong bo|offline)\b/.test(qn)) return { type: 'JUMP', label: 'Mở Giỏ chờ Offline', fn: () => { closeModal('modalV35Search'); openHub(10); } };
  if (/\b(quy che|muc diem|bang diem)\b/.test(qn)) return { type: 'JUMP', label: 'Mở Tra cứu Quy chế Điểm thi đua', fn: () => { closeModal('modalV35Search'); openHub(9); } };
  if (/\b(chua nhap tiet|thieu tiet|kiem toan tiet|so dau bai)\b/.test(qn)) return { type: 'JUMP', label: 'Kiểm toán lớp thiếu Xếp loại Tiết học', fn: () => { closeModal('modalV35Search'); openHub(3); setTimeout(() => switchHub3Tab('h3LesAudit', document.querySelector('#viewHub3 .tab-btn:nth-child(4)')), 120); } };
  if (/\b(sao do truc|diem danh sao do|lich truc)\b/.test(qn)) return { type: 'JUMP', label: 'Mở Điểm danh & Lịch trực Sao đỏ hôm nay', fn: () => { closeModal('modalV35Search'); openHub(7); } };
  if (/\b(top 5|dung nhat|xep hang|bxh|bao cao tuan)\b/.test(qn)) return { type: 'JUMP', label: 'Mở Bảng Xếp Hạng 25 Chi đoàn', fn: () => { closeModal('modalV35Search'); openHub(3); } };
  if (/\b(canh bao|gvcn|cham nguong)\b/.test(qn)) return { type: 'JUMP', label: `Mở danh sách Cảnh báo GVCN (${scopeLbl})`, fn: () => { closeModal('modalV35Search'); openHub(4); setTimeout(() => { switchHub4Tab('h4Gvcn', document.querySelector('#viewHub4 .tab-btn:nth-child(2)')); if (className && document.getElementById('gvClass')) { document.getElementById('gvClass').value = className; loadGvcnWarningsData(); } }, 150); } };

  let periodType = 'WEEK';
  if (/\b(hom nay|ngay hom nay)\b/.test(qn)) periodType = 'DAY';
  else if (/\b(thang nay|theo thang)\b/.test(qn)) periodType = 'MONTH';
  else if (/\b(hk1|hoc ky 1)\b/.test(qn)) periodType = 'HK1';
  else if (/\b(hk2|hoc ky 2)\b/.test(qn)) periodType = 'HK2';
  else if (/\b(ca nam|nam hoc)\b/.test(qn)) periodType = 'YEAR';

  if (/\b(diem cong|duoc cong|guong sang|khen thuong|tuyen duong)\b/.test(qn)) {
    return { type: 'OMNI', category: 'ALL_BONUS', className, grade, periodType, displayTitle: `Tổng hợp Điểm cộng & Gương sáng • ${scopeLbl}` };
  }
  if (/\b(nguoi tot|viec tot|nhat cua roi)\b/.test(qn)) {
    return { type: 'OMNI', category: 'GOOD_DEEDS', className, grade, periodType, displayTitle: `Người tốt việc tốt • ${scopeLbl}` };
  }
  if (/\b(chu nhat xanh|thien nguyen|hien mau|tinh nguyen)\b/.test(qn)) {
    return { type: 'OMNI', category: 'VOLUNTEER', className, grade, periodType, displayTitle: `Đoàn viên chung sức • ${scopeLbl}` };
  }
  if (/\b(diem tru|bi tru|tat ca loi|vi pham)\b/.test(qn) && (className || grade || qn.length > 8)) {
    return { type: 'OMNI', category: 'MINUS', className, grade, periodType, displayTitle: `Tổng hợp Điểm trừ • ${scopeLbl}` };
  }
  if (/\b(vang hoc|chuyen can|nghi hoc)\b/.test(qn) && !/\b(khong phep|co phep)\b/.test(qn)) {
    return { type: 'OMNI', category: 'ATTENDANCE', className, grade, periodType, displayTitle: `Tổng hợp Chuyên cần (Vắng học) • ${scopeLbl}` };
  }

  const ruleHit = inferRuleFromFreeTextV396(cleaned.replace(CLS_RE_ALL_V397, '').replace(/\bkhoi\s*(10|11|12)\b/gi, ''));
  if (ruleHit && (className || grade || qn.split(' ').length >= 2)) {
    const subKw = normVN(ruleHit.detail).split(' ').slice(0, 3).join(' ');
    return {
      type: 'OMNI', category: 'RULE_FILTER', className, grade, periodType,
      ruleCode: ruleHit.code, keyword: subKw,
      displayTitle: `${ruleHit.detail} • ${scopeLbl}`
    };
  }
  return null;
}

function onV35SpotInput() {
  const q = (document.getElementById('v35SpotInput') || {}).value || '', box = document.getElementById('v35SpotResults');
  if (!box) return;
  if (!q.trim()) { renderSpotDefaultShortcutsV396(); return; }
  const intent = detectOmniIntentV396(q);
  const stuHits = searchStudentsSmartV39(q, 12).items;
  const clsM = stripAsrNoiseTokensV396(q).match(CLS_RE_ONE_V397);
  const ruleHits = searchRulesSmartV39(q, 5).items;

  let html = '';
  if (intent && intent.type === 'OMNI') {
    window._v396PendingOmni = intent;
    html += `<div class="v39-drop-row" style="background:var(--soft-bg);border:1.5px solid var(--primary);border-radius:12px;margin-bottom:8px;" onclick="runOmniSearchQueryV396(window._v396PendingOmni)">
      <div><b class="text-royal">Tổng hợp AI: ${esc(intent.displayTitle)}</b><div class="text-muted" style="font-size:11.5px;">Xem toàn bộ danh sách + Sửa/Xóa nhanh + Sao chép Zalo</div></div>
      <span class="pill pill-blue">Xem ngay →</span></div>`;
  } else if (intent && intent.type === 'JUMP') {
    window._v396PendingJump = intent.fn;
    html += `<div class="v39-drop-row" style="background:var(--soft-bg);border:1.5px solid var(--primary);border-radius:12px;margin-bottom:8px;" onclick="if(window._v396PendingJump)window._v396PendingJump()">
      <div><b class="text-royal">${esc(intent.label)}</b></div><span class="pill pill-cyan">Mở →</span></div>`;
  }
  if (clsM) {
    const c = clsM[0].toUpperCase();
    html += `<div class="v39-drop-row" onclick="closeModal('modalV35Search');if(typeof openClassDrilldown==='function')openClassDrilldown('${c}');"><div><b>Chi tiết thi đua Chi đoàn ${c}</b></div><span class="pill pill-blue">Xem lớp</span></div>`;
  }
  const rawDig = q.replace(/\D/g, '');
if (APP.user && APP.user.role === 'HOC_SINH' && rawDig.length >= 6 && rawDig.length <= 12 && !stuHits.length) {
  html += `<div class="v39-drop-row" style="background:var(--soft-bg);border:1.5px solid var(--primary);border-radius:12px;margin-bottom:8px;" onclick="closeModal('modalV35Search');openStudentSpotlightV34({maHS:'${rawDig}',hoTen:'Mã HS ${rawDig}',lop:''});"><div><b class="text-royal">Tra cứu điểm cá nhân Mã HS ${rawDig}</b><div class="text-muted" style="font-size:11.5px;">Xem điểm cộng, điểm trừ &amp; chuyên cần của riêng bạn (NĐ 13)</div></div><span class="pill pill-blue">Xem ngay →</span></div>`;
}
  if (stuHits.length) {
    html += `<div class="lbl mt-1">Học sinh (${stuHits.length}):</div>` +
      stuHits.map((s, i) => `<div class="v39-drop-row" data-spstu="${i}"><div><b>${esc(s.hoTen)}</b><div class="text-muted" style="font-size:11px;">Mã: ${esc(s.maHS)} • NS: ${esc(s.ngaySinh || '---')}</div></div><span class="pill pill-cyan">${esc(s.lop)}</span></div>`).join('');
  }
  if (ruleHits.length) {
    html += `<div class="lbl mt-2">Quy chế &amp; Mức điểm (${ruleHits.length}):</div>` +
      ruleHits.map(r => `<div class="v39-drop-row" onclick="closeModal('modalV35Search');openHub(9);setTimeout(()=>{const e=document.getElementById('qrSearch');if(e){e.value='${esc(r.code)}';renderQuickRulesCatalog();}},120);"><span><span class="pill pill-cyan" style="font-size:10.5px;">${esc(r.code)}</span> ${esc(r.detail)}</span><b class="${r.diem < 0 ? 'text-err' : 'text-ok'}">${r.diem > 0 ? '+' : ''}${r.diem}đ</b></div>`).join('');
  }
  box.innerHTML = html || '<div class="text-muted text-center" style="padding:14px;">Không tìm thấy kết quả phù hợp — thử nói rõ tên lớp (10A1–12D2), học sinh hoặc loại lỗi.</div>';
  box.querySelectorAll('[data-spstu]').forEach(el => {
    el.onclick = () => { closeModal('modalV35Search'); openStudentSpotlightV34(stuHits[Number(el.getAttribute('data-spstu'))]); };
  });
}

function runOmniSearchQueryV396(spec) {
  if (!spec) return;
  closeModal('modalV35Search');
  SPOT_STATE.kind = 'OMNI'; SPOT_STATE.spec = Object.assign({}, spec); SPOT_STATE.period = spec.periodType || 'WEEK';
  document.getElementById('spotModalTitle').textContent = stu.hoTen ? `${stu.hoTen} • Lớp ${stu.lop || '---'}` : `Mã HS ${stu.maHS || ''}`;
  document.getElementById('btnSpotCopyZaloV396').classList.add('hidden');
  document.getElementById('btnSpotGoNativeV34').classList.add('hidden');
  syncSpotPeriodButtonsV396();
  document.getElementById('spotModalBody').innerHTML = '<div class="text-muted text-center" style="padding:18px;">Đang tổng hợp dữ liệu...</div>';
  openModal('modalSpotlightV34');
  fetchOmniSearchDataV396();
}

function syncSpotPeriodButtonsV396() {
  document.querySelectorAll('#spotPeriodTabs button[data-p]').forEach(b => {
    const on = b.getAttribute('data-p') === SPOT_STATE.period;
    b.className = on ? 'btn btn-primary btn-sm' : 'btn btn-outline btn-sm';
  });
}

function canEditSpotlightRowV397(rowCls, rowActor, weekStr) {
  if (!APP.user || APP.user.role === 'HOC_SINH') return false;
  if (APP.user.role === 'ADMIN') return true;
  if (weekStr && APP.lockedWeeks && APP.lockedWeeks[weekStr] && APP.lockedWeeks[weekStr].locked) return false;
  if (typeof canProposeScoreActionV39 === 'function') return canProposeScoreActionV39(rowCls, rowActor, false);
  return APP.user.scope === 'ALL' || APP.user.scope === rowCls;
}

function triggerEditFromSpotlightV397(key) {
  const item = SPOT_STATE.rowMap[key];
  if (!item || !item.rowIdx || item.rowIdx < 5) { showToast('Bản ghi lịch sử này không thể sửa trực tiếp.', 'warn'); return; }
  openEditScoreModal(item.rowIdx, `${item.hoTen} (${item.lop}) — [${item.maLoi}] (${item.dateVN})`, item.diem, item.detail, item.fp);
}

function triggerDeleteFromSpotlightV397(key) {
  const item = SPOT_STATE.rowMap[key];
  if (!item || !item.rowIdx || item.rowIdx < 5) { showToast('Bản ghi lịch sử này không thể xóa trực tiếp.', 'warn'); return; }
  const isAdmin = APP.user && APP.user.role === 'ADMIN';
  openActionReasonModal({
    title: isAdmin ? 'Xóa bản ghi (Chuyển Thùng rác)' : 'Gửi Admin duyệt xóa bản ghi',
    message: `<b>${esc(item.hoTen)} (${esc(item.lop)})</b> • [${esc(item.maLoi)}] ${esc(item.detail)} (<b>${item.diem > 0 ? '+' : ''}${item.diem}đ</b> • ${esc(item.dateVN)})`,
    label: 'Lý do xóa bản ghi', defaultVal: 'Xóa bản ghi nhập nhầm / trùng lặp', btnText: isAdmin ? 'Xóa & Chuyển Thùng rác' : 'Gửi Admin duyệt',
    onConfirm: reason => {
      runServer('editOrDeleteScoreRecord', [{
        userRole: APP.user.role, userName: APP.user.name, userScope: APP.user.scope,
        rowIdx: item.rowIdx, origFingerprint: item.fp, action: 'DELETE',
        reason: reason || 'Xóa từ Tìm kiếm Vạn năng'
      }], 'Đang xử lý...', res => {
        showToast((res && res.message) || 'Hoàn tất.', (res && res.success) ? 'ok' : 'err');
        if (res && res.success) {
          triggerSensoryFeedbackV396(true);
          refreshServerTrashCountV396();
          refreshCurrentSpotlightViewV397();
        }
      });
    }
  });
}

function refreshCurrentSpotlightViewV397() {
  const mod = document.getElementById('modalSpotlightV34');
  if (!mod || mod.classList.contains('hidden')) return;
  if (SPOT_STATE.kind === 'OMNI') fetchOmniSearchDataV396();
  else if (SPOT_STATE.kind === 'STUDENT') loadStudentSpotlightDataV396();
}

function fetchOmniSearchDataV396() {
  const s = SPOT_STATE.spec; if (!s) return;
  const payload = Object.assign({}, s, {
    userRole: APP.user ? APP.user.role : 'HOC_SINH',
    periodType: SPOT_STATE.period,
    week: APP.currentWeek || 'Tuần 16',
    date: todayInfo().vn,
    month: getThisMonthYM()
  });
  runServer('omniSearchServerV396', [payload], false, res => {
    const body = document.getElementById('spotModalBody'), zaloBtn = document.getElementById('btnSpotCopyZaloV396');
    if (!res || !res.success) {
      body.innerHTML = `<div class="warn-box">${esc((res && res.message) || 'Không tải được kết quả Tìm kiếm Vạn năng.')}</div>`;
      return;
    }
    if (res.privacyProtected) { body.innerHTML = `<div class="info-box">${esc(res.message)}</div>`; return; }
    const grouped = res.grouped || [];
    if (!grouped.length) {
      body.innerHTML = `<div class="info-box text-center text-ok">Không có học sinh nào phát sinh trong kỳ lọc hiện tại!</div>`;
      zaloBtn.classList.add('hidden'); return;
    }
    SPOT_STATE.rowMap = {};
    let kSeq = 0;
    const isAdmin = APP.user && APP.user.role === 'ADMIN';

    SPOT_STATE.lastZaloText = `${res.title} (${SPOT_STATE.period} • ${APP.currentWeek}):\n` +
      grouped.map((g, i) => `${i + 1}. ${g.hoTen} (${g.lop}) — ${g.count} lần (${g.totalPts > 0 ? '+' : ''}${g.totalPts}đ): ${g.items.map(x => `${x.detail} [${x.dateVN}]`).join('; ')}`).join('\n');
    zaloBtn.classList.remove('hidden');

    body.innerHTML = `<div class="info-box mb-2">Tìm thấy <b>${res.studentCount} học sinh</b> (${res.total} lượt ghi nhận)${APP.user && APP.user.role !== 'HOC_SINH' ? ' • Chạm biểu tượng ✏️ / 🗑️ để sửa hoặc xóa trực tiếp' : ''}</div>` +
      `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>#</th><th>Lớp</th><th>Họ và tên</th><th>Số lần</th><th>Tổng điểm</th><th>Chi tiết ngày / lỗi &amp; Thao tác</th></tr></thead><tbody>` +
      grouped.map((g, i) => {
        const itemsHtml = (g.items || []).map(x => {
          const canAct = x.rowIdx >= 5 && canEditSpotlightRowV397(g.lop, x.nguoiGhi, x.weekStr);
          let actHtml = '';
          if (canAct) {
            const rk = 'OM_' + (++kSeq);
            SPOT_STATE.rowMap[rk] = {
              rowIdx: x.rowIdx, lop: g.lop, hoTen: g.hoTen, maHS: g.maHS,
              maLoi: x.maLoi, detail: x.detail, diem: x.diem, dateVN: x.dateVN,
              fp: { dateVN: x.dateVN, weekStr: x.weekStr, lop: g.lop, hoTen: g.hoTen, maHS: g.maHS, maLoi: x.maLoi, diem: x.diem }
            };
            actHtml = `<span class="flex" style="gap:4px;flex-shrink:0;">
              <button type="button" class="v397-mini-act edit" title="${isAdmin ? 'Sửa / Chuyển lỗi' : 'Đề nghị Admin sửa'}" onclick="triggerEditFromSpotlightV397('${rk}')">${ICON_EDIT_SVG}</button>
              ${isAdmin ? `<button type="button" class="v397-mini-act del" title="Xóa vào Thùng rác" onclick="triggerDeleteFromSpotlightV397('${rk}')">${ICON_DEL_SVG}</button>` : ''}
            </span>`;
          }
          return `<div class="v397-spot-item-row"><span style="flex:1;min-width:0;">• <b>${esc(x.dateVN)}</b> [${esc(x.maLoi)}]: ${esc(x.detail)} <b class="${x.diem < 0 ? 'text-err' : 'text-ok'}">(${x.diem > 0 ? '+' : ''}${x.diem}đ)</b></span>${actHtml}</div>`;
        }).join('');
        return `<tr><td>${i + 1}</td><td><b>${esc(g.lop)}</b></td><td><b>${esc(g.hoTen)}</b><div class="text-muted" style="font-size:11px;">${esc(g.maHS)}</div></td><td><b>${g.count}</b></td><td class="${g.totalPts < 0 ? 'text-err' : 'text-ok'}"><b>${g.totalPts > 0 ? '+' : ''}${g.totalPts}đ</b></td><td style="font-size:11.5px;min-width:220px;">${itemsHtml}</td></tr>`;
      }).join('') +
      `</tbody></table></div>`;
  });
}

function copySpotOmniZaloV396() {
  if (!SPOT_STATE.lastZaloText) return;
  navigator.clipboard.writeText(SPOT_STATE.lastZaloText)
    .then(() => { triggerSensoryFeedbackV396(true); showToast('Đã sao chép danh sách gửi Zalo cho GVCN / Nhóm lớp!', 'ok'); })
    .catch(() => showToast('Không thể sao chép tự động.', 'warn'));
}

function openStudentSpotlightV34(stu) {
  if (!stu) return;
  SPOT_STATE.kind = 'STUDENT'; SPOT_STATE.data = stu; SPOT_STATE.period = 'WEEK';
  document.getElementById('spotModalTitle').textContent = `${stu.hoTen} • Lớp ${stu.lop}`;
  document.getElementById('btnSpotCopyZaloV396').classList.add('hidden');
  document.getElementById('btnSpotGoNativeV34').classList.toggle('hidden', APP.user && APP.user.role === 'HOC_SINH');
  syncSpotPeriodButtonsV396();
  document.getElementById('spotModalBody').innerHTML = '<div class="text-muted text-center" style="padding:18px;">Đang tra cứu lịch sử điểm...</div>';
  openModal('modalSpotlightV34');
  loadStudentSpotlightDataV396();
}

function loadStudentSpotlightDataV396() {
  const stu = SPOT_STATE.data; if (!stu) return;
  runServer('quickSpotlightLookupV34', [{
    userRole: APP.user ? APP.user.role : 'HOC_SINH', maHS: stu.maHS, hoTen: stu.hoTen, className: stu.lop,
    periodType: SPOT_STATE.period, week: APP.currentWeek || 'Tuần 16', date: todayInfo().vn, month: getThisMonthYM()
  }], false, res => {
    const body = document.getElementById('spotModalBody');
    if (!res || !res.success) { body.innerHTML = `<div class="warn-box">${esc((res && res.message) || 'Không tải được dữ liệu học sinh.')}</div>`; return; }
    if (res.student && (res.student.hoTen || res.student.lop)) {
      Object.assign(stu, res.student);
    }
    const rows = res.rows || res.records || [];
    if (!stu.hoTen && rows.length && rows[0].hoTen) { stu.hoTen = rows[0].hoTen; if (!stu.lop) stu.lop = rows[0].lop || ''; }
    document.getElementById('spotModalTitle').textContent = `${stu.hoTen || ('Mã HS ' + stu.maHS)} • Lớp ${stu.lop || '---'}`;
    const sm = res.summary || {};
    const plusVal = sm.plusPts !== undefined ? sm.plusPts : (res.plus || 0);
    const minusVal = sm.minusPts !== undefined ? sm.minusPts : (res.minus || 0);
    const netVal = sm.netPts !== undefined ? sm.netPts : (plusVal + minusVal);
    const isStaff = APP.user && APP.user.role !== 'HOC_SINH';
    const isAdmin = APP.user && APP.user.role === 'ADMIN';
    SPOT_STATE.rowMap = {};

    const rowsHtml = rows.map((r, idx) => {
      const detText = r.noiDung || r.detail || '';
      let actTd = '';
      if (isStaff) {
        const canAct = r.rowIdx >= 5 && canEditSpotlightRowV397(r.lop || stu.lop, r.nguoiGhi, r.weekStr);
        if (canAct) {
          const rk = 'ST_' + idx;
          SPOT_STATE.rowMap[rk] = {
            rowIdx: r.rowIdx, lop: r.lop || stu.lop, hoTen: r.hoTen || stu.hoTen, maHS: r.maHS || stu.maHS,
            maLoi: r.maLoi, detail: detText, diem: r.diem, dateVN: r.dateVN,
            fp: { dateVN: r.dateVN, weekStr: r.weekStr, lop: r.lop || stu.lop, hoTen: r.hoTen || stu.hoTen, maHS: r.maHS || stu.maHS, maLoi: r.maLoi, diem: r.diem }
          };
          actTd = `<td><div class="icon-act-group">
            <button type="button" class="icon-btn icon-btn-edit" title="${isAdmin ? 'Sửa / Chuyển lỗi' : 'Đề nghị Admin sửa'}" onclick="triggerEditFromSpotlightV397('${rk}')">${ICON_EDIT_SVG}</button>
            ${isAdmin ? `<button type="button" class="icon-btn icon-btn-del" title="Xóa vào Thùng rác" onclick="triggerDeleteFromSpotlightV397('${rk}')">${ICON_DEL_SVG}</button>` : ''}
          </div></td>`;
        } else {
          actTd = '<td><span class="text-muted">—</span></td>';
        }
      }
      return `<tr><td>${esc(r.dateVN)}<div class="text-muted" style="font-size:11px;">${esc(r.timeStr || '')}</div></td>` +
        `<td><span class="pill pill-cyan">${esc(r.maLoi)}</span> ${esc(detText)}</td>` +
        `<td class="${r.diem < 0 ? 'text-err' : 'text-ok'}"><b>${r.diem > 0 ? '+' : ''}${r.diem}đ</b></td>` +
        `<td style="font-size:11.5px;">${esc(r.nguoiGhi || '')}</td>${actTd}</tr>`;
    }).join('') || `<tr><td colspan="${isStaff ? 5 : 4}" class="text-center text-ok">Chưa phát sinh ghi nhận nào trong kỳ này.</td></tr>`;

    body.innerHTML = `<div class="info-box mb-2"><b>${esc(stu.hoTen)}</b> (${esc(stu.lop)}) • Mã: <code>${esc(stu.maHS)}</code> • NS: <b>${esc(stu.ngaySinh || '---')}</b><br>` +
      `Cộng: <b class="text-ok">+${plusVal}đ</b> • Trừ: <b class="text-err">${minusVal}đ</b> • Tổng ròng: <b class="${netVal < 0 ? 'text-err' : 'text-ok'}">${netVal > 0 ? '+' : ''}${netVal}đ</b> (${rows.length} lượt)</div>` +
      `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Ngày/Giờ</th><th>Nội dung cụ thể</th><th>Điểm</th><th>Người ghi</th>${isStaff ? `<th>${isAdmin ? 'Sửa/Xóa' : 'Đề nghị'}</th>` : ''}</tr></thead><tbody>${rowsHtml}</tbody></table></div>`;
  });
}

function switchSpotlightPeriodV34(p) {
  SPOT_STATE.period = p; syncSpotPeriodButtonsV396();
  if (SPOT_STATE.kind === 'OMNI') fetchOmniSearchDataV396();
  else if (SPOT_STATE.kind === 'STUDENT') loadStudentSpotlightDataV396();
}
function triggerSpotNativeJumpV34() {
  closeModal('modalSpotlightV34');
  if (SPOT_STATE.data && SPOT_STATE.data.lop && typeof openClassDrilldown === 'function') openClassDrilldown(SPOT_STATE.data.lop);
}

// Modal Sửa / Chuyển lỗi bản ghi sổ cái (đã vá đúng trường newCode / students / origFingerprint + giữ ngày gốc)
const ED_SCORE = { rowIdx: 0, students: [], newRuleCode: '', origDetail: '', origDateIso: '', fp: null };
function openEditScoreModal(rowIdx, origLabel, origPts, origDetail, fpOpt) {
  ED_SCORE.rowIdx = rowIdx; ED_SCORE.students = []; ED_SCORE.newRuleCode = '';
  ED_SCORE.origDetail = origDetail || ''; ED_SCORE.fp = fpOpt || null;
  const origIso = (fpOpt && fpOpt.dateVN) ? vnToIsoSafe(fpOpt.dateVN) : vnToIsoSafe(origLabel);
  ED_SCORE.origDateIso = origIso;
  document.getElementById('edScoreOrigBox').innerHTML = `<b>${esc(origLabel)}</b> • Điểm cũ: <b>${origPts > 0 ? '+' : ''}${origPts}đ</b><div class="text-muted">${esc(origDetail || '')}</div>`;
  document.getElementById('edSelectedStuChips').innerHTML = '';
  document.getElementById('edStuSearchInp').value = ''; document.getElementById('edRuleSearchInp').value = '';
  document.getElementById('edRuleDetailInp').value = origDetail || '';
  document.getElementById('edScoreDateInp').value = origIso;
  document.getElementById('edStuPickBox').classList.add('hidden'); document.getElementById('edRulePickBox').classList.add('hidden');
  openModal('modalEditScoreV34');
}
function renderEditStuPickerV34() {
  const q = document.getElementById('edStuSearchInp').value || '', box = document.getElementById('edStuPickBox');
  if (!q.trim()) { box.classList.add('hidden'); return; }
  const hits = searchStudentsSmartV39(q, 15).items; box.classList.remove('hidden');
  box.innerHTML = hits.map((s, i) => `<div class="stu-item" data-eds="${i}"><b>${esc(s.hoTen)}</b> <span class="pill pill-cyan">${esc(s.lop)}</span></div>`).join('') || '<div class="text-muted text-center">Không thấy HS.</div>';
  box.querySelectorAll('.stu-item').forEach((el, i) => {
    el.onclick = () => {
      const s = hits[i];
      if (!ED_SCORE.students.some(x => x.maHS === s.maHS)) ED_SCORE.students.push({ lop: s.lop, maHS: s.maHS, hoTen: s.hoTen });
      document.getElementById('edSelectedStuChips').innerHTML = ED_SCORE.students.map((x, idx) => `<span class="v39-tag" onclick="ED_SCORE.students.splice(${idx},1);this.remove();">${esc(x.hoTen)} (${esc(x.lop)}) ✕</span>`).join('');
      document.getElementById('edStuSearchInp').value = ''; box.classList.add('hidden');
    };
  });
}
function renderEditRulePickerV34() {
  const q = document.getElementById('edRuleSearchInp').value || '', box = document.getElementById('edRulePickBox');
  if (!q.trim()) { box.classList.add('hidden'); return; }
  const hits = searchRulesSmartV39(q, 15).items; box.classList.remove('hidden');
  box.innerHTML = hits.map((r, i) => `<div class="stu-item" data-edr="${i}"><span>[${esc(r.code)}] ${esc(r.detail)}</span> <b class="${r.diem < 0 ? 'text-err' : 'text-ok'}">${r.diem > 0 ? '+' : ''}${r.diem}đ</b></div>`).join('') || '<div class="text-muted text-center">Không thấy mã.</div>';
  box.querySelectorAll('.stu-item').forEach((el, i) => {
    el.onclick = () => {
      ED_SCORE.newRuleCode = hits[i].code;
      document.getElementById('edRuleDetailInp').value = hits[i].detail;
      document.getElementById('edRuleSearchInp').value = `[${hits[i].code}] ${hits[i].detail}`;
      box.classList.add('hidden');
    };
  });
}
function setEditScoreQuickDateV34(off) {
  const d = new Date(); d.setDate(d.getDate() + off); const p = n => String(n).padStart(2, '0');
  document.getElementById('edScoreDateInp').value = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
function submitEditScoreV34() {
  const pickedDateIso = document.getElementById('edScoreDateInp').value || '';
  const payload = {
    userRole: APP.user.role, userName: APP.user.name, userScope: APP.user.scope,
    rowIdx: ED_SCORE.rowIdx, origFingerprint: ED_SCORE.fp, action: 'EDIT',
    newCode: ED_SCORE.newRuleCode || '',
    newDetail: document.getElementById('edRuleDetailInp').value.trim(),
    newDate: pickedDateIso ? isoToVN(pickedDateIso) : '',
    students: ED_SCORE.students,
    reason: document.getElementById('edScoreReasonInp').value.trim() || 'Cập nhật lại thông tin'
  };
  runServer('editOrDeleteScoreRecord', [payload], 'Đang cập nhật bản ghi...', res => {
    showToast((res && res.message) || 'Hoàn tất.', (res && res.success) ? 'ok' : 'err');
    if (res && res.success) {
      triggerSensoryFeedbackV396(true);
      closeModal('modalEditScoreV34');
      refreshCurrentSpotlightViewV397();
      if (APP.currentDrilldownClass && !document.getElementById('modalDrilldown').classList.contains('hidden') && typeof openClassDrilldown === 'function') openClassDrilldown(APP.currentDrilldownClass);
      if (typeof loadRankingData === 'function' && APP.activeHub === 3) loadRankingData();
    }
  });
}
function submitDeleteFromEditModalV34() {
  runServer('editOrDeleteScoreRecord', [{
    userRole: APP.user.role, userName: APP.user.name, userScope: APP.user.scope,
    rowIdx: ED_SCORE.rowIdx, origFingerprint: ED_SCORE.fp, action: 'DELETE',
    reason: document.getElementById('edScoreReasonInp').value.trim() || 'Xóa bản ghi nhầm'
  }], 'Đang chuyển vào Thùng rác...', res => {
    showToast((res && res.message) || 'Hoàn tất.', (res && res.success) ? 'ok' : 'err');
    if (res && res.success) {
      triggerSensoryFeedbackV396(true);
      closeModal('modalEditScoreV34'); refreshServerTrashCountV396();
      refreshCurrentSpotlightViewV397();
      if (APP.currentDrilldownClass && !document.getElementById('modalDrilldown').classList.contains('hidden') && typeof openClassDrilldown === 'function') openClassDrilldown(APP.currentDrilldownClass);
      if (typeof loadRankingData === 'function' && APP.activeHub === 3) loadRankingData();
    }
  });
}

// ============================================================================
// 12. CÀI ĐẶT & KHỞI ĐỘNG ỨNG DỤNG V39.7
// ============================================================================
function openV35AuthorModal() { openModal('modalAuthorInfoV34'); }

function openV35SettingsSheet() {
  const u = APP.user || { name: 'Khách', role: 'HOC_SINH', scope: 'ALL' };
  const isStu = u.role === 'HOC_SINH';
  const hasBio = !!(V39.bioCred && V39.bioCred.credId && normVN(V39.bioCred.userName) === normVN(u.name));
  const soundLbl = V39.soundMode === 'BOTH' ? 'Âm bíp + Rung nhẹ' : (V39.soundMode === 'VIBRATE' ? 'Chỉ rung nhẹ (Im lặng)' : 'Đang tắt');

  document.getElementById('v35SettingsBody').innerHTML =
    `<div class="info-box mb-2"><b>${esc(u.name)}</b><div class="text-muted" style="font-size:11.5px;">Vai trò: ${esc(u.role)}${u.scope && u.scope !== 'ALL' ? (' • Lớp ' + esc(u.scope)) : ''} • Mã máy: <code>${esc((V39.deviceId || '').slice(0, 14))}</code></div></div>` +
    `<div class="v39-set-group">` +
      `<button type="button" class="v39-set-row" onclick="closeModal('v35SettingsSheet');openThemePicker(false);">${SVG_V39.palette(18)}<span style="flex:1;"><b>6 Phong cách Giao diện</b><div class="text-muted" style="font-size:11.5px;">Đang dùng: ${esc(THEME_NAMES_V335[APP.currentTheme] || '')}</div></span><span>›</span></button>` +
      `<div class="v39-set-row" style="cursor:default;flex-direction:column;align-items:stretch;gap:6px;">
         <div class="flex">${SVG_V39.vol(18)}<span style="flex:1;"><b>Âm báo &amp; Rung khi quét / đọc nhanh</b><div class="text-muted" style="font-size:11.5px;">Hiện tại: ${esc(soundLbl)}</div></span></div>
         <div class="grid-3" style="gap:5px;">
           <button type="button" class="btn ${V39.soundMode === 'BOTH' ? 'btn-primary' : 'btn-outline'} btn-sm" onclick="setSoundModeV396('BOTH');openV35SettingsSheet();">Âm + Rung</button>
           <button type="button" class="btn ${V39.soundMode === 'VIBRATE' ? 'btn-primary' : 'btn-outline'} btn-sm" onclick="setSoundModeV396('VIBRATE');openV35SettingsSheet();">Chỉ rung</button>
           <button type="button" class="btn ${V39.soundMode === 'OFF' ? 'btn-primary' : 'btn-outline'} btn-sm" onclick="setSoundModeV396('OFF');openV35SettingsSheet();">Tắt</button>
         </div>
       </div>` +
      (!isStu && V39.bioSupported ? `<button type="button" class="v39-set-row" onclick="closeModal('v35SettingsSheet');toggleBiometricSetupV396();">${SVG_V39.bio(18)}<span style="flex:1;"><b>${hasBio ? 'Tắt Vân tay / Khuôn mặt' : 'Bật Đăng nhập Vân tay / Khuôn mặt'}</b><div class="text-muted" style="font-size:11.5px;">${hasBio ? 'Đã liên kết khóa phần cứng với máy này' : 'Mở khóa nhanh, không lưu mật khẩu thô'}</div></span><span>›</span></button>` : '') +
      (!isStu ? `<button type="button" class="v39-set-row" onclick="closeModal('v35SettingsSheet');openHub(6);">${SVG_V39.key(18)}<span style="flex:1;"><b>Đổi mật khẩu (6–12 ký tự) &amp; Quản trị</b></span><span>›</span></button>` : '') +
      (!isStu ? `<button type="button" class="v39-set-row" onclick="closeModal('v35SettingsSheet');openTrashBinModalV395();">${SVG_V39.trash(18)}<span style="flex:1;"><b>Thùng rác &amp; Khôi phục dữ liệu</b></span><span>›</span></button>` : '') +
      `<button type="button" class="v39-set-row" onclick="closeModal('v35SettingsSheet');openHub(9);">${SVG_V39.rules(18)}<span style="flex:1;"><b>Tra cứu Quy chế Điểm thi đua</b></span><span>›</span></button>` +
      `<button type="button" class="v39-set-row" onclick="closeModal('v35SettingsSheet');checkAppUpdateV395(true);">${SVG_V39.update(18)}<span style="flex:1;"><b>Kiểm tra &amp; Cập nhật ứng dụng (${APP_VER_SHORT})</b></span><span>›</span></button>` +
      `<button type="button" class="v39-set-row" onclick="closeModal('v35SettingsSheet');runConnectionDiagV401();">${SVG_V39.refresh ? SVG_V39.refresh(18) : ''}<span style="flex:1;text-align:left;">Chẩn đoán kết nối máy chủ</span><span>→</span></button><button type="button" class="v39-set-row" onclick="closeModal('v35SettingsSheet');resetConnectionAndReloginV401();"><span style="flex:1;text-align:left;color:var(--warn);">Đặt lại link máy chủ &amp; Đăng nhập lại</span><span>→</span></button><button type="button" class="v39-set-row" onclick="closeModal('v35SettingsSheet');openV35AuthorModal();">${SVG_V39.info(18)}<span style="flex:1;"><b>Thông tin Hệ thống &amp; Bản quyền</b></span><span>›</span></button>` +
    `</div>` +
    `<button type="button" class="btn btn-err btn-block" onclick="closeModal('v35SettingsSheet');doLogout(false);">${SVG_V39.logout(16)} <span>Đăng xuất khỏi thiết bị</span></button>`;
  openModal('v35SettingsSheet');
}

document.addEventListener('DOMContentLoaded', async () => {
  cleanupLegacyLocalStorageV39();
  loadSoundModeV396();
  loadFavPrefsV397();
  loadPinnedRulesV39();
  loadQueueAndHistoryV39();
  loadCustomRecentRulesV396();

  try { setAppTheme(localStorage.getItem(K_THEME) || 'theme-youth', false); } catch (e) { setAppTheme('theme-youth', false); }
  await initDeviceIdentityV395();
  await initBiometricAvailabilityV396();

  const ov = document.getElementById('loadingOverlay');
  if (ov) ov.addEventListener('click', () => { bgLoadState.dismissed = true; syncLoadUI(); });

  window.addEventListener('online', () => {
    updateNetworkAndBadges();
    showToast('Đã có kết nối mạng trở lại!', 'ok');
    checkInsurance4hAutoSyncV396();
  });
  window.addEventListener('offline', () => {
    updateNetworkAndBadges();
    showToast('Mất kết nối mạng — mọi thao tác vẫn lưu an toàn vào Giỏ chờ Offline.', 'warn');
  });

  setInterval(() => updateGreetingClockV396(), 30000);
  setInterval(() => checkInsurance4hAutoSyncV396(), 60000);

  if (!IS_NATIVE_GAS && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js?v=3970').catch(() => {});
  }

  ensureVoiceInputsDecorated();
  restoreSessionFromLocal();
  setTimeout(() => checkAppUpdateV395(false), 2600);
  setTimeout(() => checkInsurance4hAutoSyncV396(), 3500);
});

window.V39_CORE = {
  getStudentsFlat: () => V39.studentsFlat,
  findStuByCode: raw => {
    const clean = String(raw || '').trim(); if (!clean) return null;
    if (V39.studentByCode.has(clean)) return V39.studentByCode.get(clean);
    for (const d of (clean.match(/\d{6,15}/g) || [])) if (V39.studentByCode.has(d)) return V39.studentByCode.get(d);
    const dig = clean.replace(/\D/g, '');
    if (dig && V39.studentByCode.has(dig)) return V39.studentByCode.get(dig);
    if (dig.length >= 6) {
      const m = V39.studentsFlat.filter(s => s.maHS && s.maHS.endsWith(dig));
      if (m.length === 1) return m[0];
    }
    return null;
  },
  commitStudent: (stu, sourceTag, modeOverride, photoTimeOpt) => v39HandleScannedStudent(stu, sourceTag, modeOverride, photoTimeOpt),
  ensureCatalogReady: () => V39.studentsFlat.length > 50 ? Promise.resolve(V39.studentsFlat) : syncOfflineCatalogV39(true).then(() => V39.studentsFlat)
};

window.APP = APP;
window.V39 = V39;


// ============================================================================
// V40.0 PRO: THANH NÚT ẢO GỌN CẠNH PHẢI (↑ / ↻, TỰ ẨN 3s) + XOAY NGANG TỰ ẨN DOCK 4s
// ============================================================================
(function initV40SmartNavigationAndRail() {
  if (window.__CVA_V40_NAV_INIT__) return;
  window.__CVA_V40_NAV_INIT__ = true;

  let railTimer = null, landTimer = null;
  const isLandCompact = () => window.matchMedia && window.matchMedia('(orientation: landscape) and (max-height: 520px)').matches;

  function mountV40Controls() {
    if (!document.getElementById('v40MicroRail')) {
      const rail = document.createElement('div');
      rail.id = 'v40MicroRail';
      rail.className = 'v40-micro-rail';
      rail.innerHTML =
        '<button type="button" id="v40BtnTop" class="v40-rail-btn hidden" title="Lên đầu trang" aria-label="Lên đầu trang">' +
          '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="19" x2="12" y2="5"/><polyline points="5 12 12 5 19 12"/></svg>' +
        '</button>' +
        '<button type="button" id="v40BtnRefresh" class="v40-rail-btn" title="Làm mới dữ liệu hiện tại" aria-label="Làm mới">' +
          '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><polyline points="21 3 21 9 15 9"/></svg>' +
        '</button>';
      document.body.appendChild(rail);

      rail.querySelector('#v40BtnTop').onclick = () => {
        window.scrollTo({ top: 0, behavior: 'smooth' });
        scheduleHideRail();
      };
      rail.querySelector('#v40BtnRefresh').onclick = () => {
        if (typeof APP !== 'undefined') {
          if (APP.activeHub === 3 && typeof loadRankingData === 'function') loadRankingData();
          else if (APP.activeHub === 10 && typeof syncV39QueueAll === 'function') syncV39QueueAll(false, false, true);
          else if (typeof syncOfflineCatalogV39 === 'function') syncOfflineCatalogV39(true, true);
          else window.location.reload();
        }
        scheduleHideRail();
      };
    }

    if (!document.getElementById('v40LandDockBtn')) {
      const btn = document.createElement('button');
      btn.id = 'v40LandDockBtn';
      btn.type = 'button';
      btn.className = 'v40-land-dock-btn';
      btn.title = 'Mở thanh điều hướng (tự ẩn sau 4 giây)';
      btn.setAttribute('aria-label', 'Mở thanh điều hướng');
      btn.innerHTML = '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="6" cy="12" r="1.5" fill="currentColor"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/><circle cx="18" cy="12" r="1.5" fill="currentColor"/></svg>';
      btn.onclick = (e) => {
        e.stopPropagation();
        const dw = document.getElementById('v39DockWrap');
        if (!dw) return;
        const willOpen = !dw.classList.contains('v40-land-open');
        dw.classList.toggle('v40-land-open', willOpen);
        btn.classList.toggle('is-open', willOpen);
        clearTimeout(landTimer);
        if (willOpen) {
          landTimer = setTimeout(() => {
            dw.classList.remove('v40-land-open');
            btn.classList.remove('is-open');
          }, 4000);
        }
      };
      document.body.appendChild(btn);
    }
  }

  function scheduleHideRail() {
    clearTimeout(railTimer);
    railTimer = setTimeout(() => {
      const r = document.getElementById('v40MicroRail');
      if (r) r.classList.remove('is-visible');
    }, 3000);
  }

  function onScrollV40() {
    mountV40Controls();
    const r = document.getElementById('v40MicroRail');
    const loginEl = document.getElementById('loginScreen');
    const camOv = document.getElementById('camProOverlay');
    const modalOpen = !!document.querySelector('.modal-bg:not(.hidden)');
    if (!r || (loginEl && !loginEl.classList.contains('hidden')) || (camOv && !camOv.classList.contains('hidden')) || modalOpen) {
      if (r) r.classList.remove('is-visible');
      return;
    }
    const y = window.scrollY || document.documentElement.scrollTop || 0;
    const bTop = document.getElementById('v40BtnTop');
    if (bTop) bTop.classList.toggle('hidden', y < 240);
    if (y > 120) {
      r.classList.add('is-visible');
      scheduleHideRail();
    } else {
      r.classList.remove('is-visible');
    }
  }

  window.addEventListener('scroll', onScrollV40, { passive: true });
  document.addEventListener('DOMContentLoaded', mountV40Controls);
  setTimeout(mountV40Controls, 500);
})();


// ============================================================================
// V40.1 PRO: CHẨN ĐOÁN KẾT NỐI MÁY CHỦ & ĐẶT LẠI LINK API KHI BỊ KẸT CACHE
// ============================================================================
function resetConnectionAndReloginV401() {
  try {
    localStorage.removeItem(K_API);
    localStorage.removeItem(K_SESSION);
    APP.sessionToken = '';
  } catch (e) {}
  showToast('Đã đặt lại đường link máy chủ mặc định V40.1 — vui lòng đăng nhập lại!', 'ok');
  setTimeout(() => { window.location.reload(); }, 600);
}

async function runConnectionDiagV401() {
  const savedApi = (localStorage.getItem(K_API) || '').trim();
  const activeUrl = getApiUrl();
  showLoading('Đang kiểm tra kết nối máy chủ Thi đua...');
  try {
    const resp = await fetch(activeUrl + '?action=health&t=' + Date.now(), { cache: 'no-store' });
    const txt = await resp.text();
    hideLoading();
    let j = null;
    try { j = JSON.parse(txt); } catch (eP) {}
    if (!j) {
      alert('⚠️ Link /exec trả về không phải JSON (có thể đang mở trong Zalo hoặc lỗi quyền):\n\n' + txt.slice(0, 260));
      return;
    }
    if (j.service && /DOAN_BRIDGE/i.test(j.service)) {
      alert('⚠️ Link /exec này vẫn đang dính tệp Cầu nối cũ (V69_CAUNOI)!\nHãy xóa tệp V69_CAUNOI trên Apps Script rồi triển khai Phiên bản mới.');
      return;
    }
    const sh = j.sheets || {}, st = j.selfTest || {}, md = j.modules || {};
    const msg =
      '✅ MÁY CHỦ: ' + (j.version || 'OK') + ' • ' + (j.currentWeek || '') + '\n' +
      '• Link đang dùng: ' + (savedApi ? '(Tùy chỉnh) ' : '(Mặc định) ') + activeUrl.slice(0, 56) + '...\n' +
      '• Có token phiên: ' + (APP.sessionToken ? 'Có' : 'KHÔNG (cần đăng nhập lại)') + '\n' +
      '• Số dòng Sheet: CHI_TIET_DIEM=' + sh.CHI_TIET_DIEM + ' | TIET_HOC=' + sh.XEP_LOAI_TIET_HOC + ' | AUDIT_LOG=' + sh.AUDIT_LOG + '\n' +
      '• Module: V396=' + (md.v396Loaded ? 'OK' : 'THIẾU') + ' | NP_Bridge=' + (md.npBridgeLoaded ? 'OK' : 'THIẾU') + '\n' +
      '• Self-Test: BXH=' + (st.rankingOk ? ('OK (' + st.rankingRows + ' lớp)') : ('LỖI: ' + st.rankingMsg)) +
      ' | KT Tiết=' + (st.lessonAuditOk ? ('OK (' + st.lessonAuditRows + ' lớp)') : ('LỖI: ' + st.lessonAuditMsg)) +
      ' | BCS=' + (st.bcsWorkloadOk ? ('OK (' + st.bcsWorkloadRows + ' CB)') : ('LỖI: ' + st.bcsWorkloadMsg));
    alert(msg);
  } catch (err) {
    hideLoading();
    alert('❌ Lỗi kết nối máy chủ: ' + (err && err.message ? err.message : err) + '\nHãy kiểm tra mạng Wi-Fi/4G và bấm Đặt lại kết nối nếu cần.');
  }
}


// ============================================================================
// V40.2 PRO: CÀI ĐẶT ỨNG DỤNG PWA CHUẨN QUỐC TẾ (ANDROID / iOS SAFARI / PC)
// ============================================================================
window.__CVA_INSTALL_PROMPT__ = null;

function isStandalonePwaV402() {
  return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
}
function isIosDeviceV402() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
}
function syncPwaButtonsV402() {
  const installed = isStandalonePwaV402();
  const isIos = isIosDeviceV402();
  const bLog = document.getElementById('v402LoginPwaBtn');
  const bTop = document.getElementById('v402TopPwaBtn');
  const lbl = document.getElementById('v402LoginPwaLbl');
  if (lbl) lbl.textContent = isIos ? 'Thêm vào Màn hình chính (iPhone/iPad)' : 'Cài đặt Ứng dụng lên thiết bị';
  if (bLog) bLog.classList.toggle('hidden', installed);
  if (bTop) bTop.classList.toggle('hidden', installed);
}

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  window.__CVA_INSTALL_PROMPT__ = e;
  syncPwaButtonsV402();
});
window.addEventListener('appinstalled', () => {
  window.__CVA_INSTALL_PROMPT__ = null;
  syncPwaButtonsV402();
  showToast('Đã cài đặt Ứng dụng Thi Đua CVA lên thiết bị!', 'ok');
});

async function promptInstallPwaV402() {
  if (isStandalonePwaV402()) {
    showToast('Bạn đang sử dụng trực tiếp bản Ứng dụng đã cài đặt!', 'ok');
    return;
  }
  if (window.__CVA_INSTALL_PROMPT__) {
    try {
      const dp = window.__CVA_INSTALL_PROMPT__;
      dp.prompt();
      const ch = await dp.userChoice.catch(() => ({ outcome: 'dismissed' }));
      if (ch && ch.outcome === 'accepted') {
        window.__CVA_INSTALL_PROMPT__ = null;
        syncPwaButtonsV402();
      }
      return;
    } catch (e) {}
  }
  const isIos = isIosDeviceV402();
  const isAndroid = /Android/i.test(navigator.userAgent);
  const body = document.getElementById('pwaInstallBodyV402');
  if (body) {
    body.innerHTML = isIos
      ? `<div class="info-box" style="line-height:1.65;">
           <div style="font-weight:800;margin-bottom:6px;color:var(--primary-dark);">Cài trên iPhone / iPad (Trình duyệt Safari):</div>
           <ol style="padding-left:18px;margin:0;">
             <li>Mở trang này bằng trình duyệt <b>Safari</b> (nếu đang mở trong Zalo, chạm góc phải chọn <i>Mở bằng Safari</i>).</li>
             <li>Chạm nút <b>Chia sẻ</b> (ô vuông có mũi tên hướng lên ↑ ở thanh đáy Safari).</li>
             <li>Cuộn xuống chọn <b>Thêm vào Màn hình chính (Add to Home Screen)</b> → bấm <b>Thêm</b>.</li>
           </ol>
         </div>`
      : (isAndroid
        ? `<div class="info-box" style="line-height:1.65;">
             <div style="font-weight:800;margin-bottom:6px;color:var(--primary-dark);">Cài thành Ứng dụng trên Android (Chrome / Edge):</div>
             <ol style="padding-left:18px;margin:0;">
               <li>Mở trang này bằng trình duyệt <b>Chrome</b> (không mở trong trình duyệt Zalo).</li>
               <li>Chạm dấu <b>⋮</b> ở góc trên bên phải trình duyệt.</li>
               <li>Chọn <b>Cài đặt ứng dụng</b> (hoặc <b>Thêm vào màn hình chính</b>) → bấm <b>Cài đặt</b>.</li>
             </ol>
           </div>`
        : `<div class="info-box" style="line-height:1.65;">
             <div style="font-weight:800;margin-bottom:6px;color:var(--primary-dark);">Cài thành Ứng dụng trên Máy tính (Chrome / Edge):</div>
             <ol style="padding-left:18px;margin:0;">
               <li>Nhìn góc phải thanh địa chỉ trình duyệt, bấm biểu tượng <b>Cài đặt (Màn hình có mũi tên ↓)</b>.</li>
               <li>Hoặc bấm menu <b>⋮</b> → <b>Lưu và chia sẻ / Ứng dụng</b> → <b>Cài đặt Thi Đua CVA</b>.</li>
             </ol>
           </div>`);
  }
  openModal('modalPwaInstallV402');
}

function copyTextQuickV402(txt) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(txt).then(() => showToast('Đã sao chép: ' + txt, 'ok')).catch(() => showToast(txt, 'ok'));
  } else showToast(txt, 'ok');
}

document.addEventListener('DOMContentLoaded', syncPwaButtonsV402);
setTimeout(syncPwaButtonsV402, 400);


// ============================================================================
// V40.3 PRO: NHẮC ĐỒNG BỘ TOÀN MÀN HÌNH + XÁC NHẬN LẶP TẦNG 2 + SMART SCROLL-HIDE DOCK
// ============================================================================
let _v403RepResolve = null;
function askUserRepeatConfirmV403(conflict) {
  return new Promise(resolve => {
    _v403RepResolve = resolve;
    const isAdmin = APP.user && APP.user.role === 'ADMIN';
    const wBox = document.getElementById('v403RepWarnBox');
    const rBox = document.getElementById('v403RepRoleNote');
    const rInp = document.getElementById('v403RepReasonInp');
    const btnC = document.getElementById('v403RepContinueBtn');
    if (wBox) {
      wBox.innerHTML =
        `<b>${esc(conflict.hoTen)} (${esc(conflict.lop)})</b> đã có ghi nhận <b>[${esc(conflict.code)}] ${esc(conflict.existingDetail || conflict.detail)}</b> ` +
        `ngày <b>${esc(conflict.existingDate)}</b> lúc <b>${esc(conflict.existingTime || 'trong ngày')}</b> bởi <b>${esc(conflict.existingBy)}</b>.`;
    }
    if (rBox) {
      rBox.innerHTML = isAdmin
        ? 'Tài khoản <b>Admin</b>: Bấm <b>Vẫn tiếp tục lưu (Lần 2)</b> sẽ ghi nhận thẳng vào sổ điểm thi đua.'
        : 'Tài khoản <b>Ban Cán sự / Sao đỏ / GVCN</b>: Nếu bấm <b>Vẫn tiếp tục lưu (Lần 2)</b>, phiếu sẽ được chuyển sang <b>Hàng đợi Admin duyệt</b> (chưa tính điểm ngay cho tới khi Admin phê duyệt).';
    }
    if (rInp) rInp.value = '';
    if (btnC) btnC.textContent = isAdmin ? 'Vẫn tiếp tục lưu (Lần 2)' : 'Gửi Admin duyệt (Lần 2)';
    openModal('modalRepeatConfirmV403');
  });
}

function resolveRepeatConfirmV403(proceed) {
  const reason = ((document.getElementById('v403RepReasonInp') || {}).value || '').trim();
  closeModal('modalRepeatConfirmV403');
  const cb = _v403RepResolve;
  _v403RepResolve = null;
  if (cb) cb({ proceed: !!proceed, reason });
}

const V403_SNOOZE_KEY = 'CVA_V403_UNSYNCED_SNOOZE_UNTIL';
function showUnsyncedGuardIfNeededV403(forceIgnoreSnooze) {
  if (!APP.user || APP.user.role === 'HOC_SINH') return;
  if (!Array.isArray(V39.queue) || V39.queue.length === 0) return;
  if (APP.activeHub === 10) return;
  const camOv = document.getElementById('cvaProCamOverlay');
  if (camOv && !camOv.classList.contains('hidden')) return;
  try {
    const snoozeUntil = Number(sessionStorage.getItem(V403_SNOOZE_KEY) || 0);
    if (!forceIgnoreSnooze && snoozeUntil > Date.now()) return;
  } catch (e) {}

  const cnt = V39.queue.length;
  const clsSet = new Set();
  V39.queue.forEach(it => (it.targets || []).forEach(t => { if (t.lop) clsSet.add(t.lop); }));
  const tEl = document.getElementById('v403UnsyncedTitle');
  const pEl = document.getElementById('v403UnsyncedPreview');
  if (tEl) tEl.textContent = `Bạn chưa đồng bộ ${cnt} phiếu hôm nay lên hệ thống! Hãy đồng bộ ngay!`;
  if (pEl) {
    pEl.innerHTML = V39.queue.slice(0, 4).map(it => {
      const who = (it.targets || []).map(t => `${t.hoTen} (${t.lop})`).join(', ');
      const what = (it.rules || []).map(r => `[${r.code}] ${r.detail}`).join(' + ');
      return `<div class="v403-up-row"><b>${esc(it.timeHHMM)} · ${esc(it.dateVN)}</b> — ${esc(who)}: ${esc(what)}</div>`;
    }).join('') + (cnt > 4 ? `<div class="v403-up-more">… và ${cnt - 4} phiếu khác (${clsSet.size} Chi đoàn)</div>` : '');
  }
  const ov = document.getElementById('modalUnsyncedGuardV403');
  if (ov) {
    ov.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
  }
}

function hideUnsyncedGuardV403() {
  const ov = document.getElementById('modalUnsyncedGuardV403');
  if (ov) ov.classList.add('hidden');
  document.body.style.overflow = '';
}

function goCheckAndSyncFromGuardV403() {
  hideUnsyncedGuardV403();
  openHub(10);
}

function snoozeUnsyncedGuardV403() {
  try { sessionStorage.setItem(V403_SNOOZE_KEY, String(Date.now() + 15 * 60 * 1000)); } catch (e) {}
  hideUnsyncedGuardV403();
  showToast('Sẽ nhắc bạn đồng bộ lại sau 15 phút!', 'warn');
}

(function bindV403UnsyncedAndSmartDock() {
  if (window.__CVA_V403_BOUND__) return;
  window.__CVA_V403_BOUND__ = true;
  let hiddenAt = 0, lastScrollY = 0;

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { hiddenAt = Date.now(); }
    else if (document.visibilityState === 'visible') {
      if (hiddenAt > 0 && (Date.now() - hiddenAt) >= 120000) showUnsyncedGuardIfNeededV403(false);
    }
  });
  setTimeout(() => showUnsyncedGuardIfNeededV403(true), 1400);

  window.addEventListener('scroll', () => {
    const dw = document.getElementById('v39DockWrap');
    if (!dw || dw.classList.contains('hidden')) return;
    const isLand = window.matchMedia && window.matchMedia('(orientation: landscape) and (max-height: 520px)').matches;
    if (isLand) return;
    const curY = Math.max(0, window.scrollY || document.documentElement.scrollTop || 0);
    const dy = curY - lastScrollY;
    lastScrollY = curY;
    if (curY < 90 || dy < -10) dw.classList.remove('v403-scroll-hide');
    else if (dy > 14 && curY > 180) dw.classList.add('v403-scroll-hide');
  }, { passive: true });
})();
