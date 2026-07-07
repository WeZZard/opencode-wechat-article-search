import https from 'node:https';
import zlib from 'node:zlib';
import * as cheerio from 'cheerio';
import type { AnyNode } from 'domhandler';

const USER_AGENTS = [
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_2_1) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Safari/605.1.15',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 13_6_4) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_3) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Edg/123.0.0.0 Chrome/123.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Edg/122.0.0.0 Chrome/122.0.0.0 Safari/537.36',
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36',
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
  'Mozilla/5.0 (X11; Linux x86_64; rv:123.0) Gecko/20100101 Firefox/123.0',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:123.0) Gecko/20100101 Firefox/123.0',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:123.0) Gecko/20100101 Firefox/123.0',
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Mobile/15E148 Safari/604.1',
  'Mozilla/5.0 (iPhone; CPU iPhone OS 16_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Mobile/15E148 Safari/604.1',
  'Mozilla/5.0 (iPad; CPU OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Mobile/15E148 Safari/604.1',
  'Mozilla/5.0 (Linux; Android 14; Pixel 8 Pro) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Mobile Safari/537.36',
  'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Mobile Safari/537.36',
  'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Mobile Safari/537.36',
  'Mozilla/5.0 (Linux; Android 13; Mi 11) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Mobile Safari/537.36',
];

function getRandomUserAgent(): string {
  return USER_AGENTS[Math.floor(Math.random() * USER_AGENTS.length)];
}

const HEADERS: Record<string, string> = {
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
  'Accept-Encoding': 'identity',
  'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
  Host: 'weixin.sogou.com',
  Referer: 'https://weixin.sogou.com/',
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function decompressBody(buffer: Buffer, contentEncoding?: string | string[]): Buffer {
  if (!contentEncoding) return buffer;
  const encoding = String(contentEncoding).toLowerCase();
  try {
    if (encoding.includes('gzip')) return zlib.gunzipSync(buffer);
    if (encoding.includes('deflate')) return zlib.inflateSync(buffer);
    if (encoding.includes('br')) return zlib.brotliDecompressSync(buffer);
  } catch {
    // ignore decompress errors
  }
  return buffer;
}

interface RequestOpts {
  url: string;
  method?: string;
  headers?: Record<string, string>;
  timeoutMs?: number;
  retries?: number;
}

interface Response {
  statusCode: number;
  headers: Record<string, string | string[] | undefined>;
  body: Buffer;
}

async function request(opts: RequestOpts): Promise<Response> {
  const { url, method = 'GET', headers = {}, timeoutMs = 15000, retries = 0 } = opts;
  const lastErrorPrefix = `Request failed: ${method} ${url}`;

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const result = await new Promise<Response>((resolve, reject) => {
        const urlObj = new URL(url);
        const reqOptions: https.RequestOptions = {
          hostname: urlObj.hostname,
          path: urlObj.pathname + urlObj.search,
          method,
          headers,
        };
        const req = https.request(reqOptions, (res) => {
          const chunks: Buffer[] = [];
          res.on('data', (chunk: Buffer) => chunks.push(chunk));
          res.on('end', () => {
            const raw = Buffer.concat(chunks);
            const body = decompressBody(raw, res.headers['content-encoding']);
            resolve({
              statusCode: res.statusCode || 0,
              headers: res.headers as Record<string, string | string[] | undefined>,
              body,
            });
          });
        });
        req.on('error', reject);
        req.setTimeout(timeoutMs, () => {
          req.destroy();
          reject(new Error('Request timeout'));
        });
        req.end();
      });
      return result;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (attempt >= retries) {
        throw new Error(`${lastErrorPrefix}: ${msg}`);
      }
      await sleep(300 + attempt * 300);
    }
  }
  throw new Error(`${lastErrorPrefix}: unexpected`);
}

async function requestText(opts: RequestOpts): Promise<Response & { text: string }> {
  const resp = await request(opts);
  return { ...resp, text: resp.body.toString('utf-8') };
}

