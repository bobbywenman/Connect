# Graph View (KT-35) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a List | Graph switch to each network screen; the graph shows everyone, tap centers on a person with labeled connections, double-tap / long-press / View profile opens the profile.

**Architecture:** Pure, unit-tested modules in `src/features/graph/` build the graph from `useNetworkPeople` data, lay it out once with d3-force, compute the 2-hop window and hit-test taps. A `GraphCanvas` draws edges with react-native-svg and nodes as absolutely positioned `Avatar` views inside one Reanimated-transformed container; one gesture-handler composition handles pan, pinch, single tap, double tap and long press, resolving the touched person with `hitTest`. `NetworkGraphScreen` owns view state via a pure reducer.

**Tech Stack:** Expo SDK 58, React Native 0.88, TypeScript strict, d3-force, react-native-svg, react-native-gesture-handler, react-native-reanimated, TanStack Query (existing hooks), zustand, Jest + RNTL v14.

**Spec:** `docs/superpowers/specs/2026-11-07-graph-view-design.md`

## Global Constraints

- Packages added only with `npx expo install d3-force react-native-svg react-native-gesture-handler react-native-reanimated` and `npx expo install @types/d3-force -- --save-dev`.
- No database, migration or API changes; data comes from `useNetworkPeople(networkId)` (`src/features/people/hooks.ts`).
- Design tokens only from `src/constants` (`colors`, `spacing`, `fontSizes`, `fontWeights`, `radii`, `minTapTarget`); no hard-coded colors or font sizes.
- Every interactive element: `accessibilityLabel`, 44x44pt target; highlight never by color alone (size + ring + thicker line + text label).
- Archived people never appear in the graph; list search/filters do not apply.
- Labels: **what the connected person is to the centered person** ("Sarah's mother is Mom" → line to Mom reads "Mother"; You centered → line to Sarah reads "Sister").
- Several rows for one pair → one edge, labels joined with `" · "`.
- Large network: more than `LARGE_NETWORK_THRESHOLD = 100` people → start centered on You, show `WINDOW_HOPS = 2`, Find person button, empty-space tap re-centers on You.
- Layout runs once per data change and never moves on tap/hop/zoom.
- Imports with `@/`; `npm run lint`, `npm run typecheck`, `npm test`, `npm run format:check` all pass before each commit.

## Review Focus

- A relationship whose other person is not in this network (or is archived) → no edge, no crash. Test in Task 1.
- Network with only You, or You with no relationships → empty state / You alone in the middle, no NaN positions. Tests in Tasks 2 and 6.
- Custom relationship with no stored label on the needed side → falls back to "Custom", never "undefined". Test in Task 1.
- Data refetch while centered (relationship added elsewhere) → centered person stays centered; if that person disappeared, return to everyone. Test in Task 4.
- Double tap must not also fire the single-tap center action twice in a way that hops to a different person; tap on empty space inside zoomed/panned view hit-tests in graph coordinates. Test in Task 3 (`hitTest` with transform).

---

### Task 1: Graph model (nodes, edges, labels)

**Files:**

- Create: `src/features/graph/model.ts`
- Test: `src/features/graph/model.test.ts`

**Interfaces:**

- Consumes: `NetworkPerson`, `fullName` (`@/features/people/listing`); `RelationshipRow`, `describeFrom`, `getRelationshipType`, `displayName` (`@/features/relationships`).
- Produces:
  - `interface GraphNode { id: string; person: NetworkPerson; isSelf: boolean }`
  - `interface GraphEdge { key: string; a: string; b: string; rows: RelationshipRow[] }` (`a < b` lexically; `key = `${a}|${b}``)
  - `interface Graph { nodes: GraphNode[]; edges: GraphEdge[]; adjacency: Map<string, Set<string>>; selfId: string | undefined }`
  - `buildGraph(people: readonly NetworkPerson[], relationships: readonly RelationshipRow[], selfId: string | undefined): Graph`
  - `edgeLabel(edge: GraphEdge, centeredId: string, connectedId: string): string`
  - `nodeAccessibilityLabel(node: GraphNode, centered: GraphNode | null, edge: GraphEdge | null): string`

