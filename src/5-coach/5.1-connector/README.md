**5.1 connector** — a stateless remote MCP server (POST /mcp) so the owner's Claude chat can log meals, read today, get closers, log weight, add foods, pull review data and write coach items. Same readers/validators as the app.
In: Claude's OAuth flow (the consent page asks for OWNER_TOKEN once) and JSON-RPC tool calls. Out: tool results as JSON text; data goes to the 0.4 `user_data` table.
Writes are read, change, conditional write (0.4's If-Match rule), retried up to 3 times, so a concurrent phone save is merged, not overwritten.
Health entries (`save_item` kind health, `get_lists`) are rows of the `health_entries` table, stamped like a phone's edit and merged by the one rule; review and action items stay lists.
