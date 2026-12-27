/** 15 -> "15s", 12.4 -> "12.4s", 75 -> "1:15" */
export const plainLength = (s: number) => {
  const r = Math.round(s * 10) / 10;
  return r < 60 ? `${r}s` : `${Math.floor(r / 60)}:${String(Math.round(r % 60)).padStart(2, '0')}`;
};
/** 0 -> "0:00", 95.3 -> "1:35" */
export const plainTime = (s: number) =>
  `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** Names we made up (video_01_15s) all look the same in a narrow list, so show "Clip 1" instead. */
const AUTO_END = /^(_(scene|speech))?(_\d{2,}(_\d+s)?|_\d+s_trim)(_part2)*$/;
export const isAutoName = (label: string, base: string) =>
  /^clip_\d+$/.test(label) || (label.startsWith(base) && AUTO_END.test(label.slice(base.length)));

/** "Clip 2", unless the person gave it a name. */
export const clipName = (label: string, index: number, base: string) =>
  isAutoName(label, base) ? `Clip ${index + 1}` : label;
