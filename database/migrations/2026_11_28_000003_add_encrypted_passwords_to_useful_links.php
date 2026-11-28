<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('useful_links', function (Blueprint $table) {
            $table->longText('password')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('useful_links', function (Blueprint $table) {
            $table->dropColumn('password');
        });
    }
};
