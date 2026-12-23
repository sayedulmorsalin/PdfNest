import { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, Calendar, Clock, ArrowRight, Tag, FileText, Presentation, Layers } from 'lucide-react';
import SEO, { buildBreadcrumbSchema } from '../components/SEO';
import Breadcrumb from '../components/Breadcrumb';
import blogPosts from '../data/blogPosts';

const SITE_URL = 'https://pdfnest.shop';

const breadcrumbs = [
  { name: 'Home', path: '/' },
  { name: 'Blog', path: '/blog/' },
];

const CATEGORY_GRADIENTS = {
  'PDF Tips': 'from-blue-500/20 via-indigo-500/15 to-cyan-500/10 text-blue-400',
  'Presentation Tips': 'from-orange-500/20 via-amber-500/15 to-rose-500/10 text-orange-400',
  Reviews: 'from-purple-500/20 via-pink-500/15 to-indigo-500/10 text-purple-400',
  Comparisons: 'from-emerald-500/20 via-teal-500/15 to-cyan-500/10 text-emerald-400',
  Tutorials: 'from-rose-500/20 via-orange-500/15 to-amber-500/10 text-rose-400',
};

export default function Blog() {
  const [selectedCat, setSelectedCat] = useState('All');

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(blogPosts.map((p) => p.category)))],
    []
  );

  const visiblePosts = useMemo(
    () => (selectedCat === 'All' ? blogPosts : blogPosts.filter((p) => p.category === selectedCat)),
    [selectedCat]
  );

  const collectionPageSchema = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: 'PdfNest Blog — PDF Tips, Guides & Tutorials',
    description:
      'Step-by-step guides and tutorials on compressing, converting, merging, splitting, and securing PDF & Office files.',
    url: `${SITE_URL}/blog/`,
    mainEntity: {
      '@type': 'ItemList',
      itemListElement: blogPosts.map((post, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        name: post.title,
        url: `${SITE_URL}/blog/${post.slug}/`,
        description: post.metaDescription,
      })),
    },
  };

  return (
    <div className="space-y-0">
      <SEO
        title="PdfNest Blog — Practical PDF & Office Document Guides"
        description="Learn how to compress PDFs for email, reduce 300MB PowerPoint decks, merge documents, convert JPGs to PDF, and protect sensitive files in your browser."
        canonical="/blog/"
        keywords="pdf blog, pdf tips, pdf guides, how to compress pdf, how to merge pdf, jpg to pdf guide, pdfnest blog"
        schemas={[collectionPageSchema, buildBreadcrumbSchema(breadcrumbs)]}
      />

      <section className="px-4 py-12 md:py-16 border-b border-white/10">
        <div className="max-w-5xl mx-auto">
          <Breadcrumb items={breadcrumbs} />
          <div className="text-center space-y-4">
            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-primary/10 border border-primary/20 text-primary text-xs font-bold tracking-wider uppercase">
              <BookOpen className="w-3.5 h-3.5" />
              <span>PdfNest Guides & Tutorials</span>
            </div>
            <h1 className="text-4xl md:text-5xl font-extrabold text-white font-display">
              Tips, Guides & Document Workflows
            </h1>
            <p className="text-base sm:text-lg text-muted-foreground max-w-2xl mx-auto">
              Clear, actionable walkthroughs on shrinking oversized decks, preserving formatting, and keeping sensitive paperwork private.
            </p>

            {/* Category Filter Pills */}
            <div className="flex flex-wrap items-center justify-center gap-2 pt-3">
              {categories.map((cat) => (
                <button
                  type="button"
                  key={cat}
                  onClick={() => setSelectedCat(cat)}
                  className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
                    selectedCat === cat
                      ? 'bg-primary text-white shadow-md shadow-primary/25'
                      : 'glass-card text-muted-foreground hover:text-white'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="px-4 py-14">
        <div className="max-w-5xl mx-auto">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-7">
            {visiblePosts.map((post) => {
              const bannerClass = CATEGORY_GRADIENTS[post.category] || CATEGORY_GRADIENTS['PDF Tips'];
              const BannerIcon = post.category.includes('Presentation')
                ? Presentation
                : post.category.includes('Comparison')
                  ? Layers
                  : FileText;
              return (
                <Link
                  key={post.slug}
                  to={`/blog/${post.slug}/`}
                  className="group glass-card flex flex-col h-full rounded-2xl overflow-hidden"
                >
                  {/* Visual Category Thumbnail Header */}
                  <div className={`h-32 p-5 bg-gradient-to-br ${bannerClass} border-b border-white/10 flex flex-col justify-between`}>
                    <div className="flex items-center justify-between">
                      <span className="px-2.5 py-1 rounded-full bg-white/10 backdrop-blur-sm text-xs font-bold border border-white/15">
                        {post.category}
                      </span>
                      <BannerIcon className="w-6 h-6 opacity-80 group-hover:scale-110 transition-transform" />
                    </div>
                    <div className="flex items-center gap-3 text-xs font-medium text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5" />
                        {new Date(post.publishDate).toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })}
                      </span>
                      <span>•</span>
                      <span className="flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        {post.readTime}
                      </span>
                    </div>
                  </div>

                  <div className="p-6 flex flex-col flex-grow">
                    <h2 className="text-xl font-bold text-white mb-3 group-hover:text-primary transition-colors line-clamp-2">
                      {post.title}
                    </h2>

                    <p className="text-muted-foreground text-sm mb-6 line-clamp-3 flex-grow leading-relaxed">
                      {post.metaDescription}
                    </p>

                    <div className="mt-auto flex items-center justify-between pt-4 border-t border-white/10">
                      <div className="flex items-center gap-2">
                        <Tag className="w-3.5 h-3.5 text-muted-foreground" />
                        <span className="text-xs text-muted-foreground">{post.tags.slice(0, 2).join(', ')}</span>
                      </div>
                      <span className="text-xs font-bold text-primary flex items-center gap-1 group-hover:translate-x-1 transition-transform">
                        Read Guide <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
