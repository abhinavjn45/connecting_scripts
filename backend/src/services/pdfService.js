const PDFDocument = require('pdfkit');
const QRCode = require('qrcode');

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
function splitStringIntoTwoBalancedLines(str) {
  if (!str) return ['', ''];
  if (str.length < 65) return [str, ''];
  
  let mid = Math.floor(str.length / 2);
  let splitIndex = -1;
  for (let searchRadius = 0; searchRadius < mid; searchRadius++) {
    if (str[mid + searchRadius] === ',' || str[mid + searchRadius] === ' ') {
      splitIndex = mid + searchRadius;
      break;
    }
    if (str[mid - searchRadius] === ',' || str[mid - searchRadius] === ' ') {
      splitIndex = mid - searchRadius;
      break;
    }
  }
  if (splitIndex === -1) return [str, ''];
  
  let line1 = str.substring(0, splitIndex).trim();
  let line2 = str.substring(splitIndex + 1).trim();
  if (line1.endsWith(',')) line1 = line1.substring(0, line1.length - 1);
  
  return [line1, line2];
}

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

      let currentY = margin;
      if (logoBuffer) {
        try {
          doc.image(logoBuffer, margin, margin, { height: 30 });
          currentY = margin + 36 + 5;
        } catch (e) {
          console.error("Error drawing logo:", e);
          doc.font(fontBold).fillColor(blueColor).fontSize(20).text(companyName, margin, margin);
          currentY = doc.y + 5;
        }
      } else {
        doc.font(fontBold).fillColor(blueColor).fontSize(20).text(companyName, margin, margin);
        currentY = doc.y + 5;
      }

      doc.font(fontRegular).fillColor(blackColor).fontSize(12);

      const regLabel = settings.invoice_reg_label || 'Registration No';
      const regNumber = settings.invoice_reg_number || '';
      if (regNumber) {
        doc.font(fontBold).text(`${regLabel}: `, margin, currentY, { continued: true });
        doc.font(fontRegular).text(regNumber);
        currentY = doc.y + 2;
      }

      const panNumber = settings.invoice_pan_number || '';
      if (panNumber) {
        doc.font(fontBold).text(`PAN: `, margin, currentY, { continued: true });
        doc.font(fontRegular).text(panNumber.toUpperCase());
        currentY = doc.y + 2;
      }

      // Address (2 Lines purely by string splitting)
      let fullCompanyAddrArr = [
        companyAddress1, companyAddress2, companyLandmark, 
        city, district, settings.invoice_state, country, pincode
      ].filter(Boolean);
      
      if (fullCompanyAddrArr.length > 0) {
        let fullStr = fullCompanyAddrArr.join(', ');
        let [line1, line2] = splitStringIntoTwoBalancedLines(fullStr);
        
        doc.text(line1, margin, currentY, { width: mm(140) });
        currentY = doc.y;
        if (line2) {
          doc.text(line2, margin, currentY, { width: mm(140) });
          currentY = doc.y + mm(1);
        } else {
          currentY = doc.y + mm(1);
        }
      }



      // Row 4: (Email / Phone)
      const email = settings.invoice_email || 'info@connectingscripts.com';
      let phone = settings.invoice_phone || '';
      let displayPhone = phone;
      let telLink = phone ? phone.replace(/[^0-9+]/g, '') : '';

      if (phone) {
        let digits = phone.replace(/\D/g, '');
        if (digits.length === 10) {
          displayPhone = `(+91) ${digits.slice(0, 5)} ${digits.slice(5, 10)}`;
          telLink = `+91${digits}`;
        } else if (digits.length === 12 && digits.startsWith('91')) {
          displayPhone = `(+91) ${digits.slice(2, 7)} ${digits.slice(7, 12)}`;
          telLink = `+${digits}`;
        }
      }

      if (email && phone) {
        doc.text(email, margin, currentY, { link: `mailto:${email}`, continued: true });
        doc.text(' / ', { link: null, continued: true });
        doc.text(displayPhone, { link: `tel:${telLink}` });
        currentY = doc.y + 2;
      } else if (email) {
        doc.text(email, margin, currentY, { link: `mailto:${email}` });
        currentY = doc.y + 2;
      } else if (phone) {
        doc.text(displayPhone, margin, currentY, { link: `tel:${telLink}` });
        currentY = doc.y + 2;
      }

      // Top Right - INVOICE
      doc.font(fontBold).fillColor(blackColor).fontSize(36).text('INVOICE', margin, margin, { width: contentWidth, align: 'right' });

      // Invoice Details Data (Right Side)
      let rightY = margin + 45;
      doc.font(fontBold).fillColor(blueColor).fontSize(12).text('Invoice Details:', margin, rightY, { width: contentWidth, align: 'right' }); rightY += 15;
      doc.font(fontRegular).fillColor(blackColor).fontSize(12);
      doc.text(`Invoice No: ${invoice.invoice_number}`, margin, rightY, { width: contentWidth, align: 'right' }); rightY += 14;
      doc.text(`Invoice Date: ${new Date(invoice.issue_date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}`, margin, rightY, { width: contentWidth, align: 'right' }); rightY += 14;
      doc.text(`Due Date: ${new Date(invoice.due_date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}`, margin, rightY, { width: contentWidth, align: 'right' });

      // --- BILL TO ---
      let billToY = currentY + 20;

      doc.font(fontBold).fillColor(blueColor).fontSize(12).text('Bill To:', margin, billToY);

      // QR Code
      try {
        const verifySiteUrl = settings.site_url || 'https://connecting-scripts.vercel.app';
        const verifyUrl = `${verifySiteUrl.replace(/\/$/, '')}/invoice/verify/${invoice.invoice_number}`;
        const qrCodeDataUrl = await QRCode.toDataURL(verifyUrl, { width: 150, margin: 1 });
        const qrCodeBuffer = Buffer.from(qrCodeDataUrl.split(',')[1], 'base64');
        doc.image(qrCodeBuffer, margin + contentWidth - 75, billToY, { width: 75 });
      } catch (err) {
        console.error("Error generating QR code:", err);
      }

      billToY += 15;
      doc.font(fontRegular).fillColor(blackColor).fontSize(12);

      // Bill To Data
      let leftY = billToY;

      // Row 1: Client Full Name (Bold)
      let clientSalutation = invoice.client_salutation || '';
      let clientFullName = invoice.client_full_name || '';
      let clientCompany = invoice.client_name || '';
      let clientGstin = invoice.client_gstin || '';

      let formattedFullName = clientSalutation ? `${clientSalutation} ${clientFullName}`.trim() : clientFullName;
      if (formattedFullName) {
        doc.font(fontBold).text(formattedFullName, margin, leftY);
        doc.font(fontRegular);
        leftY = doc.y + 2;
      }

      // Row 2: Client Business/Company Name & Reg Number
      if (clientCompany || clientGstin) {
        let companyLine = clientCompany;
        if (clientCompany && clientGstin) {
          companyLine += ` - ${clientGstin}`;
        } else if (clientGstin) {
          companyLine = clientGstin;
        }
        doc.font(fontRegular).text(companyLine, margin, leftY);
        leftY = doc.y + 2;
      }

      // Address (2 Lines purely by string splitting)
      let fullClientAddrArr = [
        invoice.client_address, invoice.client_address_line2, invoice.client_landmark,
        invoice.client_city, invoice.client_state, invoice.client_country, invoice.client_zip_code
      ].filter(Boolean);
      
      if (fullClientAddrArr.length > 0) {
        let fullStr = fullClientAddrArr.join(', ');
        let [line1, line2] = splitStringIntoTwoBalancedLines(fullStr);
        
        doc.text(line1, margin, leftY, { width: mm(140) });
        leftY = doc.y;
        if (line2) {
          doc.text(line2, margin, leftY, { width: mm(140) });
          leftY = doc.y + mm(1);
        } else {
          leftY = doc.y + mm(1);
        }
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

      // (Invoice Details moved to top right)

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
      const summaryRowHeight = 19;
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

      // Row 2: Discount (if any)
      let row2Label = 'Discount (if any)';
      let row2Val = `(-) ${formatNum(invoice.discount_amount)}`;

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
      doc.font(fontRegular).fontSize(10);

      const termsText = invoice.terms || settings.invoice_default_terms || "1. This Invoice is Generated after successful payment received.\n2. No amount shall be Refundable in any circumstances.";
      const termsLines = termsText.split('\n').filter(l => l.trim().length > 0);
      let termsY = footerTop + 20;

      termsLines.forEach((line, i) => {
        // If the line doesn't start with a number, prepend it
        let displayText = line.trim();
        if (!/^\d+\./.test(displayText)) {
          displayText = `${i + 1}. ${displayText}`;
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
          const img = doc.openImage(signatureBuffer);
          const maxWidth = 170;
          const maxHeight = 60;
          const scale = Math.min(maxWidth / img.width, maxHeight / img.height);
          const scaledWidth = img.width * scale;
          const textRightEdge = margin + contentWidth - 5;
          const sigX = textRightEdge - scaledWidth;

          doc.image(img, sigX, footerTop + 40, { width: scaledWidth });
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
