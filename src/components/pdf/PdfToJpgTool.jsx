import { useState, useEffect } from 'react';
import { pdfjsLib, configurePdfWorker } from '../../utils/pdfWorker';
import { Image, CheckCircle, AlertCircle, Loader, ShieldCheck, Download } from 'lucide-react';
import { useFileTransfer } from '../../context/FileTransferContext';

function isPdfFile(f) {
  return f && f.size > 0 && (f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf'));
}

export default function PdfToJpgTool({ defaultFormat = 'jpeg' }) {
  const { consumeTransferredFiles } = useFileTransfer();
  const [file, setFile] = useState(null);
  const [format, setFormat] = useState(defaultFormat); // 'jpeg' | 'png'
  const [scale, setScale] = useState(3.0); // 2.0 (144 DPI) | 3.0 (216 DPI HD) | 4.0 (288 DPI Ultra)
  const [status, setStatus] = useState({ type: null, message: '' });
  const [downloadInfo, setDownloadInfo] = useState(null);
  const [pagePreviews, setPagePreviews] = useState([]); // [{ pageNum, url, name }]

  useEffect(() => {
    return () => {
      if (downloadInfo?.url) URL.revokeObjectURL(downloadInfo.url);
    };
  }, [downloadInfo]);

  const selectFile = (uploaded) => {
    if (isPdfFile(uploaded)) {
      if (downloadInfo?.url) URL.revokeObjectURL(downloadInfo.url);
      setDownloadInfo(null);
      setPagePreviews([]);
      setFile(uploaded);
      setStatus({ type: null, message: '' });
    } else if (uploaded) {
      setStatus({ type: 'error', message: 'Please select a valid, non-empty PDF (.pdf) file.' });
    }
  };

  useEffect(() => {
    const transferred = consumeTransferredFiles().find(isPdfFile);
    if (transferred) selectFile(transferred);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleFileChange = (e) => {
    selectFile(e.target.files[0]);
    e.target.value = '';
  };

  const handleDrop = (e) => {
    e.preventDefault();
    selectFile(e.dataTransfer.files[0]);
  };

  const handleConvert = async () => {
    if (!file) {
      setStatus({ type: 'error', message: 'Please select a PDF file first.' });
      return;
    }

    setStatus({ type: 'loading', message: 'Loading PDF document...' });

    try {
      // Configure PDF.js worker
      configurePdfWorker();

      const arrayBuffer = await file.arrayBuffer();
      const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
      const numPages = pdf.numPages;

      setStatus({ type: 'loading', message: `Converting ${numPages} pages...` });

      const JSZip = (await import('jszip')).default;
      const zip = new JSZip();
      const previews = [];

      for (let pageNum = 1; pageNum <= numPages; pageNum++) {
        setStatus({
          type: 'loading',
          message: `Rendering page ${pageNum} of ${numPages} (${Math.round(scale * 72)} DPI)...`
        });

        const page = await pdf.getPage(pageNum);
        const viewport = page.getViewport({ scale });

        // Render page to white-backed high-DPI canvas
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');
        canvas.height = viewport.height;
        canvas.width = viewport.width;
        context.imageSmoothingEnabled = true;
        context.imageSmoothingQuality = 'high';
        context.fillStyle = '#ffffff';
        context.fillRect(0, 0, canvas.width, canvas.height);

        await page.render({
          canvasContext: context,
          viewport: viewport
        }).promise;

        const mimeType = format === 'png' ? 'image/png' : 'image/jpeg';
        const fileExt = format === 'png' ? 'png' : 'jpg';
        const dataUrl = canvas.toDataURL(mimeType, 0.96);

        const base64Data = dataUrl.split(',')[1];
        const fileName = `page_${pageNum}.${fileExt}`;
        zip.file(fileName, base64Data, { base64: true });
        if (pageNum <= 12) {
          previews.push({ pageNum, url: dataUrl, name: fileName });
        }
      }

      setStatus({ type: 'loading', message: 'Creating ZIP archive...' });
      const zipBlob = await zip.generateAsync({ type: 'blob' });
      const outName = `${file.name.replace(/\.pdf$/i, '')}_images.zip`;
      if (downloadInfo?.url) URL.revokeObjectURL(downloadInfo.url);
      const url = URL.createObjectURL(zipBlob);
      setDownloadInfo({ url, name: outName, size: zipBlob.size });
      setPagePreviews(previews);

      const link = document.createElement('a');
      link.href = url;
      link.download = outName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      setStatus({ type: 'success', message: `Successfully converted ${numPages} pages to ${Math.round(scale * 72)} DPI images!` });
    } catch (err) {
      console.error(err);
      setStatus({ type: 'error', message: `❌ Error converting PDF: ${err.message}` });
    }
  };

  return (
    <div className="space-y-6">
      {status.type && (
        <div className={`flex items-center gap-3 p-4 rounded-lg border text-sm ${
          status.type === 'loading' ? 'bg-blue-500/10 border-blue-500/30 text-blue-300' :
          status.type === 'success' ? 'bg-green-500/10 border-green-500/30 text-green-300' :
          'bg-red-500/10 border-red-500/30 text-red-300'
        }`}>
          {status.type === 'loading' && <Loader className="w-4 h-4 animate-spin shrink-0" />}
          {status.type === 'success' && <CheckCircle className="w-4 h-4 shrink-0" />}
          {status.type === 'error' && <AlertCircle className="w-4 h-4 shrink-0" />}
          <span>{status.message}</span>
        </div>
      )}

      {/* Upload Zone */}
      {!file ? (
        <label
          className="flex flex-col items-center justify-center p-8 sm:p-10 border-2 border-dashed border-white/20 rounded-2xl cursor-pointer hover:border-primary/60 hover:bg-primary/[0.03] transition-all group"
          onDrop={handleDrop}
          onDragOver={e => e.preventDefault()}
        >
          <div className="w-14 h-14 rounded-2xl bg-teal-500/10 text-teal-400 flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
            <Image className="w-7 h-7" />
          </div>
          <span className="text-lg font-bold text-white mb-1">Upload PDF File</span>
          <span className="text-sm text-muted-foreground mb-4">Select or drag & drop PDF to extract pages as high-res images</span>
          <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] font-medium text-muted-foreground">
            <span className="px-2.5 py-1 rounded-full bg-white/5 border border-white/10">Format: .PDF</span>
            <span className="px-2.5 py-1 rounded-full bg-white/5 border border-white/10">Max Tested: 100 MB</span>
            <span className="px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center gap-1">
              <ShieldCheck className="w-3 h-3" /> Zero Uploads
            </span>
          </div>
          <input type="file" accept=".pdf,application/pdf" onChange={handleFileChange} className="hidden" />
        </label>
      ) : (
        <div className="p-4 bg-white/5 rounded-xl border border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="text-2xl">📄</span>
            <div>
              <p className="text-sm font-semibold text-white truncate max-w-md">{file.name}</p>
              <p className="text-xs text-muted-foreground">{(file.size / 1024 / 1024).toFixed(2)} MB</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              if (downloadInfo?.url) URL.revokeObjectURL(downloadInfo.url);
              setDownloadInfo(null);
              setFile(null);
              setStatus({ type: null, message: '' });
            }}
            className="text-xs text-red-400 hover:underline font-medium"
          >
            Process another file
          </button>
        </div>
      )}

      {file && (
        <div className="p-6 bg-zinc-900 border border-white/10 rounded-xl space-y-5">
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-xs font-semibold text-white block">Output Format:</label>
              <div className="flex flex-col gap-2">
                <label className="flex items-center gap-2 text-sm text-white cursor-pointer">
                  <input
                    type="radio"
                    name="imageFormat"
                    checked={format === 'jpeg'}
                    onChange={() => setFormat('jpeg')}
                    className="accent-primary"
                  />
                  JPEG (96% High Quality, compact ZIP)
                </label>
                <label className="flex items-center gap-2 text-sm text-white cursor-pointer">
                  <input
                    type="radio"
                    name="imageFormat"
                    checked={format === 'png'}
                    onChange={() => setFormat('png')}
                    className="accent-primary"
                  />
                  PNG (Lossless sharp text & graphics)
                </label>
              </div>
            </div>

            <div className="space-y-2">
              <label htmlFor="pdf-dpi-select" className="text-xs font-semibold text-white block">Resolution / Crispness:</label>
              <select
                id="pdf-dpi-select"
                value={scale}
                onChange={(e) => setScale(Number(e.target.value))}
                className="w-full rounded-xl px-3 py-2.5 text-sm border border-white/10 bg-white/5 text-white outline-none focus:border-primary"
              >
                <option value={2.0}>Standard HD (144 DPI — Fastest)</option>
                <option value={3.0}>High Print Quality (216 DPI — Recommended)</option>
                <option value={4.0}>Ultra Crisp (288 DPI — Razor Sharp)</option>
              </select>
            </div>
          </div>

          <div className="pt-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
            {downloadInfo && (
              <a
                href={downloadInfo.url}
                download={downloadInfo.name}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>Download All ZIP ({(downloadInfo.size / 1024).toFixed(0)} KB)</span>
              </a>
            )}
            <button
              type="button"
              onClick={handleConvert}
              disabled={status.type === 'loading'}
              className="flex items-center gap-2 px-6 py-3 bg-primary text-primary-foreground font-semibold rounded-xl hover:bg-primary/90 disabled:opacity-50 disabled:pointer-events-none transition-all shadow-lg shadow-primary/20 cursor-pointer text-sm ml-auto"
            >
              <Image className="w-4 h-4" />
              Convert PDF to Images
            </button>
          </div>

          {pagePreviews.length > 0 && (
            <div className="pt-4 border-t border-white/10 space-y-3">
              <p className="text-xs font-bold text-white uppercase tracking-wider">
                Rendered Pages (Click to Download Individually):
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                {pagePreviews.map((p) => (
                  <a
                    key={p.pageNum}
                    href={p.url}
                    download={p.name}
                    className="p-2.5 rounded-xl border border-white/10 bg-white/5 hover:border-primary/60 transition-all group text-center space-y-2"
                  >
                    <img src={p.url} alt={`Page ${p.pageNum}`} className="w-full h-28 object-contain rounded bg-white" />
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-primary group-hover:underline">
                      <Download className="w-3 h-3" /> {p.name}
                    </span>
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
