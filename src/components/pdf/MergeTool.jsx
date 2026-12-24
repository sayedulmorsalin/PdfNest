import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { PDFDocument } from 'pdf-lib';
import { Merge, FileUp, ArrowUp, ArrowDown, Trash2, CheckCircle, AlertCircle, Loader, ShieldCheck, ArrowRight, Download } from 'lucide-react';
import { useFileTransfer } from '../../context/FileTransferContext';

function isPdfFile(f) {
  return f && f.size > 0 && (f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf'));
}

export default function MergeTool() {
  const navigate = useNavigate();
  const { consumeTransferredFiles, setTransferredFiles } = useFileTransfer();
  const [files, setFiles] = useState([]);
  const [status, setStatus] = useState({ type: null, message: '' });
  const [isDragOver, setIsDragOver] = useState(false);
  const [mergedOutput, setMergedOutput] = useState(null); // { url, blob, name }

  useEffect(() => {
    return () => {
      if (mergedOutput?.url) URL.revokeObjectURL(mergedOutput.url);
    };
  }, [mergedOutput]);

  const appendFiles = (fileList) => {
    const incoming = Array.from(fileList || []);
    const uploaded = incoming.filter(isPdfFile);
    if (uploaded.length > 0) {
      if (mergedOutput?.url) URL.revokeObjectURL(mergedOutput.url);
      setMergedOutput(null);
      setFiles((prev) => [...prev, ...uploaded]);
      setStatus({ type: null, message: '' });
    } else if (incoming.length > 0) {
      setStatus({ type: 'error', message: 'Please select valid, non-empty PDF (.pdf) files.' });
    }
  };

  useEffect(() => {
    const transferred = consumeTransferredFiles().filter(isPdfFile);
    if (transferred.length > 0) {
      setFiles(transferred);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleFileChange = (e) => {
    appendFiles(e.target.files);
    e.target.value = '';
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragOver(false);
    appendFiles(e.dataTransfer.files);
  };

  const moveUp = (idx) => {
    if (idx === 0) return;
    setFiles((prev) => {
      const newFiles = [...prev];
      [newFiles[idx - 1], newFiles[idx]] = [newFiles[idx], newFiles[idx - 1]];
      return newFiles;
    });
  };

  const moveDown = (idx) => {
    if (idx === files.length - 1) return;
    setFiles((prev) => {
      const newFiles = [...prev];
      [newFiles[idx], newFiles[idx + 1]] = [newFiles[idx + 1], newFiles[idx]];
      return newFiles;
    });
  };

  const removeFile = (idx) => {
    setFiles((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleMerge = async () => {
    if (files.length < 2) {
      setStatus({ type: 'error', message: 'Please select at least 2 PDF files to merge.' });
      return;
    }

    setStatus({ type: 'loading', message: 'Merging PDF documents cleanly in your browser...' });

    try {
      const mergedPdf = await PDFDocument.create();

      for (const file of files) {
        const arrayBuffer = await file.arrayBuffer();
        const pdf = await PDFDocument.load(arrayBuffer, { ignoreEncryption: true });
        const copiedPages = await mergedPdf.copyPages(pdf, pdf.getPageIndices());
        copiedPages.forEach((page) => mergedPdf.addPage(page));
      }

      const mergedPdfBytes = await mergedPdf.save({ useObjectStreams: true });
      const blob = new Blob([mergedPdfBytes], { type: 'application/pdf' });
      const outName = 'merged_document.pdf';
      if (mergedOutput?.url) URL.revokeObjectURL(mergedOutput.url);
      const url = URL.createObjectURL(blob);
      setMergedOutput({ url, blob, name: outName });

      const link = document.createElement('a');
      link.href = url;
      link.download = outName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      setStatus({ type: 'success', message: `Successfully merged ${files.length} PDFs!` });
    } catch (err) {
      console.error(err);
      setStatus({ type: 'error', message: `Error merging PDFs: ${err.message}` });
    }
  };

  const chainOutputTo = (targetPath) => {
    if (!mergedOutput?.blob) return;
    setTransferredFiles([new File([mergedOutput.blob], mergedOutput.name, { type: 'application/pdf' })]);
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

      {/* Upload Zone */}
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
        <div className="w-14 h-14 rounded-2xl bg-rose-500/10 text-rose-400 flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
          <FileUp className="w-7 h-7" />
        </div>
        <span className="text-lg font-bold text-white mb-1">
          {files.length > 0 ? 'Add More PDF Files' : 'Upload PDF Files to Merge'}
        </span>
        <span className="text-sm text-muted-foreground mb-4 text-center">
          Select or drop 2 or more PDF files to combine into one ordered document
        </span>
        <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] font-medium text-muted-foreground">
          <span className="px-2.5 py-1 rounded-full bg-white/5 border border-white/10">Format: .PDF</span>
          <span className="px-2.5 py-1 rounded-full bg-white/5 border border-white/10">Max Tested: 100 MB</span>
          <span className="px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center gap-1">
            <ShieldCheck className="w-3 h-3" /> Zero Uploads
          </span>
        </div>
        <input type="file" multiple accept=".pdf,application/pdf" onChange={handleFileChange} className="hidden" />
      </label>

      {files.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white">Files to Merge ({files.length}):</h3>
            <button
              type="button"
              onClick={() => {
                setFiles([]);
                setStatus({ type: null, message: '' });
              }}
              className="text-xs text-red-400 hover:underline font-medium"
            >
              Clear All
            </button>
          </div>
          <div className="space-y-2">
            {files.map((file, idx) => (
              <div key={`${file.name}-${idx}`} className="p-3.5 bg-white/5 rounded-xl flex items-center justify-between border border-white/10">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="text-sm text-primary font-mono font-bold w-5 shrink-0">{idx + 1}.</span>
                  <span className="text-sm font-medium text-white max-w-xs md:max-w-md truncate">{file.name}</span>
                  <span className="text-xs text-muted-foreground shrink-0">({(file.size / 1024 / 1024).toFixed(2)} MB)</span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => moveUp(idx)}
                    disabled={idx === 0}
                    className="p-1.5 rounded hover:bg-white/10 text-muted-foreground hover:text-white disabled:opacity-30 disabled:pointer-events-none transition-colors"
                    title="Move Up"
                    aria-label={`Move ${file.name} up`}
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveDown(idx)}
                    disabled={idx === files.length - 1}
                    className="p-1.5 rounded hover:bg-white/10 text-muted-foreground hover:text-white disabled:opacity-30 disabled:pointer-events-none transition-colors"
                    title="Move Down"
                    aria-label={`Move ${file.name} down`}
                  >
                    <ArrowDown className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeFile(idx)}
                    className="p-1.5 rounded hover:bg-red-500/10 text-muted-foreground hover:text-red-400 transition-colors ml-2"
                    title="Remove File"
                    aria-label={`Remove ${file.name}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="pt-4 flex flex-wrap items-center justify-between gap-3">
            {mergedOutput && (
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={mergedOutput.url}
                  download={mergedOutput.name}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold transition-colors"
                >
                  <Download className="w-4 h-4" /> Download Merged
                </a>
                <button
                  type="button"
                  onClick={() => chainOutputTo('/compress-pdf/')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-white text-xs font-semibold transition-colors"
                >
                  <span>Next: Compress It</span>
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
              onClick={handleMerge}
              disabled={files.length < 2 || status.type === 'loading'}
              className="flex items-center gap-2 px-6 py-3 bg-primary text-white font-bold rounded-xl hover:bg-primary/90 disabled:opacity-50 disabled:pointer-events-none transition-all shadow-lg shadow-primary/25 cursor-pointer ml-auto"
            >
              <Merge className="w-5 h-5" />
              <span>Merge {files.length} PDF{files.length > 1 ? 's' : ''}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
