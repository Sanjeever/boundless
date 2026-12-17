<script setup lang="ts">
import { computed, ref } from 'vue'
import { useData } from 'vitepress'

interface ProjectLink {
  label: string
  url: string
}

interface ProjectScreenshot {
  src: string
  alt: string
  width: number
  height: number
  tone: 'dark' | 'light'
}

interface FeaturedProject {
  id: string
  name: string
  summary: string
  url: string
  links: ProjectLink[]
  screenshot: ProjectScreenshot
}

interface DirectoryProject {
  id: string
  name: string
  summary: string
  url: string
  links: ProjectLink[]
}

interface ProjectGroup {
  id: string
  title: string
  featured?: FeaturedProject[]
  entries: DirectoryProject[]
}

const { lang } = useData()
const isEnglish = computed(() => lang.value.startsWith('en'))
const localePrefix = computed(() => (isEnglish.value ? '/en' : ''))
const screenshotErrors = ref<Record<string, true>>({})

const copy = computed(() =>
  isEnglish.value
    ? {
        title: 'Projects',
        download: 'Download',
        releases: 'Releases',
        source: 'Source',
        post: 'Post',
        docs: 'Docs',
        live: 'Live',
        npm: 'npm',
        viewScreenshot: 'View full screenshot',
        screenshotError: 'Could not load screenshot',
        sideBLabel: 'Side B · Every tape has two sides',
      }
    : {
        title: '项目',
        download: '下载',
        releases: '发布',
        source: '源码',
        post: '文章',
        docs: '文档',
        live: '演示',
        npm: 'npm',
        viewScreenshot: '查看完整截图',
        screenshotError: '截图加载失败',
        sideBLabel: 'Side B · 磁带都有两面',
      }
)

