import { Accept } from '@remix-run/headers/accept'

interface Env {
  /** VitePress 构建产物，由 Cloudflare Workers Static Assets 提供。 */
  ASSETS: { fetch(request: Request): Promise<Response> }
}

export default {
  async fetch(request: Request, { ASSETS }: Env): Promise<Response> {
    const url = new URL(request.url)
    const { pathname } = url
    if (
      (request.method !== 'GET' && request.method !== 'HEAD') ||
      pathname.endsWith('.md')
    ) {
      return ASSETS.fetch(request)
    }

    // 浏览器常用的 */* 保持 HTML，显式请求 Markdown 时再比较权重。
    const accept = Accept.from(request.headers.get('Accept'))
    const markdown =
      accept.has('text/markdown') &&
      accept.getPreferred(['text/markdown', 'text/html']) === 'text/markdown'
    const path = pathname.replace(/\/$/, '') + '/index.md'
    if (markdown) url.pathname = path
    const asset = await ASSETS.fetch(
      markdown ? new Request(url, request) : request
    )
    if (!asset.ok && asset.status !== 304) return asset

    const response = new Response(asset.body, asset)
    response.headers.append('Vary', 'Accept')
    if (markdown) {
      response.headers.set('Content-Location', path)
    } else {
      const index = pathname.startsWith('/en/') ? '/en/llms.txt' : '/llms.txt'
      response.headers.append('Link', `<${index}>; rel="index"`)
      response.headers.append(
        'Link',
        `<${path}>; rel="alternate"; type="text/markdown"`
      )
    }
    return response
  },
}
