<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import gsap from 'gsap'
import { format, isSameDay, startOfDay } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import type { AgendaEvent } from '@/types'

/**
 * Relógio de 24 h do dia (alternativa à grade): a meia-noite fica à esquerda, o meio-dia à direita.
 * Cada evento é uma fatia em arco; eventos simultâneos dividem o anel em faixas. SVG puro.
 */
const props = withDefaults(defineProps<{
  events: AgendaEvent[]
  date: Date
  statusById?: Record<string, 'done' | 'missed'>
  readonly?: boolean
}>(), { statusById: () => ({}), readonly: false })
const emit = defineEmits<{ (e: 'open', ev: AgendaEvent): void }>()

const C = 500, R = 360, RI = 150, A1 = 205, A2 = 348, RING = 374
const ang = (h: number) => Math.PI + (h / 24) * 2 * Math.PI
const pt = (r: number, h: number): [number, number] => [C + r * Math.cos(ang(h)), C + r * Math.sin(ang(h))]
const f1 = (n: number) => n.toFixed(1)
function sector(r1: number, r2: number, h1: number, h2: number): string {
  const lg = h2 - h1 > 12 ? 1 : 0
  const [a, b] = pt(r2, h1), [c, d] = pt(r2, h2), [e, f] = pt(r1, h2), [g, h] = pt(r1, h1)
  return `M${f1(a)} ${f1(b)}A${r2} ${r2} 0 ${lg} 1 ${f1(c)} ${f1(d)}L${f1(e)} ${f1(f)}A${r1} ${r1} 0 ${lg} 0 ${f1(g)} ${f1(h)}Z`
}

// Quatro quadrantes de 6 h (madrugada, manhã, tarde, noite), cada um num tom de superfície do próprio tema; o dia clareia até a tarde.
// Quem marca o "agora" é o amarelo, não o fundo.
const PERIODS = [
  { a: 0, b: 6, c: 'var(--surface-0)' },
  { a: 6, b: 12, c: 'var(--surface-2)' },
  { a: 12, b: 18, c: 'color-mix(in srgb, var(--surface-2) 40%, var(--line-2))' },
  { a: 18, b: 24, c: 'var(--surface-1)' },
]

const now = ref(new Date())
let timer: ReturnType<typeof setInterval> | undefined

// --- GSAP: as fatias giram para o lugar ao abrir/trocar de dia, as novas crescem, e o "agora" pulsa ---
const root = ref<HTMLElement | null>(null)
const reduce = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
let ctx: gsap.Context | null = null
let known = new Set<string>()
let dayKey = ''

function animateArcs() {
  const els = Array.from(root.value?.querySelectorAll<SVGGElement>('.arc[data-k]') ?? [])
  const fresh = new Set(els.map((e) => e.dataset.k!))
  const dk = props.date.toDateString()
  const replay = dk !== dayKey
  const targets = replay ? els : els.filter((e) => !known.has(e.dataset.k!))
  dayKey = dk
  known = fresh
  if (!targets.length) return
  ctx?.add(() => {
    gsap.from(targets, reduce
      ? { opacity: 0, duration: 0.25, clearProps: 'opacity' }
      : { opacity: 0, rotation: -18, scale: 0.92, svgOrigin: `${C} ${C}`, duration: 0.6, stagger: 0.06, ease: 'power3.out', clearProps: 'opacity,transform' })
  })
}
function pulseNow() {
  const dot = root.value?.querySelector<SVGCircleElement>('.nowdot')
  if (!dot || reduce) return
  ctx?.add(() => {
    gsap.fromTo(dot, { attr: { r: 13 } }, { attr: { r: 17 }, duration: 1.1, yoyo: true, repeat: -1, ease: 'sine.inOut' })
  })
}

