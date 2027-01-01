-- =====================================================================
-- NGỌC PHÚ PHYSICS V6.8 PRO — HỆ SINH THÁI QUẢN TRỊ, PHÂN CÔNG CHUYÊN MÔN,
-- MÃ MÔN CHUẨN BỘ GD&ĐT & HỘP THƯ PHẢN HỒI ĐIỂM HỌC SINH <-> GVBM
-- Trường THPT Chu Văn An A • An toàn chạy lại nhiều lần (Idempotent 100%)
--
-- Cách chạy: Mở Supabase -> SQL Editor -> New query -> Dán toàn bộ -> Run.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. CẤU HÌNH HỆ THỐNG & CÔNG TẮC TÍNH NĂNG (ADMIN CONTROL CENTER)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.school_system_settings (
  school_code TEXT PRIMARY KEY DEFAULT 'CVAA_DN',
  school_name TEXT DEFAULT 'Trường THPT Chu Văn An A',
  school_year TEXT DEFAULT '2026 - 2027',
  semester TEXT DEFAULT 'HKI',
  announcement_active BOOLEAN DEFAULT FALSE,
  announcement_text TEXT DEFAULT '',
  countdown_title TEXT DEFAULT '',
  countdown_date DATE NULL,
  feature_flags JSONB DEFAULT '{"score_feedback": true, "target_calc": true, "subject_grid": true, "auto_sync_pccm": true, "show_countdown": true}'::jsonb,
  updated_by UUID NULL,
  updated_at TIMESTAMPTZ DEFAULT now()
);

INSERT INTO public.school_system_settings (school_code, school_name, school_year, semester)
VALUES ('CVAA_DN', 'Trường THPT Chu Văn An A', '2026 - 2027', 'HKI')
ON CONFLICT (school_code) DO NOTHING;

-- ---------------------------------------------------------------------
-- 2. DANH MỤC MÃ MÔN 2 CHỮ SỐ CHUẨN BỘ GD&ĐT (0101, 0201, 0501...)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.school_subject_catalog (
  school_code TEXT NOT NULL DEFAULT 'CVAA_DN',
  subject_name TEXT NOT NULL,
  code_prefix VARCHAR(4) NOT NULL,
  short_code VARCHAR(8) DEFAULT '',
  color_hex VARCHAR(16) DEFAULT '#07A4B5',
  sort_order INT DEFAULT 50,
  updated_at TIMESTAMPTZ DEFAULT now(),
  PRIMARY KEY (school_code, subject_name)
);

INSERT INTO public.school_subject_catalog (school_code, subject_name, code_prefix, short_code, color_hex, sort_order)
VALUES
  ('CVAA_DN', 'Toán học',                '01', 'TO', '#2563EB', 1),
  ('CVAA_DN', 'Vật lí',                  '02', 'VL', '#07A4B5', 2),
  ('CVAA_DN', 'Hóa học',                 '03', 'HH', '#7C3AED', 3),
  ('CVAA_DN', 'Sinh học',                '04', 'SH', '#059669', 4),
  ('CVAA_DN', 'GDKT & PL',               '05', 'KT', '#EA580C', 5),
  ('CVAA_DN', 'Lịch sử',                 '06', 'LS', '#D97706', 6),
  ('CVAA_DN', 'Địa lí',                  '07', 'ĐL', '#0891B2', 7),
  ('CVAA_DN', 'Công nghệ (Công nghiệp)', '08', 'CN', '#0D9488', 8),
  ('CVAA_DN', 'Công nghệ (Nông nghiệp)', '09', 'NN', '#16A34A', 9),
  ('CVAA_DN', 'Tin học',                 '10', 'TH', '#1E293B', 10),
  ('CVAA_DN', 'Tiếng Anh',               '11', 'TA', '#4F46E5', 11),
  ('CVAA_DN', 'Ngữ văn',                 '12', 'NV', '#E11D48', 12),
  ('CVAA_DN', 'Giáo dục QP & AN',        '13', 'QP', '#15803D', 13),
  ('CVAA_DN', 'Tiếng Pháp',              '14', 'TP', '#0284C7', 14),
  ('CVAA_DN', 'Tiếng Nhật',              '15', 'TN', '#DC2626', 15),
  ('CVAA_DN', 'Tiếng Trung',             '16', 'TT', '#B91C1C', 16),
  ('CVAA_DN', 'Tiếng Hàn',               '17', 'KR', '#7E22CE', 17)
ON CONFLICT (school_code, subject_name) DO NOTHING;

-- ---------------------------------------------------------------------
-- 3. BẢNG PHÂN CÔNG CHUYÊN MÔN (PCCM: GVBM <-> MÔN <-> LỚP <-> GVCN)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.school_teaching_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_code TEXT NOT NULL DEFAULT 'CVAA_DN',
  school_year TEXT NOT NULL DEFAULT '2026 - 2027',
  semester TEXT NOT NULL DEFAULT 'HKI',
  class_code TEXT NOT NULL,
  subject_name TEXT NOT NULL,
  teacher_name_raw TEXT NOT NULL,
  teacher_name_norm TEXT NOT NULL,
  teacher_phone TEXT DEFAULT '',
  teacher_id UUID NULL REFERENCES public.teachers(id) ON DELETE SET NULL,
  is_homeroom BOOLEAN DEFAULT FALSE,
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (school_code, school_year, semester, class_code, subject_name)
);

