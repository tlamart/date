# Repository Guidelines

## Project Structure & Module Organization

This repository is now organized as a small workspace for a date-training game:

- `frontend/` contains the Vite + React + TypeScript web app.
- `frontend/src/` contains UI components and browser-only state.
- `frontend/public/` contains static browser assets such as `favicon.svg`.
- `shared/src/` contains reusable date, mode, and scoring logic intended for web, server, and future mobile clients.
- `server/src/` is reserved for the future authoritative multiplayer server.

Keep game rules out of React components when practical. Shared logic should not depend on browser APIs.

## Build, Test, and Development Commands

Install dependencies once:

```bash
npm install
```

Run the web app locally:

```bash
npm run dev
```

Build the web app:

```bash
npm run build
```

Run available tests when they are added:

```bash
npm test
```

Check pending changes before committing:

```bash
git status
```

## Coding Style & Naming Conventions

Use TypeScript, React function components, and plain CSS. Match the existing style: two-space HTML indentation, CSS custom properties in `:root`, semicolons in TypeScript, double quotes for strings, and descriptive camelCase names such as `currentAnswer`, `prepareDate`, and `correctAnswers`.

Prefer small functions with a single purpose. Keep reusable date math in `shared/src/`; keep DOM and React state in `frontend/src/`.

## Testing Guidelines

There is no automated test framework yet. For now, run `npm run build` and test manually in a browser after each behavior change:

- Start each mode from the menu: unlimited, two-minute challenge, and hard mode.
- Check correct and wrong answer flows.
- Verify reset, replay, and home buttons.
- Confirm responsive layout around mobile width, especially below `620px`.

If automated tests are added later, place them in a `tests/` directory and document the command here.

## Commit & Pull Request Guidelines

The current Git history uses short, direct commit messages, for example `MVP`. Continue with concise imperative or summary-style messages such as `Add hard mode timer` or `Fix mobile day grid`.

Pull requests should include a brief description, manual test notes, and screenshots or screen recordings for visible UI changes. Link related issues when available and call out any changes to quiz rules, scoring, or supported date ranges.
