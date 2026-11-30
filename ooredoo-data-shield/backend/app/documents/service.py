"""Document lifecycle: upload → scan → review → approve → protected PDF + manifest.

Everything about a document lives in ``<data dir>/documents/<id>/``:

* ``original.pdf``   the upload (deleted with the document)
* ``meta.json``      state, counts, policy, approval, output checks
* ``findings.json``  where each finding is and its masked form — never the original text
* ``output.pdf``, ``manifest.json``, ``pages/<n>.png``  written on approval

Original values are read from ``original.pdf`` when a replacement needs them and
are never written to metadata, the manifest, the audit trail or logs.
"""
from __future__ import annotations

import hashlib
import io
import json
import logging
import os
import re
import secrets
import shutil
import threading
import time
from collections import OrderedDict
from pathlib import Path

from PIL import Image, ImageChops

from .. import audit, config
from ..config import get_config
from ..db import now_iso
from ..detectors.engine import DETECTOR_VERSION
from ..errors import ApiError, not_found
from ..transforms import crypto
from . import engine, pdfio
from .sample import ensure_sample_pdf, write_sample_pdf

log = logging.getLogger("datashield.documents")

MAX_DOCUMENT_MB = 10
MAX_PAGES = 40
ALLOWED_EXTENSION = ".pdf"
METHODS = engine.METHODS

_ID = re.compile(r"^doc_[0-9a-f]{12}$")
_STREAM = re.compile(rb"stream\r?\n.*?endstream", re.S)
_SEARCH_BUDGET = 400_000_000       # values × bytes for the residual byte search
_LOCK = threading.RLock()          # one writer at a time; documents are small and operations are short

audit.LABELS.update({
    "document.uploaded": "Document uploaded",
    "document.rejected": "Document rejected",
    "document.policy_edited": "Document methods changed",
    "document.approved": "Document approved",
    "document.written": "Protected document written",
    "document.failed": "Protected document blocked",
    "document.revealed": "Original document page revealed",
    "document.downloaded": "Protected document downloaded",
    "document.deleted": "Document deleted",
})


def documents_dir() -> Path:
    return get_config().data_dir / "documents"


def _reviewer() -> tuple[str, str]:
    """The reviewer identity of this deployment, read at call time."""
    name, role = getattr(config, "reviewer_name", None), getattr(config, "reviewer_role", None)
    return (name() if callable(name) else config.REVIEWER_NAME,
            role() if callable(role) else config.REVIEWER_ROLE)


# ───────────────────────── storage ─────────────────────────

def _dir(doc_id: str) -> Path:
    if not _ID.match(doc_id or ""):
        raise not_found("Document")
    return documents_dir() / doc_id


