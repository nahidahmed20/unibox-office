<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ShopProductionItem extends Model
{
    protected $guarded = ['id'];
    public function product() { return $this->belongsTo(ShopProduct::class, 'shop_product_id'); }
}