- [ ] **Step 1: Write failing tests** in `model.test.ts` using `buildRelationship` fixtures (see `NetworkPeopleScreen.test.tsx` for the `p()` helper pattern):
  - `buildGraph drops archived people and edges touching people not in the list` → nodes exclude `archived_at` set; edge count excludes rows to unknown ids.
  - `merges two rows for the same pair into one edge` → Sarah↔Jake `sibling` + `coworker` gives `edges.length === 1`, `rows.length === 2`, regardless of row direction.
  - `adjacency lists neighbors both ways`.
  - `edgeLabel reads what the connected person is to the centered person` → rows `buildRelationship('mom','sarah','parent')`: `edgeLabel(e,'sarah','mom') === 'Mother'`-style catalog label for parent (assert against `getRelationshipType(describeFrom(row,'mom').type)!.label`), and `edgeLabel(e,'mom','sarah')` gives the child label.
  - `edgeLabel joins multiple relationships with " · "`.
  - `edgeLabel falls back to the catalog label for a custom row without a label` → never contains `undefined`.
  - `nodeAccessibilityLabel` → `"Mom Wenman, Sarah's mother"` with Sarah centered; `"Sarah Wenman, your sister"` with You centered; just the name when not connected or nothing centered.
- [ ] **Step 2: Run** `npx jest src/features/graph/model.test.ts` → FAIL (module missing).
- [ ] **Step 3: Implement** `model.ts`. Labels: for each row `describeFrom(row, connectedId)` → `view.customLabel ?? getRelationshipType(view.type)?.label ?? view.type`; capitalize first letter for the pill. Accessibility wording reuses the same lowercased label with `"your"` for self or `"<Name>'s"` (mirror `connectionLabel` in `src/features/people/detail.ts`; extract its `possessive` helper into `src/features/relationships/labels.ts` as an export if needed rather than duplicating).
- [ ] **Step 4: Run** the test → PASS.
- [ ] **Step 5: Commit** `KT-35: graph model (nodes, merged edges, labels)`.

### Task 2: Layout and fit-to-screen

**Files:**

- Create: `src/features/graph/layout.ts`
- Test: `src/features/graph/layout.test.ts`
- Modify: `package.json` (via `npx expo install d3-force` and `npx expo install @types/d3-force -- --save-dev`; add `d3-force` and the `d3-*` deps to Jest `transformIgnorePatterns` if Jest cannot parse its ESM)

**Interfaces:**

- Consumes: `Graph` (Task 1).
- Produces:
  - `type Point = { x: number; y: number }`; `type Positions = Map<string, Point>`
  - `computeLayout(graph: Graph, opts?: { seed?: number; ticks?: number }): Positions` — synchronous, deterministic for a seed.
  - `computeLayoutChunked(graph: Graph, opts?: { seed?: number; ticks?: number; ticksPerFrame?: number }): Promise<Positions>` — same result as `computeLayout`, yielding between frames (`requestAnimationFrame`/`setTimeout(0)`).
  - `bounds(positions: Positions, ids?: Iterable<string>): { minX; minY; maxX; maxY }`
  - `fitTransform(b: ReturnType<typeof bounds>, viewport: { width: number; height: number }, padding: number): { scale: number; tx: number; ty: number }` — scale clamped to `[MIN_SCALE = 0.3, MAX_SCALE = 3]`.

- [ ] **Step 1: Write failing tests:**
  - `same seed gives identical positions` (deep-equal two runs).
  - `every node gets finite coordinates, including a lone self node and an empty graph` (no `NaN`; empty → empty map).
  - `people with no relationships sit outside the connected cluster` → each isolated node's distance from the cluster centroid ≥ the max distance of any connected node.
  - `connected people end up closer than unconnected ones` (average edge length < average non-edge pair distance) on a 10-node fixture.
  - `computeLayoutChunked matches computeLayout` for the same seed.
  - `fitTransform centers bounds and clamps scale` (one point → scale `MAX_SCALE`, centered; huge bounds → `MIN_SCALE`).
  - `lays out 100 nodes / 150 edges in under 1500 ms` (Jest timing, generous for CI).
