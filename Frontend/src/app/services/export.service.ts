import { Injectable } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class ExportService {
  /**
   * Generates a UTF-8 BOM RFC-4180 CSV file that opens cleanly in Microsoft Excel
   * (preserving INR ₹ currency symbols and accented characters like "Coupé").
   */
  exportToCsv(
    filenamePrefix: string,
    headers: string[],
    rows: Array<Array<string | number | boolean | null | undefined>>
  ): string {
    const escapeCell = (value: string | number | boolean | null | undefined): string => {
      if (value === null || value === undefined) return '""';
      const str = String(value).replace(/\r?\n/g, ' ');
      return `"${str.replace(/"/g, '""')}"`;
    };

    const lines = [
      headers.map(escapeCell).join(','),
      ...rows.map((row) => row.map(escapeCell).join(',')),
    ];

    const csvContent = '\uFEFF' + lines.join('\r\n');
    const dateStamp = new Date().toISOString().split('T')[0];
    const filename = `${filenamePrefix}-${dateStamp}.csv`;

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);

    return filename;
  }
}
