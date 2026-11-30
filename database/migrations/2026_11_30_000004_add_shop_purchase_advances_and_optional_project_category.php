<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('shop_documents', function (Blueprint $table) {
            $table->unsignedBigInteger('advance_user_id')->nullable();
            $table->decimal('staff_advance_amount', 15, 2)->default(0);
            $table->decimal('vendor_advance_amount', 15, 2)->default(0);
            $table->decimal('initial_paid_amount', 15, 2)->default(0);
        });

        \Illuminate\Support\Facades\DB::table('shop_documents')->update([
            'initial_paid_amount' => \Illuminate\Support\Facades\DB::raw('paid_amount'),
        ]);

        Schema::table('project_expenses', function (Blueprint $table) {
            $table->unsignedBigInteger('expense_category_id')->nullable()->change();
        });
    }

    public function down(): void
    {
        $generalCategoryId = DB::table('expense_categories')->where('name', 'General')->value('id');
        if (!$generalCategoryId) {
            $now = now();
            $generalCategoryId = DB::table('expense_categories')->insertGetId([
                'name' => 'General',
                'slug' => 'general',
                'description' => 'General expenses',
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        }

        DB::table('project_expenses')
            ->whereNull('expense_category_id')
            ->update(['expense_category_id' => $generalCategoryId]);

        Schema::table('project_expenses', function (Blueprint $table) {
            $table->unsignedBigInteger('expense_category_id')->nullable(false)->change();
        });

        Schema::table('shop_documents', function (Blueprint $table) {
            $table->dropColumn(['advance_user_id', 'staff_advance_amount', 'vendor_advance_amount', 'initial_paid_amount']);
        });
    }
};
