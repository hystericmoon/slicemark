# Start screen: “What do you need?”

People open Slicemark with a job in mind, not a list of tools. The studio now opens with that question. They pick a job, add a video, and get the result in one or two taps. The full editor stays exactly as it is, one tap away.

**Status: built.** Everything below is in the app. Keep this file as the description of how the start screen should look and behave.

Read `docs/PROJECT-RULES.md` too: addresses, files and settings that must not change.

## Look at these first

Open in a browser, or read the HTML for exact sizes, colours and copy. They are pictures of the design, not code to import.

| Screen | Reference | Picture |
| --- | --- | --- |
| Start | `reference/start.html` | `screens/start.png` |
| Make it smaller | `reference/make-it-smaller.html` | `screens/make-it-smaller.png` |
| Join videos | `reference/join-videos.html` | `screens/join-videos.png` |
| Done | `reference/done.html` | `screens/done.png` |
| Phone: start, video already added | `reference/phone-start.html` | `screens/phone-start.png` |
| Phone: make it smaller | `reference/phone-make-it-smaller.html` | `screens/phone-make-it-smaller.png` |

File names, sizes and photos in them are examples. Show the person's own video and real numbers.

## Already done: use it, don't rebuild it

| File | What it gives you |
| --- | --- |
| `src/utils/jobs.ts` | `SIZE_TARGETS`, `planSmaller`, `makeSmaller`, `joinVideos` |
| `src/components/JobIcons.tsx` | `<JobIcon name="smaller" />` and the other tile pictures |
| `src/components/SlicemarkLogo.tsx` | The logo, coloured by `currentColor` |
| `src/utils/mediaAnalysis.ts` | `probeMediaFile(file)` returns a `MediaSource` |
| `src/utils/ffmpegEngine.ts` | `triggerBrowserDownload(url, filename)` |
| `src/index.css` | Colours (`--ground`, `--panel`, `--soft`, `--ink`, `--dim`) and the `btn`, `cta`, `card`, `opt` styles |

### `jobs.ts`

```ts
planSmaller(source, targetMb)                     // instant, nothing is processed
// → { verdict, width, height, videoKbps, audioKbps, estimatedBytes }
// verdict: 'already-fits' | 'sharp' | 'softer' | 'blurry' | 'too-long'

await makeSmaller(source, targetMb, { onProgress, signal })
await joinVideos(sources, { match, onProgress, signal })
// → { url, filename, bytes, width, height, duration }
// onProgress gets { percent, message }
```

- Cancel with an `AbortController`. A cancelled job rejects with an error named `AbortError`: go back quietly, don't show it as a failure.
- Other errors have a `message` written for people. Show it as it is.
- `result.url` is an object URL. Revoke it when the person starts over or leaves.
- Only one job can run at a time, and that includes exports from the editor: they share one engine, and cancelling one stops the other. Block leaving the screen, or cancel first.
- Everything happens in memory. Joining long videos can run out, so if the total length is over 20 minutes, say “Long videos may not finish on this device” above the button. Don't block it.
- If a video's length is unknown, `planSmaller` can only guess. Hide the sizes and the line under them, and keep the button.

## Build

Create:

- `src/components/start/StartScreen.tsx`
- `src/components/start/SmallerJob.tsx`
- `src/components/start/JoinJob.tsx`
- `src/components/start/JobDone.tsx`
- `src/utils/lastJob.ts`

Change:

- `src/App.tsx`: show these screens in the studio while no video is open in the editor, in place of `MediaIntake`, and wire up the jobs.
- `src/components/ExportModal.tsx`: add the “Remember this for next time” checkbox.
- `src/components/TopBar.tsx`: add a way back to the start screen.
- Remove `src/components/MediaIntake.tsx` once nothing uses it. Move its History and Install buttons to the start screen first.

Leave alone: `vite.config.ts`, `package.json`, `vercel.json`, `src/utils/jobs.ts`, `src/utils/ffmpegEngine.ts`, the landing page, and the editor's layout. No new packages.

## Start

Header: logo on the left, “Open the full editor” on the right.
Title: **What do you need?**
Line under it: **Pick one and add your video. It never leaves your device.**

Eight tiles, in this order. They never change places.

