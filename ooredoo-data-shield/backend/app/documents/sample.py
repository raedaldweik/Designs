"""Sample documents.

* The default sample: a two-page customer complaint and account summary with a text layer.
* ``scanned``: a one-page service request that exists only as a picture of the page (no text layer).
* ``picture``: a one-page letter with a text layer and a photographed ID card embedded in it.

The last two exist to exercise OCR. They are clean synthetic images (computer-drawn text, a slight
blur and JPEG compression), which is the easy case for OCR; real scans are harder.

Every person, number and address is made up (example.* e-mail domains, 555x phone numbers, a
documentation-range IP address, the public test card number). The default sample is deterministic
so tests can rely on its bytes.
"""
from __future__ import annotations

import io
from functools import lru_cache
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


# ───────────────────────── samples for OCR ─────────────────────────

SCAN_DOC_FILENAME = "scanned-service-request-SR-2026-001907.pdf"
PICTURE_DOC_FILENAME = "identity-check-IC-2026-000612.pdf"

# The scanned page: every value below exists only as pixels.
SCAN_CUSTOMER = "Noora Al-Mohannadi"
SCAN_QATAR_ID = "29163407781"
SCAN_MOBILE = "+974 5550 4417"
SCAN_EMAIL = "noora.almohannadi@example.net"
SCAN_SUBSCRIBER = "SUB-208815"
SCAN_VALUES = (SCAN_CUSTOMER, SCAN_QATAR_ID, SCAN_MOBILE, SCAN_EMAIL, SCAN_SUBSCRIBER)

# The letter with a picture: two values in the text layer, three inside the photographed card.
PICTURE_SUBSCRIBER = "SUB-311902"
PICTURE_EMAIL = "yousef.alemadi@example.org"
CARD_HOLDER = "Yousef Al-Emadi"
CARD_QATAR_ID = "28763402256"
CARD_MOBILE = "+974 5550 6630"
PICTURE_TEXT_VALUES = (PICTURE_SUBSCRIBER, PICTURE_EMAIL)
CARD_VALUES = (CARD_HOLDER, CARD_QATAR_ID, CARD_MOBILE)

_A4 = (595.2756, 841.8898)                 # points
_SCAN_PX = (1240, 1754)                    # A4 at 150 DPI, a common flatbed setting
_CARD_PX = (900, 560)
_CARD_AT = (62.0, 440.0, 250.0)            # left, bottom, width on the page (points); height follows the image

Mark = tuple[str, tuple[float, float, float, float]]      # a value and where its ink is, as page fractions


def _pil_font(size: int):
    """Bitstream Vera, which ships with reportlab: an ordinary office-document face.

    (Pillow's built-in font spaces digits unevenly; OCR reads those gaps as spaces inside a number.)
    """
    from PIL import ImageFont
    try:
        import reportlab
        return ImageFont.truetype(str(Path(reportlab.__file__).parent / "fonts" / "Vera.ttf"), size)
    except (ImportError, OSError):  # pragma: no cover - reportlab without its fonts
        return ImageFont.load_default(size=size)


class _Sheet:
    """Draws lines of text on an image and remembers where the listed values ended up (pixels)."""

    def __init__(self, size: tuple[int, int], paper: tuple[int, int, int]):
        from PIL import Image, ImageDraw
        self.image = Image.new("RGB", size, paper)
        self.draw = ImageDraw.Draw(self.image)
        self.marks: list[tuple[str, tuple[int, int, int, int]]] = []

    def text(self, x: int, y: int, text: str, size: int, fill=(34, 36, 42), values: tuple[str, ...] = ()) -> None:
        font = _pil_font(size)
        self.draw.text((x, y), text, font=font, fill=fill)
        for value in values:
            at = text.find(value)
            if at >= 0:
                left = x + self.draw.textlength(text[:at], font=font)
                box = self.draw.textbbox((left, y), value, font=font)
                self.marks.append((value, (int(box[0]), int(box[1]), int(box[2]) + 1, int(box[3]) + 1)))

    def jpeg(self, blur: float, quality: int) -> bytes:
        from PIL import ImageFilter
        buffer = io.BytesIO()
        self.image.filter(ImageFilter.GaussianBlur(blur)).save(buffer, "JPEG", quality=quality)
        return buffer.getvalue()


