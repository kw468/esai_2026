export interface Target {
  readonly column: string;
  readonly label: string;
  readonly min?: number;
  readonly max?: number;
  readonly integer?: boolean;
}
export interface Round {
  readonly id: string;
  readonly label: string;
  readonly forecastDate: string;
  readonly enabled: boolean;
  readonly opensAt: string | null;
  readonly closesAt: string | null;
  readonly units: readonly string[];
  readonly targets: readonly Target[];
}
export interface Competition {
  readonly id: string;
  readonly title: string;
  readonly mode: "draft" | "live" | "demo";
  readonly fileMode: "open" | "predictions";
  readonly unitColumn: string;
  readonly unitLabel: string;
  readonly maxFileBytes: number;
  readonly teams: readonly string[];
  readonly rounds: readonly Round[];
}
export type RoundStatus = "draft" | "upcoming" | "open" | "closed";
export interface PublicRound extends Round {
  readonly status: RoundStatus;
}
export interface PublicConfig extends Omit<Competition, "rounds"> {
  readonly serverTime: string;
  readonly rounds: readonly PublicRound[];
}
export interface Prediction {
  readonly unit: string;
  readonly values: Readonly<Record<string, number>>;
}
export interface Validation {
  readonly errors: readonly string[];
  readonly predictions: readonly Prediction[];
}
export interface Receipt {
  readonly submissionId: string;
  readonly competitionId: string;
  readonly roundId: string;
  readonly forecastDate: string;
  readonly teamId: string;
  readonly submitter: string;
  readonly receivedAt: string;
  readonly savedAt: string;
  readonly rowCount: number;
  readonly sourceSha256: string;
  readonly storedSha256: string;
  readonly filename: string;
  readonly originalFilename: string;
  readonly metadataFilename: string;
  readonly mode: "live" | "demo";
}
