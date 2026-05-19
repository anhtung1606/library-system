-- ============================================================
-- HỆ THỐNG QUẢN LÝ THƯ VIỆN ĐẠI HỌC
-- Schema PostgreSQL: Tables, Views, Functions, Triggers, Procedures
-- ============================================================

-- Enable pgcrypto for password hashing
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ============================================================
-- BẢNG 1: NGƯỜI DÙNG (TÀI KHOẢN BẠN ĐỌC)
-- ============================================================
CREATE TABLE IF NOT EXISTS NguoiDung (
    MaSinhVien      VARCHAR(20)     PRIMARY KEY,
    TenDangNhap     VARCHAR(50)     UNIQUE NOT NULL,
    MatKhau         VARCHAR(255)    NOT NULL,
    HoTen           VARCHAR(100)    NOT NULL,
    SoDienThoai     VARCHAR(15),
    Email           VARCHAR(100)    UNIQUE,
    TrangThai       VARCHAR(20)     DEFAULT 'HOAT_DONG' 
                    CHECK (TrangThai IN ('HOAT_DONG', 'BI_KHOA', 'NGUNG_SU_DUNG')),
    NgayTao         TIMESTAMP       DEFAULT CURRENT_TIMESTAMP,
    VaiTro          VARCHAR(20)     DEFAULT 'SINH_VIEN' 
                    CHECK (VaiTro IN ('SINH_VIEN', 'GIANG_VIEN', 'QUAN_TRI'))
);

-- ============================================================
-- BẢNG 2: THẺ THƯ VIỆN
-- ============================================================
CREATE TABLE IF NOT EXISTS TheThuVien (
    MaThe           SERIAL          PRIMARY KEY,
    MaSinhVien      VARCHAR(20)     UNIQUE NOT NULL REFERENCES NguoiDung(MaSinhVien) ON DELETE CASCADE,
    NgayCap         DATE            DEFAULT CURRENT_DATE,
    NgayHetHan      DATE            DEFAULT (CURRENT_DATE + INTERVAL '4 years'),
    TrangThai       VARCHAR(20)     DEFAULT 'HOAT_DONG'
                    CHECK (TrangThai IN ('HOAT_DONG', 'HET_HAN', 'BI_KHOA'))
);

-- ============================================================
-- BẢNG 3: TÀI LIỆU
-- ============================================================
CREATE TABLE IF NOT EXISTS TaiLieu (
    MaTaiLieu       VARCHAR(20)     PRIMARY KEY,
    TenTaiLieu      VARCHAR(255)    NOT NULL,
    TacGia          VARCHAR(200),
    NhaXuatBan      VARCHAR(150),
    NamXuatBan      INTEGER         CHECK (NamXuatBan > 1800 AND NamXuatBan <= EXTRACT(YEAR FROM CURRENT_DATE)),
    LoaiTaiLieu     VARCHAR(50)     DEFAULT 'SACH'
                    CHECK (LoaiTaiLieu IN ('SACH', 'TAP_CHI', 'LUAN_VAN', 'BAO_CAO', 'GIAO_TRINH')),
    TrangThai       VARCHAR(20)     DEFAULT 'SAN_SANG'
                    CHECK (TrangThai IN ('SAN_SANG', 'DANG_MUON', 'BAO_TRI', 'DA_XOA')),
    MoTa            TEXT,
    NgayNhap        TIMESTAMP       DEFAULT CURRENT_TIMESTAMP
);

-- ============================================================
-- BẢNG 4: PHIẾU MƯỢN
-- ============================================================
CREATE TABLE IF NOT EXISTS PhieuMuon (
    MaPhieu         SERIAL          PRIMARY KEY,
    MaSinhVien      VARCHAR(20)     NOT NULL REFERENCES NguoiDung(MaSinhVien),
    MaTaiLieu       VARCHAR(20)     NOT NULL REFERENCES TaiLieu(MaTaiLieu),
    NgayMuon        DATE            DEFAULT CURRENT_DATE,
    HanTra          DATE            NOT NULL,
    NgayTraThucTe   DATE,
    SoLanGiaHan     INTEGER         DEFAULT 0 CHECK (SoLanGiaHan <= 3),
    TrangThai       VARCHAR(20)     DEFAULT 'DANG_MUON'
                    CHECK (TrangThai IN ('DANG_MUON', 'DA_TRA', 'QUA_HAN', 'MAT_TAI_LIEU')),
    GhiChu          TEXT,
    NgayTao         TIMESTAMP       DEFAULT CURRENT_TIMESTAMP
);

