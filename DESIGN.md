---
name: Trilha de Prática de Canto
description: A daily singing routine as a lit trail through the night.
colors:
  night: "#080A16"
  surface-0: "#0B0E1E"
  surface-1: "#0F1228"
  surface-2: "#151933"
  line: "#1C2036"
  line-2: "#262B4A"
  line-3: "#1F2442"
  text: "#E8EAF4"
  text-soft: "#C9CDE6"
  text-muted: "#9AA0C3"
  text-dim: "#8C92B8"
  trail-yellow: "#FACC15"
  done-green: "#22C55E"
  coach-purple: "#8B5CF6"
  coach-purple-soft: "#C4B5FD"
  danger-rose: "#FDA4AF"
typography:
  display:
    fontFamily: "Space Grotesk, Inter, system-ui, sans-serif"
    fontSize: "42px"
    fontWeight: 700
    lineHeight: 1.05
    letterSpacing: "-0.03em"
  display-sm:
    fontFamily: "Space Grotesk, Inter, system-ui, sans-serif"
    fontSize: "30px"
    fontWeight: 700
    lineHeight: 1.2
  readout:
    fontFamily: "Space Grotesk, Inter, system-ui, sans-serif"
    fontSize: "24px"
    fontWeight: 700
    letterSpacing: "-0.02em"
  title:
    fontFamily: "Space Grotesk, Inter, system-ui, sans-serif"
    fontSize: "18px"
    fontWeight: 700
  body:
    fontFamily: "Inter, system-ui, -apple-system, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.4
  body-strong:
    fontFamily: "Inter, system-ui, -apple-system, sans-serif"
    fontSize: "14px"
    fontWeight: 600
    lineHeight: 1.3
  label:
    fontFamily: "Inter, system-ui, -apple-system, sans-serif"
    fontSize: "13px"
    fontWeight: 600
    letterSpacing: "0.08em"
  caption:
    fontFamily: "Inter, system-ui, -apple-system, sans-serif"
    fontSize: "12px"
    fontWeight: 400
  mono:
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"
    fontSize: "14px"
rounded:
  xs: "6px"
  sm: "8px"
  md: "10px"
  lg: "12px"
  xl: "14px"
  panel: "16px"
  pill: "999px"
spacing:
  xs: "6px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "20px"
  page: "24px 28px"
components:
  button-primary:
    backgroundColor: "{colors.trail-yellow}"
    textColor: "{colors.surface-0}"
    rounded: "{rounded.lg}"
    height: "48px"
    padding: "0 16px"
  button-primary-small:
    backgroundColor: "{colors.trail-yellow}"
    textColor: "{colors.surface-0}"
    rounded: "{rounded.md}"
    height: "40px"
    padding: "0 14px"
  button-secondary:
    backgroundColor: "{colors.surface-2}"
    textColor: "{colors.text}"
    rounded: "{rounded.lg}"
    height: "48px"
    padding: "0 16px"
  button-tool:
    backgroundColor: "{colors.surface-2}"
    textColor: "{colors.text-soft}"
    rounded: "{rounded.sm}"
    height: "36px"
  step-pill:
    backgroundColor: "{colors.surface-2}"
    textColor: "{colors.text}"
    rounded: "{rounded.pill}"
    height: "48px"
    padding: "0 16px"
  card:
    backgroundColor: "{colors.surface-1}"
    textColor: "{colors.text-soft}"
    rounded: "{rounded.xl}"
    padding: "12px"
  card-selected:
    backgroundColor: "#1A180C"
    textColor: "#FFFFFF"
    rounded: "{rounded.xl}"
  toolbar:
    backgroundColor: "{colors.surface-0}"
    rounded: "{rounded.panel}"
    padding: "14px 16px"
  instruction-chip:
    backgroundColor: "{colors.surface-2}"
    textColor: "{colors.trail-yellow}"
    rounded: "{rounded.pill}"
    padding: "6px 12px"
  check-done:
    backgroundColor: "{colors.done-green}"
    textColor: "{colors.surface-0}"
    rounded: "{rounded.pill}"
    size: "36px"
---

# Design System: Trilha de Prática de Canto

## Overview

**Creative North Star: "The Practice Trail"**

