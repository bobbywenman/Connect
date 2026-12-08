import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Linking } from 'react-native';

import { useNetworks } from '@/features/networks/hooks';

import { listImportedSourceIds } from '../api';
import { getContactsAccess, loadDeviceContacts, requestContactsAccess } from '../contacts';
import { importCandidates } from '../importer';
import { ImportContactsScreen } from './ImportContactsScreen';

const mockRouter = { push: jest.fn(), back: jest.fn(), dismissTo: jest.fn() };
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  Stack: { Screen: () => null },
}));
jest.mock('../contacts', () => ({
  isContactImportSupported: true,
  getContactsAccess: jest.fn(),
  requestContactsAccess: jest.fn(),
  loadDeviceContacts: jest.fn(),
  loadContactPhotoUri: jest.fn(),
}));
jest.mock('../api', () => ({ listImportedSourceIds: jest.fn() }));
jest.mock('../importer', () => ({ importCandidates: jest.fn() }));
jest.mock('@/features/networks/hooks', () => ({ useNetworks: jest.fn() }));
jest.mock('@/features/people/duplicateHooks', () => ({
  peopleForDuplicateCheckQuery: {
    queryKey: ['persons', 'duplicateCheck'],
    queryFn: async () => [
      {
        id: 'p1',
        first_name: 'Robert',
        last_name: 'Wenman',
        preferred_name: null,
        networkIds: ['fam'],
      },
    ],
  },
  dismissalsQuery: { queryKey: ['duplicates', 'dismissals'], queryFn: async () => [] },
}));

const mockGetAccess = jest.mocked(getContactsAccess);
const mockRequestAccess = jest.mocked(requestContactsAccess);
const mockLoadContacts = jest.mocked(loadDeviceContacts);
const mockImported = jest.mocked(listImportedSourceIds);
const mockImport = jest.mocked(importCandidates);

async function renderScreen(networkId: string | undefined = 'fam') {
  // gcTime Infinity: no garbage-collection timers left running after the test.
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  await render(
    <QueryClientProvider client={client}>
      <ImportContactsScreen networkId={networkId} />
    </QueryClientProvider>,
  );
  return client;
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(useNetworks).mockReturnValue({
    data: [
      { id: 'fam', name: 'Family', color: 'green' },
      { id: 'work', name: 'Work', color: 'blue' },
    ],
  } as unknown as ReturnType<typeof useNetworks>);
  mockLoadContacts.mockResolvedValue([
    { id: 'c1', givenName: 'Ann', familyName: 'Adams', company: 'Acme' },
    { id: 'c2', givenName: 'Robert', familyName: 'Wenman' },
    { id: 'c3', givenName: 'Cal', familyName: 'Cole' },
    { id: 'c4', familyName: 'No first name' },
  ]);
  mockImported.mockResolvedValue(new Set(['c3']));
  mockImport.mockResolvedValue({
    imported: 1,
    failed: [],
    photosFailed: 0,
    birthdaysWithoutYear: 0,
  });
});

describe('ImportContactsScreen', () => {
  it('explains first, then asks for permission', async () => {
    mockGetAccess.mockResolvedValue({ state: 'undetermined' });
    mockRequestAccess.mockResolvedValue({ state: 'granted', limited: false });
    await renderScreen();

    expect(await screen.findByText('Add people from your contacts')).toBeOnTheScreen();
    expect(mockLoadContacts).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));

    expect(await screen.findByText('Ann Adams')).toBeOnTheScreen();
    expect(mockRequestAccess).toHaveBeenCalledTimes(1);
  });

  it('handles denied permission with a path to Settings', async () => {
    mockGetAccess.mockResolvedValue({ state: 'denied', canAskAgain: false });
    const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
    await renderScreen();

    expect(await screen.findByText('Contacts access is off')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: 'Open Settings' }));
    expect(openSettings).toHaveBeenCalled();

    await fireEvent.press(screen.getByRole('button', { name: 'Not now' }));
    expect(mockRouter.back).toHaveBeenCalled();
  });

  it('shows the denied screen when the person says no to the prompt', async () => {
    mockGetAccess.mockResolvedValue({ state: 'undetermined' });
    mockRequestAccess.mockResolvedValue({ state: 'denied', canAskAgain: true });
    await renderScreen();

    await fireEvent.press(await screen.findByRole('button', { name: 'Continue' }));

    expect(await screen.findByText('Contacts access is off')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeOnTheScreen();
  });

  it('lists contacts with their status and imports the selection into the chosen network', async () => {
    mockGetAccess.mockResolvedValue({ state: 'granted', limited: false });
    const client = await renderScreen();
    const invalidate = jest.spyOn(client, 'invalidateQueries');

    expect(await screen.findByText('Ann Adams')).toBeOnTheScreen();
    expect(screen.getByText('Already in KnowThem')).toBeOnTheScreen();
    expect(screen.getByText('Robert Wenman is already in Family.')).toBeOnTheScreen();
    expect(screen.queryByText('No first name')).toBeNull();
    expect(screen.getByRole('button', { name: 'Import 0' })).toBeDisabled();

    await fireEvent.press(screen.getByRole('button', { name: 'Select all' }));
    expect(screen.getByRole('button', { name: 'Import 1' })).toBeEnabled();

    await fireEvent.press(screen.getByRole('radio', { name: 'Work' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Import 1' }));

    expect(await screen.findByText('Imported 1 person')).toBeOnTheScreen();
    expect(mockImport).toHaveBeenCalledWith(
      [expect.objectContaining({ key: 'c1' })],
      expect.objectContaining({ networkId: 'work', attachPhoto: undefined }),
    );
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['persons'] });
    expect(
      screen.getByText('Skipped: 1 already in KnowThem, 1 possible duplicates.'),
    ).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
    expect(mockRouter.dismissTo).toHaveBeenCalledWith({
      pathname: '/network/[id]',
      params: { id: 'work' },
    });
  });

  it('imports a duplicate only when "Import anyway" is picked, and photos when asked', async () => {
    mockGetAccess.mockResolvedValue({ state: 'granted', limited: false });
    await renderScreen();

    await fireEvent.press(
      await screen.findByRole('radio', { name: 'Import anyway, Robert Wenman' }),
    );
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Include photos' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Import 1' }));

    await waitFor(() => expect(mockImport).toHaveBeenCalled());
    const [candidates, options] = mockImport.mock.calls[0]!;
    expect(candidates.map((c) => c.key)).toEqual(['c2']);
    expect(options.networkId).toBe('fam');
    expect(options.attachPhoto).toEqual(expect.any(Function));
  });

  it('searches the list', async () => {
    mockGetAccess.mockResolvedValue({ state: 'granted', limited: false });
    await renderScreen();

    await fireEvent.changeText(await screen.findByLabelText('Search contacts'), 'acme');

    expect(screen.getByText('Ann Adams')).toBeOnTheScreen();
    expect(screen.queryByText('Cal Cole')).toBeNull();
  });

  it('shows a hint when iOS shares only some contacts', async () => {
    mockGetAccess.mockResolvedValue({ state: 'granted', limited: true });
    await renderScreen();

    expect(
      await screen.findByText('KnowThem can only see the contacts you chose to share.'),
    ).toBeOnTheScreen();
  });

  it('offers a retry when contacts cannot be read', async () => {
    mockGetAccess.mockResolvedValue({ state: 'granted', limited: false });
    mockLoadContacts.mockRejectedValueOnce(new Error('native failure'));
    await renderScreen();

    expect(await screen.findByText("Couldn't read your contacts")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Ann Adams')).toBeOnTheScreen();
  });
});
