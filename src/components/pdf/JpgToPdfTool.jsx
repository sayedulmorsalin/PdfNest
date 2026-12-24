import { useState, useEffect, useRef } from 'react';
import { jsPDF } from 'jspdf';
import {
  FileImage, FileUp, ArrowUp, ArrowDown, Trash2, CheckCircle,
  AlertCircle, Loader, ShieldCheck, RefreshCw, Download
} from 'lucide-react';
import { useFileTransfer } from '../../context/FileTransferContext';

const SUPPORTED_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];

function isValidImageFile(file) {
  if (!file || file.size === 0) return false;
  const lower = file.name.toLowerCase();
  return (
    SUPPORTED_TYPES.includes(file.type) ||
    /\.(jpe?g|png|webp)$/i.test(lower)
  );
}

async function decodeImageForPdf(file, fallbackUrl) {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() };
    } catch {
      // Fallback below
    }
  }
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ source: img, width: img.naturalWidth, height: img.naturalHeight, close: () => {} });
    img.onerror = () => reject(new Error('Could not decode image file.'));
    img.src = fallbackUrl;
  });
}

export default function JpgToPdfTool() {
  const { consumeTransferredFiles } = useFileTransfer();
  const [items, setItems] = useState([]); // [{ id, file, previewUrl, name, size }]
  const [pageSize, setPageSize] = useState('fit'); // 'fit' | 'a4' | 'letter'
  const [orientation, setOrientation] = useState('auto'); // 'auto' | 'portrait' | 'landscape'
  const [margin, setMargin] = useState('small'); // 'none' | 'small' | 'medium'
  const [jpegQuality, setJpegQuality] = useState(0.96); // 0.96 Ultra High | 0.88 Balanced | 0.75 Compact
  const [status, setStatus] = useState({ type: null, message: '' });
  const [isDragOver, setIsDragOver] = useState(false);
  const [downloadInfo, setDownloadInfo] = useState(null);
  const itemsRef = useRef([]);

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  // Cleanup preview object URLs & download URL on unmount
  useEffect(() => {
    return () => {
      itemsRef.current.forEach((it) => URL.revokeObjectURL(it.previewUrl));
    };
  }, []);

  useEffect(() => {
    return () => {
      if (downloadInfo?.url) URL.revokeObjectURL(downloadInfo.url);
    };
  }, [downloadInfo]);

  const addFiles = (fileList) => {
    const incoming = Array.from(fileList || []);
    const valid = incoming.filter(isValidImageFile);
    if (valid.length === 0) {
      setStatus({ type: 'error', message: 'Please upload non-empty JPG, PNG, or WebP images.' });
      return;
    }
    const mapped = valid.map((file, i) => ({
      id: `${Date.now()}-${i}-${Math.random().toString(36).slice(2, 7)}`,
      file,
      previewUrl: URL.createObjectURL(file),
      name: file.name,
      size: file.size,
    }));
    setItems((prev) => [...prev, ...mapped]);
    setStatus({ type: null, message: '' });
    if (valid.length < incoming.length) {
      setStatus({
        type: 'error',
        message: `Added ${valid.length} valid image(s). Some unsupported or empty files were skipped.`,
      });
    }
  };

  // Pre-load transferred images from Homepage Hero Smart Dropzone
  useEffect(() => {
    const transferred = consumeTransferredFiles();
    if (transferred.length > 0) {
      addFiles(transferred);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const moveItem = (idx, dir) => {
    setItems((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  };

  const removeItem = (idx) => {
    setItems((prev) => {
      const target = prev[idx];
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((_, i) => i !== idx);
    });
  };

  const resetAll = () => {
    items.forEach((it) => URL.revokeObjectURL(it.previewUrl));
    if (downloadInfo?.url) URL.revokeObjectURL(downloadInfo.url);
    setItems([]);
    setDownloadInfo(null);
    setStatus({ type: null, message: '' });
  };

  const handleConvert = async () => {
    if (items.length === 0) {
      setStatus({ type: 'error', message: 'Please upload at least 1 image to create a PDF.' });
      return;
    }

    setStatus({ type: 'loading', message: 'Preparing images for PDF layout...' });

    try {
      const marginMmMap = { none: 0, small: 8, medium: 16 };
      const marginMm = marginMmMap[margin];
      let pdf = null;

      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        setStatus({ type: 'loading', message: `Processing image ${i + 1} of ${items.length}...` });

        const decoded = await decodeImageForPdf(item.file, item.previewUrl);
        let width, height;
        let imgData;
        const isPng = item.name.toLowerCase().endsWith('.png');
        const imgFormat = isPng ? 'PNG' : 'JPEG';

        try {
          width = decoded.width;
          height = decoded.height;
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          if (!isPng) {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, width, height);
          }
          ctx.drawImage(decoded.source, 0, 0, width, height);
          imgData = canvas.toDataURL(isPng ? 'image/png' : 'image/jpeg', jpegQuality);
        } finally {
          decoded.close();
        }

        // Convert pixels to mm at 96 DPI (~0.264583 mm/px)
        const pxToMm = 0.264583;
        const imgWmm = width * pxToMm;
        const imgHmm = height * pxToMm;

        let pageOrient = orientation;
        if (pageOrient === 'auto') {
          pageOrient = width >= height ? 'landscape' : 'portrait';
        }

        let targetFormat = pageSize === 'a4' ? 'a4' : pageSize === 'letter' ? 'letter' : [imgWmm + marginMm * 2, imgHmm + marginMm * 2];

        if (i === 0) {
          pdf = new jsPDF({
            orientation: pageOrient,
            unit: 'mm',
            format: targetFormat,
            compress: true,
          });
        } else {
          pdf.addPage(targetFormat, pageOrient);
        }

        const pageW = pdf.internal.pageSize.getWidth();
        const pageH = pdf.internal.pageSize.getHeight();
        const availW = Math.max(10, pageW - marginMm * 2);
        const availH = Math.max(10, pageH - marginMm * 2);

        const scale = Math.min(availW / imgWmm, availH / imgHmm);
        const drawW = imgWmm * scale;
        const drawH = imgHmm * scale;
        const x = (pageW - drawW) / 2;
        const y = (pageH - drawH) / 2;

        pdf.addImage(imgData, imgFormat, x, y, drawW, drawH, undefined, 'MEDIUM');
      }

      setStatus({ type: 'loading', message: 'Generating final PDF file...' });
      const blob = pdf.output('blob');
      const outName = items.length === 1
        ? `${items[0].name.replace(/\.[^.]+$/, '')}.pdf`
        : 'images_combined.pdf';

      if (downloadInfo?.url) URL.revokeObjectURL(downloadInfo.url);
      const url = URL.createObjectURL(blob);
      setDownloadInfo({ url, name: outName, size: blob.size, pages: items.length });

      const link = document.createElement('a');
      link.href = url;
      link.download = outName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      setStatus({
        type: 'success',
        message: `Created ${outName} (${items.length} page${items.length > 1 ? 's' : ''}, ${(blob.size / 1024 / 1024).toFixed(2)} MB)!`,
      });
    } catch (err) {
      console.error(err);
      setStatus({ type: 'error', message: `Failed to convert images: ${err.message}` });
    }
  };

  return (
    <div className="space-y-6">
      {/* Status Banner */}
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

      {/* Dropzone */}
      <label
        className={`flex flex-col items-center justify-center p-8 sm:p-10 border-2 border-dashed rounded-2xl cursor-pointer transition-all group ${
          isDragOver
            ? 'border-primary bg-primary/10 scale-[1.01]'
            : 'border-white/20 hover:border-primary/60 hover:bg-primary/[0.03]'
        }`}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragOver(false);
          addFiles(e.dataTransfer.files);
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragOver(true);
        }}
        onDragLeave={() => setIsDragOver(false)}
      >
        <div className="w-14 h-14 rounded-2xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
          <FileImage className="w-7 h-7" />
        </div>
        <span className="text-lg font-bold text-white mb-1">
          {items.length > 0 ? 'Add More Images' : 'Upload JPG, PNG, or WebP Images'}
        </span>
        <span className="text-sm text-muted-foreground text-center max-w-md mb-4">
          Drag & drop multiple photos or click to select. Drag order becomes your PDF page sequence.
        </span>
        <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] font-medium text-muted-foreground">
          <span className="px-2.5 py-1 rounded-full bg-white/5 border border-white/10">Formats: .JPG, .PNG, .WebP</span>
          <span className="px-2.5 py-1 rounded-full bg-white/5 border border-white/10">Max Tested: 100 MB batch</span>
          <span className="px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center gap-1">
            <ShieldCheck className="w-3 h-3" /> 100% In-Browser
          </span>
        </div>
        <input type="file" multiple accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} className="hidden" />
      </label>

      {/* Selected Images Grid & Controls */}
      {items.length > 0 && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white">
              Selected Images ({items.length}) — Page Order
            </h3>
            <button
              onClick={resetAll}
              className="text-xs text-red-400 hover:underline flex items-center gap-1 font-medium"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Clear All
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {items.map((item, idx) => (
              <div key={item.id} className="p-3 rounded-xl border border-white/10 bg-white/[0.02] flex items-center gap-3">
                <img
                  src={item.previewUrl}
                  alt={item.name}
                  className="w-12 h-14 object-cover rounded-lg border border-white/10 shrink-0 bg-white"
                />
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-bold text-primary mb-0.5">Page {idx + 1}</div>
                  <div className="text-xs font-medium text-white truncate">{item.name}</div>
                  <div className="text-[11px] text-muted-foreground">{(item.size / 1024).toFixed(0)} KB</div>
                </div>
                <div className="flex flex-col gap-1">
                  <button
                    onClick={() => moveItem(idx, -1)}
                    disabled={idx === 0}
                    aria-label="Move page earlier"
                    className="p-1 rounded hover:bg-white/10 disabled:opacity-30 text-muted-foreground hover:text-white"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => moveItem(idx, 1)}
                    disabled={idx === items.length - 1}
                    aria-label="Move page later"
                    className="p-1 rounded hover:bg-white/10 disabled:opacity-30 text-muted-foreground hover:text-white"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                </div>
                <button
                  onClick={() => removeItem(idx)}
                  aria-label="Remove image"
                  className="p-1.5 rounded-lg hover:bg-red-500/10 text-muted-foreground hover:text-red-400"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>

          {/* PDF Layout Options */}
          <div className="p-6 bg-zinc-900 border border-white/10 rounded-2xl space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label htmlFor="jpg-pdf-size" className="text-xs font-bold text-white block mb-2">
                  Page Size
                </label>
                <select
                  id="jpg-pdf-size"
                  value={pageSize}
                  onChange={(e) => setPageSize(e.target.value)}
                  className="w-full rounded-xl px-3 py-2.5 text-sm border border-white/10 bg-white/5 text-white outline-none focus:border-primary"
                >
                  <option value="fit">Fit to Image (Original)</option>
                  <option value="a4">A4 (210 × 297 mm)</option>
                  <option value="letter">US Letter (8.5 × 11 in)</option>
                </select>
              </div>

              <div>
                <label htmlFor="jpg-pdf-orient" className="text-xs font-bold text-white block mb-2">
                  Orientation
                </label>
                <select
                  id="jpg-pdf-orient"
                  value={orientation}
                  onChange={(e) => setOrientation(e.target.value)}
                  className="w-full rounded-xl px-3 py-2.5 text-sm border border-white/10 bg-white/5 text-white outline-none focus:border-primary"
                >
                  <option value="auto">Auto (Match each image)</option>
                  <option value="portrait">Portrait (Vertical)</option>
                  <option value="landscape">Landscape (Horizontal)</option>
                </select>
              </div>

              <div>
                <label htmlFor="jpg-pdf-margin" className="text-xs font-bold text-white block mb-2">
                  Page Margin
                </label>
                <select
                  id="jpg-pdf-margin"
                  value={margin}
                  onChange={(e) => setMargin(e.target.value)}
                  className="w-full rounded-xl px-3 py-2.5 text-sm border border-white/10 bg-white/5 text-white outline-none focus:border-primary"
                >
                  <option value="none">Borderless (0 mm)</option>
                  <option value="small">Compact (8 mm)</option>
                  <option value="medium">Classic Document (16 mm)</option>
                </select>
              </div>

              <div>
                <label htmlFor="jpg-pdf-quality" className="text-xs font-bold text-white block mb-2">
                  Image Quality
                </label>
                <select
                  id="jpg-pdf-quality"
                  value={jpegQuality}
                  onChange={(e) => setJpegQuality(Number(e.target.value))}
                  className="w-full rounded-xl px-3 py-2.5 text-sm border border-white/10 bg-white/5 text-white outline-none focus:border-primary"
                >
                  <option value={0.96}>Ultra Print (96%)</option>
                  <option value={0.88}>Balanced HD (88%)</option>
                  <option value={0.75}>Compact Web (75%)</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10">
              {downloadInfo ? (
                <a
                  href={downloadInfo.url}
                  download={downloadInfo.name}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 text-white font-semibold text-sm hover:bg-emerald-600 transition-colors"
                >
                  <Download className="w-4 h-4" /> Download {downloadInfo.name} Again
                </a>
              ) : (
                <span className="text-xs text-muted-foreground">
                  Ready to convert {items.length} image{items.length > 1 ? 's' : ''} cleanly inside your browser.
                </span>
              )}

              <button
                onClick={handleConvert}
                disabled={status.type === 'loading'}
                className="flex items-center gap-2 px-6 py-3 bg-primary text-white font-bold rounded-xl hover:bg-primary/90 disabled:opacity-50 transition-all shadow-lg shadow-primary/25 cursor-pointer text-sm ml-auto"
              >
                {status.type === 'loading' ? <Loader className="w-4 h-4 animate-spin" /> : <FileUp className="w-4 h-4" />}
                <span>Convert {items.length} Image{items.length > 1 ? 's' : ''} to PDF</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
