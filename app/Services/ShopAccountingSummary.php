<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;

class ShopAccountingSummary
{
    public function between(?string $from = null, ?string $to = null): array
    {
        $period = fn ($query, string $column) => $query
            ->when($from, fn ($q) => $q->whereDate($column, '>=', $from))
            ->when($to, fn ($q) => $q->whereDate($column, '<=', $to));

        $sales = $period(DB::table('shop_documents')->where('type', 'sale'), 'document_date');
        $purchases = $period(DB::table('shop_documents')->where('type', 'purchase'), 'document_date');
        $expenses = $period(DB::table('shop_expenses'), 'expense_date');
        $losses = $period(DB::table('shop_stock_movements')->whereIn('kind', ['damage', 'adjustment']), 'movement_date');
        $saleTotal = (float) (clone $sales)->sum('total');
        $cogs = (float) (clone $sales)->sum('cost_total');
        $shopExpenses = (float) (clone $expenses)->sum('amount');
        $damage = (float) (clone $losses)->selectRaw('COALESCE(SUM(ABS(quantity_change) * unit_cost),0) total')->value('total');
        $stockByType = DB::table('shop_products')
            ->select('product_type')
            ->selectRaw('COALESCE(SUM(stock_quantity * cost_price),0) value')
            ->groupBy('product_type')
            ->pluck('value', 'product_type');

        return [
            'sales' => $saleTotal,
            'sales_received' => (float) (clone $sales)->sum('paid_amount'),
            'sales_due' => (float) DB::table('shop_documents')->where('type', 'sale')->sum('due_amount'),
            'purchases' => (float) (clone $purchases)->sum('total'),
            'purchase_paid' => (float) (clone $purchases)->sum('paid_amount'),
            'purchase_due' => (float) DB::table('shop_documents')->where('type', 'purchase')->sum('due_amount'),
            'cogs' => $cogs,
            'shop_expenses' => $shopExpenses,
            'damage_loss' => $damage,
            'stock_value' => (float) DB::table('shop_products')->selectRaw('COALESCE(SUM(stock_quantity * cost_price),0) value')->value('value'),
            'raw_material_stock_value' => (float) ($stockByType['raw_material'] ?? 0),
            'manufactured_stock_value' => (float) ($stockByType['manufactured'] ?? 0),
            'resale_stock_value' => (float) ($stockByType['resale'] ?? 0),
            'net_profit' => $saleTotal - $cogs - $shopExpenses - $damage,
        ];
    }

    public function forRequest($request): array
    {
        $from = null; $to = null;
        if ($request->filled('month')) {
            [$year, $month] = explode('-', $request->input('month'));
            $from = sprintf('%04d-%02d-01', $year, $month);
            $to = date('Y-m-t', strtotime($from));
        } elseif ($request->filled('start_date') || $request->filled('end_date')) {
            $from = $request->input('start_date'); $to = $request->input('end_date');
        } elseif ($request->filled('from') || $request->filled('to')) {
            $from = $request->input('from'); $to = $request->input('to');
        } elseif ($request->filled('year')) {
            $from = $request->input('year').'-01-01'; $to = $request->input('year').'-12-31';
        }
        return $this->between($from, $to);
    }
}
