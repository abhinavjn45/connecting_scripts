const express = require('express');
const router = express.Router();
const { body, validationResult } = require('express-validator');
const db = require('../config/db');
const verifyToken = require('../middleware/auth');
const auditService = require('../services/auditService');

// Middleware to check permissions
const requirePermission = (moduleKey, action) => {
  return async (req, res, next) => {
    if (req.user.role === 'Super Admin') return next();

    try {
      const [rows] = await db.query(
        `SELECT can_${action} as has_permission FROM user_module_permissions WHERE user_id = ? AND module_key = ?`,
        [req.user.userId, moduleKey]
      );
      if (rows.length === 0 || rows[0].has_permission !== 1) {
        return res.status(403).json({ success: false, message: `Access denied. You lack ${action} permission for ${moduleKey}.` });
      }
      next();
    } catch (error) {
      console.error(`Permission check error:`, error);
      res.status(500).json({ success: false, message: 'Server error during authorization.' });
    }
  };
};

const generateSlug = (title) => {
  return title.toString().toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^\w\-]+/g, '')
    .replace(/\-\-+/g, '-')
    .replace(/^-+/, '')
    .replace(/-+$/, '');
};

// GET /api/blogs
router.get('/', async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const offset = (page - 1) * limit;
    const isPublic = req.query.public === 'true';

    // New filters
    const search = req.query.search || '';
    const status = req.query.status || 'All';
    let sortBy = req.query.sortBy || 'created_at';
    let sortOrder = req.query.sortOrder || 'DESC';

    // Validate sort order to prevent SQL injection
    if (!['ASC', 'DESC'].includes(sortOrder.toUpperCase())) {
      sortOrder = 'DESC';
    }

    // Map sortBy to actual columns to prevent SQL injection
    const sortColumns = {
      title: 'b.title',
      author_name: 'author_name',
      status: 'b.status',
      created_at: 'b.created_at',
      published_at: 'b.published_at'
    };
    if (!sortColumns[sortBy]) {
      sortBy = 'created_at';
    }
    const sortColumn = sortColumns[sortBy];

    let whereConditions = [];
    let queryParams = [];

    if (isPublic) {
      whereConditions.push("b.status = 'published'");
      whereConditions.push("(b.published_at IS NULL OR b.published_at <= NOW())");
    } else {
      if (status !== 'All') {
        whereConditions.push("b.status = ?");
        queryParams.push(status.toLowerCase());
      }
    }

    if (search) {
      whereConditions.push("(b.title LIKE ? OR b.slug LIKE ? OR CONCAT(u.first_name, ' ', u.last_name) LIKE ?)");
      queryParams.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }

    // Always exclude soft-deleted blogs
    whereConditions.push('(b.is_deleted IS NULL OR b.is_deleted = 0)');

    const whereClause = whereConditions.length > 0 ? 'WHERE ' + whereConditions.join(' AND ') : '';

    const [blogs] = await db.query(`
      SELECT b.id, b.title, b.slug, b.excerpt, b.featured_image, b.status, b.visibility, b.published_at, b.created_at, CONCAT(u.first_name, ' ', u.last_name) as author_name 
      FROM blogs b
      LEFT JOIN users u ON b.author_id = u.id
      ${whereClause}
      ORDER BY ${sortColumn} ${sortOrder}
      LIMIT ? OFFSET ?
    `, [...queryParams, limit, offset]);

    const [totalRows] = await db.query(`
      SELECT COUNT(*) as count 
      FROM blogs b
      LEFT JOIN users u ON b.author_id = u.id
      ${whereClause}
    `, queryParams);
    const total = totalRows[0].count;

    // Attach categories for the list view
    for (let blog of blogs) {
      const [cats] = await db.query(`
        SELECT c.id, c.name FROM blog_categories c
        JOIN blog_category_map m ON c.id = m.category_id
        WHERE m.blog_id = ?
      `, [blog.id]);
      blog.categories = cats;
    }

    res.json({ success: true, blogs, total, page, limit });
  } catch (error) {
    console.error('Error fetching blogs:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch blogs.' });
  }
});

