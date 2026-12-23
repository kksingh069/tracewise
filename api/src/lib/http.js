// Helpers for request handling: a safe error type, input validation, cookie reading.

// Throw this from a route to send a clear error to the client:
//   throw new HttpError(404, "project_not_found", "That project does not exist.");
export class HttpError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

// Checks input against a zod schema. Bad input → 400 with a readable message.
export function validate(schema, input) {
  const result = schema.safeParse(input);
  if (!result.success) {
    const issue = result.error.issues[0];
    const field = issue.path.join(".") || "input";
    throw new HttpError(400, "invalid_input", `${field}: ${issue.message}`);
  }
  return result.data;
}

// Reads one cookie from the request's Cookie header.
export function readCookie(req, name) {
  const header = req.headers.cookie || "";
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) {
      try {
        return decodeURIComponent(rest.join("="));
      } catch {
        return null;
      }
    }
  }
  return null;
}

// Wraps an async route so a thrown error goes to the error handler.
// (Express 5 does this by itself; kept explicit so the intent is clear.)
export const route = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
