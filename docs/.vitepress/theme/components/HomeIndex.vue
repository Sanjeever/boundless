<script setup lang="ts">
import { computed } from 'vue'
import { useData, useRoute } from 'vitepress'
import { ArrowRightIcon, ArrowRightUpIcon } from 'tdesign-icons-vue-next'
import { data as postsEn } from '../posts-en.data.mts'
import { data as postsZh } from '../posts.data.mts'

const PAGE_SIZE = 15

const route = useRoute()
const { lang } = useData()
const isEnglish = computed(() => lang.value.startsWith('en'))
const posts = computed(() => (isEnglish.value ? postsEn : postsZh))
const totalPages = computed(() => Math.ceil(posts.value.length / PAGE_SIZE))
const currentPage = computed(() => {
  const requestedPage = Number(
    new URLSearchParams(route.query).get('page') ?? '1'
  )

  if (!Number.isInteger(requestedPage)) return 1

  return Math.min(Math.max(requestedPage, 1), totalPages.value)
})

const currentPosts = computed(() => {
  const start = (currentPage.value - 1) * PAGE_SIZE
  return posts.value.slice(start, start + PAGE_SIZE)
})

const lead = computed(() => currentPage.value === 1 && currentPosts.value[0])
const listedPosts = computed(() =>
  lead.value ? currentPosts.value.slice(1) : currentPosts.value
)

const copy = computed(() =>
  isEnglish.value
    ? {
        latest: 'Latest',
        read: 'Read article',
        index: 'Recent writing',
        archive: 'All articles',
        cover:
          'A vermilion sun over clouds, Mount Fuji, waves and record grooves',
        pageTitle: (page: number) => `Index · Page ${page}`,
        previous: '← Prev',
        next: 'Next →',
        pagination: 'Pagination',
      }
    : {
        latest: '最新文章',
        read: '阅读全文',
        index: '近期文章',
        archive: '全部归档',
        cover: '朱红色落日横跨暮云、富士山、海浪与唱片刻纹的拼贴画',
        pageTitle: (page: number) => `文章目次 · 第 ${page} 页`,
        previous: '← 上一页',
        next: '下一页 →',
        pagination: '文章分页',
      }
)

const homePath = computed(() => (isEnglish.value ? '/en/' : '/'))

function pageHref(page: number) {
  return page === 1 ? homePath.value : `${homePath.value}?page=${page}`
}

function dateTime(timestamp: number) {
  return new Date(timestamp).toISOString().slice(0, 10)
}
</script>

<template>
  <main class="home-paper">
    <article v-if="lead" class="lead">
      <div>
        <div class="lead-meta">
          <span>{{ copy.latest }}</span>
          <time :datetime="dateTime(lead.date.time)">
            {{ lead.date.string }}
          </time>
        </div>
        <h1>
          <a :href="lead.url">{{ lead.title }}</a>
        </h1>
        <div v-if="lead.excerpt" class="excerpt" v-html="lead.excerpt" />
        <span class="read-link" aria-hidden="true">
          {{ copy.read }}
          <ArrowRightIcon size="20px" />
        </span>
      </div>
      <img
        class="cover"
        src="/images/boundless.webp"
        width="1344"
        height="756"
        fetchpriority="high"
        :alt="copy.cover" />
    </article>

    <section v-if="listedPosts.length" aria-labelledby="index-title">
      <header class="index-heading">
        <h2 v-if="lead" id="index-title">{{ copy.index }}</h2>
        <h1 v-else id="index-title">{{ copy.pageTitle(currentPage) }}</h1>
        <a :href="`${homePath}archive`">
          {{ copy.archive }}
          <ArrowRightUpIcon size="16px" aria-hidden="true" />
        </a>
      </header>
      <ul class="post-list">
        <li v-for="post in listedPosts" :key="post.url">
          <a :href="post.url" class="post-link">
            <time :datetime="dateTime(post.date.time)">
              {{ post.date.string }}
            </time>
            <span class="post-title">{{ post.title }}</span>
            <span class="post-tags">
              {{ post.tags.slice(0, 2).join(' · ') }}
            </span>
            <ArrowRightUpIcon
              class="post-arrow"
              size="18px"
              aria-hidden="true" />
          </a>
        </li>
      </ul>
    </section>

    <nav
      v-if="totalPages > 1"
      class="paper-pagination"
      :aria-label="copy.pagination">
      <a
        v-if="currentPage > 1"
        class="page-nav prev"
        :href="pageHref(currentPage - 1)">
        {{ copy.previous }}
      </a>
      <span v-else class="page-nav prev disabled">{{ copy.previous }}</span>

      <div class="page-numbers">
        <a
          v-for="page in totalPages"
          :key="page"
          :href="pageHref(page)"
          class="page-number"
          :class="{ active: page === currentPage }"
          :aria-current="page === currentPage ? 'page' : undefined">
          {{ page }}
        </a>
      </div>

      <a
        v-if="currentPage < totalPages"
        class="page-nav next"
        :href="pageHref(currentPage + 1)">
        {{ copy.next }}
      </a>
      <span v-else class="page-nav next disabled">{{ copy.next }}</span>
    </nav>
  </main>
</template>

<style scoped>
.home-paper {
  width: min(var(--boundless-width), 100% - 64px);
  margin-inline: auto;
  padding-block: clamp(36px, 4.5vw, 72px) 88px;
}

.lead {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
  gap: clamp(36px, 5vw, 76px);
  align-items: center;
  margin-bottom: clamp(56px, 6vw, 88px);
}

