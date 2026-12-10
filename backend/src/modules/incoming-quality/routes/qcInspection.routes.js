import { Router } from 'express';
import {
  getInspections,
  createInspection,
  getPendingGrnsForQc,
  inspectGrn,
  getIqcReportPreview,
  downloadIqcReportExcel
} from '../controllers/qcInspection.controller.js';
import { authenticate } from '../../../middleware/auth.middleware.js';
import { authorizeRouteAccess } from '../../../middleware/rbac.middleware.js';

const router = Router();

router.use(authenticate, authorizeRouteAccess('/incoming-quality'));

router.get('/pending-grns', getPendingGrnsForQc);
router.post('/inspect-grn', inspectGrn);
router.get('/grn/:grnNumber/report', getIqcReportPreview);
router.get('/grn/:grnNumber/excel', downloadIqcReportExcel);
router.get('/', getInspections);
router.post('/', createInspection);

export default router;