-- ============================================================
-- BẢNG 5: LỊCH SỬ CHAT AI
-- ============================================================
CREATE TABLE IF NOT EXISTS LichSuChatAI (
    MaChat          SERIAL          PRIMARY KEY,
    MaSinhVien      VARCHAR(20)     REFERENCES NguoiDung(MaSinhVien) ON DELETE SET NULL,
    NoiDungHoi      TEXT            NOT NULL,
    NoiDungTraLoi   TEXT,
    ThoiGian        TIMESTAMP       DEFAULT CURRENT_TIMESTAMP
);

-- ============================================================
-- INDEXES
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_phieu_muon_masinhvien ON PhieuMuon(MaSinhVien);
CREATE INDEX IF NOT EXISTS idx_phieu_muon_matailieu ON PhieuMuon(MaTaiLieu);
CREATE INDEX IF NOT EXISTS idx_phieu_muon_trangthai ON PhieuMuon(TrangThai);
CREATE INDEX IF NOT EXISTS idx_tailieu_loai ON TaiLieu(LoaiTaiLieu);
CREATE INDEX IF NOT EXISTS idx_tailieu_trangthai ON TaiLieu(TrangThai);

-- ============================================================
-- VIEWS
-- ============================================================

-- View 1: Danh sách phiếu mượn đầy đủ thông tin
CREATE OR REPLACE VIEW v_PhieuMuonChiTiet AS
SELECT 
    pm.MaPhieu,
    nd.MaSinhVien,
    nd.HoTen,
    nd.Email,
    tl.MaTaiLieu,
    tl.TenTaiLieu,
    tl.TacGia,
    tl.LoaiTaiLieu,
    pm.NgayMuon,
    pm.HanTra,
    pm.NgayTraThucTe,
    pm.SoLanGiaHan,
    pm.TrangThai,
    CASE 
        WHEN pm.NgayTraThucTe IS NULL AND CURRENT_DATE > pm.HanTra THEN true
        WHEN pm.NgayTraThucTe > pm.HanTra THEN true
        ELSE false
    END AS LaQuaHan,
    CASE 
        WHEN pm.NgayTraThucTe IS NULL AND CURRENT_DATE > pm.HanTra 
            THEN (CURRENT_DATE - pm.HanTra)
        WHEN pm.NgayTraThucTe > pm.HanTra 
            THEN (pm.NgayTraThucTe - pm.HanTra)
        ELSE 0
    END AS SoNgayQuaHan,
    pm.GhiChu
FROM PhieuMuon pm
JOIN NguoiDung nd ON pm.MaSinhVien = nd.MaSinhVien
JOIN TaiLieu tl ON pm.MaTaiLieu = tl.MaTaiLieu;

-- View 2: Thống kê tài liệu được mượn nhiều nhất
CREATE OR REPLACE VIEW v_ThongKeTaiLieu AS
SELECT 
    tl.MaTaiLieu,
    tl.TenTaiLieu,
    tl.TacGia,
    tl.LoaiTaiLieu,
    tl.TrangThai,
    COUNT(pm.MaPhieu) AS TongLuotMuon,
    COUNT(CASE WHEN pm.TrangThai = 'DANG_MUON' THEN 1 END) AS DangMuon,
    COUNT(CASE WHEN pm.TrangThai = 'QUA_HAN' THEN 1 END) AS SoLanQuaHan
