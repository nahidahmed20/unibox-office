<?php

namespace App\Http\Controllers;

use App\Models\Account;
use App\Models\EmployeeProfile;
use App\Models\Loan;
use App\Models\LoanLender;
use App\Models\LoanPayment;
use App\Models\Transaction;
use App\Observers\AccountMovementObserver;
use App\Services\AccountAllocationService;
use App\Support\Pagination;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

class LoanController extends Controller
{
    public function index(Request $request)
    {
        $request->validate([
            'start_date' => ['nullable', 'date'],
            'end_date' => ['nullable', 'date', 'after_or_equal:start_date'],
        ]);

        $query = Loan::query();

        if ($request->filled('start_date')) {
            $query->whereDate('date', '>=', $request->start_date);
        }
        if ($request->filled('end_date')) {
            $query->whereDate('date', '<=', $request->end_date);
        }
        if ($request->filled('search')) {
            $search = $request->string('search')->toString();
            $query->where(function ($builder) use ($search) {
                $builder->whereHas('lender', fn ($lender) => $lender->where('name', 'like', "%{$search}%"))
                    ->orWhere('purpose', 'like', "%{$search}%");
            });
        }

        $filteredLoanIds = (clone $query)->select('loans.id');
        $totalBorrowed = (clone $query)->sum('amount');
        $totalPrincipalReturned = LoanPayment::whereIn('loan_id', (clone $filteredLoanIds))->sum('principal_amount');
        $totalInterestPaid = LoanPayment::whereIn('loan_id', (clone $filteredLoanIds))->sum('interest_amount');
        $totalDue = max((float) $totalBorrowed - (float) $totalPrincipalReturned, 0);
        $lenderQuery = LoanLender::whereIn(
            'id',
            (clone $query)->select('loan_lender_id')->distinct()
        );
        $perPage = $request->input('per_page') === 'all'
            ? max((clone $lenderQuery)->count(), 1)
            : Pagination::perPage($request, $lenderQuery);

        $loans = (clone $lenderQuery)
            ->with(['loans' => function ($loanQuery) use ($filteredLoanIds) {
                $loanQuery->whereIn('loans.id', (clone $filteredLoanIds))
                    ->with(['account', 'lender.employeeProfile.user'])
                    ->withSum('payments as principal_returned', 'principal_amount')
                    ->withSum('payments as interest_paid', 'interest_amount')
                    ->orderBy('date')
                    ->orderBy('id');
            }])
            ->orderBy('name')
            ->paginate($perPage)
            ->withQueryString();

        $pageLoans = $loans->getCollection()->flatMap(fn (LoanLender $lender) => $lender->loans);
        $pageLoanIds = $pageLoans->pluck('id');
        $credits = Transaction::where('transactionable_type', Loan::class)
            ->whereIn('transactionable_id', $pageLoanIds)
            ->where('type', 'credit')
            ->orderBy('id')
            ->get()
            ->groupBy('transactionable_id');
        $payments = LoanPayment::with('account')
            ->whereIn('loan_id', $pageLoanIds)
            ->orderBy('payment_date')
            ->orderBy('id')
            ->get()
            ->groupBy('loan_id');
        $paymentTransactions = Transaction::with('account:id,name')
            ->where('transactionable_type', LoanPayment::class)
            ->whereIn('transactionable_id', $payments->flatten()->pluck('id'))
            ->where('type', 'debit')
            ->orderBy('id')
            ->get()
            ->groupBy('transactionable_id');

        $loans->getCollection()->each(function (LoanLender $lender) use ($credits, $payments, $paymentTransactions) {
            $lender->loans->each(function (Loan $loan) use ($credits, $payments, $paymentTransactions) {
                $loan->due_amount = max((float) $loan->amount - (float) $loan->principal_returned, 0);
                $loan->status = $loan->due_amount <= 0 ? 'fully_paid' : 'active';
                $loan->account_payments = ($credits[$loan->id] ?? collect())->map(fn (Transaction $transaction) => [
                    'account_id' => $transaction->account_id,
                    'amount' => (float) $transaction->amount,
                ])->values();
                $loan->payment_history = ($payments[$loan->id] ?? collect())->map(function (LoanPayment $payment) use ($paymentTransactions) {
                    $payment->account_payments = ($paymentTransactions[$payment->id] ?? collect())->map(fn (Transaction $transaction) => [
                        'account_id' => $transaction->account_id,
                        'account' => $transaction->account,
                        'amount' => (float) $transaction->amount,
                    ])->values();

                    return $payment;
                })->values();
            });

            $lender->total_borrowed = (float) $lender->loans->sum('amount');
            $lender->principal_returned = (float) $lender->loans->sum('principal_returned');
            $lender->interest_paid = (float) $lender->loans->sum('interest_paid');
            $lender->due_amount = max($lender->total_borrowed - $lender->principal_returned, 0);
            $lender->status = $lender->due_amount <= 0 ? 'fully_paid' : 'active';
        });

        $accounts = Account::where('is_active', true)->get(['id', 'name', 'current_balance']);
        $employees = EmployeeProfile::whereNull('deleted_at')
            ->whereHas('user', fn ($builder) => $builder->where('status', 'active'))
            ->with('user:id,name')
            ->orderBy('id')
            ->get(['id', 'user_id', 'employee_id_code'])
            ->map(fn (EmployeeProfile $profile) => [
                'id' => $profile->id,
                'name' => $profile->user?->name,
                'employee_id_code' => $profile->employee_id_code,
            ])
            ->filter(fn ($employee) => filled($employee['name']))
            ->values();
        $otherLenders = LoanLender::where('source', 'other')->orderBy('name')->get(['name', 'phone']);

        return Inertia::render('Admin/Loans/Index', [
            'loans' => $loans,
            'accounts' => $accounts,
            'employees' => $employees,
            'otherLenders' => $otherLenders,
            'filters' => $request->only(['search', 'per_page', 'start_date', 'end_date']),
            'totalBorrowed' => $totalBorrowed,
            'totalDue' => $totalDue,
            'totalPrincipalReturned' => $totalPrincipalReturned,
            'totalInterestPaid' => $totalInterestPaid,
        ]);
    }

