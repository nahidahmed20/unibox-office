<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

class AdvanceSettlement extends Model
{
    use SoftDeletes;

    protected $guarded = ['id'];

    public function advance() { return $this->belongsTo(Advance::class); }
    public function settleable() { return $this->morphTo(); }
}
