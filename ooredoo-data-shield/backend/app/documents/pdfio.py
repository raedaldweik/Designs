"""PDF parsing, rendering and writing on top of PDFium (pypdfium2).

PDFium is not thread-safe, so every call into it happens under ``LOCK``.
Nothing in a document is ever executed: scripts, attachments, form fields and
annotations are simply not read.
"""
from __future__ import annotations

import ctypes
import math
import threading
from dataclasses import dataclass, field
from pathlib import Path

import pypdfium2 as pdfium
import pypdfium2.raw as pdfium_c
from PIL import Image

LOCK = threading.RLock()

RENDER_DPI = 144                  # 2 px per point: page images map 1:1 onto the output page, with no resampling
MAX_PAGE_PIXELS = 12_000_000      # a very large page is rendered at a lower scale instead of exhausting memory
_VIRTUAL = 10_000_000             # virtual device size used to turn page coordinates into fractions
_METADATA_KEYS = ("Title", "Author", "Subject", "Keywords")

Rect = tuple[float, float, float, float]          # x0, y0, x1, y1 — fractions of the page, origin top-left


class PdfError(Exception):
    """The file cannot be processed (not a PDF, damaged, encrypted)."""

    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code
        self.message = message


@dataclass(slots=True)
class PageText:
    """Text of one page in reading order with the position of every character.

    ``text`` is what the detectors see: one space per line break, a tab where two
    pieces of text on a line are far apart (table cells). ``boxes[i]`` is the box
    of ``text[i]`` as page fractions, or ``None`` for characters with no ink.
    ``breaks`` are the indexes in ``text`` that stand for a line break.

    ``source`` is ``"text"`` for the PDF text layer and ``"ocr"`` for text read from the page image; in the
    second case ``confidence[i]`` is the recogniser's score for ``text[i]`` and the boxes are approximate.
    """
    index: int
    width_pt: float
    height_pt: float
    text: str = ""
    boxes: list[Rect | None] = field(default_factory=list)
    breaks: list[int] = field(default_factory=list)
    visible_chars: int = 0
    objects: int = 0
    source: str = "text"
    confidence: list[float] | None = None


def open_pdf(source: Path | bytes) -> pdfium.PdfDocument:
    """Open a PDF. Raises PdfError for damaged or password-protected files."""
    with LOCK:
        try:
            pdf = pdfium.PdfDocument(source if isinstance(source, bytes) else str(source))
        except pdfium.PdfiumError as exc:
            text = str(exc).lower()
            if "password" in text:
                raise PdfError("PARSE_ERROR", "This PDF is password-protected. Remove the password and upload it "
                                              "again.") from exc
            raise PdfError("PARSE_ERROR", "The file could not be read as a PDF. It may be damaged.") from exc
        if pdfium_c.FPDF_GetSecurityHandlerRevision(pdf) != -1:
            pdf.close()
            raise PdfError("PARSE_ERROR", "This PDF is encrypted. Remove the protection and upload it again.")
        return pdf


def page_count(pdf: pdfium.PdfDocument) -> int:
    with LOCK:
        return len(pdf)


def metadata_fields(pdf: pdfium.PdfDocument) -> dict[str, str]:
    """Title / Author / Subject / Keywords that are set in the file."""
    with LOCK:
        out = {}
        for key in _METADATA_KEYS:
            try:
                value = pdf.get_metadata_value(key)
            except Exception:  # noqa: BLE001 - a damaged Info dictionary is treated as empty
                value = ""
            if value and value.strip():
                out[key] = value.strip()
        return out


def attachment_count(pdf: pdfium.PdfDocument) -> int:
    with LOCK:
        try:
            return int(pdf.count_attachments())
        except Exception:  # noqa: BLE001
            return 0


def form_type(pdf: pdfium.PdfDocument) -> int:
    with LOCK:
        try:
            return int(pdf.get_formtype())
        except Exception:  # noqa: BLE001
            return 0


def annotation_count(pdf: pdfium.PdfDocument, index: int) -> int:
    with LOCK:
        page = pdf[index]
        try:
            return int(pdfium_c.FPDFPage_GetAnnotCount(page))
        finally:
            page.close()


