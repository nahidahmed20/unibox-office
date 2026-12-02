<?php

namespace App\Observers;

use App\Models\{Asset, Investment, InvestmentPayment, Loan, LoanPayment, Transaction};
use Illuminate\Database\Eloquent\Model;

/** Keeps the transaction list in sync; account balances are handled by the source controllers. */
class AccountMovementObserver
{
    private static ?\WeakMap $suppressed = null;

    public static function suppress(Model $source): void
    {
        self::$suppressed ??= new \WeakMap();
        self::$suppressed[$source] = true;
    }

    public function saved(Model $source): void
    {
        if (self::$suppressed && isset(self::$suppressed[$source])) {
            unset(self::$suppressed[$source]);
            return;
        }

        $amount = match (true) {
            $source instanceof Asset => $source->purchase_price,
            $source instanceof Investment => $source->amount,
            $source instanceof InvestmentPayment => $source->total_amount,
            $source instanceof Loan => $source->amount,
            $source instanceof LoanPayment => $source->total_amount,
        };
        $key = ['transactionable_type' => $source->getMorphClass(), 'transactionable_id' => $source->id];
        if (!$source->account_id || $amount <= 0) {
            Transaction::where($key)->delete();
            return;
        }
        $date = match (true) {
            $source instanceof Asset => $source->purchase_date,
            $source instanceof Investment, $source instanceof Loan => $source->date,
            default => $source->payment_date,
        };
        $description = $source instanceof Asset ? 'Asset purchase: '.$source->name
            : ($source instanceof Loan ? 'Loan received from '.$source->lender?->name
                : ($source instanceof LoanPayment ? 'Loan repayment to '.$source->loan?->lender?->name
                    : ($source instanceof Investment ? 'Investment received from ' : 'Investment return paid to ').$source->investor?->name));
        Transaction::updateOrCreate($key, [
            'account_id' => $source->account_id,
            'type' => $source instanceof Investment || $source instanceof Loan ? 'credit' : 'debit',
            'amount' => $amount, 'bank_charge' => 0,
            'transaction_date' => $date ?: $source->created_at->toDateString(), 'description' => $description,
        ]);
    }

    public function deleted(Model $source): void
    {
        Transaction::where('transactionable_type', $source->getMorphClass())->where('transactionable_id', $source->id)->delete();
    }
}
