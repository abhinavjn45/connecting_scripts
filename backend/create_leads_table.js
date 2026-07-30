const pool = require('./src/config/db');

async function createTable() {
  try {
    const query = `
      CREATE TABLE IF NOT EXISTS leads (
        id INT AUTO_INCREMENT PRIMARY KEY,
        salutation VARCHAR(20) DEFAULT NULL,
        full_name VARCHAR(150) NOT NULL,
        email VARCHAR(255) DEFAULT NULL,
        phone VARCHAR(20) NOT NULL,
        whatsapp VARCHAR(20) NOT NULL,
        services_needed JSON DEFAULT NULL,
        status ENUM('captured', 'contacted', 'design_shared', 'quotation_shared', 'failed', 'closed', 'deleted') DEFAULT 'captured',
        business_name VARCHAR(255) DEFAULT NULL,
        business_address TEXT DEFAULT NULL,
        social_media_links JSON DEFAULT NULL,
        notes TEXT DEFAULT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `;
    await pool.query(query);
    console.log("Table 'leads' created successfully.");
    process.exit(0);
  } catch (error) {
    console.error("Error creating table:", error);
    process.exit(1);
  }
}

createTable();
