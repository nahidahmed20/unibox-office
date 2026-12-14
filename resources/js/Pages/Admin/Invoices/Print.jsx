import React, { useMemo } from 'react';
import { Head } from '@inertiajs/react';
import sanitizeHtml from '@/Utils/sanitizeHtml';

// 🟢 Number to Words Helper Function
const numberToWords = (num) => {
    if (num === null || num === undefined || isNaN(num) || num === 0) return 'Zero Taka Only.';

    const a = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
    const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

    const convertTwoDigits = (n) => {
        if (n < 20) return a[n];
        return `${b[Math.floor(n / 10)]}${n % 10 ? ` ${a[n % 10]}` : ''}`;
    };

    const convertInteger = (n) => {
        if (!Number.isSafeInteger(n) || n < 0) return '';
        if (n === 0) return '';

        const scales = ['', 'Thousand', 'Lakh', 'Crore', 'Arab', 'Kharab', 'Neel', 'Padma'];
        const groups = [];
        let remainder = n;
        groups.push(remainder % 1000);
        remainder = Math.floor(remainder / 1000);

        while (remainder > 0 && groups.length < scales.length) {
            groups.push(remainder % 100);
            remainder = Math.floor(remainder / 100);
        }

        if (remainder > 0) return '';

        return groups
            .map((group, index) => ({ group, index }))
            .filter(({ group }) => group > 0)
            .reverse()
            .map(({ group, index }) => {
                const words = index === 0 && group >= 100
                    ? `${a[Math.floor(group / 100)]} Hundred${group % 100 ? ` and ${convertTwoDigits(group % 100)}` : ''}`
                    : convertTwoDigits(group);
                return `${words}${scales[index] ? ` ${scales[index]}` : ''}`;
            })
            .join(' ');
    };

    const [taka, paisa] = Number(num).toFixed(2).split('.');
    let takaWords = convertInteger(Number(taka));
    let paisaWords = convertInteger(Number(paisa));

    let result = takaWords ? `${takaWords} Taka` : 'Zero Taka';
    if (paisaWords && Number(paisa) > 0) {
        result += ` and ${paisaWords} Paisa`;
    }

    return result + ' Only.';
};

// 🟢 Auto Bold Specific Labels Function (Bank Details)
const formatBankText = (text) => {
    if (!text) return '';
    const labelsToBold = [
        'Bank Name:', 'Account Name:', 'Account Number:',
        'Branch District:', 'Branch Name:', 'Routing Number:'
    ];
    let formattedText = text;
    labelsToBold.forEach(label => {
        const regex = new RegExp(`(${label})`, 'gi');
        formattedText = formattedText.replace(regex, '<strong>$1</strong>');
    });
    return formattedText;
};

// 🟢 Auto Format Footer Text Function (Fixes Design & Spacing)
const formatFooterText = (text) => {
    if (!text) return '';

    // If text already contains HTML from rich text editor
    if (text.includes('<p>') || text.includes('<br>')) {
        let cleanHTML = text.replace(/<p><br><\/p>/g, '').replace(/<p>&nbsp;<\/p>/g, ''); // Remove extra spacing
        return cleanHTML.replace(/(Thank you for your business!?)/gi, '<span style="color: #147a5b; font-size: 18px; font-weight: bold; display: block; margin-bottom: 8px;">$1</span>');
    }

    // For plain text, split line by line, filter empty lines, and style
    return text.split('\n')
        .map(line => line.trim())
        .filter(line => line.length > 0) // Remove empty lines
        .map(line => {
            if (line.toLowerCase().includes('thank you for your business')) {
                return `<p style="color: #147a5b; font-size: 18px; font-weight: bold; margin-bottom: 8px;">${line}</p>`;
            }
            return `<p style="margin-bottom: 3px; font-size: 13px;">${line}</p>`;
        }).join('');
};