- [ ] **Step 2: Run** `npx jest src/features/graph/layout.test.ts` → FAIL.
- [ ] **Step 3: Implement** with `forceSimulation` stopped immediately and stepped manually (`sim.tick()`), seeded via `randomSource` (use a small LCG for the seed). Forces: `forceLink` (edges), `forceManyBody`, `forceCenter(0,0)`, `forceCollide(nodeRadius + labelSpace)`; isolated nodes get a `forceRadial` to a radius beyond the cluster. Self node pinned at `(0,0)` via `fx/fy`. Default `ticks = 300`.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `KT-35: deterministic d3-force layout and fit transform`.

### Task 3: Window and hit testing

**Files:**

- Create: `src/features/graph/window.ts`, `src/features/graph/hitTest.ts`
- Test: `src/features/graph/window.test.ts`, `src/features/graph/hitTest.test.ts`

**Interfaces:**

- Consumes: `Graph`, `Positions`, `Point`.
- Produces:
  - `LARGE_NETWORK_THRESHOLD = 100`, `WINDOW_HOPS = 2`
  - `isLargeNetwork(graph: Graph): boolean` (counts non-self nodes `> LARGE_NETWORK_THRESHOLD`)
  - `withinHops(graph: Graph, centerId: string, hops: number): Set<string>` (BFS, includes center)
  - `toGraphPoint(screen: Point, t: { scale: number; tx: number; ty: number }): Point`
  - `hitTest(screen: Point, t: { scale; tx; ty }, positions: Positions, visibleIds: ReadonlySet<string> | null, radius: number): string | null` — nearest visible node within `radius` (graph units), else `null`.

- [ ] **Step 1: Write failing tests:** BFS at 0/1/2 hops on a chain; unknown center → empty set; `isLargeNetwork` at 100 vs 101 non-self people; `hitTest` returns the node under a tap after scale 2 + pan; returns `null` on empty space; ignores nodes not in `visibleIds`; picks the nearer of two overlapping candidates.
- [ ] **Step 2: Run** `npx jest src/features/graph/window.test.ts src/features/graph/hitTest.test.ts` → FAIL.
- [ ] **Step 3: Implement** both files.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `KT-35: hop window and tap hit testing`.

### Task 4: View-state reducer

**Files:**

- Create: `src/features/graph/state.ts`
- Test: `src/features/graph/state.test.ts`

**Interfaces:**

- Consumes: `Graph`, `withinHops`, `isLargeNetwork`, `WINDOW_HOPS`.
- Produces:
  - `type GraphViewState = { centeredId: string | null; large: boolean }`
  - `type GraphEvent = { type: 'tapNode'; id: string } | { type: 'tapEmpty' } | { type: 'find'; id: string } | { type: 'dataChanged'; graph: Graph }`
  - `initialGraphState(graph: Graph): GraphViewState` — large → `centeredId = graph.selfId ?? null`; else `null` (everyone).
  - `graphReducer(state: GraphViewState, event: GraphEvent): GraphViewState`
  - `visibleIds(state: GraphViewState, graph: Graph): Set<string> | null` — `null` means everyone; large mode → `withinHops(graph, centeredId, WINDOW_HOPS)`.

- [ ] **Step 1: Write failing tests:** tapNode centers; tapping another node hops; tapEmpty → `null` in normal mode, → selfId in large mode; `find` centers; `dataChanged` keeps the centered person if still present, otherwise resets to the initial state for the new graph; `visibleIds` null vs window.
- [ ] **Step 2: Run** `npx jest src/features/graph/state.test.ts` → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `KT-35: graph view state`.

### Task 5: GraphCanvas (drawing + gestures)

**Files:**