onMounted(() => {
  timer = setInterval(() => { now.value = new Date() }, 30000)
  ctx = gsap.context(() => {}, root.value ?? undefined)
  animateArcs()
  pulseNow()
  if (!reduce && root.value) {
    ctx.add(() => {
      gsap.from(root.value!.querySelectorAll('.ctr'), { opacity: 0, y: 6, duration: 0.5, stagger: 0.07, ease: 'power2.out', clearProps: 'opacity,transform' })
    })
  }
})
onBeforeUnmount(() => { if (timer) clearInterval(timer); ctx?.revert(); ctx = null })

interface Slice { ev: AgendaEvent; s: number; e: number; lane: number; n: number }
/** Eventos do dia em minutos desde 00:00, distribuídos em faixas por sobreposição. */
const slices = computed<Slice[]>(() => {
  const d0 = startOfDay(props.date).getTime()
  const d1 = d0 + 86400000
  const list = props.events
    .filter((ev) => ev.start.getTime() < d1 && ev.end.getTime() > d0)
    .map((ev) => ({
      ev,
      s: Math.max(0, (ev.start.getTime() - d0) / 60000),
      e: Math.min(1440, (ev.end.getTime() - d0) / 60000),
      lane: 0, n: 1,
    }))
    .sort((a, b) => a.s - b.s || b.e - a.e)
  let ends: number[] = [], group: Slice[] = [], groupEnd = -1
  const close = () => { for (const x of group) x.n = ends.length; ends = []; group = [] }
  for (const x of list) {
    if (group.length && x.s >= groupEnd) close()
    let l = ends.findIndex((e) => e <= x.s)
    if (l < 0) { l = ends.length; ends.push(0) }
    ends[l] = x.e; x.lane = l; group.push(x); groupEnd = Math.max(groupEnd, x.e)
  }
  close()
  return list
})

const isToday = computed(() => isSameDay(props.date, now.value))
const hhmm = (d: Date) => format(d, 'HH:mm')
const key = (e: AgendaEvent) => `${e.calendarId}::${e.id}`

const arcs = computed(() => slices.value.map((x) => {
  const h1 = x.s / 60, h2 = Math.max(x.e, x.s + 10) / 60
  const w = (A2 - A1) / x.n
  const r1 = A1 + x.lane * w, r2 = r1 + w - 3
  const [tx, ty] = pt((r1 + r2) / 2, (h1 + h2) / 2)
  const span = x.e - x.s
  const max = Math.max(4, Math.round((span / 60) * 9))
  const label = span >= 45 && x.n === 1 ? (x.ev.title.length > max ? x.ev.title.slice(0, max - 1) + '…' : x.ev.title) : ''
  const status = props.statusById[key(x.ev)]
  const [dx, dy] = pt(RING, h1)
  const [lx, ly] = pt(RING + 42, h1)
  const c = Math.cos(ang(h1))
  return {
    k: key(x.ev), ev: x.ev, d: sector(r1, r2, h1, h2), tx, ty, label, dx, dy, lx, ly,
    anchor: c > 0.25 ? 'start' : c < -0.25 ? 'end' : 'middle',
    opacity: status === 'missed' ? 0.5 : 1,
    done: status === 'done',
    missed: status === 'missed',
    statusText: status === 'done' ? 'feito' : status === 'missed' ? 'perdido' : '',
    time: `${hhmm(x.ev.start)}–${hhmm(x.ev.end)}`,
    short: x.ev.title.length > 18 ? x.ev.title.slice(0, 17) + '…' : x.ev.title,
  }
}))

const arcSig = computed(() => `${props.date.getTime()}|${arcs.value.map((a) => a.k).join(',')}`)
watch(arcSig, async () => { await nextTick(); animateArcs() })
watch(() => isSameDay(props.date, now.value), async () => { await nextTick(); pulseNow() })

