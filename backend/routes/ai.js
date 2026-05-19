const express = require('express');
const router = express.Router();
const db = require('../db');
const { authMiddleware } = require('../middleware/auth');

// POST /api/ai/chat - Chat với AI
router.post('/chat', authMiddleware, async (req, res) => {
  try {
    const { message, history = [] } = req.body;
    
    if (!message) {
      return res.status(400).json({ success: false, message: 'Thiếu nội dung tin nhắn' });
    }
    
    // Lấy thông tin người dùng và lịch sử mượn để AI có context
    const userInfo = await db.query(
      `SELECT nd.HoTen, nd.VaiTro,
        COUNT(CASE WHEN pm.TrangThai = 'DANG_MUON' THEN 1 END) as SoSachDangMuon,
        COUNT(CASE WHEN pm.TrangThai = 'QUA_HAN' THEN 1 END) as SoQuaHan
       FROM NguoiDung nd
       LEFT JOIN PhieuMuon pm ON nd.MaSinhVien = pm.MaSinhVien
       WHERE nd.MaSinhVien = $1
       GROUP BY nd.HoTen, nd.VaiTro`,
      [req.user.maSinhVien]
    );
    
    const recentLoans = await db.query(
      `SELECT tl.TenTaiLieu, pm.TrangThai, pm.HanTra
       FROM PhieuMuon pm JOIN TaiLieu tl ON pm.MaTaiLieu = tl.MaTaiLieu
       WHERE pm.MaSinhVien = $1 ORDER BY pm.NgayMuon DESC LIMIT 5`,
      [req.user.maSinhVien]
    );
    
    const user = userInfo.rows[0];
    const systemPrompt = `Bạn là trợ lý thư viện thông minh của Trường Đại học. Hãy trả lời bằng tiếng Việt, thân thiện và hữu ích.

Thông tin người dùng hiện tại:
- Tên: ${user?.hoten || 'Bạn đọc'}
- Vai trò: ${user?.vaitro || 'SINH_VIEN'}
- Đang mượn: ${user?.sosachdangmuon || 0} tài liệu
- Quá hạn: ${user?.soquahan || 0} tài liệu

Sách đang mượn gần đây: ${recentLoans.rows.map(r => r.tentailieu).join(', ') || 'Không có'}

Bạn có thể giúp người dùng:
1. Tìm kiếm tài liệu theo chủ đề, tên sách, tác giả
2. Hướng dẫn quy trình mượn/trả/gia hạn tài liệu
3. Kiểm tra tình trạng tài liệu
4. Giải thích quy định thư viện (mượn tối đa 5 cuốn, hạn mượn 14 ngày, gia hạn tối đa 3 lần, phí phạt 2.000 VND/ngày)
5. Đề xuất tài liệu liên quan dựa trên lịch sử mượn

Hãy trả lời ngắn gọn, rõ ràng và thực tế.`;
    
    // Call Anthropic API
    const messages = [
      ...history.slice(-10), // Keep last 10 messages for context
      { role: 'user', content: message }
    ];
    
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 1000,
        system: systemPrompt,
        messages
      })
    });
    
    const data = await response.json();
    
    if (!response.ok) {
      throw new Error(data.error?.message || 'Lỗi từ AI API');
    }
    
    const aiResponse = data.content[0]?.text || 'Xin lỗi, tôi không thể trả lời lúc này.';
    
    // Lưu lịch sử chat
    await db.query(
      'INSERT INTO LichSuChatAI (MaSinhVien, NoiDungHoi, NoiDungTraLoi) VALUES ($1, $2, $3)',
      [req.user.maSinhVien, message, aiResponse]
    ).catch(() => {}); // Non-blocking
    
    res.json({
      success: true,
      response: aiResponse,
      role: 'assistant'
    });
  } catch (err) {
    console.error('AI Error:', err);
    res.status(500).json({
      success: false,
      message: 'Lỗi khi kết nối AI: ' + err.message,
      response: 'Xin lỗi, tôi đang gặp sự cố kỹ thuật. Vui lòng thử lại sau!'
    });
  }
});

// GET /api/ai/recommend/:userId - Đề xuất sách
router.get('/recommend/:userId', authMiddleware, async (req, res) => {
  try {
    const history = await db.query(
      `SELECT tl.TenTaiLieu, tl.LoaiTaiLieu, tl.TacGia
       FROM PhieuMuon pm JOIN TaiLieu tl ON pm.MaTaiLieu = tl.MaTaiLieu
       WHERE pm.MaSinhVien = $1 ORDER BY pm.NgayMuon DESC LIMIT 10`,
      [req.params.userId]
    );
    
    const available = await db.query(
      "SELECT MaTaiLieu, TenTaiLieu, TacGia, LoaiTaiLieu FROM TaiLieu WHERE TrangThai = 'SAN_SANG' LIMIT 20"
    );
    
    if (history.rows.length === 0) {
      return res.json({ success: true, data: available.rows.slice(0, 5), message: 'Tài liệu phổ biến' });
    }
    
    // Simple recommendation based on same category
    const loai = history.rows[0]?.loaitailieu;
    const recommended = await db.query(
      `SELECT MaTaiLieu, TenTaiLieu, TacGia, LoaiTaiLieu, 
        (SELECT COUNT(*) FROM PhieuMuon WHERE MaTaiLieu = tl.MaTaiLieu) as LuotMuon
       FROM TaiLieu tl
       WHERE TrangThai = 'SAN_SANG' AND LoaiTaiLieu = $1
         AND MaTaiLieu NOT IN (SELECT MaTaiLieu FROM PhieuMuon WHERE MaSinhVien = $2)
       ORDER BY LuotMuon DESC LIMIT 5`,
      [loai, req.params.userId]
    );
    
    res.json({ success: true, data: recommended.rows, message: 'Gợi ý dựa trên lịch sử mượn' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
