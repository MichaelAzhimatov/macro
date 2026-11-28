**0.3 import-export** — bring history in, take all data out.
In: legacy HTML log text, or JSON text, or Day[]. Out: `{ days, errors }`, or pretty JSON.
Never evals; unreadable records go to `errors`, other days survive.
Also `importLegacyFoods(js)`: reads an older `const G / U / STD` food table into `{ foods, composites, errors }`; provenance from trailing comments.
