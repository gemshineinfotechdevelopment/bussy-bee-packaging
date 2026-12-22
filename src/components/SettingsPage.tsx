import { useState, useEffect, type FC, type FormEvent } from 'react';
import {
  Box,
  Typography,
  Paper,
  TextField,
  Button,
  Switch,
  FormControlLabel,
  CircularProgress,
  Alert,
  Snackbar,
  Divider,
  InputAdornment,
  IconButton,
  Chip,
} from '@mui/material';
import VisibilityRoundedIcon from '@mui/icons-material/VisibilityRounded';
import VisibilityOffRoundedIcon from '@mui/icons-material/VisibilityOffRounded';
import AdminPanelSettingsRoundedIcon from '@mui/icons-material/AdminPanelSettingsRounded';
import WorkspacePremiumRoundedIcon from '@mui/icons-material/WorkspacePremiumRounded';
import TuneRoundedIcon from '@mui/icons-material/TuneRounded';
import BusinessRoundedIcon from '@mui/icons-material/BusinessRounded';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import PhoneAndroidRoundedIcon from '@mui/icons-material/PhoneAndroidRounded';
import ContentCopyRoundedIcon from '@mui/icons-material/ContentCopyRounded';
import { AuthApi, SettingsApi, WhatsAppApi } from '../services/api';

interface SettingsPageProps {
  currentUser?: { username: string; role: string } | null;
}

