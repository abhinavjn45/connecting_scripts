const router = require('express').Router();
const db = require('../config/db');
const { body } = require('express-validator');
const { validate } = require('../middleware/validator');
const verifyToken = require('../middleware/auth');
const { requirePermission } = require('../middleware/rbac');

// Helper to safely parse JSON or return null
const safeJSONParse = (val) => {
  try {
    return JSON.parse(val);
  } catch (e) {
    return null;
  }
};

// GET /api/leads - List all leads with pagination, search and filtering
router.get('/', verifyToken, requirePermission('leads', 'read'), async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 25;
    const offset = (page - 1) * limit;
    const { search, status, sortBy, sortOrder } = req.query;
    
    let whereClause = 'WHERE 1=1';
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
    console.error('Error fetching leads:', error);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// GET /api/leads/modules - Dummy endpoint to satisfy existing frontend logic if it queries this
router.get('/modules', verifyToken, async (req, res) => {
  res.json({ success: true, modules: [] });
});

// GET /api/leads/:id - Get a single lead
router.get('/:id', verifyToken, requirePermission('leads', 'read'), async (req, res) => {
  try {
    const [rows] = await db.query('SELECT * FROM leads WHERE id = ?', [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ success: false, message: 'Lead not found' });
    res.json({ success: true, lead: rows[0] });
  } catch (error) {
    console.error('Error fetching lead:', error);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// POST /api/leads - Create a new lead
router.post('/', verifyToken, requirePermission('leads', 'create'), [
  body('full_name').trim().notEmpty().withMessage('Full name is required'),
  body('phone').trim().notEmpty().withMessage('Phone is required'),
  body('whatsapp').trim().notEmpty().withMessage('WhatsApp is required')
], validate, async (req, res) => {
  try {
    const {
      salutation, full_name, email, phone, whatsapp, services_needed,
      status, business_name, business_address, social_media_links, notes
    } = req.body;

    const query = `
      INSERT INTO leads (
        salutation, full_name, email, phone, whatsapp, services_needed,
        status, business_name, business_address, social_media_links, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;

    const values = [
      salutation || null,
      full_name,
      email || null,
      phone,
      whatsapp,
      services_needed ? JSON.stringify(services_needed) : null,
      status || 'captured',
      business_name || null,
      business_address || null,
      social_media_links ? JSON.stringify(social_media_links) : null,
      notes || null
    ];

    const [result] = await db.query(query, values);
    res.status(201).json({ success: true, message: 'Lead created successfully', leadId: result.insertId });
  } catch (error) {
    console.error('Error creating lead:', error);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// PUT /api/leads/:id - Update a lead
router.put('/:id', verifyToken, requirePermission('leads', 'update'), [
  body('full_name').trim().notEmpty().withMessage('Full name is required'),
  body('phone').trim().notEmpty().withMessage('Phone is required'),
  body('whatsapp').trim().notEmpty().withMessage('WhatsApp is required')
], validate, async (req, res) => {
  try {
    const {
      salutation, full_name, email, phone, whatsapp, services_needed,
      status, business_name, business_address, social_media_links, notes
    } = req.body;

    const query = `
      UPDATE leads SET 
        salutation=?, full_name=?, email=?, phone=?, whatsapp=?, services_needed=?,
        status=?, business_name=?, business_address=?, social_media_links=?, notes=?
      WHERE id = ?
    `;

    const values = [
      salutation || null,
      full_name,
      email || null,
      phone,
      whatsapp,
      services_needed ? JSON.stringify(services_needed) : null,
      status || 'captured',
      business_name || null,
      business_address || null,
      social_media_links ? JSON.stringify(social_media_links) : null,
      notes || null,
      req.params.id
    ];

    const [result] = await db.query(query, values);
    if (result.affectedRows === 0) return res.status(404).json({ success: false, message: 'Lead not found' });
    
    res.json({ success: true, message: 'Lead updated successfully' });
  } catch (error) {
    console.error('Error updating lead:', error);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// DELETE /api/leads/:id - Delete a lead
router.delete('/:id', verifyToken, requirePermission('leads', 'delete'), async (req, res) => {
  try {
    const [result] = await db.query('DELETE FROM leads WHERE id = ?', [req.params.id]);
    if (result.affectedRows === 0) return res.status(404).json({ success: false, message: 'Lead not found' });
    res.json({ success: true, message: 'Lead deleted successfully' });
  } catch (error) {
    console.error('Error deleting lead:', error);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

module.exports = router;
