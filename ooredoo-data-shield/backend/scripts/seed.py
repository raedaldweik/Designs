"""Seed / reseed the synthetic source database.

    cd backend && python3 -m scripts.seed            # full demo (52,500 rows)
    cd backend && python3 -m scripts.seed --fixture  # small fast-test fixture (525 rows)
"""
from __future__ import annotations

import argparse
import time

from app.config import get_config
from app.seeding import seed_source


def main() -> None:
    parser = argparse.ArgumentParser(description="Seed the synthetic Data Shield source database")
    parser.add_argument("--fixture", action="store_true", help="seed the small fast-test fixture")
    args = parser.parse_args()
    started = time.time()
    result = seed_source("fixture" if args.fixture else "full")
    print(f"Seeded {get_config().source_db}")
    for table, rows in result["per_table"].items():
        print(f"  {table:<22} {rows:>7,}")
    print(f"  {'TOTAL':<22} {result['rows']:>7,}  ({time.time() - started:.1f}s)")


if __name__ == "__main__":
    main()
