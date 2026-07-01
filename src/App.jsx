import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  CopyPlus,
  Download,
  FileUp,
  LineChart,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  TriangleAlert,
  Trash2,
  WalletCards,
} from 'lucide-react';

const STORAGE_KEY = 'expenses-app-json-v1';
const currencyOptions = ['MXN', 'USD', 'EUR'];
const entryTypes = [
  { value: 'fixed', label: 'Fijo' },
  { value: 'variable', label: 'Variable' },
];

const defaultCategories = {
  income: ['Sueldo', 'Freelance', 'Ventas', 'Bonos', 'Otros'],
  expense: ['Renta', 'Servicios', 'Comida', 'Transporte', 'Salud', 'Ocio', 'Deudas', 'Otros'],
  unexpected: ['Carro', 'Casa', 'Salud', 'Familia', 'Trabajo', 'Otro'],
};

const createId = () => {
  if (crypto?.randomUUID) return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
};

const getMonthKey = (date = new Date()) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
};

const addMonths = (monthKey, delta) => {
  const [year, month] = monthKey.split('-').map(Number);
  return getMonthKey(new Date(year, month - 1 + delta, 1));
};

const monthName = (monthKey) => {
  const [year, month] = monthKey.split('-').map(Number);
  return new Intl.DateTimeFormat('es-MX', { month: 'long', year: 'numeric' }).format(
    new Date(year, month - 1, 1),
  );
};

const normalizeAmount = (value) => {
  const amount = Number(value);
  return Number.isFinite(amount) ? Math.max(0, amount) : 0;
};

const emptyMonth = () => ({ income: [], expenses: [], unexpected: [] });

const normalizeMonth = (month = {}) => ({
  income: Array.isArray(month.income) ? month.income : [],
  expenses: Array.isArray(month.expenses) ? month.expenses : [],
  unexpected: Array.isArray(month.unexpected) ? month.unexpected : [],
});

const normalizeMonths = (months = {}) =>
  Object.fromEntries(Object.entries(months).map(([key, month]) => [key, normalizeMonth(month)]));

const starterData = () => ({
  profile: {
    currency: 'MXN',
    monthlyTarget: 0,
  },
  months: {
    [getMonthKey()]: emptyMonth(),
  },
});

const loadData = () => {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return starterData();
    const parsed = JSON.parse(saved);
    return {
      profile: {
        currency: parsed.profile?.currency || 'MXN',
        monthlyTarget: normalizeAmount(parsed.profile?.monthlyTarget || 0),
      },
      months: parsed.months ? normalizeMonths(parsed.months) : { [getMonthKey()]: emptyMonth() },
    };
  } catch {
    return starterData();
  }
};

const formatMoney = (amount, currency) =>
  new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(amount || 0);

const getTotals = (month) => {
  const normalizedMonth = normalizeMonth(month);
  const income = normalizedMonth.income.reduce((total, item) => total + item.amount, 0);
  const expenses = normalizedMonth.expenses.reduce((total, item) => total + item.amount, 0);
  const unexpected = normalizedMonth.unexpected.reduce((total, item) => total + item.amount, 0);
  const fixedIncome = normalizedMonth.income
    .filter((item) => item.type === 'fixed')
    .reduce((total, item) => total + item.amount, 0);
  const variableIncome = income - fixedIncome;
  const fixedExpenses = normalizedMonth.expenses
    .filter((item) => item.type === 'fixed')
    .reduce((total, item) => total + item.amount, 0);
  const variableExpenses = expenses - fixedExpenses;

  return {
    income,
    expenses,
    unexpected,
    balance: income - expenses,
    realBalance: income - expenses - unexpected,
    fixedIncome,
    variableIncome,
    fixedExpenses,
    variableExpenses,
    savingRate: income > 0 ? ((income - expenses) / income) * 100 : 0,
    realSavingRate: income > 0 ? ((income - expenses - unexpected) / income) * 100 : 0,
  };
};

const blankForm = {
  name: '',
  amount: '',
  type: 'fixed',
  category: '',
  notes: '',
};

