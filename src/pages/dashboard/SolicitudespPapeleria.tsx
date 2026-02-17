import React, { useEffect, useState } from "react";
import { collection, query, where, updateDoc, doc, addDoc, Timestamp, onSnapshot } from "firebase/firestore";
import {  dbInventario } from "../../services/firebaseConfig";
import { getDoc } from "firebase/firestore";
import { Button, message, Spin, Modal, Input } from "antd";

// Ajusta este hook según tu lógica de autenticación
import { useAuth } from "../../context/AuthContext";

interface Solicitud {
  id: string;
  articuloId: string;
  articuloNombre: string;
  cantidad: number;
  solicitanteId: string;
  solicitanteNombre: string;
  fechaSolicitud: string;
  estado: "pendiente" | "aceptada" | "rechazada";
  respuestaFecha?: string;
  motivoRechazo?: string;
  productoId?: string; // Nuevo campo para compatibilidad
  ubicacionNombre?: string; // Ubicación de destino
  areaNombre?: string; // Área de destino
  descripcion?: string; // Nuevo campo para la descripción
}

interface SolicitudesProps {
  titulo?: string;
}

const Solicitudes: React.FC<SolicitudesProps> = ({ titulo }) => {
  const { user } = useAuth(); // Debes tener el UID aquí
  const [solicitudes, setSolicitudes] = useState<Solicitud[]>([]);
  const [loading, setLoading] = useState(true);
  const [rejectModal, setRejectModal] = useState<{ open: boolean; solicitud?: Solicitud }>({ open: false });
  const [motivoRechazo, setMotivoRechazo] = useState("");
  const [filtro, setFiltro] = useState<'pendientes' | 'atendidas'>('pendientes');
  const [solicitudesConDescripcion, setSolicitudesConDescripcion] = useState<Solicitud[]>([]);

  // Cuando cambian las solicitudes, obtener la descripción de cada producto
  useEffect(() => {
    const fetchDescripciones = async () => {
      if (!solicitudes.length) {
        setSolicitudesConDescripcion([]);
        return;
      }
      const productosCache: Record<string, any> = {};
      const nuevasSolicitudes = await Promise.all(solicitudes.map(async (sol) => {
        const productoId = sol.productoId || sol.articuloId;
        if (!productoId) return sol;
        if (!productosCache[productoId]) {
          try {
            const ref = doc(dbInventario, "productsInsumos", productoId);
            const snap = await getDoc(ref);
            productosCache[productoId] = snap.exists() ? snap.data() : null;
          } catch {
            productosCache[productoId] = null;
          }
        }
        return {
          ...sol,
          descripcion: productosCache[productoId]?.descripcion || "",
        };
      }));
      setSolicitudesConDescripcion(nuevasSolicitudes);
    };
    fetchDescripciones();
  }, [solicitudes]);

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    const q = query(
      collection(dbInventario, "solicitudes"),
      where("solicitanteId", "==", user.id)
    );
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Solicitud));
      setSolicitudes(prevSolicitudes => {
        // Detectar cambios de estado para mostrar notificación interna
        data.forEach(newSol => {
          const oldSol = prevSolicitudes.find(s => s.id === newSol.id);
          if (oldSol && oldSol.estado !== newSol.estado && newSol.estado !== "pendiente") {
            message.info(`Tu solicitud de "${newSol.articuloNombre}" fue ${newSol.estado === "aceptada" ? "aprobada" : "rechazada"}${newSol.motivoRechazo ? ": " + newSol.motivoRechazo : ""}`);
          }
        });
        return data;
      });
      setLoading(false);
    });
    return () => unsubscribe();
  }, [user]);

  // Filtrar solicitudes según el tab seleccionado
  const solicitudesFiltradas = filtro === 'pendientes'
    ? solicitudesConDescripcion.filter(s => s.estado === 'pendiente')
    : solicitudesConDescripcion.filter(s => s.estado === 'aceptada' || s.estado === 'rechazada');

  const responderSolicitud = async (id: string, estado: "aceptada" | "rechazada", solicitud?: Solicitud, motivo?: string) => {
    if ((estado === "aceptada" || estado === "rechazada") && solicitud) {
      try {
        // Compatibilidad: productoId o articuloId
        const productoId = solicitud.productoId || solicitud.articuloId;
        if (!productoId) {
          message.error("No se encontró el ID del producto en la solicitud.");
          return;
        }
        const productoRef = doc(dbInventario, "productsInsumos", productoId);
        const productoSnap = await getDoc(productoRef);
        if (!productoSnap.exists()) {
          console.error("❌ El producto no existe en la base de datos de inventario");
          message.error("El producto ya no existe.");
          return;
        }
        const producto = productoSnap.data();
        const apartadas = producto.piezasApartadas || 0;
        const disponibles = producto.piezas || 0;
        const cantidad = solicitud.cantidad;
        if (estado === "aceptada") {
          // Solo descontar de las apartadas
          if (apartadas < cantidad) {
            message.error("No hay suficientes piezas apartadas para aprobar la solicitud.");
            return;
          }
          await updateDoc(productoRef, {
            piezasApartadas: apartadas - cantidad,
            fechaUltimaActualizacion: new Date().toLocaleDateString("es-MX"),
          });
        } else if (estado === "rechazada") {
          // Devolver las apartadas a las disponibles
          if (apartadas < cantidad) {
            message.error("No hay suficientes piezas apartadas para rechazar la solicitud.");
            return;
          }
          await updateDoc(productoRef, {
            piezas: disponibles + cantidad,
            piezasApartadas: apartadas - cantidad,
            fechaUltimaActualizacion: new Date().toLocaleDateString("es-MX"),
          });
        }
        // Registrar el retiro solo si es aceptada
        if (estado === "aceptada") {
          try {
            // Determinar el colaborador correcto
            const collaboratorId = solicitud.solicitanteId; // El solicitante es el destinatario
            if (!collaboratorId) {
              message.error("No se encontró el ID del colaborador para el retiro.");
              return;
            }
            const retirosCollection = collection(dbInventario, "retiros");
            await addDoc(retirosCollection, {
              productId: productoId,
              quantity: cantidad,
              collaboratorId,
              details: {
                originUbicacion: producto.ubicacion || "N/A",
                originArea: producto.area || "Sin Área",
                destinationUbicacion: solicitud.ubicacionNombre || "N/A",
                destinationArea: solicitud.areaNombre || "Sin Área",
                solicitudId: id,
                aprobadoPor: user?.nombre || "Usuario",
                fechaAprobacion: new Date().toISOString(),
              },
              fecha: new Date().toLocaleDateString("es-MX"),
              tipo: "retiro",
              timestamp: Timestamp.fromDate(new Date()),
            });
            console.log("✅ Retiro registrado exitosamente");
          } catch (error) {
            console.error("❌ Error al registrar retiro:", error);
          }
        }
        // Registrar el rechazo en retiros
        if (estado === "rechazada") {
          try {
            // Determinar el colaborador correcto
            const collaboratorId = solicitud.solicitanteId; // El solicitante es el destinatario
            if (!collaboratorId) {
              message.error("No se encontró el ID del colaborador para el retiro.");
              return;
            }
            const retirosCollection = collection(dbInventario, "retiros");
            await addDoc(retirosCollection, {
              productId: productoId,
              quantity: cantidad,
              collaboratorId,
              details: {
                originUbicacion: producto.ubicacion || "N/A",
                originArea: producto.area || "Sin Área",
                destinationUbicacion: solicitud.ubicacionNombre || "N/A",
                destinationArea: solicitud.areaNombre || "Sin Área",
                solicitudId: id,
                aprobadoPor: user?.nombre || "Usuario",
                fechaAprobacion: new Date().toISOString(),
                motivoRechazo: motivo || '',
              },
              fecha: new Date().toLocaleDateString("es-MX"),
              tipo: "rechazo",
              timestamp: Timestamp.fromDate(new Date()),
            });
            console.log("✅ Rechazo registrado en retiros");
          } catch (error) {
            console.error("❌ Error al registrar rechazo en retiros:", error);
          }
        }
        message.success('Completado', 2);
      } catch (error) {
        console.error("❌ Error al procesar solicitud:", error);
        message.error("Error al procesar solicitud: " + (error as Error).message);
        return;
      }
    }
    try {
      console.log("🔄 Intentando actualizar solicitud:", id);
      console.log("🔄 Estado:", estado);
      console.log("🔄 Base de datos:", "db");
      
      const updateData: any = {
        estado,
        respuestaFecha: new Date().toISOString(),
        notificarSolicitante: true,
      };
      
      // Solo agregar motivoRechazo si existe
      if (motivo && motivo.trim()) {
        updateData.motivoRechazo = motivo;
      }
      
      await updateDoc(doc(dbInventario, "solicitudes", id), updateData);
      
      console.log("✅ Solicitud actualizada exitosamente");
      
      setSolicitudes(prev =>
        prev.map(s => (s.id === id ? { ...s, estado, respuestaFecha: new Date().toISOString(), motivoRechazo: motivo || undefined } : s))
      );
      message.success(`Solicitud ${estado === "aceptada" ? "aceptada" : "rechazada"}`);
    } catch (error) {
      console.error("❌ Error detallado al actualizar solicitud:", error);
      console.error("❌ Mensaje de error:", (error as Error).message);
      console.error("❌ Código de error:", (error as any).code);
      message.error("Error al actualizar solicitud");
    }
  };

  return (
    <div className="min-h-screen bg-gray-100 p-2 sm:p-4">
      <div className="max-w-4xl mx-auto bg-white shadow-lg rounded-lg overflow-hidden">
        {/* Tabs tipo óvalo para filtrar */}
        <div className="flex justify-center gap-2 py-4 bg-gray-50">
          <button
            className={`px-6 py-2 rounded-full font-semibold text-sm shadow-sm border transition-all duration-150 ${filtro === 'pendientes' ? 'bg-yellow-400 text-yellow-900 border-yellow-400' : 'bg-white text-gray-600 border-gray-300'}`}
            onClick={() => setFiltro('pendientes')}
          >
            Pendientes
          </button>
          <button
            className={`px-6 py-2 rounded-full font-semibold text-sm shadow-sm border transition-all duration-150 ${filtro === 'atendidas' ? 'bg-green-400 text-green-900 border-green-400' : 'bg-white text-gray-600 border-gray-300'}`}
            onClick={() => setFiltro('atendidas')}
          >
            Atendidas
          </button>
        </div>
        {/* Header Responsive */}
        <div className="p-4 sm:p-6 border-b border-gray-200">
          <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4">
            <div className="flex-1">
              <h2 className="text-xl sm:text-2xl md:text-3xl font-semibold text-blue-800 leading-tight">
                {titulo || 'Solicitudes recibidas'}
              </h2>
              {solicitudesFiltradas.length > 0 && (
                <div className="flex justify-center w-full">
                  <div className="mx-auto mt-2 mb-1 px-3 py-1 rounded-full bg-blue-100 text-blue-800 text-xs sm:text-sm font-semibold shadow border border-blue-200" style={{ minWidth: 60, textAlign: 'center', letterSpacing: 1 }}>
                    {solicitudesFiltradas.length} {filtro === 'pendientes' ? 'pendiente' : 'atendida'}{solicitudesFiltradas.length === 1 ? '' : 's'}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
        
        {loading ? (
          <div className="flex justify-center items-center py-20">
            <Spin size="large" />
          </div>
        ) : (
          <>
            <Modal
              open={rejectModal.open}
              onCancel={() => setRejectModal({ open: false })}
              onOk={async () => {
                if (!motivoRechazo.trim()) {
                  message.error("Debes escribir un motivo de rechazo.");
                  return;
                }
                if (rejectModal.solicitud) {
                  await responderSolicitud(rejectModal.solicitud.id, "rechazada", rejectModal.solicitud, motivoRechazo);
                  setMotivoRechazo("");
                  setRejectModal({ open: false });
                }
              }}
              title="Motivo de rechazo"
              okText="Rechazar"
              cancelText="Cancelar"
              width="90%"
              style={{ maxWidth: '500px' }}
            >
              <Input.TextArea
                value={motivoRechazo}
                onChange={e => setMotivoRechazo(e.target.value)}
                placeholder="Escribe el motivo del rechazo"
                rows={4}
              />
            </Modal>
            
            <div className="p-4 sm:p-6">
              {solicitudesFiltradas.length === 0 ? (
                <div className="text-center py-12">
                  <div className="text-gray-400 text-6xl mb-4">📋</div>
                  <h3 className="text-lg font-medium text-gray-600 mb-2">No hay solicitudes pendientes</h3>
                  <p className="text-gray-500 text-sm">Cuando recibas solicitudes, aparecerán aquí</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {Array.isArray(solicitudesFiltradas) && solicitudesFiltradas.map(sol => (
                    <div key={sol.id} className="bg-white border border-gray-200 rounded-lg p-4 sm:p-6 shadow-sm hover:shadow-md transition-shadow">
                      {/* Header de la solicitud */}
                      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-3 mb-4">
                        <div className="flex-1 flex items-center gap-3">
                          {/* Óvalo de estado */}
                          {sol.estado === "pendiente" && (
                            <span className="inline-flex items-center px-3 py-1 rounded-full bg-yellow-100 text-yellow-800 font-semibold text-xs shadow-sm border border-yellow-200">
                              <span className="mr-1">⏳</span>Pendiente
                            </span>
                          )}
                          {sol.estado === "aceptada" && (
                            <span className="inline-flex items-center px-3 py-1 rounded-full bg-green-100 text-green-800 font-semibold text-xs shadow-sm border border-green-200">
                              <span className="mr-1">✅</span>Aceptada
                            </span>
                          )}
                          {sol.estado === "rechazada" && (
                            <span className="inline-flex items-center px-3 py-1 rounded-full bg-red-100 text-red-800 font-semibold text-xs shadow-sm border border-red-200">
                              <span className="mr-1">❌</span>Rechazada
                            </span>
                          )}
                          <div>
                            <h3 className="text-lg font-semibold text-gray-800 mb-0">
                              📦 {sol.articuloNombre}
                            </h3>
                            {sol.descripcion && (
                              <div className="text-gray-500 text-xs font-normal mt-0.5">
                                {sol.descripcion}
                              </div>
                            )}
                          </div>
                        </div>
                        
                        {/* Estado y acciones mejorados para móvil */}
                        <div className="flex w-full justify-center">
                          <div className="flex flex-row gap-3 w-full max-w-xs rounded-full bg-gray-50 border border-gray-200 shadow-md p-2 items-center justify-center">
                            {sol.estado === "pendiente" ? (
                              <>
                                <Button 
                                  type="primary" 
                                  size="large"
                                  block
                                  style={{ minWidth: 0, flex: 1, fontSize: 16, fontWeight: 600, borderRadius: 999 }}
                                  onClick={() => responderSolicitud(sol.id, "aceptada", sol)}
                                  className="rounded-full shadow-sm"
                                >
                                  ✅ Aceptar
                                </Button>
                                <Button 
                                  danger 
                                  size="large"
                                  block
                                  style={{ minWidth: 0, flex: 1, fontSize: 16, fontWeight: 600, borderRadius: 999 }}
                                  onClick={() => setRejectModal({ open: true, solicitud: sol })}
                                  className="rounded-full shadow-sm"
                                >
                                  ❌ Rechazar
                                </Button>
                              </>
                            ) : (
                              <div className={`flex-1 text-center py-2 rounded-full font-semibold text-white ${sol.estado === "aceptada" ? "bg-green-500" : "bg-red-500"}`}>
                                {sol.estado === "aceptada" ? "✅ Aceptada" : "❌ Rechazada"}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                      
                      {/* Información detallada */}
                      <div className="space-y-2 text-sm">
                        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                          <span className="text-gray-500 font-medium">📅 Fecha:</span>
                          <span className="text-gray-700">
                            {new Date(sol.fechaSolicitud).toLocaleString('es-MX', {
                              year: 'numeric',
                              month: 'short',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit'
                            })}
                          </span>
                        </div>
                        
                        {sol.estado === "rechazada" && sol.motivoRechazo && (
                          <div className="mt-3 p-3 bg-red-50 border border-red-200 rounded-lg">
                            <div className="flex items-start gap-2">
                              <span className="text-red-500 text-lg">⚠️</span>
                              <div className="flex-1">
                                <div className="font-medium text-red-800 text-sm mb-1">Motivo de rechazo:</div>
                                <div className="text-red-700 text-sm">{sol.motivoRechazo}</div>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
            {/* Botón aceptar todas, solo si hay pendientes y filtro activo es 'pendientes' */}
            {filtro === 'pendientes' && solicitudesFiltradas.some(s => s.estado === 'pendiente') && (
              <div className="flex justify-center mt-4 mb-6">
                <Button
                  type="primary"
                  size="large"
                  style={{ borderRadius: 999, fontWeight: 600, fontSize: 16, padding: '10px 32px', boxShadow: '0 2px 8px #dbeafe' }}
                  icon={<span style={{ fontSize: 20, marginRight: 8 }}>✅</span>}
                  onClick={async () => {
                    for (const sol of solicitudesFiltradas.filter(s => s.estado === 'pendiente')) {
                      await responderSolicitud(sol.id, 'aceptada', sol);
                    }
                    message.success('Solicitudes completadas', 2);
                  }}
                >
                  Aceptar todas
                </Button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default Solicitudes; 