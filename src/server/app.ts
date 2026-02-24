import express, { type Request, type Response, type NextFunction } from "express";
import cors from "cors";
import { pushRouter } from "./routes/push.js";
import { apiRouter } from "./routes/api.js";
import { dashboardRouter } from "./routes/dashboard.js";

/**
 * The web-push library sets Content-Encoding: aes128gcm which body-parser
 * interprets as a transfer encoding and rejects.  We strip that header
 * before body-parser sees it, then restore it so the route handler can read it.
 */
function stripContentEncoding(req: Request, _res: Response, next: NextFunction): void {
  const ce = req.headers["content-encoding"];
  if (ce && (ce === "aes128gcm" || ce === "aesgcm")) {
    // Stash the original value where the route handler can find it
    (req as any)._pushContentEncoding = ce;
    delete req.headers["content-encoding"];
  }
  next();
}

export function createApp(): express.Express {
  const app = express();

  app.use(cors());

  // Push endpoint: strip content-encoding before raw body parser
  app.use("/push", stripContentEncoding, express.raw({ type: "*/*", limit: "1mb" }), pushRouter);

  // API routes use JSON
  app.use("/api/v1", express.json(), apiRouter);

  // Dashboard
  app.use(dashboardRouter);

  return app;
}
