import DateField from '@/Components/DateField';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import AdminLayout from '@/Layouts/AdminLayout';
import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import Swal from 'sweetalert2';
import AccountAllocationFields from '@/Components/AccountAllocationFields';
import SearchableSelect from '@/Components/SearchableSelect';
import TableExportButtons from '@/Components/TableExportButtons';

const inputClass = 'w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20';
const labelClass = 'mb-2 block text-xs font-black uppercase tracking-wider text-slate-600';
const money = (value) => `৳${Number(value || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function SummaryCard({ label, value, icon, tone }) {
    const styles = {
        emerald: 'border-emerald-100 bg-emerald-50 text-emerald-700',
        rose: 'border-rose-100 bg-rose-50 text-rose-700',
        indigo: 'border-indigo-100 bg-indigo-50 text-indigo-700',
        violet: 'border-violet-100 bg-violet-50 text-violet-700',
    };

    return (
        <div className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${styles[tone]}`}>
                <i className={`fa-solid ${icon} text-lg`}></i>
            </div>
            <div className="min-w-0">
                <p className="text-[11px] font-extrabold uppercase tracking-widest text-slate-500">{label}</p>
                <p className="mt-1 truncate text-xl font-black tabular-nums text-slate-900">{money(value)}</p>
            </div>
        </div>
    );
}

