<?php

namespace App\Http\Controllers;

use App\Models\Account;
use App\Models\ShopDocument;
use App\Models\ShopDocumentItem;
use App\Models\ShopExpense;
use App\Models\ShopProduct;
use App\Models\ShopStockMovement;
use App\Models\Transaction;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

class ShopController extends Controller
{
    public function index(Request $request)
    {
        $from = $request->input('from', now()->startOfMonth()->toDateString());
        $to = $request->input('to', now()->toDateString());
        $products = ShopProduct::orderBy('name')->get();
        $docs = ShopDocument::with('items.product')->whereBetween('document_date', [$from, $to])->latest('document_date')->latest()->get();
        $sales = $docs->where('type', 'sale');
        $purchases = $docs->where('type', 'purchase');
        $expenses = ShopExpense::whereBetween('expense_date', [$from, $to])->latest('expense_date')->get();
        $damageCost = ShopStockMovement::whereIn('kind', ['damage', 'adjustment'])->whereBetween('movement_date', [$from, $to])->selectRaw('COALESCE(SUM(ABS(quantity_change) * unit_cost),0) total')->value('total');
        $movements = ShopStockMovement::with('product:id,name,unit')->whereBetween('movement_date', [$from, $to])->latest('movement_date')->latest()->limit(150)->get();
        $productProfit = ShopDocumentItem::with(['product:id,name,sku,unit', 'document:id,type,document_date,discount,subtotal,total'])
            ->whereHas('document', fn ($q) => $q->where('type', 'sale')->whereBetween('document_date', [$from, $to]))
            ->get()->groupBy('shop_product_id')->map(function ($lines) {
                $first = $lines->first(); $quantity = $lines->sum('quantity');
                $revenue = $lines->sum(function ($line) { $doc=$line->document; return (float)$line->net_total > 0 ? (float)$line->net_total : ((float)$doc->subtotal > 0 ? (float)$line->line_total * (float)$doc->total / (float)$doc->subtotal : 0); });
                $cost = $lines->sum(fn ($line) => (float)$line->quantity * (float)$line->unit_cost);
                return ['product'=>$first->product,'quantity'=>$quantity,'revenue'=>round($revenue,2),'cost'=>round($cost,2),'profit'=>round($revenue-$cost,2),'unit_profit'=>$quantity > 0 ? round(($revenue-$cost)/$quantity,2) : 0];
            })->values();
        $productions = \App\Models\ShopProduction::with(['product:id,name,unit','items.product:id,name,unit'])->whereBetween('production_date', [$from,$to])->latest('production_date')->latest()->get();
        $accounts = Account::where('is_active', true)->orderBy('name')->get(['id', 'name', 'current_balance']);
        $lowStock = $products->filter(fn ($p) => (float)$p->stock_quantity <= (float)$p->reorder_level)->values();
        return Inertia::render('Admin/Shop/Index', [
            'products' => $products, 'documents' => $docs, 'expenses' => $expenses, 'accounts' => $accounts, 'movements' => $movements, 'productProfit' => $productProfit, 'productions' => $productions,
            'lowStock' => $lowStock,
            'summary' => [
                'stock_value' => round($products->sum(fn($p) => (float)$p->stock_quantity * (float)$p->cost_price), 2),
                'sales' => round($sales->sum('total'), 2), 'purchases' => round($purchases->sum('total'), 2),
                'received' => round($sales->sum('paid_amount'), 2), 'purchase_paid' => round($purchases->sum('paid_amount'), 2),
                'receivable' => round(ShopDocument::where('type','sale')->sum('due_amount'), 2), 'payable' => round(ShopDocument::where('type','purchase')->sum('due_amount'), 2),
                'cogs' => round($sales->sum('cost_total'), 2), 'damage' => round((float)$damageCost, 2),
                'expenses' => round($expenses->sum('amount'), 2),
                'profit' => round($sales->sum('total') - $sales->sum('cost_total') - (float)$damageCost - $expenses->sum('amount'), 2),
            ], 'filters' => compact('from', 'to'),
        ]);
    }

