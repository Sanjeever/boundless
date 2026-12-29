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

async function writeIndex(
  outDir: string,
  hostname: string,
  prefix: '/' | '/en/',
  pages: ContentData[]
) {
  const en = prefix === '/en/'
  const base = hostname + prefix
  const posts = pages
    .filter(page => page.url.startsWith(prefix + 'posts/'))
    .sort(
      (a, b) =>
        +new Date(b.frontmatter.date) - +new Date(a.frontmatter.date) ||
        b.url.localeCompare(a.url)
    )
    .map(({ url, frontmatter: { date, title, description } }) => {
      const day = new Date(date).toISOString().slice(0, 10)
      return `- [${title}](${hostname}${url}/index.md): ${day} · ${description}`
    })
  const index = [
    en ? '# Boundless' : '# 无垠 Boundless',
    '',
    en ? "> Sanjeev's personal blog" : '> Sanjeev 的个人博客',
    '',
    en ? '## Site' : '## 站点导航',
    '',
    en
      ? `- [中文文章](${hostname}/llms.txt)`
      : `- [Articles in English](${hostname}/en/llms.txt)`,
    `- [${en ? 'About' : '关于'}](${base}about)`,
    `- [${en ? 'Projects' : '项目'}](${base}projects)`,
    `- [${en ? 'Albums' : '唱片'}](${base}albums)`,
    `- [${en ? 'Prompts' : '常用提示词'}](${base}prompts/index.md)`,
    '',
    en ? '## Articles' : '## 文章',
    '',
    ...posts,
    '',
  ].join('\n')
  const directory = join(outDir, prefix)
  await writeFile(join(directory, 'llms.txt'), index)
  await writeFile(join(directory, 'index.md'), index)
}

export async function writeAgentContent(config: SiteConfig, hostname: string) {
  const md = await createMarkdownRenderer(
    config.srcDir,
    config.markdown,
    config.site.base,
    config.logger
  )
  const pages = (
    await createContentLoader(
      ['posts/**/*.md', 'en/posts/**/*.md', 'prompts.md', 'en/prompts.md'],
      { includeSrc: true }
    ).load()
  ).filter(page => !isDraftUrl(page.url))

  for (const page of pages) {
    const directory = join(config.outDir, page.url)
    await mkdir(directory, { recursive: true })
    await writeFile(join(directory, 'index.md'), articleMarkdown(md, page))
  }
  await writeIndex(config.outDir, hostname, '/', pages)
  await writeIndex(config.outDir, hostname, '/en/', pages)
}
