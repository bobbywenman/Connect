import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useReducer, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { Button, EmptyState } from '@/components';
import { colors, fontSizes, fontWeights, spacing } from '@/constants';
import { useNetworkPeople } from '@/features/people/hooks';
import { fullName } from '@/features/people/listing';
import { usePhotoUrls } from '@/features/people/photoHooks';
import { displayName } from '@/features/relationships';

import { computeLayoutChunked, type Positions } from '../layout';
import { buildGraph, graphShape } from '../model';
import { graphReducer, visibleIds, type GraphViewState } from '../state';
import { FindPersonSheet } from './FindPersonSheet';
import { GraphCanvas } from './GraphCanvas';

const EMPTY_STATE: GraphViewState = { centeredId: null, large: false, selfId: null };

/** The Graph side of a network: everyone and how they're connected (KT-35). */
export function NetworkGraphScreen({ networkId }: { networkId: string }) {
  const router = useRouter();
  const { data, isPending, isError, isRefetching, refetch } = useNetworkPeople(networkId);
  const graph = useMemo(
    () => (data ? buildGraph(data.people, data.relationships, data.selfId) : null),
    [data],
  );
  // Re-run the layout only when who is in the graph or how they connect changes.
  const shape = graph ? graphShape(graph) : '';
  const [layout, setLayout] = useState<{ shape: string; positions: Positions } | null>(null);
  const [view, dispatch] = useReducer(graphReducer, EMPTY_STATE);
  const [findOpen, setFindOpen] = useState(false);

  useEffect(() => {
    if (graph) dispatch({ type: 'dataChanged', graph });
  }, [graph]);

  useEffect(() => {
    if (!graph || layout?.shape === shape) return;
    let cancelled = false;
    void computeLayoutChunked(graph).then((positions) => {
      if (!cancelled) setLayout({ shape, positions });
    });
    return () => {
      cancelled = true;
    };
    // `shape` captures every change of `graph` that matters for positions.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shape]);

  const { data: photoUrls } = usePhotoUrls(data?.people.map((person) => person.photo_path) ?? []);

  const openProfile = useCallback(
    (id: string) => router.push({ pathname: '/person/[id]', params: { id, networkId } }),
    [router, networkId],
  );
  const onTapNode = useCallback((id: string) => dispatch({ type: 'tapNode', id }), []);
  const onTapEmpty = useCallback(() => dispatch({ type: 'tapEmpty' }), []);

  if (isPending) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator accessibilityLabel="Loading graph" color={colors.primary} />
      </View>
    );
  }
  if (isError || !graph) {
    return (
      <View style={styles.centered}>
        <Text accessibilityRole="header" style={styles.errorTitle}>
          Couldn&apos;t load this network
        </Text>
        <Text style={styles.errorBody}>Check your connection and try again.</Text>
        <Button label="Retry" onPress={() => void refetch()} isLoading={isRefetching} />
      </View>
    );
  }
  if (graph.nodes.every((n) => n.isSelf)) {
    return (
      <View style={styles.centered}>
        <EmptyState
          title="Add people to see how they are connected"
          subtitle="Everyone you add to this network shows up here, with lines for their relationships."
          icon={<Ionicons name="git-network-outline" size={48} color={colors.textSecondary} />}
          ctaLabel="Add person"
          onCtaPress={() => router.push({ pathname: '/person/new', params: { networkId } })}
        />
      </View>
    );
  }
  if (!layout || layout.shape !== shape) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator accessibilityLabel="Loading graph" color={colors.primary} />
      </View>
    );
  }

  const centered = view.centeredId
    ? (graph.nodes.find((n) => n.id === view.centeredId) ?? null)
    : null;
  const centeredName = centered ? (centered.isSelf ? 'You' : fullName(centered.person)) : '';

  return (
    <View style={styles.screen}>
      {view.large ? (
        <View style={styles.windowBar}>
          <Text style={styles.windowText} accessibilityRole="text">
            Showing people near{' '}
            {centered ? (centered.isSelf ? 'You' : displayName(centered.person)) : 'You'}
          </Text>
          <Button
            label="Find person"
            variant="secondary"
            size="sm"
            onPress={() => setFindOpen(true)}
          />
        </View>
      ) : null}
      <GraphCanvas
        graph={graph}
        positions={layout.positions}
        centeredId={view.centeredId}
        visibleIds={visibleIds(view, graph)}
        photoUrls={photoUrls}
        onTapNode={onTapNode}
        onTapEmpty={onTapEmpty}
        onOpenProfile={openProfile}
      />
      {centered ? (
        <View style={styles.card}>
          <Text numberOfLines={1} style={styles.cardName}>
            {centeredName}
          </Text>
          <Button
            label="View profile"
            size="sm"
            accessibilityLabel={`View profile of ${centeredName}`}
            onPress={() => openProfile(centered.id)}
          />
        </View>
      ) : null}
      <FindPersonSheet
        visible={findOpen}
        people={graph.nodes.map((n) => n.person)}
        onPick={(id) => {
          setFindOpen(false);
          dispatch({ type: 'find', id });
        }}
        onClose={() => setFindOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
    gap: spacing.md,
  },
  errorTitle: { fontSize: fontSizes.lg, fontWeight: fontWeights.bold, color: colors.text },
  errorBody: { fontSize: fontSizes.base, color: colors.textSecondary, textAlign: 'center' },
  windowBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  windowText: { flex: 1, fontSize: fontSizes.sm, color: colors.textSecondary },
  // Floats over the graph so showing it never resizes the canvas (which would move the view).
  card: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    backgroundColor: colors.background,
  },
  cardName: { flex: 1, fontSize: fontSizes.base, fontWeight: fontWeights.bold, color: colors.text },
});