def _write_json(path: Path, value) -> None:
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(json.dumps(value, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    os.replace(tmp, path)


def _load(doc_id: str) -> dict:
    path = _dir(doc_id) / "meta.json"
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        raise not_found("Document") from None


def _save(meta: dict) -> None:
    _write_json(_dir(meta["id"]) / "meta.json", meta)


def _findings(doc_id: str) -> list[dict]:
    try:
        return json.loads((_dir(doc_id) / "findings.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return []


def _clean_name(filename: str) -> str:
    name = (filename or "").replace("\\", "/").rsplit("/", 1)[-1]
    name = "".join(ch for ch in name if ch.isprintable()).strip()
    return name[:120] or "document.pdf"


def wipe() -> None:
    """Remove every stored document (workspace reset) and restore the sample file."""
    with _LOCK:
        shutil.rmtree(documents_dir(), ignore_errors=True)
        _forget_text()
    write_sample_pdf()


def ensure_sample() -> Path:
    return ensure_sample_pdf()


# ───────────────────────── policy ─────────────────────────

def recommended_method(info_type: str) -> str:
    """The table policy default for this infoType; a detected value is never left readable."""
    action = None
    try:
        from .. import policy_catalog
        action = policy_catalog.default_overrides().get(info_type) or policy_catalog.builtin_default(info_type)
    except Exception:  # noqa: BLE001 - fall back to the built-in table defaults
        try:
            from .. import policies
            action = policies.default_action({"info_type": info_type}, policies.PolicyContext(objective="custom"))
        except Exception:  # noqa: BLE001
            action = {"CUSTOM_SUBSCRIBER_ID": "HASH", "EMAIL_ADDRESS": "ENCRYPT"}.get(info_type)
    return action if action in METHODS else "MASK"


def _disabled_detectors() -> frozenset[str]:
    try:
        from .. import settings_store
        return frozenset(settings_store.get_raw().get("detectors_disabled") or ())
    except Exception:  # noqa: BLE001
        return frozenset()


def _method(meta: dict, info_type: str) -> str:
    method = meta["policy"].get(info_type)
    return method if method in METHODS else "MASK"


# ───────────────────────── views ─────────────────────────

def summary(meta: dict) -> dict:
    return {
        "id": meta["id"],
        "name": meta["name"],
        "pages": meta["pages"],
        "size_bytes": meta["size_bytes"],
        "created_at": meta["created_at"],
        "state": meta["state"],
        "has_text_layer": meta["has_text_layer"],
        "findings_total": meta["findings_total"],
        "rules": [{
            "info_type": t["info_type"],
            "severity": t["severity"],
            "findings": t["findings"],
            "method": _method(meta, t["info_type"]),
            "recommended": t["recommended"],
            "needs_review": t["needs_review"],
        } for t in meta["types"]],
        "policy_version": meta["policy_version"],
        "approval": meta.get("approval"),
        "output": meta.get("output"),
        "error": meta.get("error"),
    }


def list_documents() -> list[dict]:
    out = []
    root = documents_dir()
    if root.is_dir():
        for child in root.iterdir():
            if child.is_dir() and _ID.match(child.name):
                try:
                    out.append(summary(_load(child.name)))
                except ApiError:
                    continue
    out.sort(key=lambda d: (d["created_at"], d["id"]), reverse=True)
    return out


def get_document(doc_id: str) -> dict:
    return summary(_load(doc_id))


def _public_finding(finding: dict, meta: dict) -> dict:
    return {
        "id": finding["id"],
        "page": finding["page"],
        "info_type": finding["info_type"],
        "severity": finding["severity"],
        "masked": finding["masked"],
        "rects": finding["rects"],
        "certainty": finding["certainty"],
        "method": _method(meta, finding["info_type"]),
    }


def _page_number(meta: dict, page: int) -> int:
    if not 1 <= page <= meta["pages"]:
        raise not_found("Page")
    return page


def get_page(doc_id: str, page: int) -> dict:
    meta = _load(doc_id)
    _page_number(meta, page)
    width_pt, height_pt = meta["page_sizes"][page - 1]
    width, height = pdfio.pixel_size(width_pt, height_pt)
    return {
        "page": page,
        "width": width,
        "height": height,
        "findings": [_public_finding(f, meta) for f in _findings(doc_id) if f["page"] == page],
    }


# ───────────────────────── upload + scan ─────────────────────────

def _reject(status: int, code: str, message: str) -> ApiError:
    audit.log_now("document.rejected", status="blocked", message=f"Document rejected: {code}.")
    return ApiError(status, code, message)


def create(filename: str, data: bytes, attestation: bool) -> dict:
    """Validate, store and scan an uploaded PDF. Nothing in the file is executed."""
    name = _clean_name(filename)
    limit = MAX_DOCUMENT_MB * 1024 * 1024
    if not attestation:
        raise _reject(422, "ATTESTATION_REQUIRED", "Confirm that you are authorised to process this file.")
    if not name.lower().endswith(ALLOWED_EXTENSION):
        raise _reject(415, "UNSUPPORTED_FILE", "Only PDF documents are supported here.")
    if len(data) > limit:
        raise _reject(413, "FILE_TOO_LARGE", f"The file exceeds the {MAX_DOCUMENT_MB} MB limit.")
    if b"%PDF-" not in data[:1024]:
        raise _reject(415, "UNSUPPORTED_FILE", "The file is not a PDF document.")

    started = time.perf_counter()
    try:
        pdf = pdfio.open_pdf(data)
    except pdfio.PdfError as exc:
        raise _reject(422, exc.code, exc.message) from None
    try:
        pages = pdfio.page_count(pdf)
        if pages < 1:
            raise _reject(422, "PARSE_ERROR", "The PDF has no pages.")
        if pages > MAX_PAGES:
            raise _reject(413, "FILE_TOO_LARGE", f"The document has {pages} pages; the limit is {MAX_PAGES}.")
        disabled = _disabled_detectors()
        findings: list[dict] = []
        page_sizes: list[list[float]] = []
        text_lengths: list[int] = []
        unreadable: list[int] = []          # pages with content but no text to inspect
        annotations = 0
        try:
            for index in range(pages):
                page = pdfio.extract_page(pdf, index)
                page_sizes.append([page.width_pt, page.height_pt])
                text_lengths.append(len(page.text))
                annotations += pdfio.annotation_count(pdf, index)
                if page.visible_chars == 0:
                    if page.objects:
                        unreadable.append(index + 1)
                    continue
                findings.extend(engine.scan_page(page, disabled))
            source = {
                "sha256": hashlib.sha256(data).hexdigest(),
                "metadata_fields": sorted(pdfio.metadata_fields(pdf)),
                "attachments": pdfio.attachment_count(pdf),
                "annotations": annotations,
                "has_form": pdfio.form_type(pdf) != 0,
                "text_lengths": text_lengths,
            }
        except ApiError:
            raise
        except Exception:  # noqa: BLE001 - a page PDFium cannot process
            log.exception("document scan failed")
            raise _reject(422, "PARSE_ERROR", "The PDF could not be processed. It may be damaged.") from None
    finally:
        with pdfio.LOCK:
            pdf.close()

    for n, finding in enumerate(findings, start=1):
        finding["n"] = n
        finding["id"] = f"f{n:04d}"
    types = engine.summarise(findings)
    for entry in types:
        entry["recommended"] = recommended_method(entry["info_type"])

    error = None
    state = "SCANNED"
    if unreadable:
        state = "FAILED"
        if len(unreadable) == pages:
            message = ("This PDF has no text layer (it looks like a scan), so its content cannot be checked. "
                       "Reading scanned pages (OCR) is not supported yet.")
        else:
            listed = ", ".join(str(p) for p in unreadable[:8]) + ("…" if len(unreadable) > 8 else "")
            message = (f"Page{'s' if len(unreadable) > 1 else ''} {listed} ha{'ve' if len(unreadable) > 1 else 's'} "
                       "no text layer (scanned or image-only), so the content cannot be checked. "
                       "Reading scanned pages (OCR) is not supported yet.")
        error = {"code": "NO_TEXT_LAYER", "message": message}

    doc_id = "doc_" + secrets.token_hex(6)
    meta = {
        "id": doc_id,
        "name": name,
        "pages": pages,
        "size_bytes": len(data),
        "created_at": now_iso(),
        "state": state,
        "has_text_layer": not unreadable,
        "findings_total": len(findings),
        "types": types,
        "policy": {t["info_type"]: t["recommended"] for t in types},
        "policy_version": 1,
        "approval": None,
        "output": None,
        "error": error,
        "page_sizes": page_sizes,
        "dpi": pdfio.RENDER_DPI,
        "source": source,
        "timings_ms": {"scan": round((time.perf_counter() - started) * 1000, 1)},
    }
    with _LOCK:
        folder = documents_dir() / doc_id
        folder.mkdir(parents=True, exist_ok=False)
        (folder / "original.pdf").write_bytes(data)
        _write_json(folder / "findings.json", findings)
        _save(meta)
    audit.log_now(
        "document.uploaded", status="ok" if state == "SCANNED" else "blocked",
        message=(f"Document {doc_id} scanned: {pages} page(s), {len(findings)} finding(s) of {len(types)} type(s)."
                 if state == "SCANNED" else f"Document {doc_id} has pages without a text layer and cannot be checked."),
        counts={"pages": pages, "findings": len(findings), "info_types": len(types),
                "attachments_ignored": source["attachments"], "annotations_ignored": annotations},
        policy_version=1)
    return summary(meta)


def delete(doc_id: str) -> dict:
    with _LOCK:
        _load(doc_id)
        shutil.rmtree(_dir(doc_id), ignore_errors=True)
        _forget_text(doc_id)
    audit.log_now("document.deleted", status="info", message=f"Document {doc_id} and its outputs deleted.")
    return {"ok": True}


# ───────────────────────── page images ─────────────────────────

def _png(image: Image.Image) -> bytes:
    buffer = io.BytesIO()
    image.save(buffer, "PNG", compress_level=3)
    return buffer.getvalue()


def _open_original(doc_id: str):
    try:
        return pdfio.open_pdf(_dir(doc_id) / "original.pdf")
    except pdfio.PdfError:
        raise ApiError(500, "ORIGINAL_UNREADABLE", "The stored document could not be opened.") from None


def _close(pdf) -> None:
    with pdfio.LOCK:
        pdf.close()


_TEXT_CACHE: OrderedDict[tuple[str, int], pdfio.PageText] = OrderedDict()   # recently read pages, memory only
_TEXT_CACHE_PAGES = 48


def _forget_text(doc_id: str | None = None) -> None:
    with _LOCK:
        for key in [k for k in _TEXT_CACHE if doc_id is None or k[0] == doc_id]:
            del _TEXT_CACHE[key]


def _raw_values(pdf, meta: dict, findings: list[dict], page: int, fresh: bool = False) -> dict[str, str]:
    """Original text of the findings on one page, read from the stored PDF and kept in memory only.

    ``fresh=True`` always reads the file again (used by the output checks)."""
    wanted = [f for f in findings if f["page"] == page]
    if not wanted:
        return {}
    key = (meta["id"], page)
    with _LOCK:
        text = None if fresh else _TEXT_CACHE.get(key)
    if text is None:
        text = pdfio.extract_page(pdf, page - 1)
        if not fresh:
            with _LOCK:
                _TEXT_CACHE[key] = text
                _TEXT_CACHE.move_to_end(key)
                while len(_TEXT_CACHE) > _TEXT_CACHE_PAGES:
                    _TEXT_CACHE.popitem(last=False)
    if len(text.text) != meta["source"]["text_lengths"][page - 1]:
        raise ApiError(500, "ORIGINAL_CHANGED", "The stored document no longer matches its scan.")
    return {f["id"]: engine.raw_value(text, f["span"][0], f["span"][1]) for f in wanted}


def _replacements(meta: dict, findings: list[dict], raws: dict[str, str], encrypt: bool) -> dict:
    return {f["id"]: engine.plan_replacement(f, _method(meta, f["info_type"]), raws[f["id"]], encrypt)
            for f in findings}


def original_png(doc_id: str, page: int, reveal: bool) -> bytes:
    meta = _load(doc_id)
    _page_number(meta, page)
    findings = [f for f in _findings(doc_id) if f["page"] == page]
    pdf = _open_original(doc_id)
    try:
        image = pdfio.render_page(pdf, page - 1)
    finally:
        _close(pdf)
    if reveal:
        audit.log_now("document.revealed", status="info",
                      message=f"Original page {page} of document {doc_id} shown without blurring.",
                      counts={"page": page, "findings": len(findings)}, policy_version=meta["policy_version"])
    return _png(engine.draw_original(image, findings, reveal))


def protected_png(doc_id: str, page: int) -> bytes:
    meta = _load(doc_id)
    _page_number(meta, page)
    if meta["state"] == "WRITTEN":
        try:
            return (_dir(doc_id) / "pages" / f"{page}.png").read_bytes()
        except OSError:
            raise ApiError(500, "OUTPUT_MISSING", "The stored output page is missing.") from None
    if not meta["has_text_layer"]:
        raise ApiError(409, "INVALID_STATE", "There is no protected version: this document has no text layer.",
                       {"state": meta["state"]})
    findings = [f for f in _findings(doc_id) if f["page"] == page]
    pdf = _open_original(doc_id)
    try:
        image = pdfio.render_page(pdf, page - 1)
        raws = _raw_values(pdf, meta, findings, page)
    finally:
        _close(pdf)
    protected, _ = engine.compose_protected(image, findings, _replacements(meta, findings, raws, encrypt=False))
    return _png(protected)


# ───────────────────────── policy edits ─────────────────────────

def patch_policy(doc_id: str, changes: list[dict] | None, apply_all: str | None) -> dict:
    with _LOCK:
        meta = _load(doc_id)
        if meta["state"] == "WRITTEN":
            raise ApiError(409, "INVALID_STATE", "The protected document has been written; its methods can no longer "
                                                 "be changed.", {"state": meta["state"]})
        if not meta["has_text_layer"]:
            raise ApiError(409, "INVALID_STATE", "This document has no text layer, so there is nothing to protect.",
                           {"state": meta["state"]})
        if not changes and not apply_all:
            raise ApiError(422, "VALIDATION_ERROR", "Send changes or apply_all.")
        known = {t["info_type"]: t for t in meta["types"]}
        policy = dict(meta["policy"])
        if apply_all:
            if apply_all != "RECOMMENDED" and apply_all not in METHODS:
                raise ApiError(422, "VALIDATION_ERROR", "apply_all must be HASH, MASK, ENCRYPT or RECOMMENDED.")
            for info_type, entry in known.items():
                policy[info_type] = entry["recommended"] if apply_all == "RECOMMENDED" else apply_all
        for change in changes or []:
            info_type, method = change.get("info_type"), change.get("method")
            if info_type not in known:
                raise ApiError(422, "VALIDATION_ERROR", f"{info_type} was not found in this document.")
            if method not in METHODS:
                raise ApiError(422, "VALIDATION_ERROR", "A detected value must be hashed, masked or encrypted.")
            policy[info_type] = method
        changed = sorted(t for t in known if policy.get(t) != meta["policy"].get(t))
        retry = meta["state"] == "FAILED"
        if changed or retry:
            meta["policy"] = policy
            meta["policy_version"] += 1
            meta["state"] = "SCANNED"
            meta["approval"] = None
            meta["output"] = None
            meta["error"] = None
            _save(meta)
    if changed:
        audit.log_now("document.policy_edited",
                      message=f"Document {doc_id}: method changed for {len(changed)} infoType(s)"
                              + (f" (all set to {apply_all})." if apply_all else "."),
                      counts={"info_types_changed": len(changed)}, policy_version=meta["policy_version"])
    return summary(meta)


# ───────────────────────── approve + write ─────────────────────────

def _check(check_id: str, label: str, passed: bool, detail: str) -> dict:
    return {"id": check_id, "label": label, "status": "pass" if passed else "fail", "detail": detail}


def _encodings(value: str) -> list[bytes]:
    out = [value.encode("utf-8")]
    for codec in ("utf-16-be", "utf-16-le"):
        try:
            out.append(value.encode(codec))
        except UnicodeEncodeError:  # pragma: no cover
            pass
    return out


def _run_checks(meta: dict, findings: list[dict], output_path: Path, manifest: dict, page_files: list[Path],
                masks: list[bytes], replacements: dict) -> list[dict]:
    """Verify the written file. ``page_files`` are the composed pages, ``masks`` the painted areas (PNG)."""
    checks: list[dict] = []
    pages = meta["pages"]
    data = output_path.read_bytes()
    try:
        out_pdf = pdfio.open_pdf(output_path)
    except pdfio.PdfError as exc:
        return [_check("opens", "Output opens with the same number of pages", False, exc.message)]
    pdf = _open_original(meta["id"])
    try:
        out_pages = pdfio.page_count(out_pdf)
        checks.append(_check("opens", "Output opens with the same number of pages", out_pages == pages,
                             f"{out_pages} of {pages} pages."))

        # 1 — nothing but one image per page: no text, no scripts, no attachments, no annotations
        text_chars = sum(pdfio.text_char_count(out_pdf, i) for i in range(out_pages))
        checks.append(_check("no_text", "Output has no extractable text", text_chars == 0,
                             "No text layer: every page is a single image." if text_chars == 0
                             else f"{text_chars} extractable character(s) found."))
        objects = [pdfio.object_types(out_pdf, i) for i in range(out_pages)]
        only_images = all(types == [3] for types in objects)
        extras = (pdfio.attachment_count(out_pdf) + sum(pdfio.annotation_count(out_pdf, i) for i in range(out_pages))
                  + (1 if pdfio.form_type(out_pdf) else 0))
        structure = _STREAM.sub(b"", data)          # object dictionaries only, without the image streams
        active = sum(structure.count(marker) for marker in (b"/JavaScript", b"/JS", b"/Launch", b"/EmbeddedFile",
                                                            b"/AcroForm", b"/OpenAction", b"/AA", b"/Font"))
        checks.append(_check("content", "Nothing but page images in the output", only_images and extras + active == 0,
                             "One image per page; no scripts, attachments, annotations or form fields."
                             if only_images and extras + active == 0
                             else "The output contains something other than page images."))

        # 2 — every finding rectangle is painted, and the written pages are exactly the painted pages
        regions = sum(len(f["rects"]) for f in findings)
        scales = [pdfio.render_scale(*size) for size in meta["page_sizes"]]
        uncovered = 0
        identical = True
        still_original = 0
        for index in range(min(out_pages, pages)):
            rendered = pdfio.render_page(out_pdf, index, scales[index])
            with Image.open(page_files[index]) as stored:
                expected = stored.convert("RGB")
            if rendered.size != expected.size or ImageChops.difference(rendered, expected).getbbox() is not None:
                identical = False
            del expected
            on_page = [f for f in findings if f["page"] == index + 1]
            if not on_page:
                continue
            original = pdfio.render_page(pdf, index, scales[index])      # a fresh render of the uploaded page
            with Image.open(io.BytesIO(masks[index])) as stored:
                mask = stored.convert("L")
            for finding in on_page:
                for rect in finding["rects"]:
                    if not engine.covered(mask, rect):
                        uncovered += 1
                        continue
                    box = engine.pixel_box(rect, *rendered.size)
                    if rendered.size == original.size and box[2] > box[0] and box[3] > box[1] and \
                            ImageChops.difference(rendered.crop(box), original.crop(box)).getbbox() is None:
                        still_original += 1
            del original, mask, rendered
        ok = identical and uncovered == 0 and still_original == 0
        checks.append(_check(
            "coverage", "Every finding is fully covered", ok,
            f"{regions} region(s) on {pages} page(s): every pixel inside them comes from the replacement box."
            if ok else f"{uncovered + still_original} of {regions} region(s) are not fully covered"
                       + ("" if identical else "; a written page differs from the page that was composed") + "."))

        # 3 — document properties are not carried over
        carried = pdfio.metadata_fields(out_pdf)
        had = meta["source"]["metadata_fields"]
        checks.append(_check(
            "metadata", "Document properties are not carried over", not carried,
            (f"The original had {len(had)} ({', '.join(had).lower()}); the output has none." if had
             else "The original had none; the output has none.") if not carried
            else f"The output still has: {', '.join(sorted(carried)).lower()}."))

        # the original values, read again from the uploaded file (used by the two checks below)
        fresh: dict[str, str] = {}
        for page in range(1, pages + 1):
            fresh.update(_raw_values(pdf, meta, findings, page, fresh=True))
    finally:
        _close(out_pdf)
        _close(pdf)

    # 4 — the manifest lists exactly the findings
    listed = [r["id"] for r in manifest["replacements"]]
    same = listed == [f["id"] for f in findings]
    checks.append(_check("manifest", "Manifest lists every replacement", same,
                         f"{len(listed)} replacement(s) for {len(findings)} finding(s)."))

    # 5 — encrypted values decrypt, pseudonyms recompute
    encrypted = hashed = bad = 0
    for finding in findings:
        rep = replacements[finding["id"]]
        raw = fresh[finding["id"]]
        if rep.method == "ENCRYPT":
            encrypted += 1
            try:
                bad += crypto.decrypt_value(rep.envelope or "") != raw
            except crypto.DecryptionError:
                bad += 1
        elif rep.method == "HASH":
            hashed += 1
            bad += rep.token != crypto.pseudonym(crypto.domain_for(finding["info_type"]), raw)
    checks.append(_check(
        "crypto", "Encrypted values decrypt and pseudonyms recompute", bad == 0,
        f"{encrypted} envelope(s) decrypt to the original value; {hashed} pseudonym(s) equal a fresh computation."
        if bad == 0 else f"{bad} replacement(s) failed verification."))

    # 6 — no detected value survives as bytes in the output file or the manifest
    labels = "\n".join([meta["name"]] + [r["label"] for r in manifest["replacements"]]).encode("utf-8")
    manifest_bytes = json.dumps(manifest, ensure_ascii=False).encode("utf-8")
    values = {v for v in fresh.values() if len(v) >= 5}
    whole_file = len(values) * len(data) <= _SEARCH_BUDGET          # keeps a very large document responsive
    haystack = data if whole_file else _STREAM.sub(b"", data)
    texts = manifest_bytes if len(values) * len(manifest_bytes) <= _SEARCH_BUDGET else labels
    leaks = 0
    for value in values:
        if any(enc in haystack for enc in _encodings(value)) or value.encode("utf-8") in texts:
            leaks += 1
    where = "the whole output file" if whole_file else "the output file outside its page images"
    checks.append(_check("residual", "No detected value in the output file or manifest", leaks == 0,
                         f"{len(values)} distinct value(s) searched for as bytes in {where} and in the manifest; "
                         "none found." if leaks == 0 else f"{leaks} detected value(s) still present."))
    return checks


def approve(doc_id: str) -> dict:
    """Write the protected PDF and its manifest, then verify the result. Any failed check blocks the download."""
    with _LOCK:
        meta = _load(doc_id)
        if meta["state"] == "WRITTEN":
            raise ApiError(409, "INVALID_STATE", "This document has already been approved and written.",
                           {"state": meta["state"]})
        if not meta["has_text_layer"]:
            raise ApiError(409, "INVALID_STATE", "This document has no text layer, so it cannot be checked or "
                                                 "protected.", {"state": meta["state"]})
        started = time.perf_counter()
        reviewer, role = _reviewer()
        approved_at = now_iso()
        version = meta["policy_version"]
        findings = _findings(doc_id)
        folder = _dir(doc_id)
        for stale in ("output.pdf", "manifest.json"):
            (folder / stale).unlink(missing_ok=True)
        shutil.rmtree(folder / "pages", ignore_errors=True)
        staging = folder / "pages.tmp"
        shutil.rmtree(staging, ignore_errors=True)
        staging.mkdir()
        audit.log_now("document.approved", actor=reviewer, role=role, policy_version=version,
                      message=f"Document {doc_id}: methods approved for {len(meta['types'])} infoType(s).",
                      counts={"findings": len(findings), "info_types": len(meta["types"])})

        tmp = folder / "output.pdf.tmp"
        scales = [pdfio.render_scale(*size) for size in meta["page_sizes"]]
        try:
            pdf = _open_original(doc_id)
            try:
                page_files: list[Path] = []
                masks: list[bytes] = []
                replacements: dict = {}
                for page in range(1, meta["pages"] + 1):          # one page in memory at a time
                    on_page = [f for f in findings if f["page"] == page]
                    image = pdfio.render_page(pdf, page - 1, scales[page - 1])
                    raws = _raw_values(pdf, meta, on_page, page)
                    reps = _replacements(meta, on_page, raws, encrypt=True)
                    protected, mask = engine.compose_protected(image, on_page, reps)
                    replacements.update(reps)
                    page_files.append(staging / f"{page}.png")
                    page_files[-1].write_bytes(_png(protected))
                    masks.append(_png(mask))
                    del raws, image, protected, mask
            finally:
                _close(pdf)
            pdfio.write_image_pdf(page_files, scales, tmp)

            methods = {"HASH": 0, "MASK": 0, "ENCRYPT": 0}
            entries = []
            for finding in findings:
                rep = replacements[finding["id"]]
                methods[rep.method] += 1
                entry = {"id": finding["id"], "page": finding["page"], "info_type": finding["info_type"],
                         "method": rep.method, "label": rep.drawn, "rects": finding["rects"]}
                if rep.method == "HASH":
                    entry["token"] = rep.token
                elif rep.method == "ENCRYPT":
                    entry["envelope"] = rep.envelope
                entries.append(entry)
            manifest = {
                "document": {"id": doc_id, "name": meta["name"], "pages": meta["pages"],
                             "original_sha256": meta["source"]["sha256"]},
                "policy_version": version,
                "approved_by": reviewer,
                "approved_at": approved_at,
                "methods": {t["info_type"]: _method(meta, t["info_type"]) for t in meta["types"]},
                "output": {"sha256": hashlib.sha256(tmp.read_bytes()).hexdigest(), "size_bytes": tmp.stat().st_size,
                           "pages": meta["pages"], "dpi": meta["dpi"]},
                "engine": {"detectors": DETECTOR_VERSION, **pdfio.versions()},
                "replacements": entries,
            }
            checks = _run_checks(meta, findings, tmp, manifest, page_files, masks, replacements)
        except ApiError:
            tmp.unlink(missing_ok=True)
            shutil.rmtree(staging, ignore_errors=True)
            raise
        except Exception:  # noqa: BLE001 - nothing is published if writing fails
            log.exception("document write failed")
            tmp.unlink(missing_ok=True)
            shutil.rmtree(staging, ignore_errors=True)
            meta.update(state="FAILED", approval={"reviewer": reviewer, "approved_at": approved_at}, output=None,
                        error={"code": "WRITE_FAILED", "message": "The protected document could not be written."})
            _save(meta)
            audit.log_now("document.failed", status="failed", policy_version=version,
                          message=f"Document {doc_id}: writing the protected document failed.")
            return summary(meta)

        failed = [c for c in checks if c["status"] != "pass"]
        output = {"size_bytes": tmp.stat().st_size, "pages": meta["pages"], "written_at": now_iso(), "checks": checks}
        meta["approval"] = {"reviewer": reviewer, "approved_at": approved_at}
        meta["output"] = output
        meta["timings_ms"]["approve"] = round((time.perf_counter() - started) * 1000, 1)
        if failed:
            tmp.unlink(missing_ok=True)
            shutil.rmtree(staging, ignore_errors=True)
            meta["state"] = "FAILED"
            meta["error"] = {"code": "CHECK_FAILED",
                             "message": f"{len(failed)} of {len(checks)} checks failed, so the protected document "
                                        "was not released."}
            _save(meta)
            audit.log_now("document.failed", status="blocked", policy_version=version,
                          message=f"Document {doc_id}: {len(failed)} of {len(checks)} output checks failed; "
                                  "nothing was released.",
                          counts={"checks": len(checks), "failed": len(failed)})
            return summary(meta)

        os.replace(staging, folder / "pages")
        _write_json(folder / "manifest.json", manifest)
        os.replace(tmp, folder / "output.pdf")
        meta["state"] = "WRITTEN"
        meta["error"] = None
        _save(meta)
    audit.log_now("document.written", actor=reviewer, role=role, policy_version=version,
                  message=f"Document {doc_id}: protected PDF written ({meta['pages']} page(s), "
                          f"{len(findings)} replacement(s)); {len(checks)} of {len(checks)} checks passed.",
                  counts={"pages": meta["pages"], "replacements": len(findings), "hashed": methods["HASH"],
                          "masked": methods["MASK"], "encrypted": methods["ENCRYPT"], "checks": len(checks)})
    return summary(meta)


# ───────────────────────── outputs ─────────────────────────

def _written(doc_id: str) -> dict:
    meta = _load(doc_id)
    if meta["state"] != "WRITTEN":
        raise ApiError(409, "INVALID_STATE", "The protected document is available after approval.",
                       {"state": meta["state"]})
    return meta


def download(doc_id: str) -> tuple[Path, str]:
    meta = _written(doc_id)
    path = _dir(doc_id) / "output.pdf"
    if not path.exists():
        raise ApiError(500, "OUTPUT_MISSING", "The protected document is missing.")
    stem = meta["name"][:-4] if meta["name"].lower().endswith(".pdf") else meta["name"]
    audit.log_now("document.downloaded", message=f"Document {doc_id}: protected PDF downloaded.",
                  policy_version=meta["policy_version"])
    return path, f"{stem}.protected.pdf"


def manifest(doc_id: str) -> dict:
    _written(doc_id)
    try:
        return json.loads((_dir(doc_id) / "manifest.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        raise ApiError(500, "OUTPUT_MISSING", "The manifest is missing.") from None
