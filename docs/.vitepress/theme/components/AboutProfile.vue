<script setup lang="ts">
import { computed, onUnmounted, ref } from 'vue'
import { useData, withBase } from 'vitepress'
import { CheckIcon, CopyIcon } from 'tdesign-icons-vue-next'

interface TextSegment {
  text: string
  href?: string
  external?: boolean
  tag?: 'strong' | 'em'
  className?: string
}

const { lang } = useData()
const isEnglish = computed(() => lang.value.startsWith('en'))
const wallets = [
  {
    id: 'solana',
    name: 'Solana',
    address: 'C5zyA7QViWxX6UWNtBCpzKvP4aW3xCmi7TCyQ9J4GeLF',
    tokens: [
      { symbol: 'USDC', icon: 'usdc.svg' },
      { symbol: 'USDT', icon: 'usdt.svg' },
      { symbol: 'SOL', icon: 'solana.svg' },
    ],
  },
  {
    id: 'base',
    name: 'Base',
    address: '0xfae7d32e759e9feb4e61acd1dbba7b362ec2361e',
    tokens: [
      { symbol: 'USDC', icon: 'usdc.svg' },
      { symbol: 'ETH', icon: 'eth.png' },
    ],
  },
  {
    id: 'bitcoin',
    name: 'Bitcoin Native SegWit',
    address: 'bc1qct6a0npyqqqf8q4c94rth6536xkqjrtrrseph2',
    tokens: [{ symbol: 'BTC', icon: 'bitcoin.svg' }],
  },
]
const activeWallet = ref('')
const copyState = ref<'idle' | 'copied' | 'error'>('idle')
const copyAnnouncement = ref('')
let lastCopyAnnouncement = ''
let copyTimer: ReturnType<typeof setTimeout> | undefined

async function copyAddress(wallet: (typeof wallets)[number]) {
  clearTimeout(copyTimer)
  activeWallet.value = wallet.id
  copyState.value = 'idle'

  try {
    await navigator.clipboard.writeText(wallet.address)
    copyState.value = 'copied'
    const message = `${wallet.name}: ${copy.value.copied}`
    copyAnnouncement.value =
      lastCopyAnnouncement === message ? `${message}\u00a0` : message
    lastCopyAnnouncement = copyAnnouncement.value
    copyTimer = setTimeout(() => {
      copyState.value = 'idle'
      copyAnnouncement.value = ''
    }, 2000)
  } catch {
    copyState.value = 'error'
  }
}

onUnmounted(() => clearTimeout(copyTimer))

