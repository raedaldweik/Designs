import io
import sqlite3
import zipfile

from openpyxl import Workbook, load_workbook

from app.config import get_config
from app.sample_sheet import write_sample
from app.transforms import crypto
from app.transforms.masking import mask_text

from .helpers import accept_reviews, error_code, policy, published, rule, scanned, wait_run


def upload(client, name: str, data: bytes, attest: str | None = "true"):
    form = {} if attest is None else {"attestation": attest}
    return client.post("/api/sources/upload", files={"file": (name, data, "application/octet-stream")}, data=form)


def sample_bytes(tmp_path) -> bytes:
    return write_sample(tmp_path / "sample.xlsx").read_bytes()


def xlsx_bytes(rows, title="Sheet1") -> bytes:
    wb = Workbook()
    ws = wb.active
    ws.title = title
    for row in rows:
        ws.append(row)
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def test_sample_spreadsheet_download_matches_brief(client):
    r = client.get("/api/sample-spreadsheet")
    assert r.status_code == 200 and "sample_support_cases.xlsx" in r.headers["content-disposition"]
    wb = load_workbook(io.BytesIO(r.content))
    assert wb.sheetnames == ["Requests", "Callbacks"]
    rows = list(wb["Requests"].iter_rows(values_only=True))
    assert rows[0] == ("reference", "notes", "amount_qar", "category")
    assert rows[1] == ("REF-001", "Send invoice to accounts@example.com", 350, "Billing")
    assert rows[2] == ("REF-002", "Subscriber SUB-00821 requested cancellation", 250, "Retention")
    assert rows[3] == ("REF-003", "Callback requested on +974 0000 0000", 480, "Service")
    assert len(rows) == 61