const groups = computed<ProjectGroup[]>(() => [
  {
    id: 'desktop',
    title: isEnglish.value ? 'Desktop Tools' : '桌面工具',
    featured: [
      {
        id: 'termquay',
        name: 'TermQuay',
        summary: isEnglish.value
          ? 'SSH, local terminals, remote file editing, Linux diagnostics, and embedded RDP in one desktop window, with encrypted backups and no limit on saved hosts.'
          : '把 SSH、本地终端、远端文件编辑、Linux 诊断和 RDP 放进同一个桌面窗口，不限保存的连接数，也支持加密备份。',
        url: 'https://github.com/Sanjeever/termquay',
        links: [
          {
            label: copy.value.download,
            url: 'https://github.com/Sanjeever/termquay/releases',
          },
          {
            label: copy.value.source,
            url: 'https://github.com/Sanjeever/termquay',
          },
        ],
        screenshot: isEnglish.value
          ? {
              src: '/images/projects/termquay-en.png',
              alt: 'TermQuay SSH workspace showing a remote file tree, terminal, and Linux resource metrics side by side',
              width: 1440,
              height: 940,
              tone: 'dark',
            }
          : {
              src: '/images/projects/termquay.png',
              alt: 'TermQuay SSH 工作区，并排展示远端文件树、终端与 Linux 资源监控',
              width: 1279,
              height: 819,
              tone: 'dark',
            },
      },
      {
        id: 'port-sentinel',
        name: isEnglish.value ? 'Port Sentinel' : '端口哨兵',
        summary: isEnglish.value
          ? 'Find what holds a port, inspect the process and its other bindings, and terminate it cleanly across Windows, macOS, and Linux.'
          : '起服务遇到端口冲突时，看清谁占着端口、它还绑了哪些连接，再体面地结束进程。覆盖三个桌面平台。',
        url: 'https://github.com/Sanjeever/port_sentinel',
        links: [
          {
            label: copy.value.download,
            url: 'https://github.com/Sanjeever/port_sentinel/releases/latest',
          },
          {
            label: copy.value.source,
            url: 'https://github.com/Sanjeever/port_sentinel',
          },
          {
            label: copy.value.post,
            url: `${localePrefix.value}/posts/2026/10/23-port-sentinel-2`,
          },
        ],
        screenshot: {
          src: '/images/projects/port-sentinel.png',
          alt: isEnglish.value
            ? 'Port Sentinel 2.0 desktop window with port search, connection filters, and a listening process table'
            : '端口哨兵 2.0 界面，展示端口搜索、连接筛选与监听进程列表',
          width: 2360,
          height: 1520,
          tone: 'light',
        },
      },
      {
        id: 'codex-deck',
        name: 'Codex Deck',
        summary: isEnglish.value
          ? 'Switch ChatGPT accounts for Codex CLI, track five-hour and weekly quotas, and browse local sessions and usage insights.'
          : '给 Codex CLI 切换 ChatGPT 账号、盯住 5 小时与每周额度，也能按轮次翻看本地会话和用量统计。',
        url: 'https://github.com/Sanjeever/codex-deck',
        links: [
          {
            label: copy.value.download,
            url: 'https://github.com/Sanjeever/codex-deck/releases',
          },
          {
            label: copy.value.source,
            url: 'https://github.com/Sanjeever/codex-deck',
          },
        ],
        screenshot: isEnglish.value
          ? {
              src: '/images/projects/codex-deck-en.png',
              alt: 'Codex Deck account list showing plans, five-hour and weekly quotas, reset credits, and account actions',
              width: 1120,
              height: 760,
              tone: 'light',
            }
          : {
              src: '/images/projects/codex-deck.png',
              alt: 'Codex Deck 账号列表，展示套餐、5 小时与每周剩余额度、重置卡与操作菜单',
              width: 1120,
              height: 760,
              tone: 'light',
            },
      },
    ],
    entries: [
      {
        id: 'g3m-battery',
        name: 'G3M Battery',
        summary: isEnglish.value
          ? 'Reads an Edifier HECATE G3M Pro mouse or its 2.4G receiver over HID and shows battery level, charging state, and discharge history in the Windows tray without vendor software.'
          : '不装厂商软件，直接经 HID 读取漫步者 G3M Pro 鼠标和 2.4G 接收器，在 Windows 托盘显示电量、充电状态和续航曲线。',
        url: 'https://github.com/Sanjeever/g3m-battery',
        links: [
          {
            label: copy.value.download,
            url: 'https://github.com/Sanjeever/g3m-battery/releases',
          },
          {
            label: copy.value.source,
            url: 'https://github.com/Sanjeever/g3m-battery',
          },
        ],
      },
    ],
  },
  {
    id: 'agents',
    title: isEnglish.value ? 'For Coding Agents' : 'Agent 工具链',
    entries: [
      {
        id: 'model-confluence',
        name: isEnglish.value ? 'Model Confluence' : '模汇',
        summary: isEnglish.value
          ? 'Single-binary self-hosted Go gateway that translates between Chat Completions, Responses, and Messages while recording every upstream attempt and payload for debugging.'
          : '个人自部署单文件 Go 网关，在 Chat Completions、Responses 和 Messages 三种协议间转换，并留存每次上游尝试的完整报文以便排障。',
        url: 'https://github.com/Sanjeever/model-confluence',
        links: [
          {
            label: copy.value.download,
            url: 'https://github.com/Sanjeever/model-confluence/releases/latest',
          },
          {
            label: copy.value.source,
            url: 'https://github.com/Sanjeever/model-confluence',
          },
          {
            label: copy.value.post,
            url: `${localePrefix.value}/posts/2026/08/12-model-confluence`,
          },
        ],
      },
      {
        id: 'computer-mcp',
        name: 'Computer MCP',
        summary: isEnglish.value
          ? 'Gives AI agents native access to Windows and macOS desktop apps over stdio MCP, using accessibility trees for controls and screenshots with pointer and keyboard input for visual tasks.'
          : '通过 stdio MCP 让 AI Agent 读取无障碍树、操作 Windows 和 macOS 原生桌面控件，也可借助截图和键鼠处理视觉任务。',
        url: 'https://github.com/Sanjeever/computer-mcp',
        links: [
          {
            label: copy.value.npm,
            url: 'https://www.npmjs.com/package/@sanjeever/computer-mcp',
          },
          {
            label: copy.value.source,
            url: 'https://github.com/Sanjeever/computer-mcp',
          },
        ],
      },
      {
        id: 'ssh-mcp',
        name: 'SSH MCP',
        summary: isEnglish.value
          ? 'Connects AI agents to multiple SSH hosts over stdio MCP to run commands, read or edit text files, and transfer files with no local ssh or scp required.'
          : '单个 npm 包，让 AI Agent 经由 stdio MCP 连接多台 SSH 服务器，执行命令、读写文本并传输文件，不依赖本机 ssh 或 scp。',
        url: 'https://github.com/Sanjeever/ssh-mcp',
        links: [
          {
            label: copy.value.npm,
            url: 'https://www.npmjs.com/package/@sanjeever/ssh-mcp',
          },
          {
            label: copy.value.source,
            url: 'https://github.com/Sanjeever/ssh-mcp',
          },
        ],
      },
    ],
  },
  {
    id: 'web',
    title: isEnglish.value ? 'Web & Distributions' : 'Web 与发行版',
    entries: [
      {
        id: 'inkheron',
        name: isEnglish.value ? 'InkHeron' : '墨鹭',
        summary: isEnglish.value
          ? 'Single-author bilingual Markdown blog hosted on your own Cloudflare account with Workers, D1, and R2, supporting browser offline drafting, revision history, and encrypted backups.'
          : '跑在自己 Cloudflare 账号上的单作者双语 Markdown 博客，用 Workers、D1 和 R2 支撑浏览器离线写作、版本历史与加密备份。',
        url: 'https://github.com/Sanjeever/inkheron',
        links: [
          {
            label: copy.value.live,
            url: 'https://fromlian.top',
          },
          {
            label: copy.value.source,
            url: 'https://github.com/Sanjeever/inkheron',
          },
        ],
      },
      {
        id: 'pig-mono',
        name: 'PIG Mono',
        summary: isEnglish.value
          ? 'Modular monolith distribution of PIG 4.2.0 that consolidates auth, permissions, code generation, and scheduled jobs into one Spring Boot process with a Vue admin console and UniApp mobile client.'
          : '基于 PIG 4.2.0 的模块化单体发行版，把认证、权限、代码生成和定时任务收进单个 Spring Boot 进程，附带 Vue 管理端与 UniApp 移动端。',
        url: 'https://github.com/Sanjeever/pig-mono',
        links: [
          {
            label: copy.value.docs,
            url: 'https://sanjeever.github.io/pig-mono/',
          },
          {
            label: copy.value.source,
            url: 'https://github.com/Sanjeever/pig-mono',
          },
        ],
      },
    ],
  },
  {
    id: 'workbench',
    title: isEnglish.value ? 'Workbench' : '手边环境',
    entries: [
      {
        id: 'vscode-settings',
        name: 'VS Code Settings',
        summary: isEnglish.value
          ? 'Lightweight VS Code setup tailored for reviewing Codex output, with auto-save, format-on-save, and built-in AI panels turned off so reading diffs stays quiet.'
          : '面向 Codex 写代码、自己审 diff 的轻量编辑器配置，关掉自动保存、保存格式化与内置 AI 入口，只留必要的语言导航和诊断。',
        url: 'https://github.com/Sanjeever/vscode-settings',
        links: [
          {
            label: copy.value.source,
            url: 'https://github.com/Sanjeever/vscode-settings',
          },
          {
            label: copy.value.post,
            url: `${localePrefix.value}/posts/2026/07/31-vscode-settings`,
          },
        ],
      },
      {
        id: 'wezterm-config',
        name: 'WezTerm Config',
        summary: isEnglish.value
          ? 'Single-file WezTerm setup shared across Windows and macOS with unified pane shortcuts and clipboard handling tuned for Codex CLI newlines and image paste.'
          : '单文件跨 Windows 和 macOS 的终端配置，统一深色配色与分屏快捷键，专门处理了 Codex CLI 里的换行和剪贴板贴图。',
        url: 'https://github.com/Sanjeever/wezterm-config',
        links: [
          {
            label: copy.value.source,
            url: 'https://github.com/Sanjeever/wezterm-config',
          },
        ],
      },
      {
        id: 'userscripts',
        name: 'Userscripts',
        summary: isEnglish.value
          ? 'Personal Tampermonkey scripts available together or individually, cleaning up CSDN, X, and Zhihu alongside DOM screenshot and show-password helpers.'
          : '自用 Tampermonkey 脚本合集，支持合包或按需单装，用来清理 CSDN、X 和知乎的页面干扰，附带 DOM 截图与密码显示。',
        url: 'https://github.com/Sanjeever/userscripts',
        links: [
          {
            label: copy.value.releases,
            url: 'https://github.com/Sanjeever/userscripts/releases',
          },
          {
            label: copy.value.source,
            url: 'https://github.com/Sanjeever/userscripts',
          },
        ],
      },
    ],
  },
])

