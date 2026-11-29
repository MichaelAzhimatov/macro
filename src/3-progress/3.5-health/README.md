**3.5 health** — injuries, illnesses and protocols the coach records.
In: untrusted raw entries and a `today` ISO date. Out: `{items, errors}`, `activeHealth`, `sortHealth`.
Active means started, not closed, not past its end date.
Also lab results (`validateLabs`, `sortLabs`: test, value, unit, date, note) and an optional `joint` on injuries (one of 2.1's joints; refused on illnesses and protocols).
