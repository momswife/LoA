# Private campaign workspace

Open `private/campaign/START HERE.md` for the local campaign notebook. It holds sessions, party characters, plot lines, and ideas that can inform future wiki writing.

The notebook is outside the site's `content/` input directory and is ignored by Git through the existing `private/` rule. It is not included in the normal website build or repository pushes. Keep a separate private backup: Git will not back these notes up. The notebook is ordinary local Markdown, not an encrypted store.

## Capture and connect

### Notebook structure and authority

Keep the reusable workflow in this guide and the blank [campaign templates](campaign-templates/README.md). Keep actual campaign records under `private/campaign/`; neither location belongs in website navigation or `content/`.

The local notebook uses these entry points:

- `START HERE.md`: dashboard and links to the current state, plots, characters, and sources.
- `Current State.md`: last confirmed position, what has happened, and the next unresolved action.
- `Sessions/`: accounts of played events; use an undated checkpoint when the session date is unknown.
- `Plots/`: maintained arc records and clearly labeled encounter proposals.
- `Characters/`: established facts, character knowledge, relationships, and pending reveals.
- `Decisions.md`: accepted decisions, superseded alternatives, and unresolved choices.
- `Sources/`: source register and preserved private handouts or prophecies.
- `Inbox.md` and `Wiki Candidates.md`: uncategorized notes and separately authorized public adaptations.

For campaign work, start with `Current State.md`, then the relevant plot and decision records. The GM's explicit decisions supersede older working drafts for play. Record any conflict with published lore privately; campaign changes do not silently rewrite the public wiki. An assistant suggestion remains **Proposed** until the GM adopts it. Distinguish **Played**, **Established (GM truth)**, **Proposed**, **Superseded**, and **Unresolved** rather than merging them into one chronology.

After a session, update the session account, current position, affected characters, plot state, and decisions together. Preserve the distinction between what players learned and unrevealed GM truth. Do not advance an encounter simply because it was drafted. Record unknown session dates and in-world dates as unknown.

For private map planning, reference the existing marker number and ID from the site's location source. Store secret entrances, locks, clue routes, and consequences only in the notebook. Do not add secret map fields, public quest hooks, backlinks, or private-file links to the website.

### Start a notebook on a fresh checkout

Create `private/campaign/` and the entry points above, then copy the relevant blank templates into its subfolders. These are authoring templates, not automatic imports: leave unknown fields unknown and add only supported campaign facts. If a notebook already exists, preserve it and update it in place. Cloud documents and source PDFs remain references unless the user explicitly requests changes to them.

Before finishing an update, check private links, review the changed records, and run `git check-ignore --no-index --verbose "private/campaign/Current State.md"`. Confirm no campaign records are tracked and no website files were modified. Git ignores the notebook, so its contents require a separate private backup.

1. Paste rough notes into `private/campaign/Inbox.md`, or copy a template into Sessions, Characters, or Plots.
2. Record what happened separately from rumors, player interpretations, and future plans. Use real session dates and in-world dates as separate fields; leave unknown dates unknown.
3. Link recurring characters, places, and plot threads. Include exact public wiki paths when useful; links can point from private notes to public pages, never back from the website into private notes.
4. Update the local dashboard and relevant indexes. Preserve session accounts; summarize current character and plot states in their own records.
5. Put possible public consequences or inspired articles in `Wiki Candidates.md`. A candidate may be a played event or an original idea, but its origin should remain clear.

You can open `private/campaign/` as a separate Obsidian vault, or edit its Markdown files in Codex or another editor. For public references from that separate vault, use the site's URL or record the repository-relative path as plain text; cross-vault wikilinks do not resolve automatically.

## Turn play into wiki material

When asked to adapt campaign developments, the assistant reads relevant local notes, checks the public canon, and drafts changes in the appropriate archive layer:

- **Annals & Antiquities:** completed events and retrospective accounts.
- **The Living Atlas:** lasting changes to people, places, institutions, or ordinary life.
- **Monthly Ledger:** current offers, rumors, restrictions, and developing situations, with lifecycle fields.

Campaign truth and public knowledge are different. A secret villain's identity can be true in the campaign while the public article only records unexplained disappearances. Preserve that distinction. A planned scene is not an event that has happened, and a character's belief is not automatically established truth.

Candidate states are **Idea**, **Ready**, **Applied**, or **Deferred**. Mark Ready when the proposed public wording or facts may be used in an authorized wiki update. The assistant may suggest candidates from other notes but must not expose private sections, real player details, or unrevealed plot material by default. Existing user authorization still applies; this workflow is not a requirement to repeatedly approve already-authorized work.

For each applied candidate, retain the source session or idea, affected public pages, a brief summary of the change, and unresolved follow-ups in the private notebook. Public articles must stand on their own without links to private files. Resolve contradictions with established canon explicitly; do not silently turn a session transcription error into a retcon.

This is an assistant-assisted workflow, not an automatic synchronization service. Adding a note does not itself modify or publish the wiki. Ask, for example: “Review the new session notes and suggest wiki updates,” or “Apply the Ready campaign candidates to the wiki.”

## Private magic item catalog

When the item workshop is available locally, start with `private/campaign/Items/README.md`
for the reusable template, rarity-based writing guidance, and catalog of item records.
Keep source text, proposed rules, adopted mechanics, and public-lore status distinct.
The local exporter creates player descriptions and separate D&D Beyond setup
checklists from explicit sections; it does not upload, publish, or modify a sheet.
GM secrets and design notes stay outside those export sections. These ignored files
need the same private backup as the rest of the campaign notebook.

The GM grants standing creative permission for item descriptions and lore: agents
may develop, rearrange, rewrite, and correct working material to fit Aerathon
without approval for each editorial choice. Consult relevant canon and private
notes, preserve original submissions, and record consequential inventions. This
does not authorize silent retcons of established events or lore, changes to adopted
mechanics, or publication of private material. Follow `private/campaign/Items/AGENTS.md`
when that file is available. Otherwise, use this guide and any local instructions in
`private/campaign/AGENTS.md`.

## Finding the notes

Normal repository searches may omit Git-ignored files. For campaign work, search explicitly:

```powershell
rg --files --hidden --no-ignore private/campaign
rg --no-ignore -n 'character or location name' private/campaign
```

If the private folder is absent on another checkout, report that it is unavailable; do not assume the campaign has no history. This guide contains no campaign secrets and can remain in the repository.
