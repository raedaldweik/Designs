"""Detection on page text and drawing of the original / protected page images.

Detection calls the table detectors unchanged. Replacements come from the
existing masking rules and crypto module; this file only decides where the
boxes go and what is written inside them.
"""
from __future__ import annotations

from dataclasses import dataclass

from PIL import Image, ImageDraw, ImageFilter, ImageFont

from ..detectors.engine import ColumnContext, Match, detect
from ..enums import SEVERITY_ORDER
from ..transforms import crypto
from ..transforms.masking import mask_text
from .ocr import REVIEW_CONFIDENCE
from .pdfio import PageText, Rect, fragments, pad_ocr_rect, pad_rect

try:  # the engine's own overlap resolution (highest priority, then longest, then leftmost)
    from ..detectors.engine import _resolve as resolve_overlaps
except ImportError:  # pragma: no cover - kept in step with the engine if it is ever renamed
    def resolve_overlaps(matches: list[Match]) -> tuple[Match, ...]:
        ordered = sorted(matches, key=lambda m: (-m.priority, -(m.end - m.start), m.start, m.detector_id))
        kept: list[Match] = []
        for m in ordered:
            if all(m.end <= k.start or m.start >= k.end for k in kept):
                kept.append(m)
        return tuple(sorted(kept, key=lambda m: m.start))

METHODS = ("HASH", "MASK", "ENCRYPT")
_CONTEXT = ColumnContext("document", "text", "text", None)

SHORT_LABELS = {
    "PERSON_NAME": "NAME",
    "PHONE_NUMBER": "PHONE",
    "EMAIL_ADDRESS": "E-MAIL",
    "CREDIT_CARD_NUMBER": "CARD",
    "DATE_OF_BIRTH": "DATE OF BIRTH",
    "IP_ADDRESS": "IP ADDRESS",
    "CUSTOM_QATAR_ID": "QATAR ID",
    "CUSTOM_SUBSCRIBER_ID": "SUBSCRIBER ID",
    "CUSTOM_IMEI": "IMEI",
    "CUSTOM_IMSI": "IMSI",
    "CUSTOM_PAYMENT_REFERENCE": "PAYMENT REF",
    "LOCATION": "ADDRESS",
    "UNKNOWN_REVIEW": "NUMBER",
}

# Box colours per method (dark, so a replacement can never be mistaken for original text).
_FILL = {"MASK": (23, 24, 30), "HASH": (18, 32, 54), "ENCRYPT": (50, 21, 34)}
_INK = (238, 240, 245)
_OUTLINE = (237, 28, 36)


# ───────────────────────── detection ─────────────────────────

def _line_spans(page: PageText) -> list[tuple[int, int]]:
    spans, start = [], 0
    for b in page.breaks:
        spans.append((start, b))
        start = b + 1
    spans.append((start, len(page.text)))
    return [(s, e) for s, e in spans if e > s]


def find_matches(page: PageText, disabled: frozenset[str] = frozenset()) -> tuple[Match, ...]:
    """Detect line by line, then on the joined page text so a value split across lines is still found."""
    text = page.text
    if not text.strip():
        return ()
    found: dict[tuple[int, int, str], Match] = {}
    for start, end in _line_spans(page):
        for m in detect(text[start:end], _CONTEXT, disabled):
            key = (m.start + start, m.end + start, m.detector_id)
            found[key] = Match(m.start + start, m.end + start, m.info_type, m.detector_id, m.certainty, m.severity,
                               m.needs_review, m.note, m.priority)
    for m in detect(text, _CONTEXT, disabled):
        found.setdefault((m.start, m.end, m.detector_id), m)
    return resolve_overlaps(list(found.values()))


def raw_value(page: PageText, start: int, end: int) -> str:
    return page.text[start:end].replace("\t", " ")


def scan_page(page: PageText, disabled: frozenset[str] = frozenset()) -> list[dict]:
    """Findings of one page. The original text is not part of the result.

    ``page`` is the text layer or what OCR read (``page.source``). An OCR finding also carries the score of
    its least certain character, is marked for review below ``REVIEW_CONFIDENCE``, and gets wider boxes
    because OCR positions are approximate.
    """
    from_ocr = page.source == "ocr"
    out = []
    for m in find_matches(page, disabled):
        raw = raw_value(page, m.start, m.end)
        parts = fragments(page, m.start, m.end)
        finding = {
            "page": page.index + 1,
            "info_type": m.info_type,
            "severity": m.severity,
            "certainty": m.certainty,
            "detector_id": m.detector_id,
            "needs_review": bool(m.needs_review),
            "masked": mask_text(m.info_type, raw),
            "span": [m.start, m.end],
            "spans": [[s, e] for s, e, _ in parts],
            "rects": [list(pad_rect(r, page)) for _, _, r in parts],
            "source": page.source,
        }
        if from_ocr:
            scores = [page.confidence[i] for i in range(m.start, min(m.end, len(page.boxes)))
                      if page.boxes[i] is not None] if page.confidence else []
            confidence = round(min(scores), 3) if scores else 0.0
            inked = [sum(1 for i in range(s, e) if page.boxes[i] is not None) for s, e, _ in parts]
            finding["rects"] = [list(pad_ocr_rect(r, page, n)) for (_, _, r), n in zip(parts, inked)]
            finding["confidence"] = confidence
            finding["needs_review"] = finding["needs_review"] or confidence < REVIEW_CONFIDENCE
        out.append(finding)
    return out