function extractCookies(headers: Response['headers']): string {
  const cookies: string[] = [];
  const setCookieHeader = headers['set-cookie'];
  if (Array.isArray(setCookieHeader)) {
    setCookieHeader.forEach((cookie) => {
      const cookieValue = cookie.split(';')[0];
      if (cookieValue) cookies.push(cookieValue);
    });
  }
  return cookies.join('; ');
}

async function getSogouCookie(): Promise<{ cookieStr: string; cookieObj: Record<string, string> }> {
  try {
    const resp = await request({
      url: 'https://v.sogou.com/v?ie=utf8&query=&p=40030600',
      headers: {
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
        'Accept-Encoding': 'identity',
        'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
        'User-Agent': getRandomUserAgent(),
      },
      timeoutMs: 10000,
      retries: 1,
    });

    const cookies = extractCookies(resp.headers);
    const cookieObj: Record<string, string> = {};
    if (cookies) {
      cookies.split('; ').forEach((cookie) => {
        const [key, value] = cookie.split('=');
        if (key && value) cookieObj[key.trim()] = value.trim();
      });
    }
    return { cookieStr: cookies || '', cookieObj };
  } catch {
    return { cookieStr: '', cookieObj: {} };
  }
}

async function httpGet(url: string, cookieStr = ''): Promise<string> {
  const headers: Record<string, string> = { ...HEADERS, 'User-Agent': getRandomUserAgent() };
  if (cookieStr) headers['Cookie'] = cookieStr;
  const resp = await requestText({ url, headers, timeoutMs: 30000, retries: 1 });
  return resp.text;
}

