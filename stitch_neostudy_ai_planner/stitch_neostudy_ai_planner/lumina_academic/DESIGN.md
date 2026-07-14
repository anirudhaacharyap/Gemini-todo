---
name: Lumina Academic
colors:
  surface: '#fcf8ff'
  surface-dim: '#dbd8e4'
  surface-bright: '#fcf8ff'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#f5f2fe'
  surface-container: '#efecf8'
  surface-container-high: '#e9e6f3'
  surface-container-highest: '#e4e1ed'
  on-surface: '#1b1b23'
  on-surface-variant: '#464554'
  inverse-surface: '#303038'
  inverse-on-surface: '#f2effb'
  outline: '#767586'
  outline-variant: '#c7c4d7'
  surface-tint: '#494bd6'
  primary: '#4648d4'
  on-primary: '#ffffff'
  primary-container: '#6063ee'
  on-primary-container: '#fffbff'
  inverse-primary: '#c0c1ff'
  secondary: '#575992'
  on-secondary: '#ffffff'
  secondary-container: '#bdbefe'
  on-secondary-container: '#494b83'
  tertiary: '#904900'
  on-tertiary: '#ffffff'
  tertiary-container: '#b55d00'
  on-tertiary-container: '#fffbff'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#e1e0ff'
  primary-fixed-dim: '#c0c1ff'
  on-primary-fixed: '#07006c'
  on-primary-fixed-variant: '#2f2ebe'
  secondary-fixed: '#e1e0ff'
  secondary-fixed-dim: '#c0c1ff'
  on-secondary-fixed: '#13144a'
  on-secondary-fixed-variant: '#404178'
  tertiary-fixed: '#ffdcc5'
  tertiary-fixed-dim: '#ffb783'
  on-tertiary-fixed: '#301400'
  on-tertiary-fixed-variant: '#703700'
  background: '#fcf8ff'
  on-background: '#1b1b23'
  surface-variant: '#e4e1ed'
typography:
  display-lg:
    fontFamily: Hanken Grotesk
    fontSize: 48px
    fontWeight: '700'
    lineHeight: 56px
    letterSpacing: -0.04em
  headline-lg:
    fontFamily: Hanken Grotesk
    fontSize: 32px
    fontWeight: '600'
    lineHeight: 40px
    letterSpacing: -0.02em
  headline-lg-mobile:
    fontFamily: Hanken Grotesk
    fontSize: 28px
    fontWeight: '600'
    lineHeight: 36px
    letterSpacing: -0.02em
  title-md:
    fontFamily: Hanken Grotesk
    fontSize: 20px
    fontWeight: '600'
    lineHeight: 28px
  body-lg:
    fontFamily: Hanken Grotesk
    fontSize: 18px
    fontWeight: '400'
    lineHeight: 28px
  body-md:
    fontFamily: Hanken Grotesk
    fontSize: 16px
    fontWeight: '400'
    lineHeight: 24px
  label-sm:
    fontFamily: Hanken Grotesk
    fontSize: 12px
    fontWeight: '600'
    lineHeight: 16px
    letterSpacing: 0.05em
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  unit: 8px
  container-margin: 32px
  gutter: 24px
  card-padding: 24px
  stack-gap: 16px
---

## Brand & Style

The design system is engineered for the high-performance student who values cognitive clarity and aesthetic precision. It bridges the gap between the tactile comfort of Neumorphism and the ethereal depth of Glassmorphism. By stripping away traditional gradients and "heavy" skeuomorphism, the system achieves a state of "Flat-Tactility"—where elements feel physically present yet digitally lightweight.

The emotional goal is a "Zen-state" productivity environment. High whitespace, ultra-minimalist execution, and a strict single-accent color strategy reduce cognitive load, allowing the AI-driven tasks to remain the focal point. This design system communicates intelligence, calm, and modern academic rigor.

## Colors

This design system utilizes a monastic color palette to emphasize structural depth over chromatic noise. 

- **Primary Accent:** Electric Indigo (#6366f1) is used exclusively for primary actions, progress indicators, and active states. It should be used sparingly to maintain its impact.
- **Surface Strategy:** The background is a solid, neutral off-white (#F0F2F5). Surfaces do not use gradients; instead, they rely on subtle transparency and backdrop blurs to create a "glass-on-snow" effect.
- **Shadow Logic:** Neumorphic depth is achieved through dual-point shadows: a light source shadow (#FFFFFF) and a soft occlusion shadow (#D1D9E6). These are never heavy; they are "whisper-thin" to maintain the minimalist aesthetic.

## Typography

The design system employs **Hanken Grotesk** for its sharp, contemporary geometry and professional clarity. The typographic hierarchy is designed to feel spacious and editorial.

- **Display & Headlines:** Use tight letter-spacing and heavy weights to create a strong visual anchor for AI insights and daily goals.
- **Body Text:** Ample line height is mandatory to ensure readability during long study sessions.
- **Labels:** Small labels are set in uppercase with increased letter-spacing to provide a technical, "instrument-panel" feel without cluttering the UI.

## Layout & Spacing

The layout philosophy is centered on "intentional emptiness." It follows a fluid-to-fixed transition:
- **Desktop:** A 12-column grid centered at a max-width of 1200px.
- **Mobile:** A single-column layout with generous 32px side margins to push content away from the glass edges.

Spacing follows a strict 8px linear scale. Vertical rhythm is driven by the `stack-gap` (16px) for related items and larger breaks (48px+) between distinct sections. Elements should never feel crowded; if in doubt, increase whitespace.

## Elevation & Depth

This design system uses a multi-layered depth model:

1.  **Base Layer:** The solid #F0F2F5 canvas.
2.  **Neumorphic Layer (Recessed):** Used for input fields and progress tracks. Created with inner shadows (1px 1px 2px #D1D9E6 and -1px -1px 2px #FFFFFF).
3.  **Glass Layer (Elevated):** Used for floating cards and navigation bars. These use a semi-transparent background (white at 70% opacity) and a `backdrop-filter: blur(20px)`.
4.  **Soft Elevation:** Glass layers sit on top of the base, casting an ultra-soft, wide-spread shadow (0px 20px 40px rgba(0,0,0,0.04)) to separate them from the background without looking "heavy."

## Shapes

The shape language is consistently "Rounded." The 0.5rem (8px) base radius provides a friendly, approachable feel, while larger containers (cards) use 1rem (16px) to emphasize the "soft-object" aesthetic. Buttons and chips use the `rounded-xl` setting (1.5rem / 24px) to create a pill-like, tactile quality that invites interaction.

## Components

- **Buttons:** Primary buttons are solid Electric Indigo with white text. They do not use shadows; they rely on their vibrant color for affordance. Secondary buttons are glass-morphic with a 1px border of white (30% opacity).
- **Cards:** The primary container. Must have a backdrop blur and a subtle 1px white border to define the edge against the light background. 
- **Input Fields:** Recessed neumorphic wells. When focused, the 1px border transitions to Electric Indigo.
- **Task Chips:** Small, pill-shaped elements. Active states use a soft indigo tint (10% opacity) with indigo text; inactive states are semi-transparent white.
- **AI "Pulse":** A unique component for this system—a soft, glowing indigo ring that appears behind glass layers when the AI is processing, using a blurred shadow rather than a solid stroke.
- **Progress Bars:** Neumorphic recessed track with a solid Electric Indigo fill. No glow or gradients on the fill.