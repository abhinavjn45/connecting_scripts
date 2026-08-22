const express = require('express');
const router = express.Router();
const db = require('../config/db');
const verifyToken = require('../middleware/auth');
const auditService = require('../services/auditService');
const crypto = require('crypto');
const Razorpay = require('razorpay');
const { sendInvoiceEmail } = require('../services/emailService');
const { generateInvoicePDF } = require('../services/pdfService');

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

// Invoice-specific settings keys whitelist.
// Only these keys are needed for PDF generation and invoice emails.
// This prevents accidentally loading sensitive keys that may be stored in site_settings.
const INVOICE_SETTINGS_KEYS = [
  'invoice_company_name', 'invoice_prefix', 'invoice_next_number',
  'invoice_logo_url', 'invoice_signature_url', 'invoice_address_line_1', 'invoice_address_line_2',
  'invoice_address_landmark', 'invoice_city', 'invoice_district', 'invoice_state', 'invoice_country',
  'invoice_pincode', 'site_url', 'invoice_email', 'invoice_phone',
  'invoice_reg_institute', 'invoice_reg_label', 'invoice_reg_number', 'invoice_pan_number',
  'invoice_bank_name', 'invoice_bank_account_number', 'invoice_bank_ifsc', 'invoice_bank_branch',
  'invoice_currency', 'invoice_default_notes', 'invoice_default_terms'
];

// Fetch Settings helper — only fetches whitelisted invoice-related keys
const getSettings = async () => {
  const [rows] = await db.query(
    'SELECT setting_key, setting_value FROM site_settings WHERE setting_key IN (?)',
    [INVOICE_SETTINGS_KEYS]
  );
  const settings = {};
  rows.forEach(row => {
    settings[row.setting_key] = row.setting_value;
  });
  return settings;
};

// GET /api/invoices - List invoices
router.get('/', verifyToken, requirePermission('invoices', 'read'), async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const offset = (page - 1) * limit;
    const search = req.query.search || '';
    const status = req.query.status || '';

    let query = `
      SELECT i.*, c.company_name as client_name, c.email as client_email
      FROM invoices i
      JOIN clients c ON i.client_id = c.id
      WHERE i.is_deleted = FALSE
    `;
    const params = [];

    if (search) {
      query += ` AND (i.invoice_number LIKE ? OR c.company_name LIKE ?)`;
      params.push(`%${search}%`, `%${search}%`);
    }

    if (status) {
      query += ` AND i.status = ?`;
      params.push(status);
    }

    query += ` ORDER BY i.created_at DESC LIMIT ? OFFSET ?`;
    params.push(limit, offset);

    const [invoices] = await db.query(query, params);

    let countQuery = `
      SELECT COUNT(*) as total 
      FROM invoices i
      JOIN clients c ON i.client_id = c.id
      WHERE i.is_deleted = FALSE
    `;
    const countParams = [];
    if (search) {
      countQuery += ` AND (i.invoice_number LIKE ? OR c.company_name LIKE ?)`;
      countParams.push(`%${search}%`, `%${search}%`);
    }
    if (status) {
      countQuery += ` AND i.status = ?`;
      countParams.push(status);
    }
    const [countResult] = await db.query(countQuery, countParams);
    const total = countResult[0].total;

    res.json({
      success: true,
      invoices,
      total,
      page,
      totalPages: Math.ceil(total / limit)
    });
  } catch (error) {
    console.error('Error fetching invoices:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch invoices' });
  }
});

// GET /api/invoices/:id - Get full details
// SECURITY: Protected with verifyToken + read permission check.
// Previously this route had no authentication, exposing full client PII to anonymous callers.
router.get('/:id', verifyToken, requirePermission('invoices', 'read'), async (req, res) => {
  try {
    const [invoices] = await db.query(`
      SELECT i.*, i.discount_value as discount_amount, i.terms_conditions as terms, 
             c.company_name as client_name, c.email as client_email, c.address_line1 as client_address, c.address_line2 as client_address_line2, c.landmark as client_landmark,
             c.city as client_city, c.state as client_state, c.pincode as client_zip_code, c.country as client_country, c.phone as client_phone, c.salutation as client_salutation, c.full_name as client_full_name, c.gstin as client_gstin
      FROM invoices i
      JOIN clients c ON i.client_id = c.id
      WHERE i.id = ? AND i.is_deleted = FALSE
    `, [req.params.id]);

    if (invoices.length === 0) {
      return res.status(404).json({ success: false, message: 'Invoice not found' });
    }

    const invoice = invoices[0];
    const [items] = await db.query(`
      SELECT id, description, quantity, rate as unit_price, tax_percentage as tax_rate, total_amount as total 
      FROM invoice_items WHERE invoice_id = ?
    `, [invoice.id]);
    invoice.items = items;

    res.json({ success: true, invoice });
  } catch (error) {
    console.error('Error fetching invoice details:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch invoice details' });
  }
});

