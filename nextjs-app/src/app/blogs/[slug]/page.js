import Link from 'next/link';
import Header from '../../../components/Header';
import Footer from '../../../components/Footer';
import BlogPasswordGate from '../../../components/BlogPasswordGate';

async function getBlogBySlug(slug) {
  try {
    const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000'}/api/blogs/${slug}?public=true`, { next: { revalidate: 10 } });
    if (!res.ok) return null;
    const data = await res.json();
    return data.success ? data.blog : null;
  } catch (err) {
    return null;
  }
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const blog = await getBlogBySlug(slug);
  if (!blog) {
    return { title: 'Blog Not Found' };
  }
  
  const seo = blog.seo || {};
  return {
    title: seo.seo_title || blog.title,
    description: seo.meta_description || blog.excerpt || blog.title,
    openGraph: {
      title: seo.og_title || seo.seo_title || blog.title,
      description: seo.og_description || seo.meta_description || blog.excerpt || blog.title,
      images: seo.og_image ? [{ url: seo.og_image }] : (blog.featured_image ? [{ url: blog.featured_image }] : []),
    },
    twitter: {
      card: 'summary_large_image',
      title: seo.twitter_title || seo.og_title || seo.seo_title || blog.title,
      description: seo.twitter_description || seo.og_description || seo.meta_description || blog.excerpt || blog.title,
      images: seo.twitter_image ? [seo.twitter_image] : (seo.og_image ? [seo.og_image] : (blog.featured_image ? [blog.featured_image] : [])),
    }
  };
}

export default async function SingleBlogPage({ params }) {
  const { slug } = await params;
  const blog = await getBlogBySlug(slug);

  if (!blog) {
    return (
      <>
        <Header />
        <div className="container py-20 text-center">
          <h2>Blog post not found</h2>
          <Link href="/blogs" className="btn btn-primary mt-4">Back to Blogs</Link>
        </div>
        <Footer />
      </>
    );
  }

  const formatDate = (dateStr) => {
    if (!dateStr) return "—";
    return new Date(dateStr).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
  };

  return (
    <>
      <Header />
      
      {/*===== HERO AREA STARTS =======*/}
      <div className="about-header-area" style={{ backgroundImage: 'url(/assets/img/bg/inner-header.png)', backgroundRepeat: 'no-repeat', backgroundSize: 'cover', backgroundPosition: 'center' }}>
          <img src="/assets/img/elements/elements1.png" alt="" className="elements1 aniamtion-key-1" />
          <img src="/assets/img/elements/star2.png" alt="" className="star2 keyframe5" />
          <div className="container">
              <div className="row">
                  <div className="col-lg-8 m-auto">
                      <div className="about-inner-header heading9 text-center">
                          <h1>Blog Details</h1>
                          <Link href="/">Home <i className="fa-solid fa-angle-right"></i></Link> <Link href="/blogs">Our Blog <i className="fa-solid fa-angle-right"></i></Link> <span>{blog.title}</span>
                      </div>
                  </div>
              </div>
          </div>
      </div>
      {/*===== HERO AREA ENDS =======*/}

      <div className="blog-auhtor-section-area sp1">
        <div className="container">
          <div className="row">
            <div className="col-lg-8 m-auto">
              <div className="blog-auhtor-sidebar-area heading2">
                <div className="tags-area">
                  <ul>
                    <li><a href="#"><img src="/assets/img/icons/contact1.svg" alt="" /> {blog.author_name}</a></li>
                    <li><a href="#"><img src="/assets/img/icons/calender1.svg" alt="" /> {formatDate(blog.published_at || blog.created_at)}</a></li>
                  </ul>
                </div>
                
                <h2>{blog.title}</h2>
                <div className="space34"></div>

                {blog.featured_image && !blog.requires_password && (
                  <div className="img1">
                    <img src={blog.featured_image} alt={blog.title} />
                  </div>
                )}
                
                <div className="space24"></div>
                
                {blog.requires_password ? (
                  <BlogPasswordGate slug={slug} initialBlog={blog} />
                ) : (
                  <>
                    <style dangerouslySetInnerHTML={{ __html: `
                      .classic-blog-content {
                        word-break: break-word;
                        overflow-wrap: break-word;
                      }
                      .classic-blog-content img {
                        max-width: 100%;
                        height: auto;
                      }
                      .classic-blog-content pre {
                        overflow-x: auto;
                        white-space: pre-wrap;
                        word-wrap: break-word;
                      }
                      .classic-blog-content h1, .classic-blog-content h2, .classic-blog-content h3, 
                      .classic-blog-content h4, .classic-blog-content h5, .classic-blog-content h6 {
                        margin-top: 50px;
                        margin-bottom: 24px;
                      }
                      .classic-blog-content p {
                        margin-bottom: 24px;
                      }
                      .classic-blog-content ul {
                        padding-left: 20px !important;
                        margin-bottom: 24px;
                        list-style: none !important;
                      }
                      .classic-blog-content ol {
                        padding-left: 20px !important;
                        margin-bottom: 24px;
                        list-style-type: decimal !important;
                      }
                      .classic-blog-content ul li {
                        position: relative;
                        padding-left: 20px !important;
                        margin-bottom: 12px;
                        list-style: none !important;
                      }
                      .classic-blog-content ul li::before {
                        content: '•';
                        position: absolute;
                        left: 0;
                        top: 0;
                        color: inherit;
                        font-weight: bold;
                        font-size: 1.2em;
                        line-height: 1.5;
                      }
                      .classic-blog-content ol li {
                        margin-bottom: 12px;
                        display: list-item !important;
                        list-style-position: inside !important;
                      }
                    `}} />
                    <div className="classic-blog-content" dangerouslySetInnerHTML={{ __html: blog.content || '' }}></div>
                  </>
                )}

                <div className="space50"></div>
                
                {/* Social Tags */}
                <div className="social-tags">
                  <div className="tags">
                    <h4>Tags:</h4>
                    <ul>
                      {blog.categories && blog.categories.length > 0 ? (
                        blog.categories.map((cat, index) => (
                          <li key={cat.id || index}>
                            <a href={`/blogs?category=${cat.slug}`} className={index === blog.categories.length - 1 ? "m-0" : ""}>
                              {cat.name}
                            </a>
                          </li>
                        ))
                      ) : (
                        <li><a href="#" className="m-0">Uncategorized</a></li>
                      )}
                    </ul>
                  </div>
                  <div className="social">
                    <h4>Social:</h4>
                    <ul>
                      <li><a href="#"><img src="/assets/img/icons/facebook.svg" alt="" /></a></li>
                      <li><a href="#"><img src="/assets/img/icons/instagram.svg" alt="" /></a></li>
                      <li><a href="#"><img src="/assets/img/icons/linkedin.svg" alt="" /></a></li>
                    </ul>
                  </div>
                </div>

              </div>
            </div>
          </div>
        </div>
      </div>
      
      <Footer />
    </>
  );
}