The app is a lit path through the night. The base is a deep navy-black. Everything not in play sits in quiet, low-contrast navy panels. One warm yellow light marks where you are now: the current stage, the current card, the main action. Steps you finish turn green behind you. The trail map (stages linked by a curve) is the literal form of this idea, and every other screen keeps the same logic: dark at rest, yellow for now, green for done.

The look is tonal and flat rather than glassy. Panels separate by small steps in navy value and hairline borders, not by shadows. Display type (Space Grotesk) appears only for numbers and stage titles, the things you read from a stand a few feet away. Inter carries everything else at compact sizes. Density is moderate: large touch targets (40–52px) and roomy controls, with tight text.

**Key Characteristics:**
- Dark navy tonal layers (`night` → `surface-0/1/2`) with hairline borders
- One accent with one meaning: yellow means "now / do this"
- Green means done; purple belongs only to the AI coach; rose means destructive
- Space Grotesk for numbers and stage titles, Inter for UI
- Pills and rounded rectangles, no sharp corners

## Colors

A night palette of navy greys with three signal colours, each tied to a single meaning.

### Primary
- **Trail Yellow** (`trail-yellow`): the light on the trail. Marks the active stage number, the selected card border, the main "Praticar" button, the card instruction, the running timer and progress fill. Secondary actions ("Concluir etapa", "+ Marcar", "+ Adicionar mídia", "Salvar cadência"), the Cadência badge, the progress percentage and toggles like "Voz" are neutral. It always means "you are here" or "do this next".

### Secondary
- **Done Green** (`done-green`): completion. Checked cards, a full progress bar, the "concluído" state of the complete button, in-tune pitch.

### Tertiary
- **Coach Purple** (`coach-purple`, soft variant `coach-purple-soft`): AI analysis and the collapsible practice modules (respiração, afinação). Never used for core routine state.

### Neutral
- **Night** (`night`): page background.
- **Surface 0 / 1 / 2** (`surface-0`, `surface-1`, `surface-2`): toolbar and bottom bar (0), cards and modules (1), buttons and pills inside them (2). Each step up is one notch lighter.
- **Lines** (`line`, `line-2`, `line-3`): hairline borders and dividers; `line-2` on interactive controls, `line-3` on containers.
- **Text ladder** (`text` → `text-soft` → `text-muted` → `text-dim`): primary copy, card titles, metadata, section labels.
- **Danger Rose** (`danger-rose`): delete actions and errors, on a deep wine fill (`#2A1018`, border `#5B1E2E`).

### Light Theme
The user picks Sistema (default, follows `prefers-color-scheme`), Claro or Escuro in the account menu (`useTheme`, stored as `trilha-theme`, applied as `data-theme` on `<html>` before first paint). The light theme is the same trail in daylight: indigo-tinted neutrals (`bg #F3F4F9`, surfaces white, `surface-2 #ECEEF6`, text `#151831`), overridden in `:root[data-theme='light']` in `src/App.vue`.
- Components use role tokens, never raw hex: `text-strong`, `line-strong`, `on-accent`, `accent-ink` / `accent-tint` / `accent-line`, `ok-ink` / `ok-tint`, `purple-tint`, `danger-tint` / `danger-line`, `info` / `info-tint`, `warm` / `warm-tint`, `inverse-bg` / `inverse-fg`, `map-bg`, `surface-node`, `path-base`, `thumb-a/b`, `star`, `scrim`, `shadow-pop`.
- Yellow stays a fill in both themes. Yellow **text** uses `accent-ink` (dark amber in light) and green text uses `ok-ink`, so they keep contrast on white.
- The workout celebration modal stays dark in both themes (a scene on its own scrim); the logo is theme-independent.

### Named Rules
**The One Light Rule.** Trail Yellow is only for "now" and the primary action: the active stage, the selected card, the main button, and live practice state. Never use it on headings, icons or decoration. If two yellow things compete on a screen, one of them is wrong.

**The Meaning-Bound Color Rule.** Green only means done or in tune, purple only means AI or coaching, and rose only means destructive. A new colour needs a new meaning.

## Typography

**Display Font:** Space Grotesk (with Inter, system-ui)
**Body Font:** Inter (with system-ui, -apple-system)
**Label/Mono Font:** system monospace stack, for rich-text code only

