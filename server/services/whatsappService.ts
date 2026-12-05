import fs from 'fs';
import path from 'path';
import pino from 'pino';
import QRCode from 'qrcode';

export type WhatsAppConnectionStatus = 'disconnected' | 'connecting' | 'qr' | 'pairing' | 'connected';

export interface WhatsAppStatusInfo {
  status: WhatsAppConnectionStatus;
  qrDataUrl: string | null;
  pairingCode: string | null;
  pairingPhone: string | null;
  connectedPhone: string | null;
  connectedName: string | null;
  lastError: string | null;
}

const dynamicImport = new Function('specifier', 'return import(specifier)') as (
  specifier: string
) => Promise<any>;

const resolveAuthDir = (): string => {
  const cwdServer = path.resolve(process.cwd(), 'server');
  if (fs.existsSync(cwdServer)) {
    return path.join(cwdServer, '.wa_auth');
  }
  return path.resolve(process.cwd(), '.wa_auth');
};

const AUTH_DIR = resolveAuthDir();

class WhatsAppManager {
  private sock: any = null;
  private status: WhatsAppConnectionStatus = 'disconnected';
  private qrDataUrl: string | null = null;
  private pairingCode: string | null = null;
  private pairingPhone: string | null = null;
  private connectedPhone: string | null = null;
  private connectedName: string | null = null;
  private lastError: string | null = null;
  private isConnecting = false;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private manualDisconnect = false;
  private pairingRequestedForSocket = false;

  public getStatus(): WhatsAppStatusInfo {
    return {
      status: this.status,
      qrDataUrl: this.qrDataUrl,
      pairingCode: this.pairingCode,
      pairingPhone: this.pairingPhone,
      connectedPhone: this.connectedPhone,
      connectedName: this.connectedName,
      lastError: this.lastError,
    };
  }

  public initIfLinked(): void {
    const credsPath = path.join(AUTH_DIR, 'creds.json');
    if (fs.existsSync(credsPath)) {
      console.log('[WhatsApp] Existing linked session found. Connecting...');
      this.connect().catch((err) => {
        console.error('[WhatsApp Auto-Connect Error]:', err);
      });
    }
  }

  public async connectWithPairingCode(phone: string): Promise<WhatsAppStatusInfo> {
    const digits = this.normalizePhoneDigits(phone);
    if (!digits || digits.length < 10) {
      this.lastError = 'Please enter a valid 10-digit WhatsApp mobile number.';
      return this.getStatus();
    }

    if (this.status === 'connected' && this.sock) {
      return this.getStatus();
    }

    // Reset any unfinished QR/pairing socket so we start a clean pairing handshake
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.sock) {
      try {
        this.sock.ev?.removeAllListeners?.('connection.update');
        this.sock.ev?.removeAllListeners?.('creds.update');
        this.sock.end?.();
      } catch {}
      this.sock = null;
    }
    this.isConnecting = false;
    this.qrDataUrl = null;
    this.pairingCode = null;
    this.pairingPhone = digits;
    this.pairingRequestedForSocket = false;

    // Clear stale unregistered creds if any
    const credsPath = path.join(AUTH_DIR, 'creds.json');
    if (fs.existsSync(credsPath)) {
      try {
        const creds = JSON.parse(fs.readFileSync(credsPath, 'utf-8'));
        if (!creds?.registered) {
          fs.rmSync(AUTH_DIR, { recursive: true, force: true });
        }
      } catch {
        fs.rmSync(AUTH_DIR, { recursive: true, force: true });
      }
    }