export const SettingsPage: FC<SettingsPageProps> = ({ currentUser }) => {
  const [loading, setLoading] = useState(true);

  // Admin credentials state
  const [adminUsername, setAdminUsername] = useState('admin');
  const [adminPassword, setAdminPassword] = useState('');
  const [showAdminPassword, setShowAdminPassword] = useState(false);
  const [adminSaving, setAdminSaving] = useState(false);

  // Super Admin credentials state
  const [superUsername, setSuperUsername] = useState('superadmin');
  const [superPassword, setSuperPassword] = useState('');
  const [showSuperPassword, setShowSuperPassword] = useState(false);
  const [superSaving, setSuperSaving] = useState(false);

  // Company Details (Billing & Print Header) state
  const [companyName, setCompanyName] = useState<string>(
    () => localStorage.getItem('bussy_bee_company_name') || 'Sri Shanmuga Traders'
  );
  const [companyGst, setCompanyGst] = useState<string>(
    () => localStorage.getItem('bussy_bee_company_gst') || '33BUMPR9147N1ZQ'
  );
  const [companyAddress, setCompanyAddress] = useState<string>(
    () => localStorage.getItem('bussy_bee_company_address') || '352, Amman Kovil Patti Middle Street, Sivakasi - 626123'
  );
  const [companyState, setCompanyState] = useState<string>(
    () => localStorage.getItem('bussy_bee_company_state') || 'Tamil Nadu'
  );
  const [companyPhone, setCompanyPhone] = useState<string>(
    () => localStorage.getItem('bussy_bee_company_phone') || ''
  );
  const [companySaving, setCompanySaving] = useState(false);

  // Permissions / Settings state
  const [isRateEnabledForAdmin, setIsRateEnabledForAdmin] = useState(true);
  const [isAmountEnabledForAdmin, setIsAmountEnabledForAdmin] = useState(true);
  const [settingsSaving, setSettingsSaving] = useState(false);

  // WhatsApp Direct Connection state (Phone Pairing Code - No QR)
  const [waStatus, setWaStatus] = useState<'disconnected' | 'connecting' | 'qr' | 'pairing' | 'connected'>('disconnected');
  const [waPairingCode, setWaPairingCode] = useState<string | null>(null);
  const [waPairInputPhone, setWaPairInputPhone] = useState<string>(
    () => localStorage.getItem('bussy_bee_company_phone') || ''
  );
  const [waPhone, setWaPhone] = useState<string | null>(null);
  const [waName, setWaName] = useState<string | null>(null);
  const [waError, setWaError] = useState<string | null>(null);
  const [waActionLoading, setWaActionLoading] = useState(false);

  // Toast notification state
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({
    open: false,
    message: '',
    severity: 'success',
  });

  const showToast = (message: string, severity: 'success' | 'error' = 'success') => {
    setToast({ open: true, message, severity });
  };

  // Fetch initial data on mount
  useEffect(() => {
    const fetchData = async () => {
      try {
        setLoading(true);
        // Load users
        const users = await AuthApi.getUsers();
        if (users && Array.isArray(users)) {
          const adminUser = users.find((u: any) => u.role === 'admin');
          if (adminUser) setAdminUsername(adminUser.username);

          const superUser = users.find((u: any) => u.role === 'superadmin');
          if (superUser) setSuperUsername(superUser.username);
        }

        // Load settings
        const settings = await SettingsApi.getSettings();
        if (settings) {
          if (typeof settings.isRateEnabledForAdmin === 'boolean') {
            setIsRateEnabledForAdmin(settings.isRateEnabledForAdmin);
            localStorage.setItem('bussy_bee_rate_enabled_admin', String(settings.isRateEnabledForAdmin));
          }
          if (typeof settings.isAmountEnabledForAdmin === 'boolean') {
            setIsAmountEnabledForAdmin(settings.isAmountEnabledForAdmin);
            localStorage.setItem('bussy_bee_amount_enabled_admin', String(settings.isAmountEnabledForAdmin));
          }
          if (settings.companyName) {
            setCompanyName(settings.companyName);
            localStorage.setItem('bussy_bee_company_name', settings.companyName);
          }
          if (settings.companyGst) {
            setCompanyGst(settings.companyGst);
            localStorage.setItem('bussy_bee_company_gst', settings.companyGst);
          }
          if (settings.companyAddress) {
            setCompanyAddress(settings.companyAddress);
            localStorage.setItem('bussy_bee_company_address', settings.companyAddress);
          }
          if (settings.companyState) {
            setCompanyState(settings.companyState);
            localStorage.setItem('bussy_bee_company_state', settings.companyState);
          }
          if (settings.companyPhone !== undefined) {
            setCompanyPhone(settings.companyPhone);
            localStorage.setItem('bussy_bee_company_phone', settings.companyPhone);
          }
        }

        // Load WhatsApp connection status
        const waRes = await WhatsAppApi.getStatus().catch(() => null);
        if (waRes) {
          setWaStatus(waRes.status);
          setWaPairingCode(waRes.pairingCode);
          setWaPhone(waRes.connectedPhone);
          setWaName(waRes.connectedName);
          setWaError(waRes.lastError);
          if (waRes.pairingPhone) {
            setWaPairInputPhone(waRes.pairingPhone);
          }
        }
      } catch (err) {
        console.error('Failed to load settings data:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, []);

  // Poll WhatsApp status while waiting for Phone Pairing confirmation
  useEffect(() => {
    if (waStatus !== 'connecting' && waStatus !== 'pairing' && waStatus !== 'qr') return;
    let active = true;
    const timer = setInterval(async () => {
      try {
        const res = await WhatsAppApi.getStatus();
        if (!active || !res) return;
        setWaStatus(res.status);
        setWaPairingCode(res.pairingCode);
        setWaPhone(res.connectedPhone);
        setWaName(res.connectedName);
        setWaError(res.lastError);
        if (res.status === 'connected') {
          showToast(`WhatsApp connected (${res.connectedPhone || 'Linked'})! Direct Bill Text + PDF sending enabled.`);
        }
      } catch {}
    }, 2500);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [waStatus]);

  const handlePairWithPhone = async () => {
    const digits = waPairInputPhone.replace(/\D/g, '');
    if (digits.length < 10) {
      showToast('Please enter a valid 10-digit shop WhatsApp number.', 'error');
      return;
    }

    try {
      setWaActionLoading(true);
      setWaError(null);
      const res = await WhatsAppApi.pair(waPairInputPhone);
      setWaStatus(res.status);
      setWaPairingCode(res.pairingCode);
      setWaPhone(res.connectedPhone);
      setWaName(res.connectedName);
      setWaError(res.lastError);
      if (res.pairingCode) {
        showToast('8-digit pairing code generated! Enter it in WhatsApp Linked Devices.');
      }
    } catch (err: any) {
      showToast(err?.message || 'Failed to request WhatsApp pairing code', 'error');
    } finally {
      setWaActionLoading(false);
    }
  };

  const handleDisconnectWhatsApp = async () => {
    try {
      setWaActionLoading(true);
      const res = await WhatsAppApi.disconnect();
      setWaStatus(res.status);
      setWaPairingCode(null);
      setWaPhone(null);
      setWaName(null);
      setWaError(null);
      showToast('WhatsApp disconnected');
    } catch (err: any) {
      showToast(err?.message || 'Failed to disconnect WhatsApp', 'error');
    } finally {
      setWaActionLoading(false);
    }
  };

  // Handle Save Company Details
  const handleSaveCompany = async (e: FormEvent) => {
    e.preventDefault();
    if (!companyName.trim()) {
      showToast('Company Name cannot be empty', 'error');
      return;
    }
    if (!companyGst.trim()) {
      showToast('GSTIN / Tax ID cannot be empty', 'error');
      return;
    }
    if (!companyAddress.trim()) {
      showToast('Company Address cannot be empty', 'error');
      return;
    }

    try {
      setCompanySaving(true);
      const cleanName = companyName.trim();
      const cleanGst = companyGst.trim().toUpperCase();
      const cleanAddr = companyAddress.trim();
      const cleanState = companyState.trim() || 'Tamil Nadu';
      const cleanPhone = companyPhone.trim();

      await SettingsApi.updateSettings({
        companyName: cleanName,
        companyGst: cleanGst,
        companyAddress: cleanAddr,
        companyState: cleanState,
        companyPhone: cleanPhone,
      });

      // Update localStorage cache for instant client availability
      localStorage.setItem('bussy_bee_company_name', cleanName);
      localStorage.setItem('bussy_bee_company_gst', cleanGst);
      localStorage.setItem('bussy_bee_company_address', cleanAddr);
      localStorage.setItem('bussy_bee_company_state', cleanState);
      localStorage.setItem('bussy_bee_company_phone', cleanPhone);

      // Notify other active views
      window.dispatchEvent(new Event('bussy_bee_company_updated'));

      showToast('Company details updated successfully! These details will appear on all bills.');
    } catch (err: any) {
      console.error('Error updating company details:', err);
      showToast(err.message || 'Failed to update company details', 'error');
    } finally {
      setCompanySaving(false);
    }
  };

  // Handle Save Admin Credentials
  const handleSaveAdmin = async (e: FormEvent) => {
    e.preventDefault();
    if (!adminUsername.trim()) {
      showToast('Admin username cannot be empty', 'error');
      return;
    }
    try {
      setAdminSaving(true);
      const res = await AuthApi.updateUser('admin', {
        username: adminUsername.trim(),
        ...(adminPassword.trim() ? { password: adminPassword.trim() } : {}),
      });
      showToast(res.message || 'Admin credentials updated successfully!');
      setAdminPassword('');
    } catch (err: any) {
      console.error('Error updating admin credentials:', err);
      showToast(err.message || 'Failed to update admin credentials', 'error');
    } finally {
      setAdminSaving(false);
    }
  };

  // Handle Save Super Admin Credentials
  const handleSaveSuperAdmin = async (e: FormEvent) => {
    e.preventDefault();
    if (!superUsername.trim()) {
      showToast('Super Admin username cannot be empty', 'error');
      return;
    }
    try {
      setSuperSaving(true);
      const res = await AuthApi.updateUser('superadmin', {
        username: superUsername.trim(),
        ...(superPassword.trim() ? { password: superPassword.trim() } : {}),
      });

      // If current user is superadmin, update local storage username
      if (currentUser?.role === 'superadmin') {
        const updated = { ...currentUser, username: superUsername.trim().toLowerCase() };
        localStorage.setItem('bussy_bee_auth_user', JSON.stringify(updated));
      }

      showToast(res.message || 'Super Admin credentials updated successfully!');
      setSuperPassword('');
    } catch (err: any) {
      console.error('Error updating super admin credentials:', err);
      showToast(err.message || 'Failed to update super admin credentials', 'error');
    } finally {
      setSuperSaving(false);
    }
  };

  // Handle Toggle Rate for Admin
  const handleToggleRate = async (newVal: boolean) => {
    setIsRateEnabledForAdmin(newVal);
    try {
      setSettingsSaving(true);
      await SettingsApi.updateSettings({ isRateEnabledForAdmin: newVal });
      localStorage.setItem('bussy_bee_rate_enabled_admin', String(newVal));
      window.dispatchEvent(new Event('bussy_bee_settings_updated'));
      showToast(
        newVal
          ? 'Rate option enabled for Admin in Create Particular'
          : 'Rate option disabled for Admin in Create Particular'
      );
    } catch (err: any) {
      console.error('Error updating settings:', err);
      // Revert on error
      setIsRateEnabledForAdmin(!newVal);
      showToast(err.message || 'Failed to update settings', 'error');
    } finally {
      setSettingsSaving(false);
    }
  };

  // Handle Toggle Amount Visibility for Admin
  const handleToggleAmount = async (newVal: boolean) => {
    setIsAmountEnabledForAdmin(newVal);
    try {
      setSettingsSaving(true);
      await SettingsApi.updateSettings({ isAmountEnabledForAdmin: newVal });
      localStorage.setItem('bussy_bee_amount_enabled_admin', String(newVal));
      window.dispatchEvent(new Event('bussy_bee_settings_updated'));
      showToast(
        newVal
          ? 'Amount option enabled for Admin across Customers & Particulars'
          : 'Amount option disabled for Admin (only Status will be shown)'
      );
    } catch (err: any) {
      console.error('Error updating settings:', err);
      setIsAmountEnabledForAdmin(!newVal);
      showToast(err.message || 'Failed to update settings', 'error');
    } finally {
      setSettingsSaving(false);
    }
  };

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '60vh' }}>
        <CircularProgress size={36} sx={{ color: '#0B4DB7' }} />
      </Box>
    );
  }

  return (
    <Box sx={{ maxWidth: '980px', mx: 'auto', p: { xs: 2, sm: 3 } }}>
      {/* Page Header */}
      <Box sx={{ mb: 3 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.2 }}>
          <Typography sx={{ fontSize: '24px', fontWeight: 800, color: '#0F172A', letterSpacing: '-0.02em' }}>
            Settings & Permissions
          </Typography>
          <Chip
            label="Super Admin Only"
            size="small"
            sx={{
              backgroundColor: '#EDE9FE',
              color: '#7C3AED',
              fontWeight: 700,
              fontSize: '11px',
              height: '22px',
            }}
          />
        </Box>
        <Typography sx={{ fontSize: '13px', color: '#64748B', mt: 0.5, fontWeight: 500 }}>
          Manage login credentials, passwords, and billing screen permissions for Admin and Super Admin.
        </Typography>
      </Box>

      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
        {/* Card 0: Company Profile & Billing Header */}
        <Paper
          elevation={0}
          sx={{
            p: { xs: 2.5, sm: 3 },
            backgroundColor: '#FFFFFF',
            borderRadius: '12px',
            border: '1px solid #E2E8F0',
            boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 2 }}>
            <Box
              sx={{
                width: 38,
                height: 38,
                borderRadius: '8px',
                backgroundColor: '#EFF6FF',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#0B4DB7',
              }}
            >
              <BusinessRoundedIcon sx={{ fontSize: 22 }} />
            </Box>
            <Box>
              <Typography sx={{ fontSize: '16px', fontWeight: 700, color: '#0F172A' }}>
                Company Details (Print & Billing Header)
              </Typography>
              <Typography sx={{ fontSize: '12px', color: '#64748B' }}>
                Configure company name, address, and GST number. These details will automatically show on all bills and estimates.
              </Typography>
            </Box>
          </Box>

          <Divider sx={{ mb: 2.5 }} />

          <Box component="form" onSubmit={handleSaveCompany}>
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                gap: 2.5,
                mb: 2.5,
              }}
            >
              <Box>
                <Typography sx={{ fontSize: '12.5px', fontWeight: 600, color: '#334155', mb: 0.8 }}>
                  Company Name <span style={{ color: '#DC2626' }}>*</span>
                </Typography>
                <TextField
                  fullWidth
                  size="small"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="e.g. Sri Shanmuga Traders"
                  slotProps={{
                    input: {
                      sx: {
                        fontSize: '13.5px',
                        fontWeight: 600,
                        height: '40px',
                        borderRadius: '8px',
                      },
                    },
                  }}
                />
              </Box>

              <Box>
                <Typography sx={{ fontSize: '12.5px', fontWeight: 600, color: '#334155', mb: 0.8 }}>
                  GSTIN / Tax ID <span style={{ color: '#DC2626' }}>*</span>
                </Typography>
                <TextField
                  fullWidth
                  size="small"
                  value={companyGst}
                  onChange={(e) => setCompanyGst(e.target.value)}
                  placeholder="e.g. 33BUMPR9147N1ZQ"
                  slotProps={{
                    input: {
                      sx: {
                        fontSize: '13.5px',
                        fontWeight: 600,
                        height: '40px',
                        borderRadius: '8px',
                      },
                    },
                  }}
                />
              </Box>

              <Box sx={{ gridColumn: { xs: '1', sm: '1 / -1' } }}>
                <Typography sx={{ fontSize: '12.5px', fontWeight: 600, color: '#334155', mb: 0.8 }}>
                  Company Address <span style={{ color: '#DC2626' }}>*</span>
                </Typography>
                <TextField
                  fullWidth
                  size="small"
                  value={companyAddress}
                  onChange={(e) => setCompanyAddress(e.target.value)}
                  placeholder="e.g. 352, Amman Kovil Patti Middle Street, Sivakasi - 626123"
                  slotProps={{
                    input: {
                      sx: {
                        fontSize: '13.5px',
                        height: '40px',
                        borderRadius: '8px',
                      },
                    },
                  }}
                />
              </Box>

              <Box>
                <Typography sx={{ fontSize: '12.5px', fontWeight: 600, color: '#334155', mb: 0.8 }}>
                  State Name
                </Typography>
                <TextField
                  fullWidth
                  size="small"
                  value={companyState}
                  onChange={(e) => setCompanyState(e.target.value)}
                  placeholder="e.g. Tamil Nadu"
                  slotProps={{
                    input: {
                      sx: {
                        fontSize: '13.5px',
                        height: '40px',
                        borderRadius: '8px',
                      },
                    },
                  }}
                />
              </Box>

              <Box>
                <Typography sx={{ fontSize: '12.5px', fontWeight: 600, color: '#334155', mb: 0.8 }}>
                  Contact Phone / Mobile
                </Typography>
                <TextField
                  fullWidth
                  size="small"
                  value={companyPhone}
                  onChange={(e) => setCompanyPhone(e.target.value)}
                  placeholder="e.g. +91 98765 43210"
                  slotProps={{
                    input: {
                      sx: {
                        fontSize: '13.5px',
                        height: '40px',
                        borderRadius: '8px',
                      },
                    },
                  }}
                />
              </Box>
            </Box>

            <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
              <Button
                type="submit"
                variant="contained"
                disableElevation
                disabled={companySaving}
                sx={{
                  backgroundColor: '#0B4DB7',
                  color: '#FFFFFF',
                  fontWeight: 700,
                  fontSize: '13px',
                  textTransform: 'none',
                  px: 3,
                  py: 1,
                  borderRadius: '7px',
                  '&:hover': { backgroundColor: '#083B8D' },
                }}
              >
                {companySaving ? 'Saving...' : 'Save Company Details'}
              </Button>
            </Box>
          </Box>
        </Paper>

        {/* Card 1: Admin Credentials */}
        <Paper
          elevation={0}
          sx={{
            p: { xs: 2.5, sm: 3 },
            backgroundColor: '#FFFFFF',
            borderRadius: '12px',
            border: '1px solid #E2E8F0',
            boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 2 }}>
            <Box
              sx={{
                width: 38,
                height: 38,
                borderRadius: '8px',
                backgroundColor: '#EFF6FF',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#0B4DB7',
              }}
            >
              <AdminPanelSettingsRoundedIcon sx={{ fontSize: 22 }} />
            </Box>
            <Box>
              <Typography sx={{ fontSize: '16px', fontWeight: 700, color: '#0F172A' }}>
                Admin Account Credentials
              </Typography>
              <Typography sx={{ fontSize: '12px', color: '#64748B' }}>
                Configure the username and password used to log into the standard Admin role.
              </Typography>
            </Box>
          </Box>

          <Divider sx={{ mb: 2.5 }} />

          <Box component="form" onSubmit={handleSaveAdmin}>
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                gap: 2.5,
                mb: 2.5,
              }}
            >
              <Box>
                <Typography sx={{ fontSize: '12.5px', fontWeight: 600, color: '#334155', mb: 0.8 }}>
                  Admin Username <span style={{ color: '#DC2626' }}>*</span>
                </Typography>
                <TextField
                  fullWidth
                  size="small"
                  value={adminUsername}
                  onChange={(e) => setAdminUsername(e.target.value)}
                  placeholder="Enter admin username"
                  slotProps={{
                    input: {
                      sx: {
                        fontSize: '13.5px',
                        fontWeight: 600,
                        height: '40px',
                        borderRadius: '8px',
                      },
                    },
                  }}
                />
              </Box>

              <Box>
                <Typography sx={{ fontSize: '12.5px', fontWeight: 600, color: '#334155', mb: 0.8 }}>
                  New Password (leave blank to keep unchanged)
                </Typography>
                <TextField
                  fullWidth
                  size="small"
                  type={showAdminPassword ? 'text' : 'password'}
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  placeholder="Enter new password"
                  slotProps={{
                    input: {
                      sx: {
                        fontSize: '13.5px',
                        height: '40px',
                        borderRadius: '8px',
                      },
                      endAdornment: (
                        <InputAdornment position="end">
                          <IconButton
                            size="small"
                            onClick={() => setShowAdminPassword(!showAdminPassword)}
                            edge="end"
                          >
                            {showAdminPassword ? (
                              <VisibilityOffRoundedIcon sx={{ fontSize: 18 }} />
                            ) : (
                              <VisibilityRoundedIcon sx={{ fontSize: 18 }} />
                            )}
                          </IconButton>
                        </InputAdornment>
                      ),
                    },
                  }}
                />
              </Box>
            </Box>

            <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
              <Button
                type="submit"
                variant="contained"
                disableElevation
                disabled={adminSaving}
                sx={{
                  backgroundColor: '#0B4DB7',
                  color: '#FFFFFF',
                  fontWeight: 700,
                  fontSize: '13px',
                  textTransform: 'none',
                  px: 3,
                  py: 1,
                  borderRadius: '7px',
                  '&:hover': { backgroundColor: '#083B8D' },
                }}
              >
                {adminSaving ? 'Saving...' : 'Save Admin Credentials'}
              </Button>
            </Box>
          </Box>
        </Paper>

        {/* Card 2: Super Admin Credentials */}
        <Paper
          elevation={0}
          sx={{
            p: { xs: 2.5, sm: 3 },
            backgroundColor: '#FFFFFF',
            borderRadius: '12px',
            border: '1px solid #E2E8F0',
            boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 2 }}>
            <Box
              sx={{
                width: 38,
                height: 38,
                borderRadius: '8px',
                backgroundColor: '#EDE9FE',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#7C3AED',
              }}
            >
              <WorkspacePremiumRoundedIcon sx={{ fontSize: 22 }} />
            </Box>
            <Box>
              <Typography sx={{ fontSize: '16px', fontWeight: 700, color: '#0F172A' }}>
                Super Admin Account Credentials
              </Typography>
              <Typography sx={{ fontSize: '12px', color: '#64748B' }}>
                Configure the master Super Admin username and password.
              </Typography>
            </Box>
          </Box>

          <Divider sx={{ mb: 2.5 }} />

          <Box component="form" onSubmit={handleSaveSuperAdmin}>
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                gap: 2.5,
                mb: 2.5,
              }}
            >
              <Box>
                <Typography sx={{ fontSize: '12.5px', fontWeight: 600, color: '#334155', mb: 0.8 }}>
                  Super Admin Username <span style={{ color: '#DC2626' }}>*</span>
                </Typography>
                <TextField
                  fullWidth
                  size="small"
                  value={superUsername}
                  onChange={(e) => setSuperUsername(e.target.value)}
                  placeholder="Enter superadmin username"
                  slotProps={{
                    input: {
                      sx: {
                        fontSize: '13.5px',
                        fontWeight: 600,
                        height: '40px',
                        borderRadius: '8px',
                      },
                    },
                  }}
                />
              </Box>

              <Box>
                <Typography sx={{ fontSize: '12.5px', fontWeight: 600, color: '#334155', mb: 0.8 }}>
                  New Password (leave blank to keep unchanged)
                </Typography>
                <TextField
                  fullWidth
                  size="small"
                  type={showSuperPassword ? 'text' : 'password'}
                  value={superPassword}
                  onChange={(e) => setSuperPassword(e.target.value)}
                  placeholder="Enter new password"
                  slotProps={{
                    input: {
                      sx: {
                        fontSize: '13.5px',
                        height: '40px',
                        borderRadius: '8px',
                      },
                      endAdornment: (
                        <InputAdornment position="end">
                          <IconButton
                            size="small"
                            onClick={() => setShowSuperPassword(!showSuperPassword)}
                            edge="end"
                          >
                            {showSuperPassword ? (
                              <VisibilityOffRoundedIcon sx={{ fontSize: 18 }} />
                            ) : (
                              <VisibilityRoundedIcon sx={{ fontSize: 18 }} />
                            )}
                          </IconButton>
                        </InputAdornment>
                      ),
                    },
                  }}
                />
              </Box>
            </Box>

            <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
              <Button
                type="submit"
                variant="contained"
                disableElevation
                disabled={superSaving}
                sx={{
                  backgroundColor: '#7C3AED',
                  color: '#FFFFFF',
                  fontWeight: 700,
                  fontSize: '13px',
                  textTransform: 'none',
                  px: 3,
                  py: 1,
                  borderRadius: '7px',
                  '&:hover': { backgroundColor: '#6D28D9' },
                }}
              >
                {superSaving ? 'Saving...' : 'Save Super Admin Credentials'}
              </Button>
            </Box>
          </Box>
        </Paper>

        {/* Card 3: Particulars Rate Option Toggle for Admin */}
        <Paper
          elevation={0}
          sx={{
            p: { xs: 2.5, sm: 3 },
            backgroundColor: '#FFFFFF',
            borderRadius: '12px',
            border: '1px solid #E2E8F0',
            boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 2 }}>
            <Box
              sx={{
                width: 38,
                height: 38,
                borderRadius: '8px',
                backgroundColor: '#F0FDF4',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#16A34A',
              }}
            >
              <TuneRoundedIcon sx={{ fontSize: 22 }} />
            </Box>
            <Box>
              <Typography sx={{ fontSize: '16px', fontWeight: 700, color: '#0F172A' }}>
                Admin Role Permissions (Rate &amp; Amount)
              </Typography>
              <Typography sx={{ fontSize: '12px', color: '#64748B' }}>
                Control whether standard Admin users can view product Rate and financial Amounts across Customers and Particulars.
              </Typography>
            </Box>
          </Box>

          <Divider sx={{ mb: 2.5 }} />

          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              p: 2,
              backgroundColor: '#F8FAFC',
              borderRadius: '8px',
              border: '1px solid #E2E8F0',
            }}
          >
            <Box sx={{ pr: 2 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
                <Typography sx={{ fontSize: '14px', fontWeight: 700, color: '#0F172A' }}>
                  Rate Option for Admin (Create Particular)
                </Typography>
                <Chip
                  label={isRateEnabledForAdmin ? 'Enabled' : 'Disabled'}
                  size="small"
                  sx={{
                    height: '20px',
                    fontSize: '11px',
                    fontWeight: 700,
                    backgroundColor: isRateEnabledForAdmin ? '#DCFCE7' : '#FEE2E2',
                    color: isRateEnabledForAdmin ? '#16A34A' : '#DC2626',
                  }}
                />
              </Box>
              <Typography sx={{ fontSize: '12.5px', color: '#64748B', maxWidth: '600px' }}>
                {isRateEnabledForAdmin
                  ? 'Admin users CAN enter and view the Rate input and RATE column when creating particulars.'
                  : 'Admin users CANNOT see or enter the Rate input and RATE column in Create Particular (Rate is hidden).'}
              </Typography>
            </Box>

            <FormControlLabel
              control={
                <Switch
                  checked={isRateEnabledForAdmin}
                  onChange={(e) => handleToggleRate(e.target.checked)}
                  disabled={settingsSaving}
                  sx={{
                    '& .MuiSwitch-switchBase.Mui-checked': {
                      color: '#16A34A',
                    },
                    '& .MuiSwitch-switchBase.Mui-checked + .MuiSwitch-track': {
                      backgroundColor: '#16A34A',
                    },
                  }}
                />
              }
              label={
                <Typography sx={{ fontSize: '13px', fontWeight: 600, color: '#334155' }}>
                  {isRateEnabledForAdmin ? 'Enabled' : 'Disabled'}
                </Typography>
              }
            />
          </Box>

          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              p: 2,
              mt: 2,
              backgroundColor: '#F8FAFC',
              borderRadius: '8px',
              border: '1px solid #E2E8F0',
            }}
          >
            <Box sx={{ pr: 2 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
                <Typography sx={{ fontSize: '14px', fontWeight: 700, color: '#0F172A' }}>
                  Amount Option for Admin (Customers &amp; Particulars)
                </Typography>
                <Chip
                  label={isAmountEnabledForAdmin ? 'Enabled' : 'Disabled'}
                  size="small"
                  sx={{
                    height: '20px',
                    fontSize: '11px',
                    fontWeight: 700,
                    backgroundColor: isAmountEnabledForAdmin ? '#DCFCE7' : '#FEE2E2',
                    color: isAmountEnabledForAdmin ? '#16A34A' : '#DC2626',
                  }}
                />
              </Box>
              <Typography sx={{ fontSize: '12.5px', color: '#64748B', maxWidth: '600px' }}>
                {isAmountEnabledForAdmin
                  ? 'Admin users CAN view Debit, Credit, Balance, and exact Pending / Advance / Settled amounts.'
                  : 'Admin users CANNOT view amounts; only Status (Settled, Pending Due, Advance Amt) is shown.'}
              </Typography>
            </Box>

            <FormControlLabel
              control={
                <Switch
                  checked={isAmountEnabledForAdmin}
                  onChange={(e) => handleToggleAmount(e.target.checked)}
                  disabled={settingsSaving}
                  sx={{
                    '& .MuiSwitch-switchBase.Mui-checked': {
                      color: '#16A34A',
                    },
                    '& .MuiSwitch-switchBase.Mui-checked + .MuiSwitch-track': {
                      backgroundColor: '#16A34A',
                    },
                  }}
                />
              }
              label={
                <Typography sx={{ fontSize: '13px', fontWeight: 600, color: '#334155' }}>
                  {isAmountEnabledForAdmin ? 'Enabled' : 'Disabled'}
                </Typography>
              }
            />
          </Box>
        </Paper>

        {/* Card 4: WhatsApp Direct Auto-Send (Text + PDF) */}
        <Paper
          elevation={0}
          sx={{
            p: { xs: 2.5, sm: 3 },
            backgroundColor: '#FFFFFF',
            borderRadius: '12px',
            border: '1px solid #E2E8F0',
            boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1.5, mb: 2 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
              <Box
                sx={{
                  width: 38,
                  height: 38,
                  borderRadius: '8px',
                  backgroundColor: '#DCFCE7',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#16A34A',
                }}
              >
                <WhatsAppIcon sx={{ fontSize: 22 }} />
              </Box>
              <Box>
                <Typography sx={{ fontSize: '16px', fontWeight: 700, color: '#0F172A' }}>
                  WhatsApp Auto-Send (Direct Text + Bill PDF)
                </Typography>
                <Typography sx={{ fontSize: '12px', color: '#64748B' }}>
                  Link your shop WhatsApp number once with an 8-digit pairing code (No QR needed) to automatically send Bill Text + PDF directly to customers.
                </Typography>
              </Box>
            </Box>

            <Chip
              label={
                waStatus === 'connected'
                  ? `Connected${waPhone ? ` (+${waPhone})` : ''}`
                  : waStatus === 'pairing'
                    ? 'Enter Pairing Code'
                    : waStatus === 'connecting'
                      ? 'Connecting...'
                      : 'Disconnected'
              }
              size="small"
              sx={{
                fontWeight: 700,
                fontSize: '11.5px',
                backgroundColor:
                  waStatus === 'connected'
                    ? '#DCFCE7'
                    : waStatus === 'pairing' || waStatus === 'connecting'
                      ? '#FEF3C7'
                      : '#F1F5F9',
                color:
                  waStatus === 'connected'
                    ? '#15803D'
                    : waStatus === 'pairing' || waStatus === 'connecting'
                      ? '#B45309'
                      : '#475569',
              }}
            />
          </Box>

          <Divider sx={{ mb: 2.5 }} />

          {waError && (
            <Alert severity="warning" sx={{ mb: 2, fontSize: '12.5px', fontWeight: 600 }}>
              {waError}
            </Alert>
          )}

          {waStatus === 'connected' ? (
            <Box
              sx={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 2,
                p: 2,
                borderRadius: '8px',
                backgroundColor: '#F0FDF4',
                border: '1px solid #BBF7D0',
              }}
            >
              <Box>
                <Typography sx={{ fontSize: '14px', fontWeight: 700, color: '#166534' }}>
                  WhatsApp Active: {waName || 'Linked Account'} ({waPhone ? `+${waPhone}` : 'Connected'})
                </Typography>
                <Typography sx={{ fontSize: '12.5px', color: '#15803D', mt: 0.3 }}>
                  Clicking the WhatsApp icon on any bill will now immediately send both the text message and A4 Bill PDF directly to the customer.
                </Typography>
              </Box>
              <Button
                variant="outlined"
                color="error"
                size="small"
                onClick={handleDisconnectWhatsApp}
                disabled={waActionLoading}
                sx={{ fontWeight: 700, textTransform: 'none', borderRadius: '6px' }}
              >
                {waActionLoading ? 'Disconnecting...' : 'Disconnect WhatsApp'}
              </Button>
            </Box>
          ) : (
            <Box sx={{ display: 'flex', flexDirection: { xs: 'column', sm: 'row' }, alignItems: 'flex-start', gap: 3 }}>
              <Box sx={{ flex: 1, width: '100%' }}>
                <Typography sx={{ fontSize: '13.5px', fontWeight: 700, color: '#0F172A', mb: 0.8 }}>
                  Link Using Phone Number (No QR Required):
                </Typography>
                <Typography sx={{ fontSize: '12.5px', color: '#475569', lineHeight: 1.6, mb: 2 }}>
                  1. Enter your shop WhatsApp number below and click <strong>&ldquo;Get 8-Digit Pairing Code&rdquo;</strong>.<br />
                  2. Open WhatsApp on your phone &rarr; <strong>Linked Devices</strong> &rarr; <strong>Link a Device</strong> &rarr; tap <strong>&ldquo;Link with phone number instead&rdquo;</strong>.<br />
                  3. Enter the 8-digit code shown here. Once linked, clicking WhatsApp on any bill auto-sends text + PDF!
                </Typography>
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5, alignItems: 'center' }}>
                  <TextField
                    size="small"
                    value={waPairInputPhone}
                    onChange={(e) => setWaPairInputPhone(e.target.value)}
                    placeholder="Enter 10-digit WhatsApp number"
                    sx={{ minWidth: { xs: '100%', sm: '240px' } }}
                    slotProps={{
                      input: {
                        startAdornment: (
                          <InputAdornment position="start">
                            <PhoneAndroidRoundedIcon sx={{ fontSize: 18, color: '#64748B' }} />
                          </InputAdornment>
                        ),
                        sx: { fontSize: '13.5px', fontWeight: 600, height: '40px', borderRadius: '8px' },
                      },
                    }}
                  />
                  <Button
                    variant="contained"
                    disableElevation
                    onClick={handlePairWithPhone}
                    disabled={waActionLoading || waStatus === 'connecting'}
                    startIcon={<WhatsAppIcon sx={{ fontSize: 18 }} />}
                    sx={{
                      backgroundColor: '#16A34A',
                      color: '#FFFFFF',
                      fontWeight: 700,
                      fontSize: '13px',
                      textTransform: 'none',
                      px: 2.5,
                      height: '40px',
                      borderRadius: '7px',
                      '&:hover': { backgroundColor: '#15803D' },
                    }}
                  >
                    {waActionLoading || waStatus === 'connecting'
                      ? 'Generating Code...'
                      : waPairingCode
                        ? 'Get New Pairing Code'
                        : 'Get 8-Digit Pairing Code'}
                  </Button>
                  {(waStatus === 'pairing' || waStatus === 'connecting') && (
                    <Button
                      variant="outlined"
                      color="inherit"
                      onClick={handleDisconnectWhatsApp}
                      sx={{ fontWeight: 600, fontSize: '12.5px', textTransform: 'none', height: '40px', borderRadius: '7px' }}
                    >
                      Cancel
                    </Button>
                  )}
                </Box>
              </Box>

              {waStatus === 'pairing' && waPairingCode && (
                <Box
                  sx={{
                    p: 2,
                    minWidth: '240px',
                    backgroundColor: '#F0FDF4',
                    borderRadius: '10px',
                    border: '2px solid #16A34A',
                    textAlign: 'center',
                    boxShadow: '0 4px 12px rgba(22, 163, 74, 0.12)',
                  }}
                >
                  <Typography sx={{ fontSize: '11px', fontWeight: 700, color: '#15803D', textTransform: 'uppercase' }}>
                    8-Digit Pairing Code
                  </Typography>
                  <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 0.75, my: 0.75 }}>
                    <Typography sx={{ fontSize: '24px', fontWeight: 800, color: '#0F172A', fontFamily: 'monospace', letterSpacing: '0.1em' }}>
                      {waPairingCode.length === 8 ? `${waPairingCode.slice(0, 4)}-${waPairingCode.slice(4)}` : waPairingCode}
                    </Typography>
                    <IconButton
                      size="small"
                      onClick={() => {
                        navigator.clipboard?.writeText(waPairingCode).then(() => showToast('Pairing code copied!'));
                      }}
                    >
                      <ContentCopyRoundedIcon sx={{ fontSize: 17, color: '#15803D' }} />
                    </IconButton>
                  </Box>
                  <Typography sx={{ fontSize: '11px', fontWeight: 600, color: '#166534' }}>
                    Enter in WhatsApp &rarr; Linked Devices
                  </Typography>
                </Box>
              )}
            </Box>
          )}
        </Paper>
      </Box>

      {/* Toast Notification */}
      <Snackbar
        open={toast.open}
        autoHideDuration={4000}
        onClose={() => setToast((prev) => ({ ...prev, open: false }))}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
      >
        <Alert
          onClose={() => setToast((prev) => ({ ...prev, open: false }))}
          severity={toast.severity}
          variant="filled"
          sx={{ width: '100%', fontWeight: 600, borderRadius: '8px' }}
        >
          {toast.message}
        </Alert>
      </Snackbar>
    </Box>
  );
};