// GET /api/blogs/:id (or slug)
router.get('/:id', async (req, res) => {
  try {
    const isPublic = req.query.public === 'true';
    let whereClause = "WHERE (b.id = ? OR b.slug = ?) AND (b.is_deleted IS NULL OR b.is_deleted = 0)";
    if (isPublic) {
      whereClause += " AND b.status = 'published' AND (b.published_at IS NULL OR b.published_at <= NOW())";
    }

    const [blogs] = await db.query(`SELECT b.*, CONCAT(u.first_name, ' ', u.last_name) as author_name FROM blogs b LEFT JOIN users u ON b.author_id = u.id ${whereClause}`, [req.params.id, req.params.id]);
    if (blogs.length === 0) return res.status(404).json({ success: false, message: 'Blog not found.' });
    
    const blog = blogs[0];

    if (isPublic && blog.visibility === 'password_protected') {
      if (req.query.password !== blog.password) {
        blog.content = null;
        blog.requires_password = true;
      } else {
        blog.requires_password = false;
      }
    }
    
    // Do not leak password to public
    if (isPublic) delete blog.password;

    const [seo] = await db.query(`SELECT * FROM blog_seo WHERE blog_id = ?`, [blog.id]);
    blog.seo = seo.length > 0 ? seo[0] : {};

    const [categories] = await db.query(`SELECT category_id as id FROM blog_category_map WHERE blog_id = ?`, [blog.id]);
    blog.categories = categories.map(c => c.id);

    const [tags] = await db.query(`SELECT tag_id as id FROM blog_tag_map WHERE blog_id = ?`, [blog.id]);
    blog.tags = tags.map(t => t.id);

    res.json({ success: true, blog });
  } catch (error) {
    console.error('Error fetching blog:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch blog.' });
  }
});

// Helper for validations
const blogValidations = [
  body('title').trim().notEmpty().withMessage('Title is required'),
  body('content').optional(),
  body('status').isIn(['draft', 'published', 'scheduled']),
  body('visibility').isIn(['public', 'password_protected', 'private']),
  body('password').optional().trim().escape(),
  body('published_at').optional({ checkFalsy: true }).isISO8601()
];

