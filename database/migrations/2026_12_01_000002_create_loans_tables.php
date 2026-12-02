<?php

use App\Models\Investment;
use App\Models\InvestmentPayment;
use App\Models\Loan;
use App\Models\LoanPayment;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('loan_lenders', function (Blueprint $table) {
            $table->id();
            $table->enum('source', ['staff', 'other'])->default('other');
            $table->foreignId('employee_profile_id')->nullable()->unique()->constrained()->nullOnDelete();
            $table->string('name');
            $table->string('phone')->nullable();
            $table->timestamps();
        });

        Schema::create('loans', function (Blueprint $table) {
            $table->id();
            $table->foreignId('loan_lender_id')->constrained('loan_lenders')->restrictOnDelete();
            $table->foreignId('legacy_investor_id')->nullable()->constrained('investors')->nullOnDelete();
            $table->foreignId('account_id')->nullable()->constrained()->nullOnDelete();
            $table->decimal('amount', 15, 2);
            $table->date('date');
            $table->string('purpose')->nullable();
            $table->text('note')->nullable();
            $table->enum('status', ['active', 'fully_paid'])->default('active');
            $table->timestamps();
        });

        Schema::create('loan_payments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('loan_id')->constrained('loans')->restrictOnDelete();
            $table->foreignId('account_id')->nullable()->constrained()->nullOnDelete();
            $table->decimal('principal_amount', 15, 2)->default(0);
            $table->decimal('interest_amount', 15, 2)->default(0);
            $table->decimal('total_amount', 15, 2);
            $table->date('payment_date');
            $table->text('note')->nullable();
            $table->timestamps();
        });

        $legacyLoans = DB::table('investments')->where('investment_type', 'loan')->orderBy('id')->get();

        foreach ($legacyLoans as $legacyLoan) {
            $investor = DB::table('investors')->where('id', $legacyLoan->investor_id)->first();
            $profile = $legacyLoan->employee_profile_id
                ? DB::table('employee_profiles')->where('id', $legacyLoan->employee_profile_id)->first()
                : null;
            $staffUser = $profile ? DB::table('users')->where('id', $profile->user_id)->first() : null;
            $source = $profile ? 'staff' : 'other';
            $name = $profile ? ($staffUser->name ?? $investor->name) : $investor->name;

            if ($source === 'staff') {
                $lender = DB::table('loan_lenders')->where('employee_profile_id', $profile->id)->first();
            } else {
                $lender = DB::table('loan_lenders')
                    ->where('source', 'other')
                    ->where('name', $name)
                    ->where('phone', $investor->phone)
                    ->first();
            }

            if (!$lender) {
                $lenderId = DB::table('loan_lenders')->insertGetId([
                    'source' => $source,
                    'employee_profile_id' => $profile?->id,
                    'name' => $name,
                    'phone' => $investor->phone,
                    'created_at' => $legacyLoan->created_at,
                    'updated_at' => $legacyLoan->updated_at,
                ]);
            } else {
                $lenderId = $lender->id;
            }

            DB::table('loans')->insert([
                'id' => $legacyLoan->id,
                'loan_lender_id' => $lenderId,
                'legacy_investor_id' => $legacyLoan->investor_id,
                'account_id' => $legacyLoan->account_id,
                'amount' => $legacyLoan->amount,
                'date' => $legacyLoan->date,
                'purpose' => $legacyLoan->purpose,
                'note' => $legacyLoan->note,
                'status' => $legacyLoan->status,
                'created_at' => $legacyLoan->created_at,
                'updated_at' => $legacyLoan->updated_at,
            ]);

            $legacyPayments = DB::table('investment_payments')
                ->where('investment_id', $legacyLoan->id)
                ->orderBy('id')
                ->get();

            foreach ($legacyPayments as $legacyPayment) {
                DB::table('loan_payments')->insert([
                    'id' => $legacyPayment->id,
                    'loan_id' => $legacyLoan->id,
                    'account_id' => $legacyPayment->account_id,
                    'principal_amount' => $legacyPayment->principal_amount,
                    'interest_amount' => $legacyPayment->profit_amount,
                    'total_amount' => $legacyPayment->total_amount,
                    'payment_date' => $legacyPayment->payment_date,
                    'note' => $legacyPayment->note,
                    'created_at' => $legacyPayment->created_at,
                    'updated_at' => $legacyPayment->updated_at,
                ]);

                DB::table('transactions')
                    ->where('transactionable_type', InvestmentPayment::class)
                    ->where('transactionable_id', $legacyPayment->id)
                    ->update(['transactionable_type' => LoanPayment::class]);
            }

            DB::table('transactions')
                ->where('transactionable_type', Investment::class)
                ->where('transactionable_id', $legacyLoan->id)
                ->update(['transactionable_type' => Loan::class]);
        }

        if ($legacyLoans->isNotEmpty()) {
            $legacyIds = $legacyLoans->pluck('id')->all();
            DB::table('investment_payments')->whereIn('investment_id', $legacyIds)->delete();
            DB::table('investments')->whereIn('id', $legacyIds)->delete();
        }

        Schema::table('investments', function (Blueprint $table) {
            $table->dropConstrainedForeignId('employee_profile_id');
        });
    }

    public function down(): void
    {
        Schema::table('investments', function (Blueprint $table) {
            $table->foreignId('employee_profile_id')->nullable()->constrained()->nullOnDelete();
        });

        foreach (DB::table('loans')->orderBy('id')->get() as $loan) {
            $lender = DB::table('loan_lenders')->where('id', $loan->loan_lender_id)->first();
            $investorId = $loan->legacy_investor_id;

            if (!$investorId) {
                $investorId = DB::table('investors')
                    ->where('name', $lender->name)
                    ->value('id');
            }

            if (!$investorId) {
                $investorId = DB::table('investors')->insertGetId([
                    'name' => $lender->name,
                    'phone' => $lender->phone,
                    'type' => 'lender',
                    'is_active' => true,
                    'created_at' => $loan->created_at,
                    'updated_at' => $loan->updated_at,
                ]);
            }

            DB::table('investments')->insert([
                'id' => $loan->id,
                'investor_id' => $investorId,
                'employee_profile_id' => $lender->employee_profile_id,
                'account_id' => $loan->account_id,
                'investment_type' => 'loan',
                'amount' => $loan->amount,
                'date' => $loan->date,
                'purpose' => $loan->purpose,
                'note' => $loan->note,
                'status' => $loan->status,
                'created_at' => $loan->created_at,
                'updated_at' => $loan->updated_at,
            ]);

            foreach (DB::table('loan_payments')->where('loan_id', $loan->id)->orderBy('id')->get() as $payment) {
                DB::table('investment_payments')->insert([
                    'id' => $payment->id,
                    'investor_id' => $investorId,
                    'investment_id' => $loan->id,
                    'account_id' => $payment->account_id,
                    'principal_amount' => $payment->principal_amount,
                    'profit_amount' => $payment->interest_amount,
                    'total_amount' => $payment->total_amount,
                    'payment_date' => $payment->payment_date,
                    'note' => $payment->note,
                    'created_at' => $payment->created_at,
                    'updated_at' => $payment->updated_at,
                ]);

                DB::table('transactions')
                    ->where('transactionable_type', LoanPayment::class)
                    ->where('transactionable_id', $payment->id)
                    ->update(['transactionable_type' => InvestmentPayment::class]);
            }

            DB::table('transactions')
                ->where('transactionable_type', Loan::class)
                ->where('transactionable_id', $loan->id)
                ->update(['transactionable_type' => Investment::class]);
        }

        Schema::dropIfExists('loan_payments');
        Schema::dropIfExists('loans');
        Schema::dropIfExists('loan_lenders');
    }
};
