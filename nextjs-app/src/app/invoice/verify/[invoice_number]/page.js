import React from 'react';
import Link from 'next/link';

export async function generateMetadata(props) {
  const params = await props.params;
  return {
    title: `Verify Invoice ${params.invoice_number} | Connecting Scripts`,
  };
}

const getInvoiceDetails = async (invoice_number) => {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';
  try {
    const res = await fetch(`${apiUrl}/api/public/invoice-verify/${invoice_number}`, {
      cache: 'no-store'
    });
    
    if (!res.ok) {
      if (res.status === 404) return null;
      throw new Error('Failed to fetch invoice details');
    }
    
    const data = await res.json();
    return data.data;
  } catch(e) {
    console.error(e);
    return null;
  }
};

export default async function InvoiceVerificationPage(props) {
  const params = await props.params;
  const invoice = await getInvoiceDetails(params.invoice_number);

  if (!invoice) {
    return (
      <div style={{ background: 'linear-gradient(135deg, #fdfbfb 0%, #ebedee 100%)', height: '100vh', width: '100%', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '15px' }}>
        <div style={{ maxWidth: '500px', width: '100%', maxHeight: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'center', background: '#fff', borderRadius: '24px', boxShadow: '0 20px 40px rgba(0,0,0,0.05)', overflowY: 'auto', textAlign: 'center', padding: 'clamp(30px, 6vh, 50px) clamp(20px, 4vw, 30px)' }}>
          <div>
            <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 'clamp(70px, 12vh, 90px)', height: 'clamp(70px, 12vh, 90px)', borderRadius: '50%', background: '#fff1f0', color: '#ff4d4f', fontSize: 'clamp(35px, 6vh, 50px)', marginBottom: 'clamp(15px, 3vh, 20px)', boxShadow: '0 0 20px rgba(255, 77, 79, 0.2)' }}>
              <i className="fa-solid fa-triangle-exclamation"></i>
            </div>
            <h2 style={{ fontSize: 'clamp(22px, 4vh, 26px)', fontWeight: '800', color: '#1a1a1a', marginBottom: 'clamp(10px, 2vh, 15px)' }}>Invoice Not Found</h2>
            <p style={{ color: '#666', fontSize: 'clamp(13px, 2.5vh, 15px)', lineHeight: '1.6', marginBottom: 'clamp(20px, 4vh, 30px)' }}>We couldn&apos;t verify this invoice in our system. It may be invalid, deleted, or you might have scanned an incorrect QR code.</p>
            <Link href="/" className="vl-btn1" style={{ display: 'inline-block', padding: 'clamp(10px, 2vh, 12px) 30px', background: '#1a1a1a', color: '#fff', borderRadius: '50px', textDecoration: 'none', fontWeight: '600', transition: 'all 0.3s ease' }}>
              Return to Homepage
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const getStatusColor = (status) => {
    switch (status.toLowerCase()) {
      case 'paid': return { bg: '#e6ffec', text: '#28a745', icon: 'fa-check-circle' };
      case 'sent':
      case 'unpaid': return { bg: '#fff2e8', text: '#fa8c16', icon: 'fa-clock' };
      case 'draft': return { bg: '#f0f2f5', text: '#8c8c8c', icon: 'fa-file-lines' };
      default: return { bg: '#f0f2f5', text: '#8c8c8c', icon: 'fa-info-circle' };
    }
  };

  const statusColor = getStatusColor(invoice.status);

  return (
    <div style={{ background: 'linear-gradient(135deg, #f4f7fe 0%, #e0e7ff 100%)', height: '100vh', width: '100%', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '15px' }}>
      <div style={{ maxWidth: '600px', width: '100%', maxHeight: '100%', display: 'flex', flexDirection: 'column', background: 'rgba(255, 255, 255, 0.98)', backdropFilter: 'blur(10px)', borderRadius: '16px', boxShadow: '0 20px 40px rgba(0,0,0,0.08)', overflow: 'hidden' }}>
        
        {/* Header */}
        <div style={{ padding: 'clamp(20px, 4vh, 30px) clamp(20px, 4vw, 30px)', textAlign: 'center', borderBottom: '1px solid rgba(0,0,0,0.05)', flexShrink: 0 }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 'clamp(65px, 10vh, 85px)', height: 'clamp(65px, 10vh, 85px)', borderRadius: '50%', background: '#e6ffec', color: '#28a745', fontSize: 'clamp(30px, 5vh, 45px)', marginBottom: 'clamp(10px, 2vh, 20px)', boxShadow: '0 0 20px rgba(40, 167, 69, 0.2)' }}>
            <i className="fa-solid fa-circle-check"></i>
          </div>
          <h1 style={{ fontSize: 'clamp(22px, 4vh, 28px)', fontWeight: '800', color: '#1a1a1a', margin: '0' }}>Verified Genuine</h1>
          <p style={{ color: '#666', marginTop: 'clamp(5px, 1vh, 10px)', fontSize: 'clamp(13px, 2vh, 15px)', marginBottom: 0 }}>This invoice was officially issued by <strong>{invoice.company.name}</strong>.</p>
        </div>

        {/* Content */}
        <div style={{ padding: 'clamp(20px, 3vh, 30px) clamp(20px, 4vw, 30px)' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'clamp(10px, 1.5vh, 15px)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: 'clamp(10px, 1.5vh, 15px)', borderBottom: '1px dashed #e5e7eb' }}>
              <span style={{ color: '#6b7280', fontSize: 'clamp(12px, 2vh, 14px)', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '1px' }}>Invoice Number</span>
              <span style={{ color: '#111827', fontSize: 'clamp(14px, 2.5vh, 16px)', fontWeight: '700' }}>{invoice.invoice_number}</span>
            </div>
            
            <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: 'clamp(10px, 1.5vh, 15px)', borderBottom: '1px dashed #e5e7eb' }}>
              <span style={{ color: '#6b7280', fontSize: 'clamp(12px, 2vh, 14px)', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '1px' }}>Issued By</span>
              <div style={{ textAlign: 'right' }}>
                <div style={{ color: '#111827', fontSize: 'clamp(14px, 2.5vh, 16px)', fontWeight: '700', marginBottom: '2px' }}>{invoice.company.name}</div>
                {(() => {
                  const arr = [invoice.company.address_line1, invoice.company.address_line2, invoice.company.landmark, invoice.company.city, invoice.company.district, invoice.company.state, invoice.company.country, invoice.company.pincode].filter(Boolean);
                  if (arr.length === 0) return null;
                  const str = arr.join(', ');
                  if (str.length < 50) return <div style={{ color: '#6b7280', fontSize: 'clamp(11px, 1.8vh, 13px)' }}>{str}</div>;
                  
                  let mid = Math.floor(str.length / 2);
                  let splitIndex = -1;
                  for (let i = 0; i < mid; i++) {
                    if (str[mid + i] === ',' || str[mid + i] === ' ') { splitIndex = mid + i; break; }
                    if (str[mid - i] === ',' || str[mid - i] === ' ') { splitIndex = mid - i; break; }
                  }
                  if (splitIndex === -1) return <div style={{ color: '#6b7280', fontSize: 'clamp(11px, 1.8vh, 13px)' }}>{str}</div>;
                  
                  let l1 = str.substring(0, splitIndex).trim();
                  let l2 = str.substring(splitIndex + 1).trim();
                  if (l1.endsWith(',')) l1 = l1.substring(0, l1.length - 1);
                  
                  return (
                    <>
                      <div style={{ color: '#6b7280', fontSize: 'clamp(11px, 1.8vh, 13px)' }}>{l1}</div>
                      <div style={{ color: '#6b7280', fontSize: 'clamp(11px, 1.8vh, 13px)' }}>{l2}</div>
                    </>
                  );
                })()}
              </div>
            </div>
            
            <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: 'clamp(10px, 1.5vh, 15px)', borderBottom: '1px dashed #e5e7eb' }}>
              <span style={{ color: '#6b7280', fontSize: 'clamp(12px, 2vh, 14px)', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '1px' }}>Issued To</span>
              <div style={{ textAlign: 'right' }}>
                <div style={{ color: '#111827', fontSize: 'clamp(14px, 2.5vh, 16px)', fontWeight: '700', marginBottom: '2px' }}>{invoice.client_name}</div>
                {(() => {
                  const arr = [invoice.client.address, invoice.client.address_line2, invoice.client.landmark, invoice.client.city, invoice.client.state, invoice.client.country, invoice.client.pincode].filter(Boolean);
                  if (arr.length === 0) return null;
                  const str = arr.join(', ');
                  if (str.length < 50) return <div style={{ color: '#6b7280', fontSize: 'clamp(11px, 1.8vh, 13px)' }}>{str}</div>;
                  
                  let mid = Math.floor(str.length / 2);
                  let splitIndex = -1;
                  for (let i = 0; i < mid; i++) {
                    if (str[mid + i] === ',' || str[mid + i] === ' ') { splitIndex = mid + i; break; }
                    if (str[mid - i] === ',' || str[mid - i] === ' ') { splitIndex = mid - i; break; }
                  }
                  if (splitIndex === -1) return <div style={{ color: '#6b7280', fontSize: 'clamp(11px, 1.8vh, 13px)' }}>{str}</div>;
                  
                  let l1 = str.substring(0, splitIndex).trim();
                  let l2 = str.substring(splitIndex + 1).trim();
                  if (l1.endsWith(',')) l1 = l1.substring(0, l1.length - 1);
                  
                  return (
                    <>
                      <div style={{ color: '#6b7280', fontSize: 'clamp(11px, 1.8vh, 13px)' }}>{l1}</div>
                      <div style={{ color: '#6b7280', fontSize: 'clamp(11px, 1.8vh, 13px)' }}>{l2}</div>
                    </>
                  );
                })()}
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: 'clamp(10px, 1.5vh, 15px)', borderBottom: '1px dashed #e5e7eb' }}>
              <span style={{ color: '#6b7280', fontSize: 'clamp(12px, 2vh, 14px)', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '1px' }}>Issue Date</span>
              <span style={{ color: '#111827', fontSize: 'clamp(14px, 2.5vh, 16px)', fontWeight: '600' }}>{new Date(invoice.issue_date).toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric' })}</span>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: 'clamp(10px, 1.5vh, 15px)', borderBottom: '1px dashed #e5e7eb' }}>
              <span style={{ color: '#6b7280', fontSize: 'clamp(12px, 2vh, 14px)', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '1px' }}>Net Total (Rounded off)</span>
              <span style={{ color: '#111827', fontSize: 'clamp(16px, 3vh, 18px)', fontWeight: '800' }}>
                {invoice.currency === 'INR' ? '₹' : invoice.currency === 'USD' ? '$' : invoice.currency === 'EUR' ? '€' : invoice.currency === 'GBP' ? '£' : invoice.currency} {Math.round(parseFloat(invoice.grand_total)).toLocaleString('en-IN')}
              </span>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '5px' }}>
              <span style={{ color: '#6b7280', fontSize: 'clamp(12px, 2vh, 14px)', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '1px' }}>Payment Status</span>
              <span style={{ background: statusColor.bg, color: statusColor.text, padding: 'clamp(4px, 1vh, 6px) clamp(10px, 2vw, 14px)', borderRadius: '20px', fontSize: 'clamp(11px, 1.8vh, 13px)', fontWeight: '700', textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <i className={`fa-solid ${statusColor.icon}`}></i> {invoice.status}
              </span>
            </div>
          </div>
          
          <div style={{ marginTop: 'clamp(20px, 4vh, 30px)', textAlign: 'center' }}>
            <a 
              href={`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000'}/api/public/invoice-verify/${invoice.invoice_number}/download?download=true`} 
              className="vl-btn1" 
              style={{ display: 'inline-block', padding: 'clamp(12px, 2vh, 14px) clamp(25px, 4vw, 35px)', background: '#3b82f6', color: '#fff', borderRadius: '50px', textDecoration: 'none', fontSize: 'clamp(14px, 2vh, 16px)', fontWeight: '600', transition: 'all 0.3s ease', boxShadow: '0 4px 15px rgba(59, 130, 246, 0.3)' }}
            >
              <i className="fa-solid fa-download" style={{ marginRight: '8px' }}></i> Download Original Invoice
            </a>
          </div>
        </div>

        {/* Footer */}
        <div style={{ background: '#f8fafc', padding: 'clamp(15px, 2.5vh, 20px) 20px', display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center', borderTop: '1px solid rgba(0,0,0,0.05)', flexShrink: 0 }}>
          <p style={{ margin: 0, color: '#94a3b8', fontSize: 'clamp(11px, 2vh, 14px)', lineHeight: 1 }}>
            Secure Verification System by <Link href="/" style={{ color: '#3b82f6', textDecoration: 'none', fontWeight: '600' }}>{invoice.company.name}</Link>
          </p>
        </div>

      </div>
    </div>
  );
}
