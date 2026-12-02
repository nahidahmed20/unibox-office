import React, { useState, useEffect, useRef } from 'react';
import AdminLayout from '@/Layouts/AdminLayout';
import { Head, router, Link, usePage } from '@inertiajs/react';
import Swal from 'sweetalert2';
import Select from '@/Components/PortalSelect';
import TableExportButtons from '@/Components/TableExportButtons';
import sanitizeHtml from '@/Utils/sanitizeHtml';
import CustomSelect from '@/Components/CustomSelect';

/* ---------- Design tokens & Helpers ---------- */
const fmt = (n) => Number(n || 0).toLocaleString('en-IN');
const getInvoicePaidAmount = (invoice) => {
    if (invoice.paid_amount !== undefined) return Number(invoice.paid_amount || 0);
    const payments = invoice.payments || [];
    const paymentTotal = invoice.payments_sum_amount ?? payments.reduce((sum, payment) => sum + Number(payment.amount || 0), 0);
    const advancePaymentTotal = payments
        .filter((payment) => payment.method === 'Client Advance')
        .reduce((sum, payment) => sum + Number(payment.amount || 0), 0);
    const legacyAdvance = invoice.legacy_advance_used !== undefined
        ? Number(invoice.legacy_advance_used || 0)
        : Math.max(Number(invoice.advance_used || 0) - advancePaymentTotal, 0);
    return Number(paymentTotal || 0) + legacyAdvance;
};
const getInvoiceDueAmount = (invoice) => Math.max(Number(invoice.grand_total || 0) - getInvoicePaidAmount(invoice), 0);
const inputClass = "w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-[13.5px] font-bold text-slate-800 outline-none transition-all hover:border-slate-300 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 shadow-sm";

const STATUS = {
    paid: { label: 'Paid', dot: 'bg-emerald-500', pill: 'bg-emerald-50 text-emerald-600 border-emerald-200' },
    unpaid: { label: 'Unpaid', dot: 'bg-slate-400', pill: 'bg-slate-50 text-slate-600 border-slate-200' },
    partially_paid: { label: 'Partially paid', dot: 'bg-amber-500', pill: 'bg-amber-50 text-amber-700 border-amber-200' },
    overdue: { label: 'Overdue', dot: 'bg-rose-500', pill: 'bg-rose-50 text-rose-600 border-rose-200' },
};
const getStatus = (s) => STATUS[s] || { label: s, dot: 'bg-slate-400', pill: 'bg-slate-50 text-slate-700 border-slate-200' };
const STATUS_OPTIONS = Object.entries(STATUS).map(([value, v]) => ({ value, label: v.label }));

const Taka = ({ className = "text-[14px]" }) => (
    <span style={{ fontFamily: 'Arial, sans-serif', fontStyle: 'normal', fontWeight: 'bold' }} className={`mr-0.5 opacity-80 ${className}`}>৳</span>
);