**Character:** Space Grotesk's slightly mechanical figures make numbers (stage number, BPM, timer) feel like an instrument readout. Inter keeps the rest neutral and compact.

### Hierarchy
- **Display** (`--fs-display`, 700, 42px, -0.03em, 1.05; `--fs-display-sm` 30px at ≤900px): stage title (`h1`).
- **Display small** (`--fs-display-sm`, 700, 30px): stage number badge, BPM value (24px at ≤640px).
- **Readout** (`--fs-readout`, 700, 24px, -0.02em, tabular figures): timer inside the practice ring (20px at ≤640px).
- **Title** (700, 16–18px, Space Grotesk): card name, repetition count, progress percentage.
- **Body strong** (600, 14px, 1.3): card titles, button labels (700 for primary buttons).
- **Body** (400, 14px, 1.4): notes, tooltips, pills.
- **Label** (600, 13px, 0.08em tracking, uppercase): section headers such as the card list header, in `text-dim`.
- **Caption** (400, 11–12px): metadata, BPM unit, in `text-muted`/`text-dim`.

### Named Rules
**The Readout Rule.** Any number you read mid-exercise (stage, BPM, timer, repetitions) is set in Space Grotesk, bold, with tabular figures, and as large as its container allows. Distance legibility beats compactness. New sizes join the ramp as `:root` tokens, never as one-off pixel values.

## Layout

On desktop there are two columns: a collapsible trail map on the left (64px rail when collapsed), then the stage view. The stage view has a centred header grid (`1fr / ≤600px / 1fr`) with previous/next stage pills on the sides; the progress bar runs up to 480px under the title. Below it is a card list column (320–380px) and a main column with the sticky practice toolbar on top. The "Dica do dia" lives at the foot of the card list column, never as a full-width band above the work. Page padding is 24px 28px 40px; gaps are 28px between the header and the work, 20px between columns and within the list column, and 8–14px inside components.

The practice toolbar has two rows: a centred readout group (ring, Cadência, a hairline divider, BPM stepper) and an action row (Praticar fills the width, "Concluir etapa" beside it). Readouts that belong to the same moment stay grouped; never push them to opposite edges.

At ≤900px everything stacks into one column. The stage pills hide, the map becomes a compact strip that opens a bottom sheet, and a fixed bottom bar holds the ‹ › arrows (52px targets, safe-area padded). The toolbar loses `sticky`, Praticar moves to the bottom bar, and the "Dica do dia" comes last. At ≤640px the toolbar tightens (gap 10px, 80px ring) and the BPM stepper drops to its own centred line under the ring.

## Elevation & Depth

The system is flat with tonal layering. Depth comes from navy value steps and 1px borders, not shadows. Light is used in only two places, and both are meaning, not elevation: the yellow glow around the active stage number (`0 0 18px rgba(250,204,21,.35)`) and the practice ring while live: a soft glow while running (`0 0 0 1px rgba(250,204,21,.35), 0 6px 28px rgba(250,204,21,.22)`), with a 4px pulse ring added on each beat. All glows use Trail Yellow (`#FACC15`), never the legacy `#ffe500`. Floating tooltips use a near-opaque night fill with an 8px backdrop blur.

### Named Rules
**The Glow-Is-Signal Rule.** A glow means "live" (the active stage, a beat). Never use a shadow or glow to lift a resting surface.

## Shapes

All corners are rounded, on a ladder: tags and thumbnails 6px, small tool buttons 8px, small primary buttons 10px, large buttons 12px, cards 14px, toolbar and panels 16px. Anything that represents state or navigation is a full pill (999px): stage pills, instruction chips, badges, progress bars, the check circle and the practice ring. Dashed borders mean "drop target" or "unsaved / optional" (empty list, the save-Cadência button).

## Components

### Buttons
- **Primary** ("Praticar", "+ Novo"): Trail Yellow fill, `surface-0` text, 700 weight; 48px tall with 12px radius in the toolbar, or 40px with 10px radius in lists.
- **Secondary** ("Concluir etapa"): `surface-2` fill, 1px `#383E63` border, `text` label; the border lightens to `text-muted` on hover. When done it turns into a green border and green text.
- **Press feedback:** primary and secondary buttons scale to 0.98 while pressed (off under reduced motion). Praticar/Pausar carry drawn SVG play/pause icons, never text glyphs.
- **Tool** (reorder, edit, BPM ±): `surface-2` fill, `line-2` border, `text-soft` text, 8px radius, 36–40px. Destructive variant: wine fill with rose text.
- **TAP**: inverted, with an `inverse-bg` fill and `inverse-fg` text. This is the one light-on-dark button.

