import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'crypto';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'fs';
import path from 'path';
import { v4 as uuid } from 'uuid';
import { MAX_IMAGE_SIZE_BYTES } from './files.config';

export type TFileType = 'poster' | 'question' | 'answer';

const ALLOWED_FILE_TYPES: TFileType[] = ['poster', 'question', 'answer'];

const IMAGE_MIME_TYPES = {
  jpg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
} as const;

type TImageExt = keyof typeof IMAGE_MIME_TYPES;

const DEFAULT_TEMP_URL_TTL_SECONDS = 24 * 60 * 60;

const UUID_SOURCE =
  '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const UUID_RE = new RegExp(`^${UUID_SOURCE}$`, 'i');
const IMAGE_FILE_NAME_RE = new RegExp(`^${UUID_SOURCE}\\.(jpg|png|gif)$`, 'i');

const UPLOADS_DIR_NAME = 'uploads';
const TEMP_DIR_NAME = 'temp';
const QUIZZES_DIR_NAME = 'quizzes';
const EXPORTS_DIR_NAME = 'exports';
const EXPORT_URL_TTL_SECONDS = 15 * 60;
const EXPORT_MAX_AGE_MS = 60 * 60 * 1000;
const EXPORT_FILE_RE = new RegExp(`^${UUID_SOURCE}\\.(pdf|png)$`, 'i');
const PNG_SIGNATURE = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);

function detectImageExtension(buffer: Buffer): TImageExt | null {
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return 'jpg';
  }

  const pngSignature = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  ]);
  if (
    buffer.length >= pngSignature.length &&
    buffer.subarray(0, 8).equals(pngSignature)
  ) {
    return 'png';
  }

  if (buffer.length >= 6) {
    const signature = buffer.subarray(0, 6).toString('ascii');
    if (signature === 'GIF87a' || signature === 'GIF89a') {
      return 'gif';
    }
  }

  return null;
}

@Injectable()
export class FilesService {
  private get uploadsRoot(): string {
    return path.join(process.cwd(), UPLOADS_DIR_NAME);
  }

  private get tempRoot(): string {
    return path.join(this.uploadsRoot, TEMP_DIR_NAME);
  }

  private get quizzesRoot(): string {
    return path.join(this.uploadsRoot, QUIZZES_DIR_NAME);
  }

  private get exportsRoot(): string {
    return path.join(this.uploadsRoot, EXPORTS_DIR_NAME);
  }

  isSafeImageFileName(fileName: string): boolean {
    return IMAGE_FILE_NAME_RE.test(fileName);
  }

  private isSafeId(id: string): boolean {
    return UUID_RE.test(id);
  }

  private getSigningSecret(): string {
    const secret =
      process.env.FILE_SIGNING_SECRET || process.env.TELEGRAM_BOT_TOKEN;
    if (!secret) {
      throw new Error('FILE_SIGNING_SECRET or TELEGRAM_BOT_TOKEN is not set');
    }
    return secret;
  }

  private getTempUrlTtlSeconds(): number {
    const raw = process.env.TEMP_URL_TTL_SECONDS;
    const parsed = raw ? Number(raw) : NaN;
    if (!Number.isFinite(parsed) || parsed <= 0) {
      return DEFAULT_TEMP_URL_TTL_SECONDS;
    }
    return Math.floor(parsed);
  }

  private signTempFile(
    userId: string,
    fileName: string,
    expiresAt: number,
  ): string {
    return createHmac('sha256', this.getSigningSecret())
      .update(`${userId}/${fileName}:${expiresAt}`)
      .digest('base64url');
  }

  private signExport(
    fileName: string,
    expiresAt: number,
    downloadName: string,
  ): string {
    return createHmac('sha256', this.getSigningSecret())
      .update(`export:${fileName}:${expiresAt}:${downloadName}`)
      .digest('base64url');
  }

