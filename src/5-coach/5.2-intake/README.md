**5.2 intake** — first-meeting numbers: weight, height, age, sex, activity, goal become starting targets.
In: an `Intake` (kg, cm; `lbToKg`/`inToCm` convert). Out: `validateIntake` -> `{intake, errors}`; `startingTargets` -> `{targets, explain}`.
Published formulas only (Mifflin-St Jeor); every step is written out in `explain`. No AI.
Protein and fat use a reference weight (the lower of actual and BMI 25 for the height). A lose goal whose calorie floor leaves under 100 kcal a day of deficit returns `targets: null` and an `errors` entry.
