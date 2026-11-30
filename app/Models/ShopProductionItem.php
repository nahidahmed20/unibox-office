<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ShopProductionItem extends Model
{
    protected $guarded = ['id'];
    public function product() { return $this->belongsTo(ShopProduct::class, 'shop_product_id'); }
    public function production() { return $this->belongsTo(ShopProduction::class, 'shop_production_id'); }
}