def object_types(pdf: pdfium.PdfDocument, index: int) -> list[int]:
    """Types of the top-level page objects (1 text, 2 path, 3 image, 4 shading, 5 form)."""
    with LOCK:
        page = pdf[index]
        try:
            return [int(obj.type) for obj in page.get_objects(max_depth=1)]
        finally:
            page.close()


def render_scale(width_pt: float, height_pt: float) -> float:
    """Pixels per point for a page. Always a power of two, so pixel sizes divide back into exact page sizes."""
    scale = RENDER_DPI / 72.0
    while width_pt * height_pt * scale * scale > MAX_PAGE_PIXELS and scale > 0.25:
        scale /= 2
    return scale


def pixel_size(width_pt: float, height_pt: float) -> tuple[int, int]:
    scale = render_scale(width_pt, height_pt)
    return max(1, math.ceil(width_pt * scale)), max(1, math.ceil(height_pt * scale))


def render_page(pdf: pdfium.PdfDocument, index: int, scale: float | None = None) -> Image.Image:
    """Render one page to an RGB image. Form fields and annotations are not drawn."""
    with LOCK:
        page = pdf[index]
        try:
            if scale is None:
                scale = render_scale(*page.get_size())
            bitmap = page.render(scale=scale, may_draw_forms=False, draw_annots=False)
            image = bitmap.to_pil().convert("RGB")
            image.load()
            bitmap.close()
            return image
        finally:
            page.close()


def _same_line(a: Rect, b: Rect) -> bool:
    overlap = min(a[3], b[3]) - max(a[1], b[1])
    return overlap > 0.5 * min(a[3] - a[1], b[3] - b[1])


def extract_page(pdf: pdfium.PdfDocument, index: int) -> PageText:
    """Text and character boxes of one page."""
    with LOCK:
        page = pdf[index]
        try:
            width_pt, height_pt = page.get_size()
            out = PageText(index=index, width_pt=width_pt, height_pt=height_pt)
            out.objects = sum(1 for _ in page.get_objects(max_depth=1))
            textpage = page.get_textpage()
            try:
                chars, boxes = _read_chars(page, textpage)
            finally:
                textpage.close()
        finally:
            page.close()
    _assemble(out, chars, boxes)
    return out


def _fraction_map(page):
    """Page space → fractions of the displayed page (handles rotation and crop boxes).

    The mapping is affine, so three reference points give it exactly and every point is then plain arithmetic.
    """
    dx, dy = ctypes.c_int(), ctypes.c_int()

    def device(x: float, y: float) -> tuple[int, int]:
        pdfium_c.FPDF_PageToDevice(page, 0, 0, _VIRTUAL, _VIRTUAL, 0, x, y, dx, dy)
        return dx.value, dy.value

    (ox, oy), (ax, ay), (bx, by) = device(0, 0), device(1000, 0), device(0, 1000)
    unit = 1000.0 * _VIRTUAL
    x_o, x_a, x_b = ox / _VIRTUAL, (ax - ox) / unit, (bx - ox) / unit
    y_o, y_a, y_b = oy / _VIRTUAL, (ay - oy) / unit, (by - oy) / unit

    def to_fraction(x: float, y: float) -> tuple[float, float]:
        return x_o + x_a * x + x_b * y, y_o + y_a * x + y_b * y

    return to_fraction


def picture_regions(pdf: pdfium.PdfDocument, index: int) -> list[Rect]:
    """Where pictures are drawn on a page: one rectangle (page fractions) per image object.

    An image inside a form XObject is reported with the bounds of its outermost form, which are in page
    space and at least as large as the picture. A picture that cannot be located counts as the whole page.
    Text drawn as vector outlines is not a picture and is not found here.
    """
    with LOCK:
        page = pdf[index]
        try:
            to_fraction = _fraction_map(page)
            out: list[Rect] = []
            for obj in page.get_objects(filter=[pdfium_c.FPDF_PAGEOBJ_IMAGE], max_depth=8):
                outer = obj
                while outer.container is not None:
                    outer = outer.container
                try:
                    left, bottom, right, top = outer.get_bounds()
                except pdfium.PdfiumError:
                    out.append((0.0, 0.0, 1.0, 1.0))
                    continue
                corners = [to_fraction(x, y) for x, y in ((left, bottom), (right, bottom), (right, top), (left, top))]
                x0, x1 = min(c[0] for c in corners), max(c[0] for c in corners)
                y0, y1 = min(c[1] for c in corners), max(c[1] for c in corners)
                rect = (max(0.0, x0), max(0.0, y0), min(1.0, x1), min(1.0, y1))
                if rect[2] > rect[0] and rect[3] > rect[1]:          # something of it is on the page
                    out.append(rect)
            return out
        finally:
            page.close()


