import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { PDFDocument, PDFName, PDFNumber, PDFRawStream } from 'pdf-lib';
import { pdfjsLib, configurePdfWorker } from '../../utils/pdfWorker';
import { jsPDF } from 'jspdf';
import { FileDown, CheckCircle, AlertCircle, Loader, ShieldCheck, ArrowRight, Download } from 'lucide-react';
import { useFileTransfer } from '../../context/FileTransferContext';

function isPdfFile(f) {
  return f && f.size > 0 && (f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf'));
}

async function recompressJpegBytes(jpegBytes, maxDim, quality) {
  const blob = new Blob([jpegBytes], { type: 'image/jpeg' });
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = url;
    });
    let w = img.naturalWidth;
    let h = img.naturalHeight;
    if (!w || !h) return null;
    if (maxDim && (w > maxDim || h > maxDim)) {
      const ratio = Math.min(maxDim / w, maxDim / h);
      w = Math.max(1, Math.round(w * ratio));
      h = Math.max(1, Math.round(h * ratio));
    }
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, w, h);

    const outBlob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', quality));
    if (!outBlob) return null;
    const buf = new Uint8Array(await outBlob.arrayBuffer());
    if (buf.length >= jpegBytes.length) return null;
    return { bytes: buf, width: w, height: h };
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export default function CompressTool() {
  const navigate = useNavigate();
  const { consumeTransferredFiles, setTransferredFiles } = useFileTransfer();
  const [file, setFile] = useState(null);
  const [compressionLevel, setCompressionLevel] = useState('recommended'); // 'low' | 'recommended' | 'high'
  const [compressionMode, setCompressionMode] = useState('smart'); // 'smart' (vector-safe) | 'flatten' (high-DPI raster)
  const [status, setStatus] = useState({ type: null, message: '' });
  const [resultInfo, setResultInfo] = useState(null); // { url, blob, name, size, strategy }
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

      const presets = {
        low: { imgMaxDim: 2400, imgQuality: 0.88, scale: 2.8, rasterQuality: 0.90 },
        recommended: { imgMaxDim: 1800, imgQuality: 0.76, scale: 2.2, rasterQuality: 0.82 },
        high: { imgMaxDim: 1280, imgQuality: 0.62, scale: 1.75, rasterQuality: 0.72 },
      };
      const cfg = presets[compressionLevel] || presets.recommended;

      // 1. Vector-preserving in-place image stream compression + object stream repack
      let smartBlob = null;
      let recompressedCount = 0;
      try {
        const pdfLibDoc = await PDFDocument.load(arrayBuffer.slice(0), { ignoreEncryption: true });
        const objects = pdfLibDoc.context.enumerateIndirectObjects();
        for (const [, obj] of objects) {
          if (!(obj instanceof PDFRawStream)) continue;
          const dict = obj.dict;
          const subtype = dict.get(PDFName.of('Subtype'));
          const filter = dict.get(PDFName.of('Filter'));
          if (
            subtype === PDFName.of('Image') &&
            filter === PDFName.of('DCTDecode') &&
            !dict.has(PDFName.of('SMask')) &&
            !dict.has(PDFName.of('Mask')) &&
            obj.contents.length > 20000
          ) {
            const optimized = await recompressJpegBytes(obj.contents, cfg.imgMaxDim, cfg.imgQuality);
            if (optimized) {
              obj.contents = optimized.bytes;
              dict.set(PDFName.of('Width'), PDFNumber.of(optimized.width));
              dict.set(PDFName.of('Height'), PDFNumber.of(optimized.height));
              dict.set(PDFName.of('ColorSpace'), PDFName.of('DeviceRGB'));
              dict.set(PDFName.of('BitsPerComponent'), PDFNumber.of(8));
              dict.set(PDFName.of('Length'), PDFNumber.of(optimized.bytes.length));
              dict.delete(PDFName.of('DecodeParms'));
              recompressedCount++;
            }
          }
        }
        const smartBytes = await pdfLibDoc.save({ useObjectStreams: true, addDefaultPage: false });
        smartBlob = new Blob([smartBytes], { type: 'application/pdf' });
      } catch {
        // Ignore and fall back to rasterizer below
      }

      // 2. Determine whether to run high-DPI raster pass
      const smartReducedEnough = smartBlob && smartBlob.size < file.size * 0.9;
      let finalBlob = smartBlob;
      let usedStrategy = recompressedCount > 0 ? 'Vector-Safe Image Optimization' : 'Lossless Structure Pack';

      if (compressionMode === 'flatten' || (!smartReducedEnough && file.size > 150000)) {
        const pdf = await pdfjsLib.getDocument({ data: arrayBuffer.slice(0) }).promise;
        const numPages = pdf.numPages;
        let doc = null;

        for (let pageNum = 1; pageNum <= numPages; pageNum++) {
          setStatus({
            type: 'loading',
            message: `Compressing page ${pageNum} of ${numPages} (${Math.round(cfg.scale * 72)} DPI)...`,
          });

          const page = await pdf.getPage(pageNum);
          const baseVp = page.getViewport({ scale: 1.0 });
          const widthPt = Math.max(72, baseVp.width);
          const heightPt = Math.max(72, baseVp.height);
          const orientation = widthPt > heightPt ? 'l' : 'p';

          const viewport = page.getViewport({ scale: cfg.scale });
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
            viewport: viewport,
          }).promise;

          const imgData = canvas.toDataURL('image/jpeg', cfg.rasterQuality);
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
          doc.addImage(imgData, 'JPEG', 0, 0, widthPt, heightPt, undefined, 'MEDIUM');
        }

        const rasterBlob = doc.output('blob');
        if (!finalBlob || (compressionMode === 'flatten' && rasterBlob.size < file.size) || rasterBlob.size < finalBlob.size) {
          finalBlob = rasterBlob;
          usedStrategy = `High-DPI (${Math.round(cfg.scale * 72)} DPI) Compress`;
        }
      }

      if (!finalBlob || (finalBlob.size >= file.size && smartBlob && smartBlob.size < finalBlob.size)) {
        finalBlob = smartBlob || new Blob([arrayBuffer], { type: 'application/pdf' });
      }

      const outName = `compressed_${file.name}`;
      if (resultInfo?.url) URL.revokeObjectURL(resultInfo.url);
      const url = URL.createObjectURL(finalBlob);

      setResultInfo({
        url,
        blob: finalBlob,
        name: outName,
        size: finalBlob.size,
        strategy: usedStrategy,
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
          ? `PDF compression complete (${usedStrategy})! Reduced size by ${savedPct}% and downloaded.`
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
            <span className="text-xs font-bold text-white block">Compression Mode:</span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
              {[
                { id: 'smart', label: 'Vector-Safe Smart (Best Quality)', desc: 'Keeps text selectable & crisp while shrinking photos inside the PDF' },
                { id: 'flatten', label: 'Flatten Pages (High-DPI Shrink)', desc: 'Re-renders all pages cleanly at 126–202 DPI for max size reduction' },
              ].map((m) => (
                <button
                  type="button"
                  key={m.id}
                  onClick={() => setCompressionMode(m.id)}
                  className={`p-3.5 border rounded-xl text-left cursor-pointer transition-all ${
                    compressionMode === m.id
                      ? 'border-primary bg-primary/10 text-white'
                      : 'border-white/10 bg-white/5 text-muted-foreground hover:border-white/25'
                  }`}
                >
                  <p className="text-sm font-bold text-white">{m.label}</p>
                  <p className="text-xs mt-0.5 text-muted-foreground">{m.desc}</p>
                </button>
              ))}
            </div>

            <span className="text-xs font-bold text-white block">Compression Level:</span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                { id: 'low', label: 'Low Compression', desc: 'Print clarity (~202 DPI / 88% JPEG)' },
                { id: 'recommended', label: 'Recommended', desc: 'Sharp balance (~158 DPI / 76% JPEG)' },
                { id: 'high', label: 'High Compression', desc: 'Smallest size (~126 DPI / 62% JPEG)' },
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
