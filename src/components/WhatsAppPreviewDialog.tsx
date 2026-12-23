import { useState, useRef, type FC } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Box,
  Typography,
  Button,
  IconButton,
  TextField,
  CircularProgress,
  Collapse,
} from '@mui/material';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import SendRoundedIcon from '@mui/icons-material/SendRounded';
import DownloadRoundedIcon from '@mui/icons-material/DownloadRounded';
import VisibilityRoundedIcon from '@mui/icons-material/VisibilityRounded';
import PrintOutlinedIcon from '@mui/icons-material/PrintOutlined';
import ExpandMoreRoundedIcon from '@mui/icons-material/ExpandMoreRounded';
import ExpandLessRoundedIcon from '@mui/icons-material/ExpandLessRounded';
import type { WhatsAppPayload } from '../utils/whatsappUtils';

interface WhatsAppPreviewDialogProps {
  open: boolean;
  mode: 'whatsapp' | 'preview';
  payload: WhatsAppPayload | null;
  customerName?: string;
  sending?: boolean;
  downloading?: boolean;
  onClose: () => void;
  onDownload: (payload: WhatsAppPayload) => void;
  onSend?: (updatedPayload: WhatsAppPayload) => void;
}

/**
 * Reusable Preview Modal for WhatsApp sharing (preview before explicit Send)
 * and standalone Document / Account Statement preview with Download & Print.
 */
