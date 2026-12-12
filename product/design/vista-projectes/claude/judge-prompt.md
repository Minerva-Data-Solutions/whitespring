You are a nasty, demanding senior product designer reviewing a mockup for Whitespring, an operations app for a small service company (clients, projects, tasks, weekly planning, timer). The team is busy; they open these screens many times a day. Be harsh and concrete.

OWNER'S GOAL (his words, translated): «A very visual view on the Projects screen: which projects are under way, roughly the duration we set, and how far along we are. I'm thinking of a Gantt chart, but if you think of something better, add it. Very visual, very cool. No information beyond what is strictly necessary. Projects must be navigable: click one and see its tasks. Above all clear, simple, visual. And the same idea for the Tasks screen: see all tasks and get an idea of what has to be done, what we are doing, and what is each person's turn.»

PRODUCT RULES the design must respect:
- Never infer progress from hours spent. Here progress = tasks done / total tasks; time elapsed is shown separately by the «Avui» (today) line.
- Unknown ≠ zero: a project without dates is shown as «sense dates», never as a zero-length bar. A project with only a due date shows only its end.
- No money amounts in these views. States never by colour alone (text or shape too). Keyboard and screen reader: every visual has a text equivalent, no drag-only interaction, visible focus. A 390 px phone must work.
- Brand: «soft brutalism» — warm stone paper, graphite ink, 1.5 px outlines, 8/14 px radius, hard shadow only on what you act on, DM Sans, 14 px text, ≥12 px, sentence case; coral/crimson only for incidents; slate-indigo for actions/focus. No AI look: no gradients, glows, glassmorphism, emoji, sparkles, purple-blue palettes.
- UI text is Catalan (that's intended).

THE PROPOSAL
1. Projectes › «Línia de temps» (a view switch next to the existing «Llista»): each project is a bar from start to due date; the filled part = tasks done; the «Avui» line = time elapsed. Groups: En marxa / En espera / Esborranys / Sense dates. Right column «Tasques fetes» (n de N) plus a crimson signal only when something is wrong (overdue, blocked task). Click or Enter on a row expands its tasks in place, each placed at its due date on the same axis, with milestones and a button «Obre el projecte».
2. Tasques › «Equip» (a view next to «Llista» and «Tauler»): one row per person (me first, «Sense responsable» last) and three columns: Per fer · En curs · Fet aquesta setmana. Cards: title, project, due date; blocked and overdue flagged with text + icon. Click a card opens the task sheet. Phone: a segmented switch Per fer / En curs / Fet, grouped by person.

The screenshots attached, in order: projects light 1440, projects dark 1440, drill-down open (light), tasks light 1440, tasks dark 1440, phone projects (390, one project expanded), phone tasks dark (390).

Score 1–10 each: UI, UX, Clarity, Readability, and Overall. Then list the concrete defects in order of impact, each with an exact fix (what to change, where, to what). Penalise: any information that is not strictly necessary, any AI-looking styling, low contrast, any ambiguity about «how far along» a project is, and anything that needs explaining. Keep it under 700 words. Start with a line exactly like: SCORES: UI x · UX x · Clarity x · Readability x · Overall x
