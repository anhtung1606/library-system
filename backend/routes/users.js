const express = require('express');
const router = express.Router();
const db = require('../db');
const { authMiddleware, adminOnly } = require('../middleware/auth');

// GET /api/users - Danh sách người dùng (admin)
router.get('/', authMiddleware, adminOnly, async (req, res) => {
  try {
    const { search, trangThai, vaiTro, page = 1, limit = 10 } = req.query;
    const offset = (page - 1) * limit;
    
    let query = `SELECT nd.*, ttv.TrangThai as TrangThaiThe, ttv.NgayHetHan,
      COUNT(pm.MaPhieu) OVER (PARTITION BY nd.MaSinhVien) as TongMuon
      FROM NguoiDung nd
      LEFT JOIN TheTheVien ttv ON nd.MaSinhVien = ttv.MaSinhVien
      LEFT JOIN PhieuMuon pm ON nd.MaSinhVien = pm.MaSinhVien
      WHERE 1=1`;
    const params = [];
    let pIdx = 1;
    
    if (search) {
      query += ` AND (nd.HoTen ILIKE $${pIdx} OR nd.MaSinhVien ILIKE $${pIdx} OR nd.Email ILIKE $${pIdx})`;
      params.push(`%${search}%`); pIdx++;
    }
    if (trangThai) { query += ` AND nd.TrangThai = $${pIdx}`; params.push(trangThai); pIdx++; }
    if (vaiTro) { query += ` AND nd.VaiTro = $${pIdx}`; params.push(vaiTro); pIdx++; }
    
    query += ` GROUP BY nd.MaSinhVien, ttv.TrangThai, ttv.NgayHetHan ORDER BY nd.NgayTao DESC LIMIT $${pIdx} OFFSET $${pIdx+1}`;
    params.push(limit, offset);
    
    const result = await db.query(query, params);
    
    const countResult = await db.query('SELECT COUNT(*) FROM NguoiDung');
    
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

// GET /api/users/:id
router.get('/:id', authMiddleware, async (req, res) => {
  try {
    const result = await db.query(
      `SELECT nd.*, ttv.TrangThai as TrangThaiThe, ttv.NgayHetHan, ttv.NgayCap
       FROM NguoiDung nd
       LEFT JOIN TheTheVien ttv ON nd.MaSinhVien = ttv.MaSinhVien
       WHERE nd.MaSinhVien = $1`,
      [req.params.id]
    );
    
    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy người dùng' });
    }
    
    const loans = await db.query(
      `SELECT pm.*, tl.TenTaiLieu FROM PhieuMuon pm 
       JOIN TaiLieu tl ON pm.MaTaiLieu = tl.MaTaiLieu
       WHERE pm.MaSinhVien = $1 ORDER BY pm.NgayMuon DESC LIMIT 10`,
      [req.params.id]
    );
    
    res.json({ success: true, data: result.rows[0], lichSuMuon: loans.rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/users - Thêm người dùng mới (admin)
router.post('/', authMiddleware, adminOnly, async (req, res) => {
  try {
    const { maSinhVien, tenDangNhap, matKhau, hoTen, soDienThoai, email, vaiTro } = req.body;
    
    if (!maSinhVien || !tenDangNhap || !matKhau || !hoTen) {
      return res.status(400).json({ success: false, message: 'Thiếu thông tin bắt buộc' });
    }
    
    await db.query(
      `INSERT INTO NguoiDung (MaSinhVien, TenDangNhap, MatKhau, HoTen, SoDienThoai, Email, VaiTro)
       VALUES ($1, $2, crypt($3, gen_salt('bf')), $4, $5, $6, $7)`,
      [maSinhVien, tenDangNhap, matKhau, hoTen, soDienThoai, email, vaiTro || 'SINH_VIEN']
    );
    
    res.status(201).json({ success: true, message: 'Tạo tài khoản thành công' });
  } catch (err) {
    if (err.code === '23505') {
      res.status(409).json({ success: false, message: 'Mã sinh viên hoặc tên đăng nhập đã tồn tại' });
    } else {
      res.status(500).json({ success: false, message: err.message });
    }
  }
});

// PUT /api/users/:id - Cập nhật người dùng
router.put('/:id', authMiddleware, adminOnly, async (req, res) => {
  try {
    const { hoTen, soDienThoai, email, trangThai, vaiTro } = req.body;
    
    await db.query(
      `UPDATE NguoiDung SET HoTen=$1, SoDienThoai=$2, Email=$3, TrangThai=$4, VaiTro=$5
       WHERE MaSinhVien=$6`,
      [hoTen, soDienThoai, email, trangThai, vaiTro, req.params.id]
    );
    
    res.json({ success: true, message: 'Cập nhật thành công' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// PATCH /api/users/:id/status - Khóa/mở khóa tài khoản
router.patch('/:id/status', authMiddleware, adminOnly, async (req, res) => {
  try {
    const { trangThai } = req.body;
    await db.query('UPDATE NguoiDung SET TrangThai=$1 WHERE MaSinhVien=$2', [trangThai, req.params.id]);
    res.json({ success: true, message: `Đã cập nhật trạng thái thành ${trangThai}` });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/users/:id/check - Kiểm tra điều kiện mượn (dùng Function CSDL)
router.get('/:id/check', authMiddleware, async (req, res) => {
  try {
    const result = await db.query('SELECT * FROM fn_KiemTraMuonSach($1)', [req.params.id]);
    res.json({ success: true, data: result.rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