FROM TaiLieu tl
LEFT JOIN PhieuMuon pm ON tl.MaTaiLieu = pm.MaTaiLieu
GROUP BY tl.MaTaiLieu, tl.TenTaiLieu, tl.TacGia, tl.LoaiTaiLieu, tl.TrangThai;

-- View 3: Thống kê người dùng
CREATE OR REPLACE VIEW v_ThongKeNguoiDung AS
SELECT 
    nd.MaSinhVien,
    nd.HoTen,
    nd.Email,
    nd.TrangThai,
    nd.VaiTro,
    ttv.TrangThai AS TrangThaiThe,
    ttv.NgayHetHan,
    COUNT(pm.MaPhieu) AS TongLuotMuon,
    COUNT(CASE WHEN pm.TrangThai = 'DANG_MUON' THEN 1 END) AS DangMuon,
    COUNT(CASE WHEN pm.TrangThai = 'QUA_HAN' THEN 1 END) AS SoViFam
FROM NguoiDung nd
LEFT JOIN TheTheVien ttv ON nd.MaSinhVien = ttv.MaSinhVien
LEFT JOIN PhieuMuon pm ON nd.MaSinhVien = pm.MaSinhVien
GROUP BY nd.MaSinhVien, nd.HoTen, nd.Email, nd.TrangThai, nd.VaiTro, ttv.TrangThai, ttv.NgayHetHan;

-- View 4: Danh sách vi phạm (quá hạn)
CREATE OR REPLACE VIEW v_DanhSachViFam AS
SELECT 
    pm.MaPhieu,
    nd.MaSinhVien,
    nd.HoTen,
    nd.SoDienThoai,
    nd.Email,
    tl.TenTaiLieu,
    pm.NgayMuon,
    pm.HanTra,
    pm.NgayTraThucTe,
    CASE 
        WHEN pm.NgayTraThucTe IS NULL THEN (CURRENT_DATE - pm.HanTra)
        ELSE (pm.NgayTraThucTe - pm.HanTra)
    END AS SoNgayTre,
    pm.TrangThai
FROM PhieuMuon pm
JOIN NguoiDung nd ON pm.MaSinhVien = nd.MaSinhVien
JOIN TaiLieu tl ON pm.MaTaiLieu = tl.MaTaiLieu
WHERE 
    (pm.NgayTraThucTe IS NULL AND CURRENT_DATE > pm.HanTra)
    OR (pm.NgayTraThucTe IS NOT NULL AND pm.NgayTraThucTe > pm.HanTra);

-- ============================================================
-- FUNCTIONS
-- ============================================================

-- Function 1: Kiểm tra người dùng có thể mượn sách không
CREATE OR REPLACE FUNCTION fn_KiemTraMuonSach(p_MaSinhVien VARCHAR(20))
RETURNS TABLE(CoTheMuon BOOLEAN, LyDo TEXT) AS $$
DECLARE
    v_TrangThaiND VARCHAR(20);
    v_TrangThaiThe VARCHAR(20);
    v_SoSachDangMuon INTEGER;
    v_SoViFam INTEGER;