    public function storeProduct(Request $request)
    {
        $data = $request->validate([
            'name' => 'required|string|max:255',
            'category' => 'nullable|string|max:100', 'unit' => 'required|string|max:30',
            'cost_price' => 'required|numeric|min:0', 'selling_price' => 'required|numeric|min:0',
            'stock_quantity' => 'nullable|numeric|min:0', 'reorder_level' => 'nullable|numeric|min:0',
        ]);
        DB::transaction(function () use ($data, $request) {
            $qty = (float)($data['stock_quantity'] ?? 0);
            unset($data['sku']);
            $product = ShopProduct::create([...$data, 'sku' => null, 'stock_quantity' => $qty, 'is_active' => true]);
            $baseSku = 'PRD-' . str_pad((string)$product->id, 6, '0', STR_PAD_LEFT);
            $sku = $baseSku;
            $suffix = 1;
            while (ShopProduct::where('sku', $sku)->where('id', '!=', $product->id)->exists()) {
                $sku = $baseSku . '-' . $suffix++;
            }
            $product->update(['sku' => $sku]);
            if ($qty > 0) ShopStockMovement::create(['shop_product_id'=>$product->id,'kind'=>'opening','quantity_change'=>$qty,'unit_cost'=>$product->cost_price,'reason'=>'Opening stock','movement_date'=>now()->toDateString(),'created_by'=>$request->user()->id]);
        });
        return back()->with('success', 'Product added.');
    }

    public function updateProduct(Request $request, ShopProduct $product)
    {
        $data = $request->validate([
            'name'=>'required|string|max:255','sku'=>'nullable|string|max:100|unique:shop_products,sku,'.$product->id,
            'category'=>'nullable|string|max:100','unit'=>'required|string|max:30','cost_price'=>'required|numeric|min:0','selling_price'=>'required|numeric|min:0','reorder_level'=>'nullable|numeric|min:0','is_active'=>'boolean',
        ]);
        $product->update($data);
        return back()->with('success', 'Product updated.');
    }

    public function purchase(Request $request) { return $this->saveDocument($request, 'purchase'); }
    public function sale(Request $request) { return $this->saveDocument($request, 'sale'); }

    private function saveDocument(Request $request, string $type)
    {
        $data = $request->validate([
            'reference'=>'nullable|string|max:100|unique:shop_documents,reference','party_name'=>'nullable|string|max:255',
            'document_date'=>'required|date','discount'=>'nullable|numeric|min:0','paid_amount'=>'nullable|numeric|min:0',
            'conveyance_cost'=>'nullable|numeric|min:0','other_cost'=>'nullable|numeric|min:0',
            'account_id'=>'nullable|exists:accounts,id','notes'=>'nullable|string','items'=>'required|array|min:1',
            'items.*.product_id'=>'required|exists:shop_products,id','items.*.quantity'=>'required|numeric|gt:0',
            'items.*.unit_price'=>'required|numeric|min:0',
        ]);
        DB::transaction(function () use ($data, $request, $type) {
            $rawSubtotal = collect($data['items'])->sum(fn ($row) => round((float)$row['quantity'] * (float)$row['unit_price'], 2));
            $discount = round((float)($data['discount'] ?? 0), 2);
            if ($discount > $rawSubtotal) throw ValidationException::withMessages(['discount'=>'Discount cannot exceed the subtotal.']);
            $conveyance = $type === 'purchase' ? round((float)($data['conveyance_cost'] ?? 0), 2) : 0;
            $otherCost = $type === 'purchase' ? round((float)($data['other_cost'] ?? 0), 2) : 0;
            $extraPurchaseCost = $conveyance + $otherCost;
            $purchaseCostFactor = $type === 'purchase' && $rawSubtotal > 0 ? ($rawSubtotal - $discount + $extraPurchaseCost) / $rawSubtotal : 1;
            $doc = ShopDocument::create(['type'=>$type,'reference'=>$data['reference'] ?? null,'party_name'=>$data['party_name'] ?? null,'document_date'=>$data['document_date'],'notes'=>$data['notes'] ?? null,'conveyance_cost'=>$conveyance,'other_cost'=>$otherCost,'created_by'=>$request->user()->id]);
            $subtotal = 0; $costTotal = 0;
            foreach ($data['items'] as $row) {
                $product = ShopProduct::whereKey($row['product_id'])->lockForUpdate()->firstOrFail();
                if (!$product->is_active) throw ValidationException::withMessages(['items'=>'This product is inactive.']);
                $qty = round((float)$row['quantity'], 3); $price = round((float)$row['unit_price'], 2);
                $line = round($qty * $price, 2); $cost = (float)$product->cost_price; $landedUnitCost = round($price * $purchaseCostFactor, 4);
                if ($type === 'sale' && (float)$product->stock_quantity < $qty) throw ValidationException::withMessages(['items'=>"Insufficient stock for {$product->name}."]);
                ShopDocumentItem::create(['shop_document_id'=>$doc->id,'shop_product_id'=>$product->id,'quantity'=>$qty,'unit_price'=>$price,'unit_cost'=>$type === 'purchase' ? $landedUnitCost : $cost,'line_total'=>$line,'net_total'=>$type === 'sale' ? round($line * ($rawSubtotal > 0 ? ($rawSubtotal - $discount) / $rawSubtotal : 1), 2) : $line]);
                $subtotal += $line;
                if ($type === 'purchase') {
                    $oldQty=(float)$product->stock_quantity; $newQty=$oldQty+$qty;
                    $product->cost_price=round((($oldQty*$cost)+($qty*$landedUnitCost))/$newQty, 2); $product->stock_quantity=$newQty; $product->save();
                    ShopStockMovement::create(['shop_product_id'=>$product->id,'shop_document_id'=>$doc->id,'kind'=>'purchase','quantity_change'=>$qty,'unit_cost'=>$landedUnitCost,'movement_date'=>$data['document_date'],'created_by'=>$request->user()->id]);
                } else {
                    $product->decrement('stock_quantity', $qty);
                    ShopStockMovement::create(['shop_product_id'=>$product->id,'shop_document_id'=>$doc->id,'kind'=>'sale','quantity_change'=>-$qty,'unit_cost'=>$cost,'movement_date'=>$data['document_date'],'created_by'=>$request->user()->id]);
                    $costTotal += $qty*$cost;
                }
            }
            $total=max(0,round($subtotal-$discount+$extraPurchaseCost,2)); $paid=round((float)($data['paid_amount'] ?? 0),2);
            if ($paid > $total) throw ValidationException::withMessages(['paid_amount'=>'Paid amount cannot exceed the bill total.']);
            if ($paid > 0 && empty($data['account_id'])) throw ValidationException::withMessages(['account_id'=>'Choose an account for the payment.']);
            $doc->update(['subtotal'=>$subtotal,'discount'=>$discount,'total'=>$total,'paid_amount'=>$paid,'due_amount'=>$total-$paid,'cost_total'=>$costTotal]);
            if ($paid > 0) $this->moveMoney($doc, (int)$data['account_id'], $paid, $type === 'purchase' ? 'debit':'credit', $data['document_date'], ucfirst($type)." #{$doc->id} - shop");
        });
        return back()->with('success', ucfirst($type).' saved and stock updated.');
    }