function isExternal(url: string) {
  return url.startsWith('https://')
}

function markScreenshotError(id: string) {
  screenshotErrors.value[id] = true
}
</script>

<template>
  <main class="projects-paper">
    <header class="projects-header">
      <h1 class="projects-title">{{ copy.title }}</h1>
      <hr class="head-rule" />
    </header>

    <div class="projects-body">
      <section
        v-for="group in groups"
        :id="`group-${group.id}`"
        :key="group.id"
        class="project-group">
        <h2 class="group-title">{{ group.title }}</h2>

        <div v-if="group.featured?.length" class="plate-grid">
          <article
            v-for="(project, index) in group.featured"
            :key="project.id"
            class="plate-item"
            :class="{ 'plate-lead': index === 0 }">
            <a
              class="plate-frame"
              :class="`plate-${project.screenshot.tone}`"
              :href="project.screenshot.src"
              :aria-label="`${project.name} · ${copy.viewScreenshot}`"
              target="_blank"
              rel="noopener noreferrer">
              <p v-if="screenshotErrors[project.id]" class="plate-fallback">
                {{ copy.screenshotError }}
              </p>
              <img
                v-else
                :src="project.screenshot.src"
                :alt="project.screenshot.alt"
                :width="project.screenshot.width"
                :height="project.screenshot.height"
                :fetchpriority="index === 0 ? 'high' : undefined"
                :loading="index === 0 ? undefined : 'lazy'"
                decoding="async"
                @error="markScreenshotError(project.id)" />
            </a>

            <div class="plate-meta">
              <div class="plate-copy">
                <h3 class="item-title">
                  <a
                    :href="project.url"
                    target="_blank"
                    rel="noopener noreferrer">
                    <span class="title-ink">{{ project.name }}</span>
                  </a>
                </h3>
                <p class="item-summary">{{ project.summary }}</p>
              </div>

              <div class="item-links">
                <a
                  v-for="link in project.links"
                  :key="link.url"
                  :href="link.url"
                  :aria-label="`${project.name} · ${link.label}`"
                  :target="isExternal(link.url) ? '_blank' : undefined"
                  :rel="
                    isExternal(link.url) ? 'noopener noreferrer' : undefined
                  ">
                  <span>{{ link.label }}</span>
                  <span
                    class="link-arrow"
                    :class="
                      isExternal(link.url)
                        ? 'link-arrow-external'
                        : 'link-arrow-internal'
                    "
                    aria-hidden="true">
                    {{ isExternal(link.url) ? '↗' : '→' }}
                  </span>
                </a>
              </div>
            </div>
          </article>
        </div>

        <ul
          v-if="group.entries.length"
          class="entry-list"
          :class="{ 'entry-list-after-plates': group.featured?.length }"
          role="list">
          <li v-for="item in group.entries" :key="item.id" class="entry-row">
            <div class="entry-copy">
              <h3 class="item-title">
                <a :href="item.url" target="_blank" rel="noopener noreferrer">
                  <span class="title-ink">{{ item.name }}</span>
                </a>
              </h3>
              <p class="item-summary">{{ item.summary }}</p>
            </div>

            <div class="item-links">
              <a
                v-for="link in item.links"
                :key="link.url"
                :href="link.url"
                :aria-label="`${item.name} · ${link.label}`"
                :target="isExternal(link.url) ? '_blank' : undefined"
                :rel="isExternal(link.url) ? 'noopener noreferrer' : undefined">
                <span>{{ link.label }}</span>
                <span
                  class="link-arrow"
                  :class="
                    isExternal(link.url)
                      ? 'link-arrow-external'
                      : 'link-arrow-internal'
                  "
                  aria-hidden="true">
                  {{ isExternal(link.url) ? '↗' : '→' }}
                </span>
              </a>
            </div>
          </li>
        </ul>
      </section>
    </div>

    <footer class="projects-colophon">
      <a
        href="https://github.com/open-rewind"
        target="_blank"
        rel="noopener noreferrer">
        <span>{{ copy.sideBLabel }}</span>
        <span class="link-arrow link-arrow-external" aria-hidden="true">↗</span>
      </a>
    </footer>
  </main>
