import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { ConfigStatusResponse, GeminiModelId } from '../src/types/jarvis.ts';

export interface StoredConfig {
  apiKey: string;
  provider: 'google-gemini';
  model: GeminiModelId;
  updatedAt: string;
}

interface EncryptedEnvelope {
  v: 1;
  iv: string;
  tag: string;
  ciphertext: string;
}

const VALID_MODELS: GeminiModelId[] = [
  'gemini-4-hydrogen',
  'gemini-4-neon',
  'gemini-4-carbon',
  'gemini-4-argon',
  'gemini-3.5-flash-lite',
];

export function isValidModel(model: unknown): model is GeminiModelId {
  return typeof model === 'string' && VALID_MODELS.includes(model as GeminiModelId);
}

export function maskApiKey(key: string): string {
  const trimmed = key.trim();
  if (trimmed.length <= 8) return '••••••••';
  return `${trimmed.slice(0, 4)}••••••••${trimmed.slice(-4)}`;
}

export class ConfigStore {
  private configPath: string;
  private masterKeyPath: string;
  private cachedMasterKey: Buffer | null = null;

  constructor(
    configPath = path.resolve(process.cwd(), '.jarvis-config.enc'),
    masterKeyPath = path.resolve(process.cwd(), '.jarvis-master.key'),
  ) {
    this.configPath = configPath;
    this.masterKeyPath = masterKeyPath;
  }

  private getMasterKey(): Buffer {
    if (this.cachedMasterKey) return this.cachedMasterKey;

    const envSecret = process.env.JARVIS_MASTER_SECRET?.trim();
    if (envSecret && envSecret.length >= 16) {
      this.cachedMasterKey = crypto.createHash('sha256').update(envSecret).digest();
      return this.cachedMasterKey;
    }

    if (fs.existsSync(this.masterKeyPath)) {
      const hex = fs.readFileSync(this.masterKeyPath, 'utf8').trim();
      const buf = Buffer.from(hex, 'hex');
      if (buf.length === 32) {
        this.cachedMasterKey = buf;
        return buf;
      }
    }

    const generated = crypto.randomBytes(32);
    fs.mkdirSync(path.dirname(this.masterKeyPath), { recursive: true });
    fs.writeFileSync(this.masterKeyPath, generated.toString('hex'), { mode: 0o600 });
    this.cachedMasterKey = generated;
    return generated;
  }

  public encrypt(payload: StoredConfig): EncryptedEnvelope {
    const key = this.getMasterKey();
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const plaintext = Buffer.from(JSON.stringify(payload), 'utf8');
    const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
    const tag = cipher.getAuthTag();
    return {
      v: 1,
      iv: iv.toString('base64'),
      tag: tag.toString('base64'),
      ciphertext: ciphertext.toString('base64'),
    };
  }

  public decrypt(envelope: EncryptedEnvelope): StoredConfig {
    const key = this.getMasterKey();
    const iv = Buffer.from(envelope.iv, 'base64');
    const tag = Buffer.from(envelope.tag, 'base64');
    const ciphertext = Buffer.from(envelope.ciphertext, 'base64');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    return JSON.parse(decrypted.toString('utf8')) as StoredConfig;
  }

  public saveConfig(apiKey: string, model: GeminiModelId): ConfigStatusResponse {
    const cleanedKey = apiKey.trim();
    if (!cleanedKey) {
      throw new Error('API key cannot be empty.');
    }
    if (!isValidModel(model)) {
      throw new Error('Selected model is invalid.');
    }

    const record: StoredConfig = {
      apiKey: cleanedKey,
      provider: 'google-gemini',
      model,
      updatedAt: new Date().toISOString(),
    };

    const envelope = this.encrypt(record);
    fs.mkdirSync(path.dirname(this.configPath), { recursive: true });
    fs.writeFileSync(this.configPath, JSON.stringify(envelope), { mode: 0o600 });

    return this.getStatus();
  }

  public loadConfig(): StoredConfig | null {
    if (!fs.existsSync(this.configPath)) return null;
    try {
      const raw = fs.readFileSync(this.configPath, 'utf8');
      const parsed = JSON.parse(raw) as EncryptedEnvelope;
      if (parsed.v !== 1 || !parsed.iv || !parsed.tag || !parsed.ciphertext) {
        return null;
      }
      const decrypted = this.decrypt(parsed);
      if (!decrypted.apiKey || !isValidModel(decrypted.model)) {
        return null;
      }
      return decrypted;
    } catch {
      return null;
    }
  }

  public getStatus(): ConfigStatusResponse {
    const saved = this.loadConfig();
    const envAvailable = Boolean(process.env.GEMINI_API_KEY?.trim());
    if (saved) {
      return {
        configured: true,
        provider: 'google-gemini',
        model: saved.model,
        keyMask: maskApiKey(saved.apiKey),
        envAvailable,
        updatedAt: saved.updatedAt,
      };
    }

    return {
      configured: false,
      provider: 'google-gemini',
      model: 'gemini-4-hydrogen',
      keyMask: null,
      envAvailable,
      updatedAt: null,
    };
  }

  public getActiveCredentials(): { apiKey: string; model: GeminiModelId } | null {
    const saved = this.loadConfig();
    if (saved) {
      return { apiKey: saved.apiKey, model: saved.model };
    }
    const envKey = process.env.GEMINI_API_KEY?.trim();
    if (envKey) {
      return { apiKey: envKey, model: 'gemini-4-hydrogen' };
    }
    return null;
  }

  public clearConfig(): void {
    if (fs.existsSync(this.configPath)) {
      fs.unlinkSync(this.configPath);
    }
  }
}

export const configStore = new ConfigStore();
