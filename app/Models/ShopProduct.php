<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ShopProduct extends Model
{
    protected $guarded = ['id'];
    public function movements() { return $this->hasMany(ShopStockMovement::class); }
}
