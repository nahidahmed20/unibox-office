<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ShopDocument extends Model
{
    protected $guarded = ['id'];
    public function items() { return $this->hasMany(ShopDocumentItem::class); }
    public function transactions() { return $this->morphMany(Transaction::class, 'transactionable'); }
    public function vendor() { return $this->belongsTo(Vendor::class); }
    public function advance_user() { return $this->belongsTo(User::class, 'advance_user_id'); }
}
