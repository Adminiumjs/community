/**
 * Whose rows are whose on the team's side: a card is its own person's, and what the team wrote is whoever's card stands on it.
 * Nobody writes in a colleague's name (`set`).
 */
const WRITTEN = [{ column: "team_id", person: "user_id", set: "self" }];

export const BELONGS: Record<string, unknown[]> = {
  team: [{ column: "user_id" }],
  posts: WRITTEN,
  comments: WRITTEN,
};
