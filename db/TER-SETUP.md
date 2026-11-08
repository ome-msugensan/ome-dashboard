# Teaching Efficiency Rating setup

The TER page uses the existing OME database and OME administrator sessions.

1. Back up the existing OME database.
2. In InfinityFree phpMyAdmin, select the existing OME database and import `ter_schema.sql`.
3. Import `ter_seed.sql` once into the same database. The seed contains named individual faculty scores; keep it private and do not upload it to the public website. It is excluded from Git.
4. Upload `index.html`, `ter_api.php`, `js/ter.js`, and `css/ter.css` to their matching website paths. The local development router also has to be updated if it is used.
5. Sign in as an OME administrator and open TER > Dashboard or TER > Manage Data.

The seed includes the 20 question definitions and 363 faculty records from the Second Semester SY 2025-2026 Faculty sheet. It does not create individual records for earlier periods: the PDF contains earlier aggregate ratings, but not the underlying faculty records needed for comparable calculations. Faculty ratings are the mean of their 20 scores; college and department averages weight each faculty member equally. Calculated results can differ by 0.01 from the report because source question scores are rounded.

Reimporting a seed can restore previously deleted source records. Do not rerun it as a routine update; use the dashboard to maintain records. Do not expose the raw SQL seed publicly. The page and its API restrict all TER data to OME administrators.

## Import college reports as PDFs

Upload the `vendor/pdfjs` files, `js/ter-pdf-parser.js` and `js/ter-import.js` along with the current `index.html`, `ter_api.php`, `js/ter.js`, `css/ter.css` and `.htaccess`. Keep the PDF.js files in `vendor/pdfjs`; the Apache MIME rule serves `.mjs` files as JavaScript. For the local PHP server, use the updated `router.php`.

Open TER > Manage Data as an administrator, choose **Import TER PDF**, enter the college or institute, and choose a college performance report PDF. The PDF is processed in the browser, not uploaded to the server. The importer reads the academic year and semester; verify them against the original and enter any missing information. An existing matching period is reused; if it does not exist, it is created when the records are saved. Review the names, departments and every score against the displayed PDF; complete unreadable scores and acknowledge the review before saving. Exact matching records in the same period, college and department are skipped, not overwritten. The period and reviewed records are saved together in the existing TER tables.

The parser supports the positioned, searchable text layer in the supplied department performance reports. OCR errors can look valid, so every value still needs verification. Pages without an identifiable table are reported and are not imported; image-only PDFs without a text layer require OCR before import. A file must have at most 60 pages and be no larger than 25 MB.