const StatusPill = ({ status, className = "" }) => {
    const s = getStatus(status);
    return (
        <span className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-widest shadow-sm ${s.pill} ${className}`}>
            <span className={`h-1.5 w-1.5 rounded-full shadow-inner border border-black/10 ${s.dot}`}></span>{s.label}
        </span>
    );
};

// 🟢 Premium High Contrast Select Styles
const selectStyles = {
    control: (base, state) => ({
        ...base, minHeight: '44px', borderRadius: '0.75rem',
        borderColor: state.isFocused ? '#6366f1' : '#e2e8f0', // slate-200
        boxShadow: state.isFocused ? '0 0 0 4px rgba(99, 102, 241, 0.1)' : '0 1px 2px 0 rgba(0, 0, 0, 0.05)',
        backgroundColor: '#FFFFFF', fontSize: '13.5px', fontWeight: '600', cursor: 'pointer',
        transition: 'all 0.2s ease',
        '&:hover': { borderColor: state.isFocused ? '#6366f1' : '#cbd5e1' }
    }),
    placeholder: (base) => ({ ...base, color: '#94a3b8', fontWeight: '600' }),
    singleValue: (base) => ({ ...base, color: '#1e293b', fontWeight: '700' }),
    menu: (base) => ({ ...base, fontSize: '13.5px', borderRadius: '0.75rem', padding: '4px', boxShadow: '0 10px 25px -5px rgba(0,0,0,0.1)', border: '1px solid #e2e8f0' }),
    menuPortal: base => ({ ...base, zIndex: 9999 }),
    option: (base, state) => ({
        ...base, borderRadius: '0.5rem',
        backgroundColor: state.isSelected ? '#4f46e5' : state.isFocused ? '#eef2ff' : 'transparent',
        color: state.isSelected ? '#fff' : '#334155', cursor: 'pointer', fontWeight: state.isSelected ? 800 : 600
    })
};

export default function Index({ invoices = { data: [], links: [] }, clients = [], years = [], totals = {}, uninvoicedProjects = [], filters = {} }) {
    const { auth } = usePage().props;
    const isSuperAdmin = auth?.roles?.includes('Super Admin') || auth?.roles?.includes('super-admin');
    const permissions = auth?.permissions || [];
    const hasPermission = (permission) => isSuperAdmin || permissions.includes(permission);

    // Filters state
    const [invoiceNumber, setInvoiceNumber] = useState(filters.invoice_number || "");
    const [clientId, setClientId] = useState(filters.client_id || "");
    const [status, setStatus] = useState(filters.status || "");
    const [projectName, setProjectName] = useState(filters.project_name || "");
    const [year, setYear] = useState(filters.year || "");
    const [dateFrom, setDateFrom] = useState(filters.date_from || "");
    const [dateTo, setDateTo] = useState(filters.date_to || "");

    const [perPage, setPerPage] = useState(() => {
        const raw = new URLSearchParams(window.location.search).get("per_page");
        return raw === "all" ? "all" : (raw ? Number(raw) : 25);
    });

    const isFirstRender = useRef(true);

    const [showViewModal, setShowViewModal] = useState(false);
    const [selectedInvoice, setSelectedInvoice] = useState(null);
    const [expandedProjects, setExpandedProjects] = useState([]);

    const toggleProjectExpand = (invoiceId) => {
        setExpandedProjects(prev =>
            prev.includes(invoiceId) ? prev.filter(id => id !== invoiceId) : [...prev, invoiceId]
        );
    };

    const applyFilters = (overrides = {}) => {
        router.get(
            route("admin.invoices.index"),
            {
                per_page: overrides.per_page ?? perPage,
                invoice_number: overrides.invoice_number ?? invoiceNumber,
                client_id: overrides.client_id ?? clientId,
                status: overrides.status ?? status,
                project_name: overrides.project_name ?? projectName,
                year: overrides.year ?? year,
                date_from: overrides.date_from ?? dateFrom,
                date_to: overrides.date_to ?? dateTo,
                page: 1,
            },
            { preserveState: true, replace: true, preserveScroll: true }
        );
    };

    useEffect(() => {
        if (isFirstRender.current) { isFirstRender.current = false; return; }
        const delay = setTimeout(() => applyFilters(), 400);
        return () => clearTimeout(delay);
    }, [invoiceNumber, projectName, dateFrom, dateTo]);

    const handleFilterChange = (field, value) => {
        if (field === 'per_page') setPerPage(value);
        if (field === 'client_id') setClientId(value);
        if (field === 'status') setStatus(value);
        if (field === 'year') setYear(value);
        if (field === 'date_from') setDateFrom(value);
        if (field === 'date_to') setDateTo(value);
        applyFilters({ [field]: value });
    };

    const clearAllFilters = () => {
        setInvoiceNumber(""); setClientId(""); setStatus(""); setProjectName(""); setYear(""); setDateFrom(""); setDateTo(""); setPerPage(25);
        router.get(route("admin.invoices.index"), { per_page: 25 }, { preserveState: true, replace: true });
    };

    const handleCopy = () => {
        if (!invoices.data.length) return Swal.fire("Empty!", "No data to copy", "warning");
        const header = "SL\tINV #\tClient\tDate\tGrand Total\tDiscount\tPaid\tDue\tStatus\n";
        const text = invoices.data.map((inv, idx) => {
            const paid = getInvoicePaidAmount(inv);
            const due = getInvoiceDueAmount(inv);
            return `${idx + 1}\t${inv.invoice_number}\t${inv.client?.company_name || inv.client?.name}\t${inv.invoice_date}\t${inv.grand_total}\t${inv.discount || 0}\t${paid}\t${due}\t${inv.status}`;
        }).join("\n");
        navigator.clipboard.writeText(header + text);
        Swal.fire({ icon: "success", title: "Copied!", timer: 1200, showConfirmButton: false, toast: true, position: 'top-end' });
    };

    const handleExportCSV = () => {
        if (!invoices.data.length) return Swal.fire("Empty!", "No data to export", "warning");
        const headers = ["SL,INV #,Client,Date,Grand Total,Discount,Paid,Due,Status\n"];
        const rows = invoices.data.map((inv, idx) => {
            const paid = getInvoicePaidAmount(inv);
            const due = getInvoiceDueAmount(inv);
            return `"${idx + 1}","${inv.invoice_number}","${inv.client?.company_name || inv.client?.name}","${inv.invoice_date}","${inv.grand_total}","${inv.discount || 0}","${paid}","${due}","${inv.status}"`;
        });
        const blob = new Blob([headers + rows.join("\n")], { type: "text/csv;charset=utf-8;" });
        const link = document.createElement("a");
        link.href = URL.createObjectURL(blob);
        link.setAttribute("download", `Invoices_${new Date().toISOString().slice(0,10)}.csv`);
        link.click();
    };

    const handlePrint = () => { window.print(); };

    const handleDelete = (id) => {
        Swal.fire({ title: 'Delete Invoice?', text: 'This will also restore any applied advance back to the client!', icon: 'warning', showCancelButton: true, confirmButtonColor: '#ef4444', cancelButtonColor: '#64748b', confirmButtonText: 'Yes, Delete' }).then((res) => {
            if (res.isConfirmed) router.delete(route('admin.invoices.destroy', id), { preserveScroll: true, onSuccess: () => Swal.fire({ icon: "success", title: "Deleted & Refunded!", timer: 1500, showConfirmButton: false }) });
        });
    };

        const handleApplyAdvance = (inv, amount) => {
        Swal.fire({
            title: 'Adjust Advance to Invoice?',
            text: `Are you sure you want to apply ৳${fmt(amount)} from client's advance to Invoice #${inv.invoice_number}? This will record the adjustment payment immediately.`,
            icon: 'question',
            showCancelButton: true,
            confirmButtonColor: '#7c3aed',
            cancelButtonColor: '#64748b',
            confirmButtonText: 'Yes, Apply Advance'
        }).then((res) => {
            if (res.isConfirmed) {
                router.post(route('admin.invoices.apply-advance', inv.id), {}, {
                    preserveScroll: true,
                    onSuccess: () => {
                        setShowViewModal(false);
                    }
                });
            }
        });
    };

    const openViewModal = (inv) => { setSelectedInvoice(inv); setShowViewModal(true); };

    const invList = invoices.data || [];
    const selectedInvoiceDue = selectedInvoice ? getInvoiceDueAmount(selectedInvoice) : 0;
    const advanceToApply = selectedInvoice
        ? Math.min(selectedInvoiceDue, Number(selectedInvoice.client?.available_advance || 0))
        : 0;
    const invoiceExportTotals = invList.reduce((sum, invoice) => {
        sum.grandTotal += Number(invoice.grand_total || 0);
        sum.discount += Number(invoice.discount || 0);
        sum.paid += getInvoicePaidAmount(invoice);
        sum.due += getInvoiceDueAmount(invoice);
        return sum;
    }, { grandTotal: 0, discount: 0, paid: 0, due: 0 });
    const invoiceExcelData = invList.map((inv, idx) => {
        const paid = getInvoicePaidAmount(inv);
        const due = getInvoiceDueAmount(inv);
        return {
            "SL": idx + 1,
            "Invoice #": inv.invoice_number,
            "Client": inv.client?.company_name || inv.client?.name || '',
            "Date": inv.invoice_date,
            "Grand Total (৳)": Number(inv.grand_total || 0),
            "Discount (৳)": Number(inv.discount || 0),
            "Paid (৳)": paid,
            "Due (৳)": due,
            "Status": (inv.status || '').toUpperCase()
        };
    });
    if (invList.length) {
        invoiceExcelData.push({
            "SL": "",
            "Invoice #": "TOTAL",
            "Client": `Total of ${invList.length} exported invoices`,
            "Date": "",
            "Grand Total (৳)": invoiceExportTotals.grandTotal,
            "Discount (৳)": invoiceExportTotals.discount,
            "Paid (৳)": invoiceExportTotals.paid,
            "Due (৳)": invoiceExportTotals.due,
            "Status": ""
        });
    }
    const clientOptions = clients.map(c => ({ value: c.id, label: `${c.name} ${c.company_name ? `(${c.company_name})` : ''}` }));
    const yearOptions = years.map(y => ({ value: String(y), label: String(y) }));

    const hasFilters = invoiceNumber || clientId || status || projectName || year || dateFrom || dateTo || perPage !== 25;
    const portal = { menuPortalTarget: typeof document !== 'undefined' ? document.body : null, styles: selectStyles };

    return (
        <AdminLayout>
            <Head title="Invoices & Billing" />

            <style dangerouslySetInnerHTML={{__html: `
                .custom-table-scroll::-webkit-scrollbar { height: 6px; width: 6px; }
                .custom-table-scroll::-webkit-scrollbar-track { background: transparent; }
                .custom-table-scroll::-webkit-scrollbar-thumb { background: #cbd5e1; border-radius: 10px; }
                .custom-table-scroll::-webkit-scrollbar-thumb:hover { background: #94a3b8; }
                @keyframes modalIn { from { opacity: 0; transform: translateY(8px) scale(.985); } to { opacity: 1; transform: none; } }
                @media print { body * { visibility: hidden; } .no-print { display: none !important; } #printable-area, #printable-area * { visibility: visible; } #printable-area { position: absolute; left: 0; top: 0; width: 100%; } }
            `}} />

            <div className="mx-auto mt-4 flex max-w-[1600px] flex-col gap-6 pb-12 animate-fade-in-up">

                {/* Page Header */}
                <div className="relative flex flex-col gap-5 overflow-hidden rounded-2xl border border-indigo-100 bg-gradient-to-br from-white via-white to-indigo-50/70 px-5 py-5 shadow-sm sm:px-7 sm:py-6 md:flex-row md:items-center md:justify-between">
                    <div className="pointer-events-none absolute -right-10 -top-16 h-48 w-48 rounded-full bg-indigo-100/60 blur-3xl"></div>
                    <div className="relative flex items-start gap-4">
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow-lg shadow-indigo-600/20">
                            <i className="fa-solid fa-file-invoice-dollar text-[19px]"></i>
                        </div>
                        <div>
                            <div className="mb-1.5 text-[10px] font-black uppercase tracking-[0.18em] text-indigo-600">Billing &amp; finances</div>
                            <h1 className="text-[27px] font-black leading-none tracking-tight text-slate-900 sm:text-[32px]">Invoices</h1>
                            <p className="mt-2 max-w-lg text-[13.5px] font-medium leading-relaxed text-slate-500">Track what you have billed, what has been paid, and what is still due.</p>
                        </div>
                    </div>
                    {hasPermission('create_invoice') && (
                        <Link href={route('admin.invoices.create')} className="relative inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-[13.5px] font-extrabold text-white shadow-md shadow-indigo-600/20 transition-all hover:-translate-y-0.5 hover:bg-indigo-700 hover:shadow-lg sm:w-fit">
                            <i className="fa-solid fa-plus text-[12px]"></i> Create invoice
                        </Link>
                    )}
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                    <div className="group relative flex min-w-0 items-center gap-4 overflow-hidden rounded-2xl border border-blue-100 bg-white px-5 py-5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-md">
                        <div className="absolute inset-y-0 left-0 w-1 bg-blue-500"></div>
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 transition-colors group-hover:bg-blue-100">
                            <i className="fa-solid fa-file-invoice-dollar text-[19px]"></i>
                        </div>
                        <div className="min-w-0">
                            <p className="text-[10.5px] font-extrabold uppercase tracking-[0.14em] text-slate-500">Total billed</p>
                            <h3 className="mt-1 flex items-center text-[25px] font-black leading-none tracking-tight text-slate-900 tabular-nums">
                                <Taka className="mr-1 text-[16px] text-blue-500" />{fmt(totals.grand_total)}
                            </h3>
                        </div>
                    </div>

                    <div className="group relative flex min-w-0 items-center gap-4 overflow-hidden rounded-2xl border border-amber-100 bg-white px-5 py-5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-amber-200 hover:shadow-md">
                        <div className="absolute inset-y-0 left-0 w-1 bg-amber-500"></div>
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600"><i className="fa-solid fa-tag text-[19px]"></i></div>
                        <div className="min-w-0"><p className="text-[10.5px] font-extrabold uppercase tracking-[0.14em] text-slate-500">Discount given</p><h3 className="mt-1 flex items-center text-[25px] font-black leading-none tracking-tight text-slate-900 tabular-nums"><Taka className="mr-1 text-[16px] text-amber-500" />{fmt(totals.discount)}</h3></div>
                    </div>

                    <div className="group relative flex min-w-0 items-center gap-4 overflow-hidden rounded-2xl border border-emerald-100 bg-white px-5 py-5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-emerald-200 hover:shadow-md">
                        <div className="absolute inset-y-0 left-0 w-1 bg-emerald-500"></div>
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 transition-colors group-hover:bg-emerald-100">
                            <i className="fa-solid fa-hand-holding-dollar text-[19px]"></i>
                        </div>
                        <div className="min-w-0">
                            <p className="text-[10.5px] font-extrabold uppercase tracking-[0.14em] text-slate-500">Total paid</p>
                            <h3 className="mt-1 flex items-center text-[25px] font-black leading-none tracking-tight text-slate-900 tabular-nums">
                                <Taka className="mr-1 text-[16px] text-emerald-500" />{fmt(totals.paid_amount)}
                            </h3>
                        </div>
                    </div>

                    <div className="group relative flex min-w-0 items-center gap-4 overflow-hidden rounded-2xl border border-rose-100 bg-white px-5 py-5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-rose-200 hover:shadow-md sm:col-span-2 xl:col-span-1">
                        <div className="absolute inset-y-0 left-0 w-1 bg-rose-500"></div>
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600 transition-colors group-hover:bg-rose-100">
                            <i className="fa-solid fa-scale-unbalanced text-[19px]"></i>
                        </div>
                        <div className="min-w-0">
                            <p className="text-[10.5px] font-extrabold uppercase tracking-[0.14em] text-slate-500">Total due</p>
                            <h3 className="mt-1 flex items-center text-[25px] font-black leading-none tracking-tight text-slate-900 tabular-nums">
                                <Taka className="mr-1 text-[16px] text-rose-500" />{fmt(totals.due_amount)}
                            </h3>
                        </div>
                    </div>
                </div>

                {/* 🟢 Pending billing */}
                {uninvoicedProjects.length > 0 && hasPermission('create_invoice') && (
                    <section className="no-print overflow-hidden rounded-2xl border border-amber-200 bg-white shadow-sm">
                        <div className="flex flex-wrap items-center gap-3 border-b border-amber-100 bg-gradient-to-r from-amber-50 to-white px-5 py-4 sm:px-6">
                            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-200 bg-white text-[14px] text-amber-600 shadow-sm"><i className="fa-solid fa-stopwatch"></i></span>
                            <div>
                                <h2 className="text-[15px] font-black leading-tight text-slate-900">Ready to bill</h2>
                                <p className="mt-0.5 text-[12px] font-medium text-slate-500">Projects without an invoice yet</p>
                            </div>
                            <span className="ml-auto rounded-full border border-amber-200 bg-amber-100 px-3 py-1 text-[11px] font-black text-amber-800">{uninvoicedProjects.length} {uninvoicedProjects.length === 1 ? 'project' : 'projects'}</span>
                        </div>
                        <div className="custom-table-scroll flex snap-x gap-3 overflow-x-auto bg-amber-50/30 px-5 py-4 sm:px-6">
                            {uninvoicedProjects.map((project) => (
                                <div key={project.id} className="flex w-[320px] shrink-0 snap-start items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-amber-300 hover:shadow-md">
                                    <div className="min-w-0 flex-1">
                                        <h3 className="truncate text-[15px] font-bold text-slate-800 mb-1" title={project.title}>{project.title}</h3>
                                        <p className="truncate text-[12.5px] font-medium text-slate-500 mb-2" title={project.client?.company_name || project.client?.name}>
                                            <i className="fa-regular fa-building mr-1.5 text-slate-400"></i>{project.client?.company_name || project.client?.name}
                                        </p>
                                        <p className="text-[15px] font-black tabular-nums text-emerald-600 flex items-center"><Taka className="text-[13px] mr-1" />{fmt(project.budget)}</p>
                                    </div>
                                    <Link
                                        href={route('admin.invoices.create', { client_id: project.client_id, project_id: project.id })}
                                        className="shrink-0 rounded-xl bg-amber-500 px-4 py-2 text-[13px] font-bold text-white transition hover:bg-amber-600 shadow-sm hover:shadow active:scale-95"
                                        title="Create invoice for this project"
                                    >
                                        Bill now
                                    </Link>
                                </div>
                            ))}
                        </div>
                    </section>
                )}

                {/* Directory */}
                <section id="printable-area" className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">

                    {/* Toolbar */}
                    <div className="no-print flex flex-col gap-4 border-b border-slate-100 bg-white px-5 py-4 sm:px-6 md:flex-row md:items-center md:justify-between">
                        <div className="flex items-center gap-3">
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                                <i className="fa-solid fa-list-check text-[15px]"></i>
                            </div>
                            <div>
                                <div className="flex flex-wrap items-center gap-2">
                                    <h2 className="text-[16px] font-black text-slate-900">Invoice directory</h2>
                                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-extrabold text-slate-600">{invoices.total || 0} total</span>
                                </div>
                                <p className="mt-0.5 text-[12px] font-medium text-slate-500">Search, filter, and manage your invoices</p>
                            </div>
                        </div>
                        <TableExportButtons
                            headers={['INV #', 'Client', 'Invoice Date', 'Grand Total (৳)', 'Discount (৳)', 'Paid (৳)', 'Due (৳)', 'Status']}
                            rows={(invoices.data || []).map(inv => {
                                const paid = getInvoicePaidAmount(inv);
                                const due = getInvoiceDueAmount(inv);
                                return [
                                    inv.invoice_number,
                                    inv.client?.company_name || inv.client?.name || '',
                                    inv.invoice_date,
                                    Number(inv.grand_total || 0).toFixed(2),
                                    Number(inv.discount || 0).toFixed(2),
                                    paid.toFixed(2),
                                    due.toFixed(2),
                                    (inv.status || '').toUpperCase()
                                ];
                            })}
                            data={invoiceExcelData}
                            filename="Invoices"
                            title="Invoices Directory Report"
                            tableId="printable-table"
                        />
                    </div>

                    {/* 🟢 High Contrast Filters */}
                    <div className="border-b border-slate-100 bg-slate-50/70 px-5 py-4 sm:px-6">
                        <div className="mb-3 flex items-center gap-2">
                            <i className="fa-solid fa-sliders text-[12px] text-indigo-500"></i>
                            <span className="text-[11px] font-extrabold uppercase tracking-[0.13em] text-slate-600">Find invoices</span>
                            <span className="text-[11px] font-medium text-slate-400">Search by invoice, project, client or status</span>
                        </div>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">

                        <div className="relative">
                            <i className="fa-solid fa-magnifying-glass absolute left-4 top-1/2 -translate-y-1/2 text-[13px] text-slate-400"></i>
                            <input type="text" placeholder="Search Invoice..." value={invoiceNumber} onChange={(e) => setInvoiceNumber(e.target.value)} className={`${inputClass} pl-10`} />
                        </div>

                        <div className="relative">
                            <i className="fa-solid fa-briefcase absolute left-4 top-1/2 -translate-y-1/2 text-[13px] text-slate-400"></i>
                            <input type="text" placeholder="Project name" value={projectName} onChange={(e) => setProjectName(e.target.value)} className={`${inputClass} pl-10`} />
                        </div>

                        <div className="z-20">
                            <Select
                                options={clientOptions}
                                value={clientOptions.find(opt => String(opt.value) === String(clientId)) || null}
                                onChange={(selected) => handleFilterChange('client_id', selected ? selected.value : '')}
                                placeholder="Select Client..." isSearchable isClearable {...portal}
                            />
                        </div>

                        <div className="z-20">
                            <Select
                                options={STATUS_OPTIONS}
                                value={STATUS_OPTIONS.find(opt => String(opt.value) === String(status)) || null}
                                onChange={(selected) => handleFilterChange('status', selected ? selected.value : '')}
                                placeholder="Select Status..." isClearable {...portal}
                            />
                        </div>
                        </div>
                    </div>

                    <div className="flex flex-col gap-3 border-b border-slate-100 bg-white px-5 py-4 sm:px-6 lg:flex-row lg:items-center">

                        {/* Show Rows Dropdown */}
                        <div className="relative w-full sm:w-[140px]">
                            <CustomSelect value={perPage} onChange={(e) => handleFilterChange('per_page', e.target.value === "all" ? "all" : Number(e.target.value))}
                                className="appearance-none w-full bg-white border border-slate-200 rounded-xl pl-4 pr-9 py-2.5 text-[13.5px] font-bold text-slate-700 outline-none transition-all focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 shadow-sm cursor-pointer"
                            >
                                <option value={10}>10 Rows</option>
                                <option value={25}>25 Rows</option>
                                <option value={50}>50 Rows</option>
                                <option value={100}>100 Rows</option>
                                <option value="all">All Rows</option>
                            </CustomSelect>
                        </div>

                        {/* Year Select */}
                        <div className="relative w-full sm:w-[140px]">
                            <CustomSelect
                                value={year}
                                onChange={(e) => handleFilterChange('year', e.target.value)}
                                className="appearance-none w-full bg-white border border-slate-200 rounded-xl pl-4 pr-9 py-2.5 text-[13.5px] font-bold text-slate-700 outline-none transition-all focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 shadow-sm cursor-pointer"
                            >
                                <option value="">All Years</option>
                                {yearOptions.map(opt => (
                                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                                ))}
                            </CustomSelect>
                        </div>

                        <span className="hidden h-8 border-l border-slate-200 lg:block"></span>

                        {/* Date Range Picker */}
                        <div className="flex w-full items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-2 shadow-sm transition-all focus-within:border-indigo-500 focus-within:bg-white focus-within:ring-4 focus-within:ring-indigo-500/10 sm:w-auto">
                            <input
                                type="date" value={dateFrom} onChange={(e) => handleFilterChange('date_from', e.target.value)}
                                className="border-none bg-transparent px-2 py-2.5 text-[13px] font-semibold text-slate-700 outline-none focus:ring-0 cursor-pointer w-full"
                            />
                            <span className="text-slate-300 font-bold">-</span>
                            <input
                                type="date" value={dateTo} onChange={(e) => handleFilterChange('date_to', e.target.value)}
                                className="border-none bg-transparent px-2 py-2.5 text-[13px] font-semibold text-slate-700 outline-none focus:ring-0 cursor-pointer w-full"
                            />
                        </div>

                        {/* Reset Filters */}
                        {hasFilters && (
                            <button onClick={clearAllFilters} className="inline-flex h-[42px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-rose-200 bg-white px-4 text-[12.5px] font-bold text-rose-600 shadow-sm transition-colors hover:border-rose-300 hover:bg-rose-50 active:scale-95 sm:ml-auto">
                                <i className="fa-solid fa-rotate-left"></i> Reset Filters
                            </button>
                        )}
                    </div>

                    {/* Table */}
                    <div className="custom-table-scroll overflow-x-auto pb-2 min-h-[400px]">
                        <table className="w-full min-w-[1100px] whitespace-nowrap border-collapse text-left">
                            <thead className="bg-white/90 backdrop-blur-md border-b-2 border-slate-200 text-[11.5px] font-extrabold uppercase tracking-widest text-slate-500 sticky top-0 z-10">
                                <tr>
                                    <th className="px-6 py-4 w-14 text-center">SL</th>
                                    <th className="px-6 py-4">Invoice Info</th>
                                    <th className="px-6 py-4 w-[25%]">Client & Projects</th>
                                    <th className="px-6 py-4 text-right">Total Billed</th>
                                    <th className="px-6 py-4 text-right text-amber-700">Discount</th>
                                    <th className="px-6 py-4 text-right">Paid</th>
                                    <th className="px-6 py-4 text-right">Due</th>
                                    <th className="px-6 py-4 text-center">Status</th>
                                    <th className="px-6 py-4 no-print text-center w-36">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 text-[14px] text-slate-700">
                                {invList.length > 0 ? invList.map((inv, index) => {
                                    const totalPaid = getInvoicePaidAmount(inv);
                                    const dueAmount = getInvoiceDueAmount(inv);
                                    const projectItems = inv.items?.filter(item => item.project);
                                    const expanded = expandedProjects.includes(inv.id);
                                    const chip = "flex w-max max-w-[250px] items-center gap-1.5 truncate rounded-lg bg-white border border-slate-200 shadow-sm px-2.5 py-1 text-[12px] font-bold text-slate-600";

                                    return (
                                        <tr key={inv.id} className="transition-colors hover:bg-slate-50/80 group">
                                            <td className="px-6 py-4 text-center font-medium text-slate-400 tabular-nums">{invoices.from ? invoices.from + index : index + 1}</td>

                                            <td className="px-6 py-4">
                                                <div className="text-[14.5px] font-bold text-indigo-600">{inv.invoice_number}</div>
                                                <div className="mt-0.5 flex items-center gap-1.5 text-[12px] font-medium text-slate-500">
                                                    <i className="fa-regular fa-calendar"></i>{inv.invoice_date}
                                                </div>
                                            </td>

                                            <td className="px-6 py-4">
                                                <div className="flex items-start gap-3">
                                                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-100 bg-slate-50 text-[13px] font-black uppercase text-slate-500 group-hover:bg-white transition-colors shadow-sm">
                                                        {(inv.client?.company_name || inv.client?.name || '?').charAt(0)}
                                                    </span>
                                                    <div>
                                                        <div className="font-bold text-[14px] text-slate-800 mb-1.5">{inv.client?.company_name || inv.client?.name || 'Unknown client'}</div>
                                                        {projectItems && projectItems.length > 0 ? (
                                                            <div className="flex flex-col gap-1.5">
                                                                {(expanded ? projectItems : projectItems.slice(0, 1)).map((p, idx) => (
                                                                    <div key={idx} className={chip} title={p.project.title}>
                                                                        <i className="fa-solid fa-layer-group text-indigo-400"></i>{p.project.title}
                                                                    </div>
                                                                ))}
                                                                {projectItems.length > 1 && (
                                                                    <button onClick={() => toggleProjectExpand(inv.id)} className="text-left text-[11px] font-bold uppercase tracking-wider text-indigo-500 hover:text-indigo-700 mt-1 w-fit">
                                                                        {expanded ? "Show Less" : `+ ${projectItems.length - 1} More`}
                                                                    </button>
                                                                )}
                                                            </div>
                                                        ) : (
                                                            <div className="mt-1 flex items-center gap-1.5 text-[12px] font-medium text-slate-400 italic"><i className="fa-solid fa-receipt"></i> General billing</div>
                                                        )}
                                                    </div>
                                                </div>
                                            </td>

                                            <td className="px-6 py-4 text-right group-hover:bg-slate-50/50 transition-colors">
                                                <span className="text-[14.5px] font-semibold tabular-nums text-slate-800 flex items-center justify-end"><Taka className="text-[12px] mr-1 text-slate-400"/>{fmt(inv.grand_total)}</span>
                                            </td>

                                            <td className="px-6 py-4 text-right tabular-nums font-bold text-amber-700">{Number(inv.discount || 0) > 0 ? <><Taka className="text-[12px]" />{fmt(inv.discount)}</> : <span className="text-slate-300">-</span>}</td>

                                            <td className="px-6 py-4 text-right bg-slate-50/30 group-hover:bg-slate-50/80 transition-colors border-l border-slate-50">
                                                {totalPaid > 0 ? (
                                                    <span className="text-[14.5px] font-bold tabular-nums text-emerald-600 flex items-center justify-end"><Taka className="text-[12px] mr-1 opacity-70"/>{fmt(totalPaid)}</span>
                                                ) : <span className="text-slate-300 font-bold">-</span>}
                                            </td>

                                            <td className="px-6 py-4 text-right bg-slate-50/30 group-hover:bg-slate-50/80 transition-colors border-x border-slate-50">
                                                {dueAmount > 0 ? (
                                                    <div className="flex flex-col items-end">
                                                        <span className="text-[15px] font-black tabular-nums text-rose-600 flex items-center justify-end"><Taka className="text-[12px] mr-1 opacity-80"/>{fmt(dueAmount)}</span>
                                                        {Number(inv.client?.available_advance || 0) > 0 && (
                                                            <span className="mt-1 inline-flex items-center gap-1 rounded-md bg-purple-50 border border-purple-200/80 px-1.5 py-0.5 text-[10.5px] font-bold text-purple-700" title={`Client has ৳${fmt(inv.client.available_advance)} advance in hand`}>
                                                                <i className="fa-solid fa-wallet text-[9px] text-purple-500"></i>
                                                                Adv: ৳{fmt(inv.client.available_advance)} (Net: ৳{fmt(Math.max(0, dueAmount - Number(inv.client.available_advance)))})
                                                            </span>
                                                        )}
                                                    </div>
                                                ) : <span className="text-slate-300 font-bold">-</span>}
                                            </td>

                                            <td className="px-6 py-4 text-center"><StatusPill status={inv.status} /></td>

                                            <td className="no-print px-6 py-4 text-center">
                                                <div className="flex items-center justify-center gap-1.5  transition-opacity duration-200">
                                                    {hasPermission('view_invoices') && (
                                                        <button onClick={() => openViewModal(inv)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-transparent bg-transparent text-slate-400 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-600 hover:shadow-sm" title="View details">
                                                            <i className="fa-regular fa-eye text-[14px]"></i>
                                                        </button>
                                                    )}
                                                    <a href={route('admin.invoices.print', inv.id)} target="_blank" className="flex h-8 w-8 items-center justify-center rounded-lg border border-transparent bg-transparent text-slate-400 transition hover:border-violet-200 hover:bg-violet-50 hover:text-violet-600 hover:shadow-sm" title="Print invoice">
                                                        <i className="fa-solid fa-print text-[14px]"></i>
                                                    </a>
                                                    {hasPermission('edit_invoice') && (
                                                        <Link href={route('admin.invoices.edit', inv.id)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-transparent bg-transparent text-slate-400 transition hover:border-amber-200 hover:bg-amber-50 hover:text-amber-600 hover:shadow-sm" title="Edit">
                                                            <i className="fa-regular fa-pen-to-square text-[14px]"></i>
                                                        </Link>
                                                    )}
                                                    {hasPermission('delete_invoice') && (
                                                        <button onClick={() => handleDelete(inv.id)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-transparent bg-transparent text-slate-400 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 hover:shadow-sm" title="Delete">
                                                            <i className="fa-regular fa-trash-can text-[14px]"></i>
                                                        </button>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                }) : (
                                    <tr>
                                        <td colSpan="8" className="px-6 py-28 text-center">
                                            <div className="flex flex-col items-center">
                                                <span className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-50 border border-slate-100 text-2xl text-slate-300"><i className="fa-solid fa-file-invoice-dollar"></i></span>
                                                <p className="text-[16px] font-bold text-slate-700">No invoices match these filters</p>
                                                <p className="mt-1 text-[13.5px] font-medium text-slate-500">Clear a filter or create a new invoice to get started.</p>
                                            </div>
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>

                    {/* Pagination */}
                    {invoices.links && invoices.links.length > 3 && (
                        <div className="no-print flex flex-col items-center justify-between gap-4 border-t border-slate-100 bg-white px-6 py-4 sm:flex-row">
                            <p className="text-[13.5px] font-medium text-slate-500">
                                Showing <b className="text-slate-800 font-bold">{invoices.from || 0}</b> to <b className="text-slate-800 font-bold">{invoices.to || 0}</b> of <b className="text-slate-800 font-bold">{invoices.total || 0}</b> invoices
                            </p>
                            <div className="flex flex-wrap items-center gap-1.5">
                                {invoices.links.map((link, index) => (
                                    <Link key={index} href={link.url || "#"} className={`flex min-w-[34px] items-center justify-center rounded-lg px-3 py-1.5 text-[13px] font-bold transition-all ${link.active ? 'bg-indigo-600 text-white shadow-md shadow-indigo-500/20' : link.url ? 'border border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50' : 'pointer-events-none bg-transparent text-slate-300'}`} preserveState>
                                        {link.label.includes("Previous") ? <i className="fa-solid fa-chevron-left text-[11px]"></i> : link.label.includes("Next") ? <i className="fa-solid fa-chevron-right text-[11px]"></i> : link.label.replace("&laquo;", "").replace("&raquo;", "")}
                                    </Link>
                                ))}
                            </div>
                        </div>
                    )}
                </section>
            </div>

            {/* 🟢 Premium Invoice View Modal */}
            {showViewModal && selectedInvoice && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-slate-900/60 p-4 backdrop-blur-sm sm:p-6 transition-opacity duration-300" onClick={() => setShowViewModal(false)}>
                    <div onClick={(e) => e.stopPropagation()} className="flex max-h-[95vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-700/30 bg-white shadow-2xl animate-[scaleIn_0.2s_ease-out]">

                        {/* Top bar (Dark Mode Letterhead) */}
                        <div className="no-print relative flex shrink-0 items-center justify-between border-b border-slate-800 bg-slate-900 px-8 py-5 overflow-hidden">
                            <span className="absolute -right-6 -top-10 text-[160px] leading-none font-mono text-white/[0.02] select-none pointer-events-none">৳</span>
                            <div className="absolute right-0 top-0 h-32 w-32 rounded-full bg-white/5 blur-2xl -translate-y-10 translate-x-10"></div>

                            <div className="flex items-center gap-4 relative z-10">
                                <StatusPill status={selectedInvoice.status} className="!border-white/10 !bg-white/5 !text-white !shadow-none" />
                                <span className="text-[16px] font-bold text-slate-400 uppercase tracking-widest">Invoice <span className="text-white ml-1 font-black">{selectedInvoice.invoice_number}</span></span>
                            </div>
                            <div className="flex items-center gap-3 relative z-20">
                                <a href={route('admin.invoices.print', selectedInvoice.id)} target="_blank" className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-5 py-2 text-[13px] font-bold text-white transition-colors shadow-sm active:scale-95">
                                    <i className="fa-solid fa-print text-indigo-200"></i> Print / PDF
                                </a>
                                <button onClick={() => setShowViewModal(false)} className="flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-white/5 text-white transition hover:bg-rose-500 hover:border-rose-500 shadow-sm" aria-label="Close">
                                    <i className="fa-solid fa-xmark text-lg"></i>
                                </button>
                            </div>
                        </div>

                        {/* Body */}
                        <div className="custom-table-scroll flex flex-col gap-8 overflow-y-auto p-6 sm:p-8 bg-slate-50/50">

                            {/* Header Info */}
                            <div className="flex flex-col justify-between gap-6 pb-8 sm:flex-row sm:items-start bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
                                <div>
                                    <p className="text-[12px] font-bold uppercase tracking-widest text-slate-400 mb-1">Invoice</p>
                                    <p className="text-[34px] font-black leading-none tracking-tight text-slate-800">{selectedInvoice.invoice_number}</p>
                                    <p className="mt-3 text-[12.5px] font-medium text-slate-500 bg-slate-50 px-3 py-1.5 rounded-lg w-fit border border-slate-100 shadow-sm">Reference: INV-REF-{selectedInvoice.id}</p>
                                </div>
                                <div className="flex gap-8 sm:text-right">
                                    <div>
                                        <p className="text-[11.5px] font-bold uppercase tracking-widest text-slate-400 mb-1.5">Issued</p>
                                        <p className="text-[15px] font-bold text-slate-800">{selectedInvoice.invoice_date}</p>
                                    </div>
                                    <div>
                                        <p className="text-[11.5px] font-bold uppercase tracking-widest text-rose-400 mb-1.5">Due Date</p>
                                        <p className="text-[15px] font-bold text-rose-600">{selectedInvoice.due_date}</p>
                                    </div>
                                </div>
                            </div>

                            {/* Client Box */}
                            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                                <p className="text-[11.5px] font-bold uppercase tracking-widest text-slate-400 mb-2"><i className="fa-regular fa-building mr-1.5"></i> Billed to</p>
                                <h3 className="text-[20px] font-bold text-slate-800 mb-1">{selectedInvoice.client?.company_name || selectedInvoice.client?.name || "N/A"}</h3>
                                {selectedInvoice.client?.company_name && <p className="text-[14px] font-medium text-slate-500 mb-1.5">Attn: {selectedInvoice.client?.name}</p>}
                                {selectedInvoice.client?.phone && <p className="text-[13.5px] font-medium text-slate-500"><i className="fa-solid fa-phone mr-1.5 text-[11px] opacity-70"></i>{selectedInvoice.client?.phone}</p>}
                            </div>

                            {/* Items */}
                            <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                                <div className="px-6 py-4 border-b border-slate-100 bg-slate-50">
                                    <h4 className="text-[13.5px] font-bold text-slate-800 uppercase tracking-widest"><i className="fa-solid fa-boxes-stacked mr-1.5 text-slate-400"></i> Items</h4>
                                </div>
                                <div className="overflow-x-auto">
                                    <table className="w-full min-w-[520px] text-left text-sm border-collapse">
                                        <thead className="border-b-2 border-slate-100 bg-white text-[12px] font-bold text-slate-400 uppercase tracking-widest">
                                            <tr>
                                                <th className="px-6 py-3.5">Service Details</th>
                                                <th className="px-6 py-3.5 text-center w-24">Qty</th>
                                                <th className="px-6 py-3.5 text-right w-32">Unit Price</th>
                                                <th className="px-6 py-3.5 text-right w-36">Total</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100 bg-white">
                                            {selectedInvoice.items?.map((item, idx) => (
                                                <tr key={idx} className="hover:bg-slate-50/50 transition-colors">
                                                    <td className="px-6 py-4">
                                                        <strong className="block text-[14.5px] font-bold text-slate-800 mb-1">{item.item_name}</strong>
                                                        {item.project && (
                                                            <span className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-50 border border-indigo-100 px-2.5 py-0.5 text-[11.5px] font-medium text-indigo-600 mb-1.5">
                                                                <i className="fa-solid fa-layer-group text-[10px]"></i>{item.project.title}
                                                            </span>
                                                        )}
                                                        {item.description && item.description !== '<p><br></p>' && (
                                                            <div className="html-content-view text-[13px] font-medium leading-relaxed text-slate-500 mt-1" dangerouslySetInnerHTML={{ __html: sanitizeHtml(item.description) }}></div>
                                                        )}
                                                    </td>
                                                    <td className="px-6 py-4 text-center font-bold text-slate-600 tabular-nums bg-slate-50/30">
                                                        <span>{item.quantity}</span>
                                                        {item.unit_type && item.unit_type !== 'none' && (
                                                            <span className="block text-[11px] font-medium text-slate-400">
                                                                {item.unit_type === 'piece' ? 'Pcs' :
                                                                 item.unit_type === 'set' ? 'Set' :
                                                                 item.unit_type === 'box' ? 'Box' :
                                                                 item.unit_type === 'trip' ? 'Trip' :
                                                                 item.unit_type === 'delivery' ? 'Delivery' :
                                                                 item.unit_type === 'lot' ? 'Lot' :
                                                                 item.unit_type === 'service' ? 'Service' :
                                                                 item.unit_type === 'sqft' ? 'SqFt' :
                                                                 item.unit_type === 'kg' ? 'Kg' : item.unit_type}
                                                            </span>
                                                        )}
                                                    </td>
                                                    <td className="px-6 py-4 text-right font-medium text-slate-600 tabular-nums"><Taka className="text-[12px] text-slate-400 mr-0.5"/>{fmt(item.unit_price)}</td>
                                                    <td className="px-6 py-4 text-right font-bold text-slate-800 tabular-nums"><Taka className="text-[12px] text-slate-400 mr-0.5"/>{fmt(item.total)}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>

                            {/* Totals Section */}
                            <div className="flex justify-end">
                                <div className="w-full overflow-hidden rounded-2xl bg-slate-900 text-white shadow-xl sm:w-[400px] border border-slate-800 relative">
                                    <span className="absolute -right-4 -top-10 text-[160px] leading-none font-mono text-white/[0.03] select-none pointer-events-none">৳</span>
                                    <div className="flex flex-col gap-3 px-6 py-6 text-[14px] relative z-10">
                                        <div className="flex justify-between items-center text-slate-400 font-medium"><span>Subtotal</span><span className="tabular-nums text-white font-bold"><Taka className="text-[12px] text-slate-500 mr-0.5"/>{fmt(selectedInvoice.sub_total)}</span></div>
                                        {Number(selectedInvoice.tax) > 0 && (
                                            <div className="flex justify-between items-center text-slate-400 font-medium"><span>Tax / VAT</span><span className="text-white font-bold">{selectedInvoice.tax}%</span></div>
                                        )}
                                        {Number(selectedInvoice.discount) > 0 && (
                                            <div className="flex justify-between items-center text-slate-400 font-medium"><span>Discount</span><span className="tabular-nums text-rose-400 font-bold">– <Taka className="text-[12px] text-rose-500/50 mr-0.5"/>{fmt(selectedInvoice.discount)}</span></div>
                                        )}
                                    </div>
                                    <div className="flex items-end justify-between border-t border-dashed border-white/10 bg-white/[0.02] px-6 py-5 relative z-10">
                                        <span className="text-[13.5px] font-bold uppercase tracking-widest text-slate-400">Grand total</span>
                                        <span className="text-[30px] font-black leading-none tabular-nums"><Taka className="text-[20px] text-indigo-400 mr-1" />{fmt(selectedInvoice.grand_total)}</span>
                                    </div>
                                    {Number(selectedInvoice.advance_used) > 0 && (
                                        <div className="flex justify-between items-center border-t border-white/10 px-6 py-4 text-[13.5px] font-bold text-emerald-400 bg-emerald-900/20 relative z-10">
                                            <span>Advance applied</span><span className="tabular-nums">– <Taka className="text-[12px] text-emerald-600 mr-0.5"/>{fmt(selectedInvoice.advance_used)}</span>
                                        </div>
                                    )}

                                    <div className="flex items-center justify-between border-t border-white/10 px-6 py-5 bg-white/[0.04] relative z-10">
                                        <span className="text-[14px] font-bold uppercase tracking-widest text-rose-400">Invoice Due</span>
                                        <span className="text-[24px] font-black tabular-nums text-rose-400"><Taka className="text-[16px] text-rose-500/70 mr-1" />{fmt(selectedInvoiceDue)}</span>
                                    </div>
                                    {advanceToApply > 0 && (
                                        <>
                                            <div className="flex justify-between items-center border-t border-white/10 px-6 py-3 text-[13px] font-bold text-purple-300 bg-purple-900/30 relative z-10">
                                                <span className="flex items-center gap-1.5"><i className="fa-solid fa-wallet text-purple-400"></i> Client Advance In-Hand</span>
                                                <span className="tabular-nums">৳{fmt(selectedInvoice.client.available_advance)}</span>
                                            </div>
                                            <div className="flex items-center justify-between border-t border-white/10 px-6 py-4 bg-rose-950/40 relative z-10">
                                                <div>
                                                    <span className="text-[13px] font-black uppercase tracking-wider text-rose-400">Actual Net Due</span>
                                                    <span className="block text-[10.5px] text-slate-400 font-medium">After deducting available advance</span>
                                                </div>
                                                <span className="text-[24px] font-black tabular-nums text-rose-300">
                                                    <Taka className="text-[16px] mr-1" />
                                                    {fmt(Math.max(0, selectedInvoiceDue - Number(selectedInvoice.client.available_advance)))}
                                                </span>
                                            </div>
                                            <div className="border-t border-white/10 p-4 bg-white/[0.02]">
                                                <button
                                                    type="button"
                                                    onClick={() => handleApplyAdvance(selectedInvoice, advanceToApply)}
                                                    className="w-full bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-extrabold py-3 px-4 rounded-xl text-[13px] flex items-center justify-center gap-2 shadow-md hover:shadow-lg transition-all active:scale-98"
                                                >
                                                    <i className="fa-solid fa-bolt-lightning text-amber-300"></i>
                                                    <span>Adjust ৳{fmt(advanceToApply)} from Client Advance Now</span>
                                                </button>
                                            </div>
                                        </>
                                    )}
                                </div>
                            </div>

                            {/* Payments */}
                            {selectedInvoice.payments && selectedInvoice.payments.length > 0 && (
                                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-6 sm:p-8 shadow-sm">
                                    <h4 className="mb-4 flex items-center gap-2.5 text-[15px] font-bold text-emerald-800 uppercase tracking-widest"><i className="fa-solid fa-clock-rotate-left text-emerald-500"></i> Payments received</h4>
                                    <div className="flex flex-col gap-3">
                                        {selectedInvoice.payments.map((payment, i) => (
                                            <div key={i} className="flex items-center justify-between rounded-xl border border-emerald-100 bg-white px-5 py-4 shadow-sm">
                                                <div>
                                                    <div className="flex items-center gap-2.5">
                                                        <span className="text-[14px] font-bold text-slate-800"><i className="fa-regular fa-calendar-check text-[13px] text-slate-400 mr-1.5"></i>{payment.payment_date}</span>
                                                        <span className="rounded-md bg-emerald-50 border border-emerald-100 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-emerald-600">{payment.method}</span>
                                                    </div>
                                                    {payment.note && <p className="mt-1.5 text-[12.5px] font-medium text-slate-500"><i className="fa-solid fa-quote-left text-[10px] text-slate-300 mr-1.5"></i>{payment.note}</p>}
                                                </div>
                                                <span className="text-[18px] font-bold tabular-nums text-emerald-600"><Taka className="text-[13px] text-emerald-500/50 mr-0.5"/>{fmt(payment.amount)}</span>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {/* Notes */}
                            {selectedInvoice.notes && selectedInvoice.notes !== '<p><br></p>' && (
                                <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
                                    <h4 className="mb-4 flex items-center gap-2.5 text-[14px] font-bold uppercase tracking-widest text-slate-700 border-b border-slate-100 pb-3"><i className="fa-solid fa-file-contract text-indigo-500"></i> Terms and notes</h4>
                                    <div className="html-content-view text-[13.5px] font-medium leading-relaxed text-slate-600 bg-slate-50/50 p-5 rounded-xl border border-slate-100" dangerouslySetInnerHTML={{ __html: sanitizeHtml(selectedInvoice.notes) }}></div>
                                </div>
                            )}
                        </div>

                        <div className="no-print flex shrink-0 justify-end border-t border-slate-200 bg-white px-8 py-5">
                            <button onClick={() => setShowViewModal(false)} className="rounded-xl border border-slate-200 bg-white px-8 py-2.5 text-[14px] font-bold text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 shadow-sm active:scale-95">
                                Close Window
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </AdminLayout>
    );
}