BEGIN
    -- Kiểm tra trạng thái tài khoản
    SELECT TrangThai INTO v_TrangThaiND FROM NguoiDung WHERE MaSinhVien = p_MaSinhVien;
    
    IF v_TrangThaiND IS NULL THEN
        RETURN QUERY SELECT false, 'Tài khoản không tồn tại';
        RETURN;
    END IF;
    
    IF v_TrangThaiND != 'HOAT_DONG' THEN
        RETURN QUERY SELECT false, 'Tài khoản đang bị khóa hoặc ngừng sử dụng';
        RETURN;
    END IF;
    
    -- Kiểm tra thẻ thư viện
    SELECT TrangThai INTO v_TrangThaiThe FROM TheTheVien WHERE MaSinhVien = p_MaSinhVien;
    
    IF v_TrangThaiThe IS NULL OR v_TrangThaiThe != 'HOAT_DONG' THEN
        RETURN QUERY SELECT false, 'Thẻ thư viện không hợp lệ hoặc đã hết hạn';
        RETURN;
    END IF;
    
    -- Kiểm tra số sách đang mượn (tối đa 5)
    SELECT COUNT(*) INTO v_SoSachDangMuon 
    FROM PhieuMuon 
    WHERE MaSinhVien = p_MaSinhVien AND TrangThai = 'DANG_MUON';
    
    IF v_SoSachDangMuon >= 5 THEN
        RETURN QUERY SELECT false, 'Đã đạt giới hạn 5 cuốn sách mượn cùng lúc';
        RETURN;
    END IF;
    
    -- Kiểm tra vi phạm quá hạn chưa xử lý
    SELECT COUNT(*) INTO v_SoViFam
    FROM PhieuMuon
    WHERE MaSinhVien = p_MaSinhVien 
      AND TrangThai = 'QUA_HAN';
    
    IF v_SoViFam > 0 THEN
        RETURN QUERY SELECT false, 'Còn ' || v_SoViFam || ' tài liệu quá hạn chưa trả';
        RETURN;
    END IF;
    
    RETURN QUERY SELECT true, 'Đủ điều kiện mượn sách';
END;
$$ LANGUAGE plpgsql;

-- Function 2: Tính phí phạt quá hạn
CREATE OR REPLACE FUNCTION fn_TinhPhiPhat(p_MaPhieu INTEGER)
RETURNS NUMERIC AS $$
DECLARE
    v_SoNgayTre INTEGER;
    v_PhiPhat NUMERIC := 0;
    v_HanTra DATE;
    v_NgayTra DATE;
BEGIN
    SELECT HanTra, NgayTraThucTe INTO v_HanTra, v_NgayTra
    FROM PhieuMuon WHERE MaPhieu = p_MaPhieu;
    
    IF v_NgayTra IS NULL THEN
        v_SoNgayTre := GREATEST(0, CURRENT_DATE - v_HanTra);
    ELSE
        v_SoNgayTre := GREATEST(0, v_NgayTra - v_HanTra);
    END IF;
    
    -- 2000 VND/ngày
    v_PhiPhat := v_SoNgayTre * 2000;
    
    RETURN v_PhiPhat;
END;
$$ LANGUAGE plpgsql;

