import { Injectable } from '@angular/core';
import { Booking, Car, TestDrive, parseBookingPrice } from '../models/bmw.models';

export interface ReceiptBuildConfig {
  paintName?: string;
  paintPrice?: number;
  wheelName?: string;
  wheelPrice?: number;
  caliperName?: string;
  windowTint?: string;
  onRoadEstimate?: number;
}

function formatPdfINR(amount: number): string {
  const safe = Math.max(0, Math.round(Number(amount) || 0));
  return `INR ${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(safe)}`;
}

function parseColorSummary(raw?: string): {
  paint?: string;
  wheel?: string;
  caliper?: string;
  tint?: string;
} {
  if (!raw?.trim()) return {};
  const parts = raw
    .split(/\s*[·|]\s*/)
    .map((p) => p.trim())
    .filter(Boolean);
  const out: { paint?: string; wheel?: string; caliper?: string; tint?: string } = {};
  for (const part of parts) {
    const low = part.toLowerCase();
    if (low.startsWith('caliper:') || low.startsWith('calipers:')) {
      out.caliper = part.replace(/^calipers?:\s*/i, '').trim();
    } else if (low.startsWith('tint:')) {
      out.tint = part.replace(/^tint:\s*/i, '').trim();
    } else if (!out.paint) {
      out.paint = part;
    } else if (!out.wheel) {
      out.wheel = part;
    } else if (!out.caliper) {
      out.caliper = part;
    } else if (!out.tint) {
      out.tint = part;
    }
  }
  return out;
}

function getStatusColor(status: string): [number, number, number] {
  const s = (status || '').toLowerCase();
  if (s === 'confirmed' || s === 'accepted' || s === 'completed' || s === 'delivered') {
    return [16, 185, 129]; // Emerald
  }
  if (s === 'cancelled' || s === 'rejected') {
    return [227, 24, 55]; // M-Red
  }
  return [245, 158, 11]; // Amber
}

