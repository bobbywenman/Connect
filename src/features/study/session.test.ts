import type { StudyCard } from './deck';
import {
  countRatings,
  lowConfidenceCards,
  percentKnew,
  progressLabel,
  responseTime,
} from './session';

const card = (id: string): StudyCard => ({
  id,
  prompt: 'job',
  personId: id,
  question: '',
  answer: '',
  details: [],
});

describe('progressLabel', () => {
  it('counts from 1 and clamps to the deck', () => {
    expect(progressLabel(0, 12)).toBe('Card 1 of 12');
    expect(progressLabel(2, 12)).toBe('Card 3 of 12');
    expect(progressLabel(12, 12)).toBe('Card 12 of 12');
    expect(progressLabel(-1, 3)).toBe('Card 1 of 3');
  });
});

describe('responseTime', () => {
  it('is whole, non-negative milliseconds', () => {
    expect(responseTime(1000, 2500.4)).toBe(1500);
    expect(responseTime(2000, 1000)).toBe(0);
  });
});

describe('countRatings / percentKnew', () => {
  it('counts each rating', () => {
    const counts = countRatings({ a: 'knew', b: 'knew', c: 'sortof', d: 'didnt' });
    expect(counts).toEqual({ knew: 2, sortof: 1, didnt: 1 });
    expect(percentKnew(counts)).toBe(50);
  });

  it('handles nothing rated', () => {
    expect(countRatings({})).toEqual({ knew: 0, sortof: 0, didnt: 0 });
    expect(percentKnew({ knew: 0, sortof: 0, didnt: 0 })).toBe(0);
  });
});

describe('lowConfidenceCards', () => {
  it('keeps only "sort of" and "didn\'t know", in deck order', () => {
    const cards = [card('a'), card('b'), card('c'), card('d')];
    expect(
      lowConfidenceCards(cards, { a: 'didnt', b: 'knew', d: 'sortof' }).map((c) => c.id),
    ).toEqual(['a', 'd']);
  });
});
