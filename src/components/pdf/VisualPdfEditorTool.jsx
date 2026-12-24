import { useState, useEffect, useRef, useCallback } from 'react';
import { PDFDocument, StandardFonts, rgb, degrees } from 'pdf-lib';
import { pdfjsLib, configurePdfWorker } from '../../utils/pdfWorker';
import {
  Type, PenTool, Highlighter, Eraser, Undo2, RotateCw, RotateCcw,
  Trash2, ChevronLeft, ChevronRight, Download, FileUp, ShieldCheck,
  CheckCircle, AlertCircle, Loader, RefreshCw, MousePointer
} from 'lucide-react';
import { useFileTransfer } from '../../context/FileTransferContext';

function isPdfFile(f) {
  return f && f.size > 0 && (f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf'));
}

const PEN_COLORS = [
  { id: 'black', label: 'Ink Black', hex: '#0f172a', rgb: [0.06, 0.09, 0.16] },
  { id: 'blue', label: 'Royal Blue', hex: '#2563eb', rgb: [0.15, 0.39, 0.92] },
  { id: 'red', label: 'Crimson Red', hex: '#dc2626', rgb: [0.86, 0.15, 0.15] },
  { id: 'green', label: 'Forest Green', hex: '#059669', rgb: [0.02, 0.59, 0.41] },
];

function hexToRgbTuple(hex) {
  const found = PEN_COLORS.find((c) => c.hex === hex);
  if (found) return found.rgb;
  return [0.06, 0.09, 0.16];
}

/** Map normalized visual coordinates (top-left origin) into unrotated PDF page space */
function visualToPdfPoint(nx, ny, rawW, rawH, totalAngle) {
  const angle = ((totalAngle % 360) + 360) % 360;
  if (angle === 90) return { x: ny * rawW, y: nx * rawH };
  if (angle === 180) return { x: (1 - nx) * rawW, y: ny * rawH };
  if (angle === 270) return { x: (1 - ny) * rawW, y: (1 - nx) * rawH };
  return { x: nx * rawW, y: (1 - ny) * rawH };
}

export default function VisualPdfEditorTool() {
  const { consumeTransferredFiles } = useFileTransfer();
  const [file, setFile] = useState(null);
  const [numPages, setNumPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(1); // 1-indexed
  const [pageStates, setPageStates] = useState([]); // [{ rotation: 0, deleted: false }]
  const [annotations, setAnnotations] = useState({}); // { [pageNum]: Array<item> }
  const [activeTool, setActiveTool] = useState('text'); // 'text' | 'draw' | 'highlight' | 'whiteout' | 'erase'
  const [textDraft, setTextDraft] = useState('Approved');
  const [fontSize, setFontSize] = useState(16);
  const [fontFamily, setFontFamily] = useState('helvetica'); // 'helvetica' | 'times' | 'courier'
  const [colorHex, setColorHex] = useState('#0f172a');
  const [strokeWidth, setStrokeWidth] = useState(3);
  const [zoomScale, setZoomScale] = useState(1.0); // 1.0 | 1.25 | 1.5
  const [status, setStatus] = useState({ type: null, message: '' });
  const [isDragOver, setIsDragOver] = useState(false);
  const [downloadInfo, setDownloadInfo] = useState(null);
  const [canvasDims, setCanvasDims] = useState({ width: 640, height: 840 });

  // Active in-progress drawing/box/text-drag draft
  const [draftStroke, setDraftStroke] = useState(null);
  const [draftBox, setDraftBox] = useState(null);
  const [draggingTextId, setDraggingTextId] = useState(null);

  const fileBytesRef = useRef(null);
  const pdfDocProxyRef = useRef(null);
  const baseCanvasRef = useRef(null);
  const overlayRef = useRef(null);
  const renderTaskRef = useRef(null);

  useEffect(() => {
    return () => {
      if (downloadInfo?.url) URL.revokeObjectURL(downloadInfo.url);
    };
  }, [downloadInfo]);

  const loadPdfFile = useCallback(async (uploaded) => {
    if (!uploaded) return;
    if (!isPdfFile(uploaded)) {
      setStatus({ type: 'error', message: 'Please upload a valid, non-empty PDF (.pdf) file.' });
      return;
    }

    setStatus({ type: 'loading', message: 'Opening PDF document inside local editor...' });
    setDownloadInfo((prev) => {
      if (prev?.url) URL.revokeObjectURL(prev.url);
      return null;
    });

    try {
      configurePdfWorker();
      const buffer = await uploaded.arrayBuffer();
      fileBytesRef.current = buffer;

      const pdfProxy = await pdfjsLib.getDocument({ data: buffer.slice(0) }).promise;
      pdfDocProxyRef.current = pdfProxy;

      const count = pdfProxy.numPages;
      setFile(uploaded);
      setNumPages(count);
      setCurrentPage(1);
      setAnnotations({});
      setPageStates(Array.from({ length: count }, () => ({ rotation: 0, deleted: false })));
      setStatus({
        type: 'success',
        message: `Loaded ${uploaded.name} (${count} page${count > 1 ? 's' : ''}). Choose Text, Draw, Highlight, or Whiteout below.`,
      });
    } catch (err) {
      console.error(err);
      setFile(null);
      setStatus({ type: 'error', message: `Could not open PDF: ${err.message}` });
    }
  }, []);

  useEffect(() => {
    const transferred = consumeTransferredFiles().find(isPdfFile);
    if (transferred) loadPdfFile(transferred);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Render active page canvas whenever page or rotation changes
  useEffect(() => {
    let cancelled = false;

    async function renderCurrentPage() {
      const pdfProxy = pdfDocProxyRef.current;
      const canvas = baseCanvasRef.current;
      if (!pdfProxy || !canvas || !currentPage) return;

      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel();
        } catch {
          // ignore
        }
      }

      const page = await pdfProxy.getPage(currentPage);
      if (cancelled) return;

      const extraRot = pageStates[currentPage - 1]?.rotation || 0;
      const intrinsicRot = page.rotate || 0;
      const totalRot = (intrinsicRot + extraRot) % 360;

      const baseVp = page.getViewport({ scale: 1.0, rotation: totalRot });
      const targetWidth = Math.min(1100, Math.max(320, baseVp.width * 1.55 * zoomScale));
      const scale = targetWidth / baseVp.width;
      const viewport = page.getViewport({ scale, rotation: totalRot });

      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      setCanvasDims({ width: Math.round(viewport.width), height: Math.round(viewport.height) });

      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const task = page.render({ canvasContext: ctx, viewport });
      renderTaskRef.current = task;
      try {
        await task.promise;
      } catch (err) {
        if (err?.name !== 'RenderingCancelledException') console.error(err);
      }
    }

    renderCurrentPage();
    return () => {
      cancelled = true;
    };
  }, [currentPage, pageStates, file, zoomScale]);

  const getNormalizedCoords = (e) => {
    const rect = overlayRef.current.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    return { nx, ny };
  };

  const addPageAnnotation = (item) => {
    setAnnotations((prev) => ({
      ...prev,
      [currentPage]: [...(prev[currentPage] || []), { ...item, id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}` }],
    }));
  };

  const removeAnnotation = (annId) => {
    setAnnotations((prev) => ({
      ...prev,
      [currentPage]: (prev[currentPage] || []).filter((it) => it.id !== annId),
    }));
  };

  const undoLastAnnotation = () => {
    setAnnotations((prev) => {
      const list = prev[currentPage] || [];
      if (list.length === 0) return prev;
      return { ...prev, [currentPage]: list.slice(0, -1) };
    });
  };

  const handleOverlayPointerDown = (e) => {
    if (pageStates[currentPage - 1]?.deleted) return;
    if (e.target.closest('[data-annotation-item="true"]')) return;

    const { nx, ny } = getNormalizedCoords(e);

    if (activeTool === 'text') {
      const val = textDraft.trim();
      if (!val) {
        setStatus({ type: 'error', message: 'Enter some text in the toolbar box before clicking the page.' });
        return;
      }
      addPageAnnotation({
        kind: 'text',
        nx,
        ny,
        text: val,
        fontSize,
        fontFamily,
        color: colorHex,
      });
      setStatus({ type: null, message: '' });
      return;
    }

    if (activeTool === 'draw') {
      e.currentTarget.setPointerCapture(e.pointerId);
      setDraftStroke({
        kind: 'draw',
        points: [{ nx, ny }],
        color: colorHex,
        strokeWidth,
      });
      return;
    }

    if (activeTool === 'highlight' || activeTool === 'whiteout') {
      e.currentTarget.setPointerCapture(e.pointerId);
      setDraftBox({
        kind: activeTool,
        startX: nx,
        startY: ny,
        endX: nx,
        endY: ny,
      });
    }
  };

  const handleOverlayPointerMove = (e) => {
    if (draggingTextId) {
      const { nx, ny } = getNormalizedCoords(e);
      setAnnotations((prev) => ({
        ...prev,
        [currentPage]: (prev[currentPage] || []).map((ann) =>
          ann.id === draggingTextId ? { ...ann, nx, ny } : ann
        ),
      }));
      return;
    }
    if (draftStroke) {
      const { nx, ny } = getNormalizedCoords(e);
      setDraftStroke((prev) => (prev ? { ...prev, points: [...prev.points, { nx, ny }] } : null));
    } else if (draftBox) {
      const { nx, ny } = getNormalizedCoords(e);
      setDraftBox((prev) => (prev ? { ...prev, endX: nx, endY: ny } : null));
    }
  };

  const handleOverlayPointerUp = () => {
    if (draggingTextId) {
      setDraggingTextId(null);
      return;
    }
    if (draftStroke) {
      if (draftStroke.points.length >= 2) {
        addPageAnnotation(draftStroke);
      }
      setDraftStroke(null);
    } else if (draftBox) {
      const x = Math.min(draftBox.startX, draftBox.endX);
      const y = Math.min(draftBox.startY, draftBox.endY);
      const w = Math.abs(draftBox.endX - draftBox.startX);
      const h = Math.abs(draftBox.endY - draftBox.startY);
      if (w > 0.01 && h > 0.008) {
        addPageAnnotation({ kind: draftBox.kind, nx: x, ny: y, nw: w, nh: h });
      }
      setDraftBox(null);
    }
  };

  const rotateCurrentPage = (delta) => {
    setPageStates((prev) =>
      prev.map((ps, idx) =>
        idx === currentPage - 1 ? { ...ps, rotation: (ps.rotation + delta + 360) % 360 } : ps
      )
    );
  };

  const toggleDeleteCurrentPage = () => {
    setPageStates((prev) =>
      prev.map((ps, idx) =>
        idx === currentPage - 1 ? { ...ps, deleted: !ps.deleted } : ps
      )
    );
  };

  const resetEditor = () => {
    if (downloadInfo?.url) URL.revokeObjectURL(downloadInfo.url);
    setDownloadInfo(null);
    setFile(null);
    setNumPages(0);
    setCurrentPage(1);
    setPageStates([]);
    setAnnotations({});
    fileBytesRef.current = null;
    pdfDocProxyRef.current = null;
    setStatus({ type: null, message: '' });
  };

  const handleSavePdf = async () => {
    if (!fileBytesRef.current) return;
    const keptCount = pageStates.filter((p) => !p.deleted).length;
    if (keptCount === 0) {
      setStatus({ type: 'error', message: 'Cannot save a PDF with every page deleted.' });
      return;
    }

    setStatus({ type: 'loading', message: 'Burning edits & generating updated PDF...' });

    try {
      const srcDoc = await PDFDocument.load(fileBytesRef.current, { ignoreEncryption: true });
      const outDoc = await PDFDocument.create();
      const embeddedFonts = {
        helvetica: await outDoc.embedFont(StandardFonts.HelveticaBold),
        times: await outDoc.embedFont(StandardFonts.TimesRomanBold),
        courier: await outDoc.embedFont(StandardFonts.CourierBold),
      };

      const keptIndices = [];
      pageStates.forEach((ps, idx) => {
        if (!ps.deleted) keptIndices.push(idx);
      });

      const copiedPages = await outDoc.copyPages(srcDoc, keptIndices);
      let appliedEditsCount = 0;

      for (let i = 0; i < copiedPages.length; i++) {
        const origIndex = keptIndices[i];
        const pageNum = origIndex + 1;
        const page = copiedPages[i];
        const extraRot = pageStates[origIndex]?.rotation || 0;
        const origRot = page.getRotation().angle || 0;
        const totalRot = (origRot + extraRot) % 360;

        if (extraRot !== 0) {
          page.setRotation(degrees(totalRot));
          appliedEditsCount++;
        }

        outDoc.addPage(page);

        const pageAnns = annotations[pageNum] || [];
        if (pageAnns.length === 0) continue;

        const { width: rawW, height: rawH } = page.getSize();
        const isSwapped = totalRot === 90 || totalRot === 270;
        const visualW = isSwapped ? rawH : rawW;
        const visualH = isSwapped ? rawW : rawH;
        const pxToPt = visualW / Math.max(1, canvasDims.width);

        for (const ann of pageAnns) {
          appliedEditsCount++;

          if (ann.kind === 'whiteout' || ann.kind === 'highlight') {
            const p1 = visualToPdfPoint(ann.nx, ann.ny, rawW, rawH, totalRot);
            const p2 = visualToPdfPoint(ann.nx + ann.nw, ann.ny + ann.nh, rawW, rawH, totalRot);
            const rx = Math.min(p1.x, p2.x);
            const ry = Math.min(p1.y, p2.y);
            const rw = Math.abs(p2.x - p1.x);
            const rh = Math.abs(p2.y - p1.y);

            page.drawRectangle({
              x: rx,
              y: ry,
              width: rw,
              height: rh,
              color: ann.kind === 'whiteout' ? rgb(1, 1, 1) : rgb(0.98, 0.8, 0.08),
              opacity: ann.kind === 'whiteout' ? 1 : 0.35,
            });
          } else if (ann.kind === 'draw' && ann.points?.length >= 2) {
            const [r, g, b] = hexToRgbTuple(ann.color);
            for (let pIdx = 1; pIdx < ann.points.length; pIdx++) {
              const a = visualToPdfPoint(ann.points[pIdx - 1].nx, ann.points[pIdx - 1].ny, rawW, rawH, totalRot);
              const ptB = visualToPdfPoint(ann.points[pIdx].nx, ann.points[pIdx].ny, rawW, rawH, totalRot);
              page.drawLine({
                start: a,
                end: ptB,
                thickness: Math.max(1, (ann.strokeWidth || 3) * pxToPt),
                color: rgb(r, g, b),
              });
            }
          } else if (ann.kind === 'text' && ann.text) {
            const [r, g, b] = hexToRgbTuple(ann.color);
            const scaledFontSize = Math.max(8, Math.round((ann.fontSize || 16) * (visualH / Math.max(1, canvasDims.height))));
            const pt = visualToPdfPoint(ann.nx, ann.ny, rawW, rawH, totalRot);
            const chosenFont = embeddedFonts[ann.fontFamily] || embeddedFonts.helvetica;
            page.drawText(ann.text, {
              x: pt.x,
              y: pt.y,
              size: scaledFontSize,
              lineHeight: Math.round(scaledFontSize * 1.25),
              font: chosenFont,
              color: rgb(r, g, b),
              rotate: totalRot !== 0 ? degrees(totalRot) : undefined,
            });
          }
        }
      }

      const outBytes = await outDoc.save({ useObjectStreams: true });
      const blob = new Blob([outBytes], { type: 'application/pdf' });
      const outName = `edited_${file.name}`;
      if (downloadInfo?.url) URL.revokeObjectURL(downloadInfo.url);
      const url = URL.createObjectURL(blob);
      setDownloadInfo({ url, name: outName, size: blob.size, editCount: appliedEditsCount });

      const link = document.createElement('a');
      link.href = url;
      link.download = outName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      setStatus({
        type: 'success',
        message: `Saved ${outName} (${copiedPages.length} page${copiedPages.length > 1 ? 's' : ''}, ${appliedEditsCount} edit${appliedEditsCount === 1 ? '' : 's'} applied)!`,
      });
    } catch (err) {
      console.error(err);
      setStatus({ type: 'error', message: `Error saving edited PDF: ${err.message}` });
    }
  };

  const pageAnns = annotations[currentPage] || [];
  const activePageState = pageStates[currentPage - 1] || { rotation: 0, deleted: false };

  return (
    <div className="space-y-5">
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
          className={`flex flex-col items-center justify-center p-8 sm:p-12 border-2 border-dashed rounded-2xl cursor-pointer transition-all group ${
            isDragOver
              ? 'border-primary bg-primary/10 scale-[1.01]'
              : 'border-white/20 hover:border-primary/60 hover:bg-primary/[0.03]'
          }`}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragOver(false);
            loadPdfFile(e.dataTransfer.files[0]);
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragOver(true);
          }}
          onDragLeave={() => setIsDragOver(false)}
        >
          <div className="w-14 h-14 rounded-2xl bg-red-500/10 text-red-400 flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
            <FileUp className="w-7 h-7" />
          </div>
          <span className="text-lg font-bold text-white mb-1">Upload PDF to Edit Visually</span>
          <span className="text-sm text-muted-foreground text-center max-w-md mb-4">
            Add text, draw signatures, highlight clauses, cover unwanted text, rotate or delete pages directly in your browser.
          </span>
          <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] font-medium text-muted-foreground">
            <span className="px-2.5 py-1 rounded-full bg-white/5 border border-white/10">Format: .PDF</span>
            <span className="px-2.5 py-1 rounded-full bg-white/5 border border-white/10">Text • Draw • Highlight • Whiteout</span>
            <span className="px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center gap-1">
              <ShieldCheck className="w-3 h-3" /> Zero Uploads
            </span>
          </div>
          <input
            type="file"
            accept=".pdf,application/pdf"
            onChange={(e) => {
              loadPdfFile(e.target.files[0]);
              e.target.value = '';
            }}
            className="hidden"
          />
        </label>
      ) : (
        <div className="space-y-4">
          {/* Top Action & Save Bar */}
          <div className="p-4 rounded-2xl bg-zinc-900 border border-white/10 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {[
                { id: 'text', label: 'Add Text', icon: Type },
                { id: 'draw', label: 'Draw / Sign', icon: PenTool },
                { id: 'highlight', label: 'Highlight', icon: Highlighter },
                { id: 'whiteout', label: 'Whiteout', icon: Eraser },
                { id: 'erase', label: 'Remove Item', icon: MousePointer },
              ].map((tool) => {
                const Icon = tool.icon;
                const active = activeTool === tool.id;
                return (
                  <button
                    key={tool.id}
                    type="button"
                    onClick={() => setActiveTool(tool.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      active
                        ? 'bg-primary text-white shadow-md shadow-primary/25'
                        : 'bg-white/5 hover:bg-white/10 text-muted-foreground hover:text-white border border-white/10'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{tool.label}</span>
                  </button>
                );
              })}

              <button
                type="button"
                onClick={undoLastAnnotation}
                disabled={pageAnns.length === 0}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 disabled:opacity-35 border border-white/10 text-xs font-semibold text-white cursor-pointer"
                title="Undo last annotation on this page"
              >
                <Undo2 className="w-3.5 h-3.5" /> Undo
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={resetEditor}
                className="inline-flex items-center gap-1 px-3 py-2 text-xs text-red-400 hover:underline font-semibold"
              >
                <RefreshCw className="w-3.5 h-3.5" /> New File
              </button>

              {downloadInfo && (
                <a
                  href={downloadInfo.url}
                  download={downloadInfo.name}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download ({(downloadInfo.size / 1024).toFixed(0)} KB)</span>
                </a>
              )}

              <button
                type="button"
                onClick={handleSavePdf}
                disabled={status.type === 'loading'}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-primary hover:bg-primary/90 text-white text-xs sm:text-sm font-bold shadow-lg shadow-primary/25 transition-all cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Save Edited PDF</span>
              </button>
            </div>
          </div>

          {/* Contextual Tool Settings Row */}
          <div className="p-3.5 rounded-xl bg-white/5 border border-white/10 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              {activeTool === 'text' && (
                <>
                  <label className="text-xs font-bold text-white flex items-center gap-2">
                    Text:
                    <input
                      type="text"
                      value={textDraft}
                      onChange={(e) => setTextDraft(e.target.value)}
                      placeholder="Type text & click page..."
                      className="px-3 py-1.5 rounded-lg border border-white/15 bg-white/5 text-white text-xs w-44 outline-none focus:border-primary"
                    />
                  </label>
                  <label className="text-xs font-bold text-white flex items-center gap-2">
                    Size:
                    <select
                      value={fontSize}
                      onChange={(e) => setFontSize(Number(e.target.value))}
                      className="px-2 py-1.5 rounded-lg border border-white/15 bg-white/5 text-white text-xs outline-none"
                    >
                      {[12, 16, 20, 26, 34].map((sz) => (
                        <option key={sz} value={sz}>{sz}px</option>
                      ))}
                    </select>
                  </label>
                  <label className="text-xs font-bold text-white flex items-center gap-2">
                    Font:
                    <select
                      value={fontFamily}
                      onChange={(e) => setFontFamily(e.target.value)}
                      className="px-2 py-1.5 rounded-lg border border-white/15 bg-white/5 text-white text-xs outline-none"
                    >
                      <option value="helvetica">Sans-Serif</option>
                      <option value="times">Times Serif</option>
                      <option value="courier">Monospace</option>
                    </select>
                  </label>
                </>
              )}

              {(activeTool === 'text' || activeTool === 'draw') && (
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold text-muted-foreground mr-1">Color:</span>
                  {PEN_COLORS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setColorHex(c.hex)}
                      aria-label={c.label}
                      style={{ backgroundColor: c.hex }}
                      className={`w-6 h-6 rounded-full border border-white/30 cursor-pointer ${
                        colorHex === c.hex ? 'ring-2 ring-primary ring-offset-2 scale-110' : 'opacity-75 hover:opacity-100'
                      }`}
                    />
                  ))}
                </div>
              )}

              {activeTool === 'draw' && (
                <label className="text-xs font-bold text-white flex items-center gap-2">
                  Stroke:
                  <input
                    type="range"
                    min="2"
                    max="8"
                    value={strokeWidth}
                    onChange={(e) => setStrokeWidth(Number(e.target.value))}
                    className="w-20 accent-primary"
                  />
                </label>
              )}

              {activeTool === 'highlight' && (
                <span className="text-xs text-muted-foreground">Drag a rectangle across text on the page to highlight it in yellow.</span>
              )}
              {activeTool === 'whiteout' && (
                <span className="text-xs text-muted-foreground">Drag a white rectangle over text/areas to cover them cleanly.</span>
              )}
              {activeTool === 'erase' && (
                <span className="text-xs text-muted-foreground">Click any added text, highlight, whiteout, or drawing to remove it.</span>
              )}
            </div>

            {/* Page Controls */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => rotateCurrentPage(-90)}
                className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-white"
                title="Rotate page left"
                aria-label="Rotate current page left"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => rotateCurrentPage(90)}
                className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-white"
                title="Rotate page right"
                aria-label="Rotate current page right"
              >
                <RotateCw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={toggleDeleteCurrentPage}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                  activePageState.deleted
                    ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
                    : 'bg-red-500/10 border-red-500/20 text-red-400 hover:bg-red-500/20'
                }`}
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{activePageState.deleted ? 'Restore Page' : 'Delete Page'}</span>
              </button>

              <div className="flex items-center gap-1.5 pl-2 border-l border-white/10">
                <select
                  value={zoomScale}
                  onChange={(e) => setZoomScale(Number(e.target.value))}
                  aria-label="Editor zoom"
                  className="px-2 py-1 rounded-lg bg-white/5 border border-white/10 text-xs font-semibold text-white outline-none mr-1"
                >
                  <option value={1.0}>100%</option>
                  <option value={1.25}>125%</option>
                  <option value={1.5}>150%</option>
                </select>
                <button
                  type="button"
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={currentPage <= 1}
                  className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 disabled:opacity-35 border border-white/10 text-white"
                  aria-label="Previous page"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-xs font-bold text-white px-2">
                  Page {currentPage} / {numPages}
                </span>
                <button
                  type="button"
                  onClick={() => setCurrentPage((p) => Math.min(numPages, p + 1))}
                  disabled={currentPage >= numPages}
                  className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 disabled:opacity-35 border border-white/10 text-white"
                  aria-label="Next page"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Visual Page Stage */}
          <div className="p-4 sm:p-6 rounded-2xl bg-black/20 border border-white/10 overflow-x-auto flex justify-center">
            <div
              className="relative inline-block shadow-2xl rounded-lg overflow-hidden bg-white select-none"
              style={{ maxWidth: '100%' }}
            >
              <canvas ref={baseCanvasRef} className="block max-w-full h-auto" />

              {/* Interactive Overlay Layer */}
              <div
                ref={overlayRef}
                onPointerDown={handleOverlayPointerDown}
                onPointerMove={handleOverlayPointerMove}
                onPointerUp={handleOverlayPointerUp}
                style={{ touchAction: activeTool === 'draw' || activeTool === 'highlight' || activeTool === 'whiteout' ? 'none' : 'auto' }}
                className={`absolute inset-0 ${
                  activePageState.deleted
                    ? 'bg-black/60 flex items-center justify-center cursor-not-allowed'
                    : activeTool === 'text'
                      ? 'cursor-text'
                      : activeTool === 'erase'
                        ? 'cursor-pointer'
                        : 'cursor-crosshair'
                }`}
              >
                {activePageState.deleted ? (
                  <span className="px-4 py-2 rounded-xl bg-red-600 text-white text-sm font-bold shadow-lg keep-white">
                    Page Marked for Deletion
                  </span>
                ) : (
                  <>
                    {/* Vector SVG layer for strokes, highlights & whiteouts */}
                    <svg
                      viewBox="0 0 100 100"
                      preserveAspectRatio="none"
                      className="absolute inset-0 w-full h-full pointer-events-none"
                    >
                      {pageAnns.map((ann) => {
                        if (ann.kind === 'highlight') {
                          return (
                            <rect
                              key={ann.id}
                              x={ann.nx * 100}
                              y={ann.ny * 100}
                              width={ann.nw * 100}
                              height={ann.nh * 100}
                              fill="rgba(250, 204, 21, 0.38)"
                            />
                          );
                        }
                        if (ann.kind === 'whiteout') {
                          return (
                            <rect
                              key={ann.id}
                              x={ann.nx * 100}
                              y={ann.ny * 100}
                              width={ann.nw * 100}
                              height={ann.nh * 100}
                              fill="#ffffff"
                            />
                          );
                        }
                        if (ann.kind === 'draw' && ann.points?.length >= 2) {
                          const d = ann.points
                            .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${(pt.nx * 100).toFixed(2)} ${(pt.ny * 100).toFixed(2)}`)
                            .join(' ');
                          return (
                            <path
                              key={ann.id}
                              d={d}
                              fill="none"
                              stroke={ann.color || '#0f172a'}
                              strokeWidth={Math.max(0.35, (ann.strokeWidth || 3) * 0.14)}
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          );
                        }
                        return null;
                      })}

                      {draftStroke && draftStroke.points.length >= 2 && (
                        <path
                          d={draftStroke.points
                            .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${(pt.nx * 100).toFixed(2)} ${(pt.ny * 100).toFixed(2)}`)
                            .join(' ')}
                          fill="none"
                          stroke={draftStroke.color}
                          strokeWidth={Math.max(0.35, (draftStroke.strokeWidth || 3) * 0.14)}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      )}

                      {draftBox && (
                        <rect
                          x={Math.min(draftBox.startX, draftBox.endX) * 100}
                          y={Math.min(draftBox.startY, draftBox.endY) * 100}
                          width={Math.abs(draftBox.endX - draftBox.startX) * 100}
                          height={Math.abs(draftBox.endY - draftBox.startY) * 100}
                          fill={draftBox.kind === 'whiteout' ? 'rgba(255,255,255,0.92)' : 'rgba(250, 204, 21, 0.38)'}
                          stroke="#2563eb"
                          strokeWidth="0.3"
                        />
                      )}
                    </svg>

                    {/* Clickable Text Annotations & Erase Handles */}
                    {pageAnns.map((ann) => {
                      if (ann.kind === 'text') {
                        return (
                          <div
                            key={ann.id}
                            data-annotation-item="true"
                            onPointerDown={(e) => {
                              e.stopPropagation();
                              if (activeTool === 'erase') {
                                removeAnnotation(ann.id);
                              } else {
                                overlayRef.current?.setPointerCapture?.(e.pointerId);
                                setDraggingTextId(ann.id);
                              }
                            }}
                            style={{
                              left: `${ann.nx * 100}%`,
                              top: `${ann.ny * 100}%`,
                              fontSize: `${ann.fontSize}px`,
                              color: ann.color,
                              fontFamily: ann.fontFamily === 'times' ? 'Georgia, serif' : ann.fontFamily === 'courier' ? 'monospace' : 'sans-serif',
                              transform: 'translateY(-80%)',
                            }}
                            title={activeTool === 'erase' ? 'Click to delete annotation' : 'Drag to reposition'}
                            className={`absolute font-bold leading-none whitespace-pre px-1 rounded ${
                              activeTool === 'erase'
                                ? 'ring-2 ring-red-500 bg-red-500/10 cursor-pointer'
                                : 'hover:ring-1 hover:ring-primary/60 cursor-move'
                            }`}
                          >
                            {ann.text}
                          </div>
                        );
                      }

                      if (activeTool === 'erase' && (ann.kind === 'highlight' || ann.kind === 'whiteout')) {
                        return (
                          <div
                            key={`del-${ann.id}`}
                            data-annotation-item="true"
                            onClick={(e) => {
                              e.stopPropagation();
                              removeAnnotation(ann.id);
                            }}
                            style={{
                              left: `${ann.nx * 100}%`,
                              top: `${ann.ny * 100}%`,
                              width: `${ann.nw * 100}%`,
                              height: `${ann.nh * 100}%`,
                            }}
                            title="Click to remove box"
                            className="absolute border-2 border-dashed border-red-500 bg-red-500/10 cursor-pointer"
                          />
                        );
                      }

                      if (activeTool === 'erase' && ann.kind === 'draw' && ann.points?.length > 0) {
                        const first = ann.points[0];
                        return (
                          <button
                            key={`del-draw-${ann.id}`}
                            type="button"
                            data-annotation-item="true"
                            onClick={(e) => {
                              e.stopPropagation();
                              removeAnnotation(ann.id);
                            }}
                            style={{ left: `${first.nx * 100}%`, top: `${first.ny * 100}%` }}
                            className="absolute -translate-x-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-red-600 text-white text-[10px] font-bold shadow cursor-pointer keep-white"
                            title="Remove freehand stroke"
                          >
                            ✕
                          </button>
                        );
                      }

                      return null;
                    })}
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
