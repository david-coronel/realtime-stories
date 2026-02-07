export const BASE_STORY_DATE = Date.UTC(2941, 3, 25, 0, 0, 0); // April 25, 2941 (Third Age)

export function buildStoryDate(day, time) {
  const [hours, minutes] = time.split(':').map(Number);
  const timestamp = new Date(BASE_STORY_DATE);
  timestamp.setUTCDate(timestamp.getUTCDate() + (Number(day) - 1));
  timestamp.setUTCHours(hours, minutes, 0, 0);
  return timestamp;
}

export function computeStoryDay(date) {
  const dayIndex = Math.floor((date.getTime() - BASE_STORY_DATE) / (24 * 60 * 60 * 1000));
  return Math.max(0, dayIndex) + 1;
}

export function decomposeStoryTimestamp(timestamp) {
  const date = new Date(timestamp);
  return {
    day: computeStoryDay(date),
    time: date.toISOString().slice(11, 16)
  };
}
