"""PDF de-identification: scan, review, approve, protected output and its manifest."""
from __future__ import annotations

import io
import json
import re

import pypdfium2 as pdfium
import pytest
from PIL import Image, ImageChops, ImageDraw

from app.documents import pdfio
from app.documents import sample as S

EXPECTED_TYPES = {
    "PERSON_NAME", "PHONE_NUMBER", "EMAIL_ADDRESS", "CREDIT_CARD_NUMBER", "DATE_OF_BIRTH", "IP_ADDRESS",
    "CUSTOM_QATAR_ID", "CUSTOM_SUBSCRIBER_ID", "CUSTOM_IMEI", "CUSTOM_IMSI", "CUSTOM_PAYMENT_REFERENCE", "LOCATION",
}


# ───────────────────────── helpers ─────────────────────────

def _sample(client) -> bytes:
    r = client.get("/api/sample-document")
    assert r.status_code == 200 and r.headers["content-type"] == "application/pdf"
    return r.content


def _upload(client, data: bytes, name: str = "complaint.pdf", attestation: str = "true"):
    return client.post("/api/documents", files={"file": (name, data, "application/pdf")},
                       data={"attestation": attestation})


def _scanned(client) -> dict:
    r = _upload(client, _sample(client))
    assert r.status_code == 200, r.text
    return r.json()


def _image(response) -> Image.Image:
    assert response.status_code == 200, response.text
    assert response.headers["content-type"] == "image/png"
    assert response.headers["cache-control"] == "no-store"
    return Image.open(io.BytesIO(response.content)).convert("RGB")


def _pages(client, doc: dict) -> list[dict]:
    return [client.get(f"/api/documents/{doc['id']}/pages/{n}").json() for n in range(1, doc["pages"] + 1)]


def _box(rect, size) -> tuple[int, int, int, int]:
    import math
    w, h = size
    return (math.floor(rect[0] * w), math.floor(rect[1] * h), math.ceil(rect[2] * w), math.ceil(rect[3] * h))


def _blank_boxes(image: Image.Image, findings: list[dict]) -> Image.Image:
    out = image.copy()
    draw = ImageDraw.Draw(out)
    for f in findings:
        for rect in f["rects"]:
            b = _box(rect, out.size)
            draw.rectangle((b[0], b[1], b[2] - 1, b[3] - 1), fill=(0, 255, 0))
    return out


def _same(a: Image.Image, b: Image.Image) -> bool:
    return a.size == b.size and ImageChops.difference(a, b).getbbox() is None


def _read_pdf(data: bytes) -> dict:
    """Open a PDF with PDFium and report what is in it."""
    with pdfio.LOCK:
        pdf = pdfium.PdfDocument(data)
        try:
            pages, text, objects = len(pdf), [], []
            for i in range(pages):
                page = pdf[i]
                textpage = page.get_textpage()
                text.append(textpage.get_text_range())
                objects.append([o.type for o in page.get_objects(max_depth=1)])
                textpage.close()
                page.close()
            return {"pages": pages, "text": text, "objects": objects, "metadata": pdf.get_metadata_dict(),
                    "attachments": pdf.count_attachments(), "form": pdf.get_formtype()}
        finally:
            pdf.close()


def _render(data: bytes, index: int) -> Image.Image:
    pdf = pdfio.open_pdf(data)
    try:
        return pdfio.render_page(pdf, index)
    finally:
        with pdfio.LOCK:
            pdf.close()


def _contains(data: bytes, value: str) -> bool:
    return any(value.encode(codec) in data for codec in ("utf-8", "utf-16-be", "utf-16-le"))


def _canvas_pdf(draw, **kwargs) -> bytes:
    from reportlab.lib.pagesizes import A4
    from reportlab.pdfgen import canvas
    buffer = io.BytesIO()
    c = canvas.Canvas(buffer, pagesize=A4, invariant=1, **kwargs)
    draw(c)
    c.save()
    return buffer.getvalue()


