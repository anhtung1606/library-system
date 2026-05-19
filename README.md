# 📚 LIBRA — Hệ Thống Quản Lý Thư Viện Đại Học

Hệ thống quản lý mượn, trả tài liệu thư viện đại học với đầy đủ chức năng: quản lý người dùng, tài liệu, phiếu mượn, báo cáo vi phạm, và tích hợp AI chatbot.

---

## 🏗 Tech Stack

| Layer | Công nghệ |
|---|---|
| **Frontend** | HTML5 + CSS3 + Vanilla JS (Single Page App) |
| **Backend** | Node.js + Express.js |
| **Database** | PostgreSQL |
| **AI** | Anthropic Claude API |
| **Hosting** | Render.com |
| **Source** | GitHub |

---

## 🗄 Cấu trúc dự án

```
library-system/
├── backend/
│   ├── db/
│   │   ├── index.js          # PostgreSQL connection pool
│   │   ├── schema.sql        # Toàn bộ CSDL (Tables, Views, Functions, Triggers)
│   │   └── setup.js          # Script khởi tạo CSDL
│   ├── middleware/
│   │   └── auth.js           # JWT authentication middleware
│   ├── routes/
│   │   ├── auth.js           # Đăng nhập, profile
│   │   ├── users.js          # CRUD người dùng
│   │   ├── documents.js      # CRUD tài liệu
│   │   ├── loans.js          # Phiếu mượn, trả, gia hạn
│   │   ├── reports.js        # Báo cáo, thống kê
│   │   └── ai.js             # AI chatbot, gợi ý sách
│   ├── server.js             # Entry point Express
│   ├── package.json
│   └── .env.example
├── frontend/
│   └── index.html            # SPA - toàn bộ giao diện
├── render.yaml               # Cấu hình deploy Render
└── README.md
```

---

## 🗃 Cơ sở dữ liệu

### Các bảng chính
| Bảng | Mô tả |
|---|---|
| `NguoiDung` | Tài khoản người dùng (sinh viên, giảng viên, admin) |
| `TheTheVien` | Thẻ thư viện (1-1 với NguoiDung) |
| `TaiLieu` | Kho tài liệu |
| `PhieuMuon` | Giao dịch mượn-trả |
| `LichSuChatAI` | Lịch sử hội thoại AI |
| `LichSuThayDoi` | Audit log (trigger) |

### Views (dùng trong API)
| View | Mô tả |
|---|---|
| `v_PhieuMuonChiTiet` | Join đầy đủ phiếu mượn + người dùng + tài liệu |
| `v_ThongKeTaiLieu` | Thống kê lượt mượn mỗi tài liệu |
| `v_ThongKeNguoiDung` | Thống kê hoạt động mỗi người dùng |
| `v_DanhSachViFam` | Danh sách quá hạn chưa xử lý |

### Functions
| Function | Mô tả |
|---|---|
| `fn_KiemTraMuonSach(maSV)` | Kiểm tra điều kiện mượn sách |
| `fn_TinhPhiPhat(maPhieu)` | Tính phí phạt quá hạn (2.000đ/ngày) |
| `fn_ThongKeThang(nam, thang)` | Thống kê hoạt động theo tháng |

### Stored Procedures
| Procedure | Mô tả |
|---|---|
| `sp_TaoPhieuMuon(maSV, maTL, soNgay)` | Tạo phiếu mượn (có validation) |
| `sp_TraTaiLieu(maPhieu, ghiChu)` | Trả tài liệu + tính phí phạt |
| `sp_GiaHan(maPhieu, soNgay)` | Gia hạn (tối đa 3 lần) |

### Triggers
| Trigger | Mô tả |
|---|---|
| `trg_TaoTheTV` | Tự động tạo thẻ thư viện khi thêm người dùng |
| `trg_CapNhatQuaHan` | Tự động đánh dấu QUA_HAN khi cập nhật |
| `trg_KiemTraPhieu` | Ràng buộc 1 tài liệu chỉ 1 phiếu mượn active |
| `trg_LogTaiKhoan` | Ghi log khi thay đổi trạng thái tài khoản |

### Phân quyền (Roles)
| Role | Quyền hạn |
|---|---|
| `role_quan_tri` | Toàn quyền tất cả bảng, functions |
| `role_thu_thu` | Quản lý phiếu mượn, xem người dùng, gọi procedures |
| `role_ban_doc` | Chỉ xem tài liệu và kiểm tra điều kiện mượn |

---

## 🚀 Hướng dẫn cài đặt

### A. Chạy local (development)

**1. Clone repository**
```bash
git clone https://github.com/your-username/library-system.git
cd library-system
```

**2. Cài đặt dependencies**
```bash
cd backend
npm install
```

**3. Tạo file .env**
```bash
cp .env.example .env
# Chỉnh sửa .env với thông tin database của bạn
```

**4. Khởi tạo PostgreSQL local**
```bash
# Tạo database
createdb library_system

# Cập nhật DATABASE_URL trong .env:
# DATABASE_URL=postgresql://postgres:password@localhost:5432/library_system
```

**5. Chạy script khởi tạo CSDL**
```bash
node db/setup.js
```

**6. Khởi động server**
```bash
npm run dev
# Server chạy tại http://localhost:3000
```

**7. Truy cập ứng dụng**
- Mở trình duyệt: `http://localhost:3000`
- Đăng nhập: `admin / admin123`

---

### B. Deploy lên Render.com (production)

