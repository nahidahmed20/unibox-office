<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class LoanLender extends Model
{
    protected $guarded = [];

    public function employeeProfile()
    {
        return $this->belongsTo(EmployeeProfile::class);
    }

    public function loans()
    {
        return $this->hasMany(Loan::class);
    }
}
