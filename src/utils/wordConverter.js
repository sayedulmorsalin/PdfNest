import { UDocClient } from '@docmentis/udoc-viewer';
import { jsPDF } from 'jspdf';
import { pdfjsLib, configurePdfWorker } from './pdfWorker';
import { tryServerConvert } from './serverConverter';
import { triggerDownload, classifyLines } from './pdfConverter';
import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  HeadingLevel,
  ImageRun,
  AlignmentType,
  LevelFormat,
  Table,
  TableRow,
  TableCell,
  BorderStyle,
  WidthType,
  ExternalHyperlink,
  convertInchesToTwip,
} from 'docx';

const INVISIBLE_BORDERS = {
  top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  insideHorizontal: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  insideVertical: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
};

/**
 * Word to PDF Converter
 * 1) Tries local Microsoft Word COM Automation / LibreOffice server (/api/convert/word-to-pdf) when on localhost
 * 2) Falls back to browser WebAssembly (@docmentis/udoc-viewer + jsPDF) at up to 216 DPI crisp PNG/JPEG
 */
export async function convertWordToPdf(file, onProgress) {
  onProgress('Starting Word to PDF conversion...');

  // Try server engine first (localhost only)
  const serverResult = await tryServerConvert(file, '/api/convert/word-to-pdf', 'pdf', onProgress);
  if (serverResult) return serverResult;

  if (file.name.toLowerCase().endsWith('.doc') && !file.name.toLowerCase().endsWith('.docx')) {
    throw new Error('Legacy binary .doc files (Word 97-2003) are not supported directly in browser mode. Please Save As .docx in Microsoft Word or Google Docs first.');
  }

  let client = null;
  let viewer = null;

  try {
    onProgress('Loading built-in WebAssembly document engine (~8.6 MB on first run)...');
    client = await UDocClient.create({ googleFonts: true, disableUpdateCheck: true });
    viewer = await client.createViewer({});

    onProgress('Loading Word document into browser engine...');
    await viewer.load(file);

    const count = viewer.pageCount;
    if (!count || count === 0) {
      throw new Error('No pages found in the document.');
    }

    onProgress(`Rendering ${count} page${count > 1 ? 's' : ''} at high resolution...`);

    let doc = null;
    const scale = count <= 15 ? 3 : 2.5; // 216 DPI for crisp typography
    const usePng = count <= 12;

    for (let i = 0; i < count; i++) {
      onProgress(`Rendering page ${i + 1} of ${count} (${Math.round(scale * 72)} DPI)...`);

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
    const baseName = (file.name || 'document').replace(/\.[^/.]+$/, '').replace(/[^a-z0-9\-_ ]/gi, '_');
    return triggerDownload(pdfBlob, `${baseName}.pdf`, { autoRevokeMs: 0 });
  } catch (error) {
    console.error('[wordConverter] WebAssembly conversion error:', error);
    throw new Error(error.message || 'Word to PDF conversion failed');
  } finally {
    if (viewer) try { viewer.destroy(); } catch { /* ignore */ }
    if (client) try { client.destroy(); } catch { /* ignore */ }
  }
}

/**
 * PDF to Word Converter
 *
 * mode = 'text'  (default) → editable headings, bold/italic runs, hyperlinks, multi-column tables, bullets & spacing
 * mode = 'image'           → embed crisp 187-216 DPI page visuals (exact layout)
 */
export async function convertPdfToWord(file, onProgress, mode = 'text') {
  onProgress('Checking for high-fidelity engine...');
  const serverResult = await tryServerConvert(file, '/api/convert/pdf-to-word', 'docx', onProgress);
  if (serverResult) return serverResult;

  onProgress('Loading PDF document into browser engine...');
  configurePdfWorker();

  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  const numPages = pdf.numPages;

  if (!numPages || numPages === 0) throw new Error('No pages found in PDF.');

  if (mode === 'image') {
    return await convertPdfToWordImageMode(file, pdf, numPages, onProgress);
  }

  return await convertPdfToWordTextMode(file, pdf, numPages, onProgress);
}

// ─── IMAGE MODE ─────────────────────────────────────────────────────────────

async function convertPdfToWordImageMode(file, pdf, numPages, onProgress) {
  onProgress(`Rendering ${numPages} page${numPages > 1 ? 's' : ''} at crisp resolution...`);

  const pages = [];
  for (let pageNum = 1; pageNum <= numPages; pageNum++) {
    onProgress(`Converting page ${pageNum} of ${numPages} to HD image...`);
    const result = await renderPageToImageBuffer(pdf, pageNum);
    pages.push(result);
  }

  onProgress('Assembling Word document with full-page visuals...');

  const sections = pages.map(({ uint8Array, displayW, displayH, twipsW, twipsH }) => ({
    properties: {
      page: {
        size: { width: twipsW, height: twipsH },
        margin: { top: 0, right: 0, bottom: 0, left: 0 },
      },
    },
    children: [
      new Paragraph({
        children: [
          new ImageRun({
            type: 'png',
            data: uint8Array,
            transformation: { width: displayW, height: displayH },
          }),
        ],
        spacing: { before: 0, after: 0 },
      }),
    ],
  }));

  onProgress('Finalizing .docx document...');
  const doc = new Document({ sections });

  const docBlob = await Packer.toBlob(doc);
  const baseName = (file.name || 'document').replace(/\.[^/.]+$/, '').replace(/[^a-z0-9\-_ ]/gi, '_');
  return triggerDownload(docBlob, `${baseName}.docx`, { autoRevokeMs: 0 });
}

// ─── TEXT / STRUCTURE MODE ───────────────────────────────────────────────────

async function convertPdfToWordTextMode(file, pdf, numPages, onProgress) {
  onProgress('Extracting typography, tables, hyperlinks & page layout...');

  const IMAGE_OPS = new Set([
    pdfjsLib.OPS.paintImageXObject,
    pdfjsLib.OPS.paintInlineImageXObject,
    pdfjsLib.OPS.paintImageXObjectRepeat,
  ]);

  const allPageData = [];
  let firstPageDims = { width: 612, height: 792 };

  for (let pageNum = 1; pageNum <= numPages; pageNum++) {
    onProgress(`Analysing page ${pageNum} of ${numPages}...`);
    const page = await pdf.getPage(pageNum);
    const vp = page.getViewport({ scale: 1.0 });
    if (pageNum === 1) {
      firstPageDims = { width: vp.width, height: vp.height };
    }

    let linkAnnotations = [];
    try {
      const annots = await page.getAnnotations();
      linkAnnotations = annots
        .filter((a) => a.subtype === 'Link' && a.url && Array.isArray(a.rect))
        .map((a) => ({
          url: a.url,
          x1: Math.min(a.rect[0], a.rect[2]),
          x2: Math.max(a.rect[0], a.rect[2]),
          // convert bottom-up rect y into top-down y
          y1: vp.height - Math.max(a.rect[1], a.rect[3]),
          y2: vp.height - Math.min(a.rect[1], a.rect[3]),
        }));
    } catch {
      linkAnnotations = [];
    }

    let hasEmbeddedImages = false;
    try {
      const opList = await page.getOperatorList();
      hasEmbeddedImages = opList.fnArray.some((fn) => IMAGE_OPS.has(fn));
    } catch {
      hasEmbeddedImages = false;
    }

    const pageLines = await extractPageLines(page, vp, linkAnnotations);
    allPageData.push({
      pageNum,
      pageWidth: vp.width,
      pageHeight: vp.height,
      lines: pageLines,
      hasText: pageLines.length > 0,
      hasEmbeddedImages,
    });
  }

  const allTextLines = [];
  for (const pg of allPageData) {
    if (pg.hasText) {
      for (const line of pg.lines) {
        allTextLines.push({ ...line, page: pg.pageNum });
      }
    }
  }

  if (allTextLines.length === 0) {
    onProgress('No extractable text found — rendering high-res pages into Word...');
    return await convertPdfToWordImageMode(file, pdf, numPages, onProgress);
  }

  const classifiedLines = classifyLines(allTextLines);
  const linesByPage = new Map();
  for (const line of classifiedLines) {
    if (!linesByPage.has(line.page)) linesByPage.set(line.page, []);
    linesByPage.get(line.page).push(line);
  }

  const numberingConfig = {
    config: [
      {
        reference: 'bullet-list',
        levels: [
          {
            level: 0,
            format: LevelFormat.BULLET,
            text: '•',
            alignment: AlignmentType.LEFT,
            style: {
              paragraph: { indent: { left: convertInchesToTwip(0.5), hanging: convertInchesToTwip(0.25) } },
            },
          },
        ],
      },
      {
        reference: 'numbered-list',
        levels: [
          {
            level: 0,
            format: LevelFormat.DECIMAL,
            text: '%1.',
            alignment: AlignmentType.LEFT,
            style: {
              paragraph: { indent: { left: convertInchesToTwip(0.5), hanging: convertInchesToTwip(0.25) } },
            },
          },
        ],
      },
    ],
  };

  onProgress('Reconstructing formatted Word sections & tables...');
  const children = [];

  for (let idx = 0; idx < allPageData.length; idx++) {
    const pg = allPageData[idx];
    if (idx > 0) {
      children.push(new Paragraph({ pageBreakBefore: true, children: [] }));
    }

    // Scanned/image-only pages (or diagram pages with very few sparse OCR strings) embed crisp page visual
    if (!pg.hasText || (pg.hasEmbeddedImages && pg.lines.length < 10)) {
      onProgress(`Page ${pg.pageNum} contains complex graphics/scans — embedding crisp visual...`);
      const { uint8Array, displayW, displayH } = await renderPageToImageBuffer(pdf, pg.pageNum);
      children.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [
            new ImageRun({
              type: 'png',
              data: uint8Array,
              transformation: {
                width: Math.min(displayW, 624),
                height: Math.round(displayH * Math.min(1, 624 / displayW)),
              },
            }),
          ],
        })
      );
      if (!pg.hasText) continue;
    }

    const pageClassified = linesByPage.get(pg.pageNum) || [];
    let i = 0;
    let prevY = null;

    while (i < pageClassified.length) {
      const line = pageClassified[i];

      // Check for consecutive multi-column rows -> emit a clean borderless Word Table
      if (line.columns && line.columns.length >= 2 && !line.role.startsWith('heading')) {
        const colCount = line.columns.length;
        const tableRows = [];
        while (
          i < pageClassified.length &&
          pageClassified[i].columns &&
          pageClassified[i].columns.length === colCount
        ) {
          const rowLine = pageClassified[i];
          const colWidthDxa = Math.round((Math.max(400, pg.pageWidth - 96) * 20) / colCount);
          tableRows.push(
            new TableRow({
              children: rowLine.columns.map((colText, cIdx) => {
                const isLastCol = cIdx === colCount - 1;
                return new TableCell({
                  borders: INVISIBLE_BORDERS,
                  width: { size: colWidthDxa, type: WidthType.DXA },
                  children: [
                    new Paragraph({
                      alignment: isLastCol && rowLine.maxX > pg.pageWidth * 0.72 ? AlignmentType.RIGHT : AlignmentType.LEFT,
                      spacing: { before: 40, after: 40 },
                      children: [
                        new TextRun({
                          text: colText,
                          font: 'Calibri',
                          bold: rowLine.isBold && cIdx === 0,
                          italics: rowLine.isItalic,
                          size: Math.max(18, Math.round((rowLine.fontSize || 11) * 2)),
                          color: '1E293B',
                        }),
                      ],
                    }),
                  ],
                });
              }),
            })
          );
          prevY = rowLine.y;
          i++;
        }

        children.push(
          new Table({
            borders: INVISIBLE_BORDERS,
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: tableRows,
          })
        );
        continue;
      }

      const dy = prevY !== null ? Math.max(0, line.y - prevY) : 0;
      const para = buildParagraph(line, pg.pageWidth, dy);
      if (para) children.push(para);
      prevY = line.y;
      i++;
    }
  }

  onProgress('Finalizing and packing .docx file...');
  const pageWTwips = Math.round(firstPageDims.width * 20);
  const pageHTwips = Math.round(firstPageDims.height * 20);
  const marginTwips = convertInchesToTwip(0.75);

  const doc = new Document({
    numbering: numberingConfig,
    sections: [{
      properties: {
        page: {
          size: { width: pageWTwips, height: pageHTwips },
          margin: {
            top: marginTwips,
            right: marginTwips,
            bottom: marginTwips,
            left: marginTwips,
          },
        },
      },
      children,
    }],
  });

  const docBlob = await Packer.toBlob(doc);
  const baseName = (file.name || 'document').replace(/\.[^/.]+$/, '').replace(/[^a-z0-9\-_ ]/gi, '_');
  return triggerDownload(docBlob, `${baseName}.docx`, { autoRevokeMs: 0 });
}