const nowMark = computed(() => {
  if (!isToday.value) return null
  const h = now.value.getHours() + now.value.getMinutes() / 60
  const [a, b] = pt(RI + 4, h), [c, d] = pt(R, h), [nx, ny] = pt(RING, h)
  return { a, b, c, d, nx, ny, label: hhmm(now.value) }
})
/** Divisórias dos quatro quadrantes: eixos de 00h, 06h, 12h e 18h, do centro ao anel. */
const dividers = [0, 6, 12, 18].map((h) => { const [x1, y1] = pt(RI, h), [x2, y2] = pt(R, h); return { h, x1, y1, x2, y2 } })
const ticks = Array.from({ length: 24 }, (_, h) => {
  const big = h % 6 === 0
  const [x1, y1] = pt(RING - (big ? 14 : 7), h), [x2, y2] = pt(RING + (big ? 14 : 5), h)
  return { h, big, x1, y1, x2, y2 }
})
// 00:00 e 12:00 ficam ao lado do anel, ancoradas para fora (o texto largo não invade o relógio); 06:00 e 18:00 ficam acima/abaixo.
const hourLabels = [0, 6, 12, 18].map((h) => {
  const side = h === 0 || h === 12
  const [x, y] = pt(RING + (side ? 24 : 44), h)
  return { h, x, y, anchor: h === 0 ? 'end' : h === 12 ? 'start' : 'middle' }
})
const periodIcons = [
  { h: 3, i: 'moon' }, { h: 9, i: 'sun' }, { h: 15, i: 'half' }, { h: 21, i: 'star' },
].map((p) => { const [x, y] = pt(178, p.h); return { ...p, x, y } })
const dateLabel = computed(() => format(props.date, "d MMM yyyy", { locale: ptBR }))
const weekday = computed(() => format(props.date, 'EEEE', { locale: ptBR }))
const countLabel = computed(() => {
  const n = slices.value.length
  return n ? `${n} ${n === 1 ? 'horário' : 'horários'}` : 'sem horários'
})
const summary = computed(() => arcs.value.map((a) => `${a.time} ${a.ev.title}`).join('; '))

function open(ev: AgendaEvent) { if (ev.editable && !props.readonly) emit('open', ev) }
</script>

