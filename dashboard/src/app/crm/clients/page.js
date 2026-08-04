"use client";

import { useState, useEffect } from 'react';
import AdminLayout from '@/components/AdminLayout';
import Select from 'react-select';
import CreatableSelect from 'react-select/creatable';
import { Country, State, City } from 'country-state-city';

const CLIENT_STATUSES = ["active", "inactive", "deleted"];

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
  salutation: '',
  full_name: '',
  company_name: '',
  email: '',
  phone: '',
  whatsapp: '',
  address_line1: '',
  address_line2: '',
  landmark: '',
  country: '',
  state: '',
  city: '',
  pincode: '',
  status: 'active',
  gstin: '',
  industry: '',
  lead_source: '',
  onboarding_date: '',
  services_provided: [],
  social_media_links: [],
  secondary_contact: { name: '', email: '', phone: '' },
  notes: ''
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

export default function AllClientsPage() {
  const [clients, setClients] = useState([]);
  const [totalClients, setTotalClients] = useState(0);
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
  const [editingClient, setEditingClient] = useState(null); // null = create mode
  const [isViewMode, setIsViewMode] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [modalLoading, setModalLoading] = useState(false);
  const [modalMsg, setModalMsg] = useState({ type: "", text: "" });
  const [sameAsPhone, setSameAsPhone] = useState(false);

  // Dropdown states for Location
  const [countries, setCountries] = useState([]);
  const [states, setStates] = useState([]);
  const [cities, setCities] = useState([]);

  const [selectedCountry, setSelectedCountry] = useState(null);
  const [selectedState, setSelectedState] = useState(null);
  const [selectedCity, setSelectedCity] = useState(null);

  const [serviceInput, setServiceInput] = useState('');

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

  const fetchClients = async () => {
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
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000'}/api/clients?${params.toString()}`, {
        credentials: "include"
      });
      const contentType = res.headers.get("content-type");
      if (contentType && contentType.includes("application/json")) {
        const data = await res.json();
        if (res.ok && data.success) {
          setClients(data.clients || []);
          setTotalClients(data.total || 0);
        } else {
          setError(data.message || "Failed to fetch clients.");
        }
      } else {
        setError("Invalid response from server.");
      }
    } catch {
      setError("Unable to connect to backend server.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const loadPermissions = async () => {
      // 1. Apply cached permissions from localStorage immediately (avoids blank screen flash)
      try {
        const stored = localStorage.getItem("cs_rbac_permissions");
        if (stored) {
          const perms = JSON.parse(stored);
          if (perms.clients) setCrudPermissions(perms.clients);
        }
      } catch (e) {}

      // 2. Always fetch live permissions from backend (authoritative source)
      try {
        const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000'}/api/auth/permissions`, {
          credentials: 'include'
        });
        if (res.ok) {
          const data = await res.json();
          if (data.success && data.permissions?.clients) {
            setCrudPermissions(data.permissions.clients);
            // Update localStorage cache with fresh data
            const stored = localStorage.getItem("cs_rbac_permissions");
            const allPerms = stored ? JSON.parse(stored) : {};
            allPerms.clients = data.permissions.clients;
            localStorage.setItem("cs_rbac_permissions", JSON.stringify(allPerms));
          }
        }
      } catch (e) {}
    };

    loadPermissions();
    window.addEventListener("rbac-update", loadPermissions);
    
    // Load Countries
    const allCountries = Country.getAllCountries().map(c => ({ value: c.isoCode, label: c.name }));
    setCountries(allCountries);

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
      fetchClients();
    }
  }, [debouncedSearch, filterStatus, sortBy, sortOrder, limit, crudPermissions.read]);

  useEffect(() => {
    if (crudPermissions.read && page > 1) {
      fetchClients();
    }
  }, [page]);

  const openCreateModal = () => {
    if (!crudPermissions.create) return;
    setForm(emptyForm);
    setEditingClient(null);
    setIsViewMode(false);
    setSameAsPhone(false);
    setShowModal(true);
    setModalMsg({ type: "", text: "" });
    setSelectedCountry(null);
    setSelectedState(null);
    setSelectedCity(null);
    setStates([]);
    setCities([]);
  };

  const openEditModal = (client) => {
    if (!crudPermissions.update) return;
    populateForm(client);
    setEditingClient(client.id);
    setIsViewMode(false);
    setShowModal(true);
    setModalMsg({ type: "", text: "" });
  };

  const openViewModal = (client) => {
    populateForm(client);
    setEditingClient(client.id);
    setIsViewMode(true);
    setShowModal(true);
    setModalMsg({ type: "", text: "" });
  };

  const populateForm = (client) => {
    let services = [];
    try { services = typeof client.services_provided === 'string' ? JSON.parse(client.services_provided) : client.services_provided || []; } catch(e){}
    
    let parsedSocialLinks = client.social_media_links;
    if (typeof parsedSocialLinks === 'string') {
      try { parsedSocialLinks = JSON.parse(parsedSocialLinks); } catch { parsedSocialLinks = []; }
    }
    if (!Array.isArray(parsedSocialLinks)) {
      if (parsedSocialLinks && typeof parsedSocialLinks === 'object') {
        parsedSocialLinks = Object.entries(parsedSocialLinks)
          .filter(([_, url]) => url)
          .map(([platform, url]) => ({ platform: platform.charAt(0).toUpperCase() + platform.slice(1), url }));
      } else {
        parsedSocialLinks = [];
      }
    }
    
    let parsedSecondary = { name: '', email: '', phone: '' };
    try { parsedSecondary = typeof client.secondary_contact === 'string' ? JSON.parse(client.secondary_contact) : client.secondary_contact || parsedSecondary; } catch(e){}

    let dateObj = '';
    if (client.onboarding_date) {
        const d = new Date(client.onboarding_date);
        dateObj = d.toISOString().split('T')[0];
    }

    setForm({
      salutation: client.salutation || '',
      full_name: client.full_name || '',
      company_name: client.company_name || '',
      email: client.email || '',
      phone: client.phone || '',
      whatsapp: client.whatsapp || '',
      address_line1: client.address_line1 || '',
      address_line2: client.address_line2 || '',
      landmark: client.landmark || '',
      country: client.country || '',
      state: client.state || '',
      city: client.city || '',
      pincode: client.pincode || '',
      status: client.status || 'active',
      gstin: client.gstin || '',
      industry: client.industry || '',
      lead_source: client.lead_source || '',
      onboarding_date: dateObj,
      services_provided: services,
      social_media_links: parsedSocialLinks,
      secondary_contact: parsedSecondary,
      notes: client.notes || ''
    });

    if (client.phone && client.phone === client.whatsapp) {
      setSameAsPhone(true);
    } else {
      setSameAsPhone(false);
    }

    // Pre-fill dropdowns
    if (client.country) {
      const allCountries = Country.getAllCountries().map(c => ({ value: c.isoCode, label: c.name }));
      const matchedCountry = allCountries.find(c => c.label === client.country);
      if (matchedCountry) {
        setSelectedCountry(matchedCountry);
        const stateList = State.getStatesOfCountry(matchedCountry.value).map(s => ({ value: s.isoCode, label: s.name }));
        setStates(stateList);
        if (client.state) {
          const matchedState = stateList.find(s => s.label === client.state);
          if (matchedState) {
            setSelectedState(matchedState);
            const cityList = City.getCitiesOfState(matchedCountry.value, matchedState.value).map(c => ({ value: c.name, label: c.name }));
            setCities(cityList);
            if (client.city) {
              setSelectedCity({ value: client.city, label: client.city });
            } else { setSelectedCity(null); }
          } else { setSelectedState(null); setSelectedCity(null); }
        } else { setSelectedState(null); setSelectedCity(null); }
      } else { setSelectedCountry(null); setSelectedState(null); setSelectedCity(null); }
    } else { setSelectedCountry(null); setSelectedState(null); setSelectedCity(null); }
  };

  const closeModal = () => {
    setShowModal(false);
    setEditingClient(null);
    setForm(emptyForm);
    setModalMsg({ type: "", text: "" });
    setSelectedCountry(null);
    setSelectedState(null);
    setSelectedCity(null);
  };

  const handleReset = () => {
    if (editingClient) {
      const client = clients.find(c => c.id === editingClient);
      if (client) populateForm(client);
    } else {
      setForm(emptyForm);
      setSameAsPhone(false);
      setSelectedCountry(null);
      setSelectedState(null);
      setSelectedCity(null);
    }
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

  const addSocialLink = () => {
    setForm(prev => ({
      ...prev,
      social_media_links: [...prev.social_media_links, { platform: 'LinkedIn', url: '' }]
    }));
  };

  const updateSocialLink = (index, field, value) => {
    setForm(prev => {
      const newLinks = [...prev.social_media_links];
      newLinks[index] = { ...newLinks[index], [field]: value };
      return { ...prev, social_media_links: newLinks };
    });
  };

  const removeSocialLink = (index) => {
    setForm(prev => ({
      ...prev,
      social_media_links: prev.social_media_links.filter((_, i) => i !== index)
    }));
  };

  const handleSecondaryChange = (field, value) => {
    setForm(prev => ({
      ...prev,
      secondary_contact: { ...prev.secondary_contact, [field]: value }
    }));
  };

  const handleCountryChange = (selectedOption) => {
    setSelectedCountry(selectedOption);
    setForm({ ...form, country: selectedOption ? selectedOption.label : '' });
    if (selectedOption) {
      const stateList = State.getStatesOfCountry(selectedOption.value).map(s => ({ value: s.isoCode, label: s.name }));
      setStates(stateList);
    } else {
      setStates([]);
    }
    setCities([]);
    setSelectedState(null);
    setSelectedCity(null);
    setForm(prev => ({ ...prev, state: '', city: '' }));
  };

  const handleStateChange = (selectedOption) => {
    setSelectedState(selectedOption);
    setForm({ ...form, state: selectedOption ? selectedOption.label : '' });
    if (selectedOption && selectedCountry) {
      const cityList = City.getCitiesOfState(selectedCountry.value, selectedOption.value).map(c => ({ value: c.name, label: c.name }));
      setCities(cityList);
    } else {
      setCities([]);
    }
    setSelectedCity(null);
    setForm(prev => ({ ...prev, city: '' }));
  };

  const handleCityChange = (selectedOption) => {
    setSelectedCity(selectedOption);
    setForm({ ...form, city: selectedOption ? selectedOption.label : '' });
  };
  const toggleService = (service) => {
    setForm(prev => {
      const exists = prev.services_provided.includes(service);
      if (exists) {
        return { ...prev, services_provided: prev.services_provided.filter(s => s !== service) };
      } else {
        return { ...prev, services_provided: [...prev.services_provided, service] };
      }
    });
  };

  const validateForm = () => {
    if (!form.full_name.trim()) return 'Full name is required.';
    if (!form.phone.trim()) return 'Phone number is required.';
    if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) return 'Please enter a valid email address.';
    if (form.gstin && form.gstin.trim().length > 15) return 'GSTIN must be at most 15 characters.';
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
      const isCreate = !editingClient;
      const url = isCreate 
        ? `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000'}/api/clients`
        : `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000'}/api/clients/${editingClient}`;
      
      const method = isCreate ? "POST" : "PUT";

      const res = await fetch(url, {
        method,
        credentials: "include",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(form)
      });
      const data = await res.json();
      
      if (res.ok && data.success) {
        setModalMsg({ type: "success", text: isCreate ? "Client created successfully!" : "Client updated successfully!" });
        fetchClients();
        setTimeout(() => closeModal(), 1500);
      } else {
        setModalMsg({ type: "error", text: data.message || "Failed to save client." });
      }
    } catch {
      setModalMsg({ type: "error", text: "Unable to connect to backend server." });
    } finally {
      setModalLoading(false);
    }
  };

  const confirmDelete = (client) => {
    if (!crudPermissions.delete) return;
    setDeleteTarget(client);
    setDeleteError("");
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleteLoading(true);
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000'}/api/clients/${deleteTarget.id}`, {
        method: "DELETE",
        credentials: "include"
      });
      const data = await res.json();
      if (res.ok && data.success) {
        fetchClients();
        setDeleteTarget(null);
        setDeleteError("");
      } else {
        setDeleteError(data.message || "Failed to delete client.");
      }
    } catch {
      setDeleteError("Unable to connect to backend server.");
    } finally {
      setDeleteLoading(false);
    }
  };

  const statusBadgeClass = (status) => {
    const map = { active: "success", inactive: "warning", deleted: "danger" };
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

  const customSelectStyles = {
    control: (base) => ({
      ...base,
      backgroundColor: 'var(--bg-color)',
      borderColor: 'var(--border-color)',
      color: 'var(--text-color)',
      minHeight: '38px',
      fontSize: '13px'
    }),
    menu: (base) => ({
      ...base,
      backgroundColor: 'var(--surface-color)',
      zIndex: 9999
    }),
    option: (base, { isFocused, isSelected }) => ({
      ...base,
      fontSize: '13px',
      backgroundColor: isSelected ? 'var(--primary-color)' : isFocused ? 'rgba(79, 70, 229, 0.1)' : 'var(--surface-color)',
      color: isSelected ? '#fff' : 'var(--text-color)',
      cursor: 'pointer'
    }),
    singleValue: (base) => ({ ...base, color: 'var(--text-color)' }),
    input: (base) => ({ ...base, color: 'var(--text-color)' })
  };

  return (
    <AdminLayout title="All Clients">
      {/* Page Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "24px", gap: "16px", flexWrap: "wrap" }}>
        <div>
          <h2 style={{ margin: "0 0 6px 0", fontSize: "22px", fontWeight: "700" }}>All Clients</h2>
          <p style={{ margin: 0, color: "var(--text-muted)", fontSize: "14px" }}>
            Manage client profiles, contact details, and locations.
          </p>
        </div>
        {crudPermissions.create && (
          <button type="button" className="btn btn-primary" onClick={openCreateModal} style={{ padding: "12px 20px", display: "flex", alignItems: "center", gap: "8px" }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <line x1="12" y1="5" x2="12" y2="19" />
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
            Add New Client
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
          <input type="text" className="form-input" placeholder="Search clients by name, email, phone, company..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} style={{ paddingLeft: "40px", fontSize: "13px" }} />
        </div>
        <select className="form-input" value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} style={{ flex: "0 1 160px", fontSize: "13px" }}>
          <option value="All">All Statuses</option>
          {CLIENT_STATUSES.map(s => <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>)}
        </select>
        <span style={{ fontSize: "13px", color: "var(--text-muted)", whiteSpace: "nowrap" }}>
          {totalClients} {totalClients === 1 ? "client" : "clients"} found
        </span>
      </div>

      {error && <div style={{ padding: "12px 16px", backgroundColor: "var(--danger-light)", color: "var(--danger-color)", borderRadius: "8px", marginBottom: "16px", fontSize: "14px", fontWeight: "600" }}>{error}</div>}

      <div className="card" style={{ padding: 0, overflowX: "auto", overflowY: "hidden" }}>
        {loading ? (
          <div style={{ padding: "40px", textAlign: "center", color: "var(--text-muted)", fontSize: "14px" }}>
            <div style={{ width: "36px", height: "36px", border: "3px solid rgba(77,68,197,0.2)", borderTop: "3px solid var(--primary-color)", borderRadius: "50%", animation: "spin 0.8s linear infinite", margin: "0 auto 16px" }} />
            Loading clients from database...
          </div>
        ) : clients.length === 0 ? (
          <div style={{ padding: "40px", textAlign: "center", color: "var(--text-muted)", fontSize: "14px" }}>
            <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" style={{ marginBottom: "12px", color: "var(--border-color)" }}>
              <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
              <circle cx="9" cy="7" r="4" />
              <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
              <path d="M16 3.13a4 4 0 0 1 0 7.75" />
            </svg>
            <p style={{ margin: 0 }}>No clients match your current filters.</p>
          </div>
        ) : (
          <div className="table-responsive">
            <table className="custom-table" style={{ tableLayout: "fixed", width: "100%", minWidth: "1750px" }}>
              <thead>
                <tr>
                  <th className="sticky-col-left" style={{ width: "220px", cursor: "pointer", userSelect: "none" }} onClick={() => handleSort('full_name')}>Client {renderSortIndicator('full_name')}</th>
                  <th style={{ width: "220px", cursor: "pointer", userSelect: "none" }} onClick={() => handleSort('email')}>Email {renderSortIndicator('email')}</th>
                  <th style={{ width: "150px", cursor: "pointer", userSelect: "none" }} onClick={() => handleSort('phone')}>Phone {renderSortIndicator('phone')}</th>
                  <th style={{ width: "150px" }}>WhatsApp</th>
                  <th style={{ width: "200px" }}>Company / Industry</th>
                  <th style={{ width: "250px" }}>Location</th>
                  <th style={{ width: "150px", cursor: "pointer", userSelect: "none" }} onClick={() => handleSort('onboarding_date')}>Onboarded {renderSortIndicator('onboarding_date')}</th>
                  <th style={{ width: "120px", cursor: "pointer", userSelect: "none" }} onClick={() => handleSort('status')}>Status {renderSortIndicator('status')}</th>
                  {(crudPermissions.read || crudPermissions.update || crudPermissions.delete) && <th className="sticky-col-right" style={{ width: "100px", textAlign: "right" }}>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {clients.map((client) => {
                  return (
                  <tr key={client.id}>
                    <td className="sticky-col-left">
                      <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                        <div style={{ width: "38px", height: "38px", borderRadius: "50%", flexShrink: 0, overflow: "hidden", backgroundColor: "var(--primary-light)", color: "var(--primary-color)", fontSize: "16px", fontWeight: "700", display: "flex", alignItems: "center", justifyContent: "center", border: "2px solid var(--border-color)" }}>
                          <span>{(client.full_name || "C")[0].toUpperCase()}</span>
                        </div>
                        <div>
                          <strong style={{ fontSize: "14px", display: "block", color: "var(--text-color)" }}>
                            {client.salutation} {client.full_name}
                          </strong>
                        </div>
                      </div>
                    </td>
                    <td>
                      {client.email ? (
                        <a href={`mailto:${client.email}`} style={{ fontSize: "13px", color: "var(--text-color)", display: "flex", alignItems: "center", gap: "6px", textDecoration: "none", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={client.email}>
                          <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{client.email}</span>
                        </a>
                      ) : <span style={{ color: "var(--text-muted)", fontSize: "13px" }}>—</span>}
                    </td>
                    <td>
                      {client.phone ? (
                        <a href={`tel:${client.phone}`} style={{ fontSize: "13px", color: "var(--text-color)", display: "flex", alignItems: "center", gap: "6px", textDecoration: "none", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={client.phone}>
                          <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{client.phone}</span>
                        </a>
                      ) : <span style={{ color: "var(--text-muted)", fontSize: "13px" }}>—</span>}
                    </td>
                    <td>
                      {client.whatsapp ? (
                        <a href={`https://wa.me/${client.whatsapp.replace(/\D/g, '')}`} target="_blank" rel="noopener noreferrer" style={{ fontSize: "13px", color: "var(--text-color)", display: "flex", alignItems: "center", gap: "6px", textDecoration: "none", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={client.whatsapp}>
                          <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{client.whatsapp}</span>
                        </a>
                      ) : <span style={{ color: "var(--text-muted)", fontSize: "13px" }}>—</span>}
                    </td>
                    <td>
                      <div style={{ fontSize: "13px", color: "var(--text-color)" }}>{client.company_name || <span style={{ color: "var(--text-muted)" }}>—</span>}</div>
                      <div style={{ fontSize: "12px", color: "var(--text-muted)" }}>{client.industry || '—'}</div>
                    </td>
                    <td>
                      <div style={{ fontSize: "13px", color: "var(--text-color)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                        {[client.city, client.state, client.country].filter(Boolean).join(', ') || <span style={{ color: "var(--text-muted)" }}>—</span>}
                      </div>
                    </td>
                    <td style={{ fontSize: "13px", color: "var(--text-muted)" }}>
                      {formatDate(client.onboarding_date)}
                    </td>
                    <td>
                      <span className={`badge ${statusBadgeClass(client.status)}`} style={{ fontSize: "11px", padding: "4px 8px", borderRadius: "6px" }}>
                        {client.status.charAt(0).toUpperCase() + client.status.slice(1)}
                      </span>
                    </td>
                    {(crudPermissions.read || crudPermissions.update || crudPermissions.delete) && (
                      <td className="sticky-col-right" style={{ textAlign: "right" }}>
                        <div style={{ display: "flex", gap: "6px", justifyContent: "flex-end" }}>
                          {crudPermissions.read && (
                            <button type="button" className="btn btn-secondary" onClick={() => openViewModal(client)} style={{ padding: "6px", width: "28px", height: "28px", display: "flex", alignItems: "center", justifyContent: "center" }} title="View Client">
                              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                            </button>
                          )}
                          {crudPermissions.update && (
                            <button type="button" className="btn btn-secondary" onClick={() => openEditModal(client)} style={{ padding: "6px", width: "28px", height: "28px", display: "flex", alignItems: "center", justifyContent: "center" }} title="Edit Client">
                              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" /><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" /></svg>
                            </button>
                          )}
                          {crudPermissions.delete && (
                            <button type="button" onClick={() => confirmDelete(client)} style={{ padding: "6px", width: "28px", height: "28px", display: "flex", alignItems: "center", justifyContent: "center", backgroundColor: "var(--danger-light)", color: "var(--danger-color)", border: "1px solid var(--border-color)", borderRadius: "6px", cursor: "pointer", transition: "var(--transition)" }} title="Delete Client">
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
        {clients.length > 0 && (
          <div style={{ padding: "12px 20px", display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: "1px solid var(--border-color)", backgroundColor: "#fdfdfd" }}>
            <div style={{ fontSize: "13px", color: "var(--text-muted)" }}>Showing <strong>{totalClients > 0 ? (page - 1) * limit + 1 : 0}</strong> to <strong>{Math.min(page * limit, totalClients)}</strong> of <strong>{totalClients}</strong> clients</div>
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
                <button type="button" disabled={page * limit >= totalClients} onClick={() => setPage(p => p + 1)} style={{ padding: "6px 12px", backgroundColor: page * limit >= totalClients ? "var(--border-color)" : "#fff", color: page * limit >= totalClients ? "var(--text-muted)" : "var(--text-color)", border: "1px solid var(--border-color)", borderRadius: "6px", cursor: page * limit >= totalClients ? "not-allowed" : "pointer", fontSize: "13px", fontWeight: "500" }}>Next</button>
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
                <h3 style={{ margin: "0 0 4px 0", fontSize: "17px", fontWeight: "700" }}>{isViewMode ? "View Client" : (editingClient ? "Edit Client Details" : "Create New Client")}</h3>
                <p style={{ margin: "0", fontSize: "13px", color: "var(--text-muted)" }}>{isViewMode ? "Viewing client profile." : (editingClient ? "Updating client data will reflect immediately." : "Fill in the client details below.")}</p>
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
                
                <h4 style={{ margin: "0", fontSize: "14px", fontWeight: "600", color: "var(--primary-color)", borderBottom: "1px solid var(--border-color)", paddingBottom: "8px" }}>Basic Info</h4>
                <div style={{ display: "flex", gap: "16px" }}>
                  <div style={{ width: "120px", display: "flex", flexDirection: "column", gap: "6px" }}>
                    <label style={{ fontSize: "13px", fontWeight: "600", color: "var(--text-color)" }}>Salutation</label>
                    <select className="form-input" value={form.salutation} onChange={(e) => handleFormChange('salutation', e.target.value)} disabled={isViewMode}>
                      <option value="">Select...</option>
                      <option value="Mr.">Mr.</option>
                      <option value="Ms.">Ms.</option>
                      <option value="Mrs.">Mrs.</option>
                      <option value="Dr.">Dr.</option>
                    </select>
                  </div>
                  <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: "6px" }}>
                    <label style={{ fontSize: "13px", fontWeight: "600", color: "var(--text-color)" }}>Full Name <span style={{ color: "var(--danger-color)" }}>*</span></label>
                    <input type="text" className="form-input" value={form.full_name} onChange={(e) => handleFormChange('full_name', e.target.value)} placeholder="e.g. John Doe" required readOnly={isViewMode} />
                  </div>
                  <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: "6px" }}>
                    <label style={{ fontSize: "13px", fontWeight: "600", color: "var(--text-color)" }}>Company Name</label>
                    <input type="text" className="form-input" value={form.company_name} onChange={(e) => handleFormChange('company_name', e.target.value)} placeholder="e.g. Acme Corp" readOnly={isViewMode} />
                  </div>
                </div>

                <div style={{ display: "flex", gap: "16px" }}>
                  <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: "6px" }}>
                    <label style={{ fontSize: "13px", fontWeight: "600", color: "var(--text-color)" }}>Email Address</label>
                    <input type="email" className="form-input" value={form.email} onChange={(e) => handleFormChange('email', e.target.value)} placeholder="e.g. john@example.com" readOnly={isViewMode} />
                  </div>
                  <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: "6px" }}>
                    <label style={{ fontSize: "13px", fontWeight: "600", color: "var(--text-color)" }}>Phone Number <span style={{ color: "var(--danger-color)" }}>*</span></label>
                    <input type="text" className="form-input" value={form.phone} onChange={(e) => handleFormChange('phone', e.target.value)} placeholder="e.g. +1 234 567 890" required readOnly={isViewMode} />
                  </div>
                  <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: "6px" }}>
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                      <label style={{ fontSize: "13px", fontWeight: "600", color: "var(--text-color)" }}>WhatsApp</label>
                      <label style={{ fontSize: "12px", display: "flex", alignItems: "center", gap: "4px", cursor: isViewMode ? "default" : "pointer" }}>
                        <input type="checkbox" checked={sameAsPhone} onChange={(e) => handleSameAsPhoneToggle(e.target.checked)} disabled={isViewMode} /> Same as Phone
                      </label>
                    </div>
                    <input type="text" className="form-input" value={form.whatsapp} onChange={(e) => handleFormChange('whatsapp', e.target.value)} placeholder="e.g. +1 234 567 890" readOnly={sameAsPhone || isViewMode} style={{ backgroundColor: (sameAsPhone || isViewMode) ? 'var(--bg-color)' : '#fff' }} />
                  </div>
                </div>

                <h4 style={{ margin: "8px 0 0", fontSize: "14px", fontWeight: "600", color: "var(--primary-color)", borderBottom: "1px solid var(--border-color)", paddingBottom: "8px" }}>Location & Address</h4>
                <div style={{ display: "flex", gap: "16px" }}>
                  <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: "6px" }}>
                    <label style={{ fontSize: "13px", fontWeight: "600", color: "var(--text-color)" }}>Country</label>
                    <Select options={countries} value={selectedCountry} onChange={handleCountryChange} styles={customSelectStyles} placeholder="Select Country..." isDisabled={isViewMode} isClearable />
                  </div>
                  <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: "6px" }}>
                    <label style={{ fontSize: "13px", fontWeight: "600", color: "var(--text-color)" }}>State / Province</label>
                    <Select options={states} value={selectedState} onChange={handleStateChange} styles={customSelectStyles} placeholder="Select State..." isDisabled={!selectedCountry || isViewMode} isClearable />
                  </div>
                  <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: "6px" }}>
                    <label style={{ fontSize: "13px", fontWeight: "600", color: "var(--text-color)" }}>City</label>
                    <CreatableSelect options={cities} value={selectedCity} onChange={handleCityChange} styles={customSelectStyles} placeholder="Search or Type City..." isDisabled={(!selectedState && !selectedCountry) || isViewMode} isClearable formatCreateLabel={(inputValue) => `Add "${inputValue}"`} />
                  </div>
                </div>
                
                <div style={{ display: "flex", gap: "16px" }}>
                  <div style={{ flex: 2, display: "flex", flexDirection: "column", gap: "6px" }}>
                    <label style={{ fontSize: "13px", fontWeight: "600", color: "var(--text-color)" }}>Address Line 1</label>
                    <input type="text" className="form-input" value={form.address_line1} onChange={(e) => handleFormChange('address_line1', e.target.value)} placeholder="123 Main St" readOnly={isViewMode} />
                  </div>
                  <div style={{ flex: 2, display: "flex", flexDirection: "column", gap: "6px" }}>
                    <label style={{ fontSize: "13px", fontWeight: "600", color: "var(--text-color)" }}>Address Line 2</label>
                    <input type="text" className="form-input" value={form.address_line2} onChange={(e) => handleFormChange('address_line2', e.target.value)} placeholder="Suite, Building (Optional)" readOnly={isViewMode} />
                  </div>
                  <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: "6px" }}>
                    <label style={{ fontSize: "13px", fontWeight: "600", color: "var(--text-color)" }}>Zip / Pincode</label>
                    <input type="text" className="form-input" value={form.pincode} onChange={(e) => handleFormChange('pincode', e.target.value)} placeholder="e.g. 10001" readOnly={isViewMode} />
                  </div>
                </div>

                <h4 style={{ margin: "8px 0 0", fontSize: "14px", fontWeight: "600", color: "var(--primary-color)", borderBottom: "1px solid var(--border-color)", paddingBottom: "8px" }}>Business Details</h4>
                <div style={{ display: "flex", gap: "16px" }}>
                  <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: "6px" }}>
                    <label style={{ fontSize: "13px", fontWeight: "600", color: "var(--text-color)" }}>Industry / Niche</label>
                    <input type="text" className="form-input" value={form.industry} onChange={(e) => handleFormChange('industry', e.target.value)} placeholder="e.g. Technology" readOnly={isViewMode} />
                  </div>
                  <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: "6px" }}>
                    <label style={{ fontSize: "13px", fontWeight: "600", color: "var(--text-color)" }}>Tax ID / GSTIN</label>
                    <input type="text" className="form-input" value={form.gstin} onChange={(e) => handleFormChange('gstin', e.target.value)} placeholder="e.g. 11AAAAA1111A1ZA" readOnly={isViewMode} />
                  </div>
                  <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: "6px" }}>
                    <label style={{ fontSize: "13px", fontWeight: "600", color: "var(--text-color)" }}>Lead Source</label>
                    <input type="text" className="form-input" value={form.lead_source} onChange={(e) => handleFormChange('lead_source', e.target.value)} placeholder="e.g. LinkedIn, Referral" readOnly={isViewMode} />
                  </div>
                </div>
                <div style={{ display: "flex", gap: "16px" }}>
                  <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: "6px" }}>
                    <label style={{ fontSize: "13px", fontWeight: "600", color: "var(--text-color)" }}>Onboarding Date</label>
                    <input type="date" className="form-input" value={form.onboarding_date} onChange={(e) => handleFormChange('onboarding_date', e.target.value)} readOnly={isViewMode} />
                  </div>
                  <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: "6px" }}>
                    <label style={{ fontSize: "13px", fontWeight: "600", color: "var(--text-color)" }}>Client Status</label>
                    <select className="form-input" value={form.status} onChange={(e) => handleFormChange('status', e.target.value)} disabled={isViewMode}>
                      {CLIENT_STATUSES.map(s => <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>)}
                    </select>
                  </div>
                </div>

                <h4 style={{ margin: "8px 0 0", fontSize: "14px", fontWeight: "600", color: "var(--primary-color)", borderBottom: "1px solid var(--border-color)", paddingBottom: "8px" }}>Social Media Links</h4>
                <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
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

                <div style={{ display: "flex", flexDirection: "column", gap: "10px", padding: "16px", border: "1px solid var(--border-color)", borderRadius: "8px", backgroundColor: "var(--bg-color)" }}>
                  <label style={{ fontSize: "13px", fontWeight: "600", color: "var(--text-color)" }}>Services Provided</label>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
                    {SERVICES_LIST.map(service => (
                      <label key={service} style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "13px", cursor: isViewMode ? "default" : "pointer", opacity: isViewMode ? 0.7 : 1 }}>
                        <input type="checkbox" checked={form.services_provided.includes(service)} onChange={() => toggleService(service)} disabled={isViewMode} />
                        {service}
                      </label>
                    ))}
                  </div>
                </div>

                <h4 style={{ margin: "8px 0 0", fontSize: "14px", fontWeight: "600", color: "var(--primary-color)", borderBottom: "1px solid var(--border-color)", paddingBottom: "8px" }}>Notes & Additional Info</h4>
                <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                  <textarea className="form-input" rows={4} value={form.notes} onChange={(e) => handleFormChange('notes', e.target.value)} placeholder="Important discussions, meeting notes, etc..." readOnly={isViewMode} style={{ resize: "vertical" }} />
                </div>

              </div>
              <div style={{ padding: "16px 28px", borderTop: "1px solid var(--border-color)", display: "flex", justifyContent: "flex-end", gap: "12px", backgroundColor: "#fdfdfd" }}>
                {!isViewMode && (
                  <button type="button" className="btn btn-secondary" onClick={handleReset} disabled={modalLoading}>Reset</button>
                )}
                <button type="button" className="btn btn-secondary" onClick={closeModal} disabled={modalLoading}>{isViewMode ? "Close" : "Cancel"}</button>
                {!isViewMode && (
                  <button type="submit" className="btn btn-primary" disabled={modalLoading} style={{ minWidth: "120px" }}>
                    {modalLoading ? "Saving..." : "Save Client Details"}
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div style={{ position: "fixed", top: 0, left: 0, width: "100vw", height: "100vh", backgroundColor: "rgba(8, 17, 32, 0.8)", backdropFilter: "blur(4px)", zIndex: 1100, display: "flex", alignItems: "center", justifyContent: "center", animation: "fadeIn 0.2s ease-out" }}>
          <div className="card" style={{ width: "400px", padding: "24px", borderRadius: "16px", textAlign: "center", boxShadow: "0 20px 60px rgba(0,0,0,0.5)" }}>
            <div style={{ width: "48px", height: "48px", borderRadius: "50%", backgroundColor: "var(--danger-light)", color: "var(--danger-color)", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 16px" }}>
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" /><line x1="12" y1="9" x2="12" y2="13" /><line x1="12" y1="17" x2="12.01" y2="17" /></svg>
            </div>
            <h3 style={{ margin: "0 0 8px 0", fontSize: "18px", fontWeight: "700" }}>Delete this client?</h3>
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
    </AdminLayout>
  );
}
