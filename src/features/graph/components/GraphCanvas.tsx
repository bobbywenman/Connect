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

import { hitTest } from '../hitTest';
import { MAX_SCALE, MIN_SCALE, bounds, fitTransform, type Positions } from '../layout';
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

/** Tap tolerance around a person's center, in graph units (avatar radius + some slack). */
const HIT_RADIUS = 30;
const FIT_PADDING = 48;
/** Extra room around the drawing so names and pills are not clipped. */
const DRAW_MARGIN = 80;
const CENTER_ANIMATION_MS = 250;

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
  const start = useSharedValue({ scale: 1, tx: 0, ty: 0 });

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

  // Fit the view whenever what's shown changes: everyone, or the large-network window.
  const fittedFor = useRef<string | null>(null);
  useEffect(() => {
    if (!viewport || positions.size === 0) return;
    const key = `${viewport.width}x${viewport.height}:${visibleIds ? [...visibleIds].sort().join(',') : '*'}:${positions.size}`;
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
      HIT_RADIUS,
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

  const pan = usePanGesture({
    onBegin: () => {
      'worklet';
      start.set({ scale: scale.get(), tx: tx.get(), ty: ty.get() });
    },
    onUpdate: (e) => {
      'worklet';
      tx.set(start.get().tx + e.translationX);
      ty.set(start.get().ty + e.translationY);
    },
  });
  const pinch = usePinchGesture({
    onBegin: () => {
      'worklet';
      start.set({ scale: scale.get(), tx: tx.get(), ty: ty.get() });
    },
    onUpdate: (e) => {
      'worklet';
      const next = Math.min(MAX_SCALE, Math.max(MIN_SCALE, start.get().scale * e.scale));
      // Keep the point under the fingers still while zooming.
      const ratio = next / start.get().scale;
      scale.set(next);
      tx.set(e.focalX - (e.focalX - start.get().tx) * ratio);
      ty.set(e.focalY - (e.focalY - start.get().ty) * ratio);
    },
  });
  const doubleTap = useTapGesture({
    numberOfTaps: 2,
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

  const box = bounds(positions);
  const drawX = box.minX - DRAW_MARGIN;
  const drawY = box.minY - DRAW_MARGIN;
  const drawW = box.maxX - box.minX + DRAW_MARGIN * 2;
  const drawH = box.maxY - box.minY + DRAW_MARGIN * 2;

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
        style={styles.viewport}
        onLayout={(e: LayoutChangeEvent) => {
          const { width, height } = e.nativeEvent.layout;
          setViewport({ width, height });
        }}
      >
        <Animated.View style={[styles.content, contentStyle]}>
          <Svg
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
