import DateField from '@/Components/DateField';
import React, { useState, useEffect, useRef, useMemo } from 'react';
import AdminLayout from '@/Layouts/AdminLayout';
import { Head, router } from '@inertiajs/react';
import Swal from 'sweetalert2';
import CustomSelect from '@/Components/CustomSelect';
import TableExportButtons from '@/Components/TableExportButtons';
import * as XLSX from 'xlsx';

/* ---------- Design tokens ---------- */
const fmt = (num) => Number(num || 0).toLocaleString('en-IN');
const darkInput = "rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-[13px] font-medium text-white outline-none transition [color-scheme:dark] hover:bg-white/10 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-400/30 cursor-pointer";
const th = "px-5 py-3.5 text-[12.5px] font-semibold text-slate-500";

// 🟢 Custom Taka Component
const Taka = ({ className = "text-[14px]" }) => (
    <span style={{ fontFamily: 'Arial, sans-serif', fontStyle: 'normal', fontWeight: 'bold' }} className={`mr-0.5 opacity-80 ${className}`}>৳</span>
);

/* ---------- Reusable Components ---------- */
const Toolbar = ({ placeholder, value, onChange, exportHeaders, exportRows, exportFilename, exportTitle }) => (
    <div className="flex flex-col gap-3 border-b border-slate-100 px-6 py-4 md:flex-row md:items-center md:justify-between no-print">
        <div className="relative w-full md:w-[320px]">
            <i className="fa-solid fa-magnifying-glass pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[13px] text-slate-400"></i>
            <input
                type="text" placeholder={placeholder} value={value} onChange={onChange}
                className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-[13.5px] font-medium text-slate-800 placeholder:text-slate-400 outline-none transition hover:border-slate-300 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 shadow-sm"
            />
        </div>
        <TableExportButtons
            headers={exportHeaders}
            rows={exportRows}
            filename={exportFilename}
            title={exportTitle}
        />
    </div>
);

const EmptyRow = ({ cols, icon, text }) => (
    <tr>
        <td colSpan={cols} className="px-6 py-16 text-center">
            <span className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-slate-100 text-xl text-slate-400"><i className={icon}></i></span>
            <p className="text-[14.5px] font-semibold text-slate-700">{text}</p>
        </td>
    </tr>
);

const Tile = ({ label, sub, value, tone, op }) => (
    <div className="relative flex flex-col justify-center rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <span className="text-[12.5px] font-semibold text-slate-600">{label}</span>
        {sub && <span className="text-[11.5px] text-slate-400">{sub}</span>}
        <span className={`mt-2 text-[20px] font-extrabold leading-none tabular-nums ${tone}`}><Taka className="text-[15px]" />{fmt(value)}</span>
        {op && <span className="absolute -right-3 top-1/2 z-10 hidden h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full border border-slate-200 bg-slate-100 text-[13px] font-bold text-slate-500 md:flex shadow-sm">{op}</span>}
    </div>
);