def _image_only_pdf() -> bytes:
    image = Image.new("RGB", (800, 1100), "white")
    ImageDraw.Draw(image).text((60, 80), f"Scanned letter for {S.CUSTOMER}, mobile {S.MOBILE}", fill="black")
    buffer = io.BytesIO()
    image.save(buffer, "PDF", resolution=100)
    return buffer.getvalue()


# ───────────────────────── sample document ─────────────────────────

def test_sample_document_is_a_real_two_page_pdf(client, tmp_path):
    data = _sample(client)
    assert data.startswith(b"%PDF-")
    info = _read_pdf(data)
    assert info["pages"] == 2
    text = " ".join(" ".join(t.split()) for t in info["text"])
    for value in S.SENSITIVE_VALUES:
        assert value in text, value
    assert info["metadata"]["Author"] == S.AGENT            # a property that must not survive protection
    # deterministic: writing it again gives the same bytes
    again = S.write_sample_pdf(tmp_path / "again.pdf").read_bytes()
    assert again == data


# ───────────────────────── scan ─────────────────────────

def test_scan_finds_the_expected_types_on_the_right_pages(client):
    doc = _scanned(client)
    assert doc["state"] == "SCANNED" and doc["has_text_layer"] is True
    assert doc["pages"] == 2 and doc["policy_version"] == 1
    assert doc["approval"] is None and doc["output"] is None and doc["error"] is None
    assert doc["name"] == "complaint.pdf" and doc["size_bytes"] > 1000

    rules = {r["info_type"]: r for r in doc["rules"]}
    assert set(rules) == EXPECTED_TYPES
    assert sum(r["findings"] for r in rules.values()) == doc["findings_total"]
    # same defaults as the table policy; a detected value is never left readable
    assert rules["CUSTOM_SUBSCRIBER_ID"]["recommended"] == "HASH"
    assert rules["EMAIL_ADDRESS"]["recommended"] == "ENCRYPT"
    assert rules["PHONE_NUMBER"]["recommended"] == "MASK"
    assert all(r["method"] == r["recommended"] and r["method"] in ("HASH", "MASK", "ENCRYPT") for r in doc["rules"])
    assert rules["CUSTOM_QATAR_ID"]["severity"] == "CRITICAL" and rules["CREDIT_CARD_NUMBER"]["severity"] == "CRITICAL"
    assert rules["PERSON_NAME"]["needs_review"] is True      # "Mrs. Al-Kuwari" is a heuristic match

    pages = _pages(client, doc)
    assert sum(len(p["findings"]) for p in pages) == doc["findings_total"]
    types = [{f["info_type"] for f in p["findings"]} for p in pages]
    assert {"DATE_OF_BIRTH", "CUSTOM_QATAR_ID", "CREDIT_CARD_NUMBER", "CUSTOM_IMSI", "IP_ADDRESS", "LOCATION"} <= types[0]
    assert not {"DATE_OF_BIRTH", "CUSTOM_QATAR_ID", "CREDIT_CARD_NUMBER", "CUSTOM_IMSI", "IP_ADDRESS"} & types[1]
    count = lambda page, t: sum(f["info_type"] == t for f in page["findings"])  # noqa: E731
    assert count(pages[1], "CUSTOM_PAYMENT_REFERENCE") == 4 and count(pages[0], "CUSTOM_PAYMENT_REFERENCE") == 1
    assert count(pages[1], "CUSTOM_SUBSCRIBER_ID") == 2 and count(pages[1], "CUSTOM_IMEI") == 2
    assert count(pages[0], "EMAIL_ADDRESS") == 2 and count(pages[1], "EMAIL_ADDRESS") == 1

    ids = [f["id"] for p in pages for f in p["findings"]]
    assert len(set(ids)) == len(ids)
    for n, page in enumerate(pages, start=1):
        assert page["page"] == n and page["width"] > 1000 and page["height"] > page["width"]
        for f in page["findings"]:
            assert f["page"] == n and f["rects"] and f["method"] == rules[f["info_type"]]["method"]
            assert f["certainty"] in ("validated", "deterministic", "contextual", "heuristic")
            for x0, y0, x1, y1 in f["rects"]:
                assert 0 <= x0 < x1 <= 1 and 0 <= y0 < y1 <= 1
                assert 0.008 < y1 - y0 < 0.03 and 0.02 < x1 - x0 < 0.5      # one line of text, not a block
    # the address in the narrative wraps: one finding, one box per line
    wrapped = [f for f in pages[0]["findings"] if len(f["rects"]) == 2]
    assert [f["info_type"] for f in wrapped] == ["LOCATION"]
    first, second = wrapped[0]["rects"]
    assert second[1] >= first[3] - 0.002 and second[0] < first[0]

    # masked forms follow the masking rules; nothing in the API responses carries an original value
    masked = {f["masked"] for p in pages for f in p["findings"]}
    assert {"+974 **** **34", "**** **** **** 1111", "***********", "1988-**-**", "SUB-******"} <= masked
    blob = json.dumps([doc, pages, client.get("/api/documents").json()])
    for value in S.SENSITIVE_VALUES:
        assert value not in blob, value


