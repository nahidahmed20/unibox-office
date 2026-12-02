import React from "react";
import PortalSelect from '@/Components/PortalSelect';

export default function AccountAllocationFields({ accounts = [], rows = [], onChange, total, allowCharges = false }) {
    const update = (index, key, value) => onChange(rows.map((row, i) => i === index ? { ...row, [key]: value } : row));
    const addRow = () => onChange([...rows, { account_id: "", amount: "", bank_charge: "" }]);
    const removeRow = (index) => onChange(rows.filter((_, i) => i !== index));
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
                <p className="text-sm font-bold text-slate-700">Account allocations</p>
                <button
                    type="button"
                    onClick={addRow}
                    aria-label="Add account"
                    title="Add account"
                    className="flex h-9 w-9 items-center justify-center rounded-lg text-indigo-600 transition hover:bg-indigo-50 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                >
                    <i className="fa-solid fa-plus" aria-hidden="true"></i>
                </button>
            </div>
            {rows.map((row, index) => (
                <div key={index} className={`grid gap-2 ${allowCharges ? "grid-cols-1 md:grid-cols-4" : "grid-cols-1 md:grid-cols-3"}`}>
                    <PortalSelect
                        options={accountOptions}
                        value={row.account_id || ''}
                        onChange={option => update(index, "account_id", option?.value || '')}
                        placeholder="Search and select account..."
                        isClearable
                        className="w-full"
                    />
                    <input type="number" min={expected > 0 ? "0.01" : "0"} step="0.01" className="rounded-lg border-slate-300 text-sm" placeholder="Amount" value={row.amount} onChange={(e) => update(index, "amount", e.target.value)} />
                    {allowCharges && <input type="number" min="0" step="0.01" className="rounded-lg border-slate-300 text-sm" placeholder="Bank charge" value={row.bank_charge ?? ""} onChange={(e) => update(index, "bank_charge", e.target.value)} />}
                    <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>Balance: {Number(accounts.find((account) => Number(account.id) === Number(row.account_id))?.current_balance || 0).toLocaleString()}</span>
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
            ))}
            <p className={`text-xs font-semibold ${matches ? "text-emerald-700" : "text-amber-700"}`}>
                {expected <= 0 ? 'No account payment to allocate.' : hasUnassignedAmount ? 'Select an account for every payment amount.' : matches ? 'Payment fully allocated across accounts.' : `Allocated ${allocated.toFixed(2)} of ${expected.toFixed(2)} paid.`}
            </p>
        </div>
    );
}
