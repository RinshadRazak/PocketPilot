import React, { useState, useMemo } from 'react';
import { Upload, Download, Search, Plus, Calendar, List, CalendarDays, X } from 'lucide-react';
import { AppState, Transaction } from '../types';
import {
  getTransactionsForMonth,
  getTransactionsTotals,
  groupTransactionsByDay,
} from '../utils/calculations';
import {
  formatMonthYear,
  formatCurrency,
  formatDayLabel,
  formatDateDisplay,
  getMonthKeyFromDate,
} from '../utils/formatters';
import { TransactionRow } from '../components/TransactionRow';

interface TransactionsViewProps {
  state: AppState;
  selectedMonth: string;
  onOpenImport: () => void;
  onExportCsv: () => void;
  onAddTransaction: () => void;
  onEditTransaction: (transaction: Transaction) => void;
  onDeleteTransaction: (transaction: Transaction) => void;
}

export const TransactionsView: React.FC<TransactionsViewProps> = ({
  state,
  selectedMonth,
  onOpenImport,
  onExportCsv,
  onAddTransaction,
  onEditTransaction,
  onDeleteTransaction,
}) => {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [scope, setScope] = useState<'month' | 'all'>('month');
  const [viewMode, setViewMode] = useState<'daily' | 'list'>('daily');
  const [dateFilter, setDateFilter] = useState<string>('');

  const scopedTransactions = useMemo(() => {
    if (scope === 'all' || dateFilter) {
      return state.transactions;
    }
    return getTransactionsForMonth(state, selectedMonth);
  }, [state, selectedMonth, scope, dateFilter]);

  const filteredTransactions = useMemo(() => {
    return scopedTransactions
      .filter(t => !dateFilter || t.date === dateFilter)
      .filter(t => typeFilter === 'all' || t.type === typeFilter)
      .filter(t => categoryFilter === 'all' || t.categoryId === categoryFilter)
      .filter(t => {
        const cat = state.categories.find(c => c.id === t.categoryId);
        const query = search.toLowerCase().trim();
        const combined = `${t.description} ${cat?.name ?? 'Uncategorized'}`.toLowerCase();
        return combined.includes(query);
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  }, [scopedTransactions, dateFilter, typeFilter, categoryFilter, search, state.categories]);

  const totals = useMemo(
    () => getTransactionsTotals(filteredTransactions),
    [filteredTransactions]
  );

  const dayGroups = useMemo(
    () => groupTransactionsByDay(filteredTransactions),
    [filteredTransactions]
  );

  const availableCategories = state.categories.filter(
    c => typeFilter === 'all' || c.kind === typeFilter
  );

  const handleDateChange = (nextDate: string) => {
    setDateFilter(nextDate);
    if (nextDate && getMonthKeyFromDate(nextDate) !== selectedMonth) {
      setScope('all');
    }
  };

  const headingLabel = dateFilter
    ? `${formatDateDisplay(dateFilter)} transactions`
    : scope === 'all'
      ? 'All months transactions'
      : `${formatMonthYear(selectedMonth)} transactions`;

  return (
    <div className="view-content">
      <div className="content-toolbar">
        <div className="toolbar-title">
          <span className="eyebrow">ACTIVITY LEDGER</span>
          <h2>
            {headingLabel}{' '}
            <span className="count-pill">{filteredTransactions.length}</span>
          </h2>
        </div>
        <div className="toolbar-buttons">
          <div className="segmented-control" role="group" aria-label="Time scope">
            <button
              type="button"
              className={scope === 'month' && !dateFilter ? 'active' : ''}
              onClick={() => {
                setScope('month');
                setDateFilter('');
              }}
            >
              {formatMonthYear(selectedMonth, 'short')}
            </button>
            <button
              type="button"
              className={scope === 'all' && !dateFilter ? 'active' : ''}
              onClick={() => {
                setScope('all');
                setDateFilter('');
              }}
            >
              All months
            </button>
          </div>

          <div className="segmented-control" role="group" aria-label="Ledger layout">
            <button
              type="button"
              className={viewMode === 'daily' ? 'active' : ''}
              onClick={() => setViewMode('daily')}
            >
              <CalendarDays size={14} /> Day by day
            </button>
            <button
              type="button"
              className={viewMode === 'list' ? 'active' : ''}
              onClick={() => setViewMode('list')}
            >
              <List size={14} /> List
            </button>
          </div>

          <button
            className="button button-outline"
            onClick={onOpenImport}
            type="button"
          >
            <Upload size={16} /> Import CSV
          </button>
          <button
            className="button button-outline"
            onClick={onExportCsv}
            type="button"
          >
            <Download size={16} /> Export CSV
          </button>
        </div>
      </div>

      <div className="budget-summary ledger-summary">
        <div>
          <span>ENTRIES</span>
          <strong>
            {totals.count} {viewMode === 'daily' && dayGroups.length > 0 ? `(${dayGroups.length} ${dayGroups.length === 1 ? 'day' : 'days'})` : ''}
          </strong>
        </div>
        <div>
          <span>TOTAL INCOME</span>
          <strong className="mint-text">+{formatCurrency(totals.income, 2)}</strong>
        </div>
        <div>
          <span>TOTAL SPENT</span>
          <strong>−{formatCurrency(totals.expenses, 2)}</strong>
        </div>
        <div>
          <span>NET AMOUNT</span>
          <strong className={totals.net < 0 ? 'negative' : 'mint-text'}>
            {totals.net >= 0 ? '+' : '−'}
            {formatCurrency(Math.abs(totals.net), 2)}
          </strong>
        </div>
      </div>

      <section className="panel ledger-panel">
        <div className="filter-bar">
          <label className="search-box">
            <Search size={18} />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search transactions"
              aria-label="Search transactions"
            />
          </label>

          <label className="date-filter-box">
            <Calendar size={16} />
            <input
              type="date"
              value={dateFilter}
              onChange={e => handleDateChange(e.target.value)}
              aria-label="Filter by specific date"
            />
            {dateFilter && (
              <button
                type="button"
                className="date-clear-btn"
                onClick={() => setDateFilter('')}
                aria-label="Clear date filter"
                title="Clear date"
              >
                <X size={14} />
              </button>
            )}
          </label>

          <select
            value={typeFilter}
            onChange={e => {
              setTypeFilter(e.target.value);
              setCategoryFilter('all');
            }}
            aria-label="Filter by type"
          >
            <option value="all">All types</option>
            <option value="expense">Expenses</option>
            <option value="income">Income</option>
          </select>

          <select
            value={categoryFilter}
            onChange={e => setCategoryFilter(e.target.value)}
            aria-label="Filter by category"
          >
            <option value="all">All categories</option>
            {availableCategories.map(c => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        {viewMode === 'list' && (
          <div className="ledger-labels">
            <span>TRANSACTION</span>
            <span>AMOUNT</span>
          </div>
        )}

        <div className="transaction-list ledger-list">
          {filteredTransactions.length ? (
            viewMode === 'daily' ? (
              <div className="daily-ledger-groups">
                {dayGroups.map(group => {
                  const { label, isToday } = formatDayLabel(group.date);
                  return (
                    <div className="daily-ledger-group" key={group.date}>
                      <div className="daily-ledger-group-head">
                        <div className="day-group-title">
                          <strong>
                            {label}
                            {isToday && <span className="day-today-dot" />}
                          </strong>
                          <span>
                            {group.transactions.length}{' '}
                            {group.transactions.length === 1 ? 'entry' : 'entries'}
                          </span>
                        </div>

                        <div className="day-group-totals">
                          {group.income > 0 && (
                            <span className="day-pill income">+{formatCurrency(group.income, 2)}</span>
                          )}
                          {group.expenses > 0 && (
                            <span className="day-pill expense">−{formatCurrency(group.expenses, 2)}</span>
                          )}
                          <span className={`day-net ${group.net >= 0 ? 'positive' : 'negative'}`}>
                            Net {group.net >= 0 ? '+' : '−'}
                            {formatCurrency(Math.abs(group.net), 2)}
                          </span>
                        </div>
                      </div>

                      <div className="daily-ledger-group-rows">
                        {group.transactions.map(t => {
                          const category = state.categories.find(c => c.id === t.categoryId);
                          return (
                            <TransactionRow
                              key={t.id}
                              transaction={t}
                              category={category}
                              onEdit={onEditTransaction}
                              onDelete={onDeleteTransaction}
                            />
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              filteredTransactions.map(t => {
                const category = state.categories.find(c => c.id === t.categoryId);
                return (
                  <TransactionRow
                    key={t.id}
                    transaction={t}
                    category={category}
                    onEdit={onEditTransaction}
                    onDelete={onDeleteTransaction}
                  />
                );
              })
            )
          ) : (
            <div className="empty-state">
              <Search size={28} />
              <h3>
                {dateFilter
                  ? `No transactions on ${formatDateDisplay(dateFilter)}`
                  : scopedTransactions.length === 0
                    ? scope === 'all'
                      ? 'No transactions recorded yet'
                      : 'No transactions this month'
                    : 'No transactions found'}
              </h3>
              <p>
                {dateFilter
                  ? 'Pick another date or clear the date filter to view other days.'
                  : scopedTransactions.length === 0
                    ? 'Record your income or expenses to see your money in focus.'
                    : 'Try another month, switch to All months, or adjust your search and filters.'}
              </p>
              <button
                className="button button-primary"
                onClick={onAddTransaction}
                type="button"
              >
                <Plus size={16} /> Add transaction
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
