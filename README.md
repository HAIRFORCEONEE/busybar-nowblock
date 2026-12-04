# Now Block

Your Notion time blocks, live on BUSY Bar.

If you plan your day in Notion by giving each task a start and end time, Now Block puts that plan on your desk:
the task you should be on right now, how long is left in its block, and what's next. Tick a task off with one press
and it's ticked off in Notion. The back screen tells the people around you whether you're in FOCUS or FREE.

![Focus](screenshots/front-1.png) ![Between blocks](screenshots/front-2.png) ![Running over](screenshots/front-4.png)

## What you see

**Front screen**

- **In a block:** the task name, a countdown to the end of the block, and how many of today's blocks are done.
  The countdown turns amber in the last 5 minutes.
- **Block over, task not done:** the name turns amber and a red timer counts how far you've run over, so you
  notice when a task takes longer than planned. A chime plays when the block ends.
- **Between blocks:** the next task, a countdown to its start, and its start time.
- **Nothing left today:** "All done today", or "No more blocks" with how many got done.

**Back screen**

- **FOCUS** · *until 10:00 AM* while you're in a block, **FREE** · *next at 12:00 PM* between blocks.
- Optionally the task name too, or nothing at all (see Settings).

## Controls

| Control | What it does |
| --- | --- |
| Scroll wheel | Browse today's blocks. Returns to now after 10 seconds. |
| OK | Mark the task on screen done. Press again to undo (checkbox properties). |
| Start / Pause | Refresh from Notion now. |
| Back | Stop browsing, or quit. |

## Set up

1. **Create a Notion integration.** Go to [notion.so/profile/integrations](https://www.notion.so/profile/integrations),
   choose **New integration**, type **Internal**, and give it **Read content** and **Update content**.
   Copy its **Internal integration secret**.
2. **Share your tasks database with it.** Open the database in Notion, then **•••** → **Connections** → add the
   integration.
3. **Fill in the settings** on BUSY Bar (**Apps → Now Block → Setup**) or, easier for long text, in the bar's web
   interface (**Apps** tab):
   - **Notion token:** the secret from step 1.
   - **Tasks database:** the database's link (Notion → **Share** → **Copy link**) or its ID.
   - **Date property**, **Done property:** the names of those properties in your database, if they aren't `Date` and
     `Done`.

Your database needs:

| Property | Type | Used for |
| --- | --- | --- |
| Date (any name) | Date, with **Include time** and an **End date** | Each task's time block |
| Done (any name) | Checkbox, Status or Select | Ticking tasks off |
| Estimate (optional) | Number (minutes), Select, Text or Formula, e.g. `30min`, `1h` | Block length when a task has a start time but no end |

Tasks with a date but no time (all-day) aren't shown: they have no block.

## Settings

| Setting | Default | |
| --- | --- | --- |
| Notion token | | Internal integration secret. Stored on the bar, shown masked. |
| Tasks database | | Link or ID. |
| Date property | `Date` | |
| Done property | `Done` | |
| Done option | `Done` | For a Status or Select Done property: the option that means done. |
| Estimate property | | Optional. |
| Refresh, minutes | 5 | How often to read Notion. Start / Pause refreshes at once. |
| Time format | 12-hour | |
| Back screen | Focus or free | Or *Status and task name*, or *Nothing*. |
| Chime at block end | On | |

## Messages

| Message | What to do |
| --- | --- |
| Open Setup | Add the token and database in the settings. |
| Check token | Notion didn't accept the token. Copy the secret again. |
| Share DB | Notion can't find the database: share it with the integration (step 2), or check the link. |
| Date prop? / Done prop? | No property with that name and type. Check the names in the settings, including capitals. |
| Offline | BUSY Bar can't reach Notion. Check its Wi-Fi. |
| Notion 5xx, Busy, wait | Notion had a problem. The app tries again in 1, 2, 4… minutes, keeping what's on screen. |

## Privacy

The token stays on your BUSY Bar, in the app's settings. The app talks only to `api.notion.com`, and reads only the
name, date, done and estimate properties of today's tasks.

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
| `src/main.ts` | Entry point: state, timers, buttons, drawing |
| `src/notion.ts` | Notion API client |
| `src/schedule.ts` | What's on now, what's next, progress — pure functions, tested in `test/` |
| `src/screens.ts` | Display elements for the front and back screens |
| `src/settings.ts`, `src/appmeta/settings.json` | Settings |
| `src/text.ts` | ASCII clean-up and time formatting |

## License

MIT, see [LICENSE](LICENSE).
