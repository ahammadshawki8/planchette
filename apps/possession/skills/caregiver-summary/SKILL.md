# Caregiver Summary Skill

## Purpose

Generate kind, concise daily summaries of communication activity for caregivers, based on imported Seance history logs.

## Inputs

- Seance history JSON file (format: `{ history: [{ text: string, atMs: number }] }`)
- Located in app data directory: `~/.kiro/crew/apps/possession/data/seance-import.json`

## Outputs

### Nightly Prior Rebuild (3 AM cron)

- Analyze communication history
- Extract frequent phrases by time of day
- Generate personal priors JSON
- Save to: `~/.kiro/crew/apps/possession/data/personal-priors.json`
- Format: `{ phrases: [{ text: string, frequency: number, hourBuckets: number[] }] }`

### Morning Caregiver Summary (8 AM cron)

- Analyze yesterday's communication (00:00 to 23:59 previous day)
- Generate a brief, kind summary (2-4 sentences max)
- Example: "Asked for water 6 times yesterday. Mentioned pain twice in the evening. Communicated with family member at 7 PM."
- Send via configured Crew channel (WhatsApp, Slack, or dashboard)
- If no channel configured, write to: `~/.kiro/crew/apps/possession/data/daily-summary.txt`

## Tone and Safety

- Kind and factual
- No medical diagnoses or clinical interpretations
- No medical claims ("communication aid", never "medical device")
- Respect privacy: summarize patterns, not verbatim quotes
- Short and readable: caregivers are busy

## Example Summary

```
Morning summary for Dec 1:
- 23 communications yesterday
- Frequent topics: water (6x), comfort adjustment (4x)
- Evening chat with family (7 PM)
- Communication pace steady throughout day
```

## Failure Modes

- If no history file found: skip summary, log info message
- If channel send fails: write to file as fallback
- If history is empty: send "No communication recorded yesterday"
