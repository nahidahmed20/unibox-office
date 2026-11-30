<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('shop_document_items', function (Blueprint $table) {
            $table->decimal('purchase_quantity', 15, 3)->nullable()->after('quantity');
            $table->string('purchase_unit', 30)->nullable()->after('purchase_quantity');
            $table->decimal('conversion_factor', 15, 6)->nullable()->after('purchase_unit');
        });
    }

    public function down(): void
    {
        Schema::table('shop_document_items', function (Blueprint $table) {
            $table->dropColumn(['purchase_quantity', 'purchase_unit', 'conversion_factor']);
        });
    }
};
