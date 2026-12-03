// 草稿只在本地 dev 预览时参与构建，正式构建始终排除。
const draftDirs = ['posts/drafts/**', 'en/posts/drafts/**']

export function isDraftPreview(): boolean {
  return process.argv.includes('dev')
}

export function srcExcludeDrafts(): string[] {
  return isDraftPreview() ? [] : draftDirs
}

export function isDraftUrl(url: string): boolean {
  return url.includes('/posts/drafts/')
}

export function shouldSkipPost(url: string): boolean {
  return !isDraftPreview() && isDraftUrl(url)
}
