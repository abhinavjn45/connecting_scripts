"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

const STATUSES = ["Published", "Draft", "Scheduled"];

export default function BlogsManagementPage() {
  const router = useRouter();
  const [blogs, setBlogs] = useState([]);
  const [totalBlogs, setTotalBlogs] = useState(0);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState("All");
  const [sortBy, setSortBy] = useState("created_at");
  const [sortOrder, setSortOrder] = useState("DESC");

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  // Local CRUD Permission status for the Blogs Module
  const [crudPermissions, setCrudPermissions] = useState({
    read: true,
    create: true,
    update: true,
    delete: true
  });

  const checkPermissions = useCallback(async () => {
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000'}/api/profile`, {
        credentials: "include",
      });
      const data = await res.json();
      if (res.ok && data.success && data.user) {
        if (data.user.role === 'Super Admin') {
          setCrudPermissions({ read: true, create: true, update: true, delete: true });
        } else {
          // Fetch module permissions
          const permRes = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000'}/api/users/${data.user.id}`, {
            credentials: "include",
          });
          const permData = await permRes.json();
          if (permData.success && permData.user.permissions) {
            const blogPerms = permData.user.permissions['blogs'];
            if (blogPerms) {
              setCrudPermissions({
                read: !!blogPerms.can_read,
                create: !!blogPerms.can_create,
                update: !!blogPerms.can_update,
                delete: !!blogPerms.can_delete,
              });
            } else {
              setCrudPermissions({ read: false, create: false, update: false, delete: false });
            }
          }
        }
      }
    } catch (err) {
      console.error("Failed to check permissions:", err);
    }
  }, []);

  const triggerActionCheck = (actionType) => {
    if (!crudPermissions[actionType]) {
      setError(`Access Denied: You do not have permission to ${actionType.toUpperCase()} entries in the Blogs module.`);
      return false;
    }
    return true;
  };

  const fetchBlogs = useCallback(async () => {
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
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000'}/api/blogs?${params.toString()}`, {
        credentials: "include",
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setBlogs(data.blogs);
        setTotalBlogs(data.total);
      } else {
        setError(data.message || "Failed to load blogs.");
      }
    } catch (err) {
      setError("Server connection failed.");
    } finally {
      setLoading(false);
    }
  }, [page, limit, debouncedSearch, filterStatus, sortBy, sortOrder]);

  // Debounce search
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(searchQuery);
    }, 500);
    return () => clearTimeout(handler);
  }, [searchQuery]);

  // Reset page when filters change
  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, filterStatus, limit, sortBy, sortOrder]);

  // Initial load
  useEffect(() => {
    checkPermissions().then(() => fetchBlogs());
  }, [checkPermissions, fetchBlogs]);

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    setDeleteLoading(true);
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000'}/api/blogs/${deleteTarget.id}`, {
        method: "DELETE",
        credentials: "include",
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setDeleteTarget(null);
        setDeleteError("");
        fetchBlogs();
      } else {
        setDeleteError(data.message || "Failed to delete blog.");
      }
    } catch (err) {
      setDeleteError("Server error during deletion.");
    } finally {
      setDeleteLoading(false);
    }
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return "—";
    return new Date(dateStr).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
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

  const statusBadgeClass = (status) => {
    if (status === 'published') return 'success';
    if (status === 'scheduled') return 'info';
    return 'warning';
  };

  return (
    <div className="module-container">
      {/* Page Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "24px", gap: "16px", flexWrap: "wrap" }}>
        <div>
          <h2 style={{ margin: "0 0 6px 0", fontSize: "22px", fontWeight: "700" }}>Blogs Management</h2>
          <p style={{ margin: 0, color: "var(--text-muted)", fontSize: "14px" }}>Write, edit, and manage your blog posts.</p>
        </div>
        {crudPermissions.create && (
          <button
            onClick={() => {
              if (triggerActionCheck('create')) router.push('/blogs/create');
            }}
            className="btn btn-primary"
            style={{ padding: "12px 20px", display: "flex", alignItems: "center", gap: "8px" }}
          >
            <svg width="16" height="16" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M12 4v16m8-8H4"></path></svg>
            Create New Post
          </button>
        )}
      </div>

      {/* Filter Bar */}
      <div
        className="card"
        style={{
          padding: "16px 20px",
          marginBottom: "20px",
          display: "flex",
          gap: "12px",
          flexWrap: "wrap",
          alignItems: "center",
        }}
      >
        <div style={{ position: "relative", flex: "1 1 260px" }}>
          <svg
            style={{ position: "absolute", left: "12px", top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)" }}
            width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"
          >
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <input
            type="text"
            className="form-input"
            placeholder="Search blogs by title, slug, or author..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{ paddingLeft: "40px", fontSize: "13px" }}
          />
        </div>

        <select
          className="form-input"
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          style={{ flex: "0 1 160px", fontSize: "13px" }}
        >
          <option value="All">All Statuses</option>
          {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>

        <span style={{ fontSize: "13px", color: "var(--text-muted)", whiteSpace: "nowrap" }}>
          {totalBlogs} {totalBlogs === 1 ? "post" : "posts"} found
        </span>
      </div>

      {error && (
        <div style={{ padding: "12px 16px", backgroundColor: "var(--danger-light)", color: "var(--danger-color)", borderRadius: "8px", marginBottom: "16px", fontSize: "14px", fontWeight: "600" }}>
          {error}
        </div>
      )}

      {/* Blogs Table */}
      <div className="card" style={{ padding: 0, overflowX: "auto", overflowY: "hidden" }}>
        {loading ? (
          <div style={{ padding: "40px", textAlign: "center", color: "var(--text-muted)", fontSize: "14px" }}>
            <div style={{ width: "36px", height: "36px", border: "3px solid rgba(77,68,197,0.2)", borderTop: "3px solid var(--primary-color)", borderRadius: "50%", animation: "spin 0.8s linear infinite", margin: "0 auto 16px" }}></div>
            Loading blogs from database...
          </div>
        ) : blogs.length === 0 ? (
          <div style={{ padding: "40px", textAlign: "center", color: "var(--text-muted)", fontSize: "14px" }}>
            <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" style={{ marginBottom: "12px", color: "var(--border-color)" }}>
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="17 8 12 3 7 8" />
              <line x1="12" y1="3" x2="12" y2="15" />
            </svg>
            <p style={{ margin: 0 }}>No blog posts match your current filters. Create your first post!</p>
          </div>
        ) : (
          <div className="table-responsive">
            <table className="custom-table" style={{ minWidth: "1000px" }}>
              <thead>
                <tr>
                  <th className="sticky-col-left" style={{ minWidth: "250px", cursor: "pointer", userSelect: "none" }} onClick={() => handleSort('title')}>Title {renderSortIndicator('title')}</th>
                  <th style={{ cursor: "pointer", userSelect: "none" }} onClick={() => handleSort('author_name')}>Author {renderSortIndicator('author_name')}</th>
                  <th>Categories</th>
                  <th style={{ cursor: "pointer", userSelect: "none" }} onClick={() => handleSort('status')}>Status {renderSortIndicator('status')}</th>
                  <th style={{ cursor: "pointer", userSelect: "none" }} onClick={() => handleSort('published_at')}>Date {renderSortIndicator('published_at')}</th>
                  {(crudPermissions.read || crudPermissions.update || crudPermissions.delete) && <th className="sticky-col-right" style={{ textAlign: "right" }}>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {blogs.map((blog) => (
                  <tr key={blog.id}>
                    <td className="sticky-col-left">
                      <strong style={{ fontSize: "14px", display: "block", color: "var(--text-color)", marginBottom: "4px" }}>{blog.title}</strong>
                      <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>{blog.slug}</span>
                    </td>
                    <td>
                      <span style={{ fontSize: "13px" }}>{blog.author_name}</span>
                    </td>
                    <td>
                      <span style={{ fontSize: "13px" }}>
                        {blog.categories?.length > 0 ? blog.categories.map(c => c.name).join(", ") : "—"}
                      </span>
                    </td>
                    <td>
                      <span className={`badge badge-${statusBadgeClass(blog.status)}`} style={{ fontSize: "11px", padding: "4px 8px", borderRadius: "6px" }}>
                        {blog.status.charAt(0).toUpperCase() + blog.status.slice(1)}
                      </span>
                    </td>
                    <td>
                      <span style={{ fontSize: "13px", color: "var(--text-muted)" }}>
                        {blog.status === 'published' && blog.published_at ? formatDate(blog.published_at) : formatDate(blog.created_at)}
                      </span>
                    </td>
                    {(crudPermissions.read || crudPermissions.update || crudPermissions.delete) && (
                      <td className="sticky-col-right" style={{ textAlign: "right" }}>
                        <div style={{ display: "flex", justifyContent: "flex-end", gap: "6px" }}>
                          {crudPermissions.read && (
                            <a
                              href={`/blog/${blog.slug}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="btn btn-secondary"
                              style={{ padding: "6px", width: "28px", height: "28px", display: "flex", alignItems: "center", justifyContent: "center" }}
                              title="View Blog (Public)"
                            >
                              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                            </a>
                          )}
                          {crudPermissions.update && (
                            <button
                              onClick={() => {
                                if (triggerActionCheck('update')) router.push(`/blogs/edit/${blog.id}`);
                              }}
                              className="btn btn-secondary"
                              style={{ padding: "6px", width: "28px", height: "28px", display: "flex", alignItems: "center", justifyContent: "center" }}
                              title="Edit Blog"
                            >
                              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" /><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" /></svg>
                            </button>
                          )}
                          {crudPermissions.delete && (
                            <button
                              onClick={() => {
                                if (triggerActionCheck('delete')) setDeleteTarget(blog);
                              }}
                              className="btn btn-danger"
                              style={{ padding: "6px", width: "28px", height: "28px", display: "flex", alignItems: "center", justifyContent: "center", backgroundColor: "var(--danger-light)", color: "var(--danger-color)", border: "1px solid var(--border-color)", borderRadius: "6px", cursor: "pointer", transition: "var(--transition)" }}
                              title="Delete Blog"
                            >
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

        {/* Pagination Controls */}
        {blogs.length > 0 && (
          <div style={{ padding: "12px 20px", display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: "1px solid var(--border-color)", backgroundColor: "#fdfdfd" }}>
            <div style={{ fontSize: "13px", color: "var(--text-muted)" }}>
              Showing <strong>{totalBlogs > 0 ? (page - 1) * limit + 1 : 0}</strong> to <strong>{Math.min(page * limit, totalBlogs)}</strong> of <strong>{totalBlogs}</strong> posts
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "13px", color: "var(--text-muted)" }}>
                Rows per page:
                <select 
                  value={limit} 
                  onChange={(e) => { setLimit(Number(e.target.value)); setPage(1); }}
                  style={{ padding: "4px 8px", borderRadius: "6px", border: "1px solid var(--border-color)", outline: "none", cursor: "pointer", backgroundColor: "#fff" }}
                >
                  <option value={10}>10</option>
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                </select>
              </div>
              <div style={{ display: "flex", gap: "4px" }}>
                <button 
                  type="button" 
                  disabled={page === 1}
                  onClick={() => setPage(p => p - 1)}
                  style={{ 
                    padding: "6px 12px", 
                    backgroundColor: page === 1 ? "var(--border-color)" : "#fff",
                    color: page === 1 ? "var(--text-muted)" : "var(--text-color)",
                    border: "1px solid var(--border-color)",
                    borderRadius: "6px",
                    cursor: page === 1 ? "not-allowed" : "pointer",
                    fontSize: "13px",
                    fontWeight: "500",
                    transition: "var(--transition)"
                  }}
                >
                  Previous
                </button>
                <button 
                  type="button" 
                  disabled={page * limit >= totalBlogs}
                  onClick={() => setPage(p => p + 1)}
                  style={{ 
                    padding: "6px 12px", 
                    backgroundColor: page * limit >= totalBlogs ? "var(--border-color)" : "#fff",
                    color: page * limit >= totalBlogs ? "var(--text-muted)" : "var(--text-color)",
                    border: "1px solid var(--border-color)",
                    borderRadius: "6px",
                    cursor: page * limit >= totalBlogs ? "not-allowed" : "pointer",
                    fontSize: "13px",
                    fontWeight: "500",
                    transition: "var(--transition)"
                  }}
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="modal-overlay" style={{
            position: "fixed", top: 0, left: 0, width: "100vw", height: "100vh",
            backgroundColor: "rgba(8, 17, 32, 0.8)", backdropFilter: "blur(4px)",
            zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center",
            animation: "fadeIn 0.2s ease-out"
          }}>
          <div className="modal-content card" style={{ maxWidth: "450px", width: "100%", padding: 0, borderRadius: "16px", overflow: "hidden" }}>
            <div className="modal-header" style={{ padding: "24px 28px 16px", borderBottom: "1px solid var(--border-color)", display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
              <h3 style={{ margin: "0", fontSize: "17px", fontWeight: "700" }}>Delete Blog Post</h3>
              <button className="close-btn" onClick={() => setDeleteTarget(null)} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--text-muted)" }}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
              </button>
            </div>
            <div className="modal-body" style={{ padding: "24px 28px" }}>
              <p style={{ margin: 0, fontSize: "14px", color: "var(--text-muted)", marginBottom: "20px" }}>
                Are you sure you want to delete the post <strong style={{ color: "var(--text-color)" }}>{deleteTarget.title}</strong>? This action cannot be undone.
              </p>
              {deleteError && (
                <div style={{ padding: "12px", backgroundColor: "var(--danger-light)", color: "var(--danger-color)", borderRadius: "8px", fontSize: "13px", fontWeight: "600", textAlign: "left" }}>
                  {deleteError}
                </div>
              )}
            </div>
            <div className="modal-footer" style={{ padding: "16px 28px 24px", display: "flex", justifyContent: "flex-end", gap: "12px", backgroundColor: "#fdfdfd", borderTop: "1px solid var(--border-color)" }}>
              <button className="btn" onClick={() => { setDeleteTarget(null); setDeleteError(""); }} style={{ backgroundColor: "#fff", color: "var(--text-color)", border: "1px solid var(--border-color)", padding: "10px 16px", borderRadius: "8px", fontWeight: "600", cursor: "pointer" }}>Cancel</button>
              <button className="btn btn-danger" onClick={handleDeleteConfirm} disabled={deleteLoading} style={{ padding: "10px 16px", borderRadius: "8px", fontWeight: "600", cursor: "pointer" }}>
                {deleteLoading ? "Deleting..." : "Yes, Delete Post"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
