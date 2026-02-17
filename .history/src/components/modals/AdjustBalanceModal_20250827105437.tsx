// src/components/modals/AdjustBalanceModal.tsx
import React from 'react';
import { Modal, Form, InputNumber, Button, Alert, notification, Input } from 'antd';
import { EditOutlined, InfoCircleOutlined } from '@ant-design/icons';
import { VacationBalance, AjusteSaldo } from '../../types/Vacaciones';

const { TextArea } = Input;

interface AdjustBalanceModalProps {
  visible: boolean;
  balance: VacationBalance | null;
  onClose: () => void;
  onSuccess: (ajuste: AjusteSaldo) => Promise<void>;
  userName?: string;
}

const AdjustBalanceModal: React.FC<AdjustBalanceModalProps> = ({
  visible,
  balance,
  onClose,
  onSuccess,
  userName
}) => {
  const [form] = Form.useForm();
  const [loading, setLoading] = React.useState(false);

  React.useEffect(() => {
    if (balance && visible) {
      form.setFieldsValue({
        nuevoSaldo: balance.diasDisponibles,
        motivo: ''
      });
    }
  }, [balance, visible, form]);

  const handleSubmit = async (values: AjusteSaldo) => {
    if (!balance) return;

    setLoading(true);
    try {
      await onSuccess(values);
      onClose();
      form.resetFields();
    } catch (error) {
      console.error('Error adjusting balance:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleCancel = () => {
    form.resetFields();
    onClose();
  };

  if (!balance) return null;

  const diferencia = form.getFieldValue('nuevoSaldo') - balance.diasDisponibles;

  return (
    <Modal
      title={
        <span>
          <EditOutlined /> Ajustar Saldo de Vacaciones - {userName}
        </span>
      }
      open={visible}
      onCancel={handleCancel}
      footer={null}
      width={600}
      destroyOnClose
    >
      <Form form={form} onFinish={handleSubmit} layout="vertical">
        <Alert
          message="Información del Balance Actual"
          description={
            <div className="mt-2 space-y-2">
              <div>
                <span className="font-medium">Período:</span> Año {balance.year}
              </div>
              <div>
                <span className="font-medium">Días que corresponden:</span> {balance.diasCorresponden} días
              </div>
              <div>
                <span className="font-medium">Días disponibles actuales:</span> {balance.diasDisponibles} días
              </div>
              <div>
                <span className="font-medium">Días tomados:</span> {balance.diasTomados} días
              </div>
              {balance.ajusteManual && (
                <div>
                  <span className="font-medium">Ajuste previo:</span> {balance.ajusteManual > 0 ? '+' : ''}{balance.ajusteManual} días
                  {balance.motivoAjuste && <div className="text-sm text-gray-600 ml-2">"{balance.motivoAjuste}"</div>}
                </div>
              )}
            </div>
          }
          type="info"
          showIcon
          className="mb-4"
        />

        <Form.Item
          name="nuevoSaldo"
          label="Nuevo Saldo de Días Disponibles"
          rules={[
            { required: true, message: 'Ingresa el nuevo saldo' },
            { type: 'number', min: 0, max: 100, message: 'El saldo debe estar entre 0 y 100 días' }
          ]}
        >
          <InputNumber
            min={0}
            max={100}
            style={{ width: '100%' }}
            placeholder="Número de días disponibles"
            onChange={() => {
              // Forzar re-render para mostrar la diferencia
              form.validateFields(['nuevoSaldo']);
            }}
          />
        </Form.Item>

        {diferencia !== 0 && !isNaN(diferencia) && (
          <Alert
            message={
              diferencia > 0 
                ? `Se agregarán ${diferencia} días al saldo actual` 
                : `Se descontarán ${Math.abs(diferencia)} días del saldo actual`
            }
            type={diferencia > 0 ? 'success' : 'warning'}
            showIcon
            className="mb-4"
          />
        )}

        <Form.Item
          name="motivo"
          label="Motivo del Ajuste"
          rules={[
            { required: true, message: 'Explica el motivo del ajuste' },
            { min: 10, message: 'El motivo debe tener al menos 10 caracteres' }
          ]}
        >
          <TextArea
            rows={3}
            placeholder="Ej: Corrección por vacaciones tomadas antes del sistema, ajuste por política especial, etc."
            maxLength={500}
            showCount
          />
        </Form.Item>

        <div className="flex justify-end space-x-2 mt-6">
          <Button onClick={handleCancel} disabled={loading}>
            Cancelar
          </Button>
          <Button
            type="primary"
            htmlType="submit"
            loading={loading}
            disabled={!balance}
          >
            Ajustar Saldo
          </Button>
        </div>
      </Form>
    </Modal>
  );
};

export default AdjustBalanceModal;