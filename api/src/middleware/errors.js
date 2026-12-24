// 404 for unknown routes, and one safe error response for everything else.
import { HttpError } from "../lib/http.js";

export function notFound(_req, res) {
  res.status(404).json({ error: { code: "not_found", message: "This route does not exist." } });
}

// Express knows this is an error handler because it has 4 arguments.
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, _req, res, _next) {
  // Bad JSON body sent by the client.
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ error: { code: "bad_json", message: "The request body is not valid JSON." } });
  }
  if (err.type === "entity.too.large") {
    return res.status(413).json({ error: { code: "too_large", message: "The request body is too large." } });
  }

  // Errors we throw on purpose (HttpError) carry a status and a safe message,
  // e.g. 502 "Webhook answered 500". Other libraries' 4xx errors are shown too.
  if (err instanceof HttpError || (err.status && err.status < 500 && err.expose !== false)) {
    return res.status(err.status).json({ error: { code: err.code || "bad_request", message: err.message } });
  }

  // Anything else: log the details on the server, send a generic message.
  console.error(err);
  res.status(500).json({ error: { code: "server_error", message: "Something went wrong. Please try again." } });
}
