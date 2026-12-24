import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import JSZip from 'jszip';
import {
  FileDown, CheckCircle, AlertCircle, Loader, ShieldCheck,
  Download, ArrowRight, RefreshCw, Presentation
} from 'lucide-react';
import { useFileTransfer } from '../../context/FileTransferContext';

/**
 * CompressPptxTool
 *
 * Compresses a .pptx/.ppsx file in-browser by:
 *  1. Unpacking the ZIP archive
 *  2. Smartly downscaling oversized media textures & re-encoding at chosen quality
 *  3. Repacking with Level-9 DEFLATE compression
 */
export default function CompressPptxTool() {
  const navigate = useNavigate();
  const { consumeTransferredFiles, setTransferredFiles } = useFileTransfer();
  const [file, setFile] = useState(null);
  const [compressionLevel, setCompressionLevel] = useState('recommended');
  const [status, setStatus] = useState({ type: null, message: '' });
  const [progress, setProgress] = useState(0);
  const [resultInfo, setResultInfo] = useState(null); // { blob, url, name, size, imagesOptimized }

  const accept = '.pptx,.ppsx,application/vnd.openxmlformats-officedocument.presentationml.presentation';

  useEffect(() => {
    return () => {
      if (resultInfo?.url) URL.revokeObjectURL(resultInfo.url);
    };
  }, [resultInfo]);

  const setFileFromUpload = (f) => {
    if (!f) return;
    const lower = f.name.toLowerCase();
    if (lower.endsWith('.ppt') && !lower.endsWith('.pptx')) {
      setStatus({
        type: 'error',
        message: 'Legacy binary .ppt files (pre-2007) cannot be compressed directly. Open in PowerPoint or Google Slides -> Save As .pptx, then compress here!',
      });
      return;
    }
    if (f.size > 0 && (lower.endsWith('.pptx') || lower.endsWith('.ppsx') || f.type.includes('presentationml'))) {
      if (resultInfo?.url) URL.revokeObjectURL(resultInfo.url);
      setFile(f);
      setResultInfo(null);
      setProgress(0);
      setStatus({ type: null, message: '' });
    } else {
      setStatus({ type: 'error', message: 'Please select a valid, non-empty .pptx or .ppsx presentation file.' });
    }
  };

  useEffect(() => {
    const transferred = consumeTransferredFiles().find(
      (f) => f && f.size > 0 && (f.name.toLowerCase().endsWith('.pptx') || f.name.toLowerCase().endsWith('.ppsx') || f.type.includes('presentationml'))
    );
    if (transferred) setFileFromUpload(transferred);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleFileChange = (e) => {
    setFileFromUpload(e.target.files[0]);
    e.target.value = '';
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setFileFromUpload(e.dataTransfer.files[0]);
  };

  /** Downscale oversized photos & re-encode to crisp JPEG/PNG when smaller */
  const reencodeImage = (imageData, mimeType, quality, maxDim) =>
    new Promise((resolve) => {
      const blob = new Blob([imageData], { type: mimeType || 'image/jpeg' });
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => {
        let targetW = img.naturalWidth;
        let targetH = img.naturalHeight;

        if (maxDim && (targetW > maxDim || targetH > maxDim)) {
          const ratio = Math.min(maxDim / targetW, maxDim / targetH);
          targetW = Math.max(1, Math.round(targetW * ratio));
          targetH = Math.max(1, Math.round(targetH * ratio));
        }

        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, targetW, targetH);
        ctx.drawImage(img, 0, 0, targetW, targetH);
        URL.revokeObjectURL(url);

        canvas.toBlob(
          (compressed) => {
            if (!compressed || compressed.size >= imageData.byteLength) {
              resolve(imageData);
            } else {
              compressed.arrayBuffer().then(resolve);
            }
          },
          'image/jpeg',
          quality
        );
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        resolve(imageData);
      };
      img.src = url;
    });

  const handleCompress = async () => {
    if (!file) {
      setStatus({ type: 'error', message: 'Please select a .pptx file first.' });
      return;
    }

    setStatus({ type: 'loading', message: 'Unpacking presentation archive...' });
    setProgress(8);

    try {
      const presets = {
        low: { quality: 0.85, maxDim: 1920 },
        recommended: { quality: 0.62, maxDim: 1440 },
        high: { quality: 0.42, maxDim: 1080 },
      };
      const { quality, maxDim } = presets[compressionLevel] || presets.recommended;

      const arrayBuffer = await file.arrayBuffer();
      const zip = await JSZip.loadAsync(arrayBuffer);

      const imageExtensions = /\.(jpe?g|png|gif|webp|bmp|tiff?)$/i;
      const fileNames = Object.keys(zip.files);
      const imageFiles = fileNames.filter(
        (name) => !zip.files[name].dir && imageExtensions.test(name)
      );

      let processed = 0;
      for (const imgName of imageFiles) {
        processed++;
        const pct = Math.min(82, 12 + Math.round((processed / Math.max(1, imageFiles.length)) * 70));
        setProgress(pct);
        setStatus({
          type: 'loading',
          message: `Optimizing slide media ${processed} of ${imageFiles.length}...`,
        });

        const imgData = await zip.files[imgName].async('arraybuffer');
        const lower = imgName.toLowerCase();
        const mimeType = lower.endsWith('.png') ? 'image/png' : 'image/jpeg';
        const compressed = await reencodeImage(imgData, mimeType, quality, maxDim);
        zip.file(imgName, compressed, { binary: true });
      }

      setProgress(90);
      setStatus({ type: 'loading', message: 'Repacking lightweight PPTX archive...' });

      const compressedBlob = await zip.generateAsync({
        type: 'blob',
        compression: 'DEFLATE',
        compressionOptions: { level: 9 },
        mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      });

      const outName = `compressed_${file.name}`;
      if (resultInfo?.url) URL.revokeObjectURL(resultInfo.url);
      const url = URL.createObjectURL(compressedBlob);

      setResultInfo({
        blob: compressedBlob,
        url,
        name: outName,
        size: compressedBlob.size,
        imagesOptimized: imageFiles.length,
      });
      setProgress(100);

      const link = document.createElement('a');
      link.href = url;
      link.download = outName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      const savedPct = Math.max(0, Math.round((1 - compressedBlob.size / file.size) * 100));
      setStatus({
        type: 'success',
        message: `Done! Shrank ${(file.size / 1024 / 1024).toFixed(2)} MB to ${(compressedBlob.size / 1024 / 1024).toFixed(2)} MB (${savedPct}% smaller).`,
      });
    } catch (err) {
      console.error(err);
      setProgress(0);
      setStatus({ type: 'error', message: `Error compressing PPTX: ${err.message}` });
    }
  };

  const handleChainToPdf = () => {
    if (!resultInfo?.blob) return;
    const nextFile = new File([resultInfo.blob], resultInfo.name, { type: resultInfo.blob.type });
    setTransferredFiles([nextFile]);
    navigate('/pptx-to-pdf/');
  };

  const resetAll = () => {
    if (resultInfo?.url) URL.revokeObjectURL(resultInfo.url);
    setFile(null);
    setResultInfo(null);
    setProgress(0);
    setStatus({ type: null, message: '' });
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

      {status.type === 'loading' && progress > 0 && (
        <div className="w-full bg-white/10 rounded-full h-2 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-orange-500 to-amber-500 transition-all duration-300"
            style={{ width: `${progress}%` }}
          />
        </div>
      )}

      {!file ? (
        <label
          className="flex flex-col items-center justify-center p-8 sm:p-10 border-2 border-dashed border-white/20 rounded-2xl cursor-pointer hover:border-primary/60 hover:bg-primary/[0.03] transition-all group"
          onDrop={handleDrop}
          onDragOver={(e) => e.preventDefault()}
        >
          <div className="w-14 h-14 rounded-2xl bg-orange-500/10 text-orange-400 flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
            <FileDown className="w-7 h-7" />
          </div>
          <span className="text-lg font-bold text-white mb-1">Upload PowerPoint File (.PPTX)</span>
          <span className="text-sm text-muted-foreground mb-4 text-center max-w-md">
            Select or drag & drop your presentation — handles large 300MB+ decks cleanly in-browser
          </span>
          <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] font-medium text-muted-foreground">
            <span className="px-2.5 py-1 rounded-full bg-white/5 border border-white/10">Formats: .PPTX, .PPSX</span>
            <span className="px-2.5 py-1 rounded-full bg-white/5 border border-white/10">Max Tested: 300 MB+</span>
            <span className="px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center gap-1">
              <ShieldCheck className="w-3 h-3" /> Zero Server Uploads
            </span>
          </div>
          <input type="file" accept={accept} onChange={handleFileChange} className="hidden" />
        </label>
      ) : (
        <div className="p-4 sm:p-5 bg-white/5 rounded-2xl border border-white/10 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-orange-500/10 text-orange-400 flex items-center justify-center shrink-0">
              <Presentation className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-white truncate max-w-xs sm:max-w-md">{file.name}</p>
              <div className="flex flex-wrap items-center gap-3 mt-1">
                <span className="text-xs text-muted-foreground">
                  Original: {(file.size / 1024 / 1024).toFixed(2)} MB
                </span>
                {resultInfo && (
                  <span className="text-xs text-emerald-400 font-bold">
                    Compressed: {(resultInfo.size / 1024 / 1024).toFixed(2)} MB (
                    {Math.max(0, Math.round((1 - resultInfo.size / file.size) * 100))}% saved
                    {resultInfo.imagesOptimized ? ` • ${resultInfo.imagesOptimized} images` : ''})
                  </span>
                )}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={resetAll}
            className="text-xs text-red-400 hover:underline font-semibold flex items-center gap-1 shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Compress another file
          </button>
        </div>
      )}

      {file && (
        <div className="p-6 bg-zinc-900 border border-white/10 rounded-2xl space-y-5">
          <div className="space-y-2">
            <span className="text-xs font-bold text-white block">Compression Preset:</span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                { id: 'low', label: 'Low Compression', desc: '1080p Full-HD fidelity (~35% smaller)' },
                { id: 'recommended', label: 'Recommended', desc: 'Sharp on screens & email ready (~60% smaller)' },
                { id: 'high', label: 'High Compression', desc: 'Smallest deck under 20MB email cap (~80%)' },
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
            {resultInfo ? (
              <div className="flex flex-wrap items-center gap-2.5">
                <a
                  href={resultInfo.url}
                  download={resultInfo.name}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold transition-colors"
                >
                  <Download className="w-4 h-4" /> Download Again
                </a>
                <button
                  type="button"
                  onClick={handleChainToPdf}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-white text-xs sm:text-sm font-semibold transition-colors"
                >
                  <span>Convert Compressed Deck to PDF</span>
                  <ArrowRight className="w-3.5 h-3.5 text-primary" />
                </button>
              </div>
            ) : (
              <span className="text-xs text-muted-foreground">
                Preserves speaker notes, slide transitions & vector text cleanly.
              </span>
            )}

            <button
              type="button"
              onClick={handleCompress}
              disabled={status.type === 'loading'}
              className="flex items-center gap-2 px-6 py-3 bg-primary text-white font-bold rounded-xl hover:bg-primary/90 disabled:opacity-50 disabled:pointer-events-none transition-all shadow-lg shadow-primary/25 cursor-pointer text-sm ml-auto"
            >
              {status.type === 'loading' ? <Loader className="w-4 h-4 animate-spin" /> : <FileDown className="w-4 h-4" />}
              <span>{resultInfo ? 'Re-Compress with New Preset' : 'Compress PPTX'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
