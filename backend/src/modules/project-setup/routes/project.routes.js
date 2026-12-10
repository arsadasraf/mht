import { Router } from 'express';
import {
  getProjects,
  getProjectCostingDashboard,
  updateProjectBomItemPrices,
  getAvailableCustomerPos,
  getDepartmentUsers,
  getProjectById,
  createProject,
  approveProject,
  approveProjectRevision,
  rejectProjectRevision,
  acknowledgeProjectRevision,
  addProjectAfterSalesReport,
  deleteProjectAfterSalesReport,
  updateProject,
  deleteProject,
  updateProjectStage
} from '../controllers/project.controller.js';
import {
  exportSingleProjectExcel,
  exportMultipleProjectsExcel
} from '../controllers/projectExcel.controller.js';
import { authenticate } from '../../../middleware/auth.middleware.js';

const router = Router();

router.use(authenticate);

router.get('/', getProjects);
router.get('/export-excel', exportMultipleProjectsExcel);
router.get('/costing', getProjectCostingDashboard);
router.get('/available-customer-pos', getAvailableCustomerPos);
router.get('/department-users', getDepartmentUsers);
router.get('/:id/export-excel', exportSingleProjectExcel);
router.get('/:id', getProjectById);
router.post('/', createProject);
router.patch('/:id/approve', approveProject);
router.patch('/:id/approve-revision', approveProjectRevision);
router.patch('/:id/reject-revision', rejectProjectRevision);
router.patch('/:id/acknowledge-revision', acknowledgeProjectRevision);
router.post('/:id/after-sales-reports', addProjectAfterSalesReport);
router.delete('/:id/after-sales-reports/:reportId', deleteProjectAfterSalesReport);
router.patch('/:id/bom-prices', updateProjectBomItemPrices);
router.put('/:id', updateProject);
router.delete('/:id', deleteProject);
router.patch('/:id/stage', updateProjectStage);

export default router;
