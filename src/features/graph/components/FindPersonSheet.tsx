import { useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { Button, TextField } from '@/components';
import { colors, fontSizes, minTapTarget, spacing } from '@/constants';
import { filterPeople, fullName, sortPeople, type NetworkPerson } from '@/features/people/listing';

export interface FindPersonSheetProps {
  visible: boolean;
  people: readonly NetworkPerson[];
  onPick: (personId: string) => void;
  onClose: () => void;
}

/** Large networks: jump the graph to anyone, not just people near the current center. */
export function FindPersonSheet({ visible, people, onPick, onClose }: FindPersonSheetProps) {
  const [query, setQuery] = useState('');
  const results = query.trim() ? sortPeople(filterPeople(people, { query })) : [];
  const close = () => {
    setQuery('');
    onClose();
  };
  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={close}
    >
      <View style={styles.sheet}>
        <TextField
          label="Search people"
          value={query}
          onChangeText={setQuery}
          placeholder="Name or tag"
          autoCorrect={false}
          returnKeyType="search"
        />
        <FlatList
          data={results}
          keyExtractor={(person) => person.id}
          keyboardShouldPersistTaps="handled"
          renderItem={({ item }) => {
            const name = item.is_self ? 'You' : fullName(item);
            return (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={name}
                accessibilityHint="Centers the graph on this person"
                onPress={() => {
                  setQuery('');
                  onPick(item.id);
                }}
                style={({ pressed }) => [styles.row, pressed && styles.pressed]}
              >
                <Text style={styles.name}>{name}</Text>
              </Pressable>
            );
          }}
          ListEmptyComponent={
            query.trim() ? (
              <Text style={styles.empty}>No one matches “{query.trim()}”.</Text>
            ) : undefined
          }
        />
        <Button label="Cancel" variant="ghost" onPress={close} />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  sheet: { flex: 1, padding: spacing.base, gap: spacing.sm, backgroundColor: colors.background },
  row: {
    minHeight: minTapTarget,
    justifyContent: 'center',
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  pressed: { backgroundColor: colors.surface },
  name: { fontSize: fontSizes.base, color: colors.text },
  empty: { fontSize: fontSizes.sm, color: colors.textSecondary, paddingVertical: spacing.base },
});
