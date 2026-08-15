require('dotenv').config();
const mysql = require('mysql2/promise');

async function test() {
  const db = mysql.createPool({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'connecting_scripts'
  });

  try {
    const connection = await db.getConnection();
    const invoiceId = 'test-id-' + Date.now();
    
    // Try simple insert
    const [rows] = await connection.query(`SHOW COLUMNS FROM invoice_items`);
    console.log(rows);
    connection.release();
  } catch (err) {
    console.error('Insert failed:', err.message);
  }
  process.exit();
}

test();
