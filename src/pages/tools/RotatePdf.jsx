import { RotateCw } from 'lucide-react';
import SEO, { buildSoftwareAppSchema, buildFAQSchema, buildBreadcrumbSchema } from '../../components/SEO';
import Breadcrumb from '../../components/Breadcrumb';
import FAQSection from '../../components/FAQSection';
import RelatedTools from '../../components/RelatedTools';
import RotatePdfTool from '../../components/pdf/RotatePdfTool';

const faqs = [
  {
    q: 'How do I permanently rotate PDF pages online?',
    a: 'Upload your PDF file, rotate individual pages or all pages 90° or 180° using live thumbnail previews, and click Save PDF. The rotation is written directly into the PDF page metadata so it stays permanently oriented on every viewer.',
  },
  {
    q: 'Does rotating a PDF reduce quality or blur text?',
    a: 'No. Rotating PDF pages is 100% lossless because PdfNest adjusts the PDF coordinate matrix rather than re-rendering or rasterizing fonts and images.',
  },
  {
    q: 'Can I also delete unwanted pages while rotating?',
    a: 'Yes. Every page card has a remove button so you can fix sideways scans and strip blank cover pages in a single export.',
  },
  {
    q: 'Is my PDF safe when rotated on PdfNest?',
    a: 'Completely safe. PdfNest renders page thumbnails and updates your PDF purely in your browser using client-side WebAssembly and JavaScript — no file ever touches a remote server.',
  },
];

const breadcrumbs = [
  { name: 'Home', path: '/' },
  { name: 'PDF Tools', path: '/pdf-editor/' },
  { name: 'Rotate PDF' },
];

export default function RotatePdf() {
  return (
    <div className="space-y-0">
      <SEO
        title="Rotate PDF Online Free — Permanently Turn & Save PDF Pages"
        description="Rotate sideways or upside-down PDF pages online for free. Preview every page, rotate 90°/180° individually or all at once, and save permanently in-browser."
        canonical="/rotate-pdf/"
        keywords="rotate pdf, rotate pdf online free, rotate pdf permanently, turn pdf pages, remove pdf pages"
        schemas={[
          buildSoftwareAppSchema({
            name: 'PdfNest Rotate PDF',
            description: 'Free client-side tool to rotate individual or all PDF pages permanently with visual previews.',
            category: 'UtilityApplication',
            features: [
              'Live per-page visual thumbnails',
              'Rotate individual or all pages 90° / 180° / 270°',
              'Delete unwanted pages cleanly',
              '100% lossless vector output',
              'Zero server uploads',
            ],
          }),
          buildFAQSchema(faqs),
          buildBreadcrumbSchema(breadcrumbs),
        ]}
      />

      <section className="px-4 py-12 md:py-16 border-b border-white/5">
        <div className="max-w-4xl mx-auto">
          <Breadcrumb items={breadcrumbs} />
          <div className="text-center">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-400/10 border border-indigo-400/20 text-indigo-400 text-xs font-semibold tracking-wider uppercase mb-4">
              <RotateCw className="w-3.5 h-3.5" />
              <span>PDF Page Rotation</span>
            </div>
            <h1 className="text-4xl md:text-5xl font-extrabold mb-4 text-white tracking-tight">
              Rotate PDF Pages Online — Free & Lossless
            </h1>
            <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
              Fix upside-down scans or sideways landscape charts permanently in seconds.
              Everything processes{' '}
              <strong className="text-white">locally in your browser</strong> with crisp page previews.
            </p>
          </div>
        </div>
      </section>

      <section className="px-4 py-10 border-b border-white/5">
        <div className="max-w-5xl mx-auto">
          <RotatePdfTool />
        </div>
      </section>

      <section className="px-4 py-16 border-b border-white/5">
        <div className="max-w-4xl mx-auto grid md:grid-cols-3 gap-6">
          {[
            { step: '1', title: 'Upload Your PDF', desc: 'Load your PDF to inspect every page inside a clean visual grid.' },
            { step: '2', title: 'Rotate Any Page', desc: 'Rotate single sideways pages or turn the entire document left/right with one click.' },
            { step: '3', title: 'Save Permanently', desc: 'Export a lossless PDF whose page orientation stays fixed on every phone and computer.' },
          ].map((item) => (
            <div key={item.step} className="p-6 border border-white/10 rounded-2xl bg-white/[0.02]">
              <div className="w-9 h-9 rounded-full bg-indigo-400/20 text-indigo-400 flex items-center justify-center font-bold text-sm mb-3">
                {item.step}
              </div>
              <h3 className="font-semibold text-white mb-2 text-base">{item.title}</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      <FAQSection faqs={faqs} title="Rotate PDF — Frequently Asked Questions" />
      <RelatedTools currentToolId="rotate-pdf" category="PDF Editing" />
    </div>
  );
}
