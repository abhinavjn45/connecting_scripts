const express = require('express');
const router = express.Router();
const rateLimit = require('express-rate-limit');
const db = require('../config/db');

// Protect public routes against DoS (Max 20 requests per IP per 10 minutes)
const publicLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many requests. Please try again later.' }
});

router.use(publicLimiter);

// GET /api/public/invoice-verify/:invoice_number
router.get('/invoice-verify/:invoice_number', async (req, res) => {
  try {
    const [invoices] = await db.query(`
      SELECT i.invoice_number, i.issue_date, i.status, i.grand_total, i.currency,
             c.company_name as client_name, c.salutation as client_salutation, c.full_name as client_full_name,
             c.address_line1 as client_address, c.address_line2 as client_address_line2, c.landmark as client_landmark,
             c.city as client_city, c.state as client_state, c.pincode as client_zip_code, c.country as client_country
      FROM invoices i
      JOIN clients c ON i.client_id = c.id
      WHERE i.invoice_number = ? AND i.is_deleted = FALSE
    `, [req.params.invoice_number]);

    if (invoices.length === 0) {
      return res.status(404).json({ success: false, message: 'Invoice not found or invalid.' });
    }

    const invoice = invoices[0];
    
    // Resolve Client Name
    let mainName = invoice.client_name;
    if (!mainName) {
      mainName = invoice.client_salutation ? `${invoice.client_salutation} ${invoice.client_full_name}`.trim() : invoice.client_full_name;
    }

    // Get company settings to return company branding if needed
    const [rows] = await db.query(
      'SELECT setting_key, setting_value FROM site_settings WHERE setting_key IN (?)',
      [['invoice_company_name', 'invoice_logo_url', 'invoice_email', 'invoice_phone']]
    );
    const settings = {};
    rows.forEach(row => {
      settings[row.setting_key] = row.setting_value;
    });

    res.json({
      success: true,
      data: {
        invoice_number: invoice.invoice_number,
        issue_date: invoice.issue_date,
        status: invoice.status,
        grand_total: invoice.grand_total,
        currency: invoice.currency,
        client_name: mainName,
        company: {
          name: settings.invoice_company_name || 'Connecting Scripts',
          logo: settings.invoice_logo_url,
          email: settings.invoice_email,
          phone: settings.invoice_phone,
          address_line1: settings.invoice_address_line_1,
          address_line2: settings.invoice_address_line_2,
          landmark: settings.invoice_address_landmark,
          city: settings.invoice_city,
          district: settings.invoice_district,
          state: settings.invoice_state,
          country: settings.invoice_country,
          pincode: settings.invoice_pincode
        },
        client: {
          name: mainName,
          address: invoice.client_address,
          address_line2: invoice.client_address_line2,
          landmark: invoice.client_landmark,
          city: invoice.client_city,
          state: invoice.client_state,
          country: invoice.client_country,
          pincode: invoice.client_zip_code
        }
      }
    });
  } catch (error) {
    console.error('Error verifying invoice:', error);
    res.status(500).json({ success: false, message: 'Server error verifying invoice.' });
  }
});

const { generateInvoicePDF } = require('../services/pdfService');

const INVOICE_SETTINGS_KEYS = [
  'site_fullname', 'site_url', 'invoice_prefix', 'invoice_next_number', 'invoice_default_currency',
  'invoice_company_name', 'invoice_address_line_1', 'invoice_address_line_2', 
  'invoice_address_landmark', 'invoice_city', 'invoice_district', 'invoice_state', 
  'invoice_country', 'invoice_pincode', 'invoice_default_terms',
  'invoice_default_notes', 'invoice_logo_url', 'invoice_signature_url',
  'invoice_bank_name', 'invoice_bank_account_number', 'invoice_bank_ifsc', 'invoice_bank_branch',
  'invoice_email', 'invoice_phone', 'invoice_reg_institute', 'invoice_reg_label', 'invoice_reg_number', 'invoice_pan_number'
];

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

// GET /api/public/invoice-verify/:invoice_number/download
router.get('/invoice-verify/:invoice_number/download', async (req, res) => {
  try {
    const [invoices] = await db.query(`
      SELECT i.*, i.discount_value as discount_amount, i.terms_conditions as terms,
             c.company_name as client_name, c.email as client_email, c.address_line1 as client_address, c.address_line2 as client_address_line2, c.landmark as client_landmark,
             c.city as client_city, c.state as client_state, c.pincode as client_zip_code, c.country as client_country, c.phone as client_phone, c.salutation as client_salutation, c.full_name as client_full_name, c.gstin as client_gstin
      FROM invoices i
      JOIN clients c ON i.client_id = c.id
      WHERE i.invoice_number = ? AND i.is_deleted = FALSE
    `, [req.params.invoice_number]);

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
    console.error('Error generating public PDF:', error);
    res.status(500).json({ success: false, message: 'Failed to generate PDF' });
  }
});

module.exports = router;
