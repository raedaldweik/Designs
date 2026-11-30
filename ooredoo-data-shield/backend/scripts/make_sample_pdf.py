"""Write the sample document (a two-page customer complaint and account summary).

    python3 -m scripts.make_sample_pdf [--out file.pdf]

Without --out the file goes to the data directory, where the API serves it at
/api/sample-document. Every detail in the document is made up.
"""
from __future__ import annotations

import argparse
from pathlib import Path

from app.documents.sample import sample_path, write_sample_pdf


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--out", type=Path, default=None, help="where to write the PDF")
    args = parser.parse_args()
    path = write_sample_pdf(args.out or sample_path())
    print(f"Wrote {path} ({path.stat().st_size:,} bytes)")


if __name__ == "__main__":
    main()
