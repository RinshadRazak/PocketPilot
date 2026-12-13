import { AppState, Transaction, MonthSummary, ChartMonthData, Insight, Category } from '../types';
import {
  getMonthKeyFromDate,
  getCurrentMonthKey,
  getTodayString,
  offsetMonth,
  formatMonthYear,
  formatCurrency,
  toCents,
  fromCents,
} from './formatters';

export interface CategoryBreakdownItem {
  categoryId: string;
  category?: Category;
  name: string;
  color: string;
  amount: number;
  percent: number;
}

export interface AccountBalanceSummary {
  totalIncome: number;
  totalExpenses: number;
  totalBalance: number;
  carriedOverBalance: number;
  cumulativeBalance: number;
}

export interface DayTransactionGroup {
  date: string;
  income: number;
  expenses: number;
  net: number;
  transactions: Transaction[];
}

export interface TransactionsTotals {
  count: number;
  income: number;
  expenses: number;
  net: number;
}

export function getTransactionsForMonth(state: AppState, monthKey: string): Transaction[] {
  return state.transactions.filter(t => getMonthKeyFromDate(t.date) === monthKey);
}

export function getAccountBalanceSummary(
  state: AppState,
  selectedMonthKey: string
): AccountBalanceSummary {
  let totalIncomeCents = 0;
  let totalExpenseCents = 0;
  let carriedIncomeCents = 0;
  let carriedExpenseCents = 0;
  let cumulativeIncomeCents = 0;
  let cumulativeExpenseCents = 0;

  for (const t of state.transactions) {
    const cents = toCents(t.amount);
    const txMonth = getMonthKeyFromDate(t.date);

    if (t.type === 'income') {
      totalIncomeCents += cents;
      if (txMonth < selectedMonthKey) carriedIncomeCents += cents;
      if (txMonth <= selectedMonthKey) cumulativeIncomeCents += cents;
    } else {
      totalExpenseCents += cents;
      if (txMonth < selectedMonthKey) carriedExpenseCents += cents;
      if (txMonth <= selectedMonthKey) cumulativeExpenseCents += cents;
    }
  }

  return {
    totalIncome: fromCents(totalIncomeCents),
    totalExpenses: fromCents(totalExpenseCents),
    totalBalance: fromCents(totalIncomeCents - totalExpenseCents),
    carriedOverBalance: fromCents(carriedIncomeCents - carriedExpenseCents),
    cumulativeBalance: fromCents(cumulativeIncomeCents - cumulativeExpenseCents),
  };
}

export function getTransactionsTotals(transactions: Transaction[]): TransactionsTotals {
  let incomeCents = 0;
  let expenseCents = 0;

  for (const t of transactions) {
    const cents = toCents(t.amount);
    if (t.type === 'income') {
      incomeCents += cents;
    } else {
      expenseCents += cents;
    }
  }

  return {
    count: transactions.length,
    income: fromCents(incomeCents),
    expenses: fromCents(expenseCents),
    net: fromCents(incomeCents - expenseCents),
  };
}

export function groupTransactionsByDay(transactions: Transaction[]): DayTransactionGroup[] {
  const byDate = new Map<string, Transaction[]>();

  for (const t of transactions) {
    const existing = byDate.get(t.date);
    if (existing) {
      existing.push(t);
    } else {
      byDate.set(t.date, [t]);
    }
  }

  return Array.from(byDate.entries())
    .sort(([dateA], [dateB]) => dateB.localeCompare(dateA))
    .map(([date, dayTxs]) => {
      const sorted = [...dayTxs].sort((a, b) => b.id.localeCompare(a.id));
      const totals = getTransactionsTotals(sorted);
      return {
        date,
        income: totals.income,
        expenses: totals.expenses,
        net: totals.net,
        transactions: sorted,
      };
    });
}

export function getCategorySpendingForMonth(state: AppState, monthKey: string): Record<string, number> {
  const map: Record<string, number> = {};
  for (const t of getTransactionsForMonth(state, monthKey)) {
    if (t.type === 'expense') {
      map[t.categoryId] = (map[t.categoryId] ?? 0) + toCents(t.amount);
    }
  }
  return Object.fromEntries(
    Object.entries(map).map(([k, v]) => [k, fromCents(v)])
  );
}

