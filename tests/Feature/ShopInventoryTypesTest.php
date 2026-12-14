<?php

namespace Tests\Feature;

use App\Models\ShopProduct;
use App\Models\ShopProduction;
use App\Models\Account;
use App\Models\Advance;
use App\Models\ShopExpense;
use App\Models\User;
use App\Models\Vendor;
use App\Services\ShopAccountingSummary;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

class ShopInventoryTypesTest extends TestCase
{
    use RefreshDatabase;

    public function test_stock_value_is_reported_separately_for_each_inventory_type(): void
    {
        ShopProduct::create([
            'name' => 'Fabric',
            'product_type' => 'raw_material',
            'unit' => 'meter',
            'stock_quantity' => 10,
            'cost_price' => 25,
        ]);
        ShopProduct::create([
            'name' => 'Made Mug',
            'product_type' => 'manufactured',
            'unit' => 'pcs',
            'stock_quantity' => 4,
            'cost_price' => 100,
        ]);
        ShopProduct::create([
            'name' => 'Bought Mug',
            'product_type' => 'resale',
            'unit' => 'pcs',
            'stock_quantity' => 3,
            'cost_price' => 80,
        ]);

        $summary = app(ShopAccountingSummary::class)->between();

        $this->assertSame(250.0, $summary['raw_material_stock_value']);
        $this->assertSame(400.0, $summary['manufactured_stock_value']);
        $this->assertSame(240.0, $summary['resale_stock_value']);
        $this->assertSame(890.0, $summary['stock_value']);
    }

    public function test_production_requires_made_products_and_raw_materials(): void
    {
        $user = User::factory()->create();
        $user->assignRole(Role::firstOrCreate(['name' => 'Super Admin']));
        $this->actingAs($user);

        $rawMaterial = ShopProduct::create([
            'name' => 'Clay',
            'product_type' => 'raw_material',
            'unit' => 'kg',
            'stock_quantity' => 10,
            'cost_price' => 20,
        ]);
        $resaleProduct = ShopProduct::create([
            'name' => 'Bought Mug',
            'product_type' => 'resale',
            'unit' => 'pcs',
            'stock_quantity' => 2,
            'cost_price' => 50,
        ]);
        $madeProduct = ShopProduct::create([
            'name' => 'Made Mug',
            'product_type' => 'manufactured',
            'unit' => 'pcs',
            'stock_quantity' => 0,
            'cost_price' => 0,
        ]);

        $productionData = [
            'product_id' => $resaleProduct->id,
            'production_date' => '2026-11-30',
            'quantity_produced' => 2,
            'materials' => [['product_id' => $rawMaterial->id, 'quantity' => 1]],
        ];

        $this->post(route('admin.shop.productions.store'), $productionData)
            ->assertSessionHasErrors('product_id');

        $productionData['product_id'] = $madeProduct->id;
        $productionData['materials'] = [['product_id' => $resaleProduct->id, 'quantity' => 1]];
        $this->post(route('admin.shop.productions.store'), $productionData)
            ->assertSessionHasErrors('materials');
        $this->assertDatabaseCount('shop_productions', 0);

        $productionData['materials'] = [['product_id' => $rawMaterial->id, 'quantity' => 2]];
        $this->post(route('admin.shop.productions.store'), $productionData)
            ->assertSessionHasNoErrors();

        $this->assertSame(8.0, (float) $rawMaterial->fresh()->stock_quantity);
        $this->assertSame(2.0, (float) $madeProduct->fresh()->stock_quantity);
        $this->assertSame(20.0, (float) $madeProduct->fresh()->cost_price);
        $this->assertDatabaseCount('shop_productions', 1);
        $this->assertInstanceOf(ShopProduction::class, ShopProduction::first());
    }

