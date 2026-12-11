import { describe, expect, it } from 'vitest';
import { fileNameOf } from './http.service';

describe('fileNameOf (Content-Disposition)', () => {
  it('prefers the UTF-8 name', () => {
    expect(fileNameOf(`inline; filename="Resume.pdf"; filename*=UTF-8''Ravi%20Kumar%20Resume.pdf`)).toBe('Ravi Kumar Resume.pdf');
  });
  it('reads a plain name', () => {
    expect(fileNameOf('inline; filename="PAN.jpg"')).toBe('PAN.jpg');
    expect(fileNameOf('inline; filename=PAN.jpg')).toBe('PAN.jpg');
  });
  it('handles a missing header', () => {
    expect(fileNameOf(null)).toBeNull();
    expect(fileNameOf('inline')).toBeNull();
  });
});