def _area(rect) -> float:
    return max(0.0, rect[2] - rect[0]) * max(0.0, rect[3] - rect[1])


def _overlap(a, b) -> float:
    return _area((max(a[0], b[0]), max(a[1], b[1]), min(a[2], b[2]), min(a[3], b[3])))


def without_duplicates(ocr_findings: list[dict], text_findings: list[dict]) -> list[dict]:
    """OCR findings that the text layer has not already found in the same place.

    Text drawn over a picture, or the hidden text of a searchable scan, is read twice: from the text layer
    and by OCR. An OCR finding is dropped when at least half of each of its boxes lies inside a box of a
    text-layer finding, whose positions are exact. Anything else OCR finds is kept, also where it
    contradicts the text layer.
    """
    exact = [r for f in text_findings for r in f["rects"]]
    if not exact:
        return ocr_findings
    return [f for f in ocr_findings
            if not all(any(_overlap(rect, other) >= 0.5 * _area(rect) > 0 for other in exact) for rect in f["rects"])]


def summarise(findings: list[dict]) -> list[dict]:
    """One entry per infoType: count, highest severity, whether any match needs review."""
    by_type: dict[str, dict] = {}
    for f in findings:
        entry = by_type.setdefault(f["info_type"], {"info_type": f["info_type"], "severity": f["severity"],
                                                    "findings": 0, "needs_review": False})
        entry["findings"] += 1
        entry["needs_review"] = entry["needs_review"] or f["needs_review"]
        if SEVERITY_ORDER.get(f["severity"], 0) > SEVERITY_ORDER.get(entry["severity"], 0):
            entry["severity"] = f["severity"]
    return sorted(by_type.values(),
                  key=lambda e: (-SEVERITY_ORDER.get(e["severity"], 0), -e["findings"], e["info_type"]))


# ───────────────────────── replacements ─────────────────────────

@dataclass(slots=True)
class Replacement:
    """What stands in for one finding. ``token`` / ``envelope`` go to the manifest only."""
    finding_id: str
    method: str
    labels: list[list[str]]               # per rectangle: label candidates, best first
    token: str | None = None
    envelope: str | None = None
    drawn: str = ""


def short_pseudonym(token: str) -> str:
    """psn:v1:<domain>:<64 hex> → psn:<domain>:<first 10 hex>"""
    _, _, domain, digest = token.split(":", 3)
    return f"psn:{domain}:{digest[:10]}"


def plan_replacement(finding: dict, method: str, raw: str, encrypt: bool) -> Replacement:
    """Work out the label(s) for one finding. ``encrypt=False`` skips the envelope (live preview)."""
    rect_count = len(finding["rects"])
    labels: list[list[str]] = [[] for _ in range(rect_count)]
    token = envelope = None
    widest = max(range(rect_count), key=lambda i: finding["rects"][i][2] - finding["rects"][i][0], default=0)
    short = SHORT_LABELS.get(finding["info_type"], "REMOVED")
    if method == "MASK":
        masked = mask_text(finding["info_type"], raw)
        start = finding["span"][0]
        if len(masked) == len(raw):
            for i, (s, e) in enumerate(finding["spans"]):
                piece = masked[s - start:e - start].strip()
                labels[i] = [piece] if piece else []
        elif rect_count:
            labels[widest] = [masked]
        if rect_count:
            labels[widest].append(short)
    elif method == "HASH":
        token = crypto.pseudonym(crypto.domain_for(finding["info_type"]), raw)
        digest = token.rsplit(":", 1)[1]
        if rect_count:
            labels[widest] = [short_pseudonym(token), f"psn:{digest[:8]}", f"#{digest[:6]}"]
    elif method == "ENCRYPT":
        if encrypt:
            envelope = crypto.encrypt_value(raw)
        if rect_count:
            labels[widest] = [f"enc#{finding['n']}", f"#{finding['n']}"]
    else:  # pragma: no cover - guarded by the policy layer
        raise ValueError(f"Unsupported method {method}")
    return Replacement(finding_id=finding["id"], method=method, labels=labels, token=token, envelope=envelope)


