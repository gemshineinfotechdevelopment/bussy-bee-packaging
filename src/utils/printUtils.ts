import type { BillPrintData } from '../components/BillPrintTemplate';
import { numberToWords, formatStateName } from './billFormatters';

/**
 * Robust date parser supporting DD-MM-YYYY, YYYY-MM-DD, DD/MM/YYYY, ISO, etc.
 */
export const parseDateToTimestamp = (dateStr: string): number => {
  if (!dateStr || typeof dateStr !== 'string') return 0;
  const clean = dateStr.trim();

  // Format: DD-MM-YYYY or DD/MM/YYYY
  const dmyMatch = clean.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (dmyMatch) {
    const day = parseInt(dmyMatch[1], 10);
    const month = parseInt(dmyMatch[2], 10) - 1;
    const year = parseInt(dmyMatch[3], 10);
    return new Date(year, month, day).getTime();
  }

  // Format: YYYY-MM-DD or YYYY/MM/DD
  const ymdMatch = clean.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (ymdMatch) {
    const year = parseInt(ymdMatch[1], 10);
    const month = parseInt(ymdMatch[2], 10) - 1;
    const day = parseInt(ymdMatch[3], 10);
    return new Date(year, month, day).getTime();
  }

  const parsed = Date.parse(clean);
  return isNaN(parsed) ? 0 : parsed;
};

/**
 * Checks whether an item's date falls within [fromDate, toDate]
 */
export const isDateInRange = (dateStr: string, fromDateStr: string, toDateStr: string): boolean => {
  if (!fromDateStr && !toDateStr) return true;
  const itemTime = parseDateToTimestamp(dateStr);
  if (!itemTime) return true;

  if (fromDateStr) {
    const fromTime = parseDateToTimestamp(fromDateStr);
    if (fromTime && itemTime < fromTime) return false;
  }

  if (toDateStr) {
    const toTime = parseDateToTimestamp(toDateStr);
    // Include the full day until 23:59:59
    if (toTime && itemTime > toTime + (24 * 60 * 60 * 1000 - 1)) return false;
  }

  return true;
};

export const generateBillHtml = (bill: BillPrintData): string => {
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
  let discountLabel = 'Discount Amount';
  if (discNum > 0) {
    const isDiscFlat = rawDiscStr.startsWith('₹') || rawDiscStr.toLowerCase().includes('rs');
    if (rawDiscStr.includes('%') || (!isDiscFlat && discNum <= 100)) {
      discountAmt = (subtotal * discNum) / 100;
      discountLabel = `Discount (${cleanDisc}%)`;
    } else {
      discountAmt = discNum;
      discountLabel = `Discount (₹${discNum.toLocaleString('en-IN')})`;
    }
  } else {
    discountLabel = 'Discount Amount';
  }

  const baseAfterDiscount = Math.max(0, subtotal - discountAmt);

  // Packing calculation (Calculated from reduced amount after discount or flat)
  const rawPackStr = String(bill.packing ?? '').trim();
  const cleanPack = rawPackStr.replace(/[^0-9.]/g, '');
  const packNum = parseFloat(cleanPack) || 0;
  let packingAmt = 0;
  let packingLabel = 'Packing Charges';
  if (packNum > 0) {
    const isPackFlat = rawPackStr.startsWith('₹') || rawPackStr.toLowerCase().includes('rs');
    if (rawPackStr.includes('%') || (!isPackFlat && packNum <= 100)) {
      packingAmt = (baseAfterDiscount * packNum) / 100;
      packingLabel = `Packing (${cleanPack}%)`;
    } else {
      packingAmt = packNum;
      packingLabel = `Packing (₹${packNum.toLocaleString('en-IN')})`;
    }
  } else {
    packingLabel = 'Packing Charges';
  }

  // Tax calculation (Manual flat amount)
  const rawTaxStr = String(bill.tax ?? '').trim().replace(/[^0-9.]/g, '');
  const taxNum = parseFloat(rawTaxStr) || 0;
  let taxAmt = 0;
  if (taxNum > 0) {
    taxAmt = taxNum;
  }

  // Grand Total calculation with mathematical Round Off (.5 & above rounds up (+1), below .5 rounds down)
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

  const custAddr = bill.customerAddress && bill.customerAddress.trim() ? bill.customerAddress.trim() : '';

  const fromCompanyName = (
    bill.companyName && bill.companyName !== 'BUSSY BEE'
      ? bill.companyName
      : (bill.traderName && bill.traderName !== 'BUSSY BEE'
        ? bill.traderName
        : (typeof window !== 'undefined' ? localStorage.getItem('bussy_bee_company_name') : null) || 'Sri Shanmuga Traders')
  ).trim();
  const fromAddress = (
    bill.traderAddress ||
    bill.companyAddress ||
    (typeof window !== 'undefined' ? localStorage.getItem('bussy_bee_company_address') : null) ||
    '352, Amman Kovil Patti Middle Street, Sivakasi - 626123'
  ).trim();
  const fromState = (typeof window !== 'undefined' ? localStorage.getItem('bussy_bee_company_state') : null) || 'Tamil Nadu';

  const displayBillNo = bill.billNo || '-';

  const productRowsHtml = (bill.products || []).length === 0
    ? `
      <tr>
        <td style="border-right: 1px solid #000000; text-align: center; padding: 6px;">1</td>
        <td style="border-right: 1px solid #000000; padding: 6px 8px;">-</td>
        <td style="border-right: 1px solid #000000; text-align: center; padding: 6px;">4819</td>
        <td style="border-right: 1px solid #000000; text-align: right; padding: 6px;">0 nos</td>
        <td style="border-right: 1px solid #000000; text-align: right; padding: 6px;">0.00</td>
        <td style="border-right: 1px solid #000000; text-align: center; padding: 6px;">nos</td>
        <td style="text-align: right; padding: 6px 8px;">0.00</td>
      </tr>
    `
    : (bill.products || []).map((item, idx) => {
        const numAmt = parseFloat(String(item.amount).replace(/,/g, '')) || 0;
        const unit = item.pktUnit && item.pktUnit !== '-' ? item.pktUnit : 'nos';
        return `
          <tr>
            <td style="border-right: 1px solid #000000; text-align: center; padding: 6px 2px; vertical-align: top;">${idx + 1}</td>
            <td style="border-right: 1px solid #000000; padding: 6px 8px; vertical-align: top;">
              <div style="font-weight: bold; text-transform: uppercase; font-size: 12px;">${item.particular || '-'}</div>
            </td>
            <td style="border-right: 1px solid #000000; text-align: center; padding: 6px 4px; vertical-align: top;">${item.hsn && item.hsn.trim() !== '' ? item.hsn.trim() : '4819'}</td>
            <td style="border-right: 1px solid #000000; text-align: right; padding: 6px 6px; vertical-align: top; font-weight: bold;">${item.quantity ? `${item.quantity} ${unit}` : '-'}</td>
            <td style="border-right: 1px solid #000000; text-align: right; padding: 6px 6px; vertical-align: top;">
              <div>${(parseFloat(String(item.rate)) || 0).toFixed(2)}</div>
            </td>
            <td style="border-right: 1px solid #000000; text-align: center; padding: 6px 4px; vertical-align: top;">
              <div>${unit}</div>
            </td>
            <td style="text-align: right; padding: 6px 8px; vertical-align: top; font-weight: bold;">
              <div>${numAmt.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
            </td>
          </tr>
        `;
      }).join('');

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Bill #${bill.billNo || ''} - ${fromCompanyName}</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 0;
    }
    @media print {
      body {
        padding: 1cm;
      }
    }
    *, *:before, *:after {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }
    html, body {
      width: 100%;
      height: 100%;
      background: #FFFFFF;
      color: #000000;
      font-family: Arial, Helvetica, sans-serif;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
      font-size: 11.5px;
      line-height: 1.3;
    }
    .bill-wrapper {
      width: 100%;
      min-height: 274mm;
      margin: 0 auto;
      border: 1.5px solid #000000;
      background: #FFFFFF;
      display: flex;
      flex-direction: column;
    }
    .grid-2col {
      display: flex;
      border-bottom: 1px solid #000000;
      flex-shrink: 0;
    }
    .grid-left {
      width: 50%;
      border-right: 1px solid #000000;
      display: flex;
      flex-direction: column;
    }
    .grid-right {
      width: 50%;
    }
    .meta-table {
      width: 100%;
      border-collapse: collapse;
      height: 100%;
      font-size: 11px;
    }
    .meta-table td {
      border-bottom: 1px solid #000000;
      padding: 4px 6px;
      vertical-align: top;
    }
    .meta-table .col-right-border {
      border-right: 1px solid #000000;
      width: 50%;
    }
    .meta-label {
      font-size: 10px;
      color: #444444;
    }
    .meta-val {
      font-weight: bold;
      font-size: 11.5px;
      margin-top: 1px;
    }
    .party-cell {
      border-top: 1px solid #000000;
      padding: 6px 10px;
      min-height: 68px;
    }
    .goods-section {
      flex: 1 0 auto;
      display: flex;
      flex-direction: column;
      width: 100%;
    }
    .prod-table {
      width: 100%;
      table-layout: fixed;
      border-collapse: separate;
      border-spacing: 0;
      font-size: 11.5px;
    }
    .prod-table th {
      border-bottom: 1px solid #000000;
      font-size: 11px;
      font-weight: bold;
      padding: 5px 6px;
    }
    .prod-table td {
      padding: 6px;
    }
    .goods-spacer {
      flex: 1 0 auto;
      display: flex;
      width: 100%;
      min-height: 24px;
    }
    .gst-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 11px;
      border-bottom: 1px solid #000000;
    }
    .gst-table th {
      border-bottom: 1px solid #000000;
      padding: 4px;
      font-size: 10px;
    }
    .gst-table td {
      padding: 4px 6px;
    }
  </style>
