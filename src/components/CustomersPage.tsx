import { useState, useEffect, useMemo, type FC } from 'react';
import {
  Box,
  Typography,
  Button,
  InputBase,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  IconButton,
  Tooltip,
  CircularProgress,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Chip,
  Autocomplete,
} from '@mui/material';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import ModeEditOutlineRoundedIcon from '@mui/icons-material/ModeEditOutlineRounded';
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import AccountBalanceWalletRoundedIcon from '@mui/icons-material/AccountBalanceWalletRounded';
import PaymentsRoundedIcon from '@mui/icons-material/PaymentsRounded';
import PrintOutlinedIcon from '@mui/icons-material/PrintOutlined';
import { CustomersApi, AccountsApi, CompaniesApi, SettingsApi } from '../services/api';
import { printCustomerListDirectly } from '../utils/printUtils';
import { DateRangePrintModal } from './DateRangePrintModal';
import { DatePickerField } from './DatePickerField';
import { INDIAN_STATES } from '../constants/appConstants';
import { sanitizeMobileInput, isValidOptionalMobile } from '../utils/billFormatters';

export interface Customer {
  _id?: string;
  id?: string;
  idCode?: string;
  name: string;
  avatarLetter?: string;
  avatarBg?: string;
  avatarColor?: string;
  address: string;
  mobile: string;
  gst: string;
  aadhar?: string;
  state?: string;
  totalDebit?: number;
  totalCredit?: number;
  pendingDue?: number;
  netBalance?: number;
  totalAdvanceReceived?: number;
  totalAdvanceUsed?: number;
  availableAdvance?: number;
  status?: 'PENDING' | 'SETTLED' | 'ADVANCE';
}

interface CustomersPageProps {
  currentUser?: { username: string; role: string } | null;
  onAddNew?: () => void;
  onSelectCustomerForParticular?: (customerName: string, subTab?: 'Account Details' | 'Create Particular') => void;
}

