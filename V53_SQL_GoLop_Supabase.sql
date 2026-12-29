-- =====================================================================
-- NGỌC PHÚ PHYSICS V5.3 Pro — BỔ SUNG HÀM GỠ / XÓA LỚP ĐỒNG BỘ NHẦM
-- - Cho phép giáo viên ngừng đồng bộ & xóa hẳn 1 lớp khỏi tài khoản của mình
-- - Giữ nguyên 100% Danh bạ gốc toàn trường (1.045 HS + SBD) để lấy lại bất cứ lúc nào
-- - An toàn chạy lại nhiều lần (Idempotent), không ảnh hưởng dữ liệu GV khác
-- =====================================================================

CREATE OR REPLACE FUNCTION rpc_teacher_remove_class(
  p_token UUID,
  p_class_id UUID DEFAULT NULL,
  p_class_code TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_sess app_sessions;
  v_cls classes;
  v_stu_cnt INT := 0;
BEGIN
  v_sess := _verify_session(p_token, 'teacher');

  IF p_class_id IS NOT NULL THEN
    SELECT * INTO v_cls
    FROM classes
    WHERE id = p_class_id AND teacher_id = v_sess.teacher_id
    LIMIT 1;
  ELSIF trim(COALESCE(p_class_code, '')) <> '' THEN
    SELECT * INTO v_cls
    FROM classes
    WHERE upper(code) = upper(trim(p_class_code)) AND teacher_id = v_sess.teacher_id
    LIMIT 1;
  ELSE
    RAISE EXCEPTION 'Thiếu thông tin lớp cần gỡ.';
  END IF;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Không tìm thấy lớp này trong danh sách lớp dạy của bạn.';
  END IF;

  SELECT count(*) INTO v_stu_cnt
  FROM students
  WHERE class_id = v_cls.id AND teacher_id = v_sess.teacher_id;

  DELETE FROM students
  WHERE class_id = v_cls.id AND teacher_id = v_sess.teacher_id;

  DELETE FROM classes
  WHERE id = v_cls.id AND teacher_id = v_sess.teacher_id;

  RETURN jsonb_build_object(
    'ok', true,
    'removed_class_code', v_cls.code,
    'removed_students', v_stu_cnt,
    'message', 'Đã ngừng đồng bộ và gỡ lớp ' || v_cls.code || ' (' || v_stu_cnt || ' HS) khỏi tài khoản.'
  );
END;
$$;

GRANT EXECUTE ON FUNCTION rpc_teacher_remove_class(UUID, UUID, TEXT) TO anon, authenticated;

SELECT 'CAI DAT HAM GO LOP V5.3 THANH CONG!' AS ket_qua;
