/**
 * Client-side discovery and inline viewer for the latest Sunday bulletin PDF.
 * Looks for files named SW-YYYY-MM-DD.pdf in the configured bulletins directory.
 */
(() => {
  const bulletinsPath = document.documentElement.dataset.bulletinsPath ?? '../bulletins/';
  const PDFJS_VERSION = '3.11.174';
  const PDFJS_CDN = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${PDFJS_VERSION}/build`;

  function getCandidateSundays() {
    const candidates = [];
    const now = new Date();
    const daysUntilSunday = (7 - now.getDay()) % 7;

    // Check from 4 weeks ahead down to 16 weeks back, newest first.
    for (let offset = 4; offset >= -16; offset--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + daysUntilSunday + offset * 7);
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const date = String(d.getDate()).padStart(2, '0');
      candidates.push(`SW-${year}-${month}-${date}.pdf`);
    }
    return candidates;
  }

  async function probeFile(url) {
    try {
      const res = await fetch(url, { method: 'HEAD', cache: 'no-cache' });
      if (res.ok) return true;
      if (res.status === 405) {
        const ctrl = new AbortController();
        const getRes = await fetch(url, { method: 'GET', signal: ctrl.signal, cache: 'no-cache' });
        ctrl.abort();
        return getRes.ok;
      }
      return false;
    } catch (e) {
      return false;
    }
  }

  async function resolveLatestBulletin(basePath) {
    const candidates = getCandidateSundays();
    const BATCH_SIZE = 4;
    for (let i = 0; i < candidates.length; i += BATCH_SIZE) {
      const batch = candidates.slice(i, i + BATCH_SIZE);
      const results = await Promise.all(
        batch.map(async (fname) => ({
          fname,
          exists: await probeFile(basePath + fname),
        }))
      );
      for (const item of results) {
        if (item.exists) {
          return item.fname;
        }
      }
    }
    return null;
  }

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = src;
      script.onload = resolve;
      script.onerror = reject;
      document.head.appendChild(script);
    });
  }

  function formatLabel(filename) {
    const match = filename.match(/^SW-(\d{4}-\d{2}-\d{2})\.pdf$/);
    return match ? `Bulletin (${match[1]})` : filename;
  }

  function renderIframe(pdfUrl, filename) {
    document.body.className = 'mode-iframe';
    document.body.innerHTML = '';
    const iframe = document.createElement('iframe');
    iframe.src = pdfUrl;
    iframe.title = formatLabel(filename);
    iframe.className = 'pdf-frame';
    document.body.appendChild(iframe);
  }

  function renderFallback(pdfUrl, filename) {
    document.body.className = 'mode-status';
    document.body.innerHTML = '';
    const wrapper = document.createElement('div');
    wrapper.className = 'status-box';

    const text = document.createElement('p');
    text.textContent = formatLabel(filename);

    const link = document.createElement('a');
    link.href = pdfUrl;
    link.className = 'action-btn';
    link.textContent = 'Open Bulletin PDF';

    wrapper.appendChild(text);
    wrapper.appendChild(link);
    document.body.appendChild(wrapper);
  }

  async function renderWithPdfJs(pdfUrl, filename) {
    try {
      await loadScript(`${PDFJS_CDN}/pdf.min.js`);
      const pdfjsLib = window.pdfjsLib;
      if (!pdfjsLib) throw new Error('pdfjsLib unavailable');
      pdfjsLib.GlobalWorkerOptions.workerSrc = `${PDFJS_CDN}/pdf.worker.min.js`;

      const pdf = await pdfjsLib.getDocument(pdfUrl).promise;

      document.body.className = 'mode-pdfjs';
      document.body.innerHTML = '';

      const toolbar = document.createElement('header');
      toolbar.className = 'toolbar';

      const title = document.createElement('span');
      title.className = 'toolbar-title';
      title.textContent = formatLabel(filename);

      const actions = document.createElement('div');
      actions.className = 'toolbar-actions';

      const openLink = document.createElement('a');
      openLink.href = pdfUrl;
      openLink.className = 'toolbar-link';
      openLink.textContent = 'Open PDF';

      const downloadLink = document.createElement('a');
      downloadLink.href = pdfUrl;
      downloadLink.download = filename;
      downloadLink.className = 'toolbar-link';
      downloadLink.textContent = 'Download';

      actions.appendChild(openLink);
      actions.appendChild(downloadLink);
      toolbar.appendChild(title);
      toolbar.appendChild(actions);

      const pagesContainer = document.createElement('main');
      pagesContainer.className = 'pages';

      document.body.appendChild(toolbar);
      document.body.appendChild(pagesContainer);

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const maxCssWidth = Math.min(window.innerWidth - 16, 960);

      for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
        const page = await pdf.getPage(pageNum);
        const baseViewport = page.getViewport({ scale: 1 });
        const cssScale = maxCssWidth / baseViewport.width;
        const cssViewport = page.getViewport({ scale: cssScale });
        const renderViewport = page.getViewport({ scale: cssScale * dpr });

        const canvas = document.createElement('canvas');
        canvas.className = 'pdf-page';
        canvas.width = Math.floor(renderViewport.width);
        canvas.height = Math.floor(renderViewport.height);
        canvas.style.width = `${Math.floor(cssViewport.width)}px`;
        canvas.style.height = `${Math.floor(cssViewport.height)}px`;

        pagesContainer.appendChild(canvas);

        const ctx = canvas.getContext('2d');
        await page.render({ canvasContext: ctx, viewport: renderViewport }).promise;
      }
    } catch (e) {
      renderFallback(pdfUrl, filename);
    }
  }

  function showNotFound() {
    const status = document.getElementById('status');
    if (status) {
      status.textContent = 'No recent bulletin was found.';
    }
  }

  function onReady(fn) {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', fn, { once: true });
    } else {
      fn();
    }
  }

  resolveLatestBulletin(bulletinsPath).then((latest) => {
    if (!latest) {
      onReady(showNotFound);
      return;
    }

    const pdfUrl = bulletinsPath + latest;
    document.title = formatLabel(latest);

    const isMobile =
      /Android|iPhone|iPad|iPod|webOS|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const canUseIframe = !isMobile && navigator.pdfViewerEnabled !== false;

    onReady(() => {
      if (canUseIframe) {
        renderIframe(pdfUrl, latest);
      } else {
        renderWithPdfJs(pdfUrl, latest);
      }
    });
  });
})();
