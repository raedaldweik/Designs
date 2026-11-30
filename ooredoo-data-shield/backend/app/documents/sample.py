"""Sample document: a two-page customer complaint and account summary.

Every person, number and address in it is made up (example.* e-mail domains,
555x phone numbers, a documentation-range IP address, the public test card
number). The file is deterministic so tests can rely on its content.
"""
from __future__ import annotations

from pathlib import Path

from ..config import get_config

SAMPLE_DOC_FILENAME = "customer-complaint-CC-2026-004418.pdf"

# Values the tests look for (and must never find in a protected output).
CUSTOMER = "Fatima Al-Kuwari"
AGENT = "Omar Haddad"
APPROVER = "Khalid Al-Marri"
MANAGER = "Laura Fernandes"
MOBILE = "+974 5550 1234"
SECOND_LINE = "+974 5550 7721"
CALLBACK = "5550 9087"
EMAIL = "fatima.alkuwari@example.com"
MANAGER_EMAIL = "laura.fernandes@example.org"
QATAR_ID = "28463401234"
DOB = "1988-03-17"
ADDRESS = "Building 14, Street 250, Zone 39"
SUBSCRIBER = "SUB-104233"
SECOND_SUBSCRIBER = "SUB-104871"
CARD = "4111 1111 1111 1111"
IMEI = "490154203237518"
SECOND_IMEI = "356938035643809"
IMSI = "427011234567890"
IP = "203.0.113.42"
PAYREFS = ("PAY-7Q2K9D4M1X", "PAY-5T8W3B6N2C", "PAY-9H4R7L1V8E")

SENSITIVE_VALUES = (
    CUSTOMER, AGENT, APPROVER, MANAGER, MOBILE, SECOND_LINE, CALLBACK, EMAIL, MANAGER_EMAIL, QATAR_ID, DOB, ADDRESS,
    SUBSCRIBER, SECOND_SUBSCRIBER, CARD, IMEI, SECOND_IMEI, IMSI, IP, *PAYREFS,
)

_INK = (0.12, 0.13, 0.16)
_MUTED = (0.42, 0.44, 0.50)
_RULE = (0.86, 0.87, 0.90)
_ACCENT = (0.93, 0.11, 0.14)


def sample_path() -> Path:
    return get_config().data_dir / "sample" / SAMPLE_DOC_FILENAME