def test_boxes_sit_on_the_text_and_the_original_is_blurred_until_revealed(client):
    doc = _scanned(client)
    page = _pages(client, doc)[0]
    base = f"/api/documents/{doc['id']}/pages/1"
    revealed = _image(client.get(f"{base}/original.png?reveal=true"))
    blurred = _image(client.get(f"{base}/original.png"))
    assert revealed.size == (page["width"], page["height"])
    # every box covers ink in the real page …
    for f in page["findings"]:
        for rect in f["rects"]:
            assert revealed.crop(_box(rect, revealed.size)).convert("L").getextrema()[0] < 110, f
    # … the default image differs from the real page only inside the boxes
    assert not _same(blurred, revealed)
    assert _same(_blank_boxes(blurred, page["findings"]), _blank_boxes(revealed, page["findings"]))
    for f in page["findings"]:
        for rect in f["rects"]:
            box = _box(rect, revealed.size)
            assert not _same(blurred.crop(box), revealed.crop(box))

    events = client.get("/api/audit").json()["events"]
    kinds = [e["type"] for e in events]
    assert kinds.count("document.revealed") == 1 and "document.uploaded" in kinds
    assert client.get(f"{base}/original.png").status_code == 200
    assert client.get(f"/api/documents/{doc['id']}/pages/3/original.png").status_code == 404
    assert client.get(f"/api/documents/{doc['id']}/pages/0").status_code == 404


# ───────────────────────── methods, approval, output ─────────────────────────

