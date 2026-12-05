import { useState, useEffect, useRef, type FC } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Box,
  Typography,
  Button,
  IconButton,
  CircularProgress,
  Alert,
  TextField,
  InputAdornment,
} from '@mui/material';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import PhoneAndroidRoundedIcon from '@mui/icons-material/PhoneAndroidRounded';
import ContentCopyRoundedIcon from '@mui/icons-material/ContentCopyRounded';
import CheckRoundedIcon from '@mui/icons-material/CheckRounded';
import { WhatsAppApi, type WhatsAppStatusResponse } from '../services/api';

interface WhatsAppConnectDialogProps {
  open: boolean;
  onClose: () => void;
  onConnected?: () => void;
}

const formatPairingCode = (code?: string | null): string => {
  const clean = String(code || '').replace(/[^A-Z0-9]/gi, '').toUpperCase();
  if (clean.length === 8) return `${clean.slice(0, 4)} - ${clean.slice(4)}`;
  return clean;
};

export const WhatsAppConnectDialog: FC<WhatsAppConnectDialogProps> = ({
  open,
  onClose,
  onConnected,
}) => {
  const [phoneInput, setPhoneInput] = useState(
    () => (typeof window !== 'undefined' ? localStorage.getItem('bussy_bee_company_phone') || '' : '')
  );
  const [statusData, setStatusData] = useState<WhatsAppStatusResponse>({
    status: 'disconnected',
    qrDataUrl: null,
    pairingCode: null,
    pairingPhone: null,
    connectedPhone: null,
    connectedName: null,
    lastError: null,
  });
  const [requestingCode, setRequestingCode] = useState(false);
  const [copied, setCopied] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const triggeredConnectedRef = useRef(false);

  useEffect(() => {
    if (!open) {
      triggeredConnectedRef.current = false;
      return;
    }

    let active = true;
    triggeredConnectedRef.current = false;

    const handleConnectedOnce = () => {
      if (!triggeredConnectedRef.current) {
        triggeredConnectedRef.current = true;
        onConnected?.();
      }
    };

    const syncStatus = async () => {
      try {
        const res = await WhatsAppApi.getStatus();
        if (!active || !res) return;
        setStatusData(res);
        if (res.status === 'connected') {
          handleConnectedOnce();
        }
      } catch {
        // Ignore transient poll errors
      }
    };

    void syncStatus();
    const pollTimer = setInterval(() => {
      void syncStatus();
    }, 2000);

    return () => {
      active = false;
      clearInterval(pollTimer);
    };
  }, [open, onConnected]);

  const handleRequestPairingCode = async () => {
    const digits = phoneInput.replace(/\D/g, '');
    if (digits.length < 10) {
      setLocalError('Please enter your 10-digit WhatsApp mobile number.');
      return;
    }

    try {
      setLocalError(null);
      setRequestingCode(true);
      const res = await WhatsAppApi.pair(phoneInput);
      if (res) {
        setStatusData(res);
        if (res.status === 'connected' && !triggeredConnectedRef.current) {
          triggeredConnectedRef.current = true;
          onConnected?.();
        }
      }
    } catch (err: any) {
      setLocalError(err?.message || 'Failed to get WhatsApp pairing code.');
    } finally {
      setRequestingCode(false);
    }
  };

  const handleCopyCode = async () => {
    if (!statusData.pairingCode) return;
    try {
      await navigator.clipboard.writeText(statusData.pairingCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  const displayError = localError || statusData.lastError;
  const formattedCode = formatPairingCode(statusData.pairingCode);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="xs"
      fullWidth
      slotProps={{
        paper: {
          sx: {
            borderRadius: '14px',
            overflow: 'hidden',
            boxShadow: '0 20px 50px rgba(15, 23, 42, 0.25)',
          },
        },
      }}
    >
      <DialogTitle
        sx={{
          background: 'linear-gradient(135deg, #16A34A 0%, #15803D 100%)',
          color: '#FFFFFF',
          py: 1.5,
          px: 2.25,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <WhatsAppIcon sx={{ fontSize: 22 }} />
          <Box>
            <Typography sx={{ fontSize: '15px', fontWeight: 700, lineHeight: 1.2 }}>
              Link Shop WhatsApp Number (No QR)
            </Typography>
            <Typography sx={{ fontSize: '11px', color: 'rgba(255,255,255,0.88)' }}>
              One-time 8-digit code link to auto-send Bill Text + PDF
            </Typography>
          </Box>
        </Box>
        <IconButton onClick={onClose} size="small" sx={{ color: '#FFFFFF' }}>
          <CloseRoundedIcon fontSize="small" />
        </IconButton>
      </DialogTitle>

      <DialogContent sx={{ p: 2.5, backgroundColor: '#F8FAFC' }}>
        {displayError && (
          <Alert severity="error" sx={{ mb: 2, fontSize: '12px', borderRadius: '8px' }}>
            {displayError}
          </Alert>
        )}

        <Typography sx={{ fontSize: '12.5px', fontWeight: 700, color: '#334155', mb: 0.75 }}>
          Your Shop WhatsApp Mobile Number
        </Typography>
        <TextField
          fullWidth
          size="small"
          value={phoneInput}
          onChange={(e) => setPhoneInput(e.target.value)}
          placeholder="Enter 10-digit WhatsApp number"
          slotProps={{
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <PhoneAndroidRoundedIcon sx={{ fontSize: 18, color: '#64748B' }} />
                </InputAdornment>
              ),
              sx: {
                backgroundColor: '#FFFFFF',
                borderRadius: '8px',
                fontSize: '13.5px',
                fontWeight: 600,
              },
            },
          }}
        />

        <Button
          fullWidth
          variant="contained"
          disableElevation
          onClick={handleRequestPairingCode}
          disabled={requestingCode}
          startIcon={requestingCode ? <CircularProgress size={16} sx={{ color: '#FFFFFF' }} /> : <WhatsAppIcon />}
          sx={{
            mt: 1.5,
            backgroundColor: '#16A34A',
            color: '#FFFFFF',
            fontWeight: 700,
            fontSize: '13px',
            textTransform: 'none',
            py: 1,
            borderRadius: '8px',
            '&:hover': { backgroundColor: '#15803D' },
          }}
        >
          {requestingCode
            ? 'Generating 8-Digit Code...'
            : formattedCode
              ? 'Get New Pairing Code'
              : 'Get 8-Digit Pairing Code'}
        </Button>

        {formattedCode && (
          <Box
            sx={{
              mt: 2.25,
              p: 2,
              borderRadius: '10px',
              backgroundColor: '#FFFFFF',
              border: '2px solid #22C55E',
              textAlign: 'center',
              boxShadow: '0 4px 12px rgba(22, 163, 74, 0.1)',
            }}
          >
            <Typography sx={{ fontSize: '11.5px', fontWeight: 700, color: '#15803D', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Enter This Code In WhatsApp
            </Typography>
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 1, my: 1 }}>
              <Typography
                sx={{
                  fontSize: '26px',
                  fontWeight: 800,
                  letterSpacing: '0.12em',
                  color: '#0F172A',
                  fontFamily: 'monospace',
                }}
              >
                {formattedCode}
              </Typography>
              <IconButton size="small" onClick={handleCopyCode} title="Copy pairing code">
                {copied ? <CheckRoundedIcon sx={{ color: '#16A34A', fontSize: 18 }} /> : <ContentCopyRoundedIcon sx={{ fontSize: 18 }} />}
              </IconButton>
            </Box>
            <Typography sx={{ fontSize: '12px', color: '#475569', textAlign: 'left', lineHeight: 1.55 }}>
              1. Open <strong>WhatsApp</strong> on your phone
              <br />
              2. Tap <strong>Linked Devices &rarr; Link a Device</strong>
              <br />
              3. Tap <strong>&ldquo;Link with phone number instead&rdquo;</strong> at the bottom &amp; enter this code
            </Typography>
          </Box>
        )}

        <Typography sx={{ fontSize: '11.5px', color: '#64748B', mt: 1.75 }}>
          Once linked, clicking the WhatsApp icon on any bill will automatically send Bill Text + PDF directly to the customer with no popups.
        </Typography>
      </DialogContent>

      <DialogActions
        sx={{
          px: 2.25,
          py: 1.25,
          backgroundColor: '#FFFFFF',
          borderTop: '1px solid #E2E8F0',
          justifyContent: 'flex-end',
        }}
      >
        <Button
          onClick={onClose}
          size="small"
          variant="outlined"
          sx={{ textTransform: 'none', fontWeight: 600, borderColor: '#CBD5E1', color: '#475569' }}
        >
          Close
        </Button>
      </DialogActions>
    </Dialog>
  );
};