@lru_cache(maxsize=1)
def _scan() -> tuple[bytes, tuple[Mark, ...]]:
    """The scanned service request as a JPEG, and where its sensitive values are."""
    width, height = _SCAN_PX
    sheet = _Sheet(_SCAN_PX, (250, 249, 245))
    ink, muted = (34, 36, 42), (110, 113, 122)
    sheet.draw.rectangle((118, 120, 178, 132), fill=(237, 28, 36))
    sheet.text(196, 108, "Customer Care", 30)
    sheet.text(880, 112, "SR-2026-001907", 26, fill=muted)
    sheet.draw.line((118, 162, width - 118, 162), fill=(205, 207, 212), width=2)
    sheet.text(118, 208, "Service request", 46)
    sheet.text(118, 278, "Received 02 November 2026 at the Al Sadd shop. Scanned from the paper form.", 22, fill=muted)

    y = 372
    for label, value in (("Customer name", SCAN_CUSTOMER), ("Qatar ID", SCAN_QATAR_ID), ("Mobile", SCAN_MOBILE),
                         ("E-mail", SCAN_EMAIL), ("Subscriber ID", SCAN_SUBSCRIBER)):
        sheet.text(118, y, label, 26, fill=muted)
        sheet.text(400, y, value, 28, fill=ink, values=(value,))
        sheet.draw.line((118, y + 46, width - 118, y + 46), fill=(222, 223, 227), width=1)
        y += 62

    y += 40
    sheet.text(118, y, "Request", 32)
    y += 62
    for line in (
        "Please move my home broadband line to the new flat before the",
        "end of the month and send the confirmation to",
        f"{SCAN_EMAIL}. The technician can call me on",
        f"{SCAN_MOBILE} after 4 pm. For the identity check at the door",
        f"my Qatar ID is {SCAN_QATAR_ID}. The line is registered under",
        f"{SCAN_SUBSCRIBER}.",
    ):
        sheet.text(118, y, line, 25, values=SCAN_VALUES)
        y += 46

    y += 50
    sheet.text(118, y, "Taken at the counter by shop staff. The customer kept a copy of this form.", 22, fill=muted)
    sheet.draw.line((118, height - 150, width - 118, height - 150), fill=(205, 207, 212), width=2)
    sheet.text(118, height - 132, "Sample document. All names, numbers and addresses are fictitious.", 20, fill=muted)
    marks = tuple((value, (box[0] / width, box[1] / height, box[2] / width, box[3] / height))
                  for value, box in sheet.marks)
    return sheet.jpeg(blur=0.6, quality=72), marks


@lru_cache(maxsize=1)
def _card() -> tuple[bytes, tuple[tuple[str, tuple[int, int, int, int]], ...]]:
    """A made-up ID card as a photographed picture (JPEG), and where its values are (pixels of the card)."""
    width, height = _CARD_PX
    sheet = _Sheet(_CARD_PX, (232, 238, 241))
    muted = (84, 96, 108)
    sheet.draw.rectangle((0, 0, width, 104), fill=(22, 62, 92))
    sheet.text(44, 30, "CUSTOMER IDENTITY CARD", 38, fill=(240, 244, 247))
    sheet.text(712, 40, "SPECIMEN", 26, fill=(160, 190, 208))
    # a placeholder where a card has the holder's photo: a plain silhouette, not a face
    sheet.draw.rectangle((48, 150, 268, 430), fill=(196, 205, 211))
    sheet.draw.ellipse((112, 190, 204, 282), fill=(150, 162, 170))
    sheet.draw.rounded_rectangle((84, 300, 232, 430), radius=44, fill=(150, 162, 170))
    y = 146
    for label, value in (("Name", CARD_HOLDER), ("ID number", CARD_QATAR_ID), ("Mobile", CARD_MOBILE)):
        sheet.text(320, y, label, 26, fill=muted)
        sheet.text(320, y + 34, value, 42, values=(value,))
        y += 104
    sheet.text(44, height - 56, "Synthetic specimen for a software demonstration. Not a real document.", 20,
               fill=muted)
    return sheet.jpeg(blur=0.7, quality=74), tuple(sheet.marks)


def scanned_marks() -> tuple[Mark, ...]:
    """Each sensitive value of the scanned sample with the box of its ink (page fractions)."""
    return _scan()[1]


