# ToDoList · Gia Huy Daily Timeline

Interactive branched daily timeline scheduler blending kinetic Kurato-style motion choreography with the dark-navy editorial aesthetic of [`giahuydevtrai.online`](https://giahuydevtrai.online/).

**Live site:** [https://todolist.giahuydevtrai.online/](https://todolist.giahuydevtrai.online/)

## Highlights
- **Branched Daily Timeline**: Self-drawing SVG horizontal rail with rounded vertical trunks, curved task branches, and inline `[+]` branch composers under every timestamp (`11h45`, `14h00`, custom `xx:xx` slots).
- **Draggable Date / Month / Year Scrubber**: Grab and scrub across days of the month with live date preview, activity indicators, month/year picker, and keyboard arrows (`←` / `→` / `T`).
- **Kinetic Micro-Interactions**: Staggered load choreography, rolling odometer KPI numbers, liquid sliding pill tabs, Kurato-style morphing `Complete / Verify` buttons, and floating `Undo` toasts (`Ctrl+Z`).
- **Up Next & Quick Slot Scheduler**: Live second-by-second rolling countdown to your next milestone plus a 10-day one-tap time slot booking grid.
- **Priorities & Daily Habits**: 4-segment intensity meters, priority banner alerts, and streak verification cards.
- **Quality of Life**: Command Palette (`Ctrl+K`), natural language parser (`14:30 Ôn giải tích 60m !high #study`), floating Pomodoro focus timer with audio chime, drag-and-drop rescheduling between branches, unfinished-task rollover, 1-tap day templates, `.ICS` calendar export, JSON backup/restore, Markdown summary copy, Dark/Light mode, and VI/EN toggle.

## Development
```bash
npm install
npm run dev
npm run build
```
