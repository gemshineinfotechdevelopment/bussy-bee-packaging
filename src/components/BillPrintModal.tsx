import React, { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogActions,
  Button,
  Box,
  Typography,
  IconButton,
  CircularProgress,
  Snackbar,
  Alert,
  useTheme,
  useMediaQuery,
} from '@mui/material';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import PrintOutlinedIcon from '@mui/icons-material/PrintOutlined';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import { BillPrintTemplate, type BillPrintData } from './BillPrintTemplate';
import { WhatsAppConnectDialog } from './WhatsAppConnectDialog';
import { WhatsAppPreviewDialog } from './WhatsAppPreviewDialog';
import { printBillDirectly } from '../utils/printUtils';
import {
  buildBillWhatsAppPayload,
  downloadPdfFromHtml,
  shareToWhatsApp,
  type WhatsAppPayload,
} from '../utils/whatsappUtils';

interface BillPrintModalProps {
  open: boolean;
  onClose: () => void;
  bill: BillPrintData | null;
  onSaveBillTraderInfo?: (billId: string, info: { traderAddress: string; traderGst: string; traderPhone: string }) => void;
}

export const BillPrintModal: React.FC<BillPrintModalProps> = ({ open, onClose, bill, onSaveBillTraderInfo }) => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
  const [sharing, setSharing] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [waPreviewOpen, setWaPreviewOpen] = useState(false);
  const [waPreviewPayload, setWaPreviewPayload] = useState<WhatsAppPayload | null>(null);
  const [pendingWaPayload, setPendingWaPayload] = useState<WhatsAppPayload | null>(null);
  const [waConnectOpen, setWaConnectOpen] = useState(false);
  const [waToast, setWaToast] = useState<{ open: boolean; message: string; severity: 'success' | 'error' | 'info' }>({
    open: false,
    message: '',
    severity: 'success',
  });
  const getInitialCustomTrader = (b: BillPrintData | null) => {
    const savedName = typeof window !== 'undefined' ? localStorage.getItem('bussy_bee_company_name') : null;
    const savedAddr = typeof window !== 'undefined' ? localStorage.getItem('bussy_bee_company_address') : null;
    const savedGst = typeof window !== 'undefined' ? localStorage.getItem('bussy_bee_company_gst') : null;
    const savedPhone = typeof window !== 'undefined' ? localStorage.getItem('bussy_bee_company_phone') : null;
    return {
      traderName: b?.traderName && b.traderName !== 'BUSSY BEE' ? b.traderName : (b?.companyName && b.companyName !== 'BUSSY BEE' ? b.companyName : (savedName || 'Sri Shanmuga Traders')),
      traderAddress: b?.traderAddress || b?.companyAddress || savedAddr || '352, Amman Kovil Patti Middle Street, Sivakasi - 626123',
      traderGst: b?.traderGst || b?.companyGst || savedGst || '33BUMPR9147N1ZQ',
      traderPhone: b?.traderPhone || b?.companyPhone || savedPhone || '',
    };
  };

  const [customTrader, setCustomTrader] = useState(() => getInitialCustomTrader(bill));

  const billTraderKey = bill
    ? `${bill.billNo ?? ''}|${bill.traderName ?? ''}|${bill.companyName ?? ''}|${bill.traderAddress ?? ''}|${bill.companyAddress ?? ''}|${bill.traderGst ?? ''}|${bill.companyGst ?? ''}|${bill.traderPhone ?? ''}|${bill.companyPhone ?? ''}`
    : '';
  const [prevBillTraderKey, setPrevBillTraderKey] = useState(billTraderKey);
  if (billTraderKey !== prevBillTraderKey) {
    setPrevBillTraderKey(billTraderKey);
    if (bill) {
      setCustomTrader(getInitialCustomTrader(bill));
    }
  }

  if (!bill) return null;

  const currentBillWithTrader: BillPrintData = {
    ...bill,
    companyName: customTrader.traderName,
    companyAddress: customTrader.traderAddress,
    companyGst: customTrader.traderGst,
    companyPhone: customTrader.traderPhone,
    traderName: customTrader.traderName,
    traderAddress: customTrader.traderAddress,
    traderGst: customTrader.traderGst,
    traderPhone: customTrader.traderPhone,
  };

  const handleTriggerPrint = () => {
    const billId = bill?._id || bill?.id;
    if (billId && onSaveBillTraderInfo) {
      onSaveBillTraderInfo(billId, {
        traderAddress: customTrader.traderAddress,
        traderGst: customTrader.traderGst,
        traderPhone: customTrader.traderPhone,
      });
    }

    printBillDirectly(currentBillWithTrader);
  };

  const handleShareWhatsApp = () => {
    const billId = bill?._id || bill?.id;
    if (billId && onSaveBillTraderInfo) {
      onSaveBillTraderInfo(billId, {
        traderAddress: customTrader.traderAddress,
        traderGst: customTrader.traderGst,
        traderPhone: customTrader.traderPhone,
      });
    }

    const targetPhone =
      currentBillWithTrader.customerMobile ||
      currentBillWithTrader.customerPhone ||
      bill?.customerMobile ||
      bill?.customerPhone ||
      '';
    const payload = buildBillWhatsAppPayload(currentBillWithTrader, targetPhone);
    setWaPreviewPayload(payload);
    setWaPreviewOpen(true);
  };

  const handleDownloadFromPreview = async (payload: WhatsAppPayload) => {
    try {
      setDownloadingPdf(true);
      const ok = await downloadPdfFromHtml(payload.html, payload.fileName);
      setWaToast({
        open: true,
        message: ok ? `Downloaded ${payload.fileName}` : 'Failed to generate PDF.',
        severity: ok ? 'success' : 'error',
      });
    } catch {
      setWaToast({ open: true, message: 'Failed to generate PDF.', severity: 'error' });
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleSendWhatsAppFromPreview = async (payloadToSend: WhatsAppPayload) => {
    try {
      setSharing(true);
      const waResult = await shareToWhatsApp(payloadToSend);
      if (waResult?.notConnected) {
        setPendingWaPayload(payloadToSend);
        setWaPreviewOpen(false);
        setWaConnectOpen(true);
      } else if (waResult?.error) {
        setWaToast({ open: true, message: waResult.error, severity: 'error' });
      } else {
        setWaPreviewOpen(false);
        if (waResult?.sentDirect) {
          setWaToast({
            open: true,
            message: `Bill text & PDF sent directly to ${currentBillWithTrader.customerName}${payloadToSend.phone ? ` (${payloadToSend.phone})` : ''} on WhatsApp!`,
            severity: 'success',
          });
        }
      }
    } catch (err) {
      console.error('Failed to share bill on WhatsApp:', err);
      setWaToast({ open: true, message: 'Failed to send PDF on WhatsApp.', severity: 'error' });
    } finally {
      setSharing(false);
    }
  };

  return (
    <>
      {/* Hidden print styling that guarantees ONLY the bill template is printed */}
      <style>
        {`
          @media print {
            body * {
              visibility: hidden !important;
            }
            .bussybee-printable-section,
            .bussybee-printable-section * {
              visibility: visible !important;
            }
            .bussybee-printable-section {
              position: absolute !important;
              left: 0 !important;
              top: 0 !important;
              width: 100% !important;
              margin: 0 !important;
              padding: 1cm !important;
              box-sizing: border-box !important;
              background-color: #FFFFFF !important;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
            .bussybee-no-print {
              display: none !important;
            }
            .bussybee-printable-section input {
              border: none !important;
              background-color: transparent !important;
              box-shadow: none !important;
              outline: none !important;
            }
            .bussybee-printable-section input::placeholder {
              color: transparent !important;
              opacity: 0 !important;
            }
            @page {
              size: A4 portrait;
              margin: 0;
            }
          }
        `}
      </style>

      {/* Screen Dialog for Previewing */}
      <Dialog
        open={open}
        onClose={onClose}
        fullScreen={isMobile}
        maxWidth="md"
        fullWidth
        sx={{
          '& .MuiDialog-paper': {
            borderRadius: { xs: 0, sm: '12px' },
            overflow: 'hidden',
            backgroundColor: '#F8FAFC',
            m: { xs: 0, sm: 2 },
          },
        }}
      >
        {/* Modal Top Bar */}
        <Box
          className="bussybee-no-print"
          sx={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 1.5,
            px: { xs: 2, sm: 3 },
            py: { xs: 1.2, sm: 1.5 },
            backgroundColor: '#0B4DB7',
            color: '#FFFFFF',
            flexShrink: 0,
          }}
        >
          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Typography
              sx={{
                fontSize: { xs: '15px', sm: '16px' },
                fontWeight: 800,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              Particular Summary - #{bill.billNo || 'New'}
            </Typography>
            <Typography
              sx={{
                fontSize: '12px',
                color: '#DBEAFE',
                fontWeight: 500,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {bill.customerName} | {customTrader.traderName || 'Sri Shanmuga Traders'}
            </Typography>
          </Box>

          {/* Desktop quick action buttons (Only on wide screens to prevent overflow on mobile/tablet) */}
          <Box sx={{ display: { xs: 'none', lg: 'flex' }, alignItems: 'center', gap: 1 }}>
            <Button
              variant="contained"
              disableElevation
              disabled={sharing}
              onClick={handleShareWhatsApp}
              startIcon={
                sharing ? (
                  <CircularProgress size={16} sx={{ color: '#FFFFFF' }} />
                ) : (
                  <WhatsAppIcon sx={{ fontSize: '18px !important', color: '#FFFFFF' }} />
                )
              }
              sx={{
                backgroundColor: '#25D366',
                color: '#FFFFFF',
                fontSize: '13px',
                fontWeight: 700,
                textTransform: 'none',
                px: 2,
                py: 0.6,
                borderRadius: '6px',
                whiteSpace: 'nowrap',
                '&:hover': {
                  backgroundColor: '#1EBE5D',
                },
              }}
            >
              {sharing ? 'Sharing...' : 'Share on WhatsApp'}
            </Button>
            <Button
              variant="contained"
              disableElevation
              onClick={handleTriggerPrint}
              startIcon={<PrintOutlinedIcon sx={{ fontSize: '18px !important', color: '#0F172A' }} />}
              sx={{
                backgroundColor: '#FFFFFF',
                color: '#0F172A',
                fontSize: '13px',
                fontWeight: 700,
                textTransform: 'none',
                px: 2,
                py: 0.6,
                borderRadius: '6px',
                whiteSpace: 'nowrap',
                '&:hover': {
                  backgroundColor: '#F1F5F9',
                },
              }}
            >
              Print Summary
            </Button>
          </Box>

          {/* Close button always accessible */}
          <IconButton
            onClick={onClose}
            sx={{
              color: '#FFFFFF',
              p: 0.8,
              ml: { xs: 1, sm: 0.5 },
              '&:hover': { backgroundColor: 'rgba(255, 255, 255, 0.15)' },
            }}
            aria-label="close"
          >
            <CloseRoundedIcon sx={{ fontSize: 22 }} />
          </IconButton>
        </Box>

        {/* Mobile Swipe Hint */}
        <Box
          className="bussybee-no-print"
          sx={{
            display: { xs: 'flex', sm: 'none' },
            alignItems: 'center',
            justifyContent: 'center',
            gap: 0.8,
            py: 0.7,
            px: 1.5,
            backgroundColor: '#EFF6FF',
            borderBottom: '1px solid #DBEAFE',
            color: '#1E40AF',
            fontSize: '11.5px',
            fontWeight: 600,
            flexShrink: 0,
          }}
        >
          <span>👈 Swipe horizontally to view full bill details 👉</span>
        </Box>

        {/* Modal Body with Bill Document (Proper horizontal + vertical scroll without flex center data clipping) */}
        <DialogContent
          sx={{
            p: { xs: 1, sm: 3 },
            backgroundColor: '#F1F5F9',
            overflowX: 'auto',
            overflowY: 'auto',
            WebkitOverflowScrolling: 'touch',
            display: 'block',
          }}
        >
          <Box
            className="bussybee-printable-section"
            sx={{
              backgroundColor: '#FFFFFF',
              boxShadow: '0 4px 20px rgba(0, 0, 0, 0.08)',
              borderRadius: '4px',
              width: '100%',
              minWidth: '760px',
              maxWidth: '820px',
              mx: 'auto',
            }}
          >
            <BillPrintTemplate
              bill={currentBillWithTrader}
              onUpdateTraderInfo={(info) =>
                setCustomTrader({
                  traderName: info.traderName,
                  traderAddress: info.traderAddress,
                  traderGst: info.traderGst,
                  traderPhone: info.traderPhone || '',
                })
              }
            />
          </Box>
        </DialogContent>

        {/* Modal Bottom Actions (Pinned & 50/50 balanced on mobile, zero clip) */}
        <DialogActions
          className="bussybee-no-print"
          sx={{
            px: { xs: 1.5, sm: 3 },
            py: { xs: 1.2, sm: 1.5 },
            backgroundColor: '#FFFFFF',
            borderTop: '1px solid #E2E8F0',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 1.2,
            flexShrink: 0,
          }}
        >
          <Button
            onClick={onClose}
            sx={{
              display: { xs: 'none', md: 'inline-flex' },
              color: '#64748B',
              fontSize: '13px',
              fontWeight: 600,
              textTransform: 'none',
              '&:hover': { backgroundColor: '#F1F5F9' },
            }}
          >
            Close
          </Button>

          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 1.2,
              width: { xs: '100%', md: 'auto' },
            }}
          >
            <Button
              variant="contained"
              disableElevation
              disabled={sharing}
              onClick={handleShareWhatsApp}
              startIcon={
                sharing ? (
                  <CircularProgress size={16} sx={{ color: '#FFFFFF' }} />
                ) : (
                  <WhatsAppIcon sx={{ fontSize: '18px !important', color: '#FFFFFF' }} />
                )
              }
              sx={{
                flex: { xs: 1, sm: 'none' },
                minWidth: 0,
                backgroundColor: '#25D366',
                color: '#FFFFFF',
                fontSize: { xs: '12.5px', sm: '13px' },
                fontWeight: 700,
                textTransform: 'none',
                px: { xs: 1.5, sm: 2.5 },
                height: '40px',
                borderRadius: '6px',
                whiteSpace: 'nowrap',
                boxShadow: '0 1px 3px rgba(37, 211, 102, 0.25)',
                '&:hover': {
                  backgroundColor: '#1EBE5D',
                },
              }}
            >
              {sharing ? 'Sharing...' : 'Share on WhatsApp'}
            </Button>
            <Button
              variant="contained"
              disableElevation
              onClick={handleTriggerPrint}
              startIcon={<PrintOutlinedIcon sx={{ fontSize: '18px !important', color: '#FFFFFF' }} />}
              sx={{
                flex: { xs: 1, sm: 'none' },
                minWidth: 0,
                backgroundColor: '#0B4DB7',
                color: '#FFFFFF',
                fontSize: { xs: '12.5px', sm: '13px' },
                fontWeight: 700,
                textTransform: 'none',
                px: { xs: 1.5, sm: 2.5 },
                height: '40px',
                borderRadius: '6px',
                whiteSpace: 'nowrap',
                boxShadow: '0 1px 3px rgba(11, 77, 183, 0.25)',
                '&:hover': {
                  backgroundColor: '#083B8D',
                },
              }}
            >
              Print Summary
            </Button>
          </Box>
        </DialogActions>
      </Dialog>

      <WhatsAppPreviewDialog
        open={waPreviewOpen}
        mode="whatsapp"
        payload={waPreviewPayload}
        customerName={currentBillWithTrader.customerName}
        sending={sharing}
        downloading={downloadingPdf}
        onClose={() => setWaPreviewOpen(false)}
        onDownload={handleDownloadFromPreview}
        onSend={handleSendWhatsAppFromPreview}
      />

      <WhatsAppConnectDialog
        open={waConnectOpen}
        onClose={() => {
          setWaConnectOpen(false);
          setPendingWaPayload(null);
        }}
        onConnected={() => {
          const payloadToSend = pendingWaPayload;
          setWaConnectOpen(false);
          setPendingWaPayload(null);
          if (payloadToSend) {
            setWaToast({ open: true, message: 'WhatsApp linked! Sending bill PDF...', severity: 'info' });
            void handleSendWhatsAppFromPreview(payloadToSend);
          }
        }}
      />

      <Snackbar
        open={waToast.open}
        autoHideDuration={4000}
        onClose={() => setWaToast((prev) => ({ ...prev, open: false }))}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert
          onClose={() => setWaToast((prev) => ({ ...prev, open: false }))}
          severity={waToast.severity}
          variant="filled"
          sx={{ width: '100%', borderRadius: '8px', fontWeight: 600, fontSize: '13px' }}
        >
          {waToast.message}
        </Alert>
      </Snackbar>
    </>
  );
};
