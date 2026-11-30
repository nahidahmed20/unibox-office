<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('shop_expenses', function (Blueprint $table) {
            $table->unsignedBigInteger('advance_user_id')->nullable();
            $table->unsignedBigInteger('vendor_id')->nullable();
            $table->decimal('staff_advance_amount', 15, 2)->default(0);
            $table->decimal('vendor_advance_amount', 15, 2)->default(0);
        });
    }

    public function down(): void
    {
        Schema::table('shop_expenses', function (Blueprint $table) {
            $table->dropColumn(['advance_user_id', 'vendor_id', 'staff_advance_amount', 'vendor_advance_amount']);
        });
    }
};
