<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('accounts', function (Blueprint $table) {
            $table->boolean('is_default')->default(false)->after('is_active');
        });

        $defaultAccountId = DB::table('accounts')
            ->where('is_active', true)
            ->orderBy('id')
            ->value('id');

        if ($defaultAccountId) {
            DB::table('accounts')->where('id', $defaultAccountId)->update(['is_default' => true]);
        }
    }

    public function down(): void
    {
        Schema::table('accounts', function (Blueprint $table) {
            $table->dropColumn('is_default');
        });
    }
};