@Injectable({ providedIn: 'root' })
export class ReceiptService {
  async downloadBookingReceipt(
    order: Booking,
    car?: Car | null,
    build?: ReceiptBuildConfig
  ): Promise<string> {
    const [{ jsPDF }, QRCode] = await Promise.all([import('jspdf'), import('qrcode')]);
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const pageW = doc.internal.pageSize.getWidth();
    const margin = 16;
    const innerW = pageW - margin * 2;

    const issueDate = order.createdAt
      ? new Date(order.createdAt).toLocaleDateString('en-IN', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        })
      : new Date().toLocaleDateString('en-IN', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        });

    const parsedCfg = parseColorSummary(order.paintColor);
    const paintText = build?.paintName || parsedCfg.paint || 'Standard Factory Paint';
    const wheelText = build?.wheelName || parsedCfg.wheel || 'Standard Factory Alloys';
    const caliperText = build?.caliperName || parsedCfg.caliper || 'Factory Standard';
    const tintText = build?.windowTint || parsedCfg.tint || 'Factory Glass';

    const qrPayload = JSON.stringify({
      type: 'BMW_BOOKING_RECEIPT',
      bookingId: order.bookingId,
      customer: order.name,
      carModel: order.carName,
      date: issueDate,
      status: order.status,
    });
    const qrDataUrl = await QRCode.toDataURL(qrPayload, {
      margin: 1,
      width: 240,
      color: { dark: '#060b14', light: '#ffffff' },
    });

    // Dark luxury canvas background + subtle card frame
    doc.setFillColor(6, 11, 20);
    doc.rect(0, 0, pageW, 297, 'F');

    // Header Banner
    doc.setFillColor(12, 20, 36);
    doc.rect(0, 0, pageW, 44, 'F');

    // M-Power Tricolor Stripe (#0066b1, #1c69d4, #e31837)
    const segW = pageW / 3;
    doc.setFillColor(0, 102, 177);
    doc.rect(0, 44, segW, 2.6, 'F');
    doc.setFillColor(28, 105, 212);
    doc.rect(segW, 44, segW, 2.6, 'F');
    doc.setFillColor(227, 24, 55);
    doc.rect(segW * 2, 44, segW, 2.6, 'F');

    // Header typography
    doc.setTextColor(0, 212, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text('BMW MOTORS INDIA  |  OFFICIAL SHOWROOM PORTAL', margin, 16);

    doc.setTextColor(248, 250, 252);
    doc.setFontSize(18);
    doc.text('BOOKING CONFIRMATION RECEIPT', margin, 26);

    doc.setTextColor(148, 163, 184);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.text(`Reference: ${order.bookingId}   |   Issued: ${issueDate}`, margin, 35);

    // Status pill in header
    const [sr, sg, sb] = getStatusColor(order.status);
    doc.setFillColor(sr, sg, sb);
    doc.roundedRect(pageW - margin - 38, 16, 38, 9, 4.5, 4.5, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text((order.status || 'PENDING').toUpperCase(), pageW - margin - 19, 22, { align: 'center' });

    // Top summary row: Ref & QR Code Card
    let y = 55;
    doc.setFillColor(12, 20, 36);
    doc.setDrawColor(0, 212, 255);
    doc.setLineWidth(0.35);
    doc.roundedRect(margin, y, innerW, 46, 3, 3, 'FD');

    doc.setTextColor(148, 163, 184);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text('BOOKING REFERENCE ID', margin + 8, y + 11);
    doc.setTextColor(0, 212, 255);
    doc.setFontSize(20);
    doc.text(order.bookingId, margin + 8, y + 22);

    doc.setTextColor(203, 213, 225);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.text(`Showroom Hub: ${order.dealership}`, margin + 8, y + 32);
    const headerTok =
      order.tokenAmount !== undefined && Number.isFinite(Number(order.tokenAmount))
        ? Number(order.tokenAmount)
        : car?.tokenAmount !== undefined && Number.isFinite(Number(car.tokenAmount))
          ? Number(car.tokenAmount)
          : 100000;
    doc.text(`Payment Mode: ${order.paymentOption || `Token Booking (${formatPdfINR(headerTok)})`}`, margin + 8, y + 39);

    // QR Code white frame
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(pageW - margin - 40, y + 5, 34, 34, 2, 2, 'F');
    doc.addImage(qrDataUrl, 'PNG', pageW - margin - 38.5, y + 6.5, 31, 31);
    doc.setTextColor(148, 163, 184);
    doc.setFontSize(6.5);
    doc.text('SCAN TO VERIFY', pageW - margin - 23, y + 43, { align: 'center' });

    // Customer Details Card
    y += 55;
    y = this.drawSectionHeader(doc, margin, y, innerW, 'CUSTOMER DETAILS');
    doc.setFillColor(12, 20, 36);
    doc.setDrawColor(38, 60, 94);
    doc.roundedRect(margin, y, innerW, 30, 2.5, 2.5, 'FD');

    const col2X = margin + innerW / 2 + 4;
    this.drawField(doc, margin + 8, y + 10, 'Full Name', order.name);
    this.drawField(doc, col2X, y + 10, 'Email Address', order.email);
    this.drawField(doc, margin + 8, y + 22, 'Phone Number', order.phone || 'Not provided');
    this.drawField(doc, col2X, y + 22, 'Booking Date / Hub', `${issueDate}  |  ${order.dealership}`);

    // Vehicle & 3D Configuration Card
    y += 39;
    y = this.drawSectionHeader(doc, margin, y, innerW, 'VEHICLE & 3D CONFIGURATION');
    doc.setFillColor(12, 20, 36);
    doc.setDrawColor(38, 60, 94);
    doc.roundedRect(margin, y, innerW, 42, 2.5, 2.5, 'FD');

    this.drawField(doc, margin + 8, y + 10, 'BMW Model', order.carName);
    this.drawField(doc, col2X, y + 10, 'Fuel / Powertrain', car?.fuelType || 'BMW TwinPower / eDrive');
    this.drawField(doc, margin + 8, y + 22, 'Exterior Paint', paintText);
    this.drawField(doc, col2X, y + 22, 'Alloy Wheels', wheelText);
    this.drawField(doc, margin + 8, y + 34, 'Brake Calipers', caliperText);
    this.drawField(doc, col2X, y + 34, 'Window Tint', tintText);

    // Price Breakdown Card
    const paintAdd = Math.max(0, build?.paintPrice || 0);
    const wheelAdd = Math.max(0, build?.wheelPrice || 0);
    const parsedTotal = parseBookingPrice(order.price, car ? [car] : [], order.carName, order.carId);
    const totalPrice = parsedTotal > 0 ? parsedTotal : (car?.price || 0) + paintAdd + wheelAdd;
    const baseExShowroom = car?.price ? car.price : Math.max(0, totalPrice - paintAdd - wheelAdd);
    const rawOrderTok = Number(order.tokenAmount);
    const rawCarTok = Number(car?.tokenAmount);
    const tokenAmount =
      order.tokenAmount !== undefined && Number.isFinite(rawOrderTok) && rawOrderTok >= 0
        ? rawOrderTok
        : car?.tokenAmount !== undefined && Number.isFinite(rawCarTok) && rawCarTok >= 0
          ? rawCarTok
          : 100000;
    const remainingBalance = Math.max(0, totalPrice - tokenAmount);

    y += 51;
    y = this.drawSectionHeader(doc, margin, y, innerW, 'PRICE BREAKDOWN (INR)');
    doc.setFillColor(12, 20, 36);
    doc.setDrawColor(0, 212, 255);
    doc.setLineWidth(0.3);
    const boxH = build?.onRoadEstimate && build.onRoadEstimate > 0 ? 64 : 58;
    doc.roundedRect(margin, y, innerW, boxH, 2.5, 2.5, 'FD');

    let py = y + 8.5;
    py = this.drawPriceRow(doc, margin + 8, pageW - margin - 8, py, 'Base Ex-Showroom Price', formatPdfINR(baseExShowroom));
    py = this.drawPriceRow(doc, margin + 8, pageW - margin - 8, py, 'Exterior Paint Upgrade', paintAdd > 0 ? `+ ${formatPdfINR(paintAdd)}` : 'Included / As Configured');
    py = this.drawPriceRow(doc, margin + 8, pageW - margin - 8, py, 'Alloy Wheel Upgrade', wheelAdd > 0 ? `+ ${formatPdfINR(wheelAdd)}` : 'Included / As Configured');
    py = this.drawPriceRow(doc, margin + 8, pageW - margin - 8, py, 'Booking Token Payable Now', formatPdfINR(tokenAmount));
    py = this.drawPriceRow(doc, margin + 8, pageW - margin - 8, py, 'Remaining Balance at Delivery', formatPdfINR(remainingBalance));
    if (build?.onRoadEstimate && build.onRoadEstimate > 0) {
      py = this.drawPriceRow(doc, margin + 8, pageW - margin - 8, py, 'Estimated On-Road Price', formatPdfINR(build.onRoadEstimate));
    }

    // Highlighted Total Bar
    const barY = y + boxH - 14.5;
    doc.setFillColor(15, 32, 58);
    doc.roundedRect(margin + 5, barY, innerW - 10, 11.5, 2, 2, 'F');
    doc.setTextColor(248, 250, 252);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.text('TOTAL CONFIGURED PRICE', margin + 10, barY + 7.2);
    doc.setTextColor(0, 212, 255);
    doc.setFontSize(12);
    doc.text(formatPdfINR(totalPrice), pageW - margin - 10, barY + 7.2, { align: 'right' });

    // Footer + bottom tricolor accent
    this.drawFooter(doc, pageW);

    const filename = `bmw-receipt-${order.bookingId || 'booking'}.pdf`;
    doc.save(filename);
    return filename;
  }

  async downloadTestDrivePass(td: TestDrive, car?: Car | null): Promise<string> {
    const [{ jsPDF }, QRCode] = await Promise.all([import('jspdf'), import('qrcode')]);
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const pageW = doc.internal.pageSize.getWidth();
    const margin = 16;
    const innerW = pageW - margin * 2;

    const qrPayload = JSON.stringify({
      type: 'BMW_VIP_TEST_DRIVE_PASS',
      passId: td.passId,
      customer: td.driverName,
      carModel: td.carName,
      date: `${td.date} ${td.timeSlot}`,
      status: td.status,
    });
    const qrDataUrl = await QRCode.toDataURL(qrPayload, {
      margin: 1,
      width: 240,
      color: { dark: '#060b14', light: '#ffffff' },
    });

    doc.setFillColor(6, 11, 20);
    doc.rect(0, 0, pageW, 297, 'F');

    doc.setFillColor(12, 20, 36);
    doc.rect(0, 0, pageW, 44, 'F');

    const segW = pageW / 3;
    doc.setFillColor(0, 102, 177);
    doc.rect(0, 44, segW, 2.6, 'F');
    doc.setFillColor(28, 105, 212);
    doc.rect(segW, 44, segW, 2.6, 'F');
    doc.setFillColor(227, 24, 55);
    doc.rect(segW * 2, 44, segW, 2.6, 'F');

    doc.setTextColor(0, 212, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text('BMW MOTORS INDIA  |  PRIVATE DRIVING EXPERIENCE', margin, 16);

    doc.setTextColor(248, 250, 252);
    doc.setFontSize(19);
    doc.text('VIP TEST DRIVE PASS', margin, 26);

    doc.setTextColor(148, 163, 184);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.text(`Pass ID: ${td.passId}   |   Session: ${td.date} at ${td.timeSlot}`, margin, 35);

    const [sr, sg, sb] = getStatusColor(td.status);
    doc.setFillColor(sr, sg, sb);
    doc.roundedRect(pageW - margin - 38, 16, 38, 9, 4.5, 4.5, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text((td.status || 'SCHEDULED').toUpperCase(), pageW - margin - 19, 22, { align: 'center' });

    let y = 55;
    doc.setFillColor(12, 20, 36);
    doc.setDrawColor(0, 212, 255);
    doc.setLineWidth(0.35);
    doc.roundedRect(margin, y, innerW, 46, 3, 3, 'FD');

    doc.setTextColor(148, 163, 184);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text('VIP PASS CODE', margin + 8, y + 11);
    doc.setTextColor(0, 212, 255);
    doc.setFontSize(20);
    doc.text(td.passId, margin + 8, y + 22);

    doc.setTextColor(203, 213, 225);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.text(`Showroom Hub: ${td.dealership}`, margin + 8, y + 32);
    doc.text(`Drive Mode: ${td.driveMode || 'Dynamic Highway & City'}`, margin + 8, y + 39);

    doc.setFillColor(255, 255, 255);
    doc.roundedRect(pageW - margin - 40, y + 5, 34, 34, 2, 2, 'F');
    doc.addImage(qrDataUrl, 'PNG', pageW - margin - 38.5, y + 6.5, 31, 31);
    doc.setTextColor(148, 163, 184);
    doc.setFontSize(6.5);
    doc.text('SHOW AT CHECK-IN', pageW - margin - 23, y + 43, { align: 'center' });

    // Driver Details
    y += 55;
    y = this.drawSectionHeader(doc, margin, y, innerW, 'DRIVER DETAILS');
    doc.setFillColor(12, 20, 36);
    doc.setDrawColor(38, 60, 94);
    doc.roundedRect(margin, y, innerW, 30, 2.5, 2.5, 'FD');

    const col2X = margin + innerW / 2 + 4;
    this.drawField(doc, margin + 8, y + 10, 'Driver Name', td.driverName);
    this.drawField(doc, col2X, y + 10, 'Email Address', td.driverEmail);
    this.drawField(doc, margin + 8, y + 22, 'Phone Number', td.driverPhone || 'Not provided');
    this.drawField(doc, col2X, y + 22, 'Preferred Slot', `${td.date}  |  ${td.timeSlot}`);

    // Vehicle Details
    y += 39;
    y = this.drawSectionHeader(doc, margin, y, innerW, 'ASSIGNED BMW VEHICLE');
    doc.setFillColor(12, 20, 36);
    doc.setDrawColor(38, 60, 94);
    doc.roundedRect(margin, y, innerW, 32, 2.5, 2.5, 'FD');

    this.drawField(doc, margin + 8, y + 10, 'Car Model', td.carName);
    this.drawField(doc, col2X, y + 10, 'Fuel / Powertrain', car?.fuelType || 'BMW TwinPower / eDrive');
    this.drawField(doc, margin + 8, y + 22, 'Ex-Showroom Price', car?.price ? formatPdfINR(car.price) : 'Available at Showroom');
    this.drawField(doc, col2X, y + 22, 'Experience Hub', td.dealership);

    // Check-in Note
    y += 42;
    doc.setFillColor(15, 28, 52);
    doc.setDrawColor(0, 212, 255);
    doc.setLineWidth(0.25);
    doc.roundedRect(margin, y, innerW, 24, 2.5, 2.5, 'FD');
    doc.setTextColor(0, 212, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text('CHECK-IN REMINDER', margin + 8, y + 9);
    doc.setTextColor(203, 213, 225);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text(
      'Please carry a valid driving license and present this QR pass 10 minutes prior to your slot.',
      margin + 8,
      y + 16.5
    );
    if (td.specialRequests) {
      doc.setTextColor(148, 163, 184);
      doc.setFontSize(8);
      doc.text(`Notes: ${td.specialRequests.slice(0, 95)}`, margin + 8, y + 21.5);
    }

    this.drawFooter(doc, pageW);

    const filename = `bmw-test-drive-${td.passId || 'pass'}.pdf`;
    doc.save(filename);
    return filename;
  }

  private drawSectionHeader(
    doc: import('jspdf').jsPDF,
    x: number,
    y: number,
    _width: number,
    label: string
  ): number {
    doc.setTextColor(0, 212, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text(label, x + 2, y);
    return y + 3.5;
  }

  private drawField(
    doc: import('jspdf').jsPDF,
    x: number,
    y: number,
    label: string,
    value: string
  ): void {
    doc.setTextColor(148, 163, 184);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.text(label.toUpperCase(), x, y);
    doc.setTextColor(248, 250, 252);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text(String(value || '—').slice(0, 42), x, y + 4.8);
  }

  private drawPriceRow(
    doc: import('jspdf').jsPDF,
    leftX: number,
    rightX: number,
    y: number,
    label: string,
    value: string
  ): number {
    doc.setTextColor(203, 213, 225);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.text(label, leftX, y);
    doc.setTextColor(248, 250, 252);
    doc.setFont('helvetica', 'bold');
    doc.text(value, rightX, y, { align: 'right' });
    return y + 6.4;
  }

  private drawFooter(doc: import('jspdf').jsPDF, pageW: number): void {
    const segW = pageW / 3;
    doc.setDrawColor(38, 60, 94);
    doc.setLineWidth(0.25);
    doc.line(16, 274, pageW - 16, 274);

    doc.setTextColor(148, 163, 184);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.text('Generated digitally via BMW Motors Showroom Portal.', pageW / 2, 281, {
      align: 'center',
    });
    doc.setTextColor(100, 116, 139);
    doc.setFontSize(7.5);
    doc.text(
      `Document issued ${new Date().toLocaleString('en-IN')}  |  This is a computer-generated receipt.`,
      pageW / 2,
      286,
      { align: 'center' }
    );

    doc.setFillColor(0, 102, 177);
    doc.rect(0, 294.4, segW, 2.6, 'F');
    doc.setFillColor(28, 105, 212);
    doc.rect(segW, 294.4, segW, 2.6, 'F');
    doc.setFillColor(227, 24, 55);
    doc.rect(segW * 2, 294.4, segW, 2.6, 'F');
  }
}
