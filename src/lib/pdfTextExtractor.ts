import * as pdfjsLib from 'pdfjs-dist';
import mammoth from 'mammoth';

// Set up PDF.js worker
pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.4.168/pdf.worker.min.mjs`;

/**
 * Sanitizes text to collapse artificially spaced single letters (e.g. "E n g i n e e r e d" -> "Engineered")
 */
export function cleanSpacedText(text: string): string {
  if (!text) return '';

  // 1. Repair sequences of single letters separated by spaces (e.g. "E n g i n e e r e d")
  let sanitized = text.replace(/(?:\b[a-zA-Z]\s+){2,}\b[a-zA-Z]/g, (match) => {
    return match.replace(/\s+/g, '');
  });

  // 2. Repair single uppercase pairs (e.g. "R F" -> "RF", "A I" -> "AI")
  sanitized = sanitized.replace(/\b([A-Z])\s+([A-Z])\b/g, '$1$2');

  // 3. Clean up weird space-exclamation artifacts from OCR/parsers (e.g. "analysis ! quantification" -> "analysis & quantification")
  sanitized = sanitized.replace(/\s+!\s+/g, ' & ');

  return sanitized;
}

export const MAX_RESUME_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10MB

/**
 * Extracts raw text from PDF or DOCX file with smart X/Y coordinate-aware text concatenation
 */
export async function extractTextFromFile(file: File): Promise<string> {
  if (file.size > MAX_RESUME_FILE_SIZE_BYTES) {
    throw new Error('File is too large (max 10MB). Please upload a smaller resume file.');
  }

  const ext = file.name.split('.').pop()?.toLowerCase();

  // PDF extraction
  if (ext === 'pdf') {
    const arrayBuffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    const pages: string[] = [];

    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();

      let pageText = '';
      let lastX = -1;
      let lastY = -1;

      for (const item of content.items as any[]) {
        if (!item || typeof item.str !== 'string') continue;
        const str = item.str;
        if (!str) continue;

        const x = item.transform ? item.transform[4] : 0;
        const y = item.transform ? item.transform[5] : 0;

        if (lastY !== -1 && Math.abs(y - lastY) > 3) {
          // New line
          pageText += '\n' + str;
        } else if (lastX !== -1) {
          const deltaX = x - lastX;
          // If the next character is right next to the previous one (deltaX < 3.5), do NOT insert space
          if (deltaX >= 0 && deltaX < 3.5) {
            pageText += str;
          } else {
            pageText += (pageText.endsWith(' ') || pageText.endsWith('\n') ? '' : ' ') + str;
          }
        } else {
          pageText += str;
        }

        lastX = x + (item.width || (str.length * 5));
        lastY = y;
      }

      pages.push(pageText);
    }

    const rawResult = pages.join('\n\n');
    return cleanSpacedText(rawResult);
  }

  // DOCX extraction
  if (ext === 'docx' || ext === 'doc') {
    const arrayBuffer = await file.arrayBuffer();
    const result = await mammoth.extractRawText({ arrayBuffer });
    return cleanSpacedText(result.value || '');
  }

  // Fallback: plain text
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (e) => resolve(cleanSpacedText((e.target?.result as string) || ''));
    reader.onerror = () => resolve('');
    reader.readAsText(file);
  });
}
