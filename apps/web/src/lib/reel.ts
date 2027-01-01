// Each transition spans 40 rendered frames. Use measured centers so wrapped text
// and the mobile sticky header don't move the scene change away from its card.
export function sceneAt(line: number, centers: number[], moving: boolean) {
  const segment = (i: number) =>
    Math.min(
      1,
      Math.max(0, (line - centers[i]) / (centers[i + 1] - centers[i])),
    );
  const position = segment(0) + segment(1);
  const active = Math.round(position);
  const progress = moving ? position : active;
  return { active, progress, frame: Math.round(progress * 40) };
}
