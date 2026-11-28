import { Router } from 'express';
import {
  getWarranties,
  createWarranty,
  updateWarranty,
  deleteWarranty,
  getServiceTickets,
  createServiceTicket,
  updateTicketStatus,
  deleteServiceTicket
} from '../controllers/serviceTicket.controller.js';
import { authenticate } from '../../../middleware/auth.middleware.js';
import { authorizeRouteAccess } from '../../../middleware/rbac.middleware.js';

const router = Router();

router.use(authenticate, authorizeRouteAccess('/after-sales/warranty'));

// Machine Warranties (Post-Commissioning per Work Order)
router.get('/warranties', getWarranties);
router.post('/warranties', createWarranty);
router.put('/warranties/:id', updateWarranty);
router.delete('/warranties/:id', deleteWarranty);

// Customer Complaints & CAPA Register
router.get('/', getServiceTickets);
router.post('/', createServiceTicket);
router.patch('/:id', updateTicketStatus);
router.delete('/:id', deleteServiceTicket);

export default router;
