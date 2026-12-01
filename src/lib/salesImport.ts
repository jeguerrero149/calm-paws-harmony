export type ImportProduct = { id: string; title: string; price: number };
export type ImportedSale = {
  reference: string; name: string; phone: string; date: string; status: string;
  email: string; address: string; city: string; department: string; notes: string;
  items: { product_id: string; quantity: number; price: number }[];
};
export const importHeaders = ['Referencia', 'Fecha', 'Nombre', 'Telefono', 'Email', 'Direccion', 'Ciudad', 'Departamento', 'Producto', 'Cantidad', 'Precio unitario COP', 'Estado', 'Notas'];
export const normalizePhone = (value: string) => {
  const digits = value.replace(/\D/g, '');
  return /^3\d{9}$/.test(digits) ? `57${digits}` : digits;
};
const text = (value: unknown) => String(value ?? '').trim();
const key = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const numeric = (value: unknown) => {
  const raw = text(value);
  if (!raw) return NaN;
  const normalized = /^\d{1,3}(\.\d{3})+$/.test(raw) ? raw.replace(/\./g, '') : raw.replace(',', '.');
  return /^\d+(\.\d+)?$/.test(normalized) ? Number(normalized) : NaN;
};
export function validateSalesImport(rows: Record<string, unknown>[], products: ImportProduct[], today: string) {
  const errors: string[] = [];
  const groups = new Map<string, ImportedSale>();
  if (!rows.length || rows.length > 2000) return { sales: [], errors: ['El archivo debe tener entre 1 y 2.000 líneas.'] };
  rows.forEach((raw, index) => {
    const row = Object.fromEntries(Object.entries(raw).map(([k, v]) => [key(k), v]));
    const value = (name: string) => text(row[key(name)]);
    const reference = value('Referencia');
    const rawDate = row.fecha;
    const date = rawDate instanceof Date ? rawDate.toISOString().slice(0, 10) : value('Fecha');
    const status = ({ pendiente: 'pending', completado: 'completed', completada: 'completed', cancelado: 'cancelled', cancelada: 'cancelled' } as Record<string, string>)[key(value('Estado'))] ?? (value('Estado') || 'pending');
    const productMatches = products.filter(p => p.id === value('Producto') || key(p.title) === key(value('Producto')));
    const quantity = numeric(row.cantidad);
    const price = numeric(row['precio unitario cop']);
    const phone = normalizePhone(value('Telefono'));
    const issues: string[] = [];
    if (!reference || reference.length > 100) issues.push('referencia obligatoria (máximo 100 caracteres)');
    const parsedDate = new Date(`${date}T00:00:00Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== date || date > today) issues.push('fecha válida AAAA-MM-DD, no futura');
    if (!value('Nombre')) issues.push('nombre obligatorio');
    if (!/^\d{10,15}$/.test(phone)) issues.push('teléfono de 10 a 15 dígitos');
    if (productMatches.length !== 1) issues.push('producto desconocido o ambiguo: usa su identificador de la hoja Productos');
    if (!Number.isInteger(quantity) || quantity <= 0 || quantity > 100000) issues.push('cantidad entera positiva');
    if (!Number.isFinite(price) || price < 0 || price > 1000000000) issues.push('precio unitario COP inválido');
    if (!['pending', 'completed', 'cancelled'].includes(status)) issues.push('estado: pendiente, completado o cancelado');
    if (value('Email') && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value('Email'))) issues.push('correo inválido');
    const sale: ImportedSale = { reference, name: value('Nombre'), phone, date, status, email: value('Email'), address: value('Direccion'), city: value('Ciudad'), department: value('Departamento'), notes: value('Notas'), items: [] };
    const previous = groups.get(reference);
    if (previous && Object.keys(sale).filter(k => k !== 'items').some(k => sale[k as keyof ImportedSale] !== previous[k as keyof ImportedSale])) issues.push('datos del pedido inconsistentes para la misma referencia');
    if (issues.length) { errors.push(`Fila ${index + 2}: ${issues.join('; ')}.`); return; }
    const product = productMatches[0];
    if (!product) return;
    const target = previous ?? sale;
    target.items.push({ product_id: product.id, quantity, price });
    if (target.items.length > 100) errors.push(`Referencia ${reference}: máximo 100 líneas por venta.`);
    groups.set(reference, target);
  });
  if (groups.size > 500) errors.push('Máximo 500 ventas por archivo.');
  return { sales: [...groups.values()], errors };
}