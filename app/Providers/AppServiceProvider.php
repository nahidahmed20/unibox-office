<?php

namespace App\Providers;

use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Vite;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        Vite::prefetch(concurrency: 3);
        foreach ([
            \App\Models\Asset::class,
            \App\Models\Investment::class,
            \App\Models\InvestmentPayment::class,
            \App\Models\Loan::class,
            \App\Models\LoanPayment::class,
        ] as $model) {
            $model::observe(\App\Observers\AccountMovementObserver::class);
        }

        Gate::before(function ($user, $ability) {
            return $user->hasRole('Super Admin') ? true : null;
        });
    }
}
