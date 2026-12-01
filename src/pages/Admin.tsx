import { useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/use-toast';
import { Loader2, Package, MessageSquare, LogOut, Mail, Lock, ArrowRight, Users, ShoppingCart, UserCog } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { cn } from '@/lib/utils';
import { z } from 'zod';
import AdminProducts from '@/components/admin/AdminProducts';
import AdminContacts from '@/components/admin/AdminContacts';
import AdminClients from '@/components/admin/AdminClients';
import AdminSales from '@/components/admin/AdminSales';
import AdminTeam from '@/components/admin/AdminTeam';
import AdminFollowUps from '@/components/admin/AdminFollowUps';
import { Button } from '@/components/ui/button';
import { BarChart3, CalendarClock } from 'lucide-react';
import AdminMetrics from '@/components/admin/AdminMetrics';

type Tab = 'products' | 'contacts' | 'clients' | 'sales' | 'team' | 'agenda' | 'metrics';

const emailSchema = z.string().email('Correo electrónico inválido');
const passwordSchema = z.string().min(6, 'La contraseña debe tener al menos 6 caracteres');

const Admin = () => {
  const { toast } = useToast();
  const { user, isAdmin, isStaff, loading, signIn, signOut } = useAuth();
  const [selectedTab, setActiveTab] = useState<Tab>('products');
  // Advisers reach clients, sales and follow-ups; the database enforces team access.
  const activeTab: Tab = isAdmin || selectedTab === 'sales' || selectedTab === 'agenda' ? selectedTab : 'clients';
  const [newPassword, setNewPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  
  // Login form state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});

  const validateForm = () => {
    const newErrors: { email?: string; password?: string } = {};
    
    const emailResult = emailSchema.safeParse(email);
    if (!emailResult.success) {
      newErrors.email = emailResult.error.errors[0].message;
    }
    
    const passwordResult = passwordSchema.safeParse(password);
    if (!passwordResult.success) {
      newErrors.password = passwordResult.error.errors[0].message;
    }
    
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!validateForm()) return;
    
    setIsSubmitting(true);
    
    try {
      const { error } = await signIn(email, password);
      if (error) {
        if (error.message.includes('Invalid login credentials')) {
          toast({
            title: 'Error de acceso',
            description: 'Credenciales incorrectas. Verifica tu correo y contraseña.',
            variant: 'destructive'
          });
        } else {
          toast({
            title: 'Error',
            description: error.message,
            variant: 'destructive'
          });
        }
      } else {
        toast({
          title: '¡Bienvenido!',
          description: 'Has iniciado sesión correctamente.'
        });
      }
    } catch (err) {
      toast({
        title: 'Error',
        description: 'Ocurrió un error inesperado. Intenta de nuevo.',
        variant: 'destructive'
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSignOut = async () => {
    await signOut();
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-pelambre-magenta" />
      </div>
    );
  }

  // Login form when not authenticated
  if (!user) {
    return (
      <div className="min-h-screen pt-20 pb-16 flex items-center justify-center bg-gradient-to-br from-pelambre-indigo/10 to-pelambre-magenta/10">
        <div className="w-full max-w-md mx-4">
          <div className="bg-white dark:bg-pelambre-violet/80 rounded-2xl shadow-xl p-8 border-4 border-black">
            <h1 className="font-display text-3xl font-bold text-center mb-2">
              Panel Admin
            </h1>
            <p className="text-gray-600 dark:text-gray-400 text-center mb-8">
              Inicia sesión para acceder
            </p>
            
            <form onSubmit={handleLogin} className="space-y-6">
              <div>
                <label htmlFor="email" className="block text-sm font-medium mb-2">
                  Correo electrónico
                </label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                  <input
                    type="email"
                    id="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className={cn(
                      "w-full pl-10 pr-4 py-3 rounded-xl border-2 bg-white dark:bg-gray-800 focus:outline-none focus:ring-2 focus:ring-pelambre-magenta transition-all",
                      errors.email ? "border-red-500" : "border-gray-200 dark:border-gray-700"
                    )}
                    placeholder="tu@email.com"
                  />
                </div>
                {errors.email && (
                  <p className="text-red-500 text-sm mt-1">{errors.email}</p>
                )}
              </div>
              
              <div>
                <label htmlFor="password" className="block text-sm font-medium mb-2">
                  Contraseña
                </label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                  <input
                    type="password"
                    id="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className={cn(
                      "w-full pl-10 pr-4 py-3 rounded-xl border-2 bg-white dark:bg-gray-800 focus:outline-none focus:ring-2 focus:ring-pelambre-magenta transition-all",
                      errors.password ? "border-red-500" : "border-gray-200 dark:border-gray-700"
                    )}
                    placeholder="••••••"
                  />
                </div>
                {errors.password && (
                  <p className="text-red-500 text-sm mt-1">{errors.password}</p>
                )}
              </div>
              
              <button
                type="submit"
                disabled={isSubmitting}
                className={cn(
                  "w-full bg-pelambre-magenta text-pelambre-violet font-bold py-3 px-6 rounded-xl flex items-center justify-center gap-2 transition-all border-2 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]",
                  isSubmitting ? "opacity-70 cursor-not-allowed" : "hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] hover:translate-x-[2px] hover:translate-y-[2px]"
                )}
              >
                {isSubmitting ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <>
                    Iniciar Sesión
                    <ArrowRight className="w-5 h-5" />
                  </>
                )}
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  // Invited people create their password before entering
  if (user.user_metadata?.needs_password) {
    const savePassword = async (e: React.FormEvent) => {
      e.preventDefault();
      if (newPassword.length < 8) {
        setPasswordError('La contraseña debe tener al menos 8 caracteres.');
        return;
      }
      setSavingPassword(true);
      setPasswordError('');
      const { error } = await supabase.auth.updateUser({ password: newPassword, data: { needs_password: false } });
      if (error) setPasswordError('No se pudo guardar. Prueba con una contraseña más segura y poco común.');
      setSavingPassword(false);
    };
    return (
      <div className="min-h-screen pt-20 pb-16 flex items-center justify-center">
        <form onSubmit={savePassword} className="w-full max-w-md mx-4 bg-white rounded-2xl p-8 border-4 border-black space-y-4">
          <h1 className="font-display text-3xl font-bold text-center">Crea tu contraseña</h1>
          <p className="text-gray-600 text-center text-sm">Te invitaron al equipo de FIL con {user.email}. Elige la contraseña con la que entrarás.</p>
          <label htmlFor="new-password" className="block text-sm font-medium">Nueva contraseña</label>
          <input
            id="new-password" type="password" autoComplete="new-password" value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="w-full px-4 py-3 rounded-xl border-2 border-gray-200 bg-white focus:outline-none focus:ring-2 focus:ring-pelambre-magenta"
          />
          {passwordError && <p role="alert" className="text-red-500 text-sm">{passwordError}</p>}
          <button type="submit" disabled={savingPassword} className="w-full bg-pelambre-magenta text-pelambre-violet font-bold py-3 px-6 rounded-xl border-2 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] disabled:opacity-70">
            {savingPassword ? 'Guardando…' : 'Guardar y entrar'}
          </button>
        </form>
      </div>
    );
  }

  // Access denied for people outside the team
  if (!isStaff) {
    return (
      <div className="min-h-screen pt-20 pb-16 flex items-center justify-center">
        <div className="text-center max-w-md mx-4">
          <div className="bg-yellow-100 dark:bg-yellow-900/30 p-6 rounded-2xl border-4 border-black mb-6">
            <h2 className="font-display text-2xl font-bold mb-2">Acceso Restringido</h2>
            <p className="text-gray-600 dark:text-gray-400">
              Tu cuenta no tiene acceso al panel. Contacta a un administrador para obtener acceso.
            </p>
          </div>
          <p className="text-sm text-gray-500 mb-4">
            Conectado como: {user.email}
          </p>
          <button
            onClick={handleSignOut}
            className="text-pelambre-magenta hover:underline font-medium"
          >
            Cerrar sesión
          </button>
        </div>
      </div>
    );
  }

  // Admin dashboard
  return (
    <div className="min-h-screen pt-20 pb-16 bg-gray-50 dark:bg-gray-900">
      <div className="container mx-auto px-4 sm:px-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-8">
          <div>
            <h1 className="font-display text-3xl font-bold">Panel de Administración</h1>
            <p className="text-gray-600 dark:text-gray-400 text-sm mt-1">
              Conectado como: {user.email}
            </p>
          </div>
          <button
            onClick={handleSignOut}
            className="flex items-center gap-2 px-4 py-2 bg-gray-200 dark:bg-gray-800 rounded-xl hover:bg-gray-300 dark:hover:bg-gray-700 transition-colors"
          >
            <LogOut className="w-4 h-4" />
            Cerrar sesión
          </button>
        </div>

        {/* Tabs */}
        <div className="flex gap-2 mb-6 overflow-x-auto pb-2">
          <Button
            variant={activeTab === 'agenda' ? 'secondary' : 'outline'}
            className="h-auto border-2 border-secondary px-6 py-3"
            onClick={() => setActiveTab('agenda')}
          ><CalendarClock className="h-5 w-5" />Agenda</Button>
          {isAdmin && <button
            onClick={() => setActiveTab('products')}
            className={cn(
              "flex items-center gap-2 px-6 py-3 rounded-xl font-medium transition-all border-2 border-black whitespace-nowrap",
              activeTab === 'products'
                ? "bg-pelambre-magenta text-pelambre-violet shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]"
                : "bg-white dark:bg-gray-800 hover:bg-gray-100 dark:hover:bg-gray-700"
            )}
          >
            <Package className="w-5 h-5" />
            Productos
          </button>}
          <button
            onClick={() => setActiveTab('clients')}
            className={cn(
              "flex items-center gap-2 px-6 py-3 rounded-xl font-medium transition-all border-2 border-black whitespace-nowrap",
              activeTab === 'clients'
                ? "bg-pelambre-lemon text-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]"
                : "bg-white dark:bg-gray-800 hover:bg-gray-100 dark:hover:bg-gray-700"
            )}
          >
            <Users className="w-5 h-5" />
            Clientes
          </button>
          <button
            onClick={() => setActiveTab('sales')}
            className={cn(
              "flex items-center gap-2 px-6 py-3 rounded-xl font-medium transition-all border-2 border-black whitespace-nowrap",
              activeTab === 'sales'
                ? "bg-pelambre-bittersweet text-white shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]"
                : "bg-white dark:bg-gray-800 hover:bg-gray-100 dark:hover:bg-gray-700"
            )}
          >
            <ShoppingCart className="w-5 h-5" />
            Ventas
          </button>
          {isAdmin && <button
            onClick={() => setActiveTab('contacts')}
            className={cn(
              "flex items-center gap-2 px-6 py-3 rounded-xl font-medium transition-all border-2 border-black whitespace-nowrap",
              activeTab === 'contacts'
                ? "bg-pelambre-indigo text-white shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]"
                : "bg-white dark:bg-gray-800 hover:bg-gray-100 dark:hover:bg-gray-700"
            )}
          >
            <MessageSquare className="w-5 h-5" />
            Formulario
          </button>}
          {isAdmin && <button
            onClick={() => setActiveTab('team')}
            className={cn(
              "flex items-center gap-2 px-6 py-3 rounded-xl font-medium transition-all border-2 border-black whitespace-nowrap",
              activeTab === 'team'
                ? "bg-pelambre-violet text-white shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]"
                : "bg-white dark:bg-gray-800 hover:bg-gray-100 dark:hover:bg-gray-700"
            )}
          >
            <UserCog className="w-5 h-5" />
            Equipo
          </button>}
          {isAdmin && <Button
            variant={activeTab === 'metrics' ? 'secondary' : 'outline'}
            className="h-auto border-2 border-secondary px-6 py-3"
            onClick={() => setActiveTab('metrics')}
          ><BarChart3 className="h-5 w-5" />Métricas</Button>}
        </div>

        {/* Content */}
        <div className="bg-white dark:bg-gray-800 rounded-2xl border-4 border-black shadow-[8px_8px_0px_0px_rgba(0,0,0,1)] p-6">
          {activeTab === 'products' && <AdminProducts />}
          {activeTab === 'clients' && <AdminClients canDelete={isAdmin} />}
          {activeTab === 'sales' && <AdminSales canDelete={isAdmin} />}
          {activeTab === 'contacts' && <AdminContacts />}
          {activeTab === 'team' && <AdminTeam />}
          {activeTab === 'metrics' && <AdminMetrics />}
          {activeTab === 'agenda' && <AdminFollowUps canDelete={isAdmin} />}
        </div>
      </div>
    </div>
  );
};

export default Admin;