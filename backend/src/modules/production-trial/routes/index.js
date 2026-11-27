import { Router } from 'express';
import productionMasterRoutes from './productionMaster.routes.js';
import {
  exportSingleProjectExcel,
  exportMultipleProjectsExcel
} from '../../project-setup/controllers/projectExcel.controller.js';

const router = Router();

router.use('/masters', productionMasterRoutes);
router.get('/projects/export-excel', exportMultipleProjectsExcel);
router.get('/projects/:id/export-excel', exportSingleProjectExcel);

export default router;
