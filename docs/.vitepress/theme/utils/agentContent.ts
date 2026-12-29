import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { NodeHtmlMarkdown } from 'node-html-markdown'
import { parse } from 'node-html-parser'
import {
  createContentLoader,
  createMarkdownRenderer,
  type ContentData,
  type MarkdownRenderer,
  type SiteConfig,
} from 'vitepress'
import { albums } from '../../data/albums.json'
import { isDraftUrl } from './drafts'

const converter = new NodeHtmlMarkdown({ ignore: ['svg', 'button', 'hr'] })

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
    } else if (
      /^<(figure|section|div)\b/.test(content) &&
      !content.includes('<video')
    ) {
      const block = parse(content)
      block.querySelector('.sim-controls')?.remove()
      lines.splice(start, end - start, converter.translate(block.innerHTML))
    }
  }
  return lines.slice(heading.map[0]).join('\n').trimEnd() + '\n'
}

async function writeMarkdown(directory: string, markdown: string) {
  await mkdir(directory, { recursive: true })
  await writeFile(join(directory, 'index.md'), markdown)
}

// 固定页的 Markdown 源文件只有 Vue 组件，正文来自预渲染后的 main。
async function writeRenderedPage(directory: string) {
  const html = await readFile(directory + '.html', 'utf8')
  const main = parse(html).querySelector('main')
  if (!main) throw new Error(`Missing main element in ${directory}.html`)
  for (const node of main.querySelectorAll(
    '.plate-frame, [aria-hidden="true"]'
  )) {
    node.remove()
  }
  await writeMarkdown(directory, converter.translate(main.innerHTML) + '\n')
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
    `- [${en ? 'About' : '关于'}](${base}about/index.md)`,
    `- [${en ? 'Projects' : '项目'}](${base}projects/index.md)`,
    `- [${en ? 'Albums' : '唱片'}](${base}albums/index.md)`,
    `- [${en ? 'Prompts' : '常用提示词'}](${base}prompts/index.md)`,
    '',
    en ? '## Articles' : '## 文章',
    '',
    ...posts,
    '',
  ].join('\n')
  const directory = join(outDir, prefix)
  for (const page of ['about', 'projects']) {
    await writeRenderedPage(join(directory, page))
  }
  const records = [...albums]
    .sort((a, b) => a.releaseDate.localeCompare(b.releaseDate))
    .map(
      ({ title, artist, releaseDate, url }) =>
        `- [${title}](${url}) · ${artist} · ${releaseDate}`
    )
  await writeMarkdown(
    join(directory, 'albums'),
    [
      en ? "# Albums I've Listened To" : '# 听过的专辑',
      '',
      ...records,
      '',
    ].join('\n')
  )
  await writeMarkdown(
    join(directory, 'archive'),
    [en ? '# Archive' : '# 文章归档', '', ...posts, ''].join('\n')
  )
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
    await writeMarkdown(
      join(config.outDir, page.url),
      articleMarkdown(md, page)
    )
  }
  await writeIndex(config.outDir, hostname, '/', pages)
  await writeIndex(config.outDir, hostname, '/en/', pages)
}