  private sanitizeExportName(rawName: string | undefined, ext: 'pdf' | 'png'): string {
    let name = String(rawName || `quizland-export.${ext}`)
      .replace(/[\\/:*?"<>|\r\n\t]/g, '_')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 120);
    if (!name) name = `quizland-export.${ext}`;
    if (!name.toLowerCase().endsWith(`.${ext}`)) {
      name = `${name}.${ext}`;
    }
    return name;
  }

  private cleanupExports(): void {
    try {
      if (!existsSync(this.exportsRoot)) return;
      const now = Date.now();
      for (const entry of readdirSync(this.exportsRoot)) {
        if (!EXPORT_FILE_RE.test(entry)) continue;
        const fullPath = path.join(this.exportsRoot, entry);
        try {
          if (now - statSync(fullPath).mtimeMs > EXPORT_MAX_AGE_MS) {
            unlinkSync(fullPath);
          }
        } catch {
          // Ignore files removed concurrently.
        }
      }
    } catch {
      // Cleanup is best-effort.
    }
  }

  saveExportFile(
    file: Express.Multer.File,
    requestedName?: string,
  ): { url: string; fileName: string; expiresAt: number } {
    if (!file?.buffer || file.buffer.length === 0) {
      throw new BadRequestException('Файл не загружен');
    }
    if (file.buffer.length > 25 * 1024 * 1024) {
      throw new BadRequestException('Файл слишком большой');
    }

    let ext: 'pdf' | 'png' | null = null;
    if (file.buffer.subarray(0, 5).toString('ascii') === '%PDF-') {
      ext = 'pdf';
    } else if (
      file.buffer.length >= PNG_SIGNATURE.length &&
      file.buffer.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE)
    ) {
      ext = 'png';
    }
    if (!ext) {
      throw new BadRequestException('Поддерживаются только PDF и PNG');
    }

    mkdirSync(this.exportsRoot, { recursive: true });
    const storedName = `${uuid()}.${ext}`;
    writeFileSync(path.join(this.exportsRoot, storedName), file.buffer, {
      mode: 0o600,
    });
    this.cleanupExports();

    const fileName = this.sanitizeExportName(
      requestedName || file.originalname,
      ext,
    );
    const expiresAt = Math.floor(Date.now() / 1000) + EXPORT_URL_TTL_SECONDS;
    const signature = this.signExport(storedName, expiresAt, fileName);
    const baseUrl = (
      process.env.PUBLIC_BASE_URL || 'https://quizlandapp.com'
    ).replace(/\/+$/, '');

    return {
      url: `${baseUrl}/api/files/export/${encodeURIComponent(storedName)}?exp=${expiresAt}&name=${encodeURIComponent(fileName)}&sig=${encodeURIComponent(signature)}`,
      fileName,
      expiresAt,
    };
  }

  verifyExport(
    fileName: string,
    expRaw: string | undefined,
    downloadName: string | undefined,
    sigRaw: string | undefined,
  ): boolean {
    if (
      !EXPORT_FILE_RE.test(fileName) ||
      typeof expRaw !== 'string' ||
      typeof sigRaw !== 'string' ||
      typeof downloadName !== 'string' ||
      downloadName.length < 1 ||
      downloadName.length > 160
    ) {
      return false;
    }
    const expiresAt = Number(expRaw);
    if (!Number.isInteger(expiresAt)) return false;
    if (expiresAt < Math.floor(Date.now() / 1000)) return false;
    const expected = this.signExport(fileName, expiresAt, downloadName);
    const expectedBuffer = Buffer.from(expected);
    const actualBuffer = Buffer.from(sigRaw);
    if (expectedBuffer.length !== actualBuffer.length) return false;
    return timingSafeEqual(expectedBuffer, actualBuffer);
  }

  getExportFilePath(fileName: string): string | null {
    if (!EXPORT_FILE_RE.test(fileName)) return null;
    const dir = this.exportsRoot;
    const filePath = path.join(dir, fileName);
    if (path.dirname(filePath) !== dir) return null;
    return existsSync(filePath) ? filePath : null;
  }

  getExportMimeType(fileName: string): string {
    return path.extname(fileName).toLowerCase() === '.pdf'
      ? 'application/pdf'
      : 'image/png';
  }

  private validateFileType(type: string): asserts type is TFileType {
    if (!ALLOWED_FILE_TYPES.includes(type as TFileType)) {
      throw new BadRequestException('Invalid file type specified.');
    }
  }

  saveTempImage(
    userId: string,
    file: Express.Multer.File,
    type: string,
  ): { fileName: string; tempPath: string } {
    if (!this.isSafeId(userId)) {
      throw new BadRequestException('Некорректный пользователь');
    }

    this.validateFileType(type);

    if (!file?.buffer || file.buffer.length === 0) {
      throw new BadRequestException('Файл не передан');
    }

    if (file.buffer.length > MAX_IMAGE_SIZE_BYTES) {
      throw new BadRequestException(
        'Размер изображения не должен превышать 5МБ',
      );
    }

    const extension = detectImageExtension(file.buffer);
    if (!extension) {
      throw new BadRequestException(
        'Разрешена загрузка только изображений JPEG, PNG или GIF',
      );
    }

    const fileName = `${uuid()}.${extension}`;
    const userTempDir = path.join(this.tempRoot, userId);
    mkdirSync(userTempDir, { recursive: true });

    const filePath = path.join(userTempDir, fileName);
    writeFileSync(filePath, file.buffer, { mode: 0o600 });

    return {
      fileName,
      tempPath: this.buildSignedTempUrl(userId, fileName),
    };
  }

  buildSignedTempUrl(userId: string, fileName: string): string {
    const expiresAt =
      Math.floor(Date.now() / 1000) + this.getTempUrlTtlSeconds();
    const signature = this.signTempFile(userId, fileName, expiresAt);

    return `/api/files/temp/${encodeURIComponent(userId)}/${encodeURIComponent(
      fileName,
    )}?exp=${expiresAt}&sig=${encodeURIComponent(signature)}`;
  }

  verifyTempUrl(
    userId: string,
    fileName: string,
    expRaw: string | undefined,
    sigRaw: string | undefined,
  ): boolean {
    if (
      !this.isSafeId(userId) ||
      !this.isSafeImageFileName(fileName) ||
      typeof expRaw !== 'string' ||
      typeof sigRaw !== 'string'
    ) {
      return false;
    }

    const expiresAt = Number(expRaw);
    if (!Number.isInteger(expiresAt)) {
      return false;
    }

    const now = Math.floor(Date.now() / 1000);
    if (expiresAt < now) {
      return false;
    }

    const expected = this.signTempFile(userId, fileName, expiresAt);
    const expectedBuffer = Buffer.from(expected);
    const actualBuffer = Buffer.from(sigRaw);

    if (expectedBuffer.length !== actualBuffer.length) {
      return false;
    }

    return timingSafeEqual(expectedBuffer, actualBuffer);
  }

  getTempFilePath(userId: string, fileName: string): string | null {
    if (!this.isSafeId(userId) || !this.isSafeImageFileName(fileName)) {
      return null;
    }

    const dir = path.join(this.tempRoot, userId);
    const filePath = path.join(dir, fileName);

    if (path.dirname(filePath) !== dir) {
      return null;
    }

    return existsSync(filePath) ? filePath : null;
  }

  getImageMimeType(fileName: string): string {
    const extension = path.extname(fileName).slice(1).toLowerCase();
    return (
      IMAGE_MIME_TYPES[extension as TImageExt] ?? 'application/octet-stream'
    );
  }

  hasTempImage(userId: string, fileName: string): boolean {
    return this.getTempFilePath(userId, fileName) !== null;
  }

  deleteTempFile(userId: string, fileName: string): void {
    if (!this.isSafeId(userId) || !this.isSafeImageFileName(fileName)) {
      throw new BadRequestException('Некорректное имя файла');
    }

    const filePath = this.getTempFilePath(userId, fileName);
    if (!filePath) {
      throw new NotFoundException(`Файл ${fileName} не найден`);
    }

    try {
      unlinkSync(filePath);
    } catch (error) {
      throw new BadRequestException(
        `Нельзя удалить файл: ${error instanceof Error ? error.message : 'ошибка'}`,
      );
    }
  }

  moveTempImageToQuiz(
    userId: string,
    quizId: string,
    fileName: string,
  ): string {
    if (
      !this.isSafeId(userId) ||
      !this.isSafeId(quizId) ||
      !this.isSafeImageFileName(fileName)
    ) {
      throw new BadRequestException('Некорректное имя файла');
    }

    const sourcePath = this.getTempFilePath(userId, fileName);
    if (!sourcePath) {
      throw new BadRequestException('Файл не найден или уже использован');
    }

    const destinationDir = path.join(this.quizzesRoot, quizId);
    mkdirSync(destinationDir, { recursive: true });
    const destinationPath = path.join(destinationDir, fileName);

    if (existsSync(destinationPath)) {
      throw new BadRequestException('Файл с таким именем уже существует');
    }

    renameSync(sourcePath, destinationPath);

    return `${UPLOADS_DIR_NAME}/${QUIZZES_DIR_NAME}/${quizId}/${fileName}`;
  }

  deleteQuizDirectory(quizId: string): void {
    if (!this.isSafeId(quizId)) {
      console.error('Отказано в удалении директории: некорректный id квиза');
      return;
    }

    const fullPath = path.join(this.quizzesRoot, quizId);
    if (path.dirname(fullPath) !== this.quizzesRoot) {
      return;
    }

    if (!existsSync(fullPath)) {
      return;
    }

    try {
      rmSync(fullPath, { recursive: true, force: true });
    } catch (error) {
      console.error(
        `Ошибка при удалении директории ${fullPath}: ${
          error instanceof Error ? error.message : 'неизвестная ошибка'
        }`,
      );
    }
  }
}