CREATE INDEX IF NOT EXISTS idx_pccm_school_cls ON public.school_teaching_assignments (school_code, class_code);
CREATE INDEX IF NOT EXISTS idx_pccm_teacher_id ON public.school_teaching_assignments (teacher_id);
CREATE INDEX IF NOT EXISTS idx_pccm_teacher_norm ON public.school_teaching_assignments (school_code, teacher_name_norm);

-- ---------------------------------------------------------------------
-- 4. HỘP THƯ PHẢN HỒI / THẮC MẮC ĐIỂM SỐ (HỌC SINH -> ĐÚNG GVBM)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.student_score_feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_code TEXT NOT NULL DEFAULT 'CVAA_DN',
  student_id UUID NULL,
  student_vnedu TEXT NOT NULL,
  student_name TEXT NOT NULL,
  class_code TEXT NOT NULL,
  subject_name TEXT NOT NULL,
  teacher_id UUID NULL REFERENCES public.teachers(id) ON DELETE SET NULL,
  teacher_name TEXT DEFAULT '',
  assessment_kind TEXT DEFAULT 'omr', -- 'omr' | 'online' | 'general'
  assessment_id TEXT DEFAULT '',
  assessment_title TEXT NOT NULL,
  exam_code TEXT DEFAULT '',
  score_display TEXT DEFAULT '',
  student_message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'reviewed_keep', 'reviewed_adjusted')),
  teacher_reply TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT now(),
  replied_at TIMESTAMPTZ NULL
);