def test_novel_xlsx_goes_through_the_same_pipeline_with_real_findings(client, tmp_path):
    r = upload(client, "novel sample.xlsx", sample_bytes(tmp_path))
    assert r.status_code == 200, r.text
    body = r.json()
    src = body["source"]
    assert src["kind"] == "upload" and src["file"]["format"] == "xlsx" and src["table_count"] == 2
    assert {t["name"]: t["row_count"] for t in src["tables"]} == {"requests": 60, "callbacks": 20}
    assert any("formula" in w for w in body["warnings"])

    run = scanned(client, source_id=src["id"], dest_type="file", recovery=False)
    summary = client.get(f"/api/runs/{run['id']}/findings/summary").json()
    types = {t["info_type"] for t in summary["by_info_type"]}
    assert {"EMAIL_ADDRESS", "PHONE_NUMBER", "CUSTOM_SUBSCRIBER_ID", "PERSON_NAME", "CREDIT_CARD_NUMBER",
            "CUSTOM_QATAR_ID", "IP_ADDRESS", "LOCATION", "DATE_OF_BIRTH", "UNKNOWN_REVIEW"} <= types
    assert summary["totals"]["records_scanned"] == 80 == summary["totals"]["records_total"]
    assert summary["free_text_highlights"], "sensitive data inside an innocuously named notes field must be surfaced"

    # generic headers: every finding in the Requests sheet comes from the `notes` column content
    page = client.get(f"/api/runs/{run['id']}/findings", params={"table": "requests", "page_size": 200}).json()
    assert page["total"] > 20 and {f["column"] for f in page["findings"]} == {"notes"}
    by_row: dict[int, list] = {}
    for f in page["findings"]:
        by_row.setdefault(f["row_id"], []).append(f)
    assert [f["info_type"] for f in by_row[1]] == ["EMAIL_ADDRESS"]
    assert [f["info_type"] for f in by_row[2]] == ["CUSTOM_SUBSCRIBER_ID"]
    assert by_row[3][0]["info_type"] == "PHONE_NUMBER" and "placeholder number" in by_row[3][0]["note"].lower()
    assert [f["info_type"] for f in by_row[7]] == ["EMAIL_ADDRESS", "EMAIL_ADDRESS"]          # multiple values in one cell
    assert sorted(f["info_type"] for f in by_row[11]) == ["CUSTOM_SUBSCRIBER_ID", "PERSON_NAME", "PHONE_NUMBER", "PHONE_NUMBER"]
    assert [f["info_type"] for f in by_row[22]] == ["EMAIL_ADDRESS"]                           # prompt-injection row: just data
    assert 18 not in by_row and 14 not in by_row                                               # formula-looking + empty cells
    for f in page["findings"]:
        assert f["scope"] == "SPAN" and "@example" not in f["masked_excerpt"] and "accounts" not in f["masked_excerpt"]
        first = f["excerpt_spans"][0]
        assert "•" in f["masked_excerpt"][first["start"]:first["end"]] or first["end"] - first["start"] <= 1

    client.post(f"/api/runs/{run['id']}/recommend")
    pol = accept_reviews(client, run["id"])
    assert rule(pol, "requests", "notes", "FREE_TEXT")["action"] == "RETAIN"
    assert rule(pol, "requests", "amount_qar")["info_type"] == "NON_SENSITIVE"
    client.post(f"/api/runs/{run['id']}/approve", json={"policy_version": pol["version"]})
    client.post(f"/api/runs/{run['id']}/transform", json={})
    run = wait_run(client, run["id"])
    assert run["state"] == "READY_TO_PUBLISH", client.get(f"/api/runs/{run['id']}/validation").json()
    client.post(f"/api/runs/{run['id']}/publish", json={"confirm": True})
    run = wait_run(client, run["id"])
    assert run["state"] == "PUBLISHED"

    dest = sqlite3.connect(str(get_config().protected_db))
    dataset = run["destination"]["dataset"]
    out = {r[0]: r for r in dest.execute(f'SELECT rowid, reference, notes, amount_qar, category FROM "{dataset}__requests"')}
    src_db = sqlite3.connect(str(get_config().uploads_dir / f"{src['id']}.sqlite"))
    orig = {r[0]: r for r in src_db.execute("SELECT rowid, reference, notes, amount_qar, category FROM requests")}
    prefix = "Send invoice to "                                               # e-mail inside free text → encrypted in place
    assert out[1][2].startswith(prefix + "enc:v1:k1:") and orig[1][2].startswith(prefix)
    assert crypto.decrypt_value(out[1][2][len(prefix):]) == orig[1][2][len(prefix):]
    assert out[2][2].startswith("Subscriber psn:v1:sub:") and out[2][2].endswith(" requested cancellation")
    callback = "Callback requested on "                                      # phone inside free text → masked in place
    assert out[3][2] == callback + mask_text("PHONE_NUMBER", orig[3][2][len(callback):]) and "*" in out[3][2]
    assert len(out[3][2]) == len(orig[3][2])                                 # masking preserves length
    assert out[7][2].count("enc:v1:k1:") == 2
    changed = 0
    for row_id, row in orig.items():
        if row_id in by_row:
            changed += 1
            assert out[row_id][2] != row[2]
        else:
            assert out[row_id] == row, "rows without findings must not be transformed"
        assert out[row_id][3] == row[3] and out[row_id][1] == row[1]         # amounts + references retained with types
    assert changed == len(by_row)

    # protected export is real and formula-safe
    r = client.get(f"/api/runs/{run['id']}/export", params={"format": "xlsx"})
    assert r.status_code == 200
    wb = load_workbook(io.BytesIO(r.content))
    ws = wb["requests"]
    exported = {row[0]: row for row in ws.iter_rows(min_row=2, values_only=True)}
    assert exported["REF-018"][1].startswith("'=HYPERLINK")
    for row in ws.iter_rows(min_row=2):
        for cell in row:
            assert cell.data_type != "f"
    assert isinstance(exported["REF-001"][2], (int, float)) and exported["REF-001"][2] == 350
    r = client.get(f"/api/runs/{run['id']}/export", params={"format": "csv"})
    assert r.status_code == 200 and r.headers["content-type"].startswith("application/zip")
    with zipfile.ZipFile(io.BytesIO(r.content)) as zf:
        text = zf.read("requests.csv").decode()
    assert "'=HYPERLINK" in text and "accounts@example.com" not in text and "REF-001" in text


def test_csv_with_different_headers_and_delimiter(client):
    data = ("ticket;free text;charge\n"
            "A1;Customer email is omar.reyes22@example.org and phone +974 5550 7788;12.5\n"
            "A2;All good, nothing to report;30\n"
            "A3;;7\n").encode()
    r = upload(client, "odd headers.csv", data)
    assert r.status_code == 200, r.text
    src = r.json()["source"]
    assert src["file"]["format"] == "csv" and src["tables"][0]["row_count"] == 3
    schema = client.get(f"/api/sources/{src['id']}/tables/{src['tables'][0]['name']}/schema").json()
    assert [(c["name"], c["display_name"], c["data_type"]) for c in schema["columns"]] == [
        ("ticket", "ticket", "TEXT"), ("free_text", "free text", "TEXT"), ("charge", "charge", "REAL")]
    run = scanned(client, source_id=src["id"])
    page = client.get(f"/api/runs/{run['id']}/findings").json()
    assert [(f["row_id"], f["column"], f["info_type"]) for f in page["findings"]] == [
        (1, "free_text", "EMAIL_ADDRESS"), (1, "free_text", "PHONE_NUMBER")]
    preview = client.get(f"/api/sources/{src['id']}/tables/{src['tables'][0]['name']}/preview").json()
    cell = preview["rows"][0]["cells"][1]
    assert cell["masked"] and "omar" not in cell["value"] and len(cell["spans"]) == 2
    assert preview["rows"][1]["cells"][1] == {"value": "All good, nothing to report", "spans": [], "masked": False}


