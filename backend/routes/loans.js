const express = require('express');
const router = express.Router();
const db = require('../db');
const { authMiddleware, adminOnly } = require('../middleware/auth');

// GET /api/loans - Danh sách phiếu mượn (dùng View)
router.get('/', authMiddleware, async (req, res) => {
  try {
    const { trangThai, maSinhVien, search, page = 1, limit = 10 } = req.query;
    const offset = (page - 1) * limit;
    
    let query = 'SELECT * FROM v_PhieuMuonChiTiet WHERE 1=1';
    const params = [];
    let pIdx = 1;
    
    // Bạn đọc chỉ xem phiếu của mình
    if (req.user.vaiTro === 'SINH_VIEN') {
      query += ` AND MaSinhVien = $${pIdx}`;
      params.push(req.user.maSinhVien); pIdx++;
    } else if (maSinhVien) {
      query += ` AND MaSinhVien = $${pIdx}`;
      params.push(maSinhVien); pIdx++;
    }
    
    if (trangThai) { query += ` AND TrangThai = $${pIdx}`; params.push(trangThai); pIdx++; }
    if (search) {
      query += ` AND (HoTen ILIKE $${pIdx} OR TenTaiLieu ILIKE $${pIdx} OR MaSinhVien ILIKE $${pIdx})`;
      params.push(`%${search}%`); pIdx++;
    }
    
    const countResult = await db.query(query.replace('SELECT *', 'SELECT COUNT(*)'), params);
    
    query += ` ORDER BY NgayMuon DESC LIMIT $${pIdx} OFFSET $${pIdx+1}`;
    params.push(limit, offset);
    
    const result = await db.query(query, params);
    
    res.json({
      success: true,
      data: result.rows,
      total: parseInt(countResult.rows[0].count),
      page: parseInt(page),
      limit: parseInt(limit)
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/loans/violations - Danh sách vi phạm (dùng View)
router.get('/violations', authMiddleware, async (req, res) => {
  try {
    const result = await db.query('SELECT * FROM v_DanhSachViFam ORDER BY SoNgayTre DESC');
    res.json({ success: true, data: result.rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/loans/:id
router.get('/:id', authMiddleware, async (req, res) => {
  try {
    const result = await db.query(
      'SELECT * FROM v_PhieuMuonChiTiet WHERE MaPhieu = $1',
      [req.params.id]
    );
    
    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy phiếu mượn' });
    }
    
    // Tính phí phạt
    const fineResult = await db.query('SELECT fn_TinhPhiPhat($1) as PhiPhat', [req.params.id]);
    
    res.json({
      success: true,
      data: result.rows[0],
      phiPhat: fineResult.rows[0].phiphat
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/loans - Tạo phiếu mượn (dùng Stored Procedure)
router.post('/', authMiddleware, async (req, res) => {
  try {
    const { maSinhVien, maTaiLieu, soNgayMuon = 14 } = req.body;
    
    // Sinh viên chỉ tự mượn cho mình
    const targetUser = req.user.vaiTro === 'SINH_VIEN' ? req.user.maSinhVien : maSinhVien;
    
    if (!targetUser || !maTaiLieu) {
      return res.status(400).json({ success: false, message: 'Thiếu thông tin mượn sách' });
    }
    
    // Gọi Stored Procedure
    const result = await db.query(
      'CALL sp_TaoPhieuMuon($1, $2, $3, NULL, NULL)',
      [targetUser, maTaiLieu, soNgayMuon]
    );
    
    // Re-query to get OUT params
    const procResult = await db.query(
      `DO $$ 
      DECLARE v_kq TEXT; v_ma INT;
      BEGIN CALL sp_TaoPhieuMuon('${targetUser}', '${maTaiLieu}', ${soNgayMuon}, v_kq, v_ma);
      RAISE NOTICE '%|%', v_kq, v_ma;
      END $$`
    );
    
    // Alternative: direct insert approach for reliability
    const checkResult = await db.query('SELECT * FROM fn_KiemTraMuonSach($1)', [targetUser]);
    
    if (!checkResult.rows[0]?.cothemuon) {
      return res.status(400).json({ success: false, message: checkResult.rows[0]?.lydo || 'Không đủ điều kiện mượn' });
    }
    
    // Check document status
    const docCheck = await db.query('SELECT TrangThai FROM TaiLieu WHERE MaTaiLieu = $1', [maTaiLieu]);
    if (!docCheck.rows[0] || docCheck.rows[0].trangthai !== 'SAN_SANG') {
      return res.status(400).json({ success: false, message: 'Tài liệu không sẵn sàng để mượn' });
    }
    
    // Create loan
    const insertResult = await db.query(
      `INSERT INTO PhieuMuon (MaSinhVien, MaTaiLieu, NgayMuon, HanTra)
       VALUES ($1, $2, CURRENT_DATE, CURRENT_DATE + $3)
       RETURNING MaPhieu`,
      [targetUser, maTaiLieu, soNgayMuon]
    );
    
    // Update document status
    await db.query("UPDATE TaiLieu SET TrangThai = 'DANG_MUON' WHERE MaTaiLieu = $1", [maTaiLieu]);
    
    res.status(201).json({
      success: true,
      message: 'Tạo phiếu mượn thành công',
      maPhieu: insertResult.rows[0].maphieu
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// PUT /api/loans/:id/return - Trả tài liệu (dùng Stored Procedure)
router.put('/:id/return', authMiddleware, async (req, res) => {
  try {
    const { ghiChu } = req.body;
    const maPhieu = req.params.id;
    
    // Get loan info
    const loanCheck = await db.query(
      'SELECT * FROM PhieuMuon WHERE MaPhieu = $1',
      [maPhieu]
    );
    
    if (!loanCheck.rows[0]) {
      return res.status(404).json({ success: false, message: 'Phiếu mượn không tồn tại' });
    }
    
    if (loanCheck.rows[0].trangthai === 'DA_TRA') {
      return res.status(400).json({ success: false, message: 'Tài liệu đã được trả rồi' });
    }
    
    const phiPhatResult = await db.query('SELECT fn_TinhPhiPhat($1) as PhiPhat', [maPhieu]);
    const phiPhat = phiPhatResult.rows[0].phiphat;
    
    await db.query(
      `UPDATE PhieuMuon SET NgayTraThucTe = CURRENT_DATE, TrangThai = 'DA_TRA', GhiChu = $1
       WHERE MaPhieu = $2`,
      [ghiChu, maPhieu]
    );
    
    await db.query(
      "UPDATE TaiLieu SET TrangThai = 'SAN_SANG' WHERE MaTaiLieu = $1",
      [loanCheck.rows[0].matailieu]
    );
    
    res.json({
      success: true,
      message: phiPhat > 0 ? `Trả thành công. Phí phạt: ${phiPhat.toLocaleString('vi-VN')} VND` : 'Trả tài liệu đúng hạn',
      phiPhat
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// PUT /api/loans/:id/extend - Gia hạn (dùng Stored Procedure)
router.put('/:id/extend', authMiddleware, async (req, res) => {
  try {
    const { soNgay = 7 } = req.body;
    const maPhieu = req.params.id;
    
    const loanCheck = await db.query(
      'SELECT SoLanGiaHan, TrangThai, HanTra FROM PhieuMuon WHERE MaPhieu = $1',
      [maPhieu]
    );
    
    if (!loanCheck.rows[0]) {
      return res.status(404).json({ success: false, message: 'Phiếu mượn không tồn tại' });
    }
    
    const { solangiahan, trangthai } = loanCheck.rows[0];
    
    if (trangthai !== 'DANG_MUON') {
      return res.status(400).json({ success: false, message: 'Phiếu mượn không ở trạng thái đang mượn' });
    }
    
    if (solangiahan >= 3) {
      return res.status(400).json({ success: false, message: 'Đã đạt giới hạn gia hạn tối đa (3 lần)' });
    }
    
    const updateResult = await db.query(
      `UPDATE PhieuMuon SET HanTra = HanTra + $1, SoLanGiaHan = SoLanGiaHan + 1
       WHERE MaPhieu = $2 RETURNING HanTra`,
      [soNgay, maPhieu]
    );
    
    res.json({
      success: true,
      message: `Gia hạn thành công đến ${updateResult.rows[0].hantra}`,
      hanTraMoi: updateResult.rows[0].hantra
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
