import { Router } from 'express';
import {
  getQuotations,
  createQuotation,
  updateQuotation,
  awardL1Quotation,
  deleteQuotation
} from '../controllers/quotation.controller.js';
import { authenticate } from '../../../middleware/auth.middleware.js';

const router = Router();

router.use(authenticate);

router.get('/', getQuotations);
router.post('/', createQuotation);
router.put('/:id', updateQuotation);
router.patch('/:id/award-l1', awardL1Quotation);
router.delete('/:id', deleteQuotation);

export default router;