export function getCategoryIncomeForMonth(state: AppState, monthKey: string): Record<string, number> {
  const map: Record<string, number> = {};
  for (const t of getTransactionsForMonth(state, monthKey)) {
    if (t.type === 'income') {
      map[t.categoryId] = (map[t.categoryId] ?? 0) + toCents(t.amount);
    }
  }
  return Object.fromEntries(
    Object.entries(map).map(([k, v]) => [k, fromCents(v)])
  );
}

export function getCategoryBreakdown(
  state: AppState,
  monthKey: string,
  type: 'income' | 'expense'
): { items: CategoryBreakdownItem[]; total: number } {
  const txs = getTransactionsForMonth(state, monthKey).filter(t => t.type === type);
  const totalCents = txs.reduce((acc, t) => acc + toCents(t.amount), 0);
  const total = fromCents(totalCents);

  if (totalCents === 0) {
    return { items: [], total: 0 };
  }

  const categoryTotals: Record<string, number> = {};
  for (const t of txs) {
    categoryTotals[t.categoryId] = (categoryTotals[t.categoryId] ?? 0) + toCents(t.amount);
  }

  const categoryMap = new Map<string, Category>(state.categories.map(c => [c.id, c]));

  const items: CategoryBreakdownItem[] = Object.entries(categoryTotals)
    .map(([catId, cents]) => {
      const cat = categoryMap.get(catId);
      const amount = fromCents(cents);
      const percent = Math.round((cents / totalCents) * 100);
      return {
        categoryId: catId,
        category: cat,
        name: cat?.name ?? catId,
        color: cat?.color ?? (type === 'income' ? '#74f6c8' : '#a49cff'),
        amount,
        percent,
      };
    })
    .sort((a, b) => b.amount - a.amount);

  return { items, total };
}

export function getMonthSummary(state: AppState, monthKey: string): MonthSummary {
  const txs = getTransactionsForMonth(state, monthKey);
  const incomeCents = txs
    .filter(t => t.type === 'income')
    .reduce((acc, t) => acc + toCents(t.amount), 0);
  const expenseCents = txs
    .filter(t => t.type === 'expense')
    .reduce((acc, t) => acc + toCents(t.amount), 0);

  const budgetedCategories = state.categories.filter(
    c => c.kind === 'expense' && (state.budgets[c.id] ?? 0) > 0
  );
  const totalBudgetCents = budgetedCategories.reduce(
    (acc, c) => acc + toCents(state.budgets[c.id]),
    0
  );

  const budgetedCatIds = new Set(budgetedCategories.map(c => c.id));
  const budgetedSpentCents = txs
    .filter(t => t.type === 'expense' && budgetedCatIds.has(t.categoryId))
    .reduce((acc, t) => acc + toCents(t.amount), 0);

  return {
    income: fromCents(incomeCents),
    expenses: fromCents(expenseCents),
    balance: fromCents(incomeCents - expenseCents),
    budget: fromCents(totalBudgetCents),
    budgetedSpent: fromCents(budgetedSpentCents),
    remaining: fromCents(totalBudgetCents - budgetedSpentCents),
  };
}

export function getHistoricalChartData(state: AppState, currentMonthKey: string): ChartMonthData[] {
  return Array.from({ length: 6 }, (_, i) => {
    const monthKey = offsetMonth(currentMonthKey, i - 5);
    const summary = getMonthSummary(state, monthKey);
    return {
      month: formatMonthYear(monthKey, 'short'),
      monthKey,
      income: summary.income,
      expenses: summary.expenses,
    };
  });
}

