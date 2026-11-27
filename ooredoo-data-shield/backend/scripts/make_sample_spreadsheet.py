"""Generate the synthetic "novel" spreadsheet used in the upload act of the demo.

    cd backend && python3 -m scripts.make_sample_spreadsheet [--out path.xlsx]
"""
from __future__ import annotations

import argparse
from pathlib import Path

from app.sample_sheet import write_sample


def main() -> None:
    parser = argparse.ArgumentParser(description="Write the synthetic sample spreadsheet")
    parser.add_argument("--out", type=Path, default=None, help="output path (default: data/sample/)")
    args = parser.parse_args()
    path = write_sample(args.out)
    print(f"Wrote {path}")


if __name__ == "__main__":
    main()
