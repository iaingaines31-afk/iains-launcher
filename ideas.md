# Iain's Launcher — Ideas

## Background
- Dark space-themed background with animated stars inspired by the NikeHub reference.
- Keep the stars behind the launcher interface so the game library remains easy to read.

## Game library
- Build an original game library inspired by the organization of an Xbox-style library.
- Display games in a responsive grid of clickable game tiles.
- Each tile should show the game's name and a PNG cover image or thumbnail for that game.
- Selecting a tile should launch the selected game.

## Search
- Add a search bar inspired by the NikeHub search experience.
- Filter the game library by name as the user types.

## Reference
The supplied `nikehub350 (2) (1).html` file is a visual reference for the star background, search bar, and button concept only. Do not reuse its source code in the launcher. Build an original interface and use game artwork that we have permission to use.

## Excluded features
- Start with an empty game library. Do not import or include any of the old NikeHub games.
- No developer console, console password, cheat menu, or other console-related features from NikeHub.
- Only add new games that Iain chooses.

## Status
The first launcher interface is implemented. GTA III is the first selected game, with an original placeholder cover and local build/import setup in `games/gta3/`. The site now targets Chrome and Chromebook using static HTML, relative paths and a browser runtime availability check. Website visitors do not need a local build. The owner must publish an authorized compatible compiled WASM runtime; original game data is imported separately by each player.
