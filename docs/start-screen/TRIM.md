# Trim it

Take out the start, the end, or any number of parts in the middle. One screen, one video at the end. It belongs to the start screen described in `HANDOFF.md`.

## The idea

A strip shows the whole video. **Blue stays, faded goes.** Every piece that stays has a grip at both ends. Drag a grip, or press **Take out a part** to open a gap. Pressing play skips what was taken out, so people see the result before saving.

It works like the trimmer in a phone's photo app, so there is nothing to learn.

## Files

| File | What it does |
| --- | --- |
| `src/components/start/TrimJob.tsx` | The screen |
| `src/components/start/TrimStrip.tsx` | The strip: frames, grips, gaps, playhead, zoom window |
| `src/components/start/trimModel.ts` | Cuts, limits and zoom as plain functions, no React |
| `src/utils/jobs.ts` | `trimVideo(source, keep, options)` |

```ts
type Range = [start: number, end: number]; // seconds
/** Saves the parts in `keep`, in order, as one mp4. */
trimVideo(source: MediaSource, keep: Range[], options?: JobOptions): Promise<JobResult>
```

## Screen, top to bottom

1. The video, shown whole. Tapping it plays or pauses.
2. Title **What stays?** and the line “Drag the blue edges. Blue stays, faded goes.”
3. The strip.
4. Only while zoomed in: a slim map of the whole video, with the cuts and the part on show. Drag it to move along.
5. Play, `0:08.0 / 0:32.0`, zoom out, zoom in, undo. Then the picked edge with − and +, and **Take out a part**.
6. “Now **23.2 s**, was 32 s”, and **Save it**. With nothing taken out: “Nothing taken out yet”, and Save it is off.

While saving, 5 and 6 are replaced by the usual progress and Cancel. Cancelling or failing keeps the cuts.

## Rules

- A piece that stays is at least 0.3 s. A gap is at least 0.2 s; dragged smaller than that, it closes.
- **Take out a part** opens a gap at the playhead: a tenth of the video, 1 to 5 seconds, less if there is no room. It picks the gap's right edge, and zooms in if the gap would be too narrow to grab (under 90 px).
- A + in the middle of a gap puts it back. In a gap too narrow for it, pick one of its edges and **Put it back** appears next to Take out a part.
- Moving an edge shows that frame in the video.
- Zoom: + and − double and halve it. Holding an edge still for half a second also zooms in, keeping the edge under the finger. Tapping a gap or piece under 40 px wide zooms to it. The closest zoom shows about 6 seconds. While playing, the strip follows the playhead. Videos shorter than about 12 seconds need no zoom, so the buttons are hidden.
- Undo covers every change. One drag is one step.
- Leaving with cuts made asks first.
- **Done** has “Change the cuts”, which comes back with everything as it was. It has no “Remember this”: the same cuts never fit another video.
- “Too long to fit” in Make it smaller sends people here, with the same video.

## Accessibility

- Dragging is never the only way (WCAG 2.5.7): picked edges have − and + buttons of 0.1 s.
- Edges are `role="slider"` with a name (“Starts at”, “Gap from”, “Gap to”, “Ends at”) and the time as text. Arrow keys move 0.1 s, Shift and arrows 1 s. An edge that gets focus is brought into view.
- Every target is at least 44 px where there is room. Space plays and pauses, unless a button has focus.
- Putting back, taking out and undoing are announced.

## Start screen

Trim it is the first of eight tiles, which never change places. “Same as last time” is a dark bar above them, shown only when there is something to repeat. The “Do it yourself” tile is gone: “Open the full editor” does the same.

**Do more with this video** shows Make it smaller after a trim, and Trim it after anything else, then Vertical, GIF and Just the sound.
