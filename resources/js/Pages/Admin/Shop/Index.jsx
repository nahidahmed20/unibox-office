import React, { useEffect, useMemo, useState } from 'react';
import AdminLayout from '@/Layouts/AdminLayout';
import { Head, router, useForm } from '@inertiajs/react';
import Select from '@/Components/PortalSelect';
import CustomSelect from '@/Components/CustomSelect';
import AccountAllocationFields from '@/Components/AccountAllocationFields';
import DefaultAccountField from '@/Components/DefaultAccountField';
import Swal from 'sweetalert2';
import axios from 'axios';

const money = value => `৳${Number(value || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const today = new Date().toISOString().slice(0, 10);
const input = 'w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-800 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100';
const label = 'mb-1.5 block text-[11px] font-extrabold uppercase tracking-wide text-slate-500';

function Field({ title, children }) { return <label className="block"><span className={label}>{title}</span>{children}</label>; }
function Card({ title, children, action }) { return <section className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div style={{ order: -2 }} className="mb-4 flex items-center justify-between"><h2 className="font-extrabold text-slate-800">{title}</h2>{action}</div>{children}</section>; }
function DetailSection({ title, children }) { return <section className="rounded-2xl border border-slate-200 bg-white p-4"><h4 className="mb-3 text-sm font-black text-slate-800">{title}</h4>{children}</section>; }
function Submit({ processing, children }) { return <button disabled={processing} className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-extrabold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-50">{processing ? 'Saving…' : children}</button>; }
function Pagination({ total, page, perPage, onChange, onPerPageChange }) {
    const pageSize = perPage === 'all' ? Math.max(total, 1) : Number(perPage) || 10;
    const pages = Math.max(1, Math.ceil(total / pageSize));
    const current = Math.min(page, pages);
    const from = total ? (current - 1) * pageSize + 1 : 0;
    const to = Math.min(current * pageSize, total);
    return <div style={{ order: -1 }} className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-xs font-semibold text-slate-500"><div className="flex flex-wrap items-center gap-2"><span>Show</span><CustomSelect value={perPage} onChange={e=>onPerPageChange(e.target.value)} className="w-[105px]"><option value="10">10</option><option value="25">25</option><option value="100">100</option><option value="500">500</option><option value="1000">1000</option><option value="all">All</option></CustomSelect><span>Showing {from}–{to} of {total}</span></div>{pages > 1 && <div className="flex items-center gap-2"><button type="button" disabled={current <= 1} onClick={() => onChange(current - 1)} className="rounded-lg border px-3 py-1.5 disabled:opacity-40">Previous</button><span>Page {current} / {pages}</span><button type="button" disabled={current >= pages} onClick={() => onChange(current + 1)} className="rounded-lg border px-3 py-1.5 disabled:opacity-40">Next</button></div>}</div>;
}

export default function Index({ products = [], documents = [], expenses = [], accounts = [], vendors: initialVendors = [], advanceUsers = [], employees = [], lowStock = [], movements = [], productProfit = [], productions = [], summary = {}, filters = {} }) {
    const [tab, setTab] = useState('overview');
    const [vendors, setVendors] = useState(initialVendors);
    const [editingProduct, setEditingProduct] = useState(null);
    const [editingPurchase, setEditingPurchase] = useState(null);
    const [showingPurchase, setShowingPurchase] = useState(null);
    const [showQuickVendorModal, setShowQuickVendorModal] = useState(false);
    const [quickVendor, setQuickVendor] = useState({ name: '', company_name: '', phone: '', address: '' });
    const [quickVendorErrors, setQuickVendorErrors] = useState({});
    const [savingQuickVendor, setSavingQuickVendor] = useState(false);
    const [showingProduct, setShowingProduct] = useState(false);
    const [productDetails, setProductDetails] = useState(null);
    const [loadingProductDetails, setLoadingProductDetails] = useState(false);
    const [listPages, setListPages] = useState({});
    const [perPage, setPerPage] = useState('10');
    const [dateRange, setDateRange] = useState({ from: filters.from || today.slice(0, 7) + '-01', to: filters.to || today });
    const productOptions = useMemo(() => products.filter(p => p.is_active).map(p => ({
        ...p,
        optionLabel: `${p.name} · ${p.product_type === 'raw_material' ? 'Raw material' : p.product_type === 'manufactured' ? 'Made in shop' : 'Bought for resale'} · Stock ${p.stock_quantity} ${p.unit}`,
    })), [products]);
    const product = useForm({ name: '', category: '', product_type: 'resale', unit: 'pcs', cost_price: '', selling_price: '', stock_quantity: '0', reorder_level: '0' });
    const [items, setItems] = useState([{ product_id: '', quantity: 1, unit_price: '', line_total: '', price_mode: 'unit', purchase_unit: '', conversion_factor: '1' }]);
    const purchase = useForm({ reference: '', party_name: '', vendor_id: '', advance_user_id: '', staff_advance_amount: '0', vendor_advance_amount: '0', document_date: today, discount: '0', conveyance_cost: '0', other_cost: '0', paid_amount: '0', account_id: '', account_payments: [{ account_id: '', amount: '' }], notes: '', items: [] });
    const sale = useForm({ reference: '', party_name: '', document_date: today, discount: '0', conveyance_cost: '0', other_cost: '0', paid_amount: '0', account_id: '', notes: '', items: [] });
    const adjustment = useForm({ product_id: '', kind: 'damage', quantity: '', reason: '', movement_date: today });
    const production = useForm({ product_id: '', reference: '', production_date: today, quantity_produced: '', labor_cost: '0', packaging_cost: '0', conveyance_cost: '0', other_cost: '0', account_id: '', account_payments: [{ account_id: '', amount: '' }], notes: '', materials: [] });
    const [materials, setMaterials] = useState([{ product_id: '', quantity: '' }]);
    const [laborRows, setLaborRows] = useState([{ employee_profile_id: '', amount: '' }]);
    const [purchasePaymentMode, setPurchasePaymentMode] = useState('full');
    const expense = useForm({ category: '', description: '', amount: '', expense_date: today, account_id: '', account_payments: [{ account_id: '', amount: '' }], advance_user_id: '', staff_advance_amount: '0', vendor_id: '', vendor_advance_amount: '0' });
    const [docPayment, setDocPayment] = useState(null);
    const payment = useForm({ amount: '', account_id: '', account_payments: [{ account_id: '', amount: '' }], advance_user_id: '', staff_advance_amount: '0', vendor_advance_amount: '0', date: today });
    const [productSearch, setProductSearch] = useState('');
    useEffect(() => setVendors(initialVendors), [initialVendors]);
    const allErrors = { ...product.errors, ...purchase.errors, ...sale.errors, ...adjustment.errors, ...expense.errors, ...payment.errors, ...production.errors };
    const clearAllErrors = () => [product, purchase, sale, adjustment, expense, payment, production].forEach(form => form.clearErrors());
    const itemLineTotal = (row, kind = tab) => kind === 'purchase' && row.line_total !== '' && row.line_total != null
        ? Number(row.line_total || 0)
        : Number(row.quantity || 0) * Number(row.unit_price || 0);
    const draftSubtotal = items.reduce((sum, row) => sum + itemLineTotal(row), 0);
    const purchaseTotal = Math.max(0, draftSubtotal - Number(purchase.data.discount || 0) + Number(purchase.data.conveyance_cost || 0) + Number(purchase.data.other_cost || 0));
    const purchasePaidNow = purchasePaymentMode === 'full' ? purchaseTotal : purchasePaymentMode === 'credit' ? 0 : Number(purchase.data.paid_amount || 0);
    const purchaseStaffAdvance = Number(purchase.data.staff_advance_amount || 0);
    const purchaseVendorAdvance = Number(purchase.data.vendor_advance_amount || 0);
    const purchaseAccountAmount = Math.max(0, Math.round((purchasePaidNow - purchaseStaffAdvance - purchaseVendorAdvance) * 100) / 100);
    const purchaseAccountAllocated = (purchase.data.account_payments || []).reduce((sum, row) => sum + (Number(row.amount) || 0), 0);
    const dueStaffAdvance = Number(payment.data.staff_advance_amount || 0);
    const dueVendorAdvance = Number(payment.data.vendor_advance_amount || 0);
    const dueAccountAmount = Math.max(0, Math.round((Number(payment.data.amount || 0) - dueStaffAdvance - dueVendorAdvance) * 100) / 100);
    const dueAccountAllocated = (payment.data.account_payments || []).reduce((sum, row) => sum + (Number(row.amount) || 0), 0);
    const expenseStaffAdvance = Number(expense.data.staff_advance_amount || 0);
    const expenseVendorAdvance = Number(expense.data.vendor_advance_amount || 0);
    const expenseAccountAmount = Math.max(0, Math.round((Number(expense.data.amount || 0) - expenseStaffAdvance - expenseVendorAdvance) * 100) / 100);
    const expenseAccountAllocated = (expense.data.account_payments || []).reduce((sum, row) => sum + (Number(row.amount) || 0), 0);
    const expenseTotalAllocated = expenseAccountAllocated + expenseStaffAdvance + expenseVendorAdvance;
    const advanceUserOptions = advanceUsers.map(user => ({
        value: user.id,
        label: `${user.name} (Available advance: ${money(user.available_amount)})`,
    }));
    const vendorAdvanceOptions = vendors.filter(vendor => Number(vendor.wallet_balance) > 0).map(vendor => ({
        value: vendor.id,
        label: `${vendor.company_name || vendor.name} (Available advance: ${money(vendor.wallet_balance)})`,
    }));
    const updatePurchasePayment = (key, value) => purchase.setData(prev => {
        const next = { ...prev, [key]: value };
        const paid = purchasePaymentMode === 'full' ? purchaseTotal : purchasePaymentMode === 'credit' ? 0 : Number(next.paid_amount || 0);
        const accountAmount = Math.max(0, paid - Number(next.staff_advance_amount || 0) - Number(next.vendor_advance_amount || 0));
        if (prev.account_payments?.length === 1) {
            next.account_payments = [{ ...prev.account_payments[0], amount: accountAmount > 0 ? accountAmount.toFixed(2) : '' }];
        }
        return next;
    });
    const updateDuePayment = (key, value) => payment.setData(prev => {
        const next = { ...prev, [key]: value };
        const accountAmount = Math.max(0, Number(next.amount || 0) - Number(next.staff_advance_amount || 0) - Number(next.vendor_advance_amount || 0));
        if (prev.account_payments?.length === 1) {
            next.account_payments = [{ ...prev.account_payments[0], amount: accountAmount > 0 ? accountAmount.toFixed(2) : '' }];
        }
        return next;
    });
    const updateExpenseAllocation = (key, value) => expense.setData(prev => {
        const next = { ...prev, [key]: value };
        if (['amount', 'staff_advance_amount', 'vendor_advance_amount'].includes(key) && prev.account_payments?.length === 1 && prev.account_payments[0]?.account_id) {
            const remaining = Math.max(0, Number(next.amount || 0) - Number(next.staff_advance_amount || 0) - Number(next.vendor_advance_amount || 0));
            next.account_payments = [{ ...prev.account_payments[0], amount: remaining > 0 ? remaining.toFixed(2) : '' }];
        }
        return next;
    });
    useEffect(() => {
        if (purchasePaymentMode !== 'full') return;
        const amount = purchaseTotal.toFixed(2);
        const accountAmount = Math.max(0, purchaseTotal - Number(purchase.data.staff_advance_amount || 0) - Number(purchase.data.vendor_advance_amount || 0));
        purchase.setData(prev => {
            const rows = prev.account_payments || [{ account_id: '', amount: '' }];
            const nextRows = rows.length === 1 ? [{ ...rows[0], amount: accountAmount > 0 ? accountAmount.toFixed(2) : '' }] : rows;
            if (prev.paid_amount === amount && JSON.stringify(prev.account_payments) === JSON.stringify(nextRows)) return prev;
            return { ...prev, paid_amount: amount, account_payments: nextRows };
        });
    }, [purchasePaymentMode, purchaseTotal, purchase.data.staff_advance_amount, purchase.data.vendor_advance_amount]);
    const pageSizeFor = total => perPage === 'all' ? Math.max(total, 1) : Number(perPage) || 10;
    const getListPage = (list, key) => {
        const pageSize = pageSizeFor(list.length);
        const pages = Math.max(1, Math.ceil(list.length / pageSize));
        const current = Math.min(listPages[key] || 1, pages);
        return perPage === 'all' ? list : list.slice((current - 1) * pageSize, current * pageSize);
    };
    const listPagination = (list, key) => <Pagination total={list.length} page={Math.min(listPages[key] || 1, Math.max(1, Math.ceil(list.length / pageSizeFor(list.length))))} perPage={perPage} onChange={page => setListPages(prev => ({ ...prev, [key]: page }))} onPerPageChange={value => { setPerPage(value); setListPages({}); }} />;
    const editProduct = p => {
        setEditingProduct(p);
        product.setData({ name: p.name, category: p.category || '', product_type: p.product_type || 'resale', unit: p.unit || 'pcs', cost_price: String(p.cost_price ?? 0), selling_price: String(p.selling_price ?? 0), stock_quantity: String(p.stock_quantity ?? 0), reorder_level: String(p.reorder_level ?? 0), is_active: Boolean(p.is_active) });
        setTab('products');
    };
    const showProduct = async p => {
        setShowingProduct(true);
        setProductDetails(null);
        setLoadingProductDetails(true);
        try {
            const response = await axios.get(route('admin.shop.products.show', p.id));
            setProductDetails(response.data);
        } catch (error) {
            setShowingProduct(false);
            Swal.fire({ icon: 'error', title: 'Could not load product details', text: error.response?.data?.message || 'Please try again.' });
        } finally {
            setLoadingProductDetails(false);
        }
    };
    const createQuickVendor = async e => {
        e.preventDefault();
        setSavingQuickVendor(true);
        setQuickVendorErrors({});
        try {
            const response = await axios.post(route('admin.shop.vendors.store'), quickVendor);
            const vendor = response.data.vendor;
            setVendors(current => [vendor, ...current.filter(existing => Number(existing.id) !== Number(vendor.id))]);
            purchase.setData(prev => ({ ...prev, vendor_id: String(vendor.id), party_name: vendor.company_name || vendor.name }));
            setQuickVendor({ name: '', company_name: '', phone: '', address: '' });
            setShowQuickVendorModal(false);
            Swal.fire({ icon: 'success', title: 'Supplier created', timer: 1500, showConfirmButton: false });
        } catch (error) {
            if (error.response?.status === 422) {
                setQuickVendorErrors(error.response.data.errors || {});
            } else {
                Swal.fire({ icon: 'error', title: 'Could not create supplier', text: error.response?.data?.message || 'Please try again.' });
            }
        } finally {
            setSavingQuickVendor(false);
        }
    };
    const deleteProduct = p => Swal.fire({ title: 'Delete this product?', text: `${p.name} can only be deleted if it has no stock or history.`, icon: 'warning', showCancelButton: true, confirmButtonText: 'Delete', confirmButtonColor: '#e11d48' }).then(result => {
        if (!result.isConfirmed) return;
        router.delete(route('admin.shop.products.destroy', p.id), { preserveScroll: true, onError: errors => Swal.fire({ icon: 'error', title: 'Could not delete product', text: Object.values(errors || {}).flat().join('\n') || 'Please try again.' }) });
    });
    const productionDirectCost = ['labor_cost', 'packaging_cost', 'conveyance_cost', 'other_cost'].reduce((sum, key) => sum + Number(production.data[key] || 0), 0);
    const productionMaterialCost = materials.reduce((sum, row) => {
        const item = products.find(p => Number(p.id) === Number(row.product_id));
        return sum + Number(row.quantity || 0) * Number(item?.cost_price || 0);
    }, 0);
    const productionTotalCost = productionMaterialCost + productionDirectCost;
    const productionUnitCost = Number(production.data.quantity_produced) > 0 ? productionTotalCost / Number(production.data.quantity_produced) : 0;
    const updateProductionCost = (key, value) => production.setData(prev => {
        const next = { ...prev, [key]: value };
        const total = ['labor_cost', 'packaging_cost', 'conveyance_cost', 'other_cost'].reduce((sum, field) => sum + Number(next[field] || 0), 0);
        return { ...next, account_payments: prev.account_payments?.length === 1 ? [{ ...prev.account_payments[0], amount: total }] : prev.account_payments };
    });
    const updateLaborRows = rows => {
        setLaborRows(rows);
        const laborTotal = rows.reduce((sum, row) => sum + Number(row.amount || 0), 0);
        production.setData(prev => {
            const directTotal = laborTotal + Number(prev.packaging_cost || 0) + Number(prev.conveyance_cost || 0) + Number(prev.other_cost || 0);
            return { ...prev, labor_cost: String(laborTotal), account_payments: prev.account_payments?.length === 1 ? [{ ...prev.account_payments[0], amount: String(directTotal) }] : prev.account_payments };
        });
    };

    const changeItem = (index, key, value, isPurchase) => setItems(rows => rows.map((row, i) => {
        if (i !== index) return row;
        const selected = products.find(p => Number(p.id) === Number(key === 'product_id' ? value : row.product_id));
        if (key === 'quantity' && isPurchase) {
            const quantity = Number(value || 0);
            const lineTotal = row.price_mode === 'total' ? Number(row.line_total || 0) : quantity * Number(row.unit_price || 0);
            return {
                ...row,
                quantity: value,
                line_total: lineTotal.toFixed(2),
                unit_price: row.price_mode === 'total' && quantity > 0 ? String(lineTotal / quantity) : row.unit_price,
            };
        }
        return {
            ...row,
            [key]: value,
            ...(key === 'product_id' ? {
                unit_price: (isPurchase ? selected?.cost_price : selected?.selling_price) || '',
                ...(isPurchase ? {
                    line_total: (Number(row.quantity || 0) * Number(selected?.cost_price || 0)).toFixed(2),
                    price_mode: 'unit',
                    purchase_unit: selected?.unit || '',
                    conversion_factor: '1',
                } : {}),
            } : {}),
            ...(key === 'purchase_unit' ? {
                conversion_factor: value === selected?.unit ? '1' : '',
                unit_price: value === selected?.unit ? selected?.cost_price || '' : '',
                line_total: value === selected?.unit ? (Number(row.quantity || 0) * Number(selected?.cost_price || 0)).toFixed(2) : '',
                price_mode: 'unit',
            } : {}),
        };
    }));
    const changePurchasePriceMode = (index, priceMode) => setItems(rows => rows.map((row, i) => {
        if (i !== index) return row;
        const lineTotal = row.line_total !== '' && row.line_total != null
            ? Number(row.line_total)
            : Number(row.quantity || 0) * Number(row.unit_price || 0);
        const quantity = Number(row.quantity || 0);
        return { ...row, price_mode: priceMode, line_total: lineTotal.toFixed(2), unit_price: quantity > 0 ? String(lineTotal / quantity) : '' };
    }));
    const changePurchasePrice = (index, value) => setItems(rows => rows.map((row, i) => {
        if (i !== index) return row;
        const amount = Number(value || 0);
        const quantity = Number(row.quantity || 0);
        return row.price_mode === 'total'
            ? { ...row, line_total: value, unit_price: quantity > 0 ? String(amount / quantity) : '' }
            : { ...row, unit_price: value, line_total: (quantity * amount).toFixed(2) };
    }));
    const sendDocument = (form, routeName, kind) => e => {
        e.preventDefault();
        const isEditing = kind === 'purchase' && Boolean(editingPurchase);
        if (kind === 'purchase') {
            const staffAdvance = Number(form.data.staff_advance_amount || 0);
            const vendorAdvance = Number(form.data.vendor_advance_amount || 0);
            if (staffAdvance + vendorAdvance > purchasePaidNow + 0.005) {
                Swal.fire({ icon: 'warning', title: 'Payment exceeds paid amount', text: 'Staff and vendor advance allocations cannot exceed the amount paid now.' });
                return;
            }
            if (staffAdvance > 0 && !form.data.advance_user_id) {
                Swal.fire({ icon: 'warning', title: 'Select staff member', text: 'Choose the staff member whose advance will be used.' });
                return;
            }
            if (vendorAdvance > 0 && !form.data.vendor_id) {
                Swal.fire({ icon: 'warning', title: 'Select supplier', text: 'Choose a registered supplier before using vendor advance.' });
                return;
            }
            const accountAmount = Math.max(0, Math.round((purchasePaidNow - staffAdvance - vendorAdvance) * 100) / 100);
            const allocations = form.data.account_payments || [];
            const allocatedAmount = allocations.reduce((sum, row) => sum + Number(row.amount || 0), 0);
            const hasIncompleteRow = allocations.some(row => (row.account_id || Number(row.amount || 0) > 0)
                && (!row.account_id || Number(row.amount || 0) <= 0));
            const hasAccountAllocation = allocations.some(row => row.account_id && Number(row.amount || 0) > 0);
            if (accountAmount > 0 && (hasIncompleteRow || !hasAccountAllocation || Math.abs(allocatedAmount - accountAmount) >= 0.005)) {
                Swal.fire({
                    icon: 'warning',
                    title: 'Payment allocation required',
                    text: `Allocate the remaining ${money(accountAmount)} across account(s), or use staff/vendor advances.`,
                });
                return;
            }
        }
        form.transform(data => {
            const subtotal = items.reduce((sum, row) => sum + itemLineTotal(row, kind), 0);
            const billTotal = Math.max(0, subtotal - Number(data.discount || 0) + Number(data.conveyance_cost || 0) + Number(data.other_cost || 0));
            const paidAmount = kind === 'purchase' ? (purchasePaymentMode === 'full' ? billTotal : purchasePaymentMode === 'credit' ? 0 : Number(data.paid_amount || 0)) : data.paid_amount;
            const accountAmount = Math.max(0, paidAmount - Number(data.staff_advance_amount || 0) - Number(data.vendor_advance_amount || 0));
            const accountPayments = kind === 'purchase' && purchasePaymentMode === 'full' && data.account_payments?.length === 1
                ? [{ ...data.account_payments[0], amount: accountAmount > 0 ? accountAmount.toFixed(2) : '' }]
                : data.account_payments;
            const documentItems = items.map(row => ({
                product_id: row.product_id,
                quantity: row.quantity,
                unit_price: row.unit_price,
                ...(kind === 'purchase' ? {
                    line_total: itemLineTotal(row, 'purchase'),
                    purchase_unit: row.purchase_unit,
                    conversion_factor: row.conversion_factor,
                } : {}),
            }));
            return { ...data, paid_amount: paidAmount, account_payments: accountPayments, items: documentItems };
        });
        const options = {
            onSuccess: () => {
                form.reset();
                form.setData({ reference: '', party_name: '', vendor_id: '', advance_user_id: '', staff_advance_amount: '0', vendor_advance_amount: '0', document_date: today, discount: '0', conveyance_cost: '0', other_cost: '0', paid_amount: '0', account_id: '', account_payments: [{ account_id: '', amount: '' }], notes: '', items: [] });
                setItems([{ product_id: '', quantity: 1, unit_price: '', line_total: '', price_mode: 'unit', purchase_unit: '', conversion_factor: '1' }]);
                setEditingPurchase(null);
                setPurchasePaymentMode('full');
                setTab(isEditing ? 'purchase' : 'overview');
            },
            onError: errors => Swal.fire({ icon: 'error', title: 'Could not save purchase', text: Object.values(errors || {}).flat().join('\n') || 'Please review the highlighted fields.' }),
        };
        if (isEditing) form.put(route('admin.shop.purchases.update', editingPurchase.id), options);
        else form.post(route(routeName), options);
    };
    const editPurchase = doc => {
        setEditingPurchase(doc);
        setPurchasePaymentMode(Number(doc.paid_amount || 0) <= 0 ? 'credit' : Number(doc.due_amount || 0) <= 0 ? 'full' : 'partial');
        purchase.setData({
            reference: doc.reference || '', party_name: doc.party_name || '', vendor_id: String(doc.vendor_id || ''),
            document_date: doc.document_date, discount: String(doc.discount || 0), conveyance_cost: String(doc.conveyance_cost || 0),
            other_cost: String(doc.other_cost || 0), paid_amount: String(doc.paid_amount || 0),
            advance_user_id: String(doc.advance_user_id || ''), staff_advance_amount: String(doc.staff_advance_amount || 0), vendor_advance_amount: String(doc.vendor_advance_amount || 0),
            account_id: doc.transactions?.find(t => t.type === 'debit')?.account_id || '',
            account_payments: (doc.transactions || []).filter(t => t.type === 'debit').map(t => ({ account_id: t.account_id, amount: String(t.amount) })).length
                ? (doc.transactions || []).filter(t => t.type === 'debit').map(t => ({ account_id: t.account_id, amount: String(t.amount) }))
                : [{ account_id: '', amount: '' }],
            notes: doc.notes || '', items: [],
        });
        setItems((doc.items || []).map(row => ({
            product_id: row.shop_product_id,
            quantity: row.purchase_quantity ?? row.quantity,
            unit_price: row.unit_price,
            line_total: String(row.line_total ?? Number(row.quantity) * Number(row.unit_price)),
            price_mode: 'unit',
            purchase_unit: row.purchase_unit || row.product?.unit || '',
            conversion_factor: String(row.conversion_factor || 1),
        })));
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    const deletePurchase = doc => Swal.fire({ title: 'Delete this purchase?', text: 'Stock and account, staff advance, and vendor advance balances will be restored. Purchases whose stock was later used cannot be deleted.', icon: 'warning', showCancelButton: true, confirmButtonText: 'Delete', confirmButtonColor: '#e11d48' }).then(result => { if (!result.isConfirmed) return; router.delete(route('admin.shop.purchases.destroy', doc.id), { preserveScroll: true, onError: errors => Swal.fire({ icon: 'error', title: 'Could not delete purchase', text: Object.values(errors || {}).flat().join('\n') || 'Please try again.' }) }); });
    const tabs = [['overview', 'Overview'], ['products', 'Products'], ['purchase', 'Purchase'], ['production', 'Make Product'], ['sale', 'Sale'], ['profit', 'Product Profit'], ['stock', 'Damage & Stock'], ['expenses', 'Shop Expenses']];
    const rows = documents.filter(d => !productSearch || d.party_name?.toLowerCase().includes(productSearch.toLowerCase()) || d.reference?.toLowerCase().includes(productSearch.toLowerCase()));
    const purchaseQuantity = item => item.purchase_quantity ?? item.quantity;
    const purchaseUnit = item => item.purchase_unit || item.product?.unit || 'unit';

    return <AdminLayout><Head title="Shop & Inventory" /><main onChangeCapture={clearAllErrors} className="w-full min-w-0 space-y-5 p-4 md:p-7">
        <header className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-black uppercase tracking-[.18em] text-indigo-600">Retail Management</p><h1 className="mt-1 text-3xl font-black text-slate-900">Shop & Inventory</h1><p className="mt-1 text-sm text-slate-500">Stock, purchases, sales, operating costs and profit in one place.</p></div><div className="flex gap-2"><Field title="From"><input className={input} type="date" value={dateRange.from} onChange={e => setDateRange({ ...dateRange, from: e.target.value })} /></Field><Field title="To"><input className={input} type="date" value={dateRange.to} onChange={e => setDateRange({ ...dateRange, to: e.target.value })} /></Field><button onClick={() => router.get(route('admin.shop.index'), dateRange, { preserveState: true })} className="self-end rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white">Apply</button></div></header>
        <nav className="flex gap-2 overflow-x-auto rounded-2xl border border-slate-200 bg-white p-2">{tabs.map(([key, name]) => <button key={key} onClick={() => setTab(key)} className={`whitespace-nowrap rounded-xl px-4 py-2.5 text-sm font-bold ${tab === key ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>{name}</button>)}</nav>
        {Object.keys(allErrors).length > 0 && <div role="alert" className="flex items-start justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700"><div>{Object.values(allErrors).map((message, index) => <p key={index}>{message}</p>)}</div><button type="button" onClick={clearAllErrors} title="Dismiss error" aria-label="Dismiss error" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-rose-600 transition hover:bg-rose-100"><i className="fa-solid fa-xmark" /></button></div>}

        {tab === 'overview' && <>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[['Stock at Cost', summary.stock_value, 'fa-boxes-stacked', 'text-indigo-600'], ['Raw Materials', summary.raw_material_stock_value, 'fa-cubes-stacked', 'text-amber-600'], ['Made Products', summary.manufactured_stock_value, 'fa-gears', 'text-emerald-600'], ['Bought for Resale', summary.resale_stock_value, 'fa-box', 'text-sky-600'], ['Sales', summary.sales, 'fa-cash-register', 'text-emerald-600'], ['Gross Profit', Number(summary.sales || 0) - Number(summary.cogs || 0), 'fa-arrow-trend-up', 'text-sky-600'], ['Net Profit / Loss', summary.profit, 'fa-scale-balanced', Number(summary.profit) >= 0 ? 'text-emerald-600' : 'text-rose-600'], ['Customer Due', summary.receivable, 'fa-user-clock', 'text-amber-600'], ['Supplier Due', summary.payable, 'fa-truck', 'text-orange-600'], ['Damage Loss', summary.damage, 'fa-triangle-exclamation', 'text-rose-600'], ['Shop Expenses', summary.expenses, 'fa-receipt', 'text-violet-600']].map(([title, value, icon, color]) => <div key={title} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><div className="flex items-center justify-between"><span className="text-xs font-bold text-slate-500">{title}</span><i className={`fa-solid ${icon} ${color}`} /></div><div className={`mt-2 text-2xl font-black ${color}`}>{money(value)}</div></div>)}</div>
            <div className="grid gap-5 xl:grid-cols-[1.2fr_.8fr]"><Card title="Recent Purchases & Sales"><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="text-xs uppercase text-slate-500"><tr><th className="py-2">Date / Ref</th><th>Type</th><th>Party</th><th>Total</th><th>Due</th><th /></tr></thead><tbody>{getListPage(rows,'overviewDocs').map(d => <tr key={d.id} className="border-t border-slate-100"><td className="py-3">{d.document_date}<span className="block text-xs text-slate-400">{d.reference || `#${d.id}`}</span></td><td><span className={`rounded-full px-2 py-1 text-xs font-bold ${d.type === 'sale' ? 'bg-emerald-50 text-emerald-700' : 'bg-blue-50 text-blue-700'}`}>{d.type}</span></td><td>{d.party_name || 'Walk-in'}</td><td className="font-bold">{money(d.total)}</td><td className="font-bold text-amber-700">{money(d.due_amount)}</td><td>{Number(d.due_amount) > 0 && <button onClick={() => { setDocPayment(d); payment.setData({ amount: d.due_amount, account_id: '', account_payments: [{ account_id: '', amount: d.due_amount }], advance_user_id: d.advance_user_id || '', staff_advance_amount: '0', vendor_advance_amount: '0', date: today }); }} className="text-xs font-bold text-indigo-600">Settle</button>}</td></tr>)}{!rows.length && <tr><td colSpan="6" className="py-8 text-center text-slate-400">No shop invoices in this date range.</td></tr>}</tbody></table></div>{listPagination(rows,'overviewDocs')}</Card>
            <Card title="Reorder Alerts"><div className="space-y-2">{getListPage(lowStock,'lowStock').map(p => <div key={p.id} className="flex items-center justify-between rounded-xl bg-amber-50 px-3 py-2.5"><div><div className="font-bold text-slate-800">{p.name}</div><div className="text-xs text-slate-500">Reorder at {p.reorder_level} {p.unit}</div></div><span className="font-black text-amber-700">{p.stock_quantity} {p.unit}</span></div>)}{!lowStock.length && <p className="py-8 text-center text-sm text-slate-400">All products are above their reorder levels.</p>}</div>{listPagination(lowStock,'lowStock')}</Card></div>
            <Card title="Profit summary"><div className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-5">{[['Sales revenue',summary.sales],['Cost of goods sold',-summary.cogs],['Damage / shrinkage',-summary.damage],['Operating expenses',-summary.expenses],['Net profit',summary.profit]].map(([k,v])=><div key={k} className="rounded-xl bg-slate-50 p-3"><p className="text-xs font-bold text-slate-500">{k}</p><p className={`mt-1 text-lg font-black ${Number(v)<0?'text-rose-600':'text-slate-900'}`}>{money(v)}</p></div>)}</div><p className="mt-3 text-xs text-slate-400">Profit uses the weighted average purchase cost saved on each sale. Stock on hand is valued separately at the current weighted average cost.</p></Card>
        </>}

        {tab === 'products' && <div className="grid gap-5 xl:grid-cols-[380px_1fr]">
            <Card title={editingProduct ? 'Edit Product' : 'Add Product'}>
                <form className="space-y-3" onSubmit={e => {
                    e.preventDefault();
                    const options = {
                        onSuccess: () => { setEditingProduct(null); product.reset(); },
                        onError: errors => Swal.fire({ icon: 'error', title: 'Could not save product', text: Object.values(errors || {}).flat().join('\n') || 'Please review the entered information.' }),
                    };
                    editingProduct ? product.patch(route('admin.shop.products.update', editingProduct.id), options) : product.post(route('admin.shop.products.store'), options);
                }}>
                    <div className="rounded-2xl border border-indigo-100 bg-indigo-50/60 p-4">
                        <p className="text-sm font-black text-indigo-950">Separate your inventory types</p>
                        <p className="mt-1 text-xs font-semibold leading-relaxed text-indigo-900">Raw materials are bought and consumed in production. Made products receive production costs. Bought-for-resale products are stocked from supplier purchases. Purchase, production, sale and direct costs remain connected to their account transactions.</p>
                    </div>
                    <Field title="Product name"><input required className={input} value={product.data.name} onChange={e => product.setData('name', e.target.value)} /></Field>
                    <div className="grid grid-cols-2 gap-3">
                        <Field title="SKU / barcode"><input className={input} value={editingProduct?.sku || ''} readOnly placeholder="Auto-generated on save" /></Field>
                        <Field title="Category"><input className={input} value={product.data.category} onChange={e => product.setData('category', e.target.value)} /></Field>
                    </div>
                    <Field title="Inventory type">
                        <select required className={input} value={product.data.product_type} onChange={e => product.setData('product_type', e.target.value)}>
                            <option value="raw_material">Raw material / production input</option>
                            <option value="manufactured">Made in shop / finished product</option>
                            <option value="resale">Bought ready for resale</option>
                        </select>
                    </Field>
                    <div className="grid grid-cols-2 gap-3">
                        <Field title="Unit">
                            <select required className={input} value={product.data.unit} onChange={e => product.setData('unit', e.target.value)}>
                                {!['pcs', 'kg', 'g', 'litre', 'ml', 'meter', 'box', 'pack', 'bag', 'set', 'dozen', 'roll', 'ton'].includes(product.data.unit) && <option value={product.data.unit}>{product.data.unit} (current)</option>}
                                <option value="pcs">Pieces (pcs)</option><option value="kg">Kilogram (kg)</option><option value="g">Gram (g)</option><option value="litre">Litre</option><option value="ml">Millilitre (ml)</option><option value="meter">Meter</option><option value="box">Box</option><option value="pack">Pack</option><option value="bag">Bag</option><option value="set">Set</option><option value="dozen">Dozen</option><option value="roll">Roll</option><option value="ton">Ton</option>
                            </select>
                        </Field>
                        {editingProduct && <Field title="Current stock (managed by purchases and movements)"><input type="number" readOnly className={`${input} bg-slate-100`} value={product.data.stock_quantity} /></Field>}
                    </div>
                    {!editingProduct && <p className="rounded-2xl border border-indigo-100 bg-indigo-50/60 p-4 text-xs font-semibold leading-relaxed text-indigo-900">This creates the product record only. Add incoming stock from Purchase; this avoids duplicate stock entries.</p>}
                    <div className="grid grid-cols-2 gap-3">
                        <Field title="Cost price (required for opening stock)"><input type="number" min="0" step="0.01" className={input} value={product.data.cost_price} onChange={e => product.setData('cost_price', e.target.value)} /></Field>
                        <Field title="Selling price"><input type="number" min="0" step="0.01" className={input} value={product.data.selling_price} onChange={e => product.setData('selling_price', e.target.value)} /></Field>
                    </div>
                    <Field title="Low stock alert at"><input type="number" min="0" step="0.001" className={input} value={product.data.reorder_level} onChange={e => product.setData('reorder_level', e.target.value)} /></Field>
                    {editingProduct && <Field title="Product status"><select className={input} value={product.data.is_active ? '1' : '0'} onChange={e => product.setData('is_active', e.target.value === '1')}><option value="1">Active</option><option value="0">Inactive / archived</option></select></Field>}
                    <div className="flex gap-2">
                        <Submit processing={product.processing}>{editingProduct ? 'Save changes' : 'Create product'}</Submit>
                        {editingProduct && <button type="button" onClick={() => { setEditingProduct(null); product.reset(); }} className="rounded-xl border px-4 py-2.5 text-sm font-bold text-slate-600">Cancel</button>}
                    </div>
                </form>
            </Card>
            <Card title={`Products (${products.length})`}>
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                        <thead className="text-xs uppercase text-slate-500"><tr><th className="py-2">Product</th><th>SKU / Category</th><th>Stock</th><th>Cost</th><th>Retail</th><th>Stock value</th><th>Actions</th></tr></thead>
                        <tbody>{getListPage(products, 'products').map(p => <tr key={p.id} className="border-t border-slate-100">
                            <td className="py-3 font-bold">{p.name}<span className="mt-1 block text-[10px] font-extrabold uppercase text-indigo-600">{p.product_type === 'raw_material' ? 'Raw material' : p.product_type === 'manufactured' ? 'Made in shop' : 'Bought for resale'}</span>{!p.is_active && <span className="ml-2 text-xs text-rose-500">Inactive</span>}</td>
                            <td>{p.sku || '—'}<span className="block text-xs text-slate-400">{p.category || 'Uncategorised'}</span></td>
                            <td className={Number(p.stock_quantity) <= Number(p.reorder_level) ? 'font-black text-amber-700' : 'font-semibold'}>{p.stock_quantity} {p.unit}</td>
                            <td>{money(p.cost_price)}</td><td>{money(p.selling_price)}</td><td className="font-bold">{money(Number(p.stock_quantity) * Number(p.cost_price))}</td>
                            <td className="whitespace-nowrap"><div className="flex items-center gap-1">
                                <button type="button" onClick={() => showProduct(p)} title="Show product details" aria-label="Show product details" className="flex h-8 w-8 items-center justify-center rounded-lg border border-blue-100 bg-blue-50 text-blue-600 transition hover:border-blue-500 hover:bg-blue-500 hover:text-white"><i className="fa-regular fa-eye text-[12.5px]" /></button>
                                <button type="button" onClick={() => editProduct(p)} title="Edit product" aria-label="Edit product" className="flex h-8 w-8 items-center justify-center rounded-lg border border-amber-100 bg-amber-50 text-amber-600 transition hover:border-amber-500 hover:bg-amber-500 hover:text-white"><i className="fa-regular fa-pen-to-square text-[12.5px]" /></button>
                                <button type="button" onClick={() => deleteProduct(p)} title="Delete product" aria-label="Delete product" className="flex h-8 w-8 items-center justify-center rounded-lg border border-rose-100 bg-rose-50 text-rose-600 transition hover:border-rose-500 hover:bg-rose-500 hover:text-white"><i className="fa-regular fa-trash-can text-[12.5px]" /></button>
                            </div></td>
                        </tr>)}</tbody>
                    </table>
                </div>
                {listPagination(products, 'products')}
            </Card>
        </div>}

        {tab === 'sale' && <form onSubmit={sendDocument(sale, 'admin.shop.sales.store', 'sale')} className="w-full min-w-0 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl shadow-slate-200/60">
            <div className="relative overflow-hidden bg-gradient-to-r from-slate-950 via-slate-900 to-emerald-950 px-6 py-7 text-white sm:px-8"><div className="absolute -right-8 -top-16 h-56 w-56 rounded-full bg-emerald-400/10 blur-3xl"/><div className="relative flex flex-wrap items-center justify-between gap-4"><div><div className="mb-2 inline-flex items-center gap-2 rounded-full border border-emerald-300/20 bg-emerald-300/10 px-3 py-1 text-[10px] font-black uppercase tracking-[.18em] text-emerald-200"><i className="fa-solid fa-cash-register"/> Point of Sale</div><h2 className="text-2xl font-black tracking-tight sm:text-3xl">New Sale</h2><p className="mt-1 text-sm text-slate-300">Choose products, confirm stock, and record the payment.</p></div><div className="rounded-2xl border border-white/10 bg-white/5 px-5 py-3 text-right backdrop-blur"><p className="text-[10px] font-bold uppercase tracking-wider text-emerald-200">Sale total</p><p className="text-2xl font-black tabular-nums">{money(Math.max(0,draftSubtotal-Number(sale.data.discount||0)))}</p></div></div></div>
            <div className="space-y-6 p-5 sm:p-8">
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"><Field title="Sale date"><input required type="date" className={input} value={sale.data.document_date} onChange={e=>sale.setData('document_date',e.target.value)} /></Field><Field title="Invoice / reference"><input className={input} value={sale.data.reference} onChange={e=>sale.setData('reference',e.target.value)} placeholder="Optional reference" /></Field><Field title="Customer"><input className={input} value={sale.data.party_name} onChange={e=>sale.setData('party_name',e.target.value)} placeholder="Walk-in customer" /></Field><Field title="Discount"><input type="number" min="0" max={draftSubtotal} step="0.01" className={input} value={sale.data.discount} onChange={e=>sale.setData('discount',e.target.value)} /></Field></div>
                <section className="overflow-hidden rounded-2xl border border-slate-200"><div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-3"><div><h3 className="text-sm font-extrabold text-slate-800">Sale items</h3><p className="text-xs text-slate-500">Search by product name or SKU</p></div><span className="rounded-full bg-white px-3 py-1 text-xs font-bold text-slate-600 shadow-sm">{items.filter(x=>x.product_id).length} item(s)</span></div><div className="space-y-3 p-4">{items.map((row,i)=>{const selected=products.find(p=>Number(p.id)===Number(row.product_id));const line=Number(row.quantity||0)*Number(row.unit_price||0);const insufficient=selected&&Number(row.quantity)>Number(selected.stock_quantity);return <div key={i} className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-3 transition hover:border-emerald-200 hover:shadow-sm md:grid-cols-[minmax(230px,2fr)_minmax(100px,.65fr)_minmax(130px,.8fr)_minmax(120px,.75fr)_40px] md:items-end"><Field title="Product"><Select options={productOptions.map(p=>({value:p.id,label:`${p.name} · ${p.sku||'No SKU'} · Stock ${p.stock_quantity} ${p.unit}`}))} value={row.product_id} onChange={opt=>changeItem(i,'product_id',opt?.value||'',false)} placeholder="Search product…" className="w-full" /></Field><Field title="Qty"><input required type="number" min="0.001" step="0.001" className={input} value={row.quantity} onChange={e=>changeItem(i,'quantity',e.target.value,false)} /></Field><Field title="Unit price"><input required type="number" min="0" step="0.01" className={input} value={row.unit_price} onChange={e=>changeItem(i,'unit_price',e.target.value,false)} /></Field><div className="pb-2"><p className="text-[10px] font-bold uppercase text-slate-400">Line total</p><p className="mt-1 text-lg font-black tabular-nums text-slate-900">{money(line)}</p>{selected&&<p className={`text-[10px] font-bold ${insufficient?'text-rose-600':'text-emerald-700'}`}>{insufficient?'Insufficient stock':`Available ${selected.stock_quantity} ${selected.unit}`}</p>}</div><button type="button" onClick={()=>setItems(rows=>rows.length===1?[{product_id:'',quantity:1,unit_price:''}]:rows.filter((_,j)=>j!==i))} className="mb-1 flex h-10 w-10 items-center justify-center rounded-xl text-slate-400 transition hover:bg-rose-50 hover:text-rose-600" title="Remove item"><i className="fa-solid fa-trash-can"/></button></div>;})}<button type="button" onClick={()=>setItems(rows=>[...rows,{product_id:'',quantity:1,unit_price:''}])} className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-emerald-300 bg-emerald-50/40 px-4 py-3 text-sm font-extrabold text-emerald-800 transition hover:bg-emerald-50"><i className="fa-solid fa-plus"/> Add product</button></div></section>
                <div className="grid gap-5 lg:grid-cols-[1fr_340px]"><div className="space-y-4"><section className="rounded-2xl border border-slate-200 p-4"><div className="mb-3 flex items-center gap-2"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600"><i className="fa-solid fa-wallet"/></span><div><h3 className="text-sm font-extrabold text-slate-800">Payment received</h3><p className="text-xs text-slate-500">Leave part unpaid to keep it as customer due.</p></div></div><div className="grid gap-3 sm:grid-cols-2"><Field title="Paid now (deducted from account)"><input type="number" min="0" max={Math.max(0,draftSubtotal-Number(sale.data.discount||0))} step="0.01" className={input} value={sale.data.paid_amount} onChange={e=>sale.setData('paid_amount',e.target.value)} /></Field><Field title="Received into account"><DefaultAccountField accounts={accounts} value={sale.data.account_id} onChange={value=>sale.setData('account_id',value)} /></Field></div></section><Field title="Notes"><textarea rows="2" className={input} value={sale.data.notes} onChange={e=>sale.setData('notes',e.target.value)} placeholder="Optional sale notes"/></Field></div><aside className="rounded-2xl bg-slate-950 p-5 text-white"><h3 className="text-sm font-extrabold text-slate-200">Payment summary</h3><div className="mt-4 space-y-3 text-sm"><div className="flex justify-between text-slate-400"><span>Subtotal</span><span>{money(draftSubtotal)}</span></div><div className="flex justify-between text-slate-400"><span>Discount</span><span>− {money(sale.data.discount)}</span></div><div className="flex justify-between border-t border-white/10 pt-3 text-base font-black"><span>Total</span><span>{money(Math.max(0,draftSubtotal-Number(sale.data.discount||0)))}</span></div><div className="flex justify-between text-emerald-300"><span>Paid now</span><span>{money(sale.data.paid_amount)}</span></div><div className="flex justify-between rounded-xl bg-amber-400/10 px-3 py-2 font-extrabold text-amber-200"><span>Customer due</span><span>{money(Math.max(0,draftSubtotal-Number(sale.data.discount||0)-Number(sale.data.paid_amount||0)))}</span></div></div><button disabled={sale.processing} type="submit" className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-400 px-4 py-3 text-sm font-black text-emerald-950 shadow-lg shadow-emerald-950/20 transition hover:bg-emerald-300 disabled:opacity-50"><i className="fa-solid fa-check"/>{sale.processing?'Saving sale…':'Complete sale'}</button></aside></div>
            </div>
        </form>}

        {tab === 'purchase' && (() => {
            const form = purchase;
            const routeName = 'admin.shop.purchases.store';
            const extraCost = Number(form.data.conveyance_cost || 0) + Number(form.data.other_cost || 0);
            const total = Math.max(0, draftSubtotal - Number(form.data.discount || 0) + extraCost);
            const units = [
                ['pcs', 'Pieces (pcs)'], ['kg', 'Kilogram (kg)'], ['g', 'Gram (g)'], ['litre', 'Litre'],
                ['ml', 'Millilitre (ml)'], ['meter', 'Meter'], ['box', 'Box'], ['pack', 'Pack'],
                ['bag', 'Bag'], ['set', 'Set'], ['dozen', 'Dozen'], ['roll', 'Roll'], ['ton', 'Ton'],
            ];
            return <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
                <header className="relative overflow-hidden bg-gradient-to-r from-slate-950 via-slate-900 to-indigo-950 px-6 py-6 text-white sm:px-8">
                    <div className="absolute -right-10 -top-20 h-56 w-56 rounded-full bg-indigo-400/10 blur-3xl" />
                    <div className="relative flex flex-wrap items-center justify-between gap-4">
                        <div>
                            <span className="mb-2 inline-flex items-center gap-2 rounded-full border border-indigo-300/20 bg-indigo-300/10 px-3 py-1 text-[10px] font-black uppercase tracking-[.18em] text-indigo-200"><i className="fa-solid fa-cart-flatbed" /> Inventory procurement</span>
                            <h2 className="text-2xl font-black tracking-tight">{editingPurchase ? 'Edit purchase' : 'Record purchase'}</h2>
                            <p className="mt-1 text-sm text-slate-300">Receive stock, capture supplier costs, and split payment across accounts and advances.</p>
                        </div>
                    </div>
                </header>
                <form className="space-y-5 p-5 sm:p-8" onSubmit={sendDocument(form, routeName, tab)}>
                    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
                        <Field title="Purchase date"><input required type="date" className={input} value={form.data.document_date} onChange={e => form.setData('document_date', e.target.value)} /></Field>
                        <Field title="Invoice number (optional)"><input className={input} value={form.data.reference} onChange={e => form.setData('reference', e.target.value)} placeholder="Supplier receipt number" /></Field>
                        <div>
                            <div className="mb-1.5 flex items-center justify-between gap-2">
                                <span className={label}>Registered supplier (optional)</span>
                                <button type="button" onClick={() => { setQuickVendorErrors({}); setShowQuickVendorModal(true); }} className="shrink-0 text-[11px] font-extrabold text-indigo-600 hover:text-indigo-800">+ Add supplier</button>
                            </div>
                            <Select options={vendors.map(v => ({ value: v.id, label: v.company_name ? `${v.name} · ${v.company_name}` : v.name }))} value={form.data.vendor_id} onChange={opt => form.setData(prev => ({ ...prev, vendor_id: opt?.value || '', party_name: opt?.label || prev.party_name }))} placeholder="Select supplier..." className="w-full" />
                        </div>
                        <Field title="Supplier name (if not listed)"><input className={input} value={form.data.party_name} onChange={e => form.setData('party_name', e.target.value)} placeholder="Optional supplier name" /></Field>
                        <Field title="Discount"><input type="number" min="0" max={draftSubtotal} step="0.01" className={input} value={form.data.discount} onChange={e => form.setData('discount', e.target.value)} /></Field>
                    </div>
                    <section className="grid gap-3 rounded-xl border border-amber-200 bg-amber-50/60 p-4 sm:grid-cols-2">
                        <div className="sm:col-span-2"><h3 className="text-sm font-extrabold text-amber-950">Purchase extra costs</h3><p className="mt-1 text-xs font-semibold text-amber-800">Enter transport/conveyance here; it is included in the bill and distributed into product cost.</p></div>
                        <Field title="Conveyance / transport cost"><input type="number" min="0" step="0.01" className={input} value={form.data.conveyance_cost} onChange={e => form.setData('conveyance_cost', e.target.value)} placeholder="0.00" /></Field>
                        <Field title="Other landed purchase cost"><input type="number" min="0" step="0.01" className={input} value={form.data.other_cost} onChange={e => form.setData('other_cost', e.target.value)} placeholder="Loading, handling…" /></Field>
                    </section>
                    <div className="space-y-2">
                        {items.map((row, i) => {
                            const selected = products.find(p => Number(p.id) === Number(row.product_id));
                            const factor = Number(row.conversion_factor || 0);
                            const stockQuantity = Number(row.quantity || 0) * factor;
                            return <div key={i} className="grid items-end gap-2 rounded-xl bg-slate-50 p-3 md:grid-cols-2 xl:grid-cols-[minmax(190px,2fr)_minmax(90px,.7fr)_minmax(120px,1fr)_minmax(130px,1fr)_minmax(120px,.8fr)_minmax(125px,.9fr)_auto]">
                                <Field title="Product"><Select options={productOptions.map(p => ({ value: p.id, label: p.optionLabel }))} value={row.product_id} onChange={opt => changeItem(i, 'product_id', opt?.value || '', true)} placeholder="Search product…" className="w-full" /></Field>
                                <Field title="Quantity"><input required type="number" min="0.001" step="0.001" className={input} value={row.quantity} onChange={e => changeItem(i, 'quantity', e.target.value, true)} /></Field>
                                <Field title="Purchase unit"><select className={input} value={row.purchase_unit || selected?.unit || ''} onChange={e => changeItem(i, 'purchase_unit', e.target.value, true)} disabled={!selected}><option value="">Choose unit</option>{selected && !units.some(([value]) => value === selected.unit) && <option value={selected.unit}>{selected.unit} (stock unit)</option>}{units.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></Field>
                                <Field title={selected ? `1 ${row.purchase_unit || 'unit'} = ? ${selected.unit}` : 'Conversion factor'}>
                                    <input required type="number" min="0.000001" step="0.000001" className={input} value={row.conversion_factor ?? ''} onChange={e => changeItem(i, 'conversion_factor', e.target.value, true)} disabled={!selected} />
                                </Field>
                                <Field title="Enter cost as"><select className={input} value={row.price_mode || 'unit'} onChange={e => changePurchasePriceMode(i, e.target.value)}><option value="unit">Per unit</option><option value="total">Total amount</option></select></Field>
                                <Field title={row.price_mode === 'total' ? 'Total cost for this line' : `Cost / ${row.purchase_unit || 'unit'}`}><input required type="number" min="0" step="0.01" className={input} value={row.price_mode === 'total' ? row.line_total ?? '' : row.unit_price} onChange={e => changePurchasePrice(i, e.target.value)} /></Field>
                                <button type="button" onClick={() => setItems(rows => rows.length === 1 ? [{ product_id: '', quantity: 1, unit_price: '', line_total: '', price_mode: 'unit', purchase_unit: '', conversion_factor: '1' }] : rows.filter((_, j) => j !== i))} className="mb-1 rounded-lg px-3 py-2 text-rose-600 hover:bg-rose-50" title="Remove item"><i className="fa-solid fa-trash" /></button>
                                <p className="text-xs font-semibold text-slate-600 md:col-span-2 xl:col-span-7">Line total: {money(itemLineTotal(row, 'purchase'))} · Unit cost: {money(Number(row.quantity) > 0 ? itemLineTotal(row, 'purchase') / Number(row.quantity) : 0)} / {row.purchase_unit || selected?.unit || 'unit'}{selected && <> · Stock received: {Number.isFinite(stockQuantity) ? stockQuantity.toFixed(3) : '0.000'} {selected.unit}</>}</p>
                            </div>;
                        })}
                        <button type="button" onClick={() => setItems(rows => [...rows, { product_id: '', quantity: 1, unit_price: '', line_total: '', price_mode: 'unit', purchase_unit: '', conversion_factor: '1' }])} className="rounded-lg border border-dashed border-indigo-300 px-4 py-2 text-sm font-bold text-indigo-600">+ Add another product</button>
                    </div>
                    <div className="rounded-xl bg-indigo-50 p-3 text-sm font-bold text-indigo-900">Items {money(draftSubtotal)} <span className="mx-2 text-indigo-300">|</span>Conveyance + other {money(extraCost)} <span className="mx-2 text-indigo-300">|</span>Bill total {money(total)} <span className="mx-2 text-indigo-300">|</span>Due after payment {money(Math.max(0, total - purchasePaidNow))}</div>
                    <div className="grid gap-3 md:grid-cols-3">
                        <Field title="Payment terms">
                            <select className={input} value={purchasePaymentMode} onChange={e => {
                                const mode = e.target.value;
                                setPurchasePaymentMode(mode);
                                if (mode === 'credit' || mode === 'partial') {
                                    form.setData(prev => ({
                                        ...prev,
                                        paid_amount: '0',
                                        advance_user_id: '',
                                        staff_advance_amount: '0',
                                        vendor_advance_amount: '0',
                                        account_payments: [{ account_id: '', amount: '' }],
                                    }));
                                }
                            }}>
                                <option value="full">Pay in full now</option>
                                <option value="partial">Partial payment now</option>
                                <option value="credit">On supplier credit</option>
                            </select>
                        </Field>
                        {purchasePaymentMode === 'partial'
                            ? <Field title="Paid now (all sources)"><input type="number" min="0.01" max={total} step="0.01" className={input} value={form.data.paid_amount} onChange={e => updatePurchasePayment('paid_amount', e.target.value)} /></Field>
                            : <div className="self-end rounded-xl bg-emerald-50 px-3 py-2.5 text-sm font-bold text-emerald-800">{purchasePaymentMode === 'full' ? `Paying ${money(total)} now` : 'No payment now; full bill remains due'}</div>}
                        <Field title="Notes"><input className={input} value={form.data.notes} onChange={e => form.setData('notes', e.target.value)} /></Field>
                        <div className="self-end"><div className="flex flex-wrap gap-2"><Submit processing={form.processing}>{editingPurchase ? 'Update purchase' : 'Save purchase'}</Submit>{editingPurchase && <button type="button" onClick={() => { setEditingPurchase(null); purchase.reset(); purchase.setData({ reference: '', party_name: '', vendor_id: '', advance_user_id: '', staff_advance_amount: '0', vendor_advance_amount: '0', document_date: today, discount: '0', conveyance_cost: '0', other_cost: '0', paid_amount: '0', account_id: '', account_payments: [{ account_id: '', amount: '' }], notes: '', items: [] }); setItems([{ product_id: '', quantity: 1, unit_price: '', line_total: '', price_mode: 'unit', purchase_unit: '', conversion_factor: '1' }]); setPurchasePaymentMode('full'); }} className="rounded-xl border px-4 py-2.5 text-sm font-bold">Cancel edit</button>}</div></div>
                    </div>
                    {purchasePaidNow > 0 && <section className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
                        <div><h3 className="text-sm font-extrabold text-emerald-950">Split payment sources</h3><p className="mt-1 text-xs font-semibold text-emerald-800">Use one or more accounts, staff advance, and the selected supplier's advance balance. Their total must equal Paid now.</p></div>
                        <div className="grid gap-3 sm:grid-cols-2">
                            <Field title="Staff advance amount"><input type="number" min="0" step="0.01" className={input} value={form.data.staff_advance_amount} onChange={e => updatePurchasePayment('staff_advance_amount', e.target.value)} /></Field>
                            <Field title="Staff member">
                                <Select options={advanceUserOptions} value={form.data.advance_user_id || ''} onChange={option => form.setData('advance_user_id', option?.value || '')} placeholder="Choose staff with advance" isSearchable isClearable />
                            </Field>
                        </div>
                        {form.data.advance_user_id && <p className="text-[11px] font-semibold text-slate-600">Available staff advance: {money(advanceUsers.find(user => Number(user.id) === Number(form.data.advance_user_id))?.available_amount)}</p>}
                        <div className="grid gap-3 sm:grid-cols-2">
                            <Field title="Supplier advance used"><input type="number" min="0" step="0.01" className={input} value={form.data.vendor_advance_amount} onChange={e => updatePurchasePayment('vendor_advance_amount', e.target.value)} /></Field>
                            <div className="self-end rounded-xl border border-slate-200 bg-white p-3 text-xs font-semibold text-slate-600">
                                {form.data.vendor_id
                                    ? <>Selected supplier balance: <strong>{money(vendors.find(vendor => Number(vendor.id) === Number(form.data.vendor_id))?.wallet_balance)}</strong></>
                                    : 'Select a registered vendor above to use its advance balance.'}
                            </div>
                        </div>
                    </section>}
                    {purchasePaidNow > 0 && <div>
                        <p className={label}>Paid from account(s) · Remaining {money(purchaseAccountAmount)}</p>
                        {purchaseAccountAmount > 0
                            ? <AccountAllocationFields
                                accounts={accounts}
                                rows={form.data.account_payments || []}
                                total={purchaseAccountAmount}
                                onChange={rows => {
                                    const wasUnassignedSingleAccount = rows.length === 1
                                        && rows[0]?.account_id
                                        && !form.data.account_payments?.[0]?.account_id
                                        && Number(rows[0]?.amount || 0) <= 0;
                                    const normalized = wasUnassignedSingleAccount
                                        ? [{ ...rows[0], amount: purchaseAccountAmount.toFixed(2) }]
                                        : rows;
                                    form.setData(prev => ({ ...prev, account_payments: normalized, account_id: normalized[0]?.account_id || '' }));
                                }}
                            />
                            : <p className="rounded-xl bg-slate-50 p-3 text-xs font-semibold text-slate-500">No account debit needed; selected advance(s) cover the payment.</p>}
                        {(form.errors.account_payments || form.errors.account_id) && <p className="mt-1 text-xs font-bold text-rose-600">{form.errors.account_payments || form.errors.account_id}</p>}
                    </div>}
                </form>
            </section>;
        })()}

        {tab === 'purchase' && <Card title="Purchase history">{listPagination(documents.filter(d => d.type === 'purchase'), 'purchaseDocs')}<div className="overflow-x-auto"><table className="w-full min-w-[850px] text-left text-sm"><thead className="text-xs uppercase text-slate-500"><tr><th className="py-2">Date / reference</th><th>Supplier</th><th>Items</th><th>Bill total</th><th>Paid</th><th>Due</th><th className="text-right">Actions</th></tr></thead><tbody>{getListPage(documents.filter(d => d.type === 'purchase'), 'purchaseDocs').map(d => <tr key={d.id} className="border-t border-slate-100"><td className="py-3">{d.document_date}<span className="block text-xs text-slate-400">{d.reference || `Purchase #${d.id}`}</span></td><td>{d.vendor?.company_name || d.vendor?.name || d.party_name || 'Not specified'}</td><td>{d.items?.map(row => `${row.product?.name || 'Product'} · ${purchaseQuantity(row)} ${purchaseUnit(row)}`).join(', ') || '—'}</td><td className="font-bold">{money(d.total)}</td><td>{money(d.paid_amount)}</td><td className="font-bold text-amber-700">{money(d.due_amount)}</td><td><div className="flex justify-end gap-1"><button type="button" title="View purchase details" aria-label="View purchase details" onClick={() => setShowingPurchase(d)} className="rounded-lg p-2 text-sky-700 hover:bg-sky-50"><i className="fa-regular fa-eye" /></button><button type="button" title="Edit purchase" aria-label="Edit purchase" onClick={() => editPurchase(d)} className="rounded-lg p-2 text-indigo-700 hover:bg-indigo-50"><i className="fa-regular fa-pen-to-square" /></button><button type="button" title="Delete purchase" aria-label="Delete purchase" onClick={() => deletePurchase(d)} className="rounded-lg p-2 text-rose-700 hover:bg-rose-50"><i className="fa-regular fa-trash-can" /></button></div></td></tr>)}{!documents.some(d => d.type === 'purchase') && <tr><td colSpan="7" className="py-8 text-center text-slate-400">No purchases in this date range.</td></tr>}</tbody></table></div></Card>}

        {tab === 'production' && <div className="space-y-5">
            <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
                <header className="relative overflow-hidden bg-gradient-to-r from-slate-950 via-slate-900 to-emerald-950 px-6 py-6 text-white sm:px-8">
                    <div className="relative flex flex-wrap items-center justify-between gap-4">
                        <div><span className="mb-2 inline-flex items-center gap-2 rounded-full border border-emerald-300/20 bg-emerald-300/10 px-3 py-1 text-[10px] font-black uppercase tracking-[.18em] text-emerald-200"><i className="fa-solid fa-gears" /> Production management</span><h2 className="text-2xl font-black tracking-tight">Make product</h2><p className="mt-1 max-w-2xl text-sm text-slate-300">Consume raw materials, add labor and direct costs, then review the calculated cost per finished unit.</p></div>
                        <div className="rounded-2xl border border-white/10 bg-white/5 px-5 py-3 text-right"><span className="block text-[10px] font-bold uppercase tracking-wider text-emerald-200">Estimated batch cost</span><strong className="text-2xl font-black tabular-nums">{money(productionTotalCost)}</strong><span className="block text-xs text-slate-300">{money(productionUnitCost)} per finished unit</span></div>
                    </div>
                </header>
                <form className="space-y-5 p-5 sm:p-8" onSubmit={e => {
                    e.preventDefault();
                    production.transform(data => ({ ...data, materials, labor_assignments: laborRows.filter(row => Number(row.amount) > 0).map(({ employee_profile_id, amount }) => ({ employee_profile_id: employee_profile_id || null, amount })) }));
                    production.post(route('admin.shop.productions.store'), { onSuccess: () => { production.reset(); production.setData({ product_id: '', reference: '', production_date: today, quantity_produced: '', labor_cost: '0', packaging_cost: '0', conveyance_cost: '0', other_cost: '0', account_id: '', account_payments: [{ account_id: '', amount: '' }], notes: '', materials: [] }); setMaterials([{ product_id: '', quantity: '' }]); } });
                }}>
                    <p className="rounded-xl bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-900">Classify products in Products first. Only “Made in shop” items can be finished goods, and only “Raw material” items can be consumed here.</p>
                    <div className="grid gap-3 md:grid-cols-4">
                        <Field title="Finished product"><CustomSelect required className={input} value={production.data.product_id} onChange={e => production.setData('product_id', e.target.value)}><option value="">Choose product to make</option>{products.filter(p => p.is_active && p.product_type === 'manufactured').map(p => <option key={p.id} value={p.id}>{p.name} · current cost {money(p.cost_price)}</option>)}</CustomSelect></Field>
                        <Field title="Quantity produced"><input required type="number" min="0.001" step="0.001" className={input} value={production.data.quantity_produced} onChange={e => production.setData('quantity_produced', e.target.value)} /></Field>
                        <Field title="Batch reference"><input className={input} value={production.data.reference} onChange={e => production.setData('reference', e.target.value)} /></Field>
                        <Field title="Date"><input required type="date" className={input} value={production.data.production_date} onChange={e => production.setData('production_date', e.target.value)} /></Field>
                    </div>
                    <div className="space-y-2">
                        <p className={label}>Raw materials and stocked packaging used</p>
                        {materials.map((row, i) => <div key={i} className="grid items-end gap-2 rounded-2xl border border-slate-200 bg-white p-3 transition hover:border-emerald-200 hover:shadow-sm md:grid-cols-[minmax(230px,2fr)_minmax(120px,1fr)_auto]">
                            <Field title="Raw material"><CustomSelect required className={input} value={row.product_id} onChange={e => setMaterials(list => list.map((m, j) => j === i ? { ...m, product_id: e.target.value } : m))}><option value="">Select raw material</option>{products.filter(p => p.is_active && p.product_type === 'raw_material').map(p => <option key={p.id} value={p.id}>{p.name} · Stock {p.stock_quantity} {p.unit} · Cost {money(p.cost_price)}</option>)}</CustomSelect></Field>
                            <Field title="Quantity consumed"><input required type="number" min="0.001" step="0.001" className={input} value={row.quantity} onChange={e => setMaterials(list => list.map((m, j) => j === i ? { ...m, quantity: e.target.value } : m))} /></Field>
                            <button type="button" onClick={() => setMaterials(list => list.length === 1 ? [{ product_id: '', quantity: '' }] : list.filter((_, j) => j !== i))} className="mb-1 rounded-lg px-3 py-2 text-rose-600"><i className="fa-solid fa-trash" /></button>
                        </div>)}
                        <button type="button" onClick={() => setMaterials(list => [...list, { product_id: '', quantity: '' }])} className="rounded-lg border border-dashed border-indigo-300 px-4 py-2 text-sm font-bold text-indigo-600">+ Add raw material</button>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                        <div className="space-y-2 sm:col-span-2 xl:col-span-4">
                            <div className="flex items-center justify-between gap-2"><div><p className={label}>Staff labor / making cost</p><p className="text-[11px] text-slate-500">The combined amount is included in batch cost and account payment.</p></div><span className="rounded-lg bg-white px-3 py-2 text-sm font-black text-amber-800">Total {money(production.data.labor_cost)}</span></div>
                            {laborRows.map((row, index) => <div key={index} className="grid items-end gap-2 rounded-xl border border-amber-100 bg-white p-3 sm:grid-cols-[1fr_180px_40px]">
                                <Field title="Staff member (optional)"><CustomSelect className={input} value={row.employee_profile_id} onChange={e => updateLaborRows(laborRows.map((r, i) => i === index ? { ...r, employee_profile_id: e.target.value } : r))}><option value="">General / unassigned labor</option>{employees.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}</CustomSelect></Field>
                                <Field title="Labor amount"><input type="number" min="0" step="0.01" className={input} value={row.amount} onChange={e => updateLaborRows(laborRows.map((r, i) => i === index ? { ...r, amount: e.target.value } : r))} placeholder="0.00" /></Field>
                                <button type="button" title="Remove staff labor" onClick={() => updateLaborRows(laborRows.length === 1 ? [{ employee_profile_id: '', amount: '' }] : laborRows.filter((_, i) => i !== index))} className="mb-1 flex h-10 w-10 items-center justify-center rounded-lg text-rose-600 hover:bg-rose-50"><i className="fa-solid fa-trash-can" /></button>
                            </div>)}
                            <button type="button" onClick={() => updateLaborRows([...laborRows, { employee_profile_id: '', amount: '' }])} className="rounded-lg border border-dashed border-amber-300 px-3 py-2 text-xs font-bold text-amber-800 hover:bg-amber-50"><i className="fa-solid fa-plus mr-1" /> Add staff labor</button>
                        </div>
                        <Field title="Non-stock packaging cost"><input type="number" min="0" step="0.01" className={input} value={production.data.packaging_cost} onChange={e => updateProductionCost('packaging_cost', e.target.value)} /></Field>
                        <Field title="Production conveyance"><input type="number" min="0" step="0.01" className={input} value={production.data.conveyance_cost} onChange={e => updateProductionCost('conveyance_cost', e.target.value)} /></Field>
                        <Field title="Other direct cost"><input type="number" min="0" step="0.01" className={input} value={production.data.other_cost} onChange={e => updateProductionCost('other_cost', e.target.value)} /></Field>
                        <Field title="Notes"><input className={input} value={production.data.notes} onChange={e => production.setData('notes', e.target.value)} /></Field>
                    </div>
                    <div><p className={label}>Paid from account(s)</p><AccountAllocationFields accounts={accounts} rows={production.data.account_payments || []} total={productionDirectCost} onChange={rows => production.setData(prev => ({ ...prev, account_payments: rows, account_id: rows[0]?.account_id || '' }))} /></div>
                    <Submit processing={production.processing}>Save production and update stock</Submit>
                </form>
            </section>
            <Card title="Production batches"><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="text-xs uppercase text-slate-500"><tr><th className="py-2">Date / Ref</th><th>Finished product</th><th>Qty</th><th>Material</th><th>Labor</th><th>Packaging</th><th>Conveyance</th><th>Other</th><th>Total cost</th><th>Cost / unit</th></tr></thead><tbody>{getListPage(productions, 'productions').map(p => <tr key={p.id} className="border-t border-slate-100"><td className="py-3">{p.production_date}<span className="block text-xs text-slate-400">{p.reference || `Batch #${p.id}`}</span></td><td className="font-bold">{p.product?.name}<span className="block text-xs font-normal text-slate-400">{p.items?.map(i => `${i.product?.name}: ${i.quantity}`).join(', ')}</span></td><td>{p.quantity_produced} {p.product?.unit}</td><td>{money(p.material_cost)}</td><td>{money(p.labor_cost)}</td><td>{money(p.packaging_cost)}</td><td>{money(p.conveyance_cost)}</td><td>{money(p.other_cost)}</td><td className="font-bold">{money(p.total_cost)}</td><td className="font-black text-indigo-700">{money(p.unit_cost)}</td></tr>)}{!productions.length && <tr><td colSpan="10" className="py-6 text-center text-slate-400">No production batches in this period.</td></tr>}</tbody></table></div>{listPagination(productions, 'productions')}</Card>
        </div>}

        {tab === 'profit' && <div className="space-y-5"><Card title="Product-wise sales profit"><p className="mb-4 text-sm text-slate-500">Per-sale cost is the product's weighted average cost at the time of sale. Sale discounts are distributed across the items before profit is calculated.</p><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="text-xs uppercase text-slate-500"><tr><th className="py-2">Product</th><th>Sold</th><th>Revenue after discount</th><th>Cost of sold items</th><th>Profit / loss</th><th>Profit / unit</th></tr></thead><tbody>{getListPage(productProfit,'productProfit').map(row=><tr key={row.product?.id} className="border-t border-slate-100"><td className="py-3 font-bold">{row.product?.name}<span className="block text-xs font-normal text-slate-400">{row.product?.sku||'No SKU'}</span></td><td>{Number(row.quantity).toLocaleString()} {row.product?.unit}</td><td>{money(row.revenue)}</td><td>{money(row.cost)}</td><td className={`font-black ${Number(row.profit)>=0?'text-emerald-700':'text-rose-700'}`}>{money(row.profit)}</td><td className={`font-bold ${Number(row.unit_profit)>=0?'text-emerald-700':'text-rose-700'}`}>{money(row.unit_profit)}</td></tr>)}{!productProfit.length&&<tr><td colSpan="6" className="py-8 text-center text-slate-400">No product sales in this date range.</td></tr>}</tbody></table></div>{listPagination(productProfit,'productProfit')}</Card><Card title="Current product cost and stock"><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="text-xs uppercase text-slate-500"><tr><th className="py-2">Product</th><th>On hand</th><th>Current average cost / unit</th><th>Stock value</th><th>Retail price</th><th>Expected margin / unit</th></tr></thead><tbody>{getListPage(products,'productCosts').map(p=>{const margin=Number(p.selling_price)-Number(p.cost_price);return <tr key={p.id} className="border-t border-slate-100"><td className="py-3 font-bold">{p.name}</td><td>{p.stock_quantity} {p.unit}</td><td>{money(p.cost_price)}</td><td>{money(Number(p.stock_quantity)*Number(p.cost_price))}</td><td>{money(p.selling_price)}</td><td className={`font-black ${margin>=0?'text-emerald-700':'text-rose-700'}`}>{money(margin)}</td></tr>;})}</tbody></table></div>{listPagination(products,'productCosts')}</Card></div>}

        {tab === 'stock' && <div className="space-y-5"><div className="grid gap-5 xl:grid-cols-[400px_1fr]"><Card title="Damage / Stock Adjustment"><form className="space-y-3" onSubmit={e=>{e.preventDefault();adjustment.post(route('admin.shop.adjustments.store'),{onSuccess:()=>adjustment.reset('quantity','reason')});}}><Field title="Product"><CustomSelect required className={input} value={adjustment.data.product_id} onChange={e=>adjustment.setData('product_id',e.target.value)}><option value="">Choose product</option>{productOptions.map(p=><option key={p.id} value={p.id}>{p.optionLabel}</option>)}</CustomSelect></Field><Field title="Movement type"><CustomSelect className={input} value={adjustment.data.kind} onChange={e=>adjustment.setData('kind',e.target.value)}><option value="damage">Damaged / expired / lost</option><option value="adjustment">Other stock write-off</option></CustomSelect></Field><div className="grid grid-cols-2 gap-3"><Field title="Quantity"><input required type="number" min="0.001" step="0.001" className={input} value={adjustment.data.quantity} onChange={e=>adjustment.setData('quantity',e.target.value)} /></Field><Field title="Date"><input required type="date" className={input} value={adjustment.data.movement_date} onChange={e=>adjustment.setData('movement_date',e.target.value)} /></Field></div><Field title="Reason"><input required className={input} value={adjustment.data.reason} onChange={e=>adjustment.setData('reason',e.target.value)} placeholder="Broken, expired, missing…" /></Field><Submit processing={adjustment.processing}>Record stock loss</Submit></form></Card><Card title="Current Stock"><div className="space-y-2">{getListPage(products,'stockProducts').map(p=><div key={p.id} className="flex justify-between rounded-xl border border-slate-100 p-3"><span className="font-bold">{p.name}<span className="ml-2 text-xs font-normal text-slate-400">{p.category}</span></span><span className="font-black">{p.stock_quantity} {p.unit}</span></div>)}</div>{listPagination(products,'stockProducts')}</Card></div><Card title="Stock movement history"><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="text-xs uppercase text-slate-500"><tr><th className="py-2">Date</th><th>Product</th><th>Movement</th><th>Quantity</th><th>Unit cost</th><th>Reason</th></tr></thead><tbody>{getListPage(movements,'movements').map(m=><tr key={m.id} className="border-t border-slate-100"><td className="py-3">{m.movement_date}</td><td className="font-bold">{m.product?.name}</td><td className="capitalize">{m.kind}</td><td className={Number(m.quantity_change)<0?'font-bold text-rose-600':'font-bold text-emerald-600'}>{Number(m.quantity_change)>0?'+':''}{m.quantity_change} {m.product?.unit}</td><td>{money(m.unit_cost)}</td><td>{m.reason||'—'}</td></tr>)}</tbody></table>{!movements.length&&<p className="py-6 text-center text-slate-400">No stock movements in this period.</p>}</div>{listPagination(movements,'movements')}</Card></div>}

        {tab === 'expenses' && <div className="grid gap-5 xl:grid-cols-[380px_1fr]">
            <Card title="Record Shop Operating Cost">
                <form className="space-y-3" onSubmit={e => {
                    e.preventDefault();
                    const amount = Number(expense.data.amount || 0);
                    if (Math.abs(expenseTotalAllocated - amount) >= 0.005
                        || (expenseAccountAmount > 0 && Math.abs(expenseAccountAllocated - expenseAccountAmount) >= 0.005)
                        || (expense.data.account_payments || []).some(row => Number(row.amount) > 0 && !row.account_id)) {
                        return Swal.fire('Allocation required', 'Account, staff advance, and vendor advance allocations must add up exactly to the expense amount.', 'warning');
                    }
                    if (expenseStaffAdvance > 0 && !expense.data.advance_user_id) return Swal.fire('Required', 'Select the staff member whose advance will be used.', 'warning');
                    if (expenseVendorAdvance > 0 && !expense.data.vendor_id) return Swal.fire('Required', 'Select the vendor whose advance will be used.', 'warning');
                    expense.post(route('admin.shop.expenses.store'), { onSuccess: () => expense.reset() });
                }}>
                    <Field title="Expense type (optional)"><input className={input} value={expense.data.category} onChange={e => expense.setData('category', e.target.value)} placeholder="Rent, electricity, transport…" /></Field>
                    <Field title="Description"><input className={input} value={expense.data.description} onChange={e => expense.setData('description', e.target.value)} /></Field>
                    <div className="grid grid-cols-2 gap-3">
                        <Field title="Amount"><input required type="number" min="0.01" step="0.01" className={input} value={expense.data.amount} onChange={e => updateExpenseAllocation('amount', e.target.value)} /></Field>
                        <Field title="Date"><input required type="date" className={input} value={expense.data.expense_date} onChange={e => expense.setData('expense_date', e.target.value)} /></Field>
                    </div>
                    <div className="rounded-xl border border-indigo-100 bg-indigo-50 p-3">
                        <p className="mb-2 text-xs font-black uppercase tracking-wide text-indigo-900">Split payment sources</p>
                        <div className="grid gap-3 sm:grid-cols-2">
                            <Field title="Staff advance amount">
                                <input type="number" min="0" step="0.01" className={input} value={expense.data.staff_advance_amount} onChange={e => updateExpenseAllocation('staff_advance_amount', e.target.value)} />
                            </Field>
                            <Field title="Staff member">
                                <Select options={advanceUserOptions} value={expense.data.advance_user_id || ''} onChange={option => expense.setData('advance_user_id', option?.value || '')} placeholder="Choose staff with advance" isSearchable isClearable />
                            </Field>
                        </div>
                        {expense.data.advance_user_id && <p className="mt-1 text-[11px] font-semibold text-slate-600">Available staff advance: {money(advanceUsers.find(user => Number(user.id) === Number(expense.data.advance_user_id))?.available_amount)}</p>}
                        <div className="mt-3 grid gap-3 sm:grid-cols-2">
                            <Field title="Vendor advance amount">
                                <input type="number" min="0" step="0.01" className={input} value={expense.data.vendor_advance_amount} onChange={e => updateExpenseAllocation('vendor_advance_amount', e.target.value)} />
                            </Field>
                            <Field title="Vendor">
                                <Select options={vendorAdvanceOptions} value={expense.data.vendor_id || ''} onChange={option => expense.setData('vendor_id', option?.value || '')} placeholder="Choose vendor with advance" isSearchable isClearable />
                            </Field>
                        </div>
                        {expense.data.vendor_id && <p className="mt-1 text-[11px] font-semibold text-slate-600">Available vendor advance: {money(vendors.find(vendor => Number(vendor.id) === Number(expense.data.vendor_id))?.wallet_balance)}</p>}
                    </div>
                    <div>
                        <p className={label}>Paid from account(s) · Remaining {money(expenseAccountAmount)}</p>
                        {expenseAccountAmount > 0
                            ? <AccountAllocationFields
                                accounts={accounts}
                                rows={expense.data.account_payments || []}
                                total={expenseAccountAmount}
                                onChange={rows => expense.setData(prev => ({ ...prev, account_payments: rows, account_id: rows[0]?.account_id || '' }))}
                            />
                            : <p className="rounded-xl bg-slate-50 p-3 text-xs font-semibold text-slate-500">The staff/vendor advance allocations cover the account portion.</p>}
                        {expense.errors.account_payments && <p className="mt-1 text-xs font-bold text-rose-600">{expense.errors.account_payments}</p>}
                    </div>
                    <div className={`rounded-xl p-3 text-xs font-bold ${Math.abs(expenseTotalAllocated - Number(expense.data.amount || 0)) < 0.005 ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800'}`}>
                        Allocated {money(expenseTotalAllocated)} of {money(expense.data.amount)} · Account {money(expenseAccountAmount)} + Staff advance {money(expenseStaffAdvance)} + Vendor advance {money(expenseVendorAdvance)}
                    </div>
                    {expense.errors.advance_user_id && <p className="text-xs font-bold text-rose-600">{expense.errors.advance_user_id}</p>}
                    {expense.errors.vendor_id && <p className="text-xs font-bold text-rose-600">{expense.errors.vendor_id}</p>}
                    {expense.errors.staff_advance_amount && <p className="text-xs font-bold text-rose-600">{expense.errors.staff_advance_amount}</p>}
                    {expense.errors.vendor_advance_amount && <p className="text-xs font-bold text-rose-600">{expense.errors.vendor_advance_amount}</p>}
                    <Submit processing={expense.processing}>Save expense</Submit>
                </form>
            </Card>
            <Card title={`Expenses · ${money(summary.expenses)}`}>
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                        <thead className="text-xs uppercase text-slate-500"><tr><th className="py-2">Date</th><th>Type</th><th>Description</th><th>Paid from</th><th className="text-right">Amount</th></tr></thead>
                        <tbody>{getListPage(expenses, 'expenses').map(e => <tr key={e.id} className="border-t border-slate-100">
                            <td className="py-3">{e.expense_date}</td>
                            <td className="font-bold">{e.category}</td>
                            <td>{e.description || '—'}</td>
                            <td className="text-xs">{[
                                ...(e.transactions || []).filter(transaction => transaction.type === 'debit').map(transaction => `${transaction.account?.name || 'Account'}: ${money(transaction.amount)}`),
                                e.advance_user && Number(e.staff_advance_amount) > 0 ? `${e.advance_user.name}: ${money(e.staff_advance_amount)} staff advance` : null,
                                e.vendor && Number(e.vendor_advance_amount) > 0 ? `${e.vendor.company_name || e.vendor.name}: ${money(e.vendor_advance_amount)} vendor advance` : null,
                            ].filter(Boolean).join(' · ') || '—'}</td>
                            <td className="text-right font-black">{money(e.amount)}</td>
                        </tr>)}</tbody>
                    </table>
                    {!expenses.length && <p className="py-8 text-center text-slate-400">No expenses in this period.</p>}
                </div>
                {listPagination(expenses, 'expenses')}
            </Card>
        </div>}

        {showQuickVendorModal && <div className="fixed inset-0 z-[130] flex items-center justify-center bg-slate-950/70 p-4" onClick={() => setShowQuickVendorModal(false)}>
            <div className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-2xl" onClick={e => e.stopPropagation()}>
                <div className="mb-4 flex items-start justify-between gap-3">
                    <div><h3 className="text-lg font-black text-slate-900">Add supplier</h3><p className="text-xs text-slate-500">Create the supplier and attach it to this inventory purchase.</p></div>
                    <button type="button" onClick={() => setShowQuickVendorModal(false)} className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100" aria-label="Close supplier form"><i className="fa-solid fa-xmark" /></button>
                </div>
                <form className="space-y-3" onSubmit={createQuickVendor}>
                    <Field title="Supplier name"><input required autoFocus className={input} value={quickVendor.name} onChange={e => setQuickVendor(prev => ({ ...prev, name: e.target.value }))} /></Field>
                    <Field title="Company name (optional)"><input className={input} value={quickVendor.company_name} onChange={e => setQuickVendor(prev => ({ ...prev, company_name: e.target.value }))} /></Field>
                    <Field title="Phone (optional)"><input type="tel" className={input} value={quickVendor.phone} onChange={e => setQuickVendor(prev => ({ ...prev, phone: e.target.value }))} /></Field>
                    <Field title="Address (optional)"><textarea rows="2" className={input} value={quickVendor.address} onChange={e => setQuickVendor(prev => ({ ...prev, address: e.target.value }))} /></Field>
                    {Object.values(quickVendorErrors).flat().map((message, index) => <p key={index} className="text-xs font-bold text-rose-600">{message}</p>)}
                    <div className="flex justify-end gap-2 pt-2">
                        <button type="button" onClick={() => setShowQuickVendorModal(false)} className="rounded-xl border px-4 py-2 text-sm font-bold">Cancel</button>
                        <button type="submit" disabled={savingQuickVendor} className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-extrabold text-white disabled:opacity-50">{savingQuickVendor ? 'Saving…' : 'Create and select supplier'}</button>
                    </div>
                </form>
            </div>
        </div>}
        {showingPurchase && <div className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/70 p-3 sm:p-6" onClick={() => setShowingPurchase(null)}><div className="flex max-h-[94vh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl bg-slate-50 shadow-2xl" onClick={e => e.stopPropagation()}>
            <header className="flex items-center justify-between bg-slate-900 px-5 py-4 text-white"><div><h3 className="text-lg font-black">Purchase {showingPurchase.reference || `#${showingPurchase.id}`}</h3><p className="text-xs text-slate-300">{showingPurchase.document_date} · {showingPurchase.vendor?.company_name || showingPurchase.vendor?.name || showingPurchase.party_name || 'Supplier not specified'}</p></div><button type="button" title="Close details" aria-label="Close details" onClick={() => setShowingPurchase(null)} className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/10"><i className="fa-solid fa-xmark" /></button></header>
            <div className="min-h-0 space-y-4 overflow-y-auto p-4 sm:p-6">
                <DetailSection title="Purchased items"><div className="overflow-x-auto"><table className="w-full min-w-[600px] text-left text-sm"><thead className="text-xs uppercase text-slate-500"><tr><th className="py-2">Product</th><th>Quantity bought / stock received</th><th>Unit cost</th><th>Line total</th></tr></thead><tbody>{(showingPurchase.items || []).map(row => <tr key={row.id} className="border-t border-slate-100"><td className="py-3 font-bold">{row.product?.name || 'Product'}</td><td>{purchaseQuantity(row)} {purchaseUnit(row)}<span className="block text-xs text-slate-400">Stock: {row.quantity} {row.product?.unit}</span></td><td>{money(row.unit_price)} / {purchaseUnit(row)}</td><td>{money(row.line_total)}</td></tr>)}</tbody></table></div></DetailSection>
                <DetailSection title="Bill and payment summary"><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{[['Items subtotal', showingPurchase.subtotal], ['Discount', showingPurchase.discount], ['Conveyance', showingPurchase.conveyance_cost], ['Other landed cost', showingPurchase.other_cost], ['Bill total', showingPurchase.total], ['Paid', showingPurchase.paid_amount], ['Staff advance', showingPurchase.staff_advance_amount], ['Supplier advance', showingPurchase.vendor_advance_amount], ['Outstanding due', showingPurchase.due_amount]].map(([title, value]) => <div key={title} className="rounded-xl bg-white p-3"><p className="text-[10px] font-black uppercase text-slate-400">{title}</p><p className="font-black text-slate-800">{money(value)}</p>{title === 'Staff advance' && Number(value) > 0 && <span className="text-xs text-slate-500">{showingPurchase.advance_user?.name}</span>}</div>)}</div></DetailSection>
                <DetailSection title="Account payments"><div className="space-y-2">{(showingPurchase.transactions || []).filter(t => t.type === 'debit').map(t => <div key={t.id} className="flex justify-between rounded-xl bg-white p-3 text-sm"><span className="font-bold">{t.account?.name || 'Account'} <span className="font-normal text-slate-400">· {t.transaction_date}</span></span><span className="font-black">{money(t.amount)}</span></div>)}{!(showingPurchase.transactions || []).some(t => t.type === 'debit') && Number(showingPurchase.staff_advance_amount || 0) <= 0 && Number(showingPurchase.vendor_advance_amount || 0) <= 0 && <p className="text-sm text-slate-400">No payment recorded yet.</p>}{showingPurchase.notes && <p className="mt-3 text-sm text-slate-600">Notes: {showingPurchase.notes}</p>}</div></DetailSection>
            </div>
        </div></div>}
        {showingProduct && <div className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/70 p-3 sm:p-6" onClick={()=>setShowingProduct(false)}><div className="flex max-h-[94vh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-slate-50 shadow-2xl" onClick={e=>e.stopPropagation()}><header className="flex shrink-0 items-center justify-between bg-slate-900 px-5 py-4 text-white sm:px-7"><div className="flex items-center gap-3"><span className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-500"><i className="fa-solid fa-box-open" /></span><div><h3 className="text-lg font-black">{productDetails?.product?.name || 'Product details'}</h3><p className="text-xs font-semibold text-slate-300">Complete product, stock, purchase, production and sales history</p></div></div><button type="button" title="Close details" aria-label="Close details" onClick={()=>setShowingProduct(false)} className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 transition hover:bg-white/20"><i className="fa-solid fa-xmark" /></button></header>{loadingProductDetails ? <div className="flex min-h-56 items-center justify-center gap-3 text-sm font-bold text-slate-500"><i className="fa-solid fa-spinner fa-spin" /> Loading full product history…</div> : productDetails?.product && (() => { const p=productDetails.product; return <div className="min-h-0 space-y-4 overflow-y-auto p-4 sm:p-6"><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[['Stock on hand',`${p.stock_quantity} ${p.unit}`],['Average cost / unit',money(p.cost_price)],['Selling price',money(p.selling_price)],['Stock value',money(Number(p.stock_quantity)*Number(p.cost_price))]].map(([title,value])=><div key={title} className="rounded-2xl border border-slate-200 bg-white p-4"><p className="text-[10px] font-black uppercase tracking-wide text-slate-500">{title}</p><p className="mt-1 text-lg font-black text-slate-900">{value}</p></div>)}</div><DetailSection title="Product information"><div className="grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-3">{[['Product name',p.name],['SKU / barcode',p.sku||'—'],['Category',p.category||'Uncategorised'],['Unit',p.unit],['Reorder level',`${p.reorder_level} ${p.unit}`],['Status',p.is_active?'Active':'Inactive / archived'],['Created',p.created_at?new Date(p.created_at).toLocaleString():'—'],['Last updated',p.updated_at?new Date(p.updated_at).toLocaleString():'—']].map(([key,value])=><div key={key}><span className="block text-[10px] font-bold uppercase text-slate-400">{key}</span><span className="font-bold text-slate-800">{value}</span></div>)}</div></DetailSection><DetailSection title={`Purchase & sales lines (${productDetails.documents.length})`}>{productDetails.documents.length?<div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-xs"><thead className="text-[10px] uppercase text-slate-500"><tr><th className="py-2">Date / reference</th><th>Type</th><th>Supplier / customer</th><th>Qty</th><th>Unit price</th><th>Line total</th><th>Invoice total / due</th></tr></thead><tbody>{productDetails.documents.map(line=><tr key={line.id} className="border-t border-slate-100"><td className="py-2">{line.document?.document_date}<span className="block text-slate-400">{line.document?.reference||`#${line.shop_document_id}`}</span></td><td className="capitalize">{line.document?.type}</td><td>{line.document?.party_name||'—'}</td><td>{line.quantity} {p.unit}</td><td>{money(line.unit_price)}</td><td>{money(line.line_total)}</td><td>{money(line.document?.total)}<span className="block text-amber-700">Due {money(line.document?.due_amount)}</span></td></tr>)}</tbody></table></div>:<p className="text-sm text-slate-400">No purchase or sales lines recorded.</p>}</DetailSection><DetailSection title={`Production as a raw material (${productDetails.production_inputs.length})`}>{productDetails.production_inputs.length?<div className="overflow-x-auto"><table className="w-full min-w-[560px] text-left text-xs"><thead className="text-[10px] uppercase text-slate-500"><tr><th className="py-2">Date / batch</th><th>Finished product</th><th>Quantity used</th><th>Unit cost</th><th>Material cost</th></tr></thead><tbody>{productDetails.production_inputs.map(row=><tr key={row.id} className="border-t border-slate-100"><td className="py-2">{row.production?.production_date}<span className="block text-slate-400">{row.production?.reference||`Batch #${row.shop_production_id}`}</span></td><td>{row.production?.product?.name}</td><td>{row.quantity} {p.unit}</td><td>{money(row.unit_cost)}</td><td>{money(row.total_cost)}</td></tr>)}</tbody></table></div>:<p className="text-sm text-slate-400">This product has not been consumed in production.</p>}</DetailSection><DetailSection title={`Production as a finished product (${productDetails.production_outputs.length})`}>{productDetails.production_outputs.length?<div className="space-y-3">{productDetails.production_outputs.map(batch=><div key={batch.id} className="overflow-x-auto rounded-xl border border-slate-100 p-3"><div className="mb-2 flex flex-wrap justify-between gap-2 text-xs"><strong>{batch.production_date} · {batch.reference||`Batch #${batch.id}`}</strong><span>Produced {batch.quantity_produced} {p.unit} · Materials {money(batch.material_cost)} · Labor {money(batch.labor_cost)} · Packaging {money(batch.packaging_cost)} · Conveyance {money(batch.conveyance_cost)} · Other {money(batch.other_cost)} · Total {money(batch.total_cost)} · Unit {money(batch.unit_cost)}</span></div><p className="text-xs text-slate-500">Materials: {batch.items?.map(item=>`${item.product?.name}: ${item.quantity} × ${money(item.unit_cost)}`).join(' · ')||'—'}</p></div>)}</div>:<p className="text-sm text-slate-400">No production batches recorded for this product.</p>}</DetailSection><DetailSection title={`Stock movement history (${productDetails.movements.length})`}>{productDetails.movements.length?<div className="overflow-x-auto"><table className="w-full min-w-[650px] text-left text-xs"><thead className="text-[10px] uppercase text-slate-500"><tr><th className="py-2">Date</th><th>Movement</th><th>Quantity change</th><th>Unit cost</th><th>Reason</th></tr></thead><tbody>{productDetails.movements.map(m=><tr key={m.id} className="border-t border-slate-100"><td className="py-2">{m.movement_date}</td><td className="capitalize">{m.kind.replaceAll('_',' ')}</td><td className={Number(m.quantity_change)<0?'font-bold text-rose-600':'font-bold text-emerald-700'}>{Number(m.quantity_change)>0?'+':''}{m.quantity_change} {p.unit}</td><td>{money(m.unit_cost)}</td><td>{m.reason||'—'}</td></tr>)}</tbody></table></div>:<p className="text-sm text-slate-400">No stock movements recorded.</p>}</DetailSection></div>})()}</div></div>}
        {docPayment && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/50 p-4" onClick={() => setDocPayment(null)}>
            <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl" onClick={e => e.stopPropagation()}>
                <h3 className="text-lg font-black">Settle {docPayment.type} balance</h3>
                <p className="mb-4 text-sm text-slate-500">Outstanding: {money(docPayment.due_amount)}</p>
                <form className="space-y-3" onSubmit={e => {
                    e.preventDefault();
                    const amount = Number(payment.data.amount || 0);
                    if (dueStaffAdvance + dueVendorAdvance > amount + 0.005) return Swal.fire('Allocation error', 'Advance allocations cannot exceed the payment amount.', 'warning');
                    if (docPayment.type === 'purchase' && dueStaffAdvance > 0 && !payment.data.advance_user_id) return Swal.fire('Required', 'Select the staff member whose advance will be used.', 'warning');
                    if (docPayment.type === 'purchase' && dueVendorAdvance > 0 && !docPayment.vendor_id) return Swal.fire('Required', 'This purchase needs a registered supplier to use vendor advance.', 'warning');
                    const accountAmount = Math.max(0, Math.round((amount - dueStaffAdvance - dueVendorAdvance) * 100) / 100);
                    const incomplete = (payment.data.account_payments || []).some(row => (row.account_id || Number(row.amount || 0) > 0) && (!row.account_id || Number(row.amount || 0) <= 0));
                    const hasAccount = (payment.data.account_payments || []).some(row => row.account_id && Number(row.amount || 0) > 0);
                    if (accountAmount > 0 && (incomplete || !hasAccount || Math.abs(dueAccountAllocated - accountAmount) >= 0.005)) return Swal.fire('Allocation required', `Allocate exactly ${money(accountAmount)} across account(s).`, 'warning');
                    payment.post(route('admin.shop.documents.payments.store', docPayment.id), {
                        onSuccess: () => {
                            setDocPayment(null);
                            payment.reset();
                            payment.setData({ amount: '', account_id: '', account_payments: [{ account_id: '', amount: '' }], advance_user_id: '', staff_advance_amount: '0', vendor_advance_amount: '0', date: today });
                        },
                    });
                }}>
                    <div className="grid gap-3 sm:grid-cols-2">
                        <Field title="Amount to pay"><input required type="number" min="0.01" max={docPayment.due_amount} step="0.01" className={input} value={payment.data.amount} onChange={e => updateDuePayment('amount', e.target.value)} /></Field>
                        <Field title="Payment date"><input required type="date" className={input} value={payment.data.date} onChange={e => payment.setData('date', e.target.value)} /></Field>
                    </div>
                    {docPayment.type === 'purchase' && <section className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/50 p-3">
                        <p className="text-xs font-black uppercase tracking-wide text-emerald-900">Split payment sources</p>
                        <div className="grid gap-3 sm:grid-cols-2">
                            <Field title="Staff advance amount"><input type="number" min="0" step="0.01" className={input} value={payment.data.staff_advance_amount} onChange={e => updateDuePayment('staff_advance_amount', e.target.value)} /></Field>
                            <Field title="Staff member"><Select options={advanceUserOptions} value={payment.data.advance_user_id || ''} onChange={option => payment.setData('advance_user_id', option?.value || '')} placeholder="Choose staff with advance" isSearchable isClearable /></Field>
                        </div>
                        <div className="grid gap-3 sm:grid-cols-2">
                            <Field title="Supplier advance amount"><input type="number" min="0" step="0.01" className={input} value={payment.data.vendor_advance_amount} onChange={e => updateDuePayment('vendor_advance_amount', e.target.value)} /></Field>
                            <div className="self-end rounded-xl border border-slate-200 bg-white p-3 text-xs font-semibold text-slate-600">Supplier wallet balance: {money(docPayment.vendor?.wallet_balance)}</div>
                        </div>
                    </section>}
                    <div>
                        <p className={label}>Account allocation · Remaining {money(dueAccountAmount)}</p>
                        {dueAccountAmount > 0
                            ? <AccountAllocationFields
                                accounts={accounts}
                                rows={payment.data.account_payments || []}
                                total={dueAccountAmount}
                                onChange={rows => {
                                    const wasUnassignedSingleAccount = rows.length === 1 && rows[0]?.account_id && !payment.data.account_payments?.[0]?.account_id && Number(rows[0]?.amount || 0) <= 0;
                                    const normalized = wasUnassignedSingleAccount ? [{ ...rows[0], amount: dueAccountAmount.toFixed(2) }] : rows;
                                    payment.setData(prev => ({ ...prev, account_payments: normalized, account_id: normalized[0]?.account_id || '' }));
                                }}
                            />
                            : <p className="rounded-xl bg-slate-50 p-3 text-xs font-semibold text-slate-500">Advance allocations cover this payment.</p>}
                    </div>
                    {Object.values(payment.errors).map((message, index) => <p key={index} className="text-xs font-bold text-rose-600">{message}</p>)}
                    <div className="flex justify-end gap-2 pt-2"><button type="button" onClick={() => setDocPayment(null)} className="rounded-xl border px-4 py-2 font-bold">Cancel</button><Submit processing={payment.processing}>Save payment</Submit></div>
                </form>
            </div>
        </div>}
    </main></AdminLayout>;
}
