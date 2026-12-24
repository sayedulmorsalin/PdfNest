import { useState, useEffect, useRef } from 'react';
import { PDFDocument, degrees } from 'pdf-lib';
import { pdfjsLib, configurePdfWorker } from '../../utils/pdfWorker';
import {
  RotateCw, RotateCcw, Trash2, CheckCircle, AlertCircle,
  Loader, ShieldCheck, FileUp, RefreshCw, Download
} from 'lucide-react';
import { useFileTransfer } from '../../context/FileTransferContext';

function isPdfFile(f) {
  return f && f.size > 0 && (f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf'));
}

export default function RotatePdfTool() {
  const { consumeTransferredFiles } = useFileTransfer();
  const [file, setFile] = useState(null);
  const [pages, setPages] = useState([]); // [{ pageIndex, thumbUrl, rotation: 0|90|180|270, deleted: false }]
  const [status, setStatus] = useState({ type: null, message: '' });
  const [isDragOver, setIsDragOver] = useState(false);
  const [downloadInfo, setDownloadInfo] = useState(null);
  const fileBytesRef = useRef(null);

  useEffect(() => {
    return () => {
      if (downloadInfo?.url) URL.revokeObjectURL(downloadInfo.url);
    };
  }, [downloadInfo]);

  const loadPdfThumbnails = async (pdfFile) => {
    if (!isPdfFile(pdfFile)) {
      setStatus({ type: 'error', message: 'Please upload a valid non-empty PDF document (.pdf).' });
      return;
    }

    setFile(pdfFile);
    setPages([]);
    setDownloadInfo(null);
    setStatus({ type: 'loading', message: 'Rendering page previews locally...' });

    try {
      configurePdfWorker();
      const buffer = await pdfFile.arrayBuffer();
      fileBytesRef.current = buffer;
      const pdf = await pdfjsLib.getDocument({ data: buffer.slice(0) }).promise;
      const count = pdf.numPages;

      const maxPreview = Math.min(count, 60); // Render thumbnails up to 60 pages cleanly
      const rendered = [];

      for (let i = 1; i <= count; i++) {
        let thumbUrl = null;
        if (i <= maxPreview) {
          const page = await pdf.getPage(i);
          const viewport = page.getViewport({ scale: 0.7 });
          const canvas = document.createElement('canvas');
          canvas.width = viewport.width;
          canvas.height = viewport.height;
          const ctx = canvas.getContext('2d');
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          await page.render({ canvasContext: ctx, viewport }).promise;
          thumbUrl = canvas.toDataURL('image/jpeg', 0.88);
        }
        rendered.push({
          pageIndex: i - 1,
          thumbUrl,
          rotation: 0,
          deleted: false,
        });
      }

      setPages(rendered);
      setStatus({
        type: 'success',
        message: `Loaded ${count} page${count > 1 ? 's' : ''}. Rotate or remove pages below, then click Save PDF.`,
      });
    } catch (err) {
      console.error(err);
      setFile(null);
      setStatus({ type: 'error', message: `Unable to read PDF: ${err.message}` });
    }
  };

  useEffect(() => {
    const transferred = consumeTransferredFiles();
    if (transferred[0] && isPdfFile(transferred[0])) {
      loadPdfThumbnails(transferred[0]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const rotatePage = (idx, delta) => {
    setPages((prev) =>
      prev.map((p, i) => (i === idx ? { ...p, rotation: (p.rotation + delta + 360) % 360 } : p))
    );
  };

  const rotateAll = (delta) => {
    setPages((prev) => prev.map((p) => ({ ...p, rotation: (p.rotation + delta + 360) % 360 })));
  };

  const toggleDeletePage = (idx) => {
    setPages((prev) => prev.map((p, i) => (i === idx ? { ...p, deleted: !p.deleted } : p)));
  };

  const resetAll = () => {
    if (downloadInfo?.url) URL.revokeObjectURL(downloadInfo.url);
    setFile(null);
    setPages([]);
    setDownloadInfo(null);
    fileBytesRef.current = null;
    setStatus({ type: null, message: '' });
  };

  const handleSave = async () => {
    const kept = pages.filter((p) => !p.deleted);
    if (kept.length === 0) {
      setStatus({ type: 'error', message: 'You cannot save a PDF with all pages removed.' });
      return;
    }

    setStatus({ type: 'loading', message: 'Applying lossless page rotations & saving PDF...' });

    try {
      const srcDoc = await PDFDocument.load(fileBytesRef.current, { ignoreEncryption: true });
      const outDoc = await PDFDocument.create();
      const copied = await outDoc.copyPages(srcDoc, kept.map((p) => p.pageIndex));

      copied.forEach((copiedPage, i) => {
        const extra = kept[i].rotation;
        if (extra !== 0) {
          const currentAngle = copiedPage.getRotation().angle || 0;
          copiedPage.setRotation(degrees((currentAngle + extra) % 360));
        }
        outDoc.addPage(copiedPage);
      });

      const outBytes = await outDoc.save({ useObjectStreams: true });
      const blob = new Blob([outBytes], { type: 'application/pdf' });
      const outName = `rotated_${file.name}`;

      if (downloadInfo?.url) URL.revokeObjectURL(downloadInfo.url);
      const url = URL.createObjectURL(blob);
      setDownloadInfo({ url, name: outName });

      const link = document.createElement('a');
      link.href = url;
      link.download = outName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      setStatus({
        type: 'success',
        message: `Saved ${outName} with ${kept.length} page${kept.length > 1 ? 's' : ''} cleanly updated!`,
      });
    } catch (err) {
      console.error(err);
      setStatus({ type: 'error', message: `Failed to save rotated PDF: ${err.message}` });
    }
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
          onDrop={(e) => {
            e.preventDefault();
            setIsDragOver(false);
            loadPdfThumbnails(e.dataTransfer.files[0]);
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragOver(true);
          }}
          onDragLeave={() => setIsDragOver(false)}
        >
          <div className="w-14 h-14 rounded-2xl bg-indigo-500/10 text-indigo-400 flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
            <RotateCw className="w-7 h-7" />
          </div>
          <span className="text-lg font-bold text-white mb-1">Upload PDF to Rotate or Remove Pages</span>
          <span className="text-sm text-muted-foreground text-center max-w-md mb-4">
            Turn upside-down scans or individual pages permanently with live visual thumbnails.
          </span>
          <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] font-medium text-muted-foreground">
            <span className="px-2.5 py-1 rounded-full bg-white/5 border border-white/10">Format: .PDF</span>
            <span className="px-2.5 py-1 rounded-full bg-white/5 border border-white/10">Max Tested: 100 MB</span>
            <span className="px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center gap-1">
              <ShieldCheck className="w-3 h-3" /> Lossless & In-Browser
            </span>
          </div>
          <input type="file" accept=".pdf,application/pdf" onChange={(e) => { loadPdfThumbnails(e.target.files[0]); e.target.value = ''; }} className="hidden" />
        </label>
      ) : (
        <div className="space-y-6">
          {/* Global Toolbar */}
          <div className="p-4 rounded-2xl border border-white/10 bg-zinc-900 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => rotateAll(-90)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-white transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5 text-primary" /> Rotate All Left
              </button>
              <button
                onClick={() => rotateAll(90)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-white transition-colors"
              >
                <RotateCw className="w-3.5 h-3.5 text-primary" /> Rotate All Right
              </button>
              <button
                onClick={() => setPages((prev) => prev.map((p) => ({ ...p, rotation: 0, deleted: false })))}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-muted-foreground hover:text-white transition-colors"
              >
                Reset Pages
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={resetAll}
                className="text-xs text-red-400 hover:underline px-2 py-1 font-medium flex items-center gap-1"
              >
                <RefreshCw className="w-3.5 h-3.5" /> New File
              </button>
              {downloadInfo && (
                <a
                  href={downloadInfo.url}
                  download={downloadInfo.name}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 text-white text-xs font-bold hover:bg-emerald-600 transition-colors"
                >
                  <Download className="w-3.5 h-3.5" /> Download
                </a>
              )}
              <button
                onClick={handleSave}
                disabled={status.type === 'loading' || pages.length === 0}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary text-white text-xs sm:text-sm font-bold hover:bg-primary/90 disabled:opacity-50 transition-all shadow-lg shadow-primary/25 cursor-pointer"
              >
                <FileUp className="w-4 h-4" />
                <span>Save PDF</span>
              </button>
            </div>
          </div>

          {/* Page Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
            {pages.map((p, idx) => (
              <div
                key={p.pageIndex}
                className={`p-3 rounded-2xl border transition-all flex flex-col justify-between ${
                  p.deleted
                    ? 'border-red-500/30 bg-red-500/5 opacity-55'
                    : 'border-white/10 bg-white/[0.02]'
                }`}
              >
                <div className="relative h-44 flex items-center justify-center overflow-hidden rounded-xl bg-black/20 mb-3 p-2">
                  {p.thumbUrl ? (
                    <img
                      src={p.thumbUrl}
                      alt={`Page ${idx + 1}`}
                      style={{ transform: `rotate(${p.rotation}deg)` }}
                      className="max-h-36 max-w-full object-contain rounded shadow transition-transform duration-200 bg-white"
                    />
                  ) : (
                    <span className="text-xs font-semibold text-muted-foreground">Page {idx + 1}</span>
                  )}
                  {p.rotation !== 0 && !p.deleted && (
                    <span className="absolute top-2 right-2 text-[10px] font-bold bg-primary text-white px-2 py-0.5 rounded-full">
                      +{p.rotation}°
                    </span>
                  )}
                  {p.deleted && (
                    <span className="absolute inset-0 flex items-center justify-center bg-black/50 text-white text-xs font-bold">
                      Removed
                    </span>
                  )}
                </div>

                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-white">Page {idx + 1}</span>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => rotatePage(idx, -90)}
                      disabled={p.deleted}
                      title="Rotate 90° left"
                      aria-label={`Rotate page ${idx + 1} left`}
                      className="p-1.5 rounded-lg hover:bg-white/10 disabled:opacity-30 text-muted-foreground hover:text-white"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => rotatePage(idx, 90)}
                      disabled={p.deleted}
                      title="Rotate 90° right"
                      aria-label={`Rotate page ${idx + 1} right`}
                      className="p-1.5 rounded-lg hover:bg-white/10 disabled:opacity-30 text-muted-foreground hover:text-white"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => toggleDeletePage(idx)}
                      title={p.deleted ? 'Restore page' : 'Remove page'}
                      aria-label={`${p.deleted ? 'Restore' : 'Remove'} page ${idx + 1}`}
                      className={`p-1.5 rounded-lg transition-colors ${
                        p.deleted ? 'bg-emerald-500/20 text-emerald-400' : 'hover:bg-red-500/10 text-muted-foreground hover:text-red-400'
                      }`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
