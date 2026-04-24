import { Router } from "express";
import { z } from "zod";
import { validate } from "../../middleware/validate";
import { createTransferSchema } from "./transfers.schema";
import { transfersService } from "./transfers.service";

const router = Router();

router.post("/", validate({ body: createTransferSchema }), async (req, res, next) => {
  try {
    const payload = req.body as z.infer<typeof createTransferSchema>;
    const transfer = await transfersService.createTransfer(payload);
    res.status(transfer.replayed ? 200 : 201).json(transfer.transfer);
  } catch (error) {
    next(error);
  }
});

export { router as transfersRouter };