    public function test_purchase_unit_is_converted_to_the_products_stock_unit(): void
    {
        $user = User::factory()->create();
        $user->assignRole(Role::firstOrCreate(['name' => 'Super Admin']));
        $this->actingAs($user);

        $product = ShopProduct::create([
            'name' => 'Flour',
            'product_type' => 'raw_material',
            'unit' => 'kg',
            'stock_quantity' => 0,
            'cost_price' => 0,
        ]);

        $this->post(route('admin.shop.purchases.store'), [
            'document_date' => '2026-11-30',
            'paid_amount' => 0,
            'items' => [[
                'product_id' => $product->id,
                'quantity' => 2,
                'purchase_unit' => 'bag',
                'conversion_factor' => 25,
                'unit_price' => 200,
            ]],
        ])->assertSessionHasNoErrors();

        $item = \App\Models\ShopDocumentItem::firstOrFail();
        $this->assertSame(50.0, (float) $product->fresh()->stock_quantity);
        $this->assertSame(8.0, (float) $product->fresh()->cost_price);
        $this->assertSame(50.0, (float) $item->quantity);
        $this->assertSame(2.0, (float) $item->purchase_quantity);
        $this->assertSame('bag', $item->purchase_unit);
        $this->assertSame(25.0, (float) $item->conversion_factor);
        $this->assertSame(400.0, (float) $item->line_total);

        $this->post(route('admin.shop.sales.store'), [
            'document_date' => '2026-11-30',
            'paid_amount' => 0,
            'items' => [[
                'product_id' => $product->id,
                'quantity' => 3,
                'unit_price' => 15,
            ]],
        ])->assertSessionHasNoErrors();

        $this->assertSame(47.0, (float) $product->fresh()->stock_quantity);
    }

    public function test_purchase_accepts_a_line_total_and_calculates_unit_cost(): void
    {
        $user = User::factory()->create();
        $user->assignRole(Role::firstOrCreate(['name' => 'Super Admin']));
        $this->actingAs($user);

        $product = ShopProduct::create([
            'name' => 'Mug',
            'product_type' => 'resale',
            'unit' => 'pcs',
            'stock_quantity' => 0,
            'cost_price' => 0,
        ]);

        $this->post(route('admin.shop.purchases.store'), [
            'document_date' => '2026-11-30',
            'paid_amount' => 0,
            'items' => [[
                'product_id' => $product->id,
                'quantity' => 35,
                'purchase_unit' => 'pcs',
                'conversion_factor' => 1,
                'unit_price' => 40,
                'line_total' => 1400,
            ]],
        ])->assertSessionHasNoErrors();

        $item = \App\Models\ShopDocumentItem::firstOrFail();
        $this->assertSame(1400.0, (float) $item->line_total);
        $this->assertSame(40.0, (float) $item->unit_price);
        $this->assertSame(35.0, (float) $product->fresh()->stock_quantity);
        $this->assertSame(40.0, (float) $product->fresh()->cost_price);
    }

    public function test_paid_purchase_requires_account_allocation(): void
    {
        $user = User::factory()->create();
        $user->assignRole(Role::firstOrCreate(['name' => 'Super Admin']));
        $this->actingAs($user);

        $product = ShopProduct::create([
            'name' => 'Notebook',
            'product_type' => 'resale',
            'unit' => 'pcs',
            'stock_quantity' => 0,
            'cost_price' => 0,
        ]);

        $this->post(route('admin.shop.purchases.store'), [
            'document_date' => '2026-11-30',
            'paid_amount' => 100,
            'items' => [[
                'product_id' => $product->id,
                'quantity' => 1,
                'purchase_unit' => 'pcs',
                'conversion_factor' => 1,
                'unit_price' => 100,
                'line_total' => 100,
            ]],
        ])->assertSessionHasErrors('account_payments');

        $this->assertDatabaseCount('shop_documents', 0);
    }

