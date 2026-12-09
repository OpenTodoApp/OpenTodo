# Design

Facts come from the code as it is on `spec/settings-calm`: `web/src/app/settingsSections.ts` for the pages, `web/src/app/settingsPages.tsx` for the cards, and `scripts/ux-audit/settings-heights.mjs` for the heights. Each area lists options, then a recommendation. The person choosing picks one option per area.

## Data

Today the **Data** section is one page. It holds the export and import cards (`YourDataSection`) and the archived projects (`AutoArchiveSection`), so one page mixes moving data out with managing projects.

- **A. One page, segmented.** Keep one page and add a segmented control above it: Export and import · Archived projects. Pro: no new pages, matches the People pattern. Con: two jobs still share a route.
- **B. Two pages.** `data/export` and `data/archive`. Pro: each page is short and has one job. Con: two more sidebar rows; the interface guide asks for fewest pages.
- **C. Archive moves to Projects.** Archived projects live in the projects list, and Data holds export and import only. Pro: the archive sits where people look for projects. Con: the export page loses the archive's context, and the list gets a new filter.

**Recommendation: A.** It keeps one page, follows the People segmented pattern, and needs no route change.

## People (Users and invitations)

The **People** section has three pages: `users` (Users and Invitations, a segmented control added in `settings-calm`), `access-policies` (two-factor and project invite links) and `sso` (single sign-on, owner only). Members still has its own New invitation buttons, which `settings-calm` left in place.

- **A. One People page, four segments.** Users · Invitations · Policies · Single sign-on. Pro: one place for everything about accounts. Con: the owner's policy and SSO rows share a page with the everyday list, so the page gets longer for admins.
- **B. Users page plus Access (owner).** Keep Users and Invitations on one page for admins, and move Policies and SSO to an owner-only **Access** page. Pro: admins never see owner rows. Con: a fourth section for one owner's page.
- **C. Keep three pages.** Keep `users`, `access-policies` and `sso` as they are, and only remove the duplicate New invitation buttons. Pro: no route change. Con: the sections still read as three separate jobs.

**Recommendation: B.** Admins see one page with a single invite action, and the owner's access rules get their own page.

## Server

The owner sees nine Server pages: backups, download your data, attachments, outgoing email, branding, defaults (maps and task lists), automations, speech to text and the audit log. Measured at 390 px, `server/backups` is 1.54 screens and `server/audit` is about 1,461 px on a desktop.

- **A. Four groups by job.** Backups (backups, database storage, download your data), Services (outgoing email, attachments, speech to text, maps, task lists), Automations, and Audit log. Branding stays its own page. Pro: nine pages become five, each group has one purpose. Con: a Services page gets long; it needs the segmented control from `settings-calm`.
- **B. Services page only.** Keep the nine pages, but merge the one-toggle pages (attachments, speech, automations) into Defaults and services, as `settings-calm` already did for maps and task lists. Pro: smallest change. Con: the list still has seven rows.
- **C. Server as a single page with sections.** One long page with anchors. Pro: one scroll, search finds rows. Con: fails the 1.5-screen limit on the desktop.

**Recommendation: A.** It answers "where do I back up?" and "where do I set up email?" with one page each, and keeps the audit log separate because it is read-only.

## Interface budget

Each option keeps every page under 1.5 screens at 390 px and at most three vertical scroll regions per screen, as `docs/interface-guide.md` asks. None adds a primary sidebar destination.

## Next steps

1. Pick one option per area.
2. Open one OpenSpec change per area with that option, with the screenshots from `make preview` at 1280 and 390 px, light and dark.
