const cron = require('node-cron');
const db = require('../config/db');
const { sendInvoiceEmail } = require('./emailService');

const initCronJobs = () => {
  // Run every day at midnight server time
  cron.schedule('0 0 * * *', async () => {
    console.log('[CRON] Running daily overdue invoice check...');
    try {
      // Find invoices that are 'sent' but due_date is in the past
      const [overdueInvoices] = await db.query(`
        SELECT i.*, c.company_name as client_name, c.email as client_email
        FROM invoices i
        JOIN clients c ON i.client_id = c.id
        WHERE i.status = 'sent' AND i.due_date < CURDATE() AND i.is_deleted = FALSE
      `);

      if (overdueInvoices.length === 0) {
        console.log('[CRON] No overdue invoices found.');
        return;
      }

      // Fetch settings once
      const [rows] = await db.query('SELECT setting_key, setting_value FROM site_settings');
      const settings = {};
      rows.forEach(row => {
        settings[row.setting_key] = row.setting_value;
      });
      const companyName = settings.invoice_company_name || 'Connecting Scripts';

      for (const invoice of overdueInvoices) {
        // Update status to 'overdue'
        await db.query('UPDATE invoices SET status = "overdue" WHERE id = ?', [invoice.id]);

        // Send Email
        const subject = `OVERDUE: Invoice ${invoice.invoice_number} from ${companyName}`;
        const heading = `Overdue Invoice Warning`;
        let description = `Dear ${invoice.client_name},<br><br>This is an automated reminder that your invoice <strong>${invoice.invoice_number}</strong> for the amount of <strong>${invoice.currency} ${invoice.grand_total}</strong> is now overdue (Due Date: ${new Date(invoice.due_date).toLocaleDateString()}).<br><br>Please process the payment as soon as possible to avoid any interruptions in service.`;
        
        let paymentLink = null;
        if (invoice.razorpay_link_url) {
          description += `<br><br>You can pay securely online via the button below.`;
          paymentLink = invoice.razorpay_link_url;
        } else if (settings.invoice_bank_account_number) {
           description += `<br><br><strong>Bank Details for Transfer:</strong><br>
           Bank: ${settings.invoice_bank_name}<br>
           Account No: ${settings.invoice_bank_account_number}<br>
           IFSC: ${settings.invoice_bank_ifsc}<br>`;
        }

        await sendInvoiceEmail(invoice.client_email, subject, heading, description, paymentLink);
        console.log(`[CRON] Marked invoice ${invoice.invoice_number} as overdue and sent email to ${invoice.client_email}`);
      }
    } catch (error) {
      console.error('[CRON] Error checking overdue invoices:', error);
    }
  });
};

module.exports = {
  initCronJobs
};