<template>
  <div ref="root" class="clock">
    <svg viewBox="-150 -10 1300 1020" role="group" :aria-label="`Relógio de 24 horas de ${weekday}, ${dateLabel}. ${summary || 'Sem horários.'}`">
      <path v-for="p in PERIODS" :key="p.a" :d="sector(1, R, p.a, p.b)" :style="{ fill: p.c }" />
      <line v-for="d in dividers" :key="`d${d.h}`" class="div" :x1="f1(d.x1)" :y1="f1(d.y1)" :x2="f1(d.x2)" :y2="f1(d.y2)" />

      <g v-for="p in periodIcons" :key="p.h" class="pic" :transform="`translate(${f1(p.x)} ${f1(p.y)})`" aria-hidden="true">
        <path v-if="p.i === 'moon'" d="M14 -16a18 18 0 1 0 6 26a14 14 0 1 1 -6 -26z" fill="currentColor" />
        <g v-else-if="p.i === 'sun'" stroke="currentColor" stroke-width="3.5" stroke-linecap="round">
          <circle r="11" fill="currentColor" stroke="none" />
          <line v-for="a in [0, 45, 90, 135, 180, 225, 270, 315]" :key="a" x1="0" y1="-17" x2="0" y2="-23" :transform="`rotate(${a})`" />
        </g>
        <g v-else-if="p.i === 'half'" stroke="currentColor" stroke-width="3.5" stroke-linecap="round">
          <circle r="12" fill="currentColor" stroke="none" /><line x1="-22" y1="6" x2="22" y2="6" /><line x1="-14" y1="13" x2="14" y2="13" />
        </g>
        <path v-else d="M0 -18L4.5 -5.5L18 -5.5L7 2.5L11 16L0 8L-11 16L-7 2.5L-18 -5.5L-4.5 -5.5Z" fill="currentColor" />
      </g>

      <!-- fatias dos horários -->
      <g
        v-for="a in arcs"
        :key="a.k"
        class="arc"
        :data-k="a.k"
        :class="{ clickable: a.ev.editable && !readonly }"
        :role="a.ev.editable && !readonly ? 'button' : 'img'"
        :tabindex="a.ev.editable && !readonly ? 0 : undefined"
        :aria-label="`${a.time}, ${a.ev.title}${a.statusText ? `, ${a.statusText}` : ''}${a.ev.editable && !readonly ? ', editar' : ''}`"
        @click="open(a.ev)"
        @keydown.enter.prevent="open(a.ev)"
        @keydown.space.prevent="open(a.ev)"
      >
        <title>{{ a.time }} · {{ a.ev.title }}</title>
        <path :d="a.d" :fill="a.ev.color" stroke="var(--bg)" stroke-width="3" :opacity="a.opacity" />
        <text v-if="a.label" class="in" :x="f1(a.tx)" :y="f1(a.ty)" text-anchor="middle" dominant-baseline="middle">{{ a.label }}</text>
        <path v-if="a.missed" class="tick" :transform="`translate(${f1(a.tx)} ${f1(a.ty)})`" d="M-7 -7l14 14M7 -7l-14 14" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round" />
        <path v-if="a.done" class="tick" :transform="`translate(${f1(a.tx)} ${f1(a.ty)})`" d="M-7 0l5 5 9-10" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" />
      </g>

      <!-- anel externo -->
      <circle :cx="C" :cy="C" :r="RING" fill="none" stroke="var(--line-strong)" stroke-width="10" />
      <line
        v-for="t in ticks" :key="t.h"
        :x1="f1(t.x1)" :y1="f1(t.y1)" :x2="f1(t.x2)" :y2="f1(t.y2)"
        stroke="var(--text-muted)" :stroke-width="t.big ? 3 : 1.5" :opacity="t.big ? 0.8 : 0.45"
      />
      <text v-for="l in hourLabels" :key="l.h" class="hl" :x="f1(l.x)" :y="f1(l.y)" :text-anchor="l.anchor" dominant-baseline="middle">{{ String(l.h).padStart(2, '0') }}:00</text>

      <!-- pontos e rótulos (somem no celular; a lista abaixo os substitui) -->
      <g v-for="a in arcs" :key="`p${a.k}`">
        <circle :cx="f1(a.dx)" :cy="f1(a.dy)" r="9" :fill="a.ev.color" stroke="var(--bg)" stroke-width="3" />
      </g>

      <!-- agora -->
      <template v-if="nowMark">
        <line :x1="f1(nowMark.a)" :y1="f1(nowMark.b)" :x2="f1(nowMark.c)" :y2="f1(nowMark.d)" stroke="var(--accent-ink)" stroke-width="3" stroke-linecap="round" />
        <circle class="nowdot" :cx="f1(nowMark.nx)" :cy="f1(nowMark.ny)" r="13" fill="var(--bg)" stroke="var(--accent-ink)" stroke-width="7"><title>Agora, {{ nowMark.label }}</title></circle>
      </template>

      <!-- centro -->
      <circle :cx="C" :cy="C" :r="RI" fill="var(--bg)" stroke="var(--line-strong)" stroke-width="6" />
      <text class="ctr meta" :x="C" :y="C - 40" text-anchor="middle" font-size="26" font-weight="600" letter-spacing="2" fill="var(--text-muted)">{{ weekday.toUpperCase() }}</text>
      <text class="ctr big" :x="C" :y="C + 14" text-anchor="middle" font-size="64" font-weight="700">{{ isToday ? hhmm(now) : String(props.date.getDate()).padStart(2, '0') }}</text>
      <line class="meta" :x1="C - 62" :y1="C + 36" :x2="C + 62" :y2="C + 36" stroke="var(--line-strong)" stroke-width="3" />
      <text class="ctr meta" :x="C" :y="C + 74" text-anchor="middle" font-size="28" font-weight="500">{{ dateLabel }}</text>
      <text class="meta" :x="C" :y="C + 104" text-anchor="middle" font-size="18" fill="var(--text-muted)">{{ countLabel }}</text>
    </svg>

    <p class="hint">Relógio de 24 h: 00:00 à esquerda, 12:00 à direita.</p>
    <ul class="list" aria-label="Horários do dia">
      <li v-for="a in arcs" :key="`l${a.k}`">
        <time>{{ hhmm(a.ev.start) }}</time>
        <i :style="{ background: a.ev.color }" />
        <button v-if="a.ev.editable && !readonly" type="button" class="t" @click="open(a.ev)">{{ a.ev.title }}</button>
        <span v-else class="t">{{ a.ev.title }}</span>
        <span v-if="a.statusText" class="st" :class="{ ok: a.done }">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path v-if="a.done" d="m5 12 5 5 9-10" /><path v-else d="M6 6l12 12M18 6 6 18" /></svg>
          <span class="sr">{{ a.statusText }}</span>
        </span>
      </li>
      <li v-if="!arcs.length" class="empty">Nenhum horário neste dia.</li>
    </ul>
  </div>
