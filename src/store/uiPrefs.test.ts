import { useUiPrefs } from './uiPrefs';

describe('uiPrefs network view', () => {
  beforeEach(() => useUiPrefs.setState({ networkView: {} }));

  it('defaults to the list and remembers the choice per network', () => {
    expect(useUiPrefs.getState().networkView.n1 ?? 'list').toBe('list');
    useUiPrefs.getState().setNetworkView('n1', 'graph');
    expect(useUiPrefs.getState().networkView).toEqual({ n1: 'graph' });
    expect(useUiPrefs.getState().networkView.n2 ?? 'list').toBe('list');
  });
});