const copy = computed<{
  title: string
  bio: TextSegment[]
  role: string
  contact: string
  emailLabel: string
  rssTitle: string
  rssSegments: TextSegment[]
  support: string
  qrAlt: string
  copyAddress: string
  copied: string
  copyError: string
}>(() =>
  isEnglish.value
    ? {
        title: 'About',
        bio: [
          { text: 'Sanjeev', tag: 'strong' },
          {
            text: ' is a full-stack software engineer working primarily with Go, TypeScript, and Java. Most of his tools start from small, concrete problems: desktop utilities, self-hosted apps, and tooling around AI coding workflows, collected on the ',
          },
          { text: 'projects', href: '/en/projects' },
          {
            text: ' page. He is drawn to the candor of Wang Xiaobo’s essays and the lightness and white space of Italo Calvino’s fiction. He listens to music for arrangement and mood more than lyrics, and keeps a ',
          },
          { text: 'records wall', href: '/en/albums' },
          {
            text: ' of full albums he has listened through. His name comes from the Sanskrit word ',
          },
          { text: 'saṃjīva', tag: 'em', className: 'sanskrit' },
          { text: ' in the ' },
          {
            text: 'Monier-Williams Sanskrit-English Dictionary',
            href: 'https://www.tuninst.net/SED-MW/download-prem/s.htm',
            external: true,
          },
          {
            text: ' (“living,” “revival,” “bringing to life”). The site’s title, ',
          },
          { text: 'Boundless (无垠)', tag: 'strong' },
          { text: ', also comes from dictionaries, where the ' },
          {
            text: 'Revised Mandarin Chinese Dictionary',
            href: 'https://dict.revised.moe.edu.tw/dictView.jsp?ID=159386&la=0&powerMode=0',
            external: true,
          },
          { text: ' defines 无垠 as “vast and without boundaries” and the ' },
          {
            text: 'American Heritage Dictionary',
            href: 'https://www.ahdictionary.com/word/search.html?q=boundless',
            external: true,
          },
          {
            text: ' defines boundless as “being without boundaries or limits.”',
          },
        ],
        role: 'Full-Stack Software Engineer / Blogger',
        contact: 'Contact',
        emailLabel: 'Email',
        rssTitle: 'RSS',
        rssSegments: [
          { text: 'Subscribe to English posts via ' },
          { text: 'RSS', href: '/feed-en.xml', external: true },
          { text: '. The Chinese feed is at ' },
          { text: '/feed.xml', href: '/feed.xml', external: true },
          { text: '.' },
        ],
        support: 'Support',
        qrAlt: 'receiving address QR code',
        copyAddress: 'Copy address',
        copied: 'Copied',
        copyError: 'Copy failed. Please copy the address manually.',
      }
    : {
        title: '关于',
        bio: [
          { text: 'Sanjeev', tag: 'strong' },
          {
            text: ' 是一名全栈软件工程师，主力使用 Go、TypeScript 和 Java。他习惯从具体的小问题出发，写桌面工具、自托管应用与 AI 编程周边，大多收在',
          },
          { text: '项目', href: '/projects' },
          {
            text: '页。他喜欢王小波杂文的坦荡和卡尔维诺小说的轻盈留白；听音乐不太留意歌词，更在意编曲与旋律里的情绪，在站内留着一面听过整张的',
          },
          { text: '唱片墙', href: '/albums' },
          { text: '。名字取自' },
          {
            text: '《Monier-Williams 梵英词典》',
            href: 'https://www.tuninst.net/SED-MW/download-prem/s.htm',
            external: true,
          },
          { text: '里的梵语词 ' },
          { text: 'saṃjīva', tag: 'em', className: 'sanskrit' },
          { text: '，意为活着、复苏与赋予生机。博客名「' },
          { text: '无垠 Boundless', tag: 'strong' },
          { text: '」也翻词典定下，' },
          {
            text: '《重編國語辭典修訂本》',
            href: 'https://dict.revised.moe.edu.tw/dictView.jsp?ID=159386&la=0&powerMode=0',
            external: true,
          },
          { text: '释为“遼遠而無邊際”，' },
          {
            text: '《美国传统英语词典》',
            href: 'https://www.ahdictionary.com/word/search.html?q=boundless',
            external: true,
          },
          { text: '释为“Being without boundaries or limits”。' },
        ],
        role: '全栈软件工程师 / 博主',
        contact: '联系方式',
        emailLabel: '邮箱',
        rssTitle: '订阅',
        rssSegments: [
          { text: '通过 ' },
          { text: 'RSS', href: '/feed.xml', external: true },
          { text: ' 订阅中文文章，英文版见 ' },
          { text: '/feed-en.xml', href: '/feed-en.xml', external: true },
          { text: '。' },
        ],
        support: '支持',
        qrAlt: '收款地址二维码',
        copyAddress: '复制地址',
        copied: '已复制',
        copyError: '复制失败，请手动复制地址。',
      }
)
</script>

