import type { Request, Response, NextFunction } from 'express';
import { Particular } from '../models/Particular';
import { Customer } from '../models/Customer';
import { AccountLedger } from '../models/AccountLedger';
import { escapeRegex, recalculateCustomerBalance, getParticularNetTotal, parseDateToTimestamp } from '../utils/ledgerUtils';
import { isCloudinaryConfigured, uploadToCloudinary, deleteFromCloudinary } from '../config/cloudinary';

export const getParticulars = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { customerName } = req.query;
    const filter: any = {};
    if (customerName && typeof customerName === 'string' && customerName.trim() !== '' && customerName.toLowerCase() !== 'all') {
      filter.customerName = { $regex: new RegExp(`^${escapeRegex(customerName.trim())}$`, 'i') };
    }

    const particulars = await Particular.find(filter).lean();

    // Sort date-wise descending (today's / newest date first, previous dates below)
    particulars.sort((a: any, b: any) => {
      const timeA = parseDateToTimestamp(a.date) || (a.createdAt ? new Date(a.createdAt).getTime() : 0);
      const timeB = parseDateToTimestamp(b.date) || (b.createdAt ? new Date(b.createdAt).getTime() : 0);
      if (timeB !== timeA) return timeB - timeA;
      const cA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const cB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return cB - cA;
    });

    res.status(200).json({ success: true, count: particulars.length, data: particulars });
  } catch (error) {
    next(error);
  }
};

export const getParticularById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const particular = await Particular.findById(req.params.id);
    if (!particular) {
      res.status(404).json({ success: false, error: 'Particular bill not found' });
      return;
    }
    res.status(200).json({ success: true, data: particular });
  } catch (error) {
    next(error);
  }
};

export const getNextBillNo = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const allParticulars = await Particular.find({}, 'billNo');
    let maxNum = 0;
    for (const p of allParticulars) {
      if (p.billNo) {
        const match = p.billNo.match(/\d+/);
        if (match) {
          const num = parseInt(match[0], 10);
          if (num > maxNum) maxNum = num;
        }
      }
    }
    const nextBillNo = (maxNum + 1).toString().padStart(4, '0');
    res.status(200).json({ success: true, data: { nextBillNo } });
  } catch (error) {
    next(error);
  }
};

export const createParticular = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const {
      customerName,
      customerAddress,
      customerPhone,
      customerGst,
      customerState,
      customerAadhar,
      customerPan,
      bundles,
      caseCount,
      companyName,
      companyAddress,
      companyGst,
      companyPhone,
      traderName,
      traderAddress,
      traderGst,
      traderPhone,
      discount,
      transport,
      lrNo,
      packing,
      billNo,
      tax,
      amount,
      total,
      date,
      products,
    } = req.body;

    let finalBillNo = billNo ? String(billNo).trim() : '';
    if (!finalBillNo) {
      const allParticulars = await Particular.find({}, 'billNo');
      let maxNum = 0;
      for (const p of allParticulars) {
        if (p.billNo) {
          const match = p.billNo.match(/\d+/);
          if (match) {
            const num = parseInt(match[0], 10);
            if (num > maxNum) maxNum = num;
          }
        }
      }
      finalBillNo = (maxNum + 1).toString().padStart(4, '0');
    }

    const bundleVal = bundles ? String(bundles).trim() : (caseCount ? String(caseCount).trim() : '0');

    const particular = await Particular.create({
      customerName: customerName || 'General',
      customerAddress: customerAddress ? String(customerAddress).trim() : '',
      customerPhone: customerPhone ? String(customerPhone).trim() : '',
      customerGst: customerGst ? String(customerGst).trim() : '',
      customerState: customerState ? String(customerState).trim() : '',
      customerAadhar: customerAadhar ? String(customerAadhar).trim() : '',
      customerPan: customerPan ? String(customerPan).trim() : '',
      bundles: bundleVal,
      caseCount: bundleVal,
      companyName: companyName ? String(companyName).trim() : '',
      companyAddress: companyAddress ? String(companyAddress).trim() : '',
      companyGst: companyGst ? String(companyGst).trim() : '',
      companyPhone: companyPhone ? String(companyPhone).trim() : '',
      traderName: traderName ? String(traderName).trim() : (companyName ? String(companyName).trim() : ''),
      traderAddress: traderAddress ? String(traderAddress).trim() : (companyAddress ? String(companyAddress).trim() : ''),
      traderGst: traderGst ? String(traderGst).trim() : (companyGst ? String(companyGst).trim() : ''),
      traderPhone: traderPhone ? String(traderPhone).trim() : (companyPhone ? String(companyPhone).trim() : ''),
      discount: discount || '0',
      transport: transport || '-',
      lrNo: lrNo ? String(lrNo).trim() : '',
      packing: packing || '0',
      billNo: finalBillNo,
      tax: tax || '0',
      amount: amount || total || '0.00',
      total: total || amount || '0.00',
      date: date || new Date().toISOString().split('T')[0],
      products: products || [],
    });

    // Automatically log to Account Ledger using Net Total
    const billTotalNum = getParticularNetTotal(particular);
    if (billTotalNum > 0) {
      const prodNames = (particular.products || []).map((p: any) => p.particular).filter(Boolean).join(', ');
      await AccountLedger.create({
        particularId: String(particular._id),
        billNo: particular.billNo,
        customerName: particular.customerName,
        date: particular.date,
        companyName: prodNames || particular.companyName || '-',
        productName: prodNames || '-',
        address: particular.customerAddress || '',
        debit: billTotalNum.toFixed(2),
        credit: '0.00',
        balance: '0.00',
        paymentMode: '',
        paymentType: '',
        transferredTo: '',
        type: 'BILL',
      });

      await recalculateCustomerBalance(particular.customerName);
    }

    res.status(201).json({
      success: true,
      data: particular,
    });
  } catch (error) {
    next(error);
  }
};

