import { fireEvent, render, screen } from '@testing-library/react-native';

import { SegmentedControl } from './SegmentedControl';

const options = [
  { value: 'list', label: 'List' },
  { value: 'graph', label: 'Graph' },
] as const;

describe('SegmentedControl', () => {
  it('marks the selected segment', async () => {
    await render(
      <SegmentedControl
        options={options}
        value="graph"
        onChange={jest.fn()}
        accessibilityLabel="View"
      />,
    );
    expect(screen.getByRole('button', { name: 'Graph' })).toBeSelected();
    expect(screen.getByRole('button', { name: 'List' })).not.toBeSelected();
  });

  it('reports the pressed segment', async () => {
    const onChange = jest.fn();
    await render(
      <SegmentedControl
        options={options}
        value="list"
        onChange={onChange}
        accessibilityLabel="View"
      />,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Graph' }));
    expect(onChange).toHaveBeenCalledWith('graph');
  });
});
