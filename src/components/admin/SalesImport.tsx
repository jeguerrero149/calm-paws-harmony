import { useRef, useState } from 'react';
import Papa from 'papaparse';
import { Download, Upload, Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { useQueryClient } from '@tanstack/react-query';
import { bogotaDay } from '@/lib/metrics';
import { importHeaders, normalizePhone, validateSalesImport, type ImportedSale, type ImportProduct } from '@/lib/salesImport';

type Props = {
  products: ImportProduct[]; clients: { phone: string }[]; references: string[];
  onSaved: () => Promise<void>;
};
export default function SalesImport({ products, clients, references, onSaved }: Props) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sales, setSales] = useState<ImportedSale[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [filename, setFilename] = useState('');
  const [result, setResult] = useState<{ created: number; skipped: number; clients: number } | null>(null);
  const duplicates = sales.filter(sale => references.includes(sale.reference));
  const pending = sales.filter(sale => !references.includes(sale.reference));
  const phones = new Set(clients.map(client => normalizePhone(client.phone)));
  const newClients = new Set(pending.filter(sale => !phones.has(sale.phone)).map(sale => sale.phone)).size;
  const total = pending.reduce((sum, sale) => sum + sale.items.reduce((s, item) => s + item.quantity * item.price, 0), 0);

  const download = async () => {
    setBusy(true);
    try {
      const { default: ExcelJS } = await import('exceljs');
      const workbook = new ExcelJS.Workbook();
      const sheet = workbook.addWorksheet('Ventas');
      sheet.addRow(importHeaders);
      sheet.columns.forEach(column => { column.width = 24; });
      sheet.views = [{ state: 'frozen', ySplit: 1 }];
      sheet.getColumn(4).numFmt = '@';
      sheet.getColumn(11).numFmt = '#,##0.00';
      const catalog = workbook.addWorksheet('Productos');
      catalog.addRow(['Identificador', 'Producto', 'Precio unitario COP']);
      products.forEach(p => catalog.addRow([p.id, p.title, p.price]));
      catalog.columns = [{ width: 40 }, { width: 50 }, { width: 24 }];
      const guide = workbook.addWorksheet('Indicaciones');
      [
        ['Campo', 'Regla'],
        ['Referencia', 'Identificador único del pedido en tu archivo. Repite la referencia para varias líneas del mismo pedido. No la reutilices para otra venta.'],
        ['Fecha', 'AAAA-MM-DD, fecha real de la venta en Colombia; no futura.'],
        ['Nombre / Telefono', 'Obligatorios. El teléfono identifica al cliente; usa texto para conservar sus dígitos.'],
        ['Producto', 'Copia el identificador de la hoja Productos; también se admite el nombre exacto si es único.'],
        ['Cantidad', 'Número entero positivo.'],
        ['Precio unitario COP', 'Precio histórico por unidad, no total de línea. Número sin signo monetario.'],
        ['Estado', 'pendiente, completado o cancelado. Vacío = pendiente.'],
        ['Datos de pedido', 'Repite los mismos datos de cliente, entrega, fecha, estado y notas en todas las líneas de una referencia.'],
        ['Límites', 'Máximo 500 ventas, 2.000 líneas y 5 MB por archivo.'],
        ['Duplicados', 'Las referencias importadas anteriormente se omiten. Las ventas existentes sin referencia no se comparan automáticamente.'],
        ['Perros / comprobantes', 'No se importan; se pueden asociar posteriormente.'],
      ].forEach(row => guide.addRow(row));
      guide.columns = [{ width: 28 }, { width: 100 }];
      workbook.eachSheet(ws => {
        ws.eachRow(row => { row.font = { name: 'Arial', size: 11 }; row.alignment = { vertical: 'middle', wrapText: true }; });
        ws.getRow(1).font = { name: 'Arial', size: 11, bold: true };
      });
      const buffer = await workbook.xlsx.writeBuffer();
      const url = URL.createObjectURL(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
      const link = document.createElement('a');
      link.href = url; link.download = 'FIL-plantilla-ventas.xlsx'; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch { toast({ title: 'No se pudo descargar la plantilla', variant: 'destructive' }); }
    finally { setBusy(false); }
  };
  const readFile = async (file: File) => {
    setBusy(true); setFilename(file.name); setSales([]); setErrors([]); setResult(null);
    try {
      if (file.size > 5 * 1024 * 1024) throw new Error('El archivo supera 5 MB.');
      let rows: Record<string, unknown>[];
      if (/\.csv$/i.test(file.name)) {
        const parsed = Papa.parse<Record<string, unknown>>(await file.text(), { header: true, skipEmptyLines: 'greedy' });
        if (parsed.errors.length) throw new Error('El CSV tiene columnas o comillas inconsistentes.');
        rows = parsed.data;
      } else if (/\.xlsx$/i.test(file.name)) {
        const { default: ExcelJS } = await import('exceljs');
        const workbook = new ExcelJS.Workbook();
        await workbook.xlsx.load(await file.arrayBuffer());
        const sheet = workbook.getWorksheet('Ventas') ?? workbook.worksheets[0];
        if (!sheet) throw new Error('El archivo no contiene hojas.');
        if (sheet.rowCount > 2001) throw new Error('Máximo 2.000 líneas por archivo.');
        const headers: string[] = [];
        sheet.getRow(1).eachCell((cell, column) => { headers[column] = cell.text; });
        rows = [];
        sheet.eachRow((row, number) => {
          if (number === 1) return;
          const record: Record<string, unknown> = {};
          row.eachCell((cell, column) => {
            const header = headers[column];
            if (header) record[header] = cell.type === 6 ? cell.result : cell.value instanceof Date ? cell.value : cell.text;
          });
          rows.push(record);
        });
      } else throw new Error('Selecciona un archivo .xlsx o .csv.');
      const validated = validateSalesImport(rows, products, bogotaDay());
      const ambiguous = new Set<string>();
      for (const sale of validated.sales) if (clients.filter(client => normalizePhone(client.phone) === sale.phone).length > 1) ambiguous.add(sale.phone);
      setSales(validated.sales);
      setErrors([...validated.errors, ...[...ambiguous].map(phone => `Varios clientes comparten ${phone}; resuelve el duplicado antes de importar.`)]);
    } catch (error) { setErrors([error instanceof Error ? error.message : 'No se pudo leer el archivo.']); }
    finally { setBusy(false); if (input.current) input.current.value = ''; }
  };
  const save = async () => {
    if (busy || errors.length || !pending.length || result) return;
    setBusy(true);
    try {
      const { data, error } = await supabase.rpc('import_sales_excel', { payload: JSON.parse(JSON.stringify(sales)) });
      if (error) throw error;
      const response = data as { created: number; skipped: number; clients: number };
      setResult(response);
      await Promise.all([onSaved(), queryClient.invalidateQueries({ queryKey: ['global-sales'] }), queryClient.invalidateQueries({ queryKey: ['crm-metrics'] })]);
      toast({ title: `${response.created} ventas importadas` });
    } catch (error) { setErrors([error instanceof Error ? error.message : String((error as { message?: string }).message ?? 'No se pudo importar; no se guardaron cambios.')]); }
    finally { setBusy(false); }
  };
  return <>
    <Button variant="outline" onClick={() => { setOpen(true); setResult(null); setErrors([]); setSales([]); setFilename(''); }}><Upload className="h-4 w-4" />Importar Excel</Button>
    <Dialog open={open} onOpenChange={value => { if (!busy) setOpen(value); }}>
      <DialogContent className="max-h-[85vh] max-w-3xl overflow-y-auto rounded-lg">
        <DialogHeader><DialogTitle>Importar ventas</DialogTitle></DialogHeader>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={busy} onClick={download}><Download className="h-4 w-4" />Plantilla</Button>
          <Button variant="secondary" disabled={busy} onClick={() => input.current?.click()}><Upload className="h-4 w-4" />Seleccionar archivo</Button>
          <input ref={input} aria-label="Archivo de ventas" type="file" accept=".xlsx,.csv" className="hidden" onChange={event => { const file = event.target.files?.[0]; if (file) void readFile(file); }} />
        </div>
        {filename && <p className="break-all text-sm text-muted-foreground">{filename}</p>}
        {busy && <p role="status" className="flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" />Procesando…</p>}
        {errors.length > 0 && <div role="alert" className="space-y-2 text-sm text-destructive"><strong>{errors.length} errores</strong><ul className="max-h-44 list-disc overflow-y-auto pl-5">{errors.map((error, index) => <li key={index}>{error}</li>)}</ul></div>}
        {sales.length > 0 && !result && <>
          <p className="text-sm"><strong>{pending.length} ventas nuevas</strong> · {newClients} clientes nuevos · {duplicates.length} referencias ya importadas</p>
          <p className="font-bold">Total del archivo por guardar: {total.toLocaleString('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 })}</p>
          <div className="max-h-64 overflow-auto border-y border-border"><table className="w-full min-w-[520px] text-sm"><thead><tr className="text-left"><th className="py-2">Referencia</th><th>Cliente</th><th>Productos</th><th className="text-right">Total</th></tr></thead><tbody>{pending.map(sale => <tr key={sale.reference} className="border-t border-border"><td className="py-2 pr-2">{sale.reference}</td><td className="pr-2">{sale.name}</td><td className="pr-2">{sale.items.map(item => `${products.find(p => p.id === item.product_id)?.title} × ${item.quantity}`).join(', ')}</td><td className="text-right">{sale.items.reduce((sum, item) => sum + item.price * item.quantity, 0).toLocaleString('es-CO')}</td></tr>)}</tbody></table></div>
          <Button disabled={busy || errors.length > 0 || !pending.length} onClick={save}>Confirmar {pending.length} ventas</Button>
        </>}
        {result && <p role="status" className="font-bold">{result.created} ventas guardadas · {result.clients} clientes creados · {result.skipped} referencias omitidas</p>}
      </DialogContent>
    </Dialog>
  </>;
}