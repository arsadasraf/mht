import { Router } from 'express';
import dispatchMasterRoutes from './dispatchMaster.routes.js';
import {
  getPackingLists,
  savePackingList,
  getDispatchCompanyInfo,
  updateDispatchCompanyInfo,
  downloadInspectionReportExcel,
  downloadPackingListExcel
} from '../controllers/dispatchMaster.controller.js';
import { authenticate } from '../../../middleware/auth.middleware.js';

const router = Router();

router.use('/masters', dispatchMasterRoutes);
router.get('/company-info', authenticate, getDispatchCompanyInfo);
router.put('/company-info', authenticate, updateDispatchCompanyInfo);
router.get('/inspection-report/:projectId/excel', authenticate, downloadInspectionReportExcel);
router.get('/packing-lists', authenticate, getPackingLists);
router.post('/packing-lists', authenticate, savePackingList);
router.get('/packing-lists/:id/excel', authenticate, downloadPackingListExcel);

export default router;