    return this.startSocketConnection(digits);
  }

  public async connect(): Promise<WhatsAppStatusInfo> {
    if (this.status === 'connected' && this.sock) {
      return this.getStatus();
    }
    if (this.isConnecting) {
      return this.getStatus();
    }
    this.pairingPhone = null;
    this.pairingCode = null;
    this.pairingRequestedForSocket = false;
    return this.startSocketConnection(null);
  }

  private async startSocketConnection(pairPhoneDigits: string | null): Promise<WhatsAppStatusInfo> {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    this.manualDisconnect = false;
    this.isConnecting = true;
    this.status = 'connecting';
    this.lastError = null;

    try {
      if (!fs.existsSync(AUTH_DIR)) {
        fs.mkdirSync(AUTH_DIR, { recursive: true });
      }

      const baileys = await dynamicImport('@whiskeysockets/baileys');
      const createSocket = baileys.makeWASocket || baileys.default;
      const {
        useMultiFileAuthState: initMultiFileAuthState,
        DisconnectReason,
        fetchLatestBaileysVersion,
        Browsers,
      } = baileys;

      const { state, saveCreds } = await initMultiFileAuthState(AUTH_DIR);
      const { version } = await fetchLatestBaileysVersion();
      const logger = pino({ level: 'silent' });

      if (this.sock) {
        try {
          this.sock.ev?.removeAllListeners?.('connection.update');
          this.sock.ev?.removeAllListeners?.('creds.update');
          this.sock.end?.();
        } catch {}
        this.sock = null;
      }

      const socket = createSocket({
        version,
        auth: state,
        logger,
        browser: Browsers.ubuntu('Chrome'),
        printQRInTerminal: false,
        markOnlineOnConnect: false,
        syncFullHistory: false,
      });

      this.sock = socket;
      socket.ev.on('creds.update', saveCreds);

      let resolvePairingReady: ((info: WhatsAppStatusInfo) => void) | null = null;
      const pairingReadyPromise = pairPhoneDigits
        ? new Promise<WhatsAppStatusInfo>((resolve) => {
            resolvePairingReady = resolve;
            setTimeout(() => resolve(this.getStatus()), 12000);
          })
        : null;

      socket.ev.on('connection.update', async (update: any) => {
        const { connection, lastDisconnect, qr } = update;

        if (pairPhoneDigits && !state.creds.registered && !this.pairingRequestedForSocket && (qr || connection === 'connecting')) {
          // Wait for first QR/challenge frame when unregistered so socket IQ is ready for pairing code
          if (qr) {
            this.pairingRequestedForSocket = true;
            try {
              const code = await socket.requestPairingCode(pairPhoneDigits);
              this.pairingCode = String(code || '').trim();
              this.qrDataUrl = null;
              this.status = 'pairing';
              this.isConnecting = false;
              this.lastError = null;
            } catch (pairErr: any) {
              console.error('[WhatsApp Pairing Code Error]:', pairErr);
              this.isConnecting = false;
              this.status = 'disconnected';
              this.lastError = pairErr?.message || 'Failed to request pairing code from WhatsApp.';
            }
            resolvePairingReady?.(this.getStatus());
          }
          return;
        }

        if (qr && !pairPhoneDigits) {
          try {
            const url = await QRCode.toDataURL(qr, { width: 280, margin: 2 });
            this.qrDataUrl = url;
            this.status = 'qr';
            this.isConnecting = false;
            this.lastError = null;
          } catch (qrErr) {
            console.error('[WhatsApp QR Error]:', qrErr);
          }
        }

        if (connection === 'open') {
          this.status = 'connected';
          this.qrDataUrl = null;
          this.pairingCode = null;
          this.pairingPhone = null;
          this.pairingRequestedForSocket = false;
          this.isConnecting = false;
          this.lastError = null;
          const rawId = socket.user?.id || '';
          this.connectedPhone = rawId.split(':')[0].split('@')[0] || null;
          this.connectedName = socket.user?.name || 'WhatsApp Linked';
          console.log(`[WhatsApp] Connected as ${this.connectedName} (${this.connectedPhone})`);
          resolvePairingReady?.(this.getStatus());
        }

        if (connection === 'close') {
          this.isConnecting = false;
          const statusCode = lastDisconnect?.error?.output?.statusCode;
          const errMessage = lastDisconnect?.error?.message || '';
          const loggedOut = statusCode === DisconnectReason?.loggedOut || statusCode === 401;

          if (this.manualDisconnect || loggedOut) {
            if (loggedOut && fs.existsSync(AUTH_DIR)) {
              fs.rmSync(AUTH_DIR, { recursive: true, force: true });
            }
            this.sock = null;
            this.status = 'disconnected';
            this.qrDataUrl = null;
            this.pairingCode = null;
            this.pairingPhone = null;
            this.connectedPhone = null;
            this.connectedName = null;
            this.lastError = loggedOut ? 'WhatsApp session logged out. Please pair your phone number again.' : null;
            resolvePairingReady?.(this.getStatus());
            return;
          }

          // Reconnect automatically if creds exist or restartRequired (515)
          const hasCreds = fs.existsSync(path.join(AUTH_DIR, 'creds.json'));
          if (statusCode === DisconnectReason?.restartRequired || hasCreds) {
            this.status = 'connecting';
            this.reconnectTimer = setTimeout(() => {
              this.connect().catch((e) => console.error('[WhatsApp Reconnect Error]:', e));
            }, 2000);
          } else {
            this.status = 'disconnected';
            this.qrDataUrl = null;
            this.pairingCode = null;
            this.lastError = errMessage || 'Connection closed before linking completed.';
            resolvePairingReady?.(this.getStatus());
          }
        }
      });

      if (pairingReadyPromise) {
        return await pairingReadyPromise;
      }

      return this.getStatus();
    } catch (err: any) {
      this.isConnecting = false;
      this.status = 'disconnected';
      this.qrDataUrl = null;
      this.pairingCode = null;
      this.lastError = err?.message || 'Failed to initialize WhatsApp connection';
      console.error('[WhatsApp Init Error]:', err);
      return this.getStatus();
    }
  }

  public async disconnect(): Promise<WhatsAppStatusInfo> {
    this.manualDisconnect = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    try {
      if (this.sock) {
        await this.sock.logout().catch(() => {});
        this.sock.end?.();
      }
    } catch {}

    this.sock = null;
    this.isConnecting = false;
    this.status = 'disconnected';
    this.qrDataUrl = null;
    this.pairingCode = null;
    this.pairingPhone = null;
    this.pairingRequestedForSocket = false;
    this.connectedPhone = null;
    this.connectedName = null;
    this.lastError = null;

    try {
      if (fs.existsSync(AUTH_DIR)) {
        fs.rmSync(AUTH_DIR, { recursive: true, force: true });
      }
    } catch (err) {
      console.warn('[WhatsApp] Failed clearing auth dir:', err);
    }

    return this.getStatus();
  }

  public normalizePhoneDigits(phone: string): string {
    const digits = String(phone || '').replace(/\D/g, '');
    if (!digits) return '';
    if (digits.length === 10) return `91${digits}`;
    if (digits.length > 10 && digits.startsWith('0')) return `91${digits.slice(1)}`;
    return digits;
  }

  public async sendMessageWithPdf(params: {
    phone: string;
    text: string;
    pdfBase64?: string;
    fileName?: string;
  }): Promise<{ sent: boolean; notConnected?: boolean; jid?: string; error?: string }> {
    if (this.status !== 'connected' || !this.sock) {
      return {
        sent: false,
        notConnected: true,
        error: 'WhatsApp is not linked yet. Please scan QR in Settings.',
      };
    }

    const digits = this.normalizePhoneDigits(params.phone);
    if (!digits || digits.length < 10) {
      return { sent: false, error: 'Invalid customer mobile number' };
    }

    let targetJid = `${digits}@s.whatsapp.net`;
    try {
      if (typeof this.sock.onWhatsApp === 'function') {
        const results = await this.sock.onWhatsApp(targetJid);
        if (Array.isArray(results) && results.length > 0) {
          if (results[0].exists === false) {
            return { sent: false, error: `Number +${digits} is not registered on WhatsApp.` };
          }
          if (results[0].jid) {
            targetJid = results[0].jid;
          }
        }
      }
    } catch (lookupErr) {
      console.warn('[WhatsApp] onWhatsApp check failed, attempting direct JID send:', lookupErr);
    }

    if (params.text && params.text.trim()) {
      await this.sock.sendMessage(targetJid, { text: params.text.trim() });
    }

    if (params.pdfBase64 && params.pdfBase64.trim()) {
      const match = params.pdfBase64.match(/^data:[^;]+;base64,(.+)$/i);
      const rawB64 = match ? match[1] : params.pdfBase64;
      const buffer = Buffer.from(rawB64, 'base64');
      const rawName = (params.fileName || 'Bill.pdf').trim();
      const cleanName = rawName.endsWith('.pdf') ? rawName : `${rawName}.pdf`;

      await this.sock.sendMessage(targetJid, {
        document: buffer,
        mimetype: 'application/pdf',
        fileName: cleanName,
      });
    }

    return { sent: true, jid: targetJid };
  }
}

export const whatsappManager = new WhatsAppManager();