export default function Index({
    loans = {},
    accounts = [],
    clients = [],
    employees = [],
    otherLenders = [],
    otherBorrowers = [],
    filters = {},
    totalBorrowed = 0,
    totalLent = 0,
    totalDue = 0,
    totalReceivable = 0,
    totalPrincipalReturned = 0,
    totalPrincipalReceived = 0,
    totalInterestPaid = 0,
    totalInterestReceived = 0,
}) {
    const { auth } = usePage().props;
    const permissions = auth?.permissions || [];
    const isSuperAdmin = auth?.roles?.includes('Super Admin') || auth?.roles?.includes('super-admin');
    const can = (permission) => isSuperAdmin || permissions.includes(permission)
        || permissions.includes('manage_loans') || permissions.includes('manage_investments');
    const rows = loans.data || [];

    const [showLoanForm, setShowLoanForm] = useState(false);
    const [editingLoan, setEditingLoan] = useState(null);
    const [repayingLoan, setRepayingLoan] = useState(null);
    const [bulkLoans, setBulkLoans] = useState([]);
    const [bulkLenderName, setBulkLenderName] = useState('');
    const [bulkDirection, setBulkDirection] = useState('borrowed');
    const [showBulkRepayment, setShowBulkRepayment] = useState(false);
    const [convertingLoan, setConvertingLoan] = useState(null);
    const [expandedLenderId, setExpandedLenderId] = useState(null);
    const [historyLoan, setHistoryLoan] = useState(null);
    const [search, setSearch] = useState(() => new URLSearchParams(window.location.search).get('search') || filters.search || '');
    const [perPage, setPerPage] = useState(() => new URLSearchParams(window.location.search).get('per_page') || filters.per_page || '25');
    const [startDate, setStartDate] = useState(filters.start_date || '');
    const [endDate, setEndDate] = useState(filters.end_date || '');
    const firstRender = useRef(true);

    const loanForm = useForm({
        direction: 'borrowed',
        lender_source: 'staff',
        employee_profile_id: '',
        lender_name: '',
        lender_phone: '',
        account_id: '',
        account_payments: [{ account_id: '', amount: '' }],
        amount: '',
        date: new Date().toISOString().slice(0, 10),
        purpose: '',
        note: '',
    });
    const repaymentForm = useForm({
        account_id: '',
        account_payments: [{ account_id: '', amount: '' }],
        principal_amount: 0,
        interest_amount: 0,
        payment_date: new Date().toISOString().slice(0, 10),
        note: '',
    });
    const bulkRepaymentForm = useForm({
        payments: [],
        account_payments: [{ account_id: '', amount: '' }],
        payment_date: new Date().toISOString().slice(0, 10),
        note: '',
    });
    const conversionForm = useForm({
        client_id: '',
        note: '',
    });

    useEffect(() => {
        if (firstRender.current) {
            firstRender.current = false;
            return undefined;
        }
        const timeout = setTimeout(() => {
            const params = { search, per_page: perPage };
            if (startDate) params.start_date = startDate;
            if (endDate) params.end_date = endDate;
            router.get(route('admin.loans.index'), params, { preserveState: true, replace: true });
        }, 350);
        return () => clearTimeout(timeout);
    }, [search, perPage, startDate, endDate]);

    const openNewLoan = () => {
        setEditingLoan(null);
        loanForm.clearErrors();
        loanForm.setData({
            direction: 'borrowed',
            lender_source: 'staff',
            employee_profile_id: '',
            lender_name: '',
            lender_phone: '',
            account_id: '',
            account_payments: [{ account_id: '', amount: '' }],
            amount: '',
            date: new Date().toISOString().slice(0, 10),
            purpose: '',
            note: '',
        });
        setShowLoanForm(true);
    };

    const openEditLoan = (loan) => {
        setEditingLoan(loan);
        loanForm.clearErrors();
        loanForm.setData({
            direction: loan.lender?.direction || 'borrowed',
            lender_source: loan.lender?.source || 'other',
            employee_profile_id: loan.lender?.employee_profile_id || '',
            lender_name: loan.lender?.name || '',
            lender_phone: loan.lender?.phone || '',
            account_id: loan.account_id || '',
            account_payments: loan.account_payments?.length
                ? loan.account_payments
                : [{ account_id: loan.account_id || '', amount: loan.amount }],
            amount: loan.amount,
            date: loan.date,
            purpose: loan.purpose || '',
            note: loan.note || '',
        });
        setShowLoanForm(true);
    };

    const openRepayment = (loan) => {
        setRepayingLoan(loan);
        repaymentForm.clearErrors();
        repaymentForm.setData({
            account_id: '',
            account_payments: [{ account_id: '', amount: loan.due_amount }],
            principal_amount: loan.due_amount,
            interest_amount: 0,
            payment_date: new Date().toISOString().slice(0, 10),
            note: '',
        });
    };

    const submitLoan = (event) => {
        event.preventDefault();
        if (!loanForm.data.account_payments?.length) {
            return Swal.fire('Account required', 'Allocate the loan amount to at least one account.', 'warning');
        }
        const options = {
            preserveScroll: true,
            onSuccess: () => {
                setShowLoanForm(false);
                Swal.fire({ icon: 'success', title: editingLoan ? 'Loan updated' : 'Loan recorded', timer: 1400, showConfirmButton: false });
            },
        };
        if (editingLoan) {
            loanForm.put(route('admin.loans.update', editingLoan.id), options);
        } else {
            loanForm.post(route('admin.loans.store'), options);
        }
    };

    const submitRepayment = (event) => {
        event.preventDefault();
        if (!repaymentForm.data.account_payments?.length) {
            return Swal.fire('Account required', repayingLoan.lender?.direction === 'lent' ? 'Choose an account to receive the payment into.' : 'Allocate the repayment to at least one account.', 'warning');
        }
        const total = Number(repaymentForm.data.principal_amount || 0) + Number(repaymentForm.data.interest_amount || 0);
        if (total <= 0) {
            return Swal.fire('Amount required', repayingLoan.lender?.direction === 'lent' ? 'Enter principal or interest received.' : 'Enter a principal or interest repayment amount.', 'warning');
        }
        if (Number(repaymentForm.data.principal_amount) > Number(repayingLoan.due_amount)) {
            return Swal.fire('Invalid amount', 'Principal repayment cannot exceed the remaining loan balance.', 'error');
        }
        repaymentForm.post(route('admin.loans.repay', repayingLoan.id), {
            preserveScroll: true,
            onSuccess: () => {
                setRepayingLoan(null);
                Swal.fire({ icon: 'success', title: repayingLoan.lender?.direction === 'lent' ? 'Payment received' : 'Repayment recorded', timer: 1400, showConfirmButton: false });
            },
        });
    };

    const openBulkRepayment = (lender) => {
        const payableLoans = lender.loans.filter(loan => Number(loan.due_amount) > 0);
        if (!payableLoans.length) return;
        const totalDue = payableLoans.reduce((sum, loan) => sum + Number(loan.due_amount), 0);
        setBulkLoans(payableLoans);
        setBulkLenderName(lender.name);
        setBulkDirection(lender.direction || 'borrowed');
        bulkRepaymentForm.clearErrors();
        bulkRepaymentForm.setData({
            payments: payableLoans.map(loan => ({
                loan_id: loan.id,
                principal_amount: Number(loan.due_amount),
                interest_amount: 0,
            })),
            account_payments: [{ account_id: '', amount: totalDue }],
            payment_date: new Date().toISOString().slice(0, 10),
            note: '',
        });
        setShowBulkRepayment(true);
    };

    const updateBulkPayment = (index, key, value) => {
        bulkRepaymentForm.setData(data => ({
            ...data,
            payments: data.payments.map((payment, paymentIndex) => {
                if (paymentIndex !== index) return payment;
                return { ...payment, [key]: value };
            }),
            account_payments: data.account_payments?.length === 1
                ? [{
                    ...data.account_payments[0],
                    amount: data.payments.reduce((sum, payment, paymentIndex) => {
                        const nextPayment = paymentIndex === index ? { ...payment, [key]: value } : payment;
                        return sum + Number(nextPayment.principal_amount || 0) + Number(nextPayment.interest_amount || 0);
                    }, 0),
                }]
                : data.account_payments,
        }));
    };

    const updateBulkAccountPayments = (rows) => bulkRepaymentForm.setData('account_payments', rows);

    const submitBulkRepayment = (event) => {
        event.preventDefault();
        if (!bulkRepaymentForm.data.payments.length) return;
        if (bulkPaymentTotal <= 0) {
            return Swal.fire('Amount required', 'Enter a principal or interest repayment amount.', 'warning');
        }
        bulkRepaymentForm.post(route('admin.loans.bulk-repay'), {
            preserveScroll: true,
            onSuccess: () => {
                setShowBulkRepayment(false);
                setBulkLoans([]);
                Swal.fire({ icon: 'success', title: bulkDirection === 'lent' ? 'Combined receipt recorded' : 'Combined repayment recorded', timer: 1500, showConfirmButton: false });
            },
        });
    };

    const openConversion = (loan) => {
        conversionForm.clearErrors();
        conversionForm.setData({
            client_id: '',
            note: loan.purpose || loan.note || '',
        });
        setConvertingLoan(loan);
    };

    const submitConversion = (event) => {
        event.preventDefault();
        if (!conversionForm.data.client_id) {
            return Swal.fire('Client required', 'Select the client for this advance.', 'warning');
        }
        conversionForm.post(route('admin.loans.convert-client-advance', convertingLoan.id), {
            preserveScroll: true,
            onSuccess: () => {
                setConvertingLoan(null);
                Swal.fire({ icon: 'success', title: 'Converted to Client Advance', timer: 1500, showConfirmButton: false });
            },
        });
    };

    const deleteLoan = (loan) => {
        Swal.fire({
            title: 'Delete this loan?',
            text: 'Its linked account movement will be reversed. Loans with payment history cannot be deleted.',
            icon: 'warning',
            showCancelButton: true,
            confirmButtonColor: '#dc2626',
            confirmButtonText: 'Delete loan',
        }).then((result) => {
            if (result.isConfirmed) {
                router.delete(route('admin.loans.destroy', loan.id), {
                    preserveScroll: true,
                    onError: (errors) => Swal.fire('Unable to delete', errors.error || 'This loan has repayment history.', 'error'),
                });
            }
        });
    };

    const exportRows = useMemo(() => rows.flatMap(group => group.loans.map((loan, index) => [
        `${group.name} · ${index + 1}`,
        group.name || '—',
        group.direction === 'lent' ? 'Lent to' : 'Borrowed from',
        group.source === 'staff' ? 'Staff' : 'Other',
        loan.date,
        loan.purpose || '—',
        Number(loan.amount || 0),
        Number(loan.principal_returned || 0),
        Number(loan.interest_paid || 0),
        Number(loan.due_amount || 0),
        loan.status,
    ])), [rows]);

    const accountOptions = accounts.map(account => ({ value: account.id, label: `${account.name} (${money(account.current_balance)})` }));
    const bulkPaymentTotal = bulkRepaymentForm.data.payments.reduce(
        (sum, payment) => sum + Number(payment.principal_amount || 0) + Number(payment.interest_amount || 0),
        0
    );

    return (
        <AdminLayout>
            <Head title="Loans" />

            <div className="mx-auto flex w-full min-w-0 max-w-[1500px] flex-col gap-6 pb-12">
                <section className="overflow-hidden rounded-2xl border border-indigo-100 bg-gradient-to-br from-white to-indigo-50 px-4 py-5 shadow-sm sm:px-8 sm:py-6">
                    <div className="flex items-start gap-4">
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow-lg shadow-indigo-600/20">
                            <i className="fa-solid fa-hand-holding-dollar text-xl"></i>
                        </div>
                        <div>
                            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-indigo-600">Borrowing and lending ledger</p>
                            <h1 className="mt-1 text-2xl font-black tracking-tight text-slate-900 sm:text-3xl">Loans & Money Lent</h1>
                            <p className="mt-2 max-w-2xl text-sm font-medium text-slate-600">
                                Record money borrowed from others or lent to someone, then track repayments and outstanding balances.
                            </p>
                        </div>
                    </div>
                </section>

                <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                    <SummaryCard label="Total Borrowed" value={totalBorrowed} icon="fa-arrow-down-to-bracket" tone="emerald" />
                    <SummaryCard label="Total Lent" value={totalLent} icon="fa-arrow-up-from-bracket" tone="indigo" />
                    <SummaryCard label="Principal Repaid" value={totalPrincipalReturned} icon="fa-money-bill-transfer" tone="violet" />
                    <SummaryCard label="Principal Received" value={totalPrincipalReceived} icon="fa-hand-holding-dollar" tone="emerald" />
                    <SummaryCard label="Payable Balance" value={totalDue} icon="fa-scale-unbalanced" tone="rose" />
                    <SummaryCard label="Receivable Balance" value={totalReceivable} icon="fa-wallet" tone="indigo" />
                    <SummaryCard label="Interest Paid" value={totalInterestPaid} icon="fa-percent" tone="violet" />
                    <SummaryCard label="Interest Received" value={totalInterestReceived} icon="fa-coins" tone="emerald" />
                </section>
                {(startDate || endDate) && (
                    <p className="-mt-3 text-xs font-medium text-slate-500">
                        Date range filters loans by their original loan date; settlement and outstanding totals include the full history of those loans.
                    </p>
                )}

                <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                    <div className="flex flex-col gap-4 border-b border-slate-100 px-5 py-5 lg:flex-row lg:items-center lg:justify-between">
                        <div>
                            <h2 className="text-lg font-black text-slate-900">Loan records</h2>
                            <p className="mt-1 text-xs font-semibold text-slate-500">{loans.total ?? rows.length} people in this ledger</p>
                            <p className="mt-1 text-xs font-medium text-slate-500">Borrowed and lent records are grouped separately for each person.</p>
                        </div>
                        <div className="flex flex-wrap items-center gap-3">
                            <TableExportButtons
                                headers={['Loan Entry', 'Person', 'Direction', 'Source', 'Date', 'Purpose', 'Principal', 'Principal Settled', 'Interest', 'Balance Due/Receivable', 'Status']}
                                rows={exportRows}
                                filename="loans-ledger"
                                title="Loans Ledger"
                            />
                            {can('create_loan') && (
                                <button onClick={openNewLoan} className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-extrabold text-white shadow-sm transition hover:bg-indigo-700">
                                    <i className="fa-solid fa-plus"></i> Record Loan
                                </button>
                            )}
                        </div>
                    </div>

                    <div className="flex flex-col gap-3 border-b border-slate-100 bg-slate-50/70 px-5 py-4 xl:flex-row xl:items-end xl:justify-between">
                        <div className="flex flex-wrap items-end gap-3">
                            <div className="relative w-full sm:w-[280px]">
                                <label className={labelClass}>Search</label>
                                <i className="fa-solid fa-magnifying-glass absolute left-3.5 top-[42px] -translate-y-1/2 text-xs text-slate-400"></i>
                                <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Person or purpose..." className={`${inputClass} py-2.5 pl-10`} />
                            </div>
                            <div className="w-full sm:w-auto">
                                <label className={labelClass}>Loan date from</label>
                                <DateField value={startDate} max={endDate || undefined} onChange={event => setStartDate(event.target.value)} className={`${inputClass} py-2.5`} />
                            </div>
                            <div className="w-full sm:w-auto">
                                <label className={labelClass}>Loan date to</label>
                                <DateField value={endDate} min={startDate || undefined} onChange={event => setEndDate(event.target.value)} className={`${inputClass} py-2.5`} />
                            </div>
                            {(startDate || endDate) && (
                                <button type="button" onClick={() => { setStartDate(''); setEndDate(''); }} className="w-full rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm font-bold text-rose-700 hover:bg-rose-100 sm:w-auto">
                                    Clear dates
                                </button>
                            )}
                        </div>
                        <label className="flex items-center gap-2 self-start text-xs font-bold text-slate-600 sm:self-auto">
                            Rows
                            <select value={perPage} onChange={(event) => setPerPage(event.target.value)} className="rounded-lg border-slate-300 py-2 text-xs font-bold">
                                {['10', '25', '50', '100', 'all'].map(value => <option key={value} value={value}>{value === 'all' ? 'All' : value}</option>)}
                            </select>
                        </label>
                    </div>

                    <div className="space-y-3 p-3 2xl:hidden">
                        {rows.length ? rows.map(lender => (
                            <article key={`mobile-${lender.id}`} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                                <div className="flex items-start justify-between gap-3">
                                    <button
                                        type="button"
                                        onClick={() => setExpandedLenderId(expandedLenderId === lender.id ? null : lender.id)}
                                        aria-expanded={expandedLenderId === lender.id}
                                        className="flex min-w-0 items-start gap-3 text-left"
                                    >
                                        <i className={`fa-solid fa-chevron-${expandedLenderId === lender.id ? 'down' : 'right'} mt-1 text-xs text-slate-400`}></i>
                                        <span className="min-w-0">
                                            <span className="block break-words font-extrabold text-slate-900">{lender.name}</span>
                                            <span className="mt-1 flex flex-wrap gap-1">
                                                <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-black uppercase ${lender.source === 'staff' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                                                    {lender.source === 'staff' ? 'Staff' : 'Other person'}
                                                </span>
                                                <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-black uppercase ${lender.direction === 'lent' ? 'bg-indigo-50 text-indigo-700' : 'bg-amber-50 text-amber-700'}`}>
                                                    {lender.direction === 'lent' ? 'Lent to' : 'Borrowed from'}
                                                </span>
                                            </span>
                                        </span>
                                    </button>
                                    <span className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-black uppercase ${lender.status === 'fully_paid' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
                                        {lender.status === 'fully_paid' ? 'Paid' : 'Active'}
                                    </span>
                                </div>
                                <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
                                    <div className="rounded-lg bg-slate-50 p-3">
                                        <p className="font-bold text-slate-500">Entries</p>
                                        <p className="mt-1 font-black text-slate-900">{lender.loans.length}</p>
                                    </div>
                                    <div className="rounded-lg bg-slate-50 p-3">
                                        <p className="font-bold text-slate-500">Total Principal</p>
                                        <p className="mt-1 font-black tabular-nums text-emerald-700">{money(lender.total_borrowed)}</p>
                                    </div>
                                    <div className="rounded-lg bg-slate-50 p-3">
                                        <p className="font-bold text-slate-500">{lender.direction === 'lent' ? 'Principal Received' : 'Principal Repaid'}</p>
                                        <p className="mt-1 font-black tabular-nums text-indigo-700">{money(lender.principal_returned)}</p>
                                    </div>
                                    <div className="rounded-lg bg-slate-50 p-3">
                                        <p className="font-bold text-slate-500">{lender.direction === 'lent' ? 'Interest Received' : 'Interest Paid'}</p>
                                        <p className="mt-1 font-black tabular-nums text-violet-700">{money(lender.interest_paid)}</p>
                                    </div>
                                    <div className="col-span-2 rounded-lg bg-rose-50 p-3">
                                        <p className="font-bold text-rose-600">{lender.direction === 'lent' ? 'Receivable Balance' : 'Payable Balance'}</p>
                                        <p className="mt-1 font-black tabular-nums text-rose-700">{money(lender.due_amount)}</p>
                                    </div>
                                </div>
                                {can('create_loan') && lender.due_amount > 0 && (
                                    <button onClick={() => openBulkRepayment(lender)} className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-3 py-2.5 text-xs font-extrabold text-white hover:bg-emerald-700">
                                        <i className="fa-solid fa-money-bill-transfer"></i> {lender.direction === 'lent' ? 'Collect All' : 'Repay All'}
                                    </button>
                                )}
                                {expandedLenderId === lender.id && (
                                    <div className="mt-4 space-y-3 border-t border-slate-100 pt-4">
                                        {lender.loans.map(loan => (
                                            <div key={loan.id} className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                                                <div className="flex flex-wrap items-start justify-between gap-2">
                                                    <div className="min-w-0">
                                                        <p className="font-bold text-slate-800">{loan.date}</p>
                                                        <p className="mt-1 break-words text-xs text-slate-500">{loan.purpose || '—'}</p>
                                                    </div>
                                                    <span className={`rounded-full px-2 py-1 text-[10px] font-black uppercase ${loan.status === 'fully_paid' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
                                                        {loan.status === 'fully_paid' ? 'Paid' : 'Active'}
                                                    </span>
                                                </div>
                                                <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                                                    <div><p className="text-slate-500">Amount</p><p className="mt-0.5 font-bold text-emerald-700">{money(loan.amount)}</p></div>
                                                    <div><p className="text-slate-500">{lender.direction === 'lent' ? 'Received' : 'Repaid'}</p><p className="mt-0.5 font-bold text-indigo-700">{money(loan.principal_returned)}</p></div>
                                                    <div><p className="text-slate-500">{lender.direction === 'lent' ? 'Interest received' : 'Interest paid'}</p><p className="mt-0.5 font-bold text-violet-700">{money(loan.interest_paid)}</p></div>
                                                    <div><p className="text-slate-500">{lender.direction === 'lent' ? 'Receivable' : 'Payable'}</p><p className="mt-0.5 font-black text-rose-700">{money(loan.due_amount)}</p></div>
                                                </div>
                                                <div className="mt-3 flex flex-wrap gap-2">
                                                    <button onClick={() => setHistoryLoan(loan)} aria-label="Repayment history" title="Repayment history" className="rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-100">
                                                        <i className="fa-solid fa-clock-rotate-left"></i>
                                                    </button>
                                                    {loan.status !== 'fully_paid' && can('create_loan') && (
                                                        <button onClick={() => openRepayment(loan)} aria-label={lender.direction === 'lent' ? 'Record received payment' : 'Record repayment'} title={lender.direction === 'lent' ? 'Record received payment' : 'Record repayment'} className="rounded-lg border border-emerald-200 bg-emerald-50 p-2 text-emerald-700 hover:bg-emerald-100">
                                                            <i className="fa-solid fa-money-bill-transfer"></i>
                                                        </button>
                                                    )}
                                                    {can('edit_loan') && (
                                                        <button onClick={() => openEditLoan(loan)} aria-label="Edit loan" title="Edit loan" className="rounded-lg border border-amber-200 bg-amber-50 p-2 text-amber-700 hover:bg-amber-100">
                                                            <i className="fa-solid fa-pen"></i>
                                                        </button>
                                                    )}
                                                    {lender.direction === 'borrowed' && loan.payment_history?.length === 0 && can('edit_loan') && (
                                                        <button onClick={() => openConversion(loan)} aria-label="Convert to client advance" title="Convert to client advance" className="rounded-lg border border-cyan-200 bg-cyan-50 p-2 text-cyan-700 hover:bg-cyan-100">
                                                            <i className="fa-solid fa-arrow-right-arrow-left"></i>
                                                        </button>
                                                    )}
                                                    {can('delete_loan') && loan.payment_history?.length === 0 && (
                                                        <button onClick={() => deleteLoan(loan)} aria-label="Delete loan" title="Delete loan" className="rounded-lg border border-rose-200 bg-rose-50 p-2 text-rose-700 hover:bg-rose-100">
                                                            <i className="fa-solid fa-trash"></i>
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </article>
                        )) : (
                            <div className="rounded-xl border border-slate-200 bg-white px-4 py-12 text-center text-sm font-semibold text-slate-500">No loan records yet. Record a loan to start the ledger.</div>
                        )}
                    </div>

                    <div className="hidden overflow-x-auto 2xl:block">
                        <table className="w-full min-w-[1050px] text-left">
                            <thead className="bg-slate-100 text-[10px] font-black uppercase tracking-wider text-slate-500">
                                <tr>
                                    <th className="px-5 py-4">Person</th>
                                    <th className="px-5 py-4 text-center">Entries</th>
                                    <th className="px-5 py-4 text-right">Total Principal</th>
                                    <th className="px-5 py-4 text-right">Principal Settled</th>
                                    <th className="px-5 py-4 text-right">Interest</th>
                                    <th className="px-5 py-4 text-right">Outstanding</th>
                                    <th className="px-5 py-4 text-center">Status</th>
                                    <th className="px-5 py-4 text-center">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 text-sm">
                                {rows.length ? rows.map(lender => (
                                    <React.Fragment key={lender.id}>
                                        <tr className="hover:bg-slate-50/80">
                                            <td className="px-5 py-4">
                                                <button
                                                    type="button"
                                                    onClick={() => setExpandedLenderId(expandedLenderId === lender.id ? null : lender.id)}
                                                    className="flex items-center gap-3 text-left"
                                                >
                                                    <i className={`fa-solid fa-chevron-${expandedLenderId === lender.id ? 'down' : 'right'} text-xs text-slate-400`}></i>
                                                    <span>
                                                        <span className="block font-extrabold text-slate-900">{lender.name}</span>
                                                        <span className={`mt-1 inline-flex rounded-full px-2 py-0.5 text-[10px] font-black uppercase ${lender.source === 'staff' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                                                            {lender.source === 'staff' ? 'Staff' : 'Other person'}
                                                        </span>
                                                        <span className={`ml-1 mt-1 inline-flex rounded-full px-2 py-0.5 text-[10px] font-black uppercase ${lender.direction === 'lent' ? 'bg-indigo-50 text-indigo-700' : 'bg-amber-50 text-amber-700'}`}>
                                                            {lender.direction === 'lent' ? 'Lent to' : 'Borrowed from'}
                                                        </span>
                                                    </span>
                                                </button>
                                            </td>
                                            <td className="px-5 py-4 text-center font-bold">{lender.loans.length}</td>
                                            <td className="px-5 py-4 text-right font-black tabular-nums text-emerald-700">{money(lender.total_borrowed)}</td>
                                            <td className="px-5 py-4 text-right font-bold tabular-nums text-indigo-700">{money(lender.principal_returned)}</td>
                                            <td className="px-5 py-4 text-right font-bold tabular-nums text-violet-700">{money(lender.interest_paid)}</td>
                                            <td className="px-5 py-4 text-right font-black tabular-nums text-rose-700">{money(lender.due_amount)}</td>
                                            <td className="px-5 py-4 text-center">
                                                <span className={`rounded-full px-2.5 py-1 text-[10px] font-black uppercase ${lender.status === 'fully_paid' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
                                                    {lender.status === 'fully_paid' ? 'Paid' : 'Active'}
                                                </span>
                                            </td>
                                            <td className="px-5 py-4 text-center">
                                                {can('create_loan') && lender.due_amount > 0 && (
                                                    <button onClick={() => openBulkRepayment(lender)} className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-extrabold text-white hover:bg-emerald-700" title={lender.direction === 'lent' ? 'Collect all outstanding loans' : 'Repay all outstanding loans'}>
                                                        <i className="fa-solid fa-money-bill-transfer"></i> {lender.direction === 'lent' ? 'Collect All' : 'Repay All'}
                                                    </button>
                                                )}
                                            </td>
                                        </tr>
                                        {expandedLenderId === lender.id && (
                                            <tr className="bg-slate-50/70">
                                                <td colSpan="8" className="px-5 py-4">
                                                    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                                                        <table className="w-full min-w-[900px] text-left text-xs">
                                                            <thead className="bg-slate-100 font-black uppercase tracking-wide text-slate-500">
                                                                <tr>
                                                                    <th className="px-4 py-3">Loan Date / Purpose</th>
                                                                    <th className="px-4 py-3 text-right">Amount</th>
                                                                    <th className="px-4 py-3 text-right">{lender.direction === 'lent' ? 'Received' : 'Returned'}</th>
                                                                    <th className="px-4 py-3 text-right">{lender.direction === 'lent' ? 'Interest Received' : 'Interest Paid'}</th>
                                                                    <th className="px-4 py-3 text-right">{lender.direction === 'lent' ? 'Receivable' : 'Payable'}</th>
                                                                    <th className="px-4 py-3 text-center">Status</th>
                                                                    <th className="px-4 py-3 text-center">Actions</th>
                                                                </tr>
                                                            </thead>
                                                            <tbody className="divide-y divide-slate-100">
                                                                {lender.loans.map(loan => (
                                                                    <tr key={loan.id}>
                                                                        <td className="px-4 py-3">
                                                                            <span className="block font-bold text-slate-800">{loan.date}</span>
                                                                            <span className="mt-1 block text-slate-500">{loan.purpose || '—'}</span>
                                                                        </td>
                                                                        <td className="px-4 py-3 text-right font-bold text-emerald-700">{money(loan.amount)}</td>
                                                                        <td className="px-4 py-3 text-right font-semibold text-indigo-700">{money(loan.principal_returned)}</td>
                                                                        <td className="px-4 py-3 text-right font-semibold text-violet-700">{money(loan.interest_paid)}</td>
                                                                        <td className="px-4 py-3 text-right font-black text-rose-700">{money(loan.due_amount)}</td>
                                                                        <td className="px-4 py-3 text-center">
                                                                            <span className={`rounded-full px-2 py-1 font-black uppercase ${loan.status === 'fully_paid' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
                                                                                {loan.status === 'fully_paid' ? 'Paid' : 'Active'}
                                                                            </span>
                                                                        </td>
                                                                        <td className="px-4 py-3">
                                                                            <div className="flex items-center justify-center gap-1.5">
                                                                                <button onClick={() => setHistoryLoan(loan)} className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100" title="Repayment history">
                                                                                    <i className="fa-solid fa-clock-rotate-left"></i>
                                                                                </button>
                                                                                {loan.status !== 'fully_paid' && can('create_loan') && (
                                                                                    <button onClick={() => openRepayment(loan)} className="rounded-lg border border-emerald-200 bg-emerald-50 p-2 text-emerald-700 hover:bg-emerald-100" title={lender.direction === 'lent' ? 'Record received payment' : 'Record repayment'}>
                                                                                        <i className="fa-solid fa-money-bill-transfer"></i>
                                                                                    </button>
                                                                                )}
                                                                                {can('edit_loan') && (
                                                                                    <button onClick={() => openEditLoan(loan)} className="rounded-lg border border-amber-200 bg-amber-50 p-2 text-amber-700 hover:bg-amber-100" title="Edit loan">
                                                                                        <i className="fa-solid fa-pen"></i>
                                                                                    </button>
                                                                                )}
                                                                                {lender.direction === 'borrowed' && loan.payment_history?.length === 0 && can('edit_loan') && (
                                                                                    <button onClick={() => openConversion(loan)} className="rounded-lg border border-cyan-200 bg-cyan-50 p-2 text-cyan-700 hover:bg-cyan-100" title="Convert to client advance">
                                                                                        <i className="fa-solid fa-arrow-right-arrow-left"></i>
                                                                                    </button>
                                                                                )}
                                                                                {can('delete_loan') && loan.payment_history?.length === 0 && (
                                                                                    <button onClick={() => deleteLoan(loan)} className="rounded-lg border border-rose-200 bg-rose-50 p-2 text-rose-700 hover:bg-rose-100" title="Delete loan">
                                                                                        <i className="fa-solid fa-trash"></i>
                                                                                    </button>
                                                                                )}
                                                                            </div>
                                                                        </td>
                                                                    </tr>
                                                                ))}
                                                            </tbody>
                                                        </table>
                                                    </div>
                                                </td>
                                            </tr>
                                        )}
                                    </React.Fragment>
                                )) : (
                                    <tr><td colSpan="8" className="px-5 py-16 text-center text-sm font-semibold text-slate-500">No loan records yet. Record a loan to start the ledger.</td></tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                    {loans.links?.length > 3 && (
                        <div className="flex flex-col gap-3 border-t border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                            <p className="text-xs font-semibold text-slate-500">Showing {loans.from || 0}–{loans.to || 0} of {loans.total || 0}</p>
                            <div className="flex flex-wrap gap-1">
                                {loans.links.map((link, index) => (
                                    <Link key={index} href={link.url || '#'} preserveState className={`rounded-lg border px-3 py-1.5 text-xs font-bold ${link.active ? 'border-indigo-600 bg-indigo-600 text-white' : link.url ? 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50' : 'pointer-events-none border-slate-100 text-slate-300'}`} dangerouslySetInnerHTML={{ __html: link.label }} />
                                ))}
                            </div>
                        </div>
                    )}
                </section>
            </div>

            {showLoanForm && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-slate-950/75 p-2 backdrop-blur-md sm:p-4">
                    <form onSubmit={submitLoan} className="flex max-h-[calc(100dvh-1rem)] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-white/60 bg-white shadow-[0_24px_80px_-20px_rgba(15,23,42,0.65)] sm:max-h-[calc(100dvh-2rem)] sm:rounded-3xl">
                        <div className="relative flex shrink-0 items-center justify-between overflow-hidden bg-gradient-to-r from-slate-950 via-indigo-950 to-indigo-800 px-4 py-4 text-white sm:px-7 sm:py-5">
                            <div className="pointer-events-none absolute -right-10 -top-20 h-52 w-52 rounded-full bg-indigo-400/20 blur-3xl"></div>
                            <div className="relative flex min-w-0 items-center gap-3 sm:gap-4">
                                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-white/15 bg-white/10 text-lg shadow-inner sm:h-14 sm:w-14 sm:text-xl">
                                    <i className={`fa-solid ${loanForm.data.direction === 'lent' ? 'fa-hand-holding-dollar' : 'fa-building-columns'}`}></i>
                                </span>
                                <div className="min-w-0">
                                    <p className="text-[9px] font-black uppercase tracking-[0.2em] text-indigo-200 sm:text-[10px]">{editingLoan ? 'Update entry' : 'Loan ledger'}</p>
                                    <h2 className="mt-1 text-lg font-black leading-tight sm:text-2xl">{editingLoan ? 'Edit Loan Record' : loanForm.data.direction === 'lent' ? 'Record Money Lent' : 'Record Money Borrowed'}</h2>
                                    <p className="mt-1 hidden text-xs font-medium text-indigo-100/80 sm:block">
                                        {loanForm.data.direction === 'lent' ? 'Track money you lend and collect later.' : 'Keep borrowing, repayments and balances in one place.'}
                                    </p>
                                </div>
                            </div>
                            <button type="button" onClick={() => setShowLoanForm(false)} aria-label="Close loan form" className="relative ml-2 shrink-0 rounded-xl border border-white/10 p-2.5 text-white/75 transition hover:border-white/20 hover:bg-white/10 hover:text-white">
                                <i className="fa-solid fa-xmark text-lg"></i>
                            </button>
                        </div>
                        <div className="min-h-0 flex-1 overflow-y-auto bg-slate-50 p-3 sm:p-6">
                            <div className="grid gap-4 lg:grid-cols-2">
                                <section className="rounded-2xl border border-indigo-100 bg-white p-4 shadow-sm sm:p-5 lg:col-span-2">
                                    <div className="mb-4 flex items-start gap-3">
                                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-sm font-black text-indigo-700">01</span>
                                        <div>
                                            <h3 className="text-sm font-black text-slate-900">Choose loan direction</h3>
                                            <p className="mt-0.5 text-xs text-slate-500">Is the money coming in or going out?</p>
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                        {[
                                            ['borrowed', 'I borrowed money', 'Money received and owed back', 'fa-arrow-down-to-bracket'],
                                            ['lent', 'I lent money', 'Money paid out and due back', 'fa-hand-holding-dollar'],
                                        ].map(([value, label, description, icon]) => {
                                            const selected = loanForm.data.direction === value;
                                            return (
                                                <button key={value} type="button" onClick={() => loanForm.setData(data => ({
                                                    ...data,
                                                    direction: value,
                                                    lender_source: value === 'lent' ? 'other' : 'staff',
                                                    employee_profile_id: '',
                                                    lender_name: '',
                                                    lender_phone: '',
                                                }))} className={`flex items-center gap-3 rounded-xl border p-3 text-left transition sm:p-4 ${selected ? 'border-indigo-500 bg-indigo-50/80 ring-2 ring-indigo-500/10' : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'}`}>
                                                    <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${selected ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-500'}`}>
                                                        <i className={`fa-solid ${icon}`}></i>
                                                    </span>
                                                    <span className="min-w-0 flex-1">
                                                        <span className={`block text-sm font-extrabold ${selected ? 'text-indigo-900' : 'text-slate-800'}`}>{label}</span>
                                                        <span className="mt-0.5 block text-xs text-slate-500">{description}</span>
                                                    </span>
                                                    <i className={`fa-solid ${selected ? 'fa-circle-check text-indigo-600' : 'fa-circle text-slate-200'} text-lg`}></i>
                                                </button>
                                            );
                                        })}
                                    </div>
                                </section>

                                <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 lg:col-span-2">
                                    <div className="mb-4 flex items-start gap-3">
                                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-cyan-50 text-sm font-black text-cyan-700">02</span>
                                        <div>
                                            <h3 className="text-sm font-black text-slate-900">{loanForm.data.direction === 'lent' ? 'Borrower details' : 'Lender details'}</h3>
                                            <p className="mt-0.5 text-xs text-slate-500">Add the person connected to this loan.</p>
                                        </div>
                                    </div>
                                    {loanForm.data.direction === 'borrowed' && (
                                        <div className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
                                            {[
                                                ['staff', 'Staff member', 'fa-user-tie'],
                                                ['other', 'Another person', 'fa-user'],
                                            ].map(([value, label, icon]) => {
                                                const selected = loanForm.data.lender_source === value;
                                                return (
                                                    <button key={value} type="button" onClick={() => loanForm.setData(data => ({
                                                        ...data,
                                                        lender_source: value,
                                                        employee_profile_id: '',
                                                        lender_name: '',
                                                        lender_phone: '',
                                                    }))} className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left text-sm font-extrabold transition ${selected ? 'border-cyan-400 bg-cyan-50 text-cyan-800' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}>
                                                        <i className={`fa-solid ${icon} ${selected ? 'text-cyan-700' : 'text-slate-400'}`}></i>
                                                        {label}
                                                        {selected && <i className="fa-solid fa-check ml-auto text-xs text-cyan-700"></i>}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    )}
                                    {loanForm.data.direction === 'borrowed' && loanForm.data.lender_source === 'staff' ? (
                                        <div>
                                            <label className={labelClass}>Staff lender</label>
                                            <select value={loanForm.data.employee_profile_id} onChange={event => loanForm.setData('employee_profile_id', event.target.value)} className={inputClass} required>
                                                <option value="">Select staff member</option>
                                                {employees.map(employee => <option key={employee.id} value={employee.id}>{employee.name}{employee.employee_id_code ? ` (${employee.employee_id_code})` : ''}</option>)}
                                            </select>
                                            {loanForm.errors.employee_profile_id && <p className="mt-1 text-xs font-bold text-rose-600">{loanForm.errors.employee_profile_id}</p>}
                                        </div>
                                    ) : (
                                        <div className={`grid gap-4 ${loanForm.data.direction === 'lent' || loanForm.data.lender_source === 'other' ? 'sm:grid-cols-2' : ''}`}>
                                            <div>
                                                <label className={labelClass}>{loanForm.data.direction === 'lent' ? 'Borrower name' : 'Lender name'}</label>
                                                <input list={loanForm.data.direction === 'lent' ? 'other-loan-borrowers' : 'other-loan-lenders'} value={loanForm.data.lender_name} onChange={event => loanForm.setData('lender_name', event.target.value)} className={inputClass} required placeholder="Enter person's name" />
                                                <datalist id="other-loan-lenders">{otherLenders.map((lender, index) => <option key={`${lender.name}-${index}`} value={lender.name} />)}</datalist>
                                                <datalist id="other-loan-borrowers">{otherBorrowers.map((borrower, index) => <option key={`${borrower.name}-${index}`} value={borrower.name} />)}</datalist>
                                                {loanForm.errors.lender_name && <p className="mt-1 text-xs font-bold text-rose-600">{loanForm.errors.lender_name}</p>}
                                            </div>
                                            {(loanForm.data.direction === 'lent' || loanForm.data.lender_source === 'other') && (
                                                <div>
                                                    <label className={labelClass}>Phone (optional)</label>
                                                    <input value={loanForm.data.lender_phone} onChange={event => loanForm.setData('lender_phone', event.target.value)} className={inputClass} placeholder="Phone number" />
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </section>

                                <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
                                    <div className="mb-4 flex items-start gap-3">
                                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-sm font-black text-emerald-700">03</span>
                                        <div>
                                            <h3 className="text-sm font-black text-slate-900">Loan details</h3>
                                            <p className="mt-0.5 text-xs text-slate-500">Enter the principal and date.</p>
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                        <div>
                                            <label className={labelClass}>{loanForm.data.direction === 'lent' ? 'Amount lent' : 'Amount borrowed'}</label>
                                            <input type="number" min="0.01" step="0.01" value={loanForm.data.amount} onChange={event => loanForm.setData(data => ({
                                                ...data,
                                                amount: event.target.value,
                                                account_payments: data.account_payments?.length === 1 ? [{ ...data.account_payments[0], amount: event.target.value }] : data.account_payments,
                                            }))} className={`${inputClass} border-emerald-200 bg-emerald-50/40 text-base font-black focus:border-emerald-500 focus:ring-emerald-500/20`} required />
                                            {loanForm.errors.amount && <p className="mt-1 text-xs font-bold text-rose-600">{loanForm.errors.amount}</p>}
                                        </div>
                                        <div>
                                            <label className={labelClass}>{loanForm.data.direction === 'lent' ? 'Lending date' : 'Borrowing date'}</label>
                                            <DateField value={loanForm.data.date} onChange={event => loanForm.setData('date', event.target.value)} className={inputClass} required />
                                        </div>
                                    </div>
                                </section>

                                <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 lg:col-span-2">
                                    <div className="mb-4 flex items-start gap-3">
                                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-sm font-black text-amber-700">04</span>
                                        <div>
                                            <h3 className="text-sm font-black text-slate-900">{loanForm.data.direction === 'lent' ? 'Payment account' : 'Receiving account'}</h3>
                                            <p className="mt-0.5 text-xs text-slate-500">{loanForm.data.direction === 'lent' ? 'Choose where the lent amount will be paid from.' : 'Choose where the borrowed amount will be received.'}</p>
                                        </div>
                                    </div>
                                    <AccountAllocationFields accounts={accounts} rows={loanForm.data.account_payments} total={loanForm.data.amount} alwaysShowAccountSelect onChange={rows => loanForm.setData(data => ({ ...data, account_payments: rows, account_id: rows[0]?.account_id || '' }))} />
                                    {loanForm.errors.account_payments && <p className="mt-2 text-xs font-bold text-rose-600">{loanForm.errors.account_payments}</p>}
                                </section>

                                <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
                                    <div className="mb-4 flex items-start gap-3">
                                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-sm font-black text-violet-700">05</span>
                                        <div>
                                            <h3 className="text-sm font-black text-slate-900">Extra details <span className="font-semibold text-slate-400">(optional)</span></h3>
                                            <p className="mt-0.5 text-xs text-slate-500">Add a purpose or reference note.</p>
                                        </div>
                                    </div>
                                    <div className="space-y-3">
                                        <div>
                                            <label className={labelClass}>Purpose</label>
                                            <input value={loanForm.data.purpose} onChange={event => loanForm.setData('purpose', event.target.value)} className={inputClass} placeholder={loanForm.data.direction === 'lent' ? 'Reason for lending' : 'Reason for borrowing'} />
                                        </div>
                                        <div>
                                            <label className={labelClass}>Note</label>
                                            <input value={loanForm.data.note} onChange={event => loanForm.setData('note', event.target.value)} className={inputClass} placeholder="Agreement or reference" />
                                        </div>
                                    </div>
                                </section>
                            </div>
                        </div>
                        <div className="flex shrink-0 flex-col-reverse gap-2 border-t border-slate-200 bg-white px-3 py-3 sm:flex-row sm:justify-end sm:gap-3 sm:px-7 sm:py-4">
                            <button type="button" onClick={() => setShowLoanForm(false)} className="rounded-xl border border-slate-300 px-5 py-2.5 text-sm font-bold text-slate-600 transition hover:bg-slate-50">Cancel</button>
                            <button disabled={loanForm.processing} className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-extrabold text-white shadow-lg shadow-indigo-600/20 transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60">
                                <i className={`fa-solid ${loanForm.processing ? 'fa-spinner fa-spin' : loanForm.data.direction === 'lent' ? 'fa-hand-holding-dollar' : 'fa-floppy-disk'}`}></i>
                                {loanForm.processing ? 'Saving…' : loanForm.data.direction === 'lent' ? 'Save Money Lent' : 'Save Loan'}
                            </button>
                        </div>
                    </form>
                </div>
            )}

            {convertingLoan && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm">
                    <form onSubmit={submitConversion} className="w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl">
                        <div className="flex items-center justify-between bg-cyan-700 px-6 py-5 text-white">
                            <div>
                                <p className="text-[10px] font-black uppercase tracking-widest text-cyan-100">Reclassify loan receipt</p>
                                <h2 className="mt-1 text-xl font-black">Convert to Client Advance</h2>
                            </div>
                            <button type="button" onClick={() => setConvertingLoan(null)} className="rounded-full p-2 text-cyan-100 hover:bg-white/10"><i className="fa-solid fa-xmark"></i></button>
                        </div>
                        <div className="space-y-4 p-6">
                            <div className="rounded-xl border border-cyan-200 bg-cyan-50 p-4">
                                <p className="text-xs font-bold text-cyan-800">This will remove the loan entry and create a client advance without changing the account balance.</p>
                                <p className="mt-2 text-lg font-black text-cyan-950">{money(convertingLoan.amount)}</p>
                            </div>
                            <div>
                                <label className={labelClass}>Client <span className="text-rose-600">*</span></label>
                                <SearchableSelect
                                    options={clients}
                                    value={conversionForm.data.client_id}
                                    onChange={value => conversionForm.setData('client_id', value)}
                                    getValue={client => client.id}
                                    getLabel={client => `${client.name}${client.company_name ? ` (${client.company_name})` : ''}`}
                                    placeholder="Search and select a client"
                                    isClearable={false}
                                />
                                {conversionForm.errors.client_id && <p className="mt-1 text-xs font-bold text-rose-600">{conversionForm.errors.client_id}</p>}
                            </div>
                            <div>
                                <label className={labelClass}>Note</label>
                                <textarea value={conversionForm.data.note} onChange={event => conversionForm.setData('note', event.target.value)} className={`${inputClass} min-h-24 resize-none`} />
                            </div>
                            {conversionForm.errors.error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">{conversionForm.errors.error}</p>}
                        </div>
                        <div className="flex justify-end gap-3 border-t border-slate-100 px-6 py-4">
                            <button type="button" onClick={() => setConvertingLoan(null)} className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-bold text-slate-600">Cancel</button>
                            <button disabled={conversionForm.processing} className="rounded-xl bg-cyan-700 px-5 py-2.5 text-sm font-extrabold text-white hover:bg-cyan-800 disabled:opacity-60">
                                {conversionForm.processing ? 'Converting…' : 'Convert to Advance'}
                            </button>
                        </div>
                    </form>
                </div>
            )}

            {repayingLoan && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-slate-950/70 p-4 backdrop-blur-sm">
                    <form onSubmit={submitRepayment} className="my-auto w-full max-w-xl overflow-hidden rounded-2xl bg-white shadow-2xl">
                        <div className="flex items-center justify-between bg-slate-900 px-6 py-5 text-white">
                            <div>
                                <p className="text-[10px] font-black uppercase tracking-widest text-emerald-300">{repayingLoan.direction === 'lent' ? 'Incoming payment' : 'Repayment entry'}</p>
                                <h2 className="mt-1 text-xl font-black">{repayingLoan.direction === 'lent' ? `Receive from ${repayingLoan.lender?.name}` : `Pay back ${repayingLoan.lender?.name}`}</h2>
                            </div>
                            <button type="button" onClick={() => setRepayingLoan(null)} className="rounded-full p-2 text-slate-300 hover:bg-white/10 hover:text-white"><i className="fa-solid fa-xmark"></i></button>
                        </div>
                        <div className="space-y-5 p-6">
                            <div className="flex items-center justify-between rounded-xl bg-rose-50 p-4">
                                <span className="text-xs font-black uppercase tracking-wider text-rose-700">{repayingLoan.direction === 'lent' ? 'Principal receivable' : 'Principal remaining'}</span>
                                <strong className="text-xl font-black text-rose-800">{money(repayingLoan.due_amount)}</strong>
                            </div>
                            <div>
                                <label className={labelClass}>{repayingLoan.direction === 'lent' ? 'Receive into account' : 'Pay from account'}</label>
                                <AccountAllocationFields
                                    accounts={accounts}
                                    rows={repaymentForm.data.account_payments}
                                    total={Number(repaymentForm.data.principal_amount || 0) + Number(repaymentForm.data.interest_amount || 0)}
                                    alwaysShowAccountSelect
                                    onChange={rows => repaymentForm.setData(data => ({ ...data, account_payments: rows, account_id: rows[0]?.account_id || '' }))}
                                />
                                {repaymentForm.errors.account_payments && <p className="mt-1 text-xs font-bold text-rose-600">{repaymentForm.errors.account_payments}</p>}
                            </div>
                            <div className="grid gap-4 sm:grid-cols-2">
                                <div>
                                    <label className={labelClass}>{repayingLoan.direction === 'lent' ? 'Principal received' : 'Principal repayment'}</label>
                                    <input type="number" min="0" max={repayingLoan.due_amount} step="0.01" value={repaymentForm.data.principal_amount} onChange={event => repaymentForm.setData(data => ({
                                        ...data,
                                        principal_amount: event.target.value,
                                        account_payments: data.account_payments?.length === 1 ? [{ ...data.account_payments[0], amount: Number(event.target.value || 0) + Number(data.interest_amount || 0) }] : data.account_payments,
                                    }))} className={inputClass} required />
                                    {repaymentForm.errors.principal_amount && <p className="mt-1 text-xs font-bold text-rose-600">{repaymentForm.errors.principal_amount}</p>}
                                </div>
                                <div>
                                    <label className={labelClass}>{repayingLoan.direction === 'lent' ? 'Interest received (optional)' : 'Interest paid (optional)'}</label>
                                    <input type="number" min="0" step="0.01" value={repaymentForm.data.interest_amount} onChange={event => repaymentForm.setData(data => ({
                                        ...data,
                                        interest_amount: event.target.value,
                                        account_payments: data.account_payments?.length === 1 ? [{ ...data.account_payments[0], amount: Number(data.principal_amount || 0) + Number(event.target.value || 0) }] : data.account_payments,
                                    }))} className={inputClass} />
                                </div>
                                <div>
                                    <label className={labelClass}>Payment date</label>
                                    <DateField value={repaymentForm.data.payment_date} onChange={event => repaymentForm.setData('payment_date', event.target.value)} className={inputClass} required />
                                </div>
                                <div>
                                    <label className={labelClass}>Note (optional)</label>
                                    <input value={repaymentForm.data.note} onChange={event => repaymentForm.setData('note', event.target.value)} className={inputClass} />
                                </div>
                            </div>
                            <p className="rounded-lg bg-indigo-50 px-4 py-3 text-sm font-black text-indigo-800">
                                {repayingLoan.direction === 'lent' ? 'Total received' : 'Total payment'}: {money(Number(repaymentForm.data.principal_amount || 0) + Number(repaymentForm.data.interest_amount || 0))}
                            </p>
                        </div>
                        <div className="flex justify-end gap-3 border-t border-slate-100 px-6 py-4">
                            <button type="button" onClick={() => setRepayingLoan(null)} className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-bold text-slate-600">Cancel</button>
                            <button disabled={repaymentForm.processing} className="rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-extrabold text-white hover:bg-emerald-700 disabled:opacity-60">{repaymentForm.processing ? 'Saving…' : repayingLoan.direction === 'lent' ? 'Record Payment Received' : 'Record Repayment'}</button>
                        </div>
                    </form>
                </div>
            )}

            {showBulkRepayment && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-slate-950/70 p-4 backdrop-blur-sm">
                    <form onSubmit={submitBulkRepayment} className="my-auto w-full max-w-5xl overflow-hidden rounded-2xl bg-white shadow-2xl">
                        <div className="flex items-center justify-between bg-slate-900 px-6 py-5 text-white">
                            <div>
                                <p className="text-[10px] font-black uppercase tracking-widest text-emerald-300">{bulkDirection === 'lent' ? 'Collect multiple loans' : 'Multiple loan settlement'}</p>
                                <h2 className="mt-1 text-xl font-black">{bulkDirection === 'lent' ? 'Combined receipt' : 'Combined repayment'} · {bulkLenderName}</h2>
                            </div>
                            <button type="button" onClick={() => setShowBulkRepayment(false)} className="rounded-full p-2 text-slate-300 hover:bg-white/10 hover:text-white"><i className="fa-solid fa-xmark"></i></button>
                        </div>
                        <div className="max-h-[72vh] space-y-5 overflow-y-auto p-6">
                            <p className="rounded-xl bg-indigo-50 px-4 py-3 text-xs font-semibold text-indigo-800">
                                {bulkDirection === 'lent'
                                    ? 'Each loan gets its own receipt entry. Enter principal and interest received, then allocate the combined receipt across one or more accounts.'
                                    : 'Each borrowing gets its own repayment entry. Set the principal and interest for each one, then allocate the combined payment across one or more accounts.'}
                            </p>
                            <div className="grid gap-4 sm:grid-cols-2">
                                <div>
                                    <label className={labelClass}>Payment date</label>
                                    <DateField value={bulkRepaymentForm.data.payment_date} onChange={event => bulkRepaymentForm.setData('payment_date', event.target.value)} className={inputClass} required />
                                </div>
                                <div>
                                    <label className={labelClass}>Shared note (optional)</label>
                                    <input value={bulkRepaymentForm.data.note} onChange={event => bulkRepaymentForm.setData('note', event.target.value)} className={inputClass} placeholder="Combined payment reference" />
                                </div>
                            </div>
                            {bulkRepaymentForm.data.payments.map((payment, index) => {
                                const loan = bulkLoans.find(item => Number(item.id) === Number(payment.loan_id));
                                if (!loan) return null;
                                return (
                                    <section key={payment.loan_id} className="space-y-4 rounded-2xl border border-slate-200 p-4">
                                        <div className="flex flex-wrap items-start justify-between gap-2">
                                            <div>
                                                <h3 className="font-black text-slate-900">{loan.date} · {loan.purpose || 'Loan'}</h3>
                                                <p className="mt-1 text-xs font-semibold text-slate-500">{bulkDirection === 'lent' ? 'Principal receivable' : 'Principal remaining'}: {money(loan.due_amount)}</p>
                                            </div>
                                            <strong className="text-xs font-black text-rose-700">{bulkDirection === 'lent' ? 'Amount lent' : 'Amount borrowed'}: {money(loan.amount)}</strong>
                                        </div>
                                        <div className="grid gap-4 sm:grid-cols-2">
                                            <div>
                                                <label className={labelClass}>{bulkDirection === 'lent' ? 'Principal received' : 'Principal repayment'}</label>
                                                <input
                                                    type="number"
                                                    min="0"
                                                    max={loan.due_amount}
                                                    step="0.01"
                                                    value={payment.principal_amount}
                                                    onChange={event => updateBulkPayment(index, 'principal_amount', event.target.value)}
                                                    className={inputClass}
                                                    required
                                                />
                                                {bulkRepaymentForm.errors[`payments.${index}.principal_amount`] && <p className="mt-1 text-xs font-bold text-rose-600">{bulkRepaymentForm.errors[`payments.${index}.principal_amount`]}</p>}
                                            </div>
                                            <div>
                                                <label className={labelClass}>{bulkDirection === 'lent' ? 'Interest received (optional)' : 'Interest paid (optional)'}</label>
                                                <input
                                                    type="number"
                                                    min="0"
                                                    step="0.01"
                                                    value={payment.interest_amount}
                                                    onChange={event => updateBulkPayment(index, 'interest_amount', event.target.value)}
                                                    className={inputClass}
                                                />
                                            </div>
                                        </div>
                                    </section>
                                );
                            })}
                            <section>
                                <label className={labelClass}>{bulkDirection === 'lent' ? 'Receive combined amount into account(s)' : 'Pay combined amount from account(s)'}</label>
                                <AccountAllocationFields
                                    accounts={accounts}
                                    rows={bulkRepaymentForm.data.account_payments}
                                    total={bulkPaymentTotal}
                                    alwaysShowAccountSelect
                                    onChange={updateBulkAccountPayments}
                                />
                                {bulkRepaymentForm.errors.account_payments && <p className="mt-1 text-xs font-bold text-rose-600">{bulkRepaymentForm.errors.account_payments}</p>}
                            </section>
                            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-emerald-50 px-4 py-3">
                                <span className="text-xs font-black uppercase tracking-wider text-emerald-800">{bulkDirection === 'lent' ? 'Combined cash received' : 'Combined cash payment'}</span>
                                <strong className="text-lg font-black text-emerald-900">{money(bulkPaymentTotal)}</strong>
                            </div>
                            {bulkRepaymentForm.errors.payments && <p className="text-xs font-bold text-rose-600">{bulkRepaymentForm.errors.payments}</p>}
                        </div>
                        <div className="flex justify-end gap-3 border-t border-slate-100 px-6 py-4">
                            <button type="button" onClick={() => setShowBulkRepayment(false)} className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-bold text-slate-600">Cancel</button>
                            <button disabled={bulkRepaymentForm.processing || bulkPaymentTotal <= 0} className="rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-extrabold text-white hover:bg-emerald-700 disabled:opacity-60">{bulkRepaymentForm.processing ? 'Saving…' : bulkDirection === 'lent' ? 'Record Combined Receipt' : 'Record Combined Repayment'}</button>
                        </div>
                    </form>
                </div>
            )}

            {historyLoan && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-slate-950/70 p-4 backdrop-blur-sm">
                    <div className="my-auto w-full max-w-2xl overflow-hidden rounded-2xl bg-white shadow-2xl">
                        <div className="flex items-center justify-between bg-slate-900 px-6 py-5 text-white">
                            <div>
                                <p className="text-[10px] font-black uppercase tracking-widest text-indigo-300">Transaction history</p>
                                <h2 className="mt-1 text-xl font-black">{historyLoan.lender?.name}</h2>
                            </div>
                            <button onClick={() => setHistoryLoan(null)} className="rounded-full p-2 text-slate-300 hover:bg-white/10 hover:text-white"><i className="fa-solid fa-xmark"></i></button>
                        </div>
                        <div className="max-h-[65vh] overflow-y-auto p-6">
                            {historyLoan.payment_history?.length ? (
                                <div className="space-y-3">
                                    {historyLoan.payment_history.map(payment => (
                                        <div key={payment.id} className="rounded-xl border border-slate-200 p-4">
                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                <strong className="text-sm font-black text-slate-900">{payment.payment_date}</strong>
                                                <strong className="text-sm font-black text-emerald-700">{money(payment.total_amount)}</strong>
                                            </div>
                                            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold text-slate-600">
                                                <span>Principal {historyLoan.direction === 'lent' ? 'received' : 'paid'}: {money(payment.principal_amount)}</span>
                                                <span>Interest {historyLoan.direction === 'lent' ? 'received' : 'paid'}: {money(payment.interest_amount)}</span>
                                                {payment.account_payments?.length ? (
                                                    <span className="basis-full">
                                                        Accounts: {payment.account_payments.map(allocation => `${allocation.account?.name || 'Account'} ${money(allocation.amount)}`).join(' · ')}
                                                    </span>
                                                ) : <span>Account: {payment.account?.name || '—'}</span>}
                                            </div>
                                            {payment.note && <p className="mt-2 text-xs text-slate-500">{payment.note}</p>}
                                        </div>
                                    ))}
                                </div>
                            ) : <p className="py-12 text-center text-sm font-semibold text-slate-500">No repayments have been recorded for this loan.</p>}
                        </div>
                    </div>
                </div>
            )}
        </AdminLayout>
    );
}
