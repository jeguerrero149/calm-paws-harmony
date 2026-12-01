# CRM FIL: implementación por etapas

## Objetivo
Registrar las gestiones con cada cliente, organizar seguimientos y medir resultados; permitir que solo el equipo elegido por ti entre al CRM.

## Base que reutilizaremos
La ficha actual de clientes ya muestra sus perros, historial de compras, productos asignados por perro y estimaciones de consumo. El administrador tiene inicio de sesión y comprobación del rol de administrador. Aprovecharemos esas piezas, sin reconstruirlas ni cambiar la tienda.

## Cómo ahorrar tokens
- Una etapa por entrega: aprobar este plan inicia **únicamente el punto 1**.
- Cambios pequeños sobre las pantallas existentes, sin rediseño general ni nuevas dependencias salvo necesidad comprobada.
- Un solo formulario de gestión para los cuatro canales.
- Revisiones y pruebas centradas en lo que cambie; resumen breve al terminar.
- No volver a analizar lo ya confirmado, salvo que aparezca un problema.
- Sin automatizaciones de mensajería ni integraciones externas en esta primera versión.

El ahorro depende del alcance y de los problemas que aparezcan; no se promete una cantidad fija de tokens.

## 1. Registrar acciones e historial en cada cliente
**Primera entrega, dentro del administrador actual.**

Agregar “Registrar gestión” a la ficha del cliente con:
- Canal: llamada, correo, WhatsApp o visita.
- Fecha y hora de la acción; permitir registrar una acción pasada.
- Resultado: interesado, no contestó, en seguimiento, no interesado o venta cerrada.
- Notas de la conversación.
- Fecha de próximo seguimiento, opcional.
- Autor identificado automáticamente por su cuenta.
- Venta relacionada, opcional, elegida entre las ventas de ese cliente.

Una venta puede relacionarse con una o varias gestiones del mismo cliente: por ejemplo, una llamada inicial, un WhatsApp de seguimiento y una visita de cierre. Se conservará toda esa secuencia, sin obligar a elegir una única gestión como responsable de la venta.

Mostrar las gestiones de más reciente a más antigua, con canal, resultado, autor, notas y próximo seguimiento; cargar más cuando sea necesario.

**Importante:** abrir WhatsApp no demuestra que se envió un mensaje ni que hubo respuesta. El usuario guarda la gestión explícitamente. “Venta cerrada” sin una venta relacionada no contará como venta verificada.

**Validación:** registrar una llamada y una gestión de WhatsApp vinculadas a la misma venta, recargar la ficha y comprobar que ambas permanecen con el cliente y autor correctos. Rechazar vínculos con ventas de otro cliente. Verificar que una cuenta sin permiso no pueda leer ni registrar gestiones.

## 2. Acceso del equipo elegido por ti
**Segunda entrega, antes de incorporar asesores.**

- Añadir una sección “Equipo” en el administrador para invitar por correo y conceder o retirar acceso al CRM.
- Crear una entrada separada al CRM, aprovechando la ficha de clientes y el historial del punto 1.
- Propuesta de permisos iniciales:
  - **Administrador:** administra el equipo y conserva sus funciones actuales.
  - **Asesor:** consulta clientes, perros y compras; registra gestiones y corrige las suyas. No elimina clientes o ventas, no modifica productos ni administra accesos.
- Inicialmente, los asesores autorizados comparten la cartera de clientes: sin reparto individual ni jerarquías adicionales.
- No habrá registro público que conceda acceso al CRM.
- Al retirar el acceso, conservar las gestiones y su autoría.

Antes de esta etapa, confirmar si basta identificar a cada asesor por su correo o se necesita también su nombre visible.

**Validación:** invitar a un asesor, entrar con su cuenta, registrar una gestión y comprobar restricciones; retirar su acceso y comprobar que ya no puede consultar el CRM, incluso si tenía sesión abierta.

## 3. Agenda de seguimientos
**Tercera entrega.**

- Lista de pendientes con vistas: vencidos, hoy y próximos.
- Filtros por asesor y cliente; paginación.
- Completar o reprogramar un seguimiento sin borrar la acción original.
- Registrar una nueva gestión desde el pendiente y abrir la ficha del cliente.
- Mantener la estimación de consumo como referencia, sin enviar mensajes automáticamente.

**Validación:** crear un seguimiento, verlo en la agenda, reprogramarlo y completarlo; comprobar que la gestión original permanece en el historial.

## 4. Medir efectividad comercial
**Cuarta entrega, cuando haya registros para medir.**

- Actividad registrada por periodo, canal y asesor.
- Seguimientos pendientes y completados.
- Gestiones vinculadas a ventas y tasa de conversión verificable.
- Mostrar por separado los resultados declarados y las ventas relacionadas realmente registradas.

Para evitar inflar cifras: una venta y su importe se cuentan una sola vez en los totales, aunque tenga varias gestiones relacionadas. Mostrar la participación de cada canal y asesor en esas ventas, sin atribución exclusiva: una misma venta puede aparecer en varios canales, por lo que esos desgloses no se suman. La tasa de gestiones vinculadas a venta se calcula como gestiones con una venta válida relacionada / gestiones registradas del mismo periodo y filtro; excluir ventas canceladas. Es una medida de vinculación registrada, no una prueba de que el canal haya causado la compra.

**Validación:** probar cálculos con casos concretos, incluyendo venta cancelada, venta sin vínculo y varios contactos para la misma venta.

## Detalles técnicos
- Guardar acciones en `client_interactions`, vinculadas a `clients`, con autor UUID, canal, resultado, fecha, notas, seguimiento y vínculo opcional a `orders`.
- Antes de modificar la base de datos, verificar tablas, permisos y políticas reales; aplicar únicamente los cambios necesarios con migraciones de Lovable Cloud.
- Validar que la venta relacionada pertenezca al mismo cliente e impedir autores falsificados. Permitir que varias filas de `client_interactions` referencien la misma venta; no imponer unicidad sobre ese vínculo. Cada gestión tendrá como máximo una venta relacionada en esta versión.
- Para la agenda, separar el estado del seguimiento de la acción histórica; usar una tabla adicional solo si su ciclo de vida lo requiere.
- Mantener roles en `user_roles`; validar invitaciones y cambios de acceso en el servidor. Nunca otorgar permisos mediante datos del navegador.
- Aplicar permisos explícitos, políticas de acceso e índices para cliente, autor y fechas. Consultar solo los campos necesarios y paginar los historiales.
- Registrar las decisiones estructurales y añadir pruebas de las reglas nuevas junto a las pruebas existentes.

## Fuera de este plan
Envíos automáticos, API de WhatsApp, correo comercial automático, Parner, Bold, reparto de cartera, embudos avanzados e inteligencia artificial.

**Siguiente paso:** implementar solo el punto 1 y revisar esa entrega contigo antes de continuar.
