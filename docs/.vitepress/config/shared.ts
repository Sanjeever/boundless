import { defineConfig, type SiteConfig } from 'vitepress'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
// 自动导入 TDesign
import AutoImport from 'unplugin-auto-import/vite'
import Components from 'unplugin-vue-components/vite'
import { TDesignResolver } from 'unplugin-vue-components/resolvers'

import {
  createRssFileZH,
  createRssFileEN,
  generateRssZH,
  generateRssEN,
} from '../theme/utils/rss'
import { handleHeadMeta } from '../theme/utils/handleHeadMeta'
import { writeAgentContent } from '../theme/utils/agentContent'
import { srcExcludeDrafts } from '../theme/utils/drafts'
import { search as zhSearch } from './zh'

const hostname = 'https://sanjeev.top'

function getDeployVersion(): string {
  const commitSha = process.env.CF_PAGES_COMMIT_SHA

  if (commitSha) {
    return `${new Date().toISOString()}-${commitSha.slice(0, 7)}`
  }

  return new Date().toISOString()
}

async function writeDeployVersionFile(config: SiteConfig): Promise<void> {
  const filePath = join(config.outDir, 'version.json')
  const payload = JSON.stringify({ version: getDeployVersion() }, null, 2)
  await mkdir(dirname(filePath), { recursive: true })
  await writeFile(filePath, payload, 'utf8')
}

// https://vitepress.dev/reference/site-config
export default defineConfig({
  lastUpdated: true,
  cleanUrls: true,
  ignoreDeadLinks: true,
  srcExclude: srcExcludeDrafts(),
  sitemap: { hostname },
  head: [
    [
      'script',
      {
        defer: '',
        src: 'https://cloud.umami.is/script.js',
        'data-website-id': '7d66a0d9-1339-47c1-8cbe-c547cda77526',
      },
    ],
    [
      'link',
      {
        rel: 'icon',
        href: '/logo.png',
      },
    ],
  ],
  // https://vitepress.dev/reference/site-config#transformhead
  async transformHead(context) {
    return handleHeadMeta(context)
  },
  buildEnd: async (config: SiteConfig) => {
    createRssFileZH(config)
    createRssFileEN(config)
    await writeAgentContent(config, hostname)
    await writeDeployVersionFile(config)
  },

  themeConfig: {
    // https://vitepress.dev/reference/default-theme-config
    outline: [2, 4],

    search: {
      provider: 'local',
      options: {
        locales: { ...zhSearch },
      },
    },

    externalLinkIcon: true,
  },

  markdown: {
    math: true,
    config(md) {
      const fence = md.renderer.rules.fence!
      md.renderer.rules.fence = (tokens, index, options, env, self) => {
        const token = tokens[index]
        if (token.info.trim() === 'mermaid' && env.relativePath) {
          const source = md.utils.escapeHtml(JSON.stringify(token.content))
          return `<MermaidDiagram :source="${source}" />\n`
        }
        return fence(tokens, index, options, env, self)
      }

      md.core.ruler.after('block', 'article-summary', state => {
        let inSummary = false

        for (const token of state.tokens) {
          if (
            token.type === 'html_block' &&
            token.content.trim() === '<!-- DESC SEP -->'
          ) {
            token.content = inSummary
              ? '</div>\n'
              : '<div class="article-summary">\n'
            inSummary = !inSummary
          }
        }
      })
    },
  },

  vite: {
    plugins: [
      // ...
      AutoImport({
        resolvers: [
          TDesignResolver({
            library: 'vue-next',
          }),
        ],
      }),
      Components({
        resolvers: [
          TDesignResolver({
            library: 'vue-next',
          }),
        ],
      }),
      {
        name: 'boundless-rss-dev',
        configureServer(server) {
          server.middlewares.use(async (req, res, next) => {
            if (!req.url) return next()
            if (req.url === '/feed.xml') {
              const xml = await generateRssZH()
              res.setHeader(
                'Content-Type',
                'application/rss+xml; charset=utf-8'
              )
              res.end(xml)
              return
            }
            if (req.url === '/feed-en.xml' || req.url === '/en/feed.xml') {
              const xml = await generateRssEN()
              res.setHeader(
                'Content-Type',
                'application/rss+xml; charset=utf-8'
              )
              res.end(xml)
              return
            }
            next()
          })
        },
      },
    ],
    ssr: {
      noExternal: ['tdesign-vue-next', 'tdesign-icons-vue-next'],
    },
  },
})