export function generateInsights(state: AppState, monthKey: string): Insight[] {
  const summary = getMonthSummary(state, monthKey);
  const priorMonthKey = offsetMonth(monthKey, -1);
  const isCurrentCalendarMonth = monthKey === getCurrentMonthKey();
  const todayDay = Number(getTodayString().slice(-2));

  const priorTxs = isCurrentCalendarMonth
    ? getTransactionsForMonth(state, priorMonthKey).filter(
        t => Number(t.date.slice(-2)) <= todayDay
      )
    : getTransactionsForMonth(state, priorMonthKey);

  const priorExpense = fromCents(
    priorTxs
      .filter(t => t.type === 'expense')
      .reduce((acc, t) => acc + toCents(t.amount), 0)
  );

  const categorySpending = getCategorySpendingForMonth(state, monthKey);
  const expenseCategories = state.categories.filter(c => c.kind === 'expense');
  const insights: Insight[] = [];

  // Over budget categories
  const overBudgetCats = expenseCategories
    .filter(
      c =>
        toCents(state.budgets[c.id] ?? 0) > 0 &&
        toCents(categorySpending[c.id] ?? 0) > toCents(state.budgets[c.id])
    )
    .sort(
      (a, b) =>
        toCents(categorySpending[b.id] ?? 0) -
        toCents(state.budgets[b.id] ?? 0) -
        (toCents(categorySpending[a.id] ?? 0) - toCents(state.budgets[a.id] ?? 0))
    );

  for (const cat of overBudgetCats.slice(0, 2)) {
    const budget = state.budgets[cat.id];
    const diff = fromCents(
      toCents(categorySpending[cat.id]) - toCents(budget)
    );
    const pct = Math.round((diff / budget) * 100);
    insights.push({
      id: `over-${cat.id}`,
      tone: 'warning',
      title: `${cat.name} is ${pct}% over budget`,
      detail: `That’s ${formatCurrency(diff)} above your ${formatCurrency(budget)} monthly plan.`,
    });
  }

  // Month-over-month comparison
  if (priorExpense > 0 && summary.expenses > 0) {
    const pctDiff = Math.round(
      (Math.abs(summary.expenses - priorExpense) / priorExpense) * 100
    );
    insights.push({
      id: 'month-change',
      tone: summary.expenses <= priorExpense ? 'positive' : 'neutral',
      title: `Spending is ${pctDiff}% ${summary.expenses <= priorExpense ? 'lower' : 'higher'} than last month${isCurrentCalendarMonth ? ' at this point' : ''}`,
      detail: `You’ve spent ${formatCurrency(summary.expenses)} in ${formatMonthYear(monthKey)} versus ${formatCurrency(priorExpense)} in ${formatMonthYear(priorMonthKey)}${isCurrentCalendarMonth ? ` through day ${todayDay}` : ''}.`,
    });
  }

  // Headroom in budget
  const headroomCat = expenseCategories
    .filter(
      c =>
        toCents(categorySpending[c.id] ?? 0) > 0 &&
        toCents(state.budgets[c.id] ?? 0) > toCents(categorySpending[c.id] ?? 0)
    )
    .sort(
      (a, b) =>
        (categorySpending[b.id] ?? 0) - (categorySpending[a.id] ?? 0)
    )[0];

  if (headroomCat) {
    const left = fromCents(
      toCents(state.budgets[headroomCat.id]) - toCents(categorySpending[headroomCat.id])
    );
    const usedPct = Math.round(
      (categorySpending[headroomCat.id] / state.budgets[headroomCat.id]) * 100
    );
    insights.push({
      id: 'room',
      tone: 'positive',
      title: `${headroomCat.name} has ${formatCurrency(left)} left`,
      detail: `You’ve used ${usedPct}% of this category’s monthly budget.`,
    });
  }

  // Savings rate
  if (summary.income > 0) {
    const remainingPct = Math.round((summary.balance / summary.income) * 100);
    insights.push({
      id: 'savings',
      tone: summary.balance >= 0 ? 'positive' : 'warning',
      title: `${remainingPct}% of income remains`,
      detail: `${formatCurrency(summary.balance)} after ${formatCurrency(summary.expenses)} in expenses this month.`,
    });
  }

  if (!insights.length) {
    insights.push({
      id: 'empty',
      tone: 'neutral',
      title: 'Your next insight is one transaction away',
      detail: 'Add income or an expense to start seeing patterns here.',
    });
  }

  return insights;
}
