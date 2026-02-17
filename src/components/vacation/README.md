# Sistema de Vacaciones - Documentación

## 📋 Descripción General

Este sistema de vacaciones implementa la estructura propuesta con subcolecciones organizadas en Firestore, proporcionando una gestión completa de solicitudes de vacaciones con auditoría, validaciones y reportes.

## 🏗️ Estructura de Base de Datos

### Colección Principal: `users`
```typescript
interface User {
  id: string;
  nombre: string;
  email: string;
  fechaIngreso: Date;
  diasVacacionesDisponibles?: number; // Cache para consultas rápidas
  ultimaActualizacionVacaciones?: Date;
}
```

### Subcolección: `users/{userId}/vacaciones`

#### 1. Documento: `configuracion`
```typescript
interface ConfiguracionVacaciones {
  fechaIngreso: Date;
  diasPersonalizadosPorAño: { [año: number]: number };
  ajustesManuales: {
    diasAjustados: number;
    motivo: string;
    fechaAjuste: Date;
    ajustadoPor: string;
  }[];
  ultimoCalculo: Date;
  notas: string;
}
```

#### 2. Documentos: `solicitud_{timestamp}`
```typescript
interface SolicitudVacaciones {
  id: string;
  empleadoId: string;
  fechaInicio: Date;
  fechaFin: Date;
  diasSolicitados: number;
  diasHabiles: number;
  motivo?: string;
  estado: 'pendiente' | 'aprobada' | 'rechazada' | 'cancelada';
  fechaSolicitud: Date;
  fechaRespuesta?: Date;
  aprobadoPor?: string;
  comentarios?: string;
  periodosAfectados: {
    año: number;
    diasUtilizados: number;
  }[];
  historial: {
    fecha: Date;
    accion: string;
    usuario: string;
    comentario?: string;
  }[];
}
```

#### 3. Documento: `historial`
```typescript
interface HistorialVacaciones {
  periodos: {
    año: number;
    diasCorresponden: number;
    diasTomados: number;
    diasVencidos: number;
    fechaVencimiento: Date;
    solicitudesIds: string[];
  }[];
  resumenActual: {
    totalAcumuladas: number;
    totalTomadas: number;
    totalDisponibles: number;
    totalVencidas: number;
    ultimaActualizacion: Date;
  };
}
```

## 🚀 Componentes Disponibles

### 1. `VacacionesDashboard`
Componente principal que integra todas las funcionalidades:
- Formulario de solicitud
- Lista de solicitudes
- Historial de vacaciones

```tsx
import { VacacionesDashboard } from './components/vacation/VacacionesDashboard';

<VacacionesDashboard userId="user123" />
```

### 2. `SolicitudVacacionesForm`
Formulario para crear nuevas solicitudes de vacaciones:
```tsx
import { SolicitudVacacionesForm } from './components/vacation/SolicitudVacacionesForm';

<SolicitudVacacionesForm 
  userId="user123"
  onSuccess={() => console.log('Solicitud creada')}
  onCancel={() => console.log('Cancelado')}
/>
```

### 3. `ListaSolicitudesVacaciones`
Lista de solicitudes con filtros y detalles:
```tsx
import { ListaSolicitudesVacaciones } from './components/vacation/ListaSolicitudesVacaciones';

<ListaSolicitudesVacaciones 
  userId="user123"
  onSolicitudClick={(solicitud) => console.log(solicitud)}
/>
```

### 4. `HistorialVacaciones`
Visualización del historial completo de vacaciones:
```tsx
import { HistorialVacaciones } from './components/vacation/HistorialVacaciones';

<HistorialVacaciones userId="user123" />
```

### 5. `PanelAprobacionVacaciones`
Panel para jefes y RH para aprobar/rechazar solicitudes:
```tsx
import { PanelAprobacionVacaciones } from './components/vacation/PanelAprobacionVacaciones';

<PanelAprobacionVacaciones 
  userId="jefe123"
  userRole="jefe"
/>
```

## 🎣 Hooks Disponibles

### 1. `useVacaciones`
Hook principal para gestionar vacaciones de un usuario:
```tsx
import { useVacaciones } from './hooks/useVacaciones';

const {
  loading,
  error,
  solicitudes,
  configuracion,
  historial,
  diasDisponibles,
  crearSolicitud,
  procesarSolicitud,
  cancelarSolicitud,
  validarSolicitud
} = useVacaciones(userId);
```