def test_upload_rejections(client, monkeypatch, tmp_path):
    good = sample_bytes(tmp_path)
    r = upload(client, "a.xlsx", good, attest=None)
    assert r.status_code == 422 and error_code(r) == "ATTESTATION_REQUIRED"
    r = upload(client, "a.xlsx", good, attest="false")
    assert r.status_code == 422 and error_code(r) == "ATTESTATION_REQUIRED"

    r = upload(client, "notes.json", b'{"a": 1}')
    assert r.status_code == 415 and error_code(r) == "UNSUPPORTED_FILE"
    r = upload(client, "macro.xlsm", good)
    assert r.status_code == 415 and error_code(r) == "MACROS_NOT_ALLOWED"
    r = upload(client, "fake.xlsx", b"reference,notes\n1,hello\n")           # content is validated, not the name
    assert r.status_code == 415 and error_code(r) == "UNSUPPORTED_FILE"
    r = upload(client, "fake.csv", good)                                       # a zip named .csv
    assert r.status_code == 415 and error_code(r) == "UNSUPPORTED_FILE"
    r = upload(client, "binary.csv", b"a,b\n\x00\x01\x02,3\n")
    assert r.status_code == 415
    r = upload(client, "legacy.xlsx", b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1" + b"\x00" * 64)
    assert r.status_code == 415

    r = upload(client, "empty.csv", b"")
    assert r.status_code == 422 and error_code(r) == "EMPTY_FILE"
    r = upload(client, "header_only.csv", b"reference,notes\n")
    assert r.status_code == 422 and error_code(r) == "EMPTY_FILE"
    r = upload(client, "latin.csv", "a,b\ncaf\xe9,1\n".encode("latin-1"))
    assert r.status_code == 422 and error_code(r) == "ENCODING_ERROR"
    r = upload(client, "broken.xlsx", b"PK\x03\x04" + b"garbage" * 20)
    assert r.status_code == 422 and error_code(r) == "CORRUPT_FILE"

    # macro payload inside an .xlsx container
    buf = io.BytesIO()
    with zipfile.ZipFile(io.BytesIO(good)) as zin, zipfile.ZipFile(buf, "w") as zout:
        for item in zin.infolist():
            zout.writestr(item, zin.read(item.filename))
        zout.writestr("xl/vbaProject.bin", b"macro")
    r = upload(client, "sneaky.xlsx", buf.getvalue())
    assert r.status_code == 415 and error_code(r) == "MACROS_NOT_ALLOWED"

    # external links
    buf = io.BytesIO()
    with zipfile.ZipFile(io.BytesIO(good)) as zin, zipfile.ZipFile(buf, "w") as zout:
        for item in zin.infolist():
            zout.writestr(item, zin.read(item.filename))
        zout.writestr("xl/externalLinks/externalLink1.xml", b"<x/>")
    r = upload(client, "links.xlsx", buf.getvalue())
    assert r.status_code == 422 and error_code(r) == "EXTERNAL_LINKS_NOT_ALLOWED"

    # decompression-bomb-like archive
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zout:
        zout.writestr("[Content_Types].xml", "<Types/>")
        zout.writestr("xl/workbook.xml", "<workbook/>")
        zout.writestr("xl/worksheets/sheet1.xml", b"0" * (30 * 1024 * 1024))
    assert len(buf.getvalue()) < 200_000
    r = upload(client, "bomb.xlsx", buf.getvalue())
    assert r.status_code == 422 and error_code(r) == "ZIP_LIMIT_EXCEEDED"

    # limits
    monkeypatch.setenv("DATASHIELD_MAX_ROWS", "5")
    r = upload(client, "rows.csv", ("a,b\n" + "x,1\n" * 7).encode())
    assert r.status_code == 422 and error_code(r) == "TOO_MANY_ROWS"
    monkeypatch.setenv("DATASHIELD_MAX_ROWS", "100000")
    monkeypatch.setenv("DATASHIELD_MAX_COLUMNS", "3")
    r = upload(client, "cols.csv", b"a,b,c,d\n1,2,3,4\n")
    assert r.status_code == 422 and error_code(r) == "TOO_MANY_COLUMNS"
    monkeypatch.setenv("DATASHIELD_MAX_COLUMNS", "200")
    monkeypatch.setenv("DATASHIELD_MAX_UPLOAD_MB", "1")
    big = ("a,b\n" + ("x" * 100 + ",1\n") * 12_000).encode()
    assert len(big) > 1024 * 1024
    r = upload(client, "big.csv", big)
    assert r.status_code == 413 and error_code(r) == "FILE_TOO_LARGE"

    # nothing was registered, nothing is left in the temp folder, rejections are audited without content
    assert [s["id"] for s in client.get("/api/sources").json()["sources"]] == ["seeded"]
    assert list(get_config().tmp_dir.glob("*")) == []
    events = client.get("/api/audit", params={"type": "upload.rejected"}).json()["events"]
    assert len(events) >= 10 and all(e["status"] in ("blocked", "failed") for e in events)


def test_headers_are_sanitised_deduplicated_and_never_trusted(client):
    rows = [["Name", "Name", None, "select * from x; --", "rowid"],
            ["Layla Haddad", "x", "y", "z", 1],
            ["=SUM(1,2)", "<script>alert(1)</script>", None, "q", 2]]
    r = upload(client, "../../etc/passwd.xlsx", xlsx_bytes(rows, title="My Sheet; DROP"))
    assert r.status_code == 200, r.text
    body = r.json()
    src = body["source"]
    assert src["name"] == "passwd.xlsx" and "/" not in src["name"]
    table = src["tables"][0]
    assert table["name"] == "my_sheet_drop"
    schema = client.get(f"/api/sources/{src['id']}/tables/{table['name']}/schema").json()
    names = [c["name"] for c in schema["columns"]]
    assert names == ["name", "name_2", "column_3", "select_from_x", "rowid_col"]
    assert any("Duplicate header" in w for w in body["warnings"])
    preview = client.get(f"/api/sources/{src['id']}/tables/{table['name']}/preview", params={"reveal": True}).json()
    assert preview["rows"][1]["cells"][0]["value"] == "=SUM(1,2)"            # literal text, never evaluated
    assert preview["rows"][1]["cells"][1]["value"] == "<script>alert(1)</script>"
    r = client.get(f"/api/sources/{src['id']}/tables/nope/schema")
    assert r.status_code == 404
    r = client.get(f"/api/sources/{src['id']}/tables/{table['name']}/preview", params={"sort": "1; DROP TABLE x"})
    assert r.status_code == 422


def test_seeded_and_uploaded_sources_share_one_engine(client, tmp_path):
    r = upload(client, "novel.xlsx", sample_bytes(tmp_path))
    src = r.json()["source"]
    run = published(client, source_id=src["id"], tables=["callbacks"], recovery=True)
    assert [t["name"] for t in run["tables"]] == ["callbacks"]
    assert run["destination"]["dataset"].startswith("upload_")
    pol = policy(client, run["id"])
    assert rule(pol, "callbacks", "contact", "EMAIL_ADDRESS")["action"] == "ENCRYPT"
    val = client.get(f"/api/runs/{run['id']}/validation").json()
    assert val["status"] == "passed" and {c["id"] for c in val["checks"]} >= {
        "row_counts", "residual_rescan", "encryption_roundtrip", "hmac_recompute", "approval_binding"}
    audit = [e["type"] for e in client.get(f"/api/runs/{run['id']}/audit").json()["events"]]
    assert audit[:2] == ["source.selected", "run.created"] and "publish.completed" in audit


def test_uploaded_files_are_always_scanned_in_full_even_when_sampling_is_on(client, tmp_path):
    assert client.patch("/api/settings", json={"scan_mode": "sample", "sample_size": 5}).status_code == 200
    try:
        src = upload(client, "sample.xlsx", sample_bytes(tmp_path)).json()["source"]
        run = scanned(client, source_id=src["id"], dest_type="file", recovery=False,
                      options={"scan_mode": "sample", "sample_size": 5})
        assert run["options"]["scan_mode"] == "full" and run["options"]["sample_size"] is None
        assert run["stats"]["records_scanned"] == run["stats"]["records_total"] == 80
        # the seeded database honours the sampling setting and reports partial coverage honestly
        seeded = scanned(client, tables=["support_tickets"])
        assert seeded["options"]["scan_mode"] == "sample"
        assert seeded["stats"]["records_scanned"] == 5 < seeded["stats"]["records_total"]
        coverage = client.get(f"/api/runs/{seeded['id']}/findings/summary").json()["coverage"]
        assert coverage["mode"] == "sample" and coverage["rows_scanned"] == 5
    finally:
        client.patch("/api/settings", json={"scan_mode": "full"})
