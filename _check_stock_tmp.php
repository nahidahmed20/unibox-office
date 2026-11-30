<?php
require __DIR__.'/vendor/autoload.php';
$app = require __DIR__.'/bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
foreach (App\Models\ShopProduct::orderBy('name')->get(['id','name','sku','stock_quantity','cost_price']) as $p) echo json_encode($p->toArray(), JSON_UNESCAPED_UNICODE).PHP_EOL;
echo "PURCHASES".PHP_EOL;
foreach (App\Models\ShopDocument::where('type','purchase')->latest()->limit(10)->get(['id','reference','party_name','document_date','total','paid_amount','due_amount']) as $d) echo json_encode($d->toArray(), JSON_UNESCAPED_UNICODE).PHP_EOL;
