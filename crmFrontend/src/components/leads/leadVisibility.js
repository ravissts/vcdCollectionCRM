export function hasLeadVisibility(visibility) {
  return [visibility?.all, visibility?.team, visibility?.assigned].some((value) => value === true);
}
