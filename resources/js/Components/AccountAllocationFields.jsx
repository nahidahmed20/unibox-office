import React, { useState } from "react";
import PortalSelect from '@/Components/PortalSelect';

export default function AccountAllocationFields({ accounts = [], rows = [], onChange, total, allowCharges = false, alwaysShowAccountSelect = false }) {
    const [accountChoicesOpen, setAccountChoicesOpen] = useState(false);
    const update = (index, key, value) => {
        const nextRows = rows.map((row, i) => i === index ? { ...row, [key]: value } : row);
        onChange(nextRows);
    };
    const addRow = () => {
        setAccountChoicesOpen(true);
        onChange([...rows, { account_id: "", amount: "", bank_charge: "" }]);
    };
    const removeRow = (index) => {
        onChange(rows.filter((_, i) => i !== index));
    };
    const allocated = rows.reduce((sum, row) => sum + (Number(row.amount) || 0), 0);
    const expected = Number(total) || 0;
    const hasUnassignedAmount = rows.some(row => Number(row.amount) > 0 && !row.account_id);
    const matches = expected > 0 && !hasUnassignedAmount && rows.some(row => row.account_id && Number(row.amount) > 0) && Math.abs(allocated - expected) < 0.005;
    const accountOptions = accounts.map(account => ({
        value: account.id,
        label: `${account.name} (Balance: ${Number(account.current_balance || 0).toLocaleString()})`,
    }));

    return (
        <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center justify-between">
                <div>
                    <p className="text-sm font-bold text-slate-700">Payment account</p>
                    <p className="mt-0.5 text-xs text-slate-500">
                        Select an account for each payment allocation.
                    </p>
                </div>
                {!alwaysShowAccountSelect && (
                    <button
                        type="button"
                        onClick={() => setAccountChoicesOpen(value => !value)}
                        aria-expanded={accountChoicesOpen}
                        className="rounded-lg px-2.5 py-1.5 text-xs font-bold text-indigo-700 transition hover:bg-indigo-50 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                    >
                        {accountChoicesOpen ? 'Hide account choices' : 'Change account'}
                    </button>
                )}
            </div>
            {rows.length === 0 && (
                <p className="rounded-lg border border-dashed border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-500">No account allocation added yet.</p>
            )}
            {rows.map((row, index) => {
                const selectedAccount = accounts.find(account => Number(account.id) === Number(row.account_id));
                return (
                    <div key={index} className={`grid gap-2 ${allowCharges ? "grid-cols-1 md:grid-cols-4" : "grid-cols-1 md:grid-cols-3"}`}>
                    {alwaysShowAccountSelect || accountChoicesOpen || !row.account_id ? (
                        <PortalSelect
                            options={accountOptions}
                            value={row.account_id || ''}
                            onChange={option => {
                                update(index, "account_id", option?.value || '');
                                if (!alwaysShowAccountSelect) setAccountChoicesOpen(false);
                            }}
                            placeholder="Search and select account..."
                            isClearable
                            className="w-full"
                        />
                    ) : (
                        <div className="flex min-h-[42px] items-center gap-2 rounded-lg border border-indigo-100 bg-white px-3 py-2 text-sm font-bold text-slate-800">
                            <i className="fa-solid fa-building-columns text-indigo-500" aria-hidden="true"></i>
                            <span className="min-w-0 flex-1 truncate">{selectedAccount?.name || 'No account selected'}</span>
                        </div>
                    )}
                    <input type="number" min={expected > 0 ? "0.01" : "0"} step="0.01" className="rounded-lg border-slate-300 text-sm" placeholder="Amount" value={row.amount} onChange={(e) => update(index, "amount", e.target.value)} />
                    {allowCharges && <input type="number" min="0" step="0.01" className="rounded-lg border-slate-300 text-sm" placeholder="Bank charge" value={row.bank_charge ?? ""} onChange={(e) => update(index, "bank_charge", e.target.value)} />}
                    <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>Balance: {Number(selectedAccount?.current_balance || 0).toLocaleString()}</span>
                        {rows.length > 1 && (
                            <button
                                type="button"
                                onClick={() => removeRow(index)}
                                aria-label={`Remove account allocation ${index + 1}`}
                                title="Remove account"
                                className="flex h-8 w-8 items-center justify-center rounded-lg text-rose-600 transition hover:bg-rose-50 focus:outline-none focus:ring-2 focus:ring-rose-500/30"
                            >
                                <i className="fa-solid fa-trash-can" aria-hidden="true"></i>
                            </button>
                        )}
                    </div>
                </div>
                );
            })}
            <button type="button" onClick={addRow} className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-bold text-indigo-700 transition hover:bg-indigo-50 focus:outline-none focus:ring-2 focus:ring-indigo-500/30">
                <i className="fa-solid fa-plus" aria-hidden="true"></i> {rows.length === 0 ? 'Add account allocation' : 'Split across accounts'}
            </button>
            <p className={`text-xs font-semibold ${matches ? "text-emerald-700" : "text-amber-700"}`}>
                {expected <= 0 ? 'No account payment to allocate.' : hasUnassignedAmount ? 'Select an account for each payment amount.' : matches ? 'Payment fully allocated.' : `Allocated ${allocated.toFixed(2)} of ${expected.toFixed(2)} paid.`}
            </p>
        </div>
    );
}
