import { type HeadConfig, type TransformContext } from 'vitepress'

// 处理每个页面的元数据
export function handleHeadMeta(context: TransformContext) {
  const { description, title, frontmatter } = context.pageData
  const path = context.page
    .replace(/(^|\/)index\.md$/, '$1')
    .replace(/\.md$/, '')

  const curDesc = description || context.description
  const cover = frontmatter.cover || '/logo.png'
  const cardType = frontmatter.cover ? 'summary_large_image' : 'summary'
  // 增加 Twitter 卡片
  const ogUrl: HeadConfig = [
    'meta',
    { property: 'og:url', content: new URL(path, 'https://sanjeev.top').href },
  ]
  const ogTitle: HeadConfig = ['meta', { property: 'og:title', content: title }]
  const ogDescription: HeadConfig = [
    'meta',
    { property: 'og:description', content: curDesc },
  ]
  const ogImage: HeadConfig = ['meta', { property: 'og:image', content: cover }]
  const twitterCard: HeadConfig = [
    'meta',
    { name: 'twitter:card', content: cardType },
  ]
  const twitterImage: HeadConfig = [
    'meta',
    { name: 'twitter:image:src', content: cover },
  ]
  const twitterDescription: HeadConfig = [
    'meta',
    { name: 'twitter:description', content: curDesc },
  ]

  const twitterHead: HeadConfig[] = [
    ogUrl,
    ogTitle,
    ogDescription,
    ogImage,
    twitterCard,
    twitterDescription,
    twitterImage,
  ]

  // 预加载字体
  const preloadHead: HeadConfig[] = handleFontsPreload(context)

  return [...twitterHead, ...preloadHead]
}

export function handleFontsPreload({ assets }: TransformContext) {
  const FiraCode = assets.find(file => /FiraCode-VF\.\w+\.woff2/)

  return [
    FiraCode && [
      'link',
      {
        rel: 'preload',
        href: FiraCode,
        as: 'font',
        type: 'font/woff2',
        crossorigin: '',
      },
    ],
  ].filter(Boolean) as HeadConfig[]
}
