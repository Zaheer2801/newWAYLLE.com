import { describe, it, expect } from 'vitest';
import { cleanSpacedText, extractTextFromFile, MAX_RESUME_FILE_SIZE_BYTES } from './pdfTextExtractor';

describe('cleanSpacedText', () => {
  it('collapses letter-by-letter spaced words', () => {
    expect(cleanSpacedText('E n g i n e e r e d')).toBe('Engineered');
  });

  it('collapses spaced uppercase acronym pairs', () => {
    expect(cleanSpacedText('R F')).toBe('RF');
  });

  it('leaves normal text untouched', () => {
    expect(cleanSpacedText('Senior Software Engineer')).toBe('Senior Software Engineer');
  });

  it('handles empty input', () => {
    expect(cleanSpacedText('')).toBe('');
  });
});

describe('extractTextFromFile — size guard', () => {
  it('rejects a file larger than the max allowed size before attempting to parse it', async () => {
    const oversized = new File([new Uint8Array(MAX_RESUME_FILE_SIZE_BYTES + 1)], 'resume.pdf', { type: 'application/pdf' });
    await expect(extractTextFromFile(oversized)).rejects.toThrow(/too large/i);
  });
});