    public function test_shop_expense_can_split_payment_across_accounts_staff_and_vendor_advance(): void
    {
        $admin = User::factory()->create();
        $admin->assignRole(Role::firstOrCreate(['name' => 'Super Admin']));
        $this->actingAs($admin);

        $staff = User::factory()->create();
        $staffAdvance = Advance::create([
            'user_id' => $staff->id,
            'amount' => 300,
            'date' => '2026-11-30',
        ]);
        $firstAccount = Account::create(['name' => 'Shop Cash', 'type' => 'cash', 'current_balance' => 1000]);
        $secondAccount = Account::create(['name' => 'Shop Bank', 'type' => 'bank', 'current_balance' => 1000]);
        $vendor = Vendor::create(['name' => 'Clay Supplier', 'wallet_balance' => 250]);

        $this->post(route('admin.shop.expenses.store'), [
            'category' => 'Shop rent',
            'description' => 'Monthly rent',
            'amount' => 1000,
            'expense_date' => '2026-11-30',
            'account_payments' => [
                ['account_id' => $firstAccount->id, 'amount' => 300],
                ['account_id' => $secondAccount->id, 'amount' => 200],
            ],
            'advance_user_id' => $staff->id,
            'staff_advance_amount' => 250,
            'vendor_id' => $vendor->id,
            'vendor_advance_amount' => 250,
        ])->assertSessionHasNoErrors();

        $expense = ShopExpense::firstOrFail();
        $this->assertSame(700.0, (float) $firstAccount->fresh()->current_balance);
        $this->assertSame(800.0, (float) $secondAccount->fresh()->current_balance);
        $this->assertSame(250.0, (float) $staffAdvance->fresh()->settled_amount);
        $this->assertSame(0.0, (float) $vendor->fresh()->wallet_balance);
        $this->assertSame(250.0, (float) $expense->staff_advance_amount);
        $this->assertSame(250.0, (float) $expense->vendor_advance_amount);
        $this->assertSame(2, \App\Models\Transaction::where('transactionable_type', $expense->getMorphClass())
            ->where('transactionable_id', $expense->id)->where('type', 'debit')->count());
        $this->assertDatabaseHas('advance_settlements', [
            'advance_id' => $staffAdvance->id,
            'settleable_type' => $expense->getMorphClass(),
            'settleable_id' => $expense->id,
            'amount' => 250,
        ]);
        $this->assertDatabaseHas('vendor_ledgers', [
            'vendor_id' => $vendor->id,
            'type' => 'debit',
            'amount' => 250,
            'description' => "Shop Expense #{$expense->id}: Shop rent",
        ]);
    }

    public function test_shop_expense_rejects_allocations_that_do_not_equal_the_expense_amount(): void
    {
        $admin = User::factory()->create();
        $admin->assignRole(Role::firstOrCreate(['name' => 'Super Admin']));
        $this->actingAs($admin);

        $account = Account::create(['name' => 'Shop Cash', 'type' => 'cash', 'current_balance' => 1000]);
        $staff = User::factory()->create();
        Advance::create(['user_id' => $staff->id, 'amount' => 100, 'date' => '2026-11-30']);

        $this->post(route('admin.shop.expenses.store'), [
            'category' => 'Utilities',
            'amount' => 100,
            'expense_date' => '2026-11-30',
            'account_payments' => [['account_id' => $account->id, 'amount' => 40]],
            'advance_user_id' => $staff->id,
            'staff_advance_amount' => 25,
            'vendor_advance_amount' => 0,
        ])->assertSessionHasErrors('account_payments');

        $this->assertDatabaseCount('shop_expenses', 0);
        $this->assertSame(1000.0, (float) $account->fresh()->current_balance);
    }

    public function test_insufficient_staff_advance_rolls_back_shop_expense_account_debit(): void
    {
        $admin = User::factory()->create();
        $admin->assignRole(Role::firstOrCreate(['name' => 'Super Admin']));
        $this->actingAs($admin);

        $account = Account::create(['name' => 'Shop Cash', 'type' => 'cash', 'current_balance' => 1000]);
        $staff = User::factory()->create();
        Advance::create(['user_id' => $staff->id, 'amount' => 10, 'date' => '2026-11-30']);

        $this->post(route('admin.shop.expenses.store'), [
            'category' => 'Utilities',
            'amount' => 100,
            'expense_date' => '2026-11-30',
            'account_payments' => [['account_id' => $account->id, 'amount' => 70]],
            'advance_user_id' => $staff->id,
            'staff_advance_amount' => 30,
            'vendor_advance_amount' => 0,
        ])->assertSessionHasErrors('advance_deduction');

        $this->assertDatabaseCount('shop_expenses', 0);
        $this->assertDatabaseCount('transactions', 0);
        $this->assertSame(1000.0, (float) $account->fresh()->current_balance);
    }

