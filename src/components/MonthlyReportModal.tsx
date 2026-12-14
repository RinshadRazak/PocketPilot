import React, { useMemo, useState } from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  FileDown,
  FileText,
} from 'lucide-react';
import { AppState } from '../types';
import { Modal } from './Modal';
import {
  buildMonthlyReportData,
  generateMonthlyPdfReport,
} from '../utils/pdfReport';
import {
  formatCurrency,
  formatDateDisplay,
  formatMonthYear,
  offsetMonth,
} from '../utils/formatters';

interface MonthlyReportModalProps {
  state: AppState;
  initialMonth: string;
  onClose: () => void;
  onDownloaded: (filename: string) => void;
}

export const MonthlyReportModal: React.FC<MonthlyReportModalProps> = ({
  state,
  initialMonth,
  onClose,
  onDownloaded,
}) => {
  const [reportMonth, setReportMonth] = useState<string>(initialMonth);

  const report = useMemo(
    () => buildMonthlyReportData(state, reportMonth),
    [state, reportMonth]
  );

  const handleDownloadPdf = () => {
    const filename = generateMonthlyPdfReport(state, reportMonth);
    onDownloaded(filename);
  };

  return (
    <Modal
      title="Monthly financial report"
      subtitle="Review the month's income, expenses, and balance, then download a PDF statement."
      onClose={onClose}
    >
      <div className="report-modal-body">
        <div className="report-month-bar">
          <span className="report-month-label">REPORT MONTH</span>
          <div className="month-control">
            <button
              onClick={() => setReportMonth(offsetMonth(reportMonth, -1))}
              aria-label="Previous report month"
              type="button"
            >
              <ChevronLeft size={16} />
            </button>
            <label className="month-input-wrap">
              <CalendarDays size={15} />
              <span>{formatMonthYear(reportMonth)}</span>
              <input
                type="month"
                value={reportMonth}
                onChange={e => e.target.value && setReportMonth(e.target.value)}
                aria-label="Select report month"
              />
            </label>
            <button
              onClick={() => setReportMonth(offsetMonth(reportMonth, 1))}
              aria-label="Next report month"
              type="button"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>

        <div className="report-summary-grid">
          <div className="report-kpi">
            <span>INCOME</span>
            <strong className="mint-text">+{formatCurrency(report.summary.income, 2)}</strong>
          </div>
          <div className="report-kpi">
            <span>EXPENSES</span>
            <strong className="purple-text">−{formatCurrency(report.summary.expenses, 2)}</strong>
          </div>
          <div className="report-kpi">
            <span>MONTH BALANCE</span>
            <strong className={report.summary.balance < 0 ? 'negative' : ''}>
              {report.summary.balance >= 0 ? '+' : '−'}
              {formatCurrency(Math.abs(report.summary.balance), 2)}
            </strong>
          </div>
          <div className="report-kpi">
            <span>ACCOUNT BALANCE</span>
            <strong className={report.accountSummary.cumulativeBalance < 0 ? 'negative' : ''}>
              {formatCurrency(report.accountSummary.cumulativeBalance, 2)}
            </strong>
          </div>
        </div>

        {report.accountSummary.carriedOverBalance !== 0 && (
          <p className="field-hint">
            Includes {formatCurrency(report.accountSummary.carriedOverBalance, 2)} carried over from previous months.
          </p>
        )}

        <div className="report-preview-card">
          <div className="report-preview-head">
            <div>
              <FileText size={15} />
              <strong>Statement preview · {report.monthLabel}</strong>
            </div>
            <span>
              {report.transactions.length}{' '}
              {report.transactions.length === 1 ? 'entry' : 'entries'}
            </span>
          </div>

          {report.transactions.length === 0 ? (
            <p className="report-empty-note">
              No transactions recorded for {report.monthLabel}. You can still download a summary PDF or switch to another month.
            </p>
          ) : (
            <div className="report-preview-sections">
              {(report.incomeItems.length > 0 || report.expenseItems.length > 0) && (
                <div className="report-cat-cols">
                  {report.incomeItems.length > 0 && (
                    <div className="report-cat-block">
                      <span className="report-sub-title">INCOME CATEGORIES</span>
                      {report.incomeItems.map(item => (
                        <div className="report-line" key={item.categoryId}>
                          <span>{item.name} ({item.percent}%)</span>
                          <strong className="mint-text">+{formatCurrency(item.amount, 2)}</strong>
                        </div>
                      ))}
                    </div>
                  )}

                  {report.expenseItems.length > 0 && (
                    <div className="report-cat-block">
                      <span className="report-sub-title">EXPENSE CATEGORIES</span>
                      {report.expenseItems.map(item => (
                        <div className="report-line" key={item.categoryId}>
                          <span>{item.name} ({item.percent}%)</span>
                          <strong>−{formatCurrency(item.amount, 2)}</strong>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="report-tx-block">
                <span className="report-sub-title">
                  TRANSACTIONS ({report.transactions.length})
                </span>
                <div className="report-tx-scroll">
                  {report.transactions.map(t => (
                    <div className="report-tx-row" key={t.id}>
                      <div className="report-tx-meta">
                        <strong>{t.description.trim() || t.categoryName}</strong>
                        <span>
                          {formatDateDisplay(t.date)} · {t.categoryName}
                        </span>
                      </div>
                      <strong className={t.type === 'income' ? 'mint-text' : ''}>
                        {t.type === 'income' ? '+' : '−'}
                        {formatCurrency(t.amount, 2)}
                      </strong>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="modal-actions">
          <button type="button" className="button button-ghost" onClick={onClose}>
            Close
          </button>
          <button
            type="button"
            className="button button-primary"
            onClick={handleDownloadPdf}
          >
            <FileDown size={16} /> Download PDF
          </button>
        </div>
      </div>
    </Modal>
  );
};
