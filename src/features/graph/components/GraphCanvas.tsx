import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import {
  GestureDetector,
  useExclusiveGestures,
  useLongPressGesture,
  usePanGesture,
  usePinchGesture,
  useSimultaneousGestures,
  useTapGesture,
} from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Line } from 'react-native-svg';

import { colors, fontSizes, fontWeights, radii, spacing } from '@/constants';

import { hitRadius, panBy, zoomAround } from '../camera';
import { hitTest } from '../hitTest';
import { bounds, edgeBounds, fitTransform, type Positions } from '../layout';
import { edgeLabel, nodeAccessibilityLabel, type Graph, type GraphEdge } from '../model';
import { GraphNodeView, type NodeEmphasis } from './GraphNodeView';

export interface GraphCanvasProps {
  graph: Graph;
  positions: Positions;
  /** Null = everyone, nothing highlighted. */
  centeredId: string | null;
  /** Null = everyone visible. */
  visibleIds: ReadonlySet<string> | null;
  photoUrls: Record<string, string> | undefined;
  onTapNode: (id: string) => void;
  onTapEmpty: () => void;
  onOpenProfile: (id: string) => void;
}

const FIT_PADDING = 48;
/** Extra room around the drawing so names and pills are not clipped. */
const DRAW_MARGIN = 80;
const CENTER_ANIMATION_MS = 250;
/** How long a first tap waits for a second one. Short, so hopping between people feels quick. */
const DOUBLE_TAP_DELAY_MS = 250;