// ─── HELPERS ─────────────────────────────────────────────────────────────────

function matchLinkUrl(x, y, width, linkAnnotations) {
  const cx = x + width / 2;
  for (const link of linkAnnotations) {
    if (cx >= link.x1 - 4 && cx <= link.x2 + 4 && y >= link.y1 - 8 && y <= link.y2 + 8) {
      return link.url;
    }
  }
  return null;
}

/** Extract text lines from a single PDF page preserving spacing, alignment, column splits & links */
async function extractPageLines(page, viewport, linkAnnotations = []) {
  const textContent = await page.getTextContent({ includeMarkedContent: false });
  const styles = textContent.styles || {};
  const lineMap = new Map();

  for (const item of textContent.items) {
    if (typeof item.str === 'undefined' || item.str.trim() === '') continue;

    const y = Math.round(viewport.height - item.transform[5]);
    const x = Math.round(item.transform[4]);
    const fontSize = Math.round(Math.hypot(item.transform[0], item.transform[1])) ||
                     Math.round(Math.abs(item.height)) || 11;
    const width = item.width ? Math.round(item.width) : Math.round(item.str.length * fontSize * 0.5);

    const styleEntry = styles[item.fontName] || {};
    const resolvedFontFamily = (styleEntry.fontFamily || item.fontName || '').toLowerCase();
    const isBold = resolvedFontFamily.includes('bold') || resolvedFontFamily.includes('heavy') || resolvedFontFamily.includes('black');
    const isItalic = resolvedFontFamily.includes('italic') || resolvedFontFamily.includes('oblique');
    const linkUrl = matchLinkUrl(x, y, width, linkAnnotations);

    let lineKey = null;
    for (const k of lineMap.keys()) {
      if (Math.abs(k - y) <= 3) { lineKey = k; break; }
    }
    if (lineKey === null) { lineKey = y; lineMap.set(lineKey, []); }
    lineMap.get(lineKey).push({ text: item.str, x, width, fontSize, isBold, isItalic, linkUrl });
  }

  const sortedKeys = [...lineMap.keys()].sort((a, b) => a - b);
  const lines = [];

  for (const key of sortedKeys) {
    const items = lineMap.get(key).sort((a, b) => a.x - b.x);
    const minX = items[0].x;
    const last = items[items.length - 1];
    const maxX = last.x + (last.width || 0);
    const maxFontSize = Math.max(...items.map(i => i.fontSize));
    const boldCount = items.filter(i => i.isBold).length;
    const allBold = boldCount > items.length / 2;
    const allItalic = items.every(i => i.isItalic);

    let fullText = '';
    const processedRuns = [];
    const columnCells = [];
    let currentCell = '';

    for (let i = 0; i < items.length; i++) {
      const cur = items[i];
      let str = cur.text;
      let isWideColumnBreak = false;

      if (i > 0) {
        const prev = items[i - 1];
        const prevRight = prev.x + (prev.width || (prev.text.length * prev.fontSize * 0.5));
        const gap = cur.x - prevRight;
        if (gap > Math.max(cur.fontSize * 3.0, 32)) {
          isWideColumnBreak = true;
        } else if (gap > Math.max(2, prev.fontSize * 0.2) && !prev.text.endsWith(' ') && !str.startsWith(' ')) {
          str = ' ' + str;
        }
      }

      if (isWideColumnBreak) {
        columnCells.push(currentCell.replace(/\s+/g, ' ').trim());
        currentCell = str;
        str = '   ' + str;
      } else {
        currentCell += str;
      }

      fullText += str;
      processedRuns.push({ ...cur, text: str });
    }
    if (currentCell.trim()) {
      columnCells.push(currentCell.replace(/\s+/g, ' ').trim());
    }

    const text = fullText.replace(/\s+/g, ' ').trim();
    if (!text) continue;

    lines.push({
      text,
      fontSize: maxFontSize,
      isBold: allBold,
      isItalic: allItalic,
      x: minX,
      maxX,
      y: key,
      page: null,
      runs: processedRuns,
      columns: columnCells.length >= 2 && columnCells.length <= 4 ? columnCells : null,
    });
  }

  return lines;
}

