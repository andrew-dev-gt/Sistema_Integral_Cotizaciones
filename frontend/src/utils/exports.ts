import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import type { CompanySettings, Quote, SalesOrder } from '../types';

export function buildWhatsAppUrl(phone: string, message: string): string {
  const cleaned = phone.replace(/[^0-9]/g, '');
  const encoded = encodeURIComponent(message);
  return `https://wa.me/${cleaned}?text=${encoded}`;
}

export function formatCurrency(amount: number, symbol = 'Q'): string {
  return `${symbol} ${Number(amount || 0).toLocaleString('es-GT', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function addCorporateHeader(doc: jsPDF, settings: CompanySettings) {
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 216, 30, 'F');

  let textX = 14;
  if (settings.logo_data_url && settings.logo_data_url.startsWith('data:image')) {
    try {
      doc.addImage(settings.logo_data_url, 'PNG', 14, 5, 20, 20);
      textX = 38;
    } catch {
      // Ignore invalid image data
    }
  }

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(15);
  doc.setFont('helvetica', 'bold');
  doc.text(settings.company_name, textX, 13);

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text(`${settings.company_subtitle} | Tel: ${settings.company_phone} | NIT: ${settings.company_nit}`, textX, 19);
  doc.text(settings.company_address, textX, 24);
}

export function exportQuotePDF(quote: Quote, settings: CompanySettings, mode: 'quote' | 'workshop' = 'quote') {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });
  const sym = settings.currency_symbol || 'Q';
  addCorporateHeader(doc, settings);

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  const title = mode === 'quote' ? `COTIZACIÓN ${quote.quote_number}` : `ORDEN DE TRABAJO - TALLER (${quote.quote_number})`;
  doc.text(title, 14, 41);

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text(`Fecha: ${quote.created_at.slice(0, 10)}`, 150, 40);
  doc.text(`Elaborado por: ${quote.creator_name || '-'}`, 150, 45);
  if (quote.valid_until && mode === 'quote') {
    doc.text(`Válida hasta: ${quote.valid_until}`, 150, 50);
  }

  // Client & Project box
  doc.setDrawColor(226, 232, 240);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(14, 53, 188, 28, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.text('Cliente / Obra:', 18, 60);
  doc.setFont('helvetica', 'normal');
  doc.text(`${quote.first_name} ${quote.last_name} (NIT: ${quote.client_nit || 'CF'})`, 48, 60);

  doc.setFont('helvetica', 'bold');
  doc.text('Proyecto:', 18, 66);
  doc.setFont('helvetica', 'normal');
  doc.text(`${quote.project_name} (${quote.total_levels || 1} nivel/es)`, 48, 66);

  doc.setFont('helvetica', 'bold');
  doc.text('Dirección:', 18, 72);
  doc.setFont('helvetica', 'normal');
  doc.text(quote.project_address || '-', 48, 72);

  doc.setFont('helvetica', 'bold');
  doc.text('Teléfono:', 142, 60);
  doc.setFont('helvetica', 'normal');
  doc.text(quote.client_phone, 162, 60);

  const headers =
    mode === 'quote'
      ? [['Nivel', 'Cód.', 'Categoría / Elemento', 'Medidas (m)', 'Acabado / Material', 'Cant.', 'P. Unit', 'Total']]
      : [['Nivel', 'Cód.', 'Categoría / Elemento', 'Medidas Exactas', 'Color / Acabado', 'Especificación', 'Cant.']];

  const sortedItems = [...quote.items].sort((a, b) => (a.floor_level || '').localeCompare(b.floor_level || ''));

  const rows = sortedItems.map((it) => {
    const w = Number(it.width || 0);
    const h = Number(it.height || 0);
    const lm = Number(it.linear_meters || 0);
    const mTotal = it.measure_mode === 'lineal' ? `${lm} m lin.` : `${w}×${h}m (${(w * h).toFixed(2)} m²)`;
    const catLabel = `${it.category.toUpperCase()}${it.subcategory ? ` / ${it.subcategory}` : ''}`;
    const locLabel = `${it.floor_level || 'Nivel 1'}${it.room_area ? `\n(${it.room_area})` : ''}`;
    if (mode === 'quote') {
      return [
        locLabel,
        it.code,
        `${catLabel}\n${it.name}`,
        `${mTotal}\n(${formatCurrency(it.price_per_meter || 0, sym)}/m)`,
        `${it.color_finish}\n${it.material_spec}`,
        String(it.quantity),
        formatCurrency(it.unit_price, sym),
        formatCurrency(it.line_total, sym),
      ];
    }
    return [locLabel, it.code, `${catLabel} - ${it.name}`, mTotal, it.color_finish, it.material_spec, String(it.quantity)];
  });

  autoTable(doc, {
    startY: 86,
    head: headers,
    body: rows,
    styles: { fontSize: 8, cellPadding: 2.5 },
    headStyles: { fillColor: [30, 64, 175], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });

  const finalY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;

  if (mode === 'quote') {
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text(`Subtotal: ${formatCurrency(quote.subtotal, sym)}`, 142, finalY);
    let offset = 6;
    if (quote.discount > 0) {
      const dLabel = quote.discount_type === 'percent' ? `Descuento (${quote.discount_value}%):` : 'Descuento:';
      doc.text(`${dLabel} -${formatCurrency(quote.discount, sym)}`, 142, finalY + offset);
      offset += 6;
    }
    if (quote.apply_tax) {
      doc.text(`IVA (${settings.tax_rate}%): ${formatCurrency(quote.tax_amount, sym)}`, 142, finalY + offset);
      offset += 6;
    } else {
      doc.text('IVA: No aplica (Exento)', 142, finalY + offset);
      offset += 6;
    }
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text(`TOTAL: ${formatCurrency(quote.total, sym)}`, 142, finalY + offset + 2);
  } else {
    doc.setFontSize(10);
    doc.setFont('helvetica', 'bold');
    doc.text('Control de Calidad en Taller:', 14, finalY);
    doc.setFont('helvetica', 'normal');
    doc.text('[  ] Corte verificado   [  ] Armado / Soldadura   [  ] Vidrio / Herrajes   [  ] Listo para despacho', 14, finalY + 7);
  }

  if (quote.notes) {
    doc.setFontSize(9);
    doc.setFont('helvetica', 'bold');
    doc.text('Observaciones:', 14, finalY + 26);
    doc.setFont('helvetica', 'normal');
    doc.text(quote.notes, 14, finalY + 32, { maxWidth: 185 });
  }

  const fileName = mode === 'quote' ? `${quote.quote_number}_Cotizacion.pdf` : `${quote.quote_number}_Orden_Taller.pdf`;
  doc.save(fileName);
}

export function exportSalePDF(sale: SalesOrder, settings: CompanySettings) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });
  const sym = settings.currency_symbol || 'Q';
  addCorporateHeader(doc, settings);

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text(`COMPROBANTE DE VENTA ${sale.sale_number}`, 14, 41);

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text(`Fecha: ${sale.created_at.slice(0, 16)}`, 14, 47);
  doc.text(`Vendedor: ${sale.seller_name || '-'}`, 14, 52);
  doc.text(`Cliente: ${sale.first_name ? `${sale.first_name} ${sale.last_name}` : 'Consumidor Final'}`, 110, 47);
  doc.text(`Método de pago: ${sale.payment_method.toUpperCase()}`, 110, 52);

  autoTable(doc, {
    startY: 58,
    head: [['Producto', 'Categoría', 'Color / Acabado', 'Cant.', 'P. Unit', 'Total']],
    body: sale.items.map((it) => [
      it.product_name,
      `${it.category}${it.subcategory ? ` / ${it.subcategory}` : ''}`,
      it.color_finish || '-',
      String(it.quantity),
      formatCurrency(it.unit_price, sym),
      formatCurrency(it.line_total, sym),
    ]),
    styles: { fontSize: 8.5, cellPadding: 2.5 },
    headStyles: { fillColor: [30, 64, 175], textColor: 255 },
  });

  const finalY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;
  doc.setFontSize(10);
  doc.text(`Subtotal: ${formatCurrency(sale.subtotal, sym)}`, 142, finalY);
  if (sale.discount_amount > 0) {
    doc.text(`Descuento: -${formatCurrency(sale.discount_amount, sym)}`, 142, finalY + 6);
  }
  doc.text(sale.apply_tax ? `IVA: ${formatCurrency(sale.tax_amount, sym)}` : 'IVA: Exento', 142, finalY + 12);
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text(`TOTAL: ${formatCurrency(sale.total, sym)}`, 142, finalY + 20);

  doc.save(`${sale.sale_number}.pdf`);
}

export function exportKPIsPDF(
  kpis: {
    approvedAmount: number;
    directSalesAmount: number;
    totalQuotes: number;
    approvedCount: number;
    conversionRate: number;
    lowStockCount: number;
    upcomingVisitsCount: number;
    payrollOutflow: number;
    creditsPending: number;
    categories: Array<{ category: string; items_count: number; total_amount: number }>;
    sellers: Array<{ full_name: string; quotes_count: number; approved_count: number; total_sales: number; direct_sales: number }>;
  },
  settings: CompanySettings
) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });
  const sym = settings.currency_symbol || 'Q';
  addCorporateHeader(doc, settings);

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text('REPORTE EJECUTIVO DE KPIs E INDICADORES', 14, 41);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text(`Generado el: ${new Date().toISOString().slice(0, 10)}`, 14, 47);

  autoTable(doc, {
    startY: 53,
    head: [['Indicador Clave (KPI)', 'Valor Actual']],
    body: [
      ['Ventas por Cotizaciones Aprobadas', formatCurrency(kpis.approvedAmount, sym)],
      ['Ventas Directas de Catálogo', formatCurrency(kpis.directSalesAmount, sym)],
      ['Tasa de Conversión de Cotizaciones', `${kpis.approvedCount} / ${kpis.totalQuotes} (${kpis.conversionRate}%)`],
      ['Visitas Activas Programadas', String(kpis.upcomingVisitsCount)],
      ['Alertas de Stock Mínimo en Bodega', String(kpis.lowStockCount)],
      ['Egresos en Planillas (Pagado)', formatCurrency(kpis.payrollOutflow, sym)],
      ['Saldo Pendiente en Créditos', formatCurrency(kpis.creditsPending, sym)],
    ],
    headStyles: { fillColor: [30, 64, 175], textColor: 255 },
  });

  const y1 = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text('Rendimiento por Vendedor / Técnico', 14, y1);

  autoTable(doc, {
    startY: y1 + 4,
    head: [['Colaborador', 'Cotizaciones', 'Aprobadas', 'Ventas Cotiz.', 'Ventas Directas']],
    body: kpis.sellers.map((s) => [
      s.full_name,
      String(s.quotes_count),
      String(s.approved_count),
      formatCurrency(s.total_sales, sym),
      formatCurrency(s.direct_sales, sym),
    ]),
    headStyles: { fillColor: [15, 23, 42], textColor: 255 },
  });

  doc.save(`KPIs_Ejecutivos_${new Date().toISOString().slice(0, 10)}.pdf`);
}

export function exportReportPDF(title: string, headers: string[], rows: string[][], settings: CompanySettings, filename: string) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'letter' });
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 280, 26, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text(`${settings.company_name} — ${title}`, 14, 15);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text(`Generado: ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`, 14, 21);

  autoTable(doc, {
    startY: 32,
    head: [headers],
    body: rows,
    styles: { fontSize: 8, cellPadding: 2.5 },
    headStyles: { fillColor: [30, 64, 175], textColor: 255 },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });

  doc.save(filename.endsWith('.pdf') ? filename : `${filename}.pdf`);
}

export function exportToExcel(filename: string, sheetName: string, rows: Record<string, unknown>[]) {
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  XLSX.writeFile(wb, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
}
