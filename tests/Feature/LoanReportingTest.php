<?php

namespace Tests\Feature;

use App\Models\Account;
use App\Models\Loan;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

class LoanReportingTest extends TestCase
{
    use RefreshDatabase;

    private Account $account;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();

        $admin = User::factory()->create();
        $admin->assignRole(Role::firstOrCreate(['name' => 'Super Admin']));
        $this->actingAs($admin);

        $this->account = Account::create([
            'name' => 'Report Account',
            'type' => 'bank',
            'current_balance' => 10000,
        ]);
    }

    public function test_loan_activity_is_visible_in_dashboard_date_filtered_reports_and_cash_ledgers(): void
    {
        $this->post(route('admin.loans.store'), [
            'lender_source' => 'other',
            'lender_name' => 'Report Lender',
            'amount' => 1000,
            'date' => '2026-11-29',
            'purpose' => 'Report test loan',
            'account_payments' => [['account_id' => $this->account->id, 'amount' => 1000]],
        ])->assertSessionHasNoErrors();

        $loan = Loan::firstOrFail();
        $this->post(route('admin.loans.repay', $loan), [
            'principal_amount' => 200,
            'interest_amount' => 10,
            'payment_date' => '2026-12-01',
            'account_payments' => [['account_id' => $this->account->id, 'amount' => 210]],
        ])->assertSessionHasNoErrors();

        $this->get(route('dashboard'))->assertInertia(fn (Assert $page) => $page
            ->where('stats.totalLoansBorrowed', 1000)
            ->where('stats.totalLoanPrincipalReturned', 200)
            ->where('stats.totalLoanDue', 800)
            ->where('stats.totalPayables', 800)
            ->etc());

        $this->get(route('dashboard', [
            'start_date' => '2026-12-01',
            'end_date' => '2026-12-01',
        ]))->assertInertia(fn (Assert $page) => $page
            ->where('stats.totalLoansBorrowed', 0)
            ->where('stats.totalLoanPrincipalReturned', 200)
            ->where('stats.totalLoanDue', 800)
            ->where('loanFilters.start_date', '2026-12-01')
            ->etc());

        $this->get(route('dashboard', [
            'end_date' => '2026-12-01',
        ]))->assertInertia(fn (Assert $page) => $page
            ->where('stats.totalLoansBorrowed', 1000)
            ->where('stats.totalLoanPrincipalReturned', 200)
            ->etc());

        $this->get(route('admin.loans.index', [
            'start_date' => '2026-11-28',
            'end_date' => '2026-11-30',
        ]))->assertInertia(fn (Assert $page) => $page
            ->where('filters.start_date', '2026-11-28')
            ->where('totalBorrowed', 1000)
            ->where('totalPrincipalReturned', 200)
            ->where('totalDue', 800)
            ->has('loans.data', 1)
            ->etc());

        $this->get(route('admin.reports.financial', [
            'start_date' => '2026-11-28',
            'end_date' => '2026-11-30',
        ]))->assertInertia(fn (Assert $page) => $page
            ->where('summary.loan_borrowed', 1000)
            ->where('summary.loan_principal_returned', 0)
            ->where('summary.loan_outstanding', 800)
            ->where('loanActivityDetails.0.activity', 'Borrowed')
            ->etc());

        $this->get(route('admin.reports.financial', [
            'start_date' => '2026-12-01',
            'end_date' => '2026-12-01',
        ]))->assertInertia(fn (Assert $page) => $page
            ->where('summary.loan_borrowed', 0)
            ->where('summary.loan_principal_returned', 200)
            ->where('summary.loan_interest_paid', 10)
            ->where('loanActivityDetails.0.activity', 'Repayment')
            ->etc());

        $this->get(route('admin.reports.position'))->assertInertia(fn (Assert $page) => $page
            ->where('summary.loan_borrowed', 1000)
            ->where('summary.loan_returned', 200)
            ->where('summary.loan_balance', 800)
            ->where('activeLoans.0.name', 'Report Lender')
            ->etc());

        $this->get(route('admin.reports.master', [
            'start_date' => '2026-11-28',
            'end_date' => '2026-11-30',
        ]))->assertInertia(fn (Assert $page) => $page
            ->where('loansBorrowedInPeriod', 1000)
            ->where('loanPrincipalReturnedInPeriod', 0)
            ->where('loanPositions.0.balance', 800)
            ->etc());

        $this->get(route('admin.account.transactions', [
            'from' => '2026-12-01',
            'to' => '2026-12-01',
            'source_type' => 'loan_repayment',
            'search' => 'Report Lender',
        ]))->assertInertia(fn (Assert $page) => $page
            ->has('transactions.data', 1)
            ->where('transactions.data.0.source_type', 'loan_repayment')
            ->etc());

        $this->get(route('admin.reports.daybook', ['date' => '2026-12-01']))
            ->assertInertia(fn (Assert $page) => $page
                ->where('details.transactions.0.context_label', 'Loan Repayment')
                ->where('details.transactions.0.party_name', 'Report Lender')
                    ->where('marketSnapshot.loan_payable', 800)
                    ->where('marketSnapshot.payable', 800)
                    ->etc());

        $this->get(route('admin.reports.monthly-balance', [
                'year' => 2026,
                'account_id' => $this->account->id,
        ]))->assertInertia(fn (Assert $page) => $page
                ->where('summary.loan_received', 1000)
                ->where('summary.loan_repaid', 210)
                ->etc());
    }
}