    public function test_purchase_payment_can_split_across_accounts_staff_and_supplier_advance_and_edit_safely(): void
    {
        $admin = User::factory()->create();
        $admin->assignRole(Role::firstOrCreate(['name' => 'Super Admin']));
        $this->actingAs($admin);

        $staff = User::factory()->create();
        $advance = Advance::create(['user_id' => $staff->id, 'amount' => 500, 'date' => '2026-11-30']);
        $firstAccount = Account::create(['name' => 'Cash', 'type' => 'cash', 'current_balance' => 1000]);
        $secondAccount = Account::create(['name' => 'Bank', 'type' => 'bank', 'current_balance' => 1000]);
        $vendor = Vendor::create(['name' => 'Ceramic Supplier', 'wallet_balance' => 300]);
        $product = ShopProduct::create([
            'name' => 'Mug',
            'product_type' => 'resale',
            'unit' => 'pcs',
            'stock_quantity' => 0,
            'cost_price' => 0,
        ]);
        $purchase = [
            'vendor_id' => $vendor->id,
            'document_date' => '2026-11-30',
            'paid_amount' => 800,
            'account_payments' => [
                ['account_id' => $firstAccount->id, 'amount' => 300],
                ['account_id' => $secondAccount->id, 'amount' => 200],
            ],
            'advance_user_id' => $staff->id,
            'staff_advance_amount' => 150,
            'vendor_advance_amount' => 150,
            'items' => [[
                'product_id' => $product->id,
                'quantity' => 10,
                'purchase_unit' => 'pcs',
                'conversion_factor' => 1,
                'unit_price' => 100,
                'line_total' => 1000,
            ]],
        ];

        $this->post(route('admin.shop.purchases.store'), $purchase)->assertSessionHasNoErrors();
        $document = \App\Models\ShopDocument::firstOrFail();
        $this->assertSame(800.0, (float) $document->paid_amount);
        $this->assertSame(800.0, (float) $document->initial_paid_amount);
        $this->assertSame(200.0, (float) $document->due_amount);
        $this->assertSame(700.0, (float) $firstAccount->fresh()->current_balance);
        $this->assertSame(800.0, (float) $secondAccount->fresh()->current_balance);
        $this->assertSame(150.0, (float) $advance->fresh()->settled_amount);
        $this->assertSame(150.0, (float) $vendor->fresh()->wallet_balance);

        $accountOnlyUpdate = array_replace($purchase, [
            'paid_amount' => 400,
            'account_payments' => [['account_id' => $firstAccount->id, 'amount' => 400]],
            'advance_user_id' => '',
            'staff_advance_amount' => 0,
            'vendor_advance_amount' => 0,
        ]);
        $this->put(route('admin.shop.purchases.update', $document->id), $accountOnlyUpdate)->assertSessionHasNoErrors();

        $document->refresh();
        $this->assertSame(400.0, (float) $document->paid_amount);
        $this->assertSame(0.0, (float) $document->staff_advance_amount);
        $this->assertSame(0.0, (float) $document->vendor_advance_amount);
        $this->assertSame(600.0, (float) $firstAccount->fresh()->current_balance);
        $this->assertSame(1000.0, (float) $secondAccount->fresh()->current_balance);
        $this->assertSame(0.0, (float) $advance->fresh()->settled_amount);
        $this->assertSame(300.0, (float) $vendor->fresh()->wallet_balance);
    }

