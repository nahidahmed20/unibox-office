<?php

namespace Tests\Feature;

use App\Models\{Account, Client, Invoice, InvoicePayment, Project, User};
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

class ProjectProfitLossReportTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();

        $admin = User::factory()->create();
        $admin->assignRole(Role::firstOrCreate(['name' => 'Super Admin']));
        $this->actingAs($admin);

        Account::create([
            'name' => 'Project Report Account',
            'type' => 'bank',
            'current_balance' => 10000,
        ]);
    }

    public function test_master_summary_includes_project_profit_and_loss_report_rows(): void
    {
        $client = Client::create(['name' => 'Project Report Client', 'company_name' => 'Report Co']);
        $project = Project::create([
            'client_id' => $client->id,
            'title' => 'Project P&L Test',
            'start_date' => '2026-11-01',
            'deadline' => '2026-12-31',
            'budget' => 1200,
            'status' => 'in_progress',
        ]);
        $invoice = Invoice::create([
            'client_id' => $client->id,
            'invoice_number' => 'INV-PROJECT-PL',
            'invoice_date' => '2026-11-15',
            'due_date' => '2026-12-15',
            'sub_total' => 1000,
            'grand_total' => 900,
            'discount' => 100,
            'advance_used' => 0,
            'status' => 'partially_paid',
        ]);

        DB::table('invoice_items')->insert([
            'invoice_id' => $invoice->id,
            'project_id' => $project->id,
            'item_name' => 'Project work',
            'quantity' => 1,
            'unit_type' => 'piece',
            'unit_price' => 1000,
            'total' => 1000,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
        InvoicePayment::create([
            'invoice_id' => $invoice->id,
            'account_id' => null,
            'method' => 'Bank/Cash',
            'amount' => 400,
            'payment_date' => '2026-11-20',
        ]);
        DB::table('project_expenses')->insert([
            'project_id' => $project->id,
            'expense_category_id' => 1,
            'title' => 'Project materials',
            'total_bill' => 300,
            'paid_amount' => 200,
            'due_amount' => 100,
            'date' => '2026-11-20',
            'logged_by' => auth()->id(),
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $this->get(route('admin.reports.master'))->assertInertia(fn (Assert $page) => $page
            ->has('projectProfitLoss', 1)
            ->where('projectProfitLoss.0.title', 'Project P&L Test')
            ->where('projectProfitLoss.0.gross_invoiced', 1000)
            ->where('projectProfitLoss.0.invoiced', 900)
            ->where('projectProfitLoss.0.collected', 400)
            ->where('projectProfitLoss.0.total_expense', 300)
            ->where('projectProfitLoss.0.net_profit', 600)
            ->where('projectProfitLoss.0.margin', 66.7)
            ->where('projectProfitLossSummary.net_profit', 600)
            ->etc());
    }
}
