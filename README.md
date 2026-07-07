# opencode-wechat-article-search

An [opencode](https://opencode.ai) plugin that searches WeChat public account (公众号) articles by keyword via Sogou WeChat Search. Registers a `wechat_article_search` custom tool — no API key required.

Derived from [`zjp1997720/wechat-article-search`](https://github.com/zjp1997720/wechat-article-search), ported from a Node CLI script into an in-process opencode plugin.

## What it does

- Keyword search across WeChat public accounts via Sogou WeChat Search — returns 1–50 articles per query.
- Structured output: title, URL, summary, publish datetime, date text, relative time, source account name.
- Optional real-URL resolution (`resolve_url: true`): converts Sogou redirect links into `mp.weixin.qq.com` direct links when reachable.

## Install

### Global (all projects)

Add to `~/.config/opencode/opencode.json`:

```json
{
  "plugin": [
    "file:///absolute/path/to/opencode-wechat-article-search/dist/index.js"
  ]
}
```

### From npm (once published)

```json
{
  "plugin": ["opencode-wechat-article-search"]
}
```

### Build from source

```bash
git clone https://github.com/WeZZard/opencode-wechat-article-search.git
cd opencode-wechat-article-search
npm install
npm run build
```

Then point the `plugin` entry at `dist/index.js`.

Restart opencode after editing config for the plugin to load.

## Tool: `wechat_article_search`

| Arg          | Type    | Required | Description                                                                 |
| ------------ | ------- | -------- | --------------------------------------------------------------------------- |
| `query`      | string  | yes      | Search keyword                                                              |
| `num`        | int     | no       | Number of results (default 10, max 50)                                     |
| `resolve_url`| boolean | no       | Resolve real `mp.weixin.qq.com` URLs (slower, may fail under anti-bot)    |

Returns JSON:

```json
{
  "query": "AI",
  "total": 2,
  "articles": [
    {
      "title": "...",
      "url": "https://mp.weixin.qq.com/...",
      "summary": "...",
      "datetime": "2024-04-22 18:10:35",
      "date_text": "2024年04月22日",
      "date_description": "2天前",
      "source": "公众号名称",
      "url_resolved": true
    }
  ]
}
```

## Safety & limits

- Uses public Sogou WeChat Search as the data source. Anti-bot rate limiting can intermittently return empty results or block URL resolution — retry with a different keyword or wait.
- `resolve_url` succeeds inconsistently under Sogou's anti-spider policy. Failures keep the Sogou redirect link and set `url_resolved: false`.
- For study and research only. Do not use for large-scale commercial crawling. Excessive use may get your IP temporarily blocked.

## License

MIT