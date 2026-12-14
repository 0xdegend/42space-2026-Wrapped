// What the booth's two live props show: 42's last finished Blitz race, run again on the race board on the window
// sill, and the Points empowered into each agent's passes this week, which fill the pips of the Agentic Mining rig
// on the terminal. Read from 42's public feeds by app/api/live/route.ts.

export const TOKENS = ["BTC", "ETH", "SOL"] as const;
export const AGENTS = ["codex", "claude", "grok"] as const;
export type Agent = (typeof AGENTS)[number];

export type Live = {
  /** 42's last finished race: the winner (an index into TOKENS) and each token's price change over it, in percent */
  race: { id: string; winner: number; change: [number, number, number] } | null;
  /** Points empowered into each agent's passes in the week now running */
  empowered: Record<Agent, number> | null;
};
