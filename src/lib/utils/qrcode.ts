import QRCode from "qrcode";

export interface QrGenerateOptions {
  width?: number;
  margin?: number;
}

/**
 * Menghasilkan PNG Data URL QR Code tajam berkontras tinggi (#000000 di atas #FFFFFF)
 * dengan quiet-zone putih solid agar cepat dipindai di pintu gedung yang redup.
 */
export async function generateTicketQrDataUrl(
  payload: string,
  options: QrGenerateOptions = {}
): Promise<string> {
  return QRCode.toDataURL(payload, {
    errorCorrectionLevel: "M",
    type: "image/png",
    width: options.width ?? 360,
    margin: options.margin ?? 4,
    color: {
      dark: "#000000",
      light: "#FFFFFF",
    },
  });
}

/**
 * Menghasilkan string SVG QR Code dengan quiet-zone putih solid.
 */
export async function generateTicketQrSvg(
  payload: string,
  options: Pick<QrGenerateOptions, "margin"> = {}
): Promise<string> {
  return QRCode.toString(payload, {
    errorCorrectionLevel: "M",
    type: "svg",
    margin: options.margin ?? 4,
    color: {
      dark: "#000000",
      light: "#FFFFFF",
    },
  });
}