@pytest.mark.parametrize("method", ["MASK", "HASH", "ENCRYPT", "RECOMMENDED"])
def test_each_method_writes_a_verified_output(client, method):
    from app.transforms import crypto
    from app.transforms.engine import protect_token

    doc = _scanned(client)
    base = f"/api/documents/{doc['id']}"
    r = client.patch(f"{base}/policy", json={"apply_all": method})
    assert r.status_code == 200, r.text
    doc = r.json()
    if method != "RECOMMENDED":
        assert {rule["method"] for rule in doc["rules"]} == {method} and doc["policy_version"] == 2
    pages = _pages(client, doc)

    # live preview: the page as it will be written
    previews = []
    for n, page in enumerate(pages, start=1):
        original = _image(client.get(f"{base}/pages/{n}/original.png?reveal=true"))
        preview = _image(client.get(f"{base}/pages/{n}/protected.png"))
        assert _same(_blank_boxes(preview, page["findings"]), _blank_boxes(original, page["findings"]))
        for f in page["findings"]:
            for rect in f["rects"]:
                box = _box(rect, original.size)
                assert not _same(preview.crop(box), original.crop(box))
        previews.append(preview)

    r = client.post(f"{base}/approve")
    assert r.status_code == 200, r.text
    done = r.json()
    assert done["state"] == "WRITTEN" and done["error"] is None
    assert done["approval"]["reviewer"] and done["approval"]["approved_at"]
    checks = {c["id"]: c for c in done["output"]["checks"]}
    assert set(checks) == {"opens", "no_text", "content", "coverage", "metadata", "manifest", "crypto", "residual"}
    assert all(c["status"] == "pass" and c["label"] and c["detail"] for c in checks.values()), checks
    assert done["output"]["pages"] == 2 and done["output"]["size_bytes"] > 10_000

    # the protected PDF: page images only, no text, no properties, none of the original strings
    r = client.get(f"{base}/download")
    assert r.status_code == 200 and r.headers["content-type"] == "application/pdf"
    assert "complaint.protected.pdf" in r.headers["content-disposition"]
    output = r.content
    assert len(output) == done["output"]["size_bytes"]
    info = _read_pdf(output)
    assert info["pages"] == 2
    assert all(t.strip() == "" for t in info["text"])
    assert all(types == [3] for types in info["objects"])            # exactly one image object per page
    assert info["attachments"] == 0 and info["form"] == 0
    assert not any(info["metadata"].get(k) for k in ("Title", "Author", "Subject", "Keywords"))
    for value in S.SENSITIVE_VALUES:
        assert not _contains(output, value), value
    compact = re.compile(rb"SUB-\d{5,8}|PAY-[A-Z0-9]{8,16}|@example\.")
    structure = re.sub(rb"stream\r?\n.*?endstream", b"", output, flags=re.S)
    assert not compact.search(structure) and b"/Font" not in structure and b"/JavaScript" not in structure

    # what was previewed is what was written, and it is what the stored page shows
    for n in (1, 2):
        stored = _image(client.get(f"{base}/pages/{n}/protected.png"))
        assert _same(stored, previews[n - 1])
        assert _same(_render(output, n - 1), stored)

    # manifest: one entry per finding, tokens and envelopes only — never an original value
    r = client.get(f"{base}/manifest")
    assert r.status_code == 200
    manifest = r.json()
    assert manifest["approved_by"] == done["approval"]["reviewer"]
    assert manifest["approved_at"] == done["approval"]["approved_at"]
    assert manifest["policy_version"] == done["policy_version"]
    assert manifest["document"]["id"] == doc["id"] and manifest["document"]["pages"] == 2
    entries = manifest["replacements"]
    findings = [f for p in pages for f in p["findings"]]
    assert [e["id"] for e in entries] == [f["id"] for f in findings]
    for value in S.SENSITIVE_VALUES:
        assert value not in r.text, value
    by_method = {m: [e for e in entries if e["method"] == m] for m in ("MASK", "HASH", "ENCRYPT")}
    if method != "RECOMMENDED":
        assert len(by_method[method]) == len(entries)
    else:
        assert all(by_method.values())
    for e in entries:
        assert e["page"] in (1, 2) and e["rects"] and isinstance(e["label"], str)
        assert ("token" in e) == (e["method"] == "HASH") and ("envelope" in e) == (e["method"] == "ENCRYPT")
    for e in by_method["MASK"]:
        assert "*" in e["label"] or e["label"].isupper()
    for e in by_method["HASH"]:
        assert re.fullmatch(r"psn:v1:[a-z]+:[0-9a-f]{64}", e["token"])
        assert e["label"] == "" or e["token"].rsplit(":", 1)[1].startswith(e["label"].lstrip("#").rsplit(":", 1)[-1])
    for e in by_method["ENCRYPT"]:
        assert e["envelope"].startswith("enc:v1:k1:") and e["label"] in (f"enc#{int(e['id'][1:])}", f"#{int(e['id'][1:])}")

    # pseudonyms are the table pseudonyms for the same value (same key, same domain)
    tokens = {e["token"] for e in by_method["HASH"]}
    if method in ("HASH", "RECOMMENDED"):
        assert protect_token("HASH", "CUSTOM_SUBSCRIBER_ID", S.SUBSCRIBER, False) in tokens
        assert crypto.pseudonym(crypto.domain_for("CUSTOM_SUBSCRIBER_ID"), S.SECOND_SUBSCRIBER) in tokens
        subscriber = [e["token"] for e in entries if e["info_type"] == "CUSTOM_SUBSCRIBER_ID"]
        assert len(subscriber) == 4 and len(set(subscriber)) == 2      # equal values stay equal across pages
    if method == "HASH":
        for info_type, value in (("EMAIL_ADDRESS", S.EMAIL), ("PHONE_NUMBER", S.MOBILE), ("CUSTOM_IMEI", S.IMEI),
                                 ("PERSON_NAME", S.CUSTOMER), ("LOCATION", S.ADDRESS)):
            assert protect_token("HASH", info_type, value, False) in tokens, info_type

    # envelopes decrypt to the original values (the wrapped address comes back as one line)
    decrypted = {crypto.decrypt_value(e["envelope"]) for e in by_method["ENCRYPT"]}
    if method in ("ENCRYPT", "RECOMMENDED"):
        assert {S.EMAIL, S.MANAGER_EMAIL} <= decrypted
    if method == "ENCRYPT":
        assert set(S.SENSITIVE_VALUES) <= decrypted
        assert "Al-Kuwari" in decrypted                                     # the heuristic "Mrs. …" match
        assert len({e["envelope"] for e in entries}) == len(entries)       # fresh nonce per value

    # written documents are final
    assert client.patch(f"{base}/policy", json={"apply_all": "MASK"}).status_code == 409
    assert client.post(f"{base}/approve").status_code == 409
    assert client.get(f"{base}").json()["state"] == "WRITTEN"

    # nothing in the audit trail carries an original value
    events = client.get("/api/audit").json()["events"]
    kinds = {e["type"] for e in events}
    assert {"document.uploaded", "document.approved", "document.written", "document.downloaded"} <= kinds
    trail = json.dumps(events)
    for value in S.SENSITIVE_VALUES:
        assert value not in trail, value


