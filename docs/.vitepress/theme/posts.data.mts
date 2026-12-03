import { createContentLoader } from 'vitepress'
import { shouldSkipPost } from './utils/drafts'

interface Post {
  title: string
  url: string
  date: {
    time: number
    string: string
    year: string
    monthDay: string
  }
  tags: string[]
  excerpt: string | undefined
}

export declare const data: Post[]

export default createContentLoader('posts/**/*.md', {
  excerpt: excerptFn,
  transform(raw): Post[] {
    return raw
      .filter(
        ({ frontmatter, url }) => !!frontmatter?.title && !shouldSkipPost(url)
      )
      .map(({ url, frontmatter, excerpt }) => ({
        title: frontmatter.title,
        url,
        excerpt,
        date: formatDate(frontmatter.date),
        tags: Array.isArray(frontmatter.tags) ? frontmatter.tags : [],
      }))
      .sort((a, b) => {
        const dateDiff = b.date.time - a.date.time
        if (dateDiff !== 0) {
          return dateDiff
        }
        return b.url.localeCompare(a.url)
      })
  },
})

function excerptFn(
  file: { data: { [key: string]: any }; content: string; excerpt?: string },
  options?: any
) {
  file.excerpt = file.content.split('<!-- DESC SEP -->')[1]
}

function formatDate(raw: string): Post['date'] {
  const date = new Date(raw)
  date.setUTCHours(12)
  const invalid = Number.isNaN(date.getTime())
  return {
    time: invalid ? 0 : +date,
    string: invalid
      ? ''
      : date.toLocaleDateString('zh-Hans', {
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
        }),
    year: invalid
      ? ''
      : date.toLocaleDateString('zh-Hans', {
          year: 'numeric',
        }),
    monthDay: invalid
      ? ''
      : date.toLocaleDateString('zh-Hans', {
          month: '2-digit',
          day: '2-digit',
        }),
  }
}