def picture_marks() -> tuple[Mark, ...]:
    """Each value inside the embedded picture of the picture sample with the box of its ink (page fractions)."""
    left, bottom, shown = _CARD_AT
    scale = shown / _CARD_PX[0]                          # points per card pixel
    top = _A4[1] - (bottom + _CARD_PX[1] * scale)
    return tuple((value, ((left + box[0] * scale) / _A4[0], (top + box[1] * scale) / _A4[1],
                          (left + box[2] * scale) / _A4[0], (top + box[3] * scale) / _A4[1]))
                 for value, box in _card()[1])


def write_scanned_pdf(path: Path) -> Path:
    """One A4 page that is a single picture of a filled-in form: no text layer."""
    from reportlab.lib.utils import ImageReader
    from reportlab.pdfgen import canvas

    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    c = canvas.Canvas(str(path), pagesize=_A4, invariant=1)
    c.setTitle("Scanned service request SR-2026-001907")
    c.drawImage(ImageReader(io.BytesIO(_scan()[0])), 0, 0, width=_A4[0], height=_A4[1])
    c.showPage()
    c.save()
    return path


def write_picture_pdf(path: Path) -> Path:
    """One A4 page of ordinary text with a photographed ID card placed in it."""
    from reportlab.lib.utils import ImageReader
    from reportlab.pdfgen import canvas

    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    width, height = _A4
    left, bottom, shown = _CARD_AT
    c = canvas.Canvas(str(path), pagesize=_A4, invariant=1)
    c.setTitle("Identity check IC-2026-000612")
    c.setFillColorRGB(*_ACCENT)
    c.rect(left, height - 62, 28, 6, stroke=0, fill=1)
    c.setFillColorRGB(*_INK)
    c.setFont("Helvetica-Bold", 10)
    c.drawString(left + 36, height - 62, "Customer Care")
    c.setFillColorRGB(*_MUTED)
    c.setFont("Helvetica", 8.5)
    c.drawRightString(width - left, height - 62, "IC-2026-000612")
    c.setStrokeColorRGB(*_RULE)
    c.setLineWidth(0.6)
    c.line(left, height - 72, width - left, height - 72)

    c.setFillColorRGB(*_INK)
    c.setFont("Helvetica-Bold", 17)
    c.drawString(left, height - 112, "Identity check")
    c.setFillColorRGB(*_MUTED)
    c.setFont("Helvetica", 9)
    c.drawString(left, height - 130, "Case IC-2026-000612  ·  Received 09 November 2026  ·  Channel: retail shop")
    c.setFillColorRGB(*_INK)
    c.setFont("Helvetica", 10.5)
    y = height - 168
    for line in (
        f"The customer asked to move mobile line {PICTURE_SUBSCRIBER} to a new SIM card. Before the swap",
        "the shop agent photographed the ID card shown below and compared it with the account.",
        f"The confirmation of the swap goes to {PICTURE_EMAIL}.",
    ):
        c.drawString(left, y, line)
        y -= 16
    c.drawImage(ImageReader(io.BytesIO(_card()[0])), left, bottom, width=shown,
                height=shown * _CARD_PX[1] / _CARD_PX[0])
    c.setFillColorRGB(*_MUTED)
    c.setFont("Helvetica", 8.5)
    c.drawString(left, bottom - 16, "Attachment 1: photo of the ID card, taken at the counter.")
    c.setFillColorRGB(*_INK)
    c.setFont("Helvetica", 10.5)
    y = bottom - 50
    for line in (
        "Outcome: the details on the card match the account. The SIM swap was completed and the old",
        "SIM card was deactivated at the counter.",
    ):
        c.drawString(left, y, line)
        y -= 16
    c.setStrokeColorRGB(*_RULE)
    c.line(left, 48, width - left, 48)
    c.setFillColorRGB(*_MUTED)
    c.setFont("Helvetica", 7.5)
    c.drawString(left, 36, "Sample document. All names, numbers and addresses are fictitious.")
    c.showPage()
    c.save()
    return path


_OCR_SAMPLES = {"scanned": (SCAN_DOC_FILENAME, write_scanned_pdf), "picture": (PICTURE_DOC_FILENAME, write_picture_pdf)}


def ensure_sample_file(kind: str) -> Path:
    """The ``scanned`` or ``picture`` sample, written on first use. KeyError for any other kind."""
    name, write = _OCR_SAMPLES[kind]
    path = get_config().data_dir / "sample" / name
    if not path.exists():
        write(path)
    return path
