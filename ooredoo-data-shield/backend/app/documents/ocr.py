"""Optional OCR for pages and pictures that have no text layer.

Engine: RapidOCR (Apache-2.0) running the PP-OCR detection, orientation and
recognition models (Apache-2.0, from PaddleOCR) on ONNX Runtime (MIT), CPU only.

Offline by construction
    * The three model files ship inside the ``rapidocr`` wheel, so they arrive with
      ``pip install`` and nothing is fetched when the server runs.
    * They are loaded by explicit path after their SHA-256 has been checked, which
      keeps RapidOCR's own "download the model if it is missing" branch out of reach.
    * As a second guard, RapidOCR's downloader is replaced with a function that raises.
    * An image goes in as pixels and lines of text come out. Nothing is sent anywhere.

Optional
    Without the package (or with model files other than the pinned ones) ``status()``
    says so and the documents engine behaves as it did before OCR existed.

Nothing that is recognised is logged, here or by RapidOCR (its logger is limited to
errors, and none of its messages carry page content).

Limits — OCR is a best effort, not a guarantee
    * Reads printed Latin letters and digits. The bundled recognition model does not
      read Arabic script.
    * Not detected at all: handwriting, signatures, stamps, faces and other photos.
    * Small print, low-resolution or blurred scans, strong skew and rotated text are
      read badly or not at all. A value that is misread (``0``/``O``, a lost space)
      no longer matches its detector and is missed.
    * Character positions come from the recogniser's column positions, not from
      glyph outlines, so the boxes are approximate and are padded by the caller.
    * Lines the recogniser is unsure about are reported (``unread``) and findings
      below ``REVIEW_CONFIDENCE`` are marked for review; neither is a proof of
      correctness for the rest.
"""
from __future__ import annotations

import hashlib
import importlib.metadata
import importlib.util
import logging
import math
import threading
from dataclasses import dataclass, field
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

from .pdfio import PageText, Rect

log = logging.getLogger("datashield.documents.ocr")

PACKAGE = "rapidocr"
MODEL_FAMILY = "PP-OCRv6 small"
# The models bundled in rapidocr 3.10.x (rapidocr/models/), with the SHA-256 published in the wheel's
# MODEL_LICENSES.md. A different file is not loaded.
MODELS = {
    "Det": ("PP-OCRv6_det_small.onnx", "090f04abcd9d9a7498bc4ebf677e4cb9bdce1fe4197ddb7e529f1ef44e1ff94f"),
    "Cls": ("ch_ppocr_mobile_v2.0_cls_mobile.onnx", "e47acedf663230f8863ff1ab0e64dd2d82b838fceb5957146dab185a89d6215c"),
    "Rec": ("PP-OCRv6_rec_small.onnx", "6f327246b50388f3c176ae304bd95767ea6dc0c9ae92153ef8cbe210b3c14884"),
}

# A finding whose least certain character scores below this is marked "needs review". Clean print scores
# 0.95–1.0 per character; an ambiguous glyph (0/O, 1/l/I) typically lands between 0.4 and 0.8.
REVIEW_CONFIDENCE = 0.80
# A line whose mean character score is below this is counted as "could not be read reliably"
# (RapidOCR's own default cut-off). Its text is still searched, but what it says cannot be trusted.
UNREAD_SCORE = 0.50

_NOT_INSTALLED = "OCR is not installed on this server (optional package: rapidocr)."
_SELF_TEST = "OCR 2468"


class OcrUnavailable(Exception):
    """OCR cannot be used: the package is missing or the engine did not start."""


@dataclass(slots=True)
class Line:
    """One recognised line. Coordinates are pixels of the image that was read."""
    text: str
    score: float                                      # mean character confidence, 0–1
    box: tuple[float, float, float, float]            # x0, y0, x1, y1
    chars: list[tuple[float, float, float, float] | None] = field(default_factory=list)   # per character of text
    confs: list[float] = field(default_factory=list)                                       # per character of text


# ───────────────────────── availability ─────────────────────────

_STATE_LOCK = threading.RLock()
_RUN_LOCK = threading.Lock()           # one recognition at a time; ONNX Runtime already uses every core
_engine = None
_failure: str | None = None            # set when the engine could not be started
_status: dict | None = None


def _package_dir() -> Path | None:
    try:
        spec = importlib.util.find_spec(PACKAGE)
        runtime = importlib.util.find_spec("onnxruntime")
    except (ImportError, ValueError):
        return None
    if spec is None or runtime is None or not spec.submodule_search_locations:
        return None
    return Path(next(iter(spec.submodule_search_locations)))


