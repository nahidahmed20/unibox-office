<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasColumn('shop_documents', 'vendor_id')) {
            Schema::table('shop_documents', function (Blueprint $table) {
            $table->foreignId('vendor_id')->nullable()->after('party_name')->constrained()->nullOnDelete();
            });
        }

        Schema::create('shop_production_labor', function (Blueprint $table) {
            $table->id();
            $table->foreignId('shop_production_id')->constrained()->cascadeOnDelete();
            $table->foreignId('employee_profile_id')->nullable()->constrained()->nullOnDelete();
            $table->string('employee_name')->nullable();
            $table->decimal('amount', 15, 2);
            $table->timestamps();
            $table->index(['employee_profile_id', 'shop_production_id'], 'splabor_employee_prod_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('shop_production_labor');
        Schema::table('shop_documents', function (Blueprint $table) {
            $table->dropConstrainedForeignId('vendor_id');
        });
    }
};
