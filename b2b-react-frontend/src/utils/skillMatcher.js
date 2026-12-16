export const normalize = value => [
  ...new Set(
    (Array.isArray(value) ? value : value.split(","))
      .map(s => s.trim().toLowerCase())
      .filter(Boolean)
  )
];

export function skillMatcher(skills, required) {
  const need = normalize(required);
  const have = normalize(skills);

  return need.length
    ? Math.round(
        100 * need.filter(s => have.includes(s)).length
        / need.length
      )
    : 0;
}