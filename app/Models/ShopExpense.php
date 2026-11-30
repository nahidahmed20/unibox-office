<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ShopExpense extends Model
{
    protected $guarded = ['id'];

    public function transactions()
    {
        return $this->morphMany(Transaction::class, 'transactionable');
    }

    public function advance_user()
    {
        return $this->belongsTo(User::class, 'advance_user_id');
    }

    public function vendor()
    {
        return $this->belongsTo(Vendor::class);
    }
}