export const WhatsAppPreviewDialog: FC<WhatsAppPreviewDialogProps> = ({
  open,
  mode,
  payload,
  customerName,
  sending = false,
  downloading = false,
  onClose,
  onDownload,
  onSend,
}) => {
  const [phoneInput, setPhoneInput] = useState(payload?.phone || '');
  const [messageInput, setMessageInput] = useState(payload?.text || '');
  const [showMessageEditor, setShowMessageEditor] = useState(true);
  const [iframeHeight, setIframeHeight] = useState(650);
  const [prevSyncKey, setPrevSyncKey] = useState<{ open: boolean; payload: WhatsAppPayload | null }>({
    open,
    payload,
  });
  const iframeRef = useRef<HTMLIFrameElement>(null);

  if (prevSyncKey.open !== open || prevSyncKey.payload !== payload) {
    setPrevSyncKey({ open, payload });
    if (open && payload) {
      setPhoneInput(payload.phone || '');
      setMessageInput(payload.text || '');
      setShowMessageEditor(true);
      setIframeHeight(650);
    }
  }

  const syncIframeHeight = () => {
    try {
      const doc = iframeRef.current?.contentDocument || iframeRef.current?.contentWindow?.document;
      if (!doc) return;
      const bodyH = doc.body?.scrollHeight || 0;
      const docH = doc.documentElement?.scrollHeight || 0;
      const measured = bodyH > 0 ? bodyH : docH;
      if (measured > 0) {
        setIframeHeight(measured + 24);
      }
    } catch {
      // Ignore cross-origin measurement issues
    }
  };

  const handleIframeLoad = () => {
    syncIframeHeight();
    setTimeout(syncIframeHeight, 150);
    setTimeout(syncIframeHeight, 450);
  };

  const handlePrintPreview = () => {
    try {
      const win = iframeRef.current?.contentWindow;
      if (win) {
        win.focus();
        win.print();
      }
    } catch (err) {
      console.error('Failed to print preview:', err);
    }
  };

  if (!payload) return null;

  const isWhatsAppMode = mode === 'whatsapp';

  return (
    <Dialog
      open={open}
      onClose={sending ? undefined : onClose}
      maxWidth="lg"
      fullWidth
      slotProps={{
        paper: {
          sx: {
            borderRadius: '12px',
            overflow: 'hidden',
            height: { xs: '94vh', sm: '92vh' },
            maxHeight: '94vh',
            display: 'flex',
            flexDirection: 'column',
            backgroundColor: '#F8FAFC',
          },
        },
      }}
    >
      {/* Dialog Header */}
      <DialogTitle
        sx={{
          flexShrink: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          backgroundColor: isWhatsAppMode ? '#075E54' : '#0B4DB7',
          color: '#FFFFFF',
          py: 1.2,
          px: 2.5,
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.2 }}>
          {isWhatsAppMode ? (
            <WhatsAppIcon sx={{ fontSize: 22, color: '#25D366' }} />
          ) : (
            <VisibilityRoundedIcon sx={{ fontSize: 22, color: '#FFFFFF' }} />
          )}
          <Box>
            <Typography sx={{ fontSize: '15px', fontWeight: 700, color: '#FFFFFF', lineHeight: 1.2 }}>
              {isWhatsAppMode ? 'WhatsApp PDF Preview' : 'Statement Preview'} — {payload.title}
            </Typography>
            <Typography sx={{ fontSize: '11.5px', color: 'rgba(255,255,255,0.8)' }}>
              {isWhatsAppMode
                ? `Review the PDF document${customerName ? ` for ${customerName}` : ''} before sending`
                : `File: ${payload.fileName}`}
            </Typography>
          </Box>
        </Box>

        <IconButton
          size="small"
          disabled={sending}
          onClick={onClose}
          sx={{ color: '#FFFFFF', '&:hover': { backgroundColor: 'rgba(255,255,255,0.12)' } }}
        >
          <CloseRoundedIcon sx={{ fontSize: 20 }} />
        </IconButton>
      </DialogTitle>

      {/* WhatsApp Recipient & Caption Controls */}
      {isWhatsAppMode && (
        <Box
          sx={{
            flexShrink: 0,
            px: 2.5,
            py: 1.2,
            backgroundColor: '#FFFFFF',
            borderBottom: '1px solid #E2E8F0',
            display: 'flex',
            flexDirection: 'column',
            gap: 1,
          }}
        >
          <Box
            sx={{
              display: 'flex',
              flexDirection: { xs: 'column', sm: 'row' },
              alignItems: { xs: 'stretch', sm: 'center' },
              gap: 1.5,
            }}
          >
            <TextField
              label="WhatsApp Number (Optional if using WhatsApp Web share)"
              size="small"
              value={phoneInput}
              onChange={(e) => setPhoneInput(e.target.value)}
              placeholder="e.g. 9876543210"
              disabled={sending}
              sx={{
                flex: 1,
                '& .MuiOutlinedInput-root': {
                  borderRadius: '6px',
                  fontSize: '13.5px',
                  fontWeight: 600,
                },
              }}
            />

            <Button
              size="small"
              variant="outlined"
              onClick={() => setShowMessageEditor((prev) => !prev)}
              endIcon={showMessageEditor ? <ExpandLessRoundedIcon /> : <ExpandMoreRoundedIcon />}
              sx={{
                textTransform: 'none',
                fontWeight: 600,
                fontSize: '12.5px',
                borderRadius: '6px',
                height: '38px',
                borderColor: '#CBD5E1',
                color: '#334155',
                whiteSpace: 'nowrap',
              }}
            >
              {showMessageEditor ? 'Hide Caption Text' : 'Edit Caption Text'}
            </Button>
          </Box>

              <Collapse in={showMessageEditor}>
            <TextField
              fullWidth
              multiline
              minRows={2}
              maxRows={3}
              size="small"
              label="WhatsApp Message Caption"
              value={messageInput}
              onChange={(e) => setMessageInput(e.target.value)}
              disabled={sending}
              sx={{
                '& .MuiOutlinedInput-root': {
                  borderRadius: '6px',
                  fontSize: '12.5px',
                  fontFamily: 'monospace',
                },
              }}
            />
          </Collapse>
        </Box>
      )}

      {/* Rendered PDF / Print HTML Preview */}
      <DialogContent
        sx={{
          p: { xs: 1.5, sm: 2.5 },
          flex: '1 1 auto',
          minHeight: 0,
          backgroundColor: '#E2E8F0',
          overflowY: 'auto',
          overflowX: 'hidden',
          display: 'block',
        }}
      >
        <Box
          sx={{
            width: '100%',
            maxWidth: '840px',
            mx: 'auto',
            backgroundColor: '#FFFFFF',
            borderRadius: '6px',
            boxShadow: '0 4px 16px rgba(15, 23, 42, 0.12)',
            overflow: 'hidden',
          }}
        >
          <iframe
            ref={iframeRef}
            key={`${payload.title}-${payload.fileName}`}
            srcDoc={payload.html}
            title={payload.title}
            onLoad={handleIframeLoad}
            scrolling="no"
            style={{
              width: '100%',
              height: `${iframeHeight}px`,
              border: 'none',
              display: 'block',
              pointerEvents: 'none',
            }}
          />
        </Box>
      </DialogContent>

      {/* Dialog Actions */}
      <DialogActions
        sx={{
          flexShrink: 0,
          px: 2.5,
          py: 1.3,
          backgroundColor: '#FFFFFF',
          borderTop: '1px solid #E2E8F0',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 1,
        }}
      >
        <Button
          variant="outlined"
          onClick={onClose}
          disabled={sending}
          sx={{
            textTransform: 'none',
            fontWeight: 600,
            fontSize: '13px',
            borderRadius: '6px',
            borderColor: '#CBD5E1',
            color: '#475569',
          }}
        >
          {isWhatsAppMode ? 'Cancel' : 'Close'}
        </Button>

        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.2, flexWrap: 'wrap' }}>
          <Button
            variant="outlined"
            startIcon={<PrintOutlinedIcon sx={{ fontSize: 17 }} />}
            onClick={handlePrintPreview}
            disabled={sending}
            sx={{
              textTransform: 'none',
              fontWeight: 600,
              fontSize: '13px',
              borderRadius: '6px',
              borderColor: '#CBD5E1',
              color: '#0F172A',
            }}
          >
            Print
          </Button>

          <Button
            variant={isWhatsAppMode ? 'outlined' : 'contained'}
            disableElevation
            startIcon={
              downloading ? (
                <CircularProgress size={15} sx={{ color: isWhatsAppMode ? '#0B4DB7' : '#FFFFFF' }} />
              ) : (
                <DownloadRoundedIcon sx={{ fontSize: 17 }} />
              )
            }
            disabled={downloading || sending}
            onClick={() => onDownload(payload)}
            sx={{
              textTransform: 'none',
              fontWeight: 700,
              fontSize: '13px',
              borderRadius: '6px',
              ...(isWhatsAppMode
                ? {
                    borderColor: '#0B4DB7',
                    color: '#0B4DB7',
                  }
                : {
                    backgroundColor: '#0B4DB7',
                    color: '#FFFFFF',
                    '&:hover': { backgroundColor: '#083B8D' },
                  }),
            }}
          >
            {downloading ? 'Generating PDF...' : 'Download PDF'}
          </Button>

          {isWhatsAppMode && onSend && (
            <Button
              variant="contained"
              disableElevation
              startIcon={
                sending ? (
                  <CircularProgress size={16} sx={{ color: '#FFFFFF' }} />
                ) : (
                  <SendRoundedIcon sx={{ fontSize: 17 }} />
                )
              }
              disabled={sending}
              onClick={() =>
                onSend({
                  ...payload,
                  phone: phoneInput.trim(),
                  text: messageInput,
                })
              }
              sx={{
                backgroundColor: '#25D366',
                color: '#FFFFFF',
                fontWeight: 700,
                fontSize: '13px',
                textTransform: 'none',
                px: 2.5,
                borderRadius: '6px',
                '&:hover': { backgroundColor: '#1EBE5D' },
              }}
            >
              {sending ? 'Sending...' : 'Send on WhatsApp'}
            </Button>
          )}
        </Box>
      </DialogActions>
    </Dialog>
  );
};
