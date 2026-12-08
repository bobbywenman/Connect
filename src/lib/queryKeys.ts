/**
 * Query key convention: `[resource, ...qualifiers]`, most general first, so
 * `invalidateQueries({ queryKey: queryKeys.networks.all })` also refreshes every
 * more specific key under it.
 *
 *   ['profile']                        the signed-in user's profile
 *   ['networks']                       list of networks
 *   ['networks', id]                   one network
 *   ['persons', { networkId }]         people list, filtered
 *   ['person', id]                     one person
 *   ['person', 'self']                 the signed-in user's self person ("You")
 *   ['events']                         list of events
 *   ['events', id]                     one event with its attendees
 *   ['persons', 'duplicateCheck']      everyone, for duplicate detection (refreshed with any ['persons'] invalidation)
 *   ['duplicates', 'dismissals']       "not duplicates" decisions
 *   ['customRelationshipTypes']        the user's custom relationship labels
 *   ['reminderPermission']             the system notification permission (KT-37)
 *   ['persons', 'study']               people + relationships for study decks (refreshed with any ['persons'] invalidation)
 *   ['studyHistory']                   past study sessions with their ratings (KT-26)
 *   ['studyHistory', 'person', id]     one person's latest ratings (KT-26)
 *
 * Always build keys with this module so they stay consistent.
 */
export const queryKeys = {
  profile: ['profile'] as const,
  customRelationshipTypes: ['customRelationshipTypes'] as const,
  reminderPermission: ['reminderPermission'] as const,
  networks: {
    all: ['networks'] as const,
    detail: (id: string) => ['networks', id] as const,
  },
  persons: {
    /** Prefix of every people list. */
    all: ['persons'] as const,
    list: (filter: { networkId?: string; includeArchived?: boolean } = {}) =>
      ['persons', filter] as const,
    /** Every non-archived person, for pickers. */
    picker: ['persons', 'picker'] as const,
    /** People added this month; `monthStart` is the ISO start of the month, so a new month is a new key. */
    newThisMonth: (monthStart: string) => ['persons', 'newThisMonth', monthStart] as const,
  },
  events: {
    all: ['events'] as const,
    detail: (id: string) => ['events', id] as const,
  },
  /** Source ids already imported from 'contacts' or 'linkedin'; under 'persons' so it refreshes with them. */
  importedIds: (source: string) => ['persons', 'importedIds', source] as const,
  duplicates: {
    people: ['persons', 'duplicateCheck'] as const,
    dismissals: ['duplicates', 'dismissals'] as const,
  },
  person: {
    /** Prefix of every person key. */
    all: ['person'] as const,
    detail: (id: string) => ['person', id] as const,
    /** The detail screen's person + networks + connections; under `detail`, so it refreshes with it. */
    full: (id: string) => ['person', id, 'full'] as const,
    /** The signed-in user's self person ("You"). */
    self: ['person', 'self'] as const,
  },
  study: {
    /** Everyone not archived plus relationships, for deck building; under 'persons' so it refreshes with them. */
    data: ['persons', 'study'] as const,
    /** Past sessions, newest first, with their ratings. */
    history: ['studyHistory'] as const,
    /** One person's latest ratings; under `history` so both refresh together. */
    person: (id: string) => ['studyHistory', 'person', id] as const,
  },
  /** Global search results for a normalized query. */
  search: (query: string) => ['search', query] as const,
  /** Signed photo URLs: `['photoUrls', paths]`, plus an optional version suffix. */
  photoUrlsAll: ['photoUrls'] as const,
  photoUrls: (paths: string[]) => ['photoUrls', paths] as const,
};
