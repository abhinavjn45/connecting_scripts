"use client";

import { useState, useEffect } from 'react';
import AdminLayout from '@/components/AdminLayout';
import { useRouter, useParams } from 'next/navigation';
import Link from 'next/link';

function formatCurrency(amount, currency = 'INR') {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: currency,
  }).format(amount);
}

function formatDate(dateStr) {
  if (!dateStr) return "—";
  try {
    return new Date(dateStr).toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  } catch {
    return dateStr;
  }
}

export default function InvoiceDetailsPage() {
  const router = useRouter();
  const { id } = useParams();
  
  const [invoice, setInvoice] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [sendModal, setSendModal] = useState(false);
  const [sendLoading, setSendLoading] = useState(false);
  const [paymentMode, setPaymentMode] = useState('Payment Gateway');
  
  const [markPaidModal, setMarkPaidModal] = useState(false);
  const [markPaidLoading, setMarkPaidLoading] = useState(false);
  const [markPaidMethod, setMarkPaidMethod] = useState('Bank Transfer');

  const [crudPermissions, setCrudPermissions] = useState({
    read: false,
    update: false
  });

  const fetchInvoice = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000'}/api/invoices/${id}`, {
        credentials: "include"
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setInvoice(data.invoice);
      } else {
        setError(data.message || "Failed to fetch invoice");
      }
    } catch (err) {
      setError("Unable to connect to server");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const loadPermissions = async () => {
      try {
        const stored = localStorage.getItem("cs_rbac_permissions");
        if (stored) {
          const perms = JSON.parse(stored);
          if (perms.invoices) setCrudPermissions(perms.invoices);
        }
      } catch (e) {}

      try {
        const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000'}/api/auth/permissions`, {
          credentials: 'include'
        });
        if (res.ok) {
          const data = await res.json();
          if (data.success && data.permissions?.invoices) {
            setCrudPermissions(data.permissions.invoices);
          }
        }
      } catch (e) {}
    };

    loadPermissions();
  }, []);

  useEffect(() => {
    if (id) {
      fetchInvoice();
    }
  }, [id]);

  const handleDownloadPDF = async () => {
    window.open(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000'}/api/invoices/${id}/pdf`, '_blank');
  };

  const handleSend = async () => {
    setSendLoading(true);
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000'}/api/invoices/${id}/send`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ payment_mode: paymentMode })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setSendModal(false);
        fetchInvoice();
      } else {
        alert(data.message || "Failed to send invoice");
      }
    } catch (err) {
      alert("Unable to connect to server");
    } finally {
      setSendLoading(false);
    }
  };

  const handleMarkPaid = async () => {
    setMarkPaidLoading(true);
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000'}/api/invoices/${id}/mark-paid`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ payment_method: markPaidMethod })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setMarkPaidModal(false);
        fetchInvoice();
      } else {
        alert(data.message || "Failed to mark as paid");
      }
    } catch (err) {
      alert("Unable to connect to server");
    } finally {
      setMarkPaidLoading(false);
    }
  };

  const statusBadgeClass = (status) => {
    const map = { draft: "secondary", sent: "primary", paid: "success", overdue: "danger" };
    return map[status] || "secondary";
  };

  if (loading) {
    return (
      <AdminLayout title="Invoice Details">
        <div style={{ padding: "40px", textAlign: "center", color: "var(--text-muted)", fontSize: "14px" }}>
          <div style={{ width: "36px", height: "36px", border: "3px solid rgba(77,68,197,0.2)", borderTop: "3px solid var(--primary-color)", borderRadius: "50%", animation: "spin 0.8s linear infinite", margin: "0 auto 16px" }} />
          Loading invoice details...
        </div>
      </AdminLayout>
    );
  }

  if (error || !invoice) {
    return (
      <AdminLayout title="Invoice Details">
        <div style={{ padding: "40px", textAlign: "center", color: "var(--danger-color)", fontSize: "16px", fontWeight: "600" }}>
          {error || "Invoice not found"}
        </div>
        <div style={{ textAlign: "center" }}>
          <Link href="/accounting/invoices" className="btn btn-secondary">Back to Invoices</Link>
        </div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout title={`Invoice ${invoice.invoice_number}`}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "24px", gap: "16px", flexWrap: "wrap" }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <h2 style={{ margin: "0 0 6px 0", fontSize: "22px", fontWeight: "700" }}>Invoice {invoice.invoice_number}</h2>
            <span className={`badge ${statusBadgeClass(invoice.status)}`} style={{ fontSize: "12px", padding: "4px 8px", borderRadius: "6px" }}>
              {invoice.status.charAt(0).toUpperCase() + invoice.status.slice(1)}
            </span>
          </div>
          <p style={{ margin: 0, color: "var(--text-muted)", fontSize: "14px" }}>
            Created on {formatDate(invoice.created_at)}
          </p>
        </div>
        <div style={{ display: "flex", gap: "12px" }}>
          <button type="button" className="btn btn-secondary" onClick={() => router.push('/accounting/invoices')}>
            Back
          </button>
          <button type="button" className="btn btn-secondary" onClick={handleDownloadPDF} style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
            Download PDF
          </button>
          
          {crudPermissions.update && invoice.status !== 'paid' && (
            <>
              <Link href={`/accounting/invoices/edit/${id}`} className="btn btn-secondary" style={{ padding: "8px 16px", display: "flex", alignItems: "center", gap: "8px", textDecoration: "none" }}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
                Edit Invoice
              </Link>
              <button type="button" className="btn btn-primary" onClick={() => setSendModal(true)} style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>
                {invoice.status === 'draft' ? "Send to Client" : "Resend Invoice"}
              </button>
              {(invoice.status === 'sent' || invoice.status === 'overdue') && (
                <>
                  <button type="button" className="btn" style={{ backgroundColor: "var(--success-color)", color: "#fff", border: "none" }} onClick={() => setMarkPaidModal(true)}>
                    Mark as Paid
                  </button>
                </>
              )}
            </>
          )}
        </div>
      </div>

      <div style={{ display: "flex", gap: "24px", flexWrap: "wrap", alignItems: "flex-start" }}>
        
        {/* Left Column: Details */}
        <div style={{ flex: "1 1 600px", display: "flex", flexDirection: "column", gap: "24px" }}>
          
          <div className="card">
            <h4 style={{ margin: "0 0 16px", fontSize: "16px", borderBottom: "1px solid var(--border-color)", paddingBottom: "12px" }}>Invoice Information</h4>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px", fontSize: "14px" }}>
              <div>
                <span style={{ color: "var(--text-muted)", display: "block", marginBottom: "4px" }}>Client Name</span>
                <strong>{invoice.client_name}</strong>
              </div>
              <div>
                <span style={{ color: "var(--text-muted)", display: "block", marginBottom: "4px" }}>Email Address</span>
                <span>{invoice.client_email}</span>
              </div>
              <div>
                <span style={{ color: "var(--text-muted)", display: "block", marginBottom: "4px" }}>Issue Date</span>
                <span>{formatDate(invoice.issue_date)}</span>
              </div>
              <div>
                <span style={{ color: "var(--text-muted)", display: "block", marginBottom: "4px" }}>Due Date</span>
                <span>{formatDate(invoice.due_date)}</span>
              </div>
              {invoice.payment_method && (
                <div>
                  <span style={{ color: "var(--text-muted)", display: "block", marginBottom: "4px" }}>Payment Method</span>
                  <span>{invoice.payment_method}</span>
                </div>
              )}
              {invoice.razorpay_link_url && (
                <div style={{ gridColumn: "1 / -1" }}>
                  <span style={{ color: "var(--text-muted)", display: "block", marginBottom: "4px" }}>Payment Link</span>
                  <a href={invoice.razorpay_link_url} target="_blank" rel="noopener noreferrer" style={{ color: "var(--primary-color)", wordBreak: "break-all" }}>{invoice.razorpay_link_url}</a>
                </div>
              )}
            </div>
          </div>

          <div className="card" style={{ padding: 0, overflow: "hidden" }}>
            <div style={{ padding: "16px 20px", borderBottom: "1px solid var(--border-color)" }}>
              <h4 style={{ margin: 0, fontSize: "16px" }}>Line Items</h4>
            </div>
            <div className="table-responsive">
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead>
                  <tr style={{ backgroundColor: "var(--bg-color)" }}>
                    <th style={{ padding: "12px 20px", textAlign: "left", fontSize: "13px", color: "var(--text-muted)", fontWeight: "600" }}>Description</th>
                    <th style={{ padding: "12px 20px", textAlign: "right", fontSize: "13px", color: "var(--text-muted)", fontWeight: "600" }}>Qty</th>
                    <th style={{ padding: "12px 20px", textAlign: "right", fontSize: "13px", color: "var(--text-muted)", fontWeight: "600" }}>Price</th>
                    {/* <th style={{ padding: "12px 20px", textAlign: "right", fontSize: "13px", color: "var(--text-muted)", fontWeight: "600" }}>Tax (%)</th> */}
                    <th style={{ padding: "12px 20px", textAlign: "right", fontSize: "13px", color: "var(--text-muted)", fontWeight: "600" }}>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {invoice.items && invoice.items.map((item, idx) => (
                    <tr key={idx} style={{ borderBottom: "1px solid var(--border-color)" }}>
                      <td style={{ padding: "12px 20px", fontSize: "14px", color: "var(--text-color)" }}>{item.description}</td>
                      <td style={{ padding: "12px 20px", textAlign: "right", fontSize: "14px", color: "var(--text-color)" }}>{parseFloat(item.quantity).toFixed(2)}</td>
                      <td style={{ padding: "12px 20px", textAlign: "right", fontSize: "14px", color: "var(--text-color)" }}>{formatCurrency(item.unit_price, invoice.currency)}</td>
                      {/* <td style={{ padding: "12px 20px", textAlign: "right", fontSize: "14px", color: "var(--text-color)" }}>{item.tax_rate}%</td> */}
                      <td style={{ padding: "12px 20px", textAlign: "right", fontSize: "14px", fontWeight: "500", color: "var(--text-color)" }}>{formatCurrency(item.total, invoice.currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {(invoice.notes || invoice.terms) && (
            <div className="card">
              {invoice.notes && (
                <div style={{ marginBottom: "20px" }}>
                  <h4 style={{ margin: "0 0 8px", fontSize: "14px", color: "var(--text-muted)" }}>Notes</h4>
                  <p style={{ margin: 0, fontSize: "14px", whiteSpace: "pre-wrap" }}>{invoice.notes}</p>
                </div>
              )}
              {invoice.terms && (
                <div>
                  <h4 style={{ margin: "0 0 8px", fontSize: "14px", color: "var(--text-muted)" }}>Terms & Conditions</h4>
                  <p style={{ margin: 0, fontSize: "14px", whiteSpace: "pre-wrap" }}>{invoice.terms}</p>
                </div>
              )}
            </div>
          )}

        </div>

        {/* Right Column: Summary Box */}
        <div style={{ flex: "1 1 300px" }}>
          <div className="card" style={{ position: "sticky", top: "24px" }}>
            <h4 style={{ margin: "0 0 16px", fontSize: "16px", borderBottom: "1px solid var(--border-color)", paddingBottom: "12px" }}>Summary</h4>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "12px", fontSize: "14px" }}>
              <span style={{ color: "var(--text-muted)" }}>Subtotal</span>
              <span>{formatCurrency(invoice.subtotal, invoice.currency)}</span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "12px", fontSize: "14px" }}>
              <span style={{ color: "var(--text-muted)" }}>Discount</span>
              <span style={{ color: "var(--danger-color)" }}>-{formatCurrency(invoice.discount_amount, invoice.currency)}</span>
            </div>
            {/* Tax Total (Hidden for now as not GST registered)
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "12px", fontSize: "14px" }}>
              <span style={{ color: "var(--text-muted)" }}>Tax Total</span>
              <span>{formatCurrency(invoice.tax_total, invoice.currency)}</span>
            </div> */}
            <div style={{ display: "flex", justifyContent: "space-between", paddingTop: "16px", borderTop: "2px solid var(--border-color)", fontSize: "20px", fontWeight: "700", color: "var(--primary-color)" }}>
              <span>Grand Total</span>
              <span>{formatCurrency(invoice.grand_total, invoice.currency)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Send Modal */}
      {sendModal && (
        <div style={{ position: "fixed", top: 0, left: 0, width: "100vw", height: "100vh", backgroundColor: "rgba(8,17,32,0.8)", backdropFilter: "blur(4px)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center", animation: "fadeIn 0.2s ease-out" }}>
          <div className="card" style={{ width: "450px", padding: "24px", borderRadius: "12px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
              <h3 style={{ margin: 0, fontSize: "18px" }}>Send Invoice to Client</h3>
              <button type="button" onClick={() => setSendModal(false)} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--text-muted)" }}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
              </button>
            </div>
            <p style={{ fontSize: "14px", color: "var(--text-muted)", marginBottom: "20px" }}>
              This will send an email with a PDF attachment to <strong>{invoice.client_email}</strong>. Select the payment mode for this invoice.
            </p>
            <div style={{ marginBottom: "24px" }}>
              <label style={{ display: "block", marginBottom: "6px", fontSize: "13px", fontWeight: "600" }}>Payment Mode</label>
              <select className="form-input" value={paymentMode} onChange={(e) => setPaymentMode(e.target.value)}>
                <option value="Payment Gateway">Payment Gateway (Razorpay Link)</option>
                <option value="Bank Transfer">Direct Bank Transfer</option>
                <option value="UPI">Direct UPI</option>
                <option value="Cash">Cash</option>
                <option value="Cheque">Cheque</option>
                <option value="Other">Other</option>
              </select>
              {paymentMode === 'Payment Gateway' && (
                <p style={{ marginTop: "8px", fontSize: "12px", color: "var(--text-muted)" }}>
                  A Razorpay payment link will be generated and embedded in the email automatically.
                </p>
              )}
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "12px" }}>
              <button type="button" className="btn btn-secondary" onClick={() => setSendModal(false)} disabled={sendLoading}>Cancel</button>
              <button type="button" className="btn btn-primary" onClick={handleSend} disabled={sendLoading}>
                {sendLoading ? "Sending..." : "Send Email"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mark Paid Modal */}
      {markPaidModal && (
        <div style={{ position: "fixed", top: 0, left: 0, width: "100vw", height: "100vh", backgroundColor: "rgba(8,17,32,0.8)", backdropFilter: "blur(4px)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center", animation: "fadeIn 0.2s ease-out" }}>
          <div className="card" style={{ width: "450px", padding: "24px", borderRadius: "12px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
              <h3 style={{ margin: 0, fontSize: "18px" }}>Mark Invoice as Paid</h3>
              <button type="button" onClick={() => setMarkPaidModal(false)} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--text-muted)" }}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
              </button>
            </div>
            <div style={{ marginBottom: "24px" }}>
              <label style={{ display: "block", marginBottom: "6px", fontSize: "13px", fontWeight: "600" }}>Payment Method Received</label>
              <select className="form-input" value={markPaidMethod} onChange={(e) => setMarkPaidMethod(e.target.value)}>
                <option value="Bank Transfer">Direct Bank Transfer / NEFT / RTGS / IMPS</option>
                <option value="UPI">UPI</option>
                <option value="Cash">Cash</option>
                <option value="Cheque">Cheque</option>
                <option value="Payment Gateway">Payment Gateway</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "12px" }}>
              <button type="button" className="btn btn-secondary" onClick={() => setMarkPaidModal(false)} disabled={markPaidLoading}>Cancel</button>
              <button type="button" className="btn" style={{ backgroundColor: "var(--success-color)", color: "#fff", border: "none" }} onClick={handleMarkPaid} disabled={markPaidLoading}>
                {markPaidLoading ? "Saving..." : "Mark as Paid"}
              </button>
            </div>
          </div>
        </div>
      )}

    </AdminLayout>
  );
}