def _version(name: str) -> str:
    try:
        return importlib.metadata.version(name)
    except importlib.metadata.PackageNotFoundError:
        return "unknown"


def status() -> dict:
    """``{"available", "engine", "reason"}``. Cheap: looks for the package and its model files, loads nothing."""
    global _status
    with _STATE_LOCK:
        if _status is None:
            root = _package_dir()
            if root is None:
                _status = {"available": False, "engine": None, "reason": _NOT_INSTALLED}
            elif _failure:
                _status = {"available": False, "engine": None, "reason": _failure}
            elif not all((root / "models" / name).is_file() for name, _ in MODELS.values()):
                _status = {"available": False, "engine": None,
                           "reason": "OCR is installed, but its bundled model files were not found. Models are "
                                     "never downloaded, so OCR is off."}
            else:
                _status = {"available": True, "reason": None,
                           "engine": f"RapidOCR {_version(PACKAGE)} · {MODEL_FAMILY} · "
                                     f"ONNX Runtime {_version('onnxruntime')}"}
        return dict(_status)


def reset() -> None:
    """Forget the loaded engine and the cached status (tests, or after installing the package)."""
    global _engine, _failure, _status
    with _STATE_LOCK:
        _engine = None
        _failure = None
        _status = None


def _refuse_download(*_args, **_kwargs):
    raise RuntimeError("OCR model downloads are disabled; the models bundled with the package are used.")


def _sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for block in iter(lambda: handle.read(1 << 20), b""):
            digest.update(block)
    return digest.hexdigest()


def _test_image() -> Image.Image | None:
    try:
        font = ImageFont.load_default(size=30)
    except (TypeError, ImportError, OSError):  # pragma: no cover - Pillow without a scalable default font
        return None
    image = Image.new("RGB", (320, 80), "white")
    ImageDraw.Draw(image).text((24, 20), _SELF_TEST, font=font, fill=(20, 20, 20))
    return image


def _start():
    """Create the engine from the bundled models and prove that it reads a known line."""
    root = _package_dir()
    if root is None:
        raise OcrUnavailable(_NOT_INSTALLED)
    params: dict = {
        "Global.log_level": "error",
        "Global.text_score": 0.0,                   # keep every line; scoring is done in this module
        "Global.return_word_box": True,
        "Global.return_single_char_box": True,
    }
    for section, (name, expected) in MODELS.items():
        path = root / "models" / name
        if not path.is_file() or _sha256(path) != expected:
            raise OcrUnavailable("OCR is installed, but a bundled model file is missing or is not the expected "
                                 "one. Models are never downloaded, so OCR is off.")
        params[f"{section}.model_path"] = str(path)

    from rapidocr import RapidOCR
    from rapidocr.utils import download_file
    download_file.DownloadFile.run = classmethod(_refuse_download)       # nothing is ever fetched
    engine = RapidOCR(params=params)
    sample = _test_image()
    if sample is not None:                          # also loads all three models now, not in the middle of a scan
        read = "".join(line.text for line in _read(engine, sample))
        if "".join(read.split()) != "".join(_SELF_TEST.split()):
            raise OcrUnavailable("OCR is installed, but its self-test did not pass, so it is off.")
    return engine


def ensure() -> bool:
    """Load the models if needed. False when OCR cannot be used (``status()`` then says why)."""
    global _engine, _failure, _status
    with _STATE_LOCK:
        if _engine is not None:
            return True
        if not status()["available"]:
            return False
        try:
            _engine = _start()
            return True
        except OcrUnavailable as exc:
            _failure = str(exc)
        except Exception as exc:  # noqa: BLE001 - a broken install must not take uploads down with it
            log.error("OCR engine could not be started (%s)", type(exc).__name__)
            _failure = "OCR is installed but could not be started, so it is off."
        _status = None
        return False


# ───────────────────────── recognition ─────────────────────────

def _bounds(points) -> tuple[float, float, float, float]:
    xs = [float(p[0]) for p in points]
    ys = [float(p[1]) for p in points]
    return min(xs), min(ys), max(xs), max(ys)


def _char_items(entry) -> list[tuple[str, float, tuple[float, float, float, float]]] | None:
    """RapidOCR's per-character result of one line as (character, confidence, box), or None if unusable."""
    if not isinstance(entry, (list, tuple)) or not entry:
        return None
    out = []
    for item in entry:
        if not isinstance(item, (list, tuple)) or len(item) != 3 or not isinstance(item[0], str) or item[2] is None:
            return None
        try:
            out.append((item[0], float(item[1]), _bounds(item[2])))
        except (TypeError, ValueError, IndexError):
            return None
    return out


