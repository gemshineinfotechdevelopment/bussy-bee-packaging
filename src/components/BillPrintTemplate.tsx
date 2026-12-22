import React from 'react';
import { formatStateName } from '../utils/billFormatters';
import bussyBeeLogo from '../assets/bussy-bee-logo.jpg';

export interface BillPrintProduct {
  particular: string;
  hsn?: string;
  quantity: string | number;
  rate: string | number;
  pktUnit: string | number;
  amount: string | number;
}

export interface BillPrintData {
  id?: string;
  _id?: string;
  billNo: string;
  date: string;
  customerName: string;
  customerAddress?: string;
  customerState?: string;
  customerPhone?: string;
  customerGst?: string;
  customerMobile?: string;
  traderName?: string;
  traderAddress?: string;
  traderGst?: string;
  traderPhone?: string;
  companyName: string;
  companyAddress?: string;
  companyGst?: string;
  companyPhone?: string;
  preparedBy?: string;
  phone?: string;
  email?: string;
  website?: string;
  transport?: string;
  lrNo?: string;
  caseCount?: string | number;
  products: BillPrintProduct[];
  amount?: string | number;
  discount?: string | number;
  packing?: string | number;
  tax?: string | number;
  total?: string | number;
  pdfData?: string;
  pdfUrl?: string;
  pdfName?: string;
}

interface BillPrintTemplateProps {
  bill: BillPrintData;
  onUpdateTraderInfo?: (info: { traderName: string; traderAddress: string; traderGst: string; traderPhone?: string }) => void;
}

