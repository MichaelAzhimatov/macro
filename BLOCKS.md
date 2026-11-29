# Block map

Every piece of code belongs to one block. Status: `planned` · `building` · `done`.

| # | Block | Group | Depends on | Status | Lane |
|---|---|---|---|---|---|
| 0.1 | data-model | Core | — | done | controller |
| 0.2 | storage-sync | Core | 0.1, 0.3 | done | C |
| 0.3 | import-export | Core | 0.1 | done | C |
| 0.4 | sync-server | Core | 0.2, 0.3 | done | D |
| 0.5 | sync-client | Core | 0.1, 0.2, 0.4 | done | C |
| 1.1 | parser | Nutrition | 1.2 | done | A |
| 1.2 | food-table | Nutrition | 0.1 | done | A |
| 1.3 | day-totals | Nutrition | 0.1 | done | B |
| 1.4 | guardrails | Nutrition | 1.3 | done | B |
| 1.5 | closer | Nutrition | 1.1, 1.2 | done | A |
| 1.6 | anchoring | Nutrition | 1.1 | planned | |
| 1.7 | prices | Nutrition | 0.3 | done | C |
| 1.8 | nutrient-gaps | Nutrition | 1.1, 1.2, 1.3, 3.5, 4.5, 5.2 | done | B |
| 2.1 | exercise-library | Training | 0.1 | done | A |
| 2.2 | routines | Training | 2.1 | done | A |
| 2.3 | live-session | Training | 2.2 | done | B |
| 2.4 | rest-timer | Training | — | done | C |
| 2.5 | progression | Training | 2.3 | planned | |
| 3.1 | weight-trend | Progress | 0.1 | done | B |
| 3.2 | lift-progress | Progress | 0.1, 2.1 | done | A |
| 3.3 | review-data | Progress | 1.3, 2.1, 3.1, 3.2 | done | C |
| 3.4 | review-items | Progress | 0.1, 0.3 | done | C |
| 3.5 | health | Progress | 0.1, 0.3, 2.1 | done | C |
| 3.6 | action-items | Progress | 0.1, 0.3 | done | C |
| 3.7 | workout-sets | Progress | 0.1, 2.1, 3.2 | done | D |
| 4.1 | usda | Food data | 1.2, 4.5 | done | D |
| 4.2 | open-food-facts | Food data | 0.1 | parked (dropped) | B |
| 4.3 | barcode | Food data | 0.1, 4.1, 4.2 | parked (dropped) | B |
| 4.4 | receipts | Food data | 1.7 | planned | |
| 4.5 | nutrients | Food data | 0.1 | done | B |
| 5.1 | connector | Coach | 0.2, 0.4, 1.x, 3.x | done | D |
| 5.2 | intake | Coach | 0.1 | done | C |
| 5.3 | plan-builder | Coach | 2.1, 2.2, 5.4 | done | A |
| 5.4 | safety-rules | Coach | 2.1, 2.2, 3.5 | done | A |
| 5.5 | day-plan | Coach | 0.1, 1.1, 1.2, 1.5, 4.5 | done | A |
| 5.6 | coach-tools | Coach | 5.1, 5.3, 5.4, 1.8 | planned | |
| 5.7 | adaptive-targets | Coach | 0.1, 1.3, 5.2 | done | A |
| 6.0 | design | App | — | done | controller |
| 6.1 | two-page-swipe | App | 6.0 | done | A |
| 6.2 | log-box | App | 6.0, 1.1 | done | A |
| 6.3 | home-page | App | 6.0, 6.2, features 1, 3 | done | B |
| 6.5 | app-state | App | 0.2, 1.2, 6.1–6.3 | done | B |
| 6.8 | section-screens | App | 2.1, 2.2, 3.1, 3.2, 3.4–3.6, 6.0, 6.13 | done | C |
| 6.6 | today-screen | App | 1.3, 6.0, 6.2, 6.5 | done | B |
| 6.7 | my-foods | App | 1.2, 4.2, 4.3, 6.0, 6.5 | done | A |
| 6.9 | onboarding | App | 5.2, 6.0, 6.5 | done | A |
| 6.4 | workout-page | App | 2.1, 2.2, 2.3, 2.4, 3.2, 6.0, 6.5, 6.11, 6.13 | done | B |
| 6.10 | day-detail | App | 1.3, 6.0 | done | B |
| 6.11 | routine-editor | App | 2.1, 2.2, 6.0 | done | A |
| 6.12 | settings-data | App | 0.2, 0.3, 2.1, 2.2, 6.0, 6.5, 6.14, 6.16, 6.17 | done | B |
| 6.13 | exercise-progress | App | 2.1, 3.7, 6.0 | done | D |
| 6.14 | sync-settings | App | 0.2, 0.5, 6.0, 6.5 | done | D |
| 6.15 | health-screen | App | 1.8, 3.5, 4.5, 5.4, 6.0, 6.5 | done | B |
| 6.16 | plan-screen | App | 0.3, 2.2, 5.3, 5.4, 6.0, 6.4, 6.5 | done | A |
| 6.17 | food-coach | App | 5.5, 5.7, 6.0, 6.2, 6.5 | done | A |
| 6.18 | muscle-map | App | 2.1, 3.7, 5.4, 6.0 | parked (lane-a) | A |
