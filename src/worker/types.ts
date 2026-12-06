import type { Competition, Receipt } from "../shared/types";
export interface Env {
  readonly ALLOWED_ORIGINS?: string;
  readonly PARTICIPANT_CODES?: string;
  readonly DROPBOX_APP_KEY?: string;
  readonly DROPBOX_APP_SECRET?: string;
  readonly DROPBOX_REFRESH_TOKEN?: string;
  readonly DROPBOX_DESTINATION?: string;
  readonly UPLOAD_RATE_LIMITER?: {
    limit(input: { key: string }): Promise<{ success: boolean }>;
  };
  readonly CODE_RATE_LIMITER?: {
    limit(input: { key: string }): Promise<{ success: boolean }>;
  };
}
export interface StoredFile {
  readonly savedAt: string;
  readonly bytes: number;
}
export interface Services {
  readonly now: () => Date;
  readonly id: () => string;
  readonly limit: (key: string) => Promise<boolean>;
  readonly codeLimit: (key: string) => Promise<boolean>;
  readonly save: (filename: string, csv: string) => Promise<StoredFile>;
}
export interface SubmissionResult {
  readonly receipt: Receipt;
}
export interface Dependencies {
  readonly config: Competition;
  readonly services: Services;
}
export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly details: readonly string[] = [],
  ) {
    super(message);
  }
}