    public function store(Request $request)
    {
        $validated = $this->validatedLoanInput($request);
        $allocations = app(AccountAllocationService::class)->fromRequest($validated, (float) $validated['amount']);
        $validated['account_id'] = $allocations[0]['account_id'];

        DB::transaction(function () use ($validated, $allocations) {
            $lender = $this->resolveLender($validated);
            $loan = new Loan([
                'loan_lender_id' => $lender->id,
                'account_id' => $validated['account_id'],
                'amount' => $validated['amount'],
                'date' => $validated['date'],
                'purpose' => $validated['purpose'],
                'note' => $validated['note'],
                'status' => 'active',
            ]);
            AccountMovementObserver::suppress($loan);
            $loan->save();

            app(AccountAllocationService::class)->replace(
                $loan,
                $allocations,
                'credit',
                $validated['date'],
                'Loan received from '.$lender->name.($validated['purpose'] ? " ({$validated['purpose']})" : '')
            );
        });

        return redirect()->back()->with('success', 'Loan recorded successfully.');
    }

    public function update(Request $request, Loan $loan)
    {
        $validated = $this->validatedLoanInput($request);
        $allocations = app(AccountAllocationService::class)->fromRequest($validated, (float) $validated['amount']);
        $validated['account_id'] = $allocations[0]['account_id'];

        DB::transaction(function () use ($validated, $allocations, $loan) {
            $loan = Loan::lockForUpdate()->findOrFail($loan->id);
            $principalReturned = (float) $loan->payments()->sum('principal_amount');
            if ((float) $validated['amount'] < $principalReturned) {
                throw ValidationException::withMessages([
                    'amount' => "Loan amount cannot be less than principal already returned ({$principalReturned}).",
                ]);
            }

            $service = app(AccountAllocationService::class);
            $this->reverseLoanCredit($loan, $service);
            $lender = $this->resolveLender($validated);

            AccountMovementObserver::suppress($loan);
            $loan->update([
                'loan_lender_id' => $lender->id,
                'account_id' => $validated['account_id'],
                'amount' => $validated['amount'],
                'date' => $validated['date'],
                'purpose' => $validated['purpose'],
                'note' => $validated['note'],
                'status' => (float) $validated['amount'] <= $principalReturned ? 'fully_paid' : 'active',
            ]);

            $service->replace(
                $loan,
                $allocations,
                'credit',
                $validated['date'],
                'Loan received from '.$lender->name.($validated['purpose'] ? " ({$validated['purpose']})" : '')
            );
        });

        return redirect()->back()->with('success', 'Loan updated successfully.');
    }