# ───────────────────────── drawing ─────────────────────────

_FONTS: dict[int, ImageFont.ImageFont] = {}


def _font(size: int):
    font = _FONTS.get(size)
    if font is None:
        try:
            font = ImageFont.load_default(size=size)
        except TypeError:  # pragma: no cover - very old Pillow without a scalable default font
            font = ImageFont.load_default()
        _FONTS[size] = font
    return font


def pixel_box(rect, width: int, height: int) -> tuple[int, int, int, int]:
    """Pixel box that fully contains a fractional rectangle."""
    import math
    x0 = max(0, min(width, math.floor(rect[0] * width)))
    y0 = max(0, min(height, math.floor(rect[1] * height)))
    x1 = max(0, min(width, math.ceil(rect[2] * width)))
    y1 = max(0, min(height, math.ceil(rect[3] * height)))
    return x0, y0, max(x0, x1), max(y0, y1)


def _fit_label(candidates: list[str], box_w: int, box_h: int):
    pad = max(2, round(box_h * 0.12))
    preferred = max(7, round(box_h * 0.66))
    smallest = max(7, round(preferred * 0.6))
    for text in candidates:
        if not text:
            continue
        for size in range(preferred, smallest - 1, -1):
            font = _font(size)
            try:
                length = font.getlength(text)
            except AttributeError:  # pragma: no cover
                length = len(text) * size * 0.6
            if length <= box_w - 2 * pad:
                return text, font, pad
    return None


def draw_original(image: Image.Image, findings: list[dict], reveal: bool) -> Image.Image:
    """The page as uploaded. Unless revealed, every finding is pixelated so it cannot be read on screen."""
    if reveal or not findings:
        return image
    out = image.copy()
    draw = ImageDraw.Draw(out)
    width, height = out.size
    for finding in findings:
        for rect in finding["rects"]:
            box = pixel_box(rect, width, height)
            w, h = box[2] - box[0], box[3] - box[1]
            if w <= 0 or h <= 0:
                continue
            block = max(8, round(h * 0.55))
            patch = out.crop(box)
            small = patch.resize((max(1, w // block), max(1, h // block)), Image.Resampling.BOX)
            patch = small.resize((w, h), Image.Resampling.NEAREST).filter(ImageFilter.GaussianBlur(max(1.5, h * 0.12)))
            out.paste(patch, box[:2])
            draw.rectangle((box[0], box[1], box[2] - 1, box[3] - 1), outline=_OUTLINE, width=1)
    return out


def compose_protected(image: Image.Image, findings: list[dict],
                      replacements: dict[str, Replacement]) -> tuple[Image.Image, Image.Image]:
    """Paint every finding with an opaque box and its label.

    Returns the protected page and a mask (255 where a box was painted). A label is
    drawn on its own box-sized tile, so nothing can spill outside the box.
    """
    out = image.copy()
    mask = Image.new("L", out.size, 0)
    mask_draw = ImageDraw.Draw(mask)
    width, height = out.size
    for finding in findings:
        rep = replacements[finding["id"]]
        fill = _FILL[rep.method]
        drawn: list[str] = []
        for i, rect in enumerate(finding["rects"]):
            box = pixel_box(rect, width, height)
            w, h = box[2] - box[0], box[3] - box[1]
            if w <= 0 or h <= 0:
                continue
            tile = Image.new("RGB", (w, h), fill)
            fitted = _fit_label(rep.labels[i], w, h) if i < len(rep.labels) else None
            if fitted:
                text, font, pad = fitted
                tile_draw = ImageDraw.Draw(tile)
                try:
                    tile_draw.text((pad, h / 2), text, font=font, fill=_INK, anchor="lm")
                except (ValueError, TypeError):  # pragma: no cover - bitmap font without anchors
                    tile_draw.text((pad, 1), text, font=font, fill=_INK)
                drawn.append(text)
            out.paste(tile, box[:2])
            mask_draw.rectangle((box[0], box[1], box[2] - 1, box[3] - 1), fill=255)
        rep.drawn = " ".join(drawn)
    return out, mask


def covered(mask: Image.Image, rect) -> bool:
    """True when every pixel of a fractional rectangle was painted."""
    box = pixel_box(rect, *mask.size)
    if box[2] <= box[0] or box[3] <= box[1]:
        return True
    return mask.crop(box).getextrema() == (255, 255)
