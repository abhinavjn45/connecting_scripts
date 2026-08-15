const mysql = require('mysql2/promise');

async function updateDB() {
  const db = await mysql.createConnection({
    host: 'localhost',
    user: 'root',
    password: '',
    database: 'connecting_scripts'
  });

  const newSettings = [
    { key: 'invoice_reg_institute', value: 'MSME' },
    { key: 'invoice_reg_label', value: 'Udyam Registration Number' },
    { key: 'invoice_reg_number', value: '' }
  ];

  for (const s of newSettings) {
    await db.query(`INSERT IGNORE INTO site_settings (setting_key, setting_value) VALUES (?, ?)`, [s.key, s.value]);
  }
  console.log("Added invoice_reg_institute, invoice_reg_label, invoice_reg_number to site_settings");
  process.exit(0);
}

updateDB();
