const mysql = require('mysql2/promise');

async function updateDB() {
  const db = await mysql.createConnection({
    host: 'localhost',
    user: 'root',
    password: '',
    database: 'connecting_scripts'
  });

  const newSettings = [
    { key: 'invoice_email', value: '' },
    { key: 'invoice_phone', value: '' }
  ];

  for (const s of newSettings) {
    await db.query(`INSERT IGNORE INTO site_settings (setting_key, setting_value) VALUES (?, ?)`, [s.key, s.value]);
  }
  console.log("Added invoice_email and invoice_phone to site_settings");
  process.exit(0);
}

updateDB();