### 2. `useEstadisticasVacaciones`
Hook para estadísticas generales (solo administradores/RH):
```tsx
import { useEstadisticasVacaciones } from './hooks/useVacaciones';

const {
  loading,
  error,
  estadisticas,
  vencimientosProximos
} = useEstadisticasVacaciones();
```

### 3. `useSolicitudesPendientes`
Hook para solicitudes pendientes (jefes/RH):
```tsx
import { useSolicitudesPendientes } from './hooks/useVacaciones';

const {
  loading,
  error,
  solicitudesPendientes
} = useSolicitudesPendientes();
```

## 🔧 Servicios

### `VacationService`
Servicio singleton para todas las operaciones de vacaciones:
```tsx
import { vacationService } from './services/vacationService';

// Configuración
await vacationService.getConfiguracionVacaciones(userId);
await vacationService.setConfiguracionVacaciones(userId, config);

// Solicitudes
await vacationService.crearSolicitudVacaciones(solicitud);
await vacationService.procesarSolicitudVacaciones(userId, solicitudId, 'aprobada', aprobadoPor);

// Cálculos
const diasDisponibles = await vacationService.calcularVacacionesDisponibles(userId);
const validacion = await vacationService.validarSolicitudVacaciones(userId, fechaInicio, fechaFin);
```

## 📊 Funcionalidades Implementadas

### ✅ Completadas
- [x] Estructura de base de datos con subcolecciones
- [x] Formulario de solicitud de vacaciones
- [x] Validaciones automáticas (días disponibles, solapamientos)
- [x] Lista de solicitudes con filtros
- [x] Historial de vacaciones con visualización
- [x] Panel de aprobación para jefes/RH
- [x] Cálculo automático de días hábiles
- [x] Auditoría completa con historial
- [x] Hooks personalizados para React
- [x] Servicio singleton para operaciones

### 🔄 Pendientes de Implementación
- [ ] Integración con sistema de notificaciones
- [ ] Reportes automáticos y estadísticas
- [ ] Calendario visual de ausencias
- [ ] Integración con festivos nacionales
- [ ] Migración de datos existentes
- [ ] Funciones de Cloud Functions para automatizaciones

## 🎯 Flujo de Uso

### Para Empleados:
1. **Solicitar Vacaciones**: Usar `SolicitudVacacionesForm`
2. **Ver Solicitudes**: Usar `ListaSolicitudesVacaciones`
3. **Consultar Historial**: Usar `HistorialVacaciones`

### Para Jefes/RH:
1. **Aprobar Solicitudes**: Usar `PanelAprobacionVacaciones`
2. **Ver Estadísticas**: Usar `useEstadisticasVacaciones`
3. **Gestionar Configuraciones**: Usar métodos del servicio

## 🔒 Permisos y Roles

- **Usuario**: Puede solicitar y ver sus propias vacaciones
- **Jefe**: Puede aprobar solicitudes de su equipo
- **RH**: Puede gestionar todas las solicitudes y configuraciones
- **Administrador**: Acceso completo al sistema

## 🚨 Consideraciones Importantes

1. **Inicialización**: Los usuarios nuevos necesitan configuración inicial de vacaciones
2. **Validaciones**: El sistema valida automáticamente días disponibles y solapamientos
3. **Auditoría**: Todas las acciones quedan registradas en el historial
4. **Performance**: Los datos de resumen se cachean en el documento principal
5. **Escalabilidad**: La estructura de subcolecciones permite escalar sin problemas

## 📝 Ejemplo de Uso Completo

```tsx
import React from 'react';
import { VacacionesDashboard } from './components/vacation/VacacionesDashboard';

const App = () => {
  const userId = "user123"; // Obtener del contexto de autenticación
  
  return (
    <div className="App">
      <VacacionesDashboard userId={userId} />
    </div>
  );
};
```

## 🔧 Configuración Inicial

Para un nuevo usuario, es necesario inicializar su configuración:

```tsx
import { vacationService } from './services/vacationService';

// Inicializar configuración para nuevo usuario
await vacationService.inicializarConfiguracionVacaciones(
  userId, 
  new Date('2023-01-15') // Fecha de ingreso
);
```

¡El sistema está listo para usar! 🎉