def test_no_download_before_approval(client):
    doc = _scanned(client)
    base = f"/api/documents/{doc['id']}"
    for path in ("download", "manifest"):
        r = client.get(f"{base}/{path}")
        assert r.status_code == 409 and r.json()["detail"]["code"] == "INVALID_STATE"
    assert client.get("/api/documents").json()["documents"][0]["id"] == doc["id"]


def test_policy_patch_and_apply_all(client):
    doc = _scanned(client)
    base = f"/api/documents/{doc['id']}"
    before = client.get(f"{base}/pages/1/protected.png").content

    r = client.patch(f"{base}/policy", json={"changes": [{"info_type": "PHONE_NUMBER", "method": "HASH"}]})
    assert r.status_code == 200
    one = r.json()
    methods = {rule["info_type"]: rule["method"] for rule in one["rules"]}
    assert methods["PHONE_NUMBER"] == "HASH" and methods["CREDIT_CARD_NUMBER"] == "MASK" and one["policy_version"] == 2
    recommended = {rule["info_type"]: rule["recommended"] for rule in one["rules"]}
    assert recommended["PHONE_NUMBER"] == "MASK"
    page = client.get(f"{base}/pages/1").json()
    assert {f["method"] for f in page["findings"] if f["info_type"] == "PHONE_NUMBER"} == {"HASH"}
    assert client.get(f"{base}/pages/1/protected.png").content != before

    r = client.patch(f"{base}/policy", json={"apply_all": "ENCRYPT"})
    assert {rule["method"] for rule in r.json()["rules"]} == {"ENCRYPT"} and r.json()["policy_version"] == 3
    # apply_all first, then the listed changes
    r = client.patch(f"{base}/policy", json={"apply_all": "MASK",
                                             "changes": [{"info_type": "EMAIL_ADDRESS", "method": "HASH"}]})
    methods = {rule["info_type"]: rule["method"] for rule in r.json()["rules"]}
    assert methods["EMAIL_ADDRESS"] == "HASH" and set(methods.values()) == {"MASK", "HASH"}
    r = client.patch(f"{base}/policy", json={"apply_all": "RECOMMENDED"})
    back = r.json()
    assert all(rule["method"] == rule["recommended"] for rule in back["rules"]) and back["policy_version"] == 5
    assert client.get(f"{base}/pages/1/protected.png").content == before
    # nothing changes → the version stays
    assert client.patch(f"{base}/policy", json={"apply_all": "RECOMMENDED"}).json()["policy_version"] == 5

    for body in ({"changes": [{"info_type": "PHONE_NUMBER", "method": "RETAIN"}]},
                 {"changes": [{"info_type": "PHONE_NUMBER", "method": "REDACT"}]},
                 {"changes": [{"info_type": "NOT_A_TYPE", "method": "MASK"}]},
                 {"apply_all": "RETAIN"}, {}):
        r = client.patch(f"{base}/policy", json=body)
        assert r.status_code == 422, body
    assert client.get(base).json()["policy_version"] == 5
    assert client.patch("/api/documents/doc_000000000000/policy", json={"apply_all": "MASK"}).status_code == 404


