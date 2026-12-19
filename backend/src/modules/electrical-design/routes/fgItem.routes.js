import { Router } from 'express';
import {
  getFgItems,
  getFgCatalog,
  getFgWhereUsed,
  getFgRevisions,
  createFgItem,
  updateFgItem,
  createFgRevision,
  deleteFgItem,
  bulkImportFgItems,
  resolveOrCreateBomItems
} from '../controllers/fgItem.controller.js';
import { authenticate } from '../../../middleware/auth.middleware.js';
import { authorizeRouteAccess } from '../../../middleware/rbac.middleware.js';

const router = Router();

router.use(authenticate, authorizeRouteAccess('/design'));

router.get('/', getFgItems);
router.get('/catalog', getFgCatalog);
router.get('/:id/where-used', getFgWhereUsed);
router.get('/:id/revisions', getFgRevisions);
router.post('/', createFgItem);
router.post('/bulk-import', bulkImportFgItems);
router.post('/resolve-or-create-bom-items', resolveOrCreateBomItems);
router.put('/:id', updateFgItem);
router.post('/:id/revision', createFgRevision);
router.delete('/:id', deleteFgItem);

export default router;

