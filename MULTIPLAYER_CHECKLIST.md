# Multiplayer Implementation Checklist

## Direction

- [x] Migrate the frontend to Vite + React + TypeScript.
- [x] Keep the app responsive so the web version can work well on mobile browsers.
- [x] Design the game logic to be reusable by a future mobile app.
- [x] Use an authoritative server for different-device multiplayer.
- [x] Prefer Socket.IO for multiplayer transport because it supports reconnects and has web and React Native clients.

## Project Structure

- [x] Create a frontend app for the React web UI.
- [x] Create a server app for room and multiplayer state.
- [x] Create a shared module for reusable game logic.

Recommended structure:

```text
frontend/
  src/
server/
  src/
shared/
  src/
```

## Shared Game Logic

- [x] Move weekday calculation into shared pure functions.
- [x] Move date generation into shared pure functions.
- [x] Add seeded date generation for shareable challenges.
- [x] Define game modes in shared code.
- [x] Define scoring rules in shared code.
- [x] Add unit tests for weekday calculation, leap years, date generation, and scoring.

## React Frontend

- [x] Recreate the current app behavior before adding new features.
- [ ] Add screens for mode selection, solo game, multiplayer lobby, multiplayer game, and results.
- [x] Add reusable components for day buttons, timer, score display, player list, and results.
- [x] Track local UI state separately from server-owned game state.
- [ ] Add mobile-friendly layouts for narrow screens.

## Multiplayer Server

- [x] Add room creation.
- [x] Add room joining by code or link.
- [x] Support up to 8 players per room.
- [x] Store players, room status, current round, scores, and generated dates on the server.
- [x] Validate submitted answers on the server.
- [x] Broadcast room updates to all connected players.
- [x] Handle disconnect and reconnect.
- [x] Remove inactive rooms after a timeout.

## Multiplayer Events

- [x] Client sends `createRoom`.
- [x] Client sends `joinRoom`.
- [x] Client sends `startGame`.
- [x] Client sends `submitAnswer`.
- [x] Client sends `leaveRoom`.
- [x] Server broadcasts `roomUpdated`.
- [x] Server broadcasts `roundStarted`.
- [x] Server broadcasts `answerResult`.
- [x] Server broadcasts `gameEnded`.

## Solo And Share Features

- [x] Change infinite mode to hide the date after 3 seconds.
- [x] Add a reveal icon for hidden dates.
- [x] Track correct answers, wrong answers, and ratio.
- [x] Track best guess time and the matching date.
- [x] Add share links for a single date challenge.
- [x] Add share links for two-minute mode using the exact same seeded date set.
- [x] Remove hard mode after infinite mode includes hidden dates.

## Future Mobile App

- [x] Keep shared logic free of browser APIs.
- [x] Keep multiplayer protocol independent from React DOM.
- [ ] Plan for Expo React Native as the likely mobile client.
- [ ] Reuse the shared logic and Socket.IO event contract in the mobile app.
- [ ] Rebuild mobile UI natively instead of depending on the web layout.
