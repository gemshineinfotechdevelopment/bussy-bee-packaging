import html2pdf from 'html2pdf.js';
import {
  generateBillHtml,
  generateLedgerWhatsAppPdfHtml,
  generateParticularsListPrintHtml,
  generateCustomerListPrintHtml,
} from './printUtils';
import type { BillPrintData } from '../components/BillPrintTemplate';
import { formatStateName } from './billFormatters';
import { ParticularsApi, SettingsApi, WhatsAppApi } from '../services/api';

const blobToBase64DataUrl = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = (e) => reject(e);
    reader.readAsDataURL(file);
  });

const triggerLocalPdfDownload = (pdfFile: File, cleanFileName: string) => {
  try {
    const blobUrl = URL.createObjectURL(pdfFile);
    const downloadLink = document.createElement('a');
    downloadLink.href = blobUrl;
    downloadLink.download = cleanFileName;
    document.body.appendChild(downloadLink);
    downloadLink.click();
    document.body.removeChild(downloadLink);
    setTimeout(() => URL.revokeObjectURL(blobUrl), 10000);
  } catch (dErr) {
    console.warn('[Direct PDF Download failed]:', dErr);
  }
};

/**
 * Normalizes phone numbers for WhatsApp (adds 91 if 10-digit Indian number)
 */
export const normalizeWhatsAppPhone = (phone?: string): string => {
  if (!phone) return '';
  const digits = String(phone).replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  if (digits.length > 10 && digits.startsWith('0')) return `91${digits.slice(1)}`;
  return digits;
};

/**
 * Generates an in-memory PDF Blob from raw HTML using html2pdf.js matching exact A4 print format
 */
