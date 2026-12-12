import { parseExpiry } from './expiry.js';

describe('parseExpiry', () => {
  it('accepts MM/DD/YYYY as local midnight', () => {
    expect(parseExpiry('02/29/2028')).toEqual(new Date(2028, 1, 29));
  });

  it('rejects other formats and impossible dates', () => {
    for (const value of [
      '2/1/2028',
      '2028-02-01',
      '02/30/2028',
      '13/01/2028',
      '02/29/2027',
      '',
    ]) {
      expect(parseExpiry(value)).toBeNull();
    }
  });
});
