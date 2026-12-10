import { Router } from 'express';
import { getScnRecords, resolveScnCorrectiveAction, getScnPreview, downloadScnExcel } from '../controllers/scn.controller.js';
import { authenticate } from '../../../middleware/auth.middleware.js';
import { authorizeRouteAccess } from '../../../middleware/rbac.middleware.js';

const router = Router();

router.use(authenticate, authorizeRouteAccess('/incoming-quality'));

router.get('/', getScnRecords);
router.get('/:id/preview', getScnPreview);
router.get('/:id/excel', downloadScnExcel);
router.patch('/:id/corrective-action', resolveScnCorrectiveAction);

export default router;
