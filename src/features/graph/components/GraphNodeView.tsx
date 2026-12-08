import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Avatar, avatarSizes, type AvatarSize } from '@/components';
import { colors, fontSizes, fontWeights, spacing } from '@/constants';
import { photoCacheKey } from '@/features/people/detail';

import type { GraphNode } from '../model';

export type NodeEmphasis = 'normal' | 'centered' | 'faded';

export interface GraphNodeViewProps {
  node: GraphNode;
  x: number;
  y: number;
  emphasis: NodeEmphasis;
  photoUrl: string | null;
  accessibilityLabel: string;
  onTap: (id: string) => void;
  onOpenProfile: (id: string) => void;
}

const LABEL_WIDTH = 96;
const RING = 3;

/**
 * One person in the graph. Touches go to the canvas gestures (pointerEvents none); the
 * view stays accessible so VoiceOver can center on people and open their profile.
 */
export const GraphNodeView = memo(function GraphNodeView({
  node,
  x,
  y,
  emphasis,
  photoUrl,
  accessibilityLabel,
  onTap,
  onOpenProfile,
}: GraphNodeViewProps) {
  const size: AvatarSize = emphasis === 'centered' ? 'lg' : node.isSelf ? 'md' : 'sm';
  const diameter = avatarSizes[size];
  const name = node.isSelf ? 'You' : (node.person.preferred_name ?? node.person.first_name);
  return (
    <View
      testID={`graph-node-${node.id}`}
      accessible
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint="Centers the graph on this person"
      accessibilityActions={[{ name: 'activate' }, { name: 'openProfile', label: 'Open profile' }]}
      onAccessibilityAction={(e) => {
        if (e.nativeEvent.actionName === 'activate') onTap(node.id);
        if (e.nativeEvent.actionName === 'openProfile') onOpenProfile(node.id);
      }}
      pointerEvents="none"
      style={[
        styles.node,
        {
          left: x - LABEL_WIDTH / 2,
          top: y - diameter / 2,
          opacity: emphasis === 'faded' ? 0.3 : 1,
        },
      ]}
    >
      {/* The node's own label says the name; keep the avatar out of the a11y tree. */}
      <View
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
        testID={emphasis === 'centered' ? `graph-node-ring-${node.id}` : undefined}
        style={[styles.ring, { borderRadius: diameter }, emphasis === 'centered' && styles.ringOn]}
      >
        <Avatar
          firstName={node.person.first_name}
          lastName={node.person.last_name ?? undefined}
          photoUrl={photoUrl}
          photoCacheKey={photoCacheKey(node.person)}
          size={size}
        />
      </View>
      <Text
        numberOfLines={1}
        style={[styles.name, (node.isSelf || emphasis === 'centered') && styles.nameStrong]}
      >
        {name}
      </Text>
    </View>
  );
});

const styles = StyleSheet.create({
  node: { position: 'absolute', width: LABEL_WIDTH, alignItems: 'center' },
  ring: { padding: RING, borderWidth: RING, borderColor: 'transparent', margin: -RING * 2 },
  ringOn: { borderColor: colors.primary },
  name: {
    marginTop: spacing.xs,
    fontSize: fontSizes.xs,
    color: colors.text,
    textAlign: 'center',
    maxWidth: LABEL_WIDTH,
  },
  nameStrong: { fontWeight: fontWeights.bold },
});