</template>

<style scoped>
.projects-paper {
  --plate-edge: rgb(0 0 0 / 10%);
  --plate-shadow: 0 1px 2px rgb(0 0 0 / 5%), 0 10px 28px rgb(0 0 0 / 5%);
  --plate-hover-shadow: 0 2px 6px rgb(0 0 0 / 7%), 0 16px 36px rgb(0 0 0 / 9%);
  inline-size: min(880px, 100%);
  margin-inline: auto;
  padding-block: calc(var(--vp-nav-height) + 48px) 112px;
  padding-inline: clamp(20px, 4vw, 36px);
}

:global(.dark .projects-paper) {
  --plate-edge: rgb(255 255 255 / 12%);
  --plate-shadow: 0 1px 2px rgb(0 0 0 / 28%), 0 10px 28px rgb(0 0 0 / 22%);
  --plate-hover-shadow:
    0 2px 6px rgb(0 0 0 / 34%), 0 16px 36px rgb(0 0 0 / 32%);
}

.projects-header {
  margin-block-end: 40px;
}

.projects-title {
  margin: 0;
  color: var(--vp-c-text-1);
  font-size: clamp(34px, 5vw, 44px);
  font-weight: 600;
  letter-spacing: -0.03em;
  line-height: 1.15;
}

.head-rule {
  inline-size: 100%;
  block-size: 1px;
  margin-block: 28px 0;
  border: 0;
  background-color: var(--vp-c-text-1);
  opacity: 0.12;
}