// 🟢 Main Print Component
export default function Print({ invoice, dbSettings }) {

    const projectNames = [...new Set((invoice?.items || []).map(item => item.project?.title).filter(Boolean))];
    const companyName = invoice?.client?.company_name || invoice?.client?.name || 'Unknown Client';
    const documentTitle = [companyName, projectNames.join(', ') || invoice?.invoice_number]
        .filter(Boolean)
        .join(' - ');

    const settings = {
        show_logo: dbSettings?.show_logo ?? true,
        show_watermark: dbSettings?.show_watermark ?? true,
        show_client_info: dbSettings?.show_client_info ?? true,
        show_invoice_meta: dbSettings?.show_invoice_meta ?? true,
        show_notes: dbSettings?.show_notes ?? true,
        show_bank_info: dbSettings?.show_bank_info ?? true,
        show_signature: dbSettings?.show_signature ?? true,
        show_seal: dbSettings?.show_seal ?? false,
        show_footer: dbSettings?.show_footer ?? true,
        bank_details: dbSettings?.bank_details || '',
        footer_text: dbSettings?.footer_text || '',
    };

    const { hasTax, hasDiscount, hasAdvance, hasCashPaid, hasAnyPayment, advanceAmount, cashPaidAmount, payableAmount, grandTotalWords, rowSpanCount } = useMemo(() => {
        if (!invoice) return {};
        const tax = parseFloat(invoice.tax) || 0;
        const discount = parseFloat(invoice.discount) || 0;
        const advance = Number(invoice.advance_used) || 0;
        const cashPaid = Number(invoice.cash_paid) || 0;
        const grandTotal = Number(invoice.grand_total) || 0;

        const hasTax = tax > 0;
        const hasDiscount = discount > 0;
        const hasAdvance = advance > 0;
        const hasCashPaid = cashPaid > 0;
        const hasAnyPayment = hasAdvance || hasCashPaid;

        const payable = Math.max(0, grandTotal - advance - cashPaid);
        const words = numberToWords(hasAnyPayment ? payable : grandTotal);
        const rows = 2 + (hasTax ? 1 : 0) + (hasDiscount ? 1 : 0) + (hasAdvance ? 1 : 0) + (hasCashPaid ? 1 : 0) + (hasAnyPayment ? 1 : 0);

        return {
            hasTax,
            hasDiscount,
            hasAdvance,
            hasCashPaid,
            hasAnyPayment,
            advanceAmount: advance,
            cashPaidAmount: cashPaid,
            payableAmount: payable,
            grandTotalWords: words,
            rowSpanCount: rows,
        };
    }, [invoice]);

    if (!invoice) return <div style={{ padding: '20px', textAlign: 'center', fontSize: '18px', color: '#555' }}>Loading Invoice...</div>;

    const customCss = `
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body { background-color: #f1f5f9; font-family: 'Segoe UI', Arial, sans-serif; color: #333; -webkit-print-color-adjust: exact; print-color-adjust: exact; }

        strong, b { font-weight: bold !important; }

        .invoice-container { width: 210mm; min-height: 297mm; margin: 20px auto; padding: 15mm; position: relative; background: #fff; font-size: 14px; overflow: hidden; box-shadow: 0 4px 15px rgba(0,0,0,0.1); }
        .watermark { position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%) rotate(-45deg); font-size: 160px; font-weight: 900; color: rgba(20, 122, 91, 0.04); z-index: 0; pointer-events: none; text-transform: uppercase; white-space: nowrap; }
        .paid-stamp { position: absolute; top: 30%; left: 50%; transform: translate(-50%, -50%) rotate(-25deg); font-size: 80px; font-weight: 900; color: rgba(220, 38, 38, 0.15); border: 8px solid rgba(220, 38, 38, 0.15); padding: 15px 30px; border-radius: 15px; z-index: 2; pointer-events: none; text-transform: uppercase; white-space: nowrap; }
        .vertical-text { position: absolute; top: 115mm; left: 4mm; transform: rotate(-90deg); transform-origin: top left; color: #2cb34a; font-size: 42px; font-weight: bold; text-transform: uppercase; letter-spacing: 5px; z-index: 1; opacity: 0.8; }
        .invoice-content { padding-left: 25px; padding-top: 20px; position: relative; z-index: 1; }
        img.invoice-logo { height: 55px; margin-bottom: 30px; }
        .info-section { display: flex; justify-content: space-between; margin-bottom: 30px; line-height: 1.6; }
        .invoice-table { width: 100%; border-collapse: collapse; border: 1px solid #ddd; margin-bottom: 30px; background-color: transparent; }
        .invoice-table th, .invoice-table td { border: 1px solid #ddd; padding: 10px 12px; }
        .invoice-table th { text-align: center; background-color: #f8fafc; font-weight: bold; color: #1e293b; }
        .text-center { text-align: center; } .text-right { text-align: right; }
        .align-top { vertical-align: top; } .align-middle { vertical-align: middle; }
        .html-text-box { font-size: 14px; line-height: 1.3; color: #333; }
        .html-text-box p { margin: 0; }
        .bank-info { line-height: 1.6; font-size: 13px; margin-bottom: 60px; }
        .signature-section { display: flex; justify-content: space-between; align-items: flex-end; margin-top: 80px; padding: 0 10px; }
        .sign-box { width: 180px; text-align: center; position: relative; height: 100px; }
        .sign-line { border-top: 1px solid #333; padding-top: 5px; font-weight: bold; position: absolute; bottom: 0; width: 100%; z-index: 2; }
        .signature-image { position: absolute; bottom: 25px; left: 50%; transform: translateX(-50%); height: 90px; width: auto; z-index: 1; mix-blend-mode: multiply; }
        .invoice-footer { text-align: center; color: #64748b; margin-top: 40px; padding-top: 15px; border-top: 1px dashed #cbd5e1; line-height: 1.6; }

        .print-action-bar { text-align: center; padding: 20px; background: #fff; border-bottom: 1px solid #e2e8f0; margin-bottom: 20px; box-shadow: 0 2px 4px rgba(0,0,0,0.05); }
        .print-btn { background: #C89B3C; color: white; border: none; padding: 12px 30px; font-size: 15px; font-weight: bold; border-radius: 8px; cursor: pointer; transition: 0.2s; box-shadow: 0 4px 6px rgba(200, 155, 60, 0.2); }
        .print-btn:hover { background: #b08630; transform: translateY(-2px); }

        @media print {
            body { margin: 0; background: #fff; }
            @page { size: A4 portrait; margin: 0; }
            .invoice-container { width: 210mm; height: auto; min-height: 0; margin: 0; border: none; box-shadow: none; overflow: visible; padding: 10mm 15mm; }
            .invoice-content { padding-top: 0; }
            img.invoice-logo { height: 45px; margin-bottom: 16px; }
            .info-section { margin-bottom: 16px; }
            .invoice-table { margin-bottom: 12px; }
            .invoice-table th, .invoice-table td { padding: 6px 8px; }
            .invoice-table { page-break-inside: auto; }
            .invoice-table thead { display: table-header-group; }
            .invoice-table tr { break-inside: avoid; page-break-inside: avoid; }
            .invoice-closing { break-inside: avoid; page-break-inside: avoid; }
            .bank-info { margin-bottom: 15px; }
            .signature-section { margin-top: 15px; }
            .sign-box { height: 70px; }
            .signature-image { height: 70px; }
            .invoice-footer { margin-top: 16px; padding-top: 10px; }
            .print-action-bar { display: none !important; }
        }
    `;

    return (
        <>
            <style>{customCss}</style>

            <div className="print-action-bar">
                <button className="print-btn" onClick={() => window.print()}>
                    <i className="fa-solid fa-print"></i> Print / Save PDF
                </button>
            </div>

            <div className="invoice-container">
                <Head title={`exact:${documentTitle}`} />

                <div className="watermark" style={{ visibility: settings.show_watermark ? 'visible' : 'hidden' }}>UNIBOX</div>
                {invoice.status === 'paid' && <div className="paid-stamp">PAID</div>}
                <div className="vertical-text">Invoice</div>

                <div className="invoice-content">

                    <img src="/images/logo.png" alt="UNIBOX Logo" className="invoice-logo" style={{ visibility: settings.show_logo ? 'visible' : 'hidden' }} />

                    <div className="info-section">
                        <div style={{ visibility: settings.show_client_info ? 'visible' : 'hidden' }}>
                            <p style={{ marginBottom: "5px", color: "#64748b" }}><strong>To:</strong></p>
                            <p className="font-bold" style={{ fontSize: "16px", color: "#147a5b" }}>
                                <strong>{invoice.client?.company_name || invoice.client?.name || 'Unknown Client'}</strong>
                            </p>
                            <p style={{ maxWidth: "250px" }}>{invoice.client?.address || ''}</p>
                        </div>

                        <div className="text-right" style={{ visibility: settings.show_invoice_meta ? 'visible' : 'hidden' }}>
                            <p><strong>Invoice No:</strong> <span style={{ color: "#147a5b", fontWeight: "bold" }}>{invoice.invoice_number}</span></p>
                            <p><strong>Issue Date:</strong> {invoice.invoice_date}</p>
                            {/* <p><strong>Due Date:</strong> {invoice.due_date}</p> */}
                        </div>
                    </div>

                    <table className="invoice-table">
                        <thead>
                            <tr>
                                <th style={{ width: '40%' }}>Description</th>
                                <th style={{ width: '15%' }}>Quantity</th>
                                <th style={{ width: '20%' }}>Unit Price</th>
                                <th style={{ width: '25%' }}>Total</th>
                            </tr>
                        </thead>
                        <tbody>
                            {invoice.items && invoice.items.length > 0 ? invoice.items.map((item, index) => (
                                <tr key={index}>
                                    <td className="align-top">
                                        {item.item_name && <strong style={{ display: 'block', marginBottom: '5px' }}>{item.item_name}</strong>}
                                        <div className="html-text-box" style={{ whiteSpace: 'pre-wrap' }} dangerouslySetInnerHTML={{ __html: sanitizeHtml(item.description || 'No description') }}></div>
                                    </td>
                                    <td className="text-center align-middle">
                                        <strong>{item.quantity}</strong>
                                        {item.unit_type && item.unit_type !== 'none' && (
                                            <span style={{ fontSize: '11px', color: '#64748b', marginLeft: '3px' }}>
                                                {item.unit_type === 'piece' ? 'Pcs' :
                                                 item.unit_type === 'set' ? 'Set' :
                                                 item.unit_type === 'box' ? 'Box' :
                                                 item.unit_type === 'trip' ? 'Trip' :
                                                 item.unit_type === 'delivery' ? 'Delivery' :
                                                 item.unit_type === 'lot' ? 'Lot' :
                                                 item.unit_type === 'service' ? 'Service' :
                                                 item.unit_type === 'sqft' ? 'SqFt' :
                                                 item.unit_type === 'kg' ? 'Kg' : item.unit_type}
                                            </span>
                                        )}
                                    </td>
                                    <td className="text-center align-middle">{Number(item.unit_price).toFixed(2)}</td>
                                    <td className="text-center align-middle"><strong>{Number(item.total).toFixed(2)}/-</strong></td>
                                </tr>
                            )) : <tr><td colSpan="4" className="text-center" style={{ padding: '30px', color: '#94a3b8' }}>No items found in this invoice.</td></tr>}

                            {invoice.items && invoice.items.length > 0 && (
                                <>
                                    <tr>
                                        <td rowSpan={rowSpanCount} colSpan="2" className="align-top">
                                            <p style={{ marginBottom: "10px" }}><strong>Amount In words:</strong> <br/>{grandTotalWords}</p>

                                            {invoice.notes && invoice.notes !== '<p><br></p>' && (
                                                <div style={{ marginTop: '20px', visibility: settings.show_notes ? 'visible' : 'hidden' }}>
                                                    <strong>Notes / Terms & Conditions:</strong>
                                                    <div className="html-text-box" style={{ marginTop: "8px", borderTop: "1px dashed #cbd5e1", paddingTop: "8px", whiteSpace: 'pre-wrap' }} dangerouslySetInnerHTML={{ __html: sanitizeHtml(invoice.notes) }}></div>
                                                </div>
                                            )}
                                        </td>
                                        <td className="text-right align-middle" style={{ paddingRight: '15px' }}><strong>Sub-total</strong></td>
                                        <td className="text-center align-middle"><strong>{Number(invoice.sub_total).toFixed(2)}/-</strong></td>
                                    </tr>

                                    {hasTax && (
                                        <tr>
                                            <td className="text-right" style={{ paddingRight: '15px' }}>@Vat ({invoice.tax}%)</td>
                                            <td className="text-center">{(((invoice.sub_total || 0) * invoice.tax) / 100).toFixed(2)}/-</td>
                                        </tr>
                                    )}

                                    {hasDiscount && (
                                        <tr>
                                            <td className="text-right" style={{ paddingRight: '15px' }}>Discount</td>
                                            <td className="text-center text-red-600">- {Number(invoice.discount).toFixed(2)}/-</td>
                                        </tr>
                                    )}

                                    <tr>
                                        <td className="text-right" style={{ paddingRight: '15px', backgroundColor: '#f8fafc' }}><strong>Grand Total</strong></td>
                                        <td className="text-center" style={{ backgroundColor: '#f8fafc' }}><strong>{Number(invoice.grand_total).toFixed(2)}/-</strong></td>
                                    </tr>

                                    {hasAdvance && (
                                        <tr>
                                            <td className="text-right" style={{ paddingRight: '15px' }}>Advance Adjusted</td>
                                            <td className="text-center">- {advanceAmount.toFixed(2)}/-</td>
                                        </tr>
                                    )}

                                    {hasCashPaid && (
                                        <tr>
                                            <td className="text-right" style={{ paddingRight: '15px' }}>Paid Amount</td>
                                            <td className="text-center">- {cashPaidAmount.toFixed(2)}/-</td>
                                        </tr>
                                    )}

                                    {hasAnyPayment && (
                                        <tr>
                                            <td className="text-right" style={{ paddingRight: '15px', color: "#d93025", fontSize: '15px' }}><strong>Payable Due</strong></td>
                                            <td className="text-center" style={{ color: "#d93025", fontSize: '15px' }}><strong>{payableAmount.toFixed(2)}/-</strong></td>
                                        </tr>
                                    )}
                                </>
                            )}
                        </tbody>
                    </table>

                    <div className="invoice-closing">
                        <div className="bank-info" style={{ visibility: settings.show_bank_info ? 'visible' : 'hidden' }}>
                            {settings.bank_details ? (
                                <div className="html-text-box" style={{ whiteSpace: 'pre-wrap' }} dangerouslySetInnerHTML={{ __html: sanitizeHtml(formatBankText(settings.bank_details)) }}></div>
                            ) : (
                                <div className="html-text-box">
                                    <p><strong>A/C No:</strong> 2304997144001</p>
                                    <p><strong>Name:</strong> MD MOUDUD ISLAM</p>
                                    <p><strong>Routing No:</strong> 225263527</p>
                                    <p>ELEPHANT ROAD </p>
                                    <p><strong>City Bank</strong></p>
                                </div>
                            )}
                        </div>

                        <div className="signature-section" style={{ visibility: settings.show_signature ? 'visible' : 'hidden' }}>
                            <div className="sign-box">
                                <div className="sign-line">Received by</div>
                            </div>

                            <div className="sign-box">
                                {settings.show_seal && <img src="/paid_sill.png" alt="Signature Seal" className="signature-image" />}
                                <div className="sign-line">Authorized Signature</div>
                            </div>
                        </div>

                        <div className="invoice-footer" style={{ visibility: settings.show_footer ? 'visible' : 'hidden' }}>
                            {settings.footer_text ? (
                                <div dangerouslySetInnerHTML={{ __html: sanitizeHtml(formatFooterText(settings.footer_text)) }}></div>
                            ) : (
                                <>
                                    <p style={{ color: '#147a5b', fontSize: '18px', fontWeight: 'bold', marginBottom: '8px' }}>Thank you for your business!</p>
                                    <p style={{ marginBottom: '3px', fontSize: '13px' }}>Address: 278/3/A, Sardar Villa, 5th Floor, Kataban Dhal, Kataban, Dhaka-1205</p>
                                    <p style={{ marginBottom: '3px', fontSize: '13px' }}>Email: uniboxbd4u@gmail.com, Phone: +880 1979 997 027</p>
                                </>
                            )}
                        </div>
                    </div>

                </div>
            </div>
        </>
    );
}