-- Function 3: Thống kê hoạt động theo tháng
CREATE OR REPLACE FUNCTION fn_ThongKeThang(p_Nam INTEGER, p_Thang INTEGER)
RETURNS TABLE(
    TongPhieuMuon BIGINT,
    TongDaTra BIGINT,
    TongDangMuon BIGINT,
    TongQuaHan BIGINT,
    TongNguoiMuon BIGINT
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        COUNT(*) AS TongPhieuMuon,
        COUNT(CASE WHEN TrangThai = 'DA_TRA' THEN 1 END) AS TongDaTra,
        COUNT(CASE WHEN TrangThai = 'DANG_MUON' THEN 1 END) AS TongDangMuon,
        COUNT(CASE WHEN TrangThai = 'QUA_HAN' THEN 1 END) AS TongQuaHan,
        COUNT(DISTINCT MaSinhVien) AS TongNguoiMuon
    FROM PhieuMuon
    WHERE EXTRACT(YEAR FROM NgayMuon) = p_Nam
      AND EXTRACT(MONTH FROM NgayMuon) = p_Thang;
END;
$$ LANGUAGE plpgsql;

-- ============================================================
-- STORED PROCEDURES
-- ============================================================

-- Procedure 1: Tạo phiếu mượn
CREATE OR REPLACE PROCEDURE sp_TaoPhieuMuon(
    p_MaSinhVien    VARCHAR(20),
    p_MaTaiLieu     VARCHAR(20),
    p_SoNgayMuon    INTEGER DEFAULT 14,
    OUT p_KetQua    TEXT,
    OUT p_MaPhieu   INTEGER
)
AS $$
DECLARE
    v_TrangThaiTL VARCHAR(20);
    v_CoTheMuon BOOLEAN;
    v_LyDo TEXT;
BEGIN
    p_MaPhieu := -1;
    
    -- Kiểm tra điều kiện mượn
    SELECT CoTheMuon, LyDo INTO v_CoTheMuon, v_LyDo
    FROM fn_KiemTraMuonSach(p_MaSinhVien);
    
    IF NOT v_CoTheMuon THEN
        p_KetQua := 'THAT_BAI: ' || v_LyDo;
        RETURN;
    END IF;
    
    -- Kiểm tra trạng thái tài liệu
    SELECT TrangThai INTO v_TrangThaiTL 
    FROM TaiLieu WHERE MaTaiLieu = p_MaTaiLieu;
    
    IF v_TrangThaiTL IS NULL THEN
        p_KetQua := 'THAT_BAI: Tài liệu không tồn tại';
        RETURN;
    END IF;
    
    IF v_TrangThaiTL != 'SAN_SANG' THEN
        p_KetQua := 'THAT_BAI: Tài liệu hiện không sẵn sàng để mượn (Trạng thái: ' || v_TrangThaiTL || ')';
        RETURN;
    END IF;
    
    -- Tạo phiếu mượn
    INSERT INTO PhieuMuon (MaSinhVien, MaTaiLieu, NgayMuon, HanTra)
    VALUES (p_MaSinhVien, p_MaTaiLieu, CURRENT_DATE, CURRENT_DATE + p_SoNgayMuon)
    RETURNING MaPhieu INTO p_MaPhieu;
    
    -- Cập nhật trạng thái tài liệu
    UPDATE TaiLieu SET TrangThai = 'DANG_MUON' WHERE MaTaiLieu = p_MaTaiLieu;
    
    p_KetQua := 'THANH_CONG: Tạo phiếu mượn #' || p_MaPhieu || ' thành công';
END;
$$ LANGUAGE plpgsql;

-- Procedure 2: Trả tài liệu
CREATE OR REPLACE PROCEDURE sp_TraTaiLieu(
    p_MaPhieu   INTEGER,
    p_GhiChu    TEXT DEFAULT NULL,
    OUT p_KetQua TEXT,
    OUT p_PhiPhat NUMERIC
)
AS $$
DECLARE
    v_MaTaiLieu VARCHAR(20);
    v_TrangThai VARCHAR(20);
    v_HanTra DATE;
BEGIN
    -- Kiểm tra phiếu mượn
    SELECT MaTaiLieu, TrangThai, HanTra 
    INTO v_MaTaiLieu, v_TrangThai, v_HanTra
    FROM PhieuMuon WHERE MaPhieu = p_MaPhieu;
    
    IF v_MaTaiLieu IS NULL THEN
        p_KetQua := 'THAT_BAI: Phiếu mượn không tồn tại';
        p_PhiPhat := 0;
        RETURN;
    END IF;
    
    IF v_TrangThai = 'DA_TRA' THEN
        p_KetQua := 'THAT_BAI: Tài liệu đã được trả rồi';
        p_PhiPhat := 0;
        RETURN;
    END IF;
    
    -- Tính phí phạt
    p_PhiPhat := fn_TinhPhiPhat(p_MaPhieu);
    
    -- Cập nhật phiếu mượn
    UPDATE PhieuMuon 
    SET NgayTraThucTe = CURRENT_DATE,
        TrangThai = 'DA_TRA',
        GhiChu = COALESCE(p_GhiChu, GhiChu)
    WHERE MaPhieu = p_MaPhieu;
    
    -- Cập nhật trạng thái tài liệu
    UPDATE TaiLieu SET TrangThai = 'SAN_SANG' WHERE MaTaiLieu = v_MaTaiLieu;
    
    IF p_PhiPhat > 0 THEN
        p_KetQua := 'THANH_CONG: Đã trả tài liệu. Phí phạt trễ hạn: ' || p_PhiPhat || ' VND';
    ELSE
        p_KetQua := 'THANH_CONG: Đã trả tài liệu đúng hạn';
    END IF;
END;
$$ LANGUAGE plpgsql;

-- Procedure 3: Gia hạn phiếu mượn
CREATE OR REPLACE PROCEDURE sp_GiaHan(
    p_MaPhieu   INTEGER,
    p_SoNgay    INTEGER DEFAULT 7,
    OUT p_KetQua TEXT
)
AS $$
DECLARE
    v_SoLanGiaHan INTEGER;
    v_TrangThai VARCHAR(20);
    v_HanTraMoi DATE;
BEGIN
    SELECT SoLanGiaHan, TrangThai, HanTra 
    INTO v_SoLanGiaHan, v_TrangThai, v_HanTraMoi
    FROM PhieuMuon WHERE MaPhieu = p_MaPhieu;
    
    IF v_TrangThai IS NULL THEN
        p_KetQua := 'THAT_BAI: Phiếu mượn không tồn tại';
        RETURN;
    END IF;
    
    IF v_TrangThai != 'DANG_MUON' THEN
        p_KetQua := 'THAT_BAI: Phiếu mượn không ở trạng thái đang mượn';
        RETURN;
    END IF;
    
    IF v_SoLanGiaHan >= 3 THEN
        p_KetQua := 'THAT_BAI: Đã đạt giới hạn gia hạn tối đa (3 lần)';
        RETURN;
    END IF;
    
    -- Cập nhật gia hạn
    UPDATE PhieuMuon 
    SET HanTra = HanTra + p_SoNgay,
        SoLanGiaHan = SoLanGiaHan + 1
    WHERE MaPhieu = p_MaPhieu
    RETURNING HanTra INTO v_HanTraMoi;
    
    p_KetQua := 'THANH_CONG: Gia hạn thành công đến ' || v_HanTraMoi;
END;
$$ LANGUAGE plpgsql;

-- ============================================================
-- TRIGGERS
-- ============================================================

-- Trigger 1: Tự động cập nhật trạng thái QUA_HAN
CREATE OR REPLACE FUNCTION fn_trigger_CapNhatQuaHan()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.TrangThai = 'DANG_MUON' AND CURRENT_DATE > NEW.HanTra THEN
        NEW.TrangThai := 'QUA_HAN';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE TRIGGER trg_CapNhatQuaHan
BEFORE UPDATE ON PhieuMuon
FOR EACH ROW EXECUTE FUNCTION fn_trigger_CapNhatQuaHan();

-- Trigger 2: Tự động tạo thẻ thư viện khi thêm người dùng
CREATE OR REPLACE FUNCTION fn_trigger_TaoTheTV()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.VaiTro IN ('SINH_VIEN', 'GIANG_VIEN') THEN
        INSERT INTO TheTheVien (MaSinhVien, NgayCap, NgayHetHan, TrangThai)
        VALUES (NEW.MaSinhVien, CURRENT_DATE, CURRENT_DATE + INTERVAL '4 years', 'HOAT_DONG');
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE TRIGGER trg_TaoTheTV
AFTER INSERT ON NguoiDung
FOR EACH ROW EXECUTE FUNCTION fn_trigger_TaoTheTV();

-- Trigger 3: Kiểm tra ràng buộc khi tạo phiếu mượn - tài liệu chỉ có 1 phiếu mượn active
CREATE OR REPLACE FUNCTION fn_trigger_KiemTraPhieu()
RETURNS TRIGGER AS $$
DECLARE
    v_Count INTEGER;
BEGIN
    SELECT COUNT(*) INTO v_Count
    FROM PhieuMuon
    WHERE MaTaiLieu = NEW.MaTaiLieu
      AND TrangThai IN ('DANG_MUON', 'QUA_HAN')
      AND MaPhieu != COALESCE(NEW.MaPhieu, -1);
    
    IF v_Count > 0 THEN
        RAISE EXCEPTION 'Tài liệu % đang được mượn bởi người khác', NEW.MaTaiLieu;
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE TRIGGER trg_KiemTraPhieu
BEFORE INSERT ON PhieuMuon
FOR EACH ROW EXECUTE FUNCTION fn_trigger_KiemTraPhieu();

-- Trigger 4: Log lịch sử khi khóa tài khoản
CREATE TABLE IF NOT EXISTS LichSuThayDoi (
    MaLog       SERIAL          PRIMARY KEY,
    BangThayDoi VARCHAR(50),
    MaBanGhi    VARCHAR(50),
    HanhDong    VARCHAR(50),
    NoiDung     TEXT,
    ThoiGian    TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE OR REPLACE FUNCTION fn_trigger_LogTaiKhoan()
RETURNS TRIGGER AS $$
BEGIN
    IF OLD.TrangThai != NEW.TrangThai THEN
        INSERT INTO LichSuThayDoi (BangThayDoi, MaBanGhi, HanhDong, NoiDung)
        VALUES ('NguoiDung', NEW.MaSinhVien, 'THAY_DOI_TRANG_THAI',
                'Từ ' || OLD.TrangThai || ' → ' || NEW.TrangThai);
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE TRIGGER trg_LogTaiKhoan
AFTER UPDATE ON NguoiDung
FOR EACH ROW EXECUTE FUNCTION fn_trigger_LogTaiKhoan();

-- ============================================================
-- PHÂN QUYỀN (ROLES)
-- ============================================================

-- Tạo các role
DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'role_quan_tri') THEN
        CREATE ROLE role_quan_tri;
    END IF;
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'role_thu_thu') THEN
        CREATE ROLE role_thu_thu;
    END IF;
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'role_ban_doc') THEN
        CREATE ROLE role_ban_doc;
    END IF;
