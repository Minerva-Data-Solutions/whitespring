# Design Pattern Reference

Use this reference when the `brand-design-interview` skill has finished the interview and is ready to create the design artifacts. It translates the user's answers into a practical Nuxt, Tailwind CSS, and DaisyUI brand foundation.

## Goal

Create three connected artifacts:

- `main.css`: the executable design foundation with Tailwind CSS and DaisyUI conventions.
- `BRAND.md`: the written brand contract that explains personality, rules, and usage.
- `/pages/_brand`: the living Nuxt showcase page that demonstrates the brand and teaches future contributors how it should feel.

The files should agree with each other. If the page shows a button style, `BRAND.md` should explain why it exists, and `main.css` should make it easy to reuse.

## Design Translation Model

Translate user answers through this chain:

1. Product promise: the outcome users expect from the product.
2. Brand personality: the emotional posture the interface should project.
3. Visual principles: layout, color, typography, component density, motion, and voice.
4. CSS foundation: DaisyUI theme values, Tailwind-compatible tokens, and small reusable utilities.
5. Showcase: concrete examples that prove the system works in realistic product states.

If the user's answers are abstract, convert them into interface decisions. For example, "calm but capable" might become restrained neutrals, strong text contrast, clear card boundaries, minimal motion, and concise confident microcopy.

## Interview Signals To Preserve

Capture these details from the conversation because they should shape the final files:

- Desired adjectives and anti-adjectives.
- Product category and maturity.
- Audience trust needs.
- Accessibility constraints.
- Existing colors, typography, components, or screenshots.
- Competitors or references the user likes or dislikes.
- Whether the brand should feel Braun-minimal, expressive, editorial, technical, playful, enterprise, luxury, or another direction.
- Whether the design must support dark mode, dense dashboards, marketing pages, data-heavy screens, onboarding, or authenticated app UI.

## `main.css` Pattern

Prefer a small, clear global CSS foundation:

- Keep Tailwind imports and existing project setup intact.
- Add DaisyUI theme definitions only where the project expects them.
- Use semantic roles: `primary`, `secondary`, `accent`, `neutral`, `base-100`, `base-200`, `base-300`, `info`, `success`, `warning`, `error`.
- Keep contrast strong enough for body text, controls, and alerts.
- Add reusable classes only for repeated brand patterns, such as surface treatments, section shells, or focus states.
- Avoid scattering decorative one-off styles into global CSS.

Good global foundations usually define:

- color roles
- typography rhythm
- focus ring behavior
- page background and foreground defaults
- card or surface treatments
- button or input polish when DaisyUI defaults need brand alignment

## `BRAND.md` Pattern

Make `BRAND.md` useful for future agents and humans. Use this structure unless the project already has a better local format:

```markdown
# Brand

## Personality

## Product Promise

## Design Principles

## Color System

## Typography

## Layout And Spacing

## Components

## Motion And Interaction

## Voice And Microcopy

## Do

## Avoid

## Implementation Notes
```

Write in direct language. Do not make the brand sound generic. Tie claims to concrete UI behavior.

Examples:

- Instead of "The brand is modern", say "The brand uses wide spacing, precise borders, and quiet contrast so complex workflows feel controlled rather than busy."
- Instead of "Use purple for accents", say "Use purple only for primary actions and active states; neutral surfaces should carry most of the interface."

## `_brand` Page Pattern

The `_brand` page should be a practical design specimen, not a decorative poster. It should help someone judge whether new UI matches the brand.

Include sections for:

- brand summary and personality
- color swatches with role names
- typography scale
- buttons and links
- cards and surfaces
- forms and focus states
- alerts and semantic states
- navigation or app shell example
- empty state or onboarding example
- realistic product content block

Use Nuxt and Vue conventions:

- Prefer `<template>` with Tailwind and DaisyUI classes.
- Use `<script setup lang="ts">` only when data arrays make the page cleaner.
- Keep content static unless the project has a reason for dynamic loading.
- Use accessible headings, labels, and semantic regions.
- Keep mobile layout first, then expand with `sm:`, `md:`, and `lg:` variants.

## DaisyUI Guidance

DaisyUI should provide the base component language. Tailwind should handle layout, rhythm, and project-specific composition.

When defining a DaisyUI theme:

- Use the user's brand direction for `primary`, `secondary`, and `accent`.
- Use quiet neutral and base colors for surfaces.
- Keep semantic state colors recognizable.
- Avoid low-contrast novelty palettes.
- Prefer a compact set of tokens over a large color zoo.

When using DaisyUI components:

- Prefer `btn`, `card`, `alert`, `badge`, `input`, `textarea`, `select`, `navbar`, `tabs`, and `stats` where they fit.
- Add Tailwind utilities for spacing, layout, borders, and responsive behavior.
- Do not fight DaisyUI with large custom component CSS unless the user explicitly wants a highly bespoke system.

## Braun-Minimal Default

If the user does not choose a strong alternate direction, default toward a minimalist Braun-style foundation:

- clean geometry
- generous whitespace
- restrained color
- precise borders
- high legibility
- subtle depth
- clear hierarchy
- little ornamentation

This default should still reflect the user's product category and audience. A healthcare app, AI agent dashboard, and luxury studio can all be minimal, but they should not feel identical.

## Ambiguity Handling

Do not guess silently on major brand questions. Ask when ambiguity affects:

- the emotional posture of the product
- primary color direction
- light vs dark mode
- audience trust expectations
- density requirements
- whether the page is marketing-first or app-first
- compatibility with existing UI

If the user asks to proceed without more answers, state the assumption and implement consistently.