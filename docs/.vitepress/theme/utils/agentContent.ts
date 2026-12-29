import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import {
  createContentLoader,
  createMarkdownRenderer,
  type ContentData,
  type MarkdownRenderer,
  type SiteConfig,
} from 'vitepress'
import { isDraftUrl } from './drafts'

function articleMarkdown(md: MarkdownRenderer, { src, url }: ContentData) {
  if (!src) throw new Error(`Missing Markdown source for ${url}`)

  // 按块定位正文和页面组件，避免误删代码示例中的 HTML。
  const source = src.replaceAll('\r\n', '\n')
  const tokens: ReturnType<MarkdownRenderer['parse']> = []
  md.block.parse(source, md, {}, tokens)
  const heading = tokens.find(t => t.type === 'heading_open' && t.tag === 'h1')
  if (!heading?.map) throw new Error(`Missing article heading for ${url}`)

  const lines = source.split('\n')
  for (const { type, content, map } of tokens.reverse()) {
    if (type !== 'html_block' || !map || map[0] < heading.map[0]) continue
    const [start, end] = map
    if (
      content.trim() === '<!-- DESC SEP -->' ||
      /^<(script|style)\b/.test(content)
    ) {
      lines.splice(start, end - start)
    } else if (/^<figure class="(chart|sim)-frame">/.test(content)) {
      const caption = content.match(/<figcaption[^>]*>([\s\S]*?)<\/figcaption>/)
      if (!caption) throw new Error(`Missing chart caption for ${url}`)
      lines.splice(start, end - start, caption[1].trim())
    }
  }
  return lines.slice(heading.map[0]).join('\n').trimEnd() + '\n'
}

export async function writeAgentContent(config: SiteConfig) {
  const md = await createMarkdownRenderer(
    config.srcDir,
    config.markdown,
    config.site.base,
    config.logger
  )
  const pages = await createContentLoader(
    ['posts/**/*.md', 'en/posts/**/*.md', 'prompts.md', 'en/prompts.md'],
    { includeSrc: true }
  ).load()

  for (const page of pages) {
    if (isDraftUrl(page.url)) continue
    const directory = join(config.outDir, page.url)
    await mkdir(directory, { recursive: true })
    await writeFile(join(directory, 'index.md'), articleMarkdown(md, page))
  }
}
