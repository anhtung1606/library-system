const jwt = require('jsonwebtoken');

const authMiddleware = (req, res, next) => {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ success: false, message: 'Chưa đăng nhập' });
  
  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET || 'library_secret_key_2024');
    next();
  } catch {
    res.status(401).json({ success: false, message: 'Token không hợp lệ' });
  }
};

const adminOnly = (req, res, next) => {
  if (req.user?.vaiTro !== 'QUAN_TRI') {
    return res.status(403).json({ success: false, message: 'Không có quyền truy cập' });
  }
  next();
};

const staffOnly = (req, res, next) => {
  if (!['QUAN_TRI', 'GIANG_VIEN'].includes(req.user?.vaiTro)) {
    return res.status(403).json({ success: false, message: 'Chỉ dành cho quản trị viên' });
  }
  next();
};

module.exports = { authMiddleware, adminOnly, staffOnly };