def write_sample_pdf(path: Path | None = None) -> Path:
    from reportlab.lib import colors
    from reportlab.lib.enums import TA_LEFT
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.styles import ParagraphStyle
    from reportlab.lib.units import mm
    from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle, PageBreak

    path = Path(path) if path else sample_path()
    path.parent.mkdir(parents=True, exist_ok=True)

    ink, muted, rule = colors.Color(*_INK), colors.Color(*_MUTED), colors.Color(*_RULE)
    body = ParagraphStyle("body", fontName="Helvetica", fontSize=10, leading=15, textColor=ink, alignment=TA_LEFT)
    h1 = ParagraphStyle("h1", fontName="Helvetica-Bold", fontSize=17, leading=22, textColor=ink, spaceAfter=2)
    h2 = ParagraphStyle("h2", fontName="Helvetica-Bold", fontSize=11, leading=15, textColor=ink, spaceBefore=14,
                        spaceAfter=6)
    meta = ParagraphStyle("meta", fontName="Helvetica", fontSize=9, leading=13, textColor=muted)
    cell = ParagraphStyle("cell", fontName="Helvetica", fontSize=9, leading=12, textColor=ink)

    def letterhead(canvas, doc):
        width, height = A4
        canvas.saveState()
        canvas.setFillColorRGB(*_ACCENT)
        canvas.rect(20 * mm, height - 17 * mm, 10 * mm, 2.2 * mm, stroke=0, fill=1)
        canvas.setFillColorRGB(*_INK)
        canvas.setFont("Helvetica-Bold", 10)
        canvas.drawString(33 * mm, height - 17.2 * mm, "Customer Care")
        canvas.setFillColorRGB(*_MUTED)
        canvas.setFont("Helvetica", 8.5)
        canvas.drawString(60 * mm, height - 17.2 * mm, "Case file  ·  Internal")
        canvas.drawRightString(width - 20 * mm, height - 17.2 * mm, "CC-2026-004418")
        canvas.setStrokeColorRGB(*_RULE)
        canvas.setLineWidth(0.6)
        canvas.line(20 * mm, height - 21 * mm, width - 20 * mm, height - 21 * mm)
        canvas.line(20 * mm, 17 * mm, width - 20 * mm, 17 * mm)
        canvas.setFont("Helvetica", 7.5)
        canvas.drawString(20 * mm, 12.5 * mm, "Sample document. All names, numbers and addresses are fictitious.")
        canvas.drawRightString(width - 20 * mm, 12.5 * mm, f"Page {doc.page} of 2")
        canvas.restoreState()

    def grid(rows, widths, header=False):
        data = [[Paragraph(str(v), cell) for v in row] for row in rows]
        table = Table(data, colWidths=widths, hAlign="LEFT")
        style = [
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("LEFTPADDING", (0, 0), (-1, -1), 6), ("RIGHTPADDING", (0, 0), (-1, -1), 10),
            ("TOPPADDING", (0, 0), (-1, -1), 5), ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
            ("LINEBELOW", (0, 0), (-1, -1), 0.5, rule),
        ]
        if header:
            style += [("BACKGROUND", (0, 0), (-1, 0), colors.Color(0.955, 0.958, 0.966)),
                      ("LINEABOVE", (0, 0), (-1, 0), 0.5, rule)]
        else:
            style += [("TEXTCOLOR", (0, 0), (0, -1), muted), ("LINEABOVE", (0, 0), (-1, 0), 0.5, rule)]
        table.setStyle(TableStyle(style))
        return table

    def bold(text):
        return f'<font name="Helvetica-Bold">{text}</font>'

    story = [
        Paragraph("Customer complaint", h1),
        Paragraph("Case CC-2026-004418  ·  Received 14 October 2026  ·  Channel: call centre  ·  Priority: high", meta),
        Paragraph("Customer details", h2),
        grid([
            ["Customer name", CUSTOMER],
            ["Subscriber ID", SUBSCRIBER],
            ["Mobile", MOBILE],
            ["E-mail", EMAIL],
            ["Qatar ID", QATAR_ID],
            ["Date of birth", DOB],
            ["Billing address", f"{ADDRESS}, Doha"],
            ["Card on file", CARD],
            ["Handset IMEI", IMEI],
        ], [38 * mm, 132 * mm]),
        Paragraph("What the customer reported", h2),
        Paragraph(
            "Mrs. Al-Kuwari called on 14 October 2026 to dispute a double charge on her October invoice. "
            f"She asked to be called back on mobile {CALLBACK} after 5 pm and confirmed that statements should keep "
            f"going to {EMAIL}. The agent, {AGENT}, verified the account using Qatar ID {QATAR_ID} and the last "
            f"payment reference {PAYREFS[0]}.", body),
        Spacer(1, 8),
        Paragraph(
            f"The duplicate charge of QAR 349.00 was taken from the card on file ({CARD}). The customer also said "
            f"her handset (IMEI {IMEI}) has been losing data service since the last network upgrade. The session log "
            f"shows repeated re-attachments from IP address {IP}, IMSI {IMSI}, mostly in the evening.", body),
        Spacer(1, 8),
        Paragraph(
            f"A technician visit was offered for Thursday morning at the billing address the customer gave, {ADDRESS}. "
            "The customer prefers a phone diagnosis first and will confirm the visit by SMS.",
            body),
        Paragraph("Agent assessment", h2),
        Paragraph(
            f"The billing system shows two successful payments for the same invoice within four minutes, both for "
            f"subscriber {SUBSCRIBER}. The second payment is a duplicate caused by a retry in the payment page. "
            "A refund is recommended, with a goodwill credit of QAR 25.00 on the next invoice.", body),
        PageBreak(),
        Paragraph("Account summary", h1),
        Paragraph(f"Account holder: {CUSTOMER}  ·  Customer since March 2019  ·  Segment: consumer postpaid", meta),
        Paragraph("Lines on this account", h2),
        grid([
            [bold("Subscriber ID"), bold("Mobile"), bold("Plan"), bold("Handset IMEI"), bold("Status")],
            [SUBSCRIBER, MOBILE, "Shahry Plus", IMEI, "Active"],
            [SECOND_SUBSCRIBER, SECOND_LINE, "Shahry Family", SECOND_IMEI, "Active"],
        ], [30 * mm, 34 * mm, 36 * mm, 40 * mm, 30 * mm], header=True),
        Paragraph("Recent payments", h2),
        grid([
            [bold("Date"), bold("Description"), bold("Payment reference"), bold("Amount (QAR)"), bold("Status")],
            ["12 Oct 2026", "October invoice", PAYREFS[0], "349.00", "Settled"],
            ["12 Oct 2026", "October invoice (duplicate)", PAYREFS[1], "349.00", "Refund pending"],
            ["11 Sep 2026", "September invoice", PAYREFS[2], "349.00", "Settled"],
        ], [25 * mm, 50 * mm, 37 * mm, 28 * mm, 30 * mm], header=True),
        Paragraph("Resolution", h2),
        Paragraph(
            f"Refund of QAR 349.00 against {PAYREFS[1]} approved by {APPROVER} (Billing) on 15 October 2026. "
            f"Confirmation was sent by SMS to {MOBILE} and by e-mail. The data service fault was traced to an "
            "outdated APN profile and fixed remotely during the call.", body),
        Spacer(1, 8),
        Paragraph(
            f"Follow-up owner: {MANAGER}, account manager ({MANAGER_EMAIL}). Next review on 29 October 2026, "
            f"or earlier if the customer reports another duplicate charge. Escalations for this account go to {APPROVER} "
            "in Billing.", body),
    ]

    doc = SimpleDocTemplate(
        str(path), pagesize=A4, leftMargin=20 * mm, rightMargin=20 * mm, topMargin=29 * mm, bottomMargin=24 * mm,
        title="Customer complaint CC-2026-004418", author=AGENT, subject="Complaint and account summary",
        keywords="complaint, refund, CC-2026-004418", creator="Customer Care case system", invariant=1,
    )
    doc.build(story, onFirstPage=letterhead, onLaterPages=letterhead)
    return path


def ensure_sample_pdf() -> Path:
    path = sample_path()
    if not path.exists():
        write_sample_pdf(path)
    return path
