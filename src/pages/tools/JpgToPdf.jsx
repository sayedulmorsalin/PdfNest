import { FileImage } from 'lucide-react';
import SEO, { buildSoftwareAppSchema, buildFAQSchema, buildBreadcrumbSchema } from '../../components/SEO';
import Breadcrumb from '../../components/Breadcrumb';
import FAQSection from '../../components/FAQSection';
import RelatedTools from '../../components/RelatedTools';
import JpgToPdfTool from '../../components/pdf/JpgToPdfTool';

const faqs = [
  {
    q: 'How do I convert JPG or PNG images into a PDF for free?',
    a: 'Upload one or multiple JPG, PNG, or WebP photos using the dropzone above. Drag/reorder your pages into the sequence you want, pick your paper size (A4, US Letter, or Fit to Image), and click Convert to PDF. Your PDF downloads instantly.',
  },
  {
    q: 'Can I combine multiple photos into a single PDF document?',
    a: 'Yes! You can add dozens of photos, receipts, scanned ID cards, or lecture notes at once, reorder pages freely, and bundle every image into one clean multi-page PDF.',
  },
  {
    q: 'Are my photos uploaded to external servers?',
    a: 'No. PdfNest converts images directly inside your web browser memory. Sensitive receipts, contracts, or personal photos never leave your phone or computer.',
  },
  {
    q: 'Will converting images to PDF reduce image clarity?',
    a: 'No. Choosing "Fit to Image" preserves full native resolution and exact proportions. Selecting A4 or Letter cleanly scales your photo to fit the page without distortion.',
  },
  {
    q: 'What image formats are supported?',
    a: 'You can mix and match JPG, JPEG, PNG, and WebP files inside the same conversion batch.',
  },
];

const breadcrumbs = [
  { name: 'Home', path: '/' },
  { name: 'PDF Tools', path: '/pdf-editor/' },
  { name: 'JPG to PDF' },
];

export default function JpgToPdf() {
  return (
    <div className="space-y-0">
      <SEO
        title="JPG to PDF Converter Free — Combine Images to PDF Online"
        description="Convert JPG, PNG, and WebP images to PDF online for free. Combine multiple photos into one PDF with A4, Letter, or auto-fit sizing. 100% private in-browser."
        canonical="/jpg-to-pdf/"
        keywords="jpg to pdf, image to pdf, png to pdf, convert jpg to pdf free, combine images into pdf, photos to pdf online"
        schemas={[
          buildSoftwareAppSchema({
            name: 'PdfNest JPG to PDF Converter',
            description: 'Free online client-side converter to turn JPG, PNG, and WebP images into structured PDF documents.',
            category: 'UtilityApplication',
            features: [
              'Multiple JPG, PNG, WebP images into one PDF',
              'Page size options (A4, Letter, Fit to Image)',
              'Custom orientation & borderless margins',
              '100% browser-based privacy',
              'No watermarks or file count limits',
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
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-400/10 border border-emerald-400/20 text-emerald-400 text-xs font-semibold tracking-wider uppercase mb-4">
              <FileImage className="w-3.5 h-3.5" />
              <span>Image to PDF</span>
            </div>
            <h1 className="text-4xl md:text-5xl font-extrabold mb-4 text-white tracking-tight">
              JPG to PDF Converter — Combine Photos Free
            </h1>
            <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
              Turn JPG, PNG, and WebP images into a clean, shareable PDF document in seconds.
              Reorder pages, set margins, and process{' '}
              <strong className="text-white">100% privately in your browser</strong>.
            </p>
          </div>
        </div>
      </section>

      <section className="px-4 py-10 border-b border-white/5">
        <div className="max-w-4xl mx-auto">
          <JpgToPdfTool />
        </div>
      </section>

      <section className="px-4 py-16 border-b border-white/5">
        <div className="max-w-4xl mx-auto space-y-8">
          <div>
            <h2 className="text-3xl font-bold mb-4 text-white">How to Convert JPG & PNG Images to PDF</h2>
            <p className="text-muted-foreground leading-relaxed">
              Need to bundle scanned homework pages, expense receipts, or passport documents into a single clean submission?
              PdfNest converts mixed image formats straight into standard PDFs with zero server transfers.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            {[
              { step: '1', title: 'Select Photos', desc: 'Drop your JPG, PNG, or WebP files into the workspace above.' },
              { step: '2', title: 'Reorder & Set Paper Size', desc: 'Arrange image order and pick Auto-Fit, A4, or Letter with custom margins.' },
              { step: '3', title: 'Instant PDF Download', desc: 'Click Convert to generate a lightweight, printable PDF right on your device.' },
            ].map((item) => (
              <div key={item.step} className="p-6 border border-white/10 rounded-2xl bg-white/[0.02]">
                <div className="w-9 h-9 rounded-full bg-emerald-400/20 text-emerald-400 flex items-center justify-center font-bold text-sm mb-3">
                  {item.step}
                </div>
                <h3 className="font-semibold text-white mb-2 text-base">{item.title}</h3>
                <p className="text-xs text-muted-foreground leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <FAQSection faqs={faqs} title="JPG to PDF — Frequently Asked Questions" />
      <RelatedTools currentToolId="jpg-to-pdf" category="PDF Conversion" />
    </div>
  );
}
