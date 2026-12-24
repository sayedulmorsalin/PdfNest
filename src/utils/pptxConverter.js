import { UDocClient } from '@docmentis/udoc-viewer';
import { jsPDF } from 'jspdf';
import { triggerDownload, convertPdfToPptx as convertPdfToPptxBrowser } from './pdfConverter';
import { tryServerConvert } from './serverConverter';

/**
 * High-Fidelity PPTX to PDF Converter
 * 1) Tries local server Microsoft PowerPoint COM Automation / LibreOffice (/api/convert/pptx-to-pdf)
 * 2) Falls back to browser WebAssembly (@docmentis/udoc-viewer + jsPDF)
 */
export async function convertPptxToPdf(file, onProgress) {
  onProgress('Starting PowerPoint to PDF conversion...');

  // Try server engine first (localhost only)
  const serverResult = await tryServerConvert(file, '/api/convert/pptx-to-pdf', 'pdf', onProgress);
  if (serverResult) return serverResult;

  // Guard against legacy binary .ppt files unsupported by WebAssembly OOXML parser
  if (file.name.toLowerCase().endsWith('.ppt') && !file.name.toLowerCase().endsWith('.pptx')) {
    throw new Error('Legacy binary .ppt files (PowerPoint 97-2003) are not supported directly in browser mode. Please Save As .pptx in PowerPoint or Google Slides first.');
  }

  // Browser-based fallback via WebAssembly @docmentis/udoc-viewer + jsPDF
  let client = null;
  let viewer = null;

  try {
    onProgress('Loading built-in WebAssembly PowerPoint engine (~8.6 MB on first run)...');
    client = await UDocClient.create({
      googleFonts: true,
      disableUpdateCheck: true,
    });

    viewer = await client.createViewer({});

    onProgress('Loading presentation into browser engine...');
    await viewer.load(file);

    const count = viewer.pageCount;
    if (!count || count === 0) {
      throw new Error('No slides found in the presentation.');
    }

    onProgress(`Rendering ${count} slide${count > 1 ? 's' : ''} at high resolution...`);

    let doc = null;
    const scale = count <= 15 ? 3 : 2.5;
    const usePng = count <= 12;

    for (let i = 0; i < count; i++) {
      onProgress(`Rendering slide ${i + 1} of ${count} at high DPI...`);

      const pageInfo = await viewer.getPageInfo(i);
      const widthPt = pageInfo.width;
      const heightPt = pageInfo.height;

      const blob = await viewer.renderPage(i, {
        scale,
        format: 'blob',
        imageType: usePng ? 'image/png' : 'image/jpeg',
        ...(usePng ? {} : { quality: 0.95 }),
        force: true,
      });

      const imgDataUrl = await blobToDataUrl(blob);
      const orientation = widthPt > heightPt ? 'landscape' : 'portrait';

      if (i === 0) {
        doc = new jsPDF({
          orientation,
          unit: 'pt',
          format: [widthPt, heightPt],
          compress: true,
        });
      } else {
        doc.addPage([widthPt, heightPt], orientation);
      }

      doc.addImage(imgDataUrl, usePng ? 'PNG' : 'JPEG', 0, 0, widthPt, heightPt, undefined, 'MEDIUM');
    }

    onProgress('Finalizing PDF document...');
    const pdfBlob = doc.output('blob');
    const baseName = (file.name || 'presentation').replace(/\.[^/.]+$/, '').replace(/[^a-z0-9\-_ ]/gi, '_');
    return triggerDownload(pdfBlob, `${baseName}.pdf`, { autoRevokeMs: 0 });

  } catch (error) {
    console.error('[pptxConverter] WebAssembly conversion error:', error);
    throw new Error(error.message || 'PowerPoint conversion failed');
  } finally {
    if (viewer) {
      try { viewer.destroy(); } catch { /* ignore */ }
    }
    if (client) {
      try { client.destroy(); } catch { /* ignore */ }
    }
  }
}

/**
 * High-Fidelity PDF to PPTX Converter
 * 1) Tries local server LibreOffice Impress / Office COM (/api/convert/pdf-to-pptx)
 * 2) Falls back to browser PptxGenJS text hierarchy extraction
 */
export async function convertPdfToPptx(file, onProgress, mode = 'editable') {
  onProgress('Starting PDF to PowerPoint conversion...');

  // Try server engine first
  const serverResult = await tryServerConvert(file, '/api/convert/pdf-to-pptx', 'pptx', onProgress);
  if (serverResult) return serverResult;

  // Browser-based fallback
  return convertPdfToPptxBrowser(file, onProgress, mode);
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Failed to read slide image data'));
    reader.readAsDataURL(blob);
  });
}
