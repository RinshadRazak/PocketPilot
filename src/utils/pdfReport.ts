import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { AppState, Category, MonthSummary, Transaction } from '../types';
import {
  AccountBalanceSummary,
  CategoryBreakdownItem,
  DayTransactionGroup,
  getAccountBalanceSummary,
  getCategoryBreakdown,
  getMonthSummary,
  getTransactionsForMonth,
  groupTransactionsByDay,
} from './calculations';
import {
  formatDateDisplay,
  formatMonthYear,
  fromCents,
  getTodayString,
  toCents,
} from './formatters';

export interface MonthlyReportData {
  monthKey: string;
  monthLabel: string;
  generatedDate: string;
  summary: MonthSummary;
  accountSummary: AccountBalanceSummary;
  incomeItems: CategoryBreakdownItem[];
  expenseItems: Array<CategoryBreakdownItem & { budget: number }>;
  dailyGroups: DayTransactionGroup[];
  transactions: Array<Transaction & { categoryName: string }>;
}

const sanitizePdfText = (value: string): string =>
  value
    .replace(/\u2019|\u2018/g, "'")
    .replace(/\u201c|\u201d/g, '"')
    .replace(/\u2212|\u2013|\u2014/g, '-')
    .replace(/\u00b7/g, '-')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '');

const formatPdfAmount = (amount: number, mode: 'plain' | 'signed' | 'income' | 'expense' = 'plain'): string => {
  const cents = toCents(amount);
  const absVal = Math.abs(fromCents(cents));
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(absVal);

  if (mode === 'income') return `+Rs. ${formatted}`;
  if (mode === 'expense') return `-Rs. ${formatted}`;
  if (mode === 'signed') {
    if (cents === 0) return `Rs. ${formatted}`;
    return `${cents > 0 ? '+' : '-'}Rs. ${formatted}`;
  }
  return `${cents < 0 ? '-' : ''}Rs. ${formatted}`;
};

export function buildMonthlyReportData(state: AppState, monthKey: string): MonthlyReportData {
  const summary = getMonthSummary(state, monthKey);
  const accountSummary = getAccountBalanceSummary(state, monthKey);
  const { items: incomeItems } = getCategoryBreakdown(state, monthKey, 'income');
  const { items: rawExpenseItems } = getCategoryBreakdown(state, monthKey, 'expense');
  const monthTransactions = getTransactionsForMonth(state, monthKey);
  const dailyGroups = groupTransactionsByDay(monthTransactions);

  const categoryMap = new Map<string, Category>(state.categories.map(c => [c.id, c]));

  const expenseItems = rawExpenseItems.map(item => ({
    ...item,
    budget: state.budgets[item.categoryId] ?? 0,
  }));

  const transactions = [...monthTransactions]
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id))
    .map(t => ({
      ...t,
      categoryName: categoryMap.get(t.categoryId)?.name ?? 'Uncategorized',
    }));

  return {
    monthKey,
    monthLabel: formatMonthYear(monthKey),
    generatedDate: formatDateDisplay(getTodayString()),
    summary,
    accountSummary,
    incomeItems,
    expenseItems,
    dailyGroups,
    transactions,
  };
}

function getLastTableY(doc: jsPDF, fallbackY: number): number {
  const withTable = doc as jsPDF & { lastAutoTable?: { finalY?: number } };
  return withTable.lastAutoTable?.finalY ?? fallbackY;
}

