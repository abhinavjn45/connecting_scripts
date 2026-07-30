"use client";

import { useState } from "react";
import Link from "next/link";

export default function BlogPasswordGate({ slug, initialBlog }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [blogData, setBlogData] = useState(initialBlog);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000'}/api/blogs/${slug}?public=true&password=${encodeURIComponent(password)}`);
      const data = await res.json();
      
      if (res.ok && data.success) {
        if (data.blog.requires_password) {
          setError("Incorrect password. Please try again.");
        } else {
          setBlogData(data.blog);
        }
      } else {
        setError("Failed to verify password.");
      }
    } catch (err) {
      setError("Server connection failed.");
    } finally {
      setLoading(false);
    }
  };

  if (!blogData.requires_password && blogData.content) {
    return (
      <div className="blog-content" dangerouslySetInnerHTML={{ __html: blogData.content }} />
    );
  }

  return (
    <div className="password-gate-container text-center py-5">
      <div className="max-w-md mx-auto bg-gray-50 p-8 rounded-lg shadow-sm border border-gray-200">
        <div className="mb-4 text-blue-600">
          <svg className="w-12 h-12 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"></path></svg>
        </div>
        <h3 className="text-xl font-bold mb-2">Protected Content</h3>
        <p className="text-gray-500 mb-6">This blog post is password protected. Please enter the password to view it.</p>
        
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <input 
            type="password" 
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter password..."
            className="w-full px-4 py-3 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            required
          />
          <button 
            type="submit" 
            disabled={loading}
            className="w-full bg-blue-600 hover:bg-blue-700 text-white font-medium py-3 rounded-md transition-colors disabled:opacity-70"
          >
            {loading ? "Verifying..." : "View Post"}
          </button>
          {error && <p className="text-red-500 text-sm">{error}</p>}
        </form>
      </div>
    </div>
  );
}