function App() {
  const fileInputRef = useRef(null);
  const [data, setData] = useState(loadData);
  const [selectedMonth, setSelectedMonth] = useState(getMonthKey());
  const [forms, setForms] = useState({ income: blankForm, expense: blankForm, unexpected: blankForm });
  const [editing, setEditing] = useState(null);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data, null, 2));
  }, [data]);

  const currentMonth = normalizeMonth(data.months[selectedMonth]);
  const totals = useMemo(() => getTotals(currentMonth), [currentMonth]);

  const monthsWithCurrent = useMemo(() => {
    const keys = new Set([...Object.keys(data.months), selectedMonth]);
    return [...keys].sort();
  }, [data.months, selectedMonth]);

  const history = useMemo(
    () =>
      monthsWithCurrent
        .map((key) => ({ key, totals: getTotals(data.months[key] || emptyMonth()) }))
        .sort((a, b) => b.key.localeCompare(a.key)),
    [data.months, monthsWithCurrent],
  );

  const maxHistoryTotal = Math.max(
    1,
    ...history.map((item) => Math.max(item.totals.income, item.totals.expenses, item.totals.unexpected)),
  );

  const updateProfile = (field, value) => {
    setData((previous) => ({
      ...previous,
      profile: {
        ...previous.profile,
        [field]: field === 'monthlyTarget' ? normalizeAmount(value) : value,
      },
    }));
  };

  const ensureMonth = (monthKey) => {
    setData((previous) => ({
      ...previous,
      months: {
        ...previous.months,
        [monthKey]: previous.months[monthKey] || emptyMonth(),
      },
    }));
  };

  const changeMonth = (monthKey) => {
    setSelectedMonth(monthKey);
    ensureMonth(monthKey);
  };

  const updateForm = (kind, field, value) => {
    setForms((previous) => ({
      ...previous,
      [kind]: {
        ...previous[kind],
        [field]: value,
      },
    }));
  };

  const submitEntry = (kind) => {
    const form = forms[kind];
    const targetList = kind === 'income' ? 'income' : kind === 'unexpected' ? 'unexpected' : 'expenses';
    const name = form.name.trim();
    const amount = normalizeAmount(form.amount);
    if (!name || amount <= 0) return;

    const entry = {
      id: editing?.kind === kind ? editing.id : createId(),
      name,
      amount,
      type: kind === 'unexpected' ? 'unexpected' : form.type,
      category: form.category || 'Otros',
      notes: form.notes.trim(),
    };

    setData((previous) => {
      const month = normalizeMonth(previous.months[selectedMonth]);
      const currentItems = month[targetList];
      const nextItems =
        editing?.kind === kind
          ? currentItems.map((item) => (item.id === editing.id ? entry : item))
          : [...currentItems, entry];

      return {
        ...previous,
        months: {
          ...previous.months,
          [selectedMonth]: {
            ...month,
            [targetList]: nextItems,
          },
        },
      };
    });

    setForms((previous) => ({ ...previous, [kind]: blankForm }));
    setEditing(null);
  };

  const editEntry = (kind, entry) => {
    setForms((previous) => ({
      ...previous,
      [kind]: {
        name: entry.name,
        amount: String(entry.amount),
        type: entry.type,
        category: entry.category,
        notes: entry.notes || '',
      },
    }));
    setEditing({ kind, id: entry.id });
  };

  const deleteEntry = (kind, id) => {
    const targetList = kind === 'income' ? 'income' : kind === 'unexpected' ? 'unexpected' : 'expenses';
    setData((previous) => {
      const month = normalizeMonth(previous.months[selectedMonth]);
      return {
        ...previous,
        months: {
          ...previous.months,
          [selectedMonth]: {
            ...month,
            [targetList]: month[targetList].filter((item) => item.id !== id),
          },
        },
      };
    });

    if (editing?.kind === kind && editing.id === id) {
      setEditing(null);
      setForms((previous) => ({ ...previous, [kind]: blankForm }));
    }
  };

  const copyFixedFromPreviousMonth = () => {
    const previousKey = addMonths(selectedMonth, -1);
    const previousMonth = normalizeMonth(data.months[previousKey]);
    if (!previousMonth) return;

    setData((previous) => {
      const month = normalizeMonth(previous.months[selectedMonth]);
      const existingNames = new Set(
        [...month.income, ...month.expenses].map((item) => `${item.type}-${item.name}-${item.amount}`),
      );

      const copyItems = (items) =>
        items
          .filter((item) => item.type === 'fixed')
          .filter((item) => !existingNames.has(`${item.type}-${item.name}-${item.amount}`))
          .map((item) => ({ ...item, id: createId() }));

      return {
        ...previous,
        months: {
          ...previous.months,
          [selectedMonth]: {
            ...month,
            income: [...month.income, ...copyItems(previousMonth.income)],
            expenses: [...month.expenses, ...copyItems(previousMonth.expenses)],
          },
        },
      };
    });
  };

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `gastos-${selectedMonth}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const importJson = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!parsed.months || !parsed.profile) throw new Error('Invalid format');
      setData({
        profile: {
          currency: parsed.profile.currency || 'MXN',
          monthlyTarget: normalizeAmount(parsed.profile.monthlyTarget || 0),
        },
        months: normalizeMonths(parsed.months),
      });
      const importedMonths = Object.keys(parsed.months).sort();
      setSelectedMonth(importedMonths.at(-1) || getMonthKey());
    } catch {
      alert('No pude importar ese JSON. Revisa que sea un respaldo exportado desde esta app.');
    } finally {
      event.target.value = '';
    }
  };

  const resetMonth = () => {
    const confirmed = confirm(`Esto borrará los movimientos de ${monthName(selectedMonth)}.`);
    if (!confirmed) return;
    setData((previous) => ({
      ...previous,
      months: {
        ...previous.months,
        [selectedMonth]: emptyMonth(),
      },
    }));
  };

  return (
    <main className="min-h-screen bg-[#f6f7f9] text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-5 px-4 py-5 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
            <div>
              <div className="flex items-center gap-3">
                <span className="grid h-11 w-11 place-items-center rounded-md bg-teal-600 text-white shadow-soft">
                  <WalletCards size={23} />
                </span>
                <div>
                  <h1 className="text-2xl font-semibold tracking-normal text-slate-950 sm:text-3xl">
                    Control de gastos
                  </h1>
                  <p className="mt-1 text-sm text-slate-500">
                    {monthName(selectedMonth)} · datos guardados en JSON local
                  </p>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <IconButton
                label="Exportar JSON"
                icon={<Download size={18} />}
                onClick={exportJson}
                variant="secondary"
              />
              <IconButton
                label="Importar JSON"
                icon={<FileUp size={18} />}
                onClick={() => fileInputRef.current?.click()}
                variant="secondary"
              />
              <input ref={fileInputRef} type="file" accept="application/json" hidden onChange={importJson} />
            </div>
          </div>

          <section className="grid gap-3 md:grid-cols-[minmax(0,1fr)_auto] md:items-end">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="Mes">
                <div className="flex overflow-hidden rounded-md border border-slate-300 bg-white">
                  <button
                    className="grid h-11 w-11 place-items-center border-r border-slate-200 text-slate-600 hover:bg-slate-50"
                    type="button"
                    title="Mes anterior"
                    onClick={() => changeMonth(addMonths(selectedMonth, -1))}
                  >
                    <ArrowLeft size={17} />
                  </button>
                  <input
                    className="h-11 min-w-0 flex-1 px-3 text-sm font-medium text-slate-900"
                    type="month"
                    value={selectedMonth}
                    onChange={(event) => changeMonth(event.target.value)}
                  />
                  <button
                    className="grid h-11 w-11 place-items-center border-l border-slate-200 text-slate-600 hover:bg-slate-50"
                    type="button"
                    title="Mes siguiente"
                    onClick={() => changeMonth(addMonths(selectedMonth, 1))}
                  >
                    <ArrowRight size={17} />
                  </button>
                </div>
              </Field>
              <Field label="Moneda">
                <select
                  className="h-11 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
                  value={data.profile.currency}
                  onChange={(event) => updateProfile('currency', event.target.value)}
                >
                  {currencyOptions.map((currency) => (
                    <option key={currency} value={currency}>
                      {currency}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Meta de ahorro mensual">
                <input
                  className="number-input h-11 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
                  type="number"
                  min="0"
                  value={data.profile.monthlyTarget || ''}
                  onChange={(event) => updateProfile('monthlyTarget', event.target.value)}
                  placeholder="0"
                />
              </Field>
              <div className="flex items-end gap-2">
                <button
                  className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-md bg-slate-900 px-3 text-sm font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-300"
                  type="button"
                  onClick={copyFixedFromPreviousMonth}
                  disabled={!data.months[addMonths(selectedMonth, -1)]}
                >
                  <CopyPlus size={17} />
                  Copiar fijos
                </button>
                <IconButton
                  label="Limpiar mes"
                  icon={<RotateCcw size={17} />}
                  onClick={resetMonth}
                  variant="danger"
                />
              </div>
            </div>
          </section>
        </div>
      </header>

      <div className="mx-auto grid max-w-7xl gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:px-8">
        <section className="space-y-6">
          <SummaryGrid totals={totals} currency={data.profile.currency} target={data.profile.monthlyTarget} />

          <div className="grid gap-6 xl:grid-cols-2">
            <EntryPanel
              title="Ingresos"
              kind="income"
              icon={<Plus size={18} />}
              entries={currentMonth.income}
              form={forms.income}
              currency={data.profile.currency}
              editing={editing?.kind === 'income'}
              onChange={(field, value) => updateForm('income', field, value)}
              onSubmit={() => submitEntry('income')}
              onEdit={(entry) => editEntry('income', entry)}
              onDelete={(id) => deleteEntry('income', id)}
            />

            <EntryPanel
              title="Gastos planeados"
              kind="expense"
              icon={<Trash2 size={18} />}
              entries={currentMonth.expenses}
              form={forms.expense}
              currency={data.profile.currency}
              editing={editing?.kind === 'expense'}
              onChange={(field, value) => updateForm('expense', field, value)}
              onSubmit={() => submitEntry('expense')}
              onEdit={(entry) => editEntry('expense', entry)}
              onDelete={(id) => deleteEntry('expense', id)}
            />
          </div>

          <EntryPanel
            title="Imprevistos"
            kind="unexpected"
            icon={<TriangleAlert size={18} />}
            entries={currentMonth.unexpected}
            form={forms.unexpected}
            currency={data.profile.currency}
            editing={editing?.kind === 'unexpected'}
            showType={false}
            helperText="Se registran aparte y no afectan el balance general ni la meta de ahorro."
            onChange={(field, value) => updateForm('unexpected', field, value)}
            onSubmit={() => submitEntry('unexpected')}
            onEdit={(entry) => editEntry('unexpected', entry)}
            onDelete={(id) => deleteEntry('unexpected', id)}
          />
        </section>

        <aside className="space-y-6">
          <BreakdownPanel month={currentMonth} currency={data.profile.currency} />
          <HistoryPanel
            history={history}
            currency={data.profile.currency}
            maxHistoryTotal={maxHistoryTotal}
            selectedMonth={selectedMonth}
            onSelect={changeMonth}
          />
        </aside>
      </div>
    </main>
  );
}

function SummaryGrid({ totals, currency, target }) {
  const targetProgress = target > 0 ? Math.min(100, Math.max(0, (totals.balance / target) * 100)) : 0;
  const items = [
    {
      label: 'Ingresos',
      value: formatMoney(totals.income, currency),
      detail: `Fijos ${formatMoney(totals.fixedIncome, currency)} · Variables ${formatMoney(totals.variableIncome, currency)}`,
      tone: 'bg-teal-600',
    },
    {
      label: 'Gastos planeados',
      value: formatMoney(totals.expenses, currency),
      detail: `Fijos ${formatMoney(totals.fixedExpenses, currency)} · Variables ${formatMoney(totals.variableExpenses, currency)}`,
      tone: 'bg-rose-600',
    },
    {
      label: 'Balance',
      value: formatMoney(totals.balance, currency),
      detail: `Ahorro ${totals.savingRate.toFixed(1)}%`,
      tone: totals.balance >= 0 ? 'bg-emerald-600' : 'bg-amber-600',
    },
    {
      label: 'Imprevistos',
      value: formatMoney(totals.unexpected, currency),
      detail: `Balance real ${formatMoney(totals.realBalance, currency)} · ahorro real ${totals.realSavingRate.toFixed(1)}%`,
      tone: 'bg-orange-500',
    },
    {
      label: 'Meta',
      value: target > 0 ? `${targetProgress.toFixed(0)}%` : 'Sin meta',
      detail: target > 0 ? `${formatMoney(Math.max(0, target - totals.balance), currency)} por lograr` : 'Define una meta mensual',
      tone: 'bg-indigo-600',
    },
  ];

  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {items.map((item) => (
        <article key={item.label} className="rounded-lg border border-slate-200 bg-white p-4 shadow-soft">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-slate-500">{item.label}</p>
              <p className="mt-2 text-2xl font-semibold text-slate-950">{item.value}</p>
            </div>
            <span className={`mt-1 h-3 w-3 rounded-full ${item.tone}`} />
          </div>
          <p className="mt-3 min-h-10 text-sm leading-5 text-slate-500">{item.detail}</p>
        </article>
      ))}
    </div>
  );
}

function EntryPanel({
  title,
  kind,
  icon,
  entries,
  form,
  currency,
  editing,
  showType = true,
  helperText,
  onChange,
  onSubmit,
  onEdit,
  onDelete,
}) {
  const categories = defaultCategories[kind];
  const total = entries.reduce((sum, item) => sum + item.amount, 0);
  const placeholder = {
    income: 'Sueldo, bono, venta',
    expense: 'Renta, súper, gasolina',
    unexpected: 'Reparación del carro, deducible, urgencia',
  }[kind];

  return (
    <section className="rounded-lg border border-slate-200 bg-white shadow-soft">
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-4">
        <div className="flex items-center gap-2">
          <span className="grid h-9 w-9 place-items-center rounded-md bg-slate-100 text-slate-700">{icon}</span>
          <div>
            <h2 className="font-semibold text-slate-950">{title}</h2>
            <p className="text-sm text-slate-500">{formatMoney(total, currency)}</p>
          </div>
        </div>
      </div>

      {helperText ? (
        <p className="border-b border-slate-200 px-4 py-3 text-sm text-slate-500">{helperText}</p>
      ) : null}

      <div className="grid gap-3 border-b border-slate-200 p-4">
        <Field label="Concepto">
          <input
            data-testid={`${kind}-name`}
            className="h-10 w-full rounded-md border border-slate-300 px-3 text-sm"
            value={form.name}
            onChange={(event) => onChange('name', event.target.value)}
            placeholder={placeholder}
          />
        </Field>
        <div className={showType ? 'grid gap-3 sm:grid-cols-2' : 'grid gap-3'}>
          <Field label="Monto">
            <input
              data-testid={`${kind}-amount`}
              className="number-input h-10 w-full rounded-md border border-slate-300 px-3 text-sm"
              type="number"
              min="0"
              value={form.amount}
              onChange={(event) => onChange('amount', event.target.value)}
              placeholder="0"
            />
          </Field>
          {showType ? (
            <Field label="Tipo">
              <select
                data-testid={`${kind}-type`}
                className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
                value={form.type}
                onChange={(event) => onChange('type', event.target.value)}
              >
                {entryTypes.map((type) => (
                  <option key={type.value} value={type.value}>
                    {type.label}
                  </option>
                ))}
              </select>
            </Field>
          ) : null}
        </div>
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
          <Field label="Categoría">
            <select
              data-testid={`${kind}-category`}
              className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
              value={form.category}
              onChange={(event) => onChange('category', event.target.value)}
            >
              <option value="">Otros</option>
              {categories.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>
          </Field>
          <button
            data-testid={`${kind}-submit`}
            className="inline-flex h-10 items-center justify-center gap-2 self-end rounded-md bg-teal-600 px-4 text-sm font-semibold text-white hover:bg-teal-700"
            type="button"
            onClick={onSubmit}
          >
            {editing ? <Save size={16} /> : <Plus size={16} />}
            {editing ? 'Guardar' : 'Agregar'}
          </button>
        </div>
      </div>

      <div className="divide-y divide-slate-100">
        {entries.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-slate-500">Sin movimientos en este mes.</p>
        ) : (
          entries.map((entry) => (
            <div key={entry.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 px-4 py-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="truncate font-medium text-slate-950">{entry.name}</p>
                  {showType ? (
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                      {entry.type === 'fixed' ? 'Fijo' : 'Variable'}
                    </span>
                  ) : null}
                </div>
                <p className="mt-1 text-sm text-slate-500">{entry.category || 'Otros'}</p>
              </div>
              <div className="text-right">
                <p className="font-semibold text-slate-950">{formatMoney(entry.amount, currency)}</p>
                <div className="mt-2 flex justify-end gap-1">
                  <button
                    className="grid h-8 w-8 place-items-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                    type="button"
                    title="Editar"
                    onClick={() => onEdit(entry)}
                  >
                    <Pencil size={15} />
                  </button>
                  <button
                    className="grid h-8 w-8 place-items-center rounded-md text-rose-600 hover:bg-rose-50"
                    type="button"
                    title="Eliminar"
                    onClick={() => onDelete(entry.id)}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </section>
  );
}

function BreakdownPanel({ month, currency }) {
  const categories = [...month.expenses].reduce((acc, item) => {
    const key = item.category || 'Otros';
    acc[key] = (acc[key] || 0) + item.amount;
    return acc;
  }, {});
  const rows = Object.entries(categories).sort((a, b) => b[1] - a[1]);
  const total = rows.reduce((sum, [, amount]) => sum + amount, 0);

  return (
    <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-soft">
      <div className="mb-4 flex items-center gap-2">
        <LineChart size={18} className="text-teal-700" />
        <h2 className="font-semibold text-slate-950">Gasto planeado por categoría</h2>
      </div>
      <div className="space-y-3">
        {rows.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500">No hay gastos para comparar.</p>
        ) : (
          rows.map(([category, amount]) => {
            const percentage = total > 0 ? (amount / total) * 100 : 0;
            return (
              <div key={category}>
                <div className="flex items-center justify-between gap-3 text-sm">
                  <span className="font-medium text-slate-700">{category}</span>
                  <span className="text-slate-500">{formatMoney(amount, currency)}</span>
                </div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100">
                  <div className="h-full rounded-full bg-amber-500" style={{ width: `${percentage}%` }} />
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}

function HistoryPanel({ history, currency, maxHistoryTotal, selectedMonth, onSelect }) {
  return (
    <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-soft">
      <div className="mb-4 flex items-center gap-2">
        <CalendarDays size={18} className="text-teal-700" />
        <h2 className="font-semibold text-slate-950">Resumen mes por mes</h2>
      </div>
      <div className="space-y-3">
        {history.map(({ key, totals }) => (
          <button
            key={key}
            className={`w-full rounded-md border p-3 text-left transition ${
              selectedMonth === key ? 'border-teal-500 bg-teal-50' : 'border-slate-200 hover:bg-slate-50'
            }`}
            type="button"
            onClick={() => onSelect(key)}
          >
            <div className="flex items-center justify-between gap-3">
              <span className="font-medium capitalize text-slate-950">{monthName(key)}</span>
              <span className={totals.balance >= 0 ? 'text-sm font-semibold text-emerald-700' : 'text-sm font-semibold text-rose-700'}>
                {formatMoney(totals.balance, currency)}
              </span>
            </div>
            <div className="mt-3 grid gap-2">
              <HistoryBar label="Ingreso" amount={totals.income} max={maxHistoryTotal} color="bg-teal-600" currency={currency} />
              <HistoryBar label="Gasto" amount={totals.expenses} max={maxHistoryTotal} color="bg-rose-500" currency={currency} />
              <HistoryBar
                label="Imprev."
                amount={totals.unexpected}
                max={maxHistoryTotal}
                color="bg-orange-500"
                currency={currency}
              />
            </div>
          </button>
        ))}
      </div>
    </section>
  );
}

function HistoryBar({ label, amount, max, color, currency }) {
  return (
    <div className="grid grid-cols-[56px_minmax(0,1fr)_72px] items-center gap-2 text-xs text-slate-500">
      <span>{label}</span>
      <div className="h-2 overflow-hidden rounded-full bg-white ring-1 ring-slate-200">
        <div className={`h-full rounded-full ${color}`} style={{ width: `${Math.max(4, (amount / max) * 100)}%` }} />
      </div>
      <span className="text-right">{formatMoney(amount, currency)}</span>
    </div>
  );
}

function Field({ label, children }) {
  return (
    <label className="grid gap-1.5">
      <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</span>
      {children}
    </label>
  );
}

function IconButton({ label, icon, onClick, variant = 'primary' }) {
  const styles = {
    primary: 'bg-teal-600 text-white hover:bg-teal-700',
    secondary: 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50',
    danger: 'border border-rose-200 bg-white text-rose-700 hover:bg-rose-50',
  };

  return (
    <button
      className={`inline-flex h-11 items-center justify-center gap-2 rounded-md px-3 text-sm font-semibold ${styles[variant]}`}
      type="button"
      title={label}
      onClick={onClick}
    >
      {icon}
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}

export default App;
