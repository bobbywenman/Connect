import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import type { NetworkPeople } from '@/features/people/api';
import { useNetworkPeople } from '@/features/people/hooks';
import type { NetworkPerson } from '@/features/people/listing';
import { usePhotoUrls } from '@/features/people/photoHooks';
import { buildRelationship } from '@/features/relationships';

import { NetworkGraphScreen } from './NetworkGraphScreen';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('@/features/people/hooks');
jest.mock('@/features/people/photoHooks');

const mockUseNetworkPeople = jest.mocked(useNetworkPeople);
const mockUsePhotoUrls = jest.mocked(usePhotoUrls);

function state(overrides: Record<string, unknown>) {
  mockUseNetworkPeople.mockReturnValue({
    data: undefined,
    isPending: false,
    isError: false,
    isRefetching: false,
    refetch: jest.fn().mockResolvedValue(undefined),
    ...overrides,
  } as unknown as ReturnType<typeof useNetworkPeople>);
}

function p(id: string, first: string, extra: Partial<NetworkPerson> = {}): NetworkPerson {
  return {
    id,
    first_name: first,
    last_name: 'Wenman',
    preferred_name: null,
    photo_path: null,
    tags: [],
    job_title: null,
    is_self: false,
    ...extra,
  };
}

const family: NetworkPeople = {
  selfId: 'me',
  people: [p('me', 'Alex', { is_self: true }), p('mom', 'Mom'), p('sarah', 'Sarah')],
  relationships: [buildRelationship('mom', 'sarah', 'parent')],
};

/** You + 101 people in a chain: a large network. */
function bigNetwork(): NetworkPeople {
  const people = [
    p('me', 'Alex', { is_self: true }),
    ...Array.from({ length: 101 }, (_, i) => p(`p${i}`, `Person${i}`)),
  ];
  const relationships = [buildRelationship('me', 'p0', 'friend')];
  for (let i = 0; i < 100; i++)
    relationships.push(buildRelationship(`p${i}`, `p${i + 1}`, 'friend'));
  return { selfId: 'me', people, relationships };
}

async function renderScreen() {
  return render(
    <GestureHandlerRootView>
      <NetworkGraphScreen networkId="n1" />
    </GestureHandlerRootView>,
  );
}

beforeEach(() => {
  mockPush.mockClear();
  mockUsePhotoUrls.mockReturnValue({ data: {} } as unknown as ReturnType<typeof usePhotoUrls>);
});

// d3-force schedules one timer tick per layout; let them drain before teardown.
afterAll(() => new Promise<void>((resolve) => setTimeout(resolve, 50)));

describe('NetworkGraphScreen', () => {
  it('shows a loading state', async () => {
    state({ isPending: true });
    await renderScreen();
    expect(screen.getByLabelText('Loading graph')).toBeTruthy();
  });

  it('shows an error with Retry', async () => {
    const refetch = jest.fn().mockResolvedValue(undefined);
    state({ isError: true, refetch });
    await renderScreen();
    expect(screen.getByText("Couldn't load this network")).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Retry' }));
    expect(refetch).toHaveBeenCalled();
  });

  it('asks for people when only You are in the network', async () => {
    state({ data: { selfId: 'me', people: [family.people[0]!], relationships: [] } });
    await renderScreen();
    expect(screen.getByText('Add people to see how they are connected')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Add person' }));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/person/new', params: { networkId: 'n1' } });
  });

  it('centers on a tapped person and opens their profile from the card', async () => {
    state({ data: family });
    await renderScreen();
    const sarah = await screen.findByLabelText('Sarah Wenman');
    await fireEvent(sarah, 'accessibilityAction', { nativeEvent: { actionName: 'activate' } });
    expect(screen.getByText('Sarah Wenman', { exact: true })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'View profile of Sarah Wenman' }));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/person/[id]',
      params: { id: 'sarah', networkId: 'n1' },
    });
  });

  it('opens a profile from the canvas', async () => {
    state({ data: family });
    await renderScreen();
    const mom = await screen.findByLabelText('Mom Wenman');
    await fireEvent(mom, 'accessibilityAction', { nativeEvent: { actionName: 'openProfile' } });
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/person/[id]',
      params: { id: 'mom', networkId: 'n1' },
    });
  });

  it('starts a large network on You with Find person', async () => {
    state({ data: bigNetwork() });
    await renderScreen();
    expect(await screen.findByText('Showing people near You')).toBeTruthy();
    expect(screen.queryByLabelText('Person50 Wenman')).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: 'Find person' }));
    await fireEvent.changeText(screen.getByLabelText('Search people'), 'Person50');
    await fireEvent.press(screen.getByRole('button', { name: 'Person50 Wenman' }));
    expect(await screen.findByText('Showing people near Person50')).toBeTruthy();
    expect(screen.getByLabelText(/^Person50 Wenman/)).toBeTruthy();
  });

  it('returns to everyone when the centered person disappears after a refetch', async () => {
    state({ data: family });
    const view = await renderScreen();
    const sarah = await screen.findByLabelText('Sarah Wenman');
    await fireEvent(sarah, 'accessibilityAction', { nativeEvent: { actionName: 'activate' } });
    expect(screen.getByRole('button', { name: 'View profile of Sarah Wenman' })).toBeTruthy();

    state({ data: { ...family, people: family.people.filter((x) => x.id !== 'sarah') } });
    await act(async () => {
      view.rerender(
        <GestureHandlerRootView>
          <NetworkGraphScreen networkId="n1" />
        </GestureHandlerRootView>,
      );
    });
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'View profile of Sarah Wenman' })).toBeNull(),
    );
  });
});
