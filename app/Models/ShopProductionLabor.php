<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ShopProductionLabor extends Model
{
    protected $guarded = ['id'];

    public function production()
    {
        return $this->belongsTo(ShopProduction::class, 'shop_production_id');
    }

    public function employee()
    {
        return $this->belongsTo(EmployeeProfile::class, 'employee_profile_id');
    }
}