**Bước 1: Đẩy code lên GitHub**
```bash
git init
git add .
git commit -m "Initial commit: Library Management System"
git remote add origin https://github.com/your-username/library-system.git
git push -u origin main
```

**Bước 2: Tạo account Render**
- Truy cập [render.com](https://render.com) → Đăng ký miễn phí

**Bước 3: Tạo PostgreSQL Database**
1. Dashboard → New → PostgreSQL
2. Name: `library-db`
3. Plan: Free
4. Click "Create Database"
5. Copy **External Database URL**

**Bước 4: Tạo Web Service**
1. Dashboard → New → Web Service
2. Connect GitHub → Chọn repo `library-system`
3. Cấu hình:
   - **Root Directory**: `backend`
   - **Build Command**: `npm install && node db/setup.js`
   - **Start Command**: `node server.js`
   - **Plan**: Free
4. Environment Variables:
   ```
   DATABASE_URL = [paste External Database URL từ bước 3]
   JWT_SECRET = [tạo chuỗi ngẫu nhiên, VD: openssl rand -hex 32]
   NODE_ENV = production
   ANTHROPIC_API_KEY = sk-ant-... [lấy từ console.anthropic.com]
   ```
5. Click "Create Web Service"

**Bước 5: Khởi tạo CSDL**

Sau khi deploy xong, vào Render Shell của Web Service:
```bash
node db/setup.js
```

Hoặc Render sẽ tự chạy `db/setup.js` trong build command.

**Bước 6: Truy cập**
- URL dạng: `https://library-system-api.onrender.com`
- Đăng nhập: `admin / admin123`

> ⚠️ **Lưu ý Render Free**: Server sẽ ngủ sau 15 phút không có request. Lần đầu truy cập có thể chậm ~30 giây.

---

## 🔐 Tài khoản demo mặc định

| Tài khoản | Mật khẩu | Vai trò |
|---|---|---|
| `admin` | `admin123` | Quản trị viên |
| `nguyenvana` | `123456` | Giảng viên |
| `tranb` | `123456` | Sinh viên |
| `lehc` | `123456` | Sinh viên |
| `phamd` | `123456` | Sinh viên |

---

## 📡 API Endpoints

### Authentication
```
POST /api/auth/login          # Đăng nhập
GET  /api/auth/me             # Thông tin người dùng hiện tại
POST /api/auth/change-password # Đổi mật khẩu
```

### Người dùng (Admin only)
```
GET    /api/users             # Danh sách người dùng
GET    /api/users/:id         # Chi tiết người dùng
POST   /api/users             # Thêm người dùng
PUT    /api/users/:id         # Cập nhật người dùng
PATCH  /api/users/:id/status  # Khóa/mở khóa
GET    /api/users/:id/check   # Kiểm tra điều kiện mượn (gọi Function CSDL)
```

### Tài liệu
```
GET    /api/documents         # Danh sách tài liệu (có filter/search/pagination)
GET    /api/documents/:id     # Chi tiết + lịch sử mượn
POST   /api/documents         # Thêm tài liệu (Admin)
PUT    /api/documents/:id     # Cập nhật (Admin)
DELETE /api/documents/:id     # Xóa mềm (Admin)
```

### Phiếu mượn
```
GET  /api/loans               # Danh sách phiếu mượn (dùng View)
GET  /api/loans/violations    # Danh sách vi phạm (dùng View)
GET  /api/loans/:id           # Chi tiết + phí phạt (dùng Function)
POST /api/loans               # Tạo phiếu mượn (dùng Stored Procedure)
PUT  /api/loans/:id/return    # Trả tài liệu (dùng Stored Procedure)
PUT  /api/loans/:id/extend    # Gia hạn (dùng Stored Procedure)
```

### Báo cáo
```
GET /api/reports/dashboard    # Tổng quan dashboard
GET /api/reports/monthly      # Thống kê tháng (dùng Function CSDL)
GET /api/reports/violations   # Báo cáo vi phạm
GET /api/reports/documents    # Thống kê tài liệu (dùng View)
GET /api/reports/logs         # Lịch sử thay đổi (Trigger logs)
```

### AI
```
POST /api/ai/chat             # Chat với AI assistant
GET  /api/ai/recommend/:id   # Gợi ý sách theo lịch sử mượn
```

---

## 🧪 Ứng dụng CSDL trong dự án

| Kỹ thuật | Sử dụng ở đâu |
|---|---|
| **Query** | Tất cả routes - tìm kiếm, filter, pagination |
| **View** | `v_PhieuMuonChiTiet`, `v_DanhSachViFam`, `v_ThongKeTaiLieu` trong GET /loans, /violations, /documents |
| **Function** | `fn_KiemTraMuonSach` trong GET /users/:id/check; `fn_TinhPhiPhat` trong GET /loans/:id; `fn_ThongKeThang` trong GET /reports/monthly |
| **Store Procedure** | `sp_TaoPhieuMuon`, `sp_TraTaiLieu`, `sp_GiaHan` trong POST /loans, PUT /loans/:id/return, PUT /loans/:id/extend |
| **Trigger** | `trg_TaoTheTV` (auto tạo thẻ), `trg_KiemTraPhieu` (ràng buộc), `trg_LogTaiKhoan` (audit log) |
| **Phân quyền** | `role_quan_tri`, `role_thu_thu`, `role_ban_doc` định nghĩa trong schema.sql |
| **AI** | Route `/api/ai/chat` tích hợp Claude API; `/api/ai/recommend` gợi ý sách |

---

## 📝 Giấy phép
MIT License — Dùng cho mục đích học tập và nghiên cứu.
