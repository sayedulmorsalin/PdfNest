import { triggerDownload } from './pdfConverter';

const API_BASE = 'http://localhost:3001';

function isLocalhost() {
  return (
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
  );
}

/**
 * Attempts to convert a file using the local backend server (Microsoft Office COM Automation / LibreOffice)
 * ONLY when running on localhost dev environment.
 * On production (https://pdfnest.shop), immediately uses 100% browser-side processing with zero
 * local-network requests or CORS/Mixed-Content browser warnings.
 */
export async function tryServerConvert(file, endpoint, expectedExt, onProgress) {
  if (!isLocalhost()) {
    return false;
  }

  try {
    onProgress('Checking local high-fidelity engine...');
    const formData = new FormData();
    formData.append('file', file);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);

    const response = await fetch(`${API_BASE}${endpoint}`, {
      method: 'POST',
      body: formData,
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    if (!response.ok) {
      const errJson = await response.json().catch(() => ({}));
      throw new Error(errJson.error || `Server error ${response.status}`);
    }

    onProgress('Downloading converted file...');
    const blob = await response.blob();
    const baseName = (file.name || 'document').replace(/\.[^/.]+$/, '').replace(/[^a-z0-9\-_ ]/gi, '_');
    return triggerDownload(blob, `${baseName}.${expectedExt}`, { autoRevokeMs: 0 });
  } catch (err) {
    console.warn(`[tryServerConvert] ${endpoint} offline, using browser engine:`, err.message);
    return null;
  }
}
