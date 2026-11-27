import { Router } from 'express';
import authRoutes from './auth.routes.js';
import userRoutes from './user.routes.js';
import roleRoutes from './role.routes.js';
import auditLogRoutes from './auditLog.routes.js';
import moduleGovernanceRoutes from './moduleGovernance.routes.js';

const router = Router();

router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/roles', roleRoutes);
router.use('/audit-logs', auditLogRoutes);
router.use('/governance', moduleGovernanceRoutes);

export default router;
