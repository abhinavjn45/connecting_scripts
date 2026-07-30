import Link from 'next/link';
import Header from '../../components/Header';
import Footer from '../../components/Footer';

async function getBlogs() {
  try {
    const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000'}/api/blogs?public=true&limit=20`, { next: { revalidate: 10 } });
    if (!res.ok) return { blogs: [] };
    const data = await res.json();
    return data;
  } catch (err) {
    return { blogs: [] };
  }
}

export default async function Blogs() {
  const data = await getBlogs();
  const blogs = data.blogs || [];
  
  const heroBlog = blogs.length > 0 ? blogs[0] : null;
  const listBlogs = blogs.length > 1 ? blogs.slice(1) : [];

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
                          <h1>Our Blog</h1>
                          <Link href="/">Home <i className="fa-solid fa-angle-right"></i> <span>Our Blog</span></Link>
                      </div>
                  </div>
              </div>
          </div>
      </div>
      {/*===== HERO AREA ENDS =======*/}

      {/*===== BLOG AREA STARTS =======*/}
      {heroBlog && (
        <div className="blog-top-area sp1">
            <div className="container">
                <div className="row">
                    <div className="col-lg-12">
                        <div className="blog-top-boxarea">
                            <div className="row align-items-center">
                                <div className="col-lg-5">
                                    <div className="content-area heading2">
                                        <div className="tags-area">
                                          <ul>
                                            <li><a href="#"><img src="/assets/img/icons/contact1.svg" alt="" />{heroBlog.author_name}</a></li>
                                            <li><a href="#"><img src="/assets/img/icons/calender1.svg" alt="" />{formatDate(heroBlog.published_at || heroBlog.created_at)}</a></li>
                                          </ul>
                                      </div>
                                        <h2>{heroBlog.title}</h2>
                                        <div className="space8"></div>
                                        <div className="btn-area">
                                            <Link href={`/blogs/${heroBlog.slug}`} className="header-btn1">Read Full Story <span><i className="fa-solid fa-arrow-right"></i></span></Link>
                                        </div>
                                      </div>
                                </div>
                                <div className="col-lg-2"></div>
                                <div className="col-lg-5">
                                    <div className="images image-anime">
                                        <img src={heroBlog.featured_image || "/assets/img/all-images/blog-img19.png"} alt={heroBlog.title} />
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
      )}

      {listBlogs.length > 0 && (
        <div className="blog1-scetion-area sp1 bg2">
            <div className="container">
              <div className="row">
                {listBlogs.map(blog => (
                  <div className="col-lg-4 col-md-6" key={blog.id}>
                    <div className="blog-author-boxarea">
                      <div className="img1">
                        <Link href={`/blogs/${blog.slug}`}>
                          <img src={blog.featured_image || "/assets/img/all-images/blog-img1.png"} alt={blog.title} style={{ height: '240px', objectFit: 'cover', width: '100%' }} />
                        </Link>
                      </div>
                      <div className="content-area">
                        <div className="tags-area">
                          <ul>
                          <li><a href="#"><img src="/assets/img/icons/contact1.svg" alt="" />{blog.author_name}</a></li>
                            <li><a href="#"><img src="/assets/img/icons/calender1.svg" alt="" />{formatDate(blog.published_at || blog.created_at)}</a></li>
                          </ul>
                        </div>
                        <Link href={`/blogs/${blog.slug}`}>{blog.title}</Link>
                        <p>{blog.excerpt || (blog.content ? blog.content.replace(/<[^>]+>/g, '').substring(0, 100) + '...' : '')}</p>
                        <Link href={`/blogs/${blog.slug}`} className="readmore">Read More <i className="fa-solid fa-arrow-right"></i></Link>
                      </div>
                    </div>
                    <div className="space30"></div>
                  </div>
                ))}
              </div>
            </div>
          </div>
      )}
      {/*===== BLOG AREA ENDS =======*/}

      {/*===== CTA AREA STARTS =======*/}
      <div className="cta-section-area">
        <img src="/assets/img/bg/cta-bg1.png" alt="" className="cta-bg1 aniamtion-key-2" />
        <img src="/assets/img/bg/cta-bg2.png" alt="" className="cta-bg2 aniamtion-key-1" />
        <div className="container">
          <div className="row">
            <div className="col-lg-12 m-auto">  
              <div className="cta-header-area text-center sp4 heading2">
                <h2>Ready To Take Your SEO To <br className="d-md-block d-none" /> The Next Level</h2>
                <p>Effective SEO strategies not only elevate a website's visibility but also drive <br className="d-md-block d-none" /> targeted traffic, enhance user experience,</p>
                <div className="btn-area text-center">
                  <Link href="/contact-us" className="header-btn1">Free Consultation <span><i className="fa-solid fa-arrow-right"></i></span></Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      {/*===== CTA AREA ENDS =======*/}
      
      <Footer />
    </>
  );
}
