"use client";

import BlogEditor from "../../../components/BlogEditor";

export default function CreateBlogPage() {
  return (
    <div className="module-container">
      <div className="module-header" style={{ marginBottom: "24px" }}>
        <h2 style={{ margin: 0, fontSize: "24px", color: "var(--text-color)" }}>Create New Post</h2>
      </div>
      <BlogEditor />
    </div>
  );
}
