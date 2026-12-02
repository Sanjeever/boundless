<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'

const src = ref('')
const domain = ref('')
const visible = ref(false)
const position = ref({ left: '0px', top: '0px' })
const panel = ref<HTMLElement>()
let active: HTMLAnchorElement | undefined
let timer: number
let closeTimer: number
let listeners: AbortController | undefined
let request: AbortController | undefined

function keepOpen() {
  clearTimeout(closeTimer)
}

function close() {
  request?.abort()
  if (src.value) URL.revokeObjectURL(src.value)
  clearTimeout(timer)
  clearTimeout(closeTimer)
  active = undefined
  visible.value = false
  src.value = ''
}

async function loadPreview(url: URL, signal: AbortSignal) {
  const target = encodeURIComponent(url.href)
  const primary =
    'https://image.thum.io/get/width/640/crop/750/noanimate/?url=' + target
  try {
    let response = await fetch(primary, { signal })
    if (response.status === 403 || response.status === 429) {
      response = await fetch(
        'https://api.microlink.io/?screenshot=true&meta=false&embed=screenshot.url&url=' +
          target,
        { signal }
      )
    }
    if (
      !response.ok ||
      !response.headers.get('content-type')?.startsWith('image/')
    )
      return
    const image = await response.blob()
    if (!signal.aborted) src.value = URL.createObjectURL(image)
  } catch (error) {
    if (!signal.aborted) console.warn('Link preview request failed', error)
  }
}

function enter(event: PointerEvent | FocusEvent) {
  if (event instanceof PointerEvent && event.pointerType === 'touch') return
  const target = event.target
  if (!(target instanceof Element)) return
  const link = target.closest<HTMLAnchorElement>('.vp-doc a[href]')
  if (
    !link ||
    (event.type === 'focusin' && !link.matches(':focus-visible')) ||
    link.matches(
      '.header-anchor, [download], .footnote-ref, .footnote-backref'
    ) ||
    link.closest('sup.footnote-ref') ||
    link.querySelector('img, picture') ||
    !link.textContent?.trim() ||
    !/^https?:$/.test(link.protocol) ||
    /\.(?:pdf|zip|gz|exe|dmg|png|jpe?g|gif|webp|svg)$/i.test(link.pathname)
  )
    return
  const url = new URL(link.href)
  if (url.origin === location.origin) {
    if (url.pathname === location.pathname && url.search === location.search)
      return
    // 截图服务需要可公开访问的站内地址。
    url.host = 'sanjeev.top'
    url.protocol = 'https:'
    url.port = ''
  }
  clearTimeout(closeTimer)
  if (active === link) return
  close()
  active = link
  timer = window.setTimeout(() => {
    domain.value = url.hostname
    request = new AbortController()
    void loadPreview(url, request.signal)
  }, 350)
}

function leave(event: PointerEvent | FocusEvent) {
  if (
    !active ||
    !(event.target instanceof Node) ||
    !active.contains(event.target)
  )
    return
  if (
    event.relatedTarget instanceof Node &&
    active.contains(event.relatedTarget)
  )
    return
  if (visible.value) closeTimer = window.setTimeout(close, 160)
  else close()
}

function show(event: Event) {
  if (
    !active ||
    !panel.value ||
    event.target !== panel.value.querySelector('img')
  )
    return
  const rect = active.getBoundingClientRect()
  const { offsetWidth: width, offsetHeight: height } = panel.value
  const below = rect.bottom + 6
  position.value = {
    left:
      Math.max(
        8,
        Math.min(rect.left, document.documentElement.clientWidth - width - 8)
      ) + 'px',
    top:
      Math.max(
        8,
        below + height + 8 <= innerHeight ? below : rect.top - height - 6
      ) + 'px',
  }
  visible.value = true
}

onMounted(() => {
  listeners = new AbortController()
  const options = { signal: listeners.signal }
  document.addEventListener('pointerover', enter, options)
  document.addEventListener('pointerout', leave, options)
  document.addEventListener('focusin', enter, options)
  document.addEventListener('focusout', leave, options)
  document.addEventListener(
    'keydown',
    e => {
      if (e.key === 'Escape') close()
    },
    options
  )
  window.addEventListener('scroll', close, { ...options, capture: true })
  window.addEventListener('resize', close, options)
})
onUnmounted(() => {
  listeners?.abort()
  close()
})
</script>

<template>
  <Teleport to="body">
    <div
      v-if="src"
      ref="panel"
      class="link-preview"
      aria-hidden="true"
      :style="{ ...position, visibility: visible ? 'visible' : 'hidden' }"
      @pointerenter="keepOpen"
      @pointerleave="close">
      <img :key="src" :src="src" alt="" @load="show" @error="close" />
      <span>{{ domain }}</span>
    </div>
  </Teleport>
</template>

<style scoped>
.link-preview {
  position: fixed;
  z-index: 35;
  width: min(320px, calc(100vw - 16px));
  overflow: hidden;
  border: 1px solid var(--vp-c-divider);
  border-radius: 8px;
  background: var(--vp-c-bg);
  box-shadow: var(--vp-shadow-2);
}
.link-preview img {
  display: block;
  width: 100%;
  aspect-ratio: 8 / 5;
  object-fit: cover;
  object-position: top;
}
.link-preview span {
  display: block;
  padding: 4px 10px;
  font-size: 12px;
  color: var(--vp-c-text-2);
}
</style>
