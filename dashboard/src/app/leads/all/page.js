"use client";

import { useState, useEffect, useRef } from "react";
import AdminLayout from "@/components/AdminLayout";

const SALUTATIONS = ["Mr.", "Mrs.", "Miss", "Ms.", "Dr.", "Prof.", "Other"];
const LEAD_STATUSES = ["captured", "contacted", "design_shared", "quotation_shared", "failed", "closed", "deleted"];
const SERVICES_LIST = [
  "Website Development",
  "Mobile Application Development",
  "Social Media Marketing",
  "Social Media Management",
  "Google & Meta Ads management",
  "Graphic Designing",
  "Video Editing",
  "2D/3D Editing",
  "IMDb Campaign Management",
  "Custom Software Development",
  "Search Engine Optimization"
];

const emptyForm = {
  salutation: "Mr.",
  full_name: "",
  email: "",
  phone: "",
  whatsapp: "",
  services_needed: [],
  status: "captured",
  business_name: "",
  business_address: "",
  social_media_links: [],
  notes: ""
};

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

export default function AllLeadsPage() {
  const [leads, setLeads] = useState([]);
  const [totalLeads, setTotalLeads] = useState(0);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState("All");
  const [sortBy, setSortBy] = useState("created_at");
  const [sortOrder, setSortOrder] = useState("DESC");

  // Modal state
  const [showModal, setShowModal] = useState(false);
  const [editingLead, setEditingLead] = useState(null); // null = create mode
  const [isViewMode, setIsViewMode] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [modalLoading, setModalLoading] = useState(false);
  const [modalMsg, setModalMsg] = useState({ type: "", text: "" });
  const [sameAsPhone, setSameAsPhone] = useState(false);

  // Delete confirmation
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  // Local CRUD Permission status — default false until verified from live API
  const [crudPermissions, setCrudPermissions] = useState({
    read: false,
    create: false,
    update: false,
    delete: false
  });

  const fetchLeads = async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({
        page,
        limit,
        search: debouncedSearch,
        status: filterStatus,
        sortBy,
        sortOrder
      });
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000'}/api/leads?${params.toString()}`, {
        credentials: "include",
      });
      const contentType = res.headers.get("content-type");
      if (contentType && contentType.includes("application/json")) {
        const data = await res.json();
        if (res.ok && data.success) {
          setLeads(data.leads);
          setTotalLeads(data.total || 0);
        } else {
          setError(data.message || "Failed to load leads.");
        }
      } else {
        setError("Backend API endpoint not available yet.");
        setLeads([]);
      }
    } catch {
      setError("Unable to connect to backend server.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(searchQuery);
    }, 500);
    return () => clearTimeout(handler);
  }, [searchQuery]);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, filterStatus, limit, sortBy, sortOrder]);

  useEffect(() => {
    fetchLeads();
  }, [page, limit, debouncedSearch, filterStatus, sortBy, sortOrder]);

  useEffect(() => {
    const loadPermissions = async () => {
      // 1. Apply cached permissions from localStorage immediately (avoids blank screen flash)
      try {
        const stored = localStorage.getItem("cs_rbac_permissions");
        if (stored) {
          const perms = JSON.parse(stored);
          if (perms.leads) setCrudPermissions(perms.leads);
        }
      } catch (e) {}

      // 2. Always fetch live permissions from backend (authoritative source)
      try {
        const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000'}/api/auth/permissions`, {
          credentials: 'include'
        });
        if (res.ok) {
          const data = await res.json();
          if (data.success && data.permissions?.leads) {
            setCrudPermissions(data.permissions.leads);
            const stored = localStorage.getItem("cs_rbac_permissions");
            const allPerms = stored ? JSON.parse(stored) : {};
            allPerms.leads = data.permissions.leads;
            localStorage.setItem("cs_rbac_permissions", JSON.stringify(allPerms));
          }
        }
      } catch (e) {}
    };
    loadPermissions();
    window.addEventListener("rbac-update", loadPermissions);
    return () => window.removeEventListener("rbac-update", loadPermissions);
  }, []);

  const openCreateModal = () => {
    if (!crudPermissions.create) return;
    setEditingLead(null);
    setIsViewMode(false);
    setForm(emptyForm);
    setSameAsPhone(false);
    setModalMsg({ type: "", text: "" });
    setShowModal(true);
  };

  const openEditModal = (lead, viewOnly = false) => {
    setEditingLead(lead);
    setIsViewMode(viewOnly);
    
    let parsedServices = [];
    try { parsedServices = typeof lead.services_needed === 'string' ? JSON.parse(lead.services_needed) : (lead.services_needed || []); } catch (e) {}
    
    let parsedSocialLinks = [];
    try { parsedSocialLinks = typeof lead.social_media_links === 'string' ? JSON.parse(lead.social_media_links) : (lead.social_media_links || []); } catch (e) {}

    setForm({
      salutation: lead.salutation || "Mr.",
      full_name: lead.full_name || "",
      email: lead.email || "",
      phone: lead.phone || "",
      whatsapp: lead.whatsapp || "",
      services_needed: parsedServices,
      status: lead.status || "captured",
      business_name: lead.business_name || "",
      business_address: lead.business_address || "",
      social_media_links: parsedSocialLinks,
      notes: lead.notes || ""
    });
    setSameAsPhone(lead.phone === lead.whatsapp && lead.phone !== "");
    setModalMsg({ type: "", text: "" });
    setShowModal(true);
  };

  const handleReset = () => {
    if (editingLead) {
      openEditModal(editingLead, isViewMode);
    } else {
      openCreateModal();
    }
  };

  const closeModal = () => {
    setShowModal(false);
    setEditingLead(null);
    setForm(emptyForm);
    setModalMsg({ type: "", text: "" });
  };

  const handleFormChange = (field, value) => {
    setForm((prev) => {
      const updated = { ...prev, [field]: value };
      if (field === 'phone' && sameAsPhone) {
        updated.whatsapp = value;
      }
      return updated;
    });
  };

  const handleSameAsPhoneToggle = (checked) => {
    setSameAsPhone(checked);
    if (checked) {
      setForm((prev) => ({ ...prev, whatsapp: prev.phone }));
    }
  };

  const toggleService = (service) => {
    setForm(prev => {
      const exists = prev.services_needed.includes(service);
      if (exists) {
        return { ...prev, services_needed: prev.services_needed.filter(s => s !== service) };
      } else {
        return { ...prev, services_needed: [...prev.services_needed, service] };
      }
    });
  };

  const addSocialLink = () => {
    setForm(prev => ({
      ...prev,
      social_media_links: [...prev.social_media_links, { platform: 'LinkedIn', url: '' }]
    }));
  };

  const updateSocialLink = (index, field, value) => {
    const updatedLinks = [...form.social_media_links];
    updatedLinks[index][field] = value;
    setForm(prev => ({ ...prev, social_media_links: updatedLinks }));
  };

  const removeSocialLink = (index) => {
    const updatedLinks = form.social_media_links.filter((_, i) => i !== index);
    setForm(prev => ({ ...prev, social_media_links: updatedLinks }));
  };

  const validateForm = () => {
    if (!form.full_name.trim()) return 'Full name is required.';
    if (!form.phone.trim()) return 'Phone number is required.';
    if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) return 'Please enter a valid email address.';
    for (const link of form.social_media_links) {
      if (link.url && !/^https?:\/\//.test(link.url.trim())) return 'Social media URLs must start with http:// or https://';
    }
    return null;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const validationError = validateForm();
    if (validationError) {
      setModalMsg({ type: 'error', text: validationError });
      return;
    }
    setModalLoading(true);
    setModalMsg({ type: "", text: "" });

    try {
      if (editingLead) {
        const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000'}/api/leads/${editingLead.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify(form),
        });
        const data = await res.json();
        if (res.ok && data.success) {
          setModalMsg({ type: "success", text: "Lead updated successfully." });
          fetchLeads();
          setTimeout(closeModal, 1500);
        } else {
          setModalMsg({ type: "error", text: data.message || "Failed to update lead." });
        }
      } else {
        const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000'}/api/leads`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify(form),
        });
        const data = await res.json();
        if (res.ok && data.success) {
          setModalMsg({ type: "success", text: "Lead created successfully." });
          fetchLeads();
          setTimeout(closeModal, 1500);
        } else {
          setModalMsg({ type: "error", text: data.message || "Failed to create lead." });
        }
      }
    } catch {
      setModalMsg({ type: "error", text: "Unable to connect to backend server." });
    } finally {
      setModalLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleteLoading(true);
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000'}/api/leads/${deleteTarget.id}`, {
        method: "DELETE",
        credentials: "include",
      });
      const data = await res.json();
      if (res.ok && data.success) {
        fetchLeads();
        setDeleteTarget(null);
        setDeleteError("");
      } else {
        setDeleteError(data.message || "Failed to delete lead.");
      }
    } catch {
      setDeleteError("Unable to connect to backend server.");
    } finally {
      setDeleteLoading(false);
    }
  };

  const statusBadgeClass = (status) => {
    const map = {
      captured: "primary",
      contacted: "warning",
      design_shared: "info",
      quotation_shared: "success",
      closed: "success",
      failed: "danger",
      deleted: "danger",
    };
    return map[status] || "primary";
  };

  const handleSort = (column) => {
    if (sortBy === column) {
      setSortOrder(sortOrder === "ASC" ? "DESC" : "ASC");
    } else {
      setSortBy(column);
      setSortOrder("ASC");
    }
  };

  const renderSortIndicator = (column) => {
    if (sortBy !== column) return <span style={{ opacity: 0.2, marginLeft: "4px" }}>↕</span>;
    return <span style={{ marginLeft: "4px", color: "var(--primary-color)", fontWeight: "bold" }}>{sortOrder === "ASC" ? "↑" : "↓"}</span>;
  };

  return (
    <AdminLayout title="All Leads">
      {/* Page Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "24px", gap: "16px", flexWrap: "wrap" }}>
        <div>
          <h2 style={{ margin: "0 0 6px 0", fontSize: "22px", fontWeight: "700" }}>All Leads</h2>
          <p style={{ margin: 0, color: "var(--text-muted)", fontSize: "14px" }}>
            Manage client inquiries, follow-ups, and convert prospects into loyal customers.
          </p>
        </div>
        {crudPermissions.create && (
          <button type="button" className="btn btn-primary" onClick={openCreateModal} style={{ padding: "12px 20px", display: "flex", alignItems: "center", gap: "8px" }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <line x1="12" y1="5" x2="12" y2="19" />
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
            Add New Lead
          </button>
        )}
      </div>

      {/* Filter Bar */}
      <div className="card" style={{ padding: "16px 20px", marginBottom: "20px", display: "flex", gap: "12px", flexWrap: "wrap", alignItems: "center" }}>
        <div style={{ position: "relative", flex: "1 1 260px" }}>
          <svg style={{ position: "absolute", left: "12px", top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)" }} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <input type="text" className="form-input" placeholder="Search by name, email, phone, business..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} style={{ paddingLeft: "40px", fontSize: "13px" }} />
        </div>
        <select className="form-input" value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} style={{ flex: "0 1 160px", fontSize: "13px" }}>
          <option value="All">All Statuses</option>
          {LEAD_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <span style={{ fontSize: "13px", color: "var(--text-muted)", whiteSpace: "nowrap" }}>
          {totalLeads} {totalLeads === 1 ? "lead" : "leads"} found
        </span>
      </div>

      {error && <div style={{ padding: "12px 16px", backgroundColor: "var(--danger-light)", color: "var(--danger-color)", borderRadius: "8px", marginBottom: "16px", fontSize: "14px", fontWeight: "600" }}>{error}</div>}

      <div className="card" style={{ padding: 0, overflowX: "auto", overflowY: "hidden" }}>
        {loading ? (
          <div style={{ padding: "40px", textAlign: "center", color: "var(--text-muted)", fontSize: "14px" }}>
            <div style={{ width: "36px", height: "36px", border: "3px solid rgba(77,68,197,0.2)", borderTop: "3px solid var(--primary-color)", borderRadius: "50%", animation: "spin 0.8s linear infinite", margin: "0 auto 16px" }} />
            Loading leads from database...
          </div>
        ) : leads.length === 0 ? (
          <div style={{ padding: "40px", textAlign: "center", color: "var(--text-muted)", fontSize: "14px" }}>
            <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" style={{ marginBottom: "12px", color: "var(--border-color)" }}>
              <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
              <circle cx="9" cy="7" r="4" />
              <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
              <path d="M16 3.13a4 4 0 0 1 0 7.75" />
            </svg>
            <p style={{ margin: 0 }}>No leads match your current filters.</p>
          </div>
        ) : (
          <div className="table-responsive">
            <table className="custom-table" style={{ tableLayout: "fixed", width: "100%", minWidth: "1800px" }}>
              <thead>
                <tr>
                  <th className="sticky-col-left" style={{ width: "220px", cursor: "pointer", userSelect: "none" }} onClick={() => handleSort('lead')}>Lead {renderSortIndicator('lead')}</th>
                  <th style={{ width: "220px", cursor: "pointer", userSelect: "none" }} onClick={() => handleSort('email')}>Email {renderSortIndicator('email')}</th>
                  <th style={{ width: "150px", cursor: "pointer", userSelect: "none" }} onClick={() => handleSort('phone')}>Phone {renderSortIndicator('phone')}</th>
                  <th style={{ width: "150px" }}>WhatsApp</th>
                  <th style={{ width: "200px" }}>Business Name</th>
                  <th style={{ width: "250px" }}>Business Address</th>
                  <th style={{ width: "200px" }}>Services</th>
                  <th style={{ width: "120px", cursor: "pointer", userSelect: "none" }} onClick={() => handleSort('status')}>Status {renderSortIndicator('status')}</th>
                  <th style={{ width: "120px", cursor: "pointer", userSelect: "none" }} onClick={() => handleSort('created_at')}>Date {renderSortIndicator('created_at')}</th>
                  {(crudPermissions.read || crudPermissions.update || crudPermissions.delete) && <th className="sticky-col-right" style={{ width: "160px", textAlign: "right" }}>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {leads.map((lead) => {
                  let services = [];
                  try { services = typeof lead.services_needed === 'string' ? JSON.parse(lead.services_needed) : (lead.services_needed || []); } catch (e) {}
                  return (
                  <tr key={lead.id}>
                    <td className="sticky-col-left">
                      <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                        <div style={{ width: "38px", height: "38px", borderRadius: "50%", flexShrink: 0, overflow: "hidden", backgroundColor: "var(--primary-light)", color: "var(--primary-color)", fontSize: "16px", fontWeight: "700", display: "flex", alignItems: "center", justifyContent: "center", border: "2px solid var(--border-color)" }}>
                          <span>{(lead.full_name || "L")[0].toUpperCase()}</span>
                        </div>
                        <div>
                          <strong style={{ fontSize: "14px", display: "block", color: "var(--text-color)" }}>
                            {lead.salutation} {lead.full_name}
                          </strong>
                        </div>
                      </div>
                    </td>
                    <td>
                      {lead.email ? (
                        <a href={`mailto:${lead.email}`} style={{ fontSize: "13px", color: "var(--text-color)", display: "flex", alignItems: "center", gap: "6px", textDecoration: "none", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={lead.email}>
                          <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{lead.email}</span>
                        </a>
                      ) : <span style={{ color: "var(--text-muted)", fontSize: "13px" }}>—</span>}
                    </td>
                    <td>
                      {lead.phone ? (
                        <a href={`tel:${lead.phone}`} style={{ fontSize: "13px", color: "var(--text-color)", display: "flex", alignItems: "center", gap: "6px", textDecoration: "none", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={lead.phone}>
                          <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{lead.phone}</span>
                        </a>
                      ) : <span style={{ color: "var(--text-muted)", fontSize: "13px" }}>—</span>}
                    </td>
                    <td>
                      {lead.whatsapp ? (
                        <a href={`https://wa.me/${lead.whatsapp.replace(/\D/g, '')}`} target="_blank" rel="noopener noreferrer" style={{ fontSize: "13px", color: "var(--text-color)", display: "flex", alignItems: "center", gap: "6px", textDecoration: "none", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={lead.whatsapp}>
                          <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{lead.whatsapp}</span>
                        </a>
                      ) : <span style={{ color: "var(--text-muted)", fontSize: "13px" }}>—</span>}
                    </td>
                    <td>
                      <strong style={{ fontSize: "13px", display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={lead.business_name}>{lead.business_name || "—"}</strong>
                    </td>
                    <td>
                      <span style={{ fontSize: "13px", color: "var(--text-muted)", display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={lead.business_address}>{lead.business_address || "—"}</span>
                    </td>
                    <td>
                      <div style={{ display: "flex", gap: "4px", flexWrap: "wrap" }}>
                        {services.slice(0, 2).map((s, i) => (
                          <span key={i} className="badge primary" style={{ fontSize: "10px", padding: "2px 6px", borderRadius: "4px" }}>{s}</span>
                        ))}
                        {services.length > 2 && <span className="badge" style={{ fontSize: "10px", padding: "2px 6px", borderRadius: "4px" }}>+{services.length - 2}</span>}
                      </div>
                    </td>
                    <td>
                      <span className={`badge ${statusBadgeClass(lead.status)}`} style={{ fontSize: "11px", padding: "4px 8px", borderRadius: "6px" }}>{lead.status}</span>
                    </td>
                    <td>
                      <span style={{ fontSize: "13px", color: "var(--text-muted)" }}>{formatDate(lead.created_at)}</span>
                    </td>
                    {(crudPermissions.read || crudPermissions.update || crudPermissions.delete) && (
                      <td className="sticky-col-right" style={{ textAlign: "right" }}>
                        <div style={{ display: "flex", gap: "6px", justifyContent: "flex-end" }}>
                        {crudPermissions.read && (
                          <button type="button" className="btn btn-secondary" onClick={() => openEditModal(lead, true)} style={{ padding: "6px", width: "28px", height: "28px", display: "flex", alignItems: "center", justifyContent: "center" }} title="View Lead">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                          </button>
                        )}
                        {crudPermissions.update && (
                          <button type="button" className="btn btn-secondary" onClick={() => openEditModal(lead, false)} style={{ padding: "6px", width: "28px", height: "28px", display: "flex", alignItems: "center", justifyContent: "center" }} title="Edit Lead">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" /><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" /></svg>
                          </button>
                        )}
                        {crudPermissions.delete && (
                          <button type="button" onClick={() => setDeleteTarget(lead)} style={{ padding: "6px", width: "28px", height: "28px", display: "flex", alignItems: "center", justifyContent: "center", backgroundColor: "var(--danger-light)", color: "var(--danger-color)", border: "1px solid var(--border-color)", borderRadius: "6px", cursor: "pointer", transition: "var(--transition)" }} title="Delete Lead">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" /></svg>
                          </button>
                        )}
                        </div>
                      </td>
                    )}
                  </tr>
                )})}
              </tbody>
            </table>
          </div>
        )}
        {leads.length > 0 && (
          <div style={{ padding: "12px 20px", display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: "1px solid var(--border-color)", backgroundColor: "#fdfdfd" }}>
            <div style={{ fontSize: "13px", color: "var(--text-muted)" }}>Showing <strong>{totalLeads > 0 ? (page - 1) * limit + 1 : 0}</strong> to <strong>{Math.min(page * limit, totalLeads)}</strong> of <strong>{totalLeads}</strong> leads</div>
            <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "13px", color: "var(--text-muted)" }}>
                Rows per page:
                <select value={limit} onChange={(e) => { setLimit(Number(e.target.value)); setPage(1); }} style={{ padding: "4px 8px", borderRadius: "6px", border: "1px solid var(--border-color)", outline: "none", cursor: "pointer", backgroundColor: "#fff" }}>
                  <option value={10}>10</option>
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                </select>
              </div>
              <div style={{ display: "flex", gap: "4px" }}>
                <button type="button" disabled={page === 1} onClick={() => setPage(p => p - 1)} style={{ padding: "6px 12px", backgroundColor: page === 1 ? "var(--border-color)" : "#fff", color: page === 1 ? "var(--text-muted)" : "var(--text-color)", border: "1px solid var(--border-color)", borderRadius: "6px", cursor: page === 1 ? "not-allowed" : "pointer", fontSize: "13px", fontWeight: "500" }}>Previous</button>
                <button type="button" disabled={page * limit >= totalLeads} onClick={() => setPage(p => p + 1)} style={{ padding: "6px 12px", backgroundColor: page * limit >= totalLeads ? "var(--border-color)" : "#fff", color: page * limit >= totalLeads ? "var(--text-muted)" : "var(--text-color)", border: "1px solid var(--border-color)", borderRadius: "6px", cursor: page * limit >= totalLeads ? "not-allowed" : "pointer", fontSize: "13px", fontWeight: "500" }}>Next</button>
              </div>
            </div>
          </div>
        )}
      </div>

      {showModal && (
        <div style={{ position: "fixed", top: 0, left: 0, width: "100vw", height: "100vh", backgroundColor: "rgba(8, 17, 32, 0.8)", backdropFilter: "blur(4px)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center", animation: "fadeIn 0.2s ease-out" }}>
          <div className="card" style={{ width: "900px", maxWidth: "95vw", maxHeight: "90vh", overflow: "hidden", padding: 0, borderRadius: "16px", boxShadow: "0 20px 60px rgba(0,0,0,0.5)", border: "1px solid var(--border-color)", display: "flex", flexDirection: "column" }}>
            <div style={{ padding: "24px 28px 16px", borderBottom: "1px solid var(--border-color)", flexShrink: 0, display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
              <div>
                <h3 style={{ margin: "0 0 4px 0", fontSize: "17px", fontWeight: "700" }}>{editingLead ? "Edit Lead Details" : "Create New Lead"}</h3>
                <p style={{ margin: "0", fontSize: "13px", color: "var(--text-muted)" }}>{editingLead ? "Updating lead data will reflect immediately." : "Fill in the prospect details below."}</p>
              </div>
              <button type="button" onClick={closeModal} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--text-muted)", padding: "4px", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
              </button>
            </div>
            {modalMsg.text && (
              <div style={{ padding: "12px 16px", borderRadius: "8px", margin: "16px 28px 0", fontSize: "13px", fontWeight: "600", flexShrink: 0, backgroundColor: modalMsg.type === "success" ? "var(--success-light)" : "var(--danger-light)", color: modalMsg.type === "success" ? "var(--success-color)" : "var(--danger-color)" }}>{modalMsg.text}</div>
            )}
            <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", flex: 1, overflow: "hidden" }}>
              <div className="custom-scrollbar" style={{ display: "flex", flexDirection: "column", gap: "24px", padding: "24px 28px", overflowY: "auto", flex: 1 }}>
                
                {/* Row 1: Salutation & Full Name */}
                <div style={{ display: "flex", gap: "16px" }}>
                  <div style={{ width: "120px", display: "flex", flexDirection: "column", gap: "6px" }}>
                    <label style={{ fontSize: "13px", fontWeight: "600", color: "var(--text-color)" }}>Salutation</label>
                    <select className="form-input" value={form.salutation} onChange={(e) => handleFormChange('salutation', e.target.value)} disabled={isViewMode}>
                      {SALUTATIONS.map(s => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>
                  <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: "6px" }}>
                    <label style={{ fontSize: "13px", fontWeight: "600", color: "var(--text-color)" }}>Full Name <span style={{ color: "var(--danger-color)" }}>*</span></label>
                    <input type="text" className="form-input" value={form.full_name} onChange={(e) => handleFormChange('full_name', e.target.value)} placeholder="e.g. John Doe" required readOnly={isViewMode} />
                  </div>
                </div>

                {/* Row 2: Email & Phone */}
                <div style={{ display: "flex", gap: "16px" }}>
                  <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: "6px" }}>
                    <label style={{ fontSize: "13px", fontWeight: "600", color: "var(--text-color)" }}>Email Address</label>
                    <input type="email" className="form-input" value={form.email} onChange={(e) => handleFormChange('email', e.target.value)} placeholder="e.g. john@example.com" readOnly={isViewMode} />
                  </div>
                  <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: "6px" }}>
                    <label style={{ fontSize: "13px", fontWeight: "600", color: "var(--text-color)" }}>Phone Number <span style={{ color: "var(--danger-color)" }}>*</span></label>
                    <input type="text" className="form-input" value={form.phone} onChange={(e) => handleFormChange('phone', e.target.value)} placeholder="e.g. +1 234 567 890" required readOnly={isViewMode} />
                  </div>
                </div>

                {/* Row 3: WhatsApp */}
                <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <label style={{ fontSize: "13px", fontWeight: "600", color: "var(--text-color)" }}>WhatsApp Number <span style={{ color: "var(--danger-color)" }}>*</span></label>
                    <label style={{ fontSize: "12px", display: "flex", alignItems: "center", gap: "6px", cursor: isViewMode ? "default" : "pointer", opacity: isViewMode ? 0.6 : 1 }}>
                      <input type="checkbox" checked={sameAsPhone} onChange={(e) => handleSameAsPhoneToggle(e.target.checked)} disabled={isViewMode} /> Same as Phone Number
                    </label>
                  </div>
                  <input type="text" className="form-input" value={form.whatsapp} onChange={(e) => handleFormChange('whatsapp', e.target.value)} placeholder="e.g. +1 234 567 890" required readOnly={sameAsPhone || isViewMode} style={{ backgroundColor: sameAsPhone || isViewMode ? 'var(--bg-color)' : '#fff' }} />
                </div>

                {/* Row 4: Business */}
                <div style={{ display: "flex", gap: "16px" }}>
                  <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: "6px" }}>
                    <label style={{ fontSize: "13px", fontWeight: "600", color: "var(--text-color)" }}>Business Name</label>
                    <input type="text" className="form-input" value={form.business_name} onChange={(e) => handleFormChange('business_name', e.target.value)} placeholder="e.g. Acme Corp" readOnly={isViewMode} />
                  </div>
                  <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: "6px" }}>
                    <label style={{ fontSize: "13px", fontWeight: "600", color: "var(--text-color)" }}>Business Address</label>
                    <input type="text" className="form-input" value={form.business_address} onChange={(e) => handleFormChange('business_address', e.target.value)} placeholder="123 Main St, City, Country" readOnly={isViewMode} />
                  </div>
                </div>

                {/* Row 5: Services */}
                <div style={{ display: "flex", flexDirection: "column", gap: "10px", padding: "16px", border: "1px solid var(--border-color)", borderRadius: "8px", backgroundColor: "var(--bg-color)" }}>
                  <label style={{ fontSize: "13px", fontWeight: "600", color: "var(--text-color)" }}>Services Needed</label>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
                    {SERVICES_LIST.map(service => (
                      <label key={service} style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "13px", cursor: isViewMode ? "default" : "pointer", opacity: isViewMode ? 0.7 : 1 }}>
                        <input type="checkbox" checked={form.services_needed.includes(service)} onChange={() => toggleService(service)} disabled={isViewMode} />
                        {service}
                      </label>
                    ))}
                  </div>
                </div>

                {/* Row 6: Status & Social Media */}
                <div style={{ display: "flex", gap: "24px" }}>
                  <div style={{ flex: "0 0 250px", display: "flex", flexDirection: "column", gap: "6px" }}>
                    <label style={{ fontSize: "13px", fontWeight: "600", color: "var(--text-color)" }}>Lead Status</label>
                    <select className="form-input" value={form.status} onChange={(e) => handleFormChange('status', e.target.value)} disabled={isViewMode}>
                      {LEAD_STATUSES.map(s => <option key={s} value={s}>{s.replace('_', ' ')}</option>)}
                    </select>
                  </div>

                  <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: "12px" }}>
                    <div style={{ display: "flex", justifyContent: "flex-end", alignItems: "center" }}>
                      {!isViewMode && <button type="button" onClick={addSocialLink} style={{ fontSize: "12px", background: "none", border: "none", color: "var(--primary-color)", cursor: "pointer", fontWeight: "600" }}>+ Add Link</button>}
                    </div>
                    {form.social_media_links.map((link, index) => (
                      <div key={index} style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                        <select className="form-input" value={link.platform} onChange={(e) => updateSocialLink(index, 'platform', e.target.value)} style={{ width: "120px" }} disabled={isViewMode}>
                          <option value="LinkedIn">LinkedIn</option>
                          <option value="Facebook">Facebook</option>
                          <option value="Instagram">Instagram</option>
                          <option value="Twitter">Twitter</option>
                          <option value="Website">Website</option>
                          <option value="Other">Other</option>
                        </select>
                        {isViewMode ? (
                          <a href={link.url} target="_blank" rel="noopener noreferrer" style={{ flex: 1, padding: "8px 12px", border: "1px solid var(--border-color)", borderRadius: "6px", color: "var(--primary-color)", textDecoration: "none", fontSize: "14px", backgroundColor: "var(--bg-color)", display: "flex", alignItems: "center", gap: "6px" }} title="Open Link">
                            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{link.url}</span>
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ marginLeft: "auto", flexShrink: 0 }}><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /><polyline points="15 3 21 3 21 9" /><line x1="10" y1="14" x2="21" y2="3" /></svg>
                          </a>
                        ) : (
                          <input type="url" className="form-input" placeholder="https://..." value={link.url} onChange={(e) => updateSocialLink(index, 'url', e.target.value)} style={{ flex: 1 }} />
                        )}
                        {!isViewMode && <button type="button" onClick={() => removeSocialLink(index)} style={{ background: "none", border: "none", color: "var(--danger-color)", cursor: "pointer", padding: "0 8px" }}>✕</button>}
                      </div>
                    ))}
                    {form.social_media_links.length === 0 && <span style={{ fontSize: "12px", color: "var(--text-muted)", fontStyle: "italic" }}>No links added yet.</span>}
                  </div>
                </div>

                {/* Row 7: Notes */}
                <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                  <label style={{ fontSize: "13px", fontWeight: "600", color: "var(--text-color)" }}>Notes / Discussion Details</label>
                  <textarea className="form-input" rows="4" placeholder="Brief summary of discussions..." value={form.notes} onChange={(e) => handleFormChange('notes', e.target.value)} readOnly={isViewMode}></textarea>
                </div>

              </div>

              <div style={{ padding: "16px 28px", borderTop: "1px solid var(--border-color)", display: "flex", justifyContent: "flex-end", gap: "12px", backgroundColor: "#fdfdfd" }}>
                {!isViewMode && (
                  <button type="button" className="btn btn-secondary" onClick={handleReset} disabled={modalLoading}>Reset</button>
                )}
                <button type="button" className="btn btn-secondary" onClick={closeModal} disabled={modalLoading}>{isViewMode ? "Close" : "Cancel"}</button>
                {!isViewMode && (
                  <button type="submit" className="btn btn-primary" disabled={modalLoading} style={{ minWidth: "120px" }}>
                    {modalLoading ? "Saving..." : "Save Lead Details"}
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}

      {deleteTarget && (
        <div style={{ position: "fixed", top: 0, left: 0, width: "100vw", height: "100vh", backgroundColor: "rgba(8, 17, 32, 0.8)", backdropFilter: "blur(4px)", zIndex: 1100, display: "flex", alignItems: "center", justifyContent: "center", animation: "fadeIn 0.2s ease-out" }}>
          <div className="card" style={{ width: "400px", padding: "24px", borderRadius: "16px", textAlign: "center", boxShadow: "0 20px 60px rgba(0,0,0,0.5)" }}>
            <div style={{ width: "48px", height: "48px", borderRadius: "50%", backgroundColor: "var(--danger-light)", color: "var(--danger-color)", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 16px" }}>
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" /><line x1="12" y1="9" x2="12" y2="13" /><line x1="12" y1="17" x2="12.01" y2="17" /></svg>
            </div>
            <h3 style={{ margin: "0 0 8px 0", fontSize: "18px", fontWeight: "700" }}>Delete this lead?</h3>
            <p style={{ margin: "0 0 24px 0", fontSize: "14px", color: "var(--text-muted)" }}>
              Are you sure you want to delete <strong>{deleteTarget.full_name}</strong>? This action cannot be undone.
            </p>
            {deleteError && (
              <div style={{ padding: "12px", backgroundColor: "var(--danger-light)", color: "var(--danger-color)", borderRadius: "8px", marginBottom: "20px", fontSize: "13px", fontWeight: "600", textAlign: "left" }}>
                {deleteError}
              </div>
            )}
            <div style={{ display: "flex", gap: "12px", justifyContent: "center" }}>
              <button type="button" className="btn btn-secondary" onClick={() => { setDeleteTarget(null); setDeleteError(""); }} disabled={deleteLoading}>Cancel</button>
              <button type="button" onClick={handleDelete} disabled={deleteLoading} style={{ padding: "10px 20px", backgroundColor: "var(--danger-color)", color: "#fff", border: "none", borderRadius: "8px", fontWeight: "600", cursor: "pointer" }}>
                {deleteLoading ? "Deleting..." : "Yes, Delete"}
              </button>
            </div>
          </div>
        </div>
      )}

      <style jsx global>{`
        @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
        @keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
      `}</style>
    </AdminLayout>
  );
}
