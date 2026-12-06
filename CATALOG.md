## Your Notion tasks, timed on your desk

Put your day in order in Notion by giving each task a time block, and Now Block works through it with you:

- **Next up**: the first task that isn't done, with its estimate. Nothing runs until you press **Start**.
- **Start** writes the real start time to the task in Notion and begins a focus timer: 25 minutes of work, then 5 of rest, round after round. A chime marks each change.
- **Time left on the estimate** shows beside the timer, and turns into a red **+12m** when you go over, so you see how good your estimates are.
- **OK** finishes the task: the screen flashes green, the real end time goes into Notion and the task is ticked off. Rest counts toward the task's time.
- **Your day in numbers**: when everything's done, or one turn of the wheel past the last task, the real time spent today against your estimates, e.g. *4h10 spent, 112%*.

With real start and end times in Notion, formulas such as *actual time* and *estimate accuracy* measure what happened, not what you planned.

The **back screen** faces the room: **FOCUS**, break at 9:28 AM; **BREAK**, back at 9:33 AM; or **FREE** between tasks, with a large bar filling through each round and a dot for every round done. It can also show the task name, or stay dark.

**Try it without Notion:** until you add a Notion token, Now Block runs a demo day of sample tasks, marked DEMO, with sped-up 1-minute rounds and 20-second rests, so you can see the whole flow in under 2 minutes. Nothing is sent or saved.

## Controls

- **Start / Pause**: start the next task, or the one you scrolled to (press again at once to cancel). While working, pause and carry on: time away is left out of the task's time.
- **OK**: finish the task. Press again at once to undo (with a Done checkbox).
- **Scroll wheel**: browse today's tasks. Start on another task switches to it.
- **Hold Start / Pause**: refresh from Notion.
- **Back**: stop browsing, or quit.

## Set up

1. Create an internal connection in Notion (Developer tools → New connection, API token) with Read and Update content, and copy its token.
2. Give it your tasks database only: in the connection's **Content access**, or **•••** → **Connections** on the database.
3. In **Apps → Now Block → Setup** (or the bar's web interface), paste the token and the database link. If your properties aren't called *Date* and *Done*, enter their names, and the name of your estimate property if you have one (e.g. *Time* with options like *30min*).

Your database needs a **Date** property with times and a **Done** checkbox, status or select. Work and rest lengths are in the settings; rest 0 turns rests off.

The token stays on your BUSY Bar, and the app talks only to api.notion.com.
