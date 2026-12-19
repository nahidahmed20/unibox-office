import DateField from '@/Components/DateField';
import React, { useState } from 'react';
import AdminLayout from '@/Layouts/AdminLayout';
import { Head, router } from '@inertiajs/react';
import TableExportButtons from '@/Components/TableExportButtons';
import XLSX from 'xlsx-js-style';
import { saveAs } from 'file-saver';

const Taka = ({ className = "text-[14px]" }) => (
    <span style={{ fontFamily: 'Arial, sans-serif', fontStyle: 'normal', fontWeight: 'bold' }} className={`mr-0.5 opacity-80 ${className}`}>৳</span>
);

export default function MasterSummary({ filters, accounts, clientDues, vendorDues, clientAdvances, vendorAdvances, staffAdvances, loanPositions = [], loanReceivables = [], loansBorrowedInPeriod = 0, loanPrincipalReturnedInPeriod = 0, loanInterestPaidInPeriod = 0, loansLentInPeriod = 0, loanPrincipalReceivedInPeriod = 0, loanInterestReceivedInPeriod = 0, projectExpensesTotal, projectValueTotal, projectDiscountTotal = 0, officeExpensesTotal, sampleExpensesTotal = 0, payrollTotal, shopSummary = {}, projectProfitLoss = [], projectProfitLossSummary = {} }) {
    const [startDate, setStartDate] = useState(filters?.start_date || '');
    const [endDate, setEndDate] = useState(filters?.end_date || '');

    const applyFilter = (e) => {
        e.preventDefault();
        router.get(route('admin.reports.master'), { start_date: startDate, end_date: endDate }, { preserveState: true, replace: true });
    };

    const clearFilter = () => {
        setStartDate('');
        setEndDate('');
        router.get(route('admin.reports.master'), {}, { preserveState: true, replace: true });
    };

    // Calculate Totals
    const totalAccountBalance = accounts.reduce((sum, a) => sum + Number(a.current_balance), 0);
    const totalClientDues = clientDues.reduce((sum, c) => sum + Number(c.due), 0);
    const totalClientDueAdvances = clientDues.reduce((sum, c) => sum + Number(c.advance_balance || 0), 0);
    const totalActualReceivable = clientDues.reduce((sum, c) => sum + Number(c.actual_receivable || 0), 0);
    const totalVendorDues = vendorDues.reduce((sum, v) => sum + Number(v.due), 0);
    const totalClientAdvances = clientAdvances.reduce((sum, c) => sum + Number(c.balance), 0);
    const totalVendorAdvances = vendorAdvances.reduce((sum, v) => sum + Number(v.balance), 0);
    const totalStaffAdvances = staffAdvances.reduce((sum, s) => sum + Number(s.balance), 0);
    const totalLoanDue = loanPositions.reduce((sum, loan) => sum + Number(loan.balance || 0), 0);
    const totalLoanReceivable = loanReceivables.reduce((sum, loan) => sum + Number(loan.balance || 0), 0);
    const excelHeaders = ['Category', 'Name', 'Company', 'Balance (BDT)'];
    const excelRows = [
        ...accounts.map(row => ['Bank & Cash Balances', row.name, '', Number(row.current_balance || 0)]),
        ['Bank & Cash Balances — TOTAL', '', '', totalAccountBalance],
        ...clientDues.map(row => ['Client Due (Receivable)', row.name, row.company_name || '', Number(row.due || 0), Number(row.advance_balance || 0), Number(row.actual_receivable || 0)]),
        ['Client Due (Receivable) — TOTAL', '', '', totalClientDues],
        ...vendorDues.map(row => ['Vendor Due (Payable)', row.name, row.company_name || '', Number(row.due || 0)]),
        ['Vendor Due (Payable) — TOTAL', '', '', totalVendorDues],
        ...staffAdvances.map(row => ['Staff Advances Given', row.name, '', Number(row.balance || 0)]),
        ['Staff Advances Given — TOTAL', '', '', totalStaffAdvances],
        ...clientAdvances.map(row => ['Client Advances Received', row.name, row.company_name || '', Number(row.balance || 0)]),
        ['Client Advances Received — TOTAL', '', '', totalClientAdvances],
        ...vendorAdvances.map(row => ['Vendor Advances Given', row.name, row.company_name || '', Number(row.balance || 0)]),
        ['Vendor Advances Given — TOTAL', '', '', totalVendorAdvances],
        ...loanPositions.map(row => ['Borrowed Loans Outstanding', row.name, '', Number(row.balance || 0)]),
        ['Borrowed Loans Outstanding — TOTAL', '', '', totalLoanDue],
        ...loanReceivables.map(row => ['Loans Lent (Receivable)', row.name, '', Number(row.balance || 0)]),
        ['Loans Lent (Receivable) — TOTAL', '', '', totalLoanReceivable],
    ];

    excelRows.push(
        ['Shop Inventory (Current Stock)', 'Stock at average cost', '', Number(shopSummary.stock_value || 0)],
        ['Shop Raw Materials', 'Raw material inventory at average cost', '', Number(shopSummary.raw_material_stock_value || 0)],
        ['Shop Made Products', 'Manufactured inventory at average cost', '', Number(shopSummary.manufactured_stock_value || 0)],
        ['Shop Bought for Resale', 'Resale inventory at average cost', '', Number(shopSummary.resale_stock_value || 0)],
        ['Shop Customer Due', 'Unpaid shop sales', '', Number(shopSummary.sales_due || 0)],
        ['Shop Supplier Due', 'Unpaid shop purchases', '', Number(shopSummary.purchase_due || 0)],
    );

    const exportMasterSummary = () => {
        const sections = [
            { title: 'Bank & Cash Balances', sheet: 'Bank & Cash', name: 'Account' },
            { title: 'Client Due (Receivable)', sheet: 'Client Due', name: 'Client Name' },
            { title: 'Vendor Due (Payable)', sheet: 'Vendor Due', name: 'Vendor Name' },
            { title: 'Staff Advances Given', sheet: 'Staff Advances', name: 'Staff Name' },
            { title: 'Client Advances Received', sheet: 'Client Advances', name: 'Client Name' },
            { title: 'Vendor Advances Given', sheet: 'Vendor Advances', name: 'Vendor Name' },
            { title: 'Borrowed Loans Outstanding', sheet: 'Loans Due', name: 'Lender' },
            { title: 'Loans Lent (Receivable)', sheet: 'Loans Lent', name: 'Borrower' },
        ];
        const workbook = XLSX.utils.book_new();
        sections.forEach(section => {
            const isClientDue = section.title === 'Client Due (Receivable)';
            const details = excelRows.filter(row => row[0] === section.title);
            const totalRow = excelRows.find(row => row[0].startsWith(`${section.title} `));
            const sheetRows = [
                [section.title],
                [],
                isClientDue
                    ? ['Client Name', 'Company Name', 'Client Due (BDT)', 'Client Advance (BDT)', 'Actual Receivable (BDT)']
                    : [section.name, 'Company Name', 'Balance (BDT)'],
                ...(details.length ? details.map(row => row.slice(1)) : [['No records', '', 0]]),
                isClientDue
                    ? ['TOTAL', '', totalClientDues, totalClientDueAdvances, '']
                    : ['TOTAL', '', Number(totalRow?.[3] || 0)],
            ];
            if (isClientDue) sheetRows.push(['ACTUAL RECEIVABLE', '', '', '', totalActualReceivable]);
            const worksheet = XLSX.utils.aoa_to_sheet(sheetRows);
            const lastDetailRow = Math.max(3, 2 + details.length);
            const lastColumn = isClientDue ? 'E' : 'C';
            worksheet['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: isClientDue ? 4 : 2 } }];
            worksheet['!cols'] = isClientDue
                ? [{ wch: 32 }, { wch: 32 }, { wch: 20 }, { wch: 22 }, { wch: 24 }]
                : [{ wch: 32 }, { wch: 32 }, { wch: 20 }];
            worksheet['!autofilter'] = { ref: `A3:${lastColumn}${lastDetailRow}` };
            worksheet['!rows'] = [{ hpt: 28 }, { hpt: 9 }, { hpt: 22 }];
            for (let row = 4; row <= sheetRows.length; row += 1) {
                (isClientDue ? ['C', 'D', 'E'] : ['C']).forEach(column => {
                    const amountCell = worksheet[`${column}${row}`];
                    if (amountCell && typeof amountCell.v === 'number') amountCell.z = '#,##0.00';
                });
            }
            const summaryRows = [sheetRows.findIndex(row => row[0] === 'TOTAL') + 1];
            if (isClientDue) summaryRows.push(sheetRows.length);
            summaryRows.forEach(rowNumber => {
                (isClientDue ? ['A', 'B', 'C', 'D', 'E'] : ['A', 'B', 'C']).forEach(column => {
                    const summaryCell = worksheet[`${column}${rowNumber}`];
                    if (summaryCell) summaryCell.s = { font: { bold: true } };
                });
            });
            XLSX.utils.book_append_sheet(workbook, worksheet, section.sheet);
        });
        const loanRows = [
            ['Borrowing and repayment summary'],
            ['Borrowed in selected period', Number(loansBorrowedInPeriod || 0)],
            ['Principal repaid in selected period', Number(loanPrincipalReturnedInPeriod || 0)],
            ['Interest paid in selected period', Number(loanInterestPaidInPeriod || 0)],
            ['Current outstanding loans', totalLoanDue],
            [],
            ['Lender', 'Borrowed', 'Principal returned', 'Balance due'],
            ...(loanPositions.length ? loanPositions.map(row => [row.name, Number(row.borrowed || 0), Number(row.returned || 0), Number(row.balance || 0)]) : [['No outstanding loans', 0, 0, 0]]),
        ];
        const loansSheet = XLSX.utils.aoa_to_sheet(loanRows);
        loansSheet['!cols'] = [{ wch: 32 }, { wch: 22 }, { wch: 22 }, { wch: 22 }];
        ['A5', 'B5'].forEach(cell => {
            if (loansSheet[cell]) loansSheet[cell].s = { font: { bold: true } };
        });
        XLSX.utils.book_append_sheet(workbook, loansSheet, 'Loan Activity');
        const lentLoanRows = [
            ['Lending and collection summary'],
            ['Lent in selected period', Number(loansLentInPeriod || 0)],
            ['Principal received in selected period', Number(loanPrincipalReceivedInPeriod || 0)],
            ['Interest received in selected period', Number(loanInterestReceivedInPeriod || 0)],
            ['Current outstanding receivables', totalLoanReceivable],
            [],
            ['Borrower', 'Amount lent', 'Principal received', 'Balance receivable'],
            ...(loanReceivables.length ? loanReceivables.map(row => [row.name, Number(row.lent || 0), Number(row.received || 0), Number(row.balance || 0)]) : [['No outstanding receivables', 0, 0, 0]]),
        ];
        const lentLoansSheet = XLSX.utils.aoa_to_sheet(lentLoanRows);
        lentLoansSheet['!cols'] = [{ wch: 32 }, { wch: 22 }, { wch: 22 }, { wch: 22 }];
        ['A5', 'B5'].forEach(cell => {
            if (lentLoansSheet[cell]) lentLoansSheet[cell].s = { font: { bold: true } };
        });
        XLSX.utils.book_append_sheet(workbook, lentLoansSheet, 'Loans Lent Activity');

        const projectHeaders = ['Project', 'Client', 'Start Date', 'Status', 'Budget (BDT)', 'Gross Bill (BDT)', 'Discount (BDT)', 'Net Bill (BDT)', 'Collected (BDT)', 'Client Due (BDT)', 'Project Expense (BDT)', 'Vendor Due (BDT)', 'Net Profit/Loss (BDT)', 'Margin %'];
        const projectRows = projectProfitLoss.map(project => [
            project.title || '—',
            project.company_name ? `${project.client_name} (${project.company_name})` : project.client_name || '—',
            project.start_date || '—',
            project.status || '—',
            Number(project.budget || 0),
            Number(project.gross_invoiced || 0),
            Number(project.discount || 0),
            Number(project.invoiced || 0),
            Number(project.collected || 0),
            Number(project.receivable || 0),
            Number(project.total_expense || 0),
            Number(project.due_expense || 0),
            Number(project.net_profit || 0),
            Number(project.margin || 0),
        ]);
        const projectSummaryRow = [
            'TOTAL',
            '',
            '',
            '',
            Number(projectProfitLossSummary.total_budget || 0),
            Number(projectProfitLossSummary.total_gross_invoiced || 0),
            Number(projectProfitLossSummary.total_discount || 0),
            Number(projectProfitLossSummary.total_invoiced || 0),
            Number(projectProfitLossSummary.total_collected || 0),
            Number(projectProfitLossSummary.total_receivable || 0),
            Number(projectProfitLossSummary.total_expense || 0),
            Number(projectProfitLossSummary.total_expense_due || 0),
            Number(projectProfitLossSummary.net_profit || 0),
            Number(projectProfitLossSummary.overall_margin || 0),
        ];
        const projectSheetRows = [
            ['Project-wise Profit & Loss'],
            [],
            projectHeaders,
            ...(projectRows.length ? projectRows : [['No project records', '', '', '', ...Array(10).fill(0)]]),
            projectSummaryRow,
        ];
        const projectSheet = XLSX.utils.aoa_to_sheet(projectSheetRows);
        projectSheet['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: projectHeaders.length - 1 } }];
        projectSheet['!cols'] = [
            { wch: 32 }, { wch: 32 }, { wch: 14 }, { wch: 16 },
            ...Array(9).fill({ wch: 20 }), { wch: 12 },
        ];
        projectSheet['!autofilter'] = { ref: `A3:N${Math.max(4, 3 + projectRows.length)}` };
        projectSheet['!rows'] = [{ hpt: 28 }, { hpt: 9 }, { hpt: 22 }];
        for (let row = 4; row <= projectSheetRows.length; row += 1) {
            for (const column of ['E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M']) {
                const amountCell = projectSheet[`${column}${row}`];
                if (amountCell && typeof amountCell.v === 'number') amountCell.z = '#,##0.00';
            }
            const marginCell = projectSheet[`N${row}`];
            if (marginCell && typeof marginCell.v === 'number') marginCell.z = '0.0"%"';
        }
        projectHeaders.forEach((_, index) => {
            const totalCell = projectSheet[`${XLSX.utils.encode_col(index)}${projectSheetRows.length}`];
            if (totalCell) totalCell.s = { font: { bold: true } };
        });
        XLSX.utils.book_append_sheet(workbook, projectSheet, 'Project P&L');

        const fileData = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
        saveAs(new Blob([fileData], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `master_summary_${new Date().toISOString().slice(0, 10)}.xlsx`);
    };

    return (
        <AdminLayout>
            <Head title="Master Executive Summary" />

            <div className="flex flex-col gap-6 w-full pb-12 mt-6 px-4 sm:px-6">
                {/* Header & Filter */}
                <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
                    <div>
                        <div className="inline-flex items-center gap-2 mb-1.5 px-3 py-1 rounded-full bg-indigo-50 border border-indigo-100 text-[10px] font-bold uppercase tracking-widest text-indigo-600 shadow-sm">
                            <i className="fa-solid fa-chart-pie"></i> Master Summary
                        </div>
                        <h1 className="text-2xl font-black text-gray-900 tracking-tight">Executive Dashboard</h1>
                        <p className="text-[13px] font-medium text-gray-500 mt-1">Overview of all balances, dues, advances and expenses.</p>
                    </div>

                    <div className="flex flex-wrap items-end gap-3">
                    <TableExportButtons onExcel={exportMasterSummary} showCopy={false} showCSV={false} showPDF={false} showPrint={false} />
                    <form onSubmit={applyFilter} className="flex flex-wrap items-center gap-3">
                        <div>
                            <label className="block text-[10px] font-bold uppercase tracking-widest text-gray-500 mb-1">Start Date</label>
                            <DateField value={startDate} onChange={e => setStartDate(e.target.value)} className="rounded-xl border-gray-300 text-sm focus:ring-indigo-500 focus:border-indigo-500 py-2 px-3 shadow-sm" />
                        </div>
                        <div>
                            <label className="block text-[10px] font-bold uppercase tracking-widest text-gray-500 mb-1">End Date</label>
                            <DateField value={endDate} onChange={e => setEndDate(e.target.value)} className="rounded-xl border-gray-300 text-sm focus:ring-indigo-500 focus:border-indigo-500 py-2 px-3 shadow-sm" />
                        </div>
                        <div className="self-end flex gap-2">
                            <button type="submit" className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-xl text-sm font-bold shadow-sm transition-colors">
                                Filter
                            </button>
                            {(startDate || endDate) && (
                                <button type="button" onClick={clearFilter} className="bg-gray-100 hover:bg-gray-200 text-gray-600 px-4 py-2 rounded-xl text-sm font-bold shadow-sm transition-colors">
                                    Clear
                                </button>
                            )}
                        </div>
                    </form>
                    </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    {/* LEFT COLUMN */}
                    <div className="lg:col-span-2 flex flex-col gap-6">

                        {/* 1. Account Balances */}
                        <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
                            <div className="px-6 py-4 border-b border-gray-100 bg-gray-50 flex justify-between items-center">
                                <h3 className="font-black text-gray-800 text-[15px]"><i className="fa-solid fa-building-columns text-indigo-500 mr-2"></i>Bank & Cash Balances</h3>
                                <span className="font-black text-indigo-700 text-[18px]"><Taka />{totalAccountBalance.toLocaleString('en-IN')}</span>
                            </div>
                            <div className="p-2">
                                <table className="w-full text-left text-sm">
                                    <tbody>
                                        {accounts.map(acc => (
                                            <tr key={acc.id} className="border-b border-gray-50 last:border-0 hover:bg-gray-50">
                                                <td className="px-4 py-3 font-semibold text-gray-700">{acc.name}</td>
                                                <td className="px-4 py-3 text-right font-bold text-gray-900 tabular-nums"><Taka className="text-[12px] opacity-50"/>{Number(acc.current_balance).toLocaleString('en-IN')}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            {/* 2. Client Receivables */}
                            <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
                                <div className="px-5 py-4 border-b border-gray-100 bg-emerald-50 flex justify-between items-center">
                                    <h3 className="font-black text-gray-800 text-[14px]"><i className="fa-solid fa-arrow-right-to-bracket text-emerald-500 mr-2"></i>Client Due (Receivable)</h3>
                                    <span className="font-black text-emerald-700 text-[16px]"><Taka />{totalClientDues.toLocaleString('en-IN')}</span>
                                </div>
                                <div className="flex justify-between items-center px-5 py-2.5 border-b border-emerald-100 bg-emerald-50/50">
                                    <span className="text-[12px] font-bold text-emerald-800">Actual Receivable (after advance adjustment)</span>
                                    <span className="text-[14px] font-black text-emerald-800 tabular-nums"><Taka />{totalActualReceivable.toLocaleString('en-IN')}</span>
                                </div>
                                <div className="p-2 max-h-[250px] overflow-y-auto">
                                    <table className="w-full text-left text-sm">
                                        <tbody>
                                            {clientDues.map(c => (
                                                <tr key={c.id} className="border-b border-gray-50 last:border-0 hover:bg-gray-50">
                                                    <td className="px-3 py-2.5 font-semibold text-gray-700"><div>{c.name}</div>{c.company_name && <div className="text-[10.5px] font-medium text-gray-400">{c.company_name}</div>}</td>
                                                    <td className="px-3 py-2.5 text-right font-bold text-gray-900 tabular-nums"><Taka className="text-[10px] opacity-50"/>{Number(c.due).toLocaleString('en-IN')}</td>
                                                </tr>
                                            ))}
                                            {clientDues.length === 0 && <tr><td colSpan="2" className="px-3 py-4 text-center text-gray-400 font-medium">No client dues</td></tr>}
                                        </tbody>
                                    </table>
                                </div>
                            </div>

                            {/* 3. Vendor Payables */}
                            <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
                                <div className="px-5 py-4 border-b border-gray-100 bg-rose-50 flex justify-between items-center">
                                    <h3 className="font-black text-gray-800 text-[14px]"><i className="fa-solid fa-arrow-right-from-bracket text-rose-500 mr-2"></i>Vendor Due (Payable)</h3>
                                    <span className="font-black text-rose-700 text-[16px]"><Taka />{totalVendorDues.toLocaleString('en-IN')}</span>
                                </div>
                                <div className="p-2 max-h-[250px] overflow-y-auto">
                                    <table className="w-full text-left text-sm">
                                        <tbody>
                                            {vendorDues.map(v => (
                                                <tr key={v.id} className="border-b border-gray-50 last:border-0 hover:bg-gray-50">
                                                    <td className="px-3 py-2.5 font-semibold text-gray-700 truncate max-w-[120px]">{v.name}</td>
                                                    <td className="px-3 py-2.5 text-right font-bold text-gray-900 tabular-nums"><Taka className="text-[10px] opacity-50"/>{Number(v.due).toLocaleString('en-IN')}</td>
                                                </tr>
                                            ))}
                                            {vendorDues.length === 0 && <tr><td colSpan="2" className="px-3 py-4 text-center text-gray-400 font-medium">No vendor dues</td></tr>}
                                        </tbody>
                                    </table>
                                </div>
                            </div>

                            {/* 4. Outstanding Borrowed Loans */}
                            <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
                                <div className="px-5 py-4 border-b border-gray-100 bg-amber-50 flex justify-between items-center">
                                    <h3 className="font-black text-gray-800 text-[14px]"><i className="fa-solid fa-hand-holding-dollar text-amber-600 mr-2"></i>Borrowed Loans Outstanding</h3>
                                    <span className="font-black text-amber-700 text-[16px]"><Taka />{totalLoanDue.toLocaleString('en-IN')}</span>
                                </div>
                                <div className="flex flex-wrap justify-between gap-2 border-b border-gray-100 bg-amber-50/40 px-4 py-2 text-[11px] font-semibold text-gray-600">
                                    <span>Borrowed in period: <b className="text-emerald-700"><Taka className="text-[9px]"/>{Number(loansBorrowedInPeriod).toLocaleString('en-IN')}</b></span>
                                    <span>Principal repaid: <b className="text-indigo-700"><Taka className="text-[9px]"/>{Number(loanPrincipalReturnedInPeriod).toLocaleString('en-IN')}</b></span>
                                    <span>Interest paid: <b className="text-violet-700"><Taka className="text-[9px]"/>{Number(loanInterestPaidInPeriod).toLocaleString('en-IN')}</b></span>
                                </div>
                                <div className="p-2 max-h-[250px] overflow-y-auto">
                                    <table className="w-full text-left text-sm">
                                        <tbody>
                                            {loanPositions.map(loan => (
                                                <tr key={loan.id} className="border-b border-gray-50 last:border-0 hover:bg-gray-50">
                                                    <td className="px-3 py-2.5 font-semibold text-gray-700">{loan.name}</td>
                                                    <td className="px-3 py-2.5 text-right font-bold text-gray-900 tabular-nums"><Taka className="text-[10px] opacity-50"/>{Number(loan.balance).toLocaleString('en-IN')}</td>
                                                </tr>
                                            ))}
                                            {loanPositions.length === 0 && <tr><td colSpan="2" className="px-3 py-4 text-center text-gray-400 font-medium">No outstanding loans</td></tr>}
                                        </tbody>
                                    </table>
                                </div>
                            </div>

                            {/* 5. Loans Lent */}
                            <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
                                <div className="px-5 py-4 border-b border-gray-100 bg-indigo-50 flex justify-between items-center">
                                    <h3 className="font-black text-gray-800 text-[14px]"><i className="fa-solid fa-hand-holding-dollar text-indigo-600 mr-2"></i>Loans Lent (Receivable)</h3>
                                    <span className="font-black text-indigo-700 text-[16px]"><Taka />{totalLoanReceivable.toLocaleString('en-IN')}</span>
                                </div>
                                <div className="flex flex-wrap justify-between gap-2 border-b border-gray-100 bg-indigo-50/40 px-4 py-2 text-[11px] font-semibold text-gray-600">
                                    <span>Lent in period: <b className="text-indigo-700"><Taka className="text-[9px]"/>{Number(loansLentInPeriod).toLocaleString('en-IN')}</b></span>
                                    <span>Principal received: <b className="text-emerald-700"><Taka className="text-[9px]"/>{Number(loanPrincipalReceivedInPeriod).toLocaleString('en-IN')}</b></span>
                                    <span>Interest received: <b className="text-violet-700"><Taka className="text-[9px]"/>{Number(loanInterestReceivedInPeriod).toLocaleString('en-IN')}</b></span>
                                </div>
                                <div className="p-2 max-h-[250px] overflow-y-auto">
                                    <table className="w-full text-left text-sm">
                                        <tbody>
                                            {loanReceivables.map(loan => (
                                                <tr key={loan.id} className="border-b border-gray-50 last:border-0 hover:bg-gray-50">
                                                    <td className="px-3 py-2.5 font-semibold text-gray-700">{loan.name}</td>
                                                    <td className="px-3 py-2.5 text-right font-bold text-gray-900 tabular-nums"><Taka className="text-[10px] opacity-50"/>{Number(loan.balance).toLocaleString('en-IN')}</td>
                                                </tr>
                                            ))}
                                            {loanReceivables.length === 0 && <tr><td colSpan="2" className="px-3 py-4 text-center text-gray-400 font-medium">No outstanding lent loans</td></tr>}
                                        </tbody>
                                    </table>
                                </div>
                            </div>

                            {/* 6. Staff Advances */}
                            <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden md:col-span-2">
                                <div className="px-5 py-4 border-b border-gray-100 bg-blue-50 flex justify-between items-center">
                                    <h3 className="font-black text-gray-800 text-[14px]"><i className="fa-solid fa-user-tie text-blue-500 mr-2"></i>Staff Advances Given</h3>
                                    <span className="font-black text-blue-700 text-[16px]"><Taka />{totalStaffAdvances.toLocaleString('en-IN')}</span>
                                </div>
                                <div className="p-2 max-h-[250px] overflow-y-auto">
                                    <table className="w-full text-left text-sm">
                                        <tbody>
                                            {staffAdvances.map((s, idx) => (
                                                <tr key={idx} className="border-b border-gray-50 last:border-0 hover:bg-gray-50">
                                                    <td className="px-3 py-2.5 font-semibold text-gray-700">{s.name}</td>
                                                    <td className="px-3 py-2.5 text-right font-bold text-gray-900 tabular-nums"><Taka className="text-[10px] opacity-50"/>{Number(s.balance).toLocaleString('en-IN')}</td>
                                                </tr>
                                            ))}
                                            {staffAdvances.length === 0 && <tr><td colSpan="2" className="px-3 py-4 text-center text-gray-400 font-medium">No staff advances</td></tr>}
                                        </tbody>
                                    </table>
                                </div>
                            </div>

                            {/* 5. Client Advances */}
                            <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
                                <div className="px-5 py-4 border-b border-gray-100 bg-gray-50 flex justify-between items-center">
                                    <h3 className="font-black text-gray-800 text-[13px]"><i className="fa-solid fa-hand-holding-dollar text-gray-500 mr-2"></i>Client Advances Recv.</h3>
                                    <span className="font-black text-gray-700 text-[15px]"><Taka />{totalClientAdvances.toLocaleString('en-IN')}</span>
                                </div>
                                <div className="p-2 max-h-[200px] overflow-y-auto">
                                    <table className="w-full text-left text-[13px]">
                                        <tbody>
                                            {clientAdvances.map((c, idx) => (
                                                <tr key={idx} className="border-b border-gray-50 last:border-0 hover:bg-gray-50">
                                                    <td className="px-3 py-2 font-semibold text-gray-600"><div>{c.name}</div>{c.company_name && <div className="text-[10px] font-medium text-gray-400">{c.company_name}</div>}</td>
                                                    <td className="px-3 py-2 text-right font-bold text-gray-800 tabular-nums"><Taka className="text-[10px] opacity-50"/>{Number(c.balance).toLocaleString('en-IN')}</td>
                                                </tr>
                                            ))}
                                            {clientAdvances.length === 0 && <tr><td colSpan="2" className="px-3 py-4 text-center text-gray-400 font-medium">None</td></tr>}
                                        </tbody>
                                    </table>
                                </div>
                            </div>

                            {/* 6. Vendor Advances */}
                            <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
                                <div className="px-5 py-4 border-b border-gray-100 bg-gray-50 flex justify-between items-center">
                                    <h3 className="font-black text-gray-800 text-[13px]"><i className="fa-solid fa-wallet text-gray-500 mr-2"></i>Vendor Advances Given</h3>
                                    <span className="font-black text-gray-700 text-[15px]"><Taka />{totalVendorAdvances.toLocaleString('en-IN')}</span>
                                </div>
                                <div className="p-2 max-h-[200px] overflow-y-auto">
                                    <table className="w-full text-left text-[13px]">
                                        <tbody>
                                            {vendorAdvances.map((v, idx) => (
                                                <tr key={idx} className="border-b border-gray-50 last:border-0 hover:bg-gray-50">
                                                    <td className="px-3 py-2 font-semibold text-gray-600 truncate max-w-[120px]">{v.name}</td>
                                                    <td className="px-3 py-2 text-right font-bold text-gray-800 tabular-nums"><Taka className="text-[10px] opacity-50"/>{Number(v.balance).toLocaleString('en-IN')}</td>
                                                </tr>
                                            ))}
                                            {vendorAdvances.length === 0 && <tr><td colSpan="2" className="px-3 py-4 text-center text-gray-400 font-medium">None</td></tr>}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* RIGHT COLUMN (P&L Items) */}
                    <div className="flex flex-col gap-5">
                        <div className="bg-gray-900 rounded-2xl shadow-xl border border-gray-700 p-6 text-white sticky top-24">
                            <h3 className="text-[12px] font-extrabold text-gray-400 uppercase tracking-widest mb-6 border-b border-gray-700 pb-3">
                                <i className="fa-solid fa-calendar-days mr-2"></i>
                                {startDate || endDate ? `Period: ${startDate || 'Start'} to ${endDate || 'End'}` : 'All Time Activity'}
                            </h3>

                            <div className="space-y-6">
                                <div>
                                    <p className="text-[13px] font-bold text-gray-400 mb-1">Project Value (Invoiced)</p>
                                    <div className="text-[24px] font-black text-emerald-400 tabular-nums"><Taka className="text-[16px]"/>{Number(projectValueTotal).toLocaleString('en-IN')}</div>
                                    {Number(projectDiscountTotal) > 0 && <div className="mt-1 text-[11px] font-bold text-amber-300">Discount given: <Taka className="text-[10px]"/>{Number(projectDiscountTotal).toLocaleString('en-IN')}</div>}
                                </div>

                                <div>
                                    <p className="text-[13px] font-bold text-gray-400 mb-1">Project Expenses</p>
                                    <div className="text-[24px] font-black text-rose-400 tabular-nums"><Taka className="text-[16px]"/>{Number(projectExpensesTotal).toLocaleString('en-IN')}</div>
                                </div>

                                <div className="pt-4 border-t border-gray-800">
                                    <p className="text-[13px] font-bold text-gray-400 mb-1">Sample Expenses</p>
                                    <div className="text-[20px] font-black text-emerald-400 tabular-nums"><Taka className="text-[14px]"/>{Number(sampleExpensesTotal || 0).toLocaleString('en-IN')}</div>
                                </div>

                                <div>
                                    <p className="text-[13px] font-bold text-gray-400 mb-1">Office Expenses</p>
                                    <div className="text-[20px] font-black text-amber-400 tabular-nums"><Taka className="text-[14px]"/>{Number(officeExpensesTotal).toLocaleString('en-IN')}</div>
                                </div>

                                <div>
                                    <p className="text-[13px] font-bold text-gray-400 mb-1">Payroll (Salary)</p>
                                    <div className="text-[20px] font-black text-orange-400 tabular-nums"><Taka className="text-[14px]"/>{Number(payrollTotal).toLocaleString('en-IN')}</div>
                                </div>
                                <div className="border-t border-gray-800 pt-4">
                                    <p className="text-[13px] font-bold text-gray-400 mb-1">Shop Sales</p>
                                    <div className="text-[20px] font-black text-emerald-400 tabular-nums"><Taka className="text-[14px]"/>{Number(shopSummary.sales || 0).toLocaleString('en-IN')}</div>
                                </div>
                                <div>
                                    <p className="text-[13px] font-bold text-gray-400 mb-1">Shop Cost of Goods Sold</p>
                                    <div className="text-[20px] font-black text-rose-400 tabular-nums"><Taka className="text-[14px]"/>{Number(shopSummary.cogs || 0).toLocaleString('en-IN')}</div>
                                </div>
                                <div>
                                    <p className="text-[13px] font-bold text-gray-400 mb-1">Shop Operating + Damage Costs</p>
                                    <div className="text-[20px] font-black text-amber-400 tabular-nums"><Taka className="text-[14px]"/>{(Number(shopSummary.shop_expenses || 0)+Number(shopSummary.damage_loss || 0)).toLocaleString('en-IN')}</div>
                                </div>
                                <div>
                                    <p className="text-[13px] font-bold text-gray-400 mb-1">Shop Net Profit / Loss</p>
                                    <div className={`text-[20px] font-black tabular-nums ${Number(shopSummary.net_profit)>=0?'text-emerald-400':'text-rose-400'}`}><Taka className="text-[14px]"/>{Number(shopSummary.net_profit || 0).toLocaleString('en-IN')}</div>
                                </div>
                                <div>
                                    <p className="text-[13px] font-bold text-gray-400 mb-1">Current Shop Stock Value</p>
                                    <div className="text-[20px] font-black text-indigo-300 tabular-nums"><Taka className="text-[14px]"/>{Number(shopSummary.stock_value || 0).toLocaleString('en-IN')}</div>
                                </div>
                                <div>
                                    <p className="text-[13px] font-bold text-gray-400 mb-1">Raw Material Stock</p>
                                    <div className="text-[20px] font-black text-amber-300 tabular-nums"><Taka className="text-[14px]"/>{Number(shopSummary.raw_material_stock_value || 0).toLocaleString('en-IN')}</div>
                                </div>
                                <div>
                                    <p className="text-[13px] font-bold text-gray-400 mb-1">Made Product Stock</p>
                                    <div className="text-[20px] font-black text-emerald-300 tabular-nums"><Taka className="text-[14px]"/>{Number(shopSummary.manufactured_stock_value || 0).toLocaleString('en-IN')}</div>
                                </div>
                                <div>
                                    <p className="text-[13px] font-bold text-gray-400 mb-1">Bought for Resale Stock</p>
                                    <div className="text-[20px] font-black text-sky-300 tabular-nums"><Taka className="text-[14px]"/>{Number(shopSummary.resale_stock_value || 0).toLocaleString('en-IN')}</div>
                                </div>
                                <div>
                                    <p className="text-[13px] font-bold text-gray-400 mb-1">Shop Customer Due</p>
                                    <div className="text-[20px] font-black text-amber-300 tabular-nums"><Taka className="text-[14px]"/>{Number(shopSummary.sales_due || 0).toLocaleString('en-IN')}</div>
                                </div>
                                <div>
                                    <p className="text-[13px] font-bold text-gray-400 mb-1">Shop Supplier Due</p>
                                    <div className="text-[20px] font-black text-rose-300 tabular-nums"><Taka className="text-[14px]"/>{Number(shopSummary.purchase_due || 0).toLocaleString('en-IN')}</div>
                                </div>
                            </div>
                        </div>
                    </div>

                </div>
            </div>
        </AdminLayout>
    );
}

