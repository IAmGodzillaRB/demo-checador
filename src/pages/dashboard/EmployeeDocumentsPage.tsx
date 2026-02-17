import React, { useEffect, useMemo, useState } from 'react';
import {
  Button,
  Card,
  Col,
  Divider,
  List,
  notification,
  Progress,
  Row,
  Space,
  Tabs,
  Tag,
  Typography,
  Upload,
} from 'antd';
import { ArrowLeftOutlined, DownloadOutlined, UploadOutlined } from '@ant-design/icons';
import { useNavigate, useParams } from 'react-router-dom';
import { ref, uploadBytes, getDownloadURL, deleteObject } from 'firebase/storage';
import { addDoc, collection, deleteDoc, doc, getDoc, getDocs } from 'firebase/firestore';
import { db, storage } from '../../services/firebaseConfig';
import UserAvatar from '../../components/cards/UserAvatar';

const { Title, Text } = Typography;

type EmployeeDoc = {
  id: string;
  nombre: string;
  url: string;
  fechaSubida?: string;
  tipo?: string;
  categoria?: string;
};

const DOCUMENT_CATEGORIES: {
  id: 'personal' | 'laboral' | 'capacitacion' | 'interna';
  label: string;
  types: { id: string; label: string; allowMultiple?: boolean }[];
}[] = [
  {
    id: 'personal',
    label: 'Documentación personal',
    types: [
      { id: 'cv', label: 'CV' },
      { id: 'acta_nacimiento', label: 'Acta de nacimiento' },
      { id: 'ine', label: 'INE' },
      { id: 'comprobante_estudios', label: 'Comprobante de estudios' },
      { id: 'comprobante_domicilio', label: 'Comprobante de domicilio' },
      { id: 'curp', label: 'CURP' },
      { id: 'rfc', label: 'RFC' },
      { id: 'nss', label: 'NSS' },
      { id: 'cuenta_bancaria', label: 'Cuenta bancaria' },
      { id: 'cartas_recomendacion_laborales', label: 'Cartas de recomendación / laborales' },
    ],
  },
  {
    id: 'laboral',
    label: 'Documentación laboral',
    types: [
      { id: 'alta_imss', label: 'Alta IMSS (si aplica)' },
      { id: 'carnet_seguro_social', label: 'Carnet del seguro social' },
      { id: 'ficha_informacion', label: 'Ficha de información' },
      { id: 'reglamento_interno', label: 'Reglamento interno' },
      { id: 'incapacidades', label: 'Incapacidades', allowMultiple: true },
    ],
  },
  {
    id: 'capacitacion',
    label: 'Documentación de capacitación',
    types: [{ id: 'constancia_capacitacion', label: 'Constancia de capacitación', allowMultiple: true }],
  },
  {
    id: 'interna',
    label: 'Documentación interna',
    types: [{ id: 'actas_cartas_administrativas', label: 'Actas / cartas administrativas', allowMultiple: true }],
  },
];

const getStoragePathFromDownloadUrl = (url: string): string | null => {
  try {
    const u = new URL(url);
    const match = u.pathname.match(/\/o\/(.+)$/);
    if (!match?.[1]) return null;
    return decodeURIComponent(match[1]);
  } catch {
    return null;
  }
};

const getDocTypeMeta = (tipo: string) => {
  for (const category of DOCUMENT_CATEGORIES) {
    const docType = category.types.find((t) => t.id === tipo);
    if (docType) return { category, docType };
  }
  return null;
};

