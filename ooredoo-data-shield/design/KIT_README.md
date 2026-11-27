# Ooredoo Data Shield — Codex handoff kit

This kit contains the complete proposed presales demo brief, coding-agent instructions, original design references and seven extracted visual assets. It is not a built application.

## Use with Codex or Claude Code
1. Unzip the folder into an empty project directory (or copy the files into your existing repo without overwriting existing instructions; merge them if needed).
2. Open the project directory in Codex/Claude Code so it can read the references and assets. Keep the relative paths intact.
3. Prompt it with:

> Read AGENTS.md, PROJECT_BRIEF.md, design/ASSETS.md and both design reference images in full. Build Ooredoo Data Shield as a working end-to-end demo, not a static mockup. Preserve the supplied visual direction and use the included artwork crops. First implement and test P0, including the real seeded SQLite and novel XLSX/CSV workflows, then implement optional integrations as appropriate. Render screenshots and compare them with the references. Document setup, tests, limitations and what is actually connected. Use synthetic data only.

`AGENTS.md` gives the coding agent durable implementation constraints. For Claude Code, explicitly direct it to read the file or copy the relevant instructions into `CLAUDE.md` if your repo uses that convention.

## Files
- `PROJECT_BRIEF.md` — full requirements and engineering/UX specification.
- `AGENTS.md` — implementation rules and acceptance summary.
- `design/01-home-reference.png` and `design/02-product-storyboard.png` — original concept images.
- `design/ASSETS.md` — artwork map and limitations.
- `public/assets/ooredoo/` — seven concept artwork crops.

The brief reflects the limited customer context shared in conversation and proposed demo enhancements, not confirmed production requirements. No app code, real integrations or customer data are included.
