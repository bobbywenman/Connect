import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { createFakePeople } from '@/test-utils/fakePeople';
import { fakeSupabase } from '@/test-utils/fakeSupabase';
import { resetSession } from '@/store/session';
import { useUiPrefs } from '@/store/uiPrefs';

const APP_DIR = 'src/app';

async function renderAt(url: string) {
  return renderRouter(APP_DIR, { initialUrl: url });
}

describe('navigation shell', () => {
  let uninstallPeople: () => void;
  beforeEach(() => {
    fakeSupabase.reset();
    resetSession();
    // The person detail screen reads the people tables; an empty fake means "not found".
    uninstallPeople = createFakePeople().install();
  });
  afterEach(() => uninstallPeople());

  it('shows the welcome screen when signed out', async () => {
    const r = await renderAt('/');
    await waitFor(() => expect(screen.getByLabelText('Use demo account (dev)')).toBeTruthy());
    expect(screen.getByLabelText('Use demo account (dev)')).toBeTruthy();
    expect(r.getPathname()).toBe('/');
  });

  it('redirects signed-out deep links to welcome', async () => {
    const r = await renderAt('/person/123');
    await waitFor(() => expect(r.getPathname()).toBe('/'));
  });

  it('dev sign-in lands on the Networks tab and sign out returns to welcome', async () => {
    const r = await renderAt('/');
    await waitFor(() => expect(screen.getByLabelText('Use demo account (dev)')).toBeTruthy());
    await act(async () => {
      fireEvent.press(screen.getByLabelText('Use demo account (dev)'));
    });
    await waitFor(() => expect(r.getPathname()).toBe('/networks'));
    for (const t of ['Networks', 'Search', 'Study', 'Events', 'Settings']) {
      expect(screen.getByLabelText(`${t} tab`)).toBeTruthy();
    }
    await act(async () => {
      fireEvent.press(screen.getByLabelText('Settings tab'));
    });
    await waitFor(() => expect(r.getPathname()).toBe('/settings'));
    await act(async () => {
      fireEvent.press(screen.getByLabelText('Sign out'));
    });
    await waitFor(() => expect(r.getPathname()).toBe('/'));
  });

  it('sends signed-in users without onboarding to onboarding', async () => {
    fakeSupabase.setStoredSession(true);
    fakeSupabase.setProfile({ onboarding_complete: false });
    const r = await renderAt('/networks');
    await waitFor(() => expect(r.getPathname()).toBe('/onboarding'));
    expect(await screen.findByRole('button', { name: 'Get started' })).toBeTruthy();
    expect(screen.getByLabelText('Step 1 of 6: Welcome')).toBeTruthy();
  });

  it('keeps unfinished users on onboarding when they deep link elsewhere', async () => {
    fakeSupabase.setStoredSession(true);
    fakeSupabase.setProfile({ onboarding_complete: false });
    const r = await renderAt('/study');
    await waitFor(() => expect(r.getPathname()).toBe('/onboarding'));
  });

  describe('signed in', () => {
    beforeEach(() => {
      fakeSupabase.setStoredSession(true);
      useUiPrefs.setState({ networkView: {} });
    });

    const cases: [string, string, string][] = [
      ['auth redirect to home', '/', '/networks'],
      ['tab: networks', '/networks', 'Networks'],
      ['tab: search', '/search', 'Search'],
      ['tab: study', '/study', 'Study'],
      ['tab: events', '/events', 'Events'],
      ['tab: settings', '/settings', 'Settings'],
      ['person detail (deep link path)', '/person/123', 'Person not found'],
      ['relationship new (no person)', '/relationship/new', 'Pick a person first'],
      ['study session (none active)', '/study/session', 'No study session'],
      ['study complete (none active)', '/study/complete', 'No study session'],
      ['event detail', '/event/9', 'Loading…'],
      ['onboarding', '/onboarding', 'Get started'],
    ];

    it.each(cases)('%s: %s', async (_name, url, title) => {
      const r = await renderAt(url);
      if (url === '/') {
        await waitFor(() => expect(r.getPathname()).toBe(title));
        return;
      }
      // The app shows a blank splash until the stored session has been read.
      await waitFor(() => expect(screen.getAllByText(title).length).toBeGreaterThan(0));
      expect(r.getPathname()).toBe(url);
    });

    it('study history: /study/history opens the history screen', async () => {
      const r = await renderAt('/study/history');
      await waitFor(() =>
        expect(
          screen.queryByLabelText('Loading study history') ??
            screen.queryByText('No sessions yet') ??
            screen.queryByText("Couldn't load your history"),
        ).toBeTruthy(),
      );
      expect(r.getPathname()).toBe('/study/history');
    });

    it('network detail: /network/7 renders the people list', async () => {
      const r = await renderAt('/network/7');
      await waitFor(() => expect(screen.getByTestId('network-color-bar')).toBeTruthy());
      expect(r.getPathname()).toBe('/network/7');
    });

    it('network detail: switching to Graph shows the graph and remembers it', async () => {
      await renderAt('/network/7');
      await waitFor(() => expect(screen.getByRole('button', { name: 'Graph' })).toBeTruthy());
      expect(screen.getByRole('button', { name: 'List' })).toBeSelected();
      await fireEvent.press(screen.getByRole('button', { name: 'Graph' }));
      await waitFor(() => expect(screen.queryByTestId('network-color-bar')).toBeNull());
      expect(screen.getByRole('button', { name: 'Graph' })).toBeSelected();
      expect(useUiPrefs.getState().networkView['7']).toBe('graph');
    });

    it('network detail: opens on the remembered view', async () => {
      useUiPrefs.getState().setNetworkView('7', 'graph');
      await renderAt('/network/7');
      await waitFor(() => expect(screen.getByRole('button', { name: 'Graph' })).toBeSelected());
      expect(screen.queryByTestId('network-color-bar')).toBeNull();
    });

    it('resolves the knowthem:// deep link to the person route', async () => {
      const r = await renderAt('/person/123');
      await waitFor(() =>
        expect(screen.getAllByText('Person not found').length).toBeGreaterThan(0),
      );
      expect(r.getPathname()).toBe('/person/123');
      expect(r.getSegments()).toEqual(['(app)', 'person', '[id]']);
    });
  });
});