const EmployeeDocumentsPage: React.FC = () => {
  const { id: userId } = useParams();
  const navigate = useNavigate();

  const [employee, setEmployee] = useState<any | null>(null);
  const [docs, setDocs] = useState<EmployeeDoc[]>([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);

  const loadEmployee = async (uid: string) => {
    const snap = await getDoc(doc(db, 'usuarios', uid));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as any) };
  };

  const loadDocs = async (uid: string) => {
    const docsRef = collection(db, 'usuarios', uid, 'documentosLaborales');
    const snapshot = await getDocs(docsRef);
    const list = snapshot.docs.map((d) => {
      const data = d.data() as any;
      return {
        id: d.id,
        nombre: data.nombre ?? 'Documento',
        url: data.url as string,
        fechaSubida: data.fechaSubida as string | undefined,
        tipo: data.tipo as string | undefined,
        categoria: data.categoria as string | undefined,
      } as EmployeeDoc;
    });
    setDocs(list);
  };

  useEffect(() => {
    if (!userId) return;
    (async () => {
      try {
        setLoading(true);
        const [emp] = await Promise.all([loadEmployee(userId)]);
        setEmployee(emp);
        await loadDocs(userId);
      } catch (e) {
        notification.error({
          message: 'Error al cargar',
          description: 'No se pudo cargar la información del colaborador o sus documentos.',
        });
      } finally {
        setLoading(false);
      }
    })();
  }, [userId]);

  const completion = useMemo(() => {
    const singles = DOCUMENT_CATEGORIES.flatMap((c) => c.types).filter((t) => t.allowMultiple !== true);
    const total = singles.length;
    const loaded = singles.filter((t) => docs.some((d) => (d.tipo || null) === t.id)).length;
    return { total, loaded, percent: total > 0 ? Math.round((loaded / total) * 100) : 0 };
  }, [docs]);

  const handleDelete = async (item: EmployeeDoc) => {
    if (!userId) return;
    try {
      await deleteDoc(doc(db, 'usuarios', userId, 'documentosLaborales', item.id));
      try {
        const storagePath = getStoragePathFromDownloadUrl(item.url);
        if (storagePath) {
          await deleteObject(ref(storage, storagePath));
        }
      } catch {
        // noop
      }
      await loadDocs(userId);
      notification.success({ message: 'Documento eliminado' });
    } catch {
      notification.error({ message: 'Error al eliminar', description: 'No se pudo eliminar el documento.' });
    }
  };

  const handleUpload = async (file: File, tipo: string) => {
    if (!userId) return false;

    const meta = getDocTypeMeta(tipo);
    const allowMultiple = meta?.docType.allowMultiple === true;

    try {
      setUploading(true);

      if (!allowMultiple) {
        const existentes = docs.filter((d) => (d.tipo || null) === tipo);
        for (const existente of existentes) {
          try {
            await deleteDoc(doc(db, 'usuarios', userId, 'documentosLaborales', existente.id));
          } catch {
            // noop
          }
          try {
            const storagePath = getStoragePathFromDownloadUrl(existente.url);
            if (storagePath) await deleteObject(ref(storage, storagePath));
          } catch {
            // noop
          }
        }
      }

      const filename = `doc_${Date.now()}_${file.name}`;
      const storageRef = ref(storage, `empleados/${userId}/documentos/${filename}`);
      const snapshot = await uploadBytes(storageRef, file, { contentType: file.type });
      const url = await getDownloadURL(snapshot.ref);

      await addDoc(collection(db, 'usuarios', userId, 'documentosLaborales'), {
        nombre: file.name,
        url,
        fechaSubida: new Date().toISOString(),
        tipo,
        categoria: meta?.category.id ?? null,
      });

      await loadDocs(userId);
      notification.success({ message: 'Documento subido' });
    } catch (e) {
      notification.error({ message: 'Error al subir', description: 'No se pudo subir el documento.' });
    } finally {
      setUploading(false);
    }

    return false;
  };

  if (!userId) {
    return (
      <div className="min-h-screen bg-gray-50 p-6">
        <Card>
          <Title level={4}>Colaborador no encontrado</Title>
          <Button onClick={() => navigate(-1)} icon={<ArrowLeftOutlined />}>
            Volver
          </Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 p-4 md:p-6">
      <div className="max-w-6xl mx-auto">
        <div className="flex items-center justify-between mb-4">
          <Space>
            <Button icon={<ArrowLeftOutlined />} onClick={() => navigate(-1)}>
              Volver
            </Button>
            <div className="flex items-center gap-3">
              <UserAvatar photoUrl={employee?.photoUrl} nombre={employee?.nombre || ''} size={44} />
              <div className="leading-tight">
                <div className="font-semibold text-gray-900">{employee?.nombre || 'Colaborador'}</div>
                <div className="text-xs text-gray-500">{employee?.email || ''}</div>
              </div>
            </div>
          </Space>
        </div>

        <Row gutter={[16, 16]} className="mb-4">
          <Col xs={24} md={12}>
            <Card loading={loading}>
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm text-gray-600">Documentación completa</div>
                  <div className="text-lg font-semibold">{completion.loaded}/{completion.total}</div>
                </div>
                <Progress type="circle" percent={completion.percent} width={70} />
              </div>
              <div className="mt-3 text-xs text-gray-500">
                La barra considera los documentos de carga única (los de múltiples no afectan el porcentaje).
              </div>
            </Card>
          </Col>
          <Col xs={24} md={12}>
            <Card loading={loading}>
              <div className="text-sm text-gray-600">Estado</div>
              <div className="mt-2 flex flex-wrap gap-2">
                <Tag color="blue">Storage: empleados/{userId}/documentos</Tag>
                <Tag color="purple">Firestore: usuarios/{userId}/documentosLaborales</Tag>
              </div>
            </Card>
          </Col>
        </Row>

        <Card loading={loading}>
          <Tabs
            defaultActiveKey="personal"
            items={DOCUMENT_CATEGORIES.map((category) => {
              return {
                key: category.id,
                label: category.label,
                children: (
                  <Row gutter={[16, 16]}>
                    {category.types.map((docType) => {
                      const docsPorTipo = docs.filter((d) => (d.tipo || null) === docType.id);
                      const isMultiple = docType.allowMultiple === true;
                      const hasAny = docsPorTipo.length > 0;

                      return (
                        <Col key={docType.id} xs={24} md={12}>
                          <Card
                            size="small"
                            title={
                              <div className="flex items-center justify-between">
                                <span>{docType.label}</span>
                                <Tag color={hasAny ? 'green' : 'default'}>{hasAny ? 'Cargado' : 'Pendiente'}</Tag>
                              </div>
                            }
                          >
                            <div className="flex items-center justify-between gap-2 mb-3">
                              <Text type="secondary" className="text-xs">
                                {isMultiple
                                  ? 'Puedes subir varios documentos.'
                                  : (hasAny ? 'Si subes otro archivo, se reemplazará el actual.' : 'Sube el archivo correspondiente.')}
                              </Text>
                              <Upload
                                accept=".pdf,.jpg,.jpeg,.png,.doc,.docx"
                                showUploadList={false}
                                beforeUpload={(file) => handleUpload(file as File, docType.id)}
                                disabled={uploading}
                              >
                                <Button
                                  type={hasAny && !isMultiple ? 'default' : 'primary'}
                                  size="small"
                                  icon={<UploadOutlined />}
                                  loading={uploading}
                                >
                                  {isMultiple ? 'Subir' : (hasAny ? 'Reemplazar' : 'Subir')}
                                </Button>
                              </Upload>
                            </div>

                            <Divider className="my-2" />

                            <List
                              size="small"
                              bordered
                              dataSource={docsPorTipo}
                              locale={{ emptyText: 'Sin documentos cargados' }}
                              renderItem={(item) => (
                                <List.Item
                                  actions={[
                                    <Button
                                      key="download"
                                      size="small"
                                      icon={<DownloadOutlined />}
                                      onClick={() => window.open(item.url, '_blank')}
                                    >
                                      Descargar
                                    </Button>,
                                    <Button
                                      key="delete"
                                      danger
                                      size="small"
                                      onClick={() => handleDelete(item)}
                                    >
                                      Eliminar
                                    </Button>,
                                  ]}
                                >
                                  <div className="flex flex-col text-xs min-w-0">
                                    <a href={item.url} target="_blank" rel="noreferrer" className="font-medium truncate">
                                      {item.nombre}
                                    </a>
                                    {item.fechaSubida && (
                                      <span className="text-gray-500">Subido: {new Date(item.fechaSubida).toLocaleString()}</span>
                                    )}
                                  </div>
                                </List.Item>
                              )}
                            />
                          </Card>
                        </Col>
                      );
                    })}
                  </Row>
                ),
              };
            })}
          />
        </Card>
      </div>
    </div>
  );
};

export default EmployeeDocumentsPage;
