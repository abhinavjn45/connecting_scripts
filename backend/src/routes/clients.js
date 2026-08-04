const router = require('express').Router();
const db = require('../config/db');
const { body } = require('express-validator');
const { validate } = require('../middleware/validator');
const verifyToken = require('../middleware/auth');
const { requirePermission } = require('../middleware/rbac');

// Helper to safely parse JSON or return null
const safeJSONParse = (val) => {
  try {
    return typeof val === 'string' ? JSON.parse(val) : val;
  } catch (e) {
    return null;
  }
};

// GET /api/clients - List all clients with pagination, search and filtering
router.get('/', verifyToken, requirePermission('clients', 'read'), async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 25;
    const offset = (page - 1) * limit;
    const { search, status, sortBy, sortOrder } = req.query;
    
    let whereClause = 'WHERE (is_deleted IS NULL OR is_deleted = 0)';
    let queryParams = [];

    if (search) {
      whereClause += ' AND (full_name LIKE ? OR company_name LIKE ? OR email LIKE ? OR phone LIKE ? OR whatsapp LIKE ?)';
      const searchParam = `%${search}%`;
      queryParams.push(searchParam, searchParam, searchParam, searchParam, searchParam);
    }

    if (status && status !== 'All') {
      whereClause += ' AND status = ?';
      queryParams.push(status);
    }

    const [[{ total }]] = await db.query(`SELECT COUNT(*) AS total FROM clients ${whereClause}`, queryParams);

    const sortColumns = {
      'client': 'full_name',
      'full_name': 'full_name',
      'company': 'company_name',
      'email': 'email',
      'phone': 'phone',
      'status': 'status',
      'onboarding_date': 'onboarding_date',
      'created_at': 'created_at'
    };
    const dbSortColumn = sortColumns[sortBy] || 'created_at';
    const dbSortOrder = sortOrder && sortOrder.toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

    const [clients] = await db.query(
      `SELECT * FROM clients ${whereClause} ORDER BY ${dbSortColumn} ${dbSortOrder} LIMIT ? OFFSET ?`,
      [...queryParams, limit, offset]
    );

    res.json({ success: true, clients, total, page, limit });
  } catch (error) {
    console.error(`[clients:GET] ${error.message}`);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// GET /api/clients/:id - Get a single client
router.get('/:id', verifyToken, requirePermission('clients', 'read'), async (req, res) => {
  try {
    const [rows] = await db.query('SELECT * FROM clients WHERE id = ? AND (is_deleted IS NULL OR is_deleted = 0)', [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ success: false, message: 'Client not found' });
    res.json({ success: true, client: rows[0] });
  } catch (error) {
    console.error(`[clients:GET/:id] ${error.message}`);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// POST /api/clients - Create a new client
router.post('/', verifyToken, requirePermission('clients', 'create'), [
  body('full_name').trim().notEmpty().withMessage('Full name is required'),
  body('phone').trim().notEmpty().withMessage('Phone is required'),
  body('email').optional({ checkFalsy: true }).trim().isEmail().withMessage('Please provide a valid email address'),
  body('gstin').optional({ checkFalsy: true }).trim().isLength({ max: 15 }).withMessage('GSTIN must be at most 15 characters'),
  body('pincode').optional({ checkFalsy: true }).trim().isLength({ max: 10 }).withMessage('Pincode is too long')
], validate, async (req, res) => {
  try {
    const {
      salutation, full_name, company_name, email, phone, whatsapp,
      address_line1, address_line2, landmark, country, state, city, pincode,
      services_provided, status, social_media_links, notes,
      gstin, industry, lead_source, secondary_contact, onboarding_date
    } = req.body;

    const created_by = req.user.userId;

    const query = `
      INSERT INTO clients (
        salutation, full_name, company_name, email, phone, whatsapp,
        address_line1, address_line2, landmark, country, state, city, pincode,
        services_provided, status, social_media_links, notes,
        gstin, industry, lead_source, secondary_contact, onboarding_date,
        created_by, updated_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;

    const values = [
      salutation || null,
      full_name,
      company_name || null,
      email || null,
      phone,
      whatsapp || null,
      address_line1 || null,
      address_line2 || null,
      landmark || null,
      country || null,
      state || null,
      city || null,
      pincode || null,
      services_provided ? JSON.stringify(services_provided) : null,
      status || 'active',
      social_media_links ? JSON.stringify(social_media_links) : null,
      notes || null,
      gstin || null,
      industry || null,
      lead_source || null,
      secondary_contact ? JSON.stringify(secondary_contact) : null,
      onboarding_date || null,
      created_by,
      created_by
    ];

    const [result] = await db.query(query, values);
    res.status(201).json({ success: true, message: 'Client created successfully', clientId: result.insertId });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(400).json({ success: false, message: 'A client with this email already exists.' });
    }
    console.error(`[clients:POST] ${error.message}`);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// PUT /api/clients/:id - Update a client
router.put('/:id', verifyToken, requirePermission('clients', 'update'), [
  body('full_name').trim().notEmpty().withMessage('Full name is required'),
  body('phone').trim().notEmpty().withMessage('Phone is required'),
  body('email').optional({ checkFalsy: true }).trim().isEmail().withMessage('Please provide a valid email address'),
  body('gstin').optional({ checkFalsy: true }).trim().isLength({ max: 15 }).withMessage('GSTIN must be at most 15 characters'),
  body('pincode').optional({ checkFalsy: true }).trim().isLength({ max: 10 }).withMessage('Pincode is too long')
], validate, async (req, res) => {
  try {
    const {
      salutation, full_name, company_name, email, phone, whatsapp,
      address_line1, address_line2, landmark, country, state, city, pincode,
      services_provided, status, social_media_links, notes,
      gstin, industry, lead_source, secondary_contact, onboarding_date
    } = req.body;

    const updated_by = req.user.userId;

    const query = `
      UPDATE clients SET 
        salutation=?, full_name=?, company_name=?, email=?, phone=?, whatsapp=?,
        address_line1=?, address_line2=?, landmark=?, country=?, state=?, city=?, pincode=?,
        services_provided=?, status=?, social_media_links=?, notes=?,
        gstin=?, industry=?, lead_source=?, secondary_contact=?, onboarding_date=?,
        updated_by=?
      WHERE id = ? AND (is_deleted IS NULL OR is_deleted = 0)
    `;

    const values = [
      salutation || null,
      full_name,
      company_name || null,
      email || null,
      phone,
      whatsapp || null,
      address_line1 || null,
      address_line2 || null,
      landmark || null,
      country || null,
      state || null,
      city || null,
      pincode || null,
      services_provided ? JSON.stringify(services_provided) : null,
      status || 'active',
      social_media_links ? JSON.stringify(social_media_links) : null,
      notes || null,
      gstin || null,
      industry || null,
      lead_source || null,
      secondary_contact ? JSON.stringify(secondary_contact) : null,
      onboarding_date || null,
      updated_by,
      req.params.id
    ];

    const [result] = await db.query(query, values);
    if (result.affectedRows === 0) return res.status(404).json({ success: false, message: 'Client not found' });
    
    res.json({ success: true, message: 'Client updated successfully' });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(400).json({ success: false, message: 'A client with this email already exists.' });
    }
    console.error(`[clients:PUT] ${error.message}`);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// DELETE /api/clients/:id - Soft delete a client (marks is_deleted=1, status='deleted')
router.delete('/:id', verifyToken, requirePermission('clients', 'delete'), async (req, res) => {
  try {
    const updated_by = req.user.userId;
    const [result] = await db.query(
      'UPDATE clients SET is_deleted = 1, status = \'deleted\', updated_by = ? WHERE id = ? AND (is_deleted IS NULL OR is_deleted = 0)',
      [updated_by, req.params.id]
    );
    if (result.affectedRows === 0) return res.status(404).json({ success: false, message: 'Client not found' });
    res.json({ success: true, message: 'Client deleted successfully' });
  } catch (error) {
    console.error(`[clients:DELETE] ${error.message}`);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

module.exports = router;
