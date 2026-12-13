import React, { useState, useMemo, useEffect } from 'react';
import {
  Wallet,
  ArrowDownLeft,
  ArrowUpRight,
  Activity,
  ArrowRight,
  Plus,
  Calendar,
  ChevronDown,
  ChevronRight,
  X,
} from 'lucide-react';
import { AppState, ViewType } from '../types';
import {
  getMonthSummary,
  getAccountBalanceSummary,
  getCategorySpendingForMonth,
  generateInsights,
  getTransactionsForMonth,
  groupTransactionsByDay,
} from '../utils/calculations';
import { formatCurrency, formatMonthYear, formatDayLabel, formatDateDisplay } from '../utils/formatters';
import { TrendChart } from '../components/TrendChart';
import { IncomeCategoryCard } from '../components/IncomeCategoryCard';
import { ExpenseCategoryCard } from '../components/ExpenseCategoryCard';
import { BudgetVsActualCard } from '../components/BudgetVsActualCard';
import { InsightCard } from '../components/InsightCard';
import { TransactionRow } from '../components/TransactionRow';

interface OverviewViewProps {
  state: AppState;
  selectedMonth: string;
  onNavigate: (view: ViewType) => void;
  onAddTransaction?: () => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  state,
  selectedMonth,
  onNavigate,
  onAddTransaction,
}) => {
  const summary = getMonthSummary(state, selectedMonth);
  const accountSummary = useMemo(
    () => getAccountBalanceSummary(state, selectedMonth),
    [state, selectedMonth]
  );
  const spendingMap = getCategorySpendingForMonth(state, selectedMonth);
  const insights = generateInsights(state, selectedMonth);
  const monthTransactions = useMemo(
    () => getTransactionsForMonth(state, selectedMonth),
    [state, selectedMonth]
  );

  const [lookupDate, setLookupDate] = useState<string>('');
  const dailyGroups = useMemo(() => {
    if (lookupDate) {
      const dateTxs = state.transactions.filter(t => t.date === lookupDate);
      return groupTransactionsByDay(dateTxs);
    }
    return groupTransactionsByDay(monthTransactions);
  }, [lookupDate, state.transactions, monthTransactions]);

  const [expandedDays, setExpandedDays] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setExpandedDays({});
  }, [selectedMonth, lookupDate]);

  const isDayExpanded = (date: string, index: number) => {
    if (lookupDate) return true;
    if (date in expandedDays) return expandedDays[date];
    return index === 0;
  };

  const toggleDay = (date: string, index: number) => {
    const current = isDayExpanded(date, index);
    setExpandedDays(prev => ({ ...prev, [date]: !current }));
  };

  const activeCategoryCount = Object.keys(spendingMap).filter(
    k => spendingMap[k] > 0
  ).length;

  const recentTransactions = [...monthTransactions]
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id))
    .slice(0, 5);

  const monthNetFormatted = `${summary.balance >= 0 ? '+' : '−'}${formatCurrency(Math.abs(summary.balance))}`;

  return (
    <div className="view-content overview-view">
      <div className="stat-grid">
        <article className="stat-card stat-feature">
          <div className="feature-glow" />
          <div className="stat-top">
            <span>ACCOUNT BALANCE</span>
            <span className="stat-icon">
              <Wallet size={18} />
            </span>
          </div>
          <strong className={`stat-number ${accountSummary.totalBalance < 0 ? 'negative' : ''}`}>
            {formatCurrency(accountSummary.totalBalance, 2)}
          </strong>
          <div className="stat-foot">
            <span className="feature-pill">
              <span className="small-dot" /> {formatMonthYear(selectedMonth, 'short')}: {monthNetFormatted}
            </span>
            <span>
              {accountSummary.carriedOverBalance !== 0
                ? `Prev bal: ${formatCurrency(accountSummary.carriedOverBalance)}`
                : 'Remaining in account'}
            </span>
          </div>
        </article>

        <article className="stat-card">
          <div className="stat-top">
            <span>INCOME</span>
            <span className="stat-icon stat-mint">
              <ArrowDownLeft size={19} />
            </span>
          </div>
          <strong className="stat-number">{formatCurrency(summary.income)}</strong>
          <div className="stat-foot">
            <span className="stat-helper">
              <span className="helper-line mint" /> Money in this month
            </span>
          </div>
        </article>

        <article className="stat-card">
          <div className="stat-top">
            <span>SPENT</span>
            <span className="stat-icon stat-purple">
              <ArrowUpRight size={19} />
            </span>
          </div>
          <strong className="stat-number">{formatCurrency(summary.expenses)}</strong>
          <div className="stat-foot">
            <span className="stat-helper">
              <span className="helper-line purple" /> Across {activeCategoryCount} categories
            </span>
          </div>
        </article>

        <article className="stat-card">
          <div className="stat-top">
            <span>BUDGET LEFT</span>
            <span className="stat-icon stat-blue">
              <Activity size={19} />
            </span>
          </div>
          <strong
            className={`stat-number ${summary.remaining < 0 ? 'negative' : ''}`}
          >
            {formatCurrency(summary.remaining)}
          </strong>
          <div className="stat-foot">
            <span className="stat-helper">
              {summary.budget
                ? `${Math.round((summary.budgetedSpent / summary.budget) * 100)}% of ${formatCurrency(summary.budget)} planned`
                : 'Set a monthly budget'}
            </span>
          </div>
        </article>
      </div>

      {/* Row 2: Cash Flow Over Time + Income by Category */}
      <div className="analytics-grid">
        <section className="panel trend-panel">
          <div className="panel-head">
            <div>
              <span className="eyebrow">THE BIG PICTURE</span>
              <h2>Cash flow over time</h2>
              <p>Six months of money in and money out</p>
            </div>
            <div className="chart-legend">
              <span>
                <i className="mint" />
                Income
              </span>
              <span>
                <i className="purple" />
                Expenses
              </span>
            </div>
          </div>
          <TrendChart state={state} month={selectedMonth} />
        </section>

        <IncomeCategoryCard
          state={state}
          month={selectedMonth}
          onNavigate={onNavigate}
          onAddTransaction={onAddTransaction}
        />
      </div>

      {/* Row 3: Expenses by Category + Budget vs Actual */}
      <div className="analytics-grid secondary-analytics-grid">
        <ExpenseCategoryCard
          state={state}
          month={selectedMonth}
          onNavigate={onNavigate}
          onAddTransaction={onAddTransaction}
        />

        <BudgetVsActualCard
          state={state}
          month={selectedMonth}
          onNavigate={onNavigate}
        />
      </div>

      <div className="lower-grid">
        <section className="panel insights-panel">
          <div className="panel-head">
            <div>
              <span className="eyebrow">A CLOSER LOOK</span>
              <h2>Worth knowing</h2>
            </div>
            <button
              className="text-link"
              onClick={() => onNavigate('insights')}
              type="button"
            >
              All insights <ArrowRight size={15} />
            </button>
          </div>
          <div className="insight-list">
            {insights.slice(0, 2).map(ins => (
              <InsightCard key={ins.id} insight={ins} compact />
            ))}
          </div>
        </section>

        <section className="panel recent-panel">
          <div className="panel-head">
            <div>
              <span className="eyebrow">LATEST ACTIVITY</span>
              <h2>Recent transactions</h2>
            </div>
            <button
              className="text-link"
              onClick={() => onNavigate('transactions')}
              type="button"
            >
              View all <ArrowRight size={15} />
            </button>
          </div>
          <div className="transaction-list">
            {recentTransactions.length ? (
              recentTransactions.map(t => {
                const category = state.categories.find(c => c.id === t.categoryId);
                return (
                  <TransactionRow
                    key={t.id}
                    transaction={t}
                    category={category}
                    compact
                  />
                );
              })
            ) : (
              <div className="empty-state compact-empty" style={{ gap: '10px' }}>
                <p style={{ margin: 0 }}>No activity this month yet.</p>
                {onAddTransaction && (
                  <button
                    className="button button-outline"
                    onClick={onAddTransaction}
                    type="button"
                    style={{ minHeight: '32px', padding: '0 12px', fontSize: '11px' }}
                  >
                    <Plus size={14} /> Add transaction
                  </button>
                )}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Row 5: Day-by-day activity lookup */}
      <section className="panel daily-overview-panel">
        <div className="panel-head daily-panel-head">
          <div>
            <span className="eyebrow">DAY BY DAY</span>
            <h2>
              {lookupDate
                ? `Activity on ${formatDateDisplay(lookupDate)}`
                : `Daily breakdown · ${formatMonthYear(selectedMonth)}`}
            </h2>
            <p>
              {lookupDate
                ? 'All amounts added and spent on the selected date'
                : 'Inspect every day’s income, expenses, and individual entries'}
            </p>
          </div>

          <div className="daily-head-controls">
            <label className="date-lookup-box">
              <Calendar size={14} />
              <input
                type="date"
                value={lookupDate}
                onChange={e => setLookupDate(e.target.value)}
                aria-label="Inspect specific date"
              />
              {lookupDate && (
                <button
                  type="button"
                  className="date-clear-btn"
                  onClick={() => setLookupDate('')}
                  aria-label="Clear date filter"
                  title="Show full month"
                >
                  <X size={13} />
                </button>
              )}
            </label>

            <button
              className="text-link"
              onClick={() => onNavigate('transactions')}
              type="button"
            >
              Full daily ledger <ArrowRight size={15} />
            </button>
          </div>
        </div>

        <div className="daily-groups-list">
          {dailyGroups.length ? (
            dailyGroups.map((group, idx) => {
              const expanded = isDayExpanded(group.date, idx);
              const { label, isToday } = formatDayLabel(group.date);

              return (
                <div className={`day-group-card ${expanded ? 'expanded' : ''}`} key={group.date}>
                  <button
                    type="button"
                    className="day-group-header"
                    onClick={() => toggleDay(group.date, idx)}
                    aria-expanded={expanded}
                  >
                    <div className="day-group-left">
                      <span className="day-chevron">
                        {expanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                      </span>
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
                  </button>

                  {expanded && (
                    <div className="day-group-rows">
                      {group.transactions.map(t => {
                        const category = state.categories.find(c => c.id === t.categoryId);
                        return (
                          <TransactionRow
                            key={t.id}
                            transaction={t}
                            category={category}
                            compact
                          />
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })
          ) : (
            <div className="empty-state compact-empty" style={{ gap: '10px', padding: '20px 12px' }}>
              <p style={{ margin: 0 }}>
                {lookupDate
                  ? `No transactions recorded on ${formatDateDisplay(lookupDate)}.`
                  : `No daily activity in ${formatMonthYear(selectedMonth)} yet.`}
              </p>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'center' }}>
                {lookupDate && (
                  <button
                    className="button button-ghost"
                    onClick={() => setLookupDate('')}
                    type="button"
                    style={{ minHeight: '32px', padding: '0 12px', fontSize: '11px' }}
                  >
                    Show {formatMonthYear(selectedMonth, 'short')}
                  </button>
                )}
                {onAddTransaction && (
                  <button
                    className="button button-outline"
                    onClick={onAddTransaction}
                    type="button"
                    style={{ minHeight: '32px', padding: '0 12px', fontSize: '11px' }}
                  >
                    <Plus size={14} /> Add transaction
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
