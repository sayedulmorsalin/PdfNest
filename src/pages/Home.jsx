import { useState, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { 
  Search, ArrowRight, ShieldCheck, Zap, 
  FileText, Merge, Scissors, FileDown, CheckCircle2, Lock, 
  Cpu, Layers, BookOpen, ChevronDown, ChevronUp,
  Presentation, UploadCloud, Sparkles, RotateCw, Stamp, FileImage, X
} from 'lucide-react';
import SEO, { buildFAQSchema } from '../components/SEO';
import { ALL_TOOLS, TOOL_CATEGORIES } from '../components/RelatedTools';
import blogPosts from '../data/blogPosts';
import { useFileTransfer } from '../context/FileTransferContext';

const faqs = [
  {
    q: 'Are my files uploaded to your servers when I use PdfNest?',
    a: 'No. PdfNest is engineered with a strict client-side architecture. All compression, PDF conversion, merging, splitting, rotation, and watermarking occur inside your browser memory using WebAssembly, Canvas APIs, and JavaScript. Your confidential files never leave your device.',
  },
  {
    q: 'Is PdfNest really 100% free with no hidden limits or watermarks?',
    a: 'Yes, completely free. There are no subscriptions, no trial periods, no email registration walls, and zero forced watermarks added to your downloaded files.',
  },
  {
    q: 'Can I compress large PowerPoint or Word files over 300MB?',
    a: 'Yes! Unlike cloud tools that enforce 25MB or 50MB limits and demand paid upgrades, PdfNest runs locally on your computer. You can compress heavy 100MB, 200MB, or 300MB+ decks directly in memory without server timeout errors.',
  },
  {
    q: 'Does converting PDF to Word preserve my headings and bullet points?',
    a: 'Yes. Our smart PDF parsing engine analyzes text geometry, font weights, and spacing to reconstruct real H1/H2 headings, bold styling, paragraph margins, and bulleted lists in the output .docx document.',
  },
  {
    q: 'Does PdfNest work on mobile devices?',
    a: 'Yes. Our responsive web application works seamlessly on iPhones, iPads, and Android smartphones directly through modern mobile browsers like Safari, Chrome, and Firefox.',
  },
];

function detectSmartToolsForFiles(fileList) {
  if (!fileList || fileList.length === 0) return [];
  const first = fileList[0];
  const ext = first.name.toLowerCase().split('.').pop();
  const type = first.type || '';

  if (type === 'application/pdf' || ext === 'pdf') {
    const ids = fileList.length > 1
      ? ['merge-pdf', 'compress-pdf']
      : ['compress-pdf', 'pdf-to-word', 'split-pdf', 'rotate-pdf', 'watermark-pdf', 'pdf-to-jpg', 'merge-pdf'];
    return ids.map((id) => ALL_TOOLS.find((t) => t.id === id)).filter(Boolean);
  }
  if (ext === 'pptx' || ext === 'ppsx' || type.includes('presentationml')) {
    return ['compress-pptx', 'pptx-to-pdf'].map((id) => ALL_TOOLS.find((t) => t.id === id)).filter(Boolean);
  }
  if (ext === 'docx' || ext === 'doc' || type.includes('wordprocessingml')) {
    return ['compress-docx', 'word-to-pdf'].map((id) => ALL_TOOLS.find((t) => t.id === id)).filter(Boolean);
  }
  if (type.startsWith('image/') || ['jpg', 'jpeg', 'png', 'webp'].includes(ext)) {
    return ['jpg-to-pdf', 'image-compressor'].map((id) => ALL_TOOLS.find((t) => t.id === id)).filter(Boolean);
  }
  return ['compress-pdf', 'merge-pdf', 'pdf-to-word', 'jpg-to-pdf'].map((id) => ALL_TOOLS.find((t) => t.id === id)).filter(Boolean);
}

export default function Home() {
  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState('All');
  const [openFaq, setOpenFaq] = useState(0);
  const [droppedFiles, setDroppedFiles] = useState([]);
  const [isHeroDragOver, setIsHeroDragOver] = useState(false);

  const navigate = useNavigate();
  const { setTransferredFiles } = useFileTransfer();

  const popularTools = useMemo(() => ALL_TOOLS.filter((t) => t.popular).slice(0, 6), []);

  const categoryCounts = useMemo(() => {
    const map = { All: ALL_TOOLS.length };
    ALL_TOOLS.forEach((t) => {
      map[t.category] = (map[t.category] || 0) + 1;
    });
    return map;
  }, []);

  const filteredTools = useMemo(() => {
    return ALL_TOOLS.filter((tool) => {
      const q = search.toLowerCase().trim();
      const matchesSearch =
        !q ||
        tool.name.toLowerCase().includes(q) ||
        tool.shortDescription.toLowerCase().includes(q) ||
        tool.category.toLowerCase().includes(q);
      const matchesCategory = activeCategory === 'All' || tool.category === activeCategory;
      return matchesSearch && matchesCategory;
    });
  }, [search, activeCategory]);

  const latestArticles = useMemo(() => blogPosts.slice(0, 3), []);

  const smartActions = useMemo(() => detectSmartToolsForFiles(droppedFiles), [droppedFiles]);

  const handleHeroFiles = (fileList) => {
    const valid = Array.from(fileList || []).filter((f) => f && f.size > 0);
    if (valid.length > 0) {
      setDroppedFiles(valid);
    }
  };

  const launchSmartTool = (path) => {
    if (droppedFiles.length > 0) {
      setTransferredFiles(droppedFiles);
    }
    navigate(path);
  };

  return (
    <div className="space-y-24">
      <SEO
        title="PdfNest — Free Online PDF Tools (No Uploads, No Limits)"
        description="Merge, compress, convert, rotate, watermark and edit PDFs, Word docs, images, and 300MB+ PPTX decks online. 100% client-side privacy — files never leave your device."
        keywords="free PDF editor, compress PDF, merge PDF, split PDF, rotate PDF, jpg to pdf, watermark pdf, PDF to Word, Word to PDF, compress DOCX, compress PPTX, pdfnest.shop"
        canonical="/"
        includeWebsite={true}
        schemas={[buildFAQSchema(faqs)]}
      />

      {/* ─── 1. HERO SECTION + SMART DROPZONE ────────────────────────────── */}
      <section className="relative -mx-4 px-4 pt-8 pb-12 sm:pt-12 sm:pb-16 rounded-3xl overflow-hidden saas-hero-mesh border border-white/10">
        <div className="absolute inset-0 saas-dot-grid opacity-45 pointer-events-none" />

        <div className="relative z-10 max-w-6xl mx-auto grid lg:grid-cols-12 gap-10 lg:gap-8 items-center">
          {/* Left Pitch */}
          <div className="lg:col-span-7 text-center lg:text-left space-y-6">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-primary/10 border border-primary/25 text-primary text-xs font-bold tracking-wide uppercase">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>100% Client-Side • Zero File Uploads</span>
            </div>

            <h1 className="text-4xl sm:text-5xl xl:text-6xl font-extrabold tracking-tight text-white leading-[1.1] font-display">
              Everything You Need to{' '}
              <span className="hero-gradient-text block sm:inline">
                Work With PDFs
              </span>
            </h1>

            <p className="text-muted-foreground text-base sm:text-lg max-w-2xl mx-auto lg:mx-0 leading-relaxed">
              Merge, compress, convert, rotate, watermark, and manage documents cleanly in your browser.
              No email sign-ups, no file size gates, and zero server storage.
            </p>

            {/* Primary & Secondary CTAs */}
            <div className="flex flex-wrap items-center justify-center lg:justify-start gap-3.5 pt-1">
              <Link
                to="/all-tools/"
                className="px-7 py-3.5 rounded-2xl bg-primary text-white font-bold text-sm sm:text-base hover:bg-primary/90 transition-all shadow-xl shadow-primary/25 flex items-center gap-2 group hover:-translate-y-0.5"
              >
                <span>Explore All {ALL_TOOLS.length} Tools</span>
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </Link>

              <Link
                to="/compress-pdf/"
                className="px-7 py-3.5 rounded-2xl border border-white/15 bg-white/[0.04] hover:bg-white/[0.08] text-white font-semibold text-sm sm:text-base transition-all hover:-translate-y-0.5"
              >
                Compress PDF Free
              </Link>
            </div>

            {/* Trust Guarantees */}
            <div className="pt-2 flex flex-wrap items-center justify-center lg:justify-start gap-x-6 gap-y-2.5 text-xs font-medium text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                Zero Server Storage
              </span>
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                Handles 300MB+ PPTX
              </span>
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                No Watermarks
              </span>
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                No Account Needed
              </span>
            </div>
          </div>

          {/* Right Interactive Smart Workspace Card */}
          <div className="lg:col-span-5">
            <div className="glass p-5 sm:p-6 rounded-3xl border border-white/15 shadow-2xl space-y-5">
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2 font-bold text-white">
                  <Sparkles className="w-4 h-4 text-primary" />
                  <span>Instant Smart Dropzone</span>
                </div>
                <span className="text-[11px] font-semibold text-emerald-400 bg-emerald-500/10 px-2.5 py-0.5 rounded-full">
                  Auto-Detects Format
                </span>
              </div>

              {droppedFiles.length === 0 ? (
                <label
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsHeroDragOver(false);
                    handleHeroFiles(e.dataTransfer.files);
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsHeroDragOver(true);
                  }}
                  onDragLeave={() => setIsHeroDragOver(false)}
                  className={`flex flex-col items-center justify-center p-7 border-2 border-dashed rounded-2xl cursor-pointer transition-all text-center group ${
                    isHeroDragOver
                      ? 'border-primary bg-primary/10 scale-[1.01]'
                      : 'border-white/20 hover:border-primary/60 hover:bg-primary/[0.03]'
                  }`}
                >
                  <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mb-3 group-hover:scale-110 transition-transform">
                    <UploadCloud className="w-6 h-6" />
                  </div>
                  <span className="text-sm font-bold text-white mb-1">
                    Drop a PDF, PPTX, DOCX, or Image
                  </span>
                  <span className="text-xs text-muted-foreground mb-3">
                    Or click to pick a file & launch straight into a tool
                  </span>
                  <div className="flex flex-wrap justify-center gap-1.5 text-[10px] font-semibold text-muted-foreground">
                    <span className="px-2 py-0.5 rounded bg-white/5 border border-white/10">.PDF</span>
                    <span className="px-2 py-0.5 rounded bg-white/5 border border-white/10">.PPTX</span>
                    <span className="px-2 py-0.5 rounded bg-white/5 border border-white/10">.DOCX</span>
                    <span className="px-2 py-0.5 rounded bg-white/5 border border-white/10">.JPG / .PNG</span>
                  </div>
                  <input
                    type="file"
                    multiple
                    accept=".pdf,.pptx,.ppsx,.docx,.doc,image/*"
                    onChange={(e) => { handleHeroFiles(e.target.files); e.target.value = ''; }}
                    className="hidden"
                  />
                </label>
              ) : (
                <div className="space-y-4">
                  <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-primary uppercase tracking-wider">
                        {droppedFiles.length} file{droppedFiles.length > 1 ? 's' : ''} ready
                      </div>
                      <div className="text-sm font-semibold text-white truncate">
                        {droppedFiles[0].name}
                        {droppedFiles.length > 1 ? ` (+${droppedFiles.length - 1} more)` : ''}
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        {(droppedFiles.reduce((acc, f) => acc + f.size, 0) / 1024 / 1024).toFixed(2)} MB total
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDroppedFiles([])}
                      aria-label="Clear selected files"
                      className="p-1.5 rounded-lg hover:bg-white/10 text-muted-foreground hover:text-white shrink-0"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="space-y-2">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                      Choose Action (Pre-loads File Automatically):
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {smartActions.map((tool) => {
                        const Icon = tool.icon;
                        return (
                          <button
                            type="button"
                            key={tool.id}
                            onClick={() => launchSmartTool(tool.path)}
                            className="flex items-center gap-2.5 p-2.5 rounded-xl border border-white/10 bg-white/[0.03] hover:border-primary/50 hover:bg-primary/5 text-left transition-all group"
                          >
                            <div className={`w-8 h-8 rounded-lg ${tool.bgColor} ${tool.color} flex items-center justify-center shrink-0`}>
                              <Icon className="w-4 h-4" />
                            </div>
                            <span className="text-xs font-bold text-white group-hover:text-primary truncate">
                              {tool.name}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* Quick 4 Shortcuts Below Dropzone */}
              <div className="pt-2 border-t border-white/10 grid grid-cols-4 gap-2 text-center">
                {[
                  { name: 'Merge', path: '/merge-pdf/', icon: Merge, color: 'text-rose-400 bg-rose-400/10' },
                  { name: 'Compress', path: '/compress-pdf/', icon: FileDown, color: 'text-amber-400 bg-amber-400/10' },
                  { name: 'PDF→Word', path: '/pdf-to-word/', icon: FileText, color: 'text-blue-400 bg-blue-400/10' },
                  { name: 'JPG→PDF', path: '/jpg-to-pdf/', icon: FileImage, color: 'text-emerald-400 bg-emerald-400/10' },
                ].map((q) => {
                  const QIcon = q.icon;
                  return (
                    <Link
                      key={q.path}
                      to={q.path}
                      className="p-2 rounded-xl hover:bg-white/5 transition-colors flex flex-col items-center gap-1.5 group"
                    >
                      <div className={`w-8 h-8 rounded-lg ${q.color} flex items-center justify-center group-hover:scale-110 transition-transform`}>
                        <QIcon className="w-4 h-4" />
                      </div>
                      <span className="text-[11px] font-semibold text-white">{q.name}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ─── 2. POPULAR PDF TOOLS ─────────────────────────────────────────── */}
      <section className="max-w-6xl mx-auto space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-primary text-xs font-bold uppercase tracking-wider mb-2">
              <Zap className="w-4 h-4 text-amber-400" />
              <span>Most Used Utilities</span>
            </div>
            <h2 className="text-3xl font-extrabold text-white font-display">Popular Document Tools</h2>
          </div>
          <Link
            to="/all-tools/"
            className="text-sm font-semibold text-primary hover:underline flex items-center gap-1.5 self-start sm:self-auto"
          >
            <span>View All {ALL_TOOLS.length} Tools</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {popularTools.map((tool) => {
            const Icon = tool.icon;
            return (
              <Link
                key={tool.id}
                to={tool.path}
                className="group glass-card p-6 rounded-2xl flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <div className={`w-12 h-12 rounded-xl ${tool.bgColor} ${tool.color} flex items-center justify-center group-hover:scale-110 transition-transform`}>
                      <Icon className="w-6 h-6" />
                    </div>
                    <span className="text-[11px] text-muted-foreground bg-white/5 border border-white/10 px-2.5 py-0.5 rounded-full font-semibold">
                      {tool.category}
                    </span>
                  </div>

                  <h3 className="text-lg font-bold text-white group-hover:text-primary transition-colors">
                    {tool.name}
                  </h3>
                  <p className="text-sm text-muted-foreground mt-2 line-clamp-2 leading-relaxed">
                    {tool.shortDescription}
                  </p>
                </div>

                <div className="pt-5 mt-5 border-t border-white/10 flex items-center justify-between text-xs text-muted-foreground">
                  <span className="font-mono text-[11px] bg-white/5 px-2 py-0.5 rounded font-medium">
                    Max: {tool.maxSize}
                  </span>
                  <span className="flex items-center gap-1 text-primary font-bold group-hover:translate-x-1 transition-transform">
                    Open Tool <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* ─── 3. BROWSE TOOLS BY CATEGORY WITH LIVE SEARCH ─────────────────── */}
      <section className="max-w-6xl mx-auto space-y-8">
        <div className="text-center space-y-3 max-w-2xl mx-auto">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 border border-primary/20 text-xs font-semibold text-primary">
            <Layers className="w-3.5 h-3.5" />
            <span>Complete {ALL_TOOLS.length}-Tool Suite</span>
          </div>
          <h2 className="text-3xl font-extrabold text-white font-display">Browse Tools by Category</h2>
          <p className="text-sm text-muted-foreground">
            Filter all verified PDF, Office, Image, and Developer utilities running locally in your browser.
          </p>
        </div>

        <div className="relative max-w-xl mx-auto">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <input
            type="text"
            aria-label="Search all online tools"
            placeholder="Search tools (e.g. Rotate, JPG to PDF, PPTX, Word, Watermark)..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-11 pr-4 py-3.5 rounded-2xl bg-white/[0.04] border border-white/10 focus:border-primary/60 text-white placeholder:text-muted-foreground text-sm outline-none transition-all shadow-sm"
          />
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-2 justify-start md:justify-center scrollbar-none">
          {TOOL_CATEGORIES.map((category) => (
            <button
              type="button"
              key={category}
              onClick={() => setActiveCategory(category)}
              className={`px-4 py-2 rounded-xl text-xs md:text-sm font-semibold whitespace-nowrap transition-all flex items-center gap-1.5 ${
                activeCategory === category
                  ? 'bg-primary text-white shadow-lg shadow-primary/25'
                  : 'glass-card text-muted-foreground hover:text-white'
              }`}
            >
              <span>{category}</span>
              <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${activeCategory === category ? 'bg-blue-900/60 text-white' : 'bg-white/5'}`}>
                {categoryCounts[category] || 0}
              </span>
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredTools.map((tool) => {
            const Icon = tool.icon;
            return (
              <Link
                key={tool.id}
                to={tool.path}
                className="group glass-card p-5 rounded-2xl flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <div className={`w-10 h-10 rounded-xl ${tool.bgColor} ${tool.color} flex items-center justify-center group-hover:scale-110 transition-transform`}>
                      <Icon className="w-5 h-5" />
                    </div>
                    <span className="text-[10px] text-muted-foreground bg-white/5 px-2.5 py-0.5 rounded-full font-semibold">
                      {tool.category}
                    </span>
                  </div>

                  <h3 className="font-bold text-white group-hover:text-primary transition-colors text-base">
                    {tool.name}
                  </h3>
                  <p className="text-xs text-muted-foreground mt-1.5 line-clamp-2 leading-relaxed">
                    {tool.shortDescription}
                  </p>
                </div>

                <div className="pt-4 mt-4 border-t border-white/10 flex items-center justify-between text-xs text-muted-foreground">
                  <span className="text-[11px] font-medium text-white/70">
                    {tool.supportedFormats?.slice(0, 3).join(', ')}
                  </span>
                  <span className="text-primary font-bold flex items-center gap-1 group-hover:translate-x-1 transition-transform">
                    Use Tool <ArrowRight className="w-3 h-3" />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* ─── 4. WHY CHOOSE PDFNEST? ────────────────────────────────────────── */}
      <section className="max-w-6xl mx-auto space-y-10">
        <div className="text-center space-y-3 max-w-2xl mx-auto">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-400 text-xs font-bold uppercase tracking-wider">
            <Lock className="w-3.5 h-3.5" />
            <span>Built Different</span>
          </div>
          <h2 className="text-3xl md:text-4xl font-extrabold text-white font-display">Why Choose PdfNest?</h2>
          <p className="text-sm text-muted-foreground leading-relaxed">
            Traditional cloud sites upload sensitive documents to remote servers. PdfNest executes completely inside your browser so your files stay yours.
          </p>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-5">
          {[
            {
              icon: ShieldCheck,
              color: 'bg-blue-500/10 text-blue-400',
              title: '100% Client-Side Privacy',
              desc: 'Contracts, invoices, resumes, and ID scans process directly in browser memory. Zero cloud uploads.',
            },
            {
              icon: Zap,
              color: 'bg-amber-500/10 text-amber-400',
              title: 'Large File Support (300MB+)',
              desc: 'Compressing heavy presentations or photo-rich PDFs? Process 300MB+ files without artificial server caps.',
            },
            {
              icon: Cpu,
              color: 'bg-purple-500/10 text-purple-400',
              title: 'Zero Upload Queues',
              desc: 'Powered by WebAssembly, PDF-lib, and HTML5 Canvas directly on your hardware for instant output.',
            },
            {
              icon: CheckCircle2,
              color: 'bg-emerald-500/10 text-emerald-400',
              title: 'Free & Clean Output',
              desc: 'No accounts, no paywalls, no daily task caps, and zero forced branding stamped onto your files.',
            },
          ].map((card) => {
            const CardIcon = card.icon;
            return (
              <div key={card.title} className="glass-card p-6 rounded-3xl space-y-4">
                <div className={`w-12 h-12 rounded-2xl ${card.color} flex items-center justify-center`}>
                  <CardIcon className="w-6 h-6" />
                </div>
                <h3 className="text-lg font-bold text-white">{card.title}</h3>
                <p className="text-xs text-muted-foreground leading-relaxed">{card.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* ─── 5. HOW PDFNEST WORKS ──────────────────────────────────────────── */}
      <section className="max-w-5xl mx-auto p-8 sm:p-12 rounded-3xl glass border border-white/10 space-y-10">
        <div className="text-center space-y-3">
          <h2 className="text-3xl font-extrabold text-white font-display">How PdfNest Works</h2>
          <p className="text-sm text-muted-foreground max-w-lg mx-auto">
            Three clean steps from raw document to ready-to-share file in seconds.
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-8">
          {[
            {
              step: '1',
              title: 'Select or Drop Your File',
              desc: 'Choose your PDF, Word document, PowerPoint deck, or JPG/PNG photos right from desktop or phone.',
            },
            {
              step: '2',
              title: 'Process Locally in Memory',
              desc: 'Your browser engine runs lossless reordering, page rotation, smart text extraction, or Level-9 media packing.',
            },
            {
              step: '3',
              title: 'Download Clean Result',
              desc: 'Save your final PDF, DOCX, PPTX, or image bundle cleanly — with your original source document untouched.',
            },
          ].map((item) => (
            <div key={item.step} className="space-y-3 text-center md:text-left">
              <div className="w-10 h-10 rounded-full bg-primary text-white font-extrabold flex items-center justify-center mx-auto md:mx-0 shadow-md shadow-primary/25">
                {item.step}
              </div>
              <h3 className="text-base font-bold text-white">{item.title}</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ─── 6. FEATURED TOOLS SPOTLIGHT ───────────────────────────────────── */}
      <section className="max-w-6xl mx-auto space-y-8">
        <div className="text-center space-y-2">
          <h2 className="text-3xl font-extrabold text-white font-display">Featured Powerhouse Tools</h2>
          <p className="text-sm text-muted-foreground max-w-xl mx-auto">
            Deep workflows designed to save hours on everyday office and academic tasks.
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          <div className="glass-card p-7 rounded-3xl flex flex-col justify-between space-y-6 border-orange-500/20">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="w-12 h-12 rounded-2xl bg-orange-500/10 text-orange-400 flex items-center justify-center">
                  <Presentation className="w-6 h-6" />
                </div>
                <span className="text-xs font-bold text-orange-400 bg-orange-500/10 px-3 py-1 rounded-full">
                  Up to 300MB+ Decks
                </span>
              </div>
              <h3 className="text-2xl font-extrabold text-white">PowerPoint PPTX Compressor</h3>
              <p className="text-sm text-muted-foreground leading-relaxed">
                Shrink bloated multi-hundred megabyte slide decks to under 25MB email limits without stripping animations, speaker notes, or sharp typography.
              </p>
            </div>
            <Link
              to="/compress-pptx/"
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-orange-700 text-white font-bold text-sm hover:bg-orange-800 transition-colors w-full sm:w-auto self-start"
            >
              <span>Compress PowerPoint Free</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="glass-card p-7 rounded-3xl flex flex-col justify-between space-y-6 border-indigo-500/20">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="w-12 h-12 rounded-2xl bg-indigo-500/10 text-indigo-400 flex items-center justify-center">
                  <RotateCw className="w-6 h-6" />
                </div>
                <span className="text-xs font-bold text-indigo-400 bg-indigo-500/10 px-3 py-1 rounded-full">
                  New Visual Grid Tools
                </span>
              </div>
              <h3 className="text-2xl font-extrabold text-white">Rotate, Watermark & Photos to PDF</h3>
              <p className="text-sm text-muted-foreground leading-relaxed">
                Turn sideways scans permanently with live thumbnails, stamp CONFIDENTIAL/page numbers, or bundle JPG/PNG receipts straight into clean PDFs.
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                <Link to="/rotate-pdf/" className="px-3.5 py-2 rounded-xl bg-primary/10 text-primary text-xs font-bold hover:bg-primary/20 transition-colors flex items-center gap-1.5">
                  <RotateCw className="w-3.5 h-3.5" /> Rotate PDF
                </Link>
                <Link to="/jpg-to-pdf/" className="px-3.5 py-2 rounded-xl bg-emerald-500/10 text-emerald-400 text-xs font-bold hover:bg-emerald-500/20 transition-colors flex items-center gap-1.5">
                  <FileImage className="w-3.5 h-3.5" /> JPG to PDF
                </Link>
                <Link to="/watermark-pdf/" className="px-3.5 py-2 rounded-xl bg-rose-500/10 text-rose-400 text-xs font-bold hover:bg-rose-500/20 transition-colors flex items-center gap-1.5">
                  <Stamp className="w-3.5 h-3.5" /> Watermark PDF
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ─── 7. LATEST HELPFUL ARTICLES ───────────────────────────────────── */}
      <section className="max-w-6xl mx-auto space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-primary text-xs font-bold uppercase tracking-wider mb-2">
              <BookOpen className="w-4 h-4 text-blue-400" />
              <span>Guides & Tutorials</span>
            </div>
            <h2 className="text-3xl font-extrabold text-white font-display">Latest Helpful Articles</h2>
          </div>
          <Link
            to="/blog/"
            className="text-sm font-semibold text-primary hover:underline flex items-center gap-1.5 self-start sm:self-auto"
          >
            <span>Read All {blogPosts.length} Guides</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="grid md:grid-cols-3 gap-6">
          {latestArticles.map((post) => (
            <Link
              key={post.slug}
              to={`/blog/${post.slug}/`}
              className="group glass-card rounded-2xl overflow-hidden flex flex-col justify-between"
            >
              <div>
                <div className="h-28 px-6 py-4 bg-gradient-to-br from-blue-500/15 via-indigo-500/10 to-purple-500/10 border-b border-white/10 flex flex-col justify-between">
                  <span className="self-start text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-primary/15 text-primary">
                    {post.category}
                  </span>
                  <span className="text-xs font-semibold text-muted-foreground">{post.readTime}</span>
                </div>
                <div className="p-6">
                  <h3 className="text-base font-bold text-white group-hover:text-primary transition-colors leading-snug">
                    {post.title}
                  </h3>
                  <p className="text-xs text-muted-foreground mt-2 line-clamp-3 leading-relaxed">
                    {post.metaDescription}
                  </p>
                </div>
              </div>

              <div className="px-6 py-4 border-t border-white/10 flex items-center justify-between text-xs text-primary font-bold">
                <span>Read Full Guide</span>
                <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* ─── 8. FAQ SECTION ────────────────────────────────────────────────── */}
      <section className="max-w-4xl mx-auto space-y-8">
        <div className="text-center space-y-3">
          <h2 className="text-3xl font-extrabold text-white font-display">Frequently Asked Questions</h2>
          <p className="text-sm text-muted-foreground max-w-lg mx-auto">
            Everything you need to know about our privacy-first browser architecture.
          </p>
        </div>

        <div className="space-y-3">
          {faqs.map((faq, index) => {
            const isOpen = openFaq === index;
            return (
              <div key={index} className="rounded-2xl glass-card overflow-hidden">
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : index)}
                  aria-expanded={isOpen}
                  className="w-full p-5 text-left flex items-center justify-between gap-4 font-semibold text-white text-base hover:text-primary transition-colors"
                >
                  <span>{faq.q}</span>
                  {isOpen ? (
                    <ChevronUp className="w-5 h-5 text-primary shrink-0" />
                  ) : (
                    <ChevronDown className="w-5 h-5 text-muted-foreground shrink-0" />
                  )}
                </button>
                {isOpen && (
                  <div className="px-5 pb-5 text-sm text-muted-foreground leading-relaxed border-t border-white/10 pt-3">
                    {faq.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* ─── 9. BOTTOM CTA BANNER ──────────────────────────────────────────── */}
      <section className="max-w-6xl mx-auto p-8 sm:p-12 rounded-3xl border border-primary/20 bg-gradient-to-r from-primary/[0.08] via-indigo-500/[0.05] to-rose-500/[0.06] text-center space-y-6">
        <h2 className="text-3xl sm:text-4xl font-extrabold text-white font-display">
          Ready to Work Faster and Keep Your Documents Private?
        </h2>
        <p className="text-muted-foreground text-sm sm:text-base max-w-xl mx-auto">
          No sign-ups, no desktop installs, and zero files sent to remote servers. Pick a tool and start immediately.
        </p>
        <div>
          <Link
            to="/all-tools/"
            className="inline-flex items-center gap-2 px-8 py-3.5 rounded-2xl bg-primary text-white font-bold text-sm hover:bg-primary/90 transition-all shadow-xl shadow-primary/25"
          >
            <span>Browse All {ALL_TOOLS.length} Free Tools</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </section>
    </div>
  );
}
