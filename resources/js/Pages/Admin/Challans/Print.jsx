import React from 'react';
import { Head } from '@inertiajs/react';
import sanitizeHtml from '@/Utils/sanitizeHtml';

const dateLabel = value => value
    ? new Date(`${value}T00:00:00`).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
    : '—';

export default function Print({ challan, dbSettings, logoUrl, signatureUrl }) {
    if (!challan) return <div style={{ padding: '20px', textAlign: 'center', fontSize: '18px', color: '#555' }}>Loading Challan...</div>;

    const settings = {
        company_name: dbSettings?.company_name || 'UNIBOX',
        company_address: dbSettings?.company_address || '',
        company_phone: dbSettings?.company_phone || '',
        company_email: dbSettings?.company_email || '',
        terms_conditions: dbSettings?.terms_conditions || '',
        logo: logoUrl || '/images/logo.png',
        signature: signatureUrl || null,
    };

    const customCss = `
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body { background-color: #f1f5f9; font-family: 'Segoe UI', Arial, sans-serif; color: #333; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        strong, b { font-weight: bold !important; }
        .invoice-container { width: 210mm; min-height: 297mm; margin: 20px auto; padding: 15mm; position: relative; background: #fff; font-size: 14px; overflow: hidden; box-shadow: 0 4px 15px rgba(0,0,0,0.1); }
        .watermark { position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%) rotate(-45deg); font-size: 160px; font-weight: 900; color: rgba(20, 122, 91, 0.04); z-index: 0; pointer-events: none; text-transform: uppercase; white-space: nowrap; }
        .vertical-text { position: absolute; top: 160mm; left: 4mm; transform: rotate(-90deg); transform-origin: top left; color: #2cb34a; font-size: 34px; font-weight: bold; text-transform: uppercase; letter-spacing: 4px; z-index: 1; opacity: 0.8; white-space: nowrap; }
        .invoice-content { padding-left: 25px; padding-top: 20px; position: relative; z-index: 1; }
        img.invoice-logo { height: 55px; margin-bottom: 30px; object-fit: contain; }
        .info-section { display: flex; justify-content: space-between; margin-bottom: 30px; line-height: 1.6; }
        .invoice-table { width: 100%; border-collapse: collapse; border: 1px solid #ddd; margin-bottom: 30px; background-color: transparent; }
        .invoice-table th, .invoice-table td { border: 1px solid #ddd; padding: 10px 12px; }
        .invoice-table th { text-align: center; background-color: #f8fafc; font-weight: bold; color: #1e293b; }
        .text-center { text-align: center; } .align-top { vertical-align: top; } .align-middle { vertical-align: middle; }
        .html-text-box { font-size: 14px; line-height: 1.5; color: #333; }
        .signature-section { display: flex; justify-content: space-between; align-items: flex-end; margin-top: 52px; padding: 0 10px; }
        .sign-box { width: 180px; text-align: center; position: relative; height: 100px; }
        .sign-line { border-top: 1px solid #333; padding-top: 5px; font-weight: bold; position: absolute; bottom: 0; width: 100%; z-index: 2; }
        .signature-image { position: absolute; bottom: 25px; left: 50%; transform: translateX(-50%); height: 90px; width: auto; z-index: 1; mix-blend-mode: multiply; }
        .invoice-footer { text-align: center; color: #64748b; margin-top: 28px; padding-top: 15px; border-top: 1px dashed #cbd5e1; line-height: 1.6; }
        .print-action-bar { text-align: center; padding: 20px; background: #fff; border-bottom: 1px solid #e2e8f0; margin-bottom: 20px; box-shadow: 0 2px 4px rgba(0,0,0,0.05); }
        .print-btn { background: #C89B3C; color: white; border: none; padding: 12px 30px; font-size: 15px; font-weight: bold; border-radius: 8px; cursor: pointer; transition: 0.2s; box-shadow: 0 4px 6px rgba(200, 155, 60, 0.2); }
        .print-btn:hover { background: #b08630; transform: translateY(-2px); }
        .invoice-table tr { break-inside: avoid; page-break-inside: avoid; }
        .invoice-table thead { display: table-header-group; }
        @media screen and (max-width: 760px) {
            .invoice-container { width: calc(100vw - 24px); min-height: auto; margin: 12px auto; padding: 28px 20px; }
            .invoice-content { padding: 0; }
            .vertical-text { display: none; }
            .info-section { gap: 18px; }
            .info-section > div { min-width: 0; }
            .invoice-table th, .invoice-table td { padding: 8px 6px; }
            .signature-section { margin-top: 42px; gap: 24px; }
            .sign-box { width: 44%; }
        }
        @media print { body { margin: 0; background: #fff; } @page { size: A4 portrait; margin: 0; } .invoice-container { margin: 0; border: none; box-shadow: none; padding-top: 15mm; min-height: 100vh; } .print-action-bar { display: none !important; } }
    `;

    return (
        <>
            <style>{customCss}</style>
            <div className="print-action-bar">
                <button className="print-btn" onClick={() => window.print()}><i className="fa-solid fa-print"></i> Print / Save PDF</button>
            </div>

            <div className="invoice-container">
                <Head title={`Delivery Challan - ${challan.challan_number}`} />
                <div className="watermark">UNIBOX</div>
                <div className="vertical-text">Delivery Challan</div>
                <div className="invoice-content">
                    <img src={settings.logo} alt={`${settings.company_name} Logo`} className="invoice-logo" />

                    <div className="info-section">
                        <div>
                            <p style={{ marginBottom: '5px', color: '#64748b' }}><strong>Deliver To:</strong></p>
                            <p style={{ fontSize: '16px', color: '#147a5b' }}><strong>{challan.client?.company_name || challan.client?.name || 'Unknown Client'}</strong></p>
                            {challan.client?.company_name && challan.client?.name && <p style={{ fontSize: '13px' }}>{challan.client.name}</p>}
                            <p style={{ maxWidth: '250px' }}>{challan.client?.address || ''}</p>
                            {challan.client?.phone && <p style={{ marginTop: '4px', fontSize: '12px' }}>{challan.client.phone}</p>}
                        </div>
                        <div className="text-right">
                            <h2 style={{ marginBottom: '8px', color: '#147a5b', fontSize: '22px', fontWeight: 'bold', letterSpacing: '1px' }}>DELIVERY CHALLAN</h2>
                            <p><strong>Challan No:</strong> <span style={{ color: '#147a5b', fontWeight: 'bold' }}>{challan.challan_number}</span></p>
                            <p><strong>Issue Date:</strong> {dateLabel(challan.challan_date)}</p>
                        </div>
                    </div>

                    <table className="invoice-table">
                        <thead><tr>
                            <th style={{ width: '10%' }}>SL</th>
                            <th style={{ width: '65%' }}>Product / Service Details</th>
                            <th style={{ width: '25%' }}>Quantity</th>
                        </tr></thead>
                        <tbody>
                            {(challan.items || []).length ? challan.items.map((item, index) => (
                                <tr key={item.id || index}>
                                    <td className="text-center align-middle">{index + 1}</td>
                                    <td className="align-top">
                                        <strong style={{ display: 'block', marginBottom: '5px' }}>{item.item_name || item.project?.title || 'Product / Service'}</strong>
                                        {item.description ? <div className="html-text-box" dangerouslySetInnerHTML={{ __html: sanitizeHtml(item.description) }} /> : null}
                                        {item.project?.title && item.project.title !== item.item_name && <small style={{ display: 'block', marginTop: '5px', color: '#64748b' }}>Project: {item.project.title}</small>}
                                    </td>
                                    <td className="text-center align-middle"><strong>{item.quantity}</strong>{item.unit_type && item.unit_type !== 'none' ? ` ${item.unit_type}` : ''}</td>
                                </tr>
                            )) : <tr><td colSpan="3" className="text-center" style={{ padding: '30px', color: '#94a3b8' }}>No product details found.</td></tr>}
                        </tbody>
                    </table>

                    {(challan.notes || settings.terms_conditions) && <div style={{ marginTop: '20px', lineHeight: 1.6 }}>
                        {challan.notes && <div style={{ marginBottom: '18px', visibility: 'visible' }}><strong>Notes / Remarks:</strong><div className="html-text-box" style={{ marginTop: '8px', borderTop: '1px dashed #cbd5e1', paddingTop: '8px' }} dangerouslySetInnerHTML={{ __html: sanitizeHtml(challan.notes) }} /></div>}
                        {settings.terms_conditions && <div><strong>Terms &amp; Conditions:</strong><div className="html-text-box" style={{ marginTop: '8px' }} dangerouslySetInnerHTML={{ __html: sanitizeHtml(settings.terms_conditions) }} /></div>}
                    </div>}

                    <div className="signature-section">
                        <div className="sign-box"><div className="sign-line">Received by</div></div>
                        <div className="sign-box">
                            {settings.signature && <img src={settings.signature} alt="Authorized Signature" className="signature-image" />}
                            <div className="sign-line">Authorized Signature<br /><small>{settings.company_name}</small></div>
                        </div>
                    </div>

                    <div className="invoice-footer">
                        {settings.company_address && <p>{settings.company_address}</p>}
                        <p>{[settings.company_email, settings.company_phone].filter(Boolean).join(' · ')}</p>
                    </div>
                </div>
            </div>
        </>
    );
}
