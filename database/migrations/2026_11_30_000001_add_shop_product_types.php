<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('shop_products', function (Blueprint $table) {
            $table->string('product_type', 30)->default('resale')->after('category');
        });

        DB::table('shop_products')
            ->whereIn('id', DB::table('shop_productions')->select('shop_product_id'))
            ->update(['product_type' => 'manufactured']);

        DB::table('shop_products')
            ->whereIn('id', DB::table('shop_production_items')->select('shop_product_id'))
            ->whereNotIn('id', DB::table('shop_productions')->select('shop_product_id'))
            ->update(['product_type' => 'raw_material']);
    }

    public function down(): void
    {
        Schema::table('shop_products', function (Blueprint $table) {
            $table->dropColumn('product_type');
        });
    }
};
