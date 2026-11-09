---
name: brand-design-interview
description: Run a deep one-to-one brand design interview before creating frontend brand foundations. Use this whenever the user wants to define, redesign, clarify, or implement a product brand, visual identity, DaisyUI theme, Tailwind CSS foundation, `main.css`, `BRAND.md`, or a Nuxt brand showcase page, even if they do not explicitly ask for an interview. Keep asking until the model has a clear idea of the design needs, then create `main.css`, `BRAND.md`, and the `/pages/brand` showcase page.
---

# Brand Design Interview

Use this skill to turn vague taste, product ambition, and design references into concrete frontend brand artifacts. The work starts as a conversation, not a file edit. Interview the user until the product identity, audience, brand personality, visual direction, and implementation constraints are clear enough to make a coherent design system.

After the interview is resolved, create or update:

- `app/assets/css/main.css` or the project's equivalent global CSS entry
- `BRAND.md`
- `app/pages/brand.vue` or the project's equivalent Nuxt route for `/pages/brand`

Read `DESIGN-PATTERN.md` in this skill folder before producing the final files.

## Operating Principles

- Do not modify code until the user has answered enough questions to remove meaningful ambiguity.
- If a question can be answered by exploring the codebase, inspect the codebase instead of asking.
- Keep the interaction one-to-one and conversational. Ask focused questions, wait for answers, then branch deeper from what the user says.
- Keep asking until unresolved design ambiguity is either answered by the user or converted into an explicit named assumption.
- Treat frontend design as the center, but let product positioning, audience, trust needs, and brand voice shape the visual system.
- Prefer the project's existing Nuxt, Tailwind, DaisyUI, component, and CSS patterns over inventing a disconnected style.
- Use DaisyUI when present, Tailwind utilities for layout and styling, and mobile-first responsive design.
- Preserve the user's requested aesthetic unless it conflicts with accessibility, legibility, or the codebase's constraints.

## First Move

Start by establishing the task boundary:

- Ask whether the user wants a new brand system, a refinement of an existing one, or a critique before implementation.
- Ask what product, audience, and emotional outcome the brand must serve.
- Ask for any hard constraints: existing logo, colors, fonts, DaisyUI theme, deadlines, competitor references, accessibility needs, or pages that must stay visually compatible.

If the repository is available, inspect likely design locations before asking questions the code can answer:

- `app/assets/css/main.css`
- `assets/css/main.css`
- `app/pages/`
- `pages/`
- `app/components/`
- `components/`
- `app/layouts/`
- `layouts/`
- `nuxt.config.*`
- Tailwind or DaisyUI config files
- existing brand, design, product, or marketing docs

Use the findings to make the interview sharper. For example, if the app already uses a DaisyUI theme, ask whether to evolve it or replace it.

## Interview Areas

Cover these decision areas before implementation. Do not force them as a rigid questionnaire; walk the tree naturally and follow up where answers are thin or contradictory.

- Product identity: what the product does, who it helps, and what outcome it promises.
- Brand personality: desired adjectives, anti-adjectives, emotional tone, and what should feel distinctive.
- Audience context: user sophistication, industry expectations, trust requirements, accessibility needs, and cultural constraints.
- Product maturity: early experimental, polished SaaS, enterprise-grade, community-driven, luxury, utility, or another posture.
- Visual direction: minimal vs expressive, warm vs cold, playful vs serious, premium vs utilitarian, dense vs spacious.
- Color system: base mood, primary role, accent behavior, neutral palette, semantic colors, contrast, and light/dark expectations.
- Typography: heading feel, body readability, data/code needs, rhythm, scale, and hierarchy.
- Component language: buttons, cards, forms, alerts, navigation, dashboards, empty states, marketing sections, and content density.
- Motion and interaction: calm, precise, lively, tactile, restrained, or avoided.
- Content voice: how the interface explains itself, reassures users, handles errors, and presents confidence.
- Showcase needs: which examples the `brand` page should include so future work can reuse the system.

When answers conflict, name the conflict and ask the user to choose. Example: "You described the brand as both playful and institutional. Should the interface feel playful in microcopy only, while layout, color, and spacing stay institutional?"

## Readiness Check

Before editing files, summarize the resolved design direction back to the user:

- Brand personality in 3-6 concrete adjectives.
- Anti-goals: what the brand must not feel like.
- Design principles that should guide implementation.
- Palette and typography direction.
- Component behavior and density.
- Assumptions that remain.

If any high-impact ambiguity remains, ask another question. If the user wants to proceed anyway, state the default you will use.

## Implementation Output

Only after the interview is complete, produce the files.

For `main.css`:

- Use Tailwind CSS and DaisyUI as the base when available.
- Define or refine a DaisyUI theme when it is the right project-level foundation.
- Keep reusable variables and component-layer utilities purposeful.
- Prefer semantic color roles over one-off decorative values.
- Keep the system mobile-first, accessible, and readable.
- Respect existing global CSS organization and avoid broad rewrites unrelated to the brand foundation.

For `BRAND.md`:

- Explain the brand personality in plain language.
- Document design principles, color roles, type feel, spacing rhythm, component tone, motion, voice, and usage rules.
- Include "Do" and "Avoid" guidance so future work stays consistent.
- Tie recommendations back to user answers and codebase constraints.
- Include enough specificity that another agent can extend the brand without restarting the interview.

For `/pages/brand`:

- Build a Nuxt page that showcases the brand system and explains the personality.
- Include examples for colors, typography, buttons, cards, forms, alerts, navigation treatments, empty states, and representative product content.
- Use `<script setup>` only if script is useful.
- Use DaisyUI components and Tailwind utilities following existing project patterns.
- Keep the page responsive and useful as a living reference for future design work.

## Final Response

When implementation is done, summarize:

- the resolved brand direction
- the files created or updated
- any assumptions that remain
- how to view the `brand` page

If the user declines to answer a necessary branch, state the remaining ambiguity and ask whether to proceed with a named default.