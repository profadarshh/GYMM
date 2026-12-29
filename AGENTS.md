# Development and Credit Efficiency Guidelines

- Minimize unnecessary token consumption.
- Use Playwright CLI when browser verification is required.
- Avoid unnecessary MCP server usage.
- Avoid repeatedly reading unchanged files.
- Avoid unnecessary full-project scans.
- Read only files relevant to the current task.
- Avoid regenerating working code unnecessarily.
- Reuse existing components and functionality.
- Keep progress updates and explanations concise.
- Avoid unnecessary screenshots and browser snapshots.
- Run targeted tests during development.
- Perform comprehensive testing before completion.
- Use external documentation only when necessary.
- Do not introduce paid dependencies without approval.
- Prioritize free and open-source solutions.
- Maintain production-quality security.
- Never compromise functionality or security to save tokens.
- Verify actual rendered UI before completing frontend work.
- Avoid unnecessary dependencies and overengineering.

## Phase 2 pilot UI rules

- Preserve the vanilla JavaScript, esbuild, API, authentication, authorization, PWA and business logic layers.
- Use the centralized tokens and shared primitives in `frontend/styles.css` and `frontend/views/components.js`; do not add arbitrary one-off visual values to pilot screens.
- Keep the pilot scope limited to owner/member sign-in, owner dashboard/members, member home/attendance, and shared shell behavior until visual approval.
- Verify rendered screens at the requested mobile, tablet and desktop sizes with Playwright, including focus states, overflow, dark mode and navigation interactions.
- Do not install a component framework or modify production data as part of presentation work.