.lead-meta,
.read-link,
.index-heading,
.index-heading a {
  display: flex;
  align-items: center;
}

.lead-meta {
  gap: 18px;
  font-size: 13px;
}

.lead-meta span {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--vp-c-brand-1);
  font-weight: 600;
  letter-spacing: 0.07em;
  text-transform: uppercase;
}

.lead-meta span::before {
  content: '';
  width: 8px;
  height: 8px;
  background: var(--boundless-sun);
  border-radius: 50%;
}

time {
  color: var(--vp-c-text-3);
  font: 12px/1.6 var(--vp-font-family-mono);
  font-variant-numeric: tabular-nums;
}

.lead h1 {
  margin-block: 18px;
  font: 700 clamp(38px, 4.2vw, 60px)/1.2 var(--boundless-serif);
  letter-spacing: -0.035em;
  text-wrap: balance;
  overflow-wrap: anywhere;
}

.lead h1 a::after {
  position: absolute;
  inset: 0;
  content: '';
}

.excerpt {
  position: relative;
  color: var(--vp-c-text-2);
  font-size: 16px;
  line-height: 1.95;
  text-wrap: pretty;
}

.excerpt :deep(p) {
  margin: 0;
}

.excerpt :deep(a) {
  color: var(--vp-c-brand-1);
  text-decoration: underline;
}

:lang(en) .excerpt {
  font: 18px/1.6 var(--boundless-serif);
}

.read-link {
  gap: 10px;
  width: fit-content;
  margin-top: 26px;
  font-size: 14px;
  font-weight: 600;
}

.read-link svg {
  color: var(--vp-c-brand-1);
  transition: transform 180ms ease;
}

.lead:has(a:is(:hover, :focus-visible)) .read-link svg {
  transform: translateX(5px);
}

.cover {
  width: 100%;
  height: auto;
  aspect-ratio: 1.62;
  object-fit: cover;
  object-position: 57% center;
}

.index-heading {
  justify-content: space-between;
  gap: 20px;
  padding-bottom: 18px;
  border-bottom: 1px solid var(--vp-c-text-1);
}

.index-heading :is(h1, h2) {
  font: 700 26px/1.3 var(--boundless-serif);
  letter-spacing: -0.025em;
}

.index-heading a {
  gap: 6px;
  color: var(--vp-c-text-2);
  font-size: 13px;
  white-space: nowrap;
}

.post-list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.post-link {
  display: grid;
  grid-template-columns: 104px minmax(0, 1fr) auto 18px;
  align-items: center;
  gap: 24px;
  padding-block: 22px;
  border-bottom: 1px solid var(--vp-c-divider);
}

.post-title {
  font: 600 20px/1.5 var(--boundless-serif);
  overflow-wrap: anywhere;
}

.home-paper a:is(:hover, :focus-visible),
.post-link:is(:hover, :focus-visible) .post-arrow {
  color: var(--vp-c-brand-1);
}

.post-tags {
  color: var(--vp-c-text-3);
  font-size: 13px;
}

.post-arrow {
  color: var(--vp-c-text-3);
  transition: transform 180ms ease;
}

.post-link:is(:hover, :focus-visible) .post-arrow {
  transform: translate(2px, -2px);
}

/* Pagination */
.paper-pagination {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-top: 36px;
  font-family: var(--vp-font-family-mono);
  font-size: 13px;
}

.page-nav {
  color: var(--vp-c-text-2);
  text-decoration: none;
  padding: 4px 8px;
  border-radius: var(--boundless-radius);
  transition:
    color 150ms ease,
    background-color 150ms ease;
}

.page-nav:hover:not(.disabled) {
  color: var(--vp-c-brand-1);
  background: var(--vp-c-brand-soft);
}

.page-nav.disabled {
  color: var(--vp-c-text-3);
  opacity: 0.4;
  cursor: not-allowed;
}

.page-numbers {
  display: flex;
  align-items: center;
  gap: 6px;
}

.page-number {
  min-width: 28px;
  height: 28px;
  display: grid;
  place-items: center;
  border-radius: var(--boundless-radius);
  color: var(--vp-c-text-2);
  text-decoration: none;
  transition:
    color 150ms ease,
    background-color 150ms ease;
}

.page-number:hover {
  color: var(--vp-c-text-1);
  background: var(--vp-c-bg-soft);
}

.page-number.active {
  color: var(--vp-c-brand-1);
  background: var(--vp-c-brand-soft);
  font-weight: 600;
}

@media (max-width: 840px) {
  .lead {
    grid-template-columns: 1fr;
    gap: 28px;
    margin-bottom: 48px;
  }

  .cover {
    grid-row: 1;
    aspect-ratio: 16 / 9;
  }
}

@media (max-width: 680px) {
  .home-paper {
    width: calc(100% - 40px);
    padding-block: 20px 56px;
  }

  .lead h1 {
    margin-block: 12px;
  }

  .read-link {
    margin-top: 18px;
  }

  .index-heading :is(h1, h2) {
    font-size: 22px;
  }

  .post-link {
    grid-template-columns: auto 1fr 18px;
    gap: 6px 16px;
    padding-block: 18px;
  }

  .post-title {
    grid-area: 1 / 1 / 2 / 3;
    font-size: 18px;
  }

  .post-tags {
    font-size: 12px;
  }

  .post-arrow {
    grid-area: 1 / 3;
  }

  .paper-pagination,
  .page-numbers {
    gap: 2px;
  }
}
</style>
