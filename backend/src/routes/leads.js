const router = require('express').Router();
const db = require('../config/db');
const { body } = require('express-validator');
const { validate } = require('../middleware/validator');
const verifyToken = require('../middleware/auth');
const { requirePermission } = require('../middleware/rbac');

// GET /api/leads - List all leads with pagination, search and filtering
router.get('/', verifyToken, requirePermission('leads', 'read'), async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 25;
    const offset = (page - 1) * limit;
    const { search, status, sortBy, sortOrder } = req.query;
    
    let whereClause = 'WHERE (is_deleted IS NULL OR is_deleted = 0)';
    let queryParams = [];

    if (search) {
      whereClause += ' AND (full_name LIKE ? OR email LIKE ? OR phone LIKE ? OR whatsapp LIKE ? OR business_name LIKE ?)';
      const searchParam = `%${search}%`;
      queryParams.push(searchParam, searchParam, searchParam, searchParam, searchParam);
    }

    if (status && status !== 'All') {
      whereClause += ' AND status = ?';
      queryParams.push(status);
    }

    const [[{ total }]] = await db.query(`SELECT COUNT(*) AS total FROM leads ${whereClause}`, queryParams);

    const sortColumns = {
      'lead': 'full_name',
      'email': 'email',
      'phone': 'phone',
      'status': 'status',
      'created_at': 'created_at'
    };
    const dbSortColumn = sortColumns[sortBy] || 'created_at';
    const dbSortOrder = sortOrder && sortOrder.toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

    const [leads] = await db.query(
      `SELECT * FROM leads ${whereClause} ORDER BY ${dbSortColumn} ${dbSortOrder} LIMIT ? OFFSET ?`,
      [...queryParams, limit, offset]
    );

    res.json({ success: true, leads, total, page, limit });
  } catch (error) {
    console.error(`[leads:GET] ${error.message}`);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// GET /api/leads/modules - Dummy endpoint
router.get('/modules', verifyToken, async (req, res) => {
  res.json({ success: true, modules: [] });
});

// GET /api/leads/:id - Get a single lead
router.get('/:id', verifyToken, requirePermission('leads', 'read'), async (req, res) => {
  try {
    const [rows] = await db.query('SELECT * FROM leads WHERE id = ? AND (is_deleted IS NULL OR is_deleted = 0)', [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ success: false, message: 'Lead not found' });
    res.json({ success: true, lead: rows[0] });
  } catch (error) {
    console.error(`[leads:GET/:id] ${error.message}`);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// POST /api/leads - Create a new lead
router.post('/', verifyToken, requirePermission('leads', 'create'), [
  body('full_name').trim().notEmpty().withMessage('Full name is required'),
  body('phone').trim().notEmpty().withMessage('Phone is required'),
  body('email').optional({ checkFalsy: true }).trim().isEmail().withMessage('Please provide a valid email address')
], validate, async (req, res) => {
  try {
    const {
      salutation, full_name, email, phone, whatsapp, services_needed,
      status, business_name, business_address, social_media_links, notes
    } = req.body;

    const created_by = req.user.userId;

    const query = `
      INSERT INTO leads (
        salutation, full_name, email, phone, whatsapp, services_needed,
        status, business_name, business_address, social_media_links, notes,
        created_by, updated_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;

    const values = [
      salutation || null,
      full_name,
      email || null,
      phone,
      whatsapp || null,
      services_needed ? JSON.stringify(services_needed) : null,
      status || 'captured',
      business_name || null,
      business_address || null,
      social_media_links ? JSON.stringify(social_media_links) : null,
      notes || null,
      created_by,
      created_by
    ];

    const [result] = await db.query(query, values);
    res.status(201).json({ success: true, message: 'Lead created successfully', leadId: result.insertId });
  } catch (error) {
    console.error(`[leads:POST] ${error.message}`);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// PUT /api/leads/:id - Update a lead
router.put('/:id', verifyToken, requirePermission('leads', 'update'), [
  body('full_name').trim().notEmpty().withMessage('Full name is required'),
  body('phone').trim().notEmpty().withMessage('Phone is required'),
  body('email').optional({ checkFalsy: true }).trim().isEmail().withMessage('Please provide a valid email address')
], validate, async (req, res) => {
  try {
    const {
      salutation, full_name, email, phone, whatsapp, services_needed,
      status, business_name, business_address, social_media_links, notes
    } = req.body;

    const updated_by = req.user.userId;

    const query = `
      UPDATE leads SET 
        salutation=?, full_name=?, email=?, phone=?, whatsapp=?, services_needed=?,
        status=?, business_name=?, business_address=?, social_media_links=?, notes=?,
        updated_by=?
      WHERE id = ? AND (is_deleted IS NULL OR is_deleted = 0)
    `;

    const values = [
      salutation || null,
      full_name,
      email || null,
      phone,
      whatsapp || null,
      services_needed ? JSON.stringify(services_needed) : null,
      status || 'captured',
      business_name || null,
      business_address || null,
      social_media_links ? JSON.stringify(social_media_links) : null,
      notes || null,
      updated_by,
      req.params.id
    ];

    const [result] = await db.query(query, values);
    if (result.affectedRows === 0) return res.status(404).json({ success: false, message: 'Lead not found' });
    
    res.json({ success: true, message: 'Lead updated successfully' });
  } catch (error) {
    console.error(`[leads:PUT] ${error.message}`);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// DELETE /api/leads/:id - Soft delete a lead (marks is_deleted=1, status='deleted')
router.delete('/:id', verifyToken, requirePermission('leads', 'delete'), async (req, res) => {
  try {
    const updated_by = req.user.userId;
    const [result] = await db.query(
      'UPDATE leads SET is_deleted = 1, status = \'deleted\', updated_by = ? WHERE id = ? AND (is_deleted IS NULL OR is_deleted = 0)',
      [updated_by, req.params.id]
    );
    if (result.affectedRows === 0) return res.status(404).json({ success: false, message: 'Lead not found' });
    res.json({ success: true, message: 'Lead deleted successfully' });
  } catch (error) {
    console.error(`[leads:DELETE] ${error.message}`);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

module.exports = router;