| Icon | Title | Line | What happens after a video is picked |
| --- | --- | --- | --- |
| `trim` | Trim it | Take out the bits you don’t want | Trim screen, see `TRIM.md` |
| `smaller` | Make it smaller | To fit WhatsApp or email | Make it smaller screen |
| `cut` | Cut it into clips | Every 30 seconds, or your way | Editor, Cut step, clips of 30 seconds |
| `quiet` | Remove the quiet parts | Long pauses, gone | Editor, Cut step, quiet parts removed |
| `vertical` | Make it vertical | For Reels, TikTok and Shorts | Editor, Look step, 9:16, one clip with the whole video |
| `join` | Join videos | Many clips, one video | Join videos screen (picker allows several files) |
| `gif` | Make a GIF | A few seconds, on repeat | Editor, Save step, GIF, one clip with the first 5 seconds |
| `sound` | Keep just the sound | Saves an MP3 | Editor, Save step, MP3, one clip with the whole video |

**Same as last time** is a dark bar (`#0e1233`) above the tiles, with what it was, e.g. “Vertical, 30-second clips”. It is shown only when something is remembered, and repeats it (see below). With nothing remembered there is no bar.

Two ways in, both must work:

1. **Job first.** Tapping a tile opens the file picker straight away. Closing the picker leaves the start screen as it was.
2. **Video first.** Dropping a video anywhere on the screen, or picking one from “Open the full editor”, needs no second picker. After a drop, the header becomes the video's thumbnail, title “What do you need?” and “name · length”. The next tile tapped uses that video. Give it a small “Remove” button.

While dragging a file over the window, the title says **Let go!**

Show History (only when there is some) and the install button as quiet pills in the header. On a phone they go under the tiles, with “Open the full editor”.

Layout: four columns from 1024px, two below that. On a phone tiles have no second line, and “Remove the quiet parts” is shortened to “Remove quiet parts”. The screen may scroll; nothing may be cut off.

## Opening a job in the editor

`loadVideoFile` in `App.tsx` resets every setting, and React state set there is not readable until the next render. So don't call the existing handlers straight after it. Keep the job as pending, and apply it once in an effect when it is ready:

- `cut`, `vertical`, `gif`, `sound`: when `source` is the new video.
- `quiet`: when `source` is set **and** `isAnalyzing` is false, because it needs `audioPeaks`. Then call `handleAutoRemoveSilence`. While waiting, show “Listening for quiet parts…”.

Useful existing pieces: `handleSmartSplitChange({ strategy: 'interval', intervalSeconds: 30 }, true)`, `handleAspectPresetChange('9:16')`, `setExportSettings`, `commitSnapshot`, `goToStep('trim' | 'framing' | 'overlay' | 'export')`.

Undo must not go back past the job's own starting point.

## Make it smaller

Left: the video, playable, with a “name · length” label. Right:

- Title **Where's it going?**
- Three choices from `SIZE_TARGETS`: name and “up to 64 MB”. WhatsApp is chosen at first. Real radio buttons in a `fieldset`.
- A box with two bars, **Now** and **After**, with sizes. The After bar is `estimatedBytes / source.size`. Under it, one line from the verdict:

| Verdict | Line | Button |
| --- | --- | --- |
| `sharp` | Still looks sharp | Make it smaller |
| `softer` | A little softer than before | Make it smaller |
| `blurry` | It will look blurry. A shorter clip would look better. | Make it smaller |
| `too-long` | Too long to fit. Cut it shorter first. | Cut it shorter (opens Trim it with the same video) |
| `already-fits` | It already fits | Save it anyway |

- Link: **Change more in the editor**. Opens this video in the editor.

Announce the line under the bars with `aria-live="polite"` so a screen reader hears it change with the choice.

## Join videos

- Title **What order?**, with an **Add a video** button (several files allowed).
- One card per video: number, thumbnail, name, length, and buttons to move it earlier, move it later and remove it. Dragging to reorder is a nice extra; the buttons must always be there, because dragging alone doesn't work for keyboard users.
- After a move, keep focus on the button that was pressed and announce “Interview is now 1 of 3”.
- Switch **Match size and loudness**, “So the clips feel like one video”. On at first. Pass it as `match`.
- Button **Join 3 videos**, with the real number. With only one video it is disabled and a line says “Add one more video to join”.
- The first video sets the shape of the result.

## Working

Replace the right side (or the bottom row on Join) with a progress bar, the `message` from `onProgress`, the percent, and **Cancel**. Use `role="progressbar"` with its value. Warn before closing the tab while a job runs.

