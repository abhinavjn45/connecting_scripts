const mysql = require('mysql2/promise');
require('dotenv').config();

async function createTables() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'connecting_scripts_db',
    port: process.env.DB_PORT || 3306
  });

  try {
    await connection.query(`
      CREATE TABLE IF NOT EXISTS blog_categories (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        slug VARCHAR(255) UNIQUE NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);
    console.log('Created blog_categories table');

    await connection.query(`
      CREATE TABLE IF NOT EXISTS blog_tags (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        slug VARCHAR(255) UNIQUE NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);
    console.log('Created blog_tags table');

    await connection.query(`
      CREATE TABLE IF NOT EXISTS blogs (
        id INT AUTO_INCREMENT PRIMARY KEY,
        author_id INT NOT NULL,
        title VARCHAR(255) NOT NULL,
        slug VARCHAR(255) UNIQUE NOT NULL,
        content LONGTEXT,
        excerpt TEXT,
        featured_image VARCHAR(255),
        status ENUM('draft', 'published', 'scheduled') DEFAULT 'draft',
        visibility ENUM('public', 'password_protected', 'private') DEFAULT 'public',
        password VARCHAR(255),
        published_at DATETIME NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE CASCADE
      );
    `);
    console.log('Created blogs table');

    await connection.query(`
      CREATE TABLE IF NOT EXISTS blog_category_map (
        blog_id INT NOT NULL,
        category_id INT NOT NULL,
        PRIMARY KEY (blog_id, category_id),
        FOREIGN KEY (blog_id) REFERENCES blogs(id) ON DELETE CASCADE,
        FOREIGN KEY (category_id) REFERENCES blog_categories(id) ON DELETE CASCADE
      );
    `);
    console.log('Created blog_category_map table');

    await connection.query(`
      CREATE TABLE IF NOT EXISTS blog_tag_map (
        blog_id INT NOT NULL,
        tag_id INT NOT NULL,
        PRIMARY KEY (blog_id, tag_id),
        FOREIGN KEY (blog_id) REFERENCES blogs(id) ON DELETE CASCADE,
        FOREIGN KEY (tag_id) REFERENCES blog_tags(id) ON DELETE CASCADE
      );
    `);
    console.log('Created blog_tag_map table');

    await connection.query(`
      CREATE TABLE IF NOT EXISTS blog_seo (
        blog_id INT PRIMARY KEY,
        focus_keyphrase VARCHAR(255),
        seo_title VARCHAR(255),
        meta_description TEXT,
        og_title VARCHAR(255),
        og_description TEXT,
        og_image VARCHAR(255),
        twitter_title VARCHAR(255),
        twitter_description TEXT,
        twitter_image VARCHAR(255),
        FOREIGN KEY (blog_id) REFERENCES blogs(id) ON DELETE CASCADE
      );
    `);
    console.log('Created blog_seo table');

  } catch (err) {
    console.error('Error:', err);
  } finally {
    await connection.end();
  }
}

createTables();
