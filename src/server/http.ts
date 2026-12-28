import { ZodError } from "zod";
import { AppError } from "./errors";

const maxBytes = 32 * 1024;

export async function readJson(request: Request): Promise<unknown> {
  const tooLarge = new AppError("PAYLOAD_TOO_LARGE", "Body exceeds 32 KiB.");
  if (Number(request.headers.get("content-length")) > maxBytes) throw tooLarge;
  const reader = request.body?.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let size = 0;
  let text = "";
  try {
    while (reader) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        void reader.cancel().catch(() => {});
        throw tooLarge;
      }
      text += decoder.decode(value, { stream: true });
    }
    return JSON.parse(text + decoder.decode());
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError("VALIDATION_ERROR", "Expected a JSON body.");
  }
}

export function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export async function handle(action: () => Promise<Response>) {
  try {
    return await action();
  } catch (cause) {
    const error = cause instanceof AppError ? cause
      : cause instanceof ZodError
        ? new AppError("VALIDATION_ERROR", "Invalid request.", cause.issues.map(
            ({ path, message }) => ({ path, message })
          ))
        : new AppError("INTERNAL_ERROR", "Unable to complete the request.");
    const { code, message, details } = error;
    return json({ error: { code, message, details } }, error.status);
  }
}
