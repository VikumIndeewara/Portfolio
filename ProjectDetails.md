# My Portfolio

## About me
Statistics & Operations Research student, University of Peradeniya.
Projects: RAG chatbot over lecture notes, goal programming model for a
manufacturer, Perabeats media club (video/photo).

## Tech
Next.js (App Router), TypeScript, Tailwind, Framer Motion.

## How we work
- The main session is the ORCHESTRATOR: it plans, delegates to subagents,
  merges work, and makes ALL git commits.
- Delegate building to `builder`, review to `reviewer`, visual polish to `designer`.
- Every page section must have a `data-section="Name"` attribute.

## Trace logging (IMPORTANT)
After EVERY task (yours or a subagent's), append one line to `trace/trace.jsonl`:
{"id":"s01","role":"builder","action":"what was asked","result":"what happened",
 "status":"ok|error|fixed","start":"ISO time","end":"ISO time",
 "commit":"hash or null","sections":["Projects"]}
Never edit old lines. Log errors honestly.