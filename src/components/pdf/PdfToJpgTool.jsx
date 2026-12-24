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
  const [status, setStatus] = useState({ type: null, message: '' });
  const [downloadInfo, setDownloadInfo] = useState(null);

  useEffect(() => {
    return () => {
      if (downloadInfo?.url) URL.revokeObjectURL(downloadInfo.url);
    };
  }, [downloadInfo]);

  const selectFile = (uploaded) => {
    if (isPdfFile(uploaded)) {
      if (downloadInfo?.url) URL.revokeObjectURL(downloadInfo.url);
      setDownloadInfo(null);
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

      for (let pageNum = 1; pageNum <= numPages; pageNum++) {
        setStatus({
          type: 'loading',
          message: `Rendering page ${pageNum} of ${numPages}...`
        });

        const page = await pdf.getPage(pageNum);
        const scale = 2.0; // Render at 2x scale for higher quality images
        const viewport = page.getViewport({ scale });

        // Render page to white-backed canvas so transparent PDFs never become black in JPEG
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');
        canvas.height = viewport.height;
        canvas.width = viewport.width;
        context.fillStyle = '#ffffff';
        context.fillRect(0, 0, canvas.width, canvas.height);

        await page.render({
          canvasContext: context,
          viewport: viewport
        }).promise;

        const mimeType = format === 'png' ? 'image/png' : 'image/jpeg';
        const fileExt = format === 'png' ? 'png' : 'jpg';
        const dataUrl = canvas.toDataURL(mimeType, 0.92);
        
        // Extract base64 content
        const base64Data = dataUrl.split(',')[1];
        zip.file(`page_${pageNum}.${fileExt}`, base64Data, { base64: true });
      }

      setStatus({ type: 'loading', message: 'Creating ZIP archive...' });
      const zipBlob = await zip.generateAsync({ type: 'blob' });
      const outName = `${file.name.replace(/\.pdf$/i, '')}_images.zip`;
      if (downloadInfo?.url) URL.revokeObjectURL(downloadInfo.url);
      const url = URL.createObjectURL(zipBlob);
      setDownloadInfo({ url, name: outName, size: zipBlob.size });

      const link = document.createElement('a');
      link.href = url;
      link.download = outName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      setStatus({ type: 'success', message: `Successfully converted ${numPages} pages to images (packaged in ZIP)!` });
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
        <div className="p-6 bg-zinc-900 border border-white/10 rounded-xl space-y-4">
          <div className="space-y-2">
            <label className="text-xs font-semibold text-white block">Output Format:</label>
            <div className="flex gap-4">
              <label className="flex items-center gap-2 text-sm text-white cursor-pointer">
                <input
                  type="radio"
                  name="imageFormat"
                  checked={format === 'jpeg'}
                  onChange={() => setFormat('jpeg')}
                  className="accent-primary"
                />
                JPEG (Standard resolution, smaller ZIP size)
              </label>
              <label className="flex items-center gap-2 text-sm text-white cursor-pointer">
                <input
                  type="radio"
                  name="imageFormat"
                  checked={format === 'png'}
                  onChange={() => setFormat('png')}
                  className="accent-primary"
                />
                PNG (Lossless quality, larger ZIP size)
              </label>
            </div>
          </div>

          <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
            {downloadInfo && (
              <a
                href={downloadInfo.url}
                download={downloadInfo.name}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>Download {downloadInfo.name} ({(downloadInfo.size / 1024).toFixed(0)} KB)</span>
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
        </div>
      )}
    </div>
  );
}