    public function destroy(Loan $loan)
    {
        DB::transaction(function () use ($loan) {
            $loan = Loan::lockForUpdate()->findOrFail($loan->id);
            if ($loan->payments()->exists()) {
                throw ValidationException::withMessages([
                    'error' => 'This loan has repayment history and cannot be deleted.',
                ]);
            }

            $this->reverseLoanCredit($loan, app(AccountAllocationService::class));
            $loan->delete();
        });

        return redirect()->back()->with('success', 'Loan record deleted.');
    }

    public function repay(Request $request, Loan $loan)
    {
        $validated = $request->validate([
            'account_id' => 'nullable|exists:accounts,id',
            'account_payments' => 'nullable|array',
            'principal_amount' => 'required|numeric|min:0',
            'interest_amount' => 'required|numeric|min:0',
            'payment_date' => 'required|date',
            'note' => 'nullable|string',
        ]);
        $validated += ['note' => null];
        $totalPayable = (float) $validated['principal_amount'] + (float) $validated['interest_amount'];
        $allocations = app(AccountAllocationService::class)->fromRequest($validated, $totalPayable);
        $validated['account_id'] = $allocations[0]['account_id'];

        DB::transaction(function () use ($validated, $allocations, $loan, $totalPayable) {
            $loan = Loan::with('lender')->lockForUpdate()->findOrFail($loan->id);
            $principalReturned = (float) $loan->payments()->sum('principal_amount');
            $principal = (float) $validated['principal_amount'];
            if ($totalPayable <= 0) {
                throw ValidationException::withMessages([
                    'principal_amount' => 'Enter a principal or interest payment amount.',
                ]);
            }
            if ($principal > max((float) $loan->amount - $principalReturned, 0)) {
                throw ValidationException::withMessages([
                    'principal_amount' => 'Principal repayment cannot exceed the remaining loan balance.',
                ]);
            }

            $payment = new LoanPayment([
                'loan_id' => $loan->id,
                'account_id' => $validated['account_id'],
                'principal_amount' => $principal,
                'interest_amount' => $validated['interest_amount'],
                'total_amount' => $totalPayable,
                'payment_date' => $validated['payment_date'],
                'note' => $validated['note'],
            ]);
            AccountMovementObserver::suppress($payment);
            $payment->save();

            if ($principalReturned + $principal >= (float) $loan->amount) {
                AccountMovementObserver::suppress($loan);
                $loan->update(['status' => 'fully_paid']);
            }

            app(AccountAllocationService::class)->replace(
                $payment,
                $allocations,
                'debit',
                $validated['payment_date'],
                'Loan repayment to '.$loan->lender->name.($validated['note'] ? " ({$validated['note']})" : '')
            );
        });

        return redirect()->back()->with('success', 'Repayment recorded successfully.');
    }