CREATE INDEX IF NOT EXISTS idx_ssf_teacher ON public.student_score_feedback (teacher_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ssf_student ON public.student_score_feedback (student_vnedu, created_at DESC);

-- Bật RLS an toàn (mọi truy cập đi qua RPC SECURITY DEFINER)
ALTER TABLE public.school_system_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.school_subject_catalog ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.school_teaching_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_score_feedback ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------
-- 5. HÀM CHUẨN HÓA TÊN TIẾNG VIỆT KHÔNG DẤU (KHỚP GV TRONG PCCM)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._v68_norm_vi(p_txt TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT regexp_replace(
    lower(
      translate(
        COALESCE(p_txt, ''),
        'áàảãạăắằẳẵặâấầẩẫậđéèẻẽẹêếềểễệíìỉĩịóòỏõọôốồổỗộơớờởỡợúùủũụưứừửữựýỳỷỹỵÁÀẢÃẠĂẮẰẲẴẶÂẤẦẨẪẬĐÉÈẺẼẸÊẾỀỂỄỆÍÌỈĨỊÓÒỎÕỌÔỐỒỔỖỘƠỚỜỞỠỢÚÙỦŨỤƯỨỪỬỮỰÝỲỶỸỴ',
        'aaaaaaaaaaaaaaaaadeeeeeeeeeeeiiiiiooooooooooooooooouuuuuuuuuuuyyyyyAAAAAAAAAAAAAAAAADEEEEEEEEEEEIIIIIOOOOOOOOOOOOOOOOOUUUUUUUUUUUYYYYY'
      )
    ),
    '[^a-z0-9]+', ' ', 'g'
  );
$$;

-- ---------------------------------------------------------------------
-- 6. RPC KHỞI TẠO DỮ LIỆU HỆ SINH THÁI (CHO CẢ GIÁO VIÊN & HỌC SINH)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rpc_ecosystem_get_bootstrap(p_token UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_sess app_sessions;
  v_is_teacher BOOLEAN := FALSE;
  v_school TEXT := 'CVAA_DN';
  v_settings JSONB;
  v_catalog JSONB;
  v_year TEXT := '2026 - 2027';
  v_sem TEXT := 'HKI';
  v_my_assign JSONB := '[]'::jsonb;
  v_cls_assign JSONB := '[]'::jsonb;
  v_stu_fb JSONB := '[]'::jsonb;
  v_pend_fb INT := 0;
  v_stu RECORD;
  v_stu_vnedu TEXT := '';
  v_stu_cls TEXT := '';
BEGIN
  BEGIN
    v_sess := _verify_session(p_token, 'teacher');
    v_is_teacher := TRUE;
  EXCEPTION WHEN OTHERS THEN
    v_sess := _verify_session(p_token, 'student');
    v_is_teacher := FALSE;
  END;

  SELECT to_jsonb(s), s.school_year, s.semester
  INTO v_settings, v_year, v_sem
  FROM public.school_system_settings s
  WHERE s.school_code = v_school
  LIMIT 1;

  IF v_settings IS NULL THEN
    v_settings := jsonb_build_object(
      'school_code', v_school, 'school_name', 'Trường THPT Chu Văn An A',
      'school_year', v_year, 'semester', v_sem,
      'announcement_active', false, 'announcement_text', '',
      'countdown_title', '', 'countdown_date', null,
      'feature_flags', '{"score_feedback":true,"target_calc":true,"subject_grid":true,"auto_sync_pccm":true,"show_countdown":true}'::jsonb
    );
  END IF;

  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'subject_name', c.subject_name,
      'code_prefix', c.code_prefix,
      'short_code', c.short_code,
      'color_hex', c.color_hex,
      'sort_order', c.sort_order
    ) ORDER BY c.sort_order, c.subject_name
  ), '[]'::jsonb)
  INTO v_catalog
  FROM public.school_subject_catalog c
  WHERE c.school_code = v_school;

  IF v_is_teacher THEN
    SELECT COALESCE(jsonb_agg(
      jsonb_build_object(
        'id', a.id,
        'class_code', a.class_code,
        'subject_name', a.subject_name,
        'teacher_name_raw', a.teacher_name_raw,
        'is_homeroom', a.is_homeroom
      ) ORDER BY a.subject_name, a.class_code
    ), '[]'::jsonb)
    INTO v_my_assign
    FROM public.school_teaching_assignments a
    WHERE a.school_code = v_school
      AND a.school_year = v_year
      AND a.semester = v_sem
      AND a.teacher_id = v_sess.teacher_id;

    SELECT count(*)::INT INTO v_pend_fb
    FROM public.student_score_feedback f
    WHERE f.status = 'pending'
      AND (
        f.teacher_id = v_sess.teacher_id
        OR EXISTS (
          SELECT 1 FROM public.school_teaching_assignments a
          WHERE a.teacher_id = v_sess.teacher_id
            AND upper(a.class_code) = upper(f.class_code)
            AND public._v68_norm_vi(a.subject_name) = public._v68_norm_vi(f.subject_name)
        )
      );

    RETURN jsonb_build_object(
      'ok', true,
      'role', 'teacher',
      'settings', v_settings,
      'subject_catalog', v_catalog,
      'my_assignments', v_my_assign,
      'pending_feedback_count', v_pend_fb
    );
  ELSE
    SELECT s.vnedu_code, c.code AS class_code
    INTO v_stu
    FROM public.students s
    LEFT JOIN public.classes c ON c.id = s.class_id
    WHERE s.id = v_sess.student_id
    LIMIT 1;

    v_stu_vnedu := COALESCE(v_stu.vnedu_code, '');
    v_stu_cls := upper(trim(COALESCE(v_stu.class_code, '')));

    IF v_stu_cls <> '' THEN
      SELECT COALESCE(jsonb_agg(
        jsonb_build_object(
          'subject_name', a.subject_name,
          'teacher_name', COALESCE(NULLIF(trim(t.full_name), ''), a.teacher_name_raw),
          'teacher_id', a.teacher_id,
          'is_homeroom', a.is_homeroom
        ) ORDER BY a.subject_name
      ), '[]'::jsonb)
      INTO v_cls_assign
      FROM public.school_teaching_assignments a
      LEFT JOIN public.teachers t ON t.id = a.teacher_id
      WHERE a.school_code = v_school
        AND a.school_year = v_year
        AND a.semester = v_sem
        AND upper(trim(a.class_code)) = v_stu_cls;
    END IF;

    SELECT COALESCE(jsonb_agg(
      jsonb_build_object(
        'id', f.id,
        'subject_name', f.subject_name,
        'teacher_name', f.teacher_name,
        'assessment_kind', f.assessment_kind,
        'assessment_id', f.assessment_id,
        'assessment_title', f.assessment_title,
        'exam_code', f.exam_code,
        'score_display', f.score_display,
        'student_message', f.student_message,
        'status', f.status,
        'teacher_reply', f.teacher_reply,
        'created_at', f.created_at,
        'replied_at', f.replied_at
      ) ORDER BY f.created_at DESC
    ), '[]'::jsonb)
    INTO v_stu_fb
    FROM public.student_score_feedback f
    WHERE f.student_vnedu = v_stu_vnedu;

    RETURN jsonb_build_object(
      'ok', true,
      'role', 'student',
      'settings', v_settings,
      'subject_catalog', v_catalog,
      'class_assignments', v_cls_assign,
      'my_feedbacks', v_stu_fb
    );
  END IF;
END;
$$;