- Create: `src/features/graph/components/GraphCanvas.tsx`, `src/features/graph/components/GraphNodeView.tsx`
- Test: `src/features/graph/components/GraphCanvas.test.tsx`
- Modify: `package.json` (`npx expo install react-native-svg react-native-gesture-handler react-native-reanimated`), `jest.setup.ts` (add `import 'react-native-gesture-handler/jestSetup';` and the Reanimated Jest setup recommended for its installed version), root layout `src/app/_layout.tsx` (wrap in `GestureHandlerRootView` with `style={{ flex: 1 }}` if not already)

**Interfaces:**

- Consumes: `Graph`, `GraphEdge`, `Positions`, `edgeLabel`, `nodeAccessibilityLabel`, `hitTest`, `fitTransform`, `bounds`; `Avatar`, `photoCacheKey`.
- Produces:
  - `GraphCanvas(props: { graph: Graph; positions: Positions; centeredId: string | null; visibleIds: ReadonlySet<string> | null; photoUrls: Record<string, string> | undefined; onTapNode(id: string): void; onTapEmpty(): void; onOpenProfile(id: string): void })`
  - Node test IDs: `graph-node-<id>`; edge label test IDs: `graph-edge-label-<edgeKey>`.

- [ ] **Step 1: Write failing tests** (RNTL, fixture of 4 people):
  - `renders a node per visible person with accessible labels and hint` (`getByLabelText('Sarah Wenman')`, `accessibilityHint` "Centers the graph on this person").
  - `shows edge labels only for the centered person's edges` (no `graph-edge-label-*` when `centeredId` null; with Sarah centered, the Mom edge label text is the parent catalog label).
  - `screen reader activate centers and the Open profile action opens the profile` → `fireEvent(node, 'accessibilityAction', { nativeEvent: { actionName: 'activate' } })` calls `onTapNode('sarah')`; `'openProfile'` calls `onOpenProfile('sarah')`; node `accessibilityActions` equal `[{ name: 'activate' }, { name: 'openProfile', label: 'Open profile' }]`.
  - `faded nodes are marked` → non-connected nodes have `accessibilityState` unchanged but style opacity `0.3` (assert via `toHaveStyle`), centered node has the ring testID `graph-node-ring-<id>`.
- [ ] **Step 2: Run** `npx jest src/features/graph/components/GraphCanvas.test.tsx` → FAIL.
- [ ] **Step 3: Implement.** One `Animated.View` (Reanimated `useAnimatedStyle` with shared `scale/tx/ty`) containing an `Svg` of `Line`s (normal `colors.border`, highlighted `colors.primary`, thicker) and `GraphNodeView`s positioned absolutely (Avatar `sm`, self `md`, centered `lg` + ring; name `Text` below; `pointerEvents="none"` so touches go to gestures, but `accessible` with the actions above). Label pills are `View`s at edge midpoints. Gestures: `Gesture.Simultaneous(pan, pinch)` raced with `Gesture.Exclusive(doubleTap(numberOfTaps 2), longPress(minDuration 400), singleTap)`; tap handlers call `runOnJS` with `hitTest` on the JS side (null → `onTapEmpty`). Fit to screen on first layout with `fitTransform`; when `centeredId` changes, animate `tx/ty` (`withTiming`, 250 ms) so the centered node is in the middle without changing scale.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `KT-35: graph canvas with svg edges, avatar nodes and gestures`.

### Task 6: NetworkGraphScreen (data, card, Find person, states)

**Files:**

- Create: `src/features/graph/components/NetworkGraphScreen.tsx`, `src/features/graph/components/FindPersonSheet.tsx`, `src/features/graph/index.ts`
- Test: `src/features/graph/components/NetworkGraphScreen.test.tsx`

**Interfaces:**

- Consumes: `useNetworkPeople(networkId, …)` and `usePhotoUrls` (mock like `NetworkPeopleScreen.test.tsx`), `buildGraph`, `computeLayoutChunked`, `initialGraphState`, `graphReducer`, `visibleIds`, `GraphCanvas`; `SearchBar`, `filterPeople`, `fullName` from people; `EmptyState`, `Button`, `ActionSheet`-style modal pattern.
- Produces: `NetworkGraphScreen(props: { networkId: string })`; opens profile with `router.push({ pathname: '/person/[id]', params: { id, networkId } })`.

