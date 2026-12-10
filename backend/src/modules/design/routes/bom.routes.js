import { Router } from 'express';
import {
  getBoms,
  getBomByProject,
  createOrUpdateBom,
  attachAssemblyToProject,
  attachDrawingToProject,
  removeAttachedDrawing,
  approveBom,
  rejectBom,
  requestFrozenBomChange,
  approveFrozenBomChange,
  rejectFrozenBomChange,
  acknowledgeBomRevision
} from '../controllers/bom.controller.js';
import { authenticate } from '../../../middleware/auth.middleware.js';
import { authorizeRouteAccess } from '../../../middleware/rbac.middleware.js';

const router = Router();

// Cross-module BOM revision acknowledgement (any authenticated operational module user can acknowledge)
router.post('/project/:projectId/revisions/:revisionCode/acknowledge', authenticate, acknowledgeBomRevision);

router.use(authenticate, authorizeRouteAccess('/design'));

router.get('/', getBoms);
router.get('/project/:projectId', getBomByProject);
router.post('/', createOrUpdateBom);
router.post('/attach-assembly', attachAssemblyToProject);
router.post('/attach-drawing', attachDrawingToProject);
router.post('/remove-drawing', removeAttachedDrawing);
router.patch('/project/:projectId/approve', approveBom);
router.patch('/project/:projectId/reject', rejectBom);
router.post('/project/:projectId/change-request', requestFrozenBomChange);
router.post('/project/:projectId/change-request/:requestId/approve', approveFrozenBomChange);
router.post('/project/:projectId/change-request/:requestId/reject', rejectFrozenBomChange);

export default router;