-- ---------------------------------------------------------------------
-- 7. RPC ADMIN: LƯU CẤU HÌNH HỆ THỐNG & BẢNG MÃ MÔN 2 CHỮ SỐ
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rpc_admin_save_system_settings(p_token UUID, p_payload JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_sess app_sessions;
  v_role TEXT;
BEGIN
  v_sess := _verify_session(p_token, 'teacher');
  SELECT COALESCE(to_jsonb(t)->>'role', 'teacher') INTO v_role FROM public.teachers t WHERE t.id = v_sess.teacher_id;
  IF v_role <> 'super_admin' THEN RAISE EXCEPTION 'Chỉ Quản trị viên (Admin) mới có quyền thay đổi cấu hình hệ thống.'; END IF;

  INSERT INTO public.school_system_settings (
    school_code, school_name, school_year, semester,
    announcement_active, announcement_text, countdown_title, countdown_date,
    feature_flags, updated_by, updated_at
  )
  VALUES (
    'CVAA_DN',
    COALESCE(NULLIF(trim(p_payload->>'school_name'), ''), 'Trường THPT Chu Văn An A'),
    COALESCE(NULLIF(trim(p_payload->>'school_year'), ''), '2026 - 2027'),
    COALESCE(NULLIF(trim(p_payload->>'semester'), ''), 'HKI'),
    COALESCE((p_payload->>'announcement_active')::BOOLEAN, FALSE),
    COALESCE(p_payload->>'announcement_text', ''),
    COALESCE(p_payload->>'countdown_title', ''),
    NULLIF(trim(COALESCE(p_payload->>'countdown_date', '')), '')::DATE,
    COALESCE(p_payload->'feature_flags', '{"score_feedback":true,"target_calc":true,"subject_grid":true,"auto_sync_pccm":true,"show_countdown":true}'::jsonb),
    v_sess.teacher_id,
    now()
  )
  ON CONFLICT (school_code) DO UPDATE SET
    school_name = EXCLUDED.school_name,
    school_year = EXCLUDED.school_year,
    semester = EXCLUDED.semester,
    announcement_active = EXCLUDED.announcement_active,
    announcement_text = EXCLUDED.announcement_text,
    countdown_title = EXCLUDED.countdown_title,
    countdown_date = EXCLUDED.countdown_date,
    feature_flags = EXCLUDED.feature_flags,
    updated_by = EXCLUDED.updated_by,
    updated_at = now();

  RETURN jsonb_build_object('ok', true, 'message', 'Đã lưu cấu hình Hệ sinh thái thành công!');
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_admin_save_subject_catalog(p_token UUID, p_items JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_sess app_sessions;
  v_role TEXT;
  v_it JSONB;
  v_cnt INT := 0;
  v_pref TEXT;
BEGIN
  v_sess := _verify_session(p_token, 'teacher');
  SELECT COALESCE(to_jsonb(t)->>'role', 'teacher') INTO v_role FROM public.teachers t WHERE t.id = v_sess.teacher_id;
  IF v_role <> 'super_admin' THEN RAISE EXCEPTION 'Chỉ Quản trị viên mới có quyền chỉnh sửa bảng mã môn.'; END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' THEN
    RAISE EXCEPTION 'Danh sách mã môn không hợp lệ.';
  END IF;

  FOR v_it IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_pref := regexp_replace(COALESCE(v_it->>'code_prefix', ''), '\D', '', 'g');
    IF trim(COALESCE(v_it->>'subject_name', '')) <> '' AND length(v_pref) BETWEEN 1 AND 2 THEN
      v_pref := lpad(v_pref, 2, '0');
      INSERT INTO public.school_subject_catalog (school_code, subject_name, code_prefix, short_code, color_hex, sort_order, updated_at)
      VALUES (
        'CVAA_DN',
        trim(v_it->>'subject_name'),
        v_pref,
        COALESCE(NULLIF(trim(v_it->>'short_code'), ''), upper(left(trim(v_it->>'subject_name'), 2))),
        COALESCE(NULLIF(trim(v_it->>'color_hex'), ''), '#07A4B5'),
        COALESCE((v_it->>'sort_order')::INT, v_cnt + 1),
        now()
      )
      ON CONFLICT (school_code, subject_name) DO UPDATE SET
        code_prefix = EXCLUDED.code_prefix,
        short_code = EXCLUDED.short_code,
        color_hex = EXCLUDED.color_hex,
        sort_order = EXCLUDED.sort_order,
        updated_at = now();
      v_cnt := v_cnt + 1;
    END IF;
  END LOOP;

  RETURN jsonb_build_object('ok', true, 'updated_count', v_cnt, 'message', 'Đã lưu bảng mã ' || v_cnt || ' môn học chuẩn Bộ GD&ĐT!');
END;
$$;

-- ---------------------------------------------------------------------
-- 8. RPC ADMIN: LƯU, ĐỌC & TỰ ĐỘNG KHỚP BẢNG PHÂN CÔNG CHUYÊN MÔN (PCCM)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rpc_admin_auto_bind_pccm(p_token UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_sess app_sessions;
  v_role TEXT;
  v_bound INT := 0;
  v_rec RECORD;
  v_tid UUID;
  v_match_cnt INT;
BEGIN
  v_sess := _verify_session(p_token, 'teacher');
  SELECT COALESCE(to_jsonb(t)->>'role', 'teacher') INTO v_role FROM public.teachers t WHERE t.id = v_sess.teacher_id;
  IF v_role <> 'super_admin' THEN RAISE EXCEPTION 'Chỉ Quản trị viên mới có quyền khớp tự động PCCM.'; END IF;

  FOR v_rec IN
    SELECT * FROM public.school_teaching_assignments
    WHERE school_code = 'CVAA_DN' AND teacher_id IS NULL
  LOOP
    v_tid := NULL;
    -- Ưu tiên 1: Khớp theo SĐT (nếu bảng PCCM có SĐT)
    IF length(regexp_replace(COALESCE(v_rec.teacher_phone, ''), '\D', '', 'g')) >= 9 THEN
      SELECT id INTO v_tid FROM public.teachers
      WHERE regexp_replace(COALESCE(phone, ''), '\D', '', 'g') = regexp_replace(v_rec.teacher_phone, '\D', '', 'g')
      LIMIT 1;
    END IF;

    -- Ưu tiên 2: Khớp theo Họ tên không dấu + cùng Môn (duy nhất 1 GV khớp)
    IF v_tid IS NULL THEN
      SELECT count(*), min(id::TEXT)::UUID INTO v_match_cnt, v_tid
      FROM public.teachers t
      WHERE trim(public._v68_norm_vi(t.full_name)) = trim(v_rec.teacher_name_norm)
        AND (
          public._v68_norm_vi(COALESCE(t.subject_specialty, '')) = public._v68_norm_vi(v_rec.subject_name)
          OR trim(COALESCE(t.subject_specialty, '')) = ''
        );
      IF v_match_cnt <> 1 THEN v_tid := NULL; END IF;
    END IF;

    -- Ưu tiên 3: Khớp theo Họ tên không dấu duy nhất toàn trường
    IF v_tid IS NULL THEN
      SELECT count(*), min(id::TEXT)::UUID INTO v_match_cnt, v_tid
      FROM public.teachers t
      WHERE trim(public._v68_norm_vi(t.full_name)) = trim(v_rec.teacher_name_norm);
      IF v_match_cnt <> 1 THEN v_tid := NULL; END IF;
    END IF;

    IF v_tid IS NOT NULL THEN
      UPDATE public.school_teaching_assignments SET teacher_id = v_tid, updated_at = now() WHERE id = v_rec.id;
      v_bound := v_bound + 1;
    END IF;
  END LOOP;

  RETURN jsonb_build_object('ok', true, 'bound_count', v_bound);
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_admin_save_pccm(
  p_token UUID,
  p_school_year TEXT,
  p_semester TEXT,
  p_mode TEXT,
  p_rows JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_sess app_sessions;
  v_role TEXT;
  v_row JSONB;
  v_cls TEXT;
  v_sub TEXT;
  v_tname TEXT;
  v_tphone TEXT;
  v_tid UUID;
  v_saved INT := 0;
  v_bind_res JSONB;
BEGIN
  v_sess := _verify_session(p_token, 'teacher');
  SELECT COALESCE(to_jsonb(t)->>'role', 'teacher') INTO v_role FROM public.teachers t WHERE t.id = v_sess.teacher_id;
  IF v_role <> 'super_admin' THEN RAISE EXCEPTION 'Chỉ Quản trị viên mới có quyền nạp Phân công Chuyên môn.'; END IF;

  IF p_rows IS NULL OR jsonb_typeof(p_rows) <> 'array' THEN
    RAISE EXCEPTION 'Dữ liệu phân công chuyên môn không hợp lệ.';
  END IF;

  IF lower(COALESCE(p_mode, 'merge')) = 'replace' THEN
    DELETE FROM public.school_teaching_assignments
    WHERE school_code = 'CVAA_DN'
      AND school_year = COALESCE(NULLIF(trim(p_school_year), ''), '2026 - 2027')
      AND semester = COALESCE(NULLIF(trim(p_semester), ''), 'HKI');
  END IF;

  FOR v_row IN SELECT * FROM jsonb_array_elements(p_rows)
  LOOP
    v_cls := upper(regexp_replace(COALESCE(v_row->>'class_code', ''), '\s+', '', 'g'));
    v_sub := trim(COALESCE(v_row->>'subject_name', ''));
    v_tname := trim(COALESCE(v_row->>'teacher_name', ''));
    v_tphone := regexp_replace(COALESCE(v_row->>'teacher_phone', ''), '\s+', '', 'g');
    v_tid := NULLIF(trim(COALESCE(v_row->>'teacher_id', '')), '')::UUID;

    IF v_cls <> '' AND v_sub <> '' AND v_tname <> '' THEN
      INSERT INTO public.school_teaching_assignments (
        school_code, school_year, semester, class_code, subject_name,
        teacher_name_raw, teacher_name_norm, teacher_phone, teacher_id, is_homeroom, updated_at
      )
      VALUES (
        'CVAA_DN',
        COALESCE(NULLIF(trim(p_school_year), ''), '2026 - 2027'),
        COALESCE(NULLIF(trim(p_semester), ''), 'HKI'),
        v_cls, v_sub, v_tname, trim(public._v68_norm_vi(v_tname)),
        v_tphone, v_tid, COALESCE((v_row->>'is_homeroom')::BOOLEAN, FALSE), now()
      )
      ON CONFLICT (school_code, school_year, semester, class_code, subject_name) DO UPDATE SET
        teacher_name_raw = EXCLUDED.teacher_name_raw,
        teacher_name_norm = EXCLUDED.teacher_name_norm,
        teacher_phone = CASE WHEN EXCLUDED.teacher_phone <> '' THEN EXCLUDED.teacher_phone ELSE school_teaching_assignments.teacher_phone END,
        teacher_id = COALESCE(EXCLUDED.teacher_id, school_teaching_assignments.teacher_id),
        is_homeroom = EXCLUDED.is_homeroom,
        updated_at = now();
      v_saved := v_saved + 1;
    END IF;
  END LOOP;

  -- Chạy tự động khớp tài khoản giáo viên ngay sau khi lưu PCCM
  v_bind_res := public.rpc_admin_auto_bind_pccm(p_token);

  RETURN jsonb_build_object(
    'ok', true,
    'saved_count', v_saved,
    'bound_count', COALESCE((v_bind_res->>'bound_count')::INT, 0),
    'message', 'Đã lưu ' || v_saved || ' phân công chuyên môn & tự động gắn tài khoản GV!'
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_admin_get_pccm(
  p_token UUID,
  p_school_year TEXT DEFAULT NULL,
  p_semester TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_sess app_sessions;
  v_role TEXT;
  v_year TEXT;
  v_sem TEXT;
  v_rows JSONB;
  v_teachers JSONB;
BEGIN
  v_sess := _verify_session(p_token, 'teacher');
  SELECT COALESCE(to_jsonb(t)->>'role', 'teacher') INTO v_role FROM public.teachers t WHERE t.id = v_sess.teacher_id;
  IF v_role <> 'super_admin' THEN RAISE EXCEPTION 'Chỉ Quản trị viên mới có quyền xem bảng PCCM toàn trường.'; END IF;

  SELECT COALESCE(NULLIF(trim(p_school_year), ''), s.school_year, '2026 - 2027'),
         COALESCE(NULLIF(trim(p_semester), ''), s.semester, 'HKI')
  INTO v_year, v_sem
  FROM public.school_system_settings s WHERE s.school_code = 'CVAA_DN' LIMIT 1;

  v_year := COALESCE(v_year, '2026 - 2027');
  v_sem := COALESCE(v_sem, 'HKI');

  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'id', a.id,
      'class_code', a.class_code,
      'subject_name', a.subject_name,
      'teacher_name_raw', a.teacher_name_raw,
      'teacher_phone', a.teacher_phone,
      'teacher_id', a.teacher_id,
      'bound_teacher_name', t.full_name,
      'is_homeroom', a.is_homeroom
    ) ORDER BY a.class_code, a.subject_name
  ), '[]'::jsonb)
  INTO v_rows
  FROM public.school_teaching_assignments a
  LEFT JOIN public.teachers t ON t.id = a.teacher_id
  WHERE a.school_code = 'CVAA_DN' AND a.school_year = v_year AND a.semester = v_sem;

  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'id', t.id,
      'full_name', t.full_name,
      'subject_specialty', t.subject_specialty,
      'phone', t.phone,
      'approval_status', t.approval_status
    ) ORDER BY t.full_name
  ), '[]'::jsonb)
  INTO v_teachers
  FROM public.teachers t;

  RETURN jsonb_build_object(
    'ok', true,
    'school_year', v_year,
    'semester', v_sem,
    'rows', v_rows,
    'teachers', v_teachers
  );
