"use client";

import AdminLayout from "@/components/AdminLayout";
import { usePathname } from "next/navigation";

export default function BlogsRootLayout({ children }) {
  const pathname = usePathname();
  
  let title = "Blogs Management";
  if (pathname.includes("/create")) title = "Create Blog Post";
  else if (pathname.includes("/edit")) title = "Edit Blog Post";

  return (
    <AdminLayout title={title}>
      {children}
    </AdminLayout>
  );
}
