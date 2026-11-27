# Ooredoo Data Shield — implementation instructions for Codex

Build a working, high-fidelity enterprise data privacy application using the specification in `PROJECT_BRIEF.md`. This is a concept demo for a prospective customer, not an official Ooredoo product or an approved production architecture.

## Read before writing code
- `PROJECT_BRIEF.md`: complete requirements, architecture, UX, security, data, acceptance criteria and demo script.
- `design/01-home-reference.png`: primary high-fidelity home screen reference.
- `design/02-product-storyboard.png`: visual reference for the landing, pipeline, explorer, discovery, review, transformation, deployment and downstream analytics pages.
- `public/assets/ooredoo/`: discrete artwork crops from the concepts. Read `design/ASSETS.md` for placement and limitations.

## Non-negotiable
1. Keep the original visual direction; do not replace it with a generic SaaS dashboard. Use the actual supplied artwork. Implement UI elements as real components, not screenshot backgrounds.
2. Build one unified pipeline for seeded SQLite data and newly uploaded XLSX/CSV files. Support real detection, classification, review, transformation, validation and publishing. No hardcoded completion states or fabricated results.
3. All data is synthetic. Show a persistent `DEMO · SYNTHETIC DATA · SIMULATED ON-PREM` notice. Never upload actual customer data to this demo.
4. No raw data or reversible key material in logs, browser storage, analytics or model prompts by default. The cloud-hosted demo does not enforce a physical on-premises boundary; clearly disclose this.
5. AI recommends; deterministic policy gates and tested code enforce. Use vetted AES-256-GCM with fresh unique nonces, keyed HMAC-SHA256 and redaction. Do not invent crypto or allow model output to execute code. Do not label transformed data anonymous or risk-free.
6. Require human approval before transforming and publishing. Rescan and validate output before writing it to a destination. Block failures and make residual risks visible.
7. Use actual backend execution events and query-derived statistics for all progress, findings and KPIs. Treat numbers in the images as illustrative. Correct the reference's mislabeled “Gemini Crisis Assistant” to “Gemini Privacy Assistant.”
8. First inspect the existing repository and respect its conventions. If blank, use the recommended Next.js + FastAPI + SQLite structure. Make the local end-to-end path work before optional cloud services.
9. Run automated tests and a full seeded-database and novel-file workflow, then compare browser screenshots against the supplied visual references. Iterate on visual fidelity and usability. Document any remaining differences, mock integrations or limitations.
10. Do not claim implementation of a production privacy, compliance or residency guarantee. Use simulated data and clearly mark integration status.

## Delivery
Deliver runnable source, installation and run instructions, `.env.example` without secrets, seed/reset command, synthetic spreadsheet generator, automated tests, and an honest summary of what works. Include the one-click demo scenario described in the brief. Preserve these references in the repository.
