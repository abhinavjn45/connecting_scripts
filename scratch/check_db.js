require('dotenv').config({ path: '../backend/.env' });
const mysql = require('mysql2/promise');

async function test() { 
  const db = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'connecting_scripts_db'
  });
  
  const [invoices] = await db.query('SELECT id, invoice_number FROM invoices');
  console.log("Invoices:", invoices);

  const [rows] = await db.query('SELECT * FROM invoice_items'); 
  console.log("Invoice Items:", rows); 
  process.exit(0); 
} 
test();
