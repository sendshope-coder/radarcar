import express, { type Express } from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import cron from "node-cron";
import router from "./routes";
import { logger } from "./lib/logger";
import { syncAll } from "./lib/datajud";

const app: Express = express();

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use("/api", router);

// Schedule DataJud sync every 10 minutes
cron.schedule("*/10 * * * *", async () => {
  logger.info("Starting scheduled DataJud sync");
  try {
    await syncAll();
  } catch (err) {
    logger.error({ err }, "Scheduled sync failed");
  }
});

// Run an initial sync shortly after startup (non-blocking)
setTimeout(() => {
  logger.info("Running initial DataJud sync on startup");
  syncAll().catch((err) => {
    logger.error({ err }, "Initial sync failed");
  });
}, 5000);

export default app;
