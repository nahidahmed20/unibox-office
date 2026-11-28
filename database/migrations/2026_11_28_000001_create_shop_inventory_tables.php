<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('shop_products', function (Blueprint $table) {
            $table->id();
            $table->string('sku')->nullable()->unique();
            $table->string('name');
            $table->string('category')->nullable();
            $table->string('unit')->default('pcs');
            $table->decimal('cost_price', 15, 2)->default(0);
            $table->decimal('selling_price', 15, 2)->default(0);
            $table->decimal('stock_quantity', 15, 3)->default(0);
            $table->decimal('reorder_level', 15, 3)->default(0);
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        Schema::create('shop_documents', function (Blueprint $table) {
            $table->id();
            $table->string('type', 20); // purchase, sale
            $table->string('reference')->nullable()->unique();
            $table->string('party_name')->nullable();
            $table->date('document_date');
            $table->decimal('subtotal', 15, 2)->default(0);
            $table->decimal('discount', 15, 2)->default(0);
            $table->decimal('total', 15, 2)->default(0);
            $table->decimal('paid_amount', 15, 2)->default(0);
            $table->decimal('due_amount', 15, 2)->default(0);
            $table->decimal('cost_total', 15, 2)->default(0);
            $table->text('notes')->nullable();
            $table->unsignedBigInteger('created_by')->nullable();
            $table->timestamps();
            $table->index(['type', 'document_date']);
        });

        Schema::create('shop_document_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('shop_document_id')->constrained()->cascadeOnDelete();
            $table->foreignId('shop_product_id')->constrained()->restrictOnDelete();
            $table->decimal('quantity', 15, 3);
            $table->decimal('unit_price', 15, 2);
            $table->decimal('unit_cost', 15, 2)->default(0);
            $table->decimal('line_total', 15, 2);
            $table->timestamps();
        });

        Schema::create('shop_stock_movements', function (Blueprint $table) {
            $table->id();
            $table->foreignId('shop_product_id')->constrained()->restrictOnDelete();
            $table->foreignId('shop_document_id')->nullable()->constrained()->nullOnDelete();
            $table->string('kind', 30); // opening, purchase, sale, damage, adjustment
            $table->decimal('quantity_change', 15, 3);
            $table->decimal('unit_cost', 15, 2)->default(0);
            $table->string('reason')->nullable();
            $table->date('movement_date');
            $table->unsignedBigInteger('created_by')->nullable();
            $table->timestamps();
            $table->index(['kind', 'movement_date']);
        });

        Schema::create('shop_expenses', function (Blueprint $table) {
            $table->id();
            $table->string('category');
            $table->string('description')->nullable();
            $table->decimal('amount', 15, 2);
            $table->date('expense_date');
            $table->foreignId('account_id')->nullable()->constrained()->nullOnDelete();
            $table->timestamps();
        });

    }

    public function down(): void
    {
        Schema::dropIfExists('shop_expenses');
        Schema::dropIfExists('shop_stock_movements');
        Schema::dropIfExists('shop_document_items');
        Schema::dropIfExists('shop_documents');
        Schema::dropIfExists('shop_products');
    }
};