</template>

<style scoped>
.clock { flex: 1; min-height: 0; display: flex; flex-direction: column; align-items: center; gap: 12px; overflow-y: auto; }
svg { width: 100%; max-width: 820px; height: auto; max-height: calc(100vh - 190px); display: block; overflow: visible; flex: none; }
text { font-family: inherit; }
.hl { font-family: var(--font-display); font-weight: 700; font-size: 26px; fill: var(--text); }
.ctr { font-family: var(--font-display); fill: var(--text-strong, var(--text)); }
.in { font-size: 17px; font-weight: 600; fill: #fff; paint-order: stroke; stroke: rgba(0, 0, 0, .3); stroke-width: 3px; pointer-events: none; }
.arc { transition: opacity .2s; }
.arc.clickable { cursor: pointer; }
.arc.clickable:hover { opacity: .85; }
.arc:focus-visible { outline: none; }
.arc:focus-visible path:first-of-type { stroke: var(--accent); stroke-width: 5; }
.nowdot { filter: drop-shadow(0 0 8px var(--accent)); }
.pic { color: var(--text-dim); opacity: .8; }
.hint { margin: 0; color: var(--text-muted); font-size: var(--fs-caption); text-align: center; }
.div { stroke: var(--line-strong); stroke-width: 2.5; }
.list { display: none; list-style: none; margin: 0; padding: 0; width: 100%; }
.list li { display: grid; grid-template-columns: 64px 12px minmax(0, 1fr) auto; gap: 12px; align-items: center; min-height: 48px; border-bottom: 1px solid var(--line); }
.list time { font-family: var(--font-display); font-size: var(--fs-title, 18px); font-weight: 700; font-variant-numeric: tabular-nums; text-align: right; color: var(--text-strong, var(--text)); }
.list i { width: 12px; height: 12px; border-radius: 50%; }
.list .t { background: none; border: 0; padding: 0; color: inherit; font: inherit; font-size: 16px; text-align: left; cursor: pointer; }
.list button.t { min-height: 48px; width: 100%; }
.list .st { display: inline-flex; color: var(--text-muted); }
.list .st.ok { color: var(--ok-ink); }
.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
.list .empty { display: block; color: var(--text-muted); border: 0; padding: 12px 0; }
.list button.t:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; border-radius: 6px; }
/* Celular: o SVG encolhe para ~30% (1300 unidades em ~390px). O que a lista já diz sai do anel; o que fica sobe de tamanho. */
@media (max-width: 768px) {
  .list { display: block; }
  .meta, .in { display: none; }
  .hl { font-size: 56px; }
  .ctr.big { font-size: 84px; }
}
@media (prefers-reduced-motion: reduce) { .arc { transition: none; } }
</style>
