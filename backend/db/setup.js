require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { pool } = require('./index');

async function setupDatabase() {
  try {
    console.log('🔧 Đang thiết lập cơ sở dữ liệu...');
    const schemaSQL = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
    
    // Split by statements and execute
    const statements = schemaSQL
      .split(/;\s*\n/)
      .filter(s => s.trim().length > 0)
      .map(s => s.trim() + ';');
    
    for (const stmt of statements) {
      try {
        await pool.query(stmt);
      } catch (err) {
        if (!err.message.includes('already exists') && !err.message.includes('duplicate')) {
          console.warn('⚠️  Cảnh báo:', err.message.substring(0, 100));
        }
      }
    }
    
    console.log('✅ Thiết lập CSDL thành công!');
    process.exit(0);
  } catch (err) {
    console.error('❌ Lỗi thiết lập CSDL:', err);
    process.exit(1);
  }
}

setupDatabase();