def _read_chars(page, textpage) -> tuple[list[str], list[Rect | None]]:
    count = pdfium_c.FPDFText_CountChars(textpage)
    chars: list[str] = []
    boxes: list[Rect | None] = []
    left, right, bottom, top = ctypes.c_double(), ctypes.c_double(), ctypes.c_double(), ctypes.c_double()
    loose = pdfium_c.FS_RECTF()
    to_fraction = _fraction_map(page)

    for i in range(max(0, count)):
        code = pdfium_c.FPDFText_GetUnicode(textpage, i)
        try:
            ch = chr(code)
        except (ValueError, OverflowError):
            ch = "�"
        if ch in "\r\n":
            chars.append("\n")
            boxes.append(None)
            continue
        if code < 32 or code in (0xFFFE, 0xFFFF) or 0xD800 <= code <= 0xDFFF:
            ch = " "
        box = None
        if not ch.isspace() and pdfium_c.FPDFText_IsGenerated(textpage, i) != 1:
            xs: list[float] = []
            ys: list[float] = []
            if pdfium_c.FPDFText_GetCharBox(textpage, i, left, right, bottom, top):
                xs += [left.value, right.value]
                ys += [bottom.value, top.value]
            if pdfium_c.FPDFText_GetLooseCharBox(textpage, i, loose):
                xs += [loose.left, loose.right]
                ys += [loose.bottom, loose.top]
            if xs and max(xs) > min(xs) and max(ys) > min(ys):
                ax, ay = to_fraction(min(xs), min(ys))
                bx, by = to_fraction(max(xs), max(ys))
                x0, x1 = sorted((ax, bx))
                y0, y1 = sorted((ay, by))
                if x1 > x0 and y1 > y0:
                    box = (x0, y0, x1, y1)
        chars.append(ch)
        boxes.append(box)
    return chars, boxes


def _assemble(out: PageText, chars: list[str], boxes: list[Rect | None]) -> None:
    """Build the detector text: one space per line break, tabs across wide gaps."""
    text: list[str] = []
    text_boxes: list[Rect | None] = []
    pending_break = False
    last_box: Rect | None = None          # last inked character on the current line
    wpt, hpt = out.width_pt, out.height_pt

    def wide_gap(a: Rect, b: Rect) -> bool:
        if not _same_line(a, b):
            return False
        gap = (b[0] - a[2]) * wpt
        return gap > 0.8 * min(a[3] - a[1], b[3] - b[1]) * hpt

    total = len(chars)
    for i, ch in enumerate(chars):
        if ch == "\n":
            pending_break = True
            continue
        box = boxes[i]
        if pending_break:
            if text and text[-1] in " \t":
                text[-1] = " "                # a trailing space becomes the line break
                out.breaks.append(len(text) - 1)
            elif text:
                out.breaks.append(len(text))
                text.append(" ")
                text_boxes.append(None)
            pending_break = False
            last_box = None
        if box is None:
            if ch.isspace():
                nxt = next((boxes[j] for j in range(i + 1, min(total, i + 6)) if boxes[j] is not None), None)
                if last_box is not None and nxt is not None and wide_gap(last_box, nxt):
                    ch = "\t"
                if text and text[-1] in " \t" and ch == " ":
                    continue                 # collapse runs of spaces so detector gaps stay a single space
            text.append(ch)
            text_boxes.append(None)
            continue
        if last_box is not None and text and not text[-1].isspace() and wide_gap(last_box, box):
            text.append("\t")
            text_boxes.append(None)
        text.append(ch)
        text_boxes.append(box)
        last_box = box
        out.visible_chars += 1
    out.text = "".join(text)
    out.boxes = text_boxes


def _same_column(a: Rect, b: Rect) -> bool:
    overlap = min(a[2], b[2]) - max(a[0], b[0])
    return overlap > 0.5 * min(a[2] - a[0], b[2] - b[0])


