**5.1 connector** — a stateless remote MCP server (POST /mcp) so the owner's Claude chat can log meals, read today, get closers, log weight, add foods, pull review data and write coach items. Same readers/validators as the app.
In: Claude's OAuth flow (the consent page asks for OWNER_TOKEN once) and JSON-RPC tool calls. Out: tool results as JSON text; data goes to the 0.4 `user_data` table.
Caveat: the phone saves whole days, so a meal logged here survives only if the phone pulls before it pushes (the sync client merges meals by union).