export const BillPrintTemplate: React.FC<BillPrintTemplateProps> = ({ bill, onUpdateTraderInfo }) => {
  const [traderName, setTraderName] = React.useState<string>(() => {
    return bill.companyName && bill.companyName !== 'BUSSY BEE'
      ? bill.companyName
      : (bill.traderName && bill.traderName !== 'BUSSY BEE'
        ? bill.traderName
        : (localStorage.getItem('bussy_bee_company_name') || 'Sri Shanmuga Traders'));
  });
  const [traderAddress, setTraderAddress] = React.useState<string>(() => {
    return bill.traderAddress || bill.companyAddress || localStorage.getItem('bussy_bee_company_address') || '352, Amman Kovil Patti Middle Street, Sivakasi - 626123';
  });
  const [traderGst, setTraderGst] = React.useState<string>(() => {
    return bill.traderGst || bill.companyGst || localStorage.getItem('bussy_bee_company_gst') || '33BUMPR9147N1ZQ';
  });
  const [traderState, setTraderState] = React.useState<string>(() => {
    return localStorage.getItem('bussy_bee_company_state') || 'Tamil Nadu';
  });
  const [traderPhone] = React.useState<string>(() => {
    return bill.traderPhone || bill.companyPhone || localStorage.getItem('bussy_bee_company_phone') || '';
  });

  const billTraderKey = `${bill.billNo ?? ''}|${bill.traderName ?? ''}|${bill.companyName ?? ''}|${bill.traderAddress ?? ''}|${bill.companyAddress ?? ''}|${bill.traderGst ?? ''}|${bill.companyGst ?? ''}`;
  const [prevBillTraderKey, setPrevBillTraderKey] = React.useState(billTraderKey);
  if (billTraderKey !== prevBillTraderKey) {
    setPrevBillTraderKey(billTraderKey);
    const savedName = localStorage.getItem('bussy_bee_company_name');
    const savedAddr = localStorage.getItem('bussy_bee_company_address');
    const savedGst = localStorage.getItem('bussy_bee_company_gst');
    const savedState = localStorage.getItem('bussy_bee_company_state');

    setTraderName(
      bill.companyName && bill.companyName !== 'BUSSY BEE'
        ? bill.companyName
        : (bill.traderName && bill.traderName !== 'BUSSY BEE'
          ? bill.traderName
          : (savedName || 'Sri Shanmuga Traders'))
    );
    setTraderAddress(bill.traderAddress || bill.companyAddress || savedAddr || '352, Amman Kovil Patti Middle Street, Sivakasi - 626123');
    setTraderGst(bill.traderGst || bill.companyGst || savedGst || '33BUMPR9147N1ZQ');
    setTraderState(savedState || 'Tamil Nadu');
  }

  const handleNameChange = (val: string) => {
    setTraderName(val);
    onUpdateTraderInfo?.({ traderName: val, traderAddress, traderGst, traderPhone });
  };
  const handleAddrChange = (val: string) => {
    setTraderAddress(val);
    onUpdateTraderInfo?.({ traderName, traderAddress: val, traderGst, traderPhone });
  };

  // Calculate Subtotal from Products or bill.amount
  const prodSubtotal = (bill.products || []).reduce((acc, p) => {
    const amt = parseFloat(String(p.amount).replace(/,/g, '')) || 0;
    return acc + amt;
  }, 0);
  const subtotal = prodSubtotal > 0 ? prodSubtotal : (parseFloat(String(bill.amount || bill.total || '0').replace(/,/g, '')) || 0);

  // Discount calculation
  const rawDiscStr = String(bill.discount ?? '').trim();
  const cleanDisc = rawDiscStr.replace(/[^0-9.]/g, '');
  const discNum = parseFloat(cleanDisc) || 0;
  let discountAmt = 0;
  let discountLabel = 'Discount';
  if (discNum > 0) {
    const isDiscFlat = rawDiscStr.startsWith('₹') || rawDiscStr.toLowerCase().includes('rs');
    if (rawDiscStr.includes('%') || (!isDiscFlat && discNum <= 100)) {
      discountAmt = (subtotal * discNum) / 100;
      discountLabel = `Discount (${cleanDisc}%)`;
    } else {
      discountAmt = discNum;
      discountLabel = `Discount (₹${discNum.toLocaleString('en-IN')})`;
    }
  }

  // Packing calculation
  const rawPackStr = String(bill.packing ?? '').trim();
  const cleanPack = rawPackStr.replace(/[^0-9.]/g, '');
  const packNum = parseFloat(cleanPack) || 0;
  let packingAmt = 0;
  let packingLabel = 'Packing Charges';
  if (packNum > 0) {
    const baseAfterDiscount = Math.max(0, subtotal - discountAmt);
    const isPackFlat = rawPackStr.startsWith('₹') || rawPackStr.toLowerCase().includes('rs');
    if (rawPackStr.includes('%') || (!isPackFlat && packNum <= 100)) {
      packingAmt = (baseAfterDiscount * packNum) / 100;
      packingLabel = `Packing Charges (${cleanPack}%)`;
    } else {
      packingAmt = packNum;
      packingLabel = `Packing Charges (₹${packNum.toLocaleString('en-IN')})`;
    }
  }

  // Tax calculation
  const rawTaxStr = String(bill.tax ?? '').trim();
  const cleanTax = rawTaxStr.replace(/[^0-9.]/g, '');
  const taxNum = parseFloat(cleanTax) || 0;
  let taxAmt = 0;
  if (taxNum > 0) {
    taxAmt = taxNum;
  }

  // Grand Total calculation with standard mathematical round-off (.5 & above rounds up (+1), below .5 rounds down)
  const calculatedTotal = Math.max(0, subtotal - discountAmt + packingAmt + taxAmt);
  const roundedTotalNum = Math.round(calculatedTotal);
  const roundOffDiff = roundedTotalNum - calculatedTotal;
  const formattedSubtotal = subtotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const formattedTax = taxAmt.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const formattedTotal = roundedTotalNum.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const totalQuantity = (bill.products || []).reduce((acc, p) => {
    const q = parseFloat(String(p.quantity).replace(/,/g, '')) || 0;
    return acc + q;
  }, 0);
  const primaryUnit = (bill.products && bill.products.length > 0 && bill.products[0].pktUnit && bill.products[0].pktUnit !== '-')
    ? bill.products[0].pktUnit
    : 'nos';

  const computedCases = bill.caseCount !== undefined && bill.caseCount !== ''
    ? bill.caseCount
    : (bill.products || []).reduce((acc, p) => acc + (parseFloat(String(p.quantity)) || 0), 0);

  const custAddr = bill.customerAddress && bill.customerAddress.trim() ? bill.customerAddress.trim() : '-';

  // Formatted bill number for invoice (e.g. 109 or #109)
  const displayBillNo = bill.billNo || '-';

  const fontStack =
    '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
  const cellStyle: React.CSSProperties = {
    border: '1px solid #CBD5E1',
    padding: '8px 8px',
    fontSize: '11px',
    color: '#0F172A',
    backgroundColor: '#FFFFFF',
    verticalAlign: 'middle',
    fontVariantNumeric: 'tabular-nums',
  };
  const thStyle: React.CSSProperties = {
    border: '1px solid #CBD5E1',
    borderBottom: '1.5px solid #94A3B8',
    padding: '8px 8px',
    fontSize: '10px',
    fontWeight: 600,
    color: '#475569',
    backgroundColor: '#F8FAFC',
    textTransform: 'uppercase',
    letterSpacing: '0.05em',
    verticalAlign: 'middle',
  };

  return (
    <div
      className="bussybee-bill-container"
      style={{
        width: '100%',
        maxWidth: '820px',
        margin: '0 auto',
        padding: '24px 26px',
        backgroundColor: '#FFFFFF',
        color: '#0F172A',
        fontFamily: fontStack,
        boxSizing: 'border-box',
        fontSize: '11.5px',
        lineHeight: 1.4,
      }}
    >
      {/* Top Header */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-end',
          borderBottom: '1.5px solid #0F172A',
          paddingBottom: '12px',
          marginBottom: '14px',
          gap: '16px',
        }}
      >
        <div style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: '12px' }}>
          <img
            src={bussyBeeLogo}
            alt="Bussy Bee Logo"
            style={{ width: '48px', height: '60px', objectFit: 'contain', flexShrink: 0 }}
          />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: '10px', fontWeight: 600, color: '#64748B', letterSpacing: '0.1em', textTransform: 'uppercase' }}>
              BUSSY BEE
            </div>
            <input
              type="text"
              value={traderName}
              onChange={(e) => handleNameChange(e.target.value)}
              placeholder="Company Name"
              title="Company Name"
              style={{
                fontSize: '18px',
                fontWeight: 700,
                color: '#0F172A',
                margin: '2px 0 3px 0',
                border: 'none',
                backgroundColor: 'transparent',
                outline: 'none',
                width: '100%',
                fontFamily: 'inherit',
                padding: 0,
                letterSpacing: '-0.01em',
              }}
            />
            <input
              type="text"
              value={traderAddress}
              onChange={(e) => handleAddrChange(e.target.value)}
              placeholder="Address"
              title="Address"
              style={{
                fontSize: '11px',
                color: '#475569',
                border: 'none',
                backgroundColor: 'transparent',
                outline: 'none',
                width: '100%',
                fontFamily: 'inherit',
                padding: 0,
              }}
            />
            {traderState && (
              <div style={{ fontSize: '11px', color: '#64748B', marginTop: '2px' }}>
                {formatStateName(traderState)}
              </div>
            )}
          </div>
        </div>

        <div style={{ textAlign: 'right', flexShrink: 0 }}>
          <div style={{ fontSize: '10px', fontWeight: 600, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.1em' }}>
            Particular Summary
          </div>
          <div style={{ fontSize: '16px', fontWeight: 700, color: '#0F172A', marginTop: '3px', fontVariantNumeric: 'tabular-nums' }}>
            #{displayBillNo}
          </div>
          <div style={{ fontSize: '11px', color: '#475569', marginTop: '2px', fontVariantNumeric: 'tabular-nums' }}>
            Date: {bill.date || '-'}
          </div>
        </div>
      </div>

      {/* Customer & Dispatch Info Bar */}
      <div style={{ display: 'flex', gap: '12px', marginBottom: '14px' }}>
        <div
          style={{
            flex: 1.15,
            border: '1px solid #CBD5E1',
            borderRadius: '8px',
            padding: '10px 12px',
            backgroundColor: '#FFFFFF',
          }}
        >
          <div style={{ fontSize: '9px', fontWeight: 600, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: '4px' }}>
            Customer
          </div>
          <div style={{ fontSize: '13px', fontWeight: 700, color: '#0F172A' }}>
            {bill.customerName || '-'}
          </div>
          {custAddr && custAddr !== '-' && (
            <div style={{ fontSize: '11px', color: '#475569', marginTop: '3px', lineHeight: 1.35 }}>
              {custAddr}
            </div>
          )}
          {bill.customerState && formatStateName(bill.customerState) !== '-' && (
            <div style={{ fontSize: '11px', color: '#64748B', marginTop: '2px' }}>
              {formatStateName(bill.customerState)}
            </div>
          )}
        </div>

        <div
          style={{
            flex: 1,
            border: '1px solid #CBD5E1',
            borderRadius: '8px',
            padding: '10px 12px',
            backgroundColor: '#FFFFFF',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ fontSize: '9px', fontWeight: 600, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: '6px' }}>
            Dispatch Details
          </div>
          <div style={{ display: 'flex', gap: '10px' }}>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: '9.5px', color: '#64748B' }}>Transport</div>
              <div style={{ fontSize: '11.5px', fontWeight: 600, color: '#0F172A', marginTop: '2px', wordBreak: 'break-word' }}>
                {bill.transport && bill.transport !== '-' ? bill.transport : '-'}
              </div>
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: '9.5px', color: '#64748B' }}>LR No.</div>
              <div style={{ fontSize: '11.5px', fontWeight: 600, color: '#0F172A', marginTop: '2px', wordBreak: 'break-word' }}>
                {bill.lrNo && bill.lrNo !== '-' ? bill.lrNo : '-'}
              </div>
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: '9.5px', color: '#64748B' }}>Bundles Qty</div>
              <div style={{ fontSize: '11.5px', fontWeight: 600, color: '#0F172A', marginTop: '2px', fontVariantNumeric: 'tabular-nums' }}>
                {computedCases ? `${computedCases} bundles` : '-'}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Items Table */}
      <table
        style={{
          width: '100%',
          tableLayout: 'fixed',
          borderCollapse: 'collapse',
          border: '1px solid #94A3B8',
          marginBottom: '14px',
          fontSize: '11px',
          backgroundColor: '#FFFFFF',
        }}
      >
        <thead>
          <tr>
            <th style={{ ...thStyle, width: '6%', textAlign: 'center' }}>#</th>
            <th style={{ ...thStyle, width: '44%', textAlign: 'left' }}>Particular / Item</th>
            <th style={{ ...thStyle, width: '16%', textAlign: 'right' }}>Quantity</th>
            <th style={{ ...thStyle, width: '12%', textAlign: 'right' }}>Rate</th>
            <th style={{ ...thStyle, width: '9%', textAlign: 'center' }}>Unit</th>
            <th style={{ ...thStyle, width: '13%', textAlign: 'right' }}>Amount</th>
          </tr>
        </thead>
        <tbody>
          {(bill.products || []).length === 0 ? (
            <tr>
              <td colSpan={6} style={{ ...cellStyle, textAlign: 'center', padding: '18px', color: '#64748B' }}>
                No items added.
              </td>
            </tr>
          ) : (
            (bill.products || []).map((item, idx) => {
              const numAmt = parseFloat(String(item.amount).replace(/,/g, '')) || 0;
              const unit = item.pktUnit && item.pktUnit !== '-' ? item.pktUnit : 'nos';
              return (
                <tr key={idx}>
                  <td style={{ ...cellStyle, textAlign: 'center', color: '#64748B' }}>{idx + 1}</td>
                  <td style={{ ...cellStyle, fontWeight: 600 }}>{item.particular || '-'}</td>
                  <td style={{ ...cellStyle, textAlign: 'right' }}>{item.quantity ? `${item.quantity} ${unit}` : '-'}</td>
                  <td style={{ ...cellStyle, textAlign: 'right', color: '#334155' }}>
                    {(parseFloat(String(item.rate)) || 0).toFixed(2)}
                  </td>
                  <td style={{ ...cellStyle, textAlign: 'center', color: '#475569' }}>{unit}</td>
                  <td style={{ ...cellStyle, textAlign: 'right', fontWeight: 600 }}>
                    {numAmt.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>

      {/* Bottom Summary Card */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '16px' }}>
        <div style={{ fontSize: '11px', color: '#64748B', paddingTop: '4px' }}>
          Total Items: <span style={{ color: '#0F172A', fontWeight: 600 }}>{(bill.products || []).length}</span>
          <span style={{ margin: '0 8px' }}>·</span>
          Total Qty: <span style={{ color: '#0F172A', fontWeight: 600 }}>{totalQuantity} {primaryUnit}</span>
        </div>

        <div
          style={{
            width: '290px',
            border: '1px solid #94A3B8',
            borderRadius: '8px',
            overflow: 'hidden',
            backgroundColor: '#FFFFFF',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', padding: '7px 12px', borderBottom: '1px solid #E2E8F0', fontSize: '11.5px' }}>
            <span style={{ color: '#475569' }}>Product Amount</span>
            <span style={{ fontWeight: 600, color: '#0F172A', fontVariantNumeric: 'tabular-nums' }}>₹ {formattedSubtotal}</span>
          </div>
          {discountAmt > 0 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 12px', borderBottom: '1px solid #E2E8F0', fontSize: '11.5px' }}>
              <span style={{ color: '#475569' }}>{discountLabel}</span>
              <span style={{ fontWeight: 600, color: '#0F172A', fontVariantNumeric: 'tabular-nums' }}>
                -₹ {discountAmt.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            </div>
          )}
          {packingAmt > 0 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 12px', borderBottom: '1px solid #E2E8F0', fontSize: '11.5px' }}>
              <span style={{ color: '#475569' }}>{packingLabel}</span>
              <span style={{ fontWeight: 600, color: '#0F172A', fontVariantNumeric: 'tabular-nums' }}>
                ₹ {packingAmt.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            </div>
          )}
          <div style={{ display: 'flex', justifyContent: 'space-between', padding: '7px 12px', borderBottom: '1px solid #CBD5E1', fontSize: '11.5px' }}>
            <span style={{ color: '#475569' }}>Tax</span>
            <span style={{ fontWeight: 600, color: '#0F172A', fontVariantNumeric: 'tabular-nums' }}>₹ {formattedTax}</span>
          </div>
          {Math.abs(roundOffDiff) > 0.001 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 12px', borderBottom: '1px solid #CBD5E1', fontSize: '11.5px' }}>
              <span style={{ color: '#475569' }}>Round Off</span>
              <span style={{ fontWeight: 600, color: '#0F172A', fontVariantNumeric: 'tabular-nums' }}>
                {roundOffDiff >= 0 ? `+₹ ${roundOffDiff.toFixed(2)}` : `-₹ ${Math.abs(roundOffDiff).toFixed(2)}`}
              </span>
            </div>
          )}
          <div style={{ display: 'flex', justifyContent: 'space-between', padding: '9px 12px', backgroundColor: '#F8FAFC', fontSize: '13px' }}>
            <span style={{ fontWeight: 700, color: '#0F172A' }}>Grand Total</span>
            <span style={{ fontWeight: 700, color: '#0F172A', fontVariantNumeric: 'tabular-nums' }}>₹ {formattedTotal}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