</head>
<body>
  <div class="bill-wrapper">
    <!-- Header Grid -->
    <div class="grid-2col">
      <!-- Left Column: Company Info & Buyer -->
      <div class="grid-left">
        <!-- Company Info -->
        <div style="padding: 8px 10px; display: flex; gap: 8px; align-items: flex-start;">
          <div style="flex-shrink: 0; margin-top: 2px;">
            <svg width="40" height="40" viewBox="0 0 100 100" style="border: 1.5px solid #000000; border-radius: 50%;">
              <circle cx="50" cy="50" r="46" fill="none" stroke="#000000" stroke-width="2" />
              <path d="M50 18 L55 35 L73 35 L59 46 L64 63 L50 52 L36 63 L41 46 L27 35 L45 35 Z" fill="#000000" />
            </svg>
          </div>
          <div style="flex: 1;">
            <div style="font-size: 14px; font-weight: bold; margin-bottom: 2px;">${fromCompanyName}</div>
            <div style="font-size: 11px; margin-bottom: 2px;">${fromAddress}</div>
            <div style="font-size: 11px;"><span style="font-weight: bold;">State Name : </span><span>${formatStateName(fromState)}</span></div>
          </div>
        </div>

        <!-- Consignee (Ship to) -->
        <div class="party-cell">
          <div style="font-size: 10.5px; color: #444444; margin-bottom: 2px;">Consignee (Ship to)</div>
          <div style="font-size: 12px; font-weight: bold; text-transform: uppercase;">${bill.customerName || '-'}</div>
          <div style="font-size: 11px; text-transform: uppercase; line-height: 1.25;">${custAddr}</div>
          <div style="font-size: 11px; margin-top: 2px;">
            <span style="font-weight: bold;">State Name</span> : ${formatStateName(bill.customerState)}
          </div>
        </div>

        <!-- Buyer (Bill to) -->
        <div class="party-cell">
          <div style="font-size: 10.5px; color: #444444; margin-bottom: 2px;">Buyer (Bill to)</div>
          <div style="font-size: 12px; font-weight: bold; text-transform: uppercase;">${bill.customerName || '-'}</div>
          <div style="font-size: 11px; text-transform: uppercase; line-height: 1.25;">${custAddr}</div>
          <div style="font-size: 11px; margin-top: 2px;">
            <span style="font-weight: bold;">State Name</span> : ${formatStateName(bill.customerState)}
          </div>
        </div>
      </div>

      <!-- Right Column: Metadata Grid Table -->
      <div class="grid-right">
        <table class="meta-table">
          <tbody>
            <tr style="height: 33.33%;">
              <td class="col-right-border">
                <div class="meta-label">Bill No.</div>
                <div class="meta-val">${displayBillNo}</div>
              </td>
              <td>
                <div class="meta-label">Dated</div>
                <div class="meta-val">${bill.date || '-'}</div>
              </td>
            </tr>
            <tr style="height: 33.33%;">
              <td class="col-right-border">
                <div class="meta-label">Transport</div>
                <div class="meta-val">${bill.transport && bill.transport !== '-' ? bill.transport : '-'}</div>
              </td>
              <td>
                <div class="meta-label">Destination</div>
                <div class="meta-val">${custAddr ? custAddr.split(',')[0].trim() : '-'}</div>
              </td>
            </tr>
            <tr style="height: 33.34%;">
              <td class="col-right-border" style="border-bottom: none;">
                <div class="meta-label">LR No.</div>
                <div class="meta-val">${bill.lrNo && bill.lrNo !== '-' ? bill.lrNo : '-'}</div>
              </td>
              <td style="border-bottom: none;">
                <div class="meta-label">Bundles Qty</div>
                <div class="meta-val">${computedCases ? `${computedCases} bundles` : '-'}</div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- 3. Goods Table (stretches down to fill A4 page) -->
    <div class="goods-section">
      <table class="prod-table">
        <colgroup>
          <col style="width: 5%;" />
          <col style="width: 42%;" />
          <col style="width: 11%;" />
          <col style="width: 14%;" />
          <col style="width: 10%;" />
          <col style="width: 6%;" />
          <col style="width: 12%;" />
        </colgroup>
        <thead>
          <tr>
            <th style="width: 5%; border-right: 1px solid #000000; text-align: center;">Sl<br/>No.</th>
            <th style="width: 42%; border-right: 1px solid #000000; text-align: left; padding-left: 8px;">Description of Goods</th>
            <th style="width: 11%; border-right: 1px solid #000000; text-align: center;">HSN/SAC</th>
            <th style="width: 14%; border-right: 1px solid #000000; text-align: right;">Quantity</th>
            <th style="width: 10%; border-right: 1px solid #000000; text-align: right;">Rate</th>
            <th style="width: 6%; border-right: 1px solid #000000; text-align: center;">per</th>
            <th style="width: 12%; text-align: right; padding-right: 8px;">Amount</th>
          </tr>
        </thead>
        <tbody>
          ${productRowsHtml}
        </tbody>
      </table>

      <!-- Vertical column dividers stretching empty space down to Total -->
      <div class="goods-spacer">
        <div style="width: 5%; border-right: 1px solid #000000;"></div>
        <div style="width: 42%; border-right: 1px solid #000000;"></div>
        <div style="width: 11%; border-right: 1px solid #000000;"></div>
        <div style="width: 14%; border-right: 1px solid #000000;"></div>
        <div style="width: 10%; border-right: 1px solid #000000;"></div>
        <div style="width: 6%; border-right: 1px solid #000000;"></div>
        <div style="width: 12%;"></div>
      </div>

      <table class="prod-table">
        <colgroup>
          <col style="width: 5%;" />
          <col style="width: 42%;" />
          <col style="width: 11%;" />
          <col style="width: 14%;" />
          <col style="width: 10%;" />
          <col style="width: 6%;" />
          <col style="width: 12%;" />
        </colgroup>
        <tfoot>
          <tr style="font-weight: bold;">
            <td colspan="2" style="width: 47%; border-top: 1px solid #000000; border-right: 1px solid #000000; text-align: right; padding: 5px 8px;">Product Amount</td>
            <td style="width: 11%; border-top: 1px solid #000000; border-right: 1px solid #000000;"></td>
            <td style="width: 14%; border-top: 1px solid #000000; border-right: 1px solid #000000; text-align: right; padding: 5px 6px; font-weight: bold; white-space: nowrap;">${totalQuantity} ${primaryUnit}</td>
            <td style="width: 10%; border-top: 1px solid #000000; border-right: 1px solid #000000;"></td>
            <td style="width: 6%; border-top: 1px solid #000000; border-right: 1px solid #000000;"></td>
            <td style="width: 12%; border-top: 1px solid #000000; text-align: right; padding: 5px 8px; font-weight: bold; white-space: nowrap;">₹ ${formattedSubtotal}</td>
          </tr>
          ${discountAmt > 0 ? `
          <tr style="font-weight: bold;">
            <td colspan="2" style="width: 47%; border-top: 1px solid #000000; border-right: 1px solid #000000; text-align: right; padding: 4px 8px;">${discountLabel}</td>
            <td style="width: 11%; border-top: 1px solid #000000; border-right: 1px solid #000000;"></td>
            <td style="width: 14%; border-top: 1px solid #000000; border-right: 1px solid #000000;"></td>
            <td style="width: 10%; border-top: 1px solid #000000; border-right: 1px solid #000000;"></td>
            <td style="width: 6%; border-top: 1px solid #000000; border-right: 1px solid #000000;"></td>
            <td style="width: 12%; border-top: 1px solid #000000; text-align: right; padding: 4px 8px; white-space: nowrap;">-₹ ${discountAmt.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
          </tr>` : ''}
          ${packingAmt > 0 ? `
          <tr style="font-weight: bold;">
            <td colspan="2" style="width: 47%; border-top: 1px solid #000000; border-right: 1px solid #000000; text-align: right; padding: 4px 8px;">${packingLabel}</td>
            <td style="width: 11%; border-top: 1px solid #000000; border-right: 1px solid #000000;"></td>
            <td style="width: 14%; border-top: 1px solid #000000; border-right: 1px solid #000000;"></td>
            <td style="width: 10%; border-top: 1px solid #000000; border-right: 1px solid #000000;"></td>
            <td style="width: 6%; border-top: 1px solid #000000; border-right: 1px solid #000000;"></td>
            <td style="width: 12%; border-top: 1px solid #000000; text-align: right; padding: 4px 8px; white-space: nowrap;">₹ ${packingAmt.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
          </tr>` : ''}
          <tr style="font-weight: bold;">
            <td colspan="2" style="width: 47%; border-top: 1px solid #000000; border-right: 1px solid #000000; text-align: right; padding: 5px 8px;">Tax</td>
            <td style="width: 11%; border-top: 1px solid #000000; border-right: 1px solid #000000;"></td>
            <td style="width: 14%; border-top: 1px solid #000000; border-right: 1px solid #000000;"></td>
            <td style="width: 10%; border-top: 1px solid #000000; border-right: 1px solid #000000;"></td>
            <td style="width: 6%; border-top: 1px solid #000000; border-right: 1px solid #000000;"></td>
            <td style="width: 12%; border-top: 1px solid #000000; text-align: right; padding: 5px 8px; font-weight: bold; white-space: nowrap;">₹ ${formattedTax}</td>
          </tr>
          ${Math.abs(roundOffDiff) > 0.001 ? `
          <tr style="font-weight: bold;">
            <td colspan="2" style="width: 47%; border-top: 1px solid #000000; border-right: 1px solid #000000; text-align: right; padding: 4px 8px;">Round Off</td>
            <td style="width: 11%; border-top: 1px solid #000000; border-right: 1px solid #000000;"></td>
            <td style="width: 14%; border-top: 1px solid #000000; border-right: 1px solid #000000;"></td>
            <td style="width: 10%; border-top: 1px solid #000000; border-right: 1px solid #000000;"></td>
            <td style="width: 6%; border-top: 1px solid #000000; border-right: 1px solid #000000;"></td>
            <td style="width: 12%; border-top: 1px solid #000000; text-align: right; padding: 4px 8px; white-space: nowrap;">${roundOffDiff >= 0 ? `+₹ ${roundOffDiff.toFixed(2)}` : `-₹ ${Math.abs(roundOffDiff).toFixed(2)}`}</td>
          </tr>` : ''}
          <tr style="font-weight: bold;">
            <td colspan="2" style="width: 47%; border-top: 1px solid #000000; border-bottom: 1px solid #000000; border-right: 1px solid #000000; text-align: right; padding: 6px 8px; font-size: 12px;">Grand Total</td>
            <td style="width: 11%; border-top: 1px solid #000000; border-bottom: 1px solid #000000; border-right: 1px solid #000000;"></td>
            <td style="width: 14%; border-top: 1px solid #000000; border-bottom: 1px solid #000000; border-right: 1px solid #000000;"></td>
            <td style="width: 10%; border-top: 1px solid #000000; border-bottom: 1px solid #000000; border-right: 1px solid #000000;"></td>
            <td style="width: 6%; border-top: 1px solid #000000; border-bottom: 1px solid #000000; border-right: 1px solid #000000;"></td>
            <td style="width: 12%; border-top: 1px solid #000000; border-bottom: 1px solid #000000; text-align: right; padding: 6px 8px; font-weight: bold; font-size: 12.5px; white-space: nowrap;">₹ ${formattedTotal}</td>
          </tr>
          <tr>
            <td colspan="7" style="text-align: right; padding: 2px 8px; font-size: 10px; font-style: italic; color: #444444;">E. & O.E</td>
          </tr>
        </tfoot>
      </table>
    </div>

    <!-- Bottom Sections pinned to bottom of A4 sheet -->
    <div style="flex-shrink: 0;">
      <!-- 4. Amount Chargeable (in words) -->
      <div style="border-top: 1px solid #000000; padding: 6px 10px; border-bottom: 1px solid #000000;">
        <div style="font-size: 10px; color: #444444;">Amount Chargeable (in words)</div>
        <div style="font-size: 12.5px; font-weight: bold; margin-top: 2px;">${numberToWords(roundedTotalNum)}</div>
      </div>

      <!-- 6. Declaration & Signatures (NO BANK DETAILS per user request!) -->
      <div style="display: flex; min-height: 90px;">
        <div style="width: 55%; border-right: 1px solid #000000; padding: 8px 10px;">
          <div style="font-weight: bold; font-size: 11px; text-decoration: underline; margin-bottom: 4px;">Declaration</div>
          <div style="font-size: 10.5px; color: #222222; line-height: 1.35;">
            We declare that this invoice shows the actual price of the goods described and that all particulars are true and correct.
          </div>
        </div>
        <div style="width: 45%; padding: 8px 10px; display: flex; flex-direction: column; justify-content: space-between; text-align: right;">
          <div style="font-weight: bold; font-size: 11px;">for ${fromCompanyName}</div>
          <div style="height: 40px;"></div>
          <div style="font-weight: bold; font-size: 11px;">Authorised Signatory</div>
        </div>
      </div>

      <!-- 7. Bottom Disclaimer -->
      <div style="border-top: 1px solid #000000; text-align: center; padding: 3px; font-size: 10px; color: #555555;">
        This is a Computer Generated Invoice
      </div>
    </div>
  </div>
