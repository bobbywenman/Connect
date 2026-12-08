# Graph view (KT-35): design

Status: draft for approval · Ticket: KT-35 (GitHub #39) · Depends on KT-20/21 (merged)

## Why

The user wants to **see how people are connected and hop from person to person to understand the relationships**. The people list answers "who is in this network"; the graph answers "how do these people relate to each other". It is a second view of a network, not a replacement for the list (PRD: list is primary, graph is a togglable secondary layer).

## Goals

- A List / Graph switch on every network screen.
- The graph opens showing **everyone** in the network.
- Tap a person to **center on them**: their relationships are highlighted and labeled, everyone else fades. Tap one of their connections to hop to that person.
- Open a person's profile with **double-tap** or **long-press** on their node, or with a **View profile** button.
- Smooth pinch-zoom and pan on a real iPhone with up to 100 people.

## Non-goals

- Editing in the graph (adding or changing relationships, dragging people to rearrange). Relationships are edited from the profile as today.
- A graph across all networks at once.
- Org chart and map views (separate tickets).
- Saving node positions to the database. No database or migration changes.

## Anti-goals (would be a failure even if it technically works)

- The layout keeps moving while the user is hopping around, so people jump away from where the user expects them.
- A plain tap opens the profile (that breaks hopping; the user explicitly asked for tap = center).
- Opening a profile is only possible through hidden gestures (VoiceOver users and new users must have a visible button).
- Janky pan/zoom on device.

## Behavior

### Switching views

- The network screen (`src/app/(app)/network/[id]/index.tsx`, logic in `src/features/people/components/NetworkPeopleScreen.tsx`) gets a segmented **List | Graph** control under the header. Mockup: two segments, selected one filled with `colors.primary`.
- The chosen view is remembered per network. _(Builder's call: in-memory in the existing `src/store/uiPrefs.ts` store is acceptable for this ticket; persisting across app restarts is a nice-to-have.)_
- Search and filters belong to the list; the graph shows the whole network regardless of list filters.
- The "Show archived" setting does not apply; the graph never shows archived people.

### Everyone view (the default)

- Every non-archived person in the network is a node: avatar (photo when available, else initials, same `Avatar` component as the list) with their display name under it. "You" (the self person, D-2) is always included and visually distinct (larger, `colors.primary`, labeled "You").
- Each pair of related people gets **one line**. A pair can have more than one relationship row (for example Sister and Coworker; `isDuplicate` only blocks the same type), so the edge builder merges rows by pair and the label pill shows them joined: "Sister · Coworker". Lines are unlabeled in the everyone view to keep it readable.
- People with no relationships in this network still appear, placed around the edge, so nobody is missing.
- The layout is computed once with d3-force, then **holds still**. It does not re-run when the user taps, hops or zooms. It re-runs only when the data changes (person or relationship added/removed).
- When the graph first appears it is fit to the screen.
- Pinch to zoom, drag to pan.

### Centered on a person (after a tap)

- Tapping a node centers on that person: the camera pans (animated) so they are in the middle, their node gets bigger with a ring, their direct relationships become bold lines with a **label pill**, and every other person and line fades (about 30% opacity).
- Each label says **what the connected person is to the centered person** (user's decision), the same direction as the profile page's `connectionLabel()` in `src/features/people/detail.ts`. With Sarah centered: the line to Mom says "Mother" (Sarah's mother is Mom), the line to Leo says "Son", the line to you says "Brother". With You centered, the line to Sarah says "Sister". Compute it with `describeFrom(relationship, connectedPersonId)`; custom labels use the connected person's side. (The first mockup showed the opposite direction; the text here wins.)
- A card at the bottom shows the centered person's name and a **View profile** button.
- Tapping a connected (highlighted) person hops: they become the centered person. Tapping a faded person also centers on them.
- Tapping empty space returns to the everyone view.

### Opening a profile

- Double-tap or long-press on any node opens that person's profile (`/person/[id]` with the network ID, same as tapping a row in the list).
- The **View profile** button does the same for the centered person.
- A long-press is the stand-in for a "hard press", which current iPhones no longer support.

### Large networks (more than 100 people)

- To stay smooth, the graph does not try to draw everyone. It starts centered on "You" and shows only people within **2 hops** of the centered person; hopping moves that window. A small note says "Showing people near <name>". _(The builder may tune the hop count if 2 hops still exceeds ~100 nodes.)_
- **Positions stay stable:** the layout is computed once for the whole network (in chunks so the UI never freezes), and the window only shows or hides nodes; the camera fits the visible window. Nobody moves when you hop. _(Claude's call, follows the "layout holds still" anti-goal.)_
- **Getting to someone outside the window:** a **Find person** button in this mode opens a searchable person picker (reuse the search UI from the relationship flow's pick-person step) and centers on the chosen person. Tapping empty space re-centers on You (there is no everyone view in this mode). _(Claude's call.)_
- The everyone view and this fallback share the same gestures.

### Empty and loading states

- Network with only "You": show the same empty state as the list ("Add people to see how they are connected") with the Add person action.
- Loading and error states match the list's.

## Accessibility

- Every node is an accessible button labeled with the name and their relationship to the centered person when there is one (for example, with Sarah centered, Mom's node reads "Mom Wenman, Sarah's mother"; with You centered, "Sarah Wenman, your sister"); its hint says tapping centers on them. A screen-reader action "Open profile" opens the profile.
- The View profile button and the List/Graph switch have labels and 44x44pt targets.
- Highlighting never relies on color alone: the centered person also gets a size change and ring, and connections get thicker lines and text labels.
- A screen-reader user can always fall back to the List view.

## Constraints

- Stack decided in `docs/decisions.md`: **d3-force** for the layout, **react-native-svg** for drawing. Gestures and animation use `react-native-gesture-handler` and `react-native-reanimated`. All four must be added to `package.json` with `npx expo install` (gesture handler and reanimated are in `node_modules` only as transitive dependencies today). Native packages require re-running `npx expo prebuild` and rebuilding in Xcode.
- Data comes from the existing `useNetworkPeople(networkId)` hook (people, relationships limited to this network, `selfId`). No new API or query.
- Design-system tokens only (`src/constants`); no hard-coded colors or font sizes.
- Pure logic lives in plain, unit-tested functions: building nodes/edges from people + relationships, the layout run (deterministic, given a seed), the 2-hop neighborhood, label text from the centered person's side, fit-to-screen math.
- `Alert.alert` does not work on web; not needed here.
- Lint, typecheck, tests pass. Pan/zoom smoothness, double-tap, long-press and VoiceOver need a device check (list them under "Needs device check").

## Docs and issue updates

- GitHub issue #39 says "Tap opens person detail". Update it to: tap centers on the person; double-tap, long-press or View profile opens the profile.
- Record the graph interaction decisions in `docs/decisions.md` as a new D-number.

## Decided by the user

- Purpose: see connections and hop between people.
- Tap centers and highlights; it does not open the profile.
- Double-tap or long-press opens the profile.
- The graph opens showing everyone.
- The two-screen mockup (everyone / centered on Sarah) looked right.
- Labels read as "Sarah's mother is Mom": what each connected person is to the centered person.

## Calls made by Claude (not explicitly agreed, flag if wrong)

- View profile button on the centered-person card.
- Tapping empty space returns to everyone.
- "You" always included and visually distinct; people with no relationships still shown.
- Layout runs once and then holds still.
- Graph ignores list search/filters and never shows archived people.
- Over 100 people: start centered on You, show 2 hops.
- View choice remembered per network.
- More than one relationship between the same two people: one line, labels joined ("Sister · Coworker").
- Large networks: layout once for everyone so positions never change; Find person button; empty-space tap re-centers on You.

## Left to the builder

- Exact force parameters, node sizes, zoom limits and animation timings.
- Whether the layout runs on the JS thread up front or in chunks (it must not freeze the UI for 100 nodes).
- How the List/Graph switch is built (existing `Chip` components or a small new segmented control in `src/components`).
- File layout inside `src/features/graph/` (or `src/features/people/graph/`).