<template>
  <main class="about-paper">
    <header class="about-header">
      <h1 class="about-title">{{ copy.title }}</h1>
    </header>

    <article class="about-content">
      <p class="about-bio">
        <template v-for="(part, index) in copy.bio" :key="index">
          <a
            v-if="part.href"
            :href="part.href"
            :target="part.external ? '_blank' : undefined"
            :rel="part.external ? 'noopener noreferrer' : undefined">
            {{ part.text }}
          </a>
          <strong v-else-if="part.tag === 'strong'">{{ part.text }}</strong>
          <em v-else-if="part.tag === 'em'" :class="part.className">
            {{ part.text }}
          </em>
          <template v-else>{{ part.text }}</template>
        </template>
      </p>

      <p class="about-role">{{ copy.role }}</p>

      <nav class="about-contact" :aria-label="copy.contact">
        <span class="contact-label">{{ copy.emailLabel }}:</span>
        <a href="mailto:hi@sanjeev.top">hi@sanjeev.top</a>
        <span class="sep">·</span>
        <a
          href="https://github.com/Sanjeever"
          target="_blank"
          rel="noopener noreferrer">
          GitHub
        </a>
        <span class="sep">·</span>
        <a
          href="https://github.com/open-rewind"
          target="_blank"
          rel="noopener noreferrer">
          Side B
        </a>
      </nav>
    </article>

    <section class="about-section" aria-labelledby="rss-title">
      <h2 id="rss-title" class="section-title">{{ copy.rssTitle }}</h2>
      <p class="section-copy">
        <template v-for="(part, index) in copy.rssSegments" :key="index">
          <a
            v-if="part.href"
            :href="part.href"
            target="_blank"
            rel="noopener noreferrer">
            {{ part.text }}
          </a>
          <template v-else>{{ part.text }}</template>
        </template>
      </p>
    </section>

    <section id="support" class="support" aria-labelledby="support-title">
      <h2 id="support-title" class="support-title">{{ copy.support }}</h2>
      <div class="support-wallets">
        <section
          v-for="wallet in wallets"
          :key="wallet.id"
          class="support-wallet"
          :aria-labelledby="`${wallet.id}-title`">
          <div class="wallet-details">
            <div class="wallet-heading">
              <img
                class="network-logo"
                :src="withBase(`/images/crypto/${wallet.id}.svg`)"
                alt=""
                width="20"
                height="20" />
              <h3 :id="`${wallet.id}-title`">{{ wallet.name }}</h3>
            </div>
            <ul class="support-tokens">
              <li v-for="token in wallet.tokens" :key="token.symbol">
                <img
                  :src="withBase(`/images/crypto/${token.icon}`)"
                  alt=""
                  width="16"
                  height="16" />
                <span>{{ token.symbol }}</span>
              </li>
            </ul>
            <div class="wallet-address">
              <code class="support-address">{{ wallet.address }}</code>
              <button
                class="copy-address"
                type="button"
                :aria-label="`${wallet.name}: ${copy.copyAddress}`"
                :title="
                  activeWallet === wallet.id && copyState === 'copied'
                    ? copy.copied
                    : copy.copyAddress
                "
                @click="copyAddress(wallet)">
                <CheckIcon
                  v-if="activeWallet === wallet.id && copyState === 'copied'"
                  aria-hidden="true" />
                <CopyIcon v-else aria-hidden="true" />
              </button>
            </div>
            <p
              v-if="activeWallet === wallet.id && copyState === 'error'"
              class="copy-error"
              role="alert">
              {{ copy.copyError }}
            </p>
          </div>
          <img
            class="support-qr"
            :src="withBase(`/images/${wallet.id}-support.png`)"
            :alt="`${wallet.name} ${copy.qrAlt}`"
            width="96"
            height="96" />
        </section>
      </div>
      <span class="copy-announcement" role="status">
        {{ copyAnnouncement }}
      </span>
    </section>
  </main>
</template>

<style scoped>
.about-paper {
  width: min(740px, 100%);
  margin-inline: auto;
  padding: var(--boundless-page-top) clamp(20px, 4vw, 36px) 112px;
}

.about-header {
  margin-bottom: 28px;
}

.about-title {
  margin: 0;
  color: var(--vp-c-text-1);
  font-size: clamp(34px, 5vw, 44px);
  font-weight: 600;
  letter-spacing: -0.03em;
  line-height: 1.15;
}

.about-bio {
  margin: 0;
  color: var(--vp-c-text-1);
  font-size: 17px;
  line-height: 1.88;
}

.sanskrit {
  font-style: italic;
  font-family: Georgia, serif;
}