function extractRedirectUrlFromHtml(html: string): string | null {
  const metaMatch = html.match(
    /<meta[^>]*http-equiv=["']refresh["'][^>]*content=["']\d+;\s*url=([^"']+)["'][^>]*>/i,
  );
  if (metaMatch) return metaMatch[1];

  const jsMatch =
    html.match(/location\.href\s*=\s*["']([^"']+)["']/i) ||
    html.match(/location\s*=\s*["']([^"']+)["']/i) ||
    html.match(/window\.location\s*=\s*["']([^"']+)["']/i);
  if (jsMatch) return jsMatch[1];

  const urlParts: string[] = [];
  for (const m of html.matchAll(/url\s*\+=\s*'([^']*)'/g)) urlParts.push(m[1]);
  for (const m of html.matchAll(/url\s*\+=\s*"([^"]*)"/g)) urlParts.push(m[1]);
  if (urlParts.length > 0) {
    const joined = urlParts.join('');
    if (joined.includes('mp.weixin.qq.com')) return joined;
  }
  return null;
}

async function getRealUrl(url: string, cookieObj: Record<string, string>, retries = 3): Promise<string> {
  if (!url.includes('weixin.sogou.com')) return url;

  const baseCookies =
    'ABTEST=7|1716888919|v1; IPLOC=CN5101; ariaDefaultTheme=default; ariaFixed=true; ariaReadtype=1; ariaStatus=false';
  const snuid = cookieObj['SNUID'] || '';
  const cookieStr = snuid ? `${baseCookies}; SNUID=${snuid}` : baseCookies;

  const headers: Record<string, string> = {
    Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
    'Accept-Encoding': 'identity',
    'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
    Cookie: cookieStr,
    'User-Agent': getRandomUserAgent(),
  };

  for (let attempt = 0; attempt < retries; attempt++) {
    try {
      const resp = await request({ url, headers, timeoutMs: 5000, retries: 0 });
      if (resp.statusCode >= 300 && resp.statusCode < 400 && resp.headers.location) {
        const redirectUrl = Array.isArray(resp.headers.location)
          ? resp.headers.location[0]!
          : resp.headers.location;
        if (redirectUrl.includes('mp.weixin.qq.com')) return redirectUrl;
        return url;
      }
      if (resp.statusCode === 200) {
        const html = resp.body.toString('utf-8');
        const redirectUrl = extractRedirectUrlFromHtml(html);
        if (redirectUrl && redirectUrl.includes('mp.weixin.qq.com')) return redirectUrl;
        return url;
      }
    } catch {
      // retry
    }
    if (attempt < retries - 1) await sleep(1000);
  }
  return url;
}

function formatChinaDateTime(date: Date): string {
  const chinaTime = new Date(date.getTime() + 8 * 60 * 60 * 1000);
  const year = chinaTime.getUTCFullYear();
  const month = String(chinaTime.getUTCMonth() + 1).padStart(2, '0');
  const day = String(chinaTime.getUTCDate()).padStart(2, '0');
  const hours = String(chinaTime.getUTCHours()).padStart(2, '0');
  const minutes = String(chinaTime.getUTCMinutes()).padStart(2, '0');
  const seconds = String(chinaTime.getUTCSeconds()).padStart(2, '0');
  return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
}

function parseRelativeTime(timeText: string): { datetime: string; dateText: string } {
  if (!timeText) return { datetime: '', dateText: '' };
  const now = new Date();
  let targetDate = new Date(now);

  const dayMatch = timeText.match(/(\d+)天前/);
  const hourMatch = timeText.match(/(\d+)小时前/);
  const minuteMatch = timeText.match(/(\d+)分钟前/);

  if (dayMatch) {
    targetDate.setDate(now.getDate() - parseInt(dayMatch[1]));
  } else if (hourMatch) {
    targetDate.setHours(now.getHours() - parseInt(hourMatch[1]));
  } else if (minuteMatch) {
    targetDate.setMinutes(now.getMinutes() - parseInt(minuteMatch[1]));
  } else {
    const dateMatch = timeText.match(/(\d{4})-(\d{2})-(\d{2})/);
    if (dateMatch) {
      targetDate = new Date(
        parseInt(dateMatch[1]),
        parseInt(dateMatch[2]) - 1,
        parseInt(dateMatch[3]),
      );
    } else {
      return { datetime: '', dateText: timeText };
    }
  }

  const datetime = targetDate.toISOString().slice(0, 19).replace('T', ' ');
  const dateText = `${targetDate.getFullYear()}年${String(targetDate.getMonth() + 1).padStart(2, '0')}月${String(targetDate.getDate()).padStart(2, '0')}日`;
  return { datetime, dateText };
}

export interface WeChatArticle {
  title: string;
  url: string;
  summary: string;
  datetime: string;
  date_text: string;
  date_description: string;
  source: string;
  url_resolved?: boolean;
}

function parseArticle($: cheerio.CheerioAPI, element: AnyNode): WeChatArticle | null {
  try {
    const $elem = $(element);
    const $titleLink = $elem.find('h3 a');
    if ($titleLink.length === 0) return null;

    const title = $titleLink.text().trim();
    let url = $titleLink.attr('href') || '';
    if (url.startsWith('/')) url = `https://weixin.sogou.com${url}`;

    const summary = $elem.find('p.txt-info').text().trim();

    let datetime = '';
    let dateText = '';
    let source = '';
    let timeDescription = '';

    const $sourceBox = $elem.find('.s-p');
    if ($sourceBox.length > 0) {
      const $dateScript = $sourceBox.find('.s2 script');
      if ($dateScript.length > 0) {
        const scriptText = $dateScript.text();
        const timestampMatch = scriptText.match(/(\d{10})/);
        if (timestampMatch) {
          const timestamp = parseInt(timestampMatch[1]) * 1000;
          const date = new Date(timestamp);
          datetime = formatChinaDateTime(date);
          dateText = `${date.getFullYear()}年${String(date.getMonth() + 1).padStart(2, '0')}月${String(date.getDate()).padStart(2, '0')}日`;
        }
      }

      const $timeElem = $sourceBox.find('.s2');
      if ($timeElem.length > 0) {
        const scriptText = $timeElem.find('script').text();
        const timestampMatch = scriptText.match(/(\d{10})/);
        if (timestampMatch) {
          const timestamp = parseInt(timestampMatch[1]) * 1000;
          const articleDate = new Date(timestamp);
          const now = new Date();
          const diffMs = now.getTime() - articleDate.getTime();
          const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
          const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
          if (diffDays > 0) timeDescription = `${diffDays}天前`;
          else if (diffHours > 0) timeDescription = `${diffHours}小时前`;
          else {
            const diffMinutes = Math.floor(diffMs / (1000 * 60));
            timeDescription = diffMinutes > 0 ? `${diffMinutes}分钟前` : '刚刚';
          }
        } else {
          const timeText = $timeElem.clone().children('script').remove().end().text().trim();
          if (timeText && !datetime) {
            timeDescription = timeText;
            const parsedTime = parseRelativeTime(timeText);
            datetime = parsedTime.datetime;
            dateText = parsedTime.dateText;
          }
        }
      }

      const $sourceSpan = $sourceBox.find('.all-time-y2');
      const $sourceLink = $sourceBox.find('a.account');
      if ($sourceSpan.length > 0) source = $sourceSpan.text().trim();
      else if ($sourceLink.length > 0) source = $sourceLink.text().trim();
    }

    return {
      title,
      url,
      summary,
      datetime,
      date_text: dateText,
      date_description: timeDescription || dateText,
      source,
    };
  } catch {
    return null;
  }
}

function parseArticlesFromSearchHtml(html: string, maxResults: number): WeChatArticle[] {
  const articles: WeChatArticle[] = [];
  const $ = cheerio.load(html);
  const $newsList = $('ul.news-list');
  if ($newsList.length === 0) return [];
  $newsList.find('li').each((_, element) => {
    if (articles.length >= maxResults) return false;
    const article = parseArticle($, element);
    if (article) articles.push(article);
    return undefined;
  });
  return articles;
}

async function resolveRealUrls(articles: WeChatArticle[]): Promise<WeChatArticle[]> {
  const { cookieObj } = await getSogouCookie();
  const results: WeChatArticle[] = [];
  for (let i = 0; i < articles.length; i++) {
    const article = articles[i]!;
    try {
      const realUrl = await getRealUrl(article.url, cookieObj);
      const isSuccess =
        !realUrl.includes('weixin.sogou.com') && !realUrl.includes('antispider');
      results.push({
        ...article,
        url: isSuccess ? realUrl : article.url,
        url_resolved: isSuccess,
      });
      if (i < articles.length - 1) {
        await sleep(500 + Math.random() * 1000);
      }
    } catch {
      results.push({ ...article, url_resolved: false });
    }
  }
  return results;
}

export interface SearchOpts {
  query: string;
  num?: number;
  resolveUrl?: boolean;
}

export interface SearchResult {
  query: string;
  total: number;
  articles: WeChatArticle[];
}

export async function searchWechatArticles(opts: SearchOpts): Promise<SearchResult> {
  const { query, num = 10, resolveUrl = false } = opts;
  const maxResults = Math.min(Math.max(1, num), 50);

  const articles: WeChatArticle[] = [];
  let page = 1;
  const pagesNeeded = Math.ceil(maxResults / 10);

  while (articles.length < maxResults && page <= pagesNeeded) {
    try {
      const { cookieStr } = await getSogouCookie();
      const encodedQuery = encodeURIComponent(query);
      const url = `https://weixin.sogou.com/weixin?query=${encodedQuery}&s_from=input&_sug_=n&type=2&page=${page}&ie=utf8`;
      const html = await httpGet(url, cookieStr);
      const remaining = maxResults - articles.length;
      const parsed = parseArticlesFromSearchHtml(html, remaining);
      if (parsed.length === 0) break;
      articles.push(...parsed);
      page++;
      if (page <= pagesNeeded) await sleep(500 + Math.random() * 1000);
    } catch {
      break;
    }
  }

  const result = articles.slice(0, maxResults);
  const finalArticles = resolveUrl && result.length > 0 ? await resolveRealUrls(result) : result;
  return { query, total: finalArticles.length, articles: finalArticles };
}