export const updateParticular = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { id } = req.params;
    const existing = await Particular.findById(id);
    if (!existing) {
      res.status(404).json({ success: false, error: 'Particular bill not found' });
      return;
    }

    const oldCustomerName = existing.customerName;

    const {
      customerId,
      customerName,
      customerAddress,
      customerPhone,
      customerGst,
      customerState,
      customerAadhar,
      customerPan,
      bundles,
      caseCount,
      companyName,
      companyAddress,
      companyGst,
      companyPhone,
      traderName,
      traderAddress,
      traderGst,
      traderPhone,
      discount,
      transport,
      lrNo,
      packing,
      billNo,
      tax,
      amount,
      total,
      date,
      products,
    } = req.body;

    const updatedParticular = await Particular.findByIdAndUpdate(
      id,
      {
        ...(customerName !== undefined && { customerName }),
        ...(customerAddress !== undefined && { customerAddress }),
        ...(customerPhone !== undefined && { customerPhone }),
        ...(customerGst !== undefined && { customerGst }),
        ...(customerState !== undefined && { customerState }),
        ...(customerAadhar !== undefined && { customerAadhar }),
        ...(customerPan !== undefined && { customerPan }),
        ...(bundles !== undefined && { bundles }),
        ...(caseCount !== undefined && { caseCount }),
        ...(companyName !== undefined && { companyName }),
        ...(companyAddress !== undefined && { companyAddress }),
        ...(companyGst !== undefined && { companyGst }),
        ...(companyPhone !== undefined && { companyPhone }),
        ...(traderName !== undefined && { traderName }),
        ...(traderAddress !== undefined && { traderAddress }),
        ...(traderGst !== undefined && { traderGst }),
        ...(traderPhone !== undefined && { traderPhone }),
        ...(discount !== undefined && { discount }),
        ...(transport !== undefined && { transport }),
        ...(lrNo !== undefined && { lrNo: String(lrNo).trim() }),
        ...(packing !== undefined && { packing }),
        ...(billNo !== undefined && { billNo: String(billNo).trim() }),
        ...(tax !== undefined && { tax }),
        ...(amount !== undefined && { amount }),
        ...(total !== undefined && { total }),
        ...(date !== undefined && { date }),
        ...(products !== undefined && { products }),
      },
      { new: true, runValidators: true }
    );

    if (!updatedParticular) {
      res.status(404).json({ success: false, error: 'Failed to update particular bill' });
      return;
    }

    // Update AccountLedger entry with Net Total
    const billTotalNum = getParticularNetTotal(updatedParticular);
    
    // Find or update AccountLedger
    const ledgerEntry = await AccountLedger.findOne({
      $or: [
        { particularId: String(id) },
        { particularId: String(existing._id) },
        ...(existing.billNo ? [{ billNo: String(existing.billNo).trim() }] : []),
      ],
    });

    const prodNames = (updatedParticular.products || []).map((p: any) => p.particular).filter(Boolean).join(', ');

    if (ledgerEntry) {
      ledgerEntry.customerName = updatedParticular.customerName;
      ledgerEntry.companyName = prodNames || updatedParticular.companyName || '-';
      ledgerEntry.productName = prodNames || '-';
      if (updatedParticular.customerAddress) ledgerEntry.address = updatedParticular.customerAddress;
      ledgerEntry.date = updatedParticular.date;
      ledgerEntry.billNo = updatedParticular.billNo;
      ledgerEntry.debit = billTotalNum.toFixed(2);
      await ledgerEntry.save();
    } else if (billTotalNum > 0) {
      await AccountLedger.create({
        particularId: String(updatedParticular._id),
        billNo: updatedParticular.billNo,
        customerName: updatedParticular.customerName,
        date: updatedParticular.date,
        companyName: prodNames || updatedParticular.companyName || '-',
        productName: prodNames || '-',
        address: updatedParticular.customerAddress || '',
        debit: billTotalNum.toFixed(2),
        credit: '0.00',
        balance: '0.00',
        paymentMode: '',
        paymentType: '',
        transferredTo: '',
        type: 'BILL',
      });
    }

    // Recalculate balances
    if (oldCustomerName && oldCustomerName !== updatedParticular.customerName) {
      await recalculateCustomerBalance(oldCustomerName);
    }
    await recalculateCustomerBalance(updatedParticular.customerName);

    // Sync edited customer details back to Customer master record and sibling bills/ledger entries
    const newCustName = (updatedParticular.customerName || oldCustomerName || '').trim();
    if (newCustName) {
      let targetCustomer = customerId ? await Customer.findById(customerId) : null;
      if (!targetCustomer && oldCustomerName) {
        targetCustomer = await Customer.findOne({
          name: { $regex: new RegExp(`^${escapeRegex(oldCustomerName.trim())}$`, 'i') },
        });
      }
      if (!targetCustomer) {
        targetCustomer = await Customer.findOne({
          name: { $regex: new RegExp(`^${escapeRegex(newCustName)}$`, 'i') },
        });
      }

      if (targetCustomer) {
        const custUpdates: any = {};
        if (newCustName && newCustName !== 'General') {
          custUpdates.name = newCustName;
          custUpdates.avatarLetter = newCustName.charAt(0).toUpperCase();
        }
        if (customerPhone !== undefined && String(customerPhone).trim() !== '') {
          custUpdates.mobile = String(customerPhone).trim();
        }
        if (customerAddress !== undefined) {
          custUpdates.address = String(customerAddress).trim();
        }
        if (customerState !== undefined && String(customerState).trim() !== '') {
          custUpdates.state = String(customerState).trim();
        }
        if (customerGst !== undefined && String(customerGst).trim() !== '') {
          custUpdates.gst = String(customerGst).trim();
        }
        if (customerAadhar !== undefined && String(customerAadhar).trim() !== '') {
          custUpdates.aadhar = String(customerAadhar).trim();
        }
        if (customerPan !== undefined && String(customerPan).trim() !== '') {
          custUpdates.pan = String(customerPan).trim();
        }

        if (Object.keys(custUpdates).length > 0) {
          await Customer.findByIdAndUpdate(targetCustomer._id, custUpdates, { new: true });

          const escapedOld = escapeRegex((oldCustomerName || newCustName).trim());
          const escapedNew = escapeRegex(newCustName);
          const customerFilter = {
            $or: [
              { customerName: { $regex: new RegExp(`^${escapedOld}$`, 'i') } },
              { customerName: { $regex: new RegExp(`^${escapedNew}$`, 'i') } },
            ],
          };

          await Particular.updateMany(
            { ...customerFilter, _id: { $ne: updatedParticular._id } },
            {
              customerName: newCustName,
              ...(custUpdates.mobile && { customerPhone: custUpdates.mobile }),
              ...(custUpdates.address !== undefined && { customerAddress: custUpdates.address }),
              ...(custUpdates.state && { customerState: custUpdates.state }),
              ...(custUpdates.gst && { customerGst: custUpdates.gst }),
              ...(custUpdates.aadhar && { customerAadhar: custUpdates.aadhar }),
              ...(custUpdates.pan && { customerPan: custUpdates.pan }),
            }
          );

          await AccountLedger.updateMany(customerFilter, {
            customerName: newCustName,
            ...(custUpdates.address !== undefined && { address: custUpdates.address }),
          });
        }
      }
    }

    res.status(200).json({
      success: true,
      data: updatedParticular,
    });
  } catch (error) {
    next(error);
  }
};

