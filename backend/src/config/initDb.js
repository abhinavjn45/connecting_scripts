const fs = require('fs');
const path = require('path');
const db = require('./db');

async function initializeDatabase() {
  try {
    console.log('Verifying database tables connection...');
    
    // Check if the 'users' table already exists
    const [rows] = await db.query(`
      SELECT COUNT(*) as count 
      FROM information_schema.tables 
      WHERE table_schema = ? AND table_name = 'users'
    `, [process.env.DB_NAME]);
    
    if (rows[0].count === 0) {
      console.log('Tables do not exist. Starting schema initialization...');
      
      // Read the schema.sql file
      const schemaPath = path.join(__dirname, 'schema.sql');
      if (!fs.existsSync(schemaPath)) {
        throw new Error(`Schema DDL script not found at path: ${schemaPath}`);
      }
      
      const schemaSql = fs.readFileSync(schemaPath, 'utf8');
      const statements = schemaSql
        .split(/;(?=(?:[^']*'[^']*')*[^']*$)/) // split on semicolons not enclosed in single quotes
        .map(statement => statement.trim())
        .filter(statement => statement.length > 0);

      for (let statement of statements) {
        const cleaned = statement.replace(/^--.*$/gm, '').trim();
        if (cleaned) {
          await db.query(cleaned);
        }
      }
      console.log('Database tables and seed data initialized successfully!');
    }

    console.log('Running database schema checks and migrations...');
    
    // Check if 'email' column still exists and needs to be renamed
    const [columns] = await db.query(`
      SELECT COLUMN_NAME 
      FROM information_schema.columns 
      WHERE table_schema = ? AND table_name = 'users' AND column_name = 'email'
    `, [process.env.DB_NAME]);
      
      if (columns.length > 0) {
        console.log('Migrating users table: renaming email -> company_email, adding personal_email...');
        // 1. Rename email to company_email
        await db.query('ALTER TABLE users CHANGE COLUMN email company_email VARCHAR(100) NOT NULL');
        // 2. Add personal_email if it doesn't exist
        const [personalCheck] = await db.query(`
          SELECT COLUMN_NAME 
          FROM information_schema.columns 
          WHERE table_schema = ? AND table_name = 'users' AND column_name = 'personal_email'
        `, [process.env.DB_NAME]);
        if (personalCheck.length === 0) {
          await db.query('ALTER TABLE users ADD COLUMN personal_email VARCHAR(100) NULL AFTER company_email');
        }
        console.log('Database column migrations completed successfully!');
      }

      // Ensure last_failed_login_at column exists (added for H-1 account lockout)
      const [lockoutCheck] = await db.query(`
        SELECT COLUMN_NAME 
        FROM information_schema.columns 
        WHERE table_schema = ? AND table_name = 'users' AND column_name = 'last_failed_login_at'
      `, [process.env.DB_NAME]);
      if (lockoutCheck.length === 0) {
        await db.query('ALTER TABLE users ADD COLUMN last_failed_login_at DATETIME NULL DEFAULT NULL AFTER failed_login_attempts');
        console.log('Migration: added last_failed_login_at column to users table.');
      }

      // Ensure otp_code can fit bcrypt hashes (VARCHAR(255))
      const [otpCheck] = await db.query(`
        SELECT CHARACTER_MAXIMUM_LENGTH 
        FROM information_schema.columns 
        WHERE table_schema = ? AND table_name = 'users' AND column_name = 'otp_code'
      `, [process.env.DB_NAME]);
      if (otpCheck.length > 0 && otpCheck[0].CHARACTER_MAXIMUM_LENGTH < 255) {
        await db.query('ALTER TABLE users MODIFY otp_code VARCHAR(255)');
        console.log('Migration: expanded otp_code column to VARCHAR(255) to support bcrypt hashes.');
      }

      // Ensure vault_items table exists
      const [vaultCheck] = await db.query(`
        SELECT COUNT(*) as count 
        FROM information_schema.tables 
        WHERE table_schema = ? AND table_name = 'vault_items'
      `, [process.env.DB_NAME]);
      
      if (vaultCheck[0].count === 0) {
        console.log('Migration: Creating Password Manager (Vault) tables...');
        await db.query(`
          CREATE TABLE IF NOT EXISTS \`vault_items\` (
            \`id\` INT AUTO_INCREMENT PRIMARY KEY,
            \`title\` VARCHAR(255) NOT NULL,
            \`url\` VARCHAR(255) NULL,
            \`username\` VARCHAR(255) NULL,
            \`auth_type\` ENUM('password', 'oauth') NOT NULL DEFAULT 'password',
            \`oauth_provider\` VARCHAR(50) NULL,
            \`encrypted_password\` TEXT NULL,
            \`iv\` VARCHAR(255) NULL,
            \`auth_tag\` VARCHAR(255) NULL,
            \`notes\` TEXT NULL,
            \`added_by\` INT NOT NULL,
            \`created_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            \`updated_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            FOREIGN KEY (\`added_by\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE
          ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
        `);
        await db.query(`
          CREATE TABLE IF NOT EXISTS \`vault_item_access\` (
            \`item_id\` INT NOT NULL,
            \`user_id\` INT NOT NULL,
            PRIMARY KEY (\`item_id\`, \`user_id\`),
            FOREIGN KEY (\`item_id\`) REFERENCES \`vault_items\`(\`id\`) ON DELETE CASCADE,
            FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE
          ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
        `);
        await db.query(`
          CREATE TABLE IF NOT EXISTS \`vault_audit_logs\` (
            \`id\` INT AUTO_INCREMENT PRIMARY KEY,
            \`user_id\` INT NOT NULL,
            \`item_id\` INT NOT NULL,
            \`action\` ENUM('viewed_password', 'copied_password', 'edited', 'created') NOT NULL,
            \`timestamp\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE,
            FOREIGN KEY (\`item_id\`) REFERENCES \`vault_items\`(\`id\`) ON DELETE CASCADE
          ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
        `);
        console.log('Migration: Password Manager tables created successfully.');
      }
      
      // Ensure backup_schedules table exists
      const [backupSchedulesCheck] = await db.query(`
        SELECT COUNT(*) as count 
        FROM information_schema.tables 
        WHERE table_schema = ? AND table_name = 'backup_schedules'
      `, [process.env.DB_NAME]);
      
      if (backupSchedulesCheck[0].count === 0) {
        console.log('Migration: Creating Backup Schedules table...');
        await db.query(`
          CREATE TABLE IF NOT EXISTS \`backup_schedules\` (
            \`id\` INT AUTO_INCREMENT PRIMARY KEY,
            \`schedule_time\` VARCHAR(5) NOT NULL,
            \`is_active\` BOOLEAN DEFAULT TRUE,
            \`added_by\` INT NOT NULL,
            \`created_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (\`added_by\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE
          ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
        `);
        console.log('Migration: Backup Schedules table created successfully.');
      }

      // Ensure system_audit_logs table exists
      const [auditLogsCheck] = await db.query(`
        SELECT COUNT(*) as count 
        FROM information_schema.tables 
        WHERE table_schema = ? AND table_name = 'system_audit_logs'
      `, [process.env.DB_NAME]);
      
      if (auditLogsCheck[0].count === 0) {
        console.log('Migration: Creating System Audit Logs table...');
        await db.query(`
          CREATE TABLE IF NOT EXISTS \`system_audit_logs\` (
            \`id\` INT AUTO_INCREMENT PRIMARY KEY,
            \`user_id\` INT NULL,
            \`module_key\` VARCHAR(100) NOT NULL,
            \`action\` VARCHAR(50) NOT NULL,
            \`details\` TEXT NULL,
            \`ip_address\` VARCHAR(45) NULL,
            \`created_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`id\`) ON DELETE SET NULL,
            INDEX \`idx_module\` (\`module_key\`),
            INDEX \`idx_action\` (\`action\`)
          ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
        `);
        console.log('Migration: System Audit Logs table created successfully.');
      }

      // Ensure site_health module exists
      const [healthModuleCheck] = await db.query(
        'SELECT id FROM modules WHERE module_key = ?', ['site_health']
      );
      if (healthModuleCheck.length === 0) {
        console.log('Migration: Adding Site Health module...');
        await db.query(
          'INSERT INTO modules (module_key, module_name, category) VALUES (?, ?, ?)',
          ['site_health', 'Site Health', 'System']
        );
      }

      // Ensure leads table exists
      const [leadsCheck] = await db.query("SELECT COUNT(*) as count FROM information_schema.tables WHERE table_schema = ? AND table_name = 'leads'", [process.env.DB_NAME]);
      if (leadsCheck[0].count === 0) {
        console.log('Migration: Creating leads table...');
        await db.query(`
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
        `);
      }

      // Ensure blogs tables exist
      const [blogsCheck] = await db.query("SELECT COUNT(*) as count FROM information_schema.tables WHERE table_schema = ? AND table_name = 'blogs'", [process.env.DB_NAME]);
      if (blogsCheck[0].count === 0) {
        console.log('Migration: Creating blogs tables...');
        await db.query("CREATE TABLE IF NOT EXISTS blog_categories ( id INT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(255) NOT NULL, slug VARCHAR(255) UNIQUE NOT NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP );");
        await db.query("CREATE TABLE IF NOT EXISTS blog_tags ( id INT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(255) NOT NULL, slug VARCHAR(255) UNIQUE NOT NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP );");
        await db.query("CREATE TABLE IF NOT EXISTS blogs ( id INT AUTO_INCREMENT PRIMARY KEY, author_id INT NOT NULL, title VARCHAR(255) NOT NULL, slug VARCHAR(255) UNIQUE NOT NULL, content LONGTEXT, excerpt TEXT, featured_image VARCHAR(255), status ENUM('draft', 'published', 'scheduled') DEFAULT 'draft', visibility ENUM('public', 'password_protected', 'private') DEFAULT 'public', password VARCHAR(255), published_at DATETIME NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP, FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE CASCADE );");
        await db.query("CREATE TABLE IF NOT EXISTS blog_category_map ( blog_id INT NOT NULL, category_id INT NOT NULL, PRIMARY KEY (blog_id, category_id), FOREIGN KEY (blog_id) REFERENCES blogs(id) ON DELETE CASCADE, FOREIGN KEY (category_id) REFERENCES blog_categories(id) ON DELETE CASCADE );");
        await db.query("CREATE TABLE IF NOT EXISTS blog_tag_map ( blog_id INT NOT NULL, tag_id INT NOT NULL, PRIMARY KEY (blog_id, tag_id), FOREIGN KEY (blog_id) REFERENCES blogs(id) ON DELETE CASCADE, FOREIGN KEY (tag_id) REFERENCES blog_tags(id) ON DELETE CASCADE );");
        await db.query("CREATE TABLE IF NOT EXISTS blog_seo ( blog_id INT PRIMARY KEY, focus_keyphrase VARCHAR(255), seo_title VARCHAR(255), meta_description TEXT, og_title VARCHAR(255), og_description TEXT, og_image VARCHAR(255), twitter_title VARCHAR(255), twitter_description TEXT, twitter_image VARCHAR(255), FOREIGN KEY (blog_id) REFERENCES blogs(id) ON DELETE CASCADE );");
      }

      // Ensure clients table exists
      const [clientsCheck] = await db.query("SELECT COUNT(*) as count FROM information_schema.tables WHERE table_schema = ? AND table_name = 'clients'", [process.env.DB_NAME]);
      if (clientsCheck[0].count === 0) {
        console.log('Migration: Creating clients table...');
        await db.query(`
          CREATE TABLE IF NOT EXISTS clients (
            id INT AUTO_INCREMENT PRIMARY KEY,
            salutation VARCHAR(20) DEFAULT NULL,
            full_name VARCHAR(150) NOT NULL,
            company_name VARCHAR(255) DEFAULT NULL,
            email VARCHAR(255) UNIQUE DEFAULT NULL,
            phone VARCHAR(50) NOT NULL,
            whatsapp VARCHAR(50) DEFAULT NULL,
            address_line1 VARCHAR(255) DEFAULT NULL,
            address_line2 VARCHAR(255) DEFAULT NULL,
            landmark VARCHAR(255) DEFAULT NULL,
            country VARCHAR(100) DEFAULT NULL,
            state VARCHAR(100) DEFAULT NULL,
            city VARCHAR(100) DEFAULT NULL,
            pincode VARCHAR(20) DEFAULT NULL,
            services_provided JSON DEFAULT NULL,
            status ENUM('active', 'inactive', 'deleted') DEFAULT 'active',
            social_media_links JSON DEFAULT NULL,
            notes TEXT DEFAULT NULL,
            gstin VARCHAR(50) DEFAULT NULL,
            industry VARCHAR(100) DEFAULT NULL,
            lead_source VARCHAR(100) DEFAULT NULL,
            secondary_contact JSON DEFAULT NULL,
            onboarding_date DATE DEFAULT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
          ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
        `);
      }

      // Ensure site_settings table exists
      const [siteSettingsCheck] = await db.query("SELECT COUNT(*) as count FROM information_schema.tables WHERE table_schema = ? AND table_name = 'site_settings'", [process.env.DB_NAME]);
      if (siteSettingsCheck[0].count === 0) {
        console.log('Migration: Creating site_settings table...');
        await db.query(`
          CREATE TABLE IF NOT EXISTS site_settings (
            setting_key VARCHAR(100) PRIMARY KEY,
            setting_value TEXT NULL,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
          ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
        `);
        await db.query(`INSERT IGNORE INTO site_settings (setting_key, setting_value) VALUES ('invoice_prefix', 'INV-'), ('invoice_next_number', '1001')`);
      }

      // Ensure invoices, invoice_items, and invoice_payments tables exist
      const [invoicesCheck] = await db.query("SELECT COUNT(*) as count FROM information_schema.tables WHERE table_schema = ? AND table_name = 'invoices'", [process.env.DB_NAME]);
      if (invoicesCheck[0].count === 0) {
        console.log('Migration: Creating invoices tables...');
        await db.query(`
          CREATE TABLE IF NOT EXISTS invoices (
            id INT AUTO_INCREMENT PRIMARY KEY,
            invoice_number VARCHAR(50) NOT NULL UNIQUE,
            client_id INT NOT NULL,
            currency VARCHAR(10) DEFAULT 'INR',
            issue_date DATE NOT NULL,
            due_date DATE NOT NULL,
            status ENUM('Draft','Sent','Partially Paid','Paid','Overdue','Cancelled','Void') DEFAULT 'Draft',
            subtotal DECIMAL(10,2) NOT NULL DEFAULT 0.00,
            discount_type ENUM('Percentage','Flat') DEFAULT 'Flat',
            discount_value DECIMAL(10,2) DEFAULT 0.00,
            discount_total DECIMAL(10,2) DEFAULT 0.00,
            tax_total DECIMAL(10,2) DEFAULT 0.00,
            grand_total DECIMAL(10,2) NOT NULL DEFAULT 0.00,
            payment_mode VARCHAR(50) DEFAULT NULL,
            razorpay_payment_link_id VARCHAR(255) DEFAULT NULL,
            notes TEXT DEFAULT NULL,
            terms_conditions TEXT DEFAULT NULL,
            is_deleted TINYINT(1) NOT NULL DEFAULT 0,
            created_by INT DEFAULT NULL,
            updated_by INT DEFAULT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE RESTRICT,
            FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
          ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
        `);
        
        await db.query(`
          CREATE TABLE IF NOT EXISTS invoice_items (
            id INT AUTO_INCREMENT PRIMARY KEY,
            invoice_id INT NOT NULL,
            description VARCHAR(255) NOT NULL,
            quantity INT NOT NULL DEFAULT 1,
            rate DECIMAL(10,2) NOT NULL DEFAULT 0.00,
            tax_percentage DECIMAL(5,2) DEFAULT 0.00,
            total_amount DECIMAL(10,2) NOT NULL DEFAULT 0.00,
            FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE
          ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
        `);

        await db.query(`
          CREATE TABLE IF NOT EXISTS invoice_payments (
            id INT AUTO_INCREMENT PRIMARY KEY,
            invoice_id INT NOT NULL,
            amount DECIMAL(10,2) NOT NULL,
            payment_method VARCHAR(50) DEFAULT 'Gateway',
            transaction_id VARCHAR(255) DEFAULT NULL UNIQUE,
            payment_date DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE
          ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
        `);
      }

      // ===== AUDIT TRAIL + SOFT-DELETE MIGRATIONS =====

      // leads: is_deleted
      const [leadsIsDeletedCheck] = await db.query(`SELECT COLUMN_NAME FROM information_schema.columns WHERE table_schema = ? AND table_name = 'leads' AND column_name = 'is_deleted'`, [process.env.DB_NAME]);
      if (leadsIsDeletedCheck.length === 0) {
        await db.query('ALTER TABLE leads ADD COLUMN is_deleted TINYINT(1) NOT NULL DEFAULT 0');
        console.log('Migration: Added is_deleted to leads table.');
      }
      const [leadsCreatedByCheck] = await db.query(`SELECT COLUMN_NAME FROM information_schema.columns WHERE table_schema = ? AND table_name = 'leads' AND column_name = 'created_by'`, [process.env.DB_NAME]);
      if (leadsCreatedByCheck.length === 0) {
        await db.query('ALTER TABLE leads ADD COLUMN created_by INT NULL DEFAULT NULL');
        console.log('Migration: Added created_by to leads table.');
      }
      const [leadsUpdatedByCheck] = await db.query(`SELECT COLUMN_NAME FROM information_schema.columns WHERE table_schema = ? AND table_name = 'leads' AND column_name = 'updated_by'`, [process.env.DB_NAME]);
      if (leadsUpdatedByCheck.length === 0) {
        await db.query('ALTER TABLE leads ADD COLUMN updated_by INT NULL DEFAULT NULL');
        console.log('Migration: Added updated_by to leads table.');
      }

      // clients: is_deleted
      const [clientsIsDeletedCheck] = await db.query(`SELECT COLUMN_NAME FROM information_schema.columns WHERE table_schema = ? AND table_name = 'clients' AND column_name = 'is_deleted'`, [process.env.DB_NAME]);
      if (clientsIsDeletedCheck.length === 0) {
        await db.query('ALTER TABLE clients ADD COLUMN is_deleted TINYINT(1) NOT NULL DEFAULT 0');
        console.log('Migration: Added is_deleted to clients table.');
      }
      const [clientsCreatedByCheck] = await db.query(`SELECT COLUMN_NAME FROM information_schema.columns WHERE table_schema = ? AND table_name = 'clients' AND column_name = 'created_by'`, [process.env.DB_NAME]);
      if (clientsCreatedByCheck.length === 0) {
        await db.query('ALTER TABLE clients ADD COLUMN created_by INT NULL DEFAULT NULL');
        console.log('Migration: Added created_by to clients table.');
      }
      const [clientsUpdatedByCheck] = await db.query(`SELECT COLUMN_NAME FROM information_schema.columns WHERE table_schema = ? AND table_name = 'clients' AND column_name = 'updated_by'`, [process.env.DB_NAME]);
      if (clientsUpdatedByCheck.length === 0) {
        await db.query('ALTER TABLE clients ADD COLUMN updated_by INT NULL DEFAULT NULL');
        console.log('Migration: Added updated_by to clients table.');
      }

      // Ensure new modules exist and grant permissions

      const newModules = [
        { key: 'leads', name: 'Leads', category: 'CRM' },
        { key: 'blogs', name: 'Blogs', category: 'Content' },
        { key: 'clients', name: 'Clients', category: 'CRM' }
      ];
      for (const mod of newModules) {
        const [modCheck] = await db.query('SELECT id FROM modules WHERE module_key = ?', [mod.key]);
        if (modCheck.length === 0) {
          console.log(`Migration: Adding ${mod.name} module...`);
          await db.query('INSERT INTO modules (module_key, module_name, category) VALUES (?, ?, ?)', [mod.key, mod.name, mod.category]);
          
          console.log(`Migration: Granting permissions for ${mod.name} to existing users...`);
          const [users] = await db.query('SELECT id FROM users');
          for (const user of users) {
            await db.query(
              'INSERT IGNORE INTO user_module_permissions (user_id, module_key, can_read, can_create, can_update, can_delete) VALUES (?, ?, 1, 1, 1, 1)',
              [user.id, mod.key]
            );
          }
        }
      }

      // ===== SOFT-DELETE MIGRATIONS FOR USERS, BLOGS, VAULT =====

      // users: is_deleted
      const [usersIsDeletedCheck] = await db.query(`SELECT COLUMN_NAME FROM information_schema.columns WHERE table_schema = ? AND table_name = 'users' AND column_name = 'is_deleted'`, [process.env.DB_NAME]);
      if (usersIsDeletedCheck.length === 0) {
        await db.query('ALTER TABLE users ADD COLUMN is_deleted TINYINT(1) NOT NULL DEFAULT 0');
        console.log('Migration: Added is_deleted to users table.');
      }

      // blogs: is_deleted
      const [blogsIsDeletedCheck] = await db.query(`SELECT COLUMN_NAME FROM information_schema.columns WHERE table_schema = ? AND table_name = 'blogs' AND column_name = 'is_deleted'`, [process.env.DB_NAME]);
      if (blogsIsDeletedCheck.length === 0) {
        await db.query('ALTER TABLE blogs ADD COLUMN is_deleted TINYINT(1) NOT NULL DEFAULT 0');
        console.log('Migration: Added is_deleted to blogs table.');
      }

      // vault_items: is_deleted
      const [vaultIsDeletedCheck] = await db.query(`SELECT COLUMN_NAME FROM information_schema.columns WHERE table_schema = ? AND table_name = 'vault_items' AND column_name = 'is_deleted'`, [process.env.DB_NAME]);
      if (vaultIsDeletedCheck.length === 0) {
        await db.query('ALTER TABLE vault_items ADD COLUMN is_deleted TINYINT(1) NOT NULL DEFAULT 0');
        console.log('Migration: Added is_deleted to vault_items table.');
      }

      // ===== STRUCTURAL SYNC MIGRATIONS (From Localhost) =====
      console.log('Checking for missing structural updates from localhost...');

      // 1. invoices
      if (invoicesCheck[0].count > 0) {
        const [invCols] = await db.query("SELECT COLUMN_NAME, DATA_TYPE FROM information_schema.columns WHERE table_schema = ? AND table_name = 'invoices'", [process.env.DB_NAME]);
        const invColNames = invCols.map(c => c.COLUMN_NAME);

        if (!invColNames.includes('razorpay_payment_link_id')) {
          await db.query('ALTER TABLE invoices ADD COLUMN razorpay_payment_link_id VARCHAR(255) DEFAULT NULL');
          console.log('Migration: Added razorpay_payment_link_id to invoices');
        }
        if (!invColNames.includes('discount_type')) {
          await db.query("ALTER TABLE invoices ADD COLUMN discount_type ENUM('Percentage','Flat') DEFAULT 'Flat'");
          console.log('Migration: Added discount_type to invoices');
        }
        if (!invColNames.includes('discount_total')) {
          await db.query("ALTER TABLE invoices ADD COLUMN discount_total DECIMAL(10,2) DEFAULT 0.00");
          console.log('Migration: Added discount_total to invoices');
        }
        if (!invColNames.includes('updated_by')) {
          await db.query('ALTER TABLE invoices ADD COLUMN updated_by INT(11) DEFAULT NULL');
          console.log('Migration: Added updated_by to invoices');
        }
        
        const statusCol = invCols.find(c => c.COLUMN_NAME === 'status');
        if (statusCol && statusCol.DATA_TYPE !== 'enum') {
          // If there are existing incompatible statuses, this might fail or truncate. Safely modify.
          await db.query("ALTER TABLE invoices MODIFY status ENUM('Draft','Sent','Partially Paid','Paid','Overdue','Cancelled','Void') DEFAULT 'Draft'");
          console.log('Migration: Modified status column in invoices to ENUM');
        }
      }

      // 2. invoice_items
      const [invItemsCheck] = await db.query("SELECT COUNT(*) as count FROM information_schema.tables WHERE table_schema = ? AND table_name = 'invoice_items'", [process.env.DB_NAME]);
      if (invItemsCheck[0].count > 0) {
        const [itemsCols] = await db.query("SELECT COLUMN_NAME, DATA_TYPE FROM information_schema.columns WHERE table_schema = ? AND table_name = 'invoice_items'", [process.env.DB_NAME]);
        const descCol = itemsCols.find(c => c.COLUMN_NAME === 'description');
        if (descCol && descCol.DATA_TYPE === 'text') {
           await db.query("ALTER TABLE invoice_items MODIFY description VARCHAR(255) NOT NULL, MODIFY quantity INT NOT NULL DEFAULT 1, MODIFY rate DECIMAL(10,2) NOT NULL DEFAULT 0.00, MODIFY total_amount DECIMAL(10,2) NOT NULL DEFAULT 0.00");
           console.log('Migration: Updated invoice_items column types');
        }
      }

      // 3. invoice_payments
      const [invPaymentsCheck] = await db.query("SELECT COUNT(*) as count FROM information_schema.tables WHERE table_schema = ? AND table_name = 'invoice_payments'", [process.env.DB_NAME]);
      if (invPaymentsCheck[0].count === 0) {
        await db.query(`
          CREATE TABLE IF NOT EXISTS invoice_payments (
            id INT AUTO_INCREMENT PRIMARY KEY,
            invoice_id INT NOT NULL,
            amount DECIMAL(10,2) NOT NULL,
            payment_method VARCHAR(50) DEFAULT 'Gateway',
            transaction_id VARCHAR(255) DEFAULT NULL UNIQUE,
            payment_date DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE
          ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
        `);
        console.log('Migration: Created invoice_payments table');
      }

      // 4. blog_seo
      const [blogSeoCheck] = await db.query("SELECT COUNT(*) as count FROM information_schema.tables WHERE table_schema = ? AND table_name = 'blog_seo'", [process.env.DB_NAME]);
      if (blogSeoCheck[0].count > 0) {
        const [seoCols] = await db.query("SELECT COLUMN_NAME FROM information_schema.columns WHERE table_schema = ? AND table_name = 'blog_seo'", [process.env.DB_NAME]);
        const seoColNames = seoCols.map(c => c.COLUMN_NAME);
        if (!seoColNames.includes('meta_keywords')) {
          await db.query("ALTER TABLE blog_seo ADD COLUMN meta_keywords VARCHAR(255) DEFAULT NULL, ADD COLUMN meta_robots VARCHAR(100) DEFAULT 'index, follow'");
          console.log('Migration: Added meta_keywords and meta_robots to blog_seo');
        }
      }

      // 5. blog_categories
      const [blogCatCheck] = await db.query("SELECT COUNT(*) as count FROM information_schema.tables WHERE table_schema = ? AND table_name = 'blog_categories'", [process.env.DB_NAME]);
      if (blogCatCheck[0].count > 0) {
        const [catCols] = await db.query("SELECT COLUMN_NAME FROM information_schema.columns WHERE table_schema = ? AND table_name = 'blog_categories'", [process.env.DB_NAME]);
        const catColNames = catCols.map(c => c.COLUMN_NAME);
        if (!catColNames.includes('parent_id')) {
          await db.query("ALTER TABLE blog_categories ADD COLUMN parent_id INT(11) DEFAULT NULL");
          console.log('Migration: Added parent_id to blog_categories');
        }
      }

      // End of migrations
      console.log('All database checks and migrations completed successfully!');
  } catch (error) {
    console.error('Failed to initialize database tables:', error);
    process.exit(1);
  }
}

module.exports = initializeDatabase;
