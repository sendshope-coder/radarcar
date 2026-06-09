import { Router, type IRouter } from "express";
import healthRouter from "./health";
import processosRouter from "./processos";

const router: IRouter = Router();

router.use(healthRouter);
router.use(processosRouter);

export default router;