export const deleteParticular = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const particular = await Particular.findById(req.params.id);
    if (!particular) {
      res.status(404).json({ success: false, error: 'Particular bill not found' });
      return;
    }

    const customerName = particular.customerName;

    // 1. Delete associated Cloudinary asset if present
    if (particular.pdfPublicId && isCloudinaryConfigured()) {
      await deleteFromCloudinary(particular.pdfPublicId);
    }

    // 2. Delete Particular Document
    await Particular.findByIdAndDelete(req.params.id);

    // 3. Cascade Delete: Delete matching AccountLedger entry comprehensively
    const orConditions: any[] = [
      { particularId: String(req.params.id) },
      { particularId: String(particular._id) },
    ];
    if (particular.billNo && String(particular.billNo).trim() !== '') {
      orConditions.push({ billNo: String(particular.billNo).trim() });
    }
    if (particular.customerName && particular.date) {
      const matchCond: any = {
        customerName: { $regex: new RegExp(`^${escapeRegex(particular.customerName.trim())}$`, 'i') },
        date: particular.date,
        type: 'BILL',
      };
      if (particular.companyName && particular.companyName.trim() !== '') {
        matchCond.companyName = { $regex: new RegExp(`^${escapeRegex(particular.companyName.trim())}$`, 'i') };
      }
      orConditions.push(matchCond);
    }

    await AccountLedger.deleteMany({ $or: orConditions });

    // 4. Recalculate balance for this customer
    await recalculateCustomerBalance(customerName);

    res.status(200).json({ success: true, data: {} });
  } catch (error) {
    next(error);
  }
};

