<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('shop_document_items', function (Blueprint $table) {
            $table->decimal('net_total', 15, 2)->default(0)->after('line_total');
        });

        Schema::create('shop_productions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('shop_product_id')->constrained()->restrictOnDelete();
            $table->string('reference')->nullable()->unique();
            $table->date('production_date');
            $table->decimal('quantity_produced', 15, 3);
            $table->decimal('material_cost', 15, 2)->default(0);
            $table->decimal('labor_cost', 15, 2)->default(0);
            $table->decimal('other_cost', 15, 2)->default(0);
            $table->decimal('total_cost', 15, 2)->default(0);
            $table->decimal('unit_cost', 15, 4)->default(0);
            $table->text('notes')->nullable();
            $table->unsignedBigInteger('created_by')->nullable();
            $table->timestamps();
        });

        Schema::create('shop_production_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('shop_production_id')->constrained()->cascadeOnDelete();
            $table->foreignId('shop_product_id')->constrained()->restrictOnDelete();
            $table->decimal('quantity', 15, 3);
            $table->decimal('unit_cost', 15, 4);
            $table->decimal('total_cost', 15, 2);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('shop_production_items');
        Schema::dropIfExists('shop_productions');
        Schema::table('shop_document_items', function (Blueprint $table) {
            $table->dropColumn('net_total');
        });
    }
};
