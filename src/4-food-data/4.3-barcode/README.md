# 4.3 barcode
What: reading a barcode (EAN-13, UPC-A, EAN-8, check digit verified), finding it (your foods, then USDA branded, then Open Food Facts) and scanning it with the browser's BarcodeDetector.
In: typed or scanned digits, the user's foods, a USDA client and an OFF lookup (all injected). Out: `normalizeBarcode`, `lookupBarcode` -> `mine | usda | off | invalid | none`, `startScan(video, onCode)`.
A failed step falls through to the next. The camera is stopped when a code is read or `stop()` is called; typing the number always works.
