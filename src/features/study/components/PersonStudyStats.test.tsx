import { render, screen } from '@testing-library/react-native';

import type { PersonStudyStats as Stats } from '../history';
import { usePersonStudyStats } from '../hooks';
import { PersonStudyStats } from './PersonStudyStats';

jest.mock('../hooks', () => ({ usePersonStudyStats: jest.fn() }));

function state(data: Stats | undefined) {
  jest
    .mocked(usePersonStudyStats)
    .mockReturnValue({ data } as unknown as ReturnType<typeof usePersonStudyStats>);
}

describe('PersonStudyStats', () => {
  it('shows nothing until it has loaded', async () => {
    state(undefined);
    await render(<PersonStudyStats personId="ann" />);
    expect(screen.toJSON()).toBeNull();
  });

  it('says when someone was never studied', async () => {
    state({ lastReviewed: null, recent: [], trend: null });
    await render(<PersonStudyStats personId="ann" />);
    expect(screen.getByText('Not studied yet')).toBeOnTheScreen();
  });

  it('shows the last review, the latest ratings and the trend', async () => {
    state({
      lastReviewed: new Date().toISOString(),
      recent: ['didnt', 'sortof', 'knew', 'knew'],
      trend: 'improving',
    });
    await render(<PersonStudyStats personId="ann" />);
    expect(jest.mocked(usePersonStudyStats)).toHaveBeenCalledWith('ann');
    expect(screen.getByText('Last reviewed today')).toBeOnTheScreen();
    expect(
      screen.getByLabelText("Latest ratings, oldest first: Didn't know, Sort of, Knew it, Knew it"),
    ).toBeOnTheScreen();
    expect(screen.getByText('Getting better')).toBeOnTheScreen();
  });
});