### Chips
- **Instruction chip:** a pill on `surface-2` with a yellow border and yellow 700 text, holding the card's instruction for the current Cadência.
- **Cadência badge:** a neutral pill (`surface-2`, `line-2` border, `text-soft`), 13px, with an SVG info icon and a tooltip on hover or focus.

### Cards / Containers
- **Exercise card:** `surface-1`, `line-3` border, 14px radius, 12px padding, containing a 64×40 thumbnail, a title and a meta line, plus a 36px round check. Selected: a warm near-black fill (`#1A180C`), a yellow border and white text. While dragging: 40% opacity. Drop target: a dashed yellow border.
- **Module** (respiração/afinação): a `surface-1` disclosure with a purple-soft summary.
- **Practice toolbar:** `surface-0`, 16px radius, holding the BPM ring, the BPM stepper group, the primary and complete buttons and the Cadência settings.

### Navigation
- **Stage pills:** 48px pills on `surface-2`, with a hover border in yellow, max 220px and an ellipsis.
- **Stage header:** a 56px yellow-ringed number with a glow (48px at ≤900px), a 42px Space Grotesk title on one line, and an 8px progress bar (yellow fill, green when full) with the percentage in neutral Space Grotesk.
- **Mobile bottom bar:** a fixed `surface-0` bar with two 52px arrow buttons.

### Practice Ring (signature)
A 96px circular readout (80px at ≤640px) showing the timer in Space Grotesk bold at `--fs-readout`. Going live is the toolbar's one authored motion moment: the ring fades in its yellow glow (0.32s, `cubic-bezier(0.16, 1, 0.3, 1)`), its text turns yellow, and it pulses on each beat. The BPM value gives a 0.16s fade-and-scale on every change (fade only under reduced motion).

## Do's and Don'ts

### Do:
- **Do** keep Trail Yellow for the current stage or card, the primary action and live practice state only (The One Light Rule).
- **Do** separate surfaces with `surface-0/1/2` steps and `line`/`line-2`/`line-3` hairlines.
- **Do** set every mid-exercise number in Space Grotesk bold (The Readout Rule).
- **Do** keep touch targets at 40px or more (48–52px for primary and navigation), using pills for state and navigation.
- **Do** respect `prefers-reduced-motion` for the beat pulse, map animations and celebration; keep colour and opacity changes that confirm state.
- **Do** draw icons as SVG in `currentColor`; no Unicode glyphs (▶, ❚❚, ⓘ) standing in for icons.

### Don't:
- **Don't** use yellow for headings, icons, decoration or secondary actions; outline-yellow buttons and badges dilute the one light.
- **Don't** use shadows to lift resting surfaces; a glow means live.
- **Don't** reuse green, purple or rose outside their single meaning.
- **Don't** introduce UI frameworks or utility CSS; styles are native scoped CSS against the `:root` variables in `src/App.vue`.
- **Don't** follow `context/18-design-system.md`'s older glassmorphism palette (`#080816`, `#ffe500`, `#3b82f6`); it predates the current tokens.

## Logo and Icon Family

- One art source: `src/lib/logoArt.ts`. A shared frame (radial navy, five stars, trail with a start dot and a stage dot) plus one figure per icon: `base` (🎶, the installed icon), `canto`, `violao`, `teoria` (treble clef), `piano`, `agenda`. Always SVG, never emoji.
- Front figure is Trail Yellow `#FACC15` (`var(--accent)`), green (`var(--ok)`) when the stage is done. The back figure uses `var(--text-dim)`, never yellow. The big calendar in Agenda uses text color, never yellow.
- Overlapping slots show two figures in depth (back one scaled 0.78, up and right, 45% opacity) and swap at progress 0.5 over the 10 min before the next slot. Reduced motion: opacity and color only.
- Every figure stays inside the maskable safe circle (radius 0.4 × 512). Splash, login and the update screen always show `base`.