    public function bulkRepay(Request $request)
    {
        $validated = $request->validate([
            'payments' => ['required', 'array', 'min:1'],
            'payments.*.loan_id' => ['required', 'integer', 'distinct', 'exists:loans,id'],
            'payments.*.principal_amount' => ['required', 'numeric', 'min:0'],
            'payments.*.interest_amount' => ['required', 'numeric', 'min:0'],
            'payments.*.account_payments' => ['nullable', 'array', 'min:1'],
            'payments.*.account_payments.*.account_id' => ['required', 'integer', 'exists:accounts,id'],
            'payments.*.account_payments.*.amount' => ['required', 'numeric', 'min:0.01'],
            'account_payments' => ['nullable', 'array', 'min:1'],
            'account_payments.*.account_id' => ['required', 'integer', 'exists:accounts,id'],
            'account_payments.*.amount' => ['required', 'numeric', 'min:0.01'],
            'payment_date' => ['required', 'date'],
            'note' => ['nullable', 'string'],
        ]);
        $validated += ['note' => null];

        DB::transaction(function () use ($validated) {
            $loanIds = collect($validated['payments'])->pluck('loan_id')->map(fn ($id) => (int) $id);
            $loans = Loan::with('lender')
                ->whereIn('id', $loanIds)
                ->lockForUpdate()
                ->get()
                ->keyBy('id');

            if ($loans->count() !== $loanIds->count() || $loans->pluck('loan_lender_id')->unique()->count() !== 1) {
                throw ValidationException::withMessages([
                    'payments' => 'Select loans from one lender only.',
                ]);
            }

            $hasSharedAllocations = ! empty($validated['account_payments']);
            $hasPerLoanAllocations = collect($validated['payments'])->contains(
                fn (array $payment) => ! empty($payment['account_payments'])
            );
            if ($hasSharedAllocations && $hasPerLoanAllocations) {
                throw ValidationException::withMessages([
                    'account_payments' => 'Use either shared account allocations or per-loan allocations, not both.',
                ]);
            }

            $principalByLoan = LoanPayment::whereIn('loan_id', $loanIds)
                ->selectRaw('loan_id, COALESCE(SUM(principal_amount), 0) as principal_returned')
                ->groupBy('loan_id')
                ->pluck('principal_returned', 'loan_id');
            $allocationService = app(AccountAllocationService::class);
            $allocationsByPayment = [];

            if ($hasSharedAllocations) {
                $combinedTotal = collect($validated['payments'])->sum(
                    fn (array $payment) => (float) $payment['principal_amount'] + (float) $payment['interest_amount']
                );
                $sharedAllocations = $allocationService->fromRequest(
                    ['account_payments' => $validated['account_payments']],
                    $combinedTotal
                );
                $allocationIndex = 0;
                $remainingInAllocation = (int) round($sharedAllocations[0]['amount'] * 100);

                foreach ($validated['payments'] as $index => $paymentData) {
                    $remainingForPayment = (int) round(((float) $paymentData['principal_amount'] + (float) $paymentData['interest_amount']) * 100);
                    while ($remainingForPayment > 0) {
                        if (! isset($sharedAllocations[$allocationIndex])) {
                            throw ValidationException::withMessages([
                                'account_payments' => 'Shared account allocations do not cover the combined repayment.',
                            ]);
                        }

                        $allocatedCents = min($remainingForPayment, $remainingInAllocation);
                        $allocationsByPayment[$index][] = [
                            'account_id' => $sharedAllocations[$allocationIndex]['account_id'],
                            'amount' => $allocatedCents / 100,
                            'bank_charge' => 0,
                        ];
                        $remainingForPayment -= $allocatedCents;
                        $remainingInAllocation -= $allocatedCents;

                        if ($remainingInAllocation === 0) {
                            $allocationIndex++;
                            if (isset($sharedAllocations[$allocationIndex])) {
                                $remainingInAllocation = (int) round($sharedAllocations[$allocationIndex]['amount'] * 100);
                            }
                        }
                    }
                }
            }

            foreach ($validated['payments'] as $index => $paymentData) {
                $loan = $loans->get((int) $paymentData['loan_id']);
                $principal = (float) $paymentData['principal_amount'];
                $interest = (float) $paymentData['interest_amount'];
                $total = $principal + $interest;
                $principalReturned = (float) ($principalByLoan[$loan->id] ?? 0);
                $remainingPrincipal = max((float) $loan->amount - $principalReturned, 0);

                if ($total <= 0) {
                    throw ValidationException::withMessages([
                        "payments.{$index}.principal_amount" => 'Enter a principal or interest payment amount.',
                    ]);
                }
                if ($principal > $remainingPrincipal) {
                    throw ValidationException::withMessages([
                        "payments.{$index}.principal_amount" => "Principal repayment cannot exceed the remaining balance of {$loan->lender->name}'s loan ({$remainingPrincipal}).",
                    ]);
                }

                $allocations = $hasSharedAllocations
                    ? ($allocationsByPayment[$index] ?? [])
                    : $allocationService->fromRequest($paymentData, $total);
                $payment = new LoanPayment([
                    'loan_id' => $loan->id,
                    'account_id' => $allocations[0]['account_id'],
                    'principal_amount' => $principal,
                    'interest_amount' => $interest,
                    'total_amount' => $total,
                    'payment_date' => $validated['payment_date'],
                    'note' => $validated['note'],
                ]);
                AccountMovementObserver::suppress($payment);
                $payment->save();

                if ($principalReturned + $principal >= (float) $loan->amount) {
                    AccountMovementObserver::suppress($loan);
                    $loan->update(['status' => 'fully_paid']);
                }

                $allocationService->replace(
                    $payment,
                    $allocations,
                    'debit',
                    $validated['payment_date'],
                    'Combined loan repayment to '.$loan->lender->name.($validated['note'] ? " ({$validated['note']})" : '')
                );
            }
        });

        return redirect()->back()->with('success', 'Combined loan repayment recorded successfully.');
    }

