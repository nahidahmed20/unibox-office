<?php

namespace Tests\Feature;

use App\Models\Account;
use App\Models\Client;
use App\Models\ClientAdvance;
use App\Models\EmployeeProfile;
use App\Models\Loan;
use App\Models\LoanLender;
use App\Models\LoanPayment;
use App\Models\Transaction;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

class LoanManagementTest extends TestCase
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
            'name' => 'Main Bank',
            'type' => 'bank',
            'current_balance' => 10000,
        ]);
    }

    public function test_borrowed_loan_can_be_converted_to_client_advance_without_changing_account_balance(): void
    {
        $client = Client::create(['name' => 'Advance Client', 'company_name' => 'AC Ltd']);

        $this->post(route('admin.loans.store'), [
            'direction' => 'borrowed',
            'lender_source' => 'other',
            'lender_name' => 'External Lender',
            'amount' => 2500,
            'date' => '2026-12-01',
            'purpose' => 'Client advance receipt',
            'account_payments' => [['account_id' => $this->account->id, 'amount' => 2500]],
        ])->assertRedirect()->assertSessionHasNoErrors();

        $loan = Loan::with('lender')->firstOrFail();
        $this->assertEquals(12500, $this->account->fresh()->current_balance);

        $this->post(route('admin.loans.convert-client-advance', $loan), [
            'client_id' => $client->id,
            'note' => 'Converted from loan',
        ])->assertRedirect()->assertSessionHasNoErrors();

        $advance = ClientAdvance::firstOrFail();
        $this->assertEquals($client->id, $advance->client_id);
        $this->assertEquals(2500, $advance->amount);
        $this->assertEquals(12500, $this->account->fresh()->current_balance);
        $this->assertDatabaseMissing('loans', ['id' => $loan->id]);
        $this->assertDatabaseHas('transactions', [
            'transactionable_type' => ClientAdvance::class,
            'transactionable_id' => $advance->id,
            'type' => 'credit',
            'amount' => 2500,
        ]);
    }

    public function test_staff_loan_and_each_repayment_are_recorded_in_their_own_ledger(): void
    {
        $staff = User::factory()->create(['name' => 'Dr. Arif']);
        $profile = EmployeeProfile::create([
            'user_id' => $staff->id,
            'employee_id_code' => 'LOAN-STAFF-001',
            'joining_date' => '2026-01-01',
            'basic_salary' => 0,
        ]);

        $this->post(route('admin.loans.store'), [
            'lender_source' => 'staff',
            'employee_profile_id' => $profile->id,
            'amount' => 2000,
            'date' => '2026-11-29',
            'purpose' => 'Working capital',
            'account_payments' => [['account_id' => $this->account->id, 'amount' => 2000]],
        ])->assertRedirect()->assertSessionHasNoErrors();

        $loan = Loan::with('lender.employeeProfile.user')->firstOrFail();
        $this->assertSame('staff', $loan->lender->source);
        $this->assertSame($profile->id, $loan->lender->employee_profile_id);
        $this->assertSame('Dr. Arif', $loan->lender->employeeProfile->user->name);
        $this->assertEquals(12000, $this->account->fresh()->current_balance);
        $this->assertDatabaseHas('transactions', [
            'transactionable_type' => Loan::class,
            'transactionable_id' => $loan->id,
            'type' => 'credit',
            'amount' => 2000,
        ]);

        $this->get(route('admin.loans.index'))->assertInertia(fn (Assert $page) => $page
            ->where('loans.data.0.name', 'Dr. Arif')
            ->where('loans.data.0.source', 'staff')
            ->where('loans.data.0.due_amount', 2000)
            ->where('totalDue', 2000)
            ->has('employees', 1)
            ->etc());

        $this->post(route('admin.loans.repay', $loan), [
            'principal_amount' => 500,
            'interest_amount' => 20,
            'payment_date' => '2026-12-01',
            'account_payments' => [['account_id' => $this->account->id, 'amount' => 520]],
            'note' => 'First installment',
        ])->assertRedirect()->assertSessionHasNoErrors();

        $payment = LoanPayment::firstOrFail();
        $this->assertEquals(500, $payment->principal_amount);
        $this->assertEquals(20, $payment->interest_amount);
        $this->assertEquals(11480, $this->account->fresh()->current_balance);
        $this->assertDatabaseHas('transactions', [
            'transactionable_type' => LoanPayment::class,
            'transactionable_id' => $payment->id,
            'type' => 'debit',
            'amount' => 520,
        ]);
        $this->get(route('admin.loans.index'))->assertInertia(fn (Assert $page) => $page
            ->where('loans.data.0.due_amount', 1500)
            ->where('loans.data.0.loans.0.payment_history.0.note', 'First installment')
            ->where('totalDue', 1500)
            ->where('totalInterestPaid', 20)
            ->etc());
    }

    public function test_lender_loans_are_grouped_and_can_be_repaid_together_from_multiple_accounts(): void
    {
        $lender = LoanLender::create([
            'source' => 'other',
            'name' => 'Grouped Lender',
        ]);
        $cash = Account::create([
            'name' => 'Cash',
            'type' => 'cash',
            'current_balance' => 6000,
        ]);
        $loans = collect([
            ['amount' => 1000, 'date' => '2026-10-01'],
            ['amount' => 2000, 'date' => '2026-10-02'],
            ['amount' => 8000, 'date' => '2026-10-03'],
        ])->map(fn ($data) => Loan::create([
            'loan_lender_id' => $lender->id,
            'amount' => $data['amount'],
            'date' => $data['date'],
            'status' => 'active',
        ]));

        $this->get(route('admin.loans.index'))->assertInertia(fn (Assert $page) => $page
            ->has('loans.data', 1)
            ->where('loans.data.0.name', 'Grouped Lender')
            ->where('loans.data.0.total_borrowed', 11000)
            ->where('loans.data.0.due_amount', 11000)
            ->has('loans.data.0.loans', 3)
            ->where('loans.data.0.loans.0.amount', 1000)
            ->where('loans.data.0.loans.1.amount', 2000)
            ->where('loans.data.0.loans.2.amount', 8000)
            ->etc());

        $this->post(route('admin.loans.bulk-repay'), [
            'payment_date' => '2026-12-01',
            'note' => 'Paid together',
            'account_payments' => [
                ['account_id' => $this->account->id, 'amount' => 6000],
                ['account_id' => $cash->id, 'amount' => 5000],
            ],
            'payments' => $loans->map(fn (Loan $loan) => [
                'loan_id' => $loan->id,
                'principal_amount' => $loan->amount,
                'interest_amount' => 0,
            ])->all(),
        ])->assertRedirect()->assertSessionHasNoErrors();

        $this->assertEquals(4000, $this->account->fresh()->current_balance);
        $this->assertEquals(1000, $cash->fresh()->current_balance);
        $this->assertEquals(3, LoanPayment::whereIn('loan_id', $loans->pluck('id'))->count());
        $this->assertEquals(11000, Transaction::where('transactionable_type', LoanPayment::class)->where('type', 'debit')->sum('amount'));
        $this->assertEquals(6000, Transaction::where('transactionable_type', LoanPayment::class)->where('account_id', $this->account->id)->where('type', 'debit')->sum('amount'));
        $this->assertEquals(5000, Transaction::where('transactionable_type', LoanPayment::class)->where('account_id', $cash->id)->where('type', 'debit')->sum('amount'));
        $this->assertEquals(0, Loan::whereIn('id', $loans->pluck('id'))->where('status', '!=', 'fully_paid')->count());
    }

    public function test_external_lender_is_kept_separate_and_principal_cannot_be_overpaid(): void
    {
        $this->post(route('admin.loans.store'), [
            'lender_source' => 'other',
            'lender_name' => 'External Lender',
            'lender_phone' => '01700000000',
            'amount' => 1000,
            'date' => '2026-11-29',
            'account_payments' => [['account_id' => $this->account->id, 'amount' => 1000]],
        ])->assertRedirect()->assertSessionHasNoErrors();

        $loan = Loan::with('lender')->firstOrFail();
        $this->assertSame('other', $loan->lender->source);
        $this->assertSame('External Lender', $loan->lender->name);
        $this->assertNull($loan->lender->employee_profile_id);

        $this->post(route('admin.loans.repay', $loan), [
            'principal_amount' => 1001,
            'interest_amount' => 0,
            'payment_date' => '2026-12-01',
            'account_payments' => [['account_id' => $this->account->id, 'amount' => 1001]],
        ])->assertSessionHasErrors('principal_amount');

        $this->assertDatabaseCount('loan_payments', 0);
        $this->assertEquals(11000, $this->account->fresh()->current_balance);
    }

    public function test_money_lent_is_listed_as_a_receivable_and_repayments_increase_account_balance(): void
    {
        $this->post(route('admin.loans.store'), [
            'direction' => 'lent',
            'lender_source' => 'other',
            'lender_name' => 'New Borrower',
            'lender_phone' => '01800000000',
            'amount' => 3000,
            'date' => '2026-12-01',
            'purpose' => 'Short-term support',
            'account_payments' => [['account_id' => $this->account->id, 'amount' => 3000]],
        ])->assertRedirect()->assertSessionHasNoErrors();

        $loan = Loan::with('lender')->firstOrFail();
        $this->assertSame('lent', $loan->lender->direction);
        $this->assertSame('New Borrower', $loan->lender->name);
        $this->assertEquals(7000, $this->account->fresh()->current_balance);
        $this->assertDatabaseHas('transactions', [
            'transactionable_type' => Loan::class,
            'transactionable_id' => $loan->id,
            'type' => 'debit',
            'amount' => 3000,
        ]);
        $this->get(route('admin.loans.index'))->assertInertia(fn (Assert $page) => $page
            ->where('loans.data.0.direction', 'lent')
            ->where('loans.data.0.name', 'New Borrower')
            ->where('totalLent', 3000)
            ->where('totalReceivable', 3000)
            ->etc());
        $this->get(route('dashboard'))->assertInertia(fn (Assert $page) => $page
            ->where('stats.totalLoanDue', 0)
            ->where('stats.totalLoanReceivable', 3000)
            ->etc());
        $this->get(route('admin.reports.master'))->assertInertia(fn (Assert $page) => $page
            ->has('loanPositions', 0)
            ->where('loanReceivables.0.balance', 3000)
            ->where('loansLentInPeriod', 3000)
            ->etc());
        $this->get(route('admin.reports.financial'))->assertInertia(fn (Assert $page) => $page
            ->where('summary.loan_borrowed', 0)
            ->where('summary.loan_outstanding', 0)
            ->where('summary.loan_lent', 3000)
            ->where('summary.loan_receivable', 3000)
            ->where('loanActivityDetails.0.activity', 'Lent')
            ->etc());
        $this->get(route('admin.reports.position'))->assertInertia(fn (Assert $page) => $page
            ->where('summary.loan_balance', 0)
            ->where('summary.loan_receivable', 3000)
            ->has('activeLentLoans', 1)
            ->etc());
        $this->get(route('admin.account.transactions', ['source_type' => 'loan_given']))->assertInertia(fn (Assert $page) => $page
            ->has('transactions.data', 1)
            ->where('transactions.data.0.source_type', 'loan_given')
            ->etc());

        $this->post(route('admin.loans.repay', $loan), [
            'principal_amount' => 500,
            'interest_amount' => 25,
            'payment_date' => '2026-12-05',
            'account_payments' => [['account_id' => $this->account->id, 'amount' => 525]],
        ])->assertRedirect()->assertSessionHasNoErrors();

        $this->assertEquals(7525, $this->account->fresh()->current_balance);
        $this->assertDatabaseHas('transactions', [
            'transactionable_type' => LoanPayment::class,
            'type' => 'credit',
            'amount' => 525,
        ]);
        $this->get(route('admin.account.transactions', ['source_type' => 'loan_collection']))->assertInertia(fn (Assert $page) => $page
            ->has('transactions.data', 1)
            ->where('transactions.data.0.source_type', 'loan_collection')
            ->etc());
        $this->get(route('admin.loans.index'))->assertInertia(fn (Assert $page) => $page
            ->where('loans.data.0.due_amount', 2500)
            ->where('totalReceivable', 2500)
            ->where('totalInterestReceived', 25)
            ->etc());
    }

    public function test_inactive_staff_cannot_be_selected_as_a_lender(): void
    {
        $staff = User::factory()->create(['status' => 'inactive']);
        $profile = EmployeeProfile::create([
            'user_id' => $staff->id,
            'employee_id_code' => 'LOAN-INACTIVE-001',
            'joining_date' => '2026-01-01',
            'basic_salary' => 0,
        ]);

        $this->post(route('admin.loans.store'), [
            'lender_source' => 'staff',
            'employee_profile_id' => $profile->id,
            'amount' => 500,
            'date' => '2026-11-29',
            'account_payments' => [['account_id' => $this->account->id, 'amount' => 500]],
        ])->assertSessionHasErrors('employee_profile_id');

        $this->assertDatabaseCount('loans', 0);
        $this->assertDatabaseCount('transactions', 0);
        $this->assertEquals(10000, $this->account->fresh()->current_balance);
    }

    public function test_editing_a_legacy_loan_without_a_transaction_reverses_its_original_account_credit(): void
    {
        $lender = LoanLender::create([
            'source' => 'other',
            'name' => 'Legacy Lender',
        ]);
        $loan = Loan::create([
            'loan_lender_id' => $lender->id,
            'account_id' => $this->account->id,
            'amount' => 1000,
            'date' => '2026-10-01',
            'status' => 'active',
        ]);
        $this->account->increment('current_balance', 1000);

        $this->put(route('admin.loans.update', $loan), [
            'lender_source' => 'other',
            'lender_name' => 'Legacy Lender',
            'amount' => 1500,
            'date' => '2026-10-01',
            'account_payments' => [['account_id' => $this->account->id, 'amount' => 1500]],
        ])->assertRedirect()->assertSessionHasNoErrors();

        $this->assertEquals(11500, $this->account->fresh()->current_balance);
        $this->assertDatabaseHas('transactions', [
            'transactionable_type' => Loan::class,
            'transactionable_id' => $loan->id,
            'type' => 'credit',
            'amount' => 1500,
        ]);
    }

    public function test_combined_repayment_splits_multiple_loans_across_accounts_and_keeps_each_ledger_separate(): void
    {
        $lender = LoanLender::create([
            'source' => 'other',
            'name' => 'Same Lender',
        ]);
        $cash = Account::create([
            'name' => 'Cash',
            'type' => 'cash',
            'current_balance' => 2000,
        ]);
        $loans = collect([
            ['amount' => 2000, 'date' => '2026-10-01'],
            ['amount' => 3000, 'date' => '2026-10-02'],
            ['amount' => 500, 'date' => '2026-10-03'],
        ])->map(fn ($data) => Loan::create([
            'loan_lender_id' => $lender->id,
            'account_id' => $this->account->id,
            'amount' => $data['amount'],
            'date' => $data['date'],
            'status' => 'active',
        ]));

        $this->account->increment('current_balance', 5500);
        $firstLoan = $loans[0];
        $secondLoan = $loans[1];
        $thirdLoan = $loans[2];

        $this->post(route('admin.loans.bulk-repay'), [
            'payment_date' => '2026-12-01',
            'note' => 'Combined lender payment',
            'payments' => [
                [
                    'loan_id' => $firstLoan->id,
                    'principal_amount' => 500,
                    'interest_amount' => 20,
                    'account_payments' => [
                        ['account_id' => $this->account->id, 'amount' => 200],
                        ['account_id' => $cash->id, 'amount' => 320],
                    ],
                ],
                [
                    'loan_id' => $secondLoan->id,
                    'principal_amount' => 1000,
                    'interest_amount' => 10,
                    'account_payments' => [
                        ['account_id' => $this->account->id, 'amount' => 300],
                        ['account_id' => $cash->id, 'amount' => 710],
                    ],
                ],
            ],
        ])->assertRedirect()->assertSessionHasNoErrors();

        $this->assertEquals(15000, $this->account->fresh()->current_balance);
        $this->assertEquals(970, $cash->fresh()->current_balance);
        $this->assertEquals(500, LoanPayment::where('loan_id', $firstLoan->id)->sum('principal_amount'));
        $this->assertEquals(1000, LoanPayment::where('loan_id', $secondLoan->id)->sum('principal_amount'));
        $this->assertEquals(0, LoanPayment::where('loan_id', $thirdLoan->id)->sum('principal_amount'));
        $this->assertEquals(20, LoanPayment::where('loan_id', $firstLoan->id)->sum('interest_amount'));
        $this->assertEquals(10, LoanPayment::where('loan_id', $secondLoan->id)->sum('interest_amount'));
        $this->assertEquals(4, Transaction::where('transactionable_type', LoanPayment::class)->count());
        $this->assertEquals(500, Transaction::where('transactionable_type', LoanPayment::class)->where('account_id', $this->account->id)->where('type', 'debit')->sum('amount'));
        $this->assertEquals(1030, Transaction::where('transactionable_type', LoanPayment::class)->where('account_id', $cash->id)->where('type', 'debit')->sum('amount'));
    }

    public function test_combined_repayment_rejects_mixing_lenders_without_changing_accounts(): void
    {
        $firstLender = LoanLender::create(['source' => 'other', 'name' => 'Lender One']);
        $secondLender = LoanLender::create(['source' => 'other', 'name' => 'Lender Two']);
        $firstLoan = Loan::create([
            'loan_lender_id' => $firstLender->id,
            'amount' => 1000,
            'date' => '2026-10-01',
            'status' => 'active',
        ]);
        $secondLoan = Loan::create([
            'loan_lender_id' => $secondLender->id,
            'amount' => 1000,
            'date' => '2026-10-02',
            'status' => 'active',
        ]);

        $this->post(route('admin.loans.bulk-repay'), [
            'payment_date' => '2026-12-01',
            'payments' => [
                [
                    'loan_id' => $firstLoan->id,
                    'principal_amount' => 100,
                    'interest_amount' => 0,
                    'account_payments' => [['account_id' => $this->account->id, 'amount' => 100]],
                ],
                [
                    'loan_id' => $secondLoan->id,
                    'principal_amount' => 100,
                    'interest_amount' => 0,
                    'account_payments' => [['account_id' => $this->account->id, 'amount' => 100]],
                ],
            ],
        ])->assertSessionHasErrors('payments');

        $this->assertDatabaseCount('loan_payments', 0);
        $this->assertDatabaseCount('transactions', 0);
        $this->assertEquals(10000, $this->account->fresh()->current_balance);
    }
}
