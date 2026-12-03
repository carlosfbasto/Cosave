import { Router } from "express";
import { adminRouter } from "./admin.js";
import { comparisonRouter } from "./comparison.js";
import { favoritesRouter } from "./favorites.js";
import { inquiriesRouter } from "./inquiries.js";
import { meRouter } from "./me.js";
import { notificationsRouter } from "./notifications.js";
import { postalCodesRouter } from "./postalCodes.js";
import { propertiesRouter } from "./properties.js";
import { savedSearchesRouter } from "./savedSearches.js";
import { sellerRequestsRouter } from "./sellerRequests.js";

/** Router de /api/v1. Los módulos se montan aquí por etapa (ver docs/API.md). */
export const apiRouter = Router();

apiRouter.use("/me", meRouter);
apiRouter.use("/admin", adminRouter);
apiRouter.use("/properties", propertiesRouter); // público
apiRouter.use("/postal-codes", postalCodesRouter); // público
apiRouter.use("/favorites", favoritesRouter);
apiRouter.use("/comparison", comparisonRouter);
apiRouter.use("/inquiries", inquiriesRouter);
apiRouter.use("/saved-searches", savedSearchesRouter);
apiRouter.use("/notifications", notificationsRouter);
apiRouter.use("/seller-requests", sellerRequestsRouter);
