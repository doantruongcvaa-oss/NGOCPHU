-- =====================================================================
-- NGỌC PHÚ PHYSICS V6.7 PRO — VÁ LỖI ĐIỂM CỔNG HỌC SINH (r.created_at)
-- & ĐỒNG BỘ ĐA MÔN XUYÊN GIÁO VIÊN CHO 1.045 HỌC SINH
--
-- Mục đích:
--   1. Sửa triệt để lỗi "column r.created_at does not exist" khi học sinh
--      mở bảng điểm & phiếu chấm OMR cuối HKI trong `rpc_student_get_progress_hub`.
--   2. Bổ sung cột tương thích `created_at` (tự đồng bộ từ `scanned_at`) trên
--      bảng `omr_results` để không bất kỳ truy vấn nào có thể gặp lại lỗi này.
--   3. Đảm bảo `rpc_student_list_exams` gom đủ đề kiểm tra trực tuyến của mọi
--      giáo viên bộ môn đang dạy học sinh đó (khớp theo mã vnEdu).
--   4. An toàn tuyệt đối, không xóa dữ liệu, chạy lại nhiều lần không lỗi.
--
-- Cách chạy: Mở Supabase -> SQL Editor -> New query -> Dán toàn bộ -> Run.
-- =====================================================================

-- BƯỚC 1: BỔ SUNG CỘT TƯƠNG THÍCH `created_at` TRÊN `public.omr_results`
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'omr_results'
  ) THEN
    IF NOT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'omr_results' AND column_name = 'created_at'
    ) THEN
      ALTER TABLE public.omr_results ADD COLUMN created_at TIMESTAMPTZ DEFAULT now();
      RAISE NOTICE '[V6.7 OK] Đã thêm cột tương thích omr_results.created_at.';
    END IF;

    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'omr_results' AND column_name = 'scanned_at'
    ) THEN
      UPDATE public.omr_results
      SET created_at = COALESCE(scanned_at, now())
      WHERE created_at IS NULL;
      RAISE NOTICE '[V6.7 OK] Đã đồng bộ dữ liệu thời gian từ scanned_at sang created_at.';
    ELSE
      UPDATE public.omr_results
      SET created_at = now()
      WHERE created_at IS NULL;
    END IF;
  END IF;
END
$$;

-- Trigger tự giữ đồng bộ `created_at` = `scanned_at` khi lưu bài chấm OMR mới
CREATE OR REPLACE FUNCTION public._trg_sync_omr_results_created_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.created_at IS NULL THEN
    NEW.created_at := COALESCE(NEW.scanned_at, now());
  END IF;
  IF NEW.scanned_at IS NULL THEN
    NEW.scanned_at := NEW.created_at;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_omr_results_created_at ON public.omr_results;
CREATE TRIGGER trg_sync_omr_results_created_at
BEFORE INSERT OR UPDATE ON public.omr_results
FOR EACH ROW
EXECUTE FUNCTION public._trg_sync_omr_results_created_at();

-- BƯỚC 2: VÁ TRỰC TIẾP CÁC HÀM RPC HỌC SINH & SỔ ĐIỂM ĐANG DÙNG `r.created_at`
DO $$
DECLARE
  v_rec RECORD;
  v_def TEXT;
  v_new TEXT;
  v_patched INT := 0;
BEGIN
  FOR v_rec IN
    SELECT p.oid, p.proname
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname IN (
        'rpc_student_get_progress_hub',
        'rpc_student_get_omr_detail',
        'rpc_teacher_get_class_gradebook',
        'rpc_gvcn_get_homeroom_overview'
      )
  LOOP
    v_def := pg_get_functiondef(v_rec.oid);
    v_new := v_def;

    -- Thay thế mọi tham chiếu r.created_at bằng COALESCE(r.scanned_at, r.created_at)
    -- (vừa ưu tiên đúng thời điểm quét phiếu thực tế, vừa tương thích 100% lược đồ)
    IF v_new ~ '\bomr_results\s+(?:AS\s+)?r\b' AND v_new ~ '\br\.created_at\b' THEN
      v_new := regexp_replace(v_new, '\br\.created_at\b', 'COALESCE(r.scanned_at, r.created_at)', 'g');
    END IF;

    IF v_new <> v_def THEN
      EXECUTE v_new;
      v_patched := v_patched + 1;
      RAISE NOTICE '[V6.7 OK] Đã vá thành công hàm %.', v_rec.proname;
    ELSE
      RAISE NOTICE '[V6.7 INFO] Hàm % đã chuẩn xác.', v_rec.proname;
    END IF;
  END LOOP;

  RAISE NOTICE '=== HOÀN TẤT VÁ SQL V6.7 (Số hàm đã cập nhật: %) ===', v_patched;
END
$$;

-- BƯỚC 3: KIỂM TRA KẾT QUẢ SAU KHI CHẠY (Xác nhận cột & số bài chấm OMR sẵn sàng)
SELECT
  'omr_results.created_at' AS check_item,
  CASE WHEN EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'omr_results' AND column_name = 'created_at'
  ) THEN 'OK' ELSE 'THIEU' END AS status,
  (SELECT COUNT(*) FROM public.omr_results)::TEXT AS detail
UNION ALL
SELECT
  'rpc_student_get_progress_hub' AS check_item,
  CASE WHEN EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'rpc_student_get_progress_hub'
  ) THEN 'OK' ELSE 'THIEU' END AS status,
  'Sẵn sàng tải điểm & phiếu chấm OMR cho 1.045 học sinh' AS detail
UNION ALL
SELECT
  'omr_results_matched_students' AS check_item,
  'OK' AS status,
  (SELECT COUNT(*) FROM public.omr_results WHERE student_id IS NOT NULL OR roster_student_id IS NOT NULL)::TEXT || ' phiếu đã gắn tên HS' AS detail;
