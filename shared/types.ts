// Contrato da mensagem de SMS trafegada pela fila.
export interface SmsMessage {
    id: string;
    phone: string;
    message: string;
    createdAt: string;
  }