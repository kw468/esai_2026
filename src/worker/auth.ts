import type { Competition } from "../shared/types";
import { sameSecret } from "./hash";
import { type Env, HttpError, type Services } from "./types";

export async function authenticate(
  request: Request,
  env: Env,
  config: Competition,
  services: Services,
): Promise<string> {
  let codes: Record<string, string>;
  try {
    codes = JSON.parse(env.PARTICIPANT_CODES ?? "null");
    if (!codes || config.teams.some((id) => !/^\d{4}$/.test(codes[id] ?? "")))
      throw new Error();
  } catch {
    throw new HttpError(503, "Participant codes have not been configured.");
  }
  const id = request.headers.get("X-Participant-ID") ?? "";
  const entered = request.headers.get("X-Participant-Code") ?? "";
  if (!config.teams.includes(id))
    throw new HttpError(401, "The ID or four-digit code is incorrect.");
  if (!(await services.codeLimit(id)))
    throw new HttpError(
      429,
      "Too many code attempts for this ID. Wait a minute and try again.",
    );
  if (!/^\d{4}$/.test(entered) || !(await sameSecret(entered, codes[id] ?? "")))
    throw new HttpError(401, "The ID or four-digit code is incorrect.");
  return id;
}
