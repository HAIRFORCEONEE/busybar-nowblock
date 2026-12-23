# HyperFocus for Notion

<img src="docs/logo.svg" width="96" alt="HyperFocus for Notion logo: a red lightning bolt">

Your Notion tasks on BUSY Bar, with a focus timer that logs real start and end times.

Put your day in order in Notion by giving each task a time block. HyperFocus shows the first task that isn't done.
Press **Start** and it writes the real start time to Notion and runs a focus timer: 25 minutes of work, 5 of rest,
round after round. Press **OK** when you finish: it writes the end time and ticks the task off. The back screen tells
the people around you whether you're in FOCUS, on a BREAK, or FREE.

![Working](screenshots/front-1.png) ![Resting](screenshots/front-2.png) ![Done](screenshots/front-3.png) ![All done, with the day's real time against the estimates](screenshots/front-4.png)

## How it works

- **The time blocks set the order.** The next task is the first one today that isn't done, whatever the clock says.
  A task planned for 9:00 that isn't done is still next at 11:00. Nothing runs until you press Start.
- **Start writes the real start time** to the task's date and clears its planned end. A focus timer begins: work rounds
  and rests (25 and 5 minutes by default, set in the settings; rest 0 turns rests off). A chime marks each change.
- **The big timer is the task's estimate.** It counts down from the real start, e.g. `24:10`. Past the estimate it
  turns red and counts up the time over it, e.g. `+3:25`. Nothing stops: the estimate is only there to measure
  against. A task without an estimate counts up from Start. Bottom right, a small pomodoro timer like BUSY's own:
  minutes and seconds to the next rest over a short bar, in amber while you rest. Hold **OK** to switch rounds between your default, 25/5, 50/10 and off.
- **OK writes the real end time** and ticks the task off. Rest counts toward the task's time. With real start and end
  times, Notion formulas such as *actual time* or *estimate accuracy* show what happened, not the plan.
- **Pause:** press Start / Pause while working. The timer stands still, the back screen says **PAUSED**, and the
  time away is left out: when you finish, the end time written to Notion is the start plus the time actually worked,
  so *actual time* formulas count work only. Press Start / Pause again to carry on where you were.
- **Switching tasks:** scroll to another task and press Start. The one you were on gets its end time but isn't ticked
  off, so it stays in the list.
- **The bar remembers** the task you're on. After a restart the timer carries on where it was.
- **The day in numbers.** Turn the wheel past the last task, or finish them all: the real time spent today and how it
  compares with the estimates, e.g. `4h10 spent · 112%` (took 12% longer than estimated; green within 10%, amber
  within 50%, red beyond). Your planning gets a score at the end of each day.

**Front screen**

| Situation | Shows |
| --- | --- |
| Waiting | `Next: <task>`, `Press Start`, its estimate |
| Working | task name, green countdown of the estimate on the left; bottom right, the round counting down over a short bar |
| Resting | task name in grey, the estimate still counting, the rest counting down in amber over an amber bar |
| Paused | task name in grey, amber count-up of the time away, `PAUSE`, the bar standing still |
| Start, pause, carry on, finish | a shape pulses out from the centre and fills the screen: `Started`, `Paused`, `Back to it`, `Done! 51m` |
| Over the estimate | as working, with the timer in red counting up, e.g. `+3:25` |
| All done | `All done today`, time spent, and how it compares with the estimates |
| Past the last task (wheel) | `Today: 5 done`, time spent, the same comparison |

**Back screen**

- **FOCUS** · *break at 9:28 AM* while you work, **BREAK** · *back at 9:33 AM* while you rest, **PAUSED** · *since 9:41 AM*,
  **FREE** between tasks.
- While you work or rest, a large bar fills through the round, with a dot for each round done.
- When everything's done: **FREE** · *4h10 on tasks today*.
- Optionally the task name too, or nothing at all (see Settings).

## Controls

| Control | What it does |
| --- | --- |
| Start / Pause | Start the next task, or the one you scrolled to (press again at once to cancel). While working: pause, and carry on. |
| OK | Finish the task you're on. Hold: switch pomodoro rounds (default, 25/5, 50/10, off). Press again at once to undo (Done as a checkbox only). On a task you scrolled to: tick it off, or untick it. |
| Scroll wheel | Browse today's tasks; one step past the last is the day summary. Returns to now after 10 seconds. |
| Hold Start / Pause | Refresh from Notion now. |
| Back | Stop browsing, or quit. |

## Demo mode: try it without Notion

HyperFocus works with your own Notion tasks, so using it for real needs a Notion connection (see Set up). To let
anyone see it work first, without a Notion account, the app runs a **demo** until a Notion token and database are
set: a sample day of seven tasks, kept in memory on the bar.

- The screen says `Demo: fast` at launch, and `DEMO` where the next task's estimate would be.
- Everything works as it does with Notion: Start, work rounds and rests, OK, undo, switching tasks, the day summary.
- **It runs fast:** 1-minute work rounds and 20-second rests, and estimates of a minute or two, so a whole cycle
  (focus, chime, break, back to work, done) shows in under 2 minutes. With Notion, the settings' lengths apply.
- Nothing is sent anywhere and nothing is saved. The sample day starts over at every launch.

As soon as a token and database are filled in, the app uses Notion instead.

## Set up

1. **Create a Notion connection.** In Notion, open **Developer tools** → **Developer connections** → **New connection**
   (or go to [notion.so/profile/integrations](https://www.notion.so/profile/integrations)). Choose **API token**
   (internal), give it **Read content** and **Update content** only, and copy its token.
2. **Give it your tasks database, and nothing else.** In the connection's **Content access** tab, add the database.
   Or open the database in Notion, then **•••** → **Connections** → add it.
3. **Fill in the settings** on BUSY Bar (**Apps → HyperFocus → Setup**) or, easier for long text, in the bar's web
   interface (**Apps** tab):
   - **Notion token:** the secret from step 1.
   - **Tasks database:** the database's link (Notion → **Share** → **Copy link**) or its ID.
   - **Date property**, **Done property:** the names of those properties in your database, if they aren't `Date` and
     `Done`.

Your database needs:

| Property | Type | Used for |
| --- | --- | --- |
| Date (any name) | Date, with **Include time** | The order of the day; the real start and end times are written here |
| Done (any name) | Checkbox, Status or Select | Ticking tasks off |
| Estimate (optional) | Number (minutes), Select, Text or Formula, e.g. `30min`, `1h` | Time left, counted from the real start |

Tasks with a date but no time (all-day) aren't shown: they have no place in the order.

## Settings

| Setting | Default | |
| --- | --- | --- |
| Notion token | | The connection's API token. Stored on the bar, shown masked. Without it, the app runs the demo. |
| Tasks database | | Link or ID. |
| Date property | `Date` | |
| Done property | `Done` | |
| Done option | `Done` | For a Status or Select Done property: the option that means done. |
| Estimate property | | Optional. |
| Work round, minutes | 25 | Focus time before each rest. |
| Rest, minutes | 5 | 0 turns rests off. Rest counts toward the task's time. |
| Refresh, minutes | 5 | How often to read Notion. Hold Start / Pause to refresh at once. |
| Time format | 12-hour | |
| Back screen | Focus or free | Or *Status and task name*, or *Nothing*. |
| Chime at rests and estimates | On | |

## Messages

| Message | What to do |
| --- | --- |
| Check token | Notion didn't accept the token. Copy the secret again. |
| Share DB | Notion can't find the database: give the connection access to it (step 2), or check the link. |
| Date prop? / Done prop? | No property with that name and type. Check the names in the settings, including capitals. |
| Offline | BUSY Bar can't reach Notion. Check its Wi-Fi. |
| Notion 5xx, Busy, wait | Notion had a problem. The app tries again in 1, 2, 4… minutes, keeping what's on screen. |
| Check setup | Notion turned a request down (HTTP 400). Check the property names and types in the settings. |
| Can't undo | Your Done property is a status or select: untick it in Notion. |

When a start, finish or undo doesn't reach Notion, the message shows briefly and the bar goes back to how it was:
press the button again.

## Privacy

The token stays on your BUSY Bar, in the app's settings. The app talks only to `api.notion.com`, and reads only the
name, date, done and estimate properties of today's tasks. It writes only the date and done properties.
The task you're working on is kept on the bar (its Notion id and start time) so a restart can pick it up.

## Development

```sh
npm install
npm test              # schedule logic tests
npm run typecheck
npm run build         # dist/io.github.hairforceonee.nowblock.tgz
npm run app:install   # install on a BUSY Bar over USB
npm run app:run
```

No BUSY Bar? Use [BUSY Bar Emulator](https://github.com/busy-app/busybar-emulator). To try the app without a Notion
account, see [test/README.md](test/README.md).

| File | |
| --- | --- |
| `src/main.ts` | Entry point: state, the timer, buttons, Notion writes, drawing |
| `src/notion.ts` | Notion API client |
| `src/demo.ts` | The demo's sample day, used until Notion is set up |
| `src/schedule.ts` | The next task, work and rest rounds, estimates — pure functions, tested in `test/` |
| `src/screens.ts` | Display elements for the front and back screens |
| `src/settings.ts`, `src/appmeta/settings.json` | Settings |
| `src/text.ts` | ASCII clean-up and time formatting |

## License

MIT, see [LICENSE](LICENSE).
