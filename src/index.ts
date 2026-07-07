import type { Plugin } from './plugin-types.js';
import { tool } from './plugin-types.js';
import { searchWechatArticles } from './search.js';

export const WeChatArticleSearchPlugin: Plugin = async () => {
  return {
    tool: {
      wechat_article_search: tool({
        description:
          'Search WeChat public account (公众号) articles by keyword via Sogou WeChat Search. ' +
          'Returns structured JSON: title, URL, summary, publish datetime, source account name. ' +
          'No API key required. Use when the user asks to search 公众号文章/微信文章/WeChat articles by topic.',
        args: {
          query: tool.schema.string().describe('Search keyword (必填)'),
          num: tool.schema
            .number()
            .int()
            .min(1)
            .max(50)
            .optional()
            .describe('Number of results to return (default 10, max 50)'),
          resolve_url: tool.schema
            .boolean()
            .optional()
            .describe(
              'Attempt to resolve real mp.weixin.qq.com direct links (slower, may fail under anti-bot). Default false.',
            ),
        },
        async execute(args) {
          const num = (args.num as number | undefined) ?? 10;
          const resolveUrl = (args.resolve_url as boolean | undefined) ?? false;
          const result = await searchWechatArticles({
            query: args.query as string,
            num,
            resolveUrl,
          });
          return {
            title: `WeChat search: "${args.query}" (${result.total} results)`,
            output: JSON.stringify(result, null, 2),
            metadata: {
              query: args.query,
              total: result.total,
              resolve_url: resolveUrl,
            },
          };
        },
      }),
    },
  };
};

export default WeChatArticleSearchPlugin;