    public function test_quick_created_supplier_can_be_linked_to_a_partial_inventory_bill_with_split_payment(): void
    {
        $admin = User::factory()->create();
        $admin->assignRole(Role::firstOrCreate(['name' => 'Super Admin']));
        $this->actingAs($admin);

        $staff = User::factory()->create();
        $advance = Advance::create(['user_id' => $staff->id, 'amount' => 2000, 'date' => '2026-11-30']);
        $account = Account::create(['name' => 'Shop Cash', 'type' => 'cash', 'current_balance' => 2000]);
        $product = ShopProduct::create([
            'name' => 'Raw clay',
            'product_type' => 'raw_material',
            'unit' => 'kg',
            'stock_quantity' => 0,
            'cost_price' => 0,
        ]);

        $vendorResponse = $this->postJson(route('admin.shop.vendors.store'), [
            'name' => 'New Clay Supplier',
            'company_name' => 'Clay Supply Co.',
            'phone' => '01700000001',
        ])->assertCreated()
            ->assertJsonPath('vendor.name', 'New Clay Supplier');
        $vendorId = $vendorResponse->json('vendor.id');

        $this->post(route('admin.shop.purchases.store'), [
            'vendor_id' => $vendorId,
            'party_name' => 'Clay Supply Co.',
            'document_date' => '2026-11-30',
            'paid_amount' => 3000,
            'account_payments' => [['account_id' => $account->id, 'amount' => 1000]],
            'advance_user_id' => $staff->id,
            'staff_advance_amount' => 2000,
            'vendor_advance_amount' => 0,
            'items' => [[
                'product_id' => $product->id,
                'quantity' => 10,
                'purchase_unit' => 'kg',
                'conversion_factor' => 1,
                'unit_price' => 500,
                'line_total' => 5000,
            ]],
        ])->assertSessionHasNoErrors();

        $document = \App\Models\ShopDocument::firstOrFail();
        $this->assertSame((int) $vendorId, (int) $document->vendor_id);
        $this->assertSame(5000.0, (float) $document->total);
        $this->assertSame(3000.0, (float) $document->paid_amount);
        $this->assertSame(2000.0, (float) $document->due_amount);
        $this->assertSame(2000.0, (float) $advance->fresh()->settled_amount);
        $this->assertSame(1000.0, (float) $account->fresh()->current_balance);
        $this->assertSame(2000.0, (float) Vendor::findOrFail($vendorId)->total_due);
    }

    public function test_purchase_due_payment_can_use_accounts_staff_and_supplier_advance_and_delete_reverses_them(): void
    {
        $admin = User::factory()->create();
        $admin->assignRole(Role::firstOrCreate(['name' => 'Super Admin']));
        $this->actingAs($admin);

        $staff = User::factory()->create();
        $advance = Advance::create(['user_id' => $staff->id, 'amount' => 500, 'date' => '2026-11-30']);
        $account = Account::create(['name' => 'Shop Cash', 'type' => 'cash', 'current_balance' => 1000]);
        $vendor = Vendor::create(['name' => 'Raw Material Supplier', 'wallet_balance' => 300]);
        $product = ShopProduct::create([
            'name' => 'Clay',
            'product_type' => 'raw_material',
            'unit' => 'kg',
            'stock_quantity' => 0,
            'cost_price' => 0,
        ]);
        $this->post(route('admin.shop.purchases.store'), [
            'vendor_id' => $vendor->id,
            'document_date' => '2026-11-30',
            'paid_amount' => 400,
            'account_payments' => [['account_id' => $account->id, 'amount' => 200]],
            'advance_user_id' => $staff->id,
            'staff_advance_amount' => 100,
            'vendor_advance_amount' => 100,
            'items' => [[
                'product_id' => $product->id,
                'quantity' => 10,
                'purchase_unit' => 'kg',
                'conversion_factor' => 1,
                'unit_price' => 100,
                'line_total' => 1000,
            ]],
        ])->assertSessionHasNoErrors();

        $document = \App\Models\ShopDocument::firstOrFail();
        $this->post(route('admin.shop.documents.payments.store', $document->id), [
            'amount' => 600,
            'account_payments' => [['account_id' => $account->id, 'amount' => 200]],
            'advance_user_id' => $staff->id,
            'staff_advance_amount' => 200,
            'vendor_advance_amount' => 200,
            'date' => '2026-11-30',
        ])->assertSessionHasNoErrors();

        $document->refresh();
        $this->assertSame(1000.0, (float) $document->paid_amount);
        $this->assertSame(400.0, (float) $document->initial_paid_amount);
        $this->assertSame(0.0, (float) $document->due_amount);
        $this->assertSame(300.0, (float) $document->staff_advance_amount);
        $this->assertSame(300.0, (float) $document->vendor_advance_amount);
        $this->assertSame(300.0, (float) $advance->fresh()->settled_amount);
        $this->assertSame(0.0, (float) $vendor->fresh()->wallet_balance);
        $this->assertSame(600.0, (float) $account->fresh()->current_balance);

        $this->put(route('admin.shop.purchases.update', $document->id), [
            'vendor_id' => $vendor->id,
            'document_date' => '2026-11-30',
            'paid_amount' => 1000,
            'items' => [[
                'product_id' => $product->id,
                'quantity' => 10,
                'purchase_unit' => 'kg',
                'conversion_factor' => 1,
                'unit_price' => 100,
                'line_total' => 1000,
            ]],
        ])->assertSessionHasErrors('purchase');

        $this->delete(route('admin.shop.purchases.destroy', $document->id))->assertSessionHasNoErrors();
        $this->assertDatabaseCount('shop_documents', 0);
        $this->assertSame(1000.0, (float) $account->fresh()->current_balance);
        $this->assertSame(0.0, (float) $advance->fresh()->settled_amount);
        $this->assertSame(300.0, (float) $vendor->fresh()->wallet_balance);
    }

