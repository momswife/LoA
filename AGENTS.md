# Aerathon / LoA Repository Instructions

These rules apply repository-wide. A closer `AGENTS.md` adds instructions for its subtree.

## Before Editing

1. Run `git status --short --branch` and preserve unrelated work.
2. Inspect the affected files, comparable siblings, and their callers or connected records.
3. Load guidance by task instead of reading every guide:
   - Published lore: use `LORE_MAP.md` to locate relevant sections and connected records, follow the nested vault `AGENTS.md`, and consult the relevant sections of `CONTENT_GUIDE.md` and `WIKI_STYLE_GUIDE.md`.
   - Templates: use `WIKI_STYLE_GUIDE.md` and comparable files in `content/templates/`.
   - Quartz or site code: follow `quartz/AGENTS.md`; for root configuration also inspect `README.md`, `quartz.ts`, `quartz.config.yaml`, and `quartz.layout.ts` as relevant.
4. Use repository search to establish names, paths, links, and dependencies before changing them.
5. For campaign-informed work, consult `CAMPAIGN_GUIDE.md` and explicitly search relevant Git-ignored notes under `private/campaign/` when available. Distinguish played events, character beliefs, GM-only facts, and plans. Use only material authorized for public adaptation.

## Source Boundaries

- Published Aerathon content lives in `content/Aerathon - Eternal Labyrinths/`.
- `content/templates/` contains unpublished authoring templates.
- `quartz/` is the vendored engine with project-specific extensions; root Quartz configuration and layout files are site code, not canon.
- Quartz v5 uses `quartz.config.yaml` through `quartz.ts`; `quartz.layout.ts` is the intentional project layout override. Do not recreate the retired `quartz.config.ts` entry point.
- Do not hand-edit generated or local-state paths: `public/`, `node_modules/`, `.quartz/`, `.quartz-cache/`, `.obsidian/`, or `tsconfig.tsbuildinfo`.
- Keep confidential campaign material and private source references outside published folders and tracked reports. Spoiler and unlisted controls govern reader-facing disclosure only.

## Change Safety

- Make safe editorial and implementation fixes directly when the evidence is clear.
- For review-only work, report findings in the chat. During authorized edits, preserve unresolved evidence and record consequential open canon decisions in `WIKI_REVIEW.md`.
- Treat dates, events, people, relationships, geography, politics, religions, magic, institutions, populations, and game mechanics as canon.
- When the user requests new lore or expansion, invent plausible details consistent with established records. Preserve established facts unless a retcon is authorized, flag consequential changes, and summarize new canon. During audits or factual cleanup, do not invent facts to hide conflicts. Never expose restricted campaign truth in a public record.
- Preserve UTF-8, diacritics, intentional symbols, Obsidian/Quartz syntax, and project voice.
- For moves or renames, find inbound references, update links and heading anchors, preserve useful aliases, and validate the complete migration.
- Add or move a published page only with an update to the nearest useful index or parent browse list.
- Do not stage, commit, push, or open a pull request unless requested. Never discard user work, force-push, or rewrite history to simplify a task.

## Validation

Run checks proportional to the change:

- For published lore changes, run `npm run wiki:format:check` and `npm run wiki:check` to check formatting, structure, frontmatter, links, and lineage schema. For broad content changes, also run `npm run content:check` or `npm run build`.
- For repository formatting, run `npm run format:check`.
- For site or code changes, run `npm test` and `npm run build`. Run `npm run check` for TypeScript or Quartz changes, including configuration changes. If site code changes Markdown interpretation, also run both wiki checks.

Always review the complete diff and run `git diff --check`. Check for accidental lore deletion, broken links, empty files, invalid frontmatter, encoding damage, and incomplete file moves.

## Creative Direction

Aim for original epic fantasy with intelligible magical rules, meaningful costs and limits, consequences that carry into civic life, mysteries supported by earlier evidence, and characters whose competing duties drive choices. Balance wonder and earned hope with danger. Ground new places in work, food, relationships, and institutions before adding extraordinary phenomena. Use clear, distinct Aerathon prose; do not reproduce a living author’s phrasing, characters, cosmology, or signature devices. Treat this as a design brief, not a requirement to imitate Brandon Sanderson’s prose.
