import { Router } from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const dashboardRouter = Router();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dashboardPath = path.resolve(__dirname, "../../dashboard/index.html");

// In production (dist/), the dashboard is at ../../dashboard/ relative to dist/server/routes/
// In dev, it's at ../../../src/dashboard/ — we try both.
const devDashboardPath = path.resolve(
  __dirname,
  "../../../src/dashboard/index.html",
);

dashboardRouter.get("/", (_req, res) => {
  res.sendFile(dashboardPath, (err) => {
    if (err) {
      // Fallback to dev path
      res.sendFile(devDashboardPath, (err2) => {
        if (err2) {
          res.status(500).send("Dashboard not found");
        }
      });
    }
  });
});
