import { Router } from 'express';
import { getRfqs, createRfq, updateRfq, deleteRfq } from '../controllers/rfq.controller.js';
import { authenticate } from '../../../middleware/auth.middleware.js';

const router = Router();

router.use(authenticate);

router.get('/', getRfqs);
router.post('/', createRfq);
router.put('/:id', updateRfq);
router.delete('/:id', deleteRfq);

export default router;
