import { healthRouter } from "./health.js";
import { searchRouter } from "./search.js";
import { adminRouter } from "./admin.js";
import { authMiddleware } from "../middleware/auth.js";

export async function registerRoutes(app, db, { knowledgeDir }) {
  app.use("/api/health", healthRouter());

  app.use("/api", authMiddleware(db));

  app.use("/api/search", searchRouter(db));
  app.use("/api/admin", adminRouter(db, { knowledgeDir }));
}

