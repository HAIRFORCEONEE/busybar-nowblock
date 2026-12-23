## Plan in Notion. Focus at your desk.

HyperFocus for Notion turns your BUSY Bar into a focus timer for the tasks you already keep in Notion. It shows your next task, times it against your estimate, runs pomodoro rounds beside it, and writes when you really started and finished back into Notion.

- **One task at a time.** The bar shows what's next. Press Start when you begin and OK when you're done; HyperFocus ticks it off in Notion for you.
- **Two timers.** On the left, your task's estimate counts down, then counts up in red once you're over. Bottom right, a small pomodoro timer with a bar: 25/5, 50/10 or off.
- **Real times, only when you say so.** Nothing starts until you press Start, and only Start and OK write times to Notion.
- **Learn how long things really take.** At the end of the day you see your real time against your plan, e.g. *4h10 spent, 112% of estimate*.
- **Let people know when you're busy.** The back of the bar shows FOCUS, BREAK or FREE to anyone walking up to your desk.

**Try it first, no Notion needed.** Open HyperFocus without setting anything up and it runs a sped-up demo day, so you can see the whole thing in two minutes.

## What your Notion database needs

Any database of tasks works if it has these properties. The names can be anything; you type them into the settings.

- **A date with a time**, e.g. Date. Each task you want on the bar needs a start time today, e.g. 9:00 to 9:30 AM. Tasks with a date but no time are skipped.
- **Something that marks a task done:** a checkbox, or a status or select with an option such as Done.
- **An estimate (optional)**, e.g. Time: a number of minutes, or a select or text like 30min or 1h. Without one, the task timer just counts up.

## Set up, step by step

**1. Make a Notion connection**

1. In Notion, open Settings, then Connections, then Develop or manage integrations (or go to notion.so/profile/integrations).
2. Click New integration. Name it HyperFocus and pick the workspace your tasks are in.
3. Under Capabilities, tick Read content and Update content. Nothing else is needed.
4. Save, then copy the Internal Integration Secret. This is your token.

**2. Let the connection see your tasks**

1. Open your tasks database as a full page in Notion.
2. Click the ... menu at the top right, then Connections, and add HyperFocus.
3. Copy the database's link: the ... menu, then Copy link.

**3. Put it into HyperFocus on the bar**

1. Install HyperFocus for Notion from the catalog.
2. Open the bar's own settings page in a browser. Over USB it's at 10.0.4.20. Over Wi-Fi, use the address shown under Network on that page.
3. Go to Apps, then HyperFocus for Notion.
4. Paste your token into Notion token and the link into Tasks database.
5. Type your property names into Date property, Done property and, if you use one, Estimate property. For a status or select Done property, also set Done option.
6. Optional: change Work round and Rest (25 and 5 by default), the time format and what the back screen shows.
7. Click Save, then Start at the top of the page to restart HyperFocus with your settings.

The bar should now show your first task for today. Your token stays on your BUSY Bar, and HyperFocus only talks to Notion.

## How to use it

**Your day.** The bar shows the earliest task today that isn't done: Next, its name, and Press Start. It stays there until you press Start; opening the app never starts a timer.

**Buttons**

- **Start:** begin the task shown. HyperFocus writes the time you pressed it as the task's start in Notion and clears the planned end. While working, Start pauses, and pressing it again carries on; paused time isn't counted.
- **OK:** finish the task. HyperFocus writes the end time and ticks it done. Pressed by mistake? Press OK again while Done! is still showing to undo it.
- **Hold OK:** switch the pomodoro rounds: your default, 25/5, 50/10, off. During a task, a new round starts from then.
- **Dial:** look through today's tasks. One step past the last shows your day so far. Press Start on a task you scrolled to, to begin that one instead.
- **Hold Start:** read Notion again now. It also refreshes by itself every 5 minutes.
- **Back:** stop looking through tasks, or close the app.

**The screen while you work**

- Left: the task timer. Green while it counts down your estimate, then red and counting up, e.g. +3:25, once you're over.
- Bottom right: the pomodoro round counting down over a short bar, white while you work and amber during a break. Breaks count toward the task's time.
- A chime sounds when a round or break ends and when the estimate runs out.

**Tips**

- An unfinished earlier task stays as Next until you finish it, so tick off or move tasks you skip.
- To finish a task you did earlier, scroll to it with the dial and press OK. Pressing OK on a done task unticks it (checkbox only).
- Closing the app stops the task timer. When you come back, press Start again to begin a new timing.
