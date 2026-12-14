// Shared Firecrawl v2 client with direct HTTP + JSON-LD fallback for resilient job & career page extraction.

export interface FirecrawlSearchResult {
  url: string;
  title?: string;
  description?: string;
}

function htmlToReadableText(html: string): string {
  // Prefer structured schema.org JobPosting JSON-LD if embedded (Greenhouse, Lever, Workday, etc.)
  const ldBlocks: string[] = [];
  const ldRegex = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;
  while ((match = ldRegex.exec(html)) !== null) {
    const raw = match[1].trim();
    if (raw.includes('JobPosting') || raw.includes('title') || raw.includes('description')) {
      ldBlocks.push(raw);
    }
  }

  const stripped = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<\/(p|div|li|h1|h2|h3|h4|tr|br)\s*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  if (ldBlocks.length > 0) {
    return `${ldBlocks.join('\n\n')}\n\n${stripped}`.trim();
  }
  return stripped;
}

async function fetchDirectTextFallback(url: string, timeoutMs: number): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.min(timeoutMs, 10000));
  try {
    const res = await fetch(url, {
      method: 'GET',
      signal: controller.signal,
      redirect: 'follow',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
      },
    });
    if (!res.ok) return '';
    const contentType = res.headers.get('content-type') || '';
    const body = await res.text();
    if (contentType.includes('application/json') || contentType.includes('text/plain')) {
      return body.trim();
    }
    return htmlToReadableText(body);
  } catch {
    return '';
  } finally {
    clearTimeout(timer);
  }
}

export async function scrapeUrlMarkdown(
  rawUrl: string,
  firecrawlKey?: string,
  options?: { waitFor?: number; timeoutMs?: number; allowDirectFallback?: boolean }
): Promise<{ markdown: string; metadata?: Record<string, unknown>; errorStatus?: number; errorDetail?: string }> {
  const formattedUrl = rawUrl.trim();
  const waitFor = options?.waitFor ?? 2000;
  const timeoutMs = options?.timeoutMs ?? 15000;
  let errorStatus: number | undefined;
  let errorDetail: string | undefined;

  if (firecrawlKey) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const scrapeRes = await fetch('https://api.firecrawl.dev/v2/scrape', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${firecrawlKey}`,
          'Content-Type': 'application/json',
        },
        signal: controller.signal,
        body: JSON.stringify({
          url: formattedUrl,
          formats: ['markdown'],
          onlyMainContent: true,
          waitFor,
        }),
      });
      const data = await scrapeRes.json().catch(() => null);
      if (scrapeRes.ok) {
        const markdown = data?.data?.markdown || data?.markdown || '';
        if (markdown.trim().length > 80) {
          return { markdown, metadata: data?.data?.metadata || data?.metadata };
        }
      } else {
        errorStatus = scrapeRes.status;
        errorDetail = data?.error || `HTTP ${scrapeRes.status}`;
        console.warn(`Firecrawl v2 scrape failed (${scrapeRes.status}) for ${formattedUrl}:`, errorDetail);
      }
    } catch (err) {
      errorDetail = err instanceof Error ? err.message : 'Firecrawl request failed';
      console.warn('Firecrawl v2 scrape error:', errorDetail);
    } finally {
      clearTimeout(timeoutId);
    }
  }

  if (options?.allowDirectFallback !== false) {
    const fallbackText = await fetchDirectTextFallback(formattedUrl, timeoutMs);
    if (fallbackText.length > 120) {
      return { markdown: fallbackText };
    }
  }

  return { markdown: '', errorStatus, errorDetail };
}

export async function searchFirecrawl(
  query: string,
  firecrawlKey: string,
  limit = 6
): Promise<FirecrawlSearchResult[]> {
  try {
    const res = await fetch('https://api.firecrawl.dev/v2/search', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${firecrawlKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, sources: ['web'], limit }),
    });
    if (!res.ok) {
      console.warn('Firecrawl v2 search failed:', res.status, await res.text());
      return [];
    }
    const json = await res.json();
    const raw = Array.isArray(json.data) ? json.data : (json.data?.web ?? []);
    return raw
      .map((r: any) => ({ url: r.url, title: r.title, description: r.description }))
      .filter((r: FirecrawlSearchResult) => !!r.url);
  } catch (err) {
    console.error('Firecrawl v2 search error:', err);
    return [];
  }
}
