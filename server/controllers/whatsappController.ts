import type { Request, Response } from 'express';
import { whatsappManager } from '../services/whatsappService';

export const getWhatsAppStatus = (_req: Request, res: Response): void => {
  res.status(200).json({
    success: true,
    data: whatsappManager.getStatus(),
  });
};

export const connectWhatsAppAccount = async (_req: Request, res: Response): Promise<void> => {
  const statusInfo = await whatsappManager.connect();
  res.status(200).json({
    success: true,
    data: statusInfo,
  });
};

export const pairWhatsAppWithPhone = async (req: Request, res: Response): Promise<void> => {
  const { phone } = req.body || {};
  if (!phone || !String(phone).trim()) {
    res.status(400).json({ success: false, error: 'Shop WhatsApp phone number is required' });
    return;
  }

  const statusInfo = await whatsappManager.connectWithPairingCode(String(phone));
  res.status(200).json({
    success: true,
    data: statusInfo,
  });
};

export const disconnectWhatsAppAccount = async (_req: Request, res: Response): Promise<void> => {
  const statusInfo = await whatsappManager.disconnect();
  res.status(200).json({
    success: true,
    data: statusInfo,
  });
};

export const sendWhatsAppMessage = async (req: Request, res: Response): Promise<void> => {
  try {
    const { phone, text, pdfBase64, fileName } = req.body;

    if (!phone || !String(phone).trim()) {
      res.status(400).json({ success: false, error: 'Customer phone number is required' });
      return;
    }

    const result = await whatsappManager.sendMessageWithPdf({
      phone: String(phone),
      text: text ? String(text) : '',
      pdfBase64: pdfBase64 ? String(pdfBase64) : undefined,
      fileName: fileName ? String(fileName) : undefined,
    });

    if (!result.sent) {
      res.status(200).json({
        success: true,
        data: result,
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: 'Message and PDF sent to customer WhatsApp successfully!',
      data: result,
    });
  } catch (err: any) {
    console.error('[WhatsApp Send Controller Error]:', err);
    res.status(500).json({
      success: false,
      error: err?.message || 'Failed to send WhatsApp message',
    });
  }
};