export const uploadParticularPdf = async (req: Request, res: Response, _next: NextFunction): Promise<void> => {
  try {
    const { id } = req.params;
    const { pdfData, pdfName } = req.body;

    if (!pdfData) {
      res.status(400).json({ success: false, error: 'Document data is required' });
      return;
    }

    const existingParticular = await Particular.findById(id);
    if (!existingParticular) {
      res.status(404).json({ success: false, error: 'Particular bill not found' });
      return;
    }

    let savedUrl = pdfData;
    let publicId = '';

    if (isCloudinaryConfigured()) {
      try {
        if (existingParticular.pdfPublicId) {
          await deleteFromCloudinary(existingParticular.pdfPublicId);
        }

        const cloudRes = await uploadToCloudinary(
          pdfData,
          'bussy_bee/bills',
          pdfName || `Bill-${existingParticular.billNo || 'receipt'}`
        );

        savedUrl = cloudRes.secure_url;
        publicId = cloudRes.public_id;
        console.log(`[Cloudinary Success] Uploaded: ${savedUrl}`);
      } catch (cloudErr) {
        console.warn('[Cloudinary Warning] Falling back to direct database storage:', cloudErr);
        savedUrl = pdfData;
      }
    } else {
      console.log('[Storage] Storing document directly in database (Cloudinary not configured)');
    }

    existingParticular.pdfData = savedUrl;
    existingParticular.pdfName = pdfName || 'transport-receipt';
    existingParticular.pdfPublicId = publicId;
    await existingParticular.save();

    res.status(200).json({
      success: true,
      message: 'Transport receipt uploaded successfully',
      data: existingParticular,
    });
  } catch (error: any) {
    console.error('[Upload Error]:', error);
    res.status(500).json({
      success: false,
      error: error?.message || 'Failed to upload document',
    });
  }
};

export const deleteParticularPdf = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { id } = req.params;
    const particular = await Particular.findById(id);

    if (!particular) {
      res.status(404).json({ success: false, error: 'Particular bill not found' });
      return;
    }

    // Delete from Cloudinary if public_id exists
    if (particular.pdfPublicId && isCloudinaryConfigured()) {
      await deleteFromCloudinary(particular.pdfPublicId);
      console.log(`[Cloudinary Delete] Removed asset: ${particular.pdfPublicId}`);
    }

    particular.pdfData = '';
    particular.pdfName = '';
    particular.pdfPublicId = '';
    await particular.save();

    res.status(200).json({ success: true, message: 'PDF deleted successfully', data: particular });
  } catch (error) {
    next(error);
  }
};

export const downloadParticularPdf = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { id } = req.params;
    const particular = await Particular.findById(id);

    if (!particular || !particular.pdfData) {
      res.status(404).send('PDF not found for this bill.');
      return;
    }

    const rawName = (particular.pdfName && particular.pdfName.trim()) || `Bill-${particular.billNo || id}.pdf`;
    const fileName = rawName.endsWith('.pdf') ? rawName : `${rawName}.pdf`;

    if (particular.pdfData.startsWith('http://') || particular.pdfData.startsWith('https://')) {
      res.redirect(particular.pdfData);
      return;
    }

    const base64Match = particular.pdfData.match(/^data:application\/pdf(?:;[^,]*)?;base64,(.+)$/i);
    const rawBase64 = base64Match ? base64Match[1] : particular.pdfData;
    const buffer = Buffer.from(rawBase64, 'base64');

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${fileName.replace(/"/g, '')}"`);
    res.setHeader('Content-Length', String(buffer.length));
    res.send(buffer);
  } catch (error) {
    next(error);
  }
};
