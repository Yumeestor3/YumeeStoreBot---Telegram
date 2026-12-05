import QRCode from 'qrcode';

export async function generateQrisDataUrl(payload: string, reference: string, amount: number): Promise<string> {
  const qrContent = `${payload}|REF:${reference}|AMT:${Math.round(amount)}`;
  return QRCode.toDataURL(qrContent, {
    width: 520,
    margin: 3,
    color: {
      dark: '#1E293B',
      light: '#FFF7FA',
    },
    errorCorrectionLevel: 'M',
  });
}

export async function generateQrisBuffer(payload: string, reference: string, amount: number): Promise<Buffer> {
  const qrContent = `${payload}|REF:${reference}|AMT:${Math.round(amount)}`;
  return QRCode.toBuffer(qrContent, {
    width: 520,
    margin: 3,
    color: {
      dark: '#1E293B',
      light: '#FFF7FA',
    },
    errorCorrectionLevel: 'M',
  });
}