# ───────────────────────── documents that cannot be read ─────────────────────────

def test_image_only_pdf_is_accepted_but_not_protected(client):
    r = _upload(client, _image_only_pdf(), "scan.pdf")
    assert r.status_code == 200, r.text
    doc = r.json()
    assert doc["has_text_layer"] is False and doc["findings_total"] == 0 and doc["rules"] == []
    assert doc["state"] == "FAILED" and doc["error"]["code"] == "NO_TEXT_LAYER"
    assert "OCR" in doc["error"]["message"] and "not supported" in doc["error"]["message"]
    base = f"/api/documents/{doc['id']}"
    assert client.get(f"{base}/pages/1").json()["findings"] == []
    assert client.get(f"{base}/pages/1/original.png").status_code == 200
    for r in (client.post(f"{base}/approve"), client.get(f"{base}/pages/1/protected.png"),
              client.get(f"{base}/download"), client.patch(f"{base}/policy", json={"apply_all": "MASK"})):
        assert r.status_code == 409 and r.json()["detail"]["code"] == "INVALID_STATE"


def test_a_scanned_page_inside_a_text_document_blocks_it(client, tmp_path):
    scan = tmp_path / "scan.png"
    image = Image.new("RGB", (600, 300), "white")
    ImageDraw.Draw(image).text((20, 20), f"ID card {S.QATAR_ID}", fill="black")
    image.save(scan)

    def draw(c):
        c.drawString(72, 760, f"Statement for {S.EMAIL}")
        c.showPage()
        c.drawImage(str(scan), 72, 400, width=300, height=150)
        c.showPage()

    doc = _upload(client, _canvas_pdf(draw), "mixed.pdf").json()
    assert doc["state"] == "FAILED" and doc["has_text_layer"] is False
    assert doc["error"]["code"] == "NO_TEXT_LAYER" and "Page 2" in doc["error"]["message"]
    assert doc["findings_total"] == 1                      # the text page was still inspected
    assert client.post(f"/api/documents/{doc['id']}/approve").status_code == 409


def test_rejected_uploads(client):
    sample = _sample(client)

    def code(response):
        return response.status_code, response.json()["detail"]["code"]

    assert code(_upload(client, sample, attestation="")) == (422, "ATTESTATION_REQUIRED")
    assert code(_upload(client, b"name,phone\nA,+974 5550 1234\n", "contacts.csv")) == (415, "UNSUPPORTED_FILE")
    assert code(_upload(client, sample, "complaint.pdf.exe")) == (415, "UNSUPPORTED_FILE")
    assert code(_upload(client, b"PK\x03\x04 not a pdf at all", "renamed.pdf")) == (415, "UNSUPPORTED_FILE")
    assert code(_upload(client, b"", "empty.pdf")) == (415, "UNSUPPORTED_FILE")
    assert code(_upload(client, b"%PDF-1.7\nthis is not a real document", "broken.pdf")) == (422, "PARSE_ERROR")

    limit = 10 * 1024 * 1024
    assert code(_upload(client, sample + b"\n" * (limit + 1 - len(sample)), "big.pdf")) == (413, "FILE_TOO_LARGE")
    assert code(_upload(client, sample + b"\n" * (limit + 600_000), "huge.pdf")) == (413, "FILE_TOO_LARGE")

    encrypted = _canvas_pdf(lambda c: (c.drawString(72, 760, f"Mobile {S.MOBILE}"), c.showPage()), encrypt="secret")
    r = _upload(client, encrypted, "locked.pdf")
    assert code(r) == (422, "PARSE_ERROR") and "password" in r.json()["detail"]["message"].lower()

    def many(c):
        for n in range(41):
            c.drawString(72, 760, f"Page {n + 1}")
            c.showPage()

    r = _upload(client, _canvas_pdf(many), "long.pdf")
    assert code(r) == (413, "FILE_TOO_LARGE") and "41 pages" in r.json()["detail"]["message"]

    assert client.get("/api/documents").json() == {"documents": []}
    for path in ("/api/documents/doc_000000000000", "/api/documents/nope", "/api/documents/..%2F..%2Fkeys/download"):
        assert client.get(path).status_code == 404
    kinds = [e["type"] for e in client.get("/api/audit").json()["events"]]
    assert "document.rejected" in kinds and "document.uploaded" not in kinds


