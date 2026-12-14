import React, { useState } from 'react';
import PortalSelect from '@/Components/PortalSelect';

export default function DefaultAccountField({ accounts = [], value, onChange, error }) {
    const [showChoices, setShowChoices] = useState(false);
    const selectedAccount = accounts.find(account => String(account.id) === String(value));
    const options = accounts.map(account => ({
        value: account.id,
        label: `${account.name} (Balance: ৳${Number(account.current_balance || 0).toLocaleString('en-IN')})`,
    }));

    return (
        <div>
            {showChoices || !value ? (
                <PortalSelect
                    options={options}
                    value={value || ''}
                    onChange={option => {
                        const nextValue = option?.value || '';
                        onChange(nextValue);
                        setShowChoices(!nextValue);
                    }}
                    placeholder="Search account..."
                    isClearable
                    className="w-full"
                    aria-label="Select account"
                />
            ) : (
                <div className="flex min-h-[42px] items-center gap-3 rounded-xl border border-indigo-100 bg-white px-3.5 py-2.5">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                        <i className="fa-solid fa-building-columns text-xs" aria-hidden="true"></i>
                    </span>
                    <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-bold text-slate-800">{selectedAccount?.name || 'No active account available'}</span>
                        <span className="block text-[11px] font-medium text-slate-500">
                            {selectedAccount ? `Payment account · Balance ৳${Number(selectedAccount.current_balance || 0).toLocaleString('en-IN')}` : 'No account selected'}
                        </span>
                    </span>
                    {accounts.length > 1 && (
                        <button
                            type="button"
                            onClick={() => setShowChoices(true)}
                            aria-expanded="false"
                            className="shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-bold text-indigo-700 transition hover:bg-indigo-50 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                        >
                            Change
                        </button>
                    )}
                </div>
            )}
            {error && <p className="mt-1.5 text-[11px] font-bold text-rose-600">{error}</p>}
        </div>
    );
}