.projects-body {
  display: flex;
  flex-direction: column;
  gap: 64px;
}

.project-group {
  display: flex;
  flex-direction: column;
}

.group-title {
  margin: 0 0 24px;
  color: var(--vp-c-text-3);
  font-family: var(--vp-font-family-mono);
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 0.04em;
}

.plate-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 44px 32px;
}

.plate-item {
  display: flex;
  min-inline-size: 0;
  flex-direction: column;
}

.plate-lead {
  grid-column: 1 / -1;
}

.plate-frame {
  position: relative;
  display: grid;
  aspect-ratio: 15 / 10;
  overflow: clip;
  place-items: center;
  border-radius: var(--boundless-radius);
  background: var(--vp-c-bg-soft);
  box-shadow:
    0 0 0 1px var(--plate-edge),
    var(--plate-shadow);
  text-decoration: none;
  transform: translateZ(0);
  transition:
    box-shadow 220ms cubic-bezier(0.16, 1, 0.3, 1),
    transform 220ms cubic-bezier(0.16, 1, 0.3, 1);
}

.plate-lead .plate-frame {
  aspect-ratio: 16 / 10;
}

.plate-frame img {
  position: absolute;
  inset: 0;
  display: block;
  inline-size: 100%;
  block-size: 100%;
  object-fit: cover;
  object-position: top;
}

:global(.dark .projects-paper .plate-light img) {
  filter: brightness(0.95);
}

.plate-fallback {
  margin: 0;
  color: var(--vp-c-text-3);
  font-family: var(--vp-font-family-mono);
  font-size: 12px;
}

.plate-meta {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 14px;
  margin-block-start: 18px;
}

.plate-lead .plate-meta {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: baseline;
  gap: 12px 32px;
  margin-block-start: 20px;
}

.plate-copy,
.entry-copy {
  min-inline-size: 0;
}