# ───────────────────────── layout cases ─────────────────────────

def test_value_split_across_lines_and_a_rotated_page(client):
    from app.transforms import crypto

    def draw(c):
        c.setFont("Helvetica", 11)
        c.drawString(72, 700, "The second outage was escalated by the account owner Fatima")
        c.drawString(72, 684, "Al-Kuwari after the engineer missed the visit.")
        c.showPage()
        c.setPageRotation(90)
        c.setFont("Helvetica", 14)
        c.drawString(150, 300, S.EMAIL)
        c.showPage()
        c.setPageRotation(180)
        c.drawString(200, 500, S.SUBSCRIBER)
        c.showPage()

    doc = _upload(client, _canvas_pdf(draw), "layout.pdf").json()
    base = f"/api/documents/{doc['id']}"
    assert doc["state"] == "SCANNED" and doc["findings_total"] == 3
    first, second, third = _pages(client, doc)

    # one name, two boxes: end of the first line and start of the next
    (name,) = first["findings"]
    assert name["info_type"] == "PERSON_NAME" and name["masked"] == "****** **-******" and len(name["rects"]) == 2
    upper, lower = name["rects"]
    assert lower[1] > upper[1] and lower[0] < upper[0]

    # rotated pages (text running down the page, text upside down): one box, exactly where the text is drawn
    boxes = {}
    for n, page, info_type in ((2, second, "EMAIL_ADDRESS"), (3, third, "CUSTOM_SUBSCRIBER_ID")):
        (finding,) = page["findings"]
        assert finding["info_type"] == info_type and len(finding["rects"]) == 1
        revealed = _image(client.get(f"{base}/pages/{n}/original.png?reveal=true"))
        ink = ImageChops.invert(revealed.convert("L")).point(lambda v: 255 if v > 40 else 0).getbbox()
        box = _box(finding["rects"][0], revealed.size)
        assert box[0] <= ink[0] and box[1] <= ink[1] and box[2] >= ink[2] and box[3] >= ink[3]
        assert (box[2] - box[0]) < (ink[2] - ink[0]) + 18 and (box[3] - box[1]) < (ink[3] - ink[1]) + 18
        boxes[n] = (box, revealed.size)
    assert boxes[2][0][3] - boxes[2][0][1] > 4 * (boxes[2][0][2] - boxes[2][0][0])      # a tall, narrow box

    client.patch(f"{base}/policy", json={"apply_all": "HASH"})
    done = client.post(f"{base}/approve").json()
    assert done["state"] == "WRITTEN" and all(c["status"] == "pass" for c in done["output"]["checks"])
    tokens = {e["info_type"]: e["token"] for e in client.get(f"{base}/manifest").json()["replacements"]}
    assert tokens["PERSON_NAME"] == crypto.pseudonym(crypto.domain_for("PERSON_NAME"), S.CUSTOMER)
    assert tokens["EMAIL_ADDRESS"] == crypto.pseudonym("email", S.EMAIL)
    output = client.get(f"{base}/download").content
    info = _read_pdf(output)
    assert info["pages"] == 3 and all(t.strip() == "" for t in info["text"])
    # the protected rotated pages keep their orientation and have nothing left to read: only the box on white paper
    for n in (2, 3):
        box, size = boxes[n]
        written = _render(output, n - 1)
        assert written.size == size
        assert ImageChops.invert(written.convert("L")).point(lambda v: 255 if v > 40 else 0).getbbox() == box


