# Coding standards
- Bias for simplicity and readability.
- Prefer functional patterns, meaningful names and small functions with one job.
- Avoid side effects where practical.

# This project
- TypeScript in strict mode, under `src/`. No UI framework.
- A frame must depend only on time, settings, analysis and image. Never on earlier frames, the clock or `Math.random()`. Export relies on this.
- Each look is one file in `src/render/modes/`. Read colours from the palette so every scheme works.
- Run `npm test`, `npm run build` and `npm run test:browser` before opening a pull request.
