import { Router } from 'express';
import {
  getWhatsAppStatus,
  connectWhatsAppAccount,
  pairWhatsAppWithPhone,
  disconnectWhatsAppAccount,
  sendWhatsAppMessage,
} from '../controllers/whatsappController';

const router = Router();

router.get('/status', getWhatsAppStatus);
router.post('/connect', connectWhatsAppAccount);
router.post('/pair', pairWhatsAppWithPhone);
router.post('/disconnect', disconnectWhatsAppAccount);
router.post('/send', sendWhatsAppMessage);

export default router;
