import Ionicons from '@expo/vector-icons/Ionicons';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { SegmentedControl } from '@/components';
import { colors, minTapTarget, spacing } from '@/constants';
import { NetworkGraphScreen } from '@/features/graph';
import { useNetwork } from '@/features/networks/hooks';
import {
  NetworkPeopleScreen,
  StudyHeaderButton,
} from '@/features/people/components/NetworkPeopleScreen';
import { useUiPrefs, type NetworkView } from '@/store/uiPrefs';

const VIEWS = [
  { value: 'list', label: 'List' },
  { value: 'graph', label: 'Graph' },
] as const satisfies readonly { value: NetworkView; label: string }[];

export default function NetworkScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { data: network } = useNetwork(id);
  const view = useUiPrefs((s) => s.networkView[id] ?? 'list');
  const setNetworkView = useUiPrefs((s) => s.setNetworkView);

  return (
    <>
      <Stack.Screen
        options={{
          title: network?.name ?? 'Network',
          headerRight: () => (
            <View style={styles.headerActions}>
              <StudyHeaderButton networkId={id} />
              {Platform.OS === 'web' ? null : (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Import from contacts"
                  onPress={() =>
                    router.push({ pathname: '/import/contacts', params: { networkId: id } })
                  }
                  style={styles.headerButton}
                >
                  <Ionicons name="download-outline" size={24} color={colors.primary} />
                </Pressable>
              )}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Edit network"
                onPress={() => router.push({ pathname: '/network/[id]/edit', params: { id } })}
                style={styles.headerButton}
              >
                <Ionicons name="create-outline" size={24} color={colors.primary} />
              </Pressable>
            </View>
          ),
        }}
      />
      <View style={styles.switcher}>
        <SegmentedControl
          options={VIEWS}
          value={view}
          onChange={(next) => setNetworkView(id, next)}
          accessibilityLabel="Show people as"
        />
      </View>
      {view === 'graph' ? (
        <NetworkGraphScreen networkId={id} />
      ) : (
        <NetworkPeopleScreen networkId={id} networkColor={network?.color} />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  headerActions: { flexDirection: 'row', alignItems: 'center' },
  switcher: {
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.sm,
    backgroundColor: colors.background,
  },
  headerButton: {
    minWidth: minTapTarget,
    minHeight: minTapTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
