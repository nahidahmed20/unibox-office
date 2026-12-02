<?php

namespace App\Http\Controllers;

use App\Models\Account;
use App\Models\Advance;
use App\Models\ShopDocument;
use App\Models\ShopDocumentItem;
use App\Models\ShopExpense;
use App\Models\ShopProduct;
use App\Models\ShopStockMovement;
use App\Models\Transaction;
use App\Models\Vendor;
use App\Models\VendorLedger;
use App\Models\EmployeeProfile;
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
        $docs = ShopDocument::with(['items.product', 'transactions.account:id,name', 'vendor:id,name,company_name,wallet_balance', 'advance_user:id,name'])->whereBetween('document_date', [$from, $to])->latest('document_date')->latest()->get();
        $sales = $docs->where('type', 'sale');
        $purchases = $docs->where('type', 'purchase');
        $expenses = ShopExpense::with(['transactions.account:id,name', 'advance_user:id,name', 'vendor:id,name,company_name'])
            ->whereBetween('expense_date', [$from, $to])->latest('expense_date')->get();
        $damageCost = ShopStockMovement::whereIn('kind', ['damage', 'adjustment'])->whereBetween('movement_date', [$from, $to])->selectRaw('COALESCE(SUM(ABS(quantity_change) * unit_cost),0) total')->value('total');
        $movements = ShopStockMovement::with('product:id,name,unit')->whereBetween('movement_date', [$from, $to])->latest('movement_date')->latest()->get();
        $productProfit = ShopDocumentItem::with(['product:id,name,sku,unit', 'document:id,type,document_date,discount,subtotal,total'])
            ->whereHas('document', fn ($q) => $q->where('type', 'sale')->whereBetween('document_date', [$from, $to]))
            ->get()->groupBy('shop_product_id')->map(function ($lines) {
                $first = $lines->first(); $quantity = $lines->sum('quantity');
                $revenue = $lines->sum(function ($line) { $doc=$line->document; return (float)$line->net_total > 0 ? (float)$line->net_total : ((float)$doc->subtotal > 0 ? (float)$line->line_total * (float)$doc->total / (float)$doc->subtotal : 0); });
                $cost = $lines->sum(fn ($line) => (float)$line->quantity * (float)$line->unit_cost);
                return ['product'=>$first->product,'quantity'=>$quantity,'revenue'=>round($revenue,2),'cost'=>round($cost,2),'profit'=>round($revenue-$cost,2),'unit_profit'=>$quantity > 0 ? round(($revenue-$cost)/$quantity,2) : 0];
            })->values();
        $productions = \App\Models\ShopProduction::with(['product:id,name,unit','items.product:id,name,unit','laborAssignments.employee.user:id,name'])->whereBetween('production_date', [$from,$to])->latest('production_date')->latest()->get();
        $accounts = Account::where('is_active', true)->orderBy('name')->get(['id', 'name', 'current_balance']);
        $vendors = Vendor::orderBy('name')->get(['id', 'name', 'company_name', 'wallet_balance']);
        $advanceUsers = Advance::query()
            ->select('user_id')
            ->selectRaw('SUM(amount - settled_amount - returned_amount) as available_amount')
            ->whereRaw('(amount - settled_amount - returned_amount) > 0')
            ->groupBy('user_id')
            ->with('user:id,name')
            ->get()
            ->map(fn ($advance) => [
                'id' => (int) $advance->user_id,
                'name' => $advance->user?->name ?? ('Staff #' . $advance->user_id),
                'available_amount' => round((float) $advance->available_amount, 2),
            ])->values();
        $employees = EmployeeProfile::with('user:id,name')->get()->map(fn ($profile) => ['id'=>$profile->id,'name'=>$profile->user?->name ?? ('Staff #'.$profile->id)]);
        $lowStock = $products->filter(fn ($p) => (float)$p->stock_quantity <= (float)$p->reorder_level)->values();
        $stockValueForType = fn (string $type) => round($products->where('product_type', $type)->sum(fn ($p) => (float) $p->stock_quantity * (float) $p->cost_price), 2);
        return Inertia::render('Admin/Shop/Index', [
            'products' => $products, 'documents' => $docs, 'expenses' => $expenses, 'accounts' => $accounts, 'vendors' => $vendors, 'advanceUsers' => $advanceUsers, 'employees' => $employees, 'movements' => $movements, 'productProfit' => $productProfit, 'productions' => $productions,
            'lowStock' => $lowStock,
            'summary' => [
                'stock_value' => round($products->sum(fn($p) => (float)$p->stock_quantity * (float)$p->cost_price), 2),
                'raw_material_stock_value' => $stockValueForType('raw_material'),
                'manufactured_stock_value' => $stockValueForType('manufactured'),
                'resale_stock_value' => $stockValueForType('resale'),
                'sales' => round($sales->sum('total'), 2), 'purchases' => round($purchases->sum('total'), 2),
                'received' => round($sales->sum('paid_amount'), 2), 'purchase_paid' => round($purchases->sum('paid_amount'), 2),
                'receivable' => round(ShopDocument::where('type','sale')->sum('due_amount'), 2), 'payable' => round(ShopDocument::where('type','purchase')->sum('due_amount'), 2),
                'cogs' => round($sales->sum('cost_total'), 2), 'damage' => round((float)$damageCost, 2),
                'expenses' => round($expenses->sum('amount'), 2),
                'profit' => round($sales->sum('total') - $sales->sum('cost_total') - (float)$damageCost - $expenses->sum('amount'), 2),
            ], 'filters' => compact('from', 'to'),
        ]);
    }

    public function storeVendor(Request $request)
    {
        $data = $request->validate([
            'name' => 'required|string|max:255',
            'company_name' => 'nullable|string|max:255',
            'phone' => 'nullable|string|max:20|unique:vendors,phone',
            'address' => 'nullable|string',
        ]);

        $vendor = Vendor::create($data);

        return response()->json([
            'vendor' => $vendor->only(['id', 'name', 'company_name', 'phone', 'wallet_balance']),
        ], 201);
    }

    public function showProduct(ShopProduct $product)
    {
        $product->loadCount(['movements']);
        $movements = ShopStockMovement::where('shop_product_id', $product->id)
            ->orderByDesc('movement_date')->orderByDesc('id')->get();
        $documents = ShopDocumentItem::with('document:id,type,reference,party_name,document_date,subtotal,discount,total,paid_amount,due_amount')
            ->where('shop_product_id', $product->id)
            ->latest('id')->get();
        $productionInputs = \App\Models\ShopProductionItem::with('production.product:id,name,unit')
            ->where('shop_product_id', $product->id)->latest('id')->get();
        $productionOutputs = \App\Models\ShopProduction::with('items.product:id,name,unit')
            ->where('shop_product_id', $product->id)->latest('production_date')->latest()->get();

        return response()->json([
            'product' => $product,
            'movements' => $movements,
            'documents' => $documents,
            'production_inputs' => $productionInputs,
            'production_outputs' => $productionOutputs,
        ]);
    }

    public function storeProduct(Request $request)
    {
        $data = $request->validate([
            'name' => 'required|string|max:255',
            'category' => 'nullable|string|max:100', 'product_type' => 'nullable|in:raw_material,manufactured,resale', 'unit' => 'required|string|max:30',
            'cost_price' => 'nullable|numeric|min:0', 'selling_price' => 'nullable|numeric|min:0',
            'stock_quantity' => 'nullable|numeric|min:0', 'reorder_level' => 'nullable|numeric|min:0',
            'stock_entry_type' => 'nullable|in:purchase,opening',
            'reference' => 'nullable|string|max:100|unique:shop_documents,reference', 'vendor_id'=>'nullable|exists:vendors,id',
            'party_name' => 'nullable|string|max:255', 'document_date' => 'nullable|date',
            'paid_amount' => 'nullable|numeric|min:0', 'account_id' => 'nullable|exists:accounts,id',
            'account_payments' => 'nullable|array', 'account_payments.*.account_id' => 'nullable|exists:accounts,id',
            'account_payments.*.amount' => 'nullable|numeric|min:0',
        ]);
        if ((float) ($data['stock_quantity'] ?? 0) > 0 && (!array_key_exists('cost_price', $data) || $data['cost_price'] === null)) {
            throw ValidationException::withMessages(['cost_price' => 'Enter a cost price when adding opening stock.']);
        }
        $data['cost_price'] = round((float) ($data['cost_price'] ?? 0), 2);
        $data['selling_price'] = round((float) ($data['selling_price'] ?? 0), 2);
        $stockEntryType = $data['stock_entry_type'] ?? 'purchase';
        $quantity = (float) ($data['stock_quantity'] ?? 0);
        $openingCost = round($quantity * (float) $data['cost_price'], 2);
        $paid = round((float) ($data['paid_amount'] ?? 0), 2);
        if (($quantity <= 0 || $stockEntryType !== 'purchase') && $paid > 0) {
            throw ValidationException::withMessages(['paid_amount' => 'A paid amount is allowed only when recording stock as a purchase.']);
        }
        if ($quantity > 0 && $stockEntryType === 'purchase' && $paid > $openingCost) {
            throw ValidationException::withMessages(['paid_amount' => 'Paid amount cannot exceed the initial purchase total.']);
        }
        DB::transaction(function () use ($data, $request, $stockEntryType, $quantity, $openingCost, $paid) {
            $qty = $quantity;
            $purchaseData = $data;
            unset($data['stock_entry_type'], $data['reference'], $data['party_name'], $data['document_date'], $data['paid_amount'], $data['account_id'], $data['account_payments']);
            unset($data['sku']);
            $product = ShopProduct::create([...$data, 'product_type' => $data['product_type'] ?? 'resale', 'sku' => null, 'stock_quantity' => $qty, 'is_active' => true]);
            $baseSku = 'PRD-' . str_pad((string)$product->id, 6, '0', STR_PAD_LEFT);
            $sku = $baseSku;
            $suffix = 1;
            while (ShopProduct::where('sku', $sku)->where('id', '!=', $product->id)->exists()) {
                $sku = $baseSku . '-' . $suffix++;
            }
            $product->update(['sku' => $sku]);
            if ($qty > 0 && $stockEntryType === 'purchase') {
                $date = $purchaseData['document_date'] ?? now()->toDateString();
                $document = ShopDocument::create([
                    'type'=>'purchase','reference'=>$purchaseData['reference'] ?? null,'party_name'=>$purchaseData['party_name'] ?? null,'vendor_id'=>$purchaseData['vendor_id'] ?? null,
                    'document_date'=>$date,'subtotal'=>$openingCost,'discount'=>0,'conveyance_cost'=>0,'other_cost'=>0,
                    'total'=>$openingCost,'paid_amount'=>$paid,'initial_paid_amount'=>$paid,'due_amount'=>$openingCost-$paid,'cost_total'=>0,
                    'notes'=>'Initial stock purchase','created_by'=>$request->user()->id,
                ]);
                ShopDocumentItem::create([
                    'shop_document_id'=>$document->id,'shop_product_id'=>$product->id,'quantity'=>$qty,
                    'unit_price'=>$product->cost_price,'unit_cost'=>$product->cost_price,
                    'line_total'=>$openingCost,'net_total'=>$openingCost,
                ]);
                ShopStockMovement::create([
                    'shop_product_id'=>$product->id,'shop_document_id'=>$document->id,'kind'=>'purchase',
                    'quantity_change'=>$qty,'unit_cost'=>$product->cost_price,'movement_date'=>$date,
                    'created_by'=>$request->user()->id,
                ]);
                if ($paid > 0) {
                    $allocations = app(\App\Services\AccountAllocationService::class)->fromRequest($purchaseData, $paid);
                    foreach ($allocations as $allocation) {
                        $this->moveMoney($document, $allocation['account_id'], $allocation['amount'], 'debit', $date, "Shop purchase #{$document->id} - initial stock");
                    }
                }
            } elseif ($qty > 0) {
                ShopStockMovement::create(['shop_product_id'=>$product->id,'kind'=>'opening','quantity_change'=>$qty,'unit_cost'=>$product->cost_price,'reason'=>'Opening stock balance','movement_date'=>now()->toDateString(),'created_by'=>$request->user()->id]);
            }
        });
        return back()->with('success', $quantity > 0 && $stockEntryType === 'purchase' ? 'Product and initial purchase recorded; selected account balances updated.' : 'Product added.');
    }

    public function updateProduct(Request $request, ShopProduct $product)
    {
        $data = $request->validate([
            'name'=>'required|string|max:255','sku'=>'nullable|string|max:100|unique:shop_products,sku,'.$product->id,
            'category'=>'nullable|string|max:100','product_type'=>'required|in:raw_material,manufactured,resale','unit'=>'required|string|max:30','cost_price'=>'required|numeric|min:0','selling_price'=>'nullable|numeric|min:0','reorder_level'=>'nullable|numeric|min:0','is_active'=>'boolean',
        ]);
        if (array_key_exists('selling_price', $data)) {
            $data['selling_price'] = round((float) ($data['selling_price'] ?? 0), 2);
        }
        $product->update($data);
        return back()->with('success', 'Product updated.');
    }

    public function destroyProduct(ShopProduct $product)
    {
        DB::transaction(function () use ($product) {
            $product = ShopProduct::whereKey($product->id)->lockForUpdate()->firstOrFail();
            if ((float) $product->stock_quantity !== 0.0) {
                throw ValidationException::withMessages(['product' => 'A product with stock on hand cannot be deleted. Adjust or use the stock first.']);
            }
            $hasHistory = ShopDocumentItem::where('shop_product_id', $product->id)->exists()
                || \App\Models\ShopProductionItem::where('shop_product_id', $product->id)->exists()
                || ShopStockMovement::where('shop_product_id', $product->id)->exists();
            if ($hasHistory) {
                throw ValidationException::withMessages(['product' => 'This product has purchase, sale, production, or stock history. Deactivate it instead to preserve the inventory audit trail.']);
            }
            $product->delete();
        });

        return back()->with('success', 'Product deleted.');
    }

    public function purchase(Request $request) { return $this->saveDocument($request, 'purchase'); }
    public function sale(Request $request) { return $this->saveDocument($request, 'sale'); }

    public function updatePurchase(Request $request, ShopDocument $document)
    {
        return $this->saveDocument($request, 'purchase', $document);
    }

    public function destroyPurchase(ShopDocument $document)
    {
        DB::transaction(function () use ($document) {
            $doc = ShopDocument::whereKey($document->id)->lockForUpdate()->firstOrFail();
            if ($doc->type !== 'purchase') abort(404);
            $productIds = $this->removePurchaseStock($doc);
            $this->reversePurchasePayments($doc);
            $doc->delete();
            foreach ($productIds as $productId) $this->recalculateProductInventory($productId);
        });

        return back()->with('success', 'Purchase deleted and stock/payment balances restored.');
    }

    private function saveDocument(Request $request, string $type, ?ShopDocument $existingDocument = null)
    {
        $referenceRule = 'nullable|string|max:100' . ($existingDocument ? '|unique:shop_documents,reference,' . $existingDocument->id : '|unique:shop_documents,reference');
        $data = $request->validate([
            'reference'=>$referenceRule,'party_name'=>'nullable|string|max:255','vendor_id'=>'nullable|exists:vendors,id',
            'document_date'=>'required|date','discount'=>'nullable|numeric|min:0','paid_amount'=>'nullable|numeric|min:0',
            'conveyance_cost'=>'nullable|numeric|min:0','other_cost'=>'nullable|numeric|min:0',
            'account_id'=>'nullable|exists:accounts,id','notes'=>'nullable|string','items'=>'required|array|min:1',
            'account_payments'=>'nullable|array','account_payments.*.account_id'=>'nullable|exists:accounts,id','account_payments.*.amount'=>'nullable|numeric|min:0',
            'advance_user_id'=>'nullable|exists:users,id',
            'staff_advance_amount'=>'nullable|numeric|decimal:0,2|min:0',
            'vendor_advance_amount'=>'nullable|numeric|decimal:0,2|min:0',
            'items.*.product_id'=>'required|exists:shop_products,id','items.*.quantity'=>'required|numeric|gt:0',
            'items.*.unit_price'=>'required|numeric|min:0',
            'items.*.line_total'=>'nullable|numeric|min:0',
            'items.*.purchase_unit'=>$type === 'purchase' ? 'required|string|max:30' : 'nullable',
            'items.*.conversion_factor'=>$type === 'purchase' ? 'required|numeric|gt:0' : 'nullable',
        ]);
        DB::transaction(function () use ($data, $request, $type, $existingDocument) {
            $previousProductIds = [];
            if ($existingDocument) {
                $doc = ShopDocument::whereKey($existingDocument->id)->lockForUpdate()->firstOrFail();
                if ($doc->type !== 'purchase' || $type !== 'purchase') abort(404);
                if ($this->purchaseHasLaterPayments($doc)) throw ValidationException::withMessages(['purchase' => 'This purchase has later due-payment entries. Reverse those payments before editing it.']);
                $previousProductIds = $this->removePurchaseStock($doc);
                $this->reversePurchasePayments($doc);
                $doc->items()->delete();
                foreach ($previousProductIds as $productId) $this->recalculateProductInventory($productId);
            }
            $rawSubtotal = collect($data['items'])->sum(fn ($row) => $type === 'purchase'
                ? round((float)($row['line_total'] ?? ((float)$row['quantity'] * (float)$row['unit_price'])), 2)
                : round((float)$row['quantity'] * (float)$row['unit_price'], 2));
            $discount = round((float)($data['discount'] ?? 0), 2);
            if ($discount > $rawSubtotal) throw ValidationException::withMessages(['discount'=>'Discount cannot exceed the subtotal.']);
            $conveyance = $type === 'purchase' ? round((float)($data['conveyance_cost'] ?? 0), 2) : 0;
            $otherCost = $type === 'purchase' ? round((float)($data['other_cost'] ?? 0), 2) : 0;
            $extraPurchaseCost = $conveyance + $otherCost;
            $totalPurchaseQuantity = $type === 'purchase'
                ? collect($data['items'])->sum(fn ($row) => round((float) $row['quantity'] * (float) $row['conversion_factor'], 3))
                : 0;
            $purchaseCostFactor = $type === 'purchase' && $rawSubtotal > 0 ? ($rawSubtotal - $discount + $extraPurchaseCost) / $rawSubtotal : 1;
            if ($existingDocument) {
                $doc->update(['reference'=>$data['reference'] ?? null,'party_name'=>$data['party_name'] ?? null,'vendor_id'=>$data['vendor_id'] ?? null,'document_date'=>$data['document_date'],'notes'=>$data['notes'] ?? null,'conveyance_cost'=>$conveyance,'other_cost'=>$otherCost]);
            } else {
                $doc = ShopDocument::create(['type'=>$type,'reference'=>$data['reference'] ?? null,'party_name'=>$data['party_name'] ?? null,'vendor_id'=>$data['vendor_id'] ?? null,'document_date'=>$data['document_date'],'notes'=>$data['notes'] ?? null,'conveyance_cost'=>$conveyance,'other_cost'=>$otherCost,'created_by'=>$request->user()->id]);
            }
            $subtotal = 0; $costTotal = 0;
            foreach ($data['items'] as $index => $row) {
                $product = ShopProduct::whereKey($row['product_id'])->lockForUpdate()->firstOrFail();
                if (!$product->is_active) throw ValidationException::withMessages(['items'=>'This product is inactive.']);
                $purchaseQty = round((float)$row['quantity'], 3);
                $conversionFactor = $type === 'purchase' ? round((float)$row['conversion_factor'], 6) : 1;
                $qty = $type === 'purchase' ? round($purchaseQty * $conversionFactor, 3) : $purchaseQty;
                if ($qty <= 0) throw ValidationException::withMessages(["items.{$index}.conversion_factor"=>'The conversion must result in at least 0.001 stock units.']);
                $line = $type === 'purchase'
                    ? round((float)($row['line_total'] ?? ($purchaseQty * (float)$row['unit_price'])), 2)
                    : round($purchaseQty * (float)$row['unit_price'], 2);
                $price = $type === 'purchase' && $purchaseQty > 0
                    ? round($line / $purchaseQty, 2)
                    : round((float)$row['unit_price'], 2);
                $cost = (float)$product->cost_price;
                $landedUnitCost = $type === 'purchase' && $rawSubtotal <= 0 && $totalPurchaseQuantity > 0
                    ? round($extraPurchaseCost / $totalPurchaseQuantity, 4)
                    : round(($type === 'purchase' ? $line / $qty : $price) * $purchaseCostFactor, 4);
                if ($type === 'sale' && (float)$product->stock_quantity < $qty) throw ValidationException::withMessages(['items'=>"Insufficient stock for {$product->name}."]);
                ShopDocumentItem::create(['shop_document_id'=>$doc->id,'shop_product_id'=>$product->id,'quantity'=>$qty,'purchase_quantity'=>$type === 'purchase' ? $purchaseQty : null,'purchase_unit'=>$type === 'purchase' ? $row['purchase_unit'] : null,'conversion_factor'=>$type === 'purchase' ? $conversionFactor : null,'unit_price'=>$price,'unit_cost'=>$type === 'purchase' ? $landedUnitCost : $cost,'line_total'=>$line,'net_total'=>$type === 'sale' ? round($line * ($rawSubtotal > 0 ? ($rawSubtotal - $discount) / $rawSubtotal : 1), 2) : $line]);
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
            $staffAdvanceAmount = $type === 'purchase' ? round((float) ($data['staff_advance_amount'] ?? 0), 2) : 0;
            $vendorAdvanceAmount = $type === 'purchase' ? round((float) ($data['vendor_advance_amount'] ?? 0), 2) : 0;
            if ($type !== 'purchase' && ((float) ($data['staff_advance_amount'] ?? 0) > 0 || (float) ($data['vendor_advance_amount'] ?? 0) > 0)) {
                throw ValidationException::withMessages(['paid_amount'=>'Staff or vendor advances can only pay for purchases.']);
            }
            if ($staffAdvanceAmount + $vendorAdvanceAmount > $paid) {
                throw ValidationException::withMessages(['paid_amount'=>'Advance allocations cannot exceed the amount paid now.']);
            }
            if ($staffAdvanceAmount > 0 && empty($data['advance_user_id'])) {
                throw ValidationException::withMessages(['advance_user_id'=>'Select the staff member whose advance will be used.']);
            }
            if ($vendorAdvanceAmount > 0 && empty($data['vendor_id'])) {
                throw ValidationException::withMessages(['vendor_id'=>'Select a supplier before using vendor advance.']);
            }
            $accountAmount = round($paid - $staffAdvanceAmount - $vendorAdvanceAmount, 2);
            $allocations = $accountAmount > 0
                ? app(\App\Services\AccountAllocationService::class)->fromRequest($data, $accountAmount)
                : [];
            $data['account_id'] = $allocations[0]['account_id'] ?? null;

            $vendor = null;
            if ($vendorAdvanceAmount > 0) {
                $vendor = Vendor::whereKey($data['vendor_id'])->lockForUpdate()->firstOrFail();
                if ((float) $vendor->wallet_balance < $vendorAdvanceAmount) {
                    throw ValidationException::withMessages([
                        'vendor_advance_amount'=>'Insufficient supplier advance balance. Available: ৳' . number_format((float) $vendor->wallet_balance, 2),
                    ]);
                }
            }

            $doc->update([
                'subtotal'=>$subtotal,'discount'=>$discount,'total'=>$total,'paid_amount'=>$paid,
                'due_amount'=>$total-$paid,'cost_total'=>$costTotal,
                'advance_user_id'=>$staffAdvanceAmount > 0 ? $data['advance_user_id'] : null,
                'staff_advance_amount'=>$staffAdvanceAmount,
                'vendor_advance_amount'=>$vendorAdvanceAmount,
                'initial_paid_amount'=>$paid,
            ]);
            foreach ($allocations as $allocation) {
                $this->moveMoney($doc, $allocation['account_id'], $allocation['amount'], $type === 'purchase' ? 'debit' : 'credit', $data['document_date'], ucfirst($type)." #{$doc->id} - shop");
            }
            if ($staffAdvanceAmount > 0) {
                app(\App\Services\AdvanceSettlementService::class)->consume($doc, (int) $data['advance_user_id'], $staffAdvanceAmount);
            }
            if ($vendor) {
                $vendor->decrement('wallet_balance', $vendorAdvanceAmount);
                VendorLedger::create([
                    'vendor_id'=>$vendor->id,'type'=>'debit','amount'=>$vendorAdvanceAmount,'date'=>$data['document_date'],
                    'description'=>"Shop purchase advance #{$doc->id}",
                ]);
            }
        });
        return back()->with('success', ucfirst($type).' saved and stock updated.');
    }

    private function reversePurchasePayments(ShopDocument $document): void
    {
        app(\App\Services\AccountAllocationService::class)->reverse($document, 'debit');

        $staffAdvanceAmount = (float) ($document->staff_advance_amount ?? 0);
        $hadStaffSettlement = app(\App\Services\AdvanceSettlementService::class)->refund($document);
        if ($staffAdvanceAmount > 0 && !$hadStaffSettlement) {
            throw ValidationException::withMessages(['purchase'=>'Staff advance settlement history is missing; this purchase payment cannot be reversed safely.']);
        }

        $vendorAdvanceAmount = round((float) ($document->vendor_advance_amount ?? 0), 2);
        if ($vendorAdvanceAmount <= 0) return;

        $ledgers = VendorLedger::where('vendor_id', $document->vendor_id)
            ->where('type', 'debit')
            ->whereIn('description', [
                "Shop purchase advance #{$document->id}",
                "Shop purchase balance payment advance #{$document->id}",
            ])
            ->lockForUpdate()
            ->get();
        $ledgerTotal = round((float) $ledgers->sum('amount'), 2);
        if ($ledgers->isEmpty() || $ledgerTotal !== $vendorAdvanceAmount) {
            throw ValidationException::withMessages(['purchase'=>'Supplier advance ledger history is missing or does not match; this purchase payment cannot be reversed safely.']);
        }

        $vendor = Vendor::whereKey($document->vendor_id)->lockForUpdate()->first();
        if (!$vendor) {
            throw ValidationException::withMessages(['purchase'=>'The supplier record is missing; this purchase payment cannot be reversed safely.']);
        }

        $vendor->increment('wallet_balance', $vendorAdvanceAmount);
        foreach ($ledgers as $ledger) $ledger->delete();
    }

    private function purchaseHasLaterPayments(ShopDocument $document): bool
    {
        return (float) $document->paid_amount > (float) ($document->initial_paid_amount ?? $document->paid_amount) + 0.005
            || Transaction::where('transactionable_type', $document->getMorphClass())
                ->where('transactionable_id', $document->id)
                ->where('description', 'like', "Shop purchase balance payment #{$document->id}%")
                ->exists();
    }

    private function removePurchaseStock(ShopDocument $doc): array
    {
        $movements = ShopStockMovement::where('shop_document_id', $doc->id)->where('kind', 'purchase')->get();
        $itemProductIds = $doc->items()->pluck('shop_product_id')->all();
        $productIds = $movements->pluck('shop_product_id')->merge($itemProductIds)->unique()->values()->all();
        foreach ($movements->groupBy('shop_product_id') as $productId => $rows) {
            $lastPurchaseMovementId = (int) $rows->max('id');
            $usedLater = ShopStockMovement::where('shop_product_id', $productId)
                ->where('id', '>', $lastPurchaseMovementId)->where('quantity_change', '<', 0)->exists();
            if ($usedLater) {
                throw ValidationException::withMessages(['purchase' => 'This purchase stock has already been used or written off. It cannot be edited or deleted safely.']);
            }
        }
        ShopStockMovement::where('shop_document_id', $doc->id)->where('kind', 'purchase')->delete();
        return $productIds;
    }

    private function recalculateProductInventory(int $productId): void
    {
        $product = ShopProduct::whereKey($productId)->lockForUpdate()->first();
        if (!$product) return;
        $totals = ShopStockMovement::where('shop_product_id', $productId)
            ->selectRaw('COALESCE(SUM(quantity_change),0) as quantity, COALESCE(SUM(quantity_change * unit_cost),0) as value')->first();
        $quantity = (float) $totals->quantity;
        if ($quantity < -0.0005) throw ValidationException::withMessages(['purchase' => 'This purchase cannot be changed because later stock history depends on it.']);
        $product->stock_quantity = round(max(0, $quantity), 3);
        $product->cost_price = $quantity > 0 ? round((float) $totals->value / $quantity, 2) : 0;
        $product->save();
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
            'account_payments'=>'nullable|array','account_payments.*.account_id'=>'nullable|exists:accounts,id','account_payments.*.amount'=>'nullable|numeric|min:0',
            'materials'=>'required|array|min:1','materials.*.product_id'=>'required|exists:shop_products,id','materials.*.quantity'=>'required|numeric|gt:0',
            'labor_assignments'=>'nullable|array','labor_assignments.*.employee_profile_id'=>'nullable|exists:employee_profiles,id','labor_assignments.*.amount'=>'required|numeric|gt:0',
        ]);
        DB::transaction(function () use ($data,$request) {
            $output=ShopProduct::whereKey($data['product_id'])->lockForUpdate()->firstOrFail();
            if ($output->product_type !== 'manufactured') {
                throw ValidationException::withMessages(['product_id'=>'Choose a product classified as made in shop.']);
            }
            $materialIds=collect($data['materials'])->pluck('product_id')->map(fn($id)=>(int)$id);
            if ($materialIds->contains((int)$output->id)) throw ValidationException::withMessages(['materials'=>'The finished product cannot also be selected as its own raw material.']);
            $labor=round((float)($data['labor_cost'] ?? 0),2); $packaging=round((float)($data['packaging_cost'] ?? 0),2); $conveyance=round((float)($data['conveyance_cost'] ?? 0),2); $other=round((float)($data['other_cost'] ?? 0),2);
            $laborRows = collect($data['labor_assignments'] ?? [])->filter(fn ($row) => (float) ($row['amount'] ?? 0) > 0)->values();
            if ($laborRows->isNotEmpty() && abs(round((float) $laborRows->sum(fn ($row) => (float) $row['amount']), 2) - $labor) > 0.005) {
                throw ValidationException::withMessages(['labor_assignments' => 'Staff labor amounts must equal the labor cost total.']);
            }
            $directCost=$labor+$packaging+$conveyance+$other;
            if ($directCost > 0 && empty($data['account_id']) && empty($data['account_payments'])) throw ValidationException::withMessages(['account_payments'=>'Select the account(s) used to pay production direct costs.']);
            $allocations = $directCost > 0 ? app(\App\Services\AccountAllocationService::class)->fromRequest($data, $directCost) : [];
            $production=\App\Models\ShopProduction::create(['shop_product_id'=>$output->id,'account_id'=>$allocations[0]['account_id'] ?? ($data['account_id'] ?? null),'reference'=>$data['reference'] ?? null,'production_date'=>$data['production_date'],'quantity_produced'=>$data['quantity_produced'],'labor_cost'=>$labor,'packaging_cost'=>$packaging,'conveyance_cost'=>$conveyance,'other_cost'=>$other,'notes'=>$data['notes'] ?? null,'created_by'=>$request->user()->id]);
            foreach ($laborRows as $row) {
                $employee = !empty($row['employee_profile_id']) ? EmployeeProfile::with('user')->find($row['employee_profile_id']) : null;
                \App\Models\ShopProductionLabor::create(['shop_production_id'=>$production->id,'employee_profile_id'=>$employee?->id,'employee_name'=>$employee?->user?->name ?? null,'amount'=>round((float)$row['amount'],2)]);
            }
            $materialCost=0;
            foreach ($data['materials'] as $row) {
                $material=ShopProduct::whereKey($row['product_id'])->lockForUpdate()->firstOrFail(); $qty=round((float)$row['quantity'],3); $cost=(float)$material->cost_price;
                if ($material->product_type !== 'raw_material') {
                    throw ValidationException::withMessages(['materials'=>"{$material->name} must be classified as a raw material before it can be used in production."]);
                }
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
            if ($directCost > 0) {
                $staffSummary = $production->laborAssignments()->whereNotNull('employee_name')->get()->map(fn ($row) => $row->employee_name.' '.number_format((float)$row->amount,2))->implode(', ');
                $description = "Production direct costs #{$production->id}".($staffSummary ? "; staff labor: {$staffSummary}" : '');
                foreach ($allocations as $allocation) $this->moveMoney($production, $allocation['account_id'], $allocation['amount'], 'debit', $data['production_date'], $description);
            }
            ShopStockMovement::create(['shop_product_id'=>$output->id,'kind'=>'production_in','quantity_change'=>$data['quantity_produced'],'unit_cost'=>$unitCost,'reason'=>"Finished goods from production #{$production->id}",'movement_date'=>$data['production_date'],'created_by'=>$request->user()->id]);
        });
        return back()->with('success','Production batch recorded; materials consumed and finished stock cost updated.');
    }

    public function expense(Request $request)
    {
        $data = $request->validate([
            'category' => 'nullable|string|max:100',
            'description' => 'nullable|string|max:255',
            'amount' => 'required|numeric|decimal:0,2|gt:0',
            'expense_date' => 'required|date',
            'account_id' => 'nullable|exists:accounts,id',
            'account_payments' => 'nullable|array',
            'account_payments.*.account_id' => 'nullable|exists:accounts,id',
            'account_payments.*.amount' => 'nullable|numeric|min:0',
            'advance_user_id' => 'nullable|exists:users,id',
            'staff_advance_amount' => 'nullable|numeric|decimal:0,2|min:0',
            'vendor_id' => 'nullable|exists:vendors,id',
            'vendor_advance_amount' => 'nullable|numeric|decimal:0,2|min:0',
        ]);

        $data['category'] = filled($data['category'] ?? null) ? $data['category'] : 'General';
        $amount = round((float) $data['amount'], 2);
        $staffAdvanceAmount = round((float) ($data['staff_advance_amount'] ?? 0), 2);
        $vendorAdvanceAmount = round((float) ($data['vendor_advance_amount'] ?? 0), 2);
        $accountAmount = round($amount - $staffAdvanceAmount - $vendorAdvanceAmount, 2);
        if ($accountAmount < 0) {
            throw ValidationException::withMessages([
                'account_payments' => 'Account, staff advance, and vendor advance allocations cannot exceed the expense amount.',
            ]);
        }
        if ($staffAdvanceAmount > 0 && empty($data['advance_user_id'])) {
            throw ValidationException::withMessages(['advance_user_id' => 'Select the staff member whose advance will be used.']);
        }
        if ($vendorAdvanceAmount > 0 && empty($data['vendor_id'])) {
            throw ValidationException::withMessages(['vendor_id' => 'Select the vendor whose advance will be used.']);
        }
        if ($accountAmount <= 0 && $staffAdvanceAmount <= 0 && $vendorAdvanceAmount <= 0) {
            throw ValidationException::withMessages(['account_payments' => 'Allocate the expense amount across at least one payment source.']);
        }

        $allocations = $accountAmount > 0
            ? app(\App\Services\AccountAllocationService::class)->fromRequest($data, $accountAmount)
            : [];
        $data['account_id'] = $allocations[0]['account_id'] ?? null;

        DB::transaction(function () use ($data, $amount, $staffAdvanceAmount, $vendorAdvanceAmount, $allocations) {
            $vendor = null;
            if ($vendorAdvanceAmount > 0) {
                $vendor = Vendor::whereKey($data['vendor_id'])->lockForUpdate()->firstOrFail();
                if ((float) $vendor->wallet_balance < $vendorAdvanceAmount) {
                    throw ValidationException::withMessages([
                        'vendor_advance_amount' => 'Insufficient vendor advance balance. Available: ৳' . number_format((float) $vendor->wallet_balance, 2),
                    ]);
                }
            }

            $expense = ShopExpense::create([
                'category' => $data['category'],
                'description' => $data['description'] ?? null,
                'amount' => $amount,
                'expense_date' => $data['expense_date'],
                'account_id' => $data['account_id'],
                'advance_user_id' => $staffAdvanceAmount > 0 ? $data['advance_user_id'] : null,
                'staff_advance_amount' => $staffAdvanceAmount,
                'vendor_id' => $vendorAdvanceAmount > 0 ? $data['vendor_id'] : null,
                'vendor_advance_amount' => $vendorAdvanceAmount,
            ]);

            if ($allocations) {
                app(\App\Services\AccountAllocationService::class)->replace(
                    $expense,
                    $allocations,
                    'debit',
                    $data['expense_date'],
                    'Shop expense: ' . $data['category']
                );
            }
            if ($staffAdvanceAmount > 0) {
                app(\App\Services\AdvanceSettlementService::class)->consume(
                    $expense,
                    (int) $data['advance_user_id'],
                    $staffAdvanceAmount
                );
            }
            if ($vendor) {
                $vendor->decrement('wallet_balance', $vendorAdvanceAmount);
                VendorLedger::create([
                    'vendor_id' => $vendor->id,
                    'type' => 'debit',
                    'amount' => $vendorAdvanceAmount,
                    'date' => $data['expense_date'],
                    'description' => "Shop Expense #{$expense->id}: {$data['category']}",
                ]);
            }
        });
        return back()->with('success','Shop expense recorded.');
    }

    public function collectDue(Request $request, ShopDocument $document)
    {
        $data = $request->validate([
            'amount'=>'required|numeric|decimal:0,2|gt:0',
            'account_id'=>'nullable|exists:accounts,id',
            'account_payments'=>'nullable|array',
            'account_payments.*.account_id'=>'nullable|exists:accounts,id',
            'account_payments.*.amount'=>'nullable|numeric|min:0',
            'advance_user_id'=>'nullable|exists:users,id',
            'staff_advance_amount'=>'nullable|numeric|decimal:0,2|min:0',
            'vendor_advance_amount'=>'nullable|numeric|decimal:0,2|min:0',
            'date'=>'required|date',
        ]);
        DB::transaction(function () use ($data, $document) {
            $doc = ShopDocument::whereKey($document->id)->lockForUpdate()->firstOrFail();
            $amount = round((float) $data['amount'], 2);
            if ($amount > (float) $doc->due_amount) throw ValidationException::withMessages(['amount'=>'Payment cannot exceed the outstanding balance.']);
            $staffAmount = $doc->type === 'purchase' ? round((float) ($data['staff_advance_amount'] ?? 0), 2) : 0;
            $vendorAmount = $doc->type === 'purchase' ? round((float) ($data['vendor_advance_amount'] ?? 0), 2) : 0;
            if ($doc->type !== 'purchase' && ((float) ($data['staff_advance_amount'] ?? 0) > 0 || (float) ($data['vendor_advance_amount'] ?? 0) > 0)) {
                throw ValidationException::withMessages(['amount'=>'Staff or vendor advances can only settle purchase balances.']);
            }
            if ($staffAmount + $vendorAmount > $amount) {
                throw ValidationException::withMessages(['amount'=>'Advance allocations cannot exceed the payment amount.']);
            }
            if ($staffAmount > 0 && empty($data['advance_user_id'])) {
                throw ValidationException::withMessages(['advance_user_id'=>'Select the staff member whose advance will be used.']);
            }
            if ($staffAmount > 0 && (float) ($doc->staff_advance_amount ?? 0) > 0 && (int) $doc->advance_user_id !== (int) $data['advance_user_id']) {
                throw ValidationException::withMessages(['advance_user_id'=>'Use the same staff member for this purchase, or settle the purchase with a separate payment entry.']);
            }
            if ($vendorAmount > 0 && empty($doc->vendor_id)) {
                throw ValidationException::withMessages(['vendor_advance_amount'=>'Select a registered supplier on the purchase before using vendor advance.']);
            }

            $accountAmount = round($amount - $staffAmount - $vendorAmount, 2);
            $allocations = $accountAmount > 0
                ? app(\App\Services\AccountAllocationService::class)->fromRequest($data, $accountAmount)
                : [];
            $vendor = null;
            if ($vendorAmount > 0) {
                $vendor = Vendor::whereKey($doc->vendor_id)->lockForUpdate()->firstOrFail();
                if ((float) $vendor->wallet_balance < $vendorAmount) {
                    throw ValidationException::withMessages([
                        'vendor_advance_amount'=>'Insufficient supplier advance balance. Available: ৳' . number_format((float) $vendor->wallet_balance, 2),
                    ]);
                }
            }

            $type = $doc->type === 'purchase' ? 'debit' : 'credit';
            foreach ($allocations as $allocation) {
                $this->moveMoney($doc, $allocation['account_id'], $allocation['amount'], $type, $data['date'], "Shop {$doc->type} balance payment #{$doc->id}");
            }
            if ($staffAmount > 0) {
                app(\App\Services\AdvanceSettlementService::class)->consume($doc, (int) $data['advance_user_id'], $staffAmount);
                $doc->advance_user_id = $data['advance_user_id'];
                $doc->staff_advance_amount = round((float) $doc->staff_advance_amount + $staffAmount, 2);
            }
            if ($vendor) {
                $vendor->decrement('wallet_balance', $vendorAmount);
                VendorLedger::create([
                    'vendor_id'=>$vendor->id,'type'=>'debit','amount'=>$vendorAmount,'date'=>$data['date'],
                    'description'=>"Shop purchase balance payment advance #{$doc->id}",
                ]);
                $doc->vendor_advance_amount = round((float) $doc->vendor_advance_amount + $vendorAmount, 2);
            }
            $doc->paid_amount = round((float) $doc->paid_amount + $amount, 2);
            $doc->due_amount = round((float) $doc->due_amount - $amount, 2);
            $doc->save();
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
