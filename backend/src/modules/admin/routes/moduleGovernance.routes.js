import { Router } from 'express';
import { getModuleGovernance, updateModuleGovernance } from '../controllers/moduleGovernance.controller.js';
import { authenticate } from '../../../middleware/auth.middleware.js';

const router = Router();

router.get('/:moduleKey', authenticate, getModuleGovernance);
router.put('/:moduleKey', authenticate, updateModuleGovernance);

export default router;