def _whole_line(text: str, box: tuple[float, float, float, float]) -> list[tuple[float, float, float, float] | None]:
    """Character boxes for a line the recogniser gave no usable positions for: every character gets the box
    of the whole line, so a finding anywhere in it covers the line. Guessing positions could leave ink out."""
    return [None if ch.isspace() else box for ch in text]


def _read(engine, image: Image.Image) -> list[Line]:
    with _RUN_LOCK:
        result = engine(image)
    texts = getattr(result, "txts", None)
    boxes = getattr(result, "boxes", None)
    scores = getattr(result, "scores", None)
    if not texts or boxes is None or scores is None:
        return []
    per_line = [_char_items(entry) for entry in (getattr(result, "word_results", None) or ())]
    # RapidOCR leaves out lines for which it has no character positions, so its per-character list can be
    # shorter than the list of lines. Then entries are taken in order, each only by the line it belongs to.
    aligned = len(per_line) == len(texts)
    width, height = image.size
    lines: list[Line] = []
    cursor = 0
    for number, (raw, quad, score) in enumerate(zip(texts, boxes, scores)):
        text = " ".join(str(raw).split())
        x0, y0, x1, y1 = _bounds(quad)
        box = (max(0.0, x0), max(0.0, y0), min(float(width), x1), min(float(height), y1))
        inked = [ch for ch in text if not ch.isspace()]
        if aligned:
            items = per_line[number]
        else:
            items = per_line[cursor] if cursor < len(per_line) else None
        if items is not None and [c for c, _, _ in items] == inked and all(
                box[0] - 2 <= (b[0] + b[2]) / 2 <= box[2] + 2 and box[1] - 2 <= (b[1] + b[3]) / 2 <= box[3] + 2
                for _, _, b in items):
            cursor += 1
        else:
            items = None
        if not inked or box[2] <= box[0] or box[3] <= box[1]:
            continue
        line = Line(text=text, score=max(0.0, min(1.0, float(score))), box=box)
        if items is None:
            line.chars = _whole_line(text, box)
            line.confs = [line.score] * len(text)
        else:
            upright = (box[3] - box[1]) > 1.5 * (box[2] - box[0]) and len(inked) > 1
            it = iter(items)
            for ch in text:
                if ch.isspace():
                    line.chars.append(None)
                    line.confs.append(1.0)
                    continue
                _, conf, (cx0, cy0, cx1, cy1) = next(it)
                # A character box only says where along the line the glyph is; across the line the whole
                # thickness of the line is taken.
                if upright:
                    cbox = (box[0], max(box[1], cy0), box[2], min(box[3], cy1))
                else:
                    cbox = (max(box[0], cx0), box[1], min(box[2], cx1), box[3])
                if cbox[2] <= cbox[0] or cbox[3] <= cbox[1]:
                    cbox = box
                line.chars.append(cbox)
                line.confs.append(max(0.0, min(1.0, conf)))
        lines.append(line)
    return lines


def recognise(image: Image.Image) -> list[Line]:
    """Lines of text in an image, top to bottom. Raises OcrUnavailable when OCR cannot be used."""
    if not ensure():
        raise OcrUnavailable(status()["reason"] or _NOT_INSTALLED)
    if image.width < 8 or image.height < 8:
        return []
    return _read(_engine, image if image.mode == "RGB" else image.convert("RGB"))


# ───────────────────────── what to read ─────────────────────────

MIN_REGION_PX = (40, 12)       # a picture narrower or flatter than this cannot hold a readable line of text
MERGE_GAP_PX = 6               # pictures this close together are read as one (scans cut into strips or tiles)
WHOLE_PAGE_SHARE = 0.5         # pictures covering this much of a page: read the page once instead
MAX_REGIONS = 8
MAX_PICTURES = 64              # more pictures than this on one page (text stored as images): read the page once


