const mysql = require('mysql2/promise');
require('dotenv').config();

async function createInvoiceTables() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'connecting_scripts_db',
    port: process.env.DB_PORT || 3306
  });

  try {
    await connection.beginTransaction();

    // 1. Create Invoices Table
    await connection.query(`
      CREATE TABLE IF NOT EXISTS invoices (
        id VARCHAR(36) PRIMARY KEY,
        client_id INT NOT NULL,
        invoice_number VARCHAR(100) UNIQUE NOT NULL,
        issue_date DATE NOT NULL,
        due_date DATE NOT NULL,
        currency VARCHAR(10) DEFAULT 'INR',
        subtotal DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
        discount_amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
        tax_total DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
        grand_total DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
        status ENUM('draft', 'sent', 'paid', 'overdue', 'cancelled') DEFAULT 'draft',
        payment_method VARCHAR(50) DEFAULT NULL,
        razorpay_link_id VARCHAR(255) DEFAULT NULL,
        razorpay_link_url VARCHAR(255) DEFAULT NULL,
        notes TEXT,
        terms TEXT,
        created_by INT NOT NULL,
        is_deleted BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE RESTRICT,
        FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE RESTRICT
      );
    `);
    console.log('Created invoices table');

    // 2. Create Invoice Items Table
    await connection.query(`
      CREATE TABLE IF NOT EXISTS invoice_items (
        id VARCHAR(36) PRIMARY KEY,
        invoice_id VARCHAR(36) NOT NULL,
        description VARCHAR(255) NOT NULL,
        quantity DECIMAL(10, 2) NOT NULL DEFAULT 1.00,
        unit_price DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
        tax_rate DECIMAL(5, 2) NOT NULL DEFAULT 0.00,
        tax_amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
        total DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
        FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE
      );
    `);
    console.log('Created invoice_items table');

    // 3. Insert default settings into site_settings
    const defaultSettings = [
      ['invoice_prefix', 'INV-'],
      ['invoice_next_number', '1001'],
      ['invoice_default_currency', 'INR'],
      ['invoice_default_tax_rate', '0'],
      ['invoice_tax_label', 'GST'],
      ['invoice_default_due_days', '15'],
      ['invoice_company_name', 'Connecting Scripts'],
      ['invoice_company_address', 'Your Address Here'],
      ['invoice_default_terms', 'Please pay within the due date.'],
      ['invoice_default_notes', 'Thank you for your business!'],
      ['invoice_logo_url', '/uploads/invoice_logo.png'],
      ['invoice_signature_url', '/uploads/signature.png'],
      ['invoice_bank_name', 'Bank Name'],
      ['invoice_bank_account_number', 'Account Number'],
      ['invoice_bank_ifsc', 'IFSC Code'],
      ['invoice_bank_branch', 'Branch Name']
    ];

    for (const [key, value] of defaultSettings) {
      await connection.query(`
        INSERT INTO site_settings (setting_key, setting_value) 
        VALUES (?, ?) 
        ON DUPLICATE KEY UPDATE setting_value = setting_value;
      `, [key, value]);
    }
    console.log('Inserted default invoice settings');

    await connection.commit();
    console.log('Database updated successfully for Invoicing Module');
  } catch (err) {
    await connection.rollback();
    console.error('Error:', err);
  } finally {
    await connection.end();
  }
}

createInvoiceTables();