</body>
</html>
  `;
};

/**
 * Direct print function that opens an isolated, clean print window
 * Guaranteed to print ONLY the full-page A4 bill document!
 */
export const printBillDirectly = (bill: BillPrintData) => {
  const htmlContent = generateBillHtml(bill);
  triggerBrowserPrint(htmlContent);
};

/**
 * =======================================================================
 * MASTER / BULK LIST PRINT GENERATORS (Standard A4 Format)
 * =======================================================================
 */

export const generateCustomerListPrintHtml = (
  customers: any[],
  reportTitle = 'CUSTOMERS MASTER LEDGER & BALANCES REPORT',
  dateRangeText?: string
): string => {
  const currentDate = new Date().toLocaleDateString('en-GB', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).replace(/\//g, '-');
  const currentTime = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });

  const PAGE_SIZE = 25;
  const totalPages = Math.max(1, Math.ceil(customers.length / PAGE_SIZE));

  let overallDebit = 0;
  let overallCredit = 0;
  let overallPendingDue = 0;
  let overallAdvanceHeld = 0;

  customers.forEach((c) => {
    const deb = c.totalDebit || 0;
    const cred = c.totalCredit || 0;
    const due = c.pendingDue || 0;
    const net = c.netBalance || 0;

    overallDebit += deb;
    overallCredit += cred;
    overallPendingDue += due;
    if (net > 0) overallAdvanceHeld += net;
  });

  const pagesHtml = Array.from({ length: totalPages }).map((_, pageIdx) => {
    const startIndex = pageIdx * PAGE_SIZE;
    const pageCustomers = customers.slice(startIndex, startIndex + PAGE_SIZE);
    const isFirstPage = pageIdx === 0;
    const isFinalPage = pageIdx === totalPages - 1;

    let pageDebit = 0;
    let pageCredit = 0;
    let pagePendingDue = 0;
    let pageAdvanceHeld = 0;

    pageCustomers.forEach((c) => {
      const deb = c.totalDebit || 0;
      const cred = c.totalCredit || 0;
      const due = c.pendingDue || 0;
      const net = c.netBalance || 0;

      pageDebit += deb;
      pageCredit += cred;
      pagePendingDue += due;
      if (net > 0) pageAdvanceHeld += net;
    });

    const pageRowsHtml = pageCustomers.map((c, localIdx) => {
      const globalIdx = startIndex + localIdx;
      const idDisplay = c.idCode || `#${(globalIdx + 1).toString().padStart(4, '0')}`;
      const deb = (c.totalDebit || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 });
      const cred = (c.totalCredit || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 });
      const isEven = localIdx % 2 === 1;

      let balanceHtml = '';
      if ((c.pendingDue || 0) > 0) {
        balanceHtml = `<span style="color:#DC2626; font-weight:800;">₹ ${(c.pendingDue || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })} (Due)</span>`;
      } else if ((c.netBalance || 0) > 0) {
        balanceHtml = `<span style="color:#0284C7; font-weight:800;">+₹ ${(c.netBalance || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })} (Adv)</span>`;
      } else {
        balanceHtml = `<span style="color:#16A34A; font-weight:700;">₹ 0.00 (Settled)</span>`;
      }

      return `
        <tr class="data-row" style="background-color: ${isEven ? '#F8FAFC' : '#FFFFFF'};">
          <td class="text-center" style="width: 30px;">${globalIdx + 1}</td>
          <td class="text-center" style="width: 55px; font-weight:700; color:#475569;">${idDisplay}</td>
          <td style="font-weight:800; color:#0F172A; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 180px;">${c.name}</td>
          <td style="color:#475569; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 195px;">${c.address || '-'}</td>
          <td class="text-right" style="font-weight:700; color:#1E293B; width: 90px;">₹ ${deb}</td>
          <td class="text-right" style="font-weight:700; color:#16A34A; width: 90px;">₹ ${cred}</td>
          <td class="text-right" style="width: 105px;">${balanceHtml}</td>
        </tr>
      `;
    }).join('');

    return `
      <div class="print-page ${isFinalPage ? 'final-page' : ''}">
        ${
          isFirstPage
            ? `
        <!-- Full Header Banner (Page 1) -->
        <div class="company-banner">
          <div>
            <div class="comp-name">BUSSY BEE</div>
            <div class="comp-sub">Wholesale & Retail Trading • Sivakasi</div>
            <div class="report-heading">${reportTitle}</div>
            ${dateRangeText ? `<div class="date-badge">${dateRangeText}</div>` : ''}
          </div>
          <div class="meta-box">
            <div>Generated: <span class="meta-bold">${currentDate} ${currentTime}</span></div>
            <div>Total Records: <span class="meta-bold">${customers.length} Customers</span></div>
            <div>Page: <span class="meta-bold">1 of ${totalPages}</span></div>
          </div>
        </div>

        <!-- Summary Metrics (Page 1) -->
        <div class="kpi-summary-grid">
          <div class="kpi-card">
            <div class="kpi-title">Total Customers</div>
            <div class="kpi-val">${customers.length}</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-title">Total Debit (Purchases)</div>
            <div class="kpi-val">₹ ${overallDebit.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-title">Total Credit (Paid)</div>
            <div class="kpi-val" style="color:#16A34A;">₹ ${overallCredit.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
          </div>
          <div class="kpi-card" style="background-color:#FEF2F2; border-color:#FECACA;">
            <div class="kpi-title" style="color:#991B1B;">Total Pending Due</div>
            <div class="kpi-val" style="color:#DC2626;">₹ ${overallPendingDue.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
          </div>
          <div class="kpi-card" style="background-color:#F0F9FF; border-color:#BAE6FD;">
            <div class="kpi-title" style="color:#0369A1;">Total Advance Balances</div>
            <div class="kpi-val" style="color:#0284C7;">₹ ${overallAdvanceHeld.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
          </div>
        </div>`
            : `
        <!-- Compact Header (Subsequent Pages) -->
        <div class="subsequent-header">
          <div style="display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #0F172A; padding-bottom: 4px; margin-bottom: 6px;">
            <div>
              <span style="font-size: 15px; font-weight: 900; color: #0B4DB7;">BUSSY BEE</span>
              <span style="font-size: 10.5px; font-weight: 700; color: #475569; margin-left: 8px;">• ${reportTitle}</span>
              ${dateRangeText ? `<span class="date-badge" style="margin-left: 8px; font-size: 9px; padding: 1px 6px;">${dateRangeText}</span>` : ''}
            </div>
            <div style="font-size: 10px; color: #334155; font-weight: 700;">
              <span>Date: ${currentDate}</span> | <span>Records: ${startIndex + 1} - ${startIndex + pageCustomers.length}</span> | <span>Page ${pageIdx + 1} of ${totalPages}</span>
            </div>
          </div>
        </div>`
        }

        <!-- Master Customer Table -->
        <table class="data-table">
          <thead>
            <tr>
              <th class="text-center" style="width: 30px;">#</th>
              <th class="text-center" style="width: 55px;">ID</th>
              <th style="width: 180px;">Customer Name</th>
              <th style="width: 195px;">Address</th>
              <th class="text-right" style="width: 90px;">Debit (Dr)</th>
              <th class="text-right" style="width: 90px;">Credit (Cr)</th>
              <th class="text-right" style="width: 105px;">Net Balance / Status</th>
            </tr>
          </thead>
          <tbody>
            ${pageRowsHtml || '<tr><td colspan="7" class="text-center" style="padding: 20px;">No customer records found for the selected range.</td></tr>'}
          </tbody>
          <tfoot>
            <!-- Page Total Row (Printed at bottom of EVERY page) -->
            <tr class="page-total-row">
              <td colspan="4" class="text-right" style="padding-right: 8px;">
                PAGE ${pageIdx + 1} TOTAL (${pageCustomers.length} Records):
              </td>
              <td class="text-right">₹ ${pageDebit.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
              <td class="text-right">₹ ${pageCredit.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
              <td class="text-right">
                ${
                  pagePendingDue > 0
                    ? `Due: ₹ ${pagePendingDue.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`
                    : pageAdvanceHeld > 0
                    ? `+₹ ${pageAdvanceHeld.toLocaleString('en-IN', { minimumFractionDigits: 2 })} (Adv)`
                    : `Settled`
                }
              </td>
            </tr>

            <!-- Final Page Only: OVERALL GRAND TOTALS -->
            ${
              isFinalPage
                ? `
            <tr class="grand-total-row">
              <td colspan="4" class="text-right" style="padding-right: 8px;">
                OVERALL GRAND TOTALS (${customers.length} Customers):
              </td>
              <td class="text-right">₹ ${overallDebit.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
              <td class="text-right">₹ ${overallCredit.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
              <td class="text-right">
                ${
                  overallPendingDue > 0
                    ? `Due: ₹ ${overallPendingDue.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`
                    : overallAdvanceHeld > 0
                    ? `+₹ ${overallAdvanceHeld.toLocaleString('en-IN', { minimumFractionDigits: 2 })} (Adv)`
                    : `Settled`
                }
              </td>
            </tr>`
                : ''
            }
          </tfoot>
        </table>

        ${
          isFinalPage
            ? `
        <!-- Signature Section (Final Page Only) -->
        <div class="signature-section">
          <div class="sig-box">
            <div class="sig-line"></div>
            <div class="sig-label">Prepared By</div>
          </div>
          <div class="sig-box">
            <div class="sig-line"></div>
            <div class="sig-label">Checked & Verified By</div>
          </div>
          <div class="sig-box">
            <div class="sig-line"></div>
            <div class="sig-label">Authorized Signatory</div>
          </div>
        </div>`
            : ''
        }
      </div>
    `;
  }).join('');

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${reportTitle} - ${currentDate}</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 6mm 8mm;
    }
    *, *:before, *:after {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }
    html, body {
      background: #ffffff;
      color: #000000;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    .print-page {
      width: 100%;
      box-sizing: border-box;
      page-break-after: always;
      break-after: page;
      padding: 0;
    }
    .print-page:last-child,
    .print-page.final-page {
      page-break-after: auto;
      break-after: auto;
    }
    @media screen {
      .print-page {
        margin-bottom: 25px;
        padding-bottom: 25px;
        border-bottom: 2px dashed #94A3B8;
      }
      .print-page:last-child {
        margin-bottom: 0;
        padding-bottom: 0;
        border-bottom: none;
      }
    }
    @media print {
      .print-page {
        margin: 0;
        border: none;
        padding: 0;
        page-break-after: always;
        break-after: page;
      }
      .print-page:last-child,
      .print-page.final-page {
        page-break-after: auto;
        break-after: auto;
      }
    }
    .company-banner {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 2px solid #0F172A;
      padding-bottom: 4px;
      margin-bottom: 5px;
    }
    .comp-name {
      font-size: 20px;
      font-weight: 900;
      letter-spacing: -0.01em;
      color: #0B4DB7;
      line-height: 1.1;
    }
    .comp-sub {
      font-size: 9px;
      font-weight: 700;
      color: #475569;
      text-transform: uppercase;
      letter-spacing: 0.08em;
    }
    .report-heading {
      font-size: 12px;
      font-weight: 800;
      color: #0F172A;
      margin-top: 2px;
    }
    .date-badge {
      display: inline-block;
      background-color: #EFF6FF;
      color: #0B4DB7;
      border: 1px solid #BFDBFE;
      padding: 1px 6px;
      border-radius: 4px;
      font-size: 9.5px;
      font-weight: 700;
      margin-top: 2px;
    }
    .meta-box {
      text-align: right;
      font-size: 9.5px;
      color: #334155;
      line-height: 1.35;
    }
    .meta-bold {
      font-weight: 700;
      color: #000000;
    }
    .kpi-summary-grid {
      display: grid;
      grid-template-columns: repeat(5, 1fr);
      gap: 5px;
      margin-bottom: 6px;
    }
    .kpi-card {
      border: 1px solid #CBD5E1;
      border-radius: 4px;
      padding: 3px 6px;
      background-color: #F8FAFC;
    }
    .kpi-title {
      font-size: 7.5px;
      font-weight: 700;
      color: #64748B;
      text-transform: uppercase;
      line-height: 1.2;
    }
    .kpi-val {
      font-size: 11px;
      font-weight: 900;
      color: #0F172A;
      margin-top: 1px;
    }
    .data-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 10.5px;
      border: 1.5px solid #0F172A;
      table-layout: fixed;
    }
    thead {
      display: table-header-group;
    }
    tfoot {
      display: table-row-group;
    }
    tr {
      page-break-inside: avoid;
    }
    .data-table th {
      background-color: #0F172A;
      color: #FFFFFF;
      font-weight: 800;
      font-size: 10px;
      padding: 5px 4px;
      border: 1px solid #0F172A;
      text-align: left;
      letter-spacing: 0.02em;
    }
    .data-table td {
      padding: 0 4px;
      border: 1px solid #CBD5E1;
      vertical-align: middle;
    }
    .data-row {
      height: 33px;
    }
    .text-center {
      text-align: center !important;
    }
    .text-right {
      text-align: right !important;
    }
    .page-total-row td {
      background-color: #F1F5F9 !important;
      color: #0F172A !important;
      border: 1px solid #CBD5E1 !important;
      font-size: 10px;
      font-weight: 800;
      padding: 4px 4px;
      height: 25px;
    }
    .grand-total-row td {
      background-color: #0F172A !important;
      color: #FFFFFF !important;
      border: 1px solid #0F172A !important;
      font-size: 10.5px;
      font-weight: 900;
      padding: 4px 4px;
      height: 26px;
    }
    .signature-section {
      display: flex;
      justify-content: space-between;
      margin-top: 12px;
      padding: 0 15px;
      page-break-inside: avoid;
    }
    .sig-box {
      text-align: center;
      width: 160px;
    }
    .sig-line {
      border-top: 1px solid #000000;
      margin-bottom: 3px;
    }
    .sig-label {
      font-size: 9px;
      font-weight: 700;
      color: #334155;
    }
  </style>
</head>
<body>
  ${pagesHtml}
</body>
</html>
  `;
};

export const printCustomerListDirectly = (customers: any[], reportTitle?: string, dateRangeText?: string) => {
  const htmlContent = generateCustomerListPrintHtml(customers, reportTitle, dateRangeText);
  triggerBrowserPrint(htmlContent);
};

/**
 * Print Customer Account Statement / Ledger History (A4 Standard)
 */
export const generateLedgerStatementHtml = (
  customerName: string,
  ledgerEntries: any[],
  dateRangeText?: string
): string => {
  const currentDate = new Date().toLocaleDateString('en-GB', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).replace(/\//g, '-');
  const currentTime = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });

  const PAGE_SIZE = 30;
  const sortedEntries = [...ledgerEntries].sort((a, b) => {
    const timeA = parseDateToTimestamp(a.date) || (a.createdAt ? new Date(a.createdAt).getTime() : 0);
    const timeB = parseDateToTimestamp(b.date) || (b.createdAt ? new Date(b.createdAt).getTime() : 0);
    if (timeB !== timeA) return timeB - timeA;
    const cA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const cB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    return cB - cA;
  });
  const totalPages = Math.max(1, Math.ceil(sortedEntries.length / PAGE_SIZE));

  let totalDeb = 0;
  let totalCred = 0;

  sortedEntries.forEach((entry) => {
    const deb = parseFloat(String(entry.debit || '0').replace(/,/g, '')) || 0;
    const cred = parseFloat(String(entry.credit || '0').replace(/,/g, '')) || 0;
    totalDeb += deb;
    totalCred += cred;
  });

  const netBalance = totalDeb - totalCred;

  const pagesHtml = Array.from({ length: totalPages }).map((_, pageIdx) => {
    const startIndex = pageIdx * PAGE_SIZE;
    const pageEntries = sortedEntries.slice(startIndex, startIndex + PAGE_SIZE);
    const isFirstPage = pageIdx === 0;
    const isFinalPage = pageIdx === totalPages - 1;

    let pageDeb = 0;
    let pageCred = 0;

    pageEntries.forEach((entry) => {
      const deb = parseFloat(String(entry.debit || '0').replace(/,/g, '')) || 0;
      const cred = parseFloat(String(entry.credit || '0').replace(/,/g, '')) || 0;
      pageDeb += deb;
      pageCred += cred;
    });

    const pageNet = pageDeb - pageCred;

    const pageRowsHtml = pageEntries.map((entry, localIdx) => {
      const globalIdx = startIndex + localIdx;
      const deb = parseFloat(String(entry.debit || '0').replace(/,/g, '')) || 0;
      const cred = parseFloat(String(entry.credit || '0').replace(/,/g, '')) || 0;
      const isEven = localIdx % 2 === 1;

      const isCreditEntry = entry.type === 'CREDIT' || entry.type === 'PAYMENT' || entry.type === 'ADVANCE' || cred > 0;
      const paymentTypeDisplay = isCreditEntry ? (entry.paymentType || entry.paymentMode || '-') : '-';
      const transferToDisplay = isCreditEntry
        ? (entry.transferredTo || (entry.companyName && entry.companyName !== 'General' && entry.companyName !== '-' ? entry.companyName : '-'))
        : '-';

      return `
        <tr class="data-row" style="background-color: ${isEven ? '#F8FAFC' : '#FFFFFF'};">
          <td class="text-center" style="width:28px;">${globalIdx + 1}</td>
          <td class="text-center" style="width:65px; color:#334155;">${entry.date || '-'}</td>
          <td style="font-weight:700; color:#0F172A; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 110px;">${entry.customerName || '-'}</td>
          <td style="color:#475569; font-size:9px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 110px;">${entry.address || '-'}</td>
          <td class="text-center" style="width:75px; color:#334155; font-weight:600;">${paymentTypeDisplay}</td>
          <td style="color:#334155; font-size:9px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100px;">${transferToDisplay}</td>
          <td class="text-right" style="width:80px; color:#DC2626; font-weight:700;">${deb > 0 ? `₹ ${deb.toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '-'}</td>
          <td class="text-right" style="width:80px; color:#16A34A; font-weight:700;">${cred > 0 ? `₹ ${cred.toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '-'}</td>
          <td class="text-right" style="width:85px; font-weight:800; color:#0B4DB7;">₹ ${entry.balance || '0.00'}</td>
        </tr>
      `;
    }).join('');

    return `
      <div class="print-page ${isFinalPage ? 'final-page' : ''}">
        ${
          isFirstPage
            ? `
        <!-- Full Header Banner (Page 1) -->
        <div class="company-banner">
          <div>
            <div class="comp-name">BUSSY BEE</div>
            <div class="comp-sub">Wholesale & Retail Trading • Sivakasi</div>
            <div class="report-heading">ACCOUNT STATEMENT: ${customerName.toUpperCase()}</div>
            ${dateRangeText ? `<div class="date-badge">${dateRangeText}</div>` : ''}
          </div>
          <div class="meta-box">
            <div>Generated: <span class="meta-bold">${currentDate} ${currentTime}</span></div>
            <div>Total Transactions: <span class="meta-bold">${ledgerEntries.length} Records</span></div>
            <div>Page: <span class="meta-bold">1 of ${totalPages}</span></div>
          </div>
        </div>

        <!-- Summary Metrics (Page 1) -->
        <div class="kpi-summary-grid">
          <div class="kpi-card">
            <div class="kpi-title">Total Purchases / Debit (Dr)</div>
            <div class="kpi-val" style="color:#0F172A;">₹ ${totalDeb.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-title">Total Received / Credit (Cr)</div>
            <div class="kpi-val" style="color:#16A34A;">₹ ${totalCred.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
          </div>
          <div class="kpi-card" style="background-color:${netBalance > 0 ? '#FEF2F2' : '#F0FDF4'}; border-color:${netBalance > 0 ? '#FECACA' : '#BBF7D0'};">
            <div class="kpi-title" style="color:${netBalance > 0 ? '#991B1B' : '#166534'};">Net Balance Status</div>
            <div class="kpi-val" style="color:${netBalance > 0 ? '#DC2626' : '#16A34A'};">
              ₹ ${Math.abs(netBalance).toLocaleString('en-IN', { minimumFractionDigits: 2 })} ${netBalance > 0 ? '(Due Pending)' : netBalance < 0 ? '(Advance Held)' : '(Settled)'}
            </div>
          </div>
        </div>`
            : `
        <!-- Compact Header (Subsequent Pages) -->
        <div class="subsequent-header">
          <div style="display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #0F172A; padding-bottom: 4px; margin-bottom: 5px;">
            <div>
              <span style="font-size: 15px; font-weight: 900; color: #0B4DB7;">BUSSY BEE</span>
              <span style="font-size: 10.5px; font-weight: 700; color: #475569; margin-left: 8px;">• ACCOUNT STATEMENT: ${customerName.toUpperCase()}</span>
              ${dateRangeText ? `<span class="date-badge" style="margin-left: 8px; font-size: 9px; padding: 1px 6px;">${dateRangeText}</span>` : ''}
            </div>
            <div style="font-size: 9.5px; color: #334155; font-weight: 700;">
              <span>Date: ${currentDate}</span> | <span>Records: ${startIndex + 1} - ${startIndex + pageEntries.length}</span> | <span>Page ${pageIdx + 1} of ${totalPages}</span>
            </div>
          </div>
        </div>`
        }

        <!-- Master Account Table -->
        <table class="data-table">
          <thead>
            <tr>
              <th class="text-center" style="width:28px;">#</th>
              <th class="text-center" style="width:65px;">Date</th>
              <th style="width:110px;">Customer Name</th>
              <th style="width:110px;">Address</th>
              <th class="text-center" style="width:75px;">Payment Type</th>
              <th style="width:100px;">Transfer To</th>
              <th class="text-right" style="width:80px;">Debit (Dr)</th>
              <th class="text-right" style="width:80px;">Credit (Cr)</th>
              <th class="text-right" style="width:85px;">Balance (₹)</th>
            </tr>
          </thead>
          <tbody>
            ${pageRowsHtml || '<tr><td colspan="9" class="text-center" style="padding:18px; color:#64748B;">No transaction entries found for the selected period.</td></tr>'}
          </tbody>
          <tfoot>
            <!-- Page Total Row (Bottom of EVERY page) -->
            <tr class="page-total-row">
              <td colspan="6" class="text-right" style="padding-right:8px;">PAGE ${pageIdx + 1} TOTAL (${pageEntries.length} Records):</td>
              <td class="text-right">₹ ${pageDeb.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
              <td class="text-right">₹ ${pageCred.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
              <td class="text-right">
                ₹ ${Math.abs(pageNet).toLocaleString('en-IN', { minimumFractionDigits: 2 })} ${pageNet > 0 ? 'Dr' : pageNet < 0 ? 'Cr' : ''}
              </td>
            </tr>

            <!-- Final Page Only: OVERALL GRAND TOTAL -->
            ${
              isFinalPage
                ? `
            <tr class="grand-total-row">
              <td colspan="6" class="text-right" style="padding-right:8px;">OVERALL GRAND TOTALS (${ledgerEntries.length} Records):</td>
              <td class="text-right">₹ ${totalDeb.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
              <td class="text-right">₹ ${totalCred.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
              <td class="text-right">
                ₹ ${Math.abs(netBalance).toLocaleString('en-IN', { minimumFractionDigits: 2 })} ${netBalance > 0 ? 'Dr' : netBalance < 0 ? 'Cr' : ''}
              </td>
            </tr>`
                : ''
            }
          </tfoot>
        </table>

        ${
          isFinalPage
            ? `
        <!-- Signature Section (Final Page Only) -->
        <div class="signature-section">
          <div class="sig-box">
            <div class="sig-line"></div>
            <div class="sig-label">Customer Verification</div>
          </div>
          <div class="sig-box">
            <div class="sig-line"></div>
            <div class="sig-label">Checked & Verified By</div>
          </div>
          <div class="sig-box">
            <div class="sig-line"></div>
            <div class="sig-label">Authorized Signatory</div>
          </div>
        </div>`
            : ''
        }
      </div>
    `;
  }).join('');

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Account Statement - ${customerName} - ${currentDate}</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 6mm 8mm;
    }
    *, *:before, *:after {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }
    html, body {
      background: #ffffff;
      color: #000000;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    .print-page {
      width: 100%;
      box-sizing: border-box;
      page-break-after: always;
      break-after: page;
      padding: 0;
    }
    .print-page:last-child,
    .print-page.final-page {
      page-break-after: auto;
      break-after: auto;
    }
    @media screen {
      .print-page {
        margin-bottom: 25px;
        padding-bottom: 25px;
        border-bottom: 2px dashed #94A3B8;
      }
      .print-page:last-child {
        margin-bottom: 0;
        padding-bottom: 0;
        border-bottom: none;
      }
    }
    @media print {
      .print-page {
        margin: 0;
        border: none;
        padding: 0;
        page-break-after: always;
        break-after: page;
      }
      .print-page:last-child,
      .print-page.final-page {
        page-break-after: auto;
        break-after: auto;
      }
    }
    .company-banner {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 2px solid #0F172A;
      padding-bottom: 4px;
      margin-bottom: 4px;
    }
    .comp-name {
      font-size: 19px;
      font-weight: 900;
      letter-spacing: -0.01em;
      color: #0B4DB7;
      line-height: 1.1;
    }
    .comp-sub {
      font-size: 9px;
      font-weight: 700;
      color: #475569;
      text-transform: uppercase;
      letter-spacing: 0.08em;
    }
    .report-heading {
      font-size: 12px;
      font-weight: 800;
      color: #0F172A;
      margin-top: 2px;
    }
    .date-badge {
      display: inline-block;
      background-color: #EFF6FF;
      color: #0B4DB7;
      border: 1px solid #BFDBFE;
      padding: 1px 6px;
      border-radius: 4px;
      font-size: 9.5px;
      font-weight: 700;
      margin-top: 2px;
    }
    .meta-box {
      text-align: right;
      font-size: 9.5px;
      color: #334155;
      line-height: 1.35;
    }
    .meta-bold {
      font-weight: 700;
      color: #000000;
    }
    .kpi-summary-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 6px;
      margin-bottom: 5px;
    }
    .kpi-card {
      border: 1px solid #CBD5E1;
      border-radius: 4px;
      padding: 3px 6px;
      background-color: #F8FAFC;
    }
    .kpi-title {
      font-size: 7.5px;
      font-weight: 700;
      color: #64748B;
      text-transform: uppercase;
      line-height: 1.2;
    }
    .kpi-val {
      font-size: 11.5px;
      font-weight: 900;
      color: #0F172A;
      margin-top: 1px;
    }
    .data-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 10px;
      border: 1.5px solid #0F172A;
      table-layout: fixed;
    }
    thead {
      display: table-header-group;
    }
    tfoot {
      display: table-row-group;
    }
    tr {
      page-break-inside: avoid;
    }
    .data-table th {
      background-color: #0F172A;
      color: #FFFFFF;
      font-weight: 800;
      font-size: 9.5px;
      padding: 4px 4px;
      border: 1px solid #0F172A;
      text-align: left;
      letter-spacing: 0.02em;
    }
    .data-table td {
      padding: 0 4px;
      border: 1px solid #CBD5E1;
      vertical-align: middle;
    }
    .data-row {
      height: 28px;
    }
    .text-center {
      text-align: center !important;
    }
    .text-right {
      text-align: right !important;
    }
    .page-total-row td {
      background-color: #F1F5F9 !important;
      color: #0F172A !important;
      border: 1px solid #CBD5E1 !important;
      font-size: 9.5px;
      font-weight: 800;
      padding: 3px 4px;
      height: 23px;
    }
    .grand-total-row td {
      background-color: #0F172A !important;
      color: #FFFFFF !important;
      border: 1px solid #0F172A !important;
      font-size: 10.5px;
      font-weight: 900;
      padding: 4px 4px;
      height: 25px;
    }
    .signature-section {
      display: flex;
      justify-content: space-between;
      margin-top: 10px;
      padding: 0 15px;
      page-break-inside: avoid;
    }
    .sig-box {
      text-align: center;
      width: 160px;
    }
    .sig-line {
      border-top: 1px solid #000000;
      margin-bottom: 3px;
    }
    .sig-label {
      font-size: 9px;
      font-weight: 700;
      color: #334155;
    }
  </style>
</head>
<body>
  ${pagesHtml}
</body>
</html>
  `;
};

export const printLedgerStatementDirectly = (customerName: string, ledgerEntries: any[], dateRangeText?: string) => {
  const htmlContent = generateLedgerStatementHtml(customerName, ledgerEntries, dateRangeText);
  triggerBrowserPrint(htmlContent);
};

/**
 * Modern Minimalist Monochrome A4 PDF HTML for Account Statement WhatsApp Share
 * - Removes "Wholesale & Retail Trading • Sivakasi" and top-right meta block
 * - Displays Settings company name under BUSSY BEE
 * - Modern SaaS/fintech typography, balanced split header, rounded card/table frame, crisp grid lines
 * - No background/text colors and no bold text
 */
export const generateLedgerWhatsAppPdfHtml = (
  customerName: string,
  ledgerEntries: any[],
  dateRangeText?: string,
  companyNameOverride?: string
): string => {
  const displayCustomer = (customerName || 'All Customers').trim() || 'All Customers';
  const settingsCompanyName = (
    companyNameOverride ||
    (typeof window !== 'undefined' ? localStorage.getItem('bussy_bee_company_name') : null) ||
    'Sri Shanmuga Traders'
  ).trim();

  const PAGE_SIZE = 24;
  const sortedEntries = [...ledgerEntries].sort((a, b) => {
    const timeA = parseDateToTimestamp(a.date) || (a.createdAt ? new Date(a.createdAt).getTime() : 0);
    const timeB = parseDateToTimestamp(b.date) || (b.createdAt ? new Date(b.createdAt).getTime() : 0);
    if (timeB !== timeA) return timeB - timeA;
    const cA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const cB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    return cB - cA;
  });
  const totalPages = Math.max(1, Math.ceil(sortedEntries.length / PAGE_SIZE));

  let totalDeb = 0;
  let totalCred = 0;

  sortedEntries.forEach((entry) => {
    const deb = parseFloat(String(entry.debit || '0').replace(/,/g, '')) || 0;
    const cred = parseFloat(String(entry.credit || '0').replace(/,/g, '')) || 0;
    totalDeb += deb;
    totalCred += cred;
  });

  const netBalance = totalDeb - totalCred;
  const statusText = netBalance > 0 ? 'Due Pending' : netBalance < 0 ? 'Advance Held' : 'Settled';

  const fontStack =
    '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
  const cellStyle =
    'border: 1px solid #CBD5E1; padding: 7px 6px; color: #0F172A; background-color: #FFFFFF; font-weight: 400; font-size: 9.5px; line-height: 1.35; vertical-align: middle; font-variant-numeric: tabular-nums;';
  const thStyle =
    'border: 1px solid #CBD5E1; border-bottom: 1.5px solid #94A3B8; padding: 8px 6px; color: #475569; background-color: #FFFFFF; font-weight: 400; font-size: 8.5px; text-transform: uppercase; letter-spacing: 0.05em; text-align: left; vertical-align: middle;';
  const totalCellStyle =
    'border: 1px solid #CBD5E1; border-top: 1.5px solid #94A3B8; padding: 7px 6px; color: #0F172A; background-color: #FFFFFF; font-weight: 400; font-size: 9.5px; vertical-align: middle; font-variant-numeric: tabular-nums;';

  const pagesHtml = Array.from({ length: totalPages })
    .map((_, pageIdx) => {
      const startIndex = pageIdx * PAGE_SIZE;
      const pageEntries = sortedEntries.slice(startIndex, startIndex + PAGE_SIZE);
      const isFirstPage = pageIdx === 0;
      const isFinalPage = pageIdx === totalPages - 1;

      let pageDeb = 0;
      let pageCred = 0;

      pageEntries.forEach((entry) => {
        const deb = parseFloat(String(entry.debit || '0').replace(/,/g, '')) || 0;
        const cred = parseFloat(String(entry.credit || '0').replace(/,/g, '')) || 0;
        pageDeb += deb;
        pageCred += cred;
      });

      const pageNet = pageDeb - pageCred;

      const pageRowsHtml = pageEntries
        .map((entry, localIdx) => {
          const globalIdx = startIndex + localIdx;
          const deb = parseFloat(String(entry.debit || '0').replace(/,/g, '')) || 0;
          const cred = parseFloat(String(entry.credit || '0').replace(/,/g, '')) || 0;

          const isCreditEntry =
            entry.type === 'CREDIT' || entry.type === 'PAYMENT' || entry.type === 'ADVANCE' || cred > 0;
          const paymentTypeDisplay = isCreditEntry ? entry.paymentType || entry.paymentMode || '-' : '-';
          const transferToDisplay = isCreditEntry
            ? entry.transferredTo ||
              (entry.companyName && entry.companyName !== 'General' && entry.companyName !== '-' ? entry.companyName : '-')
            : '-';

          return `
            <tr style="page-break-inside: avoid;">
              <td style="${cellStyle} text-align: center; width: 28px; color: #64748B;">${globalIdx + 1}</td>
              <td style="${cellStyle} text-align: center; width: 68px; color: #334155;">${entry.date || '-'}</td>
              <td style="${cellStyle} width: 112px; word-break: break-word;">${entry.customerName || '-'}</td>
              <td style="${cellStyle} width: 108px; font-size: 9px; color: #475569; word-break: break-word;">${entry.address || '-'}</td>
              <td style="${cellStyle} text-align: center; width: 72px; color: #334155;">${paymentTypeDisplay}</td>
              <td style="${cellStyle} width: 95px; font-size: 9px; color: #475569; word-break: break-word;">${transferToDisplay}</td>
              <td style="${cellStyle} text-align: right; width: 82px;">${deb > 0 ? `₹ ${deb.toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '-'}</td>
              <td style="${cellStyle} text-align: right; width: 82px;">${cred > 0 ? `₹ ${cred.toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '-'}</td>
              <td style="${cellStyle} text-align: right; width: 90px;">₹ ${entry.balance || '0.00'}</td>
            </tr>
          `;
        })
        .join('');

      return `
        <div class="${isFinalPage ? 'final-page' : 'print-page'}" style="width: 100%; box-sizing: border-box; padding: 24px 26px; background-color: #FFFFFF; color: #0F172A; font-family: ${fontStack}; font-weight: 400; ${isFinalPage ? 'page-break-after: auto; break-after: auto;' : 'page-break-after: always; break-after: page;'}">
          ${
            isFirstPage
              ? `
          <div style="display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 1.5px solid #0F172A; padding-bottom: 12px; margin-bottom: 14px;">
            <div>
              <div style="font-size: 20px; font-weight: 400; color: #0F172A; letter-spacing: 0.04em; line-height: 1.15;">BUSSY BEE</div>
              <div style="font-size: 11px; font-weight: 400; color: #475569; margin-top: 4px; letter-spacing: 0.02em; line-height: 1.3;">${settingsCompanyName}</div>
            </div>
            <div style="text-align: right;">
              <div style="font-size: 8.5px; font-weight: 400; color: #64748B; text-transform: uppercase; letter-spacing: 0.1em; line-height: 1.2;">Account Statement</div>
              <div style="font-size: 13.5px; font-weight: 400; color: #0F172A; margin-top: 3px; letter-spacing: -0.01em; line-height: 1.2;">${displayCustomer}</div>
              ${
                dateRangeText
                  ? `<div style="display: inline-block; margin-top: 5px; padding: 2px 8px; border: 1px solid #CBD5E1; border-radius: 999px; font-size: 9px; font-weight: 400; color: #475569;">${dateRangeText}</div>`
                  : ''
              }
            </div>
          </div>

          <div style="display: flex; gap: 10px; margin-bottom: 14px; width: 100%; box-sizing: border-box;">
            <div style="flex: 1; border: 1px solid #CBD5E1; border-radius: 8px; padding: 9px 12px; background-color: #FFFFFF;">
              <div style="font-size: 8px; font-weight: 400; color: #64748B; text-transform: uppercase; letter-spacing: 0.07em; line-height: 1.2;">Total Purchases · Debit</div>
              <div style="font-size: 13.5px; font-weight: 400; color: #0F172A; margin-top: 4px; font-variant-numeric: tabular-nums;">₹ ${totalDeb.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
            </div>
            <div style="flex: 1; border: 1px solid #CBD5E1; border-radius: 8px; padding: 9px 12px; background-color: #FFFFFF;">
              <div style="font-size: 8px; font-weight: 400; color: #64748B; text-transform: uppercase; letter-spacing: 0.07em; line-height: 1.2;">Total Received · Credit</div>
              <div style="font-size: 13.5px; font-weight: 400; color: #0F172A; margin-top: 4px; font-variant-numeric: tabular-nums;">₹ ${totalCred.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
            </div>
            <div style="flex: 1; border: 1px solid #94A3B8; border-radius: 8px; padding: 9px 12px; background-color: #FFFFFF;">
              <div style="font-size: 8px; font-weight: 400; color: #64748B; text-transform: uppercase; letter-spacing: 0.07em; line-height: 1.2;">Net Balance · ${statusText}</div>
              <div style="font-size: 13.5px; font-weight: 400; color: #0F172A; margin-top: 4px; font-variant-numeric: tabular-nums;">₹ ${Math.abs(netBalance).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
            </div>
          </div>`
              : `
          <div style="display: flex; justify-content: space-between; align-items: baseline; border-bottom: 1px solid #94A3B8; padding-bottom: 8px; margin-bottom: 12px;">
            <div style="font-size: 13px; font-weight: 400; color: #0F172A; letter-spacing: 0.02em;">BUSSY BEE · ${settingsCompanyName}</div>
            <div style="font-size: 10.5px; font-weight: 400; color: #475569;">Account Statement · ${displayCustomer}</div>
          </div>`
          }

          <div style="border: 1px solid #94A3B8; border-radius: 8px; overflow: hidden; background-color: #FFFFFF;">
            <table style="width: 100%; border-collapse: collapse; font-size: 9.5px; table-layout: fixed; background-color: #FFFFFF; color: #0F172A; font-weight: 400; margin: -1px;">
              <thead>
                <tr>
                  <th style="${thStyle} text-align: center; width: 28px;">#</th>
                  <th style="${thStyle} text-align: center; width: 68px;">Date</th>
                  <th style="${thStyle} width: 112px;">Customer</th>
                  <th style="${thStyle} width: 108px;">Address</th>
                  <th style="${thStyle} text-align: center; width: 72px;">Mode</th>
                  <th style="${thStyle} width: 95px;">Transfer To</th>
                  <th style="${thStyle} text-align: right; width: 82px;">Debit (Dr)</th>
                  <th style="${thStyle} text-align: right; width: 82px;">Credit (Cr)</th>
                  <th style="${thStyle} text-align: right; width: 90px;">Balance (₹)</th>
                </tr>
              </thead>
              <tbody>
                ${
                  pageRowsHtml ||
                  `<tr><td colspan="9" style="${cellStyle} text-align: center; padding: 20px; color: #64748B;">No transaction entries found for the selected period.</td></tr>`
                }
              </tbody>
              <tfoot>
                <tr>
                  <td colspan="6" style="${totalCellStyle} text-align: right; padding-right: 10px; color: #475569;">Page ${pageIdx + 1} Total (${pageEntries.length})</td>
                  <td style="${totalCellStyle} text-align: right;">₹ ${pageDeb.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                  <td style="${totalCellStyle} text-align: right;">₹ ${pageCred.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                  <td style="${totalCellStyle} text-align: right;">
                    ₹ ${Math.abs(pageNet).toLocaleString('en-IN', { minimumFractionDigits: 2 })} ${pageNet > 0 ? 'Dr' : pageNet < 0 ? 'Cr' : ''}
                  </td>
                </tr>
                ${
                  isFinalPage
                    ? `
                <tr>
                  <td colspan="6" style="${totalCellStyle} text-align: right; padding-right: 10px; border-top: 1px solid #94A3B8;">Overall Grand Total (${ledgerEntries.length})</td>
                  <td style="${totalCellStyle} text-align: right; border-top: 1px solid #94A3B8;">₹ ${totalDeb.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                  <td style="${totalCellStyle} text-align: right; border-top: 1px solid #94A3B8;">₹ ${totalCred.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                  <td style="${totalCellStyle} text-align: right; border-top: 1px solid #94A3B8;">
                    ₹ ${Math.abs(netBalance).toLocaleString('en-IN', { minimumFractionDigits: 2 })} ${netBalance > 0 ? 'Dr' : netBalance < 0 ? 'Cr' : ''}
                  </td>
                </tr>`
                    : ''
                }
              </tfoot>
            </table>
          </div>

          ${
            isFinalPage
              ? `
          <div style="display: flex; justify-content: space-between; margin-top: 28px; padding: 0 18px; page-break-inside: avoid;">
            <div style="text-align: center; width: 155px;">
              <div style="border-top: 1px solid #CBD5E1; margin-bottom: 5px;"></div>
              <div style="font-size: 8.5px; font-weight: 400; color: #64748B; letter-spacing: 0.04em; text-transform: uppercase;">Customer Verification</div>
            </div>
            <div style="text-align: center; width: 155px;">
              <div style="border-top: 1px solid #CBD5E1; margin-bottom: 5px;"></div>
              <div style="font-size: 8.5px; font-weight: 400; color: #64748B; letter-spacing: 0.04em; text-transform: uppercase;">Checked & Verified By</div>
            </div>
            <div style="text-align: center; width: 155px;">
              <div style="border-top: 1px solid #CBD5E1; margin-bottom: 5px;"></div>
              <div style="font-size: 8.5px; font-weight: 400; color: #64748B; letter-spacing: 0.04em; text-transform: uppercase;">Authorized Signatory</div>
            </div>
          </div>`
              : ''
          }
        </div>
      `;
    })
    .join('');

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Account Statement - ${displayCustomer}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #FFFFFF; color: #0F172A; font-family: ${fontStack}; font-weight: 400;">
  ${pagesHtml}
</body>
</html>`;
};

/**
 * Print Particulars Bills Master List (A4 Standard)
 */
export const generateParticularsListPrintHtml = (particulars: any[], dateRangeText?: string): string => {
  const currentDate = new Date().toLocaleDateString('en-GB', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).replace(/\//g, '-');
  const currentTime = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });

  const PAGE_SIZE = 30;
  const sortedParticulars = [...particulars].sort((a, b) => {
    const timeA = parseDateToTimestamp(a.date) || (a.createdAt ? new Date(a.createdAt).getTime() : 0);
    const timeB = parseDateToTimestamp(b.date) || (b.createdAt ? new Date(b.createdAt).getTime() : 0);
    if (timeB !== timeA) return timeB - timeA;
    const cA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const cB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    return cB - cA;
  });
  const totalPages = Math.max(1, Math.ceil(sortedParticulars.length / PAGE_SIZE));

  let overallTotalSum = 0;
  let overallSubtotalSum = 0;
  let overallCasesSum = 0;

  sortedParticulars.forEach((p) => {
    const amt = parseFloat(String(p.total || p.amount || '0').replace(/,/g, '')) || 0;
    const subAmt = parseFloat(String(p.amount || p.total || '0').replace(/,/g, '')) || amt;
    const cases = parseFloat(String(p.caseCount || '0')) || 0;
    overallTotalSum += amt;
    overallSubtotalSum += subAmt;
    overallCasesSum += cases;
  });

  const pagesHtml = Array.from({ length: totalPages }).map((_, pageIdx) => {
    const startIndex = pageIdx * PAGE_SIZE;
    const pageItems = sortedParticulars.slice(startIndex, startIndex + PAGE_SIZE);
    const isFirstPage = pageIdx === 0;
    const isFinalPage = pageIdx === totalPages - 1;

    let pageTotalSum = 0;
    let pageSubtotalSum = 0;
    let pageCasesSum = 0;

    pageItems.forEach((p) => {
      const amt = parseFloat(String(p.total || p.amount || '0').replace(/,/g, '')) || 0;
      const subAmt = parseFloat(String(p.amount || p.total || '0').replace(/,/g, '')) || amt;
      const cases = parseFloat(String(p.caseCount || '0')) || 0;
      pageTotalSum += amt;
      pageSubtotalSum += subAmt;
      pageCasesSum += cases;
    });

    const pageRowsHtml = pageItems.map((p, localIdx) => {
      const globalIdx = startIndex + localIdx;
      const isEven = localIdx % 2 === 1;
      const amt = parseFloat(String(p.total || p.amount || '0').replace(/,/g, '')) || 0;
      const subAmt = parseFloat(String(p.amount || p.total || '0').replace(/,/g, '')) || amt;

      const rawPack = p.packing !== undefined && p.packing !== null && String(p.packing).trim() !== ''
        ? String(p.packing).replace(/[^0-9.]/g, '')
        : (p.discount !== undefined && p.discount !== null ? String(p.discount).replace(/[^0-9.]/g, '') : '');
      const packStr = rawPack && parseFloat(rawPack) > 0 ? `${rawPack}%` : '-';
      const taxStr = p.tax && String(p.tax).trim() !== '' && p.tax !== '0' && p.tax !== '-' ? `₹${p.tax}` : '-';

      const prodNames = (p.products || []).map((x: any) => x.particular).filter(Boolean);
      const prodDisplay = prodNames.length > 0 ? prodNames.join(', ') : (p.companyName || '-');

      return `
        <tr class="data-row" style="background-color: ${isEven ? '#F8FAFC' : '#FFFFFF'};">
          <td class="text-center" style="width:26px;">${globalIdx + 1}</td>
          <td class="text-center" style="font-weight:800; color:#0B4DB7; width:52px;">#${p.billNo || '-'}</td>
          <td class="text-center" style="width:65px; color:#334155;">${p.date || '-'}</td>
          <td style="font-weight:700; color:#0F172A; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 140px;">${p.customerName || '-'}</td>
          <td style="color:#475569; font-size:9.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 120px;">${prodDisplay}</td>
          <td class="text-center" style="width:38px; font-weight:700;">${p.caseCount || '-'}</td>
          <td class="text-right" style="width:72px; color:#334155;">₹ ${subAmt.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
          <td class="text-center" style="width:42px; color:${packStr !== '-' ? '#0284C7' : '#94A3B8'}; font-weight:600;">${packStr}</td>
          <td class="text-center" style="width:42px; color:${taxStr !== '-' ? '#0F172A' : '#94A3B8'}; font-weight:600;">${taxStr}</td>
          <td class="text-right" style="font-weight:800; width:82px; color:#0F172A;">₹ ${amt.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
        </tr>
      `;
    }).join('');

    return `
      <div class="print-page ${isFinalPage ? 'final-page' : ''}">
        ${
          isFirstPage
            ? `
        <!-- Full Header Banner (Page 1) -->
        <div class="company-banner">
          <div>
            <div class="comp-name">BUSSY BEE</div>
            <div class="comp-sub">Wholesale & Retail Trading • Sivakasi</div>
            <div class="report-heading">PARTICULARS BILLS MASTER REPORT</div>
            ${dateRangeText ? `<div class="date-badge">${dateRangeText}</div>` : ''}
          </div>
          <div class="meta-box">
            <div>Generated: <span class="meta-bold">${currentDate} ${currentTime}</span></div>
            <div>Total Records: <span class="meta-bold">${particulars.length} Bills</span></div>
            <div>Page: <span class="meta-bold">1 of ${totalPages}</span></div>
          </div>
        </div>

        <!-- Summary Metrics (Page 1) -->
        <div class="kpi-summary-grid">
          <div class="kpi-card">
            <div class="kpi-title">Total Bills Count</div>
            <div class="kpi-val">${particulars.length}</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-title">Total Cases Billed</div>
            <div class="kpi-val" style="color:#0B4DB7;">${overallCasesSum}</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-title">Total Billed Amount</div>
            <div class="kpi-val" style="color:#16A34A;">₹ ${overallTotalSum.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
          </div>
        </div>`
            : `
        <!-- Compact Header (Subsequent Pages) -->
        <div class="subsequent-header">
          <div style="display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #0F172A; padding-bottom: 4px; margin-bottom: 5px;">
            <div>
              <span style="font-size: 15px; font-weight: 900; color: #0B4DB7;">BUSSY BEE</span>
              <span style="font-size: 10.5px; font-weight: 700; color: #475569; margin-left: 8px;">• PARTICULARS BILLS MASTER REPORT</span>
              ${dateRangeText ? `<span class="date-badge" style="margin-left: 8px; font-size: 9px; padding: 1px 6px;">${dateRangeText}</span>` : ''}
            </div>
            <div style="font-size: 9.5px; color: #334155; font-weight: 700;">
              <span>Date: ${currentDate}</span> | <span>Records: ${startIndex + 1} - ${startIndex + pageItems.length}</span> | <span>Page ${pageIdx + 1} of ${totalPages}</span>
            </div>
          </div>
        </div>`
        }

        <!-- Master Particulars Table -->
        <table class="data-table">
          <thead>
            <tr>
              <th class="text-center" style="width:26px;">#</th>
              <th class="text-center" style="width:52px;">Bill No</th>
              <th class="text-center" style="width:65px;">Date</th>
              <th style="width:140px;">Customer Name</th>
              <th style="width:120px;">Product Name</th>
              <th class="text-center" style="width:38px;">Cases</th>
              <th class="text-right" style="width:72px;">Subtotal</th>
              <th class="text-center" style="width:42px;">Packing</th>
              <th class="text-center" style="width:42px;">Tax</th>
              <th class="text-right" style="width:82px;">Net Total</th>
            </tr>
          </thead>
          <tbody>
            ${pageRowsHtml || '<tr><td colspan="10" class="text-center" style="padding:18px; color:#64748B;">No bill records found for the selected period.</td></tr>'}
          </tbody>
          <tfoot>
            <!-- Page Total Row (Bottom of EVERY page) -->
            <tr class="page-total-row">
              <td colspan="5" class="text-right" style="padding-right:8px;">PAGE ${pageIdx + 1} TOTAL (${pageItems.length} Bills):</td>
              <td class="text-center">${pageCasesSum}</td>
              <td class="text-right">₹ ${pageSubtotalSum.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
              <td colspan="2"></td>
              <td class="text-right">₹ ${pageTotalSum.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
            </tr>

            <!-- Final Page Only: OVERALL GRAND TOTAL -->
            ${
              isFinalPage
                ? `
            <tr class="grand-total-row">
              <td colspan="5" class="text-right" style="padding-right:8px;">OVERALL GRAND TOTAL (${particulars.length} Bills):</td>
              <td class="text-center">${overallCasesSum}</td>
              <td class="text-right">₹ ${overallSubtotalSum.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
              <td colspan="2"></td>
              <td class="text-right">₹ ${overallTotalSum.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
            </tr>`
                : ''
            }
          </tfoot>
        </table>

        ${
          isFinalPage
            ? `
        <!-- Signature Section (Final Page Only) -->
        <div class="signature-section">
          <div class="sig-box">
            <div class="sig-line"></div>
            <div class="sig-label">Prepared By</div>
          </div>
          <div class="sig-box">
            <div class="sig-line"></div>
            <div class="sig-label">Checked & Verified By</div>
          </div>
          <div class="sig-box">
            <div class="sig-line"></div>
            <div class="sig-label">Authorized Signatory</div>
          </div>
        </div>`
            : ''
        }
      </div>
    `;
  }).join('');

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Particulars Bills Master Report - ${currentDate}</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 6mm 8mm;
    }
    *, *:before, *:after {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }
    html, body {
      background: #ffffff;
      color: #000000;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    .print-page {
      width: 100%;
      box-sizing: border-box;
      page-break-after: always;
      break-after: page;
      padding: 0;
    }
    .print-page:last-child,
    .print-page.final-page {
      page-break-after: auto;
      break-after: auto;
    }
    @media screen {
      .print-page {
        margin-bottom: 25px;
        padding-bottom: 25px;
        border-bottom: 2px dashed #94A3B8;
      }
      .print-page:last-child {
        margin-bottom: 0;
        padding-bottom: 0;
        border-bottom: none;
      }
    }
    @media print {
      .print-page {
        margin: 0;
        border: none;
        padding: 0;
        page-break-after: always;
        break-after: page;
      }
      .print-page:last-child,
      .print-page.final-page {
        page-break-after: auto;
        break-after: auto;
      }
    }
    .company-banner {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 2px solid #0F172A;
      padding-bottom: 4px;
      margin-bottom: 4px;
    }
    .comp-name {
      font-size: 19px;
      font-weight: 900;
      letter-spacing: -0.01em;
      color: #0B4DB7;
      line-height: 1.1;
    }
    .comp-sub {
      font-size: 9px;
      font-weight: 700;
      color: #475569;
      text-transform: uppercase;
      letter-spacing: 0.08em;
    }
    .report-heading {
      font-size: 12px;
      font-weight: 800;
      color: #0F172A;
      margin-top: 2px;
    }
    .date-badge {
      display: inline-block;
      background-color: #EFF6FF;
      color: #0B4DB7;
      border: 1px solid #BFDBFE;
      padding: 1px 6px;
      border-radius: 4px;
      font-size: 9.5px;
      font-weight: 700;
      margin-top: 2px;
    }
    .meta-box {
      text-align: right;
      font-size: 9.5px;
      color: #334155;
      line-height: 1.35;
    }
    .meta-bold {
      font-weight: 700;
      color: #000000;
    }
    .kpi-summary-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 6px;
      margin-bottom: 5px;
    }
    .kpi-card {
      border: 1px solid #CBD5E1;
      border-radius: 4px;
      padding: 3px 6px;
      background-color: #F8FAFC;
    }
    .kpi-title {
      font-size: 7.5px;
      font-weight: 700;
      color: #64748B;
      text-transform: uppercase;
      line-height: 1.2;
    }
    .kpi-val {
      font-size: 11.5px;
      font-weight: 900;
      color: #0F172A;
      margin-top: 1px;
    }
    .data-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 9.5px;
      border: 1.5px solid #0F172A;
      table-layout: fixed;
    }
    thead {
      display: table-header-group;
    }
    tfoot {
      display: table-row-group;
    }
    tr {
      page-break-inside: avoid;
    }
    .data-table th {
      background-color: #0F172A;
      color: #FFFFFF;
      font-weight: 800;
      font-size: 9px;
      padding: 4px 3px;
      border: 1px solid #0F172A;
      text-align: left;
      letter-spacing: 0.02em;
    }
    .data-table td {
      padding: 0 3px;
      border: 1px solid #CBD5E1;
      vertical-align: middle;
    }
    .data-row {
      height: 28px;
    }
    .text-center {
      text-align: center !important;
    }
    .text-right {
      text-align: right !important;
    }
    .page-total-row td {
      background-color: #F1F5F9 !important;
      color: #0F172A !important;
      border: 1px solid #CBD5E1 !important;
      font-size: 9.5px;
      font-weight: 800;
      padding: 3px 3px;
      height: 23px;
    }
    .grand-total-row td {
      background-color: #0F172A !important;
      color: #FFFFFF !important;
      border: 1px solid #0F172A !important;
      font-size: 10px;
      font-weight: 900;
      padding: 4px 3px;
      height: 24px;
    }
    .signature-section {
      display: flex;
      justify-content: space-between;
      margin-top: 10px;
      padding: 0 15px;
      page-break-inside: avoid;
    }
    .sig-box {
      text-align: center;
      width: 160px;
    }
    .sig-line {
      border-top: 1px solid #000000;
      margin-bottom: 3px;
    }
    .sig-label {
      font-size: 9px;
      font-weight: 700;
      color: #334155;
    }
  </style>
</head>
<body>
  ${pagesHtml}
</body>
</html>
  `;
};

export const printParticularsListDirectly = (particulars: any[], dateRangeText?: string) => {
  const htmlContent = generateParticularsListPrintHtml(particulars, dateRangeText);
  triggerBrowserPrint(htmlContent);
};

/**
 * Print Companies List (A4 Standard)
 */
export const generateCompaniesListPrintHtml = (companies: any[]): string => {
  const currentDate = new Date().toLocaleDateString('en-GB').replace(/\//g, '-');
  const rowsHtml = companies.map((c, idx) => {
    const isEven = idx % 2 === 1;
    return `
    <tr style="background-color: ${isEven ? '#F8FAFC' : '#FFFFFF'};">
      <td class="text-center" style="width:40px; border: 1px solid #CBD5E1; padding: 6px;">${idx + 1}</td>
      <td style="font-weight:700; color:#0F172A; border: 1px solid #CBD5E1; padding: 6px 8px;">${c.name}</td>
      <td style="color:#334155; border: 1px solid #CBD5E1; padding: 6px 8px;">${c.gstin || '-'}</td>
      <td style="color:#475569; border: 1px solid #CBD5E1; padding: 6px 8px;">${c.address || '-'}</td>
    </tr>
  `;
  }).join('');

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Companies List - ${currentDate}</title>
  <style>
    @page { size: A4 portrait; margin: 8mm 10mm; }
    *, *:before, *:after { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; margin:0; padding:8px; color:#0F172A; }
    .header { display: flex; justify-content: space-between; border-bottom: 2px solid #0F172A; padding-bottom: 8px; margin-bottom: 12px; }
    .table { width: 100%; border-collapse: collapse; font-size: 11.5px; border: 1px solid #0F172A; }
    .table th { background: #0F172A; color:#FFFFFF; border: 1px solid #0F172A; padding: 7px; font-weight: 800; font-size: 11px; text-transform: uppercase; }
    .table td { border: 1px solid #CBD5E1; padding: 6px; }
    .text-center { text-align: center; }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div style="font-size:24px; font-weight:900; color:#0B4DB7;">BUSSY BEE</div>
      <h2 style="font-size:15px; margin-top:2px;">COMPANIES DIRECTORY</h2>
    </div>
    <div style="text-align:right; font-size:11.5px;">
      <div>Date: <b>${currentDate}</b></div>
      <div>Total Companies: <b>${companies.length}</b></div>
    </div>
  </div>
  <table class="table">
    <thead>
      <tr>
        <th class="text-center">#</th>
        <th>Company Name</th>
        <th>GSTIN</th>
        <th>Address</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml || '<tr><td colspan="4" class="text-center" style="padding:16px;">No companies found.</td></tr>'}
    </tbody>
  </table>
</body>
</html>
  `;
};

export const printCompaniesListDirectly = (companies: any[]) => {
  const htmlContent = generateCompaniesListPrintHtml(companies);
  triggerBrowserPrint(htmlContent);
};

/**
 * Print Products List (A4 Standard)
 */
export const generateProductsListPrintHtml = (products: any[]): string => {
  const currentDate = new Date().toLocaleDateString('en-GB').replace(/\//g, '-');
  const rowsHtml = products.map((p, idx) => {
    const isEven = idx % 2 === 1;
    return `
    <tr style="background-color: ${isEven ? '#F8FAFC' : '#FFFFFF'};">
      <td class="text-center" style="width:40px; border: 1px solid #CBD5E1; padding: 6px;">${idx + 1}</td>
      <td style="font-weight:700; color:#0F172A; border: 1px solid #CBD5E1; padding: 6px 8px;">${p.name}</td>
      <td class="text-center" style="color:#64748B; border: 1px solid #CBD5E1; padding: 6px;">${p.hsnCode || '-'}</td>
      <td style="text-align:right; font-weight:700; color:#0B4DB7; border: 1px solid #CBD5E1; padding: 6px 8px;">₹ ${(parseFloat(p.rate) || 0).toFixed(2)}</td>
    </tr>
  `;
  }).join('');

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Products Catalog - ${currentDate}</title>
  <style>
    @page { size: A4 portrait; margin: 8mm 10mm; }
    *, *:before, *:after { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; margin:0; padding:8px; color:#0F172A; }
    .header { display: flex; justify-content: space-between; border-bottom: 2px solid #0F172A; padding-bottom: 8px; margin-bottom: 12px; }
    .table { width: 100%; border-collapse: collapse; font-size: 11.5px; border: 1px solid #0F172A; }
    .table th { background: #0F172A; color:#FFFFFF; border: 1px solid #0F172A; padding: 7px; font-weight: 800; font-size: 11px; text-transform: uppercase; }
    .table td { border: 1px solid #CBD5E1; padding: 6px; }
    .text-center { text-align: center; }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div style="font-size:24px; font-weight:900; color:#0B4DB7;">BUSSY BEE</div>
      <h2 style="font-size:15px; margin-top:2px;">PRODUCTS PRICE CATALOG</h2>
    </div>
    <div style="text-align:right; font-size:11.5px;">
      <div>Date: <b>${currentDate}</b></div>
      <div>Total Products: <b>${products.length}</b></div>
    </div>
  </div>
  <table class="table">
    <thead>
      <tr>
        <th class="text-center">#</th>
        <th>Product Name</th>
        <th class="text-center">HSN Code</th>
        <th style="text-align:right;">Default Rate</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml || '<tr><td colspan="4" class="text-center" style="padding:16px;">No products found.</td></tr>'}
    </tbody>
  </table>
</body>
</html>
  `;
};

export const printProductsListDirectly = (products: any[]) => {
  const htmlContent = generateProductsListPrintHtml(products);
  triggerBrowserPrint(htmlContent);
};

/**
 * Reusable hidden-iframe print helper with image loading support
 */
const triggerBrowserPrint = (htmlContent: string) => {
  let iframe = document.getElementById('bussybee-print-iframe') as HTMLIFrameElement | null;
  if (!iframe) {
    iframe = document.createElement('iframe');
    iframe.id = 'bussybee-print-iframe';
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);
  }

  const doc = iframe.contentWindow?.document || iframe.contentDocument;
  if (doc) {
    doc.open();
    doc.write(htmlContent);
    doc.close();

    const doPrint = () => {
      setTimeout(() => {
        iframe?.contentWindow?.focus();
        iframe?.contentWindow?.print();
      }, 150);
    };

    // Wait for all images in the print document to load
    const images = Array.from(doc.images);
    if (images.length === 0) {
      doPrint();
    } else {
      let loaded = 0;
      const total = images.length;
      const checkAllLoaded = () => {
        loaded++;
        if (loaded >= total) {
          doPrint();
        }
      };

      images.forEach((img) => {
        if (img.complete) {
          checkAllLoaded();
        } else {
          img.onload = checkAllLoaded;
          img.onerror = checkAllLoaded;
        }
      });

      // Safety timeout
      setTimeout(doPrint, 1200);
    }
  }
};
