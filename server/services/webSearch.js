async function searchWithTavily(query) {
  const apiKey = process.env.TAVILY_API_KEY;
  if (!apiKey) return null;

  const response = await fetch('https://api.tavily.com/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      api_key: apiKey,
      query,
      search_depth: 'basic',
      max_results: 5,
    }),
    signal: AbortSignal.timeout(8000),
  });

  if (!response.ok) {
    throw new Error(`Tavily search failed (${response.status})`);
  }

  const data = await response.json();
  return (data.results || []).slice(0, 5).map((item) => ({
    title: item.title || 'Web Result',
    url: item.url || '',
    snippet: (item.content || '').slice(0, 350),
    source: 'Tavily Web Search',
  }));
}

async function searchWithSerper(query) {
  const apiKey = process.env.SERPER_API_KEY;
  if (!apiKey) return null;

  const response = await fetch('https://google.serper.dev/search', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-API-KEY': apiKey,
    },
    body: JSON.stringify({ q: query, num: 5 }),
    signal: AbortSignal.timeout(8000),
  });

  if (!response.ok) {
    throw new Error(`Serper search failed (${response.status})`);
  }

  const data = await response.json();
  return (data.organic || []).slice(0, 5).map((item) => ({
    title: item.title || 'Web Result',
    url: item.link || '',
    snippet: (item.snippet || '').slice(0, 350),
    source: 'Google Search (Serper)',
  }));
}

function decodeHtmlEntities(str = '') {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/<[^>]+>/g, '');
}

async function searchWithDuckDuckGo(query) {
  const url = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`;
  const response = await fetch(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (compatible; NexaAI/1.0)',
    },
    signal: AbortSignal.timeout(8000),
  });

  if (!response.ok) return [];
  const html = await response.text();
  const results = [];

  const linkRegex = /<a[^>]+class="result__a"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
  const snippetRegex = /<a[^>]+class="result__snippet"[^>]*>([\s\S]*?)<\/a>/gi;

  const links = [...html.matchAll(linkRegex)];
  const snippets = [...html.matchAll(snippetRegex)];

  for (let i = 0; i < Math.min(links.length, 5); i += 1) {
    let rawHref = links[i][1] || '';
    if (rawHref.includes('uddg=')) {
      try {
        const parsed = new URL(rawHref, 'https://duckduckgo.com');
        rawHref = parsed.searchParams.get('uddg') || rawHref;
      } catch {
        // ignore URL parse failure
      }
    }
    const title = decodeHtmlEntities(links[i][2]).trim();
    const snippet = snippets[i] ? decodeHtmlEntities(snippets[i][1]).trim() : '';

    if (title && rawHref.startsWith('http')) {
      results.push({
        title,
        url: rawHref,
        snippet: snippet.slice(0, 350),
        source: 'DuckDuckGo Web Search',
      });
    }
  }

  return results;
}

async function searchWithWikipedia(query) {
  const url = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
    query
  )}&format=json&srlimit=3`;
  const response = await fetch(url, { signal: AbortSignal.timeout(6000) });
  if (!response.ok) return [];
  const data = await response.json();
  const items = data?.query?.search || [];
  return items.map((item) => ({
    title: item.title,
    url: `https://en.wikipedia.org/wiki/${encodeURIComponent(item.title.replace(/ /g, '_'))}`,
    snippet: decodeHtmlEntities(item.snippet || '').slice(0, 350),
    source: 'Wikipedia',
  }));
}

async function performWebSearch(query) {
  if (!query || !query.trim()) return [];

  try {
    if (process.env.TAVILY_API_KEY) {
      const tavilyResults = await searchWithTavily(query);
      if (tavilyResults && tavilyResults.length > 0) return tavilyResults;
    }

    if (process.env.SERPER_API_KEY) {
      const serperResults = await searchWithSerper(query);
      if (serperResults && serperResults.length > 0) return serperResults;
    }

    const ddgResults = await searchWithDuckDuckGo(query);
    if (ddgResults.length > 0) return ddgResults;

    return await searchWithWikipedia(query);
  } catch (err) {
    console.warn('[WebSearch] Search fallback warning:', err.message);
    try {
      return await searchWithWikipedia(query);
    } catch {
      return [];
    }
  }
}

module.exports = { performWebSearch };