    public function test_insufficient_staff_advance_rolls_back_purchase_account_debit_and_stock(): void
    {
        $admin = User::factory()->create();
        $admin->assignRole(Role::firstOrCreate(['name' => 'Super Admin']));
        $this->actingAs($admin);

        $staff = User::factory()->create();
        Advance::create(['user_id' => $staff->id, 'amount' => 10, 'date' => '2026-11-30']);
        $account = Account::create(['name' => 'Shop Cash', 'type' => 'cash', 'current_balance' => 1000]);
        $product = ShopProduct::create([
            'name' => 'Notebook',
            'product_type' => 'resale',
            'unit' => 'pcs',
            'stock_quantity' => 0,
            'cost_price' => 0,
        ]);

        $this->post(route('admin.shop.purchases.store'), [
            'document_date' => '2026-11-30',
            'paid_amount' => 100,
            'account_payments' => [['account_id' => $account->id, 'amount' => 70]],
            'advance_user_id' => $staff->id,
            'staff_advance_amount' => 30,
            'items' => [[
                'product_id' => $product->id,
                'quantity' => 1,
                'purchase_unit' => 'pcs',
                'conversion_factor' => 1,
                'unit_price' => 100,
                'line_total' => 100,
            ]],
        ])->assertSessionHasErrors('advance_deduction');

        $this->assertDatabaseCount('shop_documents', 0);
        $this->assertDatabaseCount('transactions', 0);
        $this->assertSame(1000.0, (float) $account->fresh()->current_balance);
        $this->assertSame(0.0, (float) $product->fresh()->stock_quantity);
    }

    public function test_shop_expense_can_be_saved_without_a_category(): void
    {
        $admin = User::factory()->create();
        $admin->assignRole(Role::firstOrCreate(['name' => 'Super Admin']));
        $this->actingAs($admin);
        $account = Account::create(['name' => 'Shop Cash', 'type' => 'cash', 'current_balance' => 1000]);

        $this->post(route('admin.shop.expenses.store'), [
            'amount' => 100,
            'expense_date' => '2026-11-30',
            'account_payments' => [['account_id' => $account->id, 'amount' => 100]],
        ])->assertSessionHasNoErrors();

        $this->assertDatabaseHas('shop_expenses', ['category' => 'General', 'amount' => 100]);
    }
}
