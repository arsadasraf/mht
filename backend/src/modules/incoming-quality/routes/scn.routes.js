import { Router } from 'express';
import { getScnRecords, resolveScnCorrectiveAction } from '../controllers/scn.controller.js';
import { authenticate } from '../../../middleware/auth.middleware.js';
import { authorizeRouteAccess } from '../../../middleware/rbac.middleware.js';

const router = Router();

router.use(authenticate, authorizeRouteAccess('/incoming-quality/inspections'));

router.get('/', getScnRecords);
router.patch('/:id/corrective-action', resolveScnCorrectiveAction);

export default router;
