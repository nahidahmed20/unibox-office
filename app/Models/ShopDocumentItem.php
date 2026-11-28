<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ShopDocumentItem extends Model
{
    protected $guarded = ['id'];
    public function product() { return $this->belongsTo(ShopProduct::class, 'shop_product_id'); }
    public function document() { return $this->belongsTo(ShopDocument::class, 'shop_document_id'); }
}
