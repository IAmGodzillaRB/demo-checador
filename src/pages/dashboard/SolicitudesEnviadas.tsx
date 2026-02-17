import React, { useEffect, useState } from "react";
import { collection, query, where, getDocs } from "firebase/firestore";
import { dbInventario } from "../../services/firebaseConfig";
import { useAuth } from "../../context/AuthContext";
import {  List, Tag, Spin, message } from "antd";

interface Solicitud {
  id: string;
  articuloId: string;
  articuloNombre: string;
  cantidad: number;
  solicitanteId: string;
  solicitanteNombre: string;
  destinatarioId: string;
  destinatarioNombre: string;
  fechaSolicitud: string;
  estado: "pendiente" | "aceptada" | "rechazada";
  respuestaFecha?: string;
  motivoRechazo?: string;
  notificarSolicitante?: boolean;
}

const SolicitudesEnviadas: React.FC = () => {
  const { user } = useAuth();
  const [solicitudes, setSolicitudes] = useState<Solicitud[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    const fetchSolicitudes = async () => {
      setLoading(true);
      try {
        console.log("🔍 Buscando solicitudes ENVIADAS para usuario:", user.nombre);
        console.log("🔍 UID del usuario:", user.id);
        
        const q = query(
          collection(dbInventario, "solicitudes"),
          where("solicitanteNombre", "==", user.nombre)
        );
        const snapshot = await getDocs(q);
        console.log("📊 Total de documentos encontrados:", snapshot.docs.length);
        
        const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Solicitud));
        console.log("📋 Solicitudes ENVIADAS encontradas:", data);
        
        setSolicitudes(data);
      } catch (error) {
        console.error("❌ Error al cargar solicitudes enviadas:", error);
        message.error("Error al cargar solicitudes enviadas");
      } finally {
        setLoading(false);
      }
    };
    fetchSolicitudes();
  }, [user]);

  return (
    <div className="flex justify-center h-screen bg-gray-100">
      <div className="w-full px-6 py-8 flex flex-col h-full bg-white shadow-lg rounded-lg">
        <h2 className="text-3xl font-semibold mb-6 text-center text-blue-800">Solicitudes enviadas</h2>
        
        {loading ? (
          <div className="flex justify-center items-center h-64">
            <Spin size="large" />
          </div>
        ) : (
          <div className="overflow-x-auto flex flex-col h-full">
            <List
              dataSource={solicitudes}
              renderItem={sol => (
                <List.Item className="border-b border-gray-200 p-4 hover:bg-gray-50 transition-colors">
                  <List.Item.Meta
                    title={`Artículo: ${sol.articuloNombre} (x${sol.cantidad})`}
                    description={`Para: ${sol.destinatarioNombre}`}
                  />
                  <div className="text-gray-600">Fecha: {new Date(sol.fechaSolicitud).toLocaleString()}</div>
                  <Tag color={sol.estado === "pendiente" ? "blue" : sol.estado === "aceptada" ? "green" : "red"}>
                    {sol.estado.toUpperCase()}
                  </Tag>
                  {sol.notificarSolicitante && sol.estado !== "pendiente" && (
                    <span style={{ color: sol.estado === "aceptada" ? "green" : "red", marginLeft: 8 }}>
                      {sol.estado === "aceptada" ? "¡Aprobada!" : `Rechazada${sol.motivoRechazo ? ": " + sol.motivoRechazo : ""}`}
                    </span>
                  )}
                </List.Item>
              )}
            />
          </div>
        )}
      </div>
    </div>
  );
};

export default SolicitudesEnviadas; 