def test_scripts_attachments_links_and_form_fields_are_not_copied(client):
    def draw(c):
        c.drawString(72, 760, f"Refund request from {S.EMAIL}")
        c.linkURL("https://example.com/claim", (72, 700, 300, 720))
        c.acroForm.textfield(name="contact", value=S.AGENT, x=72, y=640, width=220, height=22)
        c.showPage()

    source = _canvas_pdf(draw)
    with pdfio.LOCK:
        pdf = pdfium.PdfDocument(source)
        attachment = pdf.new_attachment("notes.txt")
        attachment.set_data(f"call {S.MOBILE}".encode())
        buffer = io.BytesIO()
        pdf.save(buffer)
        pdf.close()
    source = buffer.getvalue()
    before = _read_pdf(source)
    assert before["attachments"] == 1 and before["form"] != 0

    doc = _upload(client, source, "active.pdf").json()
    assert doc["state"] == "SCANNED" and doc["findings_total"] == 1
    base = f"/api/documents/{doc['id']}"
    done = client.post(f"{base}/approve").json()
    assert done["state"] == "WRITTEN" and all(c["status"] == "pass" for c in done["output"]["checks"])
    output = client.get(f"{base}/download").content
    after = _read_pdf(output)
    assert after["attachments"] == 0 and after["form"] == 0 and after["objects"] == [[3]]
    structure = re.sub(rb"stream\r?\n.*?endstream", b"", output, flags=re.S)
    for marker in (b"/Annot", b"/AcroForm", b"/EmbeddedFile", b"/URI", b"/JavaScript", b"notes.txt"):
        assert marker not in structure, marker
    for value in (S.MOBILE, S.AGENT, S.EMAIL):
        assert not _contains(output, value)
    # the form field's value is not drawn into the output either: below the first line the page is blank
    written = _render(output, 0)
    lower = written.crop((0, int(written.size[1] * 0.14), written.size[0], written.size[1])).convert("L")
    assert lower.getextrema() == (255, 255)


# ───────────────────────── housekeeping ─────────────────────────

def test_delete_and_reset_remove_documents(client):
    from app.documents import service

    first, second = _scanned(client), _scanned(client)
    assert client.post(f"/api/documents/{second['id']}/approve").json()["state"] == "WRITTEN"
    listed = client.get("/api/documents").json()["documents"]
    assert {d["id"] for d in listed} == {first["id"], second["id"]}
    assert [d["created_at"] for d in listed] == sorted((d["created_at"] for d in listed), reverse=True)

    assert client.delete(f"/api/documents/{first['id']}").json() == {"ok": True}
    assert client.get(f"/api/documents/{first['id']}").status_code == 404
    assert client.delete(f"/api/documents/{first['id']}").status_code == 404
    assert not (service.documents_dir() / first["id"]).exists()
    assert (service.documents_dir() / second["id"] / "output.pdf").exists()

    r = client.post("/api/demo/reset", json={"confirm": "RESET"})
    assert r.status_code == 200, r.text
    assert client.get("/api/documents").json() == {"documents": []}
    assert not service.documents_dir().exists() or not any(service.documents_dir().iterdir())
    assert client.get(f"/api/documents/{second['id']}/download").status_code == 404
    assert _sample(client).startswith(b"%PDF-")                    # the sample is restored
    assert _scanned(client)["state"] == "SCANNED"                  # and the workspace still works


def test_stored_metadata_never_holds_original_values(client):
    from app.documents import service

    doc = _scanned(client)
    client.patch(f"/api/documents/{doc['id']}/policy", json={"apply_all": "ENCRYPT"})
    assert client.post(f"/api/documents/{doc['id']}/approve").json()["state"] == "WRITTEN"
    folder = service.documents_dir() / doc["id"]
    names = {p.name for p in folder.iterdir()}
    assert {"original.pdf", "meta.json", "findings.json", "output.pdf", "manifest.json", "pages"} <= names
    for name in ("meta.json", "findings.json", "manifest.json", "output.pdf"):
        data = (folder / name).read_bytes()
        for value in S.SENSITIVE_VALUES:
            assert not _contains(data, value), (name, value)