// POST /api/invoices - Create invoice
router.post('/', verifyToken, requirePermission('invoices', 'create'), async (req, res) => {
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();

    const { client_id, issue_date, due_date, currency, discount_amount, notes, terms, items, status } = req.body;

    if (!client_id || !issue_date || !due_date || !items || items.length === 0) {
      await connection.rollback();
      return res.status(400).json({ success: false, message: 'Missing required fields or items' });
    }

    // Generate Invoice Number
    const [settingsRows] = await connection.query('SELECT setting_key, setting_value FROM site_settings WHERE setting_key IN ("invoice_prefix", "invoice_next_number") FOR UPDATE');
    let prefix = 'INV-';
    let nextNum = 1001;
    settingsRows.forEach(row => {
      if (row.setting_key === 'invoice_prefix') prefix = row.setting_value;
      if (row.setting_key === 'invoice_next_number') nextNum = parseInt(row.setting_value);
    });

    const invoiceNumber = `${prefix}${String(nextNum).padStart(4, '0')}`;
    await connection.query('UPDATE site_settings SET setting_value = ? WHERE setting_key = "invoice_next_number"', [nextNum + 1]);

    let subtotal = 0;
    let tax_total = 0;
    const discount = parseFloat(discount_amount || 0);

    const processedItems = items.map(item => {
      const qty = parseFloat(item.quantity || 1);
      const price = parseFloat(item.unit_price || 0);
      const rate = parseFloat(item.tax_rate || 0);
      const taxAmt = (qty * price * rate) / 100;
      const tot = (qty * price) + taxAmt;
      
      subtotal += (qty * price);
      tax_total += taxAmt;

      return {
        id: crypto.randomUUID(),
        description: item.description,
        quantity: qty,
        unit_price: price,
        tax_rate: rate,
        tax_amount: taxAmt,
        total: tot
      };
    });

    const exact_grand_total = subtotal - discount + tax_total;
    const grand_total = exact_grand_total;
    const payment_mode = req.body.payment_mode || null;
    const [result] = await connection.query(`
      INSERT INTO invoices (client_id, invoice_number, issue_date, due_date, currency, subtotal, discount_value, tax_total, grand_total, payment_mode, status, notes, terms_conditions, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [client_id, invoiceNumber, issue_date, due_date, currency || 'INR', subtotal, discount, tax_total, grand_total, payment_mode, status || 'Draft', notes || null, terms || null, req.user.userId]);
    
    const invoiceId = result.insertId;

    for (const item of processedItems) {
      await connection.query(`
        INSERT INTO invoice_items (invoice_id, description, quantity, rate, tax_percentage, total_amount)
        VALUES (?, ?, ?, ?, ?, ?)
      `, [invoiceId, item.description, item.quantity, item.unit_price, item.tax_rate, item.total]);
    }

    await connection.commit();
    await auditService.logAction(req.user.userId, 'invoices', 'CREATE_INVOICE', JSON.stringify({ invoice_id: invoiceId, invoice_number: invoiceNumber }), req);

    res.status(201).json({ success: true, message: 'Invoice created successfully', invoiceId });
  } catch (error) {
    await connection.rollback();
    // SECURITY (MED-01): Log the full error server-side only — never expose error.message
    // in the response, as it can leak DB schema details or internal logic to attackers.
    console.error('Error creating invoice:', error.message);
    res.status(500).json({ success: false, message: 'Failed to create invoice.' });
  } finally {
    connection.release();
  }
});

// DELETE /api/invoices/:id - Soft Delete
router.delete('/:id', verifyToken, requirePermission('invoices', 'delete'), async (req, res) => {
  try {
    const [result] = await db.query('UPDATE invoices SET is_deleted = TRUE WHERE id = ?', [req.params.id]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Invoice not found' });
    }
    await auditService.logAction(req.user.userId, 'invoices', 'DELETE_INVOICE', JSON.stringify({ invoice_id: req.params.id }), req);
    res.json({ success: true, message: 'Invoice deleted successfully' });
  } catch (error) {
    console.error('Error deleting invoice:', error);
    res.status(500).json({ success: false, message: 'Failed to delete invoice' });
  }
});

// PUT /api/invoices/:id - Update invoice (only if draft)
router.put('/:id', verifyToken, requirePermission('invoices', 'update'), async (req, res) => {
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();

    const [existing] = await connection.query('SELECT status FROM invoices WHERE id = ? AND is_deleted = FALSE', [req.params.id]);
    if (existing.length === 0) {
      await connection.rollback();
      return res.status(404).json({ success: false, message: 'Invoice not found' });
    }

    const { client_id, issue_date, due_date, currency, discount_amount, notes, terms, items } = req.body;

    if (!client_id || !issue_date || !due_date || !items || items.length === 0) {
      await connection.rollback();
      return res.status(400).json({ success: false, message: 'Missing required fields or items' });
    }

    let subtotal = 0;
    let tax_total = 0;
    const discount = parseFloat(discount_amount || 0);

    const processedItems = items.map(item => {
      const qty = parseFloat(item.quantity || 1);
      const price = parseFloat(item.unit_price || 0);
      const rate = parseFloat(item.tax_rate || 0);
      const taxAmt = (qty * price * rate) / 100;
      const tot = (qty * price) + taxAmt;
      
      subtotal += (qty * price);
      tax_total += taxAmt;

      return {
        id: crypto.randomUUID(),
        description: item.description,
        quantity: qty,
        unit_price: price,
        tax_rate: rate,
        tax_amount: taxAmt,
        total: tot
      };
    });

    const exact_grand_total = subtotal - discount + tax_total;
    const grand_total = exact_grand_total;
    const payment_mode = req.body.payment_mode || null;
    const status = req.body.status || 'Draft';

    await connection.query(`
      UPDATE invoices SET 
        client_id = ?, issue_date = ?, due_date = ?, currency = ?, 
        subtotal = ?, discount_value = ?, tax_total = ?, grand_total = ?, payment_mode = ?, 
        status = ?, notes = ?, terms_conditions = ?
      WHERE id = ?
    `, [client_id, issue_date, due_date, currency || 'INR', subtotal, discount, tax_total, grand_total, payment_mode, status, notes || null, terms || null, req.params.id]);

    await connection.query('DELETE FROM invoice_items WHERE invoice_id = ?', [req.params.id]);

    for (const item of processedItems) {
      await connection.query(`
        INSERT INTO invoice_items (invoice_id, description, quantity, rate, tax_percentage, total_amount)
        VALUES (?, ?, ?, ?, ?, ?)
      `, [req.params.id, item.description, item.quantity, item.unit_price, item.tax_rate, item.total]);
    }

    await connection.commit();
    await auditService.logAction(req.user.userId, 'invoices', 'UPDATE_INVOICE', JSON.stringify({ invoice_id: req.params.id }), req);

    res.json({ success: true, message: 'Invoice updated successfully' });
  } catch (error) {
    await connection.rollback();
    console.error('Error updating invoice:', error);
    res.status(500).json({ success: false, message: 'Failed to update invoice' });
  } finally {
    connection.release();
  }
});

// POST /api/invoices/:id/mark-paid
router.post('/:id/mark-paid', verifyToken, requirePermission('invoices', 'update'), async (req, res) => {
  try {
    const { payment_method } = req.body;
    if (!payment_method) {
      return res.status(400).json({ success: false, message: 'Payment method is required' });
    }

    const [result] = await db.query(
      'UPDATE invoices SET status = "paid", payment_method = ? WHERE id = ? AND is_deleted = FALSE',
      [payment_method, req.params.id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Invoice not found' });
    }

    await auditService.logAction(req.user.userId, 'invoices', 'MARK_INVOICE_PAID', JSON.stringify({ invoice_id: req.params.id, method: payment_method }), req);
    res.json({ success: true, message: 'Invoice marked as paid' });
  } catch (error) {
    console.error('Error marking invoice paid:', error);
    res.status(500).json({ success: false, message: 'Failed to mark invoice as paid' });
  }
});

// POST /api/invoices/:id/send - Generate Razorpay link and send email
router.post('/:id/send', verifyToken, requirePermission('invoices', 'update'), async (req, res) => {
  try {
    const { payment_mode } = req.body; // e.g., 'Payment Gateway', 'Bank Transfer', 'Cash'
    
    const [invoices] = await db.query(`
      SELECT i.*, i.discount_value as discount_amount, i.terms_conditions as terms, 
             c.company_name as client_name, c.email as client_email, c.address_line1 as client_address,
             c.city as client_city, c.state as client_state, c.pincode as client_zip_code, c.country as client_country, c.phone as client_phone, c.gstin as client_gstin
      FROM invoices i
      JOIN clients c ON i.client_id = c.id
      WHERE i.id = ? AND i.is_deleted = FALSE
    `, [req.params.id]);

    if (invoices.length === 0) {
      return res.status(404).json({ success: false, message: 'Invoice not found' });
    }

    const invoice = invoices[0];
    const [items] = await db.query(`
      SELECT id, description, quantity, rate as unit_price, tax_percentage as tax_rate, total_amount as total 
      FROM invoice_items WHERE invoice_id = ?
    `, [invoice.id]);
    invoice.items = items;
    let short_url = null;

    if (payment_mode === 'Payment Gateway') {
      if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET) {
         return res.status(500).json({ success: false, message: 'Razorpay keys are not configured' });
      }

      const instance = new Razorpay({
        key_id: process.env.RAZORPAY_KEY_ID,
        key_secret: process.env.RAZORPAY_KEY_SECRET,
      });

      // Amount must be in subunits (e.g., paise)
      const amountInSubunits = Math.round(invoice.grand_total * 100);

      // Create Payment Link
      const paymentLinkReq = {
        amount: amountInSubunits,
        currency: invoice.currency,
        accept_partial: false,
        description: `Payment for Invoice ${invoice.invoice_number}`,
        customer: {
          name: invoice.client_name,
          email: invoice.client_email,
          contact: invoice.client_phone || undefined
        },
        notify: {
          sms: false,
          email: false // We will handle the email ourselves via Resend
        },
        reminder_enable: false,
        notes: {
          invoice_id: invoice.id
        }
      };

      const paymentLinkRes = await instance.paymentLink.create(paymentLinkReq);
      short_url = paymentLinkRes.short_url;

      await db.query(
        'UPDATE invoices SET status = "sent", razorpay_link_id = ?, razorpay_link_url = ? WHERE id = ?',
        [paymentLinkRes.id, short_url, invoice.id]
      );
    } else {
      await db.query('UPDATE invoices SET status = "sent" WHERE id = ?', [invoice.id]);
    }

    // Send Email via Resend
    const settings = await getSettings();
    const companyName = settings.invoice_company_name || 'Connecting Scripts';
    const subject = `Invoice ${invoice.invoice_number} from ${companyName}`;
    const heading = `Invoice ${invoice.invoice_number}`;
    
    let description = `Dear ${invoice.client_name},<br><br>Here is your invoice <strong>${invoice.invoice_number}</strong> for the amount of <strong>${invoice.currency} ${invoice.grand_total}</strong>.<br><br>`;
    
    if (payment_mode === 'Payment Gateway' && short_url) {
       description += `You can securely pay this invoice online by clicking the "Pay Now" button below.<br><br>`;
    } else {
       description += `Please review the invoice and process the payment via ${payment_mode}.<br><br>`;
       if (settings.invoice_bank_account_number) {
         description += `<strong>Bank Details for Transfer:</strong><br>
         Bank: ${settings.invoice_bank_name}<br>
         Account No: ${settings.invoice_bank_account_number}<br>
         IFSC: ${settings.invoice_bank_ifsc}<br><br>`;
       }
    }
    
    description += `A PDF copy of this invoice is attached to this email.`;

    // Generate PDF Buffer
    const pdfBuffer = await generateInvoicePDF(invoice, settings);

    await sendInvoiceEmail(invoice.client_email, subject, heading, description, short_url, pdfBuffer, invoice.invoice_number);

    await auditService.logAction(req.user.userId, 'invoices', 'SEND_INVOICE', JSON.stringify({ invoice_id: req.params.id, mode: payment_mode }), req);

    res.json({ success: true, message: 'Invoice sent successfully' });
  } catch (error) {
    console.error('Error sending invoice:', error);
    res.status(500).json({ success: false, message: 'Failed to send invoice' });
  }
});

// GET /api/invoices/:id/pdf - Generate and Download PDF
router.get('/:id/pdf', verifyToken, requirePermission('invoices', 'read'), async (req, res) => {
  try {
    const [invoices] = await db.query(`
      SELECT i.*, i.discount_value as discount_amount, i.terms_conditions as terms,
             c.company_name as client_name, c.email as client_email, c.address_line1 as client_address, c.address_line2 as client_address_line2, c.landmark as client_landmark,
             c.city as client_city, c.state as client_state, c.pincode as client_zip_code, c.country as client_country, c.phone as client_phone, c.salutation as client_salutation, c.full_name as client_full_name, c.gstin as client_gstin
      FROM invoices i
      JOIN clients c ON i.client_id = c.id
      WHERE i.id = ? AND i.is_deleted = FALSE
    `, [req.params.id]);

    if (invoices.length === 0) {
      return res.status(404).json({ success: false, message: 'Invoice not found' });
    }

    const invoice = invoices[0];
    const [items] = await db.query(`
      SELECT id, description, quantity, rate as unit_price, tax_percentage as tax_rate, total_amount as total 
      FROM invoice_items WHERE invoice_id = ?
    `, [invoice.id]);
    invoice.items = items;

    const settings = await getSettings();

    const pdfBuffer = await generateInvoicePDF(invoice, settings);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    if (req.query.download === 'true') {
      res.setHeader('Content-Disposition', `attachment; filename=invoice-${invoice.invoice_number}.pdf`);
    } else {
      res.setHeader('Content-Disposition', `inline; filename=invoice-${invoice.invoice_number}.pdf`);
    }
    res.send(pdfBuffer);
  } catch (error) {
    console.error('Error generating PDF:', error);
    res.status(500).json({ success: false, message: 'Failed to generate PDF' });
  }
});

module.exports = router;
