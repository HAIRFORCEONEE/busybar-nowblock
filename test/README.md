# Testing HyperFocus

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
6. Set the bar's clock to the sample day, 4 December 2026 (the tasks run from 8:00 to 15:30, UTC−5; only their order matters):
   `busy-emulator time set 2026-12-04T14:15:00Z`, then `busy-emulator time advance 30m` to move through it.

The mock also takes `GET /_mock/day?d=YYYY-MM-DD` (move the sample to another day), `/_mock/many?n=60` (a long day,
to check memory), `/_mock/fail?n=3` (the next requests fail with 503) and `/_mock/state` (the tasks as they are now).

## What to check

`busy-emulator time advance 25m` moves through work rounds and rests; `/_mock/state` shows what the app wrote.

| Do | Front screen | Back screen | Notion (`/_mock/state`) |
| --- | --- | --- | --- |
| Nothing yet | `Next: <task>`, `Press Start`, estimate | FREE, between tasks | unchanged |
| Start | `Started`, then a green work countdown and the estimate left | FOCUS, break at … | start = now, end cleared |
| Start / Pause while working (after 3 s) | `Paused` pulse, amber count-up, `PAUSE` | PAUSED, since … | unchanged |
| Start / Pause again | `Back to it`, the round carries on where it stopped | FOCUS | unchanged; at OK the end is start + time worked |
| Start again within 3 s | `Cancelled`, back to waiting | FREE | start and end as planned |
| 25 minutes later | amber countdown, `REST`; a chime | BREAK, back at … | unchanged |
| Past the estimate | red `+12m` | FOCUS | unchanged |
| OK | `Done! 51m`, then the next task | FREE | end = now, Done ticked |
| OK again within 3 s (checkbox Done) | `Undone`, back to working | FOCUS | end cleared, Done unticked |
| Wheel to another task, Start | that task's timer | FOCUS | the previous task gets an end, not Done |
| Restart the app while working | the same timer, where it was | FOCUS | unchanged |
| Hold Start | `Refreshing` | unchanged | read again |
| No token or database (demo mode) | `Demo: fast`, then the sample day's first task with `DEMO`; 1-minute rounds, 20-second rests | as with Notion | nothing is sent |
| OK on the task you're on | the front screen flashes green | | |
| Wheel past the last task | `Today: n done`, time spent, % of estimates | | |
| Wrong token / not shared / property not found | `Check token` / `Share DB` / `Date prop?` | blank | |

The task being worked on is kept in the app's `localStorage`, so restarting the mock doesn't stop it. Finish it with
OK (or cancel it right after Start) before starting the sample day over.
