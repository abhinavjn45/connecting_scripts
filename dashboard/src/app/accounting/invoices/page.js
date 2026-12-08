"use client";

import { useState, useEffect } from 'react';
import AdminLayout from '@/components/AdminLayout';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

const STATUS_LIST = ["draft", "sent", "paid", "overdue"];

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

export default function InvoicesPage() {
  const router = useRouter();
  const [invoices, setInvoices] = useState([]);
  const [totalInvoices, setTotalInvoices] = useState(0);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState("All");

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  const [crudPermissions, setCrudPermissions] = useState({
    read: false,
    create: false,
    update: false,
    delete: false
  });

  const fetchInvoices = async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({
        page,
        limit,
        search: debouncedSearch,
        status: filterStatus === "All" ? "" : filterStatus
      });
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000'}/api/invoices?${params.toString()}`, {
        credentials: "include"
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setInvoices(data.invoices || []);
        setTotalInvoices(data.total || 0);
      } else {
        setError(data.message || "Failed to fetch invoices.");
      }
    } catch {
      setError("Unable to connect to backend server.");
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
    window.addEventListener("rbac-update", loadPermissions);
    return () => window.removeEventListener("rbac-update", loadPermissions);
  }, []);

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(searchQuery);
    }, 500);
    return () => clearTimeout(handler);
  }, [searchQuery]);

  useEffect(() => {
    if (crudPermissions.read) {
      setPage(1);
      fetchInvoices();
    }
  }, [debouncedSearch, filterStatus, limit, crudPermissions.read]);

  useEffect(() => {
    if (crudPermissions.read && page > 1) {
      fetchInvoices();
    }
  }, [page]);

  const confirmDelete = (invoice) => {
    if (!crudPermissions.delete) return;
    setDeleteTarget(invoice);
    setDeleteError("");
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleteLoading(true);
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000'}/api/invoices/${deleteTarget.id}`, {
        method: "DELETE",
        credentials: "include"
      });
      const data = await res.json();
      if (res.ok && data.success) {
        fetchInvoices();
        setDeleteTarget(null);
        setDeleteError("");
      } else {
        setDeleteError(data.message || "Failed to delete invoice.");
      }
    } catch {
      setDeleteError("Unable to connect to backend server.");
    } finally {
      setDeleteLoading(false);
    }
  };

  const statusBadgeClass = (status) => {
    const map = { draft: "secondary", sent: "primary", paid: "success", overdue: "danger" };
    return map[status] || "secondary";
  };

  const handleDownload = (id, invoiceNumber) => {
    const url = `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000'}/api/invoices/${id}/pdf?download=true`;
    // We need to fetch with credentials to pass the cookie, then create an object URL to download
    fetch(url, { credentials: "include" })
      .then(res => res.blob())
      .then(blob => {
        const blobUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = blobUrl;
        a.download = `${invoiceNumber}.pdf`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(blobUrl);
      })
      .catch(err => console.error("Error downloading PDF:", err));
  };

  const handlePrint = (id) => {
    const url = `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000'}/api/invoices/${id}/pdf`;
    fetch(url, { credentials: "include" })
      .then(res => res.blob())
      .then(blob => {
        const blobUrl = URL.createObjectURL(blob);
        const iframe = document.createElement('iframe');
        iframe.style.display = 'none';
        iframe.src = blobUrl;
        document.body.appendChild(iframe);
        iframe.onload = function() {
          setTimeout(() => {
            iframe.contentWindow.focus();
            iframe.contentWindow.print();
            // Optional: document.body.removeChild(iframe);
          }, 500);
        };
      })
      .catch(err => console.error("Error printing PDF:", err));
  };

  return (
    <AdminLayout title="Invoices">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "24px", gap: "16px", flexWrap: "wrap" }}>
        <div>
          <h2 style={{ margin: "0 0 6px 0", fontSize: "22px", fontWeight: "700" }}>Invoices</h2>
          <p style={{ margin: 0, color: "var(--text-muted)", fontSize: "14px" }}>
            Generate professional invoice worksheets, monitor payments, dues, and process payment links.
          </p>
        </div>
        {crudPermissions.create && (
          <Link href="/accounting/invoices/create" className="btn btn-primary" style={{ padding: "12px 20px", display: "flex", alignItems: "center", gap: "8px", textDecoration: "none" }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <line x1="12" y1="5" x2="12" y2="19" />
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
            Create New Invoice
          </Link>
        )}
      </div>

      <div className="card" style={{ padding: "16px 20px", marginBottom: "20px", display: "flex", gap: "12px", flexWrap: "wrap", alignItems: "center" }}>
        <div style={{ position: "relative", flex: "1 1 260px" }}>
          <svg style={{ position: "absolute", left: "12px", top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)" }} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <input type="text" className="form-input" placeholder="Search by invoice number or client name..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} style={{ paddingLeft: "40px", fontSize: "13px" }} />
        </div>
        <select className="form-input" value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} style={{ flex: "0 1 160px", fontSize: "13px" }}>
          <option value="All">All Statuses</option>
          {STATUS_LIST.map(s => <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>)}
        </select>
        <span style={{ fontSize: "13px", color: "var(--text-muted)", whiteSpace: "nowrap" }}>
          {totalInvoices} {totalInvoices === 1 ? "invoice" : "invoices"} found
        </span>
      </div>

      {error && <div style={{ padding: "12px 16px", backgroundColor: "var(--danger-light)", color: "var(--danger-color)", borderRadius: "8px", marginBottom: "16px", fontSize: "14px", fontWeight: "600" }}>{error}</div>}

      <div className="card" style={{ padding: 0, overflowX: "auto", overflowY: "hidden" }}>
        {loading ? (
          <div style={{ padding: "40px", textAlign: "center", color: "var(--text-muted)", fontSize: "14px" }}>
            <div style={{ width: "36px", height: "36px", border: "3px solid rgba(77,68,197,0.2)", borderTop: "3px solid var(--primary-color)", borderRadius: "50%", animation: "spin 0.8s linear infinite", margin: "0 auto 16px" }} />
            Loading invoices...
          </div>
        ) : invoices.length === 0 ? (
          <div style={{ padding: "40px", textAlign: "center", color: "var(--text-muted)", fontSize: "14px" }}>
            <p style={{ margin: 0 }}>No invoices found.</p>
          </div>
        ) : (
          <div className="table-responsive">
            <table className="custom-table" style={{ tableLayout: "fixed", width: "100%", minWidth: "1000px" }}>
              <thead>
                <tr>
                  <th style={{ width: "150px" }}>Invoice No.</th>
                  <th style={{ width: "220px" }}>Client</th>
                  <th style={{ width: "150px" }}>Issue Date</th>
                  <th style={{ width: "150px" }}>Due Date</th>
                  <th style={{ width: "150px", textAlign: "right" }}>Amount</th>
                  <th style={{ width: "120px" }}>Status</th>
                  {(crudPermissions.read || crudPermissions.update || crudPermissions.delete) && <th style={{ width: "120px", textAlign: "right" }}>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {invoices.map((inv) => (
                  <tr key={inv.id}>
                    <td><strong>{inv.invoice_number}</strong></td>
                    <td>
                      <div style={{ fontSize: "14px", color: "var(--text-color)", fontWeight: "600" }}>{inv.client_name}</div>
                      <div style={{ fontSize: "12px", color: "var(--text-muted)" }}>{inv.client_email}</div>
                    </td>
                    <td style={{ fontSize: "13px", color: "var(--text-color)" }}>{formatDate(inv.issue_date)}</td>
                    <td style={{ fontSize: "13px", color: "var(--text-color)" }}>{formatDate(inv.due_date)}</td>
                    <td style={{ textAlign: "right", fontSize: "14px", fontWeight: "600" }}>{formatCurrency(inv.grand_total, inv.currency)}</td>
                    <td>
                      <span className={`badge ${statusBadgeClass(inv.status)}`} style={{ fontSize: "11px", padding: "4px 8px", borderRadius: "6px" }}>
                        {inv.status.charAt(0).toUpperCase() + inv.status.slice(1)}
                      </span>
                    </td>
                    {(crudPermissions.read || crudPermissions.update || crudPermissions.delete) && (
                      <td style={{ textAlign: "right" }}>
                        <div style={{ display: "flex", gap: "6px", justifyContent: "flex-end" }}>
                          {crudPermissions.read && (
                            <>
                              <Link href={`/accounting/invoices/${inv.id}`} className="btn btn-secondary" style={{ padding: "6px", width: "28px", height: "28px", display: "flex", alignItems: "center", justifyContent: "center" }} title="View Invoice">
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                              </Link>
                              <button type="button" onClick={() => handlePrint(inv.id)} className="btn btn-secondary" style={{ padding: "6px", width: "28px", height: "28px", display: "flex", alignItems: "center", justifyContent: "center" }} title="Print Invoice">
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="6 9 6 2 18 2 18 9"></polyline><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"></path><rect x="6" y="14" width="12" height="8"></rect></svg>
                              </button>
                              <button type="button" onClick={() => handleDownload(inv.id, inv.invoice_number)} className="btn btn-secondary" style={{ padding: "6px", width: "28px", height: "28px", display: "flex", alignItems: "center", justifyContent: "center" }} title="Download PDF">
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>
                              </button>
                            </>
                          )}
                          {crudPermissions.update && (
                            <Link href={`/accounting/invoices/edit/${inv.id}`} className="btn btn-secondary" style={{ padding: "6px", width: "28px", height: "28px", display: "flex", alignItems: "center", justifyContent: "center", backgroundColor: "var(--primary-light)", color: "var(--primary-color)", borderColor: "var(--border-color)" }} title="Edit Invoice">
                              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
                            </Link>
                          )}
                          {crudPermissions.delete && (
                            <button type="button" onClick={() => confirmDelete(inv)} style={{ padding: "6px", width: "28px", height: "28px", display: "flex", alignItems: "center", justifyContent: "center", backgroundColor: "var(--danger-light)", color: "var(--danger-color)", border: "1px solid var(--border-color)", borderRadius: "6px", cursor: "pointer" }} title="Delete Invoice">
                              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" /></svg>
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {invoices.length > 0 && (
          <div style={{ padding: "12px 20px", display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: "1px solid var(--border-color)", backgroundColor: "#fdfdfd" }}>
            <div style={{ fontSize: "13px", color: "var(--text-muted)" }}>Showing <strong>{totalInvoices > 0 ? (page - 1) * limit + 1 : 0}</strong> to <strong>{Math.min(page * limit, totalInvoices)}</strong> of <strong>{totalInvoices}</strong> invoices</div>
            <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "13px", color: "var(--text-muted)" }}>
                Rows:
                <select value={limit} onChange={(e) => { setLimit(Number(e.target.value)); setPage(1); }} style={{ padding: "4px 8px", borderRadius: "6px", border: "1px solid var(--border-color)", outline: "none", cursor: "pointer", backgroundColor: "#fff" }}>
                  <option value={10}>10</option>
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                </select>
              </div>
              <div style={{ display: "flex", gap: "4px" }}>
                <button type="button" disabled={page === 1} onClick={() => setPage(p => p - 1)} style={{ padding: "6px 12px", backgroundColor: page === 1 ? "var(--border-color)" : "#fff", color: page === 1 ? "var(--text-muted)" : "var(--text-color)", border: "1px solid var(--border-color)", borderRadius: "6px", cursor: page === 1 ? "not-allowed" : "pointer", fontSize: "13px", fontWeight: "500" }}>Prev</button>
                <button type="button" disabled={page * limit >= totalInvoices} onClick={() => setPage(p => p + 1)} style={{ padding: "6px 12px", backgroundColor: page * limit >= totalInvoices ? "var(--border-color)" : "#fff", color: page * limit >= totalInvoices ? "var(--text-muted)" : "var(--text-color)", border: "1px solid var(--border-color)", borderRadius: "6px", cursor: page * limit >= totalInvoices ? "not-allowed" : "pointer", fontSize: "13px", fontWeight: "500" }}>Next</button>
              </div>
            </div>
          </div>
        )}
      </div>

      {deleteTarget && (
        <div style={{ position: "fixed", top: 0, left: 0, width: "100vw", height: "100vh", backgroundColor: "rgba(8,17,32,0.8)", backdropFilter: "blur(4px)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center", animation: "fadeIn 0.2s ease-out" }}>
          <div className="card" style={{ width: "400px", padding: "24px", borderRadius: "12px" }}>
            <h3 style={{ margin: "0 0 12px 0", fontSize: "18px", color: "var(--danger-color)" }}>Confirm Deletion</h3>
            <p style={{ fontSize: "14px", color: "var(--text-muted)", marginBottom: "20px" }}>Are you sure you want to delete Invoice <strong>{deleteTarget.invoice_number}</strong>? This action cannot be undone.</p>
            {deleteError && <div style={{ color: "var(--danger-color)", fontSize: "13px", marginBottom: "12px", padding: "8px", backgroundColor: "var(--danger-light)", borderRadius: "6px" }}>{deleteError}</div>}
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "12px" }}>
              <button type="button" className="btn btn-secondary" onClick={() => { setDeleteTarget(null); setDeleteError(""); }} disabled={deleteLoading}>Cancel</button>
              <button type="button" className="btn" style={{ backgroundColor: "var(--danger-color)", color: "#fff", border: "none" }} onClick={handleDelete} disabled={deleteLoading}>
                {deleteLoading ? "Deleting..." : "Delete Invoice"}
              </button>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
