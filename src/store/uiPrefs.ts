import { create } from 'zustand';

export type NetworkView = 'list' | 'graph';

/**
 * Pattern for small client-only UI preferences: a zustand store with plain
 * values and setters. Not persisted yet (add zustand's `persist` middleware if needed).
 */
interface UiPrefsState {
  lastNetworkId: string | null;
  setLastNetworkId: (id: string | null) => void;
  /** List or Graph, per network id; missing means 'list'. */
  networkView: Record<string, NetworkView>;
  setNetworkView: (networkId: string, view: NetworkView) => void;
}

export const useUiPrefs = create<UiPrefsState>()((set) => ({
  lastNetworkId: null,
  setLastNetworkId: (lastNetworkId) => set({ lastNetworkId }),
  networkView: {},
  setNetworkView: (networkId, view) =>
    set((state) => ({ networkView: { ...state.networkView, [networkId]: view } })),
}));
