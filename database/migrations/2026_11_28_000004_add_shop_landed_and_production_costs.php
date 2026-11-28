<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('shop_documents', function (Blueprint $table) {
            $table->decimal('conveyance_cost', 15, 2)->default(0);
            $table->decimal('other_cost', 15, 2)->default(0);
        });

        Schema::table('shop_productions', function (Blueprint $table) {
            $table->decimal('packaging_cost', 15, 2)->default(0);
            $table->decimal('conveyance_cost', 15, 2)->default(0);
            $table->foreignId('account_id')->nullable()->after('shop_product_id')->constrained()->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('shop_productions', function (Blueprint $table) {
            $table->dropConstrainedForeignId('account_id');
            $table->dropColumn(['packaging_cost', 'conveyance_cost']);
        });
        Schema::table('shop_documents', function (Blueprint $table) {
            $table->dropColumn(['conveyance_cost', 'other_cost']);
        });
    }
};
