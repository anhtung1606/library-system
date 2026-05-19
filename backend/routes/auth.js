const express = require('express');
const router = express.Router();
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const db = require('../db');
const { authMiddleware } = require('../middleware/auth');

const JWT_SECRET = process.env.JWT_SECRET || 'library_secret_key_2024';

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const { tenDangNhap, matKhau } = req.body;
    if (!tenDangNhap || !matKhau) {
      return res.status(400).json({ success: false, message: 'Vui lòng nhập đầy đủ thông tin' });
    }

    const result = await db.query(
      'SELECT * FROM NguoiDung WHERE TenDangNhap = $1',
      [tenDangNhap]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({ success: false, message: 'Tên đăng nhập hoặc mật khẩu không đúng' });
    }

    const user = result.rows[0];
    
    if (user.trangthai === 'BI_KHOA') {
      return res.status(403).json({ success: false, message: 'Tài khoản đang bị khóa' });
    }

    // Support both bcrypt and plain (for demo)
    let validPassword = false;
    try {
      validPassword = await bcrypt.compare(matKhau, user.matkhau);
    } catch {
      validPassword = (matKhau === user.matkhau);
    }
    
    // Also try pgcrypto-style check
    if (!validPassword) {
      const checkResult = await db.query(
        "SELECT (MatKhau = crypt($1, MatKhau)) AS valid FROM NguoiDung WHERE MaSinhVien = $2",
        [matKhau, user.masinhvien]
      );
      validPassword = checkResult.rows[0]?.valid;
    }

    if (!validPassword) {
      return res.status(401).json({ success: false, message: 'Tên đăng nhập hoặc mật khẩu không đúng' });
    }

    const token = jwt.sign(
      { maSinhVien: user.masinhvien, tenDangNhap: user.tendangnhap, vaiTro: user.vaitro },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    res.json({
      success: true,
      token,
      user: {
        maSinhVien: user.masinhvien,
        hoTen: user.hoten,
        email: user.email,
        vaiTro: user.vaitro,
        trangThai: user.trangthai
      }
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Lỗi đăng nhập', error: err.message });
  }
});

// GET /api/auth/me
router.get('/me', authMiddleware, async (req, res) => {
  try {
    const result = await db.query(
      `SELECT nd.*, ttv.TrangThai as TrangThaiThe, ttv.NgayHetHan,
        (SELECT COUNT(*) FROM PhieuMuon WHERE MaSinhVien = nd.MaSinhVien AND TrangThai = 'DANG_MUON') as SoSachDangMuon
       FROM NguoiDung nd
       LEFT JOIN TheTheVien ttv ON nd.MaSinhVien = ttv.MaSinhVien
       WHERE nd.MaSinhVien = $1`,
      [req.user.maSinhVien]
    );
    
    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy người dùng' });
    }
    
    const u = result.rows[0];
    res.json({
      success: true,
      user: {
        maSinhVien: u.masinhvien,
        hoTen: u.hoten,
        email: u.email,
        soDienThoai: u.sodienthoai,
        vaiTro: u.vaitro,
        trangThai: u.trangthai,
        trangThaiThe: u.trangthaithe,
        ngayHetHan: u.ngayhethan,
        soSachDangMuon: u.sosachdangmuon
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/auth/change-password
router.post('/change-password', authMiddleware, async (req, res) => {
  try {
    const { matKhauCu, matKhauMoi } = req.body;
    
    const checkResult = await db.query(
      "SELECT (MatKhau = crypt($1, MatKhau)) AS valid FROM NguoiDung WHERE MaSinhVien = $2",
      [matKhauCu, req.user.maSinhVien]
    );
    
    if (!checkResult.rows[0]?.valid) {
      return res.status(400).json({ success: false, message: 'Mật khẩu cũ không đúng' });
    }
    
    await db.query(
      "UPDATE NguoiDung SET MatKhau = crypt($1, gen_salt('bf')) WHERE MaSinhVien = $2",
      [matKhauMoi, req.user.maSinhVien]
    );
    
    res.json({ success: true, message: 'Đổi mật khẩu thành công' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