.item-title {
  margin: 0;
  color: var(--vp-c-text-1);
  font-size: 19px;
  font-weight: 600;
  letter-spacing: -0.02em;
  line-height: 1.35;
}

.plate-lead .item-title {
  font-size: 22px;
}

.item-title a {
  color: inherit;
  text-decoration: none;
}

.title-ink {
  background-image: linear-gradient(
    to right,
    var(--vp-c-brand-1) 0%,
    var(--vp-c-brand-1) 100%
  );
  background-position: 0 100%;
  background-size: 0% 1px;
  background-repeat: no-repeat;
  transition:
    color 160ms ease,
    background-size 220ms ease;
}

.item-title a:hover .title-ink,
.item-title a:focus-visible .title-ink {
  color: var(--vp-c-brand-1);
  background-size: 100% 1px;
}

.item-summary {
  max-inline-size: 62ch;
  margin: 8px 0 0;
  color: var(--vp-c-text-2);
  font-size: 15px;
  line-height: 1.72;
  text-wrap: pretty;
}

.item-links {
  display: flex;
  flex-wrap: wrap;
  flex-wrap: balance;
  align-items: center;
  gap: 4px 18px;
  font-family: var(--vp-font-family-mono);
  font-size: 12.5px;
}

.plate-item:not(.plate-lead) .item-links {
  margin-block-start: auto;
}

.item-links a {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-block-size: 28px;
  color: var(--vp-c-text-2);
  text-decoration: none;
  transition: color 160ms ease;
}

.item-links a:hover,
.item-links a:focus-visible {
  color: var(--vp-c-brand-1);
}

.link-arrow {
  font-size: 0.92em;
  opacity: 0.68;
  transition:
    opacity 160ms ease,
    transform 180ms cubic-bezier(0.16, 1, 0.3, 1);
}

.item-links a:hover .link-arrow-external,
.projects-colophon a:hover .link-arrow-external {
  opacity: 1;
  transform: translate3d(1px, -1px, 0);
}

.item-links a:hover .link-arrow-internal {
  opacity: 1;
  transform: translate3d(2px, 0, 0);
}

.entry-list {
  display: flex;
  flex-direction: column;
  gap: 28px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.entry-list-after-plates {
  margin-block-start: 44px;
}

.entry-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: baseline;
  gap: 8px 32px;
}

.entry-row .item-links {
  justify-content: flex-end;
  white-space: nowrap;
}

.projects-colophon {
  margin-block-start: 88px;
}

.projects-colophon a {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-block-size: 28px;
  color: var(--vp-c-text-3);
  font-family: var(--vp-font-family-mono);
  font-size: 12px;
  text-decoration: none;
  transition: color 160ms ease;
}

.projects-colophon a:hover,
.projects-colophon a:focus-visible {
  color: var(--vp-c-brand-1);
}

.projects-paper a:focus-visible {
  outline: 2px solid var(--vp-c-brand-1);
  outline-offset: 4px;
  border-radius: 2px;
}

@media (hover: hover) and (pointer: fine) {
  .plate-frame:hover {
    box-shadow:
      0 0 0 1px var(--plate-edge),
      var(--plate-hover-shadow);
    transform: translateY(-2px);
  }

  .plate-frame:active {
    transform: translateY(0);
    transition-duration: 80ms;
  }
}

@media (pointer: coarse) {
  .item-links a,
  .projects-colophon a {
    min-block-size: 44px;
  }
}

@media (max-width: 720px) {
  .projects-paper {
    padding-block: calc(var(--vp-nav-height) + 32px) 80px;
  }

  .projects-header {
    margin-block-end: 32px;
  }

  .projects-body {
    gap: 52px;
  }

  .plate-grid {
    grid-template-columns: 1fr;
    gap: 36px;
  }

  .plate-lead .plate-meta,
  .entry-row {
    grid-template-columns: 1fr;
    gap: 10px;
  }

  .entry-row .item-links {
    justify-content: flex-start;
  }

  .entry-list-after-plates {
    margin-block-start: 36px;
  }

  .projects-colophon {
    margin-block-start: 64px;
  }
}
</style>
