# Testing Now Block

## Unit tests

The schedule logic (`src/schedule.ts`) is plain TypeScript with no device calls:

```bash
npm test
```

## In BUSY Bar Emulator, without Notion

`notion-mock.mjs` answers the three Notion requests the app makes, with a sample day of tasks.

1. Start the mock: `node test/notion-mock.mjs` (port 8700).
2. Let apps reach it: `busy-emulator allow-local 8700`.
3. In `src/config.ts`, point `NOTION_API` at `http://127.0.0.1:8700/v1`. **Put it back before committing.**
4. Build and run: `busy-emulator dev`.
5. In the app's settings, set the token to `ntn_test_token` and the database to `0123456789abcdef0123456789abcdef`.
6. Set the bar's clock to the sample day, 4 December 2026 (the tasks run from 8:00 to 15:30, UTC−5):
   `busy-emulator time set 2026-12-04T14:15:00Z`, then `busy-emulator time advance 30m` to move through it.

The mock also takes `GET /_mock/day?d=YYYY-MM-DD` (move the sample to another day), `/_mock/many?n=60` (a long day,
to check memory), `/_mock/fail?n=3` (the next requests fail with 503) and `/_mock/state` (the tasks as they are now).

## What to check

| Situation | Front screen | Back screen |
| --- | --- | --- |
| Inside an undone block | task name, green countdown to the block's end, `done/total` | FOCUS, until 10:00 AM |
| Last 5 minutes of a block | countdown turns amber | same |
| Block ended, not ticked off | task name in amber, red count-up, `OVER` | FOCUS, wrapping up |
| Between blocks | `Next: <task>`, countdown to its start, its start time | FREE, next at 12:00 PM |
| Nothing left today | `All done today` or `No more blocks` | FREE, for today |
| Wheel turned | the browsed block and its times; `DONE` if done | unchanged |
| OK | `Done!`; OK again on a done task: `Undone` | follows the new state |
| No token or database | `Open Setup` | blank |
| Wrong token / not shared / property not found | `Check token` / `Share DB` / `Date prop?` | blank |