export const CustomersPage: FC<CustomersPageProps> = ({ currentUser, onAddNew, onSelectCustomerForParticular }) => {
  const userRole =
    currentUser?.role ||
    (() => {
      try {
        const u = localStorage.getItem('bussy_bee_auth_user');
        return u ? JSON.parse(u)?.role : 'admin';
      } catch {
        return 'admin';
      }
    })();
  const isSuperAdmin = String(userRole || '').toLowerCase().trim() === 'superadmin';
  const [isAmountEnabledForAdmin, setIsAmountEnabledForAdmin] = useState<boolean>(() => {
    try {
      return localStorage.getItem('bussy_bee_amount_enabled_admin') === 'true';
    } catch {
      return false;
    }
  });
  const isAmountVisible = isSuperAdmin || isAmountEnabledForAdmin;

  const [searchTerm, setSearchTerm] = useState('');
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);

  // Edit Customer Dialog State
  const [openEditModal, setOpenEditModal] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [editFormData, setEditFormData] = useState({
    name: '',
    mobile: '',
    aadhar: '',
    gst: '',
    address: '',
    state: 'Tamil Nadu',
  });
  const [editLoading, setEditLoading] = useState(false);

  // Quick Payment / Add Credit Modal State
  const [openPaymentModal, setOpenPaymentModal] = useState(false);
  const [openDatePrintModal, setOpenDatePrintModal] = useState(false);
  const [paymentCustomer, setPaymentCustomer] = useState<Customer | null>(null);
  const [companies, setCompanies] = useState<any[]>([]);
  const [paymentForm, setPaymentForm] = useState({
    companyName: '',
    creditAmount: '',
    date: new Date().toLocaleDateString('en-GB').replace(/\//g, '-'),
  });
  const [paymentLoading, setPaymentLoading] = useState(false);

  const fetchCustomers = async () => {
    try {
      setLoading(true);
      const data = await CustomersApi.getAll();
      setCustomers(data || []);
    } catch (err) {
      console.error('Failed to fetch customers:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const [customerData, companyData, settingsData] = await Promise.all([
          CustomersApi.getAll(),
          CompaniesApi.getAll(),
          SettingsApi.getSettings().catch(() => null),
        ]);
        if (!active) return;
        if (settingsData && typeof settingsData.isAmountEnabledForAdmin === 'boolean') {
          setIsAmountEnabledForAdmin(settingsData.isAmountEnabledForAdmin);
          try {
            localStorage.setItem('bussy_bee_amount_enabled_admin', String(settingsData.isAmountEnabledForAdmin));
          } catch {}
        }
        setCustomers(customerData || []);
        setCompanies(companyData || []);
        if (companyData && companyData.length > 0) {
          setPaymentForm((prev) => (prev.companyName ? prev : { ...prev, companyName: companyData[0].name }));
        }
      } catch (err) {
        console.error('Failed to fetch initial customer data:', err);
      } finally {
        if (active) setLoading(false);
      }
    })();

    const syncSettings = async () => {
      try {
        const s = await SettingsApi.getSettings();
        if (active && s && typeof s.isAmountEnabledForAdmin === 'boolean') {
          setIsAmountEnabledForAdmin(s.isAmountEnabledForAdmin);
          localStorage.setItem('bussy_bee_amount_enabled_admin', String(s.isAmountEnabledForAdmin));
        }
      } catch {}
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') void syncSettings();
    };
    window.addEventListener('focus', syncSettings);
    window.addEventListener('bussy_bee_settings_updated', syncSettings);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      active = false;
      window.removeEventListener('focus', syncSettings);
      window.removeEventListener('bussy_bee_settings_updated', syncSettings);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  const handleOpenEdit = (customer: Customer) => {
    setEditingCustomer(customer);
    setEditFormData({
      name: customer.name || '',
      mobile: customer.mobile || '',
      aadhar: customer.aadhar || '',
      gst: customer.gst || '',
      address: customer.address || '',
      state: customer.state || 'Tamil Nadu',
    });
    setOpenEditModal(true);
  };

  const handleSaveEdit = async () => {
    if (!editingCustomer) return;
    const id = editingCustomer._id || editingCustomer.id;
    if (!id) return;

    if (!editFormData.name.trim()) {
      alert('Please fill in Customer Name');
      return;
    }
    if (!isValidOptionalMobile(editFormData.mobile)) {
      alert('Please enter a valid 10-digit Mobile Number');
      return;
    }

    try {
      setEditLoading(true);
      await CustomersApi.update(id, {
        name: editFormData.name.trim(),
        mobile: editFormData.mobile.trim(),
        aadhar: editFormData.aadhar.trim(),
        gst: editFormData.gst.trim(),
        address: editFormData.address.trim(),
        state: editFormData.state.trim(),
        avatarLetter: editFormData.name.trim().charAt(0).toUpperCase(),
      });
      setOpenEditModal(false);
      fetchCustomers();
    } catch (err) {
      console.error('Failed to update customer:', err);
      alert('Error updating customer');
    } finally {
      setEditLoading(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (
      !window.confirm(
        'Are you sure you want to delete this customer? This will also delete all associated particular bills and account ledger records.'
      )
    )
      return;
    try {
      const deletedCust = customers.find((c) => (c._id || c.id) === id);
      await CustomersApi.delete(id);
      setCustomers((prev) => prev.filter((c) => (c._id || c.id) !== id));
      if (deletedCust && localStorage.getItem('bussy_bee_active_customer') === deletedCust.name) {
        localStorage.removeItem('bussy_bee_active_customer');
      }
    } catch (err) {
      console.error('Failed to delete customer:', err);
      alert('Error deleting customer');
    }
  };

  const handleOpenPayment = (customer: Customer) => {
    setPaymentCustomer(customer);
    const due = customer.pendingDue || 0;
    setPaymentForm({
      companyName: companies.length > 0 ? companies[0].name : 'General',
      creditAmount: due > 0 ? String(due) : '',
      date: new Date().toLocaleDateString('en-GB').replace(/\//g, '-'),
    });
    setOpenPaymentModal(true);
  };

  const handleSavePayment = async () => {
    if (!paymentCustomer) return;
    const amountNum = parseFloat(paymentForm.creditAmount.replace(/,/g, ''));
    if (isNaN(amountNum) || amountNum <= 0) {
      alert('Please enter a valid amount');
      return;
    }

    try {
      setPaymentLoading(true);
      await AccountsApi.addCredit({
        customerName: paymentCustomer.name,
        companyName: paymentForm.companyName || 'General',
        creditAmount: amountNum.toFixed(2),
        date: paymentForm.date || new Date().toLocaleDateString('en-GB').replace(/\//g, '-'),
      });
      setOpenPaymentModal(false);
      await fetchCustomers();
    } catch (err) {
      console.error('Failed to record payment:', err);
      alert('Error recording payment');
    } finally {
      setPaymentLoading(false);
    }
  };

  const filteredCustomers = useMemo(() => {
    return customers
      .filter(
        (c) =>
          c.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
          c.address.toLowerCase().includes(searchTerm.toLowerCase()) ||
          c.gst.toLowerCase().includes(searchTerm.toLowerCase()) ||
          c.mobile.includes(searchTerm) ||
          (c.idCode && c.idCode.toLowerCase().includes(searchTerm.toLowerCase()))
      )
      .sort((a, b) => (a.name || '').localeCompare(b.name || '', undefined, { sensitivity: 'base' }));
  }, [customers, searchTerm]);

  return (
    <Box
      sx={{
        width: '100%',
        px: { xs: 2, sm: 3, md: 4 },
        py: { xs: 2.5, md: 3 },
        boxSizing: 'border-box',
      }}
    >
      {/* Page Header */}
      <Box
        sx={{
          display: 'flex',
          flexDirection: { xs: 'column', md: 'row' },
          justifyContent: 'space-between',
          alignItems: { xs: 'stretch', md: 'center' },
          gap: 2,
          mb: 3,
        }}
      >
        <Box>
          <Typography
            variant="h1"
            sx={{
              fontSize: { xs: '24px', sm: '28px' },
              fontWeight: 800,
              color: '#0F172A',
              letterSpacing: '-0.025em',
              lineHeight: 1.2,
            }}
          >
            Customers
          </Typography>
          <Typography sx={{ fontSize: '13px', color: '#64748B', mt: 0.3, fontWeight: 500 }}>
            {isAmountVisible
              ? 'Customer directory with live Debit (Purchases), Credit (Paid/Advance), and Balance'
              : 'Customer directory and account status'}
          </Typography>
        </Box>

        <Box
          sx={{
            display: 'flex',
            flexDirection: { xs: 'column', sm: 'row' },
            alignItems: { xs: 'stretch', sm: 'center' },
            flexWrap: 'wrap',
            gap: 1.5,
          }}
        >
            {/* Search Box */}
            <Box
              sx={{
                display: 'flex',
                alignItems: 'center',
                backgroundColor: '#FFFFFF',
                borderRadius: '8px',
                border: '1px solid #E2E8F0',
                px: 1.5,
                height: '40px',
                width: { xs: '100%', sm: '220px', md: '250px' },
                flexShrink: 0,
                boxSizing: 'border-box',
                transition: 'border-color 0.2s',
                '&:hover': {
                  borderColor: '#CBD5E1',
                },
                '&:focus-within': {
                  borderColor: '#0B4DB7',
                },
              }}
            >
              <SearchRoundedIcon
                sx={{
                  color: '#8E9AA8',
                  fontSize: 19,
                  mr: 1,
                  flexShrink: 0,
                }}
              />
              <InputBase
                placeholder="Search customers..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                sx={{
                  fontSize: '13.5px',
                  fontWeight: 500,
                  color: '#1E293B',
                  width: '100%',
                  '& input': {
                    p: 0,
                    '&::placeholder': {
                      color: '#8E9AA8',
                      opacity: 1,
                    },
                  },
                }}
              />
            </Box>

            {/* Action Buttons Container */}
            <Box
              sx={{
                display: 'flex',
                alignItems: 'center',
                gap: 1.2,
                flexWrap: 'wrap',
                flexShrink: 0,
                width: { xs: '100%', sm: 'auto' },
              }}
            >
              {/* Print Customers List Button with Date Range Filter */}
              {isAmountVisible && (
                <Button
                  variant="outlined"
                  onClick={() => setOpenDatePrintModal(true)}
                  startIcon={<PrintOutlinedIcon sx={{ fontSize: 18 }} />}
                  sx={{
                    flex: { xs: 1, sm: 'initial' },
                    backgroundColor: '#FFFFFF',
                    color: '#0F172A',
                    borderColor: '#CBD5E1',
                    height: '40px',
                    px: { xs: 1.5, sm: 2 },
                    borderRadius: '8px',
                    fontSize: { xs: '12px', sm: '13px' },
                    fontWeight: 700,
                    textTransform: 'none',
                    letterSpacing: '-0.01em',
                    whiteSpace: 'nowrap',
                    boxShadow: '0 1px 2px rgba(0, 0, 0, 0.04)',
                    '&:hover': {
                      backgroundColor: '#F8FAFC',
                      borderColor: '#94A3B8',
                    },
                  }}
                >
                  Print List ({filteredCustomers.length})
                </Button>
              )}

              {/* Add New Customer Button */}
              {onAddNew && (
                <Button
                  variant="contained"
                  disableElevation
                  onClick={onAddNew}
                  startIcon={<AddRoundedIcon sx={{ fontSize: 19 }} />}
                  sx={{
                    flex: { xs: 1, sm: 'initial' },
                    backgroundColor: '#0B4DB7',
                    color: '#FFFFFF',
                    height: '40px',
                    px: { xs: 1.5, sm: 2.2 },
                    borderRadius: '8px',
                    fontSize: { xs: '12px', sm: '13.5px' },
                    fontWeight: 700,
                    textTransform: 'none',
                    letterSpacing: '-0.01em',
                    whiteSpace: 'nowrap',
                    boxShadow: '0 1px 2px rgba(11, 77, 183, 0.15)',
                    '&:hover': {
                      backgroundColor: '#083B8D',
                    },
                  }}
                >
                  Add Customer
                </Button>
              )}
            </Box>
          </Box>
        </Box>

      {/* Main Table Card */}
      <Paper
        elevation={0}
        sx={{
          width: '100%',
          backgroundColor: '#FFFFFF',
          borderRadius: '12px',
          border: '1px solid #EEF2F6',
          boxShadow: '0 1px 3px 0 rgba(15, 23, 42, 0.03), 0 1px 2px -1px rgba(15, 23, 42, 0.03)',
          overflow: 'hidden',
        }}
      >
        <TableContainer>
          <Table sx={{ minWidth: 900 }} aria-label="customers table">
            <TableHead>
              <TableRow sx={{ backgroundColor: '#F8FAFC' }}>
                <TableCell
                  sx={{
                    py: 1.6,
                    px: 2.5,
                    fontSize: '11.5px',
                    fontWeight: 700,
                    color: '#475569',
                    letterSpacing: '0.04em',
                    borderBottom: '1px solid #EEF2F6',
                    width: '80px',
                  }}
                >
                  ID
                </TableCell>
                <TableCell
                  sx={{
                    py: 1.6,
                    px: 2.5,
                    fontSize: '11.5px',
                    fontWeight: 700,
                    color: '#475569',
                    letterSpacing: '0.04em',
                    borderBottom: '1px solid #EEF2F6',
                  }}
                >
                  CUSTOMER NAME
                </TableCell>
                <TableCell
                  sx={{
                    py: 1.6,
                    px: 2.5,
                    fontSize: '11.5px',
                    fontWeight: 700,
                    color: '#475569',
                    letterSpacing: '0.04em',
                    borderBottom: '1px solid #EEF2F6',
                  }}
                >
                  ADDRESS & CONTACT
                </TableCell>
                {isAmountVisible && (
                  <TableCell
                    align="right"
                    sx={{
                      py: 1.6,
                      px: 2.5,
                      fontSize: '11.5px',
                      fontWeight: 700,
                      color: '#1E293B',
                      letterSpacing: '0.04em',
                      borderBottom: '1px solid #EEF2F6',
                      width: '130px',
                    }}
                  >
                    DEBIT (DR)
                  </TableCell>
                )}
                {isAmountVisible && (
                  <TableCell
                    align="right"
                    sx={{
                      py: 1.6,
                      px: 2.5,
                      fontSize: '11.5px',
                      fontWeight: 700,
                      color: '#16A34A',
                      letterSpacing: '0.04em',
                      borderBottom: '1px solid #EEF2F6',
                      width: '130px',
                    }}
                  >
                    CREDIT (CR)
                  </TableCell>
                )}
                <TableCell
                  align="center"
                  sx={{
                    py: 1.6,
                    px: 2.5,
                    fontSize: '11.5px',
                    fontWeight: 700,
                    color: '#475569',
                    letterSpacing: '0.04em',
                    borderBottom: '1px solid #EEF2F6',
                    width: isAmountVisible ? '140px' : '150px',
                  }}
                >
                  {isAmountVisible ? 'NET BALANCE' : 'STATUS'}
                </TableCell>
                <TableCell
                  align="center"
                  sx={{
                    py: 1.6,
                    px: 2.5,
                    fontSize: '11.5px',
                    fontWeight: 700,
                    color: '#475569',
                    letterSpacing: '0.04em',
                    borderBottom: '1px solid #EEF2F6',
                    width: isSuperAdmin ? '190px' : '150px',
                  }}
                >
                  ACTIONS
                </TableCell>
              </TableRow>
            </TableHead>

            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={isAmountVisible ? 7 : 5} align="center" sx={{ py: 6 }}>
                    <CircularProgress size={32} sx={{ color: '#0B4DB7' }} />
                  </TableCell>
                </TableRow>
              ) : filteredCustomers.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={isAmountVisible ? 7 : 5} align="center" sx={{ py: 6, color: '#64748B' }}>
                    No customers found.
                  </TableCell>
                </TableRow>
              ) : (
                filteredCustomers.map((customer, index) => {
                  const isLast = index === filteredCustomers.length - 1;
                  const recordId = customer._id || customer.id || '';
                  const idDisplay = customer.idCode || `#${(index + 1).toString().padStart(4, '0')}`;
                  const avatarInitial = customer.avatarLetter || customer.name.charAt(0).toUpperCase();

                  const totalDebitNum = customer.totalDebit || 0;
                  const totalCreditNum = customer.totalCredit || 0;
                  const pendingDueNum = customer.pendingDue || 0;
                  const netBalanceNum = customer.netBalance || 0;

                  return (
                    <TableRow
                      key={recordId || index}
                      sx={{
                        transition: 'background-color 0.15s ease',
                        '&:hover': {
                          backgroundColor: '#F8FAFC',
                        },
                      }}
                    >
                      {/* ID */}
                      <TableCell
                        sx={{
                          py: 1.6,
                          px: 2.5,
                          fontSize: '13px',
                          color: '#64748B',
                          fontWeight: 600,
                          borderBottom: isLast ? 'none' : '1px solid #F1F5F9',
                        }}
                      >
                        {idDisplay}
                      </TableCell>

                      {/* Customer Name with Avatar */}
                      <TableCell
                        sx={{
                          py: 1.6,
                          px: 2.5,
                          borderBottom: isLast ? 'none' : '1px solid #F1F5F9',
                        }}
                      >
                        <Box
                          onClick={() => onSelectCustomerForParticular?.(customer.name, 'Account Details')}
                          sx={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 1.5,
                            cursor: 'pointer',
                          }}
                        >
                          <Box
                            sx={{
                              width: 34,
                              height: 34,
                              borderRadius: '50%',
                              backgroundColor: customer.avatarBg || '#DBEAFE',
                              color: customer.avatarColor || '#0B4DB7',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontSize: '13.5px',
                              fontWeight: 700,
                              flexShrink: 0,
                            }}
                          >
                            {avatarInitial}
                          </Box>
                          <Box>
                            <Typography
                              sx={{
                                fontSize: '14px',
                                fontWeight: 700,
                                color: '#0F172A',
                                letterSpacing: '-0.01em',
                                '&:hover': {
                                  color: '#0B4DB7',
                                  textDecoration: 'underline',
                                },
                              }}
                            >
                              {customer.name}
                            </Typography>
                            {customer.gst && customer.gst !== 'N/A' && (
                              <Typography sx={{ fontSize: '11px', color: '#64748B', fontWeight: 600 }}>
                                GST: {customer.gst}
                              </Typography>
                            )}
                          </Box>
                        </Box>
                      </TableCell>

                      {/* Address & Mobile */}
                      <TableCell
                        sx={{
                          py: 1.6,
                          px: 2.5,
                          fontSize: '13px',
                          color: '#334155',
                          fontWeight: 500,
                          borderBottom: isLast ? 'none' : '1px solid #F1F5F9',
                        }}
                      >
                        <Typography sx={{ fontSize: '13px', color: '#334155', fontWeight: 500, maxWidth: '220px' }}>
                          {customer.address}
                        </Typography>
                        <Typography sx={{ fontSize: '11.5px', color: '#64748B', fontWeight: 600 }}>
                          📞 {customer.mobile || 'N/A'}
                        </Typography>
                      </TableCell>

                      {/* Total Debit (Dr) - Super Admin Only */}
                      {isAmountVisible && (
                        <TableCell
                          align="right"
                          sx={{
                            py: 1.6,
                            px: 2.5,
                            fontSize: '13.5px',
                            fontWeight: 700,
                            color: '#1E293B',
                            borderBottom: isLast ? 'none' : '1px solid #F1F5F9',
                          }}
                        >
                          ₹{totalDebitNum.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </TableCell>
                      )}

                      {/* Total Credit (Cr) */}
                      {isAmountVisible && (
                        <TableCell
                          align="right"
                          sx={{
                            py: 1.6,
                            px: 2.5,
                            fontSize: '13.5px',
                            fontWeight: 700,
                            color: '#16A34A',
                            borderBottom: isLast ? 'none' : '1px solid #F1F5F9',
                          }}
                        >
                          ₹{totalCreditNum.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </TableCell>
                      )}

                      {/* Net Balance / Status */}
                      <TableCell
                        align="center"
                        sx={{
                          py: 1.6,
                          px: 2.5,
                          borderBottom: isLast ? 'none' : '1px solid #F1F5F9',
                        }}
                      >
                        {isAmountVisible ? (
                          pendingDueNum > 0 ? (
                            <Box sx={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                              <Typography sx={{ fontSize: '13.5px', fontWeight: 800, color: '#DC2626' }}>
                                ₹{pendingDueNum.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                              </Typography>
                              <Chip
                                label="Pending Due"
                                size="small"
                                sx={{
                                  height: '18px',
                                  fontSize: '10px',
                                  fontWeight: 700,
                                  backgroundColor: '#FEE2E2',
                                  color: '#DC2626',
                                  borderRadius: '4px',
                                  mt: 0.2,
                                }}
                              />
                            </Box>
                          ) : netBalanceNum > 0 ? (
                            <Box sx={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                              <Typography sx={{ fontSize: '13.5px', fontWeight: 800, color: '#0284C7' }}>
                                +₹{netBalanceNum.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                              </Typography>
                              <Chip
                                label="Advance Amt"
                                size="small"
                                sx={{
                                  height: '18px',
                                  fontSize: '10px',
                                  fontWeight: 700,
                                  backgroundColor: '#E0F2FE',
                                  color: '#0284C7',
                                  borderRadius: '4px',
                                  mt: 0.2,
                                }}
                              />
                            </Box>
                          ) : (
                            <Box sx={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                              <Typography sx={{ fontSize: '13px', fontWeight: 700, color: '#16A34A' }}>
                                ₹0.00
                              </Typography>
                              <Chip
                                label="Settled"
                                size="small"
                                sx={{
                                  height: '18px',
                                  fontSize: '10px',
                                  fontWeight: 700,
                                  backgroundColor: '#DCFCE7',
                                  color: '#16A34A',
                                  borderRadius: '4px',
                                  mt: 0.2,
                                }}
                              />
                            </Box>
                          )
                        ) : (
                          /* Amount Disabled for Admin: Show ONLY Status chip WITHOUT any amount */
                          pendingDueNum > 0 ? (
                            <Chip
                              label="Pending Due"
                              size="small"
                              sx={{
                                height: '24px',
                                fontSize: '11.5px',
                                fontWeight: 700,
                                backgroundColor: '#FEE2E2',
                                color: '#DC2626',
                                borderRadius: '6px',
                                px: 1,
                              }}
                            />
                          ) : netBalanceNum > 0 ? (
                            <Chip
                              label="Advance Amt"
                              size="small"
                              sx={{
                                height: '24px',
                                fontSize: '11.5px',
                                fontWeight: 700,
                                backgroundColor: '#E0F2FE',
                                color: '#0284C7',
                                borderRadius: '6px',
                                px: 1,
                              }}
                            />
                          ) : (
                            <Chip
                              label="Settled"
                              size="small"
                              sx={{
                                height: '24px',
                                fontSize: '11.5px',
                                fontWeight: 700,
                                backgroundColor: '#DCFCE7',
                                color: '#16A34A',
                                borderRadius: '6px',
                                px: 1,
                              }}
                            />
                          )
                        )}
                      </TableCell>

                      {/* Actions */}
                      <TableCell
                        align="center"
                        sx={{
                          py: 1.6,
                          px: 2,
                          borderBottom: isLast ? 'none' : '1px solid #F1F5F9',
                        }}
                      >
                        <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.8 }}>
                          {/* Statement Button */}
                          <Tooltip title="View Statement" arrow>
                            <IconButton
                              size="small"
                              onClick={() => onSelectCustomerForParticular?.(customer.name, 'Account Details')}
                              sx={{
                                color: '#0B4DB7',
                                backgroundColor: '#EFF6FF',
                                border: '1px solid #BFDBFE',
                                borderRadius: '6px',
                                p: 0.7,
                                '&:hover': {
                                  color: '#FFFFFF',
                                  backgroundColor: '#0B4DB7',
                                  borderColor: '#0B4DB7',
                                },
                              }}
                            >
                              <AccountBalanceWalletRoundedIcon sx={{ fontSize: 16 }} />
                            </IconButton>
                          </Tooltip>

                          {/* Record Payment Button - Super Admin Only */}
                          {isSuperAdmin && (
                            <Tooltip title="Record Payment / Credit" arrow>
                              <IconButton
                                size="small"
                                onClick={() => handleOpenPayment(customer)}
                                sx={{
                                  color: '#16A34A',
                                  backgroundColor: '#F0FDF4',
                                  border: '1px solid #BBF7D0',
                                  borderRadius: '6px',
                                  p: 0.7,
                                  '&:hover': {
                                    color: '#FFFFFF',
                                    backgroundColor: '#16A34A',
                                    borderColor: '#16A34A',
                                  },
                                }}
                              >
                                <PaymentsRoundedIcon sx={{ fontSize: 16 }} />
                              </IconButton>
                            </Tooltip>
                          )}

                          {/* Edit Customer Button */}
                          <Tooltip title="Edit Customer" arrow>
                            <IconButton
                              size="small"
                              onClick={() => handleOpenEdit(customer)}
                              sx={{
                                color: '#64748B',
                                backgroundColor: '#F8FAFC',
                                border: '1px solid #E2E8F0',
                                borderRadius: '6px',
                                p: 0.7,
                                '&:hover': {
                                  color: '#0B4DB7',
                                  backgroundColor: '#EFF6FF',
                                  borderColor: '#BFDBFE',
                                },
                              }}
                            >
                              <ModeEditOutlineRoundedIcon sx={{ fontSize: 16 }} />
                            </IconButton>
                          </Tooltip>

                          {/* Delete Customer Button */}
                          <Tooltip title="Delete Customer" arrow>
                            <IconButton
                              size="small"
                              onClick={() => handleDelete(recordId)}
                              sx={{
                                color: '#64748B',
                                backgroundColor: '#F8FAFC',
                                border: '1px solid #E2E8F0',
                                borderRadius: '6px',
                                p: 0.7,
                                '&:hover': {
                                  color: '#DC2626',
                                  backgroundColor: '#FEF2F2',
                                  borderColor: '#FECACA',
                                },
                              }}
                            >
                              <DeleteOutlineRoundedIcon sx={{ fontSize: 16 }} />
                            </IconButton>
                          </Tooltip>
                        </Box>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>

      {/* Quick Payment Modal */}
      <Dialog
        open={openPaymentModal}
        onClose={() => setOpenPaymentModal(false)}
        maxWidth="xs"
        fullWidth
        slotProps={{
          paper: {
            sx: { borderRadius: '12px', p: 1 },
          },
        }}
      >
        <DialogTitle sx={{ fontSize: '18px', fontWeight: 700, color: '#0F172A', pb: 0.5 }}>
          Record Payment / Credit
        </DialogTitle>
        <DialogContent>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, mt: 1 }}>
            {paymentCustomer && (
              <Box sx={{ p: 1.5, borderRadius: '8px', backgroundColor: '#F8FAFC', border: '1px solid #E2E8F0' }}>
                <Typography sx={{ fontSize: '12px', color: '#64748B', fontWeight: 600 }}>Customer</Typography>
                <Typography sx={{ fontSize: '15px', fontWeight: 800, color: '#0F172A' }}>
                  {paymentCustomer.name}
                </Typography>
              </Box>
            )}

            <Box>
              <Typography sx={{ fontSize: '13px', fontWeight: 600, color: '#475569', mb: 0.5 }}>
                Credit Amount (₹) *
              </Typography>
              <TextField
                fullWidth
                size="small"
                type="number"
                placeholder="Enter amount"
                value={paymentForm.creditAmount}
                onChange={(e) => setPaymentForm({ ...paymentForm, creditAmount: e.target.value })}
                slotProps={{
                  input: { sx: { fontSize: '14px', fontWeight: 700, borderRadius: '6px' } },
                }}
              />
            </Box>

            <Box>
              <Typography sx={{ fontSize: '13px', fontWeight: 600, color: '#475569', mb: 0.5 }}>
                Company / Account
              </Typography>
              <Autocomplete
                fullWidth
                size="small"
                autoHighlight
                options={companies.length > 0 ? companies.map((c) => c.name) : ['General']}
                value={paymentForm.companyName || null}
                onChange={(_, val) => setPaymentForm({ ...paymentForm, companyName: val || '' })}
                renderInput={(params) => (
                  <TextField
                    {...params}
                    placeholder="Select company..."
                    sx={{
                      backgroundColor: '#FFFFFF',
                      borderRadius: '6px',
                    }}
                  />
                )}
              />
            </Box>

            <Box>
              <Typography sx={{ fontSize: '13px', fontWeight: 600, color: '#475569', mb: 0.5 }}>
                Payment Date
              </Typography>
              <DatePickerField
                value={paymentForm.date}
                onChange={(val) => setPaymentForm({ ...paymentForm, date: val })}
                placeholder="DD-MM-YYYY"
              />
            </Box>
          </Box>
        </DialogContent>
        <DialogActions sx={{ p: 2, pt: 1 }}>
          <Button onClick={() => setOpenPaymentModal(false)} sx={{ color: '#64748B', fontWeight: 600, textTransform: 'none' }}>
            Cancel
          </Button>
          <Button
            variant="contained"
            disableElevation
            onClick={handleSavePayment}
            disabled={paymentLoading}
            sx={{
              backgroundColor: '#16A34A',
              color: '#FFFFFF',
              fontWeight: 700,
              textTransform: 'none',
              px: 2.5,
              borderRadius: '6px',
              '&:hover': { backgroundColor: '#15803D' },
            }}
          >
            {paymentLoading ? 'Saving...' : 'Record Credit'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Edit Customer Dialog Modal */}
      <Dialog
        open={openEditModal}
        onClose={() => setOpenEditModal(false)}
        maxWidth="sm"
        fullWidth
        slotProps={{
          paper: {
            sx: {
              borderRadius: '12px',
              p: 1,
            },
          },
        }}
      >
        <DialogTitle sx={{ fontSize: '18px', fontWeight: 700, color: '#0F172A', pb: 1 }}>
          Edit Customer Details
        </DialogTitle>
        <DialogContent>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, mt: 1 }}>
            <Box>
              <Typography sx={{ fontSize: '13px', fontWeight: 600, color: '#475569', mb: 0.5 }}>
                Full Name / Business Name *
              </Typography>
              <TextField
                fullWidth
                size="small"
                value={editFormData.name}
                onChange={(e) => setEditFormData({ ...editFormData, name: e.target.value })}
                slotProps={{
                  input: { sx: { fontSize: '13.5px', fontWeight: 500, borderRadius: '6px' } },
                }}
              />
            </Box>

            <Box>
              <Typography sx={{ fontSize: '13px', fontWeight: 600, color: '#475569', mb: 0.5 }}>
                Mobile Number
              </Typography>
              <TextField
                fullWidth
                size="small"
                placeholder="10-digit mobile number"
                value={editFormData.mobile}
                onChange={(e) => setEditFormData({ ...editFormData, mobile: sanitizeMobileInput(e.target.value) })}
                slotProps={{
                  htmlInput: { inputMode: 'numeric', maxLength: 10 },
                  input: { sx: { fontSize: '13.5px', fontWeight: 500, borderRadius: '6px' } },
                }}
              />
            </Box>

            <Box>
              <Typography sx={{ fontSize: '13px', fontWeight: 600, color: '#475569', mb: 0.5 }}>
                Aadhar Number
              </Typography>
              <TextField
                fullWidth
                size="small"
                value={editFormData.aadhar}
                onChange={(e) => setEditFormData({ ...editFormData, aadhar: e.target.value })}
                slotProps={{
                  input: { sx: { fontSize: '13.5px', fontWeight: 500, borderRadius: '6px' } },
                }}
              />
            </Box>

            <Box>
              <Typography sx={{ fontSize: '13px', fontWeight: 600, color: '#475569', mb: 0.5 }}>
                GSTIN / Tax ID
              </Typography>
              <TextField
                fullWidth
                size="small"
                value={editFormData.gst}
                onChange={(e) => setEditFormData({ ...editFormData, gst: e.target.value })}
                slotProps={{
                  input: { sx: { fontSize: '13.5px', fontWeight: 500, borderRadius: '6px' } },
                }}
              />
            </Box>

            <Box>
              <Typography sx={{ fontSize: '13px', fontWeight: 600, color: '#475569', mb: 0.5 }}>
                State
              </Typography>
              <Autocomplete
                fullWidth
                size="small"
                autoHighlight
                openOnFocus
                options={INDIAN_STATES}
                value={editFormData.state || null}
                onChange={(_e, val) => setEditFormData({ ...editFormData, state: val || '' })}
                onInputChange={(_e, val, reason) => {
                  if (reason === 'input' || reason === 'clear') {
                    setEditFormData({ ...editFormData, state: val || '' });
                  }
                }}
                renderInput={(params) => (
                  <TextField
                    {...params}
                    placeholder="Select or search state..."
                    sx={{
                      '& .MuiOutlinedInput-root': {
                        fontSize: '13.5px',
                        fontWeight: 500,
                        borderRadius: '6px',
                      },
                    }}
                  />
                )}
              />
            </Box>

            <Box>
              <Typography sx={{ fontSize: '13px', fontWeight: 600, color: '#475569', mb: 0.5 }}>
                Delivery Address
              </Typography>
              <TextField
                fullWidth
                size="small"
                value={editFormData.address}
                onChange={(e) => setEditFormData({ ...editFormData, address: e.target.value })}
                slotProps={{
                  input: { sx: { fontSize: '13.5px', fontWeight: 500, borderRadius: '6px' } },
                }}
              />
            </Box>
          </Box>
        </DialogContent>
        <DialogActions sx={{ p: 2, pt: 1 }}>
          <Button
            onClick={() => setOpenEditModal(false)}
            sx={{ color: '#64748B', fontWeight: 600, textTransform: 'none' }}
          >
            Cancel
          </Button>
          <Button
            variant="contained"
            disableElevation
            onClick={handleSaveEdit}
            disabled={editLoading}
            sx={{
              backgroundColor: '#0B4DB7',
              color: '#FFFFFF',
              fontWeight: 700,
              textTransform: 'none',
              px: 2.5,
              borderRadius: '6px',
              '&:hover': { backgroundColor: '#083B8D' },
            }}
          >
            {editLoading ? 'Saving...' : 'Save Changes'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Date Range Filter Print Modal */}
      <DateRangePrintModal
        open={openDatePrintModal}
        onClose={() => setOpenDatePrintModal(false)}
        title="Print Customers Directory & Balances"
        subtitle="Select transaction date range to filter customer records for A4 print."
        items={filteredCustomers}
        getDateFromItem={(c) => (c as any).lastTransactionDate || ''}
        onConfirmPrint={(itemsToPrint, rangeText) => {
          printCustomerListDirectly(
            itemsToPrint,
            'CUSTOMERS DIRECTORY & BALANCES MASTER LIST',
            rangeText
          );
        }}
      />
    </Box>
  );
};
