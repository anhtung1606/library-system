const express = require('express');
const router = express.Router();
const db = require('../db');
const { authMiddleware, adminOnly } = require('../middleware/auth');

// GET /api/reports/dashboard - Tổng quan dashboard
router.get('/dashboard', authMiddleware, async (req, res) => {
  try {
    const [totalDocs, totalUsers, totalLoans, activeLoans, violations] = await Promise.all([
      db.query("SELECT COUNT(*) as count FROM TaiLieu WHERE TrangThai != 'DA_XOA'"),
      db.query("SELECT COUNT(*) as count FROM NguoiDung WHERE VaiTro != 'QUAN_TRI'"),
      db.query('SELECT COUNT(*) as count FROM PhieuMuon'),
      db.query("SELECT COUNT(*) as count FROM PhieuMuon WHERE TrangThai = 'DANG_MUON'"),
      db.query('SELECT COUNT(*) as count FROM v_DanhSachViFam'),
    ]);
    
    // Thống kê 6 tháng gần nhất
    const monthlyStats = await db.query(`
      SELECT 
        TO_CHAR(NgayMuon, 'MM/YYYY') as thang,
        COUNT(*) as tong_muon,
        COUNT(CASE WHEN TrangThai = 'DA_TRA' THEN 1 END) as da_tra
      FROM PhieuMuon
      WHERE NgayMuon >= CURRENT_DATE - INTERVAL '6 months'
      GROUP BY TO_CHAR(NgayMuon, 'MM/YYYY'), DATE_TRUNC('month', NgayMuon)
      ORDER BY DATE_TRUNC('month', NgayMuon)
    `);
    
    // Top tài liệu được mượn nhiều
    const topDocs = await db.query(`
      SELECT MaTaiLieu, TenTaiLieu, TacGia, TongLuotMuon 
      FROM v_ThongKeTaiLieu 
      ORDER BY TongLuotMuon DESC LIMIT 5
    `);
    
    res.json({
      success: true,
      data: {
        tongTaiLieu: parseInt(totalDocs.rows[0].count),
        tongNguoiDung: parseInt(totalUsers.rows[0].count),
        tongPhieuMuon: parseInt(totalLoans.rows[0].count),
        dangMuon: parseInt(activeLoans.rows[0].count),
        viFam: parseInt(violations.rows[0].count),
        thongKeThang: monthlyStats.rows,
        topTaiLieu: topDocs.rows
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/reports/monthly - Thống kê theo tháng (dùng Function CSDL)
router.get('/monthly', authMiddleware, adminOnly, async (req, res) => {
  try {
    const { nam = new Date().getFullYear(), thang = new Date().getMonth() + 1 } = req.query;
    const result = await db.query('SELECT * FROM fn_ThongKeThang($1, $2)', [nam, thang]);
    res.json({ success: true, data: result.rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/reports/violations - Báo cáo vi phạm
router.get('/violations', authMiddleware, adminOnly, async (req, res) => {
  try {
    const result = await db.query('SELECT * FROM v_DanhSachViFam ORDER BY SoNgayTre DESC');
    res.json({ success: true, data: result.rows, total: result.rows.length });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/reports/documents - Thống kê tài liệu
router.get('/documents', authMiddleware, adminOnly, async (req, res) => {
  try {
    const result = await db.query('SELECT * FROM v_ThongKeTaiLieu ORDER BY TongLuotMuon DESC');
    
    const byType = await db.query(`
      SELECT LoaiTaiLieu, COUNT(*) as SoLuong, SUM(TongLuotMuon) as TongMuon
      FROM v_ThongKeTaiLieu
      GROUP BY LoaiTaiLieu
    `);
    
    res.json({ success: true, data: result.rows, thongKeLoai: byType.rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/reports/logs - Lịch sử thay đổi (Trigger logs)
router.get('/logs', authMiddleware, adminOnly, async (req, res) => {
  try {
    const result = await db.query(
      'SELECT * FROM LichSuThayDoi ORDER BY ThoiGian DESC LIMIT 50'
    );
    res.json({ success: true, data: result.rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
