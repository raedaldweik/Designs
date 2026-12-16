"""De-identification of unstructured documents (PDF).

Removal is guaranteed by construction: every page is rendered to an image, each
detected region is painted over, and the output PDF is rebuilt from those images
alone. Nothing from the original file (text layer, metadata, scripts,
attachments, annotations, form fields) is copied into the output.

Detection reuses the table detectors (same infoTypes, same overlap resolution)
and the replacements reuse the existing masking rules, keyed pseudonyms and
AES-GCM envelopes. Parsing and rendering use PDFium (pypdfium2, BSD/Apache);
drawing uses Pillow.

Pages without a text layer and pictures on text pages are read with OCR when the
optional engine is installed (RapidOCR on ONNX Runtime, Apache-2.0 / MIT, models
bundled, no network use). OCR decides only where the boxes go: the removal itself
is the same painting of the page image. What OCR cannot read (handwriting,
signatures, stamps, faces, Arabic script, poor scans) is not detected — see ocr.py.
"""
