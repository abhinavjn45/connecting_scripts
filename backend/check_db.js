const mysql = require('mysql2/promise');

async function test() { 
  const db = await mysql.createConnection({
    host: 'localhost',
    user: 'root',
    password: '',
    database: 'connecting_scripts'
  });
  
  const [rows] = await db.query("DESCRIBE clients");
  console.log(rows.map(r => r.Field));
  process.exit(0); 
} 
test();