END$$;

-- Quyền Quản trị viên: Toàn quyền
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO role_quan_tri;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO role_quan_tri;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO role_quan_tri;

-- Quyền Thủ thư: Quản lý mượn trả
GRANT SELECT, INSERT, UPDATE ON PhieuMuon TO role_thu_thu;
GRANT SELECT, UPDATE ON TaiLieu TO role_thu_thu;
GRANT SELECT ON NguoiDung TO role_thu_thu;
GRANT SELECT ON TheTheVien TO role_thu_thu;
GRANT SELECT ON v_PhieuMuonChiTiet TO role_thu_thu;
GRANT SELECT ON v_DanhSachViFam TO role_thu_thu;
GRANT SELECT ON v_ThongKeTaiLieu TO role_thu_thu;
GRANT EXECUTE ON PROCEDURE sp_TaoPhieuMuon TO role_thu_thu;
GRANT EXECUTE ON PROCEDURE sp_TraTaiLieu TO role_thu_thu;
GRANT EXECUTE ON PROCEDURE sp_GiaHan TO role_thu_thu;

-- Quyền Bạn đọc: Chỉ xem
GRANT SELECT ON TaiLieu TO role_ban_doc;
GRANT SELECT ON v_ThongKeTaiLieu TO role_ban_doc;
GRANT EXECUTE ON FUNCTION fn_KiemTraMuonSach TO role_ban_doc;

