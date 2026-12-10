import { Router } from 'express';
import {
  getLeads,
  getCrmOverview,
  createLead,
  updateLead,
  updateLeadStage,
  addLeadFollowUpNote,
  bulkImportLeads,
  deleteLead,
  exportLeadsExcel
} from '../controllers/lead.controller.js';
import { authenticate } from '../../../middleware/auth.middleware.js';
import { authorizeRouteAccess } from '../../../middleware/rbac.middleware.js';

const router = Router();

router.use(authenticate, authorizeRouteAccess('/crm/leads'));

router.get('/overview', getCrmOverview);
router.get('/', getLeads);
router.post('/', createLead);
router.post('/bulk-import', bulkImportLeads);
router.post('/export-excel', exportLeadsExcel);
router.patch('/:id/stage', updateLeadStage);
router.post('/:id/notes', addLeadFollowUpNote);
router.put('/:id', updateLead);
router.delete('/:id', deleteLead);

export default router;
