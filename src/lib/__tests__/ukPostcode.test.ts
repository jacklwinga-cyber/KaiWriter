import { describe, expect, it } from 'vitest';
import { fixUkPostcode } from '../ukPostcode';

describe('UK postcode at the end of an address', () => {
  it('leaves correct postcodes, and addresses without one, alone', () => {
    for (const ok of ['', '4 Quay Street\nBristol BS1 4DB', '10 Downing Street, London SW1A 2AA', 'Southampton SO14 3AB', 'M1 1AE', 'Bolton', 'Hove', '12 High Street, Leeds', 'EC1A 1BB.']) expect(fixUkPostcode(ok), ok).toBeNull();
  });
  it('puts in capitals and the space', () => {
    expect(fixUkPostcode('4 Quay Street\nBristol bs14db')).toEqual({ postcode: 'BS1 4DB', address: '4 Quay Street\nBristol BS1 4DB' });
    expect(fixUkPostcode('London, sw1a2aa')?.address).toBe('London, SW1A 2AA');
    expect(fixUkPostcode('Manchester M1  1AE')?.postcode).toBe('M1 1AE');
  });
  it('swaps the letter O for a zero only where it can only be a zero', () => {
    expect(fixUkPostcode('Bristol BS1 ODB')?.postcode).toBe('BS1 0DB');
    expect(fixUkPostcode('Leeds LSO 1AB')).toBeNull(); // the district could be LS0 or LS10: left to the owner
    expect(fixUkPostcode('Leeds LS1O 1AB')).toBeNull(); // LS1O is not a district
    expect(fixUkPostcode('Southampton so14 3ab')?.postcode).toBe('SO14 3AB');
  });
  it('keeps what follows the postcode', () => {
    expect(fixUkPostcode('Bristol bs1 4db.\n')?.address).toBe('Bristol BS1 4DB.\n');
  });
});
