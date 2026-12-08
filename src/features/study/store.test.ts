import { useStudyStore } from './store';

const card = (id: string) => ({
  id,
  prompt: 'job' as const,
  personId: id,
  question: '',
  answer: '',
  details: [],
});

beforeEach(() => useStudyStore.getState().clear());

describe('useStudyStore', () => {
  it('records one rating per card and advances', () => {
    const s = useStudyStore.getState();
    s.start({
      id: 's1',
      source: { type: 'all' },
      title: 'Everyone',
      cards: [card('a'), card('b')],
      startedAt: 't',
    });
    s.rate('a', 'knew');
    // A double tap on the same card is ignored.
    useStudyStore.getState().rate('a', 'didnt');
    useStudyStore.getState().rate('b', 'sortof');
    expect(useStudyStore.getState()).toMatchObject({
      index: 2,
      ratings: { a: 'knew', b: 'sortof' },
    });
  });

  it('starting again resets progress', () => {
    const s = useStudyStore.getState();
    s.start({ id: 's1', source: { type: 'all' }, title: 'x', cards: [card('a')], startedAt: 't' });
    s.rate('a', 'knew');
    s.markEnded();
    s.start({ id: 's2', source: { type: 'all' }, title: 'x', cards: [card('a')], startedAt: 't' });
    expect(useStudyStore.getState()).toMatchObject({ index: 0, ratings: {}, ended: false });
  });
});
