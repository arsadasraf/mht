import { Router } from 'express';
import {
  getDesignMasters,
  getDesignTeamUsers,
  createDesignTeamMember,
  updateDesignTeamMember,
  deleteDesignTeamMember,
  updateDesignTeamMembership,
  getDesignCategories,
  createDesignCategory,
  updateDesignCategory,
  deleteDesignCategory,
  getDesignComponentCategories,
  createDesignComponentCategory,
  updateDesignComponentCategory,
  deleteDesignComponentCategory,
  createOrUpdateDesignItem,
  addDesignItemFileVersion,
  deleteDesignItem,
  updateDesignMasterConfig
} from '../controllers/designMaster.controller.js';
import { authenticate } from '../../../middleware/auth.middleware.js';
import { authorizeRouteAccess } from '../../../middleware/rbac.middleware.js';

const router = Router();

router.use(authenticate, authorizeRouteAccess('/design'));

router.get('/team-users', getDesignTeamUsers);
router.get('/team', getDesignTeamUsers);
router.post('/team', createDesignTeamMember);
router.put('/team/:id', updateDesignTeamMember);
router.delete('/team/:id', deleteDesignTeamMember);
router.patch('/team-membership', updateDesignTeamMembership);
router.get('/categories', getDesignCategories);
router.post('/categories', createDesignCategory);
router.put('/categories/:id', updateDesignCategory);
router.delete('/categories/:id', deleteDesignCategory);
router.get('/component-categories', getDesignComponentCategories);
router.post('/component-categories', createDesignComponentCategory);
router.put('/component-categories/:id', updateDesignComponentCategory);
router.delete('/component-categories/:id', deleteDesignComponentCategory);
router.get('/', getDesignMasters);
router.post('/item', createOrUpdateDesignItem);
router.post('/item/:id/version', addDesignItemFileVersion);
router.delete('/item/:id', deleteDesignItem);
router.put('/config', updateDesignMasterConfig);

export default router;

