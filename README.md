# accsw-bulletins

Lightweight GitHub Pages hosting for weekly bulletins.

## Usage

1. Upload the weekly bulletin PDF to `bulletins/` using the naming convention `SW-YYYY-MM-DD.pdf` (for example, `SW-2026-11-29.pdf`).
2. `/latest/` probes `bulletins/` for the newest Sunday PDF (from 4 weeks ahead to 16 weeks back) and displays it directly in the page (native browser PDF viewer on desktop, PDF.js on mobile) without redirecting away from `/latest/`.
3. `/` and `/bulletins/` redirect to `/latest/`.