-- ============================================================
-- DỮ LIỆU MẪU
-- ============================================================

-- Thêm quản trị viên
INSERT INTO NguoiDung (MaSinhVien, TenDangNhap, MatKhau, HoTen, SoDienThoai, Email, VaiTro)
VALUES 
('ADMIN001', 'admin', crypt('admin123', gen_salt('bf')), 'Quản Trị Viên', '0900000000', 'admin@library.edu.vn', 'QUAN_TRI'),
('GV001', 'nguyenvana', crypt('123456', gen_salt('bf')), 'Nguyễn Văn A', '0901234567', 'nguyenvana@edu.vn', 'GIANG_VIEN'),
('SV2021001', 'tranb', crypt('123456', gen_salt('bf')), 'Trần Thị B', '0912345678', 'tranb@student.edu.vn', 'SINH_VIEN'),
('SV2021002', 'lehc', crypt('123456', gen_salt('bf')), 'Lê Hoàng C', '0923456789', 'lehc@student.edu.vn', 'SINH_VIEN'),
('SV2022001', 'phamd', crypt('123456', gen_salt('bf')), 'Phạm Minh D', '0934567890', 'phamd@student.edu.vn', 'SINH_VIEN'),
('SV2022002', 'voe', crypt('123456', gen_salt('bf')), 'Võ Thị E', '0945678901', 'voe@student.edu.vn', 'SINH_VIEN')
ON CONFLICT DO NOTHING;

