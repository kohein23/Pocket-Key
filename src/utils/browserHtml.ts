function escapeHtmlAttr(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Prepares externally fetched HTML for rendering inside a sandboxed srcDoc iframe
 * with proper relative asset resolution, mobile width fitting, and click interception.
 */
export function prepareProxiedHtml(rawHtml: string, finalUrl: string): string {
  let html = rawHtml
    .replace(/<meta[^>]+http-equiv=["']?(?:content-security-policy|x-frame-options)["']?[^>]*>/gi, '')
    .replace(/<base\b[^>]*>/gi, '');

  const safeBaseHref = escapeHtmlAttr(finalUrl);
  const serializedUrl = JSON.stringify(finalUrl).replace(/</g, '\\u003c');

  const injectedHead = `
<base href="${safeBaseHref}" target="_self" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=2.0" />
<style id="pocketkey-fit">
  html, body { max-width: 100vw !important; overflow-x: hidden !important; -webkit-text-size-adjust: 100%; }
  img, video, svg, table { max-width: 100% !important; height: auto; }
  pre, code { white-space: pre-wrap !important; word-break: break-word !important; }
</style>
<script>
(function(){
  var CURRENT_URL = ${serializedUrl};
  function unwrapUrl(raw) {
    try {
      var u = new URL(raw, CURRENT_URL);
      if ((u.hostname === 'duckduckgo.com' || u.hostname.endsWith('.duckduckgo.com')) && u.pathname.indexOf('/l/') === 0) {
        var target = u.searchParams.get('uddg');
        if (target && /^https?:\\/\\//i.test(target)) return target;
      }
      return u.toString();
    } catch (e) { return ''; }
  }
  function notifyLoaded() {
    try {
      window.parent.postMessage({ type: 'pocketkey-loaded', url: CURRENT_URL, title: document.title || CURRENT_URL }, '*');
    } catch (e) {}
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', notifyLoaded);
  } else {
    notifyLoaded();
  }
  document.addEventListener('click', function(ev) {
    var el = ev.target;
    while (el && el.tagName !== 'A') el = el.parentElement;
    if (!el) return;
    var href = el.getAttribute('href');
    if (!href || href.charAt(0) === '#' || /^javascript:/i.test(href) || /^mailto:/i.test(href) || /^tel:/i.test(href)) return;
    var resolved = unwrapUrl(href);
    if (/^https?:\\/\\//i.test(resolved)) {
      ev.preventDefault();
      window.parent.postMessage({ type: 'pocketkey-nav', url: resolved }, '*');
    }
  }, true);
  document.addEventListener('submit', function(ev) {
    var form = ev.target;
    if (!form || form.tagName !== 'FORM') return;
    var method = (form.getAttribute('method') || 'GET').toUpperCase();
    if (method !== 'GET') return;
    var action = form.getAttribute('action') || CURRENT_URL;
    try {
      var target = new URL(action, CURRENT_URL);
      var fd = new FormData(form);
      fd.forEach(function(val, key) {
        if (typeof val === 'string') target.searchParams.set(key, val);
      });
      if (/^https?:\\/\\//i.test(target.toString())) {
        ev.preventDefault();
        window.parent.postMessage({ type: 'pocketkey-nav', url: target.toString() }, '*');
      }
    } catch (e) {}
  }, true);
})();
</script>`;

  if (/<head\b[^>]*>/i.test(html)) {
    return html.replace(/<head\b[^>]*>/i, (match) => `${match}${injectedHead}`);
  }
  if (/<html\b[^>]*>/i.test(html)) {
    return html.replace(/<html\b[^>]*>/i, (match) => `${match}<head>${injectedHead}</head>`);
  }
  return `<!doctype html><html><head>${injectedHead}</head><body>${html}</body></html>`;
}

/**
 * Fetches live HTML for a target URL:
 * 1. Tries PocketKey's own Express proxy (/api/browser/proxy) with credentials included
 *    (so Cloud Run / authenticated hosts work on mobile phones!).
 * 2. If hosted statically (Netlify, Vercel, GitHub Pages, Firebase Hosting) where
 *    /api/browser/proxy does not exist, automatically falls back to CORS-enabled public
 *    web gateways and injects our mobile frame script client-side.
 */
export async function fetchWebPageHtml(
  targetUrl: string,
  signal?: AbortSignal
): Promise<{ html: string; via: 'server' | 'public' }> {
  // Attempt 1: Own backend proxy (verified via X-PocketKey-Proxy header)
  try {
    const serverRes = await fetch(
      `/api/browser/proxy?url=${encodeURIComponent(targetUrl)}`,
      {
        credentials: 'include',
        signal,
      }
    );
    if (serverRes.headers.get('X-PocketKey-Proxy') === '1') {
      const html = await serverRes.text();
      if (html.trim().length > 0) {
        return { html, via: 'server' };
      }
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err;
    // Backend unavailable — proceed to static-host public fallbacks
  }

  // Attempt 2: Public CORS web gateways (enables full browsing even on static hosts!)
  const publicGateways = [
    (u: string) => `https://api.allorigins.win/raw?url=${encodeURIComponent(u)}`,
    (u: string) => `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(u)}`,
    (u: string) => `https://corsproxy.io/?url=${encodeURIComponent(u)}`,
  ];

  for (const buildGateway of publicGateways) {
    try {
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 9000);
      const onParentAbort = () => controller.abort();
      signal?.addEventListener('abort', onParentAbort, { once: true });

      const res = await fetch(buildGateway(targetUrl), { signal: controller.signal });
      window.clearTimeout(timeoutId);
      signal?.removeEventListener('abort', onParentAbort);

      if (!res.ok) continue;
      const text = await res.text();
      if (!text || text.trim().length < 20) continue;

      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      if (contentType.includes('text/plain') && !/<html|<body|<div/i.test(text)) {
        const preHtml = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;padding:12px;background:#0c0d12;color:#e2e8f0;font-family:monospace;font-size:12px;white-space:pre-wrap;word-break:break-word;}</style></head><body>${escapeHtmlAttr(text.slice(0, 150000))}</body></html>`;
        return { html: preHtml, via: 'public' };
      }

      return { html: prepareProxiedHtml(text, targetUrl), via: 'public' };
    } catch (err) {
      if (signal?.aborted) throw err;
    }
  }

  throw new Error('Unable to load page directly.');
}

interface ClientReaderResult {
  title: string;
  content: string;
  sources: Array<{ title: string; uri: string }>;
  isUrl: boolean;
}

/**
 * Static-host friendly Reader & Search fallback when /api/browser/search is not running.
 * Uses Wikipedia CORS API (EN & MM) for searches and Jina Reader (r.jina.ai) for any URL.
 */
export async function fetchClientReaderFallback(
  query: string,
  isSearch: boolean
): Promise<ClientReaderResult> {
  if (!isSearch) {
    // Jina Reader supports CORS (*) and returns clean readable markdown for almost any URL
    const cleanTarget = query.replace(/^https?:\/\//i, '');
    const res = await fetch(`https://r.jina.ai/http://${cleanTarget}`, {
      headers: { Accept: 'text/plain' },
    });
    if (!res.ok) {
      throw new Error('Unable to load reader view.');
    }
    const raw = (await res.text()).trim();
    const titleMatch = raw.match(/^Title:\s*(.+)$/m);
    const title = titleMatch?.[1]?.trim() || query;
    const bodyStart = raw.indexOf('Markdown Content:');
    const body = (bodyStart >= 0 ? raw.slice(bodyStart + 17) : raw)
      .replace(/!\[[^\]]*\]\([^)]+\)/g, '')
      .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '$1')
      .trim()
      .slice(0, 6500);

    return {
      title,
      content: body || 'No readable text extracted.',
      sources: [{ title, uri: query }],
      isUrl: true,
    };
  }

  // Search query: detect Myanmar script to search my.wikipedia.org first, else en.wikipedia.org
  const hasMyanmar = /[\u1000-\u109F]/.test(query);
  const wikiHost = hasMyanmar ? 'my.wikipedia.org' : 'en.wikipedia.org';

  const searchRes = await fetch(
    `https://${wikiHost}/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
      query
    )}&srlimit=6&utf8=1&format=json&origin=*`
  );
  if (!searchRes.ok) {
    throw new Error('Search unavailable.');
  }

  const data = (await searchRes.json()) as {
    query?: {
      search?: Array<{ title: string; snippet: string; pageid: number }>;
    };
  };

  const results = data.query?.search ?? [];
  if (results.length === 0) {
    return {
      title: query,
      content: 'No direct results found. Tap Open in Chrome to search externally.',
      sources: [
        {
          title: `DuckDuckGo: ${query}`,
          uri: `https://duckduckgo.com/?q=${encodeURIComponent(query)}`,
        },
      ],
      isUrl: false,
    };
  }

  const lines = results.map((r) => {
    const cleanSnippet = r.snippet
      .replace(/<[^>]+>/g, '')
      .replace(/&quot;/g, '"')
      .replace(/&amp;/g, '&')
      .replace(/&#39;/g, "'");
    return `**${r.title}**\n- ${cleanSnippet}`;
  });

  const sources = results.map((r) => ({
    title: r.title,
    uri: `https://${wikiHost.replace('.wikipedia.org', '.m.wikipedia.org')}/wiki/${encodeURIComponent(
      r.title.replace(/ /g, '_')
    )}`,
  }));

  return {
    title: query,
    content: lines.join('\n\n'),
    sources,
    isUrl: false,
  };
}