- [ ] **Step 1: Write failing tests:**
  - `shows the list's empty state when only You is in the network` → text "Add people to see how they are connected" and an Add person button pushing `/person/new` with `networkId`.
  - `loading and error states match the list` (skeleton testID / Retry).
  - `tapping a node centers it and shows the card` → after `onTapNode`, card shows "Sarah Wenman" and a `View profile` button; pressing it pushes the person route.
  - `Open profile from the canvas pushes the person route`.
  - `large network starts on You, shows "Showing people near You" and Find person` (fixture of 101 people), and choosing someone in Find person centers them.
  - `refetch with the centered person removed returns to everyone`.
- [ ] **Step 2: Run** `npx jest src/features/graph/components/NetworkGraphScreen.test.tsx` → FAIL.
- [ ] **Step 3: Implement.** Graph memoized from data; layout recomputed (chunked) only when the graph's node/edge keys change; dispatch `dataChanged` on new data. Card: `Card`-style bottom bar with name + `Button` "View profile" (`accessibilityLabel` "View profile of <name>"). Find person: modal with `SearchBar` and a list of non-archived people filtered with `filterPeople({ query })`.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `KT-35: network graph screen`.

### Task 7: List | Graph switch

**Files:**

- Create: `src/components/SegmentedControl.tsx`, `src/components/SegmentedControl.test.tsx`
- Modify: `src/components/index.ts`, `src/store/uiPrefs.ts`, `src/app/(app)/network/[id]/index.tsx`, `src/__tests__/navigation.test.tsx`

**Interfaces:**

- Produces:
  - `SegmentedControl<T extends string>(props: { options: readonly { value: T; label: string }[]; value: T; onChange(v: T): void; accessibilityLabel: string })` — each segment `accessibilityRole="button"` with `accessibilityState={{ selected }}`, min height `minTapTarget`.
  - `uiPrefs`: `networkView: Record<string, 'list' | 'graph'>`, `setNetworkView(networkId: string, view: 'list' | 'graph'): void` (in-memory, default `'list'`).

- [ ] **Step 1: Write failing tests:** SegmentedControl selected state and `onChange`; store setter per network; network route renders `NetworkGraphScreen` after pressing "Graph" and remembers it when the route re-renders; navigation test still passes for `/network/7` (list by default).
- [ ] **Step 2: Run** `npx jest src/components/SegmentedControl.test.tsx src/__tests__/navigation.test.tsx` → FAIL.
- [ ] **Step 3: Implement.** Switch sits under the header above the color bar's content; the route renders `NetworkPeopleScreen` or `NetworkGraphScreen`.
- [ ] **Step 4: Run** full checks: `npm run lint && npm run typecheck && npm test && npm run format:check` → all pass.
- [ ] **Step 5: Commit** `KT-35: list/graph switch on the network screen`.

### Task 8: Docs, issue, device build

**Files:**

- Modify: `docs/decisions.md` (new D-number after the last one: graph interactions — tap centers, double-tap/long-press/View profile opens, labels "what the connected person is to the centered person", large-network window), `docs/architecture.md` (add `src/features/graph/`), `docs/handoff.md` (KT-35 status; prebuild needed; free-team push entitlement workaround: delete `aps-environment` from `ios/KnowThem/KnowThem.entitlements` after prebuild)

- [ ] **Step 1:** Update the three docs; run `npm run format:check` → pass.
- [ ] **Step 2:** Update GitHub issue #39 body: replace "Tap opens person detail" with "Tap centers on a person; double-tap, long-press or View profile opens person detail" (`gh issue edit 39 --body-file …`).
- [ ] **Step 3:** `npx expo prebuild --platform ios` (with `LANG=en_US.UTF-8`), remove `aps-environment` from the entitlements, rebuild in Xcode; device check list: pan/pinch smoothness at 100 people (use a seeded test network), double-tap vs single tap, long-press, hop animation, VoiceOver actions, Dynamic Type on name labels.
- [ ] **Step 4: Commit** `KT-35: docs for graph view`.
