<?php

namespace App\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Models\Account;
use App\Models\Transaction;
use App\Services\DefaultAccountService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

class AccountController extends Controller
{
    public function index(Request $request)
    {
        $query = Account::query();

        if ($request->filled('search')) {
            $search = $request->search;
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                  ->orWhere('account_number', 'like', "%{$search}%")
                  ->orWhere('type', 'like', "%{$search}%");
            });
        }

        $perPageInput = $request->input('per_page', 25);

        if ($perPageInput === 'all') {
            $all = $query->latest()->get();
            $accounts = new \Illuminate\Pagination\LengthAwarePaginator(
                $all,
                $all->count(),
                $all->count() ?: 1,
                1,
                ['path' => $request->url(), 'query' => $request->query()]
            );
        } else {
            $perPage = \App\Support\Pagination::perPage($request, $query); 
            $accounts = $query->latest()->paginate($perPage)->withQueryString();
        }

        $totalBalance = Account::where('is_active', true)->sum('current_balance');

        $totalAssets = DB::table('assets')->sum('purchase_price');

        $employeeAdvance = DB::table('advances')
            ->selectRaw('COALESCE(SUM(amount - settled_amount - returned_amount), 0) as balance')
            ->value('balance');

        $clientAdvance = DB::table('client_advances')
            ->selectRaw('COALESCE(SUM(amount - used_amount), 0) as balance')
            ->value('balance');
            

        $vendorAdvance = \App\Models\Vendor::sum('wallet_balance');

        return Inertia::render('Admin/Accounts/Index', [
            'accounts' => $accounts,
            'summary' => [
                'total_balance'    => (float) $totalBalance,
                'total_assets'     => (float) $totalAssets,
                'employee_advance' => (float) $employeeAdvance,
                'client_advance'   => (float) $clientAdvance,
                'vendor_advance'   => (float) $vendorAdvance,
            ],
            'filters' => $request->only(['search', 'per_page'])
        ]);
    }


    public function store(Request $request)
    {
        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'type' => 'required|in:cash,bank,mobile_banking',
            'account_number' => 'nullable|string|max:100',
            'opening_balance' => 'nullable|numeric|min:0',
            'is_active' => 'required|boolean',
        ]);

        $openingBalance = $request->opening_balance ?? 0;
        $validated['opening_balance'] = $openingBalance;
        $validated['current_balance'] = $openingBalance;

        DB::transaction(function () use ($validated, $openingBalance) {
            $account = Account::create($validated);

            if ($account->is_active && !Account::where('is_default', true)->where('is_active', true)->exists()) {
                app(DefaultAccountService::class)->assign($account);
            }

            if ($openingBalance > 0) {
                Transaction::create([
                    'account_id' => $account->id,
                    'type' => 'credit',
                    'amount' => $openingBalance,
                    'transaction_date' => now()->toDateString(),
                    'description' => 'Opening Balance',
                ]);
            }
        });

        return back()->with('success', 'Account created successfully.');
    }

    public function update(Request $request, $id)
    {
        $account = Account::findOrFail($id);

        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'type' => 'required|in:cash,bank,mobile_banking',
            'account_number' => 'nullable|string|max:100',
            'opening_balance' => 'nullable|numeric|min:0', 
            'is_active' => 'required|boolean',
        ]);

        DB::transaction(function () use ($request, $account, &$validated) {
            if (auth()->user()->hasAnyRole(['Super Admin', 'super-admin']) && isset($validated['opening_balance'])) {
                $newOpeningBalance = $validated['opening_balance'];

                if ($newOpeningBalance != $account->opening_balance) {
                    
                    $difference = $newOpeningBalance - $account->opening_balance;
                    
                    $transaction = Transaction::where('account_id', $account->id)
                        ->where('description', 'Opening Balance')
                        ->first();

                    if ($transaction) {
                        if ($newOpeningBalance > 0) {
                            $transaction->update(['amount' => $newOpeningBalance]);
                        } else {
                            $transaction->delete(); 
                        }
                    } elseif ($newOpeningBalance > 0) {
                        Transaction::create([
                            'account_id' => $account->id,
                            'type' => 'credit',
                            'amount' => $newOpeningBalance,
                            'transaction_date' => $account->created_at->toDateString(),
                            'description' => 'Opening Balance',
                        ]);
                    }

                    $validated['current_balance'] = $account->current_balance + $difference;
                }
            } else {
                unset($validated['opening_balance']);
            }

            if ($account->is_default && !$validated['is_active']) {
                $replacement = Account::where('is_active', true)
                    ->whereKeyNot($account->id)
                    ->orderBy('id')
                    ->lockForUpdate()
                    ->first();

                if (!$replacement) {
                    throw ValidationException::withMessages([
                        'is_active' => 'Create or activate another account before deactivating the default account.',
                    ]);
                }

                app(DefaultAccountService::class)->assign($replacement);
                $validated['is_default'] = false;
            }

            $account->update($validated);
        });

        return back()->with('success', 'Account updated successfully.');
    }

    public function setDefault(Account $account)
    {
        abort_unless(auth()->user()->hasAnyRole(['Super Admin', 'super-admin']), 403);

        DB::transaction(function () use ($account) {
            $lockedAccount = Account::whereKey($account->id)->lockForUpdate()->firstOrFail();
            app(DefaultAccountService::class)->assign($lockedAccount);
        });

        return back()->with('success', 'Default account updated successfully.');
    }

    public function destroy($id)
    {
        $account = Account::findOrFail($id);

        $transactionsCount = Transaction::where('account_id', $account->id)->count();

        if ($transactionsCount > 1) { // 1 means opening balance transaction
            return back()->withErrors(['error' => 'Cannot delete account because it has active transactions.']);
        }

        DB::transaction(function () use ($account) {
            if ($account->is_default) {
                $replacement = Account::where('is_active', true)
                    ->whereKeyNot($account->id)
                    ->orderBy('id')
                    ->lockForUpdate()
                    ->first();
                if ($replacement) {
                    app(DefaultAccountService::class)->assign($replacement);
                }
            }

            Transaction::where('account_id', $account->id)->delete();
            $account->delete();
        });

        return back()->with('success', 'Account deleted successfully.');
    }
}