export function generateMonthlyPdfReport(state: AppState, monthKey: string): string {
  const report = buildMonthlyReportData(state, monthKey);
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;

  // Header Banner
  doc.setFillColor(13, 23, 41);
  doc.rect(0, 0, pageWidth, 34, 'F');
  doc.setFillColor(116, 246, 200);
  doc.rect(0, 34, pageWidth, 1.2, 'F');

  doc.setTextColor(116, 246, 200);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('POCKETPILOT  |  MONTHLY FINANCIAL REPORT', marginX, 11);

  doc.setTextColor(244, 248, 255);
  doc.setFontSize(19);
  doc.text(sanitizePdfText(report.monthLabel), marginX, 21.5);

  doc.setTextColor(154, 174, 195);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`Generated on ${sanitizePdfText(report.generatedDate)}`, marginX, 28);

  doc.text(`${report.transactions.length} transactions`, pageWidth - marginX, 28, {
    align: 'right',
  });

  // 4 Summary KPI Boxes
  let cursorY = 42;
  const cardGap = 3.5;
  const cardWidth = (contentWidth - cardGap * 3) / 4;
  const cardHeight = 23;

  const cards = [
    {
      label: 'MONTHLY INCOME',
      value: formatPdfAmount(report.summary.income),
      sub: `${report.incomeItems.length} ${report.incomeItems.length === 1 ? 'source' : 'sources'}`,
      accent: [116, 246, 200] as [number, number, number],
      valueColor: [11, 122, 92] as [number, number, number],
    },
    {
      label: 'MONTHLY EXPENSES',
      value: formatPdfAmount(report.summary.expenses),
      sub: `${report.expenseItems.length} ${report.expenseItems.length === 1 ? 'category' : 'categories'}`,
      accent: [164, 156, 255] as [number, number, number],
      valueColor: [75, 65, 165] as [number, number, number],
    },
    {
      label: 'MONTH BALANCE',
      value: formatPdfAmount(report.summary.balance, 'signed'),
      sub: 'Income minus expenses',
      accent: report.summary.balance >= 0 ? ([116, 246, 200] as [number, number, number]) : ([241, 146, 154] as [number, number, number]),
      valueColor: report.summary.balance >= 0 ? ([15, 23, 42] as [number, number, number]) : ([185, 28, 28] as [number, number, number]),
    },
    {
      label: 'ACCOUNT BALANCE',
      value: formatPdfAmount(report.accountSummary.cumulativeBalance),
      sub:
        report.accountSummary.carriedOverBalance !== 0
          ? `Prev: ${formatPdfAmount(report.accountSummary.carriedOverBalance)}`
          : 'Cumulative balance',
      accent: [123, 184, 255] as [number, number, number],
      valueColor: report.accountSummary.cumulativeBalance >= 0 ? ([15, 23, 42] as [number, number, number]) : ([185, 28, 28] as [number, number, number]),
    },
  ];

  cards.forEach((card, index) => {
    const x = marginX + index * (cardWidth + cardGap);
    doc.setFillColor(246, 249, 253);
    doc.setDrawColor(219, 228, 240);
    doc.roundedRect(x, cursorY, cardWidth, cardHeight, 2, 2, 'FD');

    doc.setFillColor(...card.accent);
    doc.rect(x, cursorY, cardWidth, 1.5, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(card.label, x + 3.5, cursorY + 6.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(...card.valueColor);
    doc.text(card.value, x + 3.5, cursorY + 13.8);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(sanitizePdfText(card.sub), x + 3.5, cursorY + 19.5, {
      maxWidth: cardWidth - 7,
    });
  });

  cursorY += cardHeight + 6;

  // Budget strip if configured
  if (report.summary.budget > 0) {
    doc.setFillColor(239, 246, 255);
    doc.setDrawColor(203, 220, 242);
    doc.roundedRect(marginX, cursorY, contentWidth, 10, 1.8, 1.8, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(30, 58, 95);
    doc.text(
      `Monthly Budget Plan: ${formatPdfAmount(report.summary.budget)}   |   Budgeted Spent: ${formatPdfAmount(report.summary.budgetedSpent)}   |   Remaining: ${formatPdfAmount(report.summary.remaining, 'signed')}`,
      marginX + 4,
      cursorY + 6.3
    );
    cursorY += 15;
  } else {
    cursorY += 2;
  }

  const ensureSpace = (neededMm: number) => {
    if (cursorY + neededMm > pageHeight - 20) {
      doc.addPage();
      cursorY = 18;
    }
  };

  const drawSectionHeading = (title: string) => {
    ensureSpace(16);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text(title, marginX, cursorY);
    cursorY += 3;
  };

  if (report.transactions.length === 0) {
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(marginX, cursorY, contentWidth, 24, 2, 2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(51, 65, 85);
    doc.text(`No transactions recorded for ${sanitizePdfText(report.monthLabel)}.`, marginX + 6, cursorY + 10);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      'Income, expenses, and category breakdowns will appear here once transactions are added.',
      marginX + 6,
      cursorY + 16.5
    );
  } else {
    // 1. Income by Category
    if (report.incomeItems.length > 0) {
      drawSectionHeading('Income by Category');
      autoTable(doc, {
        startY: cursorY,
        margin: { left: marginX, right: marginX },
        head: [['Category', 'Share', 'Amount']],
        body: report.incomeItems.map(item => [
          sanitizePdfText(item.name),
          `${item.percent}%`,
          formatPdfAmount(item.amount, 'income'),
        ]),
        theme: 'grid',
        headStyles: {
          fillColor: [13, 23, 41],
          textColor: [240, 245, 253],
          fontStyle: 'bold',
          fontSize: 8.5,
        },
        bodyStyles: {
          fontSize: 8.5,
          textColor: [30, 41, 59],
          cellPadding: 2.8,
        },
        columnStyles: {
          1: { halign: 'right', cellWidth: 26 },
          2: { halign: 'right', cellWidth: 42, fontStyle: 'bold', textColor: [11, 122, 92] },
        },
      });
      cursorY = getLastTableY(doc, cursorY) + 8;
    }

    // 2. Expenses by Category
    if (report.expenseItems.length > 0) {
      drawSectionHeading('Expenses by Category');
      autoTable(doc, {
        startY: cursorY,
        margin: { left: marginX, right: marginX },
        head: [['Category', 'Monthly Limit', 'Share', 'Spent']],
        body: report.expenseItems.map(item => [
          sanitizePdfText(item.name),
          item.budget > 0 ? formatPdfAmount(item.budget) : 'No limit',
          `${item.percent}%`,
          formatPdfAmount(item.amount),
        ]),
        theme: 'grid',
        headStyles: {
          fillColor: [13, 23, 41],
          textColor: [240, 245, 253],
          fontStyle: 'bold',
          fontSize: 8.5,
        },
        bodyStyles: {
          fontSize: 8.5,
          textColor: [30, 41, 59],
          cellPadding: 2.8,
        },
        columnStyles: {
          1: { halign: 'right', cellWidth: 38 },
          2: { halign: 'right', cellWidth: 22 },
          3: { halign: 'right', cellWidth: 38, fontStyle: 'bold' },
        },
      });
      cursorY = getLastTableY(doc, cursorY) + 8;
    }

    // 3. Day-by-Day Summary
    if (report.dailyGroups.length > 0) {
      drawSectionHeading('Day-by-Day Summary');
      autoTable(doc, {
        startY: cursorY,
        margin: { left: marginX, right: marginX },
        head: [['Date', 'Entries', 'Income', 'Expenses', 'Day Net']],
        body: report.dailyGroups.map(group => [
          sanitizePdfText(formatDateDisplay(group.date)),
          String(group.transactions.length),
          group.income > 0 ? formatPdfAmount(group.income, 'income') : '-',
          group.expenses > 0 ? formatPdfAmount(group.expenses, 'expense') : '-',
          formatPdfAmount(group.net, 'signed'),
        ]),
        theme: 'striped',
        headStyles: {
          fillColor: [13, 23, 41],
          textColor: [240, 245, 253],
          fontStyle: 'bold',
          fontSize: 8.5,
        },
        bodyStyles: {
          fontSize: 8.5,
          textColor: [30, 41, 59],
          cellPadding: 2.6,
        },
        columnStyles: {
          1: { halign: 'center', cellWidth: 18 },
          2: { halign: 'right', cellWidth: 34 },
          3: { halign: 'right', cellWidth: 34 },
          4: { halign: 'right', cellWidth: 36, fontStyle: 'bold' },
        },
      });
      cursorY = getLastTableY(doc, cursorY) + 8;
    }

    // 4. Full Transactions Ledger
    drawSectionHeading(`All Transactions (${report.transactions.length})`);
    autoTable(doc, {
      startY: cursorY,
      margin: { left: marginX, right: marginX },
      head: [['Date', 'Description', 'Category', 'Type', 'Amount']],
      body: report.transactions.map(t => [
        sanitizePdfText(formatDateDisplay(t.date)),
        sanitizePdfText(t.description.trim() || t.categoryName),
        sanitizePdfText(t.categoryName),
        t.type === 'income' ? 'Income' : 'Expense',
        formatPdfAmount(t.amount, t.type === 'income' ? 'income' : 'expense'),
      ]),
      theme: 'striped',
      headStyles: {
        fillColor: [13, 23, 41],
        textColor: [240, 245, 253],
        fontStyle: 'bold',
        fontSize: 8.5,
      },
      bodyStyles: {
        fontSize: 8.2,
        textColor: [30, 41, 59],
        cellPadding: 2.6,
      },
      columnStyles: {
        0: { cellWidth: 28 },
        2: { cellWidth: 34 },
        3: { cellWidth: 20 },
        4: { halign: 'right', cellWidth: 34, fontStyle: 'bold' },
      },
      didParseCell: data => {
        if (data.section === 'body' && data.column.index === 4) {
          const text = String(data.cell.raw ?? '');
          data.cell.styles.textColor = text.startsWith('+') ? [11, 122, 92] : [185, 28, 28];
        }
      },
    });
  }

  // Page Footers
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setDrawColor(226, 232, 240);
    doc.line(marginX, pageHeight - 13, pageWidth - marginX, pageHeight - 13);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      'PocketPilot - Developed by Userox Innovations - Free & Private Local Statement',
      marginX,
      pageHeight - 8.5
    );
    doc.text(`Page ${i} of ${totalPages}`, pageWidth - marginX, pageHeight - 8.5, {
      align: 'right',
    });
  }

  const filename = `pocketpilot-report-${monthKey}.pdf`;
  doc.save(filename);
  return filename;
}
