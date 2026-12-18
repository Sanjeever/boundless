<script setup lang="ts">
import { computed } from 'vue'
import { useData } from 'vitepress'
import { HeartFilledIcon } from 'tdesign-icons-vue-next'
import FooterStats from './FooterStats.vue'

const { lang } = useData()
const isEnglish = computed(() => lang.value.startsWith('en'))
const about = computed(() => (isEnglish.value ? '/en/about' : '/about'))
const year = new Date().getFullYear()
</script>

<template>
  <footer class="site-footer">
    <div class="signature">
      <span>© 2025–{{ year }}</span>
      <a :href="about">Sanjeev</a>
      <a
        class="ripple"
        href="https://fromlian.top"
        target="_blank"
        rel="noopener noreferrer">
        <HeartFilledIcon size="15px" aria-hidden="true" />
        <span>{{ isEnglish ? 'Ripple' : '涟漪' }}</span>
      </a>
    </div>
    <nav :aria-label="isEnglish ? 'Footer' : '页脚'">
      <a :href="`${about}#support`">{{ isEnglish ? 'Support' : '支持' }}</a>
      <a href="https://geekring.net/">Geekring</a>
      <FooterStats />
    </nav>
  </footer>
</template>

<style scoped>
.site-footer,
.signature,
nav,
a {
  display: flex;
  align-items: center;
}

.site-footer {
  width: min(var(--boundless-width), 100% - 64px);
  margin-inline: auto;
  padding-block: 20px 32px;
  justify-content: space-between;
  color: color-mix(in srgb, var(--vp-c-text-3) 65%, var(--vp-c-text-2));
  font-size: 13px;
  line-height: 20px;
}

.signature {
  gap: 4px;
}

nav {
  gap: 24px;
}

a {
  min-height: 40px;
}

a:is(:hover, :focus-visible) {
  color: var(--vp-c-brand-2);
}

.ripple {
  position: relative;
  justify-content: center;
  width: 32px;
}

.ripple span {
  position: absolute;
  left: 100%;
  padding-left: 6px;
  white-space: nowrap;
  opacity: 0;
  pointer-events: none;
}

.ripple:is(:hover, :focus-visible, :active) {
  color: light-dark(#bb4564, #ef91ab);
}

.ripple:is(:hover, :focus-visible, :active) span {
  opacity: 1;
  pointer-events: auto;
}

@media (prefers-reduced-motion: no-preference) {
  .ripple span {
    transition: opacity 180ms ease;
  }

  .ripple:is(:hover, :focus-visible, :active)::after {
    position: absolute;
    bottom: 9px;
    width: 20px;
    height: 6px;
    border: 1px solid currentColor;
    border-radius: 50%;
    content: '';
    animation: ripple 600ms ease-out forwards;
  }

  @keyframes ripple {
    from {
      transform: scale(0.4);
      opacity: 0.8;
    }
    to {
      transform: scale(1.6);
      opacity: 0;
    }
  }
}

@media (max-width: 540px) {
  .site-footer {
    flex-direction: column;
  }
}
</style>