def _continues(last: Rect, box: Rect, page: PageText) -> bool:
    """True when ``box`` is the next character of the run that ends with ``last``."""
    if _same_line(last, box):                                   # ordinary text, either direction
        reach = 3.0 * (box[3] - box[1]) * page.height_pt
        return (box[0] - last[2]) * page.width_pt < reach and (last[0] - box[2]) * page.width_pt < reach
    if _same_column(last, box):                                 # text running up or down the page
        reach = 3.0 * (box[2] - box[0]) * page.width_pt
        return (box[1] - last[3]) * page.height_pt < reach and (last[1] - box[3]) * page.height_pt < reach
    return False


def fragments(page: PageText, start: int, end: int) -> list[tuple[int, int, Rect]]:
    """Rectangles covering text[start:end]: one per line fragment, as (start, end, rect)."""
    out: list[tuple[int, int, Rect]] = []
    current: list[float] | None = None
    last: Rect | None = None
    span = [start, start]
    for i in range(start, min(end, len(page.boxes))):
        box = page.boxes[i]
        if box is None:
            continue
        if current is not None and last is not None and _continues(last, box, page):
            current[0], current[1] = min(current[0], box[0]), min(current[1], box[1])
            current[2], current[3] = max(current[2], box[2]), max(current[3], box[3])
            span[1] = i + 1
        else:
            if current is not None:
                out.append((span[0], span[1], (current[0], current[1], current[2], current[3])))
            current = list(box)
            span = [i, i + 1]
        last = box
    if current is not None:
        out.append((span[0], span[1], (current[0], current[1], current[2], current[3])))
    return out


def pad_rect(rect: Rect, page: PageText, x_pt: float = 0.7, y_pt: float = 0.6) -> Rect:
    px, py = x_pt / page.width_pt, y_pt / page.height_pt
    return (round(max(0.0, rect[0] - px), 5), round(max(0.0, rect[1] - py), 5),
            round(min(1.0, rect[2] + px), 5), round(min(1.0, rect[3] + py), 5))


def pad_ocr_rect(rect: Rect, page: PageText, characters: int = 0) -> Rect:
    """Padding for a box that comes from OCR (``characters`` = inked characters inside it).

    OCR places characters by the recogniser's column positions, which were off by up to about a quarter of
    the line height in tests. The box is therefore widened by half the line height at both ends (it may
    take the neighbouring space and part of the next character with it) and slightly in the other direction.
    """
    width = (rect[2] - rect[0]) * page.width_pt
    height = (rect[3] - rect[1]) * page.height_pt
    if characters >= 3 and height > 1.5 * width:              # text running up or down the page
        return pad_rect(rect, page, x_pt=max(1.0, 0.10 * width), y_pt=max(2.0, 0.5 * width))
    return pad_rect(rect, page, x_pt=max(2.0, 0.5 * height), y_pt=max(1.0, 0.10 * height))


def write_image_pdf(page_files: list[Path], scales: list[float], path: Path) -> None:
    """Write a PDF that holds exactly one losslessly compressed image per page and nothing else.

    Each page is sized to its image (pixels / scale), so rendering the output at the
    same scale gives back the image pixel for pixel.
    """
    with LOCK:
        pdf = pdfium.PdfDocument.new()
        try:
            for page_file, scale in zip(page_files, scales):
                with Image.open(page_file) as stored:
                    image = stored.convert("RGB")
                width_pt, height_pt = image.width / scale, image.height / scale
                page = pdf.new_page(width_pt, height_pt)
                bitmap = pdfium.PdfBitmap.from_pil(image)
                obj = pdfium.PdfImage.new(pdf)
                obj.set_bitmap(bitmap)
                obj.set_matrix(pdfium.PdfMatrix().scale(width_pt, height_pt))
                page.insert_obj(obj)
                page.gen_content()
                bitmap.close()
                page.close()
                del image
            pdf.save(str(path), version=17)
        finally:
            pdf.close()


def text_char_count(pdf: pdfium.PdfDocument, index: int) -> int:
    """Characters PDFium can extract from a page (0 for an image-only page)."""
    with LOCK:
        page = pdf[index]
        try:
            textpage = page.get_textpage()
            try:
                return max(0, int(pdfium_c.FPDFText_CountChars(textpage)))
            finally:
                textpage.close()
        finally:
            page.close()


def versions() -> dict:
    return {"pypdfium2": str(pdfium.PYPDFIUM_INFO), "pdfium": str(pdfium.PDFIUM_INFO)}
