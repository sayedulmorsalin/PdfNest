import { useState, useEffect } from 'react';
import { CheckCircle, AlertCircle, Loader, Presentation, Download, AlignLeft, Image } from 'lucide-react';
import { convertPdfToPptx } from '../../utils/pptxConverter';
import { useFileTransfer } from '../../context/FileTransferContext';

function isPdfFile(f) {
  return f && f.size > 0 && (f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf'));
}

export default function PdfToPptxTool() {
  const { consumeTransferredFiles } = useFileTransfer();
  const [file, setFile] = useState(null);
  const [mode, setMode] = useState('editable'); // 'editable' | 'visual'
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

    setStatus({ type: 'loading', message: 'Starting conversion...' });

    try {
      const result = await convertPdfToPptx(file, msg => setStatus({ type: 'loading', message: msg }), mode);
      if (result?.url) {
        if (downloadInfo?.url) URL.revokeObjectURL(downloadInfo.url);
        setDownloadInfo({ url: result.url, name: result.fileName, size: result.size });
      }
      setStatus({ type: 'success', message: '✅ PowerPoint downloaded successfully!' });
    } catch (err) {
      console.error(err);
      setStatus({ type: 'error', message: `❌ Error converting PDF: ${err.message}` });
    }
  };

  return (
    <div className="space-y-6">
      {status.type && (
        <div className={`flex items-center gap-3 p-4 rounded-lg border text-sm ${status.type === 'loading' ? 'bg-blue-500/10 border-blue-500/30 text-blue-300' :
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
          className="flex flex-col items-center justify-center p-8 border-2 border-dashed border-white/20 rounded-xl cursor-pointer hover:border-primary/50 transition-colors group"
          onDrop={handleDrop}
          onDragOver={e => e.preventDefault()}
        >
          <Presentation className="w-12 h-12 text-muted-foreground group-hover:text-primary transition-colors mb-4" />
          <span className="text-lg font-semibold text-white mb-1">Upload PDF File</span>
          <span className="text-sm text-muted-foreground">Select PDF to convert to PowerPoint</span>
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
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {[
              { id: 'editable', label: 'Editable Slides (Smart Layout)', desc: 'Converts text, headings & bullets cleanly; preserves diagram slides', icon: AlignLeft },
              { id: 'visual', label: 'Visual Replica (202 DPI HD)', desc: 'Pixel-exact high-DPI page slides for complex charts & layouts', icon: Image },
            ].map((m) => {
              const Icon = m.icon;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMode(m.id)}
                  className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                    mode === m.id ? 'border-primary bg-primary/10' : 'border-white/10 bg-white/5 hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center gap-2 text-sm font-bold text-white mb-0.5">
                    <Icon className="w-4 h-4 text-primary" />
                    <span>{m.label}</span>
                  </div>
                  <p className="text-xs text-muted-foreground">{m.desc}</p>
                </button>
              );
            })}
          </div>

          <div className="pt-2 border-t border-white/10 flex flex-wrap justify-between items-center gap-3">
            {downloadInfo ? (
              <a
                href={downloadInfo.url}
                download={downloadInfo.name}
                className="flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs sm:text-sm transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>Download PPTX ({(downloadInfo.size / 1024).toFixed(0)} KB)</span>
              </a>
            ) : (
              <span className="text-xs text-muted-foreground">Preserves PDF page aspect ratio cleanly.</span>
            )}
            <button
              type="button"
              onClick={handleConvert}
              disabled={status.type === 'loading'}
              className="flex items-center gap-2 px-6 py-3 bg-primary text-primary-foreground font-semibold rounded-xl hover:bg-primary/90 disabled:opacity-50 disabled:pointer-events-none transition-all shadow-lg shadow-primary/20 cursor-pointer text-sm ml-auto"
            >
              <Presentation className="w-4 h-4" />
              Convert to PowerPoint
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