    public function adjustStock(Request $request)
    {
        $data=$request->validate(['product_id'=>'required|exists:shop_products,id','kind'=>'required|in:damage,adjustment','quantity'=>'required|numeric|gt:0','reason'=>'required|string|max:255','movement_date'=>'required|date']);
        DB::transaction(function () use ($data,$request) {
            $p=ShopProduct::whereKey($data['product_id'])->lockForUpdate()->firstOrFail(); $qty=(float)$data['quantity'];
            if ((float)$p->stock_quantity < $qty) throw ValidationException::withMessages(['quantity'=>'Quantity is greater than available stock.']);
            $p->decrement('stock_quantity',$qty);
            ShopStockMovement::create(['shop_product_id'=>$p->id,'kind'=>$data['kind'],'quantity_change'=>-$qty,'unit_cost'=>$p->cost_price,'reason'=>$data['reason'],'movement_date'=>$data['movement_date'],'created_by'=>$request->user()->id]);
        });
        return back()->with('success','Stock movement recorded.');
    }

    public function produce(Request $request)
    {
        $data=$request->validate([
            'product_id'=>'required|exists:shop_products,id','reference'=>'nullable|string|max:100|unique:shop_productions,reference',
            'production_date'=>'required|date','quantity_produced'=>'required|numeric|gt:0','labor_cost'=>'nullable|numeric|min:0','packaging_cost'=>'nullable|numeric|min:0','conveyance_cost'=>'nullable|numeric|min:0','other_cost'=>'nullable|numeric|min:0','account_id'=>'nullable|exists:accounts,id','notes'=>'nullable|string',
            'materials'=>'required|array|min:1','materials.*.product_id'=>'required|exists:shop_products,id','materials.*.quantity'=>'required|numeric|gt:0',
        ]);
        DB::transaction(function () use ($data,$request) {
            $output=ShopProduct::whereKey($data['product_id'])->lockForUpdate()->firstOrFail();
            $materialIds=collect($data['materials'])->pluck('product_id')->map(fn($id)=>(int)$id);
            if ($materialIds->contains((int)$output->id)) throw ValidationException::withMessages(['materials'=>'The finished product cannot also be selected as its own raw material.']);
            $labor=round((float)($data['labor_cost'] ?? 0),2); $packaging=round((float)($data['packaging_cost'] ?? 0),2); $conveyance=round((float)($data['conveyance_cost'] ?? 0),2); $other=round((float)($data['other_cost'] ?? 0),2);
            $directCost=$labor+$packaging+$conveyance+$other;
            if ($directCost > 0 && empty($data['account_id'])) throw ValidationException::withMessages(['account_id'=>'Select the account used to pay labor, packaging, conveyance, or other direct costs.']);
            $production=\App\Models\ShopProduction::create(['shop_product_id'=>$output->id,'account_id'=>$data['account_id'] ?? null,'reference'=>$data['reference'] ?? null,'production_date'=>$data['production_date'],'quantity_produced'=>$data['quantity_produced'],'labor_cost'=>$labor,'packaging_cost'=>$packaging,'conveyance_cost'=>$conveyance,'other_cost'=>$other,'notes'=>$data['notes'] ?? null,'created_by'=>$request->user()->id]);
            $materialCost=0;
            foreach ($data['materials'] as $row) {
                $material=ShopProduct::whereKey($row['product_id'])->lockForUpdate()->firstOrFail(); $qty=round((float)$row['quantity'],3); $cost=(float)$material->cost_price;
                if ((float)$material->stock_quantity < $qty) throw ValidationException::withMessages(['materials'=>"Insufficient stock for raw material {$material->name}."]);
                $total=round($qty*$cost,2); $materialCost += $total;
                \App\Models\ShopProductionItem::create(['shop_production_id'=>$production->id,'shop_product_id'=>$material->id,'quantity'=>$qty,'unit_cost'=>$cost,'total_cost'=>$total]);
                $material->decrement('stock_quantity',$qty);
                ShopStockMovement::create(['shop_product_id'=>$material->id,'kind'=>'production_use','quantity_change'=>-$qty,'unit_cost'=>$cost,'reason'=>"Used in production #{$production->id}",'movement_date'=>$data['production_date'],'created_by'=>$request->user()->id]);
            }
            $totalCost=round($materialCost+$directCost,2); $unitCost=round($totalCost/(float)$data['quantity_produced'],4);
            $oldQty=(float)$output->stock_quantity; $newQty=$oldQty+(float)$data['quantity_produced'];
            $output->cost_price=round((($oldQty*(float)$output->cost_price)+$totalCost)/$newQty,2); $output->stock_quantity=$newQty; $output->save();
            $production->update(['material_cost'=>$materialCost,'total_cost'=>$totalCost,'unit_cost'=>$unitCost]);
            if ($directCost > 0) $this->moveMoney($production, (int)$data['account_id'], $directCost, 'debit', $data['production_date'], "Production direct costs #{$production->id}");
            ShopStockMovement::create(['shop_product_id'=>$output->id,'kind'=>'production_in','quantity_change'=>$data['quantity_produced'],'unit_cost'=>$unitCost,'reason'=>"Finished goods from production #{$production->id}",'movement_date'=>$data['production_date'],'created_by'=>$request->user()->id]);
        });
        return back()->with('success','Production batch recorded; materials consumed and finished stock cost updated.');
    }