-- Thêm tài liệu mẫu
INSERT INTO TaiLieu (MaTaiLieu, TenTaiLieu, TacGia, NhaXuatBan, NamXuatBan, LoaiTaiLieu, MoTa)
VALUES
('TL001', 'Cơ sở dữ liệu - Lý thuyết và thực hành', 'Nguyễn Gia Tuệ', 'NXB Giáo Dục', 2020, 'GIAO_TRINH', 'Giáo trình cơ sở dữ liệu đại học'),
('TL002', 'Lập trình Java cơ bản', 'Trần Đình Quế', 'NXB Thống Kê', 2021, 'SACH', 'Nhập môn lập trình Java'),
('TL003', 'Trí tuệ nhân tạo và Machine Learning', 'Đinh Điền', 'NXB KH&KT', 2022, 'SACH', 'AI và ML căn bản'),
('TL004', 'Mạng máy tính', 'Andrew Tanenbaum', 'Pearson', 2019, 'GIAO_TRINH', 'Computer Networks 6th edition'),
('TL005', 'Giải tích 1', 'Nguyễn Đình Trí', 'NXB Giáo Dục', 2018, 'GIAO_TRINH', 'Giải tích toán học'),
('TL006', 'Design Patterns', 'Gang of Four', 'Addison-Wesley', 2020, 'SACH', 'Elements of Reusable OO Software'),
('TL007', 'Python cho khoa học dữ liệu', 'Jake VanderPlas', 'O''Reilly', 2021, 'SACH', 'Python Data Science Handbook'),
('TL008', 'Luận văn tốt nghiệp: Hệ thống quản lý kho', 'Nguyễn Minh Khoa', 'ĐH Bách Khoa', 2023, 'LUAN_VAN', 'Luận văn tốt nghiệp 2023'),
('TL009', 'Tap chí Khoa học Máy tính số 45', 'Nhiều tác giả', 'Viện CNTT', 2022, 'TAP_CHI', 'Tạp chí chuyên ngành'),
('TL010', 'Hệ điều hành', 'Silberschatz', 'Wiley', 2020, 'GIAO_TRINH', 'Operating System Concepts')
ON CONFLICT DO NOTHING;

-- Thêm phiếu mượn mẫu
INSERT INTO PhieuMuon (MaSinhVien, MaTaiLieu, NgayMuon, HanTra, NgayTraThucTe, TrangThai)
VALUES
('SV2021001', 'TL001', CURRENT_DATE - 20, CURRENT_DATE - 6, CURRENT_DATE - 7, 'DA_TRA'),
('SV2021001', 'TL002', CURRENT_DATE - 10, CURRENT_DATE + 4, NULL, 'DANG_MUON'),
('SV2021002', 'TL003', CURRENT_DATE - 30, CURRENT_DATE - 16, CURRENT_DATE - 10, 'DA_TRA'),
('SV2022001', 'TL004', CURRENT_DATE - 5, CURRENT_DATE + 9, NULL, 'DANG_MUON'),
('SV2022002', 'TL006', CURRENT_DATE - 25, CURRENT_DATE - 11, NULL, 'QUA_HAN'),
('GV001', 'TL007', CURRENT_DATE - 3, CURRENT_DATE + 11, NULL, 'DANG_MUON')
ON CONFLICT DO NOTHING;

-- Cập nhật trạng thái tài liệu đang mượn
UPDATE TaiLieu SET TrangThai = 'DANG_MUON' WHERE MaTaiLieu IN (
    SELECT DISTINCT MaTaiLieu FROM PhieuMuon WHERE TrangThai IN ('DANG_MUON', 'QUA_HAN')
);
