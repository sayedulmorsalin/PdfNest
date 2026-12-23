import { lazy, Suspense } from 'react';
import { useParams, Navigate, Link } from 'react-router-dom';
import { Calendar, Clock, ArrowLeft, Tag, Share2, Zap, ShieldCheck } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import SEO, { buildBlogPostSchema, buildFAQSchema, buildBreadcrumbSchema } from '../components/SEO';
import Breadcrumb from '../components/Breadcrumb';
import FAQSection from '../components/FAQSection';
import RelatedTools from '../components/RelatedTools';
import blogPosts from '../data/blogPosts';

const CompressPptxTool = lazy(() => import('../components/pdf/CompressPptxTool'));
const CompressTool = lazy(() => import('../components/pdf/CompressTool'));
const MergeTool = lazy(() => import('../components/pdf/MergeTool'));
const PdfToWordTool = lazy(() => import('../components/pdf/PdfToWordTool'));
const JpgToPdfTool = lazy(() => import('../components/pdf/JpgToPdfTool'));
const RotatePdfTool = lazy(() => import('../components/pdf/RotatePdfTool'));

const EMBEDDED_TOOL_BY_SLUG = {
  'how-to-compress-powerpoint-presentation-reduce-file-size': {
    Component: CompressPptxTool,
    badge: 'Try Free PowerPoint Compressor Right Here',
    sublabel: 'Compress PPTX / PPSX (even 300MB+ files) without leaving this guide.',
    fullPagePath: '/compress-pptx/',
    fullPageLabel: 'Open Dedicated PPTX Compressor',
  },
  'how-to-compress-pdf-without-losing-quality': {
    Component: CompressTool,
    badge: 'Try Free PDF Compressor Right Here',
    sublabel: 'Shrink your PDF directly inside your browser — zero uploads.',
    fullPagePath: '/compress-pdf/',
    fullPageLabel: 'Open Full PDF Compressor',
  },
  'how-to-reduce-pdf-file-size-for-email': {
    Component: CompressTool,
    badge: 'Shrink PDF Under 25MB Email Limit Now',
    sublabel: 'Compress large documents locally in your browser for Gmail & Outlook.',
    fullPagePath: '/compress-pdf/',
    fullPageLabel: 'Open Full PDF Compressor',
  },
  'how-to-merge-multiple-pdfs-online': {
    Component: MergeTool,
    badge: 'Merge Your PDF Files Right Here',
    sublabel: 'Combine & reorder multiple PDFs cleanly with zero watermarks.',
    fullPagePath: '/merge-pdf/',
    fullPageLabel: 'Open Full PDF Merger',
  },
  'how-to-convert-jpg-images-to-pdf-free': {
    Component: JpgToPdfTool,
    badge: 'Convert JPG / PNG Images to PDF Now',
    sublabel: 'Turn receipts, scanned notes, and photos into one PDF.',
    fullPagePath: '/jpg-to-pdf/',
    fullPageLabel: 'Open Full JPG to PDF Tool',
  },
  'convert-pdf-to-word-without-adobe': {
    Component: PdfToWordTool,
    badge: 'Convert PDF to Editable Word (.DOCX) Now',
    sublabel: 'Preserves H1/H2 headings, bold text & bullets in-browser.',
    fullPagePath: '/pdf-to-word/',
    fullPageLabel: 'Open Full PDF to Word Tool',
  },
  'best-free-pdf-converter-2026': {
    Component: PdfToWordTool,
    badge: 'Test PdfNest PDF to Word Privately Here',
    sublabel: 'Runs 100% client-side with zero cloud uploads.',
    fullPagePath: '/all-tools/',
    fullPageLabel: 'Browse All 19 Free Tools',
  },
  'how-to-rotate-and-watermark-pdf-pages-online': {
    Component: RotatePdfTool,
    badge: 'Rotate & Clean PDF Pages Permanently Now',
    sublabel: 'Visual page thumbnail grid with lossless rotation.',
    fullPagePath: '/rotate-pdf/',
    fullPageLabel: 'Open Full Rotate PDF Tool',
  },
};

