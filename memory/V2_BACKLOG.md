# WSD V2 Backlog — items deferred from earlier sessions

> These items are intentionally postponed. Each has a reason and a "when to revisit" trigger.
> Keep this list short — promote items to PRD.md → P0/P1 when ready to build.

---

## AI Content Reflow on template change
- **What**: When an editor changes a section's page template (e.g. Hockey switches from Template-A to Template-B), Claude Haiku rewrites article snippets and picks a new hero to fit the new layout's tone and zone widths.
- **Why deferred**: Adds ~$0.005/page-reflow cost + complexity. Slot-fitting by article count (no AI) covers the 80% case. Revisit if editors complain that auto-reflow looks "stale".
- **Trigger to revisit**: After we ship the Templates Library + Pages Manager (next session). Then either editors love the static reflow or they ask for "smarter".

---

## Multi-user editor accounts + roles
- **What**: Per-user logins (Editor / Senior Editor / Admin) instead of one shared account.
- **Why deferred**: User chose single shared account (`EditorWSDAllaccess`) for v1.
- **Trigger to revisit**: 3+ editors using WSD daily, OR first time someone says "who toggled that off?"

---

## Emergent-managed Google Auth for editors
- **What**: "Sign in with Google" instead of password. Whitelist Gmail addresses.
- **Why deferred**: Shared-account auth is faster for v1.
- **Trigger to revisit**: When opening WSD to external contributors / freelance writers.

---

## Per-page ad density tuning
- **What**: Pages can declare ad density (light / standard / premium) which the template respects.
- **Why deferred**: AdSense / Microsoft Ads accounts not yet approved — no real ads to tune density of.
- **Trigger to revisit**: After first ad network approval.

---

## Articles archive + search
- **What**: Articles older than 30 days flip to `archived: true`, get pulled from live `/api/news`, but searchable via `/archive`.
- **Why deferred**: Live grid only shows 60 per category, so old articles already drop off the page naturally. Archive is "nice to have" until readers actively ask for it.
- **Trigger to revisit**: First reader email or analytics signal asking "where's the history?"

---

## Visitor-level click dedupe + analytics
- **What**: Cookie/fingerprint each visitor so click counts reflect unique reads, not browser refreshes.
- **Why deferred**: Current click rail works fine for relative ranking. Privacy-banner-friendly approach needed.
- **Trigger to revisit**: When AdPartners ask "how many people read my article?"

---

## Editor Audit Log (`/api/editor/audit`)
- **What**: Every editor action (toggle source, edit feed, delete, publish a page, etc.) writes a row into `db.editor_audit` with `{timestamp, ip, username, action, resource_type, resource_id, before, after}`. Surfaced in the Command Center as a feed of recent activity and a "filter by resource" search.
- **Why deferred**: User added to V2 — single shared account means audit is less urgent than feature work. Promote to P1 the day a second editor logs in or when an editor wants undo.
- **Trigger to revisit**: Onboarding a second editor account, OR first time someone asks "what changed yesterday?"
