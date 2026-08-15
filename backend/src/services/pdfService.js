const PDFDocument = require('pdfkit');

// Helper to fetch image buffer from URL
const fetchImageBuffer = async (url) => {
  if (!url) return null;
  try {
    // PDFKit doesn't support SVGs, so ask Cloudinary to convert it to PNG automatically
    if (url.includes('res.cloudinary.com') && url.toLowerCase().endsWith('.svg')) {
      url = url.substring(0, url.lastIndexOf('.')) + '.png';
    }
    const response = await fetch(url);
    if (!response.ok) return null;
    const arrayBuffer = await response.arrayBuffer();
    return Buffer.from(arrayBuffer);
  } catch (err) {
    console.error("Failed to fetch image:", url, err);
    return null;
  }
};

const generateInvoicePDF = async (invoice, settings) => {
  return new Promise(async (resolve, reject) => {
    try {
      // Helper to convert millimeters to PDF points
      const mm = (val) => val * 2.834645669;

      const doc = new PDFDocument({ margin: mm(10), size: 'A4' });
      const buffers = [];
      doc.on('data', buffers.push.bind(buffers));
      doc.on('end', () => resolve(Buffer.concat(buffers)));

      // Fetch images beforehand
      const logoBuffer = await fetchImageBuffer(settings.invoice_logo_url);
      const signatureBuffer = await fetchImageBuffer(settings.invoice_signature_url);

      const margin = mm(10);
      const pageWidth = mm(210); // A4 width
      const contentWidth = pageWidth - margin * 2;
      
      const blueColor = '#0000FF';
      const blackColor = '#000000';
      
      // Default Font
      const fontRegular = 'Times-Roman';
      const fontBold = 'Times-Bold';

      // --- HEADER ROW ---
      const companyName = settings.invoice_company_name || 'Connecting Scripts';
      const companyAddress1 = settings.invoice_address_line_1 || '';
      const companyAddress2 = settings.invoice_address_line_2 || '';
      const companyLandmark = settings.invoice_address_landmark || '';
      const city = settings.invoice_city || '';
      const district = settings.invoice_district || '';
      const country = settings.invoice_country || '';
      const pincode = settings.invoice_pincode || '';
      
      doc.font(fontBold).fillColor(blueColor).fontSize(20).text(companyName, margin, margin);
      doc.font(fontRegular).fillColor(blackColor).fontSize(12);
      
      let currentY = doc.y + 5;
      
      // Address (Concatenated)
      let fullAddress = [];
      if (companyAddress1) fullAddress.push(companyAddress1);
      if (companyAddress2) fullAddress.push(companyAddress2);
      if (companyLandmark) fullAddress.push(companyLandmark);
      if (city) fullAddress.push(city);
      if (district) fullAddress.push(district);
      if (country) fullAddress.push(country);
      if (pincode) fullAddress.push(pincode);
      if (fullAddress.length > 0) {
        doc.text(fullAddress.join(', '), margin, currentY, { width: mm(100) });
        currentY = doc.y + mm(1);
      }
      
      // Row 3: {public site url / invoice support email}
      let siteUrl = settings.site_url || '';
      let rawSiteUrl = siteUrl;
      if (siteUrl) {
        siteUrl = siteUrl.replace(/^https?:\/\//, '').replace(/\/$/, '');
      }
      const email = settings.invoice_email || 'info@connectingscripts.com';
      
      if (siteUrl && email) {
        doc.text(siteUrl, margin, currentY, { link: rawSiteUrl || `https://${siteUrl}`, continued: true });
        doc.text(' / ', { link: null, continued: true });
        doc.text(email, { link: `mailto:${email}` });
        currentY = doc.y + 2;
      } else if (siteUrl) {
        doc.text(siteUrl, margin, currentY, { link: rawSiteUrl || `https://${siteUrl}` });
        currentY = doc.y + 2;
      } else if (email) {
        doc.text(email, margin, currentY, { link: `mailto:${email}` });
        currentY = doc.y + 2;
      }

      // Row 4: {invoice contact phone number}
      let phone = settings.invoice_phone || '';
      if (phone) {
        let digits = phone.replace(/\D/g, '');
        let displayPhone = phone;
        let telLink = phone.replace(/[^0-9+]/g, ''); // default fallback
        
        if (digits.length === 10) {
          displayPhone = `(+91) ${digits.slice(0,5)} ${digits.slice(5,10)}`;
          telLink = `+91${digits}`;
        } else if (digits.length === 12 && digits.startsWith('91')) {
          displayPhone = `(+91) ${digits.slice(2,7)} ${digits.slice(7,12)}`;
          telLink = `+${digits}`;
        }
        
        doc.text(displayPhone, margin, currentY, { link: `tel:${telLink}` });
      }

      // Top Right - INVOICE and LOGO
      doc.font(fontBold).fillColor(blackColor).fontSize(36).text('INVOICE', margin, margin, { width: contentWidth, align: 'right' });
      
      if (logoBuffer) {
        try {
          doc.image(logoBuffer, pageWidth - margin - 80, margin + 35, { fit: [80, 80], align: 'right' });
        } catch (e) {
          console.error("Error drawing logo:", e);
        }
      }

      // --- BILL TO & INVOICE DETAILS ---
      let billToY = Math.max(currentY + 30, margin + 120);
      
      doc.font(fontBold).fillColor(blueColor).fontSize(12).text('Bill To:', margin, billToY);
      doc.font(fontBold).fillColor(blueColor).fontSize(12).text('Invoice Details:', margin, billToY, { width: contentWidth, align: 'right' });
      
      billToY += 15;
      doc.font(fontRegular).fillColor(blackColor).fontSize(12);
      
      // Bill To Data
      let leftY = billToY;
      
      // Row 1: {Client Fullname with Salutation "(client business name)"}
      let clientSalutation = invoice.client_salutation || '';
      let clientFullName = invoice.client_full_name || '';
      let clientCompany = invoice.client_name || ''; 
      
      let row1Text = '';
      if (clientFullName) {
        row1Text = clientSalutation ? `${clientSalutation} ${clientFullName}` : clientFullName;
        if (clientCompany) row1Text += ` (${clientCompany})`;
      } else if (clientCompany) {
        row1Text = clientCompany;
      }
      
      if (row1Text) {
        doc.text(row1Text, margin, leftY, { width: mm(100) });
        leftY = doc.y + 2;
      }
      
      // Address (Concatenated)
      let clientAddressArr = [];
      if (invoice.client_address) clientAddressArr.push(invoice.client_address);
      if (invoice.client_address_line2) clientAddressArr.push(invoice.client_address_line2);
      if (invoice.client_landmark) clientAddressArr.push(invoice.client_landmark);
      if (invoice.client_city) clientAddressArr.push(invoice.client_city);
      if (invoice.client_state) clientAddressArr.push(invoice.client_state);
      if (invoice.client_country) clientAddressArr.push(invoice.client_country);
      if (invoice.client_zip_code) clientAddressArr.push(invoice.client_zip_code);
      if (clientAddressArr.length > 0) {
        doc.text(clientAddressArr.join(', '), margin, leftY, { width: mm(100) });
        leftY = doc.y + mm(1);
      }
      
      // Row 4: Phone / Email with links
      let cPhone = invoice.client_phone || '';
      let cEmail = invoice.client_email || '';
      if (cPhone && cEmail) {
        let cleanPhone = cPhone.replace(/[^0-9+]/g, '');
        doc.text(cPhone, margin, leftY, { link: `tel:${cleanPhone}`, continued: true });
        doc.text(' / ', { link: null, continued: true });
        doc.text(cEmail, { link: `mailto:${cEmail}` });
        leftY = doc.y + 2;
      } else if (cPhone) {
        let cleanPhone = cPhone.replace(/[^0-9+]/g, '');
        doc.text(cPhone, margin, leftY, { link: `tel:${cleanPhone}` });
        leftY = doc.y + 2;
      } else if (cEmail) {
        doc.text(cEmail, margin, leftY, { link: `mailto:${cEmail}` });
        leftY = doc.y + 2;
      }

      // Invoice Details Data
      let rightY = billToY;
      doc.text(`Invoice No: ${invoice.invoice_number}`, margin, rightY, { width: contentWidth, align: 'right' }); rightY += 14;
      doc.text(`Invoice Date: ${new Date(invoice.issue_date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}`, margin, rightY, { width: contentWidth, align: 'right' }); rightY += 14;
      doc.text(`Due Date: ${new Date(invoice.due_date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}`, margin, rightY, { width: contentWidth, align: 'right' });
      
      let tableY = Math.max(leftY, rightY) + 15;

      // --- TABLE SETUP ---
      // 12 + 98 + 30 + 20 + 30 = 190mm
      const colWidths = [mm(12), mm(98), mm(30), mm(20), mm(30)];
      const colXs = [
        margin,
        margin + colWidths[0],
        margin + colWidths[0] + colWidths[1],
        margin + colWidths[0] + colWidths[1] + colWidths[2],
        margin + colWidths[0] + colWidths[1] + colWidths[2] + colWidths[3],
        margin + contentWidth
      ];

      const drawRowBorders = (y, height) => {
        doc.lineWidth(0.5).strokeColor(blackColor);
        doc.rect(margin, y, contentWidth, height).stroke();
        // Vertical lines
        doc.moveTo(colXs[1], y).lineTo(colXs[1], y + height).stroke();
        doc.moveTo(colXs[2], y).lineTo(colXs[2], y + height).stroke();
        doc.moveTo(colXs[3], y).lineTo(colXs[3], y + height).stroke();
        doc.moveTo(colXs[4], y).lineTo(colXs[4], y + height).stroke();
      };

      // TABLE HEADER
      const headerHeight = 20;
      drawRowBorders(tableY, headerHeight);
      doc.font(fontBold).fontSize(12);
      doc.text('#', colXs[0], tableY + 5, { width: colWidths[0], align: 'center' });
      doc.text('Item / Description', colXs[1], tableY + 5, { width: colWidths[1], align: 'center' });
      doc.text('Rate', colXs[2], tableY + 5, { width: colWidths[2], align: 'center' });
      doc.text('Qty', colXs[3], tableY + 5, { width: colWidths[3], align: 'center' });
      doc.text('Total', colXs[4], tableY + 5, { width: colWidths[4], align: 'center' });
      
      tableY += headerHeight;

      // TABLE BODY (Fixed Height Box to ensure lines go all the way down)
      const tableBodyHeight = 300; 
      drawRowBorders(tableY, tableBodyHeight);
      
      doc.font(fontRegular).fontSize(12);
      let currentItemY = tableY + 8;
      
      let itemIndex = 1;
      const currencyStr = invoice.currency === 'INR' ? '' : invoice.currency + ' ';
      
      for (const item of invoice.items) {
        doc.text(itemIndex.toString(), colXs[0], currentItemY, { width: colWidths[0], align: 'center' });
        doc.text(item.description, colXs[1] + 5, currentItemY, { width: colWidths[1] - 10, align: 'left' });
        
        let descHeight = doc.heightOfString(item.description, { width: colWidths[1] - 10, font: fontRegular, size: 10 });
        
        doc.text(parseFloat(item.unit_price).toLocaleString('en-IN', { minimumFractionDigits: 2 }), colXs[2] - 5, currentItemY, { width: colWidths[2], align: 'right' });
        doc.text(parseFloat(item.quantity).toString(), colXs[3], currentItemY, { width: colWidths[3], align: 'center' });
        doc.text(parseFloat(item.total).toLocaleString('en-IN', { minimumFractionDigits: 2 }), colXs[4] - 5, currentItemY, { width: colWidths[4], align: 'right' });
        
        currentItemY += Math.max(descHeight, 15) + 5;
        itemIndex++;
      }
      
      let summaryTop = tableY + tableBodyHeight;

      // --- SUMMARY & NOTES SECTION ---
      // 4 Rows on right: Gross Total, Discount, Grand Total, Net Total
      const summaryRowHeight = 27;
      const summaryTotalHeight = summaryRowHeight * 4;

      doc.lineWidth(0.5).strokeColor(blackColor);
      
      // Draw outer box for Summary Section
      doc.rect(margin, summaryTop, contentWidth, summaryTotalHeight).stroke();
      
      // Draw vertical divider between Notes and Totals
      doc.moveTo(colXs[2], summaryTop).lineTo(colXs[2], summaryTop + summaryTotalHeight).stroke();
      
      // Draw vertical divider between Total Labels and Total Values
      doc.moveTo(colXs[4], summaryTop).lineTo(colXs[4], summaryTop + summaryTotalHeight).stroke();
      
      // Draw horizontal lines for the right side totals grid
      for (let i = 1; i < 4; i++) {
        doc.moveTo(colXs[2], summaryTop + i * summaryRowHeight).lineTo(margin + contentWidth, summaryTop + i * summaryRowHeight).stroke();
      }

      // Notes (Left Side)
      doc.font(fontBold).fontSize(12).text('Additional Notes (if any):', margin + 5, summaryTop + 5);
      doc.font(fontRegular).fontSize(11);
      if (invoice.notes) {
        doc.text(invoice.notes, margin + 5, summaryTop + 20, { width: colWidths[0] + colWidths[1] - 10 });
      }

      // Totals (Right Side)
      const labelX = colXs[2] + 5;
      const labelW = colWidths[2] + colWidths[3] - 10;
      const valX = colXs[4] - 5;
      const valW = colWidths[4];

      const formatNum = (num) => parseFloat(num || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 });

      // Row 1: Gross Total
      doc.font(fontBold).fontSize(12).text('Gross Total', labelX, summaryTop + 6, { width: labelW, align: 'left' });
      doc.font(fontBold).text(formatNum(invoice.subtotal), valX, summaryTop + 6, { width: valW, align: 'right' });

      // Row 2: Discount / Tax
      let row2Label = 'Discount (if any)';
      let row2Val = `(-) ${formatNum(invoice.discount_amount)}`;
      if (parseFloat(invoice.discount_amount) === 0 && parseFloat(invoice.tax_total) > 0) {
        row2Label = 'Tax';
        row2Val = `(+) ${formatNum(invoice.tax_total)}`;
      }
      
      doc.font(fontBold).text(row2Label, labelX, summaryTop + summaryRowHeight + 6, { width: labelW, align: 'left' });
      doc.font(fontBold).text(row2Val, valX, summaryTop + summaryRowHeight + 6, { width: valW, align: 'right' });

      // Row 3: Grand Total
      doc.font(fontBold).text('Grand Total', labelX, summaryTop + summaryRowHeight * 2 + 6, { width: labelW, align: 'left' });
      doc.font(fontBold).text(formatNum(invoice.grand_total), valX, summaryTop + summaryRowHeight * 2 + 6, { width: valW, align: 'right' });

      // Row 4: Net Total (Round Off)
      const roundOffTotal = Math.round(parseFloat(invoice.grand_total));
      doc.font(fontBold).text('Net Total (Round Off)', labelX, summaryTop + summaryRowHeight * 3 + 6, { width: labelW, align: 'left' });
      doc.font(fontBold).text(formatNum(roundOffTotal), valX, summaryTop + summaryRowHeight * 3 + 6, { width: valW, align: 'right' });

      let bankTop = summaryTop + summaryTotalHeight;

      // --- BANK DETAILS ---
      const bankHeight = 25;
      doc.rect(margin, bankTop, contentWidth, bankHeight).stroke();
      
      const bankDetails = [];
      if (settings.invoice_bank_name) bankDetails.push(`BANK: ${settings.invoice_bank_name.toUpperCase()}`);
      if (settings.invoice_bank_account_number) bankDetails.push(`A/C NO:- ${settings.invoice_bank_account_number}`);
      if (settings.invoice_bank_ifsc) bankDetails.push(`IFSC:- ${settings.invoice_bank_ifsc.toUpperCase()}`);
      if (settings.invoice_bank_branch) bankDetails.push(`BRANCH: ${settings.invoice_bank_branch.toUpperCase()}`);
      
      doc.font(fontBold).fontSize(10.8);
      doc.text(bankDetails.join(' | '), margin, bankTop + 8, { width: contentWidth, align: 'center' });

      // --- FOOTER ---
      let footerTop = bankTop + bankHeight;
      doc.rect(margin, footerTop, contentWidth, 120).stroke(); // Box for terms and signature
      // Vertical line separating Terms and Signature
      doc.moveTo(colXs[2], footerTop).lineTo(colXs[2], footerTop + 120).stroke();

      // Terms (Left)
      doc.font(fontBold).fontSize(10).text('Terms & Conditions:', margin + 5, footerTop + 5);
      doc.font(fontBold).fontSize(10);
      
      const termsText = invoice.terms || settings.invoice_default_terms || "1. This Invoice is Generated after successful payment received.\n2. No amount shall be Refundable in any circumstances.";
      const termsLines = termsText.split('\n').filter(l => l.trim().length > 0);
      let termsY = footerTop + 20;
      
      termsLines.forEach((line, i) => {
        // If the line doesn't start with a number, prepend it
        let displayText = line.trim();
        if (!/^\d+\./.test(displayText)) {
          displayText = `${i+1}. ${displayText}`;
        }
        doc.text(displayText, margin + 5, termsY, { width: colWidths[0] + colWidths[1] - 10 });
        termsY = doc.y + 4;
      });

      // Payment Mode (Bottom Left)
      doc.font(fontBold).fontSize(10).text(`Payment Mode: ${invoice.payment_method || 'UPI'}`, margin + 5, footerTop + 105);

      // Signature (Right)
      doc.font(fontBold).fontSize(10).text(`For ${companyName.toUpperCase()}`, colXs[2] + 5, footerTop + 5, { width: colWidths[2] + colWidths[3] + colWidths[4] - 10, align: 'right' });
      
      if (signatureBuffer) {
        try {
          doc.image(signatureBuffer, colXs[2] + 50, footerTop + 40, { fit: [170, 60], align: 'right' });
        } catch (e) {
          console.error("Error drawing signature:", e);
        }
      }
      
      doc.font(fontBold).fontSize(10).text('Authorised Signatory', colXs[2] + 5, footerTop + 105, { width: colWidths[2] + colWidths[3] + colWidths[4] - 10, align: 'right' });

      doc.end();
    } catch (err) {
      console.error("PDF Gen Error:", err);
      reject(err);
    }
  });
};

module.exports = {
  generateInvoicePDF
};