END;
$$;

-- Gắn tay 1 dòng PCCM vào tài khoản GV (khi trùng tên hoặc GV viết tắt)
CREATE OR REPLACE FUNCTION public.rpc_admin_bind_pccm_row(p_token UUID, p_row_id UUID, p_teacher_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_sess app_sessions;
  v_role TEXT;
BEGIN
  v_sess := _verify_session(p_token, 'teacher');
  SELECT COALESCE(to_jsonb(t)->>'role', 'teacher') INTO v_role FROM public.teachers t WHERE t.id = v_sess.teacher_id;
  IF v_role <> 'super_admin' THEN RAISE EXCEPTION 'Chỉ Quản trị viên mới có quyền gắn giáo viên.'; END IF;

  UPDATE public.school_teaching_assignments
  SET teacher_id = p_teacher_id, updated_at = now()
  WHERE id = p_row_id;

  RETURN jsonb_build_object('ok', true);
END;
$$;

-- ---------------------------------------------------------------------
-- 9. RPC HỘP THƯ PHẢN HỒI ĐIỂM SỐ (HỌC SINH GỬI -> GVBM XEM & TRẢ LỜI)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rpc_student_submit_score_feedback(p_token UUID, p_payload JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_sess app_sessions;
  v_stu RECORD;
  v_stu_name TEXT;
  v_cls TEXT;
  v_sub TEXT;
  v_title TEXT;
  v_msg TEXT;
  v_tid UUID := NULL;
  v_tname TEXT := '';
  v_dup INT := 0;
  v_new_id UUID;
BEGIN
  v_sess := _verify_session(p_token, 'student');

  SELECT s.id, s.vnedu_code, c.code AS class_code,
         COALESCE(NULLIF(trim(to_jsonb(s)->>'full_name'), ''), trim(COALESCE(to_jsonb(s)->>'last_name','') || ' ' || COALESCE(to_jsonb(s)->>'first_name',''))) AS disp_name,
         s.teacher_id AS fallback_tid
  INTO v_stu
  FROM public.students s
  LEFT JOIN public.classes c ON c.id = s.class_id
  WHERE s.id = v_sess.student_id
  LIMIT 1;

  IF NOT FOUND THEN RAISE EXCEPTION 'Không tìm thấy hồ sơ học sinh.'; END IF;

  v_stu_name := COALESCE(NULLIF(v_stu.disp_name, ''), v_stu.vnedu_code);
  v_cls := upper(trim(COALESCE(v_stu.class_code, '')));
  v_sub := trim(COALESCE(p_payload->>'subject_name', 'Vật lí'));
  v_title := trim(COALESCE(p_payload->>'assessment_title', 'Trao đổi về điểm số'));
  v_msg := trim(COALESCE(p_payload->>'student_message', ''));

  IF length(v_msg) < 5 THEN RAISE EXCEPTION 'Em hãy nhập nội dung câu hỏi/phản hồi rõ ràng (tối thiểu 5 ký tự).'; END IF;
  IF length(v_msg) > 500 THEN v_msg := left(v_msg, 500); END IF;

  -- Chống spam: mỗi bài kiểm tra chỉ giữ tối đa 1 phản hồi đang chờ xử lý
  SELECT count(*)::INT INTO v_dup
  FROM public.student_score_feedback
  WHERE student_vnedu = v_stu.vnedu_code
    AND status = 'pending'
    AND public._v68_norm_vi(subject_name) = public._v68_norm_vi(v_sub)
    AND public._v68_norm_vi(assessment_title) = public._v68_norm_vi(v_title);
  IF v_dup > 0 THEN
    RAISE EXCEPTION 'Em đã gửi phản hồi cho bài này và đang chờ Thầy/Cô xem. Không cần gửi lại nhé!';
  END IF;

  -- Tự động định tuyến tới đúng GVBM theo Bảng Phân công Chuyên môn (PCCM)!
  IF NULLIF(trim(COALESCE(p_payload->>'teacher_id', '')), '') IS NOT NULL THEN
    v_tid := (p_payload->>'teacher_id')::UUID;
  END IF;

  IF v_tid IS NULL THEN
    SELECT a.teacher_id, COALESCE(NULLIF(trim(t.full_name), ''), a.teacher_name_raw)
    INTO v_tid, v_tname
    FROM public.school_teaching_assignments a
    LEFT JOIN public.teachers t ON t.id = a.teacher_id
    WHERE a.school_code = 'CVAA_DN'
      AND upper(trim(a.class_code)) = v_cls
      AND public._v68_norm_vi(a.subject_name) = public._v68_norm_vi(v_sub)
    ORDER BY a.updated_at DESC
    LIMIT 1;
  END IF;

  -- Dự phòng nếu trường chưa nạp PCCM: lấy theo tên GV ghi trên bài hoặc GV chủ quản
  IF v_tid IS NULL AND trim(COALESCE(p_payload->>'teacher_name', '')) <> '' THEN
    SELECT id, full_name INTO v_tid, v_tname
    FROM public.teachers
    WHERE trim(public._v68_norm_vi(full_name)) = trim(public._v68_norm_vi(p_payload->>'teacher_name'))
    LIMIT 1;
  END IF;
  IF v_tid IS NULL THEN v_tid := v_stu.fallback_tid; END IF;
  IF v_tname = '' AND v_tid IS NOT NULL THEN
    SELECT COALESCE(full_name, '') INTO v_tname FROM public.teachers WHERE id = v_tid;
  END IF;
  IF v_tname = '' THEN v_tname := COALESCE(p_payload->>'teacher_name', 'Giáo viên bộ môn'); END IF;

  INSERT INTO public.student_score_feedback (
    school_code, student_id, student_vnedu, student_name, class_code,
    subject_name, teacher_id, teacher_name,
    assessment_kind, assessment_id, assessment_title, exam_code, score_display,
    student_message, status
  )
  VALUES (
    'CVAA_DN', v_stu.id, v_stu.vnedu_code, v_stu_name, v_cls,
    v_sub, v_tid, v_tname,
    COALESCE(NULLIF(trim(p_payload->>'assessment_kind'), ''), 'omr'),
    COALESCE(trim(p_payload->>'assessment_id'), ''),
    v_title,
    COALESCE(trim(p_payload->>'exam_code'), ''),
    COALESCE(trim(p_payload->>'score_display'), ''),
    v_msg, 'pending'
  )
  RETURNING id INTO v_new_id;

  RETURN jsonb_build_object(
    'ok', true,
    'id', v_new_id,
    'teacher_name', v_tname,
    'message', 'Đã gửi phản hồi trực tiếp đến Thầy/Cô ' || v_tname || '!'
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_teacher_list_score_feedback(p_token UUID, p_status TEXT DEFAULT 'all')
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_sess app_sessions;
  v_role TEXT;
  v_items JSONB;
BEGIN
  v_sess := _verify_session(p_token, 'teacher');
  SELECT COALESCE(to_jsonb(t)->>'role', 'teacher') INTO v_role FROM public.teachers t WHERE t.id = v_sess.teacher_id;

  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'id', f.id,
      'student_vnedu', f.student_vnedu,
      'student_name', f.student_name,
      'class_code', f.class_code,
      'subject_name', f.subject_name,
      'teacher_id', f.teacher_id,
      'teacher_name', f.teacher_name,
      'assessment_kind', f.assessment_kind,
      'assessment_id', f.assessment_id,
      'assessment_title', f.assessment_title,
      'exam_code', f.exam_code,
      'score_display', f.score_display,
      'student_message', f.student_message,
      'status', f.status,
      'teacher_reply', f.teacher_reply,
      'created_at', f.created_at,
      'replied_at', f.replied_at
    ) ORDER BY (CASE WHEN f.status = 'pending' THEN 0 ELSE 1 END), f.created_at DESC
  ), '[]'::jsonb)
  INTO v_items
  FROM public.student_score_feedback f
  WHERE (
    f.teacher_id = v_sess.teacher_id
    OR EXISTS (
      SELECT 1 FROM public.school_teaching_assignments a
      WHERE a.teacher_id = v_sess.teacher_id
        AND upper(a.class_code) = upper(f.class_code)
        AND public._v68_norm_vi(a.subject_name) = public._v68_norm_vi(f.subject_name)
    )
    OR (v_role = 'super_admin' AND f.teacher_id IS NULL)
  )
  AND (
    COALESCE(p_status, 'all') = 'all'
    OR (p_status = 'pending' AND f.status = 'pending')
    OR (p_status = 'replied' AND f.status <> 'pending')
  );

  RETURN jsonb_build_object('ok', true, 'items', v_items);
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_teacher_reply_score_feedback(
  p_token UUID,
  p_feedback_id UUID,
  p_status TEXT,
  p_reply TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_sess app_sessions;
  v_role TEXT;
  v_tname TEXT;
  v_fb public.student_score_feedback;
  v_st TEXT;
BEGIN
  v_sess := _verify_session(p_token, 'teacher');
  SELECT COALESCE(to_jsonb(t)->>'role', 'teacher'), COALESCE(t.full_name, '')
  INTO v_role, v_tname
  FROM public.teachers t WHERE t.id = v_sess.teacher_id;

  SELECT * INTO v_fb FROM public.student_score_feedback WHERE id = p_feedback_id LIMIT 1;
  IF NOT FOUND THEN RAISE EXCEPTION 'Không tìm thấy phiếu phản hồi này.'; END IF;

  IF v_role <> 'super_admin' AND v_fb.teacher_id IS DISTINCT FROM v_sess.teacher_id AND NOT EXISTS (
    SELECT 1 FROM public.school_teaching_assignments a
    WHERE a.teacher_id = v_sess.teacher_id
      AND upper(a.class_code) = upper(v_fb.class_code)
      AND public._v68_norm_vi(a.subject_name) = public._v68_norm_vi(v_fb.subject_name)
  ) THEN
    RAISE EXCEPTION 'Bạn không có quyền trả lời phản hồi của giáo viên khác.';
  END IF;

  v_st := CASE WHEN p_status IN ('reviewed_keep', 'reviewed_adjusted') THEN p_status ELSE 'reviewed_keep' END;

  UPDATE public.student_score_feedback
  SET status = v_st,
      teacher_id = COALESCE(teacher_id, v_sess.teacher_id),
      teacher_name = CASE WHEN v_tname <> '' THEN v_tname ELSE teacher_name END,
      teacher_reply = trim(COALESCE(p_reply, '')),
      replied_at = now()
  WHERE id = p_feedback_id;

  RETURN jsonb_build_object('ok', true, 'message', 'Đã gửi phản hồi lại cho học sinh!');
END;
$$;

-- Cấp quyền thực thi các hàm RPC mới V6.8
GRANT EXECUTE ON FUNCTION public.rpc_ecosystem_get_bootstrap(UUID) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_admin_save_system_settings(UUID, JSONB) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_admin_save_subject_catalog(UUID, JSONB) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_admin_auto_bind_pccm(UUID) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_admin_save_pccm(UUID, TEXT, TEXT, TEXT, JSONB) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_admin_get_pccm(UUID, TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_admin_bind_pccm_row(UUID, UUID, UUID) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_student_submit_score_feedback(UUID, JSONB) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_teacher_list_score_feedback(UUID, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_teacher_reply_score_feedback(UUID, UUID, TEXT, TEXT) TO anon, authenticated;

-- Kiểm tra kết quả cài đặt
SELECT 'V6.8 PRO: CAI DAT THANH CONG 4 BANG & 10 HAM RPC HE SINH THAI!' AS ket_qua,
       (SELECT count(*) FROM public.school_subject_catalog) AS so_mon_da_khoi_tao;