    public function expense(Request $request)
    {
        $data=$request->validate(['category'=>'required|string|max:100','description'=>'nullable|string|max:255','amount'=>'required|numeric|gt:0','expense_date'=>'required|date','account_id'=>'required|exists:accounts,id']);
        DB::transaction(function () use ($data) {
            $e=ShopExpense::create($data); $this->moveMoney($e,(int)$data['account_id'],(float)$data['amount'],'debit',$data['expense_date'],'Shop expense: '.$data['category']);
        });
        return back()->with('success','Shop expense recorded.');
    }

    public function collectDue(Request $request, ShopDocument $document)
    {
        $data=$request->validate(['amount'=>'required|numeric|gt:0','account_id'=>'required|exists:accounts,id','date'=>'required|date']);
        DB::transaction(function () use ($data,$document) {
            $doc=ShopDocument::whereKey($document->id)->lockForUpdate()->firstOrFail();
            if ((float)$data['amount'] > (float)$doc->due_amount) throw ValidationException::withMessages(['amount'=>'Payment cannot exceed the outstanding balance.']);
            $type=$doc->type === 'purchase' ? 'debit' : 'credit';
            $this->moveMoney($doc,(int)$data['account_id'],(float)$data['amount'],$type,$data['date'],"Shop {$doc->type} balance payment #{$doc->id}");
            $doc->increment('paid_amount',(float)$data['amount']); $doc->decrement('due_amount',(float)$data['amount']);
        });
        return back()->with('success','Balance payment recorded.');
    }

    private function moveMoney($source, int $accountId, float $amount, string $type, string $date, string $description): void
    {
        $account=Account::whereKey($accountId)->lockForUpdate()->firstOrFail();
        if ($type==='debit') { if ((float)$account->current_balance < $amount) throw ValidationException::withMessages(['account_id'=>"Insufficient balance in {$account->name}."]); $account->decrement('current_balance',$amount); }
        else $account->increment('current_balance',$amount);
        Transaction::create(['account_id'=>$account->id,'type'=>$type,'amount'=>$amount,'transaction_date'=>$date,'description'=>$description,'transactionable_id'=>$source->id,'transactionable_type'=>get_class($source)]);
    }
}
