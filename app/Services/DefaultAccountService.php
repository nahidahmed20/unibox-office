<?php

namespace App\Services;

use App\Models\Account;
use Illuminate\Validation\ValidationException;

class DefaultAccountService
{
    public function active(): ?Account
    {
        return Account::where('is_active', true)
            ->orderByDesc('is_default')
            ->orderBy('id')
            ->first();
    }

    public function requireActive(): Account
    {
        return $this->active() ?? throw ValidationException::withMessages([
            'account_id' => 'No active account is available. Activate an account before recording this transaction.',
        ]);
    }

    public function assign(Account $account): void
    {
        if (!Account::whereKey($account->getKey())->where('is_active', true)->exists()) {
            throw ValidationException::withMessages([
                'account_id' => 'Only active accounts can be set as the default account.',
            ]);
        }

        Account::where('is_default', true)->update(['is_default' => false]);
        $account->update(['is_default' => true]);
    }
}
