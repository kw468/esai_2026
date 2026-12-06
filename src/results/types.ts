export interface Standing {
  participantId: string;
  value: number | null;
  roundsScored: number;
  status: "ranked" | "incomplete" | "pending";
}

export interface RoundScore {
  participantId: string;
  value: number | null;
  status: "scored" | "missing" | "pending";
}

export interface AirportOutcome {
  code: string;
  cancellations: number;
  departureDelay: number | null;
  arrivalDelay: number | null;
  departureObservations: number;
  arrivalObservations: number;
}

export interface ReleasedRound {
  id: string;
  label: string;
  forecastDate: string;
  releasedAt: string;
  task: string;
  metricLabel: string;
  metricDescription: string;
  unit: string;
  scores: RoundScore[];
  airports: AirportOutcome[];
}

/** Public display contract. No submission files, identities, PINs or hidden rounds. */
export interface ResultsFeed {
  version: 1;
  mode: "competition" | "rehearsal";
  updatedAt: string | null;
  overallLabel: string;
  overallDescription: string;
  standings: Standing[];
  rounds: ReleasedRound[];
}

export interface MapAirport {
  code: string;
  name: string;
  x: number;
  y: number;
  labelX: number;
  labelY: number;
  anchor: "start" | "end";
}

export interface MapGeometry {
  width: number;
  height: number;
  states: { name: string; path: string }[];
  airports: MapAirport[];
}

export type MapMetric = "cancellations" | "departureDelay" | "arrivalDelay";
