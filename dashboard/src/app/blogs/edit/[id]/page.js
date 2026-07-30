"use client";

import { use } from "react";
import BlogEditor from "../../../../components/BlogEditor";

export default function EditBlogPage({ params }) {
  // Use React 19's use() hook to unwrap params
  const unwrappedParams = use(params);
  const blogId = unwrappedParams.id;

  return (
    <div className="module-container">
      <div className="module-header" style={{ marginBottom: "24px" }}>
        <h2 style={{ margin: 0, fontSize: "24px", color: "var(--text-color)" }}>Edit Post</h2>
      </div>
      <BlogEditor blogId={blogId} />
    </div>
  );
}
