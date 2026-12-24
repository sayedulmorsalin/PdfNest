import { useState, useEffect } from 'react';
import { FileUp, CheckCircle, AlertCircle, Loader, FileText, Download } from 'lucide-react';
import { convertWordToPdf } from '../../utils/wordConverter';
import { useFileTransfer } from '../../context/FileTransferContext';

function isDocxFile(f) {
  return f && f.size > 0 && (
    f.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
    f.name.toLowerCase().endsWith('.docx')
  );
}

export default function WordToPdfTool() {
  const { consumeTransferredFiles } = useFileTransfer();
  const [file, setFile] = useState(null);
  const [status, setStatus] = useState({ type: null, message: '' });
  const [downloadInfo, setDownloadInfo] = useState(null);

  useEffect(() => {
    return () => {
      if (downloadInfo?.url) URL.revokeObjectURL(downloadInfo.url);
    };
  }, [downloadInfo]);

  const selectFile = (uploaded) => {
    if (!uploaded) return;
    const lower = uploaded.name.toLowerCase();
    if (lower.endsWith('.doc') && !lower.endsWith('.docx')) {
      setStatus({
        type: 'error',
        message: 'Legacy binary .doc files (Word 97-2003) are not supported directly in-browser. Please Save As .docx in Word or Google Docs first.',
      });
      return;
    }
    if (isDocxFile(uploaded)) {
      if (downloadInfo?.url) URL.revokeObjectURL(downloadInfo.url);
      setDownloadInfo(null);
      setFile(uploaded);
      setStatus({ type: null, message: '' });
    } else {
      setStatus({ type: 'error', message: 'Please select a valid, non-empty Word (.docx) file.' });
    }
  };

  useEffect(() => {
    const transferred = consumeTransferredFiles().find(isDocxFile);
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
      setStatus({ type: 'error', message: 'Please select a Word (.docx) document first.' });
      return;
    }

    setStatus({ type: 'loading', message: 'Starting Word to PDF conversion...' });

    try {
      const result = await convertWordToPdf(file, msg => setStatus({ type: 'loading', message: msg }));
      if (result?.url) {
        if (downloadInfo?.url) URL.revokeObjectURL(downloadInfo.url);
        setDownloadInfo({ url: result.url, name: result.fileName, size: result.size });
      }
      setStatus({ type: 'success', message: '✅ PDF downloaded successfully!' });
    } catch (err) {
      console.error(err);
      setStatus({ type: 'error', message: `❌ Error converting Word to PDF: ${err.message}` });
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
          className="flex flex-col items-center justify-center p-8 border-2 border-dashed border-white/20 rounded-xl cursor-pointer hover:border-primary/50 transition-colors group"
          onDrop={handleDrop}
          onDragOver={e => e.preventDefault()}
        >
          <FileText className="w-12 h-12 text-muted-foreground group-hover:text-primary transition-colors mb-4" />
          <span className="text-lg font-semibold text-white mb-1">Upload Word Document</span>
          <span className="text-sm text-muted-foreground">Select a .docx file to convert to PDF</span>
          <input type="file" accept=".docx,.doc,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={handleFileChange} className="hidden" />
        </label>
      ) : (
        <div className="p-4 bg-white/5 rounded-xl border border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="text-2xl">📝</span>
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
        <div className="p-6 bg-zinc-900 border border-white/10 rounded-xl flex flex-wrap justify-between items-center gap-4">
          <div>
            <h4 className="text-sm font-semibold text-white mb-1">Ready to convert</h4>
            <p className="text-xs text-muted-foreground">
              Converts Word tables, headings, fonts, and styles to high-fidelity PDF.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 ml-auto">
            {downloadInfo && (
              <a
                href={downloadInfo.url}
                download={downloadInfo.name}
                className="flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs sm:text-sm transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>Download PDF ({(downloadInfo.size / 1024).toFixed(0)} KB)</span>
              </a>
            )}
            <button
              type="button"
              onClick={handleConvert}
              disabled={status.type === 'loading'}
              className="flex items-center gap-2 px-6 py-3 bg-primary text-primary-foreground font-semibold rounded-xl hover:bg-primary/90 disabled:opacity-50 transition-all shadow-lg shadow-primary/20 text-sm shrink-0"
            >
              {status.type === 'loading' ? (
                <>
                  <Loader className="w-4 h-4 animate-spin" />
                  Converting...
                </>
              ) : (
                <>
                  <FileUp className="w-4 h-4" />
                  Convert to PDF
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
