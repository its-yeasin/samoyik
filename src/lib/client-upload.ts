import { SERVER_UPLOAD_MAX_BYTES } from './validation';

export interface UploadProgressCallback {
  (percent: number): void;
}

function xhrPutFile(
  url: string,
  file: File,
  contentType: string,
  onProgress?: UploadProgressCallback,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url, true);
    xhr.setRequestHeader('Content-Type', contentType || 'application/octet-stream');

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.(100);
        resolve();
      } else {
        reject(new Error(`Direct R2 upload failed (${xhr.status})`));
      }
    };

    xhr.onerror = () => {
      reject(new Error('Direct R2 upload blocked (likely bucket CORS).'));
    };

    xhr.send(file);
  });
}

function xhrPostFormData<T>(
  url: string,
  formData: FormData,
  onProgress?: UploadProgressCallback,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url, true);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };

    xhr.onload = () => {
      let data: { error?: string } = {};
      try {
        data = JSON.parse(xhr.responseText || '{}');
      } catch {
        // ignore parse error
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.(100);
        resolve(data as T);
      } else {
        reject(new Error(data.error || `Upload failed (${xhr.status})`));
      }
    };

    xhr.onerror = () => {
      reject(new Error('Network error while uploading file.'));
    };

    xhr.send(formData);
  });
}

export async function uploadFileWithFallback<T>(opts: {
  file: File;
  ttl: string;
  presignUrl: string;
  confirmUrl: string;
  fallbackUrl: string;
  userId?: string;
  onProgress?: UploadProgressCallback;
}): Promise<{ item: T; method: 'direct' | 'proxy' }> {
  const { file, ttl, presignUrl, confirmUrl, fallbackUrl, userId, onProgress } = opts;
  const contentType = file.type || 'application/octet-stream';

  try {
    const presignRes = await fetch(presignUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId,
        filename: file.name,
        mimeType: contentType,
        sizeBytes: file.size,
      }),
    });
    const presignData = (await presignRes.json().catch(() => ({}))) as {
      error?: string;
      uploadUrl?: string;
      r2Key?: string;
      displayName?: string;
      mimeType?: string;
    };

    if (!presignRes.ok || !presignData.uploadUrl || !presignData.r2Key) {
      throw new Error(presignData.error || 'Could not obtain upload URL.');
    }

    await xhrPutFile(presignData.uploadUrl, file, presignData.mimeType || contentType, onProgress);

    const confirmRes = await fetch(confirmUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId,
        r2Key: presignData.r2Key,
        displayName: presignData.displayName || file.name,
        mimeType: presignData.mimeType || contentType,
        ttl,
      }),
    });
    const confirmData = (await confirmRes.json().catch(() => ({}))) as {
      error?: string;
      item?: T;
    };
    if (!confirmRes.ok || !confirmData.item) {
      throw new Error(confirmData.error || 'Could not confirm uploaded file.');
    }

    return { item: confirmData.item, method: 'direct' };
  } catch (directErr) {
    // Fallback to server-proxied upload for files <= 4 MB when R2 CORS isn't configured
    if (file.size <= SERVER_UPLOAD_MAX_BYTES) {
      onProgress?.(0);
      const fd = new FormData();
      if (userId) fd.append('userId', userId);
      fd.append('file', file);
      fd.append('ttl', ttl);
      const data = await xhrPostFormData<{ item: T }>(fallbackUrl, fd, onProgress);
      return { item: data.item, method: 'proxy' };
    }
    throw directErr;
  }
}
