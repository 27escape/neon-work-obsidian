# People — design

Date: 15 Dec 2026 · Size: a project (a new section of Neon Work) · Status: draft for Kevin's approval (builder check done)

## Why

Kevin works at the level of a CTO with colleagues, customers and suppliers. Two things slip: noticing that he hasn't
spoken to someone for a while, and, when he does speak to them, having in front of him what matters with that person.
Keep in Touch (viggomeesters/obsidian-keep-in-touch) shows the idea; Neon Work should do it Neon Work's way: read
the notes as Kevin already writes them, write nothing unasked, no pop-ups, 100% local.

## Goals

- See at a glance who is **overdue** or **due soon** for contact, and **dates coming up** (birthdays, work
  anniversaries, one-off dates), on a Dashboard card.
- A **People tab** showing, for one person, what matters before or during a conversation.
- Work out **last contact** from notes as they are written, with a one-click **Spoke today** for people who don't keep
  dated notes.
- Everything configurable in settings: which notes are people, which properties show, which are dates, intervals.

## Non-goals

- No contact log notes per conversation (Keep in Touch's model): no new files for contacts.
- No gifts, cards or congratulation tracking.
- No pop-ups or system notifications.
- No editing of person notes beyond the `last_contact` property, and that only from Spoke today.

## Anti-goals (a failure even if it works)

- Counting any mention as contact: being named in a meeting note isn't being spoken to (see Last contact).
- Slowing Obsidian: no walking the whole vault on every change.
- Needing the At People plugin: it works well with it, but must work without it.

## Constraints (Neon Work's rules, CLAUDE.md)

Read-only by default (every write goes through the guarded `app`); properties written only with `processFrontMatter`;
100% local; no `innerHTML` with data; UI names the plugin with `appName()`; one job per file, under 400 lines; new
files in `tools/files.json`; settings keys kept once released; every bug fixed gets a test; examples and tests use the
sample vault's fictional names (Contoso, Globex; Sam Taylor, Priya Shah, Alex Morgan, Jordan Lee).

## Approaches

1. **A new People section (module) — chosen by Kevin.** Own switch, settings section, People tab and Dashboard card;
   gets tasks, projects and time off from the other sections through the Deck API services. Most new code; cleanest fit;
   can be switched off; runs on phones and tablets.
2. Inside the Dashboard module: less plumbing, but the biggest module grows, can't be switched off alone, settings
   buried.
3. Inside Projects (owners are there): people are wider than projects; vanishes when Projects is off.

## What Kevin decided

- **Who is a person:** notes with a tag, `person` by default (a setting). The settings section notes that the At People
  plugin's `@Name` notes and `[[@Name]]` links work well with it, but aren't required.
- **Properties shown:** a settings list of property names (Kevin's examples: birthday, location, reports_to).
- **Dates:** chosen date properties hold full dates, `YYYY-MM-DD`. Other than last contact, each is either a one-off
  date (shown when it is coming up) or a yearly date (its month and day repeat; also shows how long since the date,
  e.g. "Jordan Lee — 10 years, 3 Mar" for a start date). **Two weeks' notice** for both.
- **Contact interval:** a default setting, written `1w`, `2w`, `4w` (also days `10d`, months `3m`).
- **Last contact:** the latest of
  1. dated headings in the person's own note (`## 2026-11-19 Thu quick call`, `## 121 2026-11-10 Tue`);
  2. dated notes in chosen **contact folders** that link the person, each folder with its own rule (Kevin chose this
     over "every link counts everywhere", so a passing mention doesn't reset anyone's clock):
     - **every link counts** (Kevin's Time Log: each entry row is time spent with that person);
     - **attendees only** (Kevin's Meetings): the person counts when linked in the note's `attendees` property (name
       a setting) or in a dated heading's own line (`## 2026-12-14 Mon with [[@Sam Taylor]]`); other links in the
       note don't count;
  3. a `last_contact` property, written by **Spoke today**.
- **No pop-ups.** The Dashboard card shows a few things; the People tab shows more.

## Calls I made (Kevin may change any)

- **Per-person interval:** an optional `contact_every` property (`2w`; `never` = don't follow) overrides the default.
  With no default and no property, the person isn't followed (shown, but never due).
- **Due soon:** within 3 days of due. **Overdue:** past due, or followed with no contact found.
- **Yearly or one-off** is set per date property in settings (e.g. `birthday: yearly`, `started: yearly`,
  `leaving: once`); a value that isn't a full `YYYY-MM-DD` is ignored and flagged in the People tab ("not a date").
- **Years since** shows on every yearly date ("10 years"), not only round numbers; birthdays the same ("turns 41" is
  not shown: only "N years" since the date in the property).
- **The date of a contact in a contact folder:** a link in the body counts at the date of the nearest dated heading
  above it (or of the heading it is in); else a date in the note's file name (Time Log's `2026-11-16.md`); else it
  doesn't count (`created` is not a contact date). A link in the `attendees` property counts at the file name's date,
  else the note's `date` property, else it doesn't count. Only links to the person (`[[@Sam Taylor]]`, with or
  without alias) count, not plain text.
- **"N tasks late"** after a project counts only the person's own late tasks in it (what you'd raise with them).
- **Time off** comes from every Holidays note, as Planning already gathers people's time off from all of them.
- **Existing users:** the People section is switched on after the update, and its card joins the Dashboard the way the
  Calendar card did (`DASH_LATER_ROWS`); with no person notes it says how to tag one. Anyone can hide it.
- **Sample vault:** the existing people notes (Sam Taylor, Priya Shah, Alex Morgan, Jordan Lee) are extended; a
  `title` with a leading `@` loses it too.
- **Future dates don't count** as contact (a heading for next week's meeting).
- **"Me" is left out:** the person matching Planning's "me" setting is never listed as due.
- **Name:** the file name without a leading `@` (changed 15 Dec: Kevin found a `title` holding a heading). Notes the Dashboard leaves out (templates, archive, excluded folders) are not people.
- **Default contact folders:** empty (other users choose); Kevin sets Time Log and Meetings.

## What it looks like

**Dashboard card "People"** (a Deck API widget, like Research's card):

```
People                                   [People tab]
Overdue    Sam Taylor          26 days   [Spoke today]
           Alex Morgan         never
Due soon   Priya Shah          in 2 days
Coming up  Jordan Lee  10 years  3 Mar
           Priya Shah  birthday  28 Dec
```

At most about eight rows (overdue first, longest first; then due soon; then dates by nearness). Click a name: the
People tab at that person. Empty: "No one is due".

**People tab:** a list (search box; grouped by customer, else "Others"; each row with its status dot) and the person:

```
@Sam Taylor · Contoso · Leeds                       [Open note] [Spoke today]
reports to Priya Shah · jobtitle CTO
Last spoke 19 Nov (quick call, in their note) · every 2w · due 3 Dec · overdue
Coming up   started 10 years on 3 Mar
Open tasks  - [ ] send the SYMCA document  (in 2026 Weekly Meeting)
Projects    Owns: Data Platform (2 tasks late)
Time off    22 Dec – 2 Jan
Last time   ## 2026-11-19 Thu quick call
            - need to consider AI internal software development …  (first lines)
```

On a phone: one column, the list first, the person below (or the list then a person page). Sections with nothing to
show are left out.

- **Open tasks:** open task lines (as the Tasks section recognises them) that link the person, plus open task lines
  in the person's own note.
- **Projects:** projects with a task owned by the person (Planning's owners: `[owner:: [[@Sam Taylor]]]`), with how
  many of their tasks are late. From the Projects section; hidden when it is off.
- **Time off:** the person's coming time off from the Holidays notes (Planning's rules). From the Projects section;
  hidden when it is off.
- **Last time:** the latest dated heading in their own note and its first lines; if the latest contact came from
  elsewhere, the note and line it came from.

## Settings (section "People")

- Person tag (`person`); folders to look in (empty = whole vault).
- Properties to show (list); date properties, each yearly or once.
- Contact every (default, empty = only people with their own); property names for `contact_every` and `last_contact`.
- Count dated headings in the person's note (on); contact folders, each with *every link counts* or *attendees
  only*; the attendees property name (`attendees`).
- Notice for dates (14 days).
- A note: "Works well with the At People plugin (`@Name` notes and `[[@Name]]` links); not required."

## Writing

Only **Spoke today**: sets `last_contact` to today with `processFrontMatter`. Refused with the usual notice while
read-only is on. Nothing else writes.

## Done when

- The card and tab show the right status for people in the sample vault (new sample notes for Sam Taylor, Priya
  Shah, Alex Morgan, Jordan Lee with each source of contact, intervals and dates).
- Unit tests cover: interval parsing; last contact from each source and the latest wins; future dates and plain-text
  mentions don't count; nearest dated heading above a link; yearly dates across the new year and 29 Feb; years since;
  two weeks' notice; due soon / overdue / not followed; "me" left out.
- Works on a phone and a tablet; `node tools/check.mjs dist` clean; README section and release notes written.

## Left to the builder

- File split inside `src/people/`, view type and command ids (new, so free to choose; then kept).
- How the module gets tasks, owners and time off: new Deck API services from Tasks / Projects are preferred to reading
  their internals (architecture.md, "Calls between modules").
- Caching: rebuild a person's data when their note, a contact-folder note or a Holidays note changes; use the note
  index rather than walking the vault.
- Icons, colours (status dots should not depend on the theme for meaning: use the Calendar's fixed colours), layout.
