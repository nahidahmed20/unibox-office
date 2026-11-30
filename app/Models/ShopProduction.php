<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ShopProduction extends Model
{
    protected $guarded = ['id'];
    public function product() { return $this->belongsTo(ShopProduct::class, 'shop_product_id'); }
    public function items() { return $this->hasMany(ShopProductionItem::class); }
    public function laborAssignments() { return $this->hasMany(ShopProductionLabor::class); }
}