/** Build a docx Paragraph preserving alignment, dynamic line spacing, inline runs & hyperlinks */
function buildParagraph(line, pageWidth = 612, dy = 0) {
  const { text, role, fontSize, isBold, isItalic, runs, indent, x, maxX } = line;

  const makeRun = (runText, bold, italic, size, isLink = false) =>
    new TextRun({
      text: runText,
      font: 'Calibri',
      bold: bold || false,
      italics: italic || false,
      size: Math.max(16, Math.round((size || fontSize || 11) * 2)),
      color: isLink ? '2563EB' : role.startsWith('heading') ? '0F172A' : '1E293B',
      ...(isLink ? { underline: {} } : {}),
    });

  const buildRunOrLink = (r) => {
    const tr = makeRun(r.text, r.isBold, r.isItalic, r.fontSize, !!r.linkUrl);
    if (r.linkUrl) {
      return new ExternalHyperlink({
        link: r.linkUrl,
        children: [tr],
      });
    }
    return tr;
  };

  const inlineChildren = (runs && runs.length > 0)
    ? runs.map(buildRunOrLink)
    : [makeRun(text, isBold, isItalic, fontSize, false)];

  // Detect Center or Right alignment
  const spanW = Math.max(0, (maxX || x) - x);
  const centerDelta = Math.abs((x + (maxX || x)) / 2 - pageWidth / 2);
  let alignment;
  if (spanW < pageWidth * 0.72 && x > 80 && centerDelta < 18) {
    alignment = AlignmentType.CENTER;
  } else if (spanW < pageWidth * 0.45 && (maxX || 0) > pageWidth - 75 && x > pageWidth * 0.5) {
    alignment = AlignmentType.RIGHT;
  }

  const extraBefore = dy > fontSize * 1.8 ? Math.min(280, Math.round((dy - fontSize) * 8)) : 60;

  switch (role) {
    case 'heading1':
      return new Paragraph({
        heading: HeadingLevel.HEADING_1,
        alignment,
        children: inlineChildren,
        spacing: { before: Math.max(220, extraBefore), after: 120 },
      });

    case 'heading2':
      return new Paragraph({
        heading: HeadingLevel.HEADING_2,
        alignment,
        children: inlineChildren,
        spacing: { before: Math.max(180, extraBefore), after: 100 },
      });

    case 'heading3':
      return new Paragraph({
        heading: HeadingLevel.HEADING_3,
        alignment,
        children: inlineChildren,
        spacing: { before: Math.max(140, extraBefore), after: 80 },
      });

    case 'bullet':
      return new Paragraph({
        numbering: { reference: 'bullet-list', level: 0 },
        children: inlineChildren,
        spacing: { before: 40, after: 40 },
      });

    case 'numberedBullet':
      return new Paragraph({
        numbering: { reference: 'numbered-list', level: 0 },
        children: inlineChildren,
        spacing: { before: 40, after: 40 },
      });

    case 'indented':
      return new Paragraph({
        alignment,
        indent: { left: convertInchesToTwip(Math.min((indent || 0) / 72, 2)) },
        children: inlineChildren,
        spacing: { before: extraBefore, after: 60 },
      });

    case 'body':
    default:
      return new Paragraph({
        alignment,
        children: inlineChildren,
        spacing: { before: extraBefore, after: 60 },
      });
  }
}

async function renderPageToImageBuffer(pdf, pageNum) {
  const page = await pdf.getPage(pageNum);
  const origViewport = page.getViewport({ scale: 1.0 });
  const naturalW = origViewport.width;
  const naturalH = origViewport.height;

  const MAX_PX = 792;
  const shrink = Math.min(1, MAX_PX / naturalW);
  const displayW = Math.round(naturalW * shrink);
  const displayH = Math.round(naturalH * shrink);

  const PX_TO_TWIP = 15;
  const twipsW = Math.round(displayW * PX_TO_TWIP);
  const twipsH = Math.round(displayH * PX_TO_TWIP);

  const renderScale = (2.6 * displayW) / naturalW;
  const viewport = page.getViewport({ scale: renderScale });

  const canvas = document.createElement('canvas');
  canvas.width = viewport.width;
  canvas.height = viewport.height;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  await page.render({ canvasContext: ctx, viewport }).promise;

  const blob = await new Promise(res => canvas.toBlob(res, 'image/png'));
  const buffer = await blob.arrayBuffer();
  const uint8Array = new Uint8Array(buffer);
  return { uint8Array, displayW, displayH, twipsW, twipsH };
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Failed to read page image data'));
    reader.readAsDataURL(blob);
  });
}
