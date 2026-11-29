import { describe, expect, it } from 'vitest';
import { thirstFromVitae, vitaeMax } from './thirst';

describe('thirstFromVitae', () => {
  it.each([
    [12, 12, 0], [10, 12, 0], [9, 12, 1], [7, 12, 2], [4, 12, 3], [2, 12, 4], [1, 25, 4], [0, 12, 5],
  ])('(%s, %s) -> %s', (vitae, max, expected) => {
    expect(thirstFromVitae(vitae, max)).toBe(expected);
  });

  it.each([
    [15, 12, 0], [-3, 12, 5], [5, 0, 5], [null, 8, 5],
  ])('hors bornes (%s, %s) -> %s', (vitae, max, expected) => {
    expect(thirstFromVitae(vitae, max)).toBe(expected);
  });
});

describe('vitaeMax', () => {
  it.each([[1, 5], [2, 8], [3, 12], [4, 18], [5, 25], [10, 25], [0, 5], [undefined, 5], [NaN, 5], [null, 5]])(
    'Puissance %s -> %s', (potency, expected) => {
      expect(vitaeMax(potency)).toBe(expected);
    });
});
