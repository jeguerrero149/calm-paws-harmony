import { useState, useEffect, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { Loader2, Plus, Search, X, ShoppingCart, ChevronDown, ChevronUp, Upload, FileText, Image, Trash2 } from 'lucide-react';
import SalesImport from './SalesImport';
import { Button } from '@/components/ui/button';
import { formatPrice } from '@/hooks/useSupabaseProducts';

interface Client {
  id: string;
  full_name: string;
  phone: string;
}

interface Product {
  id: string;
  title: string;
  price: number;
  currency: string;
}

interface OrderItem {
  product_id: string;
  product_title: string;
  quantity: number;
  price: number;
  dog_id: string | null;
}

interface Dog {
  id: string;
  client_id: string;
  name: string;
  weight: number | null;
}

interface Order {
  id: string;
  client_id: string | null;
  customer_name: string | null;
  customer_phone: string;
  total: number;
  status: string;
  notes: string | null;
  receipt_url: string | null;
  created_at: string;
  customer_email: string | null;
  customer_address: string | null;
  customer_city: string | null;
  customer_department: string | null;
  customer_document: string | null;
  source: string;
  import_reference: string | null;
  items: { product_id: string; quantity: number; price: number; dog_id: string | null }[];
}

const AdminSales = ({ canDelete = false }: { canDelete?: boolean }) => {
  const { toast } = useToast();
  const [orders, setOrders] = useState<Order[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [dogs, setDogs] = useState<Dog[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [expandedOrder, setExpandedOrder] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('all');
  const [listSearch, setListSearch] = useState('');
  const [orderToDelete, setOrderToDelete] = useState<Order | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const PAGE_SIZE = 10;

  const handleDeleteOrder = async () => {
    if (!orderToDelete) return;
    setIsDeleting(true);
    try {
      const { error } = await supabase.from('orders').delete().eq('id', orderToDelete.id);
      if (error) throw error;
      if (orderToDelete.receipt_url && !/^https?:\/\//i.test(orderToDelete.receipt_url)) {
        await supabase.storage.from('payment-receipts').remove([orderToDelete.receipt_url]);
      }
      setOrders(prev => prev.filter(o => o.id !== orderToDelete.id));
      toast({ title: 'Venta eliminada' });
      setOrderToDelete(null);
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    } finally {
      setIsDeleting(false);
    }
  };

  // Form state
  const [selectedClient, setSelectedClient] = useState<Client | null>(null);
  const [clientSearch, setClientSearch] = useState('');
  const [showClientDropdown, setShowClientDropdown] = useState(false);
  const [orderItems, setOrderItems] = useState<OrderItem[]>([]);
  const [productSearch, setProductSearch] = useState('');
  const [showProductDropdown, setShowProductDropdown] = useState(false);
  const [notes, setNotes] = useState('');
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Receipts live in a private bucket: open them through a short-lived signed URL
  const openReceipt = async (receipt: string) => {
    if (/^https?:\/\//i.test(receipt)) {
      window.open(receipt, '_blank', 'noopener,noreferrer');
      return;
    }
    const { data, error } = await supabase.storage
      .from('payment-receipts')
      .createSignedUrl(receipt, 60);

    if (error || !data?.signedUrl) {
      toast({
        title: 'Error',
        description: 'No se pudo abrir el comprobante',
        variant: 'destructive'
      });
      return;
    }
    window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
  };

  const fetchData = async (showLoading = true) => {
    if (showLoading) setIsLoading(true);
    try {
      async function allRows<T>(request: (start: number, end: number) => PromiseLike<{ data: T[] | null; error: unknown }>) {
        const rows: T[] = [];
        for (let start = 0; ; start += 500) {
          const response = await request(start, start + 499);
          if (response.error) throw response.error;
          rows.push(...(response.data ?? []));
          if (!response.data || response.data.length < 500) return rows;
        }
      }
      const [loadedOrders, loadedClients, loadedProducts, loadedDogs] = await Promise.all([
        allRows((start, end) => supabase.from('orders').select('*, order_items(product_id, quantity, price, dog_id)').order('created_at', { ascending: false }).order('id').range(start, end)),
        allRows((start, end) => supabase.from('clients').select('id, full_name, phone').order('id').range(start, end)),
        allRows((start, end) => supabase.from('products').select('id, title, price, currency').order('id').range(start, end)),
        allRows((start, end) => supabase.from('client_dogs').select('id, client_id, name, weight').order('id').range(start, end)),
      ]);
      setOrders(loadedOrders.map(order => ({ ...order, items: order.order_items ?? [] })));
      setClients(loadedClients);
      setProducts(loadedProducts);
      setDogs(loadedDogs);
    } catch (error: any) {
      toast({
        title: 'Error',
        description: 'No se pudieron cargar los datos',
        variant: 'destructive'
      });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const resetForm = () => {
    setSelectedClient(null);
    setClientSearch('');
    setOrderItems([]);
    setProductSearch('');
    setNotes('');
    setReceiptFile(null);
  };

  const filteredClients = clients.filter(c =>
    c.full_name.toLowerCase().includes(clientSearch.toLowerCase()) ||
    c.phone.includes(clientSearch)
  );

  const filteredProducts = products.filter(p =>
    p.title.toLowerCase().includes(productSearch.toLowerCase())
  );

  const clientDogs = selectedClient ? dogs.filter(d => d.client_id === selectedClient.id) : [];
  const getDogName = (dogId: string | null) => dogs.find(d => d.id === dogId)?.name;

  const selectClient = (client: Client) => {
    setSelectedClient(client);
    const own = dogs.filter(d => d.client_id === client.id);
    setOrderItems(items => items.map(i => ({ ...i, dog_id: own.length === 1 ? own[0].id : null })));
    setClientSearch(client.full_name);
    setShowClientDropdown(false);
  };

  const addProduct = (product: Product) => {
    // New line per product unless an unassigned line exists; lets one sale cover several dogs.
    const defaultDog = clientDogs.length === 1 ? clientDogs[0].id : null;
    const idx = orderItems.findIndex(item => item.product_id === product.id && item.dog_id === defaultDog);
    if (idx >= 0) {
      setOrderItems(orderItems.map((item, i) => i === idx ? { ...item, quantity: item.quantity + 1 } : item));
    } else {
      setOrderItems([...orderItems, {
        product_id: product.id,
        product_title: product.title,
        quantity: 1,
        price: product.price,
        dog_id: defaultDog
      }]);
    }
    setProductSearch('');
    setShowProductDropdown(false);
  };

  const updateQuantity = (index: number, quantity: number) => {
    if (quantity <= 0) {
      setOrderItems(orderItems.filter((_, i) => i !== index));
    } else {
      setOrderItems(orderItems.map((item, i) => i === index ? { ...item, quantity } : item));
    }
  };

  const updateDog = (index: number, dogId: string | null) => {
    setOrderItems(orderItems.map((item, i) => i === index ? { ...item, dog_id: dogId } : item));
  };

  const removeItem = (index: number) => {
    setOrderItems(orderItems.filter((_, i) => i !== index));
  };

  const total = orderItems.reduce((sum, item) => sum + item.price * item.quantity, 0);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const validTypes = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
      if (!validTypes.includes(file.type)) {
        toast({
          title: 'Archivo no válido',
          description: 'Solo se permiten imágenes (JPG, PNG, WEBP) o PDF',
          variant: 'destructive'
        });
        return;
      }
      if (file.size > 10 * 1024 * 1024) {
        toast({
          title: 'Archivo muy grande',
          description: 'El archivo no puede superar 10MB',
          variant: 'destructive'
        });
        return;
      }
      setReceiptFile(file);
    }
  };

  const handleSave = async () => {
    if (!selectedClient) {
      toast({
        title: 'Error',
        description: 'Selecciona un cliente',
        variant: 'destructive'
      });
      return;
    }

    if (orderItems.length === 0) {
      toast({
        title: 'Error',
        description: 'Agrega al menos un producto',
        variant: 'destructive'
      });
      return;
    }

    setIsSaving(true);
    try {
      let receiptUrl: string | null = null;

      // Upload receipt if provided
      if (receiptFile) {
        const fileExt = receiptFile.name.split('.').pop();
        const fileName = `${Date.now()}-${Math.random().toString(36).substring(7)}.${fileExt}`;
        const filePath = `receipts/${fileName}`;

        const { error: uploadError } = await supabase.storage
          .from('payment-receipts')
          .upload(filePath, receiptFile);

        if (uploadError) throw uploadError;

        // Bucket is private: store the internal path and sign it on demand
        receiptUrl = filePath;
      }

      // Create order
      const { data: newOrder, error: orderError } = await supabase
        .from('orders')
        .insert({
          client_id: selectedClient.id,
          customer_name: selectedClient.full_name,
          customer_phone: selectedClient.phone,
          total,
          status: 'pending',
          notes: notes || null,
          receipt_url: receiptUrl
        })
        .select()
        .single();

      if (orderError) throw orderError;

      // Create order items
      const itemsToInsert = orderItems.map(item => ({
        order_id: newOrder.id,
        product_id: item.product_id,
        quantity: item.quantity,
        price: item.price,
        dog_id: item.dog_id
      }));

      const { error: itemsError } = await supabase
        .from('order_items')
        .insert(itemsToInsert);

      if (itemsError) throw itemsError;

      toast({ title: 'Venta registrada' });
      setShowModal(false);
      resetForm();
      fetchData();
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message,
        variant: 'destructive'
      });
    } finally {
      setIsSaving(false);
    }
  };

  const getStatusBadge = (status: string) => {
    const styles: Record<string, string> = {
      pending: 'bg-yellow-100 text-yellow-800',
      completed: 'bg-green-100 text-green-800',
      cancelled: 'bg-red-100 text-red-800'
    };
    const labels: Record<string, string> = {
      pending: 'Pendiente',
      completed: 'Completado',
      cancelled: 'Cancelado'
    };
    return (
      <span className={`px-2 py-1 text-xs font-medium rounded-full ${styles[status] || 'bg-gray-100 text-gray-800'}`}>
        {labels[status] || status}
      </span>
    );
  };

  const getClientName = (order: Order) => {
    if (order.client_id) {
      const client = clients.find(c => c.id === order.client_id);
      return client?.full_name || order.customer_name || 'Cliente desconocido';
    }
    return order.customer_name || 'Sin cliente';
  };

  const getProductTitle = (productId: string) => {
    const product = products.find(p => p.id === productId);
    return product?.title || 'Producto desconocido';
  };

  const normalizedSearch = listSearch.trim().toLowerCase();
  const filteredOrders = orders.filter(order => {
    if (statusFilter !== 'all' && order.status !== statusFilter) return false;
    if (!normalizedSearch) return true;
    return [getClientName(order), order.customer_phone, order.customer_document, order.import_reference, order.id.slice(0, 8)]
      .some(v => (v || '').toLowerCase().includes(normalizedSearch));
  });
  const totalPages = Math.max(1, Math.ceil(filteredOrders.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pagedOrders = filteredOrders.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  if (isLoading) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="w-8 h-8 animate-spin text-pelambre-magenta" />
      </div>
    );
  }

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-2xl font-bold">Ventas ({orders.length})</h2>
        <div className="flex flex-wrap gap-2">
          <SalesImport products={products} clients={clients} references={orders.flatMap(order => order.import_reference ? [order.import_reference] : [])} onSaved={() => fetchData(false)} />
          <Button variant="secondary" onClick={() => { resetForm(); setShowModal(true); }}><Plus className="h-4 w-4" />Nueva Venta</Button>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-3 mb-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            value={listSearch}
            onChange={e => { setListSearch(e.target.value); setPage(1); }}
            placeholder="Buscar por cliente, celular, cédula o referencia"
            className="w-full pl-10 pr-4 py-2 border-2 border-black rounded-xl bg-white dark:bg-gray-700"
          />
        </div>
        <select
          value={statusFilter}
          onChange={e => { setStatusFilter(e.target.value); setPage(1); }}
          className="px-4 py-2 border-2 border-black rounded-xl bg-white dark:bg-gray-700"
        >
          <option value="all">Todos los estados</option>
          <option value="pending">Pendiente</option>
          <option value="completed">Completado</option>
          <option value="cancelled">Cancelado</option>
        </select>
      </div>

      {filteredOrders.length === 0 ? (
        <p className="text-gray-500 text-center py-8">No hay ventas para mostrar</p>
      ) : (
        <div className="space-y-4">
          {pagedOrders.map(order => (
            <div
              key={order.id}
              className="bg-gray-50 dark:bg-gray-700 rounded-xl border-2 border-black overflow-hidden"
            >
              <div
                className="flex items-center justify-between p-4 cursor-pointer"
                onClick={() => setExpandedOrder(expandedOrder === order.id ? null : order.id)}
              >
                <div className="flex-1">
                  <div className="flex items-center gap-3">
                    <h3 className="font-bold">{getClientName(order)}</h3>
                    {getStatusBadge(order.status)}
                  </div>
                  <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
                    {new Date(order.created_at).toLocaleDateString('es-CO')} • {order.items.length} producto{order.items.length !== 1 ? 's' : ''}
                  </p>
                </div>
                <div className="flex items-center gap-4">
                  <span className="font-bold text-lg">{formatPrice(order.total)}</span>
                  {expandedOrder === order.id ? (
                    <ChevronUp className="w-5 h-5" />
                  ) : (
                    <ChevronDown className="w-5 h-5" />
                  )}
                </div>
              </div>

              {expandedOrder === order.id && (
                <div className="px-4 pb-4 border-t border-gray-200 dark:border-gray-600">
                  <div className="grid md:grid-cols-2 gap-6 mt-4">
                    <div>
                      <p className="text-xs font-bold uppercase text-gray-500 mb-2">Pedido #{order.id.slice(0, 8).toUpperCase()}</p>
                      <div className="space-y-2">
                        {order.items.map((item, idx) => (
                          <div key={idx} className="flex justify-between text-sm">
                            <span>{getProductTitle(item.product_id)} x{item.quantity}{getDogName(item.dog_id) ? ` · 🐶 ${getDogName(item.dog_id)}` : ''} <span className="text-gray-500">({formatPrice(item.price)} c/u)</span></span>
                            <span>{formatPrice(item.price * item.quantity)}</span>
                          </div>
                        ))}
                        <div className="flex justify-between text-sm font-bold pt-2 border-t border-gray-200 dark:border-gray-600">
                          <span>Total</span>
                          <span>{formatPrice(order.total)}</span>
                        </div>
                      </div>
                    </div>
                    <div>
                      <p className="text-xs font-bold uppercase text-gray-500 mb-2">Datos de entrega</p>
                      <dl className="text-sm space-y-1">
                        {[
                          ['Cliente', getClientName(order)],
                          ['Cédula/NIT', order.customer_document],
                          ['Celular', order.customer_phone],
                          ['Email', order.customer_email],
                          ['Dirección', order.customer_address],
                          ['Ciudad', [order.customer_city, order.customer_department].filter(Boolean).join(', ')],
                          ['Origen', order.source === 'excel' ? 'Excel' : order.source === 'web' ? 'Tienda web' : 'Venta manual'],
                          ['Referencia', order.import_reference],
                        ].map(([label, value]) => (
                          <div key={label} className="flex gap-2">
                            <dt className="text-gray-500 w-24 shrink-0">{label}:</dt>
                            <dd className="break-words">{value || '—'}</dd>
                          </div>
                        ))}
                      </dl>
                      {order.customer_phone && (
                        <a
                          href={`https://wa.me/${order.customer_phone.replace(/\D/g, '').replace(/^(?!57)(\d{10})$/, '57$1')}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-block mt-2 text-sm text-pelambre-magenta hover:underline"
                        >
                          Escribir por WhatsApp
                        </a>
                      )}
                    </div>
                  </div>
                  {order.notes && (
                    <p className="text-sm text-gray-500 mt-3 pt-3 border-t border-gray-200 dark:border-gray-600">
                      Notas: {order.notes}
                    </p>
                  )}
                  {order.receipt_url && (
                    <div className="mt-3 pt-3 border-t border-gray-200 dark:border-gray-600">
                      <p className="text-sm font-medium mb-2">Comprobante de pago:</p>
                      <button
                        type="button"
                        onClick={() => openReceipt(order.receipt_url!)}
                        className="inline-flex items-center gap-2 text-sm text-pelambre-magenta hover:underline"
                      >
                        {order.receipt_url.toLowerCase().endsWith('.pdf') ? (
                          <FileText className="w-4 h-4" />
                        ) : (
                          <Image className="w-4 h-4" />
                        )}
                        Ver comprobante
                      </button>
                    </div>
                  )}
                  {canDelete && <div className="mt-4 pt-3 border-t border-gray-200 dark:border-gray-600 flex justify-end">
                    <button
                      type="button"
                      onClick={() => setOrderToDelete(order)}
                      className="inline-flex items-center gap-2 px-3 py-2 text-sm font-bold text-red-600 border-2 border-red-600 rounded-xl hover:bg-red-50"
                    >
                      <Trash2 className="w-4 h-4" />
                      Eliminar venta
                    </button>
                  </div>}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {filteredOrders.length > PAGE_SIZE && (
        <div className="flex items-center justify-center gap-2 mt-6">
          <button
            onClick={() => setPage(currentPage - 1)}
            disabled={currentPage === 1}
            className="px-3 py-2 border-2 border-black rounded-xl font-bold disabled:opacity-40"
          >
            Anterior
          </button>
          {Array.from({ length: totalPages }, (_, i) => i + 1).map(n => (
            <button
              key={n}
              onClick={() => setPage(n)}
              className={`w-10 h-10 border-2 border-black rounded-xl font-bold ${n === currentPage ? 'bg-pelambre-lemon text-black' : ''}`}
            >
              {n}
            </button>
          ))}
          <button
            onClick={() => setPage(currentPage + 1)}
            disabled={currentPage === totalPages}
            className="px-3 py-2 border-2 border-black rounded-xl font-bold disabled:opacity-40"
          >
            Siguiente
          </button>
        </div>
      )}

      {orderToDelete && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-gray-800 rounded-2xl border-4 border-black w-full max-w-md p-6">
            <h3 className="font-display text-xl font-bold mb-2">¿Eliminar esta venta?</h3>
            <p className="text-sm text-gray-600 dark:text-gray-300 mb-6">
              Se eliminará el pedido #{orderToDelete.id.slice(0, 8).toUpperCase()} de {getClientName(orderToDelete)} por {formatPrice(orderToDelete.total)}. Esta acción no se puede deshacer.
            </p>
            <div className="flex justify-end gap-3">
              <button
                onClick={() => setOrderToDelete(null)}
                disabled={isDeleting}
                className="px-4 py-2 border-2 border-black rounded-xl font-bold"
              >
                Cancelar
              </button>
              <button
                onClick={handleDeleteOrder}
                disabled={isDeleting}
                className="inline-flex items-center gap-2 px-4 py-2 bg-red-600 text-white border-2 border-black rounded-xl font-bold disabled:opacity-60"
              >
                {isDeleting && <Loader2 className="w-4 h-4 animate-spin" />}
                Eliminar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-gray-800 rounded-2xl border-4 border-black w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center p-6 border-b border-gray-200 dark:border-gray-700">
              <h3 className="font-display text-xl font-bold">Nueva Venta</h3>
              <button onClick={() => setShowModal(false)} className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-6">
              {/* Client selector */}
              <div className="relative">
                <label className="block text-sm font-medium mb-1">Cliente *</label>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input
                    type="text"
                    value={clientSearch}
                    onChange={(e) => {
                      setClientSearch(e.target.value);
                      setShowClientDropdown(true);
                      if (selectedClient && e.target.value !== selectedClient.full_name) {
                        setSelectedClient(null);
                      }
                    }}
                    onFocus={() => setShowClientDropdown(true)}
                    placeholder="Buscar cliente por nombre o teléfono..."
                    className="w-full pl-10 pr-4 py-2 rounded-xl border-2 border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 focus:border-pelambre-magenta focus:outline-none"
                  />
                </div>
                {showClientDropdown && clientSearch && (
                  <div className="absolute z-10 w-full mt-1 bg-white dark:bg-gray-800 border-2 border-gray-200 dark:border-gray-600 rounded-xl shadow-lg max-h-48 overflow-y-auto">
                    {filteredClients.length > 0 ? (
                      filteredClients.map(client => (
                        <button
                          key={client.id}
                          onClick={() => selectClient(client)}
                          className="w-full text-left px-4 py-2 hover:bg-gray-100 dark:hover:bg-gray-700"
                        >
                          <p className="font-medium">{client.full_name}</p>
                          <p className="text-sm text-gray-500">{client.phone}</p>
                        </button>
                      ))
                    ) : (
                      <p className="px-4 py-2 text-gray-500">No se encontraron clientes</p>
                    )}
                  </div>
                )}
              </div>

              {/* Product selector */}
              <div className="relative">
                <label className="block text-sm font-medium mb-1">Agregar producto</label>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input
                    type="text"
                    value={productSearch}
                    onChange={(e) => {
                      setProductSearch(e.target.value);
                      setShowProductDropdown(true);
                    }}
                    onFocus={() => setShowProductDropdown(true)}
                    placeholder="Buscar producto..."
                    className="w-full pl-10 pr-4 py-2 rounded-xl border-2 border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 focus:border-pelambre-magenta focus:outline-none"
                  />
                </div>
                {showProductDropdown && productSearch && (
                  <div className="absolute z-10 w-full mt-1 bg-white dark:bg-gray-800 border-2 border-gray-200 dark:border-gray-600 rounded-xl shadow-lg max-h-48 overflow-y-auto">
                    {filteredProducts.length > 0 ? (
                      filteredProducts.map(product => (
                        <button
                          key={product.id}
                          onClick={() => addProduct(product)}
                          className="w-full text-left px-4 py-2 hover:bg-gray-100 dark:hover:bg-gray-700 flex justify-between"
                        >
                          <span>{product.title}</span>
                          <span className="text-pelambre-magenta font-medium">{formatPrice(product.price, product.currency)}</span>
                        </button>
                      ))
                    ) : (
                      <p className="px-4 py-2 text-gray-500">No se encontraron productos</p>
                    )}
                  </div>
                )}
              </div>

              {/* Order items */}
              {orderItems.length > 0 && (
                <div className="border-t border-gray-200 dark:border-gray-700 pt-4">
                  <h4 className="font-bold mb-3 flex items-center gap-2">
                    <ShoppingCart className="w-5 h-5" /> Productos en la venta
                  </h4>
                  <div className="space-y-2">
                    {orderItems.map((item, index) => (
                      <div key={index} className="flex items-center justify-between bg-gray-50 dark:bg-gray-700 p-3 rounded-lg">
                        <div className="flex-1">
                          <p className="font-medium">{item.product_title}</p>
                          <p className="text-sm text-gray-500">{formatPrice(item.price)} c/u</p>
                          {clientDogs.length > 0 && (
                            <select
                              value={item.dog_id ?? ''}
                              onChange={e => updateDog(index, e.target.value || null)}
                              className="mt-1 text-sm border-2 border-gray-200 dark:border-gray-600 rounded-lg px-2 py-1 bg-white dark:bg-gray-800"
                              aria-label="Perro destinatario"
                            >
                              <option value="">Sin asignar</option>
                              {clientDogs.map(d => (
                                <option key={d.id} value={d.id}>Para {d.name}{d.weight ? ` (${d.weight} kg)` : ''}</option>
                              ))}
                            </select>
                          )}
                        </div>
                        <div className="flex items-center gap-3">
                          <div className="flex items-center border-2 border-gray-200 dark:border-gray-600 rounded-lg">
                            <button
                              onClick={() => updateQuantity(index, item.quantity - 1)}
                              className="px-3 py-1 hover:bg-gray-100 dark:hover:bg-gray-600"
                            >
                              -
                            </button>
                            <span className="px-3 py-1 min-w-[40px] text-center">{item.quantity}</span>
                            <button
                              onClick={() => updateQuantity(index, item.quantity + 1)}
                              className="px-3 py-1 hover:bg-gray-100 dark:hover:bg-gray-600"
                            >
                              +
                            </button>
                          </div>
                          <span className="font-bold w-24 text-right">{formatPrice(item.price * item.quantity)}</span>
                          <button
                            onClick={() => removeItem(index)}
                            className="p-1 hover:bg-red-100 dark:hover:bg-red-900/30 rounded text-red-500"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="flex justify-between items-center mt-4 pt-4 border-t border-gray-200 dark:border-gray-700">
                    <span className="text-lg font-bold">Total:</span>
                    <span className="text-2xl font-bold text-pelambre-magenta">{formatPrice(total)}</span>
                  </div>
                </div>
              )}

              {/* Notes */}
              <div>
                <label className="block text-sm font-medium mb-1">Notas (opcional)</label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={2}
                  className="w-full px-4 py-2 rounded-xl border-2 border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 focus:border-pelambre-magenta focus:outline-none resize-none"
                  placeholder="Observaciones sobre la venta..."
                />
              </div>

              {/* Receipt upload */}
              <div>
                <label className="block text-sm font-medium mb-1">Comprobante de pago (opcional)</label>
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleFileChange}
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  className="hidden"
                />
                {receiptFile ? (
                  <div className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-700 rounded-xl border-2 border-gray-200 dark:border-gray-600">
                    <div className="flex items-center gap-2">
                      {receiptFile.type === 'application/pdf' ? (
                        <FileText className="w-5 h-5 text-red-500" />
                      ) : (
                        <Image className="w-5 h-5 text-blue-500" />
                      )}
                      <span className="text-sm truncate max-w-[200px]">{receiptFile.name}</span>
                    </div>
                    <button
                      onClick={() => setReceiptFile(null)}
                      className="p-1 hover:bg-gray-200 dark:hover:bg-gray-600 rounded"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full flex items-center justify-center gap-2 p-4 border-2 border-dashed border-gray-300 dark:border-gray-600 rounded-xl hover:border-pelambre-magenta hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
                  >
                    <Upload className="w-5 h-5 text-gray-400" />
                    <span className="text-gray-500">Subir imagen o PDF</span>
                  </button>
                )}
                <p className="text-xs text-gray-400 mt-1">Formatos: JPG, PNG, WEBP, PDF. Máximo 10MB</p>
              </div>
            </div>

            <div className="flex justify-end gap-3 p-6 border-t border-gray-200 dark:border-gray-700">
              <button
                onClick={() => setShowModal(false)}
                className="px-6 py-2 rounded-xl border-2 border-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700"
              >
                Cancelar
              </button>
              <button
                onClick={handleSave}
                disabled={isSaving || !selectedClient || orderItems.length === 0}
                className="flex items-center gap-2 px-6 py-2 bg-pelambre-magenta text-white font-bold rounded-xl border-2 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] hover:translate-x-[2px] hover:translate-y-[2px] transition-all disabled:opacity-50"
              >
                {isSaving && <Loader2 className="w-4 h-4 animate-spin" />}
                Registrar Venta
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminSales;
