**0.3 import-export** — bring history in, take all data out.
In: legacy HTML log text, or JSON text, or Day[]. Out: `{ days, errors }`, or pretty JSON.
Never evals; unreadable records go to `errors`, other days survive.