def plan_regions(rects: list[Rect], size: tuple[int, int]) -> tuple[list[tuple[int, int, int, int]], int]:
    """Pixel boxes to read for the pictures on a page, and how many of the pictures they cover.

    Touching and overlapping pictures are merged, so a line of text that crosses two tiles is read in one
    piece. Pictures too small to hold text are left out.
    """
    width, height = size
    boxes: list[list[int]] = []
    for x0, y0, x1, y1 in rects:
        box = [max(0, math.floor(x0 * width)), max(0, math.floor(y0 * height)),
               min(width, math.ceil(x1 * width)), min(height, math.ceil(y1 * height))]
        if box[2] > box[0] and box[3] > box[1]:
            boxes.append(box)
    if len(boxes) > MAX_PICTURES:
        return [(0, 0, width, height)], len(boxes)
    originals = [tuple(box) for box in boxes]
    merged = True
    while merged:
        merged = False
        for i in range(len(boxes)):
            for j in range(i + 1, len(boxes)):
                a, b = boxes[i], boxes[j]
                if a[0] - MERGE_GAP_PX <= b[2] and b[0] - MERGE_GAP_PX <= a[2] and \
                        a[1] - MERGE_GAP_PX <= b[3] and b[1] - MERGE_GAP_PX <= a[3]:
                    boxes[i] = [min(a[0], b[0]), min(a[1], b[1]), max(a[2], b[2]), max(a[3], b[3])]
                    del boxes[j]
                    merged = True
                    break
            if merged:
                break
    kept = [tuple(box) for box in boxes
            if box[2] - box[0] >= MIN_REGION_PX[0] and box[3] - box[1] >= MIN_REGION_PX[1]]
    if not kept:
        return [], 0
    pictures = sum(1 for o in originals
                   if any(o[0] >= k[0] and o[1] >= k[1] and o[2] <= k[2] and o[3] <= k[3] for k in kept))
    area = sum((k[2] - k[0]) * (k[3] - k[1]) for k in kept)
    if len(kept) > MAX_REGIONS or area >= WHOLE_PAGE_SHARE * width * height:
        return [(0, 0, width, height)], pictures
    return sorted(kept, key=lambda k: (k[1], k[0])), pictures


# ───────────────────────── page text ─────────────────────────

def _rows(lines: list[Line]) -> list[list[Line]]:
    """Group lines that sit next to each other (table cells, label and value) into rows, in reading order."""
    rows: list[list[Line]] = []
    for line in sorted(lines, key=lambda item: ((item.box[1] + item.box[3]) / 2, item.box[0])):
        placed = False
        for row in reversed(rows[-3:]):
            ref = row[0].box
            overlap = min(ref[3], line.box[3]) - max(ref[1], line.box[1])
            if overlap > 0.5 * min(ref[3] - ref[1], line.box[3] - line.box[1]) and \
                    all(line.box[0] >= other.box[2] - 2 or line.box[2] <= other.box[0] + 2 for other in row):
                row.append(line)
                placed = True
                break
        if not placed:
            rows.append([line])
    for row in rows:
        row.sort(key=lambda item: item.box[0])
    return rows


def page_text(index: int, width_pt: float, height_pt: float, size: tuple[int, int],
              parts: list[tuple[int, int, list[Line]]]) -> PageText:
    """Everything OCR read on one page as a ``PageText`` the detectors can search.

    ``parts`` holds, per region that was read, its pixel offset in the page image and its lines. The result
    follows the conventions of the text layer: one space per line break, a tab between pieces that are far
    apart on a line, and a box (page fractions) per inked character.
    """
    out = PageText(index=index, width_pt=width_pt, height_pt=height_pt, source="ocr", confidence=[])
    width, height = size
    text: list[str] = []
    boxes: list[Rect | None] = []

    def add(ch: str, box: Rect | None, conf: float) -> None:
        text.append(ch)
        boxes.append(box)
        out.confidence.append(conf)

    for dx, dy, lines in parts:
        for row in _rows(lines):
            if text:
                out.breaks.append(len(text))
                add(" ", None, 1.0)
            previous: Line | None = None
            for line in row:
                if previous is not None:
                    gap = line.box[0] - previous.box[2]
                    wide = gap > 0.8 * min(line.box[3] - line.box[1], previous.box[3] - previous.box[1])
                    add("\t" if wide else " ", None, 1.0)
                for ch, box, conf in zip(line.text, line.chars, line.confs):
                    if box is None:
                        add(ch, None, conf)
                        continue
                    rect = (max(0.0, (box[0] + dx) / width), max(0.0, (box[1] + dy) / height),
                            min(1.0, (box[2] + dx) / width), min(1.0, (box[3] + dy) / height))
                    if rect[2] > rect[0] and rect[3] > rect[1]:
                        add(ch, rect, conf)
                        out.visible_chars += 1
                    else:
                        add(ch, None, conf)
                previous = line
    out.text = "".join(text)
    out.boxes = boxes
    return out
