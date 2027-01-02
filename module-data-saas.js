// =====================================================================
// NGỌC PHÚ PHYSICS — V7.9 Pro: module-data-saas.js
// 1. Trung tâm Xuất / Nhập Dữ liệu Toàn diện Phân quyền (Admin · GV · HS):
//    - Xuất Excel (.xlsx) theo Tuần / Học kì / Năm học đúng quyền từng vai trò
//    - Nhập hàng loạt Danh sách GV, Danh sách HS, Thi đua Chi đoàn (Inline)
//    - Xuất Gói sao lưu chuyển giao JSON toàn trường
// 2. Kiến trúc Thương mại Đa trường White-Label, License Key & Chế độ Demo:
//    - Quản lý Trường Đối tác (3 gói: Teacher Pro · Youth Union · School Enterprise)
//    - Cấp phát & Kích hoạt License Key, Link White-Label (?school=MA_TRUONG)
//    - Trình khởi tạo trường mới 15 phút (Onboarding Wizard) & Demo Sandbox
// =====================================================================

(function () {
  const NP = window.NP;
  if (!NP) return;

  const DS = {
    branding: null,
    dhSubTab: 'export',      // 'export' | 'import'
    dhPeriod: 'ALL',         // 'ALL' | 'HKI' | 'HKII' | 'CA_NAM' | 'week:1..35'
    dhClass: '',
    dhSubject: '',
    dhImportKind: 'teachers', // 'teachers' | 'students' | 'conduct'
    saasTab: 'tenants',      // 'tenants' | 'wizard' | 'demo_license'
    saasShowForm: false,
    saasEditTenant: null
  };

  const PLAN_META = {
    teacher_pro:       { name: 'Teacher Pro (Cá nhân GV)',       badge: 'badge-teal',    desc: 'OMR Camera · Đảo đề 48 mã · Kiểm tra TT · Sổ điểm vnEdu · Bài tập Drive' },
    youth_union:       { name: 'Youth Union (Đoàn trường)',      badge: 'badge-warm',    desc: 'Thi đua 25 Chi đoàn · Bí thư/Sao đỏ · Khiếu nại · Cuộc thi trực tuyến TW Đoàn' },
    school_enterprise: { name: 'School Enterprise (Toàn trường)', badge: 'badge-success', desc: 'Full 100% Hệ sinh thái · White-Label tên & logo trường · 2.000+ HS · TKB Đổi tiết' }
  };

  function normVi(s) {
    return (NP.removeAccents ? NP.removeAccents(String(s || '')) : String(s || ''))
      .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  }
  function fmtDateVn(iso) {
    const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? `${m[3]}/${m[2]}/${m[1]}` : String(iso || '');
  }
  function getTodayStamp() {
    return new Date().toISOString().slice(0, 10).replace(/-/g, '');
  }
  function getUrlSchoolCode() {
    try { return (new URLSearchParams(window.location.search).get('school') || '').trim().toUpperCase(); } catch (e) { return ''; }
  }

  // ===================================================================
  // 1. TỰ ĐỘNG NẠP & ÁP DỤNG THƯƠNG HIỆU ĐA TRƯỜNG WHITE-LABEL
  // ===================================================================
  async function loadAndApplyBranding(force = false) {
    if (DS.branding && !force) return DS.branding;
    const urlCode = getUrlSchoolCode();
    try {
      const r = await NP.rpc('rpc_tenant_get_active_branding', {
        p_token: NP.state?.session?.token || null,
        p_school_code: urlCode || null
      }, 9000);
      if (r && r.ok) {
        DS.branding = r;
        applyBrandingToDom(r);
      }
    } catch (e) {}
    return DS.branding;
  }

  function applyBrandingToDom(b) {
    if (!b || !b.school_name) return;
    if (b.school_code && b.school_code !== 'CVAA_DN') {
      document.title = `${b.brand_title || 'NGỌC PHÚ PHYSICS'} — ${b.school_name}`;
      document.querySelectorAll('.topbar-sub, .brand-sub').forEach((el) => {
        el.textContent = b.school_name.toUpperCase();
      });
      if (b.brand_title) {
        document.querySelectorAll('.topbar-title, .brand-title').forEach((el) => {
          el.textContent = b.brand_title;
        });
      }
    }
  }

  // ===================================================================
  // 2. HÀM XUẤT EXCEL (.XLSX) & JSON CHUYỂN GIAO PHÂN QUYỀN
  // ===================================================================
  function buildPeriodSelectorHtml(selected) {
    const wks = [];
    for (let w = 1; w <= 35; w++) wks.push(`<option value="week:${w}" ${selected === `week:${w}` ? 'selected' : ''}>Tuần ${w}</option>`);
    return `
      <option value="ALL" ${selected === 'ALL' ? 'selected' : ''}>Tất cả (Trọn năm học)</option>
      <option value="HKI" ${selected === 'HKI' ? 'selected' : ''}>Học kì I (Tuần 1 – 18)</option>
      <option value="HKII" ${selected === 'HKII' ? 'selected' : ''}>Học kì II (Tuần 19 – 35)</option>
      <option value="CA_NAM" ${selected === 'CA_NAM' ? 'selected' : ''}>Tổng kết Cả năm</option>
      <optgroup label="Lọc theo từng Tuần học (Thi đua)">${wks.join('')}</optgroup>`;
  }

  async function executeExport(dataset, label) {
    if (dataset !== 'school_full_backup' && typeof window.XLSX === 'undefined') {
      return NP.toast('Thư viện xuất Excel đang tải, thử lại sau 2 giây.', 'warn');
    }
    NP.toast(`Đang tổng hợp dữ liệu "${label}"...`, 'info');
    try {
      const res = await NP.rpc('rpc_data_hub_export_bundle', {
        p_token: NP.state.session.token,
        p_dataset: dataset,
        p_period: DS.dhPeriod || 'ALL',
        p_class_code: DS.dhClass || null,
        p_subject_name: DS.dhSubject || null
      }, 24000);

      // 1. Gói JSON chuyển giao toàn trường (Admin)
      if (dataset === 'school_full_backup') {
        const blob = new Blob([JSON.stringify(res.bundle || {}, null, 2)], { type: 'application/json;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a'); a.href = url; a.download = `NGOCPHU_Backup_ToanTruong_${getTodayStamp()}.json`; a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1500);
        return NP.toast('Đã tải xuống Gói Sao lưu Chuyển giao Toàn trường (.json)!', 'success');
      }

      const wb = window.XLSX.utils.book_new();
      const stamp = getTodayStamp();

      // 2. Hồ sơ cá nhân Học sinh (nhiều sheet sạch!)
      if (dataset === 'my_profile_bundle') {
        const b = res.bundle || {};
        const stu = b.student || {};
        const sumRows = (b.term_summaries || []).map((s) => {
          const flat = { 'Năm học': s.school_year, 'Học kì': s.semester, 'Lớp': s.class_code, 'KQ Học tập': s.academic_rank, 'KQ Rèn luyện': s.conduct_rank, 'Nghỉ (Tổng)': s.absences_total, 'Danh hiệu': s.award_title };
          Object.entries(s.subjects_json || {}).forEach(([k, v]) => { flat[k] = v; });
          return flat;
        });
        window.XLSX.utils.book_append_sheet(wb, window.XLSX.utils.json_to_sheet(sumRows.length ? sumRows : [{ 'Thông báo': 'Chưa có bảng tổng kết đa môn' }]), 'TongKet_CacMon');

        const grRows = (b.subject_grades || []).map((g) => ({
          'Học kì': g.semester, 'Môn học': g.subject_name,
          'Điểm TX': Array.isArray(g.tx_scores) ? g.tx_scores.join(', ') : '',
          'Giữa kì': g.grade_mode === 'comment' ? g.gk_text : (g.gk_score ?? ''),
          'Cuối kì': g.grade_mode === 'comment' ? g.ck_text : (g.ck_score ?? ''),
          'ĐTB môn': g.grade_mode === 'comment' ? g.avg_text : (g.avg_score ?? ''),
          'Xếp loại TT22': g.tt22_level || ''
        }));
        window.XLSX.utils.book_append_sheet(wb, window.XLSX.utils.json_to_sheet(grRows.length ? grRows : [{ 'Thông báo': 'Chưa có bảng điểm chi tiết' }]), 'DiemChiTiet_Mon');

        const cdRows = (b.conduct_logs || []).map((l, i) => ({
          'STT': i + 1, 'Tuần': l.week_label, 'Ngày': l.log_date, 'Mã mục': l.rule_code,
          'Nội dung': l.description, 'Điểm': l.points, 'Người ghi nhận': l.recorder
        }));
        window.XLSX.utils.book_append_sheet(wb, window.XLSX.utils.json_to_sheet(cdRows.length ? cdRows : [{ 'Thông báo': 'Chưa có lượt cộng/trừ thi đua trong giai đoạn chọn' }]), 'ThiDua_CaNhan');

        window.XLSX.writeFile(wb, `HoSo_HocTap_RenLuyen_${stu.class_code || 'HS'}_${stu.vnedu_code || stamp}.xlsx`);
        return NP.toast('Đã xuất Phiếu Tổng hợp Học tập & Rèn luyện Cá nhân (.xlsx)!', 'success');
      }

      // 3. Các bộ dữ liệu Admin & Giáo viên
      const rows = res.rows || [];
      if (!rows.length) return NP.toast(`Không có dữ liệu "${label}" khớp bộ lọc hiện tại.`, 'warn');

      let sheetRows = rows;
      let sheetName = 'DuLieu';
      if (dataset === 'users_teachers') {
        sheetName = 'DanhSach_GiaoVien';
        sheetRows = rows.map((r, i) => ({
          'STT': i + 1, 'Họ và tên': r.full_name, 'Tên đăng nhập': r.username, 'Số điện thoại': r.phone,
          'Môn giảng dạy': r.subject_specialty, 'Lớp CN': r.homeroom_class_code, 'Chức vụ': r.position_title,
          'Số CCCD': r.cccd, 'Ngày sinh': r.dob, 'Vai trò': r.role, 'Trạng thái': r.approval_status
        }));
      } else if (dataset === 'users_students') {
        sheetName = 'DanhSach_HocSinh';
        sheetRows = rows.map((r, i) => ({
          'STT': i + 1, 'Lớp': r.class_code, 'STT Lớp': r.order_index, 'Mã vnEdu': r.vnedu_code,
          'SBD': r.exam_sbd, 'Họ và tên': r.full_name, 'Ngày sinh': r.dob, 'Số CCCD': r.cccd, 'SĐT Phụ huynh': r.parent_phone
        }));
      } else if (dataset === 'grades_detail') {
        sheetName = 'SoDiem_ChiTiet';
        sheetRows = rows.map((g, i) => ({
          'STT': i + 1, 'Lớp': g.class_code, 'Môn': g.subject_name, 'Học kì': g.semester,
          'Mã vnEdu': g.student_vnedu, 'Họ và tên': g.student_name,
          'TX': Array.isArray(g.tx_scores) ? g.tx_scores.join(', ') : '',
          'GK': g.grade_mode === 'comment' ? g.gk_text : (g.gk_score ?? ''),
          'CK': g.grade_mode === 'comment' ? g.ck_text : (g.ck_score ?? ''),
          'ĐTB': g.grade_mode === 'comment' ? g.avg_text : (g.avg_score ?? ''),
          'Thông tư 22': g.tt22_level || ''
        }));
      } else if (dataset === 'term_summaries') {
        sheetName = 'BangTongKet_12Mon';
        sheetRows = rows.map((s, i) => {
          const obj = { 'STT': i + 1, 'Lớp': s.class_code, 'Học kì': s.semester, 'Mã vnEdu': s.student_vnedu, 'CCCD': s.cccd, 'Họ và tên': s.student_name, 'Ngày sinh': s.dob };
          Object.entries(s.subjects_json || {}).forEach(([k, v]) => { obj[k] = v; });
          obj['KQ Học tập'] = s.academic_rank; obj['KQ Rèn luyện'] = s.conduct_rank;
          obj['Nghỉ P'] = s.absences_excused; obj['Nghỉ K'] = s.absences_unexcused; obj['Danh hiệu'] = s.award_title;
          return obj;
        });
      } else if (dataset === 'conduct_standings') {
        sheetName = 'ThiDua_25ChiDoan';
        sheetRows = rows.map((c, i) => {
          const obj = { 'STT': i + 1, 'Chi đoàn': c.class_code, 'GVCN': c.homeroom_teacher, 'Sĩ số': c.student_count, 'ĐTB HK1': c.hk1_avg, 'Hạng HK1': c.hk1_rank, 'Xếp loại HK1': c.hk1_rating, 'ĐTB HK2': c.hk2_avg, 'Hạng HK2': c.hk2_rank, 'ĐTB Cả năm': c.year_avg, 'Hạng Cả năm': c.year_rank };
          Object.entries(c.weekly_json || {}).forEach(([wk, val]) => { obj[wk] = val; });
          return obj;
        });
      } else if (dataset === 'conduct_logs') {
        sheetName = 'NhatKy_ThiDua';
        sheetRows = rows.map((l, i) => ({
          'STT': i + 1, 'Chi đoàn': l.class_code, 'Tuần': l.week_label, 'Ngày': l.log_date,
          'Mã vnEdu': l.student_vnedu, 'Họ và tên': l.student_name, 'Mã lỗi': l.rule_code,
          'Nội dung': l.description, 'Phân loại': l.category, 'Điểm': l.points, 'Người ghi nhận': l.recorder
        }));
      } else if (dataset === 'pccm_full') {
        sheetName = 'PhanCong_ChuyenMon';
        sheetRows = rows.map((a, i) => ({
          'STT': i + 1, 'Năm học': a.school_year, 'Học kì': a.semester, 'Lớp': a.class_code,
          'Môn học': a.subject_name, 'Giáo viên': a.teacher_name_raw, 'GVCN': a.is_homeroom ? 'Có' : ''
        }));
      } else if (dataset === 'timetable_full') {
        sheetName = 'ThoiKhoaBieu_ToanTruong';
        sheetRows = rows.map((e, i) => ({
          'STT': i + 1, 'Lớp': e.class_code, 'Buổi': e.session_part, 'Thứ': `Thứ ${e.day_of_week}`,
          'Tiết': e.period_no, 'Môn học': e.subject_name, 'Giáo viên': e.teacher_name, 'Phòng': e.room
        }));
      }

      window.XLSX.utils.book_append_sheet(wb, window.XLSX.utils.json_to_sheet(sheetRows), sheetName);
      window.XLSX.writeFile(wb, `NGOCPHU_${sheetName}_${DS.dhPeriod.replace(':', '')}_${stamp}.xlsx`);
      NP.toast(`Đã xuất thành công ${sheetRows.length} dòng ra Excel (.xlsx)!`, 'success');
    } catch (err) {
      NP.toast(err.message || 'Chưa kích hoạt SQL V7.9 Xuất/Nhập dữ liệu.', 'error');
    }
  }

  function downloadImportTemplate(kind) {
    if (typeof window.XLSX === 'undefined') return NP.toast('Thư viện Excel đang tải.', 'warn');
    const wb = window.XLSX.utils.book_new();
    if (kind === 'teachers') {
      window.XLSX.utils.book_append_sheet(wb, window.XLSX.utils.aoa_to_sheet([
        ['Họ và tên', 'Số điện thoại', 'Tên đăng nhập', 'Môn giảng dạy', 'Lớp CN', 'Mã PIN khởi tạo', 'Số CCCD', 'Ngày sinh', 'Chức vụ'],
        ['Nguyễn Văn Mẫu', '0912345678', '0912345678', 'Vật lí', '12A1', '123456', '075088001234', '15/08/1988', 'GV'],
        ['Trần Thị Bích', '0987654321', '0987654321', 'Toán học', '11A2', '123456', '075190005678', '20/10/1990', 'TT']
      ]), 'Mau_GiaoVien');
      window.XLSX.writeFile(wb, 'Mau_Nhap_DanhSach_GiaoVien_V79.xlsx');
    } else if (kind === 'students') {
      window.XLSX.utils.book_append_sheet(wb, window.XLSX.utils.aoa_to_sheet([
        ['STT', 'Lớp', 'Mã vnEdu', 'SBD', 'Họ và tên', 'Ngày sinh', 'Số CCCD', 'SĐT Phụ huynh'],
        [1, '12A1', '2404490001', '12000001', 'Nguyễn Minh Khang', '12/05/2009', '070209001122', '0901234567'],
        [2, '12A1', '2404490002', '12000002', 'Lê Ngọc Anh Thư', '03/09/2009', '070309003344', '0907654321']
      ]), 'Mau_HocSinh');
      window.XLSX.writeFile(wb, 'Mau_Nhap_DanhSach_HocSinh_V79.xlsx');
    } else {
      window.XLSX.utils.book_append_sheet(wb, window.XLSX.utils.aoa_to_sheet([
        ['Chi đoàn', 'GVCN', 'Sĩ số', 'Tuần 1', 'Tuần 2', 'ĐTB HK1', 'Hạng HK1', 'Xếp loại HK1'],
        ['12A1', 'Nguyễn Văn Mẫu', 42, 430, 442, 436, 'Hạng 1', 'Hoàn thành xuất sắc nhiệm vụ'],
        ['12A2', 'Trần Thị Bích', 40, 415, 425, 420, 'Hạng 2', 'Hoàn thành tốt nhiệm vụ']
      ]), 'Mau_ThiDuaChiDoan');
      window.XLSX.writeFile(wb, 'Mau_Nhap_ThiDua_ChiDoan_V79.xlsx');
    }
    NP.toast('Đã tải tệp Excel mẫu chuẩn nhập liệu!', 'success');
  }

  // ===================================================================
  // 3. MÀN HÌNH TRUNG TÂM XUẤT / NHẬP DỮ LIỆU PHÂN QUYỀN (ADMIN · GV · HS)
  // ===================================================================
  async function renderDataExchangeHub(container) {
    if (!container) return;
    const role = NP.state?.session?.role || 'student';
    const isAdmin = role === 'teacher' && NP.state?.session?.user?.teacher_role === 'super_admin';
    const isStu = role === 'student';

    if (isStu) {
      const u = NP.state?.session?.user || {};
      container.innerHTML = `
        <div class="page-header" style="margin-bottom:10px;">
          <div>
            <h1 class="page-title">Xuất Hồ sơ Học tập &amp; Rèn luyện Cá nhân</h1>
            <p class="page-sub">Chỉ xuất dữ liệu của riêng <strong>${NP.esc(u.full_name || '')}</strong> (Lớp ${NP.esc(u.class_code || '')}) — bảo mật tuyệt đối, lưu làm hồ sơ theo dõi tiến bộ.</p>
          </div>
        </div>
        <div class="card">
          <div class="card-body">
            <div class="form-group">
              <label class="form-label">Chọn giai đoạn xuất (Tuần / Học kì / Cả năm)</label>
              <select id="v79-dh-per" class="form-control">${buildPeriodSelectorHtml(DS.dhPeriod)}</select>
            </div>
            <button type="button" class="btn btn-primary btn-block" id="btn-v79-stu-exp">
              ${NP.icon('download', 'ico-sm')} Xuất Excel Hồ sơ Học tập &amp; Thi đua Cá nhân (.xlsx)
            </button>
          </div>
        </div>`;
      document.getElementById('v79-dh-per').onchange = (e) => { DS.dhPeriod = e.target.value; };
      document.getElementById('btn-v79-stu-exp').onclick = () => executeExport('my_profile_bundle', 'Hồ sơ Cá nhân');
      return;
    }

    const sub = (!isAdmin && DS.dhSubTab === 'import') ? 'export' : DS.dhSubTab;
    const exportCards = [
      { ds: 'grades_detail',     ico: 'sheet',    col: 'teal',    title: 'Bảng điểm Chi tiết vnEdu',    sub: 'Cột TX, GK, CK, ĐTB & Xếp loại Thông tư 22',     adminOnly: false },
      { ds: 'term_summaries',    ico: 'award',    col: 'success', title: 'Bảng Tổng kết 12 Môn',        sub: 'Tổng hợp HK1/HK2/Cả năm, XLHT, XLRL, Danh hiệu', adminOnly: false },
      { ds: 'conduct_standings', ico: 'flag',     col: 'warm',    title: 'Thi đua 25 Chi đoàn',         sub: 'Điểm & Thứ hạng các tuần, HK1, HK2, Cả năm',     adminOnly: false },
      { ds: 'conduct_logs',      ico: 'fileText', col: 'warm',    title: 'Nhật ký Cộng / Trừ Thi đua',  sub: 'Lọc theo Tuần / Học kì / Năm học',               adminOnly: false },
      { ds: 'users_students',    ico: 'users',    col: 'teal',    title: 'Danh sách Học sinh (+ CCCD)', sub: 'Mã vnEdu, SBD, Ngày sinh, CCCD, SĐT Phụ huynh',  adminOnly: false },
      { ds: 'timetable_full',    ico: 'calendar', col: 'indigo',  title: 'Thời khóa biểu Toàn trường',  sub: 'Lịch Sáng/Chiều 25 lớp & 54 Giáo viên',          adminOnly: false },
      { ds: 'users_teachers',    ico: 'user',     col: 'success', title: 'Danh sách 54 Giáo viên',      sub: 'Họ tên, SĐT, Môn, Lớp CN, CCCD (chỉ Admin)',     adminOnly: true },
      { ds: 'pccm_full',         ico: 'key',      col: 'indigo',  title: 'Phân công Chuyên môn (PCCM)', sub: 'Đầy đủ 25 lớp × 13 môn học & GVCN (chỉ Admin)',  adminOnly: true },
      { ds: 'school_full_backup',ico: 'drive',    col: 'teal',    title: 'Gói Chuyển giao Toàn trường (.JSON)', sub: 'Sao lưu cấu hình, PCCM, lịch thi, lịch công tác', adminOnly: true }
    ].filter((c) => isAdmin || !c.adminOnly);

    container.innerHTML = `
      <div class="page-header" style="margin-bottom:10px;">
        <div>
          <h1 class="page-title">Trung tâm Xuất / Nhập Dữ liệu Toàn diện</h1>
          <p class="page-sub">${isAdmin ? 'Admin: Xuất/nhập trọn bộ người dùng (GV/HS), bảng điểm, thi đua theo Tuần/Kì/Năm &amp; sao lưu chuyển giao cho trường đối tác.' : 'Giáo viên: Xuất bảng điểm, thi đua &amp; danh sách học sinh các lớp thầy/cô giảng dạy hoặc chủ nhiệm.'}</p>
        </div>
      </div>

      ${isAdmin ? `
        <div class="v67-sw-tabs" style="grid-template-columns:repeat(2, minmax(0,1fr)); margin-bottom:12px;">
          <button type="button" class="v67-sw-tab ${sub === 'export' ? 'active' : ''}" data-dh-sub="export">${NP.icon('download', 'ico-sm')} Xuất Dữ liệu (Excel / JSON)</button>
          <button type="button" class="v67-sw-tab ${sub === 'import' ? 'active' : ''}" data-dh-sub="import">${NP.icon('upload', 'ico-sm')} Nhập Hàng loạt (GV · HS · Thi đua)</button>
        </div>` : ''}

      <div id="v79-dh-body"></div>`;

    container.querySelectorAll('[data-dh-sub]').forEach((b) => {
      b.onclick = () => { DS.dhSubTab = b.dataset.dhSub; renderDataExchangeHub(container); };
    });

    const body = document.getElementById('v79-dh-body');
    if (sub === 'export') {
      body.innerHTML = `
        <div class="card" style="margin-bottom:12px;">
          <div class="card-body" style="padding:10px 12px;">
            <div class="form-grid-3">
              <div class="form-group" style="margin:0;"><label class="form-label">Giai đoạn (Tuần / Học kì / Năm)</label><select id="v79-dh-per" class="form-control">${buildPeriodSelectorHtml(DS.dhPeriod)}</select></div>
              <div class="form-group" style="margin:0;"><label class="form-label">Lọc theo Lớp (để trống = Tất cả)</label><input id="v79-dh-cls" class="form-control code-mono" value="${NP.esc(DS.dhClass)}" placeholder="VD: 12B1" /></div>
              <div class="form-group" style="margin:0;"><label class="form-label">Lọc theo Môn (để trống = Tất cả)</label><input id="v79-dh-sub" class="form-control" value="${NP.esc(DS.dhSubject)}" placeholder="VD: Vật lí" /></div>
            </div>
          </div>
        </div>

        <div class="v79-exp-grid">
          ${exportCards.map((c) => `
            <button type="button" class="v79-exp-card" data-exp-ds="${c.ds}" data-exp-lbl="${NP.esc(c.title)}">
              <span class="v78-qt-ico ${c.col}">${NP.icon(c.ico, 'ico-sm')}</span>
              <div style="flex:1; min-width:0;">
                <strong>${NP.esc(c.title)}</strong>
                <span>${NP.esc(c.sub)}</span>
              </div>
              <span class="badge badge-teal">${c.ds === 'school_full_backup' ? 'JSON' : 'XLSX'}</span>
            </button>`).join('')}
        </div>`;

      document.getElementById('v79-dh-per').onchange = (e) => { DS.dhPeriod = e.target.value; };
      document.getElementById('v79-dh-cls').oninput = (e) => { DS.dhClass = e.target.value.trim().toUpperCase(); };
      document.getElementById('v79-dh-sub').oninput = (e) => { DS.dhSubject = e.target.value.trim(); };
      body.querySelectorAll('[data-exp-ds]').forEach((b) => {
        b.onclick = () => executeExport(b.dataset.expDs, b.dataset.expLbl);
      });
    } else {
      const kind = DS.dhImportKind || 'teachers';
      let staged = [];
      body.innerHTML = `
        <div class="card">
          <div class="card-header" style="gap:8px; flex-wrap:wrap;">
            <strong>Nhập Hàng loạt từ Excel / CSV (Dùng nhanh cho Trường THPT Chu Văn An A &amp; Trường Đối tác)</strong>
            <button type="button" class="btn btn-soft btn-sm" id="btn-v79-tpl">${NP.icon('download', 'ico-sm')} Tải Excel mẫu (${kind === 'teachers' ? 'Giáo viên' : (kind === 'students' ? 'Học sinh' : 'Thi đua')})</button>
          </div>
          <div class="card-body">
            <div class="v67-sw-tabs" style="grid-template-columns:repeat(3, minmax(0,1fr)); margin-bottom:10px;">
              <button type="button" class="v67-sw-tab ${kind === 'teachers' ? 'active' : ''}" data-imp-k="teachers">1. Nhập Giáo viên</button>
              <button type="button" class="v67-sw-tab ${kind === 'students' ? 'active' : ''}" data-imp-k="students">2. Nhập Học sinh</button>
              <button type="button" class="v67-sw-tab ${kind === 'conduct' ? 'active' : ''}" data-imp-k="conduct">3. Nhập Thi đua lớp</button>
            </div>

            <div class="v65-dz v71-dz-compact" id="v79-imp-dz" tabindex="0" role="button">
              <input id="v79-imp-inp" type="file" accept=".xlsx,.xls,.csv" style="display:none;" />
              <div class="v65-dz-title">${NP.icon('upload', 'ico-sm')} Kéo thả tệp Excel / CSV ${kind === 'teachers' ? 'Danh sách Giáo viên' : (kind === 'students' ? 'Danh sách Học sinh' : 'Bảng Thi đua Chi đoàn')} vào đây</div>
              <div class="v65-dz-sub">Tự nhận diện cột linh hoạt (kể cả CCCD, Ngày sinh, SĐT Phụ huynh) • Không ghi đè làm mất mật khẩu cũ của người đã dùng</div>
              <div class="v65-dz-file" id="v79-imp-pill" style="display:none;"></div>
            </div>
            <div id="v79-imp-pv" style="margin-top:10px;"></div>
          </div>
        </div>`;

      document.getElementById('btn-v79-tpl').onclick = () => downloadImportTemplate(kind);
      body.querySelectorAll('[data-imp-k]').forEach((b) => { b.onclick = () => { DS.dhImportKind = b.dataset.impK; renderDataExchangeHub(container); }; });

      const dz = document.getElementById('v79-imp-dz'), inp = document.getElementById('v79-imp-inp');
      const pill = document.getElementById('v79-imp-pill'), pv = document.getElementById('v79-imp-pv');

      const parseFile = async (f) => {
        if (!f) return;
        if (typeof window.XLSX === 'undefined') return NP.toast('Thư viện Excel đang tải.', 'warn');
        dz.classList.add('has-file'); pill.style.display = 'inline-flex';
        pill.innerHTML = `<span class="badge badge-teal">IMPORT</span><strong>${NP.esc(f.name)}</strong>`;
        try {
          const wb = window.XLSX.read(await f.arrayBuffer(), { type: 'array' });
          const rawRows = window.XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: false, defval: '' });
          staged = [];
          if (kind === 'teachers') {
            let hdr = -1, cN = -1, cP = -1, cU = -1, cS = -1, cH = -1, cPin = -1, cCccd = -1, cDob = -1, cPos = -1;
            for (let r = 0; r < Math.min(8, rawRows.length); r++) {
              const rw = rawRows[r] || [];
              for (let c = 0; c < rw.length; c++) {
                const n = normVi(rw[c]);
                if (/(ho va ten|ho ten)/.test(n)) cN = c;
                else if (/(dien thoai|sdt|phone)/.test(n)) cP = c;
                else if (/(dang nhap|username|email|tai khoan)/.test(n)) cU = c;
                else if (/mon/.test(n)) cS = c;
                else if (/(chu nhiem|lop cn|gvcn)/.test(n)) cH = c;
                else if (/(pin|mat khau)/.test(n)) cPin = c;
                else if (/(cccd|dinh danh|cmnd)/.test(n)) cCccd = c;
                else if (/ngay sinh/.test(n)) cDob = c;
                else if (/chuc vu/.test(n)) cPos = c;
              }
              if (cN >= 0) { hdr = r; break; }
            }
            if (hdr >= 0) {
              for (let r = hdr + 1; r < rawRows.length; r++) {
                const rw = rawRows[r] || [];
                const nm = String(rw[cN] || '').trim();
                if (!nm) continue;
                staged.push({
                  full_name: nm,
                  phone: cP >= 0 ? String(rw[cP] || '').replace(/\D/g, '') : '',
                  username: cU >= 0 ? String(rw[cU] || '').trim() : '',
                  subject_specialty: cS >= 0 ? String(rw[cS] || '').trim() : 'Vật lí',
                  homeroom_class_code: cH >= 0 ? String(rw[cH] || '').trim().toUpperCase() : '',
                  pin: cPin >= 0 ? String(rw[cPin] || '').trim() : '123456',
                  cccd: cCccd >= 0 ? String(rw[cCccd] || '').replace(/\D/g, '') : '',
                  dob: cDob >= 0 ? String(rw[cDob] || '').trim() : '',
                  position_title: cPos >= 0 ? String(rw[cPos] || '').trim() : ''
                });
              }
            }
          } else if (kind === 'students') {
            let hdr = -1, cStt = -1, cCls = -1, cVn = -1, cSbd = -1, cN = -1, cDob = -1, cCccd = -1, cPp = -1;
            for (let r = 0; r < Math.min(8, rawRows.length); r++) {
              const rw = rawRows[r] || [];
              for (let c = 0; c < rw.length; c++) {
                const n = normVi(rw[c]);
                if (/^stt$/.test(n)) cStt = c;
                else if (/^(lop|chi doan)$/.test(n)) cCls = c;
                else if (/(vnedu|ma hs|ma hoc sinh)/.test(n)) cVn = c;
                else if (/(sbd|so bao danh)/.test(n)) cSbd = c;
                else if (/(ho va ten|ho ten)/.test(n)) cN = c;
                else if (/ngay sinh/.test(n)) cDob = c;
                else if (/(cccd|dinh danh|cmnd)/.test(n)) cCccd = c;
                else if (/(phu huynh|sdt ph)/.test(n)) cPp = c;
              }
              if (cN >= 0 && (cVn >= 0 || cCls >= 0)) { hdr = r; break; }
            }
            if (hdr >= 0) {
              for (let r = hdr + 1; r < rawRows.length; r++) {
                const rw = rawRows[r] || [];
                const nm = String(rw[cN] || '').trim();
                const vn = cVn >= 0 ? String(rw[cVn] || '').replace(/\D/g, '') : '';
                if (!nm || vn.length < 6) continue;
                staged.push({
                  order_index: cStt >= 0 ? (parseInt(rw[cStt], 10) || 0) : (staged.length + 1),
                  class_code: cCls >= 0 ? String(rw[cCls] || '').trim().toUpperCase() : '',
                  vnedu_code: vn,
                  exam_sbd: cSbd >= 0 ? String(rw[cSbd] || '').replace(/\D/g, '') : '',
                  full_name: nm,
                  dob: cDob >= 0 ? String(rw[cDob] || '').trim() : '',
                  cccd: cCccd >= 0 ? String(rw[cCccd] || '').replace(/\D/g, '') : '',
                  parent_phone: cPp >= 0 ? String(rw[cPp] || '').replace(/\D/g, '') : ''
                });
              }
            }
          } else {
            // Thi đua Chi đoàn từ Excel (trường đối tác không cần Google Sheets!)
            let hdr = -1, cCls = -1, cGv = -1, cSs = -1, cHk1 = -1, cR1 = -1, cXl1 = -1, wkCols = [];
            for (let r = 0; r < Math.min(8, rawRows.length); r++) {
              const rw = rawRows[r] || [];
              wkCols = [];
              for (let c = 0; c < rw.length; c++) {
                const n = normVi(rw[c]);
                if (/^(lop|chi doan)$/.test(n)) cCls = c;
                else if (/(gvcn|chu nhiem)/.test(n)) cGv = c;
                else if (/si so/.test(n)) cSs = c;
                else if (/^tuan\s*\d+$/.test(n)) wkCols.push({ c, lbl: String(rw[c]).trim() });
                else if (/dtb hk1|diem hk1/.test(n)) cHk1 = c;
                else if (/hang hk1/.test(n)) cR1 = c;
                else if (/xep loai/.test(n)) cXl1 = c;
              }
              if (cCls >= 0) { hdr = r; break; }
            }
            if (hdr >= 0) {
              for (let r = hdr + 1; r < rawRows.length; r++) {
                const rw = rawRows[r] || [];
                const cls = String(rw[cCls] || '').trim().toUpperCase();
                if (!/^1[0-2][A-E]\d{1,2}$/.test(cls)) continue;
                const wj = {}; let lastW = '', lastV = '';
                wkCols.forEach(({ c, lbl }) => { const v = String(rw[c] || '').trim(); if (v) { wj[lbl] = v; lastW = lbl; lastV = v; } });
                staged.push({
                  class_code: cls,
                  homeroom_teacher: cGv >= 0 ? String(rw[cGv] || '').trim() : '',
                  student_count: cSs >= 0 ? (parseInt(rw[cSs], 10) || 0) : 0,
                  current_week: lastW, current_score: lastV || (cHk1 >= 0 ? rw[cHk1] : 200),
                  hk1_avg: cHk1 >= 0 ? rw[cHk1] : null, hk1_rank: cR1 >= 0 ? String(rw[cR1] || '') : '',
                  hk1_rating: cXl1 >= 0 ? String(rw[cXl1] || '') : '', weekly_json: wj
                });
              }
            }
          }

          if (!staged.length) { pv.innerHTML = `<div class="info-banner warm">Không tìm thấy dòng hợp lệ. Hãy bấm <strong>Tải Excel mẫu</strong> ở góc trên để xem tên cột chuẩn.</div>`; return; }
          pv.innerHTML = `
            <div class="info-banner success" style="margin-bottom:8px; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px;">
              <div>✓ Đã đọc <strong>${staged.length} bản ghi</strong> sẵn sàng nhập vào hệ thống!</div>
              <button type="button" class="btn btn-primary btn-sm" id="btn-v79-imp-go">${NP.icon('check', 'ico-sm')} Nhập dữ liệu ngay</button>
            </div>
            <div class="table-wrap" style="max-height:175px; overflow-y:auto; border:1px solid var(--border); border-radius:10px;">
              <table class="data-table"><thead><tr><th>#</th><th>Thông tin chính</th><th>Chi tiết</th></tr></thead><tbody>
                ${staged.slice(0, 40).map((r, i) => `<tr><td>${i + 1}</td><td><strong>${NP.esc(r.full_name || r.class_code)}</strong></td><td style="font-size:12px;">${NP.esc(r.subject_specialty || r.vnedu_code || r.homeroom_teacher || '')}${r.cccd ? ` · CCCD: ${NP.esc(r.cccd)}` : ''}</td></tr>`).join('')}
              </tbody></table>
            </div>`;
          document.getElementById('btn-v79-imp-go').onclick = async () => {
            const btn = document.getElementById('btn-v79-imp-go');
            btn.disabled = true; btn.innerHTML = `<span class="spinner-sm"></span> Đang nhập...`;
            try {
              const res = (kind === 'conduct')
                ? await NP.rpc('rpc_admin_sync_conduct_data', { p_token: NP.state.session.token, p_standings: staged, p_logs: [], p_appeals_status: [], p_mode: 'merge' }, 24000)
                : await NP.rpc('rpc_admin_import_users_batch', { p_token: NP.state.session.token, p_entity: kind, p_rows: staged }, 26000);
              NP.toast(res.message || 'Nhập dữ liệu thành công!', 'success');
              renderDataExchangeHub(container);
            } catch (err) { NP.toast(err.message, 'error'); btn.disabled = false; btn.textContent = 'Nhập dữ liệu ngay'; }
          };
        } catch (err) { pv.innerHTML = `<div class="info-banner danger">${NP.esc(err.message)}</div>`; }
      };

      dz.onclick = () => inp.click();
      inp.onchange = (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) parseFile(f); };
      ['dragenter', 'dragover'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.add('is-dragover'); }));
      ['dragleave', 'drop'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.remove('is-dragover'); }));
      dz.addEventListener('drop', (e) => parseFile(e.dataTransfer?.files?.[0]));
    }
  }

  // ===================================================================
  // 4. TRUNG TÂM THƯƠNG MẠI ĐA TRƯỜNG WHITE-LABEL, LICENSE KEY & DEMO (ADMIN)
  // ===================================================================
  async function renderPartnerSaasConsole(container) {
    if (!container) return;
    container.innerHTML = `<div class="card"><div class="empty-state"><div class="spinner-ring" style="margin:0 auto 10px;"></div><p style="font-size:13px; color:var(--text-sub);">Đang tải Trung tâm Đa trường White-Label &amp; Bản quyền SaaS...</p></div></div>`;
    let tenants = [];
    try {
      const r = await NP.rpc('rpc_admin_list_tenants', { p_token: NP.state.session.token }, 12000);
      tenants = r.tenants || [];
    } catch (err) {
      const ce = NP.classifyError ? NP.classifyError(err, 'Chưa kích hoạt SQL V7.9 Thương mại Đa trường') : { title: 'Lỗi tải Đối tác SaaS', detail: err.message };
      container.innerHTML = `<div class="card"><div class="empty-state" style="padding:26px;"><h3>${NP.esc(ce.title)}</h3><p style="margin:6px auto 12px; max-width:460px;">${NP.esc(ce.detail)}</p><button type="button" class="btn btn-soft btn-sm" id="btn-saas-rt">Thử lại</button></div></div>`;
      const b = document.getElementById('btn-saas-rt'); if (b) b.onclick = () => renderPartnerSaasConsole(container);
      return;
    }

    const sub = DS.saasTab || 'tenants';
    const ed = DS.saasEditTenant;
    const baseUrl = window.location.origin + window.location.pathname;
    const hasDemo = tenants.some((t) => t.school_code === 'DEMO_PRO');

    container.innerHTML = `
      <div class="page-header" style="margin-bottom:10px;">
        <div>
          <h1 class="page-title">Thương mại Đa trường White-Label &amp; Cấp Bản quyền</h1>
          <p class="page-sub">Hệ sinh thái sẵn sàng chia sẻ &amp; kinh doanh toàn quốc · Tác giả: <strong>Đặng Ngọc Phú</strong> · ĐT/Zalo: <strong>0979.545.416</strong>.</p>
        </div>
        <button type="button" class="btn btn-primary btn-sm" id="btn-saas-new">${NP.icon('plus', 'ico-sm')} ${DS.saasShowForm ? 'Đóng khung' : 'Cấp phép Trường mới'}</button>
      </div>

      <div class="v67-sw-tabs" style="grid-template-columns:repeat(3, minmax(0,1fr)); margin-bottom:12px;">
        <button type="button" class="v67-sw-tab ${sub === 'tenants' ? 'active' : ''}" data-saas-t="tenants">Trường Đối tác (${tenants.length})</button>
        <button type="button" class="v67-sw-tab ${sub === 'wizard' ? 'active' : ''}" data-saas-t="wizard">Khởi tạo 15 phút</button>
        <button type="button" class="v67-sw-tab ${sub === 'demo_license' ? 'active' : ''}" data-saas-t="demo_license">Demo &amp; Bản quyền</button>
      </div>

      ${DS.saasShowForm ? `
        <div class="card v76-inline-form-card" style="margin-bottom:12px;">
          <div class="card-header"><strong>${ed ? `Cập nhật Đối tác (${ed.school_code})` : 'Khởi tạo Trường Đối tác White-Label &amp; Cấp License Key mới'}</strong></div>
          <div class="card-body">
            <div class="form-grid-3">
              <div class="form-group"><label class="form-label">Mã trường (không dấu) *</label><input id="st-code" class="form-control code-mono" value="${NP.esc(ed?.school_code || '')}" ${ed ? 'readonly' : ''} placeholder="VD: THPT_LQD" /></div>
              <div class="form-group" style="grid-column:span 2;"><label class="form-label">Tên trường / Đơn vị đối tác *</label><input id="st-name" class="form-control" value="${NP.esc(ed?.school_name || '')}" placeholder="VD: Trường THPT Lê Quý Đôn" /></div>
            </div>
            <div class="form-grid-3">
              <div class="form-group"><label class="form-label">Địa chỉ hành chính</label><input id="st-addr" class="form-control" value="${NP.esc(ed?.school_address || '')}" placeholder="VD: P. Tân Bình, TP. Đồng Xoài" /></div>
              <div class="form-group"><label class="form-label">Tên thương hiệu Header (White-Label)</label><input id="st-brand" class="form-control" value="${NP.esc(ed?.brand_title || 'NGỌC PHÚ PHYSICS')}" /></div>
              <div class="form-group"><label class="form-label">Gói bản quyền thương mại</label>
                <select id="st-tier" class="form-control">
                  <option value="school_enterprise" ${(ed?.plan_tier || 'school_enterprise') === 'school_enterprise' ? 'selected' : ''}>School Enterprise (Full Toàn trường)</option>
                  <option value="teacher_pro" ${ed?.plan_tier === 'teacher_pro' ? 'selected' : ''}>Teacher Pro (Cá nhân Giáo viên)</option>
                  <option value="youth_union" ${ed?.plan_tier === 'youth_union' ? 'selected' : ''}>Youth Union (Đoàn trường / Thi đua)</option>
                </select>
              </div>
            </div>
            <div class="form-grid-3">
              <div class="form-group"><label class="form-label">Hạn sử dụng bản quyền</label><input id="st-exp" class="form-control" type="date" value="${NP.esc(String(ed?.expires_at || new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10)).slice(0, 10))}" /></div>
              <div class="form-group"><label class="form-label">Giới hạn HS tối đa</label><input id="st-maxs" class="form-control" type="number" value="${ed?.max_students || 2000}" /></div>
              <div class="form-group"><label class="form-label">Người liên hệ &amp; SĐT</label><input id="st-cph" class="form-control" value="${NP.esc(ed?.contact_phone || '')}" placeholder="09xxxxxxxx" /></div>
            </div>
            <div class="form-group"><label class="form-label">Mã License Key (để trống hệ thống tự sinh mã bảo mật)</label><input id="st-key" class="form-control code-mono" value="${NP.esc(ed?.license_key || '')}" placeholder="Tự động sinh dạng NP-THPT_LQD-2027-XXXXX" /></div>
            <button type="button" class="btn btn-primary btn-sm" id="btn-st-save">${NP.icon('save', 'ico-sm')} Lưu &amp; Cấp phát Bản quyền ngay</button>
          </div>
        </div>` : ''}

      <div id="v79-saas-body"></div>`;

    document.getElementById('btn-saas-new').onclick = () => { DS.saasEditTenant = null; DS.saasShowForm = !DS.saasShowForm; renderPartnerSaasConsole(container); };
    container.querySelectorAll('[data-saas-t]').forEach((b) => { b.onclick = () => { DS.saasTab = b.dataset.saasT; renderPartnerSaasConsole(container); }; });

    const bSaveT = document.getElementById('btn-st-save');
    if (bSaveT) bSaveT.onclick = async () => {
      try {
        const r = await NP.rpc('rpc_admin_save_tenant', {
          p_token: NP.state.session.token,
          p_payload: {
            school_code: document.getElementById('st-code').value.trim().toUpperCase(),
            school_name: document.getElementById('st-name').value.trim(),
            school_address: document.getElementById('st-addr').value.trim(),
            brand_title: document.getElementById('st-brand').value.trim(),
            plan_tier: document.getElementById('st-tier').value,
            expires_at: document.getElementById('st-exp').value,
            max_students: Number(document.getElementById('st-maxs').value) || 2000,
            contact_phone: document.getElementById('st-cph').value.trim(),
            license_key: document.getElementById('st-key').value.trim()
          }
        });
        DS.saasShowForm = false; DS.saasEditTenant = null;
        NP.toast(r.message || 'Đã cấp phép thành công!', 'success');
        renderPartnerSaasConsole(container);
      } catch (err) { NP.toast(err.message, 'error'); }
    };

    const sBody = document.getElementById('v79-saas-body');
    if (sub === 'tenants') {
      sBody.innerHTML = `
        <div style="display:flex; flex-direction:column; gap:10px;">
          ${tenants.map((t) => {
            const pm = PLAN_META[t.plan_tier] || PLAN_META.school_enterprise;
            const shareUrl = `${baseUrl}?school=${encodeURIComponent(t.school_code)}`;
            return `<div class="card">
              <div class="card-body" style="padding:12px 14px;">
                <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; flex-wrap:wrap; margin-bottom:6px;">
                  <div>
                    <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                      <strong style="font-size:15px;">${NP.esc(t.school_name)}</strong>
                      <span class="badge badge-gray code-mono">${NP.esc(t.school_code)}</span>
                      <span class="badge ${pm.badge}">${NP.esc(pm.name)}</span>
                      ${t.is_demo ? '<span class="badge badge-warm">DEMO</span>' : ''}
                    </div>
                    <div style="font-size:12px; color:var(--text-sub); margin-top:3px;">
                      Thương hiệu: <strong>${NP.esc(t.brand_title)}</strong>${t.school_address ? ` · ${NP.esc(t.school_address)}` : ''} · Hạn mức: <strong>${t.max_students} HS / ${t.max_teachers} GV</strong>
                    </div>
                  </div>
                  <span class="badge ${t.is_expired ? 'badge-danger' : 'badge-success'}">${t.is_expired ? 'Hết hạn / Khóa' : `Hiệu lực đến ${fmtDateVn(t.expires_at)}`}</span>
                </div>
                <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap; margin-top:8px; padding-top:8px; border-top:1px dashed var(--border);">
                  <span class="badge badge-teal code-mono" style="font-size:11.5px;">${NP.icon('key', 'ico-xs')} ${NP.esc(t.license_key)}</span>
                  <button type="button" class="btn btn-soft btn-sm" data-copy-txt="${NP.esc(t.license_key)}" style="font-size:11.2px; padding:3px 8px;">${NP.icon('copy', 'ico-sm')} Chép Key</button>
                  <button type="button" class="btn btn-outline btn-sm" data-copy-txt="${NP.esc(shareUrl)}" style="font-size:11.2px; padding:3px 8px;">${NP.icon('share', 'ico-sm')} Chép Link White-Label</button>
                  <button type="button" class="btn btn-outline btn-sm" data-ed-tenant="${NP.esc(t.school_code)}" style="font-size:11.2px; padding:3px 8px; margin-left:auto;">${NP.icon('edit', 'ico-sm')} Chỉnh sửa</button>
                </div>
              </div>
            </div>`;
          }).join('')}
        </div>`;

      sBody.querySelectorAll('[data-copy-txt]').forEach((b) => {
        b.onclick = async () => { try { await navigator.clipboard.writeText(b.dataset.copyTxt); NP.toast('Đã sao chép vào bộ nhớ tạm!', 'success'); } catch (e) {} };
      });
      sBody.querySelectorAll('[data-ed-tenant]').forEach((b) => {
        b.onclick = () => { DS.saasEditTenant = tenants.find((x) => x.school_code === b.dataset.edTenant) || null; DS.saasShowForm = true; renderPartnerSaasConsole(container); };
      });
    } else if (sub === 'wizard') {
      const steps = [
        { n: 1, t: 'Cấu hình Tên trường, Địa chỉ & Gói bản quyền White-Label', d: 'Bấm "+ Cấp phép Trường mới" ở góc trên để tạo mã trường, gắn logo đối tác & cấp License Key.', act: () => { DS.saasShowForm = true; DS.saasTab = 'tenants'; renderPartnerSaasConsole(container); }, btn: 'Mở cấu hình trường' },
        { n: 2, t: 'Nhập hàng loạt Danh sách Giáo viên & Học sinh (Excel/CSV)', d: 'Tải file mẫu chuẩn vnEdu và kéo thả nhập tức thì 100% giáo viên & học sinh (kèm SBD, CCCD, Ngày sinh).', act: () => { DS.dhSubTab = 'import'; NP.state.teacherTab = 'data_hub'; NP.renderTeacherShell?.(); }, btn: 'Mở Nhập GV / HS' },
        { n: 3, t: 'Nạp Thời khóa biểu & tự động sinh Bảng Phân công CM (PCCM)', d: 'Kéo thả file Excel TKB (.xls/.xlsx có sheet TKBGiaovien) → bấm 1 chạm "Tạo PCCM từ TKB" là khớp đủ họ tên 100% GV.', act: () => { if (NP.Ecosystem?.state) NP.Ecosystem.state.adminSubTab = 'timetable'; NP.state.teacherTab = 'admin'; NP.renderTeacherShell?.(); }, btn: 'Mở Nạp TKB' },
        { n: 4, t: 'Nạp Bảng điểm Tổng hợp vnEdu (Sổ chi tiết & Sổ tổng kết 12 môn)', d: 'Kéo thả thẳng file .xls/.xlsx từ vnEdu để bật 3 đồ thị Thông tư 22 & làm giàu hồ sơ CCCD cho toàn trường.', act: () => { NP.state.teacherTab = 'vnedu_grades'; NP.renderTeacherShell?.(); }, btn: 'Mở Điểm vnEdu' },
        { n: 5, t: 'Nạp Lịch Kiểm tra, Lịch Công tác & Thi đua Chi đoàn', d: 'Phát hành lịch thi 3 khối, sơ đồ phòng thi, lịch công tác (.ics) và nối Thi đua Đoàn (hoặc nhập thẳng từ Excel).', act: () => { if (NP.Ecosystem?.state) NP.Ecosystem.state.adminSubTab = 'examops'; NP.state.teacherTab = 'admin'; NP.renderTeacherShell?.(); }, btn: 'Mở Khảo thí' }
      ];
      sBody.innerHTML = `
        <div class="card">
          <div class="card-header"><strong>Quy trình Bàn giao &amp; Khởi tạo Trường Đối tác trong 15 phút (Không cần viết code)</strong></div>
          <div class="card-body" style="padding:12px; display:flex; flex-direction:column; gap:9px;">
            ${steps.map((s, idx) => `
              <div class="v78-room-row">
                <div style="display:flex; align-items:flex-start; gap:10px; flex:1; min-width:210px;">
                  <span class="badge badge-teal" style="font-size:13px; font-weight:900; min-width:28px; justify-content:center;">${s.n}</span>
                  <div>
                    <strong style="font-size:13.5px;">${NP.esc(s.t)}</strong>
                    <div style="font-size:12px; color:var(--text-sub); margin-top:2px;">${NP.esc(s.d)}</div>
                  </div>
                </div>
                <button type="button" class="btn btn-soft btn-sm" data-wiz-step="${idx}">${NP.esc(s.btn)} ›</button>
              </div>`).join('')}
          </div>
        </div>`;
      sBody.querySelectorAll('[data-wiz-step]').forEach((b) => { b.onclick = steps[Number(b.dataset.wizStep)].act; });
    } else {
      sBody.innerHTML = `
        <div class="card" style="margin-bottom:12px;">
          <div class="card-header"><strong>Chế độ Demo Trình diễn Khách hàng (Cô lập 100% với dữ liệu thật)</strong></div>
          <div class="card-body">
            <p style="font-size:13px; color:var(--text-sub); margin:0 0 10px;">Khởi tạo nhanh 1 trường mẫu (<code>DEMO_PRO</code>) có sẵn thương hiệu riêng, dữ liệu thi đua 4 tuần và License dùng thử 30 ngày để thầy gửi link trình diễn với Ban Giám hiệu &amp; đồng nghiệp trường bạn mà không lộ bất kỳ dữ liệu nào của THPT Chu Văn An A.</p>
            <div style="display:flex; gap:8px; flex-wrap:wrap;">
              <button type="button" class="btn btn-primary btn-sm" id="btn-demo-seed">${NP.icon('play', 'ico-sm')} ${hasDemo ? 'Làm mới Môi trường Demo' : 'Khởi tạo Không gian Demo ngay'}</button>
              ${hasDemo ? `<button type="button" class="btn btn-outline btn-sm" id="btn-demo-copy">${NP.icon('share', 'ico-sm')} Chép Link Demo (?school=DEMO_PRO)</button>` : ''}
              ${hasDemo ? `<button type="button" class="btn btn-outline btn-sm" id="btn-demo-clear" style="color:#DC2626;">${NP.icon('trash', 'ico-sm')} Dọn sạch Demo</button>` : ''}
            </div>
          </div>
        </div>

        <div class="card" style="margin-bottom:12px;">
          <div class="card-header"><strong>Kiểm tra &amp; Kích hoạt Mã Bản quyền (License Key)</strong></div>
          <div class="card-body">
            <div style="display:flex; gap:8px; flex-wrap:wrap;">
              <input id="v79-lic-inp" class="form-control code-mono" style="flex:1; min-width:220px;" placeholder="Nhập mã bản quyền (VD: NP-CVAA-2026-OWNER)" />
              <button type="button" class="btn btn-primary btn-sm" id="btn-lic-check">${NP.icon('key', 'ico-sm')} Xác thực License Key</button>
            </div>
          </div>
        </div>

        <div class="v79-exp-grid">
          ${Object.entries(PLAN_META).map(([k, m]) => `
            <div class="card"><div class="card-body" style="padding:12px;">
              <span class="badge ${m.badge}" style="margin-bottom:6px;">${NP.esc(m.name)}</span>
              <div style="font-size:12.2px; color:var(--text-sub); line-height:1.45;">${NP.esc(m.desc)}</div>
            </div></div>`).join('')}
        </div>`;

      document.getElementById('btn-demo-seed').onclick = async () => {
        try {
          const r = await NP.rpc('rpc_admin_seed_demo_sandbox', { p_token: NP.state.session.token, p_action: 'seed' });
          NP.toast(r.message || 'Đã khởi tạo Demo!', 'success');
          renderPartnerSaasConsole(container);
        } catch (err) { NP.toast(err.message, 'error'); }
      };
      const bDemoCp = document.getElementById('btn-demo-copy');
      if (bDemoCp) bDemoCp.onclick = async () => {
        try { await navigator.clipboard.writeText(`${baseUrl}?school=DEMO_PRO`); NP.toast('Đã sao chép Link Demo trình diễn!', 'success'); } catch (e) {}
      };
      const bDemoClr = document.getElementById('btn-demo-clear');
      if (bDemoClr) bDemoClr.onclick = async () => {
        if (!confirm('Xóa toàn bộ dữ liệu mẫu DEMO_PRO?')) return;
        try {
          const r = await NP.rpc('rpc_admin_seed_demo_sandbox', { p_token: NP.state.session.token, p_action: 'clear' });
          NP.toast(r.message || 'Đã dọn sạch Demo.', 'success');
          renderPartnerSaasConsole(container);
        } catch (err) { NP.toast(err.message, 'error'); }
      };
      document.getElementById('btn-lic-check').onclick = async () => {
        const key = document.getElementById('v79-lic-inp').value.trim();
        if (!key) return NP.toast('Nhập mã License Key để kiểm tra.', 'warn');
        try {
          const r = await NP.rpc('rpc_admin_activate_license_key', { p_token: NP.state.session.token, p_license_key: key });
          NP.toast(r.message || 'License Key hợp lệ!', 'success');
        } catch (err) { NP.toast(err.message, 'error'); }
      };
    }
  }

  // Tự nạp branding nếu URL có tham số ?school=CODE
  setTimeout(() => { if (getUrlSchoolCode()) loadAndApplyBranding(true); }, 350);

  NP.DataSaas = {
    version: 'V7.9',
    state: DS,
    loadAndApplyBranding,
    renderDataExchangeHub,
    renderPartnerSaasConsole,
    executeExport,
    clearCache: () => { DS.branding = null; }
  };
})();
