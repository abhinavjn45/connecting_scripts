const express = require('express');
const router = express.Router();
const { body, validationResult } = require('express-validator');
const db = require('../config/db');
const verifyToken = require('../middleware/auth');
const auditService = require('../services/auditService');

// Middleware to check specific module permissions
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

const generateSlug = (name) => {
  return name.toString().toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^\w\-]+/g, '')
    .replace(/\-\-+/g, '-')
    .replace(/^-+/, '')
    .replace(/-+$/, '');
};

// ==========================================
// CATEGORIES
// ==========================================

// GET /api/blog-taxonomies/categories
router.get('/categories', async (req, res) => {
  try {
    const [categories] = await db.query('SELECT * FROM blog_categories ORDER BY name ASC');
    res.json({ success: true, categories });
  } catch (error) {
    console.error('Error fetching categories:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch categories.' });
  }
});

// POST /api/blog-taxonomies/categories
router.post('/categories', verifyToken, requirePermission('blogs', 'create'),
  [body('name').trim().notEmpty().withMessage('Category name is required')],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ success: false, errors: errors.array() });

    let { name, slug, parent_id } = req.body;
    slug = slug ? generateSlug(slug) : generateSlug(name);
    
    // Ensure parent_id is either a number or null
    const parsedParentId = parent_id ? parseInt(parent_id, 10) : null;

    try {
      // Check for duplicate slug
      const [existing] = await db.query('SELECT id FROM blog_categories WHERE slug = ?', [slug]);
      if (existing.length > 0) {
        return res.status(400).json({ success: false, message: 'Category with this slug already exists.' });
      }

      const [result] = await db.query('INSERT INTO blog_categories (name, slug, parent_id) VALUES (?, ?, ?)', [name, slug, parsedParentId]);
      
      await auditService.logAction(req.user.userId, 'blogs', 'CREATE_CATEGORY', JSON.stringify({ category_id: result.insertId, name, parent_id: parsedParentId }), req);
      
      res.json({ success: true, message: 'Category created successfully.', category: { id: result.insertId, name, slug, parent_id: parsedParentId } });
    } catch (error) {
      console.error('Error creating category:', error);
      res.status(500).json({ success: false, message: 'Failed to create category.' });
    }
  }
);

// DELETE /api/blog-taxonomies/categories/:id
router.delete('/categories/:id', verifyToken, requirePermission('blogs', 'delete'), async (req, res) => {
  try {
    await db.query('DELETE FROM blog_categories WHERE id = ?', [req.params.id]);
    await auditService.logAction(req.user.userId, 'blogs', 'DELETE_CATEGORY', JSON.stringify({ category_id: req.params.id }), req);
    res.json({ success: true, message: 'Category deleted successfully.' });
  } catch (error) {
    console.error('Error deleting category:', error);
    res.status(500).json({ success: false, message: 'Failed to delete category.' });
  }
});

// ==========================================
// TAGS
// ==========================================

// GET /api/blog-taxonomies/tags
router.get('/tags', async (req, res) => {
  try {
    const [tags] = await db.query('SELECT * FROM blog_tags ORDER BY name ASC');
    res.json({ success: true, tags });
  } catch (error) {
    console.error('Error fetching tags:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch tags.' });
  }
});

// POST /api/blog-taxonomies/tags
router.post('/tags', verifyToken, requirePermission('blogs', 'create'),
  [body('name').trim().notEmpty().withMessage('Tag name is required')],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ success: false, errors: errors.array() });

    let { name, slug } = req.body;
    slug = slug ? generateSlug(slug) : generateSlug(name);

    try {
      const [existing] = await db.query('SELECT id FROM blog_tags WHERE slug = ?', [slug]);
      if (existing.length > 0) {
        return res.status(400).json({ success: false, message: 'Tag with this slug already exists.' });
      }

      const [result] = await db.query('INSERT INTO blog_tags (name, slug) VALUES (?, ?)', [name, slug]);
      
      await auditService.logAction(req.user.userId, 'blogs', 'CREATE_TAG', JSON.stringify({ tag_id: result.insertId, name }), req);
      
      res.json({ success: true, message: 'Tag created successfully.', tag: { id: result.insertId, name, slug } });
    } catch (error) {
      console.error('Error creating tag:', error);
      res.status(500).json({ success: false, message: 'Failed to create tag.' });
    }
  }
);

// DELETE /api/blog-taxonomies/tags/:id
router.delete('/tags/:id', verifyToken, requirePermission('blogs', 'delete'), async (req, res) => {
  try {
    await db.query('DELETE FROM blog_tags WHERE id = ?', [req.params.id]);
    await auditService.logAction(req.user.userId, 'blogs', 'DELETE_TAG', JSON.stringify({ tag_id: req.params.id }), req);
    res.json({ success: true, message: 'Tag deleted successfully.' });
  } catch (error) {
    console.error('Error deleting tag:', error);
    res.status(500).json({ success: false, message: 'Failed to delete tag.' });
  }
});

module.exports = router;