export const generatePdfBlobFromHtml = async (html: string, fileName: string): Promise<File | null> => {
  return new Promise((resolve) => {
    try {
      const cleanFileName = fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`;
      const isLandscape = html.includes('size: A4 landscape') || html.includes('landscape');
      const isBillEstimate = html.includes('class="bill-wrapper"');
      // For A4 Estimate Bill with 1cm (10mm) margins all around, content width = 190mm (718px at 96dpi)
      const targetWidth = isLandscape ? 1123 : (isBillEstimate ? 718 : 794);
      const targetHeight = isLandscape ? 794 : (isBillEstimate ? 1036 : 1123);
      const pdfMargin = isBillEstimate ? 10 : 0;

      const iframe = document.createElement('iframe');
      iframe.style.position = 'fixed';
      iframe.style.top = '0';
      iframe.style.left = '0';
      iframe.style.width = `${targetWidth}px`;
      iframe.style.height = `${targetHeight}px`;
      iframe.style.zIndex = '-99999';
      iframe.style.opacity = '1';
      iframe.style.visibility = 'visible';
      iframe.style.border = 'none';
      iframe.style.pointerEvents = 'none';
      document.body.appendChild(iframe);

      const doc = iframe.contentDocument || iframe.contentWindow?.document;
      if (!doc) {
        if (document.body.contains(iframe)) document.body.removeChild(iframe);
        resolve(null);
        return;
      }

      doc.open();
      doc.write(html);
      doc.close();

      if (doc.body) {
        doc.body.style.width = `${targetWidth}px`;
        doc.body.style.margin = '0';
        doc.body.style.padding = '0';
        doc.body.style.backgroundColor = '#FFFFFF';
      }

      // Wait for all embedded images (e.g. logo) + layout settle before html2pdf capture
      const imgs = Array.from(doc.images);
      const imagePromises = imgs.map(
        (img) =>
          new Promise<void>((res) => {
            if (img.complete) return res();
            img.onload = () => res();
            img.onerror = () => res();
          })
      );

      Promise.all(imagePromises).then(() => {
        setTimeout(async () => {
        try {
          const target = isBillEstimate ? (doc.querySelector('.bill-wrapper') as HTMLElement || doc.body) : doc.body;
          const headStyles = Array.from(doc.head?.querySelectorAll('style') || [])
            .map((s) => s.textContent || '')
            .join('\n');
          if (headStyles.trim()) {
            const styleEl = doc.createElement('style');
            styleEl.textContent = headStyles
              .replace(/@page\s*\{[^}]*\}/gi, '')
              .replace(/@media\s+print\s*\{[\s\S]*?\}\s*\}/gi, '');
            target.prepend(styleEl);
          }
          const opt = {
            margin: pdfMargin,
            filename: cleanFileName,
            image: { type: 'jpeg', quality: 0.98 },
            html2canvas: {
              scale: 2,
              useCORS: true,
              logging: false,
              backgroundColor: '#FFFFFF',
              windowWidth: targetWidth,
              scrollX: 0,
              scrollY: 0,
            },
            jsPDF: {
              unit: 'mm',
              format: 'a4',
              orientation: isLandscape ? 'landscape' : 'portrait',
            },
            pagebreak: {
              mode: ['css', 'legacy'],
              after: ['.print-page', '.page-break-after'],
              avoid: ['tr', '.data-row', '.sig-section', '.signature-section', '.company-banner', '.kpi-summary-grid', '.page-total-row', '.grand-total-row'],
            },
          };

          const worker = (html2pdf() as any).set(opt).from(target);
          const pdfBlob: Blob = await worker.output('blob');

          if (document.body.contains(iframe)) {
            document.body.removeChild(iframe);
          }

          if (pdfBlob && pdfBlob.size > 200) {
            resolve(new File([pdfBlob], cleanFileName, { type: 'application/pdf' }));
          } else {
            console.warn('[PDF Gen] Generated PDF Blob is too small or empty');
            resolve(null);
          }
        } catch (err) {
          console.error('[PDF Generation Worker Error]:', err);
          if (document.body.contains(iframe)) {
            document.body.removeChild(iframe);
          }
          resolve(null);
        }
        }, 300);
      });
    } catch (e) {
      console.error('[PDF Gen Error]:', e);
      resolve(null);
    }
  });
};

/**
 * Base dispatcher: tries Web Share API with attached PDF File;
 * falls back to direct WhatsApp Web/App URL with pre-filled message
 * AND automatically downloads the exact same generated PDF file on Desktop browsers.
 */
export interface ShareWhatsAppResult {
  sentDirect: boolean;
  notConnected?: boolean;
  error?: string;
}

export interface WhatsAppPayload {
  title: string;
  text: string;
  fileName: string;
  html: string;
  phone?: string;
  billId?: string;
}

/**
 * Generates a PDF file from rendered HTML and triggers a browser download directly.
 */
export const downloadPdfFromHtml = async (html: string, fileName: string): Promise<boolean> => {
  const cleanFileName = fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`;
  const pdfFile = await generatePdfBlobFromHtml(html, cleanFileName);
  if (!pdfFile) return false;
  triggerLocalPdfDownload(pdfFile, cleanFileName);
  return true;
};

export const shareToWhatsApp = async (options: {
  title: string;
  text: string;
  fileName: string;
  html?: string;
  phone?: string;
  billId?: string;
}): Promise<ShareWhatsAppResult> => {
  const { title, text, fileName, html, phone, billId } = options;
  const cleanFileName = fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`;
  const cleanPhone = normalizeWhatsAppPhone(phone);

  let pdfFile: File | null = null;
  let base64DataUrl = '';
  if (html) {
    pdfFile = await generatePdfBlobFromHtml(html, cleanFileName);
    if (pdfFile) {
      try {
        base64DataUrl = await blobToBase64DataUrl(pdfFile);
      } catch (b64Err) {
        console.warn('[PDF base64 conversion warning]:', b64Err);
      }
    }
  }

  // 1. If a specific customer phone number is provided:
  // Always deliver directly via linked WhatsApp session (short bill text + attached PDF file)
  // NEVER fall back to downloading the PDF onto the PC or opening wa.me text-only links
  if (cleanPhone) {
    if (html && !base64DataUrl) {
      return { sentDirect: false, error: 'Failed to generate bill PDF file. Please try again.' };
    }

    try {
      const directRes = await WhatsAppApi.send({
        phone: cleanPhone,
        text,
        pdfBase64: base64DataUrl || undefined,
        fileName: cleanFileName,
      });

      if (directRes?.sent) {
        // Also persist PDF in Particular record if billId exists
        if (billId && base64DataUrl) {
          ParticularsApi.uploadPdf(billId, base64DataUrl, cleanFileName).catch(() => {});
        }
        return { sentDirect: true };
      }

      if (directRes?.notConnected) {
        return {
          sentDirect: false,
          notConnected: true,
          error: directRes.error || 'WhatsApp is not linked yet. Please scan QR to send PDF.',
        };
      }

      return {
        sentDirect: false,
        error: directRes?.error || 'Failed to send PDF to WhatsApp.',
      };
    } catch (directErr: any) {
      console.error('[WhatsApp Direct Send Error]:', directErr);
      return {
        sentDirect: false,
        error: directErr?.message || 'WhatsApp server request failed. Check that the backend server is running.',
      };
    }
  }

  // 2. Try Native Web Share API if device/browser supports file sharing and NO phone is targeted
  if (pdfFile && navigator.canShare && navigator.canShare({ files: [pdfFile] })) {
    try {
      await navigator.share({
        files: [pdfFile],
        title,
        text,
      });
      return { sentDirect: true };
    } catch (err: any) {
      if (err.name !== 'AbortError') {
        console.warn('[WebShare API failed, falling back to WhatsApp URL]:', err);
      } else {
        return { sentDirect: false };
      }
    }
  }

  // 3. Direct PDF Download fallback for Desktop browsers:
  if (pdfFile) {
    triggerLocalPdfDownload(pdfFile, cleanFileName);
  }

  // 4. General WhatsApp URL fallback
  const encodedText = encodeURIComponent(text);
  const waUrl = `https://api.whatsapp.com/send?text=${encodedText}`;
  window.open(waUrl, '_blank');
  return { sentDirect: false };
};

/**
 * Builds the message caption, PDF filename, and HTML document for a Particular Bill.
 */
export const buildBillWhatsAppPayload = (bill: BillPrintData, phone?: string): WhatsAppPayload => {
  const targetPhone = phone || bill.customerMobile || bill.customerPhone || '';

  // 1. Calculate Subtotal from Products or bill.amount
  const prodSubtotal = (bill.products || []).reduce((acc, p) => {
    const amt = parseFloat(String(p.amount).replace(/,/g, '')) || 0;
    return acc + amt;
  }, 0);
  const subtotal = prodSubtotal > 0 ? prodSubtotal : (parseFloat(String(bill.amount || bill.total || '0').replace(/,/g, '')) || 0);

  // 2. Discount calculation
  const rawDiscStr = String(bill.discount ?? '').trim();
  const cleanDisc = rawDiscStr.replace(/[^0-9.]/g, '');
  const discNum = parseFloat(cleanDisc) || 0;
  let discountAmt = 0;
  let discountLabel = 'Discount Amount';
  if (discNum > 0) {
    const isDiscFlat = rawDiscStr.startsWith('₹') || rawDiscStr.toLowerCase().includes('rs');
    if (rawDiscStr.includes('%') || (!isDiscFlat && discNum <= 100)) {
      discountAmt = (subtotal * discNum) / 100;
      discountLabel = `Discount Amount (${cleanDisc}%)`;
    } else {
      discountAmt = discNum;
      discountLabel = `Discount Amount (₹${discNum.toLocaleString('en-IN')})`;
    }
  }

  // 3. Packing calculation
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

  // 4. Tax calculation
  const rawTaxStr = String(bill.tax ?? '').trim().replace(/[^0-9.]/g, '');
  const taxNum = parseFloat(rawTaxStr) || 0;
  let taxAmt = 0;
  if (taxNum > 0) {
    taxAmt = taxNum;
  }

  // 5. Grand Total calculation with mathematical Round Off (.5 & above rounds up (+1), below .5 rounds down)
  const calculatedTotal = Math.max(0, subtotal - discountAmt + packingAmt + taxAmt);
  const roundedTotalNum = Math.round(calculatedTotal);
  const roundOffDiff = roundedTotalNum - calculatedTotal;
  const formattedTotal = roundedTotalNum.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const totalQuantity = (bill.products || []).reduce((acc, p) => {
    const q = parseFloat(String(p.quantity).replace(/,/g, '')) || 0;
    return acc + q;
  }, 0);
  const primaryUnit = (bill.products && bill.products.length > 0 && bill.products[0].pktUnit && bill.products[0].pktUnit !== '-')
    ? bill.products[0].pktUnit
    : 'nos';

  const custPhone = targetPhone || bill.customerMobile || bill.customerPhone || bill.phone || '';
  const custAddr = bill.customerAddress && bill.customerAddress.trim() ? bill.customerAddress.trim() : '';

  // 6. Short, crisp Product Items list (sent above the full A4 PDF attachment)
  const itemsText = (bill.products || []).length > 0
    ? (bill.products || [])
        .map((p, i) => {
          const qty = p.quantity || '0';
          const rateVal = parseFloat(String(p.rate).replace(/,/g, '')) || 0;
          const amtVal = parseFloat(String(p.amount).replace(/,/g, '')) || 0;
          const unitStr = p.pktUnit && p.pktUnit !== '-' ? p.pktUnit : 'nos';
          return `${i + 1}. *${p.particular}* - ${qty} ${unitStr} @ ₹${rateVal.toFixed(2)} = *₹${amtVal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}*`;
        })
        .join('\n')
    : '-';

  // 7. Short structured summary sent together with the PDF attachment
  const compHeader = (bill.companyName && bill.companyName !== 'BUSSY BEE' ? bill.companyName : (typeof window !== 'undefined' ? localStorage.getItem('bussy_bee_company_name') : null) || 'SRI SHANMUGA TRADERS').toUpperCase();
  const stateLabel = formatStateName(bill.customerState);
  const text = `*${compHeader} - ESTIMATE (#${bill.billNo || '-'})*
Date: ${bill.date || '-'}
Customer: *${bill.customerName || '-'}*${custAddr ? ` (${custAddr})` : ''}${stateLabel && stateLabel !== '-' ? `\nState: ${stateLabel}` : ''}${bill.transport && bill.transport !== '-' ? `\nTransport: ${bill.transport}` : ''}${(bill as any).lrNo && (bill as any).lrNo !== '-' ? ` | LR: ${(bill as any).lrNo}` : ''}
----------------------------------------
*ITEMS (${totalQuantity} ${primaryUnit}):*
${itemsText}
----------------------------------------
Subtotal: ₹${subtotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
${discountAmt > 0 ? `${discountLabel}: -₹${discountAmt.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}\n` : ''}${packingAmt > 0 ? `${packingLabel}: +₹${packingAmt.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}\n` : ''}${taxAmt > 0 ? `Tax: +₹${taxAmt.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}\n` : ''}${Math.abs(roundOffDiff) > 0.001 ? `Round Off: ${roundOffDiff >= 0 ? `+₹${roundOffDiff.toFixed(2)}` : `-₹${Math.abs(roundOffDiff).toFixed(2)}`}\n` : ''}*NET TOTAL: ₹${formattedTotal}*
----------------------------------------
_Please find the detailed Estimate Bill PDF attached below._
*${compHeader}*`;

  return {
    title: `Bill #${bill.billNo} - ${bill.customerName}`,
    text,
    fileName: `Bill-${bill.billNo}-${(bill.customerName || 'Customer').replace(/[^a-zA-Z0-9]/g, '_')}.pdf`,
    html: generateBillHtml(bill),
    phone: custPhone,
    billId: bill._id || bill.id,
  };
};

/**
 * 1. Share Particular Bill on WhatsApp matching exact printed invoice format
 */
export const shareBillOnWhatsApp = async (bill: BillPrintData, phone?: string) => {
  const payload = buildBillWhatsAppPayload(bill, phone);
  if (!normalizeWhatsAppPhone(payload.phone)) {
    return {
      sentDirect: false,
      error: `Customer mobile number is missing for ${bill.customerName || 'this bill'}. Please add a valid mobile number first.`,
    };
  }
  return await shareToWhatsApp(payload);
};

/**
 * Builds the message caption, PDF filename, and HTML document for an Account Ledger Statement.
 */
export const buildLedgerWhatsAppPayload = async (
  customerName: string,
  accountDetails: any[],
  fromDate?: string,
  toDate?: string,
  phone?: string
): Promise<WhatsAppPayload> => {
  const totalDebit = accountDetails.reduce((sum, r) => sum + (parseFloat(String(r.debit).replace(/,/g, '')) || 0), 0);
  const totalCredit = accountDetails.reduce((sum, r) => sum + (parseFloat(String(r.credit).replace(/,/g, '')) || 0), 0);
  const netBalance = totalDebit - totalCredit;

  const dateRangeStr = fromDate || toDate ? ` (${fromDate || 'Start'} to ${toDate || 'Present'})` : '';

  const text = `*BUSSY BEE - ACCOUNT STATEMENT* 📊
----------------------------------------
*Customer:* ${customerName}${dateRangeStr}
*Total Transactions:* ${accountDetails.length}
----------------------------------------
*Total Debit (Bills):* ₹${totalDebit.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
*Total Credit (Received):* ₹${totalCredit.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
*NET BALANCE:* ₹${netBalance.toLocaleString('en-IN', { minimumFractionDigits: 2 })} ${netBalance > 0 ? '(Due)' : netBalance < 0 ? '(Advance)' : '(Settled)'}
----------------------------------------
_Generated on ${new Date().toLocaleDateString('en-GB')}_
*Bussy Bee*`;

  let companyName =
    (typeof window !== 'undefined' ? localStorage.getItem('bussy_bee_company_name') : null) || '';
  if (!companyName.trim()) {
    try {
      const settingsRes = await SettingsApi.getSettings();
      if (settingsRes?.companyName) {
        companyName = settingsRes.companyName;
        if (typeof window !== 'undefined') {
          localStorage.setItem('bussy_bee_company_name', settingsRes.companyName);
        }
      }
    } catch {}
  }

  const rangeLabel = fromDate || toDate ? `${fromDate || ''} - ${toDate || ''}` : undefined;
  const html = generateLedgerWhatsAppPdfHtml(
    customerName,
    accountDetails,
    rangeLabel,
    companyName || 'Sri Shanmuga Traders'
  );

  return {
    title: `Account Statement - ${customerName}`,
    text,
    fileName: `Ledger-${customerName.replace(/[^a-zA-Z0-9]/g, '_')}.pdf`,
    html,
    phone,
  };
};

/**
 * 2. Share Account Ledger Statement on WhatsApp
 */
export const shareLedgerOnWhatsApp = async (
  customerName: string,
  accountDetails: any[],
  fromDate?: string,
  toDate?: string,
  phone?: string
) => {
  const payload = await buildLedgerWhatsAppPayload(customerName, accountDetails, fromDate, toDate, phone);
  return await shareToWhatsApp(payload);
};

/**
 * Builds the message caption, PDF filename, and HTML document for a Particulars Bills List.
 */
export const buildParticularsListWhatsAppPayload = (
  customerName: string,
  particularDetails: any[],
  fromDate?: string,
  toDate?: string,
  phone?: string
): WhatsAppPayload => {
  const totalAmount = particularDetails.reduce(
    (sum, r) => sum + (parseFloat(String(r.total || r.amount).replace(/,/g, '')) || 0),
    0
  );
  const totalCases = particularDetails.reduce(
    (sum, r) => sum + (parseFloat(String(r.caseCount).replace(/,/g, '')) || 0),
    0
  );

  const text = `*BUSSY BEE - PARTICULAR BILLS STATEMENT* 📋
----------------------------------------
*Customer:* ${customerName}
*Total Bills:* ${particularDetails.length}
*Total Cases:* ${totalCases}
*Total Billed Amount:* ₹${totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
----------------------------------------
_Generated on ${new Date().toLocaleDateString('en-GB')}_
*Bussy Bee*`;

  const rangeLabel = fromDate || toDate ? `${fromDate || ''} - ${toDate || ''}` : undefined;
  const html = generateParticularsListPrintHtml(particularDetails, rangeLabel);
  return {
    title: `Particulars List - ${customerName}`,
    text,
    fileName: `Particulars-${customerName.replace(/[^a-zA-Z0-9]/g, '_')}.pdf`,
    html,
    phone,
  };
};

/**
 * 3. Share Particulars Statement / List on WhatsApp
 */
export const shareParticularsListOnWhatsApp = async (
  customerName: string,
  particularDetails: any[],
  fromDate?: string,
  toDate?: string,
  phone?: string
) => {
  const payload = buildParticularsListWhatsAppPayload(customerName, particularDetails, fromDate, toDate, phone);
  return await shareToWhatsApp(payload);
};

/**
 * 4. Share Customer List / Master Report on WhatsApp
 */
export const shareCustomerListOnWhatsApp = async (
  customers: any[],
  reportTitle: string = 'Customers Master Report',
  fromDate?: string,
  toDate?: string,
  phone?: string
) => {
  const totalCustomers = customers.length;
  const totalDebit = customers.reduce((acc, c) => acc + (parseFloat(c.totalDebit) || 0), 0);
  const totalCredit = customers.reduce((acc, c) => acc + (parseFloat(c.totalCredit) || 0), 0);
  const totalDue = customers.reduce((acc, c) => acc + (parseFloat(c.pendingDue) || 0), 0);

  const text = `*BUSSY BEE - CUSTOMERS MASTER REPORT* 👥
----------------------------------------
*Title:* ${reportTitle}
*Total Customers:* ${totalCustomers}
*Total Purchases (Debit):* ₹${totalDebit.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
*Total Received (Credit):* ₹${totalCredit.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
*Total Pending Due:* ₹${totalDue.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
----------------------------------------
_Generated on ${new Date().toLocaleDateString('en-GB')}_
*Bussy Bee*`;

  const rangeLabel = fromDate || toDate ? `${fromDate || ''} - ${toDate || ''}` : undefined;
  const html = generateCustomerListPrintHtml(customers, reportTitle, rangeLabel);
  await shareToWhatsApp({
    title: reportTitle,
    text,
    fileName: `Customers-Report-${reportTitle.replace(/[^a-zA-Z0-9]/g, '_')}.pdf`,
    html,
    phone,
  });
};