    private function validatedLoanInput(Request $request): array
    {
        $validated = $request->validate([
            'lender_source' => 'required|in:staff,other',
            'employee_profile_id' => 'required_if:lender_source,staff|nullable|integer|exists:employee_profiles,id',
            'lender_name' => 'required_if:lender_source,other|nullable|string|max:255',
            'lender_phone' => 'nullable|string|max:20',
            'account_id' => 'nullable|exists:accounts,id',
            'account_payments' => 'nullable|array',
            'amount' => 'required|numeric|min:0.01',
            'date' => 'required|date',
            'purpose' => 'nullable|string|max:255',
            'note' => 'nullable|string',
        ]);
        $validated += ['lender_phone' => null, 'purpose' => null, 'note' => null];

        if ($validated['lender_source'] === 'staff') {
            $profile = EmployeeProfile::with('user')
                ->whereNull('deleted_at')
                ->whereHas('user', fn ($builder) => $builder->where('status', 'active'))
                ->find($validated['employee_profile_id']);

            if (! $profile || ! $profile->user) {
                throw ValidationException::withMessages([
                    'employee_profile_id' => 'Choose an active staff member as the lender.',
                ]);
            }

            $validated['lender_name'] = $profile->user->name;
            $validated['lender_phone'] = null;
        } else {
            $validated['employee_profile_id'] = null;
        }

        return $validated;
    }

    private function resolveLender(array $validated): LoanLender
    {
        $attributes = $validated['lender_source'] === 'staff'
            ? ['employee_profile_id' => $validated['employee_profile_id']]
            : [
                'source' => 'other',
                'name' => $validated['lender_name'],
                'phone' => $validated['lender_phone'],
            ];

        $lender = LoanLender::firstOrCreate($attributes, [
            'source' => $validated['lender_source'],
            'employee_profile_id' => $validated['employee_profile_id'],
            'name' => $validated['lender_name'],
            'phone' => $validated['lender_phone'],
        ]);

        if ($lender->name !== $validated['lender_name'] || $lender->phone !== $validated['lender_phone']) {
            $lender->update([
                'name' => $validated['lender_name'],
                'phone' => $validated['lender_phone'],
            ]);
        }

        return $lender;
    }

    private function reverseLoanCredit(Loan $loan, AccountAllocationService $service): void
    {
        $credits = Transaction::where('transactionable_type', $loan->getMorphClass())
            ->where('transactionable_id', $loan->id)
            ->where('type', 'credit')
            ->lockForUpdate()
            ->get();

        if ($credits->isNotEmpty()) {
            $service->reverse($loan, 'credit');

            return;
        }

        if (! $loan->account_id || (float) $loan->amount <= 0) {
            return;
        }

        $account = Account::whereKey($loan->account_id)->lockForUpdate()->first();
        if ($account && (float) $account->current_balance < (float) $loan->amount) {
            throw ValidationException::withMessages([
                'account_payments' => 'Insufficient account balance to reverse this loan.',
            ]);
        }
        $account?->decrement('current_balance', $loan->amount);
    }
}
