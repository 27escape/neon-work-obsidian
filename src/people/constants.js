/* ---- People (1.16): settings and names --------------------------------------------------------------------------
 * The People section: who is due for contact, dates coming up, a Dashboard card and a People tab. Design:
 * docs/superpowers/specs/2026-12-15-people-design.md. */

const VIEW_PEOPLE = 'neon-people';

const NP_DEFAULTS = {
  personTag: 'person', // notes with this tag are people
  folders: '', // folders to look in, comma separated; empty: the whole vault
  showProps: 'jobtitle, reportsto, customer, location', // properties shown on a person
  dateProps: 'birthday: yearly, started: yearly', // date properties, each yearly or once
  every: '', // the default contact interval (1w, 2w, 4w, 10d, 3m); empty: only people with their own
  everyProp: 'contact_every', // a person's own interval (or never)
  lastProp: 'last_contact', // written by Spoke today
  ownHeadings: true, // dated headings in the person's own note count as contact
  contactFolders: [], // [{ path, rule: 'all' | 'attendees' }]
  attendeesProp: 'attendees',
  groupSize: 4, // a meeting with more attendees is "in a meeting", not speaking to them (contact: overrides)
  notice: 14, // days' notice for dates
};

/** Days before due that a person is "due soon". */
const NP_SOON = 3;