If it fails, stay on the same screen with the choices kept, and show the message in a `role="alert"` box with **Try again**.

## Done

Download the file once by itself, then show:

- Tick, **Done**, “It's in your downloads”, and the new size.
- **Share it**: `navigator.share({ files: [file] })`. Show it only when `navigator.canShare?.({ files: [file] })` is true. Otherwise **Save again** becomes the main button and takes the full width. Closing the share sheet is not an error.
- **Save again**.
- Checkbox **Remember this for next time**, “It'll be one tap on the first screen”. Ticked at first. Not after a trim.
- After a trim: **Change the cuts**, back to the same video with its cuts.
- **Do more with this video**: Make it smaller (after a trim) or Trim it (after anything else), then Vertical, GIF, Just the sound. All use the *result*; the first opens its own screen, the rest the editor.
- Header button: **Start over**.

Move focus to the “Done” title when the screen appears.

## Same as last time

`src/utils/lastJob.ts` keeps one job in `localStorage` under `slicemark_last_job`. Copy the careful reading and writing from `src/utils/localHistory.ts`: never crash on missing or broken data.

```ts
type LastJob =
  | { v: 1; kind: 'smaller'; label: string; targetId: 'whatsapp' | 'email' | 'discord' }
  | { v: 1; kind: 'join'; label: string; match: boolean }
  | {
      v: 1;
      kind: 'editor';
      label: string;
      cut: 'interval' | 'quiet' | 'whole';
      intervalSeconds: number;
      aspectPreset: AspectPreset;
      fitMode: FitMode;
      exportSettings: ExportSettings;
    };
```

- Save it when a job finishes and the box is ticked. Unticking the box removes it.
- Never store the video, its name or its contents.
- `label` is the line on the tile, in plain words: “Small enough for WhatsApp”, “Joined, same size and loudness”, “Vertical, 30-second clips”, “Just the sound”.
- `smaller`: pick a video and it starts at once, unless the verdict is `blurry` or `too-long`; then show the screen first.
- `join`: pick the videos, then show the order screen.
- `editor`: pick a video, apply the settings, open the Save step. Don't export by itself.
- Hand-made cuts can't be repeated on another video. Save those as `whole`.

Add the same checkbox to `ExportModal` when an export is done.

## Look

- Background cobalt `#2b46ff`, cards white, text `#0e1233`, second text `#4b5078`, soft areas `#eef0ff`. The same in light and dark mode.
- Font Figtree, already loaded. Titles 900, tile titles 800.
- **All corners rounded evenly.** No shapes with one big corner, no slanted edges. Only the logo has its own shape.

| Thing | Radius |
| --- | --- |
| Big card | 28px |
| Tile | 24px, 20px on a phone |
| Picture area in a tile, choices, buttons | 14–16px |
| Header pills, round icon buttons | fully round |

- Copy: short, plain words. No “export”, “encode”, “bitrate”, “aspect ratio” or “compress” on these screens.
- Don't add features, badges, tips or marketing text that isn't in this document.

## Accessibility

- Everything works with the keyboard alone, with a visible focus ring: white on cobalt, `#0e1233` on white.
- Buttons and choices are at least 44×44px.
- Text contrast is at least 4.5:1, and 3:1 for control outlines.
- Tiles are real `<button>`s. Pictures in them are hidden from screen readers.
- Each screen has one `<h1>`, and focus moves to it when the screen changes.
- No animation when `prefers-reduced-motion` is on.
- Works at 390px wide and at 200% zoom with no sideways scrolling.

## Check before you finish

- [ ] The studio opens on “What do you need?”, and `/` still shows the landing page.
- [ ] Every tile works, job first and video first.
- [ ] Closing the file picker changes nothing.
- [ ] A file that isn't a video shows a clear message and keeps the screen.
- [ ] Make it smaller gives a file under the chosen size.
- [ ] Join works with a tall and a wide video, and with one that has no sound.
- [ ] Cancel works in the middle of a job, and a new job can start right after.
- [ ] “Same as last time” survives a page reload, and the first visit shows no bar.
- [ ] “Change more in the editor” keeps the video.
- [ ] The back button in the editor returns to the start screen, and asks first if there are unsaved changes.
- [ ] `npx tsc --noEmit` and `npm run build` pass.
