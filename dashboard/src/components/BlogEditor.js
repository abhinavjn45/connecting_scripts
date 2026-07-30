"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import dynamic from 'next/dynamic';
import 'react-quill-new/dist/quill.snow.css';

// Dynamically import ReactQuill to avoid SSR issues
const ReactQuill = dynamic(() => import('react-quill-new'), { ssr: false });

const quillModules = {
  toolbar: [
    [{ 'header': [1, 2, 3, 4, 5, 6, false] }],
    ['bold', 'italic', 'underline', 'strike'],
    [{ 'color': [] }, { 'background': [] }],
    [{ 'align': [] }],
    [{ 'list': 'ordered'}, { 'list': 'bullet' }],
    ['blockquote', 'code-block'],
    ['link', 'image', 'video'],
    ['clean']
  ]
};

const quillFormats = [
  'header',
  'bold', 'italic', 'underline', 'strike',
  'color', 'background',
  'align',
  'list',
  'blockquote', 'code-block',
  'link', 'image', 'video'
];

export default function BlogEditor({ blogId = null }) {
  const router = useRouter();
  const isEdit = !!blogId;

  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [categories, setCategories] = useState([]);
  const [tags, setTags] = useState([]);

  // Form State
  const [form, setForm] = useState({
    title: "",
    slug: "",
    content: "",
    excerpt: "",
    featured_image: "",
    status: "draft",
    visibility: "public",
    password: "",
    published_at: "",
    categories: [],
    tags: [],
    seo: {
      focus_keyphrase: "",
      seo_title: "",
      meta_description: "",
      meta_keywords: "",
      meta_robots: "index, follow",
      og_title: "",
      og_description: "",
      og_image: "",
      twitter_title: "",
      twitter_description: "",
      twitter_image: ""
    }
  });

  // Editor toggle (Visual vs Code)
  const [editorMode, setEditorMode] = useState("visual"); // 'visual' | 'code'
  
  // SEO Preview toggle
  const [seoPreviewMode, setSeoPreviewMode] = useState("desktop"); // 'desktop' | 'mobile'
  
  // Publish date edit toggle
  const [isEditingPublishDate, setIsEditingPublishDate] = useState(false);
  
  // Inline category creation
  const [isAddingCategory, setIsAddingCategory] = useState(false);
  const [newCategory, setNewCategory] = useState({ name: "", parent_id: "" });
  const [savingCategory, setSavingCategory] = useState(false);
  const [categoryError, setCategoryError] = useState("");

  const handleAddCategory = async () => {
    if (!newCategory.name.trim()) return;
    setSavingCategory(true);
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000'}/api/blog-taxonomies/categories`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newCategory.name, parent_id: newCategory.parent_id || null }),
        credentials: "include"
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setCategories(prev => [...prev, data.category].sort((a, b) => a.name.localeCompare(b.name)));
        setNewCategory({ name: "", parent_id: "" });
        setIsAddingCategory(false);
        setCategoryError("");
      } else {
        setCategoryError(data.message || "Failed to add category");
      }
    } catch (err) {
      setCategoryError("Error adding category");
    } finally {
      setSavingCategory(false);
    }
  };
  
  // Tags input logic
  const [tagInput, setTagInput] = useState("");
  const [addingTags, setAddingTags] = useState(false);
  const tagInputRef = useRef(null);

  const handleTagInputKeyDown = async (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (!tagInput.trim() || addingTags) return;
      
      setAddingTags(true);
      const inputTags = tagInput.split(',').map(t => t.trim()).filter(t => t);
      
      let newTagsAdded = [...form.tags];
      let tagsListUpdated = [...tags];

      for (const tName of inputTags) {
        const existingTag = tagsListUpdated.find(t => t.name.toLowerCase() === tName.toLowerCase());
        if (existingTag) {
          if (!newTagsAdded.includes(existingTag.id)) newTagsAdded.push(existingTag.id);
        } else {
          try {
            const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000'}/api/blog-taxonomies/tags`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ name: tName }),
              credentials: "include"
            });
            const data = await res.json();
            if (res.ok && data.success) {
              tagsListUpdated.push(data.tag);
              newTagsAdded.push(data.tag.id);
            }
          } catch (err) {
            console.error("Failed to create tag:", tName);
          }
        }
      }
      
      setTags(tagsListUpdated.sort((a, b) => a.name.localeCompare(b.name)));
      setForm(prev => ({ ...prev, tags: newTagsAdded }));
      setTagInput("");
      setAddingTags(false);
      setTimeout(() => tagInputRef.current?.focus(), 0);
    }
  };
  
  const removeTag = (tagId) => {
    setForm(prev => ({ ...prev, tags: prev.tags.filter(id => id !== tagId) }));
  };
  
  // Image handling
  const [localImageFiles, setLocalImageFiles] = useState({});
  const [currentUploadField, setCurrentUploadField] = useState(null);
  const fileInputRef = useRef(null);

  const handleFileSelect = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    
    // Create local object URL for preview
    const objectUrl = URL.createObjectURL(file);
    
    // Save file reference to localImageFiles state
    setLocalImageFiles(prev => ({ ...prev, [currentUploadField]: file }));
    
    // Update the UI form with the temporary URL
    if (currentUploadField.startsWith("seo.")) {
      const seoField = currentUploadField.split(".")[1];
      setForm(prev => ({ ...prev, seo: { ...prev.seo, [seoField]: objectUrl } }));
    } else {
      setForm(prev => ({ ...prev, [currentUploadField]: objectUrl }));
    }
    
    // Reset input
    e.target.value = "";
    setCurrentUploadField(null);
  };
  
  // Site Settings for SEO Preview
  const [siteSettings, setSiteSettings] = useState(null);

  useEffect(() => {
    const fetchSiteSettings = async () => {
      try {
        const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000'}/api/settings`);
        const data = await res.json();
        if (data.success) {
           setSiteSettings(data.settings);
        }
      } catch (err) {}
    }
    fetchSiteSettings();
  }, []);

  useEffect(() => {
    // Fetch Taxonomies
    const fetchTaxonomies = async () => {
      try {
        const catRes = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000'}/api/blog-taxonomies/categories`);
        const catData = await catRes.json();
        if (catData.success) setCategories(catData.categories);

        const tagRes = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000'}/api/blog-taxonomies/tags`);
        const tagData = await tagRes.json();
        if (tagData.success) setTags(tagData.tags);
      } catch (err) {
        console.error("Failed to load taxonomies");
      }
    };
    fetchTaxonomies();
  }, []);

  useEffect(() => {
    if (isEdit) {
      const fetchBlog = async () => {
        try {
          const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000'}/api/blogs/${blogId}`, {
            credentials: 'include'
          });
          const data = await res.json();
          if (res.ok && data.success) {
            const b = data.blog;
            setForm({
              title: b.title || "",
              slug: b.slug || "",
              content: b.content || "",
              excerpt: b.excerpt || "",
              featured_image: b.featured_image || "",
              status: b.status || "draft",
              visibility: b.visibility || "public",
              password: b.password || "",
              published_at: b.published_at ? new Date(b.published_at).toISOString().slice(0, 16) : "",
              categories: b.categories || [],
              tags: b.tags || [],
              seo: {
                focus_keyphrase: b.seo?.focus_keyphrase || "",
                seo_title: b.seo?.seo_title || "",
                meta_description: b.seo?.meta_description || "",
                meta_keywords: b.seo?.meta_keywords || "",
                meta_robots: b.seo?.meta_robots || "index, follow",
                og_title: b.seo?.og_title || "",
                og_description: b.seo?.og_description || "",
                og_image: b.seo?.og_image || "",
                twitter_title: b.seo?.twitter_title || "",
                twitter_description: b.seo?.twitter_description || "",
                twitter_image: b.seo?.twitter_image || ""
              }
            });
          } else {
            setError(data.message || "Failed to load blog post.");
          }
        } catch (err) {
          setError("Failed to connect to server.");
        } finally {
          setLoading(false);
        }
      };
      fetchBlog();
    }
  }, [blogId, isEdit]);

  useEffect(() => {
    if (editorMode !== 'visual' || loading) return;
    
    // Add tooltips to Quill toolbar buttons
    const tooltips = {
      'ql-bold': 'Bold',
      'ql-italic': 'Italic',
      'ql-underline': 'Underline',
      'ql-strike': 'Strikethrough',
      'ql-header': 'Heading',
      'ql-list[value="ordered"]': 'Numbered List',
      'ql-list[value="bullet"]': 'Bulleted List',
      'ql-blockquote': 'Quote',
      'ql-code-block': 'Code Block',
      'ql-link': 'Insert Link',
      'ql-image': 'Insert Image',
      'ql-video': 'Insert Video',
      'ql-clean': 'Clear Formatting',
      'ql-align': 'Text Alignment',
      'ql-color': 'Text Color',
      'ql-background': 'Background Color'
    };

    const addTooltips = () => {
      Object.keys(tooltips).forEach(selector => {
        let query = '';
        if (selector.includes('[')) {
          query = `.ql-toolbar button.${selector}`;
        } else if (['ql-header', 'ql-align', 'ql-color', 'ql-background'].includes(selector)) {
          query = `.ql-toolbar .ql-picker.${selector}`;
        } else {
          query = `.ql-toolbar button.${selector}`;
        }
        
        const elements = document.querySelectorAll(query);
        elements.forEach(el => {
          el.setAttribute('title', tooltips[selector]);
        });
      });
    };

    // Slight delay to ensure Quill is fully mounted in the DOM
    const timer = setTimeout(addTooltips, 500);
    return () => clearTimeout(timer);
  }, [editorMode, loading]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm(prev => ({ ...prev, [name]: value }));
  };

  const handleSeoChange = (e) => {
    const { name, value } = e.target;
    setForm(prev => ({ ...prev, seo: { ...prev.seo, [name]: value } }));
  };

  const handleCheckboxChange = (e, field) => {
    const { value, checked } = e.target;
    const valId = parseInt(value);
    setForm(prev => {
      const arr = prev[field];
      if (checked) return { ...prev, [field]: [...arr, valId] };
      return { ...prev, [field]: arr.filter(id => id !== valId) };
    });
  };

  const handleImageUploadClick = (fieldPath, type = 'file') => {
    if (type === 'url') {
      const url = prompt("Enter the image URL (e.g., from Cloudinary):");
      if (url) {
        // Clear any pending local file for this field if URL is provided
        setLocalImageFiles(prev => { const next = {...prev}; delete next[fieldPath]; return next; });
        
        if (fieldPath.startsWith("seo.")) {
          const seoField = fieldPath.split(".")[1];
          setForm(prev => ({ ...prev, seo: { ...prev.seo, [seoField]: url } }));
        } else {
          setForm(prev => ({ ...prev, [fieldPath]: url }));
        }
      }
    } else {
      setCurrentUploadField(fieldPath);
      if (fileInputRef.current) {
        fileInputRef.current.click();
      }
    }
  };

  const handleSubmit = async (e, formOverride) => {
    if (e) e.preventDefault();
    
    const payload = formOverride || form;

    // Validation
    if (payload.status === 'draft') {
      if (!payload.title.trim()) {
        setError("Title is required to save a draft.");
        return;
      }
    } else {
      // For Published or Scheduled status
      if (!payload.title.trim()) return setError("Title is required to publish.");
      
      // Basic empty content check (ReactQuill empty string is often <p><br></p>)
      const isContentEmpty = !payload.content || (payload.content.replace(/<[^>]+>/g, '').trim() === '' && !payload.content.includes('<img') && !payload.content.includes('<iframe'));
      if (isContentEmpty) return setError("Content is required to publish.");
      
      if (!payload.excerpt.trim()) return setError("Excerpt is required to publish.");
      if (!payload.featured_image) return setError("Featured Image is required to publish.");
      if (!payload.categories || payload.categories.length === 0) return setError("At least one Category is required to publish.");
      if (!payload.tags || payload.tags.length === 0) return setError("At least one Tag is required to publish.");
      
      const seo = payload.seo;
      if (!seo.focus_keyphrase?.trim()) return setError("SEO Focus Keyphrase is required to publish.");
      if (!seo.seo_title?.trim()) return setError("SEO Title is required to publish.");
      if (!seo.meta_description?.trim()) return setError("SEO Meta Description is required to publish.");
      if (!seo.meta_keywords?.trim()) return setError("SEO Meta Keywords are required to publish.");
      
      if (!seo.og_title?.trim()) return setError("Open Graph (OG) Title is required to publish.");
      if (!seo.og_description?.trim()) return setError("Open Graph (OG) Description is required to publish.");
      if (!seo.og_image) return setError("Open Graph (OG) Image is required to publish.");
      
      if (!seo.twitter_title?.trim()) return setError("Twitter Title is required to publish.");
      if (!seo.twitter_description?.trim()) return setError("Twitter Description is required to publish.");
      if (!seo.twitter_image) return setError("Twitter Image is required to publish.");
    }

    setSaving(true);
    setError("");

    try {
      // Step 1: Upload any pending local image files
      const updatedPayload = JSON.parse(JSON.stringify(payload));
      
      for (const [fieldPath, fileObj] of Object.entries(localImageFiles)) {
        if (!fileObj) continue;
        
        const formData = new FormData();
        formData.append('file', fileObj);
        
        const uploadRes = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000'}/api/assets/upload`, {
          method: 'POST',
          body: formData,
          credentials: 'include'
        });
        
        const uploadData = await uploadRes.json();
        if (uploadRes.ok && uploadData.success) {
          // Swap local URL with real URL in payload
          if (fieldPath.startsWith("seo.")) {
            const seoField = fieldPath.split(".")[1];
            updatedPayload.seo[seoField] = uploadData.url;
          } else {
            updatedPayload[fieldPath] = uploadData.url;
          }
        } else {
          throw new Error(uploadData.message || `Failed to upload image for ${fieldPath}`);
        }
      }

      // Step 2: Save Post
      const endpoint = isEdit ? `/api/blogs/${blogId}` : `/api/blogs`;
      const method = isEdit ? "PUT" : "POST";

      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000'}${endpoint}`, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updatedPayload),
        credentials: "include"
      });
      const data = await res.json();
      if (res.ok && data.success) {
        router.push("/blogs");
      } else {
        setError(data.message || "Failed to save blog post.");
      }
    } catch (err) {
      setError(err.message || "Failed to connect to server.");
    } finally {
      setSaving(false);
    }
  };

  const renderCategories = (parentId = null, depth = 0) => {
    const childCategories = categories.filter(cat => cat.parent_id === parentId);
    if (childCategories.length === 0) return null;
    
    return childCategories.map(cat => (
      <div key={cat.id} style={{ display: "flex", flexDirection: "column" }}>
        <label style={{ display: "flex", alignItems: "center", gap: "8px", cursor: "pointer", fontSize: "13px", paddingLeft: depth * 16 + 'px', marginTop: '6px' }}>
          <input type="checkbox" value={cat.id} checked={form.categories.includes(cat.id)} onChange={(e) => handleCheckboxChange(e, 'categories')} style={{ accentColor: "var(--primary-color)" }} />
          <span>{cat.name}</span>
        </label>
        {renderCategories(cat.id, depth + 1)}
      </div>
    ));
  };

  if (loading) return <div style={{ padding: "40px", textAlign: "center", color: "var(--text-muted)" }}>Loading editor...</div>;

  return (
    <form onSubmit={handleSubmit} style={{ display: "flex", gap: "24px", flexWrap: "wrap", alignItems: "flex-start" }}>
      <input type="file" ref={fileInputRef} onChange={handleFileSelect} accept="image/*" style={{ display: 'none' }} />
      {/* LEFT COLUMN - Main Content */}
      <div style={{ flex: "1 1 65%", display: "flex", flexDirection: "column", gap: "24px", minWidth: "300px" }}>
        
        {/* Title & Slug */}
        <div className="card" style={{ padding: "24px" }}>
          <div className="form-group" style={{ marginBottom: "16px" }}>
            <input
              type="text"
              name="title"
              value={form.title}
              onChange={handleChange}
              placeholder="Add title"
              className="form-input"
              style={{ fontSize: "24px", fontWeight: "bold", padding: "12px", border: "none", borderBottom: "2px solid var(--border-color)", borderRadius: 0, boxShadow: "none", background: "transparent" }}
              required
            />
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", color: "var(--text-muted)", fontSize: "13px", padding: "0 12px" }}>
            <span style={{ fontWeight: "600" }}>Slug:</span>
            <input
              type="text"
              name="slug"
              value={form.slug}
              onChange={handleChange}
              placeholder="Leave empty to auto-generate"
              className="form-input"
              style={{ border: "none", borderBottom: "1px dashed var(--border-color)", borderRadius: 0, boxShadow: "none", background: "transparent", padding: "4px 8px", width: "100%" }}
            />
          </div>
        </div>

        {/* Editor */}
        <div className="card" style={{ padding: 0, overflow: "hidden" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "12px 20px", borderBottom: "1px solid var(--border-color)", backgroundColor: "var(--surface-color)" }}>
            <span style={{ fontWeight: "600", fontSize: "15px" }}>Content</span>
            <div style={{ display: "flex", gap: "4px", backgroundColor: "var(--background-color)", padding: "4px", borderRadius: "6px", border: "1px solid var(--border-color)" }}>
              <button type="button" onClick={() => setEditorMode('visual')} style={{ padding: "4px 12px", fontSize: "12px", border: "none", borderRadius: "4px", backgroundColor: editorMode === 'visual' ? "var(--surface-color)" : "transparent", color: editorMode === 'visual' ? "var(--text-color)" : "var(--text-muted)", fontWeight: editorMode === 'visual' ? "600" : "400", boxShadow: editorMode === 'visual' ? "0 1px 3px rgba(0,0,0,0.1)" : "none", cursor: "pointer" }}>Visual</button>
              <button type="button" onClick={() => setEditorMode('code')} style={{ padding: "4px 12px", fontSize: "12px", border: "none", borderRadius: "4px", backgroundColor: editorMode === 'code' ? "var(--surface-color)" : "transparent", color: editorMode === 'code' ? "var(--text-color)" : "var(--text-muted)", fontWeight: editorMode === 'code' ? "600" : "400", boxShadow: editorMode === 'code' ? "0 1px 3px rgba(0,0,0,0.1)" : "none", cursor: "pointer" }}>Code</button>
            </div>
          </div>
          <div style={{ backgroundColor: "#fff" }}>
            {editorMode === 'visual' ? (
              <ReactQuill 
                theme="snow" 
                value={form.content} 
                onChange={(content) => setForm(prev => ({ ...prev, content }))} 
                modules={quillModules}
                formats={quillFormats}
              />
            ) : (
              <textarea
                value={form.content}
                onChange={(e) => setForm(prev => ({ ...prev, content: e.target.value }))}
                className="form-input"
                style={{ width: "100%", height: "400px", padding: "20px", fontFamily: "monospace", fontSize: "13px", backgroundColor: "#1e1e1e", color: "#4ade80", border: "none", borderRadius: 0 }}
                placeholder="<p>Write your HTML code here...</p>"
              />
            )}
          </div>
        </div>

        {/* Excerpt */}
        <div className="card" style={{ padding: "24px" }}>
          <h3 style={{ margin: "0 0 16px 0", fontSize: "16px", borderBottom: "1px solid var(--border-color)", paddingBottom: "12px" }}>Excerpt</h3>
          <textarea
            name="excerpt"
            value={form.excerpt}
            onChange={handleChange}
            rows={3}
            className="form-input"
            placeholder="Write a brief summary of the blog post..."
            style={{ resize: "none" }}
          />
        </div>

        {/* SEO Metadata Box */}
        <div className="card" style={{ padding: "24px" }}>
          <h3 style={{ margin: "0 0 20px 0", fontSize: "16px", borderBottom: "1px solid var(--border-color)", paddingBottom: "12px", display: "flex", alignItems: "center", gap: "8px" }}>
            <svg width="20" height="20" fill="none" stroke="var(--primary-color)" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"></path></svg>
            SEO Settings
          </h3>
          
          <div style={{ display: "flex", flexWrap: "wrap", gap: "24px" }}>
            <div style={{ flex: "1 1 45%", minWidth: "250px", display: "flex", flexDirection: "column", gap: "16px" }}>
              <h4 style={{ margin: 0, fontSize: "12px", textTransform: "uppercase", letterSpacing: "1px", color: "var(--text-muted)" }}>General SEO</h4>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">Focus Keyphrase</label>
                <input type="text" name="focus_keyphrase" value={form.seo.focus_keyphrase} onChange={handleSeoChange} className="form-input" />
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">SEO Title</label>
                <input type="text" name="seo_title" value={form.seo.seo_title} onChange={handleSeoChange} className="form-input" />
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">Meta Description</label>
                <textarea name="meta_description" value={form.seo.meta_description} onChange={handleSeoChange} rows={3} className="form-input" maxLength={150} style={{ resize: "none" }} />
                <div style={{ fontSize: "11px", color: form.seo.meta_description.length >= 150 ? "var(--danger-color)" : "var(--text-muted)", textAlign: "right", marginTop: "4px" }}>
                  {form.seo.meta_description.length}/150 characters
                </div>
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">Meta Keywords</label>
                <input type="text" name="meta_keywords" value={form.seo.meta_keywords} onChange={handleSeoChange} className="form-input" placeholder="e.g. blog, tech, tutorial" />
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">Meta Robots</label>
                <select name="meta_robots" value={form.seo.meta_robots} onChange={handleSeoChange} className="form-input">
                  <option value="index, follow">Default (index, follow)</option>
                  <option value="noindex, follow">noindex, follow</option>
                  <option value="index, nofollow">index, nofollow</option>
                  <option value="noindex, nofollow">noindex, nofollow</option>
                </select>
              </div>
            </div>

            <div style={{ flex: "1 1 45%", minWidth: "250px", display: "flex", flexDirection: "column", gap: "16px" }}>
              <h4 style={{ margin: 0, fontSize: "12px", textTransform: "uppercase", letterSpacing: "1px", color: "var(--text-muted)" }}>Social (OG & Twitter)</h4>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">Open Graph Title</label>
                <input type="text" name="og_title" value={form.seo.og_title} onChange={handleSeoChange} className="form-input" />
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">Open Graph Description</label>
                <textarea name="og_description" value={form.seo.og_description} onChange={handleSeoChange} rows={3} className="form-input" maxLength={200} style={{ resize: "none" }} />
                <div style={{ fontSize: "11px", color: form.seo.og_description.length >= 200 ? "var(--danger-color)" : "var(--text-muted)", textAlign: "right", marginTop: "4px" }}>
                  {form.seo.og_description.length}/200 characters
                </div>
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">Twitter Title</label>
                <input type="text" name="twitter_title" value={form.seo.twitter_title} onChange={handleSeoChange} className="form-input" />
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">Twitter Description</label>
                <textarea name="twitter_description" value={form.seo.twitter_description} onChange={handleSeoChange} rows={3} className="form-input" maxLength={200} style={{ resize: "none" }} />
                <div style={{ fontSize: "11px", color: form.seo.twitter_description.length >= 200 ? "var(--danger-color)" : "var(--text-muted)", textAlign: "right", marginTop: "4px" }}>
                  {form.seo.twitter_description.length}/200 characters
                </div>
              </div>
              <div style={{ display: "flex", gap: "16px" }}>
                <div className="form-group" style={{ flex: 1, marginBottom: 0 }}>
                  <label className="form-label">OG Image</label>
                  <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                    <input type="text" readOnly value={form.seo.og_image} className="form-input" style={{ fontSize: "12px" }} placeholder="No image" />
                    <div style={{ display: "flex", gap: "8px" }}>
                      <button type="button" onClick={() => handleImageUploadClick('seo.og_image', 'file')} className="btn btn-primary" style={{ padding: "6px 12px", fontSize: "12px", flex: 1 }}>Upload File</button>
                      <button type="button" onClick={() => handleImageUploadClick('seo.og_image', 'url')} className="btn btn-secondary" style={{ padding: "6px 12px", fontSize: "12px", flex: 1 }}>Paste URL</button>
                    </div>
                  </div>
                </div>
                <div className="form-group" style={{ flex: 1, marginBottom: 0 }}>
                  <label className="form-label">Twitter Image</label>
                  <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                    <input type="text" readOnly value={form.seo.twitter_image} className="form-input" style={{ fontSize: "12px" }} placeholder="No image" />
                    <div style={{ display: "flex", gap: "8px" }}>
                      <button type="button" onClick={() => handleImageUploadClick('seo.twitter_image', 'file')} className="btn btn-primary" style={{ padding: "6px 12px", fontSize: "12px", flex: 1 }}>Upload File</button>
                      <button type="button" onClick={() => handleImageUploadClick('seo.twitter_image', 'url')} className="btn btn-secondary" style={{ padding: "6px 12px", fontSize: "12px", flex: 1 }}>Paste URL</button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
          
          {/* SEO Preview Section */}
          <div style={{ marginTop: "32px", paddingTop: "24px", borderTop: "1px solid var(--border-color)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
              <h4 style={{ margin: 0, fontSize: "14px", fontWeight: "600", color: "var(--text-color)" }}>Google Search Preview</h4>
              <div style={{ display: "flex", gap: "4px", backgroundColor: "var(--background-color)", padding: "4px", borderRadius: "6px", border: "1px solid var(--border-color)" }}>
                <button type="button" onClick={() => setSeoPreviewMode('desktop')} style={{ padding: "4px 12px", fontSize: "12px", border: "none", borderRadius: "4px", backgroundColor: seoPreviewMode === 'desktop' ? "var(--surface-color)" : "transparent", color: seoPreviewMode === 'desktop' ? "var(--text-color)" : "var(--text-muted)", fontWeight: seoPreviewMode === 'desktop' ? "600" : "400", boxShadow: seoPreviewMode === 'desktop' ? "0 1px 3px rgba(0,0,0,0.1)" : "none", cursor: "pointer", transition: "all 0.2s" }}>Desktop</button>
                <button type="button" onClick={() => setSeoPreviewMode('mobile')} style={{ padding: "4px 12px", fontSize: "12px", border: "none", borderRadius: "4px", backgroundColor: seoPreviewMode === 'mobile' ? "var(--surface-color)" : "transparent", color: seoPreviewMode === 'mobile' ? "var(--text-color)" : "var(--text-muted)", fontWeight: seoPreviewMode === 'mobile' ? "600" : "400", boxShadow: seoPreviewMode === 'mobile' ? "0 1px 3px rgba(0,0,0,0.1)" : "none", cursor: "pointer", transition: "all 0.2s" }}>Mobile</button>
              </div>
            </div>
            
            <div style={{ 
              backgroundColor: "var(--surface-color)", 
              padding: "24px", 
              borderRadius: "8px",
              display: "flex",
              justifyContent: seoPreviewMode === 'mobile' ? "center" : "flex-start",
              border: "1px solid var(--border-color)"
            }}>
              <div style={{ 
                width: seoPreviewMode === 'mobile' ? '375px' : '600px', 
                maxWidth: '100%',
                fontFamily: "Arial, sans-serif",
                transition: "width 0.3s ease"
              }}>
                <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "8px" }}>
                  <div style={{ width: "28px", height: "28px", borderRadius: "50%", backgroundColor: "var(--background-color)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "10px", color: "var(--text-muted)", overflow: "hidden", flexShrink: 0, border: "1px solid var(--border-color)" }}>
                    {siteSettings?.favicon_32x32 ? <img src={siteSettings.favicon_32x32} alt="Favicon" style={{ width: "20px", height: "20px", objectFit: "contain" }} /> : "Fav"}
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", flexGrow: 1 }}>
                    <div style={{ fontSize: "14px", color: "var(--text-color)", lineHeight: "1.2" }}>
                      {siteSettings?.site_fullname || 'YourWebsite'}
                    </div>
                    <div style={{ fontSize: "12px", color: "var(--text-muted)", lineHeight: "1.2", marginTop: "2px" }}>
                      {siteSettings?.site_url || 'https://yourwebsite.com'} <span style={{ margin: "0 4px" }}>›</span> {form.slug || 'your-slug'}
                    </div>
                  </div>
                  <div style={{ color: "var(--text-muted)", fontSize: "16px", cursor: "pointer", display: "flex", alignItems: "center", height: "100%" }}>
                    ⋮
                  </div>
                </div>
                <div style={{ fontSize: "20px", color: "var(--primary-color)", marginBottom: "4px", textDecoration: "none", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", paddingTop: "4px" }}>
                  {form.seo.seo_title || form.title || "Your SEO Title Here"}
                </div>
                <div style={{ fontSize: "14px", color: "var(--text-muted)", lineHeight: "1.58", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", wordBreak: "break-word" }}>
                  {(() => {
                    const desc = form.seo.meta_description || form.excerpt || "Please provide a meta description or excerpt to see how it will appear in search engine results.";
                    return desc.length > 150 ? desc.substring(0, 150) + "..." : desc;
                  })()}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* RIGHT SIDEBAR */}
      <div style={{ flex: "0 0 320px", display: "flex", flexDirection: "column", gap: "24px", minWidth: "250px", width: "100%" }}>
        
        {/* Publish Box */}
        <div className="card" style={{ padding: "20px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", margin: "0 0 16px 0", borderBottom: "1px solid var(--border-color)", paddingBottom: "12px" }}>
            <h3 style={{ margin: 0, fontSize: "15px" }}>Publish</h3>
            <button type="button" style={{ padding: "4px 12px", fontSize: "12px", border: "1px solid var(--primary-color)", color: "var(--primary-color)", backgroundColor: "transparent", borderRadius: "4px", cursor: "pointer", fontWeight: "600" }} onClick={() => { if(isEdit && form.slug) { window.open(`${siteSettings?.site_url || 'http://localhost:3000'}/blog/${form.slug}`, '_blank') } else { setError('Please save the post first to preview it.') } }} onMouseOver={(e) => { e.currentTarget.style.backgroundColor = "rgba(79, 70, 229, 0.1)" }} onMouseOut={(e) => { e.currentTarget.style.backgroundColor = "transparent" }}>Preview</button>
          </div>
          
          <div style={{ display: "flex", flexDirection: "column", gap: "16px", marginBottom: "24px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontSize: "13px", fontWeight: "600", color: "var(--text-muted)" }}>Status:</span>
              <select name="status" value={form.status} onChange={handleChange} className="form-input" style={{ width: "auto", padding: "6px 24px 6px 12px", minWidth: "120px" }}>
                <option value="draft">Draft</option>
                <option value="published">Published</option>
                <option value="scheduled">Scheduled</option>
              </select>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ fontSize: "13px", fontWeight: "600", color: "var(--text-muted)" }}>Visibility:</span>
                <select name="visibility" value={form.visibility} onChange={handleChange} className="form-input" style={{ width: "auto", padding: "6px 24px 6px 12px", minWidth: "120px" }}>
                  <option value="public">Public</option>
                  <option value="password_protected">Password Protected</option>
                  <option value="private">Private</option>
                </select>
              </div>
              {form.visibility === "password_protected" && (
                <div style={{ marginTop: "8px" }}>
                  <input type="text" name="password" value={form.password} onChange={handleChange} placeholder="Enter a secure password..." className="form-input" required />
                </div>
              )}
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ fontSize: "13px", fontWeight: "600", color: "var(--text-muted)" }}>
                  Publish On: {!isEditingPublishDate && <span style={{ fontWeight: "400", color: "var(--text-color)" }}>{form.published_at ? new Date(form.published_at).toLocaleString() : 'Immediately'}</span>}
                </span>
                {!isEditingPublishDate && (
                  <button type="button" onClick={() => setIsEditingPublishDate(true)} style={{ background: "none", border: "none", color: "var(--primary-color)", fontSize: "13px", textDecoration: "underline", cursor: "pointer", padding: 0 }}>Edit</button>
                )}
              </div>
              {isEditingPublishDate && (
                <div style={{ display: "flex", flexDirection: "column", gap: "8px", marginTop: "4px" }}>
                  <input type="datetime-local" name="published_at" value={form.published_at} onChange={handleChange} className="form-input" />
                  <div style={{ display: "flex", gap: "8px" }}>
                    <button type="button" className="btn btn-secondary" style={{ padding: "4px 12px", fontSize: "12px", flex: 1 }} onClick={() => { setForm(prev => ({...prev, published_at: ''})); setIsEditingPublishDate(false); }}>Reset</button>
                    <button type="button" className="btn btn-primary" style={{ padding: "4px 12px", fontSize: "12px", flex: 1 }} onClick={() => setIsEditingPublishDate(false)}>OK</button>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div style={{ borderTop: "1px solid var(--border-color)", paddingTop: "16px", display: "flex", gap: "12px" }}>
            <button 
              type="button" 
              disabled={saving} 
              className="btn btn-secondary" 
              style={{ flex: 1 }}
              onClick={(e) => {
                const draftForm = { ...form, status: 'draft' };
                setForm(draftForm);
                handleSubmit(e, draftForm);
              }}
            >
              Save as Draft
            </button>
            <button type="submit" disabled={saving} className="btn btn-primary" style={{ flex: 1 }}>
              {saving ? "Saving..." : isEdit ? "Update Post" : "Publish Post"}
            </button>
          </div>
          {error && <p style={{ color: "var(--danger-color)", fontSize: "12px", marginTop: "12px", textAlign: "center" }}>{error}</p>}
        </div>

        {/* Categories Box */}
        <div className="card" style={{ padding: "20px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", margin: "0 0 12px 0", borderBottom: "1px solid var(--border-color)", paddingBottom: "12px" }}>
            <h3 style={{ margin: 0, fontSize: "15px" }}>Categories</h3>
            <button type="button" onClick={() => setIsAddingCategory(!isAddingCategory)} style={{ padding: "4px 12px", fontSize: "12px", border: "1px solid var(--primary-color)", color: "var(--primary-color)", backgroundColor: "transparent", borderRadius: "4px", cursor: "pointer", fontWeight: "600" }} onMouseOver={(e) => { e.currentTarget.style.backgroundColor = "rgba(79, 70, 229, 0.1)" }} onMouseOut={(e) => { e.currentTarget.style.backgroundColor = "transparent" }}>
              {isAddingCategory ? "Cancel" : "Add new"}
            </button>
          </div>
          
          {isAddingCategory && (
            <div style={{ display: "flex", flexDirection: "column", gap: "8px", marginBottom: "16px", paddingBottom: "16px", borderBottom: "1px dashed var(--border-color)" }}>
              <input type="text" value={newCategory.name} onChange={(e) => setNewCategory(prev => ({...prev, name: e.target.value}))} placeholder="New category name..." className="form-input" style={{ fontSize: "13px", padding: "6px 12px" }} />
              <select value={newCategory.parent_id} onChange={(e) => setNewCategory(prev => ({...prev, parent_id: e.target.value}))} className="form-input" style={{ fontSize: "13px", padding: "6px 12px" }}>
                <option value="">— Parent Category —</option>
                {categories.map(cat => <option key={cat.id} value={cat.id}>{cat.name}</option>)}
              </select>
              {categoryError && <div style={{ fontSize: "12px", color: "var(--danger-color)", fontWeight: "600" }}>{categoryError}</div>}
              <button type="button" onClick={handleAddCategory} disabled={savingCategory || !newCategory.name.trim()} className="btn btn-primary" style={{ padding: "6px 12px", fontSize: "12px" }}>
                {savingCategory ? "Adding..." : "Add Category"}
              </button>
            </div>
          )}

          <div className="custom-scrollbar" style={{ maxHeight: "200px", overflowY: "auto", display: "flex", flexDirection: "column" }}>
            {categories.length === 0 ? <p style={{ color: "var(--text-muted)", fontSize: "13px", fontStyle: "italic", margin: 0 }}>No categories found.</p> : renderCategories(null, 0)}
          </div>
        </div>

        {/* Tags Box */}
        <div className="card" style={{ padding: "20px" }}>
          <h3 style={{ margin: "0 0 12px 0", fontSize: "15px", borderBottom: "1px solid var(--border-color)", paddingBottom: "12px" }}>Tags</h3>
          
          <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", marginBottom: "12px" }}>
            {form.tags.length === 0 ? <p style={{ color: "var(--text-muted)", fontSize: "13px", fontStyle: "italic", margin: 0 }}>No tags added yet.</p> : null}
            {form.tags.map(tagId => {
              const tagObj = tags.find(t => t.id === tagId);
              if (!tagObj) return null;
              return (
                <div key={tagId} style={{ display: "flex", alignItems: "center", gap: "6px", backgroundColor: "var(--surface-color)", border: "1px solid var(--border-color)", borderRadius: "16px", padding: "4px 10px", fontSize: "12px" }}>
                  <span>{tagObj.name}</span>
                  <button type="button" onClick={() => removeTag(tagId)} style={{ background: "none", border: "none", color: "var(--text-muted)", cursor: "pointer", padding: 0, display: "flex", alignItems: "center" }} onMouseOver={(e) => e.currentTarget.style.color = "var(--danger-color)"} onMouseOut={(e) => e.currentTarget.style.color = "var(--text-muted)"}>
                    <svg width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12"></path></svg>
                  </button>
                </div>
              );
            })}
          </div>
          
          <input 
            type="text" 
            ref={tagInputRef}
            value={tagInput}
            onChange={(e) => setTagInput(e.target.value)}
            onKeyDown={handleTagInputKeyDown}
            placeholder={addingTags ? "Adding..." : "Type tags (comma separated) and press Enter"}
            className="form-input" 
            style={{ fontSize: "13px", padding: "8px 12px" }} 
            disabled={addingTags}
          />
        </div>

        {/* Featured Image Box */}
        <div className="card" style={{ padding: "20px" }}>
          <h3 style={{ margin: "0 0 16px 0", fontSize: "15px", borderBottom: "1px solid var(--border-color)", paddingBottom: "12px" }}>Featured Image</h3>
          {form.featured_image ? (
            <div style={{ position: "relative", borderRadius: "8px", overflow: "hidden", border: "1px solid var(--border-color)" }}>
              <img src={form.featured_image} alt="Featured" style={{ width: "100%", height: "auto", display: "block", aspectRatio: "16/9", objectFit: "cover" }} />
              <button type="button" onClick={() => setForm(prev => ({ ...prev, featured_image: '' }))} style={{ position: "absolute", top: "8px", right: "8px", backgroundColor: "var(--danger-color)", color: "#fff", border: "none", borderRadius: "50%", width: "28px", height: "28px", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}>
                <svg width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12"></path></svg>
              </button>
            </div>
          ) : (
            <div style={{ width: "100%", border: "2px dashed var(--border-color)", borderRadius: "8px", padding: "24px", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", backgroundColor: "transparent", color: "var(--text-muted)", transition: "all 0.2s" }} onMouseOver={(e) => { e.currentTarget.style.borderColor = 'var(--primary-color)'; }} onMouseOut={(e) => { e.currentTarget.style.borderColor = 'var(--border-color)'; }}>
              <svg width="32" height="32" fill="none" stroke="currentColor" strokeWidth="1.5" viewBox="0 0 24 24" style={{ marginBottom: "12px" }}><path strokeLinecap="round" strokeLinejoin="round" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"></path></svg>
              <div style={{ display: "flex", gap: "12px" }}>
                <button type="button" onClick={() => handleImageUploadClick('featured_image', 'file')} className="btn btn-primary" style={{ padding: "6px 12px", fontSize: "12px", cursor: "pointer" }}>Upload File</button>
                <button type="button" onClick={() => handleImageUploadClick('featured_image', 'url')} className="btn btn-secondary" style={{ padding: "6px 12px", fontSize: "12px", cursor: "pointer" }}>Paste URL</button>
              </div>
            </div>
          )}
        </div>

      </div>
    </form>
  );
}
