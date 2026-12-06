import production from "../config/competition.json";
import type { Competition } from "../src/shared/types";

export function demoConfig(now = new Date()): Competition {
  return {
    ...production,
    mode: "demo",
    fileMode: "open",
    title: "Airport prediction competition · local demo",
    teams: ["1", "2"],
    rounds: production.rounds.map((round, index) => ({
      ...round,
      enabled: index === 0,
      opensAt: null,
      closesAt: index === 1 ? now.toISOString() : null,
      units: ["ATL", "BOS", "JFK", "LAX"],
      targets: [
        {
          column: "predicted_delayed_flights",
          label: "Predicted delayed flights",
          min: 0,
        },
        {
          column: "predicted_cancellations",
          label: "Predicted cancellations",
          min: 0,
        },
      ],
    })),
  };
}
