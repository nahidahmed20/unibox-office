<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('loan_lenders', function (Blueprint $table) {
            $table->string('direction')->default('borrowed')->after('source')->index();
        });
    }

    public function down(): void
    {
        Schema::table('loan_lenders', function (Blueprint $table) {
            $table->dropIndex(['direction']);
            $table->dropColumn('direction');
        });
    }
};
