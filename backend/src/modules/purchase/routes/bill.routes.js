import { Router } from 'express';
import {
  getPendingGrnsForBilling,
  getBills,
  createBill,
  approveOrRejectBill,
  getAllBillPayments,
  recordBillPayment,
  deleteBillPayment
} from '../controllers/bill.controller.js';
import { authenticate } from '../../../middleware/auth.middleware.js';

const router = Router();

router.use(authenticate);

router.get('/grn-queue', getPendingGrnsForBilling);
router.get('/payments', getAllBillPayments);
router.get('/', getBills);
router.post('/', createBill);
router.patch('/:id/approve', approveOrRejectBill);
router.post('/:id/payments', recordBillPayment);
router.delete('/:id/payments/:paymentId', deleteBillPayment);

export default router;
