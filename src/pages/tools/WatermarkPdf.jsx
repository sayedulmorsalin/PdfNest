import { Stamp } from 'lucide-react';
import SEO, { buildSoftwareAppSchema, buildFAQSchema, buildBreadcrumbSchema } from '../../components/SEO';
import Breadcrumb from '../../components/Breadcrumb';
import FAQSection from '../../components/FAQSection';
import RelatedTools from '../../components/RelatedTools';
import WatermarkPdfTool from '../../components/pdf/WatermarkPdfTool';

const faqs = [
  {
    q: 'How do I add a text watermark or page numbers to a PDF for free?',
    a: 'Upload your PDF document, type your custom watermark stamp (e.g. CONFIDENTIAL or DRAFT), select angle, color, size, and opacity using the live page preview, and toggle Page Numbers if desired. Click Apply & Download PDF to save immediately.',
  },
  {
    q: 'Can I add only page numbers without a text watermark?',
    a: 'Yes! Simply clear the Watermark Text field and keep "Add Page Numbers (Page 1 of N)" checked to add clean centered pagination across every page.',
  },
  {
    q: 'Are my confidential PDF documents uploaded anywhere?',
    a: 'No. All stamping and pagination are written locally in your browser using pdf-lib. Legal agreements, financial drafts, and internal documents never leave your device.',
  },
  {
    q: 'Does adding a watermark degrade PDF quality?',
    a: 'No. PdfNest draws crisp vector typography directly onto each PDF page layer without rasterizing existing text or graphics.',
  },
];

const breadcrumbs = [
  { name: 'Home', path: '/' },
  { name: 'PDF Tools', path: '/pdf-editor/' },
  { name: 'Watermark PDF' },
];

export default function WatermarkPdf() {
  return (
    <div className="space-y-0">
      <SEO
        title="Add Watermark to PDF Free — Stamp Text & Page Numbers Online"
        description="Stamp text watermarks (CONFIDENTIAL, DRAFT) and clean footer page numbers onto PDF files online for free. Real-time preview & 100% browser-based privacy."
        canonical="/watermark-pdf/"
        keywords="watermark pdf, add watermark to pdf free, stamp pdf online, add page numbers to pdf, confidential pdf stamp"
        schemas={[
          buildSoftwareAppSchema({
            name: 'PdfNest PDF Watermark & Page Number Tool',
            description: 'Free client-side tool to add custom text watermarks and pagination stamps to PDF documents.',
            category: 'UtilityApplication',
            features: [
              'Custom diagonal, header, or center text stamps',
              'Live page watermark preview',
              'Optional footer Page X of Y numbering',
              '100% client-side privacy with zero uploads',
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
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-rose-400/10 border border-rose-400/20 text-rose-400 text-xs font-semibold tracking-wider uppercase mb-4">
              <Stamp className="w-3.5 h-3.5" />
              <span>PDF Security & Branding</span>
            </div>
            <h1 className="text-4xl md:text-5xl font-extrabold mb-4 text-white tracking-tight">
              Watermark & Number PDF Pages Free
            </h1>
            <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
              Protect drafts with custom text stamps or add clean footer page numbers to your documents
              with{' '}
              <strong className="text-white">zero server uploads</strong>.
            </p>
          </div>
        </div>
      </section>

      <section className="px-4 py-10 border-b border-white/5">
        <div className="max-w-5xl mx-auto">
          <WatermarkPdfTool />
        </div>
      </section>

      <FAQSection faqs={faqs} title="Watermark PDF — Frequently Asked Questions" />
      <RelatedTools currentToolId="watermark-pdf" category="PDF Security" />
    </div>
  );
}
