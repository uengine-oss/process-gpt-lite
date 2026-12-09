<script setup>
// The evidence under an answer a browser task researched (server lib/webEvidence.js — change web-answer-evidence): the answer's own words
// above are the summary; here one card per item the browser kept — a small picture of that part of the page (pressed: the app's picture
// viewer), its name, its values as the page showed them (one the server did not find on that page says so), one line of why, and the page
// it came from — then the pages the task opened, as references. 2026-12-09: 「메뉴들의 일부를 여기 좀 보여준다든지, 전체적으로 뭔가 요약을
// 하고 레퍼런스도 좀 있고」. Everything here is plain text from the message (no HTML); a link is followed only when it is a web address.
import { computed } from 'vue'
import { useApp } from '../stores/app.js'
import { safeHref } from '../safeMarkdown.js'

const props = defineProps({ evidence: { type: Object, required: true } })
const app = useApp()
const web = (u) => (/^https?:\/\//i.test(String(u || '')) && safeHref(u) ? u : '')
const items = computed(() => (props.evidence?.items || []).filter((x) => x?.title).map((x) => ({ ...x, href: web(x.url), src: x.pic ? `data:image/jpeg;base64,${x.pic}` : '' })))
const sources = computed(() => (props.evidence?.sources || []).map((s) => ({ ...s, href: web(s.url) })).filter((s) => s.href))
const hosts = computed(() => new Set(items.value.map((x) => x.host).filter(Boolean)).size)
// (one text node — the English mode's translator reads it whole: src/i18n/ko-en.json patterns)
const head = computed(() => `근거 · ${items.value.length}개${hosts.value ? ` · ${hosts.value}곳에서` : ''}`)

// the picture, larger: the app's viewer (MediaViewer.vue). A blob address — a data: address does not open in a new tab
function enlarge(x) {
  let url = x.src
  try {
    const bin = atob(x.pic)
    const buf = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i)
    url = URL.createObjectURL(new Blob([buf], { type: 'image/jpeg' }))
  } catch { /* the data address, as it is */ }
  app.media = { kind: 'image', url, name: `${x.title}${x.host ? ` · ${x.host}` : ''}.jpg`, type: 'image/jpeg', editWith: '', edit: null }
}
</script>

<template>
  <section v-if="items.length" class="ev" data-test="evidence" :data-items="items.length">
    <p class="head" data-test="evidence-head">{{ head }}</p>
    <div class="cards">
      <article v-for="x in items" :key="x.id" class="card" data-test="evidence-card" :data-id="x.id">
        <button v-if="x.src" type="button" class="pic press" data-test="evidence-pic" :aria-label="`${x.title} 사진 크게 보기`" @click="enlarge(x)">
          <img :src="x.src" :alt="x.title" loading="lazy" />
        </button>
        <div class="body">
          <b class="title" data-no-i18n>{{ x.title }}</b>
          <dl v-if="x.values?.length" class="vals">
            <div v-for="(v, i) in x.values" :key="i" class="val" :class="{ unseen: !v.seen }" data-test="evidence-value" :data-seen="v.seen ? '1' : '0'">
              <dt v-if="v.label" data-no-i18n>{{ v.label }}</dt>
              <dd><span data-no-i18n>{{ v.text }}</span><small v-if="!v.seen" class="tag" data-test="evidence-unseen" title="이 값은 출처 페이지의 글에서 찾지 못했어요">출처에 없음</small></dd>
            </div>
          </dl>
          <p v-if="x.note" class="note" data-no-i18n>{{ x.note }}</p>
          <a v-if="x.href" class="src" :href="x.href" target="_blank" rel="noopener noreferrer" data-test="evidence-source" :title="x.page || x.url">
            <span class="host" data-no-i18n>{{ x.host }}</span><span v-if="x.page" class="pg" data-no-i18n>{{ x.page }}</span><span class="arr" aria-hidden="true">↗</span>
          </a>
        </div>
      </article>
    </div>
    <div v-if="sources.length" class="refs" data-test="evidence-refs">
      <p class="head">참고 자료</p>
      <ol>
        <li v-for="(s, i) in sources" :key="i"><a :href="s.href" target="_blank" rel="noopener noreferrer" data-test="evidence-ref"><span data-no-i18n>{{ s.title || s.host }}</span><small data-no-i18n>{{ s.host }}</small></a></li>
      </ol>
    </div>
  </section>
</template>

<style scoped>
.ev { width: min(560px, 100%); margin-top: 8px; display: flex; flex-direction: column; gap: 8px; }
.head { margin: 0 0 0 6px; font-size: 12.5px; font-weight: 600; color: var(--text-secondary); letter-spacing: .01em; }
.cards { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
@media (max-width: 560px) { .cards { grid-template-columns: minmax(0, 1fr); } }
.card { min-width: 0; display: flex; flex-direction: column; border-radius: 18px; overflow: hidden; background: var(--bubble-agent-bg); box-shadow: inset 0 0 0 1px var(--hairline);
  -webkit-backdrop-filter: blur(50px); backdrop-filter: blur(50px); }
.pic { display: block; width: 100%; padding: 0; border: 0; background: var(--cell-bg); cursor: zoom-in; }
/* the whole part the browser kept, scaled to the card (a wide row stays a row, a tall card keeps its top) — pressed: its own size */
.pic img { display: block; width: 100%; height: auto; max-height: 180px; object-fit: contain; object-position: top center; }
.body { display: flex; flex-direction: column; gap: 6px; padding: 10px 14px 12px; min-width: 0; }
.title { font-size: 15px; font-weight: 600; line-height: 1.35; color: var(--text-primary); word-break: keep-all; overflow-wrap: anywhere; }
.vals { margin: 0; display: flex; flex-direction: column; gap: 3px; }
.val { display: flex; gap: 8px; font-size: 13.5px; line-height: 1.45; min-width: 0; }
.val dt { flex: none; max-width: 40%; color: var(--text-secondary); overflow-wrap: anywhere; }
.val dd { margin: 0; min-width: 0; color: var(--text-primary); overflow-wrap: anywhere; word-break: keep-all; }
.val.unseen dd > span { color: var(--text-tertiary); }
.tag { margin-left: 6px; padding: 0 6px; border-radius: 8px; font-size: 11px; font-weight: 600; white-space: nowrap; background: rgba(255, 77, 0, .14); color: var(--color-attention); }
.note { margin: 0; font-size: 13px; line-height: 1.45; color: var(--text-secondary); overflow-wrap: anywhere; word-break: keep-all; }
.src { display: flex; align-items: baseline; gap: 6px; min-width: 0; margin-top: 2px; font-size: 12.5px; color: var(--text-secondary); text-decoration: none; }
.src .host { flex: none; font-weight: 600; color: var(--color-info); }
.src .pg { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.src .arr { flex: none; }
.src:hover .pg { text-decoration: underline; }
.refs { padding: 10px 14px; border-radius: 16px; background: var(--bubble-agent-bg); box-shadow: inset 0 0 0 1px var(--hairline); }
.refs .head { margin: 0 0 4px; }
.refs ol { margin: 0; padding-left: 20px; font-size: 13px; line-height: 1.5; }
.refs li { margin: 2px 0; }
.refs a { display: inline-flex; flex-wrap: wrap; align-items: baseline; gap: 0 6px; color: var(--text-primary); text-decoration: none; overflow-wrap: anywhere; }
.refs a:hover span { text-decoration: underline; }
.refs small { color: var(--text-tertiary); }
</style>
