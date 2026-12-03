import 'dotenv/config';
import dns from 'dns';
import http from 'http';
import net from 'net';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_NAME = 'gemini-4-hydrogen';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function formatApiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('GEMINI_API_KEY')) {
    return { status: 500, message: 'API key is not configured. Please check Settings > Secrets.' };
  }
  if (raw.includes('403') || raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID')) {
    return { status: 403, message: 'Invalid or unauthorized Gemini API key. Please check Settings > Secrets.' };
  }
  if (raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED')) {
    return { status: 429, message: 'Rate limit reached. Please wait a moment and try again.' };
  }
  return { status: 500, message: raw || 'Failed to reach AI service.' };
}

interface IncomingMessage {
  role: 'user' | 'model';
  text: string;
}

interface GroundingChunkWeb {
  uri?: string;
  title?: string;
}

interface GroundingChunk {
  web?: GroundingChunkWeb;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Streaming AI Chat endpoint
  app.post('/api/ai/chat', async (req, res) => {
    try {
      const { messages } = req.body as { messages?: IncomingMessage[] };
      if (!Array.isArray(messages) || messages.length === 0) {
        res.status(400).json({ error: 'Messages array is required.' });
        return;
      }

      const ai = getAiClient();

      const contents = messages
        .filter((m) => m && typeof m.text === 'string' && m.text.trim().length > 0)
        .slice(-20)
        .map((m) => ({
          role: m.role === 'model' ? 'model' : 'user',
          parts: [{ text: m.text }],
        }));

      if (contents.length === 0) {
        res.status(400).json({ error: 'At least one non-empty message is required.' });
        return;
      }

      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders?.();

      const stream = await ai.models.generateContentStream({
        model: MODEL_NAME,
        contents,
        config: {
          systemInstruction:
            'You are PocketKey AI, a fast, helpful mobile assistant built into a compact QWERTY pocket phone. Reply clearly and concisely so answers read effortlessly on a compact mobile screen. Match the user language automatically (e.g. respond in natural Burmese when asked in Burmese, or English when asked in English). Use clean short paragraphs or simple bullet points without excessive markdown clutter.',
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.LOW,
          },
        },
      });

      for await (const chunk of stream) {
        const text = chunk.text;
        if (text) {
          res.write(`data: ${JSON.stringify({ text })}\n\n`);
        }
      }

      res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
      res.end();
    } catch (err) {
      const formatted = formatApiError(err);
      if (res.headersSent) {
        res.write(`data: ${JSON.stringify({ error: formatted.message })}\n\n`);
        res.end();
      } else {
        res.status(formatted.status).json({ error: formatted.message });
      }
    }
  });

  // Live Grounded Web Browser Search & URL Reader endpoint
  app.post('/api/browser/search', async (req, res) => {
    try {
      const { query, mode } = req.body as { query?: string; mode?: 'search' | 'url' };
      const cleaned = typeof query === 'string' ? query.trim() : '';
      if (!cleaned) {
        res.status(400).json({ error: 'Search query or URL is required.' });
        return;
      }

      const ai = getAiClient();
      const isUrlMode = mode === 'url' || /^https?:\/\//i.test(cleaned);

      const prompt = isUrlMode
        ? `Fetch and present a clean, well-structured mobile reader view of this web page: ${cleaned}. Start with a concise headline on the first line prefixed with "TITLE: ", followed by key takeaways and readable sections.`
        : `Search the live web for: "${cleaned}". Present a clean, up-to-date mobile browser summary. Start with a concise headline on the first line prefixed with "TITLE: ", followed by clear factual paragraphs and bullet points. Reply in the same language as the query.`;

      const tools = isUrlMode ? [{ urlContext: {} }, { googleSearch: {} }] : [{ googleSearch: {} }];

      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: prompt,
        config: {
          tools,
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.LOW,
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      let title = cleaned;
      let content = rawText;

      const lines = rawText.split('\n');
      if (lines[0]?.toUpperCase().startsWith('TITLE:')) {
        title = lines[0].slice(6).trim() || cleaned;
        content = lines.slice(1).join('\n').trim();
      }

      const rawChunks = (response.candidates?.[0]?.groundingMetadata?.groundingChunks ??
        []) as GroundingChunk[];

      const seen = new Set<string>();
      const sources: Array<{ title: string; uri: string }> = [];
      for (const chunk of rawChunks) {
        const uri = chunk.web?.uri;
        if (uri && !seen.has(uri)) {
          seen.add(uri);
          sources.push({
            title: chunk.web?.title || uri.replace(/^https?:\/\/(www\.)?/, '').split('/')[0],
            uri,
          });
        }
      }

      res.json({
        title,
        content: content || 'No readable summary returned for this query.',
        sources: sources.slice(0, 8),
        query: cleaned,
        isUrl: isUrlMode,
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  function isPrivateOrReservedIp(ip: string): boolean {
    const clean = ip.toLowerCase().trim();
    if (clean.startsWith('::ffff:')) {
      return isPrivateOrReservedIp(clean.slice(7));
    }

    const version = net.isIP(clean);
    if (version === 4) {
      const parts = clean.split('.').map(Number);
      if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
      const [a, b] = parts;
      if (a === 0 || a === 10 || a === 127) return true;
      if (a === 169 && b === 254) return true;
      if (a === 172 && b >= 16 && b <= 31) return true;
      if (a === 192 && b === 168) return true;
      if (a === 100 && b >= 64 && b <= 127) return true;
      if (a >= 224) return true;
      return false;
    }

    if (version === 6) {
      if (clean === '::' || clean === '::1') return true;
      if (clean.startsWith('fc') || clean.startsWith('fd')) return true;
      if (clean.startsWith('fe8') || clean.startsWith('fe9') || clean.startsWith('fea') || clean.startsWith('feb')) {
        return true;
      }
      if (clean.startsWith('ff')) return true;
      return false;
    }

    return true;
  }

  async function validatePublicWebUrl(raw: string): Promise<URL> {
    let parsed: URL;
    try {
      parsed = new URL(raw);
    } catch {
      throw new Error('Invalid website URL.');
    }

    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new Error('Only http and https URLs are supported.');
    }
    if (parsed.username || parsed.password) {
      throw new Error('URLs with embedded credentials are not allowed.');
    }

    const host = parsed.hostname.toLowerCase();
    if (
      !host ||
      host === 'localhost' ||
      host.endsWith('.localhost') ||
      host.endsWith('.local') ||
      host.endsWith('.internal')
    ) {
      throw new Error('Local or internal addresses cannot be browsed.');
    }

    if (net.isIP(host)) {
      if (isPrivateOrReservedIp(host)) {
        throw new Error('Private IP addresses cannot be browsed.');
      }
      return parsed;
    }

    const records = await dns.promises.lookup(host, { all: true });
    if (!records.length || records.some((rec) => isPrivateOrReservedIp(rec.address))) {
      throw new Error('Target host resolves to a restricted network address.');
    }
    return parsed;
  }

  function escapeHtmlAttr(str: string): string {
    return str
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function renderProxyErrorHtml(message: string, targetUrl?: string): string {
    const safeMsg = escapeHtmlAttr(message);
    const safeUrl = targetUrl ? escapeHtmlAttr(targetUrl) : '';
    return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<style>
  body { margin: 0; padding: 24px 16px; background: #0c0d12; color: #e5e7eb; font-family: -apple-system, BlinkMacSystemFont, 'Noto Sans Myanmar', sans-serif; }
  .card { background: #161822; border: 1px solid rgba(255,255,255,0.1); border-radius: 14px; padding: 16px; }
  h3 { margin: 0 0 8px; font-size: 15px; color: #fda4af; }
  p { margin: 0 0 12px; font-size: 13px; line-height: 1.5; color: #cbd5e1; }
  a { display: inline-block; padding: 8px 12px; border-radius: 8px; background: #2563eb; color: #fff; text-decoration: none; font-size: 12px; font-weight: 600; }
</style>
</head>
<body>
  <div class="card">
    <h3>Unable to load page</h3>
    <p>${safeMsg}</p>
    ${safeUrl ? `<a href="${safeUrl}" target="_blank" rel="noopener noreferrer">Open in Chrome</a>` : ''}
  </div>
</body>
</html>`;
  }

  // Real Mobile Web Browser Proxy (sandboxed opaque origin + SSRF validation)
  app.get('/api/browser/proxy', async (req, res) => {
    res.setHeader('Content-Security-Policy', 'sandbox allow-scripts allow-forms allow-popups');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-PocketKey-Proxy', '1');
    res.setHeader('Cache-Control', 'no-store');

    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    if (!rawUrl || rawUrl.length > 2048) {
      res.status(400).type('html').send(renderProxyErrorHtml('Please enter a valid web address.'));
      return;
    }

    try {
      let currentUrl = await validatePublicWebUrl(rawUrl);
      let response: globalThis.Response | null = null;

      for (let hop = 0; hop < 5; hop++) {
        response = await fetch(currentUrl.toString(), {
          method: 'GET',
          redirect: 'manual',
          signal: AbortSignal.timeout(10000),
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Mobile Safari/537.36',
            Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            'Accept-Language': 'my,en-US;q=0.9,en;q=0.8',
          },
        });

        if (response.status >= 300 && response.status < 400) {
          const loc = response.headers.get('location');
          if (!loc) break;
          const nextResolved = new URL(loc, currentUrl).toString();
          currentUrl = await validatePublicWebUrl(nextResolved);
          continue;
        }
        break;
      }

      if (!response) {
        throw new Error('No response from destination server.');
      }

      const contentType = (response.headers.get('content-type') || 'text/html').toLowerCase();
      const finalUrl = currentUrl.toString();

      if (!contentType.includes('text/html') && !contentType.includes('application/xhtml+xml')) {
        if (contentType.includes('text/plain') || contentType.includes('application/json')) {
          const textBody = (await response.text()).slice(0, 200_000);
          res
            .status(200)
            .type('html')
            .send(
              `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;padding:12px;background:#0c0d12;color:#e2e8f0;font-family:monospace;font-size:12px;white-space:pre-wrap;word-break:break-word;}</style></head><body>${escapeHtmlAttr(textBody)}</body></html>`
            );
          return;
        }
        res
          .status(415)
          .type('html')
          .send(renderProxyErrorHtml('This file type cannot be previewed directly inside Pocket Browser.', finalUrl));
        return;
      }

      const arrayBuf = await response.arrayBuffer();
      if (arrayBuf.byteLength > 3 * 1024 * 1024) {
        res
          .status(413)
          .type('html')
          .send(renderProxyErrorHtml('This page is too large for mobile preview. Try Reader mode.', finalUrl));
        return;
      }

      let html = new TextDecoder('utf-8', { fatal: false }).decode(arrayBuf);

      // Remove embedded frame-busting meta CSP/X-Frame tags from proxied HTML
      html = html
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
        html = html.replace(/<head\b[^>]*>/i, (match) => `${match}${injectedHead}`);
      } else if (/<html\b[^>]*>/i.test(html)) {
        html = html.replace(/<html\b[^>]*>/i, (match) => `${match}<head>${injectedHead}</head>`);
      } else {
        html = `<!doctype html><html><head>${injectedHead}</head><body>${html}</body></html>`;
      }

      res.status(200).type('html').send(html);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reach website.';
      res.status(502).type('html').send(renderProxyErrorHtml(msg, rawUrl));
    }
  });

  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: !disableHmr,
        ws: { server: httpServer },
        watch: disableHmr ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`PocketKey server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