export default function BlogPost() {
  const { slug } = useParams();
  const post = blogPosts.find((p) => p.slug === slug);

  if (!post) {
    return <Navigate to="/blog/" replace />;
  }

  const embedded = EMBEDDED_TOOL_BY_SLUG[post.slug];
  const EmbeddedWidget = embedded?.Component;

  const breadcrumbs = [
    { name: 'Home', path: '/' },
    { name: 'Blog', path: '/blog/' },
    { name: post.title },
  ];

  const handleShare = async () => {
    try {
      if (navigator.share) {
        await navigator.share({
          title: post.title,
          text: post.metaDescription,
          url: window.location.href,
        });
      } else {
        await navigator.clipboard.writeText(window.location.href);
        alert('Link copied to clipboard!');
      }
    } catch (err) {
      console.error('Error sharing:', err);
    }
  };

  return (
    <div className="space-y-0">
      <SEO
        title={post.seoTitle || post.title}
        description={post.metaDescription}
        canonical={`/blog/${post.slug}/`}
        keywords={post.keywords}
        ogType="article"
        schemas={[
          buildBlogPostSchema({
            title: post.title,
            description: post.metaDescription,
            slug: post.slug,
            datePublished: post.publishDate,
            dateModified: post.dateModified || post.publishDate,
            image: 'https://pdfnest.shop/image.png?v=4',
          }),
          ...(post.faqs ? [buildFAQSchema(post.faqs)] : []),
          buildBreadcrumbSchema(breadcrumbs),
        ]}
      />

      <article className="max-w-3xl mx-auto px-4 py-12 md:py-16">
        <Breadcrumb items={breadcrumbs} />

        <header className="mb-10 text-center border-b border-white/10 pb-10">
          <div className="flex flex-wrap items-center justify-center gap-4 mb-5 text-sm font-medium text-muted-foreground">
            <span className="px-3 py-1 bg-primary/10 text-primary rounded-full border border-primary/20 font-semibold">
              {post.category}
            </span>
            <span className="flex items-center gap-1.5">
              <Calendar className="w-4 h-4" />
              {new Date(post.publishDate).toLocaleDateString('en-US', {
                month: 'long',
                day: 'numeric',
                year: 'numeric',
              })}
            </span>
            <span className="flex items-center gap-1.5">
              <Clock className="w-4 h-4" />
              {post.readTime}
            </span>
          </div>

          <h1 className="text-3xl sm:text-4xl md:text-5xl font-extrabold mb-5 tracking-tight leading-tight text-white font-display">
            {post.title}
          </h1>

          <p className="text-lg sm:text-xl text-muted-foreground leading-relaxed max-w-2xl mx-auto">
            {post.metaDescription}
          </p>
        </header>

        {/* Embedded Interactive Tool Widget for Immediate Task Completion */}
        {EmbeddedWidget && (
          <section className="mb-12 p-5 sm:p-7 rounded-3xl glass border border-primary/25 shadow-xl space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
              <div>
                <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-primary mb-1">
                  <Zap className="w-3.5 h-3.5" />
                  <span>{embedded.badge}</span>
                </div>
                <p className="text-xs text-muted-foreground">{embedded.sublabel}</p>
              </div>
              <Link
                to={embedded.fullPagePath}
                className="text-xs font-bold text-primary hover:underline shrink-0"
              >
                {embedded.fullPageLabel} →
              </Link>
            </div>

            <Suspense
              fallback={
                <div className="py-10 text-center text-xs text-muted-foreground">
                  Loading interactive browser tool...
                </div>
              }
            >
              <EmbeddedWidget />
            </Suspense>

            <div className="flex items-center gap-2 text-[11px] text-emerald-400 font-semibold pt-1">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>Processed 100% inside your browser — files never upload to any server.</span>
            </div>
          </section>
        )}

        <div className="prose prose-lg max-w-none">
          {post.sections.map((section, index) => (
            <section key={index} className="mb-10">
              <h2 className="text-2xl md:text-3xl font-bold text-white mb-4 tracking-tight">
                {section.heading}
              </h2>
              <div className="text-muted-foreground leading-relaxed space-y-4">
                <ReactMarkdown
                  components={{
                    p: ({ node: _node, ...props }) => <p className="mb-4" {...props} />,
                    a: ({ node: _node, href = '', ...props }) =>
                      href.startsWith('/') ? (
                        <Link to={href} className="text-primary font-semibold underline hover:opacity-80" {...props} />
                      ) : (
                        <a href={href} className="text-primary font-semibold underline hover:opacity-80" rel="noopener noreferrer" {...props} />
                      ),
                    code: ({ node: _node, ...props }) => (
                      <code className="px-1.5 py-0.5 rounded bg-white/10 text-primary font-mono text-sm" {...props} />
                    ),
                    ul: ({ node: _node, ...props }) => <ul className="list-disc list-outside ml-6 mb-6 space-y-2" {...props} />,
                    ol: ({ node: _node, ...props }) => <ol className="list-decimal list-outside ml-6 mb-6 space-y-2" {...props} />,
                    li: ({ node: _node, ...props }) => <li className="pl-2" {...props} />,
                    strong: ({ node: _node, ...props }) => <strong className="text-white font-semibold" {...props} />,
                    table: ({ node: _node, ...props }) => (
                      <div className="overflow-x-auto my-8 border border-white/10 rounded-xl">
                        <table className="w-full text-sm text-left" {...props} />
                      </div>
                    ),
                    th: ({ node: _node, ...props }) => <th className="px-4 py-3 bg-white/5 text-white font-semibold border-b border-white/10" {...props} />,
                    td: ({ node: _node, ...props }) => <td className="px-4 py-3 border-b border-white/5" {...props} />,
                  }}
                >
                  {section.content}
                </ReactMarkdown>
              </div>
            </section>
          ))}
        </div>

        {post.faqs && post.faqs.length > 0 && (
          <div className="mt-14 border-t border-white/10 pt-10">
            <FAQSection faqs={post.faqs} title="Frequently Asked Questions" />
          </div>
        )}

        <footer className="mt-14 pt-8 border-t border-white/10 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex flex-wrap items-center gap-2">
            <Tag className="w-4 h-4 text-muted-foreground mr-2" />
            {post.tags.map((tag) => (
              <span key={tag} className="px-3 py-1 bg-white/5 rounded-full text-xs text-muted-foreground border border-white/10">
                {tag}
              </span>
            ))}
          </div>

          <button
            type="button"
            onClick={handleShare}
            className="flex items-center gap-2 px-4 py-2 bg-white/5 hover:bg-white/10 border border-white/10 rounded-lg transition-colors text-sm font-medium text-white"
          >
            <Share2 className="w-4 h-4" /> Share Article
          </button>
        </footer>

        <div className="mt-12 text-center">
          <Link to="/blog/" className="inline-flex items-center gap-2 text-primary hover:underline font-semibold">
            <ArrowLeft className="w-4 h-4" /> Back to All Guides
          </Link>
        </div>
      </article>

      <RelatedTools currentToolId="blog" category="PDF Management" />
    </div>
  );
}
