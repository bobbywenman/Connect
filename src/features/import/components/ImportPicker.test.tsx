import { fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';

import { contactToCandidate } from '../contactMapping';
import { buildReviewRows, candidatesToImport } from '../review';
import { ImportPicker } from './ImportPicker';

const networks = [{ id: 'fam', name: 'Family', color: 'green' }] as never[];

const rows = buildReviewRows({
  candidates: Array.from({ length: 500 }, (_, i) =>
    contactToCandidate({ id: `c${i}`, givenName: `Person${i}`, familyName: `Last${i}` })!,
  ),
  existing: [],
  dismissals: [],
  importedIds: new Set(),
  networkId: 'fam',
  networkNames: new Map([['fam', 'Family']]),
});

function Harness() {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  return (
    <ImportPicker
      rows={rows}
      selected={selected}
      onSelectedChange={setSelected}
      networks={networks}
      targetNetworkId="fam"
      onTargetChange={jest.fn()}
      onCreateNetwork={jest.fn()}
      includePhotos={false}
      onIncludePhotosChange={jest.fn()}
      importCount={candidatesToImport(rows, selected).length}
      onImport={jest.fn()}
    />
  );
}

describe('ImportPicker with a large address book', () => {
  it('selects all 500, toggles one off, and clears', async () => {
    await render(<Harness />);

    expect(screen.getByText('500 to choose from')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Select all' }));
    expect(screen.getByRole('button', { name: 'Import 500' })).toBeEnabled();

    const first = screen.getAllByRole('checkbox', { checked: true })[0]!;
    await fireEvent.press(first);
    expect(screen.getByRole('button', { name: 'Import 499' })).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Clear' }));
    expect(screen.getByRole('button', { name: 'Import 0' })).toBeDisabled();
  });
});
