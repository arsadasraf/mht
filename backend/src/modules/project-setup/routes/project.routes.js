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
router.patch('/:id/bom-prices', updateProjectBomItemPrices);
router.put('/:id', updateProject);
router.delete('/:id', deleteProject);
router.patch('/:id/stage', updateProjectStage);

export default router;