// POST /api/blogs
router.post('/', verifyToken, requirePermission('blogs', 'create'), blogValidations, async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ success: false, errors: errors.array() });

  const {
    title, content, excerpt, featured_image, status, visibility, password, published_at,
    categories, tags, seo
  } = req.body;

  let slug = req.body.slug ? generateSlug(req.body.slug) : generateSlug(title);

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();

    // Check slug uniqueness
    const [existing] = await connection.query('SELECT id FROM blogs WHERE slug = ?', [slug]);
    if (existing.length > 0) {
      slug = slug + '-' + Date.now();
    }

    const [result] = await connection.query(`
      INSERT INTO blogs (author_id, title, slug, content, excerpt, featured_image, status, visibility, password, published_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [req.user.userId, title, slug, content, excerpt, featured_image, status, visibility, password || null, published_at || null]);

    const blogId = result.insertId;

    // Insert Taxonomies
    if (categories && Array.isArray(categories)) {
      for (const catId of categories) {
        await connection.query('INSERT INTO blog_category_map (blog_id, category_id) VALUES (?, ?)', [blogId, catId]);
      }
    }
    if (tags && Array.isArray(tags)) {
      for (const tagId of tags) {
        await connection.query('INSERT INTO blog_tag_map (blog_id, tag_id) VALUES (?, ?)', [blogId, tagId]);
      }
    }

    // Insert SEO
    if (seo && typeof seo === 'object') {
      await connection.query(`
        INSERT INTO blog_seo (blog_id, focus_keyphrase, seo_title, meta_description, og_title, og_description, og_image, twitter_title, twitter_description, twitter_image, meta_keywords, meta_robots)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `, [
        blogId, seo.focus_keyphrase, seo.seo_title, seo.meta_description,
        seo.og_title, seo.og_description, seo.og_image,
        seo.twitter_title, seo.twitter_description, seo.twitter_image,
        seo.meta_keywords, seo.meta_robots || 'index, follow'
      ]);
    }

    await connection.commit();
    await auditService.logAction(req.user.userId, 'blogs', 'CREATE_BLOG', JSON.stringify({ blog_id: blogId, title }), req);
    
    res.json({ success: true, message: 'Blog created successfully.', blogId });
  } catch (error) {
    await connection.rollback();
    console.error('Error creating blog:', error);
    res.status(500).json({ success: false, message: 'Failed to create blog.' });
  } finally {
    connection.release();
  }
});

// PUT /api/blogs/:id
router.put('/:id', verifyToken, requirePermission('blogs', 'update'), blogValidations, async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ success: false, errors: errors.array() });

  const blogId = req.params.id;
  const {
    title, content, excerpt, featured_image, status, visibility, password, published_at,
    categories, tags, seo
  } = req.body;

  let slug = req.body.slug ? generateSlug(req.body.slug) : generateSlug(title);

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();

    const [existing] = await connection.query('SELECT id FROM blogs WHERE slug = ? AND id != ?', [slug, blogId]);
    if (existing.length > 0) {
      slug = slug + '-' + Date.now();
    }

    await connection.query(`
      UPDATE blogs SET title = ?, slug = ?, content = ?, excerpt = ?, featured_image = ?, status = ?, visibility = ?, password = ?, published_at = ?
      WHERE id = ?
    `, [title, slug, content, excerpt, featured_image, status, visibility, password || null, published_at || null, blogId]);

    // Update Taxonomies
    await connection.query('DELETE FROM blog_category_map WHERE blog_id = ?', [blogId]);
    if (categories && Array.isArray(categories)) {
      for (const catId of categories) {
        await connection.query('INSERT INTO blog_category_map (blog_id, category_id) VALUES (?, ?)', [blogId, catId]);
      }
    }

    await connection.query('DELETE FROM blog_tag_map WHERE blog_id = ?', [blogId]);
    if (tags && Array.isArray(tags)) {
      for (const tagId of tags) {
        await connection.query('INSERT INTO blog_tag_map (blog_id, tag_id) VALUES (?, ?)', [blogId, tagId]);
      }
    }

    // Update SEO
    await connection.query('DELETE FROM blog_seo WHERE blog_id = ?', [blogId]);
    if (seo && typeof seo === 'object') {
      await connection.query(`
        INSERT INTO blog_seo (blog_id, focus_keyphrase, seo_title, meta_description, og_title, og_description, og_image, twitter_title, twitter_description, twitter_image, meta_keywords, meta_robots)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `, [
        blogId, seo.focus_keyphrase, seo.seo_title, seo.meta_description,
        seo.og_title, seo.og_description, seo.og_image,
        seo.twitter_title, seo.twitter_description, seo.twitter_image,
        seo.meta_keywords, seo.meta_robots || 'index, follow'
      ]);
    }

    await connection.commit();
    await auditService.logAction(req.user.userId, 'blogs', 'UPDATE_BLOG', JSON.stringify({ blog_id: blogId, title }), req);
    
    res.json({ success: true, message: 'Blog updated successfully.' });
  } catch (error) {
    await connection.rollback();
    console.error('Error updating blog:', error);
    res.status(500).json({ success: false, message: 'Failed to update blog.' });
  } finally {
    connection.release();
  }
});

// DELETE /api/blogs/:id — Soft delete
router.delete('/:id', verifyToken, requirePermission('blogs', 'delete'), async (req, res) => {
  try {
    const [result] = await db.query(
      "UPDATE blogs SET is_deleted = 1, status = 'deleted' WHERE id = ? AND (is_deleted IS NULL OR is_deleted = 0)",
      [req.params.id]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Blog not found.' });
    }
    await auditService.logAction(req.user.userId, 'blogs', 'DELETE_BLOG', JSON.stringify({ blog_id: req.params.id }), req);
    res.json({ success: true, message: 'Blog deleted successfully.' });
  } catch (error) {
    console.error(`[blogs:DELETE] ${error.message}`);
    res.status(500).json({ success: false, message: 'Failed to delete blog.' });
  }
});

// POST /api/blogs/restore/:id — Restore a soft-deleted blog
router.post('/restore/:id', verifyToken, requirePermission('blogs', 'update'), async (req, res) => {
  try {
    const [result] = await db.query(
      "UPDATE blogs SET is_deleted = 0, status = 'draft' WHERE id = ? AND is_deleted = 1",
      [req.params.id]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Blog not found or not deleted.' });
    }
    await auditService.logAction(req.user.userId, 'blogs', 'RESTORE_BLOG', JSON.stringify({ blog_id: req.params.id }), req);
    res.json({ success: true, message: 'Blog restored successfully as draft.' });
  } catch (error) {
    console.error(`[blogs:RESTORE] ${error.message}`);
    res.status(500).json({ success: false, message: 'Failed to restore blog.' });
  }
});

module.exports = router;