export function GraphCanvas({
  graph,
  positions,
  centeredId,
  visibleIds,
  photoUrls,
  onTapNode,
  onTapEmpty,
  onOpenProfile,
}: GraphCanvasProps) {
  const [viewport, setViewport] = useState<{ width: number; height: number } | null>(null);
  const scale = useSharedValue(1);
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);

  const isVisible = useCallback((id: string) => !visibleIds || visibleIds.has(id), [visibleIds]);
  const nodes = useMemo(() => graph.nodes.filter((n) => isVisible(n.id)), [graph, isVisible]);
  const edges = useMemo(
    () => graph.edges.filter((e) => isVisible(e.a) && isVisible(e.b)),
    [graph, isVisible],
  );
  const centered = centeredId ? (graph.nodes.find((n) => n.id === centeredId) ?? null) : null;
  const neighbors = centeredId ? graph.adjacency.get(centeredId) : undefined;
  const edgeTo = useMemo(() => {
    const map = new Map<string, GraphEdge>();
    if (!centeredId) return map;
    for (const e of graph.edges) {
      if (e.a === centeredId) map.set(e.b, e);
      if (e.b === centeredId) map.set(e.a, e);
    }
    return map;
  }, [graph, centeredId]);

  // Fit the view when it first appears and when what's shown changes (everyone, or the
  // large-network window). A later size change of the visible area keeps the user's zoom.
  const fittedFor = useRef<string | null>(null);
  useEffect(() => {
    if (!viewport || positions.size === 0) return;
    const key = `${visibleIds ? [...visibleIds].sort().join(',') : '*'}:${positions.size}`;
    if (fittedFor.current === key) return;
    fittedFor.current = key;
    const t = fitTransform(bounds(positions, visibleIds ?? undefined), viewport, FIT_PADDING);
    scale.set(t.scale);
    tx.set(t.tx);
    ty.set(t.ty);
  }, [viewport, positions, visibleIds, scale, tx, ty]);

  // Move the camera so the centered person is in the middle, keeping the zoom.
  useEffect(() => {
    if (!viewport || !centeredId) return;
    const point = positions.get(centeredId);
    if (!point) return;
    tx.set(
      withTiming(viewport.width / 2 - point.x * scale.get(), {
        duration: CENTER_ANIMATION_MS,
      }),
    );
    ty.set(
      withTiming(viewport.height / 2 - point.y * scale.get(), {
        duration: CENTER_ANIMATION_MS,
      }),
    );
  }, [centeredId, viewport, positions, scale, tx, ty]);

  const personAt = (x: number, y: number) =>
    hitTest(
      { x, y },
      { scale: scale.get(), tx: tx.get(), ty: ty.get() },
      positions,
      visibleIds,
      hitRadius(scale.get()),
    );
  const handleTap = (x: number, y: number) => {
    const id = personAt(x, y);
    if (id) onTapNode(id);
    else onTapEmpty();
  };
  const handleOpen = (x: number, y: number) => {
    const id = personAt(x, y);
    if (id) onOpenProfile(id);
  };

  // Pan and pinch each apply only this frame's change, so they can run together without
  // overwriting each other.
  const pan = usePanGesture({
    onUpdate: (e) => {
      'worklet';
      const next = panBy({ scale: scale.get(), tx: tx.get(), ty: ty.get() }, e.changeX, e.changeY);
      tx.set(next.tx);
      ty.set(next.ty);
    },
  });
  const pinch = usePinchGesture({
    onUpdate: (e) => {
      'worklet';
      const next = zoomAround({ scale: scale.get(), tx: tx.get(), ty: ty.get() }, e.scaleChange, {
        x: e.focalX,
        y: e.focalY,
      });
      scale.set(next.scale);
      tx.set(next.tx);
      ty.set(next.ty);
    },
  });
  const doubleTap = useTapGesture({
    numberOfTaps: 2,
    maxDelay: DOUBLE_TAP_DELAY_MS,
    runOnJS: true,
    onActivate: (e) => handleOpen(e.x, e.y),
  });
  const longPress = useLongPressGesture({
    minDuration: 400,
    runOnJS: true,
    onActivate: (e) => handleOpen(e.x, e.y),
  });
  const singleTap = useTapGesture({
    numberOfTaps: 1,
    runOnJS: true,
    onActivate: (e) => handleTap(e.x, e.y),
  });
  // Double tap and long press win over a single tap; panning and pinching run together.
  const taps = useExclusiveGestures(doubleTap, longPress, singleTap);
  const gesture = useSimultaneousGestures(pan, pinch, taps);

  const contentStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: tx.get() }, { translateY: ty.get() }, { scale: scale.get() }],
  }));

  // Size the line layer to the visible lines only: a canvas covering everyone (including the
  // ring of unrelated people) can get thousands of points wide and exhaust memory on device.
  const lineBox = edgeBounds(edges, positions);
  const drawX = lineBox ? lineBox.minX - DRAW_MARGIN : 0;
  const drawY = lineBox ? lineBox.minY - DRAW_MARGIN : 0;
  const drawW = lineBox ? lineBox.maxX - lineBox.minX + DRAW_MARGIN * 2 : 0;
  const drawH = lineBox ? lineBox.maxY - lineBox.minY + DRAW_MARGIN * 2 : 0;

  const emphasisOf = (id: string): NodeEmphasis => {
    if (!centeredId) return 'normal';
    if (id === centeredId) return 'centered';
    return neighbors?.has(id) ? 'normal' : 'faded';
  };
  const isHighlighted = (e: GraphEdge) =>
    !!centeredId && (e.a === centeredId || e.b === centeredId);

  return (
    <GestureDetector gesture={gesture}>
      <View
        testID="graph-viewport"
        style={styles.viewport}
        onLayout={(e: LayoutChangeEvent) => {
          const { width, height } = e.nativeEvent.layout;
          setViewport({ width, height });
        }}
      >
        <Animated.View testID="graph-content" style={[styles.content, contentStyle]}>
          {lineBox ? (
            <Svg
              testID="graph-edges"
              style={{ position: 'absolute', left: drawX, top: drawY }}
              width={drawW}
              height={drawH}
              viewBox={`${drawX} ${drawY} ${drawW} ${drawH}`}
              pointerEvents="none"
            >
              {edges.map((e) => {
                const a = positions.get(e.a);
                const b = positions.get(e.b);
                if (!a || !b) return null;
                const on = isHighlighted(e);
                return (
                  <Line
                    key={e.key}
                    x1={a.x}
                    y1={a.y}
                    x2={b.x}
                    y2={b.y}
                    stroke={on ? colors.primary : colors.border}
                    strokeWidth={on ? 3 : 1.5}
                    strokeOpacity={centeredId && !on ? 0.4 : 1}
                  />
                );
              })}
            </Svg>
          ) : null}
          {nodes.map((node) => {
            const point = positions.get(node.id);
            if (!point) return null;
            const path = node.person.photo_path;
            return (
              <GraphNodeView
                key={node.id}
                node={node}
                x={point.x}
                y={point.y}
                emphasis={emphasisOf(node.id)}
                photoUrl={path ? (photoUrls?.[path] ?? null) : null}
                accessibilityLabel={nodeAccessibilityLabel(
                  node,
                  centered,
                  edgeTo.get(node.id) ?? null,
                )}
                onTap={onTapNode}
                onOpenProfile={onOpenProfile}
              />
            );
          })}
          {centeredId
            ? edges.filter(isHighlighted).map((e) => {
                const a = positions.get(e.a);
                const b = positions.get(e.b);
                if (!a || !b) return null;
                const other = e.a === centeredId ? e.b : e.a;
                return (
                  <EdgePill
                    key={e.key}
                    testID={`graph-edge-label-${e.key}`}
                    x={(a.x + b.x) / 2}
                    y={(a.y + b.y) / 2}
                    text={edgeLabel(e, centeredId, other)}
                  />
                );
              })
            : null}
        </Animated.View>
      </View>
    </GestureDetector>
  );
}

const PILL_WIDTH = 120;

function EdgePill({ x, y, text, testID }: { x: number; y: number; text: string; testID: string }) {
  return (
    <View
      testID={testID}
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={[styles.pillWrap, { left: x - PILL_WIDTH / 2, top: y - fontSizes.xs }]}
    >
      <Text numberOfLines={1} style={styles.pill}>
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  viewport: { flex: 1, overflow: 'hidden', backgroundColor: colors.surface },
  // Zero-size origin: graph coordinates map to screen as point * scale + translate.
  content: { position: 'absolute', left: 0, top: 0, width: 0, height: 0, transformOrigin: '0 0' },
  pillWrap: { position: 'absolute', width: PILL_WIDTH, alignItems: 'center' },
  pill: {
    overflow: 'hidden',
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xxs,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: colors.background,
    color: colors.primary,
    fontSize: fontSizes.xs,
    fontWeight: fontWeights.bold,
  },
});