.about-role {
  margin: 24px 0 0;
  color: var(--vp-c-text-2);
  font-size: 15px;
  line-height: 1.7;
}

.about-contact {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 10px;
  margin-top: 10px;
  font-family: var(--vp-font-family-mono);
  font-size: 14px;
  color: var(--vp-c-text-3);
}

.contact-label {
  color: var(--vp-c-text-2);
}

.about-content a,
.about-section a {
  color: var(--vp-c-brand-1);
  text-decoration: underline;
  text-decoration-thickness: 1px;
  text-underline-offset: 3px;
  transition: color 150ms ease;
}

.about-content a:hover,
.about-section a:hover {
  color: var(--vp-c-brand-2);
}

.about-paper a:focus-visible,
.copy-address:focus-visible {
  outline: 2px solid var(--vp-c-brand-1);
  outline-offset: 3px;
  border-radius: 3px;
}

.sep {
  opacity: 0.45;
}

.about-section {
  margin-top: 44px;
}

.section-title {
  margin: 0 0 10px;
  color: var(--vp-c-text-1);
  font-size: 17px;
  font-weight: 600;
  line-height: 1.4;
}

.section-copy {
  margin: 0;
  color: var(--vp-c-text-2);
  font-size: 15px;
  line-height: 1.8;
}

.support {
  margin-top: 56px;
  scroll-margin-top: calc(var(--vp-nav-height) + 24px);
}

.support-title {
  margin: 0;
  color: var(--vp-c-text-3);
  font-family: var(--vp-font-family-mono);
  font-size: 13px;
  font-weight: 500;
  letter-spacing: 0.04em;
  line-height: 1.4;
}

.support-wallets {
  display: grid;
  gap: 28px;
  margin-top: 20px;
}

.support-wallet {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 96px;
  align-items: center;
  gap: 24px;
}

.wallet-details {
  min-inline-size: 0;
}

.wallet-heading {
  display: flex;
  align-items: center;
  gap: 8px;
}

.network-logo {
  display: block;
  inline-size: 20px;
  block-size: 20px;
  object-fit: contain;
}

.wallet-heading h3 {
  margin: 0;
  color: var(--vp-c-text-2);
  font-size: 14px;
  font-weight: 500;
  line-height: 1.4;
}

.support-tokens {
  display: flex;
  flex-wrap: wrap;
  gap: 14px;
  margin: 10px 0 0;
  padding: 0;
  list-style: none;
  color: var(--vp-c-text-3);
  font-size: 12.5px;
}

.support-tokens li {
  display: flex;
  align-items: center;
  gap: 5px;
}

.support-tokens img {
  display: block;
  inline-size: 16px;
  block-size: 16px;
  object-fit: contain;
}

.wallet-address {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 44px;
  align-items: center;
  gap: 8px;
  margin-top: 6px;
}

.support-address {
  display: block;
  color: var(--vp-c-text-3);
  font-family: var(--vp-font-family-mono);
  font-size: 12.5px;
  line-height: 1.7;
  overflow-wrap: anywhere;
  user-select: all;
}

.copy-address {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 44px;
  min-height: 44px;
  border-radius: 6px;
  color: var(--vp-c-text-3);
  cursor: pointer;
}

.copy-address .t-icon {
  flex: none;
  font-size: 16px;
}

@media (hover: hover) and (pointer: fine) {
  .copy-address:hover {
    color: var(--vp-c-text-1);
    background: var(--vp-c-default-soft);
  }
}

.copy-announcement {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.copy-error {
  margin: 8px 0 0;
  color: var(--vp-c-danger-1);
  font-size: 13px;
}

.support-qr {
  display: block;
  inline-size: 96px;
  block-size: 96px;
  padding: 4px;
  background: #fff;
}

@media (max-width: 640px) {
  .about-section {
    margin-top: 36px;
  }

  .support {
    margin-top: 44px;
  }
}

@media (max-width: 480px) {
  .support-wallet {
    grid-template-columns: minmax(0, 1fr);
    gap: 16px;
  }

  .support-qr {
    justify-self: start;
  }
}
</style>
