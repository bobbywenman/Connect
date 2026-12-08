import { Stack } from 'expo-router';

export default function AppLayout() {
  return (
    <Stack>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="network/new" options={{ title: 'New network', presentation: 'modal' }} />
      <Stack.Screen name="network/[id]/index" options={{ title: 'Network' }} />
      <Stack.Screen name="network/[id]/edit" options={{ title: 'Edit network' }} />
      <Stack.Screen name="person/[id]/index" options={{ title: 'Person' }} />
      <Stack.Screen name="person/[id]/edit" options={{ title: 'Edit person' }} />
      <Stack.Screen name="person/new" options={{ title: 'New person' }} />
      <Stack.Screen name="people/new-this-month" options={{ title: 'New this month' }} />
      <Stack.Screen
        name="relationship/new"
        options={{ title: 'New relationship', presentation: 'modal' }}
      />
      <Stack.Screen
        name="relationship/[id]/edit"
        options={{ title: 'Change relationship', presentation: 'modal' }}
      />
      <Stack.Screen name="import/contacts" options={{ title: 'Import contacts' }} />
      <Stack.Screen name="study/deck" options={{ title: 'Study' }} />
      <Stack.Screen name="study/history" options={{ title: 'Study history' }} />
      <Stack.Screen
        name="study/session"
        options={{ title: 'Study session', headerShown: false, gestureEnabled: false }}
      />
      <Stack.Screen
        name="study/complete"
        options={{ title: 'Study complete', headerShown: false, gestureEnabled: false }}
      />
      <Stack.Screen name="event/[id]/index" options={{ title: 'Event' }} />
      <Stack.Screen
        name="event/[id]/edit"
        options={{ title: 'Edit event', presentation: 'modal' }}
      />
      <Stack.Screen
        name="event/[id]/attendees"
        options={{ title: 'Who is going', presentation: 'modal' }}
      />
      <Stack.Screen name="event/new" options={{ title: 'New event', presentation: 'modal' }} />
      <Stack.Screen name="settings/duplicates" options={{ title: 'Possible duplicates' }} />
      <Stack.Screen name="settings/notifications" options={{ title: 'Notifications' }} />
      <Stack.Screen name="merge" options={{ title: 'Merge people' }} />
      <Stack.Screen name="onboarding" options={{ title: 'Welcome', headerShown: false }} />
    </Stack>
  );
}
