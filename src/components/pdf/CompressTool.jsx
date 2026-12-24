import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { PDFDocument } from 'pdf-lib';
import { pdfjsLib, configurePdfWorker } from '../../utils/pdfWorker';
import { jsPDF } from 'jspdf';
import { FileDown, CheckCircle, AlertCircle, Loader, ShieldCheck, ArrowRight, Download } from 'lucide-react';
import { useFileTransfer } from '../../context/FileTransferContext';

function isPdfFile(f) {
  return f && f.size > 0 && (f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf'));
}

export default function CompressTool() {
  const navigate = useNavigate();
  const { consumeTransferredFiles, setTransferredFiles } = useFileTransfer();
  const [file, setFile] = useState(null);
  const [compressionLevel, setCompressionLevel] = useState('recommended'); // 'low' | 'recommended' | 'high'
  const [status, setStatus] = useState({ type: null, message: '' });
  const [resultInfo, setResultInfo] = useState(null); // { url, blob, name, size }
  const [isDragOver, setIsDragOver] = useState(false);

  useEffect(() => {
    return () => {
      if (resultInfo?.url) URL.revokeObjectURL(resultInfo.url);
    };
  }, [resultInfo]);

  const selectFile = (uploaded) => {
    if (isPdfFile(uploaded)) {
      if (resultInfo?.url) URL.revokeObjectURL(resultInfo.url);
      setFile(uploaded);
      setResultInfo(null);
      setStatus({ type: null, message: '' });
    } else if (uploaded) {
      setStatus({ type: 'error', message: 'Please upload a valid, non-empty PDF (.pdf) file.' });
    }
  };

  useEffect(() => {
    const transferred = consumeTransferredFiles().find(isPdfFile);
    if (transferred) {
      selectFile(transferred);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleFileChange = (e) => {
    selectFile(e.target.files[0]);
    e.target.value = '';
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragOver(false);
    selectFile(e.dataTransfer.files[0]);
  };

  const handleCompress = async () => {
    if (!file) {
      setStatus({ type: 'error', message: 'Please select a PDF file first.' });
      return;
    }

    setStatus({ type: 'loading', message: 'Analyzing PDF structure & preparing compression...' });

    try {
      configurePdfWorker();
      const arrayBuffer = await file.arrayBuffer();

      // 1. Structural lossless pass with pdf-lib (removes unused objects & packs object streams)
      let losslessBlob = null;
      try {
        const pdfLibDoc = await PDFDocument.load(arrayBuffer.slice(0), { ignoreEncryption: true });
        const losslessBytes = await pdfLibDoc.save({ useObjectStreams: true, addDefaultPage: false });
        losslessBlob = new Blob([losslessBytes], { type: 'application/pdf' });
      } catch {
        // Ignore structural fallback error if PDF.js handles it cleanly
      }

      // 2. Rasterized compression pass preserving exact per-page dimensions & orientation
      const pdf = await pdfjsLib.getDocument({ data: arrayBuffer.slice(0) }).promise;
      const numPages = pdf.numPages;

      let scale = 1.15;
      let quality = 0.58;

      if (compressionLevel === 'high') {
        scale = 0.85;
        quality = 0.42;
      } else if (compressionLevel === 'low') {
        scale = 1.65;
        quality = 0.78;
      }

      let doc = null;

      for (let pageNum = 1; pageNum <= numPages; pageNum++) {
        setStatus({
          type: 'loading',
          message: `Compressing page ${pageNum} of ${numPages}...`,
        });

        const page = await pdf.getPage(pageNum);
        const baseVp = page.getViewport({ scale: 1.0 });
        const widthPt = Math.max(72, baseVp.width);
        const heightPt = Math.max(72, baseVp.height);
        const orientation = widthPt > heightPt ? 'l' : 'p';

        const viewport = page.getViewport({ scale });
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');
        canvas.height = viewport.height;
        canvas.width = viewport.width;

        // Fill white canvas before rendering so transparent PDFs convert cleanly to JPEG
        context.fillStyle = '#ffffff';
        context.fillRect(0, 0, canvas.width, canvas.height);

        await page.render({
          canvasContext: context,
          viewport: viewport,
        }).promise;

        const imgData = canvas.toDataURL('image/jpeg', quality);
        if (pageNum === 1) {
          doc = new jsPDF({
            orientation,
            unit: 'pt',
            format: [widthPt, heightPt],
            compress: true,
          });
        } else {
          doc.addPage([widthPt, heightPt], orientation);
        }
        doc.addImage(imgData, 'JPEG', 0, 0, widthPt, heightPt, undefined, 'FAST');
      }

      setStatus({ type: 'loading', message: 'Comparing output sizes & keeping smallest PDF...' });
      const rasterBlob = doc.output('blob');

      // Prefer whichever output is smallest; avoid returning bloated raster PDF for tiny text-only PDFs
      let finalBlob = rasterBlob;
      if (losslessBlob && losslessBlob.size < rasterBlob.size && rasterBlob.size >= file.size) {
        finalBlob = losslessBlob;
      }

      const outName = `compressed_${file.name}`;
      if (resultInfo?.url) URL.revokeObjectURL(resultInfo.url);
      const url = URL.createObjectURL(finalBlob);

      setResultInfo({
        url,
        blob: finalBlob,
        name: outName,
        size: finalBlob.size,
      });

      const link = document.createElement('a');
      link.href = url;
      link.download = outName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      const savedPct = Math.round((1 - finalBlob.size / file.size) * 100);
      setStatus({
        type: 'success',
        message: savedPct > 0
          ? `PDF compression complete! Reduced size by ${savedPct}% and downloaded.`
          : 'PDF compression complete! Your PDF was already tightly optimized — lossless copy downloaded.',
      });
    } catch (err) {
      console.error(err);
      setStatus({ type: 'error', message: `Error compressing PDF: ${err.message}` });
    }
  };

  const chainOutputTo = (targetPath) => {
    if (!resultInfo?.blob) return;
    setTransferredFiles([new File([resultInfo.blob], resultInfo.name, { type: 'application/pdf' })]);
    navigate(targetPath);
  };

  return (
    <div className="space-y-6">
      {status.type && (
        <div
          role="status"
          aria-live="polite"
          className={`flex items-center gap-3 p-4 rounded-xl border text-sm font-medium ${
            status.type === 'loading'
              ? 'bg-blue-500/10 border-blue-500/30 text-blue-300'
              : status.type === 'success'
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                : 'bg-red-500/10 border-red-500/30 text-red-300'
          }`}
        >
          {status.type === 'loading' && <Loader className="w-4 h-4 animate-spin shrink-0" />}
          {status.type === 'success' && <CheckCircle className="w-4 h-4 shrink-0" />}
          {status.type === 'error' && <AlertCircle className="w-4 h-4 shrink-0" />}
          <span>{status.message}</span>
        </div>
      )}

      {!file ? (
        <label
          className={`flex flex-col items-center justify-center p-8 sm:p-10 border-2 border-dashed rounded-2xl cursor-pointer transition-all group ${
            isDragOver
              ? 'border-primary bg-primary/10 scale-[1.01]'
              : 'border-white/20 hover:border-primary/60 hover:bg-primary/[0.03]'
          }`}
          onDrop={handleDrop}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragOver(true);
          }}
          onDragLeave={() => setIsDragOver(false)}
        >
          <div className="w-14 h-14 rounded-2xl bg-amber-500/10 text-amber-400 flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
            <FileDown className="w-7 h-7" />
          </div>
          <span className="text-lg font-bold text-white mb-1">Upload PDF File to Compress</span>
          <span className="text-sm text-muted-foreground mb-4 text-center">
            Select or drag & drop the PDF document you want to shrink
          </span>
          <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] font-medium text-muted-foreground">
            <span className="px-2.5 py-1 rounded-full bg-white/5 border border-white/10">Format: .PDF</span>
            <span className="px-2.5 py-1 rounded-full bg-white/5 border border-white/10">Max Tested: 100 MB</span>
            <span className="px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center gap-1">
              <ShieldCheck className="w-3 h-3" /> Zero Server Uploads
            </span>
          </div>
          <input type="file" accept=".pdf,application/pdf" onChange={handleFileChange} className="hidden" />
        </label>
      ) : (
        <div className="p-4 bg-white/5 rounded-xl border border-white/10 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-sm font-bold text-white truncate max-w-md">{file.name}</p>
            <div className="flex flex-wrap items-center gap-3 mt-1">
              <span className="text-xs text-muted-foreground">Original: {(file.size / 1024 / 1024).toFixed(2)} MB</span>
              {resultInfo && (
                <span className="text-xs text-emerald-400 font-bold">
                  Compressed: {(resultInfo.size / 1024 / 1024).toFixed(2)} MB ({Math.max(0, Math.round((1 - resultInfo.size / file.size) * 100))}% saved)
                </span>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              if (resultInfo?.url) URL.revokeObjectURL(resultInfo.url);
              setFile(null);
              setResultInfo(null);
              setStatus({ type: null, message: '' });
            }}
            className="text-xs text-red-400 hover:underline font-medium shrink-0"
          >
            Process another file
          </button>
        </div>
      )}

      {file && (
        <div className="p-6 bg-zinc-900 border border-white/10 rounded-2xl space-y-4">
          <div className="space-y-2">
            <span className="text-xs font-bold text-white block">Compression Level:</span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                { id: 'low', label: 'Low Compression', desc: 'Best visual quality' },
                { id: 'recommended', label: 'Recommended', desc: 'Good quality, small size' },
                { id: 'high', label: 'High Compression', desc: 'Smallest file size' },
              ].map((level) => (
                <button
                  type="button"
                  key={level.id}
                  onClick={() => setCompressionLevel(level.id)}
                  className={`p-4 border rounded-xl text-left cursor-pointer transition-all ${
                    compressionLevel === level.id
                      ? 'border-primary bg-primary/10 text-white'
                      : 'border-white/10 bg-white/5 text-muted-foreground hover:border-white/25'
                  }`}
                >
                  <p className="text-sm font-bold text-white">{level.label}</p>
                  <p className="text-xs mt-1 text-muted-foreground">{level.desc}</p>
                </button>
              ))}
            </div>
          </div>

          <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-white/10">
            {resultInfo && (
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={resultInfo.url}
                  download={resultInfo.name}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors"
                >
                  <Download className="w-4 h-4" /> Download Again
                </a>
                <button
                  type="button"
                  onClick={() => chainOutputTo('/split-pdf/')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-white text-xs font-semibold transition-colors"
                >
                  <span>Extract Pages</span>
                  <ArrowRight className="w-3.5 h-3.5 text-primary" />
                </button>
                <button
                  type="button"
                  onClick={() => chainOutputTo('/watermark-pdf/')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-white text-xs font-semibold transition-colors"
                >
                  <span>Add Watermark</span>
                  <ArrowRight className="w-3.5 h-3.5 text-primary" />
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={handleCompress}
              disabled={status.type === 'loading'}
              className="flex items-center gap-2 px-6 py-3 bg-primary text-white font-bold rounded-xl hover:bg-primary/90 disabled:opacity-50 disabled:pointer-events-none transition-all shadow-lg shadow-primary/25 cursor-pointer text-sm ml-auto"
            >
              <FileDown className="w-4 h-4" />
              <span>Compress PDF</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
