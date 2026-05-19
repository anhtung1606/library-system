const express = require('express');
const router = express.Router();
const db = require('../db');
const { authMiddleware, adminOnly } = require('../middleware/auth');

// GET /api/documents - Danh sách tài liệu
router.get('/', authMiddleware, async (req, res) => {
  try {
    const { search, loai, trangThai, page = 1, limit = 10 } = req.query;
    const offset = (page - 1) * limit;
    
    let query = 'SELECT * FROM v_ThongKeTaiLieu WHERE 1=1';
    const params = [];
    let pIdx = 1;
    
    if (search) {
      query += ` AND (TenTaiLieu ILIKE $${pIdx} OR TacGia ILIKE $${pIdx} OR MaTaiLieu ILIKE $${pIdx})`;
      params.push(`%${search}%`); pIdx++;
    }
    if (loai) { query += ` AND LoaiTaiLieu = $${pIdx}`; params.push(loai); pIdx++; }
    if (trangThai) { query += ` AND TrangThai = $${pIdx}`; params.push(trangThai); pIdx++; }
    
    const countQuery = query.replace('SELECT *', 'SELECT COUNT(*)');
    const countResult = await db.query(countQuery, params);
    
    query += ` ORDER BY TongLuotMuon DESC LIMIT $${pIdx} OFFSET $${pIdx+1}`;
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

// GET /api/documents/:id
router.get('/:id', authMiddleware, async (req, res) => {
  try {
    const result = await db.query(
      'SELECT * FROM v_ThongKeTaiLieu WHERE MaTaiLieu = $1',
      [req.params.id]
    );
    
    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy tài liệu' });
    }
    
    // Lịch sử mượn gần đây
    const history = await db.query(
      `SELECT pm.MaPhieu, nd.HoTen, pm.NgayMuon, pm.HanTra, pm.NgayTraThucTe, pm.TrangThai
       FROM PhieuMuon pm JOIN NguoiDung nd ON pm.MaSinhVien = nd.MaSinhVien
       WHERE pm.MaTaiLieu = $1 ORDER BY pm.NgayMuon DESC LIMIT 5`,
      [req.params.id]
    );
    
    res.json({ success: true, data: result.rows[0], lichSuMuon: history.rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/documents - Thêm tài liệu (admin)
router.post('/', authMiddleware, adminOnly, async (req, res) => {
  try {
    const { maTaiLieu, tenTaiLieu, tacGia, nhaXuatBan, namXuatBan, loaiTaiLieu, moTa } = req.body;
    
    if (!maTaiLieu || !tenTaiLieu) {
      return res.status(400).json({ success: false, message: 'Thiếu mã và tên tài liệu' });
    }
    
    await db.query(
      `INSERT INTO TaiLieu (MaTaiLieu, TenTaiLieu, TacGia, NhaXuatBan, NamXuatBan, LoaiTaiLieu, MoTa)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [maTaiLieu, tenTaiLieu, tacGia, nhaXuatBan, namXuatBan, loaiTaiLieu || 'SACH', moTa]
    );
    
    res.status(201).json({ success: true, message: 'Thêm tài liệu thành công' });
  } catch (err) {
    if (err.code === '23505') {
      res.status(409).json({ success: false, message: 'Mã tài liệu đã tồn tại' });
    } else {
      res.status(500).json({ success: false, message: err.message });
    }
  }
});

// PUT /api/documents/:id - Cập nhật tài liệu
router.put('/:id', authMiddleware, adminOnly, async (req, res) => {
  try {
    const { tenTaiLieu, tacGia, nhaXuatBan, namXuatBan, loaiTaiLieu, trangThai, moTa } = req.body;
    
    await db.query(
      `UPDATE TaiLieu SET TenTaiLieu=$1, TacGia=$2, NhaXuatBan=$3, NamXuatBan=$4,
       LoaiTaiLieu=$5, TrangThai=$6, MoTa=$7 WHERE MaTaiLieu=$8`,
      [tenTaiLieu, tacGia, nhaXuatBan, namXuatBan, loaiTaiLieu, trangThai, moTa, req.params.id]
    );
    
    res.json({ success: true, message: 'Cập nhật tài liệu thành công' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// DELETE /api/documents/:id - Xóa mềm tài liệu
router.delete('/:id', authMiddleware, adminOnly, async (req, res) => {
  try {
    const check = await db.query(
      "SELECT COUNT(*) FROM PhieuMuon WHERE MaTaiLieu = $1 AND TrangThai IN ('DANG_MUON', 'QUA_HAN')",
      [req.params.id]
    );
    
    if (parseInt(check.rows[0].count) > 0) {
      return res.status(409).json({ success: false, message: 'Không thể xóa tài liệu đang được mượn' });
    }
    
    await db.query("UPDATE TaiLieu SET TrangThai = 'DA_XOA' WHERE MaTaiLieu = $1", [req.params.id]);
    res.json({ success: true, message: 'Đã xóa tài liệu' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
