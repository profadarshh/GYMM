# UI Component Guidelines

## Rules

1. Keep rendering in the existing vanilla JS view modules.
2. Reuse `components.js` helpers for buttons, fields, forms, panels, status badges and branding.
3. Give every interactive control a meaningful label or visible text. Icon-only controls must use the existing `btn` labeling path.
4. Use semantic HTML first: `nav`, `main`, `header`, `article`, `section`, `form`, `table`, `dialog`.
5. Use classes for visual variants; do not put inline styles in pilot views.
6. Keep page-specific layout classes limited to genuine composition needs. Tokens belong in `styles.css`.
7. Preserve existing `data-k`, `data-id`, `data-op`, field names and route behavior.

## Component expectations

- **Buttons:** 44px minimum target; `.primary` is reserved for the primary action; icon-only buttons require an accessible label.
- **Forms:** labels wrap their controls, required fields remain explicit, and errors use `role="alert"`.
- **Cards/sections:** use cards to group related information, not every individual value; keep headings meaningful.
- **Tables:** retain a readable minimum width and let the wrapper scroll horizontally on narrow viewports.
- **Navigation:** selected state must be visible without relying on color alone; mobile navigation must not obscure content.
- **Empty/loading/error states:** use the existing content area and preserve the page heading so the user understands context.
- **Dark mode:** use design tokens rather than hard-coded light colors.

## Review checklist

- Keyboard focus is visible.
- Text remains readable at all requested viewports.
- No page-level horizontal overflow.
- Touch targets remain at least 44px.
- Mobile bottom navigation respects safe-area insets.
- Existing API calls and event selectors are unchanged.
