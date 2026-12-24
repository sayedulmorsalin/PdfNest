import { useState, useEffect } from 'react';
import { PDFDocument, StandardFonts, rgb, degrees } from 'pdf-lib';
import {
  Stamp, CheckCircle, AlertCircle, Loader, ShieldCheck,
  RefreshCw, Download, Hash
} from 'lucide-react';
import { useFileTransfer } from '../../context/FileTransferContext';

function isPdfFile(f) {
  return f && f.size > 0 && (f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf'));
}

const COLOR_PRESETS = [
  { id: 'slate', label: 'Slate Gray', rgb: [0.35, 0.4, 0.48], hex: '#64748b' },
  { id: 'crimson', label: 'Crimson Red', rgb: [0.85, 0.14, 0.25], hex: '#e11d48' },
  { id: 'royal', label: 'Royal Blue', rgb: [0.15, 0.39, 0.92], hex: '#2563eb' },
  { id: 'amber', label: 'Amber Gold', rgb: [0.85, 0.46, 0.04], hex: '#d97706' },
];

export default function WatermarkPdfTool() {
  const { consumeTransferredFiles } = useFileTransfer();
  const [file, setFile] = useState(null);
  const [watermarkText, setWatermarkText] = useState('CONFIDENTIAL');
  const [position, setPosition] = useState('diagonal'); // 'diagonal' | 'center' | 'top' | 'bottom'
  const [colorId, setColorId] = useState('slate');
  const [fontSize, setFontSize] = useState(46);
  const [opacity, setOpacity] = useState(0.28);
  const [addPageNumbers, setAddPageNumbers] = useState(true);
  const [status, setStatus] = useState({ type: null, message: '' });
  const [isDragOver, setIsDragOver] = useState(false);
  const [downloadInfo, setDownloadInfo] = useState(null);

  useEffect(() => {
    return () => {
      if (downloadInfo?.url) URL.revokeObjectURL(downloadInfo.url);
    };
  }, [downloadInfo]);

  const handleSelect = (f) => {
    if (!isPdfFile(f)) {
      setStatus({ type: 'error', message: 'Please select a valid non-empty .pdf file.' });
      return;
    }
    setFile(f);
    setDownloadInfo(null);
    setStatus({ type: null, message: '' });
  };

  useEffect(() => {
    const transferred = consumeTransferredFiles();
    if (transferred[0] && isPdfFile(transferred[0])) {
      handleSelect(transferred[0]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const resetAll = () => {
    if (downloadInfo?.url) URL.revokeObjectURL(downloadInfo.url);
    setFile(null);
    setDownloadInfo(null);
    setStatus({ type: null, message: '' });
  };

  const handleApply = async () => {
    if (!file) {
      setStatus({ type: 'error', message: 'Please select a PDF document first.' });
      return;
    }
    if (!watermarkText.trim() && !addPageNumbers) {
      setStatus({ type: 'error', message: 'Enter watermark text or enable page numbering.' });
      return;
    }

    setStatus({ type: 'loading', message: 'Applying watermark & saving PDF...' });

    try {
      const arrayBuffer = await file.arrayBuffer();
      const pdfDoc = await PDFDocument.load(arrayBuffer, { ignoreEncryption: true });
      const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
      const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);

      const pages = pdfDoc.getPages();
      const total = pages.length;
      const preset = COLOR_PRESETS.find((c) => c.id === colorId) || COLOR_PRESETS[0];
      const textRgb = rgb(preset.rgb[0], preset.rgb[1], preset.rgb[2]);
      const stamp = watermarkText.trim();

      pages.forEach((page, index) => {
        const { width, height } = page.getSize();

        if (stamp) {
          const textW = fontBold.widthOfTextAtSize(stamp, fontSize);
          if (position === 'tiled') {
            const tileSize = Math.min(fontSize, 28);
            const tileW = fontBold.widthOfTextAtSize(stamp, tileSize);
            for (let row = 0; row < 3; row++) {
              for (let col = 0; col < 2; col++) {
                const cx = ((col + 0.5) / 2) * width;
                const cy = ((row + 0.5) / 3) * height;
                page.drawText(stamp, {
                  x: cx - (tileW / 2) * 0.707,
                  y: cy - (tileW / 2) * 0.707,
                  size: tileSize,
                  font: fontBold,
                  color: textRgb,
                  opacity,
                  rotate: degrees(45),
                });
              }
            }
          } else if (position === 'diagonal') {
            const angleRad = Math.PI / 4;
            const cos = Math.cos(angleRad);
            const sin = Math.sin(angleRad);
            const x = width / 2 - (textW / 2) * cos + (fontSize / 3) * sin;
            const y = height / 2 - (textW / 2) * sin - (fontSize / 3) * cos;
            page.drawText(stamp, {
              x,
              y,
              size: fontSize,
              font: fontBold,
              color: textRgb,
              opacity,
              rotate: degrees(45),
            });
          } else if (position === 'center') {
            page.drawText(stamp, {
              x: Math.max(20, (width - textW) / 2),
              y: height / 2 - fontSize / 2,
              size: fontSize,
              font: fontBold,
              color: textRgb,
              opacity,
            });
          } else if (position === 'top') {
            page.drawText(stamp, {
              x: Math.max(20, (width - textW) / 2),
              y: height - fontSize - 28,
              size: Math.min(fontSize, 26),
              font: fontBold,
              color: textRgb,
              opacity,
            });
          } else {
            page.drawText(stamp, {
              x: Math.max(20, (width - textW) / 2),
              y: 36,
              size: Math.min(fontSize, 24),
              font: fontBold,
              color: textRgb,
              opacity,
            });
          }
        }

        if (addPageNumbers) {
          const label = `Page ${index + 1} of ${total}`;
          const numSize = 10;
          const labelW = fontRegular.widthOfTextAtSize(label, numSize);
          page.drawText(label, {
            x: (width - labelW) / 2,
            y: 16,
            size: numSize,
            font: fontRegular,
            color: rgb(0.35, 0.4, 0.48),
            opacity: 0.85,
          });
        }
      });

      const outBytes = await pdfDoc.save({ useObjectStreams: true });
      const blob = new Blob([outBytes], { type: 'application/pdf' });
      const outName = `watermarked_${file.name}`;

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
        message: `Successfully stamped ${total} page${total > 1 ? 's' : ''} into ${outName}!`,
      });
    } catch (err) {
      console.error(err);
      setStatus({ type: 'error', message: `Error watermarking PDF: ${err.message}` });
    }
  };

  const activeColor = COLOR_PRESETS.find((c) => c.id === colorId) || COLOR_PRESETS[0];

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
            handleSelect(e.dataTransfer.files[0]);
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragOver(true);
          }}
          onDragLeave={() => setIsDragOver(false)}
        >
          <div className="w-14 h-14 rounded-2xl bg-rose-500/10 text-rose-400 flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
            <Stamp className="w-7 h-7" />
          </div>
          <span className="text-lg font-bold text-white mb-1">Upload PDF to Add Watermark & Page Numbers</span>
          <span className="text-sm text-muted-foreground text-center max-w-md mb-4">
            Stamp CONFIDENTIAL, DRAFT, or custom ownership marks and crisp footer page numbering.
          </span>
          <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] font-medium text-muted-foreground">
            <span className="px-2.5 py-1 rounded-full bg-white/5 border border-white/10">Format: .PDF</span>
            <span className="px-2.5 py-1 rounded-full bg-white/5 border border-white/10">Max Tested: 100 MB</span>
            <span className="px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center gap-1">
              <ShieldCheck className="w-3 h-3" /> 100% Client-Side
            </span>
          </div>
          <input type="file" accept=".pdf,application/pdf" onChange={(e) => { handleSelect(e.target.files[0]); e.target.value = ''; }} className="hidden" />
        </label>
      ) : (
        <div className="space-y-6">
          <div className="p-4 bg-white/5 rounded-xl border border-white/10 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-sm font-bold text-white truncate">{file.name}</p>
              <p className="text-xs text-muted-foreground">{(file.size / 1024 / 1024).toFixed(2)} MB</p>
            </div>
            <button onClick={resetAll} className="text-xs text-red-400 hover:underline flex items-center gap-1 shrink-0 font-medium">
              <RefreshCw className="w-3.5 h-3.5" /> Change File
            </button>
          </div>

          <div className="grid md:grid-cols-5 gap-6">
            {/* Controls */}
            <div className="md:col-span-3 p-6 bg-zinc-900 border border-white/10 rounded-2xl space-y-5">
              <div>
                <label htmlFor="wm-text" className="text-xs font-bold text-white block mb-2">
                  Watermark Text (Leave blank for numbers only)
                </label>
                <input
                  id="wm-text"
                  type="text"
                  value={watermarkText}
                  onChange={(e) => setWatermarkText(e.target.value)}
                  placeholder="e.g. CONFIDENTIAL, DRAFT, PdfNest..."
                  className="w-full rounded-xl px-4 py-2.5 text-sm border border-white/10 bg-white/5 text-white outline-none focus:border-primary"
                />
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="wm-pos" className="text-xs font-bold text-white block mb-2">
                    Placement
                  </label>
                  <select
                    id="wm-pos"
                    value={position}
                    onChange={(e) => setPosition(e.target.value)}
                    className="w-full rounded-xl px-3 py-2.5 text-sm border border-white/10 bg-white/5 text-white outline-none focus:border-primary"
                  >
                    <option value="diagonal">Diagonal Across Center (45°)</option>
                    <option value="tiled">Tiled Security Pattern (2×3 Grid)</option>
                    <option value="center">Horizontal Center</option>
                    <option value="top">Header Stamp (Top)</option>
                    <option value="bottom">Footer Stamp (Bottom)</option>
                  </select>
                </div>

                <div>
                  <span className="text-xs font-bold text-white block mb-2">Stamp Color</span>
                  <div className="flex items-center gap-2 pt-1">
                    {COLOR_PRESETS.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setColorId(c.id)}
                        title={c.label}
                        aria-label={c.label}
                        style={{ backgroundColor: c.hex }}
                        className={`w-8 h-8 rounded-full transition-transform ${
                          colorId === c.id ? 'ring-2 ring-white ring-offset-2 scale-110' : 'opacity-75 hover:opacity-100'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <div className="flex justify-between text-xs mb-1.5">
                    <label htmlFor="wm-size" className="font-bold text-white">Font Size</label>
                    <span className="text-primary font-mono font-bold">{fontSize}pt</span>
                  </div>
                  <input
                    id="wm-size"
                    type="range"
                    min="18"
                    max="80"
                    value={fontSize}
                    onChange={(e) => setFontSize(Number(e.target.value))}
                    className="w-full accent-primary"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1.5">
                    <label htmlFor="wm-opacity" className="font-bold text-white">Opacity</label>
                    <span className="text-primary font-mono font-bold">{Math.round(opacity * 100)}%</span>
                  </div>
                  <input
                    id="wm-opacity"
                    type="range"
                    min="0.1"
                    max="0.85"
                    step="0.05"
                    value={opacity}
                    onChange={(e) => setOpacity(Number(e.target.value))}
                    className="w-full accent-primary"
                  />
                </div>
              </div>

              <label className="flex items-center gap-3 p-3.5 rounded-xl border border-white/10 bg-white/[0.02] cursor-pointer">
                <input
                  type="checkbox"
                  checked={addPageNumbers}
                  onChange={(e) => setAddPageNumbers(e.target.checked)}
                  className="w-4 h-4 accent-primary"
                />
                <Hash className="w-4 h-4 text-primary shrink-0" />
                <div>
                  <div className="text-sm font-semibold text-white">Add Page Numbers (Page 1 of N)</div>
                  <div className="text-xs text-muted-foreground">Clean centered footer pagination on every page</div>
                </div>
              </label>
            </div>

            {/* Live Page Mockup Preview */}
            <div className="md:col-span-2 flex flex-col justify-between p-6 bg-zinc-900 border border-white/10 rounded-2xl">
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-3">
                  Live Page Preview
                </div>
                <div className="relative h-56 rounded-xl bg-white text-slate-300 border border-slate-200 shadow-inner overflow-hidden flex items-center justify-center p-5 select-none">
                  {/* Mock Document Skeleton Lines */}
                  <div className="w-full space-y-2.5 opacity-60">
                    <div className="h-3 bg-slate-300 rounded w-3/4"></div>
                    <div className="h-2 bg-slate-200 rounded w-full"></div>
                    <div className="h-2 bg-slate-200 rounded w-11/12"></div>
                    <div className="h-2 bg-slate-200 rounded w-4/5"></div>
                    <div className="h-2 bg-slate-200 rounded w-full mt-4"></div>
                    <div className="h-2 bg-slate-200 rounded w-5/6"></div>
                    <div className="h-2 bg-slate-200 rounded w-2/3"></div>
                  </div>

                  {/* Preview Watermark */}
                  {watermarkText.trim() && (
                    <div
                      style={{
                        color: activeColor.hex,
                        opacity,
                        fontSize: `${Math.max(12, Math.round(fontSize * 0.42))}px`,
                        transform: position === 'diagonal' ? 'rotate(-35deg)' : 'none',
                        top: position === 'top' ? '14px' : position === 'bottom' ? 'auto' : '50%',
                        bottom: position === 'bottom' ? '26px' : 'auto',
                        marginTop: position === 'diagonal' || position === 'center' ? '-12px' : 0,
                      }}
                      className="absolute inset-x-4 text-center font-extrabold tracking-widest pointer-events-none truncate"
                    >
                      {watermarkText}
                    </div>
                  )}

                  {addPageNumbers && (
                    <div className="absolute bottom-2 inset-x-0 text-center text-[10px] font-medium text-slate-500">
                      Page 1 of 4
                    </div>
                  )}
                </div>
              </div>

              <div className="pt-4 space-y-2">
                <button
                  onClick={handleApply}
                  disabled={status.type === 'loading'}
                  className="w-full flex items-center justify-center gap-2 px-5 py-3 bg-primary text-white font-bold rounded-xl hover:bg-primary/90 disabled:opacity-50 transition-all shadow-lg shadow-primary/25 cursor-pointer text-sm"
                >
                  {status.type === 'loading' ? <Loader className="w-4 h-4 animate-spin" /> : <Stamp className="w-4 h-4" />}
                  <span>Apply & Download PDF</span>
                </button>
                {downloadInfo && (
                  <a
                    href={downloadInfo.url}
                    download={downloadInfo.name}
                    className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-emerald-500 text-white text-xs font-bold hover:bg-emerald-600 transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" /> Download {downloadInfo.name} Again
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
