# Iron Harbor UI Design System

## Direction

The pilot uses a modern commercial fitness direction: calm neutral surfaces, deep green brand color, clear operational hierarchy, compact navigation, and athletic energy reserved for key dashboard moments.

## Foundations

- **Typography:** system sans stack (`Inter`, `Segoe UI`, system fallback); weight and size are expressed through semantic headings, labels and body text.
- **Color:** `--bg` page background, `--surface` cards and controls, `--ink` primary text, `--muted` secondary text, `--accent` actions and selected states, `--accent-soft` selected backgrounds, and semantic warning/danger colors.
- **Spacing:** use the existing CSS scale through `padding`, `gap`, and responsive `clamp()` values. Prefer 8px-adjacent increments and avoid isolated magic numbers.
- **Shape:** `--r-sm` controls, `--r-md` cards, `--r-lg` feature panels. Use restrained shadows only for elevation and floating feedback.
- **Motion:** short transitions are permitted; `prefers-reduced-motion` disables them.
- **Accessibility:** minimum 44px interactive targets, visible `:focus-visible`, semantic headings/labels, sufficient contrast, and no horizontal page overflow.

## Layout patterns

- **Owner:** persistent desktop sidebar, grouped navigation, contextual header, responsive slide-in navigation below 880px.
- **Member:** bottom navigation on small screens and a persistent sidebar on desktop; content reserves space for the bottom bar.
- **Pages:** heading and description, action row, then cards/tables or other task content. Tables scroll within their own container on narrow screens.
- **Dialogs:** native `dialog` with a clear heading, close action and visible form feedback.

## Reusable primitives

`brand`, `btn`, `primary`, `field`, `select`, `form`, `panel`, `line`, `badge`, and `empty` remain the shared rendering primitives. New pilot UI should compose these primitives rather than duplicate markup.

## Scope

This document describes the Phase 2 pilot foundation. It does not imply that every existing screen has been redesigned or visually approved.