const MiniCard = ({ icon, label, sub, value, note, tone, className = "" }) => (
    <div className={`rounded-2xl border border-slate-200 bg-white p-6 shadow-sm ${className}`}>
        <div className="flex items-center gap-3">
            <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[15px] ${tone.icon}`}><i className={icon}></i></span>
            <div>
                <p className="text-[14px] font-semibold text-slate-800">{label}</p>
                {sub && <p className="text-[12px] text-slate-400">{sub}</p>}
            </div>
        </div>
        <p className={`mt-5 text-[30px] font-extrabold leading-none tracking-tight tabular-nums ${tone.value}`}>{value}</p>
        <p className="mt-2.5 text-[13px] leading-relaxed text-slate-500">{note}</p>
    </div>
);

/* ---------- Main Component ---------- */
export default function FinancialReports({ clientsReport = [], monthlyReport = [], summary = {}, filters = {}, invoicePaymentDetails = [], projectCostDetails = [], officeExpenseDetails = [], sampleExpenseDetails = [], payrollDetails = [], shopDocumentDetails = [], loanActivityDetails = [] }) {
    /* State management */
    const [activeTab, setActiveTab] = useState('profit_loss');
    const [searchClient, setSearchClient] = useState('');
    const [searchMonth, setSearchMonth] = useState('');

    // Date filters state
    const [startDate, setStartDate] = useState(filters.start_date || '');
    const [endDate, setEndDate] = useState(filters.end_date || '');
    const [filterYear, setFilterYear] = useState(filters.year || '');
    const [filterMonth, setFilterMonth] = useState(filters.month || '');

    const isFirstRender = useRef(true);

    const currentYear = new Date().getFullYear();
    const years = Array.from({ length: 10 }, (_, index) => currentYear - 5 + index).sort((a, b) => b - a);

    /* Automatic filtering */
    useEffect(() => {
        if (isFirstRender.current) {
            isFirstRender.current = false;
            return;
        }

        const delayDebounceFn = setTimeout(() => {
            const params = {};
            if (startDate) params.start_date = startDate;
            if (endDate) params.end_date = endDate;
            if (filterYear) params.year = filterYear;
            if (filterMonth) params.month = filterMonth;

            router.get(route('admin.reports.monthly-financial'), params, {
                preserveState: true,
                replace: true,
                preserveScroll: true
            });
        }, 500);

        return () => clearTimeout(delayDebounceFn);
    }, [startDate, endDate, filterYear, filterMonth]);

    const resetFilters = () => {
        setStartDate('');
        setEndDate('');
        setFilterYear('');
        setFilterMonth('');
    };

    const applyPreset = (preset) => {
        const today = new Date();
        const toDate = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
        if (preset === 'month') {
            setFilterMonth(`${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`);
            setFilterYear(''); setStartDate(''); setEndDate('');
            return;
        }
        if (preset === 'year') {
            setFilterYear(String(today.getFullYear()));
            setFilterMonth(''); setStartDate(''); setEndDate('');
            return;
        }
        setStartDate(toDate(new Date(today.getFullYear(), today.getMonth() - 5, 1)));
        setEndDate(toDate(today));
        setFilterYear(''); setFilterMonth('');
    };

    /* Export helpers */
    const handlePrint = (elementId, title) => {
        const tableContent = document.getElementById(elementId);
        if (!tableContent) return;

        const printWindow = window.open('', '_blank', `width=${window.screen.width},height=${window.screen.height}`);
        printWindow.document.write(`
            <!DOCTYPE html>
            <html>
                <head>
                    <title>${title}</title>
                    <style>
                        body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; padding: 30px; color: #334155; }
                        h2 { text-align: center; color: #0f172a; margin-bottom: 5px; text-transform: uppercase; letter-spacing: 1px; }
                        p { text-align: center; color: #64748b; font-size: 13px; margin-bottom: 25px; }
                        table { width: 100%; border-collapse: collapse; text-align: left; margin-top: 10px; }
                        th, td { padding: 10px 14px; border: 1px solid #cbd5e1; font-size: 12.5px; }
                        th { background-color: #f8fafc; font-weight: 700; color: #475569; text-transform: uppercase; }
                        .no-print { display: none !important; }
                        .month-header { background-color: #1e293b !important; color: #fff !important; }
                        .month-header th { color: #fff !important; background-color: #1e293b !important; }
                        .summary-row td { background-color: #f1f5f9 !important; font-weight: bold; }
                        .text-right { text-align: right; }
                        .text-center { text-align: center; }
                    </style>
                </head>
                <body>
                    <h2>${title}</h2>
                    <p>Generated Report Date: ${new Date().toLocaleDateString('en-GB')}</p>
                    ${tableContent.outerHTML}
                </body>
            </html>
        `);
        printWindow.document.close();
        printWindow.focus();
        setTimeout(() => { printWindow.print(); printWindow.close(); }, 250);
    };

    const downloadCSV = (csvContent, fileName) => {
        const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.setAttribute("download", fileName);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    const exportClientCSV = () => {
        if (!filteredClients.length) return Swal.fire("Empty!", "No data to export", "warning");

        let headers = "Client Name,Total Projects,Project Budget,Project Cost (Expenses),Invoices Generated,Total Billed,Received (Paid),Net Due\n";
        let rows = filteredClients.map(c => `"${c.client_name}","${c.total_projects}","${c.total_budget}","${c.total_expense}","${c.total_invoices}","${c.total_billed}","${c.total_paid}","${c.total_due}"`).join("\n");

        downloadCSV(headers + rows, `Client_Financial_Report_${new Date().toISOString().slice(0, 10)}.csv`);
    };

    const exportMonthlyCSV = () => {
        if (!filteredMonths.length) return Swal.fire("Empty!", "No data to export", "warning");

        let headers = "Month,Project Name,Client,Budget,Cost (Expenses),Est. Profit,Status\n";
        let rows = [];
        filteredMonths.forEach(m => {
            m.projects.forEach(p => {
                rows.push(`"${m.month}","${p.title}","${p.client}","${p.budget}","${p.expense}","${p.profit}","${p.status}"`);
            });
            rows.push(`"Summary for ${m.month}",,, "${m.month_budget}","${m.month_expense}","${m.month_profit}",""`);
        });

        downloadCSV(headers + rows.join("\n"), `Monthly_Projects_Report_${new Date().toISOString().slice(0, 10)}.csv`);
    };

    /* Computed data and totals */
    const filteredClients = clientsReport.filter(c => (c.client_name || '').toLowerCase().includes(searchClient.toLowerCase()));
    const filteredMonths = monthlyReport.filter(m => (m.month || '').toLowerCase().includes(searchMonth.toLowerCase()));

    const clientTotals = filteredClients.reduce((totals, row) => {
        ['total_projects', 'total_budget', 'total_expense', 'total_invoices', 'total_billed', 'total_discount', 'total_paid', 'total_due'].forEach(key => { totals[key] += Number(row[key] || 0); });
        return totals;
    }, { total_projects: 0, total_budget: 0, total_expense: 0, total_invoices: 0, total_billed: 0, total_discount: 0, total_paid: 0, total_due: 0 });

    const monthlyReportTotals = filteredMonths.reduce((totals, m) => {
        totals.budget += Number(m.month_budget || 0);
        totals.gross_invoiced += Number(m.month_gross_invoiced || 0);
        totals.discount += Number(m.month_discount || 0);
        totals.accrual_revenue += Number(m.month_accrual_revenue || 0);
        totals.received += Number(m.month_received || 0);
        totals.expense += Number(m.month_expense || 0);
        totals.profit += Number(m.month_profit || 0);
        return totals;
    }, { budget: 0, gross_invoiced: 0, discount: 0, accrual_revenue: 0, received: 0, expense: 0, profit: 0 });

    const exportClientHeaders = ['Client Name', 'Total Projects', 'Project Budget (Tk)', 'Project Cost (Expenses) (Tk)', 'Invoices Generated', 'Total Billed (Tk)', 'Discount (Tk)', 'Received (Paid) (Tk)', 'Net Due (Tk)'];
    const exportClientRows = useMemo(() => {
        return filteredClients.map(c => [
            c.client_name || '—',
            Number(c.total_projects || 0),
            Number(c.total_budget || 0),
            Number(c.total_expense || 0),
            Number(c.total_invoices || 0),
            Number(c.total_billed || 0),
            Number(c.total_discount || 0),
            Number(c.total_paid || 0),
            Number(c.total_due || 0),
        ]);
    }, [filteredClients]);

    const exportMonthlyHeaders = ['Month', 'Project Name', 'Client', 'Budget (Tk)', 'Gross Invoice (Tk)', 'Discount (Tk)', 'Accrual Revenue (Tk)', 'Received (Tk)', 'Cost (Expenses) (Tk)', 'Profit / Loss (Tk)', 'Status'];
    const exportMonthlyRows = useMemo(() => {
        const mRows = [];
        filteredMonths.forEach(m => {
            (m.projects || []).forEach(p => {
                mRows.push([
                    m.month || '—',
                    p.title || '—',
                    p.client || '—',
                    Number(p.budget || 0),
                    Number(p.gross_invoiced || 0),
                    Number(p.discount || 0),
                    Number(p.accrual_revenue || 0),
                    Number(p.received || 0),
                    Number(p.expense || 0),
                    Number(p.profit || 0),
                    p.status || '—'
                ]);
            });
            mRows.push([
                `Summary for ${m.month || ''}`,
                '',
                '',
                Number(m.month_budget || 0),
                Number(m.month_gross_invoiced || 0),
                Number(m.month_discount || 0),
                Number(m.month_accrual_revenue || 0),
                Number(m.month_received || 0),
                Number(m.month_expense || 0),
                Number(m.month_profit || 0),
                ''
            ]);
        });
        return mRows;
    }, [filteredMonths]);

    const exportFullWorkbook = () => {
        const period = filterMonth || (filterYear ? `Year ${filterYear}` : (startDate || endDate ? `${startDate || 'Beginning'} to ${endDate || 'Today'}` : 'All time'));
        const summaryRows = [
            ['Monthly Financial Report'], ['Selected period', period], [],
            ['Income, collection and balance', 'Amount (BDT)'],
            ['Invoiced revenue (net of discount)', Number(summary.accrual_revenue || 0)],
            ['Discount given', Number(summary.accrual_discount || 0)],
            ['Invoice payments received', Number(summary.total_invoice_received || 0)],
            ['Client advances received', Number(summary.total_client_advance || 0)],
            ['Total customer receipts', Number(summary.total_invoice_received || 0) + Number(summary.total_client_advance || 0)],
            ['Client due (outstanding)', Number(summary.client_due || 0)],
            ['Vendor due (outstanding)', Number(summary.vendor_due || 0)],
            ['Loans borrowed in period', Number(summary.loan_borrowed || 0)],
            ['Loan principal repaid in period', Number(summary.loan_principal_returned || 0)],
            ['Loan interest paid in period', Number(summary.loan_interest_paid || 0)],
            ['Current loan balance outstanding', Number(summary.loan_outstanding || 0)],
            ['Loans lent in period', Number(summary.loan_lent || 0)],
            ['Loan principal received in period', Number(summary.loan_principal_received || 0)],
            ['Loan interest received in period', Number(summary.loan_interest_received || 0)],
            ['Current loan receivable', Number(summary.loan_receivable || 0)],
            ['Shop sales', Number(summary.shop_sales || 0)],
            ['Shop purchase total', Number(summary.shop_purchase_total || 0)],
            ['Shop customer due', Number(summary.shop_sales_due || 0)],
            ['Shop supplier due', Number(summary.shop_purchase_due || 0)], [],
            ['Costs and profit / loss', 'Amount (BDT)'],
            ['Project costs billed', Number(summary.accrual_project_cost || 0)],
            ['Office expenses', Number(summary.accrual_office_cost || 0)],
            ['Sample expenses', Number(summary.accrual_sample_cost || 0)],
            ['Payroll', Number(summary.accrual_salary_cost || 0)],
            ['Loan interest paid', Number(summary.loan_interest_paid || 0)],
            ['Loan interest received', Number(summary.loan_interest_received || 0)],
            ['Shop cost of goods sold', Number(summary.shop_cogs || 0)],
            ['Shop operating expenses', Number(summary.shop_expenses || 0)],
            ['Shop damage / stock loss', Number(summary.shop_damage_loss || 0)],
            ['Shop net profit / (loss)', Number(summary.shop_net_profit || 0)],
            ['Current shop stock value', Number(summary.shop_stock_value || 0)],
            ['Raw material stock value', Number(summary.shop_raw_material_stock_value || 0)],
            ['Made product stock value', Number(summary.shop_manufactured_stock_value || 0)],
            ['Bought-for-resale stock value', Number(summary.shop_resale_stock_value || 0)],
            ['Bank charges', Number(summary.total_bank_charges || 0)],
            ['Net profit / (loss)', Number(summary.net_actual_profit || 0)], [],
            ['Cash flow and current position', 'Amount (BDT)'],
            ['Total cash in', Number(summary.total_cash_in || 0)],
            ['Total cash out', Number(summary.total_cash_out || 0)],
            ['Net cash flow', Number(summary.net_cash_flow || 0)],
            ['Current account balance', Number(summary.account_balance || 0)],
            ['Staff advances balance', Number(summary.staff_advance || 0)],
            ['Vendor advances balance', Number(summary.vendor_advance || 0)],
            ['Total liquid funds', Number(summary.total_liquid_funds || 0)],
        ];
        const workbook = XLSX.utils.book_new();
        const summarySheet = XLSX.utils.aoa_to_sheet(summaryRows);
        summarySheet['!cols'] = [{ wch: 42 }, { wch: 24 }];
        summaryRows.forEach((row, index) => {
            if (typeof row[1] === 'number') {
                const cell = summarySheet[`B${index + 1}`];
                if (cell) cell.z = '#,##0.00';
            }
        });
        XLSX.utils.book_append_sheet(workbook, summarySheet, 'Summary');

        const addSheet = (name, headers, rows) => {
            const ws = XLSX.utils.aoa_to_sheet([headers, ...(rows.length ? rows : [['No records']])]);
            ws['!cols'] = headers.map(header => ({ wch: Math.min(34, Math.max(15, String(header).length + 3)) }));
            XLSX.utils.book_append_sheet(workbook, ws, name);
        };
        addSheet('Client Report', exportClientHeaders, exportClientRows);
        addSheet('Project Report', exportMonthlyHeaders, exportMonthlyRows);
        addSheet('Collections', ['Payment Date', 'Invoice No.', 'Client', 'Company', 'Method', 'Amount', 'Note'], invoicePaymentDetails.map(row => [row.payment_date, row.invoice_number, row.client_name, row.company_name || '', row.method || '', Number(row.amount || 0), row.note || '']));
        addSheet('Project Costs', ['Date', 'Project', 'Expense', 'Category', 'Vendor', 'Total Bill', 'Paid', 'Due'], projectCostDetails.map(row => [row.date, row.project || '', row.title, row.category || '', row.vendor || '', Number(row.total_bill || 0), Number(row.paid_amount || 0), Number(row.due_amount || 0)]));
        addSheet('Office Expenses', ['Date', 'Expense', 'Category', 'Amount', 'Bank Charge'], officeExpenseDetails.map(row => [row.date, row.title, row.category || '', Number(row.amount || 0), Number(row.bank_charge || 0)]));
        addSheet('Sample Expenses', ['Date', 'Expense', 'Category', 'Amount', 'Bank Charge'], sampleExpenseDetails.map(row => [row.date, row.title, row.category || '', Number(row.amount || 0), Number(row.bank_charge || 0)]));
        addSheet('Payroll', ['Salary Month', 'Employee', 'Payment Date', 'Net Pay', 'Paid', 'Due', 'Status'], payrollDetails.map(row => [row.month_year, row.employee || '', row.payment_date || '', Number(row.net_pay || 0), Number(row.paid_amount || 0), Number(row.due_amount || 0), row.status]));
        addSheet('Shop Sales & Purchases', ['Date', 'Type', 'Reference', 'Party', 'Total', 'Paid', 'Due', 'Cost of Goods Sold'], shopDocumentDetails.map(row => [row.document_date, row.type, row.reference || '', row.party_name || '', Number(row.total || 0), Number(row.paid_amount || 0), Number(row.due_amount || 0), Number(row.cost_total || 0)]));
        addSheet('Loans', ['Date', 'Activity', 'Person', 'Principal', 'Interest', 'Total', 'Note'], loanActivityDetails.map(row => [row.date, row.activity, row.lender, Number(row.principal || 0), Number(row.interest || 0), Number(row.amount || 0), row.note || '']));
        const suffix = (filterMonth || filterYear || startDate || endDate || 'all-period').replace(/[^a-zA-Z0-9-]/g, '_');
        XLSX.writeFile(workbook, `monthly_financial_report_${suffix}.xlsx`);
    };

    const profitable = Number(summary.net_actual_profit) >= 0;
    const cashPositive = Number(summary.net_cash_flow) >= 0;
    const hasFilters = startDate || endDate || filterYear || filterMonth;

    return (
        <AdminLayout>
            <Head title={route().current('admin.reports.monthly-financial') ? 'Monthly Financial Report' : 'Financial Reports'}/>

            <style dangerouslySetInnerHTML={{__html: `
                .soft-scroll::-webkit-scrollbar { height: 8px; }
                .soft-scroll::-webkit-scrollbar-track { background: transparent; }
                .soft-scroll::-webkit-scrollbar-thumb { background: #cbd5e1; border-radius: 8px; }
                @keyframes fadeIn { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: none; } }
            `}} />

            <div className="mx-auto mt-2 flex w-full max-w-[1600px] flex-col gap-6 px-4 sm:px-6 lg:px-8 pb-12">

                {/* Header with filters */}
                <div className="overflow-hidden rounded-3xl bg-slate-900 text-white shadow-xl">
                    <div className="px-6 py-6 sm:px-8 sm:py-8 relative overflow-hidden">
                        <div className="absolute right-0 top-0 h-40 w-40 bg-indigo-500/20 blur-3xl rounded-full pointer-events-none translate-x-10 -translate-y-10"></div>
                        <h1 className="text-[28px] font-extrabold leading-none tracking-tight sm:text-[34px] relative z-10">
                            {route().current('admin.reports.monthly-financial') ? 'Monthly Financial Report' : 'Financial Reports'}
                        </h1>
                        <p className="mt-2.5 max-w-2xl text-[14px] text-slate-400 relative z-10">Track actual cash flow, market dues and monthly profitability. Pick a period below and the numbers update automatically.</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 border-t border-white/10 bg-white/[0.03] px-6 py-4 sm:px-8 relative z-10">
                        <span className="flex items-center gap-2 text-[13px] font-bold text-slate-400"><i className="fa-solid fa-calendar-days"></i> Period</span>
                        <button type="button" onClick={() => applyPreset('month')} className="rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-[12px] font-bold text-slate-200 hover:bg-white/10">This Month</button>
                        <button type="button" onClick={() => applyPreset('six-months')} className="rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-[12px] font-bold text-slate-200 hover:bg-white/10">This 6 Months</button>
                        <button type="button" onClick={() => applyPreset('year')} className="rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-[12px] font-bold text-slate-200 hover:bg-white/10">This Year</button>
                        <div className="relative">
                            <CustomSelect
                                value={filterYear}
                                onChange={(e) => { setFilterYear(e.target.value); setFilterMonth(''); setStartDate(''); setEndDate(''); }}
                                className={`${darkInput} w-[130px] appearance-none pr-8`}
                            >
                                <option value="" className="text-slate-900 font-bold">All Years</option>
                                {years.map(y => <option key={y} value={y} className="text-slate-900 font-bold">{y}</option>)}
                            </CustomSelect>
                        </div>
                        <input
                            type="month" value={filterMonth}
                            onChange={(e) => { setFilterMonth(e.target.value); setFilterYear(''); setStartDate(''); setEndDate(''); }}
                            className={darkInput} title="Filter by month"
                        />
                        <span className="hidden h-6 w-px bg-white/10 md:block"></span>
                        <div className="flex items-center gap-2">
                            <DateField value={startDate} onChange={(e) => { setStartDate(e.target.value); setFilterYear(''); setFilterMonth(''); }} className={darkInput} />
                            <span className="text-slate-500">–</span>
                            <DateField value={endDate} onChange={(e) => { setEndDate(e.target.value); setFilterYear(''); setFilterMonth(''); }} className={darkInput} />
                        </div>
                        {hasFilters && (
                            <button onClick={resetFilters} className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-[13px] font-bold text-rose-300 transition hover:bg-rose-500/20 hover:text-rose-200">
                                <i className="fa-solid fa-xmark"></i> Clear Filters
                            </button>
                        )}
                        {route().current('admin.reports.monthly-financial') && (
                            <button type="button" onClick={exportFullWorkbook} className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-[13px] font-extrabold text-white shadow-lg shadow-emerald-950/20 transition hover:bg-emerald-400">
                                <i className="fa-solid fa-file-excel"></i> Download Full Excel
                            </button>
                        )}
                    </div>
                </div>

                {/* Hero: actual net profit */}
                <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-md">
                    <div className="flex flex-col gap-5 p-6 sm:p-8 lg:flex-row lg:items-center lg:justify-between">
                        <div className="max-w-2xl">
                            <div className="flex items-center gap-2.5">
                                <span className={`flex h-10 w-10 items-center justify-center rounded-xl text-[16px] shadow-sm border ${profitable ? 'bg-emerald-50 text-emerald-600 border-emerald-200' : 'bg-rose-50 text-rose-600 border-rose-200'}`}><i className="fa-solid fa-chart-line"></i></span>
                                <h2 className="text-[20px] font-black text-slate-900">Actual Net Profit</h2>
                            </div>
                            <p className="mt-3 text-[14px] font-medium leading-relaxed text-slate-500">
                                Overall profit combines project invoiced revenue and shop sales, then includes project costs, overhead, payroll, shop cost of goods sold, shop expenses and stock damage.
                            </p>
                        </div>
                        <div className="lg:text-right bg-slate-50 p-6 rounded-2xl border border-slate-200 shadow-inner">
                            <span className="block text-[12px] font-black uppercase tracking-widest text-slate-400 mb-1">Total Net Income</span>
                            <p className={`text-[42px] font-black leading-none tracking-tight tabular-nums sm:text-[52px] ${profitable ? 'text-emerald-600' : 'text-rose-600'}`}>
                                {Number(summary.net_actual_profit) > 0 ? '+' : ''}<Taka className="text-[28px] sm:text-[34px]" />{fmt(summary.net_actual_profit)}
                            </p>
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3 border-t border-slate-200 bg-slate-50/50 p-5 sm:px-8 md:grid-cols-6">
                        <Tile label="Total Invoiced" sub="(Revenue)" value={summary.accrual_revenue} tone="text-blue-700" op="−" />
                        <Tile label="Discount Given" sub="(Included in net invoices)" value={summary.accrual_discount} tone="text-amber-700" />
                        <Tile label="Project Bills" sub="(Direct Costs)" value={summary.accrual_project_cost} tone="text-rose-600" op="−" />
                        <Tile label="Office Expenses" sub="(Overheads)" value={summary.accrual_office_cost} tone="text-rose-600" op="−" />
                        <Tile label="Salaries" sub="(Payroll)" value={summary.accrual_salary_cost} tone="text-rose-600" op="=" />
                        <div className={`col-span-2 flex flex-col justify-center rounded-2xl p-5 text-white md:col-span-1 shadow-md relative overflow-hidden ${profitable ? 'bg-gradient-to-br from-emerald-500 to-emerald-700' : 'bg-gradient-to-br from-rose-500 to-rose-700'}`}>
                            <div className="absolute right-0 top-0 h-20 w-20 bg-white/10 blur-xl rounded-full translate-x-5 -translate-y-5"></div>
                            <span className="text-[13px] font-bold text-white/90 uppercase tracking-widest relative z-10">Net Profit</span>
                            <span className="text-[11.5px] font-medium text-white/70 relative z-10">(Net Income)</span>
                            <span className="mt-2 text-[26px] font-black leading-none tabular-nums relative z-10"><Taka className="text-[18px]" />{fmt(summary.net_actual_profit)}</span>
                        </div>
                    </div>
                </section>

                <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
                    {[
                        ['Shop Sales', summary.shop_sales, 'text-emerald-700'],
                        ['Shop Cost of Goods Sold', summary.shop_cogs, 'text-rose-700'],
                        ['Shop Expenses + Damage', Number(summary.shop_expenses||0)+Number(summary.shop_damage_loss||0), 'text-amber-700'],
                        ['Shop Profit / Loss', summary.shop_net_profit, Number(summary.shop_net_profit)>=0?'text-emerald-700':'text-rose-700'],
                        ['Current Stock Value', summary.shop_stock_value, 'text-indigo-700'],
                        ['Raw Material Stock', summary.shop_raw_material_stock_value, 'text-amber-700'],
                        ['Made Product Stock', summary.shop_manufactured_stock_value, 'text-emerald-700'],
                        ['Bought for Resale', summary.shop_resale_stock_value, 'text-sky-700'],
                    ].map(([title,value,color])=><div key={title} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><p className="text-xs font-bold uppercase tracking-wide text-slate-500">{title}</p><p className={`mt-2 text-2xl font-black ${color}`}>৳{fmt(value)}</p></div>)}
                </section>

                {shopDocumentDetails.length > 0 && <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="border-b border-slate-100 px-5 py-4"><h2 className="font-black text-slate-900">Shop sales and purchases in this period</h2><p className="mt-1 text-xs text-slate-500">Sale revenue, product cost, and paid or outstanding balance.</p></div><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-5 py-3">Date / Ref</th><th>Type</th><th>Party</th><th>Total</th><th>Cost of goods</th><th>Paid</th><th>Due</th></tr></thead><tbody>{shopDocumentDetails.slice(0,25).map((row,index)=><tr key={`${row.type}-${row.reference}-${index}`} className="border-t border-slate-100"><td className="px-5 py-3">{row.document_date}<span className="block text-xs text-slate-400">{row.reference||'—'}</span></td><td className="capitalize">{row.type}</td><td>{row.party_name||'Walk-in'}</td><td className="font-bold">৳{fmt(row.total)}</td><td>৳{fmt(row.cost_total)}</td><td>৳{fmt(row.paid_amount)}</td><td className="font-bold text-amber-700">৳{fmt(row.due_amount)}</td></tr>)}</tbody></table></div></section>}

                <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                    {[
                        ['Borrowed in period', summary.loan_borrowed, 'text-emerald-700'],
                        ['Principal repaid in period', summary.loan_principal_returned, 'text-indigo-700'],
                        ['Interest paid in period', summary.loan_interest_paid, 'text-violet-700'],
                        ['Current outstanding loans', summary.loan_outstanding, 'text-rose-700'],
                        ['Lent in period', summary.loan_lent, 'text-indigo-700'],
                        ['Principal received in period', summary.loan_principal_received, 'text-emerald-700'],
                        ['Interest received in period', summary.loan_interest_received, 'text-violet-700'],
                        ['Current loan receivable', summary.loan_receivable, 'text-blue-700'],
                    ].map(([label, value, color]) => (
                        <div key={label} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                            <p className="text-xs font-bold uppercase tracking-wide text-slate-500">{label}</p>
                            <p className={`mt-2 text-2xl font-black ${color}`}>৳{fmt(value)}</p>
                        </div>
                    ))}
                </section>

                {loanActivityDetails.length > 0 && (
                    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                        <div className="border-b border-slate-100 px-5 py-4">
                            <h2 className="font-black text-slate-900">Borrowing, lending, and settlement activity</h2>
                            <p className="mt-1 text-xs text-slate-500">Loan disbursements, receipts, and settlements within the selected date range.</p>
                        </div>
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-sm">
                                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                                    <tr><th className="px-5 py-3">Date</th><th>Activity</th><th>Person</th><th>Principal</th><th>Interest</th><th>Total</th><th>Note</th></tr>
                                </thead>
                                <tbody>
                                    {loanActivityDetails.map((row, index) => (
                                        <tr key={`${row.date}-${row.activity}-${index}`} className="border-t border-slate-100">
                                            <td className="px-5 py-3">{row.date}</td>
                                            <td className={`font-bold ${row.activity === 'Borrowed' || row.activity === 'Received' ? 'text-emerald-700' : row.activity === 'Lent' ? 'text-indigo-700' : 'text-rose-700'}`}>{row.activity}</td>
                                            <td>{row.lender}</td>
                                            <td>৳{fmt(row.principal)}</td>
                                            <td>৳{fmt(row.interest)}</td>
                                            <td className="font-bold">৳{fmt(row.amount)}</td>
                                            <td>{row.note || '—'}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </section>
                )}

                {/* Cash flow and market dues */}
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-4">
                    <MiniCard
                        className="lg:col-span-2"
                        icon="fa-solid fa-money-bill-transfer" label="Net cash flow" sub="(Cash in hand)"
                        value={`${Number(summary.net_cash_flow) > 0 ? '+' : ''}৳ ${fmt(summary.net_cash_flow)}`}
                        note="Net cash flow: Total cash received minus total cash disbursed."
                        tone={cashPositive ? { icon: 'bg-violet-100 text-violet-700 border border-violet-200', value: 'text-violet-700' } : { icon: 'bg-slate-100 text-slate-600 border border-slate-200', value: 'text-slate-700' }}
                    />
                    <MiniCard
                        icon="fa-solid fa-file-invoice-dollar" label="Market receivables" sub="(Client Dues)"
                        value={`৳ ${fmt(summary.client_due)}`} note="Total outstanding balance receivable from clients."
                        tone={{ icon: 'bg-amber-100 text-amber-700 border border-amber-200', value: 'text-amber-700' }}
                    />
                    <MiniCard
                        icon="fa-solid fa-file-signature" label="Market payables" sub="(Vendor Dues)"
                        value={`৳ ${fmt(summary.vendor_due)}`} note="Total outstanding payables due to suppliers and vendors."
                        tone={{ icon: 'bg-rose-100 text-rose-700 border border-rose-200', value: 'text-rose-700' }}
                    />
                </div>

                {/* Tabs and tables */}
                <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-md">
                    <div className="flex gap-1 overflow-x-auto border-b border-slate-200 bg-slate-50 px-4 pt-3 sm:px-6 no-print">
                        {[
                            ['profit_loss', 'fa-solid fa-chart-line', 'Profit & Loss', '(Client Report)'],
                            ['monthly', 'fa-regular fa-calendar-days', 'Project accrual', '(Project Report)'],
                        ].map(([id, icon, label, sub]) => (
                            <button
                                key={id} onClick={() => setActiveTab(id)}
                                className={`-mb-px flex shrink-0 items-center gap-2 border-b-[3px] px-5 py-3.5 text-[14.5px] font-bold transition-all ${activeTab === id ? 'border-indigo-600 text-indigo-700 bg-white rounded-t-xl shadow-[0_-2px_10px_rgba(0,0,0,0.02)]' : 'border-transparent text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-t-xl'}`}
                            >
                                <i className={`${icon} text-[13px]`}></i>{label}<span className="hidden font-semibold text-slate-400 sm:inline">{sub}</span>
                            </button>
                        ))}
                    </div>

                    {/* Tab 1: client-wise */}
                    {activeTab === 'profit_loss' && (
                        <div style={{ animation: 'fadeIn .2s ease-out' }}>
                            <Toolbar
                                placeholder="Search client…" value={searchClient}
                                onChange={(e) => setSearchClient(e.target.value)}
                                exportHeaders={exportClientHeaders}
                                exportRows={exportClientRows}
                                exportFilename="client_wise_profitability_report"
                                exportTitle="Client-Wise Profitability Report"
                            />

                            <div className="soft-scroll overflow-x-auto pb-4">
                                <table id="client-report-table" className="w-full min-w-[1200px] whitespace-nowrap border-collapse text-left">
                                    <thead className="border-b border-slate-200 bg-slate-50">
                                        <tr>
                                            <th className={th}>Client name</th>
                                            <th className={`${th} text-center`}>Projects</th>
                                            <th className={`${th} text-right`}>Project budget</th>
                                            <th className={`${th} text-right`}>Project cost</th>
                                            <th className={`${th} border-l border-slate-200 text-center`}>Invoices</th>
                                            <th className={`${th} text-right`}>Total billed</th>
                                            <th className={`${th} text-right text-amber-700`}>Discount</th>
                                            <th className={`${th} bg-emerald-50/60 text-right`}>Received</th>
                                            <th className={`${th} bg-rose-50/60 text-right`}>Net due</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 text-[13.5px] text-slate-800">
                                        {filteredClients.length > 0 ? filteredClients.map((client) => (
                                            <tr key={client.client_name} className="transition-colors hover:bg-slate-50/70">
                                                <td className="px-5 py-4">
                                                    <div className="flex items-center gap-3">
                                                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-indigo-100 bg-indigo-50 text-[14px] font-black uppercase text-indigo-700 shadow-sm">
                                                            {(client.client_name || '?').charAt(0)}
                                                        </span>
                                                        <span className="font-bold text-slate-900">{client.client_name}</span>
                                                    </div>
                                                </td>
                                                <td className="px-5 py-4 text-center">
                                                    <span className="inline-flex min-w-[32px] justify-center rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-1 text-[12px] font-bold tabular-nums text-slate-700 shadow-sm">{fmt(client.total_projects)}</span>
                                                </td>
                                                <td className="px-5 py-4 text-right font-bold tabular-nums text-blue-600"><Taka className="opacity-60" /> {fmt(client.total_budget)}</td>
                                                <td className="px-5 py-4 text-right font-bold tabular-nums text-orange-500"><Taka className="opacity-60" /> {fmt(client.total_expense)}</td>
                                                <td className="border-l border-slate-100 px-5 py-4 text-center">
                                                    <span className="inline-flex min-w-[32px] justify-center rounded-lg border border-violet-200 bg-violet-50 px-2.5 py-1 text-[12px] font-bold tabular-nums text-violet-700 shadow-sm">{fmt(client.total_invoices)}</span>
                                                </td>
                                                <td className="px-5 py-4 text-right font-bold tabular-nums text-violet-700"><Taka className="opacity-60" /> {fmt(client.total_billed)}</td>
                                                <td className="px-5 py-4 text-right font-bold tabular-nums text-amber-700"><Taka className="opacity-60" /> {fmt(client.total_discount)}</td>
                                                <td className="bg-emerald-50/30 px-5 py-4 text-right font-bold tabular-nums text-emerald-600"><Taka className="opacity-60" /> {fmt(client.total_paid)}</td>
                                                <td className={`bg-rose-50/30 px-5 py-4 text-right text-[14.5px] font-extrabold tabular-nums ${Number(client.total_due) > 0 ? 'text-rose-600' : 'text-slate-400'}`}><Taka className="opacity-60" /> {fmt(client.total_due)}</td>
                                            </tr>
                                        )) : <EmptyRow cols={9} icon="fa-solid fa-users-slash" text="No clients found for this period." />}
                                    </tbody>
                                    {filteredClients.length > 0 && (
                                        <tfoot className="border-t-4 border-slate-200 bg-slate-100 text-[13.5px] font-extrabold text-slate-800">
                                            <tr>
                                                <td className="px-5 py-4 uppercase tracking-wider text-[12px] text-slate-500">Grand Total</td>
                                                <td className="px-5 py-4 text-center tabular-nums text-[15px]">{fmt(clientTotals.total_projects)}</td>
                                                <td className="px-5 py-4 text-right tabular-nums text-[15px]"><Taka className="text-[12px] opacity-70" /> {fmt(clientTotals.total_budget)}</td>
                                                <td className="px-5 py-4 text-right tabular-nums text-[15px]"><Taka className="text-[12px] opacity-70" /> {fmt(clientTotals.total_expense)}</td>
                                                <td className="px-5 py-4 text-center tabular-nums text-[15px]">{fmt(clientTotals.total_invoices)}</td>
                                                <td className="px-5 py-4 text-right tabular-nums text-[15px]"><Taka className="text-[12px] opacity-70" /> {fmt(clientTotals.total_billed)}</td>
                                                <td className="px-5 py-4 text-right tabular-nums text-[15px] text-amber-700"><Taka className="text-[12px] opacity-70" /> {fmt(clientTotals.total_discount)}</td>
                                                <td className="px-5 py-4 text-right tabular-nums text-emerald-700 text-[15px]"><Taka className="text-[12px] opacity-70" /> {fmt(clientTotals.total_paid)}</td>
                                                <td className="px-5 py-4 text-right tabular-nums text-rose-700 text-[15px]"><Taka className="text-[12px] opacity-70" /> {fmt(clientTotals.total_due)}</td>
                                            </tr>
                                        </tfoot>
                                    )}
                                </table>
                            </div>
                        </div>
                    )}

                    {/* Tab 2: monthly project accrual */}
                    {activeTab === 'monthly' && (
                        <div style={{ animation: 'fadeIn .2s ease-out' }}>
                            <Toolbar
                                placeholder="Search month…" value={searchMonth}
                                onChange={(e) => setSearchMonth(e.target.value)}
                                exportHeaders={exportMonthlyHeaders}
                                exportRows={exportMonthlyRows}
                                exportFilename="monthly_projects_report"
                                exportTitle="Monthly Projects Report"
                            />

            <div className="soft-scroll overflow-x-auto pb-4">
                                <table id="monthly-report-table" className="w-full min-w-[1600px] whitespace-nowrap border-collapse text-left">
                                    {filteredMonths.length > 0 ? filteredMonths.map((data) => (
                                        <React.Fragment key={data.month}>
                                            <thead>
                                                <tr className="month-header bg-slate-900 text-white">
                                                    <th colSpan="9" className="px-6 py-4 text-[15px] font-black uppercase tracking-widest">
                                                        <div className="flex items-center gap-3"><i className="fa-regular fa-calendar-days text-indigo-400 text-lg"></i>{data.month}</div>
                                                    </th>
                                                </tr>
                                                <tr className="border-b border-slate-200 bg-slate-100">
                                                    <th className={th}>Project Name</th>
                                                    <th className={th}>Client</th>
                                                    <th className={`${th} text-right`}>Budget</th>
                                                    <th className={`${th} text-right`}>Gross Invoice</th>
                                                    <th className={`${th} text-right text-amber-700`}>Discount</th>
                                                    <th className={`${th} text-right text-indigo-700`}>Accrual Revenue</th>
                                                    <th className={`${th} text-right text-emerald-700`}>Received</th>
                                                    <th className={`${th} text-right`}>Cost</th>
                                                    <th className={`${th} text-right`}>Profit / Loss</th>
                                                </tr>
                                            </thead>
                                            <tbody className="text-[13.5px] text-slate-800">
                                                {data.projects.map((proj, pIdx) => (
                                                    <tr key={pIdx} className="border-b border-slate-100 transition-colors hover:bg-slate-50/70">
                                                        <td className="px-6 py-4">
                                                            <div className="flex items-center gap-3 font-bold text-slate-900">
                                                                <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 shadow-sm"><i className="fa-solid fa-briefcase text-[12px]"></i></span>
                                                                {proj.title}
                                                                {proj.status === 'completed' && (
                                                                    <span className="ml-2 inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-emerald-700 shadow-sm">
                                                                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500"></span>Done
                                                                    </span>
                                                                )}
                                                            </div>
                                                        </td>
                                                        <td className="px-6 py-4 font-bold text-slate-600">{proj.client}</td>
                                                        <td className="px-6 py-4 text-right font-bold tabular-nums text-blue-600"><Taka className="opacity-60" /> {fmt(proj.budget)}</td>
                                                        <td className="px-6 py-4 text-right font-bold tabular-nums text-violet-700"><Taka className="opacity-60" /> {fmt(proj.gross_invoiced)}</td>
                                                        <td className="px-6 py-4 text-right font-bold tabular-nums text-amber-700"><Taka className="opacity-60" /> {fmt(proj.discount)}</td>
                                                        <td className="px-6 py-4 text-right font-extrabold tabular-nums text-indigo-700"><Taka className="opacity-60" /> {fmt(proj.accrual_revenue)}</td>
                                                        <td className="px-6 py-4 text-right font-extrabold tabular-nums text-emerald-700"><Taka className="opacity-60" /> {fmt(proj.received)}</td>
                                                        <td className="px-6 py-4 text-right font-bold tabular-nums text-orange-500"><Taka className="opacity-60" /> {fmt(proj.expense)}</td>
                                                        <td className={`px-6 py-4 text-right font-extrabold tabular-nums ${Number(proj.profit) >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                                                            <div>{Number(proj.profit) >= 0 ? '+' : '−'}<Taka className="opacity-60" /> {fmt(Math.abs(Number(proj.profit || 0)))}</div>
                                                            <span className="text-[10.5px] font-black uppercase tracking-wide">{Number(proj.profit) >= 0 ? 'লাভ' : 'ক্ষতি'}</span>
                                                        </td>
                                                    </tr>
                                                ))}
                                                <tr className="summary-row border-b-[6px] border-slate-200 bg-slate-50">
                                                    <td colSpan="2" className="px-6 py-4 text-right text-[13px] font-bold uppercase tracking-widest text-slate-500">
                                                        Summary for {data.month}
                                                    </td>
                                                    <td className="px-6 py-4 text-right text-[15px] font-extrabold tabular-nums text-blue-700"><Taka className="text-[12px] opacity-70" /> {fmt(data.month_budget)}</td>
                                                    <td className="px-6 py-4 text-right text-[15px] font-extrabold tabular-nums text-violet-700"><Taka className="text-[12px] opacity-70" /> {fmt(data.month_gross_invoiced)}</td>
                                                    <td className="px-6 py-4 text-right text-[15px] font-extrabold tabular-nums text-amber-700"><Taka className="text-[12px] opacity-70" /> {fmt(data.month_discount)}</td>
                                                    <td className="px-6 py-4 text-right text-[15px] font-extrabold tabular-nums text-indigo-700"><Taka className="text-[12px] opacity-70" /> {fmt(data.month_accrual_revenue)}</td>
                                                    <td className="px-6 py-4 text-right text-[15px] font-extrabold tabular-nums text-emerald-700"><Taka className="text-[12px] opacity-70" /> {fmt(data.month_received)}</td>
                                                    <td className="px-6 py-4 text-right text-[15px] font-extrabold tabular-nums text-orange-600"><Taka className="text-[12px] opacity-70" /> {fmt(data.month_expense)}</td>
                                                    <td className={`px-6 py-4 text-right text-[16px] font-extrabold tabular-nums ${Number(data.month_profit) >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                                                        <div>{Number(data.month_profit) >= 0 ? '+' : '−'}<Taka className="text-[12px] opacity-70" /> {fmt(Math.abs(Number(data.month_profit || 0)))}</div>
                                                        <span className="text-[10px] font-black uppercase tracking-wide">{Number(data.month_profit) >= 0 ? 'লাভ' : 'ক্ষতি'}</span>
                                                    </td>
                                                </tr>
                                            </tbody>
                                        </React.Fragment>
                                    )) : (
                                        <tbody><EmptyRow cols={9} icon="fa-regular fa-calendar-xmark" text="No monthly records found." /></tbody>
                                    )}

                                    {filteredMonths.length > 0 && (
                                        <tfoot className="bg-slate-900 text-[13.5px] font-extrabold text-white">
                                            <tr>
                                                <td colSpan="2" className="px-6 py-5 text-right uppercase tracking-widest text-[12.5px] text-slate-300">Overall Grand Total</td>
                                                <td className="px-6 py-5 text-right tabular-nums text-[16px] text-blue-300"><Taka className="text-[12px] opacity-70" /> {fmt(monthlyReportTotals.budget)}</td>
                                                <td className="px-6 py-5 text-right tabular-nums text-[16px] text-violet-300"><Taka className="text-[12px] opacity-70" /> {fmt(monthlyReportTotals.gross_invoiced)}</td>
                                                <td className="px-6 py-5 text-right tabular-nums text-[16px] text-amber-300"><Taka className="text-[12px] opacity-70" /> {fmt(monthlyReportTotals.discount)}</td>
                                                <td className="px-6 py-5 text-right tabular-nums text-[16px] text-indigo-300"><Taka className="text-[12px] opacity-70" /> {fmt(monthlyReportTotals.accrual_revenue)}</td>
                                                <td className="px-6 py-5 text-right tabular-nums text-[16px] text-emerald-300"><Taka className="text-[12px] opacity-70" /> {fmt(monthlyReportTotals.received)}</td>
                                                <td className="px-6 py-5 text-right tabular-nums text-[16px] text-orange-300"><Taka className="text-[12px] opacity-70" /> {fmt(monthlyReportTotals.expense)}</td>
                                                <td className={`px-6 py-5 text-right tabular-nums text-[18px] ${monthlyReportTotals.profit >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                                                    {monthlyReportTotals.profit >= 0 ? '+' : '−'}<Taka className="text-[14px] opacity-70" /> {fmt(Math.abs(monthlyReportTotals.profit))} · {monthlyReportTotals.profit >= 0 ? 'লাভ' : 'ক্ষতি'}
                                                </td>
                                            </tr>
                                        </tfoot>
                                    )}
                                </table>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </AdminLayout>
    );
}
