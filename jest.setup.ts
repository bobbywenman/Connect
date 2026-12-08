// Never let unit tests create a real Supabase client or hit the network.
// Uses the manual mock in src/lib/__mocks__/supabase.ts.
jest.mock('@/lib/supabase');

// FlashList measures layout natively; this fixes a 400x900 viewport so rows render in tests.
import '@shopify/flash-list/jestSetup';

// Gesture handler needs its native module mocked in Jest.
import 'react-native-gesture-handler/jestSetup';

// Reanimated's own mock still runs its native initializer under Jest's iOS platform, so tests
// use this small stand-in for the parts the app uses (animations jump straight to the end).
jest.mock('react-native-worklets', () => require('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => {
  const { useRef } = require('react') as typeof import('react');
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: { View, createAnimatedComponent: (component: unknown) => component },
    useSharedValue: <T>(initial: T) => {
      const ref = useRef<{ value: T; get: () => T; set: (next: T) => void } | null>(null);
      if (!ref.current) {
        const shared = {
          value: initial,
          get: () => shared.value,
          set: (next: T) => {
            shared.value = next;
          },
        };
        ref.current = shared;
      }
      return ref.current;
    },
    useAnimatedStyle: <T>(factory: () => T) => factory(),
    withTiming: <T>(value: T) => value,
    // Used internally by react-native-gesture-handler.
    isSharedValue: () => false,
    useEvent: () => undefined,
    useComposedEventHandler: () => undefined,
    useHandler: () => ({ context: {}, doDependenciesDiffer: false, useWeb: false }),
    setGestureState: () => undefined,
  };
});

// expo-notifications needs native modules; every test gets a harmless fake (tests override per case).
jest.mock('expo-notifications', () => ({
  SchedulableTriggerInputTypes: { DATE: 'date' },
  IosAuthorizationStatus: { NOT_DETERMINED: 0, DENIED: 1, AUTHORIZED: 2, PROVISIONAL: 3 },
  AndroidImportance: { DEFAULT: 3 },
  getPermissionsAsync: jest.fn(async () => ({
    granted: true,
    status: 'granted',
    canAskAgain: true,
  })),
  requestPermissionsAsync: jest.fn(async () => ({
    granted: true,
    status: 'granted',
    canAskAgain: true,
  })),
  getAllScheduledNotificationsAsync: jest.fn(async () => []),
  scheduleNotificationAsync: jest.fn(async () => 'notification-id'),
  cancelScheduledNotificationAsync: jest.fn(async () => undefined),
  setNotificationChannelAsync: jest.fn(async () => null),
  setNotificationHandler: jest.fn(),
  useLastNotificationResponse: jest.fn(() => null),
  clearLastNotificationResponseAsync: jest.fn(async () => undefined),
}));
