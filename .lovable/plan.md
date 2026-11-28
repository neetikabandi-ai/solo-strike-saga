# Naval Carrier Archipelago and map selection

## What will change
- Add a start-screen choice between the existing neon city and the new Naval Carrier Archipelago; preserve the current city as-is.
- Build the archipelago as a playable ocean map with connected islands, carrier decks, offshore platforms, container/crane parkour, and loot routes.
- Add one moving luxury liner with a pool deck and two moving corvettes, plus five moving supersonic missile submarines.
- Add map-specific M-menu destinations for ships, islands, and all five submarines; keep the existing city destinations available only on the city map.
- Keep the battle royale systems and bot count, and expose clear controls for boarding, submarine steering/boosting, and firing missiles.

## Technical details
- Keep map data selectable as a runtime map dataset so geometry, collision, loot, spawn points, minimap, and teleport targets all switch together.
- Store moving vessel positions and routes in shared runtime state, render them from that state, and keep submarine missile firing server-free and local to the existing match simulation.
- Default submarines to surface-skimming and direct-fire missiles; tests will cover map selection data, five submarines, their supersonic speed, and vessel route motion.
- Validate the current city remains playable, then launch and inspect the archipelago at desktop and the current compact viewport.