## Your Notion day, on your desk

Plan your day in Notion by giving each task a start and end time, and Now Block shows that plan as it runs:

- **The task you should be on now**, with a countdown to the end of its block. It turns amber in the last 5 minutes.
- **Running over?** When a block ends and the task isn't ticked off, a red timer counts up and a chime plays, so you notice when a task takes longer than planned.
- **Between blocks**, the next task and how long until it starts.
- **Today's progress**: how many blocks are done.

The **back screen** faces the room: **FOCUS** until 10:00 AM, or **FREE**, next at 12:00 PM. It can also show the task name, or stay dark.

## Controls

- **Scroll wheel**: browse today's blocks
- **OK**: mark the task done in Notion (press again to undo)
- **Start / Pause**: refresh now
- **Back**: quit

## Set up

1. Create an internal integration at notion.so/profile/integrations with Read and Update content, and copy its secret.
2. Share your tasks database with it: **•••** → **Connections**.
3. In **Apps → Now Block → Setup** (or the bar's web interface), paste the secret and the database link. If your properties aren't called *Date* and *Done*, enter their names.

Your database needs a **Date** property with times and an end date, and a **Done** checkbox, status or select. An optional estimate property (e.g. *30min*) sets the block length for tasks without an end time.

The token stays on your BUSY Bar, and the app talks only to api.notion.com.
