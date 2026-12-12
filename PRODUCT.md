# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

One person: the owner, a baritone (practical range G2–E4) running a daily vocal practice routine on their own. No other audiences are confirmed; multi-user, other voice types and teacher use are not goals today.

## Product Purpose

Trilha de Prática de Canto is a personal PWA that carries a daily singing routine end to end. Its main job is **consistency**: make showing up every day easy and visible. The streak (ofensiva), section progress and the end-of-workout celebration matter more than any single tool. Success means the routine gets done every day, not that one session goes perfectly.

## Positioning

A routine built around one singer's own practice. It holds their five sections, their exercises and videos, a Cadência per card, and pitch feedback tuned to their baritone range. It is not a general singing course or a tuner app.

## Operating Context

- Practice happens with the device on a stand a few feet away while singing. Hands are often busy, so voice coach, auto-advance and Cadência carry the session.
- Mobile, as an installed PWA, is the primary device. Desktop use is keyboard-first, with global shortcuts: Space, ↑/↓ (cards), ←/→ (barra do Foco), 1–4 (abas), I, C, M, T, V, H, E, Esc.
- The routine has five fixed sections: Respiração e Suporte, Aquecimento Corporal, Aquecimento Vocal, Vocalizes, Aplicação na Música.
- The UI language is Brazilian Portuguese. The domain glossary is in `CONTEXT.md`: Cadência, Repetição, Instrução do card.

## Capabilities and Constraints

- Vue 3 + TypeScript + Pinia + Vite. UI is native HTML/CSS/SVG only, with no UI frameworks (see `CLAUDE.md`).
- Audio: Web Audio metronome, Tone.js reference notes (G2–E4), Pitchfinder YIN pitch tracking (±15 cents counts as in tune). Microphone and audio must be released on unmount.
- Data persists to localStorage offline-first, with optional Firestore sync after Google sign-in.
- AI section analysis uses Gemini 2.5 Flash on the Firebase Spark plan, with hard limits of 1500 requests/day and 10 requests/minute.
- Feature reference lives in `GEMINI.md` and `context/*.md`. Source code is the final truth.

## Evidence on Hand

This is a personal tool. There are no testimonials, users or metrics, and none should be invented.

## Product Principles

1. Consistency over intensity: every screen should make the next day of practice more likely.
2. Hands-free while singing: anything needed mid-exercise must work without touching the device, or with one tap or key.
3. Legible at arm's length: state (current exercise, time, in-tune or not) reads from a few feet away.
4. Personal, not generic: the routine is the owner's own, so let them edit and reorder freely.

## Accessibility & Inclusion

- Key state must be readable from a distance: large type and high-contrast status.
- Full keyboard operation on desktop.
- Touch-first on mobile: large targets, 16px minimum font size for inputs.
- Respect `prefers-reduced-motion` for GSAP scene animations, celebration effects and pulses.
