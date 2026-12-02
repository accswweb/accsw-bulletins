/**
 * Client-side discovery and redirect to the latest Sunday bulletin PDF.
 * Looks for files named SW-YYYY-MM-DD.pdf in the configured bulletins directory.
 */
(() => {
  const bulletinsPath = document.documentElement.dataset.bulletinsPath ?? 'bulletins/';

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

  function showNotFound() {
    const status = document.getElementById('status');
    if (status) {
      status.textContent = 'No recent bulletin was found.';
    }
  }

  resolveLatestBulletin(bulletinsPath).then((latest) => {
    if (latest) {
      window.location.replace(bulletinsPath + latest);
      return;
    }

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', showNotFound);
    } else {
      showNotFound();
    }
  });